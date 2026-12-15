# Topic Words Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a lesson or chat starts on a topic, the AI picks 5 new words for it. They are shown, taught by Anna, saved to the dictionary under that topic, and the dictionary is split into topic sections.

**Architecture:** New server endpoint `/api/words` (same gate/quota pattern as `/api/check`) returns JSON words from Claude. The client stores a `topic` name on each `Word`. Voice and Chat fetch words at the start of a topic session and put them into the hidden first user message. Dictionary groups words by `topic`.

**Tech Stack:** Vite 8, React 19, TypeScript, Vitest + jsdom, Vercel functions, `@anthropic-ai/sdk` with `claude-haiku-5-5`.

**Spec:** `docs/superpowers/specs/2026-12-15-topic-words-design.md`

## Global Constraints
- Words per topic session: 5 (`TOPIC_WORDS = 5`).
- Request limits: `topic` ≤ 60 chars, `known` ≤ 300 items, each ≤ 60 chars. Anything over that → 400.
- Quota kind `'words'`, same `DAILY_LIMIT` as the others.
- No word section → displayed as «Общие» (`GENERAL_TOPIC = 'Общие'`).
- A failed words request never blocks or breaks a lesson or chat. It shows no error, the session just has no word set.
- The API key stays on the server. Russian UI copy has no exclamation marks.
- Ship to the `preview` branch first, and to `main` only after the user's yes.

## Review Focus
1. Words request fails or times out → the lesson still starts, with no strip and no error (Task 4 test).
2. The model returns words already in the dictionary or duplicates → they are filtered out, so ≤ 5 unique new words are saved (Task 2 and Task 1 tests).
3. Old saved words have no `topic` field → they show under «Общие», and review still works (Task 6 test).
4. A custom topic is deleted → its words stay in the dictionary under its name (Task 6 test: the section comes from the words, not from the topic list).
5. A chat reloaded after a topic start → the hidden first message is not shown, but the topic and words strip stay (Task 5 test).

---

### Task 1: Word topic in storage

**Files:** Modify `src/lib/types.ts`, `src/lib/storage.ts`. Test `src/lib/storage.test.ts`.

**Interfaces — Produces:**
- `Word.topic?: string`
- `addWordChecked(word, translation, due?, topic?: string)`
- `addTopicWords(words: {word; translation}[], topic: string): { added: Word[]; ok: boolean }`. It skips words already in the dictionary (case-insensitive) and saves with `due = now`.
- `export const GENERAL_TOPIC = 'Общие'`
- `topicOf(w: Word): string` returns `w.topic || GENERAL_TOPIC`

- [ ] Test `addTopicWords saves new words under the topic and skips known ones`. Seed «tea», add [tea, bread, milk] under «Магазин», expect `added` words to be bread and milk, both with `topic === 'Магазин'`.
- [ ] Test `topicOf falls back to Общие` for a word without a topic.
- [ ] Implement, run `npx vitest run src/lib/storage.test.ts`, then commit.

### Task 2: Server endpoint `/api/words`

**Files:** Modify `src/lib/prompt.ts`, `api/_lib/handler.ts`, `api/_lib/model.ts`, `vite.config.ts`. Create `api/words.ts`. Test `tests/api/voice.test.ts` (or a new `tests/api/words.test.ts`) and `src/lib/prompt.test.ts`.

**Interfaces — Produces:**
- `prompt.ts`:
  - `TOPIC_WORDS = 5`;
  - `WORDS_SCHEMA`, the JSON schema `{words: [{word, translation}]}`;
  - `buildWordsPrompt(profile, topic, known: string[]): string`;
  - `parseWords(raw: string, known: string[]): {word; translation}[]`. It parses JSON, keeps valid string pairs, drops known or duplicate words (case-insensitive) and caps the list at `TOPIC_WORDS`. Invalid input returns `[]`.
- `handler.ts`: `handleWords(req: {code; body}, deps: Deps): Promise<Result>`. It validates the body against the limits, takes the `'words'` quota and returns `{words}` on 200. A model throw returns 502.
- `model.ts`: `callWords(apiKey, system, msgs)`, the same as `callCheck` but with `WORDS_SCHEMA` and `max_tokens` 600.
- `api/words.ts` is copied from `api/check.ts` with `handleWords` and `callWords`. Add a `route('/api/words', …)` in `vite.config.ts`.
- Prompt content: the student's level and age, the topic (may be Russian), 5 useful everyday words or short phrases for that topic at the student's level, Russian translation, and never any of the `known` list.

- [ ] Prompt tests:
  - `parseWords drops known and duplicate words and caps at 5`;
  - `parseWords returns [] for broken JSON`;
  - `buildWordsPrompt includes level, topic and known words`.
- [ ] Handler tests:
  - bad code → 401;
  - `topic` over 60 chars → 400;
  - `known` with 301 items → 400;
  - ok → 200 with parsed words, known filtered;
  - model throws → 502;
  - quota exceeded → 429.
- [ ] Implement, run `npx vitest run`, then commit.

### Task 3: Client fetch and lesson start text

**Files:** Modify `src/lib/api.ts`, `src/lib/prompt.ts`. Test `src/lib/api.test.ts`, `src/lib/prompt.test.ts`.

**Interfaces — Produces:**
- `fetchTopicWords(code, profile, topic: string, known: string[]): Promise<{word; translation}[]>`. It posts to `/api/words` with the `x-access-code` header and sends at most the last 300 known words. On any failure (network, non-200, bad JSON) it resolves to `[]` and never throws.
- `lessonStart(topic?: string, words?: {word; translation}[])`. When words are given, it appends: `Teach these new words one at a time during the lesson, in this order: tea (чай), bread (хлеб). ...`
- `chatStart(topic: string, words)`: a hidden first message for the chat with the same instruction, asking Anna to greet and start a short conversation on the topic.

- [ ] Tests:
  - `fetchTopicWords returns [] on 500 and on network error`;
  - `fetchTopicWords returns words on 200`;
  - `lessonStart lists the words`;
  - `lessonStart without words is unchanged`.
- [ ] Implement, run the tests, then commit.

### Task 4: Voice lesson gets topic words

**Files:** Modify `src/screens/Voice.tsx`, `src/index.css`. Test `src/screens/Voice.test.tsx`.

**Interfaces — Consumes:** `fetchTopicWords`, `addTopicWords`, `lessonStart(topic, words)`. Add `VoiceDeps.topicWords?(code, profile, topic, known): Promise<{word; translation}[]>`. The real dependency is `fetchTopicWords`.

- In `start()`, when a topic is set and the lesson has no items yet, begin `deps.topicWords` in parallel with the mic and token setup. Await it before `answer(null)`, with an 8 s cap (on timeout, use `[]`).
- Save the result with `addTopicWords(result, topic.ru)` and keep it in state.
- Show a strip `.topic-words` under the topic line: «Новые слова:» plus chips with the English word and the Russian translation.
- `answer(null)` uses `lessonStart(topic.en, words)`. «Новый урок» clears the words.

- [ ] Tests:
  - `topic lesson shows the words, saves them under the topic and sends them in the hidden first message`;
  - `words request failing still starts the lesson`.
- [ ] Implement, run `npx vitest run src/screens/Voice.test.tsx`, then commit.

### Task 5: Chat topic start

**Files:** Modify `src/lib/types.ts` (`ChatMsg.hidden?: boolean`, `ChatMsg.topic?: string`, `ChatMsg.words?: {word; translation}[]`), `src/lib/api.ts` (`sendChat` already sends every message, including hidden ones), `src/screens/Chat.tsx`, `src/index.css`. Test `src/screens/Chat.test.tsx`.

- While the chat is empty, show «Выберите тему» with buttons for `TOPICS` plus `loadTopics()`. The starter phrases stay below.
- Picking a topic:
  - fetch words;
  - `addTopicWords(words, topic.ru)`;
  - push a hidden user message `{hidden: true, topic: topic.ru, words, text: chatStart(topic.en, words)}`;
  - request the reply.
- Rendering:
  - hidden messages are not shown as bubbles;
  - if the first message has a `topic`, show a header line «Тема: …» and the words strip;
  - `learn()` saves with the chat topic, or none in a free chat;
  - `newChat` clears everything.

- [ ] Tests:
  - `picking a topic saves the words, hides the opening message and shows the strip`;
  - `a reloaded chat keeps the topic strip`;
  - `a word saved from a reply in a topic chat gets the topic`.
- [ ] Implement, run the tests, then commit.

### Task 6: Dictionary sections

**Files:** Modify `src/screens/Dictionary.tsx`, `src/index.css`. Test `src/screens/Dictionary.test.tsx`.

- State `section: string | null`, where `null` means «Все».
- Sections come from the words: distinct `topicOf(w)`, ordered by the newest word in each section, with «Общие» last.
- A chip row `.dict-sections`, horizontally scrollable, each chip shows its name and count. The selected chip uses `aria-pressed`.
- The list, the search, `due` and the review queue all filter by the section.
- Manual add uses `addWordChecked(en, ru, undefined, section && section !== GENERAL_TOPIC ? section : undefined)`.

- [ ] Tests:
  - `sections list topics with counts, old words land in Общие`;
  - `choosing a section filters the list and the review count`;
  - `a word added inside a section gets that topic`.
- [ ] Implement, run `npm test`, then commit.

### Task 7: Verify and ship to preview

- [ ] Run `npm test`, `npm run lint` and `npm run build`. All must be green, and lint may have no new warnings.
- [ ] Check in the browser preview at the mobile size: the dictionary sections, the chat topic picker and the voice topic line. Without keys, words will not arrive locally, so expect the "no words" path.
- [ ] All work happens on the local branch `topic-words`. Push it to `preview` with `git push --force-with-lease origin topic-words:preview`. The `preview` branch is ours and only holds an empty commit. Wait for Vercel and give the user the test link. Merge into `main` only after the user's yes.
