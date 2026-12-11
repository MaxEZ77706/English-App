// Сравнение фразы ученика с исправленной по словам: что убрать (del), что добавить (add).
export type Piece = { text: string; kind: 'same' | 'del' | 'add' }

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '')

export function wordDiff(said: string, fixed: string): Piece[] {
  const a = said.trim().split(/\s+/).filter(Boolean)
  const b = fixed.trim().split(/\s+/).filter(Boolean)
  // Таблица длин общей подпоследовательности.
  const L = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      L[i][j] = norm(a[i]) === norm(b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const out: Piece[] = []
  const push = (text: string, kind: Piece['kind']) => {
    const last = out[out.length - 1]
    if (last && last.kind === kind) last.text += ' ' + text
    else out.push({ text, kind })
  }
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (norm(a[i]) === norm(b[j])) {
      push(b[j], 'same') // показываем вариант с правильной пунктуацией и регистром
      i++
      j++
    } else if (L[i + 1][j] >= L[i][j + 1]) push(a[i++], 'del')
    else push(b[j++], 'add')
  }
  while (i < a.length) push(a[i++], 'del')
  while (j < b.length) push(b[j++], 'add')
  return out
}
