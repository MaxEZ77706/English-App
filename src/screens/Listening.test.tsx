// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import { DIALOGUES } from '../data/dialogues'
import Listening from './Listening'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const btn = (el: HTMLElement, t: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(t))!
const click = (el: HTMLElement, t: string) => act(() => btn(el, t).click())

test('each line is heard first; text and translation only on request; a question at the end', () => {
  const d = DIALOGUES[0]
  const say = vi.fn()
  const onClose = vi.fn()
  const el = document.createElement('div')
  document.body.appendChild(el)
  act(() => createRoot(el).render(<Listening dialogue={d} onClose={onClose} say={say} />))
  expect(el.textContent).toContain(`Реплика 1 из ${d.lines.length}`)
  expect(el.textContent).not.toContain(d.lines[0].en)
  click(el, 'Прослушать')
  expect(say).toHaveBeenLastCalledWith(d.lines[0].en)
  click(el, 'Медленнее')
  expect(say).toHaveBeenLastCalledWith(d.lines[0].en, { slow: true })
  click(el, 'Показать текст')
  expect(el.textContent).toContain(d.lines[0].en)
  expect(el.textContent).toContain(d.lines[0].ru)
  click(el, 'Дальше')
  expect(say).toHaveBeenLastCalledWith(d.lines[1].en) // следующая реплика звучит сама
  expect(el.textContent).not.toContain(d.lines[1].en)
  for (let i = 1; i < d.lines.length; i++) click(el, 'Дальше')
  expect(el.textContent).toContain(d.question.ru)
  const wrong = d.question.options.findIndex((_, i) => i !== d.question.answer)
  click(el, d.question.options[wrong])
  expect(el.textContent).toContain(`Правильный ответ: ${d.question.options[d.question.answer]}`)
  click(el, 'Готово')
  expect(onClose).toHaveBeenCalled()
})

test('every dialogue has a valid answer', () => {
  for (const d of DIALOGUES) expect(d.question.options[d.question.answer]).toBeTruthy()
})
