import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Maximize2, RotateCcw, Sparkles, X } from 'lucide-react'
import type { StudioLaunchPayload } from '../types'
import type { LunarCalendarDay } from '../utils/hijriCalendar'
import { getMoonPhaseInfo } from '../utils/hijriCalendar'
import { ObservatoryDayStrip, type ObservatoryFloatingState } from './ObservatoryDayStrip'

interface ObservatorySharedProps {
  monthDays: LunarCalendarDay[]
  activeHijriDay: number
  hijriDateLabel: string
  gregorianDateLabel: string
  onSelectDay: (day: LunarCalendarDay) => void
  onOpenStudio?: (payload: StudioLaunchPayload) => void
  mode: 'artistic' | 'realistic'
  onChangeMode: (mode: 'artistic' | 'realistic') => void
}

function markerColor(day: LunarCalendarDay): string {
  if (day.primaryKind === 'major') return '#F6D365'
  if (day.primaryKind === 'white') return '#EAF2FF'
  if (day.primaryKind === 'sunnah') return '#5EEAD4'
  if (day.primaryKind === 'sacred') return '#E2B857'
  return '#7D92B8'
}

// Deterministic calm starfield so renders are stable and super light
const STARS = Array.from({ length: 46 }).map((_, i) => {
  const seed = (i * 9301 + 49297) % 233280
  const seed2 = (i * 4517 + 12937) % 233280
  const x = (seed / 233280) * 1000
  const y = (seed2 / 233280) * 520
  const r = i % 9 === 0 ? 2.4 : i % 4 === 0 ? 1.6 : 1.0
  const opacity = 0.35 + ((i * 37) % 55) / 100
  const sparkle = i % 11 === 0
  return { x, y, r, opacity, sparkle, delay: (i % 7) * 0.65 }
})

export const ArtisticObservatory: React.FC<ObservatorySharedProps> = ({
  monthDays,
  activeHijriDay,
  hijriDateLabel,
  gregorianDateLabel,
  onSelectDay,
  onOpenStudio,
  mode,
  onChangeMode,
}) => {
  const [floating, setFloating] = useState<ObservatoryFloatingState | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [isExpanded, setIsExpanded] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const closeTimerRef = useRef<number | null>(null)
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null)
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null)

  useEffect(() => {
    if (!isExpanded) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsExpanded(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isExpanded])

  const resetView = useCallback(() => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }, [])

  const handleViewportWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault()
    const delta = e.deltaY < 0 ? 1.12 : 0.89
    setZoom((z) => Math.min(2.8, Math.max(0.85, Number((z * delta).toFixed(3)))))
  }, [])

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement).closest('button')) return
      e.currentTarget.setPointerCapture?.(e.pointerId)
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointersRef.current.size === 1) {
        dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y }
      } else if (pointersRef.current.size === 2) {
        const pts = Array.from(pointersRef.current.values())
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
        pinchStartRef.current = { dist, zoom }
        dragStartRef.current = null
      }
    },
    [pan.x, pan.y, zoom]
  )

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values())
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
      if (pinchStartRef.current.dist > 10) {
        const nextZoom = Math.min(2.8, Math.max(0.85, pinchStartRef.current.zoom * (dist / pinchStartRef.current.dist)))
        setZoom(Number(nextZoom.toFixed(3)))
      }
    } else if (pointersRef.current.size === 1 && dragStartRef.current) {
      const dx = e.clientX - dragStartRef.current.x
      const dy = e.clientY - dragStartRef.current.y
      setPan({ x: dragStartRef.current.panX + dx, y: dragStartRef.current.panY + dy })
    }
  }, [])

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId)
    if (pointersRef.current.size < 2) pinchStartRef.current = null
    if (pointersRef.current.size === 0) dragStartRef.current = null
  }, [])

  const cancelClose = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }, [])

  const scheduleClose = useCallback(() => {
    cancelClose()
    if (typeof document !== 'undefined' && !document.hasFocus()) return
    closeTimerRef.current = window.setTimeout(() => {
      setFloating((prev) => (prev?.pinned ? prev : null))
      closeTimerRef.current = null
    }, 280)
  }, [cancelClose])

  useEffect(() => () => cancelClose(), [cancelClose])

  const handleHoverDay = useCallback(
    (day: LunarCalendarDay, source: 'orbit' | 'strip', anchorXPct = 50) => {
      cancelClose()
      setFloating((prev) => (prev?.pinned ? prev : { day, source, anchorXPct, pinned: false }))
    },
    [cancelClose]
  )

  const handlePinDay = useCallback(
    (day: LunarCalendarDay, source: 'orbit' | 'strip', anchorXPct = 50) => {
      cancelClose()
      setFloating({ day, source, anchorXPct, pinned: true })
    },
    [cancelClose]
  )

  const phaseInfo = getMoonPhaseInfo(activeHijriDay)

  const cx = 500
  const cy = 278
  const rx = 318
  const ry = 126

  // Compute day marker positions around the tilted elliptical orbit
  const markers = useMemo(() => {
    const total = Math.max(29, monthDays.length)
    return monthDays.map((day, idx) => {
      const frac = idx / total
      const angle = -Math.PI * 0.12 - frac * Math.PI * 2
      const x = cx + Math.cos(angle) * rx
      const y = cy + Math.sin(angle) * ry
      const isBack = Math.sin(angle) < 0
      return { day, x, y, angle, isBack }
    })
  }, [monthDays])

  // Moon position synced with activeHijriDay
  const moonPos = useMemo(() => {
    const frac = Math.max(0, Math.min(1, (activeHijriDay - 1) / 29.53))
    const angle = -Math.PI * 0.12 - frac * Math.PI * 2
    return {
      x: cx + Math.cos(angle) * rx,
      y: cy + Math.sin(angle) * ry,
    }
  }, [activeHijriDay])

  const handleCopyHadith = (day: LunarCalendarDay) => {
    const occ = day.occasions[0]
    if (!occ) return
    const text = `${occ.hadith}\n(${occ.source})`
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedId(occ.id)
      window.setTimeout(() => setCopiedId(null), 1600)
    })
  }

  const backMarkers = markers.filter((m) => m.isBack)
  const frontMarkers = markers.filter((m) => !m.isBack)

  const renderMarker = (m: (typeof markers)[number]) => {
    const { day, x, y } = m
    const isToday = day.hijri.day === activeHijriDay || day.isToday
    const isSpecial = day.primaryKind !== 'none'
    const isActive = floating?.day.hijri.day === day.hijri.day && floating.day.hijri.month === day.hijri.month
    const col = markerColor(day)
    const baseR = isToday ? 8.5 : isSpecial ? 6 : 3.6
    const anchorXPct = (x / 1000) * 100

    return (
      <g
        key={`${day.hijri.year}-${day.hijri.month}-${day.hijri.day}`}
        className="cursor-pointer transition-transform duration-150"
        onMouseEnter={() => handleHoverDay(day, 'orbit', anchorXPct)}
        onMouseLeave={scheduleClose}
        onClick={(e) => {
          e.stopPropagation()
          handlePinDay(day, 'orbit', anchorXPct)
        }}
      >
        {/* Invisible comfortable touch/click hit area */}
        <circle cx={x} cy={y} r={22} fill="transparent" />

        {/* Soft glow halo */}
        {(isSpecial || isToday || isActive) && (
          <circle
            cx={x}
            cy={y}
            r={isToday ? 19 : isActive ? 16 : 13}
            fill={col}
            opacity={isToday ? 0.28 : isActive ? 0.3 : 0.16}
          />
        )}

        {/* Pulsing ring for today */}
        {isToday && (
          <circle
            cx={x}
            cy={y}
            r={14}
            fill="none"
            stroke="#F6D365"
            strokeWidth="1.5"
            opacity="0.85"
            className="animate-soft-pulse"
          />
        )}

        {/* Core orbital bead */}
        <circle
          cx={x}
          cy={y}
          r={isActive ? baseR + 1.8 : baseR}
          fill={col}
          stroke="#0A1026"
          strokeWidth={isToday ? 2 : 1.2}
        />
      </g>
    )
  }

  return (
    <div
      data-observatory-root
      className={
        isExpanded
          ? 'fixed inset-0 z-[80] w-screen h-dvh bg-[#0B122B] flex flex-col overflow-hidden select-none'
          : 'relative w-full select-none'
      }
      onClick={() => {
        if (floating?.pinned) setFloating(null)
      }}
    >
      <div
        onWheel={handleViewportWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={
          isExpanded
            ? 'relative w-full flex-1 min-h-0 overflow-hidden touch-none cursor-grab active:cursor-grabbing'
            : 'relative w-full h-[330px] sm:h-[440px] lg:h-[500px] rounded-[24px] sm:rounded-[28px] overflow-hidden touch-none cursor-grab active:cursor-grabbing'
        }
        style={{
          background: 'radial-gradient(120% 95% at 50% 42%, #1C3B70 0%, #112047 52%, #0B122B 100%)',
          border: isExpanded ? 'none' : '1px solid rgba(41, 90, 150, 0.6)',
          boxShadow: isExpanded
            ? 'none'
            : '0 22px 60px -28px rgba(3, 8, 22, 0.8), inset 0 1px 0 rgba(184, 215, 255, 0.14)',
        }}
      >
      {/* Pure Lightweight SVG Anime/Celestial Scene with smooth zoom & pan */}
      <div
        className="w-full h-full will-change-transform"
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          transformOrigin: '50% 50%',
        }}
      >
      <svg
        viewBox="0 0 1000 520"
        preserveAspectRatio="xMidYMid slice"
        className="relative z-0 w-full h-full block"
        role="img"
        aria-label="المرصد الكوني الفني الخفيف"
      >
        <defs>
          <radialGradient id="art-sky-nebula-1" cx="72%" cy="22%" r="48%">
            <stop offset="0%" stopColor="#E5C158" stopOpacity="0.18" />
            <stop offset="45%" stopColor="#3A7DD8" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#0B122B" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="art-sky-nebula-2" cx="22%" cy="76%" r="52%">
            <stop offset="0%" stopColor="#B8D7FF" stopOpacity="0.18" />
            <stop offset="50%" stopColor="#1C3B70" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#0B122B" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="art-earth-halo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#7FD8FF" stopOpacity="0.38" />
            <stop offset="60%" stopColor="#4F9CF5" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#4F9CF5" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="art-earth-ocean" cx="35%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#54B8E8" />
            <stop offset="42%" stopColor="#2769B0" />
            <stop offset="82%" stopColor="#143263" />
            <stop offset="100%" stopColor="#0A1835" />
          </radialGradient>
          <radialGradient id="art-earth-shade" cx="76%" cy="68%" r="64%">
            <stop offset="0%" stopColor="#070B1E" stopOpacity="0.72" />
            <stop offset="58%" stopColor="#0D1633" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#0D1633" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="art-sun-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFF7DC" stopOpacity="0.95" />
            <stop offset="28%" stopColor="#F6D365" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#F6D365" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="art-moon-body" cx="36%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FFFDF5" />
            <stop offset="55%" stopColor="#E6DCC6" />
            <stop offset="100%" stopColor="#9FA7BD" />
          </radialGradient>
          <linearGradient id="art-orbit-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F6D365" stopOpacity="0.6" />
            <stop offset="50%" stopColor="#8ED1FC" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#5EEAD4" stopOpacity="0.55" />
          </linearGradient>
          <clipPath id="art-earth-clip">
            <circle cx={cx} cy={cy} r={104} />
          </clipPath>
        </defs>

        {/* Ambient Anime Sky Nebulae */}
        <rect width="1000" height="520" fill="url(#art-sky-nebula-1)" />
        <rect width="1000" height="520" fill="url(#art-sky-nebula-2)" />

        {/* Subtle Celestial Arc Rings */}
        <ellipse cx={cx} cy={cy} rx={410} ry={178} fill="none" stroke="rgba(255,255,255,0.05)" strokeDasharray="4 10" />
        <ellipse cx={cx} cy={cy} rx={215} ry={96} fill="none" stroke="rgba(246,211,101,0.09)" />

        {/* Soft Sun Flare in upper-right distance */}
        <circle cx={850} cy={125} r={88} fill="url(#art-sun-glow)" opacity="0.55" />
        <circle cx={850} cy={125} r={11} fill="#FFF7DC" opacity="0.92" />

        {/* Delicate Twinkling Stars & 4-point Sparkles */}
        {STARS.map((s, idx) =>
          s.sparkle ? (
            <g key={idx} transform={`translate(${s.x}, ${s.y})`} opacity={s.opacity}>
              <path
                d="M0 -8 L1.8 -1.8 L8 0 L1.8 1.8 L0 8 L-1.8 1.8 L-8 0 L-1.8 -1.8 Z"
                fill="#FFF4D6"
                className="animate-soft-pulse"
                style={{ animationDelay: `${s.delay}s` }}
              />
            </g>
          ) : (
            <circle
              key={idx}
              cx={s.x}
              cy={s.y}
              r={s.r}
              fill={idx % 5 === 0 ? '#FFE6A8' : '#DCEBFF'}
              opacity={s.opacity}
            />
          )
        )}

        {/* Orbit Back Half */}
        <ellipse
          cx={cx}
          cy={cy}
          rx={rx}
          ry={ry}
          fill="none"
          stroke="url(#art-orbit-grad)"
          strokeWidth="1.6"
          strokeDasharray="6 6"
          opacity="0.52"
        />

        {/* Back-half Markers */}
        {backMarkers.map(renderMarker)}

        {/* Earth Luminous Atmospheric Halo */}
        <circle cx={cx} cy={cy} r={152} fill="url(#art-earth-halo)" />

        {/* Illustrated Stylized Anime Earth */}
        <g clipPath="url(#art-earth-clip)">
          <circle cx={cx} cy={cy} r={104} fill="url(#art-earth-ocean)" />

          {/* Stylized painterly continents (emerald-teal + soft gold highlights) */}
          <path
            d="M445 208 C462 198, 492 204, 502 222 C510 236, 496 250, 480 256 C468 260, 456 276, 466 292 C474 306, 462 326, 444 334 C432 318, 428 292, 434 268 C438 250, 430 220, 445 208 Z"
            fill="#43B59B"
            opacity="0.82"
          />
          <path
            d="M522 220 C548 214, 578 228, 588 254 C596 276, 576 296, 558 308 C544 316, 536 336, 520 340 C512 316, 514 286, 526 266 C534 252, 508 224, 522 220 Z"
            fill="#3AA189"
            opacity="0.78"
          />
          {/* Subtle golden desert belt (Arabian peninsula & Sahara hint) */}
          <path
            d="M506 238 C520 236, 538 242, 542 254 C534 264, 516 262, 508 252 Z"
            fill="#DFBE74"
            opacity="0.6"
          />
          {/* Soft polar glow */}
          <ellipse cx={cx} cy={cy - 98} rx={68} ry={16} fill="#EBF6FF" opacity="0.58" />
          {/* Gentle anime drifting clouds */}
          <ellipse cx={cx - 32} cy={cy - 28} rx={44} ry={10} fill="#FFFFFF" opacity="0.34" />
          <ellipse cx={cx + 38} cy={cy + 24} rx={52} ry={9} fill="#FFFFFF" opacity="0.28" />
          <ellipse cx={cx - 12} cy={cy + 46} rx={36} ry={7} fill="#E6F4FF" opacity="0.25" />

          {/* Night-side shadow crescent & tiny warm city glints */}
          <circle cx={cx} cy={cy} r={104} fill="url(#art-earth-shade)" />
          <circle cx={cx + 50} cy={cy + 14} r={1.8} fill="#FFE28F" opacity="0.82" />
          <circle cx={cx + 56} cy={cy + 22} r={1.3} fill="#FFE28F" opacity="0.7" />
          <circle cx={cx + 42} cy={cy + 28} r={1.5} fill="#FFE28F" opacity="0.75" />
          <circle cx={cx + 62} cy={cy + 4} r={1.2} fill="#FFE28F" opacity="0.65" />
        </g>

        {/* Crisp luminous atmospheric rim arc */}
        <circle
          cx={cx}
          cy={cy}
          r={105}
          fill="none"
          stroke="rgba(165, 222, 255, 0.58)"
          strokeWidth="2.2"
        />

        {/* Front-half Markers */}
        {frontMarkers.map(renderMarker)}

        {/* Stylized Luminous Moon */}
        <g transform={`translate(${moonPos.x}, ${moonPos.y})`}>
          <circle r={34} fill="rgba(234, 242, 255, 0.16)" />
          <circle r={20} fill="url(#art-moon-body)" stroke="#FFF9E6" strokeWidth="1" />
          <circle cx={-6} cy={-4} r={3.8} fill="#BFC7D8" opacity="0.45" />
          <circle cx={6} cy={5} r={2.8} fill="#BFC7D8" opacity="0.38" />
          <circle cx={-2} cy={8} r={2.2} fill="#BFC7D8" opacity="0.32" />
          {/* Gentle phase shadow */}
          {phaseInfo.illuminationPercent < 88 && (
            <path
              d="M0 -20 A20 20 0 0 0 0 20 A11 20 0 0 1 0 -20 Z"
              fill="#131A38"
              opacity={0.72 * (1 - phaseInfo.illuminationPercent / 100)}
            />
          )}
        </g>
      </svg>
      </div>

      {/* Top-Right Astronomical Date Overlay */}
      <div className="pointer-events-none z-20 absolute top-3 right-3 sm:top-4 sm:right-6 max-w-[54%] sm:max-w-[58%]">
        <div
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] sm:text-[10.5px] font-medium mb-1"
          style={{
            backgroundColor: 'rgba(28, 59, 112, 0.78)',
            border: '1px solid rgba(229, 193, 88, 0.5)',
            color: '#E5C158',
          }}
        >
          <Sparkles className="w-3 h-3" />
          <span>الوضع الفني الخفيف · افتراضي سريع</span>
        </div>
        <h1 className="font-reading text-[15px] sm:text-2xl lg:text-[28px] font-bold leading-snug drop-shadow text-[#FFF9EC] text-balance">
          {hijriDateLabel}
        </h1>
        <p className="text-[10.5px] sm:text-xs mt-0.5 text-[#B8D7FF]">
          {gregorianDateLabel} م · {phaseInfo.name}
        </p>
      </div>

      {/* Top-Left Mode Switcher Pill + Zoom Reset + Fullscreen Toggle */}
      <div className="absolute z-20 top-3 left-3 sm:top-4 sm:left-6 flex flex-wrap items-center justify-end gap-1.5 max-w-[50%]" onClick={(e) => e.stopPropagation()}>
        <div
          className="inline-flex items-center p-0.5 rounded-full text-[10px] sm:text-[10.5px] font-semibold"
          style={{
            backgroundColor: 'rgba(10, 15, 32, 0.92)',
            border: '1px solid rgba(255,255,255,0.14)',
          }}
        >
          <button
            type="button"
            onClick={() => onChangeMode('artistic')}
            className="px-2 sm:px-2.5 py-1.5 rounded-full cursor-pointer transition-all"
            style={{
              backgroundColor: mode === 'artistic' ? 'rgba(246, 211, 101, 0.22)' : 'transparent',
              color: mode === 'artistic' ? '#F6D365' : '#AEB8CC',
            }}
          >
            فني
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('realistic')}
            className="px-2 sm:px-2.5 py-1.5 rounded-full cursor-pointer transition-all"
            style={{
              backgroundColor: mode === 'realistic' ? 'rgba(94, 234, 212, 0.2)' : 'transparent',
              color: mode === 'realistic' ? '#5EEAD4' : '#AEB8CC',
            }}
          >
            واقعي 3D
          </button>
        </div>

        {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
          <button
            type="button"
            onClick={resetView}
            title="إعادة ضبط التكبير"
            aria-label="إعادة ضبط التكبير"
            className="p-2 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl cursor-pointer transition-all hover:brightness-125"
            style={{
              backgroundColor: 'rgba(10, 15, 32, 0.92)',
              color: '#CBD5E8',
              border: '1px solid rgba(255,255,255,0.14)',
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setIsExpanded((v) => !v)}
          title={isExpanded ? 'إغلاق ملء الشاشة' : 'تكبير ملء الشاشة'}
          aria-label={isExpanded ? 'إغلاق ملء الشاشة' : 'تكبير ملء الشاشة'}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-xl text-[11px] font-semibold cursor-pointer transition-all hover:brightness-125"
          style={{
            backgroundColor: isExpanded ? 'rgba(246, 211, 101, 0.22)' : 'rgba(10, 15, 32, 0.92)',
            color: isExpanded ? '#F6D365' : '#F6F0E6',
            border: isExpanded ? '1px solid rgba(246, 211, 101, 0.55)' : '1px solid rgba(255,255,255,0.16)',
          }}
        >
          {isExpanded ? <X className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{isExpanded ? 'إغلاق' : 'ملء الشاشة'}</span>
        </button>
      </div>

      {/* Bottom-Right Live Astronomical Telemetry */}
      <div
        className="pointer-events-none z-20 absolute bottom-3.5 right-3.5 sm:bottom-5 sm:right-6 flex flex-wrap items-center gap-2 sm:gap-3 px-3 py-2 sm:px-4 sm:py-2.5 rounded-2xl"
        style={{
          backgroundColor: 'rgba(8, 12, 28, 0.9)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
        }}
      >
        <div className="text-right">
          <div className="text-[9.5px] text-[#A2AEC7]">إضاءة القمر</div>
          <div className="text-xs sm:text-sm font-bold tabular-nums text-[#EAF2FF]">
            {phaseInfo.illuminationPercent}%
          </div>
        </div>
        <span className="w-px h-6 bg-white/12" />
        <div className="text-right">
          <div className="text-[9.5px] text-[#A2AEC7]">عمر القمر</div>
          <div className="text-xs sm:text-sm font-bold tabular-nums text-[#F6D365]">
            {activeHijriDay} <span className="text-[10px] font-normal">يوم</span>
          </div>
        </div>
        <span className="w-px h-6 bg-white/12 hidden sm:block" />
        <div className="text-right hidden sm:block">
          <div className="text-[9.5px] text-[#A2AEC7]">المنزلة</div>
          <div className="text-xs font-semibold text-[#F6F0E6]">{phaseInfo.name}</div>
        </div>
      </div>

      {/* Bottom-Left Legend */}
      <div
        className="pointer-events-none z-20 hidden md:flex items-center gap-3 absolute bottom-5 left-6 px-3.5 py-2 rounded-2xl text-[10.5px]"
        style={{
          backgroundColor: 'rgba(8, 12, 28, 0.9)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          color: '#CBD5E8',
        }}
      >
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#F6D365]" />
          مواسم وحُرُم
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#EAF2FF]" />
          الأيام البيض
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#5EEAD4]" />
          الاثنين والخميس
        </span>
        <span className="opacity-35">|</span>
        <span className="text-[10px] text-[#9AA8C4]">مرّر على المدار أو الشريط بالأسفل</span>
      </div>
      </div>

      {/* Interactive Bottom Daily Strip + Unclipped Floating Hadith Card */}
      <div className={isExpanded ? 'px-3 sm:px-6 pb-3 pt-1 bg-[#0B122B] border-t border-[#295A96]/60 shrink-0' : ''}>
        <ObservatoryDayStrip
          monthDays={monthDays}
          activeHijriDay={activeHijriDay}
          floating={floating}
          copiedId={copiedId}
          onHoverDay={handleHoverDay}
          onPinDay={handlePinDay}
          onScheduleClose={scheduleClose}
          onCancelClose={cancelClose}
          onUnpin={() => setFloating((prev) => (prev ? { ...prev, pinned: false } : null))}
          onClose={() => setFloating(null)}
          onCopy={handleCopyHadith}
          onSelectDay={onSelectDay}
          onOpenStudio={onOpenStudio}
        />
      </div>
    </div>
  )
}
