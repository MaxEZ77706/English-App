// Делит фразу учителя на русские и английские куски, чтобы каждый озвучивался без акцента.
export type Lang = 'ru' | 'en'
export type Segment = { text: string; lang: Lang }

const langOf = (word: string): Lang | null => {
  const ru = (word.match(/\p{Script=Cyrillic}/gu) ?? []).length
  const en = (word.match(/[A-Za-z]/g) ?? []).length
  if (!ru && !en) return null
  return ru >= en ? 'ru' : 'en'
}

export function splitByLanguage(text: string): Segment[] {
  const out: Segment[] = []
  let cur: { words: string[]; lang: Lang | null } = { words: [], lang: null }
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const l = langOf(word)
    if (l && cur.lang && l !== cur.lang) {
      out.push({ text: cur.words.join(' '), lang: cur.lang })
      cur = { words: [], lang: l }
    }
    if (l && !cur.lang) cur.lang = l
    cur.words.push(word)
  }
  if (cur.words.length) out.push({ text: cur.words.join(' '), lang: cur.lang ?? 'en' })
  // Убираем висящие тире и кавычки по краям, куски без букв не озвучиваем.
  return out
    .map((s) => ({ ...s, text: s.text.replace(/^[\s—–-]+|[\s—–-]+$/g, '').trim() }))
    .filter((s) => /\p{L}/u.test(s.text))
}
