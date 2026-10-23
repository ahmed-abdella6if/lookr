-- ════════════════════════════════════════════════════════════════════════════
-- LOOKR · One brand per owner
--
-- Policy (documented for review):
--   • A user may have at most ONE brand they applied for that is pending, approved or
--     suspended. A REJECTED application does not count, so the person can apply again.
--     A SUSPENDED brand still counts: its owner cannot open a second brand.
--   • A user may be a member of at most ONE brand.
-- Both rules are unique indexes, so they hold under concurrent requests and for direct
-- API/database calls. submit_brand_application() checks first to give a clear message,
-- and now also requires the brand's own cover image (no stock image is substituted).
-- Admins keep reviewing and managing brands; approving an applicant who already belongs
-- to another brand fails with an explicit error instead of silently adding a second one.
-- Existing data was checked before applying: no user has more than one brand.
-- ════════════════════════════════════════════════════════════════════════════

-- 1 · Constraints ----------------------------------------------------------------------
drop index if exists public.brands_one_pending_per_applicant;
create unique index if not exists brands_one_live_brand_per_applicant
  on public.brands (applied_by) where status <> 'rejected' and applied_by is not null;

create unique index if not exists brand_members_one_brand_per_user
  on public.brand_members (user_id);

-- 2 · Applications ---------------------------------------------------------------------
create or replace function public.submit_brand_application(p jsonb)
returns public.brands
language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_name   text := btrim(coalesce(p ->> 'name', ''));
  v_wa     text := private.normalize_whatsapp(p ->> 'whatsapp');
  v_review text := nullif(btrim(coalesce(p ->> 'google_review_url', '')), '');
  v_cover  text := nullif(btrim(coalesce(p ->> 'campaign_image', '')), '');
  v_base   text;
  v_slug   text;
  v_n      int := 1;
  v_row    public.brands;
begin
  if v_uid is null then
    raise exception 'Please sign in to apply' using errcode = '42501';
  end if;
  -- one brand per person (see header); checked first for a clear message,
  -- the unique indexes above make it race-safe
  if exists (select 1 from public.brand_members where user_id = v_uid) then
    raise exception 'You already manage a brand on LOOKR' using errcode = '23505';
  end if;
  if exists (select 1 from public.brands where applied_by = v_uid and status = 'pending') then
    raise exception 'You already have an application under review' using errcode = '23505';
  end if;
  if exists (select 1 from public.brands where applied_by = v_uid and status in ('approved', 'suspended')) then
    raise exception 'You already manage a brand on LOOKR' using errcode = '23505';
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
  if v_cover is null or v_cover !~ '^https://' then
    raise exception 'Upload a cover photo for your store' using errcode = '22023';
  end if;
  if v_review is not null then
    v_review := private.normalize_google_review_url(v_review);
    if v_review is null then
      raise exception 'Enter a Google Maps or Google review link (for example https://g.page/r/…/review)' using errcode = '22023';
    end if;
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
    v_cover, v_name || ' cover image', nullif(p ->> 'logo_url', ''),
    btrim(p ->> 'contact_name'), btrim(p ->> 'email'), nullif(p ->> 'phone', ''), nullif(p ->> 'website', ''), v_wa, v_review,
    'pending', v_uid
  )
  returning * into v_row;
  return v_row;
end $$;

revoke execute on function public.submit_brand_application(jsonb) from public, anon;
grant  execute on function public.submit_brand_application(jsonb) to authenticated;
