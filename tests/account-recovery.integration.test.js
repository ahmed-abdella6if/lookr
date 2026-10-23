// Admin-assisted password reset, database side (real migrations in PGlite).
import { createHash } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { createDb } from './helpers/pglite.js'

const ADMIN = '00000000-0000-0000-0000-0000000000f1'
const ADMIN2 = '00000000-0000-0000-0000-0000000000f2'
const SARA = '00000000-0000-0000-0000-0000000000f3'
const OWNER = '00000000-0000-0000-0000-0000000000f4'
const sha = (code) => createHash('sha256').update(code.toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex')
let t

beforeAll(async () => {
  t = await createDb()
  await t.db.exec(`
    insert into auth.users (id, email, raw_user_meta_data) values
      ('${ADMIN}', 'admin@lookr.test', '{}'), ('${ADMIN2}', 'admin2@lookr.test', '{}'),
      ('${SARA}', 'x1@accounts.lookr.invalid', '{"username":"sara_k"}'), ('${OWNER}', 'x2@accounts.lookr.invalid', '{"username":"owner.one"}');
    update public.profiles set role = 'admin' where id in ('${ADMIN}', '${ADMIN2}');
    insert into auth.sessions (user_id) values ('${SARA}'), ('${SARA}'), ('${OWNER}');`)
}, 60000)

const svc = (sql, params) => t.as('service_role', null, () => t.rows(sql, params))
const issue = async (admin, target, code) => (await svc('select public.issue_password_reset_code($1, $2, $3) as r', [admin, target, sha(code)]))[0].r
const redeem = async (username, code, ip = '10.0.0.1') => (await svc('select public.redeem_password_reset_code($1, $2, $3) as r', [username, sha(code), ip]))[0].r
const clearAttempts = () => t.db.exec('delete from private.recovery_attempts')

describe('issuing a code', () => {
  it('only an admin can issue, and only for a non-admin account', async () => {
    await expect(issue(SARA, OWNER, 'AAAAA-BBBBB')).rejects.toThrow(/Admins only/)
    await expect(issue(ADMIN, ADMIN2, 'AAAAA-BBBBB')).rejects.toThrow(/Admin passwords cannot be reset here/)
    await expect(issue(ADMIN, ADMIN, 'AAAAA-BBBBB')).rejects.toThrow(/Admin passwords cannot be reset here/)
    const r = await issue(ADMIN, SARA, 'AAAAA-BBBBB')
    expect(r.username).toBe('sara_k')
  })
  it('stores only the hash, and logs who issued it for whom', async () => {
    const rows = await t.rows('select code_hash, issued_by, expires_at > now() + interval \'29 minutes\' as fresh from private.password_reset_codes where user_id = $1', [SARA])
    expect(rows[0]).toMatchObject({ code_hash: sha('AAAAA-BBBBB'), issued_by: ADMIN, fresh: true })
    expect(JSON.stringify(rows)).not.toContain('AAAAA')
    const log = await t.rows(`select actor_id, target_id from private.admin_audit_log where action = 'reset_code_issued'`)
    expect(log).toContainEqual({ actor_id: ADMIN, target_id: SARA })
  })
  it('browsers cannot call any of the recovery functions or read the tables', async () => {
    for (const role of [['anon', null], ['authenticated', SARA], ['authenticated', ADMIN]]) {
      await t.as(role[0], role[1], async () => {
        await expect(t.rows(`select public.issue_password_reset_code($1, $2, 'x')`, [ADMIN, SARA])).rejects.toThrow(/permission denied/)
        await expect(t.rows(`select public.redeem_password_reset_code('sara_k', 'x', null)`)).rejects.toThrow(/permission denied/)
        await expect(t.rows(`select public.revoke_user_sessions($1)`, [SARA])).rejects.toThrow(/permission denied/)
        await expect(t.rows('select * from private.password_reset_codes')).rejects.toThrow(/permission denied/)
      })
    }
  })
})

describe('redeeming a code', () => {
  it('unknown username, wrong code and no code all answer the same', async () => {
    await clearAttempts()
    expect(await redeem('nobody', 'AAAAA-BBBBB')).toEqual({ allowed: true, ok: false })
    expect(await redeem('owner.one', 'AAAAA-BBBBB')).toEqual({ allowed: true, ok: false }) // has no code
    expect(await redeem('sara_k', 'ZZZZZ-ZZZZZ')).toEqual({ allowed: true, ok: false })
  })
  it('the right code works once (any letter case of the username), and is logged', async () => {
    await clearAttempts()
    const r = await redeem('SARA_K', 'aaaaa-bbbbb')
    expect(r).toMatchObject({ allowed: true, ok: true, user_id: SARA })
    expect(await redeem('sara_k', 'AAAAA-BBBBB')).toEqual({ allowed: true, ok: false }) // already used
    expect(await t.rows(`select 1 from private.admin_audit_log where action = 'reset_code_redeemed' and target_id = $1`, [SARA])).toHaveLength(1)
  })
  it('a refused password reopens the code', async () => {
    await clearAttempts()
    await issue(ADMIN, SARA, 'CCCCC-DDDDD')
    const r = await redeem('sara_k', 'CCCCC-DDDDD')
    await svc('select public.reopen_password_reset_code($1)', [r.code_id])
    await clearAttempts()
    expect((await redeem('sara_k', 'CCCCC-DDDDD')).ok).toBe(true)
  })
  it('issuing a new code revokes the previous one', async () => {
    await clearAttempts()
    await issue(ADMIN, SARA, 'EEEEE-FFFFF')
    await issue(ADMIN, SARA, 'GGGGG-HHHHH')
    expect((await redeem('sara_k', 'EEEEE-FFFFF')).ok).toBe(false)
    expect((await redeem('sara_k', 'GGGGG-HHHHH')).ok).toBe(true)
  })
  it('a code is locked after 5 wrong tries, and expired codes never work', async () => {
    await clearAttempts()
    await issue(ADMIN, OWNER, 'JJJJJ-KKKKK')
    for (let i = 0; i < 5; i++) { await redeem('owner.one', `WRONG-${i}AAAA`, `10.9.0.${i}`); await clearAttempts() }
    expect((await redeem('owner.one', 'JJJJJ-KKKKK')).ok).toBe(false)
    await issue(ADMIN, OWNER, 'MMMMM-NNNNN')
    await t.db.exec(`update private.password_reset_codes set expires_at = now() - interval '1 minute' where user_id = '${OWNER}' and used_at is null and revoked_at is null`)
    await clearAttempts()
    expect((await redeem('owner.one', 'MMMMM-NNNNN')).ok).toBe(false)
  })
  it('rate limits 5 tries per username and 10 per IP in 15 minutes', async () => {
    await clearAttempts()
    for (let i = 0; i < 5; i++) expect((await redeem('sara_k', 'ZZZZZ-ZZZZZ', `10.1.0.${i}`)).allowed).toBe(true)
    expect(await redeem('sara_k', 'ZZZZZ-ZZZZZ', '10.1.0.9')).toEqual({ allowed: false })
    await clearAttempts()
    for (let i = 0; i < 10; i++) expect((await redeem(`guess${i}`, 'ZZZZZ-ZZZZZ', '10.2.2.2')).allowed).toBe(true)
    expect((await redeem('other', 'ZZZZZ-ZZZZZ', '10.2.2.2')).allowed).toBe(false)
  })
  it('after a reset the account\'s sessions are signed out', async () => {
    await svc('select public.revoke_user_sessions($1)', [SARA])
    expect(await t.rows('select user_id from auth.sessions')).toEqual([{ user_id: OWNER }])
  })
})

describe('admin log in the dashboard', () => {
  it('admins can read it (names only, no codes); others cannot', async () => {
    const rows = await t.as('authenticated', ADMIN, () => t.rows('select * from public.admin_audit_entries(10)'))
    expect(rows.some((r) => r.action === 'reset_code_issued' && r.target === 'sara_k')).toBe(true)
    expect(JSON.stringify(rows)).not.toMatch(/[0-9a-f]{64}/)
    await t.as('authenticated', SARA, () => expect(t.rows('select * from public.admin_audit_entries(10)')).rejects.toThrow(/Admins only/))
  })
})

describe('sign-up backstop', () => {
  it('stops after 30 new accounts per hour in total, whatever the IP', async () => {
    await t.db.exec(`insert into private.signup_attempts (ip) select '10.50.0.' || g from generate_series(1, 30) g`)
    const r = (await svc(`select public.username_signup_begin('fresh_name', '10.99.0.1') as r`))[0].r
    expect(r).toEqual({ allowed: false })
  })
})
