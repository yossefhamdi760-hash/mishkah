import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Compass,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import {
  HADITH_NETWORK,
  type HadithBookId,
  type NetworkNarrator,
} from '../data/hadithNetworkLoader'
import {
  HISTORIC_CITIES,
  IMAM_JOURNEYS,
  normalizeCityKey,
} from '../data/imamJourneys'
import { classifyNarratorGrade } from '../utils/narratorMeta'
import { useNumerals } from '../utils/numerals'

interface ImamsGeoMapViewProps {
  onSelectNarrator?: (narratorId: string) => void
}

type MapMode = 'journeys' | 'narrators'

// Equirectangular projection bounds covering Egypt -> Central Asia / Yemen -> Caspian Sea
const LNG_MIN = 27
const LNG_MAX = 71
const LAT_MIN = 12
const LAT_MAX = 43
const SVG_W = 1000
const SVG_H = 680

function project(lat: number, lng: number): { x: number; y: number } {
  const x = ((lng - LNG_MIN) / (LNG_MAX - LNG_MIN)) * SVG_W
  const y = ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * SVG_H
  return { x, y }
}

function buildPoly(points: Array<[number, number]>): string {
  return points
    .map(([lat, lng], i) => {
      const p = project(lat, lng)
      return `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
    })
    .join(' ')
}

// Simplified authentic geographic contours for offline crisp rendering
const MEDITERRANEAN_SEA = `${buildPoly([
  [43, 27], [37.2, 27], [36.4, 30], [36.1, 35.8], [34.5, 35.8], [33.5, 35.3],
  [31.5, 34.4], [31.3, 31.8], [31.4, 29.8], [31.7, 27],
])} Z`

const RED_SEA = `${buildPoly([
  [30.0, 32.5], [27.9, 34.6], [26.0, 36.2], [23.5, 37.8], [21.0, 39.2],
  [17.5, 41.2], [14.5, 42.6], [12.6, 43.4], [12.9, 42.8], [15.5, 40.3],
  [19.5, 37.5], [24.0, 35.4], [27.5, 33.7], [29.8, 32.3],
])} Z`

const PERSIAN_GULF = `${buildPoly([
  [30.3, 48.0], [29.2, 50.8], [27.2, 52.8], [26.4, 56.2], [25.6, 56.0],
  [24.4, 54.4], [25.2, 51.5], [26.5, 50.0], [28.6, 48.8], [29.9, 47.9],
])} Z`

const CASPIAN_SEA = `${buildPoly([
  [43, 47.2], [43, 52.5], [40.5, 53.0], [37.4, 53.8], [36.8, 51.2],
  [37.4, 49.4], [39.5, 49.2], [41.5, 48.6],
])} Z`

const ARABIAN_SEA = `${buildPoly([
  [12, 43.5], [13.2, 46.5], [15.5, 52.0], [18.5, 56.8], [22.5, 59.8],
  [25.6, 56.8], [25.3, 62.5], [24.8, 68.0], [12, 71],
])} Z`

export const ImamsGeoMapView: React.FC<ImamsGeoMapViewProps> = ({ onSelectNarrator }) => {
  const { fmt, fmtNum } = useNumerals()
  const [mode, setMode] = useState<MapMode>('journeys')
  const [activeImams, setActiveImams] = useState<HadithBookId[]>(['bukhari', 'muslim'])
  const [playing, setPlaying] = useState(true)
  const [progress, setProgress] = useState(0) // 0..1
  const [speed, setSpeed] = useState<1 | 2>(1)
  const [selectedCityId, setSelectedCityId] = useState<string | null>(null)
  const rafRef = useRef<number | null>(null)
  const lastTimeRef = useRef<number>(0)

  // Smooth journey animation
  useEffect(() => {
    if (mode !== 'journeys' || !playing || activeImams.length === 0) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      return
    }
    lastTimeRef.current = performance.now()
    const durationMs = speed === 2 ? 7500 : 14000
    const tick = (now: number) => {
      const dt = now - lastTimeRef.current
      lastTimeRef.current = now
      setProgress((prev) => {
        const next = prev + dt / durationMs
        return next >= 1 ? 0 : next
      })
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [mode, playing, speed, activeImams.length])

  const toggleImam = (id: HadithBookId) => {
    setActiveImams((prev) => {
      if (prev.includes(id)) {
        return prev.length === 1 ? prev : prev.filter((i) => i !== id)
      }
      return [...prev, id]
    })
  }

  // Group narrators from HADITH_NETWORK by normalized city
  const narratorsByCity = useMemo(() => {
    const map = new Map<string, NetworkNarrator[]>()
    for (const n of HADITH_NETWORK.narrators) {
      if (n.layer === 0) continue
      const key = normalizeCityKey(n.city)
      if (!key || !HISTORIC_CITIES[key]) continue
      const list = map.get(key) ?? []
      list.push(n)
      map.set(key, list)
    }
    for (const list of map.values()) {
      list.sort((a, b) => (b.narrationCount ?? 0) - (a.narrationCount ?? 0))
    }
    return map
  }, [])

  const cityStats = useMemo(() => {
    return Array.from(narratorsByCity.entries())
      .map(([cityId, list]) => ({
        city: HISTORIC_CITIES[cityId],
        narrators: list,
        count: list.length,
        totalNarrations: list.reduce((s, n) => s + (n.narrationCount ?? 0), 0),
      }))
      .sort((a, b) => b.count - a.count)
  }, [narratorsByCity])

  // Compute meeting points (cities visited by 2+ active Imams)
  const meetingPoints = useMemo(() => {
    const visits = new Map<string, Array<{ id: HadithBookId; shortName: string; color: string }>>()
    for (const imamId of activeImams) {
      const journey = IMAM_JOURNEYS.find((j) => j.id === imamId)
      if (!journey) continue
      const uniqueCityIds = new Set(journey.stops.map((s) => s.cityId))
      for (const cid of uniqueCityIds) {
        const list = visits.get(cid) ?? []
        list.push({ id: journey.id, shortName: journey.shortName, color: journey.color })
        visits.set(cid, list)
      }
    }
    const list: Array<{
      city: (typeof HISTORIC_CITIES)[string]
      imams: Array<{ id: HadithBookId; shortName: string; color: string }>
    }> = []
    for (const [cid, imams] of visits) {
      if (imams.length >= 2 && HISTORIC_CITIES[cid]) {
        list.push({ city: HISTORIC_CITIES[cid], imams })
      }
    }
    return list.sort((a, b) => b.imams.length - a.imams.length)
  }, [activeImams])

  // Compute smooth SVG path segments and animated dot position for each active Imam
  const journeyVisuals = useMemo(() => {
    return activeImams
      .map((id) => IMAM_JOURNEYS.find((j) => j.id === id))
      .filter((j): j is (typeof IMAM_JOURNEYS)[number] => Boolean(j))
      .map((journey) => {
        const pts = journey.stops
          .map((s) => {
            const c = HISTORIC_CITIES[s.cityId]
            return c ? { ...project(c.lat, c.lng), city: c, note: s.note } : null
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x))

        let d = ''
        for (let i = 0; i < pts.length; i++) {
          if (i === 0) {
            d += `M ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`
          } else {
            const prev = pts[i - 1]
            const curr = pts[i]
            const mx = (prev.x + curr.x) / 2
            const my = (prev.y + curr.y) / 2 - 14
            d += ` Q ${mx.toFixed(1)} ${my.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`
          }
        }

        // Interpolate current animated marker position
        const segCount = Math.max(1, pts.length - 1)
        const scaled = progress * segCount
        const segIdx = Math.min(segCount - 1, Math.floor(scaled))
        const localT = scaled - segIdx
        const p0 = pts[segIdx]
        const p1 = pts[Math.min(pts.length - 1, segIdx + 1)]
        const mx = (p0.x + p1.x) / 2
        const my = (p0.y + p1.y) / 2 - 14
        const oneMinus = 1 - localT
        const curX = oneMinus * oneMinus * p0.x + 2 * oneMinus * localT * mx + localT * localT * p1.x
        const curY = oneMinus * oneMinus * p0.y + 2 * oneMinus * localT * my + localT * localT * p1.y

        return { journey, pts, d, curX, curY, currentStop: p0 }
      })
  }, [activeImams, progress])

  const selectedCity = selectedCityId ? HISTORIC_CITIES[selectedCityId] : null
  const selectedCityNarrators = selectedCityId ? narratorsByCity.get(selectedCityId) ?? [] : []
  const selectedCityMeeting = selectedCityId
    ? meetingPoints.find((m) => m.city.id === selectedCityId) ?? null
    : null

  return (
    <div className="space-y-4 animate-fade-in-up" dir="rtl">
      {/* Mode Switcher & Header */}
      <div className="surface-card rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              color: 'var(--accent-primary-text)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>الجغرافيا التاريخية لعلوم الحديث</span>
          </div>
          <h2 className="font-reading text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
            {mode === 'journeys'
              ? 'خريطة رحلات الأئمة التسعة في طلب الحديث'
              : 'التوزيع الجغرافي لرواة الحديث عبر الأمصار'}
          </h2>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            {mode === 'journeys'
              ? 'فعّل أكثر من إمام معاً لمشاهدة مساراتهم المتقاطعة ونقاط الالتقاء العلمية في الحواضر الإسلامية.'
              : 'اضغط على أي مدينة أو بلد لعرض قائمة الرواة المنتسبين إليها مع درجاتهم ومروياتهم.'}
          </p>
        </div>

        <div
          className="inline-flex items-center p-1 rounded-2xl self-start lg:self-auto shrink-0"
          style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setMode('journeys')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all"
            style={{
              backgroundColor: mode === 'journeys' ? 'var(--accent-primary)' : 'transparent',
              color: mode === 'journeys' ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
            }}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>رحلات الأئمة</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('narrators')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all"
            style={{
              backgroundColor: mode === 'narrators' ? 'var(--accent-primary)' : 'transparent',
              color: mode === 'narrators' ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
            }}
          >
            <Users className="w-3.5 h-3.5" />
            <span>توزيع الرواة</span>
          </button>
        </div>
      </div>

      {/* Controls Row */}
      {mode === 'journeys' ? (
        <div className="surface-card rounded-2xl p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
              اختر الأئمة (يمكن تشغيل أكثر من إمام معاً):
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveImams(IMAM_JOURNEYS.map((j) => j.id))}
                className="px-2.5 py-1 rounded-lg text-[10.5px] font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--accent-primary-text)' }}
              >
                تشغيل التسعة
              </button>
              <button
                type="button"
                onClick={() => setActiveImams(['bukhari', 'muslim'])}
                className="px-2.5 py-1 rounded-lg text-[10.5px] font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-muted)' }}
              >
                الصحيحان فقط
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {IMAM_JOURNEYS.map((imam) => {
              const active = activeImams.includes(imam.id)
              return (
                <button
                  key={imam.id}
                  type="button"
                  onClick={() => toggleImam(imam.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11.5px] font-semibold shrink-0 cursor-pointer transition-all"
                  style={{
                    backgroundColor: active ? `${imam.color}24` : 'var(--bg-sunken)',
                    color: active ? imam.color : 'var(--text-muted)',
                    border: active ? `1.5px solid ${imam.color}` : '1px solid var(--border-subtle)',
                  }}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: imam.color, boxShadow: active ? `0 0 8px ${imam.color}` : 'none' }}
                  />
                  <span>{imam.shortName}</span>
                </button>
              )
            })}
          </div>

          {/* Playback controls */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
              }}
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{playing ? 'إيقاف' : 'تشغيل'}</span>
            </button>
            <button
              type="button"
              onClick={() => setProgress(0)}
              className="p-2 rounded-xl cursor-pointer"
              style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-secondary)' }}
              aria-label="إعادة الرحلة"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={0}
              max={1000}
              value={Math.round(progress * 1000)}
              onChange={(e) => {
                setPlaying(false)
                setProgress(Number(e.target.value) / 1000)
              }}
              className="flex-1 min-w-[140px] accent-[var(--accent-primary)] cursor-pointer"
              aria-label="تقدم الرحلة"
            />
            <button
              type="button"
              onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer tabular-nums"
              style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-secondary)' }}
            >
              {fmt(speed)}×
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {cityStats.map((item) => {
            const active = selectedCityId === item.city.id
            return (
              <button
                key={item.city.id}
                type="button"
                onClick={() => setSelectedCityId(active ? null : item.city.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11.5px] font-semibold shrink-0 cursor-pointer transition-all"
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-elevated)',
                  color: active ? 'var(--accent-primary-text)' : 'var(--text-secondary)',
                  border: active ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                }}
              >
                <MapPin className="w-3 h-3" />
                <span>{item.city.name}</span>
                <span className="tabular-nums text-[10px] opacity-80">({fmt(item.count)})</span>
              </button>
            )
          })}
        </div>
      )}

      {/* Map + Side Drawer Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div
          className="xl:col-span-8 surface-card rounded-3xl overflow-hidden relative"
          style={{ border: '1px solid var(--border-strong)' }}
        >
          <div
            className="w-full aspect-[10/6.8] relative"
            style={{
              background:
                'radial-gradient(circle at 55% 42%, #111b2a 0%, #090e18 68%, #05080f 100%)',
            }}
            dir="ltr"
          >
            <svg viewBox={`0 0 ${SVG_W} ${SVG_H}`} className="w-full h-full block">
              <defs>
                <radialGradient id="meetGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#F2C94C" stopOpacity="0.6" />
                  <stop offset="100%" stopColor="#F2C94C" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Subtle lat/lng graticule */}
              {[15, 20, 25, 30, 35, 40].map((lat) => {
                const y = project(lat, LNG_MIN).y
                return (
                  <line
                    key={`lat-${lat}`}
                    x1={0}
                    y1={y}
                    x2={SVG_W}
                    y2={y}
                    stroke="rgba(148,163,184,0.07)"
                    strokeDasharray="4 6"
                  />
                )
              })}
              {[30, 35, 40, 45, 50, 55, 60, 65].map((lng) => {
                const x = project(LAT_MIN, lng).x
                return (
                  <line
                    key={`lng-${lng}`}
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={SVG_H}
                    stroke="rgba(148,163,184,0.07)"
                    strokeDasharray="4 6"
                  />
                )
              })}

              {/* Historic Seas */}
              <g fill="rgba(26, 56, 88, 0.55)" stroke="rgba(125, 211, 252, 0.2)" strokeWidth="1.2">
                <path d={MEDITERRANEAN_SEA} />
                <path d={RED_SEA} />
                <path d={PERSIAN_GULF} />
                <path d={CASPIAN_SEA} />
                <path d={ARABIAN_SEA} />
              </g>

              {/* Water labels */}
              <g
                fill="rgba(148, 197, 232, 0.36)"
                fontSize="11"
                fontWeight="600"
                textAnchor="middle"
                style={{ fontFamily: 'Amiri, serif' }}
              >
                <text x={project(34.5, 30.8).x} y={project(34.5, 30.8).y}>البحر المتوسط</text>
                <text x={project(20.5, 38.4).x} y={project(20.5, 38.4).y} transform={`rotate(56, ${project(20.5, 38.4).x}, ${project(20.5, 38.4).y})`}>البحر الأحمر</text>
                <text x={project(27.5, 51.2).x} y={project(27.5, 51.2).y}>الخليج العربي</text>
                <text x={project(40.2, 50.8).x} y={project(40.2, 50.8).y}>بحر قزوين</text>
                <text x={project(18.5, 62.5).x} y={project(18.5, 62.5).y}>بحر العرب</text>
              </g>

              {/* JOURNEYS MODE */}
              {mode === 'journeys' && (
                <>
                  {/* Base faint routes */}
                  {journeyVisuals.map(({ journey, d }) => (
                    <path
                      key={`base-${journey.id}`}
                      d={d}
                      fill="none"
                      stroke={journey.color}
                      strokeOpacity="0.22"
                      strokeWidth="2.2"
                      strokeDasharray="6 6"
                      strokeLinecap="round"
                    />
                  ))}

                  {/* Animated bright routes */}
                  {journeyVisuals.map(({ journey, d }) => (
                    <path
                      key={`active-${journey.id}`}
                      d={d}
                      fill="none"
                      stroke={journey.color}
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeOpacity="0.92"
                      pathLength={100}
                      strokeDasharray="100"
                      strokeDashoffset={100 - progress * 100}
                    />
                  ))}

                  {/* Meeting point halos */}
                  {meetingPoints.map((mp) => {
                    const p = project(mp.city.lat, mp.city.lng)
                    return (
                      <g
                        key={`meet-${mp.city.id}`}
                        transform={`translate(${p.x}, ${p.y})`}
                        onClick={() => setSelectedCityId(mp.city.id)}
                        style={{ cursor: 'pointer' }}
                      >
                        <circle r={12 + mp.imams.length * 2.6} fill="url(#meetGlow)" />
                        <circle
                          r={8 + mp.imams.length * 0.9}
                          fill="none"
                          stroke="#F2C94C"
                          strokeOpacity="0.6"
                          strokeWidth="1.2"
                          strokeDasharray="3 3"
                        />
                      </g>
                    )
                  })}

                  {/* City pins */}
                  {Object.values(HISTORIC_CITIES).map((city) => {
                    const p = project(city.lat, city.lng)
                    const isMeeting = meetingPoints.some((m) => m.city.id === city.id)
                    const visited = journeyVisuals.some((jv) =>
                      jv.journey.stops.some((s) => s.cityId === city.id)
                    )
                    if (!visited && !isMeeting) return null
                    const isSelected = selectedCityId === city.id
                    return (
                      <g
                        key={city.id}
                        transform={`translate(${p.x}, ${p.y})`}
                        onClick={() => setSelectedCityId(city.id)}
                        style={{ cursor: 'pointer' }}
                      >
                        <circle
                          r={isSelected ? 7.5 : isMeeting ? 5.5 : 3.8}
                          fill={isMeeting ? '#F2C94C' : '#E2E8F0'}
                          stroke={isSelected ? '#FFFFFF' : '#090E18'}
                          strokeWidth="1.6"
                        />
                        <text
                          x={0}
                          y={-12}
                          textAnchor="middle"
                          fill={isMeeting || isSelected ? '#F7DC88' : '#CBD5E1'}
                          fontSize={isMeeting ? '11.5' : '10'}
                          fontWeight={isMeeting || isSelected ? '700' : '500'}
                          style={{
                            fontFamily: 'IBM Plex Sans Arabic, sans-serif',
                            paintOrder: 'stroke',
                            stroke: '#060A12',
                            strokeWidth: 3.5,
                          }}
                        >
                          {city.name}
                        </text>
                      </g>
                    )
                  })}

                  {/* Animated traveler markers */}
                  {journeyVisuals.map(({ journey, curX, curY }) => (
                    <g key={`dot-${journey.id}`} transform={`translate(${curX}, ${curY})`}>
                      <circle r="11" fill={journey.color} fillOpacity="0.28" />
                      <circle r="5.5" fill={journey.color} stroke="#FFFFFF" strokeWidth="1.6" />
                    </g>
                  ))}
                </>
              )}

              {/* NARRATORS GEO DISTRIBUTION MODE */}
              {mode === 'narrators' && (
                <>
                  {cityStats.map((item) => {
                    const p = project(item.city.lat, item.city.lng)
                    const radius = Math.max(8, Math.min(34, 6 + Math.sqrt(item.count) * 3.4))
                    const isSelected = selectedCityId === item.city.id
                    return (
                      <g
                        key={item.city.id}
                        transform={`translate(${p.x}, ${p.y})`}
                        onClick={() => setSelectedCityId(item.city.id)}
                        style={{ cursor: 'pointer' }}
                      >
                        <circle
                          r={radius + 10}
                          fill={isSelected ? '#F2C94C' : '#34D399'}
                          fillOpacity={isSelected ? 0.25 : 0.12}
                        />
                        <circle
                          r={radius}
                          fill={isSelected ? '#F2C94C' : '#34D399'}
                          fillOpacity={isSelected ? 0.9 : 0.72}
                          stroke={isSelected ? '#FFFFFF' : '#060A12'}
                          strokeWidth={isSelected ? 2.4 : 1.5}
                        />
                        <text
                          x={0}
                          y={4}
                          textAnchor="middle"
                          fill="#05080F"
                          fontSize={radius >= 18 ? '12' : '10'}
                          fontWeight="800"
                          style={{ fontFamily: 'IBM Plex Sans Arabic, sans-serif' }}
                        >
                          {fmt(item.count)}
                        </text>
                        <text
                          x={0}
                          y={-radius - 7}
                          textAnchor="middle"
                          fill={isSelected ? '#F7DC88' : '#E2E8F0'}
                          fontSize="11"
                          fontWeight="700"
                          style={{
                            fontFamily: 'IBM Plex Sans Arabic, sans-serif',
                            paintOrder: 'stroke',
                            stroke: '#060A12',
                            strokeWidth: 3.5,
                          }}
                        >
                          {item.city.name}
                        </text>
                      </g>
                    )
                  })}
                </>
              )}
            </svg>
          </div>
        </div>

        {/* Right/Side Inspector Panel */}
        <aside className="xl:col-span-4 space-y-3">
          {selectedCity ? (
            <div className="surface-card rounded-3xl p-4 sm:p-5 space-y-3 max-h-[540px] overflow-y-auto">
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <div>
                  <span className="text-[10.5px] font-semibold" style={{ color: 'var(--accent-primary-text)' }}>
                    {selectedCity.region}
                  </span>
                  <h3 className="font-reading text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
                    {selectedCity.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCityId(null)}
                  className="p-1.5 rounded-xl cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-muted)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {selectedCityMeeting && (
                <div
                  className="rounded-2xl p-3 space-y-2"
                  style={{
                    backgroundColor: 'var(--accent-primary-soft)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--accent-primary-text)' }}>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>نقطة التقاء ({fmt(selectedCityMeeting.imams.length)} أئمة)</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedCityMeeting.imams.map((im) => (
                      <span
                        key={im.id}
                        className="px-2 py-0.5 rounded-full text-[10.5px] font-bold"
                        style={{ backgroundColor: `${im.color}24`, color: im.color }}
                      >
                        {im.shortName}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                  رواة المدينة ({fmt(selectedCityNarrators.length)})
                </div>
                {selectedCityNarrators.length === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    لا يوجد رواة مسجّلون مباشرة باسم هذه المدينة في الشبكة الحالية.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {selectedCityNarrators.map((n) => {
                      const grade = classifyNarratorGrade(n)
                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => onSelectNarrator?.(n.id)}
                          className="w-full text-right rounded-xl p-2.5 flex items-center justify-between gap-2 cursor-pointer transition-all hover:brightness-110"
                          style={{
                            backgroundColor: 'var(--bg-sunken)',
                            border: '1px solid var(--border-subtle)',
                          }}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                              {n.shortName}
                            </div>
                            <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                              {n.era} · <span style={{ color: grade.color }}>{grade.shortLabel}</span>
                            </div>
                          </div>
                          <span
                            className="text-[10px] font-bold px-2 py-0.5 rounded-full tabular-nums shrink-0"
                            style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--accent-primary-text)' }}
                          >
                            {fmtNum(n.narrationCount)}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : mode === 'journeys' ? (
            <div className="surface-card rounded-3xl p-4 sm:p-5 space-y-3.5 max-h-[540px] overflow-y-auto">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4" style={{ color: 'var(--accent-primary-text)' }} />
                <h3 className="font-reading text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                  نقاط الالتقاء ({fmt(meetingPoints.length)})
                </h3>
              </div>
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                الحواضر العلمية التي التقت فيها رحلات الأئمة المُفعّلين حالياً (اضغط على أي مدينة لعرض رواتها):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {meetingPoints.map((mp) => (
                  <button
                    key={mp.city.id}
                    type="button"
                    onClick={() => setSelectedCityId(mp.city.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer transition-all hover:brightness-110"
                    style={{
                      backgroundColor: 'var(--accent-primary-soft)',
                      color: 'var(--accent-primary-text)',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    <MapPin className="w-3 h-3" />
                    <span>{mp.city.name}</span>
                    <span className="opacity-75">({fmt(mp.imams.length)})</span>
                  </button>
                ))}
              </div>

              <div className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                  المحطة الحالية للأئمة:
                </div>
                {journeyVisuals.map(({ journey, currentStop }) => (
                  <div
                    key={journey.id}
                    className="rounded-xl p-3 space-y-1 text-xs"
                    style={{
                      backgroundColor: 'var(--bg-sunken)',
                      borderRight: `3px solid ${journey.color}`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold" style={{ color: journey.color }}>{journey.name}</span>
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{fmt(journey.lifespan)}</span>
                    </div>
                    <div className="text-[11px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {currentStop.city.name}
                    </div>
                    <p className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                      {currentStop.note}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="surface-card rounded-3xl p-4 sm:p-5 space-y-3 max-h-[540px] overflow-y-auto">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4" style={{ color: 'var(--accent-secondary)' }} />
                <h3 className="font-reading text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                  أبرز مراكز الرواية
                </h3>
              </div>
              <div className="space-y-2">
                {cityStats.map((item) => {
                  const maxCount = cityStats[0]?.count || 1
                  return (
                    <button
                      key={item.city.id}
                      type="button"
                      onClick={() => setSelectedCityId(item.city.id)}
                      className="w-full text-right rounded-xl p-2.5 space-y-1.5 cursor-pointer transition-all hover:brightness-110"
                      style={{
                        backgroundColor: 'var(--bg-sunken)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                          {item.city.name}
                        </span>
                        <span className="tabular-nums font-semibold" style={{ color: 'var(--accent-secondary)' }}>
                          {fmt(item.count)} راوٍ
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--track-subtle)' }}>
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${(item.count / maxCount) * 100}%`,
                            backgroundColor: 'var(--accent-secondary)',
                          }}
                        />
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
