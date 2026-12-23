import { currentTarget } from '../target'
// Распознавание речи ElevenLabs Scribe v3 Live: изучаемый язык (английский или корейский) — основной, русский — запасной.
// Режим автоопределения (multilang_mode) записывал короткие английские слова с акцентом кириллицей («Шап» вместо shop).

export type ScribeHandlers = {
  onPartial(text: string): void
  onCommitted(text: string): void
  onError(kind: string): void
  // Английские слова последней фразы, которые распознаны неуверенно (возможно, сказаны неразборчиво).
  onUnsure?(words: string[], text: string): void
}

// Уверенность модели в слове: logprob ниже порога (вероятность меньше ~30%) — слово расслышано плохо.
const UNSURE_LOGPROB = -1.2
const MAX_UNSURE = 3

type Word = { text?: unknown; type?: unknown; logprob?: unknown }

export function unsureWords(words: unknown): string[] {
  if (!Array.isArray(words)) return []
  const out: string[] = []
  for (const w of words as Word[]) {
    if (w?.type !== 'word' || typeof w.text !== 'string' || typeof w.logprob !== 'number') continue
    const bare = w.text.replace(/[.,!?;:"]/g, '')
    // Английское слово (буквы латиницы) или корейское (слоги хангыля); русские слова не подсвечиваем.
    const ko = /^[\uAC00-\uD7A3]+$/.test(bare)
    const clean = ko ? bare : w.text.replace(/[^a-z']/gi, '')
    if (ko ? clean.length < 1 : clean.length < 2 || !/^[a-z']+$/i.test(bare)) continue
    if (w.logprob < UNSURE_LOGPROB && !out.includes(clean)) out.push(clean)
  }
  return out.slice(0, MAX_UNSURE)
}

export type Scribe = {
  send(pcm: Int16Array): void
  // Слова, которые ученица, скорее всего, скажет: распознавание выберет их, а не похожие по звуку.
  expect(terms: string[]): void
  close(): void
}

export function scribeUrl(token: string, lang: 'en' | 'ko' = 'en'): string {
  const q = new URLSearchParams({
    model_id: 'scribe_v3_live',
    token,
    audio_format: 'pcm_16000',
    commit_strategy: 'vad',
    vad_silence_threshold_secs: '1.5',
    language_code: lang,
    include_timestamps: 'true',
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
  const ws = new WS(scribeUrl(token, currentTarget()))
  let closedByUs = false
  let failed = false
  let last: { text: string; type: string } | null = null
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
    let m: { message_type?: unknown; text?: unknown; words?: unknown }
    try {
      m = JSON.parse(String(e.data))
    } catch {
      return
    }
    const type = typeof m.message_type === 'string' ? m.message_type : ''
    const text = typeof m.text === 'string' ? m.text : ''
    if (type === 'partial_transcript') h.onPartial(text)
    else if (type === 'committed_transcript' || type === 'committed_transcript_with_timestamps') {
      // Фраза приходит дважды: обычным текстом и с уверенностью по словам, в любом порядке. Отдаём её один раз.
      const twin = last !== null && last.text === text && last.type !== type
      last = twin ? null : { text, type }
      if (!twin) h.onCommitted(text)
      if (type === 'committed_transcript_with_timestamps') {
        const unsure = unsureWords(m.words)
        if (unsure.length) h.onUnsure?.(unsure, text)
      }
    } else if (ERROR_TYPE.test(type)) fail(type)
  }
  let terms: string[] = []
  let sentTerms = '[]'
  const sendTerms = () => {
    const next = JSON.stringify(terms)
    if (ws.readyState !== WS.OPEN || next === sentTerms) return
    sentTerms = next
    ws.send(JSON.stringify({ message_type: 'update_keyterms', keyterms: terms }))
  }
  ws.onopen = sendTerms
  ws.onerror = () => fail('connection')
  ws.onclose = () => fail('closed')
  return {
    send(pcm) {
      if (ws.readyState !== WS.OPEN) return
      ws.send(
        JSON.stringify({ message_type: 'input_audio_chunk', audio_base_64: pcmToBase64(pcm), commit: false, sample_rate: 16000 }),
      )
    },
    expect(next) {
      terms = next
      sendTerms()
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
