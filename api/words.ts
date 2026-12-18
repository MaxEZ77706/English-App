import type { VercelRequest, VercelResponse } from '@vercel/node'
import { handleWords } from './_lib/handler.js'
import { callWords } from './_lib/model.js'
import { findPhoto } from './_lib/pexels.js'

const counter = new Map<string, number>()

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    res.status(405).json({ error: 'method_not_allowed' })
    return
  }
  const apiKey = process.env.ANTHROPIC_API_KEY ?? ''
  const pexelsKey = process.env.PEXELS_API_KEY ?? ''
  const out = await handleWords(
    { body: req.body },
    {
      limit: Number(process.env.DAILY_LIMIT) || 100,
      counter,
      callModel: (system, msgs) => callWords(apiKey, system, msgs),
      // Фото к словам — только если в Vercel задан ключ Pexels.
      findPhoto: pexelsKey ? (q) => findPhoto(pexelsKey, q) : undefined,
    },
  )
  res.status(out.status).json(out.json)
}
