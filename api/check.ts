import type { VercelRequest, VercelResponse } from '@vercel/node'
import { handleCheck } from './_lib/handler.js'
import { callCheck } from './_lib/model.js'

const counter = new Map<string, number>()

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    res.status(405).json({ error: 'method_not_allowed' })
    return
  }
  const header = req.headers['x-access-code']
  const apiKey = process.env.ANTHROPIC_API_KEY ?? ''
  const out = await handleCheck(
    { code: Array.isArray(header) ? header[0] : header, body: req.body },
    {
      accessCode: process.env.ACCESS_CODE ?? '',
      limit: Number(process.env.DAILY_LIMIT) || 100,
      counter,
      callModel: (system, msgs) => callCheck(apiKey, system, msgs),
    },
  )
  res.status(out.status).json(out.json)
}
