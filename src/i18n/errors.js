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
  [/^You already manage a brand on LOOKR$|brand_members_one_brand_per_user|brands_one_live_brand_per_applicant/, () => t('errors.oneBrand')],
  [/^Upload a cover photo for your store$/, () => t('validation.coverImage')],
  [/^A brand with this name is already on LOOKR$/, () => t('errors.nameTaken')],
  [/^Tell us a little (more )?about the brand/, () => t('validation.description')],
  [/^Please sign in to apply$/, () => t('errors.signInToApply')],
  [/^Enter a valid WhatsApp number/, () => t('errors.whatsappInvalid')],
  [/brands_whatsapp_format/, () => t('errors.whatsappInvalid')],
  [/^Enter a Google Maps or Google review link|brands_google_review_url_valid/, () => t('errors.googleReviewInvalid')],
  [/^Only LOOKR admins can review applications$/, () => t('errors.adminOnly')],
  [/^Invalid login credentials$/i, () => t('errors.invalidLogin')],
  [/^Too many sign-in attempts/i, () => t('errors.tooManyAttempts')],
  [/^Too many new accounts/i, () => t('errors.tooManySignups')],
  [/^Sign-up is temporarily unavailable/i, () => t('errors.signupUnavailable')],
  [/^Check your name, username and password$/, () => t('errors.signupInvalid')],
  [/known to be weak|easy to guess|Password should contain/i, () => t('errors.passwordWeak')],
  [/^This reset code is not valid or has expired$/, () => t('errors.resetCodeInvalid')],
  [/^Too many reset attempts/i, () => t('errors.tooManyResets')],
  [/^Password reset is temporarily unavailable/i, () => t('errors.resetUnavailable')],
  [/^Admin passwords cannot be reset here$/, () => t('errors.adminResetBlocked')],
  [/^Too many password resets/i, () => t('errors.tooManyAdminResets')],
  [/^Account not found$/, () => t('errors.accountNotFound')],
  [/^Admins only$/, () => t('errors.adminOnly')],
  [/^Sign-in is temporarily unavailable|Failed to send a request to the Edge Function|Edge Function returned a non-2xx/i, () => t('errors.signInUnavailable')],
  [/^This username is not available$|profiles_username_lower/, () => t('errors.usernameTaken')],
  [/profiles_username_format/, () => t('validation.username')],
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
