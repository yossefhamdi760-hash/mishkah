import { getLocalDateKey } from '../db/database'
import type { KhatmahPlan, WorshipDayLog } from '../types'
import { getHijriParts } from './hijriCalendar'

export interface HeatmapCell {
  dateKey: string
  date: Date
  score: number
  level: 0 | 1 | 2 | 3 | 4
  log?: WorshipDayLog
  isToday: boolean
}

export interface WorshipBadge {
  id: string
  title: string
  description: string
  unlocked: boolean
  progress: number // 0..100
  progressLabel: string
  accent: 'gold' | 'emerald' | 'silver'
  icon: 'flame' | 'book' | 'moon' | 'award' | 'heart' | 'sparkles'
}

export interface WorshipSummaryStats {
  currentStreak: number
  bestStreak: number
  totalAyahsRead: number
  totalPagesRead: number
  totalAdhkarSessions: number
  totalTasbeeh: number
  totalFastingDays: number
  whiteDaysFasted: number
  activeDaysCount: number
  adhkarStreak: number
  todayScore: number
  todayLog: WorshipDayLog | null
  heatmapWeeks: HeatmapCell[][] // columns of 7 days (oldest -> newest)
  badges: WorshipBadge[]
}

export function getDayActivityScore(log?: WorshipDayLog): number {
  if (!log) return 0
  let score = 0
  if (log.ayahsRead > 0) score += 1
  if (log.ayahsRead >= 20 || log.pagesRead >= 2) score += 1
  if (log.adhkarCompleted.length > 0) score += 1
  if (log.adhkarCompleted.length >= 2) score += 1
  if (log.tasbeehCount >= 33) score += 1
  if (log.fasted) score += 2
  return score
}

export function scoreToLevel(score: number): 0 | 1 | 2 | 3 | 4 {
  if (score <= 0) return 0
  if (score === 1) return 1
  if (score === 2) return 2
  if (score <= 4) return 3
  return 4
}

export function computeWorshipStats(
  logs: WorshipDayLog[],
  khatmahPlan: KhatmahPlan | null = null,
  today = new Date(),
  weeksCount = 26 // 182 days fits nicely on mobile/desktop; full year option available
): WorshipSummaryStats {
  const byKey = new Map<string, WorshipDayLog>()
  for (const l of logs) byKey.set(l.dateKey, l)

  const todayKey = getLocalDateKey(today)
  const todayLog = byKey.get(todayKey) ?? null
  const todayScore = getDayActivityScore(todayLog ?? undefined)

  // Totals
  let totalAyahsRead = 0
  let totalPagesRead = 0
  let totalAdhkarSessions = 0
  let totalTasbeeh = 0
  let totalFastingDays = 0
  let whiteDaysFasted = 0
  let activeDaysCount = 0

  for (const l of logs) {
    totalAyahsRead += l.ayahsRead
    totalPagesRead += l.pagesRead
    totalAdhkarSessions += l.adhkarCompleted.length
    totalTasbeeh += l.tasbeehCount
    if (l.fasted) {
      totalFastingDays += 1
      if (l.isWhiteDay) {
        whiteDaysFasted += 1
      } else {
        // Fallback check using dateKey
        const [yy, mm, dd] = l.dateKey.split('-').map(Number)
        if (yy && mm && dd) {
          const h = getHijriParts(new Date(yy, mm - 1, dd))
          if (h.day === 13 || h.day === 14 || h.day === 15) whiteDaysFasted += 1
        }
      }
    }
    if (getDayActivityScore(l) > 0) activeDaysCount += 1
  }

  // Current daily streak (if today has no activity yet, allow streak ending yesterday)
  let currentStreak = 0
  const baseDate = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const startOffset = todayScore > 0 ? 0 : 1
  for (let i = startOffset; i < 400; i++) {
    const d = new Date(baseDate)
    d.setDate(baseDate.getDate() - i)
    const key = getLocalDateKey(d)
    if (getDayActivityScore(byKey.get(key)) > 0) {
      currentStreak += 1
    } else {
      break
    }
  }

  // Adhkar streak (days with at least one completed adhkar set)
  let adhkarStreak = 0
  const hasTodayAdhkar = (todayLog?.adhkarCompleted.length ?? 0) > 0
  const adhkarStartOffset = hasTodayAdhkar ? 0 : 1
  for (let i = adhkarStartOffset; i < 400; i++) {
    const d = new Date(baseDate)
    d.setDate(baseDate.getDate() - i)
    const key = getLocalDateKey(d)
    const log = byKey.get(key)
    if (log && log.adhkarCompleted.length > 0) {
      adhkarStreak += 1
    } else {
      break
    }
  }

  // Best streak over history
  const activeDatesSorted = logs
    .filter((l) => getDayActivityScore(l) > 0)
    .map((l) => l.dateKey)
    .sort()
  let bestStreak = 0
  let running = 0
  let prevMs: number | null = null
  for (const key of activeDatesSorted) {
    const [yy, mm, dd] = key.split('-').map(Number)
    const ms = new Date(yy, mm - 1, dd).getTime()
    if (prevMs !== null && Math.round((ms - prevMs) / 86400000) === 1) {
      running += 1
    } else {
      running = 1
    }
    if (running > bestStreak) bestStreak = running
    prevMs = ms
  }

  // Build Contribution Heatmap (weeksCount columns x 7 rows ending at today)
  const totalCells = weeksCount * 7
  // Align last column to Saturday so rows follow Sun..Sat
  const endDayOfWeek = baseDate.getDay() // 0=Sun..6=Sat
  const trailingPad = 6 - endDayOfWeek
  const endDate = new Date(baseDate)
  endDate.setDate(baseDate.getDate() + trailingPad)

  const heatmapWeeks: HeatmapCell[][] = []
  let currentWeek: HeatmapCell[] = []
  for (let offset = totalCells - 1; offset >= 0; offset--) {
    const d = new Date(endDate)
    d.setDate(endDate.getDate() - offset)
    const key = getLocalDateKey(d)
    const log = byKey.get(key)
    const isFuture = d.getTime() > baseDate.getTime()
    const score = isFuture ? 0 : getDayActivityScore(log)
    currentWeek.push({
      dateKey: key,
      date: d,
      score,
      level: isFuture ? 0 : scoreToLevel(score),
      log: isFuture ? undefined : log,
      isToday: key === todayKey,
    })
    if (currentWeek.length === 7) {
      heatmapWeeks.push(currentWeek)
      currentWeek = []
    }
  }

  // Quiet, elegant auto-unlocking badges
  const khatmahDone = (khatmahPlan?.totalPagesCompleted ?? 0) >= 604 || totalPagesRead >= 604
  const badges: WorshipBadge[] = [
    {
      id: 'first-step',
      title: 'بداية النور',
      description: 'تسجيل أول ورد قراءة أو ذكر أو صيام في سجلك الخاص.',
      unlocked: activeDaysCount >= 1,
      progress: Math.min(100, activeDaysCount * 100),
      progressLabel: activeDaysCount >= 1 ? 'مُنجز' : '0 / 1 يوم',
      accent: 'emerald',
      icon: 'sparkles',
    },
    {
      id: 'adhkar-7',
      title: 'المداوم على الأذكار 7 أيام',
      description: 'المواظبة على إتمام وِرد أذكار يومي لسبعة أيام متتالية.',
      unlocked: adhkarStreak >= 7 || totalAdhkarSessions >= 14,
      progress: Math.min(100, Math.round((Math.max(adhkarStreak, Math.min(6, Math.floor(totalAdhkarSessions / 2))) / 7) * 100)),
      progressLabel: `${Math.min(7, adhkarStreak)} / 7 أيام`,
      accent: 'emerald',
      icon: 'heart',
    },
    {
      id: 'juz-1',
      title: 'قارئ الجزء الأول',
      description: 'قراءة ما يعادل جزءاً كاملاً من القرآن الكريم (20 صفحة أو 148 آية).',
      unlocked: totalAyahsRead >= 148 || totalPagesRead >= 20,
      progress: Math.min(100, Math.round(Math.max(totalAyahsRead / 148, totalPagesRead / 20) * 100)),
      progressLabel: `${Math.min(148, totalAyahsRead)} / 148 آية`,
      accent: 'gold',
      icon: 'book',
    },
    {
      id: 'white-days',
      title: 'صائم الأيام البيض',
      description: 'إحياء صيام الأيام البيض (13 و14 و15 من الشهر الهجري).',
      unlocked: whiteDaysFasted >= 3,
      progress: Math.min(100, Math.round((whiteDaysFasted / 3) * 100)),
      progressLabel: `${Math.min(3, whiteDaysFasted)} / 3 أيام`,
      accent: 'silver',
      icon: 'moon',
    },
    {
      id: 'tasbeeh-500',
      title: 'الذاكر كثيراً',
      description: 'إتمام 500 تسبيحة في المسبحة الهادئة ضمن سجلك الشخصي.',
      unlocked: totalTasbeeh >= 500,
      progress: Math.min(100, Math.round((totalTasbeeh / 500) * 100)),
      progressLabel: `${Math.min(500, totalTasbeeh)} / 500`,
      accent: 'emerald',
      icon: 'flame',
    },
    {
      id: 'khatmah-owner',
      title: 'صاحب الختمة',
      description: 'إتمام ختمة كاملة للقرآن الكريم (604 صفحات) عبر مخطط الختمة الذكي.',
      unlocked: khatmahDone,
      progress: Math.min(100, Math.round((Math.max(khatmahPlan?.totalPagesCompleted ?? 0, totalPagesRead) / 604) * 100)),
      progressLabel: `${Math.min(604, Math.max(khatmahPlan?.totalPagesCompleted ?? 0, totalPagesRead))} / 604 صفحة`,
      accent: 'gold',
      icon: 'award',
    },
  ]

  return {
    currentStreak,
    bestStreak,
    totalAyahsRead,
    totalPagesRead,
    totalAdhkarSessions,
    totalTasbeeh,
    totalFastingDays,
    whiteDaysFasted,
    activeDaysCount,
    adhkarStreak,
    todayScore,
    todayLog,
    heatmapWeeks,
    badges,
  }
}

export function isTodayWhiteDay(date = new Date()): boolean {
  const h = getHijriParts(date)
  return h.day === 13 || h.day === 14 || h.day === 15
}
