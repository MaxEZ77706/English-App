import { target } from './target'
// Короткий отчёт за неделю для близких: сколько занимались, сколько уроков и слов. Отправляется в мессенджер.
import { dayKey, streak, type Activity } from './activity'
import type { Progress } from './lessons'
import type { Word } from './types'

const DAY = 86_400_000
const LEARNED_BOX = 4 // слово вспомнили несколько раз подряд

export function plural(n: number, forms: readonly [string, string, string]): string {
  const a = Math.abs(n) % 100
  const b = a % 10
  if (a > 10 && a < 20) return forms[2]
  if (b === 1) return forms[0]
  if (b >= 2 && b <= 4) return forms[1]
  return forms[2]
}

const DAYS = ['день', 'дня', 'дней'] as const
const MINUTES = ['минута', 'минуты', 'минут'] as const
const WORDS = ['слово', 'слова', 'слов'] as const

function period(from: Date, to: Date): string {
  const month = (d: Date) => d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })
  return from.getMonth() === to.getMonth() ? `${from.getDate()}–${month(to)}` : `${month(from)} – ${month(to)}`
}

export function weeklyReport({
  activity,
  progress,
  words,
  now = new Date(),
}: {
  activity: Activity
  progress: Progress
  words: Word[]
  now?: Date
}): string {
  const days = Array.from({ length: 7 }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i))
  const seconds = days.map((d) => activity[dayKey(d)] ?? 0)
  const active = seconds.filter((s) => s > 0).length
  const minutes = Math.round(seconds.reduce((a, b) => a + b, 0) / 60)
  const inRow = streak(activity, now)
  const lessons = Object.values(progress)
  const lessonsWeek = lessons.filter((l) => l.at >= days[0].getTime() && l.at <= now.getTime() + DAY).length
  const learned = words.filter((w) => w.box >= LEARNED_BOX).length

  const lines = [`${target().ru[0].toUpperCase()}${target().ru.slice(1)} с ${target().teacherRu.ins}: неделя ${period(days[0], days[6])}`]
  if (active === 0) lines.push('На этой неделе занятий не было.')
  else lines.push(`Занятия: ${active} ${plural(active, DAYS)} из 7, всего ${minutes} ${plural(minutes, MINUTES)}.`)
  if (inRow > 1) lines.push(`Без пропусков: ${inRow} ${plural(inRow, DAYS)} подряд.`)
  lines.push(`Уроков программы пройдено: ${lessons.length}, за неделю ${lessonsWeek}.`)
  lines.push(`В словаре ${words.length} ${plural(words.length, WORDS)}, хорошо запомнено ${learned}.`)
  return lines.join('\n')
}
