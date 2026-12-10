import { useState } from 'react'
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
  title: string
  submitLabel: string
  onSave: (p: Profile) => void
}

/** Форма профиля: используется и при первом входе, и на вкладке «Профиль». */
export default function Onboarding({ initial, title, submitLabel, onSave }: Props) {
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
        <legend>Ваш уровень английского</legend>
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
