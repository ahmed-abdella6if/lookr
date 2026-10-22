// "Why it works" copy, built only from the factors that actually contributed to a
// result's score, so the sentence, the chips and the number always agree.

import { getLang, t } from '../../i18n/core.js'
import { categoryLabel, colorLabel, styleLabel } from '../../data/taxonomy.js'

const STRONG = 0.75 // a factor is cited only when it scored at least this well
const capitalise = (s) => s.charAt(0).toUpperCase() + s.slice(1)

// English copy uses colour and style names mid-sentence, so they are lower-cased there
const inline = (s) => (getLang() === 'ar' ? s : s.toLowerCase())
// Variant names are written by brands in English, so Arabic copy uses the translated base colour when known
const colourName = (c) => inline((getLang() === 'ar' && c?.key ? colorLabel(c.key) : c?.name) || (c?.key ? colorLabel(c.key) : ''))

/** Factor phrases, strongest contribution first. */
function reasons(rec, source) {
  const out = []
  const f = rec.factors
  const a = colourName(source.colour)
  const b = colourName(rec.colour)
  const rel = f.color.relation
  // pattern phrases name no colours, so they don't need colour names
  const named = rel === 'pattern' || rel === 'pattern-neutral' || (a && b)
  if (f.color.applicable && f.color.value >= 0.55 && rel !== 'clash' && rel !== 'pattern-clash' && named) {
    const key = rel === 'neutral-anchor'
      ? (source.colour.neutral ? 'match.why.color.baseNeutral' : 'match.why.color.anchor')
      : `match.why.color.${rel}`
    out.push({ factor: 'color', weight: f.color.contribution, text: t(key, { a, b }) })
  }
  if (f.silhouette.applicable && f.silhouette.value >= 0.8) {
    out.push({ factor: 'silhouette', weight: f.silhouette.contribution, text: t(`match.why.fit.${f.silhouette.relation}`) })
  }
  if (f.style.applicable && f.style.value >= STRONG) {
    const sa = inline(styleLabel(source.product.style))
    const sb = inline(styleLabel(rec.product.style))
    const text = source.product.style === rec.product.style ? t('match.why.style.same', { style: sa }) : t('match.why.style.related', { a: sa, b: sb })
    out.push({ factor: 'style', weight: f.style.contribution, text })
  }
  return out.sort((x, y) => y.weight - x.weight)
}

function join(parts) {
  if (parts.length <= 1) return parts[0] ?? ''
  return `${parts.slice(0, -1).join(t('match.why.comma'))}${t('match.why.and')}${parts[parts.length - 1]}`
}

/**
 * @param rec     a result from rankRecommendations()
 * @param source  result.source from rankRecommendations() ({ product, variant, colour })
 */
export function explainRecommendation(rec, source) {
  const parts = reasons(rec, source).slice(0, 2).map((r) => r.text)
  if (!parts.length) {
    // only the category relationship stands out — say exactly that, and say whether that is
    // because colour/style data is missing or because they simply scored modestly
    const items = categoryLabel(rec.product.category)
    const bases = categoryLabel(source.product.category)
    const missing = !rec.factors.color.applicable || !rec.factors.style.applicable
    const key = rec.alternative ? 'match.why.alternative' : missing ? 'match.why.categoryOnly' : 'match.why.categoryLed'
    return capitalise(t(key, { items, bases }))
  }
  return t('match.why.sentence', { text: capitalise(join(parts)) })
}

/** Chips shown under the explanation; only applicable factors get a percentage. */
export function factorChips(rec, source) {
  const chips = []
  const f = rec.factors
  if (f.color.applicable) chips.push({ id: 'color', text: t('recs.colourScore', { n: Math.round(f.color.value * 100) }) })
  if (f.style.applicable) chips.push({ id: 'style', text: t('recs.styleScore', { n: Math.round(f.style.value * 100) }) })
  if (f.silhouette.applicable) chips.push({ id: 'silhouette', text: t('recs.fitScore', { n: Math.round(f.silhouette.value * 100) }) })
  chips.push({ id: 'category', text: t('recs.pairsWith', { category: categoryLabel(source.product.category) }) })
  if (rec.bonus > 0) chips.push({ id: 'cross', text: t('recs.crossBrand') })
  return chips
}
