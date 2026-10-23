// Usernames: 3–30 letters, digits, dots or underscores; start and end with a letter or digit.
// Mirrors profiles_username_format in the database and USERNAME_RE in the username-login function.
export const USERNAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.]{1,28}[A-Za-z0-9]$/

export const isEmailIdentifier = (s) => String(s ?? '').includes('@')
export const isValidUsername = (s) => USERNAME_RE.test(String(s ?? '').trim())
export const isValidEmail = (s) => /^\S+@\S+\.\S+$/.test(String(s ?? '').trim())

/** The sign-in field accepts either; returns an error key or null. */
export const identifierError = (s) => {
  const v = String(s ?? '').trim()
  if (!v) return 'validation.identifier'
  if (isEmailIdentifier(v)) return isValidEmail(v) ? null : 'validation.email'
  return isValidUsername(v) ? null : 'validation.identifier'
}

// Accounts created with a username only get an internal address on the reserved .invalid
// domain (see supabase/functions/username-signup). It can never receive mail and is never shown.
export const INTERNAL_EMAIL_DOMAIN = 'accounts.lookr.invalid'
export const isInternalEmail = (email) => String(email ?? '').toLowerCase().endsWith(`@${INTERNAL_EMAIL_DOMAIN}`)
/** How to name an account in the UI: its username, or its real email for older accounts. */
export const accountLabel = (email, username) => (username || (isInternalEmail(email) ? '' : email) || '')
