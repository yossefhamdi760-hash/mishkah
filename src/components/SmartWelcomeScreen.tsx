import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronUp, Compass } from 'lucide-react'
import { DAILY_MESSAGES, type DailyMessage } from '../data/dailyBenefits'
import type { CityLocation } from '../types'
import {
  bearingDirectionAr,
  computePrayerSummary,
  formatCountdown,
  formatTimeAr,
  readSavedCityLocation,
} from '../utils/prayerHelper'

interface SmartWelcomeScreenProps {
  onDismiss: () => void
}

type OrientationPermissionState = 'checking' | 'auto' | 'needs-prompt' | 'granted' | 'denied' | 'unsupported'

type DeviceOrientationEventWithPermission = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

type WebkitDeviceOrientationEvent = DeviceOrientationEvent & {
  webkitCompassHeading?: number
  absolute?: boolean
}

/** Pick a concise, balanced authentic hadith or ayah that fits effortlessly with zero scroll */
function pickWelcomeMessage(): DailyMessage {
  const shortPool = DAILY_MESSAGES.filter(
    (m) => m.text.length <= 132 && !m.text.includes('...')
  )
  const pool = shortPool.length > 0 ? shortPool : DAILY_MESSAGES
  return pool[Math.floor(Math.random() * pool.length)] || DAILY_MESSAGES[0]
}

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360
}

function signedAngleDelta(from: number, to: number): number {
  return ((to - from + 540) % 360) - 180
}

export const SmartWelcomeScreen: React.FC<SmartWelcomeScreenProps> = ({ onDismiss }) => {
  const [now, setNow] = useState(() => new Date())
  const [location, setLocation] = useState<CityLocation>(() => readSavedCityLocation())
  const [message] = useState<DailyMessage>(() => pickWelcomeMessage())

  // Dismiss & swipe-up transition state
  const [exiting, setExiting] = useState(false)
  const [dragOffsetY, setDragOffsetY] = useState(0)
  const [dragging, setDragging] = useState(false)
  const pointerStartYRef = useRef<number | null>(null)
  const dismissedRef = useRef(false)

  // Live orientation sensor state
  const [sensorState, setSensorState] = useState<OrientationPermissionState>('checking')
  const [deviceHeading, setDeviceHeading] = useState<number | null>(null)
  const [continuousAngle, setContinuousAngle] = useState<number | null>(null)
  const lastAngleRef = useRef<number | null>(null)
  const hasAbsoluteRef = useRef(false)
  const listenerCleanupRef = useRef<(() => void) | null>(null)

  const summary = useMemo(() => computePrayerSummary(location, now), [location, now])

  // Target angle of the Qibla needle relative to screen top
  const targetNeedleDeg =
    deviceHeading !== null
      ? normalizeDeg(summary.qiblaBearing - deviceHeading)
      : normalizeDeg(summary.qiblaBearing)

  // Shortest-arc cumulative rotation to prevent 359° -> 0° spin-back flicker
  useEffect(() => {
    if (lastAngleRef.current === null) {
      lastAngleRef.current = targetNeedleDeg
      setContinuousAngle(targetNeedleDeg)
      return
    }
    const delta = signedAngleDelta(normalizeDeg(lastAngleRef.current), targetNeedleDeg)
    const next = lastAngleRef.current + delta
    lastAngleRef.current = next
    setContinuousAngle(next)
  }, [targetNeedleDeg])

  const renderedNeedleDeg = continuousAngle ?? targetNeedleDeg
  const qiblaDiff = deviceHeading !== null ? Math.abs(signedAngleDelta(deviceHeading, summary.qiblaBearing)) : null
  const isAligned = qiblaDiff !== null && qiblaDiff <= 8

  const triggerDismiss = useCallback(() => {
    if (dismissedRef.current) return
    dismissedRef.current = true
    setExiting(true)
    window.setTimeout(() => {
      onDismiss()
    }, 460)
  }, [onDismiss])

  // Lock body scroll & listen to prayer clock + saved location updates
  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const tick = window.setInterval(() => setNow(new Date()), 1000)
    const onLocChange = () => setLocation(readSavedCityLocation())
    window.addEventListener('mishkah:location-updated', onLocChange)

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        triggerDismiss()
        return
      }
      const target = e.target as HTMLElement | null
      if (target && target.closest('button, a, input, textarea, select')) return
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        triggerDismiss()
      }
    }
    window.addEventListener('keydown', onKeyDown)

    return () => {
      document.body.style.overflow = prevOverflow
      window.clearInterval(tick)
      window.removeEventListener('mishkah:location-updated', onLocChange)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [triggerDismiss])

  // Attach DeviceOrientation listeners cleanly
  const attachOrientationListeners = useCallback(() => {
    listenerCleanupRef.current?.()

    const handleAbsolute = (e: Event) => {
      const oe = e as WebkitDeviceOrientationEvent
      if (typeof oe.webkitCompassHeading === 'number' && !Number.isNaN(oe.webkitCompassHeading)) {
        hasAbsoluteRef.current = true
        setDeviceHeading(normalizeDeg(oe.webkitCompassHeading))
      } else if (typeof oe.alpha === 'number' && !Number.isNaN(oe.alpha)) {
        hasAbsoluteRef.current = true
        setDeviceHeading(normalizeDeg(360 - oe.alpha))
      }
    }

    const handleStandard = (e: Event) => {
      const oe = e as WebkitDeviceOrientationEvent
      if (typeof oe.webkitCompassHeading === 'number' && !Number.isNaN(oe.webkitCompassHeading)) {
        setDeviceHeading(normalizeDeg(oe.webkitCompassHeading))
        return
      }
      if (hasAbsoluteRef.current) return
      if (typeof oe.alpha === 'number' && !Number.isNaN(oe.alpha)) {
        setDeviceHeading(normalizeDeg(360 - oe.alpha))
      }
    }

    const supportsAbsolute = 'ondeviceorientationabsolute' in window
    if (supportsAbsolute) {
      window.addEventListener('deviceorientationabsolute', handleAbsolute, true)
    }
    window.addEventListener('deviceorientation', handleStandard, true)

    listenerCleanupRef.current = () => {
      if (supportsAbsolute) {
        window.removeEventListener('deviceorientationabsolute', handleAbsolute, true)
      }
      window.removeEventListener('deviceorientation', handleStandard, true)
    }
  }, [])

  // Auto-start compass sensor immediately on mount (zero clicks on Android/supported browsers;
  // quiet tap-only permission request on iOS Safari where required by the OS)
  useEffect(() => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setSensorState('unsupported')
      return
    }

    const ctor = window.DeviceOrientationEvent as DeviceOrientationEventWithPermission
    if (typeof ctor.requestPermission === 'function') {
      setSensorState('needs-prompt')
      return
    }

    attachOrientationListeners()
    setSensorState('auto')

    return () => {
      listenerCleanupRef.current?.()
      listenerCleanupRef.current = null
    }
  }, [attachOrientationListeners])

  const requestIosSensorPermission = async (e?: React.MouseEvent | React.TouchEvent) => {
    e?.stopPropagation()
    if (sensorState !== 'needs-prompt') return
    try {
      const ctor = window.DeviceOrientationEvent as DeviceOrientationEventWithPermission
      if (typeof ctor.requestPermission !== 'function') return
      const res = await ctor.requestPermission()
      if (res === 'granted') {
        attachOrientationListeners()
        setSensorState('granted')
      } else {
        setSensorState('denied')
      }
    } catch {
      setSensorState('denied')
    }
  }

  // Smooth swipe-up gesture handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    if (exiting || e.touches.length !== 1) return
    pointerStartYRef.current = e.touches[0].clientY
    setDragging(true)
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    if (exiting || pointerStartYRef.current === null || e.touches.length !== 1) return
    const delta = e.touches[0].clientY - pointerStartYRef.current
    // Only allow upward drag movement with gentle resistance if dragging down
    if (delta < 0) {
      setDragOffsetY(delta * 0.85)
    } else {
      setDragOffsetY(delta * 0.08)
    }
  }

  const handleTouchEnd = () => {
    if (pointerStartYRef.current === null) return
    const shouldDismiss = dragOffsetY <= -58
    pointerStartYRef.current = null
    setDragging(false)
    if (shouldDismiss) {
      triggerDismiss()
    } else {
      setDragOffsetY(0)
    }
  }

  const dragProgress = Math.min(1, Math.max(0, -dragOffsetY / 260))
  const overlayOpacity = exiting ? 0 : 1 - dragProgress * 0.45
  const overlayTransform = exiting
    ? 'translate3d(0, -34px, 0) scale(0.985)'
    : `translate3d(0, ${dragOffsetY}px, 0)`

  const countdown = formatCountdown(summary.nextTime.getTime() - now.getTime())
  const nextPrayerTime = formatTimeAr(summary.nextTime)
  const bearingDeg = Math.round(normalizeDeg(summary.qiblaBearing))

  // Precompute subtle precision watch ticks
  const ticks = useMemo(
    () =>
      Array.from({ length: 60 }, (_, i) => {
        const angle = (i * 6 * Math.PI) / 180
        const isCardinal = i % 15 === 0
        const isMajor = i % 5 === 0
        const outer = 104
        const inner = isCardinal ? 92 : isMajor ? 96 : 100
        return {
          i,
          x1: 120 + Math.sin(angle) * inner,
          y1: 120 - Math.cos(angle) * inner,
          x2: 120 + Math.sin(angle) * outer,
          y2: 120 - Math.cos(angle) * outer,
          isCardinal,
          isMajor,
        }
      }),
    []
  )

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="شاشة الترحيب الذكية — مِشكاة"
      dir="rtl"
      className="fixed inset-0 h-[100dvh] w-full z-50 overflow-hidden select-none touch-none flex flex-col items-center justify-between px-6"
      style={{
        backgroundColor: '#07090C',
        color: '#F2ECE1',
        paddingTop: 'max(1.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))',
        opacity: overlayOpacity,
        transform: overlayTransform,
        transition: dragging
          ? 'none'
          : 'opacity 460ms cubic-bezier(0.22, 1, 0.36, 1), transform 460ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      {/* Ultra-subtle luxury ambient glow (Mishkah Emerald + Gold) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(52% 38% at 50% 42%, rgba(59, 163, 133, 0.085), transparent 72%), radial-gradient(46% 32% at 50% 10%, rgba(212, 175, 55, 0.08), transparent 70%), radial-gradient(60% 40% at 50% 96%, rgba(212, 175, 55, 0.045), transparent 72%)',
        }}
      />

      {/* Top delicate hairline vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-[0.025]"
        style={{
          backgroundImage:
            'url("data:image/svg+xml,%3Csvg viewBox=\'0 0 240 240\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cfilter id=\'n\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'0.9\' numOctaves=\'3\' stitchTiles=\'stitch\'/%3E%3C/filter%3E%3Crect width=\'100%25\' height=\'100%25\' filter=\'url(%23n)\'/%3E%3C/svg%3E")',
          backgroundSize: '200px 200px',
        }}
      />

      {/* =========================================================
          1. TOP — Next Prayer, Time & Calm Countdown
         ========================================================= */}
      <header className="relative z-10 flex flex-col items-center text-center shrink-0 pt-1">
        <div
          className="flex items-center gap-2 text-[11px] font-medium tracking-[0.04em]"
          style={{ color: 'rgba(212, 175, 55, 0.78)' }}
        >
          <span>الصلاة القادمة</span>
          <span
            className="w-1 h-1 rounded-full"
            style={{ backgroundColor: 'rgba(59, 163, 133, 0.8)' }}
          />
          <span style={{ color: 'rgba(242, 236, 225, 0.56)' }}>{location.name}</span>
        </div>

        <div className="mt-1.5 flex items-baseline justify-center gap-2.5">
          <h1
            className="font-reading text-[30px] sm:text-[36px] font-bold leading-none"
            style={{ color: '#F5EFE4' }}
          >
            {summary.nextLabel}
          </h1>
          <span
            className="text-sm sm:text-[15px] font-medium"
            style={{ color: 'rgba(212, 175, 55, 0.92)' }}
          >
            {nextPrayerTime}
          </span>
        </div>

        <div
          dir="ltr"
          className="mt-2 font-ui text-[22px] sm:text-[26px] font-light tabular-nums tracking-[0.18em] leading-none"
          style={{ color: 'rgba(242, 236, 225, 0.88)' }}
          aria-label={`المتبقي ${countdown}`}
        >
          {countdown}
        </div>
      </header>

      {/* =========================================================
          2. CENTER — Compact Smartwatch-Style Live Qibla Compass
         ========================================================= */}
      <section
        className="relative z-10 flex flex-col items-center justify-center shrink-0 my-1"
        aria-label="بوصلة القبلة التلقائية"
      >
        <button
          type="button"
          onClick={sensorState === 'needs-prompt' ? requestIosSensorPermission : undefined}
          className={`relative w-[196px] h-[196px] sm:w-[228px] sm:h-[228px] max-w-[54vw] max-h-[30vh] rounded-full flex items-center justify-center focus:outline-none ${
            sensorState === 'needs-prompt' ? 'cursor-pointer active:scale-[0.985] transition-transform' : 'cursor-default'
          }`}
          aria-label={
            sensorState === 'needs-prompt'
              ? 'اضغط لتفعيل مستشعر اتجاه الهاتف نحو القبلة'
              : `اتجاه القبلة ${bearingDeg} درجة باتجاه ${bearingDirectionAr(summary.qiblaBearing)}`
          }
        >
          {/* Ambient breathing halo behind the watch dial */}
          <div
            aria-hidden="true"
            className="absolute -inset-6 rounded-full animate-welcome-halo pointer-events-none"
            style={{
              background: isAligned
                ? 'radial-gradient(circle, rgba(59, 163, 133, 0.28) 0%, rgba(212, 175, 55, 0.09) 46%, transparent 72%)'
                : 'radial-gradient(circle, rgba(212, 175, 55, 0.14) 0%, rgba(59, 163, 133, 0.07) 48%, transparent 72%)',
              transition: 'background 420ms ease',
            }}
          />

          <svg viewBox="0 0 240 240" className="relative w-full h-full overflow-visible">
            <defs>
              <radialGradient id="welcomeDialBg" cx="50%" cy="42%" r="60%">
                <stop offset="0%" stopColor="#141920" />
                <stop offset="68%" stopColor="#0B0E13" />
                <stop offset="100%" stopColor="#07090C" />
              </radialGradient>
              <linearGradient id="welcomeBezelStroke" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop
                  offset="0%"
                  stopColor={isAligned ? 'rgba(59, 163, 133, 0.72)' : 'rgba(212, 175, 55, 0.44)'}
                />
                <stop offset="50%" stopColor="rgba(255, 255, 255, 0.10)" />
                <stop
                  offset="100%"
                  stopColor={isAligned ? 'rgba(212, 175, 55, 0.56)' : 'rgba(59, 163, 133, 0.28)'}
                />
              </linearGradient>
              <linearGradient id="welcomeNeedleGold" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={isAligned ? '#6EE7B7' : '#F3DA86'} />
                <stop offset="100%" stopColor={isAligned ? '#3BA385' : '#B99228'} />
              </linearGradient>
            </defs>

            {/* Outer watch bezel */}
            <circle
              cx="120"
              cy="120"
              r="114"
              fill="url(#welcomeDialBg)"
              stroke="url(#welcomeBezelStroke)"
              strokeWidth="1.2"
            />

            {/* Delicate inner concentric rings */}
            <circle
              cx="120"
              cy="120"
              r="105"
              fill="none"
              stroke="rgba(255,255,255,0.045)"
              strokeWidth="0.75"
            />
            <circle
              cx="120"
              cy="120"
              r="72"
              fill="none"
              stroke={isAligned ? 'rgba(59, 163, 133, 0.34)' : 'rgba(212, 175, 55, 0.12)'}
              strokeWidth="0.9"
              style={{ transition: 'stroke 360ms ease' }}
            />

            {/* Fixed top alignment notch (represents phone top edge) */}
            <polygon
              points="120,2 115.5,9.5 124.5,9.5"
              fill={isAligned ? '#3BA385' : '#D4AF37'}
              opacity={isAligned ? 1 : 0.72}
              style={{ transition: 'fill 320ms ease, opacity 320ms ease' }}
            />

            {/* 60 fine watch-dial ticks */}
            {ticks.map((t) => (
              <line
                key={t.i}
                x1={t.x1}
                y1={t.y1}
                x2={t.x2}
                y2={t.y2}
                stroke={
                  t.isCardinal
                    ? 'rgba(212, 175, 55, 0.85)'
                    : t.isMajor
                      ? 'rgba(242, 236, 225, 0.42)'
                      : 'rgba(242, 236, 225, 0.14)'
                }
                strokeWidth={t.isCardinal ? 1.8 : t.isMajor ? 1.1 : 0.75}
                strokeLinecap="round"
              />
            ))}

            {/* Cardinal Arabic letters inside the bezel */}
            <g
              fontFamily="var(--font-ui)"
              textAnchor="middle"
              dominantBaseline="central"
              fontSize="11.5"
              fontWeight="600"
            >
              <text x="120" y="34" fill="rgba(212, 175, 55, 0.9)">ش</text>
              <text x="120" y="206" fill="rgba(242, 236, 225, 0.42)">ج</text>
              <text x="206" y="120" fill="rgba(242, 236, 225, 0.42)">ق</text>
              <text x="34" y="120" fill="rgba(242, 236, 225, 0.42)">غ</text>
            </g>

            {/* Rotating Qibla needle & minimalist Kaaba glyph */}
            <g
              style={{
                transformOrigin: '120px 120px',
                transform: `rotate(${renderedNeedleDeg}deg)`,
                transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {/* Soft guide ray */}
              <line
                x1="120"
                y1="44"
                x2="120"
                y2="120"
                stroke={isAligned ? 'rgba(59, 163, 133, 0.55)' : 'rgba(212, 175, 55, 0.3)'}
                strokeWidth="1"
              />

              {/* Forward needle */}
              <polygon
                points="120,44 114.5,120 125.5,120"
                fill="url(#welcomeNeedleGold)"
              />

              {/* Counterweight tail */}
              <polygon
                points="120,174 116.5,120 123.5,120"
                fill="rgba(242, 236, 225, 0.14)"
              />

              {/* Minimalist Kaaba emblem anchored on the Qibla axis */}
              <rect
                x="112.5"
                y="57.5"
                width="15"
                height="15"
                rx="2.6"
                fill="#07090C"
                stroke={isAligned ? '#6EE7B7' : '#F3DA86'}
                strokeWidth="1.5"
              />
              <line
                x1="112.5"
                y1="62.2"
                x2="127.5"
                y2="62.2"
                stroke={isAligned ? '#3BA385' : '#D4AF37'}
                strokeWidth="1.4"
              />
            </g>

            {/* Center pivot jewel */}
            <circle cx="120" cy="120" r="8.5" fill="#0B0E13" stroke="rgba(212, 175, 55, 0.68)" strokeWidth="1.4" />
            <circle cx="120" cy="120" r="2.8" fill={isAligned ? '#3BA385' : '#D4AF37'} />
          </svg>
        </button>

        {/* Quiet, minimal compass readout below the dial */}
        <div className="mt-3.5 flex flex-col items-center gap-1.5 text-center">
          <div className="flex items-center gap-2 text-xs">
            <span
              className="font-semibold tabular-nums"
              style={{ color: isAligned ? '#6EE7B7' : '#D4AF37' }}
              dir="ltr"
            >
              {bearingDeg}°
            </span>
            <span style={{ color: 'rgba(242, 236, 225, 0.25)' }}>·</span>
            <span style={{ color: isAligned ? '#6EE7B7' : 'rgba(242, 236, 225, 0.72)' }}>
              {isAligned ? 'أنت بمحاذاة القبلة' : `القبلة ${bearingDirectionAr(summary.qiblaBearing)}`}
            </span>
          </div>

          {sensorState === 'needs-prompt' ? (
            <button
              type="button"
              onClick={requestIosSensorPermission}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10.5px] font-medium cursor-pointer transition-all hover:brightness-110 active:scale-95"
              style={{
                backgroundColor: 'rgba(212, 175, 55, 0.12)',
                color: '#E5CA6A',
                border: '1px solid rgba(212, 175, 55, 0.3)',
              }}
            >
              <Compass className="w-3 h-3" />
              <span>اضغط لتفعيل مستشعر البوصلة</span>
            </button>
          ) : (
            <div
              className="inline-flex items-center gap-1.5 text-[10.5px]"
              style={{ color: 'rgba(242, 236, 225, 0.42)' }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{
                  backgroundColor:
                    deviceHeading !== null
                      ? '#3BA385'
                      : 'rgba(212, 175, 55, 0.5)',
                }}
              />
              <span>
                {deviceHeading !== null
                  ? 'البوصلة الحية نشطة تلقائياً'
                  : sensorState === 'denied'
                    ? 'تم تعطيل إذن البوصلة — الزاوية حسب موقعك'
                    : 'الاتجاه المحسوب حسب موقعك'}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* =========================================================
          3. BELOW COMPASS — «رسالة لك الآن» (Calm, Uncluttered)
         ========================================================= */}
      <section className="relative z-10 max-w-md w-full text-center space-y-2.5 shrink-0 px-1">
        <div className="flex items-center justify-center gap-3">
          <span
            className="w-6 h-px"
            style={{ background: 'linear-gradient(to left, rgba(212, 175, 55, 0.5), transparent)' }}
          />
          <span
            className="text-[10.5px] font-medium tracking-[0.06em]"
            style={{ color: 'rgba(212, 175, 55, 0.84)' }}
          >
            رسالة لك الآن
          </span>
          <span
            className="w-6 h-px"
            style={{ background: 'linear-gradient(to right, rgba(212, 175, 55, 0.5), transparent)' }}
          />
        </div>

        <p
          className="font-reading text-[19px] sm:text-[22px] leading-[1.78] font-medium"
          style={{ color: 'rgba(242, 236, 225, 0.94)' }}
        >
          {message.text}
        </p>

        <p
          className="text-[10.5px] sm:text-[11px] leading-relaxed"
          style={{ color: 'rgba(242, 236, 225, 0.45)' }}
        >
          {message.source}
        </p>
      </section>

      {/* =========================================================
          4. BOTTOM — Calm Skip / Enter Cue (Tap or Swipe Up)
         ========================================================= */}
      <footer className="relative z-10 w-full flex flex-col items-center shrink-0 pt-2">
        <button
          type="button"
          onClick={triggerDismiss}
          className="group flex flex-col items-center gap-1.5 py-2.5 px-6 rounded-full cursor-pointer focus:outline-none transition-opacity hover:opacity-100 active:scale-[0.98]"
          style={{ color: 'rgba(242, 236, 225, 0.72)' }}
        >
          <ChevronUp
            className="w-4 h-4 animate-welcome-breath"
            style={{ color: 'rgba(212, 175, 55, 0.85)' }}
          />
          <span className="text-[12px] sm:text-[12.5px] font-medium tracking-[0.02em]">
            اضغط للتخطي والدخول إلى مِشكاة
          </span>
        </button>
      </footer>
    </div>
  )
}
