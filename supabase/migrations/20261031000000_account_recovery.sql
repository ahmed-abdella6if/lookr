-- ════════════════════════════════════════════════════════════════════════════
-- LOOKR · Account recovery for username-only accounts, and a sign-up backstop
--
-- Username-only accounts have no mailbox, so password recovery is admin-assisted:
--   1. An admin issues a one-time reset code for an account (the `password-reset` Edge
--      Function checks the caller's admin role server-side). Only a SHA-256 hash of the
--      code is stored. It expires after 30 minutes, is locked after 5 wrong tries, and
--      issuing a new one revokes the previous one. Admin accounts cannot be reset this way.
--   2. The person enters username + code + new password. Unknown usernames, wrong and
--      expired codes all get the same answer; attempts are rate-limited per IP and username.
--   3. The password is set through Supabase Auth (never stored or shown here) and the
--      account's existing sessions are signed out.
-- Every issued and redeemed code is written to private.admin_audit_log.
-- All functions below are for the Edge Functions (service role) only, except
-- admin_audit_entries(), which admins call to read the log.
-- ════════════════════════════════════════════════════════════════════════════

-- 1 · Sign-up backstop: at most 30 new accounts per hour in total (on top of 5 per IP) --
create or replace function public.username_signup_begin(p_username text, p_ip text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(coalesce(p_username, ''));
  v_ip   text := nullif(btrim(coalesce(p_ip, '')), '');
begin
  if random() < 0.05 then
    delete from private.signup_attempts where attempted_at < now() - interval '1 day';
  end if;
  if (v_ip is not null and (select count(*) from private.signup_attempts
        where ip = v_ip and attempted_at > now() - interval '1 hour') >= 5)
     or (select count(*) from private.signup_attempts where attempted_at > now() - interval '1 hour') >= 30 then
    return jsonb_build_object('allowed', false);
  end if;
  insert into private.signup_attempts (ip) values (v_ip);
  return jsonb_build_object(
    'allowed', true,
    'available', v_name ~ '^[A-Za-z0-9][A-Za-z0-9_.]{1,28}[A-Za-z0-9]$'
      and not private.username_reserved(v_name)
      and not exists (select 1 from public.profiles where lower(username) = lower(v_name))
  );
end $$;

-- 2 · Storage ------------------------------------------------------------------------------
create table if not exists private.password_reset_codes (
  id               bigint generated always as identity primary key,
  user_id          uuid not null references auth.users (id) on delete cascade,
  code_hash        text not null,
  issued_by        uuid references auth.users (id) on delete set null,
  issued_at        timestamptz not null default now(),
  expires_at       timestamptz not null,
  used_at          timestamptz,
  revoked_at       timestamptz,
  failed_attempts  int not null default 0
);
create index if not exists password_reset_codes_user on private.password_reset_codes (user_id, issued_at desc);

create table if not exists private.recovery_attempts (
  id            bigint generated always as identity primary key,
  username_key  text not null,
  ip            text,
  attempted_at  timestamptz not null default now()
);
create index if not exists recovery_attempts_user on private.recovery_attempts (username_key, attempted_at);
create index if not exists recovery_attempts_ip on private.recovery_attempts (ip, attempted_at);

create table if not exists private.admin_audit_log (
  id          bigint generated always as identity primary key,
  actor_id    uuid references auth.users (id) on delete set null,
  action      text not null,
  target_id   uuid references auth.users (id) on delete set null,
  detail      jsonb not null default '{}',
  created_at  timestamptz not null default now()
);
create index if not exists admin_audit_log_time on private.admin_audit_log (created_at desc);

alter table private.password_reset_codes enable row level security;
alter table private.recovery_attempts enable row level security;
alter table private.admin_audit_log enable row level security;
revoke all on private.password_reset_codes, private.recovery_attempts, private.admin_audit_log from public;

-- 3 · Issue a code (admins, through the Edge Function) -----------------------------------
create or replace function public.issue_password_reset_code(p_admin uuid, p_target uuid, p_code_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_target public.profiles;
  v_expires timestamptz := now() + interval '30 minutes';
begin
  if not exists (select 1 from public.profiles where id = p_admin and role = 'admin') then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  select * into v_target from public.profiles where id = p_target;
  if v_target.id is null then
    raise exception 'Account not found' using errcode = 'P0002';
  end if;
  if v_target.role = 'admin' or p_target = p_admin then
    raise exception 'Admin passwords cannot be reset here' using errcode = '42501';
  end if;
  if coalesce(length(p_code_hash), 0) <> 64 then
    raise exception 'Invalid code' using errcode = '22023';
  end if;
  if (select count(*) from private.admin_audit_log
        where actor_id = p_admin and action = 'reset_code_issued' and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'Too many password resets — try again later' using errcode = '54000';
  end if;

  update private.password_reset_codes set revoked_at = now()
   where user_id = p_target and used_at is null and revoked_at is null;
  insert into private.password_reset_codes (user_id, code_hash, issued_by, expires_at)
  values (p_target, p_code_hash, p_admin, v_expires);
  insert into private.admin_audit_log (actor_id, action, target_id, detail)
  values (p_admin, 'reset_code_issued', p_target, jsonb_build_object('expires_at', v_expires));

  return jsonb_build_object('username', v_target.username, 'full_name', v_target.full_name, 'expires_at', v_expires);
end $$;

-- 4 · Redeem a code (anyone, through the Edge Function) ----------------------------------
create or replace function public.redeem_password_reset_code(p_username text, p_code_hash text, p_ip text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_key  text := lower(btrim(coalesce(p_username, '')));
  v_ip   text := nullif(btrim(coalesce(p_ip, '')), '');
  v_user uuid;
  v_code private.password_reset_codes;
begin
  if random() < 0.05 then
    delete from private.recovery_attempts where attempted_at < now() - interval '1 day';
  end if;
  if (select count(*) from private.recovery_attempts where username_key = v_key and attempted_at > now() - interval '15 minutes') >= 5
     or (v_ip is not null and (select count(*) from private.recovery_attempts where ip = v_ip and attempted_at > now() - interval '15 minutes') >= 10) then
    return jsonb_build_object('allowed', false);
  end if;
  insert into private.recovery_attempts (username_key, ip) values (v_key, v_ip);

  select id into v_user from public.profiles where lower(username) = v_key;
  if v_user is null then
    return jsonb_build_object('allowed', true, 'ok', false);
  end if;
  select * into v_code from private.password_reset_codes
   where user_id = v_user and used_at is null and revoked_at is null and expires_at > now() and failed_attempts < 5
   order by issued_at desc limit 1
   for update;
  if v_code.id is null then
    return jsonb_build_object('allowed', true, 'ok', false);
  end if;
  if v_code.code_hash <> coalesce(p_code_hash, '') then
    update private.password_reset_codes set failed_attempts = failed_attempts + 1 where id = v_code.id;
    return jsonb_build_object('allowed', true, 'ok', false);
  end if;

  update private.password_reset_codes set used_at = now() where id = v_code.id;
  insert into private.admin_audit_log (actor_id, action, target_id, detail)
  values (null, 'reset_code_redeemed', v_user, jsonb_build_object('code_id', v_code.id));
  return jsonb_build_object('allowed', true, 'ok', true, 'user_id', v_user, 'code_id', v_code.id);
end $$;

-- the new password was refused by Supabase Auth (e.g. too weak): the code can be used again
create or replace function public.reopen_password_reset_code(p_code bigint)
returns void language sql security definer set search_path = '' as $$
  update private.password_reset_codes set used_at = null where id = p_code and expires_at > now();
  delete from private.admin_audit_log where action = 'reset_code_redeemed' and (detail ->> 'code_id')::bigint = p_code;
$$;

-- after a reset, every existing session of the account is signed out
create or replace function public.revoke_user_sessions(p_user uuid)
returns void language sql security definer set search_path = '' as $$
  delete from auth.sessions where user_id = p_user;
$$;

revoke execute on function public.issue_password_reset_code(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.redeem_password_reset_code(text, text, text) from public, anon, authenticated;
revoke execute on function public.reopen_password_reset_code(bigint) from public, anon, authenticated;
revoke execute on function public.revoke_user_sessions(uuid) from public, anon, authenticated;
grant  execute on function public.issue_password_reset_code(uuid, uuid, text) to service_role;
grant  execute on function public.redeem_password_reset_code(text, text, text) to service_role;
grant  execute on function public.reopen_password_reset_code(bigint) to service_role;
grant  execute on function public.revoke_user_sessions(uuid) to service_role;

-- 5 · The log, for admins in the dashboard (no codes or hashes) --------------------------
create or replace function public.admin_audit_entries(p_limit int default 50)
returns table (created_at timestamptz, action text, actor text, target text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
    select l.created_at, l.action,
           coalesce(a.username, a.full_name, ''),
           coalesce(tg.username, tg.full_name, '')
      from private.admin_audit_log l
      left join public.profiles a on a.id = l.actor_id
      left join public.profiles tg on tg.id = l.target_id
     order by l.created_at desc
     limit greatest(1, least(coalesce(p_limit, 50), 200));
end $$;
revoke execute on function public.admin_audit_entries(int) from public, anon;
grant  execute on function public.admin_audit_entries(int) to authenticated;
