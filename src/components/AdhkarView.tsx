import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Bot,
  Check,
  Heart,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import { ADHKAR_CATEGORIES, ADHKAR_ITEMS, TASBEEH_PRESETS } from '../data/adhkarData'
import { logAdhkarCompletion, logTasbeehIncrement } from '../db/database'
import type { AdhkarCategoryId, AiLaunchPayload, StudioLaunchPayload } from '../types'

interface AdhkarViewProps {
  onOpenStudio: (payload: StudioLaunchPayload) => void
  onOpenAi: (payload: AiLaunchPayload) => void
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void
  initialCategory?: AdhkarCategoryId | 'tasbeeh' | null
  onClearInitialCategory?: () => void
}

export const AdhkarView: React.FC<AdhkarViewProps> = ({
  onOpenStudio,
  onOpenAi,
  onNotify,
  initialCategory,
  onClearInitialCategory,
}) => {
  const [activeTab, setActiveTab] = useState<AdhkarCategoryId | 'tasbeeh'>('morning')

  useEffect(() => {
    if (!initialCategory) return
    setActiveTab(initialCategory)
    onClearInitialCategory?.()
  }, [initialCategory, onClearInitialCategory])
  const [remainingMap, setRemainingMap] = useState<Record<string, number>>({})

  // Electronic Tasbeeh state
  const [tasbeehPhrase, setTasbeehPhrase] = useState(TASBEEH_PRESETS[0])
  const [tasbeehCount, setTasbeehCount] = useState(0)
  const [tasbeehTarget, setTasbeehTarget] = useState<number>(33)
  const [nightFocus, setNightFocus] = useState(false)
  const [pulseTick, setPulseTick] = useState(false)
  const pendingTasbeehRef = useRef(0)
  const tasbeehFlushTimerRef = useRef<number | null>(null)

  // Flush any buffered tasbeeh count to IndexedDB on unmount
  useEffect(() => {
    return () => {
      if (tasbeehFlushTimerRef.current) {
        window.clearTimeout(tasbeehFlushTimerRef.current)
      }
      if (pendingTasbeehRef.current > 0) {
        void logTasbeehIncrement(pendingTasbeehRef.current)
        pendingTasbeehRef.current = 0
      }
    }
  }, [])

  const currentItems = useMemo(
    () => (activeTab === 'tasbeeh' ? [] : ADHKAR_ITEMS.filter((item) => item.category === activeTab)),
    [activeTab]
  )

  const completedCount = useMemo(
    () =>
      currentItems.filter((item) => {
        const rem = remainingMap[item.id] ?? item.count
        return rem === 0
      }).length,
    [currentItems, remainingMap]
  )

  const handleTapDhikr = (id: string, total: number, index: number) => {
    const current = remainingMap[id] ?? total
    if (current <= 0) return
    const next = current - 1
    setRemainingMap((prev) => ({ ...prev, [id]: next }))
    if (navigator.vibrate) navigator.vibrate(next === 0 ? [18, 40, 18] : 10)

    if (next === 0) {
      const nextItem = currentItems[index + 1]
      if (nextItem) {
        window.setTimeout(() => {
          const el = document.getElementById(`dhikr-card-${nextItem.id}`)
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }, 320)
      } else {
        if (activeTab !== 'tasbeeh') {
          void logAdhkarCompletion(activeTab)
        }
        onNotify('أتممت جميع أذكار هذا الوِرد — سُجّل في إنجازك اليومي', 'success')
      }
    }
  }

  const resetCategory = () => {
    if (activeTab === 'tasbeeh') return
    setRemainingMap((prev) => {
      const next = { ...prev }
      currentItems.forEach((item) => {
        delete next[item.id]
      })
      return next
    })
    onNotify('أُعيد ضبط عدادات الأذكار', 'info')
  }

  const handleTasbeehTap = () => {
    setTasbeehCount((c) => {
      const next = c + 1
      if (tasbeehTarget > 0 && next % tasbeehTarget === 0) {
        if (navigator.vibrate) navigator.vibrate([22, 40, 22])
      } else if (navigator.vibrate) {
        navigator.vibrate(8)
      }
      return next
    })
    setPulseTick(true)
    window.setTimeout(() => setPulseTick(false), 180)

    // Batch persist tasbeeh taps smoothly to IndexedDB
    pendingTasbeehRef.current += 1
    if (tasbeehFlushTimerRef.current) window.clearTimeout(tasbeehFlushTimerRef.current)
    tasbeehFlushTimerRef.current = window.setTimeout(() => {
      const delta = pendingTasbeehRef.current
      pendingTasbeehRef.current = 0
      if (delta > 0) void logTasbeehIncrement(delta)
    }, 600)
  }

  const tasbeehProgress =
    tasbeehTarget > 0 ? ((tasbeehCount % tasbeehTarget) / tasbeehTarget) || (tasbeehCount > 0 ? 1 : 0) : 0
  const ringR = 114
  const ringCirc = 2 * Math.PI * ringR

  const tasbeehContent = (
    <div
      className={`flex flex-col items-center justify-center gap-6 ${
        nightFocus
          ? 'fixed inset-0 z-[100] bg-[#04060A] p-6'
          : 'surface-card rounded-[28px] p-6 sm:p-10 min-h-[480px]'
      }`}
    >
      {/* Top Bar */}
      <div className="w-full max-w-2xl flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Heart className="w-4 h-4" style={{ color: 'var(--accent-secondary)' }} />
          <span className="text-xs font-semibold" style={{ color: nightFocus ? '#C8C2B8' : 'var(--text-secondary)' }}>
            المسبحة الإلكترونية الهادئة
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {[33, 99, 100, 0].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTasbeehTarget(t)}
              className="px-2.5 py-1.5 min-h-[34px] rounded-lg text-[11px] font-medium cursor-pointer transition-all"
              style={{
                backgroundColor: tasbeehTarget === t ? 'var(--accent-secondary-soft)' : nightFocus ? 'rgba(255,255,255,0.06)' : 'var(--bg-sunken)',
                color: tasbeehTarget === t ? 'var(--accent-secondary)' : nightFocus ? '#9B968E' : 'var(--text-muted)',
                border: tasbeehTarget === t ? '1px solid color-mix(in srgb, var(--accent-secondary) 45%, transparent)' : '1px solid var(--border-subtle)',
              }}
            >
              {t === 0 ? 'مفتوح' : t}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setNightFocus((v) => !v)}
            className="p-2 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg cursor-pointer"
            style={{ backgroundColor: nightFocus ? 'rgba(255,255,255,0.08)' : 'var(--bg-sunken)', color: nightFocus ? '#E5E0D6' : 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}
            title={nightFocus ? 'الخروج من الوضع الليلي' : 'وضع ليلي كامل دون تشتيت'}
          >
            {nightFocus ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Phrase selector */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-2xl">
        {TASBEEH_PRESETS.map((phrase) => {
          const active = phrase === tasbeehPhrase
          return (
            <button
              key={phrase}
              type="button"
              onClick={() => setTasbeehPhrase(phrase)}
              className="font-quran text-base px-3.5 py-1.5 rounded-full cursor-pointer transition-all"
              style={{
                backgroundColor: active ? 'var(--accent-secondary-soft)' : nightFocus ? 'rgba(255,255,255,0.04)' : 'var(--bg-sunken)',
                color: active ? (nightFocus ? '#F2ECE1' : 'var(--accent-secondary)') : nightFocus ? '#9B968E' : 'var(--text-muted)',
                border: active ? '1px solid color-mix(in srgb, var(--accent-secondary) 45%, transparent)' : '1px solid var(--border-subtle)',
              }}
            >
              {phrase}
            </button>
          )
        })}
      </div>

      {/* Active Glowing Ring Counter Button */}
      <button
        type="button"
        onClick={handleTasbeehTap}
        className="relative w-64 h-64 sm:w-72 sm:h-72 rounded-full flex items-center justify-center cursor-pointer select-none focus:outline-none transition-transform duration-150 active:scale-[0.96]"
        style={{
          transform: pulseTick ? 'scale(1.03)' : 'scale(1)',
        }}
        aria-label="اضغط للتسبيح"
      >
        <svg viewBox="0 0 260 260" className="w-full h-full -rotate-90">
          <circle
            cx="130"
            cy="130"
            r={ringR}
            fill={nightFocus ? 'rgba(14,18,25,0.72)' : 'var(--bg-sunken)'}
            stroke={nightFocus ? 'rgba(255,255,255,0.08)' : 'var(--track-subtle)'}
            strokeWidth="6"
          />
          <circle
            cx="130"
            cy="130"
            r={ringR}
            fill="none"
            stroke="var(--accent-secondary)"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={ringCirc}
            strokeDashoffset={ringCirc * (1 - tasbeehProgress)}
            style={{
              transition: 'stroke-dashoffset 0.25s ease',
              filter: 'drop-shadow(0 0 10px var(--accent-secondary-soft))',
            }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center pointer-events-none">
          <span className="font-quran text-xl sm:text-2xl mb-2 leading-snug" style={{ color: 'var(--accent-primary-text)' }}>
            {tasbeehPhrase}
          </span>
          <span className="text-5xl sm:text-6xl font-bold tabular-nums tracking-tight" style={{ color: nightFocus ? '#F5EFE4' : 'var(--text-primary)' }}>
            {tasbeehCount}
          </span>
          <span className="text-[11px] mt-2" style={{ color: nightFocus ? '#9B968E' : 'var(--text-muted)' }}>
            {tasbeehTarget > 0 ? `الهدف: ${tasbeehTarget} · الدورات: ${Math.floor(tasbeehCount / tasbeehTarget)}` : 'اضغط في أي مكان داخل الدائرة'}
          </span>
        </div>
      </button>

      {/* Reset */}
      <button
        type="button"
        onClick={() => setTasbeehCount(0)}
        className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl text-xs font-medium cursor-pointer transition-all hover:brightness-110"
        style={{
          backgroundColor: nightFocus ? 'rgba(255,255,255,0.06)' : 'var(--bg-sunken)',
          color: nightFocus ? '#D5CFC5' : 'var(--text-secondary)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span>تصفير العدّاد</span>
      </button>
    </div>
  )

  const currentMeta = ADHKAR_CATEGORIES.find((c) => c.id === activeTab)

  return (
    <div className="space-y-6 pb-nav-safe animate-fade-in-up">
      {/* Header */}
      <section className="hero-ambient-glow">
        <div className="surface-card rounded-[26px] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--accent-secondary)' }}>
              <Heart className="w-4 h-4" />
              <span>محراب الأذكار والتسبيح الهادئ · أذكار موثقة</span>
            </div>
            <h1 className="font-reading text-3xl sm:text-4xl font-bold" style={{ color: 'var(--text-primary)' }}>
              الأذكار اليومية والمسبحة
            </h1>
            <p className="text-xs sm:text-sm max-w-2xl" style={{ color: 'var(--text-secondary)' }}>
              {activeTab === 'tasbeeh'
                ? 'مسبحة إلكترونية هادئة بوضع ليلي كامل دون تشتيت.'
                : currentMeta?.subtitle || 'اضغط على أي بطاقة لإنقاص العدّاد الدائري والانتقال التلقائي للذكر التالي.'}
            </p>
          </div>

          {activeTab !== 'tasbeeh' && (
            <div className="flex items-center gap-3 shrink-0">
              <div className="text-left">
                <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>الإنجاز اليوم</div>
                <div className="text-lg font-bold tabular-nums" style={{ color: 'var(--accent-secondary)' }}>
                  {completedCount} / {currentItems.length}
                </div>
              </div>
              <button
                type="button"
                onClick={resetCategory}
                className="p-2.5 rounded-xl cursor-pointer transition-all hover:brightness-110"
                style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}
                title="إعادة ضبط هذا الورد"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Category Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {ADHKAR_CATEGORIES.map((cat) => {
          const active = activeTab === cat.id
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveTab(cat.id)}
              className="px-4 py-2.5 rounded-2xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-all"
              style={{
                backgroundColor: active ? 'var(--accent-secondary-soft)' : 'var(--bg-elevated)',
                color: active ? 'var(--accent-secondary)' : 'var(--text-secondary)',
                border: active ? '1px solid rgba(59,163,133,0.45)' : '1px solid var(--border-subtle)',
              }}
            >
              {cat.label}
            </button>
          )
        })}
        <button
          type="button"
          onClick={() => setActiveTab('tasbeeh')}
          className="px-4 py-2.5 rounded-2xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-all"
          style={{
            backgroundColor: activeTab === 'tasbeeh' ? 'var(--accent-primary-soft)' : 'var(--bg-elevated)',
            color: activeTab === 'tasbeeh' ? 'var(--accent-primary-text)' : 'var(--text-secondary)',
            border: activeTab === 'tasbeeh' ? '1px solid rgba(212,175,55,0.45)' : '1px solid var(--border-subtle)',
          }}
        >
          المسبحة الإلكترونية
        </button>
      </div>

      {/* Category Body */}
      {activeTab === 'tasbeeh' ? (
        tasbeehContent
      ) : (
        <div className="space-y-4">
          {/* Thin progress bar */}
          <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--track-subtle)' }}>
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${currentItems.length ? (completedCount / currentItems.length) * 100 : 0}%`,
                background: 'linear-gradient(90deg, var(--accent-secondary), var(--done-ink))',
              }}
            />
          </div>

          <div className="space-y-3.5">
            {currentItems.map((item, index) => {
              const remaining = remainingMap[item.id] ?? item.count
              const done = remaining === 0
              const frac = item.count > 0 ? (item.count - remaining) / item.count : 1
              const cr = 26
              const cc = 2 * Math.PI * cr

              return (
                <article
                  key={item.id}
                  id={`dhikr-card-${item.id}`}
                  onClick={() => handleTapDhikr(item.id, item.count, index)}
                  className="relative rounded-[24px] p-5 sm:p-6 transition-all duration-300 select-none cursor-pointer"
                  style={{
                    background: done ? 'var(--done-card-bg)' : 'var(--bg-elevated)',
                    border: done
                      ? '1px solid color-mix(in srgb, var(--accent-secondary) 48%, transparent)'
                      : '1px solid var(--border-subtle)',
                    boxShadow: done ? '0 14px 40px -22px color-mix(in srgb, var(--accent-secondary) 40%, transparent)' : 'var(--shadow-card)',
                    opacity: done ? 0.92 : 1,
                  }}
                >
                  <div className="flex items-start justify-between gap-4 sm:gap-6">
                    <div className="flex-1 space-y-3">
                      {item.label && (
                        <span
                          className="inline-block text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full"
                          style={{
                            backgroundColor: done ? 'var(--accent-secondary-soft)' : 'var(--accent-primary-soft)',
                            color: done ? 'var(--done-ink)' : 'var(--accent-primary-text)',
                          }}
                        >
                          {item.label}
                        </span>
                      )}

                      <p className="font-quran text-2xl sm:text-[26px] leading-[2.15]" style={{ color: 'var(--text-primary)' }}>
                        {item.text}
                      </p>

                      <div className="space-y-1.5 pt-2.5 border-t text-[12px] leading-relaxed" style={{ borderColor: 'var(--border-subtle)' }}>
                        <p style={{ color: 'var(--adhkar-virtue-ink)' }}>
                          <span className="font-semibold" style={{ color: done ? 'var(--done-ink)' : 'var(--accent-secondary)' }}>الفضل: </span>
                          {item.virtue}
                        </p>
                        <p className="font-medium" style={{ color: 'var(--adhkar-source-ink)' }}>
                          المصدر: {item.source}
                        </p>
                      </div>
                    </div>

                    {/* Circular Countdown Ring */}
                    <div className="flex flex-col items-center gap-2 shrink-0">
                      <div className="relative w-16 h-16 flex items-center justify-center">
                        <svg viewBox="0 0 64 64" className="w-full h-full -rotate-90">
                          <circle cx="32" cy="32" r={cr} fill="var(--bg-sunken)" stroke="var(--track-subtle)" strokeWidth="3.5" />
                          <circle
                            cx="32"
                            cy="32"
                            r={cr}
                            fill="none"
                            stroke={done ? 'var(--accent-secondary)' : 'var(--accent-primary)'}
                            strokeWidth="3.5"
                            strokeLinecap="round"
                            strokeDasharray={cc}
                            strokeDashoffset={cc * (1 - frac)}
                            style={{ transition: 'stroke-dashoffset 0.25s ease' }}
                          />
                        </svg>
                        <span className="absolute text-base font-bold tabular-nums" style={{ color: done ? 'var(--done-ink)' : 'var(--text-primary)' }}>
                          {done ? <Check className="w-5 h-5" /> : remaining}
                        </span>
                      </div>
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {done ? 'اكتمل' : `من ${item.count}`}
                      </span>
                    </div>
                  </div>

                  {/* Quick secondary actions */}
                  <div
                    className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t"
                    style={{ borderColor: 'var(--border-subtle)' }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {remaining !== item.count && (
                      <button
                        type="button"
                        onClick={() =>
                          setRemainingMap((prev) => {
                            const next = { ...prev }
                            delete next[item.id]
                            return next
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] cursor-pointer hover:brightness-110"
                        style={{ color: 'var(--text-muted)', backgroundColor: 'var(--bg-sunken)' }}
                      >
                        <RotateCcw className="w-3 h-3" />
                        إعادة
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onOpenStudio({
                          quote: item.text,
                          bookTitle: currentMeta?.label || 'الأذكار اليومية',
                          author: item.source,
                          template: 'lunar',
                          accent: 'emerald',
                          badgeLabel: item.label || currentMeta?.label || 'ذكر موثّق',
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-medium cursor-pointer hover:brightness-110"
                      style={{ color: 'var(--accent-primary-text)', backgroundColor: 'var(--bg-sunken)' }}
                    >
                      <Sparkles className="w-3 h-3" />
                      بطاقة
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenAi({
                          contextText: `${item.text}\n(${item.source})`,
                          contextTitle: item.label || currentMeta?.label,
                          autoPrompt: 'explain',
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-medium cursor-pointer hover:brightness-110"
                      style={{ color: 'var(--text-secondary)', backgroundColor: 'var(--bg-sunken)' }}
                    >
                      <Bot className="w-3 h-3 text-[#D4AF37]" />
                      اسأل المُعين
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
