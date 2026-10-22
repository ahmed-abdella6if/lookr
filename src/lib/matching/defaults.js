// Default configuration for the outfit-matching engine.
//
// Everything here can be overridden from the database (see recommendation_config()):
// category roles, category pair overrides, colour pairs, style affinity and the
// numeric weights/thresholds. The defaults are also what supabase/seed.sql is
// generated from, so a freshly seeded database ranks exactly like demo mode.

/** Outfit roles. Every category maps to one; unknown categories are inferred (see engine). */
export const ROLES = ['top', 'bottom', 'outerwear', 'one_piece', 'set', 'footwear', 'accessory', 'other']

/** Roles for the categories LOOKR ships with. New categories get a role in the database. */
export const CATEGORY_ROLES = {
  tshirts: { role: 'top' },
  shirts: { role: 'top' },
  knitwear: { role: 'top' },
  trousers: { role: 'bottom' },
  jeans: { role: 'bottom' },
  jackets: { role: 'outerwear' },
  shoes: { role: 'footwear' },
  accessories: { role: 'accessory' },
}

/**
 * Role-to-role affinity (0–1), read as "source role → candidate role".
 * Tiers: ≥ 0.8 strong · ≥ 0.5 acceptable · ≥ 0.25 weak · below that incompatible.
 * Same-role pairs are deliberately low: two tops or two bottoms don't make an outfit.
 */
export const ROLE_MATRIX = {
  top: { bottom: 1, outerwear: 0.7, footwear: 0.6, accessory: 0.4, top: 0.1, one_piece: 0, set: 0, other: 0.3 },
  bottom: { top: 1, footwear: 0.7, outerwear: 0.6, accessory: 0.4, bottom: 0, one_piece: 0, set: 0, other: 0.3 },
  outerwear: { top: 0.9, bottom: 0.85, one_piece: 0.7, set: 0.6, footwear: 0.5, accessory: 0.35, outerwear: 0, other: 0.3 },
  one_piece: { footwear: 1, outerwear: 0.8, accessory: 0.75, top: 0, bottom: 0, one_piece: 0, set: 0, other: 0.3 },
  set: { footwear: 1, outerwear: 0.7, accessory: 0.7, top: 0, bottom: 0, one_piece: 0, set: 0, other: 0.3 },
  footwear: { bottom: 1, one_piece: 0.9, set: 0.8, top: 0.6, outerwear: 0.5, accessory: 0.4, footwear: 0, other: 0.3 },
  // accessories pair with other accessories only when they are a different kind (bag + cap, not cap + cap)
  accessory: { top: 0.6, outerwear: 0.6, one_piece: 0.6, set: 0.6, bottom: 0.5, footwear: 0.5, accessory: 0.5, other: 0.3 },
  other: { top: 0.3, bottom: 0.3, outerwear: 0.3, one_piece: 0.3, set: 0.3, footwear: 0.3, accessory: 0.3, other: 0 },
}

export const TIERS = { strong: 0.8, acceptable: 0.5, weak: 0.25 }

/**
 * Curated category pairs (0–30, directional), stored in category_complements.
 * They override the role matrix where LOOKR has an opinion (e.g. shirt + knit layering).
 */
export const CATEGORY_OVERRIDES = {
  tshirts: { trousers: 30, jeans: 28, jackets: 18, shoes: 18, accessories: 15 },
  shirts: { trousers: 30, jeans: 28, knitwear: 16, shoes: 18, accessories: 15 },
  knitwear: { trousers: 30, jeans: 28, shirts: 18, shoes: 18, accessories: 15 },
  trousers: { tshirts: 30, shirts: 28, knitwear: 24, jackets: 18, shoes: 18 },
  jeans: { tshirts: 30, shirts: 28, knitwear: 24, jackets: 18, shoes: 18 },
  jackets: { tshirts: 28, trousers: 26, jeans: 26, shirts: 20, knitwear: 16 },
  shoes: { trousers: 28, jeans: 28, tshirts: 18, shirts: 16 },
  accessories: { tshirts: 24, jackets: 22, trousers: 18, jeans: 18 },
}
export const OVERRIDE_MAX = 30

/** Curated colour pairs (0–30, symmetric), stored in color_pairs. */
export const COLOR_PAIRS = {
  'black|beige': 30, 'black|olive': 27, 'black|charcoal': 26, 'black|light-blue': 25,
  'black|white': 24, 'black|cream': 26, 'black|camel': 27, 'black|grey': 22, 'black|indigo': 21,
  'black|brown': 20, 'black|rust': 22, 'black|navy': 14, 'black|black': 14,
  'white|beige': 26, 'white|olive': 25, 'white|charcoal': 26, 'white|light-blue': 27, 'white|indigo': 27,
  'white|navy': 26, 'white|black': 24, 'white|brown': 22, 'white|camel': 24, 'white|grey': 22,
  'off-white|charcoal': 25, 'off-white|olive': 25, 'off-white|indigo': 25,
  'cream|olive': 26, 'cream|brown': 25, 'cream|light-blue': 25, 'cream|navy': 25, 'cream|charcoal': 24,
  'navy|beige': 26, 'navy|light-blue': 20, 'navy|grey': 22, 'navy|cream': 25,
  'olive|beige': 22, 'olive|light-blue': 20, 'olive|white': 25,
  'rust|light-blue': 24, 'rust|charcoal': 24, 'rust|beige': 21, 'rust|indigo': 23,
  'grey|light-blue': 22, 'grey|black': 22, 'grey|charcoal': 20,
  'light-blue|beige': 23, 'light-blue|charcoal': 20, 'camel|indigo': 24, 'brown|indigo': 23,
}
export const COLOR_PAIR_MAX = 30

/**
 * Named colours the engine understands beyond the storefront palette.
 * `neutral: true` marks fashion neutrals (they pair with almost anything).
 */
export const EXTRA_COLORS = {
  red: { hex: '#b3261e' }, burgundy: { hex: '#6d1a2b' }, pink: { hex: '#e8a5b5' }, orange: { hex: '#d8692e' },
  yellow: { hex: '#e3c13b' }, mustard: { hex: '#c79a2b' }, green: { hex: '#2f7d4a' }, sage: { hex: '#a3b18a' },
  khaki: { hex: '#a8996b' }, tan: { hex: '#c19a6b' }, purple: { hex: '#6b4c8a' },
  lilac: { hex: '#b9a5d6' }, teal: { hex: '#2f8f8f' }, blue: { hex: '#2f5fa8' }, gold: { hex: '#c9a54a' },
  silver: { hex: '#b8b8b8' },
}

/**
 * Colours that behave as fashion neutrals although their hue says otherwise: navy pairs
 * with burgundy or mustard like black does, and metallics go with almost anything.
 * (Palette families dark/light/warm-neutral, neutral and denim are neutral already.)
 */
export const NEUTRAL_COLORS = ['navy', 'khaki', 'tan', 'silver', 'gold']

/** Synonyms → palette or extra colour keys (lower-case, trimmed). */
export const COLOR_SYNONYMS = {
  jet: 'black', onyx: 'black', noir: 'black', ink: 'black', 'washed black': 'black', 'off black': 'black',
  graphite: 'charcoal', anthracite: 'charcoal', slate: 'charcoal', 'dark grey': 'charcoal', 'dark gray': 'charcoal',
  gray: 'grey', heather: 'grey', 'light grey': 'grey', 'light gray': 'grey', ash: 'grey', stone: 'grey',
  ivory: 'off-white', ecru: 'off-white', bone: 'off-white', chalk: 'off-white', 'off white': 'off-white', snow: 'white', optic: 'white',
  oatmeal: 'cream', vanilla: 'cream', natural: 'cream', sand: 'beige', taupe: 'beige', nude: 'beige', biscuit: 'beige',
  cognac: 'camel', caramel: 'camel', toffee: 'camel', chocolate: 'brown', espresso: 'brown', mocha: 'brown', coffee: 'brown',
  terracotta: 'rust', brick: 'rust', copper: 'rust', clay: 'rust',
  army: 'olive', forest: 'olive', moss: 'sage', 'military green': 'olive', 'khaki green': 'olive',
  denim: 'indigo', 'dark denim': 'indigo', 'raw denim': 'indigo', 'mid blue': 'light-blue', 'sky blue': 'light-blue',
  'baby blue': 'light-blue', 'washed blue': 'light-blue', 'pale blue': 'light-blue', 'ice blue': 'light-blue',
  'midnight': 'navy', 'dark navy': 'navy', 'royal blue': 'blue', cobalt: 'blue',
  wine: 'burgundy', maroon: 'burgundy', oxblood: 'burgundy', rose: 'pink', blush: 'pink', coral: 'orange',
  lemon: 'yellow', ochre: 'mustard', lavender: 'lilac', violet: 'purple', plum: 'purple',
}

/** Words that mark a multi-colour / patterned item. */
export const PATTERN_WORDS = ['multi', 'multicolor', 'multicolour', 'stripe', 'striped', 'check', 'checked', 'plaid', 'print', 'printed', 'floral', 'camo', 'camouflage', 'leopard', 'tie-dye', 'pattern', 'graphic']

/** Style affinity (0–22, symmetric), stored in style_affinity. */
export const STYLE_AFFINITY = {
  'minimal-streetwear': { 'minimal-streetwear': 22, streetwear: 20, utility: 16, minimal: 16, contemporary: 14, experimental: 12 },
  streetwear: { streetwear: 22, 'minimal-streetwear': 20, utility: 18, experimental: 14, contemporary: 12, minimal: 12 },
  utility: { utility: 22, streetwear: 18, 'minimal-streetwear': 16, experimental: 14, contemporary: 12, minimal: 12 },
  experimental: { experimental: 22, streetwear: 14, utility: 14, 'minimal-streetwear': 12, contemporary: 14, minimal: 12 },
  contemporary: { contemporary: 22, minimal: 20, 'minimal-streetwear': 14, streetwear: 12, utility: 12, experimental: 14 },
  minimal: { minimal: 22, contemporary: 20, 'minimal-streetwear': 16, streetwear: 12, utility: 12, experimental: 12 },
}
export const STYLE_MAX = 22

/** Style families: used when a style isn't in the affinity table (new or free-text styles). */
export const STYLE_GROUPS = {
  street: ['minimal-streetwear', 'streetwear', 'utility', 'skate', 'urban', 'workwear'],
  refined: ['contemporary', 'minimal', 'classic', 'tailored', 'smart', 'formal', 'essential', 'elegant'],
  sport: ['sport', 'sporty', 'active', 'activewear', 'athleisure', 'performance'],
  avant: ['experimental', 'avant-garde', 'avant', 'conceptual', 'deconstructed'],
  relaxed: ['boho', 'vintage', 'romantic', 'resort', 'coastal', 'casual'],
}
/** Group-to-group affinity (0–1) for styles outside the curated table. */
export const STYLE_GROUP_MATRIX = {
  street: { street: 0.8, sport: 0.75, avant: 0.6, relaxed: 0.55, refined: 0.5 },
  refined: { refined: 0.8, relaxed: 0.6, avant: 0.55, street: 0.5, sport: 0.35 },
  sport: { sport: 0.8, street: 0.75, relaxed: 0.5, refined: 0.35, avant: 0.4 },
  avant: { avant: 0.8, street: 0.6, refined: 0.55, relaxed: 0.5, sport: 0.4 },
  relaxed: { relaxed: 0.8, refined: 0.6, street: 0.55, sport: 0.5, avant: 0.5 },
}

/**
 * Dress-code policy (see docs/matching-policy.md).
 * Only the extreme mismatch is treated as a clash: an *athletic* piece with a *formal* one
 * (tracksuit + heels, suit + running shoes, gown + gym trainers). Such a pairing can only
 * be shown as a labelled alternative. Everything in between — suit + clean leather
 * sneakers, hoodie + blazer, joggers + blazer, tracksuit + loafers — stays a normal,
 * style-scored pairing, so creative outfits are not blocked.
 * A piece is athletic/formal by its style or by a word in its name, category or tags.
 */
export const DRESS_CODE = {
  athletic: {
    styles: ['sport', 'sporty', 'active', 'activewear', 'athleisure', 'performance', 'athletic', 'gym'],
    words: ['tracksuit', 'jogger', 'running', 'runner', 'gym', 'training', 'sweatpant', 'legging', 'athletic', 'slides', 'pool slide', 'sports bra'],
  },
  formal: {
    styles: ['formal', 'elegant', 'evening', 'black-tie', 'cocktail', 'bridal'],
    words: ['heel', 'stiletto', 'pump', 'oxford', 'derby', 'brogue', 'gown', 'tuxedo', 'suit', 'tie', 'bow tie', 'clutch', 'evening', 'cocktail'],
  },
}

/** Roles worn as accents: matching their neutral colour to the outfit is a classic choice. */
export const ACCENT_ROLES = ['footwear', 'accessory']

/** Fit → volume class: V(oluminous), R(egular), S(lim). Unknown words are inferred by keyword. */
export const FIT_VOLUME = {
  oversized: 'V', 'wide-leg': 'V', wide: 'V', baggy: 'V', relaxed: 'V', boxy: 'V', loose: 'V', balloon: 'V', cropped: 'R',
  regular: 'R', straight: 'R', classic: 'R', tapered: 'R', standard: 'R',
  slim: 'S', skinny: 'S', fitted: 'S', tailored: 'S', 'slim-fit': 'S',
}
/**
 * Silhouette pairing (0–1). Intentional combinations score high — volume on volume
 * (streetwear proportion) and volume against slim (classic balance) — not just identical fits.
 */
export const FIT_MATRIX = {
  VV: 0.9, VS: 0.85, SV: 0.85, SS: 0.8, VR: 0.7, RV: 0.7, RR: 0.7, RS: 0.7, SR: 0.7,
}
/** Roles where fit matters for an outfit pairing. */
export const FIT_ROLES = ['top', 'bottom', 'outerwear', 'one_piece', 'set']

export const DEFAULT_WEIGHTS = { category: 0.3, color: 0.3, style: 0.25, silhouette: 0.15 }

export const DEFAULT_SETTINGS = {
  crossBrandBonus: 5, // points (0–10) added for a different brand; can only reorder near-ties
  diversityPenalty: 4, // points (0–10) subtracted per already-picked item from the same brand
  minStrongScore: 60, // stage 1
  minAcceptableScore: 50, // stage 2
  minFallbackScore: 45, // stage 3
  minResults: 3, // below this many strong matches, stage 2 is added
  minFallbackResults: 2, // below this many, stage 3 is added
  // a colour pairing below this (a clash, two competing patterns, or a curated pair an
  // admin scored low) is only offered as a labelled alternative, however good the rest is
  minColorScore: 0.42,
  limit: 6,
}

/** Words used to infer a role for categories that aren't configured yet (plural "s"/"es" also match). */
export const ROLE_KEYWORDS = [
  ['one_piece', ['dress', 'jumpsuit', 'romper', 'playsuit', 'abaya', 'kaftan', 'caftan', 'gown', 'overall', 'dungaree']],
  ['set', ['set', 'co-ord', 'coord', 'tracksuit', 'suit', 'pyjama', 'pajama']],
  ['footwear', ['shoe', 'sneaker', 'trainer', 'boot', 'sandal', 'loafer', 'heel', 'mule', 'slipper', 'slide', 'footwear', 'espadrille', 'clog']],
  ['outerwear', ['jacket', 'coat', 'blazer', 'overshirt', 'parka', 'trench', 'gilet', 'vest', 'outerwear', 'puffer', 'bomber', 'cape', 'poncho', 'windbreaker']],
  ['bottom', ['trouser', 'pant', 'jean', 'short', 'skirt', 'jogger', 'legging', 'chino', 'cargo', 'bottom', 'sweatpant']],
  ['accessory', ['accessory', 'accessories', 'bag', 'tote', 'backpack', 'belt', 'hat', 'cap', 'beanie', 'jewelry', 'jewellery', 'necklace', 'ring', 'bracelet', 'earring', 'watch', 'scarf', 'scarves', 'sunglasses', 'glasses', 'eyewear', 'wallet', 'sock']],
  ['top', ['tee', 'tshirt', 'shirt', 'top', 'hoodie', 'sweatshirt', 'knit', 'knitwear', 'sweater', 'cardigan', 'polo', 'tank', 'blouse', 'jumper', 'pullover', 'tunic', 'camisole']],
]

/** Accessory kinds — two accessories only pair when they are different kinds. */
export const ACCESSORY_GROUPS = [
  ['bag', ['bag', 'tote', 'backpack', 'clutch', 'wallet', 'purse']],
  ['headwear', ['cap', 'hat', 'beanie', 'bucket', 'headwear']],
  ['jewelry', ['jewelry', 'jewellery', 'necklace', 'ring', 'bracelet', 'earring', 'chain']],
  ['watch', ['watch']],
  ['belt', ['belt']],
  ['scarf', ['scarf', 'scarves']],
  ['eyewear', ['sunglasses', 'glasses', 'eyewear']],
]
