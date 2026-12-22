// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, expect, test, vi } from 'vitest'
import { exercisesFor } from '../data/ko/practice'
import { BOOK_LESSONS } from '../data/ko/book'
import BookRules from './BookRules'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
beforeEach(() => {
  localStorage.clear()
  document.body.innerHTML = ''
})

const rule = BOOK_LESSONS[2].book!.grammar[1] // 을/를
function mount(practice = true) {
  const el = document.createElement('div')
  document.body.appendChild(el)
  act(() => createRoot(el).render(<BookRules grammar={[rule]} onAsk={vi.fn()} practice={practice} />))
  return el
}
const btn = (el: HTMLElement, t: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === t)!
const click = (b: HTMLElement) => act(() => b.click())
const answer = (el: HTMLElement, right: boolean) => {
  const x = exercisesFor('을/를').find((e) => e.ko === el.querySelector('.practice-q')!.textContent)!
  click([...el.querySelectorAll<HTMLElement>('.practice-option')].find((b) => (b.firstChild!.textContent === x.options[0]) === right)!)
  return x
}

test('practice: a mistake is explained, comes back at the end, and the first-try score is saved', () => {
  const el = mount()
  click(btn(el, 'Потренироваться'))
  expect(el.textContent).toContain('Задание 1 из 4')
  const missed = answer(el, false)
  expect(el.querySelector('.practice-why')!.textContent).toContain(`Правильно: ${missed.options[0]}.`)
  expect(el.querySelector('.practice-why')!.textContent).toContain(missed.why)
  for (let i = 0; i < 3; i++) {
    click(btn(el, 'Дальше'))
    answer(el, true)
    expect(el.querySelector('.practice-why')!.textContent).toContain('Верно.')
  }
  click(btn(el, 'Дальше'))
  expect(el.textContent).toContain('Повторим ещё раз')
  expect(answer(el, true).ko).toBe(missed.ko)
  click(btn(el, 'Готово'))
  expect(el.querySelector('.practice')).toBeNull()
  expect(el.textContent).toContain('Верно 3 из 4')
  expect(JSON.parse(Object.entries(localStorage).find(([k]) => k.startsWith('practice'))![1])['을/를'].right).toBe(3)
})

test('no practice button while the voice lesson is running', () => {
  expect(btn(mount(false), 'Потренироваться')).toBeUndefined()
})
