// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import Profile from './Profile'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const profile = { age: 64, level: 'A2' as const }
let blobs: Blob[] = []
let downloads: string[] = []

beforeEach(() => {
  document.body.innerHTML = ''
  localStorage.clear()
  blobs = []
  downloads = []
  URL.createObjectURL = vi.fn((b: Blob) => { blobs.push(b); return 'blob:x' }) as typeof URL.createObjectURL
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { downloads.push(this.download) })
})
afterEach(() => vi.restoreAllMocks())

function mount(onRestored = vi.fn()) {
  const el = document.createElement('div')
  document.body.appendChild(el)
  act(() => createRoot(el).render(<Profile profile={profile} onSave={() => {}} onRestored={onRestored} />))
  return el
}
const button = (el: HTMLElement, label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(label))!
const wait = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })

test('«Сохранить копию» downloads a file with the progress', async () => {
  localStorage.setItem('profile', JSON.stringify(profile))
  localStorage.setItem('words', JSON.stringify([{ id: '1', word: 'bread', translation: 'хлеб', box: 1, due: 0 }]))
  const el = mount()
  expect(el.textContent).toContain('только на этом телефоне')
  await act(async () => button(el, 'Сохранить копию').click())
  await wait()
  expect(downloads[0]).toMatch(/^english-progress-\d{4}-\d{2}-\d{2}\.json$/)
  expect(await blobs[0].text()).toContain('"bread"')
})

test('«Восстановить из копии» asks first, restores and reloads', async () => {
  const onRestored = vi.fn()
  const el = mount(onRestored)
  const copy = JSON.stringify({ app: 'english-mom', v: 1, data: { profile: { age: 70, level: 'A1' }, words: [] } })
  const input = el.querySelector('input[type="file"]') as HTMLInputElement
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
  Object.defineProperty(input, 'files', { value: [new File([copy], 'copy.json', { type: 'application/json' })], configurable: true })
  await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })))
  await wait()
  expect(confirm).toHaveBeenCalled()
  expect(JSON.parse(localStorage.getItem('profile')!)).toEqual({ age: 70, level: 'A1' })
  expect(onRestored).toHaveBeenCalled()
})

test('a wrong file shows a clear error and changes nothing', async () => {
  localStorage.setItem('profile', JSON.stringify(profile))
  const onRestored = vi.fn()
  const el = mount(onRestored)
  const input = el.querySelector('input[type="file"]') as HTMLInputElement
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  Object.defineProperty(input, 'files', { value: [new File(['hello'], 'photo.jpg')], configurable: true })
  await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })))
  await wait()
  expect(el.querySelector('[role="alert"]')!.textContent).toContain('не файл с копией')
  expect(onRestored).not.toHaveBeenCalled()
  expect(JSON.parse(localStorage.getItem('profile')!)).toEqual(profile)
})

test('«Добавить в календарь» downloads a daily event at the chosen time', async () => {
  const el = mount()
  const time = el.querySelector('input[type="time"]') as HTMLInputElement
  expect(time.value).toBe('19:00')
  await act(async () => button(el, 'Добавить в календарь').click())
  expect(downloads[0]).toBe('english-lesson-reminder.ics')
  expect(blobs[0].type).toContain('text/calendar')
  const ics = await blobs[0].text()
  expect(ics).toContain('RRULE:FREQ=DAILY')
  expect(ics).toMatch(/DTSTART:\d{8}T190000/)
})

test('«Отправить отчёт» shares a short weekly summary, or copies it when sharing is not possible', async () => {
  localStorage.setItem('words', JSON.stringify([{ id: '1', word: 'bread', translation: 'хлеб', box: 5, due: 0 }]))
  const share = vi.fn(async () => {})
  Object.defineProperty(navigator, 'share', { value: share, configurable: true })
  const el = mount()
  await act(async () => button(el, 'Отправить отчёт').click())
  await wait()
  const sent = (share.mock.calls[0] as unknown as [ShareData])[0]
  expect(sent.text).toContain('Английский с Анной')
  expect(sent.text).toContain('В словаре 1 слово')

  // Без «Поделиться» отчёт копируется, и мы говорим, что делать дальше.
  Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
  const writeText = vi.fn(async () => {})
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  await act(async () => button(el, 'Отправить отчёт').click())
  await wait()
  expect(writeText).toHaveBeenCalled()
  expect(el.textContent).toContain('Отчёт скопирован')
})

test('«Размер текста» enlarges the whole app and remembers the choice', () => {
  const el = mount()
  const large = [...el.querySelectorAll<HTMLInputElement>('input[name="text-size"]')].find((i) => i.value === 'large')!
  act(() => large.click())
  expect(localStorage.getItem('textSize')).toBe('large')
  expect(document.documentElement.style.getPropertyValue('zoom')).toBe('1.15')
  const normal = [...el.querySelectorAll<HTMLInputElement>('input[name="text-size"]')].find((i) => i.value === 'normal')!
  act(() => normal.click())
  expect(document.documentElement.style.getPropertyValue('zoom')).toBe('')
})
