import { useState } from 'react'
import { target } from '../lib/target'
import Reading from './Reading'
import type { TopicWord } from '../lib/prompt'
import Icon from './Icon'

// Фото слова, а если его нет или оно не загрузилось — эмодзи.
export function Picture({ word }: { word: TopicWord }) {
  const [broken, setBroken] = useState(false)
  if (word.photo && !broken) {
    return <img className="board-photo" src={word.photo} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} />
  }
  return (
    <span className="board-emoji" aria-hidden="true">
      {word.emoji || '•'}
    </span>
  )
}

// Доска урока: новое слово появляется, когда Анна его произносит. После урока видны все слова.
export default function Board({
  words,
  heard,
  current,
  done,
  onSay,
}: {
  words: TopicWord[]
  heard: Set<string>
  current: Set<string>
  done: boolean
  onSay?: (word: string) => void
}) {
  if (words.length === 0) return null
  const shown = words.filter((w) => done || heard.has(w.word.toLowerCase()))
  const left = words.length - shown.length
  return (
    // Во время урока (без кнопок «послушать») — плитки в два столбца, чтобы все слова помещались на экране.
    <section className={onSay ? 'board' : 'board compact'} aria-label="Доска">
      <div className="board-head">
        <span>Новые слова</span>
        <span className="board-count">
          {shown.length} из {words.length}
        </span>
      </div>
      <ul className="board-list">
        {shown.map((w) => (
          <li key={w.word} className={`board-word${current.has(w.word.toLowerCase()) ? ' now' : ''}`}>
            <Picture word={w} />
            <span className="board-en" lang="en">
              {w.word}
            </span>
            <Reading text={w.word} className="board-reading" />
            <span className="board-ru">{w.translation}</span>
            {onSay && (
              <button type="button" className="board-say" aria-label={`Послушать ${w.word}`} onClick={() => onSay(w.word)}>
                <Icon name="speaker" size={20} />
              </button>
            )}
          </li>
        ))}
        {Array.from({ length: left }, (_, i) => (
          <li key={`slot${i}`} className="board-slot" aria-hidden="true" />
        ))}
      </ul>
      {shown.some((w) => w.photo) && (
        // Просьба Pixabay: показывать, откуда фото.
        <p className="board-credit">
          Фото:{' '}
          <a href="https://pixabay.com" target="_blank" rel="noopener noreferrer">
            Pixabay
          </a>
        </p>
      )}
      {left > 0 && <p className="sr-only">Ещё слов: {left}. Они появятся, когда {target().teacherRu.nom} их скажет.</p>}
    </section>
  )
}
