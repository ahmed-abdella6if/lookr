import { ExternalLink, MapPin } from 'lucide-react'
import { reviewLinkFor } from '../lib/googleReview.js'
import { cx } from '../lib/format.js'
import { t } from '../i18n/core.js'

/**
 * Opens the brand's own Google Maps listing / review form in a new tab. Renders nothing
 * when the brand hasn't configured a valid link, so there is never a dead button.
 * Reviews are written on Google — LOOKR never claims one was submitted.
 */
export default function RateOnGoogle({ brand, className = '' }) {
  const href = reviewLinkFor(brand)
  if (!href) return null
  return (
    <div className={cx('flex flex-col gap-2', className)}>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="btn-outline w-full sm:w-auto"
        aria-label={t('review.buttonLabel', { brand: brand.name })}
      >
        <MapPin className="h-4 w-4" aria-hidden="true" />
        {t('review.button')}
        <ExternalLink className="h-3.5 w-3.5 opacity-60 rtl:-scale-x-100" aria-hidden="true" />
      </a>
      <p className="text-xs text-stone">{t('review.note', { brand: brand.name })}</p>
    </div>
  )
}
