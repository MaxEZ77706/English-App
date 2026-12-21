import { forwardRef } from 'react'
import { currentTarget } from '../lib/target'

// Рисованная учительница: Анна (английский) или Сора (корейский: тёмное каре с чёлкой, без очков). Губы открываются по CSS-переменной --mouth (0..1), её выставляет экран урока.
// Настроение задаётся атрибутом data-mood на svg: happy (радость) или surprised (удивление).
const Face = forwardRef<SVGSVGElement>(function Face(_, ref) {
  const sora = currentTarget() === 'ko'
  return (
    <svg ref={ref} className={sora ? 'face sora' : 'face'} viewBox="13 17 74 74" aria-hidden="true" focusable="false">
      {sora ? (
        <path className="hair" d="M27 70C25 36 36 22 50 22s25 14 23 48c0 4-2 6-5 6H32c-3 0-5-2-5-6z" />
      ) : (
        <path className="hair" d="M24 64C20 34 34 18 50 18s30 16 26 46c-2 10-6 16-10 18H34c-4-2-8-8-10-18z" />
      )}
      <path className="skin-dark" d="M44 70h12v14H44z" />
      <path className="blouse" d="M20 100c2-14 14-20 30-20s28 6 30 20z" />
      <path className="collar" d="M42 80l8 9 8-9" />
      <g className="head">
        <ellipse className="skin" cx="50" cy="52" rx="19" ry="22" />
        <ellipse className="skin" cx="31" cy="54" rx="3" ry="4.5" />
        <ellipse className="skin" cx="69" cy="54" rx="3" ry="4.5" />
        {sora ? (
          // Ровная чёлка до бровей и заколка.
          <>
            <path className="hair" d="M30 47c-1-14 9-21 20-21s21 7 20 21c-2-2-4-3-6-3H36c-2 0-4 1-6 3z" />
            <circle className="pin" cx="64" cy="38" r="2.2" />
          </>
        ) : (
          <path className="hair" d="M30 50c-1-15 9-23 20-23s21 8 20 23c-5-9-13-13-21-13-8 0-14 5-19 13z" />
        )}
        <path className="brow" d="M38 43.5q5-3 9 0M53 43.5q4-3 9 0" />
        <g className="eyes-mood">
          <g className="eyes">
            <ellipse cx="43" cy="51" rx="2.1" ry="2.5" />
            <ellipse cx="57" cy="51" rx="2.1" ry="2.5" />
          </g>
        </g>
        {!sora && (
          <g className="glasses">
            <circle cx="43" cy="51" r="6" />
            <circle cx="57" cy="51" r="6" />
            <path d="M49 50.5h2" />
          </g>
        )}
        <circle className="cheek" cx="37" cy="60" r="3.2" />
        <circle className="cheek" cx="63" cy="60" r="3.2" />
        <path className="smile" d="M44.5 63.5q5.5 4 11 0" />
        <path className="smile-big" d="M43 62.5q7 7 14 0z" />
        <ellipse className="smile-o" cx="50" cy="64.5" rx="2" ry="2.4" />
        <ellipse className="mouth" cx="50" cy="64.5" rx="5.6" ry="3" />
      </g>
    </svg>
  )
})

export default Face
