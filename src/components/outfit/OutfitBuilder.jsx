import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronDown, ChevronLeft, ChevronRight, Plus, Share2, Shirt, ShoppingBag, Store } from 'lucide-react'
import Img from '../Img.jsx'
import BrandWordmark from '../BrandWordmark.jsx'
import { ColorChip, SizePicker, Swatches, VariantSwatches } from '../ui.jsx'
import { useStore } from '../../store/StoreContext.jsx'
import { useOutfitBuilder } from '../../hooks/useOutfitBuilder.js'
import { indexIn, outfitCartItems, outfitTotal, pieceImage, pieceIssues, SLOTS } from '../../lib/outfitBuilder.js'
import { categoryLabel, categorySingular } from '../../data/taxonomy.js'
import { cx, formatEGP } from '../../lib/format.js'
import { isRTL, t } from '../../i18n/core.js'

// Neutral studio palette from the reference, with LOOKR's teal as the accent
const TEAL = 'bg-[#1f6b6d] text-white'
const TEAL_TEXT = 'text-[#1f6b6d]'
const STAGE = 'bg-[#f2f2ef]'
const CARD = 'rounded-[28px] bg-white shadow-[0_1px_2px_rgba(18,18,17,0.04),0_12px_32px_-18px_rgba(18,18,17,0.18)] ring-1 ring-ink/[0.05]'
const ROUND_BTN = 'flex h-10 w-10 items-center justify-center rounded-full bg-white text-ink shadow-[0_2px_10px_rgba(18,18,17,0.12)] transition hover:bg-ink hover:text-bone focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal'

// "previous" sits at the start and "next" at the end, in both reading directions
const PrevIcon = (p) => <ChevronLeft {...p} className={cx(p.className, 'rtl:rotate-180')} />
const NextIcon = (p) => <ChevronRight {...p} className={cx(p.className, 'rtl:rotate-180')} />

function Toolbar({ product, brand }) {
  const navigate = useNavigate()
  const { notify } = useStore()
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/shop'))
  const share = async () => {
    const url = window.location.href.split('#')[0]
    try {
      if (navigator.share) { await navigator.share({ title: `${product.name} · ${brand.name}`, url }); return }
    } catch (e) {
      if (e?.name === 'AbortError') return // the shopper closed the share sheet
    }
    try {
      await navigator.clipboard.writeText(url)
      notify(t('outfit.linkCopied'))
    } catch {
      notify(t('outfit.shareFailed'), 'error')
    }
  }
  return (
    <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
      <button onClick={back} className={ROUND_BTN} aria-label={t('outfit.back')}><PrevIcon className="h-5 w-5" /></button>
      <Link to={`/brands/${brand.id}`} className="justify-self-center text-ink hover:opacity-70" aria-label={t('outfit.visitBrand', { brand: brand.name })}>
        <BrandWordmark brand={brand} size="text-lg sm:text-xl" />
      </Link>
      <button onClick={share} className={ROUND_BTN} aria-label={t('outfit.share')}><Share2 className="h-[1.1rem] w-[1.1rem]" /></button>
    </div>
  )
}

function Banner() {
  return (
    <div className="flex items-center gap-4 rounded-2xl bg-teal-soft/45 px-5 py-4">
      <span className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white', TEAL_TEXT)}><Shirt className="h-5 w-5" strokeWidth={1.6} /></span>
      <div className="min-w-0">
        <p className="text-[1.05rem] font-semibold leading-snug text-ink">{t('outfit.title')}</p>
        <p className="mt-0.5 text-sm text-ash">{t('outfit.subtitle')}</p>
      </div>
    </div>
  )
}

/** One slot of the outfit card: its own piece, arrows, swipe, position and a peek at the next piece. */
function Slot({ slot, list, piece, onStep, brand }) {
  const touch = useRef(null)
  const index = indexIn(list, piece && { id: piece.product.id })
  const count = list.length
  const image = pieceImage(piece)
  const next = count > 1 ? list[(index + 1) % count] : null
  const nextImage = next && (next.variant?.images?.find((i) => i.kind === 'cutout') ?? next.variant?.images?.[0] ?? next.product.images.find((i) => i.kind === 'cutout') ?? next.product.images[0])

  const forward = (physicalRight) => (isRTL() ? !physicalRight : physicalRight)
  const onKeyDown = (e) => {
    if (count < 2 || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
    e.preventDefault()
    onStep(forward(e.key === 'ArrowRight') ? 1 : -1)
  }
  const onTouchStart = (e) => { const p = e.touches[0]; touch.current = { x: p.clientX, y: p.clientY } }
  const onTouchEnd = (e) => {
    const start = touch.current
    touch.current = null
    if (!start || count < 2) return
    const p = e.changedTouches[0]
    const dx = p.clientX - start.x
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(p.clientY - start.y)) return
    onStep(forward(dx < 0) ? 1 : -1) // swiping towards the start reveals the next piece
  }

  if (!piece) {
    return (
      <div className={cx('flex aspect-[10/7] flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-ink/15 px-6 text-center lg:aspect-[16/10]', STAGE)}>
        <Store className="h-6 w-6 text-stone" strokeWidth={1.5} />
        <p className="max-w-xs text-sm text-ash">{t(slot === 'top' ? 'outfit.noTops' : 'outfit.noBottoms', { brand: brand.name })}</p>
        <Link to={`/brands/${brand.id}`} className={cx('text-xs font-semibold underline underline-offset-4', TEAL_TEXT)}>{t('outfit.visitBrand', { brand: brand.name })}</Link>
      </div>
    )
  }

  const slotName = t(`outfit.slot.${slot}`)
  return (
    <div
      className={cx('group relative aspect-[10/7] overflow-hidden rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-teal lg:aspect-[16/10]', STAGE)}
      role="group"
      aria-roledescription={t('outfit.carousel')}
      aria-label={`${slotName}: ${piece.product.name}${count > 1 ? ` — ${t('outfit.position', { n: index + 1, total: count })}` : ''}`}
      tabIndex={count > 1 ? 0 : -1}
      onKeyDown={onKeyDown}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div key={`${piece.product.id}-${piece.variant?.id ?? piece.colorKey}`} className="absolute inset-0 animate-fade-in">
        {image ? (
          <Img
            src={image.src}
            alt={image.alt || piece.product.name}
            w={900}
            eager
            blend={image.kind === 'cutout'}
            className="absolute inset-[7%] sm:inset-[6%]"
            imgClassName={cx('object-contain', image.kind !== 'cutout' && 'rounded-2xl')}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-stone"><Shirt className="h-10 w-10" strokeWidth={1.2} /></div>
        )}
      </div>

      {/* a sliver of the next piece at the end edge: there is more to see */}
      {nextImage && (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => onStep(1)}
          className="absolute inset-y-[16%] end-0 w-5 overflow-hidden rounded-s-2xl bg-white/80 opacity-80 shadow-sm transition-opacity hover:opacity-100 sm:w-7"
        >
          <Img src={nextImage.src} alt="" w={200} blend={nextImage.kind === 'cutout'} className="absolute inset-y-0 start-0 w-24" imgClassName="object-contain" />
        </button>
      )}

      {count > 1 && (
        <>
          <button onClick={() => onStep(-1)} aria-label={t('outfit.prev', { slot: slotName })} className={cx(ROUND_BTN, 'absolute start-3 top-1/2 z-10 -translate-y-1/2')}>
            <PrevIcon className="h-5 w-5" />
          </button>
          <button onClick={() => onStep(1)} aria-label={t('outfit.next', { slot: slotName })} className={cx(ROUND_BTN, 'absolute end-3 top-1/2 z-10 -translate-y-1/2 sm:end-10')}>
            <NextIcon className="h-5 w-5" />
          </button>
        </>
      )}

      <span className={cx('absolute bottom-3 start-3 z-10 rounded-full px-3 py-1 text-[0.7rem] font-semibold', TEAL)}>{categorySingular(piece.product.category)}</span>
      {count > 1 && (
        <span className="absolute bottom-3 end-3 z-10 rounded-full bg-ink/10 px-2.5 py-1 text-[0.7rem] font-semibold tabular-nums text-ash sm:end-10" aria-hidden="true">
          <span dir="ltr">{index + 1}/{count}</span>
        </span>
      )}
    </div>
  )
}

function OutfitCard({ lists, pieces, dispatch, brand }) {
  return (
    <div id="complete-your-fit" className={cx(CARD, 'scroll-mt-24 p-3 sm:p-4')} aria-label={t('outfit.cardLabel')} role="region">
      {SLOTS.map((slot, i) => (
        <div key={slot}>
          {i === 1 && (
            <div className="relative z-20 -my-5 flex justify-center" aria-hidden="true">
              <span className={cx('flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-[0_2px_10px_rgba(18,18,17,0.12)] ring-[6px] ring-white', TEAL_TEXT)}>
                <span className={cx('flex h-7 w-7 items-center justify-center rounded-full', TEAL)}><Plus className="h-4 w-4" strokeWidth={2.5} /></span>
              </span>
            </div>
          )}
          <Slot slot={slot} list={lists[slot]} piece={pieces[slot]} brand={brand} onStep={(dir) => dispatch({ type: 'step', slot, dir, list: lists[slot] })} />
        </div>
      ))}
    </div>
  )
}

const issueText = (issue) => ({
  size: t('outfit.chooseSize'),
  colour: t('outfit.chooseColour'),
  colourSoldOut: t('outfit.colourSoldOut'),
  soldOut: t('product.soldOut'),
}[issue])

function Summary({ pieces, issues, showIssues, onAdd }) {
  const selected = SLOTS.map((s) => pieces[s] && { slot: s, piece: pieces[s] }).filter(Boolean)
  const total = outfitTotal(selected.map((x) => x.piece))
  const full = selected.length === 2
  const blocked = selected.some((x) => issues[x.slot].includes('soldOut'))
  return (
    <section className={cx(CARD, 'p-5 sm:p-6')} aria-label={t('outfit.summaryLabel')} aria-live="polite">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[1.05rem] font-semibold text-ink">{full ? t('outfit.fullOutfit') : t('common.total')}</p>
          <p className={cx('mt-1 text-[1.7rem] font-bold leading-none tabular-nums', TEAL_TEXT)}>{formatEGP(total)}</p>
        </div>
        <div className="flex gap-2">
          {selected.map(({ slot, piece }) => {
            const img = pieceImage(piece)
            return (
              <div key={slot} className={cx('h-16 w-16 overflow-hidden rounded-2xl sm:h-[4.5rem] sm:w-[4.5rem]', STAGE)}>
                {img && <Img src={img.src} alt="" w={200} blend={img.kind === 'cutout'} className="h-full w-full" imgClassName="object-contain p-1.5" />}
              </div>
            )
          })}
        </div>
      </div>

      <div className={cx('mt-5 grid gap-4 border-t border-ink/[0.07] pt-4', full && 'grid-cols-2 divide-x divide-ink/[0.08] rtl:divide-x-reverse')}>
        {selected.map(({ slot, piece }, i) => {
          const issue = showIssues[slot] ? issues[slot][0] : issues[slot].includes('soldOut') ? 'soldOut' : null
          return (
            <div key={slot} className={cx('min-w-0', full && (i === 0 ? 'pe-4' : 'ps-4'))}>
              <p className="truncate text-sm font-medium text-ink" title={piece.product.name}>{piece.product.name}</p>
              <p className={cx('mt-0.5 text-sm font-semibold tabular-nums', TEAL_TEXT)}>{formatEGP(piece.product.price)}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-ash">
                {piece.colorName && <ColorChip name={piece.colorName} hex={piece.hex} />}
                {piece.colorName && <span aria-hidden="true">·</span>}
                {issue ? <span className="text-clay">{issueText(issue)}</span> : piece.size ? t('cart.sizeX', { size: piece.size === 'One size' ? t('product.oneSize') : piece.size }) : <span>{t('outfit.sizeNotChosen')}</span>}
              </p>
            </div>
          )
        })}
      </div>

      <button onClick={() => onAdd(selected.map((x) => x.slot))} disabled={blocked && selected.length === 1} className={cx('mt-5 flex h-[3.25rem] w-full items-center justify-center gap-2.5 rounded-2xl text-[0.95rem] font-semibold transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal disabled:opacity-50', TEAL)}>
        <ShoppingBag className="h-5 w-5" strokeWidth={1.8} />
        {full ? t('outfit.addOutfit') : blocked ? t('product.soldOut') : t('outfit.addPiece')}
      </button>
      {blocked && full && <p className="mt-3 text-center text-xs text-clay">{t('outfit.soldOutSwap')}</p>}
      {full && (
        // the outfit is a suggestion: either piece can also go into the bag on its own
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <span className="text-xs text-stone">{t('outfit.orOnePiece')}</span>
          {selected.map(({ slot, piece }) => (
            <button
              key={slot}
              onClick={() => onAdd([slot])}
              disabled={issues[slot].includes('soldOut')}
              className={cx('rounded-full border border-[#1f6b6d]/30 px-3 py-1.5 text-xs font-semibold transition hover:border-[#1f6b6d] hover:bg-teal-soft/40 disabled:opacity-40', TEAL_TEXT)}
            >
              {t('outfit.onlyPiece', { item: categorySingular(piece.product.category) })}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

function Accordion({ title, children, open: initial = false }) {
  const [open, setOpen] = useState(initial)
  return (
    <div className="border-b border-ink/[0.08]">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between py-3.5 text-start">
        <span className="text-sm font-semibold text-ink">{title}</span>
        <ChevronDown className={cx('h-4 w-4 transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className="animate-fade-in pb-4 text-sm leading-relaxed text-ash">{children}</div>}
    </div>
  )
}

/** Everything about one selected piece: colour, size, stock, description and care. */
function PieceDetails({ slot, piece, issues, showIssues, opened, dispatch, brand, onAddSingle }) {
  const p = piece.product
  const show = (k) => showIssues && issues.includes(k)
  const colourIssue = show('colour') ? t('outfit.chooseColour') : show('colourSoldOut') ? t('outfit.colourSoldOut') : null
  return (
    <div key={`${p.id}`} className="animate-fade-in">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-stone">{categoryLabel(p.category)}</p>
          <h2 className="mt-1 text-2xl font-semibold leading-tight text-ink">{p.name}</h2>
        </div>
        <p className={cx('shrink-0 text-xl font-bold tabular-nums', TEAL_TEXT)}>{formatEGP(p.price)}</p>
      </div>
      <p className="mt-2 text-xs">
        {piece.totalStock <= 0 ? <span className="text-clay">{t('product.soldOut')}</span>
          : piece.stock <= 0 ? <span className="text-clay">{t('outfit.colourSoldOut')}</span>
          : piece.stock <= 5 ? <span className="text-clay">{t('product.onlyLeftFrom', { n: piece.stock, brand: brand.name })}</span>
          : <span className={TEAL_TEXT}>{t('outfit.inStock')}</span>}
      </p>

      {(piece.hasVariants || p.colors?.length > 0) && (
        <div className="mt-5">
          <p className="label">{t('product.colour')}{piece.colorName && <> — <span className="text-ink">{piece.colorName}</span></>}</p>
          {piece.hasVariants ? (
            <VariantSwatches variants={p.variants} value={piece.variant?.id} onChange={(id) => dispatch({ type: 'variant', slot, id })} />
          ) : (
            <Swatches colors={p.colors} value={piece.colorKey} onChange={(c) => dispatch({ type: 'color', slot, color: c })} />
          )}
          {colourIssue && <p className="mt-2 text-xs text-clay" role="alert">{colourIssue}</p>}
        </div>
      )}

      {p.sizes?.length > 0 && (
        <div className="mt-5">
          <p className="label">{t('product.size')}{piece.size && <> — <span className="text-ink">{piece.size === 'One size' ? t('product.oneSize') : piece.size}</span></>}</p>
          <SizePicker sizes={p.sizes} value={piece.size} onChange={(s) => dispatch({ type: 'size', slot, size: s })} label={t('recs.sizeFor', { name: p.name })} />
          {show('size') && <p className="mt-2 text-xs text-clay" role="alert">{t('outfit.chooseSize')}</p>}
        </div>
      )}

      {onAddSingle && (
        <button
          onClick={onAddSingle}
          disabled={piece.totalStock <= 0}
          className={cx('mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-[#1f6b6d]/40 text-sm font-semibold transition hover:border-[#1f6b6d] hover:bg-teal-soft/30 disabled:opacity-40', TEAL_TEXT)}
        >
          <ShoppingBag className="h-4 w-4" strokeWidth={1.8} />
          {piece.totalStock <= 0 ? t('product.soldOut') : t('outfit.addThisPiece', { price: formatEGP(p.price) })}
        </button>
      )}

      {p.description && <p className="mt-5 text-sm leading-relaxed text-ash">{p.description}</p>}

      <div className="mt-4">
        {p.details?.length > 0 && (
          <Accordion title={t('product.details')}>
            <ul className="list-inside list-disc space-y-1">{p.details.map((d) => <li key={d}>{d}</li>)}</ul>
          </Accordion>
        )}
        <Accordion title={t('product.materialCare')}>
          <p>{p.material}</p>
          <p className="mt-2">{t('product.careText')}</p>
        </Accordion>
        <Accordion title={t('product.shippingReturns')}>
          <p>{t('product.shipsFrom', { brand: brand.name, city: brand.city })}</p>
          <p className="mt-2">{t('product.freeReturns')}</p>
        </Accordion>
      </div>
      {!opened && (
        <Link to={`/product/${p.id}`} className={cx('mt-4 inline-block text-xs font-semibold underline underline-offset-4', TEAL_TEXT)}>{t('outfit.viewPiece')}</Link>
      )}
    </div>
  )
}

function Pieces({ pieces, issues, showIssues, tab, setTab, product, dispatch, brand, onAdd }) {
  const slots = SLOTS.filter((s) => pieces[s])
  const active = pieces[tab] ? tab : slots[0]
  if (!active) return null
  return (
    <section id="outfit-pieces" className={cx(CARD, 'scroll-mt-24 p-5 sm:p-6')} aria-label={t('outfit.piecesLabel')}>
      {slots.length > 1 && (
        <div className={cx('mb-5 grid grid-cols-2 gap-1 rounded-2xl p-1', STAGE)} role="tablist" aria-label={t('outfit.piecesLabel')}>
          {slots.map((s) => {
            const pending = showIssues[s] && issues[s].length > 0
            return (
              <button
                key={s}
                role="tab"
                id={`piece-tab-${s}`}
                aria-selected={active === s}
                aria-controls="piece-panel"
                aria-label={`${t(`outfit.slot.${s}`)} · ${categorySingular(pieces[s].product.category)}${pending ? ` — ${t('outfit.needsAttention')}` : ''}`}
                onClick={() => setTab(s)}
                className={cx('relative flex min-w-0 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition', active === s ? 'bg-white text-ink shadow-sm' : 'text-ash hover:text-ink')}
              >
                <span className="truncate">{t(`outfit.slot.${s}`)} · {categorySingular(pieces[s].product.category)}</span>
                {pending && <span className="h-2 w-2 shrink-0 rounded-full bg-clay" aria-hidden="true" />}
              </button>
            )
          })}
        </div>
      )}
      <div id="piece-panel" role="tabpanel" aria-labelledby={slots.length > 1 ? `piece-tab-${active}` : undefined}>
        <PieceDetails
          slot={active}
          piece={pieces[active]}
          issues={issues[active]}
          showIssues={showIssues[active]}
          opened={pieces[active].product.id === product.id}
          dispatch={dispatch}
          brand={brand}
          onAddSingle={slots.length > 1 ? () => onAdd([active]) : null}
        />
      </div>
    </section>
  )
}

/** The product page for tops and bottoms: build an outfit from two independent slots. */
export default function OutfitBuilder({ product, brand }) {
  const { addToCart, notify } = useStore()
  const { anchor, lists, pieces, dispatch } = useOutfitBuilder(product)
  const [tab, setTab] = useState(anchor)
  // which pieces show their missing choices (only the ones the shopper tried to add)
  const [showIssues, setShowIssues] = useState({ top: false, bottom: false })

  const issues = { top: pieces.top ? pieceIssues(pieces.top) : [], bottom: pieces.bottom ? pieceIssues(pieces.bottom) : [] }

  // adds the whole outfit, or just one piece: only the pieces being added must be complete
  const add = (slots) => {
    const adding = slots.filter((s) => pieces[s])
    if (!adding.length) return
    const pending = adding.filter((s) => issues[s].length)
    if (pending.length) {
      setShowIssues((v) => ({ ...v, ...Object.fromEntries(pending.map((s) => [s, true])) }))
      setTab(pending[0])
      document.getElementById('outfit-pieces')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      const soldOut = issues[pending[0]].includes('soldOut')
      notify(soldOut ? t(adding.length > 1 ? 'outfit.soldOutSwap' : 'product.soldOut') : t(adding.length > 1 ? 'outfit.completeSelections' : 'outfit.completePiece'), 'error')
      return
    }
    const chosen = adding.map((s) => pieces[s])
    for (const item of outfitCartItems(chosen)) addToCart(item.productId, item)
    setShowIssues((v) => ({ ...v, ...Object.fromEntries(adding.map((s) => [s, false])) }))
    notify(chosen.length > 1 ? t('toast.outfitAdded') : t('toast.addedToBag', { name: chosen[0].product.name }))
  }

  return (
    <div className="mx-auto max-w-[1180px] px-4 pb-6 pt-5 sm:px-8 sm:pt-8">
      <h1 className="sr-only">{product.name} · {brand.name}</h1>
      <Toolbar product={product} brand={brand} />
      <div className="mt-5 grid gap-5 lg:mt-8 lg:grid-cols-[minmax(0,540px)_minmax(0,1fr)] lg:items-start lg:gap-10 xl:gap-14">
        <div className="space-y-4">
          <Banner />
          <OutfitCard lists={lists} pieces={pieces} dispatch={dispatch} brand={brand} />
        </div>
        <div className="space-y-5">
          <Summary pieces={pieces} issues={issues} showIssues={showIssues} onAdd={add} />
          <Pieces pieces={pieces} issues={issues} showIssues={showIssues} tab={tab} setTab={setTab} product={product} dispatch={dispatch} brand={brand} onAdd={add} />
        </div>
      </div>
    </div>
  )
}
