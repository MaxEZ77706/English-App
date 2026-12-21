import { buildCheckPrompt, buildSystemPrompt, buildVoicePrompt, buildWordsPrompt, parseWords, type TopicWord } from '../../src/lib/prompt.js'
import type { Level, Profile } from '../../src/lib/types.js'

export type ChatMsg = { role: 'user' | 'assistant'; content: string }

export type BaseDeps = {
  limit: number
  counter: Map<string, number>
}

export type Deps = BaseDeps & {
  callModel: (system: string, msgs: ChatMsg[]) => Promise<string>
  // Фото к словам (Pixabay); нет ключа — нет и фото.
  findPhoto?: (query: string, word: string) => Promise<string | null>
}

export type Result = { status: number; json: unknown }

const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2']
const MAX_MESSAGES = 20
// Реплики ассистента приходят как JSON (reply + correction + newWords), поэтому лимит выше.
const MAX_USER_CHARS = 8000 // план урока по книге (слова, правила грамматики, диалог) длинный
const MAX_ASSISTANT_CHARS = 4000
const MAX_TOTAL_CHARS = 24000 // чтобы длинный план урока не выпадал из разговора
const MAX_CHECK_CHARS = 500

const bad: Result = { status: 400, json: { error: 'bad_request' } }

function parseProfile(profile: unknown): Profile | null {
  if (typeof profile !== 'object' || profile === null) return null
  const { age, level, lang } = profile as Record<string, unknown>
  if (typeof age !== 'number' || !Number.isFinite(age)) return null
  if (typeof level !== 'string' || !LEVELS.includes(level as Level)) return null
  return lang === 'ko' ? { age, level: level as Level, lang: 'ko' } : { age, level: level as Level }
}

function parseBody(body: unknown): { profile: Profile; messages: ChatMsg[] } | null {
  if (typeof body !== 'object' || body === null) return null
  const { messages } = body as Record<string, unknown>
  const profile = parseProfile((body as Record<string, unknown>).profile)
  if (!profile) return null
  if (!Array.isArray(messages) || messages.length === 0) return null
  for (const m of messages) {
    if (typeof m !== 'object' || m === null) return null
    const { role, content } = m as Record<string, unknown>
    if (role !== 'user' && role !== 'assistant') return null
    if (typeof content !== 'string') return null
    if (content.length > (role === 'user' ? MAX_USER_CHARS : MAX_ASSISTANT_CHARS)) return null
  }
  const all = (messages as ChatMsg[]).map((m) => ({ role: m.role, content: m.content }))
  if (all[all.length - 1].role !== 'user') return null
  let kept = all.slice(-MAX_MESSAGES)
  // Бюджет символов: вместо отказа отбрасываем самые старые сообщения.
  const total = (xs: ChatMsg[]) => xs.reduce((n, m) => n + m.content.length, 0)
  while (kept.length > 1 && total(kept) > MAX_TOTAL_CHARS) kept = kept.slice(1)
  // Диалог должен начинаться с реплики пользователя.
  while (kept.length > 0 && kept[0].role !== 'user') kept = kept.slice(1)
  return { profile, messages: kept }
}

// Дневной лимит, общий для всех: у каждого вида запросов свой счётчик.
function takeQuota(kind: string, deps: BaseDeps): Result | null {
  const key = `${kind}|${new Date().toISOString().slice(0, 10)}`
  const used = deps.counter.get(key) ?? 0
  if (used >= deps.limit) return { status: 429, json: { error: 'limit' } }
  deps.counter.set(key, used + 1)
  return null
}

export async function handle(
  req: { body: unknown },
  deps: Deps,
): Promise<Result> {
  const parsed = parseBody(req.body)
  if (!parsed) return bad
  const over = takeQuota('chat', deps)
  if (over) return over

  try {
    const raw = await deps.callModel(buildSystemPrompt(parsed.profile), parsed.messages)
    return { status: 200, json: { raw } }
  } catch {
    return { status: 502, json: { error: 'upstream' } }
  }
}

/* ---------- Голосовой режим ---------- */

export type Sink = {
  json(status: number, body: unknown): void
  begin(): void
  write(text: string): void
  end(): void
}

export type TalkDeps = BaseDeps & {
  stream: (system: string, msgs: ChatMsg[], onText: (t: string) => void, signal?: AbortSignal) => Promise<void>
}

// Потоковая реплика. Ошибка до первого текста — 502; после — поток просто заканчивается.
export async function runTalk(
  req: { body: unknown; signal?: AbortSignal },
  deps: TalkDeps,
  sink: Sink,
): Promise<void> {
  const parsed = parseBody(req.body)
  if (!parsed) return sink.json(bad.status, bad.json)
  const over = takeQuota('talk', deps)
  if (over) return sink.json(over.status, over.json)

  let started = false
  try {
    await deps.stream(buildVoicePrompt(parsed.profile), parsed.messages, (t) => {
      if (!t) return
      if (!started) {
        started = true
        sink.begin()
      }
      sink.write(t)
    }, req.signal)
  } catch {
    /* ниже */
  }
  if (!started) return sink.json(502, { error: 'upstream' })
  sink.end()
}

export async function handleCheck(
  req: { body: unknown },
  deps: Deps,
): Promise<Result> {
  if (typeof req.body !== 'object' || req.body === null) return bad
  const { text } = req.body as Record<string, unknown>
  const profile = parseProfile((req.body as Record<string, unknown>).profile)
  if (!profile || typeof text !== 'string' || !text.trim() || text.length > MAX_CHECK_CHARS) return bad
  const over = takeQuota('check', deps)
  if (over) return over

  try {
    const raw = await deps.callModel(buildCheckPrompt(profile), [{ role: 'user', content: text }])
    return { status: 200, json: { raw } }
  } catch {
    return { status: 502, json: { error: 'upstream' } }
  }
}

/* ---------- Новые слова по теме ---------- */

const MAX_TOPIC_CHARS = 60
const MAX_KNOWN = 300
const MAX_WORD_CHARS = 60

export async function handleWords(
  req: { body: unknown },
  deps: Deps,
): Promise<Result> {
  if (typeof req.body !== 'object' || req.body === null) return bad
  const { topic, known } = req.body as Record<string, unknown>
  const profile = parseProfile((req.body as Record<string, unknown>).profile)
  if (!profile || typeof topic !== 'string' || !topic.trim() || topic.length > MAX_TOPIC_CHARS) return bad
  if (!Array.isArray(known) || known.length > MAX_KNOWN) return bad
  if (!known.every((k) => typeof k === 'string' && k.length <= MAX_WORD_CHARS)) return bad
  const over = takeQuota('words', deps)
  if (over) return over
  const knownWords = known as string[]
  try {
    const raw = await deps.callModel(buildWordsPrompt(profile, topic.trim(), knownWords), [
      { role: 'user', content: `Choose the words for the topic "${topic.trim()}".` },
    ])
    const words = await withPhotos(parseWords(raw, knownWords), deps.findPhoto)
    return { status: 200, json: { words } }
  } catch {
    return { status: 502, json: { error: 'upstream' } }
  }
}

// Ищет фото ко всем словам сразу; что не нашлось, остаётся с эмодзи. Запрос к фотобанку наружу не отдаём.
async function withPhotos(words: TopicWord[], find?: (q: string, word: string) => Promise<string | null>): Promise<TopicWord[]> {
  return Promise.all(
    words.map(async ({ photoQuery, ...w }) => {
      if (!find || !photoQuery) return w
      const photo = await find(photoQuery, w.word).catch(() => null)
      return photo ? { ...w, photo } : w
    }),
  )
}

export type TranslateDeps = BaseDeps & { translate: (text: string) => Promise<string> }

export async function handleTranslate(
  req: { body: unknown },
  deps: TranslateDeps,
): Promise<Result> {
  if (typeof req.body !== 'object' || req.body === null) return bad
  const { text } = req.body as Record<string, unknown>
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_CHECK_CHARS) return bad
  const over = takeQuota('translate', deps)
  if (over) return over
  try {
    return { status: 200, json: { text: await deps.translate(text.trim()) } }
  } catch {
    return { status: 502, json: { error: 'upstream' } }
  }
}

/* ---------- Голос учителя (ElevenLabs) ---------- */

const MAX_TTS_CHARS = 400
const voiceOff: Result = { status: 503, json: { error: 'voice_not_configured' } }

export type SttDeps = BaseDeps & { configured: boolean; createToken: () => Promise<string> }

export async function handleSttToken(deps: SttDeps): Promise<Result> {
  if (!deps.configured) return voiceOff
  const over = takeQuota('stt', deps)
  if (over) return over
  try {
    return { status: 200, json: { token: await deps.createToken() } }
  } catch {
    return { status: 502, json: { error: 'upstream' } }
  }
}

export type TtsDeps = BaseDeps & {
  configured: boolean
  synth: (text: string, signal?: AbortSignal, lang?: 'ru' | 'en' | 'ko', slow?: boolean) => Promise<ArrayBuffer>
}
export type TtsResult = Result & { audio?: ArrayBuffer }

export async function handleTts(
  req: { body: unknown; signal?: AbortSignal },
  deps: TtsDeps,
): Promise<TtsResult> {
  if (!deps.configured) return voiceOff
  const b = typeof req.body === 'object' && req.body !== null ? (req.body as Record<string, unknown>) : {}
  const text = b.text
  const lang = b.lang === 'ru' || b.lang === 'en' || b.lang === 'ko' ? b.lang : undefined
  const slow = b.slow === true
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_TTS_CHARS) return bad
  const over = takeQuota('tts', deps)
  if (over) return over
  try {
    const audio = slow ? await deps.synth(text.trim(), req.signal, lang, true) : await deps.synth(text.trim(), req.signal, lang)
    return { status: 200, json: null, audio }
  } catch {
    return { status: 502, json: { error: 'upstream' } }
  }
}
