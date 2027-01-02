import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Flag,
  GitBranch,
  Loader2,
  RefreshCw,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import type { RealHadithEntry } from '../db/database'
import type { HadithBookId } from '../data/hadithNetworkLoader'
import {
  fetchHadithBook,
  getCachedHadithBookIdsList,
  getLoadedBookFromMemory,
  HADITH_BOOK_SOURCE_MAP,
  HADITH_BOOK_SOURCES,
  searchRealHadithsInBook,
} from '../services/hadithApi'
import type { AiLaunchPayload, StudioLaunchPayload } from '../types'
import {
  classifyHadithStatus,
  COLLECTION_SCOPE_OPTIONS,
  getBookShortGroupLabel,
  isSahihaynBook,
  matchesCollectionScope,
  SAHIHAYN_METHOD_NOTE,
  SUNAN_REVIEW_NOTE,
  type BookCollectionScope,
} from '../utils/hadithScholarship'
import { useNumerals } from '../utils/numerals'
import { HadithIsnadModal, type HadithIsnadModalTarget } from './HadithIsnadModal'
import { ReportErrorModal, type ErrorReportTarget } from './ReportErrorModal'

interface HadithExplorerPanelProps {
  initialBookId?: HadithBookId
  initialQuery?: string
  initialCollectionScope?: BookCollectionScope
  onOpenStudio: (payload: StudioLaunchPayload) => void
  onOpenAi: (payload: AiLaunchPayload) => void
  onNotify?: (message: string, tone?: 'success' | 'info' | 'error') => void
  onBookLoaded?: (bookId: HadithBookId, totalCount: number) => void
  onOpenMethodology?: () => void
  onSelectNarrator?: (narratorId: string) => void
}

const PAGE_STEP = 25

export const HadithExplorerPanel: React.FC<HadithExplorerPanelProps> = ({
  initialBookId = 'bukhari',
  initialQuery = '',
  initialCollectionScope = 'all',
  onOpenStudio,
  onOpenAi,
  onNotify,
  onBookLoaded,
  onOpenMethodology,
  onSelectNarrator,
}) => {
  const { fmt } = useNumerals()
  const [collectionScope, setCollectionScope] = useState<BookCollectionScope>(initialCollectionScope)
  const [isnadTarget, setIsnadTarget] = useState<HadithIsnadModalTarget | null>(null)
  const [reportTarget, setReportTarget] = useState<ErrorReportTarget | null>(null)
  const [activeBookId, setActiveBookId] = useState<HadithBookId>(() =>
    matchesCollectionScope(initialBookId, initialCollectionScope)
      ? initialBookId
      : initialCollectionScope === 'sunan'
        ? 'abudawud'
        : 'bukhari'
  )
  const [cachedIds, setCachedIds] = useState<Set<HadithBookId>>(() => new Set())
  const [bookData, setBookData] = useState<{
    bookId: HadithBookId
    hadiths: RealHadithEntry[]
    sections: Record<string, string>
    totalCount: number
    fromCache: boolean
  } | null>(() => {
    const mem = getLoadedBookFromMemory(initialBookId)
    if (!mem) return null
    return {
      bookId: initialBookId,
      hadiths: mem.hadiths,
      sections: mem.sections,
      totalCount: mem.totalCount,
      fromCache: true,
    }
  })
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [query, setQuery] = useState(initialQuery)
  const [sectionFilter, setSectionFilter] = useState<number | null>(null)
  const [visibleCount, setVisibleCount] = useState(PAGE_STEP)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  useEffect(() => {
    setActiveBookId(initialBookId)
    if (!matchesCollectionScope(initialBookId, collectionScope)) {
      setCollectionScope('all')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialBookId])

  const visibleBooks = useMemo(
    () => HADITH_BOOK_SOURCES.filter((b) => matchesCollectionScope(b.id, collectionScope)),
    [collectionScope]
  )

  const handleScopeChange = (nextScope: BookCollectionScope) => {
    setCollectionScope(nextScope)
    if (!matchesCollectionScope(activeBookId, nextScope)) {
      const first = HADITH_BOOK_SOURCES.find((b) => matchesCollectionScope(b.id, nextScope))
      if (first) {
        setActiveBookId(first.id)
        setVisibleCount(PAGE_STEP)
      }
    }
  }

  useEffect(() => {
    if (initialQuery) setQuery(initialQuery)
  }, [initialQuery])

  useEffect(() => {
    let mounted = true
    void getCachedHadithBookIdsList().then((ids) => {
      if (mounted) setCachedIds(new Set(ids))
    })
    return () => {
      mounted = false
    }
  }, [])

  const loadBook = useCallback(
    async (bookId: HadithBookId, forceRefresh = false) => {
      setLoading(true)
      setErrorMsg(null)
      try {
        const res = await fetchHadithBook(bookId, { forceRefresh })
        setBookData({
          bookId: res.bookId,
          hadiths: res.hadiths,
          sections: res.sections,
          totalCount: res.totalCount,
          fromCache: res.fromCache,
        })
        setCachedIds((prev) => {
          const next = new Set(prev)
          next.add(res.bookId)
          return next
        })
        setSectionFilter(null)
        setVisibleCount(PAGE_STEP)
        onBookLoaded?.(res.bookId, res.totalCount)
        if (!res.fromCache) {
          onNotify?.(
            `تم تحميل ${res.arabicName} (${res.totalCount.toLocaleString('ar-EG')} حديث) وحفظه محلياً`,
            'success'
          )
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'تعذر تحميل الكتاب من الشبكة. تأكد من اتصالك بالإنترنت ثم أعد المحاولة.'
        )
      } finally {
        setLoading(false)
      }
    },
    [onBookLoaded, onNotify]
  )

  useEffect(() => {
    if (bookData?.bookId === activeBookId && bookData.hadiths.length > 0) return
    void loadBook(activeBookId)
  }, [activeBookId, bookData?.bookId, bookData?.hadiths.length, loadBook])

  const activeSource = HADITH_BOOK_SOURCE_MAP[activeBookId]

  const sectionOptions = useMemo(() => {
    if (!bookData || bookData.bookId !== activeBookId) return []
    return Object.entries(bookData.sections)
      .filter(([k, v]) => /^\d+$/.test(k) && Number(k) > 0 && v.trim().length > 0)
      .map(([k, v]) => ({ num: Number(k), title: v }))
      .sort((a, b) => a.num - b.num)
  }, [bookData, activeBookId])

  const searchResult = useMemo(() => {
    if (!bookData || bookData.bookId !== activeBookId) {
      return { totalMatches: 0, items: [] as RealHadithEntry[] }
    }
    return searchRealHadithsInBook(activeBookId, bookData.hadiths, query, {
      limit: visibleCount,
      sectionNumber: sectionFilter,
    })
  }, [bookData, activeBookId, query, visibleCount, sectionFilter])

  const handleCopy = (entry: RealHadithEntry) => {
    const key = `${activeBookId}-${entry.num}`
    const txt = `${entry.text}\n[${activeSource.arabicName} · حديث رقم ${entry.num}]`
    void navigator.clipboard.writeText(txt).then(() => {
      setCopiedKey(key)
      onNotify?.('نُسخ نص الحديث ورقمه بنجاح', 'success')
      window.setTimeout(() => setCopiedKey(null), 1600)
    })
  }

  return (
    <div className="space-y-4 animate-fade-in-up">
      {/* Smart Scholarly Collection Filter: Sahihayn vs Sunan & Masanid vs All Nine Books */}
      <div
        className="surface-card rounded-2xl p-2.5 sm:p-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5"
        style={{ border: '1px solid var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {COLLECTION_SCOPE_OPTIONS.map((opt) => {
            const active = collectionScope === opt.id
            const isSahih = opt.id === 'sahihayn'
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleScopeChange(opt.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11.5px] font-bold cursor-pointer transition-all"
                style={{
                  backgroundColor: active
                    ? isSahih
                      ? 'rgba(52, 211, 153, 0.16)'
                      : 'var(--accent-primary-soft)'
                    : 'var(--bg-sunken)',
                  color: active
                    ? isSahih
                      ? '#34D399'
                      : 'var(--accent-primary)'
                    : 'var(--text-secondary)',
                  border: active
                    ? isSahih
                      ? '1px solid rgba(52, 211, 153, 0.4)'
                      : '1px solid var(--border-strong)'
                    : '1px solid var(--border-subtle)',
                }}
                title={opt.description}
              >
                {isSahih ? (
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                ) : opt.id === 'sunan' ? (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 opacity-80" />
                ) : (
                  <BookOpen className="w-3.5 h-3.5 shrink-0 opacity-80" />
                )}
                <span>{opt.label}</span>
              </button>
            )
          })}
        </div>

        {onOpenMethodology && (
          <button
            type="button"
            onClick={onOpenMethodology}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer self-start md:self-auto transition-all hover:brightness-110"
            style={{
              backgroundColor: 'var(--bg-sunken)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <Scale className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary-text)' }} />
            <span>المنهجية والمصادر</span>
          </button>
        )}
      </div>

      {/* Book Selector Cards */}
      <div
        className={`grid gap-2 ${
          visibleBooks.length === 2
            ? 'grid-cols-2 max-w-xl'
            : visibleBooks.length === 7
              ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
              : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
        }`}
      >
        {visibleBooks.map((book) => {
          const active = activeBookId === book.id
          const isCached = cachedIds.has(book.id)
          const sahihBook = isSahihaynBook(book.id)
          return (
            <button
              key={book.id}
              type="button"
              onClick={() => {
                setActiveBookId(book.id)
                setVisibleCount(PAGE_STEP)
              }}
              className="rounded-2xl p-3 text-right cursor-pointer transition-all flex flex-col gap-1.5 min-h-[88px]"
              style={{
                backgroundColor: active ? `${book.color}1E` : 'var(--bg-elevated)',
                border: active ? `1.5px solid ${book.color}` : '1px solid var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-1.5 w-full">
                <span
                  className="text-xs font-bold truncate"
                  style={{ color: active ? book.color : 'var(--text-primary)' }}
                >
                  {book.shortName}
                </span>
                {isCached ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: '#34D399' }} />
                ) : (
                  <Download className="w-3 h-3 shrink-0 opacity-50" style={{ color: 'var(--text-muted)' }} />
                )}
              </div>
              <div className="flex items-center gap-1">
                <span
                  className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded-full"
                  style={{
                    backgroundColor: sahihBook ? 'rgba(52, 211, 153, 0.14)' : 'var(--bg-sunken)',
                    color: sahihBook ? '#34D399' : 'var(--text-muted)',
                  }}
                >
                  {getBookShortGroupLabel(book.id)}
                  {book.isPartial ? ' · جزئي' : ''}
                </span>
              </div>
              <div className="text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                {book.deathYear} · ~{book.approxCount.toLocaleString('en-US')}
              </div>
              <div
                className="text-[9.5px] font-medium mt-auto"
                style={{ color: isCached ? '#34D399' : 'var(--text-muted)' }}
              >
                {isCached ? 'متاح دون إنترنت' : 'تحميل عند الفتح'}
              </div>
            </button>
          )
        })}
      </div>

      {/* Search & Chapter Filter Bar */}
      <div
        className="surface-card rounded-2xl p-3.5 sm:p-4 space-y-3"
        style={{ border: '1px solid var(--border-subtle)' }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: `${activeSource.color}20`, color: activeSource.color }}
            >
              <BookOpen className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                  {activeSource.arabicName}
                </h2>
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0"
                  style={{
                    backgroundColor: isSahihaynBook(activeBookId)
                      ? 'rgba(52, 211, 153, 0.14)'
                      : 'var(--bg-sunken)',
                    color: isSahihaynBook(activeBookId) ? '#34D399' : 'var(--text-secondary)',
                    border: isSahihaynBook(activeBookId)
                      ? '1px solid rgba(52, 211, 153, 0.34)'
                      : '1px solid var(--border-strong)',
                  }}
                >
                  {isSahihaynBook(activeBookId) ? (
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
              <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                {activeSource.author}
                {bookData && bookData.bookId === activeBookId
                  ? ` · ${bookData.totalCount.toLocaleString('en-US')} حديث مُسند${activeSource.isPartial ? ' (نسخة مختارة)' : ''}`
                  : activeSource.isPartial
                    ? ' · نسخة مختارة (1,374 حديثاً)'
                    : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {bookData && bookData.bookId === activeBookId && (
              <span
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-semibold"
                style={{
                  backgroundColor: 'rgba(52, 211, 153, 0.14)',
                  color: '#34D399',
                  border: '1px solid rgba(52, 211, 153, 0.32)',
                }}
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>{bookData.fromCache ? 'من الذاكرة المحلية' : 'حُفظ في IndexedDB'}</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => void loadBook(activeBookId, true)}
              disabled={loading}
              className="p-2 rounded-xl cursor-pointer transition-all hover:brightness-110 disabled:opacity-40"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
              title="تحديث بيانات الكتاب"
              aria-label="تحديث بيانات الكتاب"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-2.5">
          <div
            className="flex-1 flex items-center rounded-xl px-3.5 h-11"
            style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
          >
            <Search className="w-4 h-4 shrink-0 ml-2" style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setVisibleCount(PAGE_STEP)
              }}
              placeholder="ابحث بكلمة، اسم راوٍ (مثل: عائشة، أبو هريرة، الزهري)، أو رقم الحديث..."
              className="flex-1 bg-transparent text-xs sm:text-sm outline-none min-w-0"
              style={{ color: 'var(--text-primary)' }}
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  setVisibleCount(PAGE_STEP)
                }}
                className="p-1.5 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
                aria-label="مسح البحث"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {sectionOptions.length > 0 && (
            <select
              value={sectionFilter ?? ''}
              onChange={(e) => {
                const v = e.target.value
                setSectionFilter(v ? Number(v) : null)
                setVisibleCount(PAGE_STEP)
              }}
              aria-label="تصفية حسب الباب"
              className="h-11 rounded-xl px-3 text-xs outline-none md:max-w-[260px] cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <option value="">كل الكتب والأبواب ({sectionOptions.length})</option>
              {sectionOptions.map((sec) => (
                <option key={sec.num} value={sec.num}>
                  {sec.num}. {sec.title}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Quick narrator/topic search chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {['إنما الأعمال', 'أبو هريرة', 'عائشة', 'ابن عمر', 'أنس بن مالك', 'الزهري', 'الرحمة', 'الصبر', 'الذكر'].map(
            (chip) => {
              const active = query.trim() === chip
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    setQuery(active ? '' : chip)
                    setVisibleCount(PAGE_STEP)
                  }}
                  className="px-2.5 py-1 rounded-full text-[11px] font-medium shrink-0 cursor-pointer transition-all"
                  style={{
                    backgroundColor: active ? `${activeSource.color}22` : 'var(--bg-sunken)',
                    color: active ? activeSource.color : 'var(--text-secondary)',
                    border: active ? `1px solid ${activeSource.color}` : '1px solid var(--border-subtle)',
                  }}
                >
                  {chip}
                </button>
              )
            }
          )}
        </div>

        {/* Methodological banner for the active collection */}
        <div
          className="rounded-xl px-3 py-2 text-[11px] leading-relaxed flex items-start gap-2"
          style={{
            backgroundColor: isSahihaynBook(activeBookId)
              ? 'rgba(52, 211, 153, 0.08)'
              : 'var(--bg-sunken)',
            color: isSahihaynBook(activeBookId) ? '#34D399' : 'var(--text-muted)',
            border: isSahihaynBook(activeBookId)
              ? '1px solid rgba(52, 211, 153, 0.22)'
              : '1px solid var(--border-subtle)',
          }}
        >
          {isSahihaynBook(activeBookId) ? (
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-80" />
          )}
          <span>{isSahihaynBook(activeBookId) ? SAHIHAYN_METHOD_NOTE : SUNAN_REVIEW_NOTE}</span>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="surface-card rounded-2xl p-12 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin" style={{ color: activeSource.color }} />
          <div className="text-center space-y-1">
            <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              {activeSource.sourceType === 'local'
                ? `جارٍ تحميل ${activeSource.arabicName} من بيانات المنصة المحلية...`
                : `جارٍ تحميل ${activeSource.arabicName} كاملاً من المصدر المفتوح...`}
            </p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              يُحفظ تلقائياً في متصفحك (IndexedDB) ليفتح فوراً ودون إنترنت في المرات القادمة.
            </p>
          </div>
        </div>
      )}

      {/* Error State */}
      {!loading && errorMsg && (
        <div
          className="rounded-2xl p-6 text-center space-y-3"
          style={{
            backgroundColor: 'var(--badge-danger-bg)',
            border: '1px solid var(--badge-danger-border)',
            color: 'var(--text-primary)',
          }}
        >
          <p className="text-sm font-semibold">{errorMsg}</p>
          <button
            type="button"
            onClick={() => void loadBook(activeBookId, true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      )}

      {/* Results Header */}
      {!loading && !errorMsg && bookData && bookData.bookId === activeBookId && (
        <>
          <div className="flex items-center justify-between gap-2 px-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            <span>
              عرض <strong style={{ color: 'var(--text-primary)' }}>{searchResult.items.length}</strong> من أصل{' '}
              <strong style={{ color: activeSource.color }}>
                {searchResult.totalMatches.toLocaleString('en-US')}
              </strong>{' '}
              حديث {query.trim() ? `مطابق لـ «${query.trim()}»` : 'في الكتاب'}
            </span>
          </div>

          {searchResult.items.length === 0 ? (
            <div className="surface-card rounded-2xl p-10 text-center text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
              لم يُعثر على أحاديث مطابقة لعبارة البحث في {activeSource.arabicName}. جرّب كلمة أخرى أو كتاباً آخر.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {searchResult.items.map((entry) => {
                const key = `${activeBookId}-${entry.num}`
                const sectionTitle = entry.refBook ? bookData.sections[String(entry.refBook)] : undefined
                const status = classifyHadithStatus(activeBookId, entry.text, entry.grade)
                return (
                  <article
                    key={key}
                    className="surface-card rounded-2xl p-4 sm:p-5 space-y-3"
                    style={{ border: '1px solid var(--border-subtle)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                          style={{
                            backgroundColor: `${activeSource.color}20`,
                            color: activeSource.color,
                            border: `1px solid ${activeSource.color}55`,
                          }}
                        >
                          {activeSource.shortName} · #{entry.num}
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
                            <ShieldCheck className="w-3 h-3 shrink-0" />
                          ) : status.tier === 'sunan_ungraded' ? (
                            <AlertCircle className="w-3 h-3 shrink-0 opacity-80" />
                          ) : null}
                          <span>{status.badgeLabel}</span>
                        </span>
                        {sectionTitle && (
                          <span
                            className="text-[10.5px] px-2 py-0.5 rounded-full"
                            style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-muted)' }}
                            dir="auto"
                          >
                            {sectionTitle}
                          </span>
                        )}
                      </div>
                    </div>

                    <p
                      className="font-reading text-base sm:text-[19px] leading-[2.0] text-right select-text"
                      style={{ color: 'var(--text-primary)' }}
                      dir="rtl"
                    >
                      {entry.text}
                    </p>

                    {status.needsReviewNote && status.reviewNote && (
                      <p
                        className="text-[11px] leading-relaxed px-3 py-2 rounded-xl flex items-start gap-1.5"
                        style={{
                          backgroundColor: 'var(--bg-sunken)',
                          color: 'var(--text-muted)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-75" />
                        <span>{status.reviewNote}</span>
                      </p>
                    )}

                    <div
                      className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                        المصدر: {activeSource.arabicName} — رقم الحديث {entry.num}
                        {entry.refBook && entry.refHadith ? ` (كتاب ${entry.refBook}، باب/حديث ${entry.refHadith})` : ''}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopy(entry)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer"
                          style={{ backgroundColor: 'var(--bg-elevated-2)', color: 'var(--text-primary)' }}
                        >
                          {copiedKey === key ? (
                            <Check className="w-3.5 h-3.5 text-[#34D399]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedKey === key ? 'نُسخ' : 'نسخ'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenStudio({
                              quote: entry.text.length > 420 ? `${entry.text.slice(0, 417)}...` : entry.text,
                              bookTitle: `${activeSource.arabicName} · حديث ${entry.num}`,
                              author: activeSource.author,
                              badgeLabel: status.badgeLabel,
                              accent: 'gold',
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer"
                          style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary-text)' }}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>بطاقة</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setIsnadTarget({
                              bookId: activeBookId,
                              num: entry.num,
                              chapter: sectionTitle,
                              text: entry.text,
                              grade: entry.grade,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer"
                          style={{ backgroundColor: 'var(--bg-elevated-2)', color: 'var(--accent-primary-text)' }}
                        >
                          <GitBranch className="w-3.5 h-3.5" />
                          <span>شجرة السند</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setReportTarget({
                              kind: 'hadith',
                              id: `${activeBookId}-${entry.num}`,
                              title: `${activeSource.arabicName} · حديث ${fmt(entry.num)}`,
                              source: sectionTitle || activeSource.arabicName,
                              excerpt: entry.text.slice(0, 180),
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer"
                          style={{ backgroundColor: 'var(--badge-warn-bg)', color: 'var(--badge-warn-ink)' }}
                        >
                          <Flag className="w-3.5 h-3.5" />
                          <span>أبلغ عن خطأ</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenAi({
                              contextText: `${entry.text}\n(${activeSource.arabicName} · حديث رقم ${entry.num})`,
                              contextTitle: `${activeSource.shortName} #${entry.num}`,
                              autoPrompt: 'explain',
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer"
                          style={{ backgroundColor: 'var(--accent-secondary-soft)', color: 'var(--accent-secondary)' }}
                        >
                          <Bot className="w-3.5 h-3.5" />
                          <span>اسأل المُعين</span>
                        </button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}

          {searchResult.totalMatches > searchResult.items.length && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + PAGE_STEP)}
                className="px-6 py-2.5 rounded-full text-xs font-semibold cursor-pointer transition-all hover:brightness-110"
                style={{
                  backgroundColor: 'var(--accent-primary-soft)',
                  color: 'var(--accent-primary-text)',
                  border: '1px solid var(--border-strong)',
                }}
              >
                عرض المزيد ({(searchResult.totalMatches - searchResult.items.length).toLocaleString('en-US')} متبقٍ)
              </button>
            </div>
          )}
        </>
      )}

      <HadithIsnadModal
        target={isnadTarget}
        onClose={() => setIsnadTarget(null)}
        onSelectNarrator={onSelectNarrator}
        onReportError={(t) => setReportTarget(t)}
      />
      <ReportErrorModal
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onNotify={onNotify}
      />
    </div>
  )
}
