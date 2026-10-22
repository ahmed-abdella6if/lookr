// WhatsApp ordering: the bag is a selection list, and each brand receives only its own
// products on its own number. Pure functions (no React, no DOM) so they can be tested.
//
// Phone format: wa.me needs the international number as digits only — no "+", spaces
// or leading zeros, e.g. 201001234567. normalizeWhatsApp() mirrors the database's
// private.normalize_whatsapp(), so what the form accepts is exactly what is stored.

import { getLang, t } from '../i18n/core.js'
import { COLORS, colorLabel } from '../data/taxonomy.js'

/**
 * "+20 100 123 4567", "0020 100 123 4567", "01001234567" (Egyptian local mobile)
 * → "201001234567". Returns null when the input isn't a plausible international number.
 */
export function normalizeWhatsApp(input) {
  const v = String(input ?? '').trim()
  if (!v) return null
  if (!/^\+?[0-9 ().-]+$/.test(v)) return null
  let d = v.replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2)
  if (!v.startsWith('+') && /^01\d{9}$/.test(d)) d = `2${d}`
  return /^[1-9]\d{7,14}$/.test(d) ? d : null
}

export const isValidWhatsApp = (input) => normalizeWhatsApp(input) !== null

/** "201001234567" → "+20 100 123 4567"-ish, for display only. */
export function formatWhatsApp(digits) {
  if (!digits) return ''
  const d = String(digits)
  if (d.startsWith('20') && d.length === 12) return `+20 ${d.slice(2, 5)} ${d.slice(5, 8)} ${d.slice(8)}`
  return `+${d}`
}

/** https://wa.me/<digits>?text=<encoded> — null when the number is missing or invalid. */
export function whatsappUrl(number, message) {
  const digits = normalizeWhatsApp(number)
  if (!digits) return null
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
}

/**
 * Split bag lines by brand, keeping the order brands first appear in the bag.
 * Lines that can't be ordered right now (sold out, or more than is in stock) are kept
 * for display but marked, and never go into the message.
 */
export function groupCartByBrand(lines, brandById) {
  const groups = new Map()
  for (const line of lines) {
    const brandId = line.product.brandId
    if (!groups.has(brandId)) {
      const brand = brandById[brandId] ?? { id: brandId, name: brandId }
      const whatsapp = normalizeWhatsApp(brand.whatsapp)
      groups.set(brandId, { brand, whatsapp, lines: [], orderable: [], blocked: [] })
    }
    const g = groups.get(brandId)
    g.lines.push(line)
    if (line.soldOut) g.blocked.push({ line, reason: 'soldOut' })
    else if (line.overStock) g.blocked.push({ line, reason: 'overStock' })
    else g.orderable.push(line)
  }
  return [...groups.values()].map((g) => ({
    ...g,
    count: g.orderable.reduce((s, l) => s + l.qty, 0),
    total: g.orderable.reduce((s, l) => s + (Number.isFinite(l.product.price) ? l.product.price * l.qty : 0), 0),
    hasPrices: g.orderable.every((l) => Number.isFinite(l.product.price)),
    // why this brand can't be messaged yet (shown next to its button)
    problem: !g.whatsapp ? 'noWhatsapp' : g.blocked.some((b) => b.reason === 'overStock') ? 'overStock' : !g.orderable.length ? 'nothingOrderable' : null,
  }))
}

/**
 * Colour for the message: the translated base colour plus the brand's exact variant name
 * when it says more ("أسود (Washed Black)", "Black (Washed Black)").
 */
export function messageColour(line) {
  const base = line.color ? colorLabel(line.color) : ''
  const variantName = line.variant?.name
  if (!variantName) return base || line.colorName || ''
  const plain = COLORS[line.color]?.label
  if (!base || variantName.toLowerCase() === (plain ?? '').toLowerCase()) return getLang() === 'ar' && base ? base : variantName
  return `${base} (${variantName})`
}

/**
 * The pre-filled message for one brand, in the shopper's current language.
 * @param {object} group      one entry from groupCartByBrand()
 * @param {object} opts
 * @param {(n:number)=>string} opts.formatPrice
 * @param {(line)=>string}    opts.colourOf   colour + exact variant, e.g. "أسود (Washed Black)"
 * @param {string} [opts.origin]               site origin for product links
 */
export function buildOrderMessage(group, { formatPrice, colourOf, origin }) {
  const out = [t('whatsapp.greeting', { brand: group.brand.name }), '']
  group.orderable.forEach((l, i) => {
    out.push(`${i + 1}. ${l.product.name}`)
    out.push(t('whatsapp.colour', { colour: colourOf(l) }))
    out.push(t('whatsapp.size', { size: l.size }))
    out.push(t('whatsapp.qty', { qty: l.qty }))
    if (Number.isFinite(l.product.price)) {
      out.push(l.qty > 1
        ? t('whatsapp.priceEach', { price: formatPrice(l.product.price), qty: l.qty, subtotal: formatPrice(l.product.price * l.qty) })
        : t('whatsapp.price', { price: formatPrice(l.product.price) }))
    }
    if (origin) out.push(t('whatsapp.link', { url: `${origin}/product/${encodeURIComponent(l.product.id)}` }))
    out.push('')
  })
  out.push(t('whatsapp.count', { n: group.count }))
  if (group.hasPrices) out.push(t('whatsapp.total', { total: formatPrice(group.total) }))
  out.push('')
  out.push(t('whatsapp.closing'))
  return out.join('\n')
}
