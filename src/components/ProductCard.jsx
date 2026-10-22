import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import Img from './Img.jsx'
import { useStore } from '../store/StoreContext.jsx'
import { cx, formatEGP } from '../lib/format.js'
import { categoryLabel } from '../data/taxonomy.js'
import { t } from '../i18n/core.js'

const SHAPES = ['circle', 'arch', 'block', 'slab']

/**
 * Editorial product card. The composition changes with the photograph:
 *  - stage: cutout product floating over a coloured stage + graphic shape
 *  - frame: model photograph with an offset outline frame behind it
 *  - float: model photograph with the info tag floating over the corner
 */
export default function ProductCard({ product, variant = 'auto', index = 0, aspect = 'aspect-[4/5]', className = '', showCategory = false }) {
  const { brandById } = useStore()
  const brand = brandById[product.brandId]
  const main = product.images[0]
  const alt = product.images[1]
  const v = variant === 'auto' ? (main?.kind === 'cutout' ? 'stage' : index % 2 ? 'float' : 'frame') : variant
  const shape = SHAPES[index % SHAPES.length]
  const soldOut = product.stock <= 0
  const href = `/product/${product.id}`

  const badges = (
    <div className="pointer-events-none absolute start-3 top-3 z-20 flex flex-col items-start gap-1.5">
      {product.isNew && <span className="eyebrow bg-ink px-2 py-1 text-[0.58rem] text-bone">{t('product.newArrival')}</span>}
      {soldOut && <span className="eyebrow bg-bone px-2 py-1 text-[0.58rem] text-ink">{t('product.soldOut')}</span>}
      {!soldOut && product.stock <= 5 && <span className="eyebrow bg-bone/90 px-2 py-1 text-[0.58rem] text-clay">{t('product.onlyLeft', { n: product.stock })}</span>}
    </div>
  )

  const hoverSwap = alt && (
    <Img
      src={alt.src}
      alt=""
      w={800}
      blend={alt.kind === 'cutout'}
      className="absolute inset-0 z-10 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
    />
  )

  let visual
  if (v === 'stage') {
    visual = (
      <div className={cx('relative overflow-hidden', aspect)} style={{ background: product.stage }}>
        <div className="grain absolute inset-0" aria-hidden="true" />
        {shape === 'circle' && <div className="absolute left-1/2 top-[46%] aspect-square w-[78%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/45" aria-hidden="true" />}
        {shape === 'arch' && <div className="absolute bottom-0 left-1/2 h-[78%] w-[66%] -translate-x-1/2 rounded-t-full bg-white/45" aria-hidden="true" />}
        {shape === 'block' && <div className="absolute right-0 top-0 h-[70%] w-[62%] bg-white/45" aria-hidden="true" />}
        {shape === 'slab' && <div className="absolute bottom-[12%] left-0 h-[34%] w-full bg-ink/[0.06]" aria-hidden="true" />}
        <Img
          src={main.src}
          alt={main.alt}
          w={800}
          blend
          className="absolute inset-[9%] transition-transform duration-700 group-hover:scale-[1.04]"
          imgClassName="object-contain"
        />
        <span className="eyebrow absolute bottom-3 end-3 text-[0.58rem] text-ink/60">{categoryLabel(product.category)}</span>
        {badges}
      </div>
    )
  } else if (v === 'frame') {
    visual = (
      <div className="relative pb-3 pe-3">
        <div className="absolute bottom-0 right-0 top-3 left-3 border border-ink/25" aria-hidden="true" />
        <div className={cx('relative overflow-hidden bg-paper', aspect)}>
          <Img src={main.src} alt={main.alt} w={800} className="absolute inset-0 transition-transform duration-700 group-hover:scale-[1.04]" />
          {hoverSwap}
          {badges}
        </div>
      </div>
    )
  } else {
    visual = (
      <div className="relative">
        <div className={cx('relative overflow-hidden bg-paper', aspect)}>
          <Img src={main.src} alt={main.alt} w={800} className="absolute inset-0 transition-transform duration-700 group-hover:scale-[1.04]" />
          {hoverSwap}
          {badges}
        </div>
        <div className="absolute -bottom-3 start-0 z-20 bg-bone px-3 py-2 shadow-[0_1px_0_rgba(0,0,0,0.06)] sm:-start-3">
          <span className="font-display text-sm font-bold" style={{ fontStretch: '80%' }}>{formatEGP(product.price)}</span>
        </div>
      </div>
    )
  }

  return (
    <article className={cx('group relative', className)}>
      <Link to={href} className="block focus-visible:outline-offset-4" aria-label={t('product.cardLabel', { name: product.name, brand: brand?.name, price: formatEGP(product.price) })}>
        {visual}
        <div className={cx('flex items-start justify-between gap-3', v === 'float' ? 'mt-6' : 'mt-3.5')}>
          <div className="min-w-0">
            <p className="eyebrow text-[0.6rem] text-stone">{brand?.name}{showCategory && ` · ${categoryLabel(product.category)}`}</p>
            <h3 className="mt-1 truncate text-[0.95rem] font-medium leading-snug text-ink">{product.name}</h3>
            {v !== 'float' && <p className="mt-1 text-sm text-ash">{formatEGP(product.price)}</p>}
            {product.variants?.length > 1 && (
              <p className="mt-1.5 flex items-center gap-1" aria-label={t('product.coloursCount', { n: product.variants.length })}>
                {product.variants.map((cv) => (
                  <span key={cv.id} className="h-2.5 w-2.5 border border-ink/20" style={{ background: cv.hex }} title={cv.name} />
                ))}
              </p>
            )}
          </div>
          <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-ink/40 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink" />
        </div>
      </Link>
    </article>
  )
}
