-- ════════════════════════════════════════════════════════════════════════════
-- LOOKR · Outfit matching engine v2
--
-- One engine: src/lib/matching (JS) is the only scorer. The database stores its
-- configuration, which admins edit without touching code:
--   • categories.role / accessory_group  → how any (new) category takes part in outfits
--   • category_complements / color_pairs / style_affinity  → curated rules (unchanged tables)
--   • marketplace_settings weights, thresholds, brand bonus/penalty
-- recommendation_config() returns all of it in one round trip.
--
-- The old SQL scorer (get_recommendations, color_score, fit_volume) was never used by
-- the storefront and disagreed with it; it is removed so there is a single source of truth.
-- Existing settings and rule rows are preserved.
-- ════════════════════════════════════════════════════════════════════════════

-- 1 · Category roles -----------------------------------------------------------
alter table public.categories
  add column if not exists role text,
  add column if not exists accessory_group text;

alter table public.categories drop constraint if exists categories_role_check;
alter table public.categories add constraint categories_role_check
  check (role is null or role in ('top', 'bottom', 'outerwear', 'one_piece', 'set', 'footwear', 'accessory', 'other'));

alter table public.categories drop constraint if exists categories_accessory_group_check;
alter table public.categories add constraint categories_accessory_group_check
  check (accessory_group is null or accessory_group ~ '^[a-z][a-z0-9-]{0,31}$');

comment on column public.categories.role is
  'Outfit role used by the matching engine. NULL = inferred from the category id (e.g. "dresses" → one_piece).';
comment on column public.categories.accessory_group is
  'For accessory categories: kind of accessory (bag, headwear, jewelry…). Two accessories only pair when kinds differ.';

-- only fill roles that are not set yet (keeps anything an admin already chose)
update public.categories c set role = v.role
from (values
  ('tshirts', 'top'), ('shirts', 'top'), ('knitwear', 'top'),
  ('trousers', 'bottom'), ('jeans', 'bottom'),
  ('jackets', 'outerwear'), ('shoes', 'footwear'), ('accessories', 'accessory')
) as v(id, role)
where c.id = v.id and c.role is null;

-- 2 · Engine settings -------------------------------------------------------------
alter table public.marketplace_settings
  add column if not exists weight_category    int not null default 30,
  add column if not exists weight_color       int not null default 30,
  add column if not exists weight_style       int not null default 25,
  add column if not exists weight_silhouette  int not null default 15,
  add column if not exists diversity_penalty  int not null default 4,
  add column if not exists min_strong_score     int not null default 60,
  add column if not exists min_acceptable_score int not null default 50,
  add column if not exists min_fallback_score   int not null default 45;

-- keep the current bonus, only bring it into the supported range
update public.marketplace_settings set cross_brand_bonus = least(greatest(cross_brand_bonus, 0), 10)
where cross_brand_bonus not between 0 and 10;

alter table public.marketplace_settings drop constraint if exists marketplace_settings_engine_check;
alter table public.marketplace_settings add constraint marketplace_settings_engine_check check (
  weight_category between 1 and 100
  and weight_color between 0 and 100
  and weight_style between 0 and 100
  and weight_silhouette between 0 and 100
  and cross_brand_bonus between 0 and 10
  and diversity_penalty between 0 and 10
  and min_strong_score between 0 and 100
  and min_acceptable_score between 0 and 100
  and min_fallback_score between 0 and 100
  and min_strong_score >= min_acceptable_score
  and min_acceptable_score >= min_fallback_score
);

-- 3 · Configuration in one call (public, read-only; same data the tables already expose) --
create or replace function public.recommendation_config()
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object(
    'settings', (
      select jsonb_build_object(
        'recommendations_enabled', s.recommendations_enabled,
        'cross_brand_bonus', s.cross_brand_bonus,
        'diversity_penalty', s.diversity_penalty,
        'weight_category', s.weight_category,
        'weight_color', s.weight_color,
        'weight_style', s.weight_style,
        'weight_silhouette', s.weight_silhouette,
        'min_strong_score', s.min_strong_score,
        'min_acceptable_score', s.min_acceptable_score,
        'min_fallback_score', s.min_fallback_score)
      from public.marketplace_settings s limit 1),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'role', c.role, 'accessory_group', c.accessory_group) order by c.sort_order, c.id)
      from public.categories c), '[]'::jsonb),
    'complements', coalesce((
      select jsonb_agg(jsonb_build_object('category_id', x.category_id, 'complement_id', x.complement_id, 'weight', x.weight))
      from public.category_complements x), '[]'::jsonb),
    'color_pairs', coalesce((
      select jsonb_agg(jsonb_build_object('color_a', x.color_a, 'color_b', x.color_b, 'score', x.score))
      from public.color_pairs x), '[]'::jsonb),
    'style_affinity', coalesce((
      select jsonb_agg(jsonb_build_object('style_a', x.style_a, 'style_b', x.style_b, 'score', x.score))
      from public.style_affinity x), '[]'::jsonb),
    'colors', coalesce((
      select jsonb_agg(jsonb_build_object('key', x.key, 'hex', x.hex, 'family', x.family))
      from public.colors x), '[]'::jsonb)
  );
$$;

revoke all on function public.recommendation_config() from public;
grant execute on function public.recommendation_config() to anon, authenticated;

-- 4 · Candidate lookup ------------------------------------------------------------
-- The product page fetches only purchasable products in compatible categories:
--   products?status=eq.active&stock=gt.0&category_id=in.(…)&order=popularity.desc&limit=N
-- RLS ("products: public storefront") still decides visibility.
create index if not exists products_reco_candidates_idx
  on public.products (category_id, popularity desc, id)
  where status = 'active' and stock > 0;

-- 5 · Remove the unused, divergent SQL scorer ------------------------------------
drop function if exists public.get_recommendations(uuid, int, boolean);
drop function if exists public.color_score(text, text);
drop function if exists public.fit_volume(text);
