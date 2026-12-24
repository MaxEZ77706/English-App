import Face from '../components/Face'
import { target } from '../lib/target'
import Reading from '../components/Reading'
import Icon from '../components/Icon'
import Said from '../components/Said'
import TopicWords from '../components/TopicWords'
import { TOPICS, type Topic } from '../data/topics'
import { useEffect, useRef, useState } from 'react'
import { fetchTopicWords, sendChat, type ChatError } from '../lib/api'
import { chatRule, chatStart } from '../lib/prompt'
import type { BookInfo } from '../data/lessons'
import { readAloud } from '../lib/readAloud'
import { canListen, listen } from '../lib/speech'
import { addTopicWords, addWordChecked, loadChat, loadTopics, loadWords, saveChat, STORAGE_FULL } from '../lib/storage'
import type { ChatMsg, Profile } from '../lib/types'
import { addMistake } from '../lib/mistakes'

const ERRORS: Record<ChatError, string> = {
  limit: 'На сегодня лимит сообщений исчерпан, приходите завтра',
  network: 'Нет соединения с интернетом',
  too_long: 'Сообщение слишком длинное',
  server: 'Что-то пошло не так, попробуйте ещё раз',
}

const STARTERS: Record<Profile['level'], string[]> = {
  A1: ['Hello! How are you?', 'My name is Anna.', 'I like tea.'],
  A2: ['Hello! How are you?', 'What is your name?', 'I like to cook.'],
  B1: ['What did you do last weekend?', 'Tell me about your family.', 'What is your favourite food?'],
  B2: ['What did you do last weekend?', 'What are you reading these days?', 'Tell me about your best trip.'],
}

// Те же стартовые фразы по-корейски (вежливая речь на -요).
const STARTERS_KO: Record<Profile['level'], string[]> = {
  A1: ['안녕하세요! 잘 지내요?', '제 이름은 올가예요.', '차를 좋아해요.'],
  A2: ['안녕하세요! 이름이 뭐예요?', '저는 요리하는 것을 좋아해요.', '오늘 날씨가 좋아요.'],
  B1: ['주말에 뭐 했어요?', '가족에 대해 이야기해 주세요.', '제일 좋아하는 음식이 뭐예요?'],
  B2: ['주말에 뭐 했어요?', '요즘 무슨 책을 읽어요?', '가장 기억에 남는 여행에 대해 이야기해 주세요.'],
}

const keyOf = (w: string) => w.trim().toLowerCase()

export default function Chat({
  profile,
  active = true,
  ask = null,
}: {
  profile: Profile
  active?: boolean
  // Вопрос о правиле из карточки «Грамматика урока»; id меняется при каждом нажатии.
  ask?: { id: number; rule: BookInfo['grammar'][number] } | null
}) {
  const [msgs, setMsgs] = useState<ChatMsg[]>(loadChat)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [known, setKnown] = useState<Set<string>>(() => new Set(loadWords().map((w) => keyOf(w.word))))
  const [listening, setListening] = useState(false)
  const [micError, setMicError] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const genRef = useRef(0)
  const endRef = useRef<HTMLDivElement>(null)
  const mic = canListen()
  const chatTopic = msgs[0]?.hidden ? msgs[0] : undefined

  useEffect(() => {
    if (active) setKnown(new Set(loadWords().map((w) => keyOf(w.word))))
  }, [active])

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' })
  }, [msgs, busy, error])

  const update = (next: ChatMsg[]) => {
    setMsgs(next)
    setSaveError(saveChat(next) ? null : STORAGE_FULL)
  }

  async function request(history: ChatMsg[]) {
    const g = genRef.current
    setBusy(true)
    setError(null)
    try {
      const r = await sendChat(profile, history)
      if (g !== genRef.current) return
      update([...history, { role: 'assistant', text: r.reply, correction: r.correction, newWords: r.newWords }])
      const said = history.at(-1)
      if (r.correction && said?.role === 'user' && !said.hidden) addMistake(said.text, r.correction.fixed, r.correction.explanation)
    } catch (e) {
      if (g !== genRef.current) return
      const m = e instanceof Error ? e.message : 'server'
      setError(ERRORS[m as keyof typeof ERRORS] ?? ERRORS.server)
    } finally {
      if (g === genRef.current) setBusy(false)
    }
  }

  function send(text: string) {
    const t = text.trim()
    if (!t || busy) return
    const history: ChatMsg[] = [...msgs, { role: 'user', text: t }]
    update(history)
    setInput('')
    void request(history)
  }

  const retry = () => {
    if (!busy) void request(msgs)
  }

  // Чат на тему: ИИ подбирает новые слова, они уходят в словарь, Анна начинает разговор с ними.
  async function pickTopic(t: Topic) {
    if (busy) return
    const g = ++genRef.current
    setBusy(true)
    setError(null)
    const got = await fetchTopicWords(profile, t.en, loadWords().map((w) => w.word))
    if (g !== genRef.current) return
    // Показываем и учим только то, чего в словаре действительно не было.
    const r = addTopicWords(got, t.ru)
    const words = r.added.map((w) => ({ word: w.word, translation: w.translation }))
    if (!r.ok) setSaveError(STORAGE_FULL)
    setKnown(new Set(loadWords().map((w) => keyOf(w.word))))
    const opener: ChatMsg = { role: 'user', text: chatStart(t.en, words), hidden: true, topic: t.ru, words }
    update([opener])
    void request([opener])
  }

  // «Спросить Сору» у правила: новый разговор об этом правиле.
  const askedRef = useRef(0)
  useEffect(() => {
    if (!ask || ask.id === askedRef.current) return
    askedRef.current = ask.id
    if (msgs.some((m) => !m.hidden) && !confirm('Начать разговор о правиле? Текущая переписка будет удалена.')) return
    genRef.current++
    const opener: ChatMsg = { role: 'user', text: chatRule(ask.rule), hidden: true, topic: `правило ${ask.rule.form}`, rule: true }
    update([opener])
    void request([opener])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask])

  function newChat() {
    if (!confirm('Начать новый разговор? Текущая переписка будет удалена.')) return
    genRef.current++
    update([])
    setBusy(false)
    setError(null)
  }

  function learn(word: string, translation: string) {
    if (!addWordChecked(word, translation, undefined, chatTopic?.rule ? undefined : chatTopic?.topic).ok) {
      setSaveError(STORAGE_FULL)
      return
    }
    setSaveError(null)
    setKnown((k) => new Set(k).add(keyOf(word)))
  }

  async function dictate() {
    if (listening) return
    setListening(true)
    setMicError(false)
    try {
      const t = await listen()
      if (t) setInput((v) => (v ? v + ' ' : '') + t)
    } catch {
      setMicError(true)
    } finally {
      setListening(false)
    }
  }

  const lastIsUser = msgs.length > 0 && msgs[msgs.length - 1].role === 'user'

  return (
    <div className="chat">
      <header className="chat-head">
        <span className="chat-face" aria-hidden="true">
          <Face />
        </span>
        <div className="chat-who">
          <h1>{target().teacherRu.nom}</h1>
          <span>Переписка {target().ruIn}</span>
        </div>
        {msgs.length > 0 && (
          <button type="button" className="chat-new" onClick={newChat}>
            Новый разговор
          </button>
        )}
      </header>

      <div className="chat-list" aria-live="polite">
        {chatTopic?.topic && (
          <div className="chat-topic">
            <p className="chat-topic-name">Тема: {chatTopic.topic}</p>
            <TopicWords words={chatTopic.words ?? []} />
          </div>
        )}
        {msgs.length === 0 && !busy && (
          <div className="chat-topics">
            <p>Выберите тему, и {target().teacherRu.nom} подберёт к ней новые слова:</p>
            <div className="chat-topic-list">
              {[...TOPICS, ...loadTopics()].map((t) => (
                <button key={t.id} type="button" className="starter" onClick={() => void pickTopic(t)}>
                  {t.ru}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.length === 0 && !busy && (
          <div className="chat-empty">
            <p>Здравствуйте! Напишите что-нибудь {target().ruIn} — я отвечу и мягко подскажу, если где-то можно сказать лучше. Или выберите фразу:</p>
            {(profile.lang === 'ko' ? STARTERS_KO : STARTERS)[profile.level].map((s) => (
              <button key={s} type="button" className="starter" onClick={() => send(s)} disabled={busy}>
                {s}
              </button>
            ))}
          </div>
        )}

        {msgs.map((m, i) =>
          m.hidden ? null : m.role === 'user' ? (
            <div key={i} className="msg user">
              <div className="bubble">{m.text}</div>
            </div>
          ) : (
            <div key={i} className="msg bot">
              <div className="bubble">
                <Said text={m.text} />
                <Reading text={m.text} className="line-reading" />
                <button type="button" className="listen" onClick={() => readAloud(m.text)}>
                  <Icon name="speaker" size={20} />
                  Прослушать
                </button>
              </div>
              {m.correction && (
                <div className="fix">
                  <div className="fix-label">Лучше сказать</div>
                  <div className="fix-text" lang={target().id}>
                    {m.correction.fixed}
                  </div>
                  <Reading text={m.correction.fixed} />
                  <div className="fix-why">{m.correction.explanation}</div>
                </div>
              )}
              {m.newWords && m.newWords.length > 0 && (
                <div className="chips">
                  {m.newWords.map((w, wi) =>
                    known.has(keyOf(w.word)) ? (
                      <span key={`${w.word}-${wi}`} className="chip done">
                        <Icon name="check" size={18} /> {w.word} в словаре
                      </span>
                    ) : (
                      <button key={`${w.word}-${wi}`} type="button" className="chip" onClick={() => learn(w.word, w.translation)}>
                        + {w.word} — {w.translation}
                      </button>
                    ),
                  )}
                </div>
              )}
            </div>
          ),
        )}

        {busy && (
          <div className="msg bot" role="status" aria-label="Печатает">
            <div className="bubble typing">
              <span /> <span /> <span />
            </div>
          </div>
        )}

        {(error || (lastIsUser && !busy)) && (
          <div className="chat-error" role={error ? 'alert' : undefined}>
            {error && <p>{error}</p>}
            {lastIsUser && !busy && (
              <button type="button" className="btn secondary" onClick={retry}>
                Повторить
              </button>
            )}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {saveError && <p className="error" role="alert" style={{ padding: '0 20px' }}>{saveError}</p>}
      {listening && <p className="hint" role="status" style={{ padding: '0 20px' }}>Слушаю…</p>}
      {micError && !listening && <p className="error" role="status" style={{ padding: '0 20px' }}>Не удалось распознать речь</p>}
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault()
          send(input)
        }}
      >
        <textarea
          aria-label="Ваше сообщение"
          rows={2}
          maxLength={2000}
          placeholder={`Напишите ${target().ruIn}…`}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send(input)
            }
          }}
        />
        <div className="composer-row">
          {mic && (
            <button type="button" className="icon-btn" aria-label="Говорить" disabled={busy || listening} onClick={dictate}>
              <Icon name="mic" />
            </button>
          )}
          <button type="submit" className="send-btn" disabled={busy || !input.trim()}>
            Отправить
          </button>
        </div>
      </form>
    </div>
  )
}
