import { describe, expect, it } from 'vitest'
import { LEVEL_WORDS_KO } from './words'

const HANGUL = /[\uAC00-\uD7A3]/

describe('LEVEL_WORDS_KO', () => {
  for (const level of ['A1', 'A2', 'B1', 'B2'] as const) {
    it(`${level}: >=30 entries, unique, translated, in Hangul`, () => {
      const list = LEVEL_WORDS_KO[level]
      expect(list.length).toBeGreaterThanOrEqual(30)
      const keys = list.map((w) => w.word.trim().toLowerCase())
      expect(new Set(keys).size).toBe(keys.length)
      for (const w of list) {
        expect(w.word.trim()).not.toBe('')
        expect(w.translation.trim()).not.toBe('')
        expect(w.word).toMatch(HANGUL)
      }
    })
  }
})
