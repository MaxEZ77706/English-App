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
