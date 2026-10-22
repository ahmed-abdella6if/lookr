// Candidate-pool helpers shared by the product page and the admin diagnostics view.
// Pure (no React, no Supabase import) so the fallback and race handling can be tested.

import { colorCompatibility, resolveColor } from './color.js'
import { styleCompatibility } from './engine.js'

/** Palette colours that pair well with the source colour — the database lists these first. */
export function preferredColorKeys(sourceColour, config, min = 0.7) {
  if (!sourceColour || sourceColour.source === 'unknown') return []
  return Object.keys(config.colors)
    .filter((k) => (colorCompatibility(sourceColour, resolveColor(k, config), config)?.value ?? 0) >= min)
    .sort()
}

/**
 * The engine's colour and style scores for the selected product, already multiplied by the
 * configured weights, for recommendation_candidates() to rank each category's quota with.
 * Unknown colours/styles are left out (they rank on popularity, like before).
 * @returns {{ colors: Record<string, number>, styles: Record<string, number> }}
 */
export function candidatePriorities(source, sourceColour, config) {
  const round = (v) => Math.round(v * 1000) / 1000
  const colors = {}
  if (sourceColour && sourceColour.source !== 'unknown') {
    for (const k of Object.keys(config.colors).sort()) {
      const c = colorCompatibility(sourceColour, resolveColor(k, config), config)
      if (c) colors[k] = round(c.value * config.weights.color)
    }
  }
  const styles = {}
  const known = new Set([source?.style, ...Object.keys(config.styleAffinity).flatMap((k) => k.split('|'))].filter(Boolean))
  for (const st of [...known].sort()) {
    const c = styleCompatibility(source?.style, st, config)
    if (c) styles[st] = round(c.value * config.weights.style)
  }
  return { colors, styles }
}

/**
 * Fetch the candidate pool, falling back to the already-loaded catalogue when the
 * database call fails. Never throws: the product page must render either way.
 * @returns {Promise<{products: object[], source: 'database'|'fallback', error: string|null}>}
 */
export async function loadCandidatePool({ fetchCandidates, categories, priorities, fallback }) {
  if (!categories.length) return { products: [], source: 'database', error: null }
  try {
    const products = await fetchCandidates(categories, priorities)
    if (!Array.isArray(products)) throw new Error('Unexpected candidate response')
    return { products, source: 'database', error: null }
  } catch (e) {
    return { products: fallback, source: 'fallback', error: e?.message ?? String(e) }
  }
}

/**
 * Latest-request-wins guard: wrap each async call; a result whose request has since been
 * superseded resolves to `{ stale: true }` and must be ignored by the caller.
 */
export function latestOnly() {
  let seq = 0
  return (promise) => {
    const id = ++seq
    return Promise.resolve(promise).then(
      (value) => (id === seq ? { stale: false, value } : { stale: true }),
      (error) => (id === seq ? { stale: false, error } : { stale: true }),
    )
  }
}

/**
 * Database rows are fetched once per product/colour, while the store re-syncs after every
 * order or stock edit. Prefer the store's copy so a colour that just sold out is never shown.
 */
export function withFreshStock(candidates, productById) {
  return candidates.map((p) => productById[p.id] ?? p)
}
