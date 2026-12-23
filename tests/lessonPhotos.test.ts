import { existsSync, readdirSync } from 'node:fs'
import { expect, it } from 'vitest'
import { BOOK_ABC, BOOK_LESSONS } from '../src/data/ko/book'
import { LESSONS_KO } from '../src/data/ko/lessons'
import { lessonPhoto } from '../src/data/lessonPhotos'
import { LESSONS } from '../src/data/lessons'

const all = [...LESSONS, ...LESSONS_KO, ...BOOK_ABC, ...BOOK_LESSONS]

it('has an existing photo for every lesson and no unused files', () => {
  const missing = all.filter((l) => !lessonPhoto(l.id) || !existsSync(`public${lessonPhoto(l.id)}`)).map((l) => l.id)
  expect(missing).toEqual([])
  const used = new Set(all.map((l) => lessonPhoto(l.id)))
  expect(readdirSync('public/lessons').filter((f) => !used.has(`/lessons/${f}`))).toEqual([])
})
