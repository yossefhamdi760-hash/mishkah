import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  CalculationMethod,
  Coordinates,
  Prayer,
  PrayerTimes,
  Qibla,
  SunnahTimes,
} from 'adhan'
import {
  Bot,
  Clock,
  Compass,
  Loader2,
  MapPin,
  Moon,
  Navigation,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
} from 'lucide-react'
import { CITIES, DEFAULT_CITY } from '../data/cities'
import type { AiLaunchPayload, CityLocation, StudioLaunchPayload } from '../types'
import { NotificationToggleButton } from './NotificationToggleButton'

interface PrayerTimesViewProps {
  onOpenStudio: (payload: StudioLaunchPayload) => void
  onOpenAi: (payload: AiLaunchPayload) => void
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void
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

const PRAYER_NAMES_AR: Record<string, string> = {
  fajr: 'الفجر',
  sunrise: 'الشروق',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
  none: 'الفجر القادم',
}

function fmtTime(date: Date): string {
  return new Intl.DateTimeFormat('ar-EG', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date)
}

function fmtCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':')
}

function bearingDirectionAr(deg: number): string {
  const dirs = ['الشمال', 'الشمال الشرقي', 'الشرق', 'الجنوب الشرقي', 'الجنوب', 'الجنوب الغربي', 'الغرب', 'الشمال الغربي']
  const idx = Math.round(((deg % 360) + 360) % 360 / 45) % 8
  return dirs[idx]
}

export const PrayerTimesView: React.FC<PrayerTimesViewProps> = ({
  onOpenStudio,
  onOpenAi,
  onNotify,
}) => {
  const [location, setLocation] = useState<CityLocation>(() => {
    try {
      const raw = localStorage.getItem(LOCATION_STORAGE_KEY)
      if (raw) return JSON.parse(raw) as CityLocation
    } catch {
      // ignore
    }
    return DEFAULT_CITY
  })
  const [locating, setLocating] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const [deviceHeading, setDeviceHeading] = useState<number | null>(null)
  const compassHandlerRef = useRef<((e: DeviceOrientationEvent) => void) | null>(null)

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => {
      window.clearInterval(id)
      if (compassHandlerRef.current) {
        window.removeEventListener('deviceorientation', compassHandlerRef.current, true)
        compassHandlerRef.current = null
      }
    }
  }, [])

  const selectLocation = (city: CityLocation) => {
    setLocation(city)
    try {
      localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(city))
    } catch {
      // ignore
    }
  }

  const handleGeolocate = () => {
    if (!navigator.geolocation) {
      onNotify('متصفحك لا يدعم تحديد الموقع التلقائي.', 'error')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4))
        const lng = Number(pos.coords.longitude.toFixed(4))
        const custom: CityLocation = {
          id: 'gps',
          name: 'موقعك الحالي (GPS)',
          country: `${lat}°, ${lng}°`,
          lat,
          lng,
          calculationMethod: lat > 15 && lat < 33 && lng > 34 && lng < 56 ? 'UmmAlQura' : 'MuslimWorldLeague',
        }
        selectLocation(custom)
        onNotify('تم تحديث المواقيت والقبلة حسب موقعك الجغرافي بدقة', 'success')
        setLocating(false)
      },
      () => {
        onNotify('تعذر الوصول للموقع الجغرافي. يمكنك اختيار المدينة يدوياً.', 'info')
        setLocating(false)
      },
      { timeout: 10000 }
    )
  }

  // Optional device orientation for compass needle rotation on phones
  const toggleLiveCompass = async () => {
    if (deviceHeading !== null || compassHandlerRef.current) {
      if (compassHandlerRef.current) {
        window.removeEventListener('deviceorientation', compassHandlerRef.current, true)
        compassHandlerRef.current = null
      }
      setDeviceHeading(null)
      return
    }
    const handler = (e: DeviceOrientationEvent) => {
      const webkitHeading = (e as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading
      if (typeof webkitHeading === 'number') {
        setDeviceHeading(webkitHeading)
      } else if (typeof e.alpha === 'number') {
        setDeviceHeading(360 - e.alpha)
      }
    }
    try {
      const maybeReq = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission
      if (typeof maybeReq === 'function') {
        const res = await maybeReq()
        if (res !== 'granted') {
          onNotify('لم يُمنح إذن مستشعر البوصلة.', 'info')
          return
        }
      }
      compassHandlerRef.current = handler
      window.addEventListener('deviceorientation', handler, true)
      onNotify('فُعّلت البوصلة الحية — حرّك جهازك لتحديد القبلة', 'success')
    } catch {
      onNotify('مستشعر البوصلة غير متوفر على هذا الجهاز.', 'info')
    }
  }

  const calc = useMemo(() => {
    const coords = new Coordinates(location.lat, location.lng)
    const params = getParams(location.calculationMethod)
    const pt = new PrayerTimes(coords, now, params)
    const sunnah = new SunnahTimes(pt)
    const qiblaBearing = Qibla(coords)

    // Tomorrow Fajr for night arc and countdown after Isha
    const tomorrow = new Date(now)
    tomorrow.setDate(now.getDate() + 1)
    const ptTomorrow = new PrayerTimes(coords, tomorrow, params)

    const currentPrayerKey = pt.currentPrayer(now)
    const nextPrayerKey = pt.nextPrayer(now)
    let nextTime = pt.timeForPrayer(nextPrayerKey)
    let nextLabel = PRAYER_NAMES_AR[nextPrayerKey] || 'الفجر'

    if (nextPrayerKey === Prayer.None || !nextTime) {
      nextTime = ptTomorrow.fajr
      nextLabel = 'الفجر'
    }

    // Duha time: ~15 min after Sunrise until ~10 min before Dhuhr
    const duhaStart = new Date(pt.sunrise.getTime() + 15 * 60 * 1000)
    const duhaEnd = new Date(pt.dhuhr.getTime() - 10 * 60 * 1000)

    // Day/Night Sun Arc progress
    const sunriseMs = pt.sunrise.getTime()
    const maghribMs = pt.maghrib.getTime()
    const nowMs = now.getTime()
    const isDaytime = nowMs >= sunriseMs && nowMs <= maghribMs
    let arcProgress = 0
    if (isDaytime) {
      arcProgress = Math.max(0, Math.min(1, (nowMs - sunriseMs) / (maghribMs - sunriseMs)))
    } else if (nowMs > maghribMs) {
      arcProgress = Math.max(0, Math.min(1, (nowMs - maghribMs) / (ptTomorrow.sunrise.getTime() - maghribMs)))
    } else {
      const yesterday = new Date(now)
      yesterday.setDate(now.getDate() - 1)
      const ptYesterday = new PrayerTimes(coords, yesterday, params)
      arcProgress = Math.max(0, Math.min(1, (nowMs - ptYesterday.maghrib.getTime()) / (sunriseMs - ptYesterday.maghrib.getTime())))
    }

    return {
      pt,
      sunnah,
      qiblaBearing,
      currentPrayerKey,
      nextPrayerKey,
      nextTime,
      nextLabel,
      duhaStart,
      duhaEnd,
      isDaytime,
      arcProgress,
    }
  }, [location, now])

  // Sun/Moon SVG position along semicircular arc
  const arcAngle = Math.PI * (1 - calc.arcProgress) // left=sunrise(PI) to right=sunset(0)
  const arcCx = 260
  const arcCy = 186
  const arcR = 148
  const orbX = arcCx + Math.cos(arcAngle) * arcR
  const orbY = arcCy - Math.sin(arcAngle) * arcR

  const qiblaVisualDeg =
    deviceHeading !== null ? (calc.qiblaBearing - deviceHeading + 360) % 360 : calc.qiblaBearing

  const rows = [
    { key: Prayer.Fajr, label: 'الفجر', time: calc.pt.fajr, icon: Sunrise },
    { key: Prayer.Sunrise, label: 'الشروق', time: calc.pt.sunrise, icon: Sun },
    { key: Prayer.Dhuhr, label: 'الظهر', time: calc.pt.dhuhr, icon: Sun },
    { key: Prayer.Asr, label: 'العصر', time: calc.pt.asr, icon: Sun },
    { key: Prayer.Maghrib, label: 'المغرب', time: calc.pt.maghrib, icon: Sunset },
    { key: Prayer.Isha, label: 'العشاء', time: calc.pt.isha, icon: Moon },
  ]

  const virtuousTimes = [
    {
      id: 'duha',
      title: 'صلاة الضحى',
      badge: 'صلاة الأوّابين',
      timeRange: `${fmtTime(calc.duhaStart)} — ${fmtTime(calc.duhaEnd)}`,
      virtue: 'تُجزئ عن الصدقة عن كل سُلامى (مفصل) في جسم الإنسان؛ ركعتان خفيفتان تحيّيان قلبك في منتصف النهار.',
      hadith: '«يُصْبِحُ عَلَى كُلِّ سُلَامَى مِنْ أَحَدِكُمْ صَدَقَةٌ... وَيُجْزِئُ مِنْ ذَلِكَ رَكْعَتَانِ يَرْكَعُهُمَا مِنَ الضُّحَى»',
      source: 'صحيح مسلم',
      color: '#D4AF37',
    },
    {
      id: 'midnight',
      title: 'منتصف الليل الشرعي',
      badge: 'نهاية وقت العشاء المختار',
      timeRange: fmtTime(calc.sunnah.middleOfTheNight),
      virtue: 'يُحسب فلكياً كمنتصف المسافة الزمنية الدقيقة بين غروب الشمس (المغرب) وطلوع الفجر الصادق.',
      hadith: '«وَقْتُ صَلَاةِ الْعِشَاءِ إِلَى نِصْفِ اللَّيْلِ الْأَوْسَطِ»',
      source: 'صحيح مسلم',
      color: '#7EA8FF',
    },
    {
      id: 'last-third',
      title: 'الثلث الأخير من الليل',
      badge: 'وقت السَّحَر والاستغفار',
      timeRange: `يبدأ ${fmtTime(calc.sunnah.lastThirdOfTheNight)}`,
      virtue: 'أعظم أوقات إجابة الدعاء والمناجاة؛ تُفتح فيه أبواب القرب والرحمة حتى طلوع الفجر.',
      hadith: '«يَنْزِلُ رَبُّنَا تَبَارَكَ وَتَعَالَى كُلَّ لَيْلَةٍ إِلَى السَّمَاءِ الدُّنْيَا حِينَ يَبْقَى ثُلُثُ اللَّيْلِ الْآخِرُ...»',
      source: 'متفق عليه (البخاري ومسلم)',
      color: '#3BA385',
    },
  ]

  return (
    <div className="space-y-6 pb-nav-safe animate-fade-in-up">
      {/* Location Header */}
      <section className="surface-card rounded-[26px] p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--accent-primary-text)' }}>
            <Compass className="w-4 h-4" />
            <span>بوصلة المواقيت ومسار الشمس والليل · حساب فلكي محلي</span>
          </div>
          <h1 className="font-reading text-3xl sm:text-4xl font-bold" style={{ color: 'var(--text-primary)' }}>
            المواقيت والسنن اليومية
          </h1>
          <p className="text-xs flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>{location.name} · {location.country}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={CITIES.some((c) => c.id === location.id) ? location.id : ''}
            onChange={(e) => {
              const city = CITIES.find((c) => c.id === e.target.value)
              if (city) selectLocation(city)
            }}
            className="rounded-xl px-3.5 py-2.5 text-xs font-medium outline-none cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-sunken)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            {location.id === 'gps' && <option value="">موقعك الحالي (GPS)</option>}
            {CITIES.map((c) => (
              <option key={c.id} value={c.id} style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}>
                {c.name} — {c.country}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleGeolocate}
            disabled={locating}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-all hover:brightness-110 disabled:opacity-60"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-ink)',
            }}
          >
            {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5" />}
            <span>تحديد موقعي</span>
          </button>

          <NotificationToggleButton onNotify={onNotify} />
        </div>
      </section>

      {/* Main Grid: Sun Arc Card + Qibla Compass */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Live Sun/Night Arc Visual Card */}
        <div
          className="lg:col-span-8 relative overflow-hidden rounded-[28px] p-5 sm:p-7 flex flex-col justify-between"
          style={{
            background: calc.isDaytime ? 'var(--arc-day-bg)' : 'var(--arc-night-bg)',
            border: '1px solid var(--border-subtle)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                الصلاة القادمة
              </div>
              <div className="font-reading text-3xl sm:text-4xl font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {calc.nextLabel}
                <span className="text-base sm:text-lg font-ui font-medium mr-2.5" style={{ color: 'var(--accent-primary-text)' }}>
                  {fmtTime(calc.nextTime)}
                </span>
              </div>
            </div>

            <div
              className="px-4 py-2.5 rounded-2xl text-center"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>العدّاد التنازلي</div>
              <div className="text-xl sm:text-2xl font-bold tabular-nums tracking-wider" style={{ color: 'var(--accent-primary-text)' }} dir="ltr">
                {fmtCountdown(calc.nextTime.getTime() - now.getTime())}
              </div>
            </div>
          </div>

          {/* Interactive SVG Sun Arc */}
          <div className="my-4 flex items-center justify-center">
            <svg viewBox="0 0 520 225" className="w-full max-w-[560px] h-auto overflow-visible">
              <defs>
                <linearGradient id="mishkahArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor={calc.isDaytime ? '#D4AF37' : '#5DA9FF'} stopOpacity="0.85" />
                  <stop offset="50%" stopColor={calc.isDaytime ? '#F5D97E' : '#9EC5FF'} stopOpacity="1" />
                  <stop offset="100%" stopColor={calc.isDaytime ? '#D9823F' : '#3B5EA8'} stopOpacity="0.85" />
                </linearGradient>
                <radialGradient id="orbGlow">
                  <stop offset="0%" stopColor={calc.isDaytime ? '#FFE99A' : '#E8EEF8'} stopOpacity="1" />
                  <stop offset="45%" stopColor={calc.isDaytime ? '#D4AF37' : '#7EA8FF'} stopOpacity="0.45" />
                  <stop offset="100%" stopColor={calc.isDaytime ? '#D4AF37' : '#7EA8FF'} stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Horizon line */}
              <line x1="48" y1={arcCy} x2="472" y2={arcCy} stroke="var(--track-subtle)" strokeWidth="1.2" strokeDasharray="4 6" />

              {/* Full dashed sky track */}
              <path
                d={`M ${arcCx - arcR} ${arcCy} A ${arcR} ${arcR} 0 0 1 ${arcCx + arcR} ${arcCy}`}
                fill="none"
                stroke="var(--track-subtle)"
                strokeWidth="2.5"
                strokeDasharray="6 6"
              />

              {/* Elapsed luminous arc */}
              <path
                d={`M ${arcCx - arcR} ${arcCy} A ${arcR} ${arcR} 0 0 1 ${orbX} ${orbY}`}
                fill="none"
                stroke="url(#mishkahArcGrad)"
                strokeWidth="3.5"
                strokeLinecap="round"
              />

              {/* Horizon endpoint dots */}
              <circle cx={arcCx - arcR} cy={arcCy} r="4.5" fill={calc.isDaytime ? '#D4AF37' : '#7EA8FF'} opacity="0.8" />
              <circle cx={arcCx + arcR} cy={arcCy} r="4.5" fill={calc.isDaytime ? '#D9823F' : '#D4AF37'} opacity="0.8" />

              {/* Zenith label */}
              <text x={arcCx} y="24" textAnchor="middle" fill="var(--text-muted)" fontSize="11">
                {calc.isDaytime ? `كبد السماء · الظهر ${fmtTime(calc.pt.dhuhr)}` : `مسار الليل · منتصفه ${fmtTime(calc.sunnah.middleOfTheNight)}`}
              </text>

              {/* Start & End Labels */}
              <text x={arcCx - arcR} y={arcCy + 24} textAnchor="middle" fill="var(--text-secondary)" fontSize="12" fontWeight="600">
                {calc.isDaytime ? 'الشروق' : 'المغرب'}
              </text>
              <text x={arcCx - arcR} y={arcCy + 39} textAnchor="middle" fill="var(--accent-primary)" fontSize="10.5">
                {calc.isDaytime ? fmtTime(calc.pt.sunrise) : fmtTime(calc.pt.maghrib)}
              </text>

              <text x={arcCx + arcR} y={arcCy + 24} textAnchor="middle" fill="var(--text-secondary)" fontSize="12" fontWeight="600">
                {calc.isDaytime ? 'الغروب' : 'الشروق'}
              </text>
              <text x={arcCx + arcR} y={arcCy + 39} textAnchor="middle" fill="var(--accent-primary)" fontSize="10.5">
                {calc.isDaytime ? fmtTime(calc.pt.maghrib) : fmtTime(calc.pt.sunrise)}
              </text>

              {/* Live glowing orb */}
              <circle cx={orbX} cy={orbY} r="28" fill="url(#orbGlow)" />
              <circle cx={orbX} cy={orbY} r="9" fill={calc.isDaytime ? '#F5D97E' : '#DCE7FA'} />
              <circle cx={orbX} cy={orbY} r="9" fill="none" stroke="var(--accent-primary)" strokeWidth="1.5" />
            </svg>
          </div>

          <div className="flex items-center justify-between text-[11px] pt-2 border-t" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
            <span>الحالة: {calc.isDaytime ? 'نهار — بين الشروق والمغرب' : 'ليل — وقت السكينة والقيام'}</span>
            <span className="tabular-nums">التقدم: {Math.round(calc.arcProgress * 100)}%</span>
          </div>
        </div>

        {/* Luxury Visual Qibla Compass Card */}
        <div className="lg:col-span-4 surface-card rounded-[28px] p-5 sm:p-6 flex flex-col items-center justify-between gap-4">
          <div className="w-full flex items-center justify-between">
            <div>
              <h2 className="font-reading text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                بوصلة القبلة
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                نحو الكعبة المشرفة
              </p>
            </div>
            <button
              type="button"
              onClick={() => void toggleLiveCompass()}
              className="text-[10.5px] font-medium px-2.5 py-1 rounded-full cursor-pointer transition-all"
              style={{
                backgroundColor: deviceHeading !== null ? 'var(--accent-secondary-soft)' : 'var(--bg-sunken)',
                color: deviceHeading !== null ? 'var(--accent-secondary)' : 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {deviceHeading !== null ? 'نشطة' : 'مستشعر الهاتف'}
            </button>
          </div>

          {/* Ornate SVG Compass */}
          <div className="relative w-56 h-56 flex items-center justify-center">
            <svg viewBox="0 0 260 260" className="w-full h-full">
              <defs>
                <radialGradient id="compassBg" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" style={{ stopColor: 'var(--compass-bg-1)' }} />
                  <stop offset="100%" style={{ stopColor: 'var(--compass-bg-2)' }} />
                </radialGradient>
              </defs>
              <circle cx="130" cy="130" r="122" fill="url(#compassBg)" stroke="var(--border-strong)" strokeWidth="1.5" />
              <circle cx="130" cy="130" r="89" fill="none" stroke="var(--track-subtle)" strokeWidth="1" />
              <circle cx="130" cy="130" r="74" fill="none" stroke="var(--border-subtle)" strokeWidth="0.75" />

              {/* Degree ticks */}
              {Array.from({ length: 36 }).map((_, i) => {
                const a = (i * 10 * Math.PI) / 180
                const major = i % 9 === 0
                const r1 = major ? 79 : 83
                const r2 = 88
                return (
                  <line
                    key={i}
                    x1={130 + Math.sin(a) * r1}
                    y1={130 - Math.cos(a) * r1}
                    x2={130 + Math.sin(a) * r2}
                    y2={130 - Math.cos(a) * r2}
                    stroke={major ? 'var(--accent-primary)' : 'var(--text-muted)'}
                    strokeOpacity={major ? 1 : 0.45}
                    strokeWidth={major ? 2.2 : 1}
                    strokeLinecap="round"
                  />
                )
              })}

              {/* Cardinal Letters (clear outer bezel band with generous spacing) */}
              <g fontFamily="var(--font-ui)" textAnchor="middle" dominantBaseline="central">
                <text x="130" y="25" fill="var(--accent-primary)" fontSize="16" fontWeight="700">ش</text>
                <text x="130" y="235" fill="var(--text-secondary)" fontSize="15" fontWeight="600">ج</text>
                <text x="235" y="130" fill="var(--text-secondary)" fontSize="15" fontWeight="600">ق</text>
                <text x="25" y="130" fill="var(--text-secondary)" fontSize="15" fontWeight="600">غ</text>
              </g>

              {/* Rotated Qibla Needle (contained inside tick ring so letters stay unobstructed) */}
              <g
                transform={`rotate(${qiblaVisualDeg} 130 130)`}
                style={{ transition: 'transform 0.55s cubic-bezier(0.22,1,0.36,1)' }}
              >
                <polygon points="130,52 123,130 137,130" fill="var(--accent-primary)" />
                <polygon points="130,198 125,130 135,130" fill="var(--track-subtle)" />
                {/* Kaaba mini square emblem near tip */}
                <rect x="122" y="68" width="16" height="16" rx="2.5" fill="#0B0D11" stroke="#F5D97E" strokeWidth="1.8" />
                <line x1="122" y1="73.5" x2="138" y2="73.5" stroke="#D4AF37" strokeWidth="1.5" />
              </g>

              <circle cx="130" cy="130" r="8" fill="var(--bg-elevated)" stroke="var(--accent-primary)" strokeWidth="2" />
            </svg>
          </div>

          <div className="w-full text-center pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="text-lg font-bold tabular-nums" style={{ color: 'var(--accent-primary-text)' }}>
              {Math.round(calc.qiblaBearing)}° <span className="text-xs font-normal" style={{ color: 'var(--text-secondary)' }}>باتجاه {bearingDirectionAr(calc.qiblaBearing)}</span>
            </div>
          </div>
        </div>
      </section>

      {/* 6 Prayer Times Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
        {rows.map((row) => {
          const Icon = row.icon
          const isNext = calc.nextPrayerKey === row.key
          const isCurrent = calc.currentPrayerKey === row.key
          return (
            <div
              key={row.label}
              className="rounded-2xl p-4 text-center space-y-2 transition-all"
              style={{
                background: isNext
                  ? 'linear-gradient(145deg, rgba(212,175,55,0.20), rgba(212,175,55,0.05))'
                  : 'var(--bg-elevated)',
                border: isNext
                  ? '1px solid rgba(212,175,55,0.48)'
                  : isCurrent
                    ? '1px solid rgba(59,163,133,0.36)'
                    : '1px solid var(--border-subtle)',
                boxShadow: isNext ? '0 10px 28px -14px var(--accent-primary-glow)' : 'none',
              }}
            >
              <Icon
                className="w-4 h-4 mx-auto"
                style={{ color: isNext ? '#D4AF37' : isCurrent ? '#3BA385' : 'var(--text-muted)' }}
              />
              <div className="text-xs font-medium" style={{ color: isNext ? 'var(--accent-primary-text)' : 'var(--text-secondary)' }}>
                {row.label}
              </div>
              <div className="text-base sm:text-lg font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {fmtTime(row.time)}
              </div>
              {isNext && (
                <div className="text-[9.5px] font-semibold text-[#D4AF37]">القادمة</div>
              )}
              {!isNext && isCurrent && (
                <div className="text-[9.5px] font-semibold text-[#3BA385]">الحالية</div>
              )}
            </div>
          )
        })}
      </section>

      {/* Virtuous Times Section (Duha, Midnight, Last Third) */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 px-1">
          <Clock className="w-4 h-4 text-[#D4AF37]" />
          <h2 className="font-reading text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
            أوقات فاضلة يغفل عنها الكثيرون
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {virtuousTimes.map((item) => (
            <article
              key={item.id}
              className="surface-card rounded-[24px] p-5 flex flex-col justify-between gap-4"
              style={{ borderTop: `2px solid ${item.color}` }}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full"
                    style={{ backgroundColor: `${item.color}1C`, color: item.color }}
                  >
                    {item.badge}
                  </span>
                </div>
                <h3 className="font-reading text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
                  {item.title}
                </h3>
                <div className="text-lg font-bold tabular-nums" style={{ color: item.color }}>
                  {item.timeRange}
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {item.virtue}
                </p>
                <blockquote
                  className="font-reading text-base leading-relaxed pr-3 py-2 rounded-l-lg"
                  style={{
                    borderRight: `2px solid ${item.color}`,
                    backgroundColor: 'var(--bg-sunken)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {item.hadith}
                  <div className="text-[10px] font-ui mt-1" style={{ color: item.color }}>
                    {item.source}
                  </div>
                </blockquote>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onOpenStudio({
                      quote: item.hadith.replace(/^[«"]|[»"]$/g, ''),
                      bookTitle: item.title,
                      author: item.source,
                      template: 'lunar',
                      accent: item.id === 'last-third' ? 'emerald' : 'gold',
                      badgeLabel: `${item.badge} · ${item.timeRange}`,
                    })
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold cursor-pointer hover:brightness-110"
                  style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary-text)', border: '1px solid var(--border-strong)' }}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>بطاقة</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenAi({
                      contextText: `${item.hadith}\n(${item.source})`,
                      contextTitle: item.title,
                      autoPrompt: 'benefits',
                    })
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-medium cursor-pointer hover:brightness-110"
                  style={{ backgroundColor: 'var(--bg-elevated-2)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                >
                  <Bot className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>المُعين</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
