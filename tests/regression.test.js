// Regression tests for the problems found in the matching quality audit.
import { beforeEach, describe, expect, it } from 'vitest'
import {
  buildConfig, explainRecommendation, factorChips, latestOnly, loadCandidatePool, preferredColorKeys,
  productRole, rankRecommendations, resolveColor, withFreshStock,
} from '../src/lib/matching/index.js'
import { setCurrentLang } from '../src/i18n/core.js'
import { brands, broadCatalogue } from './fixtures-broad.js'

const config = buildConfig()
const rank = (id, opts = {}, products = broadCatalogue()) =>
  rankRecommendations({ source: products.find((p) => p.id === id), products, brands, config, diagnostics: true, ...opts })
const ids = (r) => r.results.map((x) => x.product.id)
const find = (r, id) => r.results.find((x) => x.product.id === id)
const shuffle = (list, seed = 7) => {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) { seed = (seed * 9301 + 49297) % 233280; const j = Math.floor((seed / 233280) * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

beforeEach(() => setCurrentLang('en'))

describe('every category gets outfit-sensible partners', () => {
  // role → roles that may never be recommended for it (they would not complete the outfit)
  const forbidden = {
    top: ['top', 'one_piece', 'set'],
    bottom: ['bottom', 'one_piece', 'set'],
    one_piece: ['top', 'bottom', 'one_piece', 'set'],
    set: ['top', 'bottom', 'one_piece', 'set'],
    footwear: ['footwear'],
    outerwear: ['outerwear'],
  }
  const sources = broadCatalogue().filter((p) => p.status === 'active' && p.brandId !== 'x')
  it.each(sources.map((p) => [p.id, p.category]))('%s (%s)', (id) => {
    const r = rank(id)
    const role = productRole(r.source.product, config).role
    expect(r.results.length).toBeGreaterThan(0)
    for (const x of r.results) {
      const candRole = productRole(x.product, config).role
      expect(forbidden[role] ?? []).not.toContain(candRole)
      // hard rules hold for every source
      expect(x.product.id).not.toBe(id)
      expect(x.product.status).toBe('active')
      expect(x.product.brandId).not.toBe('x')
      if (x.variant) expect(x.variant.stock).toBeGreaterThan(0)
      // the shown number is the score the factors produce
      expect(x.score).toBe(Math.round(x.base)) // base is already rounded to 0.1
    }
    expect(new Set(ids(r)).size).toBe(r.results.length)
  })

  it('two accessories of the same kind are never paired; different kinds can be', () => {
    const necklace = rank('necklace-gold')
    expect(ids(necklace)).not.toContain('earrings-silver')
    expect(necklace.excluded.find((e) => e.product.id === 'earrings-silver')?.reason).toBe('category-incompatible')
  })

  it('sets and one-pieces are completed with shoes, outerwear and accessories', () => {
    for (const id of ['set-grey', 'coord-linen', 'dress-black', 'jumpsuit-olive']) {
      const roles = new Set(rank(id).results.map((x) => productRole(x.product, config).role))
      expect(roles.has('footwear')).toBe(true)
      expect([...roles].every((r) => ['footwear', 'outerwear', 'accessory'].includes(r))).toBe(true)
    }
  })
})

describe('audit fixes', () => {
  it('a product with no recorded colour is still a candidate (not "out of stock")', () => {
    const r = rank('tee-black')
    expect(r.excluded.find((e) => e.product.id === 'no-meta')?.reason).not.toBe('out-of-stock')
  })

  it('missing colour/style data cannot outrank a pairing whose colour and style were checked', () => {
    const r = rank('no-meta') // trousers with no colour, style or fit
    for (const x of r.results) expect(x.score).toBeLessThanOrEqual(70)
    const full = rank('tr-beige')
    expect(full.results[0].score).toBeGreaterThan(r.results[0].score)
  })

  it('fit is not treated as missing data for shoes and accessories', () => {
    const r = rank('dress-black')
    const shoes = r.results.find((x) => productRole(x.product, config).role === 'footwear')
    expect(shoes.factors.silhouette.relevant).toBe(false)
    expect(shoes.coverage).toBe(1)
  })

  it('navy works as a neutral (burgundy + navy is not a clash)', () => {
    const navy = find(rank('knit-burgundy'), 'tr-navy')
    expect(navy.factors.color.relation).not.toBe('clash')
    expect(navy.clash).toBe(false)
    expect(resolveColor('navy', config).neutral).toBe(true)
  })

  it('a colour clash is only ever offered as a labelled alternative', () => {
    // an admin scores black + beige as a poor pair (5/30): it must leave the strong list
    const clashing = buildConfig({ color_pairs: [{ color_a: 'beige', color_b: 'black', score: 5 }] })
    const r = rank('tee-black', { config: clashing })
    const beige = find(r, 'tr-beige')
    if (beige) expect(beige.alternative).toBe(true)
    expect(r.excluded.some((e) => e.product.id === 'tr-beige') || beige?.alternative).toBe(true)
    expect(rank('tee-black').results[0].product.id).toBe('tr-beige')
  })

  it('unconfigured categories use the product name (Swim Shorts → bottom)', () => {
    const swim = broadCatalogue().find((p) => p.id === 'swim')
    expect(productRole(swim, config).role).toBe('bottom')
    const r = rank('swim')
    expect(r.results.every((x) => productRole(x.product, config).role !== 'bottom')).toBe(true)
  })

  it('acceptable matches complete the list when strong ones run out', () => {
    const r = rank('belt-brown')
    expect(r.results.length).toBe(config.settings.limit)
    expect(r.results.some((x) => x.stage === 2)).toBe(true)
  })

  it('explanations name the colour relation for patterned items instead of claiming missing data', () => {
    const r = rank('dress-floral')
    const sandals = find(r, 'sandal-tan')
    expect(explainRecommendation(sandals, r.source)).toMatch(/pattern/i)
    expect(explainRecommendation(sandals, r.source)).not.toMatch(/limited/i)
  })
})

describe('score consistency', () => {
  it('results are shown in score order, alternatives last — the bonus never puts a weaker match first', () => {
    for (const bonus of [0, 5, 10]) {
      const cfg = buildConfig({ settings: { cross_brand_bonus: bonus } })
      for (const id of ['tee-black', 'tee-mustard', 'tr-navy', 'dress-black', 'belt-brown', 'bag-black']) {
        const r = rank(id, { config: cfg })
        const main = r.results.filter((x) => !x.alternative)
        for (let i = 1; i < main.length; i++) expect(main[i - 1].score).toBeGreaterThanOrEqual(main[i].score)
        const firstAlt = r.results.findIndex((x) => x.alternative)
        if (firstAlt >= 0) expect(r.results.slice(firstAlt).every((x) => x.alternative)).toBe(true)
      }
    }
  })

  it('chips and explanation come from the same factor values as the score', () => {
    const r = rank('tee-black')
    for (const x of r.results) {
      const chips = factorChips(x, r.source)
      const colour = chips.find((c) => c.id === 'color')
      if (x.factors.color.applicable) expect(colour.text).toBe(`Colour match ${Math.round(x.factors.color.value * 100)}%`)
      else expect(colour).toBeUndefined()
      expect(chips.some((c) => c.id === 'cross')).toBe(x.bonus > 0)
      const contributions = Object.values(x.factors).reduce((s, f) => s + f.contribution, 0)
      expect(contributions).toBeCloseTo(x.base, 0)
    }
  })

  it('is deterministic and never returns a product twice, even with duplicated input', () => {
    const base = rank('tee-black').results.map((x) => [x.product.id, x.score])
    const products = broadCatalogue()
    const messy = shuffle([...products, ...products.slice(0, 10)])
    const again = rankRecommendations({ source: products.find((p) => p.id === 'tee-black'), products: messy, brands, config }).results
    expect(again.map((x) => [x.product.id, x.score])).toEqual(base)
  })
})

describe('edge cases', () => {
  it('empty catalogue, missing source and a lone product all return nothing safely', () => {
    const tee = broadCatalogue().find((p) => p.id === 'tee-black')
    expect(rankRecommendations({ source: tee, products: [], brands, config }).results).toEqual([])
    expect(rankRecommendations({ source: null, products: broadCatalogue(), brands, config }).results).toEqual([])
    expect(rankRecommendations({ source: tee, products: [tee], brands, config }).results).toEqual([])
  })

  it('with too few candidates it shows fewer results instead of padding', () => {
    const products = broadCatalogue().filter((p) => ['tee-black', 'tr-beige', 'bag-black'].includes(p.id))
    const r = rankRecommendations({ source: products[0], products, brands, config })
    expect(r.results.length).toBeLessThan(config.settings.limit)
    expect(ids(r)).toContain('tr-beige')
  })

  it('ignores sold-out variants of the source when choosing its colour by default', () => {
    const sold = broadCatalogue().find((p) => p.id === 'sold')
    const r = rankRecommendations({ source: sold, products: broadCatalogue(), brands, config })
    expect(r.source.colour.key).toBe('black')
  })
})

describe('candidate pool: errors, races and stale stock', () => {
  const products = broadCatalogue()

  it('falls back to the loaded catalogue when the database call fails or returns garbage', async () => {
    const failing = await loadCandidatePool({ fetchCandidates: async () => { throw new Error('connection reset') }, categories: ['jeans'], colors: [], fallback: products })
    expect(failing).toMatchObject({ source: 'fallback', error: 'connection reset' })
    expect(failing.products).toBe(products)
    const garbage = await loadCandidatePool({ fetchCandidates: async () => ({ rows: [] }), categories: ['jeans'], colors: [], fallback: products })
    expect(garbage.source).toBe('fallback')
    const ok = await loadCandidatePool({ fetchCandidates: async (cats) => products.filter((p) => cats.includes(p.category)), categories: ['jeans'], colors: [], fallback: [] })
    expect(ok.source).toBe('database')
    expect(ok.products.every((p) => p.category === 'jeans')).toBe(true)
    // ranking still works on the fallback pool
    const r = rankRecommendations({ source: products[0], products: failing.products, brands, config })
    expect(r.results.length).toBeGreaterThan(0)
  })

  it('a slow, older response never overwrites a newer one', async () => {
    const gate = latestOnly()
    let resolveOld
    const old = gate(new Promise((res) => { resolveOld = res }))
    const recent = gate(Promise.resolve('white-variant pool'))
    resolveOld('black-variant pool') // arrives last
    expect(await recent).toEqual({ stale: false, value: 'white-variant pool' })
    expect(await old).toEqual({ stale: true })
    const failedOld = gate(Promise.reject(new Error('timeout')))
    const newest = gate(Promise.resolve('newest'))
    expect(await failedOld).toEqual({ stale: true })
    expect(await newest).toEqual({ stale: false, value: 'newest' })
  })

  it('uses fresh store stock over an older candidate response', () => {
    const fetched = products.filter((p) => p.id === 'sold')
    const soldOutNow = { ...fetched[0], variants: fetched[0].variants.map((v) => ({ ...v, stock: 0 })), stock: 0 }
    const pool = withFreshStock(fetched, { sold: soldOutNow })
    const r = rankRecommendations({ source: products.find((p) => p.id === 'tee-black'), products: pool, brands, config, diagnostics: true })
    expect(ids(r)).not.toContain('sold')
    expect(r.excluded.find((e) => e.product.id === 'sold')?.reason).toBe('out-of-stock')
  })

  it('asks the database for colours that suit the selected colour', () => {
    const forBlack = preferredColorKeys(resolveColor('black', config), config)
    expect(forBlack).toEqual(expect.arrayContaining(['beige', 'olive', 'camel']))
    expect(preferredColorKeys(resolveColor({ name: '???' }, config), config)).toEqual([])
  })
})
