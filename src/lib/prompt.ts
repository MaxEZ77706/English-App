import type { Profile } from './types'

export type ParsedReply = {
  reply: string
  correction: { fixed: string; explanation: string } | null
  newWords: { word: string; translation: string }[]
}

// Единая схема ответа: и для структурированного вывода API, и для описания в промпте.
export const REPLY_SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string' },
    correction: {
      anyOf: [
        {
          type: 'object',
          properties: { fixed: { type: 'string' }, explanation: { type: 'string' } },
          required: ['fixed', 'explanation'],
          additionalProperties: false,
        },
        { type: 'null' },
      ],
    },
    newWords: {
      type: 'array',
      items: {
        type: 'object',
        properties: { word: { type: 'string' }, translation: { type: 'string' } },
        required: ['word', 'translation'],
        additionalProperties: false,
      },
    },
  },
  required: ['reply', 'correction', 'newWords'],
  additionalProperties: false,
} as const

export const UNREADABLE_REPLY =
  'Не удалось прочитать ответ. Нажмите «Новый разговор» или попробуйте ещё раз.'

export function buildSystemPrompt(p: Profile): string {
  const russian = p.level === 'A1' || p.level === 'A2'
  const explainLang = russian
    ? 'Write the correction explanation по-русски (in Russian), simply and kindly.'
    : 'Write the correction explanation in English, clearly and briefly.'
  const length = russian
    ? 'Keep replies very short: 1-3 simple sentences.'
    : 'Keep replies concise: 2-4 sentences.'

  return `You are a warm, patient English conversation partner. The user is ${p.age} years old and their English level is ${p.level} (CEFR).

Conversation rules:
- Always write the "reply" in English, simplified to the ${p.level} level (vocabulary and grammar).
- ${length}
- Keep the conversation going: end with a friendly question.
- Adapt topics and tone to a ${p.age}-year-old person.
- If the user writes in Russian, answer helpfully and gently encourage them to try in English.

Corrections:
- Only correct real mistakes in the user's last message (grammar, wrong words, spelling). Ignore punctuation and capitalisation trifles.
- ${explainLang}
- If there are no real mistakes, "correction" must be null.

New words:
- "newWords": up to 3 useful words from your reply that are above the user's ${p.level} level, each with a Russian translation. Use an empty array if none.

Output format: respond with ONLY a JSON object (no markdown, no code fences, no extra text) that matches this JSON Schema:
${JSON.stringify(REPLY_SCHEMA)}
Earlier assistant turns in the conversation are shown in this same JSON format.`
}

const isStr = (v: unknown): v is string => typeof v === 'string'

export function parseReply(raw: string): ParsedReply {
  const trimmed = raw.trim()
  // Если это похоже на JSON, но разобрать не удалось, никогда не показываем сырой JSON.
  const fallbackReply = (): ParsedReply => {
    if (!trimmed.startsWith('{')) return { reply: raw, correction: null, newWords: [] }
    const m = /"reply"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(trimmed)
    if (m) {
      try {
        return { reply: JSON.parse(`"${m[1]}"`) as string, correction: null, newWords: [] }
      } catch {
        /* ниже */
      }
    }
    return { reply: UNREADABLE_REPLY, correction: null, newWords: [] }
  }
  const fallback = fallbackReply()
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start === -1 || end <= start) return fallback
  let obj: unknown
  try {
    obj = JSON.parse(raw.slice(start, end + 1))
  } catch {
    return fallback
  }
  if (!obj || typeof obj !== 'object' || !isStr((obj as { reply?: unknown }).reply)) return fallback
  const o = obj as { reply: string; correction?: unknown; newWords?: unknown }

  const c = o.correction as { fixed?: unknown; explanation?: unknown } | null | undefined
  const correction =
    c && typeof c === 'object' && isStr(c.fixed) && isStr(c.explanation)
      ? { fixed: c.fixed, explanation: c.explanation }
      : null

  const newWords = Array.isArray(o.newWords)
    ? o.newWords
        .filter((w): w is { word: string; translation: string } => !!w && isStr(w.word) && isStr(w.translation))
        .map((w) => ({ word: w.word, translation: w.translation }))
        .slice(0, 3)
    : []

  return { reply: o.reply, correction, newWords }
}
