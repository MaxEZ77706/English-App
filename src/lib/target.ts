// Какой язык учим: английский или корейский. У каждого языка свой прогресс (слова, уроки, чат, история),
// поэтому ключи памяти корейского помечены «:ko». Переключение — перезагрузка: всё перечитывается заново.
export type Target = 'en' | 'ko'

export type TargetInfo = {
  id: Target
  name: string // для ИИ: English / Korean
  ru: string // «английский»
  ruGen: string // «английского»
  ruIn: string // «по-английски»
  teacher: string // для ИИ: Anna / Sora
  teacherRu: { nom: string; gen: string; ins: string } // Анна, Анны, с Анной
  speech: string // распознавание и голос браузера
  hello: string // приветствие для кнопки выбора
}

export const TARGETS: Record<Target, TargetInfo> = {
  en: {
    id: 'en', name: 'English', ru: 'английский', ruGen: 'английского', ruIn: 'по-английски',
    teacher: 'Anna', teacherRu: { nom: 'Анна', gen: 'Анны', ins: 'Анной' }, speech: 'en-US', hello: 'Hello',
  },
  ko: {
    id: 'ko', name: 'Korean', ru: 'корейский', ruGen: 'корейского', ruIn: 'по-корейски',
    teacher: 'Sora', teacherRu: { nom: 'Сора', gen: 'Соры', ins: 'Сорой' }, speech: 'ko-KR', hello: '안녕하세요',
  },
}

const KEY = 'target'
// Ключи, общие для обоих языков.
const SHARED = new Set([KEY, 'textSize', 'activity'])

export function currentTarget(): Target {
  try {
    return localStorage.getItem(KEY) === '"ko"' ? 'ko' : 'en' // хранится как JSON, как и всё остальное
  } catch {
    return 'en'
  }
}

export function setTarget(t: Target): void {
  try {
    if (t === 'en') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, JSON.stringify(t))
  } catch {
    /* не критично */
  }
}

export const target = (): TargetInfo => TARGETS[currentTarget()]

// Ключ памяти для текущего языка: у английского прежние ключи, у корейского — с «:ko».
export function keyFor(k: string, t: Target = currentTarget()): string {
  return t === 'en' || SHARED.has(k) ? k : `${k}:${t}`
}
