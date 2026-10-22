import { beforeEach, describe, expect, it } from 'vitest'
import {
  buildConfig, categoryAffinity, candidateCategories, colorCompatibility, explainRecommendation, factorChips,
  rankRecommendations, resolveColor, roleOf, validateSettingsInput,
} from '../src/lib/matching/index.js'
import { setCurrentLang } from '../src/i18n/core.js'
import { brands, catalogue, product, variant } from './fixtures.js'

const config = buildConfig()
const rank = (sourceId, opts = {}, products = catalogue()) => {
  const source = products.find((p) => p.id === sourceId)
  return rankRecommendations({ source, products, brands, config, diagnostics: true, ...opts })
}
const ids = (r) => r.results.map((x) => x.product.id)
const reasonOf = (r, id) => r.excluded.find((e) => e.product.id === id)?.reason

beforeEach(() => setCurrentLang('en'))

describe('1 · categories', () => {
  it('a T-shirt gets bottoms first and never another T-shirt', () => {
    const r = rank('tee')
    expect(['trousers', 'jeans']).toContain(r.results[0].product.category)
    expect(r.results.every((x) => x.product.category !== 'tshirts')).toBe(true)
    expect(reasonOf(r, 'tee2')).toBe('category-incompatible')
  })

  it('infers roles for categories that are not configured', () => {
    expect(roleOf('dresses', config).role).toBe('one_piece')
    expect(roleOf('sandals', config).role).toBe('footwear')
    expect(roleOf('bags', config).role).toBe('accessory')
    expect(roleOf('capes', config).role).toBe('outerwear')
    expect(roleOf('gizmos', config)).toMatchObject({ role: 'other', inferred: true })
  })

  it('an unknown category falls back safely: only weak pairings, labelled as alternatives', () => {
    const products = [...catalogue(), product({ id: 'gizmo', category: 'gizmos', style: 'minimal', colors: ['black'] })]
    const r = rank('gizmo', {}, products)
    expect(r.results.length).toBeGreaterThan(0)
    expect(r.results.every((x) => x.tier === 'weak' && x.alternative)).toBe(true)
    // and the unknown item never pushes into a strong T-shirt list
    expect(ids(rank('tee', {}, products))).not.toContain('gizmo')
  })

  it('dresses pair with footwear, outerwear and bags — never tops or bottoms', () => {
    const r = rank('dress')
    const roles = r.results.map((x) => roleOf(x.product.category, config).role)
    expect(roles).toContain('footwear')
    expect(roles.every((role) => ['footwear', 'outerwear', 'accessory'].includes(role))).toBe(true)
  })

  it('footwear pairs with bottoms and one-pieces, never other footwear', () => {
    const r = rank('sneakers')
    const roles = r.results.map((x) => roleOf(x.product.category, config).role)
    expect(['bottom', 'one_piece']).toContain(roles[0])
    expect(roles).toContain('bottom')
    expect(roles).not.toContain('footwear')
  })

  it('accessories pair with different kinds only (cap + bag, not cap + cap)', () => {
    const products = catalogue()
    const cap = products.find((p) => p.id === 'cap')
    expect(categoryAffinity(cap, products.find((p) => p.id === 'cap2'), config).tier).toBe('incompatible')
    expect(categoryAffinity(cap, products.find((p) => p.id === 'shoulder-bag'), config).tier).not.toBe('incompatible')
  })

  it('candidateCategories never returns incompatible categories', () => {
    const cats = candidateCategories('tshirts', ['tshirts', 'shirts', 'trousers', 'jeans', 'shoes', 'accessories', 'dresses'], config)
    expect(cats).toEqual(expect.arrayContaining(['trousers', 'jeans', 'shoes']))
    expect(cats).not.toContain('tshirts')
    expect(cats).not.toContain('dresses')
  })
})

describe('2 · hard exclusions', () => {
  it('never recommends the product itself or another colour of the same product family', () => {
    const r = rank('cream-linen')
    expect(ids(r)).not.toContain('cream-linen')
    expect(ids(r)).not.toContain('blue-linen')
    expect(reasonOf(r, 'blue-linen')).toBe('same-product-family')
  })

  it('keeps only one product per family among candidates', () => {
    const r = rank('beige-trousers')
    const shown = ids(r).filter((id) => id === 'cream-linen' || id === 'blue-linen')
    expect(shown.length).toBeLessThanOrEqual(1)
    expect(r.excluded.some((e) => e.reason === 'duplicate-family')).toBe(true)
  })

  it('excludes sold-out, hidden and suspended-brand products, even in fallback stages', () => {
    const r = rank('tee', { config: buildConfig({ settings: { min_strong_score: 99, min_acceptable_score: 99, min_fallback_score: 0 } }) })
    expect(ids(r)).not.toContain('sold-out-jeans')
    expect(ids(r)).not.toContain('hidden-trousers')
    expect(ids(r)).not.toContain('suspended-trousers')
    expect(reasonOf(r, 'sold-out-jeans')).toBe('out-of-stock')
    expect(reasonOf(r, 'hidden-trousers')).toBe('inactive')
    expect(reasonOf(r, 'suspended-trousers')).toBe('brand-not-approved')
  })
})

describe('3 · variants', () => {
  it('uses the selected variant as the source colour and re-ranks when it changes', () => {
    const black = rank('tee', { variantId: 'tee-black' })
    const white = rank('tee', { variantId: 'tee-white' })
    expect(black.source.colour.key).toBe('black')
    expect(white.source.colour.key).toBe('white')
    const scoreOf = (r, id) => r.results.find((x) => x.product.id === id)?.factors.color.value
    expect(scoreOf(black, 'beige-trousers')).not.toBe(scoreOf(white, 'beige-trousers'))
  })

  it('recommends a candidate in an in-stock colour, never a sold-out variant', () => {
    const products = catalogue()
    products.push(product({
      id: 'two-tone-jeans', name: 'Two Tone Jeans', brandId: 'atlas', category: 'jeans', style: 'streetwear', fit: 'wide-leg', colors: ['beige', 'navy'],
      variants: [variant('ttj-beige', 'beige', 0), variant('ttj-navy', 'navy', 3)],
    }))
    const r = rank('tee', { variantId: 'tee-black' }, products)
    const rec = r.results.find((x) => x.product.id === 'two-tone-jeans') ?? r.excluded.find((e) => e.product.id === 'two-tone-jeans')
    expect(rec).toBeTruthy()
    if (rec.variant) expect(rec.variant.id).toBe('ttj-navy')
  })

  it('excludes a product whose variants are all sold out', () => {
    const products = [...catalogue(), product({ id: 'gone-jeans', category: 'jeans', style: 'streetwear', colors: ['beige'], variants: [variant('g1', 'beige', 0)] })]
    expect(reasonOf(rank('tee', {}, products), 'gone-jeans')).toBe('out-of-stock')
  })
})

describe('4 · colour', () => {
  it('resolves synonyms, free-text names, hex-only colours and patterns', () => {
    expect(resolveColor({ name: 'Jet' }, config).key).toBe('black')
    expect(resolveColor({ name: 'Washed Black' }, config).key).toBe('black')
    expect(resolveColor({ name: 'Ivory' }, config).key).toBe('off-white')
    const moss = resolveColor({ name: 'Zorbly', hex: '#8a9a5b' }, config)
    expect(['hex', 'hex-nearest']).toContain(moss.source)
    expect(moss.hsl).toBeTruthy()
    expect(resolveColor({ name: 'Navy Stripe' }, config).pattern).toBe(true)
  })

  it('keeps curated pairs and falls back to colour theory for unlisted colours', () => {
    const black = resolveColor('black', config)
    expect(colorCompatibility(black, resolveColor('beige', config), config)).toEqual({ value: 1, relation: 'curated' })
    const red = resolveColor({ name: 'Red', hex: '#b3261e' }, config)
    const green = resolveColor({ name: 'Green', hex: '#2f7d4a' }, config)
    expect(colorCompatibility(red, green, config).relation).toBe('complementary')
    expect(colorCompatibility(red, resolveColor('white', config), config).relation).toBe('neutral-anchor')
  })

  it('patterns pair best with plain neutrals and two patterns clash', () => {
    const stripe = resolveColor({ name: 'Multi Stripe' }, config)
    expect(colorCompatibility(stripe, resolveColor('white', config), config).relation).toBe('pattern-neutral')
    expect(colorCompatibility(stripe, resolveColor({ name: 'Floral Print' }, config), config).relation).toBe('pattern-clash')
  })

  it('an unknown colour removes the colour factor instead of guessing', () => {
    const products = [...catalogue(), product({ id: 'mystery-trousers', brandId: 'dune', category: 'trousers', style: 'streetwear', fit: 'wide-leg', colors: ['zzz-unknown'] })]
    const r = rank('tee', { variantId: 'tee-black' }, products)
    const rec = r.results.find((x) => x.product.id === 'mystery-trousers')
    expect(rec).toBeTruthy()
    expect(rec.factors.color.applicable).toBe(false)
    expect(factorChips(rec, r.source).some((c) => c.id === 'color')).toBe(false)
    expect(explainRecommendation(rec, r.source).toLowerCase()).not.toContain('beige')
  })
})

describe('5 · style and silhouette', () => {
  it('an unknown style is not applicable (no constant score); a free-text style uses its family', () => {
    const unknown = rank('tee', {}, [...catalogue(), product({ id: 'odd', brandId: 'dune', category: 'trousers', style: 'qwerty', colors: ['beige'] })])
    expect(unknown.results.find((x) => x.product.id === 'odd')?.factors.style.applicable).toBe(false)
    const tailored = rank('tee', {}, [...catalogue(), product({ id: 'tail', brandId: 'dune', category: 'trousers', style: 'tailored', colors: ['beige'] })])
    const tail = tailored.results.find((x) => x.product.id === 'tail')
    expect(tail.factors.style).toMatchObject({ applicable: true, relation: 'related', value: 0.5 })
  })

  it('treats volume-on-slim as an intentional silhouette, and a missing fit as not applicable', () => {
    const products = [...catalogue(),
      product({ id: 'slim-trousers', brandId: 'dune', category: 'trousers', style: 'streetwear', fit: 'slim', colors: ['beige'] }),
      product({ id: 'nofit-trousers', brandId: 'atlas', category: 'trousers', style: 'streetwear', colors: ['olive'] }),
    ]
    const r = rank('tee', { variantId: 'tee-black', limit: 12 }, products)
    const slim = r.results.find((x) => x.product.id === 'slim-trousers')
    expect(slim.factors.silhouette.value).toBeGreaterThanOrEqual(0.8)
    expect(r.results.find((x) => x.product.id === 'nofit-trousers').factors.silhouette.applicable).toBe(false)
  })
})

describe('6 · scoring, bonus and diversity', () => {
  it('scores are 0–100 and a perfect pairing reaches 100 (no hidden fixed maximum)', () => {
    const r = rank('tee', { variantId: 'tee-black' })
    for (const x of r.results) {
      expect(x.score).toBeGreaterThanOrEqual(0)
      expect(x.score).toBeLessThanOrEqual(100)
    }
    // fit isn't relevant between a dress and shoes, so perfect colour + style + category = 100
    const products = [...catalogue(), product({ id: 'beige-heels', brandId: 'atlas', category: 'heels', style: 'contemporary', colors: ['beige'] })]
    const dress = rank('dress', {}, products)
    expect(dress.results[0]).toMatchObject({ score: 100 })
    expect(dress.results[0].product.id).toBe('beige-heels')
  })

  it('the cross-brand bonus cannot lift a pairing over a stage threshold or past a clearly better match', () => {
    const r = rank('tee', { variantId: 'tee-black' })
    for (const x of r.results) {
      if (x.stage === 1) expect(x.base).toBeGreaterThanOrEqual(config.settings.minStrongScore)
    }
    const noBonus = rank('tee', { variantId: 'tee-black', config: buildConfig({ settings: { cross_brand_bonus: 0 } }) })
    // same membership — the bonus only reorders near-ties
    expect(new Set(ids(noBonus))).toEqual(new Set(ids(r)))
  })

  it('spreads results across brands when matches are close', () => {
    const products = catalogue()
    for (let i = 0; i < 5; i++) products.push(product({ id: `dune-trousers-${i}`, name: `Dune Trousers Model ${i}`, brandId: 'dune', category: 'trousers', style: 'streetwear', fit: 'wide-leg', colors: ['beige'] }))
    const r = rank('tee', { variantId: 'tee-black', limit: 4 }, products)
    expect(new Set(r.results.map((x) => x.product.brandId)).size).toBeGreaterThan(1)
  })

  it('ranks deterministically', () => {
    const a = rank('tee').results.map((x) => [x.product.id, x.score])
    const b = rank('tee', {}, catalogue().reverse()).results.map((x) => [x.product.id, x.score])
    expect(b).toEqual(a)
  })
})

describe('7 · fallback stages', () => {
  it('moves from strong to acceptable to labelled alternatives, never incompatible', () => {
    const strict = buildConfig({ settings: { min_strong_score: 100, min_acceptable_score: 100, min_fallback_score: 40 } })
    const r = rank('tee', { config: strict })
    expect(r.stageUsed).toBe(3)
    expect(r.results.every((x) => x.alternative && x.tier !== 'incompatible')).toBe(true)
    const normal = rank('tee')
    expect(normal.stageUsed).toBeLessThan(3)
    expect(normal.results[0].tier).toBe('strong')
  })

  it('returns fewer results rather than padding with poor matches', () => {
    const r = rank('tee', { config: buildConfig({ settings: { min_strong_score: 100, min_acceptable_score: 100, min_fallback_score: 100 } }) })
    expect(r.results).toHaveLength(0)
  })
})

describe('8 · explanations', () => {
  it('cite only contributing factors, in English and Arabic, matching the chips', () => {
    const r = rank('tee', { variantId: 'tee-black' })
    const top = r.results[0]
    const en = explainRecommendation(top, r.source)
    expect(en).toMatch(/beige/i)
    expect(factorChips(top, r.source).find((c) => c.id === 'color').text).toBe(`Colour match ${Math.round(top.factors.color.value * 100)}%`)
    setCurrentLang('ar')
    const ar = explainRecommendation(top, r.source)
    expect(ar).not.toBe(en)
    expect(ar).toMatch(/[؀-ۿ]/)
    expect(ar).not.toMatch(/match\.why/)
  })
})

describe('9 · configuration', () => {
  it('database weights and category rules change live rankings', () => {
    // T-shirt → shoes is a weak curated pair by default, so sneakers stay out of a strong list
    expect(ids(rank('tee', { variantId: 'tee-black' }))).not.toContain('sneakers')
    const db = { complements: [{ category_id: 'tshirts', complement_id: 'shoes', weight: 30 }] }
    expect(ids(rank('tee', { variantId: 'tee-black', config: buildConfig(db) }))).toContain('sneakers')
    const blocked = { complements: [{ category_id: 'tshirts', complement_id: 'jeans', weight: 0 }] }
    expect(rank('tee', { config: buildConfig(blocked) }).results.some((x) => x.product.category === 'jeans')).toBe(false)
    const styleHeavy = buildConfig({ settings: { weight_category: 10, weight_color: 0, weight_style: 90, weight_silhouette: 0 } })
    expect(styleHeavy.weights.style).toBeCloseTo(0.9)
  })

  it('validates configuration and reports problems instead of crashing', () => {
    const c = buildConfig({
      settings: { weight_color: -5, min_strong_score: 40, min_acceptable_score: 70, min_fallback_score: 50 },
      categories: [{ id: 'tshirts', role: 'hat-stand' }],
      color_pairs: [{ color_a: 'black', color_b: 'plaidish', score: 99 }],
    })
    const codes = c.warnings.map((w) => w.code)
    expect(codes).toEqual(expect.arrayContaining(['invalid-weight', 'thresholds-order', 'invalid-role', 'invalid-pair', 'pair-unknown-color']))
    expect(c.settings.minStrongScore).toBeGreaterThanOrEqual(c.settings.minAcceptableScore)
    expect(validateSettingsInput({ weight_category: 0, weight_color: 0, weight_style: 0, weight_silhouette: 0, cross_brand_bonus: 5, diversity_penalty: 4, min_strong_score: 60, min_acceptable_score: 50, min_fallback_score: 45 })).toContain('weightsZero')
    expect(validateSettingsInput({ weight_category: 30, weight_color: 30, weight_style: 25, weight_silhouette: 15, cross_brand_bonus: 5, diversity_penalty: 4, min_strong_score: 60, min_acceptable_score: 50, min_fallback_score: 45 })).toEqual([])
  })
})
