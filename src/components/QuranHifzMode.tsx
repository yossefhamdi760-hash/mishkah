import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  Award,
  Brain,
  CheckCircle2,
  EyeOff,
  HelpCircle,
  ListChecks,
  Puzzle,
  Repeat1,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react'
import {
  getHifzModeProgressForSurah,
  recordHifzModeSession,
  recordHifzReview,
} from '../db/database'
import { toArabicDigits } from '../services/quranApi'
import type {
  CachedSurah,
  HifzModeId,
  HifzModeProgress,
  HifzRating,
  SurahSummary,
} from '../types'
import { DownloadSurahButton } from './DownloadSurahButton'
import { useQuranAudio } from './QuranAudioPlayer'
import {
  AudioLoopSession,
  SmartBlurSession,
} from './hifz/HifzBlurAndAudioModes'
import {
  ArrangeAyahSession,
  CompleteAyahSession,
  MissingWordSession,
  type MushafThemeStyle,
  type SessionResult,
} from './hifz/HifzQuizModes'

interface QuranHifzModeProps {
  surah: CachedSurah
  allSurahs?: SurahSummary[]
  onSwitchSurah?: (surahNumber: number) => void
  initialFromAyah?: number
  initialToAyah?: number
  baseFontSize: number
  lineHeight: number
  mushafTheme: MushafThemeStyle
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void
  onDownloaded?: (surahNumber: number) => void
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
    accent: '#D4AF37',
    softBg: 'rgba(212, 175, 55, 0.14)',
    border: 'rgba(212, 175, 55, 0.42)',
    icon: ListChecks,
  },
  {
    id: 'arrange',
    title: 'رتّب الآية',
    subtitle: 'رتّب بطاقات الكلمات المبعثرة مع زر تراجع وتلميح للكلمة التالية',
    badge: 'تفاعلي ممتع',
    accent: '#38BDF8',
    softBg: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.42)',
    icon: Puzzle,
  },
  {
    id: 'missing',
    title: 'الكلمة المفقودة',
    subtitle: 'املأ الفراغ بالكلمة المحورية الصحيحة من 4 خيارات دقيقة',
    badge: 'تثبيت الحفظ',
    accent: '#F59E0B',
    softBg: 'rgba(245, 158, 11, 0.14)',
    border: 'rgba(245, 158, 11, 0.42)',
    icon: HelpCircle,
  },
  {
    id: 'blur',
    title: 'المصحف المموّه الذكي',
    subtitle: 'تمويه CSS ناعم (25% / 50% / أول كلمة / كامل) مع كشف باللمس',
    badge: 'قراءة غيباً',
    accent: '#A78BFA',
    softBg: 'rgba(167, 139, 250, 0.14)',
    border: 'rgba(167, 139, 250, 0.42)',
    icon: EyeOff,
  },
  {
    id: 'audio',
    title: 'التكرار والربط الصوتي',
    subtitle: 'تكرار ذكي (1/3/5/7) مع ربط المقطع وتظليل الآية المقروءة',
    badge: 'صوت متقن',
    accent: '#3BA385',
    softBg: 'rgba(59, 163, 133, 0.15)',
    border: 'rgba(59, 163, 133, 0.45)',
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

export const QuranHifzMode: React.FC<QuranHifzModeProps> = ({
  surah,
  allSurahs = [],
  onSwitchSurah,
  initialFromAyah,
  initialToAyah,
  baseFontSize,
  lineHeight,
  mushafTheme,
  onNotify,
  onDownloaded,
  onExitHifz,
}) => {
  const { reciter, stopHifzLoop } = useQuranAudio()
  const maxAyah = surah.ayahs.length

  const [fromAyah, setFromAyah] = useState(() =>
    initialFromAyah && initialFromAyah >= 1 && initialFromAyah <= maxAyah ? initialFromAyah : 1
  )
  const [toAyah, setToAyah] = useState(() => {
    const start =
      initialFromAyah && initialFromAyah >= 1 && initialFromAyah <= maxAyah ? initialFromAyah : 1
    if (initialToAyah && initialToAyah >= start && initialToAyah <= maxAyah) return initialToAyah
    return Math.min(maxAyah, maxAyah <= 10 ? maxAyah : start + 4)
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

  // Sync range when surah changes
  useEffect(() => {
    const start =
      initialFromAyah && initialFromAyah >= 1 && initialFromAyah <= surah.ayahs.length
        ? initialFromAyah
        : 1
    const end =
      initialToAyah && initialToAyah >= start && initialToAyah <= surah.ayahs.length
        ? initialToAyah
        : Math.min(surah.ayahs.length, surah.ayahs.length <= 10 ? surah.ayahs.length : start + 4)
    setFromAyah(start)
    setToAyah(end)
    setRoundResult(null)
    setRatingSaved(null)
    setProgress({ done: 0, total: 0, correct: 0 })
    setRoundSeed(Date.now())
  }, [surah.surahNumber, surah.ayahs.length, initialFromAyah, initialToAyah])

  // Load saved per-mode mastery stats for this surah from IndexedDB
  const refreshModeProgress = useCallback(async () => {
    const list = await getHifzModeProgressForSurah(surah.surahNumber)
    const map: Record<string, HifzModeProgress> = {}
    for (const item of list) map[item.mode] = item
    setProgressMap(map)
  }, [surah.surahNumber])

  useEffect(() => {
    void refreshModeProgress()
    const onUpdated = () => void refreshModeProgress()
    window.addEventListener('mishkah:hifz-updated', onUpdated)
    return () => window.removeEventListener('mishkah:hifz-updated', onUpdated)
  }, [refreshModeProgress])

  const handleRangeChange = (nextFrom: number, nextTo: number) => {
    const safeFrom = Math.max(1, Math.min(maxAyah, nextFrom))
    const safeTo = Math.max(safeFrom, Math.min(maxAyah, nextTo))
    setFromAyah(safeFrom)
    setToAyah(safeTo)
  }

  const startMode = (mode: HifzModeId) => {
    stopHifzLoop()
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
    setRoundResult(null)
    setRatingSaved(null)
  }

  const handleRoundComplete = useCallback(
    (result: SessionResult) => {
      stopHifzLoop()
      setRoundResult(result)
      if (activeMode) {
        void recordHifzModeSession({
          surahNumber: surah.surahNumber,
          mode: activeMode,
          correct: result.correct,
          total: result.total,
        })
      }
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    [activeMode, surah.surahNumber, stopHifzLoop]
  )

  const handleSelfRate = async (rating: HifzRating) => {
    setSavingRating(true)
    try {
      await recordHifzReview({
        surahNumber: surah.surahNumber,
        surahName: surah.meta.name,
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

  return (
    <div className="space-y-4 max-w-4xl mx-auto animate-fade-in-up">
      {/* =========================================================
          Hub Header: Surah & Range Picker + Offline Download
         ========================================================= */}
      <section
        className="surface-card rounded-[24px] p-4 sm:p-5 space-y-4"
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
              <Brain className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                وضع الحفظ التفاعلي · {surah.meta.name}
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {surah.surahNumber === 1
                  ? 'الفاتحة: البسملة هي الآية الأولى · 5 أوضاع تحفيظ ممتعة'
                  : surah.surahNumber === 9
                    ? 'سورة التوبة (بدون بسملة) · 5 أوضاع تحفيظ ممتعة'
                    : 'البسملة ثابتة خارج التمارين والتكرار · 5 أوضاع تحفيظ ممتعة'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeMode && (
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

        {/* Surah + Ayah Range Picker (shown in hub or easily adjusted) */}
        {!activeMode && (
          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-center pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {allSurahs.length > 0 && onSwitchSurah && (
                <select
                  value={surah.surahNumber}
                  onChange={(e) => onSwitchSurah(Number(e.target.value))}
                  aria-label="اختيار السورة للحفظ"
                  className="px-3 py-2 rounded-xl text-xs font-bold outline-none cursor-pointer min-w-[160px]"
                  style={{
                    backgroundColor: 'var(--bg-sunken)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  {allSurahs.map((s) => (
                    <option
                      key={s.number}
                      value={s.number}
                      style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                    >
                      {toArabicDigits(s.number)}. {s.name} ({toArabicDigits(s.numberOfAyahs)} آية)
                    </option>
                  ))}
                </select>
              )}

              <div
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl"
                style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
              >
                <label className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  من آية
                </label>
                <input
                  type="number"
                  min={1}
                  max={maxAyah}
                  value={fromAyah}
                  onChange={(e) => handleRangeChange(Number(e.target.value) || 1, toAyah)}
                  className="w-14 px-2 py-1 rounded-lg text-xs font-bold text-center tabular-nums outline-none"
                  style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                />
                <label className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  إلى
                </label>
                <input
                  type="number"
                  min={fromAyah}
                  max={maxAyah}
                  value={toAyah}
                  onChange={(e) => handleRangeChange(fromAyah, Number(e.target.value) || fromAyah)}
                  className="w-14 px-2 py-1 rounded-lg text-xs font-bold text-center tabular-nums outline-none"
                  style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                />
              </div>
            </div>

            {/* Quick range chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleRangeChange(1, maxAyah)}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
                style={{
                  backgroundColor: fromAyah === 1 && toAyah === maxAyah ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                  color: fromAyah === 1 && toAyah === maxAyah ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                كامل السورة
              </button>
              {maxAyah > 5 && (
                <>
                  <button
                    type="button"
                    onClick={() => handleRangeChange(1, Math.min(5, maxAyah))}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}
                  >
                    أول ٥
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRangeChange(Math.max(1, maxAyah - 4), maxAyah)}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}
                  >
                    آخر ٥
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Active Session Top Progress Bar */}
        {activeMode && !roundResult && isQuizMode && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="inline-flex items-center gap-1.5" style={{ color: activeModeDef?.accent ?? 'var(--accent-primary)' }}>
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
                  background: `linear-gradient(90deg, ${activeModeDef?.accent ?? 'var(--accent-primary)'}, var(--accent-secondary))`,
                }}
              />
            </div>
          </div>
        )}
      </section>

      {/* =========================================================
          HUB SCREEN: 5 Interactive Mode Cards
         ========================================================= */}
      {!activeMode ? (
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
      ) : roundResult ? (
        /* =========================================================
           Celebration & Accuracy Summary Card (End of Round)
           ========================================================= */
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
              <div className="text-2xl font-bold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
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

          {/* Local Spaced Repetition Self-Rating */}
          <div className="space-y-3 pt-2 border-t max-w-lg mx-auto" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="text-xs font-bold flex items-center justify-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
              <Award className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
              <span>{ratingSaved ? 'تم جدولة المراجعة المتباعدة بنجاح!' : 'قيّم مستوى إتقانك لحفظه في «مراجعة اليوم»:'}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'mastered', label: 'متقن', color: 'var(--accent-secondary)', bg: 'var(--accent-secondary-soft)' },
                  { id: 'review', label: 'يحتاج مراجعة', color: 'var(--accent-primary)', bg: 'var(--accent-primary-soft)' },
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
            <button
              type="button"
              onClick={() => startMode(activeMode)}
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
      ) : activeMode === 'complete' ? (
        <CompleteAyahSession
          key={`complete-${surah.surahNumber}-${fromAyah}-${toAyah}-${roundSeed}`}
          surah={surah}
          fromAyah={fromAyah}
          toAyah={toAyah}
          roundSeed={roundSeed}
          mushafTheme={mushafTheme}
          baseFontSize={baseFontSize}
          onProgress={(done, total, correct) => setProgress({ done, total, correct })}
          onComplete={handleRoundComplete}
        />
      ) : activeMode === 'arrange' ? (
        <ArrangeAyahSession
          key={`arrange-${surah.surahNumber}-${fromAyah}-${toAyah}-${roundSeed}`}
          surah={surah}
          fromAyah={fromAyah}
          toAyah={toAyah}
          roundSeed={roundSeed}
          mushafTheme={mushafTheme}
          baseFontSize={baseFontSize}
          onProgress={(done, total, correct) => setProgress({ done, total, correct })}
          onComplete={handleRoundComplete}
        />
      ) : activeMode === 'missing' ? (
        <MissingWordSession
          key={`missing-${surah.surahNumber}-${fromAyah}-${toAyah}-${roundSeed}`}
          surah={surah}
          fromAyah={fromAyah}
          toAyah={toAyah}
          roundSeed={roundSeed}
          mushafTheme={mushafTheme}
          baseFontSize={baseFontSize}
          onProgress={(done, total, correct) => setProgress({ done, total, correct })}
          onComplete={handleRoundComplete}
        />
      ) : activeMode === 'blur' ? (
        <SmartBlurSession
          key={`blur-${surah.surahNumber}-${fromAyah}-${toAyah}`}
          surah={surah}
          fromAyah={fromAyah}
          toAyah={toAyah}
          baseFontSize={baseFontSize}
          lineHeight={lineHeight}
          mushafTheme={mushafTheme}
          onMarkComplete={handleRoundComplete}
        />
      ) : (
        <AudioLoopSession
          key={`audio-${surah.surahNumber}-${fromAyah}-${toAyah}`}
          surah={surah}
          fromAyah={fromAyah}
          toAyah={toAyah}
          baseFontSize={baseFontSize}
          lineHeight={lineHeight}
          mushafTheme={mushafTheme}
          onDownloaded={onDownloaded}
          onNotify={onNotify}
          onComplete={handleRoundComplete}
        />
      )}
    </div>
  )
}
