import { useState } from 'react'
import { lessonPhoto } from '../data/lessonPhotos'

// Фото урока. Не загрузилось — остаётся цветной фон, текст поверх читается в обоих случаях.
export default function LessonPhoto({ id }: { id: string }) {
  const [broken, setBroken] = useState<string | null>(null)
  const src = lessonPhoto(id)
  if (!src || broken === src) return null
  return <img className="lesson-photo" src={src} alt="" decoding="async" onError={() => setBroken(src)} />
}
