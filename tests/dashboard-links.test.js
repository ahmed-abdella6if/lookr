// Dashboard shortcuts in the header, mobile menu and footer: right links per role, in both languages.
import { afterAll, describe, expect, it } from 'vitest'
import { dashboardLinks } from '../src/lib/dashboardLinks.js'
import { setCurrentLang, t } from '../src/i18n/core.js'

const live = (over) => ({ enabled: true, loading: false, isAdmin: false, isBrandMember: false, ...over })
const roles = (auth) => dashboardLinks(auth).map((d) => d.role)

describe('dashboard links by role', () => {
  it('customers and signed-out visitors get no dashboard links (and no admin link)', () => {
    expect(dashboardLinks(live())).toEqual([])
    expect(dashboardLinks(live({ user: null }))).toEqual([])
  })
  it('brand owners get the brand dashboard only', () => {
    expect(dashboardLinks(live({ isBrandMember: true }))).toEqual([{ to: '/brand-dashboard', key: 'nav.brandDashboard', role: 'brand' }])
  })
  it('admins get the admin dashboard; an admin who also runs a brand gets both', () => {
    expect(roles(live({ isAdmin: true }))).toEqual(['admin'])
    expect(roles(live({ isAdmin: true, isBrandMember: true }))).toEqual(['brand', 'admin'])
  })
  it('while the session is still loading nothing privileged is shown', () => {
    expect(dashboardLinks(live({ loading: true }))).toEqual([])
  })
})

describe('dashboard link labels in English and Arabic', () => {
  afterAll(() => setCurrentLang('en'))
  it('English', () => {
    setCurrentLang('en')
    expect(t('nav.brandDashboard')).toBe('Brand dashboard')
    expect(t('nav.adminDashboard')).toBe('Admin dashboard')
  })
  it('Arabic', () => {
    setCurrentLang('ar')
    expect(t('nav.brandDashboard')).toBe('لوحة العلامة')
    expect(t('nav.adminDashboard')).toBe('لوحة الإدارة')
  })
})
