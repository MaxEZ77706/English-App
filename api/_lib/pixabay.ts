import { isStockPhoto } from '../../src/lib/prompt.js'

const DAY_MS = 24 * 3600_000

// Поиск фото к слову урока на Pixabay. Любая неудача — null: слово останется с эмодзи.
// Pixabay просит запоминать ответы на сутки, поэтому одинаковые запросы повторно не отправляем.
export function createPhotoFinder(apiKey: string, fetchFn: typeof fetch = fetch, now: () => number = Date.now) {
  const cache = new Map<string, { url: string | null; at: number }>()
  return async (query: string): Promise<string | null> => {
    const q = query.trim().toLowerCase()
    const hit = cache.get(q)
    if (hit && now() - hit.at < DAY_MS) return hit.url
    try {
      const params = new URLSearchParams({ key: apiKey, q, image_type: 'photo', safesearch: 'true', per_page: '3' })
      const res = await fetchFn(`https://pixabay.com/api/?${params}`, { signal: AbortSignal.timeout(3000) })
      if (!res.ok) return null // ошибку не запоминаем: в следующий раз попробуем снова
      const data = (await res.json()) as { hits?: { previewURL?: unknown }[] }
      const src = data.hits?.[0]?.previewURL
      const url = isStockPhoto(src) ? src : null
      cache.set(q, { url, at: now() })
      return url
    } catch {
      return null
    }
  }
}
