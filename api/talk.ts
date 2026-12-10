import type { VercelRequest, VercelResponse } from '@vercel/node'
import { runTalk } from './_lib/handler.js'
import { streamClaude } from './_lib/model.js'

const counter = new Map<string, number>()

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    res.status(405).json({ error: 'method_not_allowed' })
    return
  }
  const header = req.headers['x-access-code']
  const apiKey = process.env.ANTHROPIC_API_KEY ?? ''
  // Пользователь нажал «Перебить» или ушёл — прекращаем генерацию, чтобы не платить за неё.
  const ctrl = new AbortController()
  res.on('close', () => {
    if (!res.writableEnded) ctrl.abort()
  })
  await runTalk(
    { code: Array.isArray(header) ? header[0] : header, body: req.body, signal: ctrl.signal },
    {
      accessCode: process.env.ACCESS_CODE ?? '',
      limit: Number(process.env.DAILY_LIMIT) || 100,
      counter,
      stream: (system, msgs, onText, signal) => streamClaude(apiKey, system, msgs, onText, signal),
    },
    {
      json: (status, body) => res.status(status).json(body),
      begin: () => {
        res.status(200)
        res.setHeader('Content-Type', 'text/plain; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
      },
      write: (t) => res.write(t),
      end: () => res.end(),
    },
  )
}
