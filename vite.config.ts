/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { handle } from './api/handler.ts'
import { callClaude } from './api/model.ts'

// Только для `npm run dev`: отдаёт POST /api/chat без Vercel CLI.
// Переменные читаются из .env.local без префикса VITE_, поэтому в клиент не попадают.
function devApi(env: Record<string, string>): Plugin {
  const counter = new Map<string, number>()
  return {
    name: 'dev-api-chat',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/chat', (req, res) => {
        const send = (status: number, json: unknown) => {
          res.statusCode = status
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(json))
        }
        if (req.method !== 'POST') return send(405, { error: 'method_not_allowed' })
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
          const out = await handle(
            { code: Array.isArray(header) ? header[0] : header, body },
            {
              accessCode: env.ACCESS_CODE ?? '',
              limit: Number(env.DAILY_LIMIT) || 100,
              counter,
              callModel: (system, msgs) => callClaude(env.ANTHROPIC_API_KEY ?? '', system, msgs),
            },
          )
          send(out.status, out.json)
        })
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), devApi(loadEnv(mode, process.cwd(), ''))],
  test: { environment: 'jsdom' },
}))
