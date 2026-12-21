import { keyFor } from './target'
// «Мои ошибки»: фразы, которые Анна исправила. Повторяются как слова, чтобы ошибка не закреплялась.
import { INTERVALS } from './srs'

const KEY = 'mistakes'
const MAX = 100
const DAY_MS = 86_400_000

export type Mistake = { id: string; said: string; fixed: string; explanation: string; box: number; due: number }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9'\uAC00-\uD7A3 ]+/g, ' ').replace(/\s+/g, ' ').trim()

export function loadMistakes(): Mistake[] {
  try {
    const v = JSON.parse(localStorage.getItem(keyFor(KEY)) ?? '[]') as unknown
    if (!Array.isArray(v)) return []
    return v.filter(
      (m): m is Mistake =>
        !!m && typeof m.said === 'string' && typeof m.fixed === 'string' && typeof m.box === 'number' && typeof m.due === 'number',
    )
  } catch {
    return []
  }
}

function save(ms: Mistake[]): boolean {
  try {
    localStorage.setItem(keyFor(KEY), JSON.stringify(ms))
    return true
  } catch {
    return false
  }
}

export function addMistake(said: string, fixed: string, explanation: string, now = Date.now()): void {
  // Фраза по-русски — это просьба перевести, а не ошибка; совпадение с исправлением — тоже не ошибка.
  if (!/[a-z\uAC00-\uD7A3]/i.test(said) || norm(said) === norm(fixed) || !norm(fixed)) return
  const ms = loadMistakes()
  if (ms.some((m) => norm(m.fixed) === norm(fixed))) return
  ms.push({ id: crypto.randomUUID(), said: said.trim(), fixed: fixed.trim(), explanation: explanation.trim(), box: 1, due: now })
  save(ms.slice(-MAX))
}

export const dueMistakes = (ms: Mistake[], now: number) => ms.filter((m) => m.due <= now)

export function reviewMistake(id: string, remembered: boolean, now = Date.now()): Mistake[] {
  const ms = loadMistakes().map((m) => {
    if (m.id !== id) return m
    const box = remembered ? Math.min(m.box + 1, 5) : 1
    return { ...m, box, due: now + INTERVALS[box - 1] * DAY_MS }
  })
  save(ms)
  return ms
}
