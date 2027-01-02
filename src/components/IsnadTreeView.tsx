import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowUpLeft,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  Flag,
  GitBranch,
  Layers,
  ListFilter,
  MapPin,
  Maximize2,
  Minimize2,
  Network,
  RotateCcw,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import {
  getLocalSampleHadiths,
  getNarratorCountForScope,
  HADITH_NETWORK,
  type HadithThemeKey,
  type NetworkHadith,
  type NetworkNarrator,
  type RealNetworkHadith,
  type HadithBookId,
  type HadithBookMeta,
} from '../data/hadithNetworkLoader'
import {
  getCachedHadithBookIdsList,
  HADITH_BOOK_SOURCE_MAP,
  HADITH_BOOK_SOURCES,
} from '../services/hadithApi'
import type { AiLaunchPayload, StudioLaunchPayload } from '../types'
import { arabicIncludes } from '../utils/arabicNormalize'
import {
  classifyHadithStatus,
  COLLECTION_SCOPE_OPTIONS,
  isSahihaynBook,
  matchesCollectionScope,
  SAHIHAYN_METHOD_NOTE,
  SUNAN_REVIEW_NOTE,
  type BookCollectionScope,
} from '../utils/hadithScholarship'
import {
  createNebulaBackdrop,
  getGlowSprite,
  getProphetGlowSprite,
} from '../utils/networkSprites'
import { HadithExplorerPanel } from './HadithExplorerPanel'
import { HadithIsnadModal, type HadithIsnadModalTarget } from './HadithIsnadModal'
import { ImamsGeoMapView } from './ImamsGeoMapView'
import { NarratorTimelineView } from './NarratorTimelineView'
import { NetworkMethodologyModal } from './NetworkMethodologyModal'
import { ReportErrorModal, type ErrorReportTarget } from './ReportErrorModal'
import {
  classifyNarratorGrade,
  getChaptersForBook,
  NARRATOR_GRADES,
} from '../utils/narratorMeta'
import { useNumerals } from '../utils/numerals'

interface IsnadTreeViewProps {
  onOpenStudio: (payload: StudioLaunchPayload) => void
  onOpenAi: (payload: AiLaunchPayload) => void
  initialHadithId?: string | null
  onClearInitialHadith?: () => void
  onNotify?: (message: string, tone?: 'success' | 'info' | 'error') => void
}

type ActiveTab = 'map' | 'explorer' | 'geo' | 'timeline'
type NodeColorMode = 'layer' | 'grade'

type FocusMode = 'none' | 'filter' | 'entity'

type Selection =
  | { type: 'narrator'; id: string }
  | { type: 'book'; id: HadithBookId }
  | { type: 'hadith'; id: string }
  | null

interface CanvasNode {
  id: string
  kind: 'prophet' | 'narrator' | 'book'
  label: string
  fullName: string
  x: number
  y: number
  angle: number
  radius: number
  glowRadius: number
  layer: number
  color: string
  hitRadius: number
  weight: number
  linkedHadithsCount: number
  bookId?: HadithBookId
  isHub: boolean
}

interface EdgeRecord {
  id: string
  from: CanvasNode
  to: CanvasNode
  cx: number
  cy: number
  minX: number
  maxX: number
  minY: number
  maxY: number
  weight: number
  kind: 'isnad' | 'book'
  color: string
  bookIds: HadithBookId[]
}

interface SimpleEdgeRecord {
  id: string
  from: CanvasNode
  to: CanvasNode
  cx: number
  cy: number
  minX: number
  maxX: number
  minY: number
  maxY: number
  weight: number
  color: string
  bookId?: HadithBookId
}

interface EdgeBatch {
  color: string
  tier: 0 | 1 | 2 // 0 = faint/thin, 1 = medium, 2 = major/thick
  lineWidthBase: number
  idleAlpha: number
  edges: EdgeRecord[]
}

interface SimpleEdgeBatch {
  color: string
  isBook: boolean
  edges: SimpleEdgeRecord[]
}

// Expanded celestial layout radius so 280+ narrators breathe like a real constellation
const WORLD_RADIUS = 840
const BOOK_RING_RADIUS = 925
const MIN_ZOOM = 0.22
const MAX_ZOOM = 3.8
const MAX_DPR = 1.5

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v))
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}

export const IsnadTreeView: React.FC<IsnadTreeViewProps> = ({
  onOpenStudio,
  onOpenAi,
  initialHadithId,
  onClearInitialHadith,
  onNotify,
}) => {
  const net = HADITH_NETWORK
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const { fmt, fmtNum } = useNumerals()
  const [activeTab, setActiveTab] = useState<ActiveTab>('map')
  const [colorMode, setColorMode] = useState<NodeColorMode>('layer')
  const [activeChapterFilter, setActiveChapterFilter] = useState<string>('all')
  const [isnadModalTarget, setIsnadModalTarget] = useState<HadithIsnadModalTarget | null>(null)
  const [reportErrorTarget, setReportErrorTarget] = useState<ErrorReportTarget | null>(null)
  const [explorerSeed, setExplorerSeed] = useState<{ bookId: HadithBookId; query: string }>({
    bookId: 'bukhari',
    query: '',
  })
  const [viewMode, setViewMode] = useState<'simple' | 'advanced'>('advanced')
  const [isExpanded, setIsExpanded] = useState(false)
  const [activeTheme, setActiveTheme] = useState<HadithThemeKey | 'all'>('all')
  const [collectionScope, setCollectionScope] = useState<BookCollectionScope>('all')
  const [activeBookFilter, setActiveBookFilter] = useState<HadithBookId | 'all'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selection, setSelection] = useState<Selection>(null)
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [indexOpen, setIndexOpen] = useState(false)
  const [zoomDisplay, setZoomDisplay] = useState(45)
  const [methodologyOpen, setMethodologyOpen] = useState(false)

  // Local indexed Nine Books side panel filter state
  const [panelBookFilter, setPanelBookFilter] = useState<HadithBookId | 'all'>('all')
  const [loadedCounts, setLoadedCounts] = useState<Partial<Record<HadithBookId, number>>>(() => {
    const init: Partial<Record<HadithBookId, number>> = {}
    for (const b of net.books) {
      if (b.realCount) init[b.id] = b.realCount
    }
    return init
  })
  const [panelQuery, setPanelQuery] = useState('')
  const [panelVisibleLimit, setPanelVisibleLimit] = useState(12)

  // Camera + animation refs (kept outside React state for buttery 60fps!)
  const camRef = useRef({ x: 0, y: 0, zoom: 0.45 })
  const camAnimRef = useRef<number>(0)
  const inertiaRafRef = useRef<number>(0)
  const pointersRef = useRef<Map<number, { x: number; y: number; type: string }>>(new Map())
  const dragRef = useRef<{
    startX: number
    startY: number
    camX: number
    camY: number
    lastX: number
    lastY: number
    lastTime: number
    vx: number
    vy: number
    moved: boolean
    pointerType: string
  } | null>(null)
  const pinchRef = useRef<{
    dist: number
    lastMidX: number
    lastMidY: number
  } | null>(null)
  const zoomSyncTimerRef = useRef<number | null>(null)
  const interactEndTimerRef = useRef<number | null>(null)
  const isInteractingRef = useRef(false)
  const hoveredRef = useRef<string | null>(null)
  const highlightStateRef = useRef<{
    hasFocus: boolean
    focusMode: FocusMode
    activeNodeIds: Set<string>
    activeEdgeIds: Set<string>
  }>({ hasFocus: false, focusMode: 'none', activeNodeIds: new Set(), activeEdgeIds: new Set() })
  const selectionRef = useRef<Selection>(null)
  const nebulaRef = useRef<{ canvas: HTMLCanvasElement; w: number; h: number } | null>(null)
  const labelWidthCacheRef = useRef<Map<string, number>>(new Map())
  const lastTapRef = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 })
  const scheduleDrawRef = useRef<() => void>(() => {})

  const markInteracting = useCallback(() => {
    isInteractingRef.current = true
    if (interactEndTimerRef.current !== null) {
      window.clearTimeout(interactEndTimerRef.current)
    }
    interactEndTimerRef.current = window.setTimeout(() => {
      interactEndTimerRef.current = null
      isInteractingRef.current = false
      scheduleDrawRef.current()
    }, 130)
  }, [])

  const scheduleZoomSync = useCallback((zoom: number, immediate = false) => {
    if (immediate) {
      if (zoomSyncTimerRef.current !== null) {
        window.clearTimeout(zoomSyncTimerRef.current)
        zoomSyncTimerRef.current = null
      }
      setZoomDisplay(Math.round(zoom * 100))
      return
    }
    if (zoomSyncTimerRef.current !== null) return
    zoomSyncTimerRef.current = window.setTimeout(() => {
      zoomSyncTimerRef.current = null
      setZoomDisplay(Math.round(camRef.current.zoom * 100))
    }, 100)
  }, [])

  const stopCameraMotion = useCallback(() => {
    if (inertiaRafRef.current) {
      window.cancelAnimationFrame(inertiaRafRef.current)
      inertiaRafRef.current = 0
    }
    if (camAnimRef.current) {
      window.cancelAnimationFrame(camAnimRef.current)
      camAnimRef.current = 0
    }
  }, [])

  useEffect(() => {
    return () => {
      stopCameraMotion()
      if (zoomSyncTimerRef.current !== null) window.clearTimeout(zoomSyncTimerRef.current)
      if (interactEndTimerRef.current !== null) window.clearTimeout(interactEndTimerRef.current)
    }
  }, [stopCameraMotion])

  useEffect(() => {
    void getCachedHadithBookIdsList()
  }, [])

  // Handle fullscreen body scroll lock and Escape key
  useEffect(() => {
    if (!isExpanded && !indexOpen) return
    const prevOverflow = isExpanded ? document.body.style.overflow : ''
    if (isExpanded) document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (indexOpen) setIndexOpen(false)
        else if (isExpanded) setIsExpanded(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      if (isExpanded) document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isExpanded, indexOpen])

  // Reset side panel filter when selection changes
  useEffect(() => {
    setPanelBookFilter(selection?.type === 'book' ? selection.id : 'all')
    setPanelQuery('')
    setPanelVisibleLimit(12)
  }, [selection])

  // Deterministic concentric constellation layout
  const layout = useMemo(() => {
    const nodes: CanvasNode[] = []
    const nodeMap = new Map<string, CanvasNode>()
    const layerColorMap = new Map<number, string>()
    for (const l of net.layers) layerColorMap.set(l.layer, l.color)

    const byLayer = new Map<number, NetworkNarrator[]>()
    for (const n of net.narrators) {
      const list = byLayer.get(n.layer) ?? []
      list.push(n)
      byLayer.set(n.layer, list)
    }

    // Center: Prophet ﷺ (Layer 0)
    const prophet = net.narratorsById.get('prophet')
    if (prophet) {
      const pNode: CanvasNode = {
        id: prophet.id,
        kind: 'prophet',
        label: prophet.shortName,
        fullName: prophet.name,
        x: 0,
        y: 0,
        angle: 0,
        radius: 36,
        glowRadius: 128,
        layer: 0,
        color: '#F2C94C',
        hitRadius: 48,
        weight: prophet.narrationCount || net.stats.totalRealHadiths,
        linkedHadithsCount: net.stats.totalRealHadiths,
        isHub: true,
      }
      nodes.push(pNode)
      nodeMap.set(pNode.id, pNode)
    }

    const ringRatios: Record<number, number> = {
      1: 0.24,
      2: 0.39,
      3: 0.53,
      4: 0.66,
      5: 0.79,
      6: 0.91,
    }

    for (const layerMeta of net.layers) {
      if (layerMeta.layer === 0) continue
      const list = byLayer.get(layerMeta.layer) ?? []
      if (list.length === 0) continue

      const sorted = [...list].sort(
        (a, b) => (b.narrationCount ?? 0) - (a.narrationCount ?? 0)
      )

      // Distribute major hubs evenly around 360° so clusters never collide
      const interleaved: NetworkNarrator[] = new Array(sorted.length)
      const stride = sorted.length >= 12 ? 5 : 2
      let cursor = 0
      for (let i = 0; i < sorted.length; i++) {
        while (interleaved[cursor] !== undefined) cursor = (cursor + 1) % sorted.length
        interleaved[cursor] = sorted[i]
        cursor = (cursor + stride) % sorted.length
      }

      const baseRingR = WORLD_RADIUS * (ringRatios[layerMeta.layer] ?? layerMeta.radiusRatio)
      const angleOffset = -Math.PI / 2 + layerMeta.layer * 0.34
      const ringCount = interleaved.length

      interleaved.forEach((n, idx) => {
        const angle = angleOffset + (idx / ringCount) * Math.PI * 2
        const linkedCount = net.hadithsOfNarrator.get(n.id)?.size ?? 0
        const realCount = Math.max(0, n.narrationCount ?? 0)

        const nodeR =
          n.layer === 1
            ? clamp(4.8 + Math.sqrt(realCount) * 0.35, 5.2, 26.5)
            : clamp(4.0 + Math.sqrt(realCount) * 0.28, 4.2, 20.5)

        const stagger =
          ringCount > 24
            ? idx % 2 === 0
              ? -20
              : 20
            : ringCount > 16
              ? idx % 2 === 0
                ? -11
                : 11
              : 0
        const rPos = baseRingR + stagger
        const isHub = (n.layer === 1 && realCount >= 350) || (n.layer >= 2 && realCount >= 450)
        const glowRadius =
          realCount >= 1000
            ? nodeR * 3.8
            : isHub
              ? nodeR * 3.1
              : realCount >= 120
                ? nodeR * 2.5
                : realCount >= 25
                  ? nodeR * 2.0
                  : nodeR * 1.65

        const cNode: CanvasNode = {
          id: n.id,
          kind: 'narrator',
          label: n.shortName,
          fullName: n.name,
          x: Math.cos(angle) * rPos,
          y: Math.sin(angle) * rPos,
          angle,
          radius: nodeR,
          glowRadius,
          layer: n.layer,
          color:
            colorMode === 'grade'
              ? classifyNarratorGrade(n).color
              : layerColorMap.get(n.layer) ?? '#94A3B8',
          hitRadius: Math.max(nodeR + 10, 18),
          weight: realCount,
          linkedHadithsCount: linkedCount,
          isHub,
        }
        nodes.push(cNode)
        nodeMap.set(cNode.id, cNode)
      })
    }

    // Outer celestial perimeter: Book Gateways
    const bookCount = net.books.length
    net.books.forEach((book, idx) => {
      const angle = -Math.PI / 2 + (idx / bookCount) * Math.PI * 2
      const src = HADITH_BOOK_SOURCE_MAP[book.id]
      const realCount = book.realCount ?? loadedCounts[book.id] ?? src?.approxCount ?? 0
      const bNode: CanvasNode = {
        id: `book:${book.id}`,
        kind: 'book',
        label: book.shortName,
        fullName: book.name,
        x: Math.cos(angle) * BOOK_RING_RADIUS,
        y: Math.sin(angle) * BOOK_RING_RADIUS,
        angle,
        radius: clamp(30 + Math.sqrt(realCount) * 0.14, 34, 44),
        glowRadius: 112,
        layer: 7,
        color: book.color,
        hitRadius: 52,
        weight: realCount,
        linkedHadithsCount: realCount,
        bookId: book.id,
        isHub: true,
      }
      nodes.push(bNode)
      nodeMap.set(bNode.id, bNode)
    })

    return { nodes, nodeMap, ringRatios }
  }, [net, loadedCounts, colorMode])

  // Precomputed edge geometry for zero-allocation 60fps draws
  const edgeRecords = useMemo<EdgeRecord[]>(() => {
    const out: EdgeRecord[] = []
    for (const e of net.edges) {
      const fromNode = layout.nodeMap.get(e.from)
      const toNode = layout.nodeMap.get(e.to)
      if (!fromNode || !toNode) continue
      const mx = (fromNode.x + toNode.x) / 2
      const my = (fromNode.y + toNode.y) / 2
      const dx = toNode.x - fromNode.x
      const dy = toNode.y - fromNode.y
      const bend = e.kind === 'book' ? 0.12 : 0.11
      const cx = mx - dy * bend
      const cy = my + dx * bend
      const color =
        e.kind === 'book'
          ? net.booksById.get(e.bookIds[0])?.color ?? '#F2C94C'
          : fromNode.color
      out.push({
        id: e.id,
        from: fromNode,
        to: toNode,
        cx,
        cy,
        minX: Math.min(fromNode.x, toNode.x, cx) - 12,
        maxX: Math.max(fromNode.x, toNode.x, cx) + 12,
        minY: Math.min(fromNode.y, toNode.y, cy) - 12,
        maxY: Math.max(fromNode.y, toNode.y, cy) + 12,
        weight: e.weight,
        kind: e.kind,
        color,
        bookIds: e.bookIds,
      })
    }
    return out
  }, [net, layout.nodeMap])

  // Pre-batched edge buckets by (color, weightTier) for single-stroke Canvas 2D batching
  const edgeBatches = useMemo<EdgeBatch[]>(() => {
    const map = new Map<string, EdgeBatch>()
    for (let i = 0; i < edgeRecords.length; i++) {
      const e = edgeRecords[i]
      let tier: 0 | 1 | 2
      let lineWidthBase: number
      let idleAlpha: number
      if (e.kind === 'book') {
        tier = 2
        lineWidthBase = 1.05
        idleAlpha = 0.14
      } else if (e.weight >= 14) {
        tier = 2
        lineWidthBase = 1.35
        idleAlpha = 0.22
      } else if (e.weight >= 5) {
        tier = 1
        lineWidthBase = 0.9
        idleAlpha = 0.14
      } else {
        tier = 0
        lineWidthBase = 0.62
        idleAlpha = 0.09
      }
      const key = `${e.color}|${tier}|${e.kind}`
      let batch = map.get(key)
      if (!batch) {
        batch = { color: e.color, tier, lineWidthBase, idleAlpha, edges: [] }
        map.set(key, batch)
      }
      batch.edges.push(e)
    }
    // Draw faintest tiers first, strongest hubs on top
    return Array.from(map.values()).sort((a, b) => a.tier - b.tier)
  }, [edgeRecords])

  const simpleEdges = useMemo<SimpleEdgeRecord[]>(() => {
    const map = new Map<string, SimpleEdgeRecord>()
    const prophetNode = layout.nodeMap.get('prophet')
    const makeCurve = (from: CanvasNode, to: CanvasNode, bend: number) => {
      const mx = (from.x + to.x) / 2
      const my = (from.y + to.y) / 2
      return { cx: mx - (to.y - from.y) * bend, cy: my + (to.x - from.x) * bend }
    }
    for (const n of net.narrators) {
      if (n.layer === 1 && prophetNode) {
        const cn = layout.nodeMap.get(n.id)
        if (!cn) continue
        const w = Math.max(1, Math.round((n.narrationCount ?? 100) / 300))
        const { cx, cy } = makeCurve(prophetNode, cn, 0.08)
        map.set(`s:prophet->${n.id}`, {
          id: `s:prophet->${n.id}`,
          from: prophetNode,
          to: cn,
          cx,
          cy,
          minX: Math.min(prophetNode.x, cn.x, cx) - 10,
          maxX: Math.max(prophetNode.x, cn.x, cx) + 10,
          minY: Math.min(prophetNode.y, cn.y, cy) - 10,
          maxY: Math.max(prophetNode.y, cn.y, cy) + 10,
          weight: w,
          color: '#34D399',
        })
      }
    }
    for (const h of net.hadiths) {
      const compNode = layout.nodeMap.get(h.companionId)
      if (!compNode) continue
      for (const bId of h.books) {
        const bookNode = layout.nodeMap.get(`book:${bId}`)
        if (!bookNode) continue
        const k2 = `s:${h.companionId}->book:${bId}`
        const e2 = map.get(k2)
        const bookColor = net.booksById.get(bId)?.color ?? '#D4AF37'
        if (e2) e2.weight += 1
        else {
          const { cx, cy } = makeCurve(compNode, bookNode, 0.14)
          map.set(k2, {
            id: k2,
            from: compNode,
            to: bookNode,
            cx,
            cy,
            minX: Math.min(compNode.x, bookNode.x, cx) - 10,
            maxX: Math.max(compNode.x, bookNode.x, cx) + 10,
            minY: Math.min(compNode.y, bookNode.y, cy) - 10,
            maxY: Math.max(compNode.y, bookNode.y, cy) + 10,
            weight: 1,
            color: bookColor,
            bookId: bId,
          })
        }
      }
    }
    return Array.from(map.values())
  }, [net, layout.nodeMap])

  const simpleEdgeBatches = useMemo<SimpleEdgeBatch[]>(() => {
    const map = new Map<string, SimpleEdgeBatch>()
    for (let i = 0; i < simpleEdges.length; i++) {
      const e = simpleEdges[i]
      const isBook = Boolean(e.bookId)
      const key = `${e.color}|${isBook ? 1 : 0}`
      let batch = map.get(key)
      if (!batch) {
        batch = { color: e.color, isBook, edges: [] }
        map.set(key, batch)
      }
      batch.edges.push(e)
    }
    return Array.from(map.values())
  }, [simpleEdges])

  const filteredHadiths = useMemo(() => {
    const q = searchQuery.trim()
    return net.hadiths.filter((h) => {
      if (activeTheme !== 'all' && h.themeId !== activeTheme) return false
      if (activeBookFilter !== 'all' && !h.books.includes(activeBookFilter)) return false
      if (activeBookFilter === 'all' && collectionScope !== 'all') {
        if (!h.books.some((bId) => matchesCollectionScope(bId, collectionScope))) return false
      }
      if (!q) return true
      if (arabicIncludes(h.title, q) || arabicIncludes(h.matn, q)) return true
      if (h.tags.some((t) => arabicIncludes(t, q))) return true
      const comp = net.narratorsById.get(h.companionId)
      if (comp && arabicIncludes(comp.name, q)) return true
      return h.chains.some((c) =>
        c.some((nid) => {
          const n = net.narratorsById.get(nid)
          return n ? arabicIncludes(n.name, q) : false
        })
      )
    })
  }, [net, activeTheme, activeBookFilter, collectionScope, searchQuery])

  const matchedNarrators = useMemo(() => {
    const q = searchQuery.trim()
    if (q.length < 2) return []
    return net.narrators.filter(
      (n) => n.id !== 'prophet' && (arabicIncludes(n.name, q) || arabicIncludes(n.shortName, q))
    )
  }, [net, searchQuery])

  // Active highlight set computed from selection / hover / active filters
  // - focusMode === 'entity': single hadith, single narrator, narrator hover, or narrow search
  //   -> gently highlights connected pathway & labels
  // - focusMode === 'filter': collection scope (Sahihayn / Sunan & Masanid), single book,
  //   book hover/selection, theme filter, or broad search
  //   -> preserves calm default line thickness, alpha, LOD culling & zoom-gated label rules
  // Chapters inside the currently selected book filter
  const chapterOptions = useMemo(() => {
    if (activeBookFilter === 'all') return []
    return getChaptersForBook(net, activeBookFilter)
  }, [net, activeBookFilter])

  // Narrator mention counts inside the active book + chapter filter
  const chapterNarratorCounts = useMemo(() => {
    if (activeBookFilter === 'all' || activeChapterFilter === 'all') return null
    const map = new Map<string, number>()
    for (const h of net.hadithPool) {
      if (h.b !== activeBookFilter || (h.c || '').trim() !== activeChapterFilter) continue
      for (const nid of h.r) {
        map.set(nid, (map.get(nid) ?? 0) + 1)
      }
    }
    return map
  }, [net, activeBookFilter, activeChapterFilter])

  const highlightState = useMemo(() => {
    const activeNodeIds = new Set<string>()
    const activeEdgeIds = new Set<string>()
    let focusMode: FocusMode = 'none'

    const focusHadith = (h: NetworkHadith, respectBookFilter = false) => {
      for (const chain of h.chains) {
        for (let i = 0; i < chain.length; i++) {
          activeNodeIds.add(chain[i])
          if (i < chain.length - 1) activeEdgeIds.add(`isnad:${chain[i]}->${chain[i + 1]}`)
        }
        const last = chain[chain.length - 1]
        if (last) {
          for (const bId of h.books) {
            if (respectBookFilter) {
              if (activeBookFilter !== 'all' && bId !== activeBookFilter) continue
              if (activeBookFilter === 'all' && !matchesCollectionScope(bId, collectionScope)) continue
            }
            activeNodeIds.add(`book:${bId}`)
            activeEdgeIds.add(`book:${last}->${bId}`)
          }
        }
      }
    }

    if (selection?.type === 'hadith') {
      const h = net.hadithsById.get(selection.id)
      if (h) {
        focusMode = 'entity'
        focusHadith(h)
      }
    } else if (selection?.type === 'narrator') {
      focusMode = 'entity'
      activeNodeIds.add(selection.id)
      const hs = net.hadithsOfNarrator.get(selection.id)
      if (hs) {
        for (const hid of hs) {
          const h = net.hadithsById.get(hid)
          if (h) focusHadith(h)
        }
      }
      for (const t of net.teachersOf.get(selection.id) ?? []) {
        activeNodeIds.add(t)
        activeEdgeIds.add(`isnad:${t}->${selection.id}`)
      }
      for (const s of net.studentsOf.get(selection.id) ?? []) {
        activeNodeIds.add(s)
        activeEdgeIds.add(`isnad:${selection.id}->${s}`)
      }
      const nar = net.narratorsById.get(selection.id)
      if (nar?.bookGateways) {
        for (const bId of nar.bookGateways) {
          activeNodeIds.add(`book:${bId}`)
          activeEdgeIds.add(`book:${nar.id}->${bId}`)
        }
      }
    } else if (selection?.type === 'book') {
      focusMode = 'filter'
      const targetBookNodeId = `book:${selection.id}`
      activeNodeIds.add(targetBookNodeId)
      for (const e of edgeRecords) {
        const matches =
          e.kind === 'book'
            ? e.to.id === targetBookNodeId
            : e.bookIds.includes(selection.id)
        if (matches) {
          activeEdgeIds.add(e.id)
          activeNodeIds.add(e.from.id)
          activeNodeIds.add(e.to.id)
        }
      }
    } else if (hoveredNodeId) {
      const isBookHover = hoveredNodeId.startsWith('book:')
      focusMode = isBookHover ? 'filter' : 'entity'
      activeNodeIds.add(hoveredNodeId)
      if (isBookHover) {
        const bookId = hoveredNodeId.slice(5) as HadithBookId
        for (const e of edgeRecords) {
          const matches =
            e.kind === 'book'
              ? e.to.id === hoveredNodeId
              : e.bookIds.includes(bookId)
          if (matches) {
            activeEdgeIds.add(e.id)
            activeNodeIds.add(e.from.id)
            activeNodeIds.add(e.to.id)
          }
        }
      } else {
        for (const e of edgeRecords) {
          if (e.from.id === hoveredNodeId || e.to.id === hoveredNodeId) {
            activeEdgeIds.add(e.id)
            activeNodeIds.add(e.from.id)
            activeNodeIds.add(e.to.id)
          }
        }
      }
    } else if (
      activeTheme !== 'all' ||
      activeBookFilter !== 'all' ||
      collectionScope !== 'all' ||
      searchQuery.trim().length > 0
    ) {
      const hasNarrowCriteria = activeTheme !== 'all' || searchQuery.trim().length > 0
      if (hasNarrowCriteria) {
        for (const h of filteredHadiths) focusHadith(h, true)
        for (const n of matchedNarrators) activeNodeIds.add(n.id)
        focusMode =
          activeTheme === 'all' &&
          activeBookFilter === 'all' &&
          collectionScope === 'all' &&
          activeNodeIds.size <= 24
            ? 'entity'
            : 'filter'
      } else if (activeBookFilter !== 'all') {
        focusMode = 'filter'
        const targetBookNodeId = `book:${activeBookFilter}`
        activeNodeIds.add(targetBookNodeId)
        if (activeChapterFilter !== 'all' && chapterNarratorCounts) {
          activeNodeIds.add('prophet')
          for (const nid of chapterNarratorCounts.keys()) {
            activeNodeIds.add(nid)
          }
          for (const e of edgeRecords) {
            if (activeNodeIds.has(e.from.id) && activeNodeIds.has(e.to.id)) {
              if (e.kind === 'book' ? e.to.id === targetBookNodeId : e.bookIds.includes(activeBookFilter)) {
                activeEdgeIds.add(e.id)
              }
            }
          }
        } else {
          for (const e of edgeRecords) {
            const matches =
              e.kind === 'book'
                ? e.to.id === targetBookNodeId
                : e.bookIds.includes(activeBookFilter)
            if (matches) {
              activeEdgeIds.add(e.id)
              activeNodeIds.add(e.from.id)
              activeNodeIds.add(e.to.id)
            }
          }
        }
      } else if (collectionScope !== 'all') {
        focusMode = 'filter'
        for (const b of net.books) {
          if (matchesCollectionScope(b.id, collectionScope)) {
            activeNodeIds.add(`book:${b.id}`)
          }
        }
        for (const e of edgeRecords) {
          const matches =
            e.kind === 'book'
              ? matchesCollectionScope(e.to.bookId ?? e.bookIds[0], collectionScope)
              : e.bookIds.some((bId) => matchesCollectionScope(bId, collectionScope))
          if (matches) {
            activeEdgeIds.add(e.id)
            activeNodeIds.add(e.from.id)
            activeNodeIds.add(e.to.id)
          }
        }
      }
    }

    // Keep Simple Mode edge selection strictly consistent with active book/scope filters
    if (focusMode !== 'none') {
      const restrictByBookOrScope =
        focusMode === 'filter' && (selection?.type === 'book' || activeBookFilter !== 'all' || collectionScope !== 'all')
      for (let i = 0; i < simpleEdges.length; i++) {
        const se = simpleEdges[i]
        if (se.bookId && restrictByBookOrScope) {
          if (selection?.type === 'book' && se.bookId !== selection.id) continue
          if (selection?.type !== 'book' && activeBookFilter !== 'all' && se.bookId !== activeBookFilter) continue
          if (
            selection?.type !== 'book' &&
            activeBookFilter === 'all' &&
            collectionScope !== 'all' &&
            !matchesCollectionScope(se.bookId, collectionScope)
          ) {
            continue
          }
        }
        if (hoveredNodeId?.startsWith('book:') && se.bookId && `book:${se.bookId}` !== hoveredNodeId) {
          continue
        }
        if (activeNodeIds.has(se.from.id) && activeNodeIds.has(se.to.id)) {
          activeEdgeIds.add(se.id)
        }
      }
    }

    return {
      hasFocus: focusMode !== 'none',
      focusMode,
      activeNodeIds,
      activeEdgeIds,
    }
  }, [
    selection,
    hoveredNodeId,
    activeTheme,
    activeBookFilter,
    activeChapterFilter,
    chapterNarratorCounts,
    collectionScope,
    searchQuery,
    filteredHadiths,
    matchedNarrators,
    edgeRecords,
    simpleEdges,
    net,
  ])

  // Keep latest highlight & selection in refs so hover/click never recreate ResizeObserver
  useEffect(() => {
    highlightStateRef.current = highlightState
    selectionRef.current = selection
    scheduleDrawRef.current()
  }, [highlightState, selection])

  // Smooth animated camera fly-to
  const flyToWorld = useCallback(
    (targetX: number, targetY: number, targetZoom: number, durationMs = 460) => {
      stopCameraMotion()
      const start = { ...camRef.current }
      const z = clamp(targetZoom, MIN_ZOOM, MAX_ZOOM)
      const end = { x: -targetX * z, y: -targetY * z, zoom: z }
      const t0 = performance.now()

      const tick = (now: number) => {
        const p = clamp((now - t0) / durationMs, 0, 1)
        const e = easeOutCubic(p)
        camRef.current = {
          x: start.x + (end.x - start.x) * e,
          y: start.y + (end.y - start.y) * e,
          zoom: start.zoom + (end.zoom - start.zoom) * e,
        }
        isInteractingRef.current = p < 1
        scheduleZoomSync(camRef.current.zoom, p >= 1)
        scheduleDrawRef.current()
        if (p < 1) {
          camAnimRef.current = window.requestAnimationFrame(tick)
        } else {
          camAnimRef.current = 0
        }
      }
      camAnimRef.current = window.requestAnimationFrame(tick)
    },
    [stopCameraMotion, scheduleZoomSync]
  )

  const fitCamera = useCallback(
    (animate = false) => {
      const container = containerRef.current
      if (!container) return
      const w = Math.max(280, container.clientWidth)
      const h = Math.max(280, container.clientHeight)
      const minSide = Math.min(w, h)
      const targetSpan = BOOK_RING_RADIUS * 2.22
      const zoom = clamp(minSide / targetSpan, MIN_ZOOM, 1.15)
      if (animate) {
        flyToWorld(0, 0, zoom, 420)
      } else {
        stopCameraMotion()
        camRef.current = { x: 0, y: 0, zoom }
        scheduleZoomSync(zoom, true)
        scheduleDrawRef.current()
      }
    },
    [flyToWorld, stopCameraMotion, scheduleZoomSync]
  )

  const focusNodeCamera = useCallback(
    (nodeId: string, minZoom = 0.78) => {
      const node = layout.nodeMap.get(nodeId)
      if (!node) return
      const targetZoom = Math.max(camRef.current.zoom, minZoom)
      flyToWorld(node.x, node.y, targetZoom, 480)
    },
    [layout.nodeMap, flyToWorld]
  )

  // Deep link support (e.g., from Home page «عرض الحديث في الشبكة» or Wird/Isnad jump to narrator)
  useEffect(() => {
    if (!initialHadithId) return
    const h = net.hadithsById.get(initialHadithId)
    if (h) {
      setActiveTab('map')
      setSelection({ type: 'hadith', id: initialHadithId })
      window.setTimeout(() => {
        const compNode = layout.nodeMap.get(h.companionId)
        if (compNode) {
          flyToWorld(compNode.x * 0.55, compNode.y * 0.55, 0.58, 560)
        }
      }, 120)
    } else if (net.narratorsById.has(initialHadithId)) {
      setActiveTab('map')
      setSelection({ type: 'narrator', id: initialHadithId })
      window.setTimeout(() => {
        focusNodeCamera(initialHadithId, 0.92)
      }, 160)
    }
    onClearInitialHadith?.()
  }, [initialHadithId, net.hadithsById, net.narratorsById, onClearInitialHadith, layout.nodeMap, flyToWorld, focusNodeCamera])

  useEffect(() => {
    if (activeTab !== 'map') return
    const t = window.setTimeout(() => fitCamera(false), 40)
    return () => window.clearTimeout(t)
  }, [fitCamera, isExpanded, activeTab])

  // =========================================================================
  // Ultra-Light Render-On-Demand HTML5 Canvas 2D Engine
  // - Zero continuous animation loops (0% CPU when idle!)
  // - Static offscreen nebula + reduced starfield drawn once per resize
  // - Pre-grouped path batching (single beginPath()/stroke() per color & tier)
  // - Strict viewport culling + progressive LOD on zoom/pan
  // - DPR capped at 1.5, zero shadowBlur
  // =========================================================================
  useEffect(() => {
    if (activeTab !== 'map') return
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) return

    const prophetSprite = getProphetGlowSprite()
    let disposed = false
    let pendingRaf = 0

    const drawFrame = () => {
      pendingRaf = 0
      if (disposed) return

      const rect = container.getBoundingClientRect()
      const w = Math.max(240, Math.round(rect.width))
      const h = Math.max(240, Math.round(rect.height))
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR)

      const targetW = Math.round(w * dpr)
      const targetH = Math.round(h * dpr)
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW
        canvas.height = targetH
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      // Regenerate cached static nebula + starfield offscreen canvas only on resize
      if (!nebulaRef.current || nebulaRef.current.w !== w || nebulaRef.current.h !== h) {
        nebulaRef.current = {
          canvas: createNebulaBackdrop(w, h),
          w,
          h,
        }
      }

      // 1) Blit static offscreen backdrop + stars in ONE drawImage call
      ctx.globalAlpha = 1
      ctx.drawImage(nebulaRef.current.canvas, 0, 0, w, h)

      const cam = camRef.current
      const curHighlight = highlightStateRef.current
      const curSelection = selectionRef.current
      const focusMode = curHighlight.focusMode
      const isFocused = curHighlight.hasFocus
      const isEntityFocus = focusMode === 'entity'
      const isFilterMode = focusMode === 'filter'
      const activeNodeIds = curHighlight.activeNodeIds
      const activeEdgeIds = curHighlight.activeEdgeIds
      const interacting = isInteractingRef.current

      const halfW = w / 2
      const halfH = h / 2
      const pad = 70 / cam.zoom
      const vMinX = (-halfW - cam.x) / cam.zoom - pad
      const vMaxX = (halfW - cam.x) / cam.zoom + pad
      const vMinY = (-halfH - cam.y) / cam.zoom - pad
      const vMaxY = (halfH - cam.y) / cam.zoom + pad
      const invZoom = 1 / Math.max(cam.zoom, 0.48)

      ctx.save()
      ctx.translate(halfW + cam.x, halfH + cam.y)
      ctx.scale(cam.zoom, cam.zoom)

      // 2) Orbit Rings (Generation Pills hidden when zoomed far out or panning)
      const showRingLabels = !interacting && cam.zoom >= 0.42
      for (let li = 0; li < net.layers.length; li++) {
        const layerMeta = net.layers[li]
        if (layerMeta.layer === 0) continue
        const isSimpleDim = viewMode === 'simple' && layerMeta.layer >= 2 && layerMeta.layer <= 6
        if (isSimpleDim && interacting) continue
        const r = WORLD_RADIUS * (layout.ringRatios[layerMeta.layer] ?? layerMeta.radiusRatio)

        ctx.beginPath()
        ctx.arc(0, 0, r, 0, Math.PI * 2)
        ctx.strokeStyle = isSimpleDim
          ? 'rgba(148, 163, 184, 0.04)'
          : layerMeta.layer === 1
            ? isEntityFocus
              ? 'rgba(52, 211, 153, 0.10)'
              : 'rgba(52, 211, 153, 0.21)'
            : isEntityFocus
              ? 'rgba(148, 163, 184, 0.05)'
              : 'rgba(148, 163, 184, 0.10)'
        ctx.lineWidth = (layerMeta.layer === 1 ? 1.3 : 0.8) * invZoom
        if (layerMeta.layer % 2 === 0 && !interacting) {
          ctx.setLineDash([5 * invZoom, 9 * invZoom])
        }
        ctx.stroke()
        if (layerMeta.layer % 2 === 0 && !interacting) ctx.setLineDash([])

        if (showRingLabels && (!isSimpleDim || layerMeta.layer === 1) && -r >= vMinY && -r <= vMaxY) {
          ctx.globalAlpha = isEntityFocus ? 0.42 : 0.92
          const fs = clamp(11 / Math.max(cam.zoom, 0.58), 9.5, 16)
          ctx.font = `600 ${fs.toFixed(1)}px "IBM Plex Sans Arabic", sans-serif`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          const labelY = -r
          const txt = layerMeta.shortLabel
          const cacheKey = `r|${txt}|${Math.round(fs * 2)}`
          let tw = labelWidthCacheRef.current.get(cacheKey)
          if (tw === undefined) {
            tw = ctx.measureText(txt).width + 14
            labelWidthCacheRef.current.set(cacheKey, tw)
          }
          const th = fs * 1.48
          ctx.fillStyle = 'rgba(5, 9, 20, 0.82)'
          ctx.beginPath()
          ctx.roundRect(-tw / 2, labelY - th / 2, tw, th, th / 2)
          ctx.fill()
          ctx.fillStyle = layerMeta.layer === 1 ? layerMeta.color : 'rgba(226, 232, 240, 0.72)'
          ctx.fillText(txt, 0, labelY)
          ctx.globalAlpha = 1
        }
      }

      // Outer celestial gateway ring
      ctx.beginPath()
      ctx.arc(0, 0, BOOK_RING_RADIUS, 0, Math.PI * 2)
      ctx.strokeStyle = isEntityFocus ? 'rgba(242, 201, 76, 0.14)' : 'rgba(242, 201, 76, 0.26)'
      ctx.lineWidth = 1.8 * invZoom
      ctx.stroke()

      // 3) Path-Batched Edges (single beginPath() + stroke() per color/tier bucket!)
      if (viewMode === 'simple') {
        const activeByColor = isEntityFocus ? new Map<string, SimpleEdgeRecord[]>() : null

        for (let bi = 0; bi < simpleEdgeBatches.length; bi++) {
          const batch = simpleEdgeBatches[bi]
          const edges = batch.edges
          let hasPath = false
          ctx.beginPath()
          for (let i = 0; i < edges.length; i++) {
            const e = edges[i]
            if (e.maxX < vMinX || e.minX > vMaxX || e.maxY < vMinY || e.minY > vMaxY) continue
            if (isFilterMode) {
              // In filter mode, hide non-matching edges & draw matching ones softly like default view
              if (!activeEdgeIds.has(e.id)) continue
              if (interacting && cam.zoom < 0.36 && batch.isBook && e.weight < 2) continue
              ctx.moveTo(e.from.x, e.from.y)
              ctx.quadraticCurveTo(e.cx, e.cy, e.to.x, e.to.y)
              hasPath = true
              continue
            }
            if (activeByColor && activeEdgeIds.has(e.id)) {
              let list = activeByColor.get(e.color)
              if (!list) {
                list = []
                activeByColor.set(e.color, list)
              }
              list.push(e)
              continue
            }
            // Hide faint background links during active pan when zoomed far out
            if (interacting && !isFocused && cam.zoom < 0.36 && batch.isBook && e.weight < 2) {
              continue
            }
            ctx.moveTo(e.from.x, e.from.y)
            ctx.quadraticCurveTo(e.cx, e.cy, e.to.x, e.to.y)
            hasPath = true
          }
          if (hasPath) {
            ctx.strokeStyle = batch.color
            const idleAlpha = batch.isBook ? 0.2 : 0.24
            ctx.globalAlpha = isEntityFocus ? idleAlpha * 0.18 : idleAlpha
            ctx.lineWidth = (batch.isBook ? 1.1 : 1.25) * invZoom
            ctx.stroke()
          }
        }

        if (activeByColor) {
          for (const [color, list] of activeByColor) {
            ctx.beginPath()
            for (let i = 0; i < list.length; i++) {
              const e = list[i]
              ctx.moveTo(e.from.x, e.from.y)
              ctx.quadraticCurveTo(e.cx, e.cy, e.to.x, e.to.y)
            }
            ctx.strokeStyle = color
            if (!interacting) {
              ctx.globalAlpha = 0.24
              ctx.lineWidth = 6.2 * invZoom
              ctx.stroke()
            }
            ctx.globalAlpha = 0.94
            ctx.lineWidth = 2.2 * invZoom
            ctx.stroke()
          }
        }
        ctx.globalAlpha = 1
      } else {
        // Progressive LOD threshold: hide faint links when zoomed out or moving!
        const minTierIdle: 0 | 1 | 2 =
          interacting && cam.zoom < 0.68
            ? 2
            : cam.zoom < 0.45
              ? 2
              : cam.zoom < 0.85
                ? 1
                : 0
        const activeByColor = isEntityFocus ? new Map<string, EdgeRecord[]>() : null

        for (let bi = 0; bi < edgeBatches.length; bi++) {
          const batch = edgeBatches[bi]
          if (isFilterMode) {
            // Preserve the exact calm default thinness, alpha & LOD culling for filtered sets
            if (batch.tier < minTierIdle) continue
            const edges = batch.edges
            let hasPath = false
            ctx.beginPath()
            for (let i = 0; i < edges.length; i++) {
              const e = edges[i]
              if (e.maxX < vMinX || e.minX > vMaxX || e.maxY < vMinY || e.minY > vMaxY) continue
              if (!activeEdgeIds.has(e.id)) continue
              ctx.moveTo(e.from.x, e.from.y)
              ctx.quadraticCurveTo(e.cx, e.cy, e.to.x, e.to.y)
              hasPath = true
            }
            if (hasPath) {
              ctx.strokeStyle = batch.color
              ctx.globalAlpha = batch.idleAlpha
              ctx.lineWidth = batch.lineWidthBase * invZoom
              ctx.stroke()
            }
            continue
          }

          const skipIdleForBatch =
            batch.tier < minTierIdle || (isEntityFocus && batch.tier === 0)
          if (skipIdleForBatch && !activeByColor) continue

          const edges = batch.edges
          let hasPath = false
          if (!skipIdleForBatch) ctx.beginPath()

          for (let i = 0; i < edges.length; i++) {
            const e = edges[i]
            if (e.maxX < vMinX || e.minX > vMaxX || e.maxY < vMinY || e.minY > vMaxY) continue
            if (activeByColor && activeEdgeIds.has(e.id)) {
              let list = activeByColor.get(e.color)
              if (!list) {
                list = []
                activeByColor.set(e.color, list)
              }
              list.push(e)
              continue
            }
            if (skipIdleForBatch) continue
            // Hide faintest links when zoomed far out even inside higher tiers
            if (isEntityFocus && e.kind === 'isnad' && e.weight < 8) continue
            ctx.moveTo(e.from.x, e.from.y)
            ctx.quadraticCurveTo(e.cx, e.cy, e.to.x, e.to.y)
            hasPath = true
          }

          if (hasPath) {
            ctx.strokeStyle = isEntityFocus ? '#64748B' : batch.color
            ctx.globalAlpha = isEntityFocus ? batch.idleAlpha * 0.2 : batch.idleAlpha
            ctx.lineWidth = batch.lineWidthBase * invZoom
            ctx.stroke()
          }
        }

        // Batched luminous highlighted isnad pathways (single narrator/hadith focus only!)
        if (activeByColor) {
          for (const [color, list] of activeByColor) {
            ctx.beginPath()
            for (let i = 0; i < list.length; i++) {
              const e = list[i]
              ctx.moveTo(e.from.x, e.from.y)
              ctx.quadraticCurveTo(e.cx, e.cy, e.to.x, e.to.y)
            }
            ctx.strokeStyle = color
            if (!interacting) {
              ctx.globalAlpha = 0.22
              ctx.lineWidth = 5.4 * invZoom
              ctx.stroke()
            }
            ctx.globalAlpha = 0.9
            ctx.lineWidth = 1.85 * invZoom
            ctx.stroke()
          }
        }
        ctx.globalAlpha = 1
      }

      // 4) Draw Nodes (Viewport-culled + progressive LOD + zero shadowBlur)
      const labelThresholdHub = 0.44
      const labelThresholdCompanion = 0.68
      const labelThresholdAll = 1.15
      const drawNodeGlows = !interacting && cam.zoom >= 0.34

      for (let i = 0; i < layout.nodes.length; i++) {
        const node = layout.nodes[i]
        const bound = Math.max(node.glowRadius, node.radius + 42)
        if (
          node.x + bound < vMinX ||
          node.x - bound > vMaxX ||
          node.y + bound < vMinY ||
          node.y - bound > vMaxY
        ) {
          continue
        }

        const isIntermediate = node.kind === 'narrator' && node.layer >= 2 && node.layer <= 6
        const isNodeActive = !isFocused || activeNodeIds.has(node.id)
        const isSelected =
          (curSelection?.type === 'narrator' && curSelection.id === node.id) ||
          (curSelection?.type === 'book' && `book:${curSelection.id}` === node.id)
        const isHovered = hoveredRef.current === node.id

        if (viewMode === 'simple' && isIntermediate && !isNodeActive && !isHovered && !isSelected) {
          continue
        }

        const nodeAlpha = isNodeActive || isHovered || isSelected ? 1 : isFilterMode ? 0.14 : 0.2
        ctx.globalAlpha = nodeAlpha

        // Central Sun: Prophet ﷺ (static cached corona — zero pulsing loop)
        if (node.kind === 'prophet') {
          const coronaR = node.glowRadius
          ctx.drawImage(prophetSprite, -coronaR, -coronaR, coronaR * 2, coronaR * 2)

          ctx.beginPath()
          ctx.arc(0, 0, node.radius + 9, 0, Math.PI * 2)
          ctx.strokeStyle = 'rgba(242, 201, 76, 0.5)'
          ctx.lineWidth = 1.5 * invZoom
          ctx.stroke()

          ctx.beginPath()
          ctx.arc(0, 0, node.radius, 0, Math.PI * 2)
          ctx.fillStyle = '#E8BE45'
          ctx.fill()
          ctx.strokeStyle = '#FFF5D0'
          ctx.lineWidth = 2.0 * Math.min(invZoom, 1.4)
          ctx.stroke()

          ctx.fillStyle = '#070B18'
          ctx.font = '700 15px "Amiri", serif'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText('النبي ﷺ', 0, 1)
          continue
        }

        // Book Gateway Hexagons
        if (node.kind === 'book') {
          const r = node.radius + (isHovered || isSelected ? 5 : 0)
          if (drawNodeGlows && (isNodeActive || isHovered || isSelected)) {
            const sprite = getGlowSprite(node.color)
            const gR = r * 2.4
            ctx.globalAlpha = nodeAlpha * (isSelected || isHovered ? 0.85 : 0.52)
            ctx.drawImage(sprite, node.x - gR, node.y - gR, gR * 2, gR * 2)
            ctx.globalAlpha = nodeAlpha
          }

          ctx.save()
          ctx.translate(node.x, node.y)
          ctx.beginPath()
          for (let s = 0; s < 6; s++) {
            const a = (Math.PI / 3) * s - Math.PI / 6
            const px = Math.cos(a) * r
            const py = Math.sin(a) * r
            if (s === 0) ctx.moveTo(px, py)
            else ctx.lineTo(px, py)
          }
          ctx.closePath()
          ctx.fillStyle = 'rgba(8, 13, 28, 0.95)'
          ctx.fill()
          ctx.strokeStyle = node.color
          ctx.lineWidth = (isSelected || isHovered ? 3.8 : 2.5) * Math.min(invZoom, 1.8)
          ctx.stroke()

          ctx.fillStyle = '#F8FAFC'
          ctx.font = '700 14.5px "IBM Plex Sans Arabic", sans-serif'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(node.label, 0, -6)
          ctx.fillStyle = node.color
          ctx.font = '600 10.5px "IBM Plex Sans Arabic", sans-serif'
          ctx.fillText(`${node.weight.toLocaleString('en-US')}`, 0, 12)
          ctx.restore()
          continue
        }

        // Narrator Star Nodes
        const r = node.radius + (isSelected ? 4.5 : isHovered ? 3 : 0)
        if (
          (isSelected || isHovered) ||
          (drawNodeGlows && isNodeActive && (node.isHub || isEntityFocus))
        ) {
          const sprite = getGlowSprite(node.color)
          const gR = Math.max(node.glowRadius, r * 2.5) * (isSelected || isHovered ? 1.2 : 1)
          ctx.globalAlpha =
            nodeAlpha * (isSelected || isHovered ? 0.9 : node.isHub ? 0.56 : 0.34)
          ctx.drawImage(sprite, node.x - gR, node.y - gR, gR * 2, gR * 2)
          ctx.globalAlpha = nodeAlpha
        }

        ctx.beginPath()
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2)
        ctx.fillStyle = node.color
        ctx.fill()

        if (isSelected || isHovered || (node.isHub && !interacting)) {
          ctx.beginPath()
          ctx.arc(node.x, node.y, r, 0, Math.PI * 2)
          ctx.lineWidth = (isSelected ? 2.5 : 1.3) * Math.min(invZoom, 1.5)
          ctx.strokeStyle = isSelected ? '#FFFFFF' : 'rgba(6, 10, 20, 0.85)'
          ctx.stroke()
        }

        // Progressive Arabic Labels: never force all names on filter; keep zoom-out clean!
        const chapterCount = chapterNarratorCounts?.get(node.id)
        const showLabel =
          isSelected ||
          isHovered ||
          (chapterCount !== undefined && !interacting && cam.zoom >= 0.42) ||
          (isEntityFocus && isNodeActive && (node.isHub || node.layer === 1 || (!interacting && cam.zoom >= 0.72))) ||
          (isNodeActive && !interacting && node.isHub && cam.zoom >= labelThresholdHub) ||
          (isNodeActive && !interacting && node.layer === 1 && cam.zoom >= labelThresholdCompanion) ||
          (isNodeActive && !interacting && cam.zoom >= labelThresholdAll)

        if (showLabel) {
          const displayLabel =
            chapterCount !== undefined
              ? `${node.label} (${fmt(chapterCount)})`
              : node.label
          const fs = clamp((node.isHub ? 12 : 10) / Math.max(cam.zoom, 0.54), 9.5, 15.5)
          ctx.font = `${isSelected || isHovered || node.isHub ? '700' : '500'} ${fs.toFixed(1)}px "IBM Plex Sans Arabic", sans-serif`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          const ly = node.y + r + fs * 0.9
          if (!interacting) {
            const cacheKey = `n|${displayLabel}|${Math.round(fs * 2)}|${node.isHub || isSelected || isHovered ? 1 : 0}`
            let tw = labelWidthCacheRef.current.get(cacheKey)
            if (tw === undefined) {
              tw = ctx.measureText(displayLabel).width + 10
              labelWidthCacheRef.current.set(cacheKey, tw)
            }
            ctx.fillStyle = 'rgba(5, 9, 20, 0.84)'
            ctx.beginPath()
            ctx.roundRect(node.x - tw / 2, ly - fs * 0.64, tw, fs * 1.28, 6)
            ctx.fill()
            if (isSelected || isHovered || chapterCount !== undefined) {
              ctx.strokeStyle = `${node.color}88`
              ctx.lineWidth = 0.9 * invZoom
              ctx.stroke()
            }
          }
          ctx.fillStyle = isSelected || isHovered ? '#FFFFFF' : '#ECEFF4'
          ctx.fillText(displayLabel, node.x, ly)
        }
      }

      ctx.globalAlpha = 1
      ctx.restore()
    }

    const scheduleDraw = () => {
      if (disposed || pendingRaf) return
      pendingRaf = requestAnimationFrame(drawFrame)
    }

    scheduleDrawRef.current = scheduleDraw
    scheduleDraw()

    const ro = new ResizeObserver(scheduleDraw)
    ro.observe(container)

    return () => {
      disposed = true
      if (pendingRaf) cancelAnimationFrame(pendingRaf)
      ro.disconnect()
      scheduleDrawRef.current = () => {}
    }
  }, [activeTab, layout, edgeBatches, simpleEdgeBatches, net.layers, viewMode, chapterNarratorCounts, fmt])

  // Generous screen-space hit-testing (minimum 28px touch radius on mobile!)
  const pickNode = useCallback(
    (clientX: number, clientY: number, pointerType = 'mouse'): CanvasNode | null => {
      const container = containerRef.current
      if (!container) return null
      const rect = container.getBoundingClientRect()
      const sx = clientX - rect.left
      const sy = clientY - rect.top
      const cam = camRef.current
      const minScreenHit = pointerType === 'touch' ? 28 : 16

      let best: CanvasNode | null = null
      let bestScore = Infinity
      for (let i = 0; i < layout.nodes.length; i++) {
        const n = layout.nodes[i]
        if (
          viewMode === 'simple' &&
          n.kind === 'narrator' &&
          n.layer >= 2 &&
          n.layer <= 6 &&
          !highlightState.hasFocus
        ) {
          continue
        }
        const nx = rect.width / 2 + cam.x + n.x * cam.zoom
        const ny = rect.height / 2 + cam.y + n.y * cam.zoom
        const screenDist = Math.hypot(sx - nx, sy - ny)
        const screenR = Math.max(n.radius * cam.zoom + (pointerType === 'touch' ? 12 : 6), minScreenHit)
        if (screenDist <= screenR) {
          // Slightly favor closer exact center & major hubs
          const score = screenDist - (n.kind === 'prophet' || n.kind === 'book' ? 4 : n.isHub ? 2 : 0)
          if (score < bestScore) {
            bestScore = score
            best = n
          }
        }
      }
      return best
    },
    [layout.nodes, viewMode, highlightState.hasFocus]
  )

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      stopCameraMotion()
      e.currentTarget.setPointerCapture?.(e.pointerId)
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType })

      if (pointersRef.current.size === 1) {
        const now = performance.now()
        dragRef.current = {
          startX: e.clientX,
          startY: e.clientY,
          camX: camRef.current.x,
          camY: camRef.current.y,
          lastX: e.clientX,
          lastY: e.clientY,
          lastTime: now,
          vx: 0,
          vy: 0,
          moved: false,
          pointerType: e.pointerType,
        }
      } else if (pointersRef.current.size === 2) {
        const pts = Array.from(pointersRef.current.values())
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
        const rect = containerRef.current?.getBoundingClientRect()
        pinchRef.current = {
          dist,
          lastMidX: (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0) - (rect?.width ?? 0) / 2,
          lastMidY: (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0) - (rect?.height ?? 0) / 2,
        }
        dragRef.current = null
      }
    },
    [stopCameraMotion]
  )

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const existing = pointersRef.current.get(e.pointerId)
      if (existing) {
        existing.x = e.clientX
        existing.y = e.clientY
      }

      if (pointersRef.current.size === 2 && pinchRef.current) {
        const pts = Array.from(pointersRef.current.values())
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
        const rect = containerRef.current?.getBoundingClientRect()
        const curMidX = (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0) - (rect?.width ?? 0) / 2
        const curMidY = (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0) - (rect?.height ?? 0) / 2

        if (pinchRef.current.dist > 8 && dist > 8) {
          const prevZoom = camRef.current.zoom
          const factor = dist / pinchRef.current.dist
          const nextZoom = clamp(prevZoom * factor, MIN_ZOOM, MAX_ZOOM)
          const ratio = nextZoom / prevZoom
          camRef.current = {
            x: curMidX - (pinchRef.current.lastMidX - camRef.current.x) * ratio,
            y: curMidY - (pinchRef.current.lastMidY - camRef.current.y) * ratio,
            zoom: nextZoom,
          }
          pinchRef.current.dist = dist
          pinchRef.current.lastMidX = curMidX
          pinchRef.current.lastMidY = curMidY
          markInteracting()
          scheduleZoomSync(nextZoom)
          scheduleDrawRef.current()
        }
        return
      }

      if (pointersRef.current.size === 1 && dragRef.current) {
        const dx = e.clientX - dragRef.current.startX
        const dy = e.clientY - dragRef.current.startY
        const hitThreshold = e.pointerType === 'touch' ? 10 : 5
        if (Math.hypot(dx, dy) > hitThreshold) {
          dragRef.current.moved = true
          markInteracting()
        }

        const now = performance.now()
        const dt = Math.max(8, now - dragRef.current.lastTime)
        const instVx = (e.clientX - dragRef.current.lastX) / dt
        const instVy = (e.clientY - dragRef.current.lastY) / dt
        dragRef.current.vx = dragRef.current.vx * 0.55 + instVx * 0.45
        dragRef.current.vy = dragRef.current.vy * 0.55 + instVy * 0.45
        dragRef.current.lastX = e.clientX
        dragRef.current.lastY = e.clientY
        dragRef.current.lastTime = now

        camRef.current.x = dragRef.current.camX + dx
        camRef.current.y = dragRef.current.camY + dy
        scheduleDrawRef.current()
        return
      }

      if (e.pointerType === 'mouse') {
        const hit = pickNode(e.clientX, e.clientY, 'mouse')
        const nextId = hit ? hit.id : null
        if (hoveredRef.current !== nextId) {
          hoveredRef.current = nextId
          setHoveredNodeId(nextId)
          if (canvasRef.current) canvasRef.current.style.cursor = nextId ? 'pointer' : 'grab'
          scheduleDrawRef.current()
        }
      }
    },
    [pickNode, scheduleZoomSync, markInteracting]
  )

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const prevDrag = dragRef.current
      const wasClick = prevDrag && !prevDrag.moved && pointersRef.current.size === 1 && !pinchRef.current
      const wasSingleTouchPan = prevDrag && prevDrag.moved && pointersRef.current.size === 1

      pointersRef.current.delete(e.pointerId)

      if (pointersRef.current.size === 1) {
        const remaining = Array.from(pointersRef.current.values())[0]
        pinchRef.current = null
        dragRef.current = {
          startX: remaining.x,
          startY: remaining.y,
          camX: camRef.current.x,
          camY: camRef.current.y,
          lastX: remaining.x,
          lastY: remaining.y,
          lastTime: performance.now(),
          vx: 0,
          vy: 0,
          moved: true,
          pointerType: remaining.type,
        }
        scheduleZoomSync(camRef.current.zoom, true)
        return
      }

      if (pointersRef.current.size === 0) {
        pinchRef.current = null
        dragRef.current = null
        scheduleZoomSync(camRef.current.zoom, true)
      }

      if (wasClick) {
        const hit = pickNode(e.clientX, e.clientY, prevDrag.pointerType)
        const now = performance.now()
        // Double-tap empty space zooms in gently
        if (
          !hit &&
          prevDrag.pointerType === 'touch' &&
          now - lastTapRef.current.time < 300 &&
          Math.hypot(e.clientX - lastTapRef.current.x, e.clientY - lastTapRef.current.y) < 36
        ) {
          lastTapRef.current = { time: 0, x: 0, y: 0 }
          const nextZoom = clamp(camRef.current.zoom * 1.45, MIN_ZOOM, MAX_ZOOM)
          const ratio = nextZoom / camRef.current.zoom
          camRef.current = { x: camRef.current.x * ratio, y: camRef.current.y * ratio, zoom: nextZoom }
          scheduleZoomSync(nextZoom, true)
          scheduleDrawRef.current()
          return
        }
        lastTapRef.current = { time: now, x: e.clientX, y: e.clientY }

        if (!hit) {
          setSelection(null)
        } else if (hit.kind === 'book' && hit.bookId) {
          setSelection({ type: 'book', id: hit.bookId })
        } else {
          setSelection({ type: 'narrator', id: hit.id })
        }
        return
      }

      // Smooth inertial glide after swipe
      if (wasSingleTouchPan && prevDrag && Math.hypot(prevDrag.vx, prevDrag.vy) > 0.14) {
        let vx = clamp(prevDrag.vx * 16, -28, 28)
        let vy = clamp(prevDrag.vy * 16, -28, 28)
        const step = () => {
          vx *= 0.91
          vy *= 0.91
          if (Math.hypot(vx, vy) < 0.35) {
            inertiaRafRef.current = 0
            isInteractingRef.current = false
            scheduleDrawRef.current()
            return
          }
          isInteractingRef.current = true
          camRef.current.x += vx
          camRef.current.y += vy
          scheduleDrawRef.current()
          inertiaRafRef.current = window.requestAnimationFrame(step)
        }
        inertiaRafRef.current = window.requestAnimationFrame(step)
      }
    },
    [pickNode, scheduleZoomSync, markInteracting]
  )

  const handleWheel = useCallback((e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault()
    stopCameraMotion()
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    const mx = e.clientX - rect.left - rect.width / 2
    const my = e.clientY - rect.top - rect.height / 2
    const factor = e.deltaY < 0 ? 1.15 : 0.87
    const prevZoom = camRef.current.zoom
    const nextZoom = clamp(prevZoom * factor, MIN_ZOOM, MAX_ZOOM)
    const ratio = nextZoom / prevZoom
    camRef.current = {
      x: mx - (mx - camRef.current.x) * ratio,
      y: my - (my - camRef.current.y) * ratio,
      zoom: nextZoom,
    }
    markInteracting()
    scheduleZoomSync(nextZoom)
    scheduleDrawRef.current()
  }, [stopCameraMotion, scheduleZoomSync, markInteracting])

  const zoomStep = useCallback(
    (factor: number) => {
      stopCameraMotion()
      const nextZoom = clamp(camRef.current.zoom * factor, MIN_ZOOM, MAX_ZOOM)
      const ratio = nextZoom / camRef.current.zoom
      camRef.current = {
        x: camRef.current.x * ratio,
        y: camRef.current.y * ratio,
        zoom: nextZoom,
      }
      scheduleZoomSync(nextZoom, true)
      scheduleDrawRef.current()
    },
    [stopCameraMotion, scheduleZoomSync]
  )

  // Selected entities
  const selectedNarrator: NetworkNarrator | null =
    selection?.type === 'narrator' ? net.narratorsById.get(selection.id) ?? null : null
  const selectedBook: HadithBookMeta | null =
    selection?.type === 'book' ? net.booksById.get(selection.id) ?? null : null
  const selectedHadith: NetworkHadith | null =
    selection?.type === 'hadith' ? net.hadithsById.get(selection.id) ?? null : null

  const localPanelMatches = useMemo(() => {
    if (selectedNarrator) {
      return getLocalSampleHadiths(
        net,
        { type: 'narrator', id: selectedNarrator.id },
        {
          bookFilter: panelBookFilter,
          collectionScope,
          query: panelQuery,
          limit: panelVisibleLimit,
        }
      )
    }
    if (selectedBook) {
      return getLocalSampleHadiths(
        net,
        { type: 'book', id: selectedBook.id },
        { query: panelQuery, limit: panelVisibleLimit }
      )
    }
    return { totalSamples: 0, items: [] as RealNetworkHadith[] }
  }, [net, selectedNarrator, selectedBook, panelBookFilter, collectionScope, panelQuery, panelVisibleLimit])

  const totalNineBooksReal = useMemo(
    () => net.stats.totalRealHadiths || HADITH_BOOK_SOURCES.reduce((sum, b) => sum + b.approxCount, 0),
    [net.stats.totalRealHadiths]
  )

  const handleScopeChange = (nextScope: BookCollectionScope) => {
    setCollectionScope(nextScope)
    if (activeBookFilter !== 'all' && !matchesCollectionScope(activeBookFilter, nextScope)) {
      setActiveBookFilter('all')
    }
    if (panelBookFilter !== 'all' && !matchesCollectionScope(panelBookFilter, nextScope)) {
      setPanelBookFilter('all')
    }
    setPanelVisibleLimit(12)
  }

  const dockBooks = useMemo(
    () => net.books.filter((b) => matchesCollectionScope(b.id, collectionScope)),
    [net.books, collectionScope]
  )

  const handleCopyRealHadith = (entry: RealNetworkHadith) => {
    const src = HADITH_BOOK_SOURCE_MAP[entry.b]
    const key = `real-${entry.b}-${entry.n}`
    void navigator.clipboard
      .writeText(`${entry.t}\n[${src.arabicName} · ${entry.c ? `${entry.c} · ` : ''}حديث رقم ${entry.n}]`)
      .then(() => {
        setCopiedId(key)
        onNotify?.('نُسخ نص الحديث وتخريجه بنجاح', 'success')
        window.setTimeout(() => setCopiedId(null), 1600)
      })
  }

  const handleCopyHadith = (h: NetworkHadith) => {
    void navigator.clipboard.writeText(`${h.matn}\n(${h.sourceSummary})`).then(() => {
      setCopiedId(h.id)
      onNotify?.('نُسخ متن الحديث وتخريجه بنجاح', 'success')
      window.setTimeout(() => setCopiedId(null), 1600)
    })
  }

  const openInExplorer = (bookId: HadithBookId, query = '') => {
    setIsExpanded(false)
    setExplorerSeed({ bookId, query })
    setActiveTab('explorer')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // =========================================================================
  const focusNarratorFromSubView = (narratorId: string) => {
    setActiveTab('map')
    setSelection({ type: 'narrator', id: narratorId })
    window.setTimeout(() => focusNodeCamera(narratorId, 0.92), 180)
  }

  // Reusable sub-navigation pill for secondary tabs
  const renderSecondaryTabs = (current: ActiveTab) => (
    <div
      className="inline-flex items-center p-1 rounded-2xl self-start sm:self-auto overflow-x-auto max-w-full no-scrollbar"
      style={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-strong)' }}
    >
      {(
        [
          { id: 'map', label: 'الكوكبة الحية', icon: Compass },
          { id: 'explorer', label: 'المستكشف', icon: BookOpen },
          { id: 'geo', label: 'خريطة الرحلات', icon: MapPin },
          { id: 'timeline', label: 'الخط الزمني', icon: Clock },
        ] as const
      ).map((tab) => {
        const Icon = tab.icon
        const active = current === tab.id
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all shrink-0"
            style={{
              backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
              color: active ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
            }}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{tab.label}</span>
          </button>
        )
      })}
    </div>
  )

  // TAB 3: Historic Imams Journeys & Geographic Narrators Map
  if (activeTab === 'geo') {
    return (
      <div className="w-full max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-5 pb-nav-safe space-y-4 animate-fade-in-up">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h1 className="font-reading text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
            خريطة رحلات الأئمة وتوزيع الرواة
          </h1>
          {renderSecondaryTabs('geo')}
        </div>
        <ImamsGeoMapView onSelectNarrator={focusNarratorFromSubView} />
      </div>
    )
  }

  // TAB 4: Interactive Narrators Timeline (1 AH - 300 AH)
  if (activeTab === 'timeline') {
    return (
      <div className="w-full max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-5 pb-nav-safe space-y-4 animate-fade-in-up">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h1 className="font-reading text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
            الخط الزمني للرواة ({fmt('1')} – {fmt('300')} هـ)
          </h1>
          {renderSecondaryTabs('timeline')}
        </div>
        <NarratorTimelineView onSelectNarrator={focusNarratorFromSubView} onNotify={onNotify} />
      </div>
    )
  }

  // TAB 2: Full Real Nine Books Hadith Explorer (spacious standard container)
  // =========================================================================
  if (activeTab === 'explorer') {
    return (
      <div className="w-full max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-5 pb-nav-safe space-y-4 animate-fade-in-up">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium mb-1.5"
              style={{
                backgroundColor: 'var(--accent-primary-soft)',
                color: 'var(--accent-primary-text)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>مستكشف الكتب التسعة الكامل</span>
            </div>
            <h1 className="font-reading text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
              تصفح {fmtNum(totalNineBooksReal)} حديثاً مُسنداً
            </h1>
          </div>

          {renderSecondaryTabs('explorer')}
        </div>

        <HadithExplorerPanel
          initialBookId={explorerSeed.bookId}
          initialQuery={explorerSeed.query}
          initialCollectionScope={collectionScope}
          onOpenStudio={onOpenStudio}
          onOpenAi={onOpenAi}
          onNotify={onNotify}
          onBookLoaded={(bookId, totalCount) => {
            setLoadedCounts((prev) => ({ ...prev, [bookId]: totalCount }))
          }}
          onOpenMethodology={() => setMethodologyOpen(true)}
          onSelectNarrator={focusNarratorFromSubView}
        />

        <NetworkMethodologyModal
          open={methodologyOpen}
          totalHadiths={totalNineBooksReal}
          totalNarrators={net.stats.totalNarrators}
          totalPaths={net.stats.totalPaths}
          onClose={() => setMethodologyOpen(false)}
        />
      </div>
    )
  }

  // =========================================================================
  // TAB 1: Full-Screen Living Deep-Space Hadith Constellation
  // =========================================================================
  return (
    <div
      className={
        isExpanded
          ? 'fixed inset-0 z-[80] w-screen h-dvh flex flex-col overflow-hidden bg-[#0B122B]'
          : 'relative w-full h-[calc(100dvh-58px)] md:h-[calc(100dvh-62px)] overflow-hidden bg-[#0B122B]'
      }
    >
      <div ref={containerRef} className="relative w-full h-full overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => {
            hoveredRef.current = null
            setHoveredNodeId(null)
            scheduleDrawRef.current()
          }}
          onWheel={handleWheel}
          onDoubleClick={() => zoomStep(1.38)}
          className="block w-full h-full touch-none select-none cursor-grab active:cursor-grabbing"
          style={{ touchAction: 'none', WebkitUserSelect: 'none' }}
        />

        {/* ============================================================
            Top-Right Floating Minimal Cosmic HUD (Title, Tabs & Search)
           ============================================================ */}
        <div className="pointer-events-none absolute top-3 right-3 sm:top-4 sm:right-4 z-10 flex flex-col items-start gap-2 max-w-[calc(100%-130px)] sm:max-w-md">
          {/* Compact View Pill + Stats */}
          <div
            className="pointer-events-auto inline-flex items-center gap-1 p-1 rounded-2xl"
            style={{
              backgroundColor: 'rgba(6, 10, 22, 0.72)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              border: '1px solid rgba(148, 163, 184, 0.18)',
              boxShadow: '0 10px 28px -12px rgba(0, 0, 0, 0.85)',
            }}
          >
            <button
              type="button"
              onClick={() => setActiveTab('map')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer transition-all"
              style={{
                background: 'linear-gradient(135deg, rgba(212, 175, 55, 0.28), rgba(56, 189, 248, 0.18))',
                color: '#F7DC88',
                boxShadow: 'inset 0 0 0 1px rgba(242, 201, 76, 0.42)',
              }}
            >
              <Network className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">كوكبة الأسانيد</span>
              <span className="xs:hidden">الكوكبة</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('explorer')}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold cursor-pointer transition-all hover:text-white"
              style={{ color: 'rgba(226, 232, 240, 0.78)' }}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">المستكشف</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('geo')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold cursor-pointer transition-all hover:text-white"
              style={{ color: 'rgba(226, 232, 240, 0.78)' }}
              title="خريطة رحلات الأئمة وتوزيع الرواة"
            >
              <MapPin className="w-3.5 h-3.5 text-[#34D399]" />
              <span className="hidden md:inline">الرحلات</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('timeline')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold cursor-pointer transition-all hover:text-white"
              style={{ color: 'rgba(226, 232, 240, 0.78)' }}
              title="الخط الزمني للرواة (1–300 هـ)"
            >
              <Clock className="w-3.5 h-3.5 text-[#A78BFA]" />
              <span className="hidden md:inline">الزمني</span>
            </button>
            <button
              type="button"
              onClick={() => setIndexOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer transition-all hover:text-white"
              style={{ color: 'rgba(226, 232, 240, 0.78)' }}
              title="فهرس الأسانيد المشروحة"
            >
              <ListFilter className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span className="hidden sm:inline">الأسانيد ({net.hadiths.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setMethodologyOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer transition-all hover:text-white"
              style={{ color: 'rgba(247, 220, 136, 0.9)' }}
              title="المنهجية والمصادر العلمية"
              aria-label="المنهجية والمصادر"
            >
              <Scale className="w-3.5 h-3.5 text-[#F2C94C]" />
              <span className="hidden sm:inline">المنهجية</span>
            </button>
          </div>

          {/* Sleek Translucent Search Box */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 w-full">
            <div
              className="flex items-center rounded-xl px-3 h-9 w-[220px] sm:w-[270px]"
              style={{
                backgroundColor: 'rgba(6, 10, 22, 0.74)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                border: '1px solid rgba(148, 163, 184, 0.18)',
              }}
            >
              <Search className="w-3.5 h-3.5 shrink-0 ml-2 text-[#D4AF37]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث عن راوٍ أو حديث..."
                className="flex-1 bg-transparent text-[11.5px] outline-none min-w-0 text-slate-100 placeholder:text-slate-400/80"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="p-0.5 cursor-pointer text-slate-400 hover:text-white"
                  aria-label="مسح البحث"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {selection && (
              <button
                type="button"
                onClick={() => setSelection(null)}
                className="inline-flex items-center gap-1 px-2.5 h-9 rounded-xl text-[11px] font-semibold cursor-pointer hover:brightness-110"
                style={{
                  backgroundColor: 'rgba(212, 175, 55, 0.18)',
                  color: '#F7DC88',
                  border: '1px solid rgba(242, 201, 76, 0.44)',
                  backdropFilter: 'blur(14px)',
                }}
              >
                <X className="w-3.5 h-3.5" />
                <span>إلغاء التحديد</span>
              </button>
            )}
          </div>

          {/* Quick Jump Pills when searching */}
          {matchedNarrators.length > 0 && matchedNarrators.length <= 6 && (
            <div className="pointer-events-auto flex items-center gap-1 flex-wrap">
              {matchedNarrators.slice(0, 4).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    setSelection({ type: 'narrator', id: n.id })
                    focusNodeCamera(n.id, 0.95)
                  }}
                  className="px-2.5 py-1 rounded-full text-[10.5px] font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'rgba(13, 22, 42, 0.88)',
                    color: '#F7DC88',
                    border: '1px solid rgba(242, 201, 76, 0.42)',
                  }}
                >
                  تركيز: {n.shortName}
                </button>
              ))}
            </div>
          )}

          {/* Subtle Celestial Telemetry Badge (desktop only) */}
          <div
            className="hidden lg:inline-flex items-center gap-2.5 px-3 py-1 rounded-full text-[10.5px] text-slate-300/80"
            style={{
              backgroundColor: 'rgba(6, 10, 22, 0.56)',
              border: '1px solid rgba(148, 163, 184, 0.12)',
            }}
          >
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" />
              {net.stats.totalNarrators} راوٍ
            </span>
            <span className="opacity-30">•</span>
            <span>{net.stats.totalPaths.toLocaleString('en-US')} مسار إسناد</span>
            <span className="opacity-30">•</span>
            <span>{totalNineBooksReal.toLocaleString('en-US')} مروية في الكتب التسعة</span>
          </div>
        </div>

        {/* ============================================================
            Top-Left Floating Controls (Zoom / Reset / Density / Fullscreen)
           ============================================================ */}
        <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-10 flex flex-col sm:flex-row items-end sm:items-center gap-1.5">
          {/* Density Toggle */}
          <div
            className="hidden sm:inline-flex items-center p-0.5 rounded-xl"
            style={{
              backgroundColor: 'rgba(6, 10, 22, 0.72)',
              backdropFilter: 'blur(16px)',
              border: '1px solid rgba(148, 163, 184, 0.18)',
            }}
          >
            <button
              type="button"
              onClick={() => setViewMode('advanced')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10.5px] font-semibold cursor-pointer"
              style={{
                backgroundColor: viewMode === 'advanced' ? 'rgba(212, 175, 55, 0.22)' : 'transparent',
                color: viewMode === 'advanced' ? '#F7DC88' : 'rgba(203, 213, 225, 0.72)',
              }}
            >
              <Layers className="w-3 h-3" />
              <span>كامل</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('simple')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10.5px] font-semibold cursor-pointer"
              style={{
                backgroundColor: viewMode === 'simple' ? 'rgba(212, 175, 55, 0.22)' : 'transparent',
                color: viewMode === 'simple' ? '#F7DC88' : 'rgba(203, 213, 225, 0.72)',
              }}
            >
              <Sparkles className="w-3 h-3" />
              <span>مبسّط</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <div
              className="inline-flex items-center rounded-xl overflow-hidden"
              style={{
                backgroundColor: 'rgba(6, 10, 22, 0.72)',
                backdropFilter: 'blur(16px)',
                border: '1px solid rgba(148, 163, 184, 0.18)',
              }}
            >
              <button
                type="button"
                onClick={() => zoomStep(1.25)}
                className="p-2 min-h-[36px] min-w-[34px] flex items-center justify-center cursor-pointer text-slate-200 hover:text-white"
                aria-label="تكبير"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <span className="hidden sm:inline px-1.5 text-[10.5px] font-semibold tabular-nums text-slate-400">
                {zoomDisplay}%
              </span>
              <button
                type="button"
                onClick={() => zoomStep(0.8)}
                className="p-2 min-h-[36px] min-w-[34px] flex items-center justify-center cursor-pointer text-slate-200 hover:text-white"
                aria-label="تصغير"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => fitCamera(true)}
              title="إعادة ضبط المشهد"
              aria-label="إعادة ضبط المشهد"
              className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl cursor-pointer text-slate-200 hover:text-white"
              style={{
                backgroundColor: 'rgba(6, 10, 22, 0.72)',
                backdropFilter: 'blur(16px)',
                border: '1px solid rgba(148, 163, 184, 0.18)',
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setIsExpanded((v) => !v)}
              title={isExpanded ? 'إنهاء ملء الشاشة' : 'ملء الشاشة بالكامل'}
              aria-label={isExpanded ? 'إنهاء ملء الشاشة' : 'ملء الشاشة بالكامل'}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[36px] rounded-xl text-[11px] font-semibold cursor-pointer hover:brightness-125"
              style={{
                backgroundColor: isExpanded ? 'rgba(212, 175, 55, 0.22)' : 'rgba(6, 10, 22, 0.72)',
                color: isExpanded ? '#F7DC88' : '#E2E8F0',
                backdropFilter: 'blur(16px)',
                border: isExpanded
                  ? '1px solid rgba(242, 201, 76, 0.5)'
                  : '1px solid rgba(148, 163, 184, 0.18)',
              }}
            >
              {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isExpanded ? 'إغلاق' : 'ملء الشاشة'}</span>
            </button>
          </div>
        </div>

        {/* ============================================================
            Bottom Floating Book Filter Dock (above mobile bottom nav!)
           ============================================================ */}
        <div
          className={`absolute z-10 flex flex-col gap-1.5 pointer-events-none ${
            isExpanded
              ? 'inset-x-3 bottom-4 md:inset-x-auto md:right-4 md:bottom-4'
              : 'inset-x-2.5 bottom-[calc(5.3rem+env(safe-area-inset-bottom,0px))] md:inset-x-auto md:right-4 md:bottom-4'
          }`}
        >
          {!selection && (
            <div className="md:hidden self-center px-3 py-1 rounded-full text-[10px] text-slate-300/90 pointer-events-none"
              style={{
                backgroundColor: 'rgba(6, 10, 22, 0.68)',
                backdropFilter: 'blur(12px)',
                border: '1px solid rgba(148, 163, 184, 0.14)',
              }}
            >
              اسحب للتجوال · قرّب بإصبعين · اضغط على أي راوٍ لعرض مروياته
            </div>
          )}

          {/* Smart Scholarly Collection Filter: All Nine Books vs Sahihayn Only vs Sunan & Masanid */}
          <div
            className="pointer-events-auto flex items-center gap-1 overflow-x-auto no-scrollbar p-1 rounded-2xl max-w-full w-fit"
            style={{
              backgroundColor: 'rgba(6, 10, 22, 0.78)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              border: '1px solid rgba(242, 201, 76, 0.22)',
              boxShadow: '0 10px 26px -14px rgba(0, 0, 0, 0.9)',
            }}
            role="group"
            aria-label="تصفية الكتب حسب الدرجة المنهجية"
          >
            {COLLECTION_SCOPE_OPTIONS.map((opt) => {
              const active = collectionScope === opt.id
              const isSahih = opt.id === 'sahihayn'
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleScopeChange(opt.id)}
                  title={opt.description}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[10.5px] font-bold shrink-0 cursor-pointer transition-all"
                  style={{
                    backgroundColor: active
                      ? isSahih
                        ? 'rgba(52, 211, 153, 0.22)'
                        : 'rgba(212, 175, 55, 0.22)'
                      : 'transparent',
                    color: active
                      ? isSahih
                        ? '#6EE7B7'
                        : '#F7DC88'
                      : 'rgba(203, 213, 225, 0.76)',
                    boxShadow: active
                      ? isSahih
                        ? 'inset 0 0 0 1px rgba(52, 211, 153, 0.45)'
                        : 'inset 0 0 0 1px rgba(242, 201, 76, 0.42)'
                      : 'none',
                  }}
                >
                  {isSahih && <ShieldCheck className="w-3 h-3 shrink-0" />}
                  {opt.id === 'sunan' && <AlertCircle className="w-3 h-3 shrink-0 opacity-80" />}
                  <span className="hidden sm:inline">{opt.label}</span>
                  <span className="sm:hidden">{opt.shortLabel}</span>
                </button>
              )
            })}
          </div>

          <div
            className="pointer-events-auto flex items-center gap-1 overflow-x-auto no-scrollbar p-1.5 rounded-2xl max-w-full"
            style={{
              backgroundColor: 'rgba(6, 10, 22, 0.72)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              border: '1px solid rgba(148, 163, 184, 0.18)',
              boxShadow: '0 12px 32px -14px rgba(0, 0, 0, 0.9)',
            }}
          >
            <button
              type="button"
              onClick={() => {
                setActiveBookFilter('all')
                setActiveChapterFilter('all')
                setActiveTheme('all')
              }}
              className="px-2.5 py-1 rounded-xl text-[10.5px] font-semibold shrink-0 cursor-pointer transition-all"
              style={{
                backgroundColor:
                  activeBookFilter === 'all' && activeTheme === 'all'
                    ? 'rgba(212, 175, 55, 0.22)'
                    : 'transparent',
                color:
                  activeBookFilter === 'all' && activeTheme === 'all'
                    ? '#F7DC88'
                    : 'rgba(203, 213, 225, 0.78)',
              }}
            >
              الكل
            </button>
            {dockBooks.map((book) => {
              const active = activeBookFilter === book.id
              return (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => {
                    const nextBook = active ? 'all' : book.id
                    setActiveBookFilter(nextBook)
                    setActiveChapterFilter('all')
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10.5px] font-semibold shrink-0 cursor-pointer transition-all hover:text-white"
                  style={{
                    backgroundColor: active ? `${book.color}2E` : 'transparent',
                    color: active ? book.color : 'rgba(226, 232, 240, 0.8)',
                    boxShadow: active ? `inset 0 0 0 1px ${book.color}` : 'none',
                  }}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{
                      backgroundColor: book.color,
                      boxShadow: `0 0 8px ${book.color}`,
                    }}
                  />
                  <span>{book.shortName}</span>
                </button>
              )
            })}
          </div>

          {/* Chapter/Bab filter when a specific Imam/book is selected */}
          {activeBookFilter !== 'all' && chapterOptions.length > 0 && (
            <div
              className="pointer-events-auto flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded-2xl w-fit max-w-full"
              style={{
                backgroundColor: 'rgba(6, 10, 22, 0.84)',
                backdropFilter: 'blur(16px)',
                border: '1px solid rgba(242, 201, 76, 0.28)',
              }}
            >
              <span className="text-[10.5px] font-bold text-[#F7DC88] shrink-0">الباب/الكتاب:</span>
              <select
                value={activeChapterFilter}
                onChange={(e) => setActiveChapterFilter(e.target.value)}
                className="bg-transparent text-[11px] font-semibold text-slate-100 outline-none cursor-pointer max-w-[210px] sm:max-w-[260px]"
              >
                <option value="all" className="bg-[#070B14] text-slate-100">
                  جميع الأبواب ({fmt(chapterOptions.length)})
                </option>
                {chapterOptions.map((ch) => (
                  <option key={ch.chapter} value={ch.chapter} className="bg-[#070B14] text-slate-100">
                    {ch.chapter} ({fmt(ch.count)})
                  </option>
                ))}
              </select>
              {activeChapterFilter !== 'all' && chapterNarratorCounts && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#34D399]/18 text-[#6EE7B7] font-semibold tabular-nums">
                  {fmt(chapterNarratorCounts.size)} راوٍ في الباب
                </span>
              )}
            </div>
          )}

          {/* Color Mode Toggle & Adaptive Color Legend */}
          <div
            className="pointer-events-auto hidden md:flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 rounded-xl text-[10px] text-slate-300/85 w-fit"
            style={{
              backgroundColor: 'rgba(6, 10, 22, 0.68)',
              backdropFilter: 'blur(12px)',
              border: '1px solid rgba(148, 163, 184, 0.14)',
            }}
          >
            <div className="inline-flex items-center p-0.5 rounded-lg bg-white/5 border border-white/10 ml-1">
              <button
                type="button"
                onClick={() => setColorMode('layer')}
                className="px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer"
                style={{
                  backgroundColor: colorMode === 'layer' ? 'rgba(212, 175, 55, 0.25)' : 'transparent',
                  color: colorMode === 'layer' ? '#F7DC88' : '#94A3B8',
                }}
              >
                حسب الطبقة
              </button>
              <button
                type="button"
                onClick={() => setColorMode('grade')}
                className="px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer"
                style={{
                  backgroundColor: colorMode === 'grade' ? 'rgba(56, 189, 248, 0.25)' : 'transparent',
                  color: colorMode === 'grade' ? '#7DD3FC' : '#94A3B8',
                }}
              >
                حسب الدرجة
              </button>
            </div>
            {colorMode === 'layer'
              ? net.layers.map((l) => (
                  <span key={l.layer} className="inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: l.color, boxShadow: `0 0 6px ${l.color}` }} />
                    <span>{l.shortLabel}</span>
                  </span>
                ))
              : NARRATOR_GRADES.map((g) => (
                  <span key={g.key} className="inline-flex items-center gap-1" title={g.description}>
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: g.color, boxShadow: `0 0 6px ${g.color}` }} />
                    <span>{g.shortLabel}</span>
                  </span>
                ))}
          </div>
        </div>

        {/* ============================================================
            Selected Narrator / Book / Hadith Frosted Cosmic Drawer
           ============================================================ */}
        {(selectedNarrator || selectedBook || selectedHadith) && (
          <aside
            className={`absolute z-20 rounded-2xl overflow-y-auto p-4 space-y-3.5 animate-slide-up text-slate-100 ${
              isExpanded
                ? 'inset-x-2.5 bottom-3 max-h-[62%] md:inset-x-auto md:bottom-4 md:top-16 md:left-4 md:w-[395px] md:max-h-none'
                : 'inset-x-2.5 bottom-[calc(5.3rem+env(safe-area-inset-bottom,0px))] max-h-[58%] md:inset-x-auto md:bottom-4 md:top-16 md:left-4 md:w-[395px] md:max-h-none'
            }`}
            style={{
              backgroundColor: 'rgba(7, 12, 26, 0.88)',
              backdropFilter: 'blur(22px) saturate(140%)',
              WebkitBackdropFilter: 'blur(22px) saturate(140%)',
              border: '1px solid rgba(242, 201, 76, 0.3)',
              boxShadow: '0 24px 60px -16px rgba(0, 0, 0, 0.92)',
            }}
          >
            <div
              className="flex items-start justify-between gap-2 pb-2.5 border-b"
              style={{ borderColor: 'rgba(148, 163, 184, 0.16)' }}
            >
              <div className="min-w-0">
                {selectedNarrator && (
                  <>
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span
                        className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full"
                        style={{
                          backgroundColor: `${net.layers[selectedNarrator.layer]?.color ?? '#D4AF37'}26`,
                          color: net.layers[selectedNarrator.layer]?.color ?? '#D4AF37',
                        }}
                      >
                        {net.layers[selectedNarrator.layer]?.label ?? `طبقة ${selectedNarrator.layer}`}
                      </span>
                      {selectedNarrator.narrationCount > 0 && (
                        <span
                          className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full tabular-nums"
                          style={{ backgroundColor: 'rgba(212, 175, 55, 0.18)', color: '#F7DC88' }}
                        >
                          {getNarratorCountForScope(selectedNarrator, collectionScope).toLocaleString('en-US')}{' '}
                          {collectionScope === 'sahihayn'
                            ? 'مروية في الصحيحين'
                            : collectionScope === 'sunan'
                              ? 'مروية في السنن والمسانيد'
                              : 'مروية مستخرجة'}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold leading-snug text-white">
                      {selectedNarrator.name}
                    </h3>
                    <p className="text-[11px] mt-0.5 text-slate-400">
                      {selectedNarrator.era}
                      {selectedNarrator.city ? ` · ${selectedNarrator.city}` : ''}
                    </p>
                  </>
                )}
                {selectedBook && (
                  <>
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span
                        className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: `${selectedBook.color}28`, color: selectedBook.color }}
                      >
                        بوابة من الكتب التسعة · {selectedBook.deathYear}
                      </span>
                      <span
                        className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full"
                        style={{
                          backgroundColor: isSahihaynBook(selectedBook.id)
                            ? 'rgba(52, 211, 153, 0.16)'
                            : 'rgba(148, 163, 184, 0.16)',
                          color: isSahihaynBook(selectedBook.id) ? '#6EE7B7' : '#CBD5E1',
                          border: isSahihaynBook(selectedBook.id)
                            ? '1px solid rgba(52, 211, 153, 0.34)'
                            : '1px solid rgba(148, 163, 184, 0.28)',
                        }}
                      >
                        {isSahihaynBook(selectedBook.id) ? (
                          <>
                            <ShieldCheck className="w-3 h-3" />
                            <span>من الصحيحين · صحيح</span>
                          </>
                        ) : (
                          <>
                            <AlertCircle className="w-3 h-3 opacity-80" />
                            <span>من السنن والمسانيد</span>
                          </>
                        )}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold leading-snug text-white">
                      {selectedBook.name}
                    </h3>
                    <p className="text-[11px] mt-0.5 text-slate-400">{selectedBook.author}</p>
                  </>
                )}
                {selectedHadith && (
                  <>
                    <span
                      className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full mb-1"
                      style={{
                        backgroundColor: selectedHadith.books.some(isSahihaynBook)
                          ? 'rgba(52, 211, 153, 0.16)'
                          : 'rgba(148, 163, 184, 0.16)',
                        color: selectedHadith.books.some(isSahihaynBook) ? '#6EE7B7' : '#CBD5E1',
                        border: selectedHadith.books.some(isSahihaynBook)
                          ? '1px solid rgba(52, 211, 153, 0.34)'
                          : '1px solid rgba(148, 163, 184, 0.28)',
                      }}
                    >
                      {selectedHadith.books.some(isSahihaynBook)
                        ? `${selectedHadith.ruling} · من الصحيحين`
                        : 'حديث مُسند — يُراجع حكمه'}
                    </span>
                    <h3 className="text-sm font-bold leading-snug text-white">
                      {selectedHadith.title}
                    </h3>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelection(null)}
                className="p-1.5 rounded-lg shrink-0 cursor-pointer bg-white/5 text-slate-400 hover:text-white"
                aria-label="إغلاق البطاقة"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedNarrator && (
              <div className="space-y-2.5 text-xs">
                <div className="rounded-xl p-2.5 text-[11px] bg-white/[0.04] text-slate-300 border border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong className="text-[#F7DC88]">درجة التوثيق:</strong>{' '}
                    <span style={{ color: classifyNarratorGrade(selectedNarrator).color }}>
                      {selectedNarrator.reliability}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setReportErrorTarget({
                        kind: 'narrator',
                        id: selectedNarrator.id,
                        title: selectedNarrator.name,
                        source: selectedNarrator.era,
                        excerpt: selectedNarrator.bio,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold cursor-pointer bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25"
                  >
                    <Flag className="w-3 h-3" />
                    <span>أبلغ عن خطأ</span>
                  </button>
                </div>

                {activeChapterFilter !== 'all' && chapterNarratorCounts && (
                  <div className="rounded-xl px-3 py-1.5 text-[10.5px] bg-[#34D399]/12 border border-[#34D399]/28 text-[#6EE7B7] font-semibold">
                    مواضع ذكره في «{activeChapterFilter}»: {fmt(chapterNarratorCounts.get(selectedNarrator.id) ?? 0)}
                  </div>
                )}

                <p className="leading-relaxed text-[11.5px] text-slate-300">
                  {selectedNarrator.bio}
                </p>

                {/* Book mention distribution bars */}
                {selectedNarrator.bookCounts && Object.keys(selectedNarrator.bookCounts).length > 0 && (
                  <div className="rounded-xl p-2.5 bg-white/[0.03] border border-white/[0.06] space-y-1.5">
                    <div className="text-[10px] font-bold text-slate-300">
                      مواضع ذكره عبر الكتب التسعة ({fmtNum(selectedNarrator.narrationCount)} إجمالاً)
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {HADITH_BOOK_SOURCES.filter((b) => (selectedNarrator.bookCounts?.[b.id] ?? 0) > 0).map((b) => (
                        <div
                          key={b.id}
                          className="rounded-lg px-2 py-1 text-[9.5px] flex items-center justify-between gap-1 bg-black/30"
                        >
                          <span className="truncate" style={{ color: b.color }}>{b.shortName}</span>
                          <span className="tabular-nums font-bold text-slate-200">
                            {fmt(selectedNarrator.bookCounts?.[b.id] ?? 0)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {(selectedNarrator.teachers?.length ?? 0) > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10.5px] font-bold text-slate-200">روى عن (شيوخه):</div>
                    <div className="flex flex-wrap gap-1">
                      {selectedNarrator.teachers!.slice(0, 12).map((tid) => {
                        const t = net.narratorsById.get(tid)
                        if (!t) return null
                        return (
                          <button
                            key={tid}
                            type="button"
                            onClick={() => {
                              setSelection({ type: 'narrator', id: tid })
                              focusNodeCamera(tid, 0.9)
                            }}
                            className="px-2 py-0.5 rounded-lg text-[10.5px] font-medium cursor-pointer bg-white/[0.07] text-slate-100 border border-white/10 hover:border-[#F7DC88]/60"
                          >
                            {t.shortName}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {(selectedNarrator.students?.length ?? 0) > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10.5px] font-bold text-slate-200">روى عنه (تلاميذه):</div>
                    <div className="flex flex-wrap gap-1">
                      {selectedNarrator.students!.slice(0, 12).map((sid) => {
                        const s = net.narratorsById.get(sid)
                        if (!s) return null
                        return (
                          <button
                            key={sid}
                            type="button"
                            onClick={() => {
                              setSelection({ type: 'narrator', id: sid })
                              focusNodeCamera(sid, 0.9)
                            }}
                            className="px-2 py-0.5 rounded-lg text-[10.5px] font-medium cursor-pointer bg-[#3BA385]/18 text-[#6EE7B7] border border-[#3BA385]/35 hover:brightness-125"
                          >
                            {s.shortName}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {selectedBook && (
              <div className="space-y-2">
                <p className="leading-relaxed text-[11.5px] text-slate-300">
                  {selectedBook.description}
                </p>
                <div
                  className="rounded-xl px-3 py-2 text-[10.5px] leading-relaxed flex items-start gap-1.5"
                  style={{
                    backgroundColor: isSahihaynBook(selectedBook.id)
                      ? 'rgba(52, 211, 153, 0.08)'
                      : 'rgba(148, 163, 184, 0.09)',
                    color: isSahihaynBook(selectedBook.id) ? '#6EE7B7' : '#CBD5E1',
                    border: isSahihaynBook(selectedBook.id)
                      ? '1px solid rgba(52, 211, 153, 0.24)'
                      : '1px solid rgba(148, 163, 184, 0.22)',
                  }}
                >
                  {isSahihaynBook(selectedBook.id) ? (
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-80" />
                  )}
                  <span>{isSahihaynBook(selectedBook.id) ? SAHIHAYN_METHOD_NOTE : SUNAN_REVIEW_NOTE}</span>
                </div>
              </div>
            )}

            {(selectedNarrator || selectedBook) && (
              <div className="space-y-2.5 pt-2.5 border-t border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11.5px] font-bold flex items-center gap-1.5 text-white">
                    <BookOpen className="w-3.5 h-3.5 text-[#F2C94C]" />
                    <span>مروياته في الكتب التسعة</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const targetBook: HadithBookId =
                        selectedBook?.id ?? (panelBookFilter !== 'all' ? panelBookFilter : 'bukhari')
                      const seedQ =
                        selectedNarrator && selectedNarrator.id !== 'prophet'
                          ? selectedNarrator.shortName
                          : ''
                      openInExplorer(targetBook, seedQ)
                    }}
                    className="text-[10.5px] font-semibold inline-flex items-center gap-0.5 cursor-pointer hover:underline text-[#F7DC88]"
                  >
                    <span>المستكشف</span>
                    <ArrowUpLeft className="w-3 h-3" />
                  </button>
                </div>

                {selectedNarrator && (
                  <div className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar">
                    <button
                      type="button"
                      onClick={() => {
                        setPanelBookFilter('all')
                        setPanelVisibleLimit(12)
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold shrink-0 cursor-pointer"
                      style={{
                        backgroundColor: panelBookFilter === 'all' ? 'rgba(212, 175, 55, 0.2)' : 'rgba(255,255,255,0.05)',
                        color: panelBookFilter === 'all' ? '#F7DC88' : '#94A3B8',
                      }}
                    >
                      <span>{collectionScope === 'sahihayn' ? 'الصحيحان' : collectionScope === 'sunan' ? 'السنن والمسانيد' : 'الكل'}</span>
                      <span className="tabular-nums opacity-80">
                        ({getNarratorCountForScope(selectedNarrator, collectionScope).toLocaleString('en-US')})
                      </span>
                    </button>
                    {HADITH_BOOK_SOURCES.filter((b) => matchesCollectionScope(b.id, collectionScope)).map((b) => {
                      const bookRealCount = selectedNarrator.bookCounts?.[b.id] ?? 0
                      if (bookRealCount === 0 && panelBookFilter !== b.id) return null
                      const active = panelBookFilter === b.id
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            setPanelBookFilter(active ? 'all' : b.id)
                            setPanelVisibleLimit(12)
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold shrink-0 cursor-pointer"
                          style={{
                            backgroundColor: active ? `${b.color}2A` : 'rgba(255,255,255,0.05)',
                            color: active ? b.color : '#CBD5E1',
                            boxShadow: active ? `inset 0 0 0 1px ${b.color}` : 'none',
                          }}
                        >
                          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: b.color }} />
                          <span>{b.shortName}</span>
                          <span className="tabular-nums opacity-85">{bookRealCount.toLocaleString('en-US')}</span>
                        </button>
                      )
                    })}
                  </div>
                )}

                {selectedBook && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold"
                      style={{ backgroundColor: `${selectedBook.color}26`, color: selectedBook.color }}
                    >
                      {(selectedBook.realCount ?? 0).toLocaleString('en-US')} حديث مُسند
                    </span>
                    {selectedBook.chapterCount && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/5 text-slate-300">
                        {selectedBook.chapterCount} كتاباً / باباً
                      </span>
                    )}
                  </div>
                )}

                <div className="flex items-center rounded-xl px-2.5 h-9 bg-black/35 border border-white/10">
                  <Search className="w-3.5 h-3.5 shrink-0 ml-1.5 text-slate-400" />
                  <input
                    type="text"
                    value={panelQuery}
                    onChange={(e) => {
                      setPanelQuery(e.target.value)
                      setPanelVisibleLimit(12)
                    }}
                    placeholder="ابحث داخل العينة أو برقم الحديث..."
                    className="flex-1 bg-transparent text-[11px] outline-none min-w-0 text-slate-100 placeholder:text-slate-500"
                  />
                  {panelQuery && (
                    <button
                      type="button"
                      onClick={() => setPanelQuery('')}
                      className="p-0.5 cursor-pointer text-slate-400 hover:text-white"
                      aria-label="مسح"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="text-[10.5px] flex items-center justify-between text-slate-400">
                  <span>
                    المعروض:{' '}
                    <strong className="text-[#F7DC88]">
                      {localPanelMatches.items.length.toLocaleString('en-US')}
                    </strong>{' '}
                    من {localPanelMatches.totalSamples.toLocaleString('en-US')} أسانيد مستخرجة
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#34D399]">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>فوري محلي</span>
                  </span>
                </div>

                {localPanelMatches.items.length === 0 ? (
                  <p className="text-[11px] py-3 text-center text-slate-400">
                    لا توجد عينات مطابقة — جرّب مسح البحث أو تغيير نطاق التصفية.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {localPanelMatches.items.map((entry) => {
                      const src = HADITH_BOOK_SOURCE_MAP[entry.b]
                      const copyKey = `real-${entry.b}-${entry.n}`
                      const status = classifyHadithStatus(entry.b, entry.t, entry.g)
                      return (
                        <article
                          key={copyKey}
                          className="rounded-xl p-3 space-y-2 bg-white/[0.035] border border-white/[0.07]"
                        >
                          <div className="flex items-center justify-between gap-1.5 flex-wrap">
                            <span
                              className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                              style={{ backgroundColor: `${src.color}26`, color: src.color }}
                            >
                              {src.shortName} · #{entry.n}
                            </span>
                            <span
                              className="inline-flex items-center gap-1 text-[9.5px] font-semibold px-2 py-0.5 rounded-full"
                              style={{
                                backgroundColor: status.cosmicBadge.bg,
                                color: status.cosmicBadge.fg,
                                border: `1px solid ${status.cosmicBadge.border}`,
                              }}
                            >
                              {status.tier === 'sahihayn' ? (
                                <ShieldCheck className="w-2.5 h-2.5 shrink-0" />
                              ) : status.tier === 'sunan_ungraded' ? (
                                <AlertCircle className="w-2.5 h-2.5 shrink-0 opacity-80" />
                              ) : null}
                              <span>{status.badgeLabel}</span>
                            </span>
                          </div>
                          {entry.c && (
                            <div className="text-[9.5px] truncate text-slate-400" title={entry.c}>
                              {entry.c}
                            </div>
                          )}
                          <p className="font-reading text-[14px] leading-[1.85] text-right select-text text-slate-100">
                            {entry.t}
                          </p>
                          {status.needsReviewNote && status.reviewNote && (
                            <p className="text-[10px] leading-relaxed px-2.5 py-1.5 rounded-lg bg-slate-500/10 border border-slate-400/20 text-slate-300/90 flex items-start gap-1.5">
                              <AlertCircle className="w-3 h-3 shrink-0 mt-0.5 text-slate-400" />
                              <span>{status.reviewNote}</span>
                            </p>
                          )}
                          <div className="flex flex-wrap gap-1 pt-1">
                            <button
                              type="button"
                              onClick={() => handleCopyRealHadith(entry)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer bg-white/[0.08] text-slate-100 hover:bg-white/[0.14]"
                            >
                              {copiedId === copyKey ? (
                                <Check className="w-3 h-3 text-[#34D399]" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>{copiedId === copyKey ? 'نُسخ' : 'نسخ'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenStudio({
                                  quote: entry.t.length > 380 ? `${entry.t.slice(0, 377)}…` : entry.t,
                                  bookTitle: `${src.arabicName} · حديث ${entry.n}`,
                                  author: selectedNarrator?.shortName ?? src.author,
                                  badgeLabel: status.badgeLabel,
                                  accent: 'gold',
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer bg-[#D4AF37]/18 text-[#F7DC88] hover:bg-[#D4AF37]/28"
                            >
                              <Sparkles className="w-3 h-3" />
                              <span>بطاقة</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setIsnadModalTarget({
                                  bookId: entry.b,
                                  num: entry.n,
                                  chapter: entry.c,
                                  text: entry.t,
                                  grade: entry.g,
                                  narratorIds: entry.r,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer bg-sky-500/18 text-sky-300 hover:bg-sky-500/28"
                            >
                              <GitBranch className="w-3 h-3" />
                              <span>شجرة السند</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setReportErrorTarget({
                                  kind: 'hadith',
                                  id: `${entry.b}-${entry.n}`,
                                  title: `${src.arabicName} · حديث ${fmt(entry.n)}`,
                                  source: entry.c || src.arabicName,
                                  excerpt: entry.t.slice(0, 180),
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                            >
                              <Flag className="w-3 h-3" />
                              <span>أبلغ عن خطأ</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenAi({
                                  contextText: `${entry.t}\n(${src.arabicName} · حديث رقم ${entry.n})`,
                                  contextTitle: `${src.shortName} #${entry.n}`,
                                  autoPrompt: 'explain',
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer bg-[#3BA385]/18 text-[#6EE7B7] hover:bg-[#3BA385]/28"
                            >
                              <Bot className="w-3 h-3" />
                              <span>المُعين</span>
                            </button>
                          </div>
                        </article>
                      )
                    })}

                    {localPanelMatches.totalSamples > localPanelMatches.items.length && (
                      <button
                        type="button"
                        onClick={() => setPanelVisibleLimit((l) => l + 12)}
                        className="w-full py-2 rounded-xl text-[11px] font-semibold cursor-pointer bg-[#D4AF37]/18 text-[#F7DC88] border border-[#D4AF37]/38"
                      >
                        عرض المزيد ({(localPanelMatches.totalSamples - localPanelMatches.items.length).toLocaleString('en-US')} متبقٍ)
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {selectedHadith && (
              <div className="space-y-3 text-xs">
                <p className="font-reading text-base leading-[1.9] p-3 rounded-xl bg-white/[0.04] text-slate-50 border border-white/10">
                  {selectedHadith.matn}
                </p>

                <div className="flex flex-wrap gap-1.5">
                  {selectedHadith.books.map((bId) => {
                    const b = net.booksById.get(bId)
                    if (!b) return null
                    return (
                      <button
                        key={bId}
                        type="button"
                        onClick={() => setSelection({ type: 'book', id: bId })}
                        className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold cursor-pointer"
                        style={{
                          backgroundColor: `${b.color}28`,
                          color: b.color,
                          border: `1px solid ${b.color}66`,
                        }}
                      >
                        {b.shortName}
                      </button>
                    )
                  })}
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-white">سلسلة الإسناد:</div>
                  <div className="flex flex-wrap items-center gap-1">
                    {(selectedHadith.chains[0] ?? []).map((nid, idx, arr) => {
                      const n = net.narratorsById.get(nid)
                      if (!n) return null
                      return (
                        <React.Fragment key={nid}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelection({ type: 'narrator', id: nid })
                              focusNodeCamera(nid, 0.9)
                            }}
                            className="px-2 py-1 rounded-lg text-[10.5px] font-medium cursor-pointer hover:brightness-125"
                            style={{
                              backgroundColor: `${net.layers[n.layer]?.color ?? '#D4AF37'}26`,
                              color: net.layers[n.layer]?.color ?? '#F1F5F9',
                            }}
                          >
                            {n.shortName}
                          </button>
                          {idx < arr.length - 1 && <span className="text-[10px] text-slate-500">←</span>}
                        </React.Fragment>
                      )
                    })}
                  </div>
                </div>

                <p className="text-[11.5px] leading-relaxed text-slate-300">
                  <strong className="text-[#F7DC88]">المعنى:</strong> {selectedHadith.explanation}
                </p>
                <p className="text-[11.5px] leading-relaxed text-slate-300">
                  <strong className="text-[#6EE7B7]">الفائدة العملية:</strong>{' '}
                  {selectedHadith.practicalBenefit}
                </p>

                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => handleCopyHadith(selectedHadith)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer bg-white/10 text-white"
                  >
                    {copiedId === selectedHadith.id ? (
                      <Check className="w-3.5 h-3.5 text-[#34D399]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === selectedHadith.id ? 'نُسخ' : 'نسخ'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenStudio({
                        quote: selectedHadith.matn,
                        bookTitle: selectedHadith.sourceSummary,
                        author: selectedHadith.title,
                        badgeLabel: selectedHadith.books.some(isSahihaynBook)
                          ? `${selectedHadith.ruling} · من الصحيحين`
                          : 'حديث مُسند — يُراجع حكمه',
                        accent: 'gold',
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer bg-[#D4AF37]/20 text-[#F7DC88]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>بطاقة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenAi({
                        contextText: `${selectedHadith.title}\n${selectedHadith.matn}\n(${selectedHadith.sourceSummary})`,
                        contextTitle: selectedHadith.title,
                        autoPrompt: 'explain',
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer bg-[#3BA385]/20 text-[#6EE7B7]"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    <span>المُعين</span>
                  </button>
                </div>
              </div>
            )}
          </aside>
        )}

        {/* ============================================================
            Curated Annotated Isnads Slide-over Index Drawer
           ============================================================ */}
        {indexOpen && (
          <div
            className="absolute inset-0 z-30 bg-black/60 flex justify-start"
            onClick={() => setIndexOpen(false)}
          >
            <div
              className="w-full max-w-md h-full overflow-y-auto p-4 sm:p-5 space-y-4 animate-slide-up text-slate-100"
              style={{
                backgroundColor: 'rgba(6, 11, 24, 0.94)',
                backdropFilter: 'blur(22px)',
                borderLeft: '1px solid rgba(148, 163, 184, 0.18)',
                paddingBottom: 'calc(5rem + env(safe-area-inset-bottom, 0px))',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                <div>
                  <h2 className="font-reading text-xl font-bold text-white">
                    أسانيد مختارة موثّقة بالشروح
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    اختر حديثاً ليضيء مسار إسناده عبر الطبقات والكتب
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIndexOpen(false)}
                  className="p-2 rounded-xl bg-white/5 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="إغلاق الفهرس"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveTheme('all')}
                  className="px-2.5 py-1 rounded-full text-[10.5px] font-semibold cursor-pointer"
                  style={{
                    backgroundColor: activeTheme === 'all' ? 'rgba(212, 175, 55, 0.22)' : 'rgba(255,255,255,0.06)',
                    color: activeTheme === 'all' ? '#F7DC88' : '#CBD5E1',
                  }}
                >
                  الكل ({net.hadiths.length})
                </button>
                {net.themes.map((t) => {
                  const active = activeTheme === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTheme(active ? 'all' : t.id)}
                      className="px-2.5 py-1 rounded-full text-[10.5px] font-medium cursor-pointer"
                      style={{
                        backgroundColor: active ? `${t.color}2A` : 'rgba(255,255,255,0.05)',
                        color: active ? t.color : '#94A3B8',
                      }}
                    >
                      {t.shortLabel}
                    </button>
                  )
                })}
              </div>

              <div className="space-y-2">
                {filteredHadiths.map((h) => {
                  const comp = net.narratorsById.get(h.companionId)
                  const active = selection?.type === 'hadith' && selection.id === h.id
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => {
                        setSelection({ type: 'hadith', id: h.id })
                        setIndexOpen(false)
                        const compNode = layout.nodeMap.get(h.companionId)
                        if (compNode) flyToWorld(compNode.x * 0.55, compNode.y * 0.55, 0.58, 520)
                      }}
                      className="w-full rounded-xl p-3 text-right cursor-pointer transition-all space-y-1.5"
                      style={{
                        backgroundColor: active ? 'rgba(212, 175, 55, 0.16)' : 'rgba(255,255,255,0.04)',
                        border: active ? '1px solid rgba(242, 201, 76, 0.5)' : '1px solid rgba(255,255,255,0.07)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold truncate text-white">{h.title}</span>
                        <span className="text-[10px] shrink-0 text-[#F7DC88]">{comp?.shortName}</span>
                      </div>
                      <p className="text-[10.5px] line-clamp-1 text-slate-400">{h.sourceSummary}</p>
                      <div className="flex flex-wrap gap-1">
                        {h.books.map((bId) => {
                          const b = net.booksById.get(bId)
                          return b ? (
                            <span
                              key={bId}
                              className="text-[9.5px] px-1.5 py-0.5 rounded-full font-medium"
                              style={{ backgroundColor: `${b.color}26`, color: b.color }}
                            >
                              {b.shortName}
                            </span>
                          ) : null
                        })}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      <NetworkMethodologyModal
        open={methodologyOpen}
        totalHadiths={totalNineBooksReal}
        totalNarrators={net.stats.totalNarrators}
        totalPaths={net.stats.totalPaths}
        onClose={() => setMethodologyOpen(false)}
      />

      <HadithIsnadModal
        target={isnadModalTarget}
        onClose={() => setIsnadModalTarget(null)}
        onSelectNarrator={(nid) => {
          setSelection({ type: 'narrator', id: nid })
          focusNodeCamera(nid, 0.92)
        }}
        onReportError={(t) => setReportErrorTarget(t)}
      />

      <ReportErrorModal
        target={reportErrorTarget}
        onClose={() => setReportErrorTarget(null)}
        onNotify={onNotify}
      />
    </div>
  )
}

export default IsnadTreeView
