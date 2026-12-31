/**
 * Shared high-clarity Mishkah brand badge (bottom-right) and website URL pill (bottom-left)
 * rendered identically on Canvas across both Verse Video Studio and Card Designer.
 */

export const MISHKAH_SITE_URL = 'mishkah.cryovion.workers.dev'

const MISHKAH_LOGO_SRC = `${(import.meta.env.BASE_URL || '/').replace(/\/?$/, '/')}icons/icon-192.png`
let cachedLogoImg: HTMLImageElement | null = null
let logoLoadPromise: Promise<HTMLImageElement | null> | null = null

export function preloadMishkahLogo(): Promise<HTMLImageElement | null> {
  if (cachedLogoImg && cachedLogoImg.complete && cachedLogoImg.naturalWidth > 0) {
    return Promise.resolve(cachedLogoImg)
  }
  if (logoLoadPromise) return logoLoadPromise
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(null)
  }

  logoLoadPromise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => {
      if (img.naturalWidth > 0) {
        cachedLogoImg = img
        resolve(img)
      } else {
        logoLoadPromise = null
        resolve(null)
      }
    }
    img.onerror = () => {
      logoLoadPromise = null
      resolve(null)
    }
    img.src = MISHKAH_LOGO_SRC
  })

  return logoLoadPromise
}

export function getReadyMishkahLogo(): HTMLImageElement | null {
  if (cachedLogoImg && cachedLogoImg.complete && cachedLogoImg.naturalWidth > 0) {
    return cachedLogoImg
  }
  return null
}

/** Crisp vector Mishkah arch-lantern emblem fallback when raster logo tile is unavailable */
export function drawMishkahEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  color: string,
  cutoutColor: string,
  alpha = 1
): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(scale, scale)
  ctx.globalAlpha = alpha

  ctx.beginPath()
  ctx.moveTo(0, -21)
  ctx.bezierCurveTo(-9, -15, -15, -7, -15, 5)
  ctx.lineTo(-15, 19)
  ctx.lineTo(15, 19)
  ctx.lineTo(15, 5)
  ctx.bezierCurveTo(15, -7, 9, -15, 0, -21)
  ctx.closePath()
  ctx.strokeStyle = color
  ctx.lineWidth = 2.4
  ctx.lineJoin = 'round'
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(0, -19)
  ctx.lineTo(0, -8)
  ctx.lineWidth = 1.6
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(0, -7)
  ctx.bezierCurveTo(-5.2, -0.5, -7.2, 4, -7.2, 8)
  ctx.arc(0, 8, 7.2, Math.PI, 0, true)
  ctx.bezierCurveTo(7.2, 4, 5.2, -0.5, 0, -7)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()

  ctx.beginPath()
  ctx.arc(0, 9.2, 2.3, 0, Math.PI * 2)
  ctx.fillStyle = cutoutColor
  ctx.fill()

  ctx.beginPath()
  ctx.moveTo(-19, 23)
  ctx.lineTo(19, 23)
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  ctx.stroke()

  ctx.restore()
}

export interface MishkahBrandFooterMetrics {
  scale: number
  iconSize: number
  padX: number
  padY: number
  gap: number
  pillH: number
  arFontSize: number
  sepFontSize: number
  enFontSize: number
  urlFontSize: number
}

/** Proportional sizing helper so brand and URL stay legible on phone screens across all ratios */
export function getMishkahBrandFooterMetrics(width: number, height: number): MishkahBrandFooterMetrics {
  const minDim = Math.min(width, height)
  const isVertical = height > width
  const isWide = width / Math.max(1, height) > 1.5
  const rawScale = minDim / 1080
  const scale = isVertical
    ? Math.max(0.76, rawScale * 1.05)
    : isWide
      ? Math.max(0.76, rawScale * 1.05)
      : Math.max(0.76, rawScale)

  const iconSize = Math.round(40 * scale)
  const padX = Math.round(15 * scale)
  const padY = Math.round(7 * scale)
  const gap = Math.round(11 * scale)
  const pillH = iconSize + padY * 2

  return {
    scale,
    iconSize,
    padX,
    padY,
    gap,
    pillH,
    arFontSize: Math.round(28 * scale),
    sepFontSize: Math.round(18 * scale),
    enFontSize: Math.round(13 * scale),
    urlFontSize: Math.round(20 * scale),
  }
}

export interface MishkahBrandFooterParams {
  ctx: CanvasRenderingContext2D
  width: number
  height: number
  /** Horizontal center line (baseline alignment) shared by both pills */
  centerY: number
  /** Left margin X for the URL pill */
  leftEdgeX: number
  /** Right margin X for the Mishkah brand pill */
  rightEdgeX: number
  isLight: boolean
  accentColor: string
  inkPrimary: string
  inkMuted: string
  /** Optional override background tint for the pills */
  pillBg?: string
  /** Optional override border stroke color for the pills */
  pillBorder?: string
  /** Optional custom publisher name displayed beside «مِشكاة» (Card Designer) */
  publisherName?: string
  /** Defaults to mishkah.cryovion.workers.dev */
  siteUrl?: string
}

function setLetterSpacing(ctx: CanvasRenderingContext2D, value: string): void {
  const spaced = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  if ('letterSpacing' in spaced) {
    spaced.letterSpacing = value
  }
}

function truncateTextToWidth(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (maxWidth <= 0) return ''
  if (ctx.measureText(text).width <= maxWidth) return text
  const ellipsis = '…'
  let out = text
  while (out.length > 1 && ctx.measureText(`${out}${ellipsis}`).width > maxWidth) {
    out = out.slice(0, -1)
  }
  return `${out.trimEnd()}${ellipsis}`
}

/**
 * Draws both:
 *  - Bottom-Right: [Mishkah Logo] «مِشكاة · MISHKAH» (or «[publisher] · مِشكاة»)
 *  - Bottom-Left:  `mishkah.cryovion.workers.dev` (direction: ltr)
 * on the exact same horizontal baseline (`centerY`) with crisp, calm, high-contrast styling.
 */
export function drawMishkahBrandFooter(params: MishkahBrandFooterParams): void {
  const {
    ctx,
    width,
    height,
    centerY,
    leftEdgeX,
    rightEdgeX,
    isLight,
    accentColor,
    inkPrimary,
    inkMuted,
    publisherName,
    siteUrl = MISHKAH_SITE_URL,
  } = params

  const m = getMishkahBrandFooterMetrics(width, height)
  const pillFill =
    params.pillBg ?? (isLight ? 'rgba(252, 247, 236, 0.90)' : 'rgba(8, 12, 20, 0.74)')
  const pillStroke =
    params.pillBorder ?? (isLight ? `${accentColor}78` : `${accentColor}75`)
  const latinFontFamily = '"IBM Plex Sans Arabic", "IBM Plex Sans", system-ui, -apple-system, sans-serif'
  const arFont = `700 ${m.arFontSize}px "Amiri", "IBM Plex Sans Arabic", serif`
  const sepFont = `500 ${m.sepFontSize}px ${latinFontFamily}`
  const enFont = `600 ${m.enFontSize}px ${latinFontFamily}`
  const urlFont = `600 ${m.urlFontSize}px ${latinFontFamily}`

  const rawSpan = Math.max(200, rightEdgeX - leftEdgeX)
  const minCenterGap = Math.round(20 * m.scale)

  ctx.save()
  // Measure left URL pill
  ctx.direction = 'ltr'
  ctx.font = urlFont
  setLetterSpacing(ctx, '0.25px')
  const wUrlText = ctx.measureText(siteUrl).width
  setLetterSpacing(ctx, '0px')
  const urlPillW = m.padX + wUrlText + m.padX

  // Measure right brand pill (truncate custom publisherName if needed to prevent collision)
  const pubClean = publisherName?.trim() || ''
  let arabicText = pubClean ? `${pubClean}  ·  مِشكاة` : 'مِشكاة'
  const hasLatinLabel = !pubClean

  ctx.direction = 'rtl'
  ctx.font = arFont
  let wArabic = ctx.measureText(arabicText).width

  ctx.font = sepFont
  const wDot = hasLatinLabel ? ctx.measureText('·').width + Math.round(14 * m.scale) : 0

  ctx.direction = 'ltr'
  ctx.font = enFont
  setLetterSpacing(ctx, `${(1.8 * m.scale).toFixed(1)}px`)
  const wLatin = hasLatinLabel ? ctx.measureText('MISHKAH').width + 2 : 0
  setLetterSpacing(ctx, '0px')

  const maxRightPillW = Math.max(140, rawSpan - urlPillW - minCenterGap)
  if (pubClean && m.padX + m.iconSize + m.gap + wArabic + m.padX > maxRightPillW) {
    ctx.direction = 'rtl'
    ctx.font = arFont
    const suffix = '  ·  مِشكاة'
    const suffixW = ctx.measureText(suffix).width
    const availPubW = Math.max(40, maxRightPillW - m.padX * 2 - m.iconSize - m.gap - suffixW)
    const clippedPub = truncateTextToWidth(ctx, pubClean, availPubW)
    arabicText = clippedPub ? `${clippedPub}${suffix}` : 'مِشكاة'
    wArabic = ctx.measureText(arabicText).width
  }

  const brandPillW = m.padX + m.iconSize + m.gap + wArabic + wDot + wLatin + m.padX
  const pillH = m.pillH
  const pillY = centerY - pillH / 2
  const pillR = pillH / 2

  // Helper for pill container with crisp subtle border
  const drawPillContainer = (x: number, w: number) => {
    ctx.save()
    ctx.globalAlpha = 1
    ctx.beginPath()
    ctx.roundRect(x, pillY, w, pillH, pillR)
    ctx.fillStyle = pillFill
    ctx.fill()
    ctx.strokeStyle = pillStroke
    ctx.lineWidth = Math.max(1.2, 1.5 * m.scale)
    ctx.stroke()
    ctx.restore()
  }

  // -------------------------------------------------------
  // 1. RIGHT PILL: [Logo] مِشكاة · MISHKAH
  // -------------------------------------------------------
  const brandPillX = rightEdgeX - brandPillW
  drawPillContainer(brandPillX, brandPillW)

  let cursorX = rightEdgeX - m.padX
  const iconX = cursorX - m.iconSize
  const iconY = centerY - m.iconSize / 2
  const iconR = Math.round(m.iconSize * 0.24)
  const logoImg = getReadyMishkahLogo()

  let drewImage = false
  if (logoImg) {
    try {
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(iconX, iconY, m.iconSize, m.iconSize, iconR)
      ctx.clip()
      ctx.drawImage(logoImg, iconX, iconY, m.iconSize, m.iconSize)
      ctx.restore()
      drewImage = true
    } catch {
      drewImage = false
    }
  }

  if (!drewImage) {
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(iconX, iconY, m.iconSize, m.iconSize, iconR)
    ctx.fillStyle = isLight ? '#181410' : '#090D14'
    ctx.fill()
    ctx.restore()
    drawMishkahEmblem(
      ctx,
      iconX + m.iconSize / 2,
      iconY + m.iconSize / 2,
      m.iconSize / 54,
      isLight ? '#D4AF37' : accentColor,
      isLight ? '#181410' : '#090D14',
      1
    )
  }

  // Subtle tile border for razor definition on every theme
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(iconX, iconY, m.iconSize, m.iconSize, iconR)
  ctx.strokeStyle = pillStroke
  ctx.lineWidth = Math.max(0.9, m.scale)
  ctx.stroke()
  ctx.restore()

  cursorX = iconX - m.gap

  ctx.textBaseline = 'middle'
  ctx.globalAlpha = 1
  ctx.fillStyle = isLight ? '#1F160C' : accentColor
  ctx.direction = 'rtl'
  ctx.textAlign = 'right'
  ctx.font = arFont
  ctx.fillText(arabicText, cursorX, centerY + 1)
  cursorX -= wArabic

  if (hasLatinLabel) {
    ctx.globalAlpha = 0.68
    ctx.fillStyle = inkMuted
    ctx.textAlign = 'center'
    ctx.font = sepFont
    ctx.fillText('·', cursorX - wDot / 2, centerY + 1)
    cursorX -= wDot

    ctx.globalAlpha = 0.96
    ctx.fillStyle = isLight ? accentColor : inkPrimary
    ctx.direction = 'ltr'
    ctx.textAlign = 'right'
    ctx.font = enFont
    setLetterSpacing(ctx, `${(1.8 * m.scale).toFixed(1)}px`)
    ctx.fillText('MISHKAH', cursorX, centerY + 1)
    setLetterSpacing(ctx, '0px')
  }

  // -------------------------------------------------------
  // 2. LEFT PILL: mishkah.cryovion.workers.dev (exact same baseline)
  // -------------------------------------------------------
  drawPillContainer(leftEdgeX, urlPillW)

  ctx.globalAlpha = 0.96
  ctx.fillStyle = isLight ? '#241A10' : inkPrimary
  ctx.direction = 'ltr'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.font = urlFont
  setLetterSpacing(ctx, '0.25px')
  ctx.fillText(siteUrl, leftEdgeX + m.padX, centerY + 1)
  setLetterSpacing(ctx, '0px')

  ctx.restore()
}
