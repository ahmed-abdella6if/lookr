// Lists translation keys used in src/ and reports any missing from en.js / ar.js.
//   node scripts/check-i18n.mjs            → report
//   node scripts/check-i18n.mjs --list     → print every static key found
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { hasKey } from '../src/i18n/core.js'

const walk = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? walk(p) : /\.(jsx?|mjs)$/.test(f) ? [p] : []
  })

const keys = new Set()
for (const file of walk('src')) {
  if (file.includes(`${join('src', 'i18n')}`)) continue
  const src = readFileSync(file, 'utf8')
  for (const m of src.matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)) keys.add(m[1])
  // keys passed as data and translated later, e.g. ['footer.about', '/info/about'] or { key: 'nav.shop' }
  for (const m of src.matchAll(/['"]((?:footer|nav|announce|partner\.img|recs|admin|brandDash|form)\.[a-zA-Z0-9_.]+)['"]/g)) keys.add(m[1])
}

// Keys built dynamically in code
const dynamic = {
  'status.': ['approved', 'pending', 'rejected', 'suspended', 'active', 'hidden', 'offline', 'Processing', 'Shipped', 'Delivered', 'Cancelled', 'New', 'Packed', 'Low stock', 'Out of stock'],
  'months.': ['May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'],
  'toast.brand.': ['approved', 'rejected', 'pending', 'suspended'],
  'admin.empty.': ['pending', 'approved', 'rejected'],
  'search.quick.': ['cargo', 'wide-leg', 'linen', 'knit', 'boots', 'oversized'],
  'taxonomy.fit.': ['oversized', 'boxy', 'relaxed', 'regular', 'straight', 'wide-leg', 'slim', 'standard'],
  'recs.': ['how1', 'how2', 'how3'],
  // outfit-matching engine (src/lib/matching, admin matching pages)
  'match.why.color.': ['curated', 'neutral-pair', 'tonal', 'analogous', 'complementary', 'contrast', 'pattern-neutral', 'pattern', 'anchor', 'baseNeutral'],
  'match.why.fit.': ['VV', 'VS', 'SV', 'SS'],
  'admin.roles.role.': ['top', 'bottom', 'outerwear', 'one_piece', 'set', 'footwear', 'accessory', 'other'],
  'admin.engine.': ['weight_category', 'weight_color', 'weight_style', 'weight_silhouette', 'min_strong_score', 'min_acceptable_score', 'min_fallback_score'],
  'admin.engine.error.': ['weightsRange', 'weightsZero', 'categoryWeightZero', 'bonusRange', 'thresholdRange', 'thresholdOrder'],
  'admin.matching.source.': ['database', 'defaults'],
  'admin.matching.tier.': ['strong', 'acceptable', 'weak', 'incompatible'],
  'admin.rules.colour': ['A', 'B'],
  'cart.problem.': ['noWhatsapp', 'overStock', 'nothingOrderable'],
  'cart.': ['how1', 'how2', 'how3'],
  'admin.matching.stage.': ['1', '2', '3'],
  'admin.matching.reason.': ['self', 'inactive', 'brand-not-approved', 'category-filter', 'out-of-stock', 'same-product-family', 'category-incompatible', 'duplicate-family', 'below-threshold', 'stage-not-needed', 'limit', 'other-brand', 'audience-mismatch'],
  'admin.matching.warning.': ['invalid-weight', 'category-weight-zero', 'weights-zero', 'invalid-setting', 'thresholds-order', 'invalid-hex', 'synonym-unknown-color', 'pair-unknown-color', 'invalid-pair', 'invalid-role', 'missing-role', 'self-complement'],
}
for (const [prefix, list] of Object.entries(dynamic)) list.forEach((k) => keys.add(prefix + k))
for (const page of ['about', 'contact', 'shipping', 'privacy', 'terms']) {
  ;['title', 'lead', 'p1'].forEach((k) => keys.add(`info.${page}.${k}`))
}
;['p2'].forEach((k) => ['about', 'contact', 'shipping'].forEach((p) => keys.add(`info.${p}.${k}`)))
keys.add('info.contact.p3')
keys.add('info.shipping.p3')

if (process.argv.includes('--list')) {
  console.log([...keys].sort().join('\n'))
  process.exit(0)
}

const report = (lang) => [...keys].filter((k) => !hasKey(lang, k)).sort()
const missingEn = report('en')
const missingAr = report('ar')
console.log(`${keys.size} keys used`)
console.log(`missing in en: ${missingEn.length}${missingEn.length ? '\n  ' + missingEn.join('\n  ') : ''}`)
console.log(`missing in ar: ${missingAr.length}${missingAr.length ? '\n  ' + missingAr.join('\n  ') : ''}`)
process.exit(missingEn.length || missingAr.length ? 1 : 0)
