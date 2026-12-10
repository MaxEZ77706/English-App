# English Practice PWA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Installable PWA for chatting in English with an AI that corrects mistakes, plus a vocabulary trainer.

**Architecture:** Vite + React + TypeScript SPA, all user data in `localStorage`. One Vercel serverless function `api/chat.ts` holds the Anthropic key, checks an access code, rate-limits and proxies to Claude. Pure logic (prompt, parsing, SRS) lives in `src/lib` and is unit-tested with Vitest.

**Tech Stack:** Vite, React 18, TypeScript, vite-plugin-pwa, Vitest, @anthropic-ai/sdk, Vercel functions.

**Spec:** `docs/superpowers/specs/2026-12-10-english-practice-pwa-design.md`

## Global Constraints
- Model: `claude-haiku-5-5`. Key only in env `ANTHROPIC_API_KEY`, never in client bundle.
- Access code in env `ACCESS_CODE`, sent by client as header `x-access-code`. Daily limit env `DAILY_LIMIT`, default 100.
- Levels: `A1 | A2 | B1 | B2`. Explanations in Russian for A1–A2, English for B1+.
- UI language: Russian. Base font size ≥ 18px, buttons ≥ 48px tall.
- Leitner intervals (days) per box 1–5: `[0, 1, 3, 7, 14]`.

## Review Focus
- Model returns non-JSON or JSON wrapped in ```` ``` ```` → parse fallback shows text as reply, no crash (test in Task 2).
- Wrong/missing access code → 401, client shows "Неверный код" and returns to code screen (test in Task 3).
- Browser lacks SpeechRecognition (iOS Safari) → mic button hidden, text input works (Task 5, manual check).
- Corrupt/missing localStorage → app treats as fresh user, shows onboarding (test in Task 1).
- Adding a word already in dictionary → no duplicate (test in Task 1).

---

### Task 1: Scaffold, storage and SRS

**Files:**
- Create: project via `npm create vite@latest . -- --template react-ts`; `src/lib/storage.ts`, `src/lib/srs.ts`, `src/lib/types.ts`
- Test: `src/lib/storage.test.ts`, `src/lib/srs.test.ts`

**Interfaces — Produces:**
- `types.ts`: `Level = 'A1'|'A2'|'B1'|'B2'`; `Profile {age:number; level:Level}`; `Word {id:string; word:string; translation:string; box:number; due:number /*ms*/}`; `ChatMsg {role:'user'|'assistant'; text:string; correction?:{fixed:string; explanation:string}|null; newWords?:{word:string;translation:string}[]}`
- `storage.ts`: `loadProfile(): Profile|null`, `saveProfile(p)`, `loadWords(): Word[]`, `addWord(word, translation): Word[]` (case-insensitive dedupe), `saveWords(ws)`, `loadChat(): ChatMsg[]`, `saveChat(ms)`, `loadCode(): string|null`, `saveCode(c)`. All loaders return defaults on missing/invalid JSON.
- `srs.ts`: `review(w: Word, remembered: boolean, now: number): Word` (remembered → box=min(box+1,5), else box=1; due = now + INTERVALS[box-1] days); `dueWords(ws: Word[], now: number): Word[]`.

- [ ] Step 1: Scaffold, `npm i -D vitest`, add `"test": "vitest run"`.
- [ ] Step 2: Tests: `loadProfile` returns null when key holds `"{bad"`; `addWord('Apple','яблоко')` twice + `addWord('apple',…)` → length 1; `review` box 2 remembered → box 3, due = now+3d; not remembered from box 4 → box 1, due = now; `dueWords` excludes due>now.
- [ ] Step 3: Run `npm test` → FAIL. Implement. Run → PASS. Commit.

### Task 2: Prompt and response parsing

**Files:** Create `src/lib/prompt.ts`; Test `src/lib/prompt.test.ts`

**Interfaces — Produces:**
- `buildSystemPrompt(p: Profile): string` — includes level, age, language of explanations, instruction to output only JSON `{reply, correction, newWords}`; correction null when no mistakes; up to 3 newWords above user's level.
- `parseReply(raw: string): {reply:string; correction:…|null; newWords:…[]}` — strips code fences; on failure returns `{reply: raw, correction:null, newWords:[]}`.

- [ ] Step 1: Tests: A1 prompt contains "по-русски"/Russian instruction, B1 contains English instruction, contains age; `parseReply` handles plain JSON, fenced JSON, and garbage text.
- [ ] Step 2: Fail → implement → pass. Commit.

### Task 3: Serverless chat function

**Files:** Create `api/chat.ts`, `api/handler.ts` (pure logic), Test `api/handler.test.ts`, `vercel.json` if needed, `.env.example`.

**Interfaces:**
- Consumes: `buildSystemPrompt` from Task 2 (import from `../src/lib/prompt`).
- Produces: `POST /api/chat` body `{profile: Profile, messages: {role, content}[]}` (last 20 messages), header `x-access-code`. Response `200 {raw: string}`, `401 {error:'bad_code'}`, `429 {error:'limit'}`.
- `handle(req: {code:string|undefined; body:unknown}, deps:{accessCode:string; limit:number; counter:Map<string,number>; callModel:(system:string, msgs)=>Promise<string>}): Promise<{status:number; json:unknown}>`; counter key = code + UTC date.

- [ ] Step 1: Tests with fake `callModel`: wrong code → 401; limit 2 → third call 429; valid → 200 with raw.
- [ ] Step 2: Fail → implement `handle`; `api/chat.ts` wires real Anthropic SDK (`max_tokens: 600`). Pass. Commit.

### Task 4: Onboarding + code screen + app shell

**Files:** `src/App.tsx`, `src/screens/CodeScreen.tsx`, `src/screens/Onboarding.tsx`, `src/screens/Profile.tsx`, `src/index.css`

- App flow: no code → CodeScreen; no profile → Onboarding (age number 5–120, level radio with Russian labels from spec mockup); else bottom tabs «Разговор» / «Словарь» / «Профиль».
- [ ] Build, `npm run dev`, check flow manually in browser. Commit.

### Task 5: Chat screen

**Files:** `src/screens/Chat.tsx`, `src/lib/api.ts`, `src/lib/speech.ts`

**Interfaces:** `sendChat(code, profile, history): Promise<ParsedReply>` throws `'bad_code'|'limit'|'network'`; `speak(text, lang='en-US')`; `canListen(): boolean`; `listen(): Promise<string>`.
- Correction block under the bot's message (✏️ Лучше: …); new words as chips «+ word — перевод» calling `addWord`; 🔊 on bot messages; 🎤 only if `canListen()`; «Новый разговор» clears chat. On `bad_code` clear code → CodeScreen.
- [ ] Manual check with `vercel dev`. Commit.

### Task 6: Dictionary screen

**Files:** `src/screens/Dictionary.tsx`, `src/data/words.ts` (~40 words per level, `Record<Level, {word,translation}[]>`)
- First visit seeds level words. List with search and 🔊; manual add form; «Повторить (N)» runs flashcards over `dueWords`: show word → «Показать» → «Помню» / «Не помню» via `review`.
- [ ] Manual check. Commit.

### Task 7: PWA + deploy docs

**Files:** `vite.config.ts` (vite-plugin-pwa, manifest name «English с ИИ», theme color, icons 192/512 in `public/`), `README.md` (Russian: deploy to Vercel, set env vars, install on phone).
- [ ] `npm run build` succeeds; Lighthouse/DevTools shows installable manifest + service worker. Commit.
