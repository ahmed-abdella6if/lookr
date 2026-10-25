import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, PackageSearch, Share2, Store } from 'lucide-react'
import { resolveImage } from '../data/images.js'
import ProductCard from '../components/ProductCard.jsx'
import BrandWordmark from '../components/BrandWordmark.jsx'
import RateOnGoogle from '../components/RateOnGoogle.jsx'
import ShareSheet from '../components/ShareSheet.jsx'
import { EmptyState, PageLoader } from '../components/ui.jsx'
import { useStore } from '../store/StoreContext.jsx'
import { CATEGORIES, categoryLabel } from '../data/taxonomy.js'
import { sortProducts } from '../lib/catalog.js'
import { cx } from '../lib/format.js'
import { t } from '../i18n/core.js'

// The bio is set in the brand name's typeface (the brand's wordmark weight and width) at a
// readable size.
const NAME_FONT = 'font-display text-xl not-italic sm:text-2xl'
const nameFontStyle = (brand) => {
  const { stretch = 100, weight = 700 } = brand.wordmark ?? {}
  return { fontStretch: `${stretch}%`, fontWeight: weight }
}

// Logos come in any shape and size. Each one is shown as uploaded (no frame, background or
// shadow), keeps its own aspect ratio, is centred on phones and sits at the start (left; right
// in Arabic) on larger screens, shrinks to fit and is never cropped or enlarged past its own
// pixel size. The brand name follows below the banner, never over the logo.
// SVGs may have no pixel size of their own, so they fill the box (still contained).
const isSvg = (src) => /^data:image\/svg|\.svg(\?|#|$)/i.test(src)
function BannerLogo({ brand }) {
  const src = resolveImage(brand.logoUpload, 1200)
  return (
    <div className="absolute inset-0 flex items-center justify-center p-[5%] sm:justify-start sm:py-[4%] sm:pe-[10%] sm:ps-0">
      <img
        src={src}
        alt={`${brand.name} logo`}
        className={cx('block object-contain', isSvg(src) ? 'h-full w-full' : 'h-auto max-h-full w-auto max-w-full')}
      />
    </div>
  )
}

// The brand name in its own wordmark style. Without a logo it straddles the banner's bottom edge
// (the KILN treatment); with a logo it sits below the banner, under a short teal rule. Names that
// would run past the banner are shrunk to fit, measured on the rendered text so wide wordmark
// styles and long names never wrap, clip or overflow.
function BannerName({ brand, below = false }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const h1 = ref.current
    const text = h1?.firstElementChild
    if (!text) return
    const fit = () => {
      text.style.fontSize = ''
      const start = parseFloat(getComputedStyle(h1).insetInlineStart) || 0
      const room = h1.parentElement.clientWidth - start * 2
      const width = text.getBoundingClientRect().width
      if (width > room) text.style.fontSize = `${(parseFloat(getComputedStyle(text).fontSize) * room) / width}px`
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(h1.parentElement)
    document.fonts?.ready.then(fit)
    return () => ro.disconnect()
  }, [brand.name, brand.wordmark])
  return (
    <h1
      ref={ref}
      className={below ? 'whitespace-nowrap text-ink' : 'absolute -bottom-6 start-4 z-10 whitespace-nowrap text-bone mix-blend-difference sm:start-8 lg:-bottom-10'}
    >
      <BrandWordmark brand={{ ...brand, logoUpload: undefined }} size={below ? 'text-5xl sm:text-6xl lg:text-7xl' : 'text-[16vw] sm:text-[11vw] lg:text-[8.5rem]'} />
    </h1>
  )
}

export default function BrandStore() {
  const { brandId } = useParams()
  const { ready, brandById, publicProducts } = useStore()
  const [sharing, setSharing] = useState(false)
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
      {/* Campaign banner */}
      <section className="relative">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-4 px-5 pt-6 sm:px-10">
          <Link to="/brands" className="eyebrow inline-flex items-center gap-2 text-ash hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> {t('home.allBrands')}
          </Link>
          <button
            type="button"
            onClick={() => setSharing(true)}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-ink shadow-[0_2px_10px_rgba(18,18,17,0.12)] transition hover:bg-ink hover:text-bone focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            aria-label={t('outfit.share')}
            title={t('outfit.share')}
          >
            <Share2 className="h-[1.1rem] w-[1.1rem]" />
          </button>
          {sharing && <ShareSheet name={brand.name} title={`${brand.name} · LOOKR`} onClose={() => setSharing(false)} />}
        </div>
        <div className="mx-auto mt-6 grid max-w-[1400px] grid-cols-12 gap-x-6 px-5 sm:px-10">
          <div className="relative col-span-12 self-start">
            <div className={cx('relative overflow-hidden sm:aspect-[21/9]', brand.logoUpload ? 'aspect-square' : 'aspect-[4/5]')} style={brand.logoUpload ? undefined : { background: brand.accent }}>
              {/* the brand's own logo takes the banner photo's place, with no colour, overlay or frame
                  behind it; brands without a logo keep the plain banner colour */}
              {brand.logoUpload ? <BannerLogo brand={brand} /> : <div className="absolute inset-0 bg-gradient-to-t from-ink/60 to-transparent" />}
              <span className="eyebrow absolute end-4 top-4 bg-bone px-2 py-1 text-[0.58rem]">{t('store.campaign')}</span>
            </div>
            {!brand.logoUpload && <BannerName brand={brand} />}
          </div>
          {brand.logoUpload && (
            <div className="col-span-12 mt-8">
              <span className="block h-[3px] w-10 bg-teal" aria-hidden="true" />
              <div className="mt-4"><BannerName brand={brand} below /></div>
            </div>
          )}
          {(brand.logoUpload || brand.description || brand.googleReviewUrl) && (
            <div className={cx('relative col-span-12 flex flex-wrap items-end justify-between gap-4', brand.logoUpload ? 'mt-4' : 'mt-16')}>
              <div className="max-w-2xl">
                {brand.description && <p className={cx('leading-relaxed text-ash', NAME_FONT)} style={nameFontStyle(brand)}>{brand.description}</p>}
              </div>
              <RateOnGoogle brand={brand} />
            </div>
          )}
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
              <ProductCard key={p.id} product={p} showCategory layout="stacked" />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
