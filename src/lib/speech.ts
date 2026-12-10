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
  maxMs = 20_000,
): { stop(): void } {
  const Ctor = recCtor()
  if (!Ctor) {
    handlers.onEnd('', 'unsupported')
    return { stop() {} }
  }
  let finalText = ''
  let error: string | undefined
  let ended = false
  let soft: ReturnType<typeof setTimeout> | undefined
  let hard: ReturnType<typeof setTimeout> | undefined
  const finish = () => {
    if (ended) return
    ended = true
    clearTimeout(soft)
    clearTimeout(hard)
    // no-speech/aborted — просто тишина; остальные коды — настоящая ошибка.
    handlers.onEnd(finalText.trim(), error === 'no-speech' || error === 'aborted' ? undefined : error)
  }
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
    finalText = fin || interim
    handlers.onInterim((fin + interim).trim())
  }
  r.onerror = (e) => {
    error = e.error || 'speech_error'
  }
  r.onend = finish
  try {
    r.start()
  } catch {
    ended = true
    setTimeout(() => handlers.onEnd('', 'speech_error'), 0)
    return { stop() {} }
  }
  // Страховка: распознавание на Android иногда не заканчивается само.
  soft = setTimeout(() => {
    try {
      r.stop?.()
    } catch {
      /* ignore */
    }
  }, maxMs)
  hard = setTimeout(finish, maxMs + 3000)
  return {
    stop() {
      if (ended) return
      ended = true
      clearTimeout(soft)
      clearTimeout(hard)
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
// Chrome иногда не присылает onend, поэтому «всё сказано» проверяется и по synth.speaking, и по таймеру.
export function createSpeaker(rate = 0.9): Speaker {
  const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null
  const live = new Set<SpeechSynthesisUtterance>() // держим ссылки, иначе Chrome теряет onend
  let pending = 0
  let epoch = 0
  let deadline = 0
  let done: (() => void) | null = null
  let watch: ReturnType<typeof setInterval> | undefined
  const settle = () => {
    if (pending > 0 || !done) return
    clearInterval(watch)
    watch = undefined
    const cb = done
    done = null
    cb()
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
      deadline = Math.max(deadline, Date.now()) + text.length * 120 + 3000
      live.add(u)
      const finish = () => {
        live.delete(u)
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
      if (!done || watch) return
      let quiet = 0
      watch = setInterval(() => {
        quiet = synth && (synth.speaking || synth.pending) ? 0 : quiet + 1
        if (quiet >= 3 || Date.now() > deadline) {
          pending = 0
          live.clear()
          settle()
        }
      }, 400)
    },
    stop() {
      epoch++
      pending = 0
      deadline = 0
      done = null
      clearInterval(watch)
      watch = undefined
      live.clear()
      synth?.cancel()
    },
  }
}

// Ждём, пока динамик действительно замолчит, плюс небольшая пауза, чтобы микрофон не услышал хвост фразы.
export function afterSpeechQuiet(cb: () => void, extraMs = 350): () => void {
  const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null
  const started = Date.now()
  let t: ReturnType<typeof setTimeout>
  const tick = () => {
    if (synth?.speaking && Date.now() - started < 2000) {
      t = setTimeout(tick, 100)
      return
    }
    t = setTimeout(cb, extraMs)
  }
  tick()
  return () => clearTimeout(t)
}
