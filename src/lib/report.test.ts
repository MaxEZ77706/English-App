import { expect, test } from 'vitest'
import { plural, weeklyReport } from './report'

const DAY = 86_400_000

test('plural picks the Russian form', () => {
  const f = ['день', 'дня', 'дней'] as const
  expect([1, 2, 5, 11, 21, 22, 25, 111].map((n) => plural(n, f))).toEqual(['день', 'дня', 'дней', 'дней', 'день', 'дня', 'дней', 'дней'])
})

test('the weekly report counts days, minutes, streak, lessons and words', () => {
  const now = new Date(2026, 11, 18, 20, 0)
  const activity = {
    '2026-12-18': 900, // 15 мин
    '2026-12-17': 1200, // 20 мин
    '2026-12-16': 600, // 10 мин
    '2026-12-14': 300, // 5 мин
    '2026-12-05': 3000, // раньше недели — не в счёт
  }
  const progress = {
    a: { stars: 3 as const, at: now.getTime() - DAY },
    b: { stars: 2 as const, at: now.getTime() - 20 * DAY },
  }
  const words = [
    { id: '1', word: 'bread', translation: 'хлеб', box: 5, due: 0 },
    { id: '2', word: 'milk', translation: 'молоко', box: 4, due: 0 },
    { id: '3', word: 'shop', translation: 'магазин', box: 1, due: 0 },
  ]
  const r = weeklyReport({ activity, progress, words, now })
  expect(r).toContain('12–18 декабря')
  expect(r).toContain('4 дня из 7')
  expect(r).toContain('50 минут')
  expect(r).toContain('3 дня подряд')
  expect(r).toContain('Уроков программы пройдено: 2, за неделю 1')
  expect(r).toContain('В словаре 3 слова, хорошо запомнено 2')
})

test('a quiet week says so kindly and the month boundary is written in full', () => {
  const r = weeklyReport({ activity: {}, progress: {}, words: [], now: new Date(2027, 0, 3, 9, 0) })
  expect(r).toContain('28 декабря – 3 января')
  expect(r).toContain('На этой неделе занятий не было')
})
