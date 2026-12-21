import { describe, expect, it } from 'vitest'
import { LESSONS_KO } from './lessons'
import { DIALOGUES_KO } from './dialogues'
import { SCENES_KO } from './scenes'

const HANGUL = /[\uAC00-\uD7A3]/

describe('Korean content', () => {
  it('lessons: 20, unique ids starting with k, patterns in Hangul', () => {
    expect(LESSONS_KO).toHaveLength(20)
    const ids = LESSONS_KO.map((l) => l.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const l of LESSONS_KO) {
      expect(l.id.startsWith('k')).toBe(true)
      expect(l.pattern).toMatch(HANGUL)
      expect(l.en.length).toBeLessThanOrEqual(60)
    }
    expect(LESSONS_KO[19].review).toBe(true)
  })

  it('dialogues: valid answers and Hangul lines', () => {
    expect(DIALOGUES_KO.length).toBe(6)
    for (const d of DIALOGUES_KO) {
      expect(d.id.startsWith('ko-')).toBe(true)
      expect(d.question.answer).toBeGreaterThanOrEqual(0)
      expect(d.question.answer).toBeLessThan(d.question.options.length)
      for (const line of d.lines) expect(line.en).toMatch(HANGUL)
    }
  })

  it('scenes: 8 with unique ids', () => {
    expect(SCENES_KO).toHaveLength(8)
    const ids = SCENES_KO.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
