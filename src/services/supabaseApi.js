// Supabase implementation of the data layer. Every call runs as the signed-in
// user, so Row Level Security decides what comes back and what may change.

import { supabase } from '../lib/supabase.js'
import { resolveImage } from '../data/images.js'
import {
  brandLinesToOrders, brandPatchToRow, productToRow, rowToBrand, rowToOrder, rowToProduct, toDbStatus,
} from './mappers.js'

const check = ({ data, error }) => {
  if (error) throw new Error(error.message)
  return data
}

const indexes = (brands, products) => ({
  slugByBrandUuid: Object.fromEntries(brands.map((b) => [b.uuid, b.id])),
  slugByProductUuid: Object.fromEntries(products.map((p) => [p.uuid, p.id])),
})

let lastIndexes = { slugByBrandUuid: {}, slugByProductUuid: {} }

// ─── Reads ──────────────────────────────────────────────────────────────────
// Columns anyone may read (the storefront and the bag's WhatsApp links). Contact name,
// email, phone and review details are private: see brand_private_details().
const PUBLIC_BRAND_COLUMNS =
  'id, slug, name, tagline, category, style, description, city, founded, campaign_image, campaign_alt, logo_url, accent, wordmark, status, whatsapp, google_review_url, website, applied_by, created_at, updated_at'

/** Private brand details the signed-in user may see (admins: all; members/applicants: their own). */
async function mergePrivateBrandDetails(rows) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return rows
  const details = check(await supabase.rpc('brand_private_details'))
  const byId = Object.fromEntries(details.map((d) => [d.id, d]))
  return rows.map((r) => (byId[r.id] ? { ...r, ...byId[r.id] } : r))
}

export async function fetchMarketplace() {
  const [brandRows, productRows, orderRows] = await Promise.all([
    // applicant: only resolves for admins (profiles RLS) and for the applicant themselves
    supabase.from('brands').select(`${PUBLIC_BRAND_COLUMNS}, applicant:profiles!brands_applied_by_fkey(full_name, email, username)`).order('created_at', { ascending: false }).then(check).then(mergePrivateBrandDetails),
    supabase.from('products').select('*, product_images(*), product_variants(*)').order('created_at', { ascending: false }).then(check),
    supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }).then(check),
  ])
  const brands = brandRows.map(rowToBrand)
  const slugByBrandUuid = Object.fromEntries(brands.map((b) => [b.uuid, b.id]))
  const products = productRows.map((r) => rowToProduct(r, slugByBrandUuid))
  lastIndexes = indexes(brands, products)
  const orders = orderRows.map((r) => rowToOrder(r, lastIndexes.slugByProductUuid, slugByBrandUuid))
  return { brands, products, orders }
}

export async function fetchBrandOrders(brandUuid) {
  const rows = check(await supabase.rpc('brand_order_lines', { p_brand: brandUuid }))
  return brandLinesToOrders(rows, lastIndexes.slugByProductUuid, lastIndexes.slugByBrandUuid, brandUuid)
}

export async function fetchSettings() {
  return check(await supabase.from('marketplace_settings').select('*').single())
}

// ─── Storage ────────────────────────────────────────────────────────────────
const dataUrlToBlob = async (dataUrl) => (await fetch(dataUrl)).blob()

/** Uploads a data: URL and returns its public URL; other sources pass through as full URLs. */
async function persistImage(src, bucket, folder) {
  if (!src) return src
  if (!src.startsWith('data:')) return resolveImage(src, 1400)
  const blob = await dataUrlToBlob(src)
  const ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')
  const path = `${folder}/${crypto.randomUUID()}.${ext}`
  check(await supabase.storage.from(bucket).upload(path, blob, { contentType: blob.type, upsert: false }))
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
}

// ─── Brands ─────────────────────────────────────────────────────────────────
export async function updateBrand(brand, patch) {
  const row = brandPatchToRow(patch)
  if (row.logo_url) row.logo_url = await persistImage(row.logo_url, 'brand-assets', brand.uuid)
  check(await supabase.from('brands').update(row).eq('id', brand.uuid))
}

// Applications go through a server-side function: it sets status = pending,
// links the row to the signed-in user and rejects duplicates.
export async function submitBrandApplication(form) {
  const logo = form.logoFile ? await persistImage(form.logoFile, 'brand-assets', 'applications') : null
  // the brand's own cover photo (no stock image is ever substituted)
  const cover = form.coverFile ? await persistImage(form.coverFile, 'brand-assets', 'applications') : null
  const row = check(
    await supabase.rpc('submit_brand_application', {
      p: {
        name: form.name.trim(),
        description: form.description.trim(),
        category: form.category,
        city: form.city || '',
        campaign_image: cover,
        logo_url: logo,
        contact_name: form.contactName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        whatsapp: form.whatsapp.trim(), // normalised and validated again by the database
        google_review_url: (form.googleReviewUrl || '').trim(), // optional; validated again by the database
        website: form.website || '',
      },
    }),
  )
  return row.slug
}

// Admin decision: approved | rejected | pending. Approval also grants the applicant brand access.
export async function reviewApplication(brand, decision, note) {
  check(await supabase.rpc('review_brand_application', { p_brand: brand.uuid, p_decision: decision, p_note: note || null }))
}

// ─── Products ───────────────────────────────────────────────────────────────
const isUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v ?? '')

/**
 * Writes colour variants and all images for a product.
 * Variants keep their database ids (order lines reference them); removed variants are deleted.
 * Images are rewritten: shared ones (no variant) first, then each variant's own set.
 */
async function writeMedia(productUuid, brandUuid, { sharedImages = [], variants = [] }) {
  const existing = check(await supabase.from('product_variants').select('id').eq('product_id', productUuid))
  const keep = new Set(variants.filter((v) => isUuid(v.id)).map((v) => v.id))
  const removed = existing.map((r) => r.id).filter((id) => !keep.has(id))
  if (removed.length) check(await supabase.from('product_variants').delete().in('id', removed))

  const variantIds = []
  for (const [position, v] of variants.entries()) {
    const row = { product_id: productUuid, color_key: v.colorKey, name: v.name.trim(), hex: v.hex, stock: Number(v.stock) || 0, position }
    if (isUuid(v.id) && keep.has(v.id)) {
      check(await supabase.from('product_variants').update(row).eq('id', v.id))
      variantIds.push(v.id)
    } else {
      variantIds.push(check(await supabase.from('product_variants').insert(row).select('id').single()).id)
    }
  }

  check(await supabase.from('product_images').delete().eq('product_id', productUuid))
  const folder = `${brandUuid}/${productUuid}`
  const rows = []
  for (const [position, im] of sharedImages.entries()) {
    rows.push({ product_id: productUuid, variant_id: null, url: await persistImage(im.src, 'product-images', folder), kind: im.kind, alt: im.alt, position })
  }
  for (const [vi, v] of variants.entries()) {
    for (const [position, im] of (v.images ?? []).entries()) {
      rows.push({ product_id: productUuid, variant_id: variantIds[vi], url: await persistImage(im.src, 'product-images', folder), kind: im.kind, alt: im.alt || `${v.name}`, position })
    }
  }
  if (rows.length) check(await supabase.from('product_images').insert(rows))
}

const mediaOf = (p) => ({
  variants: p.variants ?? [],
  // products with variants keep only extra shared images; legacy products keep their images
  sharedImages: p.variants?.length ? p.sharedImages ?? [] : p.images ?? [],
})

export async function insertProduct(product, brandUuid) {
  const row = { ...productToRow(product), slug: product.id, brand_id: brandUuid, is_new: true }
  const created = check(await supabase.from('products').insert(row).select('id').single())
  await writeMedia(created.id, brandUuid, mediaOf(product))
}

export async function updateProduct(product, patch) {
  const row = productToRow(patch)
  // with variants, stock and colours are derived from them by a database trigger
  if (patch.variants?.length) {
    delete row.stock
    delete row.colors
  }
  if (Object.keys(row).length) check(await supabase.from('products').update(row).eq('id', product.uuid))
  if (patch.images || patch.variants) await writeMedia(product.uuid, product.brandUuid, mediaOf({ ...product, ...patch }))
}

export async function updateVariantStock(variantId, stock) {
  check(await supabase.from('product_variants').update({ stock: Math.max(0, stock) }).eq('id', variantId))
}

export async function deleteProduct(product) {
  check(await supabase.from('products').delete().eq('id', product.uuid))
}

// ─── Orders ─────────────────────────────────────────────────────────────────
// Online checkout is retired (place_order is no longer executable by customers); orders
// are sent to each brand on WhatsApp. Past orders are still read and managed below.
export async function setOrderStatus(order, status) {
  check(await supabase.from('orders').update({ status: toDbStatus(status) }).eq('id', order.uuid))
}

export async function setBrandFulfillment(orderUuid, brandUuid, status) {
  check(await supabase.rpc('set_brand_fulfillment', { p_order: orderUuid, p_brand: brandUuid, p_status: toDbStatus(status) }))
}

// ─── Profiles & settings ────────────────────────────────────────────────────
export async function fetchProfile(userId) {
  const [profile, memberships] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle().then(check),
    supabase.from('brand_members').select('brand_id, role').eq('user_id', userId).then(check),
  ])
  return { profile, memberships }
}

export async function updateProfile(userId, patch) {
  check(await supabase.from('profiles').update(patch).eq('id', userId))
}

export async function updateSettings(patch) {
  check(await supabase.from('marketplace_settings').update(patch).eq('id', true))
}

// ─── Outfit matching ────────────────────────────────────────────────────────
/** Engine configuration (weights, thresholds, category roles, curated rules) in one call. */
export async function fetchRecommendationConfig() {
  return check(await supabase.rpc('recommendation_config'))
}

export const CANDIDATES_PER_CATEGORY = 40
const KEY = /^[a-z0-9_-]{1,40}$/

/** Keeps only safe keys with finite numbers in [0, 1] (scores already weighted). */
const cleanScores = (obj) =>
  Object.fromEntries(Object.entries(obj ?? {}).filter(([k, v]) => KEY.test(k) && Number.isFinite(v) && v >= 0 && v <= 1).slice(0, 60))

/**
 * Purchasable products of one brand in the given categories — the only rows a product page
 * needs to rank outfit partners ("Complete your fit" is same-brand only). recommendation_candidates() fills a quota per category (so one
 * popular category can't crowd out the rest) with the products the engine's own colour
 * and style scores rate highest. RLS still decides visibility.
 */
export async function fetchRecommendationCandidates(brandUuid, categories, priorities = {}, perCategory = CANDIDATES_PER_CATEGORY) {
  // "Complete your fit" only ever recommends the viewed product's own brand
  if (typeof brandUuid !== 'string' || !/^[0-9a-f-]{36}$/i.test(brandUuid)) throw new Error('Missing brand for recommendation candidates')
  const cats = [...new Set(categories)].filter((c) => typeof c === 'string' && KEY.test(c)).slice(0, 30)
  if (!cats.length) return []
  const n = Math.max(1, Math.min(100, Math.floor(Number(perCategory)) || CANDIDATES_PER_CATEGORY))
  const rows = check(
    await supabase
      .rpc('recommendation_candidates', {
        p_brand: brandUuid,
        p_categories: cats,
        p_color_scores: cleanScores(priorities.colors),
        p_style_scores: cleanScores(priorities.styles),
        p_per_category: n,
      })
      .select('*, product_images(*), product_variants(*)'),
  )
  return rows.map((r) => rowToProduct(r, lastIndexes.slugByBrandUuid))
}

export async function updateCategoryRole(id, role, accessoryGroup) {
  check(await supabase.from('categories').update({ role: role || null, accessory_group: accessoryGroup || null }).eq('id', id))
}

// Curated rules (RLS: admins only — the database rejects anyone else)
export async function upsertColorPair(a, b, score) {
  const [color_a, color_b] = [a, b].sort()
  const data = check(await supabase.from('color_pairs').upsert({ color_a, color_b, score }, { onConflict: 'color_a,color_b' }).select())
  if (!data?.length) throw new Error('Not allowed')
}

export async function deleteColorPair(a, b) {
  const [color_a, color_b] = [a, b].sort()
  const data = check(await supabase.from('color_pairs').delete().eq('color_a', color_a).eq('color_b', color_b).select())
  if (!data?.length) throw new Error('Not allowed')
}

/** Style affinity is symmetric; both directions are stored, so both are written. */
export async function upsertStyleAffinity(a, b, score) {
  const rows = a === b ? [{ style_a: a, style_b: b, score }] : [{ style_a: a, style_b: b, score }, { style_a: b, style_b: a, score }]
  const data = check(await supabase.from('style_affinity').upsert(rows, { onConflict: 'style_a,style_b' }).select())
  if (!data?.length) throw new Error('Not allowed')
}

// ─── Accounts and admin-assisted password reset ─────────────────────────────

/** Calls an Edge Function and surfaces its own error message (they are written for people). */
async function invokeFn(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body })
  if (error) {
    const payload = await error.context?.json?.().catch(() => null)
    throw new Error(payload?.error ?? error.message)
  }
  return data
}

/** Every account, for admins (profiles RLS lets admins read all rows). */
export async function fetchAccounts() {
  return check(await supabase.from('profiles').select('id, full_name, username, email, role, created_at').order('created_at', { ascending: true }))
}

export async function setAccountUsername(userId, username) {
  check(await supabase.from('profiles').update({ username: username || null }).eq('id', userId))
}

/** Admins: a one-time reset code for a non-admin account (shown once, never stored in clear). */
export const issueResetCode = (userId) => invokeFn('password-reset', { action: 'issue', userId })

/** Anyone: set a new password with username + reset code. */
export const redeemResetCode = ({ username, code, password }) => invokeFn('password-reset', { action: 'redeem', username, code, password })

export async function fetchAuditEntries(limit = 30) {
  return check(await supabase.rpc('admin_audit_entries', { p_limit: limit }))
}
