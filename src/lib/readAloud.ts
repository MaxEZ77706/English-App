import { speak } from './speech'
import type { Lang } from './teacher/lang'
import { createPlayer, type Player } from './teacher/player'
import { fetchTts } from './voice'

// «Прослушать» в словаре и чате: тот же голос ElevenLabs, что и у Анны.
// Одно и то же слово скачивается один раз. Если озвучка недоступна — голос браузера.

type Deps = {
  createContext(): AudioContext
  fetchTts(text: string, signal: AbortSignal, lang: Lang, slow?: boolean): Promise<ArrayBuffer>
  fallback(text: string): void
}

const CACHE_SIZE = 200

export function createReader(deps: Deps) {
  const cache = new Map<string, ArrayBuffer>()
  let ctx: AudioContext | null = null
  let player: Player | null = null
  let current = ''
  let fellBack = false

  const fetchCached = async (text: string, signal: AbortSignal, lang: Lang, slow?: boolean) => {
    const key = `${lang}:${slow ? 'slow:' : ''}${text}`
    let buf = cache.get(key)
    if (!buf) {
      buf = slow ? await deps.fetchTts(text, signal, lang, true) : await deps.fetchTts(text, signal, lang)
      if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value!)
      cache.set(key, buf)
    }
    return buf.slice(0) // decodeAudioData портит переданный буфер, отдаём копию
  }

  // slow — медленнее, для тренировки на слух.
  return function readAloud(text: string, opts?: { slow?: boolean }) {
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
      player.say(text, opts)
    } catch {
      deps.fallback(text)
    }
  }
}

export const readAloud = createReader({
  createContext: () => new AudioContext(),
  fetchTts: (text, signal, lang, slow) => fetchTts(text, signal, lang, undefined, slow),
  fallback: (text) => speak(text),
})
