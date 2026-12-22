import { keyFor } from './target'
import type { Exercise } from '../data/ko/practice'

// Лучший результат тренировки по каждому правилу: форма → сколько верно с первого раза.
const KEY = 'practice'
export type PracticeResults = Record<string, { right: number; total: number; at: number }>

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export function loadPractice(): PracticeResults {
  try {
    const v = JSON.parse(localStorage.getItem(keyFor(KEY)) ?? '{}') as unknown
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    const out: PracticeResults = {}
    for (const [form, r] of Object.entries(v as Record<string, unknown>)) {
      const { right, total, at } = (r ?? {}) as Record<string, unknown>
      if (num(right) && num(total) && num(at)) out[form] = { right, total, at }
    }
    return out
  } catch {
    return {}
  }
}

export function savePractice(form: string, right: number, total: number, now = Date.now()): PracticeResults {
  const all = loadPractice()
  all[form] = { right: Math.max(right, all[form]?.right ?? 0), total, at: now }
  try {
    localStorage.setItem(keyFor(KEY), JSON.stringify(all))
  } catch {
    /* память переполнена: результат не сохранится, тренировка всё равно идёт */
  }
  return all
}

export type Question = Exercise & { answer: string }

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// Верный вариант в данных первый; на экране варианты и вопросы идут вперемешку.
export const makeQuestions = (xs: Exercise[]): Question[] =>
  shuffle(xs).map((x) => ({ ...x, answer: x.options[0], options: shuffle(x.options) }))

// Что прочитать вслух после ответа: фраза целиком, а в «먹다 → ___» только сама форма.
export function fullPhrase(q: { ko: string; answer: string }): string {
  if (!q.ko.includes('___')) return q.ko
  if (/[→=]/.test(q.ko)) return q.answer
  return q.ko.replace('___', q.answer)
}
