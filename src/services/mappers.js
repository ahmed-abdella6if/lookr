// Database rows ⇄ the shapes the UI already uses.
// The UI keys brands and products by their slug (`id`) and keeps the database
// uuid alongside (`uuid`) for writes.

const day = (ts) => (ts ? String(ts).slice(0, 10) : '')
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)

export const rowToBrand = (r) => ({
  id: r.slug,
  uuid: r.id,
  name: r.name,
  tagline: r.tagline ?? '',
  category: r.category ?? '',
  style: r.style ?? 'contemporary',
  description: r.description,
  city: r.city ?? '',
  founded: r.founded,
  campaign: r.campaign_image || null, // no stock fallback: <Img> shows a neutral placeholder
  campaignAlt: r.campaign_alt ?? `${r.name} campaign image`,
  logoUpload: r.logo_url || undefined,
  accent: r.accent ?? '#e6ddd0',
  wordmark: r.wordmark ?? { stretch: 100, weight: 700, tracking: '0.1em' },
  status: r.status,
  contactName: r.contact_name,
  email: r.email,
  phone: r.phone ?? '',
  whatsapp: r.whatsapp ?? null, // digits only (wa.me format); null = not configured
  googleReviewUrl: r.google_review_url ?? null, // the brand's own Google Maps review link; null = no button
  website: r.website ?? '',
  joinedAt: day(r.created_at),
  submittedAt: r.created_at,
  appliedBy: r.applied_by ?? null,
  applicant: r.applicant ? { name: r.applicant.full_name, email: r.applicant.email } : null,
  reviewNote: r.review_note ?? '',
  reviewedAt: r.reviewed_at ?? null,
})

export const brandPatchToRow = (p) => {
  const map = {
    name: 'name', tagline: 'tagline', description: 'description', status: 'status',
    logoUpload: 'logo_url', campaign: 'campaign_image', city: 'city', website: 'website',
    whatsapp: 'whatsapp', googleReviewUrl: 'google_review_url',
  }
  const row = {}
  for (const [k, v] of Object.entries(p)) if (map[k]) row[map[k]] = v ?? null
  return row
}

const toImage = (im) => ({ id: im.id, src: im.url, kind: im.kind, alt: im.alt })

export const rowToProduct = (r, slugByBrandUuid) => {
  const imgs = [...(r.product_images ?? [])].sort((a, b) => a.position - b.position)
  const shared = imgs.filter((im) => !im.variant_id).map(toImage)
  const variants = [...(r.product_variants ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((v) => ({
      id: v.id,
      name: v.name,
      hex: v.hex,
      colorKey: v.color_key,
      stock: v.stock,
      images: imgs.filter((im) => im.variant_id === v.id).map(toImage),
    }))
  return {
  id: r.slug,
  uuid: r.id,
  brandId: slugByBrandUuid[r.brand_id],
  brandUuid: r.brand_id,
  name: r.name,
  price: Number(r.price),
  category: r.category_id,
  style: r.style,
  colors: r.colors,
  sizes: r.sizes,
  stock: r.stock,
  fit: r.fit ?? undefined,
  tags: r.tags ?? [],
  audience: r.audience,
  isNew: r.is_new,
  popularity: r.popularity,
  status: r.status,
  description: r.description,
  material: r.material ?? '',
  details: r.details ?? [],
  stage: r.stage_color ?? '#e2dcd2',
  createdAt: day(r.created_at),
  // `images` stays the default display set (first colour + shared) so cards, cart and
  // recommendations keep working; `variants[].images` drive the colour switcher.
  images: variants.length ? [...(variants[0].images ?? []), ...shared] : shared,
  sharedImages: shared,
  variants,
  }
}

export const productToRow = (p) => {
  const row = {}
  const map = {
    name: 'name', price: 'price', category: 'category_id', style: 'style', colors: 'colors', sizes: 'sizes',
    stock: 'stock', fit: 'fit', tags: 'tags', status: 'status', description: 'description',
    material: 'material', details: 'details', isNew: 'is_new', stage: 'stage_color',
  }
  for (const [k, v] of Object.entries(p)) if (map[k] && v !== undefined) row[map[k]] = v
  return row
}

const lineFromItem = (i, slugByProductUuid, slugByBrandUuid) => ({
  itemId: i.id,
  productId: slugByProductUuid[i.product_id] ?? null,
  brandId: slugByBrandUuid[i.brand_id] ?? i.brand_id,
  brandUuid: i.brand_id,
  name: i.name,
  price: Number(i.price),
  image: i.image,
  size: i.size,
  color: i.color,
  colorName: i.color_name ?? null,
  colorHex: i.color_hex ?? null,
  variantId: i.variant_id ?? null,
  qty: i.qty,
  fulfillment: cap(i.fulfillment),
})

export const rowToOrder = (r, slugByProductUuid, slugByBrandUuid) => ({
  id: r.order_number,
  uuid: r.id,
  customerId: r.customer_id,
  date: day(r.created_at),
  status: cap(r.status),
  shipping: Number(r.shipping ?? 0),
  customer: { name: r.customer_name, email: r.email, phone: r.phone, address: r.address, city: r.city },
  items: (r.order_items ?? []).map((i) => lineFromItem(i, slugByProductUuid, slugByBrandUuid)),
})

// brand_order_lines() rows → orders containing only that brand's lines
export const brandLinesToOrders = (rows, slugByProductUuid, slugByBrandUuid, brandUuid) => {
  const byOrder = new Map()
  for (const r of rows) {
    if (!byOrder.has(r.order_id)) {
      byOrder.set(r.order_id, {
        id: r.order_number,
        uuid: r.order_id,
        date: day(r.order_date),
        status: cap(r.order_status),
        customer: { name: r.customer_name, phone: r.phone, address: r.address, city: r.city },
        items: [],
      })
    }
    byOrder.get(r.order_id).items.push(
      lineFromItem({ ...r, id: r.item_id, brand_id: brandUuid }, slugByProductUuid, slugByBrandUuid),
    )
  }
  return [...byOrder.values()]
}

export const toDbStatus = (s) => String(s).toLowerCase()
