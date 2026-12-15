import { MAX_CUSTOM_TOPICS, makeTopic, TOPICS, type Topic } from '../data/topics'
import type { ChatMsg, Profile, Word } from './types'

const K = { profile: 'profile', words: 'words', chat: 'chat', code: 'code', seeded: 'seeded', topics: 'topics' }

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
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
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export const MAX_CHAT_MESSAGES = 200
export const STORAGE_FULL = 'Не удалось сохранить: память устройства заполнена'

export function loadProfile(): Profile | null {
  const p = read<Profile | null>(K.profile, null)
  return p && typeof p === 'object' ? p : null
}
export const saveProfile = (p: Profile): boolean => write(K.profile, p)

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
  words: { word: string; translation: string }[],
  topic: string,
): { added: Word[]; ok: boolean } {
  const ws = loadWords()
  const have = new Set(ws.map((w) => w.word.trim().toLowerCase()))
  const now = Date.now()
  const added: Word[] = []
  for (const { word, translation } of words) {
    const key = word.trim().toLowerCase()
    if (!key || have.has(key)) continue
    have.add(key)
    added.push({ id: crypto.randomUUID(), word: word.trim(), translation: translation.trim(), box: 1, due: now, topic })
  }
  if (added.length === 0) return { added, ok: true }
  const ok = saveWords([...ws, ...added])
  return { added: ok ? added : [], ok }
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

export function loadCode(): string | null {
  const c = read<string | null>(K.code, null)
  return typeof c === 'string' ? c : null
}
export const saveCode = (c: string): boolean => write(K.code, c)
export function clearCode(): void {
  try {
    localStorage.removeItem(K.code)
  } catch {
    /* ignore */
  }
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
