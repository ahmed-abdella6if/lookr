import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Panel, Table } from '../../components/dashboard.jsx'
import { ColorChip } from '../../components/ui.jsx'
import { useStore } from '../../store/StoreContext.jsx'
import * as api from '../../services/supabaseApi.js'
import { COLOR_PAIR_MAX, STYLE_MAX } from '../../lib/matching/defaults.js'
import { colorLabel, styleLabel } from '../../data/taxonomy.js'
import { t } from '../../i18n/core.js'
import { translateError } from '../../i18n/errors.js'

const validScore = (v, max) => Number.isInteger(v) && v >= 0 && v <= max

/**
 * Curated colour pairs and style affinity, edited in place. The database is the authority:
 * row-level security only lets admins write these tables and check constraints bound the
 * scores, so this form is a convenience, not the protection.
 */
export default function MatchingRules() {
  const { mode, recommendationConfigRow: row, reloadRecommendationConfig, notify } = useStore()
  const live = mode === 'supabase' && !!row
  const [busy, setBusy] = useState(false)

  const colorKeys = useMemo(() => (row?.colors ?? []).map((c) => c.key).sort(), [row])
  const hexOf = useMemo(() => Object.fromEntries((row?.colors ?? []).map((c) => [c.key, c.hex])), [row])
  const pairs = useMemo(() => [...(row?.color_pairs ?? [])].sort((a, b) => b.score - a.score || a.color_a.localeCompare(b.color_a) || a.color_b.localeCompare(b.color_b)), [row])
  const styles = useMemo(() => [...new Set((row?.style_affinity ?? []).flatMap((r) => [r.style_a, r.style_b]))].sort(), [row])
  const affinity = useMemo(() => Object.fromEntries((row?.style_affinity ?? []).map((r) => [`${r.style_a}|${r.style_b}`, r.score])), [row])

  const [draft, setDraft] = useState({ a: '', b: '', score: 20 })

  const run = async (fn, okMessage) => {
    setBusy(true)
    try {
      await fn()
      await reloadRecommendationConfig()
      notify(okMessage)
    } catch (e) {
      notify(translateError(e.message), 'error')
    } finally {
      setBusy(false)
    }
  }

  const savePair = (a, b, score) => {
    if (!validScore(score, COLOR_PAIR_MAX)) return notify(t('admin.rules.scoreRange', { max: COLOR_PAIR_MAX }), 'error')
    if (!a || !b || !colorKeys.includes(a) || !colorKeys.includes(b)) return notify(t('admin.rules.pickColours'), 'error')
    return run(() => api.upsertColorPair(a, b, score), t('admin.rules.saved'))
  }
  const saveStyle = (a, b, score) => {
    if (!validScore(score, STYLE_MAX)) return notify(t('admin.rules.scoreRange', { max: STYLE_MAX }), 'error')
    return run(() => api.upsertStyleAffinity(a, b, score), t('admin.rules.saved'))
  }

  if (!live) {
    return (
      <Panel title={t('admin.rules.title')}>
        <p className="p-5 text-sm text-ash">{t('admin.rules.demo')}</p>
      </Panel>
    )
  }

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Panel title={t('admin.rules.colorPairs', { n: pairs.length })}>
        <p className="px-5 pt-4 text-xs text-stone">{t('admin.rules.colorNote', { max: COLOR_PAIR_MAX })}</p>
        <form
          className="flex flex-wrap items-end gap-2 p-5"
          onSubmit={(e) => { e.preventDefault(); savePair(draft.a, draft.b, Number(draft.score)) }}
        >
          {['a', 'b'].map((k) => (
            <div key={k}>
              <label htmlFor={`pair-${k}`} className="label">{t(`admin.rules.colour${k.toUpperCase()}`)}</label>
              <select id={`pair-${k}`} className="field py-1.5 text-xs" value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}>
                <option value="">—</option>
                {colorKeys.map((c) => <option key={c} value={c}>{colorLabel(c)}</option>)}
              </select>
            </div>
          ))}
          <div>
            <label htmlFor="pair-score" className="label">{t('admin.rules.score')}</label>
            <input id="pair-score" type="number" min="0" max={COLOR_PAIR_MAX} value={draft.score} onChange={(e) => setDraft({ ...draft, score: e.target.value })} className="field w-20 py-1.5 text-xs" />
          </div>
          <button disabled={busy} className="btn-dark py-2"><Plus className="h-4 w-4" /> {t('admin.rules.addPair')}</button>
        </form>
        <div className="max-h-[420px] overflow-y-auto">
          <Table head={[t('admin.rules.pair'), t('admin.rules.score'), '']}>
            {pairs.map((p) => (
              <tr key={`${p.color_a}|${p.color_b}`}>
                <td className="px-5 py-2 text-xs"><ColorChip name={colorLabel(p.color_a)} hex={hexOf[p.color_a]} /> + <ColorChip name={colorLabel(p.color_b)} hex={hexOf[p.color_b]} /></td>
                <td className="px-5 py-2">
                  <input
                    aria-label={t('admin.rules.scoreFor', { a: colorLabel(p.color_a), b: colorLabel(p.color_b) })}
                    type="number" min="0" max={COLOR_PAIR_MAX} defaultValue={p.score} disabled={busy}
                    onBlur={(e) => { const v = Number(e.target.value); if (v !== p.score) savePair(p.color_a, p.color_b, v) }}
                    className="field w-20 py-1 text-xs tabular-nums"
                  />
                </td>
                <td className="px-5 py-2 text-end">
                  <button type="button" disabled={busy} onClick={() => { if (confirm(t('admin.rules.deleteConfirm'))) run(() => api.deleteColorPair(p.color_a, p.color_b), t('admin.rules.deleted')) }} className="text-ash hover:text-clay" aria-label={t('common.remove')}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </Table>
        </div>
      </Panel>

      <Panel title={t('admin.rules.styleTitle')}>
        <p className="px-5 pt-4 text-xs text-stone">{t('admin.rules.styleNote', { max: STYLE_MAX })}</p>
        <div className="overflow-x-auto p-5">
          <table className="text-xs">
            <thead>
              <tr><th />{styles.map((s) => <th key={s} scope="col" className="px-1 pb-2 text-start font-medium text-stone">{styleLabel(s)}</th>)}</tr>
            </thead>
            <tbody>
              {styles.map((a, i) => (
                <tr key={a}>
                  <th scope="row" className="pe-2 text-start font-medium text-stone">{styleLabel(a)}</th>
                  {styles.map((b, j) => (
                    <td key={b} className="p-1">
                      {j < i ? <span className="block w-14 text-center text-stone tabular-nums">{affinity[`${a}|${b}`] ?? '—'}</span> : (
                        <input
                          aria-label={t('admin.rules.scoreFor', { a: styleLabel(a), b: styleLabel(b) })}
                          type="number" min="0" max={STYLE_MAX} defaultValue={affinity[`${a}|${b}`] ?? ''} disabled={busy}
                          onBlur={(e) => { const v = Number(e.target.value); if (e.target.value !== '' && v !== affinity[`${a}|${b}`]) saveStyle(a, b, v) }}
                          className="field w-14 px-1.5 py-1 text-center tabular-nums"
                        />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  )
}
