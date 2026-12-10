import { describe, expect, it } from 'vitest'
import { dueWords, review } from './srs'
import type { Word } from './types'

const DAY = 86400000
const w = (box: number, due = 0): Word => ({ id: 'x', word: 'a', translation: 'b', box, due })

describe('srs', () => {
  it('remembered box 2 -> box 3, due +3d', () => {
    const r = review(w(2), true, 1000)
    expect(r.box).toBe(3)
    expect(r.due).toBe(1000 + 3 * DAY)
  })
  it('not remembered from box 4 -> box 1, due now', () => {
    const r = review(w(4), false, 1000)
    expect(r.box).toBe(1)
    expect(r.due).toBe(1000)
  })
  it('caps at box 5', () => {
    expect(review(w(5), true, 0).box).toBe(5)
  })
  it('dueWords excludes due > now', () => {
    const ws = [w(1, 500), w(1, 1500)]
    expect(dueWords(ws, 1000)).toEqual([ws[0]])
  })
})
