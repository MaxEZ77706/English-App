import { useEffect, useRef, useState } from 'react'
import { LESSON_START, type Correction } from '../lib/prompt'
import Face from '../components/Face'
import Said from '../components/Said'
import { micSupported, startMic, type Mic } from '../lib/teacher/mic'
import { createPlayer, type Player } from '../lib/teacher/player'
import { openScribe, type Scribe, type ScribeHandlers } from '../lib/teacher/scribe'
import type { Profile } from '../lib/types'
import { checkPhrase, fetchTts, getSttToken, splitSentences, talk, type Turn, type VoiceError } from '../lib/voice'

type Item = {
  id: number
  role: 'user' | 'assistant'
  text: string
  hidden?: boolean // служебная реплика, открывающая урок
  correction?: Correction | null // undefined — ещё проверяем, null — ошибок нет
}

type Phase = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking'

const SILENCE_MS = 60_000
const SESSION_MS = 30 * 60_000
const AFTER_SPEECH_MS = 300
const STUCK_MS = 45_000 // учитель «думает» или «говорит» дольше — что-то зависло
const FATAL = new Set(['bad_code', 'limit', 'voice_off'])
const LONG_LESSON = 'Урок длился 30 минут — отличная работа! Сделайте перерыв и начните снова, когда захотите.'

const STATUS: Record<Phase, string> = {
  idle: 'Готова начать урок',
  connecting: 'Подключаюсь…',
  listening: 'Слушаю вас, говорите',
  thinking: 'Учитель думает…',
  speaking: 'Учитель говорит…',
}


const ERRORS: Record<Exclude<VoiceError, 'bad_code'>, string> = {
  limit: 'На сегодня лимит занятий исчерпан, приходите завтра.',
  network: 'Нет соединения с интернетом.',
  too_long: 'Урок получился слишком длинным. Нажмите «Новый урок».',
  server: 'Не удалось связаться с учителем. Попробуйте начать урок снова.',
  voice_off: 'Голосовой учитель ещё не настроен (нет ключа ElevenLabs на сервере).',
}

export type VoiceDeps = {
  createContext(): AudioContext
  startMic(ctx: AudioContext): Promise<Mic>
  openScribe(token: string, h: ScribeHandlers): Scribe
  createPlayer(
    ctx: AudioContext,
    fetchAudio: (t: string, s: AbortSignal, lang: 'ru' | 'en') => Promise<ArrayBuffer>,
    onError: (e: unknown) => void,
  ): Player
  getSttToken(code: string): Promise<string>
  supported(): boolean
}

const realDeps: VoiceDeps = {
  createContext: () => new AudioContext(),
  startMic,
  openScribe: (token, h) => openScribe(token, h),
  createPlayer,
  getSttToken,
  supported: micSupported,
}

export default function Voice({
  profile,
  code,
  onBadCode,
  active = true,
  deps = realDeps,
}: {
  profile: Profile
  code: string
  onBadCode: () => void
  active?: boolean
  deps?: VoiceDeps
}) {
  const [items, setItems] = useState<Item[]>([])
  const [phase, setPhase] = useState<Phase>('idle')
  const [interim, setInterim] = useState('')
  const [notice, setNotice] = useState<string | null>(null)

  const itemsRef = useRef<Item[]>([])
  const phaseRef = useRef<Phase>('idle')
  const sessionRef = useRef(0) // меняется при «Закончить»: колбэки старого урока молча выходят
  const turnRef = useRef(0) // меняется при «Перебить»: старый ответ молча выходит
  const runningRef = useRef(false)
  const lastHeardRef = useRef(0)
  const startedAtRef = useRef(0)
  const phaseSinceRef = useRef(0)
  const nextId = useRef(1)
  const ctxRef = useRef<AudioContext | null>(null)
  const micRef = useRef<Mic | null>(null)
  const scribeRef = useRef<Scribe | null>(null)
  const playerRef = useRef<Player | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const watchRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined)
  const wakeRef = useRef<{ release(): Promise<void> } | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const faceRef = useRef<SVGSVGElement>(null)

  const setAll = (next: Item[]) => {
    itemsRef.current = next
    setItems(next)
  }
  const patch = (id: number, p: Partial<Item>) =>
    setAll(itemsRef.current.map((it) => (it.id === id ? { ...it, ...p } : it)))
  const go = (p: Phase) => {
    if (phaseRef.current !== p) phaseSinceRef.current = Date.now()
    phaseRef.current = p
    setPhase(p)
  }
  const dropEmptyBot = () => setAll(itemsRef.current.filter((it) => it.role === 'user' || it.text.trim()))

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' })
  }, [items, interim, phase])

  // Губы Анны следуют за громкостью её голоса.
  useEffect(() => {
    const face = faceRef.current
    if (!face) return
    if (phase !== 'speaking' || typeof requestAnimationFrame !== 'function') {
      face.style.setProperty('--mouth', '0')
      return
    }
    let raf = 0
    let open = 0
    const loop = () => {
      const target = playerRef.current?.level?.() ?? 0
      open += (target - open) * (target > open ? 0.6 : 0.3)
      face.style.setProperty('--mouth', open.toFixed(2))
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      face.style.setProperty('--mouth', '0')
    }
  }, [phase])

  useEffect(() => {
    if (!active) stopAll()
  }, [active])

  useEffect(() => {
    const onVis = () => {
      if (document.hidden && runningRef.current) {
        stopAll('Урок остановлен: приложение было свёрнуто или экран погас. Нажмите «Начать урок», чтобы продолжить.')
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      stopAll()
    }
  }, [])

  function cutTurn() {
    turnRef.current++
    abortRef.current?.abort()
    abortRef.current = null
    playerRef.current?.stop()
    clearTimeout(timerRef.current)
    micRef.current?.setMuted(true)
    setInterim('')
  }

  function stopAll(message: string | null = null) {
    const wasRunning = runningRef.current
    runningRef.current = false
    sessionRef.current++
    cutTurn()
    scribeRef.current?.close()
    scribeRef.current = null
    micRef.current?.stop()
    micRef.current = null
    playerRef.current = null
    void ctxRef.current?.close?.().catch(() => {})
    ctxRef.current = null
    clearInterval(watchRef.current)
    watchRef.current = undefined
    void wakeRef.current?.release().catch(() => {})
    wakeRef.current = null
    if (wasRunning) dropEmptyBot()
    go('idle')
    if (message) setNotice(message)
  }

  function fail(e: unknown) {
    const err = (e instanceof Error ? e.message : 'server') as VoiceError
    if (err === 'bad_code') {
      stopAll()
      onBadCode()
      return
    }
    stopAll(ERRORS[err] ?? ERRORS.server)
  }

  // Учитель договорил — небольшая пауза, чтобы динамик затих, и снова слушаем.
  function listenAgain() {
    const turn = turnRef.current
    clearTimeout(timerRef.current)
    // Учитываем задержку динамика (особенно Bluetooth), чтобы микрофон не услышал хвост фразы.
    const ctx = ctxRef.current
    const latency = ((ctx?.outputLatency ?? 0) + (ctx?.baseLatency ?? 0)) * 1000
    timerRef.current = setTimeout(() => {
      if (turn !== turnRef.current || !runningRef.current) return
      lastHeardRef.current = Date.now()
      setInterim('')
      go('listening')
      micRef.current?.setMuted(false)
    }, AFTER_SPEECH_MS + Math.min(latency || 0, 1000))
  }

  async function answer(text: string | null) {
    const turn = turnRef.current
    const userItem: Item =
      text === null
        ? { id: nextId.current++, role: 'user', text: LESSON_START, hidden: true }
        : { id: nextId.current++, role: 'user', text }
    const history: Turn[] = [...itemsRef.current, userItem]
      .filter((it) => it.text.trim())
      .map((it) => ({ role: it.role, text: it.text }))
    const botItem: Item = { id: nextId.current++, role: 'assistant', text: '' }
    setAll([...itemsRef.current, userItem, botItem])
    go('thinking')

    if (text !== null) {
      // Проверка идёт параллельно и не задерживает ответ.
      checkPhrase(code, profile, text).then(
        (c) => patch(userItem.id, { correction: c }),
        () => patch(userItem.id, { correction: null }),
      )
    }

    const ctrl = new AbortController()
    abortRef.current = ctrl
    const player = playerRef.current
    if (!player) return
    let buf = ''
    let shown = ''
    try {
      await talk(
        code,
        profile,
        history,
        (chunk) => {
          if (turn !== turnRef.current) return
          shown += chunk
          patch(botItem.id, { text: shown })
          const { done, rest } = splitSentences(buf + chunk)
          buf = rest
          for (const s of done) {
            player.say(s)
            go('speaking')
          }
        },
        ctrl.signal,
      )
    } catch (e) {
      if (turn !== turnRef.current) return
      return fail(e)
    }
    if (turn !== turnRef.current) return
    abortRef.current = null
    if (buf.trim()) {
      player.say(buf.trim())
      go('speaking')
    }
    player.whenDone(() => {
      if (turn === turnRef.current) listenAgain()
    })
  }

  async function start() {
    setNotice(null)
    runningRef.current = true
    const session = ++sessionRef.current
    const stale = () => session !== sessionRef.current
    // Звук создаём прямо в нажатии: иначе телефон (особенно iPhone) не даст его включить.
    const ctx = deps.createContext()
    ctxRef.current = ctx
    void ctx.resume?.().catch(() => {})
    go('connecting')

    const wl = (navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } })
      .wakeLock
    wl?.request('screen').then(
      (l) => {
        if (!stale()) wakeRef.current = l
        else void l.release().catch(() => {})
      },
      () => {},
    )

    let mic: Mic
    try {
      mic = await deps.startMic(ctx)
    } catch (e) {
      if (stale()) return
      const denied = e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError')
      return stopAll(
        denied
          ? 'Разрешите приложению доступ к микрофону и нажмите «Начать урок» снова.'
          : 'Не удалось включить микрофон. Проверьте, что он не занят другим приложением.',
      )
    }
    if (stale()) return mic.stop()
    micRef.current = mic
    // iPhone может «усыпить» звук при включении микрофона — будим сразу и при каждой смене состояния.
    if (ctx.state !== 'running') await ctx.resume?.().catch(() => {})
    ctx.onstatechange = () => {
      if (!stale() && ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume?.().catch(() => {})
    }
    if (stale()) return

    let token: string
    try {
      token = await deps.getSttToken(code)
    } catch (e) {
      if (!stale()) fail(e)
      return
    }
    if (stale()) return

    scribeRef.current = deps.openScribe(token, {
      onPartial: (t) => {
        if (stale() || phaseRef.current !== 'listening' || !t.trim()) return
        lastHeardRef.current = Date.now()
        setInterim(t)
      },
      onCommitted: (t) => {
        if (stale() || phaseRef.current !== 'listening' || !t.trim()) return
        lastHeardRef.current = Date.now()
        setInterim('')
        micRef.current?.setMuted(true)
        void answer(t.trim())
      },
      onError: (kind) => {
        if (stale()) return
        if (kind === 'session_time_limit_exceeded') return stopAll(LONG_LESSON)
        if (kind === 'quota_exceeded' || kind === 'auth_error' || kind === 'unaccepted_terms') {
          return stopAll('Сервис распознавания речи сейчас недоступен (проверьте тариф и ключ ElevenLabs).')
        }
        stopAll('Связь прервалась. Нажмите «Начать урок», чтобы продолжить.')
      },
    })
    mic.onChunk((pcm) => scribeRef.current?.send(pcm))
    // Одна неудачная фраза не прерывает урок: текст и так на экране. Останавливаемся только на серьёзном.
    playerRef.current = deps.createPlayer(ctx, (t, s, lang) => fetchTts(code, t, s, lang), (e) => {
      if (!stale() && e instanceof Error && FATAL.has(e.message)) fail(e)
    })

    startedAtRef.current = Date.now()
    lastHeardRef.current = Date.now()
    clearInterval(watchRef.current)
    watchRef.current = setInterval(() => {
      if (!runningRef.current) return
      if (Date.now() - startedAtRef.current > SESSION_MS) return stopAll(LONG_LESSON)
      if (phaseRef.current === 'listening' && Date.now() - lastHeardRef.current > SILENCE_MS) {
        return stopAll('Урок остановлен: вас долго не было слышно.')
      }
      const p = phaseRef.current
      if ((p === 'thinking' || p === 'speaking') && Date.now() - phaseSinceRef.current > STUCK_MS) {
        stopAll('Учитель не отвечает — похоже, плохая связь. Нажмите «Начать урок» снова.')
      }
    }, 5000)

    // Урок начинает учитель.
    void answer(null)
  }

  function interrupt() {
    if (!runningRef.current) return
    cutTurn()
    dropEmptyBot()
    listenAgain()
  }

  function clear() {
    if (items.length > 0 && !window.confirm('Начать новый урок? Этот разговор исчезнет с экрана.')) return
    setAll([])
    setNotice(null)
  }

  if (!deps.supported()) {
    return (
      <div className="screen">
        <h1>Урок</h1>
        <p>На этом устройстве голосовой урок не работает: браузер не даёт доступ к микрофону.</p>
        <p className="hint">
          Обновите браузер или откройте приложение в Chrome или Safari. Пока можно заниматься во вкладке «Чат».
        </p>
      </div>
    )
  }

  const running = phase !== 'idle'
  const visible = items.filter((it) => !it.hidden)
  const lastBot = [...visible].reverse().find((it) => it.role === 'assistant')?.id

  return (
    <div className={`chat call ${running ? 'on' : 'off'}`}>
      <h1 className="sr-only">Урок</h1>
      <div className="call-stage">
        {!running && visible.length > 0 && (
          <button type="button" className="call-new" onClick={clear}>
            Новый урок
          </button>
        )}
        <div className="orb" data-phase={phase} aria-hidden="true">
          <span className="orb-ring r2" />
          <span className="orb-ring r1" />
          <span className="orb-core">
            <Face ref={faceRef} />
          </span>
        </div>
        <div className="call-name">Анна</div>
        <div className="call-status" role="status">
          {STATUS[phase]}
        </div>
      </div>

      <div className="chat-list call-list" aria-live="polite">
        {visible.length === 0 && !running && (
          <div className="call-intro">
            <p>Анна поздоровается и начнёт урок. Отвечайте голосом по-английски.</p>
            <p>
              Не знаете слово — скажите его по-русски, Анна подскажет. Закончили фразу — просто помолчите секунду.
            </p>
          </div>
        )}
        {visible.map((it) =>
          it.role === 'user' ? (
            <div key={it.id} className="line me">
              <div className="said">{it.text}</div>
              {it.correction && (
                <div className="fix">
                  <div className="fix-label">Лучше сказать</div>
                  <div className="fix-text" lang="en">
                    {it.correction.fixed}
                  </div>
                  <div className="fix-why">{it.correction.explanation}</div>
                </div>
              )}
            </div>
          ) : (
            <div key={it.id} className={`line teacher${it.id === lastBot ? ' last' : ''}`}>
              {it.text ? (
                <Said text={it.text} />
              ) : (
                <span className="typing" aria-label="Учитель думает">
                  <span />
                  <span />
                  <span />
                </span>
              )}
            </div>
          ),
        )}
        {phase === 'listening' && interim && (
          <div className="line me interim">
            <div className="said">{interim}</div>
          </div>
        )}
        {notice && (
          <div className="chat-error">
            <p>{notice}</p>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="call-controls">
        {running ? (
          <>
            {(phase === 'speaking' || phase === 'thinking') && (
              <button type="button" className="round-btn soft" onClick={interrupt}>
                <span className="round" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="28" height="28"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12m0-6.5v-1a1.5 1.5 0 0 1 3 0V12m0-5.5a1.5 1.5 0 0 1 3 0V12m0-3.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-2a6 6 0 0 1-5.2-3l-2.6-4.6a1.5 1.5 0 0 1 2.6-1.5L8 13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
                </span>
                Перебить
              </button>
            )}
            <button type="button" className="round-btn end" onClick={() => stopAll()}>
              <span className="round" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="30" height="30"><path d="M3 15.5c5-4.7 13-4.7 18 0l-2.2 2.6-3.6-1.4v-2.6a10 10 0 0 0-6.4 0v2.6l-3.6 1.4z" fill="currentColor"/></svg>
              </span>
              Закончить
            </button>
          </>
        ) : (
          <button type="button" className="round-btn start" onClick={() => void start()}>
            <span className="round" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="32" height="32"><path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zm-6 9a6 6 0 0 0 12 0M12 18v3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
            </span>
            Начать урок
          </button>
        )}
      </div>
    </div>
  )
}
