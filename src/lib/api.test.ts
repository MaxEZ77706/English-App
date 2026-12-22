import { afterEach, expect, test, vi } from 'vitest'
import { fetchTopicWords, sendChat } from './api'
import type { ChatMsg } from './types'

const profile = { age: 60, level: 'A2' as const }
const hist: ChatMsg[] = [{ role: 'user', text: 'Hi' }]

function mockFetch(status: number, body: unknown = {}) {
  const f = vi.fn().mockResolvedValue({ ok: status >= 200 && status < 300, status, json: async () => body })
  vi.stubGlobal('fetch', f)
  return f
}
afterEach(() => vi.unstubAllGlobals())

test('success parses raw and sends code, profile and last 60 messages', async () => {
  const f = mockFetch(200, { raw: '{"reply":"Hello!","correction":null,"newWords":[]}' })
  const many: ChatMsg[] = Array.from({ length: 65 }, (_, i) => ({
    role: i % 2 ? 'assistant' : 'user',
    text: `m${i}`,
    correction: { fixed: 'x', explanation: 'y' },
  }))
  const r = await sendChat(profile, many)
  expect(r.reply).toBe('Hello!')
  const [url, init] = f.mock.calls[0]
  expect(url).toBe('/api/chat')
  expect(init.method).toBe('POST')
  expect(init.headers['x-access-code']).toBeUndefined()
  const body = JSON.parse(init.body)
  expect(body.profile).toEqual(profile)
  expect(body.messages).toHaveLength(59) // разговор начинается с реплики ученика
  expect(body.messages[0]).toEqual({ role: 'user', content: 'm6' })
  expect(body.messages[1]).toEqual({
    role: 'assistant',
    content: JSON.stringify({ reply: 'm7', correction: { fixed: 'x', explanation: 'y' }, newWords: [] }),
  })
})

test('assistant turns are JSON with null correction and empty words by default', async () => {
  const f = mockFetch(200, { raw: '{"reply":"ok","correction":null,"newWords":[]}' })
  await sendChat(profile, [
    { role: 'user', text: 'Hi' },
    { role: 'assistant', text: 'Hello' },
    { role: 'user', text: 'Bye' },
  ])
  const body = JSON.parse(f.mock.calls[0][1].body)
  expect(JSON.parse(body.messages[1].content)).toEqual({ reply: 'Hello', correction: null, newWords: [] })
})

test.each([
  [429, 'limit'],
  [400, 'too_long'],
  [500, 'server'],
  [502, 'server'],
])('status %i -> %s', async (status, msg) => {
  mockFetch(status, { error: 'x' })
  await expect(sendChat(profile, hist)).rejects.toThrow(msg)
})

test('fetch failure -> network', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fail')))
  await expect(sendChat(profile, hist)).rejects.toThrow('network')
})

test('ok but unreadable body -> server', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) }))
  await expect(sendChat(profile, hist)).rejects.toThrow('server')
})

test('fetchTopicWords returns words and sends topic, profile and the last 300 known words', async () => {
  const f = mockFetch(200, { words: [{ word: 'bread', translation: 'хлеб' }, { word: 5 }] })
  const known = Array.from({ length: 310 }, (_, i) => `w${i}`)
  const r = await fetchTopicWords(profile, 'Shopping', known)
  expect(r).toEqual([{ word: 'bread', translation: 'хлеб' }])
  const [url, init] = f.mock.calls[0]
  expect(url).toBe('/api/words')
  expect(init.headers['x-access-code']).toBeUndefined()
  const body = JSON.parse(init.body)
  expect(body.topic).toBe('Shopping')
  expect(body.profile).toEqual(profile)
  expect(body.known).toHaveLength(300)
  expect(body.known[0]).toBe('w10')
})

test('fetchTopicWords returns [] on 500, network error and bad JSON', async () => {
  mockFetch(500)
  expect(await fetchTopicWords(profile, 'Shopping', [])).toEqual([])
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
  expect(await fetchTopicWords(profile, 'Shopping', [])).toEqual([])
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => { throw new Error('x') } }))
  expect(await fetchTopicWords(profile, 'Shopping', [])).toEqual([])
})

test('fetchTopicWords gives up after 8 seconds and returns []', async () => {
  vi.useFakeTimers()
  let aborted = false
  vi.stubGlobal(
    'fetch',
    vi.fn((_u: string, init: RequestInit) => new Promise((_res, rej) => {
      init.signal!.addEventListener('abort', () => { aborted = true; rej(new DOMException('aborted', 'AbortError')) })
    })),
  )
  const p = fetchTopicWords(profile, 'Shopping', [])
  await vi.advanceTimersByTimeAsync(8000)
  expect(await p).toEqual([])
  expect(aborted).toBe(true)
  vi.useRealTimers()
})

test('fetchTopicWords keeps the emoji and a Pixabay photo, drops anything else', async () => {
  mockFetch(200, {
    words: [
      { word: 'bread', translation: 'хлеб', emoji: '🍞', photo: 'https://cdn.pixabay.com/photo/1/b_150.jpg', extra: 1 },
      { word: 'milk', translation: 'молоко', photo: 'javascript:alert(1)' },
      { word: 'cash', translation: 'наличные', photo: 'https://evil.example/c.jpeg' },
    ],
  })
  expect(await fetchTopicWords(profile, 'Shopping', [])).toEqual([
    { word: 'bread', translation: 'хлеб', emoji: '🍞', photo: 'https://cdn.pixabay.com/photo/1/b_150.jpg' },
    { word: 'milk', translation: 'молоко' },
    { word: 'cash', translation: 'наличные' },
  ])
})
