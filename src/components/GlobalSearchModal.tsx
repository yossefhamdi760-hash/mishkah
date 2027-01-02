import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Compass,
  Flame,
  Heart,
  Library,
  MoonStar,
  Network,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import { ADHKAR_ITEMS } from '../data/adhkarData'
import { ISNAD_HADITHS, ISNAD_NARRATORS } from '../data/isnadData'
import { AUTHENTIC_OCCASIONS } from '../data/lunarData'
import { MISATTRIBUTED_HADITHS } from '../data/misattributedHadiths'
import { SURAH_INDEX } from '../data/surahIndex'
import { searchCachedSurahs } from '../db/database'
import type { Book, NavigationIntent } from '../types'
import { arabicIncludes, normalizeArabic } from '../utils/arabicNormalize'

interface GlobalSearchModalProps {
  open: boolean
  onClose: () => void
  books: Book[]
  onNavigateIntent: (intent: NavigationIntent) => void
}

interface SearchResultItem {
  id: string
  category: 'الأقسام' | 'المصحف الشريف' | 'الآيات المحفوظة' | 'شجرة السند' | 'مرصد التثبت' | 'الأذكار' | 'المناسبات القمرية' | 'المكتبة'
  title: string
  subtitle: string
  badge?: string
  icon: React.ComponentType<{ className?: string }>
  intent: NavigationIntent
}

const SECTION_ITEMS: SearchResultItem[] = [
  { id: 'sec-home', category: 'الأقسام', title: 'المرصد الكوني والتقويم القمري', subtitle: 'الوضع الفني والواقعي 3D والأيام الفاضلة', icon: MoonStar, intent: { section: 'home' } },
  { id: 'sec-quran', category: 'الأقسام', title: 'المصحف الشريف', subtitle: '114 سورة · تخصيص الخلفية وتلوين الكلمات', icon: BookOpen, intent: { section: 'quran' } },
  { id: 'sec-prayer', category: 'الأقسام', title: 'المواقيت والسنن', subtitle: 'مسار الشمس والقبلة', icon: Compass, intent: { section: 'prayer' } },
  { id: 'sec-adhkar', category: 'الأقسام', title: 'محراب الأذكار والمسبحة', subtitle: 'أذكار الصباح والمساء والنوم وبعد الصلاة', icon: Heart, intent: { section: 'adhkar' } },
  { id: 'sec-isnad', category: 'الأقسام', title: 'شجرة السند', subtitle: 'شبكة الأسانيد الحية المنظمة عبر الطبقات', icon: Network, intent: { section: 'isnad' } },
  { id: 'sec-majlis', category: 'الأقسام', title: 'المجلس والمنشورات', subtitle: 'فوائد علمية وحسابات موثّقة', icon: Users, intent: { section: 'majlis' } },
  { id: 'sec-verify', category: 'الأقسام', title: 'مرصد التثبت', subtitle: 'منتشر ولا يصح والبدائل الصحيحة', icon: ShieldCheck, intent: { section: 'verify' } },
  { id: 'sec-wird', category: 'الأقسام', title: 'إنجازي ووردي', subtitle: 'سجل المداومة والأوسمة', icon: Flame, intent: { section: 'wird' } },
  { id: 'sec-library', category: 'الأقسام', title: 'المكتبة والقراءة', subtitle: 'كتبك ودفتر الخلاصات', icon: Library, intent: { section: 'library' } },
  { id: 'sec-studio', category: 'الأقسام', title: 'استوديو البطاقات', subtitle: 'مقاسات فيسبوك 4:5 و1:1 و16:9 وستوري', icon: Sparkles, intent: { section: 'studio' } },
  { id: 'sec-ai', category: 'الأقسام', title: 'المُعين الذكي', subtitle: 'تفسير وتدبر وتنقل ذكي داخل المنصة', icon: Bot, intent: { section: 'assistant' } },
]

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  onClose,
  books,
  onNavigateIntent,
}) => {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [offlineAyahHits, setOfflineAyahHits] = useState<
    Array<{ surahNumber: number; surahName: string; ayahNumberInSurah: number; text: string }>
  >([])
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActiveIndex(0)
    window.setTimeout(() => inputRef.current?.focus(), 40)
  }, [open])

  // Search cached offline Quran verses cleanly with Arabic normalization
  useEffect(() => {
    if (!open || normalizeArabic(query).length < 2) {
      setOfflineAyahHits([])
      return
    }
    let cancelled = false
    const timer = window.setTimeout(() => {
      void searchCachedSurahs(query.trim())
        .then((hits) => {
          if (!cancelled) setOfflineAyahHits(hits.slice(0, 8))
        })
        .catch(() => undefined)
    }, 180)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [query, open])

  const results = useMemo<SearchResultItem[]>(() => {
    const q = query.trim()
    if (!q) {
      // Quick suggestions when empty
      return [
        ...SECTION_ITEMS.slice(0, 6),
        {
          id: 'quick-kahf',
          category: 'المصحف الشريف',
          title: 'سورة الكهف',
          subtitle: 'مكية · 110 آية',
          badge: '18',
          icon: BookOpen,
          intent: { section: 'quran', surahNumber: 18 },
        },
        {
          id: 'quick-niyyah',
          category: 'شجرة السند',
          title: 'إنما الأعمال بالنيات',
          subtitle: 'صحيح متفق عليه · 7 طرق',
          badge: 'سند مضيء',
          icon: Network,
          intent: { section: 'isnad', isnadHadithId: 'niyyah' },
        },
      ]
    }

    const items: SearchResultItem[] = []

    // 1. Sections
    for (const sec of SECTION_ITEMS) {
      if (arabicIncludes(sec.title, q) || arabicIncludes(sec.subtitle, q)) {
        items.push(sec)
      }
    }

    // 2. Surahs (all 114 instantly, Arabic-normalized!)
    let surahCount = 0
    for (const s of SURAH_INDEX) {
      if (surahCount >= 6) break
      if (arabicIncludes(s.name, q) || String(s.number) === q) {
        items.push({
          id: `surah-${s.number}`,
          category: 'المصحف الشريف',
          title: s.name,
          subtitle: `${s.revelation} · ${s.ayahs} آية`,
          badge: `سورة ${s.number}`,
          icon: BookOpen,
          intent: { section: 'quran', surahNumber: s.number },
        })
        surahCount++
      }
    }

    // 3. Cached offline Quran verses
    for (const hit of offlineAyahHits) {
      items.push({
        id: `ayah-${hit.surahNumber}-${hit.ayahNumberInSurah}`,
        category: 'الآيات المحفوظة',
        title: hit.text.slice(0, 72) + (hit.text.length > 72 ? '…' : ''),
        subtitle: `${hit.surahName} · آية ${hit.ayahNumberInSurah}`,
        icon: BookOpen,
        intent: { section: 'quran', surahNumber: hit.surahNumber, ayahNumber: hit.ayahNumberInSurah },
      })
    }

    // 4. Isnad hadiths & narrators
    for (const h of ISNAD_HADITHS) {
      if (
        arabicIncludes(h.title, q) ||
        arabicIncludes(h.matn, q) ||
        arabicIncludes(h.primaryPathLabel, q) ||
        h.tags.some((t) => arabicIncludes(t, q))
      ) {
        items.push({
          id: `isnad-${h.id}`,
          category: 'شجرة السند',
          title: h.title,
          subtitle: h.sourceSummary,
          badge: h.ruling,
          icon: Network,
          intent: { section: 'isnad', isnadHadithId: h.id },
        })
      }
    }
    for (const n of Object.values(ISNAD_NARRATORS)) {
      if (arabicIncludes(n.name, q) || arabicIncludes(n.shortName, q)) {
        const firstH = ISNAD_HADITHS.find((h) => h.chains.some((c) => c.includes(n.id)))
        items.push({
          id: `nar-${n.id}`,
          category: 'شجرة السند',
          title: `الراوي: ${n.name}`,
          subtitle: `${n.layerLabel} · ${n.reliability}`,
          icon: Network,
          intent: { section: 'isnad', isnadHadithId: firstH?.id },
        })
      }
    }

    // 5. Verify Observatory (Misattributed hadiths)
    let verifyCount = 0
    for (const m of MISATTRIBUTED_HADITHS) {
      if (verifyCount >= 5) break
      if (
        arabicIncludes(m.spreadText, q) ||
        arabicIncludes(m.authenticAlternative, q) ||
        arabicIncludes(m.reason, q)
      ) {
        items.push({
          id: `ver-${m.id}`,
          category: 'مرصد التثبت',
          title: m.spreadText,
          subtitle: `البديل الصحيح: ${m.authenticAlternative.slice(0, 60)}`,
          badge: m.ruling,
          icon: ShieldCheck,
          intent: { section: 'verify', verifyQuery: m.spreadText.slice(0, 18) },
        })
        verifyCount++
      }
    }

    // 6. Adhkar
    let adhkarCount = 0
    for (const d of ADHKAR_ITEMS) {
      if (adhkarCount >= 4) break
      if (arabicIncludes(d.text, q) || (d.label && arabicIncludes(d.label, q)) || arabicIncludes(d.virtue, q)) {
        items.push({
          id: `dh-${d.id}`,
          category: 'الأذكار',
          title: d.label || d.text.slice(0, 56) + '…',
          subtitle: d.source,
          badge: d.category === 'morning' ? 'صباح' : d.category === 'evening' ? 'مساء' : d.category === 'sleep' ? 'نوم' : 'بعد الصلاة',
          icon: Heart,
          intent: { section: 'adhkar', adhkarCategory: d.category },
        })
        adhkarCount++
      }
    }

    // 7. Authentic Lunar Occasions
    let occCount = 0
    for (const occ of Object.values(AUTHENTIC_OCCASIONS)) {
      if (occCount >= 3) break
      if (arabicIncludes(occ.title, q) || arabicIncludes(occ.hadith, q)) {
        items.push({
          id: `occ-${occ.id}`,
          category: 'المناسبات القمرية',
          title: occ.title,
          subtitle: occ.source,
          icon: MoonStar,
          intent: { section: 'home' },
        })
        occCount++
      }
    }

    // 8. Books in local library
    let bookCount = 0
    for (const b of books) {
      if (bookCount >= 4) break
      if (arabicIncludes(b.title, q) || arabicIncludes(b.author, q)) {
        items.push({
          id: `book-${b.id}`,
          category: 'المكتبة',
          title: b.title,
          subtitle: b.author,
          badge: 'كتاب',
          icon: Library,
          intent: { section: 'library', openBookId: b.id },
        })
        bookCount++
      }
    }

    return items.slice(0, 24)
  }, [query, offlineAyahHits, books])

  useEffect(() => {
    setActiveIndex(0)
  }, [query])

  // Group results by category for elegant rendering
  const grouped = useMemo(() => {
    const map = new Map<string, Array<{ item: SearchResultItem; flatIndex: number }>>()
    results.forEach((item, flatIndex) => {
      const list = map.get(item.category) ?? []
      list.push({ item, flatIndex })
      map.set(item.category, list)
    })
    return Array.from(map.entries())
  }, [results])

  const selectItem = (item: SearchResultItem) => {
    onNavigateIntent(item.intent)
    onClose()
  }

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveIndex((i) => Math.min(results.length - 1, i + 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveIndex((i) => Math.max(0, i - 1))
      } else if (e.key === 'Enter' && results[activeIndex]) {
        e.preventDefault()
        selectItem(results[activeIndex])
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[120] backdrop-blur-[2px] flex items-start justify-center pt-[8vh] sm:pt-[11vh] px-3 sm:px-5"
      style={{ backgroundColor: 'var(--overlay-backdrop)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl surface-card rounded-[26px] overflow-hidden animate-scale-in flex flex-col max-h-[76vh]"
        style={{
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="البحث الذكي الشامل"
      >
        {/* Search Input Header */}
        <div
          className="px-4 sm:px-5 py-3.5 flex items-center gap-3 border-b shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <Search className="w-5 h-5 shrink-0" style={{ color: 'var(--accent-primary-text)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث في السور، الآيات، الأسانيد، الأحاديث، الأذكار، الكتب، والأقسام..."
            className="flex-1 bg-transparent text-sm sm:text-[15px] outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-1.5 rounded-lg cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
              aria-label="مسح البحث"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <kbd
            className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono"
            style={{
              backgroundColor: 'var(--bg-sunken)',
              color: 'var(--text-muted)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            Esc
          </kbd>
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-4">
          {results.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Search className="w-8 h-8 mx-auto opacity-30" style={{ color: 'var(--accent-primary-text)' }} />
              <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                لا توجد نتائج مطابقة لـ «{query}»
              </p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                البحث يتجاهل التشكيل ويوحّد الهمزات والتاء المربوطة والهاء تلقائياً.
              </p>
            </div>
          ) : (
            grouped.map(([category, groupItems]) => (
              <div key={category} className="space-y-1.5">
                <div className="px-2 text-[10.5px] font-bold" style={{ color: 'var(--accent-primary-text)' }}>
                  {category}
                </div>
                {groupItems.map(({ item, flatIndex }) => {
                  const Icon = item.icon
                  const focused = flatIndex === activeIndex
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(flatIndex)}
                      onClick={() => selectItem(item)}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-right cursor-pointer transition-all"
                      style={{
                        backgroundColor: focused ? 'var(--accent-primary-soft)' : 'transparent',
                        border: focused ? '1px solid var(--border-strong)' : '1px solid transparent',
                      }}
                    >
                      <span
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: focused ? 'var(--bg-canvas)' : 'var(--bg-sunken)',
                          color: focused ? 'var(--accent-primary-text)' : 'var(--text-muted)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                          {item.title}
                        </div>
                        <div className="text-[10.5px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {item.subtitle}
                        </div>
                      </div>
                      {item.badge && (
                        <span
                          className="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: 'var(--bg-sunken)',
                            color: 'var(--text-secondary)',
                            border: '1px solid var(--border-subtle)',
                          }}
                        >
                          {item.badge}
                        </span>
                      )}
                      <ArrowLeft className="w-3.5 h-3.5 shrink-0 opacity-45" style={{ color: 'var(--text-muted)' }} />
                    </button>
                  )
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer Hint */}
        <div
          className="px-4 py-2.5 border-t flex items-center justify-between gap-2 text-[10.5px] shrink-0"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-sunken)',
            color: 'var(--text-muted)',
          }}
        >
          <span>يدعم تطبيع النص العربي (تجاهل التشكيل وتوحيد الألف والهاء والتاء المربوطة)</span>
          <span className="hidden sm:inline font-mono">↑↓ تنقّل · Enter فتح</span>
        </div>
      </div>
    </div>
  )
}
