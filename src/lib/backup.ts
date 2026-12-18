// Копия прогресса в файле: всё хранится только на телефоне, а с копией можно перейти на новый телефон.

const APP = 'english-mom'
const VERSION = 1
// Всё, что приложение хранит в памяти телефона.
export const BACKUP_KEYS = ['profile', 'words', 'chat', 'topics', 'lessons', 'activity', 'seeded', 'mistakes', 'textSize', 'history'] as const
const LEVELS = ['A1', 'A2', 'B1', 'B2']

export type RestoreResult = { ok: true } | { ok: false; error: string }

export function makeBackup(now: Date = new Date()): string {
  const data: Record<string, unknown> = {}
  for (const k of BACKUP_KEYS) {
    const raw = localStorage.getItem(k)
    if (raw === null) continue
    try {
      data[k] = JSON.parse(raw)
    } catch {
      // Испорченную запись в копию не берём.
    }
  }
  return JSON.stringify({ app: APP, v: VERSION, at: now.toISOString(), data })
}

export const backupFileName = (now: Date = new Date()) => `english-progress-${now.toISOString().slice(0, 10)}.json`

const NOT_A_COPY = 'Это не файл с копией прогресса из этого приложения'
const BROKEN = 'Файл с копией повреждён, восстановить из него не получится'

function valid(data: Record<string, unknown>): boolean {
  const p = data.profile as { age?: unknown; level?: unknown } | undefined
  if (!p || typeof p !== 'object' || typeof p.age !== 'number' || !LEVELS.includes(p.level as string)) return false
  if ('words' in data) {
    const ws = data.words
    if (!Array.isArray(ws)) return false
    for (const w of ws) {
      const x = w as Record<string, unknown> | null
      if (!x || typeof x.word !== 'string' || typeof x.translation !== 'string') return false
    }
  }
  for (const k of ['chat', 'topics'] as const) if (k in data && !Array.isArray(data[k])) return false
  for (const k of ['lessons', 'activity'] as const) {
    if (k in data && (typeof data[k] !== 'object' || data[k] === null || Array.isArray(data[k]))) return false
  }
  return true
}

// Заменяет прогресс на телефоне данными из копии. При любой ошибке на телефоне остаётся всё как было.
export function restoreBackup(text: string): RestoreResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, error: NOT_A_COPY }
  }
  const b = parsed as { app?: unknown; data?: unknown } | null
  if (!b || typeof b !== 'object' || b.app !== APP || !b.data || typeof b.data !== 'object' || Array.isArray(b.data)) {
    return { ok: false, error: NOT_A_COPY }
  }
  const data = b.data as Record<string, unknown>
  if (!valid(data)) return { ok: false, error: BROKEN }

  const old = new Map(BACKUP_KEYS.map((k) => [k, localStorage.getItem(k)]))
  try {
    for (const k of BACKUP_KEYS) {
      if (k in data) localStorage.setItem(k, JSON.stringify(data[k]))
      else localStorage.removeItem(k)
    }
    return { ok: true }
  } catch {
    for (const [k, v] of old) {
      try {
        if (v === null) localStorage.removeItem(k)
        else localStorage.setItem(k, v)
      } catch {
        // Возвращаем, что получается.
      }
    }
    return { ok: false, error: 'Не хватило памяти телефона, прогресс не изменился' }
  }
}
