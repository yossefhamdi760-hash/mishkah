import React, { useEffect, useMemo, useState } from 'react'
import { CalculationMethod, Coordinates, PrayerTimes, SunnahTimes } from 'adhan'
import { Clock, Moon, Sparkles, Sun, Sunrise } from 'lucide-react'
import { DEFAULT_CITY } from '../data/cities'
import type { AppSection, CityLocation } from '../types'
import { getHijriParts } from '../utils/hijriCalendar'

interface SmartReminderBarProps {
  onNavigate: (section: AppSection) => void
}

const LOCATION_STORAGE_KEY = 'mishkah-prayer-location-v1'

function getParams(method: CityLocation['calculationMethod']) {
  switch (method) {
    case 'UmmAlQura':
      return CalculationMethod.UmmAlQura()
    case 'Egyptian':
      return CalculationMethod.Egyptian()
    case 'Karachi':
      return CalculationMethod.Karachi()
    case 'Dubai':
      return CalculationMethod.Dubai()
    case 'Qatar':
      return CalculationMethod.Qatar()
    case 'Kuwait':
      return CalculationMethod.Kuwait()
    case 'NorthAmerica':
      return CalculationMethod.NorthAmerica()
    case 'Turkey':
      return CalculationMethod.Turkey()
    default:
      return CalculationMethod.MuslimWorldLeague()
  }
}

function readCityLocation(): CityLocation {
  try {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY)
    if (raw) return JSON.parse(raw) as CityLocation
  } catch {
    // ignore
  }
  return DEFAULT_CITY
}

function formatMins(mins: number): string {
  if (mins <= 1) return 'دقيقة واحدة'
  if (mins === 2) return 'دقيقتين'
  if (mins <= 10) return `${mins} دقائق`
  return `${mins} دقيقة`
}

interface ReminderItem {
  id: string
  text: string
  cta: string
  section: AppSection
  tone: 'gold' | 'emerald' | 'silver'
  icon: React.ComponentType<{ className?: string }>
}

export const SmartReminderBar: React.FC<SmartReminderBarProps> = ({ onNavigate }) => {
  const [now, setNow] = useState(() => new Date())
  const [activeIdx, setActiveIdx] = useState(0)

  useEffect(() => {
    const tick = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(tick)
  }, [])

  const reminders = useMemo<ReminderItem[]>(() => {
    const list: ReminderItem[] = []
    const loc = readCityLocation()
    const coords = new Coordinates(loc.lat, loc.lng)
    const params = getParams(loc.calculationMethod)
    const pt = new PrayerTimes(coords, now, params)
    const sunnah = new SunnahTimes(pt)
    const nowMs = now.getTime()

    // Yesterday's times for pre-Fajr last third of night
    const yesterday = new Date(now)
    yesterday.setDate(now.getDate() - 1)
    const ptYest = new PrayerTimes(coords, yesterday, params)
    const sunnahYest = new SunnahTimes(ptYest)

    // 1) Last third of the night check
    const inLastThirdLate = nowMs >= sunnah.lastThirdOfTheNight.getTime()
    const inLastThirdEarly =
      nowMs < pt.fajr.getTime() && nowMs >= sunnahYest.lastThirdOfTheNight.getTime()
    if (inLastThirdLate || inLastThirdEarly) {
      list.push({
        id: 'last-third',
        text: 'أنت الآن في الثلث الأخير من الليل — وقت السَّحَر وإجابة الدعاء',
        cta: 'الأذكار',
        section: 'adhkar',
        tone: 'emerald',
        icon: Moon,
      })
    }

    // 2) Approaching Morning Adhkar (within 90 min before Fajr or during Fajr->Sunrise)
    const minsToFajr = Math.round((pt.fajr.getTime() - nowMs) / 60_000)
    if (minsToFajr > 0 && minsToFajr <= 90) {
      list.push({
        id: 'morning-soon',
        text: `تبقّى ${formatMins(minsToFajr)} على الفجر وبداية أذكار الصباح`,
        cta: 'استعد للوِرد',
        section: 'adhkar',
        tone: 'gold',
        icon: Sunrise,
      })
    } else if (nowMs >= pt.fajr.getTime() && nowMs < pt.sunrise.getTime() + 90 * 60_000) {
      list.push({
        id: 'morning-now',
        text: 'الآن وقت أذكار الصباح — حصنك اليومي وسكينة قلبك',
        cta: 'اقرأ الأذكار',
        section: 'adhkar',
        tone: 'emerald',
        icon: Sunrise,
      })
    }

    // 3) Approaching Evening Adhkar (within 120 min before Maghrib / around Asr)
    const minsToAsr = Math.round((pt.asr.getTime() - nowMs) / 60_000)
    const minsToMaghrib = Math.round((pt.maghrib.getTime() - nowMs) / 60_000)
    if (minsToAsr > 0 && minsToAsr <= 60) {
      list.push({
        id: 'evening-soon',
        text: `تبقّى ${formatMins(minsToAsr)} على العصر ودخول وقت أذكار المساء`,
        cta: 'أذكار المساء',
        section: 'adhkar',
        tone: 'gold',
        icon: Clock,
      })
    } else if (nowMs >= pt.asr.getTime() && minsToMaghrib > 0) {
      list.push({
        id: 'evening-now',
        text:
          minsToMaghrib <= 60
            ? `تبقّى ${formatMins(minsToMaghrib)} على المغرب — لا تفوّت أذكار المساء`
            : 'الآن وقت أذكار المساء — دقائق تملأ قلبك طمأنينة',
        cta: 'افتح المحراب',
        section: 'adhkar',
        tone: 'emerald',
        icon: Clock,
      })
    }

    // 4) Duha window
    const duhaStart = pt.sunrise.getTime() + 15 * 60_000
    const duhaEnd = pt.dhuhr.getTime() - 10 * 60_000
    if (nowMs >= duhaStart && nowMs <= duhaEnd) {
      list.push({
        id: 'duha-now',
        text: 'الآن وقت صلاة الضحى — صلاة الأوّابين وصدقة عن كل مفصل',
        cta: 'المواقيت',
        section: 'prayer',
        tone: 'gold',
        icon: Sun,
      })
    }

    // 5) Fasting reminders (Today or Tomorrow)
    const tomorrow = new Date(now)
    tomorrow.setDate(now.getDate() + 1)
    const hToday = getHijriParts(now)
    const hTom = getHijriParts(tomorrow)
    const dowTom = tomorrow.getDay()
    const dowToday = now.getDay()

    if (dowToday === 1 || dowToday === 4) {
      list.push({
        id: 'fast-today',
        text: `اليوم ${hToday.weekdayName} — سُنّة صيام مستحبة، يمكنك توثيقه في سجلك الخاص`,
        cta: 'سجّل الصيام',
        section: 'wird',
        tone: 'emerald',
        icon: Sparkles,
      })
    } else if (dowTom === 1 || dowTom === 4) {
      list.push({
        id: 'fast-tomorrow',
        text: `غداً صيام ${dowTom === 1 ? 'الاثنين' : 'الخميس'} — تُعرض فيه الأعمال فذكّر نفسك`,
        cta: 'إنجازي ووردي',
        section: 'wird',
        tone: 'gold',
        icon: Sparkles,
      })
    }

    if (hToday.day === 13 || hToday.day === 14 || hToday.day === 15) {
      list.push({
        id: 'white-today',
        text: `اليوم (${hToday.day} ${hToday.monthName}) من الأيام البيض المضيئة`,
        cta: 'المرصد القمري',
        section: 'home',
        tone: 'silver',
        icon: Moon,
      })
    } else if (hTom.day === 13) {
      list.push({
        id: 'white-tomorrow',
        text: `غداً أول الأيام البيض (13 ${hTom.monthName}) — صيامها كصيام الدهر`,
        cta: 'التقويم القمري',
        section: 'home',
        tone: 'silver',
        icon: Moon,
      })
    }

    // Always provide a gentle fallback reminder
    if (list.length === 0) {
      list.push({
        id: 'quran-fallback',
        text: 'وِردك اليومي من القرآن الكريم ينتظرك — ولو آيات قليلة تداوم عليها',
        cta: 'افتح المصحف',
        section: 'quran',
        tone: 'gold',
        icon: Sparkles,
      })
    }

    return list
  }, [now])

  useEffect(() => {
    if (reminders.length <= 1) return
    const timer = window.setInterval(() => {
      setActiveIdx((i) => (i + 1) % reminders.length)
    }, 9000)
    return () => window.clearInterval(timer)
  }, [reminders.length])

  const current = reminders[activeIdx % reminders.length]
  const Icon = current.icon

  const toneStyle: React.CSSProperties =
    current.tone === 'emerald'
      ? {
          backgroundColor: 'var(--accent-secondary-soft)',
          borderColor: 'color-mix(in srgb, var(--accent-secondary) 34%, transparent)',
          color: 'var(--text-primary)',
        }
      : current.tone === 'silver'
        ? {
            backgroundColor: 'var(--badge-white-bg)',
            borderColor: 'var(--badge-white-border)',
            color: 'var(--text-primary)',
          }
        : {
            backgroundColor: 'var(--accent-primary-soft)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }

  const iconColor =
    current.tone === 'emerald'
      ? 'var(--accent-secondary)'
      : current.tone === 'silver'
        ? 'var(--badge-white-ink)'
        : 'var(--accent-primary)'

  return (
    <div
      className="w-full rounded-2xl px-3.5 py-2 mb-4 sm:mb-5 flex items-center justify-between gap-2.5 border transition-all duration-300"
      style={toneStyle}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span
          className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
          style={{ backgroundColor: 'var(--bg-elevated)', color: iconColor }}
        >
          <Icon className="w-3.5 h-3.5" />
        </span>
        <p className="text-[11.5px] sm:text-xs font-medium truncate sm:whitespace-normal leading-snug">
          {current.text}
        </p>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {reminders.length > 1 && (
          <div className="hidden sm:flex items-center gap-1" aria-hidden="true">
            {reminders.map((r, i) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setActiveIdx(i)}
                className="w-1.5 h-1.5 rounded-full cursor-pointer transition-all"
                style={{
                  backgroundColor: i === activeIdx % reminders.length ? iconColor : 'var(--track-subtle)',
                  transform: i === activeIdx % reminders.length ? 'scale(1.25)' : 'scale(1)',
                }}
              />
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => onNavigate(current.section)}
          className="px-2.5 py-1 rounded-xl text-[10.5px] font-semibold cursor-pointer transition-all hover:brightness-110 whitespace-nowrap"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            color: iconColor,
            border: '1px solid var(--border-subtle)',
          }}
        >
          {current.cta}
        </button>
      </div>
    </div>
  )
}
