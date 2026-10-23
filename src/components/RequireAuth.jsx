import { Link, Navigate, useLocation } from 'react-router-dom'
import { Lock } from 'lucide-react'
import Logo from './Logo.jsx'
import { useAuth } from '../store/AuthContext.jsx'
import { t } from '../i18n/core.js'
import { accountLabel } from '../lib/username.js'

function FullScreen({ children }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-bone px-5 text-center">
      <Link to="/"><Logo /></Link>
      {children}
    </div>
  )
}

/**
 * Route guard.
 *   role="user"  – any signed-in user
 *   role="admin" – profiles.role = 'admin'
 *   role="brand" – member of at least one brand (admins pass too)
 * Demo mode (no Supabase configured) lets everything through.
 * The database enforces the same rules with RLS; this only shapes the UI.
 */
export default function RequireAuth({ role = 'user', children }) {
  const auth = useAuth()
  const location = useLocation()

  if (!auth.enabled) return children
  if (auth.loading) {
    return (
      <FullScreen>
        <p className="eyebrow animate-pulse text-stone">{t('auth.checking')}</p>
      </FullScreen>
    )
  }
  if (!auth.user) {
    return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`} replace />
  }

  const allowed = role === 'user' || (role === 'admin' && auth.isAdmin) || (role === 'brand' && (auth.isBrandMember || auth.isAdmin))
  if (allowed) return children

  return (
    <FullScreen>
      <Lock className="h-8 w-8 text-stone" strokeWidth={1.4} />
      <h1 className="display text-6xl">{t('auth.noAccess')}</h1>
      <p className="max-w-md text-sm text-ash">
        {role === 'admin' ? t('auth.adminOnly') : t('auth.brandOnly')}
        <br />{t('auth.signedInAs')} <span className="text-ink" dir="ltr">{accountLabel(auth.user.email, auth.profile?.username)}</span>
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link to="/" className="btn-dark">{t('common.backToStore')}</Link>
        {role === 'brand' && <Link to="/become-a-partner" className="btn-outline">{t('nav.forBrands')}</Link>}
        <button onClick={auth.refreshProfile} className="btn-outline">{t('auth.checkAgain')}</button>
        <button onClick={auth.signOut} className="btn-outline">{t('auth.signOut')}</button>
      </div>
    </FullScreen>
  )
}
