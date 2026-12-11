import { speak } from './speech'
import type { Lang } from './teacher/lang'
import { createPlayer, type Player } from './teacher/player'
import { fetchTts } from './voice'

// «Прослушать» в словаре и чате: тот же голос ElevenLabs, что и у Анны.
// Одно и то же слово скачивается один раз. Если озвучка недоступна — голос браузера.

type Deps = {
  createContext(): AudioContext
  fetchTts(code: string, text: string, signal: AbortSignal, lang: Lang): Promise<ArrayBuffer>
  fallback(text: string): void
}

const CACHE_SIZE = 200

export function createReader(deps: Deps) {
  const cache = new Map<string, ArrayBuffer>()
  let ctx: AudioContext | null = null
  let player: Player | null = null
  let code = ''
  let current = ''
  let fellBack = false

  const fetchCached = async (text: string, signal: AbortSignal, lang: Lang) => {
    const key = `${lang}:${text}`
    let buf = cache.get(key)
    if (!buf) {
      buf = await deps.fetchTts(code, text, signal, lang)
      if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value!)
      cache.set(key, buf)
    }
    return buf.slice(0) // decodeAudioData портит переданный буфер, отдаём копию
  }

  return function readAloud(accessCode: string, text: string) {
    code = accessCode
    current = text
    fellBack = false
    try {
      ctx ??= deps.createContext()
      if (ctx.state !== 'running') void ctx.resume?.().catch(() => {})
      player ??= createPlayer(ctx, fetchCached, () => {
        if (fellBack) return
        fellBack = true
        player?.stop()
        deps.fallback(current)
      })
      player.stop()
      player.say(text)
    } catch {
      deps.fallback(text)
    }
  }
}

export const readAloud = createReader({
  createContext: () => new AudioContext(),
  fetchTts: (code, text, signal, lang) => fetchTts(code, text, signal, lang),
  fallback: (text) => speak(text),
})
