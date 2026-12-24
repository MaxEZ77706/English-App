import { splitByLanguage, type Lang } from './lang'

// Голос учителя: предложения запрашиваются сразу и параллельно, а играют строго по очереди.

export type Player = {
  // slow — та же фраза медленнее (кнопка «Повторить медленнее»).
  say(text: string, opts?: { slow?: boolean }): void
  // cb — когда всё сказанное доиграно (сразу, если очередь пуста).
  whenDone(cb: () => void): void
  stop(): void
  // Громкость того, что звучит прямо сейчас, 0..1 — по ней двигаются губы Анны.
  level?(): number
  // Что звучит сейчас: кусок текста и какая доля его уже проиграна (0..1) — для караоке-подсветки.
  now?(): { text: string; frac: number } | null
}

// Озвучка принимает до 400 знаков за раз: длинный текст делим по предложениям, а слишком длинное предложение — по словам.
const MAX_PIECE = 390
export function pieces(text: string): string[] {
  if (text.length <= MAX_PIECE) return [text]
  const out: string[] = []
  let cur = ''
  const add = (part: string) => {
    if (cur && cur.length + 1 + part.length > MAX_PIECE) {
      out.push(cur)
      cur = ''
    }
    cur = cur ? `${cur} ${part}` : part
  }
  for (const s of text.split(/(?<=[.!?…])\s+/)) {
    if (s.length <= MAX_PIECE) add(s)
    else s.split(/\s+/).forEach(add)
  }
  if (cur) out.push(cur)
  return out
}

export function createPlayer(
  ctx: AudioContext,
  fetchAudio: (text: string, signal: AbortSignal, lang: Lang, slow?: boolean) => Promise<ArrayBuffer>,
  onError: (e: unknown) => void,
): Player {
  let queue: { text: string; audio: Promise<AudioBuffer | null> }[] = []
  let ctrls: AbortController[] = []
  let playing = false
  let epoch = 0
  let done: (() => void) | null = null
  let current: AudioBufferSourceNode | null = null
  let shown: { text: string; at: number; dur: number } | null = null
  const clock = () => (typeof ctx.currentTime === 'number' ? ctx.currentTime : performance.now() / 1000)
  const analyser = ctx.createAnalyser?.()
  const wave = analyser ? new Uint8Array(analyser.fftSize) : null
  analyser?.connect(ctx.destination)

  const settle = () => {
    if (playing || queue.length > 0 || !done) return
    const cb = done
    done = null
    cb()
  }

  const play = (buf: AudioBuffer, text: string) =>
    new Promise<void>((resolve) => {
      const src = ctx.createBufferSource()
      src.buffer = buf
      src.connect(analyser ?? ctx.destination)
      current = src
      // Страховка: если onended не придёт, продолжаем по таймеру.
      const t = setTimeout(finish, buf.duration * 1000 + 1500)
      function finish() {
        clearTimeout(t)
        if (current === src) {
          current = null
          shown = null
        }
        resolve()
      }
      src.onended = finish
      // Если звук «уснул» (звонок, Siri, другое приложение) — будим перед каждой фразой.
      if (ctx.state !== 'running') void ctx.resume?.().catch(() => {})
      src.start()
      shown = { text, at: clock(), dur: buf.duration }
    })

  async function pump(my: number) {
    playing = true
    while (queue.length > 0) {
      const { text, audio } = queue[0]
      const buf = await audio
      if (my !== epoch) return
      queue.shift()
      if (buf) await play(buf, text)
      if (my !== epoch) return
    }
    playing = false
    settle()
  }

  return {
    say(text, opts) {
      const my = epoch
      // Русские и английские куски озвучиваются отдельно, каждый на своём языке. «...» без букв пропускаем.
      for (const seg of splitByLanguage(text).flatMap((s) => pieces(s.text).map((t) => ({ ...s, text: t })))) {
        const ctrl = new AbortController()
        ctrls.push(ctrl)
        queue.push({
          text: seg.text,
          audio: (opts?.slow ? fetchAudio(seg.text, ctrl.signal, seg.lang, true) : fetchAudio(seg.text, ctrl.signal, seg.lang))
            .then((data) => ctx.decodeAudioData(data))
            .catch((e) => {
              if (my === epoch && !ctrl.signal.aborted) onError(e)
              return null
            }),
        })
      }
      if (queue.length > 0 && !playing) void pump(my)
    },
    whenDone(cb) {
      done = cb
      settle()
    },
    level() {
      if (!analyser || !wave || !current) return 0
      analyser.getByteTimeDomainData(wave)
      let sum = 0
      for (const v of wave) sum += (v - 128) ** 2
      return Math.min(1, Math.sqrt(sum / wave.length) / 128 * 4)
    },
    now() {
      if (!shown) return null
      const frac = shown.dur > 0 ? Math.min(1, Math.max(0, (clock() - shown.at) / shown.dur)) : 1
      return { text: shown.text, frac }
    },
    stop() {
      epoch++
      shown = null
      ctrls.forEach((c) => c.abort())
      ctrls = []
      queue = []
      playing = false
      done = null
      try {
        current?.stop()
      } catch {
        /* ignore */
      }
      current = null
    },
  }
}
