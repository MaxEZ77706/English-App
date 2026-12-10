import { afterEach, expect, test, vi } from 'vitest'
import { sendChat } from './api'
import type { ChatMsg } from './types'

const profile = { age: 60, level: 'A2' as const }
const hist: ChatMsg[] = [{ role: 'user', text: 'Hi' }]

function mockFetch(status: number, body: unknown = {}) {
  const f = vi.fn().mockResolvedValue({ ok: status >= 200 && status < 300, status, json: async () => body })
  vi.stubGlobal('fetch', f)
  return f
}
afterEach(() => vi.unstubAllGlobals())

test('success parses raw and sends code, profile and last 20 messages', async () => {
  const f = mockFetch(200, { raw: '{"reply":"Hello!","correction":null,"newWords":[]}' })
  const many: ChatMsg[] = Array.from({ length: 25 }, (_, i) => ({
    role: i % 2 ? 'assistant' : 'user',
    text: `m${i}`,
    correction: { fixed: 'x', explanation: 'y' },
  }))
  const r = await sendChat('abc', profile, many)
  expect(r.reply).toBe('Hello!')
  const [url, init] = f.mock.calls[0]
  expect(url).toBe('/api/chat')
  expect(init.method).toBe('POST')
  expect(init.headers['x-access-code']).toBe('abc')
  const body = JSON.parse(init.body)
  expect(body.profile).toEqual(profile)
  expect(body.messages).toHaveLength(20)
  expect(body.messages[0]).toEqual({ role: 'assistant', content: 'm5' })
})

test.each([
  [401, 'bad_code'],
  [429, 'limit'],
  [400, 'too_long'],
  [500, 'server'],
  [502, 'server'],
])('status %i -> %s', async (status, msg) => {
  mockFetch(status, { error: 'x' })
  await expect(sendChat('c', profile, hist)).rejects.toThrow(msg)
})

test('fetch failure -> network', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fail')))
  await expect(sendChat('c', profile, hist)).rejects.toThrow('network')
})

test('ok but unreadable body -> server', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) }))
  await expect(sendChat('c', profile, hist)).rejects.toThrow('server')
})
