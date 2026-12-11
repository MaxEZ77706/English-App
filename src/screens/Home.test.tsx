// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, expect, test, vi } from 'vitest'
import { loadTopics } from '../lib/storage'
import Home from './Home'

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
