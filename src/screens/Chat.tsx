import { useEffect, useRef, useState } from 'react'
import { sendChat, type ChatError } from '../lib/api'
import { canListen, listen, speak } from '../lib/speech'
import { addWord, loadChat, loadWords, saveChat } from '../lib/storage'
import type { ChatMsg, Profile } from '../lib/types'

const ERRORS: Record<Exclude<ChatError, 'bad_code'>, string> = {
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

const keyOf = (w: string) => w.trim().toLowerCase()

export default function Chat({
  profile,
  code,
  onBadCode,
  active = true,
}: {
  profile: Profile
  code: string
  onBadCode: () => void
  active?: boolean
}) {
  const [msgs, setMsgs] = useState<ChatMsg[]>(loadChat)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [known, setKnown] = useState<Set<string>>(() => new Set(loadWords().map((w) => keyOf(w.word))))
  const [listening, setListening] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const mic = canListen()

  useEffect(() => {
    if (active) setKnown(new Set(loadWords().map((w) => keyOf(w.word))))
  }, [active])

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' })
  }, [msgs, busy, error])

  const update = (next: ChatMsg[]) => {
    setMsgs(next)
    saveChat(next)
  }

  async function request(history: ChatMsg[]) {
    setBusy(true)
    setError(null)
    try {
      const r = await sendChat(code, profile, history)
      update([...history, { role: 'assistant', text: r.reply, correction: r.correction, newWords: r.newWords }])
    } catch (e) {
      const m = e instanceof Error ? e.message : 'server'
      if (m === 'bad_code') onBadCode()
      else setError(ERRORS[m as keyof typeof ERRORS] ?? ERRORS.server)
    } finally {
      setBusy(false)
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

  function newChat() {
    if (!confirm('Начать новый разговор? Текущая переписка будет удалена.')) return
    update([])
    setError(null)
  }

  function learn(word: string, translation: string) {
    addWord(word, translation)
    setKnown((k) => new Set(k).add(keyOf(word)))
  }

  async function dictate() {
    if (listening) return
    setListening(true)
    try {
      const t = await listen('en-US')
      if (t) setInput((v) => (v ? v + ' ' : '') + t)
    } catch {
      /* ignore */
    } finally {
      setListening(false)
    }
  }

  const lastIsUser = msgs.length > 0 && msgs[msgs.length - 1].role === 'user'

  return (
    <div className="chat">
      <header className="chat-head">
        <h1>Разговор</h1>
        {msgs.length > 0 && (
          <button type="button" className="chat-new" onClick={newChat}>
            Новый разговор
          </button>
        )}
      </header>

      <div className="chat-list" aria-live="polite">
        {msgs.length === 0 && (
          <div className="chat-empty">
            <p>Здравствуйте! Напишите что-нибудь по-английски — я отвечу и мягко подскажу, если где-то можно сказать лучше. Или выберите фразу:</p>
            {STARTERS[profile.level].map((s) => (
              <button key={s} type="button" className="starter" onClick={() => send(s)} disabled={busy}>
                {s}
              </button>
            ))}
          </div>
        )}

        {msgs.map((m, i) =>
          m.role === 'user' ? (
            <div key={i} className="msg user">
              <div className="bubble">{m.text}</div>
            </div>
          ) : (
            <div key={i} className="msg bot">
              <div className="bubble">
                {m.text}
                <button type="button" className="speak" aria-label="Прослушать" onClick={() => speak(m.text)}>
                  🔊
                </button>
              </div>
              {m.correction && (
                <div className="correction">
                  <div className="correction-label">✏️ Лучше сказать:</div>
                  <div className="correction-fixed">{m.correction.fixed}</div>
                  <div className="correction-why">{m.correction.explanation}</div>
                </div>
              )}
              {m.newWords && m.newWords.length > 0 && (
                <div className="chips">
                  {m.newWords.map((w) =>
                    known.has(keyOf(w.word)) ? (
                      <span key={w.word} className="chip done">
                        ✓ в словаре
                      </span>
                    ) : (
                      <button key={w.word} type="button" className="chip" onClick={() => learn(w.word, w.translation)}>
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

        {error && (
          <div className="chat-error" role="alert">
            <p>{error}</p>
            {lastIsUser && (
              <button type="button" className="btn secondary" onClick={retry} disabled={busy}>
                Повторить
              </button>
            )}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault()
          send(input)
        }}
      >
        <textarea
          aria-label="Ваше сообщение"
          rows={1}
          maxLength={2000}
          placeholder="Напишите по-английски…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send(input)
            }
          }}
        />
        {mic && (
          <button type="button" className="icon-btn" aria-label="Говорить" disabled={busy || listening} onClick={dictate}>
            🎤
          </button>
        )}
        <button type="submit" className="send-btn" disabled={busy || !input.trim()}>
          Отправить
        </button>
      </form>
    </div>
  )
}
