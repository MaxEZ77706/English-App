import { expect, test } from 'vitest'
import { lessonSummary } from './summary'

test('the summary counts English phrases, clean ones, and picks one correction to remember', () => {
  const s = lessonSummary(
    [
      { role: 'user', text: 'hidden opener', hidden: true },
      { role: 'assistant', text: 'Hi!' },
      { role: 'user', text: 'I like tea', correction: null },
      { role: 'user', text: 'Я не знаю', correction: { fixed: 'I don’t know.', explanation: 'перевод' } },
      { role: 'user', text: 'He go to shop', correction: { fixed: 'He goes to the shop.', explanation: 'he — goes' } },
      { role: 'user', text: 'I went home', correction: null },
    ],
    4,
  )
  expect(s).toEqual({
    phrases: 3, // русская фраза не в счёт
    clean: 2,
    words: 4,
    main: { said: 'He go to shop', fixed: 'He goes to the shop.', explanation: 'he — goes' },
  })
})

test('no summary when the student said nothing', () => {
  expect(lessonSummary([{ role: 'assistant', text: 'Hi!' }], 0)).toBeNull()
})

test('a phrase that has not been checked yet is not called clean', () => {
  const s = lessonSummary([{ role: 'user', text: 'I has a cat' }, { role: 'user', text: 'I like tea', correction: null }], 0)
  expect(s).toMatchObject({ phrases: 2, clean: 1 })
})
