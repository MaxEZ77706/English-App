import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { registerSW } from 'virtual:pwa-register'
import { applyTextSize, loadTextSize } from './lib/textSize'

applyTextSize(loadTextSize())

// Приложение установлено на телефон и хранит свою копию. Как только на сайте появилась новая версия,
// подтягиваем её и перезагружаемся. Проверяем при открытии и при каждом возвращении в приложение
// (урок в этот момент уже остановлен, потому что экран был скрыт).
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void reg.update().catch(() => {})
    })
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
