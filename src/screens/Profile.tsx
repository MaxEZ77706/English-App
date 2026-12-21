import { useRef, useState } from 'react'
import { currentTarget, setTarget, TARGETS, type Target } from '../lib/target'
import { backupFileName, makeBackup, restoreBackup } from '../lib/backup'
import { loadActivity } from '../lib/activity'
import { loadProgress } from '../lib/lessons'
import { reminderIcs } from '../lib/reminder'
import { weeklyReport } from '../lib/report'
import { loadTextSize, saveTextSize, TEXT_SIZES } from '../lib/textSize'
import { loadWords } from '../lib/storage'
import type { Profile as ProfileData } from '../lib/types'
import Onboarding from './Onboarding'

interface Props {
  profile: ProfileData
  onSave: (p: ProfileData) => void
  onRestored?: () => void // прогресс заменён копией: приложение перечитывает данные
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

// На телефоне копию удобнее сразу отправить себе в мессенджер; если так нельзя — просто скачиваем файл.
async function saveCopy() {
  const name = backupFileName()
  const text = makeBackup()
  const file = new File([text], name, { type: 'application/json' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.canShare?.({ files: [file] }) && nav.share) {
    try {
      await nav.share({ files: [file], title: 'Копия прогресса' })
      return
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return // передумали отправлять
    }
  }
  download(name, text, 'application/json')
}

// Отчёт уходит через «Поделиться» (мессенджер); если так нельзя — копируем, чтобы вставить в сообщение.
async function sendReport(): Promise<'shared' | 'copied' | 'failed'> {
  const text = weeklyReport({ activity: loadActivity(), progress: loadProgress(), words: loadWords() })
  if (navigator.share) {
    try {
      await navigator.share({ text })
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'shared' // передумали отправлять
    }
  }
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'failed'
  }
}

// Сменить язык: у каждого свой прогресс, поэтому приложение просто перезапускается с другим языком.
function switchTo(t: Target) {
  setTarget(t)
  window.location.reload()
}

export default function Profile({ profile, onSave, onRestored }: Props) {
  const [saved, setSaved] = useState(false)
  const [restoreError, setRestoreError] = useState<string | null>(null)
  const [time, setTime] = useState('19:00')
  const [calendarAdded, setCalendarAdded] = useState(false)
  const [textSize, setTextSize] = useState(loadTextSize)
  const [reportState, setReportState] = useState<'shared' | 'copied' | 'failed' | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  async function restore(file: File | undefined) {
    setRestoreError(null)
    if (!file) return
    let text: string
    try {
      text = await file.text()
    } catch {
      return setRestoreError('Не удалось прочитать файл')
    }
    if (!window.confirm('Заменить прогресс на этом телефоне данными из копии? Текущий словарь и уроки заменятся.')) return
    const r = restoreBackup(text)
    if (!r.ok) return setRestoreError(r.error)
    onRestored?.()
  }

  function addReminder() {
    download('english-lesson-reminder.ics', reminderIcs(time, new Date(), window.location.origin), 'text/calendar;charset=utf-8')
    setCalendarAdded(true)
  }

  return (
    <>
      <Onboarding
        initial={profile}
        title="Профиль"
        submitLabel="Сохранить"
        onSave={(p) => {
          onSave(p)
          setSaved(true)
        }}
      />
      {saved && (
        <div className="screen stack" style={{ paddingTop: 0 }}>
          <p role="status">Сохранено.</p>
        </div>
      )}

      <section className="screen stack profile-section">
        <h2>Какой язык учим</h2>
        <fieldset>
          <legend className="sr-only">Какой язык учим</legend>
          {(['en', 'ko'] as const).map((t) => (
            <label className="radio" key={t}>
              <input type="radio" name="study-lang" value={t} checked={currentTarget() === t} onChange={() => switchTo(t)} />
              <span>
                {TARGETS[t].ru[0].toUpperCase() + TARGETS[t].ru.slice(1)} с {TARGETS[t].teacherRu.ins}
              </span>
              <small lang={t}>{TARGETS[t].hello}</small>
            </label>
          ))}
        </fieldset>
        <p className="hint">У каждого языка свои слова, уроки и история. Переключаться можно в любой момент, ничего не потеряется.</p>
      </section>

      <section className="screen stack profile-section">
        <h2>Размер текста</h2>
        <fieldset>
          <legend className="sr-only">Размер текста</legend>
          {TEXT_SIZES.map((s) => (
            <label className="radio" key={s.value}>
              <input
                type="radio"
                name="text-size"
                value={s.value}
                checked={textSize === s.value}
                onChange={() => {
                  setTextSize(s.value)
                  saveTextSize(s.value)
                }}
              />
              <span>{s.label}</span>
            </label>
          ))}
        </fieldset>
      </section>

      <section className="screen stack profile-section">
        <h2>Напоминание</h2>
        <p className="hint">Каждый день в это время календарь телефона напомнит об уроке.</p>
        <div>
          <label className="field" htmlFor="remind-time">Время урока</label>
          <input id="remind-time" type="time" value={time} onChange={(e) => setTime(e.target.value || '19:00')} />
        </div>
        <button type="button" className="btn secondary" onClick={addReminder}>
          Добавить в календарь
        </button>
        {calendarAdded && (
          <p className="hint" role="status">
            Если телефон спросит, нажмите «Добавить» — напоминание появится в календаре.
          </p>
        )}
      </section>

      <section className="screen stack profile-section">
        <h2>Отчёт для близких</h2>
        <p className="hint">Короткая сводка за неделю: сколько дней занимались, сколько уроков и слов. Её можно отправить в мессенджер.</p>
        <button type="button" className="btn secondary" onClick={() => void sendReport().then(setReportState)}>
          Отправить отчёт
        </button>
        {reportState === 'copied' && (
          <p className="hint" role="status">
            Отчёт скопирован. Откройте мессенджер, нажмите на поле сообщения и выберите «Вставить».
          </p>
        )}
        {reportState === 'failed' && (
          <p className="error" role="alert">
            Не получилось отправить отчёт с этого телефона.
          </p>
        )}
      </section>

      <section className="screen stack profile-section">
        <h2>Копия прогресса</h2>
        <p className="hint">
          Словарь, уроки и история хранятся только на этом телефоне. Сохраните копию, например отправьте файл себе в
          мессенджер. С ней можно продолжить на новом телефоне.
        </p>
        <button type="button" className="btn secondary" onClick={() => void saveCopy()}>
          Сохранить копию
        </button>
        <button type="button" className="btn secondary" onClick={() => fileRef.current?.click()}>
          Восстановить из копии
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            void restore(f)
          }}
        />
        {restoreError && (
          <p className="error" role="alert">
            {restoreError}
          </p>
        )}
      </section>
    </>
  )
}
