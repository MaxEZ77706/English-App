import { useState } from 'react'
import type { Profile as ProfileData } from '../lib/types'
import Onboarding from './Onboarding'

interface Props {
  profile: ProfileData
  onSave: (p: ProfileData) => void
  onChangeCode: () => void
}

export default function Profile({ profile, onSave, onChangeCode }: Props) {
  const [saved, setSaved] = useState(false)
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
      <div className="screen stack" style={{ paddingTop: 0 }}>
        {saved && <p role="status">Сохранено.</p>}
        <button
          className="btn secondary"
          type="button"
          onClick={() => {
            if (confirm('Сменить код доступа? Потребуется ввести код заново.')) onChangeCode()
          }}
        >
          Сменить код доступа
        </button>
      </div>
    </>
  )
}
