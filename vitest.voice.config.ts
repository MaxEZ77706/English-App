import { defineConfig } from 'vitest/config'

// Живая проверка распознавания и озвучки (тратит квоту ElevenLabs) запускается отдельно от обычных тестов.
export default defineConfig({
  test: { environment: 'node', include: ['tests/voice/*.live.ts'], maxConcurrency: 8 },
})
