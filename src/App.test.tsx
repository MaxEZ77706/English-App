// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, expect, test } from 'vitest'
import App from './App'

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

test('flow: code -> onboarding -> tabs', () => {
  const el = mount()
  expect(el.textContent).toContain('Код доступа')
  type(el.querySelector('input')!, 'secret')
  click(el.querySelector('button[type=submit]')!)
  expect(localStorage.getItem('code')).toBe('"secret"')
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
  click([...el.querySelectorAll('button')].find((b) => b.textContent === 'Сменить код доступа')!)
  expect(el.textContent).toContain('Код доступа')
})

test('corrupt storage -> fresh user', () => {
  localStorage.setItem('code', '{bad')
  const el = mount()
  expect(el.textContent).toContain('Код доступа')
})
