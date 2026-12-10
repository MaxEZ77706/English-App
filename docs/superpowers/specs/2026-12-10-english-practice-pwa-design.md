# English Practice PWA — Design

## Intent
A phone-installable web app where a person (first user: the owner's mom) practises English by chatting with an AI that gently corrects mistakes, plus a vocabulary section for viewing and reviewing words. The owner pays for the AI.

## Goals
- Onboarding asks age and English level (A1, A2, B1, B2+); the bot adapts to both.
- Chat: bot replies conversationally; corrections shown as a separate block.
- Dictionary: built-in words per level + words added from chat; flashcard review with simple spaced repetition; pronunciation via browser TTS.
- Installable PWA; dictionary works offline.

## Non-goals (for now)
Accounts, cross-device sync, payments, admin panel.

## Anti-goals
- API key must never reach the browser.
- Strangers must not be able to burn the owner's balance.
- UI must not be hard to read for an older user (large type, big buttons).

## Approaches considered
- **(a) Vite + React PWA + one Vercel serverless function** — chosen: simple to deploy, room for chat + dictionary state.
- (b) Plain HTML/JS — gets messy as features grow.
- (c) Full backend with DB and accounts — unnecessary for a handful of users.

## Decisions
- **AI:** Anthropic Claude, model `claude-haiku-5-5`, called only from `api/chat` on the server. Key in env var `ANTHROPIC_API_KEY`.
- **Access:** shared access code (`ACCESS_CODE` env var) sent as a header; per-code daily message limit (best-effort, in-memory on the function).
- **Adaptation:**
  - Level controls vocabulary/sentence length; A1–A2 get explanations in Russian, B1+ in English.
  - Age controls topics and tone; UI uses large type by default.
- **Response format:** model returns JSON `{reply, correction: {fixed, explanation} | null, newWords: [{word, translation}]}`.
- **Voice:** text input always; mic via Web Speech API where supported; TTS on bot replies and words.
- **Storage:** profile, chat history, dictionary and review state in `localStorage`.
- **Spaced repetition:** Leitner boxes 1–5; "don't remember" → box 1; intervals 0, 1, 3, 7, 14 days.

## Left to the builder
Visual style details, built-in word lists content, exact daily limit (default 100).
