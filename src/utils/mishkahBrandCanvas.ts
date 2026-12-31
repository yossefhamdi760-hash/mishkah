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

/**
 * Proportional balanced sizing helper — calm midpoint between subtle and prominent
 * (~25–30% smaller than the oversized version) so the brand & URL stay clearly legible
 * without stealing visual focus from the Quranic verse or quote.
 */
export function getMishkahBrandFooterMetrics(width: number, height: number): MishkahBrandFooterMetrics {
  const minDim = Math.min(width, height)
  const isVertical = height > width
  const isWide = width / Math.max(1, height) > 1.5
  const rawScale = minDim / 1080
  const scale = isWide
    ? Math.max(0.84, rawScale * 1.06)
    : isVertical
      ? Math.max(0.85, rawScale * 1.03)
      : Math.max(0.84, rawScale)

  const iconSize = Math.round(50 * scale)
  const padX = Math.round(16 * scale)
  const padY = Math.round(7 * scale)
  const gap = Math.round(10 * scale)
  const pillH = iconSize + padY * 2

  return {
    scale,
    iconSize,
    padX,
    padY,
    gap,
    pillH,
    arFontSize: Math.round(37 * scale),
    sepFontSize: Math.round(20 * scale),
    enFontSize: Math.round(14 * scale),
    urlFontSize: Math.round(24 * scale),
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

  const base = getMishkahBrandFooterMetrics(width, height)
  const pillFill =
    params.pillBg ?? (isLight ? 'rgba(255, 250, 240, 0.56)' : 'rgba(6, 10, 18, 0.42)')
  const pillStroke =
    params.pillBorder ?? (isLight ? `${accentColor}4A` : `${accentColor}44`)
  const latinFontFamily = '"IBM Plex Sans Arabic", "IBM Plex Sans", system-ui, -apple-system, sans-serif'

  const rawSpan = Math.max(240, rightEdgeX - leftEdgeX)
  const minCenterGapBase = Math.round(22 * base.scale)
  const pubClean = publisherName?.trim() || ''

  const measureLayout = (fit: number, includeLatinLabel: boolean) => {
    const scale = base.scale * fit
    const iconSize = Math.round(base.iconSize * fit)
    const padX = Math.round(base.padX * fit)
    const padY = Math.round(base.padY * fit)
    const gap = Math.round(base.gap * fit)
    const pillH = iconSize + padY * 2
    const arFontSize = Math.max(16, Math.round(base.arFontSize * fit))
    const sepFontSize = Math.max(11, Math.round(base.sepFontSize * fit))
    const enFontSize = Math.max(9, Math.round(base.enFontSize * fit))
    const urlFontSize = Math.max(13, Math.round(base.urlFontSize * fit))

    const arFont = `700 ${arFontSize}px "Amiri", "IBM Plex Sans Arabic", serif`
    const sepFont = `500 ${sepFontSize}px ${latinFontFamily}`
    const enFont = `600 ${enFontSize}px ${latinFontFamily}`
    const urlFont = `600 ${urlFontSize}px ${latinFontFamily}`

    ctx.direction = 'ltr'
    ctx.font = urlFont
    setLetterSpacing(ctx, `${(0.2 * fit).toFixed(2)}px`)
    const wUrlText = ctx.measureText(siteUrl).width
    setLetterSpacing(ctx, '0px')
    const urlPillW = padX + wUrlText + padX

    const arabicText = pubClean ? `${pubClean}  ·  مِشكاة` : 'مِشكاة'
    ctx.direction = 'rtl'
    ctx.font = arFont
    const wArabic = ctx.measureText(arabicText).width

    ctx.font = sepFont
    const wDot = includeLatinLabel ? ctx.measureText('·').width + Math.round(16 * scale) : 0

    ctx.direction = 'ltr'
    ctx.font = enFont
    setLetterSpacing(ctx, `${(1.8 * scale).toFixed(1)}px`)
    const wLatin = includeLatinLabel ? ctx.measureText('MISHKAH').width + 2 : 0
    setLetterSpacing(ctx, '0px')

    const brandPillW = padX + iconSize + gap + wArabic + wDot + wLatin + padX

    return {
      scale,
      iconSize,
      padX,
      padY,
      gap,
      pillH,
      arFont,
      sepFont,
      enFont,
      urlFont,
      arabicText,
      includeLatinLabel,
      wArabic,
      wDot,
      wLatin,
      urlPillW,
      brandPillW,
    }
  }

  ctx.save()

  // Show secondary Latin subtitle only on wide canvases with abundant room
  const allowLatinLabel = !pubClean && rawSpan >= 1320
  let m = measureLayout(1, allowLatinLabel)
  let minCenterGap = minCenterGapBase

  // First try gracefully hiding Latin subtitle if custom width is tighter than expected
  if (m.includeLatinLabel && m.brandPillW + m.urlPillW + minCenterGap > rawSpan) {
    m = measureLayout(1, false)
  }

  // Next, truncate custom publisherName (keeping full «مِشكاة» visible) before shrinking anything
  if (pubClean && m.brandPillW + m.urlPillW + minCenterGap > rawSpan) {
    const maxRightPillW = Math.max(180, rawSpan - m.urlPillW - minCenterGap)
    ctx.direction = 'rtl'
    ctx.font = m.arFont
    const suffix = '  ·  مِشكاة'
    const suffixW = ctx.measureText(suffix).width
    const availPubW = Math.max(0, maxRightPillW - m.padX * 2 - m.iconSize - m.gap - suffixW)
    const clippedPub = availPubW > 36 ? truncateTextToWidth(ctx, pubClean, availPubW) : ''
    m.arabicText = clippedPub ? `${clippedPub}${suffix}` : 'مِشكاة'
    m.wArabic = ctx.measureText(m.arabicText).width
    m.brandPillW = m.padX + m.iconSize + m.gap + m.wArabic + m.padX
  }

  // Final mathematical safety fit so the two pills can NEVER collide on any font/ratio
  if (m.brandPillW + m.urlPillW + minCenterGap > rawSpan) {
    const fit = Math.max(
      0.58,
      Math.min(0.99, (rawSpan - minCenterGap * 0.75) / Math.max(1, m.brandPillW + m.urlPillW))
    )
    const fittedText = m.arabicText
    m = measureLayout(fit, false)
    if (fittedText !== m.arabicText) {
      m.arabicText = fittedText
      ctx.direction = 'rtl'
      ctx.font = m.arFont
      m.wArabic = ctx.measureText(m.arabicText).width
      m.brandPillW = m.padX + m.iconSize + m.gap + m.wArabic + m.padX
    }
    minCenterGap = Math.round(minCenterGapBase * fit)
  }

  const pillH = m.pillH
  const pillY = centerY - pillH / 2
  const pillR = pillH / 2

  // Helper for refined translucent pill container with delicate 1–1.2px border
  const drawPillContainer = (x: number, w: number) => {
    ctx.save()
    ctx.globalAlpha = 1
    ctx.shadowColor = isLight ? 'rgba(30, 20, 10, 0.08)' : 'rgba(0, 0, 0, 0.22)'
    ctx.shadowBlur = Math.round(8 * m.scale)
    ctx.shadowOffsetY = Math.round(2 * m.scale)
    ctx.beginPath()
    ctx.roundRect(x, pillY, w, pillH, pillR)
    ctx.fillStyle = pillFill
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0
    ctx.strokeStyle = pillStroke
    ctx.lineWidth = Math.max(1.0, Math.min(1.2, 1.1 * m.scale))
    ctx.stroke()
    ctx.restore()
  }

  // -------------------------------------------------------
  // 1. RIGHT PILL: [Logo] مِشكاة (with optional · MISHKAH on wide)
  // -------------------------------------------------------
  const brandPillX = rightEdgeX - m.brandPillW
  drawPillContainer(brandPillX, m.brandPillW)

  let cursorX = rightEdgeX - m.padX
  const iconX = cursorX - m.iconSize
  const iconY = centerY - m.iconSize / 2
  const iconR = Math.round(m.iconSize * 0.28)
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
      m.iconSize / 52,
      isLight ? '#D4AF37' : accentColor,
      isLight ? '#181410' : '#090D14',
      1
    )
  }

  // Subtle icon tile border for clean integration on every theme
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(iconX, iconY, m.iconSize, m.iconSize, iconR)
  ctx.strokeStyle = pillStroke
  ctx.lineWidth = Math.max(0.8, Math.min(1.0, 0.9 * m.scale))
  ctx.stroke()
  ctx.restore()

  cursorX = iconX - m.gap

  ctx.textBaseline = 'middle'
  ctx.globalAlpha = 0.94
  ctx.fillStyle = isLight ? '#1B130B' : accentColor
  ctx.direction = 'rtl'
  ctx.textAlign = 'right'
  ctx.font = m.arFont
  ctx.fillText(m.arabicText, cursorX, centerY + 1)
  cursorX -= m.wArabic

  if (m.includeLatinLabel) {
    ctx.globalAlpha = 0.56
    ctx.fillStyle = inkMuted
    ctx.textAlign = 'center'
    ctx.font = m.sepFont
    ctx.fillText('·', cursorX - m.wDot / 2, centerY + 1)
    cursorX -= m.wDot

    ctx.globalAlpha = 0.88
    ctx.fillStyle = isLight ? accentColor : inkPrimary
    ctx.direction = 'ltr'
    ctx.textAlign = 'right'
    ctx.font = m.enFont
    setLetterSpacing(ctx, `${(1.6 * m.scale).toFixed(1)}px`)
    ctx.fillText('MISHKAH', cursorX, centerY + 1)
    setLetterSpacing(ctx, '0px')
  }

  // -------------------------------------------------------
  // 2. LEFT PILL: mishkah.cryovion.workers.dev (exact same baseline & refined clarity)
  // -------------------------------------------------------
  drawPillContainer(leftEdgeX, m.urlPillW)

  ctx.globalAlpha = 0.90
  ctx.fillStyle = isLight ? '#1B130B' : inkPrimary
  ctx.direction = 'ltr'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.font = m.urlFont
  setLetterSpacing(ctx, '0.2px')
  ctx.fillText(siteUrl, leftEdgeX + m.padX, centerY + 1)
  setLetterSpacing(ctx, '0px')

  ctx.restore()
}
