// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import Voice from './Voice'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const profile = { age: 60, level: 'A2' as const }
const wait = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)) })
const flush = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)) })

type FakeRec = {
  onresult: ((e: unknown) => void) | null
  onerror: ((e: unknown) => void) | null
  onend: (() => void) | null
  started: boolean
  aborted: boolean
}
let recs: FakeRec[] = []
let spoken: { text: string; onend: (() => void) | null }[] = []
let cancels = 0

function installSpeech() {
  recs = []
  spoken = []
  cancels = 0
  class Rec {
    lang = ''
    interimResults = false
    continuous = false
    maxAlternatives = 1
    onresult: FakeRec['onresult'] = null
    onerror: FakeRec['onerror'] = null
    onend: FakeRec['onend'] = null
    started = false
    aborted = false
    constructor() { recs.push(this) }
    start() { this.started = true }
    abort() { this.aborted = true }
  }
  class Utter {
    text: string
    lang = ''
    rate = 1
    voice: unknown = null
    onend: (() => void) | null = null
    onerror: (() => void) | null = null
    constructor(t: string) { this.text = t }
  }
  vi.stubGlobal('webkitSpeechRecognition', Rec)
  vi.stubGlobal('SpeechSynthesisUtterance', Utter)
  vi.stubGlobal('speechSynthesis', {
    speak: (u: Utter) => spoken.push(u),
    cancel: () => { cancels++ },
    getVoices: () => [],
  })
}

// Пользователь сказал фразу и замолчал.
function say(text: string) {
  const r = recs[recs.length - 1]
  const result = Object.assign([{ transcript: text }], { isFinal: true })
  act(() => {
    r.onresult!({ results: [result] })
    r.onend!()
  })
}

function streamRes(parts: string[]) {
  const enc = new TextEncoder()
  return new Response(new ReadableStream({ start(c) { parts.forEach((p) => c.enqueue(enc.encode(p))); c.close() } }))
}

function mountVoice(onBadCode = vi.fn()) {
  const el = document.createElement('div')
  document.body.appendChild(el)
  act(() => createRoot(el).render(<Voice profile={profile} code="c" onBadCode={onBadCode} />))
  return el
}
const click = (el: HTMLElement, label: string) =>
  act(() => [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(label))!.click())

beforeEach(() => {
  document.body.innerHTML = ''
  installSpeech()
})
afterEach(() => vi.unstubAllGlobals())

test('without speech recognition it explains that voice mode needs Chrome on Android', () => {
  vi.stubGlobal('webkitSpeechRecognition', undefined)
  const el = mountVoice()
  expect(el.textContent).toContain('Голосовой режим работает в Chrome на Android')
})

test('full turn: hear phrase, show correction, speak reply by sentences, listen again', async () => {
  const fetchMock = vi.fn(async (url: string) =>
    url === '/api/check'
      ? new Response(JSON.stringify({ raw: JSON.stringify({ correction: { fixed: 'Yesterday I went to the shop.', explanation: 'Прошедшее время: went.' } }) }))
      : streamRes(['Oh nice! What did ', 'you buy?']),
  )
  vi.stubGlobal('fetch', fetchMock)
  const el = mountVoice()
  click(el, 'Начать разговор')
  expect(recs).toHaveLength(1)
  expect(el.textContent).toContain('Слушаю')

  say('yesterday I go to shop')
  await flush()

  expect(el.textContent).toContain('yesterday I go to shop')
  expect(el.textContent).toContain('Yesterday I went to the shop.')
  expect(el.textContent).toContain('Oh nice! What did you buy?')
  expect(spoken.map((u) => u.text)).toEqual(['Oh nice!', 'What did you buy?'])
  const talkBody = JSON.parse((fetchMock.mock.calls.find((c) => c[0] === '/api/talk') as unknown as [string, RequestInit])[1].body as string)
  expect(talkBody.messages).toEqual([{ role: 'user', content: 'yesterday I go to shop' }])

  // Пока ИИ говорит, микрофон не включается.
  expect(recs).toHaveLength(1)
  expect(el.textContent).toContain('Говорю')
  act(() => spoken.forEach((u) => u.onend!()))
  expect(recs).toHaveLength(1) // небольшая пауза, чтобы микрофон не услышал хвост фразы
  await wait(400)
  expect(recs).toHaveLength(2)
  expect(el.textContent).toContain('Слушаю')
})

test('if speech never reports the end, the mic still comes back', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    url === '/api/check' ? new Response(JSON.stringify({ raw: '{"correction":null}' })) : streamRes(['Hi! How are you?']),
  ))
  const el = mountVoice()
  click(el, 'Начать разговор')
  say('hello')
  await flush()
  expect(el.textContent).toContain('Говорю')
  await wait(1700) // onend не пришёл; сторож считает речь законченной
  expect(recs).toHaveLength(2)
})

test('interrupt stops speech and listens again; finish stops everything', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    url === '/api/check' ? new Response(JSON.stringify({ raw: '{"correction":null}' })) : streamRes(['Hello there. How are you?']),
  ))
  const el = mountVoice()
  click(el, 'Начать разговор')
  say('hello')
  await flush()
  expect(el.textContent).toContain('Говорю')
  click(el, 'Перебить')
  expect(cancels).toBeGreaterThan(0)
  await wait(400)
  expect(recs).toHaveLength(2)
  // Старые фразы, договорённые после «Перебить», не включают микрофон ещё раз.
  act(() => spoken.forEach((u) => u.onend!()))
  expect(recs).toHaveLength(2)

  click(el, 'Закончить')
  expect(recs[1].aborted).toBe(true)
  expect(el.textContent).toContain('Начать разговор')
})

test('silence keeps listening; a 401 sends the user back to the code screen', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })))
  const onBadCode = vi.fn()
  const el = mountVoice(onBadCode)
  click(el, 'Начать разговор')
  act(() => recs[0].onend!()) // тишина
  expect(recs).toHaveLength(2)
  say('hello')
  await flush()
  expect(onBadCode).toHaveBeenCalled()
  expect(el.textContent).toContain('Начать разговор')
})

test('daily limit is explained and the conversation stops', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 429 })))
  const el = mountVoice()
  click(el, 'Начать разговор')
  say('hello')
  await flush()
  expect(el.textContent).toContain('лимит разговоров исчерпан')
  expect(el.textContent).toContain('Начать разговор')
})

test('microphone permission denied is explained', () => {
  const el = mountVoice()
  click(el, 'Начать разговор')
  act(() => {
    recs[0].onerror!({ error: 'not-allowed' })
    recs[0].onend!()
  })
  expect(el.textContent).toContain('доступ к микрофону')
})

test('a microphone failure stops with a message instead of restarting in a loop', () => {
  const el = mountVoice()
  click(el, 'Начать разговор')
  act(() => {
    recs[0].onerror!({ error: 'audio-capture' })
    recs[0].onend!()
  })
  expect(recs).toHaveLength(1)
  expect(el.textContent).toContain('Микрофон сейчас занят')
})

test('hiding the app stops the conversation', () => {
  const el = mountVoice()
  click(el, 'Начать разговор')
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
  act(() => document.dispatchEvent(new Event('visibilitychange')))
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
  expect(recs[0].aborted).toBe(true)
  expect(el.textContent).toContain('экран погас')
})

test('finishing while the AI is thinking removes the empty bubble', async () => {
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
  const el = mountVoice()
  click(el, 'Начать разговор')
  say('hello')
  await flush()
  expect(el.querySelector('.typing')).not.toBeNull()
  click(el, 'Закончить')
  expect(el.querySelector('.typing')).toBeNull()
  expect(el.textContent).toContain('hello')
})
