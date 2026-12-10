import { markEnglish } from '../lib/teacher/lang'

// Фраза, где английские куски выделены цветом: сразу видно, где English, а где русский.
export default function Said({ text }: { text: string }) {
  return (
    <>
      {markEnglish(text).map((p, i) =>
        p.en ? (
          <span key={i} className="en" lang="en">
            {p.text}
          </span>
        ) : (
          p.text
        ),
      )}
    </>
  )
}
