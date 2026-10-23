// Original LOOKR wordmark: five geometric monoline letters drawn as strokes, so it renders the
// same everywhere without depending on a web font. Uses currentColor. (Not a registered mark.)
export const WORDMARK_VIEWBOX = '0 0 240 44'
export const WORDMARK_PATHS = [
  'M2 0V42H24', // L
  'M62 2a20 20 0 1 0 0.01 0z', // O
  'M122 2a20 20 0 1 0 0.01 0z', // O
  'M162 0V44M189 0L164 25M172 17L191 44', // K
  'M211 44V2H226a11 11 0 0 1 0 22H211M222 24L238 44', // R
]

export default function LogoWordmark({ className = 'h-4 w-auto', title }) {
  return (
    <svg
      viewBox={WORDMARK_VIEWBOX}
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="4"
      {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}
    >
      {WORDMARK_PATHS.map((d) => <path key={d} d={d} />)}
    </svg>
  )
}
