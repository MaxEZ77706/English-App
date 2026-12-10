import { createHash, timingSafeEqual } from 'node:crypto'
import { buildSystemPrompt } from '../../src/lib/prompt.js'
import type { Level, Profile } from '../../src/lib/types.js'

export type ChatMsg = { role: 'user' | 'assistant'; content: string }

export type Deps = {
  accessCode: string
  limit: number
  counter: Map<string, number>
  callModel: (system: string, msgs: ChatMsg[]) => Promise<string>
}

export type Result = { status: number; json: unknown }

const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2']
const MAX_MESSAGES = 20
// Реплики ассистента приходят как JSON (reply + correction + newWords), поэтому лимит выше.
const MAX_USER_CHARS = 2000
const MAX_ASSISTANT_CHARS = 4000
const MAX_TOTAL_CHARS = 16000

function sameCode(a: string | undefined, b: string): boolean {
  const h = (v: string) => createHash('sha256').update(v).digest()
  return timingSafeEqual(h(a ?? ''), h(b)) && a !== undefined
}

const bad: Result = { status: 400, json: { error: 'bad_request' } }

function parseBody(body: unknown): { profile: Profile; messages: ChatMsg[] } | null {
  if (typeof body !== 'object' || body === null) return null
  const { profile, messages } = body as Record<string, unknown>
  if (typeof profile !== 'object' || profile === null) return null
  const { age, level } = profile as Record<string, unknown>
  if (typeof age !== 'number' || !Number.isFinite(age)) return null
  if (typeof level !== 'string' || !LEVELS.includes(level as Level)) return null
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
  return { profile: { age, level: level as Level }, messages: kept }
}

export async function handle(
  req: { code: string | undefined; body: unknown },
  deps: Deps,
): Promise<Result> {
  if (!deps.accessCode) return { status: 500, json: { error: 'not_configured' } }
  if (!sameCode(req.code, deps.accessCode)) return { status: 401, json: { error: 'bad_code' } }

  const parsed = parseBody(req.body)
  if (!parsed) return bad

  const key = `${req.code}|${new Date().toISOString().slice(0, 10)}`
  const used = deps.counter.get(key) ?? 0
  if (used >= deps.limit) return { status: 429, json: { error: 'limit' } }
  deps.counter.set(key, used + 1)

  try {
    const raw = await deps.callModel(buildSystemPrompt(parsed.profile), parsed.messages)
    return { status: 200, json: { raw } }
  } catch {
    return { status: 502, json: { error: 'upstream' } }
  }
}
