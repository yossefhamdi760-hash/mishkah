import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Bot,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Flame,
  Heart,
  Loader2,
  Moon,
  Network,
  Pin,
  PinOff,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { HIJRI_MONTHS, SACRED_MONTH_NUMBERS, type AuthenticHadithRef } from '../data/lunarData'
import { WEEKDAY_BENEFITS } from '../data/dailyBenefits'
import { getAllWorshipLogs, getLocalDateKey, toggleFastingDay } from '../db/database'
import type { AiLaunchPayload, AppSection, NavigationIntent, StudioLaunchPayload, WorshipDayLog } from '../types'
import {
  buildHijriMonthGrid,
  computeDailyPulse,
  formatFullGregorianDate,
  formatFullHijriDate,
  formatShortGregorian,
  getHijriParts,
  type LunarCalendarDay,
} from '../utils/hijriCalendar'
import { computeWorshipStats, isTodayWhiteDay } from '../utils/worshipStats'
import { ArtisticObservatory } from './ArtisticObservatory'
import { HadithInsightsSection } from './HadithInsightsSection'
import { MoonPhaseSvg } from './MoonPhaseSvg'

// Lazy-load Three.js 3D observatory only when the user enables Realistic 3D mode
const EarthMoonObservatory = lazy(() =>
  import('./EarthMoonObservatory').then((m) => ({ default: m.EarthMoonObservatory }))
)

const OBSERVATORY_MODE_KEY = 'mishkah_observatory_mode_v2'

function getInitialObservatoryMode(): 'artistic' | 'realistic' {
  try {
    const saved = localStorage.getItem(OBSERVATORY_MODE_KEY)
    if (saved === 'artistic' || saved === 'realistic') return saved
  } catch {
    // fallback
  }
  // Default to ultra-fast lightweight 2D artistic mode for instant load & zero GPU strain
  return 'artistic'
}

interface LunarHomeViewProps {
  onOpenStudio: (payload: StudioLaunchPayload) => void
  onOpenAi: (payload: AiLaunchPayload) => void
  onNavigate: (section: AppSection) => void
  onNavigateIntent?: (intent: NavigationIntent) => void
  onNotify?: (message: string, tone?: 'success' | 'info' | 'error') => void
}

const WEEKDAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']

export const LunarHomeView: React.FC<LunarHomeViewProps> = ({
  onOpenStudio,
  onOpenAi,
  onNavigate,
  onNavigateIntent,
  onNotify,
}) => {
  const today = useMemo(() => new Date(), [])
  const todayHijri = useMemo(() => getHijriParts(today), [today])
  const pulse = useMemo(() => computeDailyPulse(today), [today])

  const [viewYear, setViewYear] = useState(todayHijri.year)
  const [viewMonth, setViewMonth] = useState(todayHijri.month)
  const [selectedDay, setSelectedDay] = useState<LunarCalendarDay | null>(null)
  const [observatoryMode, setObservatoryMode] = useState<'artistic' | 'realistic'>(getInitialObservatoryMode)
  const [hoveredCalDay, setHoveredCalDay] = useState<{
    day: LunarCalendarDay
    clientX: number
    clientY: number
    pinned: boolean
  } | null>(null)
  const [copiedCalId, setCopiedCalId] = useState<string | null>(null)
  const [worshipLogs, setWorshipLogs] = useState<WorshipDayLog[]>([])
  const calCloseTimerRef = useRef<number | null>(null)

  const getDisplayOccasions = useCallback((day: LunarCalendarDay): AuthenticHadithRef[] => {
    if (day.occasions.length > 0) return day.occasions
    const wb = WEEKDAY_BENEFITS[day.gregorian.getDay()] ?? WEEKDAY_BENEFITS[0]
    const list: AuthenticHadithRef[] = [
      {
        id: `weekday-${day.gregorian.getDay()}`,
        title: wb.title,
        hadith: wb.hadith,
        source: wb.source,
        virtue: wb.virtue,
        category: 'sunnah',
        badgeLabel: wb.badgeLabel,
      },
    ]
    const mMeta = HIJRI_MONTHS.find((m) => m.number === day.hijri.month)
    if (mMeta?.virtue) {
      list.push({
        id: `month-virtue-${mMeta.number}`,
        title: `من فضائل شهر ${mMeta.name}`,
        hadith: `شهر ${mMeta.name} — ${mMeta.isSacred ? 'أحد الأشهر الحُرُم' : 'موسم خير وطاعة'}`,
        source: 'فائدة شهرية — التقويم الهجري',
        virtue: mMeta.virtue,
        category: 'sacred',
        badgeLabel: mMeta.isSacred ? 'شهر حرام' : `شهر ${mMeta.name}`,
      })
    }
    return list
  }, [])

  const cancelCalClose = useCallback(() => {
    if (calCloseTimerRef.current !== null) {
      window.clearTimeout(calCloseTimerRef.current)
      calCloseTimerRef.current = null
    }
  }, [])

  const scheduleCalClose = useCallback(() => {
    cancelCalClose()
    if (typeof document !== 'undefined' && !document.hasFocus()) return
    calCloseTimerRef.current = window.setTimeout(() => {
      setHoveredCalDay((prev) => (prev?.pinned ? prev : null))
      calCloseTimerRef.current = null
    }, 260)
  }, [cancelCalClose])

  useEffect(() => () => cancelCalClose(), [cancelCalClose])

  const handleChangeObservatoryMode = useCallback((next: 'artistic' | 'realistic') => {
    setObservatoryMode(next)
    try {
      localStorage.setItem(OBSERVATORY_MODE_KEY, next)
    } catch {
      // ignore storage errors
    }
  }, [])

  const refreshWorship = useCallback(async () => {
    const all = await getAllWorshipLogs()
    setWorshipLogs(all)
  }, [])

  useEffect(() => {
    void refreshWorship()
    const handler = () => void refreshWorship()
    window.addEventListener('mishkah:worship-updated', handler)
    return () => window.removeEventListener('mishkah:worship-updated', handler)
  }, [refreshWorship])

  const worshipStats = useMemo(
    () => computeWorshipStats(worshipLogs, null, today, 14),
    [worshipLogs, today]
  )

  const handleToggleFastToday = async () => {
    await toggleFastingDay(getLocalDateKey(today), isTodayWhiteDay(today))
    await refreshWorship()
  }

  const monthDays = useMemo(
    () => buildHijriMonthGrid(viewYear, viewMonth, today),
    [viewYear, viewMonth, today]
  )

  const viewMonthMeta = HIJRI_MONTHS.find((m) => m.number === viewMonth)
  const isViewSacred = SACRED_MONTH_NUMBERS.has(viewMonth)
  const leadingEmptySlots = monthDays[0]?.gregorian.getDay() ?? 0
  const activeOrbitalDay =
    viewYear === todayHijri.year && viewMonth === todayHijri.month ? todayHijri.day : 14

  const goPrevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1)
      setViewMonth(12)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const goNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1)
      setViewMonth(1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const getTileStyle = (day: LunarCalendarDay): React.CSSProperties => {
    if (day.primaryKind === 'major') {
      return {
        background: 'linear-gradient(145deg, rgba(212, 175, 55, 0.22), rgba(212, 175, 55, 0.07))',
        border: '1px solid rgba(212, 175, 55, 0.42)',
        color: 'var(--text-primary)',
      }
    }
    if (day.primaryKind === 'white') {
      return {
        background: 'linear-gradient(145deg, var(--badge-white-bg), transparent)',
        border: '1px solid var(--badge-white-border)',
        color: 'var(--text-primary)',
      }
    }
    if (day.primaryKind === 'sunnah') {
      return {
        background: 'linear-gradient(145deg, rgba(59, 155, 126, 0.22), rgba(59, 155, 126, 0.07))',
        border: '1px solid rgba(59, 155, 126, 0.42)',
        color: 'var(--text-primary)',
      }
    }
    if (day.primaryKind === 'sacred') {
      return {
        background: 'linear-gradient(145deg, rgba(212, 175, 55, 0.09), rgba(212, 175, 55, 0.02))',
        border: '1px solid rgba(212, 175, 55, 0.16)',
        color: 'var(--text-primary)',
      }
    }
    return {
      backgroundColor: 'var(--bg-elevated)',
      border: '1px solid var(--border-subtle)',
      color: 'var(--text-secondary)',
    }
  }

  return (
    <div className="space-y-6 sm:space-y-8 pb-nav-safe animate-fade-in-up">
      {/* =========================================================
          «نبض اليوم» Compact Single-Row Smart Ticker Bar
         ========================================================= */}
      <section className="flex flex-nowrap items-center gap-2 overflow-x-auto scrollbar-hide snap-x touch-pan-x pb-0.5 -mx-1 px-1">
        {pulse.currentSacredMonth && (
          <div
            className="snap-start shrink-0 inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold whitespace-nowrap"
            style={{
              background: 'linear-gradient(135deg, rgba(229, 193, 88, 0.24), rgba(200, 155, 60, 0.14))',
              color: 'var(--gold-text)',
              border: '1px solid var(--gold-border)',
              boxShadow: '0 0 18px -10px rgba(229, 193, 88, 0.5)',
            }}
          >
            <Sparkles className="w-3 h-3 shrink-0" />
            <span>شهر {pulse.currentSacredMonth} (حرام)</span>
          </div>
        )}

        <div
          className="snap-start shrink-0 inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-medium whitespace-nowrap surface-glass"
          style={{ color: 'var(--text-primary)' }}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#3B9B7E] shrink-0" />
          <span>
            {pulse.todayIsSunnah
              ? `اليوم: صيام ${todayHijri.weekdayName}`
              : `صيام ${pulse.nextSunnahLabel}: ${pulse.daysUntilNextSunnah === 1 ? 'غداً' : `بعد ${pulse.daysUntilNextSunnah} أيام`}`}
          </span>
        </div>

        <div
          className="snap-start shrink-0 inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-medium whitespace-nowrap surface-glass"
          style={{ color: 'var(--text-primary)' }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: 'var(--badge-white-ink)' }}
          />
          <span>
            {pulse.isCurrentlyWhiteDay
              ? 'اليوم: من الأيام البيض'
              : `الأيام البيض: ${pulse.daysUntilWhiteDays === 1 ? 'غداً' : `بعد ${pulse.daysUntilWhiteDays} أيام`}`}
          </span>
        </div>
      </section>

      {/* =========================================================
          Interactive Cosmic Observatory (Artistic 2D / Realistic 3D)
         ========================================================= */}
      <section className="space-y-4">
        {observatoryMode === 'artistic' ? (
          <ArtisticObservatory
            monthDays={monthDays}
            activeHijriDay={activeOrbitalDay}
            hijriDateLabel={formatFullHijriDate(today)}
            gregorianDateLabel={formatFullGregorianDate(today)}
            onSelectDay={(day) => setSelectedDay(day)}
            onOpenStudio={onOpenStudio}
            mode={observatoryMode}
            onChangeMode={handleChangeObservatoryMode}
          />
        ) : (
          <Suspense
            fallback={
              <div className="surface-card rounded-[28px] h-[420px] sm:h-[480px] flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-7 h-7 animate-spin" style={{ color: 'var(--accent-primary-text)' }} />
                <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  جارٍ تحميل المرصد ثلاثي الأبعاد...
                </span>
              </div>
            }
          >
            <EarthMoonObservatory
              monthDays={monthDays}
              activeHijriDay={activeOrbitalDay}
              hijriDateLabel={formatFullHijriDate(today)}
              gregorianDateLabel={formatFullGregorianDate(today)}
              onSelectDay={(day) => setSelectedDay(day)}
              onOpenStudio={onOpenStudio}
              mode={observatoryMode}
              onChangeMode={handleChangeObservatoryMode}
            />
          </Suspense>
        )}

        {/* Compact «إنجازي ووردي» Personal Worship Summary Card */}
        <div
          className="surface-glass rounded-[22px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{ border: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <span
              className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--accent-secondary-soft)',
                color: 'var(--accent-secondary)',
                border: '1px solid color-mix(in srgb, var(--accent-secondary) 32%, transparent)',
              }}
            >
              <Flame className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  إنجازي ووردي
                </h2>
                <span
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full tabular-nums"
                  style={{
                    backgroundColor: 'var(--gold-soft)',
                    color: 'var(--gold-text)',
                    border: '1px solid var(--gold-border)',
                  }}
                >
                  سلسلة {worshipStats.currentStreak} يوم
                </span>
              </div>
              <p className="text-[11.5px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                اليوم: {worshipStats.todayLog?.ayahsRead ?? 0} آية · {worshipStats.todayLog?.adhkarCompleted.length ?? 0} أذكار · {worshipStats.todayLog?.tasbeehCount ?? 0} تسبيحة
                <span className="hidden sm:inline" style={{ color: 'var(--text-muted)' }}> — محفوظ محلياً بخصوصية</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleToggleFastToday()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold cursor-pointer transition-all hover:brightness-110 active:scale-[0.98]"
              style={{
                backgroundColor: worshipStats.todayLog?.fasted ? 'var(--accent-secondary)' : 'var(--accent-secondary-soft)',
                color: worshipStats.todayLog?.fasted ? '#FFFFFF' : 'var(--accent-secondary)',
                border: '1px solid color-mix(in srgb, var(--accent-secondary) 42%, transparent)',
              }}
            >
              {worshipStats.todayLog?.fasted ? <Check className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{worshipStats.todayLog?.fasted ? 'صمتُ اليوم ✓' : 'صمتُ اليوم'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('wird')}
              className="px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold cursor-pointer transition-all hover:brightness-110"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              السجل الكامل
            </button>
          </div>
        </div>

        {/* Quick Pillars Navigation Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3">
          {[
            { id: 'quran' as AppSection, title: 'المصحف الشريف', sub: '١١٤ سورة بالرسم العثماني', icon: BookOpen, color: '#E5C158' },
            { id: 'prayer' as AppSection, title: 'المواقيت والسنن', sub: 'مسار الشمس والقبلة', icon: Compass, color: '#B8D7FF' },
            { id: 'adhkar' as AppSection, title: 'محراب الأذكار', sub: 'أذكار موثقة ومسبحة هادئة', icon: Heart, color: '#4FD1A5' },
            { id: 'isnad' as AppSection, title: 'شبكة الأحاديث', sub: 'فضاء حيّ للأسانيد والرواة', icon: Network, color: '#C5B3FF' },
            { id: 'verify' as AppSection, title: 'مرصد التثبت', sub: 'منتشر ولا يصح', icon: ShieldCheck, color: '#FFB3C0' },
          ].map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="group flex items-center gap-3 p-3.5 sm:p-4 rounded-2xl text-right cursor-pointer transition-all duration-200 hover:-translate-y-0.5 surface-glass"
                style={{ border: '1px solid var(--border-subtle)' }}
              >
                <span
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105"
                  style={{
                    backgroundColor: `${item.color}1C`,
                    color: item.color,
                    border: `1px solid ${item.color}38`,
                  }}
                >
                  <Icon className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs sm:text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                    {item.title}
                  </div>
                  <div className="text-[10.5px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {item.sub}
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* =========================================================
          Curated Hadith Insights & Explanations Feed
         ========================================================= */}
      <HadithInsightsSection
        onOpenStudio={onOpenStudio}
        onNavigateIntent={onNavigateIntent}
        onNotify={onNotify}
      />

      {/* =========================================================
          Interactive 12-Month Hijri Lunar Map
         ========================================================= */}
      <section className="surface-card rounded-[26px] p-5 sm:p-7 space-y-5">
        {/* Calendar Header & Month Navigation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="font-reading text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
                {viewMonthMeta?.name} {viewYear} هـ
              </h2>
              {isViewSacred && (
                <span
                  className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full"
                  style={{
                    backgroundColor: 'rgba(212, 175, 55, 0.16)',
                    color: 'var(--accent-primary-text)',
                    border: '1px solid rgba(212, 175, 55, 0.36)',
                  }}
                >
                  شهر حرام
                </span>
              )}
            </div>
            <p className="text-xs mt-1 max-w-2xl" style={{ color: 'var(--text-muted)' }}>
              {viewMonthMeta?.virtue || 'اضغط على أي يوم لاستعراض فائدته والحديث الصحيح المخرّج وصناعة بطاقة تذكير.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="الشهر السابق"
              className="p-2 rounded-xl transition-all cursor-pointer hover:brightness-110"
              style={{
                backgroundColor: 'var(--bg-elevated-2)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setViewYear(todayHijri.year)
                setViewMonth(todayHijri.month)
              }}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all hover:brightness-110"
              style={{
                backgroundColor: 'var(--accent-primary-soft)',
                color: 'var(--accent-primary-text)',
                border: '1px solid var(--border-strong)',
              }}
            >
              اليوم
            </button>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="الشهر التالي"
              className="p-2 rounded-xl transition-all cursor-pointer hover:brightness-110"
              style={{
                backgroundColor: 'var(--bg-elevated-2)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 12 Hijri Month Quick Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {HIJRI_MONTHS.map((m) => {
            const active = m.number === viewMonth
            return (
              <button
                key={m.number}
                type="button"
                onClick={() => setViewMonth(m.number)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-medium whitespace-nowrap transition-all cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-sunken)',
                  color: active ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
                  border: active ? '1px solid transparent' : '1px solid var(--border-subtle)',
                }}
              >
                {m.isSacred && (
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: active ? 'var(--accent-primary-ink)' : 'var(--accent-primary)' }}
                  />
                )}
                <span>{m.name}</span>
              </button>
            )
          })}
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 gap-2 text-center pt-1">
          {WEEKDAYS_AR.map((wd) => (
            <div key={wd} className="text-[10.5px] sm:text-xs font-medium py-1" style={{ color: 'var(--text-muted)' }}>
              {wd}
            </div>
          ))}
        </div>

        {/* Days Grid */}
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
          {Array.from({ length: leadingEmptySlots }).map((_, i) => (
            <div key={`empty-${i}`} className="aspect-square sm:aspect-[1.15/1]" />
          ))}

          {monthDays.map((day) => {
            return (
              <button
                key={`${day.hijri.year}-${day.hijri.month}-${day.hijri.day}`}
                type="button"
                onClick={(e) => {
                  cancelCalClose()
                  // On touch / narrow screens open the smooth Bottom Sheet directly
                  if (typeof window !== 'undefined' && window.innerWidth < 768) {
                    setHoveredCalDay(null)
                    setSelectedDay(day)
                    return
                  }
                  setHoveredCalDay({ day, clientX: e.clientX, clientY: e.clientY, pinned: true })
                }}
                onMouseEnter={(e) => {
                  if (typeof window !== 'undefined' && window.innerWidth < 768) return
                  cancelCalClose()
                  setHoveredCalDay((prev) =>
                    prev?.pinned ? prev : { day, clientX: e.clientX, clientY: e.clientY, pinned: false }
                  )
                }}
                onMouseLeave={scheduleCalClose}
                className="relative rounded-xl sm:rounded-2xl p-1.5 sm:p-2.5 flex flex-col justify-between text-right transition-all duration-200 aspect-square sm:aspect-[1.15/1] cursor-pointer hover:-translate-y-0.5 hover:brightness-110 active:scale-95"
                style={{
                  ...getTileStyle(day),
                  outline: day.isToday ? '2px solid var(--accent-primary)' : 'none',
                  outlineOffset: '1px',
                }}
              >
                <div className="flex items-start justify-between gap-1 w-full">
                  <span className="text-sm sm:text-lg font-bold tabular-nums leading-none">
                    {day.hijri.day}
                  </span>
                  {day.isToday && (
                    <span
                      className="text-[8.5px] sm:text-[9px] font-bold px-1.5 py-0.5 rounded-full hidden sm:inline"
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        color: 'var(--accent-primary-ink)',
                      }}
                    >
                      اليوم
                    </span>
                  )}
                </div>

                <div className="flex items-end justify-between gap-1 w-full mt-auto">
                  <span className="text-[8.5px] sm:text-[10px] opacity-60 hidden sm:inline truncate">
                    {formatShortGregorian(day.gregorian)}
                  </span>
                  <div className="flex items-center gap-1 mr-auto sm:mr-0">
                    {day.primaryKind === 'major' && (
                      <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#D4AF37] shadow-[0_0_8px_rgba(212,175,55,0.8)]" />
                    )}
                    {day.isWhiteDay && (
                      <span
                        className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full"
                        style={{ backgroundColor: 'var(--badge-white-ink)' }}
                      />
                    )}
                    {day.isMondayOrThursday && (
                      <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#3B9B7E]" />
                    )}
                  </div>
                </div>
              </button>
            )
          })}
        </div>

        {/* Color Legend */}
        <div
          className="flex flex-wrap items-center justify-center sm:justify-start gap-x-5 gap-y-2 pt-4 border-t text-[11px]"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-md bg-[#D4AF37]/30 border border-[#D4AF37]/70" />
            <span>الأشهر الحُرُم والمواسم الكبرى (عرفة، عاشوراء، رمضان، العشر)</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-md bg-[#3B9B7E]/30 border border-[#3B9B7E]/70" />
            <span>صيام الاثنين والخميس</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span
              className="w-3 h-3 rounded-md border"
              style={{
                backgroundColor: 'var(--badge-white-bg)',
                borderColor: 'var(--badge-white-border)',
              }}
            />
            <span>الأيام البيض (13 · 14 · 15)</span>
          </span>
        </div>
      </section>

      {/* Instant / Pinnable Floating Hadith Tooltip for Lunar Calendar */}
      {hoveredCalDay && (
        <div
          className="pointer-events-auto fixed z-[80] rounded-2xl p-3.5 text-right transition-opacity duration-100"
          style={{
            left: Math.min(
              Math.max(12, hoveredCalDay.clientX - 148),
              (typeof window !== 'undefined' ? window.innerWidth : 1200) - 308
            ),
            top:
              hoveredCalDay.clientY < 220
                ? hoveredCalDay.clientY + 18
                : Math.max(16, hoveredCalDay.clientY - (hoveredCalDay.pinned ? 228 : 168)),
            width: 296,
            backgroundColor: 'var(--glass-tooltip-bg)',
            border: hoveredCalDay.pinned ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-strong)',
            boxShadow: 'var(--shadow-float)',
          }}
          onMouseEnter={cancelCalClose}
          onMouseLeave={scheduleCalClose}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
              {hoveredCalDay.day.hijri.day} {hoveredCalDay.day.hijri.monthName} {hoveredCalDay.day.hijri.year} هـ
            </span>
            <div className="flex items-center gap-1">
              {hoveredCalDay.pinned ? (
                <>
                  <button
                    type="button"
                    onClick={() => setHoveredCalDay((prev) => (prev ? { ...prev, pinned: false } : null))}
                    className="p-1 rounded-lg cursor-pointer hover:brightness-125"
                    style={{ color: 'var(--accent-primary-text)' }}
                    title="إلغاء التثبيت"
                    aria-label="إلغاء التثبيت"
                  >
                    <PinOff className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setHoveredCalDay(null)}
                    className="p-1 rounded-lg cursor-pointer hover:brightness-125"
                    style={{ color: 'var(--text-muted)' }}
                    title="إغلاق"
                    aria-label="إغلاق"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  <Pin className="w-2.5 h-2.5" /> {hoveredCalDay.day.hijri.weekdayName}
                </span>
              )}
            </div>
          </div>
          {hoveredCalDay.day.occasions.length > 0 ? (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                  style={{
                    backgroundColor:
                      hoveredCalDay.day.occasions[0].category === 'sunnah'
                        ? 'var(--accent-secondary-soft)'
                        : hoveredCalDay.day.occasions[0].category === 'white'
                          ? 'var(--badge-white-bg)'
                          : 'var(--accent-primary-soft)',
                    color:
                      hoveredCalDay.day.occasions[0].category === 'sunnah'
                        ? 'var(--accent-secondary)'
                        : hoveredCalDay.day.occasions[0].category === 'white'
                          ? 'var(--badge-white-ink)'
                          : 'var(--accent-primary)',
                  }}
                >
                  {hoveredCalDay.day.occasions[0].badgeLabel}
                </span>
              </div>
              <p className="font-reading text-[13.5px] leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                {hoveredCalDay.pinned
                  ? hoveredCalDay.day.occasions[0].hadith
                  : hoveredCalDay.day.occasions[0].hadith.length > 94
                    ? `${hoveredCalDay.day.occasions[0].hadith.slice(0, 94).replace(/\s+\S*$/, '')}…»`
                    : hoveredCalDay.day.occasions[0].hadith}
              </p>
              {hoveredCalDay.pinned ? (
                <>
                  <div className="text-[10px] font-medium" style={{ color: 'var(--accent-primary-text)' }}>
                    {hoveredCalDay.day.occasions[0].source}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    <button
                      type="button"
                      onClick={() => {
                        const occ = hoveredCalDay.day.occasions[0]
                        void navigator.clipboard.writeText(`${occ.hadith}\n(${occ.source})`).then(() => {
                          setCopiedCalId(occ.id)
                          window.setTimeout(() => setCopiedCalId(null), 1600)
                        })
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10.5px] font-medium cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      {copiedCalId === hoveredCalDay.day.occasions[0].id ? (
                        <Check className="w-3 h-3 text-[#3BA385]" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedCalId === hoveredCalDay.day.occasions[0].id ? 'نُسخ' : 'نسخ'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const occ = hoveredCalDay.day.occasions[0]
                        onOpenStudio({
                          quote: occ.hadith.replace(/^[«"]|[»"]$/g, ''),
                          bookTitle: occ.title,
                          author: occ.source,
                          template: 'lunar',
                          accent: occ.category === 'sunnah' ? 'emerald' : 'gold',
                          badgeLabel: `${hoveredCalDay.day.hijri.day} ${hoveredCalDay.day.hijri.monthName} · ${occ.badgeLabel}`,
                        })
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10.5px] font-semibold cursor-pointer"
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        color: 'var(--accent-primary-ink)',
                      }}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>للاستوديو</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDay(hoveredCalDay.day)
                        setHoveredCalDay(null)
                      }}
                      className="px-2 py-1.5 rounded-lg text-[10.5px] font-medium cursor-pointer mr-auto"
                      style={{ color: 'var(--accent-primary-text)' }}
                    >
                      التفاصيل ←
                    </button>
                  </div>
                </>
              ) : (
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  اضغط لتثبيت البطاقة أو تحويلها للاستوديو
                </div>
              )}
            </div>
          ) : (
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {formatShortGregorian(hoveredCalDay.day.gregorian)} · يوم عادي من الشهر القمري
            </p>
          )}
        </div>
      )}

      {/* =========================================================
          Smooth Bottom Sheet (Mobile) / Slide-over Drawer (Desktop)
          for Selected Hijri Day & Daily Benefit
         ========================================================= */}
      <div
        className={`fixed inset-0 z-[90] mishkah-backdrop ${
          selectedDay
            ? 'bg-black/68 opacity-100 pointer-events-auto'
            : 'bg-black/0 opacity-0 pointer-events-none'
        }`}
        onClick={() => setSelectedDay(null)}
        aria-hidden={!selectedDay}
      >
        <aside
          className={`fixed bottom-0 inset-x-0 max-h-[85dvh] rounded-t-[28px] md:rounded-none md:top-0 md:left-0 md:right-auto md:bottom-0 md:w-full md:max-w-md md:max-h-none surface-card flex flex-col transition-all duration-300 ease-out ${
            selectedDay
              ? 'translate-y-0 md:translate-y-0 md:translate-x-0 opacity-100'
              : 'translate-y-full md:translate-y-0 md:-translate-x-full opacity-0'
          }`}
          style={{
            borderTop: '1px solid var(--border-strong)',
            borderRight: '1px solid var(--border-subtle)',
            boxShadow: 'var(--shadow-float)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {selectedDay && (
            <>
              {/* Mobile drag handle indicator */}
              <div className="md:hidden pt-2.5 pb-0.5 flex justify-center shrink-0">
                <span className="w-11 h-1.5 rounded-full" style={{ backgroundColor: 'var(--track-subtle)' }} />
              </div>

              <div className="px-5 sm:px-6 py-4 sm:py-5 flex items-start justify-between gap-3 border-b shrink-0" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center gap-3.5">
                  <MoonPhaseSvg hijriDay={selectedDay.hijri.day} size={48} />
                  <div>
                    <div className="text-[11px] font-medium" style={{ color: 'var(--accent-primary-text)' }}>
                      {selectedDay.hijri.weekdayName} · {formatShortGregorian(selectedDay.gregorian)}
                    </div>
                    <h3 className="font-reading text-2xl font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                      {selectedDay.hijri.day} {selectedDay.hijri.monthName} {selectedDay.hijri.year} هـ
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDay(null)}
                  className="p-2 rounded-xl cursor-pointer hover:brightness-110"
                  style={{
                    backgroundColor: 'var(--bg-elevated-2)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                  aria-label="إغلاق"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div
                className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4"
                style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
              >
                {getDisplayOccasions(selectedDay).map((occ) => (
                  <article
                    key={occ.id}
                    className="rounded-2xl p-4 sm:p-5 space-y-3"
                    style={{
                      backgroundColor: 'var(--bg-sunken)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-[10.5px] font-semibold px-2.5 py-1 rounded-full"
                        style={{
                          backgroundColor:
                            occ.category === 'sunnah'
                              ? 'var(--accent-secondary-soft)'
                              : occ.category === 'white'
                                ? 'var(--badge-white-bg)'
                                : 'var(--accent-primary-soft)',
                          color:
                            occ.category === 'sunnah'
                              ? 'var(--accent-secondary)'
                              : occ.category === 'white'
                                ? 'var(--badge-white-ink)'
                                : 'var(--accent-primary)',
                        }}
                      >
                        {occ.badgeLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(`${occ.hadith}\n(${occ.source})`).then(() => {
                            setCopiedCalId(occ.id)
                            onNotify?.('نُسخ الحديث بنجاح', 'success')
                            window.setTimeout(() => setCopiedCalId(null), 1600)
                          })
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-medium cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          color: 'var(--text-secondary)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        {copiedCalId === occ.id ? (
                          <Check className="w-3 h-3 text-[#3BA385]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedCalId === occ.id ? 'نُسخ' : 'نسخ'}</span>
                      </button>
                    </div>

                    <h4 className="font-reading text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                      {occ.title}
                    </h4>

                    <p className="text-xs sm:text-[13px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {occ.virtue}
                    </p>

                    <blockquote
                      className="font-reading text-lg leading-[1.85] pr-3.5 py-2.5 rounded-l-xl"
                      style={{
                        borderRight: '2.5px solid var(--accent-primary)',
                        backgroundColor: 'var(--accent-primary-soft)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {occ.hadith}
                    </blockquote>

                    <p className="text-[11px] font-medium" style={{ color: 'var(--accent-primary-text)' }}>
                      التخريج: {occ.source}
                    </p>

                    <div className="grid grid-cols-2 gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          onOpenStudio({
                            quote: occ.hadith.replace(/^[«"]|[»"]$/g, ''),
                            bookTitle: occ.title,
                            author: occ.source,
                            template: 'lunar',
                            accent: occ.category === 'sunnah' ? 'emerald' : 'gold',
                            badgeLabel: `${selectedDay.hijri.day} ${selectedDay.hijri.monthName} · ${occ.badgeLabel}`,
                          })
                        }}
                        className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold cursor-pointer transition-all hover:brightness-110"
                        style={{
                          backgroundColor: 'var(--accent-primary)',
                          color: 'var(--accent-primary-ink)',
                        }}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>بطاقة تذكير</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onOpenAi({
                            contextText: `${occ.hadith}\n(${occ.source})`,
                            contextTitle: occ.title,
                            autoPrompt: 'explain',
                          })
                        }}
                        className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold cursor-pointer transition-all hover:brightness-110"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          color: 'var(--text-primary)',
                          border: '1px solid var(--border-strong)',
                        }}
                      >
                        <Bot className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary-text)' }} />
                        <span>المُعين الذكي</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  )
}
