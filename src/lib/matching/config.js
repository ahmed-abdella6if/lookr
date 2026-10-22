// Builds the engine configuration from database rows (recommendation_config()) on top
// of the shipped defaults, and validates it. Invalid values are corrected and reported
// as warnings — a bad admin edit degrades gracefully instead of breaking product pages.

import { COLORS } from '../../data/taxonomy.js'
import {
  ACCENT_ROLES, ACCESSORY_GROUPS, CATEGORY_OVERRIDES, CATEGORY_ROLES, COLOR_PAIRS, COLOR_PAIR_MAX, COLOR_SYNONYMS, DRESS_CODE, NEUTRAL_COLORS,
  DEFAULT_SETTINGS, DEFAULT_WEIGHTS, EXTRA_COLORS, FIT_MATRIX, FIT_ROLES, FIT_VOLUME, OVERRIDE_MAX,
  PATTERN_WORDS, ROLES, ROLE_KEYWORDS, ROLE_MATRIX, STYLE_AFFINITY, STYLE_GROUPS, STYLE_GROUP_MATRIX,
  STYLE_MAX, TIERS,
} from './defaults.js'

const HEX = /^#[0-9a-f]{6}$/i
const num = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v))

function symmetricPairs(entries, max, warnings, label) {
  const out = {}
  for (const [a, b, score] of entries) {
    const s = num(score)
    if (!a || !b || !Number.isFinite(s) || s < 0 || s > max) {
      warnings.push({ code: 'invalid-pair', params: { table: label, a, b, score } })
      continue
    }
    out[`${a}|${b}`] = s / max
    out[`${b}|${a}`] = s / max
  }
  return out
}

/**
 * @param {object|null} db  JSON from recommendation_config(), or null for defaults (demo mode)
 * @returns engine config, with `warnings: {code, params}[]`
 */
export function buildConfig(db = null) {
  const warnings = []
  const s = db?.settings ?? {}

  // ── weights ────────────────────────────────────────────────────────────
  const rawWeights = {
    category: num(s.weight_category ?? DEFAULT_WEIGHTS.category * 100),
    color: num(s.weight_color ?? DEFAULT_WEIGHTS.color * 100),
    style: num(s.weight_style ?? DEFAULT_WEIGHTS.style * 100),
    silhouette: num(s.weight_silhouette ?? DEFAULT_WEIGHTS.silhouette * 100),
  }
  for (const [k, v] of Object.entries(rawWeights)) {
    if (!Number.isFinite(v) || v < 0) {
      warnings.push({ code: 'invalid-weight', params: { factor: k, value: v } })
      rawWeights[k] = DEFAULT_WEIGHTS[k] * 100
    }
  }
  if (rawWeights.category <= 0) {
    warnings.push({ code: 'category-weight-zero', params: {} })
  }
  let total = Object.values(rawWeights).reduce((a, b) => a + b, 0)
  if (total <= 0) {
    warnings.push({ code: 'weights-zero', params: {} })
    Object.assign(rawWeights, Object.fromEntries(Object.entries(DEFAULT_WEIGHTS).map(([k, v]) => [k, v * 100])))
    total = 100
  }
  const weights = Object.fromEntries(Object.entries(rawWeights).map(([k, v]) => [k, v / total]))

  // ── settings / thresholds ──────────────────────────────────────────────
  const pick = (dbKey, key, min, max) => {
    const v = num(s[dbKey])
    if (s[dbKey] === undefined || s[dbKey] === null) return DEFAULT_SETTINGS[key]
    if (!Number.isFinite(v) || v < min || v > max) {
      warnings.push({ code: 'invalid-setting', params: { setting: dbKey, value: s[dbKey] } })
      return DEFAULT_SETTINGS[key]
    }
    return v
  }
  const settings = {
    ...DEFAULT_SETTINGS,
    enabled: s.recommendations_enabled !== false,
    crossBrandBonus: pick('cross_brand_bonus', 'crossBrandBonus', 0, 10),
    diversityPenalty: pick('diversity_penalty', 'diversityPenalty', 0, 10),
    minStrongScore: pick('min_strong_score', 'minStrongScore', 0, 100),
    minAcceptableScore: pick('min_acceptable_score', 'minAcceptableScore', 0, 100),
    minFallbackScore: pick('min_fallback_score', 'minFallbackScore', 0, 100),
  }
  if (!(settings.minStrongScore >= settings.minAcceptableScore && settings.minAcceptableScore >= settings.minFallbackScore)) {
    warnings.push({ code: 'thresholds-order', params: { strong: settings.minStrongScore, acceptable: settings.minAcceptableScore, fallback: settings.minFallbackScore } })
    const sorted = [settings.minStrongScore, settings.minAcceptableScore, settings.minFallbackScore].sort((a, b) => b - a)
    ;[settings.minStrongScore, settings.minAcceptableScore, settings.minFallbackScore] = sorted
  }

  // ── colours ────────────────────────────────────────────────────────────
  const colors = {}
  for (const [k, c] of Object.entries(EXTRA_COLORS)) colors[k] = { ...c }
  for (const [k, c] of Object.entries(COLORS)) colors[k] = { hex: c.hex, family: c.family }
  for (const c of db?.colors ?? []) {
    if (!c?.key) continue
    if (!HEX.test(c.hex ?? '')) warnings.push({ code: 'invalid-hex', params: { color: c.key, hex: c.hex } })
    colors[c.key] = { hex: HEX.test(c.hex ?? '') ? c.hex : colors[c.key]?.hex ?? null, family: c.family ?? colors[c.key]?.family ?? null }
  }
  for (const k of NEUTRAL_COLORS) if (colors[k]) colors[k].neutral = true
  const synonyms = {}
  for (const [word, target] of Object.entries(COLOR_SYNONYMS)) {
    if (colors[target]) synonyms[word] = target
    else warnings.push({ code: 'synonym-unknown-color', params: { word, color: target } })
  }

  const colorPairEntries = db?.color_pairs
    ? db.color_pairs.map((r) => [r.color_a, r.color_b, r.score])
    : Object.entries(COLOR_PAIRS).map(([k, v]) => [...k.split('|'), v])
  for (const [a, b] of colorPairEntries) {
    for (const k of [a, b]) if (k && !colors[k]) warnings.push({ code: 'pair-unknown-color', params: { color: k } })
  }
  const colorPairs = symmetricPairs(colorPairEntries, COLOR_PAIR_MAX, warnings, 'color_pairs')

  // ── styles ─────────────────────────────────────────────────────────────
  const styleEntries = db?.style_affinity
    ? db.style_affinity.map((r) => [r.style_a, r.style_b, r.score])
    : Object.entries(STYLE_AFFINITY).flatMap(([a, row]) => Object.entries(row).map(([b, v]) => [a, b, v]))
  const styleAffinity = symmetricPairs(styleEntries, STYLE_MAX, warnings, 'style_affinity')

  // ── categories ─────────────────────────────────────────────────────────
  const categoryRoles = {}
  const categoryRows = db?.categories ?? Object.entries(CATEGORY_ROLES).map(([id, v]) => ({ id, role: v.role, accessory_group: v.accessoryGroup ?? null }))
  for (const c of categoryRows) {
    if (!c?.id) continue
    if (c.role && !ROLES.includes(c.role)) {
      warnings.push({ code: 'invalid-role', params: { category: c.id, role: c.role } })
      continue // role will be inferred from the category name
    }
    if (!c.role) {
      warnings.push({ code: 'missing-role', params: { category: c.id } })
      continue
    }
    categoryRoles[c.id] = { role: c.role, accessoryGroup: c.accessory_group || null }
  }

  const overrides = {}
  const overrideRows = db?.complements
    ? db.complements.map((r) => [r.category_id, r.complement_id, r.weight])
    : Object.entries(CATEGORY_OVERRIDES).flatMap(([a, row]) => Object.entries(row).map(([b, w]) => [a, b, w]))
  for (const [a, b, w] of overrideRows) {
    const v = num(w)
    if (!a || !b || !Number.isFinite(v) || v < 0 || v > OVERRIDE_MAX) {
      warnings.push({ code: 'invalid-pair', params: { table: 'category_complements', a, b, score: w } })
      continue
    }
    if (a === b) {
      warnings.push({ code: 'self-complement', params: { category: a } })
      continue
    }
    ;(overrides[a] ??= {})[b] = v / OVERRIDE_MAX
  }

  return {
    weights,
    rawWeights,
    settings,
    tiers: { ...TIERS },
    roleMatrix: ROLE_MATRIX,
    roleKeywords: ROLE_KEYWORDS,
    accessoryGroups: ACCESSORY_GROUPS,
    categoryRoles,
    overrides,
    colors,
    synonyms,
    patternWords: PATTERN_WORDS,
    colorPairs,
    styleAffinity,
    styleGroups: STYLE_GROUPS,
    styleGroupMatrix: STYLE_GROUP_MATRIX,
    fitVolume: FIT_VOLUME,
    fitMatrix: FIT_MATRIX,
    fitRoles: FIT_ROLES,
    dressCode: DRESS_CODE,
    accentRoles: ACCENT_ROLES,
    warnings,
    source: db ? 'database' : 'defaults',
  }
}

/** Validate admin input before saving (used by the settings form). Returns message codes. */
export function validateSettingsInput(form) {
  const errors = []
  const weights = ['weight_category', 'weight_color', 'weight_style', 'weight_silhouette'].map((k) => num(form[k]))
  if (weights.some((w) => !Number.isFinite(w) || w < 0 || w > 100)) errors.push('weightsRange')
  else if (weights.reduce((a, b) => a + b, 0) <= 0) errors.push('weightsZero')
  else if (weights[0] <= 0) errors.push('categoryWeightZero')
  for (const k of ['cross_brand_bonus', 'diversity_penalty']) {
    const v = num(form[k])
    if (!Number.isInteger(v) || v < 0 || v > 10) errors.push('bonusRange')
  }
  const th = ['min_strong_score', 'min_acceptable_score', 'min_fallback_score'].map((k) => num(form[k]))
  if (th.some((v) => !Number.isFinite(v) || v < 0 || v > 100)) errors.push('thresholdRange')
  else if (!(th[0] >= th[1] && th[1] >= th[2])) errors.push('thresholdOrder')
  return [...new Set(errors)]
}
