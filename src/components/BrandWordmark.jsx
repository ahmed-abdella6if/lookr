import { resolveImage } from '../data/images.js'

// Each brand has its own typographic wordmark built from the variable display face.
export default function BrandWordmark({ brand, className = '', size = 'text-2xl' }) {
  if (!brand) return null
  const { stretch = 100, weight = 700, tracking = '0.1em' } = brand.wordmark ?? {}
  if (brand.logoUpload) {
    return <img src={resolveImage(brand.logoUpload, 300)} alt={`${brand.name} logo`} className={`h-8 w-auto object-contain ${className}`} />
  }
  return (
    <span
      className={`font-display uppercase leading-none ${size} ${className}`}
      style={{ fontStretch: `${stretch}%`, fontWeight: weight, letterSpacing: tracking }}
    >
      {brand.name}
    </span>
  )
}
