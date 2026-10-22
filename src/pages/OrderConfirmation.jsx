import { Link, useParams } from 'react-router-dom'
import { ArrowRight, Check, PackageX } from 'lucide-react'
import Img from '../components/Img.jsx'
import { ColorChip, EmptyState, PageLoader, StatusBadge } from '../components/ui.jsx'
import { t } from '../i18n/core.js'
import { useStore } from '../store/StoreContext.jsx'
import { lineColor } from '../data/taxonomy.js'
import { formatDate, formatEGP, orderGrandTotal } from '../lib/format.js'

export default function OrderConfirmation() {
  const { orderId } = useParams()
  const { ready, orders, brandById } = useStore()
  // Guest orders can't be read back from Supabase, so fall back to the order just placed
  const order = orders.find((o) => o.id === orderId) ?? null

  if (!order && !ready) return <PageLoader label={t('order.loading')} />
  if (!order) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-24">
        <EmptyState icon={PackageX} title={t('order.notFound')} action={<Link to="/account" className="btn-dark">{t('order.viewMine')}</Link>} />
      </div>
    )
  }

  const byBrand = order.items.reduce((acc, i) => ((acc[i.brandId] ??= []).push(i), acc), {})

  return (
    <div className="mx-auto max-w-[1100px] px-5 py-16 sm:px-10">
      <div className="flex h-14 w-14 animate-fade-up items-center justify-center bg-teal text-bone"><Check className="h-7 w-7" /></div>
      <p className="eyebrow mt-8 text-stone">{t('order.placed', { date: formatDate(order.date) })}</p>
      <h1 className="display mt-4 animate-fade-up text-7xl sm:text-9xl">{t('order.thanks')}<br /><span className="serif-accent text-clay">{order.customer.name.split(' ')[0]}.</span></h1>
      <p className="mt-6 max-w-xl text-ash">
        {t('order.bodyA')} <span className="font-semibold text-ink" dir="ltr">{order.id}</span> {t('order.bodyB')}
      </p>

      <div className="mt-12 grid gap-10 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-8">
          {Object.entries(byBrand).map(([brandId, items]) => (
            <div key={brandId} className="border border-ink/15">
              <div className="flex items-center justify-between border-b border-ink/10 bg-paper px-5 py-3">
                <span className="eyebrow text-ink">{brandById[brandId]?.name ?? brandId}</span>
                <StatusBadge status={items[0].fulfillment} />
              </div>
              <ul className="divide-y divide-ink/10">
                {items.map((i) => (
                  <li key={(i.itemId ?? i.productId) + i.size + (i.variantId ?? i.color)} className="flex items-center gap-4 p-5">
                    <Img src={i.image} alt="" w={200} className="h-20 w-16 shrink-0 bg-paper" />
                    <div className="flex-1">
                      <p className="text-sm font-medium">{i.name}</p>
                      <p className="flex flex-wrap items-center gap-x-2 text-xs text-ash"><ColorChip {...lineColor(i)} /> · {i.size} · {t('common.qtyN', { n: i.qty })}</p>
                    </div>
                    <p className="text-sm tabular-nums">{formatEGP(i.price * i.qty)}</p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <aside className="h-fit bg-ink p-6 text-bone sm:p-8">
          <p className="eyebrow text-bone/50">{t('order.deliveringTo')}</p>
          <p className="mt-3 text-sm leading-relaxed">{order.customer.name}<br />{order.customer.address}<br />{order.customer.city}<br />{order.customer.phone}</p>
          <div className="mt-8 flex items-end justify-between border-t border-bone/20 pt-5">
            <span className="eyebrow text-bone/60">{t('common.total')}</span>
            <span className="display text-4xl tabular-nums">{formatEGP(orderGrandTotal(order))}</span>
          </div>
          <p className="mt-2 text-xs text-bone/50">{order.shipping ? t('order.inclDelivery', { amount: formatEGP(order.shipping) }) : t('order.freeDelivery')}</p>
          <Link to="/account" className="btn-light mt-8 w-full">{t('order.viewMine')} <ArrowRight className="h-4 w-4" /></Link>
          <Link to="/shop" className="btn mt-2 w-full border border-bone/30 text-bone hover:bg-bone hover:text-ink">{t('order.keepShopping')}</Link>
        </aside>
      </div>
    </div>
  )
}
