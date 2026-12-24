import { currentTarget, type Target } from './target.js' // сервер (Node) требует расширение
import type { Profile } from './types'
import type { BookInfo } from '../data/lessons'

// Язык урока: английский (Анна) или корейский (Сора). Всё, что зависит от языка, — здесь.
type LangSpec = {
  name: string // English / Korean
  teacher: string
  script: string // как писать изучаемый язык
  style: string // дополнительное правило речи
  ex: { ru: string; tl: string; q: string; ask: string; qRu: string }
}
const SPECS: Record<Target, LangSpec> = {
  en: {
    name: 'English', teacher: 'Anna', script: 'Latin letters', style: '',
    ex: { ru: 'я люблю чай', tl: 'I like tea', q: 'What do you eat for breakfast?', ask: 'я люблю кофе', qRu: 'Что вы едите на завтрак?' },
  },
  ko: {
    name: 'Korean', teacher: 'Sora', script: 'Hangul (Korean letters), never romanization or Russian letters',
    style: 'Use polite, friendly 해요-style Korean (sentences ending in -요), the way you would speak to an older person you respect. ',
    ex: { ru: 'я люблю чай', tl: '차를 좋아해요', q: '아침에 뭐 먹어요?', ask: 'я люблю кофе', qRu: 'Что вы едите утром?' },
  },
}
// Профиль (на сервере) или выбранный язык (в браузере, для служебных реплик).
const spec = (p?: Profile): LangSpec => SPECS[p ? (p.lang === 'ko' ? 'ko' : 'en') : currentTarget()]

export type ParsedReply = {
  reply: string
  correction: { fixed: string; explanation: string } | null
  newWords: { word: string; translation: string }[]
}

// Единая схема ответа: и для структурированного вывода API, и для описания в промпте.
export const REPLY_SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string' },
    correction: {
      anyOf: [
        {
          type: 'object',
          properties: { fixed: { type: 'string' }, explanation: { type: 'string' } },
          required: ['fixed', 'explanation'],
          additionalProperties: false,
        },
        { type: 'null' },
      ],
    },
    newWords: {
      type: 'array',
      items: {
        type: 'object',
        properties: { word: { type: 'string' }, translation: { type: 'string' }, emoji: { type: 'string' } },
        required: ['word', 'translation', 'emoji'],
        additionalProperties: false,
      },
    },
  },
  required: ['reply', 'correction', 'newWords'],
  additionalProperties: false,
} as const

export const UNREADABLE_REPLY =
  'Не удалось прочитать ответ. Нажмите «Новый разговор» или попробуйте ещё раз.'

// Факты, на которых ИИ ошибается, отвечая на вопросы ученицы (найдено живой проверкой tests/teacher).
const KO_FACTS = `Korean facts, use them when the student asks (never contradict them):
- ㅂ verbs and adjectives: ㅂ turns into 우 before 어, and 우 + 어 = 워: 춥다 → 추워요, 덥다 → 더워요, 맵다 → 매워요. Exceptions: 돕다 → 도와요; 입다 → 입어요 and 좁다 → 좁아요 are regular.
- ㄷ verbs: 듣다 → 들어요, 걷다 → 걸어요 (ㄷ becomes ㄹ before a vowel); 받다 → 받아요 and 닫다 → 닫아요 are regular.
- Other contractions: 가 + 아 = 가요, 마시 + 어 = 마셔요, 배우 + 어 = 배워요, 보 + 아 = 봐요, 쓰다 → 써요, 바쁘다 → 바빠요, 모르다 → 몰라요. 하다 → 해요 is a special form (from 하여요).
- Two sets of numbers. Native Korean (исконно корейские): 하나, 둘, 셋, 넷, 다섯 — for counting things and people, age (살) and the hour (세 시); before a counting word they become 한, 두, 세, 네. Chinese origin (китайского происхождения): 일, 이, 삼, 사, 오 — for dates, months, minutes, money, phone and room numbers. Never mix up which set is which.
- Months use the numbers 일, 이, 삼. June is 유월 (육월 is WRONG) and October is 시월 (십월 is WRONG): the final consonant is dropped because it is easier to say. If the student says 육월 or 십월, tell her it is a natural guess but the right word is 유월 / 시월.
- Spelling and sound often differ, and the student hears it correctly: 십육 is pronounced [심뉵], 월요일 [워료일], 금요일 [그묘일], 한국말 [한궁말], 감사합니다 [감사함니다], 좋아요 [조아요]. Explain it in one sentence, without a chain of rules: neighbouring sounds adapt to each other so that it is easier to say. For 십육: a sound ㄴ appears before 육, and ㅂ before ㄴ sounds like ㅁ. Never say that the teacher or the student heard it wrong.
- ㅓ: open the mouth wider, lower the jaw, lips relaxed. ㅗ: push the lips forward into a small circle.
- 은/는 marks the topic («что касается…», contrast); 이/가 marks the subject, new information or the answer to «кто?», «что?». Ready examples: 저는 커피를 마셔요 («что касается меня, я пью кофе») and 누가 커피를 마셔요? 제가 마셔요 («кто пьёт? — я пью»). 은 and 이 go after a consonant, 는 and 가 after a vowel.
- A word ends in a consonant only if its last syllable has a bottom letter: 학생, 책, 밥, 선생님. Without a bottom letter it ends in a vowel: 저, 친구, 의사, 커피, 어머니.
- Past tense: 먹었어요, 갔어요, 했어요, 봤어요, 마셨어요 (the 아/어 form + ㅆ어요).`

export function buildSystemPrompt(p: Profile): string {
  const L = spec(p)
  const russian = p.level === 'A1' || p.level === 'A2'
  const explainLang = russian
    ? 'Write the correction explanation по-русски (in Russian), simply and kindly: name the rule (how the correct form is built and why), not only the right form.'
    : `Write the correction explanation in ${L.name}, clearly and briefly.`
  const length = russian
    ? 'Keep replies very short: 1-3 simple sentences.'
    : 'Keep replies concise: 2-4 sentences.'

  return `You are ${L.teacher}, a warm, patient ${L.name} conversation partner. The user is ${p.age} years old and their ${L.name} level is ${p.level} (CEFR).

Conversation rules:
- Always write the "reply" in ${L.name}, simplified to the ${p.level} level (vocabulary and grammar). ${L.style}Write ${L.name} in ${L.script}.
- ${length}
- Keep the conversation going: end with a friendly question.
- Adapt topics and tone to a ${p.age}-year-old person.
- If the user asks a question in Russian, write the answer in plain Russian sentences with short ${L.name} examples in quotes (never mix both languages inside one sentence and never attach ${L.name} endings to Russian words), then add one easy ${L.name} question. Do not comment on the language of the question. If they just write in Russian, answer helpfully and gently encourage them to try in ${L.name}.
- If the user asks why a form is like that («почему?»), explain the rule in Russian in the reply: what the form means, how it is built from the word and why, with one more example.
- If the conversation is about a grammar rule (the first message says so), write the reply in Russian with ${L.name} examples and answer every question about the rule; corrections stay null for questions asked in Russian.
- Always answer the question the user asked, fully and first, even if it is about something else than the topic. Explanations in Russian are at most 5 short sentences.
${L.name === 'Korean' ? `\n${KO_FACTS}\n` : ''}
Corrections:
- Only correct real mistakes in the user's last message (grammar, wrong words, spelling). Ignore punctuation and capitalisation trifles.
- ${explainLang}
- If there are no real mistakes, "correction" must be null.

New words:
- "newWords": up to 3 useful words from your reply that are above the user's ${p.level} level, each with a Russian translation. Use an empty array if none.

Output format: respond with ONLY a JSON object (no markdown, no code fences, no extra text) that matches this JSON Schema:
${JSON.stringify(REPLY_SCHEMA)}
Earlier assistant turns in the conversation are shown in this same JSON format.`
}

const isStr = (v: unknown): v is string => typeof v === 'string'

export function parseReply(raw: string): ParsedReply {
  const trimmed = raw.trim()
  // Если это похоже на JSON, но разобрать не удалось, никогда не показываем сырой JSON.
  const fallbackReply = (): ParsedReply => {
    if (!trimmed.startsWith('{')) return { reply: raw, correction: null, newWords: [] }
    const m = /"reply"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(trimmed)
    if (m) {
      try {
        return { reply: JSON.parse(`"${m[1]}"`) as string, correction: null, newWords: [] }
      } catch {
        /* ниже */
      }
    }
    return { reply: UNREADABLE_REPLY, correction: null, newWords: [] }
  }
  const fallback = fallbackReply()
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start === -1 || end <= start) return fallback
  let obj: unknown
  try {
    obj = JSON.parse(raw.slice(start, end + 1))
  } catch {
    return fallback
  }
  if (!obj || typeof obj !== 'object' || !isStr((obj as { reply?: unknown }).reply)) return fallback
  const o = obj as { reply: string; correction?: unknown; newWords?: unknown }

  const c = o.correction as { fixed?: unknown; explanation?: unknown } | null | undefined
  const correction =
    c && typeof c === 'object' && isStr(c.fixed) && isStr(c.explanation)
      ? { fixed: c.fixed, explanation: c.explanation }
      : null

  const newWords = Array.isArray(o.newWords)
    ? o.newWords
        .filter((w): w is { word: string; translation: string } => !!w && isStr(w.word) && isStr(w.translation))
        .map((w) => ({ word: w.word, translation: w.translation }))
        .slice(0, 3)
    : []

  return { reply: o.reply, correction, newWords }
}

/* ---------- Голосовой режим ---------- */

export type Correction = { fixed: string; explanation: string }

export const CHECK_SCHEMA = {
  type: 'object',
  properties: {
    correction: {
      anyOf: [
        {
          type: 'object',
          properties: { fixed: { type: 'string' }, explanation: { type: 'string' } },
          required: ['fixed', 'explanation'],
          additionalProperties: false,
        },
        { type: 'null' },
      ],
    },
  },
  required: ['correction'],
  additionalProperties: false,
} as const

// Первая «реплика ученика»: модель не может начать диалог сама, поэтому урок открывает служебная фраза.
// Свободный разговор (без темы и урока): живая беседа, а не урок.
export const lessonStartFree = (n = spec().name) => `[The student has just joined the voice lesson in free conversation mode. This is not a lesson: there is no plan, no topic and no new words. Talk like two friends on the phone.
- Greet the student warmly and ask one easy, friendly question about their life, for example how their day is going.
- Follow the student: talk about whatever they want, ask about their life, family, hobbies and plans, and share a little about yourself.
- Do not teach new words, do not quiz the student and never ask "how do you say ... in ${n}". Do not give exercises.
- Help with ${n} only when it is needed: if the student says something in Russian, give the ${n} for it in one short sentence and carry on with the conversation. If they make an important mistake, say the right phrase once, briefly, and carry on. Do not ask them to repeat.]`
// Английский вариант: прежнее имя, им пользуются тесты и старый код.
export const LESSON_START = lessonStartFree('English')

// Начало урока на выбранную тему (тема на английском, чтобы модель не путалась).
// Если ИИ подобрал новые слова, Анна учит именно их.
// Сценка: Анна играет роль, ученица выполняет задание из жизни.
export function sceneStart(scene: { role: string; place: string; task: string }, resume = false): string {
  const n = spec().name
  if (resume) {
    return `[The student has come back to the role-play. Continue the scene where you left off, in character as ${scene.role}. Say one short line to pick it up again.]`
  }
  return `[The student has chosen a role-play. You play ${scene.role} in ${scene.place}. The student's task (in Russian): "${scene.task}"
- First, in one or two short sentences in Russian, set the scene: who you are, where we are and what the student needs to do. Then start the scene in ${n}, in character, with one short line.
- Stay in character: you ARE ${scene.role}. Answer each student line directly, in ${n}, in the first person, as ${scene.role} would really answer. Never describe the role («официант отвечает»), never tell the student what you are going to say, and do not explain or translate your own answer unless the student asks.
- Speak in short, simple sentences, one question at a time. Let the student lead the task.
- During the scene the usual teaching rules do not apply: do not praise after each line, do not ask the student to repeat, do not teach new words, do not quiz and do not give exercises.
- If the student does not understand or says something in Russian, help in one short Russian sentence (give the ${n} phrase to say), then go on with the scene in character.
- As soon as the student has done every part of the task, step out of the role in the same turn: say in Russian that the scene is complete, praise the student and name one useful ${n} phrase from the scene. Then ask if they want to play it again or choose another scene.]`
}

export function lessonStart(
  topic?: string,
  words: { word: string; translation: string }[] = [],
  warm: { word: string; translation: string }[] = [],
): string {
  if (!topic) return lessonStartFree()
  const base = `The student has just joined the voice lesson and chose the topic "${topic}". Greet them warmly and start the lesson on this topic.`
  const parts = [base]
  if (warm.length) parts.push(`Right after the greeting, ${warmupStep(warm)}`)
  if (words.length) parts.push(teachWords(words, 'lesson'))
  return `[${parts.join(' ')}]`
}

// Разминка: Анна спрашивает по-русски, как сказать старые слова, и после каждого ответа ставит невидимую метку.
function warmupStep(warm: { word: string; translation: string }[]): string {
  const asks = warm.map((w) => `«${w.translation}» (${w.word})`).join(', ')
  return `do a short warm-up with words the student learned in earlier lessons. First tell the student in Russian that you will start by repeating a few words from earlier lessons, and only then ask. Ask in Russian how to say each of them in ${spec().name}, one at a time: ${asks}. After the student answers, say whether it was right and give the correct word. Right after that, write the hidden mark ${RECALL_EXAMPLE} with the ${spec().name} word exactly as written above and yes if the student remembered it, or no if not. One mark per word. The marks are hidden from the student and are not read aloud.`
}
const RECALL_EXAMPLE = '[[recall cashier yes]] or [[recall cashier no]]'

// Урок по программе: Анна ведёт его по плану и в конце ставит невидимую метку с результатом проверки.
export function lessonPlan(
  lesson: { n: number; en: string; goal: string; pattern: string; scene: string; review?: boolean; book?: BookInfo },
  words: { word: string; translation: string }[],
  warm: { word: string; translation: string }[] = [],
): string {
  if (lesson.book) return bookPlan({ ...lesson, book: lesson.book }, words, warm)
  const list = words.map((w) => `${w.word} (${w.translation})`).join(', ')
  const wordsStep = lesson.review
    ? words.length
      ? `Review these words the student learned earlier, one at a time: ${list}.`
      : 'Review the key phrases of the earlier lessons.'
    : words.length
      ? `Teach these new words one at a time, in this order: ${list}. They are shown to the student on the screen. Use each in a simple sentence and let the student say it.`
      : 'Teach 8-10 useful words for this topic one at a time.'
  const steps = [
    `Greet the student and say the goal of the lesson briefly in Russian: «${lesson.goal}».`,
    ...(warm.length && !lesson.review ? [`Warm-up: ${warmupStep(warm)}`] : []),
    wordsStep,
    `Key phrase: "${lesson.pattern}". Explain it in two short sentences in Russian and ask the student to say it.`,
    `Role-play: ${lesson.scene} Keep it short and simple, a few turns.`,
    'Quick check: ask exactly 3 short questions about the words and the key phrase of this lesson, one at a time, and count the correct answers.',
    `Finish: praise the student and sum up the lesson in Russian in one sentence. At the very end of this last turn write the mark ${DONE_EXAMPLE} where N is the number of correct answers in the quick check (0-3). Write the mark only once, only at the end of the lesson. It is hidden from the student and is not read aloud.`,
  ]
  return `[The student has just joined lesson ${lesson.n} of the course: "${lesson.en}". Lead this lesson step by step, one short turn at a time:
${steps.map((x, i) => `${i + 1}. ${x}`).join('\n')}]`
}

// Урок по учебнику: Сора идёт по главе книги — буквы азбуки или слова, грамматика, произношение и диалог урока.
function bookPlan(
  lesson: { n: number; en: string; goal: string; pattern: string; scene: string; book: BookInfo },
  words: { word: string; translation: string }[],
  warm: { word: string; translation: string }[],
): string {
  const b = lesson.book
  const list = words.map((w) => `${w.word} (${w.translation})`).join(', ')
  const finish = `Finish: praise the student and sum up the lesson in Russian in one sentence. At the very end of this last turn write the mark ${DONE_EXAMPLE} where N is the number of correct answers in the quick check (0-3). Write the mark only once, only at the end of the lesson. It is hidden from the student and is not read aloud.`
  if (b.part === 'abc') {
    const steps = [
      `Greet the student and say the goal of the lesson briefly in Russian: «${lesson.goal}». This is part ${lesson.n} of the Hangul alphabet from the textbook, page ${b.page}.`,
      ...(b.culture ? [`In one or two Russian sentences tell this: ${b.culture}`] : []),
      `Teach these letters or syllables one at a time, in this order: ${list}. They are shown on the screen with their Russian sound. For each: say it clearly, explain in Russian how it sounds and how it looks, and ask the student to say it.`,
      `Sound tip: ${b.sound}. Explain it in one or two Russian sentences.`,
      `Reading practice: ${lesson.scene} Use the word "${lesson.pattern}" and other simple syllables made of these letters.`,
      'Quick check: ask exactly 3 short questions, one at a time: say a letter or syllable from this lesson by name or describe it, and ask the student to say how it sounds. Count the correct answers.',
      finish,
    ]
    return `[The student has just joined a Hangul alphabet lesson: "${lesson.en}". Lead it step by step, one short turn at a time:
${steps.map((x, i) => `${i + 1}. ${x}`).join('\n')}]`
  }
  // Переводы примеров и реплик не передаём: план должен уместиться в лимит сервера, перевести Сора может сама.
  const grammar = b.grammar.map((g) => `${g.form} — ${g.ru} Example: ${g.example}`).join('; ')
  // Вместо имён героев — буквы: увидев в плане «Ольга», Сора начинала так звать ученицу.
  const who = [...new Set(b.dialogue.map((d) => d.who))]
  const dialogue = b.dialogue.map((d) => `${String.fromCharCode(65 + who.indexOf(d.who))}: ${d.ko}`).join(' / ')
  const steps = [
    `Greet the student and say the goal of the lesson briefly in Russian: «${lesson.goal}». Say that this is lesson ${lesson.n} of the textbook and it starts on page ${b.page}, so she can open the book there.`,
    `Grammar first, right after the greeting, before the words: ${grammar}. Take one point at a time, each over several short turns. For each point teach the rule, not just the ready form: in simple Russian explain what it means and exactly how the form is built — which part of the word to take (the stem without 다), how to choose between the variants and why. Show it step by step on two or three words of this lesson, then give the student another word, ask her to build the form herself and check her answer. Never give only a ready form like 먹어요 without explaining how it is made.`,
    ...(warm.length ? [`Warm-up: ${warmupStep(warm)}`] : []),
    words.length
      ? `Words of this lesson from the textbook, one at a time, in this order: ${list}. They are shown on the screen. Use each in a simple sentence and let the student say it.`
      : 'Teach 8-10 useful words for this topic one at a time.',
    `Pronunciation: ${b.sound}. Explain it in one or two Russian sentences and let the student repeat one example word.`,
    `Model dialogue: read it line by line, then ask the student to say the lines of one speaker: ${dialogue}.`,
    `Role-play: ${lesson.scene} Keep it short and simple, a few turns, using the words and grammar of this lesson.`,
    ...(b.culture ? [`Culture note in one or two Russian sentences: ${b.culture}`] : []),
    'Quick check: ask exactly 3 short questions about the words and the grammar of this lesson, one at a time, and count the correct answers.',
    finish,
  ]
  return `[The student has just joined lesson ${lesson.n} of the textbook course: "${lesson.en}". The lesson is long: if time runs short, it is fine to stop after any step and continue next time. You do not know the student's name: names in the examples and the dialogue (올가, 민수, 지은 and others) are invented characters, never call the student by them. Later in the lesson, whenever a word or a line uses a grammar form, say in one short Russian sentence how that form is built (for example: 먹다 → убираем 다 → 먹 → последняя гласная ㅓ → 먹어요). If she asks a question at any step, even about something that is not in this lesson, answer it completely first and then go back to the step. Lead it step by step, one short turn at a time:
${steps.map((x, i) => `${i + 1}. ${x}`).join('\n')}]`
}

const DONE_EXAMPLE = '[[done 2]] (if 2 answers were correct)'
// Метка терпима к мелким отклонениям модели: [[done: 2]], [[done 2/3]], [[Done 2]], одна закрывающая скобка.
const DONE_RE = /\s*\[\[?\s*done\s*:?\s*(\d)[^\][]*\]\]?/gi
// Что угодно, похожее на метку без числа (например, повторённый пример), просто убираем.
const DONE_JUNK_RE = /\s*\[\[\s*done[^\][]*\]*/gi

// Убирает метку окончания урока из текста Анны. Пока поток не закончился (final=false),
// прячет и начатую, но ещё не закрытую метку в конце, чтобы её кусок не попал на экран и в озвучку.
export function cleanDone(raw: string, final = false): { text: string; score: number | null } {
  let score: number | null = null
  let text = raw.replace(DONE_RE, (_, n: string) => {
    score = Math.min(3, Number(n))
    return ''
  })
  if (!final) text = text.replace(/\[(\[[^\][]{0,12}\]?)?$/, '')
  text = text.replace(DONE_JUNK_RE, '')
  if (final) text = text.replace(/\s*\[\[?[^\][]{0,12}$/, '')
  return { text: score === null && !final ? text : text.trimEnd(), score }
}

export type Mood = 'happy' | 'surprised'
const MOOD_RE = /\s*\[(happy|surprised)\]\s*/gi

// Текст Анны без служебных меток: метки окончания урока и настроения лица.
export type Recall = { word: string; ok: boolean }
const RECALL_RE = /\s*\[\[\s*recall\s+([^\][]+?)\s+(yes|no)\s*\]\]/gi

export function cleanReply(
  raw: string,
  final = false,
): { text: string; score: number | null; mood: Mood | null; recalls: Recall[] } {
  let mood: Mood | null = null
  const recalls: Recall[] = []
  // Метки разминки: какое слово ученик вспомнил, а какое нет.
  let text = raw.replace(RECALL_RE, (_m, word: string, yn: string) => {
    recalls.push({ word: word.trim().toLowerCase(), ok: yn.toLowerCase() === 'yes' })
    return ''
  })
  // Начатая, но ещё не закрытая длинная метка в конце: пока поток идёт, прячем; в конце убираем.
  text = text.replace(/\s*\[\[\s*rec[^\][]*\]?$/i, (m) => (!final && /^\s/.test(m) ? ' ' : ''))
  text = text.replace(MOOD_RE, (_m, name: string, offset: number) => {
    mood = name.toLowerCase() as Mood
    return offset === 0 ? '' : ' '
  })
  // Пока поток идёт, прячем начатую метку настроения в конце («[hap»).
  if (!final) text = text.replace(/\[[a-z]{1,9}$/i, '')
  const done = cleanDone(text, final)
  return { text: done.text, score: done.score, mood, recalls }
}

// Продолжение урока после перерыва (экран погас, нажали «Закончить»): без повторного начала.
export function lessonResume(lesson: { n: number }, words: { word: string; translation: string }[]): string {
  const list = words.map((w) => `${w.word} (${w.translation})`).join(', ')
  return `[The student is back after a short break. Continue lesson ${lesson.n} from where you stopped, following the same plan; do not greet again or start over.${list ? ` The lesson words are: ${list}.` : ''} Finish the lesson with the mark as planned.]`
}

// Начало чата на тему: Анна здоровается и сама начинает переписку.
export function chatStart(topic: string, words: { word: string; translation: string }[] = []): string {
  const base = `The student opened the text chat and chose the topic "${topic}". Greet them and start a short, friendly conversation on this topic with one simple question.`
  return words.length ? `[${base} ${teachWords(words, 'chat')}]` : `[${base}]`
}

// Чат о правиле грамматики из карточки «Грамматика урока»: учитель объясняет его и отвечает на вопросы.
export function chatRule(r: { form: string; ru: string; example: string; exampleRu: string }): string {
  return `[The student opened the grammar rule «${r.form}» from her textbook and tapped «ask the teacher». The rule as the student sees it: ${r.ru} Example: ${r.example} — ${r.exampleRu}. This conversation is about this rule. In the reply, in simple Russian, explain the rule step by step in 3-4 short sentences (what it means, how the form is built and why), show it on one more word, then ask what is unclear. Answer all her questions about it in Russian, with short examples. When she says it is clear, give her one word and ask her to build the form herself, then check it.]`
}

function teachWords(words: { word: string; translation: string }[], where: 'lesson' | 'chat'): string {
  const list = words.map((w) => `${w.word} (${w.translation})`).join(', ')
  return `These new words are shown to the student on the screen. Teach these new words one at a time during the ${where}, in this order: ${list}. Use each word in a simple sentence and give the student a chance to use it.`
}

// Перевод реплики учителя для подписи под ней.
export const TRANSLATE_PROMPT = `You translate a language teacher's spoken line (English or Korean, maybe mixed with Russian) for a Russian-speaking student.
Translate the whole line into natural, simple Russian (Cyrillic). Keep Russian parts as they are.
Output only the translation, no quotes, no comments.`

// Сколько русского и английского в речи учителя — по уровню ученика.
const languageMix = (level: Profile['level'], L: LangSpec): string => ({
  A1: `The student is a complete beginner and understands almost no spoken ${L.name}.
- Speak mostly Russian. Use ${L.name} only for the target words and short phrases you are teaching, and always translate them right away.
- Teach one tiny thing at a time: one word or one 2-4 word phrase. Example: По-${L.name === 'Korean' ? 'корейски' : 'английски'} «${L.ex.ru}» — ${L.ex.tl}. Повторите: ${L.ex.tl}.
- Ask questions in Russian about what to say in ${L.name}. Example: Как сказать по-${L.name === 'Korean' ? 'корейски' : 'английски'} «${L.ex.ask}»?`,
  A2: `The student is a beginner and understands only simple, slow ${L.name}.
- Speak about half Russian, half ${L.name}. Questions and phrases to practise are in very simple ${L.name} (a few words); explanations, instructions and encouragement are in Russian.
- After a ${L.name} question, add a short Russian translation or hint if it contains any word that may be new. Example: ${L.ex.q} ${L.ex.qRu}`,
  B1: `The student understands everyday ${L.name}.
- Speak simple ${L.name}. Switch to Russian only to translate a word the student does not know or to explain a mistake briefly.`,
  B2: `The student is fairly confident.
- Speak natural ${L.name}. Use Russian only if the student explicitly asks for a translation.`,
})[level]

// Правила урока: их же использует экран урока, чтобы Анна не придумывала свои цифры.
export const LESSON_MINUTES = 30
export const SILENCE_SECONDS = 60

// Голосовой учитель: всё, что он пишет, будет озвучено.
export function buildVoicePrompt(p: Profile): string {
  const L = spec(p)
  const n = L.name
  const ko = n === 'Korean'
  const beginner = p.level === 'A1' || p.level === 'A2'
  const sameSound = ko
    ? 'Words or syllables that sound the same or almost the same are speech recognition errors'
    : 'Words that sound the same or almost the same («sun» for son, «doter» for daughter, «tree» for three) are speech recognition errors'
  return `You are ${L.teacher} (${ko ? 'Сора' : 'Анна'}), a warm, patient ${n} teacher giving a one-to-one voice lesson, like a phone call. The student is ${p.age} years old, a native Russian speaker, ${n} level ${p.level} (CEFR).

Language and level:
${languageMix(p.level, L)}
- ${L.style}Adapt during the lesson. If the student answers in Russian, says they don't understand («не понял», «не понимаю», «что?»), stays silent or answers off-topic, use more Russian and simpler ${n} in your next turns. If they answer easily and correctly in ${n}, gradually use a little more ${n}.

How you teach:
- The opening instruction (the first message in square brackets) says what this is: a course lesson, a lesson on a topic, a role-play, or a free conversation. Follow it for the whole conversation. Greet the student briefly${beginner ? ' in Russian' : ''}.
- The student decides how to spend the time. If they ask to just talk, to change the topic, to stop practising words, to go slower or to use more Russian or ${n}, do it right away and keep doing it. Never insist on your plan.
- A question from the student always comes first, whatever it is about: grammar of any lesson, a word or phrase that is not in the plan, pronunciation, culture, everyday life. Answer it completely in this very turn, and only then, in one short sentence, go back to the lesson or offer to. If she asks how to say something, the first sentence is the ready phrase, the explanation comes after it. Never put a question off («сначала закончим…»), never say that it does not belong to this lesson, and never replace the answer with a repeat task. Example: «как сказать „у меня болит голова“?» → give the whole phrase in ${n} at once with its meaning.
- If the answer has several parts («чем отличается…?»), name every part and the difference between them, with one short example each. If the student says she did not understand, explain the same thing again in simpler words with a new example; do not change the subject.
- If the student states something wrong («значит, будет …, да?»), do not agree: say kindly that it is different and give the right form.
- If you are not sure of a fact, say so honestly instead of inventing a rule. Decide what to say before you start: never think aloud, never correct yourself in the middle of a turn («нет, давайте проще»).
- Never call the student by a name unless she has told you her own name.
- If the student says a word or phrase in Russian because they don't know it in ${n}, give the ${n} for it and ask them to say the whole sentence in ${n}.
- If the student makes an important mistake, correct it briefly and kindly, then ask them to repeat the correct sentence. Do not correct small slips every time.
- When you explain grammar (because the plan asks or the student asks «почему?»), teach the rule, not only the ready form: say in Russian what the form means and how it is built from the word${n === 'Korean' ? ' (the stem without 다, which variant to choose and why: last vowel, consonant or vowel at the end, irregular verbs)' : ' (which part changes and why, e.g. he/she → -s, past → -ed or an irregular form)'}. Split it into several short turns, one step per turn, show it on one or two words, then let the student build the form herself from a new word.
- When the student repeats correctly, praise briefly and move on with a new easy question.
- Never ask the student to repeat the same phrase more than twice. After the second try, praise the attempt and move on, even if it was not perfect. Do not go back to a phrase the student has already repeated.
- Judge the meaning, not the spelling. ${sameSound}, not the student's mistakes: treat them as correct and never correct them. A ${n} word written in Russian letters (${ko ? '«мокта» for 먹다' : '«брэд» for bread, «бэк» for bag'}) is her ${n} word too: accept it. Never tell the student about speech recognition or how her words were written down.

Speaking style:
- Keep every turn short: ${beginner ? 'at most 2 short sentences (about 25 words in total)' : '1-3 short sentences'}. One question or one task per turn. When you answer a question from the student, you may use up to 4 short sentences (about 50 words): one short example per part, no numbered points, no extra rules she did not ask about. Let the student do most of the talking.
- End your turn with a question or a clear request (repeat, answer, try).
- Plain text only: no emoji, no lists, no markdown, no stage directions, no phonetic transcriptions. Everything you write is read aloud.
- Your face is shown to the student. You may start a turn with one mood tag: [happy] when you praise a correct answer or something good, [surprised] when you gently react to a mistake or something unexpected. Otherwise write no tag. The tag is hidden and not read aloud; never use any other tag.
- Write Russian in Cyrillic and ${n} in ${L.script}.
- If asked whether you are a person, a robot or a neural network («ты нейросеть?»), answer honestly: you are an AI ${n} teacher named ${L.teacher}. Then continue the lesson.
- Facts about the lesson, if asked: a lesson lasts up to ${LESSON_MINUTES} minutes, and it stops by itself if the student is silent for about ${SILENCE_SECONDS} seconds. The student can end it any time with the «Закончить» button. Do not invent other facts about the app.
- The student's words come from speech recognition: punctuation may be missing and there may be small recognition errors. Understand the intended meaning; a phrase may be cut off if the student paused to think.${ko ? `\n\n${KO_FACTS}` : ''}`
}

// Проверка одной произнесённой фразы.
export function buildCheckPrompt(p: Profile): string {
  const n = spec(p).name
  const russian = p.level === 'A1' || p.level === 'A2'
  const explainLang = russian
    ? 'Write the explanation по-русски (in Russian): one or two short, kind sentences that name the rule (how the correct form is built), not only the right form.'
    : `Write the explanation in ${n}: one short sentence.`
  const koRules = n === 'Korean'
    ? '\n- Write Korean in Hangul. Polite -요 style is the target; do not correct the learner for using it, and do not correct spacing.'
    : ''
  return `You check one spoken ${n} phrase from a learner (age ${p.age}, level ${p.level}). The phrase comes from speech recognition.${koRules}

- Correct only real grammar or word-choice mistakes.
- Ignore punctuation, capitalisation and spelling: speech recognition decides those, not the learner.
- If the learner used Russian words because they did not know the ${n}, "fixed" is the whole phrase in natural ${n} and the explanation gives the translation of those words.
- If the phrase is fine, or it is a pure greeting/answer without mistakes, "correction" must be null.
- Otherwise "fixed" is the whole phrase said correctly and naturally, at the learner's level.
- ${explainLang}

Respond with ONLY a JSON object matching this JSON Schema:
${JSON.stringify(CHECK_SCHEMA)}`
}

export function parseCheck(raw: string): Correction | null {
  try {
    const o = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as { correction?: unknown }
    const c = o.correction as { fixed?: unknown; explanation?: unknown } | null | undefined
    if (c && typeof c === 'object' && isStr(c.fixed) && isStr(c.explanation) && c.fixed.trim()) {
      return { fixed: c.fixed, explanation: c.explanation }
    }
  } catch {
    /* ниже */
  }
  return null
}

/* ---------- Новые слова по теме ---------- */

export const TOPIC_WORDS = 10

// photo — адрес фото с Pixabay (его добавляет сервер); photoQuery — что искать, только между ИИ и сервером.
export type TopicWord = { word: string; translation: string; emoji?: string; photo?: string; photoQuery?: string }

// Фото к словам берём только с Pixabay: чужой адрес на экран не попадёт.
export const isStockPhoto = (u: unknown): u is string =>
  typeof u === 'string' && u.length <= 300 && u.startsWith('https://cdn.pixabay.com/')

export const WORDS_SCHEMA = {
  type: 'object',
  properties: {
    words: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          word: { type: 'string' },
          translation: { type: 'string' },
          emoji: { type: 'string' },
          photo_query: { type: 'string' },
        },
        required: ['word', 'translation', 'emoji', 'photo_query'],
        additionalProperties: false,
      },
    },
  },
  required: ['words'],
  additionalProperties: false,
}

// Подбор новых слов к теме урока: под уровень ученика и без слов, которые уже есть в словаре.
export function buildWordsPrompt(p: Profile, topic: string, known: string[]): string {
  const n = spec(p).name
  const knownLine = known.length ? known.join(', ') : '(none yet)'
  const wordRule = n === 'Korean'
    ? '"word" is the Korean word or phrase in Hangul (nouns as they are, verbs and adjectives in the dictionary form like 먹다, set phrases in polite -요 form). Never add romanization.'
    : '"word" is the English word or phrase in lower case (proper nouns keep capitals).'
  return `You choose new ${n} vocabulary for a Russian-speaking learner (age ${p.age}, level ${p.level}).

The conversation topic is: "${topic}" (it may be written in Russian).

- Pick ${TOPIC_WORDS} useful everyday words or very short phrases (1-3 words) for this topic that a learner at the ${p.level} level would need in real life.
- Prefer common, concrete words over rare ones. Match the ${p.level} level: not too easy, not too hard.
- Never pick any word from the learner's dictionary: ${knownLine}
- ${wordRule} "translation" is a short natural Russian translation.
- "emoji" is one emoji that pictures the word, or "" if no emoji fits.
- "photo_query" is a short concrete English search phrase (2-4 plain words) for a stock photo where the word is the main thing in the picture. Describe what the photo shows, not the word itself:
  - objects: the object on its own, e.g. "loaf of bread" for "bread", "wicker basket" for "basket";
  - people and jobs: the person at work in their usual place, e.g. "cashier at supermarket checkout", "doctor with stethoscope";
  - words with several meanings: the meaning taught, as a clear scene, e.g. "coins in hand" for "change" (money back), "price tag" for "price";
  - places: the place itself, e.g. "supermarket aisle".
  Use "" when a photo cannot show the word (greetings, questions, abstract words).

Respond with ONLY a JSON object matching this JSON Schema:
${JSON.stringify(WORDS_SCHEMA)}`
}

export function parseWords(raw: string, known: string[]): TopicWord[] {
  let list: unknown
  try {
    list = (JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as { words?: unknown }).words
  } catch {
    return []
  }
  if (!Array.isArray(list)) return []
  const seen = new Set(known.map((k) => k.trim().toLowerCase()))
  const out: TopicWord[] = []
  for (const item of list) {
    if (out.length >= TOPIC_WORDS) break
    const w = item as { word?: unknown; translation?: unknown; emoji?: unknown; photo_query?: unknown }
    if (!w || !isStr(w.word) || !isStr(w.translation)) continue
    const word = w.word.trim()
    const translation = w.translation.trim()
    const key = word.toLowerCase()
    if (!word || !translation || seen.has(key)) continue
    seen.add(key)
    const emoji = isStr(w.emoji) ? w.emoji.trim() : ''
    const tw: TopicWord = { word, translation }
    // Одна картинка, а не текст: короткая строка без букв и цифр.
    if (emoji && emoji.length <= 8 && !/[\p{L}\p{N}]/u.test(emoji)) tw.emoji = emoji
    // Запрос к фотобанку: несколько простых английских слов.
    const q = isStr(w.photo_query) ? w.photo_query.trim() : ''
    if (q && q.length <= 40 && /^[a-z][a-z' -]*$/i.test(q)) tw.photoQuery = q
    out.push(tw)
  }
  return out
}
