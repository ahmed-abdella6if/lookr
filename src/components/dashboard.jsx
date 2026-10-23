import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { LogOut, Store, X } from 'lucide-react'
import Logo from './Logo.jsx'
import { cx } from '../lib/format.js'
import { accountLabel } from '../lib/username.js'
import { useAuth } from '../store/AuthContext.jsx'
import { t } from '../i18n/core.js'
import LanguageSwitcher from './LanguageSwitcher.jsx'

/** Shared chrome for the owner and brand dashboards. */
export function DashboardShell({ title, badge, nav, base, children, sidebarFooter, topRight }) {
  return (
    <div className="min-h-screen bg-[#efeae1] lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="border-b border-ink/10 bg-ink text-bone lg:sticky lg:top-0 lg:h-screen lg:border-b-0">
        <div className="flex h-16 items-center justify-between px-5 lg:h-20">
          <Link to="/" aria-label={t('dash.backToStore')}><Logo tone="light" /></Link>
          <span className="eyebrow bg-teal px-1.5 py-0.5 text-[0.55rem] text-bone lg:hidden">{badge}</span>
        </div>
        <div className="hidden px-5 pb-6 lg:block">
          <span className="eyebrow bg-teal px-2 py-1 text-[0.58rem] text-bone">{badge}</span>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible lg:pb-0" aria-label={badge}>
          {nav.map(({ to, label, icon: Icon, count }) => (
            <NavLink
              key={to}
              to={to ? `${base}/${to}` : base}
              end
              className={({ isActive }) =>
                cx(
                  'flex shrink-0 items-center gap-3 whitespace-nowrap px-3 py-2.5 text-[0.78rem] font-medium transition-colors',
                  isActive ? 'bg-bone text-ink' : 'text-bone/65 hover:bg-bone/10 hover:text-bone',
                )
              }
            >
              <Icon className="h-4 w-4" strokeWidth={1.6} />
              <span className="flex-1">{label}</span>
              {count > 0 && <span className="bg-clay px-1.5 text-[0.62rem] font-bold text-bone">{count}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto hidden px-5 pt-10 lg:block">
          {sidebarFooter}
          <LanguageSwitcher variant="full" tone="light" className="mt-5" />
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-ink/10 bg-[#efeae1]/90 px-5 backdrop-blur sm:px-8 lg:h-20">
          <h1 className="display truncate text-3xl sm:text-4xl">{title}</h1>
          <div className="flex items-center gap-3">
            {topRight}
            <LanguageSwitcher className="inline-flex lg:hidden" />
            <Link to="/" aria-label={t('dash.viewStore')} className="inline-flex shrink-0 items-center gap-1.5 border border-ink px-2.5 py-2 text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-ink transition-colors hover:bg-ink hover:text-bone sm:px-3">
              <Store className="h-4 w-4 sm:h-3.5 sm:w-3.5" /> <span className="hidden sm:inline">{t('dash.viewStore')}</span>
            </Link>
          </div>
        </header>
        <main className="p-5 sm:p-8">{children}</main>
      </div>
    </div>
  )
}

export function StatCard({ label, value, note, accent = false }) {
  return (
    <div className={cx('p-5', accent ? 'bg-ink text-bone' : 'bg-bone')}>
      <p className={cx('eyebrow text-[0.6rem]', accent ? 'text-bone/50' : 'text-stone')}>{label}</p>
      <p className="display mt-3 text-4xl tabular-nums sm:text-5xl">{value}</p>
      {note && <p className={cx('mt-2 text-xs', accent ? 'text-bone/60' : 'text-ash')}>{note}</p>}
    </div>
  )
}

export function Panel({ title, action, children, className = '' }) {
  return (
    <section className={cx('bg-bone', className)}>
      {title && (
        <div className="flex items-center justify-between gap-4 border-b border-ink/10 px-5 py-4">
          <h2 className="eyebrow text-ink">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

/** Single-series bar chart. One hue, thin bars, hover tooltip, recessive axis. */
export function BarChart({ data, format = (v) => v, height = 200, label = 'Chart' }) {
  const [hover, setHover] = useState(null)
  const max = Math.max(...data.map((d) => d.value), 1)
  return (
    <figure className="px-5 pb-5 pt-6" aria-label={label}>
      <div className="relative flex items-end gap-1.5 border-b border-ink/15 sm:gap-3" style={{ height }}>
        {[0.25, 0.5, 0.75].map((f) => (
          <div key={f} className="pointer-events-none absolute inset-x-0 border-t border-ink/[0.06]" style={{ bottom: `${f * 100}%` }} aria-hidden="true" />
        ))}
        {data.map((d, i) => (
          <div
            key={d.label}
            className="relative flex h-full flex-1 cursor-default items-end justify-center"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            tabIndex={0}
            aria-label={`${d.label}: ${format(d.value)}`}
          >
            <div
              className={cx('w-full max-w-9 rounded-t-[4px] transition-colors', hover === i ? 'bg-ink' : i === data.length - 1 ? 'bg-teal' : 'bg-ink/70')}
              style={{ height: `${Math.max(2, (d.value / max) * 100)}%` }}
            />
            {hover === i && (
              <div className="absolute bottom-full z-10 mb-2 whitespace-nowrap bg-ink px-2.5 py-1.5 text-[0.7rem] text-bone shadow-lg">
                <span className="text-bone/60">{d.label}</span> · <span className="font-semibold">{format(d.value)}</span>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-1.5 sm:gap-3">
        {data.map((d) => (
          <span key={d.label} className="flex-1 truncate text-center text-[0.62rem] uppercase tracking-[0.1em] text-stone">{d.label}</span>
        ))}
      </div>
    </figure>
  )
}

export function Modal({ title, onClose, children, wide = false }) {
  return (
    <div className="fixed inset-0 z-[70] flex animate-fade-in items-start justify-center overflow-y-auto bg-ink/50 p-4 sm:items-center" onClick={onClose}>
      <div
        className={cx('my-8 w-full bg-bone shadow-2xl', wide ? 'max-w-3xl' : 'max-w-lg')}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-center justify-between border-b border-ink/10 px-6 py-4">
          <h2 className="display text-3xl">{title}</h2>
          <button onClick={onClose} aria-label={t('common.close')} className="p-1"><X className="h-5 w-5" /></button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  )
}

export function Table({ head, children, empty }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-start text-sm">
        <thead>
          <tr className="border-b border-ink/10">
            {head.map((h) => (
              <th key={h} scope="col" className="eyebrow whitespace-nowrap px-5 py-3 text-[0.6rem] font-semibold text-stone">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-ink/[0.07]">{children}</tbody>
      </table>
      {empty}
    </div>
  )
}

export const SelectFilter = ({ value, onChange, options, label }) => (
  <label className="flex items-center gap-2">
    <span className="sr-only">{label}</span>
    <select value={value} onChange={(e) => onChange(e.target.value)} className="border border-ink/15 bg-white/70 px-3 py-2 text-xs focus:border-ink focus:outline-none">
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  </label>
)

export function SidebarAccount({ demoNote }) {
  const auth = useAuth()
  if (!auth.enabled) return <p className="text-xs leading-relaxed text-bone/40">{demoNote}</p>
  return (
    <div className="text-xs text-bone/50">
      <p>{t('auth.signedInAs')}</p>
      <p className="mt-0.5 truncate text-bone/80" dir="ltr">{accountLabel(auth.user?.email, auth.profile?.username)}</p>
      <button onClick={auth.signOut} className="mt-3 inline-flex items-center gap-1.5 uppercase tracking-[0.14em] text-bone/60 hover:text-bone">
        <LogOut className="h-3.5 w-3.5" /> {t('auth.signOut')}
      </button>
    </div>
  )
}
