-- ════════════════════════════════════════════════════════════════════════════
-- LOOKR · Sign-up with a username (no email)
--
-- Supabase Auth needs an email or phone for every account. The `username-signup` Edge
-- Function creates the account server-side (service role) with an internal address
-- (<random>@accounts.lookr.invalid — the .invalid domain can never receive mail), already
-- confirmed, so no email is ever sent. The username comes from the sign-up metadata via
-- private.handle_new_user(). This function rate-limits sign-ups per IP address and says
-- whether a username can be taken; only the Edge Function (service role) may call it.
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists private.signup_attempts (
  id            bigint generated always as identity primary key,
  ip            text,
  attempted_at  timestamptz not null default now()
);
create index if not exists signup_attempts_ip on private.signup_attempts (ip, attempted_at);
create index if not exists signup_attempts_time on private.signup_attempts (attempted_at);
alter table private.signup_attempts enable row level security; -- no policies: server-side only
revoke all on private.signup_attempts from public;

-- 5 new accounts per IP address per hour.
create or replace function public.username_signup_begin(p_username text, p_ip text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(coalesce(p_username, ''));
  v_ip   text := nullif(btrim(coalesce(p_ip, '')), '');
begin
  if random() < 0.05 then
    delete from private.signup_attempts where attempted_at < now() - interval '1 day';
  end if;
  if v_ip is not null and (select count(*) from private.signup_attempts
        where ip = v_ip and attempted_at > now() - interval '1 hour') >= 5 then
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

revoke execute on function public.username_signup_begin(text, text) from public, anon, authenticated;
grant  execute on function public.username_signup_begin(text, text) to service_role;
