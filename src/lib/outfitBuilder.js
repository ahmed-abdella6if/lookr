// Outfit builder on the product page: a TOP slot and a BOTTOM slot, each with its own list
// of same-brand pieces and its own selection (product, colour, size). Pure functions so the
// page, the cart and the tests all share the same rules.
import { groupKeyOf, productRole, rankRecommendations } from './matching/engine.js'
import { stockOf } from './cart.js'
import { colorHex, colorLabel } from '../data/taxonomy.js'

export const SLOTS = ['top', 'bottom']
export const otherSlot = (slot) => (slot === 'top' ? 'bottom' : 'top')

/** Engine roles that fill each slot: jackets (outerwear) are worn on top, like T-shirts. */
export const SLOT_ROLES = { top: ['top', 'outerwear'], bottom: ['bottom'] }
export const slotOfRole = (role) => SLOTS.find((s) => SLOT_ROLES[s].includes(role)) ?? null

/** The builder slot a product belongs to, or null (shoes, accessories keep the classic page). */
export function slotOf(product, config) {
  if (!product) return null
  return slotOfRole(productRole(product, config).role)
}

export const firstAvailableVariant = (p) => p?.variants?.find((v) => v.stock > 0) ?? p?.variants?.[0] ?? null

const entry = (product, variant) => ({ product, variant: variant ?? firstAvailableVariant(product) })

/**
 * The two slot lists for the opened product.
 *  · Its own slot: the opened product first, then other pieces of that slot from the same
 *    brand, ranked by the engine against the first recommended partner.
 *  · The other slot: the engine's same-brand partners for the opened product, in its order,
 *    each in the colour the engine scored best.
 * Lists are computed once per opened product; switching one slot never re-ranks the other.
 */
export function buildSlotLists({ product, recommendations, products, brands, config }) {
  const anchor = slotOf(product, config)
  if (!anchor) return null
  const partnerSlot = otherSlot(anchor)
  const partners = []
  const seen = new Set()
  for (const r of recommendations) {
    if (r.product.brandId !== product.brandId || slotOf(r.product, config) !== partnerSlot || seen.has(r.product.id)) continue
    seen.add(r.product.id)
    partners.push(entry(r.product, r.variant))
  }

  const own = [entry(product, null)]
  const first = partners[0]
  if (first) {
    const family = groupKeyOf(product, config)
    const categories = [...new Set(products.filter((p) => p.brandId === product.brandId && slotOf(p, config) === anchor).map((p) => p.category))]
    const { results } = rankRecommendations({
      source: first.product, variantId: first.variant?.id ?? null, products, brands, config, limit: 24, categories, sameBrandOnly: true,
    })
    for (const r of results) {
      if (r.product.id === product.id || r.product.brandId !== product.brandId) continue
      if (slotOf(r.product, config) !== anchor || groupKeyOf(r.product, config) === family) continue
      own.push(entry(r.product, r.variant))
    }
  }
  return { anchor, [anchor]: own, [partnerSlot]: partners }
}

/**
 * The selection for one slot after choosing `item`. A size is kept only when the new piece
 * offers it; a one-size piece selects its only size. The colour shown is the colour selected.
 * A non-variant piece with several palette colours waits for the shopper to choose one.
 */
export function pickFor(item, previous = null) {
  if (!item) return null
  const p = item.product
  const variant = item.variant ?? firstAvailableVariant(p)
  const sizes = p.sizes ?? []
  const size = previous?.size && sizes.includes(previous.size) ? previous.size : sizes.length === 1 ? sizes[0] : null
  const color = p.variants?.length ? null : (p.colors?.length === 1 ? p.colors[0] : null)
  return { id: p.id, variantId: variant?.id ?? null, size, color }
}

export const initialSelection = (lists) => ({ top: pickFor(lists?.top?.[0]), bottom: pickFor(lists?.bottom?.[0]) })

export const indexIn = (list, selection) => Math.max(0, (list ?? []).findIndex((e) => e.product.id === selection?.id))

/** Every action touches exactly one slot; the other slot's selection is returned unchanged. */
export function outfitReducer(state, action) {
  const { slot } = action
  const current = state[slot]
  switch (action.type) {
    case 'reset':
      return initialSelection(action.lists)
    case 'fill': // a list that was empty has loaded: fill only the empty slots
      return { top: state.top ?? pickFor(action.lists?.top?.[0]), bottom: state.bottom ?? pickFor(action.lists?.bottom?.[0]) }
    case 'step': {
      const list = action.list ?? []
      if (list.length < 2) return state
      const next = list[(indexIn(list, current) + action.dir + list.length) % list.length]
      return { ...state, [slot]: pickFor(next, current) }
    }
    case 'select': {
      const item = action.list?.[action.index]
      return item ? { ...state, [slot]: pickFor(item, current) } : state
    }
    case 'variant':
      return current ? { ...state, [slot]: { ...current, variantId: action.id } } : state
    case 'size':
      return current ? { ...state, [slot]: { ...current, size: action.size } } : state
    case 'color':
      return current ? { ...state, [slot]: { ...current, color: action.color } } : state
    default:
      return state
  }
}

/** A slot's selection resolved against the live catalogue (fresh price, stock and images). */
export function resolvePiece(selection, productById) {
  const product = selection && productById[selection.id]
  if (!product) return null
  const hasVariants = product.variants?.length > 0
  const variant = hasVariants ? product.variants.find((v) => v.id === selection.variantId) ?? null : null
  const colorKey = variant?.colorKey ?? selection.color ?? null
  const totalStock = hasVariants ? product.variants.reduce((s, v) => s + Math.max(0, v.stock), 0) : stockOf(product)
  const images = variant?.images?.length ? [...variant.images, ...(product.sharedImages ?? [])] : product.images
  return {
    product,
    variant,
    hasVariants,
    size: selection.size,
    colorKey,
    colorName: variant?.name ?? (colorKey ? colorLabel(colorKey) : null),
    hex: variant?.hex ?? (colorKey ? colorHex(colorKey) : null),
    stock: hasVariants ? (variant ? Math.max(0, variant.stock) : 0) : stockOf(product),
    totalStock,
    images: images ?? [],
  }
}

/** The image that shows the piece best on the outfit card: a cut-out when there is one. */
export const pieceImage = (piece) => piece?.images.find((i) => i.kind === 'cutout') ?? piece?.images[0] ?? null

/** What still stops a piece from going into the bag, in the order the shopper should fix it. */
export function pieceIssues(piece) {
  if (!piece) return ['missing']
  if (piece.totalStock <= 0) return ['soldOut']
  const issues = []
  if (piece.hasVariants) {
    if (!piece.variant) issues.push('colour')
    else if (piece.variant.stock <= 0) issues.push('colourSoldOut')
  } else if ((piece.product.colors?.length ?? 0) > 1 && !piece.colorKey) issues.push('colour')
  if (piece.product.sizes?.length && !piece.size) issues.push('size')
  return issues
}

/** Total of the pieces currently selected, from their live prices. */
export const outfitTotal = (pieces) => pieces.reduce((sum, p) => sum + (p ? Number(p.product.price) || 0 : 0), 0)

/** Bag lines for the selected pieces: each with its own size, colour and variant. */
export const outfitCartItems = (pieces) =>
  pieces.filter(Boolean).map((p) => ({
    productId: p.product.id,
    size: p.size,
    color: p.colorKey ?? p.product.colors?.[0] ?? null,
    variantId: p.variant?.id ?? null,
    qty: 1,
  }))
