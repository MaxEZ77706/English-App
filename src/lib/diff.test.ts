import { describe, expect, it } from 'vitest'
import { wordDiff } from './diff'

describe('wordDiff', () => {
  it('marks the wrong word and the right one', () => {
    expect(wordDiff('I drinks coffee every day', 'I drink coffee every day.')).toEqual([
      { text: 'I', kind: 'same' },
      { text: 'drinks', kind: 'del' },
      { text: 'drink', kind: 'add' },
      { text: 'coffee every day.', kind: 'same' },
    ])
  })
  it('shows added articles and a Russian word replaced by English', () => {
    expect(wordDiff('I want to buy пылесос', 'I want to buy a vacuum cleaner.')).toEqual([
      { text: 'I want to buy', kind: 'same' },
      { text: 'пылесос', kind: 'del' },
      { text: 'a vacuum cleaner.', kind: 'add' },
    ])
  })
  it('ignores case and punctuation differences', () => {
    expect(wordDiff('hello how are you', 'Hello, how are you?').every((p) => p.kind === 'same')).toBe(true)
  })
})
