// Микрофон → PCM 16 кГц, 16 бит, кусками по ~100 мс. Пока mute, вместо звука идёт тишина:
// соединение с распознаванием не рвётся, а учитель не слышит сам себя.

const WORKLET = `
class Pcm16Down extends AudioWorkletProcessor {
  constructor() { super(); this.step = sampleRate / 16000; this.pos = 0; this.sum = 0; this.n = 0; this.buf = []; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      this.sum += ch[i]; this.n++; this.pos += 1;
      if (this.pos >= this.step) { this.pos -= this.step; this.buf.push(this.sum / this.n); this.sum = 0; this.n = 0; }
    }
    if (this.buf.length >= 1600) {
      const out = new Int16Array(this.buf.length);
      for (let i = 0; i < out.length; i++) { const v = Math.max(-1, Math.min(1, this.buf[i])); out[i] = v < 0 ? v * 0x8000 : v * 0x7fff; }
      this.port.postMessage(out, [out.buffer]);
      this.buf = [];
    }
    return true;
  }
}
registerProcessor('pcm16-down', Pcm16Down);
`

export type Mic = {
  onChunk(cb: (pcm: Int16Array) => void): void
  setMuted(muted: boolean): void
  stop(): void
}

export function micSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof window !== 'undefined' &&
    'AudioWorkletNode' in window &&
    'WebSocket' in window
  )
}

export async function startMic(ctx: AudioContext): Promise<Mic> {
  if (ctx.sampleRate < 16000) throw new Error('sample_rate')
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
  })
  try {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }))
    try {
      await ctx.audioWorklet.addModule(url)
    } finally {
      URL.revokeObjectURL(url)
    }
    const src = ctx.createMediaStreamSource(stream)
    const node = new AudioWorkletNode(ctx, 'pcm16-down')
    const silent = ctx.createGain()
    silent.gain.value = 0 // узел должен быть подключён к выходу, чтобы работать, но звук не нужен
    src.connect(node)
    node.connect(silent)
    silent.connect(ctx.destination)
    let cb: ((pcm: Int16Array) => void) | null = null
    let muted = true
    node.port.onmessage = (e: MessageEvent<Int16Array>) => {
      const pcm = e.data
      if (muted) pcm.fill(0)
      cb?.(pcm)
    }
    return {
      onChunk(f) {
        cb = f
      },
      setMuted(m) {
        muted = m
      },
      stop() {
        cb = null
        node.port.onmessage = null
        try {
          src.disconnect()
          node.disconnect()
          silent.disconnect()
        } catch {
          /* ignore */
        }
        stream.getTracks().forEach((t) => t.stop())
      },
    }
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop())
    throw e
  }
}
