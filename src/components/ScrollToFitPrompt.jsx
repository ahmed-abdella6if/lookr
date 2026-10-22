import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { useStore } from '../store/StoreContext.jsx'
import { t } from '../i18n/core.js'

export const FIT_SECTION_ID = 'complete-your-fit'

/**
 * Where the outfit section is relative to the viewport:
 * 'absent' (no recommendations rendered), 'below' (not reached yet) or 'seen'
 * (on screen or scrolled past). Watches for the section appearing later, since
 * recommendations render after data and colour changes.
 */
export function useFitSectionState(id = FIT_SECTION_ID) {
  const [state, setState] = useState('absent')
  useEffect(() => {
    let io = null
    let observed = null
    const attach = () => {
      const el = document.getElementById(id)
      if (el === observed) return
      io?.disconnect()
      observed = el
      if (!el) { setState('absent'); return }
      io = new IntersectionObserver(([entry]) => {
        setState(entry.isIntersecting || entry.boundingClientRect.top < 0 ? 'seen' : 'below')
      }, { threshold: 0 })
      io.observe(el)
    }
    attach()
    const mo = new MutationObserver(attach)
    mo.observe(document.body, { childList: true, subtree: true })
    return () => { mo.disconnect(); io?.disconnect() }
  }, [id])
  return state
}

/**
 * True while the element `id` actually sits under the prompt — inside the bottom strip of
 * the screen and horizontally across the prompt — so the prompt never covers the name,
 * price, selectors or Add to Bag (on wide screens it sits under the gallery instead).
 */
export function useCoversElement(id, promptRef, strip = 88) {
  const [covers, setCovers] = useState(false)
  useEffect(() => {
    const el = document.getElementById(id)
    if (!el) return
    let io
    const observe = () => {
      io?.disconnect()
      const top = Math.max(0, window.innerHeight - strip)
      io = new IntersectionObserver(([entry]) => {
        const pill = promptRef.current?.getBoundingClientRect()
        const box = entry.boundingClientRect
        const across = !pill || (box.left < pill.right && box.right > pill.left)
        setCovers(entry.isIntersecting && across)
      }, { rootMargin: `-${top}px 0px 0px 0px`, threshold: 0 })
      io.observe(el)
    }
    observe()
    window.addEventListener('resize', observe)
    return () => { io?.disconnect(); window.removeEventListener('resize', observe) }
  }, [id, promptRef, strip])
  return covers
}

export const scrollToFit = () =>
  document.getElementById(FIT_SECTION_ID)?.scrollIntoView({
    behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    block: 'start',
  })

/** Small floating cue near the bottom of the screen, shown only until the outfit section is reached. */
export default function ScrollToFitPrompt({ avoidId }) {
  const state = useFitSectionState()
  const ref = useRef(null)
  const covering = useCoversElement(avoidId, ref)
  const { toast } = useStore()
  // stays mounted (so its position can be measured) but is hidden and inert when not needed
  const show = state === 'below' && !toast && !covering // never on top of a toast or the buy box
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[70] mx-auto flex max-w-[1400px] justify-center px-5 sm:px-10 lg:justify-start">
      <button
        ref={ref}
        type="button"
        onClick={scrollToFit}
        aria-label={t('product.scrollToFitLabel')}
        aria-hidden={!show}
        tabIndex={show ? 0 : -1}
        className={`${show ? 'pointer-events-auto opacity-100 motion-safe:animate-fade-up' : 'invisible opacity-0'} group flex items-center gap-2.5 border border-ink/15 bg-bone/90 px-4 py-2.5 text-[0.62rem] font-semibold uppercase tracking-[0.2em] text-ink shadow-lg backdrop-blur-sm transition-colors hover:bg-ink hover:text-bone focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink`}
      >
        {t('product.scrollToFit')}
        <ChevronDown className="h-3.5 w-3.5 motion-safe:animate-nudge" aria-hidden="true" />
      </button>
    </div>
  )
}
