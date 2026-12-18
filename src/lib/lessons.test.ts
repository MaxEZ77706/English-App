// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { LESSONS, SECTIONS } from '../data/lessons'
import { isOpen, loadProgress, nextLesson, passedCount, reviewWords, saveResult, starsFor } from './lessons'
import type { Word } from './types'

beforeEach(() => localStorage.clear())

describe('program', () => {
  it('has 20 lessons in 4 sections, numbered in order, with review lessons 5, 10, 15, 20', () => {
    expect(LESSONS).toHaveLength(20)
    expect(LESSONS.map((l) => l.n)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1))
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(20)
    expect(LESSONS.filter((l) => l.review).map((l) => l.n)).toEqual([5, 10, 15, 20])
    for (const s of SECTIONS) expect(LESSONS.filter((l) => l.section === s)).toHaveLength(5)
    for (const l of LESSONS) expect(l.en.length).toBeLessThanOrEqual(60)
  })
})

describe('progress', () => {
  it('starts empty and survives broken storage', () => {
    expect(loadProgress()).toEqual({})
    localStorage.setItem('lessons', '{bad')
    expect(loadProgress()).toEqual({})
    localStorage.setItem('lessons', JSON.stringify({ l01: { stars: 7, at: 1 }, l02: { stars: 2, at: 5 } }))
    expect(loadProgress()).toEqual({ l02: { stars: 2, at: 5 } })
  })

  it('keeps the best stars', () => {
    saveResult('l01', 2, 10)
    saveResult('l01', 1, 20)
    expect(loadProgress().l01).toEqual({ stars: 2, at: 20 })
    saveResult('l01', 3, 30)
    expect(loadProgress().l01.stars).toBe(3)
  })

  it('stars from the check score', () => {
    expect([0, 1, 2, 3].map(starsFor)).toEqual([1, 1, 2, 3])
  })

  it('opens passed lessons and the next one only', () => {
    expect(nextLesson({})?.n).toBe(1)
    const p = saveResult('l01', 1)
    expect(nextLesson(p)?.n).toBe(2)
    expect(isOpen(LESSONS[0], p)).toBe(true)
    expect(isOpen(LESSONS[1], p)).toBe(true)
    expect(isOpen(LESSONS[2], p)).toBe(false)
    expect(passedCount(p)).toBe(1)
    const all = Object.fromEntries(LESSONS.map((l) => [l.id, { stars: 1 as const, at: 1 }]))
    expect(nextLesson(all)).toBeNull()
  })
})

describe('reviewWords', () => {
  const w = (word: string, topic?: string): Word => ({ id: word, word, translation: 'x', box: 1, due: 0, topic })
  it('takes words saved in the section lessons', () => {
    const words = [w('hello', 'Урок 1 · Знакомство'), w('son', 'Урок 2 · Моя семья'), w('coffee', 'Урок 6 · В кафе'), w('doc', 'У врача'), w('cat')]
    expect(reviewWords(LESSONS[4], words).map((x) => x.word)).toEqual(['hello', 'son'])
  })
  it('final lesson takes two words from each section', () => {
    const words = ['a', 'b', 'c'].map((x) => w(x, 'Урок 1 · Знакомство')).concat(['d', 'e'].map((x) => w(x, 'Урок 16 · У врача')), [w('free', 'У врача')])
    expect(reviewWords(LESSONS[19], words).map((x) => x.word)).toEqual(['b', 'c', 'd', 'e'])
  })
})
