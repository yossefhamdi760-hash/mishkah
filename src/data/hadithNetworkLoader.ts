import curatedNetworkRaw from './hadithNetwork.json'
import realNetworkRaw from './hadith-network.json'
import { arabicIncludes } from '../utils/arabicNormalize'
import { matchesCollectionScope, type BookCollectionScope } from '../utils/hadithScholarship'

export type NetworkLayer = 0 | 1 | 2 | 3 | 4 | 5 | 6

export type HadithBookId =
  | 'bukhari'
  | 'muslim'
  | 'abudawud'
  | 'tirmidhi'
  | 'nasai'
  | 'ibnmajah'
  | 'malik'
  | 'ahmed'
  | 'darimi'

export type HadithThemeKey =
  | 'iman'
  | 'akhlaq'
  | 'ilm'
  | 'siyam'
  | 'dhikr'
  | 'muamalat'

export interface NetworkLayerMeta {
  layer: NetworkLayer
  label: string
  shortLabel: string
  era: string
  color: string
  radiusRatio: number
}

export interface HadithBookMeta {
  id: HadithBookId
  name: string
  shortName: string
  author: string
  deathYear: string
  color: string
  description: string
  hadithTotalApprox: string
  /** Exact hadith count extracted from raw-hadith-data JSON */
  realCount?: number
  /** Exact chapter count extracted from raw-hadith-data JSON */
  chapterCount?: number
  /** Indexed sample hadith IDs into `hadithPool` */
  sampleIds?: number[]
}

export interface NetworkThemeMeta {
  id: HadithThemeKey
  label: string
  shortLabel: string
  color: string
}

export interface RealNetworkHadith {
  /** Compact numeric index inside `hadithPool` */
  i: number
  /** Book ID (`bukhari` .. `darimi`) */
  b: HadithBookId
  /** Hadith number in book (`idInBook`) */
  n: number
  /** Arabic chapter name */
  c: string
  /** Authentic Arabic text (isnad + matn, excerpted for compact display) */
  t: string
  /** Matched narrator IDs appearing in this hadith's isnad */
  r: string[]
  /** Optional compiler ruling extracted from the full Arabic text (for Sunan hadiths when explicit) */
  g?: string
}

export interface NetworkNarrator {
  id: string
  name: string
  shortName: string
  layer: NetworkLayer
  era: string
  deathYear?: string
  reliability: string
  city?: string
  bio: string
  teachers?: string[]
  students?: string[]
  /** Extracted occurrence count from the Nine Books JSON files */
  narrationCount: number
  /** Per-book breakdown extracted from the Nine Books */
  bookCounts?: Partial<Record<HadithBookId, number>>
  /** Custom Arabic search terms used for remote full-book search */
  searchTerms?: string[]
  /** Direct book gateways for layer-6 sheikhs */
  bookGateways?: HadithBookId[]
  /** Indexed sample hadith IDs into `hadithPool` */
  sampleIds?: number[]
}

export interface NetworkHadith {
  id: string
  title: string
  matn: string
  themeId: HadithThemeKey
  ruling: string
  sourceSummary: string
  books: HadithBookId[]
  companionId: string
  chains: string[][]
  explanation: string
  practicalBenefit: string
  tags: string[]
}

export interface HadithNetworkPack {
  schemaVersion: string
  title: string
  description?: string
  layers?: NetworkLayerMeta[]
  books?: HadithBookMeta[]
  themes?: NetworkThemeMeta[]
  narrators: NetworkNarrator[]
  hadiths: NetworkHadith[]
}

interface RawRealEdge {
  /** from narrator id */
  f: string
  /** to narrator id or `book:<bookId>` */
  t: string
  /** real co-occurrence weight in Nine Books */
  w: number
  /** 'i' = isnad, 'b' = book gateway */
  k: 'i' | 'b'
  /** books carrying this transmission link */
  b: HadithBookId[]
}

interface RawRealNetworkFile {
  schemaVersion: string
  generatedAt: string
  source: string
  title: string
  description: string
  totalHadithsScanned: number
  totalNarratorsMatched: number
  layers: NetworkLayerMeta[]
  themes: NetworkThemeMeta[]
  books: HadithBookMeta[]
  narrators: NetworkNarrator[]
  edges: RawRealEdge[]
  hadithPool: RealNetworkHadith[]
}

export interface HadithNetworkEdge {
  id: string
  from: string
  to: string
  weight: number
  kind: 'isnad' | 'book'
  hadithIds: string[]
  bookIds: HadithBookId[]
}

export interface HadithNetworkStats {
  totalNarrators: number
  totalHadiths: number
  totalRealHadiths: number
  totalSampleHadiths: number
  totalPaths: number
  totalBooks: number
  topCompanion: {
    id: string
    name: string
    shortName: string
    count: number
  } | null
}

export interface LoadedHadithNetwork {
  schemaVersion: string
  generatedAt: string
  source: string
  title: string
  description: string
  layers: NetworkLayerMeta[]
  books: HadithBookMeta[]
  themes: NetworkThemeMeta[]
  narrators: NetworkNarrator[]
  narratorsById: Map<string, NetworkNarrator>
  booksById: Map<HadithBookId, HadithBookMeta>
  themesById: Map<HadithThemeKey, NetworkThemeMeta>
  /** Curated annotated hadiths (for thematic index & deep links) */
  hadiths: NetworkHadith[]
  hadithsById: Map<string, NetworkHadith>
  /** Compact deduplicated pool of extracted hadiths from the Nine Books */
  hadithPool: RealNetworkHadith[]
  hadithPoolById: Map<number, RealNetworkHadith>
  /** Directed transmission edges extracted programmatically from Arabic isnads */
  edges: HadithNetworkEdge[]
  teachersOf: Map<string, Set<string>>
  studentsOf: Map<string, Set<string>>
  hadithsOfNarrator: Map<string, Set<string>>
  hadithsOfBook: Map<HadithBookId, Set<string>>
  companionCounts: Map<string, number>
  stats: HadithNetworkStats
}

function buildLoadedNetwork(
  real: RawRealNetworkFile,
  curated: HadithNetworkPack
): LoadedHadithNetwork {
  const narratorsById = new Map<string, NetworkNarrator>()
  const booksById = new Map<HadithBookId, HadithBookMeta>()
  const themesById = new Map<HadithThemeKey, NetworkThemeMeta>()
  const hadithsById = new Map<string, NetworkHadith>()
  const hadithPoolById = new Map<number, RealNetworkHadith>()

  const layers = real.layers ?? curated.layers ?? []
  const books = real.books ?? curated.books ?? []
  const themes = real.themes ?? curated.themes ?? []

  for (const b of books) booksById.set(b.id, b)
  for (const t of themes) themesById.set(t.id, t)
  for (const item of real.hadithPool ?? []) hadithPoolById.set(item.i, item)

  // Map curated search aliases gently without overriding real narrationCount
  for (const n of real.narrators) {
    narratorsById.set(n.id, {
      ...n,
      teachers: [...(n.teachers ?? [])],
      students: [...(n.students ?? [])],
      bookCounts: n.bookCounts ? { ...n.bookCounts } : {},
      sampleIds: [...(n.sampleIds ?? [])],
    })
  }

  for (const h of curated.hadiths ?? []) {
    hadithsById.set(h.id, {
      ...h,
      books: [...h.books],
      chains: h.chains.map((c) => [...c]),
      tags: [...h.tags],
    })
  }

  const teachersOf = new Map<string, Set<string>>()
  const studentsOf = new Map<string, Set<string>>()
  const hadithsOfNarrator = new Map<string, Set<string>>()
  const hadithsOfBook = new Map<HadithBookId, Set<string>>()
  const companionCounts = new Map<string, number>()

  const ensureSet = <K, V>(map: Map<K, Set<V>>, key: K): Set<V> => {
    let s = map.get(key)
    if (!s) {
      s = new Set<V>()
      map.set(key, s)
    }
    return s
  }

  for (const b of books) hadithsOfBook.set(b.id, new Set())
  for (const n of narratorsById.values()) {
    ensureSet(teachersOf, n.id)
    ensureSet(studentsOf, n.id)
    ensureSet(hadithsOfNarrator, n.id)
    if (n.layer === 1) {
      companionCounts.set(n.id, n.narrationCount ?? 0)
    }
  }

  // Real extracted edges from raw-hadith-data Arabic isnads
  const edgeMap = new Map<string, HadithNetworkEdge>()
  for (const re of real.edges ?? []) {
    const kind: 'isnad' | 'book' = re.k === 'b' ? 'book' : 'isnad'
    const key = kind === 'book' ? `book:${re.f}->${re.b[0]}` : `isnad:${re.f}->${re.t}`
    if (!edgeMap.has(key)) {
      edgeMap.set(key, {
        id: key,
        from: re.f,
        to: re.t,
        weight: re.w,
        kind,
        hadithIds: [],
        bookIds: [...re.b],
      })
    } else {
      const existing = edgeMap.get(key)!
      existing.weight += re.w
      for (const bId of re.b) {
        if (!existing.bookIds.includes(bId)) existing.bookIds.push(bId)
      }
    }

    if (kind === 'isnad' && narratorsById.has(re.f) && narratorsById.has(re.t)) {
      ensureSet(studentsOf, re.f).add(re.t)
      ensureSet(teachersOf, re.t).add(re.f)
    }
  }

  // Link curated explanatory hadiths so thematic index & deep links stay connected
  for (const h of hadithsById.values()) {
    for (const bookId of h.books) ensureSet(hadithsOfBook, bookId).add(h.id)
    for (const chain of h.chains) {
      for (const nid of chain) {
        if (narratorsById.has(nid)) ensureSet(hadithsOfNarrator, nid).add(h.id)
      }
    }
  }

  // Ensure every narrator has its updated real teachers & students lists
  const narrators = Array.from(narratorsById.values()).map((n) => ({
    ...n,
    teachers: Array.from(teachersOf.get(n.id) ?? []),
    students: Array.from(studentsOf.get(n.id) ?? []),
  }))

  // Top Companion strictly from REAL counts in Nine Books
  let topCompanion: HadithNetworkStats['topCompanion'] = null
  for (const n of narrators) {
    if (n.layer !== 1) continue
    const count = n.narrationCount ?? 0
    if (!topCompanion || count > topCompanion.count) {
      topCompanion = {
        id: n.id,
        name: n.name,
        shortName: n.shortName,
        count,
      }
    }
  }

  const edges = Array.from(edgeMap.values())

  return {
    schemaVersion: real.schemaVersion,
    generatedAt: real.generatedAt,
    source: real.source,
    title: real.title,
    description: real.description,
    layers,
    books,
    themes,
    narrators,
    narratorsById,
    booksById,
    themesById,
    hadiths: Array.from(hadithsById.values()),
    hadithsById,
    hadithPool: real.hadithPool ?? [],
    hadithPoolById,
    edges,
    teachersOf,
    studentsOf,
    hadithsOfNarrator,
    hadithsOfBook,
    companionCounts,
    stats: {
      totalNarrators: narrators.length,
      totalHadiths: hadithsById.size,
      totalRealHadiths: real.totalHadithsScanned ?? books.reduce((s, b) => s + (b.realCount ?? 0), 0),
      totalSampleHadiths: (real.hadithPool ?? []).length,
      totalPaths: edges.length,
      totalBooks: books.length,
      topCompanion,
    },
  }
}

export const HADITH_NETWORK: LoadedHadithNetwork = buildLoadedNetwork(
  realNetworkRaw as unknown as RawRealNetworkFile,
  curatedNetworkRaw as unknown as HadithNetworkPack
)

/**
 * Instantly retrieves extracted sample hadiths for a narrator or book
 * directly from `src/data/hadith-network.json` with zero network latency.
 */
export function getLocalSampleHadiths(
  net: LoadedHadithNetwork,
  target: { type: 'narrator'; id: string } | { type: 'book'; id: HadithBookId },
  options: {
    bookFilter?: HadithBookId | 'all'
    collectionScope?: BookCollectionScope
    query?: string
    limit?: number
  } = {}
): { totalSamples: number; items: RealNetworkHadith[] } {
  const { bookFilter = 'all', collectionScope = 'all', query = '', limit = 20 } = options
  const q = query.trim()

  const poolIds = new Set<number>()
  if (target.type === 'narrator') {
    const n = net.narratorsById.get(target.id)
    if (n?.sampleIds) {
      for (const id of n.sampleIds) poolIds.add(id)
    }
    // Also include any hadith in the pool whose matched isnad contains this narrator
    if (q || bookFilter !== 'all' || collectionScope !== 'all' || poolIds.size < 6) {
      for (const h of net.hadithPool) {
        if (target.id === 'prophet' || h.r.includes(target.id)) {
          poolIds.add(h.i)
        }
      }
    }
  } else {
    const b = net.booksById.get(target.id)
    if (b?.sampleIds) {
      for (const id of b.sampleIds) poolIds.add(id)
    }
    if (q) {
      for (const h of net.hadithPool) {
        if (h.b === target.id) poolIds.add(h.i)
      }
    }
  }

  const matched: RealNetworkHadith[] = []
  for (const id of poolIds) {
    const item = net.hadithPoolById.get(id)
    if (!item) continue
    if (target.type === 'book' && item.b !== target.id) continue
    if (target.type === 'narrator') {
      if (bookFilter !== 'all' && item.b !== bookFilter) continue
      if (bookFilter === 'all' && !matchesCollectionScope(item.b, collectionScope)) continue
    }
    if (q) {
      const isNum = /^\d+$/.test(q)
      if (isNum) {
        if (String(item.n) !== q && !item.t.includes(q)) continue
      } else if (!arabicIncludes(item.t, q) && !arabicIncludes(item.c, q)) {
        continue
      }
    }
    matched.push(item)
  }

  return {
    totalSamples: matched.length,
    items: matched.slice(0, limit),
  }
}

export function getNarratorCountForScope(
  narrator: NetworkNarrator,
  scope: BookCollectionScope
): number {
  if (scope === 'all') return narrator.narrationCount
  const bc = narrator.bookCounts
  if (!bc) return 0
  let sum = 0
  for (const [bId, count] of Object.entries(bc)) {
    if (typeof count === 'number' && matchesCollectionScope(bId as HadithBookId, scope)) {
      sum += count
    }
  }
  return sum
}
