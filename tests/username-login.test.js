// The username-login Edge Function handler (the same file the function deploys) and the
// sign-in field's email/username detection.
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { INVALID, TOO_MANY, UNAVAILABLE, USERNAME_RE as FN_RE, createHandler } from '../supabase/functions/username-login/handler.js'
import { USERNAME_RE, identifierError, isEmailIdentifier } from '../src/lib/username.js'

const SESSION = { access_token: 'at', refresh_token: 'rt', expires_in: 3600, expires_at: 9, token_type: 'bearer', user: { email: 'mona@lookr.test' } }
const users = { 'mona.style': { email: 'mona@lookr.test', password: 'correct-horse' } }

function setup(over = {}) {
  const calls = { lookup: [], signIn: [], succeeded: [] }
  const handler = createHandler({
    lookup: vi.fn(async (u, ip) => { calls.lookup.push([u, ip]); return { allowed: true, email: users[u.toLowerCase()]?.email ?? null } }),
    signIn: vi.fn(async (email, password, ip) => {
      calls.signIn.push([email, ip])
      const ok = Object.values(users).some((x) => x.email === email && x.password === password)
      return ok ? { session: SESSION, error: null } : { session: null, error: { status: 400, message: 'Invalid login credentials' } }
    }),
    succeeded: vi.fn(async (u) => { calls.succeeded.push(u) }),
    delay: async () => {},
    ...over,
  })
  return { handler, calls }
}
const post = (body, headers = {}) => new Request('https://fn.test/username-login', {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.7, 10.0.0.1', ...headers },
  body: JSON.stringify(body),
})
const json = async (res) => ({ status: res.status, body: await res.json() })

describe('username-login handler', () => {
  it('signs in with the right username (any case) and password, returning only tokens', async () => {
    const { handler, calls } = setup()
    const { status, body } = await json(await handler(post({ username: 'MONA.style', password: 'correct-horse' })))
    expect(status).toBe(200)
    expect(body).toEqual({ session: { access_token: 'at', refresh_token: 'rt', expires_in: 3600, expires_at: 9, token_type: 'bearer' } })
    expect(JSON.stringify(body)).not.toContain('mona@lookr.test') // the email never reaches the browser
    expect(calls.lookup[0]).toEqual(['MONA.style', '203.0.113.7']) // the client's forwarded IP is rate-limited
    expect(calls.succeeded).toEqual(['MONA.style'])
  })

  it('unknown username and wrong password get the identical response (no enumeration)', async () => {
    const { handler, calls } = setup()
    const unknown = await json(await handler(post({ username: 'nobody', password: 'x1234567' })))
    const wrong = await json(await handler(post({ username: 'mona.style', password: 'wrong-pass' })))
    expect(unknown).toEqual({ status: 400, body: { error: INVALID } })
    expect(wrong).toEqual(unknown)
    expect(calls.signIn).toHaveLength(1) // only the real account reached Supabase Auth
    expect(calls.succeeded).toEqual([])
  })

  it('rate limited → 429 without trying the password', async () => {
    const { handler, calls } = setup({ lookup: async () => ({ allowed: false }) })
    expect(await json(await handler(post({ username: 'mona.style', password: 'correct-horse' })))).toEqual({ status: 429, body: { error: TOO_MANY } })
    expect(calls.signIn).toEqual([])
  })

  it("Supabase Auth's own rate limit is passed on as 429", async () => {
    const { handler } = setup({ signIn: async () => ({ session: null, error: { status: 429, message: 'Request rate limit reached' } }) })
    expect((await handler(post({ username: 'mona.style', password: 'correct-horse' }))).status).toBe(429)
  })

  it('malformed input is rejected before any lookup', async () => {
    const { handler, calls } = setup()
    for (const body of [{}, { username: 'mona.style' }, { username: 'mona@lookr.test', password: 'x' }, { username: 'a', password: 'x' }, { username: 'mona.style', password: 'x'.repeat(73) }, { username: 5, password: 'x' }]) {
      expect(await json(await handler(post(body)))).toEqual({ status: 400, body: { error: INVALID } })
    }
    expect((await handler(new Request('https://fn.test', { method: 'POST', body: 'not json' }))).status).toBe(400)
    expect(calls.lookup).toEqual([])
  })

  it('only POST (and the CORS preflight) are accepted', async () => {
    const { handler } = setup()
    expect((await handler(new Request('https://fn.test', { method: 'GET' }))).status).toBe(405)
    const pre = await handler(new Request('https://fn.test', { method: 'OPTIONS', headers: { origin: 'https://lookr.example' } }))
    expect(pre.status).toBe(200)
    expect(pre.headers.get('access-control-allow-origin')).toBe('*')
  })

  it('restricts CORS to ALLOWED_ORIGINS when configured', async () => {
    const { handler } = setup({ allowedOrigins: ['https://lookr.example'] })
    const ok = await handler(post({ username: 'nobody', password: 'x1234567' }, { origin: 'https://lookr.example' }))
    const other = await handler(post({ username: 'nobody', password: 'x1234567' }, { origin: 'https://evil.example' }))
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://lookr.example')
    expect(other.headers.get('access-control-allow-origin')).toBe('https://lookr.example')
  })

  it('database or auth outages fail closed with a generic message', async () => {
    const down = setup({ lookup: async () => { throw new Error('connection refused') } })
    expect(await json(await down.handler(post({ username: 'mona.style', password: 'correct-horse' })))).toEqual({ status: 503, body: { error: UNAVAILABLE } })
    const authDown = setup({ signIn: async () => { throw new Error('boom') } })
    expect((await authDown.handler(post({ username: 'mona.style', password: 'correct-horse' }))).status).toBe(503)
  })

  it('responses are never cached', async () => {
    const { handler } = setup()
    expect((await handler(post({ username: 'mona.style', password: 'correct-horse' }))).headers.get('cache-control')).toBe('no-store')
  })
})

describe('sign-in field', () => {
  it('the browser, the function and the database use the same username rule', () => {
    expect(String(USERNAME_RE)).toBe(String(FN_RE))
    const sql = readFileSync(new URL('../supabase/migrations/20261029000000_usernames.sql', import.meta.url), 'utf8')
    expect(sql).toContain(`'${USERNAME_RE.source}'`)
  })

  it('"@" means email, anything else is a username', () => {
    expect(isEmailIdentifier('mona@lookr.test')).toBe(true)
    expect(isEmailIdentifier('mona.style')).toBe(false)
    expect(identifierError('mona@lookr.test')).toBeNull()
    expect(identifierError('Mona.Style')).toBeNull()
    expect(identifierError('mona@')).toBe('validation.email')
    expect(identifierError('a')).toBe('validation.identifier')
    expect(identifierError('  ')).toBe('validation.identifier')
  })
})
