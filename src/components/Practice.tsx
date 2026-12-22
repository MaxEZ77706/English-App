import { useState } from 'react'
import { fullPhrase, type Question } from '../lib/practice'
import { readAloud } from '../lib/readAloud'
import Reading from './Reading'

// Тренировка по одному правилу: выбрать верный вариант и сразу увидеть, почему так.
// Задание с ошибкой вернётся в конце, пока не получится; в счёт идёт первая попытка.
export default function Practice({
  questions,
  onDone,
  onClose,
}: {
  questions: Question[]
  onDone: (right: number, total: number) => void
  onClose: () => void
}) {
  const [queue, setQueue] = useState(questions)
  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const [right, setRight] = useState(0)
  const total = questions.length
  const q = queue[index]
  const again = index >= total

  function pick(o: string) {
    setPicked(o)
    if (o === q.answer) {
      if (!again) setRight(right + 1)
    } else setQueue([...queue, q])
  }

  function next() {
    if (index + 1 >= queue.length) return onDone(right, total)
    setPicked(null)
    setIndex(index + 1)
  }

  return (
    <div className="practice">
      <div className="practice-head">
        <span>{again ? 'Повторим ещё раз' : `Задание ${index + 1} из ${total}`}</span>
        <button type="button" className="practice-close" onClick={onClose}>
          Закрыть
        </button>
      </div>
      <p className="practice-q" lang="ko">
        {q.ko}
      </p>
      <p className="practice-ru">{q.ru}</p>
      <div className="listen-options">
        {q.options.map((o) => (
          <button
            key={o}
            type="button"
            className={`btn secondary practice-option${picked !== null && o === q.answer ? ' right' : ''}${picked === o && o !== q.answer ? ' wrong' : ''}`}
            disabled={picked !== null}
            onClick={() => pick(o)}
          >
            <span>{o}</span>
            <Reading text={o} />
          </button>
        ))}
      </div>
      {picked !== null && (
        <>
          <div className="practice-why" role="status">
            <strong>{picked === q.answer ? 'Верно.' : `Правильно: ${q.answer}.`}</strong> {q.why}
          </div>
          <div className="rule-btns">
            <button type="button" className="btn" onClick={next}>
              {index + 1 >= queue.length ? 'Готово' : 'Дальше'}
            </button>
            <button type="button" className="btn secondary" onClick={() => readAloud(fullPhrase(q))}>
              Прослушать
            </button>
          </div>
        </>
      )}
    </div>
  )
}
