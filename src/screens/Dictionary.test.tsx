// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, expect, test, vi } from 'vitest'
import { LEVEL_WORDS } from '../data/words'
import { loadWords, saveWords } from '../lib/storage'
import Dictionary from './Dictionary'

const speech = vi.hoisted(() => ({ canListen: vi.fn(() => true), listen: vi.fn(async () => 'Bread') }))
vi.mock('../lib/speech', () => ({ ...speech, speak: vi.fn() }))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const profile = { age: 60, level: 'A1' as const }
function mount(active = true) {
  const el = document.createElement('div')
  document.body.appendChild(el)
  const root = createRoot(el)
  act(() => root.render(<Dictionary profile={profile} active={active} />))
  return { el, rerender: (a: boolean) => act(() => root.render(<Dictionary profile={profile} active={a} />)) }
}
const click = (el: Element) => act(() => (el as HTMLElement).click())
const btn = (el: HTMLElement, text: string) =>
  [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!
function type(input: HTMLInputElement, v: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, v)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

beforeEach(() => {
  localStorage.clear()
  document.body.innerHTML = ''
})

test('seeds level words on first mount only once', () => {
  const { el } = mount()
  expect(loadWords().length).toBe(LEVEL_WORDS.A1.length)
  expect(localStorage.getItem('seeded')).toBe('true')
  // seeded words are staggered: 10 are due per day
  expect(el.textContent).toContain('Повторить (10)')
  const dues = loadWords().map((w) => w.due)
  const now = Date.now()
  expect(dues.filter((d) => d <= now).length).toBe(10)
  expect(dues.filter((d) => d > now + 0.5 * 86400000 && d <= now + 1.5 * 86400000).length).toBe(10)
  document.body.innerHTML = ''
  mount()
  expect(loadWords().length).toBe(LEVEL_WORDS.A1.length)
})

test('search filters by word or translation', () => {
  const { el } = mount()
  type(el.querySelector('input[aria-label=Поиск]')!, 'хлеб')
  const rows = el.querySelectorAll('.word-row')
  expect(rows.length).toBe(1)
  expect(rows[0].textContent).toContain('bread')
})

test('add form validates and dedupes', () => {
  const { el } = mount()
  const before = loadWords().length
  click(el.querySelector('.add-form button[type=submit]')!)
  expect(el.textContent).toContain('Заполните оба поля')
  type(el.querySelector('input[aria-label="По-английски"]')!, 'HOUSE')
  type(el.querySelector('input[aria-label="По-русски"]')!, 'дом')
  click(el.querySelector('.add-form button[type=submit]')!)
  expect(loadWords().length).toBe(before)
  expect(el.textContent).toContain('Такое слово уже есть')
  type(el.querySelector('input[aria-label="По-английски"]')!, 'cat')
  type(el.querySelector('input[aria-label="По-русски"]')!, 'кошка')
  click(el.querySelector('.add-form button[type=submit]')!)
  expect(loadWords().length).toBe(before + 1)
})

test('delete asks for confirmation', () => {
  const { el } = mount()
  const before = loadWords().length
  const spy = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  click(el.querySelector('.del')!)
  expect(loadWords().length).toBe(before)
  click(el.querySelector('.del')!)
  expect(loadWords().length).toBe(before - 1)
  spy.mockRestore()
})

test('review flow updates boxes and shows summary', () => {
  localStorage.setItem('seeded', 'true')
  const now = Date.now()
  saveWords([
    { id: 'a', word: 'apple', translation: 'яблоко', box: 2, due: now - 1000 },
    { id: 'b', word: 'bread', translation: 'хлеб', box: 2, due: now - 1000 },
    { id: 'c', word: 'milk', translation: 'молоко', box: 1, due: now + 86400000 },
  ])
  const { el } = mount()
  expect(el.textContent).toContain('Повторить (2)')
  click(btn(el, 'Повторить'))
  expect(el.textContent).toContain('1 из 2')
  expect(el.textContent).not.toContain('яблоко')
  const first = el.querySelector('.flash-word')!.textContent!.includes('apple') ? 'apple' : 'bread'
  click(btn(el, 'Показать перевод'))
  click(btn(el, 'Помню'))
  expect(el.textContent).toContain('2 из 2')
  click(btn(el, 'Показать перевод'))
  click(btn(el, 'Не помню'))
  expect(el.textContent).toContain('Помню: 1, повторить ещё: 1')
  const ws = loadWords()
  const box = (w: string) => ws.find((x) => x.word === w)!.box
  // remembered word: box+1; forgotten word: back to 1
  if (first === 'apple') {
    expect(box('apple')).toBe(3)
    expect(box('bread')).toBe(1)
  } else {
    expect(box('bread')).toBe(3)
    expect(box('apple')).toBe(1)
  }
  click(btn(el, 'Готово'))
  expect(el.textContent).toContain('Словарь')
})

test('reloads words from storage when becoming active', () => {
  const { el, rerender } = mount(false)
  saveWords([{ id: 'z', word: 'zebra', translation: 'зебра', box: 1, due: Date.now() }])
  rerender(true)
  expect(el.textContent).toContain('zebra')
})

test('nothing due: button disabled with hint', () => {
  localStorage.setItem('seeded', 'true')
  saveWords([{ id: 'c', word: 'milk', translation: 'молоко', box: 2, due: Date.now() + 86400000 }])
  const { el } = mount()
  expect((btn(el, 'Повторить') as HTMLButtonElement).disabled).toBe(true)
  expect(el.textContent).toContain('На сегодня всё повторено')
})

test('level button reports added count', () => {
  const { el } = mount()
  click(btn(el, 'Добавить слова уровня'))
  expect(el.textContent).toContain('Все слова уже в словаре')
  saveWords(loadWords().slice(5))
  click(btn(el, 'Добавить слова уровня'))
  expect(el.textContent).toContain('Добавлено: 5')
})

test('review takes at most 10 cards and «Закончить» returns to the list', () => {
  localStorage.setItem('seeded', 'true')
  const now = Date.now()
  saveWords(Array.from({ length: 25 }, (_, i) => ({ id: 'i' + i, word: 'w' + i, translation: 't' + i, box: 1, due: now - 1000 })))
  const { el } = mount()
  expect(el.textContent).toContain('Повторить (10)')
  click(btn(el, 'Повторить'))
  expect(el.textContent).toContain('1 из 10')
  click(btn(el, 'Показать перевод'))
  click(btn(el, 'Помню'))
  click(btn(el, 'Закончить'))
  expect(el.textContent).toContain('Словарь')
  // progress of the answered card was saved
  expect(loadWords().filter((w) => w.box === 2)).toHaveLength(1)
})

test('storage failure is surfaced, not thrown', () => {
  const { el } = mount()
  const before = loadWords().length
  const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError')
  })
  type(el.querySelector('input[aria-label="По-английски"]')!, 'zebra')
  type(el.querySelector('input[aria-label="По-русски"]')!, 'зебра')
  expect(() => click(el.querySelector('.add-form button[type=submit]')!)).not.toThrow()
  expect(el.querySelector('[role=alert]')?.textContent).toContain('Не удалось сохранить: память устройства заполнена')
  spy.mockRestore()
  expect(loadWords().length).toBe(before)
})

function seedTopicWords() {
  localStorage.setItem('seeded', 'true')
  const now = Date.now()
  saveWords([
    { id: 'a', word: 'tea', translation: 'чай', box: 1, due: now - 1 },
    { id: 'b', word: 'bread', translation: 'хлеб', box: 1, due: now - 1, topic: 'Магазин' },
    { id: 'c', word: 'milk', translation: 'молоко', box: 1, due: now + 86400000, topic: 'Магазин' },
    { id: 'd', word: 'spade', translation: 'лопата', box: 1, due: now - 1, topic: 'Дача и огород' },
  ])
}
const section = (el: HTMLElement, name: string) =>
  [...el.querySelectorAll('.dict-sections button')].find((b) => b.textContent?.startsWith(name)) as HTMLElement
const shownWords = (el: HTMLElement) => [...el.querySelectorAll('.word-en')].map((w) => w.textContent)

test('sections list topics with counts, old words land in Общие', () => {
  seedTopicWords()
  const { el } = mount()
  const names = [...el.querySelectorAll('.dict-sections button')].map((b) => b.textContent)
  // Сначала «Все», затем темы по свежести слов, «Общие» — в конце.
  expect(names).toEqual(['Все 4', 'Дача и огород 1', 'Магазин 2', 'Общие 1'])
  expect(section(el, 'Все').getAttribute('aria-pressed')).toBe('true')
  expect(shownWords(el)).toHaveLength(4)
})

test('choosing a section filters the list and the review count', () => {
  seedTopicWords()
  const { el } = mount()
  expect(el.textContent).toContain('Повторить (3)')
  click(section(el, 'Магазин'))
  expect(section(el, 'Магазин').getAttribute('aria-pressed')).toBe('true')
  expect(shownWords(el)).toEqual(['bread', 'milk'])
  expect(el.textContent).toContain('Повторить (1)')
  click(btn(el, 'Повторить'))
  expect(el.textContent).toContain('Карточка 1 из 1')
  expect(el.textContent).toContain('bread')
  click(btn(el, 'Закончить'))
  click(section(el, 'Общие'))
  expect(shownWords(el)).toEqual(['tea'])
})

test('a word added inside a section gets that topic', () => {
  seedTopicWords()
  const { el } = mount()
  click(section(el, 'Магазин'))
  type(el.querySelector('input[aria-label="По-английски"]')!, 'cashier')
  type(el.querySelector('input[aria-label="По-русски"]')!, 'кассир')
  act(() => (el.querySelector('form.add-form') as HTMLFormElement).requestSubmit())
  expect(loadWords().find((w) => w.word === 'cashier')?.topic).toBe('Магазин')
  expect(shownWords(el)).toContain('cashier')
  click(section(el, 'Все'))
  type(el.querySelector('input[aria-label="По-английски"]')!, 'sun')
  type(el.querySelector('input[aria-label="По-русски"]')!, 'солнце')
  act(() => (el.querySelector('form.add-form') as HTMLFormElement).requestSubmit())
  expect(loadWords().find((w) => w.word === 'sun')?.topic).toBeUndefined()
})

test('«Мои ошибки» shows the wrong phrase, then the right one, and moves it like a card', () => {
  localStorage.setItem('seeded', 'true')
  localStorage.setItem(
    'mistakes',
    JSON.stringify([{ id: 'm1', said: 'I likes coffee', fixed: 'I like coffee.', explanation: 'После I — like.', box: 1, due: 0 }]),
  )
  const { el } = mount()
  click(btn(el, 'Мои ошибки (1)'))
  expect(el.textContent).toContain('I likes coffee')
  expect(el.textContent).toContain('Как сказать правильно?')
  expect(el.textContent).not.toContain('I like coffee.')
  click(btn(el, 'Показать'))
  expect(el.textContent).toContain('I like coffee.')
  expect(el.textContent).toContain('После I — like.')
  click(btn(el, 'Помню'))
  expect(JSON.parse(localStorage.getItem('mistakes')!)[0].box).toBe(2)
  expect(el.textContent).toContain('Готово')
})

test('no «Мои ошибки» button until there are mistakes', () => {
  localStorage.setItem('seeded', 'true')
  const { el } = mount()
  expect(btn(el, 'Мои ошибки')).toBeUndefined()
})

test('a well-known word is asked the other way: Russian shown, the English word said aloud and checked', async () => {
  localStorage.setItem('seeded', 'true')
  saveWords([{ id: 'b', word: 'bread', translation: 'хлеб', box: 3, due: 0 }])
  const { el } = mount()
  click(btn(el, 'Повторить'))
  expect(el.querySelector('.flash-word')!.textContent).toBe('хлеб')
  expect(el.textContent).toContain('Скажите это по-английски')
  expect(el.textContent).not.toContain('bread')
  await act(async () => btn(el, 'Сказать вслух').click())
  expect(el.textContent).toContain('Верно')
  expect(el.textContent).toContain('bread')
  click(btn(el, 'Помню'))
  expect(loadWords()[0].box).toBe(4)
})

test('a wrong spoken answer shows what was heard and the right word', async () => {
  speech.listen.mockResolvedValueOnce('butter')
  localStorage.setItem('seeded', 'true')
  saveWords([{ id: 'b', word: 'bread', translation: 'хлеб', box: 4, due: 0 }])
  const { el } = mount()
  click(btn(el, 'Повторить'))
  await act(async () => btn(el, 'Сказать вслух').click())
  expect(el.textContent).toContain('Услышала: «butter»')
  expect(el.textContent).toContain('bread')
})

test('while listening, a second tap on «Сказать вслух» does nothing and the answer stays hidden', async () => {
  let done: (t: string) => void = () => {}
  speech.listen.mockClear()
  speech.listen.mockImplementationOnce(() => new Promise<string>((r) => { done = r }))
  localStorage.setItem('seeded', 'true')
  saveWords([{ id: 'b', word: 'bread', translation: 'хлеб', box: 4, due: 0 }])
  const { el } = mount()
  click(btn(el, 'Повторить'))
  await act(async () => btn(el, 'Сказать вслух').click())
  expect(btn(el, 'Слушаю…').disabled).toBe(true)
  await act(async () => btn(el, 'Слушаю…').click())
  expect(speech.listen).toHaveBeenCalledTimes(1)
  expect(el.textContent).not.toContain('bread')
  await act(async () => done('bread'))
  expect(el.textContent).toContain('Верно')
})
