// "Rate us on Google": each brand stores its own Google Maps listing / review link.
// Only Google Maps and Google review hosts over https are accepted — never an arbitrary
// URL. Mirrors private.normalize_google_review_url() in the database, so the form
// accepts exactly what will be stored.

const SAFE = '[^\\s<>"]'
const PATTERN = new RegExp(
  '^https://(' +
    `((www|maps)\\.)?google\\.(com|[a-z]{2}|com?\\.[a-z]{2})/maps([/?#]${SAFE}*)?` +
    `|maps\\.google\\.(com|[a-z]{2}|com?\\.[a-z]{2})(/${SAFE}*)?` +
    `|search\\.google\\.com/local/(writereview|reviews)([/?#]${SAFE}*)?` +
    `|g\\.page/${SAFE}+` +
    `|maps\\.app\\.goo\\.gl/${SAFE}+` +
    `|goo\\.gl/maps/${SAFE}+` +
  ')$',
)

/**
 * Returns the https link to store, or null when it isn't a Google Maps / review link.
 * "maps.app.goo.gl/abc" and "http://g.page/…" are upgraded to https.
 */
export function normalizeGoogleReviewUrl(input) {
  let v = String(input ?? '').trim()
  if (!v || v.length > 2048 || /\s/.test(v)) return null
  if (/^http:\/\//i.test(v)) v = `https://${v.slice(7)}`
  if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = `https://${v}`
  if (!PATTERN.test(v)) return null
  // belt and braces: the browser's own parser must agree on scheme, host and no credentials
  try {
    const u = new URL(v)
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null
  } catch {
    return null
  }
  return v
}

export const isValidGoogleReviewUrl = (input) => normalizeGoogleReviewUrl(input) !== null

/** The link a brand's button opens, or null when the brand hasn't configured a valid one. */
export const reviewLinkFor = (brand) => normalizeGoogleReviewUrl(brand?.googleReviewUrl)
