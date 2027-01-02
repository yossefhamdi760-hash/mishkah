import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { buildSeedData } from '../data/seedBooks'
import type {
  Book,
  BookContent,
  CachedSurah,
  HifzModeId,
  HifzModeProgress,
  HifzRating,
  HifzReviewItem,
  HifzTelemetryEvent,
  HifzWeakAyahStat,
  Highlight,
  KhatmahPlan,
  OfflineSurahMeta,
  QuranBookmark,
  ReaderSettings,
  WorshipDayLog,
} from '../types'

interface MishkahDB extends DBSchema {
  books: {
    key: string
    value: Book
    indexes: { 'by-last-opened': number }
  }
  bookContents: {
    key: string
    value: BookContent
  }
  highlights: {
    key: string
    value: Highlight
    indexes: {
      'by-book': string
      'by-created': number
    }
  }
  settings: {
    key: string
    value: { key: string; value: unknown }
  }
  quranSurahs: {
    key: number
    value: CachedSurah
  }
  quranTafsirs: {
    key: number
    value: { surahNumber: number; ayahs: Record<number, string>; cachedAt: number }
  }
  quranBookmarks: {
    key: string
    value: QuranBookmark
    indexes: { 'by-created': number }
  }
  worshipLogs: {
    key: string
    value: WorshipDayLog
  }
  hadithBooks: {
    key: string
    value: CachedHadithBook
  }
  hifzReviews: {
    key: string
    value: HifzReviewItem
    indexes: {
      'by-next-review': number
      'by-surah': number
    }
  }
  hifzProgress: {
    key: string
    value: HifzModeProgress
    indexes: {
      'by-surah': number
    }
  }
  hifzTelemetry: {
    key: string
    value: HifzTelemetryEvent
    indexes: {
      'by-timestamp': number
    }
  }
  hifzWeakAyahs: {
    key: string
    value: HifzWeakAyahStat
    indexes: {
      'by-score': number
    }
  }
  offlineSurahAudio: {
    key: string
    value: OfflineSurahMeta
  }
}

export interface RealHadithEntry {
  num: number
  arabicNum?: number
  refBook?: number
  refHadith?: number
  text: string
  grade?: string
}

export interface CachedHadithBook {
  bookId: string
  arabicName: string
  totalCount: number
  sections: Record<string, string>
  hadiths: RealHadithEntry[]
  cachedAt: number
}

const DB_NAME = 'mishkah-db'
const DB_VERSION = 7
const SETTINGS_KEY = 'reader-settings'
const SEEDED_KEY = 'initial-seed-v1'
const KHATMAH_KEY = 'quran-khatmah-plan'

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  theme: 'obsidian',
  fontFamily: 'amiri',
  fontSize: 21,
  lineHeight: 2.0,
  maxWidth: 700,
  textAlign: 'justify',
  focusMode: false,
  timerMinutes: 25,
  readingMode: 'scroll',
  numeralSystem: 'arabic',
}

let dbPromise: Promise<IDBPDatabase<MishkahDB>> | null = null

function getDb(): Promise<IDBPDatabase<MishkahDB>> {
  if (!dbPromise) {
    dbPromise = openDB<MishkahDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('books')) {
          const booksStore = db.createObjectStore('books', { keyPath: 'id' })
          booksStore.createIndex('by-last-opened', 'lastOpenedAt')
        }
        if (!db.objectStoreNames.contains('bookContents')) {
          db.createObjectStore('bookContents', { keyPath: 'bookId' })
        }
        if (!db.objectStoreNames.contains('highlights')) {
          const hlStore = db.createObjectStore('highlights', { keyPath: 'id' })
          hlStore.createIndex('by-book', 'bookId')
          hlStore.createIndex('by-created', 'createdAt')
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' })
        }
        if (!db.objectStoreNames.contains('quranSurahs')) {
          db.createObjectStore('quranSurahs', { keyPath: 'surahNumber' })
        }
        if (!db.objectStoreNames.contains('quranTafsirs')) {
          db.createObjectStore('quranTafsirs', { keyPath: 'surahNumber' })
        }
        if (!db.objectStoreNames.contains('quranBookmarks')) {
          const qb = db.createObjectStore('quranBookmarks', { keyPath: 'id' })
          qb.createIndex('by-created', 'createdAt')
        }
        if (!db.objectStoreNames.contains('worshipLogs')) {
          db.createObjectStore('worshipLogs', { keyPath: 'dateKey' })
        }
        if (!db.objectStoreNames.contains('hadithBooks')) {
          db.createObjectStore('hadithBooks', { keyPath: 'bookId' })
        }
        if (!db.objectStoreNames.contains('hifzReviews')) {
          const hr = db.createObjectStore('hifzReviews', { keyPath: 'id' })
          hr.createIndex('by-next-review', 'nextReviewAt')
          hr.createIndex('by-surah', 'surahNumber')
        }
        if (!db.objectStoreNames.contains('hifzProgress')) {
          const hp = db.createObjectStore('hifzProgress', { keyPath: 'id' })
          hp.createIndex('by-surah', 'surahNumber')
        }
        if (!db.objectStoreNames.contains('hifzTelemetry')) {
          const ht = db.createObjectStore('hifzTelemetry', { keyPath: 'id' })
          ht.createIndex('by-timestamp', 'timestamp')
        }
        if (!db.objectStoreNames.contains('hifzWeakAyahs')) {
          const hw = db.createObjectStore('hifzWeakAyahs', { keyPath: 'id' })
          hw.createIndex('by-score', 'weaknessScore')
        }
        if (!db.objectStoreNames.contains('offlineSurahAudio')) {
          db.createObjectStore('offlineSurahAudio', { keyPath: 'key' })
        }
      },
    })
  }
  return dbPromise
}

export async function initAndSeedDb(): Promise<{
  books: Book[]
  highlights: Highlight[]
  settings: ReaderSettings
}> {
  const db = await getDb()
  const seededFlag = await db.get('settings', SEEDED_KEY)

  if (!seededFlag) {
    const seed = buildSeedData()
    const tx = db.transaction(['books', 'bookContents', 'highlights', 'settings'], 'readwrite')
    for (const book of seed.books) {
      await tx.objectStore('books').put(book)
    }
    for (const content of seed.contents) {
      await tx.objectStore('bookContents').put(content)
    }
    for (const hl of seed.highlights) {
      await tx.objectStore('highlights').put(hl)
    }
    await tx.objectStore('settings').put({ key: SEEDED_KEY, value: true })
    await tx.objectStore('settings').put({ key: SETTINGS_KEY, value: DEFAULT_READER_SETTINGS })
    await tx.done
  }

  const [books, highlights, storedSettings] = await Promise.all([
    getAllBooks(),
    getAllHighlights(),
    getReaderSettings(),
  ])

  return { books, highlights, settings: storedSettings }
}

export async function getAllBooks(): Promise<Book[]> {
  const db = await getDb()
  const books = await db.getAll('books')
  return books.sort((a, b) => {
    const aTime = a.lastOpenedAt ?? 0
    const bTime = b.lastOpenedAt ?? 0
    if (bTime !== aTime) return bTime - aTime
    return b.createdAt - a.createdAt
  })
}

export async function getBookContent(bookId: string): Promise<BookContent | undefined> {
  const db = await getDb()
  return db.get('bookContents', bookId)
}

export async function addBookWithContent(book: Book, content: BookContent): Promise<void> {
  const db = await getDb()
  const tx = db.transaction(['books', 'bookContents'], 'readwrite')
  await tx.objectStore('books').put(book)
  await tx.objectStore('bookContents').put(content)
  await tx.done
}

export async function updateBookProgress(
  bookId: string,
  progressBlockIndex: number,
  progressPercent: number,
  lastOpenedAt = Date.now()
): Promise<Book | null> {
  const db = await getDb()
  const book = await db.get('books', bookId)
  if (!book) return null
  const updated: Book = {
    ...book,
    progressBlockIndex,
    progressPercent: Math.max(0, Math.min(100, Math.round(progressPercent))),
    lastOpenedAt,
  }
  await db.put('books', updated)
  return updated
}

export async function deleteBook(bookId: string): Promise<void> {
  const db = await getDb()
  const tx = db.transaction(['books', 'bookContents', 'highlights'], 'readwrite')
  await tx.objectStore('books').delete(bookId)
  await tx.objectStore('bookContents').delete(bookId)
  const hlIndex = tx.objectStore('highlights').index('by-book')
  let cursor = await hlIndex.openCursor(IDBKeyRange.only(bookId))
  while (cursor) {
    await cursor.delete()
    cursor = await cursor.continue()
  }
  await tx.done
}

export async function getAllHighlights(): Promise<Highlight[]> {
  const db = await getDb()
  const list = await db.getAll('highlights')
  return list.sort((a, b) => b.createdAt - a.createdAt)
}

export async function saveHighlight(highlight: Highlight): Promise<void> {
  const db = await getDb()
  await db.put('highlights', highlight)
}

export async function deleteHighlight(id: string): Promise<void> {
  const db = await getDb()
  await db.delete('highlights', id)
}

export async function getReaderSettings(): Promise<ReaderSettings> {
  const db = await getDb()
  const record = await db.get('settings', SETTINGS_KEY)
  if (!record || !record.value || typeof record.value !== 'object') {
    return DEFAULT_READER_SETTINGS
  }
  return { ...DEFAULT_READER_SETTINGS, ...(record.value as Partial<ReaderSettings>) }
}

export async function saveReaderSettings(settings: ReaderSettings): Promise<void> {
  const db = await getDb()
  await db.put('settings', { key: SETTINGS_KEY, value: settings })
}

/* =========================================================
   Quran IndexedDB Caching & Bookmarks
   ========================================================= */

export async function getCachedSurah(surahNumber: number): Promise<CachedSurah | undefined> {
  const db = await getDb()
  return db.get('quranSurahs', surahNumber)
}

export async function getCachedSurahNumbers(): Promise<number[]> {
  const db = await getDb()
  const keys = await db.getAllKeys('quranSurahs')
  return keys.map(Number)
}

export async function putCachedSurah(entry: CachedSurah): Promise<void> {
  const db = await getDb()
  await db.put('quranSurahs', entry)
}

export async function getCachedTafsir(
  surahNumber: number
): Promise<{ surahNumber: number; ayahs: Record<number, string>; cachedAt: number } | undefined> {
  const db = await getDb()
  return db.get('quranTafsirs', surahNumber)
}

export async function putCachedTafsir(
  surahNumber: number,
  ayahs: Record<number, string>
): Promise<void> {
  const db = await getDb()
  await db.put('quranTafsirs', { surahNumber, ayahs, cachedAt: Date.now() })
}

export async function getAllQuranBookmarks(): Promise<QuranBookmark[]> {
  const db = await getDb()
  const list = await db.getAll('quranBookmarks')
  return list.sort((a, b) => b.createdAt - a.createdAt)
}

export async function saveQuranBookmark(bookmark: QuranBookmark): Promise<void> {
  const db = await getDb()
  await db.put('quranBookmarks', bookmark)
}

export async function deleteQuranBookmark(id: string): Promise<void> {
  const db = await getDb()
  await db.delete('quranBookmarks', id)
}

export async function searchCachedSurahs(query: string): Promise<
  Array<{
    surahNumber: number
    surahName: string
    ayahNumberInSurah: number
    globalAyahNumber: number
    text: string
  }>
> {
  const db = await getDb()
  const all = await db.getAll('quranSurahs')
  const normalize = (s: string) =>
    s
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .trim()
  const normQ = normalize(query)
  if (!normQ) return []

  const results: Array<{
    surahNumber: number
    surahName: string
    ayahNumberInSurah: number
    globalAyahNumber: number
    text: string
  }> = []

  for (const s of all) {
    for (const a of s.ayahs) {
      if (normalize(a.text).includes(normQ)) {
        results.push({
          surahNumber: s.surahNumber,
          surahName: s.meta.name,
          ayahNumberInSurah: a.numberInSurah,
          globalAyahNumber: a.number,
          text: a.text,
        })
        if (results.length >= 60) return results
      }
    }
  }
  return results
}

export async function getSettingValue<T>(key: string, fallback: T): Promise<T> {
  const db = await getDb()
  const rec = await db.get('settings', key)
  if (!rec || rec.value === undefined) return fallback
  return rec.value as T
}

export async function setSettingValue<T>(key: string, value: T): Promise<void> {
  const db = await getDb()
  await db.put('settings', { key, value })
}

/* =========================================================
   Worship Logs (إنجازي ووردي) & Khatmah Planner
   ========================================================= */

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function createEmptyWorshipLog(dateKey: string): WorshipDayLog {
  return {
    dateKey,
    ayahsRead: 0,
    pagesRead: 0,
    adhkarCompleted: [],
    tasbeehCount: 0,
    fasted: false,
    readSurahsToday: [],
    updatedAt: Date.now(),
  }
}

export async function getWorshipLog(dateKey = getLocalDateKey()): Promise<WorshipDayLog> {
  const db = await getDb()
  const existing = await db.get('worshipLogs', dateKey)
  return existing ?? createEmptyWorshipLog(dateKey)
}

export async function getAllWorshipLogs(): Promise<WorshipDayLog[]> {
  const db = await getDb()
  const all = await db.getAll('worshipLogs')
  return all.sort((a, b) => a.dateKey.localeCompare(b.dateKey))
}

export async function putWorshipLog(log: WorshipDayLog): Promise<WorshipDayLog> {
  const db = await getDb()
  const updated: WorshipDayLog = { ...log, updatedAt: Date.now() }
  await db.put('worshipLogs', updated)
  return updated
}

export async function logQuranReading(params: {
  surahNumber: number
  ayahsCount: number
  pagesCount: number
}): Promise<WorshipDayLog> {
  const dateKey = getLocalDateKey()
  const current = await getWorshipLog(dateKey)
  const readSet = new Set(current.readSurahsToday ?? [])
  const isNewSurahToday = !readSet.has(params.surahNumber)
  readSet.add(params.surahNumber)

  // Avoid inflating counts if the user opens the exact same surah repeatedly within the same day
  const updated: WorshipDayLog = {
    ...current,
    ayahsRead: current.ayahsRead + (isNewSurahToday ? Math.max(0, params.ayahsCount) : 0),
    pagesRead: current.pagesRead + (isNewSurahToday ? Math.max(0, params.pagesCount) : 0),
    readSurahsToday: Array.from(readSet),
    updatedAt: Date.now(),
  }
  await putWorshipLog(updated)
  window.dispatchEvent(new CustomEvent('mishkah:worship-updated', { detail: updated }))
  return updated
}

export async function logManualQuranProgress(ayahsDelta: number, pagesDelta: number): Promise<WorshipDayLog> {
  const dateKey = getLocalDateKey()
  const current = await getWorshipLog(dateKey)
  const updated: WorshipDayLog = {
    ...current,
    ayahsRead: Math.max(0, current.ayahsRead + ayahsDelta),
    pagesRead: Math.max(0, current.pagesRead + pagesDelta),
    updatedAt: Date.now(),
  }
  await putWorshipLog(updated)
  window.dispatchEvent(new CustomEvent('mishkah:worship-updated', { detail: updated }))
  return updated
}

export async function logAdhkarCompletion(categoryId: string): Promise<WorshipDayLog> {
  const dateKey = getLocalDateKey()
  const current = await getWorshipLog(dateKey)
  const set = new Set(current.adhkarCompleted)
  set.add(categoryId)
  const updated: WorshipDayLog = {
    ...current,
    adhkarCompleted: Array.from(set),
    updatedAt: Date.now(),
  }
  await putWorshipLog(updated)
  window.dispatchEvent(new CustomEvent('mishkah:worship-updated', { detail: updated }))
  return updated
}

export async function logTasbeehIncrement(delta: number): Promise<WorshipDayLog> {
  const dateKey = getLocalDateKey()
  const current = await getWorshipLog(dateKey)
  const updated: WorshipDayLog = {
    ...current,
    tasbeehCount: Math.max(0, current.tasbeehCount + delta),
    updatedAt: Date.now(),
  }
  await putWorshipLog(updated)
  window.dispatchEvent(new CustomEvent('mishkah:worship-updated', { detail: updated }))
  return updated
}

export async function toggleFastingDay(
  dateKey = getLocalDateKey(),
  isWhiteDay = false
): Promise<WorshipDayLog> {
  const current = await getWorshipLog(dateKey)
  const nextFasted = !current.fasted
  const updated: WorshipDayLog = {
    ...current,
    fasted: nextFasted,
    isWhiteDay: nextFasted ? (isWhiteDay || current.isWhiteDay) : current.isWhiteDay,
    updatedAt: Date.now(),
  }
  await putWorshipLog(updated)
  window.dispatchEvent(new CustomEvent('mishkah:worship-updated', { detail: updated }))
  return updated
}

export async function getKhatmahPlan(): Promise<KhatmahPlan | null> {
  const rec = await getSettingValue<KhatmahPlan | null>(KHATMAH_KEY, null)
  return rec
}

export async function saveKhatmahPlan(plan: KhatmahPlan | null): Promise<void> {
  await setSettingValue(KHATMAH_KEY, plan)
  window.dispatchEvent(new CustomEvent('mishkah:khatmah-updated', { detail: plan }))
}

/* =========================================================
   Nine Books Real Hadith IndexedDB Cache
   ========================================================= */

export async function getCachedHadithBook(bookId: string): Promise<CachedHadithBook | undefined> {
  const db = await getDb()
  return db.get('hadithBooks', bookId)
}

export async function putCachedHadithBook(entry: CachedHadithBook): Promise<void> {
  const db = await getDb()
  await db.put('hadithBooks', entry)
}

export async function getCachedHadithBookIds(): Promise<string[]> {
  const db = await getDb()
  const keys = await db.getAllKeys('hadithBooks')
  return keys.map(String)
}

export async function clearCachedHadithBook(bookId: string): Promise<void> {
  const db = await getDb()
  await db.delete('hadithBooks', bookId)
}

/* =========================================================
   Hifz Spaced Repetition (المراجعة المتباعدة المحلية)
   ========================================================= */

export function makeHifzReviewId(surahNumber: number, fromAyah: number, toAyah: number): string {
  return `${surahNumber}:${fromAyah}-${toAyah}`
}

const DAY_MS = 24 * 60 * 60 * 1000

export function computeNextSpacedReview(
  existing: HifzReviewItem | undefined,
  params: {
    surahNumber: number
    surahName: string
    fromAyah: number
    toAyah: number
    rating: HifzRating
  }
): HifzReviewItem {
  const now = Date.now()
  const prevEase = existing?.easeFactor ?? 2.5
  const prevInterval = existing?.intervalDays ?? 0
  const prevReps = existing?.reps ?? 0
  const prevSessions = existing?.totalSessions ?? 0

  let easeFactor = prevEase
  let intervalDays = 1
  let reps = prevReps
  let nextReviewAt = now

  if (params.rating === 'hard') {
    reps = 0
    intervalDays = 0.5 // Due again soon (12 hours) & prioritized immediately in Today's Review
    easeFactor = Math.max(1.3, Number((prevEase - 0.2).toFixed(2)))
    nextReviewAt = now + 2 * 60 * 60 * 1000 // Show again in 2 hours / stays in today's weak list
  } else if (params.rating === 'review') {
    reps = Math.max(1, prevReps)
    intervalDays = prevInterval < 1 ? 1 : Math.min(7, Math.max(1, Math.round(prevInterval * 1.25)))
    easeFactor = Math.max(1.4, Number((prevEase - 0.08).toFixed(2)))
    nextReviewAt = now + intervalDays * DAY_MS
  } else {
    // mastered
    reps = prevReps + 1
    if (reps === 1) intervalDays = 3
    else if (reps === 2) intervalDays = 7
    else intervalDays = Math.min(60, Math.round(Math.max(3, prevInterval) * prevEase))
    easeFactor = Math.min(3.0, Number((prevEase + 0.1).toFixed(2)))
    nextReviewAt = now + intervalDays * DAY_MS
  }

  return {
    id: makeHifzReviewId(params.surahNumber, params.fromAyah, params.toAyah),
    surahNumber: params.surahNumber,
    surahName: params.surahName,
    fromAyah: params.fromAyah,
    toAyah: params.toAyah,
    rating: params.rating,
    easeFactor,
    intervalDays,
    reps,
    totalSessions: prevSessions + 1,
    nextReviewAt,
    lastReviewedAt: now,
    updatedAt: now,
  }
}

export async function getAllHifzReviews(): Promise<HifzReviewItem[]> {
  const db = await getDb()
  const all = await db.getAll('hifzReviews')
  const ratingRank: Record<HifzRating, number> = { hard: 0, review: 1, mastered: 2 }
  return all.sort((a, b) => {
    const rankDiff = ratingRank[a.rating] - ratingRank[b.rating]
    if (a.nextReviewAt !== b.nextReviewAt) return a.nextReviewAt - b.nextReviewAt
    if (rankDiff !== 0) return rankDiff
    return b.lastReviewedAt - a.lastReviewedAt
  })
}

export async function getHifzReviewById(id: string): Promise<HifzReviewItem | undefined> {
  const db = await getDb()
  return db.get('hifzReviews', id)
}

export async function recordHifzReview(params: {
  surahNumber: number
  surahName: string
  fromAyah: number
  toAyah: number
  rating: HifzRating
}): Promise<HifzReviewItem> {
  const db = await getDb()
  const id = makeHifzReviewId(params.surahNumber, params.fromAyah, params.toAyah)
  const existing = await db.get('hifzReviews', id)
  const next = computeNextSpacedReview(existing, params)
  await db.put('hifzReviews', next)
  window.dispatchEvent(new CustomEvent('mishkah:hifz-updated', { detail: next }))
  return next
}

export async function deleteHifzReview(id: string): Promise<void> {
  const db = await getDb()
  await db.delete('hifzReviews', id)
  window.dispatchEvent(new CustomEvent('mishkah:hifz-updated'))
}

export async function getHifzModeProgressForSurah(surahNumber: number): Promise<HifzModeProgress[]> {
  const db = await getDb()
  const idx = db.transaction('hifzProgress').store.index('by-surah')
  return idx.getAll(IDBKeyRange.only(surahNumber))
}

export async function getAllHifzModeProgress(): Promise<HifzModeProgress[]> {
  const db = await getDb()
  return db.getAll('hifzProgress')
}

export async function recordHifzModeSession(params: {
  surahNumber: number
  mode: HifzModeId
  correct: number
  total: number
}): Promise<HifzModeProgress> {
  const db = await getDb()
  const id = `${params.surahNumber}:${params.mode}`
  const existing = await db.get('hifzProgress', id)
  const safeTotal = Math.max(1, params.total)
  const accuracy = Math.round(Math.max(0, Math.min(1, params.correct / safeTotal)) * 100)
  const next: HifzModeProgress = {
    id,
    surahNumber: params.surahNumber,
    mode: params.mode,
    sessionsCompleted: (existing?.sessionsCompleted ?? 0) + 1,
    bestAccuracy: Math.max(existing?.bestAccuracy ?? 0, accuracy),
    lastAccuracy: accuracy,
    totalCorrect: (existing?.totalCorrect ?? 0) + params.correct,
    totalAttempts: (existing?.totalAttempts ?? 0) + safeTotal,
    updatedAt: Date.now(),
  }
  await db.put('hifzProgress', next)
  window.dispatchEvent(new CustomEvent('mishkah:hifz-updated'))
  return next
}

/* =========================================================
   Smart Local Learning Profile Telemetry (Offline IndexedDB)
   ========================================================= */

const MAX_TELEMETRY_EVENTS = 300

function computeLocalWeaknessScore(stat: {
  attempts: number
  mistakes: number
  hintsUsed: number
  avgResponseMs: number
  lastSeenAt: number
}): number {
  const safeAttempts = Math.max(1, stat.attempts)
  const errorRate = stat.mistakes / safeAttempts
  const hintRate = Math.min(2, stat.hintsUsed / safeAttempts)
  const speedPenalty = Math.max(0, Math.min(1, (stat.avgResponseMs - 7000) / 18000))
  const hoursAgo = Math.max(0, (Date.now() - stat.lastSeenAt) / (1000 * 60 * 60))
  const recencyBoost = hoursAgo < 72 ? 1.15 : hoursAgo < 168 ? 1.0 : 0.82
  const raw = (errorRate * 65 + hintRate * 22 + speedPenalty * 13) * recencyBoost
  return Math.max(0, Math.min(100, Math.round(raw)))
}

export async function logHifzAttempt(params: {
  surahNumber: number
  surahName: string
  ayahNumber: number
  mode: HifzModeId
  correct: boolean
  responseMs: number
  hintsUsed?: number
}): Promise<void> {
  const db = await getDb()
  const now = Date.now()
  const clampedMs = Math.max(300, Math.min(30_000, Math.round(params.responseMs || 0)))
  const hints = Math.max(0, params.hintsUsed ?? 0)

  const event: HifzTelemetryEvent = {
    id: `ht-${now}-${Math.random().toString(36).slice(2, 7)}`,
    surahNumber: params.surahNumber,
    surahName: params.surahName,
    ayahNumber: params.ayahNumber,
    mode: params.mode,
    correct: params.correct,
    responseMs: clampedMs,
    hintsUsed: hints,
    timestamp: now,
  }

  const weakId = `${params.surahNumber}:${params.ayahNumber}`
  const existing = await db.get('hifzWeakAyahs', weakId)
  const prevAttempts = existing?.attempts ?? 0
  const nextAttempts = prevAttempts + 1
  const nextMistakes = (existing?.mistakes ?? 0) + (params.correct ? 0 : 1)
  const nextHints = (existing?.hintsUsed ?? 0) + hints
  const nextAvgMs = Math.round(
    ((existing?.avgResponseMs ?? clampedMs) * prevAttempts + clampedMs) / nextAttempts
  )
  const errorByMode: Partial<Record<HifzModeId, number>> = { ...(existing?.errorByMode ?? {}) }
  if (!params.correct || hints > 0) {
    errorByMode[params.mode] = (errorByMode[params.mode] ?? 0) + (params.correct ? 0.5 : 1)
  }

  const updatedWeak: HifzWeakAyahStat = {
    id: weakId,
    surahNumber: params.surahNumber,
    surahName: params.surahName,
    ayahNumber: params.ayahNumber,
    attempts: nextAttempts,
    mistakes: nextMistakes,
    hintsUsed: nextHints,
    avgResponseMs: nextAvgMs,
    errorByMode,
    weaknessScore: computeLocalWeaknessScore({
      attempts: nextAttempts,
      mistakes: nextMistakes,
      hintsUsed: nextHints,
      avgResponseMs: nextAvgMs,
      lastSeenAt: now,
    }),
    lastSeenAt: now,
  }

  const tx = db.transaction(['hifzTelemetry', 'hifzWeakAyahs'], 'readwrite')
  await tx.objectStore('hifzTelemetry').put(event)
  await tx.objectStore('hifzWeakAyahs').put(updatedWeak)

  // Periodically prune telemetry store (rolling window of latest 300 events) to avoid scanning on every tap
  if (Math.random() < 0.1) {
    const allKeysCount = await tx.objectStore('hifzTelemetry').count()
    if (allKeysCount > MAX_TELEMETRY_EVENTS) {
      const excess = allKeysCount - MAX_TELEMETRY_EVENTS
      let cursor = await tx.objectStore('hifzTelemetry').index('by-timestamp').openCursor()
      let deleted = 0
      while (cursor && deleted < excess) {
        await cursor.delete()
        deleted += 1
        cursor = await cursor.continue()
      }
    }
  }
  await tx.done
  window.dispatchEvent(new CustomEvent('mishkah:hifz-profile-updated'))
}

export async function getHifzLearningProfileData(): Promise<{
  progressList: HifzModeProgress[]
  weakAyahs: HifzWeakAyahStat[]
  events: HifzTelemetryEvent[]
}> {
  const db = await getDb()
  const [progressList, weakAyahs, events] = await Promise.all([
    db.getAll('hifzProgress'),
    db.getAll('hifzWeakAyahs'),
    db.getAll('hifzTelemetry'),
  ])
  weakAyahs.sort((a, b) => b.weaknessScore - a.weaknessScore || b.lastSeenAt - a.lastSeenAt)
  events.sort((a, b) => b.timestamp - a.timestamp)
  return { progressList, weakAyahs, events }
}

/* =========================================================
   Offline Cache Metadata & Selective Cleanup Helpers
   ========================================================= */

export async function getAllOfflineSurahAudioMeta(): Promise<OfflineSurahMeta[]> {
  const db = await getDb()
  const list = await db.getAll('offlineSurahAudio')
  return list.sort((a, b) => b.downloadedAt - a.downloadedAt)
}

export async function getOfflineSurahAudioMeta(key: string): Promise<OfflineSurahMeta | undefined> {
  const db = await getDb()
  return db.get('offlineSurahAudio', key)
}

export async function putOfflineSurahAudioMeta(meta: OfflineSurahMeta): Promise<void> {
  const db = await getDb()
  await db.put('offlineSurahAudio', meta)
}

export async function deleteOfflineSurahAudioMeta(key: string): Promise<void> {
  const db = await getDb()
  await db.delete('offlineSurahAudio', key)
}

export async function getIndexedDbCacheStats(): Promise<{
  surahsCount: number
  tafsirsCount: number
  hadithBooksCount: number
  textBytesApprox: number
  hadithBytesApprox: number
}> {
  const db = await getDb()
  const [surahs, tafsirs, hadithBooks] = await Promise.all([
    db.getAll('quranSurahs'),
    db.getAll('quranTafsirs'),
    db.getAll('hadithBooks'),
  ])

  const estimateBytes = (val: unknown) => {
    try {
      return new Blob([JSON.stringify(val)]).size
    } catch {
      return 0
    }
  }

  return {
    surahsCount: surahs.length,
    tafsirsCount: tafsirs.length,
    hadithBooksCount: hadithBooks.length,
    textBytesApprox: estimateBytes(surahs) + estimateBytes(tafsirs),
    hadithBytesApprox: estimateBytes(hadithBooks),
  }
}

/**
 * Clears ONLY disposable cached data (Quran text/tafsir cache, hadith book cache, offline audio meta)
 * while strictly preserving all user-created data (books, highlights, bookmarks, worship logs, Hifz reviews, settings).
 */
export async function clearDisposableIndexedDbCaches(): Promise<void> {
  const db = await getDb()
  const tx = db.transaction(['quranSurahs', 'quranTafsirs', 'hadithBooks', 'offlineSurahAudio'], 'readwrite')
  await Promise.all([
    tx.objectStore('quranSurahs').clear(),
    tx.objectStore('quranTafsirs').clear(),
    tx.objectStore('hadithBooks').clear(),
    tx.objectStore('offlineSurahAudio').clear(),
    tx.done,
  ])
}
