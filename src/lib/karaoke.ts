// Караоке-подсветка: до какого символа реплики Анна уже договорила.
// Плеер знает только текущий кусок (segment) и долю прозвучавшего (frac); ищем кусок в реплике
// не раньше прошлой находки (from) и подсвечиваем до конца слова, которое звучит сейчас.
// Плеер склеивает слова одним пробелом, поэтому в реплике пробелы и переносы могут быть любыми.
export function spokenUpTo(message: string, segment: string, frac: number, from = 0): { pos: number; start: number } | null {
  const words = segment.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return null
  const re = new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'g')
  re.lastIndex = from
  const m = re.exec(message)
  if (!m) return null
  const start = m.index
  const inSeg = Math.round(Math.max(0, Math.min(1, frac)) * m[0].length)
  if (inSeg === 0) return { pos: start, start }
  let pos = start + inSeg
  // До конца текущего слова: подсвеченное слово — то, которое уже начали произносить.
  while (pos < message.length && !/\s/.test(message[pos])) pos++
  return { pos, start }
}
