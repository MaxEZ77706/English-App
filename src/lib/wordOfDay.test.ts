import { expect, test } from 'vitest'
import { wordOfDay } from './wordOfDay'

const w = (id: string, box: number) => ({ id, word: `w${id}`, translation: `t${id}`, box, due: 0 })

test('the word of the day stays the same all day and changes the next day', () => {
  const words = [w('a', 1), w('b', 2), w('c', 3)]
  const morning = wordOfDay(words, new Date(2026, 11, 18, 8))
  expect(wordOfDay(words, new Date(2026, 11, 18, 22))).toEqual(morning)
  expect(wordOfDay(words, new Date(2026, 11, 19, 8))).not.toEqual(morning)
})

test('it prefers words still being learned and needs at least one word', () => {
  expect(wordOfDay([], new Date())).toBeNull()
  const words = [w('a', 5), w('b', 2), w('c', 5)]
  for (let d = 1; d <= 5; d++) expect(wordOfDay(words, new Date(2026, 11, d))?.id).toBe('b')
  expect(wordOfDay([w('a', 5)], new Date())?.id).toBe('a') // все выучены — всё равно показываем
})
