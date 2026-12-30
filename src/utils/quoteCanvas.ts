import type {
  QuoteAccent,
  QuoteBgPreset,
  QuoteCardConfig,
  QuoteFontFamily,
  QuoteFormat,
  QuoteFrameStyle,
  QuoteTemplate,
} from '../types'
import {
  drawAmbientLighting,
  drawAndalusianArtwork,
  drawAuroraGlassArtwork,
  drawCinematicArtwork,
  drawEclipseArtwork,
  drawEditorialArtwork,
  drawManuscriptArtwork,
  drawMarbleArtwork,
  drawMihrabArtwork,
  drawOrnateArabesqueDivider,
  drawTextureOverlay,
} from './quoteArtworks'

export const QUOTE_FORMAT_DIMENSIONS: Record<
  QuoteFormat,
  { width: number; height: number; label: string; ratio: string }
> = {
  square: { width: 1080, height: 1080, label: 'مربع', ratio: '1:1' },
  story: { width: 1080, height: 1920, label: 'ستوري / حالة', ratio: '9:16' },
  portrait: { width: 1080, height: 1350, label: 'بوست رأسي', ratio: '4:5' },
  landscape: { width: 1280, height: 720, label: 'عريض', ratio: '16:9' },
}

export const QUOTE_FONT_STACK: Record<QuoteFontFamily, string> = {
  quran: '"Amiri Quran", "Scheherazade New", "Amiri", serif',
  amiri: '"Amiri", "Traditional Arabic", Georgia, serif',
  naskh: '"Noto Naskh Arabic", "Scheherazade New", "Amiri", serif',
  ruqaa: '"Aref Ruqaa", "Amiri", Georgia, serif',
  ibm: '"IBM Plex Sans Arabic", system-ui, sans-serif',
  scheherazade: '"Scheherazade New", "Noto Naskh Arabic", "Amiri", serif',
}

const FONT_BASE_LINE_HEIGHT: Record<QuoteFontFamily, number> = {
  quran: 2.02,
  amiri: 1.72,
  naskh: 1.72,
  ruqaa: 1.9,
  ibm: 1.62,
  scheherazade: 1.85,
}

export type CanonicalArtTemplate =
  | 'mihrab'
  | 'manuscript'
  | 'editorial'
  | 'eclipse'
  | 'andalusian'
  | 'glass'
  | 'cinematic'
  | 'marble'
  | 'verify'

export function resolveTemplate(tpl?: QuoteTemplate): CanonicalArtTemplate {
  switch (tpl) {
    case 'mihrab':
    case 'dark':
      return 'mihrab'
    case 'manuscript':
    case 'paper':
      return 'manuscript'
    case 'editorial':
    case 'minimal':
      return 'editorial'
    case 'eclipse':
    case 'lunar':
      return 'eclipse'
    case 'andalusian':
    case 'gradient':
      return 'andalusian'
    case 'glass':
      return 'glass'
    case 'cinematic':
      return 'cinematic'
    case 'marble':
      return 'marble'
    case 'verify':
      return 'verify'
    default:
      return 'mihrab'
  }
}

export interface BgPresetDef {
  id: QuoteBgPreset
  label: string
  swatch: string
  isLight: boolean
  stops: [string, string, string]
  glow?: string
  glow2?: string
}

export const QUOTE_BG_PRESETS: BgPresetDef[] = [
  {
    id: 'template-default',
    label: 'افتراضي القالب',
    swatch: 'linear-gradient(135deg,#222733,#0D1017)',
    isLight: false,
    stops: ['#1B1F27', '#0E1117', '#08090C'],
  },
  {
    id: 'midnight-gold',
    label: 'ليل وذهب',
    swatch: 'linear-gradient(135deg,#161E2E,#080A10)',
    isLight: false,
    stops: ['#182032', '#0D111D', '#07090F'],
    glow: 'rgba(212,175,55,0.22)',
  },
  {
    id: 'deep-emerald',
    label: 'زمرد عميق',
    swatch: 'linear-gradient(135deg,#104237,#061915)',
    isLight: false,
    stops: ['#124439', '#0A2721', '#061513'],
    glow: 'rgba(72,179,146,0.24)',
    glow2: 'rgba(212,175,55,0.12)',
  },
  {
    id: 'royal-navy',
    label: 'كحلي ليلي',
    swatch: 'linear-gradient(135deg,#152A54,#070E22)',
    isLight: false,
    stops: ['#1A3160', '#0D1A36', '#060C1A'],
    glow: 'rgba(93,169,255,0.22)',
  },
  {
    id: 'desert-twilight',
    label: 'عقيق دافئ',
    swatch: 'linear-gradient(135deg,#42231D,#140B0E)',
    isLight: false,
    stops: ['#4B2921', '#241517', '#110A0E'],
    glow: 'rgba(224,148,96,0.24)',
  },
  {
    id: 'warm-parchment',
    label: 'ورق المصحف',
    swatch: 'linear-gradient(135deg,#FAF3E4,#E5D2AE)',
    isLight: true,
    stops: ['#FBF5E8', '#F2E5CB', '#E5D2AE'],
    glow: 'rgba(182,135,58,0.12)',
  },
  {
    id: 'pure-ivory',
    label: 'عاجي نقي',
    swatch: 'linear-gradient(135deg,#FFFFFF,#F2EFE8)',
    isLight: true,
    stops: ['#FFFFFF', '#FAF8F3', '#F0ECE3'],
  },
  {
    id: 'sage-mist',
    label: 'نعناع هادئ',
    swatch: 'linear-gradient(135deg,#EFF7F3,#CBE0D5)',
    isLight: true,
    stops: ['#F2F8F5', '#E2F0E8', '#CAE0D5'],
  },
  {
    id: 'amber-glow',
    label: 'كريمي عنبري',
    swatch: 'linear-gradient(135deg,#FFF9EE,#F1DFBA)',
    isLight: true,
    stops: ['#FFFAF0', '#F8EBD0', '#EED9AE'],
    glow: 'rgba(212,175,55,0.18)',
  },
  {
    id: 'aurora-plum',
    label: 'أرجواني هادئ',
    swatch: 'linear-gradient(135deg,#37224C,#0D0816)',
    isLight: false,
    stops: ['#3A2450', '#1E142D', '#0D0816'],
    glow: 'rgba(180,140,226,0.24)',
  },
  {
    id: 'obsidian-paper',
    label: 'فحمي مطفي',
    swatch: 'linear-gradient(135deg,#282C34,#121418)',
    isLight: false,
    stops: ['#2A2E36', '#1D2026', '#13151A'],
    glow: 'rgba(255,248,230,0.08)',
  },
  {
    id: 'mist-slate',
    label: 'رمادي عصري',
    swatch: 'linear-gradient(135deg,#EEF1F5,#D4DCE6)',
    isLight: true,
    stops: ['#F4F6F9', '#E6EBF1', '#D5DDE7'],
  },
]

export interface TemplatePresetDef {
  id: Exclude<CanonicalArtTemplate, 'verify'>
  label: string
  subtitle: string
  swatch: string
  defaults: Partial<QuoteCardConfig>
}

export const QUOTE_TEMPLATE_PRESETS: TemplatePresetDef[] = [
  {
    id: 'mihrab',
    label: 'نور المحراب',
    subtitle: 'قوس معماري وحزمة ضوئية',
    swatch: 'radial-gradient(circle at 50% 24%, rgba(212,175,55,0.48), #0C121E 48%, #040508 100%)',
    defaults: {
      template: 'mihrab',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'gold',
      frameStyle: 'none',
      textAlign: 'center',
      showOrnament: false,
      showQuoteMarks: false,
      textureType: 'grain',
      textureOpacity: 24,
      lightMode: 'top',
    },
  },
  {
    id: 'manuscript',
    label: 'المخطوطة المذهّبة',
    subtitle: 'ورق تراثي وزوايا عربية',
    swatch: 'linear-gradient(135deg, #FBF3E2 0%, #EFE0C2 55%, #DFC597 100%)',
    defaults: {
      template: 'manuscript',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'gold',
      frameStyle: 'none',
      textAlign: 'center',
      showOrnament: false,
      showQuoteMarks: false,
      textureType: 'cotton',
      textureOpacity: 36,
      lightMode: 'center',
    },
  },
  {
    id: 'editorial',
    label: 'غلاف كتاب تحريري',
    subtitle: 'حرف مائي ضخم وتخطيط جريء',
    swatch: 'linear-gradient(135deg, #171513 0%, #0C0B0A 68%, #2D261C 100%)',
    defaults: {
      template: 'editorial',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'gold',
      frameStyle: 'none',
      textAlign: 'right',
      showOrnament: false,
      showQuoteMarks: false,
      textureType: 'grain',
      textureOpacity: 22,
      lightMode: 'none',
    },
  },
  {
    id: 'eclipse',
    label: 'الهلال والكسوف',
    subtitle: 'هالة مضيئة في سماء مرصعة',
    swatch: 'radial-gradient(circle at 50% 48%, #040812 34%, rgba(230,212,166,0.72) 40%, #0B1932 58%, #02050E 100%)',
    defaults: {
      template: 'eclipse',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'gold',
      frameStyle: 'none',
      textAlign: 'center',
      showOrnament: false,
      showQuoteMarks: false,
      textureType: 'none',
      textureOpacity: 20,
      lightMode: 'center',
    },
  },
  {
    id: 'andalusian',
    label: 'الزخرفة الأندلسية',
    subtitle: 'شبكة هندسية متلاشية',
    swatch: 'radial-gradient(circle at 50% 48%, rgba(76,193,157,0.34), #0D382F 46%, #051613 100%)',
    defaults: {
      template: 'andalusian',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'emerald',
      frameStyle: 'none',
      textAlign: 'center',
      showOrnament: false,
      showQuoteMarks: true,
      textureType: 'grain',
      textureOpacity: 18,
      lightMode: 'center',
    },
  },
  {
    id: 'glass',
    label: 'الزجاجية العائمة',
    subtitle: 'تدرجات أرورا وزجاج مضبّب',
    swatch: 'linear-gradient(135deg, #0D3B35 0%, #172746 50%, #3E2744 100%)',
    defaults: {
      template: 'glass',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'emerald',
      frameStyle: 'none',
      textAlign: 'center',
      showOrnament: false,
      showQuoteMarks: true,
      textureType: 'grain',
      textureOpacity: 18,
      lightMode: 'none',
    },
  },
  {
    id: 'cinematic',
    label: 'السينمائي الدرامي',
    subtitle: 'إضاءة مسرحية وتحبّب فاخر',
    swatch: 'radial-gradient(circle at 50% 10%, rgba(255,244,214,0.42), #111216 42%, #050507 100%)',
    defaults: {
      template: 'cinematic',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'gold',
      frameStyle: 'none',
      textAlign: 'center',
      showOrnament: false,
      showQuoteMarks: false,
      textureType: 'grain',
      textureOpacity: 48,
      lightMode: 'top',
    },
  },
  {
    id: 'marble',
    label: 'الرخام والحبر',
    subtitle: 'عروق رخام وخطوط ذهبية',
    swatch: 'linear-gradient(128deg, #F8F5F0 0%, #DFDCD5 44%, #F2EEE7 62%, #C9B996 100%)',
    defaults: {
      template: 'marble',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'gold',
      marbleVariant: 'light',
      frameStyle: 'none',
      textAlign: 'center',
      showOrnament: false,
      showQuoteMarks: false,
      textureType: 'none',
      textureOpacity: 20,
      lightMode: 'none',
    },
  },
]

interface AccentTokens {
  primary: string
  secondary: string
  glow: string
  gradStart: string
  gradMid: string
  gradEnd: string
  orb1: string
  orb2: string
}

const ACCENT_MAP: Record<QuoteAccent, AccentTokens> = {
  gold: {
    primary: '#D4AF37',
    secondary: '#E8CC75',
    glow: 'rgba(212, 175, 55, 0.24)',
    gradStart: '#1C222B',
    gradMid: '#11161F',
    gradEnd: '#2B2012',
    orb1: 'rgba(212, 175, 55, 0.42)',
    orb2: 'rgba(54, 130, 118, 0.36)',
  },
  emerald: {
    primary: '#4CC19D',
    secondary: '#8BD8BF',
    glow: 'rgba(59, 163, 133, 0.26)',
    gradStart: '#114A3E',
    gradMid: '#0A2922',
    gradEnd: '#061714',
    orb1: 'rgba(60, 190, 150, 0.44)',
    orb2: 'rgba(212, 175, 55, 0.32)',
  },
  terracotta: {
    primary: '#D98B5F',
    secondary: '#EBB696',
    glow: 'rgba(217, 139, 95, 0.24)',
    gradStart: '#381E19',
    gradMid: '#211214',
    gradEnd: '#140B0C',
    orb1: 'rgba(222, 136, 86, 0.44)',
    orb2: 'rgba(130, 86, 172, 0.34)',
  },
  sapphire: {
    primary: '#5DA9FF',
    secondary: '#9AC9FF',
    glow: 'rgba(93, 169, 255, 0.26)',
    gradStart: '#132B4D',
    gradMid: '#0A1830',
    gradEnd: '#060D1D',
    orb1: 'rgba(93, 169, 255, 0.44)',
    orb2: 'rgba(72, 185, 150, 0.34)',
  },
  rose: {
    primary: '#E08A9A',
    secondary: '#F2B8C2',
    glow: 'rgba(224, 138, 154, 0.24)',
    gradStart: '#3A1C27',
    gradMid: '#211119',
    gradEnd: '#120A0F',
    orb1: 'rgba(224, 138, 154, 0.44)',
    orb2: 'rgba(155, 128, 224, 0.34)',
  },
}

/* =========================================================
   Color Helpers
   ========================================================= */

function parseHexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '')
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16)
    const g = parseInt(clean[1] + clean[1], 16)
    const b = parseInt(clean[2] + clean[2], 16)
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null
    return [r, g, b]
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16)
    const g = parseInt(clean.slice(2, 4), 16)
    const b = parseInt(clean.slice(4, 6), 16)
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null
    return [r, g, b]
  }
  return null
}

function isLightHex(hex: string): boolean {
  const rgb = parseHexToRgb(hex)
  if (!rgb) return false
  const [r, g, b] = rgb
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62
}

function shiftHex(hex: string, amount: number): string {
  const rgb = parseHexToRgb(hex)
  if (!rgb) return hex
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
  const [r, g, b] = rgb.map((v) => clamp(v + amount))
  return `rgb(${r}, ${g}, ${b})`
}

/* =========================================================
   Custom Photo Background Image Cache & Cover Renderer
   ========================================================= */

const loadedImageCache = new Map<string, HTMLImageElement>()

export function preloadCardImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null)
  const cached = loadedImageCache.get(src)
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return Promise.resolve(cached)
  }
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      loadedImageCache.set(src, img)
      resolve(img)
    }
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function drawCustomBackgroundPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
  blurPx: number,
  overlayPercent: number
): void {
  // Cover-fit calculation with overscan bleed so blurred edges never show transparency
  const overscan = blurPx > 0 ? blurPx * 2.4 : 0
  const targetW = width + overscan * 2
  const targetH = height + overscan * 2
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight)
  const canvasRatio = targetW / Math.max(1, targetH)

  let drawW: number
  let drawH: number
  if (imgRatio > canvasRatio) {
    drawH = targetH
    drawW = targetH * imgRatio
  } else {
    drawW = targetW
    drawH = targetW / imgRatio
  }

  const dx = (width - drawW) / 2
  const dy = (height - drawH) / 2

  ctx.save()
  ctx.fillStyle = '#07090D'
  ctx.fillRect(0, 0, width, height)
  if (blurPx > 0) {
    try {
      ctx.filter = `blur(${blurPx}px)`
    } catch {
      // Fallback
    }
  }
  ctx.drawImage(img, dx, dy, drawW, drawH)
  ctx.filter = 'none'

  // Smooth Dark Overlay + subtle edge vignette for guaranteed Quran/Hadith legibility
  const ov = Math.max(0, Math.min(95, overlayPercent)) / 100
  if (ov > 0) {
    ctx.fillStyle = `rgba(6, 8, 12, ${ov})`
    ctx.fillRect(0, 0, width, height)
  }

  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.25,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72
  )
  vig.addColorStop(0, 'rgba(0,0,0,0)')
  vig.addColorStop(1, `rgba(0,0,0,${Math.min(0.55, 0.18 + ov * 0.35)})`)
  ctx.fillStyle = vig
  ctx.fillRect(0, 0, width, height)
  ctx.restore()
}

/* =========================================================
   Typography & Emblem Helpers
   ========================================================= */

function wrapArabicText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.replace(/\r/g, '').split('\n')
  const lines: string[] = []

  for (const para of paragraphs) {
    const trimmed = para.trim()
    if (!trimmed) {
      if (lines.length > 0 && lines[lines.length - 1] !== '') lines.push('')
      continue
    }
    const words = trimmed.split(/\s+/)
    let currentLine = words[0]

    for (let i = 1; i < words.length; i++) {
      const testLine = `${currentLine} ${words[i]}`
      if (ctx.measureText(testLine).width <= maxWidth) {
        currentLine = testLine
      } else {
        lines.push(currentLine)
        currentLine = words[i]
      }
    }
    lines.push(currentLine)
  }

  return lines
}

/** Compact iconic Mishkah arch lantern emblem matching BrandLogo.tsx */
function drawMishkahArchEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  color: string,
  cutoutColor: string,
  alpha = 1
) {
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

function drawRoundedPill(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  label: string,
  font: string,
  bgColor: string,
  borderColor: string,
  textColor: string
) {
  ctx.save()
  ctx.font = font
  const tw = ctx.measureText(label).width
  const pw = tw + 56
  const ph = 46
  ctx.beginPath()
  ctx.roundRect(cx - pw / 2, cy - ph / 2, pw, ph, ph / 2)
  ctx.fillStyle = bgColor
  ctx.fill()
  ctx.strokeStyle = borderColor
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.fillStyle = textColor
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.direction = 'rtl'
  ctx.fillText(label, cx, cy + 1)
  ctx.restore()
}

/** Optional extra frame overlay when user explicitly chooses a frame style */
function drawOptionalExtraFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  frameStyle: QuoteFrameStyle,
  color: string,
  cutoutBg: string,
  isPaper: boolean,
  isStory: boolean,
  isLandscape: boolean
) {
  if (frameStyle === 'none') return
  const pad = isStory ? 62 : isLandscape ? 40 : 50
  ctx.save()
  ctx.strokeStyle = color

  if (frameStyle === 'thin') {
    ctx.globalAlpha = isPaper ? 0.36 : 0.32
    ctx.lineWidth = 1.5
    ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2)
  } else if (frameStyle === 'editorial') {
    ctx.fillStyle = color
    ctx.globalAlpha = 0.85
    const barH = Math.round(height * 0.4)
    ctx.beginPath()
    ctx.roundRect(width - (isStory ? 72 : 64), (height - barH) / 2, 5, barH, 3)
    ctx.fill()
  } else if (frameStyle === 'arch') {
    const topArchY = pad + (isLandscape ? 58 : isStory ? 148 : 96)
    ctx.globalAlpha = isPaper ? 0.42 : 0.38
    ctx.lineWidth = 2.2
    ctx.beginPath()
    ctx.moveTo(pad, height - pad)
    ctx.lineTo(pad, topArchY + 58)
    ctx.quadraticCurveTo(pad, topArchY - 22, width / 2, pad)
    ctx.quadraticCurveTo(width - pad, topArchY - 22, width - pad, topArchY + 58)
    ctx.lineTo(width - pad, height - pad)
    ctx.closePath()
    ctx.stroke()
  } else if (frameStyle === 'manuscript') {
    ctx.globalAlpha = isPaper ? 0.5 : 0.44
    ctx.lineWidth = 2.4
    ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.globalAlpha = isPaper ? 0.28 : 0.24
    ctx.lineWidth = 1.3
    ctx.strokeRect(pad + 16, pad + 16, width - (pad + 16) * 2, height - (pad + 16) * 2)
  } else {
    // geometric corners
    ctx.globalAlpha = isPaper ? 0.32 : 0.28
    ctx.lineWidth = 1.4
    ctx.strokeRect(pad + 12, pad + 12, width - (pad + 12) * 2, height - (pad + 12) * 2)
    ctx.globalAlpha = 0.65
    ctx.lineWidth = 2
    const c = 44
    for (const [x, y, sx, sy] of [
      [pad, pad, 1, 1],
      [width - pad, pad, -1, 1],
      [pad, height - pad, 1, -1],
      [width - pad, height - pad, -1, -1],
    ] as const) {
      ctx.beginPath()
      ctx.moveTo(x, y + sy * c)
      ctx.lineTo(x, y)
      ctx.lineTo(x + sx * c, y)
      ctx.stroke()
    }
    ctx.fillStyle = cutoutBg
    ctx.strokeStyle = color
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.arc(width / 2, pad + 12, 4.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}

/** Clean bottom platform signature: small Mishkah arch icon + «مِشكاة  ·  MISHKAH» */
function drawMishkahSignature(
  ctx: CanvasRenderingContext2D,
  width: number,
  y: number,
  color: string,
  cutoutColor: string,
  isLight: boolean,
  isStory: boolean,
  isLandscape: boolean,
  publisherName?: string
) {
  ctx.save()
  const fontSize = isStory ? 22 : isLandscape ? 17 : 19
  const iconScale = isStory ? 0.56 : isLandscape ? 0.44 : 0.49
  const alpha = isLight ? 0.78 : 0.84
  const gap = isStory ? 14 : 11

  const pub = publisherName?.trim()
  const arabicText = pub ? `${pub}  ·  مِشكاة` : 'مِشكاة'
  const latinText = pub ? '' : 'MISHKAH'
  const dotText = pub ? '' : '·'

  const arabicFont = `600 ${fontSize + 2}px "Amiri", "IBM Plex Sans Arabic", serif`
  const sepFont = `400 ${fontSize - 2}px "IBM Plex Sans Arabic", system-ui, sans-serif`
  const latinFont = `600 ${Math.round(fontSize * 0.66)}px "IBM Plex Sans Arabic", system-ui, sans-serif`

  ctx.font = arabicFont
  const wArabic = ctx.measureText(arabicText).width
  ctx.font = sepFont
  const wDot = dotText ? ctx.measureText(dotText).width + 18 : 0
  ctx.font = latinFont
  if (latinText && 'letterSpacing' in ctx) {
    ;(ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '2.5px'
  }
  const wLatin = latinText ? ctx.measureText(latinText).width + 2 : 0
  const iconW = 30 * iconScale

  const totalW = iconW + gap + wArabic + wDot + wLatin
  let cursorX = width / 2 + totalW / 2

  ctx.fillStyle = color
  ctx.globalAlpha = alpha
  ctx.textBaseline = 'middle'

  drawMishkahArchEmblem(ctx, cursorX - iconW / 2, y - 1, iconScale, color, cutoutColor, alpha)
  cursorX -= iconW + gap

  if ('letterSpacing' in ctx) {
    ;(ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px'
  }
  ctx.direction = 'rtl'
  ctx.textAlign = 'right'
  ctx.font = arabicFont
  ctx.fillText(arabicText, cursorX, y)
  cursorX -= wArabic

  if (dotText && latinText) {
    ctx.globalAlpha = alpha * 0.55
    ctx.textAlign = 'center'
    ctx.font = sepFont
    ctx.fillText(dotText, cursorX - wDot / 2, y)
    cursorX -= wDot

    ctx.globalAlpha = alpha * 0.88
    ctx.direction = 'ltr'
    ctx.textAlign = 'right'
    ctx.font = latinFont
    if ('letterSpacing' in ctx) {
      ;(ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '2.5px'
    }
    ctx.fillText(latinText, cursorX, y + 1)
    if ('letterSpacing' in ctx) {
      ;(ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px'
    }
  }

  ctx.restore()
}

export async function ensureFontsLoaded(): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts) {
    try {
      await Promise.all([
        document.fonts.load('400 48px "Amiri Quran"'),
        document.fonts.load('400 48px "Amiri"'),
        document.fonts.load('700 48px "Amiri"'),
        document.fonts.load('400 48px "Noto Naskh Arabic"'),
        document.fonts.load('600 48px "Noto Naskh Arabic"'),
        document.fonts.load('400 48px "Aref Ruqaa"'),
        document.fonts.load('700 48px "Aref Ruqaa"'),
        document.fonts.load('400 48px "Scheherazade New"'),
        document.fonts.load('700 48px "Scheherazade New"'),
        document.fonts.load('500 28px "IBM Plex Sans Arabic"'),
        document.fonts.load('600 28px "IBM Plex Sans Arabic"'),
      ])
      await document.fonts.ready
    } catch {
      // Fallback safely
    }
  }
}

/* =========================================================
   Main Canvas Renderer
   ========================================================= */

export function renderQuoteCardToCanvas(
  canvas: HTMLCanvasElement,
  config: QuoteCardConfig,
  options?: { isExport?: boolean; customImageEl?: HTMLImageElement | null }
): void {
  const dims = QUOTE_FORMAT_DIMENSIONS[config.format] || QUOTE_FORMAT_DIMENSIONS.square
  const width = dims.width
  const height = dims.height
  canvas.width = width
  canvas.height = height

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const tpl = resolveTemplate(config.template)
  const accent = ACCENT_MAP[config.accent] || ACCENT_MAP.gold
  const isStory = config.format === 'story'
  const isLandscape = config.format === 'landscape'
  const isPortrait = config.format === 'portrait'

  const customPhotoSrc = config.customBgImage?.trim() || ''
  const customPhotoEl =
    options?.customImageEl || (customPhotoSrc ? loadedImageCache.get(customPhotoSrc) || null : null)
  const hasCustomPhoto = Boolean(customPhotoEl && customPhotoEl.complete && customPhotoEl.naturalWidth > 0)

  const customBgHex = !hasCustomPhoto ? config.customBgColor?.trim() || '' : ''
  const bgPresetId =
    !hasCustomPhoto && !customBgHex && config.bgPreset && config.bgPreset !== 'template-default'
      ? config.bgPreset
      : null
  const customBgDef = bgPresetId ? QUOTE_BG_PRESETS.find((b) => b.id === bgPresetId) : null
  const hasColorOverride = Boolean(customBgHex || customBgDef)
  const hasCustomBg = hasCustomPhoto || hasColorOverride

  const marbleVariant = config.marbleVariant || 'light'

  const isLightTheme = hasCustomPhoto
    ? false
    : customBgHex
      ? isLightHex(customBgHex)
      : customBgDef
        ? customBgDef.isLight
        : tpl === 'manuscript' || (tpl === 'marble' && marbleVariant === 'light')

  const defaultInk = isLightTheme ? '#231A12' : '#F6F0E6'
  const inkPrimary = config.customTextColor?.trim() || defaultInk
  const inkMuted = isLightTheme ? '#6B5844' : 'rgba(246, 240, 230, 0.78)'

  const defaultFrameColor = isLightTheme
    ? config.accent === 'emerald'
      ? '#1E6B55'
      : config.accent === 'terracotta'
        ? '#9B5232'
        : config.accent === 'sapphire'
          ? '#1E5CA8'
          : config.accent === 'rose'
            ? '#9F3C56'
            : '#946A28'
    : tpl === 'verify'
      ? '#4CC19D'
      : tpl === 'eclipse'
        ? '#E8D5A8'
        : accent.primary
  const frameColor = config.customAccentColor?.trim() || defaultFrameColor

  const cutoutBg = hasCustomPhoto
    ? '#0D0F14'
    : customBgHex
      ? customBgHex
      : customBgDef
        ? customBgDef.stops[1]
        : tpl === 'manuscript'
          ? '#F2E3C6'
          : tpl === 'marble'
            ? marbleVariant === 'light'
              ? '#F3EFE8'
              : '#14171D'
            : tpl === 'eclipse'
              ? '#060C1A'
              : tpl === 'andalusian'
                ? accent.gradMid
                : '#0C0F16'

  // ---------------------------------------------------------
  // 1. Base Background (Custom Photo / Override Color / Artwork)
  // ---------------------------------------------------------
  if (hasCustomPhoto && customPhotoEl) {
    drawCustomBackgroundPhoto(
      ctx,
      customPhotoEl,
      width,
      height,
      config.customBgBlur ?? 4,
      config.customBgOverlay ?? 52
    )
  } else if (customBgHex && tpl !== 'verify') {
    const grad = ctx.createLinearGradient(0, 0, width, height)
    grad.addColorStop(0, shiftHex(customBgHex, isLightTheme ? 6 : 12))
    grad.addColorStop(0.52, customBgHex)
    grad.addColorStop(1, shiftHex(customBgHex, isLightTheme ? -10 : -14))
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, width, height)
  } else if (customBgDef && tpl !== 'verify') {
    const grad = ctx.createLinearGradient(0, 0, width, height)
    grad.addColorStop(0, customBgDef.stops[0])
    grad.addColorStop(0.5, customBgDef.stops[1])
    grad.addColorStop(1, customBgDef.stops[2])
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, width, height)
    if (customBgDef.glow) {
      const o1 = ctx.createRadialGradient(
        width * 0.78,
        height * 0.2,
        16,
        width * 0.78,
        height * 0.2,
        Math.max(width, height) * 0.56
      )
      o1.addColorStop(0, customBgDef.glow)
      o1.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = o1
      ctx.fillRect(0, 0, width, height)
    }
    if (customBgDef.glow2) {
      const o2 = ctx.createRadialGradient(
        width * 0.2,
        height * 0.82,
        16,
        width * 0.2,
        height * 0.82,
        Math.max(width, height) * 0.52
      )
      o2.addColorStop(0, customBgDef.glow2)
      o2.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = o2
      ctx.fillRect(0, 0, width, height)
    }
  }

  // ---------------------------------------------------------
  // 2. Render Signature Artistic Template Layer
  // ---------------------------------------------------------
  switch (tpl) {
    case 'mihrab':
      if (!hasCustomBg) {
        drawMihrabArtwork(ctx, width, height, frameColor, isStory, isLandscape)
      } else {
        // Still overlay the crisp architectural arch + subtle volumetric beam over custom photo/color!
        ctx.save()
        ctx.globalAlpha = hasCustomPhoto ? 0.65 : 0.9
        const beam = ctx.createRadialGradient(width / 2, height * 0.08, 20, width / 2, height * 0.36, Math.max(width, height) * 0.58)
        beam.addColorStop(0, `${frameColor}45`)
        beam.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = beam
        ctx.fillRect(0, 0, width, height)
        ctx.restore()
        drawOptionalExtraFrame(ctx, width, height, 'arch', frameColor, cutoutBg, isLightTheme, isStory, isLandscape)
      }
      break

    case 'manuscript':
      drawManuscriptArtwork(ctx, width, height, frameColor, isStory, isLandscape, hasCustomBg)
      break

    case 'editorial':
      drawEditorialArtwork(
        ctx,
        width,
        height,
        config.quote || '',
        frameColor,
        isLightTheme,
        isStory,
        isLandscape,
        hasCustomBg
      )
      break

    case 'eclipse':
      drawEclipseArtwork(ctx, width, height, frameColor, isStory, isLandscape, hasCustomBg)
      break

    case 'andalusian':
      drawAndalusianArtwork(
        ctx,
        width,
        height,
        frameColor,
        accent.gradStart,
        accent.gradMid,
        accent.gradEnd,
        isStory,
        isLandscape,
        hasCustomBg
      )
      break

    case 'glass':
      drawAuroraGlassArtwork(
        ctx,
        width,
        height,
        frameColor,
        accent.orb1,
        accent.orb2,
        isStory,
        isLandscape,
        isLightTheme,
        hasCustomBg
      )
      break

    case 'cinematic':
      drawCinematicArtwork(ctx, width, height, frameColor, isStory, isLandscape, hasCustomBg)
      break

    case 'marble':
      drawMarbleArtwork(
        ctx,
        width,
        height,
        marbleVariant,
        frameColor,
        isStory,
        isLandscape,
        hasCustomBg
      )
      break

    case 'verify':
      if (!hasCustomBg) {
        const vBg = ctx.createLinearGradient(0, 0, width, height)
        vBg.addColorStop(0, '#10141B')
        vBg.addColorStop(0.55, '#0B0E14')
        vBg.addColorStop(1, '#0C1A16')
        ctx.fillStyle = vBg
        ctx.fillRect(0, 0, width, height)
        const vGlow = ctx.createRadialGradient(width * 0.5, height * 0.68, 20, width * 0.5, height * 0.68, 480)
        vGlow.addColorStop(0, 'rgba(72, 179, 146, 0.16)')
        vGlow.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = vGlow
        ctx.fillRect(0, 0, width, height)
      }
      break
  }

  // Optional extra user-selected frame on top (only when user turns on ornament override)
  if (config.showOrnament && config.frameStyle && config.frameStyle !== 'none') {
    drawOptionalExtraFrame(
      ctx,
      width,
      height,
      config.frameStyle,
      frameColor,
      cutoutBg,
      isLightTheme,
      isStory,
      isLandscape
    )
  }

  // ---------------------------------------------------------
  // 3. Dedicated Verify Comparison Layout vs Artistic Quote Layout
  // ---------------------------------------------------------
  const fontFamily: QuoteFontFamily = config.fontFamily || 'amiri'
  const fontStack = QUOTE_FONT_STACK[fontFamily] || QUOTE_FONT_STACK.amiri
  const lineHeightFactor =
    (FONT_BASE_LINE_HEIGHT[fontFamily] || 1.72) * (config.lineHeightMultiplier || 1.0)

  if (tpl === 'verify') {
    const topBadgeY = isStory ? 190 : 138
    drawRoundedPill(
      ctx,
      width / 2,
      topBadgeY,
      config.badgeLabel || 'مرصد التثبّت · منتشر ولا يصح',
      `600 ${isStory ? 26 : 22}px "IBM Plex Sans Arabic", system-ui, sans-serif`,
      'rgba(212, 85, 102, 0.14)',
      'rgba(212, 85, 102, 0.44)',
      '#EE96A1'
    )

    const wrongText = config.spreadText?.trim() || ''
    const boxPadX = 110
    const boxW = width - boxPadX * 2
    const wrongBoxTop = isStory ? 310 : 210
    const wrongBoxH = isStory ? 380 : 230

    ctx.save()
    ctx.fillStyle = 'rgba(212, 85, 102, 0.08)'
    ctx.strokeStyle = 'rgba(212, 85, 102, 0.28)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.roundRect(boxPadX, wrongBoxTop, boxW, wrongBoxH, 24)
    ctx.fill()
    ctx.stroke()

    ctx.direction = 'rtl'
    ctx.textAlign = 'center'
    ctx.font = `600 ${isStory ? 24 : 21}px "IBM Plex Sans Arabic", system-ui, sans-serif`
    ctx.fillStyle = '#EE96A1'
    ctx.fillText(`المنتشر (${config.rulingLabel || 'لا يصح'})`, width / 2, wrongBoxTop + (isStory ? 62 : 48))

    if (wrongText) {
      ctx.font = `400 ${isStory ? 44 : 36}px "Amiri", Georgia, serif`
      ctx.fillStyle = 'rgba(244, 238, 227, 0.85)'
      const wLines = wrapArabicText(ctx, `«${wrongText}»`, boxW - 88)
      const wLH = isStory ? 68 : 54
      let wy = wrongBoxTop + wrongBoxH / 2 + 16 - ((wLines.length - 1) * wLH) / 2
      for (const ln of wLines.slice(0, 3)) {
        ctx.fillText(ln, width / 2, wy)
        wy += wLH
      }
    }
    ctx.restore()

    drawRoundedPill(
      ctx,
      width / 2,
      isStory ? 790 : 515,
      'البديل الصحيح الثابت',
      `600 ${isStory ? 26 : 22}px "IBM Plex Sans Arabic", system-ui, sans-serif`,
      'rgba(72, 179, 146, 0.16)',
      'rgba(72, 179, 146, 0.45)',
      '#7ED3B7'
    )

    const altText = config.quote.trim()
    if (altText) {
      ctx.save()
      ctx.direction = 'rtl'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      let fs = isStory ? 54 : 44
      let lines: string[] = []
      let lh = 0
      const maxH = isStory ? 540 : 250
      while (fs >= 26) {
        ctx.font = `700 ${fs}px ${fontStack}`
        lines = wrapArabicText(ctx, `«${altText}»`, boxW - 40)
        lh = Math.round(fs * 1.65)
        if (lines.length * lh <= maxH) break
        fs -= 2
      }
      let y = (isStory ? 1130 : 695) - (lines.length * lh) / 2 + fs * 0.8
      ctx.fillStyle = inkPrimary
      for (const ln of lines) {
        ctx.fillText(ln, width / 2, y)
        y += lh
      }
      ctx.restore()
    }

    if (config.showMeta && config.author.trim()) {
      ctx.save()
      ctx.direction = 'rtl'
      ctx.textAlign = 'center'
      ctx.font = `600 ${isStory ? 28 : 23}px "IBM Plex Sans Arabic", system-ui, sans-serif`
      ctx.fillStyle = '#7ED3B7'
      ctx.fillText(config.author.trim(), width / 2, isStory ? height - 290 : height - 155)
      ctx.restore()
    }
  } else {
    const hasSourcePrimary = config.showMeta && Boolean(config.bookTitle.trim())
    const hasSourceSecondary = config.showMeta && Boolean(config.author.trim())
    const hasAnySource = hasSourcePrimary || hasSourceSecondary

    // Optional badge pill (e.g., Surah / Hijri occasion launched from Quran / Lunar / Adhkar)
    if (config.badgeLabel && (tpl === 'eclipse' || hasCustomPhoto)) {
      drawRoundedPill(
        ctx,
        width / 2,
        isStory ? 168 : isLandscape ? 78 : 118,
        config.badgeLabel,
        `500 ${isStory ? 24 : isLandscape ? 17 : 20}px "IBM Plex Sans Arabic", system-ui, sans-serif`,
        'rgba(10, 16, 30, 0.42)',
        `${frameColor}66`,
        frameColor
      )
    }

    // Elegant subtle quotation marks
    if (config.showQuoteMarks) {
      ctx.save()
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = `700 ${isStory ? 205 : isLandscape ? 128 : 168}px "Amiri", Georgia, serif`
      ctx.fillStyle = frameColor
      ctx.globalAlpha = isLightTheme ? 0.14 : tpl === 'glass' ? 0.2 : 0.15
      const qPadX = tpl === 'glass' ? 165 : tpl === 'editorial' ? 132 : isStory ? 168 : 148
      const qTopY = isStory ? 440 : isLandscape ? 210 : 290
      const qBotY = isStory ? height - 420 : isLandscape ? height - 210 : height - 290
      ctx.fillText('«', width - qPadX, qTopY)
      ctx.fillText('»', qPadX, qBotY)
      ctx.restore()
    }

    // Quote Body (NO filler defaults!)
    const rawQuote = config.quote.trim()
    const isEmptyPreview = !rawQuote && !options?.isExport
    const quoteText = rawQuote || (isEmptyPreview ? 'اكتب نص البطاقة هنا...' : '')

    // Template-tuned margins & vertical anchor so text harmonizes with the artwork!
    const isEditorial = tpl === 'editorial'
    const isMihrab = tpl === 'mihrab'
    const isGlass = tpl === 'glass'
    const isManuscript = tpl === 'manuscript'

    const sideMargin = isEditorial
      ? isStory
        ? 118
        : isLandscape
          ? 130
          : 118
      : isGlass
        ? isStory
          ? 148
          : isLandscape
            ? 162
            : 142
        : isMihrab
          ? isStory
            ? 162
            : isLandscape
              ? 220
              : 170
          : isManuscript
            ? isStory
              ? 152
              : isLandscape
                ? 150
                : 146
            : isStory
              ? 132
              : isLandscape
                ? 142
                : 122

    const align = config.textAlign || (isEditorial ? 'right' : 'center')
    const textX =
      align === 'right'
        ? width - sideMargin
        : align === 'left'
          ? sideMargin
          : width / 2

    if (quoteText) {
      const contentMaxWidth = width - sideMargin * 2
      const availableQuoteHeight = hasAnySource
        ? isStory
          ? 860
          : isPortrait
            ? 600
            : isLandscape
              ? 280
              : 430
        : isStory
          ? 1040
          : isPortrait
            ? 740
            : isLandscape
              ? 350
              : 540

      let fontSize = Math.round(
        config.fontSize * (isStory ? 1.12 : isLandscape ? 0.84 : isPortrait ? 1.04 : 1.0)
      )
      let lines: string[] = []
      let lineHeight = 0

      ctx.save()
      ctx.direction = 'rtl'
      ctx.textAlign = align
      ctx.textBaseline = 'alphabetic'

      while (fontSize >= 24) {
        ctx.font = `400 ${fontSize}px ${fontStack}`
        lines = wrapArabicText(ctx, quoteText, contentMaxWidth)
        lineHeight = Math.round(fontSize * lineHeightFactor)
        if (lines.length * lineHeight <= availableQuoteHeight) break
        fontSize -= 2
      }

      const totalBlockHeight = lines.length * lineHeight
      // Vertical harmony per artwork
      const baseCenterRatio = isMihrab
        ? hasAnySource
          ? 0.515
          : 0.54
        : isEditorial
          ? hasAnySource
            ? 0.45
            : 0.48
          : hasAnySource
            ? isLandscape
              ? 0.44
              : 0.465
            : isLandscape
              ? 0.47
              : 0.49

      let startY = height * baseCenterRatio - totalBlockHeight / 2 + fontSize * 0.82

      // Soft drop shadow on photo/dark backgrounds for razor-sharp pop
      if (hasCustomPhoto || (!isLightTheme && (isGlass || tpl === 'eclipse'))) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.45)'
        ctx.shadowBlur = hasCustomPhoto ? 22 : 18
        ctx.shadowOffsetY = 3
      }

      ctx.fillStyle = isEmptyPreview ? inkMuted : inkPrimary
      if (isEmptyPreview) ctx.globalAlpha = 0.48

      for (const line of lines) {
        if (line === '') {
          startY += lineHeight * 0.5
          continue
        }
        ctx.fillText(line, textX, startY)
        startY += lineHeight
      }
      ctx.restore()
    }

    // Optional Source ONLY rendered when user fills it in!
    if (hasAnySource) {
      const footerBaseY = isStory
        ? isGlass
          ? height - 300
          : isMihrab
            ? height - 290
            : height - 268
        : isLandscape
          ? isGlass
            ? height - 142
            : height - 134
          : isPortrait
            ? isMihrab
              ? height - 228
              : height - 212
            : isMihrab
              ? height - 196
              : height - 186

      if (isManuscript) {
        drawOrnateArabesqueDivider(ctx, width / 2, footerBaseY - 46, 86, frameColor)
      } else if (!isEditorial) {
        const dividerX =
          align === 'right'
            ? width - sideMargin - 46
            : align === 'left'
              ? sideMargin + 46
              : width / 2
        ctx.save()
        ctx.strokeStyle = frameColor
        ctx.globalAlpha = isLightTheme ? 0.42 : 0.48
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(dividerX - 46, footerBaseY - 40)
        ctx.lineTo(dividerX + 46, footerBaseY - 40)
        ctx.stroke()
        ctx.fillStyle = frameColor
        ctx.beginPath()
        ctx.arc(dividerX, footerBaseY - 40, 2.8, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }

      ctx.save()
      ctx.direction = 'rtl'
      ctx.textAlign = align
      ctx.textBaseline = 'middle'
      if (hasSourcePrimary && hasSourceSecondary) {
        ctx.font = `600 ${isStory ? 30 : isLandscape ? 22 : 25}px "IBM Plex Sans Arabic", system-ui, sans-serif`
        ctx.fillStyle = inkPrimary
        ctx.globalAlpha = 0.92
        ctx.fillText(config.bookTitle.trim(), textX, footerBaseY)
        ctx.font = `400 ${isStory ? 24 : isLandscape ? 18 : 20}px "IBM Plex Sans Arabic", system-ui, sans-serif`
        ctx.fillStyle = inkMuted
        ctx.globalAlpha = 1
        ctx.fillText(config.author.trim(), textX, footerBaseY + (isStory ? 40 : isLandscape ? 30 : 34))
      } else {
        const singleSource = config.bookTitle.trim() || config.author.trim()
        ctx.font = `500 ${isStory ? 28 : isLandscape ? 21 : 24}px "IBM Plex Sans Arabic", system-ui, sans-serif`
        ctx.fillStyle = inkMuted
        ctx.globalAlpha = 0.96
        ctx.fillText(singleSource, textX, footerBaseY + 8)
      }
      ctx.restore()
    } else if (isManuscript) {
      // Subtle arabesque divider below quote on manuscript even when source is empty
      const ornY = isStory ? height - 250 : isLandscape ? height - 134 : height - 188
      drawOrnateArabesqueDivider(ctx, width / 2, ornY, isLandscape ? 64 : 84, frameColor)
    }
  }

  // ---------------------------------------------------------
  // 4. Clean Platform Signature ONLY («مِشكاة · MISHKAH» + Mishkah icon)
  // ---------------------------------------------------------
  if (!config.anonymousCharity) {
    const brandY = isStory
      ? tpl === 'glass'
        ? height - 182
        : tpl === 'mihrab'
          ? height - 102
          : tpl === 'editorial'
            ? height - 138
            : height - 116
      : isLandscape
        ? tpl === 'glass'
          ? height - 92
          : tpl === 'mihrab'
            ? height - 52
            : height - 62
        : isPortrait
          ? tpl === 'glass'
            ? height - 126
            : tpl === 'mihrab'
              ? height - 74
              : height - 88
          : tpl === 'glass'
            ? height - 120
            : tpl === 'mihrab'
              ? height - 72
              : height - 84

    drawMishkahSignature(
      ctx,
      width,
      brandY,
      frameColor,
      cutoutBg,
      isLightTheme,
      isStory,
      isLandscape,
      config.publisherName
    )
  }

  // ---------------------------------------------------------
  // 5. Texture & Lighting Engine Overlay (unifies depth!)
  // ---------------------------------------------------------
  const textureType = config.textureType || 'none'
  const textureOpacity = config.textureOpacity ?? 26
  if (textureType !== 'none' && textureOpacity > 0) {
    drawTextureOverlay(ctx, width, height, textureType, textureOpacity, isLightTheme)
  }

  const lightMode = config.lightMode || (config.showSoftLight ? 'top' : 'none')
  if (lightMode !== 'none') {
    drawAmbientLighting(ctx, width, height, lightMode, frameColor, isLightTheme)
  }
}

export async function exportQuoteCardPng(
  config: QuoteCardConfig,
  filename = 'mishkah-card'
): Promise<void> {
  await ensureFontsLoaded()
  const customImageEl = config.customBgImage ? await preloadCardImage(config.customBgImage) : null
  const canvas = document.createElement('canvas')
  renderQuoteCardToCanvas(canvas, config, { isExport: true, customImageEl })
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('تعذر توليد الصورة'))
          return
        }
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        const safe = filename
          .replace(/[<>:"/\\|?*]/g, '')
          .trim()
          .replace(/\s+/g, '-')
          .slice(0, 60)
        a.download = `${safe || 'mishkah-card'}-${config.format}.png`
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        setTimeout(() => URL.revokeObjectURL(url), 1200)
        resolve()
      },
      'image/png',
      1.0
    )
  })
}

export async function copyQuoteCardToClipboard(config: QuoteCardConfig): Promise<boolean> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
    return false
  }
  await ensureFontsLoaded()
  const customImageEl = config.customBgImage ? await preloadCardImage(config.customBgImage) : null
  const canvas = document.createElement('canvas')
  renderQuoteCardToCanvas(canvas, config, { isExport: true, customImageEl })
  return new Promise((resolve) => {
    canvas.toBlob(async (blob) => {
      if (!blob) return resolve(false)
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
        resolve(true)
      } catch {
        resolve(false)
      }
    }, 'image/png')
  })
}
