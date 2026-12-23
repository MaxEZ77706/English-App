// Что на экране сломано: выходит за край, перекрыто, обрезано. Пустой список — всё хорошо.
const MIN_TEXT = 100 // столько точек по высоте должно остаться тексту разговора

const name = (e: Element) => (e.textContent || e.className || e.tagName).toString().trim().replace(/\s+/g, ' ').slice(0, 40)
const visible = (e: Element) => (e as HTMLElement).offsetParent !== null && getComputedStyle(e).visibility !== 'hidden' && e.getClientRects().length > 0

export function findProblems(screen: string): string[] {
  const out: string[] = []
  const w = window.innerWidth
  if (window.scrollY > 1) out.push(`страница сдвинулась вверх на ${Math.round(window.scrollY)}`)
  if (document.documentElement.scrollWidth > w + 1) out.push(`экран шире телефона: ${document.documentElement.scrollWidth} из ${w}`)
  for (const e of document.querySelectorAll('button, h1, h2, h3, p, input, textarea, summary, li')) {
    if (!visible(e) || e.closest('.sr-only')) continue
    if (e.closest('.dict-sections')) continue // эту строку листают вбок
    const r = e.getBoundingClientRect()
    if (r.right > w + 1 || r.left < -1) out.push(`за краем: «${name(e)}»`)
    if (e.tagName === 'BUTTON') {
      // Текст шире самой кнопки.
      const range = document.createRange()
      range.selectNodeContents(e)
      const t = range.getBoundingClientRect()
      if (t.width > r.width + 1 || t.height > r.height + 1) out.push(`текст не помещается в кнопку «${name(e)}»`)
    }
  }
  out.push(...badContrast())
  // Иностранное слово внутри фразы не должно вставать на отдельную строку.
  for (const e of document.querySelectorAll('span.en')) if (visible(e) && getComputedStyle(e).display === 'block') out.push(`слово рвёт фразу: «${name(e)}»`)
  // Кнопки не должны ложиться на соседний текст или друг на друга.
  for (const box of document.querySelectorAll('.chat-head, .call-top, .call-controls, .composer-row, .board-head')) {
    if (!visible(box)) continue
    const leaves = [...box.querySelectorAll('*')].filter((e) => visible(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()))
    const rects = leaves.map((e) => {
      const range = document.createRange()
      range.selectNodeContents(e)
      return (e.tagName === 'BUTTON' ? e : range).getBoundingClientRect()
    })
    leaves.forEach((a, i) => leaves.slice(i + 1).forEach((b, k) => {
      const [x, y] = [rects[i], rects[i + 1 + k]]
      if (a.contains(b) || b.contains(a)) return
      if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 2 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 2) out.push(`«${name(a)}» и «${name(b)}» накладываются`)
    }))
  }
  const bar = document.querySelector('.tabbar')!.getBoundingClientRect()
  if (bar.bottom > window.innerHeight + 1) out.push('нижнее меню за краем экрана')
  const fixed = screen === 'chat' ? '.composer' : ['lesson', 'after', 'before'].includes(screen) ? '.call-controls' : ''
  if (fixed) {
    const c = [...document.querySelectorAll(fixed)].find(visible)
    if (!c) out.push(`нет ${fixed}`)
    else if (c.getBoundingClientRect().bottom > bar.top + 1) out.push('кнопки закрыты нижним меню')
    const list = [...document.querySelectorAll('.chat-list')].find(visible) as HTMLElement
    const scale = list.getBoundingClientRect().height / list.clientHeight || 1
    if (list.clientHeight * scale < MIN_TEXT) out.push(`мало места для текста: ${Math.round(list.clientHeight * scale)}`)
    if (screen === 'lesson') {
      const last = [...list.querySelectorAll('.line')].pop()!.getBoundingClientRect()
      const box = list.getBoundingClientRect()
      if (last.top >= box.bottom - 20 || last.bottom <= box.top + 20) out.push('последняя реплика не видна')
      // Видны ли сами слова учительницы, а не только кнопка под ними.
      const text = [...list.querySelectorAll('.line.teacher')].pop()!.firstElementChild!.getBoundingClientRect()
      const seen = Math.min(text.bottom, box.bottom) - Math.max(text.top, box.top)
      if (seen < Math.min(text.height, 60) - 2) out.push(`слова учительницы закрыты: видно ${Math.round(seen)} из ${Math.round(text.height)}`)
    }
  }
  return [...new Set(out)]
}

// Текст, который почти сливается со сплошным фоном. Фотографию считаем тёмной: на ней лежит затемнение.
function badContrast(): string[] {
  const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number)
  const light = (c: number[]) => {
    const [r, g, b] = c.slice(0, 3).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const out: string[] = []
  for (const e of document.querySelectorAll('body *')) {
    if (!visible(e) || e.closest('.sr-only, svg, :disabled, [aria-hidden]') || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue
    let back: Element | null = e
    let fill = [255, 255, 255]
    for (; back; back = back.parentElement) {
      const c = parse(getComputedStyle(back).backgroundColor)
      if (c.length === 3 || c[3] > 0.9) { fill = c; break }
    }
    const [a, b] = [light(parse(getComputedStyle(e).color)), light(fill)].sort((x, y) => y - x)
    const ratio = (a + 0.05) / (b + 0.05)
    if (ratio < 4.5) out.push(`плохо видно (${ratio.toFixed(1)}): «${name(e)}»`)
  }
  return out
}
