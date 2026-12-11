import { useEffect, useState } from 'react'
import Face from '../components/Face'
import Icon from '../components/Icon'
import { TOPICS, type Topic } from '../data/topics'
import { DAILY_GOAL_MIN, lastWeek, loadActivity, minutesOn, streak } from '../lib/activity'

function greeting(h: number): string {
  if (h < 5) return 'Доброй ночи!'
  if (h < 12) return 'Доброе утро!'
  if (h < 18) return 'Добрый день!'
  return 'Добрый вечер!'
}

function daysWord(n: number): string {
  const d = n % 10
  const t = n % 100
  if (d === 1 && t !== 11) return 'день'
  if (d >= 2 && d <= 4 && (t < 12 || t > 14)) return 'дня'
  return 'дней'
}

const DAY_LETTERS = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']

export default function Home({ active, onTalk }: { active: boolean; onTalk: (topic: Topic | null) => void }) {
  const [activity, setActivity] = useState(loadActivity)
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    if (!active) return
    setActivity(loadActivity())
    setNow(new Date())
  }, [active])

  const days = streak(activity, now)
  const today = minutesOn(activity, now)
  const week = lastWeek(activity, now)

  return (
    <div className="home">
      <section className="home-hero">
        <p className="home-hello">{greeting(now.getHours())}</p>
        <h1>{days > 0 ? `Занимаемся ${days} ${daysWord(days)} подряд` : 'Начнём сегодня?'}</h1>
        <ol className="week" aria-label="Последние 7 дней">
          {week.map((d) => (
            <li key={d.key} className={`${d.active ? 'on' : ''}${d.today ? ' today' : ''}`}>
              <span className="bar" />
              <span className="wd">{DAY_LETTERS[new Date(`${d.key}T12:00:00`).getDay()]}</span>
              <span className="sr-only">{d.active ? 'занимались' : 'не занимались'}</span>
            </li>
          ))}
        </ol>
        <p className="home-goal">
          Сегодня {Math.min(today, 999)} из {DAILY_GOAL_MIN} минут
          {today >= DAILY_GOAL_MIN ? ' — цель дня выполнена' : ''}
        </p>
      </section>

      <button type="button" className="talk-card" onClick={() => onTalk(null)}>
        <span className="talk-face" aria-hidden="true">
          <Face />
        </span>
        <span className="talk-text">
          <span className="talk-title">Поговорить с Анной</span>
          <span className="talk-sub">Свободный разговор голосом</span>
        </span>
        <span className="talk-go" aria-hidden="true">
          <Icon name="mic" />
        </span>
      </button>

      <h2 className="home-h2">Темы</h2>
      <ul className="topics">
        {TOPICS.map((t) => (
          <li key={t.id}>
            <button type="button" className={`topic tone-${t.tone}`} onClick={() => onTalk(t)}>
              <Icon name={t.icon} size={28} />
              <span>{t.ru}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
