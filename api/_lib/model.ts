import Anthropic from '@anthropic-ai/sdk'
import { CHECK_SCHEMA, REPLY_SCHEMA, TRANSLATE_PROMPT, WORDS_SCHEMA } from '../../src/lib/prompt.js'
import type { ChatMsg } from './handler.js'

export const MODEL = 'claude-haiku-5-5'

// Реальный вызов модели; общий для Vercel-функции и dev-сервера.
// Любой сбой (обрыв по max_tokens, отказ, пустой ответ) — исключение, обработчик вернёт 502.
export async function callClaude(
  apiKey: string,
  system: string,
  msgs: ChatMsg[],
): Promise<string> {
  const client = new Anthropic({ apiKey })
  const res = await client.messages.create({
    model: MODEL,
    // Токены «размышлений» модели входят в max_tokens, поэтому запас с избытком.
    max_tokens: 2000,
    system,
    messages: msgs,
    output_config: {
      effort: 'low',
      format: { type: 'json_schema', schema: REPLY_SCHEMA },
    },
  })
  if (res.stop_reason === 'max_tokens' || res.stop_reason === 'refusal') {
    throw new Error(`model stopped: ${res.stop_reason}`)
  }
  const block = res.content.find((b) => b.type === 'text')
  if (!block || block.type !== 'text' || !block.text) throw new Error('no text block')
  return block.text
}

// Проверка одной фразы: быстро, без «размышлений».
export async function callCheck(apiKey: string, system: string, msgs: ChatMsg[]): Promise<string> {
  const client = new Anthropic({ apiKey })
  const res = await client.messages.create({
    model: MODEL,
    max_tokens: 600,
    system,
    messages: msgs,
    thinking: { type: 'disabled' },
    output_config: { effort: 'low', format: { type: 'json_schema', schema: CHECK_SCHEMA } },
  })
  if (res.stop_reason === 'max_tokens' || res.stop_reason === 'refusal') {
    throw new Error(`model stopped: ${res.stop_reason}`)
  }
  const block = res.content.find((b) => b.type === 'text')
  if (!block || block.type !== 'text' || !block.text) throw new Error('no text block')
  return block.text
}

// Новые слова к теме: короткий JSON, без «размышлений».
export async function callWords(apiKey: string, system: string, msgs: ChatMsg[]): Promise<string> {
  const client = new Anthropic({ apiKey })
  const res = await client.messages.create({
    model: MODEL,
    max_tokens: 1200, // 10 слов с переводом и эмодзи — с запасом
    system,
    messages: msgs,
    thinking: { type: 'disabled' },
    output_config: { effort: 'low', format: { type: 'json_schema', schema: WORDS_SCHEMA } },
  })
  if (res.stop_reason === 'max_tokens' || res.stop_reason === 'refusal') {
    throw new Error(`model stopped: ${res.stop_reason}`)
  }
  const block = res.content.find((b) => b.type === 'text')
  if (!block || block.type !== 'text' || !block.text) throw new Error('no text block')
  return block.text
}

// Перевод одной реплики учителя на русский: коротко и быстро.
export async function callTranslate(apiKey: string, text: string): Promise<string> {
  const client = new Anthropic({ apiKey })
  const res = await client.messages.create({
    model: MODEL,
    max_tokens: 400,
    system: TRANSLATE_PROMPT,
    messages: [{ role: 'user', content: text }],
    thinking: { type: 'disabled' },
    output_config: { effort: 'low' },
  })
  if (res.stop_reason === 'max_tokens' || res.stop_reason === 'refusal') {
    throw new Error(`model stopped: ${res.stop_reason}`)
  }
  const block = res.content.find((b) => b.type === 'text')
  if (!block || block.type !== 'text' || !block.text.trim()) throw new Error('no text block')
  return block.text.trim()
}

// Голосовая реплика потоком: короткая, без «размышлений», чтобы озвучка началась как можно раньше.
export async function streamClaude(
  apiKey: string,
  system: string,
  msgs: ChatMsg[],
  onText: (t: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  const client = new Anthropic({ apiKey })
  const stream = client.messages.stream(
    {
    model: MODEL,
    max_tokens: 400,
    system,
    messages: msgs,
    thinking: { type: 'disabled' },
    output_config: { effort: 'low' },
    },
    { signal },
  )
  for await (const ev of stream) {
    if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') onText(ev.delta.text)
  }
  const final = await stream.finalMessage()
  if (final.stop_reason === 'refusal') throw new Error('model stopped: refusal')
}
