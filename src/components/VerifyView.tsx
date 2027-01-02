import React, { useEffect, useMemo, useState } from 'react'
import {
  AlertOctagon,
  Bot,
  CheckCircle2,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import {
  MISATTRIBUTED_HADITHS,
  type HadithRuling,
  type MisattributedEntry,
} from '../data/misattributedHadiths'
import type { AiLaunchPayload, StudioLaunchPayload } from '../types'

interface VerifyViewProps {
  onOpenStudio: (payload: StudioLaunchPayload) => void
  onOpenAi: (payload: AiLaunchPayload) => void
  initialQuery?: string | null
  onClearInitialQuery?: () => void
}

const RULING_STYLES: Record<HadithRuling, { bg: string; color: string; border: string }> = {
  'لا أصل له': {
    bg: 'var(--badge-warn-bg)',
    color: 'var(--badge-warn-ink)',
    border: 'var(--badge-warn-border)',
  },
  'ضعيف جداً': {
    bg: 'var(--accent-primary-soft)',
    color: 'var(--accent-primary-text)',
    border: 'var(--border-strong)',
  },
  موضوع: {
    bg: 'var(--badge-danger-bg)',
    color: 'var(--badge-danger-ink)',
    border: 'var(--badge-danger-border)',
  },
}

const CATEGORIES = ['الكل', 'أخلاق وسلوك', 'عبادات', 'علم وتفكر', 'اجتماعيات', 'مواسم'] as const

export const VerifyView: React.FC<VerifyViewProps> = ({
  onOpenStudio,
  onOpenAi,
  initialQuery,
  onClearInitialQuery,
}) => {
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (!initialQuery) return
    setQuery(initialQuery)
    onClearInitialQuery?.()
  }, [initialQuery, onClearInitialQuery])
  const [rulingFilter, setRulingFilter] = useState<'all' | HadithRuling>('all')
  const [categoryFilter, setCategoryFilter] = useState<(typeof CATEGORIES)[number]>('الكل')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return MISATTRIBUTED_HADITHS.filter((entry) => {
      if (rulingFilter !== 'all' && entry.ruling !== rulingFilter) return false
      if (categoryFilter !== 'الكل' && entry.category !== categoryFilter) return false
      if (!q) return true
      return (
        entry.spreadText.toLowerCase().includes(q) ||
        entry.reason.toLowerCase().includes(q) ||
        entry.authenticAlternative.toLowerCase().includes(q) ||
        entry.alternativeSource.toLowerCase().includes(q)
      )
    })
  }, [query, rulingFilter, categoryFilter])

  const openCorrectionCard = (entry: MisattributedEntry) => {
    onOpenStudio({
      quote: entry.authenticAlternative.replace(/^[«"]|[»"]$/g, ''),
      spreadText: entry.spreadText,
      rulingLabel: entry.ruling,
      bookTitle: 'البديل الصحيح الثابت',
      author: entry.alternativeSource,
      template: 'verify',
      accent: 'emerald',
      badgeLabel: 'مرصد التثبّت · منتشر ولا يصح',
    })
  }

  return (
    <div className="space-y-6 sm:space-y-8 pb-nav-safe animate-fade-in-up">
      {/* Header */}
      <section className="hero-ambient-glow">
        <div className="surface-card rounded-[26px] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--badge-danger-bg)',
                color: 'var(--badge-danger-ink)',
                border: '1px solid var(--badge-danger-border)',
              }}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>مرصد التثبّت الموثّق</span>
            </div>
            <h1 className="font-reading text-3xl sm:text-4xl font-bold" style={{ color: 'var(--text-primary)' }}>
              منتشر ولا يصح
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              دليل هادئ ومختصر لأشهر العبارات والأحاديث المنتشرة خطأً على الإنترنت، مقرونةً بالبديل الصحيح الثابت من الصحيحين والسنن مع بطاقات تصحيح جاهزة للنشر.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div
              className="px-4 py-3 rounded-2xl text-center"
              style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
            >
              <div className="text-2xl font-bold tabular-nums" style={{ color: 'var(--accent-primary-text)' }}>
                {MISATTRIBUTED_HADITHS.length}
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                رصد موثّق
              </div>
            </div>
            <div
              className="px-4 py-3 rounded-2xl text-center"
              style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
            >
              <div className="text-2xl font-bold tabular-nums" style={{ color: 'var(--accent-secondary)' }}>
                100%
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                بديل صحيح
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Search & Filters */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 absolute top-1/2 -translate-y-1/2 right-3.5 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث بعبارة منتشرة أو مصدر حديث..."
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
            {(['all', 'لا أصل له', 'ضعيف جداً', 'موضوع'] as const).map((r) => {
              const active = rulingFilter === r
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRulingFilter(r)}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer transition-all"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-elevated)',
                    color: active ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
                    border: active ? '1px solid transparent' : '1px solid var(--border-subtle)',
                  }}
                >
                  {r === 'all' ? 'كل الأحكام' : r}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => {
            const active = categoryFilter === cat
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className="px-3 py-1.5 rounded-full text-[11px] font-medium whitespace-nowrap cursor-pointer transition-all"
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                  color: active ? 'var(--accent-primary-text)' : 'var(--text-muted)',
                  border: active ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                }}
              >
                {cat}
              </button>
            )
          })}
        </div>
      </section>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <div className="surface-card rounded-3xl p-12 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          لا توجد نتائج مطابقة لبحثك الحالي.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
          {filtered.map((entry) => {
            const style = RULING_STYLES[entry.ruling]
            return (
              <article
                key={entry.id}
                className="surface-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5 transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div className="space-y-4">
                  {/* Top meta: Ruling badge + category */}
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold"
                      style={{
                        backgroundColor: style.bg,
                        color: style.color,
                        border: `1px solid ${style.border}`,
                      }}
                    >
                      <AlertOctagon className="w-3.5 h-3.5" />
                      <span>{entry.ruling}</span>
                    </span>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {entry.category}
                    </span>
                  </div>

                  {/* Spread text */}
                  <div
                    className="rounded-2xl p-4"
                    style={{
                      backgroundColor: 'var(--bg-sunken)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="text-[10.5px] font-medium mb-1.5" style={{ color: style.color }}>
                      المنتشر خطأً
                    </div>
                    <p
                      className="font-reading text-xl leading-[1.6] line-through decoration-rose-400/50"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      «{entry.spreadText}»
                    </p>
                  </div>

                  {/* Calm concise reason */}
                  <p className="text-xs sm:text-[13px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {entry.reason}
                  </p>

                  {/* Authentic Alternative */}
                  <div
                    className="rounded-2xl p-4 space-y-2"
                    style={{
                      background: 'linear-gradient(145deg, rgba(59, 155, 126, 0.14), rgba(59, 155, 126, 0.04))',
                      border: '1px solid rgba(59, 155, 126, 0.30)',
                    }}
                  >
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--accent-secondary)' }}>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>البديل الصحيح الثابت</span>
                    </div>
                    <blockquote className="font-reading text-[19px] leading-[1.75]" style={{ color: 'var(--text-primary)' }}>
                      {entry.authenticAlternative}
                    </blockquote>
                    <div className="text-[11px] font-medium" style={{ color: 'var(--accent-secondary)' }}>
                      {entry.alternativeSource}
                    </div>
                    <p className="text-[11px] opacity-85" style={{ color: 'var(--text-secondary)' }}>
                      {entry.alternativeNote}
                    </p>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <button
                    type="button"
                    onClick={() => openCorrectionCard(entry)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold cursor-pointer transition-all hover:brightness-110"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-primary-ink)',
                    }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>صحّح المعلومة ببطاقة أنيقة</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onOpenAi({
                        contextText: `العبارة المنتشرة: «${entry.spreadText}» (${entry.ruling}). البديل الصحيح: ${entry.authenticAlternative} (${entry.alternativeSource}).`,
                        contextTitle: `توضيح: ${entry.spreadText}`,
                        autoPrompt: 'post',
                      })
                    }
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 rounded-xl text-xs font-medium cursor-pointer hover:brightness-110"
                    style={{
                      backgroundColor: 'var(--bg-elevated-2)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <Bot className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary-text)' }} />
                    <span>صياغة منشور</span>
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
