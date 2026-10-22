import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, PackageSearch, Search, SlidersHorizontal, X } from 'lucide-react'
import ProductCard from '../components/ProductCard.jsx'
import Img from '../components/Img.jsx'
import { EmptyState, Eyebrow, PageLoader } from '../components/ui.jsx'
import { useStore } from '../store/StoreContext.jsx'
import { CATEGORIES, COLORS, categoryLabel, colorLabel } from '../data/taxonomy.js'
import { SORTS, matchesSearch, sortProducts } from '../lib/catalog.js'
import { cx, formatEGP } from '../lib/format.js'
import { t } from '../i18n/core.js'

const toggle = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])

function FilterGroup({ title, children }) {
  return (
    <fieldset className="border-b border-ink/10 py-6">
      <legend className="eyebrow mb-4 text-ink">{title}</legend>
      {children}
    </fieldset>
  )
}

function Check({ checked, onChange, children, count }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-1 text-sm text-ash hover:text-ink">
      <input type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" />
      <span className="flex h-4 w-4 items-center justify-center border border-ink/30 peer-checked:border-ink peer-checked:bg-ink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-teal">
        {checked && <span className="h-1.5 w-1.5 bg-bone" />}
      </span>
      <span className={cx('flex-1', checked && 'text-ink')}>{children}</span>
      {count != null && <span className="text-xs text-stone">{count}</span>}
    </label>
  )
}

export default function Shop() {
  const { ready, publicProducts, publicBrands, brandById } = useStore()
  const [params, setParams] = useSearchParams()
  const priceCeil = Math.ceil(Math.max(...publicProducts.map((p) => p.price), 1000) / 500) * 500

  const [q, setQ] = useState(params.get('q') ?? '')
  const [cats, setCats] = useState(params.get('cat') ? [params.get('cat')] : [])
  const [brands, setBrands] = useState([])
  const [colors, setColors] = useState([])
  const [sizes, setSizes] = useState([])
  const [maxPriceRaw, setMaxPrice] = useState(null)
  const maxPrice = maxPriceRaw ?? priceCeil
  const [onlyNew, setOnlyNew] = useState(params.get('new') === '1')
  const [inStock, setInStock] = useState(false)
  const [sort, setSort] = useState(params.get('sort') ?? 'featured')
  const [drawer, setDrawer] = useState(false)

  // Header search / nav links update the URL — mirror that into local filter state
  useEffect(() => {
    setQ(params.get('q') ?? '')
    setOnlyNew(params.get('new') === '1')
    if (params.get('sort')) setSort(params.get('sort'))
    if (params.get('cat')) setCats([params.get('cat')])
  }, [params])

  const allSizes = useMemo(() => {
    const letter = ['XS', 'S', 'M', 'L', 'XL']
    const set = new Set(publicProducts.flatMap((p) => p.sizes))
    return [...letter.filter((s) => set.has(s)), ...[...set].filter((s) => !letter.includes(s) && s !== 'One size').sort((a, b) => a - b), ...(set.has('One size') ? ['One size'] : [])]
  }, [publicProducts])
  const usedColors = Object.keys(COLORS).filter((c) => publicProducts.some((p) => p.colors[0] === c))

  const list = useMemo(() => {
    const filtered = publicProducts.filter(
      (p) =>
        matchesSearch(p, brandById[p.brandId], q.trim()) &&
        (!cats.length || cats.includes(p.category)) &&
        (!brands.length || brands.includes(p.brandId)) &&
        (!colors.length || colors.includes(p.colors[0])) &&
        (!sizes.length || p.sizes.some((s) => sizes.includes(s))) &&
        p.price <= maxPrice &&
        (!onlyNew || p.isNew) &&
        (!inStock || p.stock > 0),
    )
    return sortProducts(filtered, sort)
  }, [publicProducts, brandById, q, cats, brands, colors, sizes, maxPrice, onlyNew, inStock, sort])

  const activeCount = cats.length + brands.length + colors.length + sizes.length + (maxPrice < priceCeil) + onlyNew + inStock + !!q
  const clearAll = () => {
    setQ(''); setCats([]); setBrands([]); setColors([]); setSizes([]); setMaxPrice(null); setOnlyNew(false); setInStock(false)
    setParams({})
  }

  const filters = (
    <div>
      <FilterGroup title={t('shop.category')}>
        {CATEGORIES.map((c) => (
          <Check key={c.id} checked={cats.includes(c.id)} onChange={() => setCats(toggle(cats, c.id))} count={publicProducts.filter((p) => p.category === c.id).length}>
            {categoryLabel(c.id)}
          </Check>
        ))}
      </FilterGroup>
      <FilterGroup title={t('shop.brand')}>
        {publicBrands.map((b) => (
          <Check key={b.id} checked={brands.includes(b.id)} onChange={() => setBrands(toggle(brands, b.id))} count={publicProducts.filter((p) => p.brandId === b.id).length}>
            {b.name}
          </Check>
        ))}
      </FilterGroup>
      <FilterGroup title={t('product.colour')}>
        <div className="flex flex-wrap gap-2">
          {usedColors.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColors(toggle(colors, c))}
              aria-pressed={colors.includes(c)}
              className={cx('flex items-center gap-2 border px-2 py-1.5 text-xs transition-colors', colors.includes(c) ? 'border-ink text-ink' : 'border-ink/15 text-ash hover:border-ink/50')}
            >
              <span className="h-3.5 w-3.5 border border-ink/15" style={{ background: COLORS[c].hex }} />
              {colorLabel(c)}
            </button>
          ))}
        </div>
      </FilterGroup>
      <FilterGroup title={t('product.size')}>
        <div className="flex flex-wrap gap-1.5">
          {allSizes.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSizes(toggle(sizes, s))}
              aria-pressed={sizes.includes(s)}
              className={cx('min-w-10 border px-2 py-1.5 text-xs font-semibold', sizes.includes(s) ? 'border-ink bg-ink text-bone' : 'border-ink/15 text-ash hover:border-ink')}
            >
              {s === 'One size' ? t('product.oneSize') : s}
            </button>
          ))}
        </div>
      </FilterGroup>
      <FilterGroup title={t('shop.price')}>
        <label htmlFor="price" className="flex justify-between text-sm text-ash">
          <span>{t('shop.upTo')}</span>
          <span className="font-semibold text-ink">{formatEGP(maxPrice)}</span>
        </label>
        <input id="price" type="range" min={500} max={priceCeil} step={100} value={maxPrice} onChange={(e) => setMaxPrice(+e.target.value)} className="mt-3 w-full accent-ink" />
        <div className="mt-1 flex justify-between text-[0.65rem] text-stone"><span>{formatEGP(500)}</span><span>{formatEGP(priceCeil)}</span></div>
      </FilterGroup>
      <FilterGroup title={t('shop.availability')}>
        <Check checked={onlyNew} onChange={() => setOnlyNew(!onlyNew)}>{t('shop.newOnly')}</Check>
        <Check checked={inStock} onChange={() => setInStock(!inStock)}>{t('shop.hideSoldOut')}</Check>
      </FilterGroup>
      {activeCount > 0 && <button onClick={clearAll} className="btn-outline mt-6 w-full">{t('shop.clearAll')}</button>}
    </div>
  )

  return (
    <div className="mx-auto max-w-[1400px] px-5 sm:px-10">
      <header className="grid gap-8 pb-10 pt-14 lg:grid-cols-[1fr_auto] lg:items-end lg:pt-16">
        <div>
          <Eyebrow><span className="h-px w-8 bg-current" />{onlyNew ? t('shop.justLanded') : t('shop.marketplace')}</Eyebrow>
          <h1 className="display mt-5 text-[18vw] sm:text-8xl lg:text-[9rem]">
            {onlyNew ? t('nav.newArrivals') : t('home.shopAll')}
            <sup className="ms-2 align-top font-sans text-lg font-semibold tracking-normal text-clay sm:text-2xl">{list.length}</sup>
          </h1>
        </div>
        <div className="relative w-full lg:w-80">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone" />
          <label htmlFor="shop-search" className="sr-only">{t('shop.search')}</label>
          <input id="shop-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('shop.searchPlaceholder')} className="field ps-10" />
        </div>
      </header>

      <div className="sticky top-16 z-30 -mx-5 flex items-center justify-between gap-4 border-y border-ink/10 bg-bone/95 px-5 py-3 backdrop-blur sm:-mx-10 sm:px-10">
        <button onClick={() => setDrawer(true)} className="eyebrow flex items-center gap-2 lg:hidden">
          <SlidersHorizontal className="h-4 w-4" /> {t('shop.filters')} {activeCount > 0 && `(${activeCount})`}
        </button>
        <p className="eyebrow hidden text-stone lg:block">{t('shop.piecesBrands', { pieces: list.length, brands: publicBrands.length })}</p>
        <label className="flex items-center gap-2">
          <span className="eyebrow text-[0.6rem] text-ash">{t('shop.sort')}</span>
          <select value={sort} onChange={(e) => setSort(e.target.value)} className="border-b border-ink/30 bg-transparent py-1 text-xs font-semibold uppercase tracking-[0.1em] focus:outline-none">
            {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
      </div>

      <div className="grid gap-10 lg:grid-cols-[240px_1fr]">
        <aside className="hidden lg:block" aria-label={t('shop.filters')}>
          <div className="sticky top-32 max-h-[calc(100vh-9rem)] overflow-y-auto pe-2">{filters}</div>
        </aside>

        <section className="pt-10" aria-live="polite">
          {!ready ? (
            <PageLoader label={t('shop.loading')} />
          ) : list.length === 0 ? (
            <EmptyState icon={PackageSearch} title={t('shop.noMatches')} action={<button onClick={clearAll} className="btn-dark">{t('common.clearFilters')}</button>}>
              {t('shop.noMatchesBody')}
            </EmptyState>
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-14 sm:gap-x-7 xl:grid-cols-3">
              {list.map((p, i) => (
                <ProductCard key={p.id} product={p} index={i} showCategory className={i % 3 === 1 ? 'xl:mt-10' : ''} />
              ))}
              {list.length > 4 && (
                <Link to="/product/nl-oversized-black-tee#complete-your-fit" className="group relative col-span-2 row-start-3 flex min-h-[260px] overflow-hidden bg-ink text-bone xl:col-span-3">
                  <Img src="beigeCargoTeal" alt="" w={900} className="absolute inset-y-0 end-0 w-1/2 opacity-80 transition-transform duration-700 group-hover:scale-105 sm:w-2/5" />
                  <div className="relative z-10 flex max-w-md flex-col justify-center p-8 sm:p-12">
                    <span className="eyebrow text-bone/50">{t('shop.engine')}</span>
                    <p className="display mt-3 text-5xl sm:text-6xl">{t('shop.promoL1')}<br />{t('shop.promoL2')}</p>
                    <span className="eyebrow mt-5 inline-flex items-center gap-2">{t('shop.promoCta')} <ArrowRight className="h-4 w-4" /></span>
                  </div>
                </Link>
              )}
            </div>
          )}
        </section>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-[60] animate-fade-in bg-ink/40 lg:hidden" onClick={() => setDrawer(false)}>
          <div className="ms-auto flex h-full w-[88%] max-w-sm flex-col bg-bone" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={t('shop.filters')}>
            <div className="flex items-center justify-between border-b border-ink/10 px-5 py-4">
              <span className="eyebrow">{t('shop.filters')}</span>
              <button onClick={() => setDrawer(false)} aria-label={t('shop.closeFilters')} className="p-1"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-5">{filters}</div>
            <div className="border-t border-ink/10 p-4">
              <button onClick={() => setDrawer(false)} className="btn-dark w-full">{t('shop.showN', { n: list.length })}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
