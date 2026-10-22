import { t } from '../i18n/core.js'

export const SORTS = [
  { id: 'featured', get label() { return t('sort.featured') } },
  { id: 'newest', get label() { return t('sort.newest') } },
  { id: 'popular', get label() { return t('sort.popular') } },
  { id: 'price-asc', get label() { return t('sort.priceAsc') } },
  { id: 'price-desc', get label() { return t('sort.priceDesc') } },
]

export function sortProducts(list, sort) {
  const l = [...list]
  switch (sort) {
    case 'newest':
      return l.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    case 'popular':
      return l.sort((a, b) => b.popularity - a.popularity)
    case 'price-asc':
      return l.sort((a, b) => a.price - b.price)
    case 'price-desc':
      return l.sort((a, b) => b.price - a.price)
    default:
      // featured: in-stock first, then new, then popularity
      return l.sort((a, b) => (b.stock > 0) - (a.stock > 0) || b.isNew - a.isNew || b.popularity - a.popularity)
  }
}

export const matchesSearch = (p, brand, term) =>
  !term ||
  `${p.name} ${brand?.name ?? ''} ${p.category} ${p.colors.join(' ')} ${p.tags.join(' ')} ${p.style}`
    .toLowerCase()
    .includes(term.toLowerCase())
