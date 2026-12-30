/**
 * Offscreen Canvas Sprite & Nebula Cache for the Cosmic Hadith Network
 * --------------------------------------------------------------------
 * Pre-renders radial glow sprites and deep-space nebula layers once so each
 * 60fps animation frame stamps cached bitmaps via `drawImage` instead of
 * allocating hundreds of slow per-frame `createRadialGradient` objects.
 */

export interface CosmicStar {
  x: number
  y: number
  r: number
  baseAlpha: number
  phase: number
  speed: number
  amp: number
  tint: string
}

const glowSpriteCache = new Map<string, HTMLCanvasElement>()
let prophetSpriteCache: HTMLCanvasElement | null = null

const STAR_TINTS = [
  '#E8EEFC', // cool crisp white
  '#F5ECD2', // warm ivory gold
  '#CBE0FF', // pale sapphire
  '#D6F5EB', // subtle starlight emerald
  '#E9DCFF', // delicate lavender mist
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
 * Returns a cached 96x96 soft radial bloom sprite for any hex color.
 */
export function getGlowSprite(hexColor: string): HTMLCanvasElement {
  const key = hexColor.toLowerCase()
  const cached = glowSpriteCache.get(key)
  if (cached) return cached

  const size = 96
  const half = size / 2
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const { r, g, b } = hexToRgb(hexColor)
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half)
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.92)`)
    grad.addColorStop(0.22, `rgba(${r}, ${g}, ${b}, 0.44)`)
    grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.12)`)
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

  const size = 256
  const half = size / 2
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const grad = ctx.createRadialGradient(half, half, 8, half, half, half)
    grad.addColorStop(0, 'rgba(255, 245, 200, 0.95)')
    grad.addColorStop(0.18, 'rgba(242, 201, 76, 0.56)')
    grad.addColorStop(0.45, 'rgba(212, 165, 45, 0.18)')
    grad.addColorStop(0.75, 'rgba(155, 118, 28, 0.05)')
    grad.addColorStop(1, 'rgba(120, 88, 18, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)
  }

  prophetSpriteCache = canvas
  return canvas
}

/**
 * Generates a deterministic calm deep-space starfield with subtle twinkle parameters.
 */
export function createCosmicStarfield(maxRadius: number, count = 380): CosmicStar[] {
  const stars: CosmicStar[] = []
  for (let i = 0; i < count; i++) {
    const s1 = ((i * 9301 + 49297) % 233280) / 233280
    const s2 = ((i * 4517 + 12937) % 233280) / 233280
    const s3 = ((i * 7919 + 31337) % 233280) / 233280
    const angle = s1 * Math.PI * 2
    const r = 45 + Math.sqrt(s2) * maxRadius
    const isBright = i % 19 === 0
    const isMedium = i % 6 === 0
    stars.push({
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      r: isBright ? 2.15 : isMedium ? 1.35 : 0.8 + s3 * 0.35,
      baseAlpha: isBright ? 0.72 : isMedium ? 0.45 : 0.16 + s3 * 0.28,
      phase: s3 * Math.PI * 2,
      speed: 0.45 + (i % 7) * 0.16,
      amp: isBright ? 0.26 : isMedium ? 0.18 : 0.08,
      tint: STAR_TINTS[i % STAR_TINTS.length],
    })
  }
  return stars
}

/**
 * Renders the serene deep-space midnight nebula backdrop once per container size.
 */
export function createNebulaBackdrop(width: number, height: number): HTMLCanvasElement {
  const w = Math.max(240, Math.round(width))
  const h = Math.max(240, Math.round(height))
  const canvas = document.createElement('canvas')
  // Render at half-res (smooth gradients look identical & take 4x less memory/fill time!)
  const scale = 0.5
  canvas.width = Math.max(120, Math.round(w * scale))
  canvas.height = Math.max(120, Math.round(h * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  const cw = canvas.width
  const ch = canvas.height
  const maxDim = Math.max(cw, ch)

  // Deep obsidian-navy base vignette
  const base = ctx.createRadialGradient(cw * 0.5, ch * 0.5, maxDim * 0.04, cw * 0.5, ch * 0.5, maxDim * 0.78)
  base.addColorStop(0, '#0C1428')
  base.addColorStop(0.45, '#070B18')
  base.addColorStop(1, '#020409')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, cw, ch)

  // Soft celestial nebula wisps (gold center-warmth, deep emerald, indigo-violet)
  const wisps: Array<{ cx: number; cy: number; r: number; color: string }> = [
    { cx: cw * 0.5, cy: ch * 0.5, r: maxDim * 0.32, color: 'rgba(212, 175, 55, 0.075)' },
    { cx: cw * 0.18, cy: ch * 0.24, r: maxDim * 0.38, color: 'rgba(56, 128, 224, 0.085)' },
    { cx: cw * 0.84, cy: ch * 0.74, r: maxDim * 0.42, color: 'rgba(42, 157, 128, 0.07)' },
    { cx: cw * 0.78, cy: ch * 0.2, r: maxDim * 0.32, color: 'rgba(139, 92, 246, 0.075)' },
    { cx: cw * 0.24, cy: ch * 0.82, r: maxDim * 0.3, color: 'rgba(196, 114, 182, 0.05)' },
  ]

  for (const wisp of wisps) {
    const g = ctx.createRadialGradient(wisp.cx, wisp.cy, 0, wisp.cx, wisp.cy, wisp.r)
    g.addColorStop(0, wisp.color)
    g.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, cw, ch)
  }

  // Screen-space ultra-subtle micro-stars anchored in the deep background
  const bgStars = 140
  for (let i = 0; i < bgStars; i++) {
    const sx = ((i * 7331 + 19381) % 10000) / 10000 * cw
    const sy = ((i * 4219 + 51727) % 10000) / 10000 * ch
    const alpha = 0.08 + ((i * 19) % 30) / 100
    ctx.fillStyle = `rgba(226, 232, 248, ${alpha.toFixed(2)})`
    ctx.fillRect(sx, sy, i % 9 === 0 ? 1.4 : 0.9, i % 9 === 0 ? 1.4 : 0.9)
  }

  return canvas
}
