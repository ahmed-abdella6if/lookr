import { useEffect, useMemo, useState } from 'react'
import { Link, Route, Routes, useNavigate } from 'react-router-dom'
import {
  ArrowUpRight, BarChart3, Boxes, LayoutDashboard, Minus, Package, Pencil, Plus, ShoppingBag, Store, Trash2, Upload,
} from 'lucide-react'
import { BarChart, DashboardShell, Modal, Panel, SelectFilter, SidebarAccount, StatCard, Table } from '../../components/dashboard.jsx'
import Img from '../../components/Img.jsx'
import BrandWordmark from '../../components/BrandWordmark.jsx'
import { ColorChip, EmptyState, StatusBadge } from '../../components/ui.jsx'
import ProductForm, { emptyProduct, fromFormState, toFormState } from './ProductForm.jsx'
import { useStore } from '../../store/StoreContext.jsx'
import { useAuth } from '../../store/AuthContext.jsx'
import { FULFILLMENT_STATUSES } from '../../data/orders.js'
import { categoryLabel, colorLabel, lineColor } from '../../data/taxonomy.js'
import { cx, formatDate, formatEGP } from '../../lib/format.js'
import { t } from '../../i18n/core.js'
import WhatsAppField from '../../components/WhatsAppField.jsx'
import GoogleReviewField from '../../components/GoogleReviewField.jsx'
import { normalizeGoogleReviewUrl } from '../../lib/googleReview.js'
import { readImageFile } from '../../lib/image.js'
import { normalizeWhatsApp } from '../../lib/whatsapp.js'

const BASE = '/brand-dashboard'
const LOW_STOCK = 5
const ACTIVE_BRAND_KEY = 'lookr.brandDashboard.brand'

// Scope everything to the selected brand. Other brands' data never reaches these views.
// Supabase mode reads orders through brand_order_lines(), which only returns this brand's lines.
function useBrandScope(brandId) {
  const { mode, products, orders, brandOrders: remoteOrders, loadBrandOrders, ready } = useStore()
  const isRemote = mode === 'supabase'
  useEffect(() => {
    if (isRemote && ready && brandId) loadBrandOrders(brandId)
  }, [isRemote, ready, brandId, loadBrandOrders])
  return useMemo(() => {
    const own = products.filter((p) => p.brandId === brandId)
    const brandOrders = isRemote
      ? remoteOrders[brandId] ?? []
      : orders
          .map((o) => ({ ...o, items: o.items.filter((i) => i.brandId === brandId) }))
          .filter((o) => o.items.length)
    const live = brandOrders.filter((o) => o.status !== 'Cancelled')
    const sales = live.reduce((s, o) => s + o.items.reduce((sum, i) => sum + i.price * i.qty, 0), 0)
    const units = live.reduce((s, o) => s + o.items.reduce((sum, i) => sum + i.qty, 0), 0)
    // low stock looks at each colour when a product has variants
    const lowStock = own.flatMap((p) =>
      p.variants?.length
        ? p.variants.filter((v) => v.stock <= LOW_STOCK).map((v) => ({ key: `${p.id}-${v.id}`, name: p.name, colour: v, stock: v.stock }))
        : p.stock <= LOW_STOCK ? [{ key: p.id, name: p.name, stock: p.stock }] : [],
    )
    return { own, brandOrders, live, sales, units, lowStock }
  }, [products, orders, remoteOrders, isRemote, brandId])
}

const stockStatus = (stock, hidden) => (stock === 0 ? 'Out of stock' : stock <= LOW_STOCK ? 'Low stock' : hidden ? 'hidden' : 'active')

function Overview({ brand, scope }) {
  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden bg-ink p-6 text-bone sm:p-8">
        <Img src={brand.campaign} alt="" w={900} className="absolute inset-y-0 end-0 w-1/2 opacity-40" />
        <div className="relative">
          <p className="eyebrow text-bone/50">{t('brandDash.welcome')}</p>
          <BrandWordmark brand={brand} size="text-5xl sm:text-6xl" className="mt-3 block" />
          <p className="mt-3 max-w-md text-sm text-bone/70">{brand.tagline} · {brand.city}. {t('brandDash.eligible')}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link to={`${BASE}/products/new`} className="btn-light"><Plus className="h-4 w-4" /> {t('brandDash.addProduct')}</Link>
            <Link to={`/brands/${brand.id}`} className="btn border border-bone/30 text-bone hover:bg-bone hover:text-ink">{t('brandDash.viewStorefront')} <ArrowUpRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-px bg-ink/10 lg:grid-cols-4">
        <StatCard label={t('brandDash.products')} value={scope.own.length} note={t('brandDash.liveN', { n: scope.own.filter((p) => p.status === 'active').length })} />
        <StatCard label={t('admin.totalOrders')} value={scope.brandOrders.length} note={t('brandDash.needFulfilment', { n: scope.brandOrders.filter((o) => o.items.some((i) => i.fulfillment === 'New')).length })} />
        <StatCard label={t('brandDash.sales')} value={formatEGP(scope.sales)} note={t('brandDash.unitsSold', { n: scope.units })} accent />
        <StatCard label={t('brandDash.lowStockItems')} value={scope.lowStock.length} note={t('brandDash.unitsLeft', { n: LOW_STOCK })} />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title={t('brandDash.lowStock')} action={<Link to={`${BASE}/inventory`} className="eyebrow text-[0.6rem] hover:underline">{t('brandDash.inventory')}</Link>}>
          {scope.lowStock.length === 0 ? <p className="p-5 text-sm text-ash">{t('brandDash.wellStocked')}</p> : (
            <ul className="divide-y divide-ink/[0.07]">
              {scope.lowStock.map((row) => (
                <li key={row.key} className="flex items-center justify-between gap-4 px-5 py-3">
                  <span className="flex flex-wrap items-center gap-2 text-sm">{row.name}{row.colour && <span className="text-stone">· <ColorChip name={row.colour.name} hex={row.colour.hex} /></span>}</span>
                  <span className="flex items-center gap-3"><StatusBadge status={stockStatus(row.stock)} /><span className="tabular-nums text-sm">{row.stock}</span></span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={t('brandDash.recentOrders')} action={<Link to={`${BASE}/orders`} className="eyebrow text-[0.6rem] hover:underline">{t('admin.allOrders')}</Link>}>
          {scope.brandOrders.length === 0 ? <p className="p-5 text-sm text-ash">{t('account.noOrders')}</p> : (
            <ul className="divide-y divide-ink/[0.07]">
              {scope.brandOrders.slice(0, 5).map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-4 px-5 py-3">
                  <div><p className="text-sm font-semibold" dir="ltr">{o.id}</p><p className="text-xs text-stone">{formatDate(o.date)} · {t('brandDash.itemsN', { n: o.items.length })}</p></div>
                  <StatusBadge status={o.items[0].fulfillment} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}

function Products({ brand, scope }) {
  const { updateProduct, deleteProduct, notify } = useStore()
  const [editing, setEditing] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [view, setView] = useState('grid')
  const product = editing && scope.own.find((p) => p.id === editing)

  return (
    <Panel
      title={t('brandDash.productsN', { n: scope.own.length })}
      action={
        <div className="flex gap-2">
          <SelectFilter label={t('brandDash.view')} value={view} onChange={setView} options={[['grid', t('brandDash.grid')], ['table', t('brandDash.table')]]} />
          <Link to={`${BASE}/products/new`} className="btn-dark px-3 py-2 text-[0.6rem]"><Plus className="h-3.5 w-3.5" /> {t('brandDash.addProduct')}</Link>
        </div>
      }
    >
      {scope.own.length === 0 ? (
        <div className="p-5"><EmptyState icon={Package} title={t('brandDash.noProducts')} action={<Link to={`${BASE}/products/new`} className="btn-dark">{t('brandDash.addFirst')}</Link>} /></div>
      ) : view === 'grid' ? (
        <div className="grid grid-cols-2 gap-px bg-ink/10 sm:grid-cols-3 xl:grid-cols-4">
          {scope.own.map((p) => (
            <div key={p.id} className="flex flex-col bg-bone p-4">
              <div className="relative aspect-[4/5]" style={{ background: p.stage }}>
                {p.images[0] && <Img src={p.images[0].src} alt={p.images[0].alt} w={400} blend={p.images[0].kind === 'cutout'} className="absolute inset-0" imgClassName={p.images[0].kind === 'cutout' ? 'object-contain p-3' : ''} />}
                <span className="absolute start-2 top-2"><StatusBadge status={stockStatus(p.stock, p.status === 'hidden')} /></span>
              </div>
              <p className="eyebrow mt-3 text-[0.55rem] text-stone">{categoryLabel(p.category)}</p>
              <p className="truncate text-sm font-medium">{p.name}</p>
              <p className="text-xs text-ash">{formatEGP(p.price)} · {t('brandDash.inStock', { n: p.stock })}</p>
              {p.variants?.length > 0 && (
                <p className="mt-1.5 flex gap-1">{p.variants.map((v) => <span key={v.id} title={`${v.name} · ${v.stock}`} className="h-3 w-3 border border-ink/20" style={{ background: v.hex }} />)}</p>
              )}
              <div className="mt-3 flex gap-1">
                <button onClick={() => setEditing(p.id)} className="btn-outline flex-1 px-2 py-2 text-[0.58rem]"><Pencil className="h-3 w-3" /> {t('common.edit')}</button>
                <button onClick={() => setConfirm(p)} className="btn-outline px-2.5 py-2 text-[0.58rem]" aria-label={t('brandDash.deleteX', { name: p.name })}><Trash2 className="h-3 w-3" /></button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Table head={[t('admin.product'), t('admin.category'), t('admin.colours'), t('product.size'), t('admin.price'), t('admin.stock'), '']}>
          {scope.own.map((p) => (
            <tr key={p.id} className="hover:bg-white/60">
              <td className="px-5 py-3 font-medium">{p.name}</td>
              <td className="px-5 py-3 text-ash">{categoryLabel(p.category)}</td>
              <td className="px-5 py-3 text-ash">{p.variants?.length ? p.variants.map((v) => v.name).join('، ') : p.colors.map(colorLabel).join(', ')}</td>
              <td className="px-5 py-3 text-ash">{p.sizes.join(' ')}</td>
              <td className="px-5 py-3 tabular-nums">{formatEGP(p.price)}</td>
              <td className="px-5 py-3 tabular-nums">{p.stock}</td>
              <td className="px-5 py-3"><div className="flex gap-1"><button onClick={() => setEditing(p.id)} className="btn-ghost px-2 py-1 text-[0.6rem]">{t('common.edit')}</button><button onClick={() => setConfirm(p)} className="btn-ghost px-2 py-1 text-[0.6rem] text-clay">{t('common.delete')}</button></div></td>
            </tr>
          ))}
        </Table>
      )}

      {product && (
        <Modal title={t('brandDash.editProduct')} onClose={() => setEditing(null)} wide>
          <ProductForm
            initial={toFormState(product)}
            submitLabel={t('brandDash.saveChanges')}
            onCancel={() => setEditing(null)}
            onSubmit={async (f) => {
              const ok = await updateProduct(product.id, fromFormState(f, product))
              if (ok) {
                setEditing(null)
                notify(t('toast.productUpdated', { name: f.name }))
              }
            }}
          />
        </Modal>
      )}
      {confirm && (
        <Modal title={t('brandDash.deleteTitle')} onClose={() => setConfirm(null)}>
          <p className="text-sm text-ash">{t('brandDash.deleteBody', { name: confirm.name, brand: brand.name })}</p>
          <div className="mt-6 flex gap-2">
            <button onClick={async () => { const name = confirm.name; setConfirm(null); if (await deleteProduct(confirm.id)) notify(t('toast.productDeleted', { name })) }} className="btn-dark"><Trash2 className="h-4 w-4" /> {t('common.delete')}</button>
            <button onClick={() => setConfirm(null)} className="btn-outline">{t('common.cancel')}</button>
          </div>
        </Modal>
      )}
    </Panel>
  )
}

function AddProduct({ brand }) {
  const { addProduct, notify } = useStore()
  const navigate = useNavigate()
  return (
    <Panel title={t('brandDash.addTo', { name: brand.name })}>
      <div className="p-5">
        <ProductForm
          initial={emptyProduct(brand)}
          submitLabel={t('brandDash.publish')}
          onCancel={() => navigate(`${BASE}/products`)}
          onSubmit={async (f) => {
            try {
              const id = await addProduct({ ...fromFormState(f), brandId: brand.id, details: [t('brandDash.addedVia')] })
              notify(brand.status === 'approved' ? t('toast.publishedLive', { name: f.name }) : t('toast.published', { name: f.name }))
              navigate(`${BASE}/products`, { state: { created: id } })
            } catch {
              /* error already shown as a toast; stay on the form */
            }
          }}
        />
      </div>
    </Panel>
  )
}

function Orders({ brand, scope }) {
  const { setBrandFulfillment, notify } = useStore()
  const [open, setOpen] = useState(null)
  return (
    <Panel title={t('brandDash.ordersTitle', { name: brand.name, n: scope.brandOrders.length })}>
      {scope.brandOrders.length === 0 ? (
        <div className="p-5"><EmptyState icon={ShoppingBag} title={t('account.noOrders')}>{t('brandDash.ordersEmpty')}</EmptyState></div>
      ) : (
        <ul className="divide-y divide-ink/[0.07]">
          {scope.brandOrders.map((o) => {
            const status = o.items[0].fulfillment
            const subtotal = o.items.reduce((s, i) => s + i.price * i.qty, 0)
            return (
              <li key={o.id}>
                <div className="grid items-center gap-3 p-5 sm:grid-cols-[1fr_1fr_auto_auto_auto]">
                  <button onClick={() => setOpen(open === o.id ? null : o.id)} className="text-start" aria-expanded={open === o.id}>
                    <p className="font-semibold hover:underline" dir="ltr">{o.id}</p>
                    <p className="text-xs text-stone">{formatDate(o.date)} · {o.status === 'Cancelled' ? t('brandDash.cancelledByCustomer') : t('brandDash.orderStatus', { status: t(`status.${o.status}`) })}</p>
                  </button>
                  <p className="text-sm text-ash">{t('brandDash.unitsCity', { n: o.items.reduce((s, i) => s + i.qty, 0), city: o.customer.city })}</p>
                  <span className="text-sm tabular-nums">{formatEGP(subtotal)}</span>
                  <StatusBadge status={status} />
                  <SelectFilter
                    label={t('brandDash.fulfilmentFor', { id: o.id })}
                    value={status}
                    onChange={async (s) => { if (await setBrandFulfillment(o.id, brand.id, s)) notify(t('toast.fulfilment', { id: o.id, status: t(`status.${s}`) })) }}
                    options={FULFILLMENT_STATUSES.map((s) => [s, t(`status.${s}`)])}
                  />
                </div>
                {open === o.id && (
                  <div className="animate-fade-in bg-white/50 px-5 pb-5">
                    <ul className="divide-y divide-ink/[0.07]">
                      {o.items.map((i) => (
                        <li key={(i.itemId ?? i.productId) + i.size + (i.variantId ?? i.color)} className="flex items-center gap-4 py-3">
                          <Img src={i.image} alt="" w={140} className="h-14 w-11 shrink-0 bg-paper" />
                          <div className="flex-1">
                            <p className="text-sm font-medium">{i.name}</p>
                            <p className="flex flex-wrap items-center gap-x-2 text-xs text-ash"><ColorChip {...lineColor(i)} /> · {t('cart.sizeX', { size: i.size })} · {t('common.qtyN', { n: i.qty })}</p>
                          </div>
                          <span className="text-sm tabular-nums">{formatEGP(i.price * i.qty)}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 text-xs text-stone">{t('admin.shipTo')}: {o.customer.name}, {o.customer.address}, {o.customer.city} · <span dir="ltr">{o.customer.phone}</span></p>
                    <p className="mt-1 text-xs text-stone">{t('brandDash.otherBrandsHidden')}</p>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

function StockStepper({ id, label, value, onChange }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex items-center border border-ink/15">
        <button onClick={() => onChange(Math.max(0, value - 1))} className="p-2 hover:bg-ink/5" aria-label={t('brandDash.decreaseStock', { name: label })}><Minus className="h-3.5 w-3.5" /></button>
        <label className="sr-only" htmlFor={id}>{t('brandDash.stockFor', { name: label })}</label>
        <input id={id} type="number" min="0" value={value} onChange={(e) => onChange(Math.max(0, +e.target.value || 0))} className="w-14 bg-transparent text-center text-sm tabular-nums focus:outline-none" />
        <button onClick={() => onChange(value + 1)} className="p-2 hover:bg-ink/5" aria-label={t('brandDash.increaseStock', { name: label })}><Plus className="h-3.5 w-3.5" /></button>
      </div>
      <button onClick={() => onChange(value + 10)} className="text-xs uppercase tracking-[0.12em] text-ash hover:text-ink">+10</button>
    </div>
  )
}

function Inventory({ scope }) {
  const { updateProduct, updateVariantStock } = useStore()
  return (
    <Panel title={t('brandDash.inventory')}>
      <Table head={[t('admin.product'), t('product.size'), t('admin.status'), t('admin.stock'), t('brandDash.adjust')]}>
        {scope.own.map((p) =>
          p.variants?.length ? (
            p.variants.map((v, vi) => (
              <tr key={`${p.id}-${v.id}`} className={cx('hover:bg-white/60', vi > 0 && 'border-t-0')}>
                <td className="px-5 py-3">
                  {vi === 0 && <p className="font-medium">{p.name}</p>}
                  <p className="mt-0.5 text-xs text-ash"><ColorChip name={v.name} hex={v.hex} /></p>
                </td>
                <td className="px-5 py-3 text-ash">{vi === 0 ? p.sizes.join(' · ') : ''}</td>
                <td className="px-5 py-3"><StatusBadge status={stockStatus(v.stock, p.status === 'hidden')} /></td>
                <td className={cx('px-5 py-3 text-lg font-semibold tabular-nums', v.stock <= LOW_STOCK && 'text-clay')}>{v.stock}</td>
                <td className="px-5 py-3">
                  <StockStepper id={`stock-${p.id}-${v.id}`} label={`${p.name} — ${v.name}`} value={v.stock} onChange={(n) => updateVariantStock(p.id, v.id, n)} />
                </td>
              </tr>
            ))
          ) : (
            <tr key={p.id} className="hover:bg-white/60">
              <td className="px-5 py-3"><p className="font-medium">{p.name}</p><p className="text-xs text-stone">{categoryLabel(p.category)}</p></td>
              <td className="px-5 py-3 text-ash">{p.sizes.join(' · ')}</td>
              <td className="px-5 py-3"><StatusBadge status={stockStatus(p.stock, p.status === 'hidden')} /></td>
              <td className={cx('px-5 py-3 text-lg font-semibold tabular-nums', p.stock <= LOW_STOCK && 'text-clay')}>{p.stock}</td>
              <td className="px-5 py-3">
                <StockStepper id={`stock-${p.id}`} label={p.name} value={p.stock} onChange={(n) => updateProduct(p.id, { stock: n })} />
              </td>
            </tr>
          ),
        )}
      </Table>
    </Panel>
  )
}

function Profile({ brand }) {
  const { patchBrand, notify } = useStore()
  const [f, setF] = useState({ name: brand.name, tagline: brand.tagline, description: brand.description, logoUpload: brand.logoUpload ?? '', whatsapp: brand.whatsapp ? `+${brand.whatsapp}` : '', googleReviewUrl: brand.googleReviewUrl ?? '' })
  const [waError, setWaError] = useState(null)
  const [reviewError, setReviewError] = useState(null)
  const onFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const logoUpload = await readImageFile(file)
      setF((s) => ({ ...s, logoUpload }))
    } catch (err) {
      notify(t(err.message === 'type' ? 'validation.imageType' : 'validation.imageSize'), 'error')
    }
  }
  const preview = { ...brand, ...f, logoUpload: f.logoUpload || undefined }
  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
      <Panel title={t('brandDash.profile')}>
        <form
          className="grid gap-5 p-5"
          onSubmit={async (e) => {
            e.preventDefault()
            // the number customers' orders go to: required and validated (the database checks again)
            const whatsapp = normalizeWhatsApp(f.whatsapp)
            if (!whatsapp) return setWaError(t('validation.whatsapp'))
            setWaError(null)
            // optional Google review link: empty clears it, anything else must be a Google Maps / review URL
            const googleReviewUrl = f.googleReviewUrl.trim() ? normalizeGoogleReviewUrl(f.googleReviewUrl) : null
            if (f.googleReviewUrl.trim() && !googleReviewUrl) return setReviewError(t('validation.googleReview'))
            setReviewError(null)
            if (await patchBrand(brand.id, { ...f, whatsapp, googleReviewUrl, name: f.name.toUpperCase(), logoUpload: f.logoUpload || undefined })) notify(t('toast.profileUpdated'))
          }}
        >
          <div><label htmlFor="bp-name" className="label">{t('partner.brandName')}</label><input id="bp-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className="field" required /></div>
          <div><label htmlFor="bp-tag" className="label">{t('brandDash.tagline')}</label><input id="bp-tag" value={f.tagline} onChange={(e) => setF({ ...f, tagline: e.target.value })} className="field" /></div>
          <WhatsAppField id="bp-whatsapp" value={f.whatsapp} onChange={(v) => setF({ ...f, whatsapp: v })} error={waError} />
          <div>
            <GoogleReviewField id="bp-google" value={f.googleReviewUrl} onChange={(v) => setF({ ...f, googleReviewUrl: v })} error={reviewError} />
            {!brand.googleReviewUrl && <p className="mt-1 text-xs text-ash" role="note">{t('brandDash.reviewMissing')}</p>}
          </div>
          <div><label htmlFor="bp-desc" className="label">{t('form.description')}</label><textarea id="bp-desc" rows={5} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className="field resize-none" /></div>
          <div>
            <span className="label">{t('brandDash.logo')}</span>
            <div className="flex flex-wrap items-center gap-3">
              <label className="btn-outline cursor-pointer"><Upload className="h-4 w-4" /> {t('partner.uploadLogo')}<input type="file" accept="image/*" onChange={onFile} className="sr-only" /></label>
              {f.logoUpload && <button type="button" onClick={() => setF({ ...f, logoUpload: '' })} className="text-xs uppercase tracking-[0.12em] text-ash hover:text-ink">{t('brandDash.useWordmark')}</button>}
            </div>
          </div>
          <div><button className="btn-dark">{t('brandDash.saveProfile')}</button></div>
        </form>
      </Panel>
      <Panel title={t('brandDash.preview')}>
        <div className="relative aspect-[4/5]" style={{ background: brand.accent }}>
          <Img src={brand.campaign} alt="" w={700} className="absolute inset-0" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink/60 to-transparent" />
          <div className="absolute bottom-5 start-5 end-5 text-bone">
            <span className="eyebrow text-bone/60">{f.tagline}</span>
            <div className="mt-2"><BrandWordmark brand={{ ...preview, name: f.name.toUpperCase() }} size="text-4xl" /></div>
            <p className="mt-2 line-clamp-3 text-xs text-bone/80">{f.description}</p>
          </div>
        </div>
      </Panel>
    </div>
  )
}

function Analytics({ scope }) {
  const byProduct = scope.own
    .map((p) => ({ p, units: scope.live.flatMap((o) => o.items).filter((i) => i.productId === p.id).reduce((s, i) => s + i.qty, 0) }))
    .sort((a, b) => b.units - a.units)
  const maxUnits = Math.max(1, ...byProduct.map((x) => x.units))
  const october = scope.live.filter((o) => o.date.startsWith('2026-10')).reduce((s, o) => s + o.items.reduce((sum, i) => sum + i.price * i.qty, 0), 0)
  // mock traffic + sales trend with the current month derived from orders
  const trend = [['May', 6200], ['Jun', 7900], ['Jul', 7100], ['Aug', 9400], ['Sep', 11200], ['Oct', 4000 + october]].map(([m, value]) => ({ label: t(`months.${m}`), value }))
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-px bg-ink/10 lg:grid-cols-4">
        <StatCard label={t('brandDash.visits')} value="4.8K" note={t('brandDash.mockAnalytics')} />
        <StatCard label={t('brandDash.impressions')} value="1.2K" note={t('brandDash.impressionsNote')} />
        <StatCard label={t('brandDash.viaBuilder')} value="18%" note={t('brandDash.viaBuilderNote')} accent />
        <StatCard label={t('brandDash.aov')} value={formatEGP(scope.brandOrders.length ? scope.sales / Math.max(1, scope.live.length) : 0)} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Panel title={t('admin.monthlySales')}><BarChart data={trend} format={formatEGP} height={220} label={t('admin.monthlySales')} /></Panel>
        <Panel title={t('brandDash.unitsByProduct')}>
          <ul className="space-y-4 p-5">
            {byProduct.map(({ p, units }) => (
              <li key={p.id}>
                <div className="flex justify-between gap-4 text-sm"><span className="truncate">{p.name}</span><span className="tabular-nums text-ash">{units}</span></div>
                <div className="mt-1.5 h-1.5 bg-ink/[0.07]"><div className="h-full rounded-e-[4px] bg-ink/70" style={{ width: `${(units / maxUnits) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  )
}

export default function BrandDashboard() {
  const { brands, ready } = useStore()
  const auth = useAuth()
  // Demo: any live brand. Supabase: the user's own brands (admins may open any).
  const selectable = brands.filter((b) =>
    auth.enabled && !auth.isAdmin ? auth.brandUuids.includes(b.uuid) : b.status === 'approved' || b.status === 'suspended',
  )
  const [brandId, setBrandId] = useState(() => {
    try {
      return localStorage.getItem(ACTIVE_BRAND_KEY) || 'northline'
    } catch {
      return 'northline'
    }
  })
  const brand = selectable.find((b) => b.id === brandId) ?? selectable[0]
  const scope = useBrandScope(brand?.id)

  const switchBrand = (id) => {
    setBrandId(id)
    try { localStorage.setItem(ACTIVE_BRAND_KEY, id) } catch { /* ignore */ }
  }

  if (!brand) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-bone px-5 text-center">
        {ready ? (
          <>
            <h1 className="display text-5xl">{t('brandDash.noBrand')}</h1>
            <p className="max-w-sm text-sm text-ash">{t('brandDash.noBrandBody')}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/" className="btn-dark">{t('common.backToStore')}</Link>
              <button onClick={auth.refreshProfile} className="btn-outline">{t('auth.checkAgain')}</button>
            </div>
          </>
        ) : (
          <p className="eyebrow animate-pulse text-stone">{t('brandDash.loading')}</p>
        )}
      </div>
    )
  }

  const nav = [
    { to: '', label: t('brandDash.nav.overview'), icon: LayoutDashboard },
    { to: 'products', label: t('brandDash.nav.products'), icon: Package },
    { to: 'products/new', label: t('brandDash.nav.add'), icon: Plus },
    { to: 'orders', label: t('brandDash.nav.orders'), icon: ShoppingBag, count: scope.brandOrders.filter((o) => o.items.some((i) => i.fulfillment === 'New')).length },
    { to: 'inventory', label: t('brandDash.nav.inventory'), icon: Boxes },
    { to: 'profile', label: t('brandDash.nav.profile'), icon: Store },
    { to: 'analytics', label: t('brandDash.nav.analytics'), icon: BarChart3 },
  ]

  return (
    <DashboardShell
      title={brand.name}
      badge={t('brandDash.badge')}
      base={BASE}
      nav={nav}
      topRight={
        selectable.length > 1 ? (
          <SelectFilter
            label={t('brandDash.switch')}
            value={brand.id}
            onChange={switchBrand}
            options={selectable.map((b) => [b.id, auth.enabled ? b.name : t('brandDash.signedInAs', { name: b.name })])}
          />
        ) : null
      }
      sidebarFooter={<SidebarAccount demoNote={t('brandDash.demoNote')} />}
    >
      {brand.status === 'suspended' && (
        <div className="mb-6 border border-clay/40 bg-[#f2d9d4]/60 p-4 text-sm text-[#8d3626]">{t('brandDash.suspended')}</div>
      )}
      {!normalizeWhatsApp(brand.whatsapp) && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border border-clay/40 bg-[#f2d9d4]/60 p-4 text-sm text-[#8d3626]" role="status">
          <span>{t('brandDash.whatsappMissing')}</span>
          <Link to={`${BASE}/profile`} className="eyebrow text-[0.6rem] underline underline-offset-4">{t('brandDash.whatsappSet')}</Link>
        </div>
      )}
      <Routes>
        <Route index element={<Overview brand={brand} scope={scope} />} />
        <Route path="products" element={<Products brand={brand} scope={scope} />} />
        <Route path="products/new" element={<AddProduct brand={brand} />} />
        <Route path="orders" element={<Orders brand={brand} scope={scope} />} />
        <Route path="inventory" element={<Inventory scope={scope} />} />
        <Route path="profile" element={<Profile key={brand.id} brand={brand} />} />
        <Route path="analytics" element={<Analytics scope={scope} />} />
      </Routes>
    </DashboardShell>
  )
}
