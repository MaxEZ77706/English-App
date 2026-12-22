// Подменяет память и сервер для проверки экранов: настоящие данные и платные запросы не трогаем.
const mem = new Map<string, string>()
const q = new URLSearchParams(location.search)
Object.defineProperty(window, 'localStorage', {
  value: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k),
    clear: () => mem.clear(),
    key: (i: number) => [...mem.keys()][i] ?? null,
    get length() { return mem.size },
  },
})
// Окно проверки может быть скрыто, а урок при этом встаёт на паузу: говорим, что экран виден.
Object.defineProperty(document, 'hidden', { get: () => false })
Object.defineProperty(document, 'visibilityState', { get: () => 'visible' })
const ko = q.get('lang') !== 'en'
const k = (x: string) => (ko ? `${x}:ko` : x)
if (ko) mem.set('target', '"ko"')
mem.set(k('profile'), JSON.stringify({ age: 64, level: 'A1' }))
mem.set(k('seeded'), 'true')
const now = Date.now()
const words = ko
  ? [['월요일', 'понедельник'], ['선생님', 'учитель, преподаватель'], ['안녕하세요', 'здравствуйте'], ['화장실', 'туалет']]
  : [['Monday', 'понедельник'], ['grandchildren', 'внуки'], ['refrigerator', 'холодильник'], ['tea', 'чай']]
mem.set(k('words'), JSON.stringify(words.map(([word, translation], i) => ({ id: String(i), word, translation, box: 1, due: now - 1, topic: i < 2 ? 'Дата и дни недели' : undefined }))))
mem.set(k('chat'), JSON.stringify([
  { role: 'user', text: ko ? 'почему 마셔요, а не 마시어요?' : 'yesterday I goed to the shop' },
  {
    role: 'assistant',
    text: ko ? 'Основа 마시 и окончание 어 сливаются: 마시 + 어 = 마셔요. Например: 물을 마셔요, «я пью воду».' : 'You went to the shop! What did you buy there?',
    correction: ko ? null : { fixed: 'Yesterday I went to the shop.', explanation: 'Прошедшее время от go — went, это неправильный глагол.' },
    newWords: ko ? [{ word: '물', translation: 'вода' }] : [{ word: 'buy', translation: 'покупать' }],
  },
]))

export const REPLIES = ko
  ? ['Начнём с грамматики. Слово 부터 значит «с», а 까지 — «до». 월요일부터 금요일까지 일해요: я работаю с понедельника по пятницу. Повторите, пожалуйста.', 'Отлично! А теперь слово 월, «месяц». Пять — это 오. Как будет «май»?']
  : ['Здравствуйте! Сегодня учим знакомство. My name is Anna. Меня зовут Анна. Скажите: My name is.', 'Отлично! What is your name? Как вас зовут?']
let n = 0
window.fetch = (async (u: RequestInfo | URL) => {
  const url = String(u)
  if (url.endsWith('/api/talk')) return new Response(REPLIES[Math.min(n++, 1)])
  if (url.endsWith('/api/check')) return new Response(JSON.stringify({ raw: '{"correction":null}' }))
  return new Response('{}', { status: 503 })
}) as typeof fetch
