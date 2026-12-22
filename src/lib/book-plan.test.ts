import { expect, test } from 'vitest'
import { lessonPlan } from './prompt'
import { OMITTED } from './window'
import { BOOK_ABC, BOOK_LESSONS } from '../data/ko/book'

// Сервер принимает сообщение ученика не длиннее 8000 знаков: план любого урока по книге должен влезать.
test('every textbook lesson plan fits the server limit', () => {
  const warm = Array.from({ length: 5 }, () => ({ word: '바나나우유', translation: 'банановое молоко' }))
  for (const l of [...BOOK_ABC, ...BOOK_LESSONS]) expect(lessonPlan(l, l.book!.words, warm).length, l.id).toBeLessThan(8000 - OMITTED.length - 1)
})

// Сора объясняет, как строится форма, а не только даёт готовую.
test('lesson 3 asks Sora to teach how -아/어요 is built from the stem and the last vowel', () => {
  const l = BOOK_LESSONS[2]
  const t = lessonPlan(l, l.book!.words)
  expect(t).toContain('teach the rule, not just the ready form')
  expect(t).toContain('уберите 다')
  expect(t).toContain('если это ㅏ или ㅗ, добавьте -아요')
  expect(t).toContain('가+아요 → 가요')
})

test('a textbook lesson explains grammar right after the greeting, before the words', () => {
  const l = BOOK_LESSONS[2]
  const t = lessonPlan(l, l.book!.words)
  expect(t.indexOf('Grammar first')).toBeGreaterThan(t.indexOf('Greet the student'))
  expect(t.indexOf('Grammar first')).toBeLessThan(t.indexOf('Words of this lesson'))
  expect(t).toContain('whenever a word or a line uses a grammar form')
})
