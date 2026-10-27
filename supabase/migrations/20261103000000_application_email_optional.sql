-- ════════════════════════════════════════════════════════════════════════════
-- LOOKR · Brand applications no longer ask for an email
--
-- Accounts are username-only, and brands reach LOOKR and customers on WhatsApp, so the
-- "Become a partner" form drops its email field. brands.email becomes optional; existing
-- emails are kept as they are. submit_brand_application() is unchanged except that only the
-- contact name is required (an email, if one is still sent, is stored).
-- No data is changed or deleted.
-- ════════════════════════════════════════════════════════════════════════════

alter table public.brands alter column email drop not null;

create or replace function public.submit_brand_application(p jsonb)
returns public.brands
language plpgsql security definer set search_path = '' as $function$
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
  if btrim(coalesce(p ->> 'description', '')) = '' then
    raise exception 'Tell us a little about the brand' using errcode = '22023';
  end if;
  if coalesce(btrim(p ->> 'contact_name'), '') = '' then
    raise exception 'Contact name is required' using errcode = '22023';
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
    btrim(p ->> 'contact_name'), nullif(btrim(coalesce(p ->> 'email', '')), ''), nullif(p ->> 'phone', ''), nullif(p ->> 'website', ''), v_wa, v_review,
    'pending', v_uid
  )
  returning * into v_row;
  return v_row;
end $function$;
