import React, { useEffect, useRef, useState } from 'react'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  Copy,
  Download,
  EyeOff,
  Frame,
  Loader2,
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
  QuoteTemplate,
  QuoteTextAlign,
  StudioLaunchPayload,
} from '../types'
import {
  copyQuoteCardToClipboard,
  ensureFontsLoaded,
  exportQuoteCardPng,
  QUOTE_BG_PRESETS,
  QUOTE_FORMAT_DIMENSIONS,
  renderQuoteCardToCanvas,
} from '../utils/quoteCanvas'

interface QuoteStudioProps {
  initialData?: StudioLaunchPayload | null
  highlights: Highlight[]
  asModal?: boolean
  onClose?: () => void
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void
}

const DEFAULT_QUOTE =
  'ليس الصمتُ عجزاً عن الكلام، بل هو تربيةُ النفس على ألا تنطق إلا بما يُضيء معنىً أو يُصلح وهماً.'

export const QuoteStudio: React.FC<QuoteStudioProps> = ({
  initialData,
  highlights,
  asModal = false,
  onClose,
  onNotify,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [fontsReady, setFontsReady] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [copied, setCopied] = useState(false)

  const [config, setConfig] = useState<QuoteCardConfig>(() => ({
    quote: initialData?.quote || highlights[0]?.quote || DEFAULT_QUOTE,
    spreadText: initialData?.spreadText,
    rulingLabel: initialData?.rulingLabel,
    badgeLabel: initialData?.badgeLabel,
    bookTitle: initialData?.bookTitle || highlights[0]?.bookTitle || 'في جوهر الصمت والحكمة',
    author: initialData?.author || highlights[0]?.bookAuthor || 'نصوص من التراث الفلسفي',
    chapterTitle: initialData?.chapterTitle,
    publisherName: '',
    anonymousCharity: false,
    template: initialData?.template || 'dark',
    bgPreset: 'template-default',
    format: 'portrait',
    accent: initialData?.accent || 'gold',
    frameStyle: 'geometric',
    fontFamily: 'amiri',
    customTextColor: '',
    customAccentColor: '',
    fontSize: 52,
    textAlign: 'center',
    showOrnament: true,
    showQuoteMarks: true,
    showSoftLight: true,
    showMeta: true,
  }))
  const [modalEntered, setModalEntered] = useState(!asModal)

  // Smooth modal entrance transition
  useEffect(() => {
    if (!asModal) return
    const raf = requestAnimationFrame(() => setModalEntered(true))
    return () => cancelAnimationFrame(raf)
  }, [asModal])

  const handleCloseModal = () => {
    if (!asModal || !onClose) return
    setModalEntered(false)
    window.setTimeout(() => onClose(), 260)
  }

  // Load Google Fonts cleanly before first canvas render
  useEffect(() => {
    let active = true
    void ensureFontsLoaded().then(() => {
      if (active) setFontsReady(true)
    })
    return () => {
      active = false
    }
  }, [])

  // Render live WYSIWYG high-DPI canvas preview
  useEffect(() => {
    if (!canvasRef.current) return
    renderQuoteCardToCanvas(canvasRef.current, config)
  }, [config, fontsReady])

  const handleDownload = async () => {
    setExporting(true)
    try {
      await exportQuoteCardPng(config, config.bookTitle || 'mishkah-quote')
      onNotify('تم تصدير بطاقة الاقتباس بدقة عالية (PNG)', 'success')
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
      onNotify('متصفحك لا يدعم نسخ الصور مباشرة، استخدم زر التحميل.', 'info')
    }
  }

  const templates: Array<{ id: QuoteTemplate; label: string; swatch: string }> = [
    { id: 'dark', label: 'داكن فاخر', swatch: 'linear-gradient(135deg, #1E222A, #090B0E)' },
    { id: 'paper', label: 'ورقي تحريري', swatch: 'linear-gradient(135deg, #F7F0E2, #E6D6B9)' },
    { id: 'gradient', label: 'متدرج فني', swatch: 'linear-gradient(135deg, #163730, #2A2116)' },
    { id: 'lunar', label: 'تذكير قمري', swatch: 'linear-gradient(180deg, #070E1C, #14223D)' },
    { id: 'verify', label: 'تصحيح حديث', swatch: 'linear-gradient(135deg, #2B171D, #0E231D)' },
  ]

  const formats: Array<{ id: QuoteFormat; label: string; sub: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'portrait', label: 'فيسبوك', sub: '4:5', icon: RectangleVertical },
    { id: 'square', label: 'مربع', sub: '1:1', icon: Square },
    { id: 'landscape', label: 'أفقي', sub: '16:9', icon: RectangleHorizontal },
    { id: 'story', label: 'ستوري', sub: '9:16', icon: RectangleVertical },
  ]

  const accents: Array<{ id: QuoteAccent; label: string; hex: string }> = [
    { id: 'gold', label: 'ذهب عتيق', hex: '#D4AF37' },
    { id: 'emerald', label: 'زمرد', hex: '#48B392' },
    { id: 'terracotta', label: 'عقيق دافئ', hex: '#D98B5F' },
    { id: 'sapphire', label: 'لازوردي', hex: '#5DA9FF' },
    { id: 'rose', label: 'وردي هادئ', hex: '#E08A9A' },
  ]

  const frameStyles: Array<{ id: QuoteFrameStyle; label: string }> = [
    { id: 'geometric', label: 'هندسي رفيع' },
    { id: 'arch', label: 'قوس مشكاة' },
    { id: 'editorial', label: 'مجلة حديثة' },
    { id: 'manuscript', label: 'مخطوطة' },
  ]

  const fontFamilies: Array<{ id: QuoteFontFamily; label: string; sampleClass: string }> = [
    { id: 'amiri', label: 'الأميري الأدبي', sampleClass: 'font-reading' },
    { id: 'scheherazade', label: 'شهرزاد كلاسيك', sampleClass: 'font-reading' },
    { id: 'quran', label: 'الرسم القرآني', sampleClass: 'font-quran' },
    { id: 'ibm', label: 'عصري حديث', sampleClass: 'font-ui' },
  ]

  const previewAspectClass =
    config.format === 'story'
      ? 'w-full max-w-[290px] sm:max-w-[320px] aspect-[9/16]'
      : config.format === 'portrait'
        ? 'w-full max-w-[360px] sm:max-w-[400px] aspect-[4/5]'
        : config.format === 'landscape'
          ? 'w-full max-w-[540px] aspect-video'
          : 'w-full max-w-[450px] aspect-square'

  const dims = QUOTE_FORMAT_DIMENSIONS[config.format]

  const studioBody = (
    <div className={`grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start ${asModal ? '' : 'pb-28 md:pb-14 animate-fade-in-up'}`}>
      {/* Live Canvas Preview Column */}
      <div className="lg:col-span-7 flex flex-col items-center justify-center">
        <div
          className="w-full rounded-3xl p-5 sm:p-8 flex items-center justify-center relative overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-sunken)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div
            className="absolute inset-0 opacity-40 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 50% 35%, var(--accent-primary-soft), transparent 68%)',
            }}
          />
          <div
            className={`relative z-10 rounded-xl overflow-hidden transition-all duration-300 ${previewAspectClass}`}
            style={{
              boxShadow: '0 28px 70px -18px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255,255,255,0.06)',
            }}
          >
            <canvas
              ref={canvasRef}
              className="w-full h-full block"
              aria-label="معاينة بطاقة الاقتباس"
            />
          </div>
        </div>

        {/* Export actions below preview on desktop/mobile */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3 w-full">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleDownload()}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl text-sm font-semibold transition-all cursor-pointer hover:-translate-y-0.5 hover:brightness-105 disabled:opacity-60"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-ink)',
              boxShadow: '0 10px 26px -10px var(--accent-primary-glow)',
            }}
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            <span>{exporting ? 'جارٍ التصدير...' : 'تصدير PNG عالي الدقة'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyImage()}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl text-sm font-medium transition-all cursor-pointer hover:brightness-110"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            {copied ? <Check className="w-4 h-4" style={{ color: 'var(--accent-secondary)' }} /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'نُسخت' : 'نسخ الصورة'}</span>
          </button>
        </div>
        <p className="text-[11px] mt-2.5" style={{ color: 'var(--text-muted)' }}>
          الدقة الفعلية للتصدير: {dims.width} × {dims.height} بكسل ({dims.ratio} · {dims.label})
        </p>
      </div>

      {/* Controls Column */}
      <div className="lg:col-span-5 surface-card rounded-3xl p-5 sm:p-6 space-y-5">
        {!asModal && (
          <div className="pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <h2 className="font-reading text-2xl font-bold flex items-center gap-2">
              <Sparkles className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
              <span>استوديو البطاقات</span>
            </h2>
            <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              حوّل أي اقتباس إلى بطاقة تحريرية أنيقة جاهزة للمشاركة
            </p>
          </div>
        )}

        {/* Quick pick from saved highlights */}
        {highlights.length > 0 && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              اختر من تظليلاتك المحفوظة
            </label>
            <select
              onChange={(e) => {
                const chosen = highlights.find((h) => h.id === e.target.value)
                if (chosen) {
                  setConfig((prev) => ({
                    ...prev,
                    quote: chosen.quote,
                    bookTitle: chosen.bookTitle,
                    author: chosen.bookAuthor,
                    chapterTitle: chosen.chapterTitle,
                  }))
                }
              }}
              defaultValue=""
              className="w-full rounded-xl px-3 py-2.5 text-xs outline-none cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <option value="" disabled>
                — انتقِ اقتباساً من الدفتر ({highlights.length}) —
              </option>
              {highlights.slice(0, 25).map((h) => (
                <option key={h.id} value={h.id}>
                  {h.bookTitle}: {h.quote.slice(0, 48)}...
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Quote text */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            نص الاقتباس
          </label>
          <textarea
            value={config.quote}
            onChange={(e) => setConfig((prev) => ({ ...prev, quote: e.target.value }))}
            rows={4}
            placeholder="اكتب أو الصق الاقتباس هنا..."
            className="w-full font-reading text-base leading-relaxed rounded-xl p-3 outline-none resize-none"
            style={{
              backgroundColor: 'var(--bg-sunken)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          />
        </div>

        {/* Book title & author */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              عنوان الكتاب
            </label>
            <input
              type="text"
              value={config.bookTitle}
              onChange={(e) => setConfig((prev) => ({ ...prev, bookTitle: e.target.value }))}
              className="w-full rounded-xl px-3 py-2 text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              المؤلف
            </label>
            <input
              type="text"
              value={config.author}
              onChange={(e) => setConfig((prev) => ({ ...prev, author: e.target.value }))}
              className="w-full rounded-xl px-3 py-2 text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            />
          </div>
        </div>

        {/* Verify template comparison input */}
        {config.template === 'verify' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-2xl" style={{ backgroundColor: 'rgba(212, 85, 102, 0.08)', border: '1px solid rgba(212, 85, 102, 0.25)' }}>
            <div className="sm:col-span-2 space-y-1">
              <label className="text-[11px] font-medium" style={{ color: '#EE96A1' }}>العبارة المنتشرة خطأً</label>
              <input
                type="text"
                value={config.spreadText || ''}
                onChange={(e) => setConfig((prev) => ({ ...prev, spreadText: e.target.value }))}
                placeholder="مثال: النظافة من الإيمان"
                className="w-full rounded-lg px-2.5 py-1.5 text-xs outline-none"
                style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium" style={{ color: '#EE96A1' }}>الحكم</label>
              <input
                type="text"
                value={config.rulingLabel || ''}
                onChange={(e) => setConfig((prev) => ({ ...prev, rulingLabel: e.target.value }))}
                placeholder="لا أصل له"
                className="w-full rounded-lg px-2.5 py-1.5 text-xs outline-none"
                style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
              />
            </div>
          </div>
        )}

        {/* Template selector */}
        <div className="space-y-2">
          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            القالب التحريري الموثّق
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {templates.map((tpl) => {
              const active = config.template === tpl.id
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, template: tpl.id }))}
                  className="p-2 rounded-xl text-center transition-all cursor-pointer flex flex-col items-center gap-2"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                    border: active ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                  }}
                >
                  <span
                    className="w-full h-9 rounded-lg border border-white/15"
                    style={{ background: tpl.swatch }}
                  />
                  <span
                    className="text-[11px] font-medium"
                    style={{ color: active ? 'var(--accent-primary)' : 'var(--text-secondary)' }}
                  >
                    {tpl.label}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Background Presets Gallery */}
        <div className="space-y-2">
          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            تشكيلة الخلفيات الفنية والورقية
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {QUOTE_BG_PRESETS.map((bg) => {
              const active = (config.bgPreset || 'template-default') === bg.id
              return (
                <button
                  key={bg.id}
                  type="button"
                  title={bg.label}
                  onClick={() => setConfig((prev) => ({ ...prev, bgPreset: bg.id }))}
                  className="p-1 rounded-xl flex flex-col items-center gap-1 cursor-pointer transition-all"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                    border: active ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                  }}
                >
                  <span className="w-full h-6 rounded-lg border border-black/10" style={{ background: bg.swatch }} />
                  <span className="text-[9px] truncate max-w-full" style={{ color: active ? 'var(--accent-primary)' : 'var(--text-muted)' }}>
                    {bg.label.split(' ')[0]}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Format Presets (4 Facebook & Social Sizes) */}
        <div className="space-y-2">
          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            مقاسات فيسبوك والمنصات
          </div>
          <div className="grid grid-cols-4 gap-2">
            {formats.map((f) => {
              const Icon = f.icon
              const active = config.format === f.id
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, format: f.id }))}
                  className="py-2 px-1.5 rounded-xl flex flex-col items-center gap-1 transition-all cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                    color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    border: active ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                  }}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-[10.5px] font-medium leading-none">{f.label}</span>
                  <span className="text-[9px] opacity-70">{f.sub}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Independent Text & Ornament Color Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              <span>لون الزخرفة والإطار</span>
              {config.customAccentColor && (
                <button
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, customAccentColor: '' }))}
                  className="inline-flex items-center gap-0.5 text-[10px] cursor-pointer"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  <RotateCcw className="w-2.5 h-2.5" /> افتراضي
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5 h-[48px] px-2.5 rounded-xl" style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}>
              {accents.map((acc) => {
                const active = !config.customAccentColor && config.accent === acc.id
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, accent: acc.id, customAccentColor: '' }))}
                    title={acc.label}
                    className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                      active ? 'scale-110 ring-2 ring-white/80' : 'opacity-65 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: acc.hex }}
                  />
                )
              })}
              <input
                type="color"
                value={config.customAccentColor || '#D4AF37'}
                onChange={(e) => setConfig((prev) => ({ ...prev, customAccentColor: e.target.value }))}
                title="اختر لون زخرفة مخصص"
                className="w-6 h-6 rounded-full cursor-pointer border-0 bg-transparent mr-auto"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              <span>لون النص الأساسي</span>
              {config.customTextColor && (
                <button
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, customTextColor: '' }))}
                  className="inline-flex items-center gap-0.5 text-[10px] cursor-pointer"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  <RotateCcw className="w-2.5 h-2.5" /> تلقائي
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5 h-[48px] px-2.5 rounded-xl" style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}>
              {['#F4EEE3', '#FFFFFF', '#F6D365', '#2A2016', '#17342A'].map((hex) => {
                const active = config.customTextColor === hex
                return (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, customTextColor: hex }))}
                    title={`لون النص ${hex}`}
                    className={`w-6 h-6 rounded-full cursor-pointer border border-black/15 transition-transform ${
                      active ? 'scale-110 ring-2 ring-[var(--accent-primary)]' : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                )
              })}
              <input
                type="color"
                value={config.customTextColor || '#F4EEE3'}
                onChange={(e) => setConfig((prev) => ({ ...prev, customTextColor: e.target.value }))}
                title="اختر لون نص مخصص"
                className="w-6 h-6 rounded-full cursor-pointer border-0 bg-transparent mr-auto"
              />
            </div>
          </div>
        </div>

        {/* Frame Style & Arabic Font Family */}
        <div className="space-y-2">
          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            نمط الإطار والزخرفة
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {frameStyles.map((fr) => {
              const active = (config.frameStyle || 'geometric') === fr.id
              return (
                <button
                  key={fr.id}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, frameStyle: fr.id }))}
                  className="py-2 px-2 rounded-xl text-[11px] font-medium cursor-pointer transition-all"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                    color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    border: active ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                  }}
                >
                  {fr.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            الخط العربي للبطاقة
          </div>
          <div className="grid grid-cols-2 gap-2">
            {fontFamilies.map((ff) => {
              const active = (config.fontFamily || 'amiri') === ff.id
              return (
                <button
                  key={ff.id}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, fontFamily: ff.id }))}
                  className={`py-2 px-3 rounded-xl text-xs cursor-pointer transition-all ${ff.sampleClass}`}
                  style={{
                    backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                    color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    border: active ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                  }}
                >
                  {ff.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Font size */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
              <Type className="w-3.5 h-3.5" />
              <span>حجم الخط داخل البطاقة</span>
            </span>
            <span className="font-semibold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
              {config.fontSize}px
            </span>
          </div>
          <input
            type="range"
            min={34}
            max={74}
            step={2}
            value={config.fontSize}
            onChange={(e) => setConfig((prev) => ({ ...prev, fontSize: Number(e.target.value) }))}
            className="mishkah-slider w-full"
          />
        </div>

        {/* Text Alignment inside card */}
        <div className="space-y-2">
          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            محاذاة النص
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'right', label: 'يمين', icon: AlignRight },
                { id: 'center', label: 'توسيط', icon: AlignCenter },
                { id: 'left', label: 'يسار', icon: AlignLeft },
              ] as Array<{ id: QuoteTextAlign; label: string; icon: React.ComponentType<{ className?: string }> }>
            ).map((opt) => {
              const Icon = opt.icon
              const active = config.textAlign === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, textAlign: opt.id }))}
                  className="inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                    color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    border: active ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* «صدقة جارية خفية» Anonymous Charity Switch */}
        <div
          className="rounded-2xl p-3.5 space-y-2.5"
          style={{
            backgroundColor: config.anonymousCharity ? 'var(--accent-secondary-soft)' : 'var(--bg-sunken)',
            border: config.anonymousCharity ? '1px solid rgba(59, 155, 126, 0.42)' : '1px solid var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => setConfig((prev) => ({ ...prev, anonymousCharity: !prev.anonymousCharity }))}
            className="w-full flex items-center justify-between gap-3 cursor-pointer text-right"
          >
            <div className="flex items-center gap-2.5">
              <EyeOff className="w-4 h-4 shrink-0" style={{ color: config.anonymousCharity ? 'var(--accent-secondary)' : 'var(--text-muted)' }} />
              <div>
                <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  صدقة جارية خفية
                </div>
                <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                  إخفاء اسم الناشر وتوقيع المنصة تماماً من البطاقة
                </div>
              </div>
            </div>
            <span
              className="w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0"
              style={{
                backgroundColor: config.anonymousCharity ? 'var(--accent-secondary)' : 'var(--bg-elevated-2)',
                justifyContent: config.anonymousCharity ? 'flex-start' : 'flex-end',
              }}
            >
              <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
            </span>
          </button>

          {!config.anonymousCharity && (
            <input
              type="text"
              value={config.publisherName || ''}
              onChange={(e) => setConfig((prev) => ({ ...prev, publisherName: e.target.value }))}
              placeholder="اسم الناشر أو حسابك (اختياري)..."
              className="w-full rounded-xl px-3 py-1.5 text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            />
          )}
        </div>

        {/* Visual Refinement Toggles */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setConfig((prev) => ({ ...prev, showQuoteMarks: !prev.showQuoteMarks }))}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-medium cursor-pointer transition-all"
            style={{
              backgroundColor: config.showQuoteMarks ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
              color: config.showQuoteMarks ? 'var(--accent-primary)' : 'var(--text-muted)',
              border: config.showQuoteMarks ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
            }}
          >
            <Quote className="w-3.5 h-3.5" />
            <span>علامات التنصيص</span>
          </button>

          <button
            type="button"
            onClick={() => setConfig((prev) => ({ ...prev, showSoftLight: !prev.showSoftLight }))}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-medium cursor-pointer transition-all"
            style={{
              backgroundColor: config.showSoftLight ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
              color: config.showSoftLight ? 'var(--accent-primary)' : 'var(--text-muted)',
              border: config.showSoftLight ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
            }}
          >
            <SunMedium className="w-3.5 h-3.5" />
            <span>إضاءة ناعمة</span>
          </button>

          <button
            type="button"
            onClick={() => setConfig((prev) => ({ ...prev, showOrnament: !prev.showOrnament }))}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-medium cursor-pointer transition-all"
            style={{
              backgroundColor: config.showOrnament ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
              color: config.showOrnament ? 'var(--accent-primary)' : 'var(--text-muted)',
              border: config.showOrnament ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
            }}
          >
            <Frame className="w-3.5 h-3.5" />
            <span>الإطار والزخرفة</span>
          </button>

          <button
            type="button"
            onClick={() => setConfig((prev) => ({ ...prev, showMeta: !prev.showMeta }))}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-medium cursor-pointer transition-all"
            style={{
              backgroundColor: config.showMeta ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
              color: config.showMeta ? 'var(--accent-primary)' : 'var(--text-muted)',
              border: config.showMeta ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
            }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>المصدر والمؤلف</span>
          </button>
        </div>
      </div>
    </div>
  )

  if (!asModal) {
    return studioBody
  }

  return (
    <div
      className={`fixed inset-0 z-[100] mishkah-backdrop overflow-y-auto p-3 sm:p-6 flex items-start sm:items-center justify-center ${
        modalEntered ? 'bg-black/74 opacity-100' : 'bg-black/0 opacity-0'
      }`}
      onClick={handleCloseModal}
    >
      <div
        className={`relative w-full max-w-5xl rounded-3xl p-4 sm:p-6 my-auto mishkah-popover ${
          modalEntered ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-6 scale-[0.97]'
        }`}
        style={{
          backgroundColor: 'var(--bg-canvas)',
          border: '1px solid var(--border-subtle)',
          boxShadow: 'var(--shadow-float)',
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between mb-5 px-1">
          <div className="flex items-center gap-2.5">
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)' }}
            >
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-reading text-xl sm:text-2xl font-bold leading-none" style={{ color: 'var(--text-primary)' }}>
                استوديو بطاقات الاقتباس
              </h2>
              <p className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                معاينة حية مطابقة تماماً للصورة المُصدّرة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            className="p-2 rounded-xl cursor-pointer transition-colors hover:brightness-110"
            style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}
            aria-label="إغلاق الاستوديو"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {studioBody}
      </div>
    </div>
  )
}
