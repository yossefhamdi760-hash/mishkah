import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Award,
  BookOpen,
  Check,
  Flame,
  Heart,
  Lock,
  Moon,
  Plus,
  Shield,
  Sparkles,
} from 'lucide-react'
import {
  getAllWorshipLogs,
  getKhatmahPlan,
  getLocalDateKey,
  logManualQuranProgress,
  toggleFastingDay,
} from '../db/database'
import type { AppSection, KhatmahPlan, WorshipDayLog } from '../types'
import { formatFullHijriDate, getHijriParts } from '../utils/hijriCalendar'
import {
  computeWorshipStats,
  isTodayWhiteDay,
  type HeatmapCell,
  type WorshipBadge,
} from '../utils/worshipStats'
import { useNumerals } from '../utils/numerals'
import { HadithWirdSection } from './HadithWirdSection'

interface WirdViewProps {
  onNavigate: (section: AppSection) => void
  onNavigateToIsnad?: (narratorId: string) => void
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void
}

const BADGE_ICONS: Record<WorshipBadge['icon'], React.ComponentType<{ className?: string }>> = {
  flame: Flame,
  book: BookOpen,
  moon: Moon,
  award: Award,
  heart: Heart,
  sparkles: Sparkles,
}

export const WirdView: React.FC<WirdViewProps> = ({ onNavigate, onNavigateToIsnad, onNotify }) => {
  const { fmt } = useNumerals()
  const [logs, setLogs] = useState<WorshipDayLog[]>([])
  const [khatmahPlan, setKhatmahPlan] = useState<KhatmahPlan | null>(null)
  const [heatmapRange, setHeatmapRange] = useState<'6m' | '1y'>('1y')
  const [hoveredCell, setHoveredCell] = useState<HeatmapCell | null>(null)
  const [activeTab, setActiveTab] = useState<'all' | 'hadith' | 'worship'>('all')

  const refresh = useCallback(async () => {
    const [allLogs, plan] = await Promise.all([getAllWorshipLogs(), getKhatmahPlan()])
    setLogs(allLogs)
    setKhatmahPlan(plan)
  }, [])

  useEffect(() => {
    void refresh()
    const handler = () => void refresh()
    window.addEventListener('mishkah:worship-updated', handler)
    window.addEventListener('mishkah:khatmah-updated', handler)
    return () => {
      window.removeEventListener('mishkah:worship-updated', handler)
      window.removeEventListener('mishkah:khatmah-updated', handler)
    }
  }, [refresh])

  const today = useMemo(() => new Date(), [])
  const todayHijri = useMemo(() => getHijriParts(today), [today])
  const isSunnahFastDay =
    todayHijri.weekdayIndex === 1 || todayHijri.weekdayIndex === 4 || isTodayWhiteDay(today)

  const stats = useMemo(
    () => computeWorshipStats(logs, khatmahPlan, today, heatmapRange === '1y' ? 52 : 26),
    [logs, khatmahPlan, today, heatmapRange]
  )

  const handleToggleFast = async () => {
    const updated = await toggleFastingDay(getLocalDateKey(today), isTodayWhiteDay(today))
    await refresh()
    onNotify(
      updated.fasted ? 'تقبّل الله صيامك — سُجّل اليوم في سجلك الخاص' : 'أُزيل تسجيل صيام اليوم',
      updated.fasted ? 'success' : 'info'
    )
  }

  const handleQuickAddPage = async () => {
    await logManualQuranProgress(10, 1)
    await refresh()
    onNotify('سُجّلت قراءة صفحة واحدة (~10 آيات) في ورد اليوم', 'success')
  }

  const unlockedCount = stats.badges.filter((b) => b.unlocked).length

  const levelBg = (level: HeatmapCell['level']) => {
    if (level === 4) return 'var(--heat-4)'
    if (level === 3) return 'var(--heat-3)'
    if (level === 2) return 'var(--heat-2)'
    if (level === 1) return 'var(--heat-1)'
    return 'var(--heat-0)'
  }

  return (
    <div className="space-y-6 pb-nav-safe animate-fade-in-up">
      {/* Header Hero */}
      <section className="hero-ambient-glow">
        <div className="surface-card rounded-[26px] p-5 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--accent-secondary-soft)',
                color: 'var(--accent-secondary)',
                border: '1px solid color-mix(in srgb, var(--accent-secondary) 32%, transparent)',
              }}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>محفوظ محلياً بخصوصية تامة دون رياء</span>
            </div>
            <h1 className="font-reading text-3xl sm:text-4xl font-bold" style={{ color: 'var(--text-primary)' }}>
              إنجازي ووردي اليومي
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {formatFullHijriDate(today)} — سجل شخصي هادئ يعينك على المداومة بينك وبين ربك، يُحفظ بالكامل داخل متصفحك (IndexedDB) ولا يُشارك مع أي جهة.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleToggleFast()}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-2xl text-xs font-semibold cursor-pointer transition-all hover:brightness-110 active:scale-[0.98]"
              style={{
                backgroundColor: stats.todayLog?.fasted ? 'var(--accent-secondary)' : 'var(--accent-secondary-soft)',
                color: stats.todayLog?.fasted ? '#FFFFFF' : 'var(--accent-secondary)',
                border: '1px solid color-mix(in srgb, var(--accent-secondary) 45%, transparent)',
              }}
            >
              {stats.todayLog?.fasted ? <Check className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>
                {stats.todayLog?.fasted
                  ? 'صمتُ اليوم ✓'
                  : isSunnahFastDay
                    ? 'صمتُ اليوم (سُنّة!)'
                    : 'صمتُ اليوم'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleQuickAddPage()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-2xl text-xs font-semibold cursor-pointer transition-all hover:brightness-110 active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <Plus className="w-4 h-4" style={{ color: 'var(--accent-primary-text)' }} />
              <span>سجّل صفحة قرآن</span>
            </button>
          </div>
        </div>
      </section>

      {/* Sub-tabs for Hadith Wird vs Worship Log */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'all', label: 'الكل' },
            { id: 'hadith', label: 'وردي من الحديث' },
            { id: 'worship', label: 'سجل العبادات والأوسمة' },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className="px-4 py-2 rounded-full text-xs font-bold cursor-pointer transition-all"
              style={{
                backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-elevated)',
                color: active ? 'var(--accent-primary-text)' : 'var(--text-secondary)',
                border: active ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
              }}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* Hadith Daily Wird Section */}
      {(activeTab === 'all' || activeTab === 'hadith') && (
        <HadithWirdSection onNotify={onNotify} onNavigateToIsnad={onNavigateToIsnad} />
      )}

      {/* Worship Metrics & Heatmap */}
      {(activeTab === 'all' || activeTab === 'worship') && (
        <>
      {/* Key Metrics Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>سلسلة المداومة</span>
            <Flame className="w-4 h-4" style={{ color: 'var(--accent-primary-text)' }} />
          </div>
          <div className="text-2xl sm:text-3xl font-bold tabular-nums" style={{ color: 'var(--accent-primary-text)' }}>
            {fmt(stats.currentStreak)} <span className="text-xs font-normal" style={{ color: 'var(--text-muted)' }}>يوم</span>
          </div>
          <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
            الأفضل: {fmt(stats.bestStreak)} يوم
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>آيات اليوم</span>
            <BookOpen className="w-4 h-4" style={{ color: 'var(--accent-secondary)' }} />
          </div>
          <div className="text-2xl sm:text-3xl font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {fmt(stats.todayLog?.ayahsRead ?? 0)}
          </div>
          <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
            الإجمالي: {fmt(stats.totalAyahsRead)} آية ({fmt(stats.totalPagesRead)} ص)
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>أذكار اليوم</span>
            <Heart className="w-4 h-4" style={{ color: 'var(--accent-secondary)' }} />
          </div>
          <div className="text-2xl sm:text-3xl font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {fmt(stats.todayLog?.adhkarCompleted.length ?? 0)}
            <span className="text-xs font-normal mr-1" style={{ color: 'var(--text-muted)' }}>وِرد</span>
          </div>
          <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
            تسبيح اليوم: {fmt(stats.todayLog?.tasbeehCount ?? 0)}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>أيام الصيام</span>
            <Moon className="w-4 h-4" style={{ color: 'var(--accent-primary-text)' }} />
          </div>
          <div className="text-2xl sm:text-3xl font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {fmt(stats.totalFastingDays)}
          </div>
          <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
            منها أيام بيض: {fmt(stats.whiteDaysFasted)}
          </div>
        </div>
      </section>

      {/* Contribution Heatmap */}
      <section className="surface-card rounded-[26px] p-5 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-reading text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
              خريطة المداومة السنوية
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              تتدرج الإضاءة الزمردية حسب نشاطك اليومي في القراءة والأذكار والتسبيح والصيام.
            </p>
          </div>
          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl"
            style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
          >
            {(
              [
                { id: '6m', label: '6 أشهر' },
                { id: '1y', label: 'سنة كاملة' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setHeatmapRange(opt.id)}
                className="px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-all"
                style={{
                  backgroundColor: heatmapRange === opt.id ? 'var(--accent-secondary-soft)' : 'transparent',
                  color: heatmapRange === opt.id ? 'var(--accent-secondary)' : 'var(--text-muted)',
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Heatmap Grid (no page horizontal overflow) */}
        <div className="overflow-x-auto pb-2" dir="ltr">
          <div className="inline-flex gap-[3px] min-w-fit">
            {stats.heatmapWeeks.map((week, wIdx) => (
              <div key={wIdx} className="flex flex-col gap-[3px]">
                {week.map((cell) => (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onMouseEnter={() => setHoveredCell(cell)}
                    onMouseLeave={() => setHoveredCell(null)}
                    onFocus={() => setHoveredCell(cell)}
                    aria-label={`${cell.dateKey}: مستوى ${cell.level}`}
                    className="w-[11px] h-[11px] sm:w-[13px] sm:h-[13px] rounded-[3px] transition-transform hover:scale-125 cursor-pointer"
                    style={{
                      backgroundColor: levelBg(cell.level),
                      outline: cell.isToday ? '1.5px solid var(--accent-primary)' : 'none',
                      outlineOffset: '1px',
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t text-[11px]" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
          <div className="min-h-[20px]">
            {hoveredCell ? (
              <span style={{ color: 'var(--text-primary)' }}>
                <strong>{formatFullHijriDate(hoveredCell.date)}</strong>
                {' · '}
                {hoveredCell.log
                  ? `${hoveredCell.log.ayahsRead} آية · ${hoveredCell.log.adhkarCompleted.length} أذكار · ${hoveredCell.log.tasbeehCount} تسبيحة${hoveredCell.log.fasted ? ' · صائم ✓' : ''}`
                  : 'لا يوجد نشاط مسجّل في هذا اليوم'}
              </span>
            ) : (
              <span>مرّر فوق أي مربع لعرض تفاصيل اليوم · {stats.activeDaysCount} يوم نشاط مسجّل</span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <span>أقل</span>
            {[0, 1, 2, 3, 4].map((lv) => (
              <span
                key={lv}
                className="w-3 h-3 rounded-[3px]"
                style={{ backgroundColor: levelBg(lv as HeatmapCell['level']) }}
              />
            ))}
            <span>أكثر</span>
          </div>
        </div>
      </section>

      {/* Quiet Encouraging Badges */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4" style={{ color: 'var(--accent-primary-text)' }} />
            <h2 className="font-reading text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
              أوسمة المداومة الهادئة
            </h2>
          </div>
          <span className="text-xs font-medium tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {unlockedCount} / {stats.badges.length} مفتوح
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {stats.badges.map((badge) => {
            const Icon = BADGE_ICONS[badge.icon]
            const color =
              badge.accent === 'gold'
                ? 'var(--accent-primary)'
                : badge.accent === 'silver'
                  ? 'var(--badge-white-ink)'
                  : 'var(--accent-secondary)'
            return (
              <article
                key={badge.id}
                className="surface-card rounded-2xl p-5 flex flex-col justify-between gap-3 transition-all"
                style={{
                  border: badge.unlocked
                    ? `1px solid color-mix(in srgb, ${color} 45%, transparent)`
                    : '1px solid var(--border-subtle)',
                  opacity: badge.unlocked ? 1 : 0.78,
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: badge.unlocked ? `color-mix(in srgb, ${color} 18%, transparent)` : 'var(--bg-sunken)',
                      color: badge.unlocked ? color : 'var(--text-muted)',
                      border: `1px solid ${badge.unlocked ? `color-mix(in srgb, ${color} 35%, transparent)` : 'var(--border-subtle)'}`,
                    }}
                  >
                    {badge.unlocked ? <Icon className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
                  </span>
                  <span
                    className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor: badge.unlocked ? 'var(--accent-secondary-soft)' : 'var(--bg-sunken)',
                      color: badge.unlocked ? 'var(--accent-secondary)' : 'var(--text-muted)',
                    }}
                  >
                    {badge.unlocked ? 'مفتوح' : 'قيد السعي'}
                  </span>
                </div>

                <div>
                  <h3 className="font-reading text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                    {badge.title}
                  </h3>
                  <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {badge.description}
                  </p>
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                    <span>التقدم</span>
                    <span className="tabular-nums font-medium" style={{ color: badge.unlocked ? color : 'var(--text-secondary)' }}>
                      {badge.progressLabel}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--track-subtle)' }}>
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${badge.progress}%`,
                        backgroundColor: badge.unlocked ? color : 'var(--text-muted)',
                      }}
                    />
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      {/* Quick Links to Worship Actions */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('quran')}
          className="surface-glass rounded-2xl p-4 flex items-center justify-between gap-3 cursor-pointer text-right transition-all hover:border-[var(--border-strong)]"
        >
          <div>
            <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>مخطط الختمة والمصحف</div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {khatmahPlan
                ? `خطتك: ${khatmahPlan.targetDays} يوماً · أتممت ${khatmahPlan.totalPagesCompleted} / 604 صفحة`
                : 'اختر مدة ختمتك وسيحسب لك الموقع وردك اليومي'}
            </div>
          </div>
          <BookOpen className="w-5 h-5 shrink-0" style={{ color: 'var(--accent-primary-text)' }} />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('adhkar')}
          className="surface-glass rounded-2xl p-4 flex items-center justify-between gap-3 cursor-pointer text-right transition-all hover:border-[var(--border-strong)]"
        >
          <div>
            <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>محراب الأذكار والمسبحة</div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              يُسجّل تلقائياً كل ذكر وتسبيحة تُتمّها هنا
            </div>
          </div>
          <Heart className="w-5 h-5 shrink-0" style={{ color: 'var(--accent-secondary)' }} />
        </button>
      </section>
        </>
      )}
    </div>
  )
}
