import { parseCheck, type Correction } from './prompt'
import type { ChatError } from './api'
import type { Profile } from './types'

export type Turn = { role: 'user' | 'assistant'; text: string }

// Делит накопленный текст на готовые предложения и хвост, который ещё дописывается.
export function splitSentences(buf: string): { done: string[]; rest: string } {
  const done: string[] = []
  // Конец предложения: знак препинания (и, возможно, кавычка/скобка), за которым уже идёт пробел.
  const re = /[.!?…]+["')\]]*\s+/g
  let i = 0
  for (let m = re.exec(buf); m; m = re.exec(buf)) {
    const s = buf.slice(i, m.index + m[0].length).trim()
    if (s) done.push(s)
    i = m.index + m[0].length
  }
  return { done, rest: buf.slice(i) }
}

export type VoiceError = ChatError | 'voice_off'

function errorFor(status: number): VoiceError {
  if (status === 401) return 'bad_code'
  if (status === 503) return 'voice_off'
  if (status === 429) return 'limit'
  if (status === 400) return 'too_long'
  return 'server'
}

async function post(path: string, code: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  let res: Response
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-access-code': code },
      body: JSON.stringify(body),
      signal,
    })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new Error('network')
  }
  if (!res.ok) throw new Error(errorFor(res.status))
  return res
}

// Реплика собеседника потоком; onText получает каждый новый кусок. Возвращает весь текст.
export async function talk(
  code: string,
  profile: Profile,
  history: Turn[],
  onText: (chunk: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const messages = history.slice(-20).map((t) => ({ role: t.role, content: t.text }))
  const res = await post('/api/talk', code, { profile, messages }, signal)
  if (!res.body) {
    const all = await res.text()
    onText(all)
    return all
  }
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let all = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    const chunk = dec.decode(value, { stream: true })
    if (chunk) {
      all += chunk
      onText(chunk)
    }
  }
  const tail = dec.decode()
  if (tail) {
    all += tail
    onText(tail)
  }
  return all
}

export async function checkPhrase(code: string, profile: Profile, text: string, signal?: AbortSignal): Promise<Correction | null> {
  const res = await post('/api/check', code, { profile, text: text.slice(0, 500) }, signal)
  const data = (await res.json()) as { raw?: unknown }
  return typeof data.raw === 'string' ? parseCheck(data.raw) : null
}

export async function translateLine(code: string, text: string, signal?: AbortSignal): Promise<string> {
  const res = await post('/api/translate', code, { text: text.slice(0, 500) }, signal)
  const data = (await res.json()) as { text?: unknown }
  if (typeof data.text !== 'string') throw new Error('server')
  return data.text
}

export async function getSttToken(code: string): Promise<string> {
  const res = await post('/api/stt-token', code, {})
  const data = (await res.json()) as { token?: unknown }
  if (typeof data.token !== 'string') throw new Error('server')
  return data.token
}

// Не ждём озвучку бесконечно на плохой связи.
export async function fetchTts(
  code: string,
  text: string,
  signal?: AbortSignal,
  lang?: 'ru' | 'en',
  timeoutMs = 15_000,
): Promise<ArrayBuffer> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  const onAbort = () => ctrl.abort()
  signal?.addEventListener('abort', onAbort)
  try {
    const res = await post('/api/tts', code, { text: text.slice(0, 400), lang }, ctrl.signal)
    return await res.arrayBuffer()
  } catch (e) {
    if (ctrl.signal.aborted && !signal?.aborted) throw new Error('network')
    throw e
  } finally {
    clearTimeout(t)
    signal?.removeEventListener('abort', onAbort)
  }
}
