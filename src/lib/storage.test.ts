import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addTopic, addTopicWords, topicOf, GENERAL_TOPIC, loadTopics, removeTopic, addWord, addWordChecked, saveChat, saveWords, MAX_CHAT_MESSAGES, loadProfile, loadWords, saveProfile, loadChat, isSeeded, markSeeded } from './storage'

beforeEach(() => localStorage.clear())

describe('storage', () => {
  it('loadProfile returns null on invalid JSON', () => {
    localStorage.setItem('profile', '{bad')
    expect(loadProfile()).toBeNull()
  })
  it('round-trips profile', () => {
    saveProfile({ age: 60, level: 'A2' })
    expect(loadProfile()).toEqual({ age: 60, level: 'A2' })
  })
  it('defaults for words and chat', () => {
    expect(loadWords()).toEqual([])
    expect(loadChat()).toEqual([])
  })
  it('addWord dedupes case-insensitively', () => {
    addWord('Apple', 'яблоко')
    addWord('Apple', 'яблоко')
    const ws = addWord('apple', 'яблоко')
    expect(ws).toHaveLength(1)
    expect(ws[0].box).toBe(1)
    expect(loadWords()).toHaveLength(1)
  })
  it('seeded flag defaults false and persists', () => {
    expect(isSeeded()).toBe(false)
    markSeeded()
    expect(isSeeded()).toBe(true)
  })
  it('saveChat keeps only the last 200 messages', () => {
    const ms = Array.from({ length: 250 }, (_, i) => ({ role: 'user' as const, text: `m${i}` }))
    expect(saveChat(ms)).toBe(true)
    const stored = loadChat()
    expect(stored).toHaveLength(MAX_CHAT_MESSAGES)
    expect(stored[0].text).toBe('m50')
    expect(stored.at(-1)!.text).toBe('m249')
  })
  it('addWord accepts an explicit due', () => {
    const ws = addWord('pear', 'груша', 12345)
    expect(ws[0].due).toBe(12345)
  })
})

describe('storage when setItem throws (quota)', () => {
  afterEach(() => vi.restoreAllMocks())
  it('save functions return false and never throw', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    expect(saveChat([{ role: 'user', text: 'x' }])).toBe(false)
    expect(saveWords([])).toBe(false)
    expect(saveProfile({ age: 60, level: 'A2' })).toBe(false)
    expect(markSeeded()).toBe(false)
    expect(addWordChecked('cat', 'кошка').ok).toBe(false)
    expect(() => addWord('dog', 'собака')).not.toThrow()
  })
})

describe('custom topics', () => {
  it('adds, trims, persists and removes a topic', () => {
    const r = addTopic('  Рыбалка   на  даче ')
    expect(r.error).toBeNull()
    expect(r.topics).toHaveLength(1)
    expect(r.topics[0].ru).toBe('Рыбалка на даче')
    expect(loadTopics()).toEqual(r.topics)
    expect(removeTopic(r.topics[0].id)).toEqual([])
    expect(loadTopics()).toEqual([])
  })
  it('rejects empty names, duplicates of built-in or own topics, and too many', () => {
    expect(addTopic('   ').error).toBe('Напишите, о чём хотите поговорить')
    expect(addTopic('магазин').error).toBe('Такая тема уже есть')
    addTopic('Сад')
    expect(addTopic('САД').error).toBe('Такая тема уже есть')
    for (let i = 0; i < 11; i++) addTopic(`Тема ${i}`)
    expect(loadTopics()).toHaveLength(12)
    expect(addTopic('Ещё одна').error).toBe('Можно добавить до 12 своих тем')
  })
  it('cuts long names and ignores broken stored data', () => {
    expect(addTopic('а'.repeat(80)).topics[0].ru).toHaveLength(40)
    localStorage.setItem('topics', '{bad')
    expect(loadTopics()).toEqual([])
    localStorage.setItem('topics', JSON.stringify([null, { id: 'x', ru: '' }, { id: 'y', ru: 'Кино', en: 'Кино', icon: 'chat', tone: 'gray' }]))
    expect(loadTopics().map((t) => t.ru)).toEqual(['Кино'])
  })
})

describe('topic words', () => {
  beforeEach(() => localStorage.clear())

  it('addTopicWords keeps the emoji and a stock photo for the word of the day, never a foreign picture', () => {
    addTopicWords(
      [
        { word: 'bread', translation: 'хлеб', emoji: '🍞', photo: 'https://cdn.pixabay.com/photo/bread_150.jpg' },
        { word: 'milk', translation: 'молоко', emoji: '🥛', photo: 'https://evil.example/x.jpg' },
      ],
      'Магазин',
    )
    const [bread, milk] = loadWords()
    expect(bread).toMatchObject({ emoji: '🍞', photo: 'https://cdn.pixabay.com/photo/bread_150.jpg' })
    expect(milk.emoji).toBe('🥛')
    expect(milk.photo).toBeUndefined()
  })

  it('addTopicWords saves new words under the topic and skips known ones', () => {
    addWord('tea', 'чай')
    const r = addTopicWords(
      [
        { word: 'Tea', translation: 'чай' },
        { word: 'bread', translation: 'хлеб' },
        { word: 'milk', translation: 'молоко' },
        { word: 'bread', translation: 'хлеб' },
      ],
      'Магазин',
    )
    expect(r.ok).toBe(true)
    expect(r.added.map((w) => w.word)).toEqual(['bread', 'milk'])
    expect(r.added.every((w) => w.topic === 'Магазин')).toBe(true)
    expect(loadWords()).toHaveLength(3)
    expect(loadWords().find((w) => w.word === 'tea')?.topic).toBeUndefined()
  })

  it('topicOf falls back to Общие', () => {
    const [w] = addWord('sun', 'солнце')
    expect(topicOf(w)).toBe(GENERAL_TOPIC)
    expect(GENERAL_TOPIC).toBe('Общие')
    expect(topicOf({ ...w, topic: 'Погода' })).toBe('Погода')
  })

  it('addWordChecked keeps the given topic', () => {
    const r = addWordChecked('cloud', 'облако', undefined, 'Погода')
    expect(r.words.find((w) => w.word === 'cloud')?.topic).toBe('Погода')
  })
})

describe('chat with a topic opener', () => {
  beforeEach(() => localStorage.clear())
  it('keeps the hidden topic opener when old messages are trimmed', () => {
    const opener = { role: 'user' as const, text: '[o]', hidden: true, topic: 'Магазин' }
    const rest = Array.from({ length: MAX_CHAT_MESSAGES + 5 }, (_, i) => ({ role: (i % 2 ? 'user' : 'assistant') as 'user' | 'assistant', text: `m${i}` }))
    expect(saveChat([opener, ...rest])).toBe(true)
    const c = loadChat()
    expect(c).toHaveLength(MAX_CHAT_MESSAGES)
    expect(c[0]).toEqual(opener)
    expect(c[c.length - 1].text).toBe(`m${MAX_CHAT_MESSAGES + 4}`)
  })
})
