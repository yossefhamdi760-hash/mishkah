/**
 * Offscreen Canvas Sprite & Static Nebula/Starfield Cache
 * -------------------------------------------------------
 * Pre-renders radial glow sprites and the complete deep-space nebula + starfield
 * ONCE onto offscreen canvases so render-on-demand frames blit cached bitmaps
 * with zero per-frame gradients or star arcs.
 */

const glowSpriteCache = new Map<string, HTMLCanvasElement>()
let prophetSpriteCache: HTMLCanvasElement | null = null

const STAR_TINTS = [
  'rgba(232, 238, 252, ',
  'rgba(245, 236, 210, ',
  'rgba(203, 224, 255, ',
  'rgba(214, 245, 235, ',
  'rgba(233, 220, 255, ',
]

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim()
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16)
    const g = parseInt(clean[1] + clean[1], 16)
    const b = parseInt(clean[2] + clean[2], 16)
    return { r, g, b }
  }
  const n = parseInt(clean.slice(0, 6), 16)
  if (Number.isNaN(n)) return { r: 212, g: 175, b: 55 }
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

/**
 * Returns a cached 64x64 soft radial bloom sprite for any hex color.
 */
export function getGlowSprite(hexColor: string): HTMLCanvasElement {
  const key = hexColor.toLowerCase()
  const cached = glowSpriteCache.get(key)
  if (cached) return cached

  const size = 64
  const half = size / 2
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const { r, g, b } = hexToRgb(hexColor)
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half)
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.88)`)
    grad.addColorStop(0.24, `rgba(${r}, ${g}, ${b}, 0.38)`)
    grad.addColorStop(0.58, `rgba(${r}, ${g}, ${b}, 0.1)`)
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)
  }

  glowSpriteCache.set(key, canvas)
  return canvas
}

/**
 * Cached golden solar corona sprite for the central Prophet ﷺ node.
 */
export function getProphetGlowSprite(): HTMLCanvasElement {
  if (prophetSpriteCache) return prophetSpriteCache

  const size = 192
  const half = size / 2
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const grad = ctx.createRadialGradient(half, half, 6, half, half, half)
    grad.addColorStop(0, 'rgba(255, 245, 200, 0.92)')
    grad.addColorStop(0.2, 'rgba(242, 201, 76, 0.52)')
    grad.addColorStop(0.48, 'rgba(212, 165, 45, 0.16)')
    grad.addColorStop(0.78, 'rgba(155, 118, 28, 0.04)')
    grad.addColorStop(1, 'rgba(120, 88, 18, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)
  }

  prophetSpriteCache = canvas
  return canvas
}

/**
 * Renders the serene deep-space midnight nebula and a reduced static starfield
 * ONCE per container size onto a half-resolution offscreen canvas.
 */
export function createNebulaBackdrop(width: number, height: number): HTMLCanvasElement {
  const w = Math.max(240, Math.round(width))
  const h = Math.max(240, Math.round(height))
  const canvas = document.createElement('canvas')
  // Half-res keeps gradients velvety smooth while slashing fill-rate by 4x
  const scale = 0.5
  canvas.width = Math.max(120, Math.round(w * scale))
  canvas.height = Math.max(120, Math.round(h * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  const cw = canvas.width
  const ch = canvas.height
  const maxDim = Math.max(cw, ch)

  // Deep obsidian-navy base vignette
  const base = ctx.createRadialGradient(
    cw * 0.5,
    ch * 0.5,
    maxDim * 0.04,
    cw * 0.5,
    ch * 0.5,
    maxDim * 0.78
  )
  base.addColorStop(0, '#0C1428')
  base.addColorStop(0.45, '#070B18')
  base.addColorStop(1, '#020409')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, cw, ch)

  // Soft celestial nebula wisps
  const wisps: Array<{ cx: number; cy: number; r: number; color: string }> = [
    { cx: cw * 0.5, cy: ch * 0.5, r: maxDim * 0.32, color: 'rgba(212, 175, 55, 0.075)' },
    { cx: cw * 0.18, cy: ch * 0.24, r: maxDim * 0.38, color: 'rgba(56, 128, 224, 0.08)' },
    { cx: cw * 0.84, cy: ch * 0.74, r: maxDim * 0.42, color: 'rgba(42, 157, 128, 0.07)' },
    { cx: cw * 0.78, cy: ch * 0.2, r: maxDim * 0.32, color: 'rgba(139, 92, 246, 0.07)' },
    { cx: cw * 0.24, cy: ch * 0.82, r: maxDim * 0.3, color: 'rgba(196, 114, 182, 0.045)' },
  ]

  for (const wisp of wisps) {
    const g = ctx.createRadialGradient(wisp.cx, wisp.cy, 0, wisp.cx, wisp.cy, wisp.r)
    g.addColorStop(0, wisp.color)
    g.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, cw, ch)
  }

  // Reduced static starfield drawn once (no animation loop, zero runtime CPU)
  const totalStars = 140
  for (let i = 0; i < totalStars; i++) {
    const sx = (((i * 7331 + 19381) % 10000) / 10000) * cw
    const sy = (((i * 4219 + 51727) % 10000) / 10000) * ch
    const isBright = i % 19 === 0
    const isMedium = i % 6 === 0
    const alpha = isBright ? 0.58 : isMedium ? 0.36 : 0.14 + ((i * 19) % 24) / 100
    const size = isBright ? 1.8 : isMedium ? 1.2 : 0.85
    ctx.fillStyle = `${STAR_TINTS[i % STAR_TINTS.length]}${alpha.toFixed(2)})`
    ctx.fillRect(sx, sy, size, size)
  }

  return canvas
}
