import { Minus, Plus } from 'lucide-react'
import { colorHex, colorLabel, statusLabel } from '../data/taxonomy.js'
import { cx } from '../lib/format.js'
import { t } from '../i18n/core.js'

export function Eyebrow({ children, className = '' }) {
  return <p className={cx('eyebrow flex items-center gap-3 text-ash', className)}>{children}</p>
}

export function SectionTitle({ eyebrow, title, accent, children, className = '' }) {
  return (
    <div className={className}>
      {eyebrow && <Eyebrow><span className="h-px w-8 bg-current" />{eyebrow}</Eyebrow>}
      <h2 className="display mt-4 text-5xl sm:text-7xl">
        {title}
        {accent && <span className="serif-accent ms-3 text-[0.62em] text-clay">{accent}</span>}
      </h2>
      {children}
    </div>
  )
}

/** Swatches for products without colour variants (palette keys). */
export function Swatches({ colors, value, onChange, size = 'md' }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('product.colour')}>
      {colors.map((c) => {
        const active = c === value
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={colorLabel(c)}
            title={colorLabel(c)}
            onClick={() => onChange?.(c)}
            className={cx('p-0.5 ring-offset-2 transition', active ? 'ring-1 ring-ink' : 'ring-1 ring-transparent hover:ring-ink/30')}
          >
            <span className={cx('block border border-ink/15', size === 'sm' ? 'h-4 w-4' : 'h-7 w-7')} style={{ background: colorHex(c) }} />
          </button>
        )
      })}
    </div>
  )
}

/** Swatches for colour variants: each has its own name, hex and stock. */
export function VariantSwatches({ variants, value, onChange, size = 'md' }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('product.colour')}>
      {variants.map((v) => {
        const active = v.id === value
        const soldOut = v.stock <= 0
        const label = soldOut ? `${v.name} — ${t('product.soldOut')}` : v.name
        return (
          <button
            key={v.id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            onClick={() => onChange?.(v.id)}
            className={cx('relative p-0.5 ring-offset-2 transition', active ? 'ring-1 ring-ink' : 'ring-1 ring-transparent hover:ring-ink/30', soldOut && 'opacity-50')}
          >
            <span className={cx('block border border-ink/15', size === 'sm' ? 'h-4 w-4' : 'h-8 w-8')} style={{ background: v.hex }} />
            {soldOut && <span className="absolute inset-0 m-auto h-px w-[130%] -translate-x-[12%] rotate-45 bg-ink/70" aria-hidden="true" />}
          </button>
        )
      })}
    </div>
  )
}

/** Small colour chip + name used in cart, checkout and order lines. */
export function ColorChip({ name, hex }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {hex && <span className="inline-block h-3 w-3 border border-ink/20" style={{ background: hex }} aria-hidden="true" />}
      {name}
    </span>
  )
}

export function SizePicker({ sizes, value, onChange, label }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label ?? t('product.size')}>
      {sizes.map((s) => {
        const active = s === value
        return (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(s)}
            className={cx(
              'min-w-12 border px-3 py-2.5 text-xs font-semibold tracking-[0.08em] transition-colors',
              active ? 'border-ink bg-ink text-bone' : 'border-ink/20 text-ink hover:border-ink',
            )}
          >
            {s === 'One size' ? t('product.oneSize') : s}
          </button>
        )
      })}
    </div>
  )
}

export function QtyStepper({ value, onChange, min = 1, max = 10, label }) {
  return (
    <div className="inline-flex items-center border border-ink/20" role="group" aria-label={label ?? t('product.quantity')}>
      <button type="button" className="p-2.5 hover:bg-ink/5 disabled:opacity-30" onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={t('common.decrease')}>
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="w-9 text-center text-sm tabular-nums" aria-live="polite">{value}</span>
      <button type="button" className="p-2.5 hover:bg-ink/5 disabled:opacity-30" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={t('common.increase')}>
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="stripes flex flex-col items-center justify-center border border-ink/10 px-6 py-20 text-center">
      {Icon && <Icon className="h-8 w-8 text-stone" strokeWidth={1.3} />}
      <h3 className="display mt-5 text-4xl">{title}</h3>
      {children && <p className="mt-3 max-w-sm text-sm text-ash">{children}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

const BADGE = {
  approved: 'bg-teal-soft text-[#1f6668]',
  active: 'bg-teal-soft text-[#1f6668]',
  Delivered: 'bg-teal-soft text-[#1f6668]',
  pending: 'bg-[#f3e3cf] text-[#8a5a2b]',
  Processing: 'bg-[#f3e3cf] text-[#8a5a2b]',
  New: 'bg-[#f3e3cf] text-[#8a5a2b]',
  Packed: 'bg-paper text-charcoal',
  Shipped: 'bg-[#dfe5ee] text-[#2f4566]',
  suspended: 'bg-[#f2d9d4] text-[#8d3626]',
  rejected: 'bg-[#ece8e2] text-ash line-through',
  Cancelled: 'bg-[#ece8e2] text-ash',
  hidden: 'bg-[#ece8e2] text-ash',
  'Low stock': 'bg-[#f2d9d4] text-[#8d3626]',
  'Out of stock': 'bg-[#ece8e2] text-ash',
}

export function StatusBadge({ status }) {
  return (
    <span className={cx('inline-block whitespace-nowrap px-2 py-1 text-[0.62rem] font-semibold uppercase tracking-[0.14em]', BADGE[status] ?? 'bg-paper text-ash')}>
      {statusLabel(status)}
    </span>
  )
}

export function PageLoader({ label }) {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-[1400px] flex-col items-center justify-center gap-4 px-5" role="status" aria-live="polite">
      <div className="flex gap-1.5" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span key={i} className="h-2 w-2 animate-pulse bg-ink" style={{ animationDelay: `${i * 150}ms` }} />
        ))}
      </div>
      <p className="eyebrow text-stone">{label ?? t('common.loading')}…</p>
    </div>
  )
}
