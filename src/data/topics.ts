import type { IconName } from '../components/Icon'

export type Topic = { id: string; ru: string; en: string; icon: IconName; tone: string }

export const TOPICS: Topic[] = [
  { id: 'food', ru: 'Еда и кафе', en: 'Food and cafes', icon: 'cup', tone: 'amber' },
  { id: 'shop', ru: 'Магазин', en: 'Shopping', icon: 'cart', tone: 'blue' },
  { id: 'doctor', ru: 'У врача', en: 'At the doctor', icon: 'heart', tone: 'pink' },
  { id: 'travel', ru: 'Путешествие', en: 'Travel', icon: 'plane', tone: 'teal' },
  { id: 'family', ru: 'Семья', en: 'Family', icon: 'users', tone: 'purple' },
  { id: 'home', ru: 'Дом', en: 'Home and daily routine', icon: 'house', tone: 'coral' },
  { id: 'weather', ru: 'Погода', en: 'Weather and seasons', icon: 'sun', tone: 'amber' },
  { id: 'city', ru: 'Город', en: 'Around the city', icon: 'pin', tone: 'gray' },
]
