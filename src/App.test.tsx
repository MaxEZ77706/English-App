// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, expect, test, vi } from 'vitest'
import App from './App'

// В jsdom нет микрофона: делаем вид, что он есть, чтобы видеть экран урока.
vi.mock('./lib/teacher/mic', async (orig) => ({ ...(await orig<object>()), micSupported: () => true }))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function mount() {
  const el = document.createElement('div')
  document.body.appendChild(el)
  act(() => createRoot(el).render(<App />))
  return el
}
const click = (el: Element) => act(() => (el as HTMLElement).click())
function type(input: HTMLInputElement, v: string) {
  act(() => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    set.call(input, v)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

beforeEach(() => {
  localStorage.clear()
  document.body.innerHTML = ''
})

test('flow: no access code, straight to onboarding -> tabs', () => {
  const el = mount()
  expect(el.textContent).not.toContain('Код доступа')
  expect(el.textContent).toContain('Давайте познакомимся')

  const submit = el.querySelector('button[type=submit]') as HTMLButtonElement
  expect(submit.disabled).toBe(true)
  type(el.querySelector('#age')!, '3')
  click(el.querySelector('input[value=A2]')!)
  click(submit)
  expect(el.textContent).toContain('от 5 до 120')

  type(el.querySelector('#age')!, '62')
  click(el.querySelector('button[type=submit]')!)
  expect(JSON.parse(localStorage.getItem('profile')!)).toEqual({ age: 62, level: 'A2' })
  expect(el.textContent).toContain('Здравствуйте! Напишите')

  click([...el.querySelectorAll('.tab')].find((b) => b.textContent === 'Профиль')!)
  expect(el.textContent).not.toContain('Сменить код доступа')
})

test('an old saved access code is ignored and the app opens', () => {
  localStorage.setItem('code', '"old"')
  localStorage.setItem('profile', JSON.stringify({ age: 62, level: 'A2' }))
  localStorage.setItem('seeded', 'true')
  const el = mount()
  expect(el.textContent).not.toContain('Код доступа')
  expect(el.querySelector('.tabbar')).not.toBeNull()
})

test('corrupt storage -> fresh user', () => {
  localStorage.setItem('profile', '{bad')
  const el = mount()
  expect(el.textContent).toContain('Давайте познакомимся')
})

test('starting the next lesson from home opens it in the voice tab; free talk clears it', () => {
  localStorage.setItem('profile', JSON.stringify({ age: 62, level: 'A2' }))
  localStorage.setItem('seeded', 'true')
  const el = mount()
  const btn = (t: string) => [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(t))!
  click(btn('Начать урок'))
  const voice = el.querySelector('.with-tabs > div:nth-child(2)')!
  expect(voice.hasAttribute('hidden')).toBe(false)
  expect(voice.textContent).toContain('Урок 1 · Знакомство')
  click([...el.querySelectorAll('.tab')].find((b) => b.textContent === 'Главная')!)
  click(btn('Поговорить с Анной'))
  expect(voice.textContent).not.toContain('Урок 1 ·')
})

test('first start: choosing Korean gives lessons with Sora and its own progress', () => {
  const el = mount()
  click(el.querySelector('input[name=lang][value=ko]')!)
  expect(el.textContent).toContain('Ваш уровень корейского')
  type(el.querySelector('#age')!, '64')
  click(el.querySelector('input[value=A1]')!)
  act(() => (el.querySelector('form') as HTMLFormElement).requestSubmit())
  expect(JSON.parse(localStorage.getItem('profile:ko')!)).toEqual({ age: 64, level: 'A1' })
  expect(localStorage.getItem('profile')).toBeNull()
  expect(el.textContent).toContain('Поговорить с Сорой')
  expect(localStorage.getItem('target')).toBe('"ko"')
})
