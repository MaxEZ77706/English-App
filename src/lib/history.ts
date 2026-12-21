import { keyFor } from './target'
// История голосовых уроков: разговор сохраняется, его можно открыть и переслушать реплики Анны.
const KEY = 'history'
const MAX = 20

export type PastLine = { role: 'user' | 'assistant'; text: string; fixed?: string }
export type PastLesson = { id: string; at: number; title: string; lines: PastLine[] }

export function loadHistory(): PastLesson[] {
  try {
    const v = JSON.parse(localStorage.getItem(keyFor(KEY)) ?? '[]') as unknown
    if (!Array.isArray(v)) return []
    return (v as PastLesson[])
      .filter((p) => p && typeof p.id === 'string' && typeof p.at === 'number' && Array.isArray(p.lines))
      .sort((a, b) => b.at - a.at)
  } catch {
    return []
  }
}

// Тот же разговор (продолжили после паузы) перезаписывается, а не дублируется.
export function saveLesson(p: PastLesson): void {
  const all = [p, ...loadHistory().filter((x) => x.id !== p.id)].slice(0, MAX)
  try {
    localStorage.setItem(keyFor(KEY), JSON.stringify(all))
  } catch {
    // Память заполнена: убираем старые уроки и пробуем ещё раз.
    try {
      localStorage.setItem(keyFor(KEY), JSON.stringify(all.slice(0, 5)))
    } catch {
      /* не критично */
    }
  }
}
