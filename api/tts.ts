import type { VercelRequest, VercelResponse } from '@vercel/node'
import { DEFAULT_VOICE_ID, synthesize } from './_lib/eleven.js'
import { handleTts } from './_lib/handler.js'

const counter = new Map<string, number>()

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    res.status(405).json({ error: 'method_not_allowed' })
    return
  }
  const header = req.headers['x-access-code']
  const key = process.env.ELEVENLABS_API_KEY ?? ''
  const voice = process.env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID
  const ctrl = new AbortController()
  res.on('close', () => {
    if (!res.writableEnded) ctrl.abort()
  })
  const out = await handleTts(
    { code: Array.isArray(header) ? header[0] : header, body: req.body, signal: ctrl.signal },
    {
      accessCode: process.env.ACCESS_CODE ?? '',
      // Одна озвучка на предложение, поэтому лимит больше.
      limit: (Number(process.env.DAILY_LIMIT) || 100) * 12,
      counter,
      configured: !!key,
      synth: (text, signal, lang) => synthesize(key, voice, text, signal, lang),
    },
  )
  res.setHeader('Cache-Control', 'no-store')
  if (out.audio) {
    res.status(200).setHeader('Content-Type', 'audio/mpeg')
    res.end(Buffer.from(out.audio))
    return
  }
  res.status(out.status).json(out.json)
}
