// Framework-free translation core (also importable from Node scripts).
//  * Dictionaries are nested objects addressed with dotted keys: t('cart.title')
//  * Values are strings with {placeholders} or functions (plurals): t('shop.count', { n: 3 })
//  * Missing Arabic keys fall back to English, then to the key itself.

import en from './en.js'
import ar from './ar.js'

const DICTS = { en, ar }
export const STORAGE_KEY = 'lookr.lang'

const readStored = () => {
  try {
    return globalThis.localStorage?.getItem(STORAGE_KEY) === 'ar' ? 'ar' : 'en'
  } catch {
    return 'en'
  }
}

let current = readStored()

export const getLang = () => current
export const isRTL = () => current === 'ar'

export function applyDocument(lang) {
  if (typeof document === 'undefined') return
  document.documentElement.lang = lang
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
}

export function setCurrentLang(lang) {
  current = lang === 'ar' ? 'ar' : 'en'
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, current)
  } catch {
    /* private mode — keep it for this session */
  }
  applyDocument(current)
  return current
}

const lookup = (dict, key) => key.split('.').reduce((node, part) => (node == null ? undefined : node[part]), dict)

export function t(key, vars = {}) {
  let value = lookup(DICTS[current], key)
  if (value === undefined) value = lookup(en, key)
  if (value === undefined) return key
  if (typeof value === 'function') return value(vars)
  if (typeof value !== 'string') return key
  return value.replace(/\{(\w+)\}/g, (_, name) => (vars[name] ?? `{${name}}`))
}

/** True when a key exists in the given language (used by the key checker). */
export const hasKey = (lang, key) => lookup(DICTS[lang], key) !== undefined
