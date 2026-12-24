import { describe, expect, it } from 'vitest'
import { reminderIcs, parseTime } from './reminder'

describe('daily reminder in the calendar', () => {
  const ics = reminderIcs('19:30', new Date(2026, 11, 18, 12, 0), 'https://english-app-self.vercel.app')
  const lines = ics.split('\r\n')
  it('is a valid calendar file with one daily event at the chosen local time', () => {
    expect(lines[0]).toBe('BEGIN:VCALENDAR')
    expect(lines).toContain('VERSION:2.0')
    expect(lines).toContain('BEGIN:VEVENT')
    expect(lines).toContain('DTSTART:20261218T193000')
    expect(lines).toContain('RRULE:FREQ=DAILY')
    expect(lines.at(-2)).toBe('END:VCALENDAR')
    expect(ics.endsWith('\r\n')).toBe(true)
  })
  it('rings at the start and links to the app', () => {
    expect(lines).toContain('BEGIN:VALARM')
    expect(lines).toContain('TRIGGER:PT0M')
    expect(lines).toContain('ACTION:DISPLAY')
    expect(ics).toContain('SUMMARY:Урок английского с Анной')
    expect(lines).toContain('URL:https://english-app-self.vercel.app')
  })
  it('starts tomorrow when today\'s time has passed', () => {
    const late = reminderIcs('09:00', new Date(2026, 11, 18, 12, 0), 'https://x.app')
    expect(late).toContain('DTSTART:20261219T090000')
  })
  it('a new time replaces the old reminder: same event id, higher sequence', () => {
    const next = reminderIcs('10:00', new Date(2026, 11, 19, 12, 0), 'https://x.app')
    const get = (s: string, k: string) => new RegExp(`${k}:(.+)\r`).exec(s)![1]
    expect(get(next, 'UID')).toBe(get(ics, 'UID'))
    expect(Number(get(next, 'SEQUENCE'))).toBeGreaterThan(Number(get(ics, 'SEQUENCE')))
  })
  it('reads only a real time of day', () => {
    expect(parseTime('7:05')).toEqual({ h: 7, m: 5 })
    expect(parseTime('23:59')).toEqual({ h: 23, m: 59 })
    expect(parseTime('24:00')).toBeNull()
    expect(parseTime('ab')).toBeNull()
  })
})
