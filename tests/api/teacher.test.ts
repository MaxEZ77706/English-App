// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_VOICE_ID, createSttToken, pickVoice, synthesize } from '../../api/_lib/eleven'
import { handleSttToken, handleTts } from '../../api/_lib/handler'

const base = () => ({ limit: 2, counter: new Map<string, number>() })

describe('handleSttToken', () => {
  it('returns a token', async () => {
    const r = await handleSttToken({ ...base(), configured: true, createToken: async () => 'sutkn_1' })
    expect(r).toEqual({ status: 200, json: { token: 'sutkn_1' } })
  })
  it('returns 503 when the ElevenLabs key is not set', async () => {
    const r = await handleSttToken({ ...base(), configured: false, createToken: vi.fn() })
    expect(r).toEqual({ status: 503, json: { error: 'voice_not_configured' } })
  })
  it('applies the daily limit and maps upstream failures to 502', async () => {
    const d = { ...base(), configured: true, createToken: async () => 't' }
    await handleSttToken(d)
    await handleSttToken(d)
    expect((await handleSttToken(d)).status).toBe(429)
    const fail = await handleSttToken(
      { ...base(), configured: true, createToken: async () => { throw new Error('x') } },
    )
    expect(fail).toEqual({ status: 502, json: { error: 'upstream' } })
  })
})

describe('handleTts', () => {
  const audio = new Uint8Array([1, 2, 3]).buffer
  it('returns audio for a sentence', async () => {
    const synth = vi.fn(async () => audio)
    const r = await handleTts({ body: { text: ' Hello! ' } }, { ...base(), configured: true, synth })
    expect(r.status).toBe(200)
    expect(r.audio).toBe(audio)
    expect(synth).toHaveBeenCalledWith('Hello!', undefined, undefined)
  })
  it('asks for slower speech only when slow is exactly true', async () => {
    const synth = vi.fn(async () => audio)
    await handleTts({ body: { text: 'Hello!', lang: 'en', slow: true } }, { ...base(), configured: true, synth })
    expect(synth).toHaveBeenLastCalledWith('Hello!', undefined, 'en', true)
    await handleTts({ body: { text: 'Hello!', slow: 'yes' } }, { ...base(), configured: true, synth })
    expect(synth).toHaveBeenLastCalledWith('Hello!', undefined, undefined)
  })
  it('rejects empty or too long text', async () => {
    for (const text of ['', ' ', 'a'.repeat(401), 5]) {
      const r = await handleTts({ body: { text } }, { ...base(), configured: true, synth: vi.fn() })
      expect(r.status).toBe(400)
    }
  })
  it('rejects an unconfigured server', async () => {
    expect((await handleTts({ body: { text: 'hi' } }, { ...base(), configured: false, synth: vi.fn() })).status).toBe(503)
  })
})

describe('ElevenLabs calls', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('requests a realtime scribe token with the key in a header', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ token: 'sutkn_9' })))
    vi.stubGlobal('fetch', f)
    expect(await createSttToken('KEY')).toBe('sutkn_9')
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain('/v1/single-use-token/realtime_scribe?max_session_duration_seconds=1800')
    expect((init.headers as Record<string, string>)['xi-api-key']).toBe('KEY')
  })
  it('synthesizes with the flash model and fails on HTTP errors', async () => {
    const f = vi.fn(async () => new Response(new Uint8Array([7]), { status: 200 }))
    vi.stubGlobal('fetch', f)
    const buf = await synthesize('KEY', 'voice1', 'Привет! Hello.')
    expect(new Uint8Array(buf)).toEqual(new Uint8Array([7]))
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain('/v1/text-to-speech/voice1/stream?output_format=mp3_44100_64')
    expect(JSON.parse(init.body as string)).toMatchObject({ text: 'Привет! Hello.', model_id: 'eleven_flash_v2_5' })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 401 })))
    await expect(synthesize('KEY', 'v', 'hi')).rejects.toThrow()
  })
  it('slow speech uses the slowest ElevenLabs speed', async () => {
    const f = vi.fn(async () => new Response(new Uint8Array([7]), { status: 200 }))
    vi.stubGlobal('fetch', f)
    await synthesize('KEY', 'v', 'Hello', undefined, 'en')
    await synthesize('KEY', 'v', 'Hello', undefined, 'en', true)
    const speed = (i: number) => JSON.parse((f.mock.calls[i] as unknown as [string, RequestInit])[1].body as string).voice_settings.speed
    expect(speed(0)).toBe(0.9)
    expect(speed(1)).toBe(0.7)
  })
})

describe('language enforcement', () => {
  it('passes the segment language to ElevenLabs and ignores unknown values', async () => {
    const calls: unknown[] = []
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => {
      calls.push(JSON.parse(init.body as string))
      return new Response(new Uint8Array([1]))
    }))
    await synthesize('KEY', 'v', 'Привет', undefined, 'ru')
    await synthesize('KEY', 'v', 'Hello')
    expect(calls[0]).toMatchObject({ language_code: 'ru' })
    expect(calls[1]).not.toHaveProperty('language_code')
    vi.unstubAllGlobals()

    const synth = vi.fn(async () => new ArrayBuffer(1))
    await handleTts({ body: { text: 'Привет', lang: 'ru' } }, { ...base(), configured: true, synth })
    await handleTts({ body: { text: 'Hi', lang: 'fr' } }, { ...base(), configured: true, synth })
    expect(synth.mock.calls.map((c) => (c as unknown[])[2])).toEqual(['ru', undefined])
  })
})

describe('voice per language', () => {
  it('uses the Russian voice only for Russian parts when it is set', () => {
    expect(pickVoice({}, 'ru')).toBe(DEFAULT_VOICE_ID)
    expect(pickVoice({ ELEVENLABS_VOICE_ID: 'main' }, 'ru')).toBe('main')
    const env = { ELEVENLABS_VOICE_ID: 'main', ELEVENLABS_VOICE_ID_RU: 'rus' }
    expect(pickVoice(env, 'ru')).toBe('rus')
    expect(pickVoice(env, 'en')).toBe('main')
    expect(pickVoice(env)).toBe('main')
  })
})

describe('translate', () => {
  it('validates text and returns the translation', async () => {
    const { handleTranslate } = await import('../../api/_lib/handler')
    const deps = { limit: 2, counter: new Map(), translate: vi.fn(async () => 'Вы пьёте кофе?') }
    expect((await handleTranslate({ body: { text: '' } }, deps)).status).toBe(400)
    const ok = await handleTranslate({ body: { text: ' Do you drink coffee? ' } }, deps)
    expect(ok).toEqual({ status: 200, json: { text: 'Вы пьёте кофе?' } })
    expect(deps.translate).toHaveBeenCalledWith('Do you drink coffee?')
    await handleTranslate({ body: { text: 'a' } }, deps)
    expect((await handleTranslate({ body: { text: 'b' } }, deps)).status).toBe(429)
    const broken = { ...deps, counter: new Map(), translate: vi.fn(async () => { throw new Error('x') }) }
    expect((await handleTranslate({ body: { text: 'Hi' } }, broken)).status).toBe(502)
  })
})
