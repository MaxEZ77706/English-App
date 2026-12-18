// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { handleWords, type Deps } from '../../api/_lib/handler'

const profile = { age: 64, level: 'A2' }
const answer = JSON.stringify({
  words: [
    { word: 'bread', translation: 'хлеб' },
    { word: 'milk', translation: 'молоко' },
  ],
})

function deps(over: Partial<Deps> = {}): Deps {
  return { limit: 100, counter: new Map(), callModel: vi.fn(async () => answer), ...over }
}

describe('handleWords', () => {
  it('returns parsed words without the known ones', async () => {
    const d = deps()
    const r = await handleWords({ body: { profile, topic: 'Магазин', known: ['Milk'] } }, d)
    expect(r).toEqual({ status: 200, json: { words: [{ word: 'bread', translation: 'хлеб' }] } })
    const [system, msgs] = (d.callModel as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(system).toContain('Магазин')
    expect(msgs[0].role).toBe('user')
  })

  it('rejects a topic over 60 chars and too many known words', async () => {
    const d = deps()
    expect((await handleWords({ body: { profile, topic: 'x'.repeat(61), known: [] } }, d)).status).toBe(400)
    const known = Array.from({ length: 301 }, (_, i) => `w${i}`)
    expect((await handleWords({ body: { profile, topic: 'Магазин', known } }, d)).status).toBe(400)
    expect((await handleWords({ body: { profile, topic: 'Магазин', known: ['x'.repeat(61)] } }, d)).status).toBe(400)
    expect((await handleWords({ body: { profile, topic: ' ', known: [] } }, d)).status).toBe(400)
    expect(d.callModel).not.toHaveBeenCalled()
  })

  it('returns 502 when the model fails', async () => {
    const d = deps({ callModel: vi.fn(async () => { throw new Error('down') }) })
    const r = await handleWords({ body: { profile, topic: 'Магазин', known: [] } }, d)
    expect(r.status).toBe(502)
  })

  it('stops at the daily limit', async () => {
    const d = deps({ limit: 1 })
    const body = { profile, topic: 'Магазин', known: [] }
    expect((await handleWords({ body }, d)).status).toBe(200)
    expect((await handleWords({ body }, d)).status).toBe(429)
  })
})

describe('photos for words', () => {
  const withQueries = JSON.stringify({
    words: [
      { word: 'bread', translation: 'хлеб', emoji: '🍞', photo_query: 'loaf of bread' },
      { word: 'how much?', translation: 'сколько стоит?', emoji: '💬', photo_query: '' },
      { word: 'receipt', translation: 'чек', emoji: '🧾', photo_query: 'shop receipt' },
    ],
  })

  it('adds a stock photo to words that can be shown, keeps the emoji, never leaks the search query', async () => {
    const findPhoto = vi.fn(async (q: string) => (q === 'loaf of bread' ? 'https://cdn.pixabay.com/photo/1/bread_150.jpg' : null))
    const d = deps({ callModel: vi.fn(async () => withQueries), findPhoto })
    const r = await handleWords({ body: { profile, topic: 'Магазин', known: [] } }, d)
    expect(r.json).toEqual({
      words: [
        { word: 'bread', translation: 'хлеб', emoji: '🍞', photo: 'https://cdn.pixabay.com/photo/1/bread_150.jpg' },
        { word: 'how much?', translation: 'сколько стоит?', emoji: '💬' },
        { word: 'receipt', translation: 'чек', emoji: '🧾' },
      ],
    })
    expect(findPhoto).toHaveBeenCalledTimes(2) // для «how much?» фото не ищем
    expect(findPhoto).toHaveBeenCalledWith('loaf of bread', 'bread')
  })

  it('a failing photo search still returns the words', async () => {
    const d = deps({ callModel: vi.fn(async () => withQueries), findPhoto: vi.fn(async () => { throw new Error('pixabay down') }) })
    const r = await handleWords({ body: { profile, topic: 'Магазин', known: [] } }, d)
    expect(r.status).toBe(200)
    expect((r.json as { words: { photo?: string }[] }).words.every((w) => !w.photo)).toBe(true)
  })

  it('without a photo service the words come without photos', async () => {
    const d = deps({ callModel: vi.fn(async () => withQueries) })
    const r = await handleWords({ body: { profile, topic: 'Магазин', known: [] } }, d)
    expect(JSON.stringify(r.json)).not.toContain('photo')
  })
})
