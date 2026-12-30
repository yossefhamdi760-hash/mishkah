import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  BookOpen,
  Check,
  Download,
  Eye,
  Film,
  Headphones,
  Loader2,
  RectangleHorizontal,
  RectangleVertical,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { SURAH_INDEX } from '../data/surahIndex'
import { fetchSurahUthmani, RECITERS, toArabicDigits } from '../services/quranApi'
import type {
  CachedSurah,
  QuranVideoAspect,
  QuranVideoThemeId,
  ReciterId,
} from '../types'
import { ensureFontsLoaded } from '../utils/quoteCanvas'
import {
  detectSupportedVideoMime,
  detectVideoExportCapability,
  formatFileSize,
  formatVideoDuration,
  generateQuranVideoClip,
  getAspectSpec,
  isVideoExportSupported,
  preloadMishkahLogo,
  QURAN_VIDEO_ASPECTS,
  QURAN_VIDEO_THEMES,
  renderQuranVideoPreview,
  type QuranVideoDisplayOptions,
  type VideoExportCapability,
  type VideoExportProgress,
  type VideoExportResult,
} from '../utils/quranVideoEngine'

interface QuranVideoStudioProps {
  initialSurahNumber?: number
  initialFromAyah?: number
  initialToAyah?: number
  initialReciter?: ReciterId
  asModal?: boolean
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void
}

const DEFAULT_DISPLAY_OPTIONS: QuranVideoDisplayOptions = {
  aspect: '16:9',
  theme: 'celestial-night',
  showSurahName: true,
  showAyahNumber: true,
  showReciterName: true,
  showWatermark: true,
}

const INITIAL_PROGRESS: VideoExportProgress = {
  phase: 'idle',
  percent: 0,
  label: '',
  currentAyahIndex: 0,
  totalAyahs: 0,
  currentAyahNumber: 1,
  elapsedSeconds: 0,
  totalSeconds: 0,
}

function formatAyahCountLabel(count: number): string {
  if (count === 1) return 'آية واحدة'
  if (count === 2) return 'آيتان'
  return `${toArabicDigits(count)} ${count <= 10 ? 'آيات' : 'آية'}`
}

function getAspectIcon(aspect: QuranVideoAspect) {
  if (aspect === '9:16') return RectangleVertical
  if (aspect === '1:1') return Square
  return RectangleHorizontal
}

export const QuranVideoStudio: React.FC<QuranVideoStudioProps> = ({
  initialSurahNumber,
  initialFromAyah,
  initialToAyah,
  initialReciter,
  asModal = false,
  onNotify,
}) => {
  const safeInitialSurah =
    initialSurahNumber && initialSurahNumber >= 1 && initialSurahNumber <= 114
      ? initialSurahNumber
      : 1

  const initialMeta = useMemo(
    () => SURAH_INDEX.find((s) => s.number === safeInitialSurah) ?? SURAH_INDEX[0],
    [safeInitialSurah]
  )

  const [surahNumber, setSurahNumber] = useState<number>(safeInitialSurah)
  const [fromAyah, setFromAyah] = useState<number>(() => {
    const raw = initialFromAyah ?? 1
    return Math.max(1, Math.min(initialMeta.ayahs, raw))
  })
  const [toAyah, setToAyah] = useState<number>(() => {
    if (initialToAyah !== undefined) {
      return Math.max(1, Math.min(initialMeta.ayahs, initialToAyah))
    }
    if (initialFromAyah !== undefined) {
      return Math.max(1, Math.min(initialMeta.ayahs, initialFromAyah))
    }
    return Math.min(7, initialMeta.ayahs)
  })
  const [reciterId, setReciterId] = useState<ReciterId>(() => {
    if (initialReciter && RECITERS.some((r) => r.id === initialReciter)) {
      return initialReciter
    }
    return 'ar.alafasy'
  })
  const [options, setOptions] = useState<QuranVideoDisplayOptions>(DEFAULT_DISPLAY_OPTIONS)
  const [monitorAudio, setMonitorAudio] = useState(true)

  const [surahData, setSurahData] = useState<CachedSurah | null>(null)
  const [loadingSurah, setLoadingSurah] = useState(false)
  const [surahError, setSurahError] = useState<string | null>(null)
  const [fontsReady, setFontsReady] = useState(false)
  const [logoReady, setLogoReady] = useState(false)

  // Export state
  const [isExporting, setIsExporting] = useState(false)
  const [progress, setProgress] = useState<VideoExportProgress>(INITIAL_PROGRESS)
  const [exportResult, setExportResult] = useState<VideoExportResult | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)
  const [showResultVideo, setShowResultVideo] = useState(false)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const previewStageRef = useRef<HTMLElement>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  const monitorGainRef = useRef<GainNode | null>(null)
  const resultUrlRef = useRef<string | null>(null)

  const supportedMime = useMemo(() => detectSupportedVideoMime(), [])
  const exportSupported = useMemo(() => isVideoExportSupported(), [])
  const [capability, setCapability] = useState<VideoExportCapability | null>(null)

  const activeSurahMeta = useMemo(
    () => SURAH_INDEX.find((s) => s.number === surahNumber) ?? SURAH_INDEX[0],
    [surahNumber]
  )

  const activeReciter = useMemo(
    () => RECITERS.find((r) => r.id === reciterId) ?? RECITERS[0],
    [reciterId]
  )

  const aspectSpec = useMemo(() => getAspectSpec(options.aspect), [options.aspect])

  // Normalize range safely regardless of editing order
  const normalizedFrom = Math.max(1, Math.min(activeSurahMeta.ayahs, Math.min(fromAyah, toAyah)))
  const normalizedTo = Math.max(1, Math.min(activeSurahMeta.ayahs, Math.max(fromAyah, toAyah)))
  const selectedCount = normalizedTo - normalizedFrom + 1

  const selectedAyahs = useMemo(() => {
    if (!surahData || surahData.surahNumber !== surahNumber) return []
    return surahData.ayahs.filter(
      (a) => a.numberInSurah >= normalizedFrom && a.numberInSurah <= normalizedTo
    )
  }, [surahData, surahNumber, normalizedFrom, normalizedTo])

  // Keep live monitor gain in sync with mute toggle during active recording
  useEffect(() => {
    if (monitorGainRef.current) {
      monitorGainRef.current.gain.value = monitorAudio ? 0.92 : 0
    }
  }, [monitorAudio])

  // Ensure Uthmani/UI fonts & platform logo load for accurate preview rendering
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

  // Detect optimal export pipeline (WebCodecs MP4 FastStart vs MediaRecorder Remux/WebM)
  useEffect(() => {
    let active = true
    void detectVideoExportCapability(options.aspect).then((cap) => {
      if (active) setCapability(cap)
    })
    return () => {
      active = false
    }
  }, [options.aspect])

  // Fetch active surah text (uses IndexedDB cache immediately when available)
  useEffect(() => {
    let active = true
    setLoadingSurah(true)
    setSurahError(null)
    fetchSurahUthmani(surahNumber)
      .then(({ data }) => {
        if (!active) return
        setSurahData(data)
      })
      .catch(() => {
        if (!active) return
        setSurahError('تعذر تحميل نص السورة. تأكد من اتصالك بالإنترنت (السور المحفوظة سابقاً تعمل محلياً).')
      })
      .finally(() => {
        if (active) setLoadingSurah(false)
      })
    return () => {
      active = false
    }
  }, [surahNumber])

  // Cleanup any object URL & abort active recording on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort()
      abortControllerRef.current = null
      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current)
        resultUrlRef.current = null
      }
    }
  }, [])

  const clearPreviousResult = useCallback(() => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current)
      resultUrlRef.current = null
    }
    setExportResult(null)
    setShowResultVideo(false)
    setExportError(null)
    setProgress(INITIAL_PROGRESS)
  }, [])

  // Render live canvas preview whenever settings or ayah selection change (not while recording!)
  useEffect(() => {
    if (isExporting || showResultVideo) return
    const canvas = canvasRef.current
    if (!canvas) return
    const previewAyah = selectedAyahs[0] ?? null
    const sampleProgress =
      selectedCount > 1 ? Math.max(0.18, Math.min(0.65, 1 / selectedCount)) : 0.45

    renderQuranVideoPreview(canvas, {
      surahNumber,
      surahName: surahData?.meta.name ?? activeSurahMeta.name,
      reciterName: activeReciter.name,
      ayah: previewAyah,
      options,
      sampleProgress,
    })
  }, [
    isExporting,
    showResultVideo,
    fontsReady,
    logoReady,
    surahNumber,
    surahData,
    activeSurahMeta.name,
    activeReciter.name,
    selectedAyahs,
    selectedCount,
    options,
  ])

  const handleSurahChange = (nextSurah: number) => {
    const meta = SURAH_INDEX.find((s) => s.number === nextSurah) ?? SURAH_INDEX[0]
    setSurahNumber(nextSurah)
    setFromAyah(1)
    setToAyah(Math.min(7, meta.ayahs))
    clearPreviousResult()
  }

  const handleStartExport = async () => {
    if (isExporting) return
    const canvas = canvasRef.current
    if (!canvas) return
    if (!exportSupported) {
      setExportError('متصفحك الحالي لا يدعم تصدير الفيديو داخل المتصفح. جرّب Chrome أو Edge أو Safari حديث.')
      return
    }
    if (!surahData || surahData.surahNumber !== surahNumber || selectedAyahs.length === 0) {
      onNotify('انتظر لحظة حتى يكتمل تحميل نص السورة المختارة.', 'info')
      return
    }

    clearPreviousResult()
    setShowResultVideo(false)
    setIsExporting(true)

    const controller = new AbortController()
    abortControllerRef.current = controller
    previewStageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })

    try {
      const result = await generateQuranVideoClip({
        canvas,
        surahNumber,
        surahName: surahData.meta.name,
        surahEnglishName: surahData.meta.englishName,
        reciterId,
        reciterName: activeReciter.name,
        ayahs: selectedAyahs,
        options,
        monitorAudio,
        onMonitorGainRef: (gainNode) => {
          monitorGainRef.current = gainNode
        },
        onProgress: (p) => setProgress(p),
        signal: controller.signal,
      })

      resultUrlRef.current = result.url
      setExportResult(result)
      setShowResultVideo(true)
      onNotify(
        result.isWebmFallback
          ? `حُفظ الفيديو بصيغة WebM مع ضبط المدة (${formatFileSize(result.fileSizeBytes)})`
          : `تم إنشاء فيديو MP4 قياسي بنجاح (${formatFileSize(result.fileSizeBytes)})`,
        result.isWebmFallback ? 'info' : 'success'
      )
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setProgress(INITIAL_PROGRESS)
        onNotify('أُلغي إنشاء الفيديو.', 'info')
      } else {
        const msg = err instanceof Error ? err.message : 'تعذر إنشاء الفيديو. حاول مرة أخرى.'
        setExportError(msg)
        setProgress(INITIAL_PROGRESS)
        onNotify(msg, 'error')
      }
    } finally {
      abortControllerRef.current = null
      monitorGainRef.current = null
      setIsExporting(false)
    }
  }

  const handleCancelExport = () => {
    abortControllerRef.current?.abort()
  }

  const handleDownloadResult = () => {
    if (!exportResult) return
    const a = document.createElement('a')
    a.href = exportResult.url
    a.download = exportResult.filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    onNotify(`بدأ تحميل ${exportResult.filename}`, 'success')
  }

  const handleReplayPreview = () => {
    if (!exportResult) return
    setShowResultVideo(true)
    previewStageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    window.requestAnimationFrame(() => {
      const video = videoRef.current
      if (!video) return
      try {
        video.currentTime = 0
        void video.play().catch(() => undefined)
      } catch {
        // Ignore playback errors (e.g. autoplay policy)
      }
    })
  }

  const handleReset = () => {
    if (isExporting) return
    setOptions(DEFAULT_DISPLAY_OPTIONS)
    setSurahNumber(safeInitialSurah)
    setFromAyah(1)
    setToAyah(Math.min(7, initialMeta.ayahs))
    clearPreviousResult()
    onNotify('أُعيد ضبط إعدادات الفيديو', 'info')
  }

  const phaseTitle =
    progress.phase === 'fetching'
      ? 'تحميل الصوتيات'
      : progress.phase === 'decoding'
        ? 'تجهيز الصوت'
        : progress.phase === 'encoding'
          ? 'توليد MP4'
          : progress.phase === 'recording'
            ? 'تسجيل حي'
            : progress.phase === 'finalizing'
              ? 'ضبط الملف'
              : ''

  const toggleOption = (key: 'showSurahName' | 'showAyahNumber' | 'showReciterName' | 'showWatermark') => {
    if (isExporting) return
    setOptions((prev) => ({ ...prev, [key]: !prev[key] }))
    if (exportResult) setShowResultVideo(false)
  }

  const updateTheme = (theme: QuranVideoThemeId) => {
    if (isExporting) return
    setOptions((prev) => ({ ...prev, theme }))
    if (exportResult) setShowResultVideo(false)
  }

  const updateAspect = (aspect: QuranVideoAspect) => {
    if (isExporting) return
    setOptions((prev) => ({ ...prev, aspect }))
    if (exportResult) setShowResultVideo(false)
  }

  const controlsPanel = (
    <div className="space-y-4">
      {/* 1. Surah & Ayah Range */}
      <div
        className="rounded-2xl p-3.5 space-y-3"
        style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between">
          <span
            className="inline-flex items-center gap-1.5 text-xs font-bold"
            style={{ color: 'var(--text-primary)' }}
          >
            <BookOpen className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
            <span>السورة ونطاق الآيات</span>
          </span>
          <span
            className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full tabular-nums shrink-0"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              color: 'var(--accent-primary)',
            }}
          >
            {formatAyahCountLabel(selectedCount)}
          </span>
        </div>

        <select
          value={surahNumber}
          disabled={isExporting}
          onChange={(e) => handleSurahChange(Number(e.target.value))}
          aria-label="اختر السورة"
          className="w-full min-w-0 max-w-full rounded-xl px-3 py-2 text-xs font-medium outline-none cursor-pointer disabled:opacity-55"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          {SURAH_INDEX.map((s) => (
            <option key={s.number} value={s.number}>
              {toArabicDigits(s.number)}. {s.name} ({toArabicDigits(s.ayahs)} آية)
            </option>
          ))}
        </select>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="space-y-1">
            <span className="text-[10.5px] font-medium block" style={{ color: 'var(--text-muted)' }}>
              من آية
            </span>
            <input
              type="number"
              min={1}
              max={activeSurahMeta.ayahs}
              disabled={isExporting}
              value={fromAyah}
              onChange={(e) => {
                if (e.target.value === '') {
                  setFromAyah(1)
                  return
                }
                const raw = parseInt(e.target.value, 10)
                if (Number.isNaN(raw)) return
                setFromAyah(Math.max(1, Math.min(activeSurahMeta.ayahs, raw)))
                if (exportResult) setShowResultVideo(false)
              }}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-xl px-3 py-2 text-xs font-bold tabular-nums outline-none disabled:opacity-55"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            />
          </label>

          <label className="space-y-1">
            <span className="text-[10.5px] font-medium block" style={{ color: 'var(--text-muted)' }}>
              إلى آية
            </span>
            <input
              type="number"
              min={1}
              max={activeSurahMeta.ayahs}
              disabled={isExporting}
              value={toAyah}
              onChange={(e) => {
                if (e.target.value === '') {
                  setToAyah(fromAyah)
                  return
                }
                const raw = parseInt(e.target.value, 10)
                if (Number.isNaN(raw)) return
                setToAyah(Math.max(1, Math.min(activeSurahMeta.ayahs, raw)))
                if (exportResult) setShowResultVideo(false)
              }}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-xl px-3 py-2 text-xs font-bold tabular-nums outline-none disabled:opacity-55"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            />
          </label>
        </div>

        {/* Quick range helpers */}
        <div className="grid grid-cols-4 gap-1.5 min-w-0">
          {[
            { id: 'one', label: 'آية واحدة', from: normalizedFrom, to: normalizedFrom },
            { id: 'five', label: '٥ آيات', from: normalizedFrom, to: Math.min(activeSurahMeta.ayahs, normalizedFrom + 4) },
            { id: 'ten', label: '١٠ آيات', from: normalizedFrom, to: Math.min(activeSurahMeta.ayahs, normalizedFrom + 9) },
            { id: 'full', label: 'السورة كاملة', from: 1, to: activeSurahMeta.ayahs },
          ].map((preset) => {
            const matches = normalizedFrom === preset.from && normalizedTo === preset.to
            const isFull = normalizedFrom === 1 && normalizedTo === activeSurahMeta.ayahs
            const active =
              preset.id === 'full'
                ? isFull
                : preset.id === 'one'
                  ? normalizedFrom === normalizedTo && !isFull
                  : matches && !isFull
            return (
              <button
                key={preset.id}
                type="button"
                disabled={isExporting}
                onClick={() => {
                  setFromAyah(preset.from)
                  setToAyah(preset.to)
                  if (exportResult) setShowResultVideo(false)
                }}
                className="py-1.5 px-1 rounded-lg text-[10px] font-semibold cursor-pointer transition-all truncate disabled:opacity-50"
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-elevated)',
                  color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
                  border: active ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                }}
              >
                {preset.label}
              </button>
            )
          })}
        </div>

        {loadingSurah && (
          <div className="flex items-center gap-1.5 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
            <Loader2 className="w-3 h-3 animate-spin" style={{ color: 'var(--accent-primary)' }} />
            <span>جارٍ تحميل نص السورة بالرسم العثماني...</span>
          </div>
        )}
        {surahError && (
          <p className="text-[10.5px] font-medium" style={{ color: '#EE96A1' }}>
            {surahError}
          </p>
        )}
        {selectedCount > 25 && !surahError && (
          <p className="text-[10.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            مقطع طويل ({toArabicDigits(selectedCount)} آية): يتم التسجيل داخل المتصفح بالزمن الفعلي، يرجى إبقاء هذه الصفحة مفتوحة حتى يكتمل التصدير.
          </p>
        )}
      </div>

      {/* 2. Reciter Selector */}
      <div className="space-y-2">
        <div
          className="inline-flex items-center gap-1.5 text-xs font-bold"
          style={{ color: 'var(--text-primary)' }}
        >
          <Headphones className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
          <span>القارئ</span>
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {RECITERS.map((r) => {
            const active = r.id === reciterId
            return (
              <button
                key={r.id}
                type="button"
                disabled={isExporting}
                onClick={() => {
                  setReciterId(r.id)
                  if (exportResult) setShowResultVideo(false)
                }}
                className="w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-right cursor-pointer transition-all disabled:opacity-55"
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                  border: active ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                }}
              >
                <div className="min-w-0">
                  <div
                    className="text-xs font-semibold truncate"
                    style={{ color: active ? 'var(--accent-primary)' : 'var(--text-primary)' }}
                  >
                    الشيخ {r.name}
                  </div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    تلاوة {r.style} · جودة 128kbps
                  </div>
                </div>
                {active && (
                  <span
                    className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-primary-ink)',
                    }}
                  >
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* 3. Video Dimensions */}
      <div className="space-y-2">
        <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
          أبعاد الفيديو
        </div>
        <div className="grid grid-cols-3 gap-1.5 min-w-0">
          {QURAN_VIDEO_ASPECTS.map((spec) => {
            const Icon = getAspectIcon(spec.id)
            const active = options.aspect === spec.id
            return (
              <button
                key={spec.id}
                type="button"
                disabled={isExporting}
                onClick={() => updateAspect(spec.id)}
                className="min-w-0 py-2.5 px-1.5 rounded-xl flex flex-col items-center gap-1 cursor-pointer transition-all disabled:opacity-55"
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                  color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  border: active ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                }}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[11px] font-bold leading-none" dir="ltr">{spec.id}</span>
                <span className="text-[9.5px] opacity-80 leading-none tabular-nums" dir="ltr">
                  {spec.width}×{spec.height}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* 4. Visual Themes (3 Luxurious Mishkah Themes) */}
      <div className="space-y-2">
        <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
          الثيم البصري
        </div>
        <div className="grid grid-cols-3 gap-2 min-w-0">
          {QURAN_VIDEO_THEMES.map((theme) => {
            const active = options.theme === theme.id
            return (
              <button
                key={theme.id}
                type="button"
                disabled={isExporting}
                onClick={() => updateTheme(theme.id)}
                className="min-w-0 p-1.5 rounded-2xl text-right space-y-1.5 cursor-pointer transition-all disabled:opacity-55"
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                  border: active ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                }}
              >
                <div
                  className="w-full h-12 rounded-xl relative overflow-hidden border border-white/10"
                  style={{ background: theme.swatch }}
                >
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span
                      className="font-quran text-sm leading-none"
                      style={{ color: theme.inkPrimary, opacity: 0.92 }}
                    >
                      ٱللَّهُ
                    </span>
                  </div>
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
                <div
                  className="text-[10px] font-bold text-center leading-tight truncate px-0.5"
                  style={{ color: active ? 'var(--accent-primary)' : 'var(--text-primary)' }}
                >
                  {theme.label}
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* 5. Display Toggles */}
      <div className="space-y-2">
        <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
          العناصر الظاهرة في الفيديو
        </div>
        <div className="grid grid-cols-2 gap-1.5 min-w-0">
          {(
            [
              { key: 'showSurahName', label: 'اسم السورة' },
              { key: 'showAyahNumber', label: 'رقم الآية' },
              { key: 'showReciterName', label: 'اسم القارئ' },
              { key: 'showWatermark', label: 'علامة «مِشكاة»' },
            ] as const
          ).map((item) => {
            const active = options[item.key]
            return (
              <button
                key={item.key}
                type="button"
                disabled={isExporting}
                onClick={() => toggleOption(item.key)}
                className="min-w-0 px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-[11px] font-semibold cursor-pointer transition-all disabled:opacity-55"
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                  color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
                  border: active ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                }}
              >
                <span className="truncate">{item.label}</span>
                <span
                  className="w-4 h-4 rounded-md flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-elevated-2)',
                    color: active ? 'var(--accent-primary-ink)' : 'transparent',
                  }}
                >
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Audio monitor option */}
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => setMonitorAudio((v) => !v)}
          className="w-full min-w-0 px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-[11px] font-medium cursor-pointer transition-all"
          style={{
            backgroundColor: 'var(--bg-sunken)',
            color: monitorAudio ? 'var(--text-primary)' : 'var(--text-muted)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            {monitorAudio ? (
              <Volume2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-secondary)' }} />
            ) : (
              <VolumeX className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">سماع التلاوة أثناء التسجيل</span>
          </span>
          <span
            className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0"
            style={{
              backgroundColor: monitorAudio ? 'var(--accent-secondary-soft)' : 'var(--bg-elevated-2)',
              color: monitorAudio ? 'var(--accent-secondary)' : 'var(--text-muted)',
            }}
          >
            {monitorAudio ? 'مفعّل' : 'مكتوم'}
          </span>
        </button>
        {capability?.isFastEncode && (
          <p className="text-[10px] leading-relaxed px-1" style={{ color: 'var(--text-muted)' }}>
            متصفحك يدعم التوليد السريع (MP4 قياسي H.264/AAC): يُنشأ المقطع صامتاً بسرعة أعلى من الزمن الفعلي مع مدة دقيقة متوافقة مع فيسبوك وواتساب.
          </p>
        )}
      </div>
    </div>
  )

  return (
    <div
      className={`flex flex-col w-full h-full min-h-0 overflow-hidden ${
        asModal ? 'lg:rounded-b-3xl' : ''
      }`}
    >
      {/* Main Scrollable Workspace (single vertical scroll on mobile; split columns on lg+) */}
      <div className="flex-1 min-h-0 w-full flex flex-col lg:flex-row overflow-y-auto overflow-x-hidden lg:overflow-hidden overscroll-contain">
        {/* RIGHT SIDEBAR (RTL start): Simple Clear Settings */}
        <aside
          className="order-2 lg:order-1 w-full min-w-0 lg:w-[356px] xl:w-[388px] shrink-0 lg:h-full lg:overflow-y-auto overflow-x-hidden p-4 pb-8 space-y-4 lg:border-l border-t lg:border-t-0"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div
            className="flex items-center justify-between gap-2 pb-2.5 border-b"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--accent-primary-soft)',
                  color: 'var(--accent-primary)',
                }}
              >
                <Film className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-bold leading-snug py-0.5 truncate" style={{ color: 'var(--text-primary)' }}>
                  {asModal ? 'إعدادات المقطع' : 'استوديو فيديو الآيات'}
                </h2>
                <p className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {asModal ? 'اختر السورة والقارئ والتصميم' : 'إنشاء وتحميل محلي بالكامل داخل المتصفح'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={isExporting}
              onClick={handleReset}
              title="إعادة ضبط"
              aria-label="إعادة ضبط الإعدادات"
              className="p-1.5 rounded-lg shrink-0 cursor-pointer transition-colors hover:brightness-110 disabled:opacity-40"
              style={{ color: 'var(--text-muted)', backgroundColor: 'var(--bg-sunken)' }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {controlsPanel}
        </aside>

        {/* CENTER STAGE: Live Canvas Preview / Recorded Video */}
        <section
          ref={previewStageRef}
          className="order-1 lg:order-2 w-full min-w-0 shrink-0 lg:shrink lg:flex-1 lg:h-full lg:min-h-0 flex flex-col relative overflow-x-hidden lg:overflow-hidden"
          style={{ backgroundColor: 'var(--bg-sunken)' }}
        >
          <div
            className="absolute inset-0 pointer-events-none opacity-45"
            style={{
              background:
                'radial-gradient(circle at 50% 44%, var(--accent-primary-soft), transparent 64%)',
            }}
          />

          {/* Compact Preview Info Strip */}
          <div
            className="relative z-10 shrink-0 w-full min-w-0 px-3.5 sm:px-5 py-2 sm:py-2.5 flex flex-wrap items-center justify-between gap-2 border-b"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 78%, transparent)',
              backdropFilter: 'blur(12px)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] sm:text-[11px] font-semibold tabular-nums shrink-0"
                dir="ltr"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <span>{aspectSpec.id}</span>
                <span className="opacity-45">·</span>
                <span>
                  {aspectSpec.width}×{aspectSpec.height}
                </span>
              </span>

              {(capability || supportedMime) && (
                <span
                  className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0"
                  dir="ltr"
                  style={{
                    backgroundColor: (capability?.extension ?? supportedMime?.extension) === 'mp4'
                      ? 'var(--accent-secondary-soft)'
                      : 'var(--badge-warn-bg)',
                    color: (capability?.extension ?? supportedMime?.extension) === 'mp4'
                      ? 'var(--accent-secondary)'
                      : 'var(--badge-warn-ink)',
                    border: (capability?.extension ?? supportedMime?.extension) === 'mp4'
                      ? '1px solid var(--border-subtle)'
                      : '1px solid var(--badge-warn-border)',
                  }}
                >
                  {capability ? capability.label : supportedMime?.extension.toUpperCase()}
                </span>
              )}

              {isExporting ? (
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-bold shrink-0"
                  style={{
                    backgroundColor: 'rgba(212, 85, 102, 0.16)',
                    color: '#F396A3',
                    border: '1px solid rgba(212, 85, 102, 0.35)',
                  }}
                >
                  <span className="w-2 h-2 rounded-full bg-[#EE6B7E] animate-soft-pulse" />
                  <span>{phaseTitle}</span>
                </span>
              ) : (
                <span
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold truncate max-w-[165px] sm:max-w-none"
                  style={{
                    backgroundColor: 'var(--accent-primary-soft)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  {activeSurahMeta.name} ·{' '}
                  {normalizedFrom === normalizedTo
                    ? `آية ${toArabicDigits(normalizedFrom)}`
                    : `${toArabicDigits(normalizedFrom)}–${toArabicDigits(normalizedTo)}`}
                </span>
              )}
            </div>

            {exportResult && !isExporting && (
              <button
                type="button"
                onClick={() => setShowResultVideo((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer transition-all hover:brightness-110 shrink-0"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{showResultVideo ? 'معاينة التصميم' : 'عرض الفيديو'}</span>
              </button>
            )}
          </div>

          {/* Browser Support or Runtime Error Banner */}
          {(!exportSupported || exportError) && (
            <div
              className="relative z-10 mx-3.5 sm:mx-4 mt-3 px-3.5 py-2.5 rounded-xl flex items-start gap-2.5 text-xs"
              style={{
                backgroundColor: 'var(--badge-danger-bg)',
                color: 'var(--badge-danger-ink)',
                border: '1px solid var(--badge-danger-border)',
              }}
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">
                {exportError ||
                  'متصفحك الحالي لا يدعم تصدير الفيديو محلياً. يرجى استخدام Chrome أو Edge أو Safari حديث.'}
              </span>
            </div>
          )}

          {/* Format Compatibility Notice (e.g., real WebM fallback notice) */}
          {!exportError && exportResult?.warningMessage && (
            <div
              className="relative z-10 mx-3.5 sm:mx-4 mt-3 px-3.5 py-2.5 rounded-xl flex items-start gap-2.5 text-[11.5px]"
              style={{
                backgroundColor: 'var(--badge-warn-bg)',
                color: 'var(--badge-warn-ink)',
                border: '1px solid var(--badge-warn-border)',
              }}
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{exportResult.warningMessage}</span>
            </div>
          )}

          {/* Live Viewport (Canvas preview during editing & recording; HTML5 video player once complete) */}
          <div className="relative z-10 w-full min-w-0 h-[32dvh] min-h-[210px] max-h-[340px] sm:h-[38dvh] sm:max-h-[400px] lg:h-auto lg:max-h-none lg:flex-1 lg:min-h-0 flex items-center justify-center p-3 sm:p-5 lg:p-8 overflow-hidden">
            <canvas
              ref={canvasRef}
              className={`max-w-full max-h-full w-auto h-auto min-w-0 min-h-0 object-contain rounded-xl transition-opacity duration-200 ${
                showResultVideo && exportResult ? 'hidden' : 'block'
              }`}
              style={{
                aspectRatio: `${aspectSpec.width} / ${aspectSpec.height}`,
                boxShadow:
                  '0 22px 58px -16px rgba(0, 0, 0, 0.82), 0 0 0 1px rgba(255,255,255,0.08)',
              }}
              aria-label="معاينة فيديو الآيات"
            />

            {showResultVideo && exportResult && (
              <video
                ref={videoRef}
                key={exportResult.url}
                src={exportResult.url}
                poster={exportResult.posterDataUrl}
                controls
                playsInline
                preload="auto"
                className="max-w-full max-h-full w-auto h-auto min-w-0 min-h-0 block rounded-xl bg-black object-contain"
                style={{
                  aspectRatio: `${aspectSpec.width} / ${aspectSpec.height}`,
                  boxShadow:
                    '0 22px 58px -16px rgba(0, 0, 0, 0.82), 0 0 0 1px rgba(255,255,255,0.1)',
                }}
              />
            )}
          </div>
        </section>
      </div>

      {/* STICKY BOTTOM ACTION BAR: Always visible on mobile & desktop */}
      <footer
        className={`shrink-0 w-full relative z-20 px-3.5 sm:px-5 pt-2.5 sm:pt-3 border-t ${
          asModal ? 'pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]' : 'pb-2.5 sm:pb-3'
        }`}
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-elevated) 95%, transparent)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          borderColor: 'var(--border-strong)',
          boxShadow: '0 -10px 28px -18px rgba(0, 0, 0, 0.65)',
        }}
      >
        {isExporting ? (
          <div className="w-full min-w-0 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs">
                  <span
                    className="inline-flex items-center gap-1.5 font-semibold min-w-0"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <Loader2
                      className="w-3.5 h-3.5 animate-spin shrink-0"
                      style={{ color: 'var(--accent-primary)' }}
                    />
                    <span className="truncate">{progress.label || 'جارٍ تجهيز الفيديو...'}</span>
                  </span>
                  <span
                    className="font-bold tabular-nums shrink-0 inline-flex items-center gap-1.5"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    <span>{progress.percent}%</span>
                    {progress.totalSeconds > 0 && (
                      <span className="hidden sm:inline font-medium opacity-75 text-[10.5px]">
                        ({formatVideoDuration(progress.elapsedSeconds)} / {formatVideoDuration(progress.totalSeconds)})
                      </span>
                    )}
                  </span>
                </div>
                <div
                  className="w-full h-2 rounded-full overflow-hidden"
                  style={{ backgroundColor: 'var(--track-subtle)' }}
                  role="progressbar"
                  aria-valuenow={progress.percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full rounded-full transition-[width] duration-150"
                    style={{
                      width: `${Math.max(2, progress.percent)}%`,
                      background: 'linear-gradient(90deg, var(--accent-secondary), var(--accent-primary))',
                    }}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleCancelExport}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 min-h-[42px] rounded-xl text-xs font-bold cursor-pointer transition-all hover:brightness-110 active:scale-[0.98] shrink-0"
                style={{
                  backgroundColor: 'var(--badge-danger-bg)',
                  color: 'var(--badge-danger-ink)',
                  border: '1px solid var(--badge-danger-border)',
                }}
              >
                <X className="w-3.5 h-3.5" />
                <span>إلغاء</span>
              </button>
            </div>
          </div>
        ) : exportResult ? (
          <div className="w-full min-w-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] min-w-0">
              <span
                className="inline-flex items-center gap-1 font-bold shrink-0"
                style={{ color: exportResult.isWebmFallback ? 'var(--badge-warn-ink)' : 'var(--accent-secondary)' }}
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  {exportResult.isWebmFallback
                    ? 'جاهز (WebM بديل)'
                    : exportResult.isFastStartMp4
                      ? 'جاهز (MP4 قياسي · FastStart)'
                      : 'جاهز للتحميل'}
                </span>
              </span>
              <span className="opacity-35">·</span>
              <span className="tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>
                {formatVideoDuration(exportResult.durationSeconds)} · {formatFileSize(exportResult.fileSizeBytes)}
              </span>
              <span className="hidden md:inline opacity-35">·</span>
              <span
                className="hidden md:inline truncate font-mono text-[10.5px]"
                dir="ltr"
                style={{ color: 'var(--text-secondary)' }}
              >
                {exportResult.filename}
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 w-full sm:w-auto shrink-0">
              <button
                type="button"
                onClick={handleDownloadResult}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-5 min-h-[44px] rounded-xl text-xs sm:text-[13px] font-bold cursor-pointer transition-all hover:brightness-105 active:scale-[0.98] whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-ink)',
                  boxShadow: '0 8px 22px -10px var(--accent-primary-glow)',
                }}
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>تحميل الفيديو ({exportResult.extension.toUpperCase()})</span>
              </button>

              <button
                type="button"
                onClick={handleReplayPreview}
                title="إعادة معاينة الفيديو"
                aria-label="إعادة المعاينة"
                className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 min-h-[44px] rounded-xl text-xs font-semibold cursor-pointer transition-all hover:brightness-110 active:scale-[0.98] shrink-0 whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--bg-sunken)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">إعادة المعاينة</span>
              </button>

              <button
                type="button"
                onClick={clearPreviousResult}
                title="إنشاء مقطع جديد"
                className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 min-h-[44px] rounded-xl text-xs font-semibold cursor-pointer transition-all hover:brightness-110 active:scale-[0.98] shrink-0 whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--bg-sunken)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>مقطع جديد</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full min-w-0 flex items-center justify-between gap-3">
            <div className="hidden sm:flex flex-col min-w-0 leading-tight">
              <span className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {activeSurahMeta.name} ·{' '}
                {normalizedFrom === normalizedTo
                  ? `آية ${toArabicDigits(normalizedFrom)}`
                  : `من آية ${toArabicDigits(normalizedFrom)} إلى ${toArabicDigits(normalizedTo)}`}
              </span>
              <span className="text-[10.5px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                الشيخ {activeReciter.name} · {aspectSpec.id}
                {capability
                  ? ` · ${capability.label}`
                  : supportedMime
                    ? ` · ${supportedMime.extension.toUpperCase()}`
                    : ''}
              </span>
            </div>

            <button
              type="button"
              disabled={loadingSurah || selectedAyahs.length === 0 || !exportSupported}
              onClick={() => void handleStartExport()}
              className="w-full sm:w-auto sm:min-w-[220px] inline-flex items-center justify-center gap-2 px-5 min-h-[46px] rounded-xl text-xs sm:text-[13px] font-bold cursor-pointer transition-all hover:brightness-105 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
                boxShadow: '0 8px 22px -10px var(--accent-primary-glow)',
              }}
            >
              {loadingSurah ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Film className="w-4 h-4 shrink-0" />
              )}
              <span>إنشاء الفيديو ({formatAyahCountLabel(selectedCount)})</span>
            </button>
          </div>
        )}
      </footer>
    </div>
  )
}
