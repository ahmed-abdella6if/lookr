-- ════════════════════════════════════════════════════════════════════════════
-- LOOKR · Fair candidate selection for outfit matching
--
-- Before: products?category_id=in.(…)&order=popularity.desc&limit=120
--   → one popular, loosely compatible category (e.g. accessories for a T-shirt) could
--     fill the whole window, so the best partners (e.g. less popular beige trousers)
--     were never even scored.
-- Now: a per-category quota, and inside each category products in colours that pair
-- well with the selected colour come first, then popularity. Visibility is unchanged:
-- SECURITY INVOKER, so RLS still decides what each caller can see.
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.recommendation_candidates(
  p_categories   text[],
  p_colors       text[] default '{}',
  p_per_category int    default 40,
  p_exclude      uuid   default null
)
returns setof public.products
language sql stable security invoker set search_path = ''
as $$
  -- bounded inputs: at most 30 categories, 40 colours and 100 products per category
  with ranked as (
    select p.id,
           row_number() over (
             partition by p.category_id
             order by (p.colors && (coalesce(p_colors, '{}'::text[]))[1:40]) desc, p.popularity desc, p.id
           ) as rn
    from public.products p
    join public.brands b on b.id = p.brand_id and b.status = 'approved'
    where p.status = 'active'
      and p.stock > 0
      and p.category_id = any ((coalesce(p_categories, '{}'::text[]))[1:30])
      and (p_exclude is null or p.id <> p_exclude)
  )
  select p.*
  from public.products p
  join ranked r on r.id = p.id
  where r.rn <= least(greatest(coalesce(p_per_category, 40), 1), 100)
  order by p.category_id, r.rn;
$$;

revoke all on function public.recommendation_candidates(text[], text[], int, uuid) from public;
grant execute on function public.recommendation_candidates(text[], text[], int, uuid) to anon, authenticated;
