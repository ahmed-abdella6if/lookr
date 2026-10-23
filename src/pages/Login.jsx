import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, MailCheck } from 'lucide-react'
import Img from '../components/Img.jsx'
import { Eyebrow } from '../components/ui.jsx'
import { useAuth } from '../store/AuthContext.jsx'
import { cx } from '../lib/format.js'
import { t } from '../i18n/core.js'
import { translateError } from '../i18n/errors.js'
import { identifierError, isValidUsername } from '../lib/username.js'
import { redeemResetCode } from '../services/supabaseApi.js'

export default function Login() {
  const auth = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const redirect = params.get('redirect')
  const initialMode = ['signup', 'forgot', 'forgotEmail', 'reset'].includes(params.get('mode')) ? params.get('mode') : 'signin'
  const [mode, setMode] = useState(initialMode)
  const [form, setForm] = useState({ fullName: '', email: '', username: '', code: '', password: '', confirm: '' })
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Once signed in (and the profile has loaded) send people where they need to go.
  useEffect(() => {
    // a password-recovery link signs the user in; stay here until the new password is set
    if (!auth.enabled || auth.loading || !auth.user || mode === 'reset') return
    if (redirect) navigate(redirect, { replace: true })
    else if (auth.isAdmin) navigate('/admin', { replace: true })
    else if (auth.isBrandMember) navigate('/brand-dashboard', { replace: true })
    else if (auth.profile) navigate('/account', { replace: true })
  }, [auth.enabled, auth.loading, auth.user, auth.profile, auth.isAdmin, auth.isBrandMember, redirect, navigate, mode])

  if (!auth.enabled) {
    return (
      <div className="mx-auto max-w-xl px-5 py-24 text-center">
        <h1 className="display text-6xl">{t('login.demoTitle')}</h1>
        <p className="mt-4 text-ash">{t('login.demoBody')}</p>
        <Link to="/" className="btn-dark mt-8">{t('common.backToStore')}</Link>
      </div>
    )
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const requestReset = async (e) => {
    e.preventDefault()
    setError('')
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return setError(t('validation.email'))
    setBusy(true)
    try {
      await auth.requestPasswordReset(form.email.trim())
      setNotice(t('login.resetSent'))
    } catch (err) {
      setError(translateError(err.message))
    } finally {
      setBusy(false)
    }
  }

  // username-only accounts: a one-time code from a LOOKR admin + a new password
  const redeemCode = async (e) => {
    e.preventDefault()
    setError('')
    if (!isValidUsername(form.username)) return setError(t('validation.username'))
    if (form.code.toUpperCase().replace(/[^A-Z0-9]/g, '').length !== 10) return setError(t('validation.resetCode'))
    if (form.password.length < 6) return setError(t('errors.passwordShort'))
    if (form.password !== form.confirm) return setError(t('login.passwordMismatch'))
    setBusy(true)
    try {
      await redeemResetCode({ username: form.username.trim(), code: form.code, password: form.password })
      setForm((f) => ({ ...f, email: f.username.trim(), code: '', password: '', confirm: '' }))
      setMode('signin')
      setNotice(t('login.passwordResetDone'))
    } catch (err) {
      setError(translateError(err.message))
    } finally {
      setBusy(false)
    }
  }

  const saveNewPassword = async (e) => {
    e.preventDefault()
    setError('')
    if (form.password.length < 6) return setError(t('errors.passwordShort'))
    if (form.password !== form.confirm) return setError(t('login.passwordMismatch'))
    setBusy(true)
    try {
      await auth.updatePassword(form.password)
      setForm({ ...form, password: '', confirm: '' })
      setNotice(t('login.passwordUpdated'))
      setMode('signin') // the effect above now takes the signed-in user onwards
    } catch (err) {
      setError(translateError(err.message))
    } finally {
      setBusy(false)
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (mode === 'signin') {
      // a username (older accounts that have no username yet may still use their email here)
      const idError = identifierError(form.email)
      if (idError) return setError(t(idError))
    } else if (!isValidUsername(form.username)) {
      return setError(t('validation.username'))
    }
    if (form.password.length < 6) return setError(t('errors.passwordShort'))
    if (mode === 'signup' && form.fullName.trim().length < 2) return setError(t('validation.fullName'))
    setBusy(true)
    try {
      if (mode === 'signin') {
        const roles = await auth.signIn(form.email.trim(), form.password)
        // admins and brand owners land on their dashboard (unless a page asked to come back)
        navigate(redirect || (roles.isAdmin ? '/admin' : roles.isBrandMember ? '/brand-dashboard' : '/account'), { replace: true })
      }
      else {
        const { signedIn } = await auth.signUp({ username: form.username.trim(), password: form.password, fullName: form.fullName.trim() })
        if (signedIn) navigate(redirect || '/account', { replace: true })
        else { setMode('signin'); setForm((f) => ({ ...f, email: f.username, password: '' })); setNotice(t('login.accountCreated')) }
      }
    } catch (err) {
      setError(translateError(err.message))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto grid max-w-[1400px] gap-12 px-5 py-14 sm:px-10 lg:grid-cols-[1fr_1.1fr] lg:items-center">
      <div className="relative hidden lg:block">
        <Img src="bwCapTee" alt={t('login.altPortrait')} w={900} className="aspect-[4/5] w-[78%]" />
        <Img src="beigeCargoTeal" alt={t('login.altCargo')} w={500} className="absolute -bottom-8 end-0 aspect-[3/4] w-[44%] border-[6px] border-bone" />
      </div>

      <div className="mx-auto w-full max-w-md">
        <Eyebrow><span className="h-px w-8 bg-current" />{mode === 'signup' ? t('login.join') : t('login.welcomeBack')}</Eyebrow>
        <h1 className="display mt-5 text-7xl sm:text-8xl">{mode === 'signup' ? t('auth.createAccount') : t('nav.signIn')}</h1>
        <p className="mt-4 text-sm text-ash">{t('login.intro')}</p>

        {(mode === 'forgot' || mode === 'forgotEmail' || mode === 'reset') ? (
          <div className="mt-8">
            <h2 className="eyebrow text-ink">{mode === 'forgot' ? t('login.codeTitle') : mode === 'forgotEmail' ? t('login.forgotTitle') : t('login.resetTitle')}</h2>
            {mode === 'reset' && !auth.loading && !auth.user ? (
              <div className="mt-4 space-y-4 text-sm">
                <p className="text-clay" role="alert">{t('login.resetExpired')}</p>
                <button onClick={() => { setMode('forgotEmail'); setError('') }} className="btn-outline">{t('login.sendAgain')}</button>
              </div>
            ) : notice && mode === 'forgotEmail' ? (
              <div className="mt-4 border border-teal/40 bg-teal-soft/40 p-6 text-sm" role="status">
                <MailCheck className="h-6 w-6 text-teal" />
                <p className="mt-3">{notice}</p>
                <button onClick={() => { setMode('signin'); setNotice('') }} className="btn-outline mt-5">{t('login.backToSignIn')}</button>
              </div>
            ) : (
              <form onSubmit={mode === 'forgot' ? redeemCode : mode === 'forgotEmail' ? requestReset : saveNewPassword} noValidate className="mt-4 space-y-5">
                <p className="text-sm text-ash">{mode === 'forgot' ? t('login.codeIntro') : mode === 'forgotEmail' ? t('login.forgotIntro') : t('login.resetIntro')}</p>
                {mode === 'forgot' && (
                  <>
                    <div>
                      <label htmlFor="reset-username" className="label">{t('fields.username')}</label>
                      <input id="reset-username" value={form.username} onChange={set('username')} autoComplete="username" autoCapitalize="none" spellCheck={false} dir="ltr" maxLength={30} className="field" />
                    </div>
                    <div>
                      <label htmlFor="reset-code" className="label">{t('login.resetCode')}</label>
                      <input id="reset-code" value={form.code} onChange={set('code')} autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} dir="ltr" maxLength={11} placeholder="XXXXX-XXXXX" className="field font-mono tracking-[0.15em]" />
                    </div>
                  </>
                )}
                {mode === 'forgotEmail' ? (
                  <div>
                    <label htmlFor="reset-email" className="label">{t('fields.email')}</label>
                    <input id="reset-email" type="email" value={form.email} onChange={set('email')} autoComplete="email" className="field" />
                  </div>
                ) : (
                  <>
                    <div>
                      <label htmlFor="new-password" className="label">{t('login.newPassword')}</label>
                      <input id="new-password" type="password" value={form.password} onChange={set('password')} autoComplete="new-password" className="field" />
                    </div>
                    <div>
                      <label htmlFor="confirm-password" className="label">{t('login.confirmPassword')}</label>
                      <input id="confirm-password" type="password" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" className="field" />
                    </div>
                  </>
                )}
                {error && <p className="text-sm text-clay" role="alert">{error}</p>}
                <button type="submit" disabled={busy} className="btn-dark w-full">
                  {busy ? t('common.pleaseWait') : mode === 'forgotEmail' ? t('login.sendLink') : t('login.savePassword')} <ArrowRight className="h-4 w-4" />
                </button>
                {(mode === 'forgot' || mode === 'forgotEmail') && (
                  <div className="flex flex-wrap justify-between gap-3">
                    <button type="button" onClick={() => { setMode('signin'); setError('') }} className="text-xs uppercase tracking-[0.14em] text-ash underline-offset-4 hover:text-ink hover:underline">{t('login.backToSignIn')}</button>
                    <button type="button" onClick={() => { setMode(mode === 'forgot' ? 'forgotEmail' : 'forgot'); setError(''); setNotice('') }} className="text-xs text-ash underline underline-offset-4 hover:text-ink">
                      {mode === 'forgot' ? t('login.useEmailInstead') : t('login.useCodeInstead')}
                    </button>
                  </div>
                )}
              </form>
            )}
          </div>
        ) : (<>
        <div className="mt-8 grid grid-cols-2 border border-ink/15" role="tablist">
          {[['signin', t('nav.signIn')], ['signup', t('auth.createAccount')]].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={mode === k} onClick={() => { setMode(k); setError('') }} className={cx('py-3 text-[0.68rem] font-semibold uppercase tracking-[0.18em]', mode === k ? 'bg-ink text-bone' : 'text-ash hover:text-ink')}>
              {l}
            </button>
          ))}
        </div>

        {(
          <form onSubmit={submit} noValidate className="mt-8 space-y-5">
            {mode === 'signup' && (
              <div>
                <label htmlFor="fullName" className="label">{t('fields.fullName')}</label>
                <input id="fullName" value={form.fullName} onChange={set('fullName')} autoComplete="name" className="field" />
              </div>
            )}
            {mode === 'signin' ? (
              <div>
                <label htmlFor="email" className="label">{t('fields.username')}</label>
                <input id="email" type="text" value={form.email} onChange={set('email')} autoComplete="username" autoCapitalize="none" spellCheck={false} dir="ltr" className="field" />
              </div>
            ) : (
              <div>
                <label htmlFor="username" className="label">{t('fields.username')}</label>
                <input id="username" type="text" value={form.username} onChange={set('username')} autoComplete="username" autoCapitalize="none" spellCheck={false} dir="ltr" maxLength={30} className="field" />
                <p className="mt-1.5 text-xs text-stone">{t('login.usernameSignupHint')}</p>
              </div>
            )}
            <div>
              <label htmlFor="password" className="label">{t('fields.password')}</label>
              <input id="password" type="password" value={form.password} onChange={set('password')} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} className="field" />
            </div>
            {notice && mode === 'signin' && <p className="text-sm text-teal" role="status">{notice}</p>}
            {error && <p className="text-sm text-clay" role="alert">{error}</p>}
            <button type="submit" disabled={busy} className="btn-dark w-full">
              {busy ? t('common.pleaseWait') : mode === 'signin' ? t('nav.signIn') : t('auth.createAccount')} <ArrowRight className="h-4 w-4" />
            </button>
            {mode === 'signin' && (
              <button type="button" onClick={() => { setMode('forgot'); setError(''); setNotice('') }} className="text-xs uppercase tracking-[0.14em] text-ash underline-offset-4 hover:text-ink hover:underline">
                {t('login.forgot')}
              </button>
            )}
          </form>
        )}
        </>)}
        <p className="mt-6 text-xs text-stone">{t('login.partnersToo')}</p>
      </div>
    </div>
  )
}
