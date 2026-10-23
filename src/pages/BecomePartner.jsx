import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, Layers, Sparkles, Truck, Upload, Users } from 'lucide-react'
import Img from '../components/Img.jsx'
import { Eyebrow } from '../components/ui.jsx'
import { useStore } from '../store/StoreContext.jsx'
import WhatsAppField from '../components/WhatsAppField.jsx'
import GoogleReviewField from '../components/GoogleReviewField.jsx'
import { normalizeGoogleReviewUrl } from '../lib/googleReview.js'
import { normalizeWhatsApp } from '../lib/whatsapp.js'
import { useAuth } from '../store/AuthContext.jsx'
import { cx, formatDate } from '../lib/format.js'
import { t } from '../i18n/core.js'
import { translateError } from '../i18n/errors.js'
import { brandCategoryLabel } from '../data/taxonomy.js'

const CATEGORIES = ['Streetwear', 'Contemporary', 'Minimal', 'Utility', 'Experimental', 'Knitwear', 'Outerwear', 'Accessories']

const EMPTY = { name: '', description: '', contactName: '', email: '', phone: '', whatsapp: '', googleReviewUrl: '', category: '', website: '', city: '', coverFile: '', logoFile: '' }

export default function BecomePartner() {
  const { submitApplication, brands } = useStore()
  const auth = useAuth()
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [done, setDone] = useState(null)
  const [busy, setBusy] = useState(false)
  const needsLogin = auth.enabled && !auth.user
  // one pending application per account (also enforced by submit_brand_application)
  const pendingMine = auth.enabled && auth.user ? brands.find((b) => b.appliedBy === auth.user.id && b.status === 'pending') : null

  useEffect(() => {
    if (!auth.profile) return
    setForm((f) => ({ ...f, contactName: f.contactName || auth.profile.full_name || '', email: f.email || auth.profile.email || '', phone: f.phone || auth.profile.phone || '' }))
  }, [auth.profile])
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  // the brand's own images only: a required cover photo and an optional logo
  const onFile = (field) => (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) return setErrors({ ...errors, [field]: t('validation.imageType') })
    if (file.size > 1.5 * 1024 * 1024) return setErrors({ ...errors, [field]: t('validation.imageSize') })
    const reader = new FileReader()
    reader.onload = () => { setForm((f) => ({ ...f, [field]: reader.result })); setErrors((er) => ({ ...er, [field]: undefined })) }
    reader.readAsDataURL(file)
  }

  const submit = async (e) => {
    e.preventDefault()
    const er = {}
    if (form.name.trim().length < 2) er.name = t('validation.brandName')
    if (form.description.trim().length < 20) er.description = t('validation.description')
    if (form.contactName.trim().length < 2) er.contactName = t('validation.contactName')
    if (!/^\S+@\S+\.\S+$/.test(form.email)) er.email = t('validation.email')
    if (form.phone.replace(/\D/g, '').length < 8) er.phone = t('validation.phone')
    if (!normalizeWhatsApp(form.whatsapp)) er.whatsapp = t('validation.whatsapp')
    if (form.googleReviewUrl.trim() && !normalizeGoogleReviewUrl(form.googleReviewUrl)) er.googleReviewUrl = t('validation.googleReview')
    if (!form.category) er.category = t('validation.category')
    if (!form.coverFile) er.coverFile = t('validation.coverImage')
    setErrors(er)
    if (Object.keys(er).length) return
    setBusy(true)
    try {
      await submitApplication(form)
      setDone(form.name.toUpperCase())
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setErrors({ submit: translateError(err.message) })
    } finally {
      setBusy(false)
    }
  }

  const err = (k) => errors[k] && <p className="mt-1 text-xs text-clay">{errors[k]}</p>

  if (done) {
    return (
      <div className="mx-auto max-w-[1100px] px-5 py-20 sm:px-10">
        <div className="flex h-14 w-14 items-center justify-center bg-teal text-bone"><Check className="h-7 w-7" /></div>
        <p className="eyebrow mt-8 text-stone">{t('partner.received')}</p>
        <h1 className="display mt-4 text-7xl sm:text-9xl">{t('partner.welcomeA')}<br />{t('partner.welcomeB')} <span className="serif-accent text-clay">{done}.</span></h1>
        <p className="mt-6 max-w-xl text-ash">
          {t('partner.receivedBody')}
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          {(!auth.enabled || auth.isAdmin) && <Link to="/admin/applications" className="btn-dark">{t('partner.seeInAdmin')} <ArrowRight className="h-4 w-4" /></Link>}
          {auth.enabled && !auth.isAdmin && <Link to="/account" className="btn-dark">{t('partner.trackInAccount')} <ArrowRight className="h-4 w-4" /></Link>}
          <button onClick={() => { setDone(null); setForm(EMPTY) }} className="btn-outline">{t('partner.submitAnother')}</button>
        </div>
      </div>
    )
  }

  return (
    <div>
      <section className="mx-auto grid max-w-[1400px] grid-cols-12 gap-x-6 gap-y-12 px-5 pb-20 pt-14 sm:px-10">
        <div className="col-span-12 lg:col-span-7">
          <Eyebrow><span className="h-px w-8 bg-current" />{t('partner.eyebrow')}</Eyebrow>
          <h1 className="display mt-6 text-[17vw] sm:text-8xl lg:text-[8.6rem]">{t('partner.titleL1')}<br />{t('partner.titleL2')}<br /><span className="serif-accent text-[0.55em] text-clay">{t('partner.titleAccent')}</span></h1>
        </div>
        <div className="relative col-span-12 lg:col-span-5">
          <Img src="whiteSuitBW" alt={t('partner.altPortrait')} w={900} className="aspect-[4/5] w-[80%]" />
          <Img src="sculptBlack" alt={t('partner.altSculpt')} w={500} className="absolute -bottom-8 end-0 aspect-square w-[46%] border-[6px] border-bone" />
        </div>
      </section>

      <section className="border-y border-ink/10 bg-paper">
        <div className="mx-auto grid max-w-[1400px] gap-px px-5 sm:px-10 md:grid-cols-4">
          {[
            [Sparkles, t('partner.v1Title'), t('partner.v1Body')],
            [Users, t('partner.v2Title'), t('partner.v2Body')],
            [Layers, t('partner.v3Title'), t('partner.v3Body')],
            [Truck, t('partner.v4Title'), t('partner.v4Body')],
          ].map(([Icon, title, d]) => (
            <div key={title} className="py-10 md:px-6 md:first:ps-0">
              <Icon className="h-5 w-5 text-teal" />
              <h2 className="mt-5 text-sm font-semibold uppercase tracking-[0.1em]">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-ash">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-[1400px] px-5 py-20 sm:px-10">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.5fr]">
          <div>
            <h2 className="display text-6xl sm:text-7xl">{t('partner.applyL1')}<br />{t('partner.applyL2')}</h2>
            <p className="mt-6 max-w-sm text-sm leading-relaxed text-ash">{t('partner.applyBodyA')} <strong className="text-ink">{t('status.pending')}</strong>{t('partner.applyBodyB')}</p>
            <ol className="mt-8 space-y-4 text-sm">
              {[t('partner.s1'), t('partner.s2'), t('partner.s3'), t('partner.s4')].map((s, i) => (
                <li key={s} className="flex items-center gap-4"><span className="display text-2xl text-clay">{String(i + 1).padStart(2, '0')}</span>{s}</li>
              ))}
            </ol>
          </div>

          {needsLogin ? (
            <div className="flex flex-col items-start justify-center gap-4 border border-ink/15 bg-white/50 p-6 sm:p-10">
              <p className="eyebrow text-stone">{t('partner.step1')}</p>
              <h3 className="display text-5xl">{t('partner.signInTitle')}</h3>
              <p className="max-w-sm text-sm text-ash">{t('partner.signInBody')}</p>
              <div className="flex flex-wrap gap-2">
                <Link to="/login?mode=signup&redirect=/become-a-partner" className="btn-dark">{t('auth.createAccount')}</Link>
                <Link to="/login?redirect=/become-a-partner" className="btn-outline">{t('nav.signIn')}</Link>
              </div>
            </div>
          ) : pendingMine ? (
            <div className="flex flex-col items-start justify-center gap-4 border border-ink/15 bg-white/50 p-6 sm:p-10">
              <p className="eyebrow text-stone">{t('status.pending')}</p>
              <h3 className="display text-5xl">{pendingMine.name}</h3>
              <p className="max-w-sm text-sm text-ash">{t('partner.alreadyPending', { date: formatDate((pendingMine.submittedAt ?? pendingMine.joinedAt).slice(0, 10)) })}</p>
              <Link to="/account" className="btn-dark">{t('partner.trackInAccount')}</Link>
            </div>
          ) : (
          <form onSubmit={submit} noValidate className="grid gap-5 border border-ink/15 bg-white/50 p-6 sm:grid-cols-2 sm:p-10">
            <div className="sm:col-span-2">
              <label htmlFor="bname" className="label">{t('partner.brandName')}</label>
              <input id="bname" value={form.name} onChange={set('name')} className="field" aria-invalid={!!errors.name} />
              {err('name')}
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="bdesc" className="label">{t('partner.brandDescription')}</label>
              <textarea id="bdesc" rows={4} value={form.description} onChange={set('description')} className="field resize-none" placeholder={t('partner.descPlaceholder')} aria-invalid={!!errors.description} />
              {err('description')}
            </div>

            <div>
              <span className="label">{t('partner.coverImage')}</span>
              <label className={cx('flex aspect-[16/10] w-full cursor-pointer flex-col items-center justify-center gap-2 border border-dashed border-ink/30 px-6 text-center text-xs text-ash hover:border-ink', form.coverFile && 'border-solid border-ink', errors.coverFile && 'border-clay')}>
                {form.coverFile ? (
                  <img src={form.coverFile} alt={t('partner.coverPreview')} className="h-full w-full object-cover" />
                ) : (
                  <><Upload className="h-5 w-5" /> {t('partner.uploadCover')}</>
                )}
                <input type="file" accept="image/*" onChange={onFile('coverFile')} className="sr-only" aria-invalid={!!errors.coverFile} />
              </label>
              <p className="mt-1.5 text-xs text-stone">{t('partner.coverHint')}</p>
              {err('coverFile')}
            </div>
            <div>
              <span className="label">{t('partner.logo')} <span className="normal-case tracking-normal text-stone">({t('common.optional')})</span></span>
              <label className={cx('flex aspect-[16/10] w-full cursor-pointer flex-col items-center justify-center gap-2 border border-dashed border-ink/30 px-6 text-center text-xs text-ash hover:border-ink', form.logoFile && 'border-solid border-ink')}>
                {form.logoFile ? (
                  <img src={form.logoFile} alt={t('partner.logoPreview')} className="h-full w-full object-contain p-2" />
                ) : (
                  <><Upload className="h-5 w-5" /> {t('partner.uploadLogo')}</>
                )}
                <input type="file" accept="image/*" onChange={onFile('logoFile')} className="sr-only" />
              </label>
              <p className="mt-1.5 text-xs text-stone">{t('partner.logoHint')}</p>
              {err('logoFile')}
            </div>

            <div>
              <label htmlFor="cname" className="label">{t('partner.contactName')}</label>
              <input id="cname" value={form.contactName} onChange={set('contactName')} autoComplete="name" className="field" aria-invalid={!!errors.contactName} />
              {err('contactName')}
            </div>
            <div>
              <label htmlFor="bcat" className="label">{t('partner.brandCategory')}</label>
              <select id="bcat" value={form.category} onChange={set('category')} className="field" aria-invalid={!!errors.category}>
                <option value="">{t('common.select')}</option>
                {CATEGORIES.map((c) => <option key={c} value={c}>{brandCategoryLabel(c)}</option>)}
              </select>
              {err('category')}
            </div>
            <div>
              <label htmlFor="bemail" className="label">{t('fields.email')}</label>
              <input id="bemail" type="email" value={form.email} onChange={set('email')} autoComplete="email" className="field" aria-invalid={!!errors.email} />
              {err('email')}
            </div>
            <div>
              <label htmlFor="bphone" className="label">{t('fields.phone')}</label>
              <input id="bphone" type="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" className="field" aria-invalid={!!errors.phone} />
              {err('phone')}
            </div>
            <div className="sm:col-span-2">
              <WhatsAppField id="bwhatsapp" value={form.whatsapp} onChange={(v) => setForm({ ...form, whatsapp: v })} error={errors.whatsapp} />
            </div>
            <div className="sm:col-span-2">
              <GoogleReviewField id="bgoogle" value={form.googleReviewUrl} onChange={(v) => setForm({ ...form, googleReviewUrl: v })} error={errors.googleReviewUrl} />
            </div>
            <div>
              <label htmlFor="bweb" className="label">{t('partner.website')} <span className="normal-case tracking-normal text-stone">({t('common.optional')})</span></label>
              <input id="bweb" value={form.website} onChange={set('website')} placeholder="instagram.com/yourbrand" className="field" />
            </div>
            <div>
              <label htmlFor="bcity" className="label">{t('fields.city')} <span className="normal-case tracking-normal text-stone">({t('common.optional')})</span></label>
              <input id="bcity" value={form.city} onChange={set('city')} className="field" />
            </div>
            <div className="flex flex-col gap-3 pt-2 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-stone">{auth.enabled ? t('partner.startsPending') : t('partner.demoForm')}</p>
              <button type="submit" disabled={busy} className="btn-dark">{busy ? t('partner.submitting') : t('partner.submit')} <ArrowRight className="h-4 w-4" /></button>
            </div>
            {errors.submit && <p className="text-sm text-clay sm:col-span-2" role="alert">{errors.submit}</p>}
          </form>
          )}
        </div>
      </section>
    </div>
  )
}
