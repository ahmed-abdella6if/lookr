import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { Panel, Table } from '../../components/dashboard.jsx'
import { ColorChip } from '../../components/ui.jsx'
import { useStore } from '../../store/StoreContext.jsx'
import { candidateCategories, categoryAffinity, productRole, rankRecommendations, sourceColour } from '../../lib/matching/engine.js'
import { explainRecommendation } from '../../lib/matching/explain.js'
import { resolveColor } from '../../lib/matching/color.js'
import { candidatePriorities, latestOnly, loadCandidatePool, withFreshStock } from '../../lib/matching/candidates.js'
import * as api from '../../services/supabaseApi.js'
import MatchingRules from './MatchingRules.jsx'
import { categoryLabel, colorLabel } from '../../data/taxonomy.js'
import { cx } from '../../lib/format.js'
import { t } from '../../i18n/core.js'

const pct = (v) => (v == null ? t('admin.matching.na') : `${Math.round(v * 100)}`)

/** Value + relation for one factor, or n/a when the engine left it out. */
function FactorCell({ f }) {
  if (!f.applicable) return <span className="text-stone">{t('admin.matching.na')}</span>
  return (
    <span className="whitespace-nowrap tabular-nums">
      {pct(f.value)}
      {(f.relation || f.tier) && <span className="ms-1 text-[0.65rem] text-stone">{f.relation ?? f.tier}</span>}
    </span>
  )
}

const colourCell = (c, variant) => {
  if (variant) return <ColorChip name={variant.name} hex={variant.hex} />
  if (c?.key) return <ColorChip name={colorLabel(c.key)} hex={c.hex} />
  return <span className="text-stone">{c?.name ?? t('admin.matching.na')}</span>
}

/**
 * Admin-only view of the live engine: runs exactly what the product page runs, with
 * diagnostics on. Shows product data only (no customer information).
 */
export default function MatchingDiagnostics() {
  const { mode, products, productById, brands, brandById, recommendationConfig: config } = useStore()
  const live = mode === 'supabase'
  const sorted = useMemo(() => [...products].sort((a, b) => a.name.localeCompare(b.name)), [products])
  const [productId, setProductId] = useState(() => sorted[0]?.id ?? '')
  const [variantId, setVariantId] = useState('')
  // live: the same database candidate query the product page uses; or the whole loaded catalogue
  const [poolMode, setPoolMode] = useState(live ? 'database' : 'catalogue')
  const source = products.find((p) => p.id === productId) ?? sorted[0]

  const categoryIds = useMemo(() => [...new Set([...Object.keys(config.categoryRoles), ...products.map((p) => p.category)])], [config, products])
  const wanted = useMemo(() => (source ? candidateCategories(source.category, categoryIds, config) : []), [source, categoryIds, config])
  // identical inputs to the product page's candidate query (see useRecommendations)
  const priorities = useMemo(() => {
    if (!source) return { colors: {}, styles: {} }
    return candidatePriorities(source, resolveColor(sourceColour(source, { variantId: variantId || null }).color, config), config)
  }, [source, variantId, config])

  const [remote, setRemote] = useState(null) // { key, products, source, error }
  const gate = useRef(latestOnly())
  const requestKey = `${source?.id}|${wanted.join(',')}|${JSON.stringify(priorities)}`
  useEffect(() => {
    if (poolMode !== 'database' || !source) return
    gate.current(loadCandidatePool({ fetchCandidates: (cats, prio) => api.fetchRecommendationCandidates(source.brandUuid, cats, prio), categories: wanted, priorities, fallback: null }))
      .then((r) => { if (!r.stale) setRemote({ key: requestKey, ...r.value }) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poolMode, requestKey])

  const usingRemote = poolMode === 'database' && remote?.key === requestKey && remote.products
  const pool = usingRemote ? withFreshStock(remote.products, productById) : products
  const loadingPool = poolMode === 'database' && remote?.key !== requestKey

  const run = useMemo(
    // exactly what the product page runs: same brand only (other brands appear as "other brand" exclusions)
    () => (source ? rankRecommendations({ source, variantId: variantId || null, products: pool, brands, config, diagnostics: true, sameBrandOnly: true }) : null),
    [source, variantId, pool, brands, config],
  )

  const w = config.weights
  const s = config.settings

  return (
    <div className="space-y-6">
      <Panel title={t('admin.matching.title')}>
        <div className="space-y-5 p-5">
          <p className="max-w-3xl text-sm text-ash">{t('admin.matching.intro')}</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="diag-product" className="label">{t('admin.matching.product')}</label>
              <select id="diag-product" className="field" value={source?.id ?? ''} onChange={(e) => { setProductId(e.target.value); setVariantId('') }}>
                {sorted.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} · {brandById[p.brandId]?.name ?? p.brandId} · {categoryLabel(p.category)}</option>
                ))}
              </select>
            </div>
            {source?.variants?.length > 0 && (
              <div>
                <label htmlFor="diag-variant" className="label">{t('admin.matching.variant')}</label>
                <select id="diag-variant" className="field" value={variantId} onChange={(e) => setVariantId(e.target.value)}>
                  <option value="">{t('admin.matching.defaultVariant')}</option>
                  {source.variants.map((v) => (
                    <option key={v.id} value={v.id}>{v.name} ({t('admin.matching.inStock', { n: v.stock })})</option>
                  ))}
                </select>
              </div>
            )}
            {run?.source && (
              <div>
                <p className="label">{t('admin.matching.resolvedColour')}</p>
                <p className="flex items-center gap-2 py-2 text-sm">
                  {colourCell(run.source.colour, run.source.variant)}
                  <span className="text-xs text-stone">{t('admin.matching.via', { source: run.source.colour.source })}</span>
                </p>
              </div>
            )}
          </div>

          <dl className="grid gap-px border border-ink/10 bg-ink/10 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div className="bg-bone p-3"><dt className="eyebrow text-[0.55rem] text-stone">{t('admin.matching.configSource')}</dt><dd className="mt-1">{t(`admin.matching.source.${config.source}`)}</dd></div>
            <div className="bg-bone p-3"><dt className="eyebrow text-[0.55rem] text-stone">{t('admin.matching.weights')}</dt><dd className="mt-1 tabular-nums">{t('admin.matching.weightsValue', { c: pct(w.category), col: pct(w.color), s: pct(w.style), f: pct(w.silhouette) })}</dd></div>
            <div className="bg-bone p-3"><dt className="eyebrow text-[0.55rem] text-stone">{t('admin.matching.thresholds')}</dt><dd className="mt-1 tabular-nums">{s.minStrongScore} / {s.minAcceptableScore} / {s.minFallbackScore}</dd></div>
            <div className="bg-bone p-3"><dt className="eyebrow text-[0.55rem] text-stone">{t('admin.matching.bonusPenalty')}</dt><dd className="mt-1 tabular-nums">+{s.crossBrandBonus} / −{s.diversityPenalty}</dd></div>
          </dl>
          <p className="text-xs text-stone">{t('admin.matching.formula')}</p>
          {live && (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <label htmlFor="diag-pool" className="label mb-0">{t('admin.matching.pool')}</label>
              <select id="diag-pool" className="field w-auto py-1.5 text-xs" value={poolMode} onChange={(e) => setPoolMode(e.target.value)}>
                <option value="database">{t('admin.matching.poolDatabase')}</option>
                <option value="catalogue">{t('admin.matching.poolCatalogue')}</option>
              </select>
              <span className="text-xs text-stone">
                {loadingPool ? t('common.loading') : t('admin.matching.poolSize', { n: pool.length })}
                {usingRemote && remote.source === 'fallback' && <span className="ms-2 text-clay">{t('admin.matching.poolFallback', { msg: remote.error })}</span>}
              </span>
            </div>
          )}
          {!s.enabled && <p className="text-sm text-clay">{t('admin.matching.disabled')}</p>}

          <div className={cx('flex gap-3 border p-4 text-sm', config.warnings.length ? 'border-clay/40 bg-clay/5' : 'border-ink/10')}>
            {config.warnings.length ? <AlertTriangle className="h-4 w-4 shrink-0 text-clay" /> : <CheckCircle2 className="h-4 w-4 shrink-0 text-teal" />}
            {config.warnings.length ? (
              <ul className="space-y-1">
                {config.warnings.map((wn, i) => (
                  <li key={i}><span className="font-medium">{t(`admin.matching.warning.${wn.code}`)}</span> <code className="text-xs text-stone">{JSON.stringify(wn.params)}</code></li>
                ))}
              </ul>
            ) : <span>{t('admin.matching.noWarnings')}</span>}
          </div>
        </div>
      </Panel>

      {run?.summary && <WhyFew run={run} source={source} config={config} wanted={wanted} pool={pool} />}

      {run && (
        <Panel title={t('admin.matching.results', { n: run.results.length, considered: run.considered, stage: run.stageUsed })}>
          <Table head={['#', t('admin.matching.cols.product'), t('admin.matching.cols.colour'), t('admin.matching.cols.stage'), t('admin.matching.cols.category'), t('admin.matching.cols.color'), t('admin.matching.cols.style'), t('admin.matching.cols.silhouette'), t('admin.matching.cols.base'), t('admin.matching.cols.bonus'), t('admin.matching.cols.score'), t('admin.matching.cols.why')]}
            empty={!run.results.length && <p className="p-5 text-sm text-ash">{t('admin.matching.noResults')}</p>}>
            {run.results.map((r, i) => (
              <tr key={r.product.id} className="align-top">
                <td className="px-5 py-3 tabular-nums">{i + 1}</td>
                <td className="px-5 py-3"><p className="font-medium">{r.product.name}</p><p className="text-xs text-stone">{brandById[r.product.brandId]?.name} · {categoryLabel(r.product.category)}</p></td>
                <td className="px-5 py-3">{colourCell(r.colour, r.variant)}</td>
                <td className="px-5 py-3 whitespace-nowrap">{t(`admin.matching.stage.${r.stage}`)}</td>
                <td className="px-5 py-3"><FactorCell f={r.factors.category} /></td>
                <td className="px-5 py-3"><FactorCell f={r.factors.color} /></td>
                <td className="px-5 py-3"><FactorCell f={r.factors.style} /></td>
                <td className="px-5 py-3"><FactorCell f={r.factors.silhouette} /></td>
                <td className="px-5 py-3 tabular-nums">{r.base}</td>
                <td className="px-5 py-3 tabular-nums">{r.bonus ? `+${r.bonus}` : '0'}{r.penalty ? <span className="block text-[0.65rem] text-stone">−{r.penalty} {t('admin.matching.diversity')}</span> : null}{r.clash && <span className="block text-[0.65rem] text-clay">{t(r.clashReason === 'dress-code' ? 'admin.matching.clashDressCode' : 'admin.matching.clash')}</span>}</td>
                <td className="px-5 py-3 font-semibold tabular-nums">{r.score}</td>
                <td className="max-w-xs px-5 py-3 text-xs text-ash">{explainRecommendation(r, run.source)}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      )}

      {run && (
        <Panel title={t('admin.matching.excluded', { n: run.excluded.length })}>
          <Table head={[t('admin.matching.cols.product'), t('admin.matching.cols.category'), t('admin.matching.cols.reason'), t('admin.matching.cols.details')]}>
            {run.excluded.map((e, i) => (
              <tr key={`${e.product.id}-${i}`}>
                <td className="px-5 py-3"><p className="font-medium">{e.product.name}</p><p className="text-xs text-stone">{brandById[e.product.brandId]?.name ?? e.product.brandId}</p></td>
                <td className="px-5 py-3">{categoryLabel(e.product.category)}</td>
                <td className="px-5 py-3">{t(`admin.matching.reason.${e.reason}`)}</td>
                <td className="px-5 py-3 text-xs text-stone tabular-nums">
                  {e.score != null && t('admin.matching.scoreN', { n: e.score })}
                  {e.tier && ` · ${e.tier}`}
                  {e.category && ` · ${e.category.sourceRole} → ${e.category.candidateRole} (${pct(e.category.value)})`}
                  {e.keptId && ` · ${t('admin.matching.kept', { id: e.keptId })}`}
                </td>
              </tr>
            ))}
          </Table>
        </Panel>
      )}

      <MatchingRules />
    </div>
  )
}

/** "Why does this product have few matches?" — per-category counts and plain-language hints. */
function WhyFew({ run, source, config, wanted, pool }) {
  const sm = run.summary
  const s = config.settings
  const sourceRole = productRole(source, config).role
  // every category with products, and how the source's category relates to it
  const categories = [...new Set([...wanted, ...sm.byCategory.map((c) => c.category)])]
  const rows = categories.map((id) => {
    // the category's best relation (accessories differ by kind: a bag pairs with caps, not totes)
    const members = pool.filter((p) => p.category === id && p.id !== source.id)
    const aff = (members.length ? members : [{ category: id, name: '', tags: [] }])
      .map((p) => categoryAffinity(source, p, config))
      .sort((a, b) => b.value - a.value)[0]
    const stats = sm.byCategory.find((c) => c.category === id) ?? { eligible: 0, shown: 0, reasons: {} }
    return { id, aff, ...stats, total: pool.filter((p) => p.category === id && p.id !== source.id).length }
  }).sort((a, b) => b.aff.value - a.aff.value || a.id.localeCompare(b.id))

  const hints = []
  const strongCats = rows.filter((r) => r.aff.tier === 'strong')
  if (!strongCats.length) hints.push(t('admin.matching.hint.noStrongCategory', { role: t(`admin.roles.role.${sourceRole}`) }))
  for (const r of strongCats) {
    if (!r.total) hints.push(t('admin.matching.hint.emptyCategory', { category: categoryLabel(r.id) }))
    else if (!r.eligible && r.reasons['out-of-stock']) hints.push(t('admin.matching.hint.outOfStock', { category: categoryLabel(r.id), n: r.reasons['out-of-stock'] }))
    else if (!r.eligible) hints.push(t('admin.matching.hint.lowScores', { category: categoryLabel(r.id), min: s.minStrongScore }))
  }
  if (sm.clashes) hints.push(t('admin.matching.hint.clashes', { n: sm.clashes }))
  if (sm.dressCodeClashes) hints.push(t('admin.matching.hint.dressCode', { n: sm.dressCodeClashes }))
  if (run.results.length && run.results.every((r) => r.alternative)) hints.push(t('admin.matching.hint.onlyAlternatives'))
  if (!run.results.length) hints.push(t('admin.matching.hint.none'))

  return (
    <Panel title={t('admin.matching.whyTitle')}>
      <div className="space-y-4 p-5">
        <dl className="grid gap-px border border-ink/10 bg-ink/10 text-sm sm:grid-cols-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-bone p-3"><dt className="eyebrow text-[0.55rem] text-stone">{t(`admin.matching.stage.${n}`)}</dt><dd className="mt-1 tabular-nums">{t('admin.matching.eligibleN', { n: sm.stageCounts[n] })}</dd></div>
          ))}
          <div className="bg-bone p-3"><dt className="eyebrow text-[0.55rem] text-stone">{t('admin.matching.shown')}</dt><dd className="mt-1 tabular-nums">{run.results.length} / {s.limit}</dd></div>
        </dl>
        {hints.length > 0 && (
          <ul className="space-y-1.5 text-sm">
            {hints.map((h) => <li key={h} className="flex gap-2"><Info className="mt-0.5 h-4 w-4 shrink-0 text-teal" />{h}</li>)}
          </ul>
        )}
      </div>
      <Table head={[t('admin.matching.cols.category'), t('admin.matching.cols.relation'), t('admin.matching.cols.inPool'), t('admin.matching.cols.eligible'), t('admin.matching.cols.shownCol'), t('admin.matching.cols.reasons')]}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="px-5 py-3 font-medium">{categoryLabel(r.id)}</td>
            <td className="px-5 py-3 text-xs"><span className={cx(r.aff.tier === 'incompatible' && 'text-stone')}>{t(`admin.matching.tier.${r.aff.tier}`)}</span> <span className="text-stone">· {r.aff.sourceRole} → {r.aff.candidateRole} ({pct(r.aff.value)})</span></td>
            <td className="px-5 py-3 tabular-nums">{r.total}</td>
            <td className="px-5 py-3 tabular-nums">{r.eligible}</td>
            <td className="px-5 py-3 tabular-nums">{r.shown}</td>
            <td className="px-5 py-3 text-xs text-stone">{Object.entries(r.reasons).map(([k, v]) => `${t(`admin.matching.reason.${k}`)} ×${v}`).join(' · ')}</td>
          </tr>
        ))}
      </Table>
    </Panel>
  )
}
