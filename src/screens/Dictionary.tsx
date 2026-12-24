import Icon from '../components/Icon'
import { target } from '../lib/target'
import Reading from '../components/Reading'
import { useEffect, useState } from 'react'
import { starterWords } from '../data/content'
import { readAloud } from '../lib/readAloud'
import { canListen, listen } from '../lib/speech'
import { addWordChecked, GENERAL_TOPIC, isSeeded, loadWords, markSeeded, saveWords, STORAGE_FULL, topicOf } from '../lib/storage'
import { dueMistakes, loadMistakes, reviewMistake, type Mistake } from '../lib/mistakes'
import { dueWords, review } from '../lib/srs'
import type { Profile, Word } from '../lib/types'

const DAY_MS = 86400000
const SESSION_SIZE = 10

// Добавляет слова уровня, которых ещё нет. Сроки растянуты: по 10 слов на каждый следующий день,
// чтобы не заваливать пользователя сотней карточек сразу.
function addLevelWords(level: Profile['level']): { added: number; ok: boolean } {
  const now = Date.now()
  const stored = loadWords()
  const have = new Set(stored.map((w) => w.word.toLowerCase()))
  const fresh: Word[] = []
  for (const w of starterWords(level)) {
    const key = w.word.trim().toLowerCase()
    if (have.has(key)) continue
    have.add(key)
    fresh.push({
      id: crypto.randomUUID(),
      word: w.word.trim(),
      translation: w.translation,
      box: 1,
      due: now + Math.floor(fresh.length / SESSION_SIZE) * DAY_MS,
    })
  }
  if (fresh.length === 0) return { added: 0, ok: true }
  const ok = saveWords([...stored, ...fresh])
  return { added: ok ? fresh.length : 0, ok }
}

function seedAndLoad(level: Profile['level']): { words: Word[]; ok: boolean } {
  let ok = true
  if (!isSeeded()) {
    ok = addLevelWords(level).ok
    if (ok) markSeeded()
  }
  return { words: loadWords(), ok }
}

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// Разделы словаря: темы по свежести последнего добавленного слова, «Общие» — в конце.
function sectionsOf(words: Word[]): { name: string; count: number }[] {
  const last = new Map<string, number>()
  const count = new Map<string, number>()
  words.forEach((w, i) => {
    const t = topicOf(w)
    last.set(t, i)
    count.set(t, (count.get(t) ?? 0) + 1)
  })
  return [...last.keys()]
    .sort((a, b) => (a === GENERAL_TOPIC ? 1 : b === GENERAL_TOPIC ? -1 : last.get(b)! - last.get(a)!))
    .map((name) => ({ name, count: count.get(name)! }))
}

// Повторение «Моих ошибок»: неправильная фраза → вспомнить, как правильно → показать ответ.
function MistakeReview({ queue, onDone, say }: { queue: Mistake[]; onDone: () => void; say: (t: string) => void }) {
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [remembered, setRemembered] = useState(0)
  if (index >= queue.length) {
    return (
      <div className="screen stack">
        <h1>Готово</h1>
        <p className="summary">
          Помню: {remembered}, повторить ещё: {queue.length - remembered}
        </p>
        <button type="button" className="btn" onClick={onDone}>
          Готово
        </button>
      </div>
    )
  }
  const m = queue[index]
  const answer = (ok: boolean) => {
    reviewMistake(m.id, ok)
    setRemembered(remembered + (ok ? 1 : 0))
    setRevealed(false)
    setIndex(index + 1)
  }
  return (
    <div className="screen review">
      <div className="review-head">
        <button type="button" className="back" onClick={onDone}>
          <Icon name="close" size={20} />
          Закончить
        </button>
        <span className="review-count">
          Фраза {index + 1} из {queue.length}
        </span>
      </div>
      <div className="flash">
        <div className="flash-hint">Как сказать правильно?</div>
        <div className="flash-said" lang={target().id}>
          <del>{m.said}</del>
        </div>
        <Reading text={m.said} />
        <div className="flash-line" />
        {revealed ? (
          <>
            <div className="flash-word" lang={target().id}>
              {m.fixed}
            </div>
            <Reading text={m.fixed} />
            <button type="button" className="listen" onClick={() => say(m.fixed)}>
              <Icon name="speaker" size={22} />
              Прослушать
            </button>
            {m.explanation && <div className="flash-tr">{m.explanation}</div>}
          </>
        ) : (
          <div className="flash-hint">Скажите вслух, как правильно, потом проверьте себя</div>
        )}
      </div>
      {revealed ? (
        <div className="answers">
          <button type="button" className="btn secondary" onClick={() => answer(false)}>
            Не помню
          </button>
          <button type="button" className="btn" onClick={() => answer(true)}>
            Помню
          </button>
        </div>
      ) : (
        <button type="button" className="btn" onClick={() => setRevealed(true)}>
          Показать
        </button>
      )}
    </div>
  )
}

interface Session {
  queue: Word[]
  index: number
  revealed: boolean
  remembered: number
  heard?: { text: string; ok: boolean } | null // что распознано, когда слово сказали вслух
}

// Хорошо знакомое слово спрашиваем наоборот: по-русски → сказать по-английски вслух.
const REVERSE_BOX = 3
// Для корейского пробелы не важны (распознавание ставит их по-разному), поэтому их убираем.
const norm = (s: string) => {
  const t = s.toLowerCase().replace(/[^a-z'\uAC00-\uD7A3 ]+/g, ' ').replace(/\s+/g, ' ').trim()
  return /[\uAC00-\uD7A3]/.test(t) ? t.replace(/ /g, '') : t
}

export default function Dictionary({ profile, active }: { profile: Profile; active: boolean }) {
  const say = (text: string) => readAloud(text)
  const [init] = useState(() => seedAndLoad(profile.level))
  const [words, setWords] = useState<Word[]>(init.words)
  const [saveError, setSaveError] = useState<string | null>(init.ok ? null : STORAGE_FULL)
  const [query, setQuery] = useState('')
  const [en, setEn] = useState('')
  const [ru, setRu] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [hearing, setHearing] = useState(false) // идёт «Сказать вслух»: второе нажатие не должно открыть ответ
  const [picked, setPicked] = useState<string | null>(null) // null — «Все»
  const [mistakes, setMistakes] = useState(loadMistakes)
  const [mQueue, setMQueue] = useState<Mistake[] | null>(null)

  useEffect(() => {
    if (!active) return
    setWords(loadWords())
    setMistakes(loadMistakes())
  }, [active])

  const sections = sectionsOf(words)
  // Если в выбранной теме не осталось слов, показываем всё.
  const section = picked && sections.some((x) => x.name === picked) ? picked : null
  const inSection = section ? words.filter((w) => topicOf(w) === section) : words
  const nowMs = Date.now()
  const due = dueWords(inSection, nowMs)
  const dueM = dueMistakes(mistakes, nowMs)
  const q = query.trim().toLowerCase()
  const shown = q
    ? inSection.filter((w) => w.word.toLowerCase().includes(q) || w.translation.toLowerCase().includes(q))
    : inSection

  function submitWord(e: React.FormEvent) {
    e.preventDefault()
    if (!en.trim() || !ru.trim()) {
      setFormError('Заполните оба поля: слово и перевод.')
      return
    }
    const key = en.trim().toLowerCase()
    if (loadWords().some((w) => w.word.toLowerCase() === key)) {
      setFormError('Такое слово уже есть')
      return
    }
    setFormError(null)
    const r = addWordChecked(en, ru.trim(), undefined, section && section !== GENERAL_TOPIC ? section : undefined)
    if (!r.ok) {
      setSaveError(STORAGE_FULL)
      return
    }
    setSaveError(null)
    setWords(r.words)
    setEn('')
    setRu('')
  }

  function remove(w: Word) {
    if (!confirm(`Удалить слово «${w.word}»?`)) return
    const next = loadWords().filter((x) => x.id !== w.id)
    if (!saveWords(next)) {
      setSaveError(STORAGE_FULL)
      return
    }
    setSaveError(null)
    setWords(next)
  }

  function addLevel() {
    const { added, ok } = addLevelWords(profile.level)
    setWords(loadWords())
    if (!ok) {
      setSaveError(STORAGE_FULL)
      setNotice(null)
      return
    }
    setSaveError(null)
    setNotice(added > 0 ? `Добавлено: ${added}` : 'Все слова уже в словаре')
  }

  function startReview() {
    setSession({ queue: shuffle(due).slice(0, SESSION_SIZE), index: 0, revealed: false, remembered: 0 })
  }

  function answer(ok: boolean) {
    if (!session) return
    const card = session.queue[session.index]
    const stored = loadWords()
    const current = stored.find((w) => w.id === card.id)
    if (current) {
      const updated = review(current, ok, Date.now())
      const next = stored.map((w) => (w.id === updated.id ? updated : w))
      if (saveWords(next)) {
        setSaveError(null)
        setWords(next)
      } else {
        setSaveError(STORAGE_FULL)
      }
    }
    setSession({
      ...session,
      index: session.index + 1,
      revealed: false,
      heard: null,
      remembered: session.remembered + (ok ? 1 : 0),
    })
  }

  async function speakAnswer(card: Word) {
    if (hearing) return
    setHearing(true)
    let text = ''
    try {
      text = await listen()
    } catch {
      text = ''
    }
    setHearing(false)
    setSession((s) => {
      if (!s || s.queue[s.index]?.id !== card.id) return s
      const w = norm(card.word)
      // Корейское слово ищем по основе: 먹다 засчитываем и за 먹어요.
      const ok = !!text && (/[\uAC00-\uD7A3]/.test(w)
        ? norm(text).includes(w.length > 1 && w.endsWith('다') ? w.slice(0, -1) : w)
        : ` ${norm(text)} `.includes(` ${w} `))
      return { ...s, revealed: true, heard: { text, ok } }
    })
  }

  if (mQueue) {
    return (
      <MistakeReview
        queue={mQueue}
        say={say}
        onDone={() => {
          setMQueue(null)
          setMistakes(loadMistakes())
        }}
      />
    )
  }

  if (session) {
    const total = session.queue.length
    if (session.index >= total) {
      return (
        <div className="screen stack">
          <h1>Готово</h1>
          <p className="summary">
            Помню: {session.remembered}, повторить ещё: {total - session.remembered}
          </p>
          <button type="button" className="btn" onClick={() => setSession(null)}>
            Готово
          </button>
        </div>
      )
    }
    const card = session.queue[session.index]
    const reverse = card.box >= REVERSE_BOX
    return (
      <div className="screen review">
        <div className="review-head">
          <button type="button" className="back" onClick={() => setSession(null)}>
            <Icon name="close" size={20} />
            Закончить
          </button>
          <span className="review-count">
            Карточка {session.index + 1} из {total}
          </span>
        </div>
        <div className="review-bar" aria-hidden="true">
          <span style={{ width: `${Math.round(((session.index + 1) / total) * 100)}%` }} />
        </div>
        {reverse ? (
          <div className="flash">
            <div className="flash-word">{card.translation}</div>
            {!session.revealed && canListen() && (
              <button type="button" className="listen" disabled={hearing} onClick={() => void speakAnswer(card)}>
                <Icon name="mic" size={22} />
                {hearing ? 'Слушаю…' : 'Сказать вслух'}
              </button>
            )}
            <div className="flash-line" />
            {session.heard && (
              <p className={`flash-heard ${session.heard.ok ? 'ok' : 'no'}`} role="status">
                {session.heard.ok ? 'Верно' : session.heard.text ? `Услышала: «${session.heard.text}»` : 'Не расслышала'}
              </p>
            )}
            {session.revealed ? (
              <>
                <div className="flash-tr" lang={target().id}>
                  {card.word}
                </div>
                <Reading text={card.word} />
                <button type="button" className="listen" onClick={() => say(card.word)}>
                  <Icon name="speaker" size={22} />
                  Прослушать
                </button>
              </>
            ) : (
              <div className="flash-hint">Скажите это {target().ruIn} вслух</div>
            )}
          </div>
        ) : (
          <div className="flash">
            <div className="flash-word" lang={target().id}>
              {card.word}
            </div>
            <Reading text={card.word} />
            <button type="button" className="listen" onClick={() => say(card.word)}>
              <Icon name="speaker" size={22} />
              Прослушать
            </button>
            <div className="flash-line" />
            {session.revealed ? (
              <div className="flash-tr">{card.translation}</div>
            ) : (
              <div className="flash-hint">Вспомните, как это по-русски</div>
            )}
          </div>
        )}
        {session.revealed ? (
          <div className="answers">
            <button type="button" className="btn secondary" onClick={() => answer(false)}>
              Не помню
            </button>
            <button type="button" className="btn" onClick={() => answer(true)}>
              Помню
            </button>
          </div>
        ) : (
          <button type="button" className="btn" onClick={() => setSession({ ...session, revealed: true })}>
            {reverse ? 'Показать ответ' : 'Показать перевод'}
          </button>
        )}
        {saveError && (
          <p className="error" role="alert">
            {saveError}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="screen stack">
      <div>
        <h1>Словарь</h1>
        <p className="hint">Слов: {words.length}</p>
      </div>

      {sections.length > 0 && (
        <div className="dict-sections" role="group" aria-label="Темы">
          <button type="button" aria-pressed={section === null} onClick={() => setPicked(null)}>
            Все <span className="ds-count">{words.length}</span>
          </button>
          {sections.map((x) => (
            <button key={x.name} type="button" aria-pressed={section === x.name} onClick={(e) => {
                setPicked(x.name)
                e.currentTarget.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
              }}>
              {x.name} <span className="ds-count">{x.count}</span>
            </button>
          ))}
        </div>
      )}

      <div>
        <button type="button" className="btn" disabled={due.length === 0} onClick={startReview}>
          Повторить ({Math.min(due.length, SESSION_SIZE)})
        </button>
        {due.length === 0 && <p className="hint dict-done">На сегодня всё повторено</p>}
      </div>

      {mistakes.length > 0 && (
        <div>
          <button
            type="button"
            className="btn secondary"
            disabled={dueM.length === 0}
            onClick={() => setMQueue(shuffle(dueM).slice(0, SESSION_SIZE))}
          >
            Мои ошибки ({Math.min(dueM.length, SESSION_SIZE)})
          </button>
          <p className="hint dict-done">
            {dueM.length === 0 ? 'Ошибки на сегодня повторены' : `Фразы, которые ${target().teacherRu.nom} исправила. Повторите правильный вариант.`}
          </p>
        </div>
      )}

      <input
        type="text"
        aria-label="Поиск"
        placeholder="Поиск по словам"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {words.length > 0 && shown.length === 0 && <p className="hint">Ничего не найдено.</p>}
      <ul className="word-list">
        {shown.map((w) => (
          <li key={w.id} className="word-row">
            <div className="word-main">
              <div className="word-en" lang={target().id}>
                {w.word}
                <Reading text={w.word} />
              </div>
              <div className="word-ru">{w.translation}</div>
              <div className="word-box">
                <span className="dots" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <span key={n} className={n <= w.box ? 'dot on' : 'dot'} />
                  ))}
                </span>
                Выучено на {w.box} из 5
              </div>
            </div>
            <button type="button" className="speak-round" aria-label={`Произношение: ${w.word}`} onClick={() => say(w.word)}>
              <Icon name="speaker" size={22} />
            </button>
            <button type="button" className="del" aria-label={`Удалить ${w.word}`} onClick={() => remove(w)}>
              <Icon name="close" size={20} />
            </button>
          </li>
        ))}
      </ul>

      {saveError && (
        <p className="error" role="alert">
          {saveError}
        </p>
      )}

      <form className="add-form stack" onSubmit={submitWord} noValidate>
        <h2>Добавить слово</h2>
        <input
          type="text"
          aria-label={`${target().ruIn[0].toUpperCase()}${target().ruIn.slice(1)}`}
          placeholder={`${target().ruIn[0].toUpperCase()}${target().ruIn.slice(1)}`}
          value={en}
          onChange={(e) => setEn(e.target.value)}
        />
        <input
          type="text"
          aria-label="По-русски"
          placeholder="Перевод по-русски"
          value={ru}
          onChange={(e) => setRu(e.target.value)}
        />
        {formError && (
          <p className="error" role="alert">
            {formError}
          </p>
        )}
        <button type="submit" className="btn">
          Добавить слово
        </button>
      </form>

      <button type="button" className="btn secondary" onClick={addLevel}>
        Добавить слова уровня {profile.level}
      </button>
      {notice && (
        <p className="hint" role="status">
          {notice}
        </p>
      )}
    </div>
  )
}
