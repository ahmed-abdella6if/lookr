// The password-reset Edge Function handler (the same file the function deploys).
import { describe, expect, it } from 'vitest'
import { BAD_CODE, CODE_ALPHABET, TOO_MANY, WEAK_PASSWORD, createHandler, hashCode, newCode, normaliseCode } from '../supabase/functions/password-reset/handler.js'

const ADMIN = '00000000-0000-0000-0000-00000000aaaa'
const TARGET = '00000000-0000-0000-0000-00000000bbbb'

function setup(over = {}) {
  const calls = { issued: [], redeemed: [], passwords: [], reopened: [], revoked: [] }
  const codes = new Map() // hash → user
  const handler = createHandler({
    callerId: async (token) => (token === 'admin-token' ? ADMIN : token === 'user-token' ? TARGET : null),
    issue: async (adminId, targetId, hash) => {
      if (adminId !== ADMIN) throw new Error('Admins only')
      calls.issued.push({ adminId, targetId, hash }); codes.set(hash, targetId)
      return { username: 'sara_k', full_name: 'Sara', expires_at: '2026-10-24T12:30:00Z' }
    },
    redeem: async (username, hash, ip) => {
      calls.redeemed.push({ username, hash, ip })
      const user = username.toLowerCase() === 'sara_k' ? codes.get(hash) : null
      return user ? { allowed: true, ok: true, user_id: user, code_id: 7 } : { allowed: true, ok: false }
    },
    setPassword: async (userId, password) => { calls.passwords.push({ userId, password }); return {} },
    reopen: async (id) => { calls.reopened.push(id) },
    revokeSessions: async (id) => { calls.revoked.push(id) },
    makeCode: () => 'ABCDE-FGH23',
    ...over,
  })
  return { handler, calls }
}
const post = (body, token) => new Request('https://fn.test/password-reset', {
  method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.5', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body),
})
const json = async (res) => ({ status: res.status, body: await res.json() })

describe('codes', () => {
  it('are 10 characters from an unambiguous alphabet, shown as XXXXX-XXXXX', () => {
    for (let i = 0; i < 200; i++) {
      const c = newCode()
      expect(c).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/)
      expect([...normaliseCode(c)].every((ch) => CODE_ALPHABET.includes(ch))).toBe(true)
    }
    expect(new Set(Array.from({ length: 500 }, () => newCode())).size).toBe(500)
  })
  it('are compared without case or dashes, and only their SHA-256 hash is stored', async () => {
    expect(await hashCode('abcde-fgh23')).toBe(await hashCode('ABCDEFGH23'))
    expect(await hashCode('ABCDE-FGH23')).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('issuing (admins only)', () => {
  it('an admin gets the code once; the server stores only its hash', async () => {
    const { handler, calls } = setup()
    const { status, body } = await json(await handler(post({ action: 'issue', userId: TARGET }, 'admin-token')))
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 'ABCDE-FGH23', username: 'sara_k' })
    expect(calls.issued[0].hash).toBe(await hashCode('ABCDE-FGH23'))
    expect(JSON.stringify(calls.issued)).not.toContain('ABCDE')
    expect(body).not.toHaveProperty('password')
  })
  it('no token, a bad token, or a non-admin is refused', async () => {
    const { handler, calls } = setup()
    expect((await handler(post({ action: 'issue', userId: TARGET }))).status).toBe(401)
    expect((await handler(post({ action: 'issue', userId: TARGET }, 'forged')))).toHaveProperty('status', 401)
    const r = await json(await handler(post({ action: 'issue', userId: TARGET }, 'user-token')))
    expect(r).toEqual({ status: 403, body: { error: 'Admins only' } })
    expect(calls.issued).toEqual([])
  })
  it("passes on the database's refusals (admin accounts, too many resets)", async () => {
    const blocked = setup({ issue: async () => { throw new Error('Admin passwords cannot be reset here') } })
    expect(await json(await blocked.handler(post({ action: 'issue', userId: TARGET }, 'admin-token')))).toEqual({ status: 403, body: { error: 'Admin passwords cannot be reset here' } })
    const busy = setup({ issue: async () => { throw new Error('Too many password resets — try again later') } })
    expect((await busy.handler(post({ action: 'issue', userId: TARGET }, 'admin-token'))).status).toBe(429)
  })
})

describe('redeeming', () => {
  it('the right username + code sets the password and signs out old sessions', async () => {
    const { handler, calls } = setup()
    await handler(post({ action: 'issue', userId: TARGET }, 'admin-token'))
    const r = await json(await handler(post({ action: 'redeem', username: 'Sara_K', code: 'abcde fgh23', password: 'brand-new-pass' })))
    expect(r).toEqual({ status: 200, body: { ok: true } })
    expect(calls.passwords).toEqual([{ userId: TARGET, password: 'brand-new-pass' }])
    expect(calls.revoked).toEqual([TARGET])
    expect(calls.redeemed[0].ip).toBe('203.0.113.5')
  })
  it('unknown username, wrong code and no code get the same answer (no enumeration)', async () => {
    const { handler, calls } = setup()
    await handler(post({ action: 'issue', userId: TARGET }, 'admin-token'))
    const unknown = await json(await handler(post({ action: 'redeem', username: 'nobody', code: 'ABCDE-FGH23', password: 'brand-new-pass' })))
    const wrong = await json(await handler(post({ action: 'redeem', username: 'sara_k', code: 'ZZZZZ-ZZZZZ', password: 'brand-new-pass' })))
    expect(unknown).toEqual({ status: 400, body: { error: BAD_CODE } })
    expect(wrong).toEqual(unknown)
    expect(calls.passwords).toEqual([])
  })
  it('rate limited → 429', async () => {
    const { handler } = setup({ redeem: async () => ({ allowed: false }) })
    expect(await json(await handler(post({ action: 'redeem', username: 'sara_k', code: 'ABCDE-FGH23', password: 'brand-new-pass' })))).toEqual({ status: 429, body: { error: TOO_MANY } })
  })
  it('a short password is refused before the code is used', async () => {
    const { handler, calls } = setup()
    expect((await json(await handler(post({ action: 'redeem', username: 'sara_k', code: 'ABCDE-FGH23', password: '123' })))).body.error).toBe(WEAK_PASSWORD)
    expect(calls.redeemed).toEqual([])
  })
  it('if Supabase refuses the new password, the code can be used again', async () => {
    const { handler, calls } = setup({ setPassword: async () => ({ error: { message: 'Password is known to be weak and easy to guess' } }) })
    await handler(post({ action: 'issue', userId: TARGET }, 'admin-token'))
    const r = await json(await handler(post({ action: 'redeem', username: 'sara_k', code: 'ABCDE-FGH23', password: 'password' })))
    expect(r.status).toBe(400)
    expect(r.body.error).toMatch(/weak/)
    expect(calls.reopened).toEqual([7])
    expect(calls.revoked).toEqual([])
  })
})
