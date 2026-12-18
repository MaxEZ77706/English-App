import { markEnglish } from '../lib/teacher/lang'

// Фраза, где английские куски выделены цветом: сразу видно, где English, а где русский.
// upTo — караоке: всё после этого символа Анна ещё не произнесла, оно приглушено.
export default function Said({ text, upTo }: { text: string; upTo?: number }) {
  const out: React.ReactNode[] = []
  let at = 0
  markEnglish(text).forEach((p, i) => {
    const end = at + p.text.length
    const cut = upTo === undefined ? end : Math.max(at, Math.min(end, upTo))
    const piece = (s: string, ahead: boolean, k: string) => {
      if (!s) return
      const cls = [p.en ? 'en' : '', ahead ? 'ahead' : ''].filter(Boolean).join(' ')
      out.push(
        cls ? (
          <span key={k} className={cls} lang={p.en ? 'en' : undefined}>
            {s}
          </span>
        ) : (
          s
        ),
      )
    }
    piece(p.text.slice(0, cut - at), false, `${i}a`)
    piece(p.text.slice(cut - at), true, `${i}b`)
    at = end
  })
  return <>{out}</>
}
