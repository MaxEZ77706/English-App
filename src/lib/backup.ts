import { keyFor } from './target'

// Копия прогресса в файле: всё хранится только на телефоне, а с копией можно перейти на новый телефон.

const APP = 'english-mom'
const VERSION = 1
// Всё, что приложение хранит в памяти телефона.
export const BACKUP_KEYS = ['profile', 'words', 'chat', 'topics', 'lessons', 'activity', 'seeded', 'mistakes', 'textSize', 'history', 'practice'] as const
const LEVELS = ['A1', 'A2', 'B1', 'B2']
// Корейский хранится под теми же ключами с «:ko»; в копию попадают оба языка и выбранный язык.
const ALL_KEYS: string[] = [...BACKUP_KEYS, ...BACKUP_KEYS.map((k) => keyFor(k, 'ko')).filter((k) => k.endsWith(':ko')), 'target']

// Размер текста хранится простой строкой, а не JSON.
const RAW = 'textSize'

export type RestoreResult = { ok: true } | { ok: false; error: string }

export function makeBackup(now: Date = new Date()): string {
  const data: Record<string, unknown> = {}
  for (const k of ALL_KEYS) {
    const raw = localStorage.getItem(k)
    if (raw === null) continue
    if (k === RAW) {
      data[k] = raw
      continue
    }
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

const okProfile = (v: unknown) => {
  const p = v as { age?: unknown; level?: unknown } | undefined
  return !!p && typeof p === 'object' && typeof p.age === 'number' && LEVELS.includes(p.level as string)
}

function valid(data: Record<string, unknown>): boolean {
  // Нужен профиль хотя бы одного языка; если профиль есть, он должен быть целым.
  if (!('profile' in data) && !('profile:ko' in data)) return false
  for (const k of ['profile', 'profile:ko']) if (k in data && !okProfile(data[k])) return false
  if ('words:ko' in data && !Array.isArray(data['words:ko'])) return false
  if ('words' in data) {
    const ws = data.words
    if (!Array.isArray(ws)) return false
    for (const w of ws) {
      const x = w as Record<string, unknown> | null
      if (!x || typeof x.word !== 'string' || typeof x.translation !== 'string') return false
    }
  }
  for (const k of ['chat', 'topics'] as const) if (k in data && !Array.isArray(data[k])) return false
  for (const k of ['lessons', 'activity', 'practice', 'practice:ko'] as const) {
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

  const old = new Map(ALL_KEYS.map((k) => [k, localStorage.getItem(k)]))
  try {
    for (const k of ALL_KEYS) {
      // В старых копиях размера текста нет: оставляем тот, что выбран на телефоне.
      if (k === RAW) {
        if (typeof data[k] === 'string') localStorage.setItem(k, data[k])
      } else if (k in data) localStorage.setItem(k, JSON.stringify(data[k]))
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
