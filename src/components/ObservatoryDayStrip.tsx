import React, { useMemo } from 'react'
import { Check, Copy, ExternalLink, Pin, PinOff, Sparkles, X } from 'lucide-react'
import type { StudioLaunchPayload } from '../types'
import type { LunarCalendarDay } from '../utils/hijriCalendar'

export interface ObservatoryFloatingState {
  day: LunarCalendarDay
  source: 'orbit' | 'strip'
  /** Optional anchor horizontal percentage (0..100) relative to observatory container */
  anchorXPct?: number
  pinned: boolean
}

function getHadithExcerpt(text: string, maxLen = 148): string {
  const clean = text.replace(/^[«"]|[»"]$/g, '').trim()
  if (clean.length <= maxLen) return `«${clean}»`
  return `«${clean.slice(0, maxLen).replace(/\s+\S*$/, '')}…»`
}

function dotColor(day: LunarCalendarDay): string {
  if (day.primaryKind === 'major') return '#F6D365'
  if (day.primaryKind === 'white') return '#EAF2FF'
  if (day.primaryKind === 'sunnah') return '#34D399'
  if (day.primaryKind === 'sacred') return '#D4AF37'
  return '#64748B'
}

interface ObservatoryDayStripProps {
  monthDays: LunarCalendarDay[]
  activeHijriDay: number
  floating: ObservatoryFloatingState | null
  copiedId: string | null
  onHoverDay: (day: LunarCalendarDay, source: 'strip', anchorXPct: number) => void
  onPinDay: (day: LunarCalendarDay, source: 'strip', anchorXPct: number) => void
  onScheduleClose: () => void
  onCancelClose: () => void
  onUnpin: () => void
  onClose: () => void
  onCopy: (day: LunarCalendarDay) => void
  onSelectDay: (day: LunarCalendarDay) => void
  onOpenStudio?: (payload: StudioLaunchPayload) => void
}

export const ObservatoryDayStrip: React.FC<ObservatoryDayStripProps> = ({
  monthDays,
  activeHijriDay,
  floating,
  copiedId,
  onHoverDay,
  onPinDay,
  onScheduleClose,
  onCancelClose,
  onUnpin,
  onClose,
  onCopy,
  onSelectDay,
  onOpenStudio,
}) => {
  const cardLeftPct = useMemo(() => {
    if (!floating?.anchorXPct) return 50
    return Math.min(Math.max(floating.anchorXPct, 12), 88)
  }, [floating])

  const getAnchorPct = (el: HTMLElement): number => {
    const parent = el.closest('[data-observatory-root]')
    if (!parent) return 50
    const pRect = parent.getBoundingClientRect()
    const eRect = el.getBoundingClientRect()
    if (pRect.width <= 0) return 50
    return ((eRect.left + eRect.width / 2 - pRect.left) / pRect.width) * 100
  }

  return (
    <div className="relative z-20 mt-2.5">
      {/* Floating Hadith Card — positioned CLEARLY ABOVE the bottom day strip, never clipped, interactive on hover */}
      {floating && (
        <div
          role="dialog"
          aria-label={`حديث يوم ${floating.day.hijri.day} ${floating.day.hijri.monthName}`}
          className="pointer-events-auto absolute z-40 bottom-full mb-3 w-[min(340px,100%)] rounded-2xl p-3.5 sm:p-4 text-right animate-fade-in-up"
          style={{
            left: `max(0px, min(calc(${cardLeftPct}% - 170px), max(0px, calc(100% - 340px))))`,
            backgroundColor: 'rgba(10, 15, 28, 0.97)',
            border: floating.pinned
              ? '1.5px solid rgba(246, 211, 101, 0.85)'
              : '1px solid rgba(212, 175, 55, 0.5)',
            boxShadow: '0 22px 54px -10px rgba(0, 0, 0, 0.88), 0 0 0 1px rgba(255,255,255,0.06) inset',
          }}
          onMouseEnter={onCancelClose}
          onMouseLeave={onScheduleClose}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: dotColor(floating.day) }}
              />
              <span className="text-xs font-bold text-[#F6F0E6] truncate">
                {floating.day.hijri.day} {floating.day.hijri.monthName} {floating.day.hijri.year} هـ
              </span>
              <span className="text-[10px] text-[#9AA8C4] shrink-0">
                ({floating.day.hijri.weekdayName})
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {floating.pinned ? (
                <>
                  <button
                    type="button"
                    onClick={onUnpin}
                    className="p-1 rounded-lg cursor-pointer hover:bg-white/10 text-[#F6D365]"
                    title="إلغاء التثبيت"
                    aria-label="إلغاء التثبيت"
                  >
                    <PinOff className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="p-1 rounded-lg cursor-pointer hover:bg-white/10 text-[#C7D0E4]"
                    title="إغلاق"
                    aria-label="إغلاق"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => onPinDay(floating.day, 'strip', cardLeftPct)}
                  className="inline-flex items-center gap-1 text-[9.5px] px-2 py-0.5 rounded-full cursor-pointer hover:bg-white/10 text-[#D8E2F4]"
                  style={{ border: '1px solid rgba(255,255,255,0.12)' }}
                  title="تثبيت البطاقة"
                >
                  <Pin className="w-2.5 h-2.5" /> تثبيت
                </button>
              )}
            </div>
          </div>

          {floating.day.occasions.length > 0 ? (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full"
                  style={{
                    backgroundColor:
                      floating.day.primaryKind === 'sunnah'
                        ? 'rgba(52, 211, 153, 0.18)'
                        : floating.day.primaryKind === 'white'
                          ? 'rgba(234, 242, 255, 0.16)'
                          : 'rgba(246, 211, 101, 0.2)',
                    color:
                      floating.day.primaryKind === 'sunnah'
                        ? '#6EE7B7'
                        : floating.day.primaryKind === 'white'
                          ? '#EAF2FF'
                          : '#F6D365',
                  }}
                >
                  {floating.day.occasions[0].badgeLabel}
                </span>
                <span className="text-[10.5px] font-medium text-[#CBD5E8]">
                  {floating.day.occasions[0].title}
                </span>
              </div>

              <p className="font-reading text-[15px] leading-[1.85] text-[#F5EFE4]">
                {getHadithExcerpt(floating.day.occasions[0].hadith, floating.pinned ? 280 : 148)}
              </p>

              <div className="text-[10.5px] text-[#F6D365]/90">
                {floating.day.occasions[0].source}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => onCopy(floating.day)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10.5px] font-medium cursor-pointer bg-white/8 hover:bg-white/15 text-[#F6F0E6]"
                >
                  {copiedId === floating.day.occasions[0].id ? (
                    <Check className="w-3 h-3 text-[#6EE7B7]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedId === floating.day.occasions[0].id ? 'نُسخ' : 'نسخ'}</span>
                </button>

                {onOpenStudio && (
                  <button
                    type="button"
                    onClick={() => {
                      const occ = floating.day.occasions[0]
                      onOpenStudio({
                        quote: occ.hadith.replace(/^[«"]|[»"]$/g, ''),
                        bookTitle: occ.title,
                        author: occ.source,
                        template: 'lunar',
                        accent: occ.category === 'sunnah' ? 'emerald' : 'gold',
                        badgeLabel: `${floating.day.hijri.day} ${floating.day.hijri.monthName} · ${occ.badgeLabel}`,
                      })
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10.5px] font-semibold cursor-pointer bg-[#F6D365] text-[#0A1024] hover:brightness-110"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>بطاقة للنشر</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onSelectDay(floating.day)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10.5px] font-medium cursor-pointer bg-white/8 hover:bg-white/15 text-[#CBD5E8] mr-auto"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>التفاصيل</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <p className="text-xs text-[#CBD5E8]">يوم من أيام الشهر الهجري المبارك</p>
              <p className="text-[11px] text-[#8E9BB5]">
                مرّر أو اضغط على الأيام الملوّنة لاستعراض فضلها والحديث الصحيح المخرّج.
              </p>
            </div>
          )}

          {/* Subtle downward pointer arrow aligned toward the bottom bar */}
          <span
            aria-hidden="true"
            className="hidden sm:block absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rotate-45"
            style={{
              backgroundColor: 'rgba(10, 15, 28, 0.97)',
              borderRight: floating.pinned
                ? '1.5px solid rgba(246, 211, 101, 0.85)'
                : '1px solid rgba(212, 175, 55, 0.5)',
              borderBottom: floating.pinned
                ? '1.5px solid rgba(246, 211, 101, 0.85)'
                : '1px solid rgba(212, 175, 55, 0.5)',
            }}
          />
        </div>
      )}

      {/* Interactive Bottom Daily Strip */}
      <div
        className="surface-card rounded-2xl px-3 py-2.5 flex items-center gap-2"
        style={{ border: '1px solid var(--border-subtle)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <span
          className="hidden sm:inline-flex items-center gap-1.5 text-[10.5px] font-semibold px-2.5 py-1 rounded-xl shrink-0"
          style={{
            backgroundColor: 'var(--accent-primary-soft)',
            color: 'var(--accent-primary)',
            border: '1px solid var(--border-strong)',
          }}
        >
          أيام الشهر
        </span>

        <div
          className="flex items-center gap-1.5 overflow-x-auto flex-1 pb-0.5"
          aria-label="شريط أيام الشهر الهجري التفاعلي"
        >
          {monthDays.map((day) => {
            const isToday = day.hijri.day === activeHijriDay || day.isToday
            const isSpecial = day.primaryKind !== 'none'
            const isActive =
              floating?.day.hijri.day === day.hijri.day &&
              floating.day.hijri.month === day.hijri.month
            const col = dotColor(day)

            return (
              <button
                key={`${day.hijri.year}-${day.hijri.month}-${day.hijri.day}`}
                type="button"
                onMouseEnter={(e) => {
                  onCancelClose()
                  onHoverDay(day, 'strip', getAnchorPct(e.currentTarget))
                }}
                onMouseLeave={onScheduleClose}
                onFocus={(e) => {
                  onCancelClose()
                  onHoverDay(day, 'strip', getAnchorPct(e.currentTarget))
                }}
                onClick={(e) => {
                  e.stopPropagation()
                  onCancelClose()
                  onPinDay(day, 'strip', getAnchorPct(e.currentTarget))
                }}
                className="relative shrink-0 min-w-[38px] h-[44px] px-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-transform duration-150 hover:-translate-y-0.5"
                style={{
                  backgroundColor: isActive
                    ? 'rgba(212, 175, 55, 0.22)'
                    : isToday
                      ? 'var(--accent-primary-soft)'
                      : isSpecial
                        ? 'var(--bg-elevated-2)'
                        : 'var(--bg-sunken)',
                  border: isActive
                    ? '1.5px solid var(--accent-primary)'
                    : isToday
                      ? '1.5px solid var(--border-strong)'
                      : `1px solid ${isSpecial ? `${col}55` : 'var(--border-subtle)'}`,
                  color: isToday || isActive ? 'var(--accent-primary)' : 'var(--text-primary)',
                }}
                aria-label={`${day.hijri.day} ${day.hijri.monthName}${day.occasions[0] ? ` - ${day.occasions[0].badgeLabel}` : ''}`}
              >
                <span className="text-xs font-bold tabular-nums leading-none">
                  {day.hijri.day}
                </span>
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{
                    backgroundColor: isSpecial || isToday ? col : 'transparent',
                    opacity: isSpecial || isToday ? 1 : 0.3,
                  }}
                />
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
