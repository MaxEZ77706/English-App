import { trimHistory } from './window'
import { isStockPhoto, parseReply, type ParsedReply, type TopicWord } from './prompt'
import type { ChatMsg, Profile } from './types'

export type ChatError = 'limit' | 'network' | 'too_long' | 'server'

export async function sendChat(profile: Profile, history: ChatMsg[]): Promise<ParsedReply> {
  // Реплики ассистента отправляем в том же JSON-формате, в котором модель отвечает.
  const messages = trimHistory(history.map((m) => ({
    role: m.role,
    content:
      m.role === 'assistant'
        ? JSON.stringify({ reply: m.text, correction: m.correction ?? null, newWords: m.newWords ?? [] })
        : m.text,
  })))
  let res: Response
  try {
    res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ profile, messages }),
    })
  } catch {
    throw new Error('network')
  }
  if (res.status === 429) throw new Error('limit')
  if (res.status === 400) throw new Error('too_long')
  if (!res.ok) throw new Error('server')
  let data: { raw?: unknown }
  try {
    data = await res.json()
  } catch {
    throw new Error('server')
  }
  if (typeof data.raw !== 'string') throw new Error('server')
  return parseReply(data.raw)
}

const MAX_KNOWN = 300
const WORDS_WAIT_MS = 8000 // дольше слова не ждём: урок или чат начнётся без них

// Новые слова к теме. Никогда не бросает: если не вышло, урок идёт без набора слов.
export async function fetchTopicWords(
  profile: Profile,
  topic: string,
  known: string[],
): Promise<TopicWord[]> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), WORDS_WAIT_MS)
  try {
    const res = await fetch('/api/words', {
      signal: ctrl.signal,
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        profile,
        topic: topic.slice(0, 60),
        known: known.filter((k) => k.length <= 60).slice(-MAX_KNOWN),
      }),
    })
    if (!res.ok) return []
    const data = (await res.json()) as { words?: unknown }
    if (!Array.isArray(data.words)) return []
    // Берём только нужные поля: слово, перевод, эмодзи и фото с Pixabay.
    const out: TopicWord[] = []
    for (const w of data.words as Record<string, unknown>[]) {
      if (!w || typeof w.word !== 'string' || typeof w.translation !== 'string' || !w.word.trim() || !w.translation.trim()) continue
      const tw: TopicWord = { word: w.word, translation: w.translation }
      if (typeof w.emoji === 'string' && w.emoji) tw.emoji = w.emoji
      if (isStockPhoto(w.photo)) tw.photo = w.photo
      out.push(tw)
    }
    return out
  } catch {
    return []
  } finally {
    clearTimeout(timer)
  }
}
