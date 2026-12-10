import { useState } from 'react'
import { loadCode, loadProfile, saveCode, saveProfile } from './lib/storage'
import type { Profile as ProfileData } from './lib/types'
import Chat from './screens/Chat'
import CodeScreen from './screens/CodeScreen'
import Dictionary from './screens/Dictionary'
import Onboarding from './screens/Onboarding'
import Profile from './screens/Profile'

type Tab = 'chat' | 'dict' | 'profile'
const TABS: { id: Tab; label: string }[] = [
  { id: 'chat', label: 'Разговор' },
  { id: 'dict', label: 'Словарь' },
  { id: 'profile', label: 'Профиль' },
]

function clearCode() {
  try {
    localStorage.removeItem('code')
  } catch {
    /* ignore */
  }
}

export default function App() {
  const [code, setCode] = useState<string | null>(loadCode)
  const [profile, setProfile] = useState<ProfileData | null>(loadProfile)
  const [tab, setTab] = useState<Tab>('chat')

  const dropCode = () => {
    clearCode()
    setCode(null)
  }

  if (!code) {
    return (
      <CodeScreen
        onDone={(c) => {
          saveCode(c)
          setCode(c)
        }}
      />
    )
  }
  if (!profile) {
    return (
      <Onboarding
        title="Давайте познакомимся"
        submitLabel="Начать"
        onSave={(p) => {
          saveProfile(p)
          setProfile(p)
        }}
      />
    )
  }

  return (
    <div className="with-tabs">
      {tab === 'chat' && <Chat profile={profile} code={code} onBadCode={dropCode} />}
      {tab === 'dict' && <Dictionary profile={profile} />}
      {tab === 'profile' && (
        <Profile
          profile={profile}
          onSave={(p) => {
            saveProfile(p)
            setProfile(p)
          }}
          onChangeCode={dropCode}
        />
      )}
      <nav className="tabbar" aria-label="Разделы">
        <div className="tabbar-inner">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className="tab"
              aria-current={tab === t.id ? 'page' : undefined}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}
