// Database integration tests: real migrations + seed in PGlite (in-memory Postgres).
// They do not touch the live Supabase project.

import { beforeAll, describe, expect, it } from 'vitest'
import { createDb } from './helpers/pglite.js'
import { buildConfig, candidateCategories, candidatePriorities, rankRecommendations, resolveColor } from '../src/lib/matching/index.js'
import { rowToBrand, rowToProduct } from '../src/services/mappers.js'
import { SEED_PRODUCTS } from '../src/data/products.js'
import { SEED_BRANDS } from '../src/data/brands.js'
import { INVALID as INVALID_REVIEW_URLS, VALID as VALID_REVIEW_URLS } from './fixtures-google-review.js'

const PUBLIC_BRAND_COLUMNS = ['id', 'slug', 'name', 'tagline', 'category', 'style', 'description', 'city', 'founded', 'campaign_image', 'campaign_alt', 'logo_url', 'accent', 'wordmark', 'status', 'whatsapp', 'google_review_url', 'website', 'applied_by', 'created_at', 'updated_at']
const ADMIN = '00000000-0000-0000-0000-00000000000a'
const SHOPPER = '00000000-0000-0000-0000-00000000000d'

// Same shape PostgREST returns for products?select=*,product_images(*),product_variants(*)
const PRODUCT_JSON = `
  to_jsonb(p) || jsonb_build_object(
    'product_images', coalesce((select jsonb_agg(to_jsonb(i)) from public.product_images i where i.product_id = p.id), '[]'::jsonb),
    'product_variants', coalesce((select jsonb_agg(to_jsonb(v)) from public.product_variants v where v.product_id = p.id), '[]'::jsonb)
  ) as row`

let t
beforeAll(async () => {
  t = await createDb()
  await t.db.exec(`insert into auth.users (id, email) values ('${ADMIN}', 'admin@lookr.test'), ('${SHOPPER}', 'shopper@lookr.test');
    update public.profiles set role = 'admin' where id = '${ADMIN}';`)
}, 60000)

async function loadAsAnon() {
  return t.as('anon', null, async () => {
    const config = (await t.rows('select public.recommendation_config() as c'))[0].c
    // the same public columns the storefront selects (contact details are not readable)
    const brands = (await t.rows(`select jsonb_build_object(${PUBLIC_BRAND_COLUMNS.map((c) => `'${c}', b.${c}`).join(', ')}) as row from public.brands b`)).map((r) => rowToBrand(r.row))
    const slugByBrandUuid = Object.fromEntries(brands.map((b) => [b.uuid, b.id]))
    return { config, brands, slugByBrandUuid }
  })
}

describe('matching migration', () => {
  it('applies on top of the existing schema and seed', () => {
    expect(t.migrations).toContain('20261020000000_matching_engine.sql')
    expect(t.migrations).toContain('20261022000000_matching_candidates_priority.sql')
  })

  it('removes the old SQL scorer so the JS engine is the only one', async () => {
    const fns = await t.rows(`select proname from pg_proc where pronamespace = 'public'::regnamespace and proname in ('get_recommendations', 'color_score', 'fit_volume')`)
    expect(fns).toEqual([])
  })

  it('gives every shipped category a role and keeps the existing settings', async () => {
    const cats = await t.rows('select id, role from public.categories order by sort_order')
    expect(cats.every((c) => c.role)).toBe(true)
    const s = (await t.rows('select cross_brand_bonus, commission_rate, weight_category, min_strong_score from public.marketplace_settings'))[0]
    expect(s).toMatchObject({ cross_brand_bonus: 5, weight_category: 30, min_strong_score: 60 })
    expect(Number(s.commission_rate)).toBe(18)
  })
})

describe('recommendation_config()', () => {
  it('is readable by anonymous shoppers and validates cleanly', async () => {
    const { config } = await loadAsAnon()
    expect(Object.keys(config)).toEqual(expect.arrayContaining(['settings', 'categories', 'complements', 'color_pairs', 'style_affinity', 'colors']))
    expect(config.settings).not.toHaveProperty('commission_rate') // only engine settings are exposed
    expect(buildConfig(config).warnings).toEqual([])
  })

  it('ranks the database catalogue exactly like demo mode (one engine, one config)', async () => {
    const { config, brands, slugByBrandUuid } = await loadAsAnon()
    const live = buildConfig(config)
    const demo = buildConfig()
    const source = 'nl-oversized-black-tee'
    const dbProducts = await t.as('anon', null, async () =>
      (await t.rows(`select ${PRODUCT_JSON} from public.products p`)).map((r) => rowToProduct(r.row, slugByBrandUuid)))
    const run = (products, brandList, cfg) => rankRecommendations({ source: products.find((p) => p.id === source), products, brands: brandList, config: cfg })
      .results.map((r) => [r.product.id, r.score, r.variant?.colorKey ?? r.colorKey])
    const fromDb = run(dbProducts, brands, live)
    expect(fromDb.length).toBeGreaterThan(2)
    expect(fromDb).toEqual(run(SEED_PRODUCTS, SEED_BRANDS, demo))
  })

  it('reflects admin changes immediately — weights and category rules', async () => {
    const before = buildConfig((await loadAsAnon()).config)
    await t.as('authenticated', ADMIN, async () => {
      await t.rows('update public.marketplace_settings set weight_style = 60, cross_brand_bonus = 2')
      await t.rows(`update public.category_complements set weight = 0 where category_id = 'tshirts' and complement_id = 'jeans'`)
    })
    const after = buildConfig((await loadAsAnon()).config)
    expect(after.weights.style).toBeGreaterThan(before.weights.style)
    expect(after.settings.crossBrandBonus).toBe(2)
    expect(after.overrides.tshirts.jeans).toBe(0)
    // restore for the other tests
    await t.as('authenticated', ADMIN, async () => {
      await t.rows('update public.marketplace_settings set weight_style = 25, cross_brand_bonus = 5')
      await t.rows(`update public.category_complements set weight = 28 where category_id = 'tshirts' and complement_id = 'jeans'`)
    })
  })
})

describe('permissions and validation', () => {
  it('shoppers cannot change engine settings or category roles', async () => {
    for (const [role, uid] of [['anon', null], ['authenticated', SHOPPER]]) {
      await t.as(role, uid, async () => {
        const a = await t.db.query('update public.marketplace_settings set weight_color = 99')
        const b = await t.db.query(`update public.categories set role = 'other' where id = 'tshirts'`)
        expect(a.affectedRows).toBe(0)
        expect(b.affectedRows).toBe(0)
      })
    }
    expect((await t.rows(`select role from public.categories where id = 'tshirts'`))[0].role).toBe('top')
  })

  it('rejects invalid settings and roles at the database level', async () => {
    await expect(t.rows('update public.marketplace_settings set min_strong_score = 40, min_acceptable_score = 70')).rejects.toThrow()
    await expect(t.rows('update public.marketplace_settings set weight_category = 0')).rejects.toThrow()
    await expect(t.rows('update public.marketplace_settings set cross_brand_bonus = 50')).rejects.toThrow()
    await expect(t.rows(`update public.categories set role = 'hat-stand' where id = 'tshirts'`)).rejects.toThrow()
  })

  it('a new category with no role still gets recommendations through inference', async () => {
    await t.rows(`insert into public.categories (id, label, singular, sort_order) values ('dresses', 'Dresses', 'dress', 20)`)
    const config = buildConfig((await loadAsAnon()).config)
    expect(config.warnings.map((w) => w.code)).toContain('missing-role')
    // inferred as a one-piece: footwear, outerwear and accessories — no tops or bottoms
    expect(candidateCategories('dresses', ['tshirts', 'jeans', 'shoes', 'jackets', 'accessories'], config)).toEqual(['shoes', 'jackets', 'accessories'])
    await t.rows(`delete from public.categories where id = 'dresses'`)
  })
})

describe('candidate query (what the product page fetches)', () => {
  it('returns only purchasable products from approved brands, in the requested categories', async () => {
    const rows = await t.as('anon', null, () => t.rows(`
      select p.slug, p.status, p.stock, b.status as brand_status, p.category_id
      from public.products p join public.brands b on b.id = p.brand_id
      where p.status = 'active' and p.stock > 0 and p.category_id = any($1)
      order by p.popularity desc, p.id limit 120`, [['trousers', 'jeans']]))
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((r) => r.status === 'active' && r.stock > 0 && r.brand_status === 'approved' && ['trousers', 'jeans'].includes(r.category_id))).toBe(true)
  })

  it('has a partial index for it', async () => {
    const idx = await t.rows(`select indexdef from pg_indexes where indexname = 'products_reco_candidates_idx'`)
    expect(idx[0].indexdef).toMatch(/WHERE .*status.*stock/)
  })
})

describe('online checkout is retired', () => {
  it('customers (anonymous or signed in) can no longer place orders through the API', async () => {
    const { tee, white } = (await t.rows(`
      select p.id as tee, v.id as white from public.products p join public.product_variants v on v.product_id = p.id
      where p.slug = 'nl-oversized-black-tee' and v.color_key = 'off-white'`))[0]
    const customer = { name: 'Guest', email: 'g@lookr.test', phone: '1', address: 'Street 1', city: 'Cairo' }
    const items = JSON.stringify([{ product_id: tee, variant_id: white, size: 'M', color: 'off-white', qty: 1 }])
    const before = (await t.rows('select count(*)::int n from public.orders'))[0].n
    await t.as('anon', null, () => expect(t.rows('select public.place_order($1, $2)', [customer, items])).rejects.toThrow(/permission denied/))
    await t.as('authenticated', SHOPPER, () => expect(t.rows('select public.place_order($1, $2)', [customer, items])).rejects.toThrow(/permission denied/))
    expect((await t.rows('select count(*)::int n from public.orders'))[0].n).toBe(before)
  })

  it('existing orders stay readable to the people who could read them before', async () => {
    expect((await t.rows('select count(*)::int n from public.orders'))[0].n).toBeGreaterThan(0) // seeded history kept
    await t.as('anon', null, async () => expect((await t.rows('select count(*)::int n from public.orders'))[0].n).toBe(0))
  })
})

describe('brand WhatsApp numbers', () => {
  const OWNER = '00000000-0000-0000-0000-00000000000b'
  const OTHER = '00000000-0000-0000-0000-00000000000e'
  const APPLICANT = '00000000-0000-0000-0000-00000000000f'
  beforeAll(async () => {
    await t.db.exec(`insert into auth.users (id, email) values ('${OWNER}', 'owner@northline.test'), ('${OTHER}', 'owner@studio.test'), ('${APPLICANT}', 'new@brand.test');
      insert into public.brand_members (brand_id, user_id) select id, '${OWNER}' from public.brands where slug = 'northline';
      insert into public.brand_members (brand_id, user_id) select id, '${OTHER}' from public.brands where slug = 'studio-form';`)
  })
  const wa = async (slug) => (await t.rows('select whatsapp from public.brands where slug = $1', [slug]))[0].whatsapp

  it('existing brands start without a number (the contact phone is not copied)', async () => {
    expect(await wa('northline')).toBeNull()
  })

  it('normalises any reasonable input to wa.me digits and rejects junk', async () => {
    const n = async (v) => (await t.rows('select private.normalize_whatsapp($1) as v', [v]))[0].v
    expect(await n('+20 100 123 4567')).toBe('201001234567')
    expect(await n('0020-100-123-4567')).toBe('201001234567')
    expect(await n('01001234567')).toBe('201001234567')
    expect(await n('+44 (20) 7946 0958')).toBe('442079460958')
    expect(await n('call me')).toBeNull()
    expect(await n('12345')).toBeNull()
    expect(await n('+0 100 123 4567')).toBeNull()
  })

  it('a brand owner can set and change only their own number', async () => {
    await t.as('authenticated', OWNER, async () => {
      await t.rows(`update public.brands set whatsapp = '+20 100 555 0101' where slug = 'northline'`)
      const other = await t.db.query(`update public.brands set whatsapp = '201000000000' where slug = 'studio-form'`)
      expect(other.affectedRows).toBe(0)
      await expect(t.rows(`update public.brands set whatsapp = 'not a number' where slug = 'northline'`)).rejects.toThrow(/valid WhatsApp/)
    })
    expect(await wa('northline')).toBe('201005550101')
    expect(await wa('studio-form')).toBeNull()
    // anonymous visitors can read it for approved brands (the bag needs it) but not change it
    await t.as('anon', null, async () => {
      expect((await t.rows(`select whatsapp from public.brands where slug = 'northline'`))[0].whatsapp).toBe('201005550101')
      expect((await t.db.query(`update public.brands set whatsapp = '201000000000' where slug = 'northline'`)).affectedRows).toBe(0)
    })
  })

  it('admins keep their existing permissions', async () => {
    await t.as('authenticated', ADMIN, () => t.rows(`update public.brands set whatsapp = '01001112222' where slug = 'studio-form'`))
    expect(await wa('studio-form')).toBe('201001112222')
    await t.as('authenticated', ADMIN, () => t.rows(`update public.brands set whatsapp = null where slug = 'studio-form'`))
    expect(await wa('studio-form')).toBeNull()
  })

  it('brand applications require a valid WhatsApp number and store it normalised', async () => {
    const app = { name: 'Nile Thread', description: 'Small-batch Egyptian cotton basics, cut in Cairo.', contact_name: 'Mona', email: 'mona@nile.test', category: 'Contemporary', campaign_image: 'https://example.test/cover.jpg' }
    await t.as('authenticated', APPLICANT, async () => {
      await expect(t.rows('select public.submit_brand_application($1)', [app])).rejects.toThrow(/valid WhatsApp/)
      await expect(t.rows('select public.submit_brand_application($1)', [{ ...app, whatsapp: '555' }])).rejects.toThrow(/valid WhatsApp/)
      await t.rows('select public.submit_brand_application($1)', [{ ...app, whatsapp: '+20 122 333 4444' }])
    })
    expect((await t.rows(`select whatsapp, status from public.brands where name = 'NILE THREAD'`))[0]).toEqual({ whatsapp: '201223334444', status: 'pending' })
  })
})

describe('recommendation_candidates() — fair candidate selection', () => {
  const blackTee = { id: 'probe-tee', name: 'Probe Tee', brandId: 'northline', category: 'tshirts', style: 'minimal', fit: 'regular', colors: ['black'], stock: 1, status: 'active' }
  const priorities = () => {
    const cfg = buildConfig()
    return candidatePriorities(blackTee, resolveColor('black', cfg), cfg)
  }
  const call = (cats, prio = priorities(), per = 40) => t.as('anon', null, () =>
    t.rows(`select slug, category_id, colors, style, popularity from public.recommendation_candidates((select id from public.brands where slug = 'northline'), $1, $2, $3, $4)`, [cats, prio.colors, prio.styles, per]))

  beforeAll(async () => {
    // a crowding scenario: 150 very popular accessories, 60 popular navy trousers,
    // and 10 unpopular beige trousers (the best partners for a black T-shirt)
    await t.db.exec(`
      insert into public.products (slug, brand_id, name, price, category_id, style, colors, sizes, stock, popularity, description, tags)
      select 'crowd-acc-' || g, (select id from public.brands where slug = 'northline'), 'Crowd Bag ' || g, 100, 'accessories', 'minimal', array['black'], array['OS'], 5, 5000 - g, 'x', array['bag']
      from generate_series(1, 150) g;
      insert into public.products (slug, brand_id, name, price, category_id, style, colors, sizes, stock, popularity, description)
      select 'crowd-navy-' || g, (select id from public.brands where slug = 'northline'), 'Crowd Navy Trousers ' || g, 100, 'trousers', 'minimal', array['navy'], array['M'], 5, 4000 - g, 'x'
      from generate_series(1, 60) g;
      insert into public.products (slug, brand_id, name, price, category_id, style, colors, sizes, stock, popularity, description)
      select 'crowd-beige-' || g, (select id from public.brands where slug = 'northline'), 'Crowd Beige Trousers ' || g, 100, 'trousers', 'minimal', array['beige'], array['M'], 5, g, 'x'
      from generate_series(1, 10) g;`)
  })

  it('reproduces the old crowding problem with a plain popularity window', async () => {
    const old = await t.as('anon', null, () => t.rows(`
      select slug from public.products where status = 'active' and stock > 0 and category_id = any($1)
      order by popularity desc, id limit 120`, [['trousers', 'accessories']]))
    expect(old.some((r) => r.slug.startsWith('crowd-beige'))).toBe(false)
  })

  it('gives each category its own quota and lists well-matching colours first', async () => {
    const rows = await call(['trousers', 'accessories'], priorities(), 40)
    const byCat = rows.reduce((m, r) => ((m[r.category_id] = (m[r.category_id] ?? 0) + 1), m), {})
    expect(byCat.accessories).toBe(40)
    expect(byCat.trousers).toBe(40)
    expect(rows.filter((r) => r.slug.startsWith('crowd-beige')).length).toBe(10)
    // within trousers, products are ordered by the engine's weighted colour + style score
    const prio = priorities()
    const value = (r) => Math.max(0, ...r.colors.map((c) => prio.colors[c] ?? 0)) + (prio.styles[r.style] ?? 0)
    const trousers = rows.filter((r) => r.category_id === 'trousers').map(value)
    for (let i = 1; i < trousers.length; i++) expect(trousers[i - 1]).toBeGreaterThanOrEqual(trousers[i] - 1e-9)
  })

  it('the engine on that pool picks the best partners again', async () => {
    const { config, brands, slugByBrandUuid } = await loadAsAnon()
    const pool = await t.as('anon', null, async () => (await t.rows(
      `select ${PRODUCT_JSON} from public.recommendation_candidates((select id from public.brands where slug = 'northline'), $1, $2, $3, 40) p`, [['trousers', 'accessories'], priorities().colors, priorities().styles]))
      .map((r) => rowToProduct(r.row, slugByBrandUuid)))
    const r = rankRecommendations({ source: blackTee, products: pool, brands, config: buildConfig(config) })
    expect(r.results[0].product.id.startsWith('crowd-beige')).toBe(true)
  })

  it('bounds its inputs and never returns hidden, sold-out or unapproved-brand products', async () => {
    expect((await call(['trousers'], priorities(), 100000)).length).toBeLessThanOrEqual(100)
    expect(await call([])).toEqual([])
    expect(await call(null, { colors: null, styles: null })).toEqual([])
    // malformed score objects are ignored, not an error
    expect((await call(['trousers'], { colors: { beige: 'DROP TABLE' }, styles: [] })).length).toBeGreaterThan(0)
    await t.db.exec(`
      update public.products set status = 'hidden' where slug = 'crowd-beige-1';
      update public.products set stock = 0 where slug = 'crowd-beige-2';`)
    const slugs = (await call(['trousers'], priorities(), 100)).map((r) => r.slug)
    expect(slugs).not.toContain('crowd-beige-1')
    expect(slugs).not.toContain('crowd-beige-2')
    const statuses = await t.as('anon', null, () => t.rows(`
      select distinct b.status from public.recommendation_candidates((select id from public.brands where slug = 'northline'), $1, '{}', '{}', 100) p join public.brands b on b.id = p.brand_id`, [['trousers', 'jeans', 'tshirts']]))
    expect(statuses.map((s) => s.status)).toEqual(['approved'])
  })

  it('a category with more than 40 good-colour products still includes the best-styled ones', async () => {
    // 80 popular beige streetwear jeans and 5 unpopular beige minimal jeans: colour is
    // perfect for all of them, so only style tells them apart
    await t.db.exec(`
      insert into public.products (slug, brand_id, name, price, category_id, style, colors, sizes, stock, popularity, description)
      select 'scale-sport-' || g, (select id from public.brands where slug = 'northline'), 'Scale Sport Jogger ' || g, 100, 'jeans', 'streetwear', array['beige'], array['M'], 5, 9000 - g, 'x'
      from generate_series(1, 80) g;
      insert into public.products (slug, brand_id, name, price, category_id, style, colors, sizes, stock, popularity, description)
      select 'scale-minimal-' || g, (select id from public.brands where slug = 'northline'), 'Scale Minimal Jean ' || g, 100, 'jeans', 'minimal', array['beige'], array['M'], 5, g, 'x'
      from generate_series(1, 5) g;`)
    // what the previous version did: colour-overlap first, then popularity → the 5 miss the quota
    const before = await t.as('anon', null, () => t.rows(`
      select slug from (
        select p.slug, row_number() over (partition by p.category_id order by (p.colors && $2::text[]) desc, p.popularity desc, p.id) rn
        from public.products p join public.brands b on b.id = p.brand_id and b.status = 'approved'
        where p.status = 'active' and p.stock > 0 and p.category_id = any($1)) x where rn <= 40`, [['jeans'], ['beige', 'olive', 'camel', 'grey', 'white']]))
    expect(before.filter((r) => r.slug.startsWith('scale-minimal')).length).toBe(0)
    // now: ranked by the engine's own colour + style scores
    const after = await call(['jeans'], priorities(), 40)
    expect(after.filter((r) => r.slug.startsWith('scale-minimal')).length).toBe(5)
    // and those are exactly the products the engine ranks first
    const { config, brands, slugByBrandUuid } = await loadAsAnon()
    const pool = await t.as('anon', null, async () => (await t.rows(
      `select ${PRODUCT_JSON} from public.recommendation_candidates((select id from public.brands where slug = 'northline'), $1, $2, $3, 40) p`, [['jeans'], priorities().colors, priorities().styles]))
      .map((r) => rowToProduct(r.row, slugByBrandUuid)))
    const top = rankRecommendations({ source: blackTee, products: pool, brands, config: buildConfig(config) }).results
    expect(top[0].product.id.startsWith('scale-minimal')).toBe(true)
  })

  it('ranks colour-variant products by a colour that is actually in stock', async () => {
    // beige variant sold out, navy in stock
    await t.db.exec(`
      insert into public.products (slug, brand_id, name, price, category_id, style, colors, sizes, stock, popularity, description)
      values ('variant-probe', (select id from public.brands where slug = 'northline'), 'Variant Probe Jeans', 100, 'jeans', 'minimal', array['beige','navy'], array['M'], 0, 0, 'x');
      insert into public.product_variants (product_id, color_key, name, hex, stock, position) values
        ((select id from public.products where slug = 'variant-probe'), 'beige', 'Beige', '#cbb895', 0, 0),
        ((select id from public.products where slug = 'variant-probe'), 'navy', 'Navy', '#1f2a44', 3, 1);`)
    const rows = await call(['jeans'], priorities(), 100)
    const probe = rows.findIndex((r) => r.slug === 'variant-probe')
    const minimalBeige = rows.findIndex((r) => r.slug === 'scale-minimal-1')
    expect(probe).toBeGreaterThan(-1)
    // ranked on navy (in stock), so below the in-stock beige minimal jeans
    expect(probe).toBeGreaterThan(minimalBeige)
  })

  it('uses the partial candidate index once the catalogue is large', async () => {
    await t.db.exec(`
      insert into public.products (slug, brand_id, name, price, category_id, style, colors, sizes, stock, popularity, description)
      select 'bulk-' || g, (select id from public.brands where slug = 'northline'), 'Bulk ' || g, 100,
             (array['tshirts','shirts','knitwear','jackets','shoes'])[1 + g % 5], 'minimal', array['grey'], array['M'],
             case when g % 4 = 0 then 0 else 5 end, g % 1000, 'x'
      from generate_series(1, 20000) g;
      analyze public.products;`)
    const plan = (rows) => rows.map((r) => r['QUERY PLAN']).join('\n')
    // the query shape recommendation_candidates() runs: one brand, compatible categories, buyable
    const body = plan(await t.rows(`explain
      select p.id from public.products p join public.brands b on b.id = p.brand_id and b.status = 'approved'
      where p.brand_id = (select id from public.brands where slug = 'northline')
        and p.status = 'active' and p.stock > 0 and p.category_id = any(array['trousers','jeans'])`))
    expect(body).toMatch(/products_reco_(brand|candidates)_idx/)
    // a 20,000-product catalogue is never scanned in full for one brand's candidates
    expect(body).not.toMatch(/Seq Scan on products/)
  })
})

describe('curated rule tables are admin-only', () => {
  it('shoppers cannot add, change or delete colour pairs or style affinity', async () => {
    for (const [role, uid] of [['anon', null], ['authenticated', SHOPPER]]) {
      await t.as(role, uid, async () => {
        await expect(t.rows(`insert into public.color_pairs (color_a, color_b, score) values ('grey', 'rust', 30)`)).rejects.toThrow()
        expect((await t.db.query(`update public.color_pairs set score = 0 where color_a = 'beige' and color_b = 'black'`)).affectedRows).toBe(0)
        expect((await t.db.query(`delete from public.color_pairs where color_a = 'beige' and color_b = 'black'`)).affectedRows).toBe(0)
        await expect(t.rows(`insert into public.style_affinity (style_a, style_b, score) values ('minimal', 'utility', 0)
          on conflict (style_a, style_b) do update set score = 0`)).rejects.toThrow()
      })
    }
    expect((await t.rows(`select score from public.color_pairs where color_a = 'beige' and color_b = 'black'`))[0].score).toBe(30)
    expect((await t.rows(`select score from public.style_affinity where style_a = 'minimal' and style_b = 'utility'`))[0].score).toBe(12)
  })

  it('admins can edit them, within the allowed range, and the engine picks the change up', async () => {
    await t.as('authenticated', ADMIN, async () => {
      await t.rows(`insert into public.color_pairs (color_a, color_b, score) values ('grey', 'rust', 7)
        on conflict (color_a, color_b) do update set score = excluded.score`)
      await expect(t.rows(`update public.color_pairs set score = 31 where color_a = 'grey' and color_b = 'rust'`)).rejects.toThrow()
      await expect(t.rows(`insert into public.color_pairs (color_a, color_b, score) values ('rust', 'grey', 5)`)).rejects.toThrow() // a <= b
    })
    const cfg = buildConfig((await loadAsAnon()).config)
    expect(cfg.colorPairs['rust|grey']).toBeCloseTo(7 / 30)
    await t.as('authenticated', ADMIN, () => t.rows(`delete from public.color_pairs where color_a = 'grey' and color_b = 'rust'`))
  })
})

describe('brand contact privacy', () => {
  const MEMBER = '00000000-0000-0000-0000-00000000000b' // NORTHLINE member (added in the WhatsApp tests)
  const private_ = ['contact_name', 'email', 'phone', 'review_note', 'reviewed_by', 'reviewed_at']

  it('anonymous visitors and shoppers can read storefront columns and the WhatsApp number, not contact details', async () => {
    for (const [role, uid] of [['anon', null], ['authenticated', SHOPPER]]) {
      await t.as(role, uid, async () => {
        const rows = await t.rows(`select ${PUBLIC_BRAND_COLUMNS.join(', ')} from public.brands where status = 'approved'`)
        expect(rows.length).toBeGreaterThan(0)
        for (const col of private_) {
          await expect(t.rows(`select ${col} from public.brands limit 1`)).rejects.toThrow(/permission denied/)
        }
        await expect(t.rows('select * from public.brands limit 1')).rejects.toThrow(/permission denied/)
      })
    }
    await t.as('anon', null, () => expect(t.rows('select * from public.brand_private_details()')).rejects.toThrow(/permission denied/))
    expect(await t.as('authenticated', SHOPPER, () => t.rows('select * from public.brand_private_details()'))).toEqual([])
  })

  it('admins see every brand\'s contact details; members only their own brand', async () => {
    const all = await t.as('authenticated', ADMIN, () => t.rows('select id, email from public.brand_private_details()'))
    expect(all.length).toBe((await t.rows('select count(*)::int n from public.brands'))[0].n)
    expect(all.every((r) => r.email)).toBe(true)
    const mine = await t.as('authenticated', MEMBER, () => t.rows(`
      select d.email, b.slug from public.brand_private_details() d join public.brands b on b.id = d.id`))
    expect(mine.map((r) => r.slug)).toEqual(['northline'])
  })

  it('brand owners can still edit their profile and WhatsApp number', async () => {
    await t.as('authenticated', MEMBER, () => t.rows(`update public.brands set tagline = 'Quiet uniform', whatsapp = '+20 100 555 0101' where slug = 'northline'`))
    const row = (await t.rows(`select tagline, whatsapp from public.brands where slug = 'northline'`))[0]
    expect(row).toEqual({ tagline: 'Quiet uniform', whatsapp: '201005550101' })
  })
})

describe('brand Google review links', () => {
  const OWNER = '00000000-0000-0000-0000-00000000000b' // NORTHLINE member
  const OTHER = '00000000-0000-0000-0000-00000000000e' // STUDIO FORM member
  const NEW_APPLICANT = '00000000-0000-0000-0000-000000000010'
  const link = async (slug) => (await t.rows('select google_review_url from public.brands where slug = $1', [slug]))[0].google_review_url
  beforeAll(async () => { await t.db.exec(`insert into auth.users (id, email) values ('${NEW_APPLICANT}', 'reviews@brand.test')`) })

  it('the database accepts and rejects exactly what the form does', async () => {
    for (const [input, stored] of VALID_REVIEW_URLS) {
      expect((await t.rows('select private.normalize_google_review_url($1) as v', [input]))[0].v).toBe(stored)
    }
    for (const input of INVALID_REVIEW_URLS) {
      expect((await t.rows('select private.normalize_google_review_url($1) as v', [input]))[0].v).toBeNull()
    }
  })

  it('existing brands start without a link', async () => {
    expect(await link('offgrid')).toBeNull()
  })

  it("owners set only their own brand's link; two brands keep different links", async () => {
    await t.as('authenticated', OWNER, async () => {
      await t.rows(`update public.brands set google_review_url = 'maps.app.goo.gl/NORTH123' where slug = 'northline'`)
      expect((await t.db.query(`update public.brands set google_review_url = 'https://g.page/r/HIJACK/review' where slug = 'studio-form'`)).affectedRows).toBe(0)
      await expect(t.rows(`update public.brands set google_review_url = 'https://evil.example/maps' where slug = 'northline'`)).rejects.toThrow(/Google Maps or Google review link/)
    })
    await t.as('authenticated', OTHER, () => t.rows(`update public.brands set google_review_url = 'https://g.page/r/STUDIO456/review' where slug = 'studio-form'`))
    expect(await link('northline')).toBe('https://maps.app.goo.gl/NORTH123')
    expect(await link('studio-form')).toBe('https://g.page/r/STUDIO456/review')
  })

  it('anyone can read the link (storefront button) but shoppers cannot change it', async () => {
    for (const [role, uid] of [['anon', null], ['authenticated', SHOPPER]]) {
      await t.as(role, uid, async () => {
        expect((await t.rows(`select google_review_url from public.brands where slug = 'northline'`))[0].google_review_url).toBe('https://maps.app.goo.gl/NORTH123')
        expect((await t.db.query(`update public.brands set google_review_url = 'https://g.page/r/X/review' where slug = 'northline'`)).affectedRows).toBe(0)
      })
    }
  })

  it('admins manage links for any brand, including clearing them', async () => {
    await t.as('authenticated', ADMIN, () => t.rows(`update public.brands set google_review_url = 'https://www.google.com/maps/place/Offgrid' where slug = 'offgrid'`))
    expect(await link('offgrid')).toBe('https://www.google.com/maps/place/Offgrid')
    await t.as('authenticated', ADMIN, () => t.rows(`update public.brands set google_review_url = '' where slug = 'offgrid'`))
    expect(await link('offgrid')).toBeNull()
  })

  it('applications may include a valid link, reject unsafe ones, and work without one', async () => {
    const app = { name: 'Delta Knit', description: 'Hand-finished knitwear from the Nile Delta, small runs.', contact_name: 'Sara', email: 'sara@delta.test', category: 'Contemporary', whatsapp: '+20 122 444 5555', campaign_image: 'https://example.test/cover.jpg' }
    await t.as('authenticated', NEW_APPLICANT, async () => {
      await expect(t.rows('select public.submit_brand_application($1)', [{ ...app, google_review_url: 'javascript:alert(1)' }])).rejects.toThrow(/Google Maps or Google review link/)
      await t.rows('select public.submit_brand_application($1)', [{ ...app, google_review_url: 'maps.app.goo.gl/DELTA789' }])
    })
    expect((await t.rows(`select google_review_url from public.brands where name = 'DELTA KNIT'`))[0].google_review_url).toBe('https://maps.app.goo.gl/DELTA789')
    // the earlier application in this suite (no link) was stored with NULL
    expect((await t.rows(`select google_review_url from public.brands where name = 'NILE THREAD'`))[0].google_review_url).toBeNull()
  })
})

describe('Complete your fit: same brand only (database)', () => {
  const brandId = async (slug) => (await t.rows('select id from public.brands where slug = $1', [slug]))[0].id
  const candidates = (brand, cats) => t.as('anon', null, () => t.rows(`
    select p.slug, b.slug as brand from public.recommendation_candidates($1, $2, '{}', '{}', 100) p join public.brands b on b.id = p.brand_id`, [brand, cats]))
  const ALL = ['tshirts', 'shirts', 'knitwear', 'trousers', 'jeans', 'jackets', 'shoes', 'accessories']

  it('returns only the requested brand, for every approved brand', async () => {
    for (const slug of ['northline', 'studio-form', 'offgrid', 'stillform', 'object-09']) {
      const rows = await candidates(await brandId(slug), ALL)
      expect(rows.every((r) => r.brand === slug)).toBe(true)
    }
  })

  it('without a brand it returns nothing (cross-brand candidates are impossible)', async () => {
    expect(await candidates(null, ALL)).toEqual([])
    expect(await candidates('00000000-0000-0000-0000-000000000000', ALL)).toEqual([])
  })

  it('a suspended brand gets no candidates, and the old any-brand signature is gone', async () => {
    expect(await candidates(await brandId('vanta'), ALL)).toEqual([])
    const sigs = (await t.rows(`select pg_get_function_identity_arguments(oid) as a from pg_proc where proname = 'recommendation_candidates'`)).map((r) => r.a)
    expect(sigs).toHaveLength(1)
    expect(sigs[0]).toMatch(/^p_brand uuid, p_categories text\[\]/)
  })

  it('the engine on the database pool for a real product recommends only that brand', async () => {
    const { config, brands, slugByBrandUuid } = await loadAsAnon()
    const cfg = buildConfig(config)
    const all = await t.as('anon', null, async () =>
      (await t.rows(`select ${PRODUCT_JSON} from public.products p`)).map((r) => rowToProduct(r.row, slugByBrandUuid)))
    for (const slug of ['nl-oversized-black-tee', 'sf-beige-relaxed-cargo', 'og-charcoal-wide-jeans']) {
      const source = all.find((p) => p.id === slug)
      const pool = await t.as('anon', null, async () => (await t.rows(
        `select ${PRODUCT_JSON} from public.recommendation_candidates($1, $2, '{}', '{}', 40) p`, [source.brandUuid, ALL]))
        .map((r) => rowToProduct(r.row, slugByBrandUuid)))
      const r = rankRecommendations({ source, products: pool, brands, config: cfg, sameBrandOnly: true })
      expect(r.results.every((x) => x.product.brandId === source.brandId)).toBe(true)
      expect(r.results.some((x) => x.product.id === source.id)).toBe(false)
    }
  })
})

describe('launch hardening', () => {
  const OWNER = '00000000-0000-0000-0000-00000000000b' // NORTHLINE member
  const nlLine = async () => (await t.rows(`
    select i.id, i.price, i.qty, i.fulfillment from public.order_items i
    where i.brand_id = (select id from public.brands where slug = 'northline') order by i.id limit 1`))[0]

  it('brand members can update only the fulfilment status of their own order lines', async () => {
    const line = await nlLine()
    expect(line).toBeTruthy()
    await t.as('authenticated', OWNER, async () => {
      await expect(t.rows('update public.order_items set price = 1 where id = $1', [line.id])).rejects.toThrow(/permission denied/)
      await expect(t.rows('update public.order_items set qty = 99 where id = $1', [line.id])).rejects.toThrow(/permission denied/)
      await t.rows(`update public.order_items set fulfillment = 'packed' where id = $1`, [line.id])
    })
    const after = await nlLine()
    expect(Number(after.price)).toBe(Number(line.price))
    expect(after.qty).toBe(line.qty)
    expect(after.fulfillment).toBe('packed')
    // the dashboard's own path still works
    await t.as('authenticated', OWNER, () => t.rows(`select public.set_brand_fulfillment((select order_id from public.order_items where id = $1), (select id from public.brands where slug = 'northline'), 'shipped')`, [line.id]))
    expect((await nlLine()).fulfillment).toBe('shipped')
  })

  it('brand members cannot change review metadata on their brand; admins can', async () => {
    await t.as('authenticated', OWNER, async () => {
      for (const set of [`review_note = 'approved by me'`, `applied_by = '${OWNER}'`, `reviewed_at = now()`, `reviewed_by = '${OWNER}'`]) {
        await expect(t.rows(`update public.brands set ${set} where slug = 'northline'`)).rejects.toThrow(/review details/)
      }
      await t.rows(`update public.brands set tagline = 'Still editable' where slug = 'northline'`) // normal profile edits still work
    })
    await t.as('authenticated', ADMIN, () => t.rows(`update public.brands set review_note = 'Checked' where slug = 'northline'`))
    expect((await t.rows(`select review_note, tagline from public.brands where slug = 'northline'`))[0]).toEqual({ review_note: 'Checked', tagline: 'Still editable' })
  })

  it('brand members cannot set product popularity (ranking); admins can', async () => {
    const before = (await t.rows(`select popularity from public.products where slug = 'nl-boxy-white-tee'`))[0].popularity
    await t.as('authenticated', OWNER, () => t.rows(`update public.products set popularity = 999999, price = 1111 where slug = 'nl-boxy-white-tee'`))
    const row = (await t.rows(`select popularity, price from public.products where slug = 'nl-boxy-white-tee'`))[0]
    expect(row.popularity).toBe(before)
    expect(Number(row.price)).toBe(1111) // the brand's own commercial fields stay editable
    await t.as('authenticated', OWNER, () => t.rows(`
      insert into public.products (slug, brand_id, name, price, category_id, style, colors, sizes, stock, popularity, description)
      values ('nl-hardening-probe', (select id from public.brands where slug = 'northline'), 'Probe', 100, 'tshirts', 'minimal', array['black'], array['M'], 1, 5000, 'x')`))
    expect((await t.rows(`select popularity from public.products where slug = 'nl-hardening-probe'`))[0].popularity).toBe(0)
    await t.as('authenticated', ADMIN, () => t.rows(`update public.products set popularity = 42 where slug = 'nl-hardening-probe'`))
    expect((await t.rows(`select popularity from public.products where slug = 'nl-hardening-probe'`))[0].popularity).toBe(42)
  })
})

describe('brand applications without an email', () => {
  const NO_EMAIL = '00000000-0000-0000-0000-0000000000e1'
  beforeAll(async () => { await t.db.exec(`insert into auth.users (id, email) values ('${NO_EMAIL}', null)`) })

  it('accepts an application with no email and stores it as NULL; contact name is still required', async () => {
    const app = { name: 'No Mail Label', description: 'Applying with a username-only account.', contact_name: 'Owner', category: 'Contemporary', whatsapp: '+20 122 777 8888', campaign_image: 'https://example.test/cover.jpg' }
    await t.as('authenticated', NO_EMAIL, async () => {
      await expect(t.rows('select public.submit_brand_application($1)', [{ ...app, contact_name: '' }])).rejects.toThrow(/Contact name is required/)
      await t.rows('select public.submit_brand_application($1)', [app])
    })
    expect((await t.rows(`select email, status from public.brands where name = 'NO MAIL LABEL'`))[0]).toEqual({ email: null, status: 'pending' })
  })
})

describe('one brand per owner', () => {
  const SOLO = '00000000-0000-0000-0000-000000000020'
  const RACER = '00000000-0000-0000-0000-000000000021'
  const OWNER = '00000000-0000-0000-0000-000000000022' // made a NORTHLINE member below
  const app = (name) => ({ name, description: 'An independent label applying to LOOKR for the pilot.', contact_name: 'Owner', email: 'owner@brand.test', category: 'Contemporary', whatsapp: '+20 122 555 6666', campaign_image: 'https://example.test/cover.jpg' })
  beforeAll(async () => { await t.db.exec(`insert into auth.users (id, email) values ('${SOLO}', 'solo@brand.test'), ('${RACER}', 'racer@brand.test'), ('${OWNER}', 'member@northline.test');
    insert into public.brand_members (brand_id, user_id) select id, '${OWNER}' from public.brands where slug = 'northline'`) })

  it('requires the brand\'s own cover image', async () => {
    await t.as('authenticated', SOLO, () => expect(t.rows('select public.submit_brand_application($1)', [{ ...app('No Cover Co'), campaign_image: '' }])).rejects.toThrow(/cover photo/))
  })

  it('blocks a second application while one is pending, approved or suspended; allows reapplying after a rejection', async () => {
    await t.as('authenticated', SOLO, () => t.rows('select public.submit_brand_application($1)', [app('Solo Studio')]))
    await t.as('authenticated', SOLO, () => expect(t.rows('select public.submit_brand_application($1)', [app('Solo Second')])).rejects.toThrow(/under review/))
    const solo = (await t.rows(`select id from public.brands where name = 'SOLO STUDIO'`))[0].id
    await t.as('authenticated', ADMIN, () => t.rows(`select public.review_brand_application($1, 'approved', null)`, [solo]))
    await t.as('authenticated', SOLO, () => expect(t.rows('select public.submit_brand_application($1)', [app('Solo Second')])).rejects.toThrow(/already manage a brand/))
    await t.as('authenticated', ADMIN, () => t.rows(`update public.brands set status = 'suspended' where id = $1`, [solo]))
    await t.as('authenticated', SOLO, () => expect(t.rows('select public.submit_brand_application($1)', [app('Solo Second')])).rejects.toThrow(/already manage a brand/))
  })

  it('an existing brand member cannot apply for another brand', async () => {
    await t.as('authenticated', OWNER, () => expect(t.rows('select public.submit_brand_application($1)', [app('Owner Side Project')])).rejects.toThrow(/already manage a brand/))
  })

  it('a rejected applicant may apply again', async () => {
    await t.as('authenticated', RACER, () => t.rows('select public.submit_brand_application($1)', [app('Racer One')]))
    const r1 = (await t.rows(`select id from public.brands where name = 'RACER ONE'`))[0].id
    await t.as('authenticated', ADMIN, () => t.rows(`select public.review_brand_application($1, 'rejected', 'Not a fit yet')`, [r1]))
    await t.as('authenticated', RACER, () => t.rows('select public.submit_brand_application($1)', [app('Racer Two')]))
    expect((await t.rows(`select count(*)::int n from public.brands where applied_by = $1 and status <> 'rejected'`, [RACER]))[0].n).toBe(1)
  })

  it('the database itself refuses a second live brand or membership, even bypassing the function', async () => {
    const solo = (await t.rows(`select id from public.brands where name = 'SOLO STUDIO'`))[0].id
    await expect(t.rows(`insert into public.brands (slug, name, description, contact_name, email, status, applied_by)
      values ('solo-sneaky', 'SOLO SNEAKY', 'x', 'x', 'x', 'pending', $1)`, [SOLO])).rejects.toThrow(/brands_one_live_brand_per_applicant/)
    await expect(t.rows(`insert into public.brand_members (brand_id, user_id) select id, $1 from public.brands where slug = 'studio-form'`, [SOLO])).rejects.toThrow(/brand_members_one_brand_per_user/)
    expect(solo).toBeTruthy()
  })

  it('approving an applicant who already belongs to another brand fails explicitly', async () => {
    // a pending row created outside the application function for someone who is already a NORTHLINE member
    await t.db.exec(`insert into public.brands (slug, name, description, contact_name, email, status, applied_by)
      values ('owner-extra', 'OWNER EXTRA', 'x', 'x', 'x', 'pending', '${OWNER}')`)
    const extra = (await t.rows(`select id from public.brands where slug = 'owner-extra'`))[0].id
    await t.as('authenticated', ADMIN, () => expect(t.rows(`select public.review_brand_application($1, 'approved', null)`, [extra])).rejects.toThrow(/brand_members_one_brand_per_user/))
    expect((await t.rows('select count(*)::int n from public.brand_members where user_id = $1', [OWNER]))[0].n).toBe(1)
  })
})

describe('brand description has no minimum length', () => {
  const SHORT = '00000000-0000-0000-0000-000000000030'
  const app = (description) => ({ name: 'Tiny Label', description, contact_name: 'Owner', email: 'owner@tiny.test', category: 'Contemporary', whatsapp: '+20 122 777 8888', campaign_image: 'https://example.test/cover.jpg' })
  beforeAll(async () => { await t.db.exec(`insert into auth.users (id, email) values ('${SHORT}', 'tiny@brand.test')`) })

  it('an empty description is still refused', async () => {
    await t.as('authenticated', SHORT, () => expect(t.rows('select public.submit_brand_application($1)', [app('   ')])).rejects.toThrow(/Tell us a little about the brand/))
  })
  it('a short description is accepted', async () => {
    const [row] = await t.as('authenticated', SHORT, () => t.rows('select (public.submit_brand_application($1)).description as d', [app('Tees.')]))
    expect(row.d).toBe('Tees.')
  })
})
