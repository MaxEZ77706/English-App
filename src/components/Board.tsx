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

// Сколько слов видно во время урока, пока доску не раскрыли: остальное место нужно тексту разговора.
export const RECENT = 2

// Доска урока: новое слово появляется, когда Анна его произносит. После урока видны все слова.
export default function Board({
  words,
  heard,
  current,
  recent = [],
  done,
  onSay,
}: {
  words: TopicWord[]
  heard: Set<string>
  current: Set<string>
  recent?: string[] // последние прозвучавшие слова, свежие первыми
  done: boolean
  onSay?: (word: string) => void
}) {
  const [all, setAll] = useState(false)
  if (words.length === 0) return null
  const shown = words.filter((w) => done || heard.has(w.word.toLowerCase()))
  const left = words.length - shown.length
  const live = !onSay
  // Азбука открыта сразу: пока буквы не прозвучали, показываем первые по порядку.
  const last = recent.flatMap((k) => shown.filter((w) => w.word.toLowerCase() === k))
  const brief = [...last, ...shown.filter((w) => !last.includes(w))].slice(0, RECENT)
  const listed = live && !all ? brief : shown
  return (
    // Во время урока (без кнопок «послушать») — только последние слова; все открываются кнопкой и прокручиваются.
    <section className={live ? 'board compact' : 'board'} aria-label="Доска">
      <div className="board-head">
        <span>Новые слова</span>
        <span className="board-count">
          {shown.length} из {words.length}
        </span>
        {live && shown.length > RECENT && (
          <button type="button" className="board-all" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? 'Свернуть' : 'Все слова'}
          </button>
        )}
      </div>
      <ul className="board-list">
        {listed.map((w) => (
          <li key={w.word} className={`board-word${current.has(w.word.toLowerCase()) ? ' now' : ''}`}>
            <Picture word={w} />
            <span className="board-en" lang={target().id}>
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
        {!live &&
          Array.from({ length: left }, (_, i) => <li key={`slot${i}`} className="board-slot" aria-hidden="true" />)}
      </ul>
      {listed.some((w) => w.photo) && (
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
