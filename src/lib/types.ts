export type Level = 'A1' | 'A2' | 'B1' | 'B2'

export interface Profile {
  age: number
  level: Level
  lang?: 'ko' // какой язык учим; без поля — английский
}

export interface Word {
  id: string
  word: string
  translation: string
  box: number
  due: number // ms timestamp
  topic?: string // русское название темы; без темы — «Общие»
  emoji?: string // картинка слова для «Слова дня»
  photo?: string // фото с Pixabay для «Слова дня»
}

export interface ChatMsg {
  role: 'user' | 'assistant'
  text: string
  correction?: { fixed: string; explanation: string } | null
  newWords?: { word: string; translation: string }[]
  hidden?: boolean // служебная первая реплика чата на тему, на экране не видна
  topic?: string // тема чата (у служебной реплики)
  words?: { word: string; translation: string }[] // новые слова темы (у служебной реплики)
  rule?: boolean // чат о правиле грамматики: тема — это правило, слова из него в словарь без темы
}
