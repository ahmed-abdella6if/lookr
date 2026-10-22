import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, ArrowRight, MessageCircle, ShoppingBag, Trash2 } from 'lucide-react'
import Img from '../components/Img.jsx'
import BrandWordmark from '../components/BrandWordmark.jsx'
import { ColorChip, EmptyState, PageLoader, QtyStepper } from '../components/ui.jsx'
import { useStore } from '../store/StoreContext.jsx'
import { formatEGP } from '../lib/format.js'
import { buildOrderMessage, groupCartByBrand, messageColour, whatsappUrl } from '../lib/whatsapp.js'
import { t } from '../i18n/core.js'

function CartLine({ l, brandName }) {
  const { updateQty, removeFromCart, notify } = useStore()
  const p = l.product
  return (
    <li className="grid grid-cols-[96px_1fr] gap-5 border-b border-ink/10 py-6 sm:grid-cols-[130px_1fr_auto] sm:gap-8">
      <Link to={`/product/${p.id}`} className={`relative block aspect-[4/5] ${l.soldOut ? 'opacity-50' : ''}`} style={{ background: p.stage }}>
        {l.image && <Img src={l.image} alt={`${p.name} — ${l.colorName}`} w={300} blend={l.imageKind === 'cutout'} className="absolute inset-0" imgClassName={l.imageKind === 'cutout' ? 'object-contain p-2' : ''} />}
      </Link>
      <div className="flex min-w-0 flex-col">
        <p className="eyebrow text-[0.6rem] text-stone">{brandName}</p>
        <Link to={`/product/${p.id}`} className="mt-1 text-base font-medium hover:underline">{p.name}</Link>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-sm text-ash">
          <ColorChip name={l.colorName} hex={l.colorHex} /> · {t('cart.sizeX', { size: l.size })}
        </p>
        <p className="mt-1 text-sm text-ash sm:hidden">{formatEGP(p.price)}</p>
        {l.soldOut && <p className="mt-2 text-xs text-clay" role="status">{t('cart.soldOutLine')}</p>}
        {l.overStock && <p className="mt-2 text-xs text-clay" role="status">{t('cart.overStockLine', { n: l.stock })}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-4 pt-4">
          {!l.soldOut && <QtyStepper value={l.qty} onChange={(q) => updateQty(l.key, Math.min(q, l.maxQty))} max={l.maxQty} />}
          <button onClick={() => { removeFromCart(l.key); notify(t('toast.removed', { name: p.name })) }} className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.14em] text-ash hover:text-ink">
            <Trash2 className="h-3.5 w-3.5" /> {t('common.remove')}
          </button>
        </div>
      </div>
      <div className="col-span-2 flex justify-between text-end sm:col-span-1 sm:block">
        <span className="text-xs text-stone sm:hidden">{t('cart.lineTotal')}</span>
        <div className={l.soldOut ? 'text-stone line-through' : ''}>
          <p className="text-base font-medium tabular-nums">{formatEGP(p.price * l.qty)}</p>
          {l.qty > 1 && <p className="text-xs text-stone">{t('cart.each', { price: formatEGP(p.price) })}</p>}
        </div>
      </div>
    </li>
  )
}

/** One brand's products and the button that sends only those products to that brand. */
function BrandGroup({ group }) {
  const { notify } = useStore()
  const { brand } = group
  const message = group.problem ? null : buildOrderMessage(group, { formatPrice: formatEGP, colourOf: messageColour, origin: window.location.origin })
  const href = message ? whatsappUrl(group.whatsapp, message) : null
  return (
    <section className="border-t border-ink" aria-labelledby={`brand-${brand.id}`}>
      <header className="flex flex-wrap items-end justify-between gap-3 pt-5">
        <div>
          <p className="eyebrow text-[0.6rem] text-stone">{t('cart.orderFrom')}</p>
          <h2 id={`brand-${brand.id}`} className="mt-1"><BrandWordmark brand={brand} size="text-2xl" /></h2>
        </div>
        <p className="text-sm text-ash tabular-nums">{t('cart.groupSummary', { n: group.count, total: formatEGP(group.total) })}</p>
      </header>
      <ul aria-label={t('cart.itemsFrom', { brand: brand.name })}>
        {group.lines.map((l) => <CartLine key={l.key} l={l} brandName={brand.name} />)}
      </ul>
      <div className="flex flex-col gap-3 py-6 sm:flex-row sm:items-center sm:justify-between">
        {href ? (
          <>
            <p className="text-xs text-stone sm:max-w-sm">{t('cart.sendsOnly', { brand: brand.name, n: group.count })}</p>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => notify(t('toast.whatsappOpened', { brand: brand.name }))}
              className="btn-dark shrink-0"
            >
              <MessageCircle className="h-4 w-4" /> {t('cart.sendToBrand', { brand: brand.name })}
            </a>
          </>
        ) : (
          <p className="flex items-start gap-2 text-sm text-clay" role="alert">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{t(`cart.problem.${group.problem}`, { brand: brand.name })}</span>
          </p>
        )}
      </div>
    </section>
  )
}

export default function Cart() {
  const { ready, cartLines, cartCount, brandById } = useStore()
  const groups = groupCartByBrand(cartLines, brandById)
  const orderableCount = groups.reduce((s, g) => s + g.count, 0)
  const estimate = groups.reduce((s, g) => s + g.total, 0)

  if (!ready) return <PageLoader label={t('cart.loading')} />
  if (!cartLines.length) {
    return (
      <div className="mx-auto max-w-[1400px] px-5 py-16 sm:px-10">
        <h1 className="display text-7xl sm:text-9xl">{t('cart.title')}</h1>
        <div className="mt-10">
          <EmptyState icon={ShoppingBag} title={t('cart.emptyTitle')} action={<Link to="/shop" className="btn-dark">{t('cart.startShopping')} <ArrowRight className="h-4 w-4" /></Link>}>
            {t('cart.emptyBody')}
          </EmptyState>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[1400px] px-5 py-14 sm:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="display text-7xl sm:text-9xl">
          {t('cart.title')}<sup className="ms-2 align-top font-sans text-xl font-semibold tracking-normal text-clay">{cartCount}</sup>
        </h1>
        <p className="eyebrow text-stone">{t('cart.brandsWhatsapp', { n: groups.length })}</p>
      </div>

      <div className="mt-12 grid gap-12 lg:grid-cols-[1fr_380px]">
        <div className="space-y-10" aria-label={t('cart.items')}>
          {groups.map((g) => <BrandGroup key={g.brand.id} group={g} />)}
        </div>

        <aside className="h-fit border border-ink/15 bg-white/60 p-6 sm:p-8 lg:sticky lg:top-24" aria-label={t('cart.summary')}>
          <h2 className="eyebrow text-ink">{t('cart.summary')}</h2>
          <dl className="mt-6 space-y-3 text-sm">
            <div className="flex justify-between"><dt className="text-ash">{t('cart.itemCount')}</dt><dd className="tabular-nums">{orderableCount}</dd></div>
            <div className="flex justify-between"><dt className="text-ash">{t('cart.brandCount')}</dt><dd className="tabular-nums">{groups.length}</dd></div>
          </dl>
          <div className="mt-6 flex items-end justify-between border-t border-ink/10 pt-5">
            <span className="eyebrow">{t('cart.estimate')}</span>
            <span className="display text-4xl tabular-nums">{formatEGP(estimate)}</span>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-ash">{t('cart.whatsappNote')}</p>
          <ol className="mt-5 space-y-2 border-t border-ink/10 pt-5 text-xs text-ash">
            {['how1', 'how2', 'how3'].map((k, i) => (
              <li key={k} className="flex gap-3"><span className="display text-base text-ink">0{i + 1}</span> {t(`cart.${k}`)}</li>
            ))}
          </ol>
          <Link to="/shop" className="btn-ghost mt-6 w-full"><ArrowLeft className="h-4 w-4" /> {t('cart.continue')}</Link>
        </aside>
      </div>
    </div>
  )
}
