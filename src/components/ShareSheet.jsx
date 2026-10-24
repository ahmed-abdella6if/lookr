import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Copy, Download, Share2 } from 'lucide-react'
import { Modal } from './dashboard.jsx'
import { useStore } from '../store/StoreContext.jsx'
import { t } from '../i18n/core.js'

const pageUrl = () => window.location.href.split('#')[0]

/**
 * Share panel for the current page: a QR code (made in the browser, nothing is sent anywhere),
 * the link with a copy button, the device share sheet where there is one, and a QR download.
 */
export default function ShareSheet({ name, title, onClose }) {
  const { notify } = useStore()
  const [url] = useState(pageUrl)
  const [qr, setQr] = useState('')

  useEffect(() => {
    let live = true
    QRCode.toDataURL(url, { width: 640, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#121211', light: '#ffffff' } })
      .then((src) => live && setQr(src))
      .catch(() => live && setQr(''))
    return () => { live = false }
  }, [url])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      notify(t('outfit.linkCopied'))
    } catch {
      notify(t('outfit.shareFailed'), 'error')
    }
  }
  const more = async () => {
    try {
      await navigator.share({ title, url })
    } catch (e) {
      if (e?.name !== 'AbortError') notify(t('outfit.shareFailed'), 'error')
    }
  }

  return (
    <Modal title={t('outfit.shareTitle')} onClose={onClose}>
      <div className="flex flex-col items-center text-center">
        <div className="aspect-square w-full max-w-[260px] rounded-2xl bg-white p-3 ring-1 ring-ink/10">
          {qr && <img src={qr} alt={t('outfit.shareQrAlt', { name })} className="h-full w-full" />}
        </div>
        <p className="mt-4 text-sm text-ash">{t('outfit.shareScan')}</p>
        <p className="mt-1 max-w-full truncate text-xs text-stone" dir="ltr">{url}</p>
        <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">
          <button type="button" onClick={copy} className="btn-dark"><Copy className="h-4 w-4" /> {t('outfit.shareCopy')}</button>
          {typeof navigator.share === 'function' ? (
            <button type="button" onClick={more} className="btn-outline"><Share2 className="h-4 w-4" /> {t('outfit.shareMore')}</button>
          ) : (
            <a href={qr || undefined} download={`${name}-qr.png`} className="btn-outline" aria-disabled={!qr}><Download className="h-4 w-4" /> {t('outfit.shareDownload')}</a>
          )}
        </div>
      </div>
    </Modal>
  )
}
