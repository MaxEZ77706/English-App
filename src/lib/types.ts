export type Level = 'A1' | 'A2' | 'B1' | 'B2'

export interface Profile {
  age: number
  level: Level
}

export interface Word {
  id: string
  word: string
  translation: string
  box: number
  due: number // ms timestamp
}

export interface ChatMsg {
  role: 'user' | 'assistant'
  text: string
  correction?: { fixed: string; explanation: string } | null
  newWords?: { word: string; translation: string }[]
}
