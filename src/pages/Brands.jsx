import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Search, Store } from 'lucide-react'
import Img from '../components/Img.jsx'
import BrandWordmark from '../components/BrandWordmark.jsx'
import { EmptyState, Eyebrow, PageLoader } from '../components/ui.jsx'
import { useStore } from '../store/StoreContext.jsx'
import { cx } from '../lib/format.js'
import { t } from '../i18n/core.js'
import { brandCategoryLabel } from '../data/taxonomy.js'

// Tile layouts cycle so the directory never reads as a uniform grid.
const LAYOUTS = [
  { wrap: 'md:col-span-7', aspect: 'aspect-[5/4]', info: 'below' },
  { wrap: 'md:col-span-5 md:mt-24', aspect: 'aspect-[3/4]', info: 'below' },
  { wrap: 'md:col-span-12', aspect: 'aspect-[16/9] md:aspect-[21/8]', info: 'side' },
  { wrap: 'md:col-span-5', aspect: 'aspect-[4/5]', info: 'below' },
  { wrap: 'md:col-span-7 md:-mt-0 md:pt-16', aspect: 'aspect-[4/3]', info: 'below' },
]

export default function Brands() {
  const { ready, publicBrands, publicProducts } = useStore()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('All')

  const cats = ['All', ...new Set(publicBrands.map((b) => b.category))]
  const list = useMemo(() => {
    const term = q.trim().toLowerCase()
    return publicBrands.filter(
      (b) =>
        (cat === 'All' || b.category === cat) &&
        (!term || `${b.name} ${b.tagline} ${b.description}`.toLowerCase().includes(term)),
    )
  }, [publicBrands, q, cat])

  return (
    <div className="mx-auto max-w-[1400px] px-5 sm:px-10">
      <header className="grid gap-10 border-b border-ink/10 pb-12 pt-14 lg:grid-cols-[1.5fr_1fr] lg:items-end lg:pt-20">
        <div>
          <Eyebrow><span className="h-px w-8 bg-current" />{t('brands.eyebrow', { n: publicBrands.length })}</Eyebrow>
          <h1 className="display mt-6 text-[17vw] sm:text-8xl lg:text-[8.5rem]">
            {t('brands.title')}
            <span className="serif-accent block text-[0.55em] text-clay">{t('brands.titleAccent')}</span>
          </h1>
        </div>
        <div>
          <p className="max-w-sm text-sm leading-relaxed text-ash">
            {t('brands.intro')}
          </p>
          <div className="relative mt-6">
            <Search className="absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone" />
            <label htmlFor="brand-search" className="sr-only">{t('brands.search')}</label>
            <input id="brand-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('brands.search')} className="field ps-10" />
          </div>
        </div>
      </header>

      <div className="flex flex-wrap gap-2 py-6" role="group" aria-label={t('brands.filter')}>
        {cats.map((c) => (
          <button
            key={c}
            onClick={() => setCat(c)}
            aria-pressed={cat === c}
            className={cx(
              'border px-4 py-2 text-[0.68rem] font-semibold uppercase tracking-[0.18em] transition-colors',
              cat === c ? 'border-ink bg-ink text-bone' : 'border-ink/15 text-ash hover:border-ink hover:text-ink',
            )}
          >
            {c === 'All' ? t('common.all') : brandCategoryLabel(c)}
          </button>
        ))}
      </div>

      {!ready ? (
        <PageLoader label={t('brands.loading')} />
      ) : list.length === 0 ? (
        <EmptyState icon={Store} title={t('brands.emptyTitle')} action={<button className="btn-outline" onClick={() => { setQ(''); setCat('All') }}>{t('common.clearFilters')}</button>}>
          {t('brands.emptyBody')}
        </EmptyState>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-20 md:grid-cols-12">
          {list.map((b, i) => {
            const L = LAYOUTS[i % LAYOUTS.length]
            const count = publicProducts.filter((p) => p.brandId === b.id).length
            const products = publicProducts.filter((p) => p.brandId === b.id).slice(0, 3)
            if (L.info === 'side') {
              return (
                <Link key={b.id} to={`/brands/${b.id}`} className={cx('group relative block', L.wrap)}>
                  <div className={cx('relative overflow-hidden', L.aspect)} style={{ background: b.accent }}>
                    <Img src={b.campaign} alt={b.campaignAlt} w={1600} className="absolute inset-0 transition-transform duration-[1.2s] group-hover:scale-[1.04]" />
                    <div className="absolute inset-0 bg-gradient-to-r from-ink/70 via-ink/20 to-transparent rtl:bg-gradient-to-l" />
                    <div className="absolute inset-y-0 start-0 flex max-w-md flex-col justify-end p-6 text-bone sm:p-10">
                      <span className="eyebrow text-bone/60">{String(i + 1).padStart(2, '0')} · {b.tagline} · {b.city}</span>
                      <BrandWordmark brand={b} size="text-5xl sm:text-7xl" className="mt-3" />
                      <p className="mt-4 hidden text-sm leading-relaxed text-bone/80 sm:block">{b.description}</p>
                      <span className="eyebrow mt-6 inline-flex items-center gap-2">{t('brands.visitStore')} · {t('common.pieces', { n: count })} <ArrowUpRight className="h-4 w-4" /></span>
                    </div>
                  </div>
                </Link>
              )
            }
            return (
              <Link key={b.id} to={`/brands/${b.id}`} className={cx('group relative block', L.wrap)}>
                <div className="relative">
                  <div className={cx('relative overflow-hidden', L.aspect)} style={{ background: b.accent }}>
                    <Img src={b.campaign} alt={b.campaignAlt} w={1100} className="absolute inset-0 transition-transform duration-[1.2s] group-hover:scale-[1.04]" />
                  </div>
                  {/* product cutouts peeking out of the frame */}
                  <div className="absolute -bottom-6 end-4 flex gap-2">
                    {products.map((p) => (
                      <div key={p.id} className="h-20 w-16 border-4 border-bone shadow-md sm:h-24 sm:w-20" style={{ background: p.stage }}>
                        <Img src={p.images[0].src} alt="" w={200} blend={p.images[0].kind === 'cutout'} className="h-full w-full" imgClassName={p.images[0].kind === 'cutout' ? 'object-contain p-1' : ''} />
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mt-10 grid gap-3 sm:grid-cols-[auto_1fr] sm:gap-8">
                  <div>
                    <span className="eyebrow text-stone">{String(i + 1).padStart(2, '0')} · {b.tagline}</span>
                    <BrandWordmark brand={b} size="text-4xl" className="mt-2 block" />
                  </div>
                  <div>
                    <p className="text-sm leading-relaxed text-ash">{b.description}</p>
                    <span className="eyebrow mt-4 inline-flex items-center gap-2 text-ink">
                      {t('brands.visitStore')} · {t('common.pieces', { n: count })} <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
