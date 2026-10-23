// username-signup: create an account with a username and password — no email.
// Runtime-agnostic (dependencies injected) so the Edge Function and the tests share it.
// Supabase Auth requires an email, so the account gets an internal address on the reserved
// .invalid domain (it can never receive mail), created already confirmed: no email is sent.

export const USERNAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.]{1,28}[A-Za-z0-9]$/
export const INTERNAL_EMAIL_DOMAIN = 'accounts.lookr.invalid'
export const TAKEN = 'This username is not available'
export const TOO_MANY = 'Too many new accounts from this connection. Please try again later.'
export const UNAVAILABLE = 'Sign-up is temporarily unavailable. Please try again.'
export const INVALID = 'Check your name, username and password'
export const WEAK_PASSWORD = 'Password should be at least 6 characters'

const clientIp = (req) =>
  (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('cf-connecting-ip') || null

/**
 * @param deps.check        (username, ip) => Promise<{ allowed, available }>   rate limit + availability
 * @param deps.createUser   ({ email, password, username, fullName }) => Promise<{ id } | { error }>
 * @param deps.usernameOf   (userId) => Promise<string|null>   the username the profile actually got
 * @param deps.deleteUser   (userId) => Promise<void>          undo when the name was taken meanwhile
 * @param deps.signIn       (email, password) => Promise<{ session, error }>
 * @param deps.newEmail     () => string                        a fresh internal address
 * @param deps.allowedOrigins string[]
 */
export function createHandler({ check, createUser, usernameOf, deleteUser, signIn, newEmail, allowedOrigins = [] }) {
  return async function handle(req) {
    const origin = req.headers.get('origin') ?? ''
    const cors = {
      'Access-Control-Allow-Origin': allowedOrigins.length ? (allowedOrigins.includes(origin) ? origin : allowedOrigins[0]) : '*',
      'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      Vary: 'Origin',
    }
    const reply = (status, body) =>
      new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
    if (req.method !== 'POST') return reply(405, { error: 'Method not allowed' })

    let body
    try { body = await req.json() } catch { return reply(400, { error: INVALID }) }
    const username = typeof body?.username === 'string' ? body.username.trim() : ''
    const password = typeof body?.password === 'string' ? body.password : ''
    const fullName = typeof body?.fullName === 'string' ? body.fullName.trim() : ''
    if (!USERNAME_RE.test(username) || fullName.length < 2 || fullName.length > 80) return reply(400, { error: INVALID })
    if (password.length < 6) return reply(400, { error: WEAK_PASSWORD })
    if (password.length > 72) return reply(400, { error: INVALID })

    let status
    try { status = await check(username, clientIp(req)) } catch { return reply(503, { error: UNAVAILABLE }) }
    if (!status?.allowed) return reply(429, { error: TOO_MANY })
    if (!status.available) return reply(409, { error: TAKEN })

    const email = newEmail()
    let created
    try { created = await createUser({ email, password, username, fullName }) } catch { return reply(503, { error: UNAVAILABLE }) }
    if (created?.error || !created?.id) {
      const msg = created?.error?.message ?? ''
      if (/password/i.test(msg)) return reply(400, { error: msg }) // e.g. Supabase's password-strength rules
      return reply(503, { error: UNAVAILABLE })
    }

    // someone may have taken the same name a moment earlier: then the profile has no username
    let got
    try { got = await usernameOf(created.id) } catch { got = null }
    if ((got ?? '').toLowerCase() !== username.toLowerCase()) {
      try { await deleteUser(created.id) } catch { /* nothing more to do */ }
      return reply(409, { error: TAKEN })
    }

    let result
    try { result = await signIn(email, password) } catch { result = null }
    if (!result?.session) return reply(201, { created: true }) // account exists; the person can sign in
    const s = result.session
    return reply(200, { session: { access_token: s.access_token, refresh_token: s.refresh_token, expires_in: s.expires_in, expires_at: s.expires_at, token_type: s.token_type } })
  }
}
