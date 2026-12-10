import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addWord, addWordChecked, saveChat, saveWords, MAX_CHAT_MESSAGES, loadProfile, loadWords, saveProfile, loadChat, loadCode, saveCode, isSeeded, markSeeded } from './storage'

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
  it('saveChat keeps only the last 200 messages', () => {
    const ms = Array.from({ length: 250 }, (_, i) => ({ role: 'user' as const, text: `m${i}` }))
    expect(saveChat(ms)).toBe(true)
    const stored = loadChat()
    expect(stored).toHaveLength(MAX_CHAT_MESSAGES)
    expect(stored[0].text).toBe('m50')
    expect(stored.at(-1)!.text).toBe('m249')
  })
  it('addWord accepts an explicit due', () => {
    const ws = addWord('pear', 'груша', 12345)
    expect(ws[0].due).toBe(12345)
  })
})

describe('storage when setItem throws (quota)', () => {
  afterEach(() => vi.restoreAllMocks())
  it('save functions return false and never throw', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    expect(saveChat([{ role: 'user', text: 'x' }])).toBe(false)
    expect(saveWords([])).toBe(false)
    expect(saveProfile({ age: 60, level: 'A2' })).toBe(false)
    expect(saveCode('c')).toBe(false)
    expect(markSeeded()).toBe(false)
    expect(addWordChecked('cat', 'кошка').ok).toBe(false)
    expect(() => addWord('dog', 'собака')).not.toThrow()
  })
})
