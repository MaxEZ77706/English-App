// «Слово дня» на главной: одно слово из словаря на весь день, каждый день другое.
import type { Word } from './types'

const LEARNED_BOX = 5

export function wordOfDay(words: Word[], now: Date = new Date()): Word | null {
  if (words.length === 0) return null
  const learning = words.filter((w) => w.box < LEARNED_BOX)
  const pool = (learning.length > 0 ? learning : words).slice().sort((a, b) => a.id.localeCompare(b.id))
  const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000)
  return pool[day % pool.length]
}
