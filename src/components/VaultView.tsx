import React, { useMemo, useState } from 'react'
import {
  Bookmark,
  BookOpen,
  Check,
  Download,
  Edit3,
  FileDown,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import type { Book, Highlight, HighlightColor } from '../types'
import {
  buildBookHighlightsMarkdown,
  buildFullVaultMarkdown,
  downloadMarkdownFile,
} from '../utils/exportMarkdown'

interface VaultViewProps {
  books: Book[]
  highlights: Highlight[]
  onOpenBookAtHighlight: (highlight: Highlight) => void
  onUpdateHighlight: (highlight: Highlight) => Promise<void>
  onDeleteHighlight: (id: string) => Promise<void>
  onOpenQuoteStudio: (data: {
    quote: string
    bookTitle: string
    author: string
    chapterTitle?: string
  }) => void
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void
}

const COLOR_META: Record<HighlightColor, { label: string; hex: string; border: string }> = {
  gold: { label: 'ذهب', hex: '#D4AF37', border: 'var(--hl-gold-border)' },
  emerald: { label: 'زمرد', hex: '#3B9B7E', border: 'var(--hl-emerald-border)' },
  amber: { label: 'عنبر', hex: '#D9823F', border: 'var(--hl-amber-border)' },
  rose: { label: 'ورد', hex: '#C46678', border: 'var(--hl-rose-border)' },
  slate: { label: 'هادئ', hex: '#7A98C4', border: 'var(--hl-slate-border)' },
}

export const VaultView: React.FC<VaultViewProps> = ({
  books,
  highlights,
  onOpenBookAtHighlight,
  onUpdateHighlight,
  onDeleteHighlight,
  onOpenQuoteStudio,
  onNotify,
}) => {
  const [query, setQuery] = useState('')
  const [colorFilter, setColorFilter] = useState<'all' | HighlightColor>('all')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingNote, setEditingNote] = useState('')

  const bookMap = useMemo(() => {
    const map = new Map<string, Book>()
    books.forEach((b) => map.set(b.id, b))
    return map
  }, [books])

  const filteredHighlights = useMemo(() => {
    const q = query.trim().toLowerCase()
    return highlights.filter((h) => {
      if (colorFilter !== 'all' && h.color !== colorFilter) return false
      if (!q) return true
      return (
        h.quote.toLowerCase().includes(q) ||
        h.note.toLowerCase().includes(q) ||
        h.bookTitle.toLowerCase().includes(q) ||
        h.bookAuthor.toLowerCase().includes(q) ||
        (h.chapterTitle || '').toLowerCase().includes(q)
      )
    })
  }, [highlights, query, colorFilter])

  const groupedByBook = useMemo(() => {
    const map = new Map<string, { bookId: string; title: string; author: string; items: Highlight[] }>()
    for (const h of filteredHighlights) {
      const existing = map.get(h.bookId)
      if (existing) {
        existing.items.push(h)
      } else {
        map.set(h.bookId, {
          bookId: h.bookId,
          title: h.bookTitle,
          author: h.bookAuthor,
          items: [h],
        })
      }
    }
    return Array.from(map.values()).map((g) => ({
      ...g,
      items: g.items.sort((a, b) => a.blockIndex - b.blockIndex || a.createdAt - b.createdAt),
    }))
  }, [filteredHighlights])

  const handleExportBook = (bookId: string, title: string, author: string) => {
    const bookHighlights = highlights.filter((h) => h.bookId === bookId)
    if (bookHighlights.length === 0) return
    const md = buildBookHighlightsMarkdown(title, author, bookHighlights)
    downloadMarkdownFile(`خلاصة-${title}`, md)
    onNotify(`تم تصدير خلاصة «${title}» كملف Markdown`, 'success')
  }

  const handleExportAll = () => {
    if (highlights.length === 0) return
    const md = buildFullVaultMarkdown(highlights)
    downloadMarkdownFile('دفتر-خلاصات-مشكاة', md)
    onNotify('تم تصدير كامل دفتر الخلاصات بنجاح', 'success')
  }

  return (
    <div className="space-y-7 sm:space-y-8 pb-nav-safe animate-fade-in-up">
      {/* Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium mb-3"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              color: 'var(--accent-primary-text)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>خزينة الأفكار والهوامش</span>
          </div>
          <h1 className="font-reading text-3xl sm:text-4xl font-bold" style={{ color: 'var(--text-primary)' }}>
            دفتر الخلاصات
          </h1>
          <p className="text-xs sm:text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            {highlights.length} اقتباس وتظليل موزّع على {new Set(highlights.map((h) => h.bookId)).size} كتب
          </p>
        </div>

        {highlights.length > 0 && (
          <button
            type="button"
            onClick={handleExportAll}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer hover:brightness-110 self-start sm:self-auto"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--accent-primary-text)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <FileDown className="w-4 h-4" />
            <span>تصدير الكل (.md)</span>
          </button>
        )}
      </section>

      {/* Search + Color Filters */}
      <section className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 absolute top-1/2 -translate-y-1/2 right-3.5 pointer-events-none"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث داخل الاقتباسات والهوامش..."
            className="w-full pr-10 pl-9 py-2.5 rounded-xl text-xs sm:text-sm outline-none"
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
              className="absolute top-1/2 -translate-y-1/2 left-3 p-1 opacity-60 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setColorFilter('all')}
            className="px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: colorFilter === 'all' ? 'var(--accent-primary)' : 'var(--bg-elevated)',
              color: colorFilter === 'all' ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            الكل
          </button>
          {(['gold', 'emerald', 'amber', 'rose'] as HighlightColor[]).map((c) => {
            const active = colorFilter === c
            return (
              <button
                key={c}
                type="button"
                onClick={() => setColorFilter(c)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-elevated)',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  border: active ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                }}
              >
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLOR_META[c].hex }} />
                <span>{COLOR_META[c].label}</span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Grouped Highlights */}
      {groupedByBook.length === 0 ? (
        <div className="surface-card rounded-3xl p-12 text-center space-y-3">
          <div
            className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center"
            style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary-text)' }}
          >
            <Bookmark className="w-7 h-7" />
          </div>
          <h3 className="font-reading text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
            {highlights.length === 0 ? 'دفتر الخلاصات فارغ حالياً' : 'لا توجد نتائج مطابقة'}
          </h3>
          <p className="text-xs sm:text-sm max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
            {highlights.length === 0
              ? 'افتح أي كتاب وحدّد العبارات التي تلهمك لتظليلها وإضافة هوامشك وصناعة بطاقات اقتباس.'
              : 'جرّب البحث بكلمة أخرى أو إزالة فلتر اللون.'}
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedByBook.map((group) => {
            const existsInLibrary = bookMap.has(group.bookId)
            return (
              <section key={group.bookId} className="space-y-4">
                {/* Book group header */}
                <div
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--accent-primary-soft)',
                        color: 'var(--accent-primary-text)',
                        border: '1px solid var(--border-strong)',
                      }}
                    >
                      <BookOpen className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <h2
                        className="font-reading text-xl sm:text-2xl font-bold truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {group.title}
                      </h2>
                      <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                        {group.author} · {group.items.length} تظليل
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleExportBook(group.bookId, group.title, group.author)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer hover:brightness-110 self-start sm:self-auto shrink-0"
                    style={{
                      backgroundColor: 'var(--accent-primary-soft)',
                      color: 'var(--accent-primary-text)',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تصدير Markdown</span>
                  </button>
                </div>

                {/* Highlights grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {group.items.map((hl) => {
                    const isEditing = editingId === hl.id
                    const colorInfo = COLOR_META[hl.color] || COLOR_META.gold
                    return (
                      <article
                        key={hl.id}
                        className="surface-card rounded-2xl p-5 flex flex-col justify-between gap-4 transition-transform duration-200 hover:-translate-y-0.5"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full"
                              style={{
                                backgroundColor: 'var(--bg-sunken)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              <span
                                className="w-2 h-2 rounded-full"
                                style={{ backgroundColor: colorInfo.hex }}
                              />
                              <span className="truncate max-w-[180px]">
                                {hl.chapterTitle || 'مقتطف'}
                              </span>
                            </span>
                            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              {new Intl.DateTimeFormat('ar-EG', {
                                day: 'numeric',
                                month: 'short',
                              }).format(hl.createdAt)}
                            </span>
                          </div>

                          <blockquote
                            className="font-reading text-[18px] leading-[1.85] pr-3.5"
                            style={{
                              borderRight: `3px solid ${colorInfo.border}`,
                              color: 'var(--text-primary)',
                            }}
                          >
                            {hl.quote}
                          </blockquote>

                          {isEditing ? (
                            <div className="space-y-2 pt-1">
                              <textarea
                                value={editingNote}
                                onChange={(e) => setEditingNote(e.target.value)}
                                rows={3}
                                autoFocus
                                placeholder="اكتب هامشك..."
                                className="w-full rounded-xl p-2.5 text-xs outline-none resize-none"
                                style={{
                                  backgroundColor: 'var(--bg-sunken)',
                                  color: 'var(--text-primary)',
                                  border: '1px solid var(--border-strong)',
                                }}
                              />
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                                  style={{ color: 'var(--text-muted)' }}
                                >
                                  إلغاء
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    void onUpdateHighlight({
                                      ...hl,
                                      note: editingNote.trim(),
                                      updatedAt: Date.now(),
                                    })
                                    setEditingId(null)
                                    onNotify('تم حفظ الهامش', 'success')
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                                  style={{
                                    backgroundColor: 'var(--accent-primary)',
                                    color: 'var(--accent-primary-ink)',
                                  }}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>حفظ</span>
                                </button>
                              </div>
                            </div>
                          ) : hl.note ? (
                            <p
                              className="text-xs leading-relaxed px-3 py-2.5 rounded-xl"
                              style={{
                                backgroundColor: 'var(--bg-sunken)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {hl.note}
                            </p>
                          ) : null}
                        </div>

                        {/* Actions footer */}
                        <div
                          className="flex items-center justify-between gap-2 pt-3 border-t"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                onOpenQuoteStudio({
                                  quote: hl.quote,
                                  bookTitle: hl.bookTitle,
                                  author: hl.bookAuthor,
                                  chapterTitle: hl.chapterTitle,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors"
                              style={{
                                backgroundColor: 'var(--accent-primary-soft)',
                                color: 'var(--accent-primary-text)',
                              }}
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>بطاقة اقتباس</span>
                            </button>

                            {existsInLibrary && (
                              <button
                                type="button"
                                onClick={() => onOpenBookAtHighlight(hl)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer transition-colors hover:brightness-110"
                                style={{ color: 'var(--text-secondary)', backgroundColor: 'var(--bg-sunken)' }}
                              >
                                <BookOpen className="w-3.5 h-3.5" />
                                <span>في الكتاب</span>
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(hl.id)
                                setEditingNote(hl.note)
                              }}
                              title="تعديل الهامش"
                              className="p-1.5 rounded-lg cursor-pointer transition-colors hover:brightness-110"
                              style={{ color: 'var(--text-muted)', backgroundColor: 'var(--bg-sunken)' }}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void onDeleteHighlight(hl.id)
                                onNotify('حُذف التظليل', 'info')
                              }}
                              title="حذف"
                              className="p-1.5 rounded-lg cursor-pointer text-rose-400/80 hover:text-rose-400 hover:bg-rose-500/10"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
