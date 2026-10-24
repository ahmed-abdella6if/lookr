// Images picked for upload are read in the browser as data: URLs. Photos already under the
// limit pass through untouched; bigger ones are scaled down and re-encoded until they fit,
// so owners can pick straight from their phone camera instead of being turned away.

export const MAX_IMAGE_BYTES = 1.5 * 1024 * 1024
const MAX_INPUT_BYTES = 40 * 1024 * 1024 // beyond this decoding can exhaust a phone's memory
const MAX_EDGE = 2000

/** Width and height scaled down (never up) so the longer side is at most `max`. */
export function fitWithin(width, height, max) {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

const readAsDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })

async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file) } catch { /* fall back to <img> */ }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally {
    URL.revokeObjectURL(url)
  }
}

const encode = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality))

async function shrink(file) {
  const source = await decode(file)
  const w0 = source.naturalWidth || source.width
  const h0 = source.naturalHeight || source.height
  // WebP keeps transparent cutouts; browsers that can't encode it get JPEG on white
  let type = 'image/webp'
  for (let edge = MAX_EDGE; edge >= 600; edge = Math.round(edge * 0.75)) {
    const { width, height } = fitWithin(w0, h0, edge)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (type === 'image/jpeg') {
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, width, height)
    }
    ctx.drawImage(source, 0, 0, width, height)
    for (const quality of [0.86, 0.75, 0.62]) {
      let blob = await encode(canvas, type, quality)
      if (blob && blob.type !== type) {
        type = 'image/jpeg'
        edge = Math.round(edge / 0.75) // redo this size with a white background
        blob = null
        break
      }
      if (blob && blob.size <= MAX_IMAGE_BYTES) {
        source.close?.()
        return readAsDataUrl(blob)
      }
    }
  }
  source.close?.()
  throw new Error('size')
}

/**
 * Reads an image file as a data: URL no bigger than MAX_IMAGE_BYTES.
 * Rejects with Error('type') for non-images and Error('size') when it can't be made small enough.
 */
export async function readImageFile(file) {
  if (!file?.type?.startsWith('image/')) throw new Error('type')
  if (file.size <= MAX_IMAGE_BYTES) return readAsDataUrl(file)
  if (file.size > MAX_INPUT_BYTES) throw new Error('size')
  try {
    return await shrink(file)
  } catch {
    throw new Error('size')
  }
}
