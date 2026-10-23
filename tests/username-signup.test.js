// The username-signup Edge Function handler (the same file the function deploys).
import { describe, expect, it } from 'vitest'
import { INTERNAL_EMAIL_DOMAIN, INVALID, TAKEN, TOO_MANY, UNAVAILABLE, WEAK_PASSWORD, createHandler } from '../supabase/functions/username-signup/handler.js'
import { INTERNAL_EMAIL_DOMAIN as APP_DOMAIN, isInternalEmail } from '../src/lib/username.js'

const SESSION = { access_token: 'at', refresh_token: 'rt', expires_in: 3600, expires_at: 9, token_type: 'bearer' }

function setup(over = {}) {
  const taken = new Set(['mona.style'])
  const calls = { created: [], deleted: [], checked: [] }
  let n = 0
  const handler = createHandler({
    check: async (u, ip) => { calls.checked.push([u, ip]); return { allowed: true, available: !taken.has(u.toLowerCase()) } },
    createUser: async (u) => { calls.created.push(u); return { id: `user-${++n}` } },
    usernameOf: async () => calls.created.at(-1)?.username ?? null,
    deleteUser: async (id) => { calls.deleted.push(id) },
    signIn: async () => ({ session: SESSION, error: null }),
    newEmail: () => `random-${n}@${INTERNAL_EMAIL_DOMAIN}`,
    ...over,
  })
  return { handler, calls }
}
const post = (body) => new Request('https://fn.test/username-signup', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9' }, body: JSON.stringify(body) })
const json = async (res) => ({ status: res.status, body: await res.json() })
const ok = { username: 'Sara.K', password: 'long-enough', fullName: 'Sara Kamal' }

describe('username-signup', () => {
  it('creates a confirmed account with an internal address and returns only the session', async () => {
    const { handler, calls } = setup()
    const { status, body } = await json(await handler(post(ok)))
    expect(status).toBe(200)
    expect(body).toEqual({ session: SESSION })
    const created = calls.created[0]
    expect(created).toMatchObject({ username: 'Sara.K', fullName: 'Sara Kamal', password: 'long-enough' })
    expect(created.email.endsWith(`@${INTERNAL_EMAIL_DOMAIN}`)).toBe(true) // never a real mailbox
    expect(JSON.stringify(body)).not.toContain(INTERNAL_EMAIL_DOMAIN)
    expect(calls.checked[0]).toEqual(['Sara.K', '203.0.113.9'])
  })

  it('a taken username (any case) is refused before anything is created', async () => {
    const { handler, calls } = setup()
    expect(await json(await handler(post({ ...ok, username: 'MONA.Style' })))).toEqual({ status: 409, body: { error: TAKEN } })
    expect(calls.created).toEqual([])
  })

  it('if the name was taken at the same moment, the new account is removed again', async () => {
    const { handler, calls } = setup({ usernameOf: async () => null }) // the profile did not get the name
    expect(await json(await handler(post(ok)))).toEqual({ status: 409, body: { error: TAKEN } })
    expect(calls.deleted).toEqual(['user-1'])
  })

  it('rate limited → 429, nothing created', async () => {
    const { handler, calls } = setup({ check: async () => ({ allowed: false }) })
    expect(await json(await handler(post(ok)))).toEqual({ status: 429, body: { error: TOO_MANY } })
    expect(calls.created).toEqual([])
  })

  it('validates input before touching the database', async () => {
    const { handler, calls } = setup()
    for (const bad of [{ ...ok, username: 'a' }, { ...ok, username: 'sara@mail.com' }, { ...ok, fullName: 'S' }, { ...ok, password: 'x'.repeat(73) }, {}]) {
      expect((await json(await handler(post(bad)))).body.error).toBe(INVALID)
    }
    expect((await json(await handler(post({ ...ok, password: '12345' })))).body.error).toBe(WEAK_PASSWORD)
    expect(calls.checked).toEqual([])
  })

  it("passes on Supabase's password rules; other failures are generic", async () => {
    const weak = setup({ createUser: async () => ({ error: { message: 'Password is known to be weak and easy to guess' } }) })
    expect((await json(await weak.handler(post(ok)))).body.error).toMatch(/weak/)
    const down = setup({ check: async () => { throw new Error('db down') } })
    expect(await json(await down.handler(post(ok)))).toEqual({ status: 503, body: { error: UNAVAILABLE } })
  })

  it('only POST and the CORS preflight are accepted', async () => {
    const { handler } = setup()
    expect((await handler(new Request('https://fn.test', { method: 'GET' }))).status).toBe(405)
    expect((await handler(new Request('https://fn.test', { method: 'OPTIONS' }))).status).toBe(200)
  })

  it('the app recognises the internal address and never shows it', () => {
    expect(APP_DOMAIN).toBe(INTERNAL_EMAIL_DOMAIN)
    expect(isInternalEmail(`abc@${INTERNAL_EMAIL_DOMAIN}`)).toBe(true)
    expect(isInternalEmail('owner@brand.com')).toBe(false)
  })
})
