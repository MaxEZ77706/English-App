import { useState } from 'react'
import { loadProfile, loadProfileOf, saveProfile } from './lib/storage'
import { currentTarget, setTarget, target } from './lib/target'
import type { Profile as ProfileData } from './lib/types'
import Icon, { type IconName } from './components/Icon'
import Chat from './screens/Chat'
import type { Topic } from './data/topics'
import type { BookInfo, Lesson } from './data/lessons'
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
  const [profile, setProfile] = useState<ProfileData | null>(loadProfile)
  const [tab, setTab] = useState<Tab>('home')
  const [topic, setTopic] = useState<Topic | null>(null)
  const [lesson, setLesson] = useState<Lesson | null>(null)
  const [ask, setAsk] = useState<{ id: number; rule: BookInfo['grammar'][number] } | null>(null)
  // «Спросить о правиле»: чат с учителем об этом правиле.
  const askRule = (rule: BookInfo['grammar'][number]) => {
    setAsk((a) => ({ id: (a?.id ?? 0) + 1, rule }))
    setTab('chat')
  }

  if (!profile) {
    // Второй язык: возраст уже известен из профиля первого.
    const other = loadProfileOf(currentTarget() === 'ko' ? 'en' : 'ko')
    return (
      <Onboarding
        key={target().id}
        initial={other ? { age: other.age, level: undefined as never } : null}
        title={other ? `Начинаем ${target().ru}` : 'Давайте познакомимся'}
        submitLabel="Начать"
        onLang={(t) => setTarget(t)}
        onSave={(p) => {
          saveProfile(p)
          setProfile(loadProfile() ?? p)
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
            setLesson(null)
            setTopic(t)
            setTab('voice')
          }}
          onLesson={(l) => {
            setTopic(null)
            setLesson(l)
            setTab('voice')
          }}
          onAsk={askRule}
        />
      </div>
      <div hidden={tab !== 'voice'}>
        <Voice
          profile={profile}
          active={tab === 'voice'}
          topic={topic}
          lesson={lesson}
          onAsk={askRule}
          onClearTopic={() => {
            setTopic(null)
            setLesson(null)
          }}
        />
      </div>
      <div hidden={tab !== 'chat'}>
        <Chat profile={profile} active={tab === 'chat'} ask={ask} />
      </div>
      <div hidden={tab !== 'dict'}>
        <Dictionary profile={profile} active={tab === 'dict'} />
      </div>
      <div hidden={tab !== 'profile'}>
        <Profile
          profile={profile}
          onSave={(p) => {
            saveProfile(p)
            setProfile(loadProfile() ?? p)
          }}
          onRestored={() => window.location.reload()}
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
