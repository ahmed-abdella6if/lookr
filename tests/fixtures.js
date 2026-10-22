// Synthetic catalogue for engine tests. Covers categories the storefront doesn't ship
// yet (dresses, bags, sandals, capes) to prove the engine works for any category.

export const brands = [
  { id: 'north', status: 'approved' },
  { id: 'dune', status: 'approved' },
  { id: 'atlas', status: 'approved' },
  { id: 'gone', status: 'suspended' },
]

let n = 0
export const product = (o) => ({
  id: o.id ?? `p${++n}`,
  name: o.name ?? o.id,
  brandId: 'north',
  status: 'active',
  stock: 10,
  popularity: 10,
  tags: [],
  sizes: ['M'],
  price: 100,
  ...o,
})

export const variant = (id, colorKey, stock = 5, extra = {}) => ({ id, colorKey, name: extra.name ?? colorKey, hex: extra.hex ?? '#000000', stock, images: [], ...extra })

export const catalogue = () => [
  product({ id: 'tee', name: 'Oversized Tee', category: 'tshirts', style: 'minimal-streetwear', fit: 'oversized', colors: ['black', 'white'],
    variants: [variant('tee-black', 'black', 10, { hex: '#141414' }), variant('tee-white', 'white', 4, { hex: '#f7f6f2' })] }),
  product({ id: 'tee2', name: 'Boxy Tee', category: 'tshirts', style: 'minimal-streetwear', fit: 'boxy', colors: ['white'] }),
  product({ id: 'beige-trousers', name: 'Beige Cargo', brandId: 'dune', category: 'trousers', style: 'streetwear', fit: 'wide-leg', colors: ['beige'] }),
  product({ id: 'charcoal-jeans', name: 'Charcoal Jeans', brandId: 'atlas', category: 'jeans', style: 'streetwear', fit: 'wide-leg', colors: ['charcoal'] }),
  product({ id: 'black-jeans', name: 'Black Jeans', category: 'jeans', style: 'minimal-streetwear', fit: 'straight', colors: ['black'] }),
  product({ id: 'sold-out-jeans', name: 'Sold Out Jeans', brandId: 'dune', category: 'jeans', style: 'streetwear', fit: 'wide-leg', colors: ['beige'], stock: 0 }),
  product({ id: 'hidden-trousers', name: 'Hidden Trousers', brandId: 'dune', category: 'trousers', style: 'streetwear', fit: 'wide-leg', colors: ['beige'], status: 'hidden' }),
  product({ id: 'suspended-trousers', name: 'Suspended Trousers', brandId: 'gone', category: 'trousers', style: 'streetwear', fit: 'wide-leg', colors: ['beige'] }),
  product({ id: 'cream-linen', name: 'Cream Linen Shirt', brandId: 'dune', category: 'shirts', style: 'contemporary', fit: 'relaxed', colors: ['cream'] }),
  product({ id: 'blue-linen', name: 'Pale Blue Linen Shirt', brandId: 'dune', category: 'shirts', style: 'contemporary', fit: 'relaxed', colors: ['light-blue'] }),
  product({ id: 'sneakers', name: 'Court Sneakers', brandId: 'atlas', category: 'shoes', style: 'minimal', colors: ['white'] }),
  product({ id: 'cap', name: 'Washed Cap', brandId: 'atlas', category: 'accessories', style: 'streetwear', colors: ['black'], tags: ['cap'] }),
  product({ id: 'cap2', name: 'Logo Cap', brandId: 'dune', category: 'accessories', style: 'streetwear', colors: ['white'], tags: ['cap'] }),
  product({ id: 'tote', name: 'Canvas Tote Bag', brandId: 'north', category: 'accessories', style: 'minimal', colors: ['cream'], tags: ['bag'] }),
  product({ id: 'jacket', name: 'Denim Jacket', brandId: 'atlas', category: 'jackets', style: 'streetwear', fit: 'boxy', colors: ['indigo'] }),
  // categories not configured anywhere — roles are inferred from the id
  product({ id: 'dress', name: 'Slip Dress', brandId: 'dune', category: 'dresses', style: 'contemporary', fit: 'slim', colors: ['black'] }),
  product({ id: 'sandals', name: 'Leather Sandals', brandId: 'atlas', category: 'sandals', style: 'minimal', colors: ['camel'] }),
  product({ id: 'shoulder-bag', name: 'Shoulder Bag', brandId: 'north', category: 'bags', style: 'minimal', colors: ['camel'] }),
  product({ id: 'cape', name: 'Wool Cape', brandId: 'atlas', category: 'capes', style: 'contemporary', colors: ['grey'] }),
]
