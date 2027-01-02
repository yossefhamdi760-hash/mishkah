import React, { useMemo, useState } from 'react'
import { Clock, Flag, Search, X } from 'lucide-react'
import { HADITH_NETWORK, type NetworkNarrator } from '../data/hadithNetworkLoader'
import { arabicIncludes } from '../utils/arabicNormalize'
import {
  classifyNarratorGrade,
  getTimelineGeneration,
  NARRATOR_GRADES,
  parseDeathYearHijri,
  type NarratorGradeKey,
  type TimelineGenerationKey,
} from '../utils/narratorMeta'
import { useNumerals } from '../utils/numerals'
import { ReportErrorModal, type ErrorReportTarget } from './ReportErrorModal'

interface NarratorTimelineViewProps {
  onSelectNarrator?: (narratorId: string) => void
  onNotify?: (message: string, tone?: 'success' | 'info' | 'error') => void
}

const GENERATIONS: Array<{
  key: TimelineGenerationKey | 'all'
  label: string
  range: string
  color: string
}> = [
  { key: 'all', label: 'جميع الطبقات', range: '1–300 هـ', color: '#D4AF37' },
  { key: 'sahabah', label: 'الصحابة', range: '1–110 هـ', color: '#34D399' },
  { key: 'tabiun', label: 'التابعون', range: '60–155 هـ', color: '#38BDF8' },
  { key: 'atbaa', label: 'تابعو التابعين', range: '150–215 هـ', color: '#A78BFA' },
  { key: 'aimmah', label: 'الأئمة وشيوخهم', range: '210–303 هـ', color: '#F472B6' },
]

export const NarratorTimelineView: React.FC<NarratorTimelineViewProps> = ({
  onSelectNarrator,
  onNotify,
}) => {
  const { fmt, fmtNum } = useNumerals()
  const [query, setQuery] = useState('')
  const [genFilter, setGenFilter] = useState<TimelineGenerationKey | 'all'>('all')
  const [gradeFilter, setGradeFilter] = useState<NarratorGradeKey | 'all'>('all')
  const [selected, setSelected] = useState<NetworkNarrator | null>(null)
  const [reportTarget, setReportTarget] = useState<ErrorReportTarget | null>(null)

  const timelineItems = useMemo(() => {
    return HADITH_NETWORK.narrators
      .filter((n) => n.layer !== 0)
      .map((n) => ({
        narrator: n,
        deathYear: Math.min(303, Math.max(1, parseDeathYearHijri(n))),
        gen: getTimelineGeneration(n),
        grade: classifyNarratorGrade(n),
      }))
      .sort((a, b) => a.deathYear - b.deathYear)
  }, [])

  const filtered = useMemo(() => {
    return timelineItems.filter((item) => {
      if (genFilter !== 'all' && item.gen.key !== genFilter) return false
      if (gradeFilter !== 'all' && item.grade.key !== gradeFilter) return false
      if (query.trim()) {
        const q = query.trim()
        if (
          !arabicIncludes(item.narrator.name, q) &&
          !arabicIncludes(item.narrator.shortName, q) &&
          !arabicIncludes(item.narrator.city ?? '', q) &&
          !String(item.deathYear).includes(q)
        ) {
          return false
        }
      }
      return true
    })
  }, [timelineItems, genFilter, gradeFilter, query])

  // Density curve buckets across 1..300 AH (30 decades)
  const decadeBuckets = useMemo(() => {
    const buckets = new Array<number>(30).fill(0)
    for (const item of filtered) {
      const idx = Math.min(29, Math.max(0, Math.floor((item.deathYear - 1) / 10)))
      buckets[idx] += 1
    }
    const maxVal = Math.max(1, ...buckets)
    return { buckets, maxVal }
  }, [filtered])

  // Build smooth SVG area curve for decades
  const curvePath = useMemo(() => {
    const w = 900
    const h = 110
    const step = w / 29
    const pts = decadeBuckets.buckets.map((val, i) => ({
      x: i * step,
      y: h - (val / decadeBuckets.maxVal) * (h - 14) - 4,
    }))
    let line = `M ${pts[0].x} ${pts[0].y}`
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1]
      const curr = pts[i]
      const cx = (prev.x + curr.x) / 2
      line += ` C ${cx} ${prev.y}, ${cx} ${curr.y}, ${curr.x} ${curr.y}`
    }
    return { line, area: `${line} L ${w} ${h} L 0 ${h} Z`, w, h }
  }, [decadeBuckets])

  // Group filtered narrators by 50-year eras for clean vertical scanning
  const eraGroups = useMemo(() => {
    const ranges = [
      { label: '1 هـ — 50 هـ (العصر النبوي وكبار الصحابة)', min: 1, max: 50 },
      { label: '51 هـ — 100 هـ (صغار الصحابة وكبار التابعين)', min: 51, max: 100 },
      { label: '101 هـ — 150 هـ (أوساط وصغار التابعين)', min: 101, max: 150 },
      { label: '151 هـ — 200 هـ (تابعو التابعين والأئمة المتقدمون)', min: 151, max: 200 },
      { label: '201 هـ — 250 هـ (شيوخ أصحاب الكتب الستة)', min: 201, max: 250 },
      { label: '251 هـ — 303 هـ (عصر تدوين الدواوين الكبرى)', min: 251, max: 303 },
    ]
    return ranges
      .map((r) => ({
        ...r,
        items: filtered.filter((it) => it.deathYear >= r.min && it.deathYear <= r.max),
      }))
      .filter((g) => g.items.length > 0)
  }, [filtered])

  return (
    <div className="space-y-4 animate-fade-in-up" dir="rtl">
      {/* Header */}
      <section className="surface-card rounded-3xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--accent-primary-soft)',
                color: 'var(--accent-primary-text)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>الخط الزمني لطبقات الرواة ({fmt('1')} هـ — {fmt('300')} هـ)</span>
            </div>
            <h2 className="font-reading text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
              تعاقب حملة السنة عبر ثلاثة قرون
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              عرض {fmt(filtered.length)} راوٍ مرتبين حسب سنة الوفاة الهجرية من أصل {fmt(timelineItems.length)} راوٍ موثّق في الشبكة.
            </p>
          </div>

          <div
            className="flex items-center rounded-xl px-3 h-10 w-full lg:w-72"
            style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
          >
            <Search className="w-4 h-4 ml-2 shrink-0" style={{ color: 'var(--accent-primary-text)' }} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث باسم الراوي أو المدينة أو سنة الوفاة..."
              className="flex-1 bg-transparent text-xs outline-none min-w-0"
              style={{ color: 'var(--text-primary)' }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="p-0.5 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Generation & Grade Filters */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {GENERATIONS.map((g) => {
              const active = genFilter === g.key
              return (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => setGenFilter(g.key)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer transition-all"
                  style={{
                    backgroundColor: active ? `${g.color}24` : 'var(--bg-sunken)',
                    color: active ? g.color : 'var(--text-secondary)',
                    border: active ? `1px solid ${g.color}` : '1px solid var(--border-subtle)',
                  }}
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: g.color }} />
                  <span>{g.label}</span>
                  <span className="text-[10px] opacity-75">{fmt(g.range)}</span>
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              type="button"
              onClick={() => setGradeFilter('all')}
              className="px-2.5 py-1 rounded-full text-[10.5px] font-semibold shrink-0 cursor-pointer"
              style={{
                backgroundColor: gradeFilter === 'all' ? 'var(--accent-primary-soft)' : 'transparent',
                color: gradeFilter === 'all' ? 'var(--accent-primary-text)' : 'var(--text-muted)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              كل الدرجات
            </button>
            {NARRATOR_GRADES.filter((gr) => gr.key !== 'prophet').map((gr) => {
              const active = gradeFilter === gr.key
              return (
                <button
                  key={gr.key}
                  type="button"
                  onClick={() => setGradeFilter(active ? 'all' : gr.key)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-semibold shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: active ? `${gr.color}24` : 'transparent',
                    color: active ? gr.color : 'var(--text-muted)',
                    border: active ? `1px solid ${gr.color}` : '1px solid var(--border-subtle)',
                  }}
                >
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: gr.color }} />
                  <span>{gr.shortLabel}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Interactive Density Curve (1 AH - 300 AH) */}
        <div
          className="rounded-2xl p-3 sm:p-4 space-y-2"
          style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <span>منحنى كثافة وفيات الرواة عبر القرون الثلاثة</span>
            <span>{fmt('1')} هـ ← {fmt('300')} هـ</span>
          </div>
          <div className="w-full overflow-x-auto" dir="ltr">
            <svg viewBox={`0 0 ${curvePath.w} ${curvePath.h}`} className="w-full min-w-[540px] h-28 block">
              <defs>
                <linearGradient id="timelineFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.42" />
                  <stop offset="100%" stopColor="#D4AF37" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              {/* Era background bands */}
              <rect x={0} y={0} width={330} height={curvePath.h} fill="rgba(52, 211, 153, 0.06)" />
              <rect x={330} y={0} width={150} height={curvePath.h} fill="rgba(56, 189, 248, 0.06)" />
              <rect x={480} y={0} width={150} height={curvePath.h} fill="rgba(167, 139, 250, 0.06)" />
              <rect x={630} y={0} width={270} height={curvePath.h} fill="rgba(244, 114, 182, 0.06)" />

              <path d={curvePath.area} fill="url(#timelineFill)" />
              <path d={curvePath.line} fill="none" stroke="#D4AF37" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
            <div className="flex items-center justify-between text-[10px] pt-1 px-1 tabular-nums" style={{ color: 'var(--text-muted)' }}>
              <span>{fmt('1')} هـ</span>
              <span>{fmt('50')} هـ</span>
              <span>{fmt('100')} هـ</span>
              <span>{fmt('150')} هـ</span>
              <span>{fmt('200')} هـ</span>
              <span>{fmt('250')} هـ</span>
              <span>{fmt('300')} هـ</span>
            </div>
          </div>
        </div>
      </section>

      {/* Era Grouped Narrator Timeline Cards */}
      <div className="space-y-4">
        {eraGroups.length === 0 ? (
          <div className="surface-card rounded-2xl p-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            لا يوجد رواة مطابقون لخيارات البحث والفلترة الحالية.
          </div>
        ) : (
          eraGroups.map((group) => (
            <section key={group.label} className="surface-card rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <h3 className="font-reading text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                  {fmt(group.label)}
                </h3>
                <span
                  className="text-[11px] font-bold px-2.5 py-0.5 rounded-full tabular-nums"
                  style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary-text)' }}
                >
                  {fmt(group.items.length)} راوٍ
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {group.items.map(({ narrator, deathYear, gen, grade }) => (
                  <button
                    key={narrator.id}
                    type="button"
                    onClick={() => setSelected(narrator)}
                    className="text-right rounded-2xl p-3.5 space-y-2 cursor-pointer transition-all hover:border-[var(--border-strong)]"
                    style={{
                      backgroundColor: 'var(--bg-sunken)',
                      border: '1px solid var(--border-subtle)',
                      borderRight: `3px solid ${grade.color}`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-[10.5px] font-bold px-2 py-0.5 rounded-full tabular-nums"
                        style={{ backgroundColor: `${gen.color}20`, color: gen.color }}
                      >
                        ت {fmt(deathYear)} هـ
                      </span>
                      <span
                        className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: `${grade.color}20`, color: grade.color }}
                      >
                        {grade.shortLabel}
                      </span>
                    </div>
                    <div className="font-bold text-xs sm:text-[13px] truncate" style={{ color: 'var(--text-primary)' }}>
                      {narrator.shortName}
                    </div>
                    <div className="flex items-center justify-between text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                      <span className="truncate">{narrator.city || '—'}</span>
                      <span className="tabular-nums font-semibold" style={{ color: 'var(--accent-primary-text)' }}>
                        {fmtNum(narrator.narrationCount)} مروية
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ))
        )}
      </div>

      {/* Quick Narrator Details Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 animate-fade-in"
          style={{ backgroundColor: 'var(--overlay-backdrop)', backdropFilter: 'blur(8px)' }}
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl p-5 space-y-3.5 animate-scale-in"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              border: '1px solid var(--border-strong)',
              boxShadow: 'var(--shadow-float)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <div>
                <span
                  className="inline-block text-[10.5px] font-bold px-2 py-0.5 rounded-full mb-1"
                  style={{
                    backgroundColor: `${classifyNarratorGrade(selected).color}22`,
                    color: classifyNarratorGrade(selected).color,
                  }}
                >
                  {selected.reliability}
                </span>
                <h3 className="font-reading text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
                  {selected.name}
                </h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {fmt(selected.era)}
                  {selected.city ? ` · ${selected.city}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 rounded-xl cursor-pointer"
                style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-muted)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {selected.bio}
            </p>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span
                className="px-2.5 py-1 rounded-xl font-bold tabular-nums"
                style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary-text)' }}
              >
                {fmtNum(selected.narrationCount)} مروية
              </span>
              <span
                className="px-2.5 py-1 rounded-xl font-semibold"
                style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-secondary)' }}
              >
                شيوخه: {fmt(selected.teachers?.length ?? 0)}
              </span>
              <span
                className="px-2.5 py-1 rounded-xl font-semibold"
                style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-secondary)' }}
              >
                تلاميذه: {fmt(selected.students?.length ?? 0)}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() =>
                  setReportTarget({
                    kind: 'narrator',
                    id: selected.id,
                    title: selected.name,
                    source: selected.era,
                    excerpt: selected.bio,
                  })
                }
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--badge-warn-bg)', color: 'var(--badge-warn-ink)' }}
              >
                <Flag className="w-3.5 h-3.5" />
                <span>أبلغ عن خطأ</span>
              </button>
              {onSelectNarrator && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectNarrator(selected.id)
                    setSelected(null)
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary-ink)',
                  }}
                >
                  عرض في كوكبة الأسانيد
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <ReportErrorModal
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onNotify={onNotify}
      />
    </div>
  )
}
