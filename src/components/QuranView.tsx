import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlignJustify,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  BookOpenText,
  Bot,
  Brain,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Film,
  Headphones,
  Loader2,
  Palette,
  Pause,
  PenLine,
  Play,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  Target,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react'
import {
  deleteHifzReview,
  deleteQuranBookmark,
  getAllHifzReviews,
  getAllQuranBookmarks,
  getCachedSurahNumbers,
  getKhatmahPlan,
  getLocalDateKey,
  getSettingValue,
  logManualQuranProgress,
  logQuranReading,
  saveKhatmahPlan,
  saveQuranBookmark,
  setSettingValue,
} from '../db/database'
import { DownloadSurahButton } from './DownloadSurahButton'
import { QuranHifzMode } from './QuranHifzMode'
import {
  fetchAllSurahs,
  fetchSurahTafsirMuyassar,
  fetchSurahUthmani,
  searchQuranVerses,
  stripLeadingBismillah,
  toArabicDigits,
  type QuranSearchHit,
} from '../services/quranApi'
import { useQuranAudio } from './QuranAudioPlayer'
import type {
  AiLaunchPayload,
  CachedSurah,
  HifzReviewItem,
  Highlight,
  KhatmahPlan,
  QuranAyah,
  QuranBookmark,
  StudioLaunchPayload,
  SurahSummary,
} from '../types'
import { buildArabicHighlightSegments, normalizeArabic } from '../utils/arabicNormalize'

interface QuranViewProps {
  onOpenStudio: (payload: StudioLaunchPayload) => void
  onOpenAi: (payload: AiLaunchPayload) => void
  onSaveReflection: (data: Omit<Highlight, 'id' | 'createdAt' | 'updatedAt'>) => Promise<Highlight>
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void
  initialSurahNumber?: number | null
  initialAyahNumber?: number | null
  onClearInitialTarget?: () => void
  initialOpenHifz?: boolean
  onClearInitialHifz?: () => void
  onOpenStandaloneHifz?: (opts: { surahNumber: number; fromAyah?: number; toAyah?: number }) => void
}

const LAST_SURAH_KEY = 'quran-last-surah'
const LAST_STOP_KEY = 'mishkah_quran_last_stop_v1'
const READING_LAYOUT_KEY = 'mishkah_quran_layout_v1'
const FONT_SIZE_KEY = 'quran-font-size'
const MUSHAF_PREFS_KEY = 'mishkah_mushaf_prefs_v1'

interface LastStopMarker {
  surahNumber: number
  surahName: string
  ayahNumberInSurah: number
  globalAyahNumber: number
  page: number
  ribbonColor: string
  savedAt: number
}

const RIBBON_COLORS = [
  { label: 'قرمزي', hex: '#B91C1C' },
  { label: 'ذهبي', hex: '#C9971F' },
  { label: 'زمردي', hex: '#1F6E58' },
  { label: 'نيلي', hex: '#2563EB' },
]

function loadLastStop(): LastStopMarker | null {
  try {
    const raw = localStorage.getItem(LAST_STOP_KEY)
    if (!raw) return null
    return JSON.parse(raw) as LastStopMarker
  } catch {
    return null
  }
}

function loadInitialLayout(): 'book' | 'mushaf' | 'list' | 'hifz' {
  try {
    const saved = localStorage.getItem(READING_LAYOUT_KEY)
    if (saved === 'book' || saved === 'mushaf' || saved === 'list') return saved
  } catch {
    // ignore
  }
  return 'book'
}

type MushafBgId = 'default' | 'cream' | 'emerald' | 'white' | 'gray' | 'black'

interface MushafCustomPrefs {
  bgId: MushafBgId
  lineHeight: number
  colorAllah: boolean
  allahColor: string
  customWord: string
  customWordColor: string
}

const DEFAULT_MUSHAF_PREFS: MushafCustomPrefs = {
  bgId: 'default',
  lineHeight: 2.45,
  colorAllah: false,
  allahColor: '#C62828',
  customWord: '',
  customWordColor: '#1D8A6B',
}

const MUSHAF_BG_THEMES: Array<{
  id: MushafBgId
  label: string
  bg: string
  ink: string
  border: string
  accent: string
  swatch: string
  isDark: boolean
}> = [
  {
    id: 'default',
    label: 'عاجي كلاسيكي',
    bg: 'var(--mushaf-bg)',
    ink: 'var(--mushaf-ink)',
    border: 'var(--mushaf-border)',
    accent: 'var(--mushaf-accent)',
    swatch: 'linear-gradient(135deg, #FFF9EC, #F3E7CC)',
    isDark: false,
  },
  {
    id: 'cream',
    label: 'كريمي دافئ',
    bg: 'linear-gradient(180deg, #FBF5E8, #F1E5CC)',
    ink: '#2B2116',
    border: 'rgba(154, 114, 48, 0.35)',
    accent: '#9A6B29',
    swatch: 'linear-gradient(135deg, #FBF5E8, #EEDFC0)',
    isDark: false,
  },
  {
    id: 'emerald',
    label: 'زمردي خافت',
    bg: 'linear-gradient(180deg, #EDF6F1, #DCECE3)',
    ink: '#17342A',
    border: 'rgba(31, 110, 88, 0.32)',
    accent: '#1F6E58',
    swatch: 'linear-gradient(135deg, #EDF6F1, #D3E8DC)',
    isDark: false,
  },
  {
    id: 'white',
    label: 'أبيض نقي',
    bg: '#FFFFFF',
    ink: '#181A1F',
    border: 'rgba(24, 26, 31, 0.14)',
    accent: '#1C3B70',
    swatch: '#FFFFFF',
    isDark: false,
  },
  {
    id: 'gray',
    label: 'أزرق ملكي هادئ',
    bg: 'linear-gradient(180deg, #1C3B70, #132852)',
    ink: '#FFF9EC',
    border: '#295A96',
    accent: '#E5C158',
    swatch: 'linear-gradient(135deg, #1C3B70, #132852)',
    isDark: true,
  },
  {
    id: 'black',
    label: 'ليلي سماوي',
    bg: '#0B122B',
    ink: '#FFF9EC',
    border: '#295A96',
    accent: '#E5C158',
    swatch: 'linear-gradient(135deg, #0B122B, #1C3B70)',
    isDark: true,
  },
]

const ALLAH_COLOR_OPTIONS = [
  { label: 'أحمر قاني', hex: '#C62828' },
  { label: 'ذهبي', hex: '#C9971F' },
  { label: 'زمردي', hex: '#1D8A6B' },
  { label: 'أزرق', hex: '#2563EB' },
]

const CUSTOM_WORD_COLOR_OPTIONS = [
  { label: 'زمردي', hex: '#1D8A6B' },
  { label: 'أحمر', hex: '#C62828' },
  { label: 'ذهبي', hex: '#C9971F' },
  { label: 'أزرق', hex: '#2563EB' },
  { label: 'بنفسجي', hex: '#8B5CF6' },
]

function loadMushafPrefs(): MushafCustomPrefs {
  try {
    const raw = localStorage.getItem(MUSHAF_PREFS_KEY)
    if (!raw) return DEFAULT_MUSHAF_PREFS
    return { ...DEFAULT_MUSHAF_PREFS, ...(JSON.parse(raw) as Partial<MushafCustomPrefs>) }
  } catch {
    return DEFAULT_MUSHAF_PREFS
  }
}

export const QuranView: React.FC<QuranViewProps> = ({
  onOpenStudio,
  onOpenAi,
  onSaveReflection,
  onNotify,
  initialSurahNumber,
  initialAyahNumber,
  onClearInitialTarget,
  initialOpenHifz,
  onClearInitialHifz,
  onOpenStandaloneHifz,
}) => {
  const [surahs, setSurahs] = useState<SurahSummary[]>([])
  const [cachedSet, setCachedSet] = useState<Set<number>>(new Set())
  const [bookmarks, setBookmarks] = useState<QuranBookmark[]>([])
  const [loadingIndex, setLoadingIndex] = useState(true)
  const [indexError, setIndexError] = useState<string | null>(null)

  const [tab, setTab] = useState<'surahs' | 'bookmarks'>('surahs')
  const [searchMode, setSearchMode] = useState<'surah' | 'verse'>('surah')
  const [searchQuery, setSearchQuery] = useState('')
  const [revFilter, setRevFilter] = useState<'all' | 'Meccan' | 'Medinan'>('all')
  const [verseHits, setVerseHits] = useState<QuranSearchHit[]>([])
  const [searchingVerses, setSearchingVerses] = useState(false)

  // Active surah reading state
  const [activeSurah, setActiveSurah] = useState<CachedSurah | null>(null)
  const [loadingSurah, setLoadingSurah] = useState(false)
  const [loadedFromCache, setLoadedFromCache] = useState(false)
  const [selectedAyah, setSelectedAyah] = useState<QuranAyah | null>(null)
  const [highlightAyahNum, setHighlightAyahNum] = useState<number | null>(null)
  const [readingLayout, setReadingLayout] = useState<'book' | 'mushaf' | 'list' | 'hifz'>(loadInitialLayout)
  const [hifzRange, setHifzRange] = useState<{ from: number; to: number } | null>(null)
  const [hifzReviews, setHifzReviews] = useState<HifzReviewItem[]>([])
  const [activeBookPageIdx, setActiveBookPageIdx] = useState(0)
  const [pageTurnDir, setPageTurnDir] = useState<'next' | 'prev'>('next')
  const [immersiveMode, setImmersiveMode] = useState(false)
  const [lastStop, setLastStop] = useState<LastStopMarker | null>(loadLastStop)
  const [ribbonColor, setRibbonColor] = useState<string>(() => loadLastStop()?.ribbonColor ?? '#B91C1C')
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null)
  const [fontSize, setFontSize] = useState(28)
  const [customizeOpen, setCustomizeOpen] = useState(false)
  const [mushafPrefs, setMushafPrefs] = useState<MushafCustomPrefs>(loadMushafPrefs)

  const changeReadingLayout = useCallback((next: 'book' | 'mushaf' | 'list' | 'hifz') => {
    setReadingLayout(next)
    if (next === 'hifz') {
      setSelectedAyah(null)
      setCustomizeOpen(false)
    } else {
      setHifzRange(null)
      try {
        localStorage.setItem(READING_LAYOUT_KEY, next)
      } catch {
        // ignore
      }
    }
  }, [])

  const saveLastStopMarker = useCallback(
    (marker: LastStopMarker) => {
      setLastStop(marker)
      try {
        localStorage.setItem(LAST_STOP_KEY, JSON.stringify(marker))
      } catch {
        // ignore
      }
      // Also store inside bookmarks store for unified offline persistence
      const bm: QuranBookmark = {
        id: `qb-stop-${marker.globalAyahNumber}`,
        surahNumber: marker.surahNumber,
        surahName: marker.surahName,
        ayahNumberInSurah: marker.ayahNumberInSurah,
        globalAyahNumber: marker.globalAyahNumber,
        textPreview: `فاصل الختمة — ص ${marker.page}`,
        page: marker.page,
        createdAt: marker.savedAt,
      }
      void saveQuranBookmark(bm)
    },
    []
  )

  const updateMushafPrefs = useCallback((patch: Partial<MushafCustomPrefs>) => {
    setMushafPrefs((prev) => {
      const next = { ...prev, ...patch }
      try {
        localStorage.setItem(MUSHAF_PREFS_KEY, JSON.stringify(next))
      } catch {
        // ignore storage errors
      }
      return next
    })
  }, [])

  const activeMushafTheme = useMemo(
    () => MUSHAF_BG_THEMES.find((t) => t.id === mushafPrefs.bgId) ?? MUSHAF_BG_THEMES[0],
    [mushafPrefs.bgId]
  )

  // Tafsir modal state
  const [tafsirOpen, setTafsirOpen] = useState(false)
  const [tafsirLoading, setTafsirLoading] = useState(false)
  const [tafsirText, setTafsirText] = useState('')
  const [tafsirMapCache, setTafsirMapCache] = useState<Record<number, Record<number, string>>>({})

  // Global Quran audio player context (persists across scroll & section changes)
  const {
    reciter,
    playingSurah,
    activePlayingGlobal,
    isPlaying,
    isLoading: audioLoading,
    hasActiveTrack,
    playAyahAtIndex,
    togglePlayPause,
    stopAndClose,
  } = useQuranAudio()
  const [copiedId, setCopiedId] = useState<number | null>(null)

  // Smart Khatmah Planner state
  const [khatmahPlan, setKhatmahPlan] = useState<KhatmahPlan | null>(null)
  const [khatmahEditorOpen, setKhatmahEditorOpen] = useState(false)
  const [khatmahDaysInput, setKhatmahDaysInput] = useState(30)

  // Personal Reflection modal state (saved straight into Vault / دفتر الخلاصات)
  const [reflectionOpen, setReflectionOpen] = useState(false)
  const [reflectionNote, setReflectionNote] = useState('')
  const [savingReflection, setSavingReflection] = useState(false)

  // Initial load: surah list + cached indicators + bookmarks + preferences + khatmah plan + hifz reviews
  useEffect(() => {
    let active = true
    Promise.all([
      fetchAllSurahs(),
      getCachedSurahNumbers(),
      getAllQuranBookmarks(),
      getSettingValue<number>(FONT_SIZE_KEY, 28),
      getKhatmahPlan(),
      getAllHifzReviews(),
    ])
      .then(([list, cachedNums, bms, savedSize, plan, reviews]) => {
        if (!active) return
        setSurahs(list)
        setCachedSet(new Set(cachedNums))
        setBookmarks(bms)
        setFontSize(savedSize)
        setKhatmahPlan(plan)
        setHifzReviews(reviews)
        if (plan) setKhatmahDaysInput(plan.targetDays)
      })
      .catch(() => {
        if (active) setIndexError('تعذر الاتصال بخدمة المصحف الشريف. تأكد من اتصالك بالإنترنت لتحميل الفهرس أول مرة.')
      })
      .finally(() => {
        if (active) setLoadingIndex(false)
      })

    const refreshHifz = () => {
      void getAllHifzReviews().then((list) => {
        if (active) setHifzReviews(list)
      })
    }
    const refreshCached = () => {
      void getCachedSurahNumbers().then((nums) => {
        if (active) setCachedSet(new Set(nums))
      })
    }
    window.addEventListener('mishkah:hifz-updated', refreshHifz)
    window.addEventListener('mishkah:offline-updated', refreshCached)

    return () => {
      active = false
      window.removeEventListener('mishkah:hifz-updated', refreshHifz)
      window.removeEventListener('mishkah:offline-updated', refreshCached)
    }
  }, [])

  // Debounced verse search
  useEffect(() => {
    if (searchMode !== 'verse' || searchQuery.trim().length < 2) {
      setVerseHits([])
      setSearchingVerses(false)
      return
    }
    let cancelled = false
    setSearchingVerses(true)
    const timer = window.setTimeout(() => {
      void searchQuranVerses(searchQuery)
        .then((hits) => {
          if (!cancelled) setVerseHits(hits)
        })
        .finally(() => {
          if (!cancelled) setSearchingVerses(false)
        })
    }, 420)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [searchQuery, searchMode])

  const openSurah = useCallback(
    async (surahNumber: number, focusAyah?: number, openHifzRange?: { from: number; to: number }) => {
      setLoadingSurah(true)
      setSelectedAyah(null)
      setTafsirOpen(false)
      try {
        const { data, fromCache } = await fetchSurahUthmani(surahNumber)
        setActiveSurah(data)
        setLoadedFromCache(fromCache)
        setCachedSet((prev) => new Set(prev).add(surahNumber))
        void setSettingValue(LAST_SURAH_KEY, surahNumber)
        if (openHifzRange) {
          setHifzRange(openHifzRange)
          setReadingLayout('hifz')
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }
        // Automatically record distinct surah reading in today's local worship log
        const uniquePages = new Set(data.ayahs.map((a) => a.page)).size
        void logQuranReading({
          surahNumber: data.surahNumber,
          ayahsCount: data.ayahs.length,
          pagesCount: Math.max(1, uniquePages),
        })
        if (openHifzRange) {
          return
        }
        if (focusAyah) {
          // Jump to the right book page containing the target ayah
          const targetIdx = data.ayahs.findIndex((a) => a.numberInSurah === focusAyah)
          if (targetIdx >= 0) {
            const targetPage = data.ayahs[targetIdx].page
            const uniquePagesList = Array.from(new Set(data.ayahs.map((a) => a.page))).sort((a, b) => a - b)
            const pIdx = uniquePagesList.indexOf(targetPage)
            setActiveBookPageIdx(pIdx >= 0 ? pIdx : 0)
          } else {
            setActiveBookPageIdx(0)
          }
          setHighlightAyahNum(focusAyah)
          window.setTimeout(() => {
            const el = document.getElementById(`quran-ayah-${focusAyah}`)
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
          }, 220)
          window.setTimeout(() => setHighlightAyahNum(null), 3200)
        } else {
          setActiveBookPageIdx(0)
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }
      } catch {
        onNotify('تعذر تحميل السورة. تأكد من اتصالك بالإنترنت (السور المفتوحة سابقاً تعمل دون إنترنت).', 'error')
      } finally {
        setLoadingSurah(false)
      }
    },
    [onNotify]
  )

  // Helper for toggling a specific ayah (pause if same & playing, stop prev & start if different)
  const handleAyahPlayClick = useCallback(
    (surahData: CachedSurah, index: number) => {
      const targetAyah = surahData.ayahs[index]
      if (!targetAyah) return
      if (activePlayingGlobal === targetAyah.number) {
        togglePlayPause()
      } else {
        playAyahAtIndex(surahData, index)
      }
    },
    [activePlayingGlobal, playAyahAtIndex, togglePlayPause]
  )

  const openTafsirForAyah = async (ayah: QuranAyah) => {
    if (!activeSurah) return
    setTafsirOpen(true)
    const cachedMap = tafsirMapCache[activeSurah.surahNumber]
    if (cachedMap && cachedMap[ayah.numberInSurah]) {
      setTafsirText(cachedMap[ayah.numberInSurah])
      return
    }
    setTafsirLoading(true)
    setTafsirText('')
    try {
      const map = await fetchSurahTafsirMuyassar(activeSurah.surahNumber)
      setTafsirMapCache((prev) => ({ ...prev, [activeSurah.surahNumber]: map }))
      setTafsirText(map[ayah.numberInSurah] || 'لا يتوفر تفسير لهذه الآية حالياً.')
    } catch {
      setTafsirText('تعذر تحميل التفسير الميسّر. تأكد من اتصالك بالإنترنت.')
    } finally {
      setTafsirLoading(false)
    }
  }

  const isBookmarked = useCallback(
    (globalAyahNum: number) => bookmarks.some((b) => b.globalAyahNumber === globalAyahNum),
    [bookmarks]
  )

  const toggleBookmark = async (ayah: QuranAyah) => {
    if (!activeSurah) return
    const existing = bookmarks.find((b) => b.globalAyahNumber === ayah.number)
    if (existing) {
      await deleteQuranBookmark(existing.id)
      setBookmarks((prev) => prev.filter((b) => b.id !== existing.id))
      onNotify('أُزيلت العلامة المرجعية', 'info')
    } else {
      const bm: QuranBookmark = {
        id: `qb-${ayah.number}`,
        surahNumber: activeSurah.surahNumber,
        surahName: activeSurah.meta.name,
        ayahNumberInSurah: ayah.numberInSurah,
        globalAyahNumber: ayah.number,
        textPreview: ayah.text.slice(0, 90),
        page: ayah.page,
        createdAt: Date.now(),
      }
      await saveQuranBookmark(bm)
      setBookmarks((prev) => [bm, ...prev.filter((b) => b.id !== bm.id)])
      saveLastStopMarker({
        surahNumber: activeSurah.surahNumber,
        surahName: activeSurah.meta.name,
        ayahNumberInSurah: ayah.numberInSurah,
        globalAyahNumber: ayah.number,
        page: ayah.page,
        ribbonColor,
        savedAt: Date.now(),
      })
      onNotify(`وُضع فاصل الختمة: ${activeSurah.meta.name} · آية ${ayah.numberInSurah} (ص ${ayah.page})`, 'success')
    }
  }

  // Group active surah ayahs by real Madinah Mushaf page number for Book Page Mode
  const surahBookPages = useMemo(() => {
    if (!activeSurah) return [] as Array<{ page: number; juz: number; hizb: number; ayahs: QuranAyah[] }>
    const map = new Map<number, QuranAyah[]>()
    for (const a of activeSurah.ayahs) {
      const list = map.get(a.page) ?? []
      list.push(a)
      map.set(a.page, list)
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([page, ayahs]) => ({
        page,
        juz: ayahs[0]?.juz ?? 1,
        hizb: Math.ceil((ayahs[0]?.hizbQuarter ?? 1) / 4),
        ayahs,
      }))
  }, [activeSurah])

  const currentBookPage = surahBookPages[activeBookPageIdx] ?? surahBookPages[0] ?? null

  const goToPrevBookPage = useCallback(() => {
    if (!activeSurah) return
    if (activeBookPageIdx > 0) {
      setPageTurnDir('prev')
      setActiveBookPageIdx((i) => Math.max(0, i - 1))
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else if (activeSurah.surahNumber > 1) {
      void openSurah(activeSurah.surahNumber - 1)
    }
  }, [activeSurah, activeBookPageIdx, openSurah])

  const goToNextBookPage = useCallback(() => {
    if (!activeSurah) return
    if (activeBookPageIdx < surahBookPages.length - 1) {
      setPageTurnDir('next')
      setActiveBookPageIdx((i) => Math.min(surahBookPages.length - 1, i + 1))
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else if (activeSurah.surahNumber < 114) {
      void openSurah(activeSurah.surahNumber + 1)
    }
  }, [activeSurah, activeBookPageIdx, surahBookPages.length, openSurah])

  const jumpToLastStop = useCallback(() => {
    if (!lastStop) return
    void openSurah(lastStop.surahNumber, lastStop.ayahNumberInSurah)
    onNotify(`عدتَ إلى آخر موضع توقف: ${lastStop.surahName} · آية ${lastStop.ayahNumberInSurah}`, 'info')
  }, [lastStop, openSurah, onNotify])

  const handleCopyAyah = (ayah: QuranAyah) => {
    if (!activeSurah) return
    const txt = `﴿${ayah.text}﴾\n[${activeSurah.meta.name}: ${ayah.numberInSurah}]`
    void navigator.clipboard.writeText(txt).then(() => {
      setCopiedId(ayah.number)
      onNotify('نُسخت الآية إلى الحافظة', 'success')
      window.setTimeout(() => setCopiedId(null), 1600)
    })
  }

  const handleCreateOrUpdateKhatmah = async (days: number) => {
    const cleanDays = Math.max(1, Math.min(365, Math.round(days)))
    const plan: KhatmahPlan = {
      id: 'default',
      targetDays: cleanDays,
      startDateKey: khatmahPlan?.startDateKey ?? getLocalDateKey(),
      startPage: khatmahPlan?.startPage ?? 1,
      totalPagesCompleted: khatmahPlan?.totalPagesCompleted ?? 0,
      updatedAt: Date.now(),
    }
    await saveKhatmahPlan(plan)
    setKhatmahPlan(plan)
    setKhatmahDaysInput(cleanDays)
    setKhatmahEditorOpen(false)
    onNotify(`ضُبطت خطة الختمة على ${cleanDays} يوماً — وردك اليومي ${Math.ceil(604 / cleanDays)} صفحة`, 'success')
  }

  const handleLogKhatmahPages = async (delta: number) => {
    if (!khatmahPlan) return
    const nextPages = Math.max(0, Math.min(604, khatmahPlan.totalPagesCompleted + delta))
    const actualDelta = nextPages - khatmahPlan.totalPagesCompleted
    const updated: KhatmahPlan = { ...khatmahPlan, totalPagesCompleted: nextPages, updatedAt: Date.now() }
    await saveKhatmahPlan(updated)
    setKhatmahPlan(updated)
    if (actualDelta > 0) {
      void logManualQuranProgress(actualDelta * 10, actualDelta)
      onNotify(
        nextPages >= 604
          ? 'مبارك لك إتمام الختمة! تقبّل الله منك'
          : `أُضيف ${actualDelta} صفحة إلى تقدم الختمة`,
        'success'
      )
    }
  }

  const handleSaveReflectionSubmit = async () => {
    if (!activeSurah || !selectedAyah || !reflectionNote.trim()) return
    setSavingReflection(true)
    try {
      const ayahText = stripLeadingBismillah(activeSurah.surahNumber, selectedAyah.numberInSurah, selectedAyah.text)
      await onSaveReflection({
        bookId: 'quran-mushaf',
        bookTitle: 'خواطر تدبر القرآن الكريم',
        bookAuthor: `${activeSurah.meta.name} · آية ${toArabicDigits(selectedAyah.numberInSurah)}`,
        chapterTitle: `${activeSurah.meta.name} (ص ${selectedAyah.page})`,
        blockId: `quran-${activeSurah.surahNumber}-${selectedAyah.numberInSurah}`,
        blockIndex: selectedAyah.number,
        startOffset: 0,
        endOffset: ayahText.length,
        quote: `﴿${ayahText}﴾`,
        note: reflectionNote.trim(),
        color: 'emerald',
      })
      setReflectionNote('')
      setReflectionOpen(false)
      onNotify('حُفظت خاطرة التدبر في دفتر الخلاصات', 'success')
    } finally {
      setSavingReflection(false)
    }
  }

  const dailyKhatmahPages = khatmahPlan ? Math.ceil(604 / khatmahPlan.targetDays) : Math.ceil(604 / khatmahDaysInput)
  const dailyKhatmahAyahs = khatmahPlan ? Math.ceil(6236 / khatmahPlan.targetDays) : Math.ceil(6236 / khatmahDaysInput)
  const khatmahPct = khatmahPlan ? Math.min(100, Math.round((khatmahPlan.totalPagesCompleted / 604) * 100)) : 0

  const filteredSurahs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const normalize = (s: string) =>
      s.replace(/[\u064B-\u065F\u0670]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه')
    const normQ = normalize(q)
    return surahs.filter((s) => {
      if (revFilter !== 'all' && s.revelationType !== revFilter) return false
      if (!q) return true
      return (
        normalize(s.name).includes(normQ) ||
        s.englishName.toLowerCase().includes(q) ||
        String(s.number) === q
      )
    })
  }, [surahs, searchQuery, revFilter])

  // Open target surah/ayah when navigated from Global Search or AI Assistant
  useEffect(() => {
    if (!initialSurahNumber) return
    void openSurah(initialSurahNumber, initialAyahNumber ?? undefined)
    onClearInitialTarget?.()
  }, [initialSurahNumber, initialAyahNumber, openSurah, onClearInitialTarget])

  // Open directly inside Advanced Hifz Mode when launched from top navbar / promo banner
  useEffect(() => {
    if (!initialOpenHifz) return
    onClearInitialHifz?.()
    if (activeSurah) {
      const start = 1
      const end = Math.min(activeSurah.ayahs.length, activeSurah.ayahs.length <= 10 ? activeSurah.ayahs.length : 5)
      setHifzRange({ from: start, to: end })
      setReadingLayout('hifz')
      setSelectedAyah(null)
      setCustomizeOpen(false)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    void getSettingValue<number>(LAST_SURAH_KEY, 1).then((lastNum) => {
      const safeNum = lastNum >= 1 && lastNum <= 114 ? lastNum : 1
      void openSurah(safeNum, undefined, { from: 1, to: safeNum === 1 ? 7 : 5 })
    })
  }, [initialOpenHifz, onClearInitialHifz, activeSurah, openSurah])

  // Render ayah text with optional colored words (لفظ الجلالة + custom user word/root)
  const renderStyledAyahText = useCallback(
    (rawText: string) => {
      const targets: Array<{ query: string; color: string; isAllah?: boolean }> = []
      if (mushafPrefs.colorAllah) {
        targets.push({ query: 'الله', color: mushafPrefs.allahColor, isAllah: true })
      }
      if (normalizeArabic(mushafPrefs.customWord).length >= 2) {
        targets.push({ query: mushafPrefs.customWord, color: mushafPrefs.customWordColor })
      }
      if (targets.length === 0) return rawText
      const segments = buildArabicHighlightSegments(rawText, targets)
      return segments.map((seg, i) =>
        seg.color ? (
          <span
            key={i}
            style={{
              color: seg.color,
              fontWeight: 600,
              textShadow: `0 0 18px ${seg.color}28`,
            }}
          >
            {seg.text}
          </span>
        ) : (
          <React.Fragment key={i}>{seg.text}</React.Fragment>
        )
      )
    },
    [mushafPrefs.colorAllah, mushafPrefs.allahColor, mushafPrefs.customWord, mushafPrefs.customWordColor]
  )

  // Live count of custom word & Allah occurrences inside current surah
  const wordColorStats = useMemo(() => {
    if (!activeSurah) return { allah: 0, custom: 0 }
    let allah = 0
    let custom = 0
    const customNorm = normalizeArabic(mushafPrefs.customWord)
    for (const a of activeSurah.ayahs) {
      const clean = stripLeadingBismillah(activeSurah.surahNumber, a.numberInSurah, a.text)
      if (mushafPrefs.colorAllah) {
        const segs = buildArabicHighlightSegments(clean, [{ query: 'الله', color: '#000', isAllah: true }])
        allah += segs.filter((s) => s.color).length
      }
      if (customNorm.length >= 2) {
        const segs = buildArabicHighlightSegments(clean, [{ query: customNorm, color: '#000' }])
        custom += segs.filter((s) => s.color).length
      }
    }
    return { allah, custom }
  }, [activeSurah, mushafPrefs.colorAllah, mushafPrefs.customWord])

  return (
    <div
      className="space-y-6 md:pb-28 animate-fade-in-up"
      style={{
        paddingBottom: hasActiveTrack
          ? 'calc(8.5rem + env(safe-area-inset-bottom, 0px))'
          : 'calc(2.5rem + env(safe-area-inset-bottom, 0px))',
      }}
    >
      {/* =========================================================
          SURAH INDEX VIEW
         ========================================================= */}
      {!activeSurah ? (
        <>
          <section className="hero-ambient-glow">
            <div className="surface-card rounded-[26px] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--accent-primary-text)' }}>
                  <BookOpen className="w-4 h-4" />
                  <span>المصحف الشريف · بالرسم العثماني الأصيل</span>
                </div>
                <h1 className="font-reading text-3xl sm:text-4xl font-bold" style={{ color: 'var(--text-primary)' }}>
                  القرآن الكريم كاملاً
                </h1>
                <p className="text-xs sm:text-sm max-w-2xl leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  فهرس الـ 114 سورة مع التفسير الميسّر والتلاوة الصوتية لثلاثة قرّاء وتخزين محلي ذكي (IndexedDB) يفتح السور فوراً وحتى دون إنترنت.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl text-xs"
                  style={{
                    backgroundColor: 'var(--bg-sunken)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <WifiOff className="w-3.5 h-3.5" style={{ color: 'var(--accent-secondary)' }} />
                  <span>محفوظ محلياً: <strong className="tabular-nums" style={{ color: 'var(--text-primary)' }}>{cachedSet.size}</strong> سورة</span>
                </div>
                {lastStop ? (
                  <button
                    type="button"
                    onClick={jumpToLastStop}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-semibold cursor-pointer transition-all hover:brightness-110"
                    style={{
                      backgroundColor: lastStop.ribbonColor,
                      color: '#FFFFFF',
                      boxShadow: `0 10px 24px -10px ${lastStop.ribbonColor}AA`,
                    }}
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span>العودة لآخر موضع توقف: {lastStop.surahName} · آية {toArabicDigits(lastStop.ayahNumberInSurah)}</span>
                  </button>
                ) : bookmarks.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => void openSurah(bookmarks[0].surahNumber, bookmarks[0].ayahNumberInSurah)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-semibold cursor-pointer transition-all hover:brightness-110"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-primary-ink)',
                    }}
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span>تابع الختمة: {bookmarks[0].surahName}</span>
                  </button>
                ) : null}
              </div>
            </div>
          </section>

          {/* Smart Khatmah Planner Card */}
          <section className="surface-card rounded-[24px] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--accent-primary-soft)',
                    color: 'var(--accent-primary-text)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  <Target className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="font-reading text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                    مخطط الختمة الذكي
                  </h2>
                  <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                    {khatmahPlan
                      ? `خطة ${khatmahPlan.targetDays} يوماً · وردك اليومي: ${dailyKhatmahPages} صفحة (~${dailyKhatmahAyahs} آية)`
                      : 'اختر عدد أيام الختمة لحساب وردك اليومي ومتابعة تقدمك بسهولة'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {khatmahPlan && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleLogKhatmahPages(1)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold cursor-pointer hover:brightness-110"
                      style={{
                        backgroundColor: 'var(--accent-secondary-soft)',
                        color: 'var(--accent-secondary)',
                        border: '1px solid color-mix(in srgb, var(--accent-secondary) 35%, transparent)',
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+1 صفحة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLogKhatmahPages(dailyKhatmahPages)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold cursor-pointer hover:brightness-110"
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        color: 'var(--accent-primary-ink)',
                      }}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>أتممت ورد اليوم</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setKhatmahEditorOpen((v) => !v)}
                  className="px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-sunken)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {khatmahPlan ? 'تعديل المدة' : 'ابدأ خطة ختمة'}
                </button>
              </div>
            </div>

            {khatmahPlan && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  <span>التقدم الإجمالي في الختمة</span>
                  <span className="tabular-nums font-semibold" style={{ color: 'var(--accent-primary-text)' }}>
                    {khatmahPlan.totalPagesCompleted} / 604 صفحة ({khatmahPct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--track-subtle)' }}>
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${khatmahPct}%`,
                      background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))',
                    }}
                  />
                </div>
              </div>
            )}

            {(khatmahEditorOpen || !khatmahPlan) && (
              <div
                className="rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  {[10, 15, 30, 60].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setKhatmahDaysInput(d)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all"
                      style={{
                        backgroundColor: khatmahDaysInput === d ? 'var(--accent-primary-soft)' : 'var(--bg-elevated)',
                        color: khatmahDaysInput === d ? 'var(--accent-primary-text)' : 'var(--text-secondary)',
                        border: khatmahDaysInput === d ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                      }}
                    >
                      {d} يوماً
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={khatmahDaysInput}
                    onChange={(e) => setKhatmahDaysInput(Math.max(1, Math.min(365, Number(e.target.value) || 30)))}
                    className="w-20 px-2.5 py-1.5 rounded-xl text-xs text-center tabular-nums outline-none"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                    aria-label="عدد أيام الختمة"
                  />
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    الورد: <strong style={{ color: 'var(--accent-primary-text)' }}>{Math.ceil(604 / khatmahDaysInput)}</strong> صفحة / يوم (~{Math.ceil(6236 / khatmahDaysInput)} آية)
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCreateOrUpdateKhatmah(khatmahDaysInput)}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer hover:brightness-110"
                    style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                  >
                    حفظ الخطة
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Today's Spaced Repetition Review List (مراجعة اليوم) */}
          {hifzReviews.length > 0 && (() => {
            const now = Date.now()
            const dueOrWeak = hifzReviews.filter(
              (r) => r.rating === 'hard' || r.rating === 'review' || r.nextReviewAt <= now + 24 * 60 * 60 * 1000
            )
            const displayList = (dueOrWeak.length > 0 ? dueOrWeak : hifzReviews).slice(0, 6)
            return (
              <section className="surface-card rounded-[24px] p-5 sm:p-6 space-y-3.5" style={{ border: '1px solid var(--border-strong)' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--accent-secondary-soft)',
                        color: 'var(--accent-secondary)',
                        border: '1px solid color-mix(in srgb, var(--accent-secondary) 38%, transparent)',
                      }}
                    >
                      <Brain className="w-4.5 h-4.5" />
                    </span>
                    <div>
                      <h2 className="text-sm sm:text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                        مراجعة اليوم · الحفظ المتباعد
                      </h2>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        الأجزاء الأضعف والمستحقة للمراجعة مرتبة تلقائياً من سجل IndexedDB المحلي
                      </p>
                    </div>
                  </div>
                  <span
                    className="px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums"
                    style={{
                      backgroundColor: 'var(--accent-primary-soft)',
                      color: 'var(--accent-primary-text)',
                    }}
                  >
                    {toArabicDigits(dueOrWeak.length > 0 ? dueOrWeak.length : hifzReviews.length)} مقطع
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {displayList.map((item) => {
                    const isHard = item.rating === 'hard'
                    const isReview = item.rating === 'review'
                    const badgeStyle = isHard
                      ? { bg: 'var(--badge-danger-bg)', color: 'var(--badge-danger-ink)', border: 'var(--badge-danger-border)', label: 'صعب' }
                      : isReview
                        ? { bg: 'var(--accent-primary-soft)', color: 'var(--accent-primary-text)', border: 'var(--border-strong)', label: 'يحتاج مراجعة' }
                        : { bg: 'var(--accent-secondary-soft)', color: 'var(--accent-secondary)', border: 'color-mix(in srgb, var(--accent-secondary) 40%, transparent)', label: 'متقن' }
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl p-3 flex items-center justify-between gap-2 transition-all hover:border-[var(--border-strong)]"
                        style={{
                          backgroundColor: 'var(--bg-sunken)',
                          border: `1px solid ${badgeStyle.border}`,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (onOpenStandaloneHifz) {
                              onOpenStandaloneHifz({
                                surahNumber: item.surahNumber,
                                fromAyah: item.fromAyah,
                                toAyah: item.toAyah,
                              })
                            } else {
                              void openSurah(item.surahNumber, item.fromAyah, { from: item.fromAyah, to: item.toAyah })
                            }
                          }}
                          className="flex-1 min-w-0 text-right cursor-pointer space-y-1"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-quran text-lg font-normal truncate" style={{ color: 'var(--text-primary)' }}>
                              {item.surahName}
                            </span>
                            <span
                              className="px-2 py-0.5 rounded-full text-[9.5px] font-bold shrink-0"
                              style={{ backgroundColor: badgeStyle.bg, color: badgeStyle.color }}
                            >
                              {badgeStyle.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                            <RotateCcw className="w-3 h-3" />
                            <span>
                              الآيات {toArabicDigits(item.fromAyah)}–{toArabicDigits(item.toAyah)}
                            </span>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void deleteHifzReview(item.id)
                          }}
                          className="p-1.5 rounded-lg cursor-pointer opacity-50 hover:opacity-100"
                          style={{ color: 'var(--badge-danger-ink)' }}
                          aria-label="حذف من قائمة المراجعة"
                          title="إزالة من قائمة المراجعة"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              </section>
            )
          })()}

          {/* Search & Tabs Bar */}
          <section className="surface-glass rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl" style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}>
                <button
                  type="button"
                  onClick={() => setTab('surahs')}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all"
                  style={{
                    backgroundColor: tab === 'surahs' ? 'var(--accent-primary-soft)' : 'transparent',
                    color: tab === 'surahs' ? 'var(--accent-primary-text)' : 'var(--text-muted)',
                  }}
                >
                  فهرس السور (114)
                </button>
                <button
                  type="button"
                  onClick={() => setTab('bookmarks')}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all"
                  style={{
                    backgroundColor: tab === 'bookmarks' ? 'var(--accent-primary-soft)' : 'transparent',
                    color: tab === 'bookmarks' ? 'var(--accent-primary-text)' : 'var(--text-muted)',
                  }}
                >
                  علامات الختمة ({bookmarks.length})
                </button>
              </div>

              {tab === 'surahs' && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl" style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}>
                    {(
                      [
                        { id: 'surah', label: 'بحث بالسورة' },
                        { id: 'verse', label: 'بحث في الآيات' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSearchMode(m.id)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-all"
                        style={{
                          backgroundColor: searchMode === m.id ? 'var(--bg-elevated-2)' : 'transparent',
                          color: searchMode === m.id ? 'var(--text-primary)' : 'var(--text-muted)',
                        }}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {searchMode === 'surah' && (
                    <div className="inline-flex items-center gap-1 p-1 rounded-xl" style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}>
                      {(
                        [
                          { id: 'all', label: 'الكل' },
                          { id: 'Meccan', label: 'مكية' },
                          { id: 'Medinan', label: 'مدنية' },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setRevFilter(f.id)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-all"
                          style={{
                            backgroundColor: revFilter === f.id ? 'var(--accent-secondary-soft)' : 'transparent',
                            color: revFilter === f.id ? 'var(--accent-secondary)' : 'var(--text-muted)',
                          }}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {tab === 'surahs' && (
              <div className="relative">
                <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    searchMode === 'surah'
                      ? 'ابحث باسم السورة أو رقمها (مثال: الكهف، يس، 36)...'
                      : 'ابحث بكلمة داخل آيات القرآن الكريم (مثال: الرحمة، الصبر، النور)...'
                  }
                  className="w-full pr-10 pl-9 py-2.5 rounded-xl text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg-sunken)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute left-3 top-1/2 -translate-y-1/2 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    aria-label="مسح البحث"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Loading / Error / Content */}
          {loadingIndex ? (
            <div className="surface-card rounded-2xl p-12 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-7 h-7 animate-spin" style={{ color: 'var(--accent-primary-text)' }} />
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>جارٍ تجهيز فهرس المصحف الشريف...</p>
            </div>
          ) : indexError ? (
            <div className="surface-card rounded-2xl p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-[#EE96A1]">{indexError}</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
              >
                إعادة المحاولة
              </button>
            </div>
          ) : tab === 'bookmarks' ? (
            bookmarks.length === 0 ? (
              <div className="surface-card rounded-2xl p-12 text-center space-y-2">
                <Bookmark className="w-8 h-8 mx-auto opacity-40" style={{ color: 'var(--accent-primary-text)' }} />
                <p className="text-sm font-semibold">لا توجد علامات مرجعية بعد</p>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>افتح أي سورة واضغط على الآية لحفظ علامة متابعة الختمة.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="surface-card rounded-2xl p-4 flex items-start justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => void openSurah(bm.surahNumber, bm.ayahNumberInSurah)}
                      className="text-right flex-1 min-w-0 cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--accent-primary-text)' }}>
                        <span>{bm.surahName}</span>
                        <span className="opacity-40">·</span>
                        <span>آية {toArabicDigits(bm.ayahNumberInSurah)}</span>
                        <span className="opacity-40">·</span>
                        <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>ص {bm.page}</span>
                      </div>
                      <p className="font-quran text-lg leading-relaxed truncate" style={{ color: 'var(--text-primary)' }}>
                        {bm.textPreview}...
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void deleteQuranBookmark(bm.id).then(() => {
                          setBookmarks((prev) => prev.filter((x) => x.id !== bm.id))
                        })
                      }}
                      className="p-2 rounded-lg cursor-pointer opacity-60 hover:opacity-100"
                      style={{ color: '#EE96A1' }}
                      aria-label="حذف العلامة"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )
          ) : searchMode === 'verse' && searchQuery.trim().length >= 2 ? (
            <div className="space-y-3">
              {searchingVerses ? (
                <div className="surface-card rounded-2xl p-10 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                  <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent-primary-text)' }} />
                  <span>جارٍ البحث في آيات القرآن الكريم...</span>
                </div>
              ) : verseHits.length === 0 ? (
                <div className="surface-card rounded-2xl p-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  لم نجد نتائج مطابقة لـ «{searchQuery}»
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5">
                  <div className="text-xs px-1" style={{ color: 'var(--text-muted)' }}>
                    نتائج البحث ({verseHits.length}) {verseHits[0]?.source === 'offline' ? '· من السور المحفوظة محلياً' : ''}
                  </div>
                  {verseHits.map((hit) => (
                    <button
                      key={`${hit.surahNumber}-${hit.ayahNumberInSurah}`}
                      type="button"
                      onClick={() => void openSurah(hit.surahNumber, hit.ayahNumberInSurah)}
                      className="surface-card rounded-2xl p-4 text-right cursor-pointer transition-all hover:border-[var(--border-strong)] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold" style={{ color: 'var(--accent-primary-text)' }}>
                        <span>{hit.surahName}</span>
                        <span>الآية {toArabicDigits(hit.ayahNumberInSurah)}</span>
                      </div>
                      <p className="font-quran text-xl leading-[2.0]" style={{ color: 'var(--text-primary)' }}>
                        {hit.text}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredSurahs.map((s) => {
                const isCached = cachedSet.has(s.number)
                return (
                  <button
                    key={s.number}
                    type="button"
                    onClick={() => void openSurah(s.number)}
                    className="group surface-glass rounded-2xl p-4 flex items-center gap-3.5 text-right cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--border-strong)]"
                  >
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 font-bold text-sm tabular-nums transition-colors"
                      style={{
                        background: 'radial-gradient(circle, rgba(212,175,55,0.16), rgba(212,175,55,0.03))',
                        border: '1px solid rgba(212,175,55,0.34)',
                        color: 'var(--accent-primary-text)',
                      }}
                    >
                      {s.number}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-quran text-xl font-normal truncate" style={{ color: 'var(--text-primary)' }}>
                          {s.name}
                        </span>
                        {isCached && (
                          <span
                            title="محفوظة محلياً للعمل دون إنترنت"
                            className="w-2 h-2 rounded-full shrink-0 bg-[#3BA385] shadow-[0_0_8px_#3BA385]"
                          />
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        <span>{s.revelationType === 'Meccan' ? 'مكية' : 'مدنية'}</span>
                        <span className="opacity-40">·</span>
                        <span className="tabular-nums">{s.numberOfAyahs} آية</span>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </>
      ) : (
        /* =========================================================
           ACTIVE SURAH READING VIEW
           ========================================================= */
        <div className="space-y-4">
          {/* Subtle Floating Restore Pill when in Immersive Reading Mode */}
          {immersiveMode && (
            <button
              type="button"
              onClick={() => setImmersiveMode(false)}
              className="fixed top-3 left-3 z-40 inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[11px] font-semibold cursor-pointer surface-glass animate-fade-in-up"
              style={{
                color: 'var(--accent-primary-text)',
                border: '1px solid var(--border-strong)',
                boxShadow: 'var(--shadow-float)',
              }}
              aria-label="إظهار أدوات القراءة"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>إظهار الأدوات</span>
            </button>
          )}

          {/* Top Reader Control Strip (auto-hidden in immersive reading mode) */}
          {!immersiveMode && (
          <div className="relative md:sticky md:top-[70px] z-20 surface-glass rounded-2xl px-3 sm:px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2" style={{ boxShadow: 'var(--shadow-float)' }}>
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setImmersiveMode(false)
                  setActiveSurah(null)
                }}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer hover:brightness-110 shrink-0"
                style={{
                  backgroundColor: 'var(--bg-elevated-2)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>الفهرس</span>
              </button>
              <div className="text-right pr-1 min-w-0">
                <div className="font-quran text-lg leading-tight truncate" style={{ color: 'var(--text-primary)' }}>
                  {activeSurah.meta.name}
                </div>
                <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {activeSurah.meta.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} · {activeSurah.meta.numberOfAyahs} آية
                  {readingLayout === 'book' && currentBookPage && ` · ص ${toArabicDigits(currentBookPage.page)}`}
                  {loadedFromCache && ' · محلياً'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Quick Jump to Last Stop Ribbon */}
              {lastStop && !(readingLayout === 'book' && currentBookPage && lastStop.surahNumber === activeSurah.surahNumber && lastStop.page === currentBookPage.page) && (
                <button
                  type="button"
                  onClick={jumpToLastStop}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer hover:brightness-110"
                  style={{
                    backgroundColor: `${lastStop.ribbonColor}22`,
                    color: lastStop.ribbonColor,
                    border: `1px solid ${lastStop.ribbonColor}66`,
                  }}
                  title={`العودة لآخر موضع توقف: ${lastStop.surahName} آية ${lastStop.ayahNumberInSurah}`}
                >
                  <BookmarkCheck className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">آخر توقف</span>
                </button>
              )}

              {/* Play / Pause / Stop Full Surah */}
              {playingSurah?.surahNumber === activeSurah.surahNumber ? (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer hover:brightness-110 transition-all"
                    style={{
                      backgroundColor: isPlaying ? 'var(--accent-primary)' : 'var(--accent-secondary)',
                      color: isPlaying ? 'var(--accent-primary-ink)' : '#FFFFFF',
                    }}
                    aria-label={isPlaying ? 'إيقاف مؤقت للتلاوة' : 'متابعة التلاوة'}
                  >
                    {audioLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isPlaying ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    )}
                    <span>{isPlaying ? 'إيقاف مؤقت' : 'متابعة'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={stopAndClose}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer hover:brightness-110 transition-all"
                    style={{
                      backgroundColor: 'var(--badge-danger-bg)',
                      color: 'var(--badge-danger-ink)',
                      border: '1px solid var(--badge-danger-border)',
                    }}
                    aria-label="إيقاف التلاوة وإغلاق المشغّل"
                    title="إيقاف كامل وإغلاق المشغّل"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span className="hidden sm:inline">إيقاف</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => playAyahAtIndex(activeSurah, 0)}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer hover:brightness-110"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary-ink)',
                  }}
                >
                  <Headphones className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">تلاوة السورة</span>
                </button>
              )}

              {/* Quick Shortcut to Quran Video Clipper for active Surah / page */}
              <button
                type="button"
                onClick={() => {
                  const pageAyahs =
                    readingLayout === 'book' && currentBookPage && currentBookPage.ayahs.length > 0
                      ? currentBookPage.ayahs
                      : null
                  const fromNum = pageAyahs ? pageAyahs[0].numberInSurah : 1
                  const toNum = pageAyahs
                    ? pageAyahs[pageAyahs.length - 1].numberInSurah
                    : Math.min(7, activeSurah.meta.numberOfAyahs)
                  onOpenStudio({
                    quote: '',
                    bookTitle: activeSurah.meta.name,
                    author: `القرآن الكريم`,
                    initialMode: 'video',
                    surahNumber: activeSurah.surahNumber,
                    fromAyah: fromNum,
                    toAyah: toNum,
                    reciter,
                  })
                }}
                title="إنشاء فيديو للآيات بصوت القارئ"
                aria-label="فيديو الآيات"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer hover:brightness-110 transition-all"
                style={{
                  backgroundColor: 'var(--accent-secondary-soft)',
                  color: 'var(--accent-secondary)',
                  border: '1px solid color-mix(in srgb, var(--accent-secondary) 38%, transparent)',
                }}
              >
                <Film className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">فيديو</span>
              </button>

              {/* Selective Offline Download Button (Text + Audio of this Surah ONLY) */}
              <DownloadSurahButton
                surahNumber={activeSurah.surahNumber}
                surahName={activeSurah.meta.name}
                ayahCount={activeSurah.ayahs.length}
                reciter={reciter}
                compact
                onDownloaded={(num) => setCachedSet((prev) => new Set(prev).add(num))}
                onNotify={onNotify}
              />

              {/* 4-Mode Layout Switcher: Book / Continuous / List / Hifz */}
              <div
                className="inline-flex items-center p-0.5 rounded-xl"
                style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
              >
                {(
                  [
                    { id: 'book', label: 'صفحات', icon: BookOpenText },
                    { id: 'mushaf', label: 'متصل', icon: BookOpen },
                    { id: 'list', label: 'آيات', icon: AlignJustify },
                    { id: 'hifz', label: 'وضع الحفظ', icon: Brain },
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon
                  const active = readingLayout === mode.id
                  const isHifz = mode.id === 'hifz'
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        if (isHifz) {
                          const fromNum =
                            readingLayout === 'book' && currentBookPage && currentBookPage.ayahs.length > 0
                              ? currentBookPage.ayahs[0].numberInSurah
                              : 1
                          const toNum =
                            readingLayout === 'book' && currentBookPage && currentBookPage.ayahs.length > 0
                              ? currentBookPage.ayahs[currentBookPage.ayahs.length - 1].numberInSurah
                              : Math.min(activeSurah.ayahs.length, activeSurah.ayahs.length <= 10 ? activeSurah.ayahs.length : 5)
                          if (onOpenStandaloneHifz) {
                            onOpenStandaloneHifz({
                              surahNumber: activeSurah.surahNumber,
                              fromAyah: fromNum,
                              toAyah: toNum,
                            })
                            return
                          }
                          setHifzRange({ from: fromNum, to: toNum })
                        }
                        changeReadingLayout(mode.id)
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-semibold cursor-pointer transition-all"
                      style={{
                        backgroundColor: active
                          ? isHifz
                            ? 'var(--accent-secondary-soft)'
                            : 'var(--accent-primary-soft)'
                          : 'transparent',
                        color: active
                          ? isHifz
                            ? 'var(--accent-secondary)'
                            : 'var(--accent-primary)'
                          : isHifz
                            ? 'var(--accent-secondary)'
                            : 'var(--text-muted)',
                      }}
                      title={mode.label}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className={isHifz ? 'inline' : 'hidden sm:inline'}>{mode.label}</span>
                    </button>
                  )
                })}
              </div>

              {/* Font Size Controls */}
              <div className="inline-flex items-center rounded-xl overflow-hidden" style={{ border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-sunken)' }}>
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.max(20, fontSize - 2)
                    setFontSize(next)
                    void setSettingValue(FONT_SIZE_KEY, next)
                  }}
                  className="px-2 py-1 text-xs font-bold cursor-pointer hover:opacity-80"
                  aria-label="تصغير الخط"
                >
                  −
                </button>
                <span className="text-[10.5px] px-1 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {fontSize}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.min(48, fontSize + 2)
                    setFontSize(next)
                    void setSettingValue(FONT_SIZE_KEY, next)
                  }}
                  className="px-2 py-1 text-xs font-bold cursor-pointer hover:opacity-80"
                  aria-label="تكبير الخط"
                >
                  +
                </button>
              </div>

              {/* Quick Ivory / Celestial Night Reading Toggle */}
              <button
                type="button"
                onClick={() => updateMushafPrefs({ bgId: activeMushafTheme.isDark ? 'default' : 'black' })}
                title={activeMushafTheme.isDark ? 'التبديل لصفحة المصحف العاجية (#FFF9EC)' : 'التبديل للقراءة الليلية (#0B122B)'}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[10.5px] font-semibold cursor-pointer hover:brightness-110 transition-all"
                style={{
                  backgroundColor: activeMushafTheme.isDark ? 'rgba(229, 193, 88, 0.18)' : 'rgba(28, 59, 112, 0.85)',
                  color: activeMushafTheme.isDark ? '#E5C158' : '#FFF9EC',
                  border: activeMushafTheme.isDark ? '1px solid rgba(229, 193, 88, 0.45)' : '1px solid #295A96',
                }}
              >
                <span>{activeMushafTheme.isDark ? 'عاجي' : 'ليلي'}</span>
              </button>

              {/* Immersive Reading Mode Toggle */}
              <button
                type="button"
                onClick={() => {
                  setCustomizeOpen(false)
                  setImmersiveMode(true)
                }}
                title="وضع القراءة الهادئة (إخفاء الأشرطة)"
                aria-label="وضع القراءة الهادئة"
                className="p-2 rounded-xl cursor-pointer transition-all hover:brightness-110"
                style={{
                  backgroundColor: 'var(--bg-elevated-2)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <EyeOff className="w-3.5 h-3.5" />
              </button>

              {/* Luxury Mushaf Customization Toggle */}
              <button
                type="button"
                onClick={() => setCustomizeOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer transition-all"
                style={{
                  backgroundColor: customizeOpen ? 'var(--accent-primary-soft)' : 'var(--bg-elevated-2)',
                  color: customizeOpen ? 'var(--accent-primary-text)' : 'var(--text-primary)',
                  border: customizeOpen ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                }}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">تخصيص</span>
              </button>
            </div>
          </div>
          )}

          {/* Luxury Mushaf Customization Panel */}
          {customizeOpen && (
            <section
              className="surface-card rounded-[24px] p-5 sm:p-6 max-w-4xl mx-auto space-y-5 animate-fade-in-up"
              style={{ border: '1px solid var(--border-strong)' }}
            >
              <div className="flex items-center justify-between gap-3 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center gap-2">
                  <Palette className="w-4 h-4" style={{ color: 'var(--accent-primary-text)' }} />
                  <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    تخصيص قراءة المصحف الشريف
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setCustomizeOpen(false)}
                  className="p-1.5 rounded-lg cursor-pointer hover:brightness-110"
                  style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-muted)' }}
                  aria-label="إغلاق لوحة التخصيص"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 1. Background Color Swatches */}
              <div className="space-y-2.5">
                <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  لون خلفية صفحة المصحف
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                  {MUSHAF_BG_THEMES.map((t) => {
                    const active = mushafPrefs.bgId === t.id
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => updateMushafPrefs({ bgId: t.id })}
                        className="p-2 rounded-xl flex flex-col items-center gap-1.5 cursor-pointer transition-all"
                        style={{
                          backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                          border: active ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                        }}
                      >
                        <span
                          className="w-full h-7 rounded-lg border"
                          style={{ background: t.swatch, borderColor: 'rgba(128,128,128,0.28)' }}
                        />
                        <span className="text-[10.5px] font-medium truncate" style={{ color: active ? 'var(--accent-primary-text)' : 'var(--text-secondary)' }}>
                          {t.label}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* 2. Word Coloring (Lafz al-Jalalah + Custom Word/Root) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div
                  className="rounded-2xl p-4 space-y-3"
                  style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
                >
                  <button
                    type="button"
                    onClick={() => updateMushafPrefs({ colorAllah: !mushafPrefs.colorAllah })}
                    className="w-full flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="text-right">
                      <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                        تلوين لفظ الجلالة (الله)
                      </div>
                      <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                        {mushafPrefs.colorAllah && activeSurah
                          ? `يظهر ${wordColorStats.allah} مرة في هذه السورة`
                          : 'كما في المصاحف الملوّنة للتدبر'}
                      </div>
                    </div>
                    <span
                      className="w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0"
                      style={{
                        backgroundColor: mushafPrefs.colorAllah ? 'var(--accent-primary)' : 'var(--bg-elevated-2)',
                        justifyContent: mushafPrefs.colorAllah ? 'flex-start' : 'flex-end',
                      }}
                    >
                      <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
                    </span>
                  </button>

                  {mushafPrefs.colorAllah && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {ALLAH_COLOR_OPTIONS.map((c) => {
                        const active = mushafPrefs.allahColor === c.hex
                        return (
                          <button
                            key={c.hex}
                            type="button"
                            onClick={() => updateMushafPrefs({ allahColor: c.hex })}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-medium cursor-pointer transition-all"
                            style={{
                              backgroundColor: active ? `${c.hex}22` : 'var(--bg-elevated)',
                              color: active ? c.hex : 'var(--text-secondary)',
                              border: active ? `1.5px solid ${c.hex}` : '1px solid var(--border-subtle)',
                            }}
                          >
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.hex }} />
                            <span>{c.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>

                <div
                  className="rounded-2xl p-4 space-y-2.5"
                  style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                      تلوين كلمة أو جذر للتدبر
                    </label>
                    {normalizeArabic(mushafPrefs.customWord).length >= 2 && (
                      <span className="text-[10.5px] font-semibold tabular-nums" style={{ color: mushafPrefs.customWordColor }}>
                        {wordColorStats.custom} مواضع
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={mushafPrefs.customWord}
                      onChange={(e) => updateMushafPrefs({ customWord: e.target.value })}
                      placeholder="مثال: الرحمة، الصبر، النور، القلب..."
                      className="flex-1 px-3 py-1.5 rounded-xl text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    />
                    {mushafPrefs.customWord && (
                      <button
                        type="button"
                        onClick={() => updateMushafPrefs({ customWord: '' })}
                        className="p-1.5 rounded-lg cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                        aria-label="مسح الكلمة"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {CUSTOM_WORD_COLOR_OPTIONS.map((c) => {
                      const active = mushafPrefs.customWordColor === c.hex
                      return (
                        <button
                          key={c.hex}
                          type="button"
                          onClick={() => updateMushafPrefs({ customWordColor: c.hex })}
                          title={c.label}
                          className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                            active ? 'scale-110 ring-2 ring-white/80' : 'opacity-65 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      )
                    })}
                  </div>
                </div>
              </div>

              {/* 3. Font Size, Line Height & Display Mode */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span style={{ color: 'var(--text-secondary)' }}>حجم الخط</span>
                    <span className="font-bold tabular-nums" style={{ color: 'var(--accent-primary-text)' }}>{fontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={48}
                    step={2}
                    value={fontSize}
                    onChange={(e) => {
                      const next = Number(e.target.value)
                      setFontSize(next)
                      void setSettingValue(FONT_SIZE_KEY, next)
                    }}
                    className="mishkah-slider w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span style={{ color: 'var(--text-secondary)' }}>تباعد الأسطر</span>
                    <span className="font-bold tabular-nums" style={{ color: 'var(--accent-primary-text)' }}>{mushafPrefs.lineHeight.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={1.7}
                    max={3.1}
                    step={0.05}
                    value={mushafPrefs.lineHeight}
                    onChange={(e) => updateMushafPrefs({ lineHeight: Number(e.target.value) })}
                    className="mishkah-slider w-full"
                  />
                </div>

                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl" style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}>
                  <button
                    type="button"
                    onClick={() => changeReadingLayout('book')}
                    className="py-1.5 rounded-lg text-[10.5px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor: readingLayout === 'book' ? 'var(--accent-primary-soft)' : 'transparent',
                      color: readingLayout === 'book' ? 'var(--accent-primary-text)' : 'var(--text-muted)',
                    }}
                  >
                    صفحات
                  </button>
                  <button
                    type="button"
                    onClick={() => changeReadingLayout('mushaf')}
                    className="py-1.5 rounded-lg text-[10.5px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor: readingLayout === 'mushaf' ? 'var(--accent-primary-soft)' : 'transparent',
                      color: readingLayout === 'mushaf' ? 'var(--accent-primary-text)' : 'var(--text-muted)',
                    }}
                  >
                    متصلة
                  </button>
                  <button
                    type="button"
                    onClick={() => changeReadingLayout('list')}
                    className="py-1.5 rounded-lg text-[10.5px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor: readingLayout === 'list' ? 'var(--accent-primary-soft)' : 'transparent',
                      color: readingLayout === 'list' ? 'var(--accent-primary-text)' : 'var(--text-muted)',
                    }}
                  >
                    بطاقات
                  </button>
                </div>
              </div>

              {/* 4. Bookmark Ribbon Color Selector */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  لون شريط فاصل الختمة
                </div>
                <div className="flex items-center gap-2">
                  {RIBBON_COLORS.map((rc) => {
                    const active = ribbonColor === rc.hex
                    return (
                      <button
                        key={rc.hex}
                        type="button"
                        onClick={() => {
                          setRibbonColor(rc.hex)
                          if (lastStop) saveLastStopMarker({ ...lastStop, ribbonColor: rc.hex })
                        }}
                        title={rc.label}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-all ${
                          active ? 'scale-105 ring-2 ring-white/60' : 'opacity-70 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: rc.hex, color: '#FFFFFF' }}
                      >
                        <span>{rc.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </section>
          )}

          {loadingSurah ? (
            <div className="surface-card rounded-3xl p-16 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin" style={{ color: 'var(--accent-primary-text)' }} />
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>جارٍ تحميل آيات السورة وحفظها للقراءة دون إنترنت...</p>
            </div>
          ) : readingLayout === 'hifz' ? (
            <QuranHifzMode
              surah={activeSurah}
              initialFromAyah={hifzRange?.from}
              initialToAyah={hifzRange?.to}
              baseFontSize={fontSize}
              lineHeight={mushafPrefs.lineHeight}
              mushafTheme={{
                bg: 'var(--hifz-card-bg)',
                ink: 'var(--text-primary)',
                border: 'var(--border-subtle)',
                accent: 'var(--gold-start)',
                isDark: true,
              }}
              onNotify={onNotify}
              onDownloaded={(num) => setCachedSet((prev) => new Set(prev).add(num))}
              onSurahLoaded={(data, fromCache) => {
                setActiveSurah(data)
                setLoadedFromCache(fromCache)
                setCachedSet((prev) => new Set(prev).add(data.surahNumber))
                setHifzRange({
                  from: 1,
                  to: data.ayahs.length <= 10 ? data.ayahs.length : Math.min(data.ayahs.length, 5),
                })
                setActiveBookPageIdx(0)
              }}
              onExitHifz={() => changeReadingLayout('book')}
            />
          ) : readingLayout === 'book' && currentBookPage ? (
            /* =========================================================
               REAL BOOK PAGE MODE (صفحات المصحف الشريف الحقيقية)
               Clean RTL 3-column desktop rail (arrows strictly outside text)
               + fixed thumb-friendly mobile bottom bar
               ========================================================= */
            <div className="max-w-[960px] mx-auto pb-28 md:pb-8">
              <div className="flex items-start justify-center gap-3 lg:gap-5">
                {/* Desktop Right Rail (RTL Start): Previous Page — strictly outside Mushaf text */}
                <div className="hidden md:flex sticky top-[42vh] z-10 shrink-0 pt-2">
                  <button
                    type="button"
                    onClick={goToPrevBookPage}
                    disabled={activeBookPageIdx === 0 && activeSurah.surahNumber <= 1}
                    aria-label="الصفحة السابقة"
                    title="الصفحة السابقة"
                    className="w-11 h-24 rounded-2xl flex flex-col items-center justify-center gap-1 cursor-pointer transition-all hover:scale-[1.04] hover:brightness-110 disabled:opacity-20 disabled:cursor-not-allowed surface-glass"
                    style={{ color: 'var(--accent-primary-text)', border: '1px solid var(--border-strong)' }}
                  >
                    <ChevronRight className="w-5 h-5" />
                    <span className="text-[9.5px] font-semibold">السابقة</span>
                  </button>
                </div>

                {/* Ornate Double-Bordered Mushaf Book Page */}
                <article
                  key={`${activeSurah.surahNumber}-${currentBookPage.page}`}
                  onTouchStart={(e) => {
                    const t = e.touches[0]
                    swipeStartRef.current = { x: t.clientX, y: t.clientY }
                  }}
                  onTouchEnd={(e) => {
                    if (!swipeStartRef.current) return
                    const t = e.changedTouches[0]
                    const dx = t.clientX - swipeStartRef.current.x
                    const dy = t.clientY - swipeStartRef.current.y
                    swipeStartRef.current = null
                    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
                      // RTL Arabic book: swipe right flips forward to next page, swipe left flips back
                      if (dx > 0) goToNextBookPage()
                      else goToPrevBookPage()
                    }
                  }}
                  className={`mushaf-page-frame relative flex-1 min-w-0 max-w-3xl rounded-[22px] sm:rounded-[28px] p-2 sm:p-3.5 transition-colors duration-300 ${
                    pageTurnDir === 'next' ? 'page-turn-next' : 'page-turn-prev'
                  }`}
                  style={{
                    background: activeMushafTheme.bg,
                    border: `1.5px solid ${activeMushafTheme.border}`,
                    ['--mushaf-marker-color' as string]: activeMushafTheme.accent,
                    ['--mushaf-marker-bg' as string]: activeMushafTheme.isDark
                      ? 'rgba(229, 193, 88, 0.16)'
                      : 'rgba(154, 109, 27, 0.12)',
                    ['--mushaf-marker-border' as string]: activeMushafTheme.border,
                    boxShadow: activeMushafTheme.isDark
                      ? '0 22px 48px -24px rgba(0, 0, 0, 0.7), inset 0 0 0 1px rgba(184, 215, 255, 0.08)'
                      : '0 24px 52px -20px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(229, 193, 88, 0.25)',
                  }}
                >
                  {/* Visual Colored Silk Ribbon Bookmark hanging from top border */}
                  {(() => {
                    const isPageStopped =
                      lastStop &&
                      lastStop.surahNumber === activeSurah.surahNumber &&
                      lastStop.page === currentBookPage.page
                    const activeRibbonCol = isPageStopped ? lastStop.ribbonColor : ribbonColor
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          const firstAyah = currentBookPage.ayahs[0]
                          if (!firstAyah) return
                          saveLastStopMarker({
                            surahNumber: activeSurah.surahNumber,
                            surahName: activeSurah.meta.name,
                            ayahNumberInSurah: firstAyah.numberInSurah,
                            globalAyahNumber: firstAyah.number,
                            page: currentBookPage.page,
                            ribbonColor: activeRibbonCol,
                            savedAt: Date.now(),
                          })
                          onNotify(`وُضع شريط فاصل الختمة على صفحة ${toArabicDigits(currentBookPage.page)}`, 'success')
                        }}
                        title={isPageStopped ? 'موضع توقفك الحالي' : 'اضغط لوضع شريط الفاصل على هذه الصفحة'}
                        aria-label={isPageStopped ? 'موضع توقفك الحالي' : 'وضع شريط الفاصل على هذه الصفحة'}
                        className="absolute top-0 left-6 sm:left-10 z-20 cursor-pointer transition-all hover:translate-y-0.5 focus:outline-none"
                        style={{
                          width: isPageStopped ? '26px' : '22px',
                          height: isPageStopped ? '54px' : '32px',
                          background: isPageStopped
                            ? `linear-gradient(180deg, ${activeRibbonCol}, ${activeRibbonCol}DD)`
                            : 'rgba(148, 163, 184, 0.25)',
                          clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)',
                          boxShadow: isPageStopped ? `0 8px 18px -4px ${activeRibbonCol}AA` : 'none',
                        }}
                      />
                    )
                  })()}

                  {/* Inner Ornamental Double Frame */}
                  <div
                    className="relative rounded-[16px] sm:rounded-[22px] px-4 sm:px-9 lg:px-12 py-5 sm:py-8 min-h-[58dvh] sm:min-h-[640px] flex flex-col justify-between"
                    style={{
                      border: `1.5px solid ${activeMushafTheme.border}`,
                      boxShadow: 'inset 0 0 28px -18px rgba(0,0,0,0.22)',
                    }}
                  >
                    {/* Delicate corner flourishes */}
                    <span
                      className="pointer-events-none absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2 rounded-tr-md"
                      style={{ borderColor: activeMushafTheme.accent, opacity: 0.65 }}
                    />
                    <span
                      className="pointer-events-none absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2 rounded-tl-md"
                      style={{ borderColor: activeMushafTheme.accent, opacity: 0.65 }}
                    />
                    <span
                      className="pointer-events-none absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2 rounded-br-md"
                      style={{ borderColor: activeMushafTheme.accent, opacity: 0.65 }}
                    />
                    <span
                      className="pointer-events-none absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2 rounded-bl-md"
                      style={{ borderColor: activeMushafTheme.accent, opacity: 0.65 }}
                    />

                    {/* Running Mushaf Header Strip */}
                    <div
                      className="flex items-center justify-between gap-2 pb-3 mb-5 border-b text-[11px] sm:text-xs font-semibold pl-7"
                      style={{ borderColor: activeMushafTheme.border, color: activeMushafTheme.accent }}
                    >
                      <span className="font-quran text-base sm:text-lg font-normal truncate">{activeSurah.meta.name}</span>
                      <span className="opacity-80 shrink-0">الجزء {toArabicDigits(currentBookPage.juz)}</span>
                      <span className="opacity-80 shrink-0 hidden sm:inline">الحزب {toArabicDigits(currentBookPage.hizb)}</span>
                    </div>

                    {/* Surah Banner + Bismillah only on the first page of the surah */}
                    <div className="flex-1 flex flex-col justify-center">
                      {activeBookPageIdx === 0 && (
                        <div className="text-center mb-5 space-y-2.5">
                          <div
                            className="inline-flex items-center gap-3 px-5 py-1.5 rounded-full"
                            style={{
                              background: 'radial-gradient(circle, rgba(212,175,55,0.16), rgba(212,175,55,0.03))',
                              border: `1px solid ${activeMushafTheme.border}`,
                            }}
                          >
                            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: activeMushafTheme.accent }} />
                            <h2 className="font-quran text-2xl sm:text-3xl font-normal" style={{ color: activeMushafTheme.accent }}>
                              {activeSurah.meta.name}
                            </h2>
                            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: activeMushafTheme.accent }} />
                          </div>
                          {activeSurah.surahNumber !== 1 && activeSurah.surahNumber !== 9 && (
                            <p className="font-quran text-xl sm:text-2xl" style={{ color: activeMushafTheme.ink }}>
                              {renderStyledAyahText('بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ')}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Quranic Page Body */}
                      <div
                        className="font-quran text-justify"
                        style={{
                          fontSize: `${fontSize}px`,
                          lineHeight: mushafPrefs.lineHeight,
                          color: activeMushafTheme.ink,
                        }}
                        dir="rtl"
                      >
                        {currentBookPage.ayahs.map((ayah) => {
                          const isSelected = selectedAyah?.number === ayah.number
                          const isPlayingThis = activePlayingGlobal === ayah.number && isPlaying
                          const isHighlighted = highlightAyahNum === ayah.numberInSurah
                          const marked = isBookmarked(ayah.number)
                          const isLastStopAyah = lastStop?.globalAyahNumber === ayah.number
                          const text = stripLeadingBismillah(activeSurah.surahNumber, ayah.numberInSurah, ayah.text)

                          return (
                            <span
                              key={ayah.number}
                              id={`quran-ayah-${ayah.numberInSurah}`}
                              onClick={() => setSelectedAyah(isSelected ? null : ayah)}
                              className="ayah-span cursor-pointer rounded-lg px-0.5 py-0.5 transition-colors duration-200"
                              style={{
                                backgroundColor: isPlayingThis
                                  ? 'rgba(59, 163, 133, 0.22)'
                                  : isSelected || isHighlighted
                                    ? 'rgba(212, 175, 55, 0.24)'
                                    : isLastStopAyah
                                      ? `${lastStop.ribbonColor}26`
                                      : marked
                                        ? 'rgba(212, 175, 55, 0.12)'
                                        : 'transparent',
                              }}
                            >
                              {renderStyledAyahText(text)}
                              <span
                                className="ayah-marker"
                                title={isLastStopAyah ? 'موضع التوقف' : `الآية ${ayah.numberInSurah}`}
                                style={
                                  isLastStopAyah
                                    ? {
                                        backgroundColor: lastStop.ribbonColor,
                                        color: '#FFFFFF',
                                        borderColor: lastStop.ribbonColor,
                                      }
                                    : undefined
                                }
                              >
                                {toArabicDigits(ayah.numberInSurah)}
                              </span>{' '}
                            </span>
                          )
                        })}
                      </div>
                    </div>

                    {/* Ornate Bottom Page Number Medallion (pure, no arrows crowding mobile text) */}
                    <div
                      className="mt-6 pt-3 border-t flex items-center justify-center gap-2 text-[11px]"
                      style={{ borderColor: activeMushafTheme.border, color: activeMushafTheme.accent }}
                    >
                      <span
                        className="px-4 py-1 rounded-full font-bold tabular-nums"
                        style={{
                          background: 'radial-gradient(circle, rgba(212,175,55,0.18), rgba(212,175,55,0.04))',
                          border: `1px solid ${activeMushafTheme.border}`,
                        }}
                      >
                        صفحة {toArabicDigits(currentBookPage.page)}
                      </span>
                    </div>
                  </div>
                </article>

                {/* Desktop Left Rail (RTL End): Next Page — strictly outside Mushaf text */}
                <div className="hidden md:flex sticky top-[42vh] z-10 shrink-0 pt-2">
                  <button
                    type="button"
                    onClick={goToNextBookPage}
                    disabled={activeBookPageIdx >= surahBookPages.length - 1 && activeSurah.surahNumber >= 114}
                    aria-label="الصفحة التالية"
                    title="الصفحة التالية"
                    className="w-11 h-24 rounded-2xl flex flex-col items-center justify-center gap-1 cursor-pointer transition-all hover:scale-[1.04] hover:brightness-110 disabled:opacity-20 disabled:cursor-not-allowed surface-glass"
                    style={{ color: 'var(--accent-primary-text)', border: '1px solid var(--border-strong)' }}
                  >
                    <ChevronLeft className="w-5 h-5" />
                    <span className="text-[9.5px] font-semibold">التالية</span>
                  </button>
                </div>
              </div>

              {/* Compact Page Scrubber for Multi-Page Surahs (Desktop & Mobile) */}
              {surahBookPages.length > 1 && (
                <div className="mt-4 px-2 flex items-center justify-center gap-2.5 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  <span className="tabular-nums shrink-0">
                    {toArabicDigits(activeBookPageIdx + 1)} / {toArabicDigits(surahBookPages.length)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={surahBookPages.length - 1}
                    value={activeBookPageIdx}
                    onChange={(e) => {
                      const next = Number(e.target.value)
                      setPageTurnDir(next >= activeBookPageIdx ? 'next' : 'prev')
                      setActiveBookPageIdx(next)
                    }}
                    className="mishkah-slider flex-1 max-w-xs"
                    aria-label="الانتقال بين صفحات السورة"
                  />
                </div>
              )}

              {!immersiveMode && (
                <p className="text-center text-[11px] mt-3 px-4" style={{ color: 'var(--text-muted)' }}>
                  اسحب يميناً أو يساراً لتقليب الصفحات · اضغط على الشريط أعلى اليسار لوضع فاصل الختمة · اضغط على أي آية للتفسير الميسّر.
                </p>
              )}

              {/* Mobile Fixed Thumb-Friendly Page Turn Bar (never touches Quranic text!) */}
              <div
                className={`md:hidden fixed inset-x-3 z-30 flex items-center justify-between gap-2 px-2.5 py-2 rounded-2xl surface-glass transition-all duration-200 ${
                  hasActiveTrack
                    ? 'bottom-[calc(7.6rem+env(safe-area-inset-bottom,0px))]'
                    : 'bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))]'
                }`}
                style={{
                  border: '1px solid var(--border-strong)',
                  boxShadow: '0 10px 28px -10px rgba(0,0,0,0.6)',
                }}
              >
                <button
                  type="button"
                  onClick={goToPrevBookPage}
                  disabled={activeBookPageIdx === 0 && activeSurah.surahNumber <= 1}
                  aria-label="الصفحة السابقة"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-xl text-xs font-bold cursor-pointer active:scale-95 disabled:opacity-30 transition-all"
                  style={{
                    backgroundColor: 'var(--bg-elevated-2)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <ChevronRight className="w-4 h-4" style={{ color: 'var(--accent-primary-text)' }} />
                  <span>السابقة</span>
                </button>

                <span
                  className="px-3 py-1.5 rounded-xl text-[11.5px] font-bold tabular-nums shrink-0"
                  style={{
                    backgroundColor: 'var(--accent-primary-soft)',
                    color: 'var(--accent-primary-text)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  ص {toArabicDigits(currentBookPage.page)}
                </span>

                <button
                  type="button"
                  onClick={goToNextBookPage}
                  disabled={activeBookPageIdx >= surahBookPages.length - 1 && activeSurah.surahNumber >= 114}
                  aria-label="الصفحة التالية"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-xl text-xs font-bold cursor-pointer active:scale-95 disabled:opacity-30 transition-all"
                  style={{
                    backgroundColor: 'var(--bg-elevated-2)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <span>التالية</span>
                  <ChevronLeft className="w-4 h-4" style={{ color: 'var(--accent-primary-text)' }} />
                </button>
              </div>
            </div>
          ) : (
            <article
              className="mushaf-page-frame surface-card rounded-[28px] px-5 sm:px-9 lg:px-14 py-8 sm:py-11 max-w-4xl mx-auto transition-colors duration-300"
              style={{
                background: activeMushafTheme.bg,
                border: `1.5px solid ${activeMushafTheme.border}`,
                ['--mushaf-marker-color' as string]: activeMushafTheme.accent,
                ['--mushaf-marker-bg' as string]: activeMushafTheme.isDark
                  ? 'rgba(229, 193, 88, 0.16)'
                  : 'rgba(154, 109, 27, 0.12)',
                ['--mushaf-marker-border' as string]: activeMushafTheme.border,
              }}
            >
              {/* Ornate Surah Header */}
              <div
                className="text-center pb-6 mb-7 border-b space-y-3"
                style={{ borderColor: activeMushafTheme.border }}
              >
                <div
                  className="inline-flex items-center gap-3 px-6 py-2 rounded-full"
                  style={{
                    background: 'radial-gradient(circle, rgba(212,175,55,0.16), rgba(212,175,55,0.03))',
                    border: `1px solid ${activeMushafTheme.border}`,
                  }}
                >
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: activeMushafTheme.accent }} />
                  <h2 className="font-quran text-3xl sm:text-4xl font-normal" style={{ color: activeMushafTheme.accent }}>
                    {activeSurah.meta.name}
                  </h2>
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: activeMushafTheme.accent }} />
                </div>

                {activeSurah.surahNumber !== 1 && activeSurah.surahNumber !== 9 && (
                  <p className="font-quran text-2xl sm:text-3xl pt-2" style={{ color: activeMushafTheme.ink }}>
                    {renderStyledAyahText('بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ')}
                  </p>
                )}
              </div>

              {/* Verses Container */}
              {readingLayout === 'mushaf' ? (
                <div
                  className="font-quran text-justify"
                  style={{
                    fontSize: `${fontSize}px`,
                    lineHeight: mushafPrefs.lineHeight,
                    color: activeMushafTheme.ink,
                  }}
                  dir="rtl"
                >
                  {activeSurah.ayahs.map((ayah) => {
                    const isSelected = selectedAyah?.number === ayah.number
                    const isPlayingThis = activePlayingGlobal === ayah.number && isPlaying
                    const isHighlighted = highlightAyahNum === ayah.numberInSurah
                    const marked = isBookmarked(ayah.number)
                    const text = stripLeadingBismillah(activeSurah.surahNumber, ayah.numberInSurah, ayah.text)

                    return (
                      <span
                        key={ayah.number}
                        id={`quran-ayah-${ayah.numberInSurah}`}
                        onClick={() => setSelectedAyah(isSelected ? null : ayah)}
                        className="ayah-span cursor-pointer rounded-lg px-0.5 py-0.5 transition-colors duration-200"
                        style={{
                          backgroundColor: isPlayingThis
                            ? 'rgba(59, 163, 133, 0.22)'
                            : isSelected || isHighlighted
                              ? 'rgba(212, 175, 55, 0.2)'
                              : marked
                                ? 'rgba(212, 175, 55, 0.1)'
                                : 'transparent',
                        }}
                      >
                        {renderStyledAyahText(text)}
                        <span className="ayah-marker" title={`الآية ${ayah.numberInSurah}`}>
                          {toArabicDigits(ayah.numberInSurah)}
                        </span>{' '}
                      </span>
                    )
                  })}
                </div>
              ) : (
                <div className="space-y-4">
                  {activeSurah.ayahs.map((ayah, idx) => {
                    const isSelected = selectedAyah?.number === ayah.number
                    const isPlayingThis = activePlayingGlobal === ayah.number && isPlaying
                    const isHighlighted = highlightAyahNum === ayah.numberInSurah
                    const marked = isBookmarked(ayah.number)
                    const text = stripLeadingBismillah(activeSurah.surahNumber, ayah.numberInSurah, ayah.text)
                    return (
                      <div
                        key={ayah.number}
                        id={`quran-ayah-${ayah.numberInSurah}`}
                        onClick={() => setSelectedAyah(isSelected ? null : ayah)}
                        className="rounded-2xl p-4 sm:p-5 cursor-pointer transition-all"
                        style={{
                          backgroundColor: isPlayingThis
                            ? 'rgba(59, 163, 133, 0.18)'
                            : isSelected || isHighlighted
                              ? 'rgba(212, 175, 55, 0.16)'
                              : activeMushafTheme.isDark
                                ? 'rgba(255,255,255,0.04)'
                                : 'rgba(0,0,0,0.03)',
                          border: isSelected
                            ? `1.5px solid ${activeMushafTheme.accent}`
                            : `1px solid ${activeMushafTheme.border}`,
                        }}
                      >
                        <div className="flex items-start justify-between gap-4">
                          <p
                            className="font-quran flex-1"
                            style={{
                              fontSize: `${fontSize}px`,
                              lineHeight: Math.max(1.8, mushafPrefs.lineHeight - 0.15),
                              color: activeMushafTheme.ink,
                            }}
                          >
                            {renderStyledAyahText(text)}
                          </p>
                          <div className="flex flex-col items-center gap-2 shrink-0 pt-1">
                            <span className="ayah-marker" style={{ fontSize: '13px', minWidth: '34px', height: '34px' }}>
                              {toArabicDigits(ayah.numberInSurah)}
                            </span>
                            {marked && <BookmarkCheck className="w-3.5 h-3.5" style={{ color: activeMushafTheme.accent }} />}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleAyahPlayClick(activeSurah, idx)
                              }}
                              className="p-2 rounded-full hover:brightness-110 cursor-pointer transition-colors"
                              style={{
                                backgroundColor: isPlayingThis
                                  ? 'var(--accent-secondary-soft)'
                                  : activePlayingGlobal === ayah.number
                                    ? 'var(--accent-primary-soft)'
                                    : 'transparent',
                                color: isPlayingThis
                                  ? 'var(--accent-secondary)'
                                  : activeMushafTheme.accent,
                              }}
                              aria-label={isPlayingThis ? 'إيقاف مؤقت للآية' : 'تشغيل الآية'}
                              title={isPlayingThis ? 'إيقاف مؤقت' : 'تشغيل الآية'}
                            >
                              {isPlayingThis ? (
                                <Pause className="w-3.5 h-3.5 fill-current" />
                              ) : (
                                <Play className="w-3.5 h-3.5 fill-current" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              <p className="text-center text-[11px] mt-8 pt-4 border-t" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                اضغط على أي آية لعرض التفسير الميسّر، تشغيل التلاوة، حفظ علامة الختمة، أو تحويلها إلى بطاقة أو سؤال للمُعين الذكي.
              </p>

              {/* Prev / Next Surah Footer */}
              <div className="flex items-center justify-between gap-3 mt-6">
                <button
                  type="button"
                  disabled={activeSurah.surahNumber <= 1}
                  onClick={() => void openSurah(activeSurah.surahNumber - 1)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-30"
                  style={{ backgroundColor: 'var(--bg-elevated-2)', border: '1px solid var(--border-subtle)' }}
                >
                  ← السورة السابقة
                </button>
                <button
                  type="button"
                  disabled={activeSurah.surahNumber >= 114}
                  onClick={() => void openSurah(activeSurah.surahNumber + 1)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-30"
                  style={{ backgroundColor: 'var(--bg-elevated-2)', border: '1px solid var(--border-subtle)' }}
                >
                  السورة التالية →
                </button>
              </div>
            </article>
          )}
        </div>
      )}

      {/* =========================================================
          Floating Smart Ayah Action Bar (when an ayah is clicked)
         ========================================================= */}
      {selectedAyah && activeSurah && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-[46] w-[calc(100%-1.5rem)] max-w-2xl surface-glass rounded-2xl p-3 animate-slide-up transition-all ${
            hasActiveTrack
              ? 'bottom-[calc(7.6rem+env(safe-area-inset-bottom,0px))] md:bottom-[5.75rem]'
              : 'bottom-[calc(0.85rem+env(safe-area-inset-bottom,0px))] md:bottom-5'
          }`}
          style={{
            boxShadow: 'var(--shadow-float)',
            border: '1px solid rgba(212, 175, 55, 0.32)',
          }}
        >
          <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <span className="text-xs font-semibold" style={{ color: 'var(--accent-primary-text)' }}>
              {activeSurah.meta.name} · الآية {toArabicDigits(selectedAyah.numberInSurah)} (ص {selectedAyah.page})
            </span>
            <button
              type="button"
              onClick={() => setSelectedAyah(null)}
              className="p-1 rounded-lg cursor-pointer opacity-70 hover:opacity-100"
              aria-label="إغلاق"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void openTafsirForAyah(selectedAyah)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer hover:brightness-110"
              style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary-text)', border: '1px solid var(--border-strong)' }}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>التفسير الميسّر</span>
            </button>
            {activePlayingGlobal === selectedAyah.number ? (
              <>
                <button
                  type="button"
                  onClick={togglePlayPause}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer hover:brightness-110"
                  style={{
                    backgroundColor: isPlaying ? 'var(--accent-primary)' : 'var(--accent-secondary)',
                    color: isPlaying ? 'var(--accent-primary-ink)' : '#FFFFFF',
                  }}
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                  <span>{isPlaying ? 'إيقاف مؤقت' : 'متابعة'}</span>
                </button>
                <button
                  type="button"
                  onClick={stopAndClose}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer hover:brightness-110"
                  style={{
                    backgroundColor: 'var(--badge-danger-bg)',
                    color: 'var(--badge-danger-ink)',
                    border: '1px solid var(--badge-danger-border)',
                  }}
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>إيقاف</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  const idx = activeSurah.ayahs.findIndex((a) => a.number === selectedAyah.number)
                  if (idx >= 0) playAyahAtIndex(activeSurah, idx)
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer hover:brightness-110"
                style={{ backgroundColor: 'var(--accent-secondary-soft)', color: 'var(--accent-secondary)', border: '1px solid rgba(59,163,133,0.38)' }}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>استماع</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void toggleBookmark(selectedAyah)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer hover:brightness-110"
              style={{ backgroundColor: 'var(--bg-elevated-2)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
            >
              {isBookmarked(selectedAyah.number) ? (
                <BookmarkCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
              ) : (
                <Bookmark className="w-3.5 h-3.5" />
              )}
              <span>{isBookmarked(selectedAyah.number) ? 'محفوظة' : 'علامة'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setReflectionNote('')
                setReflectionOpen(true)
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer hover:brightness-110"
              style={{
                backgroundColor: 'var(--accent-secondary-soft)',
                color: 'var(--accent-secondary)',
                border: '1px solid color-mix(in srgb, var(--accent-secondary) 35%, transparent)',
              }}
            >
              <PenLine className="w-3.5 h-3.5" />
              <span>خاطرة تدبر</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenStudio({
                  quote: stripLeadingBismillah(activeSurah.surahNumber, selectedAyah.numberInSurah, selectedAyah.text),
                  bookTitle: activeSurah.meta.name,
                  author: `القرآن الكريم · الآية ${toArabicDigits(selectedAyah.numberInSurah)}`,
                  template: 'lunar',
                  accent: 'gold',
                  badgeLabel: `${activeSurah.meta.name} · آية ${toArabicDigits(selectedAyah.numberInSurah)}`,
                })
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer hover:brightness-110"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>بطاقة</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenStudio({
                  quote: stripLeadingBismillah(activeSurah.surahNumber, selectedAyah.numberInSurah, selectedAyah.text),
                  bookTitle: activeSurah.meta.name,
                  author: `القرآن الكريم · الآية ${toArabicDigits(selectedAyah.numberInSurah)}`,
                  initialMode: 'video',
                  surahNumber: activeSurah.surahNumber,
                  fromAyah: selectedAyah.numberInSurah,
                  toAyah: selectedAyah.numberInSurah,
                  reciter,
                })
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer hover:brightness-110"
              style={{
                backgroundColor: 'var(--accent-secondary-soft)',
                color: 'var(--accent-secondary)',
                border: '1px solid color-mix(in srgb, var(--accent-secondary) 38%, transparent)',
              }}
            >
              <Film className="w-3.5 h-3.5" />
              <span>فيديو</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenAi({
                  contextText: `﴿${selectedAyah.text}﴾\n[${activeSurah.meta.name}: ${selectedAyah.numberInSurah}]`,
                  contextTitle: `تدبر ${activeSurah.meta.name} آية ${selectedAyah.numberInSurah}`,
                  autoPrompt: 'explain',
                })
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer hover:brightness-110"
              style={{ backgroundColor: 'var(--bg-elevated-2)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
            >
              <Bot className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>المُعين الذكي</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopyAyah(selectedAyah)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs cursor-pointer hover:brightness-110"
              style={{ backgroundColor: 'var(--bg-elevated-2)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}
              aria-label="نسخ الآية"
            >
              {copiedId === selectedAyah.number ? <Check className="w-3.5 h-3.5 text-[#3BA385]" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      )}

      {/* =========================================================
          Tafsir Muyassar Modal
         ========================================================= */}
      {tafsirOpen && selectedAyah && activeSurah && (
        <div
          className="fixed inset-0 z-[95] bg-black/72 flex items-center justify-center p-4"
          onClick={() => setTafsirOpen(false)}
        >
          <div
            className="w-full max-w-xl surface-card rounded-3xl p-6 space-y-4 animate-scale-in"
            style={{ border: '1px solid rgba(212, 175, 55, 0.28)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold" style={{ color: 'var(--accent-primary-text)' }}>
                  التفسير الميسّر · {activeSurah.meta.name} (آية {toArabicDigits(selectedAyah.numberInSurah)})
                </div>
                <h3 className="font-quran text-2xl leading-[2.0] mt-2" style={{ color: 'var(--text-primary)' }}>
                  {stripLeadingBismillah(activeSurah.surahNumber, selectedAyah.numberInSurah, selectedAyah.text)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTafsirOpen(false)}
                className="p-2 rounded-xl cursor-pointer"
                style={{ backgroundColor: 'var(--bg-elevated-2)' }}
                aria-label="إغلاق التفسير"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div
              className="rounded-2xl p-4 text-sm leading-[2.0] max-h-64 overflow-y-auto"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {tafsirLoading ? (
                <div className="flex items-center justify-center gap-2 py-6 text-xs">
                  <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                  <span>جارٍ جلب التفسير الميسّر...</span>
                </div>
              ) : (
                tafsirText
              )}
            </div>
          </div>
        </div>
      )}

      {/* Personal Tadabbur Reflection Modal (saves directly to دفتر الخلاصات) */}
      {reflectionOpen && selectedAyah && activeSurah && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center p-4"
          style={{ backgroundColor: 'var(--overlay-backdrop)' }}
          onClick={() => setReflectionOpen(false)}
        >
          <div
            className="w-full max-w-lg surface-card rounded-3xl p-6 space-y-4 animate-scale-in"
            style={{ border: '1px solid var(--border-strong)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold" style={{ color: 'var(--accent-secondary)' }}>
                  خاطرة تدبر شخصية · تُحفظ في دفتر الخلاصات
                </div>
                <h3 className="font-quran text-2xl leading-[2.0] mt-1.5" style={{ color: 'var(--text-primary)' }}>
                  {stripLeadingBismillah(activeSurah.surahNumber, selectedAyah.numberInSurah, selectedAyah.text)}
                </h3>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {activeSurah.meta.name} · الآية {toArabicDigits(selectedAyah.numberInSurah)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReflectionOpen(false)}
                className="p-2 rounded-xl cursor-pointer"
                style={{ backgroundColor: 'var(--bg-elevated-2)', color: 'var(--text-secondary)' }}
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              value={reflectionNote}
              onChange={(e) => setReflectionNote(e.target.value)}
              rows={4}
              autoFocus
              placeholder="اكتب خاطرتك أو ما استوقف قلبك في هذه الآية الكريمة..."
              className="w-full rounded-2xl p-3.5 text-sm leading-relaxed outline-none resize-none"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-strong)',
              }}
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReflectionOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={savingReflection || !reflectionNote.trim()}
                onClick={() => void handleSaveReflectionSubmit()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent-secondary)', color: '#FFFFFF' }}
              >
                <Check className="w-3.5 h-3.5" />
                <span>حفظ في دفتر الخلاصات</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
