// Итог урока: сколько фраз сказано по-английски, сколько без ошибок, и одно исправление, которое стоит запомнить.
import type { Correction } from './prompt'

type Line = { role: 'user' | 'assistant'; text: string; hidden?: boolean; correction?: Correction | null }
export type Summary = { phrases: number; clean: number; words: number; main: (Correction & { said: string }) | null }

const english = (t: string) => /[a-z\uAC00-\uD7A3]/i.test(t) // фраза на изучаемом языке (английский или корейский)

export function lessonSummary(items: Line[], words: number): Summary | null {
  const mine = items.filter((it) => it.role === 'user' && !it.hidden && it.text.trim())
  if (mine.length === 0) return null
  const eng = mine.filter((it) => english(it.text))
  const fixed = eng.filter((it) => it.correction)
  const last = fixed.at(-1)
  return {
    phrases: eng.length,
    clean: eng.filter((it) => it.correction === null).length, // ещё не проверенную фразу безошибочной не считаем
    words,
    main: last?.correction ? { said: last.text, ...last.correction } : null,
  }
}
