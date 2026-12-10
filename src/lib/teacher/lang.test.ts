import { describe, expect, it } from 'vitest'
import { splitByLanguage } from './lang'

describe('splitByLanguage', () => {
  it('keeps single-language sentences whole', () => {
    expect(splitByLanguage('Как сказать по-английски «я люблю кофе»?')).toEqual([
      { text: 'Как сказать по-английски «я люблю кофе»?', lang: 'ru' },
    ])
    expect(splitByLanguage('What do you eat for breakfast?')).toEqual([{ text: 'What do you eat for breakfast?', lang: 'en' }])
  })
  it('splits a mixed teaching sentence into Russian and English parts', () => {
    expect(splitByLanguage('По-английски «я люблю чай» — I like tea. Повторите: I like tea.')).toEqual([
      { text: 'По-английски «я люблю чай»', lang: 'ru' },
      { text: 'I like tea.', lang: 'en' },
      { text: 'Повторите:', lang: 'ru' },
      { text: 'I like tea.', lang: 'en' },
    ])
    expect(splitByLanguage('«Пылесос» is "vacuum cleaner".')).toEqual([
      { text: '«Пылесос»', lang: 'ru' },
      { text: 'is "vacuum cleaner".', lang: 'en' },
    ])
  })
  it('skips text without letters', () => {
    expect(splitByLanguage('...')).toEqual([])
    expect(splitByLanguage('Hmm — ...').map((s) => s.lang)).toEqual(['en'])
  })
})
