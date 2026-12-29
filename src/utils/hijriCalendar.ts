import {
  AUTHENTIC_OCCASIONS,
  HIJRI_MONTHS,
  SACRED_MONTH_NUMBERS,
  type AuthenticHadithRef,
} from '../data/lunarData'

export interface HijriParts {
  year: number
  month: number // 1..12
  day: number // 1..30
  monthName: string
  weekdayIndex: number // 0=Sun..6=Sat
  weekdayName: string
}

export type DayBadgeKind = 'major' | 'sacred' | 'white' | 'sunnah' | 'none'

export interface LunarCalendarDay {
  gregorian: Date
  hijri: HijriParts
  isToday: boolean
  isWhiteDay: boolean
  isMondayOrThursday: boolean
  isSacredMonth: boolean
  primaryKind: DayBadgeKind
  occasions: AuthenticHadithRef[]
}

const hijriNumericFmt = new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura-nu-latn', {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
})

const hijriArabicFullFmt = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

const gregorianArabicFullFmt = new Intl.DateTimeFormat('ar-EG', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

const weekdayArabicFmt = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' })

export function getHijriParts(date: Date): HijriParts {
  const parts = hijriNumericFmt.formatToParts(date)
  const year = Number(parts.find((p) => p.type === 'year')?.value || 1447)
  const month = Number(parts.find((p) => p.type === 'month')?.value || 1)
  const day = Number(parts.find((p) => p.type === 'day')?.value || 1)
  const meta = HIJRI_MONTHS.find((m) => m.number === month)
  return {
    year,
    month,
    day,
    monthName: meta?.name || `شهر ${month}`,
    weekdayIndex: date.getDay(),
    weekdayName: weekdayArabicFmt.format(date),
  }
}

export function formatFullHijriDate(date: Date): string {
  return hijriArabicFullFmt.format(date)
}

export function formatFullGregorianDate(date: Date): string {
  return gregorianArabicFullFmt.format(date)
}

export function formatShortGregorian(date: Date): string {
  return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'short' }).format(date)
}

function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

export function evaluateDayOccasions(hijri: HijriParts, date: Date): {
  primaryKind: DayBadgeKind
  isWhiteDay: boolean
  isMondayOrThursday: boolean
  isSacredMonth: boolean
  occasions: AuthenticHadithRef[]
} {
  const occasions: AuthenticHadithRef[] = []
  const isSacredMonth = SACRED_MONTH_NUMBERS.has(hijri.month)
  const isWhiteDay = hijri.day === 13 || hijri.day === 14 || hijri.day === 15
  const dow = date.getDay()
  const isMondayOrThursday = dow === 1 || dow === 4

  // Major seasonal occasions first (highest priority)
  if (hijri.month === 9) {
    occasions.push(AUTHENTIC_OCCASIONS.ramadan)
  }
  if (hijri.month === 10 && hijri.day === 1) {
    occasions.push(AUTHENTIC_OCCASIONS.eidFitr)
  }
  if (hijri.month === 10 && hijri.day >= 2 && hijri.day <= 7) {
    occasions.push(AUTHENTIC_OCCASIONS.shawwalSix)
  }
  if (hijri.month === 12 && hijri.day >= 1 && hijri.day <= 9) {
    if (hijri.day === 9) occasions.push(AUTHENTIC_OCCASIONS.arafah)
    occasions.push(AUTHENTIC_OCCASIONS.dhulHijjahTen)
  }
  if (hijri.month === 12 && hijri.day === 10) {
    occasions.push(AUTHENTIC_OCCASIONS.eidAdha)
  }
  if (hijri.month === 1 && hijri.day === 10) {
    occasions.push(AUTHENTIC_OCCASIONS.ashura)
  }
  if (hijri.month === 1 && hijri.day === 9) {
    occasions.push(AUTHENTIC_OCCASIONS.tasua)
  }

  // White days (except Ramadan & Eid al-Adha tashriq 13 Dhu al-Hijjah where fasting is prohibited)
  const isProhibitedFast =
    (hijri.month === 10 && hijri.day === 1) ||
    (hijri.month === 12 && hijri.day >= 10 && hijri.day <= 13)

  if (isWhiteDay && hijri.month !== 9 && !isProhibitedFast) {
    occasions.push(AUTHENTIC_OCCASIONS.whiteDays)
  }

  // Monday & Thursday (if not prohibited or already in Ramadan)
  if (isMondayOrThursday && hijri.month !== 9 && !isProhibitedFast) {
    occasions.push(AUTHENTIC_OCCASIONS.mondayThursday)
  }

  // Sacred months context
  if (hijri.month === 1) {
    occasions.push(AUTHENTIC_OCCASIONS.muharram)
  } else if (isSacredMonth) {
    occasions.push(AUTHENTIC_OCCASIONS.sacredMonth)
  }

  // Primary visual color highlight for the calendar tile
  let primaryKind: DayBadgeKind = 'none'
  const hasMajor = occasions.some((o) => o.category === 'major')
  if (hasMajor) {
    primaryKind = 'major'
  } else if (isWhiteDay && hijri.month !== 9 && !isProhibitedFast) {
    primaryKind = 'white'
  } else if (isMondayOrThursday && hijri.month !== 9 && !isProhibitedFast) {
    primaryKind = 'sunnah'
  } else if (isSacredMonth) {
    primaryKind = 'sacred'
  }

  return {
    primaryKind,
    isWhiteDay: isWhiteDay && !isProhibitedFast,
    isMondayOrThursday: isMondayOrThursday && !isProhibitedFast,
    isSacredMonth,
    occasions,
  }
}

/** Finds the Gregorian date matching the 1st day of the requested Hijri year & month */
export function findGregorianStartOfHijriMonth(
  targetYear: number,
  targetMonth: number,
  referenceDate = new Date()
): Date {
  const refHijri = getHijriParts(referenceDate)
  const approxMonthsDiff = (targetYear - refHijri.year) * 12 + (targetMonth - refHijri.month)
  const approxDaysOffset = Math.round(approxMonthsDiff * 29.530588)
  const cursor = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate())
  cursor.setDate(cursor.getDate() + approxDaysOffset - refHijri.day + 1)

  // Step accurately to day 1 of targetYear-targetMonth
  for (let i = 0; i < 45; i++) {
    const p = getHijriParts(cursor)
    if (p.year === targetYear && p.month === targetMonth && p.day === 1) {
      return cursor
    }
    const val = p.year * 10000 + p.month * 100 + p.day
    const tgt = targetYear * 10000 + targetMonth * 100 + 1
    if (val < tgt) cursor.setDate(cursor.getDate() + 1)
    else cursor.setDate(cursor.getDate() - 1)
  }
  return cursor
}

export function buildHijriMonthGrid(
  targetYear: number,
  targetMonth: number,
  today = new Date()
): LunarCalendarDay[] {
  const start = findGregorianStartOfHijriMonth(targetYear, targetMonth, today)
  const days: LunarCalendarDay[] = []
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate())

  for (let i = 0; i < 31; i++) {
    const hijri = getHijriParts(cursor)
    if (hijri.month !== targetMonth || hijri.year !== targetYear) break
    const gCopy = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate())
    const evaluated = evaluateDayOccasions(hijri, gCopy)
    days.push({
      gregorian: gCopy,
      hijri,
      isToday: isSameCalendarDay(gCopy, today),
      ...evaluated,
    })
    cursor.setDate(cursor.getDate() + 1)
  }

  return days
}

export interface MoonPhaseInfo {
  name: string
  subtitle: string
  illuminationPercent: number
  /** 0..1 fraction of synodic cycle */
  cycle: number
}

export function getMoonPhaseInfo(hijriDay: number): MoonPhaseInfo {
  const clamped = Math.max(1, Math.min(30, hijriDay))
  const cycle = (clamped - 1) / 29.53
  const illum = Math.round(((1 - Math.cos(cycle * 2 * Math.PI)) / 2) * 100)

  if (clamped >= 29 || clamped === 1) {
    return { name: 'مَحاق / هلال وليد', subtitle: 'بداية دورة قمرية جديدة', illuminationPercent: Math.max(2, illum), cycle }
  }
  if (clamped <= 6) {
    return { name: 'هلال متزايد', subtitle: 'يزداد نوره كل مساء', illuminationPercent: illum, cycle }
  }
  if (clamped <= 9) {
    return { name: 'تربيع أول', subtitle: 'نصف القمر مضاء نحو الغرب', illuminationPercent: illum, cycle }
  }
  if (clamped <= 12) {
    return { name: 'أحدب متزايد', subtitle: 'اقترب البدر والأيام البيض', illuminationPercent: illum, cycle }
  }
  if (clamped <= 16) {
    return { name: 'بدر مكتمل', subtitle: 'الأيام البيض المضيئة', illuminationPercent: Math.min(100, Math.max(94, illum)), cycle }
  }
  if (clamped <= 20) {
    return { name: 'أحدب متناقص', subtitle: 'يتناقص الضوء بهدوء', illuminationPercent: illum, cycle }
  }
  if (clamped <= 23) {
    return { name: 'تربيع أخير', subtitle: 'آخر ثلث من الشهر الهجري', illuminationPercent: illum, cycle }
  }
  return { name: 'هلال متناقص', subtitle: 'تتهيأ السماء للهلال القادم', illuminationPercent: illum, cycle }
}

export interface DailyPulseSummary {
  nextSunnahLabel: string
  daysUntilNextSunnah: number
  daysUntilWhiteDays: number
  isCurrentlyWhiteDay: boolean
  currentSacredMonth: string | null
  todayIsSunnah: boolean
}

export function computeDailyPulse(today = new Date()): DailyPulseSummary {
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const todayHijri = getHijriParts(base)
  const dow = base.getDay()
  const todayIsSunnah = dow === 1 || dow === 4

  // Next Monday (1) or Thursday (4)
  let daysUntilNextSunnah = 7
  let nextSunnahLabel = 'الاثنين'
  for (let offset = 1; offset <= 7; offset++) {
    const candidate = new Date(base)
    candidate.setDate(base.getDate() + offset)
    const cdow = candidate.getDay()
    if (cdow === 1 || cdow === 4) {
      daysUntilNextSunnah = offset
      nextSunnahLabel = cdow === 1 ? 'الاثنين' : 'الخميس'
      break
    }
  }

  // Next White Day (13, 14, 15)
  const isCurrentlyWhiteDay =
    todayHijri.day === 13 || todayHijri.day === 14 || todayHijri.day === 15
  let daysUntilWhiteDays = 0
  if (!isCurrentlyWhiteDay) {
    for (let offset = 1; offset <= 32; offset++) {
      const candidate = new Date(base)
      candidate.setDate(base.getDate() + offset)
      const h = getHijriParts(candidate)
      if (h.day === 13) {
        daysUntilWhiteDays = offset
        break
      }
    }
  }

  const currentSacredMonth = SACRED_MONTH_NUMBERS.has(todayHijri.month)
    ? todayHijri.monthName
    : null

  return {
    nextSunnahLabel,
    daysUntilNextSunnah,
    daysUntilWhiteDays,
    isCurrentlyWhiteDay,
    currentSacredMonth,
    todayIsSunnah,
  }
}
