// Генерирует PNG-иконки из public/icon.svg. Запуск: npm run icons
import sharp from 'sharp'

const jobs = [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['icon-maskable-512.png', 512], // знак лежит в центральной «безопасной» зоне, поэтому подходит и для maskable
  ['apple-touch-icon.png', 180],
]
for (const [name, size] of jobs) {
  await sharp('public/icon.svg', { density: 300 }).resize(size, size).png().toFile(`public/${name}`)
  console.log('public/' + name)
}
