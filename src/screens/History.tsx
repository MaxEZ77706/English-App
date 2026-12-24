import { target } from '../lib/target'
import { useState } from 'react'
import Reading from '../components/Reading'
import Icon from '../components/Icon'
import { loadHistory, type PastLesson } from '../lib/history'
import { readAloud } from '../lib/readAloud'

const when = (at: number) =>
  new Date(at).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

// Прошлые голосовые уроки: список и сам разговор, реплики Анны можно переслушать.
export default function History({ onClose, say = readAloud }: { onClose: () => void; say?: (t: string) => void }) {
  const [list] = useState(loadHistory)
  const [open, setOpen] = useState<PastLesson | null>(null)

  if (open) {
    return (
      <div className="screen stack history">
        <button type="button" className="back" onClick={() => setOpen(null)}>
          <Icon name="close" size={20} />
          К списку
        </button>
        <div>
          <h1>{open.title}</h1>
          <p className="hint">{when(open.at)}</p>
        </div>
        <div className="history-lines">
          {open.lines.map((l, i) =>
            l.role === 'assistant' ? (
              <div key={i} className="line teacher">
                <span lang={target().id}>{l.text}</span>
                <Reading text={l.text} />
                <button type="button" className="slow-btn" onClick={() => say(l.text)}>
                  <Icon name="speaker" size={20} />
                  Прослушать
                </button>
              </div>
            ) : (
              <div key={i} className="line me">
                <div className="said">{l.text}</div>
                {l.fixed && (
                  <div className="fix">
                    <div className="fix-label">Лучше сказать</div>
                    <div className="fix-text" lang={target().id}>
                      {l.fixed}
                    </div>
                    <Reading text={l.fixed} />
                  </div>
                )}
              </div>
            ),
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="screen stack history">
      <button type="button" className="back" onClick={onClose}>
        <Icon name="close" size={20} />
        Закрыть
      </button>
      <h1>Прошлые уроки</h1>
      {list.length === 0 && <p className="hint">Здесь появятся ваши голосовые уроки.</p>}
      <ul className="history-list">
        {list.map((p) => (
          <li key={p.id}>
            <button type="button" className="topic" onClick={() => setOpen(p)}>
              <span>
                <span className="history-title">{p.title}</span>
                <span className="history-when">{when(p.at)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
