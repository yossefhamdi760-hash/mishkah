import React from 'react'
import {
  Brain,
  Ear,
  Eye,
  Hand,
  Lightbulb,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react'
import { toArabicDigits } from '../../services/quranApi'
import type {
  AdaptiveSessionPlan,
  HifzLearningProfile,
  HifzLearningStyle,
} from '../../types'

interface HifzSmartProfileCardProps {
  profile: HifzLearningProfile
  onStartAdaptive: (plan: AdaptiveSessionPlan) => void
  onJumpWeakAyah: (surahNumber: number, ayahNumber: number) => void
}

function styleVisualMeta(style: HifzLearningStyle): {
  icon: React.ComponentType<{ className?: string }>
  color: string
  bg: string
  border: string
} {
  switch (style) {
    case 'visual':
      return {
        icon: Eye,
        color: '#A78BFA',
        bg: 'rgba(167, 139, 250, 0.14)',
        border: 'rgba(167, 139, 250, 0.42)',
      }
    case 'auditory':
      return {
        icon: Ear,
        color: '#3BA385',
        bg: 'rgba(59, 163, 133, 0.15)',
        border: 'rgba(59, 163, 133, 0.42)',
      }
    case 'kinesthetic':
      return {
        icon: Hand,
        color: '#38BDF8',
        bg: 'rgba(56, 189, 248, 0.14)',
        border: 'rgba(56, 189, 248, 0.42)',
      }
    default:
      return {
        icon: Sparkles,
        color: '#D4AF37',
        bg: 'rgba(212, 175, 55, 0.14)',
        border: 'rgba(212, 175, 55, 0.42)',
      }
  }
}

export const HifzSmartProfileCard: React.FC<HifzSmartProfileCardProps> = ({
  profile,
  onStartAdaptive,
  onJumpWeakAyah,
}) => {
  // Compact warm-up state before the user finishes 2 sessions — still offers a diverse calibration session!
  if (!profile.ready) {
    const done = Math.min(2, profile.totalSessions)
    const pct = Math.max(12, Math.min(100, Math.round((done / 2) * 100)))
    return (
      <section
        className="surface-glass rounded-[22px] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
        style={{ border: '1px solid var(--border-strong)' }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              color: 'var(--accent-primary)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <Brain className="w-4.5 h-4.5" />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                بصمتك في الحفظ · تحليل محلي
              </span>
              <span className="text-[10.5px] font-bold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                ({toArabicDigits(done)}/{toArabicDigits(2)})
              </span>
            </div>
            <p className="text-[11px] truncate sm:whitespace-normal" style={{ color: 'var(--text-muted)' }}>
              ابدأ جلسة متنوّعة بين الأوضاع الخمسة على السورة المختارة لاكتشاف أسلوبك وبناء ملفك أوفلاين.
            </p>
            <div className="h-1.5 max-w-[200px] rounded-full overflow-hidden" style={{ backgroundColor: 'var(--track-subtle)' }}>
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${pct}%`,
                  background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))',
                }}
              />
            </div>
          </div>
        </div>

        {profile.adaptivePlan && (
          <button
            type="button"
            onClick={() => onStartAdaptive(profile.adaptivePlan!)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-all hover:brightness-110 active:scale-95"
            style={{
              background: 'linear-gradient(135deg, #F5D76E 0%, #D4AF37 60%, #B88B1F 100%)',
              color: '#171104',
              boxShadow: '0 8px 20px -10px rgba(212, 175, 55, 0.72)',
            }}
          >
            <Zap className="w-4 h-4 fill-current" />
            <span>جلسة ذكية مخصصة لك</span>
          </button>
        )}
      </section>
    )
  }

  const sMeta = styleVisualMeta(profile.style)
  const StyleIcon = sMeta.icon

  return (
    <section
      className="surface-card rounded-[24px] p-4 sm:p-5 space-y-4 animate-fade-in-up"
      style={{
        border: `1.5px solid ${sMeta.border}`,
        background: `linear-gradient(145deg, ${sMeta.bg}, var(--bg-elevated))`,
      }}
    >
      {/* Top Row: Title + Style Badge + Adaptive CTA */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span
            className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: sMeta.bg,
              color: sMeta.color,
              border: `1px solid ${sMeta.border}`,
            }}
          >
            <StyleIcon className="w-5 h-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                بصمتك في الحفظ
              </span>
              <span
                className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold"
                style={{ backgroundColor: sMeta.bg, color: sMeta.color, border: `1px solid ${sMeta.border}` }}
              >
                أسلوبك: {profile.styleLabel}
              </span>
              <span
                className="text-[10px] px-2 py-0.5 rounded-full tabular-nums"
                style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-muted)' }}
              >
                {toArabicDigits(profile.totalSessions)} جلسات · محلياً
              </span>
            </div>
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {profile.styleDescription}
            </p>
          </div>
        </div>

        {profile.adaptivePlan && (
          <button
            type="button"
            onClick={() => onStartAdaptive(profile.adaptivePlan!)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-all hover:brightness-110 active:scale-95"
            style={{
              background: 'linear-gradient(135deg, #F5D76E 0%, #D4AF37 60%, #B88B1F 100%)',
              color: '#171104',
              boxShadow: '0 8px 20px -10px rgba(212, 175, 55, 0.72)',
            }}
          >
            <Zap className="w-4 h-4 fill-current" />
            <span>جلسة ذكية مخصصة لك</span>
          </button>
        )}
      </div>

      {/* Style Affinity Bars + Weakness Diagnosis */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* 3 Mini Style Bars */}
        <div
          className="rounded-2xl p-3 space-y-2"
          style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
        >
          {(
            [
              { label: 'بصري', score: profile.styleScores.visual, color: '#A78BFA' },
              { label: 'سمعي', score: profile.styleScores.auditory, color: '#3BA385' },
              { label: 'تفاعلي / تركيبي', score: profile.styleScores.kinesthetic, color: '#38BDF8' },
            ] as const
          ).map((bar) => (
            <div key={bar.label} className="flex items-center gap-2 text-[11px]">
              <span className="w-24 shrink-0 font-semibold truncate" style={{ color: 'var(--text-secondary)' }}>
                {bar.label}
              </span>
              <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--track-subtle)' }}>
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.max(4, bar.score)}%`, backgroundColor: bar.color }}
                />
              </div>
              <span className="w-9 text-left font-bold tabular-nums shrink-0" style={{ color: bar.color }}>
                {toArabicDigits(bar.score)}%
              </span>
            </div>
          ))}
        </div>

        {/* Weakness + Personalized Tip */}
        <div
          className="rounded-2xl p-3 space-y-2"
          style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center gap-1.5 text-[11.5px] font-bold">
            <Target
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: profile.weakness === 'none' ? 'var(--accent-secondary)' : 'var(--badge-warn-ink)' }}
            />
            <span style={{ color: profile.weakness === 'none' ? 'var(--accent-secondary)' : 'var(--badge-warn-ink)' }}>
              نقطة التركيز: {profile.weaknessLabel}
            </span>
          </div>
          <p className="text-[11px] leading-relaxed flex items-start gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--accent-primary)' }} />
            <span>{profile.personalizedTip}</span>
          </p>
          {profile.adaptivePlan && (
            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              الجلسة المخصصة الآن: <strong style={{ color: 'var(--accent-primary)' }}>مزيج ذكي من الأوضاع الخمسة</strong>
              {' · '}
              {profile.adaptivePlan.surahName} ({toArabicDigits(profile.adaptivePlan.fromAyah)}–{toArabicDigits(profile.adaptivePlan.toAyah)})
              {profile.adaptivePlan.weakAyahNumbers.length > 0 && (
                <span> · تركيز على {toArabicDigits(profile.adaptivePlan.weakAyahNumbers.length)} آيات أضعف</span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Top Weak Ayahs Quick Jump Chips */}
      {profile.topWeakAyahs.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10.5px] font-semibold ml-1" style={{ color: 'var(--text-muted)' }}>
            آيات تحتاج تثبيتاً:
          </span>
          {profile.topWeakAyahs.slice(0, 4).map((wa) => (
            <button
              key={wa.id}
              type="button"
              onClick={() => onJumpWeakAyah(wa.surahNumber, wa.ayahNumber)}
              className="px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer transition-all hover:brightness-110"
              style={{
                backgroundColor: 'var(--badge-danger-bg)',
                color: 'var(--badge-danger-ink)',
                border: '1px solid var(--badge-danger-border)',
              }}
              title={`أخطاء: ${wa.mistakes} · تلميحات: ${wa.hintsUsed}`}
            >
              {wa.surahName.replace('سورة ', '')} · آية {toArabicDigits(wa.ayahNumber)}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
