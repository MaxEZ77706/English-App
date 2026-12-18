import { describe, expect, it } from 'vitest'
import { dueWords, review, warmupWords, WARMUP_WORDS } from './srs'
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
  it('warmupWords picks the most overdue due words, at most WARMUP_WORDS', () => {
    const mk = (word: string, due: number, box = 2): Word => ({ id: word, word, translation: word, box, due })
    const ws = [mk('late', 900), mk('later', 100), mk('future', 5000), mk('mid', 500), mk('x', 50), mk('y', 60)]
    const got = warmupWords(ws, 1000).map((x) => x.word)
    expect(got).toEqual(['x', 'y', 'later'].slice(0, WARMUP_WORDS))
    expect(got).not.toContain('future')
    expect(warmupWords([], 1000)).toEqual([])
  })
  it('a new word (box 1) joins the warm-up only after half a day', () => {
    const now = 10 * DAY
    const fresh: Word = { id: 'n', word: 'bread', translation: 'хлеб', box: 1, due: now - 60_000 }
    const old: Word = { ...fresh, id: 'o', word: 'milk', due: now - DAY / 2 }
    expect(warmupWords([fresh, old], now).map((x) => x.word)).toEqual(['milk'])
  })
})
