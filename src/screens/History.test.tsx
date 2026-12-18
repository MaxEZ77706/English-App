// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, expect, test, vi } from 'vitest'
import { saveLesson } from '../lib/history'
import History from './History'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const btn = (el: HTMLElement, t: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(t))!

beforeEach(() => localStorage.clear())

test('past lessons open as a conversation where Anna’s lines can be heard again', () => {
  saveLesson({
    id: 'a',
    at: new Date(2026, 11, 18, 19, 5).getTime(),
    title: 'Сценка: В кафе',
    lines: [
      { role: 'assistant', text: 'What would you like?' },
      { role: 'user', text: 'I want a tea', fixed: 'I’d like a tea, please.' },
    ],
  })
  const say = vi.fn()
  const el = document.createElement('div')
  document.body.appendChild(el)
  act(() => createRoot(el).render(<History onClose={() => {}} say={say} />))
  expect(el.textContent).toContain('18 декабря')
  act(() => btn(el, 'Сценка: В кафе').click())
  expect(el.textContent).toContain('I want a tea')
  expect(el.textContent).toContain('I’d like a tea, please.')
  act(() => btn(el, 'Прослушать').click())
  expect(say).toHaveBeenCalledWith('What would you like?')
})
