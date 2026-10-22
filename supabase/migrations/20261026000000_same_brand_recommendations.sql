-- ════════════════════════════════════════════════════════════════════════════
-- LOOKR · "Complete your fit" recommends the viewed brand's products only
--
-- recommendation_candidates() now takes the brand as its first, required argument and
-- returns products of that brand only. With p_brand = NULL it returns nothing, so the
-- candidate query can no longer produce another brand's products at all. Ranking inside
-- the brand (engine colour/style scores per category quota), visibility (RLS), stock,
-- active-only and approved-brand filtering are unchanged.
-- The cart and WhatsApp ordering are unaffected: customers can still buy from several
-- brands, each brand receives its own order.
-- ════════════════════════════════════════════════════════════════════════════

drop function if exists public.recommendation_candidates(text[], jsonb, jsonb, int, uuid);

create or replace function public.recommendation_candidates(
  p_brand         uuid,
  p_categories    text[],
  p_color_scores  jsonb default '{}',
  p_style_scores  jsonb default '{}',
  p_per_category  int   default 40,
  p_exclude       uuid  default null
)
returns setof public.products
language sql stable security invoker set search_path = ''
as $$
  with params as (
    select
      case when jsonb_typeof(p_color_scores) = 'object' then p_color_scores else '{}'::jsonb end as cs,
      case when jsonb_typeof(p_style_scores) = 'object' then p_style_scores else '{}'::jsonb end as ss
  ),
  ranked as (
    select p.id,
           row_number() over (
             partition by p.category_id
             order by
               coalesce(
                 (select max(case when jsonb_typeof(params.cs -> v.color_key) = 'number' then (params.cs ->> v.color_key)::numeric end)
                    from public.product_variants v where v.product_id = p.id and v.stock > 0),
                 (select max(case when jsonb_typeof(params.cs -> c) = 'number' then (params.cs ->> c)::numeric end)
                    from unnest(p.colors) as c),
                 0)
               + coalesce(case when jsonb_typeof(params.ss -> p.style) = 'number' then (params.ss ->> p.style)::numeric end, 0)
               desc,
               p.popularity desc,
               p.id
           ) as rn
    from public.products p
    join public.brands b on b.id = p.brand_id and b.status = 'approved'
    cross join params
    where p_brand is not null
      and p.brand_id = p_brand                       -- same brand only
      and p.status = 'active'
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

revoke all on function public.recommendation_candidates(uuid, text[], jsonb, jsonb, int, uuid) from public;
grant execute on function public.recommendation_candidates(uuid, text[], jsonb, jsonb, int, uuid) to anon, authenticated;

-- serves "products of one brand, active, in stock" lookups
create index if not exists products_reco_brand_idx
  on public.products (brand_id, category_id, popularity desc, id)
  where status = 'active' and stock > 0;
