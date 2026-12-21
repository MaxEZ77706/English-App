// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { handle } from '../../api/_lib/handler'

const profile = { age: 60, level: 'A2' }
const body = { profile, messages: [{ role: 'user', content: 'Hi' }] }

function deps(over: Record<string, unknown> = {}) {
  return {
    limit: 100,
    counter: new Map<string, number>(),
    callModel: vi.fn(async () => 'raw reply'),
    ...over,
  } as Parameters<typeof handle>[1]
}

describe('handle', () => {
  it('returns 200 {raw} for valid request and passes system prompt', async () => {
    const d = deps()
    const r = await handle({ body }, d)
    expect(r).toEqual({ status: 200, json: { raw: 'raw reply' } })
    const [system, msgs] = (d.callModel as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(typeof system).toBe('string')
    expect(msgs).toEqual(body.messages)
  })

  it('returns 429 on the third call when limit is 2', async () => {
    const d = deps({ limit: 2 })
    expect((await handle({ body }, d)).status).toBe(200)
    expect((await handle({ body }, d)).status).toBe(200)
    const r = await handle({ body }, d)
    expect(r).toEqual({ status: 429, json: { error: 'limit' } })
  })

  it.each([
    ['null', null],
    ['no messages', { profile, messages: [] }],
    ['bad level', { profile: { age: 60, level: 'C2' }, messages: body.messages }],
    ['bad age', { profile: { age: '60', level: 'A2' }, messages: body.messages }],
    ['last is assistant', { profile, messages: [{ role: 'assistant', content: 'x' }] }],
    ['bad role', { profile, messages: [{ role: 'system', content: 'x' }] }],
    ['non-string content', { profile, messages: [{ role: 'user', content: 5 }] }],
  ])('returns 400 for invalid body: %s', async (_n, b) => {
    const r = await handle({ body: b }, deps())
    expect(r).toEqual({ status: 400, json: { error: 'bad_request' } })
  })

  it('keeps last 20 messages, starting with a user message', async () => {
    const messages = Array.from({ length: 30 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `m${i}`,
    }))
    messages.push({ role: 'user', content: 'last' }) // 31 msgs; last 20 start at index 11 (assistant)
    const d = deps()
    await handle({ body: { profile, messages } }, d)
    const msgs = (d.callModel as ReturnType<typeof vi.fn>).mock.calls[0][1]
    expect(msgs[0].role).toBe('user')
    expect(msgs.length).toBeLessThanOrEqual(20)
    expect(msgs.at(-1).content).toBe('last')
  })

  it('rejects a message over 8000 chars but accepts exactly 8000 (a textbook lesson plan is long)', async () => {
    const mk = (n: number) => ({ profile, messages: [{ role: 'user', content: 'a'.repeat(n) }] })
    expect((await handle({ body: mk(8000) }, deps())).status).toBe(200)
    expect((await handle({ body: mk(8001) }, deps())).status).toBe(400)
  })

  it('accepts assistant messages up to 4000 chars but rejects 4001', async () => {
    const mk = (n: number) => ({
      profile,
      messages: [
        { role: 'user', content: 'Hi' },
        { role: 'assistant', content: 'a'.repeat(n) },
        { role: 'user', content: 'ok' },
      ],
    })
    expect((await handle({ body: mk(2000) }, deps())).status).toBe(200)
    expect((await handle({ body: mk(4000) }, deps())).status).toBe(200)
    expect((await handle({ body: mk(4001) }, deps())).status).toBe(400)
  })

  it('drops oldest messages when total exceeds 24000 chars, keeping a user first', async () => {
    const messages = Array.from({ length: 9 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: String(i).repeat(3000),
    })) // 27000 chars, ends with user
    const d = deps()
    const r = await handle({ body: { profile, messages } }, d)
    expect(r.status).toBe(200)
    const msgs = (d.callModel as ReturnType<typeof vi.fn>).mock.calls[0][1]
    // dropping m0 gives 24000 (ok), which starts with an assistant -> dropped too
    expect(msgs[0].role).toBe('user')
    expect(msgs[0].content[0]).toBe('2')
    expect(msgs.at(-1).content[0]).toBe('8')
    expect(msgs.reduce((n: number, m: { content: string }) => n + m.content.length, 0)).toBeLessThanOrEqual(24000)
  })

  it('returns 502 upstream when model throws, without leaking details', async () => {
    const d = deps({
      callModel: vi.fn(async () => {
        throw new Error('sk-secret boom')
      }),
    })
    const r = await handle({ body }, d)
    expect(r).toEqual({ status: 502, json: { error: 'upstream' } })
  })
})
