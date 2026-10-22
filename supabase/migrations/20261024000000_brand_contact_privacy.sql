-- ════════════════════════════════════════════════════════════════════════════
-- LOOKR · Brand contact privacy
--
-- "brands: public sees approved" lets anyone read approved brands — that is intended for
-- the storefront, but it exposed every column, including the applicant's contact name,
-- email and phone and the admin review note. Customers now reach brands on WhatsApp
-- (brands.whatsapp stays public); the private contact details are only needed by LOOKR
-- admins, the brand's own members and the applicant.
--
--   • Column privileges: anon/authenticated may SELECT every column except
--     contact_name, email, phone, review_note, reviewed_by, reviewed_at.
--   • brand_private_details(): those fields, only for brands the caller administers,
--     belongs to, or applied for (same rule as the existing RLS policies).
-- Row-level security, UPDATE rights (brand profile edits) and existing functions are
-- unchanged; SECURITY DEFINER functions (applications, reviews, orders) are unaffected.
-- ════════════════════════════════════════════════════════════════════════════

revoke select on public.brands from anon, authenticated;
grant select (
  id, slug, name, tagline, category, style, description, city, founded,
  campaign_image, campaign_alt, logo_url, accent, wordmark, status, whatsapp, website,
  applied_by, created_at, updated_at
) on public.brands to anon, authenticated;

create or replace function public.brand_private_details()
returns table (
  id uuid, contact_name text, email text, phone text,
  review_note text, reviewed_by uuid, reviewed_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select b.id, b.contact_name, b.email, b.phone, b.review_note, b.reviewed_by, b.reviewed_at
  from public.brands b
  where auth.uid() is not null
    and (private.is_admin() or private.is_brand_member(b.id) or b.applied_by = auth.uid());
$$;

revoke all on function public.brand_private_details() from public, anon;
grant execute on function public.brand_private_details() to authenticated;
