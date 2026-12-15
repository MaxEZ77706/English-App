import type { VercelRequest, VercelResponse } from '@vercel/node'
import { handleTranslate } from './_lib/handler.js'
import { callTranslate } from './_lib/model.js'

const counter = new Map<string, number>()

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    res.status(405).json({ error: 'method_not_allowed' })
    return
  }
  const apiKey = process.env.ANTHROPIC_API_KEY ?? ''
  const out = await handleTranslate(
    { body: req.body },
    {
      // Переводится каждая реплика учителя, поэтому лимит больше.
      limit: (Number(process.env.DAILY_LIMIT) || 100) * 4,
      counter,
      translate: (text) => callTranslate(apiKey, text),
    },
  )
  res.setHeader('Cache-Control', 'no-store')
  res.status(out.status).json(out.json)
}
