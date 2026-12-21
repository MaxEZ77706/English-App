import { expect, test } from 'vitest'
import { lessonPlan } from './prompt'
import { BOOK_ABC, BOOK_LESSONS } from '../data/ko/book'

// Сервер принимает сообщение ученика не длиннее 4000 знаков: план любого урока по книге должен влезать.
test('every textbook lesson plan fits the server limit', () => {
  const warm = Array.from({ length: 5 }, () => ({ word: '바나나우유', translation: 'банановое молоко' }))
  for (const l of [...BOOK_ABC, ...BOOK_LESSONS]) expect(lessonPlan(l, l.book!.words, warm).length, l.id).toBeLessThan(4000)
})
