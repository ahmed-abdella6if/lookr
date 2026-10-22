// Colour resolution and compatibility.
//
// A colour can arrive as a palette key ("olive"), a free-text variant name
// ("Washed Black", "Moss"), a hex code, or a pattern ("Navy Stripe"). resolveColor()
// turns any of those into a comparable description; colorCompatibility() then scores
// a pair from 0–1 and names the relation, so explanations can say *why* it works.

const NEUTRAL_FAMILIES = new Set(['dark-neutral', 'neutral', 'light-neutral', 'warm-neutral', 'denim'])
const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i

export function parseHex(hex) {
  if (typeof hex !== 'string') return null
  const m = hex.trim().match(HEX_RE)
  if (!m) return null
  let h = m[1]
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const n = parseInt(h, 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

export function rgbToHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return { h: 0, s: 0, l }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return { h: h * 60, s, l }
}

/** Low-saturation, very dark or very light colours behave as fashion neutrals. */
const hslIsNeutral = ({ s, l }) => s < 0.16 || l < 0.13 || l > 0.93

const rgbDistance = (a, b) => Math.sqrt((a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2)

const normalise = (s) => String(s ?? '').toLowerCase().replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim()

function lookupName(name, config) {
  const { colors, synonyms } = config
  const slug = name.replace(/ /g, '-')
  if (colors[slug]) return { key: slug, source: 'key' }
  if (synonyms[name]) return { key: synonyms[name], source: 'synonym' }
  // try two-word then one-word windows, right to left ("washed black" → black, "light stone grey" → grey)
  const words = name.split(/[\s/-]+/).filter(Boolean)
  for (let size = 2; size >= 1; size--) {
    for (let i = words.length - size; i >= 0; i--) {
      const part = words.slice(i, i + size).join(' ')
      const partSlug = part.replace(/ /g, '-')
      if (colors[partSlug]) return { key: partSlug, source: 'synonym' }
      if (synonyms[part]) return { key: synonyms[part], source: 'synonym' }
    }
  }
  return null
}

/**
 * @param {string|{key?:string,colorKey?:string,name?:string,hex?:string}} input
 * @returns {{key:string|null, name:string|null, hex:string|null, hsl:object|null, neutral:boolean, pattern:boolean, source:string}}
 */
export function resolveColor(input, config) {
  const obj = typeof input === 'string' ? { key: input } : input ?? {}
  const key = obj.key ?? obj.colorKey ?? null
  const name = obj.name ?? null
  const hexIn = obj.hex ?? null

  const describe = (k, source, extra = {}) => {
    const entry = config.colors[k]
    const rgb = parseHex(entry?.hex ?? hexIn)
    const hsl = rgb ? rgbToHsl(rgb) : null
    const neutral = entry ? (entry.neutral ?? NEUTRAL_FAMILIES.has(entry.family)) : hsl ? hslIsNeutral(hsl) : false
    return { key: k, name, hex: entry?.hex ?? hexIn, hsl, neutral, pattern: false, family: entry?.family ?? null, source, ...extra }
  }

  // patterns first: "Navy Stripe" is a pattern, not navy
  const text = normalise([name, key].filter(Boolean).join(' '))
  if (text && config.patternWords.some((w) => new RegExp(`(^|[\\s-])${w}([\\s-]|$)`).test(text))) {
    return { key: null, name, hex: hexIn, hsl: null, neutral: false, pattern: true, family: null, source: 'pattern' }
  }

  if (key && config.colors[key]) return describe(key, 'key')
  for (const candidate of [key, name].filter(Boolean)) {
    const hit = lookupName(normalise(candidate), config)
    if (hit && config.colors[hit.key]) return describe(hit.key, hit.source)
  }

  const rgb = parseHex(hexIn)
  if (rgb) {
    // snap to a palette colour when the hex is visually the same, so curated pairs still apply
    let best = null
    for (const [k, c] of Object.entries(config.colors)) {
      const crgb = parseHex(c.hex)
      if (!crgb) continue
      const d = rgbDistance(rgb, crgb)
      if (!best || d < best.d) best = { k, d }
    }
    if (best && best.d <= 28) return describe(best.k, 'hex-nearest')
    const hsl = rgbToHsl(rgb)
    return { key: null, name, hex: hexIn, hsl, neutral: hslIsNeutral(hsl), pattern: false, family: null, source: 'hex' }
  }

  return { key: null, name, hex: null, hsl: null, neutral: false, pattern: false, family: null, source: 'unknown' }
}

const hueGap = (a, b) => {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

/**
 * Score two resolved colours (0–1). Returns null when either colour is unknown —
 * the colour factor is then left out of the score instead of being guessed.
 * Relations: curated · tonal · neutral-pair · neutral-anchor · analogous ·
 * complementary · contrast · clash · pattern-neutral · pattern · pattern-clash
 */
export function colorCompatibility(a, b, config) {
  if (!a || !b || a.source === 'unknown' || b.source === 'unknown') return null

  if (a.pattern || b.pattern) {
    if (a.pattern && b.pattern) return { value: 0.35, relation: 'pattern-clash' }
    const plain = a.pattern ? b : a
    return plain.neutral ? { value: 0.82, relation: 'pattern-neutral' } : { value: 0.55, relation: 'pattern' }
  }

  if (a.key && b.key) {
    const curated = config.colorPairs[`${a.key}|${b.key}`]
    if (curated != null) return { value: curated, relation: 'curated' }
  }

  const same = (a.key && a.key === b.key) || (a.hsl && b.hsl && hueGap(a.hsl.h, b.hsl.h) < 8 && Math.abs(a.hsl.l - b.hsl.l) < 0.08 && Math.abs(a.hsl.s - b.hsl.s) < 0.12)
  if (same) return { value: a.neutral ? 0.62 : 0.55, relation: 'tonal' }

  if (a.neutral && b.neutral) {
    // neutrals pair well, better with some light/dark contrast
    const contrast = a.hsl && b.hsl ? Math.abs(a.hsl.l - b.hsl.l) : 0.3
    return { value: Math.min(0.85, 0.68 + contrast * 0.3), relation: 'neutral-pair' }
  }
  if (a.neutral || b.neutral) return { value: 0.78, relation: 'neutral-anchor' }

  if (!a.hsl || !b.hsl) return null
  const gap = hueGap(a.hsl.h, b.hsl.h)
  if (gap <= 35) return { value: 0.7, relation: 'analogous' }
  if (gap >= 130) return { value: 0.66, relation: 'complementary' }
  // mid-wheel pairs work when one is clearly muted or there is strong light/dark contrast
  const contrast = Math.abs(a.hsl.l - b.hsl.l)
  const muted = Math.min(a.hsl.s, b.hsl.s) < 0.35
  if (contrast > 0.3 || muted) return { value: 0.58, relation: 'contrast' }
  return { value: 0.4, relation: 'clash' }
}
