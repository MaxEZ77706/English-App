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
  return { accessCode: 'secret', limit: 100, counter: new Map(), callModel: vi.fn(async () => answer), ...over }
}

describe('handleWords', () => {
  it('returns parsed words without the known ones', async () => {
    const d = deps()
    const r = await handleWords({ code: 'secret', body: { profile, topic: 'Магазин', known: ['Milk'] } }, d)
    expect(r).toEqual({ status: 200, json: { words: [{ word: 'bread', translation: 'хлеб' }] } })
    const [system, msgs] = (d.callModel as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(system).toContain('Магазин')
    expect(msgs[0].role).toBe('user')
  })

  it('rejects a bad code', async () => {
    const r = await handleWords({ code: 'nope', body: { profile, topic: 'Магазин', known: [] } }, deps())
    expect(r.status).toBe(401)
  })

  it('rejects a topic over 60 chars and too many known words', async () => {
    const d = deps()
    expect((await handleWords({ code: 'secret', body: { profile, topic: 'x'.repeat(61), known: [] } }, d)).status).toBe(400)
    const known = Array.from({ length: 301 }, (_, i) => `w${i}`)
    expect((await handleWords({ code: 'secret', body: { profile, topic: 'Магазин', known } }, d)).status).toBe(400)
    expect((await handleWords({ code: 'secret', body: { profile, topic: 'Магазин', known: ['x'.repeat(61)] } }, d)).status).toBe(400)
    expect((await handleWords({ code: 'secret', body: { profile, topic: ' ', known: [] } }, d)).status).toBe(400)
    expect(d.callModel).not.toHaveBeenCalled()
  })

  it('returns 502 when the model fails', async () => {
    const d = deps({ callModel: vi.fn(async () => { throw new Error('down') }) })
    const r = await handleWords({ code: 'secret', body: { profile, topic: 'Магазин', known: [] } }, d)
    expect(r.status).toBe(502)
  })

  it('stops at the daily limit', async () => {
    const d = deps({ limit: 1 })
    const body = { profile, topic: 'Магазин', known: [] }
    expect((await handleWords({ code: 'secret', body }, d)).status).toBe(200)
    expect((await handleWords({ code: 'secret', body }, d)).status).toBe(429)
  })
})
