import { describe, it, expect, test } from 'vitest'
import { buildCheckPrompt, buildSystemPrompt, buildWordsPrompt, chatStart, cleanDone, cleanReply, lessonPlan, lessonStart, LESSON_START, sceneStart, parseWords, TOPIC_WORDS, WORDS_SCHEMA, parseReply, REPLY_SCHEMA, UNREADABLE_REPLY } from './prompt'

describe('buildSystemPrompt', () => {
  it('A1 asks for Russian explanations and includes age', () => {
    const p = buildSystemPrompt({ age: 62, level: 'A1' })
    expect(p).toContain('по-русски')
    expect(p).toContain('62')
    expect(p).toContain('A1')
    expect(p).toContain('JSON')
  })
  it('A2 uses Russian', () => {
    expect(buildSystemPrompt({ age: 40, level: 'A2' })).toContain('по-русски')
  })
  it('B1 asks for English explanations', () => {
    const p = buildSystemPrompt({ age: 30, level: 'B1' })
    expect(p).toContain('explanation in English')
    expect(p).not.toContain('по-русски')
  })
  it('describes output fields', () => {
    const p = buildSystemPrompt({ age: 30, level: 'B2' })
    for (const k of ['reply', 'correction', 'newWords', 'null']) expect(p).toContain(k)
  })
})

describe('parseReply', () => {
  const json = '{"reply":"Hi!","correction":{"fixed":"I am fine","explanation":"x"},"newWords":[{"word":"fine","translation":"хорошо"}]}'
  it('parses plain JSON', () => {
    expect(parseReply(json)).toEqual({
      reply: 'Hi!',
      correction: { fixed: 'I am fine', explanation: 'x' },
      newWords: [{ word: 'fine', translation: 'хорошо' }],
    })
  })
  it('parses fenced JSON', () => {
    expect(parseReply('```json\n' + json + '\n```').reply).toBe('Hi!')
  })
  it('extracts JSON surrounded by text', () => {
    expect(parseReply('Sure! ' + json + ' Hope it helps').reply).toBe('Hi!')
  })
  it('defaults missing fields', () => {
    expect(parseReply('{"reply":"Hello"}')).toEqual({ reply: 'Hello', correction: null, newWords: [] })
  })
  it('handles non-array newWords and bad correction', () => {
    expect(parseReply('{"reply":"a","correction":"oops","newWords":"x"}')).toEqual({
      reply: 'a', correction: null, newWords: [],
    })
  })
  it('returns raw text on garbage', () => {
    expect(parseReply('just words')).toEqual({ reply: 'just words', correction: null, newWords: [] })
  })
  it('never shows raw JSON on broken JSON without a reply', () => {
    expect(parseReply('{oops').reply).toBe(UNREADABLE_REPLY)
    expect(parseReply('{"correction": {"fixed": "x"').reply).toBe(UNREADABLE_REPLY)
  })
  it('extracts "reply" by regex from truncated JSON', () => {
    const r = parseReply('{"reply": "Hello \\"Anna\\"!\\nHow are you?", "correction": {"fixed": "I a')
    expect(r).toEqual({ reply: 'Hello "Anna"!\nHow are you?', correction: null, newWords: [] })
  })
  it('caps newWords at 3', () => {
    const w = (n: number) => ({ word: 'w' + n, translation: 't' })
    const r = parseReply(JSON.stringify({ reply: 'a', correction: null, newWords: [1, 2, 3, 4, 5].map(w) }))
    expect(r.newWords).toHaveLength(3)
  })
})

describe('REPLY_SCHEMA', () => {
  it('is strict and embedded in the system prompt', () => {
    expect(REPLY_SCHEMA.additionalProperties).toBe(false)
    expect(REPLY_SCHEMA.required).toEqual(['reply', 'correction', 'newWords'])
    expect(buildSystemPrompt({ age: 30, level: 'B1' })).toContain(JSON.stringify(REPLY_SCHEMA))
  })
})

import { buildVoicePrompt } from './prompt'

describe('buildVoicePrompt', () => {
  it('beginners get a mostly-Russian teacher with very short turns', () => {
    const a1 = buildVoicePrompt({ age: 60, level: 'A1' })
    expect(a1).toContain('Speak mostly Russian')
    expect(a1).toContain('at most 2 short sentences')
    expect(a1).toContain('Greet the student briefly in Russian')
    expect(buildVoicePrompt({ age: 60, level: 'A2' })).toContain('about half Russian, half English')
    expect(buildVoicePrompt({ age: 60, level: 'A2' })).toContain('You are Anna')
  })
  it('advanced students get English, and every level adapts to confusion', () => {
    const b2 = buildVoicePrompt({ age: 40, level: 'B2' })
    expect(b2).toContain('Speak natural English')
    expect(b2).not.toContain('Speak mostly Russian')
    expect(b2).not.toContain('Greet the student briefly in Russian')
    for (const level of ['A1', 'A2', 'B1', 'B2'] as const) {
      expect(buildVoicePrompt({ age: 60, level })).toContain('use more Russian and simpler English')
    }
  })
})

describe('free conversation', () => {
  it('the opener of a lesson without a topic is a real conversation, not a lesson', () => {
    expect(LESSON_START).toContain('free conversation')
    expect(LESSON_START).toContain('Do not teach new words')
    expect(LESSON_START).toContain('how do you say')
    expect(lessonStart()).toBe(LESSON_START)
  })
  it('Anna does what the student asks about the conversation itself', () => {
    for (const level of ['A1', 'A2', 'B1', 'B2'] as const) {
      const p = buildVoicePrompt({ age: 64, level })
      expect(p).toContain('just talk')
      expect(p).toContain('opening instruction')
    }
  })
})

describe('buildVoicePrompt honesty and patience', () => {
  it('admits being an AI, knows the real lesson limits and stops drilling one phrase', () => {
    for (const level of ['A1', 'A2', 'B1', 'B2'] as const) {
      const p = buildVoicePrompt({ age: 65, level })
      expect(p).toContain('you are an AI English teacher named Anna')
      expect(p).toContain('up to 30 minutes')
      expect(p).toContain('about 60 seconds')
      expect(p).toContain('Never ask the student to repeat the same phrase more than twice')
      expect(p).toContain('speech recognition errors, not the student')
    }
  })
})

describe('lessonStart', () => {
  it('names the chosen topic, or starts a free lesson', async () => {
    const { lessonStart, LESSON_START } = await import('./prompt')
    expect(lessonStart()).toBe(LESSON_START)
    expect(lessonStart('Food and cafes')).toContain('chose the topic "Food and cafes"')
  })
})

describe('topic words prompt', () => {
  it('buildWordsPrompt includes level, topic and known words', () => {
    const s = buildWordsPrompt({ age: 64, level: 'A2' }, 'Дача и огород', ['spade', 'garden'])
    expect(s).toContain('A2')
    expect(s).toContain('Дача и огород')
    expect(s).toContain('spade, garden')
    expect(s).toContain(String(TOPIC_WORDS))
    expect(s).toContain(JSON.stringify(WORDS_SCHEMA))
  })

  it('a lesson brings 10 new words', () => {
    expect(TOPIC_WORDS).toBe(10)
  })

  it('parseWords drops known and duplicate words and caps at 10', () => {
    const raw = JSON.stringify({
      words: [
        { word: 'Spade', translation: 'лопата' },
        { word: 'seeds', translation: 'семена' },
        { word: 'seeds ', translation: 'семена' },
        { word: 'water', translation: 'поливать' },
        { word: 'weed', translation: 'сорняк' },
        { word: 'harvest', translation: 'урожай' },
        { word: 'greenhouse', translation: 'теплица' },
        { word: 'tomato', translation: 'помидор' },
        { word: 'rake', translation: 'грабли' },
        { word: 'shed', translation: 'сарай' },
        { word: 'fence', translation: 'забор' },
        { word: 'bucket', translation: 'ведро' },
        { word: 'hose', translation: 'шланг' },
        { word: 'soil', translation: 'земля' },
        { word: '', translation: 'пусто' },
        { word: 'bad' },
      ],
    })
    expect(parseWords(raw, ['spade'])).toEqual([
      { word: 'seeds', translation: 'семена' },
      { word: 'water', translation: 'поливать' },
      { word: 'weed', translation: 'сорняк' },
      { word: 'harvest', translation: 'урожай' },
      { word: 'greenhouse', translation: 'теплица' },
      { word: 'tomato', translation: 'помидор' },
      { word: 'rake', translation: 'грабли' },
      { word: 'shed', translation: 'сарай' },
      { word: 'fence', translation: 'забор' },
      { word: 'bucket', translation: 'ведро' },
    ])
  })

  it('parseWords keeps a picture emoji and drops text posing as one', () => {
    const raw = JSON.stringify({
      words: [
        { word: 'bread', translation: 'хлеб', emoji: '🍞' },
        { word: 'receipt', translation: 'чек', emoji: 'receipt' },
        { word: 'bus', translation: 'автобус', emoji: '' },
        { word: 'tea', translation: 'чай' },
      ],
    })
    expect(parseWords(raw, [])).toEqual([
      { word: 'bread', translation: 'хлеб', emoji: '🍞' },
      { word: 'receipt', translation: 'чек' },
      { word: 'bus', translation: 'автобус' },
      { word: 'tea', translation: 'чай' },
    ])
  })

  it('words prompt asks for an emoji', () => {
    expect(buildWordsPrompt({ age: 60, level: 'A2' }, 'Shopping', [])).toContain('"emoji" is one emoji')
    expect(WORDS_SCHEMA.properties.words.items.required).toContain('emoji')
  })

  it('parseWords returns [] for broken JSON', () => {
    expect(parseWords('not json', [])).toEqual([])
    expect(parseWords('{"words": 5}', [])).toEqual([])
  })
})

describe('lesson and chat openers with words', () => {
  const words = [
    { word: 'bread', translation: 'хлеб' },
    { word: 'milk', translation: 'молоко' },
  ]
  it('lessonStart lists the words', () => {
    const s = lessonStart('Shopping', words)
    expect(s).toContain('"Shopping"')
    expect(s).toContain('bread (хлеб), milk (молоко)')
    expect(s).toContain('one at a time')
  })
  it('lessonStart without words is unchanged', () => {
    expect(lessonStart()).toBe(LESSON_START)
    expect(lessonStart('Shopping', [])).toBe(lessonStart('Shopping'))
    expect(lessonStart('Shopping')).not.toContain('new words')
  })
  it('chatStart names the topic and the words', () => {
    const s = chatStart('Shopping', words)
    expect(s).toContain('"Shopping"')
    expect(s).toContain('bread (хлеб), milk (молоко)')
    expect(s).toContain('chat')
  })
})

describe('lesson plan', () => {
  const lesson = { n: 6, en: 'At a cafe', goal: 'Научимся заказывать', pattern: "I'd like a coffee, please.", scene: 'You are a waiter.' }
  it('lists the goal, words, key phrase, role-play, check and the done mark', () => {
    const t = lessonPlan(lesson, [{ word: 'menu', translation: 'меню' }])
    expect(t).toContain('lesson 6')
    expect(t).toContain('«Научимся заказывать»')
    expect(t).toContain('menu (меню)')
    expect(t).toContain("I'd like a coffee, please.")
    expect(t).toContain('You are a waiter.')
    expect(t).toContain('exactly 3 short questions')
    expect(t).toContain('[[done 2]]')
  })
  it('review lessons review old words', () => {
    expect(lessonPlan({ ...lesson, review: true }, [{ word: 'son', translation: 'сын' }])).toContain('Review these words the student learned earlier, one at a time: son (сын)')
  })
})

describe('cleanDone', () => {
  it('strips the mark and reads the score', () => {
    expect(cleanDone('Well done! See you. [[done 2]]')).toEqual({ text: 'Well done! See you.', score: 2 })
    expect(cleanDone('Bye [[ DONE 3 ]]', true)).toEqual({ text: 'Bye', score: 3 })
    expect(cleanDone('No mark here.')).toEqual({ text: 'No mark here.', score: null })
  })
  it('hides an unfinished mark while streaming, drops it at the end', () => {
    expect(cleanDone('Great job. [[do').text).toBe('Great job. ')
    expect(cleanDone('Great job. [').text).toBe('Great job. ')
    expect(cleanDone('Great job. [[do', true).text).toBe('Great job.')
    expect(cleanDone('a [b] c').text).toBe('a [b] c')
  })
})

describe('cleanDone tolerance (review fixes)', () => {
  it('hides a mark missing only its last bracket while streaming', () => {
    expect(cleanDone('Great job. [[done 2]')).toEqual({ text: 'Great job.', score: 2 })
    expect(cleanDone('Great job. [[done').text).toBe('Great job. ')
  })
  it('reads slightly-off marks and clamps the score', () => {
    expect(cleanDone('Bye. [[done: 2]]', true)).toEqual({ text: 'Bye.', score: 2 })
    expect(cleanDone('Bye. [[done 2/3]]', true)).toEqual({ text: 'Bye.', score: 2 })
    expect(cleanDone('Bye. [[Done 4]]', true)).toEqual({ text: 'Bye.', score: 3 })
    expect(cleanDone('Bye. [[done 1]', true)).toEqual({ text: 'Bye.', score: 1 })
  })
  it('drops an echoed example mark without a number', () => {
    expect(cleanDone('Bye. [[done N]]', true).text).toBe('Bye.')
  })
})

describe('mood tags', () => {
  it('voice prompt explains the mood tags', () => {
    const t = buildVoicePrompt({ age: 60, level: 'A2' })
    expect(t).toContain('[happy]')
    expect(t).toContain('[surprised]')
  })
  it('cleanReply strips mood tags, reads the last mood and keeps the done mark logic', () => {
    expect(cleanReply('[happy] Great job! [[done 3]]', true)).toEqual({ text: 'Great job!', score: 3, mood: 'happy', recalls: [] })
    expect(cleanReply('[Surprised] Oh, not quite.')).toEqual({ text: 'Oh, not quite.', score: null, mood: 'surprised', recalls: [] })
    expect(cleanReply('Hello there.')).toEqual({ text: 'Hello there.', score: null, mood: null, recalls: [] })
  })
  it('hides an unfinished tag while streaming', () => {
    expect(cleanReply('[hap').text).toBe('')
    expect(cleanReply('Well. [surp').text).toBe('Well. ')
    expect(cleanReply('Look [x] here').text).toBe('Look [x] here')
  })
})

describe('warm-up with words due for review', () => {
  const warm = [
    { word: 'cashier', translation: 'кассир' },
    { word: 'shopping cart', translation: 'тележка' },
  ]
  const lesson = { n: 6, en: 'At a cafe', goal: 'Научимся заказывать', pattern: "I'd like a coffee.", scene: 'You are a waiter.' }
  it('lessonPlan adds a warm-up step that asks the old words and asks for recall marks', () => {
    const t = lessonPlan(lesson, [{ word: 'menu', translation: 'меню' }], warm)
    expect(t).toContain('кассир')
    expect(t).toContain('тележка')
    expect(t).toContain('[[recall cashier yes]]')
    expect(t.indexOf('кассир')).toBeLessThan(t.indexOf('menu (меню)'))
    // Анна сначала прямо говорит, что это повторение слов с прошлых уроков.
    expect(t).toContain('First tell the student in Russian')
    expect(t).toContain('[[done 2]]')
  })
  it('lessonPlan without warm-up words has no warm-up step', () => {
    expect(lessonPlan(lesson, [])).not.toContain('recall')
  })
  it('lessonStart adds the warm-up for topic lessons', () => {
    const s = lessonStart('Shopping', [{ word: 'bread', translation: 'хлеб' }], warm)
    expect(s).toContain('кассир')
    expect(s).toContain('[[recall')
    expect(lessonStart('Shopping', [], [])).toBe(lessonStart('Shopping'))
  })
  it('cleanReply reads recall marks and hides them', () => {
    const r = cleanReply('Right! [[recall cashier yes]] Next: тележка? ', false)
    expect(r.text).toBe('Right! Next: тележка? ')
    expect(r.recalls).toEqual([{ word: 'cashier', ok: true }])
    const r2 = cleanReply('Not quite, it is shopping cart. [[ Recall shopping cart NO ]]', true)
    expect(r2.text).toBe('Not quite, it is shopping cart.')
    expect(r2.recalls).toEqual([{ word: 'shopping cart', ok: false }])
  })
  it('hides an unfinished recall mark while streaming, however long', () => {
    expect(cleanReply('Good. [[recall shopping ca').text).toBe('Good. ')
    expect(cleanReply('Good. [[recall shopping cart ye', true).text).toBe('Good.')
  })
})

describe('photo search queries', () => {
  it('the model is asked for a photo search query', () => {
    expect(JSON.stringify(WORDS_SCHEMA)).toContain('photo_query')
    const p = buildWordsPrompt({ age: 64, level: 'A2' }, 'Магазин', [])
    expect(p).toContain('photo_query')
    // Для людей и профессий — человек за делом в своём месте; для многозначных слов — однозначная сцена.
    expect(p).toContain('cashier at supermarket checkout')
    expect(p).toContain('coins in hand')
  })
  it('parseWords keeps a plain English query and drops junk', () => {
    const raw = JSON.stringify({
      words: [
        { word: 'bread', translation: 'хлеб', emoji: '', photo_query: ' loaf of bread ' },
        { word: 'milk', translation: 'молоко', emoji: '', photo_query: '<script>' },
        { word: 'cash', translation: 'наличные', emoji: '', photo_query: 'x'.repeat(41) },
        { word: 'hello', translation: 'привет', emoji: '', photo_query: '' },
      ],
    })
    expect(parseWords(raw, [])).toEqual([
      { word: 'bread', translation: 'хлеб', photoQuery: 'loaf of bread' },
      { word: 'milk', translation: 'молоко' },
      { word: 'cash', translation: 'наличные' },
      { word: 'hello', translation: 'привет' },
    ])
  })
})

describe('role-play scenes', () => {
  const scene = { role: 'a friendly waiter', place: 'a small café', task: 'Закажите кофе и попросите счёт.' }
  it('Anna sets the scene in Russian, plays the role and steps out when the task is done', () => {
    const t = sceneStart(scene)
    expect(t).toContain('You play a friendly waiter in a small café')
    expect(t).toContain('Закажите кофе и попросите счёт.')
    expect(t).toContain('Stay in character: you ARE a friendly waiter')
    expect(t).toContain('Never describe the role')
    expect(t).toContain('the usual teaching rules do not apply')
    expect(t).toContain('step out of the role in the same turn')
  })
  it('continuing a scene picks it up in character', () => {
    expect(sceneStart(scene, true)).toContain('Continue the scene where you left off')
  })
})

describe('textbook lessons', () => {
  const book = {
    part: 'lesson' as const,
    page: 171,
    words: [{ word: '불고기', translation: 'пулькоги' }],
    grammar: [{ form: '-고 싶다', ru: 'хочу что-то сделать.', example: '비빔밥을 먹고 싶어요.', exampleRu: 'Хочу съесть пибимпап.' }],
    sound: 'Связывание звуков (연음)',
    culture: 'На Новый год корейцы едят суп ттоккук.',
    dialogue: [{ who: 'Ольга', ko: '뭐 먹고 싶어요?', ru: 'Что хотите поесть?' }],
  }
  const lesson = { n: 8, en: 'Food: ordering in a restaurant', goal: 'Научимся заказывать еду', pattern: '불고기 주세요.', scene: 'You are a waiter.', book }

  test('Sora follows the chapter: page, book words, grammar, sound, own dialogue, culture, check', () => {
    const t = lessonPlan(lesson, book.words)
    expect(t).toContain('lesson 8 of the textbook')
    expect(t).toContain('page 171')
    expect(t).toContain('불고기 (пулькоги)')
    expect(t).toContain('-고 싶다 — хочу что-то сделать. Example: 비빔밥을 먹고 싶어요.')
    expect(t).toContain('Pronunciation: Связывание звуков (연음)')
    expect(t).toContain('A: 뭐 먹고 싶어요?')
    expect(t).not.toContain('Ольга') // иначе Сора зовёт так ученицу
    expect(t).toContain('ттоккук')
    expect(t).toContain('You do not know the student')
    expect(t).toContain('[[done')
  })

  test('the alphabet lesson teaches letters and asks how they sound', () => {
    const abc = { ...lesson, n: 1, en: 'Hangul: vowels', book: { ...book, part: 'abc' as const, page: 19, grammar: [], dialogue: [] } }
    const t = lessonPlan(abc, [{ word: 'ㅏ', translation: 'а' }])
    expect(t).toContain('Hangul alphabet lesson')
    expect(t).toContain('ㅏ (а)')
    expect(t).not.toContain('Grammar')
  })
})

describe('grammar is taught as a rule', () => {
  const ko = { age: 64, level: 'A1' as const, lang: 'ko' as const }
  test('voice lessons, chat and phrase checks ask for the rule, not only the ready form', () => {
    expect(buildVoicePrompt(ko)).toContain('teach the rule, not only the ready form')
    expect(buildVoicePrompt(ko)).toContain('the stem without 다')
    expect(buildVoicePrompt({ age: 64, level: 'A2' })).toContain('past → -ed')
    expect(buildSystemPrompt(ko)).toContain('If the user asks why a form is like that')
    expect(buildSystemPrompt(ko)).toContain('name the rule')
    expect(buildCheckPrompt(ko)).toContain('name the rule')
  })
})
