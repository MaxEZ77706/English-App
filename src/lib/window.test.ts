import { expect, test } from 'vitest'
import { chatRule, chatStart, lessonPlan, lessonResume, lessonStart, sceneStart } from './prompt'
import { BOOK_LESSONS } from '../data/ko/book'
import { SCENES } from '../data/scenes'
import { MAX_MESSAGES, MAX_TOTAL_CHARS, OMITTED, trimHistory } from './window'

type M = { role: 'user' | 'assistant'; content: string }
const l = BOOK_LESSONS[2]
const plan = lessonPlan(l, l.book!.words)
const turns = (n: number, size = 10): M[] =>
  Array.from({ length: n }, (_, i) => ({ role: i % 2 ? 'user' : 'assistant', content: `${i}`.padEnd(size, '.') }))
const size = (xs: M[]) => xs.reduce((n, m) => n + m.content.length, 0)

test('a short conversation is sent as is', () => {
  const h: M[] = [{ role: 'user', content: plan }, ...turns(10)]
  expect(trimHistory(h)).toEqual(h)
})

test('the lesson plan stays however long the lesson is, and the latest turns are kept', () => {
  for (const all of [turns(200), turns(100, 900)]) {
    const kept = trimHistory([{ role: 'user', content: plan }, ...all])
    expect(kept[0].content).toBe(`${plan}\n${OMITTED}`)
    expect(kept[1].role).toBe('assistant')
    expect(kept.at(-1)).toEqual(all.at(-1))
    expect(kept.length).toBeLessThanOrEqual(MAX_MESSAGES)
    expect(size(kept)).toBeLessThanOrEqual(MAX_TOTAL_CHARS)
    // Сервер обрезает ещё раз: ничего не меняется.
    expect(trimHistory(kept)).toEqual(kept)
  }
})

test('after a break the plan is still the lesson plan, not «the student is back»', () => {
  const h: M[] = [{ role: 'user', content: plan }, ...turns(60), { role: 'user', content: lessonResume(l, []) }, ...turns(60)]
  expect(trimHistory(h)[0].content).toContain('Grammar first')
})

test('every kind of opening message is kept; a new topic replaces the old one', () => {
  const openers = [lessonStart(undefined, [], []), lessonStart('Food', [], []), sceneStart(SCENES[0].scene!, false), chatStart('Food'), chatRule(l.book!.grammar[0])]
  for (const o of openers) {
    const kept = trimHistory([{ role: 'user', content: plan }, ...turns(20), { role: 'user', content: o }, ...turns(80)])
    expect(kept[0].content.startsWith(o), o.slice(0, 60)).toBe(true)
  }
})
