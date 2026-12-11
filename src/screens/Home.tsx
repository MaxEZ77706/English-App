import { useEffect, useState } from 'react'
import Face from '../components/Face'
import Icon from '../components/Icon'
import { TOPICS, type Topic } from '../data/topics'
import { DAILY_GOAL_MIN, lastWeek, loadActivity, minutesOn, streak } from '../lib/activity'

function greeting(h: number): string {
  if (h < 5) return 'Доброй ночи'
  if (h < 12) return 'Доброе утро'
  if (h < 18) return 'Добрый день'
  return 'Добрый вечер'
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

  const goal = Math.min(100, Math.round((today / DAILY_GOAL_MIN) * 100))

  return (
    <div className="home">
      <h1 className="home-title">{greeting(now.getHours())}</h1>

      <section className="streak-card" aria-label="Ваши занятия">
        <div className="streak-head">
          {days > 0 ? (
            <>
              <span className="streak-label">Занимаемся</span>
              <span className="streak-num">
                {days} {daysWord(days)} подряд
              </span>
            </>
          ) : (
            <span className="streak-num">Начнём сегодня</span>
          )}
        </div>
        <ol className="week" aria-label="Последние 7 дней">
          {week.map((d) => (
            <li key={d.key} className={`${d.active ? 'on' : ''}${d.today ? ' today' : ''}`}>
              <span className="day-mark">{d.active && <Icon name="check" size={20} />}</span>
              <span className="wd">{DAY_LETTERS[new Date(`${d.key}T12:00:00`).getDay()]}</span>
              <span className="sr-only">{d.active ? 'занимались' : 'не занимались'}</span>
            </li>
          ))}
        </ol>
        <div className="goal">
          <span className="goal-text">
            Сегодня {Math.min(today, 999)} из {DAILY_GOAL_MIN} минут
          </span>
          <div
            className="goal-bar"
            role="progressbar"
            aria-label="Минут сегодня"
            aria-valuemin={0}
            aria-valuemax={DAILY_GOAL_MIN}
            aria-valuenow={Math.min(today, DAILY_GOAL_MIN)}
          >
            <span style={{ width: `${goal}%` }} />
          </div>
        </div>
      </section>

      <button type="button" className="talk-btn" onClick={() => onTalk(null)}>
        <span className="talk-face" aria-hidden="true">
          <Face />
        </span>
        Поговорить с Анной
      </button>

      <h2 className="home-h2">Темы для разговора</h2>
      <ul className="topics">
        {TOPICS.map((t) => (
          <li key={t.id}>
            <button type="button" className="topic" onClick={() => onTalk(t)}>
              <Icon name={t.icon} size={22} />
              <span>{t.ru}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
