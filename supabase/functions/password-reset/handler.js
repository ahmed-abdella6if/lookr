// password-reset: admin-assisted recovery for accounts without an email.
//   { action: 'issue', userId }                 — an admin creates a one-time reset code
//   { action: 'redeem', username, code, password } — the account owner sets a new password
// Runtime-agnostic (dependencies injected) so the Edge Function and the tests share it.
// Passwords are passed to Supabase Auth only — never stored, logged or returned. Codes are
// returned once to the admin who issued them; only their SHA-256 hash is stored.

export const USERNAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.]{1,28}[A-Za-z0-9]$/
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no 0/O, 1/I/L
export const CODE_LENGTH = 10
export const BAD_CODE = 'This reset code is not valid or has expired'
export const TOO_MANY = 'Too many reset attempts. Please wait a few minutes and try again.'
export const UNAVAILABLE = 'Password reset is temporarily unavailable. Please try again.'
export const NOT_ALLOWED = 'Admins only'
export const WEAK_PASSWORD = 'Password should be at least 6 characters'

/** 10 random characters from an unambiguous alphabet (~49 bits), shown as XXXXX-XXXXX. */
export function newCode(random = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  const out = []
  while (out.length < CODE_LENGTH) {
    for (const b of random(16)) {
      if (b < 248 && out.length < CODE_LENGTH) out.push(CODE_ALPHABET[b % CODE_ALPHABET.length]) // 248 = 8×31: no bias
    }
  }
  return `${out.slice(0, 5).join('')}-${out.slice(5).join('')}`
}

/** What the person typed, compared case- and dash-insensitively. */
export const normaliseCode = (code) => String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')

export async function hashCode(code) {
  const bytes = new TextEncoder().encode(normaliseCode(code))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const clientIp = (req) =>
  (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('cf-connecting-ip') || null

/**
 * @param deps.callerId     (accessToken) => Promise<string|null>   the signed-in user, verified by Supabase Auth
 * @param deps.issue        (adminId, targetId, codeHash) => Promise<{ username, full_name, expires_at }> (throws { message })
 * @param deps.redeem       (username, codeHash, ip) => Promise<{ allowed, ok, user_id?, code_id? }>
 * @param deps.setPassword  (userId, password) => Promise<{ error? }>
 * @param deps.reopen       (codeId) => Promise<void>
 * @param deps.revokeSessions (userId) => Promise<void>
 */
export function createHandler({ callerId, issue, redeem, setPassword, reopen, revokeSessions, makeCode = newCode, allowedOrigins = [] }) {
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
    try { body = await req.json() } catch { return reply(400, { error: 'Bad request' }) }

    if (body?.action === 'issue') {
      const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
      let admin
      try { admin = token ? await callerId(token) : null } catch { admin = null }
      if (!admin) return reply(401, { error: NOT_ALLOWED })
      const target = typeof body.userId === 'string' ? body.userId : ''
      if (!/^[0-9a-f-]{36}$/i.test(target)) return reply(400, { error: 'Bad request' })
      const code = makeCode()
      try {
        const r = await issue(admin, target, await hashCode(code))
        return reply(200, { code, expiresAt: r.expires_at, username: r.username ?? null, fullName: r.full_name ?? null })
      } catch (e) {
        const msg = e?.message ?? ''
        // the database's own reasons (not an admin, admin account, too many resets, not found)
        if (/Admins only|Admin passwords|Too many password resets|Account not found/.test(msg)) return reply(/Too many/.test(msg) ? 429 : 403, { error: msg })
        return reply(503, { error: UNAVAILABLE })
      }
    }

    if (body?.action === 'redeem') {
      const username = typeof body.username === 'string' ? body.username.trim() : ''
      const code = normaliseCode(body.code)
      const password = typeof body.password === 'string' ? body.password : ''
      if (password.length < 6) return reply(400, { error: WEAK_PASSWORD })
      if (!USERNAME_RE.test(username) || code.length !== CODE_LENGTH || password.length > 72) return reply(400, { error: BAD_CODE })
      let r
      try { r = await redeem(username, await hashCode(code), clientIp(req)) } catch { return reply(503, { error: UNAVAILABLE }) }
      if (!r?.allowed) return reply(429, { error: TOO_MANY })
      if (!r.ok) return reply(400, { error: BAD_CODE })
      let set
      try { set = await setPassword(r.user_id, password) } catch { set = { error: { message: '' } } }
      if (set?.error) {
        try { await reopen(r.code_id) } catch { /* the code simply stays used */ }
        const msg = set.error.message ?? ''
        return /password/i.test(msg) ? reply(400, { error: msg }) : reply(503, { error: UNAVAILABLE })
      }
      try { await revokeSessions(r.user_id) } catch { /* the password is already changed */ }
      return reply(200, { ok: true })
    }

    return reply(400, { error: 'Bad request' })
  }
}
