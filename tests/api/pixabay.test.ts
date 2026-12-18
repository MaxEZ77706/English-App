// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { createPhotoFinder } from '../../api/_lib/pixabay'

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
const hit = (url: string) => ok({ hits: [{ previewURL: url, tags: 'bread, loaf, cheese' }] })

describe('Pixabay photo finder', () => {
  it('asks Pixabay for a safe photo and returns its small picture', async () => {
    const f = vi.fn(async () => hit('https://cdn.pixabay.com/photo/2020/01/01/bread_150.jpg'))
    const find = createPhotoFinder('KEY', f)
    expect(await find('loaf of bread')).toBe('https://cdn.pixabay.com/photo/2020/01/01/bread_150.jpg')
    const url = new URL((f.mock.calls[0] as unknown as [string])[0])
    expect(url.origin + url.pathname).toBe('https://pixabay.com/api/')
    expect(url.searchParams.get('key')).toBe('KEY')
    expect(url.searchParams.get('q')).toBe('loaf of bread')
    expect(url.searchParams.get('image_type')).toBe('photo')
    expect(url.searchParams.get('safesearch')).toBe('true')
  })
  it('remembers each search for a day, as Pixabay asks', async () => {
    let now = 0
    const f = vi.fn(async () => hit('https://cdn.pixabay.com/photo/a_150.jpg'))
    const find = createPhotoFinder('KEY', f, () => now)
    await find('cheese')
    await find('Cheese ')
    expect(f).toHaveBeenCalledTimes(1)
    now = 24 * 3600_000 + 1
    await find('cheese')
    expect(f).toHaveBeenCalledTimes(2)
  })
  it('gives nothing for no results, an error or a picture from another site', async () => {
    expect(await createPhotoFinder('KEY', vi.fn(async () => ok({ hits: [] })))('x')).toBeNull()
    expect(await createPhotoFinder('KEY', vi.fn(async () => new Response('', { status: 429 })))('x')).toBeNull()
    expect(await createPhotoFinder('KEY', vi.fn(async () => hit('https://evil.example/p.jpg')))('x')).toBeNull()
    expect(await createPhotoFinder('KEY', vi.fn(async () => { throw new Error('offline') }))('x')).toBeNull()
  })
  it('picks the photo whose tags match the search best, not just the first one', async () => {
    const hits = [
      { previewURL: 'https://cdn.pixabay.com/photo/carts_150.jpg', tags: 'shopping carts, supermarket, shop' },
      { previewURL: 'https://cdn.pixabay.com/photo/cashier_150.jpg', tags: 'cashier, checkout, supermarket' },
      { previewURL: 'https://cdn.pixabay.com/photo/other_150.jpg', tags: 'woman, smile' },
    ]
    const f = vi.fn(async () => ok({ hits }))
    expect(await createPhotoFinder('KEY', f)('cashier at supermarket checkout')).toBe('https://cdn.pixabay.com/photo/cashier_150.jpg')
    const url = new URL((f.mock.calls[0] as unknown as [string])[0])
    expect(Number(url.searchParams.get('per_page'))).toBeGreaterThanOrEqual(10)
  })
  it('gives no photo when no picture shows the subject: the word keeps its emoji', async () => {
    const hits = [
      { previewURL: 'https://evil.example/x.jpg', tags: 'bread, loaf' },
      { previewURL: 'https://cdn.pixabay.com/photo/first_150.jpg', tags: 'food' },
      { previewURL: 'https://cdn.pixabay.com/photo/second_150.jpg', tags: 'kitchen' },
    ]
    expect(await createPhotoFinder('KEY', vi.fn(async () => ok({ hits })))('loaf of bread', 'bread')).toBeNull()
    // «Сдача»: дети держатся за руки — совпало только «hand», а монет на фото нет.
    const kids = [{ previewURL: 'https://cdn.pixabay.com/photo/kids_150.jpg', tags: 'children, hand in hand, sunset' }]
    expect(await createPhotoFinder('KEY', vi.fn(async () => ok({ hits: kids })))('coins in hand', 'change')).toBeNull()
    // «Чек»: рыбный рынок совпал по слову shop из запроса, но чека на фото нет.
    const market = [{ previewURL: 'https://cdn.pixabay.com/photo/market_150.jpg', tags: 'fish market, shop, market' }]
    expect(await createPhotoFinder('KEY', vi.fn(async () => ok({ hits: market })))('shop receipt', 'receipt')).toBeNull()
  })
  it('accepts a photo whose tags name the word itself, even if the search phrase differs', async () => {
    const hits = [
      { previewURL: 'https://cdn.pixabay.com/photo/open_150.jpg', tags: 'open, sign, neon' },
      { previewURL: 'https://cdn.pixabay.com/photo/sale_150.jpg', tags: 'discount, percent, tag' },
    ]
    expect(await createPhotoFinder('KEY', vi.fn(async () => ok({ hits })))('sale sign', 'discount')).toBe('https://cdn.pixabay.com/photo/sale_150.jpg')
  })
})
