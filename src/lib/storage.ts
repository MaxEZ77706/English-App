import { MAX_CUSTOM_TOPICS, makeTopic, TOPICS, type Topic } from '../data/topics'
import { isStockPhoto } from './prompt'
import { currentTarget, keyFor, type Target } from './target'
import type { ChatMsg, Profile, Word } from './types'

const K = { profile: 'profile', words: 'words', chat: 'chat', seeded: 'seeded', topics: 'topics' }

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(keyFor(key))
    if (raw === null) return fallback
    const v = JSON.parse(raw)
    return v === null || v === undefined ? fallback : (v as T)
  } catch {
    return fallback
  }
}

// Возвращает false, если память устройства заполнена или запись запрещена (никогда не бросает).
function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(keyFor(key), JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export const MAX_CHAT_MESSAGES = 200
export const STORAGE_FULL = 'Не удалось сохранить: память устройства заполнена'

export function loadProfile(): Profile | null {
  const p = read<Profile | null>(K.profile, null)
  // Язык профиля — всегда текущий выбранный: по нему сервер выбирает учителя и язык урока.
  if (!p || typeof p !== 'object') return null
  const t = currentTarget()
  return t === 'ko' ? { ...p, lang: 'ko' } : (({ lang: _l, ...rest }) => rest)(p)
}
export const saveProfile = (p: Profile): boolean => write(K.profile, p)

// Профиль другого языка (например, чтобы не спрашивать возраст второй раз).
export function loadProfileOf(t: Target): Profile | null {
  try {
    const p = JSON.parse(localStorage.getItem(keyFor(K.profile, t)) ?? 'null') as Profile | null
    return p && typeof p === 'object' && typeof p.age === 'number' ? p : null
  } catch {
    return null
  }
}

export function loadWords(): Word[] {
  const w = read<Word[]>(K.words, [])
  return Array.isArray(w) ? w : []
}
export const saveWords = (ws: Word[]): boolean => write(K.words, ws)

// Возвращает актуальный список слов; ok=false, если сохранить не удалось.
export function addWordChecked(
  word: string,
  translation: string,
  due: number = Date.now(),
  topic?: string,
): { words: Word[]; ok: boolean } {
  const ws = loadWords()
  const key = word.trim().toLowerCase()
  if (ws.some((w) => w.word.toLowerCase() === key)) return { words: ws, ok: true }
  const w: Word = { id: crypto.randomUUID(), word: word.trim(), translation, box: 1, due }
  if (topic) w.topic = topic
  const next = [...ws, w]
  return { words: next, ok: saveWords(next) }
}

// Раздел словаря для слов без темы.
export const GENERAL_TOPIC = 'Общие'
export const topicOf = (w: Word): string => w.topic || GENERAL_TOPIC

// Слова, подобранные ИИ к теме: сохраняет только новые, сразу готовые к повторению.
export function addTopicWords(
  words: { word: string; translation: string; emoji?: string; photo?: string }[],
  topic: string,
): { added: Word[]; ok: boolean } {
  const ws = loadWords()
  const have = new Set(ws.map((w) => w.word.trim().toLowerCase()))
  const now = Date.now()
  const added: Word[] = []
  for (const { word, translation, emoji, photo } of words) {
    const key = word.trim().toLowerCase()
    if (!key || have.has(key)) continue
    have.add(key)
    const w: Word = { id: crypto.randomUUID(), word: word.trim(), translation: translation.trim(), box: 1, due: now, topic }
    if (typeof emoji === 'string' && emoji.length <= 8) w.emoji = emoji
    if (isStockPhoto(photo)) w.photo = photo
    added.push(w)
  }
  if (added.length === 0) return { added, ok: true }
  return { added, ok: saveWords([...ws, ...added]) }
}

export function addWord(word: string, translation: string, due?: number): Word[] {
  const r = addWordChecked(word, translation, due)
  return r.ok ? r.words : loadWords()
}

export function isSeeded(): boolean {
  return read<boolean>(K.seeded, false) === true
}
export function markSeeded(): boolean {
  return write(K.seeded, true)
}

export function loadChat(): ChatMsg[] {
  const c = read<ChatMsg[]>(K.chat, [])
  return Array.isArray(c) ? c : []
}
// Храним только последние MAX_CHAT_MESSAGES сообщений; служебное начало чата на тему не теряем.
export function saveChat(ms: ChatMsg[]): boolean {
  if (ms.length <= MAX_CHAT_MESSAGES) return write(K.chat, ms)
  const head = ms[0]?.hidden ? [ms[0]] : []
  return write(K.chat, [...head, ...ms.slice(-(MAX_CHAT_MESSAGES - head.length))])
}

export function loadTopics(): Topic[] {
  const t = read<Topic[]>(K.topics, [])
  return Array.isArray(t) ? t.filter((x) => x && typeof x.id === 'string' && typeof x.ru === 'string' && x.ru.trim()) : []
}

export type AddTopicResult = { topics: Topic[]; error: string | null }

// Добавляет свою тему. Пустые, повторы (в том числе встроенных тем) и лишние сверх лимита не добавляются.
export function addTopic(name: string): AddTopicResult {
  const topics = loadTopics()
  const t = makeTopic(name)
  if (!t.ru) return { topics, error: 'Напишите, о чём хотите поговорить' }
  const key = t.ru.toLowerCase()
  if ([...TOPICS, ...topics].some((x) => x.ru.toLowerCase() === key)) return { topics, error: 'Такая тема уже есть' }
  if (topics.length >= MAX_CUSTOM_TOPICS) return { topics, error: `Можно добавить до ${MAX_CUSTOM_TOPICS} своих тем` }
  const next = [...topics, t]
  return write(K.topics, next) ? { topics: next, error: null } : { topics, error: STORAGE_FULL }
}

export function removeTopic(id: string): Topic[] {
  const next = loadTopics().filter((t) => t.id !== id)
  write(K.topics, next)
  return next
}
