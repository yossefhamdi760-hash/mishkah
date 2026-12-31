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
  drawMishkahBrandFooter,
  getMishkahBrandFooterMetrics,
  preloadMishkahLogo,
} from './mishkahBrandCanvas'
import {
  drawAmbientLighting,
  drawAndalusianArtwork,
  drawAuroraGlassArtwork,
  drawCinematicArtwork,
  drawDamaskRosetteArtwork,
  drawDawnGradientArtwork,
  drawEclipseArtwork,
  drawEditorialArtwork,
  drawManuscriptArtwork,
  drawMarbleArtwork,
  drawMatteCharcoalArtwork,
  drawMihrabArtwork,
  drawMinimalIvoryArtwork,
  drawOrnateArabesqueDivider,
  drawRoyalNavyArtwork,
  drawSageSerenityArtwork,
  drawTealHorizonArtwork,
  drawTerracottaEarthArtwork,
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

// Generous base line-heights so tall Quranic waqf signs (ج، صلى، قلى، م، لا) and
// stacked tashkeel (shadda + fatha/kasra/hamza) never collide with the line above.
const FONT_BASE_LINE_HEIGHT: Record<QuoteFontFamily, number> = {
  quran: 2.52,
  amiri: 2.08,
  naskh: 2.08,
  ruqaa: 2.22,
  ibm: 1.86,
  scheherazade: 2.3,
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
  | 'royal-navy'
  | 'matte-charcoal'
  | 'dawn-gradient'
  | 'terracotta-earth'
  | 'damask-rosette'
  | 'minimal-ivory'
  | 'teal-horizon'
  | 'sage-serenity'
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
    case 'royal-navy':
      return 'royal-navy'
    case 'matte-charcoal':
      return 'matte-charcoal'
    case 'dawn-gradient':
      return 'dawn-gradient'
    case 'terracotta-earth':
      return 'terracotta-earth'
    case 'damask-rosette':
      return 'damask-rosette'
    case 'minimal-ivory':
      return 'minimal-ivory'
    case 'teal-horizon':
      return 'teal-horizon'
    case 'sage-serenity':
      return 'sage-serenity'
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
  {
    id: 'crimson-velvet',
    label: 'عنابي مخملي',
    swatch: 'linear-gradient(135deg,#4D1E32,#1A0912)',
    isLight: false,
    stops: ['#4B1F33', '#2B1120', '#14080F'],
    glow: 'rgba(232,161,178,0.22)',
  },
  {
    id: 'dawn-rose',
    label: 'شفق هادئ',
    swatch: 'linear-gradient(160deg,#1B2142,#5C3651,#B2705D)',
    isLight: false,
    stops: ['#1B2142', '#4F304A', '#9D5E52'],
    glow: 'rgba(255,204,152,0.26)',
  },
  {
    id: 'deep-teal',
    label: 'فيروزي عميق',
    swatch: 'linear-gradient(135deg,#115866,#061B23)',
    isLight: false,
    stops: ['#125A68', '#0A303B', '#051821'],
    glow: 'rgba(94,234,212,0.22)',
  },
  {
    id: 'terracotta-sand',
    label: 'رمل وطين',
    swatch: 'linear-gradient(135deg,#F9EDE2,#E2C2A8)',
    isLight: true,
    stops: ['#FAF0E6', '#F0D9C5', '#DFBEA2'],
    glow: 'rgba(186,104,64,0.12)',
  },
  {
    id: 'midnight-ink',
    label: 'حبر الليل',
    swatch: 'linear-gradient(135deg,#1C2029,#090B0E)',
    isLight: false,
    stops: ['#1A1E26', '#101318', '#080A0D'],
    glow: 'rgba(212,175,55,0.14)',
  },
  {
    id: 'olive-linen',
    label: 'كتان زيتوني',
    swatch: 'linear-gradient(135deg,#F3F5EC,#D6DDC7)',
    isLight: true,
    stops: ['#F5F7EF', '#E6EBD9', '#D2DAC1'],
  },
  {
    id: 'golden-hour',
    label: 'ساعة الغروب',
    swatch: 'linear-gradient(135deg,#5A3618,#26140A,#110904)',
    isLight: false,
    stops: ['#5C3819', '#2A180B', '#120A05'],
    glow: 'rgba(244,188,82,0.28)',
  },
  {
    id: 'cool-alabaster',
    label: 'رخام بارد',
    swatch: 'linear-gradient(135deg,#FFFFFF,#EAEFF4)',
    isLight: true,
    stops: ['#FFFFFF', '#F4F7FA', '#E5EBF2'],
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
  {
    id: 'royal-navy',
    label: 'كحلي ملكي',
    subtitle: 'إسطرلاب مذهّب وإطار ملكي',
    swatch: 'radial-gradient(circle at 50% 30%, #1B3B73 0%, #0C1E3E 56%, #050C1A 100%)',
    defaults: {
      template: 'royal-navy',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'sapphire',
      frameStyle: 'none',
      textAlign: 'center',
      showOrnament: false,
      showQuoteMarks: false,
      textureType: 'grain',
      textureOpacity: 16,
      lightMode: 'top',
    },
  },
  {
    id: 'matte-charcoal',
    label: 'فحمي عصري',
    subtitle: 'أسلوب مينيمال فخم مطفي',
    swatch: 'linear-gradient(135deg, #272B33 0%, #181B21 55%, #0F1115 100%)',
    defaults: {
      template: 'matte-charcoal',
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
      textureOpacity: 20,
      lightMode: 'center',
    },
  },
  {
    id: 'dawn-gradient',
    label: 'تدرج الفجر',
    subtitle: 'نيلي ووردي وشفق دافئ',
    swatch: 'linear-gradient(165deg, #161C38 0%, #3F2B52 46%, #7C4451 78%, #B9735C 100%)',
    defaults: {
      template: 'dawn-gradient',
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
      textureOpacity: 14,
      lightMode: 'none',
    },
  },
  {
    id: 'terracotta-earth',
    label: 'طيني دافئ',
    subtitle: 'تدرج ترابي وقوس مغربي',
    swatch: 'linear-gradient(135deg, #5B3124 0%, #361C16 56%, #1B0F0C 100%)',
    defaults: {
      template: 'terracotta-earth',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'terracotta',
      frameStyle: 'none',
      textAlign: 'center',
      showOrnament: false,
      showQuoteMarks: false,
      textureType: 'cotton',
      textureOpacity: 22,
      lightMode: 'top',
    },
  },
  {
    id: 'damask-rosette',
    label: 'دمشقي مزخرف',
    subtitle: 'عنابي مخملي ووردة هندسية',
    swatch: 'radial-gradient(circle at 50% 44%, #4D213A 0%, #271020 56%, #120810 100%)',
    defaults: {
      template: 'damask-rosette',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'rose',
      frameStyle: 'none',
      textAlign: 'center',
      showOrnament: false,
      showQuoteMarks: false,
      textureType: 'grain',
      textureOpacity: 16,
      lightMode: 'center',
    },
  },
  {
    id: 'minimal-ivory',
    label: 'أبيض بسيط',
    subtitle: 'تباين عالٍ وأسلوب معاصر',
    swatch: 'linear-gradient(135deg, #FFFFFF 0%, #FAF7F0 58%, #ECE5D6 100%)',
    defaults: {
      template: 'minimal-ivory',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'gold',
      frameStyle: 'none',
      textAlign: 'right',
      showOrnament: false,
      showQuoteMarks: false,
      textureType: 'cotton',
      textureOpacity: 12,
      lightMode: 'none',
    },
  },
  {
    id: 'teal-horizon',
    label: 'فيروزي سكينة',
    subtitle: 'أقواس هادئة وتدرج بحري',
    swatch: 'linear-gradient(135deg, #115E6B 0%, #0A303D 56%, #051822 100%)',
    defaults: {
      template: 'teal-horizon',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'emerald',
      frameStyle: 'none',
      textAlign: 'center',
      showOrnament: false,
      showQuoteMarks: false,
      textureType: 'grain',
      textureOpacity: 12,
      lightMode: 'top',
    },
  },
  {
    id: 'sage-serenity',
    label: 'مريمي ناعم',
    subtitle: 'أخضر فاتح مريح للعين',
    swatch: 'linear-gradient(135deg, #F3F8F5 0%, #E1EEE6 55%, #C8DDD0 100%)',
    defaults: {
      template: 'sage-serenity',
      bgPreset: 'template-default',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      accent: 'emerald',
      frameStyle: 'none',
      textAlign: 'center',
      showOrnament: false,
      showQuoteMarks: false,
      textureType: 'cotton',
      textureOpacity: 16,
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
        : tpl === 'manuscript' ||
          tpl === 'minimal-ivory' ||
          tpl === 'sage-serenity' ||
          (tpl === 'marble' && marbleVariant === 'light')

  const defaultInk = isLightTheme ? '#1D1813' : '#F8F4EC'
  const inkPrimary = config.customTextColor?.trim() || defaultInk
  const inkMuted = isLightTheme ? '#5A4A3A' : 'rgba(248, 242, 230, 0.84)'

  const defaultFrameColor = isLightTheme
    ? config.accent === 'emerald'
      ? '#1E6B55'
      : config.accent === 'terracotta'
        ? '#9B5232'
        : config.accent === 'sapphire'
          ? '#1E5CA8'
          : config.accent === 'rose'
            ? '#9F3C56'
            : '#8E6421'
    : tpl === 'verify'
      ? '#4CC19D'
      : tpl === 'eclipse'
        ? '#E8D5A8'
        : tpl === 'royal-navy'
          ? '#EED693'
          : tpl === 'dawn-gradient'
            ? '#FFE0B5'
            : tpl === 'teal-horizon'
              ? '#5EEAD4'
              : tpl === 'matte-charcoal'
                ? '#DFC48A'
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
          : tpl === 'minimal-ivory'
            ? '#FAF8F3'
            : tpl === 'sage-serenity'
              ? '#E3EFE8'
              : tpl === 'marble'
                ? marbleVariant === 'light'
                  ? '#F3EFE8'
                  : '#14171D'
                : tpl === 'eclipse'
                  ? '#060C1A'
                  : tpl === 'royal-navy'
                    ? '#0C1D3B'
                    : tpl === 'damask-rosette'
                      ? '#25101F'
                      : tpl === 'terracotta-earth'
                        ? '#331B16'
                        : tpl === 'teal-horizon'
                          ? '#0A2E3A'
                          : tpl === 'dawn-gradient'
                            ? '#34274A'
                            : tpl === 'matte-charcoal'
                              ? '#191B20'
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

    case 'royal-navy':
      drawRoyalNavyArtwork(ctx, width, height, frameColor, isStory, isLandscape, hasCustomBg)
      break

    case 'matte-charcoal':
      drawMatteCharcoalArtwork(ctx, width, height, frameColor, isStory, isLandscape, hasCustomBg)
      break

    case 'dawn-gradient':
      drawDawnGradientArtwork(ctx, width, height, frameColor, isStory, isLandscape, hasCustomBg)
      break

    case 'terracotta-earth':
      drawTerracottaEarthArtwork(ctx, width, height, frameColor, isStory, isLandscape, hasCustomBg)
      break

    case 'damask-rosette':
      drawDamaskRosetteArtwork(ctx, width, height, frameColor, isStory, isLandscape, hasCustomBg)
      break

    case 'minimal-ivory':
      drawMinimalIvoryArtwork(ctx, width, height, frameColor, isStory, isLandscape, hasCustomBg)
      break

    case 'teal-horizon':
      drawTealHorizonArtwork(ctx, width, height, frameColor, isStory, isLandscape, hasCustomBg)
      break

    case 'sage-serenity':
      drawSageSerenityArtwork(ctx, width, height, frameColor, isStory, isLandscape, hasCustomBg)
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

  // Compute enlarged brand footer geometry once so source/dividers/ornaments NEVER collide
  const footerMetrics = getMishkahBrandFooterMetrics(width, height)
  const brandPillH = footerMetrics.pillH
  const brandY = config.anonymousCharity
    ? height - (isStory ? 96 : isLandscape ? 54 : 74)
    : isStory
      ? tpl === 'glass'
        ? height - 132 - brandPillH / 2 - 24
        : tpl === 'mihrab'
          ? height - 80
          : tpl === 'editorial'
            ? height - 98
            : tpl === 'manuscript'
              ? height - 80 - brandPillH / 2 - 18
              : height - 64 - brandPillH / 2 - 20
      : isLandscape
        ? tpl === 'glass'
          ? height - 56 - brandPillH / 2 - 16
          : tpl === 'mihrab'
            ? height - 48
            : tpl === 'editorial'
              ? height - 52
              : tpl === 'manuscript'
                ? height - 60 - brandPillH / 2 - 12
                : height - 44 - brandPillH / 2 - 14
        : isPortrait
          ? tpl === 'glass'
            ? height - 84 - brandPillH / 2 - 18
            : tpl === 'mihrab'
              ? height - 62
              : tpl === 'editorial'
                ? height - 70
                : tpl === 'manuscript'
                  ? height - 70 - brandPillH / 2 - 16
                  : height - 56 - brandPillH / 2 - 18
          : tpl === 'glass'
            ? height - 84 - brandPillH / 2 - 18
            : tpl === 'mihrab'
              ? height - 62
              : tpl === 'editorial'
                ? height - 70
                : tpl === 'manuscript'
                  ? height - 70 - brandPillH / 2 - 16
                  : height - 56 - brandPillH / 2 - 18
  const brandTopY = config.anonymousCharity ? height - 40 : brandY - brandPillH / 2
  const fontFamily: QuoteFontFamily = config.fontFamily || 'amiri'
  const fontStack = QUOTE_FONT_STACK[fontFamily] || QUOTE_FONT_STACK.amiri
  const rawLineHeightFactor =
    (FONT_BASE_LINE_HEIGHT[fontFamily] || 2.08) * (config.lineHeightMultiplier || 1.0)
  const lineHeightFactor =
    fontFamily === 'quran' || fontFamily === 'scheherazade'
      ? Math.max(2.1, rawLineHeightFactor)
      : Math.max(1.6, rawLineHeightFactor)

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
        lh = Math.round(fs * (fontFamily === 'quran' || fontFamily === 'scheherazade' ? 2.25 : 1.95))
        if (lines.length * lh <= maxH) break
        fs -= 2
      }
      let y = (isStory ? 1130 : 695) - (lines.length * lh) / 2 + lh * 0.5 + fs * 0.24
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
      ctx.fillText(
        config.author.trim(),
        width / 2,
        Math.min(brandTopY - 38, isStory ? height - 290 : isLandscape ? height - 155 : height - 180)
      )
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
    const isEditorial = tpl === 'editorial' || tpl === 'minimal-ivory'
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
            ? 580
            : isLandscape
              ? 245
              : 410
        : isStory
          ? 1040
          : isPortrait
            ? 740
            : isLandscape
              ? 340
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

      let startY = height * baseCenterRatio - totalBlockHeight / 2 + lineHeight * 0.5 + fontSize * 0.24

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

    // Optional Source ONLY rendered when user fills it in — guaranteed above enlarged brand footer!
    if (hasAnySource) {
      const safeSourceCap =
        hasSourcePrimary && hasSourceSecondary
          ? brandTopY - (isStory ? 84 : isLandscape ? 66 : 74)
          : brandTopY - (isStory ? 54 : isLandscape ? 42 : 48)
      const desiredFooterY = isStory
        ? isGlass
          ? height - 300
          : isMihrab
            ? height - 290
            : height - 268
        : isLandscape
          ? isGlass
            ? height - 188
            : isManuscript
              ? height - 196
              : height - 186
          : isPortrait
            ? isGlass
              ? height - 252
              : isMihrab
                ? height - 228
                : height - 236
            : isGlass
              ? height - 246
              : isMihrab
                ? height - 212
                : height - 228
      const footerBaseY = Math.min(desiredFooterY, safeSourceCap)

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
      const ornY = Math.min(
        brandTopY - 36,
        isStory ? height - 260 : isLandscape ? height - 172 : height - 210
      )
      drawOrnateArabesqueDivider(ctx, width / 2, ornY, isLandscape ? 64 : 84, frameColor)
    }
  }

  // ---------------------------------------------------------
  // 4. Texture & Lighting Engine Overlay (unifies depth!)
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

  // ---------------------------------------------------------
  // 5. Enlarged High-Clarity Platform Brand (bottom-right) & Website URL (bottom-left)
  //    Drawn AFTER texture/lighting so both pills stay razor-sharp on phones
  // ---------------------------------------------------------
  if (!config.anonymousCharity) {
    const sideMarginX =
      tpl === 'glass'
        ? (isStory ? 72 : isLandscape ? 92 : 78) + (isLandscape ? 22 : 24)
        : tpl === 'editorial' || tpl === 'minimal-ivory'
          ? isStory
            ? 74
            : isLandscape
              ? 68
              : 68
          : tpl === 'mihrab'
            ? isStory
              ? 70
              : isLandscape
                ? 76
                : 70
            : tpl === 'manuscript'
              ? (isStory ? 62 : isLandscape ? 42 : 52) + 18 + (isLandscape ? 16 : 16)
              : (isStory ? 62 : isLandscape ? 42 : 52) + 16

    drawMishkahBrandFooter({
      ctx,
      width,
      height,
      centerY: brandY,
      leftEdgeX: sideMarginX,
      rightEdgeX: width - sideMarginX,
      isLight: isLightTheme,
      accentColor: frameColor,
      inkPrimary,
      inkMuted,
      publisherName: config.publisherName,
    })
  }
}

export async function exportQuoteCardPng(
  config: QuoteCardConfig,
  filename = 'mishkah-card'
): Promise<void> {
  await Promise.all([
    ensureFontsLoaded(),
    !config.anonymousCharity
      ? Promise.race([
          preloadMishkahLogo(),
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
        ])
      : Promise.resolve(null),
  ])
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
  await Promise.all([
    ensureFontsLoaded(),
    !config.anonymousCharity
      ? Promise.race([
          preloadMishkahLogo(),
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
        ])
      : Promise.resolve(null),
  ])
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
