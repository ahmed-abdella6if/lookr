// Add Product starts empty (no preselected business values, no sample image);
// Edit Product keeps the existing values and real images; brands without a cover get no stock photo.
import { describe, expect, it } from 'vitest'
import { AVAILABLE_STOCK, emptyProduct, fromFormState, stockFor, toFormState } from '../src/pages/brand/ProductForm.jsx'
import { rowToBrand } from '../src/services/mappers.js'

describe('Add Product defaults', () => {
  it('every business field starts empty', () => {
    expect(emptyProduct()).toEqual({
      name: '', price: '', description: '', category: '', colors: [], sizes: [], style: '', fit: '',
      stock: '', available: '', material: '', imageSrc: '', imageKind: '', variants: [],
    })
  })
  it('ignores the brand: no style is inherited silently', () => {
    expect(emptyProduct({ style: 'minimal' }).style).toBe('')
  })
  it('nothing is chosen for the owner: no fit, no availability', () => {
    const f = { ...emptyProduct(), name: 'Tee', price: '900', description: 'x', category: 'tshirts', style: 'minimal', colors: ['black'], sizes: ['M'], available: 'yes', imageSrc: 'https://example.test/own.jpg', imageKind: 'model' }
    const out = fromFormState(f)
    expect(out.fit).toBeNull()
    expect(out.tags).toEqual([])
    expect(out.images[0].src).toBe('https://example.test/own.jpg')
  })
})

describe('Available / Sold out instead of a stock number', () => {
  it('available is saved as in stock, sold out as zero', () => {
    expect(stockFor('yes', '')).toBe(AVAILABLE_STOCK)
    expect(stockFor('no', 40)).toBe(0)
  })
  it('an existing stock count is kept while the piece stays available', () => {
    expect(stockFor('yes', 7)).toBe(7)
  })
  it('each colour is saved with its own availability', () => {
    const f = { ...emptyProduct(), name: 'Tee', price: '900', description: 'x', category: 'tshirts', style: 'minimal', fit: 'boxy', sizes: ['M'], material: 'Cotton',
      variants: [
        { id: 'a', colorKey: 'black', name: 'Black', hex: '#111', stock: '', available: 'yes', images: [{ src: 'https://cdn.test/a.jpg', kind: 'detail', alt: '' }] },
        { id: 'b', colorKey: 'white', name: 'White', hex: '#fff', stock: '', available: 'no', images: [{ src: 'https://cdn.test/b.jpg', kind: 'detail', alt: '' }] },
      ] }
    const out = fromFormState(f)
    expect(out.variants.map((v) => [v.colorKey, v.stock])).toEqual([['black', AVAILABLE_STOCK], ['white', 0]])
    expect(out.variants.some((v) => 'available' in v)).toBe(false) // form-only field, never saved
    expect(out.stock).toBe(AVAILABLE_STOCK)
  })
  it('editing shows what is in stock as Available and the rest as Sold out', () => {
    const f = toFormState({ name: 'x', price: 1, description: 'x', category: 'tshirts', colors: ['black'], sizes: ['M'], style: 'minimal', stock: 0, images: [],
      variants: [{ id: 'a', colorKey: 'black', name: 'Black', hex: '#111', stock: 3, images: [] }, { id: 'b', colorKey: 'white', name: 'White', hex: '#fff', stock: 0, images: [] }] })
    expect(f.variants.map((v) => v.available)).toEqual(['yes', 'no'])
  })
})

describe('Edit Product keeps what the owner saved', () => {
  const existing = {
    name: 'Cargo', price: 1850, description: 'Relaxed cargo', category: 'trousers', colors: ['beige'], sizes: ['30', '32'],
    style: 'street', fit: 'relaxed', stock: 9, material: 'Cotton', variants: [],
    images: [{ src: 'https://cdn.test/real-1.jpg', kind: 'model', alt: 'a' }, { src: 'https://cdn.test/real-2.jpg', kind: 'detail', alt: 'b' }],
  }
  it('loads every value and the real images unchanged', () => {
    const f = toFormState(existing)
    expect(f).toMatchObject({ category: 'trousers', style: 'street', fit: 'relaxed', stock: 9, imageSrc: 'https://cdn.test/real-1.jpg' })
  })
  it('saving without changes keeps the real images and fit', () => {
    const out = fromFormState(toFormState(existing), existing)
    expect(out.images.map((i) => i.src)).toEqual(['https://cdn.test/real-1.jpg', 'https://cdn.test/real-2.jpg'])
    expect(out.fit).toBe('relaxed')
  })
  it('a legacy product without a fit opens as "not specified"', () => {
    expect(toFormState({ ...existing, fit: undefined }).fit).toBe('')
  })
})

describe('brand cover images', () => {
  it('a brand without its own cover gets no stock image (neutral placeholder in the UI)', () => {
    expect(rowToBrand({ slug: 'b', id: 'u', name: 'B', campaign_image: null }).campaign).toBeNull()
  })
  it('an existing real cover is kept as is', () => {
    expect(rowToBrand({ slug: 'b', id: 'u', name: 'B', campaign_image: 'https://cdn.test/cover.jpg' }).campaign).toBe('https://cdn.test/cover.jpg')
  })
})

describe('product description', () => {
  it('has no minimum length — only required', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync(new URL('../src/pages/brand/ProductForm.jsx', import.meta.url), 'utf8')
    expect(src).toMatch(/if \(!f\.description\.trim\(\)\) er\.description/)
    expect(src).not.toMatch(/description\.trim\(\)\.length < \d+/)
  })
})
