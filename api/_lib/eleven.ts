// Вызовы ElevenLabs с сервера: ключ никогда не уходит в браузер.
const BASE = 'https://api.elevenlabs.io'

export const DEFAULT_VOICE_ID = 'EXAVITQu4vr4xnSDxMaL' // стандартный голос Sarah
export const SESSION_SECONDS = 1800
const VOICE_SEED = 4242

// Голос говорит на чужом языке со своим родным акцентом, поэтому русские куски можно озвучивать
// отдельным русским голосом (ELEVENLABS_VOICE_ID_RU). Без него всё читает основной голос.
// Корейский читает свой голос (учительница Сора, ELEVENLABS_VOICE_ID_KO); без него — основной голос.
export function pickVoice(
  env: { ELEVENLABS_VOICE_ID?: string; ELEVENLABS_VOICE_ID_RU?: string; ELEVENLABS_VOICE_ID_KO?: string },
  lang?: 'ru' | 'en' | 'ko',
): string {
  const main = env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID
  if (lang === 'ko' && env.ELEVENLABS_VOICE_ID_KO) return env.ELEVENLABS_VOICE_ID_KO
  return lang === 'ru' && env.ELEVENLABS_VOICE_ID_RU ? env.ELEVENLABS_VOICE_ID_RU : main
}

// Одноразовый пропуск для распознавания речи прямо из браузера (живёт 15 минут, расходуется при подключении).
export async function createSttToken(apiKey: string): Promise<string> {
  const res = await fetch(
    `${BASE}/v1/single-use-token/realtime_scribe?max_session_duration_seconds=${SESSION_SECONDS}`,
    { method: 'POST', headers: { 'xi-api-key': apiKey }, signal: AbortSignal.timeout(10_000) },
  )
  if (!res.ok) throw new Error(`elevenlabs token ${res.status}`)
  const data = (await res.json()) as { token?: unknown }
  if (typeof data.token !== 'string' || !data.token) throw new Error('elevenlabs token missing')
  return data.token
}

// Одно предложение учителя в mp3.
export async function synthesize(
  apiKey: string,
  voiceId: string,
  text: string,
  signal?: AbortSignal,
  lang?: 'ru' | 'en' | 'ko',
  slow = false,
): Promise<ArrayBuffer> {
  const res = await fetch(`${BASE}/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream?output_format=mp3_44100_64`, {
    method: 'POST',
    headers: { 'xi-api-key': apiKey, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({
      text,
      model_id: 'eleven_flash_v2_5',
      // Принудительный язык: иначе русское может прозвучать с английским акцентом.
      ...(lang ? { language_code: lang } : {}),
      // Каждая фраза озвучивается отдельным запросом. При стабильности 0.5 тембр заметно плавал от фразы к фразе,
      // поэтому голос держим стабильнее и с постоянным seed, чтобы Анна звучала одинаково весь урок.
      // «Повторить медленнее» — самая медленная скорость, которую позволяет ElevenLabs.
      voice_settings: { stability: 0.8, similarity_boost: 0.85, speed: slow ? 0.7 : 0.9 },
      seed: VOICE_SEED,
    }),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000),
  })
  if (!res.ok) throw new Error(`elevenlabs tts ${res.status}`)
  return res.arrayBuffer()
}
