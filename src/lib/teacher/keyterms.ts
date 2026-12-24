// Подсказка распознаванию: какие слова ученица, скорее всего, сейчас скажет.
// Одно короткое слово без контекста (shop) легко спутать с похожим (chop, shock), а учитель его только что назвал.

// Ограничения сервиса: 100 слов и 1000 знаков; берём с запасом.
const MAX_TERMS = 50
const MAX_CHARS = 900
const MAX_LENGTH = 50
const MAX_WORDS = 8

// Слова самой просьбы: ученица их не повторяет.
const REQUEST = /^((now )?say( it)?|repeat|please|listen|great|good|well done|try|try again|now)$/i

function clean(s: string): string {
  return s
    .replace(/[^a-z\uAC00-\uD7A3'’\-\s]/gi, ' ')
    .replace(/’/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

const count = (s: string) => s.split(' ').length

// Сначала то, что учитель назвал в последней реплике, потом слова урока и разминки.
export function expectedTerms(said: string, words: string[], lang: 'en' | 'ko' = 'en'): string[] {
  const run = lang === 'ko' ? /([\uAC00-\uD7A3][\uAC00-\uD7A3\s]*)(\??)/g : /([a-z][a-z'’\-\s]*)(\??)/gi
  const phrases: string[] = []
  for (const [, text, question] of said.matchAll(run)) {
    const t = clean(text)
    // Вопрос учителя ученица не повторяет, но «Shop?» — это просьба сказать слово.
    if (count(t) > MAX_WORDS || (question && count(t) > 2) || REQUEST.test(t)) continue
    phrases.push(t)
  }
  const out: string[] = []
  const seen = new Set<string>()
  let chars = 0
  for (const t of [...phrases, ...words.map(clean)]) {
    const key = t.toLowerCase()
    if (!t || t.length > MAX_LENGTH || /^[a-z]$/i.test(t) || seen.has(key)) continue
    if (out.length >= MAX_TERMS || chars + t.length > MAX_CHARS) break
    seen.add(key)
    out.push(t)
    chars += t.length
  }
  return out
}
