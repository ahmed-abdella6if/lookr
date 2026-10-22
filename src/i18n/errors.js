// Server and auth errors arrive in English (from Postgres functions and Supabase Auth).
// Known messages are mapped to translation keys so they read naturally in Arabic too.
import { getLang, t } from './core.js'

const PATTERNS = [
  [/^Only (\d+) left of (.+) in (.+)$/, (m) => t('errors.onlyLeftVariant', { n: m[1], name: m[2], colour: m[3] })],
  [/^Only (\d+) left of (.+)$/, (m) => t('errors.onlyLeft', { n: m[1], name: m[2] })],
  [/^Choose a colour for (.+)$/, (m) => t('errors.chooseColour', { name: m[1] })],
  [/^Size (.+) is not offered for (.+)$/, (m) => t('errors.sizeNotOffered', { size: m[1], name: m[2] })],
  [/^Product .+ is not available$/, () => t('errors.productUnavailable')],
  [/^You already have an application under review$/, () => t('errors.pendingExists')],
  [/^A brand with this name is already on LOOKR$/, () => t('errors.nameTaken')],
  [/^Please sign in to apply$/, () => t('errors.signInToApply')],
  [/^Enter a valid WhatsApp number/, () => t('errors.whatsappInvalid')],
  [/brands_whatsapp_format/, () => t('errors.whatsappInvalid')],
  [/^Enter a Google Maps or Google review link|brands_google_review_url_valid/, () => t('errors.googleReviewInvalid')],
  [/^Only LOOKR admins can review applications$/, () => t('errors.adminOnly')],
  [/^Invalid login credentials$/i, () => t('errors.invalidLogin')],
  [/^Email not confirmed$/i, () => t('errors.emailNotConfirmed')],
  [/^User already registered$/i, () => t('errors.alreadyRegistered')],
  [/Password should be at least/i, () => t('errors.passwordShort')],
  [/Failed to fetch|NetworkError/i, () => t('errors.network')],
  [/row-level security|permission denied/i, () => t('errors.notAllowed')],
]

export function translateError(message) {
  const msg = String(message ?? '').trim()
  for (const [re, fn] of PATTERNS) {
    const m = msg.match(re)
    if (m) return fn(m)
  }
  return getLang() === 'ar' ? t('errors.generic') : msg || t('errors.generic')
}
