import { CalculationMethod, Coordinates, Prayer, PrayerTimes, Qibla, SunnahTimes } from 'adhan'
import { DEFAULT_CITY } from '../data/cities'
import type { CityLocation } from '../types'

export const LOCATION_STORAGE_KEY = 'mishkah-prayer-location-v1'

export function getCalculationParams(method: CityLocation['calculationMethod']) {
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

export const PRAYER_NAMES_AR: Record<string, string> = {
  fajr: 'الفجر',
  sunrise: 'الشروق',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
  none: 'الفجر القادم',
}

export function readSavedCityLocation(): CityLocation {
  try {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY)
    if (raw) return JSON.parse(raw) as CityLocation
  } catch {
    // ignore storage errors
  }
  return DEFAULT_CITY
}

export function saveCityLocation(city: CityLocation): void {
  try {
    localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(city))
    window.dispatchEvent(new Event('mishkah:location-updated'))
  } catch {
    // ignore
  }
}

export function formatTimeAr(date: Date): string {
  return new Intl.DateTimeFormat('ar-EG', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date)
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':')
}

export function bearingDirectionAr(deg: number): string {
  const dirs = [
    'الشمال',
    'الشمال الشرقي',
    'الشرق',
    'الجنوب الشرقي',
    'الجنوب',
    'الجنوب الغربي',
    'الغرب',
    'الشمال الغربي',
  ]
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8
  return dirs[idx]
}

export interface ComputedPrayerSummary {
  location: CityLocation
  pt: PrayerTimes
  sunnah: SunnahTimes
  qiblaBearing: number
  currentPrayerKey: string
  nextPrayerKey: string
  nextTime: Date
  nextLabel: string
  isDaytime: boolean
}

export function computePrayerSummary(location: CityLocation, now = new Date()): ComputedPrayerSummary {
  const coords = new Coordinates(location.lat, location.lng)
  const params = getCalculationParams(location.calculationMethod)
  const pt = new PrayerTimes(coords, now, params)
  const sunnah = new SunnahTimes(pt)
  const qiblaBearing = Qibla(coords)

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

  const nowMs = now.getTime()
  const isDaytime = nowMs >= pt.sunrise.getTime() && nowMs <= pt.maghrib.getTime()

  return {
    location,
    pt,
    sunnah,
    qiblaBearing,
    currentPrayerKey,
    nextPrayerKey,
    nextTime,
    nextLabel,
    isDaytime,
  }
}
