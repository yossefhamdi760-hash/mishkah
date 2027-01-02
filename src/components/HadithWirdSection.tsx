import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Flag,
  GitBranch,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { HADITH_NETWORK, type HadithBookId } from '../data/hadithNetworkLoader'
import {
  fetchHadithBook,
  getLoadedBookFromMemory,
  HADITH_BOOK_SOURCE_MAP,
  HADITH_BOOK_SOURCES,
} from '../services/hadithApi'
import { classifyHadithStatus } from '../utils/hadithScholarship'
import { useNumerals } from '../utils/numerals'
import { HadithIsnadModal, type HadithIsnadModalTarget } from './HadithIsnadModal'
import { ReportErrorModal, type ErrorReportTarget } from './ReportErrorModal'

interface HadithWirdState {
  bookId: HadithBookId
  dailyCount: number
  /** Current zero-based cursor inside the selected book list */
  cursorIndex: number
  /** Date key (YYYY-MM-DD) for today's completed items */
  todayKey: string
  /** Indices completed today */
  completedToday: number[]
  /** Total hadiths completed across all days */
  totalCompleted: number
  /** Consecutive days with at least one completed hadith */
  streak: number
  lastActiveDateKey: string | null
  updatedAt: number
}

const STORAGE_KEY = 'mishkah:hadith-wird:v1'
const DAILY_OPTIONS = [3, 5, 10, 15, 20]

function getTodayKey(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function getYesterdayKey(): string {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function defaultState(): HadithWirdState {
  return {
    bookId: 'bukhari',
    dailyCount: 5,
    cursorIndex: 0,
    todayKey: getTodayKey(),
    completedToday: [],
    totalCompleted: 0,
    streak: 0,
    lastActiveDateKey: null,
    updatedAt: Date.now(),
  }
}

function loadState(): HadithWirdState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultState()
    const parsed = JSON.parse(raw) as Partial<HadithWirdState>
    const today = getTodayKey()
    const validBook = HADITH_BOOK_SOURCES.some((b) => b.id === parsed.bookId)
      ? (parsed.bookId as HadithBookId)
      : 'bukhari'
    const isSameDay = parsed.todayKey === today
    const wasYesterday = parsed.lastActiveDateKey === getYesterdayKey() || parsed.lastActiveDateKey === today
    return {
      bookId: validBook,
      dailyCount:
        typeof parsed.dailyCount === 'number' && parsed.dailyCount >= 1 && parsed.dailyCount <= 50
          ? parsed.dailyCount
          : 5,
      cursorIndex: typeof parsed.cursorIndex === 'number' && parsed.cursorIndex >= 0 ? parsed.cursorIndex : 0,
      todayKey: today,
      completedToday: isSameDay && Array.isArray(parsed.completedToday) ? parsed.completedToday : [],
      totalCompleted: typeof parsed.totalCompleted === 'number' ? parsed.totalCompleted : 0,
      streak: wasYesterday && typeof parsed.streak === 'number' ? parsed.streak : 0,
      lastActiveDateKey: parsed.lastActiveDateKey ?? null,
      updatedAt: Date.now(),
    }
  } catch {
    return defaultState()
  }
}

interface WirdHadithItem {
  idx: number
  num: number
  chapter?: string
  text: string
  grade?: string
  narratorIds?: string[]
}

interface HadithWirdSectionProps {
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void
  onNavigateToIsnad?: (narratorId: string) => void
}

export const HadithWirdSection: React.FC<HadithWirdSectionProps> = ({
  onNotify,
  onNavigateToIsnad,
}) => {
  const { fmt, fmtNum } = useNumerals()
  const [state, setState] = useState<HadithWirdState>(() => loadState())
  const [fullBookItems, setFullBookItems] = useState<WirdHadithItem[] | null>(null)
  const [loadingFullBook, setLoadingFullBook] = useState(false)
  const [usingFullBook, setUsingFullBook] = useState(false)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [isnadTarget, setIsnadTarget] = useState<HadithIsnadModalTarget | null>(null)
  const [reportTarget, setReportTarget] = useState<ErrorReportTarget | null>(null)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // ignore storage errors
    }
  }, [state])

  // Check if full book is already cached in memory
  useEffect(() => {
    const mem = getLoadedBookFromMemory(state.bookId)
    if (mem && mem.hadiths.length > 0) {
      setFullBookItems(
        mem.hadiths.map((h, idx) => ({
          idx,
          num: h.num,
          chapter: h.refBook ? mem.sections[String(h.refBook)] : undefined,
          text: h.text,
          grade: h.grade,
        }))
      )
      setUsingFullBook(true)
    } else {
      setFullBookItems(null)
      setUsingFullBook(false)
    }
  }, [state.bookId])

  const localPoolItems = useMemo<WirdHadithItem[]>(() => {
    return HADITH_NETWORK.hadithPool
      .filter((h) => h.b === state.bookId)
      .sort((a, b) => a.n - b.n)
      .map((h, idx) => ({
        idx,
        num: h.n,
        chapter: h.c,
        text: h.t,
        grade: h.g,
        narratorIds: h.r,
      }))
  }, [state.bookId])

  const activeList = usingFullBook && fullBookItems && fullBookItems.length > 0 ? fullBookItems : localPoolItems
  const totalInBook = activeList.length
  const safeCursor = Math.min(state.cursorIndex, Math.max(0, totalInBook - 1))
  const todayPortion = useMemo(
    () => activeList.slice(safeCursor, safeCursor + state.dailyCount),
    [activeList, safeCursor, state.dailyCount]
  )

  const bookSource = HADITH_BOOK_SOURCE_MAP[state.bookId]
  const doneInPortion = todayPortion.filter((item) => state.completedToday.includes(item.idx)).length
  const portionProgress = todayPortion.length > 0 ? Math.round((doneInPortion / todayPortion.length) * 100) : 0
  const bookProgress = totalInBook > 0 ? Math.round(((safeCursor + doneInPortion) / totalInBook) * 100) : 0

  const handleLoadFullBook = useCallback(async () => {
    setLoadingFullBook(true)
    try {
      const res = await fetchHadithBook(state.bookId)
      setFullBookItems(
        res.hadiths.map((h, idx) => ({
          idx,
          num: h.num,
          chapter: h.refBook ? res.sections[String(h.refBook)] : undefined,
          text: h.text,
          grade: h.grade,
        }))
      )
      setUsingFullBook(true)
      onNotify(`تم فتح ${res.arabicName} كاملاً (${fmtNum(res.totalCount)} حديث)`, 'success')
    } catch {
      onNotify('تعذر تحميل الكتاب الكامل حالياً — نواصل العرض من النسخة المحلية السريعة', 'info')
    } finally {
      setLoadingFullBook(false)
    }
  }, [state.bookId, onNotify, fmtNum])

  const handleBookChange = (bookId: HadithBookId) => {
    setState((prev) => ({
      ...prev,
      bookId,
      cursorIndex: 0,
      completedToday: [],
      updatedAt: Date.now(),
    }))
    onNotify(`تم ضبط ورد الحديث على ${HADITH_BOOK_SOURCE_MAP[bookId].arabicName}`, 'success')
  }

  const handleDailyCountChange = (count: number) => {
    setState((prev) => ({ ...prev, dailyCount: count, updatedAt: Date.now() }))
  }

  const handleToggleComplete = (idx: number) => {
    const today = getTodayKey()
    setState((prev) => {
      const exists = prev.completedToday.includes(idx)
      const nextCompleted = exists
        ? prev.completedToday.filter((i) => i !== idx)
        : [...prev.completedToday, idx]
      const nextStreak =
        !exists && prev.lastActiveDateKey !== today
          ? prev.lastActiveDateKey === getYesterdayKey()
            ? prev.streak + 1
            : 1
          : prev.streak
      return {
        ...prev,
        todayKey: today,
        completedToday: nextCompleted,
        totalCompleted: Math.max(0, prev.totalCompleted + (exists ? -1 : 1)),
        streak: nextStreak,
        lastActiveDateKey: !exists ? today : prev.lastActiveDateKey,
        updatedAt: Date.now(),
      }
    })
  }

  const handleCompletePortionAndAdvance = () => {
    const today = getTodayKey()
    const nextCursor = Math.min(safeCursor + state.dailyCount, Math.max(0, totalInBook - 1))
    const newlyDone = todayPortion.filter((item) => !state.completedToday.includes(item.idx)).length
    setState((prev) => ({
      ...prev,
      todayKey: today,
      cursorIndex: nextCursor,
      completedToday: [],
      totalCompleted: prev.totalCompleted + newlyDone,
      streak:
        prev.lastActiveDateKey !== today
          ? prev.lastActiveDateKey === getYesterdayKey()
            ? prev.streak + 1
            : 1
          : prev.streak,
      lastActiveDateKey: today,
      updatedAt: Date.now(),
    }))
    onNotify('أتممت ورد اليوم من الحديث — بارك الله في علمك ووقتك', 'success')
  }

  const handleShiftCursor = (delta: number) => {
    setState((prev) => ({
      ...prev,
      cursorIndex: Math.max(0, Math.min(totalInBook - 1, safeCursor + delta)),
      completedToday: [],
      updatedAt: Date.now(),
    }))
  }

  const handleReset = () => {
    setState((prev) => ({
      ...prev,
      cursorIndex: 0,
      completedToday: [],
      updatedAt: Date.now(),
    }))
    onNotify('تمت العودة إلى بداية الكتاب المختار', 'info')
  }

  const handleCopy = (item: WirdHadithItem) => {
    const key = `${state.bookId}-${item.num}`
    const txt = `${item.text}\n[${bookSource.arabicName} · حديث رقم ${item.num}]`
    void navigator.clipboard.writeText(txt).then(() => {
      setCopiedKey(key)
      onNotify('نُسخ نص الحديث ورقمه بنجاح', 'success')
      window.setTimeout(() => setCopiedKey(null), 1600)
    })
  }

  return (
    <section className="surface-card rounded-[26px] p-5 sm:p-7 space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              color: 'var(--accent-primary-text)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>وردي اليومي من السنة النبوية</span>
          </div>
          <h2 className="font-reading text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
            خطة قراءة الحديث اليومية
          </h2>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            اختر كتاباً من الكتب التسعة وحدد عدد الأحاديث اليومي — يُحفظ موضع توقفك وتقدمك تلقائياً على جهازك.
          </p>
        </div>

        {/* Mini stats */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            className="rounded-2xl px-3.5 py-2 text-center min-w-[92px]"
            style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
          >
            <div className="text-lg font-bold tabular-nums" style={{ color: 'var(--accent-primary-text)' }}>
              {fmtNum(state.totalCompleted)}
            </div>
            <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>حديثاً أُنجز</div>
          </div>
          <div
            className="rounded-2xl px-3.5 py-2 text-center min-w-[92px]"
            style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
          >
            <div className="text-lg font-bold tabular-nums" style={{ color: 'var(--accent-secondary)' }}>
              {fmt(state.streak)}
            </div>
            <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>أيام متواصلة</div>
          </div>
        </div>
      </div>

      {/* Book & Daily Count Controls */}
      <div
        className="rounded-2xl p-3.5 sm:p-4 space-y-3"
        style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
            اختر الكتاب من الكتب التسعة:
          </span>
          {!usingFullBook && (
            <button
              type="button"
              onClick={() => void handleLoadFullBook()}
              disabled={loadingFullBook}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer hover:brightness-110 disabled:opacity-60"
              style={{
                backgroundColor: 'var(--accent-secondary-soft)',
                color: 'var(--accent-secondary)',
                border: '1px solid color-mix(in srgb, var(--accent-secondary) 35%, transparent)',
              }}
            >
              {loadingFullBook ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>فتح الكتاب الكامل ({fmtNum(bookSource.approxCount)} حديث)</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {HADITH_BOOK_SOURCES.map((book) => {
            const active = state.bookId === book.id
            return (
              <button
                key={book.id}
                type="button"
                onClick={() => handleBookChange(book.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11.5px] font-semibold shrink-0 cursor-pointer transition-all"
                style={{
                  backgroundColor: active ? `${book.color}22` : 'var(--bg-elevated)',
                  color: active ? book.color : 'var(--text-secondary)',
                  border: active ? `1.5px solid ${book.color}` : '1px solid var(--border-subtle)',
                }}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: book.color }} />
                <span>{book.shortName}</span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold ml-1" style={{ color: 'var(--text-muted)' }}>
              الورد اليومي:
            </span>
            {DAILY_OPTIONS.map((opt) => {
              const active = state.dailyCount === opt
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => handleDailyCountChange(opt)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-all"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-elevated)',
                    color: active ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
                    border: active ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                  }}
                >
                  {fmt(opt)} أحاديث
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <span>
              الموضع: <strong style={{ color: 'var(--text-primary)' }}>{fmtNum(safeCursor + 1)}</strong> / {fmtNum(totalInBook)}
            </span>
            <button
              type="button"
              onClick={handleReset}
              title="العودة لأول الكتاب"
              className="p-1.5 rounded-lg cursor-pointer hover:brightness-110"
              style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-muted)' }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Progress bars */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>إنجاز ورد اليوم</span>
            <span className="tabular-nums font-bold" style={{ color: 'var(--accent-secondary)' }}>
              {fmt(doneInPortion)} / {fmt(todayPortion.length)} ({fmt(portionProgress)}%)
            </span>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--track-subtle)' }}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${portionProgress}%`, backgroundColor: 'var(--accent-secondary)' }}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
              التقدم في {bookSource.shortName} {usingFullBook ? '(الكامل)' : '(المختارات المحلية)'}
            </span>
            <span className="tabular-nums font-bold" style={{ color: 'var(--accent-primary-text)' }}>
              {fmt(bookProgress)}%
            </span>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--track-subtle)' }}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${bookProgress}%`, backgroundColor: 'var(--accent-primary)' }}
            />
          </div>
        </div>
      </div>

      {/* Today's Hadith Cards */}
      <div className="space-y-3">
        {todayPortion.map((item) => {
          const isDone = state.completedToday.includes(item.idx)
          const status = classifyHadithStatus(state.bookId, item.text, item.grade)
          const copyKey = `${state.bookId}-${item.num}`

          return (
            <article
              key={`${state.bookId}-${item.idx}-${item.num}`}
              className="rounded-2xl p-4 sm:p-5 space-y-3 transition-all"
              style={{
                background: isDone ? 'var(--done-card-bg)' : 'var(--bg-elevated)',
                border: isDone
                  ? '1px solid color-mix(in srgb, var(--accent-secondary) 48%, transparent)'
                  : '1px solid var(--border-subtle)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full"
                    style={{
                      backgroundColor: `${bookSource.color}20`,
                      color: bookSource.color,
                      border: `1px solid ${bookSource.color}48`,
                    }}
                  >
                    {bookSource.shortName} · #{fmt(item.num)}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor: status.surfaceBadge.bg,
                      color: status.surfaceBadge.fg,
                      border: `1px solid ${status.surfaceBadge.border}`,
                    }}
                  >
                    {status.tier === 'sahihayn' ? (
                      <ShieldCheck className="w-3 h-3" />
                    ) : status.tier === 'sunan_ungraded' ? (
                      <AlertCircle className="w-3 h-3" />
                    ) : null}
                    <span>{status.badgeLabel}</span>
                  </span>
                  {item.chapter && (
                    <span
                      className="text-[10px] px-2 py-0.5 rounded-full max-w-[200px] truncate"
                      style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-muted)' }}
                    >
                      {item.chapter}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleComplete(item.idx)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-all"
                  style={{
                    backgroundColor: isDone ? 'var(--accent-secondary)' : 'var(--bg-sunken)',
                    color: isDone ? '#FFFFFF' : 'var(--text-secondary)',
                    border: isDone ? '1px solid var(--accent-secondary)' : '1px solid var(--border-subtle)',
                  }}
                >
                  {isDone ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5 opacity-60" />}
                  <span>{isDone ? 'مقروء ✓' : 'تمت القراءة'}</span>
                </button>
              </div>

              <p
                className="font-reading text-[17px] sm:text-[18.5px] leading-[1.98] text-right select-text"
                style={{ color: 'var(--text-primary)' }}
              >
                {item.text}
              </p>

              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <button
                  type="button"
                  onClick={() => handleCopy(item)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-primary)' }}
                >
                  {copiedKey === copyKey ? (
                    <Check className="w-3.5 h-3.5" style={{ color: 'var(--accent-secondary)' }} />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === copyKey ? 'نُسخ' : 'نسخ'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setIsnadTarget({
                      bookId: state.bookId,
                      num: item.num,
                      chapter: item.chapter,
                      text: item.text,
                      grade: item.grade,
                      narratorIds: item.narratorIds,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-primary-soft)',
                    color: 'var(--accent-primary-text)',
                  }}
                >
                  <GitBranch className="w-3.5 h-3.5" />
                  <span>عرض شجرة السند</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setReportTarget({
                      kind: 'hadith',
                      id: `${state.bookId}-${item.num}`,
                      title: `${bookSource.arabicName} · حديث ${fmt(item.num)}`,
                      source: item.chapter || bookSource.arabicName,
                      excerpt: item.text.slice(0, 180),
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--badge-warn-bg)',
                    color: 'var(--badge-warn-ink)',
                  }}
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>أبلغ عن خطأ</span>
                </button>
              </div>
            </article>
          )
        })}
      </div>

      {/* Pagination / Advance Day Portion */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safeCursor === 0}
            onClick={() => handleShiftCursor(-state.dailyCount)}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-40"
            style={{
              backgroundColor: 'var(--bg-sunken)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <ChevronRight className="w-4 h-4" />
            <span>الدفعة السابقة</span>
          </button>
          <button
            type="button"
            disabled={safeCursor + state.dailyCount >= totalInBook}
            onClick={() => handleShiftCursor(state.dailyCount)}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-40"
            style={{
              backgroundColor: 'var(--bg-sunken)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <span>الدفعة التالية</span>
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleCompletePortionAndAdvance}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-all hover:brightness-110 active:scale-[0.98]"
          style={{
            backgroundColor: 'var(--accent-primary)',
            color: 'var(--accent-primary-ink)',
            boxShadow: '0 8px 20px -10px var(--accent-primary-glow)',
          }}
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>إتمام ورد اليوم والانتقال للدفعة التالية</span>
        </button>
      </div>

      {/* Modals */}
      <HadithIsnadModal
        target={isnadTarget}
        onClose={() => setIsnadTarget(null)}
        onSelectNarrator={onNavigateToIsnad}
        onReportError={(t) => setReportTarget(t)}
      />
      <ReportErrorModal
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onNotify={onNotify}
      />
    </section>
  )
}
