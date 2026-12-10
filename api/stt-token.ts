import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createSttToken } from './_lib/eleven.js'
import { handleSttToken } from './_lib/handler.js'

const counter = new Map<string, number>()

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    res.status(405).json({ error: 'method_not_allowed' })
    return
  }
  const header = req.headers['x-access-code']
  const key = process.env.ELEVENLABS_API_KEY ?? ''
  const out = await handleSttToken(
    { code: Array.isArray(header) ? header[0] : header },
    {
      accessCode: process.env.ACCESS_CODE ?? '',
      limit: Number(process.env.DAILY_LIMIT) || 100,
      counter,
      configured: !!key,
      createToken: () => createSttToken(key),
    },
  )
  res.setHeader('Cache-Control', 'no-store')
  res.status(out.status).json(out.json)
}
