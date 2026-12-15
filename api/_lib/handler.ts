import { createHash, timingSafeEqual } from 'node:crypto'
import { buildCheckPrompt, buildSystemPrompt, buildVoicePrompt, buildWordsPrompt, parseWords } from '../../src/lib/prompt.js'
import type { Level, Profile } from '../../src/lib/types.js'

export type ChatMsg = { role: 'user' | 'assistant'; content: string }

export type BaseDeps = {
  accessCode: string
  limit: number
  counter: Map<string, number>
}

export type Deps = BaseDeps & {
  callModel: (system: string, msgs: ChatMsg[]) => Promise<string>
}

export type Result = { status: number; json: unknown }

const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2']
const MAX_MESSAGES = 20
// Реплики ассистента приходят как JSON (reply + correction + newWords), поэтому лимит выше.
const MAX_USER_CHARS = 2000
const MAX_ASSISTANT_CHARS = 4000
const MAX_TOTAL_CHARS = 16000
const MAX_CHECK_CHARS = 500

function sameCode(a: string | undefined, b: string): boolean {
  const h = (v: string) => createHash('sha256').update(v).digest()
  return timingSafeEqual(h(a ?? ''), h(b)) && a !== undefined
}

const bad: Result = { status: 400, json: { error: 'bad_request' } }

function parseProfile(profile: unknown): Profile | null {
  if (typeof profile !== 'object' || profile === null) return null
  const { age, level } = profile as Record<string, unknown>
  if (typeof age !== 'number' || !Number.isFinite(age)) return null
  if (typeof level !== 'string' || !LEVELS.includes(level as Level)) return null
  return { age, level: level as Level }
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

// Код и дневной лимит; null — можно продолжать. Лимит у каждого вида запросов свой.
function gate(code: string | undefined, deps: BaseDeps): Result | null {
  if (!deps.accessCode) return { status: 500, json: { error: 'not_configured' } }
  if (!sameCode(code, deps.accessCode)) return { status: 401, json: { error: 'bad_code' } }
  return null
}

function takeQuota(kind: string, code: string | undefined, deps: BaseDeps): Result | null {
  const key = `${kind}|${code}|${new Date().toISOString().slice(0, 10)}`
  const used = deps.counter.get(key) ?? 0
  if (used >= deps.limit) return { status: 429, json: { error: 'limit' } }
  deps.counter.set(key, used + 1)
  return null
}

export async function handle(
  req: { code: string | undefined; body: unknown },
  deps: Deps,
): Promise<Result> {
  const denied = gate(req.code, deps)
  if (denied) return denied
  const parsed = parseBody(req.body)
  if (!parsed) return bad
  const over = takeQuota('chat', req.code, deps)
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
  req: { code: string | undefined; body: unknown; signal?: AbortSignal },
  deps: TalkDeps,
  sink: Sink,
): Promise<void> {
  const denied = gate(req.code, deps)
  if (denied) return sink.json(denied.status, denied.json)
  const parsed = parseBody(req.body)
  if (!parsed) return sink.json(bad.status, bad.json)
  const over = takeQuota('talk', req.code, deps)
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
  req: { code: string | undefined; body: unknown },
  deps: Deps,
): Promise<Result> {
  const denied = gate(req.code, deps)
  if (denied) return denied
  if (typeof req.body !== 'object' || req.body === null) return bad
  const { text } = req.body as Record<string, unknown>
  const profile = parseProfile((req.body as Record<string, unknown>).profile)
  if (!profile || typeof text !== 'string' || !text.trim() || text.length > MAX_CHECK_CHARS) return bad
  const over = takeQuota('check', req.code, deps)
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
  req: { code: string | undefined; body: unknown },
  deps: Deps,
): Promise<Result> {
  const denied = gate(req.code, deps)
  if (denied) return denied
  if (typeof req.body !== 'object' || req.body === null) return bad
  const { topic, known } = req.body as Record<string, unknown>
  const profile = parseProfile((req.body as Record<string, unknown>).profile)
  if (!profile || typeof topic !== 'string' || !topic.trim() || topic.length > MAX_TOPIC_CHARS) return bad
  if (!Array.isArray(known) || known.length > MAX_KNOWN) return bad
  if (!known.every((k) => typeof k === 'string' && k.length <= MAX_WORD_CHARS)) return bad
  const over = takeQuota('words', req.code, deps)
  if (over) return over
  const knownWords = known as string[]
  try {
    const raw = await deps.callModel(buildWordsPrompt(profile, topic.trim(), knownWords), [
      { role: 'user', content: `Choose the words for the topic "${topic.trim()}".` },
    ])
    return { status: 200, json: { words: parseWords(raw, knownWords) } }
  } catch {
    return { status: 502, json: { error: 'upstream' } }
  }
}

export type TranslateDeps = BaseDeps & { translate: (text: string) => Promise<string> }

export async function handleTranslate(
  req: { code: string | undefined; body: unknown },
  deps: TranslateDeps,
): Promise<Result> {
  const denied = gate(req.code, deps)
  if (denied) return denied
  if (typeof req.body !== 'object' || req.body === null) return bad
  const { text } = req.body as Record<string, unknown>
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_CHECK_CHARS) return bad
  const over = takeQuota('translate', req.code, deps)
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

export async function handleSttToken(req: { code: string | undefined }, deps: SttDeps): Promise<Result> {
  const denied = gate(req.code, deps)
  if (denied) return denied
  if (!deps.configured) return voiceOff
  const over = takeQuota('stt', req.code, deps)
  if (over) return over
  try {
    return { status: 200, json: { token: await deps.createToken() } }
  } catch {
    return { status: 502, json: { error: 'upstream' } }
  }
}

export type TtsDeps = BaseDeps & {
  configured: boolean
  synth: (text: string, signal?: AbortSignal, lang?: 'ru' | 'en') => Promise<ArrayBuffer>
}
export type TtsResult = Result & { audio?: ArrayBuffer }

export async function handleTts(
  req: { code: string | undefined; body: unknown; signal?: AbortSignal },
  deps: TtsDeps,
): Promise<TtsResult> {
  const denied = gate(req.code, deps)
  if (denied) return denied
  if (!deps.configured) return voiceOff
  const b = typeof req.body === 'object' && req.body !== null ? (req.body as Record<string, unknown>) : {}
  const text = b.text
  const lang = b.lang === 'ru' || b.lang === 'en' ? b.lang : undefined
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_TTS_CHARS) return bad
  const over = takeQuota('tts', req.code, deps)
  if (over) return over
  try {
    return { status: 200, json: null, audio: await deps.synth(text.trim(), req.signal, lang) }
  } catch {
    return { status: 502, json: { error: 'upstream' } }
  }
}
