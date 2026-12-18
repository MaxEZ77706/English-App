import { beforeEach, expect, test } from 'vitest'
import { addMistake, dueMistakes, loadMistakes, reviewMistake } from './mistakes'

const DAY = 86_400_000
beforeEach(() => localStorage.clear())

test('a corrected English phrase is saved once and is due right away', () => {
  addMistake('I likes coffee', 'I like coffee.', 'После I — like.', 1000)
  addMistake('i likes coffee!', 'I like coffee', 'Повтор', 2000) // та же исправленная фраза
  const ms = loadMistakes()
  expect(ms).toHaveLength(1)
  expect(ms[0]).toMatchObject({ said: 'I likes coffee', fixed: 'I like coffee.', box: 1 })
  expect(dueMistakes(ms, 1000)).toHaveLength(1)
})

test('a phrase said in Russian or already right is not a mistake', () => {
  addMistake('Я хочу кофе', 'I want coffee.', 'Перевод', 0)
  addMistake('I want coffee', 'I want coffee.', 'Всё верно', 0)
  expect(loadMistakes()).toHaveLength(0)
})

test('reviewing moves the phrase like a word: remembered goes later, forgotten comes back tomorrow at the latest', () => {
  addMistake('He go home', 'He goes home.', 'he — goes', 0)
  const id = loadMistakes()[0].id
  reviewMistake(id, true, 0)
  expect(loadMistakes()[0]).toMatchObject({ box: 2, due: DAY })
  reviewMistake(id, false, 0)
  expect(loadMistakes()[0]).toMatchObject({ box: 1, due: 0 })
})

test('only the last 100 mistakes are kept', () => {
  for (let i = 0; i < 105; i++) addMistake(`I has ${i} cats`, `I have ${i} cats.`, '', i)
  const ms = loadMistakes()
  expect(ms).toHaveLength(100)
  expect(ms[0].fixed).toBe('I have 5 cats.')
})
