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

function write(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value))
}

export function loadProfile(): Profile | null {
  const p = read<Profile | null>(K.profile, null)
  return p && typeof p === 'object' ? p : null
}
export const saveProfile = (p: Profile): void => write(K.profile, p)

export function loadWords(): Word[] {
  const w = read<Word[]>(K.words, [])
  return Array.isArray(w) ? w : []
}
export const saveWords = (ws: Word[]): void => write(K.words, ws)

export function addWord(word: string, translation: string): Word[] {
  const ws = loadWords()
  const key = word.trim().toLowerCase()
  if (ws.some((w) => w.word.toLowerCase() === key)) return ws
  const next = [
    ...ws,
    { id: crypto.randomUUID(), word: word.trim(), translation, box: 1, due: Date.now() },
  ]
  saveWords(next)
  return next
}

export function isSeeded(): boolean {
  return read<boolean>(K.seeded, false) === true
}
export function markSeeded(): void {
  write(K.seeded, true)
}

export function loadChat(): ChatMsg[] {
  const c = read<ChatMsg[]>(K.chat, [])
  return Array.isArray(c) ? c : []
}
export const saveChat = (ms: ChatMsg[]): void => write(K.chat, ms)

export function loadCode(): string | null {
  const c = read<string | null>(K.code, null)
  return typeof c === 'string' ? c : null
}
export const saveCode = (c: string): void => write(K.code, c)
export function clearCode(): void {
  try {
    localStorage.removeItem(K.code)
  } catch {
    /* ignore */
  }
}
