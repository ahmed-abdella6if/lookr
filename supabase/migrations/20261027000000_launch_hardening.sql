-- ════════════════════════════════════════════════════════════════════════════
-- LOOKR · Pre-launch hardening (findings from the launch audit)
--
-- 1. order_items: the "brand fulfilment" RLS policy let a brand member UPDATE any column of
--    their own order lines (price, qty, name…), rewriting order history. Customers and brands
--    may now only change `fulfillment` directly; set_brand_fulfillment() (SECURITY DEFINER)
--    is unchanged and remains the path the app uses.
-- 2. brands: members could edit admin review metadata on their own brand (applied_by,
--    reviewed_by, reviewed_at, review_note). Only admins may change those now.
-- 3. products: members could set `popularity`, which drives "popular" sorting and
--    recommendation tie-breaks. Only admins (and SECURITY DEFINER functions) may set it;
--    new products from brand members start at 0.
-- 4. storage: both public buckets accepted any file type and size. They now accept images
--    up to 5 MB (the app already uploads only images ≤ 1.5 MB).
-- Existing data, history and admin capabilities are unchanged.
-- ════════════════════════════════════════════════════════════════════════════

-- 1 · order lines: fulfilment status only ----------------------------------------------
revoke update on public.order_items from anon, authenticated;
grant update (fulfillment) on public.order_items to authenticated;

-- 2 · brands: review metadata is admin-only ---------------------------------------------
create or replace function private.guard_brand_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not private.is_admin() then
    if new.status is distinct from old.status then
      raise exception 'Only LOOKR admins can change a brand''s status';
    end if;
    if new.slug is distinct from old.slug then
      raise exception 'Brand slug cannot be changed';
    end if;
    if new.applied_by is distinct from old.applied_by
       or new.reviewed_by is distinct from old.reviewed_by
       or new.reviewed_at is distinct from old.reviewed_at
       or new.review_note is distinct from old.review_note then
      raise exception 'Only LOOKR admins can change review details';
    end if;
  elsif new.status is distinct from old.status then
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
  end if;
  return new;
end $$;

-- 3 · products: popularity is not brand-editable -----------------------------------------
create or replace function private.guard_product_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and not private.is_admin() then
    if new.brand_id is distinct from old.brand_id then
      raise exception 'Products cannot be moved to another brand';
    end if;
    new.popularity := old.popularity; -- ignored, not an error: the product form never sends it
  end if;
  return new;
end $$;

create or replace function private.guard_product_insert()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and not private.is_admin() then
    new.popularity := 0;
  end if;
  return new;
end $$;

drop trigger if exists products_guard_insert on public.products;
create trigger products_guard_insert before insert on public.products
  for each row execute function private.guard_product_insert();

-- 4 · storage: images only, 5 MB ----------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'storage' and table_name = 'buckets' and column_name = 'allowed_mime_types') then
    update storage.buckets
    set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'],
        file_size_limit = 5242880
    where id in ('product-images', 'brand-assets');
  end if;
end $$;
