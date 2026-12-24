// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BACKUP_KEYS, backupFileName, makeBackup, restoreBackup } from './backup'

const word = { id: '1', word: 'bread', translation: 'хлеб', box: 2, due: 5 }

beforeEach(() => localStorage.clear())

describe('backup', () => {
  it('saves every progress key and restores it on a clean phone', () => {
    localStorage.setItem('profile', JSON.stringify({ age: 64, level: 'A2' }))
    localStorage.setItem('words', JSON.stringify([word]))
    localStorage.setItem('lessons', JSON.stringify({ l01: { stars: 3, at: 1 } }))
    localStorage.setItem('chat', JSON.stringify([{ role: 'user', text: 'Hi' }]))
    localStorage.setItem('seeded', 'true')
    localStorage.setItem('unrelated', 'keep-out')
    const text = makeBackup(new Date('2026-12-18T10:00:00Z'))
    expect(text).not.toContain('keep-out')

    localStorage.clear()
    expect(restoreBackup(text)).toEqual({ ok: true })
    expect(JSON.parse(localStorage.getItem('profile')!)).toEqual({ age: 64, level: 'A2' })
    expect(JSON.parse(localStorage.getItem('words')!)).toEqual([word])
    expect(JSON.parse(localStorage.getItem('lessons')!)).toEqual({ l01: { stars: 3, at: 1 } })
    expect(localStorage.getItem('seeded')).toBe('true')
    expect(BACKUP_KEYS).toEqual(expect.arrayContaining(['profile', 'words', 'chat', 'topics', 'lessons', 'activity', 'seeded']))
  })

  it('replaces what is on the phone, including keys missing from the copy', () => {
    localStorage.setItem('profile', JSON.stringify({ age: 64, level: 'A2' }))
    const text = makeBackup()
    localStorage.setItem('chat', JSON.stringify([{ role: 'user', text: 'newer' }]))
    expect(restoreBackup(text).ok).toBe(true)
    expect(localStorage.getItem('chat')).toBeNull()
  })

  it('refuses files that are not a copy of this app and changes nothing', () => {
    localStorage.setItem('profile', JSON.stringify({ age: 70, level: 'A1' }))
    for (const bad of ['', 'not json', '{}', '[]', JSON.stringify({ app: 'other', v: 1, data: {} })]) {
      const r = restoreBackup(bad)
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.error).toMatch(/[а-я]/i)
    }
    // Копия нашего приложения, но с испорченным профилем или словарём.
    const broken = (data: unknown) => JSON.stringify({ app: 'english-mom', v: 1, data })
    expect(restoreBackup(broken({ profile: { age: 'x' } })).ok).toBe(false)
    expect(restoreBackup(broken({ profile: { age: 64, level: 'A2' }, words: [{ nope: 1 }] })).ok).toBe(false)
    expect(restoreBackup(broken({ words: [word] })).ok).toBe(false) // без профиля не восстанавливаем
    expect(JSON.parse(localStorage.getItem('profile')!)).toEqual({ age: 70, level: 'A1' })
  })

  it('puts the old data back if the phone memory is full halfway', () => {
    localStorage.setItem('profile', JSON.stringify({ age: 70, level: 'A1' }))
    const text = JSON.stringify({ app: 'english-mom', v: 1, data: { profile: { age: 64, level: 'A2' }, words: [word] } })
    const real = Storage.prototype.setItem
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (k === 'words') throw new Error('QuotaExceededError')
      real.call(this, k, v)
    })
    const r = restoreBackup(text)
    spy.mockRestore()
    expect(r.ok).toBe(false)
    expect(JSON.parse(localStorage.getItem('profile')!)).toEqual({ age: 70, level: 'A1' })
  })

  it('keeps the text size: in the copy, and on the phone when an old copy lacks it', () => {
    localStorage.setItem('profile', JSON.stringify({ age: 64, level: 'A2' }))
    const old = makeBackup()
    localStorage.setItem('textSize', 'xlarge')
    const text = makeBackup()
    localStorage.setItem('textSize', 'normal')
    expect(restoreBackup(text).ok).toBe(true)
    expect(localStorage.getItem('textSize')).toBe('xlarge')
    expect(restoreBackup(old).ok).toBe(true)
    expect(localStorage.getItem('textSize')).toBe('xlarge')
  })

  it('names the file by date', () => {
    expect(backupFileName(new Date('2026-12-18T10:00:00Z'))).toBe('english-progress-2026-12-18.json')
  })
})
