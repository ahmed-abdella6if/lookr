// LOOKR wordmark and the Zara clean-up check.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { WORDMARK_PATHS, WORDMARK_VIEWBOX } from '../src/components/LogoWordmark.jsx'

const root = join(import.meta.dirname, '..')
const read = (p) => readFileSync(join(root, p), 'utf8')
const walk = (dir) => readdirSync(join(root, dir)).flatMap((f) => {
  const p = join(dir, f)
  return statSync(join(root, p)).isDirectory() ? walk(p) : [p]
})

describe('LOOKR wordmark', () => {
  const svg = read('public/brand/lookr-wordmark.svg')
  it('the standalone SVG and the header component draw the same letters', () => {
    expect(svg).toContain(`viewBox="${WORDMARK_VIEWBOX}"`)
    for (const d of WORDMARK_PATHS) expect(svg).toContain(`d="${d}"`)
    expect(WORDMARK_PATHS).toHaveLength(5) // L O O K R
  })
  it('is self-contained vector artwork: no fonts, text, scripts or external images', () => {
    expect(svg).not.toMatch(/<text|font-family|<script|<image|href=/i)
    expect(svg).toMatch(/<title[^>]*>LOOKR<\/title>/)
  })
  it('makes no trademark claim', () => {
    expect(svg + read('src/components/LogoWordmark.jsx')).not.toMatch(/[®™]|registered trademark|\(R\)/i)
  })
  it('the site logo uses it and keeps an accessible LOOKR label', () => {
    const logo = read('src/components/Logo.jsx')
    expect(logo).toContain("import LogoWordmark from './LogoWordmark.jsx'")
    expect(logo).toMatch(/sr-only">LOOKR</)
  })
})

describe('no Zara anywhere in the product', () => {
  it('no source, seed, migration, page, docs or public file mentions Zara', () => {
    const files = [...walk('src'), ...walk('supabase'), ...walk('public'), 'index.html', 'README.md']
      .filter((f) => /\.(jsx?|sql|html|md|svg|json|css)$/.test(f))
    const hits = files.filter((f) => /zara/i.test(read(f)))
    expect(hits).toEqual([])
  })
})
