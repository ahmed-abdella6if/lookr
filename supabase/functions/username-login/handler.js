// username-login: sign in with a username and password.
// Runtime-agnostic (plain JS, dependencies injected) so the same code runs in the Supabase
// Edge Function (index.ts) and in the vitest suite. It never returns or logs the email a
// username belongs to, and never handles a password beyond passing it to Supabase Auth.

export const USERNAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.]{1,28}[A-Za-z0-9]$/
export const INVALID = 'Invalid login credentials' // identical for unknown usernames and wrong passwords
export const TOO_MANY = 'Too many sign-in attempts. Please wait a few minutes and try again.'
export const UNAVAILABLE = 'Sign-in is temporarily unavailable. Please try again.'

const clientIp = (req) =>
  (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('cf-connecting-ip') || null

/**
 * @param deps.lookup     (username, ip) => Promise<{ allowed: boolean, email?: string|null }>  (rate limit + email, server-side)
 * @param deps.succeeded  (username) => Promise<void>  (clears failed attempts)
 * @param deps.signIn     (email, password, ip) => Promise<{ session, error }>  (Supabase Auth password grant)
 * @param deps.allowedOrigins  string[]; empty = any origin (the endpoint uses no cookies)
 * @param deps.delay      (ms) => Promise  (evens out the response time for unknown usernames)
 */
export function createHandler({ lookup, succeeded, signIn, allowedOrigins = [], delay = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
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
    if (!USERNAME_RE.test(username) || !password || password.length > 72) return reply(400, { error: INVALID })

    const ip = clientIp(req)
    let found
    try { found = await lookup(username, ip) } catch { return reply(503, { error: UNAVAILABLE }) }
    if (!found?.allowed) return reply(429, { error: TOO_MANY })
    if (!found.email) {
      await delay(300 + Math.floor(Math.random() * 200))
      return reply(400, { error: INVALID })
    }

    let result
    try { result = await signIn(found.email, password, ip) } catch { return reply(503, { error: UNAVAILABLE }) }
    const { session, error } = result ?? {}
    if (error || !session) {
      if (error?.status === 429) return reply(429, { error: TOO_MANY })
      // Supabase Auth checks the password before confirmation, so this only follows a correct password
      if (/email not confirmed/i.test(error?.message ?? '')) return reply(400, { error: 'Email not confirmed' })
      return reply(400, { error: INVALID })
    }
    try { await succeeded(username) } catch { /* the sign-in itself succeeded */ }
    return reply(200, {
      session: {
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires_in: session.expires_in,
        expires_at: session.expires_at,
        token_type: session.token_type,
      },
    })
  }
}
