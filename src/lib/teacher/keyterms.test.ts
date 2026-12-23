import { describe, expect, it } from 'vitest'
import { expectedTerms } from './keyterms'

describe('expectedTerms', () => {
  it('puts the word the teacher asked to repeat first, then the lesson words', () => {
    expect(expectedTerms('Отлично! Повторите: shop.', ['bread', 'shop'])).toEqual(['shop', 'bread'])
  })
  it('takes short phrases, but not the teacher\'s own questions or long sentences', () => {
    expect(expectedTerms('Скажите: «I go to the shop». What did you buy today?', [])).toEqual(['I go to the shop'])
    expect(expectedTerms('Как сказать «магазин»? Shop?', [])).toEqual(['Shop'])
    expect(expectedTerms('Yesterday I went to the big new shop with my sister.', [])).toEqual([])
  })
  it('works for Korean and ignores Russian', () => {
    expect(expectedTerms('Повторите: 가게에 가요. Это «иду в магазин».', ['가게'], 'ko')).toEqual(['가게에 가요', '가게'])
  })
  it('cleans the words and stays inside the service limits', () => {
    expect(expectedTerms('', ['ice-cream (dessert)', "don't", 'a', '  '])).toEqual(['ice-cream dessert', "don't"])
    const many = Array.from({ length: 200 }, (_, i) => 'word' + 'abcdefghij'[i % 10] + 'abcdefghijklmnopqrst'[Math.floor(i / 10)] + 'x'.repeat(30))
    const out = expectedTerms('', many)
    expect(out.length).toBeLessThanOrEqual(100)
    expect(out.join('').length).toBeLessThanOrEqual(1000)
  })
})
