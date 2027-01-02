import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Award,
  Brain,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Gauge,
  Link2,
  Loader2,
  Pause,
  Play,
  Repeat1,
  RotateCcw,
  Sparkles,
  Square,
  Star,
  Volume2,
} from 'lucide-react'
import {
  getHifzReviewById,
  getSettingValue,
  makeHifzReviewId,
  recordHifzReview,
  setSettingValue,
} from '../db/database'
import { isPureBasmala, RECITERS, stripLeadingBismillah, toArabicDigits } from '../services/quranApi'
import type {
  CachedSurah,
  HifzLevelMode,
  HifzMaskMode,
  HifzRating,
  HifzReviewItem,
  QuranAyah,
  ReciterId,
} from '../types'
import { DownloadSurahButton } from './DownloadSurahButton'
import { PLAYBACK_RATES, useQuranAudio } from './QuranAudioPlayer'

const HIFZ_LEVEL_KEY = 'mishkah-hifz-level-v1'
const HIFZ_MASK_KEY = 'mishkah-hifz-mask-v1'

interface MushafThemeStyle {
  bg: string
  ink: string
  border: string
  accent: string
  isDark: boolean
}

interface QuranHifzModeProps {
  surah: CachedSurah
  initialFromAyah?: number
  initialToAyah?: number
  baseFontSize: number
  lineHeight: number
  mushafTheme: MushafThemeStyle
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void
  onDownloaded?: (surahNumber: number) => void
  onExitHifz: () => void
}

const MASK_OPTIONS: Array<{ id: HifzMaskMode; label: string; shortLabel: string }> = [
  { id: 'none', label: 'إظهار كامل', shortLabel: 'كامل' },
  { id: '25', label: 'إخفاء 25%', shortLabel: '25%' },
  { id: '50', label: 'إخفاء 50%', shortLabel: '50%' },
  { id: 'first-word', label: 'أول كلمة فقط', shortLabel: 'أول كلمة' },
  { id: 'all', label: 'إخفاء كامل', shortLabel: 'مخفي' },
]

const REPEAT_OPTIONS: Array<1 | 3 | 5 | 7> = [1, 3, 5, 7]

const KIDS_ENCOURAGEMENT = [
  'ما شاء الله! خطوة مباركة في حفظ كتاب الله ✨',
  'أحسنت يا بطل الحفظ! التكرار يثبّت الآيات 🌟',
  'رائع جداً! واصل بهدوء وتركيز 💫',
  'تبارك الله! كل آية تُردّدها نور في قلبك 🌙',
  'ممتاز! جرب إخفاء كلمة وتذكّرها وحدك 🎯',
]

/** Deterministic pseudo-random selector so masking never jitters across renders */
function isWordMasked(
  mode: HifzMaskMode,
  surahNumber: number,
  ayahNumber: number,
  wordIndex: number,
  totalWords: number
): boolean {
  if (mode === 'none') return false
  if (mode === 'all') return true
  if (mode === 'first-word') return wordIndex > 0
  if (totalWords <= 1) return false

  // Compute stable hash bucket 0..99
  const h = Math.abs(
    Math.imul(surahNumber, 73856093) ^
      Math.imul(ayahNumber, 19349663) ^
      Math.imul(wordIndex + 1, 83492791)
  ) % 100

  if (mode === '25') {
    if (wordIndex === 0) return false
    return h < 28
  }
  // '50'
  if (wordIndex === 0 && totalWords > 2) return false
  return wordIndex % 2 === 1 || h < 12
}

function formatIntervalAr(days: number): string {
  if (days < 1) return 'اليوم (خلال ساعات)'
  if (days === 1) return 'غداً'
  if (days === 2) return 'بعد يومين'
  if (days <= 10) return `بعد ${toArabicDigits(days)} أيام`
  return `بعد ${toArabicDigits(days)} يوماً`
}

function ratingMeta(rating: HifzRating): { label: string; color: string; bg: string; border: string } {
  if (rating === 'mastered') {
    return {
      label: 'متقن',
      color: 'var(--accent-secondary)',
      bg: 'var(--accent-secondary-soft)',
      border: 'color-mix(in srgb, var(--accent-secondary) 45%, transparent)',
    }
  }
  if (rating === 'review') {
    return {
      label: 'يحتاج مراجعة',
      color: 'var(--accent-primary)',
      bg: 'var(--accent-primary-soft)',
      border: 'var(--border-strong)',
    }
  }
  return {
    label: 'صعب',
    color: 'var(--badge-danger-ink)',
    bg: 'var(--badge-danger-bg)',
    border: 'var(--badge-danger-border)',
  }
}

export const QuranHifzMode: React.FC<QuranHifzModeProps> = ({
  surah,
  initialFromAyah,
  initialToAyah,
  baseFontSize,
  lineHeight,
  mushafTheme,
  onNotify,
  onDownloaded,
  onExitHifz,
}) => {
  const {
    reciter,
    playingSurah,
    activePlayingAyahNumber,
    isPlaying,
    isLoading,
    playbackRate,
    hifzLoop,
    startHifzLoop,
    stopHifzLoop,
    togglePlayPause,
    playAyahAtIndex,
    setPlaybackRate,
    handleReciterChange,
  } = useQuranAudio()

  const maxAyah = surah.ayahs.length
  // Exclude Basmala from masking, repetition, and evaluation:
  // In Al-Fatihah (1), ayah 1 IS purely the Basmala, so memorization starts at ayah 2.
  const firstAyahIsPureBasmala =
    surah.surahNumber !== 9 &&
    surah.ayahs.length > 1 &&
    isPureBasmala(surah.ayahs[0]?.text ?? '')
  const minHifzAyah = firstAyahIsPureBasmala ? 2 : 1
  const showStaticBasmala = surah.surahNumber !== 9
  const BASMALA_TEXT = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ'

  const [levelMode, setLevelMode] = useState<HifzLevelMode>('advanced')
  const [maskMode, setMaskMode] = useState<HifzMaskMode>('25')
  const [peekAll, setPeekAll] = useState(false)
  const [fromAyah, setFromAyah] = useState(() =>
    initialFromAyah && initialFromAyah >= minHifzAyah && initialFromAyah <= maxAyah
      ? initialFromAyah
      : minHifzAyah
  )
  const [toAyah, setToAyah] = useState(() => {
    const start =
      initialFromAyah && initialFromAyah >= minHifzAyah && initialFromAyah <= maxAyah
        ? initialFromAyah
        : minHifzAyah
    if (initialToAyah && initialToAyah >= start && initialToAyah <= maxAyah) return initialToAyah
    return Math.min(maxAyah, firstAyahIsPureBasmala ? maxAyah : start + 4)
  })
  const [ayahRepeats, setAyahRepeats] = useState<1 | 3 | 5 | 7>(3)
  const [linkSegment, setLinkSegment] = useState(true)
  const [linkRepeats, setLinkRepeats] = useState<1 | 2 | 3>(2)

  // Single-ayah cursor for Simple (kids/beginners) mode
  const [simpleIndex, setSimpleIndex] = useState(0)
  const [encouragementIdx, setEncouragementIdx] = useState(0)
  const [completedStars, setCompletedStars] = useState(0)

  // Temporarily revealed masked words (key -> timeoutId)
  const [revealedWords, setRevealedWords] = useState<Record<string, boolean>>({})
  const revealTimersRef = useRef<Map<string, number>>(new Map())

  // Spaced repetition evaluation state
  const [existingReview, setExistingReview] = useState<HifzReviewItem | null>(null)
  const [showRatingPrompt, setShowRatingPrompt] = useState(false)
  const [savingRating, setSavingRating] = useState(false)
  const [lastSavedReview, setLastSavedReview] = useState<HifzReviewItem | null>(null)
  const lastSeenNonceRef = useRef(hifzLoop.completedNonce)

  // Load persisted level & masking preferences
  useEffect(() => {
    let active = true
    void Promise.all([
      getSettingValue<HifzLevelMode>(HIFZ_LEVEL_KEY, 'advanced'),
      getSettingValue<HifzMaskMode>(HIFZ_MASK_KEY, '25'),
    ]).then(([savedLevel, savedMask]) => {
      if (!active) return
      setLevelMode(savedLevel)
      setMaskMode(savedMask)
    })
    return () => {
      active = false
    }
  }, [])

  // Sync range when surah or explicit initial range changes (always skipping pure Basmala ayah)
  useEffect(() => {
    const start =
      initialFromAyah && initialFromAyah >= minHifzAyah && initialFromAyah <= surah.ayahs.length
        ? initialFromAyah
        : minHifzAyah
    const end =
      initialToAyah && initialToAyah >= start && initialToAyah <= surah.ayahs.length
        ? initialToAyah
        : Math.min(surah.ayahs.length, firstAyahIsPureBasmala ? surah.ayahs.length : start + 4)
    setFromAyah(start)
    setToAyah(end)
    setSimpleIndex(0)
    setShowRatingPrompt(false)
    setLastSavedReview(null)
    setRevealedWords({})
  }, [surah.surahNumber, surah.ayahs.length, initialFromAyah, initialToAyah, minHifzAyah, firstAyahIsPureBasmala])

  // Load existing spaced-repetition record for current segment
  useEffect(() => {
    const id = makeHifzReviewId(surah.surahNumber, fromAyah, toAyah)
    let active = true
    void getHifzReviewById(id).then((rec) => {
      if (active) setExistingReview(rec ?? null)
    })
    return () => {
      active = false
    }
  }, [surah.surahNumber, fromAyah, toAyah])

  // Clean up word-reveal timers on unmount
  useEffect(() => {
    const timers = revealTimersRef.current
    return () => {
      for (const id of timers.values()) {
        window.clearTimeout(id)
      }
      timers.clear()
    }
  }, [])

  // Open self-evaluation prompt automatically when Loop & Link completes a segment!
  useEffect(() => {
    if (hifzLoop.completedNonce !== lastSeenNonceRef.current) {
      lastSeenNonceRef.current = hifzLoop.completedNonce
      if (hifzLoop.config?.surahNumber === surah.surahNumber) {
        setShowRatingPrompt(true)
        setCompletedStars((s) => s + 1)
        setEncouragementIdx((i) => (i + 1) % KIDS_ENCOURAGEMENT.length)
        onNotify('أتممت تكرار المقطع! قيّم حفظك الآن لتحديد موعد مراجعتك القادمة', 'success')
      }
    }
  }, [hifzLoop.completedNonce, hifzLoop.config?.surahNumber, surah.surahNumber, onNotify])

  const rangeAyahs = useMemo(
    () =>
      surah.ayahs.filter(
        (a) =>
          a.numberInSurah >= Math.max(minHifzAyah, fromAyah) &&
          a.numberInSurah <= toAyah &&
          !(firstAyahIsPureBasmala && a.numberInSurah === 1)
      ),
    [surah.ayahs, fromAyah, toAyah, minHifzAyah, firstAyahIsPureBasmala]
  )

  // Keep simple-mode cursor synced with active audio playback inside this surah
  useEffect(() => {
    if (
      levelMode === 'simple' &&
      playingSurah?.surahNumber === surah.surahNumber &&
      activePlayingAyahNumber !== null
    ) {
      const idx = rangeAyahs.findIndex((a) => a.numberInSurah === activePlayingAyahNumber)
      if (idx >= 0) setSimpleIndex(idx)
    }
  }, [levelMode, playingSurah?.surahNumber, surah.surahNumber, activePlayingAyahNumber, rangeAyahs])

  const isLoopActiveHere =
    hifzLoop.active && hifzLoop.config?.surahNumber === surah.surahNumber

  const changeLevelMode = (next: HifzLevelMode) => {
    setLevelMode(next)
    void setSettingValue(HIFZ_LEVEL_KEY, next)
    if (next === 'simple') {
      setSimpleIndex(0)
      onNotify('فُعّل الوضع المبسّط: خط أكبر وآية واحدة بآية مع تشجيع', 'info')
    }
  }

  const changeMaskMode = (next: HifzMaskMode) => {
    setMaskMode(next)
    setPeekAll(false)
    setRevealedWords({})
    void setSettingValue(HIFZ_MASK_KEY, next)
  }

  const toggleRevealWord = useCallback((key: string) => {
    setRevealedWords((prev) => {
      const nextVal = !prev[key]
      const timers = revealTimersRef.current
      const existingTimer = timers.get(key)
      if (existingTimer) {
        window.clearTimeout(existingTimer)
        timers.delete(key)
      }
      if (nextVal) {
        const timer = window.setTimeout(() => {
          setRevealedWords((cur) => {
            if (!cur[key]) return cur
            const copy = { ...cur }
            delete copy[key]
            return copy
          })
          timers.delete(key)
        }, 3500)
        timers.set(key, timer)
      }
      return { ...prev, [key]: nextVal }
    })
  }, [])

  const handleStartLoop = () => {
    const safeFrom = Math.max(minHifzAyah, fromAyah)
    const safeTo = Math.max(safeFrom, toAyah)
    setShowRatingPrompt(false)
    setLastSavedReview(null)
    startHifzLoop(surah, {
      surahNumber: surah.surahNumber,
      fromAyah: safeFrom,
      toAyah: safeTo,
      ayahRepeats,
      linkSegment,
      linkRepeats,
    })
  }

  const handleSaveRating = async (rating: HifzRating) => {
    const safeFrom = Math.max(minHifzAyah, fromAyah)
    const safeTo = Math.max(safeFrom, toAyah)
    setSavingRating(true)
    try {
      const saved = await recordHifzReview({
        surahNumber: surah.surahNumber,
        surahName: surah.meta.name,
        fromAyah: safeFrom,
        toAyah: safeTo,
        rating,
      })
      setExistingReview(saved)
      setLastSavedReview(saved)
      setShowRatingPrompt(false)
      if (rating === 'mastered') {
        setCompletedStars((s) => s + 1)
      }
      const label = ratingMeta(rating).label
      onNotify(
        `حُفظ تقييمك (${label}) · المراجعة القادمة ${formatIntervalAr(saved.intervalDays)}`,
        'success'
      )
    } finally {
      setSavingRating(false)
    }
  }

  const handleRangeChange = (nextFrom: number, nextTo: number) => {
    const safeFrom = Math.max(minHifzAyah, Math.min(maxAyah, nextFrom))
    const safeTo = Math.max(safeFrom, Math.min(maxAyah, nextTo))
    setFromAyah(safeFrom)
    setToAyah(safeTo)
    setSimpleIndex(0)
    setLastSavedReview(null)
  }

  const renderMaskedAyah = (ayah: QuranAyah) => {
    const clean = stripLeadingBismillah(surah.surahNumber, ayah.numberInSurah, ayah.text)
    const words = clean.split(/\s+/).filter(Boolean)

    return words.map((word, wIdx) => {
      const masked =
        !peekAll && isWordMasked(maskMode, surah.surahNumber, ayah.numberInSurah, wIdx, words.length)
      const wordKey = `${surah.surahNumber}-${ayah.numberInSurah}-${wIdx}`
      const isTempRevealed = Boolean(revealedWords[wordKey])

      if (!masked) {
        return (
          <React.Fragment key={wordKey}>
            <span>{word}</span>{' '}
          </React.Fragment>
        )
      }

      if (isTempRevealed) {
        return (
          <React.Fragment key={wordKey}>
            <button
              type="button"
              onClick={() => toggleRevealWord(wordKey)}
              className="inline rounded-lg px-1.5 py-0.5 mx-0.5 cursor-pointer transition-all font-quran align-baseline"
              style={{
                backgroundColor: 'var(--accent-primary-soft)',
                color: 'var(--accent-primary)',
                borderBottom: '2px dashed var(--accent-primary)',
              }}
              title="اضغط لإعادة الإخفاء"
            >
              {word}
            </button>{' '}
          </React.Fragment>
        )
      }

      // Compute clean proportional placeholder width based on visible letters
      const bareLen = word.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').length
      const minCh = Math.max(2.6, Math.min(8, bareLen * 0.85))

      return (
        <React.Fragment key={wordKey}>
          <button
            type="button"
            onClick={() => toggleRevealWord(wordKey)}
            className="inline-flex items-center justify-center rounded-xl mx-0.5 px-2 align-middle cursor-pointer transition-all duration-200 hover:scale-[1.03] active:scale-95 select-none"
            style={{
              minWidth: `${minCh}em`,
              height: '1.22em',
              backgroundColor: mushafTheme.isDark
                ? 'rgba(212, 175, 55, 0.14)'
                : 'rgba(153, 101, 35, 0.12)',
              border: `1.5px dashed ${mushafTheme.accent}`,
              color: mushafTheme.accent,
              verticalAlign: 'middle',
            }}
            aria-label={`كلمة مخفية رقم ${wIdx + 1} — اضغط للتذكير`}
            title="اضغط لإظهار الكلمة مؤقتاً للتذكير"
          >
            <span className="text-[0.42em] font-ui font-bold opacity-80 tracking-wider">•••</span>
          </button>{' '}
        </React.Fragment>
      )
    })
  }

  const effectiveFontSize =
    levelMode === 'simple' ? Math.min(52, baseFontSize + 10) : baseFontSize

  const activeSimpleAyah = rangeAyahs[simpleIndex] ?? rangeAyahs[0] ?? null

  const loopStatusText = (() => {
    if (!isLoopActiveHere || !hifzLoop.config) return null
    if (hifzLoop.phase === 'ayah') {
      return `تكرار الآية ${toArabicDigits(activePlayingAyahNumber ?? hifzLoop.config.fromAyah)} · (${toArabicDigits(hifzLoop.ayahRepeatDone + 1)}/${toArabicDigits(hifzLoop.config.ayahRepeats)})`
    }
    if (hifzLoop.phase === 'link') {
      return `ربط المقطع كاملاً · الجولة (${toArabicDigits(hifzLoop.linkRoundDone + 1)}/${toArabicDigits(hifzLoop.config.linkRepeats)})`
    }
    return null
  })()

  return (
    <div className="space-y-4 max-w-4xl mx-auto animate-fade-in-up">
      {/* Top Hifz Header & Level Switcher */}
      <section
        className="surface-card rounded-[24px] p-4 sm:p-5 space-y-4"
        style={{ border: '1px solid var(--border-strong)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                background: 'linear-gradient(135deg, var(--accent-primary-soft), var(--accent-secondary-soft))',
                color: 'var(--accent-primary)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <Brain className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                  وضع الحفظ · {surah.meta.name}
                </h2>
                {existingReview && (
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                    style={{
                      backgroundColor: ratingMeta(existingReview.rating).bg,
                      color: ratingMeta(existingReview.rating).color,
                      border: `1px solid ${ratingMeta(existingReview.rating).border}`,
                    }}
                  >
                    آخر تقييم: {ratingMeta(existingReview.rating).label}
                  </span>
                )}
              </div>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                إخفاء تدريجي للكلمات · تكرار وربط الآيات · مراجعة متباعدة محلية
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Simple (Kids/Beginners) vs Advanced (Adults) Toggle */}
            <div
              className="inline-flex items-center p-0.5 rounded-xl"
              style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => changeLevelMode('simple')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-all"
                style={{
                  backgroundColor: levelMode === 'simple' ? 'var(--accent-secondary-soft)' : 'transparent',
                  color: levelMode === 'simple' ? 'var(--accent-secondary)' : 'var(--text-muted)',
                }}
              >
                <Star className="w-3.5 h-3.5" />
                <span>وضع مبسّط</span>
              </button>
              <button
                type="button"
                onClick={() => changeLevelMode('advanced')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-all"
                style={{
                  backgroundColor: levelMode === 'advanced' ? 'var(--accent-primary-soft)' : 'transparent',
                  color: levelMode === 'advanced' ? 'var(--accent-primary)' : 'var(--text-muted)',
                }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>وضع متقدم</span>
              </button>
            </div>

            <DownloadSurahButton
              surahNumber={surah.surahNumber}
              surahName={surah.meta.name}
              ayahCount={surah.ayahs.length}
              reciter={reciter}
              compact
              onDownloaded={onDownloaded}
              onNotify={onNotify}
            />
          </div>
        </div>

        {/* Progressive Masking Control Bar */}
        <div
          className="rounded-2xl p-3 space-y-2.5"
          style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
              <EyeOff className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span>طبقات الإخفاء التدريجي</span>
            </div>
            <div className="flex items-center gap-1.5">
              {maskMode !== 'none' && (
                <button
                  type="button"
                  onClick={() => setPeekAll((p) => !p)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-semibold cursor-pointer transition-all"
                  style={{
                    backgroundColor: peekAll ? 'var(--accent-primary)' : 'var(--bg-elevated)',
                    color: peekAll ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {peekAll ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  <span>{peekAll ? 'إعادة الإخفاء' : 'تذكير سريع للكل'}</span>
                </button>
              )}
              {Object.keys(revealedWords).length > 0 && (
                <button
                  type="button"
                  onClick={() => setRevealedWords({})}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-medium cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>إخفاء الكلمات</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
            {MASK_OPTIONS.map((opt) => {
              const active = maskMode === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => changeMaskMode(opt.id)}
                  className="px-2.5 py-2 rounded-xl text-[11px] font-bold cursor-pointer transition-all text-center"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-elevated)',
                    color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    border: active ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                  }}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
          {maskMode !== 'none' && (
            <p className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              اضغط على أي كلمة مخفية لإظهارها مؤقتاً للتذكير (تعود للإخفاء تلقائياً بعد لحظات).
            </p>
          )}
        </div>

        {/* Smart Loop & Link Bar */}
        <div
          className="rounded-2xl p-3.5 space-y-3"
          style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
              <Repeat1 className="w-3.5 h-3.5" style={{ color: 'var(--accent-secondary)' }} />
              <span>التسميع والتكرار الذكي (Loop & Link)</span>
            </div>

            <select
              value={reciter}
              onChange={(e) => handleReciterChange(e.target.value as ReciterId)}
              aria-label="اختيار القارئ للحفظ"
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold outline-none cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--accent-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {RECITERS.map((r) => (
                <option key={r.id} value={r.id} style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}>
                  الشيخ {r.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {/* Ayah range selector */}
            <div
              className="rounded-xl p-2.5 flex items-center justify-between gap-2"
              style={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
            >
              <label className="text-[10.5px] font-semibold shrink-0" style={{ color: 'var(--text-muted)' }}>
                من آية
              </label>
              <input
                type="number"
                min={minHifzAyah}
                max={maxAyah}
                value={fromAyah}
                onChange={(e) => handleRangeChange(Number(e.target.value) || minHifzAyah, toAyah)}
                className="w-14 px-2 py-1 rounded-lg text-xs font-bold text-center tabular-nums outline-none"
                style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
              />
              <label className="text-[10.5px] font-semibold shrink-0" style={{ color: 'var(--text-muted)' }}>
                إلى
              </label>
              <input
                type="number"
                min={fromAyah}
                max={maxAyah}
                value={toAyah}
                onChange={(e) => handleRangeChange(fromAyah, Number(e.target.value) || fromAyah)}
                className="w-14 px-2 py-1 rounded-lg text-xs font-bold text-center tabular-nums outline-none"
                style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
              />
            </div>

            {/* Repeat per ayah */}
            <div
              className="rounded-xl p-2 flex items-center justify-between gap-1"
              style={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
            >
              <span className="text-[10.5px] font-semibold px-1 shrink-0" style={{ color: 'var(--text-muted)' }}>
                التكرار
              </span>
              <div className="flex items-center gap-1">
                {REPEAT_OPTIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setAyahRepeats(n)}
                    className="w-7 h-7 rounded-lg text-[11px] font-bold tabular-nums cursor-pointer transition-all"
                    style={{
                      backgroundColor: ayahRepeats === n ? 'var(--accent-primary)' : 'transparent',
                      color: ayahRepeats === n ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
                    }}
                  >
                    {toArabicDigits(n)}
                  </button>
                ))}
              </div>
            </div>

            {/* Link segment toggle */}
            <button
              type="button"
              onClick={() => setLinkSegment((v) => !v)}
              className="rounded-xl p-2.5 flex items-center justify-between gap-2 cursor-pointer transition-all"
              style={{
                backgroundColor: linkSegment ? 'var(--accent-secondary-soft)' : 'var(--bg-elevated)',
                color: linkSegment ? 'var(--accent-secondary)' : 'var(--text-muted)',
                border: linkSegment
                  ? '1px solid color-mix(in srgb, var(--accent-secondary) 45%, transparent)'
                  : '1px solid var(--border-subtle)',
              }}
            >
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold">
                <Link2 className="w-3.5 h-3.5" />
                <span>ربط المقطع كاملاً</span>
              </span>
              {linkSegment && (
                <select
                  value={linkRepeats}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setLinkRepeats(Number(e.target.value) as 1 | 2 | 3)}
                  className="bg-transparent text-[11px] font-bold outline-none cursor-pointer"
                  aria-label="عدد مرات تكرار ربط المقطع"
                >
                  <option value={1} style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}>1×</option>
                  <option value={2} style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}>2×</option>
                  <option value={3} style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}>3×</option>
                </select>
              )}
            </button>

            {/* Playback speed control */}
            <div
              className="rounded-xl p-2 flex items-center justify-between gap-1"
              style={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
            >
              <Gauge className="w-3.5 h-3.5 shrink-0 mr-0.5" style={{ color: 'var(--accent-primary)' }} />
              <div className="flex items-center gap-0.5 flex-1 justify-end">
                {PLAYBACK_RATES.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setPlaybackRate(rate)}
                    className="px-1.5 py-1 rounded-lg text-[10px] font-bold tabular-nums cursor-pointer transition-all"
                    style={{
                      backgroundColor: playbackRate === rate ? 'var(--accent-primary-soft)' : 'transparent',
                      color: playbackRate === rate ? 'var(--accent-primary)' : 'var(--text-muted)',
                      boxShadow: playbackRate === rate ? 'inset 0 0 0 1px var(--border-strong)' : 'none',
                    }}
                  >
                    {rate}×
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Primary Loop Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {isLoopActiveHere ? (
                <>
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer hover:brightness-110"
                    style={{
                      backgroundColor: isPlaying ? 'var(--accent-primary)' : 'var(--accent-secondary)',
                      color: isPlaying ? 'var(--accent-primary-ink)' : '#FFFFFF',
                    }}
                  >
                    {isLoading ? (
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
                    onClick={stopHifzLoop}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--badge-danger-bg)',
                      color: 'var(--badge-danger-ink)',
                      border: '1px solid var(--badge-danger-border)',
                    }}
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>إيقاف التكرار</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleStartLoop}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all hover:brightness-110"
                  style={{
                    backgroundColor: 'var(--accent-secondary)',
                    color: '#FFFFFF',
                    boxShadow: '0 8px 20px -10px rgba(59, 163, 133, 0.7)',
                  }}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>
                    ابدأ التسميع والتكرار ({toArabicDigits(fromAyah)}–{toArabicDigits(toAyah)})
                  </span>
                </button>
              )}

              {loopStatusText && (
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold animate-fade-in-up"
                  style={{
                    backgroundColor: hifzLoop.phase === 'link' ? 'var(--accent-secondary-soft)' : 'var(--accent-primary-soft)',
                    color: hifzLoop.phase === 'link' ? 'var(--accent-secondary)' : 'var(--accent-primary)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  <Volume2 className="w-3.5 h-3.5 animate-pulse" />
                  <span>{loopStatusText}</span>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowRatingPrompt((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all hover:brightness-110"
              style={{
                backgroundColor: 'var(--accent-primary-soft)',
                color: 'var(--accent-primary)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <Award className="w-3.5 h-3.5" />
              <span>تقييم حفظ المقطع</span>
            </button>
          </div>
        </div>
      </section>

      {/* Self-Rating & Spaced Repetition Card */}
      {(showRatingPrompt || lastSavedReview) && (
        <section
          className="surface-card rounded-[24px] p-4 sm:p-5 space-y-3 animate-scale-in"
          style={{
            border: '1.5px solid var(--accent-primary)',
            background: 'linear-gradient(145deg, var(--accent-primary-soft), var(--bg-elevated))',
          }}
        >
          {showRatingPrompt ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
                  <div>
                    <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                      كيف تقيّم حفظك لـ {surah.meta.name} (الآيات {toArabicDigits(fromAyah)}–{toArabicDigits(toAyah)})؟
                    </h3>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      سيُجدول هذا المقطع تلقائياً في قائمة «مراجعة اليوم» بناءً على تقييمك (محلياً في IndexedDB).
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={savingRating}
                  onClick={() => void handleSaveRating('mastered')}
                  className="rounded-2xl p-3.5 flex flex-col items-center gap-1 cursor-pointer transition-all hover:scale-[1.02] disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--accent-secondary-soft)',
                    color: 'var(--accent-secondary)',
                    border: '1.5px solid color-mix(in srgb, var(--accent-secondary) 55%, transparent)',
                  }}
                >
                  <CheckCircle2 className="w-5 h-5" />
                  <span className="text-sm font-bold">متقن</span>
                  <span className="text-[10px] opacity-85">مراجعة متباعدة أطول</span>
                </button>

                <button
                  type="button"
                  disabled={savingRating}
                  onClick={() => void handleSaveRating('review')}
                  className="rounded-2xl p-3.5 flex flex-col items-center gap-1 cursor-pointer transition-all hover:scale-[1.02] disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--accent-primary-soft)',
                    color: 'var(--accent-primary)',
                    border: '1.5px solid var(--accent-primary)',
                  }}
                >
                  <RotateCcw className="w-5 h-5" />
                  <span className="text-sm font-bold">يحتاج مراجعة</span>
                  <span className="text-[10px] opacity-85">تثبيت قريب خلال أيام</span>
                </button>

                <button
                  type="button"
                  disabled={savingRating}
                  onClick={() => void handleSaveRating('hard')}
                  className="rounded-2xl p-3.5 flex flex-col items-center gap-1 cursor-pointer transition-all hover:scale-[1.02] disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--badge-danger-bg)',
                    color: 'var(--badge-danger-ink)',
                    border: '1.5px solid var(--badge-danger-border)',
                  }}
                >
                  <Brain className="w-5 h-5" />
                  <span className="text-sm font-bold">صعب</span>
                  <span className="text-[10px] opacity-85">أولوية أولى في مراجعة اليوم</span>
                </button>
              </div>
            </>
          ) : lastSavedReview ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--accent-secondary)' }} />
                <span style={{ color: 'var(--text-primary)' }}>
                  تم حفظ تقييمك: <strong>{ratingMeta(lastSavedReview.rating).label}</strong> · موعد المراجعة القادمة:{' '}
                  <strong style={{ color: 'var(--accent-primary)' }}>{formatIntervalAr(lastSavedReview.intervalDays)}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={onExitHifz}
                className="text-[11px] font-bold underline cursor-pointer"
                style={{ color: 'var(--accent-primary)' }}
              >
                العودة للقراءة
              </button>
            </div>
          ) : null}
        </section>
      )}

      {/* Memorization Canvas: Simple Mode (Kids/Beginners) vs Advanced Mode (Adults) */}
      {levelMode === 'simple' && activeSimpleAyah ? (
        <article
          className="rounded-[28px] p-5 sm:p-9 space-y-6 transition-colors duration-300"
          style={{
            background: mushafTheme.bg,
            border: `2px solid ${mushafTheme.border}`,
            boxShadow: '0 22px 48px -24px rgba(0,0,0,0.45)',
          }}
        >
          {/* Encouraging Banner for Kids / Beginners */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: mushafTheme.border }}>
            <div className="flex items-center gap-2 text-xs font-bold" style={{ color: 'var(--accent-secondary)' }}>
              <Star className="w-4 h-4 fill-current" />
              <span>{KIDS_ENCOURAGEMENT[encouragementIdx]}</span>
            </div>
            <div className="flex items-center gap-1.5">
              {completedStars > 0 && (
                <span
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums"
                  style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)' }}
                >
                  <Star className="w-3 h-3 fill-current" />
                  <span>{toArabicDigits(completedStars)}</span>
                </span>
              )}
              <span
                className="px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums"
                style={{ backgroundColor: 'var(--bg-sunken)', color: mushafTheme.accent }}
              >
                الآية {toArabicDigits(activeSimpleAyah.numberInSurah)} ({toArabicDigits(simpleIndex + 1)}/{toArabicDigits(rangeAyahs.length)})
              </span>
            </div>
          </div>

          {/* Single Large Ayah Display (Static Basmala shown once above, never masked) */}
          {showStaticBasmala && fromAyah <= minHifzAyah && (
            <div className="text-center pb-1">
              <p
                className="font-quran text-2xl sm:text-3xl select-text"
                style={{ color: mushafTheme.accent }}
                aria-label="البسملة ثابتة خارج الإخفاء والتكرار"
              >
                {BASMALA_TEXT}
              </p>
            </div>
          )}

          <div
            className="min-h-[210px] flex flex-col items-center justify-center text-center px-2 sm:px-6 py-4"
            dir="rtl"
          >
            <p
              className="font-quran leading-[2.35]"
              style={{
                fontSize: `${effectiveFontSize}px`,
                color: mushafTheme.ink,
              }}
            >
              {renderMaskedAyah(activeSimpleAyah)}
            </p>
            <span
              className="ayah-marker mt-5"
              style={{ fontSize: '15px', minWidth: '38px', height: '38px' }}
            >
              {toArabicDigits(activeSimpleAyah.numberInSurah)}
            </span>
          </div>

          {/* Friendly Big Progress Dots */}
          <div className="flex items-center justify-center gap-1.5 flex-wrap">
            {rangeAyahs.map((a, idx) => (
              <button
                key={a.number}
                type="button"
                onClick={() => setSimpleIndex(idx)}
                aria-label={`الانتقال إلى الآية ${a.numberInSurah}`}
                className="h-2.5 rounded-full transition-all cursor-pointer"
                style={{
                  width: idx === simpleIndex ? '26px' : '10px',
                  backgroundColor:
                    idx === simpleIndex
                      ? 'var(--accent-primary)'
                      : idx < simpleIndex
                        ? 'var(--accent-secondary)'
                        : 'var(--track-subtle)',
                }}
              />
            ))}
          </div>

          {/* Large Tactile Kids Navigation Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
            <button
              type="button"
              disabled={simpleIndex <= 0}
              onClick={() => {
                const next = Math.max(0, simpleIndex - 1)
                setSimpleIndex(next)
              }}
              className="inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-30 transition-all"
              style={{
                backgroundColor: 'var(--bg-elevated-2)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <ChevronRight className="w-4 h-4" />
              <span>الآية السابقة</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const idxInSurah = surah.ayahs.findIndex((a) => a.number === activeSimpleAyah.number)
                if (idxInSurah >= 0) {
                  playAyahAtIndex(surah, idxInSurah)
                }
              }}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl text-xs sm:text-sm font-bold cursor-pointer transition-all hover:brightness-110"
              style={{
                backgroundColor: 'var(--accent-secondary)',
                color: '#FFFFFF',
              }}
            >
              <Volume2 className="w-4 h-4" />
              <span>اسمع هذه الآية</span>
            </button>

            {simpleIndex < rangeAyahs.length - 1 ? (
              <button
                type="button"
                onClick={() => {
                  setSimpleIndex((i) => Math.min(rangeAyahs.length - 1, i + 1))
                  setEncouragementIdx((e) => (e + 1) % KIDS_ENCOURAGEMENT.length)
                }}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl text-xs sm:text-sm font-bold cursor-pointer transition-all hover:brightness-110"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-ink)',
                }}
              >
                <span>الآية التالية</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setShowRatingPrompt(true)
                  setCompletedStars((s) => s + 1)
                }}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl text-xs sm:text-sm font-bold cursor-pointer transition-all hover:brightness-110"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-ink)',
                }}
              >
                <Award className="w-4 h-4" />
                <span>أتممت المقطع!</span>
              </button>
            )}
          </div>
        </article>
      ) : (
        /* Advanced Mode (Adults: Continuous Segment or Full Page View) */
        <article
          className="rounded-[28px] px-5 sm:px-9 lg:px-12 py-7 sm:py-9 transition-colors duration-300 space-y-5"
          style={{
            background: mushafTheme.bg,
            border: `1.5px solid ${mushafTheme.border}`,
            boxShadow: '0 22px 48px -24px rgba(0,0,0,0.45)',
          }}
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b text-xs font-semibold" style={{ borderColor: mushafTheme.border, color: mushafTheme.accent }}>
            <span className="font-quran text-lg font-normal">{surah.meta.name}</span>
            <span>
              المقطع: الآية {toArabicDigits(fromAyah)} إلى {toArabicDigits(toAyah)} ({toArabicDigits(rangeAyahs.length)} آيات)
            </span>
          </div>

          {/* Static Basmala shown once normally at start of surah (never masked or repeated) */}
          {showStaticBasmala && fromAyah <= minHifzAyah && (
            <div className="text-center pt-1 pb-2">
              <p
                className="font-quran text-2xl sm:text-3xl select-text"
                style={{ color: mushafTheme.accent }}
                aria-label="البسملة ثابتة خارج الإخفاء والتكرار"
              >
                {BASMALA_TEXT}
              </p>
            </div>
          )}

          <div
            className="font-quran text-justify"
            style={{
              fontSize: `${effectiveFontSize}px`,
              lineHeight: Math.max(2.35, lineHeight),
              color: mushafTheme.ink,
            }}
            dir="rtl"
          >
            {rangeAyahs.map((ayah) => {
              const isPlayingThis =
                playingSurah?.surahNumber === surah.surahNumber &&
                activePlayingAyahNumber === ayah.numberInSurah &&
                isPlaying

              return (
                <span
                  key={ayah.number}
                  className="rounded-xl px-1 py-0.5 transition-colors duration-200"
                  style={{
                    backgroundColor: isPlayingThis ? 'rgba(59, 163, 133, 0.2)' : 'transparent',
                  }}
                >
                  {renderMaskedAyah(ayah)}
                  <button
                    type="button"
                    onClick={() => {
                      const idx = surah.ayahs.findIndex((a) => a.number === ayah.number)
                      if (idx >= 0) playAyahAtIndex(surah, idx)
                    }}
                    className="ayah-marker cursor-pointer hover:scale-110 transition-transform"
                    title={`تشغيل الآية ${toArabicDigits(ayah.numberInSurah)}`}
                  >
                    {toArabicDigits(ayah.numberInSurah)}
                  </button>{' '}
                </span>
              )
            })}
          </div>
        </article>
      )}
    </div>
  )
}
