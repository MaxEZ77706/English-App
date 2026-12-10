import Anthropic from '@anthropic-ai/sdk'
import { REPLY_SCHEMA } from '../../src/lib/prompt.js'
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
