import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AtSign, ChevronDown, LogOut, Mail, MapPin, Package, Phone } from 'lucide-react'
import Img from '../components/Img.jsx'
import { ColorChip, EmptyState, PageLoader, StatusBadge } from '../components/ui.jsx'
import { t } from '../i18n/core.js'
import { translateError } from '../i18n/errors.js'
import { accountLabel, isInternalEmail, isValidUsername } from '../lib/username.js'
import { useStore } from '../store/StoreContext.jsx'
import { useAuth } from '../store/AuthContext.jsx'
import { DEMO_CUSTOMER } from '../data/orders.js'
import { lineColor } from '../data/taxonomy.js'
import { cx, formatDate, formatEGP, orderGrandTotal } from '../lib/format.js'

const STEPS = ['Processing', 'Shipped', 'Delivered']

function OrderCard({ order, open, onToggle }) {
  const { brandById } = useStore()
  const brands = [...new Set(order.items.map((i) => brandById[i.brandId]?.name ?? i.brandId))]
  const step = STEPS.indexOf(order.status)
  return (
    <li className="border border-ink/15 bg-white/50">
      <button onClick={onToggle} aria-expanded={open} className="grid w-full grid-cols-2 gap-4 p-5 text-start sm:grid-cols-[1.2fr_1fr_1fr_auto_auto] sm:items-center sm:p-6">
        <div>
          <p className="eyebrow text-[0.58rem] text-stone">{t('account.order')}</p>
          <p className="mt-1 font-semibold" dir="ltr">{order.id}</p>
        </div>
        <div>
          <p className="eyebrow text-[0.58rem] text-stone">{t('account.placed')}</p>
          <p className="mt-1 text-sm">{formatDate(order.date)}</p>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <p className="eyebrow text-[0.58rem] text-stone">{t('nav.brands')}</p>
          <p className="mt-1 truncate text-sm">{brands.join(' · ')}</p>
        </div>
        <div className="flex items-center gap-3">
          <StatusBadge status={order.status} />
        </div>
        <div className="flex items-center justify-end gap-4">
          <span className="font-semibold tabular-nums">{formatEGP(orderGrandTotal(order))}</span>
          <ChevronDown className={cx('h-4 w-4 transition-transform', open && 'rotate-180')} />
        </div>
      </button>
      {open && (
        <div className="animate-fade-in border-t border-ink/10 p-5 sm:p-6">
          {order.status !== 'Cancelled' && (
            <ol className="mb-6 grid grid-cols-3 gap-2" aria-label={t('account.progress')}>
              {STEPS.map((s, i) => (
                <li key={s}>
                  <div className={cx('h-1', i <= step ? 'bg-teal' : 'bg-ink/10')} />
                  <p className={cx('mt-2 text-[0.65rem] uppercase tracking-[0.14em]', i <= step ? 'text-ink' : 'text-stone')}>{t(`status.${s}`)}</p>
                </li>
              ))}
            </ol>
          )}
          <ul className="divide-y divide-ink/10">
            {order.items.map((i) => (
              <li key={(i.itemId ?? i.productId) + i.size + (i.variantId ?? i.color)} className="flex items-center gap-4 py-3">
                <Img src={i.image} alt="" w={160} className="h-16 w-12 shrink-0 bg-paper" />
                <div className="min-w-0 flex-1">
                  <p className="eyebrow text-[0.55rem] text-stone">{brandById[i.brandId]?.name ?? i.brandId}</p>
                  <Link to={`/product/${i.productId}`} className="text-sm font-medium hover:underline">{i.name}</Link>
                  <p className="flex flex-wrap items-center gap-x-2 text-xs text-ash"><ColorChip {...lineColor(i)} /> · {i.size} · {t('common.qtyN', { n: i.qty })}</p>
                </div>
                <p className="text-sm tabular-nums">{formatEGP(i.price * i.qty)}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  )
}

function ProfilePanel() {
  const auth = useAuth()
  const { notify } = useStore()
  const p = auth.profile ?? {}
  const [edit, setEdit] = useState(false)
  const [f, setF] = useState({})
  const [busy, setBusy] = useState(false)
  const internal = isInternalEmail(auth.user?.email)
  const name = p.full_name || accountLabel(auth.user?.email, p.username)
  const initials = (name || '?').split(/[\s@]/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('')

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      const username = (f.username ?? '').trim()
      if (username && !isValidUsername(username)) { notify(t('validation.username'), 'error'); return }
      if (!username && internal) { notify(t('account.usernameRequired'), 'error'); return } // no email to sign in with
      await auth.saveProfile({ full_name: f.full_name, username: username || null, phone: f.phone, address: f.address, city: f.city })
      notify(t('account.profileSaved'))
      setEdit(false)
    } catch (err) {
      notify(translateError(err.message), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="mt-6 flex items-center gap-4">
        <div className="flex h-16 w-16 items-center justify-center bg-ink font-display text-2xl font-bold text-bone">{initials}</div>
        <div className="min-w-0">
          <h1 className="display truncate text-4xl">{name}</h1>
          <p className="text-xs text-stone">
            {auth.isAdmin ? t('account.roleAdmin') : auth.isBrandMember ? t('account.rolePartner') : t('account.roleCustomer')}
            {p.created_at && ` · ${t('account.since', { date: formatDate(p.created_at.slice(0, 10)) })}`}
          </p>
        </div>
      </div>
      {edit ? (
        <form onSubmit={save} className="mt-8 space-y-4 border-y border-ink/10 py-6">
          <div>
            <label htmlFor="pf-username" className="label">{t('fields.username')} <span className="normal-case tracking-normal text-stone">({t('common.optional')})</span></label>
            <input id="pf-username" value={f.username ?? ''} onChange={(e) => setF({ ...f, username: e.target.value })} autoComplete="username" autoCapitalize="none" spellCheck={false} dir="ltr" maxLength={30} className="field" />
            <p className="mt-1.5 text-xs text-stone">{t('account.usernameHint')}</p>
          </div>
          {[['full_name', t('fields.fullName'), 'name'], ['phone', t('fields.phone'), 'tel'], ['address', t('fields.address'), 'street-address'], ['city', t('fields.city'), 'address-level2']].map(([k, l, ac]) => (
            <div key={k}>
              <label htmlFor={`pf-${k}`} className="label">{l}</label>
              <input id={`pf-${k}`} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} autoComplete={ac} className="field" />
            </div>
          ))}
          <div className="flex gap-2">
            <button disabled={busy} className="btn-dark">{busy ? t('common.saving') : t('common.save')}</button>
            <button type="button" onClick={() => setEdit(false)} className="btn-outline">{t('common.cancel')}</button>
          </div>
        </form>
      ) : (
        <ul className="mt-8 space-y-3 border-y border-ink/10 py-6 text-sm text-ash">
          {!internal && <li className="flex items-center gap-3"><Mail className="h-4 w-4" /><span dir="ltr">{auth.user?.email}</span></li>}
          <li className="flex items-center gap-3"><AtSign className="h-4 w-4" />{p.username ? <span dir="ltr">{p.username}</span> : <span className="text-stone">{t('account.addUsername')}</span>}</li>
          <li className="flex items-center gap-3"><Phone className="h-4 w-4" />{p.phone || <span className="text-stone">{t('account.addPhone')}</span>}</li>
          <li className="flex items-start gap-3"><MapPin className="mt-0.5 h-4 w-4" />{p.address || p.city ? <span>{p.address}<br />{p.city}</span> : <span className="text-stone">{t('account.addAddress')}</span>}</li>
          <li><button onClick={() => { setF(p); setEdit(true) }} className="text-xs uppercase tracking-[0.14em] text-ink underline underline-offset-4">{t('account.editDetails')}</button></li>
        </ul>
      )}
      <div className="mt-6 flex flex-wrap gap-2">
        {auth.isAdmin && <Link to="/admin" className="btn-dark px-4 py-2.5 text-[0.62rem]">{t('footer.adminDashboard')}</Link>}
        {(auth.isBrandMember || auth.isAdmin) && <Link to="/brand-dashboard" className="btn-outline px-4 py-2.5 text-[0.62rem]">{t('footer.brandDashboard')}</Link>}
        <button onClick={auth.signOut} className="btn-outline px-4 py-2.5 text-[0.62rem]"><LogOut className="h-3.5 w-3.5" /> {t('auth.signOut')}</button>
      </div>
    </>
  )
}

/** The signed-in user's brand applications and their review status. */
function MyApplications() {
  const auth = useAuth()
  const { brands } = useStore()
  const mine = brands.filter((b) => (auth.enabled ? b.appliedBy && b.appliedBy === auth.user?.id : b.appliedBy === 'demo-user'))
  if (!mine.length) return null
  return (
    <div className="mt-6 border border-ink/15 bg-white/50 p-4">
      <p className="eyebrow text-[0.6rem] text-ink">{t('account.applications')}</p>
      <ul className="mt-3 space-y-3">
        {mine.map((b) => {
          const linked = auth.brandUuids?.includes(b.uuid)
          return (
            <li key={b.id} className="text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold">{b.name}</span>
                <StatusBadge status={b.status} />
              </div>
              <p className="mt-1 text-xs text-stone">{t('account.submitted', { date: formatDate((b.submittedAt ?? b.joinedAt).slice(0, 10)) })}</p>
              {b.status === 'pending' && <p className="mt-1 text-xs text-ash">{t('account.appPending')}</p>}
              {b.status === 'rejected' && <p className="mt-1 text-xs text-ash">{b.reviewNote ? t('account.appRejectedNote', { note: b.reviewNote }) : t('account.appRejected')}</p>}
              {b.status === 'approved' && (
                linked || !auth.enabled
                  ? <Link to="/brand-dashboard" className="mt-2 inline-block text-xs uppercase tracking-[0.14em] text-teal underline underline-offset-4">{t('account.openDashboard')}</Link>
                  : <button onClick={auth.refreshProfile} className="mt-2 text-xs uppercase tracking-[0.14em] text-teal underline underline-offset-4">{t('auth.checkAgain')}</button>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function DemoProfile() {
  return (
    <>
      <div className="mt-6 flex items-center gap-4">
        <div className="flex h-16 w-16 items-center justify-center bg-ink font-display text-2xl font-bold text-bone">LH</div>
        <div>
          <h1 className="display text-4xl">{DEMO_CUSTOMER.name}</h1>
          <p className="text-xs text-stone">{t('account.since', { date: formatDate(DEMO_CUSTOMER.memberSince) })}</p>
        </div>
      </div>
      <ul className="mt-8 space-y-3 border-y border-ink/10 py-6 text-sm text-ash">
        <li className="flex items-center gap-3"><Mail className="h-4 w-4" />{DEMO_CUSTOMER.email}</li>
        <li className="flex items-center gap-3"><Phone className="h-4 w-4" />{DEMO_CUSTOMER.phone}</li>
        <li className="flex items-start gap-3"><MapPin className="mt-0.5 h-4 w-4" />{DEMO_CUSTOMER.address}<br />{DEMO_CUSTOMER.city}</li>
      </ul>
    </>
  )
}

export default function Account() {
  const { ready, orders } = useStore()
  const auth = useAuth()
  // Supabase: RLS returns the user's own orders (admins see all, so filter by owner).
  const mine = auth.enabled
    ? orders.filter((o) => o.customerId === auth.user?.id)
    : orders.filter((o) => o.customer.email === DEMO_CUSTOMER.email || o.demo)
  const [open, setOpen] = useState(null)
  const spent = mine.filter((o) => o.status !== 'Cancelled').reduce((s, o) => s + orderGrandTotal(o), 0)
  const openId = open ?? mine[0]?.id

  return (
    <div className="mx-auto max-w-[1400px] px-5 py-14 sm:px-10">
      <div className="grid gap-12 lg:grid-cols-[340px_1fr]">
        <aside>
          <p className="eyebrow text-stone">{t('account.title')}{!auth.enabled && ` · ${t('account.demoProfile')}`}</p>
          {auth.enabled ? <ProfilePanel /> : <DemoProfile />}
          <MyApplications />
          <dl className="mt-6 grid grid-cols-2 gap-px bg-ink/10">
            <div className="bg-bone p-4"><dt className="eyebrow text-[0.55rem] text-stone">{t('account.orders')}</dt><dd className="display mt-1 text-4xl">{mine.length}</dd></div>
            <div className="bg-bone p-4"><dt className="eyebrow text-[0.55rem] text-stone">{t('account.spent')}</dt><dd className="mt-2 text-sm font-semibold">{formatEGP(spent)}</dd></div>
          </dl>
        </aside>

        <section>
          <h2 className="display text-6xl sm:text-8xl">{t('account.myOrders')}</h2>
          {!ready ? (
            <PageLoader label={t('account.loadingOrders')} />
          ) : mine.length === 0 ? (
            <div className="mt-8"><EmptyState icon={Package} title={t('account.noOrders')} action={<Link to="/shop" className="btn-dark">{t('cart.startShopping')}</Link>} /></div>
          ) : (
            <ul className="mt-8 space-y-3">
              {mine.map((o) => <OrderCard key={o.id} order={o} open={openId === o.id} onToggle={() => setOpen(openId === o.id ? '' : o.id)} />)}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
