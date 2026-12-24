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

describe('Korean book words', () => {
  it('counts any variant of a word written with a slash or brackets', () => {
    expect(saysWord('거기 앉으세요', '여기/거기/저기')).toBe(true)
    expect(saysWord('초대를 받았어요', '초대(를) 받다')).toBe(true)
    expect(saysWord('시간이 없어요', '시간이 있다/없다')).toBe(true)
    expect(saysWord('머리가 짧아요', '길다/짧다')).toBe(true)
    expect(saysWord('커피를 마셔요', '여기/거기/저기')).toBe(false)
  })
  it('recognises verbs in their spoken forms', () => {
    expect(saysWord('커피를 마셔요', '마시다')).toBe(true)
    expect(saysWord('회사에서 일해요', '일하다')).toBe(true)
    expect(saysWord('어제 일했어요', '일하다')).toBe(true)
    expect(saysWord('한국어를 배워요', '배우다')).toBe(true)
    expect(saysWord('학교에 갑니다', '가다')).toBe(true)
    expect(saysWord('밥을 먹어요', '먹다')).toBe(true)
    expect(saysWord('물을 마셔요', '일하다')).toBe(false)
  })
})
