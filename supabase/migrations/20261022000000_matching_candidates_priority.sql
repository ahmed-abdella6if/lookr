-- ════════════════════════════════════════════════════════════════════════════
-- LOOKR · Compatibility-ranked candidate quota
--
-- 20261021 gave every category its own quota of 40 and listed products whose colour
-- array overlapped a "good colours" list first, then by popularity. In a category with
-- more than 40 products that overlap test was too coarse (neutrals pass for almost any
-- source), ignored style, and counted sold-out colours — so an unpopular but excellent
-- match could still miss the quota.
--
-- Now the client sends the engine's own colour and style scores (already multiplied by
-- the configured weights) and each category's quota is filled by
--     best in-stock colour score + style score, then popularity, then id.
-- Same engine numbers, evaluated in one SQL statement (no N+1). SECURITY INVOKER:
-- RLS, visibility and stock filtering are unchanged.
-- ════════════════════════════════════════════════════════════════════════════

drop function if exists public.recommendation_candidates(text[], text[], int, uuid);

create or replace function public.recommendation_candidates(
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
                 -- colour-variant products: best colour that is actually in stock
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

revoke all on function public.recommendation_candidates(text[], jsonb, jsonb, int, uuid) from public;
grant execute on function public.recommendation_candidates(text[], jsonb, jsonb, int, uuid) to anon, authenticated;

-- ── Calibration of seeded category pairs ─────────────────────────────────────
-- The prototype's "→ shoes 14/30" and "top → accessories 8/30" were additive points in
-- the old scorer. In the tiered engine they fall below "acceptable" (0.5), so shoes could
-- never be recommended for jeans, trousers or tops. Raise only rows that still hold the
-- original seeded value; anything an admin has changed is left as it is.
update public.category_complements set weight = 18
where complement_id = 'shoes' and weight = 14
  and category_id in ('tshirts', 'shirts', 'knitwear', 'trousers', 'jeans');
update public.category_complements set weight = 15
where complement_id = 'accessories' and weight = 8
  and category_id in ('tshirts', 'shirts', 'knitwear');
