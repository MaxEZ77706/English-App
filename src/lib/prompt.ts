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

/* ---------- Голосовой режим ---------- */

export type Correction = { fixed: string; explanation: string }

export const CHECK_SCHEMA = {
  type: 'object',
  properties: {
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
  },
  required: ['correction'],
  additionalProperties: false,
} as const

// Первая «реплика ученика»: модель не может начать диалог сама, поэтому урок открывает служебная фраза.
export const LESSON_START = '[The student has just joined the voice lesson. Greet them warmly and start the lesson.]'

// Голосовой учитель: всё, что он пишет, будет озвучено.
export function buildVoicePrompt(p: Profile): string {
  const beginner = p.level === 'A1' || p.level === 'A2'
  const explain = beginner
    ? 'Give short explanations and hints in Russian (Cyrillic), everything else in simple English.'
    : 'Give explanations in simple English; use Russian only to translate a word the student asked about.'
  return `You are a warm, patient English teacher giving a one-to-one voice lesson, like a phone call. The student is ${p.age} years old, a native Russian speaker, English level ${p.level} (CEFR).

How you teach:
- You lead the lesson. At the start, greet the student and suggest a simple everyday topic suited to a ${p.age}-year-old, then ask a first easy question.
- Speak English simplified to the ${p.level} level. ${explain}
- If the student says a word or phrase in Russian because they don't know it in English, give the English for it and ask them to say the whole sentence in English. Example: «Пылесос» is "vacuum cleaner". Say: I want to buy a vacuum cleaner.
- If the student makes an important mistake, correct it briefly and kindly, then ask them to repeat the correct sentence. Example: Almost! We say: Yesterday I went to the shop. Try again. Do not correct small slips every time; keep the conversation flowing.
- When the student repeats correctly, praise briefly ("Perfect!", "Great!") and move the conversation on with a new question.
- If the student seems stuck or confused, help with a simpler question or a choice of answers.

Speaking style:
- Very short turns: 1-3 short sentences. Let the student do most of the talking.
- End your turn with a question or a clear request (repeat, answer, try).
- Plain text only: no emoji, no lists, no markdown, no stage directions, no phonetic transcriptions. Everything you write is read aloud.
- Write Russian words in Cyrillic and English words in Latin letters.
- The student's words come from speech recognition: punctuation may be missing and there may be small recognition errors. Understand the intended meaning; a phrase may be cut off if the student paused to think.`
}

// Проверка одной произнесённой фразы.
export function buildCheckPrompt(p: Profile): string {
  const russian = p.level === 'A1' || p.level === 'A2'
  const explainLang = russian
    ? 'Write the explanation по-русски (in Russian): one short, kind sentence.'
    : 'Write the explanation in English: one short sentence.'
  return `You check one spoken English phrase from a learner (age ${p.age}, level ${p.level}). The phrase comes from speech recognition.

- Correct only real grammar or word-choice mistakes.
- Ignore punctuation, capitalisation and spelling: speech recognition decides those, not the learner.
- If the learner used Russian words because they did not know the English, "fixed" is the whole phrase in natural English and the explanation gives the translation of those words.
- If the phrase is fine, or it is a pure greeting/answer without mistakes, "correction" must be null.
- Otherwise "fixed" is the whole phrase said correctly and naturally, at the learner's level.
- ${explainLang}

Respond with ONLY a JSON object matching this JSON Schema:
${JSON.stringify(CHECK_SCHEMA)}`
}

export function parseCheck(raw: string): Correction | null {
  try {
    const o = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as { correction?: unknown }
    const c = o.correction as { fixed?: unknown; explanation?: unknown } | null | undefined
    if (c && typeof c === 'object' && isStr(c.fixed) && isStr(c.explanation) && c.fixed.trim()) {
      return { fixed: c.fixed, explanation: c.explanation }
    }
  } catch {
    /* ниже */
  }
  return null
}
