import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import Logo from './Logo.jsx'
import LanguageSwitcher from './LanguageSwitcher.jsx'
import { useStore } from '../store/StoreContext.jsx'
import { useAuth } from '../store/AuthContext.jsx'
import { dashboardLinks } from '../lib/dashboardLinks.js'
import { t } from '../i18n/core.js'

const COLS = [
  {
    title: 'footer.marketplace',
    links: [
      ['footer.about', '/info/about'],
      ['footer.shopAll', '/shop'],
      ['footer.allBrands', '/brands'],
      ['footer.newArrivals', '/shop?new=1&sort=newest'],
    ],
  },
  {
    title: 'footer.forBrands',
    links: [
      ['footer.becomePartner', '/become-a-partner'],
      ['footer.brandDashboard', '/brand-dashboard'],
      ['footer.adminDashboard', '/admin'],
      ['footer.partnerSignIn', '/login'],
    ],
  },
  {
    title: 'footer.help',
    links: [
      ['footer.contact', '/info/contact'],
      ['footer.shipping', '/info/shipping'],
      ['footer.privacy', '/info/privacy'],
      ['footer.terms', '/info/terms'],
    ],
  },
]

export default function Footer() {
  const { notify } = useStore()
  // the admin shortcut is for admins only; everyone else never sees it
  const showAdmin = dashboardLinks(useAuth()).some((d) => d.role === 'admin')
  const cols = COLS.map((c) => ({ ...c, links: c.links.filter(([, to]) => to !== '/admin' || showAdmin) }))
  return (
    <footer className="mt-32 bg-ink text-bone">
      <div className="mx-auto max-w-[1400px] px-5 pt-20 sm:px-10">
        <div className="grid gap-14 lg:grid-cols-[1.3fr_2fr]">
          <div>
            <Logo tone="light" />
            <p className="mt-6 max-w-sm text-sm leading-relaxed text-bone/60">{t('footer.blurb')}</p>
            <form
              className="mt-8 flex max-w-sm border-b border-bone/30 focus-within:border-bone"
              onSubmit={(e) => {
                e.preventDefault()
                e.currentTarget.reset()
                notify(t('footer.subscribed'))
              }}
            >
              <label htmlFor="newsletter" className="sr-only">{t('footer.emailLabel')}</label>
              <input id="newsletter" type="email" required placeholder={t('footer.emailPlaceholder')} className="min-w-0 flex-1 bg-transparent py-3 text-sm placeholder:text-bone/40 focus:outline-none" />
              <button className="p-2" aria-label={t('footer.subscribe')}><ArrowRight className="h-4 w-4" /></button>
            </form>
            <div className="mt-8">
              <LanguageSwitcher variant="full" tone="light" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
            {cols.map((c) => (
              <div key={c.title}>
                <h2 className="eyebrow text-bone/40">{t(c.title)}</h2>
                <ul className="mt-5 space-y-3">
                  {c.links.map(([label, to]) => (
                    <li key={label}><Link to={to} className="text-sm text-bone/80 hover:text-bone">{t(label)}</Link></li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="relative mt-20 select-none overflow-hidden" aria-hidden="true">
          <p className="display whitespace-nowrap text-[22vw] leading-[0.78] text-bone/[0.07] lg:text-[17rem]">{t('footer.bigLine')}</p>
        </div>

        <div className="flex flex-col gap-4 border-t border-bone/15 py-6 text-xs text-bone/50 sm:flex-row sm:items-center sm:justify-between">
          <p>{t('footer.copyright')}</p>
          <div className="flex gap-6 uppercase tracking-[0.18em]">
            {[['Instagram', 'https://instagram.com'], ['TikTok', 'https://tiktok.com'], ['Pinterest', 'https://pinterest.com']].map(([l, h]) => (
              <a key={l} href={h} target="_blank" rel="noreferrer" className="hover:text-bone">{l}</a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  )
}
