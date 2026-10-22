-- ════════════════════════════════════════════════════════════════════════════
-- LOOKR — multi-brand fashion marketplace
-- Supabase schema: tables, enums, helpers, RLS policies, RPCs, storage.
--
-- Roles
--   customer     – any signed-in shopper (default)
--   brand member – user linked to a brand through brand_members
--   admin        – platform owner (profiles.role = 'admin')
-- ════════════════════════════════════════════════════════════════════════════


-- ─── Enums ──────────────────────────────────────────────────────────────────
create type public.app_role           as enum ('customer', 'admin');
create type public.brand_status       as enum ('pending', 'approved', 'rejected', 'suspended');
create type public.brand_member_role  as enum ('owner', 'staff');
create type public.product_status     as enum ('active', 'hidden');
create type public.image_kind         as enum ('model', 'cutout', 'detail');
create type public.order_status       as enum ('processing', 'shipped', 'delivered', 'cancelled');
create type public.fulfillment_status as enum ('new', 'packed', 'shipped', 'delivered');

-- ─── Shared trigger: updated_at ─────────────────────────────────────────────
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ════════════════════════════════════════════════════════════════════════════
-- Profiles
-- ════════════════════════════════════════════════════════════════════════════
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text,
  email       text,
  phone       text,
  address     text,
  city        text,
  role        public.app_role not null default 'customer',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Create a profile row whenever someone signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ════════════════════════════════════════════════════════════════════════════
-- Lookup tables (drive filters and the outfit engine)
-- ════════════════════════════════════════════════════════════════════════════
create table public.categories (
  id          text primary key,              -- 'tshirts', 'jeans', …
  label       text not null,                 -- 'T-shirts'
  singular    text not null,                 -- 'T-shirt'
  sort_order  int  not null default 0
);

create table public.colors (
  key     text primary key,                  -- 'black', 'light-blue', …
  label   text not null,
  hex     text not null check (hex ~ '^#[0-9a-fA-F]{6}$'),
  family  text not null                      -- 'dark-neutral', 'denim', … (fallback scoring)
);

create table public.styles (
  key    text primary key,                   -- 'minimal-streetwear', …
  label  text not null
);

-- Outfit engine rules -------------------------------------------------------
create table public.category_complements (
  category_id    text not null references public.categories (id) on delete cascade,
  complement_id  text not null references public.categories (id) on delete cascade,
  weight         int  not null check (weight between 0 and 30),
  primary key (category_id, complement_id)
);

-- Symmetric pairs: store each pair once with a <= b
create table public.color_pairs (
  color_a  text not null references public.colors (key) on delete cascade,
  color_b  text not null references public.colors (key) on delete cascade,
  score    int  not null check (score between 0 and 30),
  primary key (color_a, color_b),
  check (color_a <= color_b)
);

create table public.style_affinity (
  style_a  text not null references public.styles (key) on delete cascade,
  style_b  text not null references public.styles (key) on delete cascade,
  score    int  not null check (score between 0 and 22),
  primary key (style_a, style_b)
);

-- ════════════════════════════════════════════════════════════════════════════
-- Brands
-- ════════════════════════════════════════════════════════════════════════════
create table public.brands (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name            text not null,
  tagline         text,
  category        text,                          -- directory filter label
  style           text references public.styles (key),
  description     text not null,
  city            text,
  founded         int,
  campaign_image  text,                          -- URL or storage path
  campaign_alt    text,
  logo_url        text,                          -- optional uploaded logo
  accent          text default '#e6ddd0',
  wordmark        jsonb not null default '{"stretch":100,"weight":700,"tracking":"0.1em"}',
  status          public.brand_status not null default 'pending',
  contact_name    text not null,
  email           text not null,
  phone           text,
  website         text,
  applied_by      uuid references public.profiles (id) on delete set null,
  reviewed_by     uuid references public.profiles (id) on delete set null,
  reviewed_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index brands_status_idx on public.brands (status);

create trigger brands_touch before update on public.brands
  for each row execute function public.touch_updated_at();

create table public.brand_members (
  brand_id    uuid not null references public.brands (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  role        public.brand_member_role not null default 'owner',
  created_at  timestamptz not null default now(),
  primary key (brand_id, user_id)
);

create index brand_members_user_idx on public.brand_members (user_id);

-- ════════════════════════════════════════════════════════════════════════════
-- Products
-- ════════════════════════════════════════════════════════════════════════════
create table public.products (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9-]+$'),
  brand_id     uuid not null references public.brands (id) on delete cascade,
  name         text not null,
  price        numeric(10, 2) not null check (price > 0),      -- EGP
  category_id  text not null references public.categories (id),
  style        text not null references public.styles (key),
  colors       text[] not null check (cardinality(colors) > 0), -- colors[1] = main colour used for matching
  sizes        text[] not null check (cardinality(sizes) > 0),
  stock        int not null default 0 check (stock >= 0),
  fit          text,                                             -- oversized | boxy | relaxed | wide-leg | …
  tags         text[] not null default '{}',
  audience     text not null default 'unisex',
  is_new       boolean not null default false,
  popularity   int not null default 0,
  status       public.product_status not null default 'active',
  description  text not null,
  material     text,
  details      text[] not null default '{}',
  stage_color  text default '#e2dcd2',                          -- editorial backdrop colour
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index products_brand_idx    on public.products (brand_id);
create index products_category_idx on public.products (category_id);
create index products_status_idx   on public.products (status);
create index products_colors_idx   on public.products using gin (colors);
create index products_sizes_idx    on public.products using gin (sizes);

create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

create table public.product_images (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products (id) on delete cascade,
  url         text not null,                    -- public URL or storage path
  kind        public.image_kind not null default 'detail',
  alt         text not null,
  position    int not null default 0,
  created_at  timestamptz not null default now()
);

create index product_images_product_idx on public.product_images (product_id, position);

-- ════════════════════════════════════════════════════════════════════════════
-- Orders
-- ════════════════════════════════════════════════════════════════════════════
create sequence public.order_number_seq start 10500;

create table public.orders (
  id             uuid primary key default gen_random_uuid(),
  order_number   text not null unique default ('LK-' || nextval('public.order_number_seq')),
  customer_id    uuid references public.profiles (id) on delete set null,
  customer_name  text not null,
  email          text not null,
  phone          text not null,
  address        text not null,
  city           text not null,
  status         public.order_status not null default 'processing',
  subtotal       numeric(10, 2) not null default 0,
  shipping       numeric(10, 2) not null default 0,
  total          numeric(10, 2) generated always as (subtotal + shipping) stored,
  payment_method text not null default 'cash_on_delivery',
  is_demo        boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index orders_customer_idx on public.orders (customer_id, created_at desc);

create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();

-- Line items snapshot name/price/image so history survives catalogue edits.
create table public.order_items (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders (id) on delete cascade,
  product_id   uuid references public.products (id) on delete set null,
  brand_id     uuid not null references public.brands (id),
  name         text not null,
  price        numeric(10, 2) not null check (price >= 0),
  image        text,
  size         text not null,
  color        text not null,
  qty          int not null check (qty between 1 and 10),
  fulfillment  public.fulfillment_status not null default 'new',
  updated_at   timestamptz not null default now()
);

create index order_items_order_idx on public.order_items (order_id);
create index order_items_brand_idx on public.order_items (brand_id);

create trigger order_items_touch before update on public.order_items
  for each row execute function public.touch_updated_at();

-- ════════════════════════════════════════════════════════════════════════════
-- Marketplace settings (single row)
-- ════════════════════════════════════════════════════════════════════════════
create table public.marketplace_settings (
  id                      boolean primary key default true check (id),
  commission_rate         numeric(5, 2) not null default 18,
  free_shipping_threshold numeric(10, 2) not null default 3000,
  shipping_fee            numeric(10, 2) not null default 85,
  recommendations_enabled boolean not null default true,
  cross_brand_bonus       int not null default 5,
  updated_at              timestamptz not null default now()
);

insert into public.marketplace_settings default values;

-- ════════════════════════════════════════════════════════════════════════════
-- Helper functions for RLS (security definer → no policy recursion)
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.is_brand_member(p_brand uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.brand_members where brand_id = p_brand and user_id = auth.uid());
$$;

create or replace function public.brand_is_public(p_brand uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.brands where id = p_brand and status = 'approved');
$$;

create or replace function public.product_is_public(p_product uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.products p join public.brands b on b.id = p.brand_id
    where p.id = p_product and p.status = 'active' and b.status = 'approved'
  );
$$;

create or replace function public.product_brand(p_product uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select brand_id from public.products where id = p_product;
$$;

-- Safe text → uuid cast (storage folder names are not always uuids)
create or replace function public.try_uuid(p text)
returns uuid language plpgsql immutable as $$
begin
  return p::uuid;
exception when others then
  return null;
end $$;

-- ─── Guard triggers: things only admins may change ─────────────────────────
-- auth.uid() is null for trusted server contexts (SQL editor, service role, migrations).
create or replace function public.guard_brand_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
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

create trigger brands_guard before update on public.brands
  for each row execute function public.guard_brand_update();

create or replace function public.guard_product_update()
returns trigger language plpgsql as $$
begin
  if new.brand_id is distinct from old.brand_id and auth.uid() is not null and not public.is_admin() then
    raise exception 'Products cannot be moved to another brand';
  end if;
  return new;
end $$;

create trigger products_guard before update on public.products
  for each row execute function public.guard_product_update();

-- Customers may only edit their contact details, not their role.
create or replace function public.guard_profile_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_admin() then
    raise exception 'Role changes require an admin';
  end if;
  return new;
end $$;

create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_update();

-- ════════════════════════════════════════════════════════════════════════════
-- Row Level Security
-- ════════════════════════════════════════════════════════════════════════════
alter table public.profiles             enable row level security;
alter table public.categories           enable row level security;
alter table public.colors               enable row level security;
alter table public.styles               enable row level security;
alter table public.category_complements enable row level security;
alter table public.color_pairs          enable row level security;
alter table public.style_affinity       enable row level security;
alter table public.brands               enable row level security;
alter table public.brand_members        enable row level security;
alter table public.products             enable row level security;
alter table public.product_images       enable row level security;
alter table public.orders               enable row level security;
alter table public.order_items          enable row level security;
alter table public.marketplace_settings enable row level security;

-- Profiles
create policy "profiles: read own"    on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "profiles: update own"  on public.profiles for update using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- Lookup + engine tables: public read, admin write
do $$
declare t text;
begin
  foreach t in array array['categories', 'colors', 'styles', 'category_complements', 'color_pairs', 'style_affinity', 'marketplace_settings'] loop
    execute format('create policy "%1$s: public read" on public.%1$I for select using (true)', t);
    execute format('create policy "%1$s: admin write" on public.%1$I for all using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- Brands
create policy "brands: public sees approved" on public.brands for select
  using (status = 'approved' or public.is_brand_member(id) or applied_by = auth.uid() or public.is_admin());

-- Anyone signed in can apply; applications always start as pending.
create policy "brands: apply" on public.brands for insert to authenticated
  with check (status = 'pending' and applied_by = auth.uid());

create policy "brands: members edit profile" on public.brands for update
  using (public.is_brand_member(id) or public.is_admin())
  with check (public.is_brand_member(id) or public.is_admin());

create policy "brands: admin delete" on public.brands for delete using (public.is_admin());

-- Brand members
create policy "brand_members: read own" on public.brand_members for select
  using (user_id = auth.uid() or public.is_admin());
create policy "brand_members: admin manage" on public.brand_members for all
  using (public.is_admin()) with check (public.is_admin());

-- Products: storefront sees active products of approved brands; members see all of theirs.
create policy "products: public storefront" on public.products for select
  using ((status = 'active' and public.brand_is_public(brand_id)) or public.is_brand_member(brand_id) or public.is_admin());
create policy "products: members insert" on public.products for insert
  with check (public.is_brand_member(brand_id) or public.is_admin());
create policy "products: members update" on public.products for update
  using (public.is_brand_member(brand_id) or public.is_admin())
  with check (public.is_brand_member(brand_id) or public.is_admin());
create policy "products: members delete" on public.products for delete
  using (public.is_brand_member(brand_id) or public.is_admin());

-- Product images follow their product
create policy "product_images: read" on public.product_images for select
  using (public.product_is_public(product_id) or public.is_brand_member(public.product_brand(product_id)) or public.is_admin());
create policy "product_images: members write" on public.product_images for all
  using (public.is_brand_member(public.product_brand(product_id)) or public.is_admin())
  with check (public.is_brand_member(public.product_brand(product_id)) or public.is_admin());

-- Orders: customers read their own; admins read/update all.
-- Inserts go through place_order() only. Brands use brand_order_lines().
create policy "orders: customer reads own" on public.orders for select
  using (customer_id = auth.uid() or public.is_admin());
create policy "orders: admin update" on public.orders for update
  using (public.is_admin()) with check (public.is_admin());

create policy "order_items: read" on public.order_items for select
  using (
    public.is_admin()
    or public.is_brand_member(brand_id)
    or exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid())
  );
create policy "order_items: brand fulfilment" on public.order_items for update
  using (public.is_brand_member(brand_id) or public.is_admin())
  with check (public.is_brand_member(brand_id) or public.is_admin());

-- Brands may only touch the fulfilment column of their own lines.
revoke update on public.order_items from authenticated, anon;
grant update (fulfillment) on public.order_items to authenticated;

-- ════════════════════════════════════════════════════════════════════════════
-- Views
-- ════════════════════════════════════════════════════════════════════════════
-- Storefront catalogue with brand name and main image (respects RLS of caller).
create or replace view public.storefront_products
with (security_invoker = true) as
select
  p.*,
  b.slug  as brand_slug,
  b.name  as brand_name,
  (select pi.url from public.product_images pi where pi.product_id = p.id order by pi.position limit 1) as main_image
from public.products p
join public.brands b on b.id = p.brand_id
where p.status = 'active' and b.status = 'approved';

-- ════════════════════════════════════════════════════════════════════════════
-- RPC: place an order (prices + stock are read from the database, never the client)
-- items: [{ "product_id": uuid, "size": text, "color": text, "qty": int }]
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.place_order(p_customer jsonb, p_items jsonb)
returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  s        public.marketplace_settings;
  v_order  public.orders;
  v_item   jsonb;
  v_prod   public.products;
  v_sub    numeric(10, 2) := 0;
  v_qty    int;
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
    if v_prod.stock < v_qty then
      raise exception 'Only % left of %', v_prod.stock, v_prod.name;
    end if;
    if not (v_item ->> 'size') = any (v_prod.sizes) then
      raise exception 'Size % is not offered for %', v_item ->> 'size', v_prod.name;
    end if;
    if not (v_item ->> 'color') = any (v_prod.colors) then
      raise exception 'Colour % is not offered for %', v_item ->> 'color', v_prod.name;
    end if;

    insert into public.order_items (order_id, product_id, brand_id, name, price, image, size, color, qty)
    values (
      v_order.id, v_prod.id, v_prod.brand_id, v_prod.name, v_prod.price,
      (select url from public.product_images where product_id = v_prod.id order by position limit 1),
      v_item ->> 'size', v_item ->> 'color', v_qty
    );

    update public.products
    set stock = stock - v_qty, popularity = popularity + v_qty
    where id = v_prod.id;

    v_sub := v_sub + v_prod.price * v_qty;
  end loop;

  update public.orders
  set subtotal = v_sub,
      shipping = case when v_sub >= s.free_shipping_threshold then 0 else s.shipping_fee end
  where id = v_order.id
  returning * into v_order;

  return v_order;
end $$;

revoke all on function public.place_order(jsonb, jsonb) from public;
grant execute on function public.place_order(jsonb, jsonb) to anon, authenticated;

-- ════════════════════════════════════════════════════════════════════════════
-- RPC: a brand's order lines with shipping details — never other brands' lines
-- or the order's grand total.
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.brand_order_lines(p_brand uuid)
returns table (
  order_id uuid, order_number text, order_date timestamptz, order_status public.order_status,
  customer_name text, phone text, address text, city text,
  item_id uuid, product_id uuid, name text, price numeric, image text, size text, color text, qty int,
  fulfillment public.fulfillment_status
)
language sql stable security definer set search_path = public as $$
  select o.id, o.order_number, o.created_at, o.status,
         o.customer_name, o.phone, o.address, o.city,
         i.id, i.product_id, i.name, i.price, i.image, i.size, i.color, i.qty, i.fulfillment
  from public.order_items i
  join public.orders o on o.id = i.order_id
  where i.brand_id = p_brand
    and (public.is_brand_member(p_brand) or public.is_admin())
  order by o.created_at desc;
$$;

grant execute on function public.brand_order_lines(uuid) to authenticated;

-- Set fulfilment for all of a brand's lines in one order.
create or replace function public.set_brand_fulfillment(p_order uuid, p_brand uuid, p_status public.fulfillment_status)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_brand_member(p_brand) or public.is_admin()) then
    raise exception 'Not allowed';
  end if;
  update public.order_items set fulfillment = p_status where order_id = p_order and brand_id = p_brand;
end $$;

grant execute on function public.set_brand_fulfillment(uuid, uuid, public.fulfillment_status) to authenticated;

-- ════════════════════════════════════════════════════════════════════════════
-- RPC: rule-based outfit recommendations (mirrors src/lib/recommend.js)
-- Score = category weight + colour pair + style affinity + silhouette + cross-brand bonus
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.fit_volume(p_fit text)
returns int language sql immutable as $$
  select case p_fit
    when 'oversized' then 3 when 'wide-leg' then 3
    when 'boxy' then 2 when 'relaxed' then 2
    when 'slim' then 0 else 1 end;
$$;

create or replace function public.color_score(a text, b text)
returns int language sql stable set search_path = public as $$
  select coalesce(
    (select score from public.color_pairs where color_a = least(a, b) and color_b = greatest(a, b)),
    (select case
       when ca.family = cb.family then 14
       else least(
         case ca.family when 'light-neutral' then 22 when 'warm-neutral' then 22 when 'dark-neutral' then 20
                        when 'neutral' then 20 when 'denim' then 20 when 'earth' then 18 when 'cool' then 17 else 15 end,
         case cb.family when 'light-neutral' then 22 when 'warm-neutral' then 22 when 'dark-neutral' then 20
                        when 'neutral' then 20 when 'denim' then 20 when 'earth' then 18 when 'cool' then 17 else 15 end)
     end
     from public.colors ca, public.colors cb where ca.key = a and cb.key = b),
    12);
$$;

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
language sql stable security definer set search_path = public as $$
  with sel as (
    select p.* from public.products p where p.id = p_product and public.product_is_public(p.id)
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

grant execute on function public.get_recommendations(uuid, int, boolean) to anon, authenticated;

-- ════════════════════════════════════════════════════════════════════════════
-- RPC: admin dashboard stats
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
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

grant execute on function public.admin_overview() to authenticated;

-- ════════════════════════════════════════════════════════════════════════════
-- Storage: product images and brand assets
-- Upload paths: product-images/<brand_id>/<file>, brand-assets/<brand_id>/<file>
-- ════════════════════════════════════════════════════════════════════════════
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true), ('brand-assets', 'brand-assets', true)
on conflict (id) do nothing;

create policy "storage: public read lookr buckets" on storage.objects for select
  using (bucket_id in ('product-images', 'brand-assets'));

create policy "storage: brand members upload" on storage.objects for insert to authenticated
  with check (
    bucket_id in ('product-images', 'brand-assets')
    and (
      public.is_admin()
      or public.is_brand_member(public.try_uuid((storage.foldername(name))[1]))
      -- applicants upload a logo before their brand exists
      or (bucket_id = 'brand-assets' and (storage.foldername(name))[1] = 'applications')
    )
  );

create policy "storage: brand members manage" on storage.objects for update to authenticated
  using (bucket_id in ('product-images', 'brand-assets')
         and (public.is_admin() or public.is_brand_member(public.try_uuid((storage.foldername(name))[1]))));

create policy "storage: brand members delete" on storage.objects for delete to authenticated
  using (bucket_id in ('product-images', 'brand-assets')
         and (public.is_admin() or public.is_brand_member(public.try_uuid((storage.foldername(name))[1]))));
