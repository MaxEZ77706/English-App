/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import type { ServerResponse } from 'node:http'
import { createSttToken, pickVoice, synthesize } from './api/_lib/eleven.ts'
import { handle, handleCheck, handleWords, handleSttToken, handleTranslate, handleTts, runTalk } from './api/_lib/handler.ts'
import { callCheck, callClaude, callTranslate, callWords, streamClaude } from './api/_lib/model.ts'

// Только для `npm run dev`: отдаёт /api/chat, /api/check и /api/talk без Vercel CLI.
// Переменные читаются из .env.local без префикса VITE_, поэтому в клиент не попадают.
function devApi(env: Record<string, string>): Plugin {
  const counters = {
    chat: new Map<string, number>(),
    check: new Map<string, number>(),
    words: new Map<string, number>(),
    translate: new Map<string, number>(),
    talk: new Map<string, number>(),
    stt: new Map<string, number>(),
    tts: new Map<string, number>(),
  }
  const elKey = env.ELEVENLABS_API_KEY ?? ''
  const base = (counter: Map<string, number>) => ({
    accessCode: env.ACCESS_CODE ?? '',
    limit: Number(env.DAILY_LIMIT) || 100,
    counter,
  })
  const apiKey = env.ANTHROPIC_API_KEY ?? ''
  return {
    name: 'dev-api',
    apply: 'serve',
    configureServer(server) {
      const route = (
        path: string,
        run: (code: string | undefined, body: unknown, res: ServerResponse) => Promise<void>,
      ) =>
        server.middlewares.use(path, (req, res) => {
          if (req.method !== 'POST') return sendJson(res, 405, { error: 'method_not_allowed' })
          let data = ''
          req.on('data', (c) => (data += c))
          req.on('end', async () => {
            let body: unknown
            try {
              body = JSON.parse(data)
            } catch {
              body = undefined
            }
            const header = req.headers['x-access-code']
            await run(Array.isArray(header) ? header[0] : header, body, res)
          })
        })

      route('/api/chat', async (code, body, res) => {
        const out = await handle(
          { code, body },
          { ...base(counters.chat), callModel: (system, msgs) => callClaude(apiKey, system, msgs) },
        )
        sendJson(res, out.status, out.json)
      })
      route('/api/check', async (code, body, res) => {
        const out = await handleCheck(
          { code, body },
          { ...base(counters.check), callModel: (system, msgs) => callCheck(apiKey, system, msgs) },
        )
        sendJson(res, out.status, out.json)
      })
      route('/api/words', async (code, body, res) => {
        const out = await handleWords(
          { code, body },
          { ...base(counters.words), callModel: (system, msgs) => callWords(apiKey, system, msgs) },
        )
        sendJson(res, out.status, out.json)
      })
      route('/api/translate', async (code, body, res) => {
        const b = base(counters.translate)
        const out = await handleTranslate({ code, body }, { ...b, limit: b.limit * 4, translate: (text) => callTranslate(apiKey, text) })
        sendJson(res, out.status, out.json)
      })
      route('/api/stt-token', async (code, _body, res) => {
        const out = await handleSttToken(
          { code },
          { ...base(counters.stt), configured: !!elKey, createToken: () => createSttToken(elKey) },
        )
        sendJson(res, out.status, out.json)
      })
      route('/api/tts', async (code, body, res) => {
        const ctrl = new AbortController()
        res.on('close', () => {
          if (!res.writableEnded) ctrl.abort()
        })
        const b = base(counters.tts)
        const out = await handleTts(
          { code, body, signal: ctrl.signal },
          { ...b, limit: b.limit * 12, configured: !!elKey, synth: (text, signal, lang) => synthesize(elKey, pickVoice(env, lang), text, signal, lang) },
        )
        if (!out.audio) return sendJson(res, out.status, out.json)
        res.statusCode = 200
        res.setHeader('Content-Type', 'audio/mpeg')
        res.end(Buffer.from(out.audio))
      })
      route('/api/talk', (code, body, res) => {
        const ctrl = new AbortController()
        res.on('close', () => {
          if (!res.writableEnded) ctrl.abort()
        })
        return runTalk(
          { code, body, signal: ctrl.signal },
          {
            ...base(counters.talk),
            stream: (system, msgs, onText, signal) => streamClaude(apiKey, system, msgs, onText, signal),
          },
          {
            json: (status, b) => sendJson(res, status, b),
            begin: () => {
              res.statusCode = 200
              res.setHeader('Content-Type', 'text/plain; charset=utf-8')
              res.setHeader('Cache-Control', 'no-store')
            },
            write: (t) => res.write(t),
            end: () => res.end(),
          },
        )
      })
    },
  }
}

function sendJson(res: ServerResponse, status: number, json: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(json))
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    devApi(loadEnv(mode, process.cwd(), '')),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'English с ИИ',
        short_name: 'English',
        lang: 'ru',
        start_url: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#ffffff',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // Кэшируем только оболочку приложения; запросы к /api/* никогда не кэшируются.
      workbox: {
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
      },
    }),
  ],
  test: { environment: 'jsdom' },
}))
