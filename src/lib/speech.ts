/* Браузерные API речи; везде защита от окружений, где их нет. */

type RecResult = ArrayLike<{ transcript: string }> & { isFinal?: boolean }

type RecCtor = new () => {
  lang: string
  interimResults: boolean
  continuous?: boolean
  maxAlternatives: number
  onresult: ((e: { resultIndex?: number; results: ArrayLike<RecResult> }) => void) | null
  onerror: ((e: { error?: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop?(): void
  abort?(): void
}

function recCtor(): RecCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function speak(text: string, lang = 'en-US'): void {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = lang
    u.rate = 0.9
    window.speechSynthesis.speak(u)
  } catch {
    /* ignore */
  }
}

export function canListen(): boolean {
  return recCtor() !== null
}

export function listen(lang = 'en-US'): Promise<string> {
  return new Promise((resolve, reject) => {
    const Ctor = recCtor()
    if (!Ctor) return reject(new Error('unsupported'))
    try {
      const r = new Ctor()
      let done = false
      r.lang = lang
      r.interimResults = false
      r.maxAlternatives = 1
      r.onresult = (e) => {
        done = true
        resolve(e.results[0]?.[0]?.transcript ?? '')
      }
      r.onerror = (e) => {
        done = true
        reject(new Error(e.error || 'speech_error'))
      }
      r.onend = () => {
        if (!done) resolve('')
      }
      r.start()
    } catch (e) {
      reject(e instanceof Error ? e : new Error('speech_error'))
    }
  })
}

/* ---------- Голосовой режим ---------- */

export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  if (/Android/i.test(ua)) return false
  // iPad в режиме «как компьютер» представляется Mac с сенсорным экраном.
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

// Одна фраза: промежуточный текст в onInterim, в конце onEnd(весь текст, код ошибки).
// Пауза в речи завершает распознавание (так работает Chrome на Android).
export function listenPhrase(
  handlers: { onInterim: (text: string) => void; onEnd: (text: string, error?: string) => void },
  lang = 'en-US',
): { stop(): void } {
  const Ctor = recCtor()
  if (!Ctor) {
    handlers.onEnd('', 'unsupported')
    return { stop() {} }
  }
  let finalText = ''
  let error: string | undefined
  let ended = false
  const r = new Ctor()
  r.lang = lang
  r.interimResults = true
  r.continuous = false
  r.maxAlternatives = 1
  r.onresult = (e) => {
    let interim = ''
    let fin = ''
    for (let i = 0; i < e.results.length; i++) {
      const res = e.results[i]
      const t = res[0]?.transcript ?? ''
      if (res.isFinal) fin += t
      else interim += t
    }
    finalText = fin
    handlers.onInterim((fin + interim).trim())
  }
  r.onerror = (e) => {
    error = e.error || 'speech_error'
  }
  r.onend = () => {
    if (ended) return
    ended = true
    handlers.onEnd(finalText.trim(), error === 'no-speech' || error === 'aborted' ? undefined : error)
  }
  try {
    r.start()
  } catch {
    ended = true
    handlers.onEnd('', 'speech_error')
  }
  return {
    stop() {
      if (ended) return
      ended = true
      try {
        ;(r.abort ?? r.stop)?.call(r)
      } catch {
        /* ignore */
      }
    },
  }
}

function englishVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices?.() ?? []
  const en = voices.filter((v) => /^en[-_]/i.test(v.lang))
  return (
    en.find((v) => /google/i.test(v.name) && /en[-_]US/i.test(v.lang)) ??
    en.find((v) => /en[-_]US/i.test(v.lang)) ??
    en[0] ??
    null
  )
}

export type Speaker = {
  say(text: string): void
  // cb вызывается, когда всё сказанное доиграно (сразу, если очередь пуста).
  whenDone(cb: () => void): void
  stop(): void
}

// Очередь фраз: следующая начинается сразу после предыдущей.
export function createSpeaker(rate = 0.9): Speaker {
  const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null
  let pending = 0
  let epoch = 0
  let done: (() => void) | null = null
  const settle = () => {
    if (pending === 0 && done) {
      const cb = done
      done = null
      cb()
    }
  }
  return {
    say(text) {
      if (!synth || typeof SpeechSynthesisUtterance === 'undefined' || !text.trim()) return
      const my = epoch
      const u = new SpeechSynthesisUtterance(text)
      u.lang = 'en-US'
      u.rate = rate
      const voice = englishVoice()
      if (voice) u.voice = voice
      pending++
      const finish = () => {
        if (my !== epoch) return
        pending = Math.max(0, pending - 1)
        settle()
      }
      u.onend = finish
      u.onerror = finish
      synth.speak(u)
    },
    whenDone(cb) {
      done = cb
      settle()
    },
    stop() {
      epoch++
      pending = 0
      done = null
      synth?.cancel()
    },
  }
}
