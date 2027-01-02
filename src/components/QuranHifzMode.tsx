import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Award,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  EyeOff,
  HelpCircle,
  ListChecks,
  Loader2,
  Puzzle,
  Repeat1,
  RotateCcw,
  Search,
  Settings2,
  Sparkles,
  Star,
  Trophy,
  X,
} from 'lucide-react'
import { SURAH_INDEX, type CompactSurahMeta } from '../data/surahIndex'
import {
  getCachedSurahNumbers,
  getHifzLearningProfileData,
  getHifzModeProgressForSurah,
  logHifzAttempt,
  recordHifzModeSession,
  recordHifzReview,
  setSettingValue,
} from '../db/database'
import { fetchSurahUthmani, toArabicDigits } from '../services/quranApi'
import { getCleanHifzAyahText, normalizeArabicCompare, splitUthmaniWords } from '../utils/hifzEngine'
import { buildAdaptiveSessionQueue, computeLearningProfile } from '../utils/hifzLearningEngine'
import type {
  AdaptiveSessionPlan,
  AdaptiveStep,
  CachedSurah,
  HifzLearningProfile,
  HifzModeId,
  HifzModeProgress,
  HifzRating,
} from '../types'
import { DownloadSurahButton } from './DownloadSurahButton'
import { useQuranAudio } from './QuranAudioPlayer'
import { AdaptiveMultiModeSession } from './hifz/AdaptiveMultiModeSession'
import {
  AudioLoopSession,
  SmartBlurSession,
} from './hifz/HifzBlurAndAudioModes'
import {
  ArrangeAyahSession,
  CompleteAyahSession,
  MissingWordSession,
  type HifzAttemptPayload,
  type MushafThemeStyle,
  type SessionResult,
} from './hifz/HifzQuizModes'
import { HifzSmartProfileCard } from './hifz/HifzSmartProfileCard'

const LAST_SURAH_KEY = 'quran-last-surah'

interface QuranHifzModeProps {
  surah: CachedSurah
  initialFromAyah?: number
  initialToAyah?: number
  baseFontSize: number
  lineHeight: number
  mushafTheme: MushafThemeStyle
  standalone?: boolean
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void
  onDownloaded?: (surahNumber: number) => void
  onSurahLoaded?: (data: CachedSurah, fromCache: boolean) => void
  onExitHifz: () => void
}

interface ModeCardDef {
  id: HifzModeId
  title: string
  subtitle: string
  badge: string
  accent: string
  softBg: string
  border: string
  icon: React.ComponentType<{ className?: string }>
}

const MODE_CARDS: ModeCardDef[] = [
  {
    id: 'complete',
    title: 'أكمل الآية',
    subtitle: 'اختر الآية التالية أو تكملة النصف الثاني من 4 خيارات ذكية',
    badge: 'اختيار من متعدد',
    accent: '#E5C158',
    softBg: 'rgba(229, 193, 88, 0.16)',
    border: 'rgba(229, 193, 88, 0.45)',
    icon: ListChecks,
  },
  {
    id: 'arrange',
    title: 'رتّب الآية',
    subtitle: 'رتّب بطاقات الكلمات المبعثرة مع زر تراجع وتلميح للكلمة التالية',
    badge: 'تفاعلي ممتع',
    accent: '#B8D7FF',
    softBg: 'rgba(58, 125, 216, 0.22)',
    border: '#295A96',
    icon: Puzzle,
  },
  {
    id: 'missing',
    title: 'الكلمة المفقودة',
    subtitle: 'املأ الفراغ بالكلمة المحورية الصحيحة من 4 خيارات دقيقة',
    badge: 'تثبيت الحفظ',
    accent: '#E5C158',
    softBg: 'rgba(229, 193, 88, 0.14)',
    border: 'rgba(229, 193, 88, 0.4)',
    icon: HelpCircle,
  },
  {
    id: 'blur',
    title: 'المصحف المموّه الذكي',
    subtitle: 'تمويه CSS ناعم (25% / 50% / أول كلمة / كامل) مع كشف باللمس',
    badge: 'قراءة غيباً',
    accent: '#B8D7FF',
    softBg: 'rgba(58, 125, 216, 0.2)',
    border: '#295A96',
    icon: EyeOff,
  },
  {
    id: 'audio',
    title: 'التكرار والربط الصوتي',
    subtitle: 'تكرار ذكي (1/3/5/7) مع ربط المقطع وتظليل الآية المقروءة',
    badge: 'صوت متقن',
    accent: '#4FD1A5',
    softBg: 'rgba(79, 209, 165, 0.15)',
    border: 'rgba(79, 209, 165, 0.45)',
    icon: Repeat1,
  },
]

function encouragementForAccuracy(acc: number): { title: string; subtitle: string; stars: number } {
  if (acc >= 90) {
    return {
      title: 'إتقان رائع ما شاء الله! 🏆',
      subtitle: 'حفظك متين ومتميّز — واصل على هذا المستوى المبارك.',
      stars: 3,
    }
  }
  if (acc >= 70) {
    return {
      title: 'أداء جميل جداً! ✨',
      subtitle: 'أحسنت! جولة واحدة إضافية ستجعل حفظك كالنقش في الصدر.',
      stars: 2,
    }
  }
  return {
    title: 'بداية طيبة ومباركة 🌱',
    subtitle: 'كل تكرار يثبّت الآيات أكثر — جرّب التكرار الصوتي ثم أعد الجولة.',
    stars: 1,
  }
}

function defaultRangeEnd(totalAyahs: number, start = 1): number {
  if (totalAyahs <= 10) return totalAyahs
  return Math.min(totalAyahs, start + 4)
}

export const QuranHifzMode: React.FC<QuranHifzModeProps> = ({
  surah: initialSurah,
  initialFromAyah,
  initialToAyah,
  baseFontSize,
  lineHeight,
  mushafTheme,
  standalone = false,
  onNotify,
  onDownloaded,
  onSurahLoaded,
  onExitHifz,
}) => {
  const { reciter, stopHifzLoop } = useQuranAudio()

  // Local active surah state so switching surahs NEVER unmounts Hifz mode!
  const [activeSurah, setActiveSurah] = useState<CachedSurah>(initialSurah)
  const [loadingSurahSwitch, setLoadingSurahSwitch] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [localFontSize, setLocalFontSize] = useState(baseFontSize)
  const [pickerQuery, setPickerQuery] = useState('')
  const [cachedSet, setCachedSet] = useState<Set<number>>(new Set())
  const fetchSeqRef = useRef(0)
  const pickerInputRef = useRef<HTMLInputElement>(null)

  const maxAyah = activeSurah.ayahs.length

  const [fromAyah, setFromAyah] = useState(() =>
    initialFromAyah && initialFromAyah >= 1 && initialFromAyah <= initialSurah.ayahs.length
      ? initialFromAyah
      : 1
  )
  const [toAyah, setToAyah] = useState(() => {
    const start =
      initialFromAyah && initialFromAyah >= 1 && initialFromAyah <= initialSurah.ayahs.length
        ? initialFromAyah
        : 1
    if (initialToAyah && initialToAyah >= start && initialToAyah <= initialSurah.ayahs.length) {
      return initialToAyah
    }
    return defaultRangeEnd(initialSurah.ayahs.length, start)
  })

  const [activeMode, setActiveMode] = useState<HifzModeId | null>(null)
  const [roundSeed, setRoundSeed] = useState(() => Date.now())
  const [progress, setProgress] = useState<{ done: number; total: number; correct: number }>({
    done: 0,
    total: 0,
    correct: 0,
  })
  const [roundResult, setRoundResult] = useState<SessionResult | null>(null)
  const [ratingSaved, setRatingSaved] = useState<HifzRating | null>(null)
  const [savingRating, setSavingRating] = useState(false)
  const [progressMap, setProgressMap] = useState<Record<string, HifzModeProgress>>({})
  const [profile, setProfile] = useState<HifzLearningProfile | null>(null)
  const [activeSecondaryMode, setActiveSecondaryMode] = useState<HifzModeId | null>(null)
  const [adaptiveSteps, setAdaptiveSteps] = useState<AdaptiveStep[] | null>(null)
  const profileDirtyRef = useRef(false)
  const activeModeRef = useRef<HifzModeId | null>(activeMode)
  useEffect(() => {
    activeModeRef.current = activeMode ?? (adaptiveSteps ? 'complete' : null)
  }, [activeMode, adaptiveSteps])

  // Word counts for the currently selected surah so 1-word ayahs skip arrange/missing cleanly
  const ayahWordCounts = useMemo(() => {
    const map: Record<number, number> = {}
    for (const a of activeSurah.ayahs) {
      const clean = getCleanHifzAyahText(activeSurah.surahNumber, a.numberInSurah, a.text)
      map[a.numberInSurah] = splitUthmaniWords(clean).length
    }
    return map
  }, [activeSurah])

  // Sync if parent explicitly passes a DIFFERENT surah (e.g., from Today's Review list)
  useEffect(() => {
    if (initialSurah.surahNumber === activeSurah.surahNumber) return
    setActiveSurah(initialSurah)
    const start =
      initialFromAyah && initialFromAyah >= 1 && initialFromAyah <= initialSurah.ayahs.length
        ? initialFromAyah
        : 1
    const end =
      initialToAyah && initialToAyah >= start && initialToAyah <= initialSurah.ayahs.length
        ? initialToAyah
        : defaultRangeEnd(initialSurah.ayahs.length, start)
    setFromAyah(start)
    setToAyah(end)
    setRoundResult(null)
    setRatingSaved(null)
    setProgress({ done: 0, total: Math.max(1, end - start + 1), correct: 0 })
    setRoundSeed(Date.now())
  }, [initialSurah, initialFromAyah, initialToAyah, activeSurah.surahNumber])

  // Load cached surah numbers for offline badge indicators inside the 114-surah picker
  useEffect(() => {
    let mounted = true
    const refresh = () => {
      void getCachedSurahNumbers().then((nums) => {
        if (mounted) setCachedSet(new Set(nums))
      })
    }
    refresh()
    window.addEventListener('mishkah:offline-updated', refresh)
    return () => {
      mounted = false
      window.removeEventListener('mishkah:offline-updated', refresh)
    }
  }, [activeSurah.surahNumber])

  // Autofocus search input when opening the 114-surah picker modal
  useEffect(() => {
    if (pickerOpen) {
      window.setTimeout(() => pickerInputRef.current?.focus(), 60)
    }
  }, [pickerOpen])

  // Load saved per-mode mastery stats AND full local Learning Profile locked strictly to active surah & range
  const refreshModeProgress = useCallback(async () => {
    profileDirtyRef.current = false
    const [list, profileData] = await Promise.all([
      getHifzModeProgressForSurah(activeSurah.surahNumber),
      getHifzLearningProfileData(),
    ])
    const map: Record<string, HifzModeProgress> = {}
    for (const item of list) map[item.mode] = item
    setProgressMap(map)
    setProfile(
      computeLearningProfile({
        ...profileData,
        activeScope: {
          surahNumber: activeSurah.surahNumber,
          surahName: activeSurah.meta.name,
          fromAyah,
          toAyah,
          totalAyahs: activeSurah.ayahs.length,
          ayahWordCounts,
        },
      })
    )
  }, [activeSurah.surahNumber, activeSurah.meta.name, activeSurah.ayahs.length, fromAyah, toAyah, ayahWordCounts])

  useEffect(() => {
    void refreshModeProgress()
    const onUpdated = () => {
      if (activeModeRef.current) {
        // Defer full profile recompute while inside an active quiz/loop to avoid mid-session lag
        profileDirtyRef.current = true
        return
      }
      void refreshModeProgress()
    }
    window.addEventListener('mishkah:hifz-updated', onUpdated)
    window.addEventListener('mishkah:hifz-profile-updated', onUpdated)
    return () => {
      window.removeEventListener('mishkah:hifz-updated', onUpdated)
      window.removeEventListener('mishkah:hifz-profile-updated', onUpdated)
    }
  }, [refreshModeProgress])

  // Flush deferred profile refresh cleanly when returning to the Hub screen
  useEffect(() => {
    if (!activeMode && !adaptiveSteps && profileDirtyRef.current) {
      void refreshModeProgress()
    }
  }, [activeMode, adaptiveSteps, refreshModeProgress])

  const handleAttemptLogged = useCallback(
    (attempt: HifzAttemptPayload) => {
      void logHifzAttempt({
        surahNumber: activeSurah.surahNumber,
        surahName: activeSurah.meta.name,
        ayahNumber: attempt.ayahNumber,
        mode: attempt.mode,
        correct: attempt.correct,
        responseMs: attempt.responseMs,
        hintsUsed: attempt.hintsUsed,
      })
    },
    [activeSurah.surahNumber, activeSurah.meta.name]
  )

  const handleStartAdaptiveSession = useCallback(
    (plan: AdaptiveSessionPlan) => {
      stopHifzLoop()
      // Always stay strictly locked on the currently selected surah & ayah range!
      const safeFrom = Math.max(1, Math.min(activeSurah.ayahs.length, fromAyah))
      const safeTo = Math.max(safeFrom, Math.min(activeSurah.ayahs.length, toAyah))
      const steps =
        plan.surahNumber === activeSurah.surahNumber &&
        plan.fromAyah === safeFrom &&
        plan.toAyah === safeTo &&
        plan.initialSteps &&
        plan.initialSteps.length > 0
          ? plan.initialSteps
          : buildAdaptiveSessionQueue({
              scope: {
                surahNumber: activeSurah.surahNumber,
                surahName: activeSurah.meta.name,
                fromAyah: safeFrom,
                toAyah: safeTo,
                totalAyahs: activeSurah.ayahs.length,
                ayahWordCounts,
              },
              weakAyahs: profile?.topWeakAyahs ?? [],
              style: profile?.style ?? 'balanced',
              weakness: profile?.weakness ?? 'none',
            })

      setActiveMode(null)
      setActiveSecondaryMode(null)
      setAdaptiveSteps(steps)
      setRoundResult(null)
      setRatingSaved(null)
      setProgress({ done: 0, total: steps.length, correct: 0 })
      setRoundSeed(Date.now() + Math.floor(Math.random() * 10000))
      onNotify(
        `بدأت جلسة ذكية متنوّعة في ${activeSurah.meta.name} (${toArabicDigits(safeFrom)}–${toArabicDigits(safeTo)})`,
        'info'
      )
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    [activeSurah, ayahWordCounts, fromAyah, onNotify, profile, stopHifzLoop, toAyah]
  )

  const handleJumpWeakAyah = useCallback(
    (_surahNumber: number, ayahNumber: number) => {
      const safeFrom = Math.max(1, Math.min(activeSurah.ayahs.length, ayahNumber))
      const safeTo = Math.max(safeFrom, Math.min(activeSurah.ayahs.length, ayahNumber + 1))
      const steps = buildAdaptiveSessionQueue({
        scope: {
          surahNumber: activeSurah.surahNumber,
          surahName: activeSurah.meta.name,
          fromAyah: safeFrom,
          toAyah: safeTo,
          totalAyahs: activeSurah.ayahs.length,
          ayahWordCounts,
        },
        weakAyahs: profile?.topWeakAyahs ?? [],
        style: profile?.style ?? 'balanced',
        weakness: profile?.weakness ?? 'none',
      })
      stopHifzLoop()
      setFromAyah(safeFrom)
      setToAyah(safeTo)
      setActiveMode(null)
      setAdaptiveSteps(steps)
      setRoundResult(null)
      setRatingSaved(null)
      setRoundSeed(Date.now() + Math.floor(Math.random() * 10000))
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    [activeSurah, ayahWordCounts, profile, stopHifzLoop]
  )

  // Dynamically fetch & switch to any of the 114 surahs without unmounting Hifz mode
  const handleSelectSurah = useCallback(
    async (meta: CompactSurahMeta) => {
      setPickerOpen(false)
      setPickerQuery('')
      if (meta.number === activeSurah.surahNumber) return

      stopHifzLoop()
      const seq = ++fetchSeqRef.current
      setLoadingSurahSwitch(true)
      try {
        const { data, fromCache } = await fetchSurahUthmani(meta.number)
        if (seq !== fetchSeqRef.current) return
        setActiveSurah(data)
        setCachedSet((prev) => new Set(prev).add(data.surahNumber))
        void setSettingValue(LAST_SURAH_KEY, data.surahNumber)
        onSurahLoaded?.(data, fromCache)

        const newTotal = data.ayahs.length
        const nextEnd = defaultRangeEnd(newTotal, 1)
        setFromAyah(1)
        setToAyah(nextEnd)
        setAdaptiveSteps(null)
        setRoundResult(null)
        setRatingSaved(null)
        setProgress({ done: 0, total: Math.max(1, nextEnd), correct: 0 })
        setRoundSeed(Date.now() + Math.floor(Math.random() * 10000))
        onNotify(
          `تم فتح ${data.meta.name} (${toArabicDigits(newTotal)} آية)${fromCache ? ' · من التخزين المحلي' : ' · حُفظت أوفلاين'}`,
          'success'
        )
      } catch {
        if (seq !== fetchSeqRef.current) return
        onNotify(
          `تعذر تحميل ${meta.name}. تأكد من اتصالك بالإنترنت (السور المفتوحة سابقاً تعمل دون إنترنت).`,
          'error'
        )
      } finally {
        if (seq === fetchSeqRef.current) {
          setLoadingSurahSwitch(false)
        }
      }
    },
    [activeSurah.surahNumber, onNotify, onSurahLoaded, stopHifzLoop]
  )

  const filteredSurahs = useMemo(() => {
    const q = pickerQuery.trim()
    if (!q) return SURAH_INDEX
    const normQ = normalizeArabicCompare(q)
    return SURAH_INDEX.filter(
      (s) =>
        normalizeArabicCompare(s.name).includes(normQ) ||
        String(s.number) === q ||
        toArabicDigits(s.number) === q
    )
  }, [pickerQuery])

  const handleRangeChange = (nextFrom: number, nextTo: number) => {
    stopHifzLoop()
    const safeFrom = Math.max(1, Math.min(maxAyah, nextFrom))
    const safeTo = Math.max(safeFrom, Math.min(maxAyah, nextTo))
    setFromAyah(safeFrom)
    setToAyah(safeTo)
    setAdaptiveSteps(null)
    setRoundResult(null)
    setRatingSaved(null)
    setProgress({ done: 0, total: Math.max(1, safeTo - safeFrom + 1), correct: 0 })
    setRoundSeed(Date.now() + Math.floor(Math.random() * 10000))
  }

  const startMode = (mode: HifzModeId) => {
    stopHifzLoop()
    setAdaptiveSteps(null)
    setActiveMode(mode)
    setRoundResult(null)
    setRatingSaved(null)
    setProgress({ done: 0, total: Math.max(1, toAyah - fromAyah + 1), correct: 0 })
    setRoundSeed(Date.now() + Math.floor(Math.random() * 10000))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const backToHub = () => {
    stopHifzLoop()
    setActiveMode(null)
    setAdaptiveSteps(null)
    setRoundResult(null)
    setRatingSaved(null)
  }

  const handleRoundComplete = useCallback(
    (result: SessionResult) => {
      stopHifzLoop()
      setRoundResult(result)
      if (activeMode) {
        void recordHifzModeSession({
          surahNumber: activeSurah.surahNumber,
          mode: activeMode,
          correct: result.correct,
          total: result.total,
        })
      } else if (adaptiveSteps) {
        void recordHifzModeSession({
          surahNumber: activeSurah.surahNumber,
          mode: 'complete',
          correct: result.correct,
          total: result.total,
        })
      }
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    [activeMode, adaptiveSteps, activeSurah.surahNumber, stopHifzLoop]
  )

  const handleSelfRate = async (rating: HifzRating) => {
    setSavingRating(true)
    try {
      await recordHifzReview({
        surahNumber: activeSurah.surahNumber,
        surahName: activeSurah.meta.name,
        fromAyah,
        toAyah,
        rating,
      })
      setRatingSaved(rating)
      onNotify('تم حفظ تقييمك وموعد مراجعتك محلياً في IndexedDB', 'success')
    } finally {
      setSavingRating(false)
    }
  }

  const totalAccuracyPct = useMemo(() => {
    if (!roundResult || roundResult.total <= 0) return 0
    return Math.round((roundResult.correct / roundResult.total) * 100)
  }, [roundResult])

  const liveProgressPct =
    progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0
  const liveAccuracyPct =
    progress.done > 0 ? Math.round((progress.correct / progress.done) * 100) : 100

  const activeModeDef = MODE_CARDS.find((m) => m.id === activeMode)
  const celebration = encouragementForAccuracy(totalAccuracyPct)
  const isQuizMode = activeMode === 'complete' || activeMode === 'arrange' || activeMode === 'missing'

  const effectiveFontSize = standalone ? localFontSize : baseFontSize

  return (
    <div
      className={
        standalone
          ? 'min-h-dvh flex flex-col animate-fade-in-up'
          : 'space-y-4 max-w-4xl mx-auto animate-fade-in-up'
      }
    >
      {standalone ? (
        /* Slim Dedicated Full-Screen Standalone Hifz Header */
        <header
          className="sticky top-0 z-40 h-14 px-3 sm:px-5 flex items-center justify-between gap-2"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 88%, transparent)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          {/* Back button (leaves standalone Hifz or returns to hub inside Hifz) */}
          <button
            type="button"
            onClick={() => {
              if (activeMode || adaptiveSteps) {
                backToHub()
              } else {
                stopHifzLoop()
                onExitHifz()
              }
            }}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 h-9 rounded-xl text-xs font-bold cursor-pointer hover:brightness-110 shrink-0"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <ArrowRight className="w-4 h-4" />
            <span>{activeMode || adaptiveSteps ? 'الأوضاع' : 'رجوع'}</span>
          </button>

          {/* Center Surah Selector Pill */}
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            aria-label="تغيير السورة"
            className="inline-flex items-center gap-2 px-3.5 h-10 py-1 rounded-full text-xs font-bold cursor-pointer transition-all hover:brightness-110 min-w-0 max-w-[58vw]"
            style={{
              backgroundColor: 'var(--gold-soft)',
              color: 'var(--gold-text)',
              border: '1px solid var(--gold-border)',
            }}
          >
            {loadingSurahSwitch ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <span className="text-[10.5px] tabular-nums shrink-0 opacity-85">
                {toArabicDigits(activeSurah.surahNumber)}
              </span>
            )}
            <span className="font-quran text-base sm:text-lg font-normal truncate leading-normal py-0.5" style={{ color: 'var(--text-primary)' }}>
              {activeSurah.meta.name}
            </span>
            <ChevronDown className="w-3.5 h-3.5 shrink-0" />
          </button>

          {/* Session Settings Button */}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="إعدادات الجلسة"
            title="إعدادات الجلسة (النطاق، الخط، التحميل أوفلاين)"
            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 h-9 rounded-xl text-xs font-bold cursor-pointer hover:brightness-110 shrink-0"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <Settings2 className="w-4 h-4" style={{ color: 'var(--accent-primary-text)' }} />
            <span className="hidden sm:inline">الإعدادات</span>
          </button>
        </header>
      ) : null}

      <div
        className={
          standalone
            ? 'flex-1 w-full max-w-4xl mx-auto px-3 sm:px-6 pt-4 pb-20 space-y-4'
            : 'space-y-4'
        }
      >
      {/* Compact Session Progress Bar in Standalone Mode when inside Quiz */}
      {standalone && activeMode && !roundResult && isQuizMode && (
        <div
          className="surface-glass rounded-2xl px-3.5 py-2.5 space-y-1.5"
          style={{ border: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span className="inline-flex items-center gap-1.5" style={{ color: activeModeDef?.accent ?? 'var(--accent-primary-text)' }}>
              {activeModeDef && <activeModeDef.icon className="w-3.5 h-3.5" />}
              <span>{activeModeDef?.title} · الآيات {toArabicDigits(fromAyah)}–{toArabicDigits(toAyah)}</span>
            </span>
            <span className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              {progress.done > 0 ? `الدقة: ${toArabicDigits(liveAccuracyPct)}% · ` : ''}
              {toArabicDigits(progress.done)} / {toArabicDigits(progress.total)}
            </span>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--track-subtle)' }}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${liveProgressPct}%`,
                background: 'linear-gradient(90deg, #3A7DD8 0%, #B8D7FF 100%)',
                boxShadow: '0 0 12px -2px rgba(184, 215, 255, 0.55)',
              }}
            />
          </div>
        </div>
      )}

      {/* Non-standalone Header (used only when embedded) */}
      {!standalone && (
      <section
        className="surface-card rounded-[24px] p-4 sm:p-5 space-y-3.5"
        style={{ border: '1px solid var(--border-strong)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                background: 'linear-gradient(135deg, #F5D76E 0%, #D4AF37 60%, #A67C1E 100%)',
                color: '#171104',
                boxShadow: '0 6px 18px -6px rgba(212,175,55,0.65)',
              }}
            >
              {loadingSurahSwitch ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Brain className="w-5 h-5" />
              )}
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                وضع الحفظ التفاعلي · {activeSurah.meta.name}
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {loadingSurahSwitch
                  ? 'جارٍ تحميل السورة المختارة وحفظها محلياً...'
                  : activeSurah.surahNumber === 1
                    ? 'الفاتحة: البسملة هي الآية الأولى · 5 أوضاع تحفيظ ممتعة'
                    : activeSurah.surahNumber === 9
                      ? 'سورة التوبة (بدون بسملة) · 5 أوضاع تحفيظ ممتعة'
                      : 'البسملة ثابتة خارج التمارين والتكرار · 5 أوضاع تحفيظ ممتعة'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(activeMode || adaptiveSteps) && (
              <button
                type="button"
                onClick={backToHub}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer hover:brightness-110"
                style={{
                  backgroundColor: 'var(--bg-sunken)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>تغيير الوضع</span>
              </button>
            )}
            <DownloadSurahButton
              surahNumber={activeSurah.surahNumber}
              surahName={activeSurah.meta.name}
              ayahCount={activeSurah.ayahs.length}
              reciter={reciter}
              compact
              onDownloaded={(num) => {
                setCachedSet((prev) => new Set(prev).add(num))
                onDownloaded?.(num)
              }}
              onNotify={onNotify}
            />
          </div>
        </div>

        {/* Always-Visible 114-Surah Selector + Dynamic Ayah Range Bar */}
        <div
          className="rounded-2xl p-3 grid grid-cols-1 md:grid-cols-[1fr_auto] gap-2.5 items-center"
          style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center gap-2">
            {/* Instant Offline Searchable 114-Surah Picker Button */}
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              aria-label="اختيار سورة من 114 سورة"
              className="inline-flex items-center justify-between gap-2.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all hover:brightness-110 min-w-[190px] sm:min-w-[220px]"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
                border: '1.5px solid var(--border-strong)',
              }}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <span
                  className="px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums shrink-0"
                  style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary-text)' }}
                >
                  {toArabicDigits(activeSurah.surahNumber)}
                </span>
                <span className="font-quran text-lg font-normal truncate leading-none">
                  {activeSurah.meta.name}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 shrink-0 text-[10.5px]" style={{ color: 'var(--accent-primary-text)' }}>
                <span>تغيير</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </span>
            </button>

            {/* Ayah Range Inputs (bounds auto-sync to selected surah!) */}
            <div
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl"
              style={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
            >
              <label htmlFor="hifz-from-ayah" className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                من آية
              </label>
              <input
                id="hifz-from-ayah"
                type="number"
                min={1}
                max={maxAyah}
                value={fromAyah}
                onChange={(e) => handleRangeChange(Number(e.target.value) || 1, toAyah)}
                className="w-14 px-2 py-1 rounded-lg text-xs font-bold text-center tabular-nums outline-none"
                style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
              />
              <label htmlFor="hifz-to-ayah" className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                إلى
              </label>
              <input
                id="hifz-to-ayah"
                type="number"
                min={fromAyah}
                max={maxAyah}
                value={toAyah}
                onChange={(e) => handleRangeChange(fromAyah, Number(e.target.value) || fromAyah)}
                className="w-14 px-2 py-1 rounded-lg text-xs font-bold text-center tabular-nums outline-none"
                style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
              />
              <span className="text-[10px] tabular-nums hidden sm:inline" style={{ color: 'var(--text-muted)' }}>
                / {toArabicDigits(maxAyah)}
              </span>
            </div>
          </div>

          {/* Quick Range Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleRangeChange(1, maxAyah)}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
              style={{
                backgroundColor: fromAyah === 1 && toAyah === maxAyah ? 'var(--accent-primary-soft)' : 'var(--bg-elevated)',
                color: fromAyah === 1 && toAyah === maxAyah ? 'var(--accent-primary-text)' : 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              كامل ({toArabicDigits(maxAyah)})
            </button>
            {maxAyah > 5 && (
              <>
                <button
                  type="button"
                  onClick={() => handleRangeChange(1, Math.min(5, maxAyah))}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}
                >
                  أول ٥
                </button>
                <button
                  type="button"
                  onClick={() => handleRangeChange(Math.max(1, maxAyah - 4), maxAyah)}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}
                >
                  آخر ٥
                </button>
              </>
            )}
          </div>
        </div>

        {/* Active Session Top Progress Bar */}
        {activeMode && !roundResult && isQuizMode && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="inline-flex items-center gap-1.5" style={{ color: activeModeDef?.accent ?? 'var(--accent-primary-text)' }}>
                {activeModeDef && <activeModeDef.icon className="w-3.5 h-3.5" />}
                <span>{activeModeDef?.title} · الآيات {toArabicDigits(fromAyah)}–{toArabicDigits(toAyah)}</span>
              </span>
              <span className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                {progress.done > 0 ? `الدقة: ${toArabicDigits(liveAccuracyPct)}% · ` : ''}
                {toArabicDigits(progress.done)} / {toArabicDigits(progress.total)}
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--track-subtle)' }}>
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${liveProgressPct}%`,
                  background: 'linear-gradient(90deg, #3A7DD8 0%, #B8D7FF 100%)',
                  boxShadow: '0 0 12px -2px rgba(184, 215, 255, 0.55)',
                }}
              />
            </div>
          </div>
        )}
      </section>
      )}

      {/* Slim Range Summary Chip on Standalone Hub Screen */}
      {standalone && !activeMode && !adaptiveSteps && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
              نطاق الجلسة:
            </span>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums cursor-pointer hover:brightness-110"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--accent-primary-text)',
                border: '1px solid var(--border-strong)',
              }}
            >
              الآيات {toArabicDigits(fromAyah)}–{toArabicDigits(toAyah)} من {toArabicDigits(maxAyah)}
            </button>
          </div>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {activeSurah.surahNumber === 1
              ? 'البسملة هي الآية الأولى'
              : activeSurah.surahNumber === 9
                ? 'بدون بسملة'
                : 'البسملة ثابتة خارج التمارين'}
          </span>
        </div>
      )}

      {/* Session Settings Modal (Standalone Mode) */}
      {standalone && settingsOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center p-4"
          style={{ backgroundColor: 'var(--overlay-backdrop)' }}
          onClick={() => setSettingsOpen(false)}
          dir="rtl"
        >
          <div
            className="w-full max-w-md surface-card rounded-[26px] p-5 space-y-4 animate-scale-in"
            style={{ border: '1px solid var(--border-strong)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                <Settings2 className="w-4 h-4" style={{ color: 'var(--accent-primary-text)' }} />
                <span>إعدادات جلسة الحفظ · {activeSurah.meta.name}</span>
              </h3>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="p-1.5 rounded-xl cursor-pointer"
                style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-muted)' }}
                aria-label="إغلاق الإعدادات"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Ayah Range */}
            <div className="space-y-2">
              <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                نطاق الآيات (1 إلى {toArabicDigits(maxAyah)})
              </div>
              <div className="flex items-center gap-2">
                <label className="text-[11px]" style={{ color: 'var(--text-muted)' }}>من</label>
                <input
                  type="number"
                  min={1}
                  max={maxAyah}
                  value={fromAyah}
                  onChange={(e) => handleRangeChange(Number(e.target.value) || 1, toAyah)}
                  className="flex-1 px-3 py-2 rounded-xl text-xs font-bold text-center tabular-nums outline-none"
                  style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                />
                <label className="text-[11px]" style={{ color: 'var(--text-muted)' }}>إلى</label>
                <input
                  type="number"
                  min={fromAyah}
                  max={maxAyah}
                  value={toAyah}
                  onChange={(e) => handleRangeChange(fromAyah, Number(e.target.value) || fromAyah)}
                  className="flex-1 px-3 py-2 rounded-xl text-xs font-bold text-center tabular-nums outline-none"
                  style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => handleRangeChange(1, maxAyah)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--accent-primary-text)', border: '1px solid var(--border-subtle)' }}
                >
                  كامل السورة ({toArabicDigits(maxAyah)})
                </button>
                {maxAyah > 5 && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleRangeChange(1, Math.min(5, maxAyah))}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}
                    >
                      أول ٥
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRangeChange(Math.max(1, maxAyah - 4), maxAyah)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}
                    >
                      آخر ٥
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Font Size */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span style={{ color: 'var(--text-secondary)' }}>حجم الخط القرآني</span>
                <span className="font-bold tabular-nums" style={{ color: 'var(--accent-primary-text)' }}>{effectiveFontSize}px</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLocalFontSize((s) => Math.max(20, s - 2))}
                  className="w-9 h-9 rounded-xl font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
                >
                  −
                </button>
                <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--track-subtle)' }}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${((effectiveFontSize - 20) / 28) * 100}%`,
                      backgroundColor: 'var(--accent-primary)',
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setLocalFontSize((s) => Math.min(48, s + 2))}
                  className="w-9 h-9 rounded-xl font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
                >
                  +
                </button>
              </div>
            </div>

            {/* Offline Download */}
            <div className="pt-2 border-t flex items-center justify-between gap-2" style={{ borderColor: 'var(--border-subtle)' }}>
              <DownloadSurahButton
                surahNumber={activeSurah.surahNumber}
                surahName={activeSurah.meta.name}
                ayahCount={activeSurah.ayahs.length}
                reciter={reciter}
                onDownloaded={(num) => {
                  setCachedSet((prev) => new Set(prev).add(num))
                  onDownloaded?.(num)
                }}
                onNotify={onNotify}
              />
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
              >
                تم
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          Searchable 114-Surah Picker Modal (Instant Local Index)
         ========================================================= */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-4"
          style={{ backgroundColor: 'var(--overlay-backdrop)' }}
          onClick={() => setPickerOpen(false)}
          dir="rtl"
        >
          <div
            className="w-full max-w-2xl surface-card rounded-[26px] p-4 sm:p-5 space-y-4 max-h-[86dvh] flex flex-col animate-scale-in"
            style={{ border: '1px solid var(--border-strong)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <div>
                <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                  اختر السورة للتحفيظ ({toArabicDigits(SURAH_INDEX.length)} سورة)
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  ابحث باسم السورة أو رقمها — تُحفظ كل سورة تفتحها تلقائياً للعمل أوفلاين
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="p-2 rounded-xl cursor-pointer hover:brightness-110"
                style={{ backgroundColor: 'var(--bg-elevated-2)', color: 'var(--text-secondary)' }}
                aria-label="إغلاق نافذة اختيار السور"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
              <input
                ref={pickerInputRef}
                type="text"
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder="ابحث مثال: الإخلاص، البقرة، يس، 36، الكهف..."
                className="w-full pr-10 pl-9 py-2.5 rounded-xl text-sm outline-none"
                style={{
                  backgroundColor: 'var(--bg-sunken)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-strong)',
                }}
              />
              {pickerQuery && (
                <button
                  type="button"
                  onClick={() => setPickerQuery('')}
                  className="absolute left-3 top-1/2 -translate-y-1/2 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  aria-label="مسح البحث"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Quick popular surahs strip */}
            {!pickerQuery && (
              <div className="flex flex-wrap items-center gap-1.5">
                {[1, 18, 36, 55, 67, 108, 112, 113, 114].map((num) => {
                  const s = SURAH_INDEX.find((x) => x.number === num)
                  if (!s) return null
                  const active = activeSurah.surahNumber === num
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => void handleSelectSurah(s)}
                      className="px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-all hover:brightness-110"
                      style={{
                        backgroundColor: active ? 'var(--accent-primary)' : 'var(--accent-primary-soft)',
                        color: active ? 'var(--accent-primary-ink)' : 'var(--accent-primary-text)',
                      }}
                    >
                      {s.name.replace('سورة ', '')}
                    </button>
                  )
                })}
              </div>
            )}

            <div className="flex-1 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pl-1 min-h-0">
              {filteredSurahs.length === 0 ? (
                <div className="col-span-full py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  لا توجد سورة مطابقة لـ «{pickerQuery}»
                </div>
              ) : (
                filteredSurahs.map((s) => {
                  const isActive = s.number === activeSurah.surahNumber
                  const isCached = cachedSet.has(s.number)
                  return (
                    <button
                      key={s.number}
                      type="button"
                      onClick={() => void handleSelectSurah(s)}
                      className="rounded-2xl p-3 flex items-center justify-between gap-2.5 text-right cursor-pointer transition-all hover:brightness-110"
                      style={{
                        backgroundColor: isActive ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                        border: isActive ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold tabular-nums shrink-0"
                          style={{
                            backgroundColor: isActive ? 'var(--accent-primary)' : 'var(--bg-elevated)',
                            color: isActive ? 'var(--accent-primary-ink)' : 'var(--accent-primary-text)',
                          }}
                        >
                          {toArabicDigits(s.number)}
                        </span>
                        <div className="min-w-0">
                          <div className="font-quran text-lg font-normal truncate leading-tight" style={{ color: 'var(--text-primary)' }}>
                            {s.name}
                          </div>
                          <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                            {s.revelation} · {toArabicDigits(s.ayahs)} آية
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isCached && (
                          <span
                            title="محفوظة محلياً للعمل دون إنترنت"
                            className="w-2 h-2 rounded-full bg-[#3BA385]"
                          />
                        )}
                        {isActive && <Check className="w-4 h-4" style={{ color: 'var(--accent-primary-text)' }} />}
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          Inline Loading Overlay while Switching Surah
         ========================================================= */}
      {loadingSurahSwitch ? (
        <div className="surface-card rounded-[26px] p-14 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin" style={{ color: 'var(--accent-primary-text)' }} />
          <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            جارٍ تجهيز آيات السورة المختارة وتحديث التمارين...
          </span>
        </div>
      ) : !activeMode && !adaptiveSteps ? (
        /* HUB SCREEN: Smart Learning Profile Card + 5 Interactive Mode Cards */
        <div className="space-y-4">
          {profile && (
            <HifzSmartProfileCard
              profile={profile}
              onStartAdaptive={handleStartAdaptiveSession}
              onJumpWeakAyah={handleJumpWeakAyah}
            />
          )}

          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {MODE_CARDS.map((card) => {
            const Icon = card.icon
            const saved = progressMap[card.id]
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => startMode(card.id)}
                className="group surface-card rounded-[24px] p-5 text-right cursor-pointer transition-all duration-200 hover:-translate-y-1 flex flex-col justify-between gap-4"
                style={{
                  border: `1px solid ${card.border}`,
                  boxShadow: `0 14px 28px -20px ${card.accent}80`,
                }}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105"
                      style={{
                        backgroundColor: card.softBg,
                        color: card.accent,
                        border: `1px solid ${card.border}`,
                      }}
                    >
                      <Icon className="w-6 h-6" />
                    </span>
                    <span
                      className="px-2.5 py-1 rounded-full text-[10px] font-bold"
                      style={{ backgroundColor: card.softBg, color: card.accent }}
                    >
                      {card.badge}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                      {card.title}
                    </h3>
                    <p className="text-[11.5px] leading-relaxed mt-1" style={{ color: 'var(--text-secondary)' }}>
                      {card.subtitle}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t text-[11px]" style={{ borderColor: 'var(--border-subtle)' }}>
                  {saved ? (
                    <span className="font-bold tabular-nums inline-flex items-center gap-1" style={{ color: 'var(--accent-secondary)' }}>
                      <Trophy className="w-3.5 h-3.5" />
                      <span>أفضل دقة: {toArabicDigits(saved.bestAccuracy)}% ({toArabicDigits(saved.sessionsCompleted)})</span>
                    </span>
                  ) : (
                    <span style={{ color: 'var(--text-muted)' }}>ابدأ أول جولة</span>
                  )}
                  <span className="font-bold" style={{ color: card.accent }}>
                    ابدأ ←
                  </span>
                </div>
              </button>
            )
          })}
          </section>
        </div>
      ) : roundResult ? (
        /* Celebration & Accuracy Summary Card (End of Round) */
        <section
          className="surface-card rounded-[28px] p-6 sm:p-9 text-center space-y-6 animate-scale-in"
          style={{
            border: '1.5px solid var(--accent-primary)',
            background: 'linear-gradient(155deg, var(--accent-primary-soft), var(--bg-elevated))',
          }}
        >
          <div className="flex items-center justify-center gap-1.5">
            {[1, 2, 3].map((s) => (
              <Star
                key={s}
                className="w-8 h-8 transition-transform"
                style={{
                  color: s <= celebration.stars ? '#F5D76E' : 'var(--track-subtle)',
                  fill: s <= celebration.stars ? '#D4AF37' : 'transparent',
                  transform: s === 2 ? 'translateY(-6px) scale(1.12)' : undefined,
                }}
              />
            ))}
          </div>

          <div className="space-y-1.5">
            <h3 className="text-xl sm:text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
              {celebration.title}
            </h3>
            <p className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
              {celebration.subtitle}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-w-md mx-auto">
            <div className="rounded-2xl p-3.5" style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}>
              <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>الدقة</div>
              <div className="text-2xl font-bold tabular-nums" style={{ color: 'var(--accent-primary-text)' }}>
                {toArabicDigits(totalAccuracyPct)}%
              </div>
            </div>
            <div className="rounded-2xl p-3.5" style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}>
              <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>الإجابات الصحيحة</div>
              <div className="text-2xl font-bold tabular-nums" style={{ color: 'var(--accent-secondary)' }}>
                {toArabicDigits(roundResult.correct)}/{toArabicDigits(roundResult.total)}
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1 rounded-2xl p-3.5" style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}>
              <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>النطاق</div>
              <div className="text-sm font-bold tabular-nums mt-1.5" style={{ color: 'var(--text-primary)' }}>
                {toArabicDigits(fromAyah)}–{toArabicDigits(toAyah)}
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t max-w-lg mx-auto" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="text-xs font-bold flex items-center justify-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
              <Award className="w-4 h-4" style={{ color: 'var(--accent-primary-text)' }} />
              <span>{ratingSaved ? 'تم جدولة المراجعة المتباعدة بنجاح!' : 'قيّم مستوى إتقانك لحفظه في «مراجعة اليوم»:'}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'mastered', label: 'متقن', color: 'var(--accent-secondary)', bg: 'var(--accent-secondary-soft)' },
                  { id: 'review', label: 'يحتاج مراجعة', color: 'var(--accent-primary-text)', bg: 'var(--accent-primary-soft)' },
                  { id: 'hard', label: 'صعب', color: 'var(--badge-danger-ink)', bg: 'var(--badge-danger-bg)' },
                ] as const
              ).map((r) => {
                const selected = ratingSaved === r.id
                return (
                  <button
                    key={r.id}
                    type="button"
                    disabled={savingRating}
                    onClick={() => void handleSelfRate(r.id)}
                    className="py-2.5 px-2 rounded-xl text-xs font-bold cursor-pointer transition-all hover:scale-[1.02] disabled:opacity-60 inline-flex items-center justify-center gap-1"
                    style={{
                      backgroundColor: r.bg,
                      color: r.color,
                      border: selected ? `2px solid ${r.color}` : '1px solid var(--border-subtle)',
                    }}
                  >
                    {selected && <CheckCircle2 className="w-3.5 h-3.5" />}
                    <span>{r.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            {activeSecondaryMode && activeSecondaryMode !== activeMode && (
              <button
                type="button"
                onClick={() => {
                  const nextMode = activeSecondaryMode
                  setActiveSecondaryMode(null)
                  startMode(nextMode)
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer hover:brightness-110"
                style={{
                  background: 'linear-gradient(135deg, #F5D76E 0%, #D4AF37 60%, #B88B1F 100%)',
                  color: '#171104',
                }}
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  الخطوة الثانية: {MODE_CARDS.find((m) => m.id === activeSecondaryMode)?.title}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (activeMode) {
                  startMode(activeMode)
                } else if (profile?.adaptivePlan) {
                  handleStartAdaptiveSession(profile.adaptivePlan)
                } else {
                  backToHub()
                }
              }}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer hover:brightness-110"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
            >
              <RotateCcw className="w-4 h-4" />
              <span>إعادة الجولة</span>
            </button>
            <button
              type="button"
              onClick={backToHub}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
              style={{ backgroundColor: 'var(--bg-elevated-2)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
            >
              <Sparkles className="w-4 h-4" />
              <span>وضع آخر</span>
            </button>
            <button
              type="button"
              onClick={onExitHifz}
              className="px-4 py-2.5 rounded-xl text-xs font-medium cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              العودة للمصحف
            </button>
          </div>
        </section>
      ) : adaptiveSteps ? (
        <AdaptiveMultiModeSession
          key={`adaptive-${activeSurah.surahNumber}-${fromAyah}-${toAyah}-${roundSeed}`}
          surah={activeSurah}
          initialSteps={adaptiveSteps}
          roundSeed={roundSeed}
          baseFontSize={effectiveFontSize}
          lineHeight={lineHeight}
          mushafTheme={mushafTheme}
          onAttempt={handleAttemptLogged}
          onDownloaded={(num) => {
            setCachedSet((prev) => new Set(prev).add(num))
            onDownloaded?.(num)
          }}
          onNotify={onNotify}
          onComplete={handleRoundComplete}
        />
      ) : activeMode === 'complete' ? (
        <CompleteAyahSession
          key={`complete-${activeSurah.surahNumber}-${fromAyah}-${toAyah}-${roundSeed}`}
          surah={activeSurah}
          fromAyah={fromAyah}
          toAyah={toAyah}
          roundSeed={roundSeed}
          mushafTheme={mushafTheme}
          baseFontSize={effectiveFontSize}
          onProgress={(done, total, correct) => setProgress({ done, total, correct })}
          onAttempt={handleAttemptLogged}
          onComplete={handleRoundComplete}
        />
      ) : activeMode === 'arrange' ? (
        <ArrangeAyahSession
          key={`arrange-${activeSurah.surahNumber}-${fromAyah}-${toAyah}-${roundSeed}`}
          surah={activeSurah}
          fromAyah={fromAyah}
          toAyah={toAyah}
          roundSeed={roundSeed}
          mushafTheme={mushafTheme}
          baseFontSize={effectiveFontSize}
          onProgress={(done, total, correct) => setProgress({ done, total, correct })}
          onAttempt={handleAttemptLogged}
          onComplete={handleRoundComplete}
        />
      ) : activeMode === 'missing' ? (
        <MissingWordSession
          key={`missing-${activeSurah.surahNumber}-${fromAyah}-${toAyah}-${roundSeed}`}
          surah={activeSurah}
          fromAyah={fromAyah}
          toAyah={toAyah}
          roundSeed={roundSeed}
          mushafTheme={mushafTheme}
          baseFontSize={effectiveFontSize}
          onProgress={(done, total, correct) => setProgress({ done, total, correct })}
          onAttempt={handleAttemptLogged}
          onComplete={handleRoundComplete}
        />
      ) : activeMode === 'blur' ? (
        <SmartBlurSession
          key={`blur-${activeSurah.surahNumber}-${fromAyah}-${toAyah}-${roundSeed}`}
          surah={activeSurah}
          fromAyah={fromAyah}
          toAyah={toAyah}
          baseFontSize={effectiveFontSize}
          lineHeight={lineHeight}
          mushafTheme={mushafTheme}
          onMarkComplete={handleRoundComplete}
        />
      ) : (
        <AudioLoopSession
          key={`audio-${activeSurah.surahNumber}-${fromAyah}-${toAyah}-${roundSeed}`}
          surah={activeSurah}
          fromAyah={fromAyah}
          toAyah={toAyah}
          baseFontSize={effectiveFontSize}
          lineHeight={lineHeight}
          mushafTheme={mushafTheme}
          onDownloaded={(num) => {
            setCachedSet((prev) => new Set(prev).add(num))
            onDownloaded?.(num)
          }}
          onNotify={onNotify}
          onComplete={handleRoundComplete}
        />
      )}
      </div>
    </div>
  )
}
