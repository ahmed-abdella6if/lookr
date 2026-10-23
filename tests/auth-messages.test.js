// Every message the account functions return reads naturally in English and Arabic, and
// the storefront no longer asks anyone for an email address outside legacy recovery.
import { readFileSync } from 'node:fs'
import { afterAll, describe, expect, it } from 'vitest'
import { setCurrentLang } from '../src/i18n/core.js'
import { translateError } from '../src/i18n/errors.js'
import * as signup from '../supabase/functions/username-signup/handler.js'
import * as login from '../supabase/functions/username-login/handler.js'
import * as reset from '../supabase/functions/password-reset/handler.js'

const SERVER_MESSAGES = [
  signup.TAKEN, signup.TOO_MANY, signup.UNAVAILABLE, signup.INVALID, signup.WEAK_PASSWORD,
  login.INVALID, login.TOO_MANY, login.UNAVAILABLE,
  reset.BAD_CODE, reset.TOO_MANY, reset.UNAVAILABLE, reset.NOT_ALLOWED,
  'Admin passwords cannot be reset here', 'Too many password resets — try again later', 'Account not found',
  'Password is known to be weak and easy to guess, please choose a different one.',
]
const arabic = /[؀-ۿ]/

describe('account messages', () => {
  afterAll(() => setCurrentLang('en'))
  it('each server message has its own English text', () => {
    setCurrentLang('en')
    for (const m of SERVER_MESSAGES) {
      const out = translateError(m)
      expect(out, m).toBeTruthy()
    }
  })
  it('and an Arabic translation (never the English original)', () => {
    setCurrentLang('ar')
    const generic = translateError('an unmapped message')
    for (const m of SERVER_MESSAGES) {
      expect(translateError(m), m).toMatch(arabic)
      expect(translateError(m), m).not.toBe(generic) // its own translation, not the fallback
    }
  })
})

describe('no email collection', () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
  it('the footer has no newsletter or email field', () => {
    const footer = read('src/components/Footer.jsx')
    expect(footer).not.toMatch(/type="email"|newsletter|subscribe/i)
  })
  it('sign-up asks for full name, username and password only', () => {
    const page = read('src/pages/Login.jsx')
    const auth = read('src/store/AuthContext.jsx')
    expect(auth).toMatch(/functions\.invoke\('username-signup'/)
    expect(auth).not.toMatch(/auth\.signUp\(/)
    // the only email input left is the legacy "get a link" recovery form
    expect(page.match(/type="email"/g)).toHaveLength(1)
    expect(page).toMatch(/id="reset-email" type="email"/)
  })
})
