import { beforeEach, describe, expect, test } from 'vitest'
import { buildCheckPrompt, buildSystemPrompt, buildVoicePrompt, buildWordsPrompt, lessonStart, sceneStart } from './prompt'
import { loadProfile, loadProfileOf, loadWords, saveProfile, saveWords } from './storage'
import { currentTarget, keyFor, setTarget } from './target'
import { saysWord } from './board'
import { splitByLanguage } from './teacher/lang'
import { scribeUrl, unsureWords } from './teacher/scribe'
import { pickVoice } from '../../api/_lib/eleven'
import { makeBackup, restoreBackup } from './backup'

beforeEach(() => localStorage.clear())

describe('choosing the language', () => {
  test('English is the default; Korean progress lives under its own keys', () => {
    expect(currentTarget()).toBe('en')
    saveWords([{ id: '1', word: 'tea', translation: 'чай', box: 1, due: 0 }])
    saveProfile({ age: 64, level: 'A2' })
    setTarget('ko')
    expect(currentTarget()).toBe('ko')
    expect(keyFor('words')).toBe('words:ko')
    expect(keyFor('textSize')).toBe('textSize')
    expect(loadWords()).toEqual([])
    expect(loadProfile()).toBeNull()
    expect(loadProfileOf('en')?.age).toBe(64)
    saveProfile({ age: 64, level: 'A1' })
    expect(loadProfile()).toEqual({ age: 64, level: 'A1', lang: 'ko' })
    setTarget('en')
    expect(loadWords()[0].word).toBe('tea')
    expect(loadProfile()).toEqual({ age: 64, level: 'A2' })
  })

  test('the backup keeps both languages', () => {
    saveProfile({ age: 64, level: 'A2' })
    setTarget('ko')
    saveProfile({ age: 64, level: 'A1' })
    saveWords([{ id: '1', word: '차', translation: 'чай', box: 1, due: 0 }])
    const copy = makeBackup()
    localStorage.clear()
    expect(restoreBackup(copy)).toEqual({ ok: true })
    expect(currentTarget()).toBe('ko')
    expect(loadWords()[0].word).toBe('차')
  })
})

describe('Korean lessons', () => {
  const ko = { age: 64, level: 'A1' as const, lang: 'ko' as const }
  test('prompts teach Korean with Sora in polite speech and Hangul', () => {
    const v = buildVoicePrompt(ko)
    expect(v).toContain('You are Sora (Сора), a warm, patient Korean teacher')
    expect(v).toContain('해요')
    expect(v).toContain('Hangul')
    expect(v).not.toMatch(/English/)
    expect(buildSystemPrompt(ko)).toContain('Korean conversation partner')
    expect(buildCheckPrompt(ko)).toContain('spoken Korean phrase')
    expect(buildWordsPrompt(ko, 'Еда', [])).toContain('in Hangul')
    expect(buildVoicePrompt({ age: 64, level: 'A1' })).toContain('You are Anna (Анна)')
  })

  test('openers follow the chosen language', () => {
    setTarget('ko')
    expect(lessonStart()).toContain('in Korean')
    expect(sceneStart({ role: 'a waiter', place: 'a café in Seoul', task: 'Закажите' })).toContain('start the scene in Korean')
  })

  test('Korean parts are spoken by the Korean voice, Russian by the Russian one', () => {
    expect(splitByLanguage('Скажите: 커피 주세요. Отлично!')).toEqual([
      { text: 'Скажите:', lang: 'ru' },
      { text: '커피 주세요.', lang: 'ko' },
      { text: 'Отлично!', lang: 'ru' },
    ])
    expect(pickVoice({ ELEVENLABS_VOICE_ID_KO: 'k', ELEVENLABS_VOICE_ID: 'm' }, 'ko')).toBe('k')
    expect(pickVoice({ ELEVENLABS_VOICE_ID: 'm' }, 'ko')).toBe('m')
  })

  test('speech recognition listens for Korean and flags unsure Korean words', () => {
    expect(scribeUrl('t', 'ko')).toContain('language_code=ko')
    expect(unsureWords([{ type: 'word', text: '커피', logprob: -3 }, { type: 'word', text: 'да', logprob: -3 }])).toEqual(['커피'])
  })

  test('a Korean word counts as said with particles and endings', () => {
    expect(saysWord('커피를 주세요', '커피')).toBe(true)
    expect(saysWord('밥을 먹어요', '먹다')).toBe(true)
    expect(saysWord('차를 마셔요', '커피')).toBe(false)
  })
})
