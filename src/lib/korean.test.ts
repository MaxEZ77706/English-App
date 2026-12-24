import { describe, expect, it } from 'vitest'
import { hasHangul, readingOf, toCyrillic } from './korean'

describe('hasHangul', () => {
  it('finds Hangul syllables', () => {
    expect(hasHangul('안녕')).toBe(true)
    expect(hasHangul('Say 네 please')).toBe(true)
  })
  it('is false for other text', () => {
    expect(hasHangul('hello')).toBe(false)
    expect(hasHangul('привет 123')).toBe(false)
    expect(hasHangul('ㅎㅎ')).toBe(false) // bare jamo are not syllables
    expect(hasHangul('')).toBe(false)
  })
})

describe('toCyrillic: common learner words (Kontsevich)', () => {
  const cases: [string, string][] = [
    ['안녕하세요', 'аннёнхасеё'],
    ['감사합니다', 'камсахамнида'],
    ['네', 'не'],
    ['아니요', 'аниё'],
    ['물', 'муль'],
    ['한국어', 'хангуго'],
    ['서울', 'соуль'],
    ['김치', 'кимчхи'],
    ['커피', 'кхопхи'],
    ['학교', 'хаккё'],
    ['좋아요', 'чоаё'],
    ['먹어요', 'могоё'],
    ['사랑해요', 'саранхэё'],
    ['얼마예요', 'ольмаеё'],
    ['주세요', 'чусеё'],
    ['괜찮아요', 'квэнчханаё'],
    ['한국말', 'хангунмаль'],
    ['이름이 뭐예요', 'ирыми мвоеё'],
    ['부산', 'пусан'],
    ['한국', 'хангук'],
    ['어머니', 'омони'],
    ['아버지', 'абоджи'],
    ['할머니', 'хальмони'],
    ['친구', 'чхингу'],
    ['사과', 'сагва'],
    ['우유', 'ую'],
    ['밥', 'пап'],
    ['고맙습니다', 'комапсымнида'],
    ['미안합니다', 'мианхамнида'],
    ['죄송합니다', 'чвесонхамнида'],
    ['안녕히 가세요', 'аннёнхи касеё'],
    ['잘 자요', 'чаль чаё'],
    ['맛있어요', 'масиссоё'],
    ['있어요', 'иссоё'],
    ['없어요', 'опсоё'],
    ['읽어요', 'ильгоё'],
    ['앉으세요', 'анджысеё'],
    ['병원', 'пёнвон'],
    ['전화', 'чонхва'],
    ['의사', 'ыйса'],
    ['회사', 'хвеса'],
    ['가게', 'каге'],
    ['노래', 'норэ'],
    ['시계', 'сиге'],
    ['예', 'е'],
    ['애기', 'эги'],
    ['에어컨', 'эокхон'],
    ['빵', 'ппан'],
    ['떡', 'тток'],
    ['짜요', 'ччаё'],
    ['싸요', 'ссаё'],
    ['꽃', 'ккот'],
    ['닭', 'так'],
    ['값', 'кап'],
    ['여덟', 'ёдоль'],
    ['일곱', 'ильгоп'],
  ]
  for (const [ko, ru] of cases) {
    it(`${ko} → ${ru}`, () => expect(toCyrillic(ko)).toBe(ru))
  }
})

describe('toCyrillic: sound-change rules', () => {
  it('liaison moves a final onto a following vowel', () => {
    expect(toCyrillic('음악')).toBe('ымак')
    expect(toCyrillic('한국어')).toBe('хангуго')
    expect(toCyrillic('옷이')).toBe('оси')
  })
  it('nasalisation before ㄴ/ㅁ', () => {
    expect(toCyrillic('한국말')).toBe('хангунмаль')
    expect(toCyrillic('있는')).toBe('иннын')
    expect(toCyrillic('입니다')).toBe('имнида')
    expect(toCyrillic('작년')).toBe('чаннён')
  })
  it('ㅎ aspirates neighbours and drops before a vowel', () => {
    expect(toCyrillic('축하')).toBe('чхукха')
    expect(toCyrillic('좋다')).toBe('чотха')
    expect(toCyrillic('많이')).toBe('мани')
    expect(toCyrillic('좋습니다')).toBe('чоссымнида')
    expect(toCyrillic('입학')).toBe('ипхак')
    expect(toCyrillic('깨끗해요')).toBe('ккэккытхэё')
  })
  it('liquidisation ㄴ+ㄹ / ㄹ+ㄴ → лл', () => {
    expect(toCyrillic('설날')).toBe('соллаль')
    expect(toCyrillic('신라')).toBe('силла')
    expect(toCyrillic('연락')).toBe('ёллак')
  })
  it('ㄹ after ㅁ/ㅇ reads as н', () => {
    expect(toCyrillic('종로')).toBe('чонно')
    expect(toCyrillic('음료수')).toBe('ымнёсу')
  })
  it('palatalisation of ㄷ/ㅌ before 이', () => {
    expect(toCyrillic('같이')).toBe('качхи')
    expect(toCyrillic('굳이')).toBe('куджи')
  })
  it('voicing: к/т/п/ч at word start or after a voiceless final, г/д/б/дж after vowels and sonorants', () => {
    expect(toCyrillic('공부')).toBe('конбу')
    expect(toCyrillic('식당')).toBe('сиктан')
    expect(toCyrillic('바다')).toBe('пада')
    expect(toCyrillic('한잔')).toBe('ханджан')
  })
  it('ㅅ final before ㅅ reads сс', () => {
    expect(toCyrillic('했습니다')).toBe('хэссымнида')
  })
  it('ㅇ final before a vowel is нъ', () => {
    expect(toCyrillic('영어')).toBe('ёнъо')
  })
  it('ㄹ is р between vowels and at the start, ль at the end and before consonants', () => {
    expect(toCyrillic('라면')).toBe('рамён')
    expect(toCyrillic('노래')).toBe('норэ')
    expect(toCyrillic('달')).toBe('таль')
    expect(toCyrillic('일본')).toBe('ильбон')
  })
})

describe('toCyrillic: non-Hangul text', () => {
  it('passes other characters through and resets at spaces and punctuation', () => {
    expect(toCyrillic('안녕하세요!')).toBe('аннёнхасеё!')
    expect(toCyrillic('네, 감사합니다.')).toBe('не, камсахамнида.')
    expect(toCyrillic('hello 123')).toBe('hello 123')
    expect(toCyrillic('слово 물')).toBe('слово муль')
    expect(toCyrillic('한국 어')).toBe('хангук о')
  })
})

describe('readingOf', () => {
  it('is empty without Hangul', () => {
    expect(readingOf('Hello')).toBe('')
    expect(readingOf('')).toBe('')
  })
  it('keeps only Korean words and collapses spaces', () => {
    expect(readingOf('  이름이   뭐예요? ')).toBe('ирыми мвоеё?')
    expect(readingOf('Say 안녕하세요 to her')).toBe('аннёнхасеё')
    expect(readingOf('커피 (coffee) 주세요')).toBe('кхопхи чусеё')
  })
})

it('reads words with irregular pronunciation the way they sound', () => {
  expect(toCyrillic('십육')).toBe('симнюк')
  expect(toCyrillic('맛없어요')).toBe('мадопсоё')
  expect(toCyrillic('서울역')).toBe('соуллёк')
})
