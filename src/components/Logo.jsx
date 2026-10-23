import { useId } from 'react'
import LogoWordmark from './LogoWordmark.jsx'

// Vector redraw of the LOOKR mark: two interlocking teal rings over a geometric wordmark.
export function LogoMark({ className = 'h-7 w-auto', color = '#4aaeb0' }) {
  const id = useId().replace(/:/g, '')
  // Ring centres 22 apart, r=16 → crossings at x=31, y=24±10.9
  return (
    <svg viewBox="0 0 62 48" className={className} aria-hidden="true" fill="none">
      <defs>
        <mask id={`a${id}`}>
          <rect width="62" height="48" fill="white" />
          <circle cx="31" cy="13.1" r="4.4" fill="black" />
        </mask>
        <mask id={`b${id}`}>
          <rect width="62" height="48" fill="white" />
          <circle cx="31" cy="34.9" r="4.4" fill="black" />
        </mask>
      </defs>
      <circle cx="20" cy="24" r="16" stroke={color} strokeWidth="4" mask={`url(#a${id})`} />
      <circle cx="42" cy="24" r="16" stroke={color} strokeWidth="4" mask={`url(#b${id})`} />
    </svg>
  )
}

export default function Logo({ stacked = false, tone = 'dark', className = '' }) {
  const word = tone === 'light' ? 'text-bone' : 'text-ink'
  if (stacked) {
    return (
      <span className={`inline-flex flex-col items-center gap-2 ${className}`}>
        <LogoMark className="h-12 w-auto" />
        <span className={word} style={{ color: tone === 'brand' ? '#c69a76' : undefined }}>
          <LogoWordmark className="h-6 w-auto" />
          <span className="sr-only">LOOKR</span>
        </span>
      </span>
    )
  }
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark className="h-6 w-auto sm:h-7" />
      <span className={word}>
        <LogoWordmark className="h-3.5 w-auto sm:h-4" />
        <span className="sr-only">LOOKR</span>
      </span>
    </span>
  )
}
