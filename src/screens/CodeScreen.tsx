import { useState } from 'react'

export default function CodeScreen({ onDone, notice }: { onDone: (code: string) => void; notice?: string }) {
  const [code, setCode] = useState('')
  const trimmed = code.trim()
  return (
    <form
      className="screen stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (trimmed) onDone(trimmed)
      }}
    >
      <h1>Код доступа</h1>
      {notice && (
        <p className="error" role="alert">
          {notice}
        </p>
      )}
      <p className="hint">Код вам дал тот, кто настроил это приложение.</p>
      <div>
        <label className="field" htmlFor="code">Введите код</label>
        <input
          id="code"
          type="password"
          autoComplete="off"
          autoCapitalize="none"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </div>
      <button className="btn" type="submit" disabled={!trimmed}>Войти</button>
    </form>
  )
}
