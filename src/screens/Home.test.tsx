// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, expect, test, vi } from 'vitest'
import { loadTopics } from '../lib/storage'
import Home from './Home'

const readAloud = vi.hoisted(() => vi.fn())
vi.mock('../lib/readAloud', () => ({ readAloud }))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function mount() {
  const el = document.createElement('div')
  document.body.appendChild(el)
  const onTalk = vi.fn()
  act(() => createRoot(el).render(<Home active onTalk={onTalk} />))
  return { el, onTalk }
}

const btn = (el: HTMLElement, text: string) =>
  [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === text || b.getAttribute('aria-label') === text)!

function type(input: HTMLInputElement, value: string) {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  act(() => {
    set.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

beforeEach(() => {
  localStorage.clear()
  document.body.innerHTML = ''
})

test('adds an own topic, starts a lesson on it and deletes it after confirming', () => {
  const { el, onTalk } = mount()
  act(() => btn(el, 'Своя тема').click())
  type(el.querySelector<HTMLInputElement>('#new-topic')!, 'Дача и огород')
  act(() => btn(el, 'Добавить').click())

  expect(el.querySelector('#new-topic')).toBeNull()
  expect(loadTopics().map((t) => t.ru)).toEqual(['Дача и огород'])
  act(() => btn(el, 'Дача и огород').click())
  expect(onTalk).toHaveBeenCalledWith(expect.objectContaining({ ru: 'Дача и огород' }))

  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  act(() => btn(el, 'Удалить тему «Дача и огород»').click())
  expect(loadTopics()).toHaveLength(1)
  act(() => btn(el, 'Удалить тему «Дача и огород»').click())
  expect(loadTopics()).toHaveLength(0)
  expect(btn(el, 'Дача и огород')).toBeUndefined()
  confirm.mockRestore()
})

test('shows why a topic was not added and keeps the form open', () => {
  const { el } = mount()
  act(() => btn(el, 'Своя тема').click())
  type(el.querySelector<HTMLInputElement>('#new-topic')!, 'Магазин')
  act(() => btn(el, 'Добавить').click())
  expect(el.querySelector('[role="alert"]')?.textContent).toBe('Такая тема уже есть')
  expect(el.querySelector('#new-topic')).not.toBeNull()
  act(() => btn(el, 'Отмена').click())
  expect(el.querySelector('#new-topic')).toBeNull()
})

test('shows the next lesson, opens it, and explains locked lessons', () => {
  localStorage.setItem('lessons', JSON.stringify({ l01: { stars: 3, at: 1 } }))
  const el = document.createElement('div')
  document.body.appendChild(el)
  const onLesson = vi.fn()
  act(() => createRoot(el).render(<Home active onTalk={vi.fn()} onLesson={onLesson} />))
  expect(el.textContent).toContain('Пройдено 1 из 20')
  const card = el.querySelector('.hero')!
  expect(card.textContent).toContain('Урок 2')
  expect(card.textContent).toContain('Моя семья')
  act(() => (card.querySelector('button') as HTMLButtonElement).click())
  expect(onLesson).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'l02' }))

  const btn = (t: string) => [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(t)) as HTMLButtonElement
  act(() => btn('Все уроки').click())
  const rows = [...el.querySelectorAll('.lesson-row')]
  expect(rows).toHaveLength(20)
  expect(rows[0].textContent).toContain('★★★')
  expect(rows[2].classList.contains('locked')).toBe(true)
  act(() => (rows[2] as HTMLButtonElement).click())
  expect(onLesson).toHaveBeenCalledTimes(1)
  expect(el.querySelector('.lesson-locked')!.textContent).toBe('Сначала пройдите урок 2 «Моя семья».')
  act(() => (rows[0] as HTMLButtonElement).click())
  expect(onLesson).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'l01' }))
})

test('when every lesson is passed it says so', () => {
  localStorage.setItem('lessons', JSON.stringify(Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`l${String(i + 1).padStart(2, '0')}`, { stars: 1, at: 1 }]))))
  const el = document.createElement('div')
  document.body.appendChild(el)
  act(() => createRoot(el).render(<Home active onTalk={vi.fn()} />))
  expect(el.textContent).toContain('Все уроки пройдены')
  expect(el.textContent).toContain('Пройдено 20 из 20')
})

test('the word of the day shows the word with its photo and translation, and «Прослушать» reads it aloud', () => {
  localStorage.setItem(
    'words',
    JSON.stringify([{ id: '1', word: 'bread', translation: 'хлеб', box: 2, due: 0, photo: 'https://cdn.pixabay.com/photo/bread_150.jpg' }]),
  )
  const { el } = mount()
  const card = el.querySelector('.word-day')!
  expect(card.textContent).toContain('Слово дня')
  expect(card.textContent).toContain('bread')
  expect(card.textContent).toContain('хлеб')
  expect(card.querySelector('img')?.getAttribute('src')).toBe('https://cdn.pixabay.com/photo/bread_150.jpg')
  act(() => btn(el, 'Прослушать').click())
  expect(readAloud).toHaveBeenCalledWith('bread')
})

test('no word of the day while the dictionary is empty', () => {
  const { el } = mount()
  expect(el.querySelector('.word-day')).toBeNull()
})

test('a role-play scene starts the voice lesson with that scene', () => {
  const { el, onTalk } = mount()
  expect(el.textContent).toContain('Сценки')
  act(() => btn(el, 'В кафе').click())
  expect(onTalk.mock.calls[0][0]).toMatchObject({ id: 'scene-cafe', scene: { role: 'a friendly waiter' } })
})

test('a listening dialogue opens with its first line playing; «Закончить» returns home', () => {
  const { el } = mount()
  act(() => btn(el, 'Заказ в кафе').click())
  expect(el.textContent).toContain('Реплика 1 из')
  expect(readAloud).toHaveBeenLastCalledWith('Good morning! What would you like?')
  act(() => [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Закончить'))!.click())
  expect(el.textContent).toContain('Тренировка на слух')
})

test('Korean: the textbook section lists the alphabet and the book lessons with pages, all open', () => {
  localStorage.setItem('target', '"ko"')
  localStorage.setItem('lessons:ko', JSON.stringify({ ka1: { stars: 2, at: 1 } }))
  const el = document.createElement('div')
  document.body.appendChild(el)
  const onLesson = vi.fn()
  const onAsk = vi.fn()
  act(() => createRoot(el).render(<Home active onTalk={vi.fn()} onLesson={onLesson} onAsk={onAsk} />))
  const sec = el.querySelector('section.book')!
  expect(sec.textContent).toContain('Учить корейский по книге')
  expect(sec.textContent).toContain('Пройдено 1 из 18')
  const card = sec.querySelector('.next-lesson')!
  expect(card.textContent).toContain('Азбука 2')
  act(() => (card.querySelector('button') as HTMLButtonElement).click())
  expect(onLesson).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'ka2' }))
  const toggle = [...sec.querySelectorAll('button')].find((b) => b.textContent === 'Все уроки по книге')!
  act(() => toggle.click())
  const rows = [...sec.querySelectorAll('.lesson-row')]
  expect(rows).toHaveLength(18)
  expect(rows.some((r) => r.classList.contains('locked'))).toBe(false)
  expect(rows[3].textContent).toContain('стр. 31')
  // У уроков учебника есть свои правила, у азбуки нет.
  const rules = [...sec.querySelectorAll('details.rules')]
  expect(rules).toHaveLength(15)
  expect(rules[2].textContent).toContain('Правила урока')
  expect(rules[2].textContent).toContain('4 правила')
  expect(rules[2].textContent).toContain('уберите 다')
  const ask = [...rules[2].querySelectorAll('button')].find((b) => b.textContent?.includes('Спросить о правиле'))!
  act(() => ask.click())
  expect(onAsk).toHaveBeenCalledWith(expect.objectContaining({ form: '-아/어요' }))
  act(() => (rows[17] as HTMLButtonElement).click())
  expect(onLesson).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'kb15' }))
})

test('English has no textbook section', () => {
  const el = document.createElement('div')
  document.body.appendChild(el)
  act(() => createRoot(el).render(<Home active onTalk={vi.fn()} />))
  expect(el.querySelector('section.book')).toBeNull()
})

test('the home screen moves to the new day when the phone wakes up', () => {
  vi.useFakeTimers()
  try {
    vi.setSystemTime(new Date(2026, 11, 18, 21, 0))
    const { el } = mount()
    expect(el.textContent).toContain('Добрый вечер')
    vi.setSystemTime(new Date(2026, 11, 19, 8, 0))
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(el.textContent).toContain('Доброе утро')
  } finally {
    vi.useRealTimers()
  }
})
