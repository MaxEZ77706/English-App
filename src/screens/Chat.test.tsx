// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { loadChat } from '../lib/storage'
import Chat from './Chat'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const profile = { age: 60, level: 'A2' as const }
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })

function mount() {
  const el = document.createElement('div')
  document.body.appendChild(el)
  act(() => createRoot(el).render(<Chat profile={profile} />))
  return { el }
}
function typeMsg(el: HTMLElement, v: string) {
  const ta = el.querySelector('textarea')!
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(ta, v)
    ta.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const sendClick = (el: HTMLElement) => act(() => (el.querySelector('button[type=submit]') as HTMLElement).click())

beforeEach(() => {
  localStorage.clear()
  document.body.innerHTML = ''
})
afterEach(() => vi.unstubAllGlobals())

test('empty state shows level starters; no mic without SpeechRecognition', () => {
  const { el } = mount()
  expect(el.textContent).toContain('Hello! How are you?')
  expect(el.querySelector('[aria-label="Говорить"]')).toBeNull()
})

test('send -> bot reply, correction, word chip, persisted', async () => {
  const raw = JSON.stringify({
    reply: 'Nice! What do you cook?',
    correction: { fixed: 'I like cooking.', explanation: 'Нужно -ing.' },
    newWords: [{ word: 'cook', translation: 'готовить' }],
  })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ raw }) }))
  const { el } = mount()
  typeMsg(el, 'I like cook')
  sendClick(el)
  await flush()
  expect(el.textContent).toContain('Nice! What do you cook?')
  expect(el.textContent).toContain('Лучше сказать')
  expect(el.textContent).toContain('I like cooking.')
  expect(JSON.parse(localStorage.getItem('chat')!)).toHaveLength(2)
  expect(JSON.parse(localStorage.getItem('mistakes')!)[0]).toMatchObject({ said: 'I like cook', fixed: 'I like cooking.' })
  const chip = [...el.querySelectorAll('.chip')].find((c) => c.textContent?.includes('+ cook'))!
  act(() => (chip as HTMLElement).click())
  expect(el.textContent).toContain('cook в словаре')
  expect(JSON.parse(localStorage.getItem('words')!)[0].word).toBe('cook')
})

test('network error shows message and retry works', async () => {
  const f = vi.fn().mockRejectedValueOnce(new TypeError('x')).mockResolvedValue({
    ok: true, status: 200, json: async () => ({ raw: '{"reply":"Hi there","correction":null,"newWords":[]}' }),
  })
  vi.stubGlobal('fetch', f)
  const { el } = mount()
  typeMsg(el, 'Hello')
  sendClick(el)
  await flush()
  expect(el.textContent).toContain('Нет соединения с интернетом')
  expect(JSON.parse(localStorage.getItem('chat')!)).toHaveLength(1)
  act(() => ([...el.querySelectorAll('button')].find((b) => b.textContent === 'Повторить') as HTMLElement).click())
  await flush()
  expect(el.textContent).toContain('Hi there')
  expect(el.textContent).not.toContain('Нет соединения')
})

test('reply arriving after "Новый разговор" is discarded', async () => {
  let resolve!: (v: unknown) => void
  vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise((r) => { resolve = r })))
  vi.stubGlobal('confirm', () => true)
  const { el } = mount()
  typeMsg(el, 'Hello')
  sendClick(el)
  await flush()
  act(() => ([...el.querySelectorAll('button')].find((b) => b.textContent === 'Новый разговор') as HTMLElement).click())
  resolve({ ok: true, status: 200, json: async () => ({ raw: '{"reply":"Old reply","correction":null,"newWords":[]}' }) })
  await flush()
  expect(el.textContent).not.toContain('Old reply')
  expect(el.querySelectorAll('.msg').length).toBe(0)
  expect(loadChat()).toEqual([])
  expect((el.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(true) // empty input only, not busy
  expect(el.querySelector('[role=status]')).toBeNull()
})

test('retry shown after reload when last message is the user\'s', () => {
  localStorage.setItem('chat', JSON.stringify([{ role: 'user', text: 'Hi' }]))
  const { el } = mount()
  expect([...el.querySelectorAll('button')].some((b) => b.textContent === 'Повторить')).toBe(true)
})

test('storage failure when saving a word or chat is shown, not thrown', async () => {
  const raw = JSON.stringify({ reply: 'Nice!', correction: null, newWords: [{ word: 'cook', translation: 'готовить' }] })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ raw }) }))
  const { el } = mount()
  typeMsg(el, 'Hi')
  sendClick(el)
  await flush()
  const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError')
  })
  const chip = [...el.querySelectorAll('.chip')].find((c) => c.textContent?.includes('+ cook'))!
  expect(() => act(() => (chip as HTMLElement).click())).not.toThrow()
  expect(el.querySelector('[role=alert]')?.textContent).toBe('Не удалось сохранить: память устройства заполнена')
  expect(el.textContent).not.toContain('cook в словаре')
  spy.mockRestore()
})

function stubTopicServer(words: { word: string; translation: string }[]) {
  const raw = JSON.stringify({
    reply: 'Hello! What do you buy in a shop?',
    correction: null,
    newWords: [{ word: 'cashier', translation: 'кассир' }],
  })
  const f = vi.fn(async (url: string) => ({
    ok: true,
    status: 200,
    json: async () => (url === '/api/words' ? { words } : { raw }),
  }))
  vi.stubGlobal('fetch', f)
  return f
}
const topicBtn = (el: HTMLElement, name: string) =>
  [...el.querySelectorAll('.chat-topics button')].find((b) => b.textContent?.includes(name)) as HTMLElement

test('picking a topic saves the words, hides the opening message and shows the strip', async () => {
  localStorage.setItem('topics', JSON.stringify([{ id: 'my-1', ru: 'Дача и огород', en: 'Дача и огород', icon: 'chat', tone: 'gray' }]))
  const f = stubTopicServer([{ word: 'bread', translation: 'хлеб' }])
  const { el } = mount()
  expect(topicBtn(el, 'Дача и огород')).toBeTruthy()
  act(() => topicBtn(el, 'Магазин').click())
  await flush()
  await flush()
  const wordsCall = f.mock.calls.find((c) => c[0] === '/api/words')!
  expect(JSON.parse((wordsCall as unknown as [string, RequestInit])[1].body as string).topic).toBe('Shopping')
  const chatCall = f.mock.calls.find((c) => c[0] === '/api/chat')!
  const sent = JSON.parse((chatCall as unknown as [string, RequestInit])[1].body as string)
  expect(sent.messages[0].content).toContain('chose the topic "Shopping"')
  expect(sent.messages[0].content).toContain('bread (хлеб)')
  expect(el.textContent).not.toContain('chose the topic')
  expect(el.textContent).toContain('Тема: Магазин')
  expect(el.querySelector('.topic-words')!.textContent).toContain('bread')
  expect(el.textContent).toContain('What do you buy in a shop?')
  const saved = JSON.parse(localStorage.getItem('words')!)
  expect(saved).toEqual([expect.objectContaining({ word: 'bread', topic: 'Магазин' })])
  expect(el.querySelector('.chat-topics')).toBeNull()
})

test('a reloaded chat keeps the topic strip', () => {
  localStorage.setItem(
    'chat',
    JSON.stringify([
      { role: 'user', text: '[opener]', hidden: true, topic: 'Магазин', words: [{ word: 'bread', translation: 'хлеб' }] },
      { role: 'assistant', text: 'Hello!' },
    ]),
  )
  const { el } = mount()
  expect(el.textContent).not.toContain('[opener]')
  expect(el.textContent).toContain('Тема: Магазин')
  expect(el.querySelector('.topic-words')!.textContent).toContain('хлеб')
})

test('a word saved from a reply in a topic chat gets the topic', async () => {
  stubTopicServer([])
  const { el } = mount()
  act(() => topicBtn(el, 'Магазин').click())
  await flush()
  await flush()
  expect(el.querySelector('.topic-words')).toBeNull()
  const chip = [...el.querySelectorAll('.chip')].find((c) => c.textContent?.includes('+ cashier')) as HTMLElement
  act(() => chip.click())
  expect(JSON.parse(localStorage.getItem('words')!)).toEqual([expect.objectContaining({ word: 'cashier', topic: 'Магазин' })])
})

test('«Спросить о правиле» starts a chat about that rule, and the teacher answers questions about it', async () => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ raw: JSON.stringify({ reply: 'Смотрите: убираем 다, остаётся 먹.', correction: null, newWords: [] }) }) })
  vi.stubGlobal('fetch', fetchMock)
  const rule = { form: '-아/어요', ru: 'Так глагол спрягается.', example: '먹어요.', exampleRu: 'Ем.' }
  const el = document.createElement('div')
  document.body.appendChild(el)
  const root = createRoot(el)
  act(() => root.render(<Chat profile={profile} ask={{ id: 1, rule }} />))
  await flush()
  const body = JSON.parse(fetchMock.mock.calls[0][1].body)
  expect(body.messages[0].content).toContain('grammar rule «-아/어요»')
  expect(body.messages[0].content).toContain('Так глагол спрягается.')
  expect(el.textContent).toContain('Тема: правило -아/어요')
  expect(el.textContent).toContain('убираем 다')
  typeMsg(el, 'А почему не 먹아요?')
  sendClick(el)
  await flush()
  expect(JSON.parse(fetchMock.mock.calls[1][1].body).messages.at(-1).content).toBe('А почему не 먹아요?')
  // Тот же вопрос при повторном рендере не начинает разговор заново.
  act(() => root.render(<Chat profile={profile} ask={{ id: 1, rule }} />))
  await flush()
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

test('a question about a rule asks before deleting the current chat', () => {
  localStorage.setItem('chat', JSON.stringify([{ role: 'user', text: 'Hi there' }]))
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('confirm', vi.fn(() => false))
  const el = document.createElement('div')
  document.body.appendChild(el)
  const rule = { form: '아/어요', ru: 'правило', example: '가요', exampleRu: 'иду' }
  act(() => createRoot(el).render(<Chat profile={profile} ask={{ id: 1, rule }} />))
  expect(confirm).toHaveBeenCalledTimes(1)
  expect(fetchMock).not.toHaveBeenCalled()
  expect(loadChat().map((m) => m.text)).toEqual(['Hi there'])
})
