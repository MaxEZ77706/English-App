import type { Word } from './types'

const DAY_MS = 86400000
export const INTERVALS = [0, 1, 3, 7, 14] // days per box 1-5

export function review(w: Word, remembered: boolean, now: number): Word {
  const box = remembered ? Math.min(w.box + 1, 5) : 1
  return { ...w, box, due: now + INTERVALS[box - 1] * DAY_MS }
}

export function dueWords(ws: Word[], now: number): Word[] {
  return ws.filter((w) => w.due <= now)
}

// Разминка в начале урока: Анна спрашивает несколько слов, которым пора на повторение (самые просроченные первыми).
// Новое слово (коробка 1) попадает в разминку не раньше чем через полдня, чтобы не спрашивать только что выученное.
export const WARMUP_WORDS = 3
export function warmupWords(ws: Word[], now: number, max = WARMUP_WORDS): Word[] {
  return ws
    .filter((w) => w.due <= now - (w.box <= 1 ? DAY_MS / 2 : 0))
    .sort((a, b) => a.due - b.due)
    .slice(0, max)
}
