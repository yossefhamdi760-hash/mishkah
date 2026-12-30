import {
  getCachedHadithBook,
  getCachedHadithBookIds,
  putCachedHadithBook,
  type CachedHadithBook,
  type RealHadithEntry,
} from '../db/database'
import type { SixBookId } from '../data/hadithNetworkLoader'
import { normalizeArabic } from '../utils/arabicNormalize'

export interface HadithBookSource {
  id: SixBookId
  edition: string
  url: string
  arabicName: string
  shortName: string
  author: string
  deathYear: string
  color: string
  approxCount: number
}

const CDN_BASE = 'https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions'

export const SIX_BOOK_SOURCES: HadithBookSource[] = [
  {
    id: 'bukhari',
    edition: 'ara-bukhari',
    url: `${CDN_BASE}/ara-bukhari.min.json`,
    arabicName: 'صحيح البخاري',
    shortName: 'البخاري',
    author: 'الإمام محمد بن إسماعيل البخاري',
    deathYear: '256 هـ',
    color: '#34D399',
    approxCount: 7589,
  },
  {
    id: 'muslim',
    edition: 'ara-muslim',
    url: `${CDN_BASE}/ara-muslim.min.json`,
    arabicName: 'صحيح مسلم',
    shortName: 'مسلم',
    author: 'الإمام مسلم بن الحجاج النيسابوري',
    deathYear: '261 هـ',
    color: '#38BDF8',
    approxCount: 7563,
  },
  {
    id: 'abudawud',
    edition: 'ara-abudawud',
    url: `${CDN_BASE}/ara-abudawud.min.json`,
    arabicName: 'سنن أبي داود',
    shortName: 'أبو داود',
    author: 'الإمام سليمان بن الأشعث السجستاني',
    deathYear: '275 هـ',
    color: '#F2C94C',
    approxCount: 5274,
  },
  {
    id: 'tirmidhi',
    edition: 'ara-tirmidhi',
    url: `${CDN_BASE}/ara-tirmidhi.min.json`,
    arabicName: 'جامع الترمذي',
    shortName: 'الترمذي',
    author: 'الإمام محمد بن عيسى الترمذي',
    deathYear: '279 هـ',
    color: '#A78BFA',
    approxCount: 3998,
  },
  {
    id: 'nasai',
    edition: 'ara-nasai',
    url: `${CDN_BASE}/ara-nasai.min.json`,
    arabicName: 'سنن النسائي',
    shortName: 'النسائي',
    author: 'الإمام أحمد بن شعيب النسائي',
    deathYear: '303 هـ',
    color: '#F472B6',
    approxCount: 5765,
  },
  {
    id: 'ibnmajah',
    edition: 'ara-ibnmajah',
    url: `${CDN_BASE}/ara-ibnmajah.min.json`,
    arabicName: 'سنن ابن ماجه',
    shortName: 'ابن ماجه',
    author: 'الإمام محمد بن يزيد بن ماجه القزويني',
    deathYear: '273 هـ',
    color: '#FB923C',
    approxCount: 4343,
  },
]

export const SIX_BOOK_SOURCE_MAP: Record<SixBookId, HadithBookSource> = SIX_BOOK_SOURCES.reduce(
  (acc, item) => {
    acc[item.id] = item
    return acc
  },
  {} as Record<SixBookId, HadithBookSource>
)

interface RawFawazHadith {
  hadithnumber?: number
  arabicnumber?: number
  text?: string
  grades?: Array<{ name?: string; grade?: string }>
  reference?: { book?: number; hadith?: number }
}

interface RawFawazResponse {
  metadata?: {
    name?: string
    sections?: Record<string, string>
  }
  hadiths?: RawFawazHadith[]
}

export interface LoadedHadithBookResult extends CachedHadithBook {
  bookId: SixBookId
  fromCache: boolean
}

export interface RealHadithMatch {
  bookId: SixBookId
  bookName: string
  bookShortName: string
  bookColor: string
  entry: RealHadithEntry
}

// Fast in-memory cache (avoids re-reading IndexedDB on every narrator click)
const memoryBookCache = new Map<SixBookId, CachedHadithBook>()
const memoryNormIndex = new Map<SixBookId, string[]>()
const inflightFetches = new Map<SixBookId, Promise<LoadedHadithBookResult>>()

function buildNormIndex(bookId: SixBookId, hadiths: RealHadithEntry[]): string[] {
  const cached = memoryNormIndex.get(bookId)
  if (cached && cached.length === hadiths.length) return cached
  const norm = hadiths.map((h) => normalizeArabic(h.text))
  memoryNormIndex.set(bookId, norm)
  return norm
}

function cleanHadithText(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/‏/g, '')
    .trim()
}

function mapGraderNameArabic(name?: string): string | undefined {
  if (!name) return undefined
  if (/albani/i.test(name)) return 'الألباني'
  if (/zubair|ali zai/i.test(name)) return 'الزبير علي زئي'
  if (/arnaout|arnaut|shu'?aib/i.test(name)) return 'الأرنؤوط'
  if (/abu\s*dawud/i.test(name)) return 'أبو داود'
  if (/tirmidhi/i.test(name)) return 'الترمذي'
  if (/ibn\s*hajar/i.test(name)) return 'ابن حجر'
  if (/darussalam/i.test(name)) return 'دار السلام'
  return undefined
}

function mapGradeArabic(rawGrade: string): string | undefined {
  const g = rawGrade.trim()
  if (!g) return undefined
  // Check negative/weak grades and compound grades BEFORE single tokens
  // so nuanced or weak rulings are never flattened to bare "صحيح".
  if (/fabricated|mawdu|batil/i.test(g)) return 'موضوع'
  if (/not\s+sahih|non[\s-]+sahih|unauthentic/i.test(g)) return 'غير صحيح'
  if (/da'?if\s+jiddan|very\s+weak/i.test(g)) return 'ضعيف جداً'
  if (/da'?if|weak/i.test(g)) return 'ضعيف'
  if (/munkar/i.test(g)) return 'منكر'
  if (/shadh|shadhdh/i.test(g)) return 'شاذ'
  if (/mudtarib/i.test(g)) return 'مضطرب'
  if (/mursal/i.test(g)) return 'مرسل'
  if (/munqati/i.test(g)) return 'منقطع'
  if (/hasan\s+sahih\s+gharib/i.test(g)) return 'حسن صحيح غريب'
  if (/hasan\s+sahih/i.test(g)) return 'حسن صحيح'
  if (/sahih\s+gharib/i.test(g)) return 'صحيح غريب'
  if (/hasan\s+gharib/i.test(g)) return 'حسن غريب'
  if (/sahih\s+lighairihi|sahih\s+li\s*ghairihi/i.test(g)) return 'صحيح لغيره'
  if (/hasan\s+lighairihi|hasan\s+li\s*ghairihi/i.test(g)) return 'حسن لغيره'
  if (/^sahih(\s+isnad|\s+by|\s*$|\s+-\s*)/i.test(g)) return 'صحيح'
  if (/^hasan(\s+isnad|\s+by|\s*$|\s+-\s*)/i.test(g)) return 'حسن'
  if (/gharib/i.test(g)) return 'غريب'
  if (/mutawatir/i.test(g)) return 'متواتر'
  return undefined
}

function pickBestGrade(grades?: Array<{ name?: string; grade?: string }>): string | undefined {
  if (!grades || grades.length === 0) return undefined
  // Only return a grade when BOTH a recognized scholar/source name AND a valid grade are documented
  const attributed = grades.filter((g) => g.grade && mapGraderNameArabic(g.name) && mapGradeArabic(g.grade))
  if (attributed.length === 0) return undefined
  const preferred = attributed.find((g) => g.name && /albani|zubair|arnaut|arnaout/i.test(g.name))
  const chosen = preferred ?? attributed[0]
  const grader = mapGraderNameArabic(chosen.name)
  const label = mapGradeArabic(chosen.grade!)
  if (!grader || !label) return undefined
  return `حكم ${grader}: ${label}`
}

export async function getCachedSixBookIds(): Promise<SixBookId[]> {
  const validIds = new Set<string>(SIX_BOOK_SOURCES.map((s) => s.id))
  const inMemory = Array.from(memoryBookCache.keys())
  try {
    const dbKeys = await getCachedHadithBookIds()
    const merged = new Set<SixBookId>(inMemory)
    for (const k of dbKeys) {
      if (validIds.has(k)) merged.add(k as SixBookId)
    }
    return Array.from(merged)
  } catch {
    return inMemory
  }
}

export function getLoadedBookFromMemory(bookId: SixBookId): CachedHadithBook | null {
  return memoryBookCache.get(bookId) ?? null
}

/**
 * Fetches a complete Arabic book from IndexedDB cache or jsDelivr CDN (fawazahmed0/hadith-api).
 * Deduplicates concurrent calls for the same book.
 */
export async function fetchSixBookHadiths(
  bookId: SixBookId,
  options?: { forceRefresh?: boolean; signal?: AbortSignal }
): Promise<LoadedHadithBookResult> {
  const source = SIX_BOOK_SOURCE_MAP[bookId]
  if (!options?.forceRefresh) {
    const mem = memoryBookCache.get(bookId)
    if (mem && mem.hadiths.length > 0) {
      return { ...mem, bookId, fromCache: true }
    }

    try {
      const dbEntry = await getCachedHadithBook(bookId)
      if (dbEntry && dbEntry.hadiths.length > 0) {
        memoryBookCache.set(bookId, dbEntry)
        return { ...dbEntry, bookId, fromCache: true }
      }
    } catch {
      // Proceed to CDN fetch if IndexedDB read fails
    }
  }

  const existing = inflightFetches.get(bookId)
  if (existing && !options?.forceRefresh) {
    return existing
  }

  const promise = (async (): Promise<LoadedHadithBookResult> => {
    const res = await fetch(source.url, { signal: options?.signal })
    if (!res.ok) {
      throw new Error(`تعذر تحميل ${source.arabicName} (رمز ${res.status})`)
    }
    const json = (await res.json()) as RawFawazResponse
    const rawList = Array.isArray(json.hadiths) ? json.hadiths : []

    const hadiths: RealHadithEntry[] = []
    for (let i = 0; i < rawList.length; i++) {
      const item = rawList[i]
      const text = typeof item.text === 'string' ? cleanHadithText(item.text) : ''
      if (!text) continue
      const num = typeof item.hadithnumber === 'number' ? item.hadithnumber : i + 1
      const entry: RealHadithEntry = {
        num,
        text,
      }
      if (typeof item.arabicnumber === 'number' && item.arabicnumber !== num) {
        entry.arabicNum = item.arabicnumber
      }
      if (item.reference?.book !== undefined) entry.refBook = item.reference.book
      if (item.reference?.hadith !== undefined) entry.refHadith = item.reference.hadith
      const grade = pickBestGrade(item.grades)
      if (grade) entry.grade = grade
      hadiths.push(entry)
    }

    const sections: Record<string, string> = {}
    if (json.metadata?.sections && typeof json.metadata.sections === 'object') {
      for (const [k, v] of Object.entries(json.metadata.sections)) {
        if (typeof v === 'string' && v.trim()) sections[k] = v.trim()
      }
    }

    const cachedEntry: CachedHadithBook = {
      bookId,
      arabicName: source.arabicName,
      totalCount: hadiths.length,
      sections,
      hadiths,
      cachedAt: Date.now(),
    }

    memoryBookCache.set(bookId, cachedEntry)
    memoryNormIndex.delete(bookId)

    // Store persistently in IndexedDB (non-blocking if quota complains)
    void putCachedHadithBook(cachedEntry).catch(() => {
      // gracefully degrade to memory cache only
    })

    return { ...cachedEntry, bookId, fromCache: false }
  })()

  inflightFetches.set(bookId, promise)
  try {
    return await promise
  } finally {
    inflightFetches.delete(bookId)
  }
}

/**
 * Searches real Arabic hadiths inside a loaded book (or filtered by section number).
 * Uses cached normalized Arabic strings for instant sub-15ms search across 7,500+ hadiths.
 */
export function searchRealHadithsInBook(
  bookId: SixBookId,
  hadiths: RealHadithEntry[],
  query: string,
  options?: { limit?: number; sectionNumber?: number | null }
): { totalMatches: number; items: RealHadithEntry[] } {
  const limit = options?.limit ?? 80
  const sectionFilter = options?.sectionNumber ?? null
  const q = normalizeArabic(query)

  const items: RealHadithEntry[] = []
  let totalMatches = 0

  if (!q) {
    for (let i = 0; i < hadiths.length; i++) {
      const h = hadiths[i]
      if (sectionFilter !== null && h.refBook !== sectionFilter) continue
      totalMatches += 1
      if (items.length < limit) items.push(h)
    }
    return { totalMatches, items }
  }

  // Exact number search support (e.g. typing "1234")
  const numericQuery = /^\d+$/.test(query.trim()) ? Number(query.trim()) : null
  const normList = buildNormIndex(bookId, hadiths)

  for (let i = 0; i < hadiths.length; i++) {
    const h = hadiths[i]
    if (sectionFilter !== null && h.refBook !== sectionFilter) continue
    const matchesNumber =
      numericQuery !== null &&
      (h.num === numericQuery || h.arabicNum === numericQuery || h.refHadith === numericQuery)
    const matchesText = normList[i]?.includes(q)
    if (matchesNumber || matchesText) {
      totalMatches += 1
      if (items.length < limit) items.push(h)
    }
  }

  return { totalMatches, items }
}

/**
 * Matches real Arabic hadiths from a loaded book against a narrator's search aliases.
 * Returns both total matched count and paginated preview list.
 */
export function matchHadithsForNarrator(
  bookId: SixBookId,
  hadiths: RealHadithEntry[],
  searchTerms: string[],
  extraFilterQuery = '',
  limit = 60
): { totalMatches: number; items: RealHadithEntry[] } {
  const normTerms = searchTerms
    .map((t) => normalizeArabic(t))
    .filter((t) => t.length >= 2)
  if (normTerms.length === 0) {
    return { totalMatches: 0, items: [] }
  }

  const normExtra = normalizeArabic(extraFilterQuery)
  const normList = buildNormIndex(bookId, hadiths)
  const items: RealHadithEntry[] = []
  let totalMatches = 0

  for (let i = 0; i < hadiths.length; i++) {
    const textNorm = normList[i]
    if (!textNorm) continue
    // Most authentic narrator mentions occur inside the isnad (first ~320 chars)
    let hit = false
    for (let t = 0; t < normTerms.length; t++) {
      if (textNorm.includes(normTerms[t])) {
        hit = true
        break
      }
    }
    if (!hit) continue
    if (normExtra && !textNorm.includes(normExtra)) continue
    totalMatches += 1
    if (items.length < limit) items.push(hadiths[i])
  }

  return { totalMatches, items }
}

/**
 * Builds clean search aliases for a narrator so clicking any node in the cosmic map
 * matches authentic Arabic isnad mentions in the Six Books.
 */
export function buildNarratorSearchTerms(
  name: string,
  shortName: string,
  customTerms?: string[]
): string[] {
  if (customTerms && customTerms.length > 0) return customTerms

  const terms = new Set<string>()
  const cleanShort = shortName
    .replace(/^الإمام\s+/, '')
    .replace(/\s+رضي الله.*$/, '')
    .replace(/\s+عليه السلام$/, '')
    .trim()
  const cleanFull = name
    .replace(/\s*\(.*?\)\s*/g, ' ')
    .replace(/\s+رضي الله.*$/, '')
    .replace(/^الإمام\s+/, '')
    .trim()

  if (cleanShort.length >= 3) {
    terms.add(cleanShort)
    // Genitive Arabic form in isnads: "أبو" -> "أبي"
    if (cleanShort.startsWith('أبو ')) {
      terms.add(cleanShort.replace(/^أبو /, 'أبي '))
      terms.add(cleanShort.replace(/^أبو /, 'أبا '))
    }
  }
  if (cleanFull.length >= 4 && cleanFull.length <= 36) {
    terms.add(cleanFull)
    if (cleanFull.startsWith('أبو ')) {
      terms.add(cleanFull.replace(/^أبو /, 'أبي '))
    }
  }

  // Prophet ﷺ matches almost every hadith
  if (cleanShort.includes('النبي') || name.includes('رسول الله')) {
    return ['رسول الله', 'النبي']
  }

  return Array.from(terms)
}
