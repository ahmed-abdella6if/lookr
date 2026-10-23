import { useEffect, useMemo, useReducer } from 'react'
import { useStore } from '../store/StoreContext.jsx'
import { useRecommendations } from './useRecommendations.js'
import { roleOf } from '../lib/matching/engine.js'
import { buildSlotLists, initialSelection, otherSlot, outfitReducer, resolvePiece, slotOf, slotOfRole } from '../lib/outfitBuilder.js'

/**
 * State for the product-page outfit builder (see lib/outfitBuilder.js). The partner slot is
 * filled by the existing same-brand recommendation engine; the opened product's own slot
 * lists its brand's other pieces for that slot. Mount it with `key={product.id}` so a new
 * product starts a new outfit.
 */
export function useOutfitBuilder(product) {
  const { products, publicProducts, productById, brands, recommendationConfig: config } = useStore()
  const anchor = slotOf(product, config)
  const partnerSlot = anchor ? otherSlot(anchor) : null

  // the partner slot's categories (e.g. trousers + jeans for a T-shirt)
  const only = useMemo(() => {
    if (!partnerSlot) return null
    const ids = [...new Set([...Object.keys(config.categoryRoles), ...products.map((p) => p.category)])]
    const matching = ids.filter((c) => slotOfRole(roleOf(c, config).role) === partnerSlot)
    return matching.length ? matching : ['__none__']
  }, [partnerSlot, config, products])

  const { results } = useRecommendations(anchor ? product : null, { limit: 24, only })

  const lists = useMemo(
    () => (anchor ? buildSlotLists({ product, recommendations: results, products: publicProducts, brands, config }) : null),
    [anchor, product, results, publicProducts, brands, config],
  )

  const [selection, dispatch] = useReducer(outfitReducer, lists, initialSelection)

  // a slot that was empty (e.g. partners still loading) is filled once its list has pieces
  const needsFill = lists && ((!selection.top && lists.top.length) || (!selection.bottom && lists.bottom.length))
  useEffect(() => { if (needsFill) dispatch({ type: 'fill', lists }) }, [needsFill, lists])

  const pieces = useMemo(
    () => ({ top: resolvePiece(selection.top, productById), bottom: resolvePiece(selection.bottom, productById) }),
    [selection, productById],
  )

  return { anchor, lists, selection, pieces, dispatch }
}
