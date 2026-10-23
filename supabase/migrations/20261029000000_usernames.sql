-- ════════════════════════════════════════════════════════════════════════════
-- LOOKR · Username sign-in
--
-- Supabase Auth signs in by email (or phone), not by username. So:
--   • profiles.username is an optional, case-insensitively unique handle.
--   • The browser never sees which email a username belongs to. The `username-login`
--     Edge Function (service role, server-side) calls username_login_begin() to rate-limit
--     the attempt and resolve the email, then signs in through Supabase Auth itself and
--     returns only the session. Passwords are checked by Supabase Auth (bcrypt), never here.
--   • Email sign-in, sign-up and password recovery are unchanged; accounts without a
--     username (including the existing admins) keep signing in by email.
-- ════════════════════════════════════════════════════════════════════════════

-- 1 · The username ------------------------------------------------------------------------
alter table public.profiles add column if not exists username text;

-- 3–30 characters: letters, digits, dot, underscore; starts and ends with a letter or digit.
-- No "@", so a username can never be mistaken for an email on the sign-in form.
alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles add constraint profiles_username_format
  check (username is null or username ~ '^[A-Za-z0-9][A-Za-z0-9_.]{1,28}[A-Za-z0-9]$');

create unique index if not exists profiles_username_lower on public.profiles (lower(username));

create or replace function private.username_reserved(p text)
returns boolean language sql immutable set search_path = '' as $$
  select lower(coalesce(p, '')) = any (array[
    'admin', 'administrator', 'root', 'system', 'lookr', 'support', 'help', 'staff', 'moderator',
    'owner', 'security', 'api', 'login', 'signin', 'signup', 'account', 'null', 'undefined'
  ])
$$;

-- Reserved names can only be given out by an admin. Empty input clears the username.
create or replace function private.guard_username()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.username := nullif(btrim(coalesce(new.username, '')), '');
  if new.username is not null
     and (tg_op = 'INSERT' or new.username is distinct from old.username)
     and private.username_reserved(new.username)
     and not private.is_admin() then
    raise exception 'This username is not available' using errcode = '22023';
  end if;
  return new;
end $$;

drop trigger if exists profiles_username_guard on public.profiles;
create trigger profiles_username_guard before insert or update of username on public.profiles
  for each row execute function private.guard_username();

-- 2 · Sign-up may carry a username (user metadata). A taken, reserved or malformed one is
--     simply not set (the person can choose another on their account page), so sign-up
--     never fails, and never reveals whether a name is taken.
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_username text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'username', '')), '');
begin
  if v_username is not null and (
       v_username !~ '^[A-Za-z0-9][A-Za-z0-9_.]{1,28}[A-Za-z0-9]$'
       or private.username_reserved(v_username)
       or exists (select 1 from public.profiles where lower(username) = lower(v_username))) then
    v_username := null;
  end if;
  begin
    insert into public.profiles (id, email, full_name, username)
    values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''), v_username)
    on conflict (id) do nothing;
  exception when unique_violation then
    -- someone took the name at the same moment: create the profile without it
    insert into public.profiles (id, email, full_name)
    values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
    on conflict (id) do nothing;
  end;
  return new;
end $$;

-- 3 · Rate limiting for username sign-in -----------------------------------------------------
create table if not exists private.login_attempts (
  id            bigint generated always as identity primary key,
  username_key  text not null,
  ip            text,
  attempted_at  timestamptz not null default now()
);
create index if not exists login_attempts_username on private.login_attempts (username_key, attempted_at);
create index if not exists login_attempts_ip on private.login_attempts (ip, attempted_at);
create index if not exists login_attempts_time on private.login_attempts (attempted_at);
alter table private.login_attempts enable row level security; -- no policies: server-side only
revoke all on private.login_attempts from public;

-- Called only by the Edge Function (service role). Counts the attempt, applies the limits
-- (5 per username and 20 per IP address in 15 minutes) and resolves the sign-in email from
-- auth.users (never from the user-editable profiles.email). An unknown username returns no
-- email, and the function's response is the same as for a wrong password.
create or replace function public.username_login_begin(p_username text, p_ip text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_key   text := lower(btrim(coalesce(p_username, '')));
  v_ip    text := nullif(btrim(coalesce(p_ip, '')), '');
  v_email text;
begin
  if random() < 0.05 then
    delete from private.login_attempts where attempted_at < now() - interval '1 day';
  end if;
  if (select count(*) from private.login_attempts
        where username_key = v_key and attempted_at > now() - interval '15 minutes') >= 5
     or (v_ip is not null and (select count(*) from private.login_attempts
        where ip = v_ip and attempted_at > now() - interval '15 minutes') >= 20) then
    return jsonb_build_object('allowed', false);
  end if;
  insert into private.login_attempts (username_key, ip) values (v_key, v_ip);
  select u.email into v_email
    from public.profiles p join auth.users u on u.id = p.id
   where lower(p.username) = v_key and u.email is not null;
  return jsonb_build_object('allowed', true, 'email', v_email);
end $$;

-- After a successful sign-in the username's failed attempts are cleared.
create or replace function public.username_login_succeeded(p_username text)
returns void language sql security definer set search_path = '' as $$
  delete from private.login_attempts where username_key = lower(btrim(coalesce(p_username, '')));
$$;

revoke execute on function public.username_login_begin(text, text) from public, anon, authenticated;
revoke execute on function public.username_login_succeeded(text) from public, anon, authenticated;
grant  execute on function public.username_login_begin(text, text) to service_role;
grant  execute on function public.username_login_succeeded(text) to service_role;
revoke execute on function private.username_reserved(text) from public;
revoke execute on function private.guard_username() from public;
