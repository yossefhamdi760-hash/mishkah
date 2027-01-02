import React, { useState } from 'react'
import {
  BookOpen,
  Bot,
  Compass,
  Flame,
  Grid2x2,
  Heart,
  Library,
  MoonStar,
  Network,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import type { AppSection } from '../types'

interface MobileBottomNavProps {
  activeSection: AppSection
  onChange: (section: AppSection) => void
}

const PRIMARY_ITEMS: Array<{
  id: AppSection
  label: string
  icon: React.ComponentType<{ className?: string }>
  featured?: boolean
}> = [
  { id: 'home', label: 'المرصد', icon: MoonStar },
  { id: 'quran', label: 'المصحف', icon: BookOpen },
  { id: 'isnad', label: 'الشبكة', icon: Network, featured: true },
  { id: 'adhkar', label: 'الأذكار', icon: Heart },
]

const MORE_ITEMS: Array<{
  id: AppSection
  label: string
  sublabel: string
  icon: React.ComponentType<{ className?: string }>
}> = [
  { id: 'prayer', label: 'المواقيت والسنن', sublabel: 'مسار الشمس والقبلة', icon: Compass },
  { id: 'majlis', label: 'المجلس والمنشورات', sublabel: 'فوائد علمية وحسابات موثّقة', icon: Users },
  { id: 'wird', label: 'إنجازي ووردي', sublabel: 'سجل المداومة والأوسمة', icon: Flame },
  { id: 'verify', label: 'مرصد التثبت', sublabel: 'منتشر ولا يصح', icon: ShieldCheck },
  { id: 'library', label: 'المكتبة والقراءة', sublabel: 'كتبك وخلاصاتك', icon: Library },
  { id: 'studio', label: 'استوديو البطاقات', sublabel: 'صدقة جارية خفية', icon: Sparkles },
  { id: 'assistant', label: 'المُعين الذكي', sublabel: 'مساعد AI للتدبر', icon: Bot },
]

/**
 * Compact horizontal top navigation strip displayed directly underneath the mobile header.
 * Replaces the fixed bottom navigation bar so the full viewport height is available for content.
 */
export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeSection,
  onChange,
}) => {
  const [moreOpen, setMoreOpen] = useState(false)
  const isMoreActive = MORE_ITEMS.some((m) => m.id === activeSection)
  const isCosmicMode = activeSection === 'isnad'

  return (
    <>
      {/* Compact Horizontal Sub-Nav Strip */}
      <nav
        aria-label="التنقل الرئيسي للجوال"
        className="md:hidden w-full overflow-x-auto scrollbar-hide overscroll-x-contain touch-pan-x"
        style={{
          backgroundColor: isCosmicMode
            ? 'rgba(5, 8, 17, 0.82)'
            : 'color-mix(in srgb, var(--bg-canvas) 88%, transparent)',
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
          borderBottom: isCosmicMode
            ? '1px solid rgba(148, 163, 184, 0.14)'
            : '1px solid var(--border-subtle)',
        }}
      >
        <div className="px-2.5 h-[44px] flex items-center gap-1.5 w-max min-w-full justify-between">
          {PRIMARY_ITEMS.map((item) => {
            const Icon = item.icon
            const active = activeSection === item.id
            const featured = Boolean(item.featured)
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMoreOpen(false)
                  onChange(item.id)
                }}
                className="relative inline-flex items-center justify-center gap-1.5 px-2.5 h-[32px] rounded-xl text-[11px] font-semibold whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer active:scale-95"
                style={{
                  background: active
                    ? featured
                      ? 'linear-gradient(135deg, rgba(212, 175, 55, 0.24), rgba(56, 189, 248, 0.14))'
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
                    ? 'inset 0 0 0 1px var(--border-strong)'
                    : featured
                      ? 'inset 0 0 0 1px rgba(212, 175, 55, 0.22)'
                      : 'none',
                }}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            )
          })}

          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            className="inline-flex items-center justify-center gap-1 px-2.5 h-[32px] rounded-xl text-[11px] font-semibold whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer active:scale-95"
            style={{
              backgroundColor: isMoreActive || moreOpen ? 'var(--accent-primary-soft)' : 'transparent',
              color: isMoreActive || moreOpen
                ? 'var(--accent-primary)'
                : isCosmicMode
                  ? 'rgba(226, 232, 240, 0.78)'
                  : 'var(--text-secondary)',
              boxShadow: isMoreActive || moreOpen ? 'inset 0 0 0 1px var(--border-strong)' : 'none',
            }}
          >
            <Grid2x2 className="w-3.5 h-3.5 shrink-0" />
            <span>المزيد</span>
          </button>
        </div>
      </nav>

      {/* More Sections Drawer Sheet (opens cleanly below top header) */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden bg-black/68 flex items-start justify-center p-3 pt-[108px]"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full max-w-md mx-auto surface-card rounded-3xl p-4 space-y-3 animate-scale-in"
            style={{
              border: '1px solid var(--border-strong)',
              boxShadow: 'var(--shadow-float)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                بقية أقسام مِشكاة
              </span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl cursor-pointer"
                style={{ color: 'var(--text-muted)', backgroundColor: 'var(--bg-sunken)' }}
                aria-label="إغلاق القائمة"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {MORE_ITEMS.map((item) => {
                const Icon = item.icon
                const active = activeSection === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onChange(item.id)
                      setMoreOpen(false)
                    }}
                    className="flex items-center gap-2 p-2.5 min-h-[56px] rounded-2xl text-right cursor-pointer transition-all active:scale-[0.98]"
                    style={{
                      backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                      border: active ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                      color: active ? 'var(--accent-primary)' : 'var(--text-primary)',
                    }}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-semibold truncate">{item.label}</div>
                      <div className="text-[9.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {item.sublabel}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
