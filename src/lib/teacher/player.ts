import { splitByLanguage, type Lang } from './lang'

// Голос учителя: предложения запрашиваются сразу и параллельно, а играют строго по очереди.

export type Player = {
  say(text: string): void
  // cb — когда всё сказанное доиграно (сразу, если очередь пуста).
  whenDone(cb: () => void): void
  stop(): void
  // Громкость того, что звучит прямо сейчас, 0..1 — по ней двигаются губы Анны.
  level?(): number
}

export function createPlayer(
  ctx: AudioContext,
  fetchAudio: (text: string, signal: AbortSignal, lang: Lang) => Promise<ArrayBuffer>,
  onError: (e: unknown) => void,
): Player {
  let queue: Promise<AudioBuffer | null>[] = []
  let ctrls: AbortController[] = []
  let playing = false
  let epoch = 0
  let done: (() => void) | null = null
  let current: AudioBufferSourceNode | null = null
  const analyser = ctx.createAnalyser?.()
  const wave = analyser ? new Uint8Array(analyser.fftSize) : null
  analyser?.connect(ctx.destination)

  const settle = () => {
    if (playing || queue.length > 0 || !done) return
    const cb = done
    done = null
    cb()
  }

  const play = (buf: AudioBuffer) =>
    new Promise<void>((resolve) => {
      const src = ctx.createBufferSource()
      src.buffer = buf
      src.connect(analyser ?? ctx.destination)
      current = src
      // Страховка: если onended не придёт, продолжаем по таймеру.
      const t = setTimeout(finish, buf.duration * 1000 + 1500)
      function finish() {
        clearTimeout(t)
        if (current === src) current = null
        resolve()
      }
      src.onended = finish
      // Если звук «уснул» (звонок, Siri, другое приложение) — будим перед каждой фразой.
      if (ctx.state !== 'running') void ctx.resume?.().catch(() => {})
      src.start()
    })

  async function pump(my: number) {
    playing = true
    while (queue.length > 0) {
      const buf = await queue[0]
      if (my !== epoch) return
      queue.shift()
      if (buf) await play(buf)
      if (my !== epoch) return
    }
    playing = false
    settle()
  }

  return {
    say(text) {
      const my = epoch
      // Русские и английские куски озвучиваются отдельно, каждый на своём языке. «...» без букв пропускаем.
      for (const seg of splitByLanguage(text)) {
        const ctrl = new AbortController()
        ctrls.push(ctrl)
        queue.push(
          fetchAudio(seg.text, ctrl.signal, seg.lang)
            .then((data) => ctx.decodeAudioData(data))
            .catch((e) => {
              if (my === epoch && !ctrl.signal.aborted) onError(e)
              return null
            }),
        )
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
    stop() {
      epoch++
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
