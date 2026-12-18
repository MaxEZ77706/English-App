import type { Topic } from './topics'

// Ролевые сценки: Анна — официант, врач, продавец; задание написано по-русски.
export const SCENES: Topic[] = [
  {
    id: 'scene-cafe', ru: 'В кафе', en: 'At a café', icon: 'cup', tone: 'amber',
    scene: { role: 'a friendly waiter', place: 'a small café in London', task: 'Закажите кофе и десерт, спросите, сколько это стоит, и попросите счёт.' },
  },
  {
    id: 'scene-shop', ru: 'В магазине одежды', en: 'In a clothes shop', icon: 'cart', tone: 'blue',
    scene: { role: 'a shop assistant', place: 'a clothes shop', task: 'Найдите свитер своего размера, спросите про другой цвет и узнайте цену.' },
  },
  {
    id: 'scene-pharmacy', ru: 'В аптеке', en: 'At the pharmacy', icon: 'heart', tone: 'pink',
    scene: { role: 'a pharmacist', place: 'a pharmacy', task: 'Скажите, что у вас болит голова, купите лекарство и спросите, как его принимать.' },
  },
  {
    id: 'scene-doctor', ru: 'У врача', en: 'At the doctor', icon: 'heart', tone: 'pink',
    scene: { role: 'a kind family doctor', place: 'a doctor’s office', task: 'Расскажите, что вас беспокоит и как давно, и спросите, что делать.' },
  },
  {
    id: 'scene-hotel', ru: 'В гостинице', en: 'At a hotel', icon: 'house', tone: 'coral',
    scene: { role: 'a hotel receptionist', place: 'a hotel lobby', task: 'Заселитесь: назовите своё имя, спросите про завтрак и пароль от Wi-Fi.' },
  },
  {
    id: 'scene-airport', ru: 'В аэропорту', en: 'At the airport', icon: 'plane', tone: 'teal',
    scene: { role: 'a check-in agent', place: 'an airport check-in desk', task: 'Зарегистрируйтесь на рейс, сдайте чемодан и спросите номер выхода на посадку.' },
  },
  {
    id: 'scene-street', ru: 'Спросить дорогу', en: 'Asking the way', icon: 'pin', tone: 'gray',
    scene: { role: 'a friendly passer-by', place: 'a street in a city', task: 'Спросите, как пройти до вокзала, и переспросите, если что-то непонятно.' },
  },
  {
    id: 'scene-neighbor', ru: 'Новый сосед', en: 'Meeting a neighbour', icon: 'users', tone: 'purple',
    scene: { role: 'a new neighbour', place: 'the staircase of a block of flats', task: 'Познакомьтесь: расскажите немного о себе и спросите соседа о нём.' },
  },
]
