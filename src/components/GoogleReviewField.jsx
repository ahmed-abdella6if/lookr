import { MapPin } from 'lucide-react'
import { t } from '../i18n/core.js'

/** Optional Google Maps review link input, used at sign-up and in the brand dashboard. */
export default function GoogleReviewField({ id = 'google-review', value, onChange, error }) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {t('fields.googleReview')} <span className="normal-case tracking-normal text-stone">({t('common.optional')})</span>
      </label>
      <div className="relative">
        {/* URLs are always left-to-right, so the icon and its padding stay on the left in both languages */}
        <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone" aria-hidden="true" />
        <input
          id={id}
          // text, not type="url": the browser's own URL check would silently block short links
          // like "maps.app.goo.gl/…" that LOOKR accepts (and upgrades to https)
          type="text"
          inputMode="url"
          spellCheck={false}
          autoCapitalize="off"
          dir="ltr"
          autoComplete="url"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://g.page/r/…/review"
          className="field pl-9 text-left"
          aria-invalid={!!error}
          aria-describedby={`${id}-hint`}
        />
      </div>
      <p id={`${id}-hint`} className="mt-1.5 text-xs text-stone">{t('fields.googleReviewHint')}</p>
      {error && <p className="mt-1 text-xs text-clay" role="alert">{error}</p>}
    </div>
  )
}
