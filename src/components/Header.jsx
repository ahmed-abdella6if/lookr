import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Menu, Search, ShoppingBag, User, X, ArrowRight, LayoutDashboard } from 'lucide-react'
import Logo from './Logo.jsx'
import LanguageSwitcher from './LanguageSwitcher.jsx'
import { useStore } from '../store/StoreContext.jsx'
import { useAuth } from '../store/AuthContext.jsx'
import { cx } from '../lib/format.js'
import { dashboardLinks } from '../lib/dashboardLinks.js'
import { accountLabel } from '../lib/username.js'
import { t } from '../i18n/core.js'

const NAV = [
  { to: '/shop', key: 'nav.shop' },
  { to: '/brands', key: 'nav.brands' },
  { to: '/shop?new=1&sort=newest', key: 'nav.newArrivals' },
]

const QUICK_SEARCHES = ['cargo', 'wide-leg', 'linen', 'knit', 'boots', 'oversized']

function SearchOverlay({ open, onClose }) {
  const [q, setQ] = useState('')
  const navigate = useNavigate()
  const ref = useRef(null)
  useEffect(() => {
    if (open) setTimeout(() => ref.current?.focus(), 30)
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[60] animate-fade-in bg-ink/40 backdrop-blur-[2px]" onClick={onClose}>
      <div className="bg-bone" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={t('search.title')}>
        <form
          className="mx-auto flex max-w-[1400px] items-center gap-4 px-5 py-6 sm:px-10 sm:py-10"
          onSubmit={(e) => {
            e.preventDefault()
            navigate(`/shop?q=${encodeURIComponent(q.trim())}`)
            onClose()
            setQ('')
          }}
        >
          <Search className="h-6 w-6 shrink-0 text-stone" />
          <label htmlFor="site-search" className="sr-only">{t('search.label')}</label>
          <input
            id="site-search"
            ref={ref}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('search.placeholder')}
            className="display min-w-0 flex-1 bg-transparent text-4xl placeholder:text-ink/20 focus:outline-none sm:text-6xl"
          />
          <button type="submit" className="btn-dark hidden sm:inline-flex">{t('search.submit')} <ArrowRight className="h-4 w-4" /></button>
          <button type="button" onClick={onClose} className="p-2" aria-label={t('search.close')}><X className="h-6 w-6" /></button>
        </form>
        <div className="mx-auto flex max-w-[1400px] flex-wrap gap-2 px-5 pb-8 sm:px-10">
          {QUICK_SEARCHES.map((term) => (
            <button
              key={term}
              onClick={() => { navigate(`/shop?q=${term}`); onClose() }}
              className="border border-ink/15 px-3 py-1.5 text-xs uppercase tracking-[0.14em] text-ash hover:border-ink hover:text-ink"
            >
              {t(`search.quick.${term}`)}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function Header() {
  const { cartCount } = useStore()
  const auth = useAuth()
  const signedOut = auth.enabled && !auth.loading && !auth.user
  const dashboards = dashboardLinks(auth)
  const [menu, setMenu] = useState(false)
  const [search, setSearch] = useState(false)
  const [bump, setBump] = useState(false)
  const location = useLocation()

  useEffect(() => { setMenu(false) }, [location.pathname, location.search])
  useEffect(() => {
    if (!cartCount) return
    setBump(true)
    const id = setTimeout(() => setBump(false), 400)
    return () => clearTimeout(id)
  }, [cartCount])

  const isActive = (to) => {
    const [path, qs] = to.split('?')
    if (qs) return location.pathname === path && location.search.includes('new=1')
    return location.pathname.startsWith(path) && !location.search.includes('new=1')
  }

  const announcements = ['announce.delivery', 'announce.brands', 'announce.matching', 'announce.demo']

  return (
    <>
      <div className="overflow-hidden bg-ink text-bone" dir="ltr">
        <div className="flex w-max animate-marquee gap-12 py-2 text-[0.65rem] uppercase tracking-[0.24em]">
          {Array.from({ length: 2 }).map((_, k) => (
            <div key={k} className="flex gap-12" aria-hidden={k === 1}>
              {announcements.map((a) => (
                <span key={a} className="flex gap-12"><span>{t(a)}</span><span aria-hidden="true">·</span></span>
              ))}
            </div>
          ))}
        </div>
      </div>
      <header className="sticky top-0 z-50 border-b border-ink/10 bg-bone/90 backdrop-blur-md">
        <div className="mx-auto grid h-16 max-w-[1400px] grid-cols-[1fr_auto_1fr] items-center px-5 sm:px-10">
          <nav className="hidden items-center gap-7 lg:flex" aria-label={t('nav.primary')}>
            {NAV.map((n) => (
              <Link
                key={n.key}
                to={n.to}
                className={cx(
                  'relative text-[0.72rem] font-semibold uppercase tracking-[0.2em] transition-colors after:absolute after:-bottom-1 after:start-0 after:h-px after:bg-ink after:transition-all',
                  isActive(n.to) ? 'text-ink after:w-full' : 'text-ash hover:text-ink after:w-0 hover:after:w-full',
                )}
              >
                {t(n.key)}
              </Link>
            ))}
          </nav>
          <button className="-ms-2 p-2 lg:hidden" onClick={() => setMenu(true)} aria-label={t('nav.openMenu')} aria-expanded={menu}>
            <Menu className="h-5 w-5" />
          </button>

          <Link to="/" aria-label={t('nav.home')} className="justify-self-center">
            <Logo />
          </Link>

          <div className="flex items-center justify-end gap-1 sm:gap-2">
            {dashboards.length ? (
              dashboards.map((d, i) => (
                <NavLink
                  key={d.to}
                  to={d.to}
                  className={({ isActive }) => cx(
                    'me-2 hidden border border-ink px-3.5 py-2 text-[0.66rem] font-semibold uppercase tracking-[0.2em] transition-colors hover:bg-ink hover:text-bone',
                    // at lg width only one fits: the last one (admin for admins, brand for owners)
                    i === dashboards.length - 1 ? 'lg:inline-block' : 'xl:inline-block',
                    isActive && 'bg-ink text-bone',
                  )}
                >
                  {t(d.key)}
                </NavLink>
              ))
            ) : (
              <NavLink
                to="/become-a-partner"
                className="me-2 hidden border border-ink px-3.5 py-2 text-[0.66rem] font-semibold uppercase tracking-[0.2em] transition-colors hover:bg-ink hover:text-bone xl:inline-block"
              >
                {t('nav.forBrands')}
              </NavLink>
            )}
            <span className={cx('me-1 hidden h-5 w-px bg-ink/15', dashboards.length ? 'lg:block' : 'xl:block')} aria-hidden="true" />
            <LanguageSwitcher className="hidden sm:inline-flex" />
            <button onClick={() => setSearch(true)} className="p-2 text-ink/80 hover:text-ink" aria-label={t('search.title')}>
              <Search className="h-[1.15rem] w-[1.15rem]" />
            </button>
            {signedOut ? (
              <Link to="/login" className="hidden px-2 py-2 text-[0.66rem] font-semibold uppercase tracking-[0.18em] text-ink/80 hover:text-ink sm:block">{t('nav.signIn')}</Link>
            ) : (
              <Link to="/account" className="relative hidden p-2 text-ink/80 hover:text-ink sm:block" aria-label={auth.user ? `${t('nav.account')} (${accountLabel(auth.user.email, auth.profile?.username)})` : t('nav.account')}>
                <User className="h-[1.15rem] w-[1.15rem]" />
                {auth.user && <span className="absolute end-1 top-1 h-1.5 w-1.5 bg-teal" aria-hidden="true" />}
              </Link>
            )}
            {dashboards.length > 0 && (
              // on phones and tablets the dashboard is one tap away, not hidden in the menu
              <Link to={dashboards[dashboards.length - 1].to} className="flex items-center gap-1.5 rounded-full bg-ink px-2.5 py-1.5 text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-bone lg:hidden" aria-label={t(dashboards[dashboards.length - 1].key)}>
                <LayoutDashboard className="h-4 w-4" /> <span className="hidden min-[400px]:inline">{t('nav.dashboard')}</span>
              </Link>
            )}
            <Link to="/cart" className="relative p-2 text-ink/80 hover:text-ink" aria-label={t('nav.bagItems', { n: cartCount })}>
              <ShoppingBag className="h-[1.15rem] w-[1.15rem]" />
              <span
                className={cx(
                  'absolute -end-0.5 top-0.5 flex h-[1.05rem] min-w-[1.05rem] items-center justify-center bg-ink px-1 text-[0.6rem] font-bold text-bone transition-transform',
                  bump && 'scale-125 bg-teal',
                  !cartCount && 'bg-ink/30',
                )}
              >
                {cartCount}
              </span>
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile menu */}
      {menu && (
        <div className="fixed inset-0 z-[60] animate-fade-in bg-ink/40 lg:hidden" onClick={() => setMenu(false)}>
          <aside className="flex h-full w-[86%] max-w-sm flex-col overflow-y-auto bg-bone" onClick={(e) => e.stopPropagation()} aria-label={t('nav.mobileMenu')}>
            <div className="flex h-16 items-center justify-between border-b border-ink/10 px-5">
              <Logo />
              <button onClick={() => setMenu(false)} className="p-2" aria-label={t('nav.closeMenu')}><X className="h-5 w-5" /></button>
            </div>
            <nav className="flex flex-col px-5 py-6" aria-label={t('nav.mobileMenu')}>
              {[
                ...NAV.map((n) => ({ to: n.to, label: t(n.key) })),
                ...dashboards.map((d) => ({ to: d.to, label: t(d.key) })),
                signedOut ? { to: '/login', label: t('nav.signIn') } : { to: '/account', label: t('nav.account') },
                { to: '/cart', label: t('nav.bagCount', { n: cartCount }) },
              ].map((n) => (
                <Link key={n.to} to={n.to} className="display border-b border-ink/10 py-4 text-5xl">
                  {n.label}
                </Link>
              ))}
              <Link to="/become-a-partner" className="btn-dark mt-8">{t('nav.forBrands')}</Link>
              <div className="mt-6">
                <p className="label">{t('nav.language')}</p>
                <LanguageSwitcher variant="full" />
              </div>
            </nav>
          </aside>
        </div>
      )}
      <SearchOverlay open={search} onClose={() => setSearch(false)} />
    </>
  )
}
