import { beforeEach, describe, expect, it } from 'vitest'
import { addPractice, lastWeek, loadActivity, minutesOn, streak } from './activity'

const day = (s: string) => new Date(`${s}T12:00:00`)

describe('activity', () => {
  beforeEach(() => localStorage.clear())

  it('adds practice time per local day', () => {
    addPractice(90, day('2026-12-10'))
    addPractice(45, day('2026-12-10'))
    addPractice(0, day('2026-12-11'))
    expect(loadActivity()).toEqual({ '2026-12-10': 135 })
    expect(minutesOn(loadActivity(), day('2026-12-10'))).toBe(2)
  })

  it('counts a streak up to today, or up to yesterday before today’s lesson', () => {
    const a = { '2026-12-07': 60, '2026-12-08': 60, '2026-12-09': 60, '2026-12-10': 60 }
    expect(streak(a, day('2026-12-10'))).toBe(4)
    expect(streak(a, day('2026-12-11'))).toBe(4)
    expect(streak(a, day('2026-12-12'))).toBe(0)
    expect(streak({}, day('2026-12-12'))).toBe(0)
  })

  it('describes the last seven days', () => {
    const w = lastWeek({ '2026-12-10': 60 }, day('2026-12-11'))
    expect(w).toHaveLength(7)
    expect(w[5]).toEqual({ key: '2026-12-10', active: true, today: false })
    expect(w[6]).toEqual({ key: '2026-12-11', active: false, today: true })
  })
})
