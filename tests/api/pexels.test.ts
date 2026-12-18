// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { findPhoto } from '../../api/_lib/pexels'

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })

describe('findPhoto', () => {
  it('asks Pexels for one square photo with the key in the header and returns its small picture', async () => {
    const f = vi.fn(async () => ok({ photos: [{ src: { small: 'https://images.pexels.com/photos/2/p.jpeg?h=130' } }] }))
    expect(await findPhoto('KEY', 'loaf of bread', f)).toBe('https://images.pexels.com/photos/2/p.jpeg?h=130')
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.pexels.com/v1/search?query=loaf+of+bread&per_page=1&orientation=square')
    expect((init.headers as Record<string, string>).Authorization).toBe('KEY')
  })
  it('gives nothing for no results, an error or a picture from another site', async () => {
    expect(await findPhoto('KEY', 'x', vi.fn(async () => ok({ photos: [] })))).toBeNull()
    expect(await findPhoto('KEY', 'x', vi.fn(async () => new Response('', { status: 429 })))).toBeNull()
    expect(await findPhoto('KEY', 'x', vi.fn(async () => ok({ photos: [{ src: { small: 'https://evil.example/p.jpeg' } }] })))).toBeNull()
  })
})
