import { describe, expect, it, vi } from 'vitest'
import { createPlayer, pieces } from './player'
import { openScribe, pcmToBase64, scribeUrl } from './scribe'

describe('scribe', () => {
  it('builds the realtime URL with English first, Russian as fallback, and silence commits', () => {
    const u = new URL(scribeUrl('sutkn_1'))
    expect(u.origin + u.pathname).toBe('wss://api.elevenlabs.io/v1/speech-to-text/realtime')
    expect(Object.fromEntries(u.searchParams)).toMatchObject({
      model_id: 'scribe_v3_live',
      token: 'sutkn_1',
      audio_format: 'pcm_16000',
      commit_strategy: 'vad',
      language_code: 'en',
    })
    expect(u.searchParams.getAll('secondary_languages')).toEqual(['ru'])
    expect(u.searchParams.has('multilang_mode')).toBe(false)
    // Уверенность в каждом слове приходит только вместе с метками времени.
    expect(u.searchParams.get('include_timestamps')).toBe('true')
  })

  it('encodes PCM as little-endian base64', () => {
    expect(pcmToBase64(new Int16Array([1, -1]))).toBe(btoa(String.fromCharCode(1, 0, 255, 255)))
  })

  class FakeWS {
    static OPEN = 1
    static last: FakeWS
    readyState = 0
    sent: string[] = []
    onmessage: ((e: { data: string }) => void) | null = null
    onerror: (() => void) | null = null
    onclose: (() => void) | null = null
    onopen: (() => void) | null = null
    url: string
    constructor(url: string) { this.url = url; FakeWS.last = this }
    send(d: string) { this.sent.push(d) }
    close() { this.onclose?.() }
    msg(o: unknown) { this.onmessage!({ data: JSON.stringify(o) }) }
  }

  it('routes transcripts and reports errors once; our own close is silent', () => {
    const h = { onPartial: vi.fn(), onCommitted: vi.fn(), onError: vi.fn() }
    const s = openScribe('t', h, FakeWS as unknown as typeof WebSocket)
    const ws = FakeWS.last
    s.send(new Int16Array(4)) // ещё не открыт — не отправляем
    expect(ws.sent).toHaveLength(0)
    ws.readyState = 1
    s.send(new Int16Array([0, 0]))
    expect(JSON.parse(ws.sent[0])).toEqual({ message_type: 'input_audio_chunk', audio_base_64: 'AAAAAA==', commit: false, sample_rate: 16000 })
    ws.msg({ message_type: 'session_started', session_id: 'x' })
    ws.msg({ message_type: 'partial_transcript', text: 'I want' })
    ws.msg({ message_type: 'committed_transcript', text: 'I want купить пылесос' })
    expect(h.onPartial).toHaveBeenCalledWith('I want')
    expect(h.onCommitted).toHaveBeenCalledWith('I want купить пылесос')
    ws.msg({ message_type: 'quota_exceeded', error: 'no' })
    expect(h.onError).toHaveBeenCalledTimes(1)
    expect(h.onError).toHaveBeenCalledWith('quota_exceeded')

    const h2 = { onPartial: vi.fn(), onCommitted: vi.fn(), onError: vi.fn() }
    openScribe('t', h2, FakeWS as unknown as typeof WebSocket).close()
    expect(h2.onError).not.toHaveBeenCalled()
  })

  it('tells the service which words to expect: waits for the connection and does not repeat the same list', () => {
    const h = { onPartial: vi.fn(), onCommitted: vi.fn(), onError: vi.fn() }
    const s = openScribe('t', h, FakeWS as unknown as typeof WebSocket)
    const ws = FakeWS.last
    s.expect(['shop'])
    expect(ws.sent).toHaveLength(0)
    ws.readyState = 1
    ws.onopen!()
    expect(JSON.parse(ws.sent[0])).toEqual({ message_type: 'update_keyterms', keyterms: ['shop'] })
    s.expect(['shop'])
    expect(ws.sent).toHaveLength(1)
    s.expect([])
    expect(JSON.parse(ws.sent[1])).toEqual({ message_type: 'update_keyterms', keyterms: [] })
    // Отказ принять список — не повод прерывать урок.
    ws.msg({ message_type: 'keyterms_updated' })
    ws.msg({ message_type: 'keyterms_update_rejected', reason: 'invalid_keyterm' })
    expect(h.onError).not.toHaveBeenCalled()
  })

  const w = (text: string, logprob: number) => ({ text, type: 'word', logprob })
  const timed = (text: string) => ({
    message_type: 'committed_transcript_with_timestamps',
    text,
    words: [w('I', -0.01), { text: ' ', type: 'spacing' }, w('bought', -2.3), { text: ' ', type: 'spacing' }, w('bread.', -0.05), w('купила', -3)],
  })

  it('reports English words heard with low confidence, and delivers each phrase once whichever message comes first', () => {
    const h = { onPartial: vi.fn(), onCommitted: vi.fn(), onError: vi.fn(), onUnsure: vi.fn() }
    openScribe('t', h, FakeWS as unknown as typeof WebSocket)
    const ws = FakeWS.last
    // Сначала обычный текст, потом он же с уверенностью по словам.
    ws.msg({ message_type: 'committed_transcript', text: 'I bought bread. купила' })
    ws.msg(timed('I bought bread. купила'))
    expect(h.onCommitted).toHaveBeenCalledTimes(1)
    expect(h.onUnsure).toHaveBeenCalledWith(['bought'], 'I bought bread. купила') // русские слова не в счёт
    // Наоборот: сначала с уверенностью, потом обычный — фраза всё равно одна.
    ws.msg(timed('I bought bread. купила'))
    ws.msg({ message_type: 'committed_transcript', text: 'I bought bread. купила' })
    expect(h.onCommitted).toHaveBeenCalledTimes(2)
    expect(h.onUnsure).toHaveBeenCalledTimes(2)
  })
})

describe('pieces', () => {
  it('splits long text by sentences so nothing is cut off, and leaves short text alone', () => {
    expect(pieces('Hi. How are you?')).toEqual(['Hi. How are you?'])
    const long = Array.from({ length: 30 }, (_, i) => `This is sentence number ${i}.`).join(' ')
    const out = pieces(long)
    expect(out.every((p) => p.length <= 390 && p.endsWith('.'))).toBe(true)
    expect(out.join(' ')).toBe(long)
    const noStops = 'word '.repeat(200).trim()
    expect(pieces(noStops).join(' ')).toBe(noStops)
  })
})

describe('player', () => {
  function fakeCtx() {
    const sources: { buffer: { duration: number; id: string }; onended: (() => void) | null; started: boolean; stopped: boolean }[] = []
    const ctx = {
      decodeAudioData: async (b: ArrayBuffer) => ({ duration: 1, id: new TextDecoder().decode(b) }),
      createBufferSource: () => {
        const s = { buffer: null as never, onended: null, started: false, stopped: false, connect() {}, start() { s.started = true }, stop() { s.stopped = true } }
        sources.push(s)
        return s
      },
      destination: {},
    }
    return { ctx: ctx as unknown as AudioContext, sources }
  }
  const tick = () => new Promise((r) => setTimeout(r, 0))

  it('asks for slow audio only for a slow say', async () => {
    const { ctx } = fakeCtx()
    const calls: unknown[][] = []
    const p = createPlayer(ctx, async (...args: unknown[]) => { calls.push(args); return new TextEncoder().encode(String(args[0])).buffer as ArrayBuffer }, vi.fn())
    p.say('Hello.')
    p.say('Hello again.', { slow: true })
    expect(calls).toHaveLength(2)
    expect(calls[0]).toHaveLength(3)
    expect(calls[1][3]).toBe(true)
    p.stop()
  })

  it('reports the loudness of what is playing, for the lips', async () => {
    const { ctx, sources } = fakeCtx()
    const c = ctx as unknown as Record<string, unknown>
    c.createAnalyser = () => ({ fftSize: 4, connect() {}, getByteTimeDomainData: (a: Uint8Array) => a.set([128, 192, 128, 64]) })
    const p = createPlayer(ctx, async (t) => new TextEncoder().encode(t).buffer as ArrayBuffer, vi.fn())
    expect(p.level!()).toBe(0)
    p.say('Hello.')
    await tick(); await tick()
    expect(sources).toHaveLength(1)
    expect(p.level!()).toBeGreaterThan(0.5)
    p.stop()
    expect(p.level!()).toBe(0)
  })

  it('tells which piece is playing and how much of it is done, for the karaoke', async () => {
    const { ctx, sources } = fakeCtx()
    const c = ctx as unknown as { currentTime: number }
    c.currentTime = 10
    const p = createPlayer(ctx, async (t) => new TextEncoder().encode(t).buffer as ArrayBuffer, vi.fn())
    expect(p.now!()).toBeNull()
    p.say('Хлеб — это bread.')
    await tick(); await tick()
    expect(p.now!()).toEqual({ text: 'Хлеб — это', frac: 0 })
    c.currentTime = 10.5
    expect(p.now!()).toEqual({ text: 'Хлеб — это', frac: 0.5 })
    c.currentTime = 12
    expect(p.now!()!.frac).toBe(1)
    sources[0].onended!()
    await tick(); await tick()
    expect(p.now!()!.text).toBe('bread.')
    sources[1].onended!()
    await tick()
    expect(p.now!()).toBeNull()
    p.stop()
    expect(p.now!()).toBeNull()
  })

  it('plays sentences in order even if later audio arrives first', async () => {
    const { ctx, sources } = fakeCtx()
    const resolvers: Record<string, () => void> = {}
    const fetchAudio = (t: string) =>
      new Promise<ArrayBuffer>((r) => { resolvers[t] = () => r(new TextEncoder().encode(t).buffer as ArrayBuffer) })
    const p = createPlayer(ctx, fetchAudio, vi.fn())
    p.say('One.')
    p.say('Two.')
    const done = vi.fn()
    p.whenDone(done)
    resolvers['Two.']()
    await tick()
    expect(sources).toHaveLength(0)
    resolvers['One.']()
    await tick()
    expect(sources.map((s) => s.buffer.id)).toEqual(['One.'])
    sources[0].onended!()
    await tick(); await tick()
    expect(sources.map((s) => s.buffer.id)).toEqual(['One.', 'Two.'])
    expect(done).not.toHaveBeenCalled()
    sources[1].onended!()
    await tick()
    expect(done).toHaveBeenCalled()
  })

  it('stop aborts pending audio and silences the current sentence', async () => {
    const { ctx, sources } = fakeCtx()
    const signals: AbortSignal[] = []
    const p = createPlayer(ctx, async (t, s) => { signals.push(s); return new TextEncoder().encode(t).buffer as ArrayBuffer }, vi.fn())
    p.say('One.')
    p.say('Two.')
    await tick(); await tick()
    p.stop()
    expect(sources[0].stopped).toBe(true)
    expect(signals.every((s) => s.aborted)).toBe(true)
    const done = vi.fn()
    p.whenDone(done)
    expect(done).toHaveBeenCalled()
  })

  it('reports a failed sentence and keeps going', async () => {
    const { ctx, sources } = fakeCtx()
    const onError = vi.fn()
    const p = createPlayer(ctx, async (t) => { if (t === 'Bad.') throw new Error('limit'); return new TextEncoder().encode(t).buffer as ArrayBuffer }, onError)
    p.say('...')
    p.say('Bad.')
    p.say('Good.')
    await tick(); await tick(); await tick()
    expect(onError).toHaveBeenCalledTimes(1)
    expect(sources.map((s) => s.buffer.id)).toEqual(['Good.'])
  })
})
