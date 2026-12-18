import { isStockPhoto } from '../../src/lib/prompt.js'

const DAY_MS = 24 * 3600_000
const STOP = new Set(['a', 'an', 'the', 'of', 'at', 'in', 'on', 'with', 'and', 'for', 'to', 'by'])

type Hit = { previewURL?: unknown; tags?: unknown }

// Сколько слов запроса есть в тегах фото (carts подходит к cart и наоборот).
function score(query: string[], tags: unknown): number {
  if (typeof tags !== 'string') return 0
  const words = tags.toLowerCase().split(/[^a-z]+/).filter(Boolean)
  return query.filter((q) => words.some((t) => t.startsWith(q) || q.startsWith(t))).length
}

// Из первых фото выдачи берём то, чьи теги лучше всего совпадают с запросом; при равенстве — более раннее.
function pick(hits: Hit[], q: string): string | null {
  const query = q.split(/[^a-z]+/).filter((w) => w.length > 2 && !STOP.has(w))
  let best: string | null = null
  let bestScore = -1
  for (const h of hits) {
    if (!isStockPhoto(h.previewURL)) continue
    const s = score(query, h.tags)
    if (s > bestScore) {
      best = h.previewURL
      bestScore = s
    }
  }
  return best
}

// Поиск фото к слову урока на Pixabay. Любая неудача — null: слово останется с эмодзи.
// Pixabay просит запоминать ответы на сутки, поэтому одинаковые запросы повторно не отправляем.
export function createPhotoFinder(apiKey: string, fetchFn: typeof fetch = fetch, now: () => number = Date.now) {
  const cache = new Map<string, { url: string | null; at: number }>()
  return async (query: string): Promise<string | null> => {
    const q = query.trim().toLowerCase()
    const hit = cache.get(q)
    if (hit && now() - hit.at < DAY_MS) return hit.url
    try {
      const params = new URLSearchParams({ key: apiKey, q, image_type: 'photo', safesearch: 'true', per_page: '10' })
      const res = await fetchFn(`https://pixabay.com/api/?${params}`, { signal: AbortSignal.timeout(3000) })
      if (!res.ok) return null // ошибку не запоминаем: в следующий раз попробуем снова
      const data = (await res.json()) as { hits?: Hit[] }
      const url = Array.isArray(data.hits) ? pick(data.hits, q) : null
      cache.set(q, { url, at: now() })
      return url
    } catch {
      return null
    }
  }
}
