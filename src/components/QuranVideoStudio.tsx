import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  BookOpen,
  Check,
  Download,
  Eye,
  Film,
  Headphones,
  List,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  RectangleHorizontal,
  RectangleVertical,
  RotateCcw,
  Search,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { SURAH_INDEX } from '../data/surahIndex'
import {
  fetchSurahUthmani,
  getAyahAudioCorsUrl,
  getAyahAudioUrl,
  RECITERS,
  stripLeadingBismillah,
  toArabicDigits,
} from '../services/quranApi'
import type {
  CachedSurah,
  QuranVideoAspect,
  QuranVideoThemeId,
  ReciterId,
} from '../types'
import { arabicIncludes } from '../utils/arabicNormalize'
import { ensureFontsLoaded } from '../utils/quoteCanvas'
import {
  AYAH_GAP_SECONDS,
  buildPreviewAyahLayouts,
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
  renderLivePreviewFrame,
  renderQuranVideoPreview,
  VIDEO_FPS,
  type PreviewAyahLayoutSet,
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

const ARABIC_INDIC_DIGIT_MAP: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
}

function sanitizeNumericInput(raw: string): string {
  let ascii = ''
  for (const ch of raw) {
    ascii += ARABIC_INDIC_DIGIT_MAP[ch] ?? ch
  }
  return ascii.replace(/\D/g, '')
}

function clampAyahNumber(value: number, maxAyahs: number): number {
  return Math.max(1, Math.min(maxAyahs, Math.round(value)))
}

function getAyahSnippet(
  surahNumber: number,
  ayahNumber: number,
  text: string,
  maxWords = 8
): string {
  const clean = stripLeadingBismillah(surahNumber, ayahNumber, text).trim()
  const words = clean.split(/\s+/).filter(Boolean)
  if (words.length <= maxWords) return clean
  return `${words.slice(0, maxWords).join(' ')}...`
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

  const initialFrom = Math.max(1, Math.min(initialMeta.ayahs, initialFromAyah ?? 1))
  const initialTo =
    initialToAyah !== undefined
      ? Math.max(1, Math.min(initialMeta.ayahs, initialToAyah))
      : initialFromAyah !== undefined
        ? Math.max(1, Math.min(initialMeta.ayahs, initialFromAyah))
        : Math.min(7, initialMeta.ayahs)

  const [surahNumber, setSurahNumber] = useState<number>(safeInitialSurah)
  const [fromAyah, setFromAyah] = useState<number>(initialFrom)
  const [toAyah, setToAyah] = useState<number>(initialTo)
  const [fromInput, setFromInput] = useState<string>(() => String(initialFrom))
  const [toInput, setToInput] = useState<string>(() => String(initialTo))
  const [pickerTarget, setPickerTarget] = useState<'from' | 'to' | null>(null)
  const [pickerQuery, setPickerQuery] = useState<string>('')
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

  // Live preview playback state (before export)
  const [previewPlaying, setPreviewPlaying] = useState(false)
  const [previewPausedMidway, setPreviewPausedMidway] = useState(false)
  const [previewBuffering, setPreviewBuffering] = useState(false)
  const [previewAyahIndex, setPreviewAyahIndex] = useState(0)
  const [previewCurrentTime, setPreviewCurrentTime] = useState(0)
  const [previewDuration, setPreviewDuration] = useState(0)
  const [previewOverallProgress, setPreviewOverallProgress] = useState(0)
  const [previewError, setPreviewError] = useState<string | null>(null)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const previewStageRef = useRef<HTMLElement>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  const monitorGainRef = useRef<GainNode | null>(null)
  const resultUrlRef = useRef<string | null>(null)
  const selectOnMouseUpRef = useRef<{ from: boolean; to: boolean }>({ from: false, to: false })
  const activePickerItemRef = useRef<HTMLButtonElement | null>(null)
  const pickerSearchInputRef = useRef<HTMLInputElement>(null)

  // Live preview audio & animation refs
  const previewAudioRef = useRef<HTMLAudioElement | null>(null)
  const previewPreloadRef = useRef<HTMLAudioElement | null>(null)
  const previewRafRef = useRef<number>(0)
  const previewGapTimerRef = useRef<number>(0)
  const previewSessionRef = useRef<number>(0)
  const previewIndexRef = useRef<number>(0)
  const previewInGapRef = useRef<boolean>(false)
  const previewGapStartPerfRef = useRef<number>(0)
  const previewLastDrawPerfRef = useRef<number>(0)
  const previewActiveRef = useRef<boolean>(false)
  const previewPlayingRef = useRef<boolean>(false)
  const previewStartedPerfRef = useRef<number>(0)
  const previewLastUiPerfRef = useRef<number>(0)
  const previewLayoutsRef = useRef<PreviewAyahLayoutSet[]>([])
  const startPreviewAtIndexRef = useRef<(index: number, initialFraction?: number) => void>(() => undefined)
  const optionsRef = useRef<QuranVideoDisplayOptions>(options)
  const surahNumberRef = useRef<number>(surahNumber)
  const reciterIdRef = useRef<ReciterId>(reciterId)
  const surahNameRef = useRef<string>('')
  const reciterNameRef = useRef<string>('')
  const selectedAyahsRef = useRef<CachedSurah['ayahs']>([])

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

  const activeSurahName = surahData?.meta.name ?? activeSurahMeta.name
  const selectionKey = `${surahNumber}:${normalizedFrom}:${normalizedTo}:${reciterId}`
  const prevSelectionKeyRef = useRef<string>(selectionKey)

  const previewMarkerFractions = useMemo(() => {
    if (selectedCount <= 1 || selectedCount > 30) return []
    return Array.from({ length: selectedCount - 1 }, (_, i) => (i + 1) / selectedCount)
  }, [selectedCount])

  const currentPreviewAyah =
    selectedAyahs[Math.min(previewAyahIndex, Math.max(0, selectedAyahs.length - 1))] ?? null

  // Keep refs synchronized for live RAF canvas loop
  useEffect(() => {
    optionsRef.current = options
    surahNumberRef.current = surahNumber
    reciterIdRef.current = reciterId
    surahNameRef.current = activeSurahName
    reciterNameRef.current = activeReciter.name
    selectedAyahsRef.current = selectedAyahs
  }, [options, surahNumber, reciterId, activeSurahName, activeReciter.name, selectedAyahs])

  const activeSurahAyahs = useMemo(
    () => (surahData && surahData.surahNumber === surahNumber ? surahData.ayahs : []),
    [surahData, surahNumber]
  )

  const fromAyahObj = useMemo(
    () => activeSurahAyahs.find((a) => a.numberInSurah === normalizedFrom) ?? null,
    [activeSurahAyahs, normalizedFrom]
  )

  const toAyahObj = useMemo(
    () => activeSurahAyahs.find((a) => a.numberInSurah === normalizedTo) ?? null,
    [activeSurahAyahs, normalizedTo]
  )

  const filteredPickerAyahs = useMemo(() => {
    if (!pickerTarget) return []
    const trimmed = pickerQuery.trim()
    if (!trimmed) return activeSurahAyahs
    const digitsOnly = sanitizeNumericInput(trimmed)
    const isNumericSearch = digitsOnly.length > 0 && /^[\d٠-٩۰-۹\s]+$/.test(trimmed)
    return activeSurahAyahs.filter((a) => {
      if (isNumericSearch) {
        return String(a.numberInSurah).includes(digitsOnly)
      }
      if (digitsOnly && String(a.numberInSurah) === digitsOnly) {
        return true
      }
      const clean = stripLeadingBismillah(surahNumber, a.numberInSurah, a.text)
      return arabicIncludes(clean, trimmed)
    })
  }, [pickerTarget, pickerQuery, activeSurahAyahs, surahNumber])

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

  // Close ayah picker on Escape and auto-scroll to the active ayah when opened
  useEffect(() => {
    if (!pickerTarget) return
    const raf = window.requestAnimationFrame(() => {
      activePickerItemRef.current?.scrollIntoView({ block: 'center', behavior: 'auto' })
    })
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setPickerTarget(null)
        setPickerQuery('')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [pickerTarget])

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

  const releasePreviewAudio = useCallback(() => {
    previewSessionRef.current += 1
    if (previewRafRef.current) {
      window.cancelAnimationFrame(previewRafRef.current)
      previewRafRef.current = 0
    }
    if (previewGapTimerRef.current) {
      window.clearTimeout(previewGapTimerRef.current)
      previewGapTimerRef.current = 0
    }
    if (previewAudioRef.current) {
      try {
        previewAudioRef.current.pause()
        previewAudioRef.current.currentTime = 0
        previewAudioRef.current.onended = null
        previewAudioRef.current.onerror = null
        previewAudioRef.current.onwaiting = null
        previewAudioRef.current.onplaying = null
        previewAudioRef.current.oncanplay = null
        previewAudioRef.current.onloadedmetadata = null
        previewAudioRef.current.src = ''
        previewAudioRef.current.load()
      } catch {
        // Ignore cleanup errors
      }
      previewAudioRef.current = null
    }
    if (previewPreloadRef.current) {
      try {
        previewPreloadRef.current.pause()
        previewPreloadRef.current.src = ''
        previewPreloadRef.current.load()
      } catch {
        // Ignore cleanup errors
      }
      previewPreloadRef.current = null
    }
    previewInGapRef.current = false
  }, [])

  const stopPreviewPlayback = useCallback(
    (resetUi = true) => {
      releasePreviewAudio()
      previewActiveRef.current = false
      previewPlayingRef.current = false
      previewIndexRef.current = 0
      if (resetUi) {
        setPreviewPlaying(false)
        setPreviewPausedMidway(false)
        setPreviewBuffering(false)
        setPreviewAyahIndex(0)
        setPreviewCurrentTime(0)
        setPreviewDuration(0)
        setPreviewOverallProgress(0)
        setPreviewError(null)
      }
    },
    [releasePreviewAudio]
  )

  const preloadNextPreviewAyah = useCallback((nextIndex: number) => {
    const ayahs = selectedAyahsRef.current
    if (nextIndex < 0 || nextIndex >= ayahs.length) return
    const nextAyah = ayahs[nextIndex]
    try {
      if (previewPreloadRef.current) {
        previewPreloadRef.current.src = ''
        previewPreloadRef.current = null
      }
      const nextAudio = new Audio()
      nextAudio.preload = 'auto'
      nextAudio.src = getAyahAudioCorsUrl(
        reciterIdRef.current,
        surahNumberRef.current,
        nextAyah.numberInSurah
      )
      previewPreloadRef.current = nextAudio
    } catch {
      // Ignore preload errors
    }
  }, [])

  const drawCurrentPreviewFrame = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const layouts = previewLayoutsRef.current
    const idx = Math.max(0, Math.min(previewIndexRef.current, layouts.length - 1))
    const layoutSet = layouts[idx]
    if (!layoutSet) return

    const audio = previewAudioRef.current
    const curTime = audio && Number.isFinite(audio.currentTime) ? audio.currentTime : 0
    const dur =
      audio && Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : layoutSet.estimatedSeconds
    const total = Math.max(1, layouts.length)
    const fracInAyah = previewInGapRef.current ? 1 : Math.max(0, Math.min(1, curTime / Math.max(0.25, dur)))
    const overall = Math.max(0, Math.min(1, (idx + fracInAyah) / total))
    const markers =
      total > 1 && total <= 30
        ? Array.from({ length: total - 1 }, (_, i) => (i + 1) / total)
        : undefined
    const ambientPhase = ((performance.now() - previewStartedPerfRef.current) / 1000) * 1.15

    const prevLayoutSet = idx > 0 ? layouts[idx - 1] : null
    const nextLayoutSet = idx < layouts.length - 1 ? layouts[idx + 1] : null
    const gapElapsedSeconds = previewInGapRef.current
      ? Math.max(0, (performance.now() - previewGapStartPerfRef.current) / 1000)
      : 0

    renderLivePreviewFrame({
      canvas,
      surahName: surahNameRef.current,
      reciterName: reciterNameRef.current,
      layoutSet,
      prevLayoutSet,
      nextLayoutSet,
      options: optionsRef.current,
      ayahCurrentTime: curTime,
      ayahDuration: dur,
      overallProgress: overall,
      markerFractions: markers,
      ambientPhase,
      inGap: previewInGapRef.current,
      gapElapsedSeconds,
    })

    const perfNow = performance.now()
    if (perfNow - previewLastUiPerfRef.current >= 90) {
      previewLastUiPerfRef.current = perfNow
      setPreviewCurrentTime(curTime)
      setPreviewDuration(dur)
      setPreviewOverallProgress(overall)
    }
  }, [])

  const startPreviewRafLoop = useCallback(() => {
    if (previewRafRef.current) {
      window.cancelAnimationFrame(previewRafRef.current)
      previewRafRef.current = 0
    }
    const frameIntervalMs = 1000 / VIDEO_FPS
    previewLastDrawPerfRef.current = 0
    const tick = (nowPerf: number) => {
      if (!previewActiveRef.current) return
      // Match the exact exported frame cadence (VIDEO_FPS) for identical visual smoothness
      if (previewLastDrawPerfRef.current === 0 || nowPerf - previewLastDrawPerfRef.current >= frameIntervalMs - 1) {
        previewLastDrawPerfRef.current = nowPerf
        drawCurrentPreviewFrame()
      }
      if (previewPlayingRef.current || previewInGapRef.current) {
        previewRafRef.current = window.requestAnimationFrame(tick)
      } else {
        previewRafRef.current = 0
      }
    }
    previewRafRef.current = window.requestAnimationFrame(tick)
  }, [drawCurrentPreviewFrame])

  const startPreviewAtIndex = useCallback(
    (index: number, initialFraction = 0) => {
      const ayahs = selectedAyahsRef.current
      const canvas = canvasRef.current
      if (!canvas || ayahs.length === 0) return

      // Ensure layouts exist for current selection & options
      if (previewLayoutsRef.current.length !== ayahs.length) {
        previewLayoutsRef.current = buildPreviewAyahLayouts(
          canvas,
          surahNumberRef.current,
          ayahs,
          optionsRef.current
        )
      }

      const safeIdx = Math.max(0, Math.min(ayahs.length - 1, index))
      const ayah = ayahs[safeIdx]

      // Clean any prior audio/timer before starting this index
      releasePreviewAudio()
      const sessionId = previewSessionRef.current

      previewActiveRef.current = true
      previewPlayingRef.current = true
      previewIndexRef.current = safeIdx
      previewInGapRef.current = false
      if (!previewStartedPerfRef.current) previewStartedPerfRef.current = performance.now()
      previewLastUiPerfRef.current = 0

      setPreviewError(null)
      setPreviewPlaying(true)
      setPreviewPausedMidway(false)
      setPreviewBuffering(true)
      setPreviewAyahIndex(safeIdx)
      setPreviewCurrentTime(0)
      setPreviewOverallProgress(safeIdx / Math.max(1, ayahs.length))

      const audio = new Audio()
      audio.preload = 'auto'
      const primaryUrl = getAyahAudioCorsUrl(
        reciterIdRef.current,
        surahNumberRef.current,
        ayah.numberInSurah
      )
      const fallbackUrl = getAyahAudioUrl(reciterIdRef.current, ayah.number)
      let triedFallback = false

      const handleSeekOnLoad = () => {
        if (previewSessionRef.current !== sessionId) return
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setPreviewDuration(audio.duration)
          if (initialFraction > 0.01 && initialFraction < 0.99) {
            try {
              audio.currentTime = audio.duration * initialFraction
            } catch {
              // Ignore seek errors before buffer ready
            }
          }
        }
      }

      audio.onloadedmetadata = handleSeekOnLoad
      audio.onwaiting = () => {
        if (previewSessionRef.current !== sessionId) return
        setPreviewBuffering(true)
      }
      audio.oncanplay = () => {
        if (previewSessionRef.current !== sessionId) return
        setPreviewBuffering(false)
      }
      audio.onplaying = () => {
        if (previewSessionRef.current !== sessionId) return
        setPreviewBuffering(false)
        setPreviewPlaying(true)
        preloadNextPreviewAyah(safeIdx + 1)
      }
      audio.onended = () => {
        if (previewSessionRef.current !== sessionId) return
        const total = selectedAyahsRef.current.length
        if (safeIdx < total - 1) {
          previewInGapRef.current = true
          previewGapStartPerfRef.current = performance.now()
          drawCurrentPreviewFrame()
          setPreviewOverallProgress((safeIdx + 1) / Math.max(1, total))
          previewGapTimerRef.current = window.setTimeout(() => {
            if (previewSessionRef.current !== sessionId) return
            previewInGapRef.current = false
            startPreviewAtIndexRef.current(safeIdx + 1, 0)
          }, Math.round(AYAH_GAP_SECONDS * 1000))
        } else {
          // Finished entire selected range cleanly
          stopPreviewPlayback(true)
        }
      }
      audio.onerror = () => {
        if (previewSessionRef.current !== sessionId) return
        if (!triedFallback && fallbackUrl !== primaryUrl) {
          triedFallback = true
          audio.src = fallbackUrl
          void audio.play().catch(() => {
            if (previewSessionRef.current !== sessionId) return
            setPreviewError(`تعذر تشغيل تلاوة الآية ${toArabicDigits(ayah.numberInSurah)}. تحقق من الاتصال بالإنترنت.`)
            stopPreviewPlayback(false)
            setPreviewPlaying(false)
            setPreviewBuffering(false)
            setPreviewPausedMidway(false)
          })
          return
        }
        setPreviewError(`تعذر تشغيل تلاوة الآية ${toArabicDigits(ayah.numberInSurah)}. تحقق من الاتصال بالإنترنت.`)
        stopPreviewPlayback(false)
        setPreviewPlaying(false)
        setPreviewBuffering(false)
        setPreviewPausedMidway(false)
      }

      previewAudioRef.current = audio
      audio.src = primaryUrl
      startPreviewRafLoop()

      void audio.play().catch((err: unknown) => {
        if (previewSessionRef.current !== sessionId) return
        // Auto-retry fallback URL only if not user-gesture blocked
        const isNotAllowed = err instanceof DOMException && err.name === 'NotAllowedError'
        if (isNotAllowed) {
          setPreviewError('اضغط زر التشغيل مرة أخرى للسماح بتشغيل الصوت في متصفحك.')
        } else {
          setPreviewError(`تعذر تشغيل صوت الآية ${toArabicDigits(ayah.numberInSurah)}.`)
        }
        stopPreviewPlayback(false)
        setPreviewPlaying(false)
        setPreviewBuffering(false)
        setPreviewPausedMidway(false)
      })
    },
    [drawCurrentPreviewFrame, preloadNextPreviewAyah, releasePreviewAudio, startPreviewRafLoop, stopPreviewPlayback]
  )

  const handleTogglePreviewPlayback = useCallback(() => {
    if (isExporting || showResultVideo || selectedAyahs.length === 0) return

    if (previewPlaying) {
      // Pause right here so user can inspect the frame or resume seamlessly
      previewPlayingRef.current = false
      if (previewGapTimerRef.current) {
        window.clearTimeout(previewGapTimerRef.current)
        previewGapTimerRef.current = 0
        previewInGapRef.current = false
      }
      if (previewRafRef.current) {
        window.cancelAnimationFrame(previewRafRef.current)
        previewRafRef.current = 0
      }
      try {
        previewAudioRef.current?.pause()
      } catch {
        // Ignore
      }
      setPreviewPlaying(false)
      setPreviewBuffering(false)
      setPreviewPausedMidway(true)
      drawCurrentPreviewFrame()
      return
    }

    if (previewPausedMidway && previewAudioRef.current && previewActiveRef.current) {
      const audio = previewAudioRef.current
      const sessionId = previewSessionRef.current
      previewPlayingRef.current = true
      setPreviewPlaying(true)
      setPreviewPausedMidway(false)
      setPreviewError(null)
      startPreviewRafLoop()
      void audio.play().catch(() => {
        if (previewSessionRef.current !== sessionId) return
        startPreviewAtIndex(previewIndexRef.current, 0)
      })
      return
    }

    // Start fresh from the first selected ayah
    startPreviewAtIndex(0, 0)
  }, [
    drawCurrentPreviewFrame,
    isExporting,
    previewPausedMidway,
    previewPlaying,
    selectedAyahs.length,
    showResultVideo,
    startPreviewAtIndex,
    startPreviewRafLoop,
  ])

  const handleSeekPreviewBar = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (isExporting || showResultVideo || selectedAyahs.length === 0) return
      const rect = e.currentTarget.getBoundingClientRect()
      if (rect.width <= 0) return
      // RTL-aware progress bar: right edge = 0%, left edge = 100%
      const rawRatio = (rect.right - e.clientX) / rect.width
      const ratio = Math.max(0, Math.min(0.999, rawRatio))
      const exactIdx = ratio * selectedAyahs.length
      const targetIdx = Math.min(selectedAyahs.length - 1, Math.floor(exactIdx))
      const withinAyahFrac = exactIdx - targetIdx
      startPreviewAtIndex(targetIdx, withinAyahFrac)
    },
    [isExporting, selectedAyahs.length, showResultVideo, startPreviewAtIndex]
  )

  useEffect(() => {
    startPreviewAtIndexRef.current = startPreviewAtIndex
  }, [startPreviewAtIndex])

  // Cleanup any object URL, preview audio & abort active recording on unmount
  useEffect(() => {
    return () => {
      stopPreviewPlayback(false)
      abortControllerRef.current?.abort()
      abortControllerRef.current = null
      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current)
        resultUrlRef.current = null
      }
    }
  }, [stopPreviewPlayback])

  // Mandatory auto-stop & reset if Surah, verse range, or Reciter changes
  useEffect(() => {
    if (prevSelectionKeyRef.current !== selectionKey) {
      prevSelectionKeyRef.current = selectionKey
      releasePreviewAudio()
      previewActiveRef.current = false
      previewPlayingRef.current = false
      previewIndexRef.current = 0
    }
  }, [selectionKey, releasePreviewAudio])

  // Recompute preview slide layouts whenever selection, aspect, display toggles, fonts, or logo change
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || selectedAyahs.length === 0 || isExporting || showResultVideo) {
      previewLayoutsRef.current = []
      return
    }
    previewLayoutsRef.current = buildPreviewAyahLayouts(canvas, surahNumber, selectedAyahs, options)
    // If paused midway or actively playing, immediately redraw with the updated theme/layout
    if (previewActiveRef.current) {
      drawCurrentPreviewFrame()
    }
  }, [
    selectedAyahs,
    surahNumber,
    options,
    fontsReady,
    logoReady,
    isExporting,
    showResultVideo,
    drawCurrentPreviewFrame,
  ])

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

  // Render static canvas preview whenever settings or ayah selection change (not while recording or live-previewing!)
  useEffect(() => {
    if (isExporting || showResultVideo || previewPlaying || previewPausedMidway) return
    const canvas = canvasRef.current
    if (!canvas) return
    const previewAyah = selectedAyahs[0] ?? null
    const sampleProgress =
      selectedCount > 1 ? Math.max(0.18, Math.min(0.65, 1 / selectedCount)) : 0.45

    renderQuranVideoPreview(canvas, {
      surahNumber,
      surahName: activeSurahName,
      reciterName: activeReciter.name,
      ayah: previewAyah,
      options,
      sampleProgress,
      markerFractions: previewMarkerFractions,
    })
  }, [
    isExporting,
    showResultVideo,
    previewPlaying,
    previewPausedMidway,
    fontsReady,
    logoReady,
    surahNumber,
    activeSurahName,
    activeReciter.name,
    selectedAyahs,
    selectedCount,
    options,
    previewMarkerFractions,
  ])

  const applyRange = useCallback(
    (nextFrom: number, nextTo: number) => {
      const clampedFrom = clampAyahNumber(nextFrom, activeSurahMeta.ayahs)
      const clampedTo = clampAyahNumber(nextTo, activeSurahMeta.ayahs)
      if (clampedFrom !== fromAyah || clampedTo !== toAyah) {
        stopPreviewPlayback(true)
      }
      setFromAyah(clampedFrom)
      setToAyah(clampedTo)
      setFromInput(String(clampedFrom))
      setToInput(String(clampedTo))
      if (exportResult) setShowResultVideo(false)
    },
    [activeSurahMeta.ayahs, exportResult, fromAyah, stopPreviewPlayback, toAyah]
  )

  const commitBound = useCallback(
    (bound: 'from' | 'to', rawText: string) => {
      const digits = sanitizeNumericInput(rawText)
      if (!digits) {
        if (bound === 'from') setFromInput(String(fromAyah))
        else setToInput(String(toAyah))
        return { from: normalizedFrom, to: normalizedTo }
      }
      const parsed = clampAyahNumber(parseInt(digits, 10), activeSurahMeta.ayahs)
      if (bound === 'from') {
        const nextTo = parsed > toAyah ? parsed : toAyah
        applyRange(parsed, nextTo)
        return { from: parsed, to: nextTo }
      }
      const nextFrom = parsed < fromAyah ? parsed : fromAyah
      applyRange(nextFrom, parsed)
      return { from: nextFrom, to: parsed }
    },
    [activeSurahMeta.ayahs, applyRange, fromAyah, normalizedFrom, normalizedTo, toAyah]
  )

  const resolvePendingRange = useCallback(() => {
    const fDigits = sanitizeNumericInput(fromInput)
    const tDigits = sanitizeNumericInput(toInput)
    const parsedFrom = fDigits ? clampAyahNumber(parseInt(fDigits, 10), activeSurahMeta.ayahs) : fromAyah
    const parsedTo = tDigits ? clampAyahNumber(parseInt(tDigits, 10), activeSurahMeta.ayahs) : toAyah

    const fromChanged = parsedFrom !== fromAyah
    const toChanged = parsedTo !== toAyah

    let finalFrom = parsedFrom
    let finalTo = parsedTo
    if (finalFrom > finalTo) {
      if (fromChanged && !toChanged) {
        finalTo = finalFrom
      } else if (toChanged && !fromChanged) {
        finalFrom = finalTo
      } else {
        finalTo = finalFrom
      }
    }

    if (finalFrom !== fromAyah || finalTo !== toAyah || fromInput !== String(finalFrom) || toInput !== String(finalTo)) {
      setFromAyah(finalFrom)
      setToAyah(finalTo)
      setFromInput(String(finalFrom))
      setToInput(String(finalTo))
    }

    return { from: finalFrom, to: finalTo }
  }, [activeSurahMeta.ayahs, fromAyah, fromInput, toAyah, toInput])

  const handleRangeFocus = (e: React.FocusEvent<HTMLInputElement>, bound: 'from' | 'to') => {
    selectOnMouseUpRef.current[bound] = true
    const el = e.currentTarget
    el.select()
    window.requestAnimationFrame(() => {
      try {
        el.select()
      } catch {
        // Ignore selection errors on detached inputs
      }
    })
  }

  const handleRangeMouseUp = (e: React.MouseEvent<HTMLInputElement>, bound: 'from' | 'to') => {
    if (selectOnMouseUpRef.current[bound]) {
      selectOnMouseUpRef.current[bound] = false
      e.preventDefault()
    }
  }

  const handleStepBound = (bound: 'from' | 'to', delta: -1 | 1) => {
    if (isExporting) return
    const current = resolvePendingRange()
    if (bound === 'from') {
      const nextFrom = clampAyahNumber(current.from + delta, activeSurahMeta.ayahs)
      const nextTo = nextFrom > current.to ? nextFrom : current.to
      applyRange(nextFrom, nextTo)
    } else {
      const nextTo = clampAyahNumber(current.to + delta, activeSurahMeta.ayahs)
      const nextFrom = nextTo < current.from ? nextTo : current.from
      applyRange(nextFrom, nextTo)
    }
  }

  const handleOpenPicker = (target: 'from' | 'to') => {
    if (isExporting) return
    resolvePendingRange()
    setPickerQuery('')
    setPickerTarget(target)
  }

  const handleSelectFromPicker = (ayahNumber: number) => {
    if (!pickerTarget) return
    if (pickerTarget === 'from') {
      const nextTo = ayahNumber > toAyah ? ayahNumber : toAyah
      applyRange(ayahNumber, nextTo)
    } else {
      const nextFrom = ayahNumber < fromAyah ? ayahNumber : fromAyah
      applyRange(nextFrom, ayahNumber)
    }
    setPickerTarget(null)
    setPickerQuery('')
  }

  const handleSurahChange = (nextSurah: number) => {
    stopPreviewPlayback(true)
    const meta = SURAH_INDEX.find((s) => s.number === nextSurah) ?? SURAH_INDEX[0]
    const nextTo = Math.min(7, meta.ayahs)
    setSurahNumber(nextSurah)
    setFromAyah(1)
    setToAyah(nextTo)
    setFromInput('1')
    setToInput(String(nextTo))
    setPickerTarget(null)
    setPickerQuery('')
    clearPreviousResult()
  }

  const handleStartExport = async () => {
    if (isExporting) return
    // Always stop & reset live preview playback before starting export
    stopPreviewPlayback(true)
    const canvas = canvasRef.current
    if (!canvas) return
    if (!exportSupported) {
      setExportError('متصفحك الحالي لا يدعم تصدير الفيديو داخل المتصفح. جرّب Chrome أو Edge أو Safari حديث.')
      return
    }
    const resolved = resolvePendingRange()
    const ayahsToExport =
      surahData && surahData.surahNumber === surahNumber
        ? surahData.ayahs.filter(
            (a) => a.numberInSurah >= resolved.from && a.numberInSurah <= resolved.to
          )
        : []
    if (!surahData || surahData.surahNumber !== surahNumber || ayahsToExport.length === 0) {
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
        ayahs: ayahsToExport,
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
    stopPreviewPlayback(true)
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
    stopPreviewPlayback(true)
    const resetTo = Math.min(7, initialMeta.ayahs)
    setOptions(DEFAULT_DISPLAY_OPTIONS)
    setSurahNumber(safeInitialSurah)
    setFromAyah(1)
    setToAyah(resetTo)
    setFromInput('1')
    setToInput(String(resetTo))
    setPickerTarget(null)
    setPickerQuery('')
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

  const toggleOption = (key: 'showSurahName' | 'showAyahNumber' | 'showReciterName') => {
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
            <BookOpen className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary-text)' }} />
            <span>السورة ونطاق الآيات</span>
          </span>
          <span
            className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full tabular-nums shrink-0"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              color: 'var(--accent-primary-text)',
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

        <div className="flex flex-col gap-2.5 min-w-0">
          {(
            [
              {
                key: 'from' as const,
                label: 'من آية',
                inputValue: fromInput,
                committedValue: normalizedFrom,
                ayahObj: fromAyahObj,
                disableDec: normalizedFrom <= 1,
                disableInc: normalizedFrom >= activeSurahMeta.ayahs,
                pickerLabel: 'اختيار البداية',
              },
              {
                key: 'to' as const,
                label: 'إلى آية',
                inputValue: toInput,
                committedValue: normalizedTo,
                ayahObj: toAyahObj,
                disableDec: normalizedTo <= 1,
                disableInc: normalizedTo >= activeSurahMeta.ayahs,
                pickerLabel: 'اختيار النهاية',
              },
            ]
          ).map((field) => (
            <div
              key={field.key}
              className="rounded-xl p-2.5 space-y-2 min-w-0"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-2 min-w-0">
                <label
                  htmlFor={`quran-video-ayah-${field.key}`}
                  className="text-[11px] font-bold"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {field.label}
                </label>
                <button
                  type="button"
                  disabled={isExporting || activeSurahAyahs.length === 0}
                  onClick={() => handleOpenPicker(field.key)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-semibold cursor-pointer transition-all hover:brightness-110 active:scale-95 disabled:opacity-45 shrink-0"
                  style={{
                    backgroundColor: 'var(--accent-primary-soft)',
                    color: 'var(--accent-primary-text)',
                    border: '1px solid color-mix(in srgb, var(--accent-primary) 28%, transparent)',
                  }}
                >
                  <List className="w-3 h-3 shrink-0" />
                  <span>{field.pickerLabel}</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  disabled={isExporting || field.disableDec}
                  onClick={() => handleStepBound(field.key, -1)}
                  aria-label={`إنقاص رقم ${field.label}`}
                  className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-all hover:brightness-110 active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: 'var(--bg-sunken)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <Minus className="w-4 h-4" />
                </button>

                <input
                  id={`quran-video-ayah-${field.key}`}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  enterKeyHint="done"
                  dir="ltr"
                  disabled={isExporting}
                  value={field.inputValue}
                  placeholder={String(field.committedValue)}
                  onChange={(e) => {
                    const cleaned = sanitizeNumericInput(e.target.value)
                    if (field.key === 'from') setFromInput(cleaned)
                    else setToInput(cleaned)
                  }}
                  onFocus={(e) => handleRangeFocus(e, field.key)}
                  onMouseUp={(e) => handleRangeMouseUp(e, field.key)}
                  onBlur={(e) => commitBound(field.key, e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      commitBound(field.key, e.currentTarget.value)
                      e.currentTarget.blur()
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault()
                      handleStepBound(field.key, 1)
                    } else if (e.key === 'ArrowDown') {
                      e.preventDefault()
                      handleStepBound(field.key, -1)
                    }
                  }}
                  aria-label={field.label}
                  className="flex-1 min-w-0 h-11 rounded-xl px-2 text-center text-base font-bold tabular-nums outline-none transition-colors focus:ring-2 focus:ring-[var(--accent-primary)] disabled:opacity-55"
                  style={{
                    backgroundColor: 'var(--bg-sunken)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                />

                <button
                  type="button"
                  disabled={isExporting || field.disableInc}
                  onClick={() => handleStepBound(field.key, 1)}
                  aria-label={`زيادة رقم ${field.label}`}
                  className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-all hover:brightness-110 active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: 'var(--bg-sunken)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {field.ayahObj && (
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => handleOpenPicker(field.key)}
                  className="w-full text-right text-[11.5px] font-quran truncate px-1 pt-0.5 cursor-pointer hover:opacity-100 opacity-85 transition-opacity disabled:opacity-45"
                  style={{ color: 'var(--text-muted)' }}
                  title="اضغط لاختيار آية أخرى من القائمة"
                >
                  ﴿ {getAyahSnippet(surahNumber, field.ayahObj.numberInSurah, field.ayahObj.text, 7)} ﴾
                </button>
              )}
            </div>
          ))}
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
                  const base = resolvePendingRange().from
                  if (preset.id === 'full') {
                    applyRange(1, activeSurahMeta.ayahs)
                  } else if (preset.id === 'one') {
                    applyRange(base, base)
                  } else if (preset.id === 'five') {
                    applyRange(base, Math.min(activeSurahMeta.ayahs, base + 4))
                  } else {
                    applyRange(base, Math.min(activeSurahMeta.ayahs, base + 9))
                  }
                }}
                className="py-2 px-1 rounded-lg text-[10px] font-semibold cursor-pointer transition-all truncate disabled:opacity-50"
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-elevated)',
                  color: active ? 'var(--accent-primary-text)' : 'var(--text-muted)',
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
            <Loader2 className="w-3 h-3 animate-spin" style={{ color: 'var(--accent-primary-text)' }} />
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
          <Headphones className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary-text)' }} />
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
                  if (r.id !== reciterId) {
                    stopPreviewPlayback(true)
                    setReciterId(r.id)
                    if (exportResult) setShowResultVideo(false)
                  }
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
                    style={{ color: active ? 'var(--accent-primary-text)' : 'var(--text-primary)' }}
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
                  color: active ? 'var(--accent-primary-text)' : 'var(--text-secondary)',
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

      {/* 4. Visual Themes (12 Diverse Luxurious Mishkah Themes) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
            الثيم البصري
          </span>
          <span
            className="text-[10px] font-semibold px-2 py-0.5 rounded-full tabular-nums"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              color: 'var(--accent-primary-text)',
            }}
          >
            {toArabicDigits(QURAN_VIDEO_THEMES.length)} سمة
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 min-w-0 max-h-[296px] overflow-y-auto pl-0.5 pr-0.5 py-0.5">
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
                  style={{ color: active ? 'var(--accent-primary-text)' : 'var(--text-primary)' }}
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
        <div className="grid grid-cols-3 gap-1.5 min-w-0">
          {(
            [
              { key: 'showSurahName', label: 'اسم السورة' },
              { key: 'showAyahNumber', label: 'رقم الآية' },
              { key: 'showReciterName', label: 'اسم القارئ' },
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
                  color: active ? 'var(--accent-primary-text)' : 'var(--text-muted)',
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
                  color: 'var(--accent-primary-text)',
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
                    color: 'var(--accent-primary-text)',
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
                onClick={() => {
                  if (!showResultVideo) {
                    stopPreviewPlayback(true)
                  }
                  setShowResultVideo((v) => !v)
                }}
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

          {/* Live Preview Audio & Sync Playback Bar (below canvas before export) */}
          {!isExporting && !showResultVideo && (
            <div
              className="relative z-10 shrink-0 w-full px-3.5 sm:px-5 pb-3 pt-1"
            >
              <div
                className="w-full max-w-2xl mx-auto rounded-2xl px-3 py-2 flex flex-col gap-1.5"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--bg-elevated) 92%, transparent)',
                  border: '1px solid var(--border-subtle)',
                  backdropFilter: 'blur(12px)',
                  WebkitBackdropFilter: 'blur(12px)',
                  boxShadow: '0 8px 24px -14px rgba(0, 0, 0, 0.55)',
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {/* Play / Pause Button */}
                  <button
                    type="button"
                    disabled={loadingSurah || selectedAyahs.length === 0}
                    onClick={handleTogglePreviewPlayback}
                    aria-label={previewPlaying ? 'إيقاف المعاينة مؤقتاً' : 'معاينة وتشغيل التلاوة'}
                    className="inline-flex items-center justify-center gap-1.5 px-3 h-9 rounded-xl text-[11.5px] font-bold shrink-0 cursor-pointer transition-all hover:brightness-105 active:scale-[0.97] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                    style={{
                      backgroundColor: previewPlaying
                        ? 'var(--accent-primary-soft)'
                        : 'var(--accent-primary)',
                      color: previewPlaying
                        ? 'var(--accent-primary)'
                        : 'var(--accent-primary-ink)',
                      border: previewPlaying
                        ? '1px solid var(--accent-primary)'
                        : '1px solid transparent',
                    }}
                  >
                    {previewBuffering && previewPlaying ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : previewPlaying ? (
                      <Pause className="w-3.5 h-3.5 shrink-0 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 shrink-0 fill-current" />
                    )}
                    <span>{previewPlaying ? 'إيقاف مؤقت' : previewPausedMidway ? 'متابعة' : 'معاينة / تشغيل'}</span>
                  </button>

                  {/* Progress Track + Ayah Indicator */}
                  <div className="flex-1 min-w-0 flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2 text-[10.5px] min-w-0">
                      <span
                        className="inline-flex items-center gap-1.5 font-semibold truncate"
                        style={{ color: previewPlaying || previewPausedMidway ? 'var(--accent-primary-text)' : 'var(--text-secondary)' }}
                      >
                        {(previewPlaying || previewPausedMidway) && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${previewPlaying ? 'animate-soft-pulse' : ''}`}
                            style={{ backgroundColor: 'var(--accent-primary)' }}
                          />
                        )}
                        <span className="truncate">
                          {currentPreviewAyah
                            ? `الآية ${toArabicDigits(currentPreviewAyah.numberInSurah)}`
                            : `الآية ${toArabicDigits(normalizedFrom)}`}
                          {selectedCount > 1 && (
                            <span className="opacity-70 font-normal mr-1">
                              ({toArabicDigits(Math.min(previewAyahIndex + 1, selectedCount))} / {toArabicDigits(selectedCount)})
                            </span>
                          )}
                        </span>
                      </span>

                      <span
                        className="text-[10px] tabular-nums shrink-0 font-medium"
                        dir="ltr"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {previewPlaying || previewPausedMidway
                          ? `${formatVideoDuration(previewCurrentTime)} / ${formatVideoDuration(previewDuration)}`
                          : activeReciter.shortName}
                      </span>
                    </div>

                    {/* Interactive Progress Bar */}
                    <div
                      role="slider"
                      tabIndex={0}
                      aria-label="شريط تقدم معاينة الفيديو"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(previewOverallProgress * 100)}
                      onClick={handleSeekPreviewBar}
                      onKeyDown={(e) => {
                        if (selectedAyahs.length === 0) return
                        if (e.key === 'ArrowLeft') {
                          e.preventDefault()
                          startPreviewAtIndex(Math.min(selectedAyahs.length - 1, previewAyahIndex + 1), 0)
                        } else if (e.key === 'ArrowRight') {
                          e.preventDefault()
                          startPreviewAtIndex(Math.max(0, previewAyahIndex - 1), 0)
                        }
                      }}
                      className="relative w-full h-2 rounded-full overflow-hidden cursor-pointer select-none"
                      style={{ backgroundColor: 'var(--track-subtle)' }}
                    >
                      <div
                        className="absolute inset-y-0 right-0 rounded-full transition-[width] duration-75"
                        style={{
                          width: `${Math.max(0, Math.min(100, previewOverallProgress * 100))}%`,
                          background: 'linear-gradient(270deg, var(--accent-secondary), var(--accent-primary))',
                        }}
                      />
                      {previewMarkerFractions.map((frac, i) => (
                        <span
                          key={i}
                          className="absolute inset-y-0 w-[1.5px] pointer-events-none"
                          style={{
                            right: `${frac * 100}%`,
                            backgroundColor: 'rgba(0, 0, 0, 0.35)',
                          }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Stop / Reset Preview Button (shown while active or paused mid-preview) */}
                  {(previewPlaying || previewPausedMidway) && (
                    <button
                      type="button"
                      onClick={() => stopPreviewPlayback(true)}
                      title="إيقاف وتصفير المعاينة"
                      aria-label="إيقاف وتصفير المعاينة"
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer transition-colors hover:brightness-110"
                      style={{
                        backgroundColor: 'var(--bg-sunken)',
                        color: 'var(--text-secondary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <Square className="w-3 h-3 fill-current" />
                    </button>
                  )}
                </div>

                {previewError && (
                  <p className="text-[10.5px] font-medium px-1" style={{ color: '#EE96A1' }}>
                    {previewError}
                  </p>
                )}
              </div>
            </div>
          )}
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
                      style={{ color: 'var(--accent-primary-text)' }}
                    />
                    <span className="truncate">{progress.label || 'جارٍ تجهيز الفيديو...'}</span>
                  </span>
                  <span
                    className="font-bold tabular-nums shrink-0 inline-flex items-center gap-1.5"
                    style={{ color: 'var(--accent-primary-text)' }}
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

      {/* Visual Searchable Ayah Picker Sheet (Mobile Bottom Sheet / Desktop Dialog) */}
      {pickerTarget && (
        <div
          className="fixed inset-0 z-[120] bg-black/72 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => {
            setPickerTarget(null)
            setPickerQuery('')
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={pickerTarget === 'from' ? 'اختر آية البداية' : 'اختر آية النهاية'}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[82dvh] rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden animate-slide-up"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              border: '1px solid var(--border-strong)',
              boxShadow: 'var(--shadow-float)',
            }}
          >
            {/* Header */}
            <div
              className="shrink-0 px-4 py-3 flex items-center justify-between gap-2 border-b"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="min-w-0">
                <h3
                  className="text-sm font-bold leading-snug truncate"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {pickerTarget === 'from' ? 'اختر آية البداية' : 'اختر آية النهاية'} ·{' '}
                  {activeSurahMeta.name}
                </h3>
                <p className="text-[10.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  اضغط على الآية للاختيار المباشر ({toArabicDigits(activeSurahMeta.ayahs)} آية)
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPickerTarget(null)
                  setPickerQuery('')
                }}
                aria-label="إغلاق منتقي الآيات"
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-colors hover:brightness-110"
                style={{
                  backgroundColor: 'var(--bg-sunken)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Input */}
            <div
              className="shrink-0 px-4 py-2.5 border-b"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div
                className="flex items-center gap-2 px-3 h-10 rounded-xl"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                <input
                  ref={pickerSearchInputRef}
                  type="text"
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  placeholder="ابحث برقم الآية (مثل ٥ أو 5) أو بكلمة من نصها..."
                  className="flex-1 min-w-0 bg-transparent text-xs outline-none"
                  style={{ color: 'var(--text-primary)' }}
                />
                {pickerQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setPickerQuery('')
                      pickerSearchInputRef.current?.focus()
                    }}
                    aria-label="مسح البحث"
                    className="p-1 rounded-md cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Ayah List */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] space-y-1.5">
              {filteredPickerAyahs.length === 0 ? (
                <div
                  className="py-10 px-4 text-center text-xs"
                  style={{ color: 'var(--text-muted)' }}
                >
                  لا توجد آية مطابقة للبحث «{pickerQuery}».
                </div>
              ) : (
                filteredPickerAyahs.map((ayah) => {
                  const isTargetActive =
                    pickerTarget === 'from'
                      ? ayah.numberInSurah === normalizedFrom
                      : ayah.numberInSurah === normalizedTo
                  const inSelectedRange =
                    ayah.numberInSurah >= normalizedFrom && ayah.numberInSurah <= normalizedTo
                  return (
                    <button
                      key={ayah.numberInSurah}
                      ref={isTargetActive ? activePickerItemRef : undefined}
                      type="button"
                      onClick={() => handleSelectFromPicker(ayah.numberInSurah)}
                      className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-right cursor-pointer transition-all hover:brightness-110 active:scale-[0.99]"
                      style={{
                        backgroundColor: isTargetActive
                          ? 'var(--accent-primary-soft)'
                          : inSelectedRange
                            ? 'color-mix(in srgb, var(--accent-secondary-soft) 65%, var(--bg-sunken))'
                            : 'var(--bg-sunken)',
                        border: isTargetActive
                          ? '1.5px solid var(--accent-primary)'
                          : inSelectedRange
                            ? '1px solid color-mix(in srgb, var(--accent-secondary) 32%, transparent)'
                            : '1px solid var(--border-subtle)',
                      }}
                    >
                      <span
                        className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold tabular-nums shrink-0"
                        style={{
                          backgroundColor: isTargetActive
                            ? 'var(--accent-primary)'
                            : 'var(--bg-elevated)',
                          color: isTargetActive
                            ? 'var(--accent-primary-ink)'
                            : 'var(--accent-primary)',
                          border: isTargetActive
                            ? 'none'
                            : '1px solid var(--border-strong)',
                        }}
                      >
                        {toArabicDigits(ayah.numberInSurah)}
                      </span>
                      <span
                        className="flex-1 min-w-0 font-quran text-[15px] leading-relaxed truncate"
                        style={{
                          color: isTargetActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                        }}
                      >
                        {getAyahSnippet(surahNumber, ayah.numberInSurah, ayah.text, 11)}
                      </span>
                      {isTargetActive && (
                        <Check
                          className="w-4 h-4 shrink-0 stroke-[2.5]"
                          style={{ color: 'var(--accent-primary-text)' }}
                        />
                      )}
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
