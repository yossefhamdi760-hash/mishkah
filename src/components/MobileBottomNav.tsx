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

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeSection,
  onChange,
}) => {
  const [moreOpen, setMoreOpen] = useState(false)
  const isMoreActive = MORE_ITEMS.some((m) => m.id === activeSection)

  return (
    <>
      {/* More Drawer Sheet */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden bg-black/72 flex items-end p-3"
          style={{ paddingBottom: 'calc(5.8rem + env(safe-area-inset-bottom, 0px))' }}
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full max-w-md mx-auto surface-card rounded-3xl p-4 space-y-3 animate-slide-up"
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

      {/* Bottom Floating Bar */}
      <nav
        aria-label="التنقل الرئيسي"
        className="fixed bottom-0 inset-x-0 z-40 md:hidden px-2.5 pb-safe pt-2 pointer-events-none"
      >
        <div
          className="surface-glass rounded-2xl px-1.5 py-1.5 flex items-center justify-around max-w-md mx-auto pointer-events-auto"
          style={{ boxShadow: 'var(--shadow-float)' }}
        >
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
                className="relative flex-1 flex flex-col items-center justify-center gap-1 py-2.5 min-h-[52px] px-1 rounded-xl transition-all duration-200 cursor-pointer active:scale-95"
                style={{
                  background: active
                    ? featured
                      ? 'linear-gradient(135deg, rgba(212, 175, 55, 0.24), rgba(56, 189, 248, 0.14))'
                      : 'var(--accent-primary-soft)'
                    : featured
                      ? 'rgba(212, 175, 55, 0.08)'
                      : 'transparent',
                  color: active
                    ? 'var(--accent-primary)'
                    : featured
                      ? 'var(--accent-primary)'
                      : 'var(--text-muted)',
                  boxShadow: featured && !active ? 'inset 0 0 0 1px rgba(212, 175, 55, 0.22)' : 'none',
                }}
              >
                <Icon className="w-[18px] h-[18px]" />
                <span className="text-[10px] font-semibold leading-none">{item.label}</span>
                {active && (
                  <span
                    className="absolute bottom-0.5 w-5 h-0.5 rounded-full"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  />
                )}
              </button>
            )
          })}

          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            className="relative flex-1 flex flex-col items-center justify-center gap-1 py-2.5 min-h-[52px] px-1 rounded-xl transition-all duration-200 cursor-pointer active:scale-95"
            style={{
              backgroundColor: isMoreActive || moreOpen ? 'var(--accent-primary-soft)' : 'transparent',
              color: isMoreActive || moreOpen ? 'var(--accent-primary)' : 'var(--text-muted)',
            }}
          >
            <Grid2x2 className="w-[18px] h-[18px]" />
            <span className="text-[10px] font-medium leading-none">المزيد</span>
            {isMoreActive && (
              <span
                className="absolute bottom-0.5 w-5 h-0.5 rounded-full"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              />
            )}
          </button>
        </div>
      </nav>
    </>
  )
}
