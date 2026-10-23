// Product-page outfit builder: TOP and BOTTOM slots with independent selections, live
// totals, per-piece validation and bag lines (same-brand only, existing cart + WhatsApp rules).
import { describe, expect, it } from 'vitest'
import { buildConfig, rankRecommendations } from '../src/lib/matching/index.js'
import { buildCartLines } from '../src/lib/cart.js'
import { groupCartByBrand } from '../src/lib/whatsapp.js'
import {
  buildSlotLists, indexIn, initialSelection, outfitCartItems, outfitReducer, outfitTotal, pieceImage, pieceIssues, pickFor, resolvePiece, slotOf,
} from '../src/lib/outfitBuilder.js'

const config = buildConfig()
const brands = [{ id: 'north', status: 'approved' }, { id: 'rival', status: 'approved' }]
const brandById = Object.fromEntries(brands.map((b) => [b.id, b]))
const img = (src, kind = 'model') => ({ src: `https://cdn.test/${src}.jpg`, kind, alt: src })
const V = (id, colorKey, stock = 5, extra = {}) => ({ id, colorKey, name: colorKey, hex: '#111111', stock, images: [img(id, 'cutout')], ...extra })
const P = (o) => ({ name: o.id, brandId: 'north', status: 'active', stock: 5, popularity: 10, tags: [], sizes: ['S', 'M', 'L'], colors: ['black'], style: 'minimal', fit: 'regular', images: [img(o.id)], variants: [], ...o })

const catalogue = () => [
  P({ id: 'tee-green', name: 'Jack Logo Tee', category: 'tshirts', price: 450, colors: ['green'], variants: [V('tg-green', 'green')] }),
  P({ id: 'tee-black', name: 'Printed Tee', category: 'tshirts', price: 560, colors: ['black'] }),
  P({ id: 'tee-white', name: 'Pocket Tee', category: 'tshirts', price: 500, colors: ['white'] }),
  P({ id: 'pant-beige', name: 'Casual Trousers', category: 'trousers', price: 1030, colors: ['beige'], sizes: ['30', '32', '34'] }),
  P({ id: 'jeans-grey', name: 'Wide Jeans', category: 'jeans', price: 800, colors: ['charcoal'], sizes: ['30', '32'], variants: [V('jg-charcoal', 'charcoal', 0), V('jg-black', 'black', 3)] }),
  P({ id: 'pant-olive', name: 'Cargo Trousers', category: 'trousers', price: 900, colors: ['olive'], sizes: ['M', 'L'] }),
  P({ id: 'jacket', name: 'Utility Jacket', category: 'jackets', price: 2000, colors: ['black'] }),
  P({ id: 'shoes', category: 'shoes', price: 1500, colors: ['white'], sizes: ['42'] }),
  // a hidden piece and other brands never appear
  P({ id: 'pant-hidden', category: 'trousers', price: 700, status: 'hidden', colors: ['beige'] }),
  P({ id: 'rival-pant', brandId: 'rival', category: 'trousers', price: 300, colors: ['beige'], popularity: 999 }),
  P({ id: 'rival-tee', brandId: 'rival', category: 'tshirts', price: 300, colors: ['white'], popularity: 999 }),
]

function setup(openId, products = catalogue()) {
  const product = products.find((p) => p.id === openId)
  const productById = Object.fromEntries(products.map((p) => [p.id, p]))
  // the same engine call the page makes through useRecommendations (same brand only)
  const { results } = rankRecommendations({ source: product, products, brands, config, limit: 24, sameBrandOnly: true })
  const lists = buildSlotLists({ product, recommendations: results, products, brands, config })
  return { product, productById, lists, products }
}
const ids = (list) => list.map((e) => e.product.id)

describe('slots', () => {
  it('tops, jackets and bottoms get the builder; shoes and accessories keep the classic page', () => {
    const byId = Object.fromEntries(catalogue().map((p) => [p.id, p]))
    expect(slotOf(byId['tee-black'], config)).toBe('top')
    expect(slotOf(byId['jeans-grey'], config)).toBe('bottom')
    expect(slotOf(byId.jacket, config)).toBe('top') // worn on top, like a T-shirt
    expect(slotOf(byId.shoes, config)).toBeNull()
  })

  it('1 · opening a T-shirt puts it in TOP above a same-brand pair of trousers', () => {
    const { lists } = setup('tee-black')
    expect(lists.anchor).toBe('top')
    expect(lists.top[0].product.id).toBe('tee-black')
    expect(lists.bottom.length).toBeGreaterThan(0)
    expect(lists.bottom.every((e) => slotOf(e.product, config) === 'bottom')).toBe(true)
  })

  it('2 · opening trousers puts them in BOTTOM below a same-brand T-shirt', () => {
    const { lists } = setup('pant-beige')
    expect(lists.anchor).toBe('bottom')
    expect(lists.bottom[0].product.id).toBe('pant-beige')
    expect(lists.top.length).toBeGreaterThan(0)
    expect(lists.top.every((e) => slotOf(e.product, config) === 'top')).toBe(true)
  })

  it('6 · every alternative is from the same brand, active, eligible for its slot, and listed once', () => {
    for (const open of ['tee-black', 'tee-green', 'pant-beige', 'jeans-grey']) {
      const { lists } = setup(open)
      for (const slot of ['top', 'bottom']) {
        const list = lists[slot]
        expect(list.every((e) => e.product.brandId === 'north' && e.product.status === 'active')).toBe(true)
        expect(list.every((e) => slotOf(e.product, config) === slot)).toBe(true)
        expect(new Set(ids(list)).size).toBe(list.length)
      }
      expect([...ids(lists.top), ...ids(lists.bottom)]).not.toContain('pant-hidden')
      expect([...ids(lists.top), ...ids(lists.bottom)].some((id) => id.startsWith('rival'))).toBe(false)
      expect([...ids(lists.top), ...ids(lists.bottom)]).not.toContain('shoes')
      expect(ids(lists.bottom)).not.toContain('jacket')
    }
  })

  it('the opened piece is first in its slot and not repeated among its alternatives', () => {
    const { lists } = setup('tee-black')
    expect(ids(lists.top).filter((id) => id === 'tee-black')).toHaveLength(1)
    expect(ids(lists.top).slice(1).length).toBeGreaterThan(0)
  })

  it('a recommended partner starts in the colour that is in stock', () => {
    const { lists } = setup('tee-white')
    const jeans = lists.bottom.find((e) => e.product.id === 'jeans-grey')
    expect(jeans.variant.id).toBe('jg-black') // charcoal is sold out
  })

  it('no same-brand partner → an empty partner slot, never another brand', () => {
    const products = [P({ id: 'solo-tee', category: 'tshirts', price: 400 }), P({ id: 'rival-pant', brandId: 'rival', category: 'trousers', price: 300 })]
    const { lists } = setup('solo-tee', products)
    expect(ids(lists.top)).toEqual(['solo-tee'])
    expect(lists.bottom).toEqual([])
  })
})

describe('jackets', () => {
  it('opening a jacket puts it in TOP above same-brand trousers', () => {
    const { lists } = setup('jacket')
    expect(lists.anchor).toBe('top')
    expect(lists.top[0].product.id).toBe('jacket')
    expect(lists.bottom.length).toBeGreaterThan(0)
    expect(lists.bottom.every((e) => slotOf(e.product, config) === 'bottom' && e.product.brandId === 'north')).toBe(true)
  })

  it('jackets are offered as tops for trousers and as alternatives to a T-shirt', () => {
    expect(ids(setup('pant-beige').lists.top)).toContain('jacket')
    expect(ids(setup('tee-black').lists.top)).toContain('jacket')
  })
})

describe('independent selection', () => {
  it('3 · changing TOP repeatedly never changes BOTTOM', () => {
    const { lists } = setup('tee-black')
    let s = initialSelection(lists)
    const bottom = s.bottom
    const seen = new Set([s.top.id])
    for (let i = 0; i < lists.top.length + 2; i++) {
      s = outfitReducer(s, { type: 'step', slot: 'top', dir: 1, list: lists.top })
      expect(s.bottom).toBe(bottom) // the very same object: untouched
      seen.add(s.top.id)
    }
    expect(lists.top.length).toBeGreaterThan(1)
    expect(seen.size).toBe(lists.top.length) // every alternative was reachable
    s = outfitReducer(s, { type: 'step', slot: 'top', dir: -1, list: lists.top })
    expect(s.bottom).toBe(bottom)
  })

  it('4 · changing BOTTOM repeatedly never changes TOP', () => {
    const { lists } = setup('pant-beige')
    let s = initialSelection(lists)
    s = outfitReducer(s, { type: 'size', slot: 'top', size: 'M' })
    const top = s.top
    for (let i = 0; i < 5; i++) {
      s = outfitReducer(s, { type: 'step', slot: 'bottom', dir: i % 2 ? -1 : 1, list: lists.bottom })
      expect(s.top).toBe(top)
    }
    expect(s.top.size).toBe('M')
  })

  it('arrows wrap around in both directions', () => {
    const { lists } = setup('tee-black')
    const s = initialSelection(lists)
    const back = outfitReducer(s, { type: 'step', slot: 'top', dir: -1, list: lists.top })
    expect(indexIn(lists.top, back.top)).toBe(lists.top.length - 1)
  })

  it('a slot with one piece does not move', () => {
    const list = [{ product: P({ id: 'only', category: 'tshirts', price: 1 }), variant: null }]
    const s = { top: pickFor(list[0]), bottom: null }
    expect(outfitReducer(s, { type: 'step', slot: 'top', dir: 1, list })).toBe(s)
  })

  it('a newly loaded partner list fills only the empty slot', () => {
    const { lists } = setup('tee-black')
    const s = { top: { ...pickFor(lists.top[0]), size: 'L' }, bottom: null }
    const filled = outfitReducer(s, { type: 'fill', lists })
    expect(filled.top).toBe(s.top)
    expect(filled.bottom.id).toBe(lists.bottom[0].product.id)
  })
})

describe('sizes and colours on switching', () => {
  it('a size is kept only when the new piece offers it', () => {
    const tee = { product: P({ id: 'a', category: 'tshirts', price: 1, sizes: ['S', 'M'] }) }
    const other = { product: P({ id: 'b', category: 'tshirts', price: 1, sizes: ['M', 'L'] }) }
    const third = { product: P({ id: 'c', category: 'tshirts', price: 1, sizes: ['XL'] }) }
    expect(pickFor(other, { ...pickFor(tee), size: 'M' }).size).toBe('M')
    expect(pickFor(other, { ...pickFor(tee), size: 'S' }).size).toBeNull()
    expect(pickFor(third, { ...pickFor(tee), size: 'S' }).size).toBe('XL') // its only size
  })

  it('never carries a colour across products', () => {
    const { lists, productById } = setup('pant-beige')
    let s = initialSelection(lists)
    s = outfitReducer(s, { type: 'step', slot: 'bottom', dir: 1, list: lists.bottom })
    const piece = resolvePiece(s.bottom, productById)
    if (piece.hasVariants) expect(piece.product.variants.some((v) => v.id === piece.variant.id)).toBe(true)
    else expect(piece.product.colors).toContain(piece.colorKey)
  })

  it('a palette product with several colours waits for a colour choice', () => {
    const multi = { product: P({ id: 'm', category: 'tshirts', price: 1, colors: ['black', 'white'] }) }
    expect(pickFor(multi).color).toBeNull()
  })
})

describe('7 · validation, each piece on its own', () => {
  const { productById } = setup('tee-black')
  const piece = (id, sel = {}) => resolvePiece({ ...pickFor({ product: productById[id] }), ...sel }, productById)

  it('asks for a size until one is chosen', () => {
    expect(pieceIssues(piece('tee-black'))).toEqual(['size'])
    expect(pieceIssues(piece('tee-black', { size: 'M' }))).toEqual([])
  })
  it('a sold-out colour must be changed; a fully sold-out piece cannot be added', () => {
    expect(pieceIssues(piece('jeans-grey', { variantId: 'jg-charcoal', size: '30' }))).toEqual(['colourSoldOut'])
    expect(pieceIssues(piece('jeans-grey', { variantId: 'jg-black', size: '30' }))).toEqual([])
    const gone = { ...productById, x: P({ id: 'x', category: 'tshirts', price: 1, stock: 0 }) }
    expect(pieceIssues(resolvePiece({ id: 'x', size: 'M' }, gone))).toEqual(['soldOut'])
  })
  it('a palette colour must be chosen when there are several', () => {
    const multi = { ...productById, m: P({ id: 'm', category: 'tshirts', price: 1, colors: ['black', 'white'] }) }
    expect(pieceIssues(resolvePiece({ id: 'm', size: 'M', color: null }, multi))).toEqual(['colour'])
    expect(pieceIssues(resolvePiece({ id: 'm', size: 'M', color: 'white' }, multi))).toEqual([])
  })
})

describe('5 · live total and details', () => {
  it('the total is the sum of the selected pieces, recalculated after every change', () => {
    const { lists, productById } = setup('tee-black')
    let s = initialSelection(lists)
    for (let i = 0; i < 6; i++) {
      const pieces = [resolvePiece(s.top, productById), resolvePiece(s.bottom, productById)]
      expect(outfitTotal(pieces)).toBe(productById[s.top.id].price + productById[s.bottom.id].price)
      s = outfitReducer(s, { type: 'step', slot: i % 2 ? 'top' : 'bottom', dir: 1, list: i % 2 ? lists.top : lists.bottom })
    }
  })

  it('example from the brief: EGP 560 T-shirt + EGP 800 jeans = EGP 1,360', () => {
    const { productById } = setup('tee-black')
    const pieces = [resolvePiece({ id: 'tee-black' }, productById), resolvePiece({ id: 'jeans-grey', variantId: 'jg-black' }, productById)]
    expect(outfitTotal(pieces)).toBe(1360)
  })

  it('prices, stock and images come from the live catalogue, not the list snapshot', () => {
    const { lists, productById } = setup('tee-black')
    const s = initialSelection(lists)
    const repriced = { ...productById, [s.top.id]: { ...productById[s.top.id], price: 999, stock: 2 } }
    const top = resolvePiece(s.top, repriced)
    expect(top.product.price).toBe(999)
    expect(top.stock).toBe(2)
  })

  it('the outfit card shows the selected colour\'s cut-out', () => {
    const { productById } = setup('tee-black')
    const g = resolvePiece({ id: 'tee-green', variantId: 'tg-green' }, productById)
    expect(pieceImage(g).src).toContain('tg-green')
  })
})

describe('adding one piece on its own', () => {
  it('only the piece being added needs its size and colour; the bag gets just that line', () => {
    const { productById } = setup('tee-black')
    const top = resolvePiece({ id: 'tee-black', size: 'M' }, productById)
    const bottom = resolvePiece({ id: 'pant-beige', size: null }, productById) // no size yet
    expect(pieceIssues(top)).toEqual([])
    expect(pieceIssues(bottom)).toEqual(['size'])
    expect(outfitCartItems([top])).toEqual([{ productId: 'tee-black', size: 'M', color: 'black', variantId: null, qty: 1 }])
  })
})

describe('8 · adding the outfit to the bag', () => {
  it('adds both pieces with their own size, colour, variant and price, as one brand group', () => {
    const { productById } = setup('tee-black')
    const pieces = [
      resolvePiece({ id: 'tee-green', variantId: 'tg-green', size: 'M' }, productById),
      resolvePiece({ id: 'jeans-grey', variantId: 'jg-black', size: '32' }, productById),
    ]
    expect(pieces.flatMap(pieceIssues)).toEqual([])
    const items = outfitCartItems(pieces)
    expect(items).toEqual([
      { productId: 'tee-green', size: 'M', color: 'green', variantId: 'tg-green', qty: 1 },
      { productId: 'jeans-grey', size: '32', color: 'black', variantId: 'jg-black', qty: 1 },
    ])
    // through the existing bag + WhatsApp grouping: both lines, one message for the brand
    const cart = items.map((i) => ({ ...i, key: `${i.productId}__${i.size}__${i.variantId ?? i.color}` }))
    const lines = buildCartLines(cart, productById, brandById)
    expect(lines.map((l) => [l.product.id, l.colorName, l.product.price])).toEqual([['tee-green', 'green', 450], ['jeans-grey', 'black', 800]])
    const groups = groupCartByBrand(lines, brandById)
    expect(groups).toHaveLength(1)
    expect(groups[0].lines ?? groups[0].items).toHaveLength(2)
  })

  it('a palette piece is added in the colour the shopper chose', () => {
    const products = [P({ id: 'm', category: 'tshirts', price: 1, colors: ['black', 'white'] })]
    const byId = { m: products[0] }
    expect(outfitCartItems([resolvePiece({ id: 'm', size: 'M', color: 'white' }, byId)])[0].color).toBe('white')
  })
})
