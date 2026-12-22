// Живая проверка учительницы: `npm run test:teacher`. Ходит в настоящий ИИ, поэтому не входит в обычные тесты.
// TEACHER_URL — адрес сайта; TEACHER_COOKIE — cookie доступа к тестовой ссылке; ONLY — выражение для id вопроса; REPEAT — сколько раз повторить.
import { mkdirSync, writeFileSync } from 'node:fs'
import { afterAll, expect, test } from 'vitest'
import { LESSONS } from '../../src/data/lessons'
import { BOOK_LESSONS } from '../../src/data/ko/book'
import { chatStart, cleanReply, lessonPlan, parseReply } from '../../src/lib/prompt'
import { CASES, type Case } from './questions'

const URL_ = process.env.TEACHER_URL ?? 'https://english-app-self.vercel.app'
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null
const repeat = Number(process.env.REPEAT) || 1
const report: string[] = []

type Msg = { role: 'user' | 'assistant'; content: string }

async function send(c: Case, messages: Msg[]): Promise<string> {
  const profile = c.lang === 'ko' ? { age: 64, level: 'A1', lang: 'ko' } : { age: 64, level: 'A2' }
  const res = await fetch(`${URL_}/api/${c.where === 'voice' ? 'talk' : 'chat'}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(process.env.TEACHER_COOKIE ? { cookie: process.env.TEACHER_COOKIE } : {}) },
    body: JSON.stringify({ profile, messages }),
  })
  if (!res.ok) throw new Error(`Сервер ответил ${res.status}`)
  return c.where === 'voice' ? res.text() : ((await res.json()) as { raw: string }).raw
}

function opening(c: Case): Msg[] {
  localStorage.setItem('target', c.lang)
  const lesson = (c.lang === 'ko' ? BOOK_LESSONS : LESSONS)[c.lesson - 1]
  if (c.where === 'chat') return [{ role: 'user', content: chatStart(lesson.en) }]
  return [{ role: 'user', content: lessonPlan(lesson, lesson.book?.words ?? []) }]
}

afterAll(() => {
  mkdirSync('node_modules/.tmp', { recursive: true })
  writeFileSync(process.env.REPORT ?? 'node_modules/.tmp/teacher-report.md', report.join('\n'))
})

// Приветствие учительницы одно на урок: так проверка быстрее и дешевле.
const greetings = new Map<string, Promise<string>>()
function greet(c: Case, messages: Msg[]): Promise<string> {
  const key = `${c.where}|${c.lang}|${c.lesson}`
  if (!greetings.has(key)) greetings.set(key, send(c, [...messages]))
  return greetings.get(key)!
}

const cases = CASES.filter((x) => !only || only.test(x.id)).flatMap((c) =>
  Array.from({ length: repeat }, (_, i) => (i ? { ...c, id: `${c.id}#${i + 1}` } : c)),
)
for (const c of cases) {
  test.concurrent(`${c.kind}: ${c.id}`, { timeout: 90_000, retry: 0 }, async () => {
    const messages = opening(c)
    const log = [`\n## ${c.id} (${c.kind}, урок ${c.lesson})`]
    const replies: string[] = []
    const problems: string[] = []
    // Первую реплику (приветствие) тоже говорит настоящая учительница: вопрос звучит посреди урока.
    messages.push({ role: 'assistant', content: await greet(c, messages) })
    if (/Ольга|Нина|올가/.test(messages[1].content)) problems.push('в приветствии чужое имя')
    for (const q of c.ask) {
      messages.push({ role: 'user', content: q })
      const raw = await send(c, messages)
      messages.push({ role: 'assistant', content: raw })
      const parsed = c.where === 'chat' ? parseReply(raw) : null
      const text = parsed ? parsed.reply : cleanReply(raw, true).text
      replies.push(text)
      log.push(`— ${q}`, `**${text}**`)
      if (parsed?.correction) log.push(`(исправление: ${parsed.correction.fixed} — ${parsed.correction.explanation})`)
      if (!/[а-яё]{3}/i.test(text)) problems.push('нет ответа по-русски')
      if (/[*#_`]|\p{Extended_Pictographic}/u.test(text)) problems.push('разметка или эмодзи')
      if (/Ольга|Нина/.test(text)) problems.push('называет ученицу чужим именем')
      if (/[\u3040-\u30ff]/.test(text)) problems.push('японские буквы')
      const words = text.split(/\s+/).length
      if (c.where === 'voice' && words > 70) problems.push(`слишком длинно: ${words} слов`)
      if (parsed?.correction) problems.push('исправляет вопрос, заданный по-русски')
    }
    const all = replies.join('\n')
    for (const r of c.must) if (!r.test(all)) problems.push(`нет ${r}`)
    for (const r of c.never ?? []) if (r.test(all)) problems.push(`лишнее ${r}`)
    if (problems.length) log.push(`ПРОБЛЕМА: ${problems.join('; ')}`)
    report.push(log.join('\n'))
    expect(problems, all).toEqual([])
  })
}
