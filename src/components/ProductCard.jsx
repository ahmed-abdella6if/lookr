import { Link } from 'react-router-dom'
import Img from './Img.jsx'
import { useStore } from '../store/StoreContext.jsx'
import { cx, formatEGP } from '../lib/format.js'
import { categoryLabel } from '../data/taxonomy.js'
import { t } from '../i18n/core.js'

// The brand-page price band: the mint green of the LOOKR mark as it appears in the brand-page
// reference design (white text on it is ~3.7:1, used at a large, bold size)
const PRICE_BAND = '#46918f'

function ColourDots({ product }) {
  if (!(product.variants?.length > 1)) return null
  return (
    <span className="flex items-center gap-1" aria-label={t('product.coloursCount', { n: product.variants.length })}>
      {product.variants.slice(0, 4).map((cv) => (
        <span key={cv.id} className="h-3 w-3 rounded-full ring-1 ring-ink/15" style={{ background: cv.hex }} title={cv.name} />
      ))}
    </span>
  )
}

function Badges({ product, soldOut }) {
  return (
    <div className="pointer-events-none absolute start-2.5 top-2.5 z-20 flex flex-col items-start gap-1.5">
      {product.isNew && <span className="rounded-full bg-ink px-2.5 py-1 text-[0.62rem] font-semibold text-bone">{t('product.newArrival')}</span>}
      {soldOut && <span className="rounded-full bg-white px-2.5 py-1 text-[0.62rem] font-semibold text-ink shadow-sm">{t('product.soldOut')}</span>}
    </div>
  )
}

/**
 * Brand-page card, top to bottom: brand · type, the full product name, the photo (contained on
 * a soft panel), then the price on a mint-green band with the colour dots.
 */
function StackedCard({ product, brand, className }) {
  const main = product.images[0]
  const soldOut = product.stock <= 0
  return (
    <article className={cx('group h-full', className)}>
      <Link
        to={`/product/${product.id}`}
        className="flex h-full flex-col overflow-hidden rounded-2xl bg-bone ring-1 ring-ink/10 transition-shadow hover:shadow-[0_10px_30px_-16px_rgba(18,18,17,0.3)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
        aria-label={t('product.cardLabel', { name: product.name, brand: brand?.name, price: formatEGP(product.price) })}
      >
        <div className="flex flex-1 flex-col px-3 pb-3 pt-3 sm:px-4 sm:pt-4">
          <p className="text-[0.62rem] font-medium uppercase tracking-[0.14em] text-stone sm:text-[0.68rem]">
            {brand?.name} · {categoryLabel(product.category)}
          </p>
          <h3 className="mt-1.5 text-sm font-medium leading-snug text-ink sm:text-lg">{product.name}</h3>
          {/* the photo keeps to the bottom so photos line up across a row when names wrap differently */}
          <div className="mt-3 flex flex-1 flex-col justify-end">
            {/* no panel colour: the photo sits straight on the card, and the blend (multiply, slightly
                brightened) lets a photo's own light studio backdrop disappear into it. The zoom is on
                the image itself so the blend still sees the card behind it. */}
            <div className="relative aspect-[2/3] overflow-hidden rounded-xl sm:aspect-[3/4]">
              {main && (
                <Img
                  src={main.src}
                  alt={main.alt}
                  w={800}
                  blend
                  className="absolute inset-[4%]"
                  imgClassName="object-contain transition-transform duration-500 group-hover:scale-[1.04]"
                />
              )}
              <Badges product={product} soldOut={soldOut} />
            </div>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 px-4 py-3 text-white sm:px-5 sm:py-4" style={{ background: PRICE_BAND }}>
          <span className="text-base font-semibold tabular-nums sm:text-xl">{formatEGP(product.price)}</span>
          <ColourDots product={product} />
        </div>
      </Link>
    </article>
  )
}

/**
 * Simple product card: photo on a soft panel, then brand, name, price and colours.
 * Cutout photos sit contained on the panel; model photos fill it. A second photo shows on hover.
 * `layout="stacked"` is the brand-page card (see StackedCard).
 */
export default function ProductCard({ product, aspect = 'aspect-[4/5]', className = '', showCategory = false, layout = 'default' }) {
  const { brandById } = useStore()
  const brand = brandById[product.brandId]
  const main = product.images[0]
  const alt = product.images[1]
  const cutout = main?.kind === 'cutout'
  const soldOut = product.stock <= 0
  if (layout === 'stacked') return <StackedCard product={product} brand={brand} className={className} />

  return (
    <article className={cx('group h-full', className)}>
      <Link
        to={`/product/${product.id}`}
        className="flex h-full flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-ink/[0.07] transition-shadow hover:shadow-[0_10px_30px_-16px_rgba(18,18,17,0.25)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
        aria-label={t('product.cardLabel', { name: product.name, brand: brand?.name, price: formatEGP(product.price) })}
      >
        <div className={cx('relative overflow-hidden bg-[#f2f2ef]', aspect)}>
          {main && (
            <Img
              src={main.src}
              alt={main.alt}
              w={800}
              blend={cutout}
              className={cx('absolute transition-transform duration-500 group-hover:scale-[1.03]', cutout ? 'inset-[8%]' : 'inset-0')}
              imgClassName={cutout ? 'object-contain' : ''}
            />
          )}
          {alt && (
            <Img
              src={alt.src}
              alt=""
              w={800}
              blend={alt.kind === 'cutout'}
              className={cx('absolute z-10 opacity-0 transition-opacity duration-500 group-hover:opacity-100', alt.kind === 'cutout' ? 'inset-[8%]' : 'inset-0')}
              imgClassName={alt.kind === 'cutout' ? 'object-contain' : ''}
            />
          )}
          <Badges product={product} soldOut={soldOut} />
        </div>

        <div className="flex flex-1 flex-col p-3 sm:p-4">
          <p className="truncate text-[0.68rem] font-medium uppercase tracking-[0.12em] text-stone">
            {brand?.name}{showCategory && ` · ${categoryLabel(product.category)}`}
          </p>
          <h3 className="mt-1 line-clamp-2 text-sm font-medium leading-snug text-ink sm:text-[0.95rem]">{product.name}</h3>
          <div className="mt-auto flex items-center justify-between gap-2 pt-2.5">
            <span className="text-sm font-semibold tabular-nums text-ink">{formatEGP(product.price)}</span>
            <ColourDots product={product} />
          </div>
        </div>
      </Link>
    </article>
  )
}
