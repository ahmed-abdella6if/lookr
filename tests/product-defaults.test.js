// Add Product starts empty (no preselected business values, no sample image);
// Edit Product keeps the existing values and real images; brands without a cover get no stock photo.
import { describe, expect, it } from 'vitest'
import { emptyProduct, fromFormState, toFormState } from '../src/pages/brand/ProductForm.jsx'
import { rowToBrand } from '../src/services/mappers.js'

describe('Add Product defaults', () => {
  it('every business field starts empty', () => {
    expect(emptyProduct()).toEqual({
      name: '', price: '', description: '', category: '', colors: [], sizes: [], style: '', fit: '',
      stock: '', material: '', imageSrc: '', imageKind: '', variants: [],
    })
  })
  it('ignores the brand: no style is inherited silently', () => {
    expect(emptyProduct({ style: 'minimal' }).style).toBe('')
  })
  it('an optional fit left empty is saved as empty, not as "regular"', () => {
    const f = { ...emptyProduct(), name: 'Tee', price: '900', description: 'x', category: 'tshirts', style: 'minimal', colors: ['black'], sizes: ['M'], stock: '4', imageSrc: 'https://example.test/own.jpg', imageKind: 'model' }
    const out = fromFormState(f)
    expect(out.fit).toBeNull()
    expect(out.tags).toEqual([])
    expect(out.stock).toBe(4)
    expect(out.images[0].src).toBe('https://example.test/own.jpg')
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
