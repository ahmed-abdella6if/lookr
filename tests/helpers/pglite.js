// Spins up an in-memory Postgres (PGlite) with the Supabase pieces the migrations
// rely on (auth.uid(), storage, anon/authenticated roles), then applies every
// migration in order plus the seed — the same files deployed to Supabase.

import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const supabaseDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'supabase')

export async function createDb() {
  const db = new PGlite()
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin;
    create schema auth; create schema storage;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
    create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql immutable as $$
      select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
    grant usage on schema public, auth, storage to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on sequences to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
    grant all on storage.objects to anon, authenticated;
  `)
  const migrations = readdirSync(join(supabaseDir, 'migrations')).filter((f) => f.endsWith('.sql')).sort()
  for (const f of migrations) await db.exec(readFileSync(join(supabaseDir, 'migrations', f), 'utf8'))
  await db.exec(readFileSync(join(supabaseDir, 'seed.sql'), 'utf8'))

  const rows = async (sql, params) => (await db.query(sql, params)).rows
  /** Run `fn` as a Supabase role (anon / authenticated) with an optional user id. */
  const as = async (role, uid, fn) => {
    await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`)
    try { return await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`) }
  }
  return { db, rows, as, migrations }
}
