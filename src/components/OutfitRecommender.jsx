import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, Eye, Plus, RotateCcw, ShoppingBag, Sparkles, Trash2, X } from 'lucide-react'
import Img from './Img.jsx'
import BrandWordmark from './BrandWordmark.jsx'
import { ColorChip, SizePicker } from './ui.jsx'
import { useStore } from '../store/StoreContext.jsx'
import { useRecommendations } from '../hooks/useRecommendations.js'
import { explainRecommendation, factorChips } from '../lib/matching/explain.js'
import { categoryLabel, categorySingular, colorHex, colorLabel, styleLabel } from '../data/taxonomy.js'
import { cx, formatEGP } from '../lib/format.js'
import { t } from '../i18n/core.js'

const LIGHT = ['white', 'off-white', 'cream', 'beige', 'light-blue', 'grey']

// A recommendation is shown — and added to the bag — in the in-stock colour the engine scored
const imagesOf = (rec) => {
  const own = rec.variant?.images ?? []
  return own.length ? [...own, ...(rec.product.sharedImages ?? [])] : rec.product.images
}
const colourOf = (rec) => {
  const v = rec.variant
  if (v) return { key: v.colorKey, name: v.name, hex: v.hex }
  const key = rec.colorKey ?? rec.product.colors[0]
  return { key, name: colorLabel(key), hex: colorHex(key) }
}

/** Image stage for the recommended product — composition rotates per item. */
function MatchStage({ rec, index, total, onPrev, onNext }) {
  const p = rec.product
  const [main, second] = imagesOf(rec)
  const layout = index % 3
  const colour = colourOf(rec)

  return (
    <div className="relative">
      {/* fixed-ratio stage keeps the layout stable while items change */}
      <div className="relative aspect-[4/5] sm:aspect-[5/5] lg:aspect-[4/5]">
        <div key={`${p.id}-${colour.key}`} className="absolute inset-0 animate-fade-in">
          {layout === 0 && (
            <>
              <div className="absolute inset-x-0 bottom-0 top-[12%] overflow-hidden" style={{ background: p.stage }}>
                <div className="grain absolute inset-0" />
                <div className="absolute -end-[10%] top-[8%] aspect-square w-[62%] rounded-full bg-white/40" />
              </div>
              <span className="display outline-text absolute bottom-[3%] start-[4%] z-0 text-[22vw] text-ink/15 lg:text-[9rem]" aria-hidden="true">{colour.name}</span>
              <Img src={main.src} alt={main.alt} w={1000} className="absolute bottom-0 start-[8%] top-0 w-[64%] shadow-2xl" />
              {second && (
                <Img src={second.src} alt={second.alt} w={500} blend={second.kind === 'cutout'} className="absolute bottom-[8%] end-[5%] z-10 aspect-[4/5] w-[32%] border-[5px] border-bone bg-bone shadow-lg" />
              )}
            </>
          )}
          {layout === 1 && (
            <>
              <div className="absolute bottom-[4%] start-[4%] end-[14%] top-0 border border-ink/30" />
              <div className="absolute bottom-0 start-[10%] end-0 top-[5%]" style={{ background: p.stage }}>
                <Img src={main.src} alt={main.alt} w={1000} className="absolute inset-0" />
              </div>
              <span className="display absolute start-[4%] top-[8%] z-10 bg-bone px-3 py-1 text-3xl sm:text-4xl" aria-hidden="true">{colour.name}</span>
              {second && (
                <Img src={second.src} alt={second.alt} w={500} blend={second.kind === 'cutout'} className="absolute -bottom-6 start-0 z-10 aspect-square w-[34%] border-[5px] border-bone bg-bone shadow-lg" />
              )}
            </>
          )}
          {layout === 2 && (
            <div className="absolute inset-0 grid grid-cols-[1.7fr_1fr] gap-2.5">
              <div className="relative" style={{ background: p.stage }}>
                <Img src={main.src} alt={main.alt} w={1000} className="absolute inset-0" />
              </div>
              <div className="grid grid-rows-[1.2fr_1fr] gap-2.5">
                {second ? (
                  <Img src={second.src} alt={second.alt} w={500} blend={second.kind === 'cutout'} className="relative" style={{ background: p.stage }} />
                ) : (
                  <div style={{ background: p.stage }} />
                )}
                <div className={cx('flex flex-col justify-between p-4', LIGHT.includes(colour.key) ? 'text-ink' : 'text-bone')} style={{ background: colour.hex }}>
                  <span className="eyebrow text-[0.58rem] opacity-70">{t('product.colour')}</span>
                  <span className="display text-3xl">{colour.name}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* floating match score */}
        <div className="absolute start-3 top-3 z-20 bg-ink px-3 py-2 text-bone sm:start-auto sm:end-3 sm:top-[14%]">
          <p className="eyebrow text-[0.55rem] text-bone/60">{t('recs.match')}</p>
          <p className="display text-3xl text-teal">{rec.score}%</p>
        </div>

        {/* arrows around the image (start = previous, end = next, in both directions) */}
        <button onClick={onPrev} aria-label={t('recs.previous')} className="absolute start-0 top-1/2 z-30 flex h-12 w-12 -translate-y-1/2 items-center justify-center bg-bone text-ink shadow-lg transition hover:bg-ink hover:text-bone ltr:-translate-x-1/3 rtl:translate-x-1/3 sm:ltr:-translate-x-1/2 sm:rtl:translate-x-1/2">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <button onClick={onNext} aria-label={t('recs.next')} className="absolute end-0 top-1/2 z-30 flex h-12 w-12 -translate-y-1/2 items-center justify-center bg-bone text-ink shadow-lg transition hover:bg-ink hover:text-bone ltr:translate-x-1/3 rtl:-translate-x-1/3 sm:ltr:translate-x-1/2 sm:rtl:-translate-x-1/2">
          <ArrowRight className="h-5 w-5" />
        </button>
      </div>

      {/* progress */}
      <div className="mt-10 flex items-center gap-4">
        <span className="display text-2xl tabular-nums">{String(index + 1).padStart(2, '0')}</span>
        <div className="flex flex-1 gap-1.5">
          {Array.from({ length: total }).map((_, i) => (
            <span key={i} className={cx('h-0.5 flex-1 transition-colors duration-500', i === index ? 'bg-ink' : 'bg-ink/15')} />
          ))}
        </div>
        <span className="display text-2xl tabular-nums text-ink/30">{String(total).padStart(2, '0')}</span>
      </div>
    </div>
  )
}

function OutfitSummary({ product, size, mainColour, mainImage, mainSoldOut, match, matchSize, onRemove, onChange, onAddAll, onSizeNeeded }) {
  const { brandById } = useStore()
  // a sold-out piece (or sold-out selected colour) is shown but never added to the bag
  const total = (mainSoldOut ? 0 : product.price) + (match ? match.product.price : 0)
  const rows = [
    { p: product, size, label: t('recs.yourPiece'), colour: mainColour, image: mainImage, soldOut: mainSoldOut },
    ...(match ? [{ p: match.product, size: matchSize, label: t('recs.yourMatch'), colour: colourOf(match), image: imagesOf(match)[0], removable: true }] : []),
  ]
  const brandCount = new Set(rows.map((r) => r.p.brandId)).size
  return (
    <aside className="animate-fade-up border border-ink bg-white/70 p-5 sm:p-8" aria-label={t('recs.summaryLabel')}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="eyebrow text-teal">{t('recs.builder')}</p>
          <h3 className="display mt-2 text-4xl">{t('recs.yourOutfit')}</h3>
        </div>
        <span className="eyebrow mt-1 bg-ink px-2 py-1 text-[0.58rem] text-bone">{t('recs.piecesBrands', { pieces: rows.length, brands: brandCount })}</span>
      </div>
      <ul className="mt-6 divide-y divide-ink/10 border-y border-ink/10">
        {rows.map((r) => (
          <li key={r.p.id} className="flex items-center gap-4 py-4">
            <div className="h-20 w-16 shrink-0" style={{ background: r.p.stage }}>
              {r.image && <Img src={r.image.src} alt={r.image.alt} w={200} blend={r.image.kind === 'cutout'} className="h-full w-full" imgClassName={r.image.kind === 'cutout' ? 'object-contain p-1' : ''} />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="eyebrow text-[0.58rem] text-stone">{r.label} · {brandById[r.p.brandId]?.name}</p>
              <p className="truncate text-sm font-medium">{r.p.name}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ash">
                <ColorChip name={r.colour.name} hex={r.colour.hex} /> · {r.soldOut ? <span className="text-clay">{t('product.soldOut')}</span> : r.size ? t('cart.sizeX', { size: r.size }) : <span className="text-clay">{t('recs.selectSize')}</span>}
              </p>
            </div>
            <div className="text-end">
              <p className="text-sm tabular-nums">{formatEGP(r.p.price)}</p>
              {r.removable && (
                <button onClick={onRemove} className="mt-1 inline-flex items-center gap-1 text-[0.68rem] uppercase tracking-[0.12em] text-ash hover:text-ink">
                  <Trash2 className="h-3 w-3" /> {t('common.remove')}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {!match && !mainSoldOut && <p className="mt-4 text-xs text-ash">{t('recs.onlyPiece')}</p>}
      {mainSoldOut && <p className="mt-4 text-xs text-clay">{t('recs.mainSoldOut')}</p>}
      <div className="mt-5 flex items-end justify-between">
        <span className="eyebrow text-ash">{match ? t('recs.completeOutfit') : t('common.total')}</span>
        <span className="display text-4xl tabular-nums">{formatEGP(total)}</span>
      </div>
      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        <button onClick={onChange} className="btn-outline"><RotateCcw className="h-4 w-4" /> {t('recs.changeMatch')}</button>
        <button
          disabled={mainSoldOut && !match}
          onClick={() => {
            if ((!mainSoldOut && !size) || (match && !matchSize)) return onSizeNeeded(!mainSoldOut && !size ? 'main' : 'match')
            onAddAll()
          }}
          className="btn-dark"
        >
          <ShoppingBag className="h-4 w-4" /> {mainSoldOut ? (match ? t('recs.addMatchOnly') : t('product.soldOut')) : match ? t('recs.addOutfit') : t('recs.addPiece')}
        </button>
      </div>
    </aside>
  )
}

export default function OutfitRecommender({ product, size, color, variant, requestMainSize }) {
  const { brandById, addToCart, notify } = useStore()
  // recommendations follow the colour being viewed: switching the variant re-ranks them
  const { results: recs, source } = useRecommendations(product, { variantId: variant?.id ?? null, colorKey: color, limit: 6 })

  const [index, setIndex] = useState(0)
  const [skipped, setSkipped] = useState(false)
  const [selected, setSelected] = useState(null) // { id, size, rec } — rec keeps the colour that was chosen
  const [recSizes, setRecSizes] = useState({})
  const [sizeError, setSizeError] = useState(false)

  // reset when navigating to another product
  useEffect(() => {
    setIndex(0); setSkipped(false); setSelected(null); setRecSizes({}); setSizeError(false)
  }, [product.id])
  // a new colour re-ranks the list — start again from its best match
  const variantId = variant?.id
  useEffect(() => { setIndex(0); setSizeError(false) }, [variantId])

  if (!recs.length || !source) return null

  const rec = recs[index % recs.length]
  const p = rec.product
  const brand = brandById[p.brandId]
  const mainBrand = brandById[product.brandId]
  const recSize = recSizes[p.id] ?? null
  const isSelected = selected?.id === p.id
  const selectedRec = selected?.rec ?? null
  const recColour = colourOf(rec)
  const explanation = explainRecommendation(rec, source)
  const chips = factorChips(rec, source)

  const mainColour = variant ? { key: variant.colorKey, name: variant.name, hex: variant.hex } : { key: color, name: colorLabel(color), hex: colorHex(color) }
  const mainSoldOut = (variant ? variant.stock : product.stock) <= 0
  const mainImages = variant?.images?.length ? variant.images : product.images
  const mainImage = mainImages.find((i) => i.kind === 'cutout') ?? mainImages[0]

  const go = (d) => { setSizeError(false); setIndex((i) => (i + d + recs.length) % recs.length) }

  const addToOutfit = () => {
    if (isSelected) { setSelected(null); return }
    if (!recSize) { setSizeError(true); return }
    setSelected({ id: p.id, size: recSize, rec })
    notify(t('toast.addedToOutfit', { name: p.name }))
  }

  const scrollToSection = () => document.getElementById('complete-your-fit')?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <section id="complete-your-fit" className="scroll-mt-24">
      {/* Editorial divider */}
      <div className="relative overflow-hidden border-y border-ink bg-ink py-10 text-bone sm:py-14">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-6 px-5 sm:px-10 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="eyebrow flex items-center gap-3 text-teal"><Sparkles className="h-3.5 w-3.5" /> {t('recs.eyebrow')}</p>
            <h2 className="display mt-4 text-[16vw] leading-[0.82] sm:text-8xl lg:text-[9.5rem]">
              {t('recs.titleA')} <span className="outline-text">{t('recs.titleB')}</span> {t('recs.titleC')}
            </h2>
            <p className="serif-accent mt-4 text-2xl text-bone/70 sm:text-3xl">{t('recs.subtitle')}</p>
          </div>
          {!skipped && (
            <div className="flex items-center gap-3">
              <span className="eyebrow whitespace-nowrap tabular-nums text-bone/50">{String(index + 1).padStart(2, '0')} / {String(recs.length).padStart(2, '0')}</span>
              <button onClick={() => go(-1)} aria-label={t('recs.previous')} className="flex h-12 w-12 items-center justify-center border border-bone/30 hover:bg-bone hover:text-ink"><ArrowLeft className="h-5 w-5" /></button>
              <button onClick={() => go(1)} aria-label={t('recs.next')} className="flex h-12 w-12 items-center justify-center border border-bone/30 hover:bg-bone hover:text-ink"><ArrowRight className="h-5 w-5" /></button>
            </div>
          )}
        </div>
      </div>

      {skipped ? (
        <div className="mx-auto max-w-[1400px] px-5 py-10 sm:px-10">
          <div className="stripes flex flex-col items-start justify-between gap-4 border border-ink/15 p-6 sm:flex-row sm:items-center">
            <p className="text-sm text-ash">{t('recs.hidden', { name: product.name })}</p>
            <button onClick={() => setSkipped(false)} className="btn-outline shrink-0"><Eye className="h-4 w-4" /> {t('recs.showAgain')}</button>
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-[1400px] px-5 pt-12 sm:px-10">
          {/* Visual connection: your piece + your match */}
          <div className="mb-14 flex items-center gap-3 sm:gap-5">
            <div className="flex items-center gap-3">
              <div className="h-16 w-14 shrink-0" style={{ background: product.stage }}>
                {mainImage && <Img src={mainImage.src} alt="" w={160} blend={mainImage.kind === 'cutout'} className="h-full w-full" imgClassName={mainImage.kind === 'cutout' ? 'object-contain p-1' : ''} />}
              </div>
              <div className="hidden sm:block">
                <p className="eyebrow text-[0.58rem] text-stone">{t('recs.yourPiece')} · {mainBrand?.name}</p>
                <p className="text-sm font-medium">{product.name} <span className="text-stone">· {mainColour.name}</span></p>
              </div>
            </div>
            <div className="relative flex flex-1 items-center">
              <span className="h-px flex-1 bg-ink/30" />
              <span className="mx-2 flex h-9 w-9 items-center justify-center bg-teal text-bone"><Plus className="h-4 w-4" /></span>
              <span className="h-px flex-1 border-t border-dashed border-ink/30" />
            </div>
            <div key={p.id} className="flex animate-fade-in items-center gap-3">
              <div className="hidden text-end sm:block">
                <p className="eyebrow text-[0.58rem] text-teal">{t('recs.yourMatch')} · {brand?.name}</p>
                <p className="text-sm font-medium">{p.name}</p>
              </div>
              <div className="h-16 w-14 shrink-0" style={{ background: p.stage }}>
                <Img src={imagesOf(rec)[0].src} alt="" w={160} className="h-full w-full" />
              </div>
            </div>
          </div>

          <div className="grid gap-14 lg:grid-cols-[1.05fr_1fr] lg:gap-20">
            <MatchStage rec={rec} index={index} total={recs.length} onPrev={() => go(-1)} onNext={() => go(1)} />

            {/* details — min height prevents jumps between items */}
            <div key={p.id} className="flex min-h-[620px] animate-fade-in flex-col">
              <div className="flex items-center gap-3">
                <span className="eyebrow bg-teal px-2 py-1 text-[0.6rem] text-bone">{t('recs.yourMatch')}</span>
                {rec.alternative && <span className="eyebrow border border-ink/30 px-2 py-1 text-[0.6rem] text-ash">{t('recs.alternative')}</span>}
                {isSelected && <span className="eyebrow flex items-center gap-1 text-[0.6rem] text-teal"><Check className="h-3.5 w-3.5" /> {t('recs.inOutfit')}</span>}
              </div>
              <Link to={`/brands/${brand?.id}`} className="mt-6 inline-block text-ash hover:text-ink">
                <BrandWordmark brand={brand} size="text-xl" />
              </Link>
              <h3 className="display mt-3 text-5xl sm:text-6xl">{p.name}</h3>
              <p className="mt-4 text-xl font-medium tabular-nums">{formatEGP(p.price)}</p>

              <dl className="mt-6 grid grid-cols-3 gap-px border border-ink/10 bg-ink/10 text-sm">
                <div className="bg-bone p-3"><dt className="eyebrow text-[0.55rem] text-stone">{t('product.colour')}</dt><dd className="mt-1"><ColorChip name={recColour.name} hex={recColour.hex} /></dd></div>
                <div className="bg-bone p-3"><dt className="eyebrow text-[0.55rem] text-stone">{t('product.category')}</dt><dd className="mt-1">{categoryLabel(p.category)}</dd></div>
                <div className="bg-bone p-3"><dt className="eyebrow text-[0.55rem] text-stone">{t('product.style')}</dt><dd className="mt-1 truncate">{styleLabel(p.style)}</dd></div>
              </dl>
              {(() => {
                const others = (p.variants ?? []).filter((v) => v.stock > 0 && v.id !== rec.variant?.id).length
                return others > 0 && <p className="mt-2 text-xs text-stone">{t('recs.alsoIn', { n: others })}</p>
              })()}

              <p className="mt-6 text-sm leading-relaxed text-ash">{p.description}</p>

              <div className="relative mt-6 border-s-2 border-teal bg-teal-soft/50 p-5">
                <p className="eyebrow text-[0.6rem] text-[#1f6668]">{t('recs.whyItWorks')}</p>
                <p className="mt-2 font-serif text-xl leading-snug text-ink">“{explanation}”</p>
                <div className="mt-4 flex flex-wrap gap-1.5 text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-ash">
                  {chips.map((c) => <span key={c.id} className="bg-bone px-2 py-1">{c.text}</span>)}
                </div>
                {rec.alternative && <p className="mt-3 text-xs text-ash">{t('recs.alternativeNote')}</p>}
              </div>

              <div className="mt-6">
                <div className="mb-2 flex items-center justify-between">
                  <span className="label mb-0">{t('product.size')} {recSize && `— ${recSize}`}</span>
                  {sizeError && !recSize && <span className="text-xs text-clay" role="alert">{t('recs.chooseSizeFirst')}</span>}
                </div>
                <SizePicker sizes={p.sizes} value={recSize} onChange={(s) => { setRecSizes({ ...recSizes, [p.id]: s }); setSizeError(false); if (isSelected) setSelected({ ...selected, size: s }) }} label={t('recs.sizeFor', { name: p.name })} />
              </div>

              <div className="mt-auto grid gap-2 pt-8 sm:grid-cols-[1.4fr_1fr]">
                <button onClick={addToOutfit} className={isSelected ? 'btn border border-teal bg-teal text-bone hover:bg-[#358a8c]' : 'btn-dark'}>
                  {isSelected ? <><Check className="h-4 w-4" /> {t('recs.addedTapRemove')}</> : <><Plus className="h-4 w-4" /> {selected ? t('recs.swapIn') : t('recs.addToOutfit')}</>}
                </button>
                <button onClick={() => go(1)} className="btn-outline">{t('recs.skipItem')} <ArrowRight className="h-4 w-4" /></button>
              </div>
              <button onClick={() => { setSkipped(true); setSelected(null) }} className="mt-4 inline-flex items-center gap-1.5 self-start text-xs uppercase tracking-[0.16em] text-ash underline-offset-4 hover:text-ink hover:underline">
                <X className="h-3.5 w-3.5" /> {t('recs.skipForNow', { item: categorySingular(product.category) })}
              </button>
            </div>
          </div>

          {/* thumbnails strip of all recommendations */}
          <div className="mt-16 grid grid-cols-3 gap-3 sm:grid-cols-6" role="tablist" aria-label={t('recs.all')}>
            {recs.map((r, i) => (
              <button
                key={r.product.id}
                role="tab"
                aria-selected={i === index}
                onClick={() => setIndex(i)}
                className={cx('group text-start transition-opacity', i === index ? 'opacity-100' : 'opacity-55 hover:opacity-100')}
              >
                <div className={cx('relative aspect-[4/5] border-b-2', i === index ? 'border-ink' : 'border-transparent')} style={{ background: r.product.stage }}>
                  <Img src={imagesOf(r)[0].src} alt="" w={300} className="absolute inset-0" />
                  {selected?.id === r.product.id && <span className="absolute end-1.5 top-1.5 flex h-5 w-5 items-center justify-center bg-teal text-bone"><Check className="h-3 w-3" /></span>}
                </div>
                <p className="mt-2 truncate text-[0.7rem] font-medium">{r.product.name}</p>
                <p className="text-[0.65rem] text-stone">{t('recs.matchPct', { n: r.score })}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Outfit builder */}
      <div className="mx-auto mt-14 max-w-[1400px] px-5 sm:px-10">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-start">
          <div className="hidden lg:block">
            <p className="eyebrow text-stone">{t('recs.howTitle')}</p>
            <ul className="mt-4 space-y-3 text-sm text-ash">
              {['how1', 'how2', 'how3'].map((k, i) => (
                <li key={k} className="flex gap-3"><span className="display text-xl text-ink">0{i + 1}</span> {t(`recs.${k}`)}</li>
              ))}
            </ul>
          </div>
          <OutfitSummary
            product={product}
            size={size}
            mainColour={mainColour}
            mainImage={mainImage}
            mainSoldOut={mainSoldOut}
            match={selectedRec}
            matchSize={selected?.size}
            onRemove={() => setSelected(null)}
            onChange={() => { setSkipped(false); scrollToSection() }}
            onSizeNeeded={(which) => {
              if (which === 'main') requestMainSize()
              else { setSkipped(false); setSizeError(true); scrollToSection() }
            }}
            onAddAll={() => {
              if (!mainSoldOut) addToCart(product.id, { size, color: mainColour.key, variantId: variant?.id ?? null, qty: 1 })
              if (selectedRec) {
                const rv = selectedRec.variant
                addToCart(selectedRec.product.id, { size: selected.size, color: colourOf(selectedRec).key, variantId: rv?.id ?? null, qty: 1 })
              }
              notify(selectedRec ? (mainSoldOut ? t('toast.addedToBag', { name: selectedRec.product.name }) : t('toast.outfitAdded')) : t('toast.addedToBag', { name: product.name }))
            }}
          />
        </div>
      </div>
    </section>
  )
}
