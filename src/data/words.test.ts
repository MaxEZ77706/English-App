import { describe, expect, it } from 'vitest'
import { LEVEL_WORDS } from './words'

describe('LEVEL_WORDS', () => {
  for (const level of ['A1', 'A2', 'B1', 'B2'] as const) {
    it(`${level}: >=30 entries, unique, translated`, () => {
      const list = LEVEL_WORDS[level]
      expect(list.length).toBeGreaterThanOrEqual(30)
      const keys = list.map((w) => w.word.trim().toLowerCase())
      expect(new Set(keys).size).toBe(keys.length)
      for (const w of list) {
        expect(w.word.trim()).not.toBe('')
        expect(w.translation.trim()).not.toBe('')
      }
    })
  }
})
