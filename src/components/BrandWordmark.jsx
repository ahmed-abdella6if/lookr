import { resolveImage } from '../data/images.js'
import { cx } from '../lib/format.js'

// Logo tile sizes, matched to the text size the wordmark would have in the same spot
const TILE_SIZES = [
  [/text-\[\d+(\.\d+)?vw\]|text-\[\d+(\.\d+)?rem\]|text-[789]xl/, 'h-20 w-20 rounded-2xl p-2 sm:h-24 sm:w-24'],
  [/text-[56]xl/, 'h-16 w-16 rounded-2xl p-1.5'],
  [/text-[34]xl/, 'h-12 w-12 rounded-xl p-1'],
  [/./, 'h-9 w-9 rounded-lg p-0.5'],
]
const tileSize = (size) => TILE_SIZES.find(([re]) => re.test(size))[1]

/** A brand's uploaded logo on a white tile, so any logo (dark, square, transparent) sits cleanly. */
export function BrandLogo({ brand, className = '', tile = 'h-12 w-12 rounded-xl p-1' }) {
  return (
    <span className={cx('inline-flex shrink-0 items-center justify-center overflow-hidden bg-white shadow-sm ring-1 ring-ink/10', tile, className)}>
      <img src={resolveImage(brand.logoUpload, 300)} alt={`${brand.name} logo`} className="h-full w-full object-contain" loading="lazy" />
    </span>
  )
}

// Each brand has its own typographic wordmark built from the variable display face. A brand
// that uploaded a logo shows it on a tile sized to the spot, followed by its name (`logoOnly`
// leaves the name out where it is already written next to it).
export default function BrandWordmark({ brand, className = '', size = 'text-2xl', logoOnly = false }) {
  if (!brand) return null
  const { stretch = 100, weight = 700, tracking = '0.1em' } = brand.wordmark ?? {}
  const name = (
    <span className={cx('font-display uppercase leading-none', size)} style={{ fontStretch: `${stretch}%`, fontWeight: weight, letterSpacing: tracking }}>
      {brand.name}
    </span>
  )
  if (brand.logoUpload) {
    // "block" from the caller means "on its own line": keep the tile and name in a row
    const own = /(^|\s)block(\s|$)/.test(className)
    return (
      <span className={cx(own ? 'flex w-fit' : 'inline-flex align-middle', 'items-center gap-3', className.replace(/(^|\s)block(?=\s|$)/, ''))}>
        <BrandLogo brand={brand} tile={tileSize(size)} />
        {!logoOnly && name}
      </span>
    )
  }
  return <span className={cx('font-display uppercase leading-none', size, className)} style={name.props.style}>{brand.name}</span>
}
