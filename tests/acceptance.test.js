// Fashion-quality acceptance cases from docs/matching-policy.md: positive and negative
// examples across formalwear, sportswear, streetwear, dresses, accessories and sets.
import { describe, expect, it } from 'vitest'
import { buildConfig, dressCodeClash, dressCodeOf, rankRecommendations } from '../src/lib/matching/index.js'

const config = buildConfig()
const brands = [{ id: 'a', status: 'approved' }, { id: 'b', status: 'approved' }]
let n = 0
const P = (o) => ({ id: o.id, name: o.name ?? o.id, brandId: ++n % 2 ? 'a' : 'b', status: 'active', stock: 5, popularity: 10, tags: [], colors: ['black'], ...o })

const catalogue = () => [
  P({ id: 'tracksuit', name: 'Grey Tracksuit Set', category: 'sets', style: 'sport', fit: 'relaxed', colors: ['grey'] }),
  P({ id: 'joggers', name: 'Black Joggers', category: 'trousers', style: 'sport', fit: 'relaxed' }),
  P({ id: 'running', name: 'Running Sneakers', category: 'shoes', style: 'sport', colors: ['white'] }),
  P({ id: 'leather-sneakers', name: 'White Leather Sneakers', category: 'shoes', style: 'minimal', colors: ['white'] }),
  P({ id: 'suit', name: 'Navy Two-Piece Suit', category: 'suits', style: 'tailored', fit: 'slim', colors: ['navy'] }),
  P({ id: 'tailored-trousers', name: 'Grey Tailored Trousers', category: 'trousers', style: 'tailored', fit: 'slim', colors: ['grey'] }),
  P({ id: 'oxfords', name: 'Black Oxford Shoes', category: 'shoes', style: 'formal' }),
  P({ id: 'loafers', name: 'Brown Loafers', category: 'shoes', style: 'classic', colors: ['brown'] }),
  P({ id: 'red-heels', name: 'Red Heels', category: 'heels', style: 'contemporary', colors: ['red'] }),
  P({ id: 'gown', name: 'Black Evening Gown', category: 'dresses', style: 'elegant', fit: 'slim' }),
  P({ id: 'slides', name: 'Pool Slides', category: 'shoes', style: 'sport' }),
  P({ id: 'hoodie', name: 'Oversized Hoodie', category: 'tshirts', style: 'streetwear', fit: 'oversized' }),
  P({ id: 'cargo', name: 'Olive Cargo', category: 'trousers', style: 'utility', fit: 'wide-leg', colors: ['olive'] }),
  P({ id: 'blazer', name: 'Black Blazer', category: 'jackets', style: 'tailored', fit: 'regular' }),
  P({ id: 'cap', name: 'Logo Cap', category: 'accessories', style: 'streetwear', tags: ['cap'] }),
  P({ id: 'clutch', name: 'Satin Clutch', category: 'bags', style: 'elegant' }),
  P({ id: 'backpack', name: 'Gym Backpack', category: 'bags', style: 'sport' }),
  P({ id: 'slip-dress', name: 'Slip Dress', category: 'dresses', style: 'minimal', fit: 'slim', colors: ['beige'] }),
  P({ id: 'black-jeans', name: 'Black Straight Jeans', category: 'jeans', style: 'minimal', fit: 'straight' }),
  P({ id: 'black-boots', name: 'Black Zip Boots', category: 'shoes', style: 'minimal' }),
]
const run = (id, products = catalogue()) => rankRecommendations({ source: products.find((p) => p.id === id), products, brands, config, diagnostics: true })
const shown = (r) => r.results.filter((x) => !x.alternative).map((x) => x.product.id)

describe('dress-code policy', () => {
  it('classifies pieces by style or by words in name/category/tags', () => {
    expect(dressCodeOf({ name: 'Red Heels', category: 'heels', style: 'contemporary' }, config)).toBe('formal')
    expect(dressCodeOf({ name: 'Grey Tracksuit Set', category: 'sets', style: 'casual' }, config)).toBe('athletic')
    expect(dressCodeOf({ name: 'Black Blazer', category: 'jackets', style: 'tailored' }, config)).toBe(null)
    expect(dressCodeOf({ name: 'White Leather Sneakers', category: 'shoes', style: 'minimal' }, config)).toBe(null)
  })

  it('negative: athletic + formal never appears in the normal list (the tracksuit + red heels report)', () => {
    const tracksuit = run('tracksuit')
    expect(shown(tracksuit)).not.toContain('red-heels')
    expect(shown(tracksuit)).not.toContain('oxfords')
    const heels = tracksuit.excluded.find((e) => e.product.id === 'red-heels')
    expect(heels?.reason).toBe('stage-not-needed') // available only as a labelled alternative
    expect(shown(run('suit'))).not.toContain('running')
    expect(shown(run('suit'))).not.toContain('slides')
    expect(shown(run('gown'))).not.toContain('running')
    expect(shown(run('joggers'))).not.toContain('oxfords')
  })

  it('positive: creative but valid mixes are still recommended', () => {
    expect(shown(run('suit'))).toEqual(expect.arrayContaining(['leather-sneakers', 'loafers', 'oxfords']))
    expect(shown(run('tracksuit'))).toEqual(expect.arrayContaining(['running', 'leather-sneakers', 'loafers']))
    expect(shown(run('hoodie'))).toContain('cargo')
    // hoodie + blazer is a scored pairing, not a clash (it may still be out-ranked by better matches)
    const products = catalogue()
    const hoodie = products.find((p) => p.id === 'hoodie')
    expect(dressCodeClash(products.find((p) => p.id === 'blazer'), hoodie, config)).toBe(false)
    const blazerVsHoodie = run('blazer', products.filter((p) => ['blazer', 'hoodie', 'cargo'].includes(p.id)))
    expect(shown(blazerVsHoodie)).toContain('hoodie')
    expect(shown(run('slip-dress'))).toEqual(expect.arrayContaining(['leather-sneakers', 'red-heels']))
  })

  it('a clash appears, labelled, when nothing else fits', () => {
    const products = catalogue().filter((p) => ['tracksuit', 'red-heels'].includes(p.id))
    const r = run('tracksuit', products)
    expect(r.results).toHaveLength(1)
    expect(r.results[0]).toMatchObject({ alternative: true, clash: true, clashReason: 'dress-code' })
  })
})

describe('accessories, footwear and sets', () => {
  it('neutral accents matching the outfit are not penalised (black clutch / boots with black)', () => {
    const gown = run('gown')
    const clutch = gown.results.find((x) => x.product.id === 'clutch')
    expect(clutch.factors.color.value).toBeGreaterThanOrEqual(0.75)
    const boots = run('black-jeans').results.find((x) => x.product.id === 'black-boots')
    expect(boots.factors.color).toMatchObject({ relation: 'tonal' })
    expect(boots.score).toBeGreaterThanOrEqual(75)
  })

  it('garments keep the stricter tonal rule (black jeans + black hoodie stays modest)', () => {
    const hoodie = run('black-jeans').results.find((x) => x.product.id === 'hoodie')
    if (hoodie) expect(hoodie.factors.color.value).toBeLessThan(0.75)
  })

  it('a matching set is completed with shoes and accessories, not with tops or bottoms', () => {
    const roles = run('tracksuit').results.map((x) => x.product.category)
    expect(roles).not.toContain('trousers')
    expect(roles).not.toContain('tshirts')
    expect(roles).toContain('shoes')
  })

  it('better acceptable matches are not kept out by weak strong-category ones', () => {
    // a black bag: T-shirts are a strong curated partner but score modestly here;
    // well-matched trousers (acceptable category) must still make the list
    const products = [
      P({ id: 'bag', name: 'Black Leather Tote', category: 'accessories', style: 'experimental', tags: ['bag'] }),
      ...['a', 'b', 'c', 'd', 'e', 'f'].map((s) => P({ id: `tee-${s}`, name: `Plain Tee ${s}`, category: 'tshirts', style: 'minimal-streetwear', colors: ['white'] })),
      P({ id: 'beige-trousers', name: 'Beige Trousers', category: 'trousers', style: 'experimental', colors: ['beige'] }),
    ]
    const r = run('bag', products)
    expect(r.results.map((x) => x.product.id)).toContain('beige-trousers')
    expect(r.results.filter((x) => x.product.category === 'tshirts').length).toBeGreaterThanOrEqual(3) // primary partners kept
  })
})
