import type { IconName } from '../components/Icon'

// Короткие диалоги для тренировки на слух: реплика звучит, текст и перевод — по кнопке, в конце вопрос.
export type Dialogue = {
  id: string
  ru: string
  icon: IconName
  lines: { en: string; ru: string }[]
  question: { ru: string; options: string[]; answer: number }
}

export const DIALOGUES: Dialogue[] = [
  {
    id: 'cafe', ru: 'Заказ в кафе', icon: 'cup',
    lines: [
      { en: 'Good morning! What would you like?', ru: 'Доброе утро! Что вы хотите?' },
      { en: 'A cup of tea with milk, please.', ru: 'Чашку чая с молоком, пожалуйста.' },
      { en: 'Anything to eat?', ru: 'Что-нибудь поесть?' },
      { en: 'Yes, a piece of apple cake.', ru: 'Да, кусочек яблочного пирога.' },
      { en: 'That’s five pounds, please.', ru: 'С вас пять фунтов, пожалуйста.' },
    ],
    question: { ru: 'Что заказала посетительница?', options: ['Кофе и булочку', 'Чай с молоком и яблочный пирог', 'Сок и салат'], answer: 1 },
  },
  {
    id: 'shop', ru: 'В магазине', icon: 'cart',
    lines: [
      { en: 'Excuse me, where is the bread?', ru: 'Извините, где хлеб?' },
      { en: 'It’s in aisle three, next to the milk.', ru: 'В третьем ряду, рядом с молоком.' },
      { en: 'Thank you. And how much are the apples?', ru: 'Спасибо. А сколько стоят яблоки?' },
      { en: 'Two pounds a kilo.', ru: 'Два фунта за килограмм.' },
    ],
    question: { ru: 'Где лежит хлеб?', options: ['Рядом с молоком', 'У кассы', 'Рядом с яблоками'], answer: 0 },
  },
  {
    id: 'doctor', ru: 'У врача', icon: 'heart',
    lines: [
      { en: 'Hello. What’s the problem?', ru: 'Здравствуйте. Что вас беспокоит?' },
      { en: 'I have a bad cough.', ru: 'У меня сильный кашель.' },
      { en: 'How long have you had it?', ru: 'Как давно он у вас?' },
      { en: 'For about a week.', ru: 'Примерно неделю.' },
      { en: 'Drink warm water and take this medicine twice a day.', ru: 'Пейте тёплую воду и принимайте это лекарство два раза в день.' },
    ],
    question: { ru: 'Как часто нужно принимать лекарство?', options: ['Один раз в день', 'Три раза в день', 'Два раза в день'], answer: 2 },
  },
  {
    id: 'way', ru: 'Как пройти', icon: 'pin',
    lines: [
      { en: 'Excuse me, how do I get to the station?', ru: 'Извините, как пройти к вокзалу?' },
      { en: 'Go straight on and turn left at the bank.', ru: 'Идите прямо и поверните налево у банка.' },
      { en: 'Is it far?', ru: 'Это далеко?' },
      { en: 'No, it’s about five minutes on foot.', ru: 'Нет, примерно пять минут пешком.' },
    ],
    question: { ru: 'Где нужно повернуть?', options: ['У банка налево', 'У парка направо', 'У магазина налево'], answer: 0 },
  },
  {
    id: 'phone', ru: 'Звонок внучке', icon: 'call',
    lines: [
      { en: 'Hi, Grandma! How are you?', ru: 'Привет, бабушка! Как ты?' },
      { en: 'I’m fine, thank you. How was school today?', ru: 'Хорошо, спасибо. Как сегодня было в школе?' },
      { en: 'Great! We had a music lesson.', ru: 'Отлично! У нас был урок музыки.' },
      { en: 'Lovely. Come and visit me on Sunday.', ru: 'Чудесно. Приходи ко мне в гости в воскресенье.' },
    ],
    question: { ru: 'Когда бабушка зовёт внучку в гости?', options: ['В субботу', 'В воскресенье', 'Завтра'], answer: 1 },
  },
  {
    id: 'hotel', ru: 'В гостинице', icon: 'house',
    lines: [
      { en: 'Good evening. I have a room booked.', ru: 'Добрый вечер. У меня забронирован номер.' },
      { en: 'What is your name, please?', ru: 'Как вас зовут?' },
      { en: 'Anna Petrova.', ru: 'Анна Петрова.' },
      { en: 'Your room is 214. Breakfast is from seven to ten.', ru: 'Ваш номер 214. Завтрак с семи до десяти.' },
    ],
    question: { ru: 'Во сколько начинается завтрак?', options: ['В шесть', 'В восемь', 'В семь'], answer: 2 },
  },
]
