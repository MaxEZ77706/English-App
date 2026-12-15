import { useState } from 'react'
import type { Profile as ProfileData } from '../lib/types'
import Onboarding from './Onboarding'

interface Props {
  profile: ProfileData
  onSave: (p: ProfileData) => void
}

export default function Profile({ profile, onSave }: Props) {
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
      {saved && (
        <div className="screen stack" style={{ paddingTop: 0 }}>
          <p role="status">Сохранено.</p>
        </div>
      )}
    </>
  )
}
