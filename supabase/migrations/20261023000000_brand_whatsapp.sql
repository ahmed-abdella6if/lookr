-- ════════════════════════════════════════════════════════════════════════════
-- LOOKR · WhatsApp ordering
--
-- Customers no longer place orders or pay on the website. The bag becomes a selection
-- list and each brand receives its own products on its own WhatsApp number.
--
--   • brands.whatsapp: international number, digits only (E.164 without "+"), the
--     format wa.me links need. Public for approved brands (customers must reach them);
--     only brand members and admins can change it (existing "members edit profile" RLS).
--   • Any write is normalised server-side ("+20 100 123 4567", "0020…", "0100…" → 20100…)
--     and rejected if it isn't a plausible number.
--   • submit_brand_application() now requires it.
--   • place_order() is no longer callable by customers: online checkout is retired.
--     Existing orders and the dashboards that read them are untouched.
--
-- Existing brands keep whatsapp = NULL. The `phone` column is the applicant's contact
-- number and was never confirmed as WhatsApp, so it is deliberately NOT copied: a brand
-- must set its number itself before the cart offers to message it.
-- ════════════════════════════════════════════════════════════════════════════

-- 1 · Normalisation (mirrors src/lib/whatsapp.js) ------------------------------------
create or replace function private.normalize_whatsapp(p text)
returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v text := btrim(coalesce(p, ''));
  d text;
begin
  if v = '' then return null; end if;
  -- only digits, spaces, dashes, dots, brackets and one leading "+" are acceptable input
  if v !~ '^\+?[0-9 ().-]+$' then return null; end if;
  d := regexp_replace(v, '[^0-9]', '', 'g');
  if left(d, 2) = '00' then d := substr(d, 3); end if;
  -- Egyptian local mobile (01xxxxxxxxx) → international 201xxxxxxxxx
  if v !~ '^\+' and d ~ '^01[0-9]{9}$' then d := '2' || d; end if;
  if d !~ '^[1-9][0-9]{7,14}$' then return null; end if;
  return d;
end $$;

-- 2 · Column ------------------------------------------------------------------------
alter table public.brands add column if not exists whatsapp text;

alter table public.brands drop constraint if exists brands_whatsapp_format;
alter table public.brands add constraint brands_whatsapp_format
  check (whatsapp is null or whatsapp ~ '^[1-9][0-9]{7,14}$');

comment on column public.brands.whatsapp is
  'WhatsApp number that receives customer orders, international digits only (no +), e.g. 201001234567. NULL = not configured.';

create or replace function private.brands_normalize_whatsapp()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.whatsapp is not null and (tg_op = 'INSERT' or new.whatsapp is distinct from old.whatsapp) then
    if btrim(new.whatsapp) = '' then
      new.whatsapp := null;
    else
      new.whatsapp := private.normalize_whatsapp(new.whatsapp);
      if new.whatsapp is null then
        raise exception 'Enter a valid WhatsApp number with country code, e.g. +20 100 123 4567' using errcode = '22023';
      end if;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists brands_whatsapp_normalize on public.brands;
create trigger brands_whatsapp_normalize before insert or update of whatsapp on public.brands
  for each row execute function private.brands_normalize_whatsapp();

-- 3 · Brand applications require a WhatsApp number ------------------------------------
create or replace function public.submit_brand_application(p jsonb)
returns public.brands
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_name  text := btrim(coalesce(p ->> 'name', ''));
  v_wa    text := private.normalize_whatsapp(p ->> 'whatsapp');
  v_base  text;
  v_slug  text;
  v_n     int := 1;
  v_row   public.brands;
begin
  if v_uid is null then
    raise exception 'Please sign in to apply' using errcode = '42501';
  end if;
  if length(v_name) < 2 then
    raise exception 'Enter your brand name' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p ->> 'description', ''))) < 20 then
    raise exception 'Tell us a little more about the brand (20+ characters)' using errcode = '22023';
  end if;
  if coalesce(btrim(p ->> 'contact_name'), '') = '' or coalesce(btrim(p ->> 'email'), '') = '' then
    raise exception 'Contact name and email are required' using errcode = '22023';
  end if;
  if v_wa is null then
    raise exception 'Enter a valid WhatsApp number with country code, e.g. +20 100 123 4567' using errcode = '22023';
  end if;
  if exists (select 1 from public.brands where applied_by = v_uid and status = 'pending') then
    raise exception 'You already have an application under review' using errcode = '23505';
  end if;
  if exists (select 1 from public.brands where lower(name) = lower(v_name) and status <> 'rejected') then
    raise exception 'A brand with this name is already on LOOKR' using errcode = '23505';
  end if;

  -- URL slug from the name; non-Latin names fall back to "brand"
  v_base := btrim(regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'), '-');
  if v_base = '' then v_base := 'brand'; end if;
  v_slug := v_base;
  while exists (select 1 from public.brands where slug = v_slug) loop
    v_n := v_n + 1;
    v_slug := v_base || '-' || v_n;
  end loop;

  insert into public.brands (
    slug, name, tagline, category, style, description, city, founded,
    campaign_image, campaign_alt, logo_url, contact_name, email, phone, website, whatsapp,
    status, applied_by
  ) values (
    v_slug, upper(v_name), nullif(p ->> 'category', ''), nullif(p ->> 'category', ''), 'contemporary',
    btrim(p ->> 'description'), nullif(p ->> 'city', ''), extract(year from now())::int,
    nullif(p ->> 'campaign_image', ''), v_name || ' application image', nullif(p ->> 'logo_url', ''),
    btrim(p ->> 'contact_name'), btrim(p ->> 'email'), nullif(p ->> 'phone', ''), nullif(p ->> 'website', ''), v_wa,
    'pending', v_uid
  )
  returning * into v_row;
  return v_row;
end $$;

revoke execute on function public.submit_brand_application(jsonb) from public, anon;
grant  execute on function public.submit_brand_application(jsonb) to authenticated;

-- 4 · Online checkout retired --------------------------------------------------------
revoke execute on function public.place_order(jsonb, jsonb) from public, anon, authenticated;
