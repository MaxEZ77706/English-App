import type { Topic } from '../topics'

// Ролевые сценки для корейского: те же восемь ситуаций, но в Корее. Задание — по-русски.
export const SCENES_KO: Topic[] = [
  {
    id: 'ko-scene-cafe', ru: 'В кафе', en: 'At a café', icon: 'cup', tone: 'amber',
    scene: { role: 'a friendly waiter', place: 'a small café in Seoul', task: 'Закажите кофе и кимпаб, спросите, сколько это стоит в вонах, и попросите счёт.' },
  },
  {
    id: 'ko-scene-shop', ru: 'В магазине одежды', en: 'In a clothes shop', icon: 'cart', tone: 'blue',
    scene: { role: 'a shop assistant', place: 'a clothes shop at Dongdaemun market in Seoul', task: 'Найдите свитер своего размера, спросите про другой цвет и узнайте цену.' },
  },
  {
    id: 'ko-scene-pharmacy', ru: 'В аптеке', en: 'At the pharmacy', icon: 'heart', tone: 'pink',
    scene: { role: 'a pharmacist', place: 'a neighbourhood pharmacy in Seoul', task: 'Скажите, что у вас болит голова, купите лекарство и спросите, как его принимать.' },
  },
  {
    id: 'ko-scene-doctor', ru: 'У врача', en: 'At the doctor', icon: 'heart', tone: 'pink',
    scene: { role: 'a kind doctor', place: 'a small local clinic in Seoul', task: 'Расскажите, что вас беспокоит и как давно, и спросите, что делать.' },
  },
  {
    id: 'ko-scene-hotel', ru: 'В гостинице', en: 'At a hotel', icon: 'house', tone: 'coral',
    scene: { role: 'a hotel receptionist', place: 'a hotel lobby in Busan', task: 'Заселитесь: назовите своё имя, спросите про завтрак и пароль от Wi-Fi.' },
  },
  {
    id: 'ko-scene-airport', ru: 'В аэропорту', en: 'At the airport', icon: 'plane', tone: 'teal',
    scene: { role: 'a check-in agent', place: 'a check-in desk at Incheon Airport', task: 'Зарегистрируйтесь на рейс, сдайте чемодан и спросите номер выхода на посадку.' },
  },
  {
    id: 'ko-scene-street', ru: 'Спросить дорогу', en: 'Asking the way', icon: 'pin', tone: 'gray',
    scene: { role: 'a friendly passer-by', place: 'a street in Seoul', task: 'Спросите, как дойти до станции метро и где пополнить карту T-money, и переспросите, если что-то непонятно.' },
  },
  {
    id: 'ko-scene-neighbor', ru: 'Новый сосед', en: 'Meeting a neighbour', icon: 'users', tone: 'purple',
    scene: { role: 'a new neighbour', place: 'the lift of an apartment building in Seoul', task: 'Познакомьтесь: расскажите немного о себе и спросите соседа о нём.' },
  },
]
