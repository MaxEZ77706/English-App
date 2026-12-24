import { target } from '../lib/target'
import type { TopicWord } from '../lib/prompt'
import Reading from './Reading'

// Полоска новых слов урока: английское слово и перевод. Слова уже сохранены в словарь.
export default function TopicWords({ words }: { words: TopicWord[] }) {
  if (words.length === 0) return null
  return (
    <section className="topic-words" aria-label="Новые слова">
      <span className="topic-words-label">Новые слова:</span>
      <ul>
        {words.map((w) => (
          <li key={w.word}>
            <span lang={target().id}>{w.word}</span> <Reading text={w.word} /> <span className="tw-ru">{w.translation}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
