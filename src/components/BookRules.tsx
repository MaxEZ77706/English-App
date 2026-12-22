import { useState } from 'react'
import type { BookInfo } from '../data/lessons'
import { exercisesFor } from '../data/ko/practice'
import { loadPractice, makeQuestions, savePractice, type Question } from '../lib/practice'
import Practice from './Practice'
import Reading from './Reading'
import Icon from './Icon'

const rulesWord = (n: number) => {
  const d = n % 10
  const h = n % 100
  if (d === 1 && h !== 11) return 'правило'
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return 'правила'
  return 'правил'
}

// Правила грамматики урока по книге: как строится форма, пример и перевод. Свёрнуто, открывается нажатием.
export default function BookRules({
  grammar,
  title = 'Грамматика урока',
  compact = false,
  onAsk,
  practice = true,
}: {
  grammar: BookInfo['grammar']
  title?: string
  compact?: boolean
  // Открыть чат, где учитель объясняет это правило и отвечает на вопросы.
  onAsk?: (rule: BookInfo['grammar'][number]) => void
  // Во время голосового урока тренировки нет: учитель сам даёт задания.
  practice?: boolean
}) {
  const [results, setResults] = useState(loadPractice)
  const [open, setOpen] = useState<{ form: string; questions: Question[] } | null>(null)
  if (grammar.length === 0) return null
  return (
    <details className={`rules${compact ? ' compact' : ''}`} onToggle={() => setResults(loadPractice())}>
      <summary>
        <span className="rules-title">{title}</span>
        <span className="rules-count">
          {grammar.length} {rulesWord(grammar.length)}
        </span>
      </summary>
      <ol className="rules-list">
        {grammar.map((g) => (
          <li key={g.form} className="rule">
            <div className="rule-head">
              <span className="rule-form" lang="ko">
                {g.form}
              </span>
              {results[g.form] && (
                <span className="rule-score">
                  Верно {results[g.form].right} из {results[g.form].total}
                </span>
              )}
            </div>
            <p className="rule-ru">
              {/* «1) … 2) …» — каждый шаг правила с новой строки */}
              {g.ru.split(/ (?=\d\) )/).map((part, i) => (
                <span key={i} className="rule-step">
                  {part}
                </span>
              ))}
            </p>
            <p className="rule-ex">
              <span lang="ko">{g.example}</span> <Reading text={g.example} />
              <span className="rule-ex-ru">{g.exampleRu}</span>
            </p>
            {practice && open?.form === g.form ? (
              <Practice
                questions={open.questions}
                onClose={() => setOpen(null)}
                onDone={(right, total) => {
                  setResults(savePractice(g.form, right, total))
                  setOpen(null)
                }}
              />
            ) : (
              <div className="rule-btns">
                {practice && exercisesFor(g.form).length > 0 && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setOpen({ form: g.form, questions: makeQuestions(exercisesFor(g.form)) })}
                  >
                    Потренироваться
                  </button>
                )}
                {onAsk && (
                  <button type="button" className="btn secondary" onClick={() => onAsk(g)}>
                    <Icon name="chat" size={18} />
                    Спросить о правиле
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ol>
    </details>
  )
}
