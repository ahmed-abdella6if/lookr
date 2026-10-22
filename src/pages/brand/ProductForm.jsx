import { useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2, Upload, X } from 'lucide-react'
import Img from '../../components/Img.jsx'
import { CATEGORIES, COLORS, STYLES, categoryLabel, colorLabel, styleLabel } from '../../data/taxonomy.js'
import { DEMO_IMAGE_LIBRARY } from '../../data/images.js'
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

export const emptyProduct = (brand) => ({
  name: '',
  price: '',
  description: '',
  category: '', // must be chosen: a silent default saved trousers and shirts as T-shirts (no outfit matches)
  colors: ['black'],
  sizes: ['S', 'M', 'L', 'XL'],
  style: brand?.style ?? 'minimal',
  fit: 'regular',
  stock: 20,
  material: '',
  imageSrc: 'blackTeeHanging',
  imageKind: 'cutout',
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
  fit: p.fit ?? 'regular',
  stock: p.stock,
  material: p.material ?? '',
  imageSrc: (p.variants?.length ? p.sharedImages?.[0]?.src : p.images[0]?.src) ?? p.images[0]?.src ?? 'blackTeeHanging',
  imageKind: (p.variants?.length ? p.sharedImages?.[0]?.kind : p.images[0]?.kind) ?? 'detail',
  variants: (p.variants ?? []).map((v) => ({ ...v, images: v.images.map((im) => ({ ...im })) })),
})

/**
 * Converts form state into product fields.
 * With colour variants: colours and total stock are derived from them and each variant
 * carries its own images. Without: the single main image + palette colours (legacy).
 */
export const fromFormState = (f, existing) => {
  const base = {
    name: f.name.trim(),
    price: Number(f.price),
    description: f.description.trim(),
    category: f.category,
    sizes: f.sizes,
    style: f.style,
    fit: f.fit,
    material: f.material.trim() || t('form.materialTbc'),
    tags: [f.fit],
  }
  if (f.variants.length) {
    const variants = f.variants.map((v) => ({
      ...v,
      name: v.name.trim(),
      stock: Math.max(0, Number(v.stock) || 0),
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
    stock: Number(f.stock),
    images: [
      { src: f.imageSrc, kind: f.imageKind, alt: f.name.trim() },
      ...(existing?.images ?? []).filter((im) => im.src !== f.imageSrc).slice(0, 3),
    ],
  }
}

/** One colour variant: base colour, display name, swatch, stock and its own images. */
function VariantEditor({ v, index, total, onChange, onRemove, onMove, error }) {
  const [uploadError, setUploadError] = useState('')
  const set = (patch) => onChange({ ...v, ...patch })

  const addFiles = async (e) => {
    const results = await readFiles(e.target.files ?? [])
    e.target.value = ''
    const ok = results.filter((r) => r.src).map((r) => ({ src: r.src, kind: 'detail', alt: '' }))
    setUploadError(results.some((r) => r.error) ? t('validation.imageSize') : '')
    if (ok.length) set({ images: [...v.images, ...ok] })
  }
  const moveImage = (i, d) => {
    const imgs = [...v.images]
    const j = i + d
    if (j < 0 || j >= imgs.length) return
    ;[imgs[i], imgs[j]] = [imgs[j], imgs[i]]
    set({ images: imgs })
  }

  return (
    <div className="border border-ink/15 bg-white/50 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="h-8 w-8 border border-ink/20" style={{ background: v.hex }} aria-hidden="true" />
          <p className="text-sm font-semibold">{v.name || t('form.newColour')}</p>
        </div>
        <div className="flex gap-1">
          <button type="button" disabled={index === 0} onClick={() => onMove(-1)} className="p-1.5 text-ash hover:text-ink disabled:opacity-30" aria-label={t('form.moveUp')}><ArrowUp className="h-4 w-4" /></button>
          <button type="button" disabled={index === total - 1} onClick={() => onMove(1)} className="p-1.5 text-ash hover:text-ink disabled:opacity-30" aria-label={t('form.moveDown')}><ArrowDown className="h-4 w-4" /></button>
          <button type="button" onClick={onRemove} className="p-1.5 text-ash hover:text-clay" aria-label={t('form.removeColour', { name: v.name })}><Trash2 className="h-4 w-4" /></button>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto]">
        <div>
          <label className="label" htmlFor={`vb-${v.id}`}>{t('form.baseColour')}</label>
          <select
            id={`vb-${v.id}`}
            value={v.colorKey}
            onChange={(e) => {
              const key = e.target.value
              const wasDefaultName = !v.name || v.name === colorLabel(v.colorKey) || v.name === COLORS[v.colorKey]?.label
              set({ colorKey: key, hex: COLORS[key].hex, ...(wasDefaultName ? { name: COLORS[key].label } : {}) })
            }}
            className="field"
          >
            {Object.keys(COLORS).map((k) => <option key={k} value={k}>{colorLabel(k)}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`vn-${v.id}`}>{t('form.colourName')}</label>
          <input id={`vn-${v.id}`} value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder={t('form.colourNamePh')} className="field" />
        </div>
        <div>
          <label className="label" htmlFor={`vh-${v.id}`}>{t('form.swatch')}</label>
          <input id={`vh-${v.id}`} type="color" value={v.hex} onChange={(e) => set({ hex: e.target.value })} className="h-[46px] w-16 cursor-pointer border border-ink/20 bg-white p-1" />
        </div>
        <div>
          <label className="label" htmlFor={`vs-${v.id}`}>{t('admin.stock')}</label>
          <input id={`vs-${v.id}`} type="number" min="0" value={v.stock} onChange={(e) => set({ stock: e.target.value })} className="field w-24" />
        </div>
      </div>
      {error && <p className="mt-2 text-xs text-clay">{error}</p>}

      <div className="mt-4">
        <p className="label">{t('form.colourImages', { name: v.name || '…' })}</p>
        <div className="flex flex-wrap gap-2">
          {v.images.map((im, i) => (
            <div key={im.src.slice(-40) + i} className="group relative h-24 w-20 bg-paper">
              <Img src={im.src} alt={im.alt || v.name} w={200} blend={im.kind === 'cutout'} className="h-full w-full" imgClassName={im.kind === 'cutout' ? 'object-contain p-1' : ''} />
              {i === 0 && <span className="absolute start-0 top-0 bg-ink px-1 text-[0.55rem] text-bone">{t('form.main')}</span>}
              <div className="absolute inset-x-0 bottom-0 flex justify-between bg-ink/70 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                <button type="button" onClick={() => moveImage(i, -1)} className="p-1 text-bone" aria-label={t('form.moveEarlier')}><ArrowUp className="h-3 w-3 -rotate-90 rtl:rotate-90" /></button>
                <button type="button" onClick={() => set({ images: v.images.filter((_, k) => k !== i) })} className="p-1 text-bone" aria-label={t('form.removeImage')}><X className="h-3 w-3" /></button>
                <button type="button" onClick={() => moveImage(i, 1)} className="p-1 text-bone" aria-label={t('form.moveLater')}><ArrowUp className="h-3 w-3 rotate-90 rtl:-rotate-90" /></button>
              </div>
            </div>
          ))}
          <label className="flex h-24 w-20 cursor-pointer flex-col items-center justify-center gap-1 border border-dashed border-ink/30 text-center text-[0.65rem] text-ash hover:border-ink">
            <Upload className="h-4 w-4" />
            {t('form.upload')}
            <input type="file" accept="image/*" multiple onChange={addFiles} className="sr-only" />
          </label>
          <select
            aria-label={t('form.addFromLibrary')}
            value=""
            onChange={(e) => e.target.value && set({ images: [...v.images, { src: e.target.value, kind: 'cutout', alt: '' }] })}
            className="h-24 w-28 border border-dashed border-ink/30 bg-transparent px-2 text-[0.65rem] text-ash"
          >
            <option value="">{t('form.addFromLibrary')}</option>
            {DEMO_IMAGE_LIBRARY.map((im) => <option key={im.key} value={im.key}>{t(`form.library.${im.key}`)}</option>)}
          </select>
        </div>
        {uploadError && <p className="mt-1 text-xs text-clay">{uploadError}</p>}
      </div>
    </div>
  )
}

export default function ProductForm({ initial, onSubmit, onCancel, submitLabel }) {
  const [f, setF] = useState(initial)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }))
  const toggle = (k, v) => set(k, f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v])
  const hasVariants = f.variants.length > 0

  const onFile = async (e) => {
    const [r] = await readFiles(e.target.files ?? [])
    e.target.value = ''
    if (!r) return
    if (r.error) return setErrors({ ...errors, image: t('validation.imageSize') })
    setF((s) => ({ ...s, imageSrc: r.src, imageKind: 'detail' }))
  }

  const addVariant = () => {
    const used = new Set(f.variants.map((v) => v.colorKey))
    // first variant inherits the product's current main colour and image so nothing is lost
    const key = f.variants.length === 0 ? f.colors[0] ?? 'black' : Object.keys(COLORS).find((k) => !used.has(k)) ?? 'black'
    const images = f.variants.length === 0 && f.imageSrc ? [{ src: f.imageSrc, kind: f.imageKind, alt: '' }] : []
    const stock = f.variants.length === 0 ? Number(f.stock) || 0 : 0
    set('variants', [...f.variants, { id: newVariantId(), colorKey: key, name: COLORS[key].label, hex: COLORS[key].hex, stock, images }])
  }
  const updateVariant = (i, v) => set('variants', f.variants.map((x, k) => (k === i ? v : x)))
  const removeVariant = (i) => set('variants', f.variants.filter((_, k) => k !== i))
  const moveVariant = (i, d) => {
    const list = [...f.variants]
    const j = i + d
    if (j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    set('variants', list)
  }

  const submit = async (e) => {
    e.preventDefault()
    const er = {}
    if (f.name.trim().length < 3) er.name = t('validation.productName')
    if (!(Number(f.price) > 0)) er.price = t('validation.price')
    if (f.description.trim().length < 10) er.description = t('validation.productDescription')
    if (!f.category) er.category = t('validation.category')
    if (!f.sizes.length) er.sizes = t('validation.sizes')
    if (hasVariants) {
      const names = f.variants.map((v) => v.name.trim().toLowerCase())
      f.variants.forEach((v, i) => {
        if (!v.name.trim()) er[`v${i}`] = t('validation.colourName')
        else if (names.indexOf(v.name.trim().toLowerCase()) !== i) er[`v${i}`] = t('validation.colourDuplicate')
        else if (!v.images.length) er[`v${i}`] = t('validation.colourImage')
      })
    } else {
      if (!f.colors.length) er.colors = t('validation.colours')
      if (!(Number(f.stock) >= 0)) er.stock = t('validation.stock')
    }
    setErrors(er)
    if (Object.keys(er).length) return
    setBusy(true)
    try {
      await onSubmit(f)
    } finally {
      setBusy(false)
    }
  }
  const err = (k) => errors[k] && <p className="mt-1 text-xs text-clay">{errors[k]}</p>

  return (
    <form onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-[260px_1fr]">
      {/* main image — only for products without colour variants */}
      <div>
        {hasVariants ? (
          <div className="border border-dashed border-ink/20 p-4 text-sm text-ash">
            <p className="label">{t('form.images')}</p>
            <p>{t('form.imagesPerColour')}</p>
          </div>
        ) : (
          <>
            <span className="label">{t('form.productImage')}</span>
            <div className="relative aspect-[4/5] bg-paper">
              <Img src={f.imageSrc} alt={t('form.selectedImage')} w={500} blend={f.imageKind === 'cutout'} className="absolute inset-0" imgClassName={f.imageKind === 'cutout' ? 'object-contain p-4' : ''} />
            </div>
            <label className="btn-outline mt-3 w-full cursor-pointer">
              <Upload className="h-4 w-4" /> {t('form.uploadImage')}
              <input type="file" accept="image/*" onChange={onFile} className="sr-only" />
            </label>
            {err('image')}
            <p className="mb-2 mt-4 text-xs text-stone">{t('form.orDemo')}</p>
            <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={t('form.demoLibrary')}>
              {DEMO_IMAGE_LIBRARY.map((im) => (
                <button
                  key={im.key}
                  type="button"
                  role="radio"
                  aria-checked={f.imageSrc === im.key}
                  aria-label={t(`form.library.${im.key}`)}
                  title={t(`form.library.${im.key}`)}
                  onClick={() => setF((s) => ({ ...s, imageSrc: im.key, imageKind: 'cutout' }))}
                  className={cx('relative aspect-square bg-paper', f.imageSrc === im.key ? 'ring-2 ring-ink ring-offset-1' : 'opacity-70 hover:opacity-100')}
                >
                  <Img src={im.key} alt="" w={100} blend className="absolute inset-0" />
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* fields */}
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="pf-name" className="label">{t('form.name')}</label>
          <input id="pf-name" value={f.name} onChange={(e) => set('name', e.target.value)} className="field" />
          {err('name')}
        </div>
        <div>
          <label htmlFor="pf-price" className="label">{t('form.price')}</label>
          <input id="pf-price" type="number" min="0" value={f.price} onChange={(e) => set('price', e.target.value)} className="field" />
          {err('price')}
        </div>
        <div>
          <label htmlFor="pf-stock" className="label">{hasVariants ? t('form.totalStock') : t('admin.stock')}</label>
          {hasVariants ? (
            <p id="pf-stock" className="field bg-paper/60 tabular-nums">{f.variants.reduce((s, v) => s + (Number(v.stock) || 0), 0)} <span className="text-xs text-stone">— {t('form.sumOfColours')}</span></p>
          ) : (
            <input id="pf-stock" type="number" min="0" value={f.stock} onChange={(e) => set('stock', e.target.value)} className="field" />
          )}
          {err('stock')}
        </div>
        <div>
          <label htmlFor="pf-cat" className="label">{t('admin.category')}</label>
          <select id="pf-cat" value={f.category} onChange={(e) => { const c = e.target.value; setF((s) => ({ ...s, category: c, sizes: SIZE_SETS[defaultSet(c)].slice(0, 4) })) }} className="field" aria-invalid={!!errors.category} required>
            <option value="" disabled>{t('common.select')}</option>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{categoryLabel(c.id)}</option>)}
          </select>
          {err('category')}
        </div>
        <div>
          <label htmlFor="pf-style" className="label">{t('product.style')}</label>
          <select id="pf-style" value={f.style} onChange={(e) => set('style', e.target.value)} className="field">
            {Object.keys(STYLES).map((k) => <option key={k} value={k}>{styleLabel(k)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="pf-fit" className="label">{t('form.fit')}</label>
          <select id="pf-fit" value={f.fit} onChange={(e) => set('fit', e.target.value)} className="field">
            {FITS.map((x) => <option key={x} value={x}>{t(`taxonomy.fit.${x}`)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="pf-mat" className="label">{t('form.material')}</label>
          <input id="pf-mat" value={f.material} onChange={(e) => set('material', e.target.value)} placeholder={t('form.materialPh')} className="field" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="pf-desc" className="label">{t('form.description')}</label>
          <textarea id="pf-desc" rows={3} value={f.description} onChange={(e) => set('description', e.target.value)} className="field resize-none" />
          {err('description')}
        </div>

        <fieldset className="sm:col-span-2">
          <legend className="label">{t('product.size')}</legend>
          <div className="flex flex-wrap gap-1.5">
            {SIZE_SETS[defaultSet(f.category)].map((s) => (
              <button key={s} type="button" aria-pressed={f.sizes.includes(s)} onClick={() => toggle('sizes', s)} className={cx('min-w-11 border px-2.5 py-1.5 text-xs font-semibold', f.sizes.includes(s) ? 'border-ink bg-ink text-bone' : 'border-ink/15 text-ash')}>
                {s === 'One size' ? t('product.oneSize') : s}
              </button>
            ))}
          </div>
          {err('sizes')}
        </fieldset>

        {/* Colour variants */}
        <fieldset className="sm:col-span-2">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <legend className="label mb-0">{t('form.colourVariants')}</legend>
            <button type="button" onClick={addVariant} className="btn-outline px-3 py-2 text-[0.6rem]"><Plus className="h-3.5 w-3.5" /> {t('form.addColour')}</button>
          </div>
          {hasVariants ? (
            <div className="space-y-3">
              {f.variants.map((v, i) => (
                <VariantEditor
                  key={v.id}
                  v={v}
                  index={i}
                  total={f.variants.length}
                  error={errors[`v${i}`]}
                  onChange={(nv) => updateVariant(i, nv)}
                  onRemove={() => removeVariant(i)}
                  onMove={(d) => moveVariant(i, d)}
                />
              ))}
              <p className="text-xs text-stone">{t('form.variantsHint')}</p>
            </div>
          ) : (
            <>
              <p className="mb-3 text-xs text-stone">{t('form.noVariantsHint')}</p>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(COLORS).map(([k, c]) => (
                  <button key={k} type="button" aria-pressed={f.colors.includes(k)} onClick={() => toggle('colors', k)} className={cx('flex items-center gap-1.5 border px-2 py-1.5 text-xs', f.colors.includes(k) ? 'border-ink bg-white' : 'border-ink/15 text-ash')}>
                    <span className="h-3 w-3 border border-ink/15" style={{ background: c.hex }} />{colorLabel(k)}
                    {f.colors[0] === k && <span className="text-[0.55rem] uppercase text-teal">{t('form.main')}</span>}
                  </button>
                ))}
              </div>
              {err('colors')}
            </>
          )}
        </fieldset>

        <div className="flex gap-2 sm:col-span-2">
          <button type="submit" disabled={busy} className="btn-dark">{busy ? t('common.saving') : submitLabel ?? t('form.save')}</button>
          {onCancel && <button type="button" onClick={onCancel} className="btn-outline">{t('common.cancel')}</button>}
        </div>
      </div>
    </form>
  )
}
