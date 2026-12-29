import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUpLeft,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Crown,
  Layers,
  Maximize2,
  Network,
  RotateCcw,
  Search,
  Sparkles,
  Users,
  Waypoints,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import {
  getLocalSampleHadiths,
  HADITH_NETWORK,
  type HadithThemeKey,
  type NetworkHadith,
  type NetworkNarrator,
  type RealNetworkHadith,
  type SixBookId,
  type SixBookMeta,
} from '../data/hadithNetworkLoader'
import {
  getCachedSixBookIds,
  SIX_BOOK_SOURCE_MAP,
  SIX_BOOK_SOURCES,
} from '../services/hadithApi'
import type { AiLaunchPayload, StudioLaunchPayload } from '../types'
import { arabicIncludes } from '../utils/arabicNormalize'
import { HadithExplorerPanel } from './HadithExplorerPanel'

interface IsnadTreeViewProps {
  onOpenStudio: (payload: StudioLaunchPayload) => void
  onOpenAi: (payload: AiLaunchPayload) => void
  initialHadithId?: string | null
  onClearInitialHadith?: () => void
  onNotify?: (message: string, tone?: 'success' | 'info' | 'error') => void
}

type ActiveTab = 'map' | 'explorer'

type Selection =
  | { type: 'narrator'; id: string }
  | { type: 'book'; id: SixBookId }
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
  /** Historical narration count (drives star radius & glow) */
  weight: number
  /** Count of curated network hadiths linked directly */
  linkedHadithsCount: number
  bookId?: SixBookId
  isHub: boolean
}

interface Palette {
  bgCenter: string
  bgOuter: string
  ringStroke: string
  ringLabelBg: string
  ringLabelInk: string
  starColor: string
  edgeDim: string
  labelInk: string
  labelBg: string
  isDark: boolean
}

function getCanvasPalette(theme: string): Palette {
  if (theme === 'sepia') {
    return {
      bgCenter: '#F6EEDF',
      bgOuter: '#E5D5B9',
      ringStroke: 'rgba(130, 88, 32, 0.22)',
      ringLabelBg: 'rgba(241, 231, 212, 0.92)',
      ringLabelInk: '#6E4A1B',
      starColor: 'rgba(153, 101, 35, 0.22)',
      edgeDim: 'rgba(110, 74, 27, 0.14)',
      labelInk: '#2B2118',
      labelBg: 'rgba(246, 238, 223, 0.88)',
      isDark: false,
    }
  }
  if (theme === 'ivory') {
    return {
      bgCenter: '#FFFFFF',
      bgOuter: '#EDEAE0',
      ringStroke: 'rgba(31, 110, 88, 0.2)',
      ringLabelBg: 'rgba(250, 248, 243, 0.94)',
      ringLabelInk: '#1F6E58',
      starColor: 'rgba(31, 110, 88, 0.16)',
      edgeDim: 'rgba(31, 110, 88, 0.13)',
      labelInk: '#1D1F22',
      labelBg: 'rgba(255, 255, 255, 0.9)',
      isDark: false,
    }
  }
  return {
    bgCenter: '#0C1324',
    bgOuter: '#04060D',
    ringStroke: 'rgba(212, 175, 55, 0.17)',
    ringLabelBg: 'rgba(7, 11, 20, 0.88)',
    ringLabelInk: 'rgba(229, 198, 99, 0.88)',
    starColor: 'rgba(226, 232, 248, 0.38)',
    edgeDim: 'rgba(148, 163, 184, 0.14)',
    labelInk: '#F2ECE1',
    labelBg: 'rgba(7, 11, 20, 0.85)',
    isDark: true,
  }
}

// Expanded cosmic coordinates to give 260+ narrators generous orbital breathing room
const WORLD_RADIUS = 840
const BOOK_RING_RADIUS = 910
const MIN_ZOOM = 0.22
const MAX_ZOOM = 3.6

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v))
}

// Deterministic dense cosmic background starfield (viewport-culled during render)
const WORLD_STARS = Array.from({ length: 240 }).map((_, i) => {
  const s1 = ((i * 9301 + 49297) % 233280) / 233280
  const s2 = ((i * 4517 + 12937) % 233280) / 233280
  const a = s1 * Math.PI * 2
  const r = 70 + Math.sqrt(s2) * (BOOK_RING_RADIUS * 1.45)
  return {
    x: Math.cos(a) * r,
    y: Math.sin(a) * r,
    r: i % 15 === 0 ? 2.1 : i % 5 === 0 ? 1.3 : 0.8,
    alpha: 0.2 + ((i * 37) % 65) / 100,
  }
})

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

  const [activeTab, setActiveTab] = useState<ActiveTab>('map')
  const [explorerSeed, setExplorerSeed] = useState<{ bookId: SixBookId; query: string }>({
    bookId: 'bukhari',
    query: '',
  })
  const [viewMode, setViewMode] = useState<'simple' | 'advanced'>('advanced')
  const [isExpanded, setIsExpanded] = useState(false)
  const [activeTheme, setActiveTheme] = useState<HadithThemeKey | 'all'>('all')
  const [activeBookFilter, setActiveBookFilter] = useState<SixBookId | 'all'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selection, setSelection] = useState<Selection>(null)
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [indexOpen, setIndexOpen] = useState(false)
  const [zoomDisplay, setZoomDisplay] = useState(100)
  const [themeMode, setThemeMode] = useState<string>(() =>
    typeof document !== 'undefined'
      ? document.documentElement.getAttribute('data-theme') || 'obsidian'
      : 'obsidian'
  )

  // Local indexed Six Books side panel filter state (instant, offline, zero network wait!)
  const [panelBookFilter, setPanelBookFilter] = useState<SixBookId | 'all'>('all')
  const [loadedCounts, setLoadedCounts] = useState<Partial<Record<SixBookId, number>>>(() => {
    const init: Partial<Record<SixBookId, number>> = {}
    for (const b of net.books) {
      if (b.realCount) init[b.id] = b.realCount
    }
    return init
  })
  const [panelQuery, setPanelQuery] = useState('')
  const [panelVisibleLimit, setPanelVisibleLimit] = useState(12)

  // Camera state stored in ref for 60fps Canvas panning & pinch-zooming
  const camRef = useRef({ x: 0, y: 0, zoom: 0.45 })
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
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
  } | null>(null)
  const pinchRef = useRef<{
    dist: number
    zoom: number
    lastMidX: number
    lastMidY: number
  } | null>(null)
  const inertiaRafRef = useRef<number>(0)
  const zoomSyncTimerRef = useRef<number | null>(null)
  const hoveredRef = useRef<string | null>(null)
  const scheduleDrawRef = useRef<() => void>(() => {})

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
    }, 120)
  }, [])

  const stopInertia = useCallback(() => {
    if (inertiaRafRef.current) {
      window.cancelAnimationFrame(inertiaRafRef.current)
      inertiaRafRef.current = 0
    }
  }, [])

  useEffect(() => {
    return () => {
      stopInertia()
      if (zoomSyncTimerRef.current !== null) window.clearTimeout(zoomSyncTimerRef.current)
    }
  }, [stopInertia])

  // Pre-warm IndexedDB cache check for explorer tab badge
  useEffect(() => {
    void getCachedSixBookIds()
  }, [])

  // Observe root theme changes
  useEffect(() => {
    const el = document.documentElement
    const obs = new MutationObserver(() => {
      setThemeMode(el.getAttribute('data-theme') || 'obsidian')
    })
    obs.observe(el, { attributes: true, attributeFilter: ['data-theme'] })
    return () => obs.disconnect()
  }, [])

  // Handle fullscreen body scroll lock and Escape key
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

  // Deep link support
  useEffect(() => {
    if (!initialHadithId) return
    if (net.hadithsById.has(initialHadithId)) {
      setActiveTab('map')
      setSelection({ type: 'hadith', id: initialHadithId })
    }
    onClearInitialHadith?.()
  }, [initialHadithId, net.hadithsById, onClearInitialHadith])

  // Reset side panel filter when selection changes
  useEffect(() => {
    setPanelBookFilter(selection?.type === 'book' ? selection.id : 'all')
    setPanelQuery('')
    setPanelVisibleLimit(12)
  }, [selection])

  // Deterministic dense concentric layout with mathematically proportional star sizes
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
        glowRadius: 112,
        layer: 0,
        color: '#F2C94C',
        hitRadius: 46,
        weight: prophet.narrationCount || net.stats.totalRealHadiths,
        linkedHadithsCount: net.stats.totalRealHadiths,
        isHub: true,
      }
      nodes.push(pNode)
      nodeMap.set(pNode.id, pNode)
    }

    // Concentric rings for Layers 1..6 (using slight radial jitter per node to prevent tight label overlap)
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

      // Sort by REAL narration count descending and interleave hubs evenly around the ring!
      const sorted = [...list].sort(
        (a, b) => (b.narrationCount ?? 0) - (a.narrationCount ?? 0)
      )

      // Spread top hubs evenly around the full 360° circle instead of clustering them together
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

        // Proportional star radius driven strictly by REAL count in the Six Books (sqrt scale)
        const nodeR =
          n.layer === 1
            ? clamp(4.6 + Math.sqrt(realCount) * 0.34, 5.0, 26.5)
            : clamp(3.8 + Math.sqrt(realCount) * 0.28, 4.0, 20.5)

        // Subtle dual-sub-band stagger on dense rings so stars breathe like a real galaxy
        const stagger = ringCount > 24 ? (idx % 2 === 0 ? -18 : 18) : ringCount > 16 ? (idx % 2 === 0 ? -10 : 10) : 0
        const rPos = baseRingR + stagger
        const isHub = (n.layer === 1 && realCount >= 350) || (n.layer >= 2 && realCount >= 450)
        const glowRadius =
          realCount >= 1000
            ? nodeR * 3.4
            : isHub
              ? nodeR * 2.8
              : realCount >= 120
                ? nodeR * 2.1
                : realCount >= 30
                  ? nodeR * 1.6
                  : 0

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
          color: layerColorMap.get(n.layer) ?? '#94A3B8',
          hitRadius: Math.max(nodeR + 8, 16),
          weight: realCount,
          linkedHadithsCount: linkedCount,
          isHub,
        }
        nodes.push(cNode)
        nodeMap.set(cNode.id, cNode)
      })
    }

    // Outer perimeter ring: Gateways of the Six Books
    const bookCount = net.books.length
    net.books.forEach((book, idx) => {
      const angle = -Math.PI / 2 + (idx / bookCount) * Math.PI * 2
      const src = SIX_BOOK_SOURCE_MAP[book.id]
      const realCount = book.realCount ?? loadedCounts[book.id] ?? src?.approxCount ?? 0
      const bNode: CanvasNode = {
        id: `book:${book.id}`,
        kind: 'book',
        label: book.shortName,
        fullName: book.name,
        x: Math.cos(angle) * BOOK_RING_RADIUS,
        y: Math.sin(angle) * BOOK_RING_RADIUS,
        angle,
        radius: clamp(28 + Math.sqrt(realCount) * 0.14, 32, 42),
        glowRadius: 88,
        layer: 7,
        color: book.color,
        hitRadius: 48,
        weight: realCount,
        linkedHadithsCount: realCount,
        bookId: book.id,
        isHub: true,
      }
      nodes.push(bNode)
      nodeMap.set(bNode.id, bNode)
    })

    return { nodes, nodeMap, ringRatios }
  }, [net, loadedCounts])

  // Precompute simple edge list with node references for blazing fast rendering
  const edgeRecords = useMemo(() => {
    const out: Array<{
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
      bookIds: SixBookId[]
    }> = []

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
        minX: Math.min(fromNode.x, toNode.x, cx) - 10,
        maxX: Math.max(fromNode.x, toNode.x, cx) + 10,
        minY: Math.min(fromNode.y, toNode.y, cy) - 10,
        maxY: Math.max(fromNode.y, toNode.y, cy) + 10,
        weight: e.weight,
        kind: e.kind,
        color,
        bookIds: e.bookIds,
      })
    }
    return out
  }, [net, layout.nodeMap])

  // Compute Simple Mode direct companion -> book arcs
  const simpleEdges = useMemo(() => {
    const map = new Map<
      string,
      { id: string; from: CanvasNode; to: CanvasNode; weight: number; color: string; bookId?: SixBookId }
    >()
    const prophetNode = layout.nodeMap.get('prophet')
    for (const n of net.narrators) {
      if (n.layer === 1 && prophetNode) {
        const cn = layout.nodeMap.get(n.id)
        if (!cn) continue
        const w = Math.max(1, Math.round((n.narrationCount ?? 100) / 300))
        map.set(`s:prophet->${n.id}`, {
          id: `s:prophet->${n.id}`,
          from: prophetNode,
          to: cn,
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
        else map.set(k2, { id: k2, from: compNode, to: bookNode, weight: 1, color: bookColor, bookId: bId })
      }
    }
    return Array.from(map.values())
  }, [net, layout.nodeMap])

  // Compute filtered hadiths (curated) & matching narrators
  const filteredHadiths = useMemo(() => {
    const q = searchQuery.trim()
    return net.hadiths.filter((h) => {
      if (activeTheme !== 'all' && h.themeId !== activeTheme) return false
      if (activeBookFilter !== 'all' && !h.books.includes(activeBookFilter)) return false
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
  }, [net, activeTheme, activeBookFilter, searchQuery])

  const matchedNarrators = useMemo(() => {
    const q = searchQuery.trim()
    if (q.length < 2) return []
    return net.narrators.filter(
      (n) => n.id !== 'prophet' && (arabicIncludes(n.name, q) || arabicIncludes(n.shortName, q))
    )
  }, [net, searchQuery])

  // Highlight state for hover / selection / filters
  const highlightState = useMemo(() => {
    const activeNodeIds = new Set<string>()
    const activeEdgeIds = new Set<string>()
    let hasFocus = false

    const focusHadith = (h: NetworkHadith) => {
      for (const chain of h.chains) {
        for (let i = 0; i < chain.length; i++) {
          activeNodeIds.add(chain[i])
          if (i < chain.length - 1) activeEdgeIds.add(`isnad:${chain[i]}->${chain[i + 1]}`)
        }
        const last = chain[chain.length - 1]
        if (last) {
          for (const bId of h.books) {
            activeNodeIds.add(`book:${bId}`)
            activeEdgeIds.add(`book:${last}->${bId}`)
          }
        }
      }
    }

    if (selection?.type === 'hadith') {
      const h = net.hadithsById.get(selection.id)
      if (h) {
        hasFocus = true
        focusHadith(h)
      }
    } else if (selection?.type === 'narrator') {
      hasFocus = true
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
      hasFocus = true
      activeNodeIds.add(`book:${selection.id}`)
      for (const e of edgeRecords) {
        if (e.to.id === `book:${selection.id}` || e.bookIds.includes(selection.id)) {
          activeEdgeIds.add(e.id)
          activeNodeIds.add(e.from.id)
          activeNodeIds.add(e.to.id)
        }
      }
    } else if (hoveredNodeId) {
      hasFocus = true
      activeNodeIds.add(hoveredNodeId)
      for (const e of edgeRecords) {
        if (e.from.id === hoveredNodeId || e.to.id === hoveredNodeId) {
          activeEdgeIds.add(e.id)
          activeNodeIds.add(e.from.id)
          activeNodeIds.add(e.to.id)
        }
      }
    } else if (activeTheme !== 'all' || activeBookFilter !== 'all' || searchQuery.trim().length > 0) {
      hasFocus = true
      for (const h of filteredHadiths) focusHadith(h)
      for (const n of matchedNarrators) activeNodeIds.add(n.id)
      if (activeBookFilter !== 'all') {
        activeNodeIds.add(`book:${activeBookFilter}`)
        for (const e of edgeRecords) {
          if (e.to.id === `book:${activeBookFilter}` || e.bookIds.includes(activeBookFilter)) {
            activeEdgeIds.add(e.id)
            activeNodeIds.add(e.from.id)
          }
        }
      }
    }

    return { hasFocus, activeNodeIds, activeEdgeIds }
  }, [
    selection,
    hoveredNodeId,
    activeTheme,
    activeBookFilter,
    searchQuery,
    filteredHadiths,
    matchedNarrators,
    edgeRecords,
    net,
  ])

  const fitCamera = useCallback(() => {
    const container = containerRef.current
    if (!container) return
    const w = Math.max(280, container.clientWidth)
    const h = Math.max(280, container.clientHeight)
    const minSide = Math.min(w, h)
    const targetSpan = BOOK_RING_RADIUS * 2.26
    const zoom = clamp(minSide / targetSpan, MIN_ZOOM, 1.2)
    camRef.current = { x: 0, y: 0, zoom }
    setZoomDisplay(Math.round(zoom * 100))
    scheduleDrawRef.current()
  }, [])

  const focusNodeCamera = useCallback(
    (nodeId: string, minZoom = 0.78) => {
      const node = layout.nodeMap.get(nodeId)
      if (!node) return
      const nextZoom = Math.max(camRef.current.zoom, minZoom)
      camRef.current = {
        x: -node.x * nextZoom,
        y: -node.y * nextZoom,
        zoom: clamp(nextZoom, MIN_ZOOM, MAX_ZOOM),
      }
      setZoomDisplay(Math.round(camRef.current.zoom * 100))
      scheduleDrawRef.current()
    },
    [layout.nodeMap]
  )

  useEffect(() => {
    if (activeTab !== 'map') return
    const t = window.setTimeout(fitCamera, 45)
    return () => window.clearTimeout(t)
  }, [fitCamera, isExpanded, activeTab])

  // =========================================================================
  // 60 FPS On-Demand Canvas Engine with Strict Viewport Culling (ZERO idle RAF)
  // =========================================================================
  useEffect(() => {
    if (activeTab !== 'map') return
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const palette = getCanvasPalette(themeMode)
    let disposed = false
    let pendingRaf = 0

    const drawFrame = () => {
      pendingRaf = 0
      if (disposed) return

      const rect = container.getBoundingClientRect()
      const w = Math.max(240, Math.round(rect.width))
      const h = Math.max(240, Math.round(rect.height))
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const cam = camRef.current
      const { hasFocus, activeNodeIds, activeEdgeIds } = highlightState

      // Compute world-space viewport bounds for Viewport Culling
      const halfW = w / 2
      const halfH = h / 2
      const pad = 90 / cam.zoom
      const vMinX = (-halfW - cam.x) / cam.zoom - pad
      const vMaxX = (halfW - cam.x) / cam.zoom + pad
      const vMinY = (-halfH - cam.y) / cam.zoom - pad
      const vMaxY = (halfH - cam.y) / cam.zoom + pad

      // 1) Celestial Radial Background
      const bgGrad = ctx.createRadialGradient(
        halfW + cam.x * 0.12,
        halfH + cam.y * 0.12,
        16,
        halfW,
        halfH,
        Math.max(w, h) * 0.72
      )
      bgGrad.addColorStop(0, palette.bgCenter)
      bgGrad.addColorStop(1, palette.bgOuter)
      ctx.fillStyle = bgGrad
      ctx.fillRect(0, 0, w, h)

      ctx.save()
      ctx.translate(halfW + cam.x, halfH + cam.y)
      ctx.scale(cam.zoom, cam.zoom)

      // 2) Background Starfield (Viewport Culled)
      ctx.fillStyle = palette.starColor
      for (let i = 0; i < WORLD_STARS.length; i++) {
        const st = WORLD_STARS[i]
        if (st.x < vMinX || st.x > vMaxX || st.y < vMinY || st.y > vMaxY) continue
        ctx.globalAlpha = st.alpha
        ctx.beginPath()
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1

      // 3) Concentric Orbit Rings
      const invZoom = 1 / Math.max(cam.zoom, 0.5)
      for (const layerMeta of net.layers) {
        if (layerMeta.layer === 0) continue
        const isSimpleDim = viewMode === 'simple' && layerMeta.layer >= 2 && layerMeta.layer <= 6
        const r = WORLD_RADIUS * (layout.ringRatios[layerMeta.layer] ?? layerMeta.radiusRatio)

        ctx.beginPath()
        ctx.arc(0, 0, r, 0, Math.PI * 2)
        ctx.strokeStyle = isSimpleDim
          ? palette.isDark
            ? 'rgba(148, 163, 184, 0.05)'
            : 'rgba(100, 100, 100, 0.06)'
          : palette.ringStroke
        ctx.lineWidth = layerMeta.layer === 1 ? 1.5 * invZoom : 0.9 * invZoom
        if (layerMeta.layer % 2 === 0) ctx.setLineDash([6 * invZoom, 8 * invZoom])
        ctx.stroke()
        ctx.setLineDash([])

        // Ring Arabic label at top arc (viewport culled)
        if ((!isSimpleDim || layerMeta.layer === 1) && -r >= vMinY && -r <= vMaxY) {
          ctx.save()
          const fs = clamp(11.5 / Math.max(cam.zoom, 0.62), 10, 18)
          ctx.font = `600 ${fs.toFixed(1)}px "IBM Plex Sans Arabic", sans-serif`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          const labelY = -r
          const txt = layerMeta.shortLabel
          const tw = ctx.measureText(txt).width + 14
          const th = fs * 1.55
          ctx.fillStyle = palette.ringLabelBg
          ctx.beginPath()
          ctx.roundRect(-tw / 2, labelY - th / 2, tw, th, th / 2)
          ctx.fill()
          ctx.fillStyle = layerMeta.layer === 1 ? layerMeta.color : palette.ringLabelInk
          ctx.fillText(txt, 0, labelY)
          ctx.restore()
        }
      }

      // Outer Six Books Perimeter Ring
      ctx.beginPath()
      ctx.arc(0, 0, BOOK_RING_RADIUS, 0, Math.PI * 2)
      ctx.strokeStyle = palette.isDark ? 'rgba(242, 201, 76, 0.34)' : 'rgba(153, 101, 35, 0.32)'
      ctx.lineWidth = 2.2 * invZoom
      ctx.stroke()

      // 4) Edges (Viewport Culled & batched without slow shadowBlur!)
      if (viewMode === 'simple') {
        for (let i = 0; i < simpleEdges.length; i++) {
          const e = simpleEdges[i]
          if (
            Math.max(e.from.x, e.to.x) < vMinX ||
            Math.min(e.from.x, e.to.x) > vMaxX ||
            Math.max(e.from.y, e.to.y) < vMinY ||
            Math.min(e.from.y, e.to.y) > vMaxY
          ) {
            continue
          }
          const isActive = hasFocus && activeNodeIds.has(e.from.id) && activeNodeIds.has(e.to.id)
          const mx = (e.from.x + e.to.x) / 2
          const my = (e.from.y + e.to.y) / 2
          const dx = e.to.x - e.from.x
          const dy = e.to.y - e.from.y
          const bend = e.bookId ? 0.14 : 0.08
          ctx.beginPath()
          ctx.moveTo(e.from.x, e.from.y)
          ctx.quadraticCurveTo(mx - dy * bend, my + dx * bend, e.to.x, e.to.y)
          if (hasFocus) {
            ctx.strokeStyle = isActive ? e.color : palette.edgeDim
            ctx.globalAlpha = isActive ? 0.85 : 0.14
            ctx.lineWidth = (isActive ? clamp(1.4 + Math.sqrt(e.weight) * 0.7, 1.6, 3.6) : 0.8) * invZoom
          } else {
            ctx.strokeStyle = e.color
            ctx.globalAlpha = e.bookId ? 0.2 : 0.24
            ctx.lineWidth = clamp(0.65 + Math.sqrt(e.weight) * 0.25, 0.7, 1.9) * invZoom
          }
          ctx.stroke()
        }
        ctx.globalAlpha = 1
      } else {
        // Draw inactive edges first in subtle opacity (skipping ultra-faint weight=1..2 edges when zoomed out for blazing 60fps!)
        const activeBatch: typeof edgeRecords = []
        const idleMinWeight = cam.zoom < 0.55 ? 8 : cam.zoom < 0.9 ? 4 : 1
        for (let i = 0; i < edgeRecords.length; i++) {
          const e = edgeRecords[i]
          if (e.maxX < vMinX || e.minX > vMaxX || e.maxY < vMinY || e.minY > vMaxY) continue
          const isActive = hasFocus && activeEdgeIds.has(e.id)
          if (isActive) {
            activeBatch.push(e)
            continue
          }
          if (!hasFocus && e.kind === 'isnad' && e.weight < idleMinWeight) continue
          if (hasFocus && e.kind === 'isnad' && e.weight < 6) continue
          ctx.beginPath()
          ctx.moveTo(e.from.x, e.from.y)
          ctx.quadraticCurveTo(e.cx, e.cy, e.to.x, e.to.y)
          ctx.strokeStyle = hasFocus ? palette.edgeDim : e.color
          const weightAlpha = clamp(0.08 + Math.log10(e.weight + 1) * 0.08, 0.09, 0.28)
          ctx.globalAlpha = hasFocus ? 0.06 : e.kind === 'book' ? 0.13 : weightAlpha
          ctx.lineWidth = (hasFocus ? 0.55 : clamp(0.5 + Math.log10(e.weight + 1) * 0.45, 0.55, 1.85)) * invZoom
          ctx.stroke()
        }

        // Draw highlighted/active edges crisp and luminous on top
        for (let i = 0; i < activeBatch.length; i++) {
          const e = activeBatch[i]
          ctx.beginPath()
          ctx.moveTo(e.from.x, e.from.y)
          ctx.quadraticCurveTo(e.cx, e.cy, e.to.x, e.to.y)
          ctx.strokeStyle = e.color
          ctx.globalAlpha = clamp(0.55 + Math.log10(e.weight + 1) * 0.18, 0.6, 0.96)
          ctx.lineWidth = clamp(1.2 + Math.log10(e.weight + 1) * 1.15, 1.35, 4.2) * invZoom
          ctx.stroke()
        }
        ctx.globalAlpha = 1
      }

      // 5) Draw Proportional Cosmic Star Nodes (Viewport Culled!)
      for (let i = 0; i < layout.nodes.length; i++) {
        const node = layout.nodes[i]
        const bound = Math.max(node.glowRadius, node.radius + 40)
        if (
          node.x + bound < vMinX ||
          node.x - bound > vMaxX ||
          node.y + bound < vMinY ||
          node.y - bound > vMaxY
        ) {
          continue
        }

        const isIntermediate = node.kind === 'narrator' && node.layer >= 2 && node.layer <= 6
        const isNodeActive = !hasFocus || activeNodeIds.has(node.id)
        const isSelected =
          (selection?.type === 'narrator' && selection.id === node.id) ||
          (selection?.type === 'book' && `book:${selection.id}` === node.id)
        const isHovered = hoveredRef.current === node.id

        if (viewMode === 'simple' && isIntermediate && !isNodeActive && !isHovered && !isSelected) {
          continue
        }

        ctx.globalAlpha = isNodeActive || isHovered || isSelected ? 1 : 0.16

        if (node.kind === 'prophet') {
          const halo = ctx.createRadialGradient(0, 0, 14, 0, 0, node.glowRadius)
          halo.addColorStop(0, 'rgba(242, 201, 76, 0.58)')
          halo.addColorStop(0.4, 'rgba(242, 201, 76, 0.18)')
          halo.addColorStop(1, 'rgba(242, 201, 76, 0)')
          ctx.fillStyle = halo
          ctx.beginPath()
          ctx.arc(0, 0, node.glowRadius, 0, Math.PI * 2)
          ctx.fill()

          ctx.beginPath()
          ctx.arc(0, 0, node.radius + 8, 0, Math.PI * 2)
          ctx.strokeStyle = 'rgba(242, 201, 76, 0.55)'
          ctx.lineWidth = 1.8 * invZoom
          ctx.stroke()

          const coreGrad = ctx.createRadialGradient(-9, -9, 4, 0, 0, node.radius)
          coreGrad.addColorStop(0, '#FFF8D6')
          coreGrad.addColorStop(0.55, '#E6B83A')
          coreGrad.addColorStop(1, '#9E7312')
          ctx.fillStyle = coreGrad
          ctx.beginPath()
          ctx.arc(0, 0, node.radius, 0, Math.PI * 2)
          ctx.fill()

          ctx.fillStyle = '#0B0F1A'
          ctx.font = '700 15px "Amiri", serif'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText('النبي ﷺ', 0, 1)
          continue
        }

        if (node.kind === 'book') {
          const r = node.radius + (isHovered || isSelected ? 5 : 0)
          if (isNodeActive || isHovered || isSelected) {
            const bg = ctx.createRadialGradient(node.x, node.y, r * 0.35, node.x, node.y, r * 2.15)
            bg.addColorStop(0, `${node.color}55`)
            bg.addColorStop(1, `${node.color}00`)
            ctx.fillStyle = bg
            ctx.beginPath()
            ctx.arc(node.x, node.y, r * 2.15, 0, Math.PI * 2)
            ctx.fill()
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
          ctx.fillStyle = palette.isDark ? '#0B1222' : '#FAF6EE'
          ctx.fill()
          ctx.strokeStyle = node.color
          ctx.lineWidth = (isSelected || isHovered ? 3.8 : 2.5) * Math.min(invZoom, 1.8)
          ctx.stroke()

          ctx.fillStyle = palette.isDark ? '#F8FAFC' : '#1E293B'
          ctx.font = '700 14px "IBM Plex Sans Arabic", sans-serif'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(node.label, 0, -6)
          ctx.fillStyle = node.color
          ctx.font = '600 10.5px "IBM Plex Sans Arabic", sans-serif'
          ctx.fillText(`${node.weight.toLocaleString('en-US')}`, 0, 12)
          ctx.restore()
          continue
        }

        // Narrator Star Node (glow proportional to narration count!)
        const r = node.radius + (isSelected ? 4.5 : isHovered ? 3 : 0)
        if (
          (node.glowRadius > 0 && palette.isDark && (isNodeActive || isSelected || isHovered)) ||
          isSelected ||
          isHovered
        ) {
          const gR = Math.max(node.glowRadius, r * 2.4)
          const halo = ctx.createRadialGradient(node.x, node.y, r * 0.25, node.x, node.y, gR)
          halo.addColorStop(0, `${node.color}${isSelected || isHovered ? '88' : node.isHub ? '55' : '30'}`)
          halo.addColorStop(1, `${node.color}00`)
          ctx.fillStyle = halo
          ctx.beginPath()
          ctx.arc(node.x, node.y, gR, 0, Math.PI * 2)
          ctx.fill()
        }

        ctx.beginPath()
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2)
        ctx.fillStyle = node.color
        ctx.fill()
        if (isSelected || isHovered || node.isHub) {
          ctx.lineWidth = (isSelected ? 2.8 : 1.4) * Math.min(invZoom, 1.5)
          ctx.strokeStyle = isSelected ? '#FFFFFF' : palette.isDark ? '#060A14' : '#FFFFFF'
          ctx.stroke()
        }

        // Crisp uncluttered labels based on star prominence & zoom level
        const showLabel =
          isSelected ||
          isHovered ||
          (node.isHub && (cam.zoom >= 0.36 || (hasFocus && isNodeActive))) ||
          (node.layer === 1 && (cam.zoom >= 0.62 || (hasFocus && isNodeActive))) ||
          (hasFocus && isNodeActive && cam.zoom >= 0.72) ||
          cam.zoom >= 1.15

        if (showLabel) {
          const fs = clamp((node.isHub ? 12 : 10) / Math.max(cam.zoom, 0.56), 9.5, 16)
          ctx.font = `${isSelected || isHovered || node.isHub ? '700' : '500'} ${fs.toFixed(1)}px "IBM Plex Sans Arabic", sans-serif`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          const ly = node.y + r + fs * 0.9
          const tw = ctx.measureText(node.label).width + 8
          ctx.fillStyle = palette.labelBg
          ctx.beginPath()
          ctx.roundRect(node.x - tw / 2, ly - fs * 0.62, tw, fs * 1.24, 5)
          ctx.fill()
          ctx.fillStyle = isSelected || isHovered ? node.color : palette.labelInk
          ctx.fillText(node.label, node.x, ly)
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
  }, [activeTab, layout, edgeRecords, simpleEdges, net.layers, viewMode, highlightState, selection, themeMode])

  const screenToWorld = useCallback((clientX: number, clientY: number) => {
    const container = containerRef.current
    if (!container) return { x: 0, y: 0 }
    const rect = container.getBoundingClientRect()
    const sx = clientX - rect.left
    const sy = clientY - rect.top
    const cam = camRef.current
    return {
      x: (sx - rect.width / 2 - cam.x) / cam.zoom,
      y: (sy - rect.height / 2 - cam.y) / cam.zoom,
    }
  }, [])

  const pickNode = useCallback(
    (clientX: number, clientY: number): CanvasNode | null => {
      const wp = screenToWorld(clientX, clientY)
      const cam = camRef.current
      let best: CanvasNode | null = null
      let bestDist = Infinity
      for (let i = 0; i < layout.nodes.length; i++) {
        const n = layout.nodes[i]
        if (viewMode === 'simple' && n.kind === 'narrator' && n.layer >= 2 && n.layer <= 6 && !highlightState.hasFocus) {
          continue
        }
        const d = Math.hypot(wp.x - n.x, wp.y - n.y)
        const tolerance = (n.hitRadius / Math.max(cam.zoom, 0.45)) * 0.75
        if (d <= Math.max(n.hitRadius, tolerance) && d < bestDist) {
          bestDist = d
          best = n
        }
      }
      return best
    },
    [layout.nodes, screenToWorld, viewMode, highlightState.hasFocus]
  )

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    stopInertia()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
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
      }
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values())
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
      const rect = containerRef.current?.getBoundingClientRect()
      pinchRef.current = {
        dist,
        zoom: camRef.current.zoom,
        lastMidX: (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0) - (rect?.width ?? 0) / 2,
        lastMidY: (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0) - (rect?.height ?? 0) / 2,
      }
      dragRef.current = null
    }
  }, [stopInertia])

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (pointersRef.current.has(e.pointerId)) {
        pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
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

          // Zoom smoothly around live pinch midpoint + follow two-finger pan
          const dxMid = curMidX - pinchRef.current.lastMidX
          const dyMid = curMidY - pinchRef.current.lastMidY
          camRef.current = {
            x: curMidX - (pinchRef.current.lastMidX - camRef.current.x) * ratio + dxMid * 0.0,
            y: curMidY - (pinchRef.current.lastMidY - camRef.current.y) * ratio + dyMid * 0.0,
            zoom: nextZoom,
          }
          pinchRef.current.dist = dist
          pinchRef.current.zoom = nextZoom
          pinchRef.current.lastMidX = curMidX
          pinchRef.current.lastMidY = curMidY
          scheduleZoomSync(nextZoom)
          scheduleDrawRef.current()
        }
        return
      }

      if (pointersRef.current.size === 1 && dragRef.current) {
        const dx = e.clientX - dragRef.current.startX
        const dy = e.clientY - dragRef.current.startY
        const hitThreshold = e.pointerType === 'touch' ? 8 : 5
        if (Math.hypot(dx, dy) > hitThreshold) dragRef.current.moved = true

        const now = performance.now()
        const dt = Math.max(8, now - dragRef.current.lastTime)
        const instVx = (e.clientX - dragRef.current.lastX) / dt
        const instVy = (e.clientY - dragRef.current.lastY) / dt
        // Smooth EMA velocity for natural mobile inertia glide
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
        const hit = pickNode(e.clientX, e.clientY)
        const nextId = hit ? hit.id : null
        if (hoveredRef.current !== nextId) {
          hoveredRef.current = nextId
          setHoveredNodeId(nextId)
          if (canvasRef.current) canvasRef.current.style.cursor = nextId ? 'pointer' : 'grab'
          scheduleDrawRef.current()
        }
      }
    },
    [pickNode, scheduleZoomSync]
  )

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const prevDrag = dragRef.current
      const wasClick = prevDrag && !prevDrag.moved && pointersRef.current.size === 1 && !pinchRef.current
      const wasSingleTouchPan = prevDrag && prevDrag.moved && pointersRef.current.size === 1

      pointersRef.current.delete(e.pointerId)

      if (pointersRef.current.size === 1) {
        // Seamless transition from 2-finger pinch back to 1-finger pan without jumping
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
        const hit = pickNode(e.clientX, e.clientY)
        if (!hit) {
          setSelection(null)
        } else if (hit.kind === 'book' && hit.bookId) {
          setSelection({ type: 'book', id: hit.bookId })
        } else {
          setSelection({ type: 'narrator', id: hit.id })
        }
        return
      }

      // Gentle momentum glide after releasing a fast swipe
      if (wasSingleTouchPan && prevDrag && Math.hypot(prevDrag.vx, prevDrag.vy) > 0.14) {
        let vx = clamp(prevDrag.vx * 16, -28, 28)
        let vy = clamp(prevDrag.vy * 16, -28, 28)
        const step = () => {
          vx *= 0.91
          vy *= 0.91
          if (Math.hypot(vx, vy) < 0.35) {
            inertiaRafRef.current = 0
            return
          }
          camRef.current.x += vx
          camRef.current.y += vy
          scheduleDrawRef.current()
          inertiaRafRef.current = window.requestAnimationFrame(step)
        }
        inertiaRafRef.current = window.requestAnimationFrame(step)
      }
    },
    [pickNode, scheduleZoomSync]
  )

  const handleWheel = useCallback((e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault()
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    const mx = e.clientX - rect.left - rect.width / 2
    const my = e.clientY - rect.top - rect.height / 2
    const factor = e.deltaY < 0 ? 1.16 : 0.86
    const prevZoom = camRef.current.zoom
    const nextZoom = clamp(prevZoom * factor, MIN_ZOOM, MAX_ZOOM)
    const ratio = nextZoom / prevZoom
    camRef.current = {
      x: mx - (mx - camRef.current.x) * ratio,
      y: my - (my - camRef.current.y) * ratio,
      zoom: nextZoom,
    }
    setZoomDisplay(Math.round(nextZoom * 100))
    scheduleDrawRef.current()
  }, [])

  const zoomStep = useCallback((factor: number) => {
    const nextZoom = clamp(camRef.current.zoom * factor, MIN_ZOOM, MAX_ZOOM)
    const ratio = nextZoom / camRef.current.zoom
    camRef.current = {
      x: camRef.current.x * ratio,
      y: camRef.current.y * ratio,
      zoom: nextZoom,
    }
    setZoomDisplay(Math.round(nextZoom * 100))
    scheduleDrawRef.current()
  }, [])

  // Selected entities
  const selectedNarrator: NetworkNarrator | null =
    selection?.type === 'narrator' ? net.narratorsById.get(selection.id) ?? null : null
  const selectedBook: SixBookMeta | null =
    selection?.type === 'book' ? net.booksById.get(selection.id) ?? null : null
  const selectedHadith: NetworkHadith | null =
    selection?.type === 'hadith' ? net.hadithsById.get(selection.id) ?? null : null

  // REAL extracted hadiths matched instantly from local `src/data/hadith-network.json`
  const localPanelMatches = useMemo(() => {
    if (selectedNarrator) {
      return getLocalSampleHadiths(
        net,
        { type: 'narrator', id: selectedNarrator.id },
        { bookFilter: panelBookFilter, query: panelQuery, limit: panelVisibleLimit }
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
  }, [net, selectedNarrator, selectedBook, panelBookFilter, panelQuery, panelVisibleLimit])

  const totalSixBooksReal = useMemo(
    () => net.stats.totalRealHadiths || SIX_BOOK_SOURCES.reduce((sum, b) => sum + b.approxCount, 0),
    [net.stats.totalRealHadiths]
  )

  const handleCopyRealHadith = (entry: RealNetworkHadith) => {
    const src = SIX_BOOK_SOURCE_MAP[entry.b]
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

  const openInExplorer = (bookId: SixBookId, query = '') => {
    setIsExpanded(false)
    setExplorerSeed({ bookId, query })
    setActiveTab('explorer')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="space-y-4 sm:space-y-5 pb-nav-safe animate-fade-in-up">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <div
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium mb-2"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              color: 'var(--accent-primary)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <Network className="w-3.5 h-3.5" />
            <span>كوكبة الأسانيد الكبرى · الكتب الستة الحقيقية</span>
          </div>
          <h1 className="font-reading text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
            شبكة الأحاديث والرواة الكبرى
          </h1>
          <p className="text-xs sm:text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            {net.stats.totalNarrators} راوياً و{net.stats.totalPaths.toLocaleString('en-US')} رابط إسناد مستخرج مباشرة من {totalSixBooksReal.toLocaleString('en-US')} حديثاً حقيقياً في الكتب الستة؛ حجم كل نجم وتوهجه يعكس عدده الحقيقي.
          </p>
        </div>

        {/* Main Tab Switcher: Map vs Real Six Books Explorer */}
        <div
          className="inline-flex items-center p-1 rounded-2xl self-start lg:self-auto shrink-0 w-full sm:w-auto"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            border: '1px solid var(--border-strong)',
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('map')}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-all"
            style={{
              backgroundColor: activeTab === 'map' ? 'var(--accent-primary)' : 'transparent',
              color: activeTab === 'map' ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
            }}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>خريطة الرواة والأسانيد</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('explorer')}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-all"
            style={{
              backgroundColor: activeTab === 'explorer' ? 'var(--accent-primary)' : 'transparent',
              color: activeTab === 'explorer' ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
            }}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>مستكشف أحاديث الكتب الستة</span>
          </button>
        </div>
      </div>

      {/* Smart Stats Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() => {
            if (net.stats.topCompanion) {
              setActiveTab('map')
              setSelection({ type: 'narrator', id: net.stats.topCompanion.id })
              focusNodeCamera(net.stats.topCompanion.id, 0.85)
            }
          }}
          className="surface-card rounded-2xl p-3 sm:p-3.5 flex items-center gap-2.5 text-right cursor-pointer transition-all hover:border-[var(--border-strong)]"
        >
          <span
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'rgba(242, 201, 76, 0.14)', color: '#F2C94C' }}
          >
            <Crown className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>أكبر نجوم الصحابة</div>
            <div className="text-xs sm:text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
              {net.stats.topCompanion?.shortName ?? '—'}
              {net.stats.topCompanion && (
                <span className="text-[10.5px] font-medium mr-1 tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                  ({net.stats.topCompanion.count.toLocaleString('en-US')})
                </span>
              )}
            </div>
          </div>
        </button>

        <div className="surface-card rounded-2xl p-3 sm:p-3.5 flex items-center gap-2.5">
          <span
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'rgba(52, 211, 153, 0.14)', color: '#34D399' }}
          >
            <Users className="w-4 h-4" />
          </span>
          <div>
            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>الرواة في الكوكبة</div>
            <div className="text-sm sm:text-base font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {net.stats.totalNarrators}
            </div>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-3 sm:p-3.5 flex items-center gap-2.5">
          <span
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#38BDF8' }}
          >
            <Waypoints className="w-4 h-4" />
          </span>
          <div>
            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>الروابط والأسانيد</div>
            <div className="text-sm sm:text-base font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {net.stats.totalPaths.toLocaleString('en-US')}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('explorer')}
          className="surface-card rounded-2xl p-3 sm:p-3.5 flex items-center gap-2.5 text-right cursor-pointer transition-all hover:border-[var(--border-strong)]"
        >
          <span
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'rgba(167, 139, 250, 0.14)', color: '#A78BFA' }}
          >
            <BookOpen className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>أحاديث الكتب الستة</div>
            <div className="text-sm sm:text-base font-bold tabular-nums flex items-center gap-1" style={{ color: 'var(--text-primary)' }}>
              <span>{totalSixBooksReal.toLocaleString('en-US')}</span>
              <span className="text-[10px] font-medium" style={{ color: 'var(--accent-primary)' }}>· تصفح</span>
            </div>
          </div>
        </button>
      </div>

      {/* TAB 2: Full Real Six Books Hadith Explorer */}
      {activeTab === 'explorer' ? (
        <HadithExplorerPanel
          initialBookId={explorerSeed.bookId}
          initialQuery={explorerSeed.query}
          onOpenStudio={onOpenStudio}
          onOpenAi={onOpenAi}
          onNotify={onNotify}
          onBookLoaded={(bookId, totalCount) => {
            setLoadedCounts((prev) => ({ ...prev, [bookId]: totalCount }))
          }}
        />
      ) : (
        /* TAB 1: Massive Cosmic Narrators & Isnad Map */
        <>
          {/* Filters, View Toggle & Search Row */}
          <div className="flex flex-col lg:flex-row gap-2.5 items-stretch lg:items-center">
            <div
              className="relative flex-1 max-w-md flex items-center rounded-2xl px-3.5 h-10"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <Search className="w-4 h-4 shrink-0 ml-2" style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث عن راوٍ (عائشة، أبو هريرة، الزهري...) لإضاءته"
                className="flex-1 bg-transparent text-xs outline-none min-w-0"
                style={{ color: 'var(--text-primary)' }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="p-1 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  aria-label="مسح البحث"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Quick jump buttons for top matching narrators */}
            {matchedNarrators.length > 0 && matchedNarrators.length <= 6 && (
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {matchedNarrators.slice(0, 4).map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      setSelection({ type: 'narrator', id: n.id })
                      focusNodeCamera(n.id, 0.95)
                    }}
                    className="px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--accent-primary-soft)',
                      color: 'var(--accent-primary)',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    تركيز: {n.shortName}
                  </button>
                ))}
              </div>
            )}

            {/* Simple / Advanced Density Toggle */}
            <div
              className="inline-flex items-center p-1 rounded-xl self-start lg:self-auto shrink-0"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <button
                type="button"
                onClick={() => setViewMode('advanced')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                style={{
                  backgroundColor: viewMode === 'advanced' ? 'var(--accent-primary-soft)' : 'transparent',
                  color: viewMode === 'advanced' ? 'var(--accent-primary)' : 'var(--text-muted)',
                }}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>الشبكة الكاملة</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('simple')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                style={{
                  backgroundColor: viewMode === 'simple' ? 'var(--accent-primary-soft)' : 'transparent',
                  color: viewMode === 'simple' ? 'var(--accent-primary)' : 'var(--text-muted)',
                }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>مبسّط</span>
              </button>
            </div>
          </div>

          {/* Six Books Quick Filter Chips + Themes */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveBookFilter('all')
                setActiveTheme('all')
              }}
              className="px-3 py-1.5 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer"
              style={{
                backgroundColor:
                  activeBookFilter === 'all' && activeTheme === 'all'
                    ? 'var(--accent-primary-soft)'
                    : 'var(--bg-elevated)',
                color:
                  activeBookFilter === 'all' && activeTheme === 'all'
                    ? 'var(--accent-primary)'
                    : 'var(--text-secondary)',
                border:
                  activeBookFilter === 'all' && activeTheme === 'all'
                    ? '1px solid var(--border-strong)'
                    : '1px solid var(--border-subtle)',
              }}
            >
              الكل
            </button>
            {net.books.map((book) => {
              const active = activeBookFilter === book.id
              return (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => setActiveBookFilter(active ? 'all' : book.id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: active ? `${book.color}26` : 'var(--bg-elevated)',
                    color: active ? book.color : 'var(--text-secondary)',
                    border: active ? `1px solid ${book.color}` : '1px solid var(--border-subtle)',
                  }}
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: book.color }} />
                  <span>{book.shortName}</span>
                </button>
              )
            })}
            <span className="hidden sm:inline mx-1 text-xs" style={{ color: 'var(--border-subtle)' }}>
              |
            </span>
            {net.themes.map((t) => {
              const active = activeTheme === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTheme(active ? 'all' : t.id)}
                  className="px-2.5 py-1 rounded-full text-[10.5px] font-medium shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: active ? `${t.color}22` : 'transparent',
                    color: active ? t.color : 'var(--text-muted)',
                    border: active ? `1px solid ${t.color}` : '1px solid var(--border-subtle)',
                  }}
                >
                  {t.shortLabel}
                </button>
              )
            })}
          </div>

          {/* MAIN CANVAS VIEWPORT */}
          <div
            className={
              isExpanded
                ? 'fixed inset-0 z-[80] w-screen h-dvh flex flex-col overflow-hidden'
                : 'relative w-full h-[540px] sm:h-[650px] lg:h-[720px] rounded-[24px] sm:rounded-[28px] overflow-hidden'
            }
            style={{
              backgroundColor:
                themeMode === 'obsidian' ? '#04060D' : themeMode === 'sepia' ? '#EDE0C8' : '#F4F1EA',
              border: isExpanded ? 'none' : '1px solid var(--border-subtle)',
              boxShadow: isExpanded ? 'none' : 'var(--shadow-card)',
            }}
          >
            <div ref={containerRef} className="relative flex-1 w-full h-full overflow-hidden">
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

              {/* Top-Right Compact Controls inside Viewport */}
              <div className="absolute top-3 right-3 sm:top-4 sm:right-4 z-10 flex flex-wrap items-center gap-1.5 max-w-[55%]">
                {selection && (
                  <button
                    type="button"
                    onClick={() => setSelection(null)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer surface-glass hover:brightness-110"
                    style={{ color: 'var(--accent-primary)', border: '1px solid var(--border-strong)' }}
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>إلغاء التحديد</span>
                  </button>
                )}

                {/* Star magnitude legend chip */}
                <div
                  className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-[10.5px] surface-glass pointer-events-none"
                  style={{ color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}
                >
                  <span className="inline-flex items-center gap-1">
                    <span className="w-3 h-3 rounded-full bg-[#34D399]" />
                    <span className="w-2 h-2 rounded-full bg-[#38BDF8]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#A78BFA]" />
                  </span>
                  <span>حجم النجم = كثرة الروايات</span>
                </div>
              </div>

              {/* Top-Left Fullscreen & Zoom Controls */}
              <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-10 flex items-center gap-1.5">
                <div
                  className="inline-flex items-center rounded-xl overflow-hidden surface-glass"
                  style={{ border: '1px solid var(--border-subtle)' }}
                >
                  <button
                    type="button"
                    onClick={() => zoomStep(1.25)}
                    className="p-2 min-h-[36px] min-w-[34px] flex items-center justify-center cursor-pointer hover:brightness-125"
                    aria-label="تكبير"
                    title="تكبير"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <span className="hidden sm:inline px-1.5 text-[10.5px] font-semibold tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {zoomDisplay}%
                  </span>
                  <button
                    type="button"
                    onClick={() => zoomStep(0.8)}
                    className="p-2 min-h-[36px] min-w-[34px] flex items-center justify-center cursor-pointer hover:brightness-125"
                    aria-label="تصغير"
                    title="تصغير"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={fitCamera}
                  title="إعادة ضبط المشهد"
                  aria-label="إعادة ضبط المشهد"
                  className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl cursor-pointer surface-glass hover:brightness-125"
                  style={{ color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setIsExpanded((v) => !v)}
                  title={isExpanded ? 'إغلاق ملء الشاشة' : 'تكبير ملء الشاشة'}
                  aria-label={isExpanded ? 'إغلاق ملء الشاشة' : 'تكبير ملء الشاشة'}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-xl text-[11px] font-semibold cursor-pointer surface-glass hover:brightness-125"
                  style={{
                    color: isExpanded ? '#F2C94C' : 'var(--text-primary)',
                    border: isExpanded ? '1px solid rgba(242, 201, 76, 0.55)' : '1px solid var(--border-strong)',
                  }}
                >
                  {isExpanded ? <X className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  <span>{isExpanded ? 'إغلاق' : 'ملء الشاشة'}</span>
                </button>
              </div>

              {/* Bottom Layer Color Legend */}
              <div
                className="hidden md:flex absolute bottom-3.5 right-3.5 z-10 flex-wrap items-center gap-2.5 px-3 py-2 rounded-2xl surface-glass text-[10.5px]"
                style={{ border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                {net.layers.map((l) => (
                  <span key={l.layer} className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: l.color }} />
                    <span>{l.shortLabel}</span>
                  </span>
                ))}
              </div>

              {/* Mobile Touch Hint (safe-area aware in fullscreen & non-overlapping with bottom nav) */}
              {!selection && (
                <div
                  className="md:hidden absolute left-1/2 -translate-x-1/2 z-10 px-3 py-1.5 rounded-full text-[10px] surface-glass pointer-events-none whitespace-nowrap max-w-[92%] truncate"
                  style={{
                    color: 'var(--text-secondary)',
                    bottom: isExpanded ? 'max(1rem, env(safe-area-inset-bottom, 0px))' : '0.75rem',
                  }}
                >
                  اسحب للتحريك · قرّب بإصبعين · اضغط على أي نجم لعرض أحاديثه
                </div>
              )}

              {/* Rich Side Panel (Desktop) / Bottom Sheet (Mobile) with REAL Six Books Hadiths */}
              {(selectedNarrator || selectedBook || selectedHadith) && (
                <aside
                  className="absolute z-20 inset-x-2 bottom-2 max-h-[66%] md:inset-x-auto md:bottom-4 md:top-16 md:left-4 md:w-[390px] md:max-h-none rounded-2xl overflow-y-auto p-4 space-y-3.5 animate-slide-up surface-glass"
                  style={{
                    border: '1px solid var(--border-strong)',
                    boxShadow: 'var(--shadow-float)',
                    paddingBottom: isExpanded ? 'max(1rem, env(safe-area-inset-bottom, 0px))' : '1rem',
                  }}
                >
                  {/* Panel Header */}
                  <div className="flex items-start justify-between gap-2 pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="min-w-0">
                      {selectedNarrator && (
                        <>
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span
                              className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full"
                              style={{
                                backgroundColor: `${net.layers[selectedNarrator.layer]?.color ?? '#D4AF37'}22`,
                                color: net.layers[selectedNarrator.layer]?.color ?? '#D4AF37',
                              }}
                            >
                              {net.layers[selectedNarrator.layer]?.label ?? `طبقة ${selectedNarrator.layer}`}
                            </span>
                            {selectedNarrator.narrationCount > 0 && (
                              <span
                                className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full tabular-nums"
                                style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)' }}
                              >
                                {selectedNarrator.narrationCount.toLocaleString('en-US')} حديث حقيقي
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                            {selectedNarrator.name}
                          </h3>
                          <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            {selectedNarrator.era}
                            {selectedNarrator.city ? ` · ${selectedNarrator.city}` : ''}
                          </p>
                        </>
                      )}
                      {selectedBook && (
                        <>
                          <span
                            className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full mb-1"
                            style={{ backgroundColor: `${selectedBook.color}22`, color: selectedBook.color }}
                          >
                            بوابة من الكتب الستة · {selectedBook.deathYear}
                          </span>
                          <h3 className="text-sm font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                            {selectedBook.name}
                          </h3>
                          <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            {selectedBook.author}
                          </p>
                        </>
                      )}
                      {selectedHadith && (
                        <>
                          <span
                            className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full mb-1"
                            style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)' }}
                          >
                            {selectedHadith.ruling}
                          </span>
                          <h3 className="text-sm font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                            {selectedHadith.title}
                          </h3>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelection(null)}
                      className="p-1.5 rounded-lg shrink-0 cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-muted)' }}
                      aria-label="إغلاق البطاقة"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Narrator Bio + Connections */}
                  {selectedNarrator && (
                    <div className="space-y-2.5 text-xs">
                      <div
                        className="rounded-xl p-2.5 text-[11px]"
                        style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-secondary)' }}
                      >
                        <strong style={{ color: 'var(--accent-primary)' }}>درجة التوثيق:</strong>{' '}
                        {selectedNarrator.reliability}
                      </div>
                      <p className="leading-relaxed text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                        {selectedNarrator.bio}
                      </p>

                      {(selectedNarrator.teachers?.length ?? 0) > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10.5px] font-bold" style={{ color: 'var(--text-primary)' }}>
                            روى عن (شيوخه):
                          </div>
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
                                  className="px-2 py-0.5 rounded-lg text-[10.5px] font-medium cursor-pointer hover:brightness-125"
                                  style={{
                                    backgroundColor: 'var(--bg-elevated-2)',
                                    color: 'var(--text-primary)',
                                    border: '1px solid var(--border-subtle)',
                                  }}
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
                          <div className="text-[10.5px] font-bold" style={{ color: 'var(--text-primary)' }}>
                            روى عنه (تلاميذه):
                          </div>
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
                                  className="px-2 py-0.5 rounded-lg text-[10.5px] font-medium cursor-pointer hover:brightness-125"
                                  style={{
                                    backgroundColor: 'var(--accent-secondary-soft)',
                                    color: 'var(--accent-secondary)',
                                    border: '1px solid rgba(59,163,133,0.32)',
                                  }}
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
                    <p className="leading-relaxed text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                      {selectedBook.description}
                    </p>
                  )}

                  {/* REAL SIX BOOKS HADITHS SECTION (Instant Local Data from hadith-network.json!) */}
                  {(selectedNarrator || selectedBook) && (
                    <div className="space-y-2.5 pt-2.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[11.5px] font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                          <BookOpen className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                          <span>أحاديثه الحقيقية من الكتب الستة</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const targetBook: SixBookId =
                              selectedBook?.id ?? (panelBookFilter !== 'all' ? panelBookFilter : 'bukhari')
                            const seedQ =
                              selectedNarrator && selectedNarrator.id !== 'prophet'
                                ? selectedNarrator.shortName
                                : ''
                            openInExplorer(targetBook, seedQ)
                          }}
                          className="text-[10.5px] font-semibold inline-flex items-center gap-0.5 cursor-pointer hover:underline"
                          style={{ color: 'var(--accent-primary)' }}
                        >
                          <span>المستكشف الكامل</span>
                          <ArrowUpLeft className="w-3 h-3" />
                        </button>
                      </div>

                      {/* Real per-book breakdown chips for narrator */}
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
                              backgroundColor: panelBookFilter === 'all' ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                              color: panelBookFilter === 'all' ? 'var(--accent-primary)' : 'var(--text-muted)',
                              border: panelBookFilter === 'all' ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                            }}
                          >
                            <span>الكل</span>
                            <span className="tabular-nums opacity-80">
                              ({selectedNarrator.narrationCount.toLocaleString('en-US')})
                            </span>
                          </button>
                          {SIX_BOOK_SOURCES.map((b) => {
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
                                  backgroundColor: active ? `${b.color}26` : 'var(--bg-sunken)',
                                  color: active ? b.color : 'var(--text-muted)',
                                  border: active ? `1px solid ${b.color}` : '1px solid var(--border-subtle)',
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
                        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]" style={{ color: 'var(--text-secondary)' }}>
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold"
                            style={{ backgroundColor: `${selectedBook.color}20`, color: selectedBook.color }}
                          >
                            {(selectedBook.realCount ?? 0).toLocaleString('en-US')} حديث حقيقي
                          </span>
                          {selectedBook.chapterCount && (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full"
                              style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-muted)' }}
                            >
                              {selectedBook.chapterCount} كتاباً / باباً
                            </span>
                          )}
                        </div>
                      )}

                      {/* Search within local extracted real hadiths */}
                      <div
                        className="flex items-center rounded-xl px-2.5 h-9"
                        style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
                      >
                        <Search className="w-3.5 h-3.5 shrink-0 ml-1.5" style={{ color: 'var(--text-muted)' }} />
                        <input
                          type="text"
                          value={panelQuery}
                          onChange={(e) => {
                            setPanelQuery(e.target.value)
                            setPanelVisibleLimit(12)
                          }}
                          placeholder="ابحث داخل العينة المفهرسة أو برقم الحديث..."
                          className="flex-1 bg-transparent text-[11px] outline-none min-w-0"
                          style={{ color: 'var(--text-primary)' }}
                        />
                        {panelQuery && (
                          <button
                            type="button"
                            onClick={() => setPanelQuery('')}
                            className="p-0.5 cursor-pointer"
                            style={{ color: 'var(--text-muted)' }}
                            aria-label="مسح"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      <div className="text-[10.5px] flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
                        <span>
                          العينة المعروضة:{' '}
                          <strong style={{ color: 'var(--accent-primary)' }}>
                            {localPanelMatches.items.length.toLocaleString('en-US')}
                          </strong>{' '}
                          من{' '}
                          {localPanelMatches.totalSamples.toLocaleString('en-US')} حديثاً مفهرساً
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#34D399]">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>محلي فوري</span>
                        </span>
                      </div>

                      {localPanelMatches.items.length === 0 ? (
                        <p className="text-[11px] py-3 text-center" style={{ color: 'var(--text-muted)' }}>
                          لا توجد عينات مطابقة للبحث الحالي — جرّب مسح البحث أو اختيار «الكل».
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {localPanelMatches.items.map((entry) => {
                            const src = SIX_BOOK_SOURCE_MAP[entry.b]
                            const copyKey = `real-${entry.b}-${entry.n}`
                            return (
                              <article
                                key={copyKey}
                                className="rounded-xl p-3 space-y-2"
                                style={{
                                  backgroundColor: 'var(--bg-sunken)',
                                  border: '1px solid var(--border-subtle)',
                                }}
                              >
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span
                                    className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                                    style={{ backgroundColor: `${src.color}20`, color: src.color }}
                                  >
                                    {src.shortName} · #{entry.n}
                                  </span>
                                  {entry.c && (
                                    <span
                                      className="text-[9.5px] truncate max-w-[200px]"
                                      style={{ color: 'var(--text-muted)' }}
                                      title={entry.c}
                                    >
                                      {entry.c}
                                    </span>
                                  )}
                                </div>
                                <p
                                  className="font-reading text-[13.5px] leading-[1.85] text-right select-text"
                                  style={{ color: 'var(--text-primary)' }}
                                >
                                  {entry.t}
                                </p>
                                <div className="flex flex-wrap gap-1 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => handleCopyRealHadith(entry)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer"
                                    style={{ backgroundColor: 'var(--bg-elevated-2)', color: 'var(--text-primary)' }}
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
                                        quote:
                                          entry.t.length > 380 ? `${entry.t.slice(0, 377)}…` : entry.t,
                                        bookTitle: `${src.arabicName} · حديث ${entry.n}`,
                                        author: selectedNarrator?.shortName ?? src.author,
                                        badgeLabel: entry.c || 'من الكتب الستة',
                                        accent: 'gold',
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer"
                                    style={{
                                      backgroundColor: 'var(--accent-primary-soft)',
                                      color: 'var(--accent-primary)',
                                    }}
                                  >
                                    <Sparkles className="w-3 h-3" />
                                    <span>بطاقة</span>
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
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer"
                                    style={{
                                      backgroundColor: 'var(--accent-secondary-soft)',
                                      color: 'var(--accent-secondary)',
                                    }}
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
                              className="w-full py-2 rounded-xl text-[11px] font-semibold cursor-pointer"
                              style={{
                                backgroundColor: 'var(--accent-primary-soft)',
                                color: 'var(--accent-primary)',
                                border: '1px solid var(--border-strong)',
                              }}
                            >
                              عرض المزيد ({(localPanelMatches.totalSamples - localPanelMatches.items.length).toLocaleString('en-US')} متبقٍ)
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Curated Hadith Details (when opened via index/deep link) */}
                  {selectedHadith && (
                    <div className="space-y-3 text-xs">
                      <p
                        className="font-reading text-base leading-[1.9] p-3 rounded-xl"
                        style={{
                          backgroundColor: 'var(--bg-sunken)',
                          color: 'var(--text-primary)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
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
                                backgroundColor: `${b.color}22`,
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
                        <div className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
                          سلسلة الإسناد:
                        </div>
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
                                    backgroundColor: `${net.layers[n.layer]?.color ?? '#D4AF37'}22`,
                                    color: net.layers[n.layer]?.color ?? 'var(--text-primary)',
                                  }}
                                >
                                  {n.shortName}
                                </button>
                                {idx < arr.length - 1 && (
                                  <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                    ←
                                  </span>
                                )}
                              </React.Fragment>
                            )
                          })}
                        </div>
                      </div>

                      <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        <strong style={{ color: 'var(--accent-primary)' }}>المعنى:</strong>{' '}
                        {selectedHadith.explanation}
                      </p>
                      <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        <strong style={{ color: 'var(--accent-secondary)' }}>الفائدة العملية:</strong>{' '}
                        {selectedHadith.practicalBenefit}
                      </p>

                      <div className="flex flex-wrap gap-1.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                        <button
                          type="button"
                          onClick={() => handleCopyHadith(selectedHadith)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer"
                          style={{ backgroundColor: 'var(--bg-elevated-2)', color: 'var(--text-primary)' }}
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
                              badgeLabel: selectedHadith.ruling,
                              accent: 'gold',
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer"
                          style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)' }}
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
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer"
                          style={{ backgroundColor: 'var(--accent-secondary-soft)', color: 'var(--accent-secondary)' }}
                        >
                          <Bot className="w-3.5 h-3.5" />
                          <span>المُعين</span>
                        </button>
                      </div>
                    </div>
                  )}
                </aside>
              )}
            </div>
          </div>

          {/* Collapsible Curated Isnad Index Grid */}
          <div className="surface-card rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setIndexOpen((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between gap-2 text-right cursor-pointer hover:brightness-110"
            >
              <span className="text-xs sm:text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                أسانيد مختارة موثّقة بالشروح ({filteredHadiths.length})
              </span>
              <span className="text-[11px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                {indexOpen ? 'إخفاء' : 'عرض الكل'}
              </span>
            </button>

            {indexOpen && (
              <div
                className="px-4 pb-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 border-t pt-3"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                {filteredHadiths.map((h) => {
                  const comp = net.narratorsById.get(h.companionId)
                  const active = selection?.type === 'hadith' && selection.id === h.id
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => {
                        setSelection({ type: 'hadith', id: h.id })
                        window.scrollTo({ top: 180, behavior: 'smooth' })
                      }}
                      className="rounded-xl p-3 text-right cursor-pointer transition-all hover:border-[var(--border-strong)] space-y-1.5"
                      style={{
                        backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                        border: active ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                          {h.title}
                        </span>
                        <span className="text-[10px] shrink-0" style={{ color: 'var(--accent-primary)' }}>
                          {comp?.shortName}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {h.books.map((bId) => {
                          const b = net.booksById.get(bId)
                          return b ? (
                            <span
                              key={bId}
                              className="text-[9.5px] px-1.5 py-0.5 rounded-full font-medium"
                              style={{ backgroundColor: `${b.color}20`, color: b.color }}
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
            )}
          </div>
        </>
      )}
    </div>
  )
}

export default IsnadTreeView
