// Открывает все экраны на размерах iPhone и Android и печатает, что не поместилось.
// npm run dev → /dev/screens.html; ?only=Pixel или ?screen=lesson сужает проверку, ?show=1 оставляет экраны на странице.
const PHONES: [string, number, number][] = [
  ['Android маленький (Chrome)', 360, 560],
  ['Samsung Galaxy A', 360, 740],
  ['Xiaomi Redmi', 393, 786],
  ['Google Pixel', 412, 839],
  ['iPhone SE', 375, 647],
  ['iPhone 15', 393, 759],
  ['iPhone Pro Max', 430, 839],
]
const SCREENS = ['home', 'before', 'lesson', 'after', 'chat', 'dict', 'profile']
const q = new URLSearchParams(location.search)
const jobs = PHONES.flatMap(([phone, w, h]) =>
  ['normal', 'xlarge'].flatMap((size) => ['ko', 'en'].flatMap((lang) => SCREENS.map((screen) => ({ phone, w, h, size, lang, screen })))),
).filter((j) => (!q.get('only') || j.phone.includes(q.get('only')!)) && (!q.get('screen') || j.screen === q.get('screen')) && (!q.get('size') || j.size === q.get('size')) && (!q.get('lang') || j.lang === q.get('lang')))

const frames = document.getElementById('frames')!
const bad: string[] = []
const total = jobs.length
async function run(j: (typeof jobs)[number]) {
  const f = document.createElement('iframe')
  f.width = String(j.w)
  f.height = String(j.h)
  f.src = `./frame.html?screen=${j.screen}&size=${j.size}&lang=${j.lang}`
  const fig = document.createElement('figure')
  const title = `${j.phone} ${j.w}×${j.h}, ${j.size === 'xlarge' ? 'крупный текст' : 'обычный текст'}, ${j.lang}, ${j.screen}`
  fig.append(f, Object.assign(document.createElement('figcaption'), { textContent: title }))
  frames.append(fig)
  let problems: string[]
  try {
    await new Promise((r) => (f.onload = r))
    problems = await (f.contentWindow as Window & { ready: Promise<string[]> }).ready
  } catch (e) {
    problems = [`не открылось: ${e}`]
  }
  if (problems.length) bad.push(`✗ ${title}\n    ${problems.join('\n    ')}`)
  if (!q.get('show')) fig.remove()
}
const queue = [...jobs]
export const result = Promise.all(Array.from({ length: 8 }, async () => { for (let j = queue.shift(); j; j = queue.shift()) await run(j) })).then(() => {
  const text = `Экранов: ${total}, с ошибками: ${bad.length}\n${bad.join('\n')}`
  document.getElementById('out')!.textContent = text
  return text
})
Object.assign(window, { result })
