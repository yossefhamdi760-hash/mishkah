import React from 'react'
import { Moon, ScrollText, Sun } from 'lucide-react'
import type { ThemeMode } from '../types'

interface ThemeSwitcherProps {
  theme: ThemeMode
  onChange: (theme: ThemeMode) => void
  compact?: boolean
}

const THEMES: Array<{ id: ThemeMode; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'obsidian', label: 'الوضع الليلي العميق', shortLabel: 'ليلي', icon: Moon },
  { id: 'sepia', label: 'الوضع الورقي الدافئ', shortLabel: 'ورقي', icon: ScrollText },
  { id: 'ivory', label: 'الوضع النهاري الهادئ', shortLabel: 'نهاري', icon: Sun },
]

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({ theme, onChange, compact = false }) => {
  return (
    <div
      className="inline-flex items-center p-1 rounded-full gap-0.5 shrink-0"
      style={{
        backgroundColor: 'var(--bg-elevated)',
        border: '1px solid var(--border-subtle)',
      }}
      role="group"
      aria-label="تبديل السمة"
    >
      {THEMES.map((item) => {
        const Icon = item.icon
        const active = theme === item.id
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            title={item.label}
            aria-pressed={active}
            className={`inline-flex items-center gap-1.5 rounded-full font-medium transition-all duration-200 cursor-pointer shrink-0 ${
              compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-1.5 text-xs'
            }`}
            style={{
              backgroundColor: active ? 'var(--accent-primary-soft)' : 'transparent',
              color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
              boxShadow: active ? 'inset 0 0 0 1px var(--border-strong)' : 'none',
            }}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            {!compact && <span className="hidden sm:inline">{item.shortLabel}</span>}
          </button>
        )
      })}
    </div>
  )
}
