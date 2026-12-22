import { defineConfig } from 'vitest/config'

// Живые вопросы учительнице (стоят денег и тратят дневной лимит) запускаются отдельно от обычных тестов.
export default defineConfig({
  test: { environment: 'jsdom', include: ['tests/teacher/*.live.ts'], maxConcurrency: 8 },
})
