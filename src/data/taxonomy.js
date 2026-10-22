import { t } from '../i18n/core.js'

export const CATEGORIES = [
  { id: 'tshirts', label: 'T-shirts', singular: 'T-shirt' },
  { id: 'shirts', label: 'Shirts', singular: 'shirt' },
  { id: 'trousers', label: 'Trousers', singular: 'trousers' },
  { id: 'jeans', label: 'Jeans', singular: 'jeans' },
  { id: 'jackets', label: 'Jackets', singular: 'jacket' },
  { id: 'knitwear', label: 'Knitwear', singular: 'knit' },
  { id: 'shoes', label: 'Shoes', singular: 'shoes' },
  { id: 'accessories', label: 'Accessories', singular: 'accessory' },
]

// family drives colour-compatibility scoring in the recommendation engine
export const COLORS = {
  black: { label: 'Black', hex: '#141414', family: 'dark-neutral' },
  charcoal: { label: 'Charcoal', hex: '#3b3b3a', family: 'dark-neutral' },
  grey: { label: 'Grey', hex: '#9a9893', family: 'neutral' },
  white: { label: 'White', hex: '#f7f6f2', family: 'light-neutral' },
  'off-white': { label: 'Off-white', hex: '#ece6da', family: 'light-neutral' },
  cream: { label: 'Cream', hex: '#e6dcc7', family: 'light-neutral' },
  beige: { label: 'Beige', hex: '#cbb895', family: 'warm-neutral' },
  camel: { label: 'Camel', hex: '#a9805a', family: 'warm-neutral' },
  brown: { label: 'Brown', hex: '#6e4b33', family: 'earth' },
  rust: { label: 'Rust', hex: '#9c4a2a', family: 'earth' },
  olive: { label: 'Olive', hex: '#5f6142', family: 'earth' },
  navy: { label: 'Navy', hex: '#1f2a44', family: 'cool' },
  indigo: { label: 'Indigo', hex: '#2e3d5c', family: 'denim' },
  'light-blue': { label: 'Light blue', hex: '#a9bfd4', family: 'denim' },
}

export const STYLES = {
  'minimal-streetwear': 'Minimal Streetwear',
  streetwear: 'Streetwear',
  contemporary: 'Contemporary Essentials',
  experimental: 'Experimental',
  utility: 'Urban Utility',
  minimal: 'Modern Minimalism',
}

// Labels are translated; the English values above stay as the source of truth for data.
const tr = (key, fallback) => {
  const v = t(key)
  return v === key ? fallback : v
}
export const categoryLabel = (id) => tr(`taxonomy.category.${id}`, CATEGORIES.find((c) => c.id === id)?.label ?? id)
export const categorySingular = (id) => tr(`taxonomy.categorySingular.${id}`, CATEGORIES.find((c) => c.id === id)?.singular ?? id)
export const colorLabel = (key) => tr(`taxonomy.color.${key}`, COLORS[key]?.label ?? key)
export const colorHex = (key) => COLORS[key]?.hex ?? '#999'
export const styleLabel = (key) => tr(`taxonomy.style.${key}`, STYLES[key] ?? key)
export const statusLabel = (status) => tr(`status.${status}`, status)
export const brandCategoryLabel = (c) => tr(`brandCategory.${c}`, c)

/** Colour shown for an order/cart line: the variant's own name, or the translated palette colour. */
export const lineColor = (item) => ({
  name: item.variantId && item.colorName ? item.colorName : colorLabel(item.color),
  hex: item.colorHex || colorHex(item.color),
})
