import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// Сервер Vercel запускает эти файлы как модули Node: относительный импорт без «.js» роняет функцию.
test('files the server loads import each other with .js', () => {
  for (const f of ['api/_lib/handler.ts', 'api/_lib/model.ts', 'api/_lib/pixabay.ts', 'api/_lib/eleven.ts', 'src/lib/prompt.ts', 'src/lib/target.ts']) {
    const src = readFileSync(f, 'utf8')
    for (const m of src.matchAll(/^import (?!type )[^'"]*from '(\.[^']+)'/gm)) expect(m[1], `${f}: ${m[1]}`).toMatch(/\.js$/)
  }
})
