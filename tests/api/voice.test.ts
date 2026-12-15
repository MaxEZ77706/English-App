// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { handleCheck, runTalk, type Sink, type TalkDeps } from '../../api/_lib/handler'

const profile = { age: 60, level: 'A2' }
const talkBody = { profile, messages: [{ role: 'user', content: 'yesterday I go to shop' }] }

function sink() {
  const log: string[] = []
  const s: Sink & { log: string[] } = {
    log,
    json: (status, body) => log.push(`json ${status} ${JSON.stringify(body)}`),
    begin: () => log.push('begin'),
    write: (t) => log.push(`write ${t}`),
    end: () => log.push('end'),
  }
  return s
}

function talkDeps(stream: TalkDeps['stream'], over: Partial<TalkDeps> = {}): TalkDeps {
  return { limit: 100, counter: new Map(), stream, ...over }
}

describe('runTalk', () => {
  it('streams text chunks between begin and end, with the voice prompt', async () => {
    const stream = vi.fn(async (_s: string, _m: unknown, on: (t: string) => void) => {
      on('Oh nice! ')
      on('What did you buy?')
    })
    const s = sink()
    await runTalk({ body: talkBody }, talkDeps(stream), s)
    expect(s.log).toEqual(['begin', 'write Oh nice! ', 'write What did you buy?', 'end'])
    const [system, msgs] = stream.mock.calls[0]
    expect(system).toContain('voice lesson')
    expect(msgs).toEqual(talkBody.messages)
  })

  it('passes the request abort signal to the model stream', async () => {
    const stream = vi.fn(async (_s: string, _m: unknown, on: (t: string) => void, _sig?: AbortSignal) => on('Hi'))
    const ctrl = new AbortController()
    await runTalk({ body: talkBody, signal: ctrl.signal }, talkDeps(stream), sink())
    expect(stream.mock.calls[0][3]).toBe(ctrl.signal)
  })

  it('returns 400 for a bad body', async () => {
    const s = sink()
    await runTalk({ body: { profile, messages: [] } }, talkDeps(vi.fn()), s)
    expect(s.log).toEqual(['json 400 {"error":"bad_request"}'])
  })

  it('returns 429 after the daily limit', async () => {
    const d = talkDeps(async (_s, _m, on) => on('Hi'), { limit: 1 })
    await runTalk({ body: talkBody }, d, sink())
    const s = sink()
    await runTalk({ body: talkBody }, d, s)
    expect(s.log).toEqual(['json 429 {"error":"limit"}'])
  })

  it('returns 502 when the model fails before any text', async () => {
    const s = sink()
    await runTalk({ body: talkBody }, talkDeps(async () => { throw new Error('x') }), s)
    expect(s.log).toEqual(['json 502 {"error":"upstream"}'])
  })

  it('returns 502 when the model produces no text', async () => {
    const s = sink()
    await runTalk({ body: talkBody }, talkDeps(async () => {}), s)
    expect(s.log).toEqual(['json 502 {"error":"upstream"}'])
  })

  it('ends the stream cleanly when the model fails after text started', async () => {
    const s = sink()
    await runTalk(
      { body: talkBody },
      talkDeps(async (_s, _m, on) => {
        on('Hello.')
        throw new Error('cut')
      }),
      s,
    )
    expect(s.log).toEqual(['begin', 'write Hello.', 'end'])
  })
})

describe('handleCheck', () => {
  const deps = (over: Record<string, unknown> = {}) =>
    ({
        limit: 100,
      counter: new Map<string, number>(),
      callModel: vi.fn(async () => '{"correction":null}'),
      ...over,
    }) as Parameters<typeof handleCheck>[1]

  it('returns raw model output and sends the phrase as one user message', async () => {
    const d = deps()
    const r = await handleCheck({ body: { profile, text: 'I go yesterday' } }, d)
    expect(r).toEqual({ status: 200, json: { raw: '{"correction":null}' } })
    const [system, msgs] = (d.callModel as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(system).toContain('speech recognition')
    expect(msgs).toEqual([{ role: 'user', content: 'I go yesterday' }])
  })

  it('rejects empty, too long or missing text with 400', async () => {
    for (const text of ['', '   ', 'a'.repeat(501), undefined]) {
      const r = await handleCheck({ body: { profile, text } }, deps())
      expect(r.status).toBe(400)
    }
  })

  it('has its own daily counter, separate from talk', async () => {
    const counter = new Map<string, number>()
    const d = deps({ limit: 1, counter })
    await runTalk({ body: talkBody }, talkDeps(async (_s, _m, on) => on('Hi'), { limit: 1, counter }), sink())
    expect((await handleCheck({ body: { profile, text: 'hi' } }, d)).status).toBe(200)
    expect((await handleCheck({ body: { profile, text: 'hi' } }, d)).status).toBe(429)
  })

  it('returns 502 when the model fails', async () => {
    const r = await handleCheck(
      { body: { profile, text: 'hi' } },
      deps({ callModel: vi.fn(async () => { throw new Error('x') }) }),
    )
    expect(r).toEqual({ status: 502, json: { error: 'upstream' } })
  })
})
