import { useEffect, useRef, useState } from 'react'
import type { ChatError } from '../lib/api'
import type { Correction } from '../lib/prompt'
import { canListen, createSpeaker, isIOS, listenPhrase, type Speaker } from '../lib/speech'
import type { Profile } from '../lib/types'
import { checkPhrase, splitSentences, talk, type Turn } from '../lib/voice'

type Item = {
  id: number
  role: 'user' | 'assistant'
  text: string
  // undefined — ещё проверяем, null — ошибок нет.
  correction?: Correction | null
}

type Phase = 'idle' | 'listening' | 'thinking' | 'speaking'

const SILENCE_MS = 60_000

const STATUS: Record<Exclude<Phase, 'idle'>, string> = {
  listening: '🎙 Слушаю… говорите по-английски',
  thinking: 'Думаю…',
  speaking: '🔊 Говорю…',
}

const ERRORS: Record<Exclude<ChatError, 'bad_code'>, string> = {
  limit: 'На сегодня лимит разговоров исчерпан, приходите завтра',
  network: 'Нет соединения с интернетом',
  too_long: 'Разговор получился слишком длинным. Нажмите «Новый разговор».',
  server: 'Не удалось получить ответ. Попробуйте начать снова.',
}

export default function Voice({
  profile,
  code,
  onBadCode,
  active = true,
}: {
  profile: Profile
  code: string
  onBadCode: () => void
  active?: boolean
}) {
  const [items, setItems] = useState<Item[]>([])
  const [phase, setPhase] = useState<Phase>('idle')
  const [interim, setInterim] = useState('')
  const [notice, setNotice] = useState<string | null>(null)

  const itemsRef = useRef<Item[]>([])
  const genRef = useRef(0) // меняется при «Перебить» и «Закончить»: старые колбэки молча выходят
  const runningRef = useRef(false)
  const lastHeardRef = useRef(0)
  const nextId = useRef(1)
  const speakerRef = useRef<Speaker | null>(null)
  const recRef = useRef<{ stop(): void } | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const endRef = useRef<HTMLDivElement>(null)

  const supported = canListen() && !isIOS()

  const setAll = (next: Item[]) => {
    itemsRef.current = next
    setItems(next)
  }
  const patch = (id: number, p: Partial<Item>) =>
    setAll(itemsRef.current.map((it) => (it.id === id ? { ...it, ...p } : it)))

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' })
  }, [items, interim, phase])

  // Ушли с вкладки — разговор останавливается.
  useEffect(() => {
    if (!active) stopAll()
  }, [active])
  useEffect(() => () => stopAll(), [])

  function cutCurrent() {
    genRef.current++
    abortRef.current?.abort()
    abortRef.current = null
    recRef.current?.stop()
    recRef.current = null
    speakerRef.current?.stop()
    setInterim('')
  }

  function stopAll(message: string | null = null) {
    runningRef.current = false
    cutCurrent()
    setPhase('idle')
    if (message) setNotice(message)
  }

  function fail(e: unknown) {
    const err = (e instanceof Error ? e.message : 'server') as ChatError
    if (err === 'bad_code') {
      stopAll()
      onBadCode()
      return
    }
    stopAll(ERRORS[err] ?? ERRORS.server)
  }

  function listen() {
    if (!runningRef.current) return
    const g = genRef.current
    setPhase('listening')
    setInterim('')
    recRef.current = listenPhrase({
      onInterim: (t) => {
        if (g === genRef.current) setInterim(t)
      },
      onEnd: (text, error) => {
        if (g !== genRef.current || !runningRef.current) return
        recRef.current = null
        setInterim('')
        if (error === 'not-allowed' || error === 'service-not-allowed') {
          return stopAll('Разрешите приложению доступ к микрофону и нажмите «Начать разговор» снова.')
        }
        if (error === 'network') return stopAll(ERRORS.network)
        if (!text) {
          if (Date.now() - lastHeardRef.current > SILENCE_MS) {
            return stopAll('Разговор остановлен: вас долго не было слышно.')
          }
          return listen()
        }
        lastHeardRef.current = Date.now()
        void answer(text)
      },
    })
  }

  async function answer(text: string) {
    const g = genRef.current
    const userItem: Item = { id: nextId.current++, role: 'user', text }
    const history: Turn[] = [...itemsRef.current, userItem]
      .filter((it) => it.text.trim())
      .map((it) => ({ role: it.role, text: it.text }))
    const botItem: Item = { id: nextId.current++, role: 'assistant', text: '' }
    setAll([...itemsRef.current, userItem, botItem])
    setPhase('thinking')

    // Проверка идёт параллельно и не задерживает ответ.
    checkPhrase(code, profile, text).then(
      (c) => patch(userItem.id, { correction: c }),
      () => patch(userItem.id, { correction: null }),
    )

    const ctrl = new AbortController()
    abortRef.current = ctrl
    const speaker = speakerRef.current!
    let buf = ''
    let shown = ''
    try {
      await talk(
        code,
        profile,
        history,
        (chunk) => {
          if (g !== genRef.current) return
          shown += chunk
          patch(botItem.id, { text: shown })
          const { done, rest } = splitSentences(buf + chunk)
          buf = rest
          for (const s of done) {
            speaker.say(s)
            setPhase('speaking')
          }
        },
        ctrl.signal,
      )
    } catch (e) {
      if (g !== genRef.current) return
      if (!shown) setAll(itemsRef.current.filter((it) => it.id !== botItem.id))
      return fail(e)
    }
    if (g !== genRef.current) return
    abortRef.current = null
    if (buf.trim()) {
      speaker.say(buf.trim())
      setPhase('speaking')
    }
    speaker.whenDone(() => {
      if (g === genRef.current) listen()
    })
  }

  function start() {
    setNotice(null)
    runningRef.current = true
    lastHeardRef.current = Date.now()
    speakerRef.current ??= createSpeaker()
    listen()
  }

  // Обрываем ответ на полуслове и сразу слушаем.
  function interrupt() {
    if (!runningRef.current) return
    cutCurrent()
    setAll(itemsRef.current.filter((it) => it.role === 'user' || it.text.trim()))
    lastHeardRef.current = Date.now()
    listen()
  }

  function clear() {
    if (items.length > 0 && !window.confirm('Начать новый разговор? Этот разговор исчезнет с экрана.')) return
    setAll([])
    setNotice(null)
  }

  if (!supported) {
    return (
      <div className="screen">
        <h1>Голос</h1>
        <p>Голосовой режим работает в Chrome на Android.</p>
        <p className="hint">На этом устройстве можно заниматься во вкладке «Чат»: писать сообщения и слушать ответы кнопкой 🔊.</p>
      </div>
    )
  }

  const running = phase !== 'idle'

  return (
    <div className="chat">
      <div className="chat-head">
        <h1>Голос</h1>
        {!running && items.length > 0 && (
          <button type="button" className="chat-new" onClick={clear}>
            Новый разговор
          </button>
        )}
      </div>

      <div className="chat-list" aria-live="polite">
        {items.length === 0 && !running && (
          <div className="chat-empty">
            <p>Нажмите кнопку и скажите что-нибудь по-английски, например: «Hello! How are you?»</p>
            <p>Когда закончите фразу, просто замолчите: ИИ ответит голосом. Исправления появятся на экране.</p>
          </div>
        )}
        {items.map((it) =>
          it.role === 'user' ? (
            <div key={it.id} className="msg user">
              <div className="bubble">{it.text}</div>
              {it.correction && (
                <div className="correction">
                  <div className="correction-label">✏️ Лучше сказать:</div>
                  <div className="correction-fixed">{it.correction.fixed}</div>
                  <div className="correction-why">{it.correction.explanation}</div>
                </div>
              )}
            </div>
          ) : (
            <div key={it.id} className="msg bot">
              <div className="bubble">
                {it.text || (
                  <span className="typing" aria-label="ИИ думает">
                    <span />
                    <span />
                    <span />
                  </span>
                )}
              </div>
            </div>
          ),
        )}
        {phase === 'listening' && interim && (
          <div className="msg user interim">
            <div className="bubble">{interim}</div>
          </div>
        )}
        {notice && <div className="chat-error"><p>{notice}</p></div>}
        <div ref={endRef} />
      </div>

      <div className="voice-panel">
        {running ? (
          <>
            <div className={`voice-status ${phase}`} role="status">
              {STATUS[phase]}
            </div>
            <div className="composer-row">
              {phase !== 'listening' && (
                <button type="button" className="send-btn" onClick={interrupt}>
                  Перебить
                </button>
              )}
              <button type="button" className="btn secondary voice-stop" onClick={() => stopAll()}>
                Закончить
              </button>
            </div>
          </>
        ) : (
          <button type="button" className="btn voice-start" onClick={start}>
            🎙 Начать разговор
          </button>
        )}
      </div>
    </div>
  )
}
