import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  clearPersisted,
  loadCart,
  loadMarketplace,
  saveCart,
  saveMarketplace,
  seedMarketplace,
} from '../services/repository.js'
import * as api from '../services/supabaseApi.js'
import { isSupabase } from '../lib/supabase.js'
import { useAuth } from './AuthContext.jsx'
import { slugify } from '../lib/format.js'
import { t } from '../i18n/core.js'
import { translateError } from '../i18n/errors.js'
import { buildConfig } from '../lib/matching/config.js'
import { addedQty, buildCartLines, stockOf } from '../lib/cart.js'
import { normalizeWhatsApp } from '../lib/whatsapp.js'
import { normalizeGoogleReviewUrl } from '../lib/googleReview.js'

const StoreContext = createContext(null)
const EMPTY = { brands: [], products: [], orders: [] }

/**
 * App state + actions.
 * Demo mode: seeded mock data persisted to localStorage.
 * Supabase mode: data is loaded for the signed-in user (RLS decides what they see);
 * every action updates local state first for an instant UI, then writes to Supabase
 * and reloads. The bag always lives in localStorage.
 */
export function StoreProvider({ children }) {
  const auth = useAuth()
  const [market, setMarket] = useState(() => (isSupabase ? EMPTY : loadMarketplace()))
  const [ready, setReady] = useState(!isSupabase)
  const [brandOrders, setBrandOrders] = useState({})
  const [cart, setCart] = useState(loadCart)
  const [toast, setToast] = useState(null)
  const toastTimer = useRef()

  useEffect(() => {
    if (!isSupabase) saveMarketplace(market)
  }, [market])
  useEffect(() => {
    saveCart(cart)
  }, [cart])

  const notify = useCallback((message, tone = 'default') => {
    clearTimeout(toastTimer.current)
    setToast({ message, tone, id: Date.now() })
    toastTimer.current = setTimeout(() => setToast(null), 3200)
  }, [])

  // ─── loading (Supabase) ───────────────────────────────────────
  // Only the newest load may land: a slow response for the previous account must never
  // overwrite the catalogue of the account that is signed in now.
  const loadSeq = useRef(0)
  const refresh = useCallback(async () => {
    if (!isSupabase) return
    const seq = ++loadSeq.current
    try {
      const data = await api.fetchMarketplace()
      if (seq === loadSeq.current) setMarket(data)
    } catch (e) {
      if (seq === loadSeq.current) notify(t('toast.loadFailed', { msg: translateError(e.message) }), 'error')
    } finally {
      if (seq === loadSeq.current) setReady(true)
    }
  }, [notify])

  const userId = auth.user?.id
  // a different account (or signing out) starts from an empty catalogue: what one account
  // could see (e.g. a brand owner's hidden products, or other brands) never shows for the next
  const shownFor = useRef(userId)
  useEffect(() => {
    if (!isSupabase || auth.loading) return
    if (shownFor.current !== userId) {
      shownFor.current = userId
      setMarket(EMPTY)
      setBrandOrders({})
      setReady(false)
    }
    refresh()
  }, [auth.loading, userId, refresh])

  // ─── outfit-matching configuration (database in Supabase mode, defaults in demo) ──
  const [recConfigRow, setRecConfigRow] = useState(null)
  const reloadRecommendationConfig = useCallback(async () => {
    if (!isSupabase) return
    try {
      setRecConfigRow(await api.fetchRecommendationConfig())
    } catch (e) {
      // recommendations keep working on the shipped defaults
      console.warn('[recommendations] config unavailable, using defaults:', e.message)
    }
  }, [])
  useEffect(() => { reloadRecommendationConfig() }, [reloadRecommendationConfig])
  const recommendationConfig = useMemo(() => buildConfig(recConfigRow), [recConfigRow])

  // Run a remote write; report errors and re-sync either way.
  const sync = useCallback(
    async (fn, { rethrow = false } = {}) => {
      if (!isSupabase) return true
      try {
        await fn()
        await refresh()
        return true
      } catch (e) {
        notify(translateError(e.message), 'error')
        await refresh()
        if (rethrow) throw e
        return false
      }
    },
    [refresh, notify],
  )

  const { brands, products, orders } = market

  // ─── selectors ────────────────────────────────────────────────
  const brandById = useMemo(() => Object.fromEntries(brands.map((b) => [b.id, b])), [brands])
  const productById = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p])), [products])
  const publicBrands = useMemo(() => brands.filter((b) => b.status === 'approved'), [brands])
  const publicProducts = useMemo(
    () => products.filter((p) => p.status === 'active' && brandById[p.brandId]?.status === 'approved'),
    [products, brandById],
  )

  // ─── brand actions ────────────────────────────────────────────
  const patchBrand = useCallback(
    (id, patch) => {
      const brand = brands.find((b) => b.id === id)
      setMarket((m) => ({ ...m, brands: m.brands.map((b) => (b.id === id ? { ...b, ...patch } : b)) }))
      return sync(() => api.updateBrand(brand, patch))
    },
    [brands, sync],
  )

  // approved / rejected / pending go through the review function (which also links the
  // applicant on approval); suspending is a plain admin update.
  const setBrandStatus = useCallback(
    async (id, status, note) => {
      const brand = brands.find((b) => b.id === id)
      setMarket((m) => ({ ...m, brands: m.brands.map((b) => (b.id === id ? { ...b, status, reviewNote: note ?? b.reviewNote } : b)) }))
      const ok =
        status === 'suspended'
          ? await sync(() => api.updateBrand(brand, { status }))
          : await sync(() => api.reviewApplication(brand, status, note))
      if (ok) notify(t(`toast.brand.${status}`, { name: brand?.name }))
      return ok
    },
    [brands, sync, notify],
  )

  const submitApplication = useCallback(
    async (form) => {
      let id = slugify(form.name) || `brand-${Date.now()}`
      if (brands.some((b) => b.id === id) || isSupabase) id = `${id}-${Date.now().toString(36).slice(-4)}`
      if (isSupabase) {
        let slug = id
        await sync(async () => { slug = await api.submitBrandApplication(form) }, { rethrow: true })
        return slug
      }
      const brand = {
        id,
        name: form.name.toUpperCase(),
        tagline: form.category,
        category: form.category,
        style: 'contemporary',
        description: form.description,
        city: form.city || 'Cairo',
        founded: new Date().getFullYear(),
        campaign: form.coverFile || null,
        campaignAlt: `${form.name} application image`,
        logoUpload: form.logoFile || undefined,
        accent: '#e6ddd0',
        wordmark: { stretch: 100, weight: 700, tracking: '0.12em' },
        status: 'pending',
        appliedBy: 'demo-user',
        submittedAt: new Date().toISOString(),
        contactName: form.contactName,
        email: form.email,
        phone: form.phone,
        whatsapp: normalizeWhatsApp(form.whatsapp),
        googleReviewUrl: normalizeGoogleReviewUrl(form.googleReviewUrl),
        website: form.website,
        joinedAt: new Date().toISOString().slice(0, 10),
      }
      setMarket((m) => ({ ...m, brands: [brand, ...m.brands] }))
      return id
    },
    [brands, sync, auth.user],
  )

  // ─── product actions ──────────────────────────────────────────
  const addProduct = useCallback(
    async (data) => {
      const product = {
        audience: 'unisex',
        status: 'active',
        popularity: 40,
        isNew: true,
        tags: [],
        details: [],
        createdAt: new Date().toISOString().slice(0, 10),
        stage: '#e2dcd2',
        ...data,
        id: `${data.brandId}-${slugify(data.name)}-${Date.now().toString(36).slice(-4)}`,
      }
      setMarket((m) => ({ ...m, products: [product, ...m.products] }))
      const brandUuid = brands.find((b) => b.id === data.brandId)?.uuid
      await sync(() => api.insertProduct(product, brandUuid), { rethrow: true })
      return product.id
    },
    [brands, sync],
  )

  const updateProduct = useCallback(
    (id, patch) => {
      const product = products.find((p) => p.id === id)
      setMarket((m) => ({ ...m, products: m.products.map((p) => (p.id === id ? { ...p, ...patch } : p)) }))
      return sync(() => api.updateProduct(product, patch))
    },
    [products, sync],
  )

  const deleteProduct = useCallback(
    (id) => {
      const product = products.find((p) => p.id === id)
      setMarket((m) => ({ ...m, products: m.products.filter((p) => p.id !== id) }))
      setCart((c) => c.filter((i) => i.productId !== id))
      return sync(() => api.deleteProduct(product))
    },
    [products, sync],
  )

  const updateVariantStock = useCallback(
    (productId, variantId, stock) => {
      const next = Math.max(0, stock)
      setMarket((m) => ({
        ...m,
        products: m.products.map((p) => {
          if (p.id !== productId) return p
          const variants = p.variants.map((v) => (v.id === variantId ? { ...v, stock: next } : v))
          return { ...p, variants, stock: variants.reduce((s, v) => s + v.stock, 0) }
        }),
      }))
      return sync(() => api.updateVariantStock(variantId, next))
    },
    [sync],
  )

  // ─── orders ───────────────────────────────────────────────────
  // Customers no longer place orders on LOOKR (they send them to each brand on WhatsApp
  // from the bag). Past orders stay readable and manageable in the dashboards.
  const setOrderStatus = useCallback(
    (id, status) => {
      const order = orders.find((o) => o.id === id)
      setMarket((m) => ({ ...m, orders: m.orders.map((o) => (o.id === id ? { ...o, status } : o)) }))
      return sync(() => api.setOrderStatus(order, status))
    },
    [orders, sync],
  )

  // Brand dashboard orders: only that brand's lines (RPC in Supabase mode)
  const loadBrandOrders = useCallback(
    async (brandId) => {
      const brand = brands.find((b) => b.id === brandId)
      if (!isSupabase || !brand) return
      try {
        const list = await api.fetchBrandOrders(brand.uuid)
        setBrandOrders((s) => ({ ...s, [brandId]: list }))
      } catch (e) {
        notify(translateError(e.message), 'error')
      }
    },
    [brands, notify],
  )

  const setBrandFulfillment = useCallback(
    async (orderId, brandId, fulfillment) => {
      const patchItems = (o) =>
        o.id === orderId ? { ...o, items: o.items.map((i) => (i.brandId === brandId ? { ...i, fulfillment } : i)) } : o
      setMarket((m) => ({ ...m, orders: m.orders.map(patchItems) }))
      if (!isSupabase) return true
      setBrandOrders((s) => ({ ...s, [brandId]: (s[brandId] ?? []).map(patchItems) }))
      const order = (brandOrders[brandId] ?? []).find((o) => o.id === orderId) ?? orders.find((o) => o.id === orderId)
      const brand = brands.find((b) => b.id === brandId)
      const ok = await sync(() => api.setBrandFulfillment(order.uuid, brand.uuid, fulfillment))
      loadBrandOrders(brandId)
      return ok
    },
    [brandOrders, orders, brands, sync, loadBrandOrders],
  )

  const resetDemo = useCallback(() => {
    if (isSupabase) return refresh()
    clearPersisted()
    setMarket(seedMarketplace())
    setCart([])
    notify(t('toast.demoReset'))
  }, [notify, refresh])

  // ─── cart ─────────────────────────────────────────────────────
  // Adding never takes a line above what is in stock for that product/colour (or 10).
  const addToCart = useCallback((productId, { size, color, variantId = null, qty = 1 }) => {
    const key = `${productId}__${size}__${variantId ?? color}`
    const product = productById[productId]
    const variant = variantId ? product?.variants?.find((v) => v.id === variantId) : null
    const stock = product ? stockOf(product, variant) : undefined
    setCart((c) => {
      const existing = c.find((i) => i.key === key)
      if (existing) return c.map((i) => (i.key === key ? { ...i, qty: addedQty(i.qty, qty, stock) || i.qty } : i))
      const first = addedQty(0, qty, stock)
      return first > 0 ? [...c, { key, productId, size, color, variantId, qty: first }] : c
    })
  }, [productById])

  const updateQty = useCallback((key, qty) => {
    setCart((c) => (qty <= 0 ? c.filter((i) => i.key !== key) : c.map((i) => (i.key === key ? { ...i, qty: Math.min(10, qty) } : i))))
  }, [])

  const removeFromCart = useCallback((key) => setCart((c) => c.filter((i) => i.key !== key)), [])

  // Bag lines resolved against the live catalogue (see lib/cart.js)
  const cartLines = useMemo(
    () => buildCartLines(cart, productById, brandById),
    [cart, productById, brandById],
  )
  const cartCount = cartLines.reduce((s, i) => s + i.qty, 0)
  const cartSubtotal = cartLines.reduce((s, i) => s + i.qty * i.product.price, 0)

  const value = {
    mode: isSupabase ? 'supabase' : 'demo',
    ready,
    refresh,
    recommendationConfig,
    recommendationConfigRow: recConfigRow,
    reloadRecommendationConfig,
    brands,
    products,
    orders,
    brandById,
    productById,
    publicBrands,
    publicProducts,
    patchBrand,
    setBrandStatus,
    submitApplication,
    addProduct,
    updateProduct,
    updateVariantStock,
    deleteProduct,
    setOrderStatus,
    brandOrders,
    loadBrandOrders,
    setBrandFulfillment,
    resetDemo,
    cartLines,
    cartCount,
    cartSubtotal,
    addToCart,
    updateQty,
    removeFromCart,
    toast,
    notify,
  }

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside <StoreProvider>')
  return ctx
}
