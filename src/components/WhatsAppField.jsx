import { MessageCircle } from 'lucide-react'
import { formatWhatsApp, normalizeWhatsApp } from '../lib/whatsapp.js'
import { t } from '../i18n/core.js'

/** WhatsApp number input with the explanation brands need, used at sign-up and in the dashboard. */
export default function WhatsAppField({ id = 'whatsapp', value, onChange, error, required = true }) {
  const normalised = normalizeWhatsApp(value)
  return (
    <div>
      <label htmlFor={id} className="label">
        {t('fields.whatsapp')} {!required && <span className="normal-case tracking-normal text-stone">({t('common.optional')})</span>}
      </label>
      <div className="relative">
        {/* the number is always written left-to-right, so the icon and its padding stay on the left in both languages */}
        <MessageCircle className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone" aria-hidden="true" />
        <input
          id={id}
          type="tel"
          inputMode="tel"
          dir="ltr"
          autoComplete="tel"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="+20 100 123 4567"
          className="field pl-9 text-left"
          aria-invalid={!!error}
          aria-describedby={`${id}-hint`}
          required={required}
        />
      </div>
      <p id={`${id}-hint`} className="mt-1.5 text-xs text-stone">
        {t('fields.whatsappHint')}
        {normalised && <> {t('fields.whatsappPreview')} <span dir="ltr" className="font-medium text-ash">{formatWhatsApp(normalised)}</span></>}
      </p>
      {error && <p className="mt-1 text-xs text-clay" role="alert">{error}</p>}
    </div>
  )
}
