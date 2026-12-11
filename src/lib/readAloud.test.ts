import { describe, expect, it, vi } from 'vitest'
import { createReader } from './readAloud'

const tick = () => new Promise((r) => setTimeout(r, 0))

function fakeCtx() {
  const started: string[] = []
  const ctx = {
    state: 'running',
    destination: {},
    decodeAudioData: async (b: ArrayBuffer) => ({ duration: 0.1, id: new TextDecoder().decode(b) }),
    createBufferSource: () => {
      const s = {
        buffer: null as unknown as { id: string },
        onended: null as null | (() => void),
        connect() {},
        start() {
          started.push(s.buffer.id)
          setTimeout(() => s.onended?.(), 0)
        },
        stop() {},
      }
      return s
    },
  }
  return { ctx: ctx as unknown as AudioContext, started }
}

describe('readAloud', () => {
  it('speaks with the ElevenLabs voice and downloads each word only once', async () => {
    const { ctx, started } = fakeCtx()
    const fetchTts = vi.fn(async (_c: string, t: string, _s?: AbortSignal, _l?: string) => new TextEncoder().encode(t).buffer as ArrayBuffer)
    const fallback = vi.fn()
    const read = createReader({ createContext: () => ctx, fetchTts, fallback })
    read('code', 'apple')
    await tick(); await tick()
    read('code', 'apple')
    await tick(); await tick()
    expect(started).toEqual(['apple', 'apple'])
    expect(fetchTts).toHaveBeenCalledTimes(1)
    expect(fetchTts.mock.calls[0][3]).toBe('en')
    expect(fallback).not.toHaveBeenCalled()
  })

  it('falls back to the browser voice when the voice service fails', async () => {
    const { ctx } = fakeCtx()
    const fallback = vi.fn()
    const read = createReader({ createContext: () => ctx, fetchTts: vi.fn(async () => { throw new Error('limit') }), fallback })
    read('code', 'Hello. Привет.')
    await tick(); await tick()
    expect(fallback).toHaveBeenCalledTimes(1)
    expect(fallback).toHaveBeenCalledWith('Hello. Привет.')
  })
})
