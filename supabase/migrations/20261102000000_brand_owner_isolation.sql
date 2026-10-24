-- ════════════════════════════════════════════════════════════════════════════
-- LOOKR · Brand owners see only their own brand, everywhere
--
-- A signed-in brand owner (a brand_members row, not an admin) can no longer read any other
-- brand: not its brand row, products, variants or images — not in the storefront, the
-- brands directory, search, product pages, the storefront_products view or
-- recommendation_candidates() (both run with the caller's rights, so they follow RLS).
-- Their own brand stays fully visible, whatever its status.
--
-- Unchanged: signed-out visitors and ordinary customers (approved brands' active products),
-- admins (everything, also when they are a brand member), every write rule (already
-- member-only), private contact details, orders and order lines, a customer's own past
-- orders, the cart and WhatsApp ordering.
--
-- Storage: brand owners may only list/read objects in their own brand's folders through
-- the storage API. Public image URLs keep working (public buckets don't use these rules).
-- Nothing is deleted or rewritten; no data changes.
-- ════════════════════════════════════════════════════════════════════════════

-- Signed-in brand owners who are not admins: their reads are limited to their own brand(s)
create or replace function private.is_restricted_brand_owner()
returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
     and exists (select 1 from public.brand_members m where m.user_id = auth.uid())
     and not private.is_admin();
$$;

-- "Publicly listed" now also depends on who is looking. These two helpers back the RLS
-- read rules of products, product_variants and product_images.
create or replace function private.brand_is_public(p_brand uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.brands b where b.id = p_brand and b.status = 'approved')
     and (not private.is_restricted_brand_owner() or private.is_brand_member(p_brand));
$$;

create or replace function private.product_is_public(p_product uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.products p join public.brands b on b.id = p.brand_id
    where p.id = p_product and p.status = 'active' and b.status = 'approved'
  )
  and (not private.is_restricted_brand_owner() or private.is_brand_member(private.product_brand(p_product)));
$$;

revoke all on function private.is_restricted_brand_owner() from public;
grant execute on function private.is_restricted_brand_owner(), private.brand_is_public(uuid), private.product_is_public(uuid)
  to anon, authenticated;

-- Brands directory / brand pages: approved brands for everyone except brand owners, who
-- see their own brand (members), their own applications and nothing else
drop policy if exists "brands: public sees approved" on public.brands;
create policy "brands: public sees approved" on public.brands for select
  using (
    (status = 'approved' and not (select private.is_restricted_brand_owner()))
    or private.is_brand_member(id)
    or applied_by = (select auth.uid())
    or private.is_admin()
  );

-- Storage API reads (list/download): brand owners only inside their own brand's folders
drop policy if exists "storage: public read lookr buckets" on storage.objects;
create policy "storage: public read lookr buckets" on storage.objects for select
  using (
    bucket_id in ('product-images', 'brand-assets')
    and (
      not (select private.is_restricted_brand_owner())
      or private.is_brand_member(private.try_uuid((storage.foldername(name))[1]))
    )
  );
