import { target } from './target'
// Ежедневное напоминание об уроке: событие для календаря телефона (файл .ics), без сервера и уведомлений.

export function parseTime(t: string): { h: number; m: number } | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim())
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  return h < 24 && min < 60 ? { h, m: min } : null
}

const pad = (n: number) => String(n).padStart(2, '0')
// Время без часового пояса: календарь покажет его по местному времени телефона.
const local = (d: Date) =>
  `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')

export function reminderIcs(time: string, now: Date, appUrl: string): string {
  const t = parseTime(time) ?? { h: 19, m: 0 }
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), t.h, t.m)
  if (start.getTime() <= now.getTime()) start.setDate(start.getDate() + 1)
  const end = new Date(start.getTime() + 15 * 60_000)
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//english-mom//reminder//RU',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    // Один и тот же номер: новое время заменяет старое напоминание, а не добавляет второе.
    `UID:daily-lesson-${target().id}@english-mom`,
    `SEQUENCE:${Math.floor(now.getTime() / 1000)}`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${local(start)}`,
    `DTEND:${local(end)}`,
    'RRULE:FREQ=DAILY',
    `SUMMARY:Урок ${target().ruGen} с ${target().teacherRu.ins}`,
    `DESCRIPTION:${target().teacherRu.nom} ждёт вас на урок. 15 минут ${target().ruGen}.`,
    `URL:${appUrl}`,
    'BEGIN:VALARM',
    'TRIGGER:PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:Урок ${target().ruGen} с ${target().teacherRu.ins}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.join('\r\n') + '\r\n'
}
