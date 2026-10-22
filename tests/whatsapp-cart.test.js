// Bag → WhatsApp ordering: grouping by brand, message contents, phone validation and
// variant/size/stock correctness of bag lines.
import { afterEach, describe, expect, it } from 'vitest'
import { addedQty, buildCartLines } from '../src/lib/cart.js'
import { buildOrderMessage, formatWhatsApp, groupCartByBrand, isValidWhatsApp, messageColour, normalizeWhatsApp, whatsappUrl } from '../src/lib/whatsapp.js'
import { setCurrentLang } from '../src/i18n/core.js'

const egp = (n) => `EGP ${n.toLocaleString('en-US')}`

const brands = {
  northline: { id: 'northline', name: 'NORTHLINE', status: 'approved', whatsapp: '201001110001' },
  studio: { id: 'studio', name: 'STUDIO FORM', status: 'approved', whatsapp: '+20 100 222 0002' }, // unnormalised on purpose
  silent: { id: 'silent', name: 'SILENT', status: 'approved', whatsapp: null },
  broken: { id: 'broken', name: 'BROKEN', status: 'approved', whatsapp: 'call us' },
  gone: { id: 'gone', name: 'GONE', status: 'suspended', whatsapp: '201009990009' },
}
const img = (src) => [{ src, kind: 'model' }]
const products = {
  tee: {
    id: 'tee', name: 'Oversized T-Shirt', brandId: 'northline', price: 1250, status: 'active', stock: 64, images: img('tee-default.jpg'),
    variants: [
      { id: 'v-black', name: 'Washed Black', colorKey: 'black', hex: '#141414', stock: 40, images: img('tee-black.jpg') },
      { id: 'v-white', name: 'Off-white', colorKey: 'off-white', hex: '#ece6da', stock: 2, images: img('tee-white.jpg') },
      { id: 'v-grey', name: 'Grey', colorKey: 'grey', hex: '#9a9893', stock: 0, images: img('tee-grey.jpg') },
    ],
  },
  cargo: { id: 'cargo', name: 'Beige Cargo', brandId: 'studio', price: 1850, status: 'active', stock: 40, colors: ['beige'], images: img('cargo.jpg'), variants: [] },
  cap: { id: 'cap', name: 'Cap', brandId: 'silent', price: 450, status: 'active', stock: 5, colors: ['black'], images: img('cap.jpg'), variants: [] },
  bag: { id: 'bag', name: 'Tote', brandId: 'broken', price: 900, status: 'active', stock: 5, colors: ['black'], images: img('bag.jpg'), variants: [] },
  hidden: { id: 'hidden', name: 'Hidden', brandId: 'studio', price: 10, status: 'hidden', stock: 5, colors: ['black'], images: img('h.jpg'), variants: [] },
  suspended: { id: 'suspended', name: 'Suspended', brandId: 'gone', price: 10, status: 'active', stock: 5, colors: ['black'], images: img('s.jpg'), variants: [] },
}
const entry = (productId, size, { variantId = null, color = null, qty = 1 } = {}) => ({ key: `${productId}__${size}__${variantId ?? color}`, productId, size, color, variantId, qty })

afterEach(() => setCurrentLang('en'))

describe('phone numbers', () => {
  it('normalises common formats to wa.me digits', () => {
    expect(normalizeWhatsApp('+20 100 123 4567')).toBe('201001234567')
    expect(normalizeWhatsApp('0020 100 123 4567')).toBe('201001234567')
    expect(normalizeWhatsApp('01001234567')).toBe('201001234567') // Egyptian local mobile
    expect(normalizeWhatsApp('+44 (20) 7946-0958')).toBe('442079460958')
    expect(normalizeWhatsApp('201001234567')).toBe('201001234567')
  })

  it('rejects missing, short, too long, lettered or zero-country numbers', () => {
    for (const bad of [null, undefined, '', '   ', '12345', 'call us', '+20 100 abc 4567', '+0 100 123 4567', '1234567890123456', '++201001234567']) {
      expect(normalizeWhatsApp(bad)).toBeNull()
      expect(isValidWhatsApp(bad)).toBe(false)
    }
  })

  it('builds wa.me links without "+" or spaces and with the message URL-encoded', () => {
    const url = whatsappUrl('+20 100 123 4567', 'Hi & bye\nسطر')
    expect(url).toBe(`https://wa.me/201001234567?text=${encodeURIComponent('Hi & bye\nسطر')}`)
    expect(url).not.toMatch(/wa\.me\/\+|\s/)
    expect(whatsappUrl(null, 'x')).toBeNull()
    expect(whatsappUrl('nope', 'x')).toBeNull()
    expect(formatWhatsApp('201001234567')).toBe('+20 100 123 4567')
  })
})

describe('bag lines', () => {
  it('keep the chosen variant, its image, colour, size and price', () => {
    const [line] = buildCartLines([entry('tee', 'XL', { variantId: 'v-white', qty: 2 })], products, brands)
    expect(line).toMatchObject({ size: 'XL', qty: 2, color: 'off-white', colorName: 'Off-white', image: 'tee-white.jpg', stock: 2, maxQty: 2, soldOut: false, overStock: false })
    expect(line.product.price).toBe(1250)
  })

  it('flag sold-out variants and quantities above stock', () => {
    const lines = buildCartLines([entry('tee', 'M', { variantId: 'v-grey' }), entry('tee', 'L', { variantId: 'v-white', qty: 5 })], products, brands)
    expect(lines[0]).toMatchObject({ soldOut: true, maxQty: 1 })
    expect(lines[1]).toMatchObject({ overStock: true, stock: 2 })
  })

  it('drop lines whose product, variant or brand is no longer sellable', () => {
    const lines = buildCartLines([
      entry('missing', 'M'), entry('tee', 'M', { variantId: 'v-deleted' }), entry('hidden', 'M', { color: 'black' }), entry('suspended', 'M', { color: 'black' }),
    ], products, brands)
    expect(lines).toEqual([])
  })

  it('never add more than is in stock (or 10)', () => {
    expect(addedQty(0, 3, 2)).toBe(2)
    expect(addedQty(2, 1, 2)).toBe(2)
    expect(addedQty(9, 5, 40)).toBe(10)
    expect(addedQty(0, 1, 0)).toBe(0)
  })
})

describe('grouping by brand', () => {
  const cart = [
    entry('tee', 'XL', { variantId: 'v-black' }),
    entry('cargo', '32', { color: 'beige', qty: 2 }),
    entry('tee', 'L', { variantId: 'v-white', qty: 2 }),
    entry('cap', 'OS', { color: 'black' }),
    entry('bag', 'OS', { color: 'black' }),
  ]
  const groups = () => groupCartByBrand(buildCartLines(cart, products, brands), brands)

  it('creates one group per brand, in bag order, each with only its own products', () => {
    const g = groups()
    expect(g.map((x) => x.brand.id)).toEqual(['northline', 'studio', 'silent', 'broken'])
    expect(g[0].lines.map((l) => l.product.id)).toEqual(['tee', 'tee'])
    expect(g[1].lines.map((l) => l.product.id)).toEqual(['cargo'])
    for (const group of g) expect(group.lines.every((l) => l.product.brandId === group.brand.id)).toBe(true)
  })

  it('totals and counts are per brand', () => {
    const [north, studio] = groups()
    expect(north).toMatchObject({ count: 3, total: 1250 + 2500, whatsapp: '201001110001', problem: null })
    expect(studio).toMatchObject({ count: 2, total: 3700, whatsapp: '201002220002', problem: null })
  })

  it('a brand without a valid number gets an explanation instead of a link — never another brand\'s number', () => {
    const g = groups()
    expect(g[2]).toMatchObject({ whatsapp: null, problem: 'noWhatsapp' })
    expect(g[3]).toMatchObject({ whatsapp: null, problem: 'noWhatsapp' })
  })

  it('sold-out lines are left out of the order; over-stock lines block sending', () => {
    const lines = buildCartLines([entry('tee', 'M', { variantId: 'v-grey' }), entry('tee', 'XL', { variantId: 'v-black' })], products, brands)
    const [g] = groupCartByBrand(lines, brands)
    expect(g.orderable.map((l) => l.variantId)).toEqual(['v-black'])
    expect(g.blocked).toHaveLength(1)
    expect(g.problem).toBeNull()
    const over = groupCartByBrand(buildCartLines([entry('tee', 'L', { variantId: 'v-white', qty: 5 })], products, brands), brands)[0]
    expect(over.problem).toBe('overStock')
    const allSold = groupCartByBrand(buildCartLines([entry('tee', 'M', { variantId: 'v-grey' })], products, brands), brands)[0]
    expect(allSold.problem).toBe('nothingOrderable')
  })

  it('an empty bag produces no groups (nothing to open)', () => {
    expect(groupCartByBrand(buildCartLines([], products, brands), brands)).toEqual([])
  })
})

describe('WhatsApp message', () => {
  const lines = buildCartLines([
    entry('tee', 'XL', { variantId: 'v-black' }),
    entry('cargo', '32', { color: 'beige', qty: 2 }),
    entry('tee', 'L', { variantId: 'v-white', qty: 2 }),
  ], products, brands)
  const opts = { formatPrice: egp, colourOf: messageColour, origin: 'https://lookr.example' }

  it('lists only that brand\'s items with colour + variant, size, quantity, price, subtotal and link', () => {
    const [north, studio] = groupCartByBrand(lines, brands)
    const msg = buildOrderMessage(north, opts)
    expect(msg).toContain('NORTHLINE')
    expect(msg).toContain('1. Oversized T-Shirt')
    expect(msg).toContain('Colour: Black (Washed Black)')
    expect(msg).toContain('Size: XL')
    expect(msg).toContain('2. Oversized T-Shirt')
    expect(msg).toContain('Colour: Off-white')
    expect(msg).toContain('Size: L')
    expect(msg).toContain('Quantity: 2')
    expect(msg).toContain('Price: EGP 1,250 × 2 = EGP 2,500')
    expect(msg).toContain('Link: https://lookr.example/product/tee')
    expect(msg).toContain('Total items: 3')
    expect(msg).toContain('Estimated total: EGP 3,750')
    expect(msg).toMatch(/confirmation and any payment will be arranged directly/)
    // nothing from the other brand leaks in
    expect(msg).not.toContain('Beige Cargo')
    expect(msg).not.toContain('STUDIO FORM')
    const studioMsg = buildOrderMessage(studio, opts)
    expect(studioMsg).toContain('Beige Cargo')
    expect(studioMsg).not.toContain('Oversized T-Shirt')
  })

  it('is written in Arabic when the site is in Arabic', () => {
    setCurrentLang('ar')
    const [north] = groupCartByBrand(lines, brands)
    const msg = buildOrderMessage(north, opts)
    expect(msg.startsWith('السلام عليكم، عايز أطلب المنتجات دي من براند NORTHLINE')).toBe(true)
    expect(msg).toContain('اللون: أسود (Washed Black)')
    expect(msg).toContain('المقاس: XL')
    expect(msg).toContain('الكمية: 2')
    expect(msg).toContain('إجمالي المنتجات: 3')
    expect(msg).toContain('الإجمالي التقريبي: EGP 3,750')
    expect(msg).toContain('مستني تأكيد التوفر والتفاصيل')
  })

  it('round-trips through the wa.me link exactly', () => {
    const [north] = groupCartByBrand(lines, brands)
    const msg = buildOrderMessage(north, opts)
    const url = new URL(whatsappUrl(north.whatsapp, msg))
    expect(url.pathname).toBe('/201001110001')
    expect(url.searchParams.get('text')).toBe(msg)
  })

  it('leaves out prices when a product has none, and links when there is no origin', () => {
    const noPrice = { ...products.cargo, price: undefined }
    const [g] = groupCartByBrand(buildCartLines([entry('cargo', '32', { color: 'beige' })], { cargo: noPrice }, brands), brands)
    const msg = buildOrderMessage(g, { formatPrice: egp, colourOf: messageColour })
    expect(msg).not.toMatch(/Price:|Estimated total|Link:/)
    expect(msg).toContain('Total items: 1')
  })
})
