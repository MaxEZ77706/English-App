import type { TopicWord } from './prompt'

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const SBASE = 0xac00
// Слог без нижней буквы и он же с окончанием: 가 → 가, 간, 갈, 감, 갑, 갔.
const open = (i: number, v: number) => `[${[0, 4, 8, 16, 17, 20].map((c) => String.fromCharCode(SBASE + (i * 21 + v) * 28 + c)).join('')}]`
// Во что превращается гласная основы перед -아/어요: ㅣ→ㅕ (마셔요), ㅗ→ㅘ (봐요), ㅜ→ㅝ (배워요).
const MERGED: Record<number, number> = { 20: 6, 8: 9, 13: 14 }

// Шаблоны, по которым узнаём слово: «여기/거기» — любой из вариантов, «초대(를) 받다» — с частицей и без, глагол — в разных формах.
function koreanForms(word: string): string[] {
  const variants = word.split('/').flatMap((v) => (v.includes('(') ? [v.replace(/\([^)]*\)/g, ''), v.replace(/[()]/g, '')] : [v]))
  return variants
    .map((v) => v.trim())
    .filter(Boolean)
    .flatMap((v) => {
      const join = (s: string) => s.split(/\s+/).map(escape).join('\\s*')
      if (v.length < 2 || !v.endsWith('다')) return [join(v)]
      const stem = v.slice(0, -1)
      const code = stem.charCodeAt(stem.length - 1) - SBASE
      if (code % 28 !== 0) return [join(stem)]
      const head = join(stem.slice(0, -1))
      const i = Math.floor(code / 588)
      const vowel = Math.floor((code % 588) / 28)
      const forms = [head + open(i, vowel)]
      if (stem.endsWith('하')) forms.push(head + open(i, 1)) // 일하다 → 일해요
      else if (vowel in MERGED) forms.push(head + open(i, MERGED[vowel]))
      return forms
    })
}

// Прозвучало ли слово в тексте: целым словом, без учёта регистра, допускаем окончание -s/-es (receipt → receipts).
export function saysWord(text: string, word: string): boolean {
  const w = word.trim()
  if (!w) return false
  // Корейское слово: к нему прирастают частицы и окончания (커피를, 먹어요), поэтому ищем основу без конца слова.
  if (/[\uAC00-\uD7A3]/.test(w)) return koreanForms(w).some((f) => new RegExp(`(^|[^\\p{L}])${f}`, 'u').test(text))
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
