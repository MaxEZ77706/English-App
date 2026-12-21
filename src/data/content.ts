import type { Level } from '../lib/types'
import { currentTarget } from '../lib/target'
import { DIALOGUES, type Dialogue } from './dialogues'
import { DIALOGUES_KO } from './ko/dialogues'
import { BOOK_ABC, BOOK_LESSONS } from './ko/book'
import { LESSONS_KO } from './ko/lessons'
import { SCENES_KO } from './ko/scenes'
import { LEVEL_WORDS_KO } from './ko/words'
import { LESSONS, type Lesson } from './lessons'
import { SCENES } from './scenes'
import type { Topic } from './topics'
import { LEVEL_WORDS } from './words'

// Уроки, сценки, диалоги и стартовые слова того языка, который сейчас учим.
const ko = () => currentTarget() === 'ko'
export const courseLessons = (): Lesson[] => (ko() ? LESSONS_KO : LESSONS)
export const courseScenes = (): Topic[] => (ko() ? SCENES_KO : SCENES)
export const courseDialogues = (): Dialogue[] => (ko() ? DIALOGUES_KO : DIALOGUES)
export const starterWords = (level: Level): { word: string; translation: string }[] =>
  (ko() ? LEVEL_WORDS_KO : LEVEL_WORDS)[level]
// Уроки по учебнику «Корейский язык для казахстанцев»: азбука и 15 уроков (только для корейского).
export const bookLessons = (): Lesson[] => (ko() ? [...BOOK_ABC, ...BOOK_LESSONS] : [])
