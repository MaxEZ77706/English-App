import { readingOf } from '../lib/korean'

// Как читать корейское: та же фраза русскими буквами, мелко под хангылем. Для английского ничего не выводит.
export default function Reading({ text, className = '' }: { text: string; className?: string }) {
  const r = readingOf(text)
  if (!r) return null
  return <span className={`reading ${className}`.trim()}>[{r}]</span>
}
