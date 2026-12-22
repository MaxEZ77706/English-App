import type { TopicWord } from './prompt'

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Прозвучало ли слово в тексте: целым словом, без учёта регистра, допускаем окончание -s/-es (receipt → receipts).
export function saysWord(text: string, word: string): boolean {
  const w = word.trim()
  if (!w) return false
  // Корейское слово: к нему прирастают частицы и окончания (커피를, 먹어요), поэтому ищем основу без конца слова.
  if (/^[\uAC00-\uD7A3\s]+$/.test(w)) {
    const stem = w.length > 1 && w.endsWith('다') ? w.slice(0, -1) : w
    const parts = stem.split(/\s+/).map(escape).join('\\s*')
    return new RegExp(`(^|[^\\p{L}])${parts}`, 'u').test(text)
  }
  const parts = w.split(/\s+/).map(escape).join('\\s+')
  return new RegExp(`(^|[^\\p{L}'])${parts}(?:e?s)?(?=$|[^\\p{L}'])`, 'iu').test(text)
}

// Какие слова урока Анна уже произнесла (ключ — слово в нижнем регистре).
export function heardWords(words: TopicWord[], texts: string[]): Set<string> {
  const heard = new Set<string>()
  for (const w of words) if (texts.some((t) => saysWord(t, w.word))) heard.add(w.word.toLowerCase())
  return heard
}

// Последние прозвучавшие слова, самые свежие первыми (ключи в нижнем регистре).
export function recentWords(words: TopicWord[], texts: string[], n: number): string[] {
  const out: string[] = []
  for (let i = texts.length - 1; i >= 0 && out.length < n; i--)
    for (const w of words) {
      const key = w.word.toLowerCase()
      if (out.length < n && !out.includes(key) && saysWord(texts[i], w.word)) out.push(key)
    }
  return out
}
