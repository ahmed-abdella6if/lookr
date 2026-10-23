import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store/StoreContext.jsx'
import * as api from '../services/supabaseApi.js'
import { candidateCategories, rankRecommendations, sourceColour } from '../lib/matching/engine.js'
import { resolveColor } from '../lib/matching/color.js'
import { candidatePriorities, latestOnly, loadCandidatePool, withFreshStock } from '../lib/matching/candidates.js'

/**
 * Outfit partners from the same brand as the product being viewed, in its selected colour.
 * Supabase mode ranks a database-selected candidate set (compatible categories, a quota
 * per category, filled by the engine's own colour/style scores) with the live configuration; demo mode
 * ranks local data. Either way the same engine and config produce score and explanation.
 *
 * Ranking always uses the *current* colour, so switching colours is instant. The
 * candidate refetch it may trigger is guarded so a slower, older response can never
 * replace a newer one.
 *
 * `only` narrows the partner categories further (the outfit builder asks for one slot's categories).
 */
export function useRecommendations(product, { variantId = null, colorKey = null, limit = 6, only = null } = {}) {
  const { mode, products, productById, brands, recommendationConfig: config } = useStore()
  const live = mode === 'supabase'
  const enabled = config.settings.enabled

  const categoryIds = useMemo(
    () => [...new Set([...Object.keys(config.categoryRoles), ...products.map((p) => p.category)])],
    [config, products],
  )
  const category = product?.category
  const onlyKey = only ? only.join(',') : ''
  const wanted = useMemo(
    () => (category ? candidateCategories(category, categoryIds, config).filter((c) => !onlyKey || onlyKey.split(',').includes(c)) : []),
    [category, categoryIds, config, onlyKey],
  )
  const wantedKey = wanted.join(',')

  // the engine's colour/style scores for the selected colour: the database fills each
  // category's quota with the candidates they rate highest
  const srcColour = useMemo(() => (product ? resolveColor(sourceColour(product, { variantId, colorKey }).color, config) : null), [product, variantId, colorKey, config])
  const priorities = useMemo(() => candidatePriorities(product, srcColour, config), [product, srcColour, config])
  const prioritiesKey = JSON.stringify(priorities)

  const [remote, setRemote] = useState({ productId: null, products: null, source: null })
  const gate = useRef(latestOnly())
  const productId = product?.id
  useEffect(() => {
    if (!live || !productId || !enabled) return
    const brandUuid = product.brandUuid
    gate.current(loadCandidatePool({ fetchCandidates: (cats, prio) => api.fetchRecommendationCandidates(brandUuid, cats, prio), categories: wanted, priorities, fallback: null }))
      .then((r) => {
        if (r.stale) return // a newer product/colour request has been made since
        const pool = r.value
        if (pool.source === 'fallback') console.warn('[recommendations] candidate query failed, using the loaded catalogue:', pool.error)
        setRemote({ productId, products: pool.products, source: pool.source })
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, productId, wantedKey, prioritiesKey, enabled])

  // keep the previous pool for the same product while a colour refetch is in flight
  const pool = remote.productId === productId && remote.products ? withFreshStock(remote.products, productById) : products

  return useMemo(() => {
    if (!product || !enabled) return { results: [], source: null, stageUsed: 0, enabled }
    // same brand only: enforced by the candidate query and again here (also covers the fallback pool and demo mode)
    const r = rankRecommendations({ source: product, variantId, colorKey, products: pool, brands, config, limit, categories: wanted, sameBrandOnly: true })
    return { ...r, enabled }
  }, [product, variantId, colorKey, pool, brands, config, limit, wanted, enabled])
}
