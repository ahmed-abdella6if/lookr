import { useState } from 'react'
import { Shirt } from 'lucide-react'
import { resolveImage } from '../data/images.js'
import { cx } from '../lib/format.js'

// Image with a quiet loading state and a styled fallback if the CDN fails.
export default function Img({ src, alt, w = 1000, h, className = '', imgClassName = '', blend = false, eager = false, style }) {
  const [state, setState] = useState('loading')
  const url = resolveImage(src, w, h)
  return (
    <div className={cx(!/(^|\s)(absolute|fixed)(\s|$)/.test(className) && 'relative', 'overflow-hidden', className)} style={style}>
      {state !== 'error' && url ? (
        <img
          src={url}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setState('ok')}
          onError={() => setState('error')}
          className={cx(
            'h-full w-full transition-opacity duration-700',
            !/object-(contain|cover|fill|none)/.test(imgClassName) && 'object-cover',
            state === 'ok' ? 'opacity-100' : 'opacity-0',
            blend && 'mix-blend-multiply brightness-[1.12] contrast-[1.15]',
            imgClassName,
          )}
        />
      ) : (
        <div className="stripes flex h-full w-full flex-col items-center justify-center gap-2 bg-paper text-stone" role="img" aria-label={alt}>
          <Shirt className="h-8 w-8" strokeWidth={1.2} />
          <span className="eyebrow max-w-[80%] text-center text-[0.6rem]">{alt}</span>
        </div>
      )}
      {state === 'loading' && url && <div className="absolute inset-0 animate-pulse bg-black/[0.04]" aria-hidden="true" />}
    </div>
  )
}
