// Data access layer.
// Today it seeds from local mock data and persists to localStorage.
// To move to Supabase, replace these functions with queries, e.g.
//   loadMarketplace → Promise.all([supabase.from('brands').select(), supabase.from('products').select(), ...])
//   saveMarketplace → per-mutation upserts in the store actions instead of a snapshot
// Components only talk to the store, never to this file directly.

import { SEED_BRANDS } from '../data/brands.js'
import { SEED_PRODUCTS } from '../data/products.js'
import { SEED_ORDERS } from '../data/orders.js'

const MARKET_KEY = 'lookr.marketplace.v1'
const CART_KEY = 'lookr.cart.v1'

const read = (key) => {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    // Quota exceeded (large uploaded images) or storage blocked — keep working in memory.
    return false
  }
}

export const seedMarketplace = () => ({
  brands: structuredClone(SEED_BRANDS),
  products: structuredClone(SEED_PRODUCTS),
  orders: structuredClone(SEED_ORDERS),
})

export function loadMarketplace() {
  const saved = read(MARKET_KEY)
  if (saved?.brands && saved?.products && saved?.orders) return saved
  return seedMarketplace()
}

export const saveMarketplace = (state) => write(MARKET_KEY, state)

export const loadCart = () => {
  const saved = read(CART_KEY)
  return Array.isArray(saved) ? saved : []
}

export const saveCart = (items) => write(CART_KEY, items)

export const clearPersisted = () => {
  try {
    localStorage.removeItem(MARKET_KEY)
    localStorage.removeItem(CART_KEY)
  } catch {
    /* ignore */
  }
}
