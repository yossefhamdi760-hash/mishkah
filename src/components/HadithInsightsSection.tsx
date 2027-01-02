import React, { useMemo, useState } from 'react'
import {
  BadgeCheck,
  Bookmark,
  BookOpen,
  Heart,
  Network,
  Sparkles,
} from 'lucide-react'
import {
  HADITH_INSIGHTS,
  INSIGHT_CATEGORIES,
  type HadithInsightItem,
  type InsightCategory,
} from '../data/hadithInsights'
import type { NavigationIntent, StudioLaunchPayload } from '../types'

interface HadithInsightsSectionProps {
  onOpenStudio: (payload: StudioLaunchPayload) => void
  onNavigateIntent?: (intent: NavigationIntent) => void
  onNotify?: (message: string, tone?: 'success' | 'info' | 'error') => void
}

const LIKES_KEY = 'mishkah_insight_likes_v1'
const SAVED_KEY = 'mishkah_insight_saved_v1'

function readIdSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set()
  } catch {
    return new Set()
  }
}

function writeIdSet(key: string, set: Set<string>) {
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(set)))
  } catch {
    // ignore storage quota errors
  }
}

export const HadithInsightsSection: React.FC<HadithInsightsSectionProps> = ({
  onOpenStudio,
  onNavigateIntent,
  onNotify,
}) => {
  const [category, setCategory] = useState<InsightCategory>('الكل')
  const [likedIds, setLikedIds] = useState<Set<string>>(() => readIdSet(LIKES_KEY))
  const [savedIds, setSavedIds] = useState<Set<string>>(() => readIdSet(SAVED_KEY))
  const [showAll, setShowAll] = useState(false)

  const filtered = useMemo(() => {
    const list =
      category === 'الكل'
        ? HADITH_INSIGHTS
        : HADITH_INSIGHTS.filter((item) => item.category === category)
    return showAll ? list : list.slice(0, 6)
  }, [category, showAll])

  const totalMatching = useMemo(
    () =>
      category === 'الكل'
        ? HADITH_INSIGHTS.length
        : HADITH_INSIGHTS.filter((item) => item.category === category).length,
    [category]
  )

  const toggleLike = (id: string) => {
    setLikedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      writeIdSet(LIKES_KEY, next)
      return next
    })
  }

  const toggleSave = (item: HadithInsightItem) => {
    setSavedIds((prev) => {
      const next = new Set(prev)
      const saving = !next.has(item.id)
      if (saving) next.add(item.id)
      else next.delete(item.id)
      writeIdSet(SAVED_KEY, next)
      onNotify?.(
        saving ? `حُفظت فائدة «${item.hadithTitle}» في قائمتك` : 'أُزيلت الفائدة من المحفوظات',
        'info'
      )
      return next
    })
  }

  return (
    <section
      aria-labelledby="hadith-insights-heading"
      className="space-y-5 sm:space-y-6"
    >
      {/* Section Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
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
            <span>مجلس الفوائد الموثّقة</span>
          </div>
          <h2
            id="hadith-insights-heading"
            className="font-reading text-2xl sm:text-3xl font-bold"
            style={{ color: 'var(--text-primary)' }}
          >
            فوائد وشروح على الأحاديث
          </h2>
          <p className="text-xs sm:text-sm max-w-2xl" style={{ color: 'var(--text-muted)' }}>
            وقفات علمية موجزة مرتبطة مباشرة بأحاديث صحيحة من الكتب المعتمدة؛ استكشف إسناد كل حديث داخل الشبكة الكونية أو صمّمه كبطاقة أنيقة.
          </p>
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {INSIGHT_CATEGORIES.map((cat) => {
            const active = category === cat
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat)
                  setShowAll(false)
                }}
                className="px-3.5 py-1.5 rounded-full text-[11.5px] font-semibold whitespace-nowrap cursor-pointer transition-all"
                style={{
                  backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-elevated)',
                  color: active ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
                  border: active ? '1px solid transparent' : '1px solid var(--border-subtle)',
                }}
              >
                {cat}
              </button>
            )
          })}
        </div>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((item) => {
          const liked = likedIds.has(item.id)
          const saved = savedIds.has(item.id)
          return (
            <article
              key={item.id}
              className="group surface-card rounded-[24px] p-5 flex flex-col gap-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--border-strong)]"
            >
              {/* Top Row: Author + Verified Badge + Category */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold text-white shrink-0 shadow-sm"
                    style={{
                      background: `linear-gradient(135deg, ${item.author.from}, ${item.author.to})`,
                    }}
                  >
                    {item.author.initials}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                      <span className="truncate">{item.author.name}</span>
                      {item.author.verified && (
                        <BadgeCheck
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: 'var(--accent-primary-text)' }}
                          aria-label="حساب علمي موثّق"
                        />
                      )}
                    </div>
                    <div className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {item.author.role} · {item.publishedLabel}
                    </div>
                  </div>
                </div>

                <span
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: 'var(--bg-sunken)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {item.category}
                </span>
              </div>

              {/* Linked Authentic Hadith Quote Box */}
              <blockquote
                className="rounded-2xl p-3.5 space-y-2"
                style={{
                  backgroundColor: 'var(--bg-sunken)',
                  borderRight: `3px solid ${item.sourceColor}`,
                  borderTop: '1px solid var(--border-subtle)',
                  borderLeft: '1px solid var(--border-subtle)',
                  borderBottom: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span
                    className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold"
                    style={{ color: item.sourceColor }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: item.sourceColor }}
                    />
                    <span>{item.sourceLabel}</span>
                  </span>
                  <span
                    className="text-[9.5px] font-bold px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor: 'rgba(59, 163, 133, 0.14)',
                      color: 'var(--accent-secondary)',
                    }}
                  >
                    {item.rulingBadge}
                  </span>
                </div>
                <p
                  className="font-reading text-[15.5px] sm:text-[16.5px] leading-[1.8] line-clamp-3"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {item.hadithSnippet}
                </p>
              </blockquote>

              {/* Scholarly Reflection / Benefit */}
              <div className="space-y-1.5 flex-1">
                <h3
                  className="text-[13.5px] font-bold leading-snug"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {item.benefitTitle}
                </h3>
                <p
                  className="text-xs leading-[1.85]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {item.benefitBody}
                </p>
              </div>

              {/* Footer Actions */}
              <div
                className="pt-3 mt-auto border-t flex flex-col gap-2.5"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onNavigateIntent?.({
                        section: 'isnad',
                        isnadHadithId: item.hadithId,
                      })
                    }
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-[11px] font-semibold cursor-pointer transition-all hover:brightness-110 active:scale-[0.98]"
                    style={{
                      backgroundColor: 'var(--accent-primary-soft)',
                      color: 'var(--accent-primary-text)',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    <Network className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">عرض في الشبكة</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onOpenStudio({
                        quote: `${item.hadithSnippet.replace(/^[«"]|[»"]$/g, '')}\n\n${item.benefitBody}`,
                        bookTitle: item.hadithTitle,
                        author: `${item.sourceLabel} · ${item.author.name}`,
                        badgeLabel: `${item.category} · ${item.rulingBadge}`,
                        accent: 'gold',
                      })
                    }
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-[11px] font-semibold cursor-pointer transition-all hover:brightness-110 active:scale-[0.98]"
                    style={{
                      backgroundColor: 'var(--bg-elevated-2)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary-text)' }} />
                    <span className="truncate">تصميم بطاقة</span>
                  </button>
                </div>

                <div className="flex items-center justify-between px-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  <button
                    type="button"
                    onClick={() => toggleLike(item.id)}
                    className="inline-flex items-center gap-1 cursor-pointer transition-colors hover:brightness-125"
                    style={{ color: liked ? '#E06C75' : 'var(--text-muted)' }}
                    aria-pressed={liked}
                  >
                    <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
                    <span className="tabular-nums font-medium">
                      {item.initialLikes + (liked ? 1 : 0)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleSave(item)}
                    className="inline-flex items-center gap-1 cursor-pointer transition-colors hover:brightness-125"
                    style={{ color: saved ? 'var(--accent-primary-text)' : 'var(--text-muted)' }}
                    aria-pressed={saved}
                  >
                    <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} />
                    <span>{saved ? 'محفوظة' : 'حفظ الفائدة'}</span>
                  </button>
                </div>
              </div>
            </article>
          )
        })}
      </div>

      {/* Expand / View More Button */}
      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
        {totalMatching > 6 && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="px-5 py-2.5 rounded-full text-xs font-semibold cursor-pointer transition-all hover:brightness-110"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            {showAll ? 'عرض أقل' : `عرض كل الفوائد (${totalMatching})`}
          </button>
        )}

        <button
          type="button"
          onClick={() => onNavigateIntent?.({ section: 'majlis' })}
          className="px-5 py-2.5 rounded-full text-xs font-semibold cursor-pointer transition-all hover:brightness-110"
          style={{
            backgroundColor: 'var(--accent-primary-soft)',
            color: 'var(--accent-primary-text)',
            border: '1px solid var(--border-strong)',
          }}
        >
          تصفح المجلس العلمي الكامل ←
        </button>
      </div>
    </section>
  )
}
