import { useState } from 'react'
import { Check, Star, Trash2, Upload, X } from 'lucide-react'
import Img from '../../components/Img.jsx'
import { CATEGORIES, COLORS, STYLES, categoryLabel, colorLabel, styleLabel } from '../../data/taxonomy.js'
import { cx } from '../../lib/format.js'
import { t } from '../../i18n/core.js'

const SIZE_SETS = {
  letters: ['XS', 'S', 'M', 'L', 'XL'],
  waist: ['26', '28', '30', '32', '34', '36'],
  shoes: ['39', '40', '41', '42', '43', '44', '45'],
  one: ['One size'],
}
const defaultSet = (cat) => (cat === 'jeans' ? 'waist' : cat === 'shoes' ? 'shoes' : cat === 'accessories' ? 'one' : 'letters')
const FITS = ['oversized', 'boxy', 'relaxed', 'regular', 'straight', 'wide-leg', 'slim']
const MAX_IMAGE = 1.5 * 1024 * 1024

/**
 * Owners choose "Available" or "Sold out" instead of counting stock. An available piece is
 * stored with this many units (the bag still caps a line at 10); a stock number an existing
 * product already has is kept while it stays available.
 */
export const AVAILABLE_STOCK = 100
const availabilityOf = (stock) => (Number(stock) > 0 ? 'yes' : 'no')
export const stockFor = (available, previous) => (available === 'yes' ? (Number(previous) > 0 ? Number(previous) : AVAILABLE_STOCK) : 0)

let tempId = 0
const newVariantId = () => `new-${Date.now().toString(36)}-${tempId++}`

const readFiles = (files) =>
  Promise.all(
    [...files].map(
      (file) =>
        new Promise((resolve) => {
          if (file.size > MAX_IMAGE) return resolve({ error: file.name })
          const reader = new FileReader()
          reader.onload = () => resolve({ src: reader.result })
          reader.readAsDataURL(file)
        }),
    ),
  )

// Every field starts empty: the owner fills each one, nothing is preselected and no sample
// image is attached. New products add their colours (each with its own photos) from swatches.
export const emptyProduct = () => ({
  name: '',
  price: '',
  description: '',
  category: '',
  colors: [],
  sizes: [],
  style: '',
  fit: '',
  stock: '',
  available: '',
  material: '',
  imageSrc: '',
  imageKind: '',
  variants: [],
})

export const toFormState = (p) => ({
  name: p.name,
  price: p.price,
  description: p.description,
  category: p.category,
  colors: p.colors,
  sizes: p.sizes,
  style: p.style,
  fit: p.fit ?? '',
  stock: p.stock,
  available: availabilityOf(p.stock),
  material: p.material ?? '',
  imageSrc: (p.variants?.length ? p.sharedImages?.[0]?.src : p.images[0]?.src) ?? p.images[0]?.src ?? '',
  imageKind: (p.variants?.length ? p.sharedImages?.[0]?.kind : p.images[0]?.kind) ?? 'detail',
  variants: (p.variants ?? []).map((v) => ({ ...v, available: availabilityOf(v.stock), images: v.images.map((im) => ({ ...im })) })),
})

/**
 * Converts form state into product fields.
 * With colours: colours and stock are derived from them and each colour carries its own
 * images. Without (older single-image products): the main image + palette colours.
 */
export const fromFormState = (f, existing) => {
  const base = {
    name: f.name.trim(),
    price: Number(f.price),
    description: f.description.trim(),
    category: f.category,
    sizes: f.sizes,
    style: f.style,
    fit: f.fit || null,
    material: f.material.trim() || t('form.materialTbc'),
    tags: f.fit ? [f.fit] : [],
  }
  if (f.variants.length) {
    const variants = f.variants.map(({ available, ...v }) => ({
      ...v,
      name: v.name.trim(),
      stock: stockFor(available, v.stock),
      images: v.images.map((im) => ({ ...im, alt: im.alt || `${f.name.trim()} — ${v.name.trim()}` })),
    }))
    return {
      ...base,
      variants,
      colors: [...new Set(variants.map((v) => v.colorKey))],
      stock: variants.reduce((s, v) => s + v.stock, 0),
      images: [...(variants[0]?.images ?? []), ...(existing?.sharedImages ?? [])],
      sharedImages: existing?.sharedImages ?? [],
    }
  }
  return {
    ...base,
    variants: [],
    colors: f.colors,
    stock: stockFor(f.available, f.stock),
    images: [
      { src: f.imageSrc, kind: f.imageKind, alt: f.name.trim() },
      ...(existing?.images ?? []).filter((im) => im.src !== f.imageSrc).slice(0, 3),
    ],
  }
}

/** Available / Sold out — nothing chosen until the owner taps one. */
function Availability({ id, value, onChange, error }) {
  return (
    <div>
      <p className="label" id={`${id}-label`}>{t('form.availability')}</p>
      <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-labelledby={`${id}-label`}>
        {[['yes', t('form.availableOpt')], ['no', t('form.soldOutOpt')]].map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={value === k}
            onClick={() => onChange(k)}
            className={cx(
              'flex items-center justify-center gap-1.5 border px-3 py-2.5 text-xs font-semibold transition-colors',
              value === k ? (k === 'yes' ? 'border-teal bg-teal text-bone' : 'border-ink bg-ink text-bone') : error ? 'border-clay text-ink' : 'border-ink/20 text-ash hover:border-ink',
            )}
          >
            {value === k && <Check className="h-3.5 w-3.5" />} {label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** One colour: its swatch, name, availability and photos. */
function ColourCard({ v, isMain, onChange, onRemove, onMakeMain, error }) {
  const [uploadError, setUploadError] = useState('')
  const set = (patch) => onChange({ ...v, ...patch })
  const addFiles = async (e) => {
    const results = await readFiles(e.target.files ?? [])
    e.target.value = ''
    const ok = results.filter((r) => r.src).map((r) => ({ src: r.src, kind: 'detail', alt: '' }))
    setUploadError(results.some((r) => r.error) ? t('validation.imageSize') : '')
    if (ok.length) set({ images: [...v.images, ...ok] })
  }
  const makeFirst = (i) => set({ images: [v.images[i], ...v.images.filter((_, k) => k !== i)] })

  return (
    <div className={cx('border bg-white/60 p-4', error ? 'border-clay' : 'border-ink/15')}>
      <div className="flex items-center gap-3">
        <span className="h-9 w-9 shrink-0 border border-ink/20" style={{ background: v.hex }} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <label className="sr-only" htmlFor={`vn-${v.id}`}>{t('form.colourName')}</label>
          <input id={`vn-${v.id}`} value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder={t('form.colourNamePh')} className="field py-2" />
        </div>
        {isMain ? (
          <span className="eyebrow shrink-0 bg-ink px-1.5 py-0.5 text-[0.55rem] text-bone">{t('form.main')}</span>
        ) : (
          <button type="button" onClick={onMakeMain} className="shrink-0 p-1.5 text-ash hover:text-ink" aria-label={t('form.makeMain', { name: v.name })} title={t('form.makeMain', { name: v.name })}><Star className="h-4 w-4" /></button>
        )}
        <button type="button" onClick={onRemove} className="shrink-0 p-1.5 text-ash hover:text-clay" aria-label={t('form.removeColour', { name: v.name })}><Trash2 className="h-4 w-4" /></button>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-[220px_1fr]">
        <Availability id={`va-${v.id}`} value={v.available} onChange={(a) => set({ available: a })} error={error && !v.available} />
        <div>
          <p className="label">{t('form.colourPhotos')}</p>
          <div className="flex flex-wrap gap-2">
            {v.images.map((im, i) => (
              <div key={im.src.slice(-40) + i} className="group relative h-20 w-16 bg-paper">
                <Img src={im.src} alt={im.alt || v.name} w={200} blend={im.kind === 'cutout'} className="h-full w-full" imgClassName={im.kind === 'cutout' ? 'object-contain p-1' : ''} />
                {i === 0 && <span className="absolute start-0 top-0 bg-ink px-1 text-[0.5rem] text-bone">{t('form.main')}</span>}
                <div className="absolute inset-x-0 bottom-0 flex justify-between bg-ink/70 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                  {i > 0 ? <button type="button" onClick={() => makeFirst(i)} className="p-1 text-bone" aria-label={t('form.makeMainPhoto')}><Star className="h-3 w-3" /></button> : <span />}
                  <button type="button" onClick={() => set({ images: v.images.filter((_, k) => k !== i) })} className="p-1 text-bone" aria-label={t('form.removeImage')}><X className="h-3 w-3" /></button>
                </div>
              </div>
            ))}
            <label className={cx('flex h-20 w-16 cursor-pointer flex-col items-center justify-center gap-1 border border-dashed text-center text-[0.6rem] text-ash hover:border-ink', error && !v.images.length ? 'border-clay' : 'border-ink/30')}>
              <Upload className="h-4 w-4" />
              {t('form.upload')}
              <input type="file" accept="image/*" multiple onChange={addFiles} className="sr-only" />
            </label>
          </div>
          {uploadError && <p className="mt-1 text-xs text-clay">{uploadError}</p>}
        </div>
      </div>
      {error && <p className="mt-3 text-xs text-clay" role="alert">{error}</p>}
    </div>
  )
}

function Step({ n, title, children }) {
  return (
    <section className="border-t border-ink/10 pt-6 first:border-t-0 first:pt-0">
      <h3 className="mb-4 flex items-center gap-3 text-base font-semibold">
        <span className="flex h-7 w-7 items-center justify-center bg-ink text-xs text-bone">{n}</span>
        {title}
      </h3>
      {children}
    </section>
  )
}

export default function ProductForm({ initial, onSubmit, onCancel, submitLabel }) {
  const [f, setF] = useState(initial)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  // older products saved with one photo and a colour palette keep that editor;
  // everything else (and every new product) uses colours with their own photos
  const [legacy] = useState(() => !initial.variants?.length && initial.colors?.length > 0)
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }))
  const toggle = (k, v) => set(k, f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v])

  const onFile = async (e) => {
    const [r] = await readFiles(e.target.files ?? [])
    e.target.value = ''
    if (!r) return
    if (r.error) return setErrors({ ...errors, image: t('validation.imageSize') })
    setF((s) => ({ ...s, imageSrc: r.src, imageKind: 'detail' }))
  }

  // tap a swatch to add that colour; tap it again to remove it
  const toggleColour = (key) => {
    const existing = f.variants.findIndex((v) => v.colorKey === key)
    if (existing >= 0) return set('variants', f.variants.filter((_, i) => i !== existing))
    set('variants', [...f.variants, { id: newVariantId(), colorKey: key, name: colorLabel(key), hex: COLORS[key].hex, stock: '', available: '', images: [] }])
  }
  const updateVariant = (i, v) => set('variants', f.variants.map((x, k) => (k === i ? v : x)))
  const removeVariant = (i) => set('variants', f.variants.filter((_, k) => k !== i))
  const makeMain = (i) => set('variants', [f.variants[i], ...f.variants.filter((_, k) => k !== i)])

  const submit = async (e) => {
    e.preventDefault()
    const er = {}
    if (f.name.trim().length < 3) er.name = t('validation.productName')
    if (!(Number(f.price) > 0)) er.price = t('validation.price')
    if (!f.category) er.category = t('validation.category')
    if (!f.style) er.style = t('validation.style')
    if (!f.fit) er.fit = t('validation.fit')
    if (f.material.trim().length < 2) er.material = t('validation.material')
    if (f.description.trim().length < 10) er.description = t('validation.productDescription')
    if (!f.sizes.length) er.sizes = t('validation.sizes')
    if (legacy) {
      if (!f.imageSrc) er.image = t('validation.productImage')
      if (!f.colors.length) er.colors = t('validation.colours')
      if (!f.available) er.available = t('validation.availability')
    } else if (!f.variants.length) {
      er.colours = t('validation.addColour')
    } else {
      const names = f.variants.map((v) => v.name.trim().toLowerCase())
      f.variants.forEach((v, i) => {
        if (!v.name.trim()) er[`v${i}`] = t('validation.colourName')
        else if (names.indexOf(v.name.trim().toLowerCase()) !== i) er[`v${i}`] = t('validation.colourDuplicate')
        else if (!v.available) er[`v${i}`] = t('validation.availability')
        else if (!v.images.length) er[`v${i}`] = t('validation.colourImage')
      })
    }
    setErrors(er)
    if (Object.keys(er).length) {
      // bring the first problem into view
      setTimeout(() => document.querySelector('[data-form-error]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0)
      return
    }
    setBusy(true)
    try {
      await onSubmit(f)
    } finally {
      setBusy(false)
    }
  }
  const err = (k) => errors[k] && <p className="mt-1 text-xs text-clay" data-form-error="">{errors[k]}</p>
  const invalid = (k) => cx('field', errors[k] && 'border-clay')
  const sizes = f.category ? SIZE_SETS[defaultSet(f.category)] : []
  const used = new Set(f.variants.map((v) => v.colorKey))

  return (
    <form onSubmit={submit} noValidate className="max-w-3xl space-y-8">
      <p className="text-xs text-stone">{t('form.allRequired')}</p>

      <Step n={1} title={t('form.stepDetails')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="pf-name" className="label">{t('form.name')}</label>
            <input id="pf-name" value={f.name} onChange={(e) => set('name', e.target.value)} className={invalid('name')} />
            {err('name')}
          </div>
          <div>
            <label htmlFor="pf-price" className="label">{t('form.price')}</label>
            <input id="pf-price" type="number" min="0" inputMode="numeric" value={f.price} onChange={(e) => set('price', e.target.value)} className={invalid('price')} />
            {err('price')}
          </div>
          <div>
            <label htmlFor="pf-cat" className="label">{t('admin.category')}</label>
            <select id="pf-cat" value={f.category} onChange={(e) => { const c = e.target.value; setF((s) => ({ ...s, category: c, sizes: s.sizes.filter((x) => SIZE_SETS[defaultSet(c)].includes(x)) })) }} className={invalid('category')} required>
              <option value="" disabled>{t('form.chooseCategory')}</option>
              {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{categoryLabel(c.id)}</option>)}
            </select>
            {err('category')}
          </div>
          <div>
            <label htmlFor="pf-style" className="label">{t('product.style')}</label>
            <select id="pf-style" value={f.style} onChange={(e) => set('style', e.target.value)} className={invalid('style')} required>
              <option value="" disabled>{t('form.chooseStyle')}</option>
              {Object.keys(STYLES).map((k) => <option key={k} value={k}>{styleLabel(k)}</option>)}
            </select>
            {err('style')}
          </div>
          <div>
            <label htmlFor="pf-fit" className="label">{t('form.fit')}</label>
            <select id="pf-fit" value={f.fit} onChange={(e) => set('fit', e.target.value)} className={invalid('fit')} required>
              <option value="" disabled>{t('form.chooseFit')}</option>
              {FITS.map((x) => <option key={x} value={x}>{t(`taxonomy.fit.${x}`)}</option>)}
            </select>
            {err('fit')}
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="pf-mat" className="label">{t('form.material')}</label>
            <input id="pf-mat" value={f.material} onChange={(e) => set('material', e.target.value)} placeholder={t('form.materialPh')} className={invalid('material')} />
            {err('material')}
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="pf-desc" className="label">{t('form.description')}</label>
            <textarea id="pf-desc" rows={3} value={f.description} onChange={(e) => set('description', e.target.value)} className={cx(invalid('description'), 'resize-none')} />
            {err('description')}
          </div>
        </div>
      </Step>

      <Step n={2} title={t('form.stepSizes')}>
        {sizes.length ? (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('product.size')}>
            {sizes.map((s) => (
              <button key={s} type="button" aria-pressed={f.sizes.includes(s)} onClick={() => toggle('sizes', s)} className={cx('min-w-12 border px-3 py-2 text-xs font-semibold', f.sizes.includes(s) ? 'border-ink bg-ink text-bone' : errors.sizes ? 'border-clay text-ink' : 'border-ink/20 text-ash hover:border-ink')}>
                {s === 'One size' ? t('product.oneSize') : s}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-stone">{t('form.chooseCategoryFirst')}</p>
        )}
        {err('sizes')}
      </Step>

      <Step n={3} title={t('form.stepColours')}>
        {legacy ? (
          <div className="grid gap-5 sm:grid-cols-[200px_1fr]">
            <div>
              <span className="label">{t('form.productImage')}</span>
              <div className="relative aspect-[4/5] bg-paper">
                {f.imageSrc ? (
                  <Img src={f.imageSrc} alt={t('form.selectedImage')} w={500} blend={f.imageKind === 'cutout'} className="absolute inset-0" imgClassName={f.imageKind === 'cutout' ? 'object-contain p-4' : ''} />
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 border border-dashed border-ink/25 p-4 text-center text-xs text-stone"><Upload className="h-6 w-6" />{t('form.noImageYet')}</div>
                )}
              </div>
              <label className="btn-outline mt-3 w-full cursor-pointer">
                <Upload className="h-4 w-4" /> {t('form.uploadImage')}
                <input type="file" accept="image/*" onChange={onFile} className="sr-only" />
              </label>
              {err('image')}
            </div>
            <div className="space-y-4">
              <div>
                <p className="label">{t('form.colourVariants')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(COLORS).map(([k, c]) => (
                    <button key={k} type="button" aria-pressed={f.colors.includes(k)} onClick={() => toggle('colors', k)} className={cx('flex items-center gap-1.5 border px-2 py-1.5 text-xs', f.colors.includes(k) ? 'border-ink bg-white' : 'border-ink/15 text-ash')}>
                      <span className="h-3 w-3 border border-ink/15" style={{ background: c.hex }} />{colorLabel(k)}
                    </button>
                  ))}
                </div>
                {err('colors')}
              </div>
              <Availability id="pf-available" value={f.available} onChange={(a) => set('available', a)} error={!!errors.available} />
              {err('available')}
            </div>
          </div>
        ) : (
          <>
            <p className="mb-3 text-sm text-ash">{t('form.tapColour')}</p>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8" role="group" aria-label={t('form.colourVariants')}>
              {Object.entries(COLORS).map(([k, c]) => {
                const on = used.has(k)
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleColour(k)}
                    className={cx('flex flex-col items-center gap-1.5 border p-2 text-[0.68rem] transition-colors', on ? 'border-ink bg-white text-ink' : 'border-ink/10 text-ash hover:border-ink/40')}
                  >
                    <span className="relative h-8 w-8 rounded-full border border-ink/15" style={{ background: c.hex }}>
                      {on && <Check className="absolute inset-0 m-auto h-4 w-4 text-white mix-blend-difference" strokeWidth={3} />}
                    </span>
                    <span className="w-full truncate text-center">{colorLabel(k)}</span>
                  </button>
                )
              })}
            </div>
            {err('colours')}
            {f.variants.length > 0 && (
              <div className="mt-5 space-y-3">
                {f.variants.map((v, i) => (
                  <div key={v.id} data-form-error={errors[`v${i}`] ? '' : undefined}>
                    <ColourCard
                      v={v}
                      isMain={i === 0}
                      error={errors[`v${i}`]}
                      onChange={(nv) => updateVariant(i, nv)}
                      onRemove={() => removeVariant(i)}
                      onMakeMain={() => makeMain(i)}
                    />
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </Step>

      <div className="flex gap-2 border-t border-ink/10 pt-6">
        <button type="submit" disabled={busy} className="btn-dark">{busy ? t('common.saving') : submitLabel ?? t('form.save')}</button>
        {onCancel && <button type="button" onClick={onCancel} className="btn-outline">{t('common.cancel')}</button>}
      </div>
    </form>
  )
}
