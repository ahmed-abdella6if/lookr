import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { applyDocument, getLang, setCurrentLang, t } from './core.js'

export { t, getLang, isRTL } from './core.js'

export const LANGS = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'ar', label: 'العربية', short: 'ع' },
]

applyDocument(getLang())

const I18nContext = createContext({ lang: getLang(), dir: 'ltr', setLang: () => {}, t })

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(getLang())

  const setLang = useCallback((next) => setLangState(setCurrentLang(next)), [])

  useEffect(() => {
    applyDocument(lang)
  }, [lang])

  const value = useMemo(() => ({ lang, dir: lang === 'ar' ? 'rtl' : 'ltr', setLang, t }), [lang, setLang])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export const useI18n = () => useContext(I18nContext)

/** Re-mounts its children when the language changes so every t() call re-evaluates. */
export function LanguageBoundary({ children }) {
  const { lang } = useI18n()
  return <Fragment key={lang}>{children}</Fragment>
}
