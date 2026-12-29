import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Compass, MapPin, Navigation, X } from 'lucide-react'
import {
  bearingDirectionAr,
  computePrayerSummary,
  readSavedCityLocation,
  saveCityLocation,
} from '../utils/prayerHelper'
import type { CityLocation } from '../types'

interface QuickQiblaModalProps {
  open: boolean
  onClose: () => void
  onOpenFullPrayer: () => void
  onNotify?: (message: string, tone?: 'success' | 'info' | 'error') => void
}

export const QuickQiblaModal: React.FC<QuickQiblaModalProps> = ({
  open,
  onClose,
  onOpenFullPrayer,
  onNotify,
}) => {
  const [location, setLocation] = useState<CityLocation>(() => readSavedCityLocation())
  const [deviceHeading, setDeviceHeading] = useState<number | null>(null)
  const [locating, setLocating] = useState(false)
  const compassHandlerRef = useRef<((e: DeviceOrientationEvent) => void) | null>(null)

  const stopCompass = () => {
    if (compassHandlerRef.current) {
      window.removeEventListener('deviceorientation', compassHandlerRef.current, true)
      compassHandlerRef.current = null
    }
    setDeviceHeading(null)
  }

  useEffect(() => {
    if (!open) {
      stopCompass()
      return
    }
    setLocation(readSavedCityLocation())
    return () => stopCompass()
  }, [open])

  const summary = useMemo(() => computePrayerSummary(location), [location])
  const qiblaVisualDeg =
    deviceHeading !== null ? (summary.qiblaBearing - deviceHeading + 360) % 360 : summary.qiblaBearing

  const toggleSensor = async () => {
    if (compassHandlerRef.current) {
      stopCompass()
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
      const maybeReq = (
        DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }
      ).requestPermission
      if (typeof maybeReq === 'function') {
        const res = await maybeReq()
        if (res !== 'granted') {
          onNotify?.('لم يُمنح إذن مستشعر البوصلة.', 'info')
          return
        }
      }
      compassHandlerRef.current = handler
      window.addEventListener('deviceorientation', handler, true)
      onNotify?.('فُعّلت بوصلة الهاتف الحية — وجّه جهازك نحو الكعبة', 'success')
    } catch {
      onNotify?.('مستشعر البوصلة غير متوفر على هذا الجهاز.', 'info')
    }
  }

  const updateGps = () => {
    if (!navigator.geolocation) {
      onNotify?.('متصفحك لا يدعم تحديد الموقع التلقائي.', 'error')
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
        saveCityLocation(custom)
        setLocation(custom)
        onNotify?.('تم تحديث اتجاه القبلة حسب موقعك الدقيق', 'success')
        setLocating(false)
      },
      () => {
        onNotify?.('تعذر تحديد الموقع الجغرافي الآن.', 'info')
        setLocating(false)
      },
      { timeout: 10000 }
    )
  }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[95] bg-black/72 flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm surface-card rounded-t-[28px] sm:rounded-[28px] p-5 sm:p-6 space-y-4 animate-slide-up"
        style={{
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
          paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1 rounded-full mx-auto mb-1" style={{ backgroundColor: 'var(--track-subtle)' }} />

        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
              <Compass className="w-3.5 h-3.5" />
              <span>بوصلة القبلة السريعة</span>
            </div>
            <p className="text-xs mt-0.5 flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
              <MapPin className="w-3 h-3" />
              <span>{location.name}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl cursor-pointer"
            style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-muted)' }}
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Crisp SVG Qibla Compass */}
        <div className="flex flex-col items-center gap-3 py-1">
          <div className="relative w-52 h-52 flex items-center justify-center">
            <svg viewBox="0 0 260 260" className="w-full h-full">
              <defs>
                <radialGradient id="quickCompassBg" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" style={{ stopColor: 'var(--compass-bg-1)' }} />
                  <stop offset="100%" style={{ stopColor: 'var(--compass-bg-2)' }} />
                </radialGradient>
              </defs>
              <circle cx="130" cy="130" r="122" fill="url(#quickCompassBg)" stroke="var(--border-strong)" strokeWidth="1.6" />
              <circle cx="130" cy="130" r="89" fill="none" stroke="var(--track-subtle)" strokeWidth="1" />
              {Array.from({ length: 36 }).map((_, i) => {
                const a = (i * 10 * Math.PI) / 180
                const major = i % 9 === 0
                return (
                  <line
                    key={i}
                    x1={130 + Math.sin(a) * (major ? 78 : 83)}
                    y1={130 - Math.cos(a) * (major ? 78 : 83)}
                    x2={130 + Math.sin(a) * 88}
                    y2={130 - Math.cos(a) * 88}
                    stroke={major ? 'var(--accent-primary)' : 'var(--text-muted)'}
                    strokeOpacity={major ? 1 : 0.4}
                    strokeWidth={major ? 2.2 : 1}
                    strokeLinecap="round"
                  />
                )
              })}
              <g fontFamily="var(--font-ui)" textAnchor="middle" dominantBaseline="central">
                <text x="130" y="25" fill="var(--accent-primary)" fontSize="16" fontWeight="700">ش</text>
                <text x="130" y="235" fill="var(--text-secondary)" fontSize="15" fontWeight="600">ج</text>
                <text x="235" y="130" fill="var(--text-secondary)" fontSize="15" fontWeight="600">ق</text>
                <text x="25" y="130" fill="var(--text-secondary)" fontSize="15" fontWeight="600">غ</text>
              </g>
              <g
                transform={`rotate(${qiblaVisualDeg} 130 130)`}
                style={{ transition: 'transform 0.45s cubic-bezier(0.22,1,0.36,1)' }}
              >
                <polygon points="130,52 123,130 137,130" fill="var(--accent-primary)" />
                <polygon points="130,198 125,130 135,130" fill="var(--track-subtle)" />
                <rect x="122" y="68" width="16" height="16" rx="2.5" fill="#0B0D11" stroke="#F5D97E" strokeWidth="1.8" />
                <line x1="122" y1="73.5" x2="138" y2="73.5" stroke="#D4AF37" strokeWidth="1.5" />
              </g>
              <circle cx="130" cy="130" r="8" fill="var(--bg-elevated)" stroke="var(--accent-primary)" strokeWidth="2" />
            </svg>
          </div>

          <div className="text-center">
            <div className="text-xl font-bold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
              {Math.round(summary.qiblaBearing)}°{' '}
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                باتجاه {bearingDirectionAr(summary.qiblaBearing)}
              </span>
            </div>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {deviceHeading !== null ? 'البوصلة الحية نشطة — أدر هاتفك ببطء' : 'اضغط لتفعيل مستشعر اتجاه الهاتف'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void toggleSensor()}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold cursor-pointer transition-all hover:brightness-110"
            style={{
              backgroundColor: deviceHeading !== null ? 'var(--accent-secondary)' : 'var(--accent-primary)',
              color: deviceHeading !== null ? '#FFFFFF' : 'var(--accent-primary-ink)',
            }}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>{deviceHeading !== null ? 'إيقاف المستشعر' : 'تشغيل المستشعر'}</span>
          </button>
          <button
            type="button"
            disabled={locating}
            onClick={updateGps}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold cursor-pointer transition-all hover:brightness-110 disabled:opacity-60"
            style={{
              backgroundColor: 'var(--bg-elevated-2)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>{locating ? 'جارٍ التحديد...' : 'تحديث موقعي'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onClose()
            onOpenFullPrayer()
          }}
          className="w-full py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-all hover:brightness-110"
          style={{
            backgroundColor: 'var(--accent-primary-soft)',
            color: 'var(--accent-primary)',
            border: '1px solid var(--border-strong)',
          }}
        >
          عرض جميع المواقيت والسنن ←
        </button>
      </div>
    </div>
  )
}
