// Сколько занимались по дням: для полоски «занимаемся N дней подряд» на главном экране.
const KEY = 'activity'
export const DAILY_GOAL_MIN = 10

export type Activity = Record<string, number> // 'YYYY-MM-DD' (местная дата) → секунды

export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function loadActivity(): Activity {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Activity) : {}
  } catch {
    return {}
  }
}

export function addPractice(seconds: number, now = new Date()): void {
  if (!(seconds > 0)) return
  try {
    const a = loadActivity()
    const k = dayKey(now)
    a[k] = Math.round((a[k] ?? 0) + Math.min(seconds, 4 * 3600))
    // Храним только последние 60 дней.
    const keys = Object.keys(a).sort()
    for (const old of keys.slice(0, Math.max(0, keys.length - 60))) delete a[old]
    localStorage.setItem(KEY, JSON.stringify(a))
  } catch {
    /* память заполнена: прогресс не критичен */
  }
}

const shift = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days)

// Дни подряд, считая сегодня; если сегодня ещё не занимались — до вчера (серия не сгорает утром).
export function streak(a: Activity, now = new Date()): number {
  let d = (a[dayKey(now)] ?? 0) > 0 ? now : shift(now, -1)
  let n = 0
  while ((a[dayKey(d)] ?? 0) > 0) {
    n++
    d = shift(d, -1)
  }
  return n
}

export function minutesOn(a: Activity, d: Date): number {
  return Math.floor((a[dayKey(d)] ?? 0) / 60)
}

// Последние 7 дней, от старого к сегодняшнему.
export function lastWeek(a: Activity, now = new Date()): { key: string; active: boolean; today: boolean }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = shift(now, i - 6)
    return { key: dayKey(d), active: (a[dayKey(d)] ?? 0) > 0, today: i === 6 }
  })
}
