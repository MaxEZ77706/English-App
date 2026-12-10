import type { VercelRequest, VercelResponse } from '@vercel/node'
import { handle } from './_lib/handler.js'
import { callClaude } from './_lib/model.js'

// Живёт между вызовами только в «тёплом» инстансе — мягкий лимит, не жёсткая гарантия.
const counter = new Map<string, number>()

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    res.status(405).json({ error: 'method_not_allowed' })
    return
  }
  const header = req.headers['x-access-code']
  const code = Array.isArray(header) ? header[0] : header
  const apiKey = process.env.ANTHROPIC_API_KEY ?? ''
  const limit = Number(process.env.DAILY_LIMIT) || 100

  const out = await handle(
    { code, body: req.body },
    {
      accessCode: process.env.ACCESS_CODE ?? '',
      limit,
      counter,
      callModel: (system, msgs) => callClaude(apiKey, system, msgs),
    },
  )
  res.status(out.status).json(out.json)
}
