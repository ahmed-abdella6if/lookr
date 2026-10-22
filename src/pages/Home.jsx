import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Plus } from 'lucide-react'
import Img from '../components/Img.jsx'
import ProductCard from '../components/ProductCard.jsx'
import BrandWordmark from '../components/BrandWordmark.jsx'
import { SectionTitle, Eyebrow } from '../components/ui.jsx'
import { useStore } from '../store/StoreContext.jsx'
import { formatEGP } from '../lib/format.js'
import { t } from '../i18n/core.js'

function Hero() {
  const { productById } = useStore()
  const tee = productById['nl-oversized-black-tee']
  return (
    <section className="relative overflow-hidden">
      <div className="mx-auto grid max-w-[1400px] grid-cols-12 gap-x-4 px-5 pb-24 pt-8 sm:px-10 lg:pb-28 lg:pt-10">
        {/* Left column — type */}
        <div className="relative z-20 col-span-12 flex flex-col lg:col-span-7">
          <div className="flex items-center justify-between">
            <Eyebrow className="animate-fade-up"><span className="h-px w-10 bg-ink" />{t('home.heroEyebrow')}</Eyebrow>
            <span className="eyebrow hidden text-stone sm:block">{t('home.season')}</span>
          </div>

          <h1 className="display mt-8 animate-fade-up text-[23vw] [animation-delay:80ms] sm:text-[19vw] lg:mt-14 lg:text-[10.6rem] xl:text-[12rem]">
            <span className="block">{t('home.heroL1')}</span>
            <span className="block ps-[8%]">{t('home.heroL2')} <span className="serif-accent text-[0.5em] text-clay">{t('home.heroAccent')}</span></span>
            <span className="relative block lg:-me-[46%]">
              {t('home.heroL3')}<span className="text-teal">.</span>
            </span>
          </h1>

          <div className="mt-10 grid animate-fade-up gap-8 [animation-delay:200ms] sm:grid-cols-[1fr_auto] sm:items-end lg:mt-14">
            <p className="max-w-sm text-base leading-relaxed text-ash sm:text-lg">
              {t('home.heroLead')} <span className="text-ink">{t('home.heroLeadStrong')}</span>
            </p>
          </div>
          <div className="mt-8 flex animate-fade-up flex-wrap gap-3 [animation-delay:260ms]">
            <Link to="/shop" className="btn-dark">{t('home.exploreCollections')} <ArrowRight className="h-4 w-4" /></Link>
            <Link to="/brands" className="btn-outline">{t('home.discoverBrands')}</Link>
          </div>
        </div>

        {/* Right column — layered photography */}
        <div className="relative col-span-12 mt-16 self-start lg:col-span-5 lg:mt-6">
          <div className="relative ms-auto w-[82%] lg:w-full">
            <div className="absolute -end-3 -top-3 h-full w-full border border-ink/30 sm:-end-5 sm:-top-5" aria-hidden="true" />
            <div className="absolute -start-[22%] top-[14%] -z-0 h-[64%] w-[70%] bg-paper" aria-hidden="true" />
            <Img
              src="heroStreet"
              alt={t('home.heroAlt')}
              w={1100}
              eager
              className="relative aspect-[3/4] animate-fade-in bg-sand"
              imgClassName="grayscale-[15%]"
            />
            <span className="eyebrow absolute -bottom-9 end-0 hidden text-stone sm:block">{t('home.campaign')}</span>
          </div>

          {/* Overlapping secondary image */}
          <Img
            src="heroBack"
            alt={t('home.heroBackAlt')}
            w={600}
            className="absolute -bottom-10 start-0 z-10 aspect-[4/5] w-[42%] border-[6px] border-bone shadow-xl sm:w-[38%] lg:-start-[18%] lg:bottom-[-2rem]"
          />

          {/* Floating product tag */}
          {tee && (
            <Link
              to={`/product/${tee.id}`}
              className="group absolute bottom-[18%] end-0 z-20 flex w-56 items-center gap-3 bg-bone/95 p-2.5 pe-4 shadow-lg backdrop-blur transition-transform hover:-translate-y-1 sm:-end-4"
            >
              <div className="h-14 w-12 shrink-0" style={{ background: tee.stage }}>
                <Img src="blackTeeHanging" alt="" w={160} blend className="h-full w-full" imgClassName="object-contain" />
              </div>
              <div className="min-w-0">
                <p className="eyebrow text-[0.55rem] text-stone">NORTHLINE</p>
                <p className="truncate text-xs font-medium">{tee.name}</p>
                <p className="text-xs text-ash">{formatEGP(tee.price)}</p>
              </div>
              <ArrowUpRight className="ms-auto h-4 w-4 shrink-0 text-ink/50 group-hover:text-ink" />
            </Link>
          )}
        </div>
      </div>
    </section>
  )
}

function BrandMarquee() {
  const { publicBrands } = useStore()
  const row = [...publicBrands, ...publicBrands]
  return (
    <div className="overflow-hidden border-y border-ink/10 bg-bone py-6" aria-label={t('home.brandsOnLookr')} dir="ltr">
      <div className="flex w-max animate-marquee items-center gap-16">
        {[...row, ...row].map((b, i) => (
          <Link key={i} to={`/brands/${b.id}`} className="flex items-center gap-16 text-ink/70 hover:text-ink" tabIndex={i < publicBrands.length ? 0 : -1}>
            <BrandWordmark brand={b} size="text-2xl sm:text-3xl" />
            <span className="h-1.5 w-1.5 rotate-45 bg-clay" aria-hidden="true" />
          </Link>
        ))}
      </div>
    </div>
  )
}

function BrandTile({ brand, className = '', aspect = 'aspect-[4/5]', index }) {
  const { publicProducts } = useStore()
  const count = publicProducts.filter((p) => p.brandId === brand.id).length
  return (
    <Link to={`/brands/${brand.id}`} className={`group relative block ${className}`}>
      <div className={`relative overflow-hidden ${aspect}`} style={{ background: brand.accent }}>
        <Img src={brand.campaign} alt={brand.campaignAlt} w={1000} className="absolute inset-0 transition-transform duration-[1.2s] group-hover:scale-[1.05]" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/55 via-transparent to-transparent" aria-hidden="true" />
        <span className="eyebrow absolute start-4 top-4 bg-bone px-2 py-1 text-[0.58rem]">{String(index + 1).padStart(2, '0')} — {brand.tagline}</span>
        <BrandWordmark brand={brand} size="text-3xl sm:text-5xl" className="absolute bottom-5 start-5 text-bone" />
      </div>
      <div className="mt-4 flex items-start justify-between gap-6">
        <p className="max-w-md text-sm leading-relaxed text-ash">{brand.description.split('.')[0]}.</p>
        <span className="eyebrow flex shrink-0 items-center gap-1.5 whitespace-nowrap pt-0.5 text-ink">
          {t('common.pieces', { n: count })} <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  )
}

function FeaturedBrands() {
  const { publicBrands } = useStore()
  const [a, b, c, d, e] = publicBrands
  return (
    <section className="mx-auto max-w-[1400px] px-5 py-28 sm:px-10">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <SectionTitle eyebrow={t('home.featuredBrands')} title={t('home.labelsTitle')} accent={t('home.labelsAccent')} />
        <Link to="/brands" className="btn-ghost">{t('home.allBrands')} <ArrowRight className="h-4 w-4" /></Link>
      </div>
      <div className="mt-14 grid grid-cols-12 gap-x-5 gap-y-14 sm:gap-x-8">
        {a && <BrandTile brand={a} index={0} className="col-span-12 md:col-span-7" aspect="aspect-[4/3] md:aspect-[6/5]" />}
        {b && <BrandTile brand={b} index={1} className="col-span-12 md:col-span-5 md:mt-28" aspect="aspect-[4/5]" />}
        {c && <BrandTile brand={c} index={2} className="col-span-12 sm:col-span-6 md:col-span-4 md:-mt-20" aspect="aspect-[3/4]" />}
        {d && <BrandTile brand={d} index={3} className="col-span-12 sm:col-span-6 md:col-span-4" aspect="aspect-square" />}
        {e && <BrandTile brand={e} index={4} className="col-span-12 md:col-span-4 md:mt-16" aspect="aspect-[4/5]" />}
      </div>
    </section>
  )
}

function FeaturedProducts() {
  const { publicProducts } = useStore()
  const pick = (id) => publicProducts.find((p) => p.id === id)
  const hero = pick('sf-beige-relaxed-cargo')
  const list = ['nl-oversized-black-tee', 'og-charcoal-wide-jeans', 'o9-rust-chunky-knit', 'og-navy-zip-jacket', 'st-light-blue-relaxed-denim', 'o9-black-zip-boot']
    .map(pick)
    .filter(Boolean)
  return (
    <section className="relative bg-paper py-28">
      <div className="grain absolute inset-0" aria-hidden="true" />
      <div className="relative mx-auto max-w-[1400px] px-5 sm:px-10">
        <div className="grid grid-cols-12 gap-x-5 gap-y-14 sm:gap-x-8">
          <div className="col-span-12 lg:col-span-4">
            <SectionTitle eyebrow={t('home.curatedEdit')} title={t('home.nowTitle')} accent={t('home.nowAccent')} />
            <p className="mt-6 max-w-xs text-sm leading-relaxed text-ash">
              {t('home.curatedBody')}
            </p>
            <Link to="/shop" className="btn-outline mt-8">{t('home.shopAll')} <ArrowRight className="h-4 w-4" /></Link>
            {hero && (
              <ProductCard product={hero} variant="float" index={1} aspect="aspect-[3/4]" className="mt-14 hidden lg:block" />
            )}
          </div>
          <div className="col-span-12 grid grid-cols-2 gap-x-4 gap-y-12 sm:gap-x-8 lg:col-span-8 lg:grid-cols-3">
            {hero && <ProductCard product={hero} variant="float" index={1} className="lg:hidden" />}
            {list.map((p, i) => (
              <ProductCard
                key={p.id}
                product={p}
                index={i}
                className={i % 3 === 1 ? 'lg:mt-20' : i % 3 === 2 ? 'lg:mt-8' : ''}
                aspect={i === 0 ? 'aspect-[3/4]' : 'aspect-[4/5]'}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

function StylingBanner() {
  const { productById } = useStore()
  const tee = productById['nl-oversized-black-tee']
  const cargo = productById['sf-beige-relaxed-cargo']
  return (
    <section className="relative overflow-hidden bg-ink text-bone">
      <div className="mx-auto grid max-w-[1400px] grid-cols-12 gap-x-6 gap-y-16 px-5 py-28 sm:px-10">
        <div className="relative z-10 col-span-12 flex flex-col justify-center lg:col-span-6">
          <Eyebrow className="text-bone/50"><span className="h-px w-8 bg-current" />{t('home.stylingEyebrow')}</Eyebrow>
          <h2 className="display mt-6 text-[15vw] sm:text-8xl lg:text-[7.6rem]">
            {t('home.stylingL1')}<br />
            <span className="outline-text text-bone">{t('home.stylingL2')}</span><br />
            {t('home.stylingL3')}
          </h2>
          <p className="mt-8 max-w-md text-lg leading-relaxed text-bone/70">
            {t('home.stylingBody')}
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link to="/shop" className="btn-light">{t('home.exploreCollection')} <ArrowRight className="h-4 w-4" /></Link>
            {tee && <Link to={`/product/${tee.id}#complete-your-fit`} className="btn border border-bone/30 text-bone hover:bg-bone hover:text-ink">{t('home.seeInAction')}</Link>}
          </div>
        </div>

        {/* Layered outfit visual */}
        {tee && cargo && (
          <div className="relative col-span-12 h-[560px] sm:h-[640px] lg:col-span-6">
            <div className="absolute end-[6%] top-0 aspect-square w-[68%] rounded-full bg-teal/25" aria-hidden="true" />
            <div className="absolute start-0 top-[6%] w-[52%]" style={{ background: tee.stage }}>
              <div className="grain absolute inset-0" aria-hidden="true" />
              <Img src="blackTeeHanging" alt={tee.name} w={700} blend className="relative aspect-[4/5]" imgClassName="object-contain p-4" />
              <div className="absolute -bottom-12 start-3 text-bone">
                <p className="eyebrow text-[0.58rem] text-bone/50">01 · NORTHLINE</p>
                <p className="text-sm">{tee.name} — {formatEGP(tee.price)}</p>
              </div>
            </div>
            <div className="absolute bottom-0 end-0 w-[56%]">
              <div className="absolute -start-4 -top-4 h-full w-full border border-bone/30" aria-hidden="true" />
              <Img src="beigeCargoTeal" alt={cargo.name} w={800} className="relative aspect-[3/4]" />
              <div className="absolute -bottom-3 -start-6 bg-bone px-3 py-2 text-ink sm:-start-10">
                <p className="eyebrow text-[0.55rem] text-stone">02 · STUDIO FORM · {t('recs.yourMatch')}</p>
                <p className="text-sm font-medium">{cargo.name}</p>
              </div>
            </div>
            <div className="absolute start-[44%] top-[44%] z-10 flex h-14 w-14 items-center justify-center bg-teal text-bone shadow-xl" aria-hidden="true">
              <Plus className="h-6 w-6" />
            </div>
            <div className="absolute bottom-[2%] start-0 z-10 hidden bg-bone/10 px-4 py-3 backdrop-blur sm:block">
              <p className="eyebrow text-[0.58rem] text-bone/60">{t('recs.completeOutfit')}</p>
              <p className="display text-4xl">{formatEGP(tee.price + cargo.price)}</p>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

function HowItWorks() {
  const steps = [
    ['01', t('home.step1Title'), t('home.step1Body')],
    ['02', t('home.step2Title'), t('home.step2Body')],
    ['03', t('home.step3Title'), t('home.step3Body')],
  ]
  return (
    <section className="mx-auto max-w-[1400px] px-5 py-28 sm:px-10">
      <div className="grid gap-px border border-ink/10 bg-ink/10 md:grid-cols-3">
        {steps.map(([n, title, d]) => (
          <div key={n} className="group bg-bone p-8 transition-colors hover:bg-white sm:p-10">
            <span className="display text-7xl text-ink/10 transition-colors group-hover:text-teal">{n}</span>
            <h3 className="mt-6 text-lg font-semibold uppercase tracking-[0.08em]">{title}</h3>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-ash">{d}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

function PartnerBand() {
  return (
    <section className="mx-auto max-w-[1400px] px-5 sm:px-10">
      <div className="relative grid overflow-hidden bg-paper md:grid-cols-[1.2fr_1fr]">
        <div className="relative z-10 p-8 sm:p-14">
          <Eyebrow><span className="h-px w-8 bg-current" />{t('home.partnerEyebrow')}</Eyebrow>
          <h2 className="display mt-5 text-5xl sm:text-7xl">{t('home.partnerL1')}<br />{t('home.partnerL2')}</h2>
          <p className="mt-6 max-w-md text-sm leading-relaxed text-ash">
            {t('home.partnerBody')}
          </p>
          <Link to="/become-a-partner" className="btn-dark mt-8">{t('home.becomePartner')} <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <div className="relative min-h-[320px]">
          <Img src="duoEditorial" alt={t('home.partnerAlt')} w={900} className="absolute inset-0" />
        </div>
      </div>
    </section>
  )
}

export default function Home() {
  return (
    <>
      <Hero />
      <BrandMarquee />
      <FeaturedBrands />
      <FeaturedProducts />
      <StylingBanner />
      <HowItWorks />
      <PartnerBand />
    </>
  )
}
