import { describe, it, expect } from 'vitest'
import { buildSystemPrompt, parseReply } from './prompt'

describe('buildSystemPrompt', () => {
  it('A1 asks for Russian explanations and includes age', () => {
    const p = buildSystemPrompt({ age: 62, level: 'A1' })
    expect(p).toContain('по-русски')
    expect(p).toContain('62')
    expect(p).toContain('A1')
    expect(p).toContain('JSON')
  })
  it('A2 uses Russian', () => {
    expect(buildSystemPrompt({ age: 40, level: 'A2' })).toContain('по-русски')
  })
  it('B1 asks for English explanations', () => {
    const p = buildSystemPrompt({ age: 30, level: 'B1' })
    expect(p).toContain('explanation in English')
    expect(p).not.toContain('по-русски')
  })
  it('describes output fields', () => {
    const p = buildSystemPrompt({ age: 30, level: 'B2' })
    for (const k of ['reply', 'correction', 'newWords', 'null']) expect(p).toContain(k)
  })
})

describe('parseReply', () => {
  const json = '{"reply":"Hi!","correction":{"fixed":"I am fine","explanation":"x"},"newWords":[{"word":"fine","translation":"хорошо"}]}'
  it('parses plain JSON', () => {
    expect(parseReply(json)).toEqual({
      reply: 'Hi!',
      correction: { fixed: 'I am fine', explanation: 'x' },
      newWords: [{ word: 'fine', translation: 'хорошо' }],
    })
  })
  it('parses fenced JSON', () => {
    expect(parseReply('```json\n' + json + '\n```').reply).toBe('Hi!')
  })
  it('extracts JSON surrounded by text', () => {
    expect(parseReply('Sure! ' + json + ' Hope it helps').reply).toBe('Hi!')
  })
  it('defaults missing fields', () => {
    expect(parseReply('{"reply":"Hello"}')).toEqual({ reply: 'Hello', correction: null, newWords: [] })
  })
  it('handles non-array newWords and bad correction', () => {
    expect(parseReply('{"reply":"a","correction":"oops","newWords":"x"}')).toEqual({
      reply: 'a', correction: null, newWords: [],
    })
  })
  it('returns raw text on garbage', () => {
    expect(parseReply('just words')).toEqual({ reply: 'just words', correction: null, newWords: [] })
  })
  it('returns raw text on broken JSON', () => {
    expect(parseReply('{oops').reply).toBe('{oops')
  })
})
