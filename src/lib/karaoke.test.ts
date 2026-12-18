import { describe, expect, it } from 'vitest'
import { spokenUpTo } from './karaoke'

describe('spokenUpTo', () => {
  const msg = 'Hello! Хлеб — это bread. Say it, please.'
  it('highlights up to the end of the word being spoken', () => {
    const r = spokenUpTo(msg, 'Hello!', 0.5)!
    expect(msg.slice(0, r.pos)).toBe('Hello!')
    const b = spokenUpTo(msg, 'Хлеб — это', 0.1)!
    expect(msg.slice(0, b.pos)).toBe('Hello! Хлеб')
  })
  it('starts at the segment when nothing is heard yet, ends at its end when done', () => {
    expect(spokenUpTo(msg, 'Say it, please.', 0)!.pos).toBe(msg.indexOf('Say'))
    expect(spokenUpTo(msg, 'Say it, please.', 1)!.pos).toBe(msg.length)
  })
  it('searches after the previous segment and gives up on unknown text', () => {
    const twice = 'yes and yes'
    expect(spokenUpTo(twice, 'yes', 1, 4)!.start).toBe(8)
    expect(spokenUpTo(msg, 'nothing like it', 0.5)).toBeNull()
    expect(spokenUpTo(msg, '  ', 0.5)).toBeNull()
  })
  it('tolerates line breaks and double spaces the player does not keep', () => {
    const m = 'Good  morning!\nHow are you?'
    const r = spokenUpTo(m, 'Good morning! How are you?', 0.3)!
    expect(r.start).toBe(0)
    expect(m.slice(0, r.pos)).toBe('Good  morning!')
  })
})
