import React, { useMemo, useState } from 'react'
import {
  ArrowRight,
  BadgeCheck,
  Bookmark,
  Check,
  Copy,
  Heart,
  Lock,
  PenLine,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import {
  canUserPublish,
  getCurrentMajlisSession,
  MAJLIS_CATEGORIES,
  MAJLIS_SEED_POSTS,
  MAJLIS_SEED_PROFILES,
  type MajlisCategory,
  type MajlisPost,
  type MajlisProfile,
} from '../services/majlisService'
import type { StudioLaunchPayload } from '../types'
import { arabicIncludes } from '../utils/arabicNormalize'

interface MajlisViewProps {
  onOpenStudio: (payload: StudioLaunchPayload) => void
  onNotify?: (message: string, tone?: 'success' | 'info' | 'error') => void
}

const LIKES_KEY = 'mishkah-majlis-likes-v1'
const BOOKMARKS_KEY = 'mishkah-majlis-bookmarks-v1'

function loadIdSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key)
    if (raw) return new Set(JSON.parse(raw) as string[])
  } catch {
    // ignore
  }
  return new Set()
}

function saveIdSet(key: string, set: Set<string>): void {
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(set)))
  } catch {
    // ignore
  }
}

export const MajlisView: React.FC<MajlisViewProps> = ({ onOpenStudio, onNotify }) => {
  const session = useMemo(() => getCurrentMajlisSession(), [])
  const userCanPublish = canUserPublish(session)

  const [tab, setTab] = useState<'feed' | 'profiles'>('feed')
  const [category, setCategory] = useState<MajlisCategory>('الكل')
  const [query, setQuery] = useState('')
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null)
  const [publishDialogOpen, setPublishDialogOpen] = useState(false)
  const [likedIds, setLikedIds] = useState<Set<string>>(() => loadIdSet(LIKES_KEY))
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(() => loadIdSet(BOOKMARKS_KEY))
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const profilesById = useMemo(() => {
    const map = new Map<string, MajlisProfile>()
    for (const p of MAJLIS_SEED_PROFILES) map.set(p.id, p)
    return map
  }, [])

  const selectedProfile = selectedProfileId ? profilesById.get(selectedProfileId) ?? null : null

  const filteredPosts = useMemo(() => {
    return MAJLIS_SEED_POSTS.filter((post) => {
      if (selectedProfile && post.authorId !== selectedProfile.id) return false
      if (category !== 'الكل' && post.category !== category) return false
      if (query.trim()) {
        const author = profilesById.get(post.authorId)
        const hit =
          arabicIncludes(post.title, query) ||
          arabicIncludes(post.body, query) ||
          arabicIncludes(post.reference, query) ||
          post.tags.some((t) => arabicIncludes(t, query)) ||
          (author ? arabicIncludes(author.displayName, query) : false)
        if (!hit) return false
      }
      return true
    })
  }, [category, query, selectedProfile, profilesById])

  const toggleLike = (id: string) => {
    setLikedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      saveIdSet(LIKES_KEY, next)
      return next
    })
  }

  const toggleBookmark = (id: string) => {
    setBookmarkedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
        onNotify?.('أُزيل المنشور من المحفوظات', 'info')
      } else {
        next.add(id)
        onNotify?.('حُفظ المنشور في قائمتك محلياً', 'success')
      }
      saveIdSet(BOOKMARKS_KEY, next)
      return next
    })
  }

  const handleCopyPost = async (post: MajlisPost) => {
    const author = profilesById.get(post.authorId)
    const text = `${post.title}\n\n${post.body}\n\n[${post.reference}]\n— ${author?.displayName || 'مِشكاة'}`
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(post.id)
      onNotify?.('نُسخت الفائدة العلمية بنجاح', 'success')
      window.setTimeout(() => setCopiedId(null), 1700)
    } catch {
      onNotify?.('تعذر النسخ التلقائي.', 'error')
    }
  }

  const handleSharePost = async (post: MajlisPost) => {
    const author = profilesById.get(post.authorId)
    const text = `${post.title}\n\n${post.body}\n\n(${post.reference}) — ${author?.displayName || 'مِشكاة'}`
    if (navigator.share) {
      try {
        await navigator.share({ title: post.title, text })
        return
      } catch {
        // cancelled
      }
    }
    await handleCopyPost(post)
  }

  const handlePublishClick = () => {
    if (!userCanPublish) {
      setPublishDialogOpen(true)
      return
    }
    // Ready hook for Supabase authenticated publishing modal
    onNotify?.('مساحة النشر جاهزة للربط بقاعدة البيانات.', 'info')
  }

  const renderPostCard = (post: MajlisPost) => {
    const author = profilesById.get(post.authorId)
    const liked = likedIds.has(post.id)
    const saved = bookmarkedIds.has(post.id)
    const totalLikes = post.likesCount + (liked ? 1 : 0)

    return (
      <article
        key={post.id}
        className="surface-card rounded-[24px] p-4 sm:p-6 space-y-3.5 transition-all hover:border-[var(--border-strong)]"
      >
        {/* Author Header */}
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              if (author) {
                setSelectedProfileId(author.id)
                setTab('feed')
              }
            }}
            className="flex items-center gap-3 text-right cursor-pointer min-w-0 group"
          >
            <span
              className="w-10 h-10 rounded-2xl flex items-center justify-center font-reading text-lg font-bold text-white shrink-0 shadow-sm"
              style={{
                background: author
                  ? `linear-gradient(135deg, ${author.avatarFrom}, ${author.avatarTo})`
                  : 'var(--accent-primary)',
              }}
            >
              {author?.avatarInitials || 'م'}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs sm:text-[13px] font-bold truncate group-hover:underline" style={{ color: 'var(--text-primary)' }}>
                  {author?.displayName || 'مِشكاة'}
                </span>
                {author?.verified && (
                  <BadgeCheck className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary-text)' }} />
                )}
              </div>
              <div className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                {author?.title} · {post.createdAtLabel}
              </div>
            </div>
          </button>

          <span
            className="text-[10px] font-semibold px-2.5 py-1 rounded-full shrink-0"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              color: 'var(--accent-primary-text)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            {post.category}
          </span>
        </div>

        {/* Content */}
        <div className="space-y-2">
          <h3 className="font-reading text-xl sm:text-[22px] font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
            {post.title}
          </h3>
          <p className="font-reading text-[17px] sm:text-[18px] leading-[1.85]" style={{ color: 'var(--text-secondary)' }}>
            {post.body}
          </p>
        </div>

        {/* Source & Tags */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span
            className="inline-flex items-center gap-1.5 text-[11px] font-medium"
            style={{ color: 'var(--accent-primary-text)' }}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{post.reference}</span>
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {post.tags.map((tag) => (
              <span
                key={tag}
                className="text-[10px] px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: 'var(--bg-sunken)',
                  color: 'var(--text-muted)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                #{tag}
              </span>
            ))}
          </div>
        </div>

        {/* Action Bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => toggleLike(post.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl text-[11px] font-semibold cursor-pointer transition-all active:scale-95"
              style={{
                backgroundColor: liked ? 'rgba(224, 112, 130, 0.14)' : 'var(--bg-sunken)',
                color: liked ? '#E07082' : 'var(--text-secondary)',
                border: liked ? '1px solid rgba(224, 112, 130, 0.35)' : '1px solid var(--border-subtle)',
              }}
            >
              <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
              <span className="tabular-nums">{totalLikes}</span>
            </button>

            <button
              type="button"
              onClick={() => toggleBookmark(post.id)}
              className="inline-flex items-center justify-center p-2 min-h-[36px] min-w-[36px] rounded-xl cursor-pointer transition-all active:scale-95"
              style={{
                backgroundColor: saved ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                color: saved ? 'var(--accent-primary-text)' : 'var(--text-secondary)',
                border: saved ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
              }}
              aria-label="حفظ الفائدة"
            >
              <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => void handleCopyPost(post)}
              className="inline-flex items-center justify-center p-2 min-h-[36px] min-w-[36px] rounded-xl cursor-pointer transition-all active:scale-95"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: copiedId === post.id ? 'var(--accent-secondary)' : 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
              aria-label="نسخ المنشور"
            >
              {copiedId === post.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => void handleSharePost(post)}
              className="inline-flex items-center justify-center p-2 min-h-[36px] min-w-[36px] rounded-xl cursor-pointer transition-all active:scale-95"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
              aria-label="مشاركة"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              onOpenStudio({
                quote: post.body,
                bookTitle: post.title,
                author: `${author?.displayName || 'مِشكاة'} — ${post.reference}`,
                template: 'dark',
                accent: 'gold',
                badgeLabel: post.category,
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl text-[11px] font-semibold cursor-pointer transition-all hover:brightness-110"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              color: 'var(--accent-primary-text)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>بطاقة</span>
          </button>
        </div>
      </article>
    )
  }

  return (
    <div className="space-y-5 sm:space-y-6 pb-nav-safe animate-fade-in-up">
      {/* Header Banner */}
      <section className="surface-card rounded-[26px] p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              color: 'var(--accent-primary-text)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <Users className="w-3.5 h-3.5" />
            <span>المجلس العلمي · قراءة حرة للجميع</span>
          </div>
          <h1 className="font-reading text-3xl sm:text-4xl font-bold" style={{ color: 'var(--text-primary)' }}>
            المجلس والمنشورات
          </h1>
          <p className="text-xs sm:text-[13px] max-w-2xl" style={{ color: 'var(--text-secondary)' }}>
            مساحة هادئة للفوائد العلمية المحقّقة، والوقفات التدبّرية، والحسابات الشخصية الموثّقة. مهيّأة للربط المباشر مع Supabase.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePublishClick}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-2xl text-xs font-bold cursor-pointer transition-all hover:brightness-110 active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-ink)',
              boxShadow: '0 8px 20px -10px var(--accent-primary-glow)',
            }}
          >
            {userCanPublish ? <PenLine className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            <span>نشر فائدة</span>
          </button>
        </div>
      </section>

      {/* Tabs + Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="inline-flex items-center p-1 rounded-2xl self-start"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => setTab('feed')}
            className="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all"
            style={{
              backgroundColor: tab === 'feed' ? 'var(--accent-primary-soft)' : 'transparent',
              color: tab === 'feed' ? 'var(--accent-primary-text)' : 'var(--text-muted)',
              boxShadow: tab === 'feed' ? 'inset 0 0 0 1px var(--border-strong)' : 'none',
            }}
          >
            المنشورات ({MAJLIS_SEED_POSTS.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('profiles')}
            className="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all"
            style={{
              backgroundColor: tab === 'profiles' ? 'var(--accent-primary-soft)' : 'transparent',
              color: tab === 'profiles' ? 'var(--accent-primary-text)' : 'var(--text-muted)',
              boxShadow: tab === 'profiles' ? 'inset 0 0 0 1px var(--border-strong)' : 'none',
            }}
          >
            الحسابات الموثّقة ({MAJLIS_SEED_PROFILES.length})
          </button>
        </div>

        {tab === 'feed' && (
          <div
            className="flex items-center gap-2 px-3.5 h-10 rounded-2xl flex-1 sm:max-w-xs"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث في الفوائد والوسوم..."
              className="flex-1 bg-transparent text-xs outline-none min-w-0"
              style={{ color: 'var(--text-primary)' }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="p-0.5 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
                aria-label="مسح"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Selected Profile View Banner */}
      {selectedProfile && tab === 'feed' && (
        <section
          className="surface-card rounded-[24px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fade-in-up"
          style={{ border: '1px solid var(--border-strong)' }}
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <span
              className="w-14 h-14 rounded-2xl flex items-center justify-center font-reading text-2xl font-bold text-white shrink-0"
              style={{
                background: `linear-gradient(135deg, ${selectedProfile.avatarFrom}, ${selectedProfile.avatarTo})`,
              }}
            >
              {selectedProfile.avatarInitials}
            </span>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="font-reading text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
                  {selectedProfile.displayName}
                </h2>
                {selectedProfile.verified && (
                  <BadgeCheck className="w-5 h-5" style={{ color: 'var(--accent-primary-text)' }} />
                )}
                <span dir="ltr" className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
                  {selectedProfile.handle}
                </span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {selectedProfile.bio}
              </p>
              <div className="flex flex-wrap items-center gap-3 text-[11px] pt-1" style={{ color: 'var(--text-muted)' }}>
                <span>التخصص: <strong style={{ color: 'var(--text-primary)' }}>{selectedProfile.specialty}</strong></span>
                <span>{selectedProfile.joinedLabel}</span>
                <span>{selectedProfile.followersLabel} متابع</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedProfileId(null)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer self-start sm:self-center shrink-0"
            style={{
              backgroundColor: 'var(--bg-sunken)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>عرض كل المجلس</span>
          </button>
        </section>
      )}

      {tab === 'feed' ? (
        <>
          {/* Category Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {MAJLIS_CATEGORIES.map((cat) => {
              const active = category === cat
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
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

          {/* Posts Feed */}
          {filteredPosts.length > 0 ? (
            <div className="space-y-4">
              {filteredPosts.map(renderPostCard)}
            </div>
          ) : (
            <div className="surface-card rounded-[24px] py-14 px-6 text-center space-y-2">
              <p className="font-reading text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                لا توجد منشورات مطابقة لبحثك
              </p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                جرّب تصنيفاً آخر أو امسح كلمة البحث لعرض جميع الفوائد العلمية.
              </p>
            </div>
          )}
        </>
      ) : (
        /* Verified Profiles Directory */
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {MAJLIS_SEED_PROFILES.map((profile) => {
            const count = MAJLIS_SEED_POSTS.filter((p) => p.authorId === profile.id).length
            return (
              <article
                key={profile.id}
                className="surface-card rounded-[24px] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="w-12 h-12 rounded-2xl flex items-center justify-center font-reading text-xl font-bold text-white shrink-0"
                      style={{
                        background: `linear-gradient(135deg, ${profile.avatarFrom}, ${profile.avatarTo})`,
                      }}
                    >
                      {profile.avatarInitials}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                          {profile.displayName}
                        </h3>
                        {profile.verified && (
                          <BadgeCheck className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary-text)' }} />
                        )}
                      </div>
                      <div dir="ltr" className="text-[11px] font-mono truncate text-right" style={{ color: 'var(--text-muted)' }}>
                        {profile.handle}
                      </div>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {profile.bio}
                  </p>
                  <div className="flex items-center justify-between text-[11px] pt-2 border-t" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                    <span>{profile.specialty}</span>
                    <span className="tabular-nums font-semibold" style={{ color: 'var(--accent-primary-text)' }}>
                      {count} منشورات
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProfileId(profile.id)
                    setCategory('الكل')
                    setTab('feed')
                  }}
                  className="w-full py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-all hover:brightness-110"
                  style={{
                    backgroundColor: 'var(--accent-primary-soft)',
                    color: 'var(--accent-primary-text)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  تصفّح الصفحة الشخصية والمنشورات
                </button>
              </article>
            )
          })}
        </div>
      )}

      {/* Polite Permissions Modal for «نشر فائدة» */}
      {publishDialogOpen && (
        <div
          className="fixed inset-0 z-[95] bg-black/72 flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setPublishDialogOpen(false)}
        >
          <div
            className="w-full sm:max-w-md surface-card rounded-t-[28px] sm:rounded-[28px] p-5 sm:p-6 space-y-4 animate-slide-up"
            style={{
              border: '1px solid var(--border-strong)',
              boxShadow: 'var(--shadow-float)',
              paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden w-10 h-1 rounded-full mx-auto mb-1" style={{ backgroundColor: 'var(--track-subtle)' }} />

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--accent-primary-soft)',
                    color: 'var(--accent-primary-text)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  <Lock className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-reading text-xl font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                    النشر متاح للموثّقين قريباً
                  </h3>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    نظام الصلاحيات والتوثيق
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPublishDialogOpen(false)}
                className="p-2 rounded-xl cursor-pointer"
                style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-muted)' }}
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs sm:text-[13px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              <p>
                القراءة، والتصفح، وحفظ ومشاركة الفوائد العلمية متاحة للجميع بسلاسة ودون الحاجة إلى تسجيل دخول.
              </p>
              <p>
                حرصاً على دقّة النقولات وصحة التخريج، تم تهيئة ميزة <strong style={{ color: 'var(--text-primary)' }}>«نشر فائدة»</strong> بنظام صلاحيات مخصّص ليُفتح قريباً <strong style={{ color: 'var(--accent-primary-text)' }}>للحسابات الموثّقة</strong> فقط فور تفعيل الربط مع قاعدة البيانات (Supabase).
              </p>
            </div>

            <div
              className="rounded-2xl p-3.5 flex items-center gap-2.5 text-[11px]"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--text-muted)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <BadgeCheck className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary-text)' }} />
              <span>حالتك الحالية: <strong style={{ color: 'var(--text-primary)' }}>قارئ / زائر</strong> (صلاحية قراءة ومشاركة وحفظ)</span>
            </div>

            <button
              type="button"
              onClick={() => setPublishDialogOpen(false)}
              className="w-full py-3 rounded-2xl text-xs font-bold cursor-pointer transition-all hover:brightness-110"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
              }}
            >
              حسناً، متابعة القراءة
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
