import React from 'react'
import { ArrowLeft, Brain, Sparkles } from 'lucide-react'
import type { AppSection } from '../types'

interface SmartReminderBarProps {
  onNavigate: (section: AppSection) => void
  onOpenHifz?: () => void
}

/**
 * Luxury shining gold promotional banner highlighting the new Advanced Quran Hifz Mode.
 */
export const SmartReminderBar: React.FC<SmartReminderBarProps> = ({
  onNavigate,
  onOpenHifz,
}) => {
  const handleLaunchHifz = () => {
    if (onOpenHifz) {
      onOpenHifz()
    } else {
      onNavigate('quran')
    }
  }

  return (
    <div
      role="region"
      aria-label="إعلان وضع الحفظ المتقدم"
      className="hifz-gold-banner w-full rounded-2xl px-3.5 sm:px-4 py-2.5 sm:py-3 mb-3 sm:mb-4 flex items-center justify-between gap-3 transition-all duration-300"
    >
      <div className="relative z-10 flex items-center gap-2.5 sm:gap-3 min-w-0">
        <span
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{
            background: 'linear-gradient(135deg, #F5D76E 0%, #D4AF37 55%, #A67C1E 100%)',
            color: '#1A1304',
            boxShadow: '0 6px 18px -6px rgba(212, 175, 55, 0.7)',
          }}
        >
          <Brain className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
        </span>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9.5px] font-bold leading-none shrink-0"
              style={{
                background: 'linear-gradient(135deg, #F5D76E, #D4AF37)',
                color: '#1A1304',
              }}
            >
              <Sparkles className="w-2.5 h-2.5" />
              <span>جديد</span>
            </span>
            <h2
              className="text-xs sm:text-[13.5px] font-bold truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              وضع الحفظ المتقدم
            </h2>
          </div>
          <p
            className="text-[10.5px] sm:text-[11.5px] truncate mt-0.5"
            style={{ color: 'var(--text-secondary)' }}
          >
            إخفاء تدريجي للكلمات · تكرار وربط ذكي · مراجعة متباعدة
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={handleLaunchHifz}
        className="relative z-10 inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-all hover:brightness-110 active:scale-95"
        style={{
          background: 'linear-gradient(135deg, #F6DC7F 0%, #D4AF37 60%, #B88B1F 100%)',
          color: '#171104',
          boxShadow: '0 8px 20px -8px rgba(212, 175, 55, 0.72), inset 0 1px 0 rgba(255, 250, 224, 0.55)',
        }}
      >
        <span>جرّب الحفظ الآن</span>
        <ArrowLeft className="w-3.5 h-3.5" />
      </button>
    </div>
  )
}
