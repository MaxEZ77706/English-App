// @vitest-environment jsdom
import Board, { RECENT } from '../components/Board'
import { recentWords } from '../lib/board'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Mic } from '../lib/teacher/mic'
import type { Player } from '../lib/teacher/player'
import type { ScribeHandlers } from '../lib/teacher/scribe'
import { LESSONS } from '../data/lessons'
import { SCENES } from '../data/scenes'
import Voice, { type VoiceDeps } from './Voice'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const profile = { age: 60, level: 'A2' as const }
const wait = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)) })
const flush = async () => { for (let i = 0; i < 6; i++) await wait() }

type Fake = {
  deps: VoiceDeps
  scribe: () => ScribeHandlers
  said: string[]
  expected: string[][]
  finishSpeech: () => void
  mic: { muted: boolean; stopped: boolean; sent: number }
  scribeClosed: () => boolean
  playerErr: () => (e: unknown) => void
}

function fakes(over: Partial<VoiceDeps> = {}): Fake {
  let handlers: ScribeHandlers
  let closed = false
  let doneCb: (() => void) | null = null
  let onErr: (e: unknown) => void = () => {}
  const said: string[] = []
  const expected: string[][] = []
  const mic = { muted: true, stopped: false, sent: 0 }
  const deps: VoiceDeps = {
    createContext: () => ({ resume: async () => {}, close: async () => {} }) as unknown as AudioContext,
    startMic: async () =>
      ({
        onChunk: () => {},
        setMuted: (m: boolean) => { mic.muted = m },
        stop: () => { mic.stopped = true },
      }) as Mic,
    openScribe: (_t, h) => {
      handlers = h
      return { send: () => { mic.sent++ }, expect: (t: string[]) => { expected.push(t) }, close: () => { closed = true } }
    },
    createPlayer: (_ctx, _f, e) => {
      onErr = e
      return {
        say: (t: string) => said.push(t),
        whenDone: (cb: () => void) => { doneCb = cb },
        stop: () => { doneCb = null },
      } as Player
    },
    getSttToken: async () => 'sutkn',
    supported: () => true,
    ...over,
  }
  return {
    deps,
    scribe: () => handlers,
    said,
    expected,
    finishSpeech: () => act(() => { const cb = doneCb; doneCb = null; cb?.() }),
    mic,
    scribeClosed: () => closed,
    playerErr: () => onErr,
  }
}

function streamRes(parts: string[]) {
  const enc = new TextEncoder()
  return new Response(new ReadableStream({ start(c) { parts.forEach((p) => c.enqueue(enc.encode(p))); c.close() } }))
}

let talkReplies: string[][] = []
let fetchMock: ReturnType<typeof vi.fn>
function stubServer(check = '{"correction":null}') {
  fetchMock = vi.fn(async (url: string) => {
    if (url === '/api/check') return new Response(JSON.stringify({ raw: check }))
    if (url === '/api/talk') return streamRes(talkReplies.shift() ?? ['OK.'])
    return new Response('{}', { status: 404 })
  })
  vi.stubGlobal('fetch', fetchMock)
}
const talkBodies = () =>
  fetchMock.mock.calls.filter((c) => c[0] === '/api/talk').map((c) => JSON.parse((c as unknown as [string, RequestInit])[1].body as string))

function mountVoice(deps: VoiceDeps) {
  const el = document.createElement('div')
  document.body.appendChild(el)
  act(() => createRoot(el).render(<Voice profile={profile} deps={deps} />))
  return el
}
const click = (el: HTMLElement, label: string) =>
  act(() => [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(label))!.click())

beforeEach(() => {
  document.body.innerHTML = ''
  talkReplies = []
})
afterEach(() => vi.unstubAllGlobals())

test('explains when the browser has no microphone support', () => {
  const f = fakes({ supported: () => false })
  const el = mountVoice(f.deps)
  expect(el.textContent).toContain('голосовой урок не работает')
})

test('teacher opens the lesson, then a mixed Russian/English phrase gets a spoken answer and a card', async () => {
  talkReplies = [['Hello! Today we talk about shopping. ', 'What do you want to buy?'], ['«Пылесос» is "vacuum cleaner". ', 'Say: I want to buy a vacuum cleaner.']]
  stubServer(JSON.stringify({ correction: { fixed: 'I want to buy a vacuum cleaner.', explanation: 'Пылесос — vacuum cleaner.' } }))
  const f = fakes()
  const el = mountVoice(f.deps)
  click(el, 'Начать урок')
  await flush()

  // Урок открывает учитель; служебная реплика не видна.
  expect(talkBodies()[0].messages[0].content).toContain('joined the voice lesson')
  expect(el.textContent).not.toContain('joined the voice lesson')
  expect(f.said).toEqual(['Hello!', 'Today we talk about shopping.', 'What do you want to buy?'])
  expect(f.mic.muted).toBe(true) // пока учитель говорит, микрофон молчит
  expect(el.textContent).toContain('Анна говорит')

  f.finishSpeech()
  await wait(350)
  expect(f.mic.muted).toBe(false)
  expect(el.textContent).toContain('Слушаю')

  act(() => f.scribe().onPartial('I want to buy как это'))
  expect(el.textContent).toContain('I want to buy как это')
  act(() => f.scribe().onCommitted('I want to buy, как это, пылесос'))
  expect(f.mic.muted).toBe(true)
  await flush()

  expect(el.textContent).toContain('I want to buy a vacuum cleaner.')
  expect(el.textContent).toContain('Пылесос — vacuum cleaner.')
  expect(f.said.slice(3)).toEqual(['«Пылесос» is "vacuum cleaner".', 'Say: I want to buy a vacuum cleaner.'])
  const second = talkBodies()[1].messages
  expect(second[0].role).toBe('user')
  expect(second.at(-1)).toEqual({ role: 'user', content: 'I want to buy, как это, пылесос' })
})

test('recognition is told to expect the word the teacher asked to repeat, before the microphone opens', async () => {
  talkReplies = [['Отлично! ', 'Повторите: shop.']]
  stubServer()
  const f = fakes()
  const el = mountVoice(f.deps)
  click(el, 'Начать урок')
  await flush()
  expect(f.mic.muted).toBe(true)
  expect(f.expected.at(-1)![0]).toBe('shop')
})

test('words heard unclearly are shown under the phrase; «Послушать» says the word slowly and listens again', async () => {
  talkReplies = [['Hello! What did you buy?'], ['Great! ', 'What else?']]
  stubServer()
  const f = fakes()
  const el = mountVoice(f.deps)
  click(el, 'Начать урок')
  await flush()
  f.finishSpeech()
  await wait(350)
  act(() => f.scribe().onCommitted('I bought bread'))
  act(() => f.scribe().onUnsure!(['bought'], 'I bought bread'))
  await flush()
  expect(el.querySelector('.unsure')?.textContent).toContain('Не совсем расслышала')
  // Пока Анна говорит, кнопки нет; когда слушает — можно послушать слово.
  expect([...el.querySelectorAll('.unsure button')]).toHaveLength(0)
  f.finishSpeech()
  await wait(350)
  click(el, 'bought')
  expect(f.said.at(-1)).toBe('bought')
  expect(el.textContent).toContain('Анна говорит')
  f.finishSpeech()
  await wait(350)
  expect(el.textContent).toContain('Слушаю')
})

test('transcripts that arrive while the teacher speaks are ignored', async () => {
  stubServer()
  const f = fakes()
  const el = mountVoice(f.deps)
  click(el, 'Начать урок')
  await flush()
  act(() => f.scribe().onCommitted('echo of the teacher'))
  await flush()
  expect(el.textContent).not.toContain('echo of the teacher')
  expect(talkBodies()).toHaveLength(1)
})

test('interrupt stops the teacher and listens; finish releases mic and connection', async () => {
  talkReplies = [['Hello there. How are you today?']]
  stubServer()
  const f = fakes()
  const el = mountVoice(f.deps)
  click(el, 'Начать урок')
  await flush()
  click(el, 'Перебить')
  await wait(350)
  expect(f.mic.muted).toBe(false)
  expect(el.textContent).toContain('Слушаю')
  click(el, 'Закончить')
  expect(f.mic.stopped).toBe(true)
  expect(f.scribeClosed()).toBe(true)
  expect(el.textContent).toContain('Начать урок')
})

test('microphone permission denied is explained', async () => {
  stubServer()
  const f = fakes({ startMic: async () => { throw new DOMException('no', 'NotAllowedError') } })
  const el = mountVoice(f.deps)
  click(el, 'Начать урок')
  await flush()
  expect(el.textContent).toContain('доступ к микрофону')
  expect(el.textContent).toContain('Начать урок')
})

test('missing ElevenLabs key is explained', async () => {
  const f = fakes({ getSttToken: async () => { throw new Error('voice_off') } })
  const el = mountVoice(f.deps)
  click(el, 'Начать урок')
  await flush()
  expect(el.textContent).toContain('не настроен')
})

test('a broken recognition connection or a voice failure stops the lesson with a message', async () => {
  stubServer()
  const f = fakes()
  const el = mountVoice(f.deps)
  click(el, 'Начать урок')
  await flush()
  act(() => f.scribe().onError('closed'))
  expect(el.textContent).toContain('Связь прервалась')

  const g = fakes()
  const el2 = mountVoice(g.deps)
  click(el2, 'Начать урок')
  await flush()
  act(() => g.playerErr()(new Error('limit')))
  expect(el2.textContent).toContain('лимит занятий исчерпан')
})

test('hiding the app stops the lesson', async () => {
  stubServer()
  const f = fakes()
  const el = mountVoice(f.deps)
  click(el, 'Начать урок')
  await flush()
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
  act(() => document.dispatchEvent(new Event('visibilitychange')))
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
  expect(f.mic.stopped).toBe(true)
  expect(el.textContent).toContain('экран погас')
})

test('one failed sentence does not end the lesson', async () => {
  stubServer()
  const f = fakes()
  const el = mountVoice(f.deps)
  click(el, 'Начать урок')
  await flush()
  act(() => f.playerErr()(new Error('server')))
  expect(el.textContent).toContain('Закончить')
  expect(f.mic.stopped).toBe(false)
})

test('lesson on a chosen topic: translation under English lines, colored correction, time counted', async () => {
  localStorage.clear()
  talkReplies = [['Hello! Do you like coffee? ', 'Вы любите кофе?'], ['Good!']]
  stubServer(JSON.stringify({ correction: { fixed: 'I like coffee.', explanation: 'like без -s после I.' } }))
  const translate = vi.fn(async () => 'Привет! Вы любите кофе? Вы любите кофе?')
  const f = fakes({ translate })
  const el = document.createElement('div')
  document.body.appendChild(el)
  const topic = { id: 'food', ru: 'Еда и кафе', en: 'Food and cafes', icon: 'cup' as const, tone: 'amber' }
  act(() => createRoot(el).render(<Voice profile={profile} deps={f.deps} topic={topic} />))
  expect(el.textContent).toContain('Еда и кафе')
  click(el, 'Начать урок')
  await flush()

  expect(talkBodies()[0].messages[0].content).toContain('chose the topic "Food and cafes"')
  // A2: перевод включён сразу и запрашивается, когда реплика дописана.
  expect(translate).toHaveBeenCalledWith('Hello! Do you like coffee? Вы любите кофе?')
  expect(el.querySelector('.tr')?.textContent).toBe('Привет! Вы любите кофе? Вы любите кофе?')

  f.finishSpeech()
  await wait(350)
  act(() => f.scribe().onCommitted('I likes coffee'))
  await flush()
  expect(el.querySelector('.said del')?.textContent).toBe('likes')
  expect(el.querySelector('.said ins')?.textContent).toBe('like')

  click(el, 'Закончить')
  expect(Object.keys(JSON.parse(localStorage.getItem('activity') ?? '{}'))).toHaveLength(1)

  // Перевод можно выключить.
  click(el, 'Перевод')
  expect(el.querySelector('.tr')).toBeNull()
})

const shopTopic = { id: 'shop', ru: 'Магазин', en: 'Shopping', icon: 'cart' as const, tone: 'blue' }
function mountTopic(deps: VoiceDeps) {
  const el = document.createElement('div')
  document.body.appendChild(el)
  act(() => createRoot(el).render(<Voice profile={profile} deps={deps} topic={shopTopic} />))
  return el
}

test('topic lesson writes each word on the board when Anna says it, saves them under the topic and sends them in the hidden first message', async () => {
  localStorage.clear()
  localStorage.setItem('words', JSON.stringify([{ id: '1', word: 'tea', translation: 'чай', box: 1, due: 0 }]))
  stubServer()
  talkReplies = [['Hello! Our first word is bread. ', 'Say: bread.']]
  const topicWords = vi.fn(async () => [
    { word: 'bread', translation: 'хлеб', emoji: '🍞' },
    { word: 'receipt', translation: 'чек' },
  ])
  const f = fakes({ topicWords })
  const el = mountTopic(f.deps)
  click(el, 'Начать урок')
  await flush()

  expect(topicWords).toHaveBeenCalledWith(profile, 'Shopping', ['tea'])
  const opener = talkBodies()[0].messages[0].content
  expect(opener).toContain('chose the topic "Shopping"')
  expect(opener).toContain('bread (хлеб), receipt (чек)')
  const board = el.querySelector('.board')!
  expect(board.textContent).toContain('1 из 2')
  const shown = [...board.querySelectorAll('.board-word')]
  expect(shown).toHaveLength(1)
  expect(shown[0].textContent).toContain('🍞')
  expect(shown[0].textContent).toContain('bread')
  expect(shown[0].classList.contains('now')).toBe(true)
  expect(board.querySelectorAll('.board-slot')).toHaveLength(0) // пустые места не занимают экран: ниже идёт текст разговора
  expect(board.textContent).not.toContain('чек')
  expect(board.querySelector('.board-say')).toBeNull() // во время урока кнопок «послушать» нет: их услышал бы микрофон
  expect(board.classList.contains('compact')).toBe(true) // во время урока доска короткая

  f.finishSpeech()
  click(el, 'Закончить')
  await flush()
  const after = el.querySelector('.board')!
  expect(after.classList.contains('compact')).toBe(false)
  expect(after.textContent).toContain('2 из 2')
  expect(after.textContent).toContain('чек')
  expect(after.querySelectorAll('.board-say')).toHaveLength(2)
  const saved = JSON.parse(localStorage.getItem('words')!) as { word: string; topic?: string }[]
  expect(saved.filter((w) => w.topic === 'Магазин').map((w) => w.word)).toEqual(['bread', 'receipt'])
})

test('words request failing still starts the lesson', async () => {
  localStorage.clear()
  stubServer()
  const f = fakes({ topicWords: vi.fn(async () => { throw new Error('down') }) })
  const el = mountTopic(f.deps)
  click(el, 'Начать урок')
  await flush()
  expect(talkBodies()).toHaveLength(1)
  expect(talkBodies()[0].messages[0].content).not.toContain('new words')
  expect(el.querySelector('.board')).toBeNull()
  expect(el.querySelector('[role="alert"]')).toBeNull()
})

test('changing the topic with the old conversation kept fetches new words and never re-teaches old ones', async () => {
  localStorage.clear()
  stubServer()
  const topicWords = vi
    .fn()
    .mockResolvedValueOnce([{ word: 'bread', translation: 'хлеб' }])
    .mockResolvedValueOnce([{ word: 'rain', translation: 'дождь' }])
  const f = fakes({ topicWords })
  const el = document.createElement('div')
  document.body.appendChild(el)
  const root = createRoot(el)
  act(() => root.render(<Voice profile={profile} deps={f.deps} topic={shopTopic} />))
  click(el, 'Начать урок')
  await flush()
  f.finishSpeech()
  click(el, 'Закончить')
  await flush()
  const weather = { id: 'weather', ru: 'Погода', en: 'Weather and seasons', icon: 'sun' as const, tone: 'amber' }
  act(() => root.render(<Voice profile={profile} deps={f.deps} topic={weather} />))
  click(el, 'Начать урок')
  await flush()
  expect(topicWords).toHaveBeenCalledTimes(2)
  const bodies = talkBodies()
  const opener = bodies[bodies.length - 1].messages.find((m: { content: string }) => m.content.includes('Weather and seasons')).content
  expect(opener).toContain('rain (дождь)')
  expect(opener).not.toContain('bread')
  const board = el.querySelector('.board')!
  expect(board.textContent).toContain('0 из 1')
  expect(board.textContent).not.toContain('bread')
})

test('words already in the dictionary are not shown or taught as new', async () => {
  localStorage.clear()
  localStorage.setItem('words', JSON.stringify([{ id: '1', word: 'bread', translation: 'хлеб', box: 1, due: 0 }]))
  stubServer()
  const f = fakes({ topicWords: vi.fn(async () => [{ word: 'Bread', translation: 'хлеб' }, { word: 'milk', translation: 'молоко' }]) })
  const el = mountTopic(f.deps)
  click(el, 'Начать урок')
  await flush()
  const opener = talkBodies()[0].messages[0].content
  expect(opener).toContain('milk (молоко)')
  expect(opener).not.toContain('Bread')
  expect(el.querySelector('.board')!.textContent).toContain('0 из 1')
})

const cafe = LESSONS[5]
function mountLesson(deps: VoiceDeps, lesson = cafe, onLessonDone = vi.fn()) {
  const el = document.createElement('div')
  document.body.appendChild(el)
  act(() => createRoot(el).render(<Voice profile={profile} deps={deps} lesson={lesson} onLessonDone={onLessonDone} />))
  return { el, onLessonDone }
}

test('a course lesson sends the lesson plan, shows its title and saves words under it', async () => {
  localStorage.clear()
  stubServer()
  const topicWords = vi.fn(async () => [{ word: 'menu', translation: 'меню', emoji: '📋' }])
  const f = fakes({ topicWords })
  const { el } = mountLesson(f.deps)
  expect(el.textContent).toContain('Урок 6 · В кафе')
  click(el, 'Начать урок')
  await flush()
  expect(topicWords).toHaveBeenCalledWith(profile, cafe.en, [])
  const opener = talkBodies()[0].messages[0].content
  expect(opener).toContain('lesson 6 of the course')
  expect(opener).toContain('menu (меню)')
  expect(opener).toContain(cafe.pattern)
  const saved = JSON.parse(localStorage.getItem('words')!) as { word: string; topic?: string }[]
  expect(saved.map((w) => [w.word, w.topic])).toEqual([['menu', 'Урок 6 · В кафе']])
})

test('the done mark is hidden and never spoken; the lesson ends with stars when Anna finishes', async () => {
  localStorage.clear()
  stubServer()
  talkReplies = [['Excellent work today. See you next time. [[do', 'ne 2]]']]
  const f = fakes({ topicWords: vi.fn(async () => []) })
  const { el, onLessonDone } = mountLesson(f.deps)
  click(el, 'Начать урок')
  await flush()
  expect(el.textContent).toContain('See you next time.')
  expect(el.textContent).not.toContain('[[')
  expect(f.said.join(' ')).not.toContain('[')
  expect(f.said.join(' ')).toContain('See you next time.')
  f.finishSpeech()
  await flush()
  expect(el.textContent).toContain('Урок 6 пройден: ★★☆')
  expect(el.textContent).toContain('Начать урок')
  expect(onLessonDone).toHaveBeenCalled()
  expect(JSON.parse(localStorage.getItem('lessons')!).l06.stars).toBe(2)
})

test('without the mark a long lesson with all words heard counts for one star, a short one does not', async () => {
  localStorage.clear()
  stubServer()
  talkReplies = [['Our word is menu. Say: menu.'], ['Our word is menu. Say: menu.']]
  const f = fakes({ topicWords: vi.fn(async () => [{ word: 'menu', translation: 'меню' }]) })
  const { el } = mountLesson(f.deps)
  click(el, 'Начать урок')
  await flush()
  click(el, 'Закончить')
  await flush()
  expect(localStorage.getItem('lessons')).toBeNull()
  expect(el.textContent).not.toContain('пройден')

  const t0 = Date.now()
  click(el, 'Начать урок')
  await flush()
  const spy = vi.spyOn(Date, 'now').mockReturnValue(t0 + 6 * 60_000)
  click(el, 'Закончить')
  await flush()
  spy.mockRestore()
  expect(JSON.parse(localStorage.getItem('lessons')!).l06.stars).toBe(1)
  expect(el.textContent).toContain('Урок 6 пройден: ★☆☆')
})

test('a review lesson reviews saved words of its section and asks for no new ones', async () => {
  localStorage.clear()
  localStorage.setItem('words', JSON.stringify([
    { id: '1', word: 'hello', translation: 'привет', box: 1, due: 0, topic: 'Урок 1 · Знакомство' },
    { id: '2', word: 'coffee', translation: 'кофе', box: 1, due: 0, topic: 'Урок 6 · В кафе' },
  ]))
  stubServer()
  const topicWords = vi.fn(async () => [])
  const f = fakes({ topicWords })
  const { el } = mountLesson(f.deps, LESSONS[4])
  click(el, 'Начать урок')
  await flush()
  expect(topicWords).not.toHaveBeenCalled()
  const opener = talkBodies()[0].messages[0].content
  expect(opener).toContain('hello (привет)')
  expect(opener).not.toContain('coffee')
  expect(el.querySelector('.board')!.textContent).toContain('из 1')
})

test('a mark split between its closing brackets is never spoken', async () => {
  localStorage.clear()
  stubServer()
  talkReplies = [['Great job! You did well. ', '[[done 2]', ']']]
  const f = fakes({ topicWords: vi.fn(async () => []) })
  const { el } = mountLesson(f.deps)
  click(el, 'Начать урок')
  await flush()
  expect(f.said).toEqual(['Great job!', 'You did well.'])
  expect(el.textContent).not.toContain('done')
})

test('ending the lesson while Anna says goodbye keeps the earned stars', async () => {
  localStorage.clear()
  stubServer()
  talkReplies = [['Wonderful. Goodbye. [[done 3]]']]
  const f = fakes({ topicWords: vi.fn(async () => []) })
  const { el } = mountLesson(f.deps)
  click(el, 'Начать урок')
  await flush()
  click(el, 'Закончить')
  await flush()
  expect(JSON.parse(localStorage.getItem('lessons')!).l06.stars).toBe(3)
})

test('the one-star fallback needs real lesson words and keeps the stop reason', async () => {
  localStorage.clear()
  stubServer()
  talkReplies = [['Hello there.']]
  const f = fakes({ topicWords: vi.fn(async () => []) })
  const { el } = mountLesson(f.deps)
  const t0 = Date.now()
  click(el, 'Начать урок')
  await flush()
  const spy = vi.spyOn(Date, 'now').mockReturnValue(t0 + 6 * 60_000)
  click(el, 'Закончить')
  await flush()
  spy.mockRestore()
  expect(localStorage.getItem('lessons')).toBeNull()
})

test('resuming an unfinished lesson continues with the same words instead of starting over', async () => {
  localStorage.clear()
  stubServer()
  talkReplies = [['Our word is menu.'], ['Welcome back.']]
  const topicWords = vi.fn(async () => [{ word: 'menu', translation: 'меню' }])
  const f = fakes({ topicWords })
  const { el } = mountLesson(f.deps)
  click(el, 'Начать урок')
  await flush()
  click(el, 'Закончить')
  await flush()
  click(el, 'Начать урок')
  await flush()
  expect(topicWords).toHaveBeenCalledTimes(1)
  const bodies = talkBodies()
  const last = bodies[bodies.length - 1].messages
  const opener = last[last.length - 1].content
  expect(opener).toContain('Continue lesson 6')
  expect(opener).toContain('menu (меню)')
  expect(last.filter((m: { content: string }) => m.content.includes('of the course')).length).toBe(1)
})

test('a new lesson starts with a clean conversation, and lesson words get their own dictionary section', async () => {
  localStorage.clear()
  stubServer()
  talkReplies = [['Lesson six. [[done 3]]'], ['Lesson seven starts.']]
  const f = fakes({ topicWords: vi.fn(async () => [{ word: 'menu', translation: 'меню' }]) })
  const el = document.createElement('div')
  document.body.appendChild(el)
  const root = createRoot(el)
  act(() => root.render(<Voice profile={profile} deps={f.deps} lesson={cafe} />))
  click(el, 'Начать урок')
  await flush()
  f.finishSpeech()
  await flush()
  act(() => root.render(<Voice profile={profile} deps={f.deps} lesson={LESSONS[6]} />))
  click(el, 'Начать урок')
  await flush()
  const bodies = talkBodies()
  const msgs = bodies[bodies.length - 1].messages
  expect(msgs[0].content).toContain('lesson 7 of the course')
  expect(JSON.stringify(msgs)).not.toContain('Lesson six')
  const saved = JSON.parse(localStorage.getItem('words')!) as { topic?: string }[]
  expect(saved[0].topic).toBe('Урок 6 · В кафе')
})

test('Anna\'s mood tag changes her face and is never shown or spoken', async () => {
  localStorage.clear()
  stubServer()
  talkReplies = [['[happy] Wonderful! ', 'Say it again.']]
  const f = fakes()
  const el = mountVoice(f.deps)
  click(el, 'Начать урок')
  await flush()
  expect(el.querySelector('.face')!.getAttribute('data-mood')).toBe('happy')
  expect(el.textContent).not.toContain('[happy]')
  expect(f.said).toEqual(['Wonderful!', 'Say it again.'])
  expect(f.said.join(' ')).not.toContain('[')
})

test('Anna\'s words light up as she says them, the rest of her line waits dimmed', async () => {
  localStorage.clear()
  stubServer()
  talkReplies = [['Hello there! How are you today?']]
  let frames: FrameRequestCallback[] = []
  const frame = () => { const run = frames; frames = []; run.forEach((cb) => cb(0)) }
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { frames.push(cb); return 1 })
  vi.stubGlobal('cancelAnimationFrame', () => {})
  let playing: { text: string; frac: number } | null = { text: 'How are you today?', frac: 0.6 }
  const f = fakes()
  const make = f.deps.createPlayer
  f.deps.createPlayer = (...a) => ({ ...make(...a), now: () => playing })
  const el = mountVoice(f.deps)
  click(el, 'Начать урок')
  await flush()
  act(() => frame())
  const line = el.querySelector('.line.teacher.last')!
  expect(line.querySelector('.ahead')!.textContent).toBe(' today?')
  expect(line.textContent).toBe('Hello there! How are you today?')
  playing = null
  act(() => frame())
  expect(line.querySelector('.ahead')!.textContent).toBe(' today?')
  f.finishSpeech()
  await wait(350)
  expect(el.querySelector('.line.teacher .ahead')).toBeNull()
  vi.unstubAllGlobals()
})

test('a word with a stock photo shows the photo on the board, with a link to Pixabay', async () => {
  localStorage.clear()
  stubServer()
  talkReplies = [['Our first word is bread. And this is a receipt.']]
  const topicWords = vi.fn(async () => [
    { word: 'bread', translation: 'хлеб', emoji: '🍞', photo: 'https://cdn.pixabay.com/photo/1/bread_150.jpg' },
    { word: 'receipt', translation: 'чек', emoji: '🧾' },
  ])
  const f = fakes({ topicWords })
  const el = mountTopic(f.deps)
  click(el, 'Начать урок')
  await flush()
  const [bread, receipt] = [...el.querySelectorAll('.board-word')]
  const img = bread.querySelector('img')!
  expect(img.getAttribute('src')).toBe('https://cdn.pixabay.com/photo/1/bread_150.jpg')
  expect(bread.textContent).not.toContain('🍞')
  expect(receipt.querySelector('img')).toBeNull()
  expect(receipt.textContent).toContain('🧾')
  const credit = el.querySelector<HTMLAnchorElement>('.board-credit a')!
  expect(credit.href).toBe('https://pixabay.com/')
  // Фото не загрузилось — вместо него эмодзи.
  act(() => { img.dispatchEvent(new Event('error')) })
  expect(bread.querySelector('img')).toBeNull()
  expect(bread.textContent).toContain('🍞')
})

test('a topic lesson starts with a warm-up of old words and saves what was remembered', async () => {
  localStorage.clear()
  const DAY = 86400000
  localStorage.setItem(
    'words',
    JSON.stringify([
      { id: '1', word: 'cashier', translation: 'кассир', box: 2, due: Date.now() - DAY, topic: 'Магазин' },
      { id: '2', word: 'receipt', translation: 'чек', box: 3, due: Date.now() - DAY, topic: 'Магазин' },
      { id: '3', word: 'later', translation: 'позже', box: 2, due: Date.now() + DAY, topic: 'Магазин' },
      { id: '4', word: 'doctor', translation: 'врач', box: 2, due: Date.now() - DAY, topic: 'Здоровье' },
    ]),
  )
  talkReplies = [['Hello! Как сказать «кассир»? '], ['Yes, cashier! [[recall cashier yes]] ', 'And «чек»? ', 'It is receipt. [[recall receipt no]]']]
  stubServer()
  const f = fakes({ topicWords: vi.fn().mockResolvedValue([{ word: 'bread', translation: 'хлеб' }]) })
  const el = document.createElement('div')
  document.body.appendChild(el)
  act(() => createRoot(el).render(<Voice profile={profile} deps={f.deps} topic={shopTopic} />))
  click(el, 'Начать урок')
  await flush()
  const opener = talkBodies()[0].messages[0].content
  expect(opener).toContain('warm-up')
  expect(opener).toContain('«кассир» (cashier)')
  expect(opener).toContain('«чек» (receipt)')
  expect(opener).not.toContain('позже')
  expect(opener).not.toContain('врач') // слово другой темы на этой теме не спрашиваем
  // Новые слова урока в разминку не попадают и на доске ответов разминки нет.
  expect(opener).toContain('bread (хлеб)')
  expect(el.querySelector('.board')!.textContent).not.toContain('cashier')

  f.finishSpeech()
  await wait(350)
  act(() => f.scribe().onCommitted('cashier'))
  await flush()
  expect(el.textContent).toContain('Yes, cashier!')
  expect(el.textContent).not.toContain('recall')
  expect(f.said.join(' ')).not.toContain('recall')
  const ws = JSON.parse(localStorage.getItem('words')!) as { word: string; box: number; due: number }[]
  const cashier = ws.find((w) => w.word === 'cashier')!
  const receipt = ws.find((w) => w.word === 'receipt')!
  expect(cashier.box).toBe(3)
  expect(cashier.due).toBeGreaterThan(Date.now() + 2 * DAY)
  expect(receipt.box).toBe(1)
  expect(ws.find((w) => w.word === 'later')!.box).toBe(2)
})

test('«Повторить медленнее» repeats Anna\'s last line slowly and then listens again', async () => {
  talkReplies = [['Hello! ', 'How are you?']]
  stubServer()
  const slow: string[] = []
  const f = fakes()
  const base = f.deps.createPlayer
  f.deps.createPlayer = (ctx, fa, e) => {
    const p = base(ctx, fa, e)
    const say = p.say
    p.say = (t: string, o?: { slow?: boolean }) => { if (o?.slow) slow.push(t); else say(t) }
    return p
  }
  const el = mountVoice(f.deps)
  expect(el.textContent).not.toContain('Повторить медленнее')
  click(el, 'Начать урок')
  await flush()
  // Пока Анна говорит, кнопки нет.
  expect(el.textContent).not.toContain('Повторить медленнее')
  f.finishSpeech()
  await wait(350)
  expect(f.mic.muted).toBe(false)
  click(el, 'Повторить медленнее')
  expect(slow).toEqual(['Hello! How are you?'])
  expect(f.mic.muted).toBe(true)
  expect(talkBodies()).toHaveLength(1) // Анну заново не спрашиваем
  f.finishSpeech()
  await wait(350)
  expect(f.mic.muted).toBe(false)
  expect(el.textContent).toContain('Говорите')
})

test('a phrase said fully in Russian is not crossed out: the card shows it in English', async () => {
  talkReplies = [['Привет! How are you?'], ['Хорошо, давайте просто поговорим. What did you do today?']]
  stubServer(JSON.stringify({ correction: { fixed: 'I want to just talk with you in English.', explanation: 'Так это звучит по-английски.' } }))
  const f = fakes()
  const el = mountVoice(f.deps)
  click(el, 'Начать урок')
  await flush()
  f.finishSpeech()
  await wait(350)
  act(() => f.scribe().onCommitted('Я хочу с тобой просто разговаривать на английском'))
  await flush()
  const me = [...el.querySelectorAll('.line.me')].at(-1)!
  expect(me.querySelector('del')).toBeNull()
  expect(me.textContent).toContain('Я хочу с тобой просто разговаривать')
  expect(el.textContent).toContain('По-английски')
  expect(el.textContent).not.toContain('Лучше сказать')
  expect(el.textContent).toContain('I want to just talk with you in English.')
})

test('a topic lesson on a new topic has no warm-up with words from other topics', async () => {
  localStorage.clear()
  localStorage.setItem('words', JSON.stringify([{ id: '1', word: 'shop', translation: 'магазин', box: 2, due: 0, topic: 'В магазине' }]))
  stubServer()
  const f = fakes({ topicWords: vi.fn().mockResolvedValue([{ word: 'book', translation: 'книга' }]) })
  const reading = { id: 'my-reading', ru: 'чтение', en: 'чтение', icon: 'chat' as const, tone: 'gray' }
  const el = document.createElement('div')
  document.body.appendChild(el)
  act(() => createRoot(el).render(<Voice profile={profile} deps={f.deps} topic={reading} />))
  click(el, 'Начать урок')
  await flush()
  const opener = talkBodies()[0].messages[0].content
  expect(opener).not.toContain('магазин')
  expect(opener).not.toContain('warm-up')
  expect(opener).toContain('book (книга)')
})

test('a course lesson warms up with words from earlier lessons and says so', async () => {
  localStorage.clear()
  localStorage.setItem('words', JSON.stringify([{ id: '1', word: 'shop', translation: 'магазин', box: 2, due: 0, topic: 'В магазине' }]))
  stubServer()
  const f = fakes({ topicWords: vi.fn().mockResolvedValue([]) })
  const lesson = LESSONS.find((l) => !l.review)!
  const el = document.createElement('div')
  document.body.appendChild(el)
  act(() => createRoot(el).render(<Voice profile={profile} deps={f.deps} lesson={lesson} />))
  click(el, 'Начать урок')
  await flush()
  const opener = talkBodies()[0].messages[0].content
  expect(opener).toContain('«магазин» (shop)')
  expect(opener).toContain('earlier lessons')
})

test('after the lesson a short summary shows what went well and one correction, which is saved to «Мои ошибки»', async () => {
  localStorage.clear()
  talkReplies = [['Hello! What do you like?'], ['Nice! ', 'And what else?']]
  stubServer(JSON.stringify({ correction: { fixed: 'I like coffee.', explanation: 'После I — like.' } }))
  const f = fakes()
  const el = mountVoice(f.deps)
  click(el, 'Начать урок')
  await flush()
  f.finishSpeech()
  await wait(350)
  act(() => f.scribe().onCommitted('I likes coffee'))
  await flush()
  click(el, 'Закончить')
  const card = el.querySelector('.lesson-summary')!
  expect(card.textContent).toContain('Итог урока')
  expect(card.textContent).toContain('Фраз по-английски: 1, без ошибок: 0')
  expect(card.textContent).toContain('I like coffee.')
  expect(JSON.parse(localStorage.getItem('mistakes')!)[0]).toMatchObject({ said: 'I likes coffee', fixed: 'I like coffee.' })
})

test('a scene shows the task, sends the role-play opener and asks for no new words', async () => {
  localStorage.clear()
  localStorage.setItem('words', JSON.stringify([{ id: '1', word: 'tea', translation: 'чай', box: 2, due: 0, topic: 'В кафе' }]))
  stubServer()
  const topicWords = vi.fn().mockResolvedValue([{ word: 'menu', translation: 'меню' }])
  const f = fakes({ topicWords })
  const scene = SCENES[0]
  const el = document.createElement('div')
  document.body.appendChild(el)
  act(() => createRoot(el).render(<Voice profile={profile} deps={f.deps} topic={scene} />))
  expect(el.textContent).toContain('Сценка:')
  expect(el.textContent).toContain('Задание: Закажите кофе')
  click(el, 'Начать урок')
  await flush()
  const opener = talkBodies()[0].messages[0].content
  expect(opener).toContain('role-play')
  expect(opener).toContain('a friendly waiter')
  expect(opener).not.toContain('чай') // без разминки
  expect(topicWords).not.toHaveBeenCalled()
})

test('a finished voice lesson is saved to history and can be opened from the empty lesson screen', async () => {
  localStorage.clear()
  talkReplies = [['Hello! How are you?'], ['Good! ', 'What did you do today?']]
  stubServer()
  const f = fakes()
  const el = mountVoice(f.deps)
  click(el, 'Начать урок')
  await flush()
  f.finishSpeech()
  await wait(350)
  act(() => f.scribe().onCommitted('I am fine'))
  await flush()
  click(el, 'Закончить')
  const h = JSON.parse(localStorage.getItem('history')!)
  expect(h[0].title).toBe('Свободный разговор')
  expect(h[0].lines.map((l: { text: string }) => l.text)).toContain('I am fine')
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  click(el, 'Новый урок')
  click(el, 'Прошлые уроки')
  expect(el.textContent).toContain('Прошлые уроки')
  expect(el.textContent).toContain('Свободный разговор')
})

const bookInfo = {
  part: 'lesson' as const,
  page: 171,
  words: [{ word: '불고기', translation: 'пулькоги' }, { word: '맛있다', translation: 'вкусный' }],
  grammar: [{ form: '-고 싶다', ru: 'хочу.', example: '먹고 싶어요.', exampleRu: 'Хочу есть.' }],
  sound: 'Связывание (연음)',
  culture: '',
  dialogue: [{ who: 'Ольга', ko: '불고기 주세요.', ru: 'Пулькоги, пожалуйста.' }],
}
const bookLesson = { id: 'kb08', n: 8, section: 'Уроки учебника', ru: 'Еда', en: 'Food', goal: 'Научимся заказывать еду', pattern: '불고기 주세요.', scene: 'You are a waiter.', book: bookInfo }

test('a textbook lesson teaches the book words (no AI word search), saves the new ones and shows the page', async () => {
  localStorage.clear()
  localStorage.setItem('words', JSON.stringify([{ id: '1', word: '맛있다', translation: 'вкусный', box: 1, due: 0 }]))
  stubServer()
  const topicWords = vi.fn(async () => [])
  const f = fakes({ topicWords })
  const { el } = mountLesson(f.deps, bookLesson)
  expect(el.textContent).toContain('Учебник, урок 8 · Еда')
  expect(el.textContent).toContain('(стр. 171)')
  const rules = el.querySelector('details.rules')!
  expect(rules.textContent).toContain('Грамматика урока')
  expect(rules.textContent).toContain('1 правило')
  expect(rules.textContent).toContain('-고 싶다')
  expect(rules.textContent).toContain('Хочу есть.')
  click(el, 'Начать урок')
  await flush()
  expect(topicWords).not.toHaveBeenCalled()
  const opener = talkBodies()[0].messages[0].content
  expect(opener).toContain('불고기 (пулькоги), 맛있다 (вкусный)')
  const saved = JSON.parse(localStorage.getItem('words')!) as { word: string; topic?: string }[]
  expect(saved.map((w) => [w.word, w.topic])).toEqual([['맛있다', undefined], ['불고기', 'Учебник, урок 8 · Еда']])
})

test('an alphabet lesson shows the letters but does not put them into the dictionary', async () => {
  localStorage.clear()
  stubServer()
  const topicWords = vi.fn(async () => [])
  const f = fakes({ topicWords })
  const abc = { ...bookLesson, id: 'ka1', n: 1, ru: 'Гласные', en: 'Hangul: vowels', book: { ...bookInfo, part: 'abc' as const, page: 19, words: [{ word: 'ㅏ', translation: 'а' }] } }
  const { el } = mountLesson(f.deps, abc)
  expect(el.textContent).toContain('Азбука 1 · Гласные')
  click(el, 'Начать урок')
  await flush()
  expect(topicWords).not.toHaveBeenCalled()
  expect(talkBodies()[0].messages[0].content).toContain('ㅏ (а)')
  expect(el.querySelector('.board')!.textContent).toContain('ㅏ')
  expect(el.querySelector('details.rules')).toBeNull()
  expect(localStorage.getItem('words')).toBeNull()
})

test('during a lesson with many words the board shows only the last two, and all of them on request', async () => {
  const words = ['bread', 'receipt', 'milk', 'price', 'cashier'].map((word) => ({ word, translation: `ru-${word}` }))
  const el = document.createElement('div')
  document.body.appendChild(el)
  act(() => createRoot(el).render(<Board words={words} heard={new Set(['bread', 'receipt', 'milk', 'price'])} current={new Set(['price'])} recent={recentWords(words, ['bread, milk', 'receipt', 'What price?'], RECENT)} done={false} />))
  const shown = () => [...el.querySelectorAll('.board-en')].map((x) => x.textContent)
  expect(shown()).toEqual(['price', 'receipt'])
  expect(el.textContent).toContain('4 из 5')
  click(el, 'Все слова')
  expect(shown()).toEqual(['bread', 'receipt', 'milk', 'price'])
  click(el, 'Свернуть')
  expect(shown()).toHaveLength(2)
})

test('a scene after another conversation starts from its beginning and keeps the previous talk in history', async () => {
  localStorage.clear()
  talkReplies = [['Hello!'], ['Good!'], ['Welcome to the cafe!']]
  stubServer()
  const f = fakes()
  const el = document.createElement('div')
  document.body.appendChild(el)
  const root = createRoot(el)
  act(() => root.render(<Voice profile={profile} deps={f.deps} />))
  click(el, 'Начать урок')
  await flush()
  f.finishSpeech()
  await wait(350)
  act(() => f.scribe().onCommitted('I am fine'))
  await flush()
  click(el, 'Закончить')
  act(() => root.render(<Voice profile={profile} deps={f.deps} topic={SCENES[0]} />))
  click(el, 'Начать урок')
  await flush()
  const opener = talkBodies().at(-1)!.messages
  expect(opener).toHaveLength(1)
  expect(opener[0].content).toContain('The student has chosen a role-play')
  expect(el.textContent).not.toContain('I am fine')
  const h = JSON.parse(localStorage.getItem('history')!) as { title: string }[]
  expect(h.map((x) => x.title)).toEqual(['Свободный разговор'])
})

test('a correction that arrives after «Закончить» gets into the summary and the history', async () => {
  localStorage.clear()
  talkReplies = [['Hello!'], ['Good!']]
  stubServer()
  const base = globalThis.fetch
  let release = () => {}
  const gate = new Promise<void>((r) => { release = r })
  vi.stubGlobal('fetch', vi.fn(async (...a: Parameters<typeof fetch>) => {
    if (!String(a[0]).includes('/api/check')) return base(...a)
    await gate
    return new Response(JSON.stringify({ raw: JSON.stringify({ correction: { fixed: 'I like coffee', explanation: 'I — like' } }) }))
  }))
  const f = fakes()
  const el = mountVoice(f.deps)
  click(el, 'Начать урок')
  await flush()
  f.finishSpeech()
  await wait(350)
  act(() => f.scribe().onCommitted('I likes coffee'))
  await flush()
  click(el, 'Закончить')
  expect(el.querySelector('.lesson-summary')!.textContent).not.toContain('Ошибок не было')
  release()
  await flush()
  expect(el.querySelector('.lesson-summary')!.textContent).toContain('I like coffee')
  expect(localStorage.getItem('history')).toContain('"fixed":"I like coffee"')
})

test('a lesson warm-up never asks for starter words that were not taught', async () => {
  localStorage.clear()
  localStorage.setItem('words', JSON.stringify([
    { id: '1', word: 'house', translation: 'дом', box: 1, due: 0 },
    { id: '2', word: 'milk', translation: 'молоко', box: 1, due: 1, topic: 'Еда' },
  ]))
  stubServer()
  const f = fakes({ topicWords: vi.fn().mockResolvedValue([]) })
  const el = document.createElement('div')
  document.body.appendChild(el)
  const l = LESSONS[1]
  act(() => createRoot(el).render(<Voice profile={profile} deps={f.deps} lesson={l} />))
  click(el, 'Начать урок')
  await flush()
  const opener = talkBodies()[0].messages[0].content
  expect(opener).toContain('milk')
  expect(opener).not.toContain('house')
})
