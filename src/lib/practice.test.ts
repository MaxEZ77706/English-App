import { expect, test } from 'vitest'
import { BOOK_LESSONS } from '../data/ko/book'
import { exercisesFor, PRACTICE_FORMS } from '../data/ko/practice'
import { fullPhrase, makeQuestions } from './practice'

test('every textbook rule has 4 exercises, and there are no exercises without a rule', () => {
  const forms = BOOK_LESSONS.flatMap((l) => l.book!.grammar.map((g) => g.form))
  expect([...PRACTICE_FORMS].sort()).toEqual([...forms].sort())
  for (const f of forms) expect(exercisesFor(f), f).toHaveLength(4)
})

test('each exercise has different options and an explanation; without a blank it asks for the meaning', () => {
  for (const f of PRACTICE_FORMS)
    for (const x of exercisesFor(f)) {
      expect(x.options.length, x.ko).toBeGreaterThan(1)
      expect(new Set(x.options).size, x.ko).toBe(x.options.length)
      expect(x.options.every((o) => o.trim() === o && o), x.ko).toBe(true)
      expect(x.why.length, x.ko).toBeGreaterThan(5)
      expect(x.ko.split('___').length, x.ko).toBeLessThanOrEqual(2)
      if (!x.ko.includes('___')) expect(x.ru, x.ko).toBe('Что значит эта фраза?')
    }
})

// Частицы и окончания, которые зависят только от последней буквы, проверяем самим правилом.
test('consonant/vowel variants match the last letter of the word', () => {
  const pairs: Record<string, [string, string]> = {
    '-이에요/예요': ['이에요', '예요'], '-이에요?/예요?': ['이에요', '예요'], '은/는': ['은', '는'], '이/가': ['이', '가'],
    '을/를': ['을', '를'], '와/과 같이': ['과', '와'], '(이)나': ['이나', '나'], '(으)로': ['으로', '로'],
  }
  for (const [form, [cons, vowel]] of Object.entries(pairs))
    for (const x of exercisesFor(form)) {
      const last = x.ko.split('___')[0].at(-1)!
      const batchim = (last.charCodeAt(0) - 0xac00) % 28
      const closed = batchim !== 0 && !(form === '(으)로' && batchim === 8)
      expect(x.options[0], x.ko).toBe(closed ? cons : vowel)
    }
})

test('questions keep the right answer after shuffling, and the phrase is read with the answer', () => {
  for (const q of makeQuestions(exercisesFor('을/를'))) {
    expect(q.options).toContain(q.answer)
    expect(fullPhrase(q)).not.toContain('___')
  }
  expect(fullPhrase({ ko: '책___ 읽어요.', answer: '을' })).toBe('책을 읽어요.')
  expect(fullPhrase({ ko: '먹다 → ___', answer: '먹어요' })).toBe('먹어요')
})
