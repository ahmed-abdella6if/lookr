-- ════════════════════════════════════════════════════════════════════════════
-- 1. Brand applications: submit + review through server-side functions
--    * one pending application per account, no duplicate live brand names
--    * approving links the applicant to the brand in brand_members (idempotent)
--    * only admins can review; direct inserts into brands are no longer allowed
-- ════════════════════════════════════════════════════════════════════════════

alter table public.brands add column if not exists review_note text;

create unique index if not exists brands_one_pending_per_applicant
  on public.brands (applied_by) where status = 'pending';

create unique index if not exists brands_unique_live_name
  on public.brands (lower(name)) where status <> 'rejected';

-- Applications only go through submit_brand_application()
drop policy if exists "brands: apply" on public.brands;

create or replace function public.submit_brand_application(p jsonb)
returns public.brands
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_name  text := btrim(coalesce(p ->> 'name', ''));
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
    campaign_image, campaign_alt, logo_url, contact_name, email, phone, website,
    status, applied_by
  ) values (
    v_slug, upper(v_name), nullif(p ->> 'category', ''), nullif(p ->> 'category', ''), 'contemporary',
    btrim(p ->> 'description'), nullif(p ->> 'city', ''), extract(year from now())::int,
    nullif(p ->> 'campaign_image', ''), v_name || ' application image', nullif(p ->> 'logo_url', ''),
    btrim(p ->> 'contact_name'), btrim(p ->> 'email'), nullif(p ->> 'phone', ''), nullif(p ->> 'website', ''),
    'pending', v_uid
  )
  returning * into v_row;
  return v_row;
end $$;

revoke execute on function public.submit_brand_application(jsonb) from public, anon;
grant  execute on function public.submit_brand_application(jsonb) to authenticated;

-- p_decision: 'approved' | 'rejected' | 'pending' (re-open)
create or replace function public.review_brand_application(p_brand uuid, p_decision text, p_note text default null)
returns public.brands
language plpgsql security definer set search_path = '' as $$
declare
  v_row public.brands;
begin
  if not private.is_admin() then
    raise exception 'Only LOOKR admins can review applications' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected', 'pending') then
    raise exception 'Unknown decision %', p_decision using errcode = '22023';
  end if;

  update public.brands
  set status = p_decision::public.brand_status,
      review_note = coalesce(p_note, review_note)
  where id = p_brand
  returning * into v_row;

  if not found then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;

  -- Approval gives the applicant the brand dashboard (no duplicates thanks to the PK)
  if p_decision = 'approved' and v_row.applied_by is not null then
    insert into public.brand_members (brand_id, user_id, role)
    values (v_row.id, v_row.applied_by, 'owner')
    on conflict (brand_id, user_id) do nothing;
  end if;

  return v_row;
end $$;

revoke execute on function public.review_brand_application(uuid, text, text) from public, anon;
grant  execute on function public.review_brand_application(uuid, text, text) to authenticated;

-- ════════════════════════════════════════════════════════════════════════════
-- 2. Colour variants: each variant has its own name, swatch, stock and images
--    Products without variants keep working exactly as before.
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.product_variants (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products (id) on delete cascade,
  color_key   text not null references public.colors (key),   -- base colour used by the outfit engine
  name        text not null check (length(btrim(name)) > 0),   -- display name, e.g. "Washed Black"
  hex         text not null check (hex ~ '^#[0-9a-fA-F]{6}$'), -- swatch colour
  stock       int not null default 0 check (stock >= 0),
  position    int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create unique index if not exists product_variants_name_per_product on public.product_variants (product_id, lower(name));
create index if not exists product_variants_product_idx on public.product_variants (product_id, position);

create trigger product_variants_touch before update on public.product_variants
  for each row execute function private.touch_updated_at();

alter table public.product_images add column if not exists variant_id uuid references public.product_variants (id) on delete cascade;
create index if not exists product_images_variant_idx on public.product_images (variant_id);

alter table public.order_items add column if not exists variant_id uuid references public.product_variants (id) on delete set null;
alter table public.order_items add column if not exists color_name text;
alter table public.order_items add column if not exists color_hex text;

-- An image's variant must belong to the same product
create or replace function private.check_image_variant()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.variant_id is not null and not exists (
    select 1 from public.product_variants v where v.id = new.variant_id and v.product_id = new.product_id
  ) then
    raise exception 'Image variant does not belong to this product';
  end if;
  return new;
end $$;

create trigger product_images_variant_check before insert or update on public.product_images
  for each row execute function private.check_image_variant();

-- Keep products.stock (total) and products.colors (engine input) in sync with variants
create or replace function private.sync_product_from_variants()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_product uuid := coalesce(new.product_id, old.product_id);
  v_colors  text[];
begin
  select array_agg(color_key order by first_pos) into v_colors
  from (select color_key, min(position) as first_pos from public.product_variants where product_id = v_product group by color_key) s;

  if v_colors is not null then
    update public.products
    set stock = (select coalesce(sum(stock), 0) from public.product_variants where product_id = v_product),
        colors = v_colors
    where id = v_product;
  end if;
  return null;
end $$;

create trigger product_variants_sync after insert or update or delete on public.product_variants
  for each row execute function private.sync_product_from_variants();

alter table public.product_variants enable row level security;

create policy "product_variants: read" on public.product_variants for select
  using (private.product_is_public(product_id) or private.is_brand_member(private.product_brand(product_id)) or private.is_admin());
create policy "product_variants: members write" on public.product_variants for all
  using (private.is_brand_member(private.product_brand(product_id)) or private.is_admin())
  with check (private.is_brand_member(private.product_brand(product_id)) or private.is_admin());

-- ─── place_order: variant-aware ─────────────────────────────────────────────
-- items: [{ "product_id": uuid, "variant_id": uuid|null, "size": text, "color": text, "qty": int }]
create or replace function public.place_order(p_customer jsonb, p_items jsonb)
returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  s          public.marketplace_settings;
  v_order    public.orders;
  v_item     jsonb;
  v_prod     public.products;
  v_var      public.product_variants;
  v_sub      numeric(10, 2) := 0;
  v_qty      int;
  v_color    text;
  v_cname    text;
  v_hex      text;
  v_image    text;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Order has no items';
  end if;
  if coalesce(trim(p_customer ->> 'name'), '') = '' or coalesce(trim(p_customer ->> 'email'), '') = ''
     or coalesce(trim(p_customer ->> 'phone'), '') = '' or coalesce(trim(p_customer ->> 'address'), '') = ''
     or coalesce(trim(p_customer ->> 'city'), '') = '' then
    raise exception 'Customer name, email, phone, address and city are required';
  end if;

  select * into s from public.marketplace_settings limit 1;

  insert into public.orders (customer_id, customer_name, email, phone, address, city)
  values (auth.uid(), p_customer ->> 'name', p_customer ->> 'email', p_customer ->> 'phone',
          p_customer ->> 'address', p_customer ->> 'city')
  returning * into v_order;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'qty')::int;

    select p.* into v_prod
    from public.products p join public.brands b on b.id = p.brand_id
    where p.id = (v_item ->> 'product_id')::uuid and p.status = 'active' and b.status = 'approved'
    for update of p;

    if not found then
      raise exception 'Product % is not available', v_item ->> 'product_id';
    end if;
    if v_qty is null or v_qty < 1 or v_qty > 10 then
      raise exception 'Invalid quantity for %', v_prod.name;
    end if;
    if not (v_item ->> 'size') = any (v_prod.sizes) then
      raise exception 'Size % is not offered for %', v_item ->> 'size', v_prod.name;
    end if;

    if exists (select 1 from public.product_variants where product_id = v_prod.id) then
      -- colour-variant product: the variant decides colour, stock and image
      select * into v_var from public.product_variants
      where id = public.try_uuid_or_null(v_item ->> 'variant_id') and product_id = v_prod.id
      for update;
      if not found then
        raise exception 'Choose a colour for %', v_prod.name;
      end if;
      if v_var.stock < v_qty then
        raise exception 'Only % left of % in %', v_var.stock, v_prod.name, v_var.name;
      end if;
      update public.product_variants set stock = stock - v_qty where id = v_var.id;
      update public.products set popularity = popularity + v_qty where id = v_prod.id;
      v_color := v_var.color_key;
      v_cname := v_var.name;
      v_hex   := v_var.hex;
      v_image := coalesce(
        (select url from public.product_images where variant_id = v_var.id order by position limit 1),
        (select url from public.product_images where product_id = v_prod.id order by position limit 1));
    else
      if not (v_item ->> 'color') = any (v_prod.colors) then
        raise exception 'Colour % is not offered for %', v_item ->> 'color', v_prod.name;
      end if;
      if v_prod.stock < v_qty then
        raise exception 'Only % left of %', v_prod.stock, v_prod.name;
      end if;
      update public.products set stock = stock - v_qty, popularity = popularity + v_qty where id = v_prod.id;
      v_var   := null;
      v_color := v_item ->> 'color';
      select label, hex into v_cname, v_hex from public.colors where key = v_color;
      v_image := (select url from public.product_images where product_id = v_prod.id order by position limit 1);
    end if;

    insert into public.order_items (order_id, product_id, brand_id, variant_id, name, price, image, size, color, color_name, color_hex, qty)
    values (v_order.id, v_prod.id, v_prod.brand_id, v_var.id, v_prod.name, v_prod.price, v_image,
            v_item ->> 'size', v_color, v_cname, v_hex, v_qty);

    v_sub := v_sub + v_prod.price * v_qty;
  end loop;

  update public.orders
  set subtotal = v_sub,
      shipping = case when v_sub >= s.free_shipping_threshold then 0 else s.shipping_fee end
  where id = v_order.id
  returning * into v_order;

  return v_order;
end $$;

-- helper used above (public so place_order's empty search_path can reach it explicitly)
create or replace function public.try_uuid_or_null(p text)
returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return p::uuid;
exception when others then
  return null;
end $$;
revoke execute on function public.try_uuid_or_null(text) from public, anon, authenticated;

revoke all on function public.place_order(jsonb, jsonb) from public;
grant execute on function public.place_order(jsonb, jsonb) to anon, authenticated;

-- ─── brand_order_lines: include the variant ────────────────────────────────
drop function if exists public.brand_order_lines(uuid);
create function public.brand_order_lines(p_brand uuid)
returns table (
  order_id uuid, order_number text, order_date timestamptz, order_status public.order_status,
  customer_name text, phone text, address text, city text,
  item_id uuid, product_id uuid, variant_id uuid, name text, price numeric, image text, size text,
  color text, color_name text, color_hex text, qty int, fulfillment public.fulfillment_status
)
language sql stable security definer set search_path = '' as $$
  select o.id, o.order_number, o.created_at, o.status,
         o.customer_name, o.phone, o.address, o.city,
         i.id, i.product_id, i.variant_id, i.name, i.price, i.image, i.size,
         i.color, i.color_name, i.color_hex, i.qty, i.fulfillment
  from public.order_items i
  join public.orders o on o.id = i.order_id
  where i.brand_id = p_brand
    and (private.is_brand_member(p_brand) or private.is_admin())
  order by o.created_at desc;
$$;
revoke execute on function public.brand_order_lines(uuid) from public, anon;
grant  execute on function public.brand_order_lines(uuid) to authenticated;

-- Backfill colour names on existing order lines
update public.order_items i
set color_name = c.label, color_hex = c.hex
from public.colors c
where c.key = i.color and i.color_name is null;
