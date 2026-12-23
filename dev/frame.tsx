// Один экран приложения: ?screen=home|lesson|after|before|chat|dict|profile&size=normal|large|xlarge&lang=ko|en
import './fake'
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import App from '../src/App'
import Voice, { type VoiceDeps } from '../src/screens/Voice'
import { BOOK_LESSONS } from '../src/data/ko/book'
import { LESSONS } from '../src/data/lessons'
import { applyTextSize, type TextSize } from '../src/lib/textSize'
import type { ScribeHandlers } from '../src/lib/teacher/scribe'
import { findProblems } from './problems'

const q = new URLSearchParams(location.search)
const screen = q.get('screen') ?? 'lesson'
const ko = q.get('lang') !== 'en'
applyTextSize((q.get('size') ?? 'normal') as TextSize)

let hear: ScribeHandlers | null = null
const deps: VoiceDeps = {
  createContext: () => ({ resume: async () => {}, close: async () => {} }) as unknown as AudioContext,
  startMic: async () => ({ onChunk() {}, setMuted() {}, stop() {} }) as never,
  openScribe: (_t, h) => ((hear = h), { send() {}, expect() {}, close() {} }) as never,
  createPlayer: () => ({ say() {}, whenDone: (cb: () => void) => void setTimeout(cb, 50), stop() {} }) as never,
  getSttToken: async () => 'test',
  supported: () => true,
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const button = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent!.trim() === t && b.offsetParent)
const until = async (ok: () => unknown) => { for (let i = 0; i < 300 && !ok(); i++) await wait(50); if (!ok()) throw new Error(`не дождались: ${ok}`) }
const TABS: Record<string, string> = { home: 'Главная', chat: 'Чат', dict: 'Словарь', profile: 'Профиль' }

const root = createRoot(document.getElementById('root')!)
if (TABS[screen]) root.render(<App />)
else
  root.render(
    <div className="with-tabs">
      <Voice profile={ko ? { age: 64, level: 'A1', lang: 'ko' } : { age: 64, level: 'A2' }} deps={deps} lesson={ko ? BOOK_LESSONS[3] : LESSONS[0]} />
      <nav className="tabbar"><div className="tabbar-inner">{['Главная', 'Урок', 'Чат', 'Словарь', 'Профиль'].map((t) => <button key={t} className="tab"><span className="tab-icon" style={{ height: 28 }} />{t}</button>)}</div></nav>
    </div>,
  )

async function play() {
  await until(() => document.querySelector('.with-tabs'))
  if (TABS[screen]) button(TABS[screen])?.click()
  if (screen === 'lesson' || screen === 'after') {
    await until(() => button('Начать урок'))
    button('Начать урок')!.click()
    await until(() => document.querySelector('.ctl.main.live.hot'))
    hear!.onCommitted(ko ? '월요일부터 금요일까지 일해요' : 'My name is Olga')
    await until(() => document.querySelectorAll('.line.teacher').length > 1 && document.querySelector('.ctl.main.live.hot'))
  }
  if (screen === 'after') button('Закончить')!.click()
  await wait(700) // анимации
  return findProblems(screen)
}
declare global { interface Window { ready: Promise<string[]> } }
window.ready = play()
