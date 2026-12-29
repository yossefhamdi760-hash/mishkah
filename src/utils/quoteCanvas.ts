import type { QuoteAccent, QuoteBgPreset, QuoteCardConfig, QuoteFontFamily, QuoteFormat } from '../types'

export const QUOTE_FORMAT_DIMENSIONS: Record<QuoteFormat, { width: number; height: number; label: string; ratio: string }> = {
  portrait: { width: 1080, height: 1350, label: 'فيسبوك طولي', ratio: '4:5' },
  square: { width: 1080, height: 1080, label: 'مربع', ratio: '1:1' },
  landscape: { width: 1280, height: 720, label: 'أفقي عريض', ratio: '16:9' },
  story: { width: 1080, height: 1920, label: 'ستوري', ratio: '9:16' },
}

export const QUOTE_FONT_STACK: Record<QuoteFontFamily, string> = {
  amiri: '"Amiri", "Traditional Arabic", Georgia, serif',
  scheherazade: '"Scheherazade New", "Amiri", Georgia, serif',
  quran: '"Amiri Quran", "Scheherazade New", "Amiri", serif',
  ibm: '"IBM Plex Sans Arabic", system-ui, sans-serif',
}

interface BgPresetDef {
  id: QuoteBgPreset
  label: string
  swatch: string
  isLight: boolean
  stops: [string, string, string]
  glow?: string
  noiseAlpha: number
}

export const QUOTE_BG_PRESETS: BgPresetDef[] = [
  { id: 'template-default', label: 'تلقائي القالب', swatch: 'linear-gradient(135deg,#222733,#0D1017)', isLight: false, stops: ['#1B1F27', '#0E1117', '#08090C'], noiseAlpha: 0.03 },
  { id: 'midnight-gold', label: 'ليل وذهب', swatch: 'linear-gradient(135deg,#121826,#07090F)', isLight: false, stops: ['#182032', '#0D111D', '#07090F'], glow: 'rgba(212,175,55,0.22)', noiseAlpha: 0.028 },
  { id: 'deep-emerald', label: 'زمرد عميق', swatch: 'linear-gradient(135deg,#0D332B,#071916)', isLight: false, stops: ['#123D34', '#0A2621', '#061513'], glow: 'rgba(72,179,146,0.22)', noiseAlpha: 0.03 },
  { id: 'royal-navy', label: 'كحلي ملكي', swatch: 'linear-gradient(135deg,#132347,#070E22)', isLight: false, stops: ['#1B3261', '#0E1A36', '#060C1A'], glow: 'rgba(93,169,255,0.24)', noiseAlpha: 0.028 },
  { id: 'desert-twilight', label: 'غسق صحراوي', swatch: 'linear-gradient(135deg,#3A211C,#170E12)', isLight: false, stops: ['#4A2920', '#241517', '#110A0E'], glow: 'rgba(224,148,96,0.24)', noiseAlpha: 0.032 },
  { id: 'warm-parchment', label: 'رق دافئ', swatch: 'linear-gradient(135deg,#F8F0DF,#E7D5B4)', isLight: true, stops: ['#FAF4E7', '#F2E6CD', '#E6D4B2'], noiseAlpha: 0.068 },
  { id: 'obsidian-paper', label: 'ورق فحمي', swatch: 'linear-gradient(135deg,#25282F,#14161A)', isLight: false, stops: ['#2A2E36', '#1D2026', '#13151A'], glow: 'rgba(255,248,230,0.09)', noiseAlpha: 0.055 },
  { id: 'sage-mist', label: 'أخضر هادئ', swatch: 'linear-gradient(135deg,#EAF4EF,#CDE0D6)', isLight: true, stops: ['#F1F7F4', '#E1EFE8', '#CCE0D6'], noiseAlpha: 0.05 },
  { id: 'aurora-plum', label: 'أرجواني خافت', swatch: 'linear-gradient(135deg,#2E1E3F,#0F0B19)', isLight: false, stops: ['#3A2450', '#1E142D', '#0D0816'], glow: 'rgba(180,140,226,0.24)', noiseAlpha: 0.03 },
  { id: 'amber-glow', label: 'عنبر مضيء', swatch: 'linear-gradient(135deg,#FFF8EB,#F2E1BF)', isLight: true, stops: ['#FFF9EE', '#F8EBD0', '#EED9AE'], glow: 'rgba(212,175,55,0.22)', noiseAlpha: 0.055 },
]

interface AccentTokens {
  primary: string
  secondary: string
  glow: string
  gradStart: string
  gradMid: string
  gradEnd: string
}

const ACCENT_MAP: Record<QuoteAccent, AccentTokens> = {
  gold: {
    primary: '#D4AF37',
    secondary: '#E8CC75',
    glow: 'rgba(212, 175, 55, 0.22)',
    gradStart: '#1E242E',
    gradMid: '#151922',
    gradEnd: '#2B2214',
  },
  emerald: {
    primary: '#48B392',
    secondary: '#8BD4BC',
    glow: 'rgba(59, 155, 126, 0.24)',
    gradStart: '#102C25',
    gradMid: '#0B1E1B',
    gradEnd: '#1E2A22',
  },
  terracotta: {
    primary: '#D98B5F',
    secondary: '#EBB696',
    glow: 'rgba(217, 139, 95, 0.22)',
    gradStart: '#311B18',
    gradMid: '#1D1214',
    gradEnd: '#2C2117',
  },
  sapphire: {
    primary: '#5DA9FF',
    secondary: '#9AC9FF',
    glow: 'rgba(93, 169, 255, 0.24)',
    gradStart: '#132440',
    gradMid: '#0B1528',
    gradEnd: '#1B283C',
  },
  rose: {
    primary: '#E08A9A',
    secondary: '#F2B8C2',
    glow: 'rgba(224, 138, 154, 0.24)',
    gradStart: '#331A23',
    gradMid: '#1E1118',
    gradEnd: '#2A1B22',
  },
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

function drawPaperNoise(ctx: CanvasRenderingContext2D, width: number, height: number, alpha: number, lightMode: boolean) {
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
  for (let i = 0; i < 65; i++) {
    const x = rand() * width
    const y = rand() * height * 0.78
    const r = rand() > 0.85 ? 2.4 : rand() > 0.5 ? 1.5 : 1
    ctx.globalAlpha = 0.14 + rand() * 0.35
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function drawCrescentMoonEmblem(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, color: string, bg: string) {
  ctx.save()
  // Soft corona
  const glow = ctx.createRadialGradient(cx, cy, radius * 0.3, cx, cy, radius * 2.8)
  glow.addColorStop(0, `${color}44`)
  glow.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(cx, cy, radius * 2.8, 0, Math.PI * 2)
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

function drawMishkahArchEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  color: string,
  cutoutColor: string
) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(scale, scale)

  ctx.beginPath()
  ctx.moveTo(-18, 22)
  ctx.lineTo(-18, 0)
  ctx.bezierCurveTo(-18, -14, -8, -22, 0, -24)
  ctx.bezierCurveTo(8, -22, 18, -14, 18, 0)
  ctx.lineTo(18, 22)
  ctx.closePath()
  ctx.strokeStyle = color
  ctx.lineWidth = 2.2
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(0, -10)
  ctx.bezierCurveTo(-6, -2, -8, 3, -8, 7)
  ctx.arc(0, 7, 8, Math.PI, 0, true)
  ctx.bezierCurveTo(8, 3, 6, -2, 0, -10)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.globalAlpha = 0.92
  ctx.fill()

  ctx.beginPath()
  ctx.arc(0, 8, 2.5, 0, Math.PI * 2)
  ctx.fillStyle = cutoutColor
  ctx.globalAlpha = 1
  ctx.fill()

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
  const ph = 48
  const x = cx - pw / 2
  const y = cy - ph / 2
  const r = ph / 2

  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + pw - r, y)
  ctx.arcTo(x + pw, y, x + pw, y + r, r)
  ctx.arcTo(x + pw, y + ph, x + pw - r, y + ph, r)
  ctx.lineTo(x + r, y + ph)
  ctx.arcTo(x, y + ph, x, y + ph - r, r)
  ctx.arcTo(x, y, x + r, y, r)
  ctx.closePath()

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

export async function ensureFontsLoaded(): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts) {
    try {
      await Promise.all([
        document.fonts.load('400 48px "Amiri"'),
        document.fonts.load('700 48px "Amiri"'),
        document.fonts.load('400 48px "Scheherazade New"'),
        document.fonts.load('700 48px "Scheherazade New"'),
        document.fonts.load('400 48px "Amiri Quran"'),
        document.fonts.load('500 28px "IBM Plex Sans Arabic"'),
        document.fonts.load('600 28px "IBM Plex Sans Arabic"'),
      ])
      await document.fonts.ready
    } catch {
      // Fallback safely
    }
  }
}

export function renderQuoteCardToCanvas(canvas: HTMLCanvasElement, config: QuoteCardConfig): void {
  const dims = QUOTE_FORMAT_DIMENSIONS[config.format] || QUOTE_FORMAT_DIMENSIONS.square
  const width = dims.width
  const height = dims.height
  canvas.width = width
  canvas.height = height

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const accent = ACCENT_MAP[config.accent] || ACCENT_MAP.gold
  const bgPresetId = config.bgPreset && config.bgPreset !== 'template-default' ? config.bgPreset : null
  const customBgDef = bgPresetId ? QUOTE_BG_PRESETS.find((b) => b.id === bgPresetId) : null

  const isPaper = customBgDef ? customBgDef.isLight : config.template === 'paper'
  const isDark = !customBgDef && config.template === 'dark'
  const isLunar = !customBgDef && config.template === 'lunar'
  const isVerify = config.template === 'verify'
  const isStory = config.format === 'story'
  const isLandscape = config.format === 'landscape'
  const isPortrait = config.format === 'portrait'
  const frameStyle = config.frameStyle || 'geometric'
  const fontStack = QUOTE_FONT_STACK[config.fontFamily || 'amiri'] || QUOTE_FONT_STACK.amiri

  const defaultInk = isPaper ? '#2A2016' : '#F4EEE3'
  const inkPrimary = config.customTextColor?.trim() || defaultInk
  const inkMuted = isPaper ? '#6D5A46' : 'rgba(244, 238, 227, 0.72)'
  const defaultFrameColor = isPaper
    ? config.accent === 'emerald'
      ? '#266A56'
      : config.accent === 'terracotta'
        ? '#9B5634'
        : config.accent === 'sapphire'
          ? '#1E5CA8'
          : config.accent === 'rose'
            ? '#9F3C56'
            : '#9A6B29'
    : isVerify
      ? '#48B392'
      : isLunar
        ? '#E6D4A6'
        : accent.primary
  const frameColor = config.customAccentColor?.trim() || defaultFrameColor
  const cutoutBg = customBgDef
    ? customBgDef.stops[1]
    : isPaper
      ? '#F4EBDC'
      : isLunar
        ? '#0A1221'
        : '#0E1015'

  // 1. Background fill
  if (customBgDef && !isVerify) {
    const grad = ctx.createLinearGradient(0, 0, width, height)
    grad.addColorStop(0, customBgDef.stops[0])
    grad.addColorStop(0.5, customBgDef.stops[1])
    grad.addColorStop(1, customBgDef.stops[2])
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, width, height)

    if (customBgDef.glow) {
      const orb1 = ctx.createRadialGradient(width * 0.78, height * 0.2, 20, width * 0.78, height * 0.2, Math.max(width, height) * 0.52)
      orb1.addColorStop(0, customBgDef.glow)
      orb1.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = orb1
      ctx.fillRect(0, 0, width, height)
    }

    drawPaperNoise(ctx, width, height, customBgDef.noiseAlpha, customBgDef.isLight)
  } else if (isLunar) {
    const sky = ctx.createLinearGradient(0, 0, 0, height)
    sky.addColorStop(0, '#070E1C')
    sky.addColorStop(0.45, '#0F1B33')
    sky.addColorStop(1, '#09101C')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, width, height)

    const moonHalo = ctx.createRadialGradient(width * 0.5, isStory ? 250 : 175, 16, width * 0.5, isStory ? 250 : 175, 420)
    moonHalo.addColorStop(0, 'rgba(230, 212, 166, 0.26)')
    moonHalo.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = moonHalo
    ctx.fillRect(0, 0, width, height)

    drawStarfield(ctx, width, height, '#F3E9CF')
    drawPaperNoise(ctx, width, height, 0.025, false)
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

    drawPaperNoise(ctx, width, height, 0.028, false)
  } else if (isDark) {
    const bgGrad = ctx.createRadialGradient(width * 0.5, height * 0.25, 40, width * 0.5, height * 0.5, height * 0.85)
    bgGrad.addColorStop(0, '#1B1F27')
    bgGrad.addColorStop(0.55, '#0E1117')
    bgGrad.addColorStop(1, '#08090C')
    ctx.fillStyle = bgGrad
    ctx.fillRect(0, 0, width, height)

    const glowGrad = ctx.createRadialGradient(width * 0.5, height * 0.22, 10, width * 0.5, height * 0.22, 460)
    glowGrad.addColorStop(0, accent.glow)
    glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = glowGrad
    ctx.fillRect(0, 0, width, height)

    drawPaperNoise(ctx, width, height, 0.032, false)
  } else if (isPaper) {
    const paperGrad = ctx.createLinearGradient(0, 0, width, height)
    paperGrad.addColorStop(0, '#F7F0E2')
    paperGrad.addColorStop(0.5, '#F2E7D2')
    paperGrad.addColorStop(1, '#E8D9BE')
    ctx.fillStyle = paperGrad
    ctx.fillRect(0, 0, width, height)

    const vig = ctx.createRadialGradient(width * 0.5, height * 0.5, width * 0.28, width * 0.5, height * 0.5, height * 0.72)
    vig.addColorStop(0, 'rgba(255, 252, 246, 0.22)')
    vig.addColorStop(1, 'rgba(130, 96, 54, 0.14)')
    ctx.fillStyle = vig
    ctx.fillRect(0, 0, width, height)

    drawPaperNoise(ctx, width, height, 0.065, true)
  } else {
    const artGrad = ctx.createLinearGradient(0, 0, width, height)
    artGrad.addColorStop(0, accent.gradStart)
    artGrad.addColorStop(0.48, accent.gradMid)
    artGrad.addColorStop(1, accent.gradEnd)
    ctx.fillStyle = artGrad
    ctx.fillRect(0, 0, width, height)

    const orb1 = ctx.createRadialGradient(width * 0.8, height * 0.18, 20, width * 0.8, height * 0.18, 520)
    orb1.addColorStop(0, accent.glow)
    orb1.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = orb1
    ctx.fillRect(0, 0, width, height)

    const orb2 = ctx.createRadialGradient(width * 0.18, height * 0.82, 20, width * 0.18, height * 0.82, 480)
    orb2.addColorStop(0, accent.glow)
    orb2.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = orb2
    ctx.fillRect(0, 0, width, height)

    drawPaperNoise(ctx, width, height, 0.03, false)
  }

  // 2. Editorial frame styles (geometric / arch / editorial / manuscript)
  const pad = isStory ? 68 : isLandscape ? 42 : 54
  if (config.showOrnament && frameStyle !== 'editorial') {
    ctx.save()
    ctx.strokeStyle = frameColor

    if (frameStyle === 'arch') {
      // Elegant Islamic pointed arch framing the content area
      const topArchY = pad + (isLandscape ? 58 : isStory ? 140 : 96)
      ctx.globalAlpha = isPaper ? 0.42 : 0.36
      ctx.lineWidth = 2.4
      ctx.beginPath()
      ctx.moveTo(pad, height - pad)
      ctx.lineTo(pad, topArchY + 60)
      ctx.quadraticCurveTo(pad, topArchY - 22, width / 2, pad)
      ctx.quadraticCurveTo(width - pad, topArchY - 22, width - pad, topArchY + 60)
      ctx.lineTo(width - pad, height - pad)
      ctx.closePath()
      ctx.stroke()

      ctx.globalAlpha = isPaper ? 0.2 : 0.16
      ctx.lineWidth = 1.1
      const iPad = pad + 16
      ctx.beginPath()
      ctx.moveTo(iPad, height - iPad)
      ctx.lineTo(iPad, topArchY + 64)
      ctx.quadraticCurveTo(iPad, topArchY - 6, width / 2, pad + 20)
      ctx.quadraticCurveTo(width - iPad, topArchY - 6, width - iPad, topArchY + 64)
      ctx.lineTo(width - iPad, height - iPad)
      ctx.closePath()
      ctx.stroke()
    } else if (frameStyle === 'manuscript') {
      // Ornate double manuscript border with corner circular medallions
      ctx.globalAlpha = isPaper ? 0.52 : 0.46
      ctx.lineWidth = 3
      ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2)

      ctx.globalAlpha = isPaper ? 0.32 : 0.26
      ctx.lineWidth = 1.5
      ctx.strokeRect(pad + 18, pad + 18, width - (pad + 18) * 2, height - (pad + 18) * 2)

      const corners = [
        [pad + 9, pad + 9],
        [width - pad - 9, pad + 9],
        [pad + 9, height - pad - 9],
        [width - pad - 9, height - pad - 9],
      ]
      ctx.globalAlpha = isPaper ? 0.72 : 0.75
      for (const [cx, cy] of corners) {
        ctx.fillStyle = cutoutBg
        ctx.beginPath()
        ctx.arc(cx, cy, 13, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = frameColor
        ctx.lineWidth = 2
        ctx.stroke()
        ctx.fillStyle = frameColor
        ctx.beginPath()
        ctx.arc(cx, cy, 4.5, 0, Math.PI * 2)
        ctx.fill()
      }
    } else {
      // Geometric thin frame (classic default)
      ctx.globalAlpha = isPaper ? 0.36 : 0.32
      ctx.lineWidth = 2
      ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2)

      ctx.globalAlpha = isPaper ? 0.18 : 0.13
      ctx.lineWidth = 1
      ctx.strokeRect(pad + 14, pad + 14, width - (pad + 14) * 2, height - (pad + 14) * 2)

      ctx.globalAlpha = isPaper ? 0.55 : 0.65
      ctx.fillStyle = frameColor
      const corners = [
        [pad, pad],
        [width - pad, pad],
        [pad, height - pad],
        [width - pad, height - pad],
      ]
      for (const [cx, cy] of corners) {
        ctx.beginPath()
        ctx.moveTo(cx, cy - 6)
        ctx.lineTo(cx + 6, cy)
        ctx.lineTo(cx, cy + 6)
        ctx.lineTo(cx - 6, cy)
        ctx.closePath()
        ctx.fill()
      }
    }
    ctx.restore()
  } else if (frameStyle === 'editorial' && config.showOrnament) {
    // Modern magazine accent bar on the right edge (RTL editorial aesthetic)
    ctx.save()
    ctx.fillStyle = frameColor
    ctx.globalAlpha = 0.85
    const barH = Math.round(height * 0.44)
    ctx.fillRect(width - 66, (height - barH) / 2, 5, barH)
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

    // Incorrect spread box
    const wrongText = config.spreadText?.trim() || 'العبارة المنتشرة خطأً'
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

    ctx.font = `400 ${isStory ? 44 : 36}px "Amiri", Georgia, serif`
    ctx.fillStyle = 'rgba(244, 238, 227, 0.85)'
    const wLines = wrapArabicText(ctx, `«${wrongText}»`, boxW - 88)
    const wLH = isStory ? 68 : 54
    let wy = wrongBoxTop + wrongBoxH / 2 + 16 - ((wLines.length - 1) * wLH) / 2
    for (const ln of wLines.slice(0, 3)) {
      ctx.fillText(ln, width / 2, wy)
      wy += wLH
    }
    ctx.restore()

    // Correct Alternative Pill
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

    // Authentic Alternative body
    const altText = config.quote.trim()
    ctx.save()
    ctx.direction = 'rtl'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    let fs = isStory ? 54 : 44
    let lines: string[] = []
    let lh = 0
    const maxH = isStory ? 540 : 250
    while (fs >= 28) {
      ctx.font = `700 ${fs}px "Amiri", Georgia, serif`
      lines = wrapArabicText(ctx, `«${altText}»`, boxW - 40)
      lh = Math.round(fs * 1.65)
      if (lines.length * lh <= maxH) break
      fs -= 2
    }
    let y = (isStory ? 1130 : 695) - (lines.length * lh) / 2 + fs * 0.8
    ctx.fillStyle = '#F4EEE3'
    for (const ln of lines) {
      ctx.fillText(ln, width / 2, y)
      y += lh
    }

    // Source citation
    if (config.showMeta && config.author.trim()) {
      ctx.font = `600 ${isStory ? 28 : 23}px "IBM Plex Sans Arabic", system-ui, sans-serif`
      ctx.fillStyle = '#7ED3B7'
      ctx.fillText(config.author.trim(), width / 2, isStory ? height - 290 : height - 155)
    }
    ctx.restore()
  } else {
  // 4. Standard / Paper / Gradient / Lunar Layouts
    const topY = isStory ? 195 : isLandscape ? 92 : isPortrait ? 168 : 148
    if (isLunar) {
      drawCrescentMoonEmblem(ctx, width / 2, topY, isStory ? 38 : isLandscape ? 22 : 31, frameColor, '#0C1628')
      if (config.badgeLabel) {
        drawRoundedPill(
          ctx,
          width / 2,
          topY + (isStory ? 96 : isLandscape ? 54 : 74),
          config.badgeLabel,
          `500 ${isStory ? 24 : isLandscape ? 18 : 20}px "IBM Plex Sans Arabic", system-ui, sans-serif`,
          'rgba(230, 212, 166, 0.12)',
          `${frameColor}66`,
          frameColor
        )
      }
    } else if (config.showOrnament && frameStyle !== 'editorial') {
      drawMishkahArchEmblem(ctx, width / 2, topY, isStory ? 1.15 : isLandscape ? 0.72 : 0.96, frameColor, cutoutBg)
    }

    // Background quotation marks
    const quoteText = config.quote.trim() || 'القراءة العميقة تمنح الروح مساحةً هادئةً لتتنفّس.'
    if (config.showQuoteMarks) {
      ctx.save()
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = `700 ${isStory ? 250 : 200}px "Amiri", Georgia, serif`
      ctx.fillStyle = frameColor
      ctx.globalAlpha = isPaper ? 0.13 : 0.13
      ctx.fillText('«', width - (isStory ? 175 : 145), isStory ? 430 : 290)
      ctx.fillText('»', isStory ? 175 : 145, isStory ? height - 430 : height - 295)
      ctx.restore()
    }

    // Quote text with auto-fit & alignment
    const sideMargin = isStory ? 132 : isLandscape ? 140 : 120
    const contentMaxWidth = width - sideMargin * 2
    const availableQuoteHeight = isStory ? 920 : isPortrait ? 640 : isLandscape ? 320 : 440
    let fontSize = Math.round(config.fontSize * (isStory ? 1.12 : isLandscape ? 0.84 : isPortrait ? 1.04 : 1.0))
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
      lineHeight = Math.round(fontSize * 1.72)
      if (lines.length * lineHeight <= availableQuoteHeight) break
      fontSize -= 2
    }

    const totalBlockHeight = lines.length * lineHeight
    const centerY = isLandscape ? height * 0.46 : isLunar ? height * 0.52 : height * 0.485
    let startY = centerY - totalBlockHeight / 2 + fontSize * 0.85

    ctx.fillStyle = inkPrimary
    for (const line of lines) {
      if (line === '') {
        startY += lineHeight * 0.55
        continue
      }
      ctx.fillText(line, textX, startY)
      startY += lineHeight
    }
    ctx.restore()

    // Bottom divider
    const footerBaseY = isStory ? height - 290 : isLandscape ? height - 135 : isPortrait ? height - 220 : height - 188
    const dividerX =
      align === 'right'
        ? width - sideMargin - 58
        : align === 'left'
          ? sideMargin + 58
          : width / 2
    ctx.save()
    ctx.strokeStyle = frameColor
    ctx.globalAlpha = isPaper ? 0.42 : 0.48
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(dividerX - 58, footerBaseY - 46)
    ctx.lineTo(dividerX + 58, footerBaseY - 46)
    ctx.stroke()
    ctx.fillStyle = frameColor
    ctx.beginPath()
    ctx.arc(dividerX, footerBaseY - 46, 3.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    // Source / Author metadata
    if (config.showMeta) {
      ctx.save()
      ctx.direction = 'rtl'
      ctx.textAlign = align
      ctx.textBaseline = 'middle'
      if (config.bookTitle.trim()) {
        ctx.font = `600 ${isStory ? 34 : 28}px "IBM Plex Sans Arabic", system-ui, sans-serif`
        ctx.fillStyle = inkPrimary
        ctx.fillText(config.bookTitle.trim(), textX, footerBaseY + 4)
      }
      if (config.author.trim()) {
        ctx.font = `400 ${isStory ? 26 : 22}px "IBM Plex Sans Arabic", system-ui, sans-serif`
        ctx.fillStyle = inkMuted
        ctx.fillText(config.author.trim(), textX, footerBaseY + (isStory ? 48 : 40))
      }
      ctx.restore()
    }
  }

  // 5. Colophon / Publisher Signature (hidden completely when «صدقة جارية خفية» is enabled!)
  if (!config.anonymousCharity) {
    ctx.save()
    ctx.direction = 'rtl'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const brandY = isStory ? height - 118 : isLandscape ? height - 66 : height - 88
    const sig = config.publisherName?.trim()
      ? `${config.publisherName.trim()}  ·  مِشكاة`
      : 'مِشكاة  ·  MISHKAH'
    ctx.font = `500 ${isStory ? 21 : 17}px "IBM Plex Sans Arabic", system-ui, sans-serif`
    ctx.fillStyle = frameColor
    ctx.globalAlpha = isPaper ? 0.72 : 0.78
    ctx.fillText(sig, width / 2, brandY)
    ctx.restore()
  }

  // 6. Soft Gallery Studio Lighting Sheen
  if (config.showSoftLight) {
    ctx.save()
    const sweep = ctx.createLinearGradient(0, 0, width * 0.9, height * 0.85)
    sweep.addColorStop(0, isPaper ? 'rgba(255, 253, 248, 0.34)' : 'rgba(255, 250, 236, 0.085)')
    sweep.addColorStop(0.28, isPaper ? 'rgba(255, 253, 248, 0.10)' : 'rgba(255, 250, 236, 0.02)')
    sweep.addColorStop(0.55, 'rgba(0, 0, 0, 0)')
    sweep.addColorStop(1, isPaper ? 'rgba(120, 88, 48, 0.08)' : 'rgba(0, 0, 0, 0.24)')
    ctx.fillStyle = sweep
    ctx.fillRect(0, 0, width, height)

    const topSpot = ctx.createRadialGradient(width * 0.22, height * 0.06, 20, width * 0.22, height * 0.06, width * 0.75)
    topSpot.addColorStop(0, isPaper ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 244, 214, 0.075)')
    topSpot.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = topSpot
    ctx.fillRect(0, 0, width, height)

    ctx.strokeStyle = isPaper ? 'rgba(255, 255, 255, 0.45)' : 'rgba(255, 255, 255, 0.10)'
    ctx.lineWidth = 2
    ctx.strokeRect(1, 1, width - 2, height - 2)
    ctx.restore()
  }
}

export async function exportQuoteCardPng(config: QuoteCardConfig, filename = 'mishkah-quote'): Promise<void> {
  await ensureFontsLoaded()
  const canvas = document.createElement('canvas')
  renderQuoteCardToCanvas(canvas, config)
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
        const safe = filename.replace(/[<>:"/\\|?*]/g, '').trim().replace(/\s+/g, '-').slice(0, 60)
        a.download = `${safe || 'mishkah-quote'}-${config.format}.png`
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
  renderQuoteCardToCanvas(canvas, config)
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
