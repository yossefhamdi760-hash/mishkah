import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eraser,
  EyeOff,
  FileText,
  Film,
  Frame,
  ImagePlus,
  LayoutGrid,
  Loader2,
  Maximize2,
  Palette,
  Quote,
  RectangleHorizontal,
  RectangleVertical,
  RotateCcw,
  Sparkles,
  Square,
  SunMedium,
  Trash2,
  Type,
  X,
} from 'lucide-react'
import type {
  Highlight,
  QuoteAccent,
  QuoteCardConfig,
  QuoteFontFamily,
  QuoteFormat,
  QuoteFrameStyle,
  QuoteLightMode,
  QuoteMarbleVariant,
  QuoteTextAlign,
  QuoteTextureType,
  StudioLaunchPayload,
} from '../types'
import { QuranVideoStudio } from './QuranVideoStudio'
import { preloadMishkahLogo } from '../utils/mishkahBrandCanvas'
import {
  copyQuoteCardToClipboard,
  ensureFontsLoaded,
  exportQuoteCardPng,
  preloadCardImage,
  QUOTE_BG_PRESETS,
  QUOTE_FORMAT_DIMENSIONS,
  QUOTE_TEMPLATE_PRESETS,
  renderQuoteCardToCanvas,
  resolveTemplate,
} from '../utils/quoteCanvas'

interface QuoteStudioProps {
  initialData?: StudioLaunchPayload | null
  highlights: Highlight[]
  asModal?: boolean
  onClose?: () => void
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void
}

type MobileTabId = 'text' | 'templates' | 'colors' | 'font' | 'size'

const DEFAULT_CARD_TEXT = 'أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ'

const ACCENT_OPTIONS: Array<{ id: QuoteAccent; label: string; hex: string }> = [
  { id: 'gold', label: 'ذهبي', hex: '#D4AF37' },
  { id: 'emerald', label: 'زمردي', hex: '#4CC19D' },
  { id: 'terracotta', label: 'عقيق', hex: '#D98B5F' },
  { id: 'sapphire', label: 'لازوردي', hex: '#5DA9FF' },
  { id: 'rose', label: 'وردي', hex: '#E08A9A' },
]

const TEXT_SWATCHES = ['#F6F0E6', '#FFFFFF', '#EBD082', '#7ED3B7', '#231A12', '#17342A']
const BG_SWATCHES = ['#0B0E14', '#0F2E27', '#101F3B', '#2A1D2B', '#FAF8F3', '#F3E7CE']

const FORMAT_OPTIONS: Array<{
  id: QuoteFormat
  label: string
  ratio: string
  icon: React.ComponentType<{ className?: string }>
}> = [
  { id: 'square', label: 'مربع', ratio: '1:1', icon: Square },
  { id: 'story', label: 'ستوري / حالة', ratio: '9:16', icon: RectangleVertical },
  { id: 'portrait', label: 'بوست رأسي', ratio: '4:5', icon: RectangleVertical },
  { id: 'landscape', label: 'عريض', ratio: '16:9', icon: RectangleHorizontal },
]

const FRAME_OPTIONS: Array<{ id: QuoteFrameStyle; label: string }> = [
  { id: 'none', label: 'تلقائي القالب' },
  { id: 'thin', label: 'خطي رفيع' },
  { id: 'geometric', label: 'زوايا إسلامية' },
  { id: 'arch', label: 'قوس مِشكاة' },
  { id: 'manuscript', label: 'مخطوطة' },
  { id: 'editorial', label: 'شريط حديث' },
]

const TEXTURE_OPTIONS: Array<{ id: QuoteTextureType; label: string }> = [
  { id: 'none', label: 'بدون' },
  { id: 'grain', label: 'تحبّب سينمائي' },
  { id: 'cotton', label: 'ورق قطني' },
  { id: 'geometric', label: 'زخرفة هندسية' },
]

const LIGHT_OPTIONS: Array<{ id: QuoteLightMode; label: string }> = [
  { id: 'top', label: 'علوي' },
  { id: 'center', label: 'مركزي' },
  { id: 'none', label: 'بدون' },
]

const FONT_OPTIONS: Array<{
  id: QuoteFontFamily
  label: string
  previewStyle: React.CSSProperties
}> = [
  {
    id: 'quran',
    label: 'عثماني',
    previewStyle: { fontFamily: '"Amiri Quran", "Scheherazade New", serif' },
  },
  {
    id: 'amiri',
    label: 'أميري',
    previewStyle: { fontFamily: '"Amiri", Georgia, serif' },
  },
  {
    id: 'naskh',
    label: 'نسخ حديث',
    previewStyle: { fontFamily: '"Noto Naskh Arabic", "Scheherazade New", serif' },
  },
  {
    id: 'ruqaa',
    label: 'رقعة',
    previewStyle: { fontFamily: '"Aref Ruqaa", "Amiri", serif' },
  },
  {
    id: 'ibm',
    label: 'عصري',
    previewStyle: { fontFamily: '"IBM Plex Sans Arabic", system-ui, sans-serif' },
  },
]

const MOBILE_TABS: Array<{
  id: MobileTabId
  label: string
  icon: React.ComponentType<{ className?: string }>
}> = [
  { id: 'text', label: 'النص', icon: FileText },
  { id: 'templates', label: 'القوالب', icon: LayoutGrid },
  { id: 'colors', label: 'الملمس والصور', icon: Palette },
  { id: 'font', label: 'الخط', icon: Type },
  { id: 'size', label: 'المقاس', icon: Maximize2 },
]

function buildInitialConfig(initialData?: StudioLaunchPayload | null): QuoteCardConfig {
  if (initialData) {
    const resolved = resolveTemplate(initialData.template)
    return {
      quote: initialData.quote || '',
      spreadText: initialData.spreadText,
      rulingLabel: initialData.rulingLabel,
      badgeLabel: initialData.badgeLabel,
      bookTitle: initialData.bookTitle || '',
      author: initialData.author || '',
      chapterTitle: initialData.chapterTitle,
      publisherName: '',
      anonymousCharity: false,
      template: resolved,
      bgPreset: 'template-default',
      format: 'portrait',
      accent: initialData.accent || 'gold',
      frameStyle: 'none',
      fontFamily: resolved === 'eclipse' ? 'quran' : 'amiri',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      fontSize: 52,
      lineHeightMultiplier: 1.0,
      textAlign: resolved === 'editorial' ? 'right' : 'center',
      showOrnament: false,
      showQuoteMarks: resolved === 'andalusian' || resolved === 'glass',
      showSoftLight: true,
      showMeta: true,
      textureType: resolved === 'manuscript' ? 'cotton' : resolved === 'cinematic' ? 'grain' : 'grain',
      textureOpacity: resolved === 'cinematic' ? 46 : resolved === 'manuscript' ? 36 : 22,
      lightMode: resolved === 'mihrab' || resolved === 'cinematic' ? 'top' : resolved === 'eclipse' || resolved === 'andalusian' ? 'center' : 'none',
      marbleVariant: 'light',
      customBgImage: '',
      customBgOverlay: 52,
      customBgBlur: 4,
    }
  }

  return {
    quote: DEFAULT_CARD_TEXT,
    bookTitle: '',
    author: '',
    publisherName: '',
    anonymousCharity: false,
    template: 'mihrab',
    bgPreset: 'template-default',
    format: 'portrait',
    accent: 'gold',
    frameStyle: 'none',
    fontFamily: 'amiri',
    customBgColor: '',
    customTextColor: '',
    customAccentColor: '',
    fontSize: 54,
    lineHeightMultiplier: 1.0,
    textAlign: 'center',
    showOrnament: false,
    showQuoteMarks: false,
    showSoftLight: true,
    showMeta: true,
    textureType: 'grain',
    textureOpacity: 24,
    lightMode: 'top',
    marbleVariant: 'light',
    customBgImage: '',
    customBgOverlay: 52,
    customBgBlur: 4,
  }
}

/** Mini vector artwork badge shown inside each template preset card */
const TemplateMiniArt: React.FC<{ id: string }> = ({ id }) => {
  switch (id) {
    case 'mihrab':
      return (
        <svg viewBox="0 0 80 56" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id="m-beam" x1="0.5" y1="0" x2="0.5" y2="1">
              <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#D4AF37" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon points="36,12 44,12 64,54 16,54" fill="url(#m-beam)" />
          <path d="M18 52V28C18 16 30 9 40 6C50 9 62 16 62 28V52" fill="none" stroke="#D4AF37" strokeWidth="1.4" strokeOpacity="0.85" />
          <circle cx="40" cy="14" r="2.2" fill="#FFF4D0" />
        </svg>
      )
    case 'manuscript':
      return (
        <svg viewBox="0 0 80 56" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <rect x="6" y="6" width="68" height="44" fill="none" stroke="#9A6D28" strokeWidth="1.2" strokeOpacity="0.7" />
          <rect x="10" y="10" width="60" height="36" fill="none" stroke="#9A6D28" strokeWidth="0.7" strokeOpacity="0.55" />
          <path d="M10 22C14 16 16 14 22 10" fill="none" stroke="#9A6D28" strokeWidth="1" />
          <path d="M70 22C66 16 64 14 58 10" fill="none" stroke="#9A6D28" strokeWidth="1" />
          <path d="M10 34C14 40 16 42 22 46" fill="none" stroke="#9A6D28" strokeWidth="1" />
          <path d="M70 34C66 40 64 42 58 46" fill="none" stroke="#9A6D28" strokeWidth="1" />
          <line x1="26" y1="39" x2="54" y2="39" stroke="#9A6D28" strokeWidth="0.9" strokeOpacity="0.7" />
        </svg>
      )
    case 'editorial':
      return (
        <svg viewBox="0 0 80 56" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <text x="20" y="42" fontSize="42" fill="#D4AF37" fillOpacity="0.22" fontFamily="Amiri, serif" textAnchor="middle">م</text>
          <line x1="68" y1="8" x2="68" y2="48" stroke="#F4EEE3" strokeWidth="0.8" strokeOpacity="0.35" />
          <rect x="66.5" y="10" width="3" height="14" fill="#D4AF37" />
          <line x1="12" y1="10" x2="64" y2="10" stroke="#F4EEE3" strokeWidth="0.7" strokeOpacity="0.28" />
          <line x1="12" y1="46" x2="64" y2="46" stroke="#F4EEE3" strokeWidth="0.7" strokeOpacity="0.28" />
        </svg>
      )
    case 'eclipse':
      return (
        <svg viewBox="0 0 80 56" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <circle cx="42" cy="27" r="15.5" fill="#E8D5A8" fillOpacity="0.85" />
          <circle cx="40" cy="29" r="15" fill="#060C1A" />
          <circle cx="16" cy="14" r="1" fill="#FFF" fillOpacity="0.65" />
          <circle cx="66" cy="16" r="1.2" fill="#FFF3D4" fillOpacity="0.8" />
          <circle cx="22" cy="44" r="0.9" fill="#FFF" fillOpacity="0.55" />
          <circle cx="62" cy="42" r="0.9" fill="#D8E7FF" fillOpacity="0.65" />
        </svg>
      )
    case 'andalusian':
      return (
        <svg viewBox="0 0 80 56" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <g transform="translate(40 28)" stroke="#4CC19D" strokeWidth="0.85" fill="none" strokeOpacity="0.55">
            <rect x="-12" y="-12" width="24" height="24" />
            <rect x="-12" y="-12" width="24" height="24" transform="rotate(45)" />
            <rect x="-24" y="-12" width="16" height="16" strokeOpacity="0.25" transform="translate(-8 -4) rotate(45)" />
            <rect x="16" y="-12" width="16" height="16" strokeOpacity="0.25" transform="translate(8 -4) rotate(45)" />
          </g>
        </svg>
      )
    case 'glass':
      return (
        <div
          className="absolute inset-2 rounded-lg"
          style={{
            background: 'linear-gradient(135deg, rgba(255,255,255,0.22), rgba(255,255,255,0.05))',
            border: '1px solid rgba(255,255,255,0.38)',
            boxShadow: '0 4px 12px rgba(0,0,0,0.35)',
            backdropFilter: 'blur(4px)',
          }}
        />
      )
    case 'cinematic':
      return (
        <svg viewBox="0 0 80 56" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <rect x="6" y="6" width="68" height="44" fill="none" stroke="#F4EEE3" strokeWidth="0.6" strokeOpacity="0.32" />
          <path d="M6 12V6H12M68 6H74V12M6 44V50H12M74 44V50H68" fill="none" stroke="#D4AF37" strokeWidth="1.2" strokeOpacity="0.8" />
        </svg>
      )
    case 'marble':
      return (
        <svg viewBox="0 0 80 56" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <path d="M-4 36 C 18 28, 30 42, 46 24 C 58 10, 68 18, 86 8" fill="none" stroke="#B58E48" strokeWidth="0.95" strokeOpacity="0.55" />
          <path d="M8 58 C 28 38, 42 40, 74 16" fill="none" stroke="#6E6659" strokeWidth="0.7" strokeOpacity="0.3" />
          <rect x="8" y="8" width="64" height="40" fill="none" stroke="#B58E48" strokeWidth="0.7" strokeOpacity="0.5" />
        </svg>
      )
    case 'royal-navy':
      return (
        <svg viewBox="0 0 80 56" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <rect x="6" y="6" width="68" height="44" fill="none" stroke="#EED693" strokeWidth="1" strokeOpacity="0.65" />
          <circle cx="40" cy="28" r="16" fill="none" stroke="#EED693" strokeWidth="0.8" strokeOpacity="0.45" />
          <circle cx="40" cy="28" r="19" fill="none" stroke="#7EB6FF" strokeWidth="0.6" strokeDasharray="2 3" strokeOpacity="0.55" />
          <polygon points="6,4 8,6 6,8 4,6" fill="#EED693" />
          <polygon points="74,4 76,6 74,8 72,6" fill="#EED693" />
        </svg>
      )
    case 'matte-charcoal':
      return (
        <svg viewBox="0 0 80 56" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <rect x="8" y="8" width="64" height="40" fill="none" stroke="#F4EEE3" strokeWidth="0.5" strokeOpacity="0.22" />
          <path d="M8 18V8H18M62 8H72V18M8 38V48H18M62 48H72V38" fill="none" stroke="#DFC48A" strokeWidth="1.5" strokeOpacity="0.9" />
          <line x1="30" y1="16" x2="50" y2="16" stroke="#DFC48A" strokeWidth="1.2" />
        </svg>
      )
    case 'dawn-gradient':
      return (
        <svg viewBox="0 0 80 56" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <rect x="7" y="7" width="66" height="42" rx="8" fill="none" stroke="#FFE0B5" strokeWidth="0.9" strokeOpacity="0.5" />
          <path d="M12 46 Q40 28 68 46" fill="none" stroke="#FFE0B5" strokeWidth="0.9" strokeOpacity="0.45" />
          <circle cx="24" cy="17" r="1" fill="#FFF4DE" fillOpacity="0.8" />
          <circle cx="58" cy="15" r="1.2" fill="#FFF4DE" fillOpacity="0.7" />
        </svg>
      )
    case 'terracotta-earth':
      return (
        <svg viewBox="0 0 80 56" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <path d="M16 49V26Q16 10 40 10Q64 10 64 26V49Z" fill="none" stroke="#E6A06F" strokeWidth="1.1" strokeOpacity="0.7" />
          <rect x="6" y="6" width="68" height="44" fill="none" stroke="#E6A06F" strokeWidth="0.5" strokeOpacity="0.3" />
        </svg>
      )
    case 'damask-rosette':
      return (
        <svg viewBox="0 0 80 56" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <rect x="6" y="6" width="68" height="44" fill="none" stroke="#E8A1B2" strokeWidth="0.9" strokeOpacity="0.6" />
          <circle cx="40" cy="28" r="14" fill="none" stroke="#F4D1B8" strokeWidth="0.75" strokeOpacity="0.45" />
          <g transform="translate(40 28)" stroke="#F4D1B8" strokeWidth="0.7" fill="none" strokeOpacity="0.45">
            <rect x="-8" y="-8" width="16" height="16" />
            <rect x="-8" y="-8" width="16" height="16" transform="rotate(45)" />
          </g>
        </svg>
      )
    case 'minimal-ivory':
      return (
        <svg viewBox="0 0 80 56" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <line x1="12" y1="10" x2="68" y2="10" stroke="#1D1813" strokeWidth="0.8" strokeOpacity="0.28" />
          <line x1="12" y1="46" x2="68" y2="46" stroke="#1D1813" strokeWidth="0.8" strokeOpacity="0.28" />
          <rect x="64" y="18" width="2.8" height="20" fill="#9A7228" />
        </svg>
      )
    case 'teal-horizon':
      return (
        <svg viewBox="0 0 80 56" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <rect x="7" y="7" width="66" height="42" rx="7" fill="none" stroke="#5EEAD4" strokeWidth="0.9" strokeOpacity="0.55" />
          <circle cx="70" cy="10" r="18" fill="none" stroke="#5EEAD4" strokeWidth="0.7" strokeOpacity="0.3" />
          <circle cx="70" cy="10" r="28" fill="none" stroke="#5EEAD4" strokeWidth="0.6" strokeOpacity="0.2" />
        </svg>
      )
    case 'sage-serenity':
      return (
        <svg viewBox="0 0 80 56" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <rect x="8" y="8" width="64" height="40" fill="none" stroke="#2D6A52" strokeWidth="1" strokeOpacity="0.55" />
          <circle cx="40" cy="28" r="13" fill="none" stroke="#2D6A52" strokeWidth="0.6" strokeOpacity="0.25" />
          <polygon points="8,6 10,8 8,10 6,8" fill="#2D6A52" />
          <polygon points="72,6 74,8 72,10 70,8" fill="#2D6A52" />
        </svg>
      )
    default:
      return null
  }
}

export const QuoteStudio: React.FC<QuoteStudioProps> = ({
  initialData,
  highlights,
  asModal = false,
  onClose,
  onNotify,
}) => {
  const desktopCanvasRef = useRef<HTMLCanvasElement>(null)
  const mobileCanvasRef = useRef<HTMLCanvasElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [fontsReady, setFontsReady] = useState(false)
  const [logoReady, setLogoReady] = useState(false)
  const [customImgEl, setCustomImgEl] = useState<HTMLImageElement | null>(null)
  const [exporting, setExporting] = useState(false)
  const [copied, setCopied] = useState(false)
  const [mobileTab, setMobileTab] = useState<MobileTabId>('templates')
  const [mobilePanelExpanded, setMobilePanelExpanded] = useState(false)
  const [modalEntered, setModalEntered] = useState(!asModal)
  const [studioMode, setStudioMode] = useState<'card' | 'video'>(
    initialData?.initialMode === 'video' ? 'video' : 'card'
  )

  const [config, setConfig] = useState<QuoteCardConfig>(() => buildInitialConfig(initialData))

  // Only list user's real saved highlights (exclude philosophical seed books)
  const userHighlights = useMemo(
    () => highlights.filter((h) => !h.id.startsWith('seed-') && !h.bookId.startsWith('seed-')),
    [highlights]
  )

  useEffect(() => {
    if (!asModal) return
    const raf = requestAnimationFrame(() => setModalEntered(true))
    return () => cancelAnimationFrame(raf)
  }, [asModal])

  useEffect(() => {
    let active = true
    void ensureFontsLoaded().then(() => {
      if (active) setFontsReady(true)
    })
    void preloadMishkahLogo().then((img) => {
      if (active && img) setLogoReady(true)
    })
    return () => {
      active = false
    }
  }, [])

  // Preload custom background image whenever it changes
  useEffect(() => {
    if (!config.customBgImage) {
      setCustomImgEl(null)
      return
    }
    let active = true
    void preloadCardImage(config.customBgImage).then((img) => {
      if (active) setCustomImgEl(img)
    })
    return () => {
      active = false
    }
  }, [config.customBgImage])

  // Render live WYSIWYG high-DPI canvas preview
  useEffect(() => {
    if (studioMode !== 'card') return
    const opts = { isExport: false, customImageEl: customImgEl }
    if (desktopCanvasRef.current) {
      renderQuoteCardToCanvas(desktopCanvasRef.current, config, opts)
    }
    if (mobileCanvasRef.current) {
      renderQuoteCardToCanvas(mobileCanvasRef.current, config, opts)
    }
  }, [config, fontsReady, logoReady, customImgEl, studioMode])

  const handleCloseModal = () => {
    if (!asModal || !onClose) return
    setModalEntered(false)
    window.setTimeout(() => onClose(), 220)
  }

  const handleReset = () => {
    setConfig(buildInitialConfig(initialData))
    onNotify('أُعيد ضبط إعدادات البطاقة', 'info')
  }

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      onNotify('يرجى اختيار ملف صورة صالح (JPG, PNG, WebP)', 'error')
      return
    }
    if (file.size > 15 * 1024 * 1024) {
      onNotify('حجم الصورة كبير جداً، اختر صورة أقل من 15 ميجابايت.', 'error')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setConfig((prev) => ({
          ...prev,
          customBgImage: reader.result as string,
          customBgOverlay: prev.customBgOverlay ?? 52,
          customBgBlur: prev.customBgBlur ?? 4,
          customBgColor: '',
        }))
        onNotify('تم تطبيق الصورة كخلفية للبطاقة', 'success')
      }
    }
    reader.readAsDataURL(file)
  }

  const handleDownload = async () => {
    setExporting(true)
    try {
      const nameBase = config.bookTitle.trim() || 'mishkah-card'
      await exportQuoteCardPng(config, nameBase)
      onNotify('تم تصدير البطاقة بدقة عالية (PNG)', 'success')
    } catch {
      onNotify('تعذر تصدير الصورة، حاول مرة أخرى.', 'error')
    } finally {
      setExporting(false)
    }
  }

  const handleCopyImage = async () => {
    const ok = await copyQuoteCardToClipboard(config)
    if (ok) {
      setCopied(true)
      onNotify('نُسخت صورة البطاقة إلى الحافظة', 'success')
      window.setTimeout(() => setCopied(false), 1800)
    } else {
      onNotify('متصفحك لا يدعم نسخ الصور مباشرة، استخدم زر تصدير PNG.', 'info')
    }
  }

  const applyTemplatePreset = (presetId: string) => {
    const preset = QUOTE_TEMPLATE_PRESETS.find((p) => p.id === presetId)
    if (!preset) return
    setConfig((prev) => ({
      ...prev,
      ...preset.defaults,
      badgeLabel: preset.id === 'eclipse' ? prev.badgeLabel : undefined,
    }))
  }

  const activeTemplate = resolveTemplate(config.template)
  const dims = QUOTE_FORMAT_DIMENSIONS[config.format]

  /* ---------------------------------------------------------
     Reusable Modular Controls
  --------------------------------------------------------- */

  const renderTextControls = (compact = false) => (
    <div className={compact ? 'space-y-2.5' : 'space-y-4'}>
      {userHighlights.length > 0 && (
        <div className="space-y-1">
          <label className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            استيراد من تظليلاتك ({userHighlights.length})
          </label>
          <select
            onChange={(e) => {
              const chosen = userHighlights.find((h) => h.id === e.target.value)
              if (chosen) {
                setConfig((prev) => ({
                  ...prev,
                  quote: chosen.quote,
                  bookTitle: chosen.bookTitle || '',
                  author: chosen.bookAuthor || '',
                }))
              }
            }}
            defaultValue=""
            className="w-full rounded-xl px-3 py-2 text-xs outline-none cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-sunken)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <option value="" disabled>
              — اختر اقتباساً محفوظاً —
            </option>
            {userHighlights.slice(0, 30).map((h) => (
              <option key={h.id} value={h.id}>
                {h.bookTitle ? `${h.bookTitle}: ` : ''}
                {h.quote.slice(0, 44)}...
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
            نص البطاقة
          </label>
          {config.quote && (
            <button
              type="button"
              onClick={() => setConfig((prev) => ({ ...prev, quote: '' }))}
              className="inline-flex items-center gap-1 text-[10.5px] font-medium px-2 py-0.5 rounded-lg cursor-pointer transition-colors hover:brightness-110"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--text-muted)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <Eraser className="w-3 h-3" />
              <span>مسح</span>
            </button>
          )}
        </div>
        <textarea
          value={config.quote}
          onChange={(e) => setConfig((prev) => ({ ...prev, quote: e.target.value }))}
          rows={compact ? 3 : 4}
          placeholder="اكتب الآية أو الحديث أو الفائدة هنا..."
          className="w-full font-reading text-[15px] leading-relaxed rounded-xl p-2.5 outline-none resize-none transition-colors focus:border-[var(--accent-primary)]"
          style={{
            backgroundColor: 'var(--bg-sunken)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-subtle)',
          }}
        />
      </div>

      {/* Verify comparison inputs when verify template is active */}
      {activeTemplate === 'verify' && (
        <div
          className="grid grid-cols-3 gap-2 p-2.5 rounded-xl"
          style={{
            backgroundColor: 'rgba(212, 85, 102, 0.08)',
            border: '1px solid rgba(212, 85, 102, 0.25)',
          }}
        >
          <div className="col-span-2 space-y-1">
            <label className="text-[10.5px] font-medium" style={{ color: '#EE96A1' }}>
              العبارة المنتشرة
            </label>
            <input
              type="text"
              value={config.spreadText || ''}
              onChange={(e) => setConfig((prev) => ({ ...prev, spreadText: e.target.value }))}
              placeholder="النص المنتشر..."
              className="w-full rounded-lg px-2 py-1.5 text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10.5px] font-medium" style={{ color: '#EE96A1' }}>
              الحكم
            </label>
            <input
              type="text"
              value={config.rulingLabel || ''}
              onChange={(e) => setConfig((prev) => ({ ...prev, rulingLabel: e.target.value }))}
              placeholder="لا يصح"
              className="w-full rounded-lg px-2 py-1.5 text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            />
          </div>
        </div>
      )}

      {/* Optional clean source input — disappears completely when empty */}
      <div className={compact ? 'grid grid-cols-2 gap-2' : 'space-y-2'}>
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
              المصدر (اختياري)
            </label>
            {config.bookTitle && !compact && (
              <button
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, bookTitle: '' }))}
                className="text-[10px] cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                إخفاء
              </button>
            )}
          </div>
          <input
            type="text"
            value={config.bookTitle}
            onChange={(e) => setConfig((prev) => ({ ...prev, bookTitle: e.target.value }))}
            placeholder={compact ? 'مثال: سورة الرعد' : 'مثال: سورة الرعد · آية ٢٨ أو رواه البخاري'}
            className="w-full rounded-xl px-2.5 py-2 text-xs outline-none transition-colors focus:border-[var(--accent-primary)]"
            style={{
              backgroundColor: 'var(--bg-sunken)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              تخريج / تفصيل (اختياري)
            </label>
            {config.author && !compact && (
              <button
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, author: '' }))}
                className="text-[10px] cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                إخفاء
              </button>
            )}
          </div>
          <input
            type="text"
            value={config.author}
            onChange={(e) => setConfig((prev) => ({ ...prev, author: e.target.value }))}
            placeholder={compact ? 'يختفي إن تُرك فارغاً' : 'يختفي تماماً إذا تركته فارغاً'}
            className="w-full rounded-xl px-2.5 py-2 text-xs outline-none transition-colors focus:border-[var(--accent-primary)]"
            style={{
              backgroundColor: 'var(--bg-sunken)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          />
        </div>
      </div>

      {/* Signature / Anonymous Charity */}
      <div
        className="rounded-xl p-2.5 space-y-2"
        style={{
          backgroundColor: config.anonymousCharity ? 'var(--accent-secondary-soft)' : 'var(--bg-sunken)',
          border: config.anonymousCharity
            ? '1px solid rgba(59, 163, 133, 0.38)'
            : '1px solid var(--border-subtle)',
        }}
      >
        <button
          type="button"
          onClick={() => setConfig((prev) => ({ ...prev, anonymousCharity: !prev.anonymousCharity }))}
          className="w-full flex items-center justify-between gap-2 cursor-pointer text-right"
        >
          <div className="flex items-center gap-2 min-w-0">
            <EyeOff
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: config.anonymousCharity ? 'var(--accent-secondary)' : 'var(--text-muted)' }}
            />
            <div className="min-w-0">
              <div className="text-[11.5px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                صدقة جارية خفية
              </div>
              {!compact && (
                <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                  إخفاء التوقيع تماماً من البطاقة
                </div>
              )}
            </div>
          </div>
          <span
            className="w-8 h-[18px] rounded-full p-0.5 transition-colors flex items-center shrink-0"
            style={{
              backgroundColor: config.anonymousCharity ? 'var(--accent-secondary)' : 'var(--bg-elevated-2)',
              justifyContent: config.anonymousCharity ? 'flex-start' : 'flex-end',
            }}
          >
            <span className="w-3.5 h-3.5 rounded-full bg-white shadow-sm" />
          </span>
        </button>

        {!config.anonymousCharity && (
          <input
            type="text"
            value={config.publisherName || ''}
            onChange={(e) => setConfig((prev) => ({ ...prev, publisherName: e.target.value }))}
            placeholder="اسمك بجانب مِشكاة (اختياري)"
            className="w-full rounded-lg px-2.5 py-1.5 text-[11px] outline-none"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          />
        )}
      </div>
    </div>
  )

  const renderTemplatesControls = (compact = false) => (
    <div className="space-y-2.5">
      <div className={compact ? 'grid grid-cols-4 gap-1.5' : 'grid grid-cols-2 gap-2'}>
        {QUOTE_TEMPLATE_PRESETS.map((tpl) => {
          const active =
            activeTemplate === tpl.id &&
            (!config.bgPreset || config.bgPreset === 'template-default') &&
            !config.customBgColor
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => applyTemplatePreset(tpl.id)}
              className={`group rounded-2xl text-right cursor-pointer transition-all active:scale-[0.98] ${
                compact ? 'p-1 space-y-1' : 'p-1.5 space-y-1.5'
              }`}
              style={{
                backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                border: active ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
              }}
            >
              <div
                className={`w-full rounded-xl relative overflow-hidden border border-white/10 ${
                  compact ? 'h-11' : 'h-14'
                }`}
                style={{ background: tpl.swatch }}
              >
                <TemplateMiniArt id={tpl.id} />
                {active && (
                  <span
                    className="absolute top-1 left-1 w-4 h-4 rounded-full flex items-center justify-center shadow"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-primary-ink)',
                    }}
                  >
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                )}
              </div>
              <div className="px-0.5 min-w-0">
                <div
                  className={`${compact ? 'text-[9.5px] text-center' : 'text-[11px]'} font-semibold truncate`}
                  style={{ color: active ? 'var(--accent-primary)' : 'var(--text-primary)' }}
                >
                  {compact ? tpl.label.replace('المخطوطة ', '').replace('غلاف كتاب ', '').replace('البطاقة ', '') : tpl.label}
                </div>
                {!compact && (
                  <div className="text-[9.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {tpl.subtitle}
                  </div>
                )}
              </div>
            </button>
          )
        })}
      </div>

      {/* Marble Variant Switcher */}
      {activeTemplate === 'marble' && (
        <div
          className="flex items-center justify-between gap-2 p-2 rounded-xl"
          style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
        >
          <span className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            لون الرخام
          </span>
          <div className="inline-flex gap-1">
            {(
              [
                { id: 'light', label: 'رخام فاتح' },
                { id: 'dark', label: 'رخام داكن' },
              ] as Array<{ id: QuoteMarbleVariant; label: string }>
            ).map((opt) => {
              const active = (config.marbleVariant || 'light') === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, marbleVariant: opt.id }))}
                  className="px-2.5 py-1 rounded-lg text-[10.5px] font-semibold cursor-pointer transition-all"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-elevated)',
                    color: active ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
                  }}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )

  const renderTextureAndPhotoControls = (compact = false) => (
    <div className={compact ? 'space-y-2.5' : 'space-y-4'}>
      {/* Custom Photo Background Uploader */}
      <div
        className="rounded-xl p-2.5 space-y-2"
        style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold inline-flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <ImagePlus className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
            <span>صورة خلفية مخصصة</span>
          </span>
          {config.customBgImage && (
            <button
              type="button"
              onClick={() => setConfig((prev) => ({ ...prev, customBgImage: '' }))}
              className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-lg cursor-pointer"
              style={{ color: '#EE96A1', backgroundColor: 'rgba(212,85,102,0.12)' }}
            >
              <Trash2 className="w-2.5 h-2.5" />
              <span>إزالة</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full py-2 px-3 rounded-xl text-[11px] font-medium cursor-pointer transition-all flex items-center justify-center gap-2 hover:brightness-110"
          style={{
            backgroundColor: config.customBgImage ? 'var(--accent-primary-soft)' : 'var(--bg-elevated)',
            color: config.customBgImage ? 'var(--accent-primary)' : 'var(--text-primary)',
            border: config.customBgImage ? '1px solid var(--accent-primary)' : '1px dashed var(--border-strong)',
          }}
        >
          <ImagePlus className="w-3.5 h-3.5" />
          <span>{config.customBgImage ? 'تغيير الصورة من جهازك' : 'رفع صورة من جهازك'}</span>
        </button>

        {config.customBgImage && (
          <div className={compact ? 'grid grid-cols-2 gap-2.5 pt-1' : 'space-y-2.5 pt-1'}>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10.5px]">
                <span style={{ color: 'var(--text-muted)' }}>التعتيم</span>
                <span className="font-bold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                  {config.customBgOverlay ?? 52}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={90}
                step={2}
                value={config.customBgOverlay ?? 52}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, customBgOverlay: Number(e.target.value) }))
                }
                className="mishkah-slider w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10.5px]">
                <span style={{ color: 'var(--text-muted)' }}>الضبابية</span>
                <span className="font-bold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                  {config.customBgBlur ?? 4}px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                step={1}
                value={config.customBgBlur ?? 4}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, customBgBlur: Number(e.target.value) }))
                }
                className="mishkah-slider w-full"
              />
            </div>
          </div>
        )}
      </div>

      {/* Texture & Lighting Engine */}
      <div className="space-y-2">
        <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
          محرك الملمس (Texture)
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {TEXTURE_OPTIONS.map((tx) => {
            const active = (config.textureType || 'none') === tx.id
            return (
              <button
                key={tx.id}
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, textureType: tx.id }))}
                className="py-1.5 px-1 rounded-xl text-[10px] font-medium cursor-pointer transition-all truncate"
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                  color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  border: active ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                }}
              >
                {compact ? tx.label.split(' ')[0] : tx.label}
              </button>
            )
          })}
        </div>

        {(config.textureType || 'none') !== 'none' && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10.5px]">
              <span style={{ color: 'var(--text-muted)' }}>شفافية الملمس</span>
              <span className="font-bold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                {config.textureOpacity ?? 24}%
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={95}
              step={5}
              value={config.textureOpacity ?? 24}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, textureOpacity: Number(e.target.value) }))
              }
              className="mishkah-slider w-full"
            />
          </div>
        )}
      </div>

      {/* Lighting / Glow Mode */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold inline-flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
          <SunMedium className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
          <span>الإضاءة والتوهج</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {LIGHT_OPTIONS.map((lm) => {
            const active = (config.lightMode || 'none') === lm.id
            return (
              <button
                key={lm.id}
                type="button"
                onClick={() =>
                  setConfig((prev) => ({
                    ...prev,
                    lightMode: lm.id,
                    showSoftLight: lm.id !== 'none',
                  }))
                }
                className="py-1.5 rounded-xl text-[10.5px] font-medium cursor-pointer transition-all"
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                  color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  border: active ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                }}
              >
                {lm.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Text / Accent / Background Color Override */}
      <div className={compact ? 'grid grid-cols-2 gap-2' : 'space-y-3'}>
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            <span>لون النص</span>
            {config.customTextColor && (
              <button
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, customTextColor: '' }))}
                className="text-[10px] cursor-pointer"
                style={{ color: 'var(--accent-primary)' }}
              >
                تلقائي
              </button>
            )}
          </div>
          <div
            className="flex items-center gap-1 px-2 py-1.5 rounded-xl overflow-x-auto no-scrollbar"
            style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
          >
            {(compact ? TEXT_SWATCHES.slice(0, 4) : TEXT_SWATCHES).map((hex) => {
              const active = config.customTextColor?.toLowerCase() === hex.toLowerCase()
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, customTextColor: hex }))}
                  className={`w-5 h-5 shrink-0 rounded-full cursor-pointer border border-black/20 transition-transform ${
                    active ? 'scale-110 ring-2 ring-[var(--accent-primary)]' : 'opacity-85 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: hex }}
                  aria-label={`لون نص ${hex}`}
                />
              )
            })}
            <input
              type="color"
              value={config.customTextColor || '#F6F0E6'}
              onChange={(e) => setConfig((prev) => ({ ...prev, customTextColor: e.target.value }))}
              title="لون نص مخصص"
              className="w-5 h-5 shrink-0 rounded-full cursor-pointer border-0 bg-transparent mr-auto"
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            <span>لون الإضاءة والزخرفة</span>
            {config.customAccentColor && (
              <button
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, customAccentColor: '' }))}
                className="text-[10px] cursor-pointer"
                style={{ color: 'var(--accent-primary)' }}
              >
                افتراضي
              </button>
            )}
          </div>
          <div
            className="flex items-center gap-1 px-2 py-1.5 rounded-xl overflow-x-auto no-scrollbar"
            style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
          >
            {(compact ? ACCENT_OPTIONS.slice(0, 4) : ACCENT_OPTIONS).map((acc) => {
              const active = !config.customAccentColor && config.accent === acc.id
              return (
                <button
                  key={acc.id}
                  type="button"
                  title={acc.label}
                  onClick={() =>
                    setConfig((prev) => ({ ...prev, accent: acc.id, customAccentColor: '' }))
                  }
                  className={`w-5 h-5 shrink-0 rounded-full cursor-pointer transition-transform ${
                    active ? 'scale-110 ring-2 ring-white/80' : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: acc.hex }}
                />
              )
            })}
            <input
              type="color"
              value={config.customAccentColor || '#D4AF37'}
              onChange={(e) => setConfig((prev) => ({ ...prev, customAccentColor: e.target.value }))}
              title="لون زخرفة مخصص"
              className="w-5 h-5 shrink-0 rounded-full cursor-pointer border-0 bg-transparent mr-auto"
            />
          </div>
        </div>
      </div>

      {/* Optional Solid/Gradient Background Presets (override template backdrop) */}
      {!config.customBgImage && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            <span>استبدال الخلفية اللونية</span>
            {(config.customBgColor || (config.bgPreset && config.bgPreset !== 'template-default')) && (
              <button
                type="button"
                onClick={() =>
                  setConfig((prev) => ({
                    ...prev,
                    bgPreset: 'template-default',
                    customBgColor: '',
                  }))
                }
                className="inline-flex items-center gap-0.5 text-[10px] cursor-pointer"
                style={{ color: 'var(--accent-primary)' }}
              >
                <RotateCcw className="w-2.5 h-2.5" /> القالب
              </button>
            )}
          </div>
          <div className={compact ? 'grid grid-cols-5 gap-1.5' : 'grid grid-cols-5 gap-1.5'}>
            {QUOTE_BG_PRESETS.slice(1).map((bg) => {
              const active = !config.customBgColor && config.bgPreset === bg.id
              return (
                <button
                  key={bg.id}
                  type="button"
                  title={bg.label}
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      bgPreset: bg.id,
                      customBgColor: '',
                    }))
                  }
                  className="p-0.5 rounded-lg cursor-pointer transition-all"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                    border: active ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                  }}
                >
                  <span className="block w-full h-5 rounded-md border border-black/10" style={{ background: bg.swatch }} />
                </button>
              )
            })}
            <div className="flex items-center justify-center rounded-lg" style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}>
              <input
                type="color"
                value={config.customBgColor || BG_SWATCHES[0]}
                onChange={(e) => setConfig((prev) => ({ ...prev, customBgColor: e.target.value }))}
                title="لون خلفية مخصص"
                className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )

  const renderFontControls = (compact = false) => (
    <div className={compact ? 'space-y-2.5' : 'space-y-4'}>
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
          نوع الخط
        </div>
        <div className={compact ? 'grid grid-cols-5 gap-1.5' : 'grid grid-cols-2 gap-2'}>
          {FONT_OPTIONS.map((ff) => {
            const active = (config.fontFamily || 'amiri') === ff.id
            return (
              <button
                key={ff.id}
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, fontFamily: ff.id }))}
                className={`rounded-xl cursor-pointer transition-all flex flex-col items-center justify-center ${
                  compact ? 'py-2 px-1 gap-0.5' : 'py-2.5 px-3 gap-0.5'
                }`}
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                  color: active ? 'var(--accent-primary)' : 'var(--text-primary)',
                  border: active ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                }}
              >
                <span className={compact ? 'text-[14px] leading-tight' : 'text-[16px] leading-tight'} style={ff.previewStyle}>
                  أبجد
                </span>
                <span className="text-[10px] font-medium leading-none opacity-80">{ff.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Font Size Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
            حجم الخط
          </span>
          <span className="font-bold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
            {config.fontSize}px
          </span>
        </div>
        <input
          type="range"
          min={28}
          max={82}
          step={2}
          value={config.fontSize}
          onChange={(e) => setConfig((prev) => ({ ...prev, fontSize: Number(e.target.value) }))}
          className="mishkah-slider w-full"
        />
      </div>

      {/* Line Spacing + Alignment */}
      <div className={compact ? 'grid grid-cols-2 gap-2.5 items-end' : 'space-y-3'}>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium" style={{ color: 'var(--text-muted)' }}>
              تباعد السطور
            </span>
            <span className="font-semibold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
              {(config.lineHeightMultiplier || 1).toFixed(2)}×
            </span>
          </div>
          <input
            type="range"
            min={0.8}
            max={1.35}
            step={0.05}
            value={config.lineHeightMultiplier || 1}
            onChange={(e) =>
              setConfig((prev) => ({ ...prev, lineHeightMultiplier: Number(e.target.value) }))
            }
            className="mishkah-slider w-full"
          />
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            المحاذاة
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'right', label: 'يمين', icon: AlignRight },
                { id: 'center', label: 'وسط', icon: AlignCenter },
                { id: 'left', label: 'يسار', icon: AlignLeft },
              ] as Array<{
                id: QuoteTextAlign
                label: string
                icon: React.ComponentType<{ className?: string }>
              }>
            ).map((opt) => {
              const Icon = opt.icon
              const active = config.textAlign === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, textAlign: opt.id }))}
                  className="inline-flex items-center justify-center gap-1 py-1.5 rounded-xl text-[10.5px] font-medium transition-all cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                    color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    border: active ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {!compact && <span>{opt.label}</span>}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )

  const renderSizeAndFrameControls = (compact = false) => (
    <div className={compact ? 'space-y-2.5' : 'space-y-3.5'}>
      {/* Sizes */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
          المقاس والشكل
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {FORMAT_OPTIONS.map((f) => {
            const Icon = f.icon
            const active = config.format === f.id
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, format: f.id }))}
                className="py-2 px-1 rounded-xl flex flex-col items-center gap-1 transition-all cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                  color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  border: active ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
                  {compact ? f.ratio : f.label.split(' ')[0]}
                </span>
                {!compact && <span className="text-[9px] opacity-70">{f.ratio}</span>}
              </button>
            )
          })}
        </div>
      </div>

      {/* Extra Frame Override */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
          إطار إضافي فوق القالب
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {FRAME_OPTIONS.map((fr) => {
            const active =
              (fr.id === 'none' && (!config.showOrnament || config.frameStyle === 'none')) ||
              (config.showOrnament && config.frameStyle === fr.id)
            return (
              <button
                key={fr.id}
                type="button"
                onClick={() =>
                  setConfig((prev) => ({
                    ...prev,
                    frameStyle: fr.id,
                    showOrnament: fr.id !== 'none',
                  }))
                }
                className="py-2 px-1.5 rounded-xl text-[10.5px] font-medium cursor-pointer transition-all truncate"
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                  color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  border: active ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                }}
              >
                {fr.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Quote Marks Toggle */}
      <button
        type="button"
        onClick={() => setConfig((prev) => ({ ...prev, showQuoteMarks: !prev.showQuoteMarks }))}
        className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-[11px] font-medium cursor-pointer transition-all"
        style={{
          backgroundColor: config.showQuoteMarks ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
          color: config.showQuoteMarks ? 'var(--accent-primary)' : 'var(--text-muted)',
          border: config.showQuoteMarks ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
        }}
      >
        <Quote className="w-3.5 h-3.5" />
        <span>علامات التنصيص الزخرفية</span>
      </button>
    </div>
  )

  /* ---------------------------------------------------------
     Desktop 3-Column Professional Design Workspace (lg+)
  --------------------------------------------------------- */
  const desktopWorkspace = (
    <div className="hidden lg:flex w-full h-full overflow-hidden">
      {/* RIGHT SIDEBAR (RTL start): Content & Artistic Templates */}
      <aside
        className="w-[320px] xl:w-[348px] shrink-0 h-full overflow-y-auto p-4 space-y-5 border-l"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center gap-2">
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center"
              style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
            </span>
            <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              النص والقوالب الفنية
            </h2>
          </div>
          <button
            type="button"
            onClick={handleReset}
            title="إعادة ضبط"
            className="p-1.5 rounded-lg cursor-pointer transition-colors hover:brightness-110"
            style={{ color: 'var(--text-muted)', backgroundColor: 'var(--bg-sunken)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {renderTextControls(false)}

        <div className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
            <LayoutGrid className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
            <span>8 قوالب فنية ومعمارية</span>
          </div>
          {renderTemplatesControls(false)}
        </div>
      </aside>

      {/* CENTER STAGE: Fixed Live High-DPI Canvas Preview */}
      <section
        className="flex-1 min-w-0 h-full flex flex-col relative overflow-hidden"
        style={{ backgroundColor: 'var(--bg-sunken)' }}
      >
        <div
          className="absolute inset-0 pointer-events-none opacity-45"
          style={{
            background:
              'radial-gradient(circle at 50% 44%, var(--accent-primary-soft), transparent 62%)',
          }}
        />

        {/* Floating Top Action Bar */}
        <div
          className="relative z-10 shrink-0 px-5 py-3 flex items-center justify-between gap-3 border-b"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 74%, transparent)',
            backdropFilter: 'blur(12px)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold tabular-nums"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <Frame className="w-3 h-3" style={{ color: 'var(--accent-primary)' }} />
              <span>{dims.ratio}</span>
              <span className="opacity-45">·</span>
              <span>
                {dims.width}×{dims.height}
              </span>
            </span>
            <span className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
              {QUOTE_TEMPLATE_PRESETS.find((t) => t.id === activeTemplate)?.label || dims.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyImage()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer hover:brightness-110"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {copied ? (
                <Check className="w-3.5 h-3.5" style={{ color: 'var(--accent-secondary)' }} />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copied ? 'نُسخت' : 'نسخ'}</span>
            </button>

            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleDownload()}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer hover:-translate-y-0.5 hover:brightness-105 disabled:opacity-60"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
                boxShadow: '0 8px 22px -10px var(--accent-primary-glow)',
              }}
            >
              {exporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{exporting ? 'جارٍ التصدير...' : 'تصدير PNG'}</span>
            </button>
          </div>
        </div>

        {/* Centered Canvas Viewport */}
        <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center p-6 xl:p-8">
          <canvas
            ref={desktopCanvasRef}
            className="max-w-full max-h-full w-auto h-auto block rounded-xl transition-all duration-300"
            style={{
              boxShadow: '0 34px 86px -20px rgba(0, 0, 0, 0.82), 0 0 0 1px rgba(255,255,255,0.08)',
            }}
            aria-label="معاينة البطاقة"
          />
        </div>
      </section>

      {/* LEFT SIDEBAR (RTL end): Photo, Texture, Lighting, Typography & Frame */}
      <aside
        className="w-[320px] xl:w-[348px] shrink-0 h-full overflow-y-auto p-4 space-y-5 border-r"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center gap-2 pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <span
            className="w-7 h-7 rounded-lg flex items-center justify-center"
            style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)' }}
          >
            <Palette className="w-3.5 h-3.5" />
          </span>
          <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            الملمس والإضاءة والتنسيق
          </h2>
        </div>

        {renderTextureAndPhotoControls(false)}

        <div className="pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          {renderSizeAndFrameControls(false)}
        </div>

        <div className="pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          {renderFontControls(false)}
        </div>
      </aside>
    </div>
  )

  /* ---------------------------------------------------------
     Mobile Fixed Preview + Bottom Tabbed Dock (< lg)
  --------------------------------------------------------- */
  const mobileWorkspace = (
    <div className="lg:hidden flex flex-col w-full h-full overflow-hidden">
      {/* Fixed Upper Preview Stage (always visible!) */}
      <div
        className="flex-1 min-h-0 flex flex-col relative overflow-hidden"
        style={{ backgroundColor: 'var(--bg-sunken)' }}
      >
        <div
          className="absolute inset-0 pointer-events-none opacity-40"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, var(--accent-primary-soft), transparent 65%)',
          }}
        />

        {/* Quick Export & Copy Bar right above the card */}
        <div className="relative z-10 shrink-0 px-3 pt-2.5 pb-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleDownload()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[11.5px] font-bold cursor-pointer active:scale-95 transition-transform disabled:opacity-60"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
                boxShadow: '0 6px 18px -8px var(--accent-primary-glow)',
              }}
            >
              {exporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>تصدير PNG</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyImage()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11.5px] font-semibold cursor-pointer active:scale-95 transition-transform"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {copied ? (
                <Check className="w-3.5 h-3.5" style={{ color: 'var(--accent-secondary)' }} />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copied ? 'نُسخت' : 'نسخ'}</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="رفع صورة خلفية"
              className="p-1.5 rounded-lg cursor-pointer"
              style={{
                backgroundColor: config.customBgImage ? 'var(--accent-primary-soft)' : 'var(--bg-elevated)',
                color: config.customBgImage ? 'var(--accent-primary)' : 'var(--text-muted)',
                border: config.customBgImage ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
              }}
            >
              <ImagePlus className="w-3.5 h-3.5" />
            </button>
            <span
              className="px-2 py-1 rounded-lg text-[10px] font-semibold tabular-nums"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-muted)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {dims.ratio}
            </span>
            <button
              type="button"
              onClick={handleReset}
              aria-label="إعادة ضبط"
              className="p-1.5 rounded-lg cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-muted)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Always-Visible Centered Canvas */}
        <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center px-3 py-2">
          <canvas
            ref={mobileCanvasRef}
            className="max-w-full max-h-full w-auto h-auto block rounded-xl transition-all duration-200"
            style={{
              boxShadow: '0 22px 54px -14px rgba(0, 0, 0, 0.78), 0 0 0 1px rgba(255,255,255,0.08)',
            }}
            aria-label="معاينة البطاقة"
          />
        </div>
      </div>

      {/* Bottom Compact Tabbed Editor Sheet */}
      <div
        className="shrink-0 flex flex-col border-t"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          boxShadow: '0 -12px 32px -18px rgba(0,0,0,0.65)',
        }}
      >
        <button
          type="button"
          onClick={() => setMobilePanelExpanded((v) => !v)}
          className="w-full flex items-center justify-between px-3.5 py-1.5 cursor-pointer border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
            {MOBILE_TABS.find((t) => t.id === mobileTab)?.label}
          </span>
          <span className="inline-flex items-center gap-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
            <span>{mobilePanelExpanded ? 'تصغير' : 'توسيع'}</span>
            {mobilePanelExpanded ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </span>
        </button>

        <div
          className={`overflow-y-auto px-3 py-2.5 transition-[max-height] duration-200 ${
            mobilePanelExpanded ? 'max-h-[44dvh]' : 'max-h-[184px]'
          }`}
        >
          {mobileTab === 'text' && renderTextControls(true)}
          {mobileTab === 'templates' && renderTemplatesControls(true)}
          {mobileTab === 'colors' && renderTextureAndPhotoControls(true)}
          {mobileTab === 'font' && renderFontControls(true)}
          {mobileTab === 'size' && renderSizeAndFrameControls(true)}
        </div>

        {/* 5-Tab Bottom Icon Toolbar */}
        <div
          className={`grid grid-cols-5 gap-1 px-2 pt-1.5 border-t ${asModal ? 'pb-safe' : 'pb-1.5'}`}
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-canvas)',
          }}
        >
          {MOBILE_TABS.map((tab) => {
            const Icon = tab.icon
            const active = mobileTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMobileTab(tab.id)}
                className="relative flex flex-col items-center justify-center gap-0.5 py-2 rounded-xl cursor-pointer transition-all active:scale-95"
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'transparent',
                  color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
                }}
              >
                <Icon className="w-[17px] h-[17px]" />
                <span className="text-[9.5px] font-semibold leading-none whitespace-nowrap">
                  {tab.label === 'الملمس والصور' ? 'الملمس' : tab.label}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )

  const hiddenFileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept="image/*"
      onChange={handleImageUpload}
      className="hidden"
    />
  )

  const modeSwitcher = (
    <div
      className="inline-flex items-center gap-1 p-1 rounded-full shrink-0"
      style={{
        backgroundColor: 'var(--bg-sunken)',
        border: '1px solid var(--border-subtle)',
      }}
      role="tablist"
      aria-label="وضع الاستوديو"
    >
      <button
        type="button"
        role="tab"
        aria-selected={studioMode === 'card'}
        onClick={() => setStudioMode('card')}
        className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-full text-[11.5px] font-bold cursor-pointer transition-all"
        style={{
          backgroundColor: studioMode === 'card' ? 'var(--accent-primary-soft)' : 'transparent',
          color: studioMode === 'card' ? 'var(--accent-primary)' : 'var(--text-muted)',
          boxShadow: studioMode === 'card' ? 'inset 0 0 0 1px var(--border-strong)' : 'none',
        }}
      >
        <Sparkles className="w-3.5 h-3.5" />
        <span>بطاقة اقتباس</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={studioMode === 'video'}
        onClick={() => setStudioMode('video')}
        className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-full text-[11.5px] font-bold cursor-pointer transition-all"
        style={{
          backgroundColor: studioMode === 'video' ? 'var(--accent-primary-soft)' : 'transparent',
          color: studioMode === 'video' ? 'var(--accent-primary)' : 'var(--text-muted)',
          boxShadow: studioMode === 'video' ? 'inset 0 0 0 1px var(--border-strong)' : 'none',
        }}
      >
        <Film className="w-3.5 h-3.5" />
        <span>فيديو الآيات</span>
      </button>
    </div>
  )

  const videoStudioView = (
    <QuranVideoStudio
      initialSurahNumber={initialData?.surahNumber}
      initialFromAyah={initialData?.fromAyah}
      initialToAyah={initialData?.toAyah}
      initialReciter={initialData?.reciter}
      asModal={asModal}
      onNotify={onNotify}
    />
  )

  if (!asModal) {
    return (
      <div className="w-full h-[calc(100dvh-58px-76px-max(12px,env(safe-area-inset-bottom,0px)))] md:h-[calc(100dvh-62px)] flex flex-col overflow-hidden">
        {hiddenFileInput}
        <div
          className="shrink-0 h-[50px] px-3.5 sm:px-5 flex items-center justify-center sm:justify-between gap-3 border-b"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="hidden sm:flex items-center gap-2 min-w-0">
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--accent-primary-soft)',
                color: 'var(--accent-primary)',
              }}
            >
              {studioMode === 'video' ? <Film className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
            </span>
            <span className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
              {studioMode === 'video' ? 'استوديو فيديو الآيات · بدون خوادم خارجية' : 'استوديو بطاقات مِشكاة'}
            </span>
          </div>
          {modeSwitcher}
        </div>

        <div className="flex-1 min-h-0 overflow-hidden">
          {studioMode === 'video' ? (
            videoStudioView
          ) : (
            <>
              {desktopWorkspace}
              {mobileWorkspace}
            </>
          )}
        </div>
      </div>
    )
  }

  return (
    <div
      className={`fixed inset-0 z-[100] mishkah-backdrop flex items-center justify-center lg:p-5 ${
        modalEntered ? 'bg-black/88 backdrop-blur-sm opacity-100' : 'bg-black/0 opacity-0'
      }`}
      onClick={handleCloseModal}
    >
      {hiddenFileInput}
      <div
        className={`relative w-full h-dvh min-h-0 lg:h-[min(90dvh,880px)] lg:max-w-[1320px] lg:rounded-3xl flex flex-col overflow-hidden mishkah-popover ${
          modalEntered ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-5 scale-[0.98]'
        }`}
        style={{
          backgroundColor: 'var(--bg-canvas)',
          border: '1px solid var(--border-subtle)',
          boxShadow: 'var(--shadow-float)',
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={studioMode === 'video' ? 'استوديو فيديو الآيات' : 'استوديو البطاقات'}
      >
        {/* Compact Modal Header */}
        <div
          className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3.5 sm:px-4 py-2.5 border-b"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)' }}
            >
              {studioMode === 'video' ? <Film className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
            </span>
            <div className="min-w-0">
              <h2 className="font-reading text-base sm:text-lg font-bold leading-normal py-0.5 truncate" style={{ color: 'var(--text-primary)' }}>
                {studioMode === 'video' ? 'استوديو فيديو الآيات' : 'استوديو البطاقات'}
              </h2>
              <p className="text-[10.5px] mt-0.5 hidden md:block truncate" style={{ color: 'var(--text-muted)' }}>
                {studioMode === 'video'
                  ? 'توليد وتحميل فيديو الآيات بالصوت والخط العثماني داخل المتصفح مباشرة'
                  : 'قوالب فنية ومعمارية عالية الدقة — مطابقة تماماً للصورة المُصدّرة'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {modeSwitcher}
            <button
              type="button"
              onClick={handleCloseModal}
              className="p-2 rounded-xl cursor-pointer transition-colors hover:brightness-110"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
              aria-label="إغلاق الاستوديو"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-hidden">
          {studioMode === 'video' ? (
            videoStudioView
          ) : (
            <>
              {desktopWorkspace}
              {mobileWorkspace}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
