// Сколько разговора отправляем ИИ. Используют и приложение, и сервер.
export const MAX_MESSAGES = 60
export const MAX_TOTAL_CHARS = 24000 // бюджет символов на весь разговор вместе с планом урока

type Msg = { role: 'user' | 'assistant'; content: string }

export const OMITTED = '[Some earlier turns of this conversation are not shown. Do not greet again or start over: continue the plan above from the latest turns.]'

// Служебная реплика с планом урока, темой, сценкой или правилом. «Ученица вернулась» — не план, а продолжение.
const PLAN = /^\[The student (has just joined|has chosen|opened) /
function lastPlan(messages: Msg[]): number {
  for (let i = messages.length - 1; i >= 0; i--) if (messages[i].role === 'user' && PLAN.test(messages[i].content)) return i
  return -1
}

// Длинный разговор: отбрасываем старые реплики, но план урока остаётся всегда, иначе учитель забывает, что вёл.
export function trimHistory(messages: Msg[]): Msg[] {
  const size = (xs: Msg[]) => xs.reduce((n, m) => n + m.content.length, 0)
  const fits = (xs: Msg[]) => xs.length <= MAX_MESSAGES && size(xs) <= MAX_TOTAL_CHARS
  if (fits(messages)) return messages
  const at = lastPlan(messages)
  if (at < 0 || at === messages.length - 1) {
    let kept = messages.slice(-MAX_MESSAGES)
    while (kept.length > 1 && !fits(kept)) kept = kept.slice(1)
    // Диалог должен начинаться с реплики ученика.
    while (kept.length > 0 && kept[0].role !== 'user') kept = kept.slice(1)
    return kept
  }
  let rest = messages.slice(at + 1)
  if (fits([messages[at], ...rest])) return [messages[at], ...rest]
  const text = messages[at].content
  const plan: Msg = { role: 'user', content: text.endsWith(OMITTED) ? text : `${text}\n${OMITTED}` }
  while (rest.length > 1 && !fits([plan, ...rest])) rest = rest.slice(1)
  // После плана первой идёт реплика учителя.
  while (rest.length > 1 && rest[0].role !== 'assistant') rest = rest.slice(1)
  return [plan, ...rest]
}
