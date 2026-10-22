// "Complete your fit" recommends only the viewed product's brand.
import { describe, expect, it } from 'vitest'
import { buildConfig, rankRecommendations } from '../src/lib/matching/index.js'
import { buildCartLines } from '../src/lib/cart.js'
import { groupCartByBrand } from '../src/lib/whatsapp.js'
import { brands as broadBrands, broadCatalogue } from './fixtures-broad.js'

const config = buildConfig()
const brands = [{ id: 'north', status: 'approved' }, { id: 'rival', status: 'approved' }, { id: 'gone', status: 'suspended' }]
let n = 0
const P = (o) => ({ id: o.id ?? `p${++n}`, name: o.id, brandId: 'north', status: 'active', stock: 5, popularity: 10, tags: [], sizes: ['M'], price: 100, colors: ['black'], ...o })
const run = (source, products, extra = {}) => rankRecommendations({ source, products, brands, config, diagnostics: true, sameBrandOnly: true, ...extra })

describe('same-brand recommendations', () => {
  const tee = P({ id: 'tee', category: 'tshirts', style: 'minimal', fit: 'regular', colors: ['black'] })

  it('never recommends another brand, even when other brands score far better', () => {
    const products = [
      tee,
      // a perfect partner from a rival brand...
      P({ id: 'rival-beige', brandId: 'rival', category: 'trousers', style: 'minimal', fit: 'regular', colors: ['beige'], popularity: 999 }),
      // ...and a mediocre one from the same brand
      P({ id: 'north-navy', category: 'trousers', style: 'streetwear', fit: 'slim', colors: ['navy'] }),
    ]
    const r = run(tee, products)
    expect(r.results.map((x) => x.product.id)).toEqual(['north-navy'])
    expect(r.excluded.find((e) => e.product.id === 'rival-beige')?.reason).toBe('other-brand')
    // without the restriction the rival would have won — proving the rule, not the scores, decides
    const open = rankRecommendations({ source: tee, products, brands, config, sameBrandOnly: false })
    expect(open.results[0].product.id).toBe('rival-beige')
  })

  it('shows fewer results instead of filling up with other brands when the brand catalogue is small', () => {
    const products = [tee, P({ id: 'north-jeans', category: 'jeans', style: 'minimal', colors: ['indigo'] }),
      ...Array.from({ length: 10 }, (_, i) => P({ id: `rival-${i}`, brandId: 'rival', category: 'trousers', style: 'minimal', colors: ['beige'] }))]
    const r = run(tee, products)
    expect(r.results.map((x) => x.product.id)).toEqual(['north-jeans'])
  })

  it('shows nothing (so the section and its scroll prompt are hidden) when the brand has no valid partner', () => {
    const products = [
      tee,
      P({ id: 'north-sold-out', category: 'trousers', style: 'minimal', colors: ['beige'], stock: 0 }),
      P({ id: 'north-variant-sold-out', category: 'jeans', style: 'minimal', colors: ['beige'], variants: [{ id: 'v1', colorKey: 'beige', name: 'Beige', hex: '#cbb895', stock: 0, images: [] }] }),
      P({ id: 'north-hidden', category: 'trousers', style: 'minimal', colors: ['beige'], status: 'hidden' }),
      P({ id: 'north-other-tee', category: 'tshirts', style: 'minimal', colors: ['white'] }), // incompatible category
      P({ id: 'rival-perfect', brandId: 'rival', category: 'trousers', style: 'minimal', colors: ['beige'] }),
    ]
    const r = run(tee, products)
    expect(r.results).toEqual([])
    const reasons = Object.fromEntries(r.excluded.map((e) => [e.product.id, e.reason]))
    expect(reasons).toMatchObject({
      'north-sold-out': 'out-of-stock', 'north-variant-sold-out': 'out-of-stock', 'north-hidden': 'inactive',
      'north-other-tee': 'category-incompatible', 'rival-perfect': 'other-brand',
    })
  })

  it('a suspended brand gets nothing, and fallback alternatives stay in the same brand', () => {
    const suspended = P({ id: 'gone-tee', brandId: 'gone', category: 'tshirts', style: 'minimal' })
    expect(run(suspended, [suspended, P({ id: 'gone-trousers', brandId: 'gone', category: 'trousers' })]).results).toEqual([])
    const strict = buildConfig({ settings: { min_strong_score: 100, min_acceptable_score: 100, min_fallback_score: 10 } })
    const products = [tee, P({ id: 'north-cap', category: 'accessories', colors: ['black'], tags: ['cap'] }), P({ id: 'rival-trousers', brandId: 'rival', category: 'trousers', colors: ['beige'] })]
    const r = run(tee, products, { config: strict })
    expect(r.results.every((x) => x.alternative && x.product.brandId === 'north')).toBe(true)
  })

  it('keeps the selected colour variant, scoring and explanations for same-brand results', () => {
    const products = broadCatalogue()
    for (const source of products.filter((p) => p.status === 'active' && p.brandId !== 'x')) {
      const r = rankRecommendations({ source, products, brands: broadBrands, config, sameBrandOnly: true })
      for (const x of r.results) {
        expect(x.product.brandId).toBe(source.brandId)
        expect(x.product.id).not.toBe(source.id)
        if (x.variant) expect(x.variant.stock).toBeGreaterThan(0)
        expect(x.bonus).toBe(0) // the cross-brand bonus can never apply
      }
    }
  })
})

describe('the bag is not restricted', () => {
  it('still holds products from several brands, each ordered separately on WhatsApp', () => {
    const shopBrands = { north: { id: 'north', name: 'NORTH', status: 'approved', whatsapp: '201001110001' }, rival: { id: 'rival', name: 'RIVAL', status: 'approved', whatsapp: '201002220002' } }
    const productsById = {
      tee: P({ id: 'tee', category: 'tshirts', price: 1000, images: [{ src: 'a.jpg' }], variants: [] }),
      cargo: P({ id: 'cargo', brandId: 'rival', category: 'trousers', price: 1500, images: [{ src: 'b.jpg' }], variants: [] }),
    }
    const lines = buildCartLines([
      { key: 'tee__M__black', productId: 'tee', size: 'M', color: 'black', variantId: null, qty: 1 },
      { key: 'cargo__M__black', productId: 'cargo', size: 'M', color: 'black', variantId: null, qty: 2 },
    ], productsById, shopBrands)
    const groups = groupCartByBrand(lines, shopBrands)
    expect(groups.map((g) => g.brand.id)).toEqual(['north', 'rival'])
    expect(groups.every((g) => g.problem === null)).toBe(true)
  })
})

describe('audience rule (backward compatible)', () => {
  it("never pairs men's with women's items; unisex and missing values pair with everything", () => {
    const shirt = P({ id: 'mens-shirt', category: 'shirts', style: 'minimal', colors: ['white'], audience: 'men' })
    const products = [
      shirt,
      P({ id: 'womens-trousers', category: 'trousers', style: 'minimal', colors: ['beige'], audience: 'women' }),
      P({ id: 'mens-trousers', category: 'trousers', style: 'minimal', colors: ['navy'], audience: 'men' }),
      P({ id: 'unisex-jeans', category: 'jeans', style: 'minimal', colors: ['indigo'], audience: 'unisex' }),
      P({ id: 'no-audience-trousers', category: 'trousers', style: 'minimal', colors: ['grey'] }),
    ]
    const r = run(shirt, products)
    const ids = r.results.map((x) => x.product.id)
    expect(ids).not.toContain('womens-trousers')
    expect(ids).toEqual(expect.arrayContaining(['mens-trousers', 'unisex-jeans', 'no-audience-trousers']))
    expect(r.excluded.find((e) => e.product.id === 'womens-trousers')?.reason).toBe('audience-mismatch')
    // an all-unisex catalogue (today's live data) is unaffected
    const unisexShirt = { ...shirt, audience: 'unisex' }
    expect(run(unisexShirt, [unisexShirt, ...products.slice(1)]).results.map((x) => x.product.id)).toContain('womens-trousers')
  })
})

describe('product names in Arabic (or any script)', () => {
  it('different Arabic-named pieces of one brand can complete each other', () => {
    const tee = P({ id: 'ar-tee', name: 'تشيرت', category: 'tshirts', style: 'contemporary', fit: 'regular', colors: ['black'] })
    const products = [
      tee,
      P({ id: 'ar-trousers', name: 'بنطلون', category: 'trousers', style: 'contemporary', fit: 'regular', colors: ['beige'] }),
      P({ id: 'ar-jacket', name: 'جاكيت', category: 'jackets', style: 'contemporary', fit: 'regular', colors: ['camel'] }),
    ]
    const r = run(tee, products)
    expect(r.results.map((x) => x.product.id)).toEqual(expect.arrayContaining(['ar-trousers', 'ar-jacket']))
    expect(r.excluded.some((e) => e.reason === 'same-product-family')).toBe(false)
  })

  it('identical names are still treated as one product in different colours', () => {
    const trousers = P({ id: 'ar-trousers', name: 'بنطلون', category: 'trousers', style: 'contemporary', colors: ['beige'] })
    const products = [
      trousers,
      P({ id: 'ar-shirt-1', name: 'قميص', category: 'shirts', style: 'contemporary', colors: ['white'] }),
      P({ id: 'ar-shirt-2', name: 'قميص', category: 'shirts', style: 'contemporary', colors: ['black'] }),
    ]
    const r = run(trousers, products)
    expect(r.results.filter((x) => x.product.name === 'قميص')).toHaveLength(1)
    expect(r.excluded.find((e) => e.reason === 'duplicate-family')).toBeTruthy()
  })

  it('names with no letters at all never merge different products', () => {
    const a = P({ id: 'sym-1', name: '★★★', category: 'tshirts', style: 'minimal', colors: ['black'] })
    const b = P({ id: 'sym-2', name: '★★★', category: 'trousers', style: 'minimal', colors: ['beige'] })
    expect(run(a, [a, b]).results.map((x) => x.product.id)).toEqual(['sym-2'])
  })
})
