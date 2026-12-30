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
  Frame,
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
  QuoteTextAlign,
  StudioLaunchPayload,
} from '../types'
import {
  copyQuoteCardToClipboard,
  ensureFontsLoaded,
  exportQuoteCardPng,
  QUOTE_BG_PRESETS,
  QUOTE_FORMAT_DIMENSIONS,
  QUOTE_TEMPLATE_PRESETS,
  renderQuoteCardToCanvas,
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

const TEXT_SWATCHES = ['#F4EEE3', '#FFFFFF', '#EBD082', '#7ED3B7', '#241C14', '#17342A']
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
  { id: 'none', label: 'بدون إطار' },
  { id: 'thin', label: 'خطي رفيع' },
  { id: 'geometric', label: 'زوايا إسلامية' },
  { id: 'arch', label: 'قوس مِشكاة' },
  { id: 'manuscript', label: 'مخطوطة' },
  { id: 'editorial', label: 'شريط حديث' },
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
  { id: 'colors', label: 'الألوان', icon: Palette },
  { id: 'font', label: 'الخط', icon: Type },
  { id: 'size', label: 'المقاس', icon: Maximize2 },
]

function buildInitialConfig(initialData?: StudioLaunchPayload | null): QuoteCardConfig {
  if (initialData) {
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
      template: initialData.template || 'dark',
      bgPreset: 'template-default',
      format: 'portrait',
      accent: initialData.accent || 'gold',
      frameStyle: initialData.template === 'minimal' || initialData.template === 'glass' ? 'none' : 'geometric',
      fontFamily: initialData.template === 'lunar' ? 'quran' : 'amiri',
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
      fontSize: 52,
      lineHeightMultiplier: 1.0,
      textAlign: 'center',
      showOrnament: initialData.template !== 'minimal' && initialData.template !== 'glass',
      showQuoteMarks: initialData.template !== 'lunar',
      showSoftLight: initialData.template !== 'minimal',
      showMeta: true,
    }
  }

  return {
    quote: DEFAULT_CARD_TEXT,
    bookTitle: '',
    author: '',
    publisherName: '',
    anonymousCharity: false,
    template: 'dark',
    bgPreset: 'template-default',
    format: 'portrait',
    accent: 'gold',
    frameStyle: 'geometric',
    fontFamily: 'amiri',
    customBgColor: '',
    customTextColor: '',
    customAccentColor: '',
    fontSize: 54,
    lineHeightMultiplier: 1.0,
    textAlign: 'center',
    showOrnament: true,
    showQuoteMarks: true,
    showSoftLight: true,
    showMeta: true,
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
  const [fontsReady, setFontsReady] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [copied, setCopied] = useState(false)
  const [mobileTab, setMobileTab] = useState<MobileTabId>('templates')
  const [mobilePanelExpanded, setMobilePanelExpanded] = useState(false)
  const [modalEntered, setModalEntered] = useState(!asModal)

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
    return () => {
      active = false
    }
  }, [])

  // Render live WYSIWYG high-DPI canvas preview on both mounted refs (only visible layout is rendered by CSS, but keeping both synced handles resize smoothly)
  useEffect(() => {
    if (desktopCanvasRef.current) {
      renderQuoteCardToCanvas(desktopCanvasRef.current, config, { isExport: false })
    }
    if (mobileCanvasRef.current) {
      renderQuoteCardToCanvas(mobileCanvasRef.current, config, { isExport: false })
    }
  }, [config, fontsReady])

  const handleCloseModal = () => {
    if (!asModal || !onClose) return
    setModalEntered(false)
    window.setTimeout(() => onClose(), 220)
  }

  const handleReset = () => {
    setConfig(buildInitialConfig(initialData))
    onNotify('أُعيد ضبط إعدادات البطاقة', 'info')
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
      badgeLabel: preset.id === 'lunar' ? prev.badgeLabel : undefined,
    }))
  }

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
          rows={compact ? 3 : 5}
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
      {config.template === 'verify' && (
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
      <div className={compact ? 'grid grid-cols-2 gap-2' : 'space-y-2.5'}>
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

      {!compact && (
        <p className="text-[10.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          يظهر أسفل البطاقة توقيع المنصة النظيف «مِشكاة · MISHKAH» فقط، ويختفي المصدر تلقائياً ما لم تكتبه.
        </p>
      )}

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
            placeholder="اسمك أو حسابك بجانب مِشكاة (اختياري)"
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
    <div className={compact ? 'grid grid-cols-3 gap-2' : 'grid grid-cols-2 gap-2.5'}>
      {QUOTE_TEMPLATE_PRESETS.map((tpl) => {
        const active =
          config.template === tpl.id &&
          (!config.bgPreset || config.bgPreset === 'template-default') &&
          !config.customBgColor
        return (
          <button
            key={tpl.id}
            type="button"
            onClick={() => applyTemplatePreset(tpl.id)}
            className={`group rounded-2xl text-right cursor-pointer transition-all active:scale-[0.98] ${
              compact ? 'p-1.5 space-y-1.5' : 'p-2 space-y-2'
            }`}
            style={{
              backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
              border: active ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
            }}
          >
            <div
              className={`w-full rounded-xl relative overflow-hidden border border-white/10 ${
                compact ? 'h-12' : 'h-14'
              }`}
              style={{ background: tpl.swatch }}
            >
              {tpl.id === 'glass' && (
                <div
                  className="absolute inset-1.5 rounded-lg"
                  style={{
                    background: 'rgba(255,255,255,0.14)',
                    border: '1px solid rgba(255,255,255,0.28)',
                  }}
                />
              )}
              {tpl.id === 'lunar' && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="w-3.5 h-3.5 rounded-full bg-[#E6D4A6]/85 shadow-[0_0_12px_rgba(230,212,166,0.7)]" />
                </div>
              )}
              {active && (
                <span
                  className="absolute top-1 left-1 w-4 h-4 rounded-full flex items-center justify-center"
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
                className={`${compact ? 'text-[10.5px]' : 'text-[11.5px]'} font-semibold truncate`}
                style={{ color: active ? 'var(--accent-primary)' : 'var(--text-primary)' }}
              >
                {tpl.label}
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
  )

  const renderColorsControls = (compact = false) => (
    <div className={compact ? 'space-y-2.5' : 'space-y-4'}>
      {/* Background gradient presets */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
          <span>تشكيلة الخلفيات</span>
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
              <RotateCcw className="w-2.5 h-2.5" /> افتراضي
            </button>
          )}
        </div>
        <div className={compact ? 'grid grid-cols-6 gap-1.5' : 'grid grid-cols-4 gap-1.5'}>
          {QUOTE_BG_PRESETS.map((bg) => {
            const active = !config.customBgColor && (config.bgPreset || 'template-default') === bg.id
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
                className="p-1 rounded-xl flex flex-col items-center gap-1 cursor-pointer transition-all"
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                  border: active ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                }}
              >
                <span
                  className={`w-full rounded-lg border border-black/10 ${compact ? 'h-5' : 'h-6'}`}
                  style={{ background: bg.swatch }}
                />
                {!compact && (
                  <span
                    className="text-[9px] truncate max-w-full"
                    style={{ color: active ? 'var(--accent-primary)' : 'var(--text-muted)' }}
                  >
                    {bg.label.split(' ')[0]}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Solid custom background color */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
          <span>لون خلفية مخصص</span>
          {config.customBgColor && (
            <button
              type="button"
              onClick={() => setConfig((prev) => ({ ...prev, customBgColor: '' }))}
              className="text-[10px] cursor-pointer"
              style={{ color: 'var(--accent-primary)' }}
            >
              إلغاء
            </button>
          )}
        </div>
        <div
          className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl"
          style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
        >
          {BG_SWATCHES.map((hex) => {
            const active = config.customBgColor?.toLowerCase() === hex.toLowerCase()
            return (
              <button
                key={hex}
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, customBgColor: hex }))}
                className={`w-6 h-6 rounded-full cursor-pointer border border-white/15 transition-transform ${
                  active ? 'scale-110 ring-2 ring-[var(--accent-primary)]' : 'opacity-85 hover:opacity-100'
                }`}
                style={{ backgroundColor: hex }}
                aria-label={`خلفية ${hex}`}
              />
            )
          })}
          <input
            type="color"
            value={config.customBgColor || '#0B0E14'}
            onChange={(e) => setConfig((prev) => ({ ...prev, customBgColor: e.target.value }))}
            title="اختر لون خلفية دقيق"
            className="w-6 h-6 rounded-full cursor-pointer border-0 bg-transparent mr-auto"
          />
        </div>
      </div>

      {/* Text color & Accent/Frame color */}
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
              value={config.customTextColor || '#F4EEE3'}
              onChange={(e) => setConfig((prev) => ({ ...prev, customTextColor: e.target.value }))}
              title="لون نص مخصص"
              className="w-5 h-5 shrink-0 rounded-full cursor-pointer border-0 bg-transparent mr-auto"
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            <span>لون الإطار والزخرفة</span>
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
      <div className={compact ? 'grid grid-cols-2 gap-2.5 items-end' : 'space-y-3.5'}>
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
    <div className={compact ? 'space-y-2.5' : 'space-y-4'}>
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

      {/* Frames */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
          الإطار والزخرفة
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {FRAME_OPTIONS.map((fr) => {
            const active =
              (fr.id === 'none' && (!config.showOrnament || config.frameStyle === 'none')) ||
              (config.showOrnament && (config.frameStyle || 'geometric') === fr.id)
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

      {/* Visual toggles */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => setConfig((prev) => ({ ...prev, showQuoteMarks: !prev.showQuoteMarks }))}
          className="inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-[11px] font-medium cursor-pointer transition-all"
          style={{
            backgroundColor: config.showQuoteMarks ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
            color: config.showQuoteMarks ? 'var(--accent-primary)' : 'var(--text-muted)',
            border: config.showQuoteMarks ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
          }}
        >
          <Quote className="w-3.5 h-3.5" />
          <span>علامات تنصيص</span>
        </button>

        <button
          type="button"
          onClick={() => setConfig((prev) => ({ ...prev, showSoftLight: !prev.showSoftLight }))}
          className="inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-[11px] font-medium cursor-pointer transition-all"
          style={{
            backgroundColor: config.showSoftLight ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
            color: config.showSoftLight ? 'var(--accent-primary)' : 'var(--text-muted)',
            border: config.showSoftLight ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
          }}
        >
          <SunMedium className="w-3.5 h-3.5" />
          <span>إضاءة ناعمة</span>
        </button>
      </div>
    </div>
  )

  /* ---------------------------------------------------------
     Desktop 3-Column Professional Design Workspace (lg+)
  --------------------------------------------------------- */
  const desktopWorkspace = (
    <div
      className={`hidden lg:flex w-full overflow-hidden ${
        asModal ? 'h-full rounded-b-3xl' : 'h-[calc(100dvh-62px)]'
      }`}
    >
      {/* RIGHT SIDEBAR (RTL start): Content & Presets */}
      <aside
        className="w-[316px] xl:w-[336px] shrink-0 h-full overflow-y-auto p-4 space-y-5 border-l"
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
              النص والقوالب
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
            <span>قوالب جاهزة بضغطة واحدة</span>
          </div>
          {renderTemplatesControls(false)}
        </div>
      </aside>

      {/* CENTER STAGE: Fixed Live High-DPI Canvas Preview */}
      <section
        className="flex-1 min-w-0 h-full flex flex-col relative overflow-hidden"
        style={{ backgroundColor: 'var(--bg-sunken)' }}
      >
        {/* Subtle studio radial ambience */}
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
            backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 72%, transparent)',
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
              {dims.label}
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
              boxShadow: '0 32px 80px -20px rgba(0, 0, 0, 0.78), 0 0 0 1px rgba(255,255,255,0.08)',
            }}
            aria-label="معاينة البطاقة"
          />
        </div>
      </section>

      {/* LEFT SIDEBAR (RTL end): Design, Typography, Colors & Frame */}
      <aside
        className="w-[316px] xl:w-[336px] shrink-0 h-full overflow-y-auto p-4 space-y-5 border-r"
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
            التنسيق والمظهر
          </h2>
        </div>

        {renderSizeAndFrameControls(false)}

        <div className="pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          {renderFontControls(false)}
        </div>

        <div className="pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          {renderColorsControls(false)}
        </div>
      </aside>
    </div>
  )

  /* ---------------------------------------------------------
     Mobile Fixed Preview + Bottom Tabbed Dock (< lg)
  --------------------------------------------------------- */
  const mobileWorkspace = (
    <div
      className={`lg:hidden flex flex-col w-full overflow-hidden ${
        asModal
          ? 'h-full'
          : 'h-[calc(100dvh-58px-74px-max(12px,env(safe-area-inset-bottom,0px)))]'
      }`}
    >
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
              boxShadow: '0 20px 50px -14px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255,255,255,0.08)',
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
        {/* Sheet Header Handle */}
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

        {/* Active Tab Controls */}
        <div
          className={`overflow-y-auto px-3 py-2.5 transition-[max-height] duration-200 ${
            mobilePanelExpanded ? 'max-h-[42dvh]' : 'max-h-[178px]'
          }`}
        >
          {mobileTab === 'text' && renderTextControls(true)}
          {mobileTab === 'templates' && renderTemplatesControls(true)}
          {mobileTab === 'colors' && renderColorsControls(true)}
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
                <span className="text-[10px] font-semibold leading-none">{tab.label}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )

  if (!asModal) {
    return (
      <div className="w-full">
        {desktopWorkspace}
        {mobileWorkspace}
      </div>
    )
  }

  return (
    <div
      className={`fixed inset-0 z-[100] mishkah-backdrop flex items-center justify-center lg:p-5 ${
        modalEntered ? 'bg-black/78 opacity-100' : 'bg-black/0 opacity-0'
      }`}
      onClick={handleCloseModal}
    >
      <div
        className={`relative w-full h-dvh lg:h-[min(90dvh,860px)] lg:max-w-[1280px] lg:rounded-3xl flex flex-col overflow-hidden mishkah-popover ${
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
        aria-label="استوديو البطاقات"
      >
        {/* Compact Modal Header */}
        <div
          className="shrink-0 flex items-center justify-between px-4 py-2.5 border-b"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2">
            <span
              className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)' }}
            >
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-reading text-lg font-bold leading-none" style={{ color: 'var(--text-primary)' }}>
                استوديو البطاقات
              </h2>
              <p className="text-[10.5px] mt-0.5 hidden sm:block" style={{ color: 'var(--text-muted)' }}>
                معاينة حية مطابقة للصورة المُصدّرة بدقة عالية
              </p>
            </div>
          </div>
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

        <div className="flex-1 min-h-0">
          {desktopWorkspace}
          {mobileWorkspace}
        </div>
      </div>
    </div>
  )
}
