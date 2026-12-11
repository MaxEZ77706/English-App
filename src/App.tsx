import { useState } from 'react'
import { clearCode, loadCode, loadProfile, saveCode, saveProfile } from './lib/storage'
import type { Profile as ProfileData } from './lib/types'
import Icon, { type IconName } from './components/Icon'
import Chat from './screens/Chat'
import CodeScreen from './screens/CodeScreen'
import type { Topic } from './data/topics'
import Dictionary from './screens/Dictionary'
import Home from './screens/Home'
import Onboarding from './screens/Onboarding'
import Profile from './screens/Profile'
import Voice from './screens/Voice'

type Tab = 'home' | 'voice' | 'chat' | 'dict' | 'profile'
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'Главная', icon: 'home' },
  { id: 'voice', label: 'Урок', icon: 'call' },
  { id: 'chat', label: 'Чат', icon: 'chat' },
  { id: 'dict', label: 'Словарь', icon: 'book' },
  { id: 'profile', label: 'Профиль', icon: 'user' },
]

export default function App() {
  const [code, setCode] = useState<string | null>(loadCode)
  const [profile, setProfile] = useState<ProfileData | null>(loadProfile)
  const [tab, setTab] = useState<Tab>('home')
  const [topic, setTopic] = useState<Topic | null>(null)

  const [notice, setNotice] = useState<string | undefined>()

  // badCode=true — сервер отклонил код (401): объясняем, что случилось.
  const dropCode = (badCode = false) => {
    clearCode()
    setNotice(badCode ? 'Код не подошёл. Проверьте код и введите ещё раз.' : undefined)
    setCode(null)
  }

  if (!code) {
    return (
      <CodeScreen
        notice={notice}
        onDone={(c) => {
          saveCode(c)
          setNotice(undefined)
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
      <div hidden={tab !== 'home'}>
        <Home
          active={tab === 'home'}
          onTalk={(t) => {
            setTopic(t)
            setTab('voice')
          }}
        />
      </div>
      <div hidden={tab !== 'voice'}>
        <Voice
          profile={profile}
          code={code}
          onBadCode={() => dropCode(true)}
          active={tab === 'voice'}
          topic={topic}
          onClearTopic={() => setTopic(null)}
        />
      </div>
      <div hidden={tab !== 'chat'}>
        <Chat profile={profile} code={code} onBadCode={() => dropCode(true)} active={tab === 'chat'} />
      </div>
      <div hidden={tab !== 'dict'}>
        <Dictionary profile={profile} code={code} active={tab === 'dict'} />
      </div>
      <div hidden={tab !== 'profile'}>
        <Profile
          profile={profile}
          onSave={(p) => {
            saveProfile(p)
            setProfile(p)
          }}
          onChangeCode={() => dropCode()}
        />
      </div>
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
              <span className="tab-icon">
                <Icon name={t.icon} />
              </span>
              {t.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}
