import React from 'react'
import {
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
} from 'lucide-react'
import type { AppSection, ThemeMode } from '../types'
import { BrandLogo } from './BrandLogo'
import { ThemeSwitcher } from './ThemeSwitcher'

interface AppSidebarProps {
  activeSection: AppSection
  onChangeSection: (section: AppSection) => void
  theme: ThemeMode
  onChangeTheme: (theme: ThemeMode) => void
  highlightsCount: number
  booksCount: number
  hijriBadge: string
  onOpenAiDrawer: () => void
  onOpenSearch: () => void
}

const NAV_ITEMS: Array<{
  id: AppSection
  label: string
  sublabel: string
  icon: React.ComponentType<{ className?: string }>
}> = [
  { id: 'home', label: 'الرئيسية والمرصد', sublabel: 'المواقيت ورسالة اليوم والقمر', icon: MoonStar },
  { id: 'quran', label: 'المصحف الشريف', sublabel: '١١٤ سورة · تلاوة وتخصيص', icon: BookOpen },
  { id: 'prayer', label: 'المواقيت والسنن', sublabel: 'مسار الشمس والقبلة', icon: Compass },
  { id: 'adhkar', label: 'محراب الأذكار', sublabel: 'أذكار موثقة ومسبحة', icon: Heart },
  { id: 'isnad', label: 'شبكة الأحاديث', sublabel: 'مدارات الرواة والكتب الستة', icon: Network },
  { id: 'majlis', label: 'المجلس والمنشورات', sublabel: 'فوائد علمية وحسابات موثّقة', icon: Users },
  { id: 'wird', label: 'إنجازي ووردي', sublabel: 'سجل المداومة والأوسمة', icon: Flame },
  { id: 'verify', label: 'مرصد التثبت', sublabel: 'منتشر ولا يصح', icon: ShieldCheck },
  { id: 'library', label: 'المكتبة والقراءة', sublabel: 'كتبك وخلاصاتك', icon: Library },
  { id: 'studio', label: 'استوديو البطاقات', sublabel: 'مقاسات فيسبوك وصدقة خفية', icon: Sparkles },
  { id: 'assistant', label: 'المُعين الذكي', sublabel: 'مساعد AI للتدبر والملاحة', icon: Bot },
]

export const AppSidebar: React.FC<AppSidebarProps> = ({
  activeSection,
  onChangeSection,
  theme,
  onChangeTheme,
  highlightsCount,
  booksCount,
  hijriBadge,
  onOpenAiDrawer,
  onOpenSearch,
}) => {
  return (
    <aside
      className="hidden md:flex fixed top-0 right-0 bottom-0 w-[264px] z-30 flex-col surface-glass"
      style={{
        borderTop: 'none',
        borderRight: 'none',
        borderBottom: 'none',
        borderLeft: '1px solid var(--border-subtle)',
      }}
    >
      {/* Subtle top radial accent glow */}
      <div
        className="absolute top-0 inset-x-0 h-40 pointer-events-none opacity-45"
        style={{
          background:
            'radial-gradient(80% 70% at 50% 0%, var(--ambient-orb-1), transparent 72%)',
        }}
      />

      {/* Brand Header */}
      <div className="relative z-10 px-5 pt-4 pb-3.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
        <button
          type="button"
          onClick={() => onChangeSection('home')}
          className="cursor-pointer focus:outline-none text-right w-full overflow-visible"
        >
          <BrandLogo />
        </button>
        <div
          className="mt-2.5 inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-medium"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            color: 'var(--text-secondary)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--accent-primary)' }} />
          <span className="truncate">{hijriBadge}</span>
        </div>
      </div>

      {/* Quick Search Trigger Button */}
      <div className="relative z-10 px-3 pt-2.5">
        <button
          type="button"
          onClick={onOpenSearch}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs cursor-pointer transition-all hover:brightness-110"
          style={{
            backgroundColor: 'var(--bg-sunken)',
            color: 'var(--text-muted)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <span className="inline-flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <span className="truncate">بحث ذكي شامل...</span>
          </span>
          <kbd
            className="text-[9.5px] font-mono px-1.5 py-0.5 rounded-md shrink-0"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            Ctrl+K
          </kbd>
        </button>
      </div>

      {/* Primary Navigation */}
      <nav className="relative z-10 flex-1 overflow-y-auto px-3 pt-2 pb-2 space-y-0.5" aria-label="أقسام المنصة">
        <div className="px-2.5 pb-1 text-[10px] font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
          منظومة مِشكاة
        </div>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = activeSection === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeSection(item.id)}
              className="group relative w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-2xl text-right transition-all duration-200 cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--accent-primary-soft)' : 'transparent',
                color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                border: active ? '1px solid var(--border-strong)' : '1px solid transparent',
                boxShadow: active ? '0 8px 24px -16px var(--accent-primary-glow)' : 'none',
              }}
            >
              {/* Active indicator bar on right edge */}
              {active && (
                <span
                  className="absolute right-0 top-2.5 bottom-2.5 w-[3px] rounded-l-full"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                />
              )}
              <span
                className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors"
                style={{
                  backgroundColor: active ? 'var(--bg-canvas)' : 'var(--bg-elevated)',
                  color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Icon className="w-4 h-4" />
              </span>
              <div className="min-w-0 flex-1 py-0.5">
                <div className="text-[12.5px] font-semibold leading-tight flex items-center justify-between gap-2">
                  <span className="truncate">{item.label}</span>
                  {item.id === 'library' && booksCount > 0 && (
                    <span
                      className="text-[10px] px-1.5 py-0.5 rounded-md tabular-nums font-medium"
                      style={{
                        backgroundColor: 'var(--bg-elevated-2)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {booksCount}
                    </span>
                  )}
                  {item.id === 'studio' && highlightsCount > 0 && (
                    <span
                      className="text-[10px] px-1.5 py-0.5 rounded-md tabular-nums font-medium"
                      style={{
                        backgroundColor: 'var(--bg-elevated-2)',
                        color: 'var(--accent-primary)',
                      }}
                    >
                      {highlightsCount}
                    </span>
                  )}
                </div>
                <div className="text-[10.5px] leading-snug mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                  {item.sublabel}
                </div>
              </div>
            </button>
          )
        })}
      </nav>

      {/* Bottom Controls: Quick AI Drawer + Theme Switcher */}
      <div className="relative z-10 px-3.5 py-3 space-y-2.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
        <button
          type="button"
          onClick={onOpenAiDrawer}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer hover:brightness-110"
          style={{
            background: 'linear-gradient(135deg, var(--accent-primary-soft), var(--accent-secondary-soft))',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-strong)',
          }}
        >
          <Bot className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
          <span>اسأل المُعين السريع</span>
        </button>

        <div className="flex items-center justify-center">
          <ThemeSwitcher theme={theme} onChange={onChangeTheme} />
        </div>
      </div>
    </aside>
  )
}
