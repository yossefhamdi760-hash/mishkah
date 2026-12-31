import type { QuoteLightMode, QuoteMarbleVariant, QuoteTextureType } from '../types'

/* =========================================================
   Deterministic fast PRNG & 2D fBm Value Noise (cached)
   ========================================================= */

function createRng(seedInit: number): () => number {
  let seed = seedInit >>> 0
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function hash2D(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)
  n = (n ^ (n >>> 13)) * 1274126177
  n = n ^ (n >>> 16)
  return (n >>> 0) / 4294967296
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t)
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = smoothstep(x - xi)
  const yf = smoothstep(y - yi)
  const v00 = hash2D(xi, yi, seed)
  const v10 = hash2D(xi + 1, yi, seed)
  const v01 = hash2D(xi, yi + 1, seed)
  const v11 = hash2D(xi + 1, yi + 1, seed)
  const i1 = v00 + (v10 - v00) * xf
  const i2 = v01 + (v11 - v01) * xf
  return i1 + (i2 - i1) * yf
}

function fbm2D(x: number, y: number, seed: number, octaves = 4): number {
  let val = 0
  let amp = 0.5
  let freq = 1
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise2D(x * freq, y * freq, seed + i * 31)
    norm += amp
    amp *= 0.5
    freq *= 2.02
  }
  return val / norm
}

/* =========================================================
   Cached Procedural Offscreen Canvases (instant slider UX!)
   ========================================================= */

const textureCache = new Map<string, HTMLCanvasElement>()
const marbleCache = new Map<string, HTMLCanvasElement>()
const latticeCache = new Map<string, HTMLCanvasElement>()

function createOffscreen(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

/**
 * Generates seamless tileable Texture Overlay (Film Grain, Cotton Paper, Geometric Tile)
 */
function getTextureTile(type: Exclude<QuoteTextureType, 'none'>, isLight: boolean): HTMLCanvasElement {
  const key = `${type}-${isLight ? 'L' : 'D'}`
  const existing = textureCache.get(key)
  if (existing) return existing

  const size = 256
  const c = createOffscreen(size, size)
  const ctx = c.getContext('2d')!
  const rand = createRng(type === 'grain' ? 7717 : type === 'cotton' ? 9123 : 4409)

  if (type === 'grain') {
    // Organic silver-halide analog film grain
    const img = ctx.createImageData(size, size)
    const d = img.data
    for (let i = 0; i < d.length; i += 4) {
      const n = (rand() + rand() - 1) * 0.5 + 0.5
      const v = Math.round(n * 255)
      d[i] = v
      d[i + 1] = Math.min(255, v + 2)
      d[i + 2] = Math.max(0, v - 3)
      d[i + 3] = Math.round(45 + rand() * 85)
    }
    ctx.putImageData(img, 0, 0)
    // Occasional tiny analog dust flecks
    ctx.fillStyle = isLight ? 'rgba(40,30,20,0.35)' : 'rgba(255,248,225,0.28)'
    for (let i = 0; i < 24; i++) {
      ctx.beginPath()
      ctx.arc(rand() * size, rand() * size, rand() * 1.1 + 0.4, 0, Math.PI * 2)
      ctx.fill()
    }
  } else if (type === 'cotton') {
    // Tactile cotton/rag handmade paper with micro-fibers
    const img = ctx.createImageData(size, size)
    const d = img.data
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4
        const n = fbm2D(x * 0.08, y * 0.08, 33, 3)
        const speckle = rand() > 0.94 ? (rand() - 0.5) * 90 : (rand() - 0.5) * 28
        const base = 128 + (n - 0.5) * 70 + speckle
        const v = Math.max(0, Math.min(255, Math.round(base)))
        d[idx] = Math.min(255, v + 4)
        d[idx + 1] = v
        d[idx + 2] = Math.max(0, v - 8)
        d[idx + 3] = 85
      }
    }
    ctx.putImageData(img, 0, 0)
    // Interwoven fine paper fibers
    ctx.strokeStyle = isLight ? 'rgba(92, 66, 36, 0.16)' : 'rgba(255, 244, 220, 0.14)'
    ctx.lineCap = 'round'
    for (let i = 0; i < 90; i++) {
      const sx = rand() * size
      const sy = rand() * size
      const ang = rand() * Math.PI * 2
      const len = 6 + rand() * 18
      ctx.lineWidth = 0.5 + rand() * 0.65
      ctx.beginPath()
      ctx.moveTo(sx, sy)
      ctx.quadraticCurveTo(
        sx + Math.cos(ang + 0.3) * len * 0.5,
        sy + Math.sin(ang + 0.3) * len * 0.5,
        sx + Math.cos(ang) * len,
        sy + Math.sin(ang) * len
      )
      ctx.stroke()
    }
  } else {
    // Delicate Islamic 8-point repeating geometric pattern tile
    const tile = 64
    ctx.strokeStyle = isLight ? 'rgba(90, 65, 30, 0.32)' : 'rgba(225, 200, 140, 0.30)'
    ctx.lineWidth = 0.85
    for (let gy = 0; gy < size; gy += tile) {
      for (let gx = 0; gx < size; gx += tile) {
        const cx = gx + tile / 2
        const cy = gy + tile / 2
        const r = tile * 0.34
        for (const rot of [0, Math.PI / 4]) {
          ctx.save()
          ctx.translate(cx, cy)
          ctx.rotate(rot)
          ctx.strokeRect(-r, -r, r * 2, r * 2)
          ctx.restore()
        }
        // Corner connecting diamond
        ctx.beginPath()
        ctx.moveTo(gx + tile / 2, gy)
        ctx.lineTo(gx + tile, gy + tile / 2)
        ctx.lineTo(gx + tile / 2, gy + tile)
        ctx.lineTo(gx, gy + tile / 2)
        ctx.closePath()
        ctx.stroke()
      }
    }
  }

  textureCache.set(key, c)
  return c
}

export function drawTextureOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  type: QuoteTextureType,
  opacityPercent: number,
  isLight: boolean
): void {
  if (type === 'none' || opacityPercent <= 0) return
  const tile = getTextureTile(type, isLight)
  const pat = ctx.createPattern(tile, 'repeat')
  if (!pat) return

  ctx.save()
  if (type === 'grain') {
    ctx.globalCompositeOperation = 'overlay'
    ctx.globalAlpha = Math.min(1, opacityPercent / 100) * (isLight ? 0.52 : 0.72)
  } else if (type === 'cotton') {
    ctx.globalCompositeOperation = isLight ? 'multiply' : 'soft-light'
    ctx.globalAlpha = Math.min(1, opacityPercent / 100) * (isLight ? 0.65 : 0.8)
  } else {
    ctx.globalCompositeOperation = isLight ? 'multiply' : 'screen'
    ctx.globalAlpha = Math.min(1, opacityPercent / 100) * 0.45
  }
  ctx.fillStyle = pat
  ctx.fillRect(0, 0, width, height)
  ctx.restore()
}

export function drawAmbientLighting(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  mode: QuoteLightMode,
  accentHex: string,
  isLight: boolean
): void {
  if (mode === 'none') return
  ctx.save()
  ctx.globalCompositeOperation = isLight ? 'soft-light' : 'screen'

  if (mode === 'top') {
    const g = ctx.createRadialGradient(
      width * 0.5,
      height * 0.04,
      12,
      width * 0.5,
      height * 0.18,
      Math.max(width, height) * 0.72
    )
    g.addColorStop(0, isLight ? 'rgba(255,255,255,0.65)' : `${accentHex}3D`)
    g.addColorStop(0.35, isLight ? 'rgba(255,250,235,0.22)' : 'rgba(255,245,218,0.09)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, width, height)
  } else if (mode === 'center') {
    const g = ctx.createRadialGradient(
      width * 0.5,
      height * 0.48,
      16,
      width * 0.5,
      height * 0.48,
      Math.max(width, height) * 0.54
    )
    g.addColorStop(0, isLight ? 'rgba(255,255,255,0.72)' : `${accentHex}34`)
    g.addColorStop(0.45, isLight ? 'rgba(255,248,230,0.20)' : 'rgba(255,240,210,0.07)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, width, height)
  }

  ctx.restore()
}

/* =========================================================
   Procedural Veined Marble Generator (Carrara / Nero Gold)
   ========================================================= */

export function drawProceduralMarble(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  variant: QuoteMarbleVariant,
  goldHex: string
): void {
  const scaleW = Math.round(width / 2)
  const scaleH = Math.round(height / 2)
  const key = `${variant}-${scaleW}x${scaleH}`

  let mc = marbleCache.get(key)
  if (!mc) {
    mc = createOffscreen(scaleW, scaleH)
    const mctx = mc.getContext('2d')!
    const img = mctx.createImageData(scaleW, scaleH)
    const d = img.data

    const isLight = variant === 'light'
    for (let y = 0; y < scaleH; y++) {
      for (let x = 0; x < scaleW; x++) {
        const nx = (x / scaleW) * 4.2
        const ny = (y / scaleH) * 4.2
        // Domain-warped fBm for silky organic marble veins
        const warp = fbm2D(nx, ny, isLight ? 101 : 211, 4)
        const warp2 = fbm2D(nx + warp * 1.6, ny + warp * 1.2, isLight ? 307 : 419, 3)
        const band = Math.sin((nx * 1.45 + ny * 0.95 + warp2 * 4.9) * Math.PI)
        const vein = Math.pow(1 - Math.abs(band), 8)
        const microVein = Math.pow(1 - Math.abs(Math.sin((nx * 2.8 - ny * 1.9 + warp * 6.4) * Math.PI)), 16)
        const cloud = (warp - 0.5) * (isLight ? 24 : 26)

        let r: number
        let g: number
        let b: number
        if (isLight) {
          // Warm alabaster Carrara marble with subtle dove-grey & kintsugi gold hint
          const base = 246 + cloud * 0.55 - vein * 42
          r = base - microVein * 18
          g = base - 3 - microVein * 28
          b = base - 8 - microVein * 48
          if (microVein > 0.45) {
            r += microVein * 28
            g += microVein * 14
            b -= microVein * 16
          }
        } else {
          // Nero Marquina deep ink obsidian marble with delicate smoky waves
          const base = 16 + cloud * 0.9 + vein * 36
          r = base + microVein * 46
          g = base + 2 + microVein * 34
          b = base + 6 + microVein * 12
        }

        const idx = (y * scaleW + x) * 4
        d[idx] = Math.max(0, Math.min(255, Math.round(r)))
        d[idx + 1] = Math.max(0, Math.min(255, Math.round(g)))
        d[idx + 2] = Math.max(0, Math.min(255, Math.round(b)))
        d[idx + 3] = 255
      }
    }
    mctx.putImageData(img, 0, 0)
    marbleCache.set(key, mc)
  }

  ctx.save()
  ctx.drawImage(mc, 0, 0, width, height)

  // Crisp metallic diagonal kintsugi gold hairline veins
  const rand = createRng(variant === 'light' ? 5541 : 8821)
  ctx.strokeStyle = goldHex
  ctx.lineCap = 'round'
  for (let v = 0; v < 4; v++) {
    ctx.beginPath()
    let px = v % 2 === 0 ? -40 : width * (0.2 + rand() * 0.6)
    let py = v % 2 === 0 ? height * (0.12 + rand() * 0.72) : -40
    ctx.moveTo(px, py)
    const steps = 16
    for (let s = 1; s <= steps; s++) {
      px += (width / steps) * (v % 2 === 0 ? 1.15 : 0.45) + (rand() - 0.5) * 48
      py += (height / steps) * (v % 2 === 0 ? 0.38 : 1.08) + (rand() - 0.5) * 42
      ctx.lineTo(px, py)
    }
    ctx.globalAlpha = variant === 'light' ? 0.24 - v * 0.03 : 0.28 - v * 0.04
    ctx.lineWidth = v === 0 ? 2.1 : 1.15
    ctx.stroke()
  }
  ctx.restore()
}

/* =========================================================
   Template 1: «نور المحراب» — Architectural Arch + Volumetric Light Beam
   ========================================================= */

export function drawMihrabArtwork(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentHex: string,
  isStory: boolean,
  isLandscape: boolean
): void {
  // Deep cathedral-night sky backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, height)
  bg.addColorStop(0, '#090D16')
  bg.addColorStop(0.45, '#070910')
  bg.addColorStop(1, '#030408')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)

  const archPadX = isStory ? 84 : isLandscape ? 140 : 94
  const archTopY = isStory ? 132 : isLandscape ? 46 : 78
  const archBottomY = height - (isStory ? 160 : isLandscape ? 92 : 122)
  const springY = archTopY + (isStory ? 290 : isLandscape ? 150 : 210)
  const leftX = archPadX
  const rightX = width - archPadX
  const cx = width / 2

  const drawArchPath = (inset: number) => {
    const l = leftX + inset
    const r = rightX - inset
    const t = archTopY + inset
    const s = springY + inset * 0.35
    const b = archBottomY
    ctx.beginPath()
    ctx.moveTo(l, b)
    ctx.lineTo(l, s)
    // Islamic pointed ogee curve left
    ctx.bezierCurveTo(l, s - (s - t) * 0.56, cx - (cx - l) * 0.34, t + (s - t) * 0.16, cx, t)
    // Islamic pointed ogee curve right
    ctx.bezierCurveTo(cx + (r - cx) * 0.34, t + (s - t) * 0.16, r, s - (s - t) * 0.56, r, s)
    ctx.lineTo(r, b)
  }

  // Soft interior recessed depth glow behind the arch
  ctx.save()
  drawArchPath(0)
  ctx.closePath()
  const innerBg = ctx.createLinearGradient(0, archTopY, 0, archBottomY)
  innerBg.addColorStop(0, `${accentHex}22`)
  innerBg.addColorStop(0.32, '#0F1522')
  innerBg.addColorStop(1, '#05070B')
  ctx.fillStyle = innerBg
  ctx.fill()
  ctx.restore()

  // Subtle Volumetric Light Beam cascading from apex lantern down onto the quote!
  const lampY = archTopY + (isStory ? 148 : isLandscape ? 78 : 112)
  ctx.save()
  drawArchPath(6)
  ctx.closePath()
  ctx.clip()

  ctx.globalCompositeOperation = 'screen'
  // Wide soft volumetric cone
  const beamWTop = isLandscape ? 32 : 42
  const beamWBot = width * (isLandscape ? 0.56 : 0.72)
  const beamGrad = ctx.createLinearGradient(cx, lampY, cx, archBottomY)
  beamGrad.addColorStop(0, `${accentHex}70`)
  beamGrad.addColorStop(0.18, `${accentHex}34`)
  beamGrad.addColorStop(0.55, `${accentHex}16`)
  beamGrad.addColorStop(0.88, `${accentHex}05`)
  beamGrad.addColorStop(1, 'rgba(0,0,0,0)')

  ctx.fillStyle = beamGrad
  ctx.beginPath()
  ctx.moveTo(cx - beamWTop, lampY)
  ctx.lineTo(cx + beamWTop, lampY)
  ctx.lineTo(cx + beamWBot / 2, archBottomY)
  ctx.lineTo(cx - beamWBot / 2, archBottomY)
  ctx.closePath()
  ctx.fill()

  // Secondary narrower sharp sunbeam shafts
  for (const spread of [-0.14, 0, 0.14]) {
    const shaftGrad = ctx.createLinearGradient(cx, lampY, cx + width * spread, archBottomY * 0.92)
    shaftGrad.addColorStop(0, 'rgba(255, 245, 214, 0.24)')
    shaftGrad.addColorStop(0.45, `${accentHex}12`)
    shaftGrad.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = shaftGrad
    ctx.beginPath()
    ctx.moveTo(cx - 10, lampY)
    ctx.lineTo(cx + 10, lampY)
    ctx.lineTo(cx + width * spread + 78, archBottomY)
    ctx.lineTo(cx + width * spread - 78, archBottomY)
    ctx.closePath()
    ctx.fill()
  }

  // Atmospheric golden dust motes floating inside the light beam
  const rand = createRng(9901)
  ctx.fillStyle = '#FFF5D6'
  for (let i = 0; i < 48; i++) {
    const t = rand()
    const py = lampY + t * (archBottomY - lampY) * 0.85
    const maxSpread = beamWTop + t * (beamWBot * 0.45)
    const px = cx + (rand() * 2 - 1) * maxSpread
    const r = rand() > 0.8 ? 2.4 : 1.15 + rand() * 0.8
    ctx.globalAlpha = (1 - t * 0.65) * (0.18 + rand() * 0.42)
    ctx.beginPath()
    ctx.arc(px, py, r, 0, Math.PI * 2)
    ctx.fill()
  }

  // Glowing aura directly around hanging lantern
  const lampHalo = ctx.createRadialGradient(cx, lampY, 6, cx, lampY, isLandscape ? 115 : 175)
  lampHalo.addColorStop(0, 'rgba(255, 246, 218, 0.82)')
  lampHalo.addColorStop(0.24, `${accentHex}66`)
  lampHalo.addColorStop(0.6, `${accentHex}1A`)
  lampHalo.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = lampHalo
  ctx.fillRect(0, 0, width, height)
  ctx.restore()

  // Multi-tiered crisp architectural Mihrab Arch moldings
  ctx.save()
  ctx.strokeStyle = accentHex
  // Outer thick molding
  ctx.globalAlpha = 0.62
  ctx.lineWidth = 2.6
  drawArchPath(0)
  ctx.stroke()
  // Inner recessed fine molding
  ctx.globalAlpha = 0.28
  ctx.lineWidth = 1.2
  drawArchPath(18)
  ctx.stroke()
  // Delicate beaded outer highlight arch
  ctx.globalAlpha = 0.22
  ctx.lineWidth = 1
  ctx.setLineDash([4, 10])
  drawArchPath(-14)
  ctx.stroke()
  ctx.setLineDash([])

  // Apex finial diamond
  ctx.globalAlpha = 0.85
  ctx.fillStyle = accentHex
  ctx.beginPath()
  ctx.moveTo(cx, archTopY - 22)
  ctx.lineTo(cx + 6, archTopY - 12)
  ctx.lineTo(cx, archTopY - 2)
  ctx.lineTo(cx - 6, archTopY - 12)
  ctx.closePath()
  ctx.fill()

  // Hanging lantern chain + glowing Mishkah silhouette
  ctx.strokeStyle = accentHex
  ctx.globalAlpha = 0.72
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.moveTo(cx, archTopY)
  ctx.lineTo(cx, lampY - 20)
  ctx.stroke()

  // Lantern dome & glass body
  ctx.fillStyle = accentHex
  ctx.globalAlpha = 0.92
  ctx.beginPath()
  ctx.moveTo(cx, lampY - 20)
  ctx.quadraticCurveTo(cx + 12, lampY - 12, cx + 11, lampY - 4)
  ctx.lineTo(cx - 11, lampY - 4)
  ctx.quadraticCurveTo(cx - 12, lampY - 12, cx, lampY - 20)
  ctx.fill()

  ctx.fillStyle = '#FFF6D8'
  ctx.beginPath()
  ctx.arc(cx, lampY + 4, isLandscape ? 8 : 10, 0, Math.PI * 2)
  ctx.fill()

  // Base marble horizon line underneath the arch
  ctx.strokeStyle = accentHex
  ctx.globalAlpha = 0.38
  ctx.lineWidth = 1.8
  ctx.beginPath()
  ctx.moveTo(leftX - 28, archBottomY)
  ctx.lineTo(rightX + 28, archBottomY)
  ctx.stroke()

  // Subtle floor reflection shimmer
  const floorGlow = ctx.createRadialGradient(cx, archBottomY, 8, cx, archBottomY, width * 0.34)
  floorGlow.addColorStop(0, `${accentHex}2A`)
  floorGlow.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = floorGlow
  ctx.fillRect(0, archBottomY - 40, width, 90)
  ctx.restore()
}

/* =========================================================
   Template 2: «المخطوطة المذهّبة» — Arabesque SVG-precision corners
   ========================================================= */

function drawArabesqueCorner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sx: 1 | -1,
  sy: 1 | -1,
  size: number,
  goldHex: string,
  cutoutColor: string
): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(sx, sy)
  const sc = size / 100
  ctx.scale(sc, sc)

  // Translucent gilded corner spandrel wash
  const fillPath = new Path2D(
    'M 0 0 L 92 0 C 70 14, 52 24, 38 38 C 24 52, 14 70, 0 92 Z'
  )
  ctx.fillStyle = `${goldHex}1C`
  ctx.fill(fillPath)

  // Intricate SVG-style arabesque curves
  ctx.strokeStyle = goldHex
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  ctx.lineWidth = 2.6
  ctx.stroke(new Path2D('M 0 96 L 0 0 L 96 0'))

  ctx.lineWidth = 1.9
  ctx.stroke(new Path2D('M 8 88 C 12 58, 30 30, 88 8'))
  ctx.stroke(new Path2D('M 14 14 L 14 66 C 24 54, 34 42, 42 34 C 50 26, 62 18, 66 14 Z'))

  // Symmetrical arabesque petal curls
  ctx.lineWidth = 1.65
  ctx.stroke(
    new Path2D(
      'M 22 48 C 30 46, 36 40, 36 32 C 36 24, 28 22, 24 28 C 21 33, 25 38, 30 36'
    )
  )
  ctx.stroke(
    new Path2D(
      'M 48 22 C 46 30, 40 36, 32 36 C 24 36, 22 28, 28 24 C 33 21, 38 25, 36 30'
    )
  )
  // Small teardrop finial leaves
  ctx.fillStyle = goldHex
  ctx.fill(new Path2D('M 76 12 C 84 8, 92 10, 96 14 C 90 18, 82 18, 76 12 Z'))
  ctx.fill(new Path2D('M 12 76 C 8 84, 10 92, 14 96 C 18 90, 18 82, 12 76 Z'))

  // 8-point rosette medallion at the corner vertex
  ctx.save()
  ctx.translate(14, 14)
  ctx.fillStyle = cutoutColor
  ctx.beginPath()
  ctx.arc(0, 0, 11.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = goldHex
  ctx.lineWidth = 1.7
  ctx.strokeRect(-7.5, -7.5, 15, 15)
  ctx.rotate(Math.PI / 4)
  ctx.strokeRect(-7.5, -7.5, 15, 15)
  ctx.fillStyle = goldHex
  ctx.beginPath()
  ctx.arc(0, 0, 2.8, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  ctx.restore()
}

export function drawOrnateArabesqueDivider(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfWidth: number,
  goldHex: string
): void {
  ctx.save()
  ctx.strokeStyle = goldHex
  ctx.fillStyle = goldHex
  ctx.globalAlpha = 0.72

  // Tapered horizontal wing lines
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(cx - halfWidth, cy)
  ctx.lineTo(cx - 26, cy)
  ctx.moveTo(cx + 26, cy)
  ctx.lineTo(cx + halfWidth, cy)
  ctx.stroke()

  // Tiny wing diamond finials
  for (const s of [-1, 1]) {
    const ex = cx + s * halfWidth
    ctx.beginPath()
    ctx.moveTo(ex, cy - 4)
    ctx.lineTo(ex + s * 6, cy)
    ctx.lineTo(ex, cy + 4)
    ctx.lineTo(ex - s * 4, cy)
    ctx.closePath()
    ctx.fill()

    // Scroll dot beside center emblem
    ctx.beginPath()
    ctx.arc(cx + s * 34, cy, 2.2, 0, Math.PI * 2)
    ctx.fill()
  }

  // Center lotus/diamond rosette
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(cx, cy - 11)
  ctx.quadraticCurveTo(cx + 8, cy - 4, cx + 18, cy)
  ctx.quadraticCurveTo(cx + 8, cy + 4, cx, cy + 11)
  ctx.quadraticCurveTo(cx - 8, cy + 4, cx - 18, cy)
  ctx.quadraticCurveTo(cx - 8, cy - 4, cx, cy - 11)
  ctx.closePath()
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(cx, cy, 3.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

export function drawManuscriptArtwork(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  goldHex: string,
  isStory: boolean,
  isLandscape: boolean,
  hasCustomBg: boolean
): void {
  const cutoutColor = hasCustomBg ? '#1D1812' : '#F3E5CA'
  if (!hasCustomBg) {
    // Rich tea-stained warm antique manuscript parchment
    const pGrad = ctx.createLinearGradient(0, 0, width, height)
    pGrad.addColorStop(0, '#FBF3E2')
    pGrad.addColorStop(0.48, '#F2E3C6')
    pGrad.addColorStop(1, '#E3CCA1')
    ctx.fillStyle = pGrad
    ctx.fillRect(0, 0, width, height)

    // Warm organic aged patina around outer perimeter
    const patina = ctx.createRadialGradient(
      width * 0.5,
      height * 0.48,
      Math.min(width, height) * 0.24,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72
    )
    patina.addColorStop(0, 'rgba(255, 252, 244, 0.28)')
    patina.addColorStop(0.68, 'rgba(165, 120, 62, 0.08)')
    patina.addColorStop(1, 'rgba(104, 68, 28, 0.26)')
    ctx.fillStyle = patina
    ctx.fillRect(0, 0, width, height)

    // Subtle built-in cotton parchment grain
    drawTextureOverlay(ctx, width, height, 'cotton', 48, true)
  }

  const pad = isStory ? 62 : isLandscape ? 42 : 52
  const inner = pad + 18
  const cornerSize = isLandscape ? 92 : isStory ? 122 : 112

  ctx.save()
  ctx.strokeStyle = goldHex
  // Outer thick gold frame
  ctx.globalAlpha = 0.68
  ctx.lineWidth = 2.8
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2)
  // Micro-beaded intermediate dashed rule
  ctx.globalAlpha = 0.36
  ctx.lineWidth = 1.2
  ctx.setLineDash([2.5, 6.5])
  ctx.strokeRect(pad + 9, pad + 9, width - (pad + 9) * 2, height - (pad + 9) * 2)
  ctx.setLineDash([])
  // Inner crisp hairline
  ctx.globalAlpha = 0.48
  ctx.lineWidth = 1.4
  ctx.strokeRect(inner, inner, width - inner * 2, height - inner * 2)

  // Four SVG-precision arabesque corners
  ctx.globalAlpha = 0.85
  drawArabesqueCorner(ctx, inner, inner, 1, 1, cornerSize, goldHex, cutoutColor)
  drawArabesqueCorner(ctx, width - inner, inner, -1, 1, cornerSize, goldHex, cutoutColor)
  drawArabesqueCorner(ctx, inner, height - inner, 1, -1, cornerSize, goldHex, cutoutColor)
  drawArabesqueCorner(ctx, width - inner, height - inner, -1, -1, cornerSize, goldHex, cutoutColor)

  // Top & bottom subtle center palmette diamonds
  const topOrnY = isStory ? 168 : isLandscape ? 98 : 136
  drawOrnateArabesqueDivider(ctx, width / 2, topOrnY, isLandscape ? 72 : 92, goldHex)
  ctx.restore()
}

/* =========================================================
   Template 3: «التخطيط التحريري / غلاف كتاب» — Asymmetric Editorial
   ========================================================= */

function pickWatermarkGlyph(quote: string): string {
  const cleaned = quote.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\s«»"'،.؟!:()[\]{}-]/g, '')
  const match = cleaned.match(/[\u0621-\u064A]/)
  return match ? match[0] : 'م'
}

export function drawEditorialArtwork(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  quote: string,
  accentHex: string,
  isLight: boolean,
  isStory: boolean,
  isLandscape: boolean,
  hasCustomBg: boolean
): void {
  if (!hasCustomBg) {
    // Bold gallery-grade deep espresso/charcoal book cover canvas
    const bg = ctx.createLinearGradient(0, 0, width, height)
    bg.addColorStop(0, '#141312')
    bg.addColorStop(0.55, '#0D0C0C')
    bg.addColorStop(1, '#080707')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)

    // Subtle warm gallery rim wash from top-right
    const wash = ctx.createRadialGradient(width * 0.88, height * 0.14, 10, width * 0.88, height * 0.14, width * 0.8)
    wash.addColorStop(0, `${accentHex}22`)
    wash.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = wash
    ctx.fillRect(0, 0, width, height)
  }

  // Giant artistic calligraphic watermark letter asymmetrically placed in the background
  const glyph = pickWatermarkGlyph(quote)
  ctx.save()
  const wmSize = isStory ? 960 : isLandscape ? 620 : 820
  ctx.translate(width * 0.22, height * 0.56)
  ctx.rotate(-0.08)
  ctx.font = `700 ${wmSize}px "Amiri", "Aref Ruqaa", serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = isLight ? '#241C14' : accentHex
  ctx.globalAlpha = isLight ? 0.055 : 0.075
  ctx.fillText(glyph, 0, 0)
  ctx.restore()

  // Crisp Swiss/Arabic book-cover asymmetric hairline grid
  const padX = isStory ? 84 : isLandscape ? 88 : 82
  const topLineY = isStory ? 175 : isLandscape ? 92 : 126
  const botLineY = isStory ? height - 195 : isLandscape ? height - 102 : height - 138
  const accentBarX = width - padX

  ctx.save()
  // Vertical spine editorial margin rule on the right (RTL anchor!)
  ctx.strokeStyle = isLight ? 'rgba(36, 28, 20, 0.20)' : 'rgba(244, 238, 227, 0.16)'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(accentBarX, topLineY - 24)
  ctx.lineTo(accentBarX, botLineY + 24)
  ctx.stroke()

  // Bold small vertical accent ribbon mark beside upper right
  ctx.fillStyle = accentHex
  ctx.globalAlpha = 0.92
  ctx.fillRect(accentBarX - 3, topLineY, 6, isLandscape ? 58 : 88)

  // Razor-thin top & bottom organizing rules
  ctx.strokeStyle = isLight ? 'rgba(36, 28, 20, 0.22)' : 'rgba(244, 238, 227, 0.18)'
  ctx.globalAlpha = 1
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(padX, topLineY)
  ctx.lineTo(accentBarX - 24, topLineY)
  ctx.moveTo(padX, botLineY)
  ctx.lineTo(accentBarX - 24, botLineY)
  ctx.stroke()

  // Subtle architectural registration crosshairs at rule intersections
  ctx.strokeStyle = accentHex
  ctx.globalAlpha = 0.65
  ctx.lineWidth = 1.3
  for (const [cx, cy] of [
    [padX, topLineY],
    [padX, botLineY],
  ]) {
    ctx.beginPath()
    ctx.moveTo(cx - 8, cy)
    ctx.lineTo(cx + 8, cy)
    ctx.moveTo(cx, cy - 8)
    ctx.lineTo(cx, cy + 8)
    ctx.stroke()
  }
  ctx.restore()
}

/* =========================================================
   Template 4: «الهلال والكسوف» — Eclipse Halo & Deep Starry Sky
   ========================================================= */

export function drawEclipseArtwork(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentHex: string,
  isStory: boolean,
  isLandscape: boolean,
  hasCustomBg: boolean
): void {
  if (!hasCustomBg) {
    // Deep velvet cosmic sky
    const sky = ctx.createRadialGradient(
      width * 0.5,
      height * 0.46,
      20,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.8
    )
    sky.addColorStop(0, '#0E1C36')
    sky.addColorStop(0.5, '#060C1A')
    sky.addColorStop(1, '#02040A')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, width, height)

    // Subtle cosmic nebula streaks
    const neb1 = ctx.createRadialGradient(width * 0.22, height * 0.2, 10, width * 0.22, height * 0.2, width * 0.55)
    neb1.addColorStop(0, 'rgba(72, 122, 204, 0.14)')
    neb1.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = neb1
    ctx.fillRect(0, 0, width, height)

    const neb2 = ctx.createRadialGradient(width * 0.82, height * 0.78, 10, width * 0.82, height * 0.78, width * 0.5)
    neb2.addColorStop(0, 'rgba(130, 96, 178, 0.10)')
    neb2.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = neb2
    ctx.fillRect(0, 0, width, height)
  }

  // Varied-luminance deep starfield (155 stars with occasional 4-point diffraction spikes)
  const rand = createRng(6263)
  ctx.save()
  for (let i = 0; i < 155; i++) {
    const x = rand() * width
    const y = rand() * height
    const m = rand()
    const r = m > 0.94 ? 2.6 : m > 0.72 ? 1.55 : 0.85
    ctx.fillStyle = m > 0.85 ? '#FFF3D4' : m > 0.55 ? '#D8E7FF' : '#FFFFFF'
    ctx.globalAlpha = 0.12 + rand() * 0.55
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()

    if (m > 0.94) {
      ctx.globalAlpha = 0.35
      ctx.fillRect(x - 10, y - 0.6, 20, 1.2)
      ctx.fillRect(x - 0.6, y - 10, 1.2, 20)
    }
  }
  ctx.restore()

  // Center Eclipse / Luminous Crescent Ring directly behind the quote!
  const cx = width / 2
  const cy = height * 0.48
  const eclipseR = isStory ? 330 : isLandscape ? 235 : 310

  ctx.save()
  // Soft outer corona aura
  const corona = ctx.createRadialGradient(cx, cy, eclipseR * 0.72, cx, cy, eclipseR * 1.95)
  corona.addColorStop(0, `${accentHex}54`)
  corona.addColorStop(0.28, `${accentHex}24`)
  corona.addColorStop(0.62, 'rgba(110, 160, 230, 0.08)')
  corona.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = corona
  ctx.fillRect(0, 0, width, height)

  // Delicate outer astronomical orbit ring with tiny star nodes
  ctx.strokeStyle = accentHex
  ctx.globalAlpha = 0.22
  ctx.lineWidth = 1
  ctx.setLineDash([3, 12])
  ctx.beginPath()
  ctx.arc(cx, cy, eclipseR * 1.26, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])

  ctx.globalAlpha = 0.68
  ctx.fillStyle = accentHex
  for (const ang of [-Math.PI * 0.72, Math.PI * 0.22]) {
    const nx = cx + Math.cos(ang) * eclipseR * 1.26
    const ny = cy + Math.sin(ang) * eclipseR * 1.26
    ctx.beginPath()
    ctx.arc(nx, ny, 3.8, 0, Math.PI * 2)
    ctx.fill()
  }

  // Razor-thin glowing crescent rim (offset luminous sphere peeking around dark shadow)
  const litX = cx + 10
  const litY = cy - 12
  const rimGlow = ctx.createRadialGradient(litX, litY, eclipseR * 0.9, litX, litY, eclipseR * 1.07)
  rimGlow.addColorStop(0, '#FFF8DF')
  rimGlow.addColorStop(0.35, accentHex)
  rimGlow.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.globalAlpha = 0.95
  ctx.fillStyle = rimGlow
  ctx.beginPath()
  ctx.arc(litX, litY, eclipseR * 1.04, 0, Math.PI * 2)
  ctx.fill()

  // Dark velvety eclipse core disk behind the text (makes Arabic text razor-readable!)
  const core = ctx.createRadialGradient(cx, cy, eclipseR * 0.2, cx, cy, eclipseR * 1.01)
  core.addColorStop(0, '#070D1B')
  core.addColorStop(0.84, '#040812')
  core.addColorStop(1, '#02040A')
  ctx.globalAlpha = 0.94
  ctx.fillStyle = core
  ctx.beginPath()
  ctx.arc(cx, cy, eclipseR * 0.995, 0, Math.PI * 2)
  ctx.fill()

  // Bright diamond-ring flare on the upper-right crescent arc
  const dx = litX + Math.cos(-Math.PI * 0.25) * eclipseR
  const dy = litY + Math.sin(-Math.PI * 0.25) * eclipseR
  const flare = ctx.createRadialGradient(dx, dy, 2, dx, dy, 74)
  flare.addColorStop(0, 'rgba(255, 252, 236, 0.96)')
  flare.addColorStop(0.22, `${accentHex}AA`)
  flare.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.globalAlpha = 0.9
  ctx.fillStyle = flare
  ctx.beginPath()
  ctx.arc(dx, dy, 74, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/* =========================================================
   Template 5: «الزخرفة الأندلسية» — Radial-Fading Girih Lattice
   ========================================================= */

function getAndalusianLattice(width: number, height: number, accentHex: string): HTMLCanvasElement {
  const key = `${width}x${height}-${accentHex}`
  const existing = latticeCache.get(key)
  if (existing) return existing

  const c = createOffscreen(width, height)
  const ctx = c.getContext('2d')!
  const step = 128

  ctx.strokeStyle = accentHex
  ctx.lineWidth = 1.35

  // Draw interlocking 8-point Girih star & octagon strapwork
  for (let row = -1; row <= Math.ceil(height / step) + 1; row++) {
    for (let col = -1; col <= Math.ceil(width / step) + 1; col++) {
      const cx = col * step + (row % 2 === 0 ? 0 : step / 2)
      const cy = row * step
      const r = step * 0.42

      // 8-point star formed by two rotated squares
      ctx.globalAlpha = 0.52
      for (const rot of [0, Math.PI / 4]) {
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(rot)
        ctx.strokeRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44)
        ctx.restore()
      }

      // Outer 16-segment petal ring
      ctx.globalAlpha = 0.34
      ctx.beginPath()
      const pts = 8
      for (let i = 0; i <= pts * 2; i++) {
        const a = (i * Math.PI) / pts
        const rr = i % 2 === 0 ? r * 1.08 : r * 0.78
        const px = cx + Math.cos(a) * rr
        const py = cy + Math.sin(a) * rr
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.stroke()

      // Inner crisp rosette dot
      ctx.fillStyle = accentHex
      ctx.globalAlpha = 0.42
      ctx.beginPath()
      ctx.arc(cx, cy, 3.2, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Soft radial fade out toward edges AND slightly softened right behind center text
  ctx.globalCompositeOperation = 'destination-in'
  ctx.globalAlpha = 1
  const mask = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    Math.min(width, height) * 0.14,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.62
  )
  mask.addColorStop(0, 'rgba(0,0,0,0.22)')
  mask.addColorStop(0.38, 'rgba(0,0,0,0.82)')
  mask.addColorStop(0.76, 'rgba(0,0,0,0.34)')
  mask.addColorStop(1, 'rgba(0,0,0,0.03)')
  ctx.fillStyle = mask
  ctx.fillRect(0, 0, width, height)

  latticeCache.set(key, c)
  return c
}

export function drawAndalusianArtwork(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentHex: string,
  gradStart: string,
  gradMid: string,
  gradEnd: string,
  isStory: boolean,
  isLandscape: boolean,
  hasCustomBg: boolean
): void {
  if (!hasCustomBg) {
    const bg = ctx.createLinearGradient(0, 0, width, height)
    bg.addColorStop(0, gradStart)
    bg.addColorStop(0.52, gradMid)
    bg.addColorStop(1, gradEnd)
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)
  }

  // Center warm glow underneath the text
  ctx.save()
  const glow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    18,
    width * 0.5,
    height * 0.48,
    Math.max(width, height) * 0.52
  )
  glow.addColorStop(0, `${accentHex}34`)
  glow.addColorStop(0.55, `${accentHex}0E`)
  glow.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)
  ctx.restore()

  // Procedural Girih lattice masked cleanly
  const lattice = getAndalusianLattice(width, height, accentHex)
  ctx.save()
  ctx.globalAlpha = 0.62
  ctx.drawImage(lattice, 0, 0)
  ctx.restore()

  // Delicate architectural inner border
  const pad = isStory ? 66 : isLandscape ? 44 : 56
  ctx.save()
  ctx.strokeStyle = accentHex
  ctx.globalAlpha = 0.34
  ctx.lineWidth = 1.4
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2)
  ctx.globalAlpha = 0.65
  ctx.fillStyle = accentHex
  for (const [mx, my] of [
    [width / 2, pad],
    [width / 2, height - pad],
  ]) {
    ctx.beginPath()
    ctx.moveTo(mx, my - 6)
    ctx.lineTo(mx + 6, my)
    ctx.lineTo(mx, my + 6)
    ctx.lineTo(mx - 6, my)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

/* =========================================================
   Template 6: «البطاقة الزجاجية العائمة» — Aurora Mesh + True Blurred Glass
   ========================================================= */

export function drawAuroraGlassArtwork(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentHex: string,
  orb1: string,
  orb2: string,
  isStory: boolean,
  isLandscape: boolean,
  isLight: boolean,
  hasCustomBg: boolean
): void {
  // 1. Render vibrant mesh/aurora background (or preserve existing customBg photo already drawn on ctx)
  if (!hasCustomBg) {
    const base = ctx.createLinearGradient(0, 0, width, height)
    base.addColorStop(0, '#0C1726')
    base.addColorStop(0.5, '#0F1F28')
    base.addColorStop(1, '#1A1328')
    ctx.fillStyle = base
    ctx.fillRect(0, 0, width, height)

    // 4 overlapping luminous aurora orbs
    const orbs: Array<[number, number, number, string]> = [
      [width * 0.16, height * 0.18, width * 0.65, orb1],
      [width * 0.86, height * 0.82, width * 0.72, orb2],
      [width * 0.8, height * 0.2, width * 0.5, 'rgba(92, 168, 255, 0.30)'],
      [width * 0.24, height * 0.82, width * 0.54, `${accentHex}46`],
    ]
    for (const [ox, oy, or, color] of orbs) {
      const g = ctx.createRadialGradient(ox, oy, 10, ox, oy, or)
      g.addColorStop(0, color)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, width, height)
    }

    // Floating crisp accent bokeh rings partially peeking behind the frosted glass edges!
    ctx.save()
    ctx.fillStyle = accentHex
    ctx.globalAlpha = 0.22
    ctx.beginPath()
    ctx.arc(width * 0.14, height * 0.32, isLandscape ? 54 : 84, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#5EEAD4'
    ctx.globalAlpha = 0.18
    ctx.beginPath()
    ctx.arc(width * 0.86, height * 0.66, isLandscape ? 62 : 96, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  // 2. Capture the current canvas backdrop to produce genuine frosted-glass blur refraction!
  const gx = isStory ? 72 : isLandscape ? 92 : 78
  const gy = isStory ? 132 : isLandscape ? 56 : 84
  const gw = width - gx * 2
  const gh = height - gy * 2
  const gr = isLandscape ? 32 : 46

  const snap = createOffscreen(width, height)
  snap.getContext('2d')!.drawImage(ctx.canvas, 0, 0)

  // Deep realistic floating drop shadow beneath the glass panel
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.52)'
  ctx.shadowBlur = 64
  ctx.shadowOffsetY = 26
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)'
  ctx.beginPath()
  ctx.roundRect(gx, gy, gw, gh, gr)
  ctx.fill()
  ctx.restore()

  // Clipped frosted backdrop blur inside glass card
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(gx, gy, gw, gh, gr)
  ctx.clip()
  try {
    ctx.filter = 'blur(26px) saturate(1.28)'
  } catch {
    // Graceful fallback if browser doesn't support Canvas filter
  }
  ctx.drawImage(snap, 0, 0)
  ctx.filter = 'none'

  // Frosted specular milky wash
  const glassWash = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh)
  if (isLight) {
    glassWash.addColorStop(0, 'rgba(255, 255, 255, 0.62)')
    glassWash.addColorStop(0.5, 'rgba(255, 255, 255, 0.34)')
    glassWash.addColorStop(1, 'rgba(255, 255, 255, 0.42)')
  } else {
    glassWash.addColorStop(0, 'rgba(255, 255, 255, 0.16)')
    glassWash.addColorStop(0.45, 'rgba(18, 26, 36, 0.34)')
    glassWash.addColorStop(1, 'rgba(255, 255, 255, 0.06)')
  }
  ctx.fillStyle = glassWash
  ctx.fillRect(gx, gy, gw, gh)

  // Soft upper specular sheen diagonal reflection
  const sheen = ctx.createLinearGradient(gx, gy, gx + gw * 0.6, gy + gh * 0.45)
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.18)')
  sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.03)')
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = sheen
  ctx.fillRect(gx, gy, gw, gh)
  ctx.restore()

  // Crisp luminous rim border (bright top-right/left edge fading delicately)
  ctx.save()
  const rim = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh)
  rim.addColorStop(0, 'rgba(255, 255, 255, 0.52)')
  rim.addColorStop(0.35, 'rgba(255, 255, 255, 0.18)')
  rim.addColorStop(0.7, 'rgba(255, 255, 255, 0.08)')
  rim.addColorStop(1, `${accentHex}55`)
  ctx.strokeStyle = rim
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.roundRect(gx, gy, gw, gh, gr)
  ctx.stroke()
  ctx.restore()
}

/* =========================================================
   Template 7: «السينمائي الدرامي» — Spotlight + Vignette + Film Grain
   ========================================================= */

export function drawCinematicArtwork(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentHex: string,
  isStory: boolean,
  isLandscape: boolean,
  hasCustomBg: boolean
): void {
  if (!hasCustomBg) {
    // Rich matte cinema charcoal canvas
    const base = ctx.createLinearGradient(0, 0, 0, height)
    base.addColorStop(0, '#121318')
    base.addColorStop(0.52, '#0A0B0E')
    base.addColorStop(1, '#060608')
    ctx.fillStyle = base
    ctx.fillRect(0, 0, width, height)
  }

  // Dramatic theatrical top-down spotlight cone
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  const spotGrad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.06,
    24,
    width * 0.5,
    height * 0.36,
    Math.max(width, height) * 0.68
  )
  spotGrad.addColorStop(0, 'rgba(255, 248, 232, 0.28)')
  spotGrad.addColorStop(0.28, `${accentHex}20`)
  spotGrad.addColorStop(0.6, 'rgba(255, 244, 224, 0.05)')
  spotGrad.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = spotGrad
  ctx.fillRect(0, 0, width, height)

  // Floating cinema dust specks catching the spotlight
  const rand = createRng(3117)
  ctx.fillStyle = '#FFF5DF'
  for (let i = 0; i < 42; i++) {
    const px = width * (0.18 + rand() * 0.64)
    const py = height * (0.06 + rand() * 0.72)
    ctx.globalAlpha = 0.08 + rand() * 0.25
    ctx.beginPath()
    ctx.arc(px, py, rand() * 1.9 + 0.6, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()

  // Deep theatrical vignette hugging all borders
  ctx.save()
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    Math.min(width, height) * 0.22,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.74
  )
  vig.addColorStop(0, 'rgba(0,0,0,0)')
  vig.addColorStop(0.68, 'rgba(0,0,0,0.34)')
  vig.addColorStop(1, 'rgba(0,0,0,0.78)')
  ctx.fillStyle = vig
  ctx.fillRect(0, 0, width, height)
  ctx.restore()

  // Subtle organic silver-halide film grain baked into cinematic mood
  if (!hasCustomBg) {
    drawTextureOverlay(ctx, width, height, 'grain', 46, false)
  }

  // Ultra-refined gallery exhibition perimeter hairline frame + corner tick marks
  const pad = isStory ? 58 : isLandscape ? 38 : 48
  ctx.save()
  ctx.strokeStyle = 'rgba(244, 238, 227, 0.24)'
  ctx.lineWidth = 1.2
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2)

  ctx.strokeStyle = accentHex
  ctx.globalAlpha = 0.68
  ctx.lineWidth = 2
  const tick = 22
  for (const [x, y, sx, sy] of [
    [pad, pad, 1, 1],
    [width - pad, pad, -1, 1],
    [pad, height - pad, 1, -1],
    [width - pad, height - pad, -1, -1],
  ] as const) {
    ctx.beginPath()
    ctx.moveTo(x + sx * tick, y)
    ctx.lineTo(x, y)
    ctx.lineTo(x, y + sy * tick)
    ctx.stroke()
  }
  ctx.restore()
}

/* =========================================================
   Template 8: «الرخام والحبر» — Veined Marble + Crisp Gold Hairline
   ========================================================= */

export function drawMarbleArtwork(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  variant: QuoteMarbleVariant,
  goldHex: string,
  isStory: boolean,
  isLandscape: boolean,
  hasCustomBg: boolean
): void {
  if (!hasCustomBg) {
    drawProceduralMarble(ctx, width, height, variant, goldHex)
  }

  const isLight = variant === 'light'
  const pad = isStory ? 68 : isLandscape ? 46 : 58

  ctx.save()
  // Crisp minimalist luxury hairline frame
  ctx.strokeStyle = goldHex
  ctx.globalAlpha = isLight ? 0.45 : 0.42
  ctx.lineWidth = 1.4
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2)

  // Fine gold architectural bar above the quote
  const topBarY = isStory ? 220 : isLandscape ? 112 : 168
  ctx.globalAlpha = 0.85
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.moveTo(width / 2 - 42, topBarY)
  ctx.lineTo(width / 2 + 42, topBarY)
  ctx.stroke()
  ctx.fillStyle = goldHex
  ctx.beginPath()
  ctx.moveTo(width / 2, topBarY - 5)
  ctx.lineTo(width / 2 + 5, topBarY)
  ctx.lineTo(width / 2, topBarY + 5)
  ctx.lineTo(width / 2 - 5, topBarY)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

/* =========================================================
   Shared Islamic Rosette & Concentric Arc Helpers
   ========================================================= */

export function drawIslamicRosetteMedallion(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  strokeColor: string,
  alpha = 0.16,
  points = 12
): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.strokeStyle = strokeColor
  ctx.globalAlpha = alpha
  ctx.lineWidth = 1.5

  // Outer double circle
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0, 0, radius * 0.92, 0, Math.PI * 2)
  ctx.stroke()

  // Interlaced star polygon
  ctx.beginPath()
  const total = points * 2
  for (let i = 0; i <= total; i++) {
    const a = (i * Math.PI * 2) / total
    const r = i % 2 === 0 ? radius * 0.88 : radius * 0.56
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()

  // Inner petal circles
  ctx.globalAlpha = alpha * 0.72
  ctx.beginPath()
  ctx.arc(0, 0, radius * 0.54, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  for (let i = 0; i < points; i++) {
    const a = (i * Math.PI * 2) / points
    const px = Math.cos(a) * radius * 0.72
    const py = Math.sin(a) * radius * 0.72
    ctx.moveTo(Math.cos(a) * radius * 0.36, Math.sin(a) * radius * 0.36)
    ctx.lineTo(px, py)
  }
  ctx.stroke()
  ctx.restore()
}

/* =========================================================
   Template 9: «كحلي ملكي» — Royal Navy & Astrolabe Gold/Silver Rings
   ========================================================= */

export function drawRoyalNavyArtwork(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentHex: string,
  isStory: boolean,
  isLandscape: boolean,
  hasCustomBg: boolean
): void {
  if (!hasCustomBg) {
    const bg = ctx.createRadialGradient(
      width * 0.5,
      height * 0.32,
      24,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.82
    )
    bg.addColorStop(0, '#183464')
    bg.addColorStop(0.5, '#0C1D3B')
    bg.addColorStop(1, '#050C1A')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)

    const shimmer = ctx.createRadialGradient(
      width * 0.78,
      height * 0.14,
      10,
      width * 0.78,
      height * 0.14,
      width * 0.52
    )
    shimmer.addColorStop(0, 'rgba(130, 182, 255, 0.16)')
    shimmer.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = shimmer
    ctx.fillRect(0, 0, width, height)
  }

  // Subtle astrolabe concentric rings behind text
  const cx = width / 2
  const cy = height * 0.46
  const baseR = Math.min(width, height) * (isLandscape ? 0.46 : 0.38)
  ctx.save()
  ctx.strokeStyle = accentHex
  ctx.globalAlpha = 0.16
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.arc(cx, cy, baseR, 0, Math.PI * 2)
  ctx.stroke()

  ctx.globalAlpha = 0.11
  ctx.setLineDash([5, 11])
  ctx.beginPath()
  ctx.arc(cx, cy, baseR * 1.18, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])

  // Degree tick marks on upper hemisphere
  ctx.globalAlpha = 0.28
  ctx.lineWidth = 1.2
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI * 2) / 24
    const inner = baseR * (i % 3 === 0 ? 0.94 : 0.97)
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner)
    ctx.lineTo(cx + Math.cos(a) * baseR, cy + Math.sin(a) * baseR)
    ctx.stroke()
  }
  ctx.restore()

  // Crisp royal double border with diamond corner accents
  const pad = isStory ? 62 : isLandscape ? 42 : 52
  ctx.save()
  ctx.strokeStyle = accentHex
  ctx.globalAlpha = 0.56
  ctx.lineWidth = 2.2
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2)
  ctx.globalAlpha = 0.22
  ctx.lineWidth = 1.1
  ctx.strokeRect(pad + 13, pad + 13, width - (pad + 13) * 2, height - (pad + 13) * 2)

  ctx.fillStyle = accentHex
  ctx.globalAlpha = 0.85
  for (const [x, y] of [
    [pad, pad],
    [width - pad, pad],
    [pad, height - pad],
    [width - pad, height - pad],
  ]) {
    ctx.beginPath()
    ctx.moveTo(x, y - 7)
    ctx.lineTo(x + 7, y)
    ctx.lineTo(x, y + 7)
    ctx.lineTo(x - 7, y)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

/* =========================================================
   Template 10: «فحمي عصري» — Matte Charcoal Minimalist Architecture
   ========================================================= */

export function drawMatteCharcoalArtwork(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentHex: string,
  isStory: boolean,
  isLandscape: boolean,
  hasCustomBg: boolean
): void {
  if (!hasCustomBg) {
    const bg = ctx.createLinearGradient(0, 0, width, height)
    bg.addColorStop(0, '#24272E')
    bg.addColorStop(0.55, '#191B20')
    bg.addColorStop(1, '#101216')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)

    const soft = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      20,
      width * 0.5,
      height * 0.44,
      Math.max(width, height) * 0.65
    )
    soft.addColorStop(0, 'rgba(255, 250, 236, 0.08)')
    soft.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = soft
    ctx.fillRect(0, 0, width, height)

    drawTextureOverlay(ctx, width, height, 'grain', 24, false)
  }

  // Ultra-clean minimalist corner brackets + centered short gold bar
  const pad = isStory ? 66 : isLandscape ? 46 : 56
  const arm = isLandscape ? 44 : 58
  ctx.save()
  ctx.strokeStyle = 'rgba(244, 238, 227, 0.14)'
  ctx.lineWidth = 1.2
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2)

  ctx.strokeStyle = accentHex
  ctx.globalAlpha = 0.88
  ctx.lineWidth = 3
  for (const [x, y, sx, sy] of [
    [pad, pad, 1, 1],
    [width - pad, pad, -1, 1],
    [pad, height - pad, 1, -1],
    [width - pad, height - pad, -1, -1],
  ] as const) {
    ctx.beginPath()
    ctx.moveTo(x + sx * arm, y)
    ctx.lineTo(x, y)
    ctx.lineTo(x, y + sy * arm)
    ctx.stroke()
  }

  const ruleY = isStory ? 198 : isLandscape ? 98 : 148
  ctx.lineWidth = 2.8
  ctx.beginPath()
  ctx.moveTo(width / 2 - 46, ruleY)
  ctx.lineTo(width / 2 + 46, ruleY)
  ctx.stroke()
  ctx.restore()
}

/* =========================================================
   Template 11: «تدرج الفجر» — Calm Dawn Horizon Gradient
   ========================================================= */

export function drawDawnGradientArtwork(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentHex: string,
  isStory: boolean,
  isLandscape: boolean,
  hasCustomBg: boolean
): void {
  if (!hasCustomBg) {
    const sky = ctx.createLinearGradient(0, 0, width * 0.25, height)
    sky.addColorStop(0, '#161C38')
    sky.addColorStop(0.42, '#34274A')
    sky.addColorStop(0.76, '#6E3E4E')
    sky.addColorStop(1, '#B36E59')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, width, height)

    const sunGlow = ctx.createRadialGradient(
      width * 0.5,
      height * 0.92,
      20,
      width * 0.5,
      height * 0.86,
      Math.max(width, height) * 0.62
    )
    sunGlow.addColorStop(0, 'rgba(255, 214, 158, 0.36)')
    sunGlow.addColorStop(0.45, 'rgba(232, 148, 128, 0.14)')
    sunGlow.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = sunGlow
    ctx.fillRect(0, 0, width, height)

    // Delicate twilight stars near upper sky only
    const rand = createRng(3319)
    ctx.fillStyle = '#FFF4DE'
    for (let i = 0; i < 60; i++) {
      const sy = rand() * height * 0.48
      ctx.globalAlpha = (1 - sy / (height * 0.48)) * (0.18 + rand() * 0.45)
      ctx.beginPath()
      ctx.arc(rand() * width, sy, rand() > 0.85 ? 1.9 : 1.0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  // Serene curved horizon arc and slim rounded frame
  const pad = isStory ? 62 : isLandscape ? 42 : 52
  const r = isLandscape ? 28 : 42
  ctx.save()
  ctx.strokeStyle = 'rgba(255, 238, 214, 0.34)'
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.roundRect(pad, pad, width - pad * 2, height - pad * 2, r)
  ctx.stroke()

  ctx.strokeStyle = accentHex
  ctx.globalAlpha = 0.24
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.arc(width / 2, height * 1.18, Math.max(width, height) * 0.56, Math.PI * 1.15, Math.PI * 1.85)
  ctx.stroke()
  ctx.restore()
}

/* =========================================================
   Template 12: «طيني دافئ» — Warm Earthy Terracotta & Moroccan Arch
   ========================================================= */

export function drawTerracottaEarthArtwork(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentHex: string,
  isStory: boolean,
  isLandscape: boolean,
  hasCustomBg: boolean
): void {
  if (!hasCustomBg) {
    const bg = ctx.createLinearGradient(0, 0, width, height)
    bg.addColorStop(0, '#4E2A20')
    bg.addColorStop(0.5, '#331B16')
    bg.addColorStop(1, '#1C0F0D')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)

    const glow = ctx.createRadialGradient(
      width * 0.5,
      height * 0.28,
      20,
      width * 0.5,
      height * 0.42,
      Math.max(width, height) * 0.65
    )
    glow.addColorStop(0, 'rgba(229, 152, 98, 0.28)')
    glow.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, width, height)

    drawTextureOverlay(ctx, width, height, 'cotton', 28, false)
  }

  // Soft Moroccan keyhole arch outline
  const pad = isStory ? 62 : isLandscape ? 42 : 52
  const cx = width / 2
  const archTop = pad + 20
  const archBot = height - pad
  const left = pad + 20
  const right = width - pad - 20
  const springY = archTop + (isLandscape ? 115 : isStory ? 240 : 165)

  ctx.save()
  ctx.strokeStyle = accentHex
  ctx.globalAlpha = 0.48
  ctx.lineWidth = 2.0
  ctx.beginPath()
  ctx.moveTo(left, archBot)
  ctx.lineTo(left, springY)
  ctx.quadraticCurveTo(left, archTop, cx, archTop)
  ctx.quadraticCurveTo(right, archTop, right, springY)
  ctx.lineTo(right, archBot)
  ctx.closePath()
  ctx.stroke()

  ctx.globalAlpha = 0.2
  ctx.lineWidth = 1.1
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2)
  ctx.restore()
}

/* =========================================================
   Template 13: «دمشقي مزخرف» — Deep Plum Velvet & Rosette Medallion
   ========================================================= */

export function drawDamaskRosetteArtwork(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentHex: string,
  isStory: boolean,
  isLandscape: boolean,
  hasCustomBg: boolean
): void {
  if (!hasCustomBg) {
    const bg = ctx.createLinearGradient(0, 0, width, height)
    bg.addColorStop(0, '#3C1B2E')
    bg.addColorStop(0.5, '#25101F')
    bg.addColorStop(1, '#120810')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)

    const bloom = ctx.createRadialGradient(
      width * 0.5,
      height * 0.46,
      16,
      width * 0.5,
      height * 0.46,
      Math.max(width, height) * 0.58
    )
    bloom.addColorStop(0, 'rgba(224, 138, 154, 0.22)')
    bloom.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = bloom
    ctx.fillRect(0, 0, width, height)
  }

  // Centered geometric 12-point Islamic rosette subtly behind text
  const r = Math.min(width, height) * (isLandscape ? 0.43 : 0.37)
  drawIslamicRosetteMedallion(ctx, width / 2, height * 0.46, r, accentHex, 0.16, 12)

  // Intricate double gilded frame with corner florets
  const pad = isStory ? 60 : isLandscape ? 40 : 50
  ctx.save()
  ctx.strokeStyle = accentHex
  ctx.globalAlpha = 0.54
  ctx.lineWidth = 2.0
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2)
  ctx.globalAlpha = 0.28
  ctx.lineWidth = 1.2
  ctx.strokeRect(pad + 12, pad + 12, width - (pad + 12) * 2, height - (pad + 12) * 2)
  drawOrnateArabesqueDivider(ctx, width / 2, pad + 38, isLandscape ? 64 : 84, accentHex)
  ctx.restore()
}

/* =========================================================
   Template 14: «أبيض بسيط» — High-Contrast Minimalist Alabaster
   ========================================================= */

export function drawMinimalIvoryArtwork(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentHex: string,
  isStory: boolean,
  isLandscape: boolean,
  hasCustomBg: boolean
): void {
  if (!hasCustomBg) {
    const bg = ctx.createLinearGradient(0, 0, width, height)
    bg.addColorStop(0, '#FFFFFF')
    bg.addColorStop(0.55, '#FAF8F3')
    bg.addColorStop(1, '#F1ECE2')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)

    drawTextureOverlay(ctx, width, height, 'cotton', 16, true)
  }

  // Swiss-modern crisp asymmetric ink rule + single gold accent bar
  const padX = isStory ? 74 : isLandscape ? 64 : 68
  const padY = isStory ? 76 : isLandscape ? 46 : 60
  ctx.save()
  ctx.strokeStyle = 'rgba(28, 25, 22, 0.14)'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(padX, padY)
  ctx.lineTo(width - padX, padY)
  ctx.moveTo(padX, height - padY)
  ctx.lineTo(width - padX, height - padY)
  ctx.stroke()

  // Signature right-side vertical minimal accent stripe
  ctx.fillStyle = accentHex
  ctx.globalAlpha = 0.9
  ctx.fillRect(width - padX - 6, height * 0.28, 6, height * 0.28)
  ctx.restore()
}

/* =========================================================
   Template 15: «فيروزي سكينة» — Calm Deep Teal & Concentric Arcs
   ========================================================= */

export function drawTealHorizonArtwork(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentHex: string,
  isStory: boolean,
  isLandscape: boolean,
  hasCustomBg: boolean
): void {
  if (!hasCustomBg) {
    const bg = ctx.createLinearGradient(0, 0, width, height)
    bg.addColorStop(0, '#0E4E5A')
    bg.addColorStop(0.52, '#0A2E3A')
    bg.addColorStop(1, '#061922')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)

    const aura = ctx.createRadialGradient(
      width * 0.22,
      height * 0.2,
      14,
      width * 0.22,
      height * 0.2,
      Math.max(width, height) * 0.58
    )
    aura.addColorStop(0, 'rgba(94, 234, 212, 0.22)')
    aura.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = aura
    ctx.fillRect(0, 0, width, height)
  }

  // Serene concentric flowing arcs from bottom corners
  ctx.save()
  ctx.strokeStyle = accentHex
  for (let i = 1; i <= 4; i++) {
    ctx.globalAlpha = 0.06 + i * 0.025
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.arc(width * 0.92, height * 0.14, Math.min(width, height) * (0.22 * i), 0, Math.PI * 2)
    ctx.stroke()
  }

  const pad = isStory ? 62 : isLandscape ? 42 : 52
  ctx.globalAlpha = 0.42
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.roundRect(pad, pad, width - pad * 2, height - pad * 2, isLandscape ? 24 : 34)
  ctx.stroke()
  ctx.restore()
}

/* =========================================================
   Template 16: «مريمي ناعم» — Soft Botanical Sage Minimalist Light
   ========================================================= */

export function drawSageSerenityArtwork(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentHex: string,
  isStory: boolean,
  isLandscape: boolean,
  hasCustomBg: boolean
): void {
  if (!hasCustomBg) {
    const bg = ctx.createLinearGradient(0, 0, width, height)
    bg.addColorStop(0, '#F3F8F5')
    bg.addColorStop(0.55, '#E3EFE8')
    bg.addColorStop(1, '#CFE1D6')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)

    const bloom = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      20,
      width * 0.5,
      height * 0.42,
      Math.max(width, height) * 0.58
    )
    bloom.addColorStop(0, 'rgba(255, 255, 255, 0.55)')
    bloom.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = bloom
    ctx.fillRect(0, 0, width, height)

    drawTextureOverlay(ctx, width, height, 'cotton', 22, true)
  }

  const pad = isStory ? 64 : isLandscape ? 42 : 54
  ctx.save()
  ctx.strokeStyle = accentHex
  ctx.globalAlpha = 0.42
  ctx.lineWidth = 1.8
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2)

  // Minimalist organic corner diamond leaves
  ctx.globalAlpha = 0.72
  ctx.fillStyle = accentHex
  for (const [x, y] of [
    [pad, pad],
    [width - pad, pad],
    [pad, height - pad],
    [width - pad, height - pad],
  ]) {
    ctx.beginPath()
    ctx.moveTo(x, y - 6)
    ctx.lineTo(x + 6, y)
    ctx.lineTo(x, y + 6)
    ctx.lineTo(x - 6, y)
    ctx.closePath()
    ctx.fill()
  }

  ctx.globalAlpha = 0.16
  ctx.strokeStyle = accentHex
  ctx.lineWidth = 1.1
  ctx.beginPath()
  ctx.arc(width / 2, height * 0.46, Math.min(width, height) * 0.36, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}
