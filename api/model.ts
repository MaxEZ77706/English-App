import Anthropic from '@anthropic-ai/sdk'
import type { ChatMsg } from './handler.js'

export const MODEL = 'claude-haiku-5-5'

// Реальный вызов модели; общий для Vercel-функции и dev-сервера.
export async function callClaude(
  apiKey: string,
  system: string,
  msgs: ChatMsg[],
): Promise<string> {
  const client = new Anthropic({ apiKey })
  const res = await client.messages.create({
    model: MODEL,
    max_tokens: 600,
    system,
    messages: msgs,
  })
  return res.content
    .map((b) => (b.type === 'text' ? b.text : ''))
    .join('')
}
