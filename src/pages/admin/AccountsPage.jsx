import { useCallback, useEffect, useState } from 'react'
import { Copy, KeyRound, Save } from 'lucide-react'
import { Modal, Panel, Table } from '../../components/dashboard.jsx'
import { useStore } from '../../store/StoreContext.jsx'
import * as api from '../../services/supabaseApi.js'
import { formatDate } from '../../lib/format.js'
import { t } from '../../i18n/core.js'
import { translateError } from '../../i18n/errors.js'
import { isInternalEmail, isValidUsername } from '../../lib/username.js'

/**
 * Admins: give existing accounts a username (so they can sign in without an email) and
 * issue one-time reset codes for username-only accounts. Passwords are never shown here;
 * a code is shown once, to the admin who issued it, and every reset is logged.
 */
export default function AccountsPage() {
  const { mode, notify } = useStore()
  const live = mode === 'supabase'
  const [accounts, setAccounts] = useState(null)
  const [names, setNames] = useState({})
  const [log, setLog] = useState([])
  const [issued, setIssued] = useState(null) // { code, expiresAt, label }
  const [busy, setBusy] = useState('')

  const load = useCallback(async () => {
    try {
      const [rows, entries] = await Promise.all([api.fetchAccounts(), api.fetchAuditEntries(30)])
      setAccounts(rows)
      setNames(Object.fromEntries(rows.map((r) => [r.id, r.username ?? ''])))
      setLog(entries)
    } catch (e) {
      notify(translateError(e.message), 'error')
      setAccounts([])
    }
  }, [notify])
  useEffect(() => { if (live) load() }, [live, load])

  if (!live) return <Panel title={t('accounts.title')}><p className="p-5 text-sm text-ash">{t('accounts.needsSupabase')}</p></Panel>

  const saveName = async (a) => {
    const value = (names[a.id] ?? '').trim()
    if (value && !isValidUsername(value)) return notify(t('validation.username'), 'error')
    if (!value && isInternalEmail(a.email)) return notify(t('account.usernameRequired'), 'error')
    setBusy(`name-${a.id}`)
    try {
      await api.setAccountUsername(a.id, value)
      notify(t('accounts.usernameSaved'))
      await load()
    } catch (e) {
      notify(translateError(e.message), 'error')
    } finally {
      setBusy('')
    }
  }

  const issue = async (a) => {
    setBusy(`reset-${a.id}`)
    try {
      const r = await api.issueResetCode(a.id)
      setIssued({ code: r.code, expiresAt: r.expiresAt, label: r.username || a.full_name || '' })
      await load()
    } catch (e) {
      notify(translateError(e.message), 'error')
    } finally {
      setBusy('')
    }
  }

  const withoutName = (accounts ?? []).filter((a) => !a.username).length

  return (
    <div className="space-y-6">
      <Panel title={t('accounts.title')}>
        <p className="border-b border-ink/10 px-5 py-3 text-xs text-stone">
          {t('accounts.intro')} {withoutName > 0 && <span className="text-clay">{t('accounts.withoutUsername', { n: withoutName })}</span>}
        </p>
        <Table head={[t('accounts.name'), t('fields.username'), t('accounts.role'), t('accounts.joined'), '']} empty={accounts && !accounts.length ? <p className="p-5 text-sm text-stone">{t('accounts.none')}</p> : null}>
          {(accounts ?? []).map((a) => (
            <tr key={a.id} className="align-middle">
              <td className="px-5 py-3">
                <p className="text-sm font-medium">{a.full_name || '—'}</p>
                {a.email && !isInternalEmail(a.email) && <p className="text-xs text-stone" dir="ltr">{a.email}</p>}
              </td>
              <td className="px-5 py-3">
                <div className="flex items-center gap-2">
                  <input
                    value={names[a.id] ?? ''}
                    onChange={(e) => setNames({ ...names, [a.id]: e.target.value })}
                    placeholder={t('accounts.setUsername')}
                    aria-label={t('accounts.usernameFor', { name: a.full_name || a.username || '' })}
                    dir="ltr"
                    maxLength={30}
                    autoCapitalize="none"
                    spellCheck={false}
                    className="field w-40 py-1.5 text-sm"
                  />
                  {(names[a.id] ?? '') !== (a.username ?? '') && (
                    <button onClick={() => saveName(a)} disabled={busy === `name-${a.id}`} className="btn-outline px-2.5 py-1.5 text-[0.6rem]"><Save className="h-3.5 w-3.5" /> {t('common.save')}</button>
                  )}
                </div>
              </td>
              <td className="px-5 py-3 text-xs uppercase tracking-[0.12em] text-ash">{a.role === 'admin' ? t('account.roleAdmin') : t('account.roleCustomer')}</td>
              <td className="px-5 py-3 text-xs text-ash">{a.created_at ? formatDate(a.created_at.slice(0, 10)) : ''}</td>
              <td className="px-5 py-3 text-end">
                {a.role !== 'admin' && a.username ? (
                  <button onClick={() => issue(a)} disabled={busy === `reset-${a.id}`} className="btn-outline px-2.5 py-1.5 text-[0.6rem]"><KeyRound className="h-3.5 w-3.5" /> {t('accounts.resetCode')}</button>
                ) : (
                  <span className="text-[0.65rem] text-stone">{a.role === 'admin' ? t('accounts.adminNoReset') : t('accounts.needsUsername')}</span>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Panel>

      <Panel title={t('accounts.logTitle')}>
        {log.length ? (
          <ul className="divide-y divide-ink/10 text-sm">
            {log.map((e, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                <span>{e.action === 'reset_code_issued' ? t('accounts.logIssued', { actor: e.actor || '—', target: e.target || '—' }) : t('accounts.logRedeemed', { target: e.target || '—' })}</span>
                <span className="text-xs text-stone">{new Date(e.created_at).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-5 text-sm text-stone">{t('accounts.logEmpty')}</p>
        )}
      </Panel>

      {issued && (
        <Modal title={t('accounts.codeTitle', { name: issued.label })} onClose={() => setIssued(null)}>
          <div className="space-y-4 text-sm">
            <p className="text-ash">{t('accounts.codeIntro')}</p>
            <div className="flex items-center justify-between gap-3 border border-ink bg-white px-4 py-3">
              <span className="font-mono text-2xl tracking-[0.2em]" dir="ltr">{issued.code}</span>
              <button
                onClick={async () => { try { await navigator.clipboard.writeText(issued.code); notify(t('accounts.copied')) } catch { /* select it by hand */ } }}
                className="btn-outline px-2.5 py-1.5 text-[0.6rem]"
              >
                <Copy className="h-3.5 w-3.5" /> {t('accounts.copy')}
              </button>
            </div>
            <p className="text-xs text-stone">{t('accounts.codeExpires', { time: new Date(issued.expiresAt).toLocaleTimeString() })}</p>
            <p className="text-xs text-clay">{t('accounts.codeWarning')}</p>
            <button onClick={() => setIssued(null)} className="btn-dark w-full">{t('accounts.done')}</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
