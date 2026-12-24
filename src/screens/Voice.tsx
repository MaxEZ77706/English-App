import { useEffect, useMemo, useRef, useState } from 'react'
import { currentTarget, target } from '../lib/target'
import Reading from '../components/Reading'
import Icon from '../components/Icon'
import type { Topic } from '../data/topics'
import { addPractice } from '../lib/activity'
import { wordDiff } from '../lib/diff'
import { fetchTopicWords } from '../lib/api'
import { LESSON_MINUTES, SILENCE_SECONDS, cleanReply, lessonPlan, lessonResume, lessonStart, sceneStart, type Mood, type Correction, type Recall, type TopicWord } from '../lib/prompt'
import { lessonLabel, lessonTopicName, type BookInfo, type Lesson } from '../data/lessons'
import { reviewWords, saveResult, starsFor } from '../lib/lessons'
import { loadHistory, saveLesson } from '../lib/history'
import { addMistake } from '../lib/mistakes'
import History from './History'
import { lessonSummary, type Summary } from '../lib/summary'
import { addTopicWords, loadWords, saveWords } from '../lib/storage'
import { review, warmupWords } from '../lib/srs'
import { markEnglish } from '../lib/teacher/lang'
import LessonPhoto from '../components/LessonPhoto'
import Face from '../components/Face'
import Said from '../components/Said'
import BookRules from '../components/BookRules'
import Board, { RECENT } from '../components/Board'
import { heardWords, recentWords } from '../lib/board'
import { spokenUpTo } from '../lib/karaoke'
import { readAloud } from '../lib/readAloud'
import { micSupported, startMic, type Mic } from '../lib/teacher/mic'
import { createPlayer, type Player } from '../lib/teacher/player'
import { expectedTerms } from '../lib/teacher/keyterms'
import { openScribe, type Scribe, type ScribeHandlers } from '../lib/teacher/scribe'
import type { Profile, Word } from '../lib/types'
import { checkPhrase, fetchTts, getSttToken, splitSentences, talk, translateLine, type Turn, type VoiceError } from '../lib/voice'

type Item = {
  id: number
  role: 'user' | 'assistant'
  text: string
  hidden?: boolean // служебная реплика, открывающая урок
  correction?: Correction | null // undefined — ещё проверяем, null — ошибок нет
  unsure?: string[] // английские слова, которые распознаны неуверенно
}

type Phase = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking'

const SILENCE_MS = SILENCE_SECONDS * 1000
const SESSION_MS = LESSON_MINUTES * 60_000
// Слова из уроков и тем или уже вспомненные; слова, с которыми словарь появился у новой ученицы, ещё не учили.
const taught = (w: Word) => !!w.topic || w.box > 1
const AFTER_SPEECH_MS = 300
const MIN_LESSON_SECONDS = 5 * 60 // урок без метки засчитывается, только если шёл хотя бы столько
const MOOD_MS = 4000
const STUCK_MS = 45_000 // учитель «думает» или «говорит» дольше — что-то зависло
const FATAL = new Set(['limit', 'voice_off'])
const LONG_LESSON = 'Урок длился 30 минут — отличная работа! Сделайте перерыв и начните снова, когда захотите.'

const STATUS: Record<Phase, string> = {
  idle: 'Готова начать урок',
  connecting: 'Подключаюсь…',
  listening: 'Слушаю вас',
  thinking: 'думает…', // перед словом — имя учительницы
  speaking: 'говорит…',
}


const ERRORS: Record<VoiceError, string> = {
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
    fetchAudio: (t: string, s: AbortSignal, lang: 'ru' | 'en' | 'ko', slow?: boolean) => Promise<ArrayBuffer>,
    onError: (e: unknown) => void,
  ): Player
  getSttToken(): Promise<string>
  supported(): boolean
  translate?(text: string): Promise<string>
  topicWords?(profile: Profile, topic: string, known: string[]): Promise<TopicWord[]>
}

const realDeps: VoiceDeps = {
  createContext: () => new AudioContext(),
  startMic,
  openScribe: (token, h) => openScribe(token, h),
  createPlayer,
  getSttToken,
  supported: micSupported,
  translate: (text) => translateLine(text),
  topicWords: fetchTopicWords,
}

// Слова к теме без ошибок: при любом сбое — пустой список (тайм-аут внутри fetchTopicWords).
function wordsFor(deps: VoiceDeps, profile: Profile, topic: string): Promise<TopicWord[]> {
  if (!deps.topicWords) return Promise.resolve([])
  const known = loadWords().map((w) => w.word)
  return deps.topicWords(profile, topic, known).catch(() => [] as TopicWord[])
}

const hasEnglish = (text: string) => markEnglish(text).some((p) => p.en)

// Фраза ученика: если есть исправление — лишнее зачёркнуто красным, нужное подсвечено зелёным.
// Фраза целиком по-русски — это просьба перевести, а не ошибка: её не зачёркиваем.
const allRussian = (text: string) => !/[a-z\uAC00-\uD7A3]/i.test(text)

function Mine({ text, correction }: { text: string; correction?: Correction | null }) {
  if (!correction || allRussian(text)) return <>{text}</>
  return (
    <>
      {wordDiff(text, correction.fixed).map((p, i) => (
        <span key={i}>
          {i > 0 && ' '}
          {p.kind === 'same' ? p.text : p.kind === 'del' ? <del>{p.text}</del> : <ins>{p.text}</ins>}
        </span>
      ))}
    </>
  )
}

export default function Voice({
  profile,
  active = true,
  deps = realDeps,
  topic: topicProp = null,
  lesson = null,
  onClearTopic,
  onLessonDone,
  onAsk,
}: {
  profile: Profile
  active?: boolean
  deps?: VoiceDeps
  topic?: Topic | null
  lesson?: Lesson | null
  onClearTopic?: () => void
  onLessonDone?: () => void
  onAsk?: (rule: BookInfo['grammar'][number]) => void
}) {
  // Урок по программе работает как тема: свои слова, доска и раздел в словаре.
  const topic: Topic | null = useMemo(
    () => (lesson ? { id: `lesson-${lesson.id}`, ru: lessonTopicName(lesson), en: lesson.en, icon: 'book', tone: 'blue' } : topicProp),
    [lesson, topicProp],
  )
  const [items, setItems] = useState<Item[]>([])
  const [phase, setPhase] = useState<Phase>('idle')
  const [interim, setInterim] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  const convIdRef = useRef(crypto.randomUUID()) // один разговор — одна запись в истории
  const convForRef = useRef<string | null>(null) // о чём разговор на экране: id темы, урока или сценки, '' — свободный
  const publishRef = useRef<(() => void) | null>(null) // пересчитать итог и запись, если проверка фразы пришла после «Закончить»
  const beginner = profile.level === 'A1' || profile.level === 'A2'
  const [showTr, setShowTr] = useState(beginner)
  const [tr, setTr] = useState<Record<number, string>>({})
  const trAsked = useRef(new Set<number>())
  const streamingRef = useRef<number | null>(null)
  const topicRef = useRef(topic)
  const lessonRef = useRef(lesson)
  const onLessonDoneRef = useRef(onLessonDone)
  const doneRef = useRef<number | null>(null) // результат проверки из метки Анны
  const recordedRef = useRef(false) // урок уже засчитан
  const resumeRef = useRef(false) // этот запуск продолжает начатый урок
  const lessonSecsRef = useRef(0) // сколько секунд уже шёл текущий урок (по всем запускам)
  // Слова этого урока; показываем, только пока выбрана та же тема.
  const [lessonWords, setLessonWords] = useState<{ topicId: string; words: TopicWord[] } | null>(null)
  const wordsRef = useRef<{ topicId: string; words: TopicWord[] } | null>(null)
  const teachRef = useRef<TopicWord[]>([]) // слова, которые просим Анну учить в этом старте
  const warmRef = useRef<Word[]>([]) // старые слова для разминки в начале урока
  const recalledRef = useRef(new Set<string>()) // слова разминки, результат которых уже записан
  const showTrRef = useRef(showTr)
  useEffect(() => {
    topicRef.current = topic
    lessonRef.current = lesson
    onLessonDoneRef.current = onLessonDone
    showTrRef.current = showTr
  }, [topic, lesson, onLessonDone, showTr])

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
  const moodTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // Выражение лица Анны держится несколько секунд, потом лицо снова спокойное.
  function showMood(mood: Mood | null) {
    clearTimeout(moodTimer.current)
    const face = faceRef.current
    if (!face) return
    if (!mood) return face.removeAttribute('data-mood')
    face.setAttribute('data-mood', mood)
    moodTimer.current = setTimeout(() => faceRef.current?.removeAttribute('data-mood'), MOOD_MS)
  }

  function translate(id: number, text: string) {
    if (!deps.translate || trAsked.current.has(id) || !hasEnglish(text)) return
    trAsked.current.add(id)
    deps.translate(text).then(
      (t) => setTr((prev) => ({ ...prev, [id]: t })),
      () => trAsked.current.delete(id),
    )
  }

  // Перевод включили посреди урока — переводим уже сказанное.
  useEffect(() => {
    if (!showTr) return
    for (const it of itemsRef.current)
      if (it.role === 'assistant' && !it.hidden && it.text.trim() && it.id !== streamingRef.current) translate(it.id, it.text)
  }, [showTr])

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
    // До урока реплик нет: не прокручиваем, чтобы сверху были видны правила.
    if (!items.length && phase === 'idle') return
    // Длинную реплику (крупный текст, невысокий экран) показываем с начала, а не с последней кнопки под ней.
    const list = endRef.current?.parentElement
    const last = runningRef.current ? list?.querySelector<HTMLElement>('.line.teacher.last:nth-last-child(-n + 2)') : null
    const tall = !!list && !!last && last.offsetHeight > list.clientHeight - 24
    // Двигаем только сам список: scrollIntoView сдвинул бы и всю страницу.
    if (tall) list.scrollTop = last.offsetTop - (last.offsetParent === list ? 0 : list.offsetTop) - 8
    else endRef.current?.scrollIntoView?.({ block: 'end' })
  }, [items, interim, phase])

  // Караоке: пока Анна говорит, сказанное в её последней реплике яркое, остальное приглушено.
  const [karaoke, setKaraoke] = useState<{ id: number; pos: number } | null>(null)
  useEffect(() => {
    if (phase !== 'speaking' || typeof requestAnimationFrame !== 'function') return
    let raf = 0
    let seen = { id: -1, from: 0, seg: '', pos: 0 }
    const loop = () => {
      const now = playerRef.current?.now?.()
      const bot = [...itemsRef.current].reverse().find((it) => it.role === 'assistant' && !it.hidden)
      if (now && bot) {
        if (bot.id !== seen.id) seen = { id: bot.id, from: 0, seg: '', pos: 0 }
        // Новый кусок ищем после начала прошлого, чтобы повтор слова не сбивал подсветку назад.
        const r = spokenUpTo(bot.text, now.text, now.frac, seen.from)
        if (r) {
          if (now.text !== seen.seg) seen.from = r.start
          seen.seg = now.text
          if (r.pos !== seen.pos) {
            seen.pos = r.pos
            setKaraoke({ id: bot.id, pos: r.pos })
          }
        }
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [phase])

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
    let msg = message
    if (wasRunning) {
      dropEmptyBot()
      const words = wordsRef.current?.words ?? []
      const texts = itemsRef.current.filter((it) => it.role === 'assistant').map((it) => it.text)
      const heard = words.length ? heardWords(words, texts).size : 0
      const tp = topicRef.current
      const lp = lessonRef.current
      const title = lp ? `${lessonLabel(lp)}: ${lp.ru}` : tp?.scene ? `Сценка: ${tp.ru}` : tp ? `Тема: ${tp.ru}` : 'Свободный разговор'
      const id = convIdRef.current
      const at = Date.now()
      const publish = () => {
        if (runningRef.current || convIdRef.current !== id) return
        setSummary(lessonSummary(itemsRef.current, heard))
        const lines = itemsRef.current
          .filter((it) => !it.hidden && it.text.trim())
          .map((it) => (it.correction ? { role: it.role, text: it.text, fixed: it.correction.fixed } : { role: it.role, text: it.text }))
        if (lines.some((x) => x.role === 'user')) saveLesson({ id, at, title, lines })
      }
      publishRef.current = publish
      publish()
      const secs = startedAtRef.current > 0 ? (Date.now() - startedAtRef.current) / 1000 : 0
      if (secs > 0) addPractice(secs)
      const l = lessonRef.current
      if (l && !recordedRef.current) {
        lessonSecsRef.current += secs
        let done: string | null = null
        // Анна уже поставила метку (например, мама нажала «Закончить» во время прощания) — засчитываем по ней.
        if (doneRef.current !== null) done = recordLesson(l, starsFor(doneRef.current))
        // Страховка: метки нет, но урок по сути пройден — засчитываем на 1 звезду.
        else if (lessonSecsRef.current >= MIN_LESSON_SECONDS && allWordsHeard()) done = recordLesson(l, 1)
        if (done) msg = msg ? `${msg} ${done}` : done
      }
    }
    startedAtRef.current = 0
    go('idle')
    if (msg) setNotice(msg)
  }

  function allWordsHeard(): boolean {
    const words = wordsRef.current?.words ?? []
    if (words.length === 0) return false
    const texts = itemsRef.current.filter((it) => it.role === 'assistant').map((it) => it.text)
    return heardWords(words, texts).size === words.length
  }

  // Анна отметила, вспомнила ли ученица слово разминки: переносим слово на нужный срок повторения.
  function saveRecalls(recalls: Recall[]) {
    const fresh = recalls.filter(
      (r) => !recalledRef.current.has(r.word) && warmRef.current.some((w) => w.word.toLowerCase() === r.word),
    )
    if (fresh.length === 0) return
    const now = Date.now()
    const ws = loadWords().map((w) => {
      const r = fresh.find((x) => x.word === w.word.toLowerCase())
      return r ? review(w, r.ok, now) : w
    })
    for (const r of fresh) recalledRef.current.add(r.word)
    saveWords(ws)
  }

  function recordLesson(l: Lesson, stars: 1 | 2 | 3): string {
    recordedRef.current = true
    saveResult(l.id, stars)
    onLessonDoneRef.current?.()
    return `${lessonLabel(l)} пройден: ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}. Следующий урок — на главной.`
  }

  function fail(e: unknown) {
    const err = (e instanceof Error ? e.message : 'server') as VoiceError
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

  // Подсказываем распознаванию, что сейчас, скорее всего, прозвучит: слова из реплики учителя, урока и разминки.
  function hintWords(said: string) {
    const words = [...(wordsRef.current?.words ?? []), ...warmRef.current].map((w) => w.word)
    scribeRef.current?.expect(expectedTerms(said, words, currentTarget()))
  }

  async function answer(text: string | null) {
    const turn = turnRef.current
    const userItem: Item =
      text === null
        ? {
            id: nextId.current++,
            role: 'user',
            text: lessonRef.current
              ? resumeRef.current
                ? lessonResume(lessonRef.current, teachRef.current)
                : lessonPlan(lessonRef.current, teachRef.current, warmRef.current)
              : topicRef.current?.scene
                ? sceneStart(topicRef.current.scene, itemsRef.current.some((it) => !it.hidden))
                : lessonStart(topicRef.current?.en, teachRef.current, resumeRef.current ? [] : warmRef.current),
            hidden: true,
          }
        : { id: nextId.current++, role: 'user', text }
    const history: Turn[] = [...itemsRef.current, userItem]
      .filter((it) => it.text.trim())
      .map((it) => ({ role: it.role, text: it.text }))
    const botItem: Item = { id: nextId.current++, role: 'assistant', text: '' }
    streamingRef.current = botItem.id
    setAll([...itemsRef.current, userItem, botItem])
    go('thinking')

    if (text !== null) {
      // Проверка идёт параллельно и не задерживает ответ.
      checkPhrase(profile, text).then(
        (c) => {
          patch(userItem.id, { correction: c })
          if (c) addMistake(text, c.fixed, c.explanation)
          publishRef.current?.()
        },
        () => {
          patch(userItem.id, { correction: null })
          publishRef.current?.()
        },
      )
    }

    const ctrl = new AbortController()
    abortRef.current = ctrl
    const player = playerRef.current
    if (!player) return
    let raw = ''
    let shown = ''
    let spoken = 0 // сколько символов показанного текста уже отдано в озвучку
    try {
      await talk(
        profile,
        history,
        (chunk) => {
          if (turn !== turnRef.current) return
          raw += chunk
          // Метку окончания урока не показываем и не озвучиваем.
          const { text, score, mood, recalls } = cleanReply(raw)
          if (score !== null) doneRef.current = score
          saveRecalls(recalls)
          if (mood) showMood(mood)
          shown = text
          spoken = Math.min(spoken, text.length)
          patch(botItem.id, { text: shown })
          const tail = text.slice(spoken)
          const { done, rest } = splitSentences(tail)
          spoken += tail.length - rest.length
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
    streamingRef.current = null
    const end = cleanReply(raw, true)
    if (end.score !== null) doneRef.current = end.score
    saveRecalls(end.recalls)
    if (end.text !== shown) {
      shown = end.text
      patch(botItem.id, { text: shown })
    }
    hintWords(shown)
    if (showTrRef.current) translate(botItem.id, shown)
    const last = shown.slice(Math.min(spoken, shown.length)).trim()
    if (last) {
      player.say(last)
      go('speaking')
    }
    player.whenDone(() => {
      if (turn !== turnRef.current) return
      // Анна закончила урок: засчитываем и останавливаемся, когда она договорит.
      const l = lessonRef.current
      if (l && doneRef.current !== null && !recordedRef.current) {
        const msg = recordLesson(l, starsFor(doneRef.current))
        return stopAll(msg)
      }
      listenAgain()
    })
  }

  async function start() {
    setNotice(null)
    setSummary(null)
    runningRef.current = true
    const session = ++sessionRef.current
    const stale = () => session !== sessionRef.current
    // Звук создаём прямо в нажатии: иначе телефон (особенно iPhone) не даст его включить.
    const ctx = deps.createContext()
    ctxRef.current = ctx
    void ctx.resume?.().catch(() => {})
    go('connecting')
    // Новый урок на тему: ИИ подбирает слова, пока включаются микрофон и распознавание.
    // Слова берём заново для нового урока или новой темы; при продолжении той же темы их не повторяем.
    const t = topicRef.current
    const l = lessonRef.current
    publishRef.current = null
    // Выбрали другую тему, урок или сценку: прошлый разговор уже в истории, этот начинается с чистого листа.
    const about = t?.id ?? ''
    if (convForRef.current !== about && itemsRef.current.length > 0) resetConversation()
    convForRef.current = about
    // Пройденный урок, начатый снова, идёт с начала; новый урок — с чистого разговора.
    const again = !!l && recordedRef.current
    const fresh = !!t && (again || itemsRef.current.length === 0 || wordsRef.current?.topicId !== t.id)
    if (l && fresh && itemsRef.current.length > 0) resetConversation()
    doneRef.current = null
    recordedRef.current = false
    if (fresh) lessonSecsRef.current = 0
    // Продолжение урока: те же слова, без повторного начала.
    resumeRef.current = !!l && !fresh
    teachRef.current = resumeRef.current ? (wordsRef.current?.words ?? []) : []
    // Разминка: несколько слов, которым пора на повторение. Берём до того, как добавятся новые слова урока.
    // На своей теме спрашиваем только слова этой темы (на новой теме разминки нет), в программе — слова прошлых уроков.
    if (fresh && !l?.review && !t?.scene) {
      const all = loadWords()
      warmRef.current = warmupWords(l ? all.filter(taught) : all.filter((w) => w.topic === t?.ru), Date.now())
      recalledRef.current = new Set()
    }
    if (!t || t.scene) warmRef.current = []
    // В сценке новых слов нет: Анна играет роль, а не учит.
    // Урок по книге: слова берём из книги, а не подбираем; буквы азбуки в словарь не сохраняем.
    const book = l?.book
    const wordsP =
      fresh && t && !l?.review && !t.scene && book?.part !== 'abc'
        ? book
          ? Promise.resolve<TopicWord[]>(book.words)
          : wordsFor(deps, profile, t.en)
        : null
    if (fresh && t && book?.part === 'abc') {
      wordsRef.current = { topicId: t.id, words: book.words }
      teachRef.current = book.words
      setLessonWords({ topicId: t.id, words: book.words })
    }
    if (fresh && t && l?.review) {
      // Повторение: новых слов нет, Анна повторяет слова, выученные в уроках раздела.
      const old = reviewWords(l, loadWords()).map((w) => ({ word: w.word, translation: w.translation }))
      wordsRef.current = { topicId: t.id, words: old }
      teachRef.current = old
      setLessonWords(old.length > 0 ? { topicId: t.id, words: old } : null)
    }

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
      token = await deps.getSttToken()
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
      onUnsure: (words, t) => {
        if (stale()) return
        const mine = [...itemsRef.current].reverse().find((it) => it.role === 'user' && !it.hidden)
        if (mine && mine.text === t.trim()) patch(mine.id, { unsure: words })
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
    playerRef.current = deps.createPlayer(ctx, (t, s, lang, slow) => fetchTts(t, s, lang, undefined, slow), (e) => {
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

    if (wordsP && t) {
      const got = await wordsP
      if (stale()) return
      // Показываем и учим только то, чего в словаре действительно не было.
      // Эмодзи и фото не хранятся в словаре — берём их из ответа сервера.
      const pics = new Map(got.map((w) => [w.word.trim().toLowerCase(), w]))
      const saved = addTopicWords(got, t.ru).added
      // По книге учим все слова урока, даже уже знакомые; в словарь добавляются только новые.
      const added = (book ? got : saved).map((w): TopicWord => {
        const p = pics.get(w.word.toLowerCase())
        const tw: TopicWord = { word: w.word, translation: w.translation }
        if (p?.emoji) tw.emoji = p.emoji
        if (p?.photo) tw.photo = p.photo
        return tw
      })
      wordsRef.current = { topicId: t.id, words: added }
      teachRef.current = added
      setLessonWords(added.length > 0 ? { topicId: t.id, words: added } : null)
    }

    // Урок начинает учитель.
    hintWords('')
    void answer(null)
  }

  // Анна повторяет свою последнюю фразу медленнее, без нового вопроса к ней; потом снова слушаем.
  function repeatSlow(text: string) {
    const player = playerRef.current
    if (!runningRef.current || !player || phaseRef.current !== 'listening') return
    cutTurn()
    const turn = turnRef.current
    go('speaking')
    player.say(text, { slow: true })
    player.whenDone(() => {
      if (turn === turnRef.current) listenAgain()
    })
  }

  function interrupt() {
    if (!runningRef.current) return
    cutTurn()
    dropEmptyBot()
    listenAgain()
  }

  function resetConversation() {
    convIdRef.current = crypto.randomUUID()
    setAll([])
    setLessonWords(null)
    wordsRef.current = null
    teachRef.current = []
    setTr({})
    trAsked.current.clear()
  }

  function clear() {
    if (items.length > 0 && !window.confirm('Начать новый урок? Этот разговор исчезнет с экрана.')) return
    resetConversation()
    setNotice(null)
    setSummary(null)
    recordedRef.current = false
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
  const boardWords = topic && lessonWords?.topicId === topic.id ? lessonWords.words : []
  const botTexts = visible.filter((it) => it.role !== 'user').map((it) => it.text)
  const heard = heardWords(boardWords, botTexts)
  const current = heardWords(boardWords, botTexts.slice(-1))
  const lastBot = [...visible].reverse().find((it) => it.role === 'assistant')?.id

  const board = boardWords.length > 0 && (
    <Board
      words={boardWords}
      heard={heard}
      current={current}
      recent={recentWords(boardWords, botTexts, RECENT)}
      // Буквы азбуки видны сразу: их проходят по порядку, как в книге.
      done={(!running && visible.length > 0) || lesson?.book?.part === 'abc'}
      onSay={running ? undefined : (w) => readAloud(w)}
    />
  )
  const rules = lesson?.book?.part === 'lesson' && (
    <BookRules grammar={lesson.book.grammar} onAsk={running ? undefined : onAsk} practice={!running} />
  )

  if (showHistory && !running) return <History onClose={() => setShowHistory(false)} />

  return (
    <div className={`chat call ${running ? 'on' : 'off'}`}>
      <h1 className="sr-only">Урок</h1>
      <div className="call-head">
        {lesson && <LessonPhoto id={lesson.id} />}
        <div className="call-top">
          {topic ? (
            <span className="call-topic">
              <span className="call-topic-label">{lesson ? `${lessonLabel(lesson)} · ` : topic.scene ? 'Сценка: ' : 'Тема: '}</span>
              {lesson ? lesson.ru : topic.ru}
              {!running && onClearTopic && (
                <button type="button" className="topic-x" aria-label={lesson ? 'Выйти из урока' : 'Убрать тему'} onClick={onClearTopic}>
                  <Icon name="close" size={18} />
                </button>
              )}
            </span>
          ) : (
            <span className="call-topic free">Свободный разговор</span>
          )}
          {!running && visible.length > 0 && (
            <button type="button" className="call-new" onClick={clear}>
              Новый урок
            </button>
          )}
        </div>
        <div className="call-stage">
          <div className="orb" data-phase={phase} aria-hidden="true">
            <span className="orb-ring r2" />
            <span className="orb-ring r1" />
            <span className="orb-core">
              <Face ref={faceRef} />
            </span>
          </div>
          <div className="sr-only">{target().teacherRu.nom}</div>
          <div className="call-status" data-phase={phase} role="status">
            <span className="call-dot" aria-hidden="true" />
            {phase === 'thinking' || phase === 'speaking' ? `${target().teacherRu.nom} ${STATUS[phase]}` : STATUS[phase]}
          </div>
        </div>
      </div>

      {/* Во время урока доска и правила стоят над текстом, без урока — прокручиваются вместе с ним. */}
      {running && board}
      {running && rules}

      <div className="chat-list call-list" aria-live="polite">
        {!running && board}
        {!running && rules}
        {visible.length === 0 && !running && (
          <div className="call-intro">
            <p>
              {lesson
                ? `${lessonLabel(lesson)}${lesson.book?.part === 'lesson' ? ` (стр. ${lesson.book.page})` : ''}: ${lesson.goal.toLowerCase()}.`
                : topic?.scene
                  ? `Задание: ${topic.scene.task}`
                  : topic
                  ? `${target().teacherRu.nom} начнёт урок на тему «${topic.ru}».`
                  : `${target().teacherRu.nom} поздоровается и предложит тему.`}{' '}
              Отвечайте
              голосом {target().ruIn}.
            </p>
            <p>Не знаете слово — скажите его по-русски, {target().teacherRu.nom} подскажет. Закончили фразу — просто помолчите секунду.</p>
            {loadHistory().length > 0 && (
              <button type="button" className="call-new" onClick={() => setShowHistory(true)}>
                Прошлые уроки
              </button>
            )}
          </div>
        )}
        {visible.map((it) =>
          it.role === 'user' ? (
            <div key={it.id} className="line me">
              <div className="said">
                <Mine text={it.text} correction={it.correction} />
              </div>
              {it.correction && (
                <div className="fix">
                  <div className="fix-label">{allRussian(it.text) ? `${target().ruIn[0].toUpperCase()}${target().ruIn.slice(1)}` : 'Лучше сказать'}</div>
                  <div className="fix-text" lang={target().id}>
                    {it.correction.fixed}
                  </div>
                  <Reading text={it.correction.fixed} />
                  <div className="fix-why">{it.correction.explanation}</div>
                </div>
              )}
              {it.unsure && it.unsure.length > 0 && (
                <div className="unsure">
                  <div className="unsure-label">Не совсем расслышала. Послушайте и скажите ещё раз чётко:</div>
                  {running && phase === 'listening' && (
                    <div className="unsure-words" lang={target().id}>
                      {it.unsure.map((w) => (
                        <button key={w} type="button" className="slow-btn" onClick={() => repeatSlow(w)}>
                          <Icon name="speaker" size={20} />
                          {w}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div key={it.id} className={`line teacher${it.id === lastBot ? ' last' : ''}`}>
              {it.text ? (
                <>
                  <Said text={it.text} upTo={phase === 'speaking' && karaoke?.id === it.id ? karaoke.pos : undefined} />
                  <Reading text={it.text} className="line-reading" />
                </>
              ) : (
                <span className="typing" aria-label={`${target().teacherRu.nom} думает`}>
                  <span />
                  <span />
                  <span />
                </span>
              )}
              {showTr && tr[it.id] && <div className="tr">{tr[it.id]}</div>}
              {running && phase === 'listening' && it.id === lastBot && it.text.trim() && (
                <button type="button" className="slow-btn" onClick={() => repeatSlow(it.text)}>
                  <Icon name="repeat" size={20} />
                  Повторить медленнее
                </button>
              )}
            </div>
          ),
        )}
        {!running && summary && (
          <section className="lesson-summary" aria-label="Итог урока">
            <h2>Итог урока</h2>
            <p>
              Фраз {target().ruIn}: {summary.phrases}, без ошибок: {summary.clean}.
            </p>
            {summary.words > 0 && <p>Новых слов прозвучало: {summary.words}.</p>}
            {summary.main ? (
              <>
                <div className="fix">
                  <div className="fix-label">Запомните</div>
                  <div className="sum-said">
                    <del>{summary.main.said}</del>
                  </div>
                  <div className="fix-text" lang={target().id}>
                    {summary.main.fixed}
                  </div>
                  <Reading text={summary.main.fixed} />
                  <div className="fix-why">{summary.main.explanation}</div>
                </div>
                <p className="hint">Исправленные фразы сохранены в словаре, в разделе «Мои ошибки».</p>
              </>
            ) : (
              summary.phrases > 0 && summary.clean === summary.phrases && <p>Ошибок не было. Отлично.</p>
            )}
          </section>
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
        <button
          type="button"
          className={`ctl side${showTr ? ' pressed' : ''}`}
          aria-pressed={showTr}
          onClick={() => setShowTr((v) => !v)}
        >
          <Icon name="translate" size={26} />
          Перевод
        </button>
        {!running ? (
          <button type="button" className="ctl main" onClick={() => void start()}>
            <Icon name="mic" size={30} />
            Начать урок
          </button>
        ) : phase === 'speaking' || phase === 'thinking' ? (
          <button type="button" className="ctl main warn" onClick={interrupt}>
            <Icon name="hand" size={30} />
            Перебить
          </button>
        ) : (
          <div className={`ctl main live${phase === 'listening' ? ' hot' : ''}`} aria-hidden="true">
            <Icon name="mic" size={30} />
            {phase === 'listening' ? 'Говорите' : 'Минутку'}
          </div>
        )}
        {running ? (
          <button type="button" className="ctl side" onClick={() => stopAll()}>
            <Icon name="hangup" size={26} />
            Закончить
          </button>
        ) : (
          <span className="ctl side ghost" aria-hidden="true" />
        )}
      </div>
    </div>
  )
}
