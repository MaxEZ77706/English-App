// Программа: 20 уроков в 4 разделах. Анна ведёт каждый урок по этому плану, слова к уроку подбирает ИИ.
export type Lesson = {
  id: string
  n: number
  section: string
  ru: string // название для ученика
  en: string // тема для ИИ (не длиннее 60 символов)
  goal: string // цель урока по-русски
  pattern: string // главная фраза-образец
  scene: string // сценка для Анны
  review?: boolean // урок-повторение: без новых слов
  book?: BookInfo // урок по учебнику «Корейский язык для казахстанцев»
}

// Урок по учебнику: темы, слова и грамматика взяты из книги, примеры и диалоги — свои.
export type BookInfo = {
  part: 'abc' | 'lesson' // азбука хангыля или урок учебника
  page: number // страница книги, с которой начинается урок
  words: { word: string; translation: string }[] // слова урока из книги (для азбуки — буквы и слоги)
  grammar: { form: string; ru: string; example: string; exampleRu: string }[] // грамматика урока, пример свой
  sound: string // тема произношения
  culture: string // заметка о культуре своими словами
  dialogue: { who: string; ko: string; ru: string }[] // свой короткий диалог-образец
}

export const SECTIONS = ['О себе', 'Еда и покупки', 'Город и поездки', 'Здоровье и общение'] as const

const s1 = SECTIONS[0]
const s2 = SECTIONS[1]
const s3 = SECTIONS[2]
const s4 = SECTIONS[3]

export const LESSONS: Lesson[] = [
  { id: 'l01', n: 1, section: s1, ru: 'Знакомство', en: 'Meeting people: name and where you are from', goal: 'Научимся знакомиться и рассказывать, откуда вы', pattern: "My name is Olga. I'm from Moscow.", scene: 'You meet the student at a party. Introduce yourself and ask their name and where they are from.' },
  { id: 'l02', n: 2, section: s1, ru: 'Моя семья', en: 'My family', goal: 'Научимся рассказывать о семье', pattern: 'I have a son and two grandchildren.', scene: 'You are a new friend. Ask the student about their family: children, grandchildren, brothers and sisters.' },
  { id: 'l03', n: 3, section: s1, ru: 'Мой дом', en: 'My home and rooms', goal: 'Научимся описывать свой дом', pattern: 'There is a big kitchen in my flat.', scene: 'You are a friend who has never visited. Ask the student what their home is like and what rooms it has.' },
  { id: 'l04', n: 4, section: s1, ru: 'Мой день', en: 'My daily routine', goal: 'Научимся рассказывать, как проходит день', pattern: 'I get up at seven and have breakfast.', scene: 'You are a friend. Ask the student what they do in the morning, in the afternoon and in the evening.' },
  { id: 'l05', n: 5, section: s1, ru: 'Повторение: о себе', en: 'Review: talking about yourself', goal: 'Повторим, как рассказывать о себе', pattern: 'My name is… I have… There is… I get up at…', scene: 'You meet the student for the first time. Ask about their name, family, home and day, one question at a time.', review: true },
  { id: 'l06', n: 6, section: s2, ru: 'В кафе', en: 'At a cafe: ordering food and drinks', goal: 'Научимся заказывать еду и напитки', pattern: "I'd like a coffee, please.", scene: 'You are a waiter in a cafe. Greet the student, take their order and bring the bill.' },
  { id: 'l07', n: 7, section: s2, ru: 'В магазине', en: 'At a shop: asking the price', goal: 'Научимся спрашивать цену и покупать', pattern: 'How much is this bread?', scene: 'You are a shop assistant in a small food shop. The student buys a few things and asks the prices.' },
  { id: 'l08', n: 8, section: s2, ru: 'Готовим дома', en: 'Cooking at home: food and some/any', goal: 'Научимся говорить о продуктах и готовке', pattern: 'We need some eggs. Is there any milk?', scene: 'You and the student are cooking soup together. Ask what is in the fridge and what you need to buy.' },
  { id: 'l09', n: 9, section: s2, ru: 'Одежда', en: 'Buying clothes: size and colour', goal: 'Научимся выбирать и мерить одежду', pattern: 'Can I try it on?', scene: 'You are a shop assistant in a clothes shop. Help the student choose a sweater: size, colour and fitting room.' },
  { id: 'l10', n: 10, section: s2, ru: 'Повторение: еда и покупки', en: 'Review: food and shopping', goal: 'Повторим, как заказывать и покупать', pattern: "I'd like… How much is…? Can I try it on?", scene: 'You are a shop assistant at a market stall that sells food and clothes. The student buys several things.', review: true },
  { id: 'l11', n: 11, section: s3, ru: 'Как пройти', en: 'Asking for directions in a city', goal: 'Научимся спрашивать дорогу', pattern: 'Excuse me, where is the post office?', scene: 'You are a passer-by in the street. The student asks you the way to the post office and the station.' },
  { id: 'l12', n: 12, section: s3, ru: 'Транспорт', en: 'Public transport: bus, metro, tickets', goal: 'Научимся ездить на автобусе и метро', pattern: 'Which bus goes to the centre?', scene: 'You work at a ticket office. The student buys a ticket and asks which bus or train to take.' },
  { id: 'l13', n: 13, section: s3, ru: 'Гостиница', en: 'At a hotel: check-in and problems', goal: 'Научимся заселяться в гостиницу', pattern: 'I have a booking for two nights.', scene: 'You are a hotel receptionist. Check the student in, give the room number and answer their questions.' },
  { id: 'l14', n: 14, section: s3, ru: 'Аэропорт', en: 'At the airport: check-in and boarding', goal: 'Научимся проходить регистрацию в аэропорту', pattern: 'Where is the check-in for my flight?', scene: 'You work at the airport check-in desk. Ask for the passport, luggage and seat, then say the gate.' },
  { id: 'l15', n: 15, section: s3, ru: 'Повторение: город и поездки', en: 'Review: city and travel', goal: 'Повторим, как путешествовать', pattern: 'Where is…? Which bus…? I have a booking…', scene: 'The student is a tourist in London. You are a friendly local helping with directions, transport and a hotel.', review: true },
  { id: 'l16', n: 16, section: s4, ru: 'У врача', en: 'At the doctor: health problems', goal: 'Научимся рассказывать врачу, что болит', pattern: 'I have a headache and a sore throat.', scene: 'You are a doctor. Ask the student what the problem is, how long it has been and give simple advice.' },
  { id: 'l17', n: 17, section: s4, ru: 'Погода и планы', en: 'Weather and plans: going to', goal: 'Научимся говорить о погоде и планах', pattern: "It's sunny, so I'm going to work in the garden.", scene: 'You are a neighbour. Talk about the weather today and ask the student about their plans for the weekend.' },
  { id: 'l18', n: 18, section: s4, ru: 'Прошлые выходные', en: 'Last weekend: past simple', goal: 'Научимся рассказывать о прошлом', pattern: 'Last Sunday I went to the park and saw my friend.', scene: 'You are a friend. Ask the student what they did last weekend and react with interest.' },
  { id: 'l19', n: 19, section: s4, ru: 'Разговор по телефону', en: 'Phone calls: calling and booking', goal: 'Научимся говорить по телефону', pattern: 'Hello, can I speak to Maria, please?', scene: 'You answer the phone at a hairdresser. The student calls to book an appointment for Friday.' },
  { id: 'l20', n: 20, section: s4, ru: 'Итоговый урок', en: 'Final review of the course', goal: 'Повторим всё, что выучили', pattern: "My name is… I'd like… Where is…? I have a headache.", scene: 'You are a friendly English woman meeting the student on holiday. Talk about family, food, travel and plans.', review: true },
]

export function lessonById(id: string): Lesson | undefined {
  return LESSONS.find((l) => l.id === id)
}

// Раздел словаря для слов урока: отличается от свободных тем с таким же названием.
export function lessonTopicName(l: Lesson): string {
  return `${lessonLabel(l)} · ${l.ru}`
}

// Как называть урок на экране: «Урок 3», «Учебник, урок 3» или «Азбука 1».
export function lessonLabel(l: Lesson): string {
  if (l.book?.part === 'abc') return `Азбука ${l.n}`
  if (l.book) return `Учебник, урок ${l.n}`
  return `Урок ${l.n}`
}
