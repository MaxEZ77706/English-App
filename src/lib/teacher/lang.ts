// Делит фразу учителя на русские и иностранные (английские или корейские) куски, чтобы каждый озвучивался без акцента.
export type Lang = 'ru' | 'en' | 'ko'
export type Segment = { text: string; lang: Lang }

const langOf = (word: string): Lang | null => {
  const ru = (word.match(/\p{Script=Cyrillic}/gu) ?? []).length
  const en = (word.match(/[A-Za-z]/g) ?? []).length
  const ko = (word.match(/[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7A3]/g) ?? []).length
  if (!ru && !en && !ko) return null
  if (ru >= en && ru >= ko) return 'ru'
  return ko > en ? 'ko' : 'en'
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

// Для экрана: та же фраза целиком (ни один символ не теряется), иностранные куски (английский или корейский) помечены en.
export function markEnglish(text: string): { text: string; en: boolean }[] {
  const toks = text.split(/(\s+)/).filter(Boolean)
  const kind = toks.map((t) => (/[А-Яа-яЁё]/.test(t) ? 'ru' : /[A-Za-z\uAC00-\uD7A3]/.test(t) ? 'en' : 'n'))
  const out: { text: string; en: boolean }[] = []
  const push = (s: string, en: boolean) => {
    const last = out[out.length - 1]
    if (last && last.en === en) last.text += s
    else out.push({ text: s, en })
  }
  let i = 0
  while (i < toks.length) {
    if (kind[i] !== 'en') {
      push(toks[i], false)
      i++
      continue
    }
    let j = i
    for (let k = i + 1; k < toks.length && kind[k] !== 'ru'; k++) if (kind[k] === 'en') j = k
    push(toks.slice(i, j + 1).join(''), true)
    i = j + 1
  }
  return out
}
