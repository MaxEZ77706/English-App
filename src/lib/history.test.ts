import { beforeEach, expect, test } from 'vitest'
import { loadHistory, saveLesson } from './history'

beforeEach(() => localStorage.clear())
const lesson = (id: string, at: number) => ({ id, at, title: 'Свободный разговор', lines: [{ role: 'user' as const, text: 'Hi' }] })

test('newest lessons first; the same conversation is updated, not duplicated; only 20 kept', () => {
  saveLesson(lesson('a', 1))
  saveLesson(lesson('b', 2))
  saveLesson({ ...lesson('a', 3), lines: [{ role: 'user', text: 'Hi again' }] })
  const h = loadHistory()
  expect(h.map((x) => x.id)).toEqual(['a', 'b'])
  expect(h[0].lines[0].text).toBe('Hi again')
  for (let i = 0; i < 25; i++) saveLesson(lesson(`x${i}`, 10 + i))
  expect(loadHistory()).toHaveLength(20)
})
