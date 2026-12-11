// Распознавание речи ElevenLabs Scribe v3 Live: английский — основной язык, русский — запасной.
// Режим автоопределения (multilang_mode) записывал короткие английские слова с акцентом кириллицей («Шап» вместо shop).

export type ScribeHandlers = {
  onPartial(text: string): void
  onCommitted(text: string): void
  onError(kind: string): void
}

export type Scribe = { send(pcm: Int16Array): void; close(): void }

export function scribeUrl(token: string): string {
  const q = new URLSearchParams({
    model_id: 'scribe_v3_live',
    token,
    audio_format: 'pcm_16000',
    commit_strategy: 'vad',
    vad_silence_threshold_secs: '1.5',
    language_code: 'en',
  })
  q.append('secondary_languages', 'ru')
  return `wss://api.elevenlabs.io/v1/speech-to-text/realtime?${q}`
}

export function pcmToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(bin)
}

// Ошибки сервера; любые другие новые служебные сообщения просто игнорируем.
const ERROR_TYPE = /error|exceeded|throttled|unaccepted|limit|overflow|exhausted|invalid|insufficient/i

export function openScribe(
  token: string,
  h: ScribeHandlers,
  WS: typeof WebSocket = WebSocket,
): Scribe {
  const ws = new WS(scribeUrl(token))
  let closedByUs = false
  let failed = false
  const fail = (kind: string) => {
    if (closedByUs || failed) return
    failed = true
    h.onError(kind)
    try {
      ws.close()
    } catch {
      /* ignore */
    }
  }
  ws.onmessage = (e: MessageEvent) => {
    let m: { message_type?: unknown; text?: unknown }
    try {
      m = JSON.parse(String(e.data))
    } catch {
      return
    }
    const type = typeof m.message_type === 'string' ? m.message_type : ''
    const text = typeof m.text === 'string' ? m.text : ''
    if (type === 'partial_transcript') h.onPartial(text)
    else if (type === 'committed_transcript') h.onCommitted(text)
    else if (ERROR_TYPE.test(type)) fail(type)
  }
  ws.onerror = () => fail('connection')
  ws.onclose = () => fail('closed')
  return {
    send(pcm) {
      if (ws.readyState !== WS.OPEN) return
      ws.send(
        JSON.stringify({ message_type: 'input_audio_chunk', audio_base_64: pcmToBase64(pcm), commit: false, sample_rate: 16000 }),
      )
    },
    close() {
      closedByUs = true
      try {
        ws.close()
      } catch {
        /* ignore */
      }
    },
  }
}
