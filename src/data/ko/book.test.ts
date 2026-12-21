import { describe, expect, it } from 'vitest'
import { BOOK_ABC, BOOK_LESSONS, BOOK_SECTION, BOOK_SECTION_ABC } from './book'

const HANGUL = /[\uAC00-\uD7A3\u3131-\u318E]/
const BOOK_CHARACTERS = ['Кайрат', 'Мадина', 'Есбол', '카이라트', '예스볼', '마지나', '나기마']

describe('Korean book course', () => {
  const all = [...BOOK_ABC, ...BOOK_LESSONS]

  it('3 alphabet parts and 15 lessons with unique ids', () => {
    expect(BOOK_ABC).toHaveLength(3)
    expect(BOOK_LESSONS).toHaveLength(15)
    const ids = all.map((l) => l.id)
    expect(new Set(ids).size).toBe(ids.length)
    BOOK_ABC.forEach((l, i) => {
      expect(l.section).toBe(BOOK_SECTION_ABC)
      expect(l.n).toBe(i + 1)
      expect(l.book?.part).toBe('abc')
    })
    BOOK_LESSONS.forEach((l, i) => {
      expect(l.section).toBe(BOOK_SECTION)
      expect(l.n).toBe(i + 1)
      expect(l.book?.part).toBe('lesson')
    })
  })

  it('every lesson has book info, short en, Hangul pattern', () => {
    for (const l of all) {
      expect(l.book).toBeDefined()
      expect(l.en.length).toBeLessThanOrEqual(60)
      expect(l.pattern).toMatch(HANGUL)
      expect(l.goal.startsWith('Научимся')).toBe(true)
      expect(l.book!.words.length).toBeGreaterThanOrEqual(10)
    }
  })

  it('lessons have enough words, grammar and dialogue', () => {
    for (const l of BOOK_LESSONS) {
      const b = l.book!
      expect(b.words.length).toBeGreaterThanOrEqual(10)
      expect(b.grammar.length).toBeGreaterThanOrEqual(3)
      expect(b.dialogue.length).toBeGreaterThanOrEqual(4)
      expect(b.sound).not.toBe('')
      expect(b.culture).not.toBe('')
      for (const g of b.grammar) expect(g.example).toMatch(HANGUL)
    }
  })

  it('pages go up', () => {
    const pages = all.map((l) => l.book!.page)
    for (let i = 1; i < pages.length; i++) expect(pages[i]).toBeGreaterThan(pages[i - 1])
  })

  it('dialogue lines are Korean and use our own characters', () => {
    for (const l of all) {
      for (const d of l.book!.dialogue) {
        expect(d.ko).toMatch(HANGUL)
        for (const name of BOOK_CHARACTERS) {
          expect(d.who).not.toContain(name)
          expect(d.ko).not.toContain(name)
        }
      }
    }
  })
})
