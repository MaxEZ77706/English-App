// Korean helpers: show how to read Hangul in Russian letters.
//
// toCyrillic follows the Kontsevich system (система Концевича) applied to
// pronunciation: the main sound changes between syllables of one word are
// worked out first (liaison, nasalisation, ㅎ aspiration / dropping,
// liquidisation, palatalisation), then each sound is written in Cyrillic.

const SBASE = 0xac00

const INITIALS = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ']
const VOWELS = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ']
const FINALS = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ']

/** One syllable as sounds: onset ('' = silent ㅇ), vowel, coda ('' = none). */
interface Syl {
  on: string
  v: string
  co: string
}

/** Double finals: [stays, moves to a following vowel]. */
const CLUSTERS: Record<string, [string, string]> = {
  ㄳ: ['ㄱ', 'ㅅ'],
  ㄵ: ['ㄴ', 'ㅈ'],
  ㄶ: ['ㄴ', 'ㅎ'],
  ㄺ: ['ㄹ', 'ㄱ'],
  ㄻ: ['ㄹ', 'ㅁ'],
  ㄼ: ['ㄹ', 'ㅂ'],
  ㄽ: ['ㄹ', 'ㅅ'],
  ㄾ: ['ㄹ', 'ㅌ'],
  ㄿ: ['ㄹ', 'ㅍ'],
  ㅀ: ['ㄹ', 'ㅎ'],
  ㅄ: ['ㅂ', 'ㅅ'],
}

/** A final as it sounds before a consonant or at the end of a word. */
const NEUTRAL: Record<string, string> = {
  ㄱ: 'ㄱ', ㄲ: 'ㄱ', ㅋ: 'ㄱ', ㄳ: 'ㄱ', ㄺ: 'ㄱ',
  ㄴ: 'ㄴ', ㄵ: 'ㄴ', ㄶ: 'ㄴ',
  ㄷ: 'ㄷ', ㅅ: 'ㄷ', ㅆ: 'ㄷ', ㅈ: 'ㄷ', ㅊ: 'ㄷ', ㅌ: 'ㄷ', ㅎ: 'ㄷ',
  ㄹ: 'ㄹ', ㄼ: 'ㄹ', ㄽ: 'ㄹ', ㄾ: 'ㄹ', ㅀ: 'ㄹ',
  ㅁ: 'ㅁ', ㄻ: 'ㅁ',
  ㅂ: 'ㅂ', ㅍ: 'ㅂ', ㅄ: 'ㅂ', ㄿ: 'ㅂ',
  ㅇ: 'ㅇ',
}

const ASPIRATE: Record<string, string> = { ㄱ: 'ㅋ', ㄷ: 'ㅌ', ㅂ: 'ㅍ', ㅈ: 'ㅊ' }
const SONORANT_CODA = new Set(['ㄴ', 'ㄹ', 'ㅁ', 'ㅇ'])

export function hasHangul(text: string): boolean {
  return /[\uAC00-\uD7A3]/.test(text)
}

function decompose(ch: string): Syl {
  const n = ch.charCodeAt(0) - SBASE
  const on = INITIALS[Math.floor(n / 588)]
  return { on: on === 'ㅇ' ? '' : on, v: VOWELS[Math.floor((n % 588) / 28)], co: FINALS[n % 28] }
}

/** Sound changes at the joint between syllable a (its coda) and b (its onset). */
function join(a: Syl, b: Syl): void {
  const c = a.co
  if (!c) return
  const o = b.on

  // Vowel follows: the final moves over (liaison).
  if (o === '') {
    if (c === 'ㅇ') return
    if (c === 'ㅎ') { a.co = ''; return } // 좋아 → 조아
    let stay = ''
    let move = c
    if (CLUSTERS[c]) [stay, move] = CLUSTERS[c]
    if (move === 'ㅎ') move = '' // 않아 → 아나, 싫어 → 시러
    if (move === '' && stay) { move = stay; stay = '' }
    // 같이 → 가치, 굳이 → 구지
    if (b.v === 'ㅣ' && move === 'ㄷ') move = 'ㅈ'
    if (b.v === 'ㅣ' && move === 'ㅌ') move = 'ㅊ'
    a.co = stay
    b.on = move
    return
  }

  // ㅎ final (also in ㄶ, ㅀ) before a consonant.
  const hFinal = c === 'ㅎ' || c === 'ㄶ' || c === 'ㅀ'
  if (hFinal) {
    const rest = c === 'ㅎ' ? '' : CLUSTERS[c][0]
    if (ASPIRATE[o]) { a.co = rest; b.on = ASPIRATE[o]; return } // 좋다 → 조타
    if (o === 'ㅅ') { a.co = rest; b.on = 'ㅆ'; return } // 좋습니다 → 조씀니다
    if (o === 'ㄴ') {
      if (rest === 'ㄹ') { a.co = 'ㄹ'; b.on = 'ㄹ'; return } // 싫네 → 실레
      a.co = 'ㄴ'
      return // 좋네 → 존네, 않네 → 안네
    }
  }

  // ㅎ onset after an obstruent: aspiration (축하 → 추카).
  if (o === 'ㅎ') {
    let stay = ''
    let last = c
    if (CLUSTERS[c]) [stay, last] = CLUSTERS[c]
    const n = NEUTRAL[last]
    const asp = last === 'ㅈ' ? 'ㅊ' : ASPIRATE[n]
    if (asp) { a.co = stay; b.on = asp; return }
    a.co = NEUTRAL[c] ?? c
    return
  }

  let f = NEUTRAL[c] ?? c

  // ㄹ onset: after ㄴ/ㄹ → ㄹㄹ, otherwise ㄹ → ㄴ.
  if (o === 'ㄹ') {
    if (f === 'ㄴ' || f === 'ㄹ') { a.co = 'ㄹ'; return } // 신라 → 실라
    b.on = 'ㄴ' // 종로 → 종노, 국립 → 궁닙
  }
  // ㄹ final + ㄴ → ㄹㄹ (설날 → 설랄)
  if (f === 'ㄹ' && b.on === 'ㄴ') { a.co = 'ㄹ'; b.on = 'ㄹ'; return }

  // Nasalisation before ㄴ/ㅁ.
  if (b.on === 'ㄴ' || b.on === 'ㅁ') {
    if (f === 'ㄱ') f = 'ㅇ'
    else if (f === 'ㄷ') f = 'ㄴ'
    else if (f === 'ㅂ') f = 'ㅁ'
  }
  a.co = f
}

const ONSET: Record<string, string> = {
  ㄲ: 'кк', ㄴ: 'н', ㄸ: 'тт', ㅁ: 'м', ㅃ: 'пп', ㅅ: 'с', ㅆ: 'сс',
  ㅉ: 'чч', ㅊ: 'чх', ㅋ: 'кх', ㅌ: 'тх', ㅍ: 'пх', ㅎ: 'х',
}
const PLAIN: Record<string, [string, string]> = {
  // [voiceless, voiced]
  ㄱ: ['к', 'г'], ㄷ: ['т', 'д'], ㅂ: ['п', 'б'], ㅈ: ['ч', 'дж'],
}
const CODA: Record<string, string> = { ㄱ: 'к', ㄴ: 'н', ㄷ: 'т', ㄹ: 'ль', ㅁ: 'м', ㅂ: 'п', ㅇ: 'н' }

function vowel(v: string, afterConsonant: boolean): string {
  switch (v) {
    case 'ㅏ': return 'а'
    case 'ㅐ': return 'э'
    case 'ㅑ': return 'я'
    case 'ㅒ': return 'йе'
    case 'ㅓ': return 'о'
    case 'ㅔ': return afterConsonant ? 'е' : 'э'
    case 'ㅕ': return 'ё'
    case 'ㅖ': return 'е'
    case 'ㅗ': return 'о'
    case 'ㅘ': return 'ва'
    case 'ㅙ': return 'вэ'
    case 'ㅚ': return 'ве'
    case 'ㅛ': return 'ё'
    case 'ㅜ': return 'у'
    case 'ㅝ': return 'во'
    case 'ㅞ': return 'ве'
    case 'ㅟ': return 'ви'
    case 'ㅠ': return 'ю'
    case 'ㅡ': return 'ы'
    case 'ㅢ': return afterConsonant ? 'и' : 'ый'
    default: return 'и'
  }
}

function word(chars: string): string {
  const syls = [...chars].map(decompose)
  for (let i = 0; i + 1 < syls.length; i++) join(syls[i], syls[i + 1])

  let out = ''
  for (let i = 0; i < syls.length; i++) {
    const s = syls[i]
    const prev = i > 0 ? syls[i - 1] : null
    const next = i + 1 < syls.length ? syls[i + 1] : null

    // Onset
    if (s.on === 'ㄹ') {
      out += prev?.co === 'ㄹ' ? 'л' : 'р'
    } else if (PLAIN[s.on]) {
      const voiced = prev !== null && (prev.co === '' || SONORANT_CODA.has(prev.co))
      out += PLAIN[s.on][voiced ? 1 : 0]
    } else if (s.on) {
      out += ONSET[s.on]
    }

    out += vowel(s.v, s.on !== '')

    // Coda (after join() only simple finals remain, except at the word end)
    if (s.co) {
      const f = NEUTRAL[s.co] ?? s.co
      if (f === 'ㄹ' && next?.on === 'ㄹ') out += 'л'
      else if (f === 'ㄷ' && (next?.on === 'ㅅ' || next?.on === 'ㅆ')) out += 'с' // 했습니다 → хэссымнида
      else if (f === 'ㅇ' && next && next.on === '' && !vowel(next.v, false).startsWith('в')) out += 'нъ' // 영어 → ёнъо, but 병원 → пёнвон
      else out += CODA[f]
    }
  }
  return out
}

// Слова, которые читаются не по общим правилам: записываем их так, как они звучат.
const EXCEPTIONS: [string, string][] = [['십육', '심뉵'], ['맛없', '마덦'], ['서울역', '서울력'], ['하철역', '하철력']]

/** Hangul → Russian letters (Kontsevich, by pronunciation). Other characters pass through. */
export function toCyrillic(text: string): string {
  return text.replace(/[\uAC00-\uD7A3]+/g, (run) => word(EXCEPTIONS.reduce((r, [from, to]) => r.replaceAll(from, to), run)))
}

/** Reading line for under a Korean phrase: '' if there is no Hangul. */
export function readingOf(text: string): string {
  if (!hasHangul(text)) return ''
  return text
    .split(/\s+/)
    .filter(hasHangul)
    .map(toCyrillic)
    .join(' ')
}
