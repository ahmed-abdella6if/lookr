import { describe, expect, it } from 'vitest'
import { isValidGoogleReviewUrl, normalizeGoogleReviewUrl, reviewLinkFor } from '../src/lib/googleReview.js'
import { INVALID, VALID } from './fixtures-google-review.js'

describe('Google review link validation', () => {
  it.each(VALID)('accepts %s', (input, stored) => {
    expect(normalizeGoogleReviewUrl(input)).toBe(stored)
    expect(isValidGoogleReviewUrl(input)).toBe(true)
  })

  it.each(INVALID.map((v) => [v.slice(0, 80)]))('rejects %s', (shown) => {
    const input = INVALID.find((v) => v.slice(0, 80) === shown)
    expect(normalizeGoogleReviewUrl(input)).toBeNull()
  })

  it('treats missing values as "not configured"', () => {
    for (const v of [null, undefined, '   ']) expect(normalizeGoogleReviewUrl(v)).toBeNull()
  })
})

describe('brand-specific routing', () => {
  const northline = { id: 'northline', name: 'NORTHLINE', googleReviewUrl: 'https://g.page/r/NORTH123/review' }
  const studio = { id: 'studio-form', name: 'STUDIO FORM', googleReviewUrl: 'https://maps.app.goo.gl/STUDIO456' }
  const silent = { id: 'silent', name: 'SILENT', googleReviewUrl: null }
  const tampered = { id: 'bad', name: 'BAD', googleReviewUrl: 'javascript:alert(1)' }

  it("each brand's button opens that brand's own link", () => {
    expect(reviewLinkFor(northline)).toBe('https://g.page/r/NORTH123/review')
    expect(reviewLinkFor(studio)).toBe('https://maps.app.goo.gl/STUDIO456')
    expect(reviewLinkFor(northline)).not.toBe(reviewLinkFor(studio))
  })

  it('no link (or an unsafe one) means no button', () => {
    expect(reviewLinkFor(silent)).toBeNull()
    expect(reviewLinkFor(tampered)).toBeNull()
    expect(reviewLinkFor(undefined)).toBeNull()
  })
})
