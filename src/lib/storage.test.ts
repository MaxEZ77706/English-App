import { beforeEach, describe, expect, it } from 'vitest'
import { addWord, loadProfile, loadWords, saveProfile, loadChat, loadCode, saveCode, isSeeded, markSeeded } from './storage'

beforeEach(() => localStorage.clear())

describe('storage', () => {
  it('loadProfile returns null on invalid JSON', () => {
    localStorage.setItem('profile', '{bad')
    expect(loadProfile()).toBeNull()
  })
  it('round-trips profile', () => {
    saveProfile({ age: 60, level: 'A2' })
    expect(loadProfile()).toEqual({ age: 60, level: 'A2' })
  })
  it('defaults for words, chat, code', () => {
    expect(loadWords()).toEqual([])
    expect(loadChat()).toEqual([])
    expect(loadCode()).toBeNull()
    saveCode('abc')
    expect(loadCode()).toBe('abc')
  })
  it('addWord dedupes case-insensitively', () => {
    addWord('Apple', 'яблоко')
    addWord('Apple', 'яблоко')
    const ws = addWord('apple', 'яблоко')
    expect(ws).toHaveLength(1)
    expect(ws[0].box).toBe(1)
    expect(loadWords()).toHaveLength(1)
  })
  it('seeded flag defaults false and persists', () => {
    expect(isSeeded()).toBe(false)
    markSeeded()
    expect(isSeeded()).toBe(true)
  })
})
