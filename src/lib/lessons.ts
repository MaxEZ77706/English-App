import { keyFor } from './target'
import { bookLessons, courseLessons } from '../data/content'
import { SECTIONS, lessonTopicName, type Lesson } from '../data/lessons'
import type { Word } from './types'

// Прогресс по урокам хранится на телефоне: id урока → лучшие звёзды и когда пройден.
const KEY = 'lessons'
export type Stars = 1 | 2 | 3
export type Progress = Record<string, { stars: Stars; at: number }>

export function loadProgress(): Progress {
  try {
    const v = JSON.parse(localStorage.getItem(keyFor(KEY)) ?? '{}') as unknown
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    const out: Progress = {}
    for (const [id, r] of Object.entries(v as Record<string, unknown>)) {
      const { stars, at } = (r ?? {}) as { stars?: unknown; at?: unknown }
      if ((stars === 1 || stars === 2 || stars === 3) && typeof at === 'number') out[id] = { stars, at }
    }
    return out
  } catch {
    return {}
  }
}

// Сохраняет результат урока, оставляя лучшие звёзды. Возвращает новый прогресс.
export function saveResult(id: string, stars: Stars, now = Date.now()): Progress {
  const p = loadProgress()
  const old = p[id]
  p[id] = { stars: old && old.stars > stars ? old.stars : stars, at: now }
  try {
    localStorage.setItem(keyFor(KEY), JSON.stringify(p))
  } catch {
    /* память переполнена: прогресс этого урока не сохранится, урок всё равно идёт */
  }
  return p
}

// Звёзды по мини-проверке: 3 из 3 → 3, 2 → 2, иначе 1.
export function starsFor(score: number): Stars {
  return score >= 3 ? 3 : score === 2 ? 2 : 1
}

// Следующий урок — первый непройденный по порядку (null, если пройдены все).
export function nextLesson(p: Progress): Lesson | null {
  return courseLessons().find((l) => !p[l.id]) ?? null
}

// Открыт ли урок: все пройденные и один следующий.
export function isOpen(l: Lesson, p: Progress): boolean {
  return !!p[l.id] || nextLesson(p)?.id === l.id
}

export function passedCount(p: Progress): number {
  return courseLessons().filter((l) => p[l.id]).length
}

// Слова для урока-повторения: сохранённые в уроках его раздела (итоговый — по 2 из каждого раздела).
export function reviewWords(l: Lesson, words: Word[]): Word[] {
  const titles = (section: string) => courseLessons().filter((x) => x.section === section && !x.review).map(lessonTopicName)
  if (l.n === courseLessons().length) {
    return SECTIONS.flatMap((s) => words.filter((w) => w.topic && titles(s).includes(w.topic)).slice(-2))
  }
  const own = titles(l.section)
  return words.filter((w) => w.topic && own.includes(w.topic)).slice(-10)
}

// Уроки по книге открыты все: их проходят вслед за бумажной книгой. Следующий — первый непройденный.
export function nextBookLesson(p: Progress): Lesson | null {
  return bookLessons().find((l) => !p[l.id]) ?? null
}

export function bookPassedCount(p: Progress): number {
  return bookLessons().filter((l) => p[l.id]).length
}
