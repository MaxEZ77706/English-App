import { useEffect, useRef, useState, type FormEvent } from 'react'
import { target } from '../lib/target'
import Reading from '../components/Reading'
import { Picture } from '../components/Board'
import Face from '../components/Face'
import LessonPhoto from '../components/LessonPhoto'
import Icon from '../components/Icon'
import BookRules from '../components/BookRules'
import { bookLessons, courseDialogues, courseLessons, courseScenes } from '../data/content'
import type { Dialogue } from '../data/dialogues'
import Listening from './Listening'
import { TOPICS, type Topic } from '../data/topics'
import { DAILY_GOAL_MIN, lastWeek, loadActivity, minutesOn, streak } from '../lib/activity'
import { readAloud } from '../lib/readAloud'
import { addTopic, loadTopics, loadWords, removeTopic } from '../lib/storage'
import { wordOfDay } from '../lib/wordOfDay'
import { MAX_TOPIC_CHARS } from '../data/topics'
import { SECTIONS, lessonLabel, type BookInfo, type Lesson } from '../data/lessons'
import { bookPassedCount, isOpen, loadProgress, nextBookLesson, nextLesson, passedCount } from '../lib/lessons'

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

export default function Home({
  active,
  onTalk,
  onLesson = () => {},
  onAsk,
}: {
  active: boolean
  onTalk: (topic: Topic | null) => void
  onLesson?: (lesson: Lesson) => void
  onAsk?: (rule: BookInfo['grammar'][number]) => void
}) {
  const [activity, setActivity] = useState(loadActivity)
  const [progress, setProgress] = useState(loadProgress)
  const [now, setNow] = useState(() => new Date())
  const [words, setWords] = useState(loadWords)
  const [dialogue, setDialogue] = useState<Dialogue | null>(null)

  useEffect(() => {
    if (!active) return
    const refresh = () => {
      setActivity(loadActivity())
      setProgress(loadProgress())
      setWords(loadWords())
      setNow(new Date())
    }
    refresh()
    // Телефон «проснулся» утром: приложение то же, а день уже другой.
    const onVis = () => {
      if (!document.hidden) refresh()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [active])
  const wd = wordOfDay(words, now)

  const [showAll, setShowAll] = useState(false)
  const [showBook, setShowBook] = useState(false)
  const book = bookLessons()
  const nextBook = nextBookLesson(progress)
  const [locked, setLocked] = useState<string | null>(null) // id закрытого урока, под которым показываем подсказку
  const next = nextLesson(progress)

  function openLesson(l: Lesson) {
    if (isOpen(l, progress)) return onLesson(l)
    setLocked(l.id)
  }

  const [mine, setMine] = useState(loadTopics)
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (adding) inputRef.current?.focus()
  }, [adding])

  function submit(e: FormEvent) {
    e.preventDefault()
    const r = addTopic(draft)
    setMine(r.topics)
    setError(r.error)
    if (!r.error) {
      setDraft('')
      setAdding(false)
    }
  }

  function cancel() {
    setDraft('')
    setError(null)
    setAdding(false)
  }

  function remove(id: string, name: string) {
    if (window.confirm(`Удалить тему «${name}»?`)) setMine(removeTopic(id))
  }

  const days = streak(activity, now)
  const today = minutesOn(activity, now)
  const week = lastWeek(activity, now)

  const goal = Math.min(100, Math.round((today / DAILY_GOAL_MIN) * 100))

  if (dialogue) return <Listening dialogue={dialogue} onClose={() => setDialogue(null)} />

  return (
    <div className="home">
      <section className="hero" aria-label="Следующий урок">
        {next && <LessonPhoto id={next.id} />}
        <h1 className="home-title">{greeting(now.getHours())}</h1>
        {next ? (
          <div className="hero-text">
            <span className="next-n">Урок {next.n}</span>
            <span className="hero-title">{next.ru}</span>
            <span className="next-goal">{next.goal}</span>
            <button type="button" className="btn next-go" onClick={() => onLesson(next)}>
              Начать урок
            </button>
          </div>
        ) : (
          <div className="hero-text">
            <span className="hero-title">Все уроки пройдены</span>
            <span className="next-goal">Можно повторить любой урок из списка.</span>
          </div>
        )}
      </section>

      <section className="lessons" aria-labelledby="lessons-h">
        <div className="lessons-head">
          <h2 id="lessons-h" className="home-h2">Уроки</h2>
          <span className="lessons-count">
            Пройдено {passedCount(progress)} из {courseLessons().length}
          </span>
        </div>
        <button type="button" className="lessons-toggle" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Скрыть список' : 'Все уроки'}
        </button>
        {showAll && (
          <div className="lesson-list">
            {SECTIONS.map((sec, i) => (
              <div key={sec}>
                <h3 className="lesson-sec">
                  {i + 1}. {sec}
                </h3>
                <ul>
                  {courseLessons().filter((l) => l.section === sec).map((l) => {
                    const r = progress[l.id]
                    const open = isOpen(l, progress)
                    return (
                      <li key={l.id}>
                        <button
                          type="button"
                          className={`lesson-row${r ? ' done' : ''}${open ? '' : ' locked'}`}
                          onClick={() => openLesson(l)}
                        >
                          <span className="lesson-mark" aria-hidden="true">
                            {r ? <Icon name="check" size={18} /> : open ? '▶' : '🔒'}
                          </span>
                          <span className="lesson-name">
                            {l.n}. {l.ru}
                          </span>
                          {r && (
                            <span className="lesson-stars" aria-label={`${r.stars} из 3 звёзд`}>
                              {'★'.repeat(r.stars)}
                              {'☆'.repeat(3 - r.stars)}
                            </span>
                          )}
                          {!open && <span className="sr-only">закрыт</span>}
                        </button>
                        {locked === l.id && next && (
                          <p className="lesson-locked" role="status">
                            Сначала пройдите урок {next.n} «{next.ru}».
                          </p>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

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

      {wd && (
        <section className="word-day" aria-label="Слово дня">
          <span className="word-day-label">Слово дня</span>
          <div className="word-day-body">
            {(wd.photo || wd.emoji) && <Picture key={wd.id} word={wd} />}
            <div className="word-day-text">
              <span className="word-day-word" lang={target().id}>
                {wd.word}
              </span>
              <Reading text={wd.word} />
              <span className="word-day-tr">{wd.translation}</span>
            </div>
          </div>
          <button type="button" className="slow-btn" onClick={() => readAloud(wd.word)}>
            <Icon name="speaker" size={20} />
            Прослушать
          </button>
        </section>
      )}

      {book.length > 0 && (
        <section className="lessons book" aria-labelledby="book-h">
          <div className="lessons-head">
            <h2 id="book-h" className="home-h2">Учить корейский по книге</h2>
            <span className="lessons-count">
              Пройдено {bookPassedCount(progress)} из {book.length}
            </span>
          </div>
          <p className="book-note">
            Учебник «Корейский язык для казахстанцев», уровень 1. Откройте в книге ту же страницу: {target().teacherRu.nom} ведёт урок по ней.
          </p>
          {nextBook ? (
            <div className="next-lesson">
              <LessonPhoto id={nextBook.id} />
              <span className="next-n">
                {lessonLabel(nextBook)} · стр. {nextBook.book?.page}
              </span>
              <span className="next-title">{nextBook.ru}</span>
              <span className="next-goal">{nextBook.goal}</span>
              <button type="button" className="btn next-go" onClick={() => onLesson(nextBook)}>
                Начать урок
              </button>
            </div>
          ) : (
            <div className="next-lesson">
              <span className="next-title">Вся книга пройдена</span>
              <span className="next-goal">Можно повторить любой урок из списка.</span>
            </div>
          )}
          <button type="button" className="lessons-toggle" aria-expanded={showBook} onClick={() => setShowBook(!showBook)}>
            {showBook ? 'Скрыть список' : 'Все уроки по книге'}
          </button>
          {showBook && (
            <div className="lesson-list">
              {[...new Set(book.map((l) => l.section))].map((sec) => (
                <div key={sec}>
                  <h3 className="lesson-sec">{sec}</h3>
                  <ul>
                    {book.filter((l) => l.section === sec).map((l) => {
                      const r = progress[l.id]
                      return (
                        <li key={l.id}>
                          <button type="button" className={`lesson-row${r ? ' done' : ''}`} onClick={() => onLesson(l)}>
                            <span className="lesson-mark" aria-hidden="true">
                              {r ? <Icon name="check" size={18} /> : '▶'}
                            </span>
                            <span className="lesson-name">
                              {l.n}. {l.ru}
                              <span className="lesson-page"> · стр. {l.book?.page}</span>
                            </span>
                            {r && (
                              <span className="lesson-stars" aria-label={`${r.stars} из 3 звёзд`}>
                                {'★'.repeat(r.stars)}
                                {'☆'.repeat(3 - r.stars)}
                              </span>
                            )}
                          </button>
                          {l.book?.part === 'lesson' && <BookRules grammar={l.book.grammar} title="Правила урока" compact onAsk={onAsk} />}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <h2 className="home-h2">Свободный разговор</h2>
      <button type="button" className="talk-btn" onClick={() => onTalk(null)}>
        <span className="talk-face" aria-hidden="true">
          <Face />
        </span>
        Поговорить с {target().teacherRu.ins}
      </button>

      <h3 className="home-h3">Темы для разговора</h3>
      <ul className="topics">
        {TOPICS.map((t) => (
          <li key={t.id}>
            <button type="button" className="topic" onClick={() => onTalk(t)}>
              <Icon name={t.icon} size={20} />
              <span>{t.ru}</span>
            </button>
          </li>
        ))}
        {mine.map((t) => (
          <li key={t.id} className="mine">
            <button type="button" className="topic" onClick={() => onTalk(t)}>
              <Icon name={t.icon} size={20} />
              <span>{t.ru}</span>
            </button>
            <button type="button" className="topic-del" aria-label={`Удалить тему «${t.ru}»`} onClick={() => remove(t.id, t.ru)}>
              <Icon name="close" size={18} />
            </button>
          </li>
        ))}
        {!adding && (
          <li>
            <button type="button" className="topic add" onClick={() => setAdding(true)}>
              <Icon name="plus" size={20} />
              <span>Своя тема</span>
            </button>
          </li>
        )}
      </ul>

      {adding && (
        <form className="topic-form" onSubmit={submit}>
          <label className="field" htmlFor="new-topic">
            О чём хотите поговорить?
          </label>
          <input
            id="new-topic"
            ref={inputRef}
            type="text"
            value={draft}
            maxLength={MAX_TOPIC_CHARS}
            placeholder="Например: дача и огород"
            onChange={(e) => {
              setDraft(e.target.value)
              setError(null)
            }}
          />
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="topic-form-btns">
            <button type="button" className="btn secondary" onClick={cancel}>
              Отмена
            </button>
            <button type="submit" className="btn">
              Добавить
            </button>
          </div>
        </form>
      )}

      <h2 className="home-h2">Сценки</h2>
      <p className="hint">{target().teacherRu.nom} играет роль: официанта, врача, продавца. Ваша задача — договориться {target().ruIn}.</p>
      <ul className="topics">
        {courseScenes().map((s) => (
          <li key={s.id}>
            <button type="button" className="topic" onClick={() => onTalk(s)}>
              <Icon name={s.icon} size={20} />
              <span>{s.ru}</span>
            </button>
          </li>
        ))}
      </ul>

      <h2 className="home-h2">Тренировка на слух</h2>
      <p className="hint">Короткие диалоги: послушайте, можно медленнее, а текст откройте, только если не поняли.</p>
      <ul className="topics">
        {courseDialogues().map((d) => (
          <li key={d.id}>
            <button
              type="button"
              className="topic"
              onClick={() => {
                setDialogue(d)
                readAloud(d.lines[0].en)
              }}
            >
              <Icon name={d.icon} size={20} />
              <span>{d.ru}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
