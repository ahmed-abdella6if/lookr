// LOOKR outfit-matching engine — the single implementation used by the product page,
// the admin diagnostics view and the tests. Pure functions: no React, no fetching.
//
// Score (0–100) for a candidate C against the viewed product S:
//
//   factor values f ∈ [0,1]: category, colour, style, silhouette
//   a factor is "applicable" only when both items have the data it needs
//   (unknown colour / style / fit → left out, never guessed)
//
//   compatibility = Σ wᵢ·fᵢ / Σ wᵢ            over applicable factors (weights renormalised)
//   coverage      = Σ wᵢ(applicable) / Σ wᵢ(relevant)   silhouette is only relevant when
//                   both pieces are garments whose fit matters (not shoes or accessories)
//   confidence    = 0.5 + 0.5 · coverage      a pairing known only by its category scores
//                   ~65, never above pairings whose colour and style were actually checked
//   score         = round(100 · compatibility · confidence)   ← shown to shoppers
//
// Stages decide which candidates may appear:
//   1 strong      category tier strong and score ≥ minStrongScore — the best minResults are guaranteed
//   2 acceptable  tier ≥ acceptable, score ≥ minAcceptableScore — competes with the remaining strong ones for the rest of the list
//   3 alternative only when stages 1–2 give < minFallbackResults: tier ≥ weak, score ≥ minFallbackScore
// A pairing whose colour scores below minColorScore (a clash), or that puts an athletic
// piece with a formal one (dress-code clash, see DRESS_CODE), can only be a stage-3
// alternative. Hard rules (other brand when sameBrandOnly, self, same product family, inactive,
// unapproved brand, out of stock, incompatible category) are never relaxed.
//
// The cross-brand bonus and same-brand penalty only decide *which* near-equal candidates
// make the list; the list is then shown in score order, so a marketplace bonus can never
// put a weaker match above a better one. Ties break on popularity, then id.

import { colorCompatibility, resolveColor } from './color.js'

const clamp01 = (v) => Math.max(0, Math.min(1, v))
// Unicode-aware: Arabic (or any script) names must keep their letters. Stripping to a–z
// once made every Arabic-named product of a brand look like the same item.
const words = (s) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').split(/[\s_-]+/).filter(Boolean)

/** First table entry with a keyword equal to a word of the texts (or its plural). */
function matchKeyword(texts, table) {
  const found = new Set(texts.flatMap((t) => {
    const ws = words(t)
    // also try joined pairs so "t-shirts" / "co-ord" match "tshirt" / "co-ord"
    return [...ws, ...ws.slice(1).map((w, i) => ws[i] + w), ...ws.slice(1).map((w, i) => `${ws[i]}-${w}`)]
  }))
  const has = (k) => found.has(k) || found.has(`${k}s`) || found.has(`${k}es`)
  for (const [value, keywords] of table) if (keywords.some(has)) return value
  return null
}

/** Outfit role for a category id. Unconfigured categories are inferred from their name. */
export function roleOf(categoryId, config) {
  const configured = config.categoryRoles[categoryId]
  if (configured) return { role: configured.role, accessoryGroup: configured.accessoryGroup, inferred: false }
  const role = matchKeyword([categoryId], config.roleKeywords) ?? 'other'
  return { role, accessoryGroup: null, inferred: true }
}

/**
 * Role for a specific product. When its category is unconfigured and its name says nothing
 * ("loungewear", "swimwear"), the product's own name and tags decide ("Swim Shorts" → bottom).
 */
export function productRole(product, config) {
  const r = roleOf(product.category, config)
  if (!r.inferred || r.role !== 'other') return r
  const fromName = matchKeyword([product.name, ...(product.tags ?? [])], config.roleKeywords)
  return fromName ? { role: fromName, accessoryGroup: null, inferred: true, fromName: true } : r
}

/** Kind of accessory (bag, headwear, …) from the category config, tags, category id or name. */
function accessoryGroupOf(product, roleInfo, config) {
  if (roleInfo.accessoryGroup) return roleInfo.accessoryGroup
  return matchKeyword([...(product.tags ?? []), product.category, product.name], config.accessoryGroups)
}

export function tierOf(value, config) {
  const { strong, acceptable, weak } = config.tiers
  return value >= strong ? 'strong' : value >= acceptable ? 'acceptable' : value >= weak ? 'weak' : 'incompatible'
}

/**
 * How well candidate's category completes source's category (0–1).
 * Admin category pairs (category_complements) win; otherwise the role matrix decides.
 */
export function categoryAffinity(source, candidate, config) {
  const sr = productRole(source, config)
  const cr = productRole(candidate, config)
  let value
  let basis
  const override = config.overrides[source.category]?.[candidate.category]
  if (override != null) {
    value = override
    basis = 'curated'
  } else {
    value = config.roleMatrix[sr.role]?.[cr.role] ?? 0
    basis = 'role'
  }
  // two accessories only work together when they are different kinds (bag + cap, not cap + cap)
  if (sr.role === 'accessory' && cr.role === 'accessory') {
    const ga = accessoryGroupOf(source, sr, config)
    const gb = accessoryGroupOf(candidate, cr, config)
    if (ga && gb && ga === gb) { value = 0; basis = 'same-accessory' }
    else if (!ga || !gb) value = Math.min(value, config.tiers.weak)
  }
  if (source.category === candidate.category && basis === 'role' && sr.role !== 'accessory') value = Math.min(value, 0.1)
  return { value: clamp01(value), tier: tierOf(value, config), basis, sourceRole: sr.role, candidateRole: cr.role, inferred: sr.inferred || cr.inferred }
}

/** Category ids worth fetching for a source category (anything not incompatible). */
export function candidateCategories(sourceCategory, categoryIds, config) {
  const src = { category: sourceCategory, tags: [], name: '' }
  return categoryIds.filter((id) => {
    const r = categoryAffinity(src, { category: id, tags: [], name: '' }, config)
    // accessories of an unknown kind may still pair with other kinds, keep them
    return r.tier !== 'incompatible' || (r.sourceRole === 'accessory' && r.candidateRole === 'accessory')
  })
}

function styleGroupOf(style, config) {
  if (!style) return null
  const s = String(style).toLowerCase()
  for (const [group, members] of Object.entries(config.styleGroups)) if (members.includes(s)) return group
  for (const [group, members] of Object.entries(config.styleGroups)) if (members.some((m) => s.includes(m))) return group
  return null
}

export function styleCompatibility(a, b, config) {
  if (!a || !b) return null
  if (a === b) return { value: 1, relation: 'same' }
  const curated = config.styleAffinity[`${a}|${b}`]
  if (curated != null) return { value: curated, relation: 'curated' }
  const ga = styleGroupOf(a, config)
  const gb = styleGroupOf(b, config)
  if (!ga || !gb) return null // unknown style → factor not applicable (no flat guess)
  return { value: config.styleGroupMatrix[ga]?.[gb] ?? 0.5, relation: ga === gb ? 'same-family' : 'related' }
}

function volumeOf(fit, config) {
  if (!fit) return null
  const f = String(fit).toLowerCase()
  if (config.fitVolume[f]) return config.fitVolume[f]
  for (const [k, v] of Object.entries(config.fitVolume)) if (f.includes(k)) return v
  return null
}

export function silhouetteCompatibility(source, candidate, sourceRole, candidateRole, config) {
  if (!config.fitRoles.includes(sourceRole) || !config.fitRoles.includes(candidateRole)) return null
  const a = volumeOf(source.fit, config)
  const b = volumeOf(candidate.fit, config)
  if (!a || !b) return null
  const combo = `${a}${b}`
  return { value: config.fitMatrix[combo] ?? 0.7, relation: combo }
}

/** 'athletic' | 'formal' | null — from the style, or a word in the name, category or tags. */
export function dressCodeOf(product, config) {
  const style = String(product.style ?? '').toLowerCase()
  const text = ` ${words([product.name, product.category, ...(product.tags ?? [])].join(' ')).join(' ')} `
  const has = (w) => text.includes(` ${w} `) || text.includes(` ${w}s `) || text.includes(` ${w}es `)
  for (const code of ['athletic', 'formal']) {
    const rule = config.dressCode[code]
    if (rule.styles.includes(style) || rule.words.some(has)) return code
  }
  return null
}

/**
 * Audience rule (backward compatible): an item explicitly for men and one explicitly for
 * women are never paired. "unisex", a missing value or anything else pairs with everything,
 * so today's all-unisex catalogue is unaffected.
 */
export function audienceCompatible(a, b) {
  const norm = (v) => String(v ?? '').trim().toLowerCase()
  const x = norm(a?.audience)
  const y = norm(b?.audience)
  const gendered = (v) => v === 'men' || v === 'women'
  return !(gendered(x) && gendered(y) && x !== y)
}

/** True for the one combination the policy treats as a clash: athletic with formal. */
export function dressCodeClash(source, candidate, config) {
  const a = dressCodeOf(source, config)
  const b = dressCodeOf(candidate, config)
  return !!a && !!b && a !== b
}

// ── colours of a product ──────────────────────────────────────────────────

/** Colour options a shopper could actually buy: in-stock variants, else listed colours. */
export function colourOptions(product) {
  if (product.variants?.length) {
    return product.variants
      .filter((v) => v.stock > 0)
      .map((v) => ({ variant: v, color: { key: v.colorKey, name: v.name, hex: v.hex } }))
  }
  if (!(product.stock > 0)) return []
  // in stock but no colour recorded: one option of unknown colour (the colour factor is skipped)
  if (!product.colors?.length) return [{ variant: null, color: {} }]
  return product.colors.map((key) => ({ variant: null, color: { key } }))
}

/** Colour of the viewed product: the selected variant, then a colour key, then the first in-stock variant. */
export function sourceColour(product, { variantId, colorKey } = {}) {
  const variants = product.variants ?? []
  const v = (variantId && variants.find((x) => x.id === variantId))
    || (colorKey && variants.find((x) => x.colorKey === colorKey))
    || variants.find((x) => x.stock > 0)
    || variants[0]
  if (v) return { variant: v, color: { key: v.colorKey, name: v.name, hex: v.hex } }
  const key = colorKey ?? product.colors?.[0] ?? null
  return { variant: null, color: key ? { key } : {} }
}

/** Product family: same brand + same name once colour words are removed (Cream / Pale Blue Linen Shirt). */
// colour words per config, built once (groupKeyOf runs for every candidate)
const colourWordCache = new WeakMap()
function colourWordsOf(config) {
  let set = colourWordCache.get(config)
  if (!set) {
    set = new Set([
      ...Object.keys(config.colors).flatMap((k) => k.split('-')),
      ...Object.keys(config.synonyms).flatMap((k) => k.split(' ')),
      'light', 'dark', 'pale', 'deep', 'off', 'washed', 'bright',
    ])
    colourWordCache.set(config, set)
  }
  return set
}

export function groupKeyOf(product, config) {
  if (product.groupKey) return `g:${product.groupKey}`
  const colourWords = colourWordsOf(config)
  const base = words(product.name).filter((w) => !colourWords.has(w)).join(' ')
  // a name with nothing left (only colour words, or no letters at all) is its own product
  return `${product.brandId}::${base || words(product.name).join(' ') || `id:${product.id}`}`
}

// ── scoring ───────────────────────────────────────────────────────────────

/** Score one candidate colour option against the source. Pure; also used by tests. */
export function scorePair(source, srcColour, candidate, candColour, config, cat = categoryAffinity(source, candidate, config)) {
  let color = colorCompatibility(srcColour, candColour, config)
  // shoes and accessories in a neutral that matches the outfit (black boots with black
  // jeans, a black clutch with a black dress) are a classic choice, not a weak one
  const accent = config.accentRoles.includes(cat.sourceRole) || config.accentRoles.includes(cat.candidateRole)
  if (accent && color && srcColour.neutral && candColour.neutral && !srcColour.pattern && !candColour.pattern && color.value < 0.75) {
    color = { value: 0.75, relation: srcColour.key && srcColour.key === candColour.key ? 'tonal' : 'neutral-pair' }
  }
  const style = styleCompatibility(source.style, candidate.style, config)
  const silhouette = silhouetteCompatibility(source, candidate, cat.sourceRole, cat.candidateRole, config)
  const factors = {
    category: { value: cat.value, applicable: true, weight: config.weights.category, tier: cat.tier, basis: cat.basis },
    color: { value: color?.value ?? null, applicable: !!color, weight: config.weights.color, relation: color?.relation ?? null },
    style: { value: style?.value ?? null, applicable: !!style, weight: config.weights.style, relation: style?.relation ?? null },
    silhouette: { value: silhouette?.value ?? null, applicable: !!silhouette, weight: config.weights.silhouette, relation: silhouette?.relation ?? null },
  }
  // fit only matters between garments; for shoes and accessories it is not "missing data"
  factors.silhouette.relevant = config.fitRoles.includes(cat.sourceRole) && config.fitRoles.includes(cat.candidateRole)
  let wSum = 0
  let vSum = 0
  let relevant = 0
  for (const [k, f] of Object.entries(factors)) {
    if (f.weight <= 0) continue
    if (k !== 'silhouette' || f.relevant) relevant += f.weight
    if (!f.applicable) continue
    wSum += f.weight
    vSum += f.weight * f.value
  }
  const compatibility = wSum > 0 ? vSum / wSum : 0
  const coverage = relevant > 0 ? wSum / relevant : 0
  const confidence = 0.5 + 0.5 * coverage
  for (const f of Object.values(factors)) f.contribution = f.applicable && wSum > 0 ? (100 * confidence * f.weight * f.value) / wSum : 0
  return { factors, compatibility, coverage, confidence, base: 100 * compatibility * confidence }
}

// One rounding path for every number shown (base to 0.1, score to whole points), so the
// admin "base" column and the shopper's percentage can never disagree.
const round1 = (v) => Math.round(v * 10) / 10
const shownScore = (base) => Math.round(round1(base))
const tieBreak = (a, b) => (b.product.popularity ?? 0) - (a.product.popularity ?? 0) || String(a.product.id).localeCompare(String(b.product.id))
/** Selection order: score + cross-brand bonus. */
const byRank = (a, b) => b.rank - a.rank || b.base - a.base || tieBreak(a, b)
/** Display order: score only (rounded, as shown), cross-brand first on equal scores. */
const byScore = (a, b) => shownScore(b.base) - shownScore(a.base) || Number(b.crossBrand) - Number(a.crossBrand) || b.base - a.base || tieBreak(a, b)

/**
 * Rank outfit partners for `source`.
 * @param {object} args
 * @param {object} args.source            product being viewed
 * @param {string} [args.variantId]       selected colour variant of the source
 * @param {string} [args.colorKey]        selected colour key (products without variants)
 * @param {object[]} args.products        candidate pool (may include the source itself)
 * @param {object[]} [args.brands]        brands; candidates need an approved brand
 * @param {object} args.config            from buildConfig()
 * @param {number} [args.limit]
 * @param {string[]} [args.categories]    optional category filter
 * @param {boolean} [args.diagnostics]    include every considered candidate and exclusion
 * @param {boolean} [args.sameBrandOnly]  only the source product's own brand may be recommended
 *                                        ("Complete your fit" on the product page and in diagnostics)
 */
export function rankRecommendations({ source, variantId, colorKey, products, brands, config, limit, categories, diagnostics = false, sameBrandOnly = false }) {
  const s = config.settings
  const max = Math.max(1, Math.min(24, Number.isFinite(limit) ? limit : s.limit))
  const excluded = []
  const exclude = (product, reason, extra) => { if (diagnostics) excluded.push({ product, reason, ...extra }) }

  if (!source) return { results: [], excluded, stageUsed: 0, source: null, warnings: config.warnings }
  const src = sourceColour(source, { variantId, colorKey })
  const srcColour = resolveColor(src.color, config)
  const approved = brands ? new Set(brands.filter((b) => b.status === 'approved').map((b) => b.id)) : null
  const sourceGroup = groupKeyOf(source, config)

  // 1 · hard filters + scoring of the best in-stock colour option
  const scored = []
  const seen = new Set()
  for (const c of products) {
    if (seen.has(c.id)) continue // the same product twice in the pool (e.g. merged sources)
    seen.add(c.id)
    if (c.id === source.id) { exclude(c, 'self'); continue }
    if (sameBrandOnly && c.brandId !== source.brandId) { exclude(c, 'other-brand'); continue }
    if (!audienceCompatible(source, c)) { exclude(c, 'audience-mismatch'); continue }
    if (c.status !== 'active') { exclude(c, 'inactive'); continue }
    if (approved && !approved.has(c.brandId)) { exclude(c, 'brand-not-approved'); continue }
    if (categories && !categories.includes(c.category)) { exclude(c, 'category-filter'); continue }
    const options = colourOptions(c)
    if (!options.length) { exclude(c, 'out-of-stock'); continue }
    const group = groupKeyOf(c, config)
    if (group === sourceGroup) { exclude(c, 'same-product-family'); continue }
    const cat = categoryAffinity(source, c, config)
    if (cat.tier === 'incompatible') { exclude(c, 'category-incompatible', { category: cat }); continue }

    let best = null
    for (const opt of options) {
      const candColour = resolveColor(opt.color, config)
      const r = scorePair(source, srcColour, c, candColour, config, cat)
      if (!best || r.base > best.base) best = { ...r, option: opt, candColour }
    }
    const crossBrand = c.brandId !== source.brandId
    const bonus = crossBrand ? s.crossBrandBonus : 0
    scored.push({
      product: c,
      variant: best.option.variant,
      colorKey: best.candColour.key ?? best.option.color.key ?? null,
      colour: best.candColour,
      group,
      tier: cat.tier,
      factors: best.factors,
      coverage: best.coverage,
      colorClash: best.factors.color.applicable && best.factors.color.value < s.minColorScore,
      dressCodeClash: dressCodeClash(source, c, config),
      base: best.base,
      bonus,
      crossBrand,
      rank: best.base + bonus,
    })
  }

  // 2 · one entry per product family (keep the best-scoring colour/product)
  const families = new Map()
  for (const r of [...scored].sort(byRank)) {
    if (families.has(r.group)) { exclude(r.product, 'duplicate-family', { keptId: families.get(r.group).product.id, score: Math.round(r.base) }); continue }
    families.set(r.group, r)
  }
  const pool = [...families.values()]

  // 3 · stages
  const stageOf = (r) => {
    if (!r.clash && r.tier === 'strong' && r.base >= s.minStrongScore) return 1
    if (!r.clash && (r.tier === 'strong' || r.tier === 'acceptable') && r.base >= s.minAcceptableScore) return 2
    if (r.tier !== 'incompatible' && r.base >= s.minFallbackScore) return 3
    return 0
  }
  for (const r of pool) {
    r.clash = r.colorClash || r.dressCodeClash
    r.stage = stageOf(r)
  }
  const strong = pool.filter((r) => r.stage === 1)
  const acceptable = pool.filter((r) => r.stage === 2)
  const alternatives = pool.filter((r) => r.stage === 3)
  // alternatives only when there would otherwise be (almost) nothing to show
  const useAlternatives = strong.length + acceptable.length < s.minFallbackResults
  for (const r of pool) if (!r.stage) exclude(r.product, 'below-threshold', { score: Math.round(r.base), tier: r.tier })
  if (!useAlternatives) for (const r of alternatives) exclude(r.product, 'stage-not-needed', { score: Math.round(r.base), stage: 3 })

  // 4 · pick with a greedy brand-diversity penalty (bonus/penalty only choose among near-equals)
  const picked = []
  const perBrand = new Map()
  const pick = (candidates, n) => {
    while (candidates.length && n-- > 0 && picked.length < max) {
      for (const r of candidates) r.penalty = (perBrand.get(r.product.brandId) ?? 0) * s.diversityPenalty
      candidates.sort((x, y) => (y.rank - y.penalty) - (x.rank - x.penalty) || byRank(x, y))
      const next = candidates.shift()
      perBrand.set(next.product.brandId, (perBrand.get(next.product.brandId) ?? 0) + 1)
      picked.push(next)
    }
  }
  // the best primary partners are guaranteed (a T-shirt always gets its bottoms) …
  pick(strong, Math.min(s.minResults, max))
  // … the rest of the list goes to the best remaining strong *or* acceptable match, so a
  // 60-point strong-category item cannot keep out an 80-point acceptable one
  const rest = [...strong, ...acceptable]
  pick(rest, max)
  for (const r of rest) exclude(r.product, 'limit', { score: Math.round(r.base), penalty: r.penalty })
  if (useAlternatives) {
    pick(alternatives, max)
    for (const r of alternatives) exclude(r.product, 'limit', { score: Math.round(r.base), penalty: r.penalty })
  }
  // stages decide what gets in; shoppers see matches in score order, alternatives last
  picked.sort((a, b) => Number(a.stage === 3) - Number(b.stage === 3) || byScore(a, b))

  const results = picked.map((r) => ({
    product: r.product,
    variant: r.variant,
    colorKey: r.colorKey,
    colour: r.colour,
    score: shownScore(r.base),
    base: round1(r.base),
    bonus: r.bonus,
    penalty: r.penalty ?? 0,
    crossBrand: r.crossBrand,
    tier: r.tier,
    stage: r.stage,
    alternative: r.stage === 3,
    coverage: r.coverage,
    clash: r.clash,
    clashReason: r.colorClash ? 'color' : r.dressCodeClash ? 'dress-code' : null,
    factors: r.factors,
  }))

  return {
    results,
    excluded,
    stageUsed: results.length ? Math.max(...results.map((r) => r.stage)) : 0,
    source: { product: source, variant: src.variant, colour: srcColour },
    considered: diagnostics ? scored.length : undefined,
    summary: diagnostics ? summarise(pool, excluded, results, s) : undefined,
    warnings: config.warnings,
  }
}

/** Per-category and per-stage counts for the admin view: why a product has few matches. */
function summarise(pool, excluded, results, s) {
  const byCategory = {}
  const row = (cat) => (byCategory[cat] ??= { category: cat, eligible: 0, shown: 0, reasons: {} })
  for (const r of pool) row(r.product.category).eligible += r.stage ? 1 : 0
  for (const r of results) row(r.product.category).shown += 1
  for (const e of excluded) {
    if (e.reason === 'self') continue
    const c = row(e.product.category)
    c.reasons[e.reason] = (c.reasons[e.reason] ?? 0) + 1
  }
  const stageCounts = { 1: 0, 2: 0, 3: 0 }
  for (const r of pool) if (r.stage) stageCounts[r.stage] += 1
  return {
    byCategory: Object.values(byCategory).sort((a, b) => b.shown - a.shown || b.eligible - a.eligible || a.category.localeCompare(b.category)),
    stageCounts,
    stageUsed: results.length ? Math.max(...results.map((r) => r.stage)) : 0,
    clashes: pool.filter((r) => r.colorClash).length,
    dressCodeClashes: pool.filter((r) => r.dressCodeClash && !r.colorClash).length,
    fewResults: results.length < s.minResults,
  }
}
