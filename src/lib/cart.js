// Bag lines: resolve each stored bag entry against the live catalogue. Pure, so the store
// and the tests use exactly the same logic.

import { colorHex, colorLabel } from '../data/taxonomy.js'

export const MAX_LINE_QTY = 10

/** Units of this entry's product/colour that can be ordered right now. */
export const stockOf = (product, variant) => Math.max(0, Number(variant ? variant.stock : product.stock) || 0)

/**
 * Only lines whose product (and colour variant) still exists and is publicly sellable.
 * Each line resolves its colour name, swatch, image and stock from the variant when there
 * is one, and is flagged when it can't be ordered as is (sold out / more than in stock).
 */
export function buildCartLines(cart, productById, brandById) {
  return cart
    .map((i) => {
      const product = productById[i.productId]
      if (!product) return null
      const hasVariants = product.variants?.length > 0
      const variant = hasVariants ? product.variants.find((v) => v.id === i.variantId) : null
      if (hasVariants && !variant) return null
      const stock = stockOf(product, variant)
      return {
        ...i,
        product,
        variant,
        color: variant?.colorKey ?? i.color,
        colorName: variant?.name ?? colorLabel(i.color),
        colorHex: variant?.hex ?? colorHex(i.color),
        image: variant?.images?.[0]?.src ?? product.images[0]?.src,
        imageKind: variant?.images?.[0]?.kind ?? product.images[0]?.kind,
        stock,
        maxQty: Math.max(1, Math.min(MAX_LINE_QTY, stock)),
        soldOut: stock <= 0,
        overStock: stock > 0 && i.qty > stock,
      }
    })
    .filter((i) => i && i.product.status === 'active' && brandById[i.product.brandId]?.status === 'approved')
}

/** Quantity after adding `qty` more of an entry, never above stock or the per-line cap. */
export function addedQty(current, qty, stock) {
  const cap = Math.min(MAX_LINE_QTY, Math.max(0, stock ?? MAX_LINE_QTY))
  return Math.max(0, Math.min(cap, current + qty))
}
