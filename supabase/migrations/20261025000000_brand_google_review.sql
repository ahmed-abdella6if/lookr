-- ════════════════════════════════════════════════════════════════════════════
-- LOOKR · "Rate us on Google" per brand
--
--   • brands.google_review_url: the brand's own Google Maps listing or review-form link.
--     Optional; NULL = not configured (the storefront then shows no button).
--   • Only Google Maps / Google review hosts over https are accepted (mirrors
--     src/lib/googleReview.js); any write is normalised server-side and rejected
--     otherwise, so no arbitrary or unsafe URL can be stored.
--   • Public read (storefront button). Writes follow the existing "members edit profile"
--     RLS: a brand's own members and admins only.
--   • submit_brand_application() accepts it as an optional field.
-- Existing brands keep google_review_url = NULL and work as before.
-- ════════════════════════════════════════════════════════════════════════════

-- 1 · Validation (mirrors src/lib/googleReview.js) ----------------------------------
create or replace function private.normalize_google_review_url(p text)
returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v text := btrim(coalesce(p, ''));
begin
  if v = '' then return null; end if;
  if length(v) > 2048 or v ~ '\s' then return null; end if;
  if v ~* '^http://' then v := 'https://' || substr(v, 8); end if;
  if v !~* '^[a-z][a-z0-9+.-]*:' then v := 'https://' || v; end if;  -- "maps.app.goo.gl/…" → https://
  if v !~ ('^https://('
      || '((www|maps)\.)?google\.(com|[a-z]{2}|com?\.[a-z]{2})/maps([/?#][^\s<>"]*)?'
      || '|maps\.google\.(com|[a-z]{2}|com?\.[a-z]{2})(/[^\s<>"]*)?'
      || '|search\.google\.com/local/(writereview|reviews)([/?#][^\s<>"]*)?'
      || '|g\.page/[^\s<>"]+'
      || '|maps\.app\.goo\.gl/[^\s<>"]+'
      || '|goo\.gl/maps/[^\s<>"]+'
      || ')$') then
    return null;
  end if;
  return v;
end $$;

-- 2 · Column ------------------------------------------------------------------------
alter table public.brands add column if not exists google_review_url text;

alter table public.brands drop constraint if exists brands_google_review_url_valid;
alter table public.brands add constraint brands_google_review_url_valid
  check (google_review_url is null or private.normalize_google_review_url(google_review_url) = google_review_url);

comment on column public.brands.google_review_url is
  'The brand''s own Google Maps listing or Google review link (https, Google hosts only). NULL = no "Rate us on Google" button.';

create or replace function private.brands_normalize_google_review()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.google_review_url is not null and (tg_op = 'INSERT' or new.google_review_url is distinct from old.google_review_url) then
    if btrim(new.google_review_url) = '' then
      new.google_review_url := null;
    else
      new.google_review_url := private.normalize_google_review_url(new.google_review_url);
      if new.google_review_url is null then
        raise exception 'Enter a Google Maps or Google review link (for example https://g.page/r/…/review)' using errcode = '22023';
      end if;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists brands_google_review_normalize on public.brands;
create trigger brands_google_review_normalize before insert or update of google_review_url on public.brands
  for each row execute function private.brands_normalize_google_review();

-- public storefront column (contact details stay private, see 20261024000000)
grant select (google_review_url) on public.brands to anon, authenticated;

-- 3 · Applications may include it -----------------------------------------------------
create or replace function public.submit_brand_application(p jsonb)
returns public.brands
language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_name   text := btrim(coalesce(p ->> 'name', ''));
  v_wa     text := private.normalize_whatsapp(p ->> 'whatsapp');
  v_review text := nullif(btrim(coalesce(p ->> 'google_review_url', '')), '');
  v_base   text;
  v_slug   text;
  v_n      int := 1;
  v_row    public.brands;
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
  if v_review is not null then
    v_review := private.normalize_google_review_url(v_review);
    if v_review is null then
      raise exception 'Enter a Google Maps or Google review link (for example https://g.page/r/…/review)' using errcode = '22023';
    end if;
  end if;
  if exists (select 1 from public.brands where applied_by = v_uid and status = 'pending') then
    raise exception 'You already have an application under review' using errcode = '23505';
  end if;
  if exists (select 1 from public.brands where lower(name) = lower(v_name) and status <> 'rejected') then
    raise exception 'A brand with this name is already on LOOKR' using errcode = '23505';
  end if;

  v_base := btrim(regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'), '-');
  if v_base = '' then v_base := 'brand'; end if;
  v_slug := v_base;
  while exists (select 1 from public.brands where slug = v_slug) loop
    v_n := v_n + 1;
    v_slug := v_base || '-' || v_n;
  end loop;

  insert into public.brands (
    slug, name, tagline, category, style, description, city, founded,
    campaign_image, campaign_alt, logo_url, contact_name, email, phone, website, whatsapp, google_review_url,
    status, applied_by
  ) values (
    v_slug, upper(v_name), nullif(p ->> 'category', ''), nullif(p ->> 'category', ''), 'contemporary',
    btrim(p ->> 'description'), nullif(p ->> 'city', ''), extract(year from now())::int,
    nullif(p ->> 'campaign_image', ''), v_name || ' application image', nullif(p ->> 'logo_url', ''),
    btrim(p ->> 'contact_name'), btrim(p ->> 'email'), nullif(p ->> 'phone', ''), nullif(p ->> 'website', ''), v_wa, v_review,
    'pending', v_uid
  )
  returning * into v_row;
  return v_row;
end $$;

revoke execute on function public.submit_brand_application(jsonb) from public, anon;
grant  execute on function public.submit_brand_application(jsonb) to authenticated;
