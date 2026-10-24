import { describe, expect, it } from 'vitest'
import { fitWithin, readImageFile, MAX_IMAGE_BYTES } from '../src/lib/image.js'

describe('fitWithin', () => {
  it('scales the longer side down to the limit and keeps the ratio', () => {
    expect(fitWithin(4000, 3000, 2000)).toEqual({ width: 2000, height: 1500 })
    expect(fitWithin(3000, 6000, 2000)).toEqual({ width: 1000, height: 2000 })
  })
  it('never enlarges small images', () => {
    expect(fitWithin(800, 600, 2000)).toEqual({ width: 800, height: 600 })
  })
})

describe('readImageFile', () => {
  it('rejects files that are not images', async () => {
    await expect(readImageFile(new File(['x'], 'a.txt', { type: 'text/plain' }))).rejects.toThrow('type')
  })
  it('rejects absurdly large files without decoding them', async () => {
    const huge = { type: 'image/jpeg', size: 50 * 1024 * 1024 }
    await expect(readImageFile(huge)).rejects.toThrow('size')
  })
  it('keeps the limit at 1.5 MB', () => {
    expect(MAX_IMAGE_BYTES).toBe(1.5 * 1024 * 1024)
  })
})
