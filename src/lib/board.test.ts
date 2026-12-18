import { describe, expect, it } from 'vitest'
import { heardWords, saysWord } from './board'

describe('saysWord', () => {
  it('finds whole words, any case, with plural endings', () => {
    expect(saysWord('Do you keep the RECEIPTS?', 'receipt')).toBe(true)
    expect(saysWord('A fitting  room is there', 'fitting room')).toBe(true)
    expect(saysWord('Хлеб — это bread.', 'bread')).toBe(true)
    expect(saysWord('I like breadsticks', 'bread')).toBe(false)
    expect(saysWord('jam', 'am')).toBe(false)
    expect(saysWord('anything', '')).toBe(false)
  })
  it('handles regex characters in the word', () => {
    expect(saysWord('Use a c++ book', 'c++')).toBe(true)
    expect(saysWord('price (cheap)', 'cheap')).toBe(true)
  })
})

describe('heardWords', () => {
  it('collects words that appear in any text', () => {
    const words = [{ word: 'bread', translation: 'хлеб' }, { word: 'Milk', translation: 'молоко' }, { word: 'tea', translation: 'чай' }]
    expect([...heardWords(words, ['I buy bread.', 'And milk too'])]).toEqual(['bread', 'milk'])
  })
})
