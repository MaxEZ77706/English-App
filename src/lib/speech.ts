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
