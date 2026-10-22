// Seed orders. Line items snapshot name/price/image so history survives catalogue edits.
// `status` is the customer-facing order status; `fulfillment` is set per line by each brand.

export const ORDER_STATUSES = ['Processing', 'Shipped', 'Delivered', 'Cancelled']
export const FULFILLMENT_STATUSES = ['New', 'Packed', 'Shipped', 'Delivered']

export const DEMO_CUSTOMER = {
  name: 'Laila Hassan',
  email: 'laila.hassan@example.com',
  phone: '+20 101 234 5678',
  address: '14 El Gezira St, Apt 6',
  city: 'Zamalek, Cairo',
  memberSince: '2025-11-03',
}

const line = (productId, name, brandId, price, image, size, color, qty = 1, fulfillment = 'Delivered') => ({
  productId, name, brandId, price, image, size, color, qty, fulfillment,
})

export const SEED_ORDERS = [
  {
    id: 'LK-10482',
    date: '2026-10-15',
    customer: DEMO_CUSTOMER,
    status: 'Processing',
    items: [
      line('nl-oversized-black-tee', 'Oversized Black T-Shirt', 'northline', 1250, 'blackTeeHanging', 'L', 'black', 1, 'New'),
      line('sf-beige-relaxed-cargo', 'Beige Relaxed Cargo Trousers', 'studio-form', 1850, 'beigeCargoTeal', 'M', 'beige', 1, 'Packed'),
    ],
  },
  {
    id: 'LK-10377',
    date: '2026-09-29',
    customer: DEMO_CUSTOMER,
    status: 'Shipped',
    items: [
      line('og-charcoal-wide-jeans', 'Charcoal Wide-Leg Jeans', 'offgrid', 1650, 'charcoalWideJeans', '30', 'charcoal', 1, 'Shipped'),
      line('nl-washed-white-cap', 'Washed White Cap', 'northline', 650, 'whiteCap', 'One size', 'white', 1, 'Shipped'),
    ],
  },
  {
    id: 'LK-10210',
    date: '2026-08-18',
    customer: DEMO_CUSTOMER,
    status: 'Delivered',
    items: [
      line('st-cream-linen-shirt', 'Cream Linen Shirt', 'stillform', 1550, 'creamLinen', 'M', 'cream'),
      line('sf-canvas-tote', 'Natural Canvas Tote', 'studio-form', 550, 'canvasTote', 'One size', 'cream', 2),
    ],
  },
  {
    id: 'LK-10455',
    date: '2026-10-12',
    customer: { name: 'Mostafa Kamal', email: 'mostafa.k@example.com', phone: '+20 102 555 0199', address: '3 Road 9', city: 'Maadi, Cairo' },
    status: 'Processing',
    items: [
      line('o9-olive-utility-cargo', 'Olive Utility Cargo Pants', 'object-09', 1950, 'oliveCargoMan', 'L', 'olive', 1, 'New'),
      line('nl-oversized-black-tee', 'Oversized Black T-Shirt', 'northline', 1250, 'blackTeeHanging', 'XL', 'black', 2, 'Packed'),
    ],
  },
  {
    id: 'LK-10431',
    date: '2026-10-07',
    customer: { name: 'Hana Ibrahim', email: 'hana.i@example.com', phone: '+20 109 555 0142', address: '22 Fouad St', city: 'Alexandria' },
    status: 'Shipped',
    items: [
      line('st-light-blue-relaxed-denim', 'Light Blue Relaxed Denim Jeans', 'stillform', 1750, 'lightDenimModel', '28', 'light-blue', 1, 'Shipped'),
      line('nl-boxy-white-tee', 'Boxy White T-Shirt', 'northline', 1100, 'whiteTeeHanger', 'S', 'white', 1, 'Shipped'),
    ],
  },
  {
    id: 'LK-10398',
    date: '2026-10-02',
    customer: { name: 'Youssef Nabil', email: 'y.nabil@example.com', phone: '+20 111 555 0177', address: '8 Sheikh Zayed Axis', city: 'Giza' },
    status: 'Delivered',
    items: [
      line('og-brown-work-boots', 'Brown Lace-Up Work Boots', 'offgrid', 3400, 'brownWorkBoots', '43', 'brown'),
      line('og-green-utility-jacket', 'Green Utility Jacket', 'offgrid', 2700, 'greenUtility', 'L', 'olive'),
      line('nl-black-straight-jeans', 'Black Straight Jeans', 'northline', 1700, 'blackJeansFlat', '32', 'black'),
    ],
  },
  {
    id: 'LK-10352',
    date: '2026-09-24',
    customer: { name: 'Farida Mostafa', email: 'farida.m@example.com', phone: '+20 100 555 0133', address: '41 Abbas El Akkad', city: 'Nasr City, Cairo' },
    status: 'Cancelled',
    items: [line('sf-camel-overcoat', 'Camel Wool Overcoat', 'studio-form', 4200, 'camelCoatMan', 'M', 'camel', 1, 'New')],
  },
]
