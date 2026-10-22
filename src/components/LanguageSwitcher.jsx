import { LANGS, useI18n } from '../i18n/index.jsx'
import { cx } from '../lib/format.js'
import { t } from '../i18n/core.js'

/**
 * compact: a single toggle showing the *other* language (header)
 * full:    both languages side by side (mobile menu, dashboards)
 */
export default function LanguageSwitcher({ variant = 'compact', className = '', tone = 'dark' }) {
  const { lang, setLang } = useI18n()

  if (variant === 'full') {
    return (
      <div className={cx('inline-grid grid-cols-2 border', tone === 'light' ? 'border-bone/25' : 'border-ink/15', className)} role="group" aria-label={t('nav.language')}>
        {LANGS.map((l) => (
          <button
            key={l.code}
            type="button"
            lang={l.code}
            aria-pressed={lang === l.code}
            onClick={() => setLang(l.code)}
            className={cx(
              'px-4 py-2 text-sm transition-colors',
              lang === l.code
                ? tone === 'light' ? 'bg-bone text-ink' : 'bg-ink text-bone'
                : tone === 'light' ? 'text-bone/70 hover:text-bone' : 'text-ash hover:text-ink',
            )}
          >
            {l.label}
          </button>
        ))}
      </div>
    )
  }

  const other = LANGS.find((l) => l.code !== lang)
  return (
    <button
      type="button"
      lang={other.code}
      onClick={() => setLang(other.code)}
      className={cx('items-center gap-1.5 px-2 py-2 text-[0.8rem] font-semibold text-ink/80 hover:text-ink', className)}
      aria-label={t('nav.switchTo', { lang: other.label })}
      title={other.label}
    >
      {other.code === 'ar' ? 'العربية' : 'EN'}
    </button>
  )
}
