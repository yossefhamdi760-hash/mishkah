import type {
  QuoteAccent,
  QuoteBgPreset,
  QuoteCardConfig,
  QuoteFontFamily,
  QuoteFormat,
  QuoteFrameStyle,
  QuoteTemplate,
} from '../types'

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

export interface BgPresetDef {
  id: QuoteBgPreset
  label: string
  swatch: string
  isLight: boolean
  stops: [string, string, string]
  glow?: string
  glow2?: string
  noiseAlpha: number
}

export const QUOTE_BG_PRESETS: BgPresetDef[] = [
  {
    id: 'template-default',
    label: 'افتراضي القالب',
    swatch: 'linear-gradient(135deg,#222733,#0D1017)',
    isLight: false,
    stops: ['#1B1F27', '#0E1117', '#08090C'],
    noiseAlpha: 0.028,
  },
  {
    id: 'midnight-gold',
    label: 'ليل وذهب',
    swatch: 'linear-gradient(135deg,#161E2E,#080A10)',
    isLight: false,
    stops: ['#182032', '#0D111D', '#07090F'],
    glow: 'rgba(212,175,55,0.22)',
    noiseAlpha: 0.026,
  },
  {
    id: 'deep-emerald',
    label: 'زمرد عميق',
    swatch: 'linear-gradient(135deg,#104237,#061915)',
    isLight: false,
    stops: ['#124439', '#0A2721', '#061513'],
    glow: 'rgba(72,179,146,0.24)',
    glow2: 'rgba(212,175,55,0.12)',
    noiseAlpha: 0.028,
  },
  {
    id: 'royal-navy',
    label: 'كحلي ليلي',
    swatch: 'linear-gradient(135deg,#152A54,#070E22)',
    isLight: false,
    stops: ['#1A3160', '#0D1A36', '#060C1A'],
    glow: 'rgba(93,169,255,0.22)',
    noiseAlpha: 0.026,
  },
  {
    id: 'desert-twilight',
    label: 'عقيق دافئ',
    swatch: 'linear-gradient(135deg,#42231D,#140B0E)',
    isLight: false,
    stops: ['#4B2921', '#241517', '#110A0E'],
    glow: 'rgba(224,148,96,0.24)',
    noiseAlpha: 0.03,
  },
  {
    id: 'warm-parchment',
    label: 'ورق المصحف',
    swatch: 'linear-gradient(135deg,#FAF3E4,#E5D2AE)',
    isLight: true,
    stops: ['#FBF5E8', '#F2E5CB', '#E5D2AE'],
    glow: 'rgba(182,135,58,0.12)',
    noiseAlpha: 0.06,
  },
  {
    id: 'pure-ivory',
    label: 'عاجي نقي',
    swatch: 'linear-gradient(135deg,#FFFFFF,#F2EFE8)',
    isLight: true,
    stops: ['#FFFFFF', '#FAF8F3', '#F0ECE3'],
    noiseAlpha: 0.02,
  },
  {
    id: 'sage-mist',
    label: 'نعناع هادئ',
    swatch: 'linear-gradient(135deg,#EFF7F3,#CBE0D5)',
    isLight: true,
    stops: ['#F2F8F5', '#E2F0E8', '#CAE0D5'],
    noiseAlpha: 0.04,
  },
  {
    id: 'amber-glow',
    label: 'كريمي عنبري',
    swatch: 'linear-gradient(135deg,#FFF9EE,#F1DFBA)',
    isLight: true,
    stops: ['#FFFAF0', '#F8EBD0', '#EED9AE'],
    glow: 'rgba(212,175,55,0.18)',
    noiseAlpha: 0.045,
  },
  {
    id: 'aurora-plum',
    label: 'أرجواني هادئ',
    swatch: 'linear-gradient(135deg,#37224C,#0D0816)',
    isLight: false,
    stops: ['#3A2450', '#1E142D', '#0D0816'],
    glow: 'rgba(180,140,226,0.24)',
    noiseAlpha: 0.028,
  },
  {
    id: 'obsidian-paper',
    label: 'فحمي مطفي',
    swatch: 'linear-gradient(135deg,#282C34,#121418)',
    isLight: false,
    stops: ['#2A2E36', '#1D2026', '#13151A'],
    glow: 'rgba(255,248,230,0.08)',
    noiseAlpha: 0.048,
  },
  {
    id: 'mist-slate',
    label: 'رمادي عصري',
    swatch: 'linear-gradient(135deg,#EEF1F5,#D4DCE6)',
    isLight: true,
    stops: ['#F4F6F9', '#E6EBF1', '#D5DDE7'],
    noiseAlpha: 0.03,
  },
]

export interface TemplatePresetDef {
  id: QuoteTemplate
  label: string
  subtitle: string
  swatch: string
  defaults: Partial<QuoteCardConfig>
}

export const QUOTE_TEMPLATE_PRESETS: TemplatePresetDef[] = [
  {
    id: 'dark',
    label: 'ليلي فاخر',
    subtitle: 'داكن مع ذهب ناعم',
    swatch: 'linear-gradient(135deg, #1E232E 0%, #090B10 65%, #2B2214 100%)',
    defaults: {
      template: 'dark',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'gold',
      frameStyle: 'geometric',
      showOrnament: true,
      showQuoteMarks: true,
      showSoftLight: true,
    },
  },
  {
    id: 'paper',
    label: 'ورق المصحف',
    subtitle: 'تراثي كريمي دافئ',
    swatch: 'linear-gradient(135deg, #FBF5E8 0%, #F0E1C5 60%, #DFC89D 100%)',
    defaults: {
      template: 'paper',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'gold',
      frameStyle: 'geometric',
      showOrnament: true,
      showQuoteMarks: true,
      showSoftLight: true,
    },
  },
  {
    id: 'gradient',
    label: 'زمردي هادئ',
    subtitle: 'هوية مِشكاة الرسمية',
    swatch: 'linear-gradient(135deg, #144A3E 0%, #0B2A23 55%, #071916 100%)',
    defaults: {
      template: 'gradient',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'emerald',
      frameStyle: 'arch',
      showOrnament: true,
      showQuoteMarks: true,
      showSoftLight: true,
    },
  },
  {
    id: 'lunar',
    label: 'فضاء كوني',
    subtitle: 'سماء ليلية ونجوم',
    swatch: 'linear-gradient(180deg, #060C1A 0%, #10203E 58%, #070C17 100%)',
    defaults: {
      template: 'lunar',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'gold',
      frameStyle: 'thin',
      showOrnament: true,
      showQuoteMarks: false,
      showSoftLight: true,
    },
  },
  {
    id: 'minimal',
    label: 'تبسيطي أبيض',
    subtitle: 'نظيف وعصري جداً',
    swatch: 'linear-gradient(135deg, #FFFFFF 0%, #F5F2EB 100%)',
    defaults: {
      template: 'minimal',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'emerald',
      frameStyle: 'none',
      showOrnament: false,
      showQuoteMarks: true,
      showSoftLight: false,
    },
  },
  {
    id: 'glass',
    label: 'زجاجي عصري',
    subtitle: 'تدرجات ناعمة وزجاج',
    swatch: 'linear-gradient(135deg, #113530 0%, #1D2542 52%, #3D2B1F 100%)',
    defaults: {
      template: 'glass',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'emerald',
      frameStyle: 'none',
      showOrnament: false,
      showQuoteMarks: true,
      showSoftLight: true,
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
    glow: 'rgba(212, 175, 55, 0.22)',
    gradStart: '#1C222B',
    gradMid: '#131720',
    gradEnd: '#2A2013',
    orb1: 'rgba(212, 175, 55, 0.34)',
    orb2: 'rgba(65, 118, 108, 0.28)',
  },
  emerald: {
    primary: '#4CC19D',
    secondary: '#8BD8BF',
    glow: 'rgba(59, 163, 133, 0.25)',
    gradStart: '#12463A',
    gradMid: '#0A2822',
    gradEnd: '#0D201D',
    orb1: 'rgba(62, 185, 146, 0.36)',
    orb2: 'rgba(212, 175, 55, 0.24)',
  },
  terracotta: {
    primary: '#D98B5F',
    secondary: '#EBB696',
    glow: 'rgba(217, 139, 95, 0.24)',
    gradStart: '#341D19',
    gradMid: '#1F1314',
    gradEnd: '#2C2016',
    orb1: 'rgba(222, 136, 86, 0.36)',
    orb2: 'rgba(130, 86, 152, 0.24)',
  },
  sapphire: {
    primary: '#5DA9FF',
    secondary: '#9AC9FF',
    glow: 'rgba(93, 169, 255, 0.25)',
    gradStart: '#132746',
    gradMid: '#0B162B',
    gradEnd: '#1A273D',
    orb1: 'rgba(93, 169, 255, 0.36)',
    orb2: 'rgba(72, 179, 146, 0.26)',
  },
  rose: {
    primary: '#E08A9A',
    secondary: '#F2B8C2',
    glow: 'rgba(224, 138, 154, 0.24)',
    gradStart: '#351B25',
    gradMid: '#1E1118',
    gradEnd: '#2A1B22',
    orb1: 'rgba(224, 138, 154, 0.36)',
    orb2: 'rgba(155, 128, 224, 0.24)',
  },
}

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
  // Relative perceived luminance
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.62
}

function shiftHex(hex: string, amount: number): string {
  const rgb = parseHexToRgb(hex)
  if (!rgb) return hex
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
  const [r, g, b] = rgb.map((v) => clamp(v + amount))
  return `rgb(${r}, ${g}, ${b})`
}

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

function drawPaperNoise(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  alpha: number,
  lightMode: boolean
) {
  const step = 3
  let seed = 1337
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
  ctx.save()
  ctx.fillStyle = lightMode ? `rgba(74, 52, 28, ${alpha})` : `rgba(255, 248, 232, ${alpha})`
  for (let y = 0; y < height; y += step * 2) {
    for (let x = 0; x < width; x += step * 2) {
      if (rand() > 0.72) {
        const size = rand() > 0.8 ? 2 : 1.2
        ctx.fillRect(x + rand() * 3, y + rand() * 3, size, size)
      }
    }
  }
  ctx.restore()
}

function drawStarfield(ctx: CanvasRenderingContext2D, width: number, height: number, color: string) {
  let seed = 4242
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
  ctx.save()
  ctx.fillStyle = color
  for (let i = 0; i < 82; i++) {
    const x = rand() * width
    const y = rand() * height * 0.88
    const r = rand() > 0.88 ? 2.6 : rand() > 0.55 ? 1.55 : 0.95
    ctx.globalAlpha = 0.1 + rand() * 0.42
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()

    // Subtle 4-point twinkle on brightest stars
    if (r > 2.2) {
      ctx.globalAlpha = 0.28
      ctx.fillRect(x - 6, y - 0.55, 12, 1.1)
      ctx.fillRect(x - 0.55, y - 6, 1.1, 12)
    }
  }
  ctx.restore()
}

function drawCrescentMoonEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  bg: string
) {
  ctx.save()
  const glow = ctx.createRadialGradient(cx, cy, radius * 0.3, cx, cy, radius * 2.9)
  glow.addColorStop(0, `${color}40`)
  glow.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(cx, cy, radius * 2.9, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = bg
  ctx.beginPath()
  ctx.arc(cx - radius * 0.42, cy - radius * 0.16, radius * 0.86, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/** Draws the compact iconic Mishkah arch lantern emblem matching BrandLogo.tsx */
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

  // Pointed Islamic arch niche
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

  // Hanging chain line
  ctx.beginPath()
  ctx.moveTo(0, -19)
  ctx.lineTo(0, -8)
  ctx.lineWidth = 1.6
  ctx.stroke()

  // Luminous flame droplet
  ctx.beginPath()
  ctx.moveTo(0, -7)
  ctx.bezierCurveTo(-5.2, -0.5, -7.2, 4, -7.2, 8)
  ctx.arc(0, 8, 7.2, Math.PI, 0, true)
  ctx.bezierCurveTo(7.2, 4, 5.2, -0.5, 0, -7)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()

  // Flame inner core cutout
  ctx.beginPath()
  ctx.arc(0, 9.2, 2.3, 0, Math.PI * 2)
  ctx.fillStyle = cutoutColor
  ctx.fill()

  // Minimal pedestal line
  ctx.beginPath()
  ctx.moveTo(-19, 23)
  ctx.lineTo(19, 23)
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  ctx.stroke()

  ctx.restore()
}

/** Draws an 8-point Islamic geometric rosette corner star */
function drawEightPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  cutout: string
) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.fillStyle = cutout
  ctx.beginPath()
  ctx.arc(0, 0, radius * 1.15, 0, Math.PI * 2)
  ctx.fill()

  ctx.strokeStyle = color
  ctx.lineWidth = 1.5
  for (const rot of [0, Math.PI / 4]) {
    ctx.save()
    ctx.rotate(rot)
    const s = radius * 0.85
    ctx.strokeRect(-s, -s, s * 2, s * 2)
    ctx.restore()
  }

  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(0, 0, radius * 0.28, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/** Draws subtle Islamic geometric corner filigree L-brackets */
function drawIslamicCornerOrnament(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dirX: 1 | -1,
  dirY: 1 | -1,
  size: number,
  color: string
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(dirX, dirY)
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  ctx.beginPath()
  // Outer stepped corner
  ctx.moveTo(0, size)
  ctx.lineTo(0, 14)
  ctx.lineTo(14, 14)
  ctx.lineTo(14, 0)
  ctx.lineTo(size, 0)
  ctx.stroke()

  // Subtle inner square dot
  ctx.lineWidth = 1.2
  ctx.strokeRect(4, 4, 6, 6)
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
  const x = cx - pw / 2
  const y = cy - ph / 2
  const r = ph / 2

  ctx.beginPath()
  ctx.roundRect(x, y, pw, ph, r)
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

/**
 * Draws the clean bottom platform signature:
 * Small Mishkah arch icon + «مِشكاة  ·  MISHKAH» (or custom publisherName + «مِشكاة»)
 */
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
  const alpha = isLight ? 0.72 : 0.8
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
  let cursorX = width / 2 + totalW / 2 // RTL visual start (right side)

  ctx.fillStyle = color
  ctx.globalAlpha = alpha
  ctx.textBaseline = 'middle'

  // Draw small Mishkah lantern icon on the right (start in RTL)
  const iconCenterX = cursorX - iconW / 2
  drawMishkahArchEmblem(ctx, iconCenterX, y - 1, iconScale, color, cutoutColor, alpha)
  cursorX -= iconW + gap

  // Draw Arabic brand name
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

    ctx.globalAlpha = alpha * 0.85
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

export function renderQuoteCardToCanvas(
  canvas: HTMLCanvasElement,
  config: QuoteCardConfig,
  options?: { isExport?: boolean }
): void {
  const dims = QUOTE_FORMAT_DIMENSIONS[config.format] || QUOTE_FORMAT_DIMENSIONS.square
  const width = dims.width
  const height = dims.height
  canvas.width = width
  canvas.height = height

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const accent = ACCENT_MAP[config.accent] || ACCENT_MAP.gold
  const customBgHex = config.customBgColor?.trim() || ''
  const bgPresetId =
    !customBgHex && config.bgPreset && config.bgPreset !== 'template-default' ? config.bgPreset : null
  const customBgDef = bgPresetId ? QUOTE_BG_PRESETS.find((b) => b.id === bgPresetId) : null

  const isVerify = config.template === 'verify'
  const isGlass = config.template === 'glass' && !isVerify
  const isMinimal = config.template === 'minimal' && !customBgHex && !customBgDef
  const isPaper = customBgHex
    ? isLightHex(customBgHex)
    : customBgDef
      ? customBgDef.isLight
      : config.template === 'paper' || config.template === 'minimal'
  const isDark = !customBgHex && !customBgDef && config.template === 'dark'
  const isLunar = !customBgHex && !customBgDef && config.template === 'lunar'
  const isGradient = !customBgHex && !customBgDef && config.template === 'gradient'

  const isStory = config.format === 'story'
  const isLandscape = config.format === 'landscape'
  const isPortrait = config.format === 'portrait'

  const frameStyle: QuoteFrameStyle = config.frameStyle || 'geometric'
  const fontFamily: QuoteFontFamily = config.fontFamily || 'amiri'
  const fontStack = QUOTE_FONT_STACK[fontFamily] || QUOTE_FONT_STACK.amiri
  const lineHeightFactor =
    (FONT_BASE_LINE_HEIGHT[fontFamily] || 1.72) * (config.lineHeightMultiplier || 1.0)

  const defaultInk = isPaper ? '#241C14' : '#F4EEE3'
  const inkPrimary = config.customTextColor?.trim() || defaultInk
  const inkMuted = isPaper ? '#6A5845' : 'rgba(244, 238, 227, 0.72)'

  const defaultFrameColor = isPaper
    ? config.accent === 'emerald'
      ? '#1F6E58'
      : config.accent === 'terracotta'
        ? '#9B5232'
        : config.accent === 'sapphire'
          ? '#1E5CA8'
          : config.accent === 'rose'
            ? '#9F3C56'
            : '#8F6424'
    : isVerify
      ? '#4CC19D'
      : isLunar
        ? '#E6D4A6'
        : accent.primary
  const frameColor = config.customAccentColor?.trim() || defaultFrameColor

  const cutoutBg = customBgHex
    ? customBgHex
    : customBgDef
      ? customBgDef.stops[1]
      : isMinimal
        ? '#FAF8F3'
        : isPaper
          ? '#F2E5CB'
          : isLunar
            ? '#0A1326'
            : isGradient
              ? accent.gradMid
              : isGlass
                ? '#132128'
                : '#0E1117'

  // 1. Background Fill
  if (customBgHex && !isVerify) {
    const grad = ctx.createLinearGradient(0, 0, width, height)
    grad.addColorStop(0, shiftHex(customBgHex, isPaper ? 6 : 12))
    grad.addColorStop(0.52, customBgHex)
    grad.addColorStop(1, shiftHex(customBgHex, isPaper ? -10 : -14))
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, width, height)

    if (isGlass) {
      const o1 = ctx.createRadialGradient(width * 0.18, height * 0.22, 20, width * 0.18, height * 0.22, width * 0.65)
      o1.addColorStop(0, accent.orb1)
      o1.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = o1
      ctx.fillRect(0, 0, width, height)

      const o2 = ctx.createRadialGradient(width * 0.84, height * 0.78, 20, width * 0.84, height * 0.78, width * 0.65)
      o2.addColorStop(0, accent.orb2)
      o2.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = o2
      ctx.fillRect(0, 0, width, height)
    }

    drawPaperNoise(ctx, width, height, isPaper ? 0.03 : 0.025, isPaper)
  } else if (customBgDef && !isVerify) {
    const grad = ctx.createLinearGradient(0, 0, width, height)
    grad.addColorStop(0, customBgDef.stops[0])
    grad.addColorStop(0.5, customBgDef.stops[1])
    grad.addColorStop(1, customBgDef.stops[2])
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, width, height)

    if (customBgDef.glow) {
      const orb1 = ctx.createRadialGradient(
        width * 0.76,
        height * 0.2,
        20,
        width * 0.76,
        height * 0.2,
        Math.max(width, height) * 0.56
      )
      orb1.addColorStop(0, customBgDef.glow)
      orb1.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = orb1
      ctx.fillRect(0, 0, width, height)
    }
    if (customBgDef.glow2) {
      const orb2 = ctx.createRadialGradient(
        width * 0.2,
        height * 0.82,
        20,
        width * 0.2,
        height * 0.82,
        Math.max(width, height) * 0.5
      )
      orb2.addColorStop(0, customBgDef.glow2)
      orb2.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = orb2
      ctx.fillRect(0, 0, width, height)
    }

    drawPaperNoise(ctx, width, height, customBgDef.noiseAlpha, customBgDef.isLight)
  } else if (isGlass) {
    // Rich modern gradient mesh behind frosted glass panel
    const base = ctx.createLinearGradient(0, 0, width, height)
    base.addColorStop(0, accent.gradStart)
    base.addColorStop(0.5, '#0F1824')
    base.addColorStop(1, accent.gradEnd)
    ctx.fillStyle = base
    ctx.fillRect(0, 0, width, height)

    const orb1 = ctx.createRadialGradient(width * 0.18, height * 0.18, 24, width * 0.18, height * 0.18, width * 0.68)
    orb1.addColorStop(0, accent.orb1)
    orb1.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = orb1
    ctx.fillRect(0, 0, width, height)

    const orb2 = ctx.createRadialGradient(width * 0.86, height * 0.82, 24, width * 0.86, height * 0.82, width * 0.72)
    orb2.addColorStop(0, accent.orb2)
    orb2.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = orb2
    ctx.fillRect(0, 0, width, height)

    const orb3 = ctx.createRadialGradient(width * 0.78, height * 0.22, 10, width * 0.78, height * 0.22, width * 0.44)
    orb3.addColorStop(0, 'rgba(255, 250, 240, 0.08)')
    orb3.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = orb3
    ctx.fillRect(0, 0, width, height)

    drawPaperNoise(ctx, width, height, 0.022, false)
  } else if (isLunar) {
    const sky = ctx.createLinearGradient(0, 0, 0, height)
    sky.addColorStop(0, '#050B18')
    sky.addColorStop(0.46, '#0E1B34')
    sky.addColorStop(1, '#070D19')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, width, height)

    const moonHalo = ctx.createRadialGradient(
      width * 0.5,
      isStory ? 260 : isLandscape ? 120 : 190,
      16,
      width * 0.5,
      isStory ? 260 : isLandscape ? 120 : 190,
      Math.max(width, height) * 0.42
    )
    moonHalo.addColorStop(0, 'rgba(230, 212, 166, 0.22)')
    moonHalo.addColorStop(0.55, 'rgba(93, 140, 212, 0.08)')
    moonHalo.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = moonHalo
    ctx.fillRect(0, 0, width, height)

    drawStarfield(ctx, width, height, '#F4EBD3')
    drawPaperNoise(ctx, width, height, 0.02, false)
  } else if (isVerify) {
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

    drawPaperNoise(ctx, width, height, 0.026, false)
  } else if (isDark) {
    const bgGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.26,
      40,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.85
    )
    bgGrad.addColorStop(0, '#1B2029')
    bgGrad.addColorStop(0.54, '#0D1016')
    bgGrad.addColorStop(1, '#06080B')
    ctx.fillStyle = bgGrad
    ctx.fillRect(0, 0, width, height)

    const glowGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.2,
      10,
      width * 0.5,
      height * 0.2,
      Math.max(width, height) * 0.44
    )
    glowGrad.addColorStop(0, accent.glow)
    glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = glowGrad
    ctx.fillRect(0, 0, width, height)

    drawPaperNoise(ctx, width, height, 0.028, false)
  } else if (isMinimal) {
    const minGrad = ctx.createLinearGradient(0, 0, 0, height)
    minGrad.addColorStop(0, '#FFFFFF')
    minGrad.addColorStop(0.58, '#FAF8F3')
    minGrad.addColorStop(1, '#F2EEE5')
    ctx.fillStyle = minGrad
    ctx.fillRect(0, 0, width, height)
    drawPaperNoise(ctx, width, height, 0.018, true)
  } else if (isPaper) {
    const paperGrad = ctx.createLinearGradient(0, 0, width, height)
    paperGrad.addColorStop(0, '#FCF6EA')
    paperGrad.addColorStop(0.5, '#F2E5CB')
    paperGrad.addColorStop(1, '#E5D2AE')
    ctx.fillStyle = paperGrad
    ctx.fillRect(0, 0, width, height)

    const vig = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      width * 0.26,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72
    )
    vig.addColorStop(0, 'rgba(255, 252, 246, 0.24)')
    vig.addColorStop(1, 'rgba(130, 96, 54, 0.14)')
    ctx.fillStyle = vig
    ctx.fillRect(0, 0, width, height)

    drawPaperNoise(ctx, width, height, 0.062, true)
  } else {
    // Official Mishkah Emerald Gradient (or accent gradient)
    const artGrad = ctx.createLinearGradient(0, 0, width, height)
    artGrad.addColorStop(0, accent.gradStart)
    artGrad.addColorStop(0.5, accent.gradMid)
    artGrad.addColorStop(1, accent.gradEnd)
    ctx.fillStyle = artGrad
    ctx.fillRect(0, 0, width, height)

    const orb1 = ctx.createRadialGradient(width * 0.82, height * 0.18, 20, width * 0.82, height * 0.18, 560)
    orb1.addColorStop(0, accent.glow)
    orb1.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = orb1
    ctx.fillRect(0, 0, width, height)

    const orb2 = ctx.createRadialGradient(width * 0.16, height * 0.82, 20, width * 0.16, height * 0.82, 520)
    orb2.addColorStop(0, accent.orb2)
    orb2.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = orb2
    ctx.fillRect(0, 0, width, height)

    drawPaperNoise(ctx, width, height, 0.026, false)
  }

  // Optional Glassmorphism frosted panel
  const pad = isStory ? 66 : isLandscape ? 44 : 56
  if (isGlass) {
    const gx = isStory ? 68 : isLandscape ? 84 : 74
    const gy = isStory ? 120 : isLandscape ? 54 : 78
    const gw = width - gx * 2
    const gh = height - gy * 2
    const gr = isLandscape ? 32 : 44

    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)'
    ctx.shadowBlur = 54
    ctx.shadowOffsetY = 24
    const panelFill = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh)
    if (isPaper) {
      panelFill.addColorStop(0, 'rgba(255, 255, 255, 0.62)')
      panelFill.addColorStop(1, 'rgba(255, 255, 255, 0.28)')
    } else {
      panelFill.addColorStop(0, 'rgba(255, 255, 255, 0.13)')
      panelFill.addColorStop(0.5, 'rgba(255, 255, 255, 0.06)')
      panelFill.addColorStop(1, 'rgba(255, 255, 255, 0.03)')
    }
    ctx.fillStyle = panelFill
    ctx.beginPath()
    ctx.roundRect(gx, gy, gw, gh, gr)
    ctx.fill()
    ctx.restore()

    // Specular frosted glass border
    ctx.save()
    const borderGrad = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh)
    borderGrad.addColorStop(0, isPaper ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.34)')
    borderGrad.addColorStop(0.5, isPaper ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.10)')
    borderGrad.addColorStop(1, isPaper ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.22)')
    ctx.strokeStyle = borderGrad
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.roundRect(gx, gy, gw, gh, gr)
    ctx.stroke()
    ctx.restore()
  }

  // 2. Frames & Ornaments (none / thin / geometric / arch / manuscript / editorial)
  if (config.showOrnament && frameStyle !== 'none') {
    ctx.save()
    ctx.strokeStyle = frameColor

    if (frameStyle === 'thin') {
      ctx.globalAlpha = isPaper ? 0.34 : 0.3
      ctx.lineWidth = 1.6
      ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2)
    } else if (frameStyle === 'arch') {
      const topArchY = pad + (isLandscape ? 58 : isStory ? 148 : 96)
      ctx.globalAlpha = isPaper ? 0.42 : 0.36
      ctx.lineWidth = 2.2
      ctx.beginPath()
      ctx.moveTo(pad, height - pad)
      ctx.lineTo(pad, topArchY + 58)
      ctx.quadraticCurveTo(pad, topArchY - 22, width / 2, pad)
      ctx.quadraticCurveTo(width - pad, topArchY - 22, width - pad, topArchY + 58)
      ctx.lineTo(width - pad, height - pad)
      ctx.closePath()
      ctx.stroke()

      ctx.globalAlpha = isPaper ? 0.2 : 0.16
      ctx.lineWidth = 1.1
      const iPad = pad + 16
      ctx.beginPath()
      ctx.moveTo(iPad, height - iPad)
      ctx.lineTo(iPad, topArchY + 62)
      ctx.quadraticCurveTo(iPad, topArchY - 6, width / 2, pad + 20)
      ctx.quadraticCurveTo(width - iPad, topArchY - 6, width - iPad, topArchY + 62)
      ctx.lineTo(width - iPad, height - iPad)
      ctx.closePath()
      ctx.stroke()
    } else if (frameStyle === 'manuscript') {
      ctx.globalAlpha = isPaper ? 0.5 : 0.44
      ctx.lineWidth = 2.8
      ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2)

      ctx.globalAlpha = isPaper ? 0.28 : 0.24
      ctx.lineWidth = 1.4
      ctx.strokeRect(pad + 18, pad + 18, width - (pad + 18) * 2, height - (pad + 18) * 2)

      const corners = [
        [pad + 9, pad + 9],
        [width - pad - 9, pad + 9],
        [pad + 9, height - pad - 9],
        [width - pad - 9, height - pad - 9],
      ]
      ctx.globalAlpha = 0.78
      for (const [cx, cy] of corners) {
        drawEightPointStar(ctx, cx, cy, 13, frameColor, cutoutBg)
      }
    } else if (frameStyle === 'editorial') {
      ctx.fillStyle = frameColor
      ctx.globalAlpha = 0.85
      const barH = Math.round(height * 0.42)
      ctx.beginPath()
      ctx.roundRect(width - (isStory ? 74 : 66), (height - barH) / 2, 5.5, barH, 3)
      ctx.fill()
    } else {
      // Islamic geometric corners + refined thin border
      ctx.globalAlpha = isPaper ? 0.3 : 0.26
      ctx.lineWidth = 1.6
      ctx.strokeRect(pad + 12, pad + 12, width - (pad + 12) * 2, height - (pad + 12) * 2)

      ctx.globalAlpha = isPaper ? 0.56 : 0.58
      const cSize = isLandscape ? 46 : 58
      drawIslamicCornerOrnament(ctx, pad, pad, 1, 1, cSize, frameColor)
      drawIslamicCornerOrnament(ctx, width - pad, pad, -1, 1, cSize, frameColor)
      drawIslamicCornerOrnament(ctx, pad, height - pad, 1, -1, cSize, frameColor)
      drawIslamicCornerOrnament(ctx, width - pad, height - pad, -1, -1, cSize, frameColor)

      // Center diamond on top and bottom edges
      ctx.fillStyle = frameColor
      for (const [mx, my] of [
        [width / 2, pad + 12],
        [width / 2, height - pad - 12],
      ]) {
        ctx.beginPath()
        ctx.moveTo(mx, my - 5.5)
        ctx.lineTo(mx + 5.5, my)
        ctx.lineTo(mx, my + 5.5)
        ctx.lineTo(mx - 5.5, my)
        ctx.closePath()
        ctx.fill()
      }
    }
    ctx.restore()
  }

  // 3. Dedicated Verify Comparison Template
  if (isVerify) {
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

    const okBadgeY = isStory ? 790 : 515
    drawRoundedPill(
      ctx,
      width / 2,
      okBadgeY,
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
    // 4. Standard / Paper / Emerald / Lunar / Minimal / Glass Layout
    const hasSourcePrimary = config.showMeta && Boolean(config.bookTitle.trim())
    const hasSourceSecondary = config.showMeta && Boolean(config.author.trim())
    const hasAnySource = hasSourcePrimary || hasSourceSecondary

    // Optional top emblem (lunar crescent on lunar template, or subtle Mishkah arch when frame is on and not editorial/minimal)
    const topY = isStory ? (isGlass ? 225 : 205) : isLandscape ? (isGlass ? 116 : 104) : isPortrait ? (isGlass ? 185 : 168) : (isGlass ? 170 : 150)
    if (isLunar) {
      drawCrescentMoonEmblem(
        ctx,
        width / 2,
        topY,
        isStory ? 38 : isLandscape ? 22 : 31,
        frameColor,
        '#0A152B'
      )
      if (config.badgeLabel) {
        drawRoundedPill(
          ctx,
          width / 2,
          topY + (isStory ? 96 : isLandscape ? 54 : 76),
          config.badgeLabel,
          `500 ${isStory ? 24 : isLandscape ? 17 : 20}px "IBM Plex Sans Arabic", system-ui, sans-serif`,
          'rgba(230, 212, 166, 0.11)',
          `${frameColor}55`,
          frameColor
        )
      }
    } else if (config.showOrnament && frameStyle !== 'editorial' && frameStyle !== 'none' && !isMinimal) {
      drawMishkahArchEmblem(
        ctx,
        width / 2,
        topY,
        isStory ? 1.05 : isLandscape ? 0.68 : 0.88,
        frameColor,
        cutoutBg,
        isPaper ? 0.72 : 0.8
      )
    }

    // Elegant subtle quotation marks
    if (config.showQuoteMarks) {
      ctx.save()
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = `700 ${isStory ? 210 : isLandscape ? 130 : 170}px "Amiri", Georgia, serif`
      ctx.fillStyle = frameColor
      ctx.globalAlpha = isPaper ? 0.14 : isGlass ? 0.18 : 0.13
      const qPadX = isGlass ? 165 : isStory ? 168 : 148
      const qTopY = isStory ? 440 : isLandscape ? 210 : 285
      const qBotY = isStory ? height - 420 : isLandscape ? height - 210 : height - 280
      ctx.fillText('«', width - qPadX, qTopY)
      ctx.fillText('»', qPadX, qBotY)
      ctx.restore()
    }

    // Quote Body (NO philosophical fallback!)
    const rawQuote = config.quote.trim()
    const isEmptyPreview = !rawQuote && !options?.isExport
    const quoteText = rawQuote || (isEmptyPreview ? 'اكتب نص البطاقة هنا...' : '')

    if (quoteText) {
      const sideMargin = isGlass
        ? isStory
          ? 145
          : isLandscape
            ? 156
            : 140
        : isStory
          ? 130
          : isLandscape
            ? 140
            : 120
      const contentMaxWidth = width - sideMargin * 2
      const availableQuoteHeight = hasAnySource
        ? isStory
          ? 900
          : isPortrait
            ? 640
            : isLandscape
              ? 300
              : 450
        : isStory
          ? 1080
          : isPortrait
            ? 780
            : isLandscape
              ? 370
              : 580

      let fontSize = Math.round(
        config.fontSize * (isStory ? 1.12 : isLandscape ? 0.84 : isPortrait ? 1.04 : 1.0)
      )
      let lines: string[] = []
      let lineHeight = 0

      const align = config.textAlign || 'center'
      const textX =
        align === 'right'
          ? width - sideMargin
          : align === 'left'
            ? sideMargin
            : width / 2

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
      // Slightly shift center up when source is present; perfectly balanced when clean!
      const baseCenterRatio = hasAnySource
        ? isLandscape
          ? 0.44
          : isLunar
            ? 0.51
            : 0.47
        : isLandscape
          ? 0.47
          : isLunar
            ? 0.525
            : 0.495
      const centerY = height * baseCenterRatio
      let startY = centerY - totalBlockHeight / 2 + fontSize * 0.82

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

    // Optional Source ONLY shown when user enters text (disappears completely when empty!)
    if (hasAnySource) {
      const footerBaseY = isStory
        ? isGlass
          ? height - 295
          : height - 265
        : isLandscape
          ? isGlass
            ? height - 140
            : height - 130
          : isPortrait
            ? height - 210
            : height - 185

      const align = config.textAlign || 'center'
      const sideMargin = isGlass ? 140 : isStory ? 130 : isLandscape ? 140 : 120
      const textX =
        align === 'right'
          ? width - sideMargin
          : align === 'left'
            ? sideMargin
            : width / 2

      // Subtle divider above source
      const dividerX =
        align === 'right'
          ? width - sideMargin - 48
          : align === 'left'
            ? sideMargin + 48
            : width / 2
      ctx.save()
      ctx.strokeStyle = frameColor
      ctx.globalAlpha = isPaper ? 0.36 : 0.42
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(dividerX - 48, footerBaseY - 40)
      ctx.lineTo(dividerX + 48, footerBaseY - 40)
      ctx.stroke()
      ctx.fillStyle = frameColor
      ctx.beginPath()
      ctx.arc(dividerX, footerBaseY - 40, 2.8, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()

      ctx.save()
      ctx.direction = 'rtl'
      ctx.textAlign = align
      ctx.textBaseline = 'middle'
      if (hasSourcePrimary && hasSourceSecondary) {
        ctx.font = `600 ${isStory ? 30 : isLandscape ? 22 : 25}px "IBM Plex Sans Arabic", system-ui, sans-serif`
        ctx.fillStyle = inkPrimary
        ctx.globalAlpha = 0.9
        ctx.fillText(config.bookTitle.trim(), textX, footerBaseY)
        ctx.font = `400 ${isStory ? 24 : isLandscape ? 18 : 20}px "IBM Plex Sans Arabic", system-ui, sans-serif`
        ctx.fillStyle = inkMuted
        ctx.globalAlpha = 1
        ctx.fillText(config.author.trim(), textX, footerBaseY + (isStory ? 40 : isLandscape ? 30 : 34))
      } else {
        const singleSource = config.bookTitle.trim() || config.author.trim()
        ctx.font = `500 ${isStory ? 28 : isLandscape ? 21 : 24}px "IBM Plex Sans Arabic", system-ui, sans-serif`
        ctx.fillStyle = inkMuted
        ctx.globalAlpha = 0.95
        ctx.fillText(singleSource, textX, footerBaseY + 8)
      }
      ctx.restore()
    }
  }

  // 5. Clean Platform Signature ONLY («مِشكاة · MISHKAH» + small Mishkah icon)
  // Hidden completely when «صدقة جارية خفية» is enabled
  if (!config.anonymousCharity) {
    const brandY = isStory
      ? isGlass
        ? height - 178
        : height - 120
      : isLandscape
        ? isGlass
          ? height - 92
          : height - 68
        : isPortrait
          ? isGlass
            ? height - 122
            : height - 92
          : isGlass
            ? height - 118
            : height - 88
    drawMishkahSignature(
      ctx,
      width,
      brandY,
      frameColor,
      cutoutBg,
      isPaper,
      isStory,
      isLandscape,
      config.publisherName
    )
  }

  // 6. Soft Gallery Backlight Sheen
  if (config.showSoftLight) {
    ctx.save()
    const sweep = ctx.createLinearGradient(0, 0, width * 0.9, height * 0.85)
    sweep.addColorStop(0, isPaper ? 'rgba(255, 253, 248, 0.30)' : 'rgba(255, 250, 236, 0.08)')
    sweep.addColorStop(0.28, isPaper ? 'rgba(255, 253, 248, 0.08)' : 'rgba(255, 250, 236, 0.02)')
    sweep.addColorStop(0.55, 'rgba(0, 0, 0, 0)')
    sweep.addColorStop(1, isPaper ? 'rgba(120, 88, 48, 0.06)' : 'rgba(0, 0, 0, 0.22)')
    ctx.fillStyle = sweep
    ctx.fillRect(0, 0, width, height)

    const topSpot = ctx.createRadialGradient(
      width * 0.22,
      height * 0.06,
      20,
      width * 0.22,
      height * 0.06,
      width * 0.78
    )
    topSpot.addColorStop(0, isPaper ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 244, 214, 0.07)')
    topSpot.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = topSpot
    ctx.fillRect(0, 0, width, height)
    ctx.restore()
  }
}

export async function exportQuoteCardPng(
  config: QuoteCardConfig,
  filename = 'mishkah-card'
): Promise<void> {
  await ensureFontsLoaded()
  const canvas = document.createElement('canvas')
  renderQuoteCardToCanvas(canvas, config, { isExport: true })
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
  const canvas = document.createElement('canvas')
  renderQuoteCardToCanvas(canvas, config, { isExport: true })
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
