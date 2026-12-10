import { describe, it, expect, vi, afterEach } from 'vitest'
import { checkPhrase, splitSentences, talk } from './voice'

const profile = { age: 60, level: 'A2' as const }

describe('splitSentences', () => {
  it('keeps an unfinished tail', () => {
    expect(splitSentences('Oh nice! What did you')).toEqual({ done: ['Oh nice!'], rest: 'What did you' })
  })
  it('does not cut the last sentence until something follows it', () => {
    expect(splitSentences('Oh nice!')).toEqual({ done: [], rest: 'Oh nice!' })
    expect(splitSentences('Oh nice! ')).toEqual({ done: ['Oh nice!'], rest: '' })
  })
  it('splits several sentences and ignores decimals', () => {
    expect(splitSentences('It costs 2.5 dollars. Really? Yes')).toEqual({
      done: ['It costs 2.5 dollars.', 'Really?'],
      rest: 'Yes',
    })
  })
})

afterEach(() => vi.unstubAllGlobals())

function streamResponse(parts: string[]) {
  const enc = new TextEncoder()
  return new Response(
    new ReadableStream({
      start(c) {
        for (const p of parts) c.enqueue(enc.encode(p))
        c.close()
      },
    }),
    { status: 200 },
  )
}

describe('talk', () => {
  it('streams chunks and sends plain-text history', async () => {
    const fetchMock = vi.fn(async () => streamResponse(['Oh ', 'nice!']))
    vi.stubGlobal('fetch', fetchMock)
    const chunks: string[] = []
    const all = await talk('c0de', profile, [{ role: 'user', text: 'hi' }], (c) => chunks.push(c))
    expect(all).toBe('Oh nice!')
    expect(chunks.join('')).toBe('Oh nice!')
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/talk')
    expect(JSON.parse(init.body as string)).toEqual({ profile, messages: [{ role: 'user', content: 'hi' }] })
  })

  it('maps HTTP errors', async () => {
    for (const [status, err] of [[401, 'bad_code'], [429, 'limit'], [502, 'server']] as const) {
      vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status })))
      await expect(talk('c', profile, [{ role: 'user', text: 'hi' }], () => {})).rejects.toThrow(err)
    }
  })

  it('reports network failures', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline') }))
    await expect(talk('c', profile, [{ role: 'user', text: 'hi' }], () => {})).rejects.toThrow('network')
  })
})

describe('checkPhrase', () => {
  it('returns the correction', async () => {
    const raw = JSON.stringify({ correction: { fixed: 'I went.', explanation: 'Прошедшее время.' } })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ raw }), { status: 200 })))
    expect(await checkPhrase('c', profile, 'I go')).toEqual({ fixed: 'I went.', explanation: 'Прошедшее время.' })
  })
  it('returns null when there is nothing to fix or the answer is unreadable', async () => {
    for (const raw of ['{"correction":null}', 'oops']) {
      vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ raw }), { status: 200 })))
      expect(await checkPhrase('c', profile, 'I went')).toBeNull()
    }
  })
})
