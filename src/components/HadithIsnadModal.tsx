import React, { useMemo, useState } from 'react'
import {
  AlertCircle,
  Flag,
  GitBranch,
  Layers,
  ShieldCheck,
  X,
} from 'lucide-react'
import {
  HADITH_NETWORK,
  type HadithBookId,
  type NetworkNarrator,
  type RealNetworkHadith,
} from '../data/hadithNetworkLoader'
import { HADITH_BOOK_SOURCE_MAP } from '../services/hadithApi'
import { classifyHadithStatus } from '../utils/hadithScholarship'
import { classifyNarratorGrade } from '../utils/narratorMeta'
import { useNumerals } from '../utils/numerals'
import type { ErrorReportTarget } from './ReportErrorModal'

export interface HadithIsnadModalTarget {
  bookId: HadithBookId
  num: number
  chapter?: string
  text: string
  grade?: string
  /** Known narrator IDs in order (optional; otherwise matched from text) */
  narratorIds?: string[]
  /** Optional curated chains from hadithNetwork.json */
  curatedChains?: string[][]
  title?: string
}

interface HadithIsnadModalProps {
  target: HadithIsnadModalTarget | null
  onClose: () => void
  onSelectNarrator?: (narratorId: string) => void
  onReportError?: (target: ErrorReportTarget) => void
}

const STOP_WORDS = new Set([
  'حدثنا', 'أخبرنا', 'اخبرنا', 'قال', 'عن', 'سمعت', 'يقول', 'رضي', 'الله', 'عنه', 'عنها', 'عنهم',
  'صلى', 'عليه', 'وسلم', 'رسول', 'النبي', 'أنه', 'انه', 'أن', 'ان', 'بن', 'ابن', 'أبي', 'ابي',
  'ابو', 'أبو', 'في', 'من', 'على', 'إلى', 'الى', 'ما', 'لا', 'يا', 'هذا', 'هذه', 'كان', 'ثم',
])

const TASHKEEL_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED\u0640]/g

function normToken(word: string): string {
  return word
    .replace(TASHKEEL_RE, '')
    .replace(/[^\u0621-\u064A]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim()
}

function extractMatn(rawText: string): string {
  const markers = [
    'صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ',
    'صلى الله عليه وسلم',
    'رَسُولَ اللَّهِ',
    'النَّبِيَّ',
  ]
  let bestIdx = -1
  let markerLen = 0
  for (const m of markers) {
    const idx = rawText.indexOf(m)
    if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) {
      bestIdx = idx
      markerLen = m.length
    }
  }
  if (bestIdx !== -1) {
    const after = rawText.slice(bestIdx + markerLen).replace(/^[\s،:؛"«»]+/, '').trim()
    if (after.length >= 16) return after
  }
  return rawText.trim()
}

function extractContentWordSet(text: string): Set<string> {
  const tokens = text.split(/\s+/)
  const out = new Set<string>()
  for (const t of tokens) {
    const n = normToken(t)
    if (n.length >= 3 && !STOP_WORDS.has(n)) out.add(n)
  }
  return out
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0
  let intersection = 0
  for (const x of a) {
    if (b.has(x)) intersection += 1
  }
  const union = a.size + b.size - intersection
  return union === 0 ? 0 : intersection / union
}

/**
 * Simple word-level diff highlighter comparing a parallel narration's matn
 * against the primary hadith's matn. Highlights added/variant words cleanly.
 */
function renderDiffMatn(baseMatn: string, compareMatn: string): React.ReactNode {
  const baseSet = new Set(
    baseMatn
      .split(/\s+/)
      .map(normToken)
      .filter((w) => w.length > 0)
  )
  const words = compareMatn.split(/\s+/)
  return words.map((word, idx) => {
    const norm = normToken(word)
    const isVariant = norm.length >= 2 && !baseSet.has(norm)
    return (
      <span
        key={`${idx}-${word}`}
        className={isVariant ? 'rounded px-1 mx-[1px] font-semibold' : undefined}
        style={
          isVariant
            ? {
                backgroundColor: 'var(--hl-amber)',
                borderBottom: '1.5px solid var(--hl-amber-border)',
                color: 'var(--text-primary)',
              }
            : undefined
        }
      >
        {word}{' '}
      </span>
    )
  })
}

/** Matches narrators from text in order of appearance if explicit IDs aren't supplied. */
function inferNarratorIdsFromText(text: string): string[] {
  const normText = normToken(text)
  const hits: Array<{ id: string; pos: number; layer: number }> = []
  for (const n of HADITH_NETWORK.narrators) {
    if (n.layer === 0) continue
    const candidates = [n.shortName, ...(n.searchTerms ?? [])]
    let bestPos = -1
    for (const c of candidates) {
      const nc = normToken(c)
      if (nc.length < 4) continue
      const p = normText.indexOf(nc)
      if (p !== -1 && (bestPos === -1 || p < bestPos)) {
        bestPos = p
      }
    }
    if (bestPos !== -1) {
      hits.push({ id: n.id, pos: bestPos, layer: n.layer })
    }
  }
  hits.sort((a, b) => a.pos - b.pos)
  const seen = new Set<string>()
  const unique: string[] = []
  for (const h of hits) {
    if (!seen.has(h.id)) {
      seen.add(h.id)
      unique.push(h.id)
    }
    if (unique.length >= 7) break
  }
  // Reverse into Prophet -> Companion -> Tabi'i -> ... order when ordered from sheikh to companion
  if (unique.length >= 2) {
    const firstLayer = HADITH_NETWORK.narratorsById.get(unique[0])?.layer ?? 3
    const lastLayer = HADITH_NETWORK.narratorsById.get(unique[unique.length - 1])?.layer ?? 3
    if (firstLayer > lastLayer) unique.reverse()
  }
  if (!unique.includes('prophet')) unique.unshift('prophet')
  return unique
}

interface TreeRoute {
  id: string
  bookId: HadithBookId
  bookName: string
  bookColor: string
  hadithNum: number
  chain: string[]
  matn: string
  isPrimary: boolean
  similarity: number
  fullText: string
  chapter?: string
  grade?: string
}

export const HadithIsnadModal: React.FC<HadithIsnadModalProps> = ({
  target,
  onClose,
  onSelectNarrator,
  onReportError,
}) => {
  const { fmt } = useNumerals()
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [showOnlyDiffs, setShowOnlyDiffs] = useState(true)

  const analysis = useMemo(() => {
    if (!target) return null
    const net = HADITH_NETWORK
    const primaryMatn = extractMatn(target.text)
    const primaryWords = extractContentWordSet(primaryMatn)
    const primaryNarrators =
      target.narratorIds && target.narratorIds.length > 0
        ? (target.narratorIds.includes('prophet') ? [...target.narratorIds] : ['prophet', ...target.narratorIds])
        : inferNarratorIdsFromText(target.text)

    const primarySrc = HADITH_BOOK_SOURCE_MAP[target.bookId]
    const routes: TreeRoute[] = []

    if (target.curatedChains && target.curatedChains.length > 0) {
      target.curatedChains.forEach((chain, idx) => {
        const normalized = chain[0] === 'prophet' ? chain : ['prophet', ...chain]
        routes.push({
          id: `curated-${idx}`,
          bookId: target.bookId,
          bookName: primarySrc.shortName,
          bookColor: primarySrc.color,
          hadithNum: target.num,
          chain: normalized,
          matn: primaryMatn,
          isPrimary: idx === 0,
          similarity: 1,
          fullText: target.text,
          chapter: target.chapter,
          grade: target.grade,
        })
      })
    } else {
      routes.push({
        id: `primary-${target.bookId}-${target.num}`,
        bookId: target.bookId,
        bookName: primarySrc.shortName,
        bookColor: primarySrc.color,
        hadithNum: target.num,
        chain: primaryNarrators,
        matn: primaryMatn,
        isPrimary: true,
        similarity: 1,
        fullText: target.text,
        chapter: target.chapter,
        grade: target.grade,
      })
    }

    // Find parallel narrations across the Nine Books pool sharing similar matn
    // or matching companion + overlapping wording
    const primaryCompanion = primaryNarrators.find((id) => net.narratorsById.get(id)?.layer === 1)
    const candidates: Array<{ item: RealNetworkHadith; sim: number; sameComp: boolean }> = []

    for (const h of net.hadithPool) {
      if (h.b === target.bookId && h.n === target.num) continue
      const matn = extractMatn(h.t)
      const words = extractContentWordSet(matn)
      const sim = jaccardSimilarity(primaryWords, words)
      const sameComp = Boolean(primaryCompanion && h.r.includes(primaryCompanion))
      if (sim >= 0.24 || (sameComp && sim >= 0.14)) {
        candidates.push({ item: h, sim, sameComp })
      }
    }

    candidates.sort((a, b) => b.sim - a.sim || Number(b.sameComp) - Number(a.sameComp))
    const picked = candidates.slice(0, 5)
    for (const p of picked) {
      const src = HADITH_BOOK_SOURCE_MAP[p.item.b]
      const chain = p.item.r.length > 0
        ? (p.item.r.includes('prophet') ? [...p.item.r] : ['prophet', ...p.item.r])
        : inferNarratorIdsFromText(p.item.t)
      routes.push({
        id: `pool-${p.item.b}-${p.item.n}`,
        bookId: p.item.b,
        bookName: src.shortName,
        bookColor: src.color,
        hadithNum: p.item.n,
        chain,
        matn: extractMatn(p.item.t),
        isPrimary: false,
        similarity: p.sim,
        fullText: p.item.t,
        chapter: p.item.c,
        grade: p.item.g,
      })
    }

    // Build SVG Tree Layout (Top = Prophet ﷺ, flowing downward through aligned layers)
    const nodeLevels = new Map<string, number>()
    const edgesMap = new Map<string, { from: string; to: string; color: string; count: number }>()
    for (const r of routes) {
      r.chain.forEach((nid, idx) => {
        const prevLevel = nodeLevels.get(nid)
        if (prevLevel === undefined || idx > prevLevel) {
          nodeLevels.set(nid, idx)
        }
        if (idx > 0) {
          const from = r.chain[idx - 1]
          const key = `${from}->${nid}`
          const existing = edgesMap.get(key)
          if (existing) {
            existing.count += 1
          } else {
            edgesMap.set(key, { from, to: nid, color: r.bookColor, count: 1 })
          }
        }
      })
    }
    nodeLevels.set('prophet', 0)

    const levels: string[][] = []
    let maxDepth = 0
    for (const [nid, depth] of nodeLevels) {
      if (depth > maxDepth) maxDepth = depth
      if (!levels[depth]) levels[depth] = []
      levels[depth].push(nid)
    }

    const rowHeight = 96
    const nodeSpacing = 148
    const maxCols = Math.max(1, ...levels.map((l) => l.length))
    const svgWidth = Math.max(660, maxCols * nodeSpacing + 90)
    const svgHeight = Math.max(260, (maxDepth + 1) * rowHeight + 60)

    const positions = new Map<string, { x: number; y: number }>()
    levels.forEach((layerNodes, depth) => {
      const totalWidth = (layerNodes.length - 1) * nodeSpacing
      const startX = svgWidth / 2 - totalWidth / 2
      const y = 52 + depth * rowHeight
      layerNodes.forEach((nid, i) => {
        positions.set(nid, { x: startX + i * nodeSpacing, y })
      })
    })

    // Detect whether wording actually differs across parallel narrations
    const primaryNormStr = primaryMatn.split(/\s+/).map(normToken).filter(Boolean).join(' ')
    const diffCount = routes
      .slice(1)
      .filter((r) => r.matn.split(/\s+/).map(normToken).filter(Boolean).join(' ') !== primaryNormStr).length

    return {
      routes,
      primaryMatn,
      positions,
      edges: Array.from(edgesMap.values()),
      svgWidth,
      svgHeight,
      nodeIds: Array.from(positions.keys()),
      diffCount,
    }
  }, [target])

  if (!target || !analysis) return null

  const src = HADITH_BOOK_SOURCE_MAP[target.bookId]
  const status = classifyHadithStatus(target.bookId, target.text, target.grade)
  const selectedNarrator: NetworkNarrator | null = selectedNodeId
    ? HADITH_NETWORK.narratorsById.get(selectedNodeId) ?? null
    : null

  return (
    <div
      className="fixed inset-0 z-[125] flex items-center justify-center p-2.5 sm:p-5 animate-fade-in"
      style={{ backgroundColor: 'var(--overlay-backdrop)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90dvh] overflow-y-auto rounded-3xl p-4 sm:p-6 space-y-5 animate-scale-in"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold"
                style={{
                  backgroundColor: `${src.color}22`,
                  color: src.color,
                  border: `1px solid ${src.color}55`,
                }}
              >
                <GitBranch className="w-3 h-3" />
                <span>{src.shortName} · #{fmt(target.num)}</span>
              </span>
              <span
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold"
                style={{
                  backgroundColor: status.surfaceBadge.bg,
                  color: status.surfaceBadge.fg,
                  border: `1px solid ${status.surfaceBadge.border}`,
                }}
              >
                {status.tier === 'sahihayn' ? (
                  <ShieldCheck className="w-3 h-3" />
                ) : (
                  <AlertCircle className="w-3 h-3" />
                )}
                <span>{status.badgeLabel}</span>
              </span>
              <span
                className="text-[10.5px] px-2 py-0.5 rounded-full"
                style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-muted)' }}
              >
                {fmt(analysis.routes.length)} {analysis.routes.length === 1 ? 'طريق إسناد' : 'طرق وأسانيد'}
              </span>
            </div>
            <h3 className="font-reading text-2xl font-bold leading-snug">
              شجرة السند ومقارنة الروايات
            </h3>
            {target.chapter && (
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {target.chapter}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onReportError && (
              <button
                type="button"
                onClick={() =>
                  onReportError({
                    kind: 'hadith',
                    id: `${target.bookId}-${target.num}`,
                    title: `${src.arabicName} · حديث ${fmt(target.num)}`,
                    source: target.chapter || src.arabicName,
                    excerpt: target.text.slice(0, 180),
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer hover:brightness-110"
                style={{
                  backgroundColor: 'var(--badge-warn-bg)',
                  color: 'var(--badge-warn-ink)',
                  border: '1px solid var(--badge-warn-border)',
                }}
              >
                <Flag className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">أبلغ عن خطأ</span>
              </button>
            )}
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
        </div>

        {/* Interactive Connected Isnad Tree */}
        <section
          className="rounded-2xl overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-sunken)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div
            className="flex items-center justify-between gap-2 px-3.5 py-2 border-b text-[11px]"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text-secondary)' }}>
              <Layers className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary-text)' }} />
              <span>مسار التلقي من النبي ﷺ حتى الرواة (اضغط على أي راوٍ لعرض درجته)</span>
            </span>
            <span className="hidden sm:inline">تلوين حسب درجة الراوي</span>
          </div>

          <div className="overflow-x-auto p-2" dir="ltr">
            <svg
              viewBox={`0 0 ${analysis.svgWidth} ${analysis.svgHeight}`}
              className="mx-auto block"
              style={{ minWidth: `${Math.min(analysis.svgWidth, 560)}px`, maxWidth: '100%' }}
            >
              <defs>
                <radialGradient id="prophetNodeGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#F2C94C" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#F2C94C" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Connecting curved edges */}
              {analysis.edges.map((edge) => {
                const p1 = analysis.positions.get(edge.from)
                const p2 = analysis.positions.get(edge.to)
                if (!p1 || !p2) return null
                const midY = (p1.y + p2.y) / 2
                const d = `M ${p1.x} ${p1.y + 20} C ${p1.x} ${midY}, ${p2.x} ${midY}, ${p2.x} ${p2.y - 20}`
                return (
                  <g key={`${edge.from}-${edge.to}`}>
                    <path
                      d={d}
                      fill="none"
                      stroke={edge.color}
                      strokeOpacity={Math.min(0.9, 0.35 + edge.count * 0.2)}
                      strokeWidth={Math.min(4.2, 1.8 + edge.count * 0.7)}
                      strokeLinecap="round"
                    />
                  </g>
                )
              })}

              {/* Narrator nodes */}
              {analysis.nodeIds.map((nid) => {
                const pos = analysis.positions.get(nid)!
                const narrator = HADITH_NETWORK.narratorsById.get(nid)
                const isProphet = nid === 'prophet'
                const grade = narrator ? classifyNarratorGrade(narrator) : null
                const color = isProphet ? '#F2C94C' : grade?.color ?? '#94A3B8'
                const isSelected = selectedNodeId === nid
                const label = isProphet ? 'النبي ﷺ' : narrator?.shortName ?? nid
                const subLabel = isProphet
                  ? 'مصدر الحديث'
                  : grade?.shortLabel ?? 'راوٍ'

                return (
                  <g
                    key={nid}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    onClick={() => setSelectedNodeId(isSelected ? null : nid)}
                    style={{ cursor: 'pointer' }}
                  >
                    {isProphet && <circle r="44" fill="url(#prophetNodeGlow)" />}
                    <rect
                      x={isProphet ? -62 : -64}
                      y={isProphet ? -22 : -20}
                      width={isProphet ? 124 : 128}
                      height={isProphet ? 44 : 40}
                      rx={14}
                      fill={isProphet ? 'rgba(242, 201, 76, 0.2)' : 'rgba(14, 18, 25, 0.92)'}
                      stroke={isSelected ? '#FFFFFF' : color}
                      strokeWidth={isSelected ? 2.6 : isProphet ? 2.2 : 1.5}
                    />
                    <circle cx={-50} cy={-5} r={4} fill={color} />
                    <text
                      x={4}
                      y={-3}
                      textAnchor="middle"
                      fill={isProphet ? '#F7DC88' : '#F2ECE1'}
                      fontSize={isProphet ? '13' : '11.5'}
                      fontWeight="700"
                      style={{ fontFamily: 'Amiri, IBM Plex Sans Arabic, serif' }}
                    >
                      {label}
                    </text>
                    <text
                      x={0}
                      y={12}
                      textAnchor="middle"
                      fill={color}
                      fontSize="9.5"
                      fontWeight="600"
                      style={{ fontFamily: 'IBM Plex Sans Arabic, sans-serif' }}
                    >
                      {subLabel}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>

          {selectedNarrator && (
            <div
              className="px-4 py-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-elevated)',
              }}
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-sm">{selectedNarrator.name}</strong>
                  <span
                    className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor: `${classifyNarratorGrade(selectedNarrator).color}22`,
                      color: classifyNarratorGrade(selectedNarrator).color,
                    }}
                  >
                    {selectedNarrator.reliability}
                  </span>
                </div>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {selectedNarrator.era}
                  {selectedNarrator.city ? ` · ${selectedNarrator.city}` : ''}
                  {selectedNarrator.narrationCount > 0 ? ` · ${fmt(selectedNarrator.narrationCount)} مروية` : ''}
                </p>
              </div>
              {onSelectNarrator && selectedNarrator.id !== 'prophet' && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectNarrator(selectedNarrator.id)
                    onClose()
                  }}
                  className="px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-primary-soft)',
                    color: 'var(--accent-primary-text)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  تركيز في الكوكبة
                </button>
              )}
            </div>
          )}
        </section>

        {/* Narrations Comparison Section */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-reading text-xl font-bold">مقارنة الروايات واختلاف الألفاظ</h4>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {analysis.routes.length > 1
                  ? `عُثر على ${fmt(analysis.routes.length - 1)} رواية/طريق موازٍ في الكتب التسعة`
                  : 'هذا النص يظهر بطريق واحد في العينة المحلية الحالية — يمكنك استكشاف الكتاب الكامل من المستكشف.'}
              </p>
            </div>
            {analysis.routes.length > 1 && (
              <label className="inline-flex items-center gap-2 text-[11px] cursor-pointer select-none" style={{ color: 'var(--text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={showOnlyDiffs}
                  onChange={(e) => setShowOnlyDiffs(e.target.checked)}
                  className="accent-[var(--accent-primary)]"
                />
                <span>إبراز اختلاف الألفاظ</span>
              </label>
            )}
          </div>

          {/* Primary narration card */}
          <article
            className="rounded-2xl p-4 space-y-2"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-bold" style={{ color: 'var(--accent-primary-text)' }}>
                الرواية الأصلية: {src.arabicName} · #{fmt(target.num)}
              </span>
              <span style={{ color: 'var(--text-muted)' }}>المرجع للمقارنة</span>
            </div>
            <p className="font-reading text-[16px] leading-[1.95]" style={{ color: 'var(--text-primary)' }}>
              {analysis.primaryMatn}
            </p>
          </article>

          {/* Parallel narrations with word diff */}
          {analysis.routes.length > 1 && (
            <div className="grid grid-cols-1 gap-2.5">
              {analysis.routes.slice(1).map((route) => {
                const rStatus = classifyHadithStatus(route.bookId, route.fullText, route.grade)
                return (
                  <article
                    key={route.id}
                    className="rounded-2xl p-4 space-y-2"
                    style={{
                      backgroundColor: 'var(--bg-sunken)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="text-[10.5px] font-bold px-2 py-0.5 rounded-full"
                          style={{
                            backgroundColor: `${route.bookColor}22`,
                            color: route.bookColor,
                          }}
                        >
                          {route.bookName} · #{fmt(route.hadithNum)}
                        </span>
                        <span
                          className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                          style={{
                            backgroundColor: rStatus.surfaceBadge.bg,
                            color: rStatus.surfaceBadge.fg,
                          }}
                        >
                          {rStatus.badgeLabel}
                        </span>
                      </div>
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        تشابه لفظي: {fmt(Math.round(route.similarity * 100))}%
                      </span>
                    </div>
                    <p className="font-reading text-[15.5px] leading-[1.95]" style={{ color: 'var(--text-primary)' }}>
                      {showOnlyDiffs ? renderDiffMatn(analysis.primaryMatn, route.matn) : route.matn}
                    </p>
                    {route.chain.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1 pt-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        <span className="font-semibold">مسار السند:</span>
                        {route.chain.map((nid, idx) => {
                          const n = HADITH_NETWORK.narratorsById.get(nid)
                          return (
                            <React.Fragment key={`${route.id}-${nid}-${idx}`}>
                              {idx > 0 && <span className="opacity-50">←</span>}
                              <span style={{ color: idx === 0 ? 'var(--accent-primary-text)' : 'var(--text-secondary)' }}>
                                {idx === 0 ? 'النبي ﷺ' : n?.shortName ?? nid}
                              </span>
                            </React.Fragment>
                          )
                        })}
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
