import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, PackageSearch, Store } from 'lucide-react'
import Img from '../components/Img.jsx'
import ProductCard from '../components/ProductCard.jsx'
import BrandWordmark, { BrandLogo } from '../components/BrandWordmark.jsx'
import RateOnGoogle from '../components/RateOnGoogle.jsx'
import { EmptyState, Eyebrow, PageLoader } from '../components/ui.jsx'
import { useStore } from '../store/StoreContext.jsx'
import { CATEGORIES, categoryLabel, styleLabel } from '../data/taxonomy.js'
import { SORTS, sortProducts } from '../lib/catalog.js'
import { cx } from '../lib/format.js'
import { t } from '../i18n/core.js'

export default function BrandStore() {
  const { brandId } = useParams()
  const { ready, brandById, publicProducts } = useStore()
  const brand = brandById[brandId]
  const [cat, setCat] = useState('all')
  const [sort, setSort] = useState('featured')

  const own = useMemo(() => publicProducts.filter((p) => p.brandId === brandId), [publicProducts, brandId])
  const cats = CATEGORIES.filter((c) => own.some((p) => p.category === c.id))
  const list = useMemo(() => sortProducts(own.filter((p) => cat === 'all' || p.category === cat), sort), [own, cat, sort])

  if (!brand && !ready) return <PageLoader label={t('store.loading')} />
  if (!brand || brand.status !== 'approved') {
    return (
      <div className="mx-auto max-w-3xl px-5 py-24">
        <EmptyState icon={Store} title={t('store.unavailable')} action={<Link to="/brands" className="btn-dark">{t('store.backToBrands')}</Link>}>
          {brand ? t('store.notLive', { name: brand.name }) : t('store.notFound')}
        </EmptyState>
      </div>
    )
  }

  const lead = own.find((p) => p.images[0].kind === 'cutout') ?? own[0]

  return (
    <div>
      {/* Campaign banner */}
      <section className="relative">
        <div className="mx-auto max-w-[1400px] px-5 pt-6 sm:px-10">
          <Link to="/brands" className="eyebrow inline-flex items-center gap-2 text-ash hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> {t('home.allBrands')}
          </Link>
        </div>
        <div className="mx-auto mt-6 grid max-w-[1400px] grid-cols-12 gap-x-6 px-5 sm:px-10">
          <div className="relative col-span-12 self-start lg:col-span-8">
            <div className="relative aspect-[4/5] overflow-hidden sm:aspect-[16/11]" style={{ background: brand.accent }}>
              <Img src={brand.campaign} alt={brand.campaignAlt} w={1600} eager className="absolute inset-0" />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/60 to-transparent" />
              <span className="eyebrow absolute end-4 top-4 bg-bone px-2 py-1 text-[0.58rem]">{t('store.campaign')}</span>
            </div>
            {brand.logoUpload ? (
              // an uploaded logo sits on a large tile overlapping the campaign photo
              <BrandLogo brand={brand} tile="h-24 w-24 rounded-2xl p-2 sm:h-32 sm:w-32 sm:p-3" className="absolute -bottom-10 start-4 z-10 shadow-xl ring-4 ring-bone sm:start-8 lg:-bottom-12" />
            ) : (
              <BrandWordmark
                brand={brand}
                size="text-[16vw] sm:text-[11vw] lg:text-[8.5rem]"
                className="absolute -bottom-6 start-4 z-10 text-bone mix-blend-difference sm:start-8 lg:-bottom-10"
              />
            )}
          </div>
          <div className={cx('relative col-span-12 flex flex-col lg:col-span-4 lg:mt-0', brand.logoUpload ? 'mt-14' : 'mt-16')}>
            {brand.logoUpload && <h1 className="display mb-4 text-5xl sm:text-6xl">{brand.name}</h1>}
            <Eyebrow>{brand.tagline} · {t('store.est', { year: brand.founded })} · {brand.city}</Eyebrow>
            <p className="mt-6 font-serif text-3xl leading-tight text-ink sm:text-4xl">“{brand.description.split('.')[0]}.”</p>
            <p className="mt-6 text-sm leading-relaxed text-ash">{brand.description.split('.').slice(1).join('.').trim()}</p>
            <dl className="mt-8 grid grid-cols-3 border-y border-ink/10 py-5 text-center">
              <div><dt className="eyebrow text-[0.58rem] text-stone">{t('store.pieces')}</dt><dd className="display mt-1 text-3xl">{own.length}</dd></div>
              <div><dt className="eyebrow text-[0.58rem] text-stone">{t('product.style')}</dt><dd className="mt-2 text-xs font-semibold uppercase">{styleLabel(brand.style)}</dd></div>
              <div><dt className="eyebrow text-[0.58rem] text-stone">{t('store.ships')}</dt><dd className="mt-2 text-xs font-semibold uppercase">{t('store.shipsDays')}</dd></div>
            </dl>
            <RateOnGoogle brand={brand} className="mt-6" />
            {lead && (
              <Link to={`/product/${lead.id}`} className="group mt-8 hidden items-end gap-4 lg:flex">
                <div className="relative h-44 w-36 shrink-0" style={{ background: lead.stage }}>
                  <div className="absolute inset-x-4 bottom-0 h-3/4 rounded-t-full bg-white/40" />
                  <Img src={lead.images[0].src} alt={lead.images[0].alt} w={400} blend={lead.images[0].kind === 'cutout'} className="absolute inset-0" imgClassName={lead.images[0].kind === 'cutout' ? 'object-contain p-3' : ''} />
                </div>
                <div>
                  <p className="eyebrow text-[0.58rem] text-stone">{t('store.signature')}</p>
                  <p className="mt-1 text-sm font-medium group-hover:underline">{lead.name}</p>
                </div>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Catalogue */}
      <section className="mx-auto mt-24 max-w-[1400px] px-5 sm:px-10">
        <div className="sticky top-16 z-30 -mx-5 flex flex-wrap items-center justify-between gap-4 border-y border-ink/10 bg-bone/95 px-5 py-3 backdrop-blur sm:-mx-10 sm:px-10">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('shop.filterCategory')}>
            {[{ id: 'all' }, ...cats].map((c) => (
              <button
                key={c.id}
                onClick={() => setCat(c.id)}
                aria-pressed={cat === c.id}
                className={cx(
                  'px-3 py-1.5 text-[0.68rem] font-semibold uppercase tracking-[0.16em] transition-colors',
                  cat === c.id ? 'bg-ink text-bone' : 'text-ash hover:text-ink',
                )}
              >
                {c.id === 'all' ? t('common.all') : categoryLabel(c.id)}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs text-ash">
            <span className="eyebrow text-[0.6rem]">{t('shop.sort')}</span>
            <select value={sort} onChange={(e) => setSort(e.target.value)} className="border-b border-ink/30 bg-transparent py-1 text-xs font-semibold uppercase tracking-[0.1em] text-ink focus:outline-none">
              {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
        </div>

        {list.length === 0 ? (
          <div className="mt-10"><EmptyState icon={PackageSearch} title={t('store.emptyTitle')}>{t('store.emptyBody')}</EmptyState></div>
        ) : (
          <div className="mt-12 grid grid-cols-2 gap-x-4 gap-y-14 sm:gap-x-8 lg:grid-cols-4">
            {list.map((p, i) => (
              <ProductCard key={p.id} product={p} index={i} showCategory className={i % 4 === 1 ? 'lg:mt-12' : i % 4 === 3 ? 'lg:mt-6' : ''} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
