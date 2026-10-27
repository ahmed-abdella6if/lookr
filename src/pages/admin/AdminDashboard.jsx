import { useEffect, useState } from 'react'
import { Link, Route, Routes } from 'react-router-dom'
import {
  ArrowUpRight, Ban, Check, ClipboardList, Eye, EyeOff, LayoutDashboard, Package, RotateCcw, Search, Settings, ShoppingBag, Sparkles, Store, Tags, Undo2, UserRound, UsersRound, X,
} from 'lucide-react'
import { BarChart, DashboardShell, Modal, Panel, SelectFilter, SidebarAccount, StatCard, Table } from '../../components/dashboard.jsx'
import Img from '../../components/Img.jsx'
import BrandWordmark from '../../components/BrandWordmark.jsx'
import { ColorChip, StatusBadge } from '../../components/ui.jsx'
import { useStore } from '../../store/StoreContext.jsx'
import * as api from '../../services/supabaseApi.js'
import { CATEGORIES, brandCategoryLabel, categoryLabel, lineColor } from '../../data/taxonomy.js'
import { ORDER_STATUSES } from '../../data/orders.js'
import { cx, formatDate, formatEGP, orderGrandTotal, orderTotal } from '../../lib/format.js'
import { getLang, t } from '../../i18n/core.js'
import { translateError } from '../../i18n/errors.js'
import { formatWhatsApp } from '../../lib/whatsapp.js'
import { accountLabel } from '../../lib/username.js'
import { roleOf } from '../../lib/matching/engine.js'
import { validateSettingsInput } from '../../lib/matching/config.js'
import { ROLES } from '../../lib/matching/defaults.js'
import MatchingDiagnostics from './MatchingDiagnostics.jsx'
import AccountsPage from './AccountsPage.jsx'

const BASE = '/admin'

const formatDateTime = (iso) =>
  iso && iso.length > 10
    ? new Date(iso).toLocaleString(getLang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : formatDate(iso)

// ─── Overview ────────────────────────────────────────────────────────────
function Overview() {
  const { brands, products, orders, publicProducts, brandById } = useStore()
  const pending = brands.filter((b) => b.status === 'pending')
  const live = orders.filter((o) => o.status !== 'Cancelled')
  const gmv = live.reduce((s, o) => s + orderTotal(o), 0)
  const october = live.filter((o) => o.date.startsWith('2026-10')).reduce((s, o) => s + orderTotal(o), 0)
  // historical months are mock figures; the current month is computed from orders
  const monthly = [
    ['May', 41200], ['Jun', 52800], ['Jul', 48900], ['Aug', 63400], ['Sep', 71250], ['Oct', 58000 + october],
  ].map(([m, value]) => ({ label: t(`months.${m}`), value }))
  const byBrand = brands
    .filter((b) => b.status === 'approved')
    .map((b) => ({ b, value: live.flatMap((o) => o.items).filter((i) => i.brandId === b.id).reduce((s, i) => s + i.price * i.qty, 0) }))
    .sort((a, b) => b.value - a.value)
  const topBrand = byBrand[0]?.value || 1

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-px bg-ink/10 lg:grid-cols-5">
        <StatCard label={t('admin.totalBrands')} value={brands.filter((b) => b.status === 'approved').length} note={t('admin.totalBrandsNote', { n: brands.length })} />
        <StatCard label={t('admin.pendingApps')} value={pending.length} note={t('admin.awaitingReview')} accent={pending.length > 0} />
        <StatCard label={t('admin.activeProducts')} value={publicProducts.length} note={t('admin.hiddenOffline', { n: products.length - publicProducts.length })} />
        <StatCard label={t('admin.totalOrders')} value={orders.length} note={t('admin.processingN', { n: orders.filter((o) => o.status === 'Processing').length })} />
        <StatCard label={t('admin.sales')} value={`${Math.round(gmv / 1000)}K`} note={formatEGP(gmv)} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Panel title={t('admin.monthlySales')} action={<span className="text-xs text-stone">{t('admin.octNote')}</span>}>
          <BarChart data={monthly} format={formatEGP} height={220} label={t('admin.monthlySales')} />
        </Panel>
        <Panel title={t('admin.salesByBrand')}>
          <ul className="space-y-4 p-5">
            {byBrand.map(({ b, value }) => (
              <li key={b.id}>
                <div className="flex justify-between text-sm"><span>{b.name}</span><span className="tabular-nums text-ash">{formatEGP(value)}</span></div>
                <div className="mt-1.5 h-1.5 bg-ink/[0.07]"><div className="h-full rounded-e-[4px] bg-ink/70" style={{ width: `${(value / topBrand) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title={t('admin.pendingApps')} action={<Link to={`${BASE}/applications`} className="eyebrow text-[0.6rem] hover:underline">{t('admin.reviewAll')}</Link>}>
          {pending.length === 0 ? <p className="p-5 text-sm text-ash">{t('admin.noneWaiting')}</p> : (
            <ul className="divide-y divide-ink/[0.07]">
              {pending.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                  <div>
                    <p className="text-sm font-semibold">{b.name}</p>
                    <p className="text-xs text-stone">{brandCategoryLabel(b.category)} · {t('admin.appliedOn', { date: formatDateTime(b.submittedAt ?? b.joinedAt) })}</p>
                  </div>
                  <Link to={`${BASE}/applications`} className="btn-outline px-3 py-2 text-[0.6rem]">{t('admin.review')}</Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={t('admin.latestOrders')} action={<Link to={`${BASE}/orders`} className="eyebrow text-[0.6rem] hover:underline">{t('admin.allOrders')}</Link>}>
          <ul className="divide-y divide-ink/[0.07]">
            {orders.slice(0, 5).map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold"><span dir="ltr">{o.id}</span> <span className="font-normal text-stone">· {o.customer.name}</span></p>
                  <p className="truncate text-xs text-stone">{[...new Set(o.items.map((i) => brandById[i.brandId]?.name))].join(' · ')}</p>
                </div>
                <div className="flex items-center gap-3"><StatusBadge status={o.status} /><span className="text-sm tabular-nums">{formatEGP(orderGrandTotal(o))}</span></div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  )
}

// ─── Brand detail modal (shared) ─────────────────────────────────────────
function BrandDetail({ brand, onClose, actions }) {
  const { products } = useStore()
  const count = products.filter((p) => p.brandId === brand.id).length
  const rows = [
    [t('admin.category'), brandCategoryLabel(brand.category)],
    [t('fields.city'), brand.city || '—'],
    [t('admin.contact'), brand.contactName],
    ...(brand.email ? [[t('fields.email'), <span dir="ltr">{brand.email}</span>]] : []),
    [t('fields.phone'), <span dir="ltr">{brand.phone || '—'}</span>],
    [t('fields.googleReview'), brand.googleReviewUrl ? <a href={brand.googleReviewUrl} target="_blank" rel="noopener noreferrer" dir="ltr" className="break-all underline underline-offset-4">{brand.googleReviewUrl}</a> : <span className="text-stone">{t('admin.reviewMissing')}</span>],
    [t('fields.whatsapp'), brand.whatsapp ? <span dir="ltr">{formatWhatsApp(brand.whatsapp)}</span> : <span className="text-clay">{t('admin.whatsappMissing')}</span>],
    [t('admin.website'), <span dir="ltr">{brand.website || '—'}</span>],
    [t('admin.applicantAccount'), brand.applicant ? <span dir="ltr">{accountLabel(brand.applicant.email, brand.applicant.username)}</span> : t('admin.noAccount')],
    [t('admin.submitted'), formatDateTime(brand.submittedAt ?? brand.joinedAt)],
    [t('store.pieces'), count],
  ]
  return (
    <Modal title={brand.name} onClose={onClose} wide>
      <div className="grid gap-6 sm:grid-cols-[200px_1fr]">
        <div className="relative aspect-[4/5]" style={{ background: brand.accent }}>
          <Img src={brand.logoUpload || brand.campaign} alt={brand.campaignAlt} w={500} className="absolute inset-0" imgClassName={brand.logoUpload ? 'object-contain p-4' : ''} />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-3"><BrandWordmark brand={brand} size="text-2xl" /><StatusBadge status={brand.status} /></div>
          <p className="mt-4 text-sm leading-relaxed text-ash">{brand.description}</p>
          {brand.reviewNote && <p className="mt-3 border-s-2 border-clay ps-3 text-sm text-ash">{t('admin.reviewNote')}: {brand.reviewNote}</p>}
          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
            {rows.map(([k, v]) => (
              <div key={k}><dt className="eyebrow text-[0.55rem] text-stone">{k}</dt><dd className="mt-0.5 break-words">{v}</dd></div>
            ))}
          </dl>
          <div className="mt-6 flex flex-wrap gap-2">{actions}</div>
        </div>
      </div>
    </Modal>
  )
}

/** Confirm a rejection, with an optional reason stored on the application. */
function RejectDialog({ brand, onCancel, onConfirm, busy }) {
  const [note, setNote] = useState('')
  return (
    <Modal title={t('admin.rejectTitle', { name: brand.name })} onClose={onCancel}>
      <p className="text-sm text-ash">{t('admin.rejectBody')}</p>
      <label htmlFor="reject-note" className="label mt-5">{t('admin.rejectReason')} <span className="normal-case tracking-normal text-stone">({t('common.optional')})</span></label>
      <textarea id="reject-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} className="field resize-none" />
      <div className="mt-5 flex gap-2">
        <button disabled={busy} onClick={() => onConfirm(note.trim())} className="btn-dark"><X className="h-4 w-4" /> {t('admin.reject')}</button>
        <button onClick={onCancel} className="btn-outline">{t('common.cancel')}</button>
      </div>
    </Modal>
  )
}

// ─── Applications ───────────────────────────────────────────────────────
function Applications() {
  const { brands, setBrandStatus, mode } = useStore()
  const [tab, setTab] = useState('pending')
  const [inspect, setInspect] = useState(null)
  const [rejecting, setRejecting] = useState(null)
  const [busy, setBusy] = useState(null) // brand id being reviewed
  const list = brands
    .filter((b) => b.status === tab)
    .sort((a, b) => String(b.submittedAt ?? b.joinedAt).localeCompare(String(a.submittedAt ?? a.joinedAt)))
  const brand = inspect && brands.find((b) => b.id === inspect)

  const decide = async (b, status, note) => {
    setBusy(b.id)
    await setBrandStatus(b.id, status, note)
    setBusy(null)
    setRejecting(null)
  }

  const actionsFor = (b, small) => {
    const cls = small ? 'px-3 py-2 text-[0.6rem]' : ''
    const isBusy = busy === b.id
    if (b.status === 'pending')
      return (
        <>
          <button disabled={isBusy} onClick={() => decide(b, 'approved')} className={cx('btn-dark', cls)}><Check className="h-3.5 w-3.5" /> {isBusy ? t('common.saving') : t('admin.approve')}</button>
          <button disabled={isBusy} onClick={() => setRejecting(b)} className={cx('btn-outline', cls)}><X className="h-3.5 w-3.5" /> {t('admin.reject')}</button>
        </>
      )
    if (b.status === 'rejected') return <button disabled={isBusy} onClick={() => decide(b, 'pending')} className={cx('btn-outline', cls)}><Undo2 className="h-3.5 w-3.5" /> {t('admin.reopen')}</button>
    return <Link to={`/brands/${b.id}`} className={cx('btn-outline', cls)}>{t('dash.storefront')} <ArrowUpRight className="h-3.5 w-3.5" /></Link>
  }

  return (
    <Panel
      title={t('admin.applications')}
      action={
        <div className="flex flex-wrap gap-1" role="tablist">
          {['pending', 'approved', 'rejected'].map((k) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cx('px-3 py-1.5 text-[0.65rem] font-semibold uppercase tracking-[0.14em]', tab === k ? 'bg-ink text-bone' : 'text-ash hover:text-ink')}>
              {t(`status.${k}`)} ({brands.filter((b) => b.status === k).length})
            </button>
          ))}
        </div>
      }
    >
      {tab === 'approved' && mode === 'supabase' && <p className="border-b border-ink/10 px-5 py-3 text-xs text-stone">{t('admin.approvedHint')}</p>}
      {list.length === 0 ? (
        <p className="p-8 text-center text-sm text-ash">{t(`admin.empty.${tab}`)} <Link to="/become-a-partner" className="underline">{t('nav.forBrands')}</Link></p>
      ) : (
        <ul className="divide-y divide-ink/[0.07]">
          {list.map((b) => (
            <li key={b.id} className="grid gap-4 p-5 sm:grid-cols-[72px_1fr_auto] sm:items-center">
              <div className="relative hidden aspect-square sm:block" style={{ background: b.accent }}>
                <Img src={b.logoUpload || b.campaign} alt="" w={160} className="absolute inset-0" imgClassName={b.logoUpload ? 'object-contain p-2' : ''} />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{b.name}</p><StatusBadge status={b.status} /></div>
                <p className="mt-1 line-clamp-2 text-sm text-ash">{b.description}</p>
                <p className="mt-1 text-xs text-stone">
                  {brandCategoryLabel(b.category)} · {b.contactName}{b.email && <> · <span dir="ltr">{b.email}</span></>} · {t('admin.appliedOn', { date: formatDateTime(b.submittedAt ?? b.joinedAt) })}
                </p>
                {b.applicant && (
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-ash"><UserRound className="h-3.5 w-3.5" /> {t('admin.applicantAccount')}: <span dir="ltr">{accountLabel(b.applicant.email, b.applicant.username)}</span></p>
                )}
                {b.status === 'rejected' && b.reviewNote && <p className="mt-1 text-xs text-clay">{t('admin.reviewNote')}: {b.reviewNote}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => setInspect(b.id)} className="btn-ghost px-2 py-2 text-[0.6rem]"><Eye className="h-3.5 w-3.5" /> {t('admin.inspect')}</button>
                {actionsFor(b, true)}
              </div>
            </li>
          ))}
        </ul>
      )}
      {brand && <BrandDetail brand={brand} onClose={() => setInspect(null)} actions={actionsFor(brand)} />}
      {rejecting && <RejectDialog brand={rejecting} busy={busy === rejecting.id} onCancel={() => setRejecting(null)} onConfirm={(note) => decide(rejecting, 'rejected', note)} />}
    </Panel>
  )
}

// ─── All brands ─────────────────────────────────────────────────────────
function AllBrands() {
  const { brands, products, setBrandStatus } = useStore()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const [inspect, setInspect] = useState(null)
  const list = brands.filter((b) => (status === 'all' || b.status === status) && b.name.toLowerCase().includes(q.toLowerCase()))
  const brand = inspect && brands.find((b) => b.id === inspect)

  const actions = (b) => (
    <>
      {b.status === 'approved' && <button onClick={() => setBrandStatus(b.id, 'suspended')} className="btn-outline px-3 py-2 text-[0.6rem]"><Ban className="h-3.5 w-3.5" /> {t('admin.suspend')}</button>}
      {b.status === 'suspended' && <button onClick={() => setBrandStatus(b.id, 'approved')} className="btn-dark px-3 py-2 text-[0.6rem]"><RotateCcw className="h-3.5 w-3.5" /> {t('admin.reactivate')}</button>}
      {b.status === 'pending' && <button onClick={() => setBrandStatus(b.id, 'approved')} className="btn-dark px-3 py-2 text-[0.6rem]"><Check className="h-3.5 w-3.5" /> {t('admin.approve')}</button>}
      {b.status === 'approved' && <Link to={`/brands/${b.id}`} className="btn-ghost px-2 py-2 text-[0.6rem]">{t('admin.store')} <ArrowUpRight className="h-3.5 w-3.5" /></Link>}
    </>
  )

  return (
    <Panel
      title={t('admin.allBrandsN', { n: list.length })}
      action={
        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone" />
            <label htmlFor="ab-search" className="sr-only">{t('brands.search')}</label>
            <input id="ab-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('common.search')} className="w-36 border border-ink/15 bg-white/70 py-2 ps-8 pe-2 text-xs focus:border-ink focus:outline-none" />
          </div>
          <SelectFilter label={t('admin.filterStatus')} value={status} onChange={setStatus} options={[['all', t('admin.allStatuses')], ...['approved', 'pending', 'suspended', 'rejected'].map((s) => [s, t(`status.${s}`)])]} />
        </div>
      }
    >
      <Table head={[t('admin.brand'), t('admin.category'), t('store.pieces'), t('admin.joined'), t('admin.status'), t('admin.actions')]} empty={!list.length && <p className="p-8 text-center text-sm text-ash">{t('admin.noBrandsMatch')}</p>}>
        {list.map((b) => (
          <tr key={b.id} className="hover:bg-white/60">
            <td className="px-5 py-3"><button onClick={() => setInspect(b.id)} className="font-semibold hover:underline">{b.name}</button><p className="text-xs text-stone">{b.tagline}</p></td>
            <td className="px-5 py-3 text-ash">{brandCategoryLabel(b.category)}</td>
            <td className="px-5 py-3 tabular-nums">{products.filter((p) => p.brandId === b.id).length}</td>
            <td className="px-5 py-3 text-ash">{formatDate(b.joinedAt)}</td>
            <td className="px-5 py-3"><StatusBadge status={b.status} /></td>
            <td className="px-5 py-3"><div className="flex flex-wrap items-center gap-2"><button onClick={() => setInspect(b.id)} className="btn-ghost px-2 py-2 text-[0.6rem]">{t('admin.view')}</button>{actions(b)}</div></td>
          </tr>
        ))}
      </Table>
      {brand && <BrandDetail brand={brand} onClose={() => setInspect(null)} actions={actions(brand)} />}
    </Panel>
  )
}

// ─── All products ───────────────────────────────────────────────────────
function AllProducts() {
  const { products, brands, brandById, updateProduct, notify } = useStore()
  const [brand, setBrand] = useState('all')
  const [cat, setCat] = useState('all')
  const list = products.filter((p) => (brand === 'all' || p.brandId === brand) && (cat === 'all' || p.category === cat))
  const publicState = (p) => {
    const b = brandById[p.brandId]
    if (p.status === 'hidden') return 'hidden'
    if (b?.status !== 'approved') return b?.status ?? 'offline'
    return 'active'
  }
  return (
    <Panel
      title={t('admin.allProductsN', { n: list.length })}
      action={
        <div className="flex flex-wrap gap-2">
          <SelectFilter label={t('admin.filterBrand')} value={brand} onChange={setBrand} options={[['all', t('admin.allBrandsOpt')], ...brands.map((b) => [b.id, b.name])]} />
          <SelectFilter label={t('admin.filterCategory')} value={cat} onChange={setCat} options={[['all', t('admin.allCategories')], ...CATEGORIES.map((c) => [c.id, categoryLabel(c.id)])]} />
        </div>
      }
    >
      <Table head={[t('admin.product'), t('admin.brand'), t('admin.category'), t('admin.colours'), t('admin.price'), t('admin.stock'), t('admin.storefrontCol'), '']} empty={!list.length && <p className="p-8 text-center text-sm text-ash">{t('admin.noProductsMatch')}</p>}>
        {list.map((p) => {
          const state = publicState(p)
          return (
            <tr key={p.id} className={cx('hover:bg-white/60', p.status === 'hidden' && 'opacity-60')}>
              <td className="px-5 py-3">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-10 shrink-0" style={{ background: p.stage }}><Img src={p.images[0]?.src} alt="" w={120} blend={p.images[0]?.kind === 'cutout'} className="h-full w-full" /></div>
                  <span className="font-medium">{p.name}</span>
                </div>
              </td>
              <td className="px-5 py-3 text-ash">{brandById[p.brandId]?.name}</td>
              <td className="px-5 py-3 text-ash">{categoryLabel(p.category)}</td>
              <td className="px-5 py-3">
                {p.variants?.length ? (
                  <span className="flex gap-1">{p.variants.map((v) => <span key={v.id} title={`${v.name} · ${v.stock}`} className="h-3.5 w-3.5 border border-ink/20" style={{ background: v.hex }} />)}</span>
                ) : <span className="text-xs text-stone">—</span>}
              </td>
              <td className="px-5 py-3 tabular-nums">{formatEGP(p.price)}</td>
              <td className={cx('px-5 py-3 tabular-nums', p.stock === 0 ? 'text-clay' : '')}>{p.stock}</td>
              <td className="px-5 py-3"><StatusBadge status={state} /></td>
              <td className="px-5 py-3">
                <button
                  onClick={async () => {
                    const next = p.status === 'hidden' ? 'active' : 'hidden'
                    if (await updateProduct(p.id, { status: next })) notify(next === 'active' ? t('toast.productVisible', { name: p.name }) : t('toast.productHidden', { name: p.name }))
                  }}
                  className="btn-ghost px-2 py-1.5 text-[0.6rem]"
                >
                  {p.status === 'hidden' ? <><Eye className="h-3.5 w-3.5" /> {t('admin.unhide')}</> : <><EyeOff className="h-3.5 w-3.5" /> {t('admin.hide')}</>}
                </button>
              </td>
            </tr>
          )
        })}
      </Table>
    </Panel>
  )
}

// ─── Orders ─────────────────────────────────────────────────────────────
function Orders() {
  const { orders, brandById, setOrderStatus, notify } = useStore()
  const [status, setStatus] = useState('all')
  const [open, setOpen] = useState(null)
  const list = orders.filter((o) => status === 'all' || o.status === status)
  const statusOptions = ORDER_STATUSES.map((s) => [s, t(`status.${s}`)])
  return (
    <Panel title={t('admin.ordersN', { n: list.length })} action={<SelectFilter label={t('admin.filterStatus')} value={status} onChange={setStatus} options={[['all', t('admin.allStatuses')], ...statusOptions]} />}>
      <ul className="divide-y divide-ink/[0.07]">
        {list.map((o) => (
          <li key={o.id}>
            <div className="grid items-center gap-3 p-5 sm:grid-cols-[1fr_1.2fr_auto_auto_auto]">
              <button onClick={() => setOpen(open === o.id ? null : o.id)} className="text-start" aria-expanded={open === o.id}>
                <p className="font-semibold hover:underline"><span dir="ltr">{o.id}</span> {o.demo && <span className="ms-1 bg-teal-soft px-1.5 py-0.5 text-[0.55rem] uppercase text-[#1f6668]">{t('admin.newDemo')}</span>}</p>
                <p className="text-xs text-stone">{formatDate(o.date)} · {o.customer.name}</p>
              </button>
              <p className="truncate text-sm text-ash">{[...new Set(o.items.map((i) => brandById[i.brandId]?.name ?? i.brandId))].join(' · ')}</p>
              <span className="text-sm tabular-nums">{formatEGP(orderGrandTotal(o))}</span>
              <StatusBadge status={o.status} />
              <SelectFilter label={t('admin.statusFor', { id: o.id })} value={o.status} onChange={async (s) => { if (await setOrderStatus(o.id, s)) notify(t('toast.orderStatus', { id: o.id, status: t(`status.${s}`) })) }} options={statusOptions} />
            </div>
            {open === o.id && (
              <div className="animate-fade-in bg-white/50 px-5 pb-5">
                <Table head={[t('admin.item'), t('admin.brand'), t('admin.options'), t('admin.qty'), t('admin.lineTotal'), t('admin.fulfilment')]}>
                  {o.items.map((i) => (
                    <tr key={(i.itemId ?? i.productId) + i.size + (i.variantId ?? i.color)}>
                      <td className="px-5 py-2.5 font-medium">{i.name}</td>
                      <td className="px-5 py-2.5 text-ash">{brandById[i.brandId]?.name ?? i.brandId}</td>
                      <td className="px-5 py-2.5 text-ash"><span className="inline-flex items-center gap-2"><ColorChip {...lineColor(i)} /> · {i.size}</span></td>
                      <td className="px-5 py-2.5 tabular-nums">{i.qty}</td>
                      <td className="px-5 py-2.5 tabular-nums">{formatEGP(i.price * i.qty)}</td>
                      <td className="px-5 py-2.5"><StatusBadge status={i.fulfillment} /></td>
                    </tr>
                  ))}
                </Table>
                <p className="mt-3 px-5 text-xs text-stone">{t('admin.shipTo')}: {o.customer.address}, {o.customer.city} · <span dir="ltr">{o.customer.phone}</span> · <span dir="ltr">{o.customer.email}</span></p>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  )
}

// ─── Categories & settings ──────────────────────────────────────────────
/** Outfit role + accessory kind for one category; saved straight to the database. */
function CategoryRole({ id }) {
  const { mode, recommendationConfig: config, recommendationConfigRow: row, reloadRecommendationConfig, notify } = useStore()
  const live = mode === 'supabase'
  const stored = row?.categories?.find((c) => c.id === id)
  const effective = roleOf(id, config) // what the engine uses right now
  const [busy, setBusy] = useState(false)
  const save = async (role, group) => {
    setBusy(true)
    try {
      await api.updateCategoryRole(id, role, role === 'accessory' ? group : null)
      await reloadRecommendationConfig()
      notify(t('admin.roles.saved'))
    } catch (e) {
      notify(translateError(e.message), 'error')
    } finally {
      setBusy(false)
    }
  }
  const role = live ? stored?.role ?? '' : effective.role
  return (
    <div className="mt-2 space-y-1.5">
      <label className="sr-only" htmlFor={`role-${id}`}>{t('admin.roles.label')}</label>
      <select id={`role-${id}`} className="field py-1.5 text-xs" disabled={!live || busy} value={role} onChange={(e) => save(e.target.value, stored?.accessory_group)}>
        <option value="">{t('admin.roles.infer', { role: t(`admin.roles.role.${roleOf(id, { ...config, categoryRoles: {} }).role}`) })}</option>
        {ROLES.map((r) => <option key={r} value={r}>{t(`admin.roles.role.${r}`)}</option>)}
      </select>
      {role === 'accessory' && (
        <input
          aria-label={t('admin.roles.group')}
          placeholder={t('admin.roles.groupPlaceholder')}
          defaultValue={stored?.accessory_group ?? ''}
          disabled={!live || busy}
          onBlur={(e) => { const v = e.target.value.trim().toLowerCase(); if (v !== (stored?.accessory_group ?? '')) save('accessory', v) }}
          className="field py-1.5 text-xs"
        />
      )}
    </div>
  )
}

function Categories() {
  const { publicProducts, products, mode, recommendationConfigRow: row } = useStore()
  // categories from the database too, so ones added there (e.g. dresses) can be configured here
  const ids = [...new Set([...CATEGORIES.map((c) => c.id), ...(row?.categories ?? []).map((c) => c.id)])]
  return (
    <Panel title={t('admin.categories')}>
      <div className="grid gap-px bg-ink/10 sm:grid-cols-2 xl:grid-cols-4">
        {ids.map((id) => ({ id })).map((c) => {
          const list = publicProducts.filter((p) => p.category === c.id)
          const sample = list[0] ?? products.find((p) => p.category === c.id)
          return (
            <div key={c.id} className="flex items-start gap-4 bg-bone p-5">
              <div className="h-16 w-14 shrink-0" style={{ background: sample?.stage ?? '#e5e0d8' }}>
                {sample?.images[0] && <Img src={sample.images[0].src} alt="" w={140} blend={sample.images[0].kind === 'cutout'} className="h-full w-full" />}
              </div>
              <div>
                <p className="font-semibold">{categoryLabel(c.id)}</p>
                <p className="text-xs text-stone">{t('admin.liveProducts', { n: list.length })}</p>
                <Link to={`/shop?cat=${c.id}`} className="eyebrow mt-1 inline-flex items-center gap-1 text-[0.58rem] hover:underline">{t('admin.view')} <ArrowUpRight className="h-3 w-3" /></Link>
                <CategoryRole id={c.id} />
              </div>
            </div>
          )
        })}
      </div>
      <p className="p-5 text-xs text-stone">{t('admin.categoriesNote')} {mode !== 'supabase' && t('admin.roles.demo')}</p>
    </Panel>
  )
}

function SettingsPage() {
  const { mode, resetDemo, refresh, notify, reloadRecommendationConfig } = useStore()
  const live = mode === 'supabase'
  const [cfg, setCfg] = useState({
    commission_rate: 18, free_shipping_threshold: 3000, shipping_fee: 85, recommendations_enabled: true, cross_brand_bonus: 5,
    weight_category: 30, weight_color: 30, weight_style: 25, weight_silhouette: 15, diversity_penalty: 4,
    min_strong_score: 60, min_acceptable_score: 50, min_fallback_score: 45,
  })
  const [busy, setBusy] = useState(false)
  const errors = validateSettingsInput(cfg)

  useEffect(() => {
    if (live) api.fetchSettings().then(setCfg).catch((e) => notify(translateError(e.message), 'error'))
  }, [live, notify])

  const save = async (e) => {
    e.preventDefault()
    if (errors.length) return notify(t(`admin.engine.error.${errors[0]}`), 'error')
    if (!live) return notify(t('admin.settingsSavedDemo'))
    setBusy(true)
    try {
      const keys = ['commission_rate', 'free_shipping_threshold', 'shipping_fee', 'recommendations_enabled', 'cross_brand_bonus',
        'weight_category', 'weight_color', 'weight_style', 'weight_silhouette', 'diversity_penalty',
        'min_strong_score', 'min_acceptable_score', 'min_fallback_score']
      await api.updateSettings(Object.fromEntries(keys.map((k) => [k, cfg[k]])))
      await reloadRecommendationConfig()
      notify(t('admin.settingsSaved'))
    } catch (err) {
      notify(translateError(err.message), 'error')
    } finally {
      setBusy(false)
    }
  }
  const num = (k) => (e) => setCfg({ ...cfg, [k]: Number(e.target.value) })

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Panel title={t('admin.marketplaceSettings')}>
        <form className="space-y-5 p-5" onSubmit={save}>
          <div><label htmlFor="comm" className="label">{t('admin.commission')}</label><input id="comm" type="number" value={cfg.commission_rate} onChange={num('commission_rate')} className="field" /></div>
          {/* delivery is arranged by each brand on WhatsApp; the stored fee values are kept unchanged for past orders */}
          <p className="border-s-2 border-teal bg-teal-soft/40 p-4 text-xs leading-relaxed text-ash">{t('admin.deliveryNote')}</p>
          <fieldset className="space-y-4 border-t border-ink/10 pt-5">
            <legend className="eyebrow text-ink">{t('admin.engine.title')}</legend>
            <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={cfg.recommendations_enabled} onChange={() => setCfg({ ...cfg, recommendations_enabled: !cfg.recommendations_enabled })} className="h-4 w-4 accent-ink" />{t('admin.showRecs')}</label>
            <div className="grid gap-4 sm:grid-cols-4">
              {['weight_category', 'weight_color', 'weight_style', 'weight_silhouette'].map((k) => (
                <div key={k}><label htmlFor={k} className="label">{t(`admin.engine.${k}`)}</label><input id={k} type="number" min="0" max="100" value={cfg[k]} onChange={num(k)} className="field" /></div>
              ))}
            </div>
            <p className="text-xs text-stone">{t('admin.engine.weightsNote')}</p>
            <div className="grid gap-4 sm:grid-cols-3">
              {['min_strong_score', 'min_acceptable_score', 'min_fallback_score'].map((k) => (
                <div key={k}><label htmlFor={k} className="label">{t(`admin.engine.${k}`)}</label><input id={k} type="number" min="0" max="100" value={cfg[k]} onChange={num(k)} className="field" /></div>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label htmlFor="cb" className="label">{t('admin.crossBonus')}</label><input id="cb" type="number" min="0" max="10" value={cfg.cross_brand_bonus} onChange={num('cross_brand_bonus')} className="field" /></div>
              <div><label htmlFor="dp" className="label">{t('admin.engine.diversity_penalty')}</label><input id="dp" type="number" min="0" max="10" value={cfg.diversity_penalty} onChange={num('diversity_penalty')} className="field" /></div>
            </div>
            <p className="text-xs text-stone">{t('admin.engine.sameBrandNote')}</p>
            <p className="text-xs text-stone">{t('admin.engine.thresholdsNote')}</p>
            {errors.length > 0 && <ul className="space-y-1 text-xs text-clay" role="alert">{errors.map((e) => <li key={e}>{t(`admin.engine.error.${e}`)}</li>)}</ul>}
            <Link to={`${BASE}/matching`} className="eyebrow inline-flex items-center gap-1 text-[0.6rem] hover:underline">{t('admin.engine.openDiagnostics')} <ArrowUpRight className="h-3 w-3" /></Link>
          </fieldset>
          <button disabled={busy} className="btn-dark">{busy ? t('common.saving') : t('admin.saveSettings')}</button>
        </form>
      </Panel>
      <Panel title={live ? t('admin.data') : t('admin.demoData')}>
        <div className="p-5">
          {live ? (
            <>
              <p className="text-sm text-ash">{t('admin.liveData')}</p>
              <button onClick={() => refresh().then(() => notify(t('admin.reloaded')))} className="btn-outline mt-5"><RotateCcw className="h-4 w-4" /> {t('admin.reload')}</button>
            </>
          ) : (
            <>
              <p className="text-sm text-ash">{t('admin.demoDataBody')}</p>
              <button onClick={() => { if (confirm(t('admin.resetConfirm'))) resetDemo() }} className="btn-outline mt-5"><RotateCcw className="h-4 w-4" /> {t('admin.reset')}</button>
            </>
          )}
        </div>
      </Panel>
    </div>
  )
}

export default function AdminDashboard() {
  const { brands } = useStore()
  const pending = brands.filter((b) => b.status === 'pending').length
  const nav = [
    { to: '', label: t('admin.nav.overview'), icon: LayoutDashboard },
    { to: 'applications', label: t('admin.nav.applications'), icon: ClipboardList, count: pending },
    { to: 'brands', label: t('admin.nav.brands'), icon: Store },
    { to: 'products', label: t('admin.nav.products'), icon: Package },
    { to: 'orders', label: t('admin.nav.orders'), icon: ShoppingBag },
    { to: 'accounts', label: t('admin.nav.accounts'), icon: UsersRound },
    { to: 'categories', label: t('admin.nav.categories'), icon: Tags },
    { to: 'matching', label: t('admin.nav.matching'), icon: Sparkles },
    { to: 'settings', label: t('admin.nav.settings'), icon: Settings },
  ]
  return (
    <DashboardShell
      title={t('admin.title')}
      badge={t('admin.badge')}
      base={BASE}
      nav={nav}
      sidebarFooter={<SidebarAccount demoNote={t('admin.demoNote')} />}
    >
      <Routes>
        <Route index element={<Overview />} />
        <Route path="applications" element={<Applications />} />
        <Route path="brands" element={<AllBrands />} />
        <Route path="products" element={<AllProducts />} />
        <Route path="orders" element={<Orders />} />
        <Route path="accounts" element={<AccountsPage />} />
        <Route path="categories" element={<Categories />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="matching" element={<MatchingDiagnostics />} />
      </Routes>
    </DashboardShell>
  )
}
