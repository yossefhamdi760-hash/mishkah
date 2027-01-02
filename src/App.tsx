import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { Bookmark, Bot, Brain, HardDrive, Library, Loader2, Search, Upload } from 'lucide-react'
import { TopNavbar } from './components/TopNavbar'
import { BrandLogo } from './components/BrandLogo'
import { ConfirmDialog } from './components/ConfirmDialog'
import { GlobalSearchModal } from './components/GlobalSearchModal'
import { LunarHomeView } from './components/LunarHomeView'
import { MobileBottomNav } from './components/MobileBottomNav'
import { NotificationToggleButton } from './components/NotificationToggleButton'
import { OfflineIndicator } from './components/OfflineIndicator'
import { OfflineSettingsModal } from './components/OfflineSettingsModal'
import { PwaInstallButton } from './components/PwaInstallButton'
import { QuranAudioProvider, QuranMiniAudioPlayer } from './components/QuranAudioPlayer'
import { NumeralProvider } from './utils/numerals'
import { SmartReminderBar } from './components/SmartReminderBar'
import { SmartWelcomeScreen } from './components/SmartWelcomeScreen'
import { ThemeSwitcher } from './components/ThemeSwitcher'
import { ToastContainer } from './components/Toast'
import { UploadModal } from './components/UploadModal'
import { checkAndFireScheduledNotifications } from './utils/notifications'

// Lazy-load heavy sections so initial page load stays ultra-fast
const AdhkarView = lazy(() => import('./components/AdhkarView').then((m) => ({ default: m.AdhkarView })))
const AiAssistantView = lazy(() =>
  import('./components/AiAssistantView').then((m) => ({ default: m.AiAssistantView }))
)
const IsnadTreeView = lazy(() =>
  import('./components/IsnadTreeView').then((m) => ({ default: m.IsnadTreeView }))
)
const LibraryView = lazy(() => import('./components/LibraryView').then((m) => ({ default: m.LibraryView })))
const MajlisView = lazy(() => import('./components/MajlisView').then((m) => ({ default: m.MajlisView })))
const PrayerTimesView = lazy(() =>
  import('./components/PrayerTimesView').then((m) => ({ default: m.PrayerTimesView }))
)
const QuranHifzMode = lazy(() =>
  import('./components/QuranHifzMode').then((m) => ({ default: m.QuranHifzMode }))
)
const QuranView = lazy(() => import('./components/QuranView').then((m) => ({ default: m.QuranView })))
const QuoteStudio = lazy(() => import('./components/QuoteStudio').then((m) => ({ default: m.QuoteStudio })))
const ReaderView = lazy(() => import('./components/ReaderView').then((m) => ({ default: m.ReaderView })))
const VaultView = lazy(() => import('./components/VaultView').then((m) => ({ default: m.VaultView })))
const VerifyView = lazy(() => import('./components/VerifyView').then((m) => ({ default: m.VerifyView })))
const WirdView = lazy(() => import('./components/WirdView').then((m) => ({ default: m.WirdView })))

function SectionFallback() {
  return (
    <div className="surface-card rounded-3xl py-20 px-6 flex flex-col items-center justify-center gap-3 animate-fade-in-up">
      <Loader2 className="w-7 h-7 animate-spin" style={{ color: 'var(--accent-primary-text)' }} />
      <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
        جارٍ تجهيز القسم...
      </span>
    </div>
  )
}
import {
  addBookWithContent,
  DEFAULT_READER_SETTINGS,
  deleteBook,
  deleteHighlight,
  getAllBooks,
  getBookContent,
  getSettingValue,
  initAndSeedDb,
  saveHighlight,
  saveReaderSettings,
  setSettingValue,
  updateBookProgress,
} from './db/database'
import { fetchSurahUthmani } from './services/quranApi'
import type {
  AdhkarCategoryId,
  AiChatMessage,
  AiLaunchPayload,
  AppSection,
  Book,
  BookContent,
  CachedSurah,
  Highlight,
  LibrarySubTab,
  NavigationIntent,
  ReaderSettings,
  StudioLaunchPayload,
  ToastItem,
} from './types'
import { getHijriParts } from './utils/hijriCalendar'
import type { ParsedBookResult } from './utils/parsers'

const THEME_META_COLOR: Record<ReaderSettings['theme'], string> = {
  obsidian: '#0B122B',
  sepia: '#F3EAD6',
  ivory: '#FFF9EC',
}

interface ActiveReaderState {
  book: Book
  content: BookContent
  initialBlockIndex?: number
  pulseBlockId?: string | null
}

const WELCOME_DISMISSED_KEY = 'mishkah_welcome_dismissed_v1'
const ACTIVE_SECTION_KEY = 'mishkah_active_section_v1'
const VALID_SECTIONS: AppSection[] = [
  'home', 'quran', 'prayer', 'adhkar', 'wird', 'verify', 'isnad', 'majlis', 'library', 'studio', 'assistant',
]

export function App() {
  const [loading, setLoading] = useState(true)
  const [welcomeOpen, setWelcomeOpen] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search)
      if (params.get('section')) return false
      return sessionStorage.getItem(WELCOME_DISMISSED_KEY) !== '1'
    } catch {
      return true
    }
  })
  const [activeSection, setActiveSection] = useState<AppSection>(() => {
    try {
      const params = new URLSearchParams(window.location.search)
      const fromUrl = params.get('section') as AppSection | null
      if (fromUrl && VALID_SECTIONS.includes(fromUrl)) return fromUrl
      const saved = sessionStorage.getItem(ACTIVE_SECTION_KEY) as AppSection | null
      if (saved && VALID_SECTIONS.includes(saved)) return saved
    } catch {
      // ignore
    }
    return 'home'
  })
  const [librarySubTab, setLibrarySubTab] = useState<LibrarySubTab>('shelf')
  const [books, setBooks] = useState<Book[]>([])
  const [highlights, setHighlights] = useState<Highlight[]>([])
  const [settings, setSettings] = useState<ReaderSettings>(DEFAULT_READER_SETTINGS)

  const [readerState, setReaderState] = useState<ActiveReaderState | null>(null)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [studioModalData, setStudioModalData] = useState<StudioLaunchPayload | null>(null)
  const [bookPendingDelete, setBookPendingDelete] = useState<Book | null>(null)
  const [toasts, setToasts] = useState<ToastItem[]>([])

  // AI Assistant shared conversation & global slide-over drawer
  const [aiMessages, setAiMessages] = useState<AiChatMessage[]>([])
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false)
  const [aiLaunchPayload, setAiLaunchPayload] = useState<AiLaunchPayload | null>(null)

  // Global Smart Search (Ctrl + K) & Deep-link navigation states
  const [searchOpen, setSearchOpen] = useState(false)
  const [offlineSettingsOpen, setOfflineSettingsOpen] = useState(false)
  const [pendingSurahTarget, setPendingSurahTarget] = useState<{ surah: number; ayah?: number } | null>(null)
  const [pendingOpenHifz, setPendingOpenHifz] = useState(false)
  const [hifzStandalone, setHifzStandalone] = useState<{
    surah: CachedSurah
    fromAyah?: number
    toAyah?: number
    returnSection: AppSection
  } | null>(null)
  const [loadingHifzStandalone, setLoadingHifzStandalone] = useState(false)
  const [pendingAdhkarCat, setPendingAdhkarCat] = useState<AdhkarCategoryId | 'tasbeeh' | null>(null)
  const [pendingIsnadId, setPendingIsnadId] = useState<string | null>(null)
  const [pendingVerifyQuery, setPendingVerifyQuery] = useState<string | null>(null)

  const dismissWelcome = useCallback(() => {
    try {
      sessionStorage.setItem(WELCOME_DISMISSED_KEY, '1')
    } catch {
      // ignore
    }
    setWelcomeOpen(false)
  }, [])

  useEffect(() => {
    try {
      sessionStorage.setItem(ACTIVE_SECTION_KEY, activeSection)
    } catch {
      // ignore
    }
  }, [activeSection])

  // Global Ctrl+K / Cmd+K shortcut & SW notification click messages
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)

    // Listen to Service Worker notification click messages
    const onSwMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; section?: AppSection } | null
      if (data?.type === 'MISHKAH_NAVIGATE' && data.section && VALID_SECTIONS.includes(data.section)) {
        dismissWelcome()
        setActiveSection(data.section)
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    }
    navigator.serviceWorker?.addEventListener?.('message', onSwMessage)

    // Check scheduled prayer & adhkar notifications every 30s
    checkAndFireScheduledNotifications()
    const notifTimer = window.setInterval(() => checkAndFireScheduledNotifications(), 30_000)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      navigator.serviceWorker?.removeEventListener?.('message', onSwMessage)
      window.clearInterval(notifTimer)
    }
  }, [dismissWelcome])

  const hijriBadge = useMemo(() => {
    const h = getHijriParts(new Date())
    return `${h.day} ${h.monthName} ${h.year} هـ`
  }, [])

  const notify = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id))
    }, 3200)
  }, [])

  useEffect(() => {
    let mounted = true
    void initAndSeedDb()
      .then((data) => {
        if (!mounted) return
        setBooks(data.books)
        setHighlights(data.highlights)
        setSettings(data.settings)
      })
      .catch(() => {
        if (mounted) notify('تعذر تهيئة قاعدة البيانات المحلية.', 'error')
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [notify])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme)
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', welcomeOpen ? '#0B122B' : THEME_META_COLOR[settings.theme])
    }
  }, [settings.theme, welcomeOpen])

  const handleUpdateSettings = useCallback((patch: Partial<ReaderSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch }
      void saveReaderSettings(next)
      return next
    })
  }, [])

  const openBook = useCallback(
    async (book: Book, initialBlockIndex?: number, pulseBlockId?: string | null) => {
      const content = await getBookContent(book.id)
      if (!content) {
        notify('تعذر تحميل محتوى هذا الكتاب.', 'error')
        return
      }
      const now = Date.now()
      const updated = await updateBookProgress(
        book.id,
        initialBlockIndex ?? book.progressBlockIndex,
        book.progressPercent,
        now
      )
      if (updated) {
        setBooks((prev) =>
          prev
            .map((b) => (b.id === updated.id ? updated : b))
            .sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0))
        )
      }
      setReaderState({
        book: updated || book,
        content,
        initialBlockIndex,
        pulseBlockId,
      })
    },
    [notify]
  )

  const handleBookImported = useCallback(
    async (result: ParsedBookResult, openImmediately: boolean) => {
      await addBookWithContent(result.book, result.content)
      const refreshed = await getAllBooks()
      setBooks(refreshed)
      setActiveSection('library')
      setLibrarySubTab('shelf')
      notify(`أُضيف «${result.book.title}» إلى مكتبتك بنجاح`, 'success')
      if (openImmediately) {
        setReaderState({
          book: result.book,
          content: result.content,
          initialBlockIndex: 0,
        })
      }
    },
    [notify]
  )

  const handleSaveProgress = useCallback((bookId: string, blockIndex: number, percent: number) => {
    setBooks((prev) =>
      prev.map((b) =>
        b.id === bookId
          ? {
              ...b,
              progressBlockIndex: blockIndex,
              progressPercent: percent,
              lastOpenedAt: Date.now(),
            }
          : b
      )
    )
    void updateBookProgress(bookId, blockIndex, percent)
  }, [])

  const handleConfirmDeleteBook = useCallback(async () => {
    if (!bookPendingDelete) return
    const target = bookPendingDelete
    setBookPendingDelete(null)
    await deleteBook(target.id)
    setBooks((prev) => prev.filter((b) => b.id !== target.id))
    setHighlights((prev) => prev.filter((h) => h.bookId !== target.id))
    notify(`حُذف «${target.title}» من مكتبتك`, 'info')
  }, [bookPendingDelete, notify])

  const handleCreateHighlight = useCallback(
    async (data: Omit<Highlight, 'id' | 'createdAt' | 'updatedAt'>): Promise<Highlight> => {
      const now = Date.now()
      const hl: Highlight = {
        ...data,
        id:
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? `hl-${crypto.randomUUID()}`
            : `hl-${now}-${Math.random().toString(36).slice(2, 8)}`,
        createdAt: now,
        updatedAt: now,
      }
      await saveHighlight(hl)
      setHighlights((prev) => [hl, ...prev])
      return hl
    },
    []
  )

  const handleUpdateHighlight = useCallback(async (updated: Highlight) => {
    await saveHighlight(updated)
    setHighlights((prev) => prev.map((h) => (h.id === updated.id ? updated : h)))
  }, [])

  const handleDeleteHighlight = useCallback(async (id: string) => {
    await deleteHighlight(id)
    setHighlights((prev) => prev.filter((h) => h.id !== id))
  }, [])

  const handleOpenBookAtHighlight = useCallback(
    (hl: Highlight) => {
      const targetBook = books.find((b) => b.id === hl.bookId)
      if (!targetBook) {
        notify('هذا الكتاب لم يعد موجوداً في المكتبة.', 'error')
        return
      }
      void openBook(targetBook, hl.blockIndex, hl.blockId)
    },
    [books, openBook, notify]
  )

  const handleOpenAiWithContext = useCallback((payload: AiLaunchPayload) => {
    setAiLaunchPayload(payload)
    setAiDrawerOpen(true)
  }, [])

  const switchSection = useCallback((section: AppSection) => {
    setActiveSection(section)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const openHifzDirect = useCallback(
    async (opts?: { surahNumber?: number; fromAyah?: number; toAyah?: number }) => {
      setReaderState(null)
      const returnSection = activeSection
      setLoadingHifzStandalone(true)
      try {
        const targetNum =
          opts?.surahNumber && opts.surahNumber >= 1 && opts.surahNumber <= 114
            ? opts.surahNumber
            : await getSettingValue<number>('quran-last-surah', 1)
        const safeNum = targetNum >= 1 && targetNum <= 114 ? targetNum : 1
        const { data } = await fetchSurahUthmani(safeNum)
        void setSettingValue('quran-last-surah', safeNum)
        setHifzStandalone({
          surah: data,
          fromAyah: opts?.fromAyah,
          toAyah: opts?.toAyah,
          returnSection,
        })
        window.scrollTo({ top: 0, behavior: 'auto' })
      } catch {
        notify('تعذر تحميل السورة لوضع الحفظ. تأكد من اتصالك بالإنترنت.', 'error')
      } finally {
        setLoadingHifzStandalone(false)
      }
    },
    [activeSection, notify]
  )

  const handleNavigateIntent = useCallback(
    (intent: NavigationIntent) => {
      setReaderState(null)
      if (intent.studioPayload) {
        setStudioModalData(intent.studioPayload)
      }
      if (intent.openBookId) {
        const targetBook = books.find((b) => b.id === intent.openBookId)
        if (targetBook) {
          void openBook(targetBook)
          return
        }
      }
      if (intent.surahNumber) {
        setPendingSurahTarget({ surah: intent.surahNumber, ayah: intent.ayahNumber })
      }
      if (intent.adhkarCategory) {
        setPendingAdhkarCat(intent.adhkarCategory)
      }
      if (intent.isnadHadithId) {
        setPendingIsnadId(intent.isnadHadithId)
      }
      if (intent.verifyQuery) {
        setPendingVerifyQuery(intent.verifyQuery)
      }
      if (intent.librarySubTab) {
        setLibrarySubTab(intent.librarySubTab)
      }
      setActiveSection(intent.section)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    [books, openBook]
  )

  return (
    <NumeralProvider
      value={settings.numeralSystem ?? 'arabic'}
      onChange={(numeralSystem) => handleUpdateSettings({ numeralSystem })}
    >
    <QuranAudioProvider onNotify={notify}>
    <div className="min-h-dvh relative w-full max-w-[100vw] overflow-x-clip">
      {/* Ambient Aura, Subtle Islamic Geometric Pattern & Tactile Grain */}
      <div className="mishkah-ambient" />
      <div className="mishkah-pattern" />
      <div className="mishkah-grain" />

      {loading ? (
        <div className="min-h-dvh relative z-10 flex flex-col items-center justify-center gap-4">
          <div className="flex flex-col items-center gap-4 animate-fade-in-up">
            <BrandLogo />
            <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
              <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: 'var(--accent-primary-text)' }} />
              <span>نُهيّئ منصة مِشكاة...</span>
            </div>
          </div>
        </div>
      ) : (
        <>
        <div className="relative z-10">
        {hifzStandalone ? (
          <Suspense fallback={<div className="min-h-dvh flex items-center justify-center"><SectionFallback /></div>}>
            <QuranHifzMode
              standalone
              surah={hifzStandalone.surah}
              initialFromAyah={hifzStandalone.fromAyah}
              initialToAyah={hifzStandalone.toAyah}
              baseFontSize={28}
              lineHeight={2.4}
              mushafTheme={{
                bg:
                  settings.theme === 'obsidian'
                    ? 'linear-gradient(160deg, rgba(28, 59, 112, 0.94), rgba(14, 28, 58, 0.96))'
                    : 'var(--hifz-card-bg)',
                ink: settings.theme === 'obsidian' ? '#FFF9EC' : 'var(--text-primary)',
                border: settings.theme === 'obsidian' ? '#295A96' : 'var(--border-strong)',
                accent: settings.theme === 'obsidian' ? '#E5C158' : 'var(--accent-primary-text)',
                isDark: settings.theme === 'obsidian',
              }}
              onNotify={notify}
              onSurahLoaded={(data) => {
                setHifzStandalone((prev) => (prev ? { ...prev, surah: data } : prev))
              }}
              onExitHifz={() => {
                const back = hifzStandalone.returnSection
                setHifzStandalone(null)
                setActiveSection(back)
                window.scrollTo({ top: 0, behavior: 'auto' })
              }}
            />
          </Suspense>
        ) : readerState ? (
          <Suspense fallback={<div className="min-h-dvh flex items-center justify-center"><SectionFallback /></div>}>
          <ReaderView
            key={`${readerState.book.id}-${readerState.initialBlockIndex ?? 'resume'}-${readerState.pulseBlockId ?? 'none'}`}
            book={readerState.book}
            content={readerState.content}
            highlights={highlights}
            settings={settings}
            initialBlockIndex={readerState.initialBlockIndex}
            pulseBlockId={readerState.pulseBlockId}
            onBack={() => {
              setReaderState(null)
              setActiveSection('library')
              setLibrarySubTab('shelf')
              window.scrollTo({ top: 0, behavior: 'auto' })
            }}
            onUpdateSettings={handleUpdateSettings}
            onSaveProgress={handleSaveProgress}
            onCreateHighlight={handleCreateHighlight}
            onUpdateHighlight={handleUpdateHighlight}
            onDeleteHighlight={handleDeleteHighlight}
            onOpenQuoteStudio={(payload) => setStudioModalData(payload)}
            onOpenAi={handleOpenAiWithContext}
            onOpenVault={() => {
              setReaderState(null)
              setActiveSection('library')
              setLibrarySubTab('vault')
              window.scrollTo({ top: 0, behavior: 'auto' })
            }}
            onNotify={notify}
          />
          </Suspense>
        ) : (
          <div className="min-h-dvh flex flex-col w-full max-w-[100vw] overflow-x-clip">
            {/* Desktop Sleek Glass Top Navbar */}
            <TopNavbar
              activeSection={activeSection}
              onChangeSection={switchSection}
              theme={settings.theme}
              onChangeTheme={(theme) => handleUpdateSettings({ theme })}
              highlightsCount={highlights.length}
              booksCount={books.length}
              hijriBadge={hijriBadge}
              onOpenAiDrawer={() => setAiDrawerOpen(true)}
              onOpenSearch={() => setSearchOpen(true)}
              onOpenOfflineSettings={() => setOfflineSettingsOpen(true)}
              onOpenHifz={() => void openHifzDirect()}
              onNotify={notify}
            />

            {/* Mobile Sticky Top Header + Compact Horizontal Nav Strip (No Bottom Bar!) */}
            <div className="sticky top-0 z-30 md:hidden w-full max-w-[100vw] overflow-x-clip">
            <header
              className="w-full overflow-hidden transition-colors duration-300"
              style={{
                backgroundColor:
                  activeSection === 'isnad'
                    ? 'rgba(11, 18, 43, 0.9)'
                    : 'color-mix(in srgb, var(--bg-canvas) 90%, transparent)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                borderBottom:
                  activeSection === 'isnad'
                    ? '1px solid #295A96'
                    : '1px solid var(--border-subtle)',
              }}
            >
              <div className="w-full px-3 h-[58px] flex items-center gap-2 overflow-hidden">
                <button
                  type="button"
                  onClick={() => switchSection('home')}
                  className="cursor-pointer focus:outline-none shrink-0"
                  aria-label="العودة إلى الرئيسية"
                >
                  <BrandLogo />
                </button>
                <div className="flex-1 w-0 min-w-0 overflow-x-auto scrollbar-hide overscroll-x-contain touch-pan-x py-1">
                  <div className="flex items-center gap-1.5 w-max ms-auto">
                    <button
                      type="button"
                      onClick={() => void openHifzDirect()}
                      title="فتح وضع الحفظ المتقدم"
                      aria-label="وضع الحفظ"
                      className="inline-flex items-center gap-1 px-2.5 h-9 rounded-full text-[11px] font-bold cursor-pointer shrink-0 whitespace-nowrap active:scale-95"
                      style={{
                        background: 'linear-gradient(135deg, #E5C158 0%, #C89B3C 100%)',
                        color: '#0B122B',
                        border: '1px solid rgba(229, 193, 88, 0.6)',
                      }}
                    >
                      {loadingHifzStandalone ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <Brain className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>الحفظ</span>
                    </button>
                    <PwaInstallButton compact onNotify={notify} />
                    <button
                      type="button"
                      onClick={() => {
                        const next = (settings.numeralSystem ?? 'arabic') === 'arabic' ? 'hindi' : 'arabic'
                        handleUpdateSettings({ numeralSystem: next })
                        notify(
                          next === 'hindi'
                            ? 'تم تبديل الأرقام إلى الهندية (١٢٣)'
                            : 'تم تبديل الأرقام إلى العربية (123)',
                          'info'
                        )
                      }}
                      title="تبديل شكل الأرقام"
                      aria-label="تبديل شكل الأرقام"
                      className="inline-flex items-center justify-center w-9 h-9 rounded-full text-[11px] font-bold cursor-pointer tabular-nums shrink-0"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        color: 'var(--gold-text)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      {(settings.numeralSystem ?? 'arabic') === 'arabic' ? '١٢٣' : '123'}
                    </button>
                    <NotificationToggleButton compact onNotify={notify} />
                    <button
                      type="button"
                      onClick={() => setOfflineSettingsOpen(true)}
                      aria-label="إعدادات الأوفلاين ومساحة الكاش"
                      title="إعدادات الأوفلاين ومساحة الكاش"
                      className="inline-flex items-center justify-center w-9 h-9 rounded-full cursor-pointer shrink-0"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        color: 'var(--text-secondary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <HardDrive className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSearchOpen(true)}
                      aria-label="بحث ذكي شامل"
                      className="inline-flex items-center justify-center w-9 h-9 rounded-full cursor-pointer shrink-0"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        color: 'var(--sky-accent)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <Search className="w-4 h-4" />
                    </button>
                    <ThemeSwitcher
                      compact
                      theme={settings.theme}
                      onChange={(theme) => handleUpdateSettings({ theme })}
                    />
                    <button
                      type="button"
                      onClick={() => setAiDrawerOpen(true)}
                      aria-label="المُعين الذكي"
                      className="inline-flex items-center justify-center w-9 h-9 rounded-full cursor-pointer shrink-0"
                      style={{
                        background: 'linear-gradient(135deg, var(--accent-primary-soft), var(--gold-soft))',
                        color: 'var(--gold-text)',
                        border: '1px solid var(--gold-border)',
                      }}
                    >
                      <Bot className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </header>
            <MobileBottomNav
              activeSection={activeSection}
              onChange={switchSection}
            />
            </div>

            {/* Main Content Canvas (full-bleed for cosmic network & card studio, spacious full-width container for other views) */}
            <main
              className={
                activeSection === 'isnad' || activeSection === 'studio'
                  ? 'flex-1 w-full max-w-none px-0 pt-0 overflow-x-clip'
                  : 'flex-1 w-full max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 overflow-x-clip'
              }
            >
              {/* Gold Promotional Banner for Advanced Hifz Mode on Home page */}
              {activeSection === 'home' && (
                <SmartReminderBar onNavigate={switchSection} onOpenHifz={() => void openHifzDirect()} />
              )}

              {activeSection === 'home' && (
                <LunarHomeView
                  onOpenStudio={(payload) => setStudioModalData(payload)}
                  onOpenAi={handleOpenAiWithContext}
                  onNavigate={switchSection}
                  onNavigateIntent={handleNavigateIntent}
                  onNotify={notify}
                />
              )}

              <Suspense fallback={<SectionFallback />}>
                {activeSection === 'quran' && (
                  <QuranView
                    onOpenStudio={(payload) => setStudioModalData(payload)}
                    onOpenAi={handleOpenAiWithContext}
                    onSaveReflection={handleCreateHighlight}
                    onNotify={notify}
                    initialSurahNumber={pendingSurahTarget?.surah}
                    initialAyahNumber={pendingSurahTarget?.ayah}
                    onClearInitialTarget={() => setPendingSurahTarget(null)}
                    initialOpenHifz={pendingOpenHifz}
                    onClearInitialHifz={() => setPendingOpenHifz(false)}
                    onOpenStandaloneHifz={(opts) => void openHifzDirect(opts)}
                  />
                )}

                {activeSection === 'prayer' && (
                  <PrayerTimesView
                    onOpenStudio={(payload) => setStudioModalData(payload)}
                    onOpenAi={handleOpenAiWithContext}
                    onNotify={notify}
                  />
                )}

                {activeSection === 'adhkar' && (
                  <AdhkarView
                    onOpenStudio={(payload) => setStudioModalData(payload)}
                    onOpenAi={handleOpenAiWithContext}
                    onNotify={notify}
                    initialCategory={pendingAdhkarCat}
                    onClearInitialCategory={() => setPendingAdhkarCat(null)}
                  />
                )}

                {activeSection === 'isnad' && (
                  <IsnadTreeView
                    onOpenStudio={(payload) => setStudioModalData(payload)}
                    onOpenAi={handleOpenAiWithContext}
                    initialHadithId={pendingIsnadId}
                    onClearInitialHadith={() => setPendingIsnadId(null)}
                    onNotify={notify}
                  />
                )}

                {activeSection === 'wird' && (
                  <WirdView
                    onNavigate={switchSection}
                    onNavigateToIsnad={(narratorId) => {
                      setPendingIsnadId(narratorId)
                      switchSection('isnad')
                    }}
                    onNotify={notify}
                  />
                )}

                {activeSection === 'majlis' && (
                  <MajlisView
                    onOpenStudio={(payload) => setStudioModalData(payload)}
                    onNotify={notify}
                  />
                )}

                {activeSection === 'verify' && (
                  <VerifyView
                    onOpenStudio={(payload) => setStudioModalData(payload)}
                    onOpenAi={handleOpenAiWithContext}
                    initialQuery={pendingVerifyQuery}
                    onClearInitialQuery={() => setPendingVerifyQuery(null)}
                  />
                )}

                {activeSection === 'library' && (
                  <div className="space-y-6">
                    {/* Refined Sub-navigation inside Library & Reading (Shelf vs Vault) */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div
                        className="inline-flex items-center gap-1 p-1 rounded-full"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setLibrarySubTab('shelf')}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer"
                          style={{
                            backgroundColor: librarySubTab === 'shelf' ? 'var(--accent-primary-soft)' : 'transparent',
                            color: librarySubTab === 'shelf' ? 'var(--accent-primary-text)' : 'var(--text-muted)',
                            boxShadow: librarySubTab === 'shelf' ? 'inset 0 0 0 1px var(--border-strong)' : 'none',
                          }}
                        >
                          <Library className="w-3.5 h-3.5" />
                          <span>المكتبة ({books.length})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setLibrarySubTab('vault')}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer"
                          style={{
                            backgroundColor: librarySubTab === 'vault' ? 'var(--accent-primary-soft)' : 'transparent',
                            color: librarySubTab === 'vault' ? 'var(--accent-primary-text)' : 'var(--text-muted)',
                            boxShadow: librarySubTab === 'vault' ? 'inset 0 0 0 1px var(--border-strong)' : 'none',
                          }}
                        >
                          <Bookmark className="w-3.5 h-3.5" />
                          <span>دفتر الخلاصات ({highlights.length})</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setUploadOpen(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer hover:brightness-110"
                        style={{
                          backgroundColor: 'var(--accent-primary)',
                          color: 'var(--accent-primary-ink)',
                          boxShadow: '0 8px 20px -10px var(--accent-primary-glow)',
                        }}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>رفع كتاب (EPUB / MD / TXT)</span>
                      </button>
                    </div>

                    {librarySubTab === 'shelf' ? (
                      <LibraryView
                        books={books}
                        highlights={highlights}
                        onOpenBook={(book) => void openBook(book)}
                        onRequestDeleteBook={(book) => setBookPendingDelete(book)}
                        onOpenUpload={() => setUploadOpen(true)}
                        onOpenVault={() => setLibrarySubTab('vault')}
                      />
                    ) : (
                      <VaultView
                        books={books}
                        highlights={highlights}
                        onOpenBookAtHighlight={handleOpenBookAtHighlight}
                        onUpdateHighlight={handleUpdateHighlight}
                        onDeleteHighlight={handleDeleteHighlight}
                        onOpenQuoteStudio={(payload) => setStudioModalData(payload)}
                        onNotify={notify}
                      />
                    )}
                  </div>
                )}

                {activeSection === 'studio' && (
                  <QuoteStudio highlights={highlights} onNotify={notify} />
                )}

                {activeSection === 'assistant' && (
                  <AiAssistantView
                    messages={aiMessages}
                    onMessagesChange={setAiMessages}
                    launchPayload={aiLaunchPayload}
                    onClearLaunchPayload={() => setAiLaunchPayload(null)}
                    onNavigateIntent={handleNavigateIntent}
                    onNotify={notify}
                  />
                )}
              </Suspense>
            </main>
          </div>
        )}
      </div>

      {/* Upload Modal */}
      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onBookImported={handleBookImported}
      />

      {/* Quote Studio Modal (launched from Lunar Map / Verify / Reader / Vault) */}
      {studioModalData && (
        <Suspense fallback={null}>
          <QuoteStudio
            key={`${studioModalData.initialMode || 'card'}-${studioModalData.surahNumber || ''}-${studioModalData.fromAyah || ''}-${studioModalData.toAyah || ''}-${studioModalData.template || 'dark'}-${studioModalData.bookTitle}-${studioModalData.quote.slice(0, 24)}`}
            asModal
            initialData={studioModalData}
            highlights={highlights}
            onClose={() => setStudioModalData(null)}
            onNotify={notify}
          />
        </Suspense>
      )}

      {/* Global Slide-over AI Drawer (lazy loaded on first open) */}
      {aiDrawerOpen && (
        <Suspense fallback={null}>
          <AiAssistantView
            asDrawer
            open={aiDrawerOpen}
            onClose={() => setAiDrawerOpen(false)}
            messages={aiMessages}
            onMessagesChange={setAiMessages}
            launchPayload={aiLaunchPayload}
            onClearLaunchPayload={() => setAiLaunchPayload(null)}
            onNavigateIntent={handleNavigateIntent}
            onNotify={notify}
          />
        </Suspense>
      )}

      {/* Offline-Only Status Indicator */}
      <OfflineIndicator />

      {/* Offline Storage Settings Modal */}
      <OfflineSettingsModal
        open={offlineSettingsOpen}
        onClose={() => setOfflineSettingsOpen(false)}
        onNotify={notify}
      />

      {/* Global Smart Search Modal (Ctrl + K) */}
      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        books={books}
        onNavigateIntent={handleNavigateIntent}
      />

      {/* Delete Book Confirmation */}
      <ConfirmDialog
        open={Boolean(bookPendingDelete)}
        title="حذف الكتاب من المكتبة"
        description={`هل أنت متأكد من حذف «${bookPendingDelete?.title || ''}»؟ سيُحذف الكتاب وجميع التظليلات والهوامش المرتبطة به نهائياً من قاعدة البيانات المحلية.`}
        confirmLabel="حذف نهائياً"
        cancelLabel="تراجع"
        danger
        onConfirm={() => void handleConfirmDeleteBook()}
        onCancel={() => setBookPendingDelete(null)}
      />

      {/* Global Sticky Quran Mini Audio Player (persists across scroll & all sections) */}
      {!welcomeOpen && (
        <QuranMiniAudioPlayer
          onJumpToAyah={(surahNumber, ayahNumber) =>
            handleNavigateIntent({ section: 'quran', surahNumber, ayahNumber })
          }
        />
      )}

      {/* Toasts */}
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
        </>
      )}

      {/* Smartwatch-Style Full-Screen Welcome Overlay */}
      {welcomeOpen && (
        <SmartWelcomeScreen
          onDismiss={dismissWelcome}
        />
      )}
    </div>
    </QuranAudioProvider>
    </NumeralProvider>
  )
}

export default App
