// Brand-owner data isolation: owner A attacks brand B through every database path the
// app (or a hand-written API call) could use. Real migrations + seed in PGlite.
import { beforeAll, describe, expect, it } from 'vitest'
import { createDb } from './helpers/pglite.js'

const ADMIN = '00000000-0000-0000-0000-0000000000a1'
const OWNER_A = '00000000-0000-0000-0000-0000000000a2' // NORTHLINE
const OWNER_B = '00000000-0000-0000-0000-0000000000b2' // STUDIO FORM
const SHOPPER = '00000000-0000-0000-0000-0000000000c3'

let t
const id = async (sql, params) => (await t.rows(sql, params))[0]?.id
let brandA, brandB, hiddenB, publicB, variantB, imageB, orderLineB

beforeAll(async () => {
  t = await createDb()
  await t.db.exec(`
    insert into auth.users (id, email) values ('${ADMIN}', 'admin@lookr.test'), ('${OWNER_A}', 'a@northline.test'), ('${OWNER_B}', 'b@studio.test'), ('${SHOPPER}', 'shopper@lookr.test');
    update public.profiles set role = 'admin' where id = '${ADMIN}';
    insert into public.brand_members (brand_id, user_id) select id, '${OWNER_A}' from public.brands where slug = 'northline';
    insert into public.brand_members (brand_id, user_id) select id, '${OWNER_B}' from public.brands where slug = 'studio-form';
  `)
  brandA = await id(`select id from public.brands where slug = 'northline'`)
  brandB = await id(`select id from public.brands where slug = 'studio-form'`)
  publicB = await id(`select id from public.products where slug = 'sf-beige-relaxed-cargo'`)
  // a private (hidden) product of brand B with a variant and an image
  await t.db.exec(`
    insert into public.products (slug, brand_id, name, price, category_id, style, colors, sizes, stock, status, description)
    values ('sf-private-draft', '${brandB}', 'Private Draft', 999, 'jackets', 'minimal', array['black'], array['M'], 3, 'hidden', 'not public yet');
    insert into public.product_variants (product_id, color_key, name, hex, stock) values ((select id from public.products where slug = 'sf-private-draft'), 'black', 'Black', '#141414', 3);
    insert into public.product_images (product_id, url, kind, alt) values ((select id from public.products where slug = 'sf-private-draft'), 'https://example.test/b.jpg', 'model', 'b');`)
  hiddenB = await id(`select id from public.products where slug = 'sf-private-draft'`)
  variantB = await id(`select id from public.product_variants where product_id = $1`, [hiddenB])
  imageB = await id(`select id from public.product_images where product_id = $1`, [hiddenB])
  orderLineB = await id(`select id from public.order_items where brand_id = $1 limit 1`, [brandB])
}, 60000)

const asA = (fn) => t.as('authenticated', OWNER_A, fn)
const affected = async (sql, params) => (await t.db.query(sql, params)).affectedRows

describe('owner A cannot read brand B private data', () => {
  it("B's hidden products, their variants and images are invisible to A", async () => {
    await asA(async () => {
      expect(await t.rows('select 1 from public.products where id = $1', [hiddenB])).toEqual([])
      expect(await t.rows('select 1 from public.product_variants where product_id = $1', [hiddenB])).toEqual([])
      expect(await t.rows('select 1 from public.product_images where product_id = $1', [hiddenB])).toEqual([])
      // not through search-style queries either
      expect(await t.rows(`select 1 from public.products where name ilike '%private%'`)).toEqual([])
    })
  })

  it("B's order lines, customers and private contact details are invisible to A", async () => {
    expect(orderLineB).toBeTruthy()
    await asA(async () => {
      expect(await t.rows('select 1 from public.order_items where brand_id = $1', [brandB])).toEqual([])
      expect(await t.rows('select * from public.brand_order_lines($1)', [brandB])).toEqual([])
      expect(await t.rows('select 1 from public.orders')).toEqual([]) // orders belong to customers/admins only
      const details = await t.rows('select id from public.brand_private_details()')
      expect(details.map((d) => d.id)).toEqual([brandA])
      await expect(t.rows('select email from public.brands where id = $1', [brandB])).rejects.toThrow(/permission denied/)
      expect(await t.rows('select 1 from public.brand_members where brand_id = $1', [brandB])).toEqual([])
    })
  })

})

describe("owner A cannot see brand B at all, even B's public catalogue", () => {
  it("B's brand row is absent from the directory and brand pages", async () => {
    await asA(async () => {
      expect(await t.rows('select 1 from public.brands where id = $1', [brandB])).toEqual([])
      expect(await t.rows(`select 1 from public.brands where slug = 'studio-form'`)).toEqual([])
      const visible = await t.rows('select id from public.brands')
      expect(visible.map((r) => r.id)).toEqual([brandA])
    })
  })

  it("B's active products, variants and images are absent (direct id, listing, search, filters)", async () => {
    const publicVariantB = await id('select id from public.product_variants where product_id = $1 limit 1', [publicB])
    await asA(async () => {
      expect(await t.rows('select 1 from public.products where id = $1', [publicB])).toEqual([])
      expect(await t.rows(`select 1 from public.products where slug = 'sf-beige-relaxed-cargo'`)).toEqual([])
      expect(await t.rows(`select 1 from public.products where brand_id = $1`, [brandB])).toEqual([])
      expect(await t.rows(`select 1 from public.products where name ilike '%cargo%' and brand_id <> $1`, [brandA])).toEqual([])
      expect(await t.rows(`select 1 from public.product_images where product_id = $1`, [publicB])).toEqual([])
      if (publicVariantB) expect(await t.rows('select 1 from public.product_variants where id = $1', [publicVariantB])).toEqual([])
      // the whole catalogue A can read is brand A's
      const brands = await t.rows('select distinct brand_id from public.products')
      expect(brands.map((r) => r.brand_id)).toEqual([brandA])
      expect((await t.rows('select distinct brand_id from public.product_images i join public.products p on p.id = i.product_id')).map((r) => r.brand_id)).toEqual([brandA])
    })
  })

  it('the storefront view and the recommendation RPC return nothing of brand B', async () => {
    await asA(async () => {
      expect(await t.rows('select 1 from public.storefront_products where brand_id = $1', [brandB])).toEqual([])
      expect((await t.rows('select distinct brand_id from public.storefront_products')).map((r) => r.brand_id)).toEqual([brandA])
      const cats = (await t.rows('select distinct category_id from public.products')).map((r) => r.category_id)
      expect(await t.rows('select id from public.recommendation_candidates($1, $2)', [brandB, ['trousers', 'tshirts', 'jeans', 'jackets', 'shirts']])).toEqual([])
      const own = await t.rows('select brand_id from public.recommendation_candidates($1, $2)', [brandA, cats])
      expect(own.length).toBeGreaterThan(0)
      expect(own.every((r) => r.brand_id === brandA)).toBe(true)
    })
  })

  it("storage API reads: A lists only its own brand's folders", async () => {
    await t.db.exec(`insert into storage.objects (bucket_id, name) values
      ('product-images', '${brandA}/p/a.jpg'), ('product-images', '${brandB}/p/b.jpg'), ('brand-assets', '${brandB}/logo.png')`)
    await asA(async () => {
      const names = (await t.rows(`select name from storage.objects`)).map((r) => r.name)
      expect(names).toEqual([`${brandA}/p/a.jpg`])
    })
    await t.as('anon', null, async () => {
      expect((await t.rows(`select name from storage.objects`)).length).toBe(3) // unchanged for visitors
    })
  })

  it('B equally sees only brand B, including its own hidden product', async () => {
    await t.as('authenticated', OWNER_B, async () => {
      expect((await t.rows('select id from public.brands')).map((r) => r.id)).toEqual([brandB])
      expect((await t.rows('select distinct brand_id from public.products')).map((r) => r.brand_id)).toEqual([brandB])
      expect(await t.rows('select 1 from public.products where id = $1', [hiddenB])).toHaveLength(1)
      expect(await t.rows('select 1 from public.product_variants where id = $1', [variantB])).toHaveLength(1)
    })
  })

  it('an owner of a suspended brand still sees and manages only their own brand', async () => {
    await t.db.exec(`update public.brands set status = 'suspended' where id = '${brandB}'`)
    try {
      await t.as('authenticated', OWNER_B, async () => {
        expect((await t.rows('select id from public.brands')).map((r) => r.id)).toEqual([brandB])
        expect(await t.rows('select 1 from public.products where brand_id = $1', [brandA])).toEqual([])
        expect(await affected('update public.product_variants set stock = 2 where id = $1', [variantB])).toBe(1)
      })
    } finally {
      await t.db.exec(`update public.brands set status = 'approved' where id = '${brandB}'`)
    }
  })

  it('A cannot widen its view by claiming B, becoming admin or joining B', async () => {
    await asA(async () => {
      await expect(t.rows(`update public.profiles set role = 'admin' where id = $1`, [OWNER_A])).rejects.toThrow()
      await expect(t.rows('insert into public.brand_members (brand_id, user_id) values ($1, $2)', [brandB, OWNER_A])).rejects.toThrow(/row-level security/)
      expect(await affected('update public.brand_members set brand_id = $1 where user_id = $2', [brandB, OWNER_A])).toBe(0)
      expect(await affected('update public.brands set applied_by = $2 where id = $1', [brandB, OWNER_A])).toBe(0)
      expect(await t.rows('select 1 from public.products where brand_id = $1', [brandB])).toEqual([])
    })
    expect((await t.rows('select role from public.profiles where id = $1', [OWNER_A]))[0].role).not.toBe('admin')
  })
})

describe('everyone else keeps the full public catalogue', () => {
  it('a shopper sees every approved brand and B\'s active products, but not B\'s hidden one', async () => {
    await t.as('authenticated', SHOPPER, async () => {
      expect(await t.rows('select 1 from public.products where id = $1', [publicB])).toHaveLength(1)
      expect(await t.rows('select 1 from public.products where id = $1', [hiddenB])).toEqual([])
      expect((await t.rows('select distinct brand_id from public.products')).length).toBeGreaterThan(2)
      expect((await t.rows(`select id from public.brands where status = 'approved'`)).length).toBeGreaterThan(2)
      expect((await t.rows('select id from public.recommendation_candidates($1, $2)', [brandB, ['trousers', 'tshirts', 'jeans', 'jackets', 'shirts']])).length).toBeGreaterThan(0)
    })
  })

  it('an admin who is also a brand member keeps full access', async () => {
    await t.db.exec(`insert into public.brand_members (brand_id, user_id) values ('${brandA}', '${ADMIN}')`)
    try {
      await t.as('authenticated', ADMIN, async () => {
        expect((await t.rows('select distinct brand_id from public.products')).length).toBeGreaterThan(2)
        expect(await t.rows('select 1 from public.products where id = $1', [hiddenB])).toHaveLength(1)
        expect(await t.rows('select 1 from public.brands where id = $1', [brandB])).toHaveLength(1)
      })
    } finally {
      await t.db.exec(`delete from public.brand_members where user_id = '${ADMIN}'`)
    }
  })
})

describe('owner A cannot change brand B', () => {
  it("cannot edit, hide, reprice, restock or delete B's products, variants or images", async () => {
    await asA(async () => {
      for (const [sql, params] of [
        ['update public.products set price = 1 where id = $1', [publicB]],
        [`update public.products set status = 'hidden' where id = $1`, [publicB]],
        ['update public.products set stock = 0, sizes = array[$2], colors = array[$2], category_id = $3 where id = $1', [publicB, 'XS', 'shoes']],
        ['delete from public.products where id = $1', [publicB]],
        ['update public.product_variants set stock = 999 where id = $1', [variantB]],
        ['delete from public.product_variants where id = $1', [variantB]],
        ['update public.product_images set url = $2 where id = $1', [imageB, 'https://evil.test/x.jpg']],
        ['delete from public.product_images where id = $1', [imageB]],
      ]) expect(await affected(sql, params)).toBe(0)
    })
    const row = (await t.rows('select price, status, stock from public.products where id = $1', [publicB]))[0]
    expect(row).toMatchObject({ status: 'active' })
    expect(Number(row.price)).toBe(1850)
  })

  it('cannot create products, variants or images under brand B, or move a product into it', async () => {
    await asA(async () => {
      await expect(t.rows(`insert into public.products (slug, brand_id, name, price, category_id, style, colors, sizes, description)
        values ('a-into-b', $1, 'X', 10, 'tshirts', 'minimal', array['black'], array['M'], 'x')`, [brandB])).rejects.toThrow(/row-level security/)
      await expect(t.rows(`insert into public.product_variants (product_id, color_key, name, hex, stock) values ($1, 'black', 'X', '#000000', 1)`, [publicB])).rejects.toThrow(/row-level security/)
      await expect(t.rows(`insert into public.product_images (product_id, url, kind, alt) values ($1, 'https://evil.test/x.jpg', 'model', 'x')`, [publicB])).rejects.toThrow(/row-level security/)
      const own = (await t.rows(`select id from public.products where brand_id = $1 limit 1`, [brandA]))[0].id
      await expect(t.rows('update public.products set brand_id = $2 where id = $1', [own, brandB])).rejects.toThrow()
    })
  })

  it("cannot change B's profile, WhatsApp, review link, status or memberships", async () => {
    await asA(async () => {
      expect(await affected(`update public.brands set tagline = 'hacked', whatsapp = '201000000000', google_review_url = 'https://g.page/r/X/review' where id = $1`, [brandB])).toBe(0)
      expect(await affected(`update public.brands set status = 'suspended' where id = $1`, [brandB])).toBe(0)
      expect(await affected('delete from public.brands where id = $1', [brandB])).toBe(0)
      await expect(t.rows('insert into public.brand_members (brand_id, user_id) values ($1, $2)', [brandB, OWNER_A])).rejects.toThrow(/row-level security/)
      expect(await affected('delete from public.brand_members where brand_id = $1', [brandB])).toBe(0)
    })
    expect((await t.rows('select tagline, whatsapp, google_review_url, status from public.brands where id = $1', [brandB]))[0])
      .toMatchObject({ whatsapp: null, google_review_url: null, status: 'approved' })
  })

  it("cannot manage B's orders or fulfilment", async () => {
    await asA(async () => {
      expect(await affected(`update public.order_items set fulfillment = 'shipped' where id = $1`, [orderLineB])).toBe(0)
      await expect(t.rows(`select public.set_brand_fulfillment((select order_id from public.order_items where id = $1), $2, 'shipped')`, [orderLineB, brandB])).rejects.toThrow(/Not allowed/)
      await expect(t.rows(`select public.review_brand_application($1, 'rejected', 'x')`, [brandB])).rejects.toThrow(/admins/)
      await expect(t.rows('select public.admin_overview()')).rejects.toThrow(/Admins only/)
    })
  })

  it("storage: A cannot upload into or delete from B's folders", async () => {
    // PGlite has a stub storage.objects table; the real policies are created by the
    // migration only on Supabase, so here we check the folder rule they rely on
    const rule = (await t.rows(`select private.is_brand_member(private.try_uuid($1)) as ok`, [brandB]))[0]
    expect(rule.ok).toBe(false) // as the migration owner (no user) nobody is a member
    await asA(async () => {
      expect((await t.rows('select private.is_brand_member($1) as a, private.is_brand_member($2) as b', [brandA, brandB]))[0]).toEqual({ a: true, b: false })
    })
  })
})

describe('legitimate access still works', () => {
  it('owner A manages their own products, variants, images and profile', async () => {
    const own = (await t.rows(`select id from public.products where brand_id = $1 and slug = 'nl-boxy-white-tee'`, [brandA]))[0].id
    await asA(async () => {
      expect(await affected('update public.products set price = 1150 where id = $1', [own])).toBe(1)
      await t.rows(`insert into public.products (slug, brand_id, name, price, category_id, style, colors, sizes, status, description)
        values ('nl-own-draft', $1, 'Own Draft', 500, 'trousers', 'minimal', array['black'], array['M'], 'hidden', 'draft')`, [brandA])
      expect(await t.rows(`select 1 from public.products where slug = 'nl-own-draft'`)).toHaveLength(1) // A sees its own hidden product
      expect(await affected(`update public.brands set tagline = 'Own tagline' where id = $1`, [brandA])).toBe(1)
      expect(await affected(`delete from public.products where slug = 'nl-own-draft'`)).toBe(1)
    })
  })

  it('owner B is equally isolated from brand A', async () => {
    await t.as('authenticated', OWNER_B, async () => {
      expect(await affected(`update public.products set price = 1 where brand_id = $1`, [brandA])).toBe(0)
      expect(await affected(`update public.brands set tagline = 'x' where id = $1`, [brandA])).toBe(0)
      expect((await t.rows('select id from public.brand_private_details()')).map((d) => d.id)).toEqual([brandB])
    })
  })

  it('public visitors still browse approved brands\' active products, but nothing hidden', async () => {
    await t.as('anon', null, async () => {
      const rows = await t.rows(`select p.slug, p.status, b.status as bs from public.products p join public.brands b on b.id = p.brand_id`)
      expect(rows.length).toBeGreaterThan(20)
      expect(rows.every((r) => r.status === 'active' && r.bs === 'approved')).toBe(true)
      expect(rows.some((r) => r.slug === 'sf-private-draft')).toBe(false)
    })
  })

  it('admins keep full management', async () => {
    await t.as('authenticated', ADMIN, async () => {
      expect(await t.rows('select 1 from public.products where id = $1', [hiddenB])).toHaveLength(1)
      expect(await affected('update public.product_variants set stock = 4 where id = $1', [variantB])).toBe(1)
      expect((await t.rows('select id from public.brand_private_details()')).length).toBeGreaterThan(5)
    })
  })
})
