// Username sign-in, database side: unique case-insensitive usernames, no lookup for
// browsers, rate limiting, sign-up never fails or leaks. Real migrations in PGlite.
import { beforeAll, describe, expect, it } from 'vitest'
import { createDb } from './helpers/pglite.js'

const ADMIN = '00000000-0000-0000-0000-0000000000d1'
const MONA = '00000000-0000-0000-0000-0000000000d2'
const SARA = '00000000-0000-0000-0000-0000000000d3'
let t

beforeAll(async () => {
  t = await createDb()
  await t.db.exec(`
    insert into auth.users (id, email) values ('${ADMIN}', 'admin@lookr.test'), ('${MONA}', 'mona@lookr.test'), ('${SARA}', 'sara@lookr.test');
    update public.profiles set role = 'admin' where id = '${ADMIN}';`)
}, 60000)

const asUser = (uid, fn) => t.as('authenticated', uid, fn)
const setName = (uid, name) => asUser(uid, () => t.rows('update public.profiles set username = $2 where id = $1', [uid, name]))
const begin = (name, ip = '10.0.0.1') => t.as('service_role', null, async () => (await t.rows('select public.username_login_begin($1, $2) as r', [name, ip]))[0].r)

describe('choosing a username', () => {
  it('a user can set their own username; it is unique regardless of letter case', async () => {
    await setName(MONA, 'Mona.Style')
    await expect(setName(SARA, 'mona.style')).rejects.toThrow(/profiles_username_lower/)
    await expect(setName(SARA, 'MONA.STYLE')).rejects.toThrow(/profiles_username_lower/)
  })

  it('format is enforced in the database (no @, no spaces, 3–30 characters)', async () => {
    for (const bad of ['ab', 'sara@lookr', 'sara lookr', '.sara', 'sara_', 'x'.repeat(31), 'سارة']) {
      await expect(setName(SARA, bad)).rejects.toThrow(/profiles_username_format/)
    }
    await setName(SARA, 'sara_k')
  })

  it('reserved names are refused for users but an admin can assign them', async () => {
    await expect(setName(SARA, 'Admin')).rejects.toThrow(/not available/)
    await expect(setName(SARA, 'lookr')).rejects.toThrow(/not available/)
    await asUser(ADMIN, () => t.rows(`update public.profiles set username = 'lookr' where id = $1`, [ADMIN]))
  })

  it('an empty username clears it (email sign-in keeps working)', async () => {
    await setName(SARA, '   ')
    expect((await t.rows('select username from public.profiles where id = $1', [SARA]))[0].username).toBeNull()
    await setName(SARA, 'sara_k')
  })

  it("a user cannot set or read someone else's username", async () => {
    await asUser(SARA, async () => {
      expect((await t.db.query(`update public.profiles set username = 'stolen' where id = $1`, [MONA])).affectedRows).toBe(0)
      expect(await t.rows('select username from public.profiles where id = $1', [MONA])).toEqual([])
    })
    expect((await t.rows('select username from public.profiles where id = $1', [MONA]))[0].username).toBe('Mona.Style')
  })
})

describe('sign-up with a username', () => {
  it('a free username from sign-up metadata is saved', async () => {
    await t.db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000e1', 'new1@lookr.test', '{"full_name":"New One","username":"New.One"}')`)
    expect((await t.rows(`select username from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'`))[0].username).toBe('New.One')
  })

  it('a taken, reserved or malformed username does not block sign-up; it is just left empty', async () => {
    let n = 2
    for (const name of ['MONA.STYLE', 'admin', 'bad name']) {
      const id = `00000000-0000-0000-0000-0000000000e${n++}`
      await t.db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${id}', 'new${n}@lookr.test', '{"username":"${name}"}')`)
      expect((await t.rows('select username from public.profiles where id = $1', [id]))[0]).toEqual({ username: null })
    }
  })
})

describe('username lookup (Edge Function only)', () => {
  it('browsers (anon or signed in) cannot call the lookup or read attempts', async () => {
    await t.as('anon', null, () => expect(t.rows(`select public.username_login_begin('Mona.Style', null)`)).rejects.toThrow(/permission denied/))
    await asUser(SARA, () => expect(t.rows(`select public.username_login_begin('Mona.Style', null)`)).rejects.toThrow(/permission denied/))
    await asUser(SARA, () => expect(t.rows(`select public.username_login_succeeded('Mona.Style')`)).rejects.toThrow(/permission denied/))
    await t.as('anon', null, () => expect(t.rows('select * from private.login_attempts')).rejects.toThrow(/permission denied/))
  })

  it('resolves the auth email case-insensitively, never the editable profile email', async () => {
    await asUser(MONA, () => t.rows(`update public.profiles set email = 'someone-else@lookr.test' where id = $1`, [MONA]))
    expect(await begin('mona.STYLE', '10.0.0.2')).toEqual({ allowed: true, email: 'mona@lookr.test' })
  })

  it('an unknown username gives no email (the function answers like a wrong password)', async () => {
    expect(await begin('nobody.here', '10.0.0.3')).toEqual({ allowed: true, email: null })
  })

  it('rate limits 5 attempts per username in 15 minutes, across IPs; success clears it', async () => {
    await t.db.exec('delete from private.login_attempts')
    for (let i = 0; i < 5; i++) expect((await begin('sara_k', `10.1.0.${i}`)).allowed).toBe(true)
    expect(await begin('SARA_K', '10.1.0.9')).toEqual({ allowed: false }) // no email when limited
    await t.as('service_role', null, () => t.rows(`select public.username_login_succeeded('sara_k')`))
    expect((await begin('sara_k', '10.1.0.9')).allowed).toBe(true)
  })

  it('rate limits 20 attempts per IP in 15 minutes, across usernames', async () => {
    await t.db.exec('delete from private.login_attempts')
    for (let i = 0; i < 20; i++) expect((await begin(`guess${i}`, '10.9.9.9')).allowed).toBe(true)
    expect((await begin('guess99', '10.9.9.9')).allowed).toBe(false)
    expect((await begin('guess99', '10.9.9.8')).allowed).toBe(true)
  })

  it('old attempts stop counting after 15 minutes', async () => {
    await t.db.exec(`delete from private.login_attempts;
      insert into private.login_attempts (username_key, ip, attempted_at) select 'mona.style', '10.2.0.1', now() - interval '16 minutes' from generate_series(1, 10);`)
    expect((await begin('Mona.Style', '10.2.0.1')).allowed).toBe(true)
  })
})

describe('username sign-up check (Edge Function only)', () => {
  const check = (name, ip = '10.5.0.1') => t.as('service_role', null, async () => (await t.rows('select public.username_signup_begin($1, $2) as r', [name, ip]))[0].r)

  it('browsers cannot call it', async () => {
    await t.as('anon', null, () => expect(t.rows(`select public.username_signup_begin('x_y', null)`)).rejects.toThrow(/permission denied/))
    await asUser(SARA, () => expect(t.rows(`select public.username_signup_begin('x_y', null)`)).rejects.toThrow(/permission denied/))
  })
  it('says whether a username is free (case-insensitive, format and reserved names)', async () => {
    expect(await check('brand.new', '10.6.0.1')).toEqual({ allowed: true, available: true })
    expect((await check('MONA.STYLE', '10.6.0.2')).available).toBe(false)
    expect((await check('admin', '10.6.0.3')).available).toBe(false)
    expect((await check('bad name', '10.6.0.4')).available).toBe(false)
  })
  it('allows 5 sign-ups per IP address per hour', async () => {
    for (let i = 0; i < 5; i++) expect((await check(`n${i}_user`, '10.7.7.7')).allowed).toBe(true)
    expect(await check('n9_user', '10.7.7.7')).toEqual({ allowed: false })
    expect((await check('n9_user', '10.7.7.8')).allowed).toBe(true)
  })
})
