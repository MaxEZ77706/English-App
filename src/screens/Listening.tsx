import { target } from '../lib/target'
import { useState } from 'react'
import Reading from '../components/Reading'
import Icon from '../components/Icon'
import type { Dialogue } from '../data/dialogues'
import { readAloud } from '../lib/readAloud'

type Say = (text: string, opts?: { slow?: boolean }) => void

// Тренировка на слух: сначала слушаем реплику (можно медленнее), текст и перевод — только по кнопке.
export default function Listening({ dialogue, onClose, say = readAloud }: { dialogue: Dialogue; onClose: () => void; say?: Say }) {
  const [index, setIndex] = useState(0)
  const [shown, setShown] = useState(false)
  const [picked, setPicked] = useState<number | null>(null)
  const total = dialogue.lines.length
  const q = dialogue.question

  const head = (label: string) => (
    <div className="review-head">
      <button type="button" className="back" onClick={onClose}>
        <Icon name="close" size={20} />
        Закончить
      </button>
      <span className="review-count">{label}</span>
    </div>
  )

  if (index >= total) {
    return (
      <div className="screen review listening">
        {head('Вопрос')}
        <div className="flash">
          <div className="flash-hint">{q.ru}</div>
          <div className="listen-options">
            {q.options.map((o, i) => (
              <button
                key={o}
                type="button"
                className={`btn secondary${picked !== null && i === q.answer ? ' right' : ''}${picked === i && i !== q.answer ? ' wrong' : ''}`}
                disabled={picked !== null}
                onClick={() => setPicked(i)}
              >
                {o}
              </button>
            ))}
          </div>
          {picked !== null && (
            <p className="listen-result" role="status">
              {picked === q.answer ? 'Верно. Вы хорошо поняли диалог.' : `Правильный ответ: ${q.options[q.answer]}.`}
            </p>
          )}
        </div>
        {picked !== null && (
          <div className="answers">
            <button
              type="button"
              className="btn secondary"
              onClick={() => {
                setIndex(0)
                setShown(false)
                setPicked(null)
              }}
            >
              Ещё раз
            </button>
            <button type="button" className="btn" onClick={onClose}>
              Готово
            </button>
          </div>
        )}
      </div>
    )
  }

  const line = dialogue.lines[index]
  return (
    <div className="screen review listening">
      {head(`Реплика ${index + 1} из ${total}`)}
      <div className="review-bar" aria-hidden="true">
        <span style={{ width: `${Math.round(((index + 1) / total) * 100)}%` }} />
      </div>
      <div className="flash">
        <div className="listen-btns">
          <button type="button" className="listen" onClick={() => say(line.en)}>
            <Icon name="speaker" size={22} />
            Прослушать
          </button>
          <button type="button" className="listen" onClick={() => say(line.en, { slow: true })}>
            <Icon name="repeat" size={22} />
            Медленнее
          </button>
        </div>
        <div className="flash-line" />
        {shown ? (
          <>
            <div className="flash-word listen-en" lang={target().id}>
              {line.en}
            </div>
            <Reading text={line.en} />
            <div className="flash-tr">{line.ru}</div>
          </>
        ) : (
          <div className="flash-hint">Послушайте и попробуйте понять без текста</div>
        )}
      </div>
      <div className="answers">
        {!shown && (
          <button type="button" className="btn secondary" onClick={() => setShown(true)}>
            Показать текст
          </button>
        )}
        <button
          type="button"
          className="btn"
          onClick={() => {
            setIndex(index + 1)
            setShown(false)
            if (index + 1 < total) say(dialogue.lines[index + 1].en)
          }}
        >
          Дальше
        </button>
      </div>
    </div>
  )
}
