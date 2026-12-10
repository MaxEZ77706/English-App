import type { Profile } from '../lib/types'

// Заглушка: тело заменит задача 5.
export default function Chat(_props: { profile: Profile; code: string; onBadCode: () => void }) {
  return (
    <div className="screen">
      <h1>Разговор</h1>
      <p className="hint">Скоро</p>
    </div>
  )
}
