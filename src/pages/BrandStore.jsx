import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, PackageSearch, Store } from 'lucide-react'
import ProductCard from '../components/ProductCard.jsx'
import BrandWordmark, { BrandLogo, wordmarkFont } from '../components/BrandWordmark.jsx'
import RateOnGoogle from '../components/RateOnGoogle.jsx'
import { EmptyState, PageLoader } from '../components/ui.jsx'
import { useStore } from '../store/StoreContext.jsx'
import { CATEGORIES, categoryLabel } from '../data/taxonomy.js'
import { sortProducts } from '../lib/catalog.js'
import { cx } from '../lib/format.js'
import { t } from '../i18n/core.js'

export default function BrandStore() {
  const { brandId } = useParams()
  const { ready, brandById, publicProducts } = useStore()
  const brand = brandById[brandId]
  const [cat, setCat] = useState('all')

  const own = useMemo(() => publicProducts.filter((p) => p.brandId === brandId), [publicProducts, brandId])
  const cats = CATEGORIES.filter((c) => own.some((p) => p.category === c.id))
  const list = useMemo(() => sortProducts(own.filter((p) => cat === 'all' || p.category === cat), 'featured'), [own, cat])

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

  return (
    <div>
      {/* Brand header: logo (or wordmark), name, bio */}
      <section className="mx-auto max-w-[1400px] px-5 pt-6 sm:px-10">
        <Link to="/brands" className="eyebrow inline-flex items-center gap-2 text-ash hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> {t('home.allBrands')}
        </Link>
        <div className="mt-6 flex flex-col items-center rounded-2xl bg-white px-5 py-10 text-center ring-1 ring-ink/[0.07] sm:py-14">
          {brand.logoUpload && <BrandLogo brand={brand} tile="h-28 w-28 rounded-2xl p-2 sm:h-36 sm:w-36 sm:p-3" />}
          <h1 className={cx(brand.logoUpload && 'mt-6')}>
            {brand.logoUpload ? <span className="display text-5xl sm:text-6xl">{brand.name}</span> : <BrandWordmark brand={brand} size="text-5xl sm:text-7xl" />}
          </h1>
          {brand.description && (
            <p className="mt-5 max-w-2xl font-display text-lg leading-snug text-ash sm:text-xl" style={wordmarkFont(brand)}>{brand.description}</p>
          )}
          <RateOnGoogle brand={brand} className="mt-6" />
        </div>
      </section>

      {/* Catalogue */}
      <section className="mx-auto mt-12 max-w-[1400px] px-5 sm:px-10">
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
        </div>

        {list.length === 0 ? (
          <div className="mt-10"><EmptyState icon={PackageSearch} title={t('store.emptyTitle')}>{t('store.emptyBody')}</EmptyState></div>
        ) : (
          <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {list.map((p) => (
              <ProductCard key={p.id} product={p} showCategory />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
