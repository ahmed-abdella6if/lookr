import { Link, useParams } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Eyebrow } from '../components/ui.jsx'
import { t } from '../i18n/core.js'

const PAGES = {
  about: { body: ['p1', 'p2'] },
  // the email and phone lines open the mail app / dialler
  contact: { body: ['p1', 'p2', 'p3'], links: { p1: 'mailto:lookr260@gmail.com', p2: 'tel:+201201025245' } },
  shipping: { body: ['p1', 'p2', 'p3'] },
  privacy: { body: ['p1'] },
  terms: { body: ['p1'] },
}

export default function InfoPage() {
  const { slug } = useParams()
  const key = PAGES[slug] ? slug : 'about'
  return (
    <div className="mx-auto max-w-[1000px] px-5 py-20 sm:px-10">
      <Eyebrow><span className="h-px w-8 bg-current" />{t('info.eyebrow')}</Eyebrow>
      <h1 className="display mt-6 text-7xl sm:text-9xl">{t(`info.${key}.title`)}</h1>
      <p className="mt-8 font-serif text-3xl leading-snug">{t(`info.${key}.lead`)}</p>
      <div className="mt-8 space-y-4 text-ash">
        {PAGES[key].body.map((p) => {
          const href = PAGES[key].links?.[p]
          const text = t(`info.${key}.${p}`)
          return <p key={p}>{href ? <a href={href} className="underline-offset-4 hover:text-ink hover:underline">{text}</a> : text}</p>
        })}
      </div>
      <Link to="/shop" className="btn-dark mt-12">{t('info.backToShop')} <ArrowRight className="h-4 w-4" /></Link>
    </div>
  )
}
