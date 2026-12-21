import type { VercelRequest, VercelResponse } from '@vercel/node'
import { pickVoice, synthesize } from './_lib/eleven.js'
import { handleTts } from './_lib/handler.js'

const counter = new Map<string, number>()

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    res.status(405).json({ error: 'method_not_allowed' })
    return
  }
  const key = process.env.ELEVENLABS_API_KEY ?? ''
  const ctrl = new AbortController()
  res.on('close', () => {
    if (!res.writableEnded) ctrl.abort()
  })
  const out = await handleTts(
    { body: req.body, signal: ctrl.signal },
    {
      // Одна озвучка на предложение, поэтому лимит больше.
      limit: (Number(process.env.DAILY_LIMIT) || 100) * 12,
      counter,
      configured: !!key,
      // Если отдельный голос языка не работает (например, ошибка в его ID), читаем основным голосом, а не молчим.
      synth: async (text, signal, lang, slow) => {
        const voice = pickVoice(process.env, lang)
        try {
          return await synthesize(key, voice, text, signal, lang, slow)
        } catch (e) {
          const main = pickVoice(process.env)
          if (voice === main || signal?.aborted) throw e
          console.warn(`tts: voice for ${lang} failed, using the main voice`, e instanceof Error ? e.message : e)
          return synthesize(key, main, text, signal, lang, slow)
        }
      },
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
