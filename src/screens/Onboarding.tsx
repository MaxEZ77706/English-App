import { useState } from 'react'
import { currentTarget, TARGETS, type Target } from '../lib/target'
import type { Level, Profile } from '../lib/types'

const LEVELS: { value: Level; label: string }[] = [
  { value: 'A1', label: 'Начинаю с нуля' },
  { value: 'A2', label: 'Знаю основы' },
  { value: 'B1', label: 'Могу общаться' },
  { value: 'B2', label: 'Уверенно говорю' },
]

function parseAge(s: string): number | null {
  if (!/^\d+$/.test(s.trim())) return null
  const n = Number(s)
  return n >= 5 && n <= 120 ? n : null
}

interface Props {
  initial?: Profile | null
  // Первый вход: сначала выбираем, какой язык учить.
  onLang?: (t: Target) => void
  title: string
  submitLabel: string
  onSave: (p: Profile) => void
}

/** Форма профиля: используется и при первом входе, и на вкладке «Профиль». */
export default function Onboarding({ initial, onLang, title, submitLabel, onSave }: Props) {
  const [lang, setLang] = useState<Target>(currentTarget)
  const [age, setAge] = useState(initial ? String(initial.age) : '')
  const [level, setLevel] = useState<Level | null>(initial?.level ?? null)
  const [touched, setTouched] = useState(false)
  const parsed = parseAge(age)
  const ageError = touched && parsed === null ? 'Введите возраст числом от 5 до 120.' : null

  return (
    <form
      className="screen stack"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        setTouched(true)
        if (parsed !== null && level) onSave({ age: parsed, level })
      }}
    >
      <h1>{title}</h1>
      {onLang && (
        <fieldset>
          <legend>Какой язык будем учить?</legend>
          {(['en', 'ko'] as const).map((t) => (
            <label className="radio" key={t}>
              <input
                type="radio"
                name="lang"
                value={t}
                checked={lang === t}
                onChange={() => {
                  setLang(t)
                  onLang(t)
                }}
              />
              <span>{TARGETS[t].ru[0].toUpperCase() + TARGETS[t].ru.slice(1)}</span>
              <small lang={t}>{TARGETS[t].hello}</small>
            </label>
          ))}
        </fieldset>
      )}
      <div>
        <label className="field" htmlFor="age">Сколько вам лет?</label>
        <input
          id="age"
          type="number"
          inputMode="numeric"
          value={age}
          onChange={(e) => setAge(e.target.value)}
          onBlur={() => setTouched(true)}
          aria-invalid={ageError ? true : undefined}
          aria-describedby={ageError ? 'age-error' : undefined}
        />
        {ageError && <p className="error" id="age-error" role="alert">{ageError}</p>}
      </div>
      <fieldset>
        <legend>Ваш уровень {TARGETS[lang].ruGen}</legend>
        {LEVELS.map((l) => (
          <label className="radio" key={l.value}>
            <input
              type="radio"
              name="level"
              value={l.value}
              checked={level === l.value}
              onChange={() => setLevel(l.value)}
            />
            <span>{l.label}</span>
            <small>{l.value}</small>
          </label>
        ))}
      </fieldset>
      <button className="btn" type="submit" disabled={!level}>{submitLabel}</button>
    </form>
  )
}
