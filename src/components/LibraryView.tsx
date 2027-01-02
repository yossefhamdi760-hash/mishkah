import React, { useMemo, useState } from 'react'
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Clock,
  Plus,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react'
import type { Book, Highlight } from '../types'
import { formatRelativeArabicDate } from '../utils/covers'
import { BookCover } from './BookCover'

interface LibraryViewProps {
  books: Book[]
  highlights: Highlight[]
  onOpenBook: (book: Book) => void
  onRequestDeleteBook: (book: Book) => void
  onOpenUpload: () => void
  onOpenVault: () => void
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  books,
  highlights,
  onOpenBook,
  onRequestDeleteBook,
  onOpenUpload,
  onOpenVault,
}) => {
  const [query, setQuery] = useState('')
  const [formatFilter, setFormatFilter] = useState<'all' | Book['format']>('all')

  const featuredBook = useMemo(() => {
    if (books.length === 0) return null
    const started = books.filter((b) => b.lastOpenedAt !== null || b.progressPercent > 0)
    if (started.length === 0) return books[0]
    return [...started].sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0))[0]
  }, [books])

  const highlightCountByBook = useMemo(() => {
    const map: Record<string, number> = {}
    for (const h of highlights) {
      map[h.bookId] = (map[h.bookId] || 0) + 1
    }
    return map
  }, [highlights])

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase()
    return books.filter((book) => {
      if (formatFilter !== 'all' && book.format !== formatFilter) return false
      if (!q) return true
      return (
        book.title.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q) ||
        (book.category || '').toLowerCase().includes(q) ||
        (book.subtitle || '').toLowerCase().includes(q)
      )
    })
  }, [books, query, formatFilter])

  const totalReadingMinutes = useMemo(
    () => books.reduce((sum, b) => sum + b.readingMinutes, 0),
    [books]
  )

  const remainingMinutes = featuredBook
    ? Math.max(1, Math.round(featuredBook.readingMinutes * (1 - featuredBook.progressPercent / 100)))
    : 0

  return (
    <div className="space-y-8 sm:space-y-10 pb-nav-safe animate-fade-in-up">
      {/* Hero Continue Reading Card with subtle ambient halo */}
      {featuredBook ? (
        <section className="hero-ambient-glow">
          <div
            className="relative overflow-hidden rounded-[28px] p-5 sm:p-8 lg:p-10 surface-card"
            style={{
              background:
                'linear-gradient(145deg, color-mix(in srgb, var(--bg-elevated) 96%, transparent), var(--bg-elevated))',
            }}
          >
            {/* Subtle luxury ambient glow matching book cover accent */}
            <div
              className="absolute -top-28 -left-24 w-80 h-80 rounded-full blur-3xl pointer-events-none opacity-[0.18]"
              style={{ backgroundColor: featuredBook.coverStyle.accent }}
            />
            <div
              className="absolute -bottom-28 right-1/4 w-72 h-72 rounded-full blur-3xl pointer-events-none opacity-[0.12]"
              style={{ backgroundColor: 'var(--accent-secondary)' }}
            />
            {/* Top specular rim highlight */}
            <div
              className="absolute top-0 inset-x-12 h-px pointer-events-none opacity-60"
              style={{
                background: 'linear-gradient(to left, transparent, var(--accent-primary-glow), transparent)',
              }}
            />

            <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center gap-6 sm:gap-9">
            <div className="shrink-0 mx-auto sm:mx-0 group">
              <BookCover
                book={featuredBook}
                size="lg"
                onClick={() => onOpenBook(featuredBook)}
                showProgress
              />
            </div>

            <div className="flex-1 min-w-0 w-full text-center sm:text-right">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-medium mb-3.5"
                style={{
                  backgroundColor: 'var(--accent-primary-soft)',
                  color: 'var(--accent-primary-text)',
                  border: '1px solid var(--border-strong)',
                }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{featuredBook.progressPercent > 0 ? 'متابعة القراءة' : 'ابدأ رحلتك الآن'}</span>
              </div>

              <h1
                className="font-reading text-2xl sm:text-3xl lg:text-[34px] font-bold leading-[1.3] mb-1.5"
                style={{ color: 'var(--text-primary)' }}
              >
                {featuredBook.title}
              </h1>
              <p className="text-sm sm:text-[15px] mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                {featuredBook.author}
              </p>
              {featuredBook.subtitle && (
                <p
                  className="text-xs sm:text-sm max-w-xl mx-auto sm:mx-0 line-clamp-2 mb-5"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {featuredBook.subtitle}
                </p>
              )}

              {/* Colored Progress Track */}
              <div className="max-w-lg mx-auto sm:mx-0 mb-5">
                <div className="flex items-center justify-between text-xs mb-2" style={{ color: 'var(--text-muted)' }}>
                  <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--text-primary)' }}>
                    <BookOpen className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary-text)' }} />
                    <span>تقدّمك: {featuredBook.progressPercent}%</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {featuredBook.progressPercent >= 99
                        ? 'أتممت قراءته'
                        : `يتبقى نحو ${remainingMinutes} دقيقة`}
                    </span>
                    <span className="opacity-40">·</span>
                    <span>{formatRelativeArabicDate(featuredBook.lastOpenedAt)}</span>
                  </span>
                </div>
                <div
                  className="h-2.5 w-full rounded-full overflow-hidden"
                  style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-700 ease-out"
                    style={{
                      width: `${Math.max(featuredBook.progressPercent > 0 ? 4 : 0, featuredBook.progressPercent)}%`,
                      background: `linear-gradient(to left, var(--accent-primary), var(--accent-secondary))`,
                      boxShadow: '0 0 14px var(--accent-primary-glow)',
                    }}
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
                <button
                  type="button"
                  onClick={() => onOpenBook(featuredBook)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-sm font-semibold transition-all duration-200 cursor-pointer hover:-translate-y-0.5 active:translate-y-0 hover:brightness-105"
                  style={{
                    background: 'var(--accent-primary)',
                    color: 'var(--accent-primary-ink)',
                    boxShadow: '0 10px 26px -10px var(--accent-primary-glow)',
                  }}
                >
                  <BookOpen className="w-4 h-4" />
                  <span>{featuredBook.progressPercent > 0 ? 'متابعة القراءة' : 'افتح الكتاب'}</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onOpenUpload}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl text-xs sm:text-sm font-medium transition-all duration-200 cursor-pointer hover:brightness-110"
                  style={{
                    backgroundColor: 'var(--bg-elevated-2)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <Upload className="w-4 h-4" style={{ color: 'var(--accent-primary-text)' }} />
                  <span>رفع كتاب جديد</span>
                </button>
              </div>
            </div>
          </div>
          </div>
        </section>
      ) : (
        <section className="surface-card rounded-[26px] p-10 text-center">
          <div
            className="w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center"
            style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary-text)' }}
          >
            <BookOpen className="w-8 h-8" />
          </div>
          <h2 className="font-reading text-2xl font-bold mb-2">مكتبتك بانتظار أول كتاب</h2>
          <p className="text-sm mb-6" style={{ color: 'var(--text-muted)' }}>
            ارفع ملفاً بصيغة EPUB أو Markdown أو TXT لتبدأ تجربة القراءة العميقة.
          </p>
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-sm font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
          >
            <Plus className="w-4 h-4" />
            <span>إضافة أول كتاب</span>
          </button>
        </section>
      )}

      {/* Subtle Editorial Metrics Bar */}
      <section className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="surface-card rounded-2xl p-4 sm:px-5 flex items-center gap-3">
          <span
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary-text)' }}
          >
            <BookOpen className="w-4 h-4 sm:w-5 sm:h-5" />
          </span>
          <div className="min-w-0">
            <div className="text-lg sm:text-xl font-bold leading-none" style={{ color: 'var(--text-primary)' }}>
              {books.length}
            </div>
            <div className="text-[11px] sm:text-xs mt-1 truncate" style={{ color: 'var(--text-muted)' }}>
              كتاب ونص
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenVault}
          className="surface-card rounded-2xl p-4 sm:px-5 flex items-center gap-3 text-right transition-transform hover:-translate-y-0.5 cursor-pointer"
        >
          <span
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--accent-secondary-soft)', color: 'var(--accent-secondary)' }}
          >
            <Bookmark className="w-4 h-4 sm:w-5 sm:h-5" />
          </span>
          <div className="min-w-0">
            <div className="text-lg sm:text-xl font-bold leading-none" style={{ color: 'var(--text-primary)' }}>
              {highlights.length}
            </div>
            <div className="text-[11px] sm:text-xs mt-1 truncate" style={{ color: 'var(--text-muted)' }}>
              تظليل وخلاصة
            </div>
          </div>
        </button>

        <div className="surface-card rounded-2xl p-4 sm:px-5 flex items-center gap-3">
          <span
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary-text)' }}
          >
            <Clock className="w-4 h-4 sm:w-5 sm:h-5" />
          </span>
          <div className="min-w-0">
            <div className="text-lg sm:text-xl font-bold leading-none" style={{ color: 'var(--text-primary)' }}>
              {totalReadingMinutes}
            </div>
            <div className="text-[11px] sm:text-xs mt-1 truncate" style={{ color: 'var(--text-muted)' }}>
              دقيقة قراءة
            </div>
          </div>
        </div>
      </section>

      {/* Library Shelf Header + Search & Filters */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-reading text-2xl sm:text-[26px] font-bold" style={{ color: 'var(--text-primary)' }}>
              رفّ الكتب
            </h2>
            <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
              مختاراتك الفلسفية والأدبية والملفات المحفوظة على جهازك
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 sm:w-64">
              <Search
                className="w-4 h-4 absolute top-1/2 -translate-y-1/2 right-3.5 pointer-events-none"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ابحث عن كتاب أو مؤلف..."
                className="w-full pr-10 pl-8 py-2.5 rounded-xl text-xs sm:text-sm outline-none transition-all"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute top-1/2 -translate-y-1/2 left-2.5 p-1 rounded-full opacity-60 hover:opacity-100 cursor-pointer"
                  aria-label="مسح البحث"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenUpload}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer hover:brightness-110 shrink-0"
              style={{
                backgroundColor: 'var(--accent-primary-soft)',
                color: 'var(--accent-primary-text)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <Plus className="w-4 h-4" />
              <span>إضافة</span>
            </button>
          </div>
        </div>

        {/* Filter Chips */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {(
            [
              { id: 'all', label: 'الكل' },
              { id: 'seed', label: 'المختارات' },
              { id: 'epub', label: 'EPUB' },
              { id: 'md', label: 'Markdown' },
              { id: 'txt', label: 'TXT' },
            ] as const
          ).map((chip) => {
            const active = formatFilter === chip.id
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFormatFilter(chip.id)}
                className="px-3.5 py-1.5 rounded-full text-xs font-medium transition-all whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-elevated)',
                  color: active ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
                  border: active ? '1px solid transparent' : '1px solid var(--border-subtle)',
                }}
              >
                {chip.label}
              </button>
            )
          })}
        </div>

        {/* Book Cover Grid */}
        {filteredBooks.length === 0 ? (
          <div className="surface-card rounded-2xl p-10 text-center">
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              لا توجد كتب مطابقة للبحث الحالي.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-8 sm:gap-x-7 sm:gap-y-10 pt-2">
            {filteredBooks.map((book) => {
              const hlCount = highlightCountByBook[book.id] || 0
              return (
                <article key={book.id} className="group flex flex-col">
                  <div className="mb-3.5 perspective-[1000px]">
                    <BookCover
                      book={book}
                      onClick={() => onOpenBook(book)}
                      onDelete={onRequestDeleteBook}
                      showMenu
                      showProgress
                    />
                  </div>
                  <div className="space-y-1 px-0.5">
                    <h3
                      onClick={() => onOpenBook(book)}
                      className="font-reading text-[17px] sm:text-lg font-bold leading-snug line-clamp-1 cursor-pointer transition-colors group-hover:text-[var(--accent-primary)]"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {book.title}
                    </h3>
                    <p className="text-xs line-clamp-1" style={{ color: 'var(--text-muted)' }}>
                      {book.author}
                    </p>
                    <div className="flex items-center gap-2.5 pt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>{book.readingMinutes} د</span>
                      </span>
                      {hlCount > 0 && (
                        <span className="inline-flex items-center gap-1" style={{ color: 'var(--accent-primary-text)' }}>
                          <Bookmark className="w-3 h-3" />
                          <span>{hlCount}</span>
                        </span>
                      )}
                      {book.progressPercent > 0 && (
                        <span className="mr-auto font-medium" style={{ color: 'var(--accent-secondary)' }}>
                          {book.progressPercent}%
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}

            {/* Elegant Add New Book Tile */}
            <button
              type="button"
              onClick={onOpenUpload}
              className="group flex flex-col text-right cursor-pointer"
            >
              <div
                className="w-full aspect-[2/3] rounded-[4px_12px_12px_4px] border-2 border-dashed flex flex-col items-center justify-center gap-3 p-4 mb-3.5 transition-all duration-300 group-hover:-translate-y-1"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-muted)',
                }}
              >
                <span
                  className="w-12 h-12 rounded-2xl flex items-center justify-center transition-transform duration-300 group-hover:scale-110"
                  style={{
                    backgroundColor: 'var(--accent-primary-soft)',
                    color: 'var(--accent-primary-text)',
                  }}
                >
                  <Plus className="w-6 h-6" />
                </span>
                <span className="text-xs sm:text-sm font-semibold text-center" style={{ color: 'var(--text-primary)' }}>
                  رفع كتاب جديد
                </span>
                <span className="text-[11px] text-center opacity-75">EPUB · MD · TXT</span>
              </div>
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
