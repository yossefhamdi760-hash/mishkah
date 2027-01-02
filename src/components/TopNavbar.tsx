import React, { useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  Bot,
  Brain,
  ChevronDown,
  Compass,
  Flame,
  HardDrive,
  Heart,
  Library,
  MoonStar,
  Network,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import type { AppSection, ThemeMode } from '../types'
import { BrandLogo } from './BrandLogo'
import { NotificationToggleButton } from './NotificationToggleButton'
import { PwaInstallButton } from './PwaInstallButton'
import { ThemeSwitcher } from './ThemeSwitcher'
import { useNumerals } from '../utils/numerals'

interface TopNavbarProps {
  activeSection: AppSection
  onChangeSection: (section: AppSection) => void
  theme: ThemeMode
  onChangeTheme: (theme: ThemeMode) => void
  highlightsCount: number
  booksCount: number
  hijriBadge: string
  onOpenAiDrawer: () => void
  onOpenSearch: () => void
  onOpenOfflineSettings: () => void
  onOpenHifz: () => void
  onNotify?: (message: string, tone?: 'success' | 'info' | 'error') => void
}

const PRIMARY_NAV: Array<{
  id: AppSection
  label: string
  icon: React.ComponentType<{ className?: string }>
  featured?: boolean
}> = [
  { id: 'home', label: 'المرصد', icon: MoonStar },
  { id: 'isnad', label: 'شبكة الأحاديث', icon: Network, featured: true },
  { id: 'quran', label: 'المصحف', icon: BookOpen },
  { id: 'prayer', label: 'المواقيت', icon: Compass },
  { id: 'adhkar', label: 'الأذكار', icon: Heart },
  { id: 'majlis', label: 'المجلس', icon: Users },
  { id: 'verify', label: 'التثبت', icon: ShieldCheck },
]

const MORE_NAV: Array<{
  id: AppSection
  label: string
  sublabel: string
  icon: React.ComponentType<{ className?: string }>
}> = [
  { id: 'library', label: 'المكتبة والقراءة', sublabel: 'كتبك وخلاصاتك المحفوظة', icon: Library },
  { id: 'wird', label: 'إنجازي ووردي', sublabel: 'سجل المداومة والأوسمة', icon: Flame },
  { id: 'studio', label: 'استوديو البطاقات', sublabel: 'تصميم بطاقات ومقاسات نشر', icon: Sparkles },
  { id: 'assistant', label: 'المُعين الذكي', sublabel: 'مساعد AI للتدبر والملاحة', icon: Bot },
]

export const TopNavbar: React.FC<TopNavbarProps> = ({
  activeSection,
  onChangeSection,
  theme,
  onChangeTheme,
  highlightsCount,
  booksCount,
  hijriBadge,
  onOpenAiDrawer,
  onOpenSearch,
  onOpenOfflineSettings,
  onOpenHifz,
  onNotify,
}) => {
  const { numerals, toggleNumerals } = useNumerals()
  const [moreOpen, setMoreOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const isMoreActive = MORE_NAV.some((item) => item.id === activeSection)
  const isCosmicMode = activeSection === 'isnad'

  useEffect(() => {
    if (!moreOpen) return
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMoreOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [moreOpen])

  return (
    <header
      className="hidden md:block sticky top-0 z-40 w-full transition-colors duration-300"
      style={{
        backgroundColor: isCosmicMode
          ? 'rgba(5, 8, 17, 0.72)'
          : 'color-mix(in srgb, var(--bg-canvas) 78%, transparent)',
        backdropFilter: 'blur(18px) saturate(150%)',
        WebkitBackdropFilter: 'blur(18px) saturate(150%)',
        borderBottom: isCosmicMode
          ? '1px solid rgba(148, 163, 184, 0.14)'
          : '1px solid var(--border-subtle)',
        boxShadow: isCosmicMode
          ? '0 8px 32px -18px rgba(0, 0, 0, 0.85)'
          : '0 6px 24px -18px rgba(0, 0, 0, 0.35)',
      }}
    >
      <div className="w-full max-w-[1600px] mx-auto px-4 lg:px-6 xl:px-8 h-[62px] flex items-center justify-between gap-3">
        {/* Start: Brand Logo */}
        <button
          type="button"
          onClick={() => onChangeSection('home')}
          className="cursor-pointer focus:outline-none shrink-0 flex items-center gap-2 transition-transform hover:scale-[1.015] active:scale-[0.985]"
          aria-label="العودة إلى الرئيسية"
        >
          <div className="scale-[0.88] origin-right">
            <BrandLogo />
          </div>
        </button>

        {/* Center: Primary Slim Navigation Tabs */}
        <nav
          aria-label="التنقل الرئيسي"
          className="flex items-center gap-1 lg:gap-1.5 min-w-0 px-1.5 py-1 rounded-2xl"
          style={{
            backgroundColor: isCosmicMode
              ? 'rgba(13, 19, 36, 0.56)'
              : 'color-mix(in srgb, var(--bg-elevated) 68%, transparent)',
            border: isCosmicMode
              ? '1px solid rgba(255, 255, 255, 0.08)'
              : '1px solid var(--border-subtle)',
          }}
        >
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon
            const active = activeSection === item.id
            const featured = Boolean(item.featured)
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMoreOpen(false)
                  onChangeSection(item.id)
                }}
                className="relative inline-flex items-center gap-1.5 px-2.5 lg:px-3.5 py-1.5 rounded-xl text-[12px] lg:text-[12.5px] font-semibold whitespace-nowrap cursor-pointer transition-all duration-200 hover:brightness-110"
                style={{
                  background: active
                    ? featured
                      ? 'linear-gradient(135deg, rgba(212, 175, 55, 0.24), rgba(56, 189, 248, 0.16))'
                      : 'var(--accent-primary-soft)'
                    : featured
                      ? 'rgba(212, 175, 55, 0.08)'
                      : 'transparent',
                  color: active
                    ? featured
                      ? '#F7DC88'
                      : isCosmicMode
                        ? '#F8FAFC'
                        : 'var(--accent-primary)'
                    : featured
                      ? isCosmicMode
                        ? '#E5C663'
                        : 'var(--accent-primary)'
                      : isCosmicMode
                        ? 'rgba(226, 232, 240, 0.78)'
                        : 'var(--text-secondary)',
                  boxShadow: active
                    ? featured
                      ? 'inset 0 0 0 1px rgba(242, 201, 76, 0.45), 0 0 18px -6px rgba(212, 175, 55, 0.45)'
                      : 'inset 0 0 0 1px var(--border-strong)'
                    : featured
                      ? 'inset 0 0 0 1px rgba(212, 175, 55, 0.22)'
                      : 'none',
                }}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
                {featured && !active && (
                  <span
                    className="w-1.5 h-1.5 rounded-full animate-soft-pulse shrink-0"
                    style={{ backgroundColor: '#F2C94C' }}
                    aria-hidden="true"
                  />
                )}
              </button>
            )
          })}

          {/* More Dropdown */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              className="inline-flex items-center gap-1 px-2.5 lg:px-3 py-1.5 rounded-xl text-[12px] lg:text-[12.5px] font-semibold whitespace-nowrap cursor-pointer transition-all duration-200 hover:brightness-110"
              style={{
                backgroundColor: isMoreActive || moreOpen ? 'var(--accent-primary-soft)' : 'transparent',
                color: isMoreActive || moreOpen
                  ? isCosmicMode
                    ? '#F7DC88'
                    : 'var(--accent-primary)'
                  : isCosmicMode
                    ? 'rgba(226, 232, 240, 0.78)'
                    : 'var(--text-secondary)',
                boxShadow: isMoreActive || moreOpen ? 'inset 0 0 0 1px var(--border-strong)' : 'none',
              }}
            >
              <span>المزيد</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${moreOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {moreOpen && (
              <div
                className="absolute left-0 top-[calc(100%+10px)] w-64 rounded-2xl p-2 space-y-1 animate-scale-in z-50"
                style={{
                  backgroundColor: isCosmicMode ? 'rgba(9, 13, 24, 0.94)' : 'var(--bg-elevated)',
                  backdropFilter: 'blur(20px)',
                  WebkitBackdropFilter: 'blur(20px)',
                  border: '1px solid var(--border-strong)',
                  boxShadow: 'var(--shadow-float)',
                }}
              >
                <div
                  className="flex items-center justify-between px-3 py-1.5 mb-1 text-[10.5px] rounded-xl"
                  style={{
                    backgroundColor: isCosmicMode ? 'rgba(255,255,255,0.04)' : 'var(--bg-sunken)',
                    color: isCosmicMode ? 'rgba(226,232,240,0.72)' : 'var(--text-secondary)',
                  }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--accent-primary)' }} />
                    <span>{hijriBadge}</span>
                  </span>
                </div>

                {MORE_NAV.map((item) => {
                  const Icon = item.icon
                  const active = activeSection === item.id
                  const badge =
                    item.id === 'library' && booksCount > 0
                      ? booksCount
                      : item.id === 'studio' && highlightsCount > 0
                        ? highlightsCount
                        : null
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onChangeSection(item.id)
                        setMoreOpen(false)
                      }}
                      className="w-full flex items-center gap-2.5 p-2 rounded-xl text-right cursor-pointer transition-all hover:brightness-110"
                      style={{
                        backgroundColor: active ? 'var(--accent-primary-soft)' : 'transparent',
                        color: active
                          ? 'var(--accent-primary)'
                          : isCosmicMode
                            ? '#F1F5F9'
                            : 'var(--text-primary)',
                        border: active ? '1px solid var(--border-strong)' : '1px solid transparent',
                      }}
                    >
                      <span
                        className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: isCosmicMode ? 'rgba(255,255,255,0.06)' : 'var(--bg-sunken)',
                          color: active ? 'var(--accent-primary)' : isCosmicMode ? '#CBD5E1' : 'var(--text-muted)',
                        }}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold flex items-center justify-between gap-2">
                          <span className="truncate">{item.label}</span>
                          {badge !== null && (
                            <span
                              className="text-[10px] px-1.5 py-0.5 rounded-md tabular-nums font-medium"
                              style={{
                                backgroundColor: 'var(--accent-primary-soft)',
                                color: 'var(--accent-primary)',
                              }}
                            >
                              {badge}
                            </span>
                          )}
                        </div>
                        <div
                          className="text-[10px] truncate"
                          style={{ color: isCosmicMode ? 'rgba(148,163,184,0.85)' : 'var(--text-muted)' }}
                        >
                          {item.sublabel}
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </nav>

        {/* End: Compact Utilities (horizontally scrollable on tight tablet widths) */}
        <div className="flex-1 min-w-0 max-w-fit overflow-x-auto scrollbar-hide overscroll-x-contain py-1">
          <div className="flex items-center gap-1.5 w-max ms-auto">
            <button
              type="button"
              onClick={onOpenHifz}
              title="فتح وضع الحفظ المتقدم مباشرة"
              aria-label="وضع الحفظ"
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-full text-[11.5px] font-bold cursor-pointer transition-all hover:brightness-110 active:scale-95 shrink-0 whitespace-nowrap"
              style={{
                background: 'linear-gradient(135deg, rgba(245, 215, 110, 0.24), rgba(212, 175, 55, 0.14))',
                color: isCosmicMode ? '#F7DC88' : 'var(--accent-primary)',
                border: '1px solid rgba(212, 175, 55, 0.45)',
                boxShadow: '0 4px 16px -8px rgba(212, 175, 55, 0.55)',
              }}
            >
              <Brain className="w-3.5 h-3.5 shrink-0" />
              <span>وضع الحفظ</span>
            </button>

            <button
              type="button"
              onClick={onOpenSearch}
              title="بحث ذكي شامل (Ctrl + K)"
              aria-label="بحث ذكي شامل"
              className="inline-flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 h-9 rounded-full text-xs cursor-pointer transition-all hover:brightness-110 shrink-0"
              style={{
                backgroundColor: isCosmicMode ? 'rgba(255,255,255,0.06)' : 'var(--bg-elevated)',
                color: isCosmicMode ? 'rgba(226,232,240,0.85)' : 'var(--text-secondary)',
                border: isCosmicMode ? '1px solid rgba(255,255,255,0.1)' : '1px solid var(--border-subtle)',
              }}
            >
              <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <span className="hidden xl:inline text-[11px] font-medium">بحث</span>
              <kbd
                className="hidden xl:inline text-[9.5px] font-mono px-1.5 py-0.5 rounded-md"
                style={{
                  backgroundColor: isCosmicMode ? 'rgba(0,0,0,0.35)' : 'var(--bg-sunken)',
                  color: isCosmicMode ? 'rgba(148,163,184,0.9)' : 'var(--text-muted)',
                }}
              >
                ⌘K
              </kbd>
            </button>

            <PwaInstallButton onNotify={onNotify} />

            <button
              type="button"
              onClick={() => {
                toggleNumerals()
                onNotify?.(
                  numerals === 'arabic'
                    ? 'تم تبديل الأرقام إلى الهندية (١٢٣)'
                    : 'تم تبديل الأرقام إلى العربية (123)',
                  'info'
                )
              }}
              title={numerals === 'arabic' ? 'التبديل إلى الأرقام الهندية (١٢٣)' : 'التبديل إلى الأرقام العربية (123)'}
              aria-label="تبديل شكل الأرقام"
              className="inline-flex items-center justify-center h-9 px-2.5 rounded-full text-[11px] font-bold cursor-pointer transition-all hover:brightness-110 active:scale-95 shrink-0 tabular-nums"
              style={{
                backgroundColor: isCosmicMode ? 'rgba(255,255,255,0.06)' : 'var(--bg-elevated)',
                color: isCosmicMode ? '#F7DC88' : 'var(--text-secondary)',
                border: isCosmicMode ? '1px solid rgba(255,255,255,0.1)' : '1px solid var(--border-subtle)',
              }}
            >
              {numerals === 'arabic' ? '١٢٣' : '123'}
            </button>

            <NotificationToggleButton compact onNotify={onNotify} />

            <button
              type="button"
              onClick={onOpenOfflineSettings}
              title="إعدادات الأوفلاين ومساحة الكاش"
              aria-label="إعدادات الأوفلاين ومساحة الكاش"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full cursor-pointer transition-all hover:brightness-110 active:scale-95 shrink-0"
              style={{
                backgroundColor: isCosmicMode ? 'rgba(255,255,255,0.06)' : 'var(--bg-elevated)',
                color: isCosmicMode ? '#CBD5E1' : 'var(--text-secondary)',
                border: isCosmicMode ? '1px solid rgba(255,255,255,0.1)' : '1px solid var(--border-subtle)',
              }}
            >
              <HardDrive className="w-4 h-4" />
            </button>

            <ThemeSwitcher compact theme={theme} onChange={onChangeTheme} />

            <button
              type="button"
              onClick={onOpenAiDrawer}
              title="المُعين الذكي"
              aria-label="المُعين الذكي"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full cursor-pointer transition-all hover:brightness-115 active:scale-95 shrink-0"
              style={{
                background: 'linear-gradient(135deg, var(--accent-primary-soft), var(--accent-secondary-soft))',
                color: 'var(--accent-primary)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <Bot className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  )
}
