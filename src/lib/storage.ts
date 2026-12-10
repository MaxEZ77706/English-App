import type { ChatMsg, Profile, Word } from './types'

const K = { profile: 'profile', words: 'words', chat: 'chat', code: 'code', seeded: 'seeded' }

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
): { words: Word[]; ok: boolean } {
  const ws = loadWords()
  const key = word.trim().toLowerCase()
  if (ws.some((w) => w.word.toLowerCase() === key)) return { words: ws, ok: true }
  const next = [...ws, { id: crypto.randomUUID(), word: word.trim(), translation, box: 1, due }]
  return { words: next, ok: saveWords(next) }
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
// Храним только последние MAX_CHAT_MESSAGES сообщений.
export const saveChat = (ms: ChatMsg[]): boolean => write(K.chat, ms.slice(-MAX_CHAT_MESSAGES))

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
