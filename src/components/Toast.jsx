import { AlertTriangle, Check } from 'lucide-react'
import { useStore } from '../store/StoreContext.jsx'

export default function Toast() {
  const { toast } = useStore()
  return (
    <div className="pointer-events-none fixed bottom-5 left-1/2 z-[80] -translate-x-1/2" role="status" aria-live="polite">
      {toast && (
        <div key={toast.id} className="flex animate-fade-up items-center gap-3 max-w-[92vw] bg-ink px-5 py-3.5 text-sm text-bone shadow-2xl">
          {toast.tone === 'error' ? (
            <span className="flex h-5 w-5 items-center justify-center bg-clay"><AlertTriangle className="h-3 w-3" /></span>
          ) : (
            <span className="flex h-5 w-5 items-center justify-center bg-teal"><Check className="h-3 w-3" /></span>
          )}
          {toast.message}
        </div>
      )}
    </div>
  )
}
