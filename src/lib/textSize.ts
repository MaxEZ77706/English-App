// Размер текста: всё приложение увеличивается целиком (CSS zoom), вёрстка не ломается.
const KEY = 'textSize'
export type TextSize = 'normal' | 'large' | 'xlarge'
export const TEXT_SIZES: { value: TextSize; label: string; zoom: number }[] = [
  { value: 'normal', label: 'Обычный', zoom: 1 },
  { value: 'large', label: 'Крупный', zoom: 1.15 },
  { value: 'xlarge', label: 'Очень крупный', zoom: 1.3 },
]

export function loadTextSize(): TextSize {
  try {
    const v = localStorage.getItem(KEY)
    return TEXT_SIZES.some((s) => s.value === v) ? (v as TextSize) : 'normal'
  } catch {
    return 'normal'
  }
}

export function applyTextSize(size: TextSize): void {
  const zoom = TEXT_SIZES.find((s) => s.value === size)?.zoom ?? 1
  document.documentElement.style.setProperty('zoom', zoom === 1 ? '' : String(zoom))
  // Высота экрана в стилях тоже увеличивается вместе с zoom: экраны делят её на это число.
  document.documentElement.style.setProperty('--zoom', String(zoom))
  document.documentElement.toggleAttribute('data-large', zoom > 1)
}

export function saveTextSize(size: TextSize): void {
  try {
    localStorage.setItem(KEY, size)
  } catch {
    /* память заполнена: настройка не критична */
  }
  applyTextSize(size)
}
