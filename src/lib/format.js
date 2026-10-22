import { getLang } from '../i18n/core.js'

// Western digits in both languages (standard for Egyptian e-commerce); currency word localised
export const formatEGP = (n) => {
  const amount = Math.round(n).toLocaleString('en-US')
  return getLang() === 'ar' ? `${amount} ج.م` : `EGP ${amount}`
}

export const formatDate = (iso) => {
  if (!iso) return ''
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
  return d.toLocaleDateString(getLang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

export const slugify = (s) =>
  s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export const orderTotal = (order) => order.items.reduce((s, i) => s + i.price * i.qty, 0)

export const cx = (...c) => c.filter(Boolean).join(' ')

export const orderGrandTotal = (order) => orderTotal(order) + (order.shipping ?? 0)
