import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { t } from '../i18n/core.js'

export default function NotFound() {
  return (
    <div className="mx-auto max-w-[1400px] px-5 py-24 sm:px-10">
      <p className="eyebrow text-stone">{t('notFound.eyebrow')}</p>
      <h1 className="display mt-6 text-[30vw] leading-[0.8] lg:text-[22rem]">{t('notFound.title')}<span className="text-teal">.</span></h1>
      <p className="mt-6 max-w-md text-ash">{t('notFound.body')}</p>
      <div className="mt-8 flex gap-3">
        <Link to="/" className="btn-dark">{t('error.home')} <ArrowRight className="h-4 w-4" /></Link>
        <Link to="/shop" className="btn-outline">{t('nav.shop')}</Link>
      </div>
    </div>
  )
}
