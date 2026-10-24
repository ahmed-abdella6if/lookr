import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { ChevronDown, PackageX, RotateCcw, ShoppingBag, Truck } from 'lucide-react'
import Img from '../components/Img.jsx'
import BrandWordmark from '../components/BrandWordmark.jsx'
import RateOnGoogle from '../components/RateOnGoogle.jsx'
import ProductCard from '../components/ProductCard.jsx'
import OutfitRecommender from '../components/OutfitRecommender.jsx'
import OutfitBuilder from '../components/outfit/OutfitBuilder.jsx'
import { slotOf } from '../lib/outfitBuilder.js'
import ScrollToFitPrompt, { FIT_SECTION_ID, scrollToFit, useFitSectionState } from '../components/ScrollToFitPrompt.jsx'
import { EmptyState, PageLoader, QtyStepper, SizePicker, Swatches, VariantSwatches } from '../components/ui.jsx'
import { useStore } from '../store/StoreContext.jsx'
import { categoryLabel, colorLabel, styleLabel } from '../data/taxonomy.js'
import { cx, formatEGP } from '../lib/format.js'
import { reviewLinkFor } from '../lib/googleReview.js'
import { t } from '../i18n/core.js'

/** Image composition for the selected colour. `galleryKey` resets it when the colour changes. */
function Gallery({ product, brand, images, galleryKey }) {
  const [active, setActive] = useState(0)
  useEffect(() => { setActive(0) }, [product.id, galleryKey])
  const imgs = images.length ? images : product.images
  const main = imgs[active] ?? imgs[0]
  const cutout = imgs.find((i, k) => k !== active && i.kind === 'cutout')

  if (!main) return <div className="aspect-[4/5]" style={{ background: product.stage }} />

  return (
    <div className="relative">
      <div className="relative">
        {/* contrasting background block, offset behind the photograph */}
        <div className="absolute -start-5 bottom-[10%] top-[12%] w-[72%] sm:-start-10" style={{ background: product.stage }} aria-hidden="true">
          <div className="grain absolute inset-0" />
        </div>
        <span className="display pointer-events-none absolute -left-2 top-0 z-0 hidden origin-top-left translate-y-[105%] -rotate-90 text-7xl text-ink/[0.06] xl:block" aria-hidden="true" dir="ltr">
          {brand?.name}
        </span>

        <div className="relative ms-[6%] me-[10%] sm:ms-[10%]">
          <div className="absolute -end-4 -top-4 h-full w-full border border-ink/25" aria-hidden="true" />
          <div className="relative aspect-[4/5] overflow-hidden" style={{ background: product.stage }}>
            <Img
              key={main.src}
              src={main.src}
              alt={main.alt}
              w={1300}
              eager
              blend={main.kind === 'cutout'}
              className={cx('absolute inset-0', main.kind !== 'cutout' && 'animate-fade-in')}
              imgClassName={main.kind === 'cutout' ? 'object-contain p-[8%]' : ''}
            />
            {product.isNew && <span className="eyebrow absolute start-4 top-4 bg-ink px-2 py-1 text-[0.58rem] text-bone">{t('product.newArrival')}</span>}
            {imgs.length > 1 && (
              <span className="eyebrow absolute bottom-3 end-3 bg-bone/90 px-2 py-1 text-[0.58rem] tabular-nums text-ink">{active + 1} / {imgs.length}</span>
            )}
          </div>
        </div>

        {/* cutout breaking out of the frame */}
        {cutout && (
          <button
            onClick={() => setActive(imgs.indexOf(cutout))}
            className="absolute -bottom-10 end-0 z-10 w-[36%] max-w-[230px] bg-bone p-1.5 shadow-xl transition-transform hover:-translate-y-1"
            aria-label={t('product.viewCutout')}
          >
            <div className="relative aspect-square" style={{ background: product.stage }}>
              <div className="absolute inset-[12%] rounded-full bg-white/50" />
              <Img src={cutout.src} alt={cutout.alt} w={500} blend className="absolute inset-0" imgClassName="object-contain p-3" />
            </div>
          </button>
        )}
      </div>

      {/* thumbnails for the selected colour */}
      <div className="mt-16 flex flex-wrap gap-3 ps-[6%] sm:ps-[10%]" role="tablist" aria-label={t('product.images')}>
        {imgs.map((im, i) => (
          <button
            key={im.src + i}
            role="tab"
            aria-selected={i === active}
            aria-label={t('product.imageN', { n: i + 1, alt: im.alt })}
            onClick={() => setActive(i)}
            className={cx('relative h-20 w-16 overflow-hidden transition-all sm:h-24 sm:w-20', i === active ? 'ring-1 ring-ink ring-offset-2 ring-offset-bone' : 'opacity-60 hover:opacity-100')}
            style={{ background: product.stage }}
          >
            <Img src={im.src} alt="" w={200} blend={im.kind === 'cutout'} className="h-full w-full" imgClassName={im.kind === 'cutout' ? 'object-contain p-1' : ''} />
          </button>
        ))}
      </div>
    </div>
  )
}

function Accordion({ title, children, open: initial = false }) {
  const [open, setOpen] = useState(initial)
  return (
    <div className="border-b border-ink/10">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between py-4 text-start">
        <span className="eyebrow text-ink">{title}</span>
        <ChevronDown className={cx('h-4 w-4 transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className="animate-fade-in pb-5 text-sm leading-relaxed text-ash">{children}</div>}
    </div>
  )
}

const firstAvailable = (p) => p?.variants?.find((v) => v.stock > 0) ?? p?.variants?.[0] ?? null

export default function ProductDetail() {
  const { productId } = useParams()
  const { hash } = useLocation()
  const { ready, productById, brandById, publicProducts, addToCart, notify, recommendationConfig } = useStore()
  const product = productById[productId]
  const brand = product && brandById[product.brandId]
  const visible = product && product.status === 'active' && brand?.status === 'approved'
  const hasVariants = product?.variants?.length > 0

  const [size, setSize] = useState(null)
  const [color, setColor] = useState(product?.colors[0])
  const [variantId, setVariantId] = useState(firstAvailable(product)?.id ?? null)
  const [qty, setQty] = useState(1)
  const fitSection = useFitSectionState() // hides the in-page fit link when there is no outfit section
  const [sizeError, setSizeError] = useState(false)
  const sizeRef = useRef(null)

  useEffect(() => {
    setSize(product?.sizes.length === 1 ? product.sizes[0] : null)
    setColor(product?.colors[0])
    setVariantId(firstAvailable(product)?.id ?? null)
    setQty(1)
    setSizeError(false)
  }, [productId, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (hash === '#complete-your-fit') setTimeout(() => document.getElementById('complete-your-fit')?.scrollIntoView({ behavior: 'smooth' }), 350)
  }, [hash, productId])

  if (!visible && !ready) return <PageLoader label={t('product.loading')} />
  if (!visible) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-24">
        <EmptyState icon={PackageX} title={t('product.unavailableTitle')} action={<Link to="/shop" className="btn-dark">{t('product.backToShop')}</Link>}>
          {t('product.unavailableBody')}
        </EmptyState>
      </div>
    )
  }

  const moreFromBrand = publicProducts.filter((p) => p.brandId === brand.id && p.id !== product.id).slice(0, 4)
  const moreFromBrandSection = moreFromBrand.length > 0 && (
    <section className="mx-auto mt-28 max-w-[1400px] px-5 sm:px-10">
      <div className="flex items-end justify-between gap-6 border-b border-ink/10 pb-5">
        <h2 className="display text-5xl sm:text-6xl">{t('product.moreFrom')} <BrandWordmark brand={brand} size="text-[1em]" className="text-clay" /></h2>
        <Link to={`/brands/${brand.id}`} className="eyebrow hover:underline">{t('product.visitStore')}</Link>
      </div>
      <div className="mt-10 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {moreFromBrand.map((p) => <ProductCard key={p.id} product={p} />)}
      </div>
    </section>
  )

  // the brand's Google review button (renders only when the brand has a review link)
  const rateSection = reviewLinkFor(brand) && (
    <section className="mx-auto mt-16 max-w-[1400px] px-5 sm:px-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border-y border-ink/10 py-5">
        <Link to={`/brands/${brand.id}`} className="hover:opacity-80"><BrandWordmark brand={brand} size="text-2xl" /></Link>
        <RateOnGoogle brand={brand} />
      </div>
    </section>
  )

  // Tops and bottoms: the outfit builder (TOP + BOTTOM, each piece chosen independently)
  if (slotOf(product, recommendationConfig)) {
    return (
      <div>
        <OutfitBuilder key={product.id} product={product} brand={brand} />
        {rateSection}
        {moreFromBrandSection}
      </div>
    )
  }

  const variant = hasVariants ? product.variants.find((v) => v.id === variantId) ?? firstAvailable(product) : null
  const stock = variant ? variant.stock : product.stock
  const soldOut = stock <= 0
  const colorKey = variant?.colorKey ?? color
  const colorName = variant?.name ?? colorLabel(color)
  const images = variant?.images?.length ? variant.images : product.images

  const requestSize = () => {
    setSizeError(true)
    sizeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  const handleAdd = () => {
    if (!size) return requestSize()
    addToCart(product.id, { size, color: colorKey, variantId: variant?.id ?? null, qty })
    notify(t('toast.addedToBag', { name: `${product.name}${hasVariants ? ` · ${colorName}` : ''}` }))
  }

  return (
    <div>
      <div className="mx-auto max-w-[1400px] px-5 pt-6 sm:px-10">
        <nav aria-label={t('product.breadcrumb')} className="eyebrow flex flex-wrap items-center gap-2 text-[0.6rem] text-stone">
          <Link to="/shop" className="hover:text-ink">{t('nav.shop')}</Link><span>/</span>
          <Link to={`/shop?cat=${product.category}`} className="hover:text-ink">{categoryLabel(product.category)}</Link><span>/</span>
          <Link to={`/brands/${brand.id}`} className="hover:text-ink">{brand.name}</Link><span>/</span>
          <span className="text-ink">{product.name}</span>
        </nav>
      </div>

      <section className="mx-auto mt-10 grid max-w-[1400px] gap-16 px-5 pb-24 sm:px-10 lg:grid-cols-[1.15fr_1fr] lg:gap-20">
        <Gallery product={product} brand={brand} images={images} galleryKey={variant?.id ?? 'shared'} />

        <div className="lg:sticky lg:top-24 lg:self-start">
          {/* name → Add to Bag: the floating "scroll to complete your fit" cue stays out of this block */}
          <div id="product-buy-box">
          <Link to={`/brands/${brand.id}`} className="inline-flex items-center gap-3 text-ash hover:text-ink">
            <BrandWordmark brand={brand} size="text-2xl" />
            <span className="eyebrow text-[0.58rem] text-stone">· {brand.tagline}</span>
          </Link>
          <h1 className="display mt-5 text-6xl sm:text-7xl">{product.name}</h1>
          <div className="mt-5 flex items-baseline gap-4">
            <p className="text-2xl font-medium tabular-nums">{formatEGP(product.price)}</p>
            <p className="text-xs text-stone">{t('product.vat')}</p>
          </div>
          <p className="mt-6 max-w-lg text-[0.95rem] leading-relaxed text-ash">{product.description}</p>

          <div className="mt-8 grid grid-cols-2 border-y border-ink/10 py-4 text-sm sm:grid-cols-3">
            <p><span className="eyebrow block text-[0.55rem] text-stone">{t('product.category')}</span>{categoryLabel(product.category)}</p>
            <p><span className="eyebrow block text-[0.55rem] text-stone">{t('product.style')}</span>{styleLabel(product.style)}</p>
            <p className="hidden sm:block"><span className="eyebrow block text-[0.55rem] text-stone">{t('product.fit')}</span>{t(`taxonomy.fit.${product.fit ?? 'standard'}`)}</p>
          </div>

          <div className="mt-8">
            <p className="label">{t('product.colour')} — <span className="text-ink">{colorName}</span>{variant && variant.stock <= 0 && <span className="ms-2 text-clay">({t('product.soldOut')})</span>}</p>
            {hasVariants ? (
              <VariantSwatches variants={product.variants} value={variant?.id} onChange={(id) => { setVariantId(id); setQty(1) }} />
            ) : (
              <Swatches colors={product.colors} value={color} onChange={setColor} />
            )}
          </div>

          <div className="mt-7" ref={sizeRef}>
            <div className="flex items-center justify-between">
              <p className="label">{t('product.size')} {size && <span className="text-ink">— {size === 'One size' ? t('product.oneSize') : size}</span>}</p>
              <button onClick={() => notify(t('product.sizeGuideSoon'))} className="text-[0.68rem] uppercase tracking-[0.14em] text-ash underline underline-offset-4 hover:text-ink">{t('product.sizeGuide')}</button>
            </div>
            <SizePicker sizes={product.sizes} value={size} onChange={(s) => { setSize(s); setSizeError(false) }} />
            {sizeError && !size && <p className="mt-2 text-xs text-clay" role="alert">{t('product.selectSize')}</p>}
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <QtyStepper value={qty} onChange={setQty} max={Math.min(10, Math.max(1, stock))} />
            <button onClick={handleAdd} disabled={soldOut} className="btn-dark flex-1">
              <ShoppingBag className="h-4 w-4" /> {soldOut ? t('product.soldOut') : t('product.addToBagPrice', { price: formatEGP(product.price * qty) })}
            </button>
          </div>
          </div>

          {fitSection !== 'absent' && (
            <a href={`#${FIT_SECTION_ID}`} onClick={(e) => { e.preventDefault(); scrollToFit() }} className="group mt-6 flex items-center justify-between border border-dashed border-teal/60 bg-teal-soft/30 px-4 py-3 text-sm hover:bg-teal-soft/60">
              <span><span className="font-semibold text-[#1f6668]">{t('recs.title')}</span> <span className="text-ash">— {t('product.completeFitHint')}</span></span>
              <ChevronDown className="h-4 w-4 text-[#1f6668] transition-transform group-hover:translate-y-0.5" />
            </a>
          )}

          <div className="mt-8">
            <Accordion title={t('product.details')} open>
              <ul className="list-inside list-disc space-y-1">{product.details.map((d) => <li key={d}>{d}</li>)}</ul>
            </Accordion>
            <Accordion title={t('product.materialCare')}>
              <p>{product.material}</p>
              <p className="mt-2">{t('product.careText')}</p>
            </Accordion>
            <Accordion title={t('product.shippingReturns')}>
              <p className="flex items-center gap-2"><Truck className="h-4 w-4" /> {t('product.shipsFrom', { brand: brand.name, city: brand.city })}</p>
              <p className="mt-2 flex items-center gap-2"><RotateCcw className="h-4 w-4" /> {t('product.freeReturns')}</p>
            </Accordion>
          </div>
        </div>
      </section>

      <OutfitRecommender product={product} size={size} color={colorKey} variant={variant} requestMainSize={requestSize} />
      <ScrollToFitPrompt key={product.id} avoidId="product-buy-box" />

      {rateSection}
      {moreFromBrandSection}
    </div>
  )
}
