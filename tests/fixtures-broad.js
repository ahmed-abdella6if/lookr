// Broad audit catalogue: every major category, matching sets, unusual and hex-only
// colours, missing metadata and categories LOOKR doesn't ship (dresses, bags, jewelry,
// swimwear…). Used by the regression suite to check outfits make sense, not just scores.

export const brands = [{ id: 'a', status: 'approved' }, { id: 'b', status: 'approved' }, { id: 'c', status: 'approved' }, { id: 'x', status: 'suspended' }]
let i = 0
const P = (o) => ({ id: o.id ?? `p${++i}`, name: o.name ?? o.id, brandId: 'a', status: 'active', stock: 5, popularity: 10, tags: [], sizes: ['M'], price: 100, colors: ['black'], ...o })
const V = (id, colorKey, stock = 4, name = colorKey, hex = '#000000') => ({ id, colorKey, name, hex, stock, images: [] })

export const broadCatalogue = () => [
  P({ id: 'tee-black', name: 'Black Tee', category: 'tshirts', style: 'minimal', fit: 'regular', colors: ['black'] }),
  P({ id: 'tee-mustard', name: 'Mustard Tee', brandId: 'b', category: 'tshirts', style: 'streetwear', fit: 'oversized', colors: ['mustard'] }),
  P({ id: 'shirt-white', name: 'White Oxford', brandId: 'c', category: 'shirts', style: 'contemporary', fit: 'regular', colors: ['white'] }),
  P({ id: 'knit-burgundy', name: 'Burgundy Knit', brandId: 'b', category: 'knitwear', style: 'contemporary', fit: 'relaxed', colors: ['burgundy'] }),
  P({ id: 'tr-beige', name: 'Beige Trousers', brandId: 'b', category: 'trousers', style: 'minimal', fit: 'wide-leg', colors: ['beige'] }),
  P({ id: 'tr-navy', name: 'Navy Trousers', brandId: 'c', category: 'trousers', style: 'contemporary', fit: 'slim', colors: ['navy'] }),
  P({ id: 'jeans-indigo', name: 'Indigo Jeans', brandId: 'a', category: 'jeans', style: 'streetwear', fit: 'straight', colors: ['indigo'] }),
  P({ id: 'jeans-lb', name: 'Light Jeans', brandId: 'c', category: 'jeans', style: 'streetwear', fit: 'relaxed', colors: ['light-blue'] }),
  P({ id: 'skirt-black', name: 'Black Midi Skirt', brandId: 'b', category: 'skirts', style: 'minimal', fit: 'slim', colors: ['black'] }),
  P({ id: 'shorts-khaki', name: 'Khaki Shorts', brandId: 'c', category: 'shorts', style: 'utility', fit: 'relaxed', colors: ['khaki'] }),
  P({ id: 'dress-black', name: 'Black Slip Dress', brandId: 'b', category: 'dresses', style: 'minimal', fit: 'slim', colors: ['black'] }),
  P({ id: 'dress-floral', name: 'Floral Dress', brandId: 'c', category: 'dresses', style: 'boho', fit: 'relaxed', colors: ['floral print'] }),
  P({ id: 'jumpsuit-olive', name: 'Olive Jumpsuit', brandId: 'a', category: 'jumpsuits', style: 'utility', fit: 'relaxed', colors: ['olive'] }),
  P({ id: 'jacket-denim', name: 'Denim Jacket', brandId: 'c', category: 'jackets', style: 'streetwear', fit: 'boxy', colors: ['indigo'] }),
  P({ id: 'coat-camel', name: 'Camel Coat', brandId: 'b', category: 'coats', style: 'contemporary', fit: 'regular', colors: ['camel'] }),
  P({ id: 'blazer-grey', name: 'Grey Blazer', brandId: 'a', category: 'blazers', style: 'tailored', fit: 'slim', colors: ['grey'] }),
  P({ id: 'sneaker-white', name: 'White Sneakers', brandId: 'c', category: 'shoes', style: 'minimal', colors: ['white'] }),
  P({ id: 'boots-brown', name: 'Brown Boots', brandId: 'b', category: 'boots', style: 'utility', colors: ['brown'] }),
  P({ id: 'sandal-tan', name: 'Tan Sandals', brandId: 'a', category: 'sandals', style: 'minimal', colors: ['tan'] }),
  P({ id: 'heels-red', name: 'Red Heels', brandId: 'c', category: 'heels', style: 'contemporary', colors: ['red'] }),
  P({ id: 'bag-black', name: 'Black Tote Bag', brandId: 'a', category: 'bags', style: 'minimal', colors: ['black'] }),
  P({ id: 'bag-cognac', name: 'Cognac Crossbody', brandId: 'b', category: 'bags', style: 'contemporary', colors: ['cognac'] }),
  P({ id: 'necklace-gold', name: 'Gold Chain Necklace', brandId: 'c', category: 'jewelry', style: 'minimal', colors: ['gold'] }),
  P({ id: 'earrings-silver', name: 'Silver Hoops', brandId: 'a', category: 'jewelry', style: 'minimal', colors: ['silver'] }),
  P({ id: 'cap-black', name: 'Black Cap', brandId: 'b', category: 'accessories', style: 'streetwear', colors: ['black'], tags: ['cap'] }),
  P({ id: 'belt-brown', name: 'Leather Belt', brandId: 'c', category: 'accessories', style: 'contemporary', colors: ['brown'], tags: ['belt'] }),
  P({ id: 'sunglasses', name: 'Tortoise Sunglasses', brandId: 'a', category: 'accessories', style: 'minimal', colors: ['brown'], tags: ['sunglasses'] }),
  P({ id: 'set-grey', name: 'Grey Tracksuit Set', brandId: 'a', category: 'sets', style: 'sport', fit: 'relaxed', colors: ['grey'] }),
  P({ id: 'coord-linen', name: 'Linen Co-ord', brandId: 'b', category: 'co-ords', style: 'resort', fit: 'relaxed', colors: ['sand'] }),
  P({ id: 'lilac-hex', name: 'Lilac Tee', brandId: 'c', category: 'tshirts', style: 'streetwear', fit: 'boxy', colors: ['custom-lilac'], variants: [V('lh1', null, 3, 'Haze', '#c8b6e2')] }),
  P({ id: 'no-meta', name: 'Plain Trousers', brandId: 'c', category: 'trousers', colors: [] }),
  P({ id: 'no-meta-top', name: 'Basic Top', brandId: 'a', category: 'tops' }),
  P({ id: 'cape', name: 'Wool Cape', brandId: 'b', category: 'capes', style: 'contemporary', colors: ['charcoal'] }),
  P({ id: 'swim', name: 'Swim Shorts', brandId: 'c', category: 'swimwear', style: 'resort', colors: ['navy'] }),
  P({ id: 'lounge', name: 'Lounge Pants', brandId: 'a', category: 'loungewear', style: 'casual', colors: ['grey'] }),
  P({ id: 'suspended', name: 'Suspended Jeans', brandId: 'x', category: 'jeans', style: 'streetwear', colors: ['black'] }),
  P({ id: 'hidden', name: 'Hidden Trousers', brandId: 'b', category: 'trousers', style: 'minimal', status: 'hidden', colors: ['beige'] }),
  P({ id: 'sold', name: 'Sold Variant Jeans', brandId: 'b', category: 'jeans', style: 'minimal', colors: ['black', 'beige'], variants: [V('sv1', 'beige', 0), V('sv2', 'black', 2)] }),
]
