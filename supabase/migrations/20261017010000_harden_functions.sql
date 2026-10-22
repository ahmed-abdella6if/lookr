-- Hardening (from the Supabase security advisor):
--  * Internal RLS helpers and trigger functions move to a `private` schema that
--    the Data API does not expose, so they can't be called via /rest/v1/rpc.
--    Policies and triggers reference functions by OID, so they keep working.
--  * Every function gets a fixed search_path.
--  * Dashboard RPCs are no longer executable by anonymous users.

create schema if not exists private;
grant usage on schema private to anon, authenticated;

-- RLS helpers (still executable by the API roles because policies run as them)
alter function public.is_admin()                set schema private;
alter function public.is_brand_member(uuid)     set schema private;
alter function public.brand_is_public(uuid)     set schema private;
alter function public.product_is_public(uuid)   set schema private;
alter function public.product_brand(uuid)       set schema private;
alter function public.try_uuid(text)            set schema private;

-- Trigger functions
alter function public.touch_updated_at()        set schema private;
alter function public.handle_new_user()         set schema private;
alter function public.guard_brand_update()      set schema private;
alter function public.guard_product_update()    set schema private;
alter function public.guard_profile_update()    set schema private;

alter function private.try_uuid(text)           set search_path = '';
alter function private.touch_updated_at()       set search_path = '';
alter function public.fit_volume(text)          set search_path = '';

-- Bodies that call the helpers by name are re-created against private.*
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
  elsif new.status is distinct from old.status then
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
  end if;
  return new;
end $$;

create or replace function private.guard_product_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.brand_id is distinct from old.brand_id and auth.uid() is not null and not private.is_admin() then
    raise exception 'Products cannot be moved to another brand';
  end if;
  return new;
end $$;

create or replace function private.guard_profile_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null and not private.is_admin() then
    raise exception 'Role changes require an admin';
  end if;
  return new;
end $$;

create or replace function public.brand_order_lines(p_brand uuid)
returns table (
  order_id uuid, order_number text, order_date timestamptz, order_status public.order_status,
  customer_name text, phone text, address text, city text,
  item_id uuid, product_id uuid, name text, price numeric, image text, size text, color text, qty int,
  fulfillment public.fulfillment_status
)
language sql stable security definer set search_path = '' as $$
  select o.id, o.order_number, o.created_at, o.status,
         o.customer_name, o.phone, o.address, o.city,
         i.id, i.product_id, i.name, i.price, i.image, i.size, i.color, i.qty, i.fulfillment
  from public.order_items i
  join public.orders o on o.id = i.order_id
  where i.brand_id = p_brand
    and (private.is_brand_member(p_brand) or private.is_admin())
  order by o.created_at desc;
$$;

create or replace function public.set_brand_fulfillment(p_order uuid, p_brand uuid, p_status public.fulfillment_status)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (private.is_brand_member(p_brand) or private.is_admin()) then
    raise exception 'Not allowed';
  end if;
  update public.order_items set fulfillment = p_status where order_id = p_order and brand_id = p_brand;
end $$;

create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only'; end if;
  return jsonb_build_object(
    'approved_brands',  (select count(*) from public.brands where status = 'approved'),
    'pending_brands',   (select count(*) from public.brands where status = 'pending'),
    'active_products',  (select count(*) from public.storefront_products),
    'total_orders',     (select count(*) from public.orders),
    'gross_sales',      (select coalesce(sum(subtotal), 0) from public.orders where status <> 'cancelled'),
    'sales_by_month',   (select coalesce(jsonb_agg(m order by m ->> 'month'), '[]'::jsonb) from (
                           select jsonb_build_object('month', to_char(date_trunc('month', created_at), 'YYYY-MM'), 'sales', sum(subtotal)) as m
                           from public.orders where status <> 'cancelled'
                           group by date_trunc('month', created_at)) x)
  );
end $$;

create or replace function public.get_recommendations(
  p_product uuid,
  p_limit int default 6,
  p_primary_only boolean default true
)
returns table (
  product_id uuid, slug text, name text, brand_id uuid, brand_name text, price numeric,
  category_id text, main_color text, score int, match_pct int,
  category_score int, color_score int, style_score int, silhouette_score int, discovery_score int
)
language sql stable security definer set search_path = '' as $$
  with sel as (
    select p.* from public.products p where p.id = p_product and private.product_is_public(p.id)
  ),
  settings as (select cross_brand_bonus from public.marketplace_settings limit 1),
  scored as (
    select
      c.id, c.slug, c.name, c.brand_id, b.name as brand_name, c.price, c.category_id, c.colors[1] as main_color,
      c.popularity,
      cc.weight as s_cat,
      public.color_score(sel.colors[1], c.colors[1]) as s_color,
      coalesce(
        (select sa.score from public.style_affinity sa where sa.style_a = sel.style and sa.style_b = c.style),
        (select sa.score from public.style_affinity sa where sa.style_a = c.style and sa.style_b = sel.style),
        10) as s_style,
      case
        when sel.fit is null or c.fit is null then 0
        when public.fit_volume(sel.fit) >= 2 and public.fit_volume(c.fit) >= 2 then 6
        when abs(public.fit_volume(sel.fit) - public.fit_volume(c.fit)) <= 1 then 3
        else 0 end as s_sil,
      case when c.brand_id <> sel.brand_id then (select cross_brand_bonus from settings) else 0 end as s_disc
    from sel
    join public.category_complements cc on cc.category_id = sel.category_id
    join public.products c on c.category_id = cc.complement_id
    join public.brands b on b.id = c.brand_id
    where c.id <> sel.id
      and c.status = 'active'
      and c.stock > 0
      and b.status = 'approved'
      and (not p_primary_only or cc.weight >= 28)
  )
  select id, slug, name, brand_id, brand_name, price, category_id, main_color,
         (s_cat + s_color + s_style + s_sil + s_disc) as score,
         round(100.0 * (s_cat + s_color + s_style + s_sil + s_disc) / 93)::int as match_pct,
         s_cat, s_color, s_style, s_sil, s_disc
  from scored
  order by score desc, popularity desc
  limit p_limit;
$$;

-- Dashboard RPCs are for signed-in users only
revoke execute on function public.admin_overview()                                              from public, anon;
revoke execute on function public.brand_order_lines(uuid)                                       from public, anon;
revoke execute on function public.set_brand_fulfillment(uuid, uuid, public.fulfillment_status) from public, anon;
grant  execute on function public.admin_overview()                                              to authenticated;
grant  execute on function public.brand_order_lines(uuid)                                       to authenticated;
grant  execute on function public.set_brand_fulfillment(uuid, uuid, public.fulfillment_status) to authenticated;
