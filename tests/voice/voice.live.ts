// Живая проверка голоса: `npm run test:voice` (только Mac: слова произносят голоса системы, нужен ffmpeg).
// Слова уходят в настоящее распознавание тем же кодом, что и в уроке: с подсказкой ожидаемых слов и без неё.
// Русский акцент изображает русский голос, который читает английское слово, записанное кириллицей.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, expect, test, vi } from 'vitest'
import { expectedTerms } from '../../src/lib/teacher/keyterms'
import { openScribe } from '../../src/lib/teacher/scribe'

const URL_ = process.env.VOICE_URL ?? 'https://english-app-self.vercel.app'
const RATE = 16000
// Соединение не работает в jsdom, поэтому среда обычная, а память браузера изображаем сами.
const store = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) })
const dir = mkdtempSync(join(tmpdir(), 'voice-'))
const report: string[] = []
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
let files = 0

function toPcm(input: string): Int16Array {
  const buf = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', input, '-ar', String(RATE), '-ac', '1', '-f', 's16le', '-'])
  return new Int16Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + (buf.byteLength & ~1)))
}
function sayMac(voice: string, text: string): Int16Array {
  const f = join(dir, `${files++}.aiff`)
  execFileSync('say', ['-v', voice, '-o', f, text])
  return toPcm(f)
}
async function sayTeacher(text: string, lang: string): Promise<Int16Array> {
  const res = await fetch(`${URL_}/api/tts`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, lang }),
  })
  if (!res.ok) throw new Error(`Озвучка ответила ${res.status}`)
  const f = join(dir, `${files++}.mp3`)
  writeFileSync(f, Buffer.from(await res.arrayBuffer()))
  expect(readFileSync(f).length).toBeGreaterThan(1000)
  return toPcm(f)
}

// want — что должно распознаться; asked — что перед этим попросил учитель.
type Item = { name: string; pcm: Int16Array; want: string; asked: string }

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, '').replace(/\s+/g, ' ').trim()

async function session(title: string, lang: 'en' | 'ko', items: Item[], words: string[], hint: boolean) {
  const { token } = (await (await fetch(`${URL_}/api/stt-token`, { method: 'POST' })).json()) as { token: string }
  let heard: string[] = []
  let error = ''
  const service: string[] = []
  class Watched extends WebSocket {
    constructor(url: string) {
      super(url)
      this.addEventListener('message', (e) => {
        const m = JSON.parse(String(e.data)) as { message_type: string }
        if (/keyterm|error|reject/.test(m.message_type)) service.push(JSON.stringify(m).slice(0, 200))
      })
    }
  }
  localStorage.setItem('target', lang) // прямо перед подключением: проверки идут параллельно
  const s = openScribe(
    token,
    { onPartial() {}, onCommitted: (t) => { if (t.trim()) heard.push(t.trim()) }, onError: (k) => { error = k } },
    Watched as unknown as typeof WebSocket,
  )
  await sleep(1500)
  if (hint) s.expect(expectedTerms('', words, lang))
  const stream = async (pcm: Int16Array) => {
    for (let i = 0; i < pcm.length; i += 1600) {
      s.send(pcm.slice(i, i + 1600))
      await sleep(95)
    }
  }
  const silence = (sec: number) => stream(new Int16Array(RATE * sec))
  const lines: string[] = []
  let ok = 0
  for (const it of items) {
    if (hint) s.expect(expectedTerms(it.asked, words, lang))
    await silence(1)
    heard = []
    await stream(it.pcm)
    await silence(2.3)
    const got = heard.join(' | ')
    const good = norm(got) === norm(it.want)
    if (good) ok++
    lines.push(`${good ? '  ok ' : ' НЕТ '} ${it.name}: ждали «${it.want}», услышано «${got}»`)
  }
  s.close()
  report.push(`\n## ${title}: ${ok} из ${items.length}${error ? `, ошибка ${error}` : ''}`, ...lines, `ответы сервиса: ${[...new Set(service)].slice(0, 3).join(' ')} (всего ${service.length})`)
  return { ok, error, service }
}

afterAll(() => {
  mkdirSync('node_modules/.tmp', { recursive: true })
  const text = report.join('\n')
  writeFileSync('node_modules/.tmp/voice-report.md', text)
  console.log(text)
})

const EN = ['shop', 'bread', 'son', 'three', 'tea', 'milk', 'cashier', 'receipt', 'price', 'bag']
const ACCENT: [string, string][] = [['шоп', 'shop'], ['брэд', 'bread'], ['сан', 'son'], ['сри', 'three'], ['ти', 'tea'], ['милк', 'milk'], ['прайс', 'price'], ['бэг', 'bag']]
const KO = ['가게', '빵', '물', '가요', '먹어요', '커피', '우유', '책']

const ask = (w: string) => `Отлично! Повторите: ${w}.`
// Слова озвучиваем заранее: иначе запись задержит параллельные проверки.
const english: Item[] = EN.slice(0, 8).map((w) => ({ name: 'чётко', pcm: sayMac('Samantha', w), want: w, asked: ask(w) }))
const accent: Item[] = ACCENT.map(([ru, w]) => ({ name: `с акцентом «${ru}»`, pcm: sayMac('Milena', ru), want: w, asked: ask(w) }))
const korean: Item[] = KO.map((w) => ({ name: 'корейский', pcm: sayMac('Yuna', w), want: w, asked: ask(w) }))

for (const hint of [false, true]) {
  const how = hint ? 'с подсказкой' : 'без подсказки'
  for (const [title, lang, items, words] of [
    ['Английский чётко', 'en', english, EN],
    ['Английский с акцентом', 'en', accent, EN],
    ['Корейский', 'ko', korean, KO],
  ] as const) {
    test.concurrent(`${title}, ${how}`, { timeout: 120_000 }, async () => {
      const r = await session(`${title}, ${how}`, lang, items, [...words], hint)
      expect(r.error).toBe('')
      if (hint) expect(r.service.some((x) => x.includes('keyterms_updated'))).toBe(true)
    })
  }
}

const other: Item[] = [
  { name: 'другое слово', pcm: sayMac('Samantha', 'tea'), want: 'tea', asked: ask('shop') },
  { name: 'похожее слово', pcm: sayMac('Samantha', 'cheap'), want: 'cheap', asked: ask('shop') },
  { name: 'по-русски', pcm: sayMac('Milena', 'Я не понимаю'), want: 'Я не понимаю', asked: ask('shop') },
  { name: 'фраза', pcm: sayMac('Samantha', 'I go to the shop'), want: 'I go to the shop', asked: ask('I go to the shop') },
  { name: 'тишина', pcm: new Int16Array(RATE * 3), want: '', asked: ask('shop') },
]

// Подсказка не должна «слышать» просьбу учителя там, где ученица сказала другое.
test.concurrent('Другие слова и русский при подсказке shop', { timeout: 120_000 }, async () => {
  const r = await session('Другие слова и русский при подсказке shop', 'en', other, EN, true)
  expect(r.error).toBe('')
})

// Голос учителя: озвучка возвращается в распознавание и должна читаться обратно.
test.concurrent('Голос учителя', { timeout: 120_000 }, async () => {
  const lines: [string, 'en' | 'ru'][] = [['I want to buy some bread', 'en'], ['Повторите, пожалуйста', 'ru']]
  const items = await Promise.all(lines.map(async ([t, l]) => ({ name: `голос ${l}`, pcm: await sayTeacher(t, l), want: t, asked: '' })))
  await session('Голос Анны', 'en', items, [], false)
  const ko = '커피 한 잔 주세요'
  await session('Голос Соры', 'ko', [{ name: 'голос ko', pcm: await sayTeacher(ko, 'ko'), want: ko, asked: '' }], [], false)
})
