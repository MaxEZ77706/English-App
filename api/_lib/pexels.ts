import { isPexelsPhoto } from '../../src/lib/prompt.js'

// Одно квадратное фото с Pexels к слову урока. Любая неудача — null: слово останется с эмодзи.
export async function findPhoto(apiKey: string, query: string, fetchFn: typeof fetch = fetch): Promise<string | null> {
  try {
    const q = new URLSearchParams({ query, per_page: '1', orientation: 'square' })
    const res = await fetchFn(`https://api.pexels.com/v1/search?${q}`, {
      headers: { Authorization: apiKey },
      signal: AbortSignal.timeout(3000),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { photos?: { src?: { small?: unknown } }[] }
    const src = data.photos?.[0]?.src?.small
    return isPexelsPhoto(src) ? src : null
  } catch {
    return null
  }
}
