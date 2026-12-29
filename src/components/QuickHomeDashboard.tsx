import React, { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  Check,
  Compass,
  Copy,
  Heart,
  MapPin,
  MoonStar,
  Network,
  RefreshCw,
  Share2,
  Sparkles,
  Users,
} from 'lucide-react'
import { getInitialDailyMessage, getRandomDailyMessage, type DailyMessage } from '../data/dailyBenefits'
import type { AppSection, CityLocation, StudioLaunchPayload } from '../types'
import { formatFullGregorianDate, formatFullHijriDate } from '../utils/hijriCalendar'
import {
  computePrayerSummary,
  formatCountdown,
  formatTimeAr,
  readSavedCityLocation,
} from '../utils/prayerHelper'
import { NotificationToggleButton } from './NotificationToggleButton'
import { QuickQiblaModal } from './QuickQiblaModal'

interface QuickHomeDashboardProps {
  onNavigate: (section: AppSection) => void
  onOpenStudio: (payload: StudioLaunchPayload) => void
  onNotify?: (message: string, tone?: 'success' | 'info' | 'error') => void
  onScrollToObservatory?: () => void
}

export const QuickHomeDashboard: React.FC<QuickHomeDashboardProps> = ({
  onNavigate,
  onOpenStudio,
  onNotify,
  onScrollToObservatory,
}) => {
  const [now, setNow] = useState(() => new Date())
  const [location, setLocation] = useState<CityLocation>(() => readSavedCityLocation())
  const [message, setMessage] = useState<DailyMessage>(() => getInitialDailyMessage())
  const [copied, setCopied] = useState(false)
  const [qiblaOpen, setQiblaOpen] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    const onLocChange = () => setLocation(readSavedCityLocation())
    window.addEventListener('mishkah:location-updated', onLocChange)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('mishkah:location-updated', onLocChange)
    }
  }, [])

  const prayer = useMemo(() => computePrayerSummary(location, now), [location, now])
  const hijriLabel = useMemo(() => formatFullHijriDate(now), [now.getDate()])
  const gregLabel = useMemo(() => formatFullGregorianDate(now), [now.getDate()])

  const greeting = useMemo(() => {
    const h = now.getHours()
    if (h < 5) return 'أسعد الله سكون ليلك'
    if (h < 12) return 'صباحُ النورِ والطمأنينة'
    if (h < 17) return 'مساؤك بركة وسكينة'
    return 'مساءُ الذِّكرِ والسَّلام'
  }, [now.getHours()])

  const handleRefreshMessage = () => {
    setRefreshing(true)
    setMessage((prev) => getRandomDailyMessage(prev.id))
    window.setTimeout(() => setRefreshing(false), 320)
  }

  const handleCopyMessage = async () => {
    const text = `${message.text}\n(${message.source})\n— عبر منصة مِشكاة`
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      onNotify?.('نُسخت الرسالة بنجاح', 'success')
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      onNotify?.('تعذر النسخ التلقائي.', 'error')
    }
  }

  const handleShareMessage = async () => {
    const text = `${message.text}\n(${message.source})\n— عبر منصة مِشكاة`
    if (navigator.share) {
      try {
        await navigator.share({ title: 'رسالة من مِشكاة', text })
        return
      } catch {
        // user cancelled share dialog
      }
    }
    await handleCopyMessage()
  }

  return (
    <section className="space-y-4 sm:space-y-5">
      {/* Compact Welcome Row */}
      <div className="flex flex-wrap items-end justify-between gap-3 px-0.5">
        <div className="space-y-0.5">
          <div className="text-[11px] font-medium" style={{ color: 'var(--accent-primary)' }}>
            {hijriLabel} · <span style={{ color: 'var(--text-muted)' }}>{gregLabel}</span>
          </div>
          <h1 className="font-reading text-2xl sm:text-3xl font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>
            {greeting}
          </h1>
        </div>
        <div className="hidden sm:block">
          <NotificationToggleButton onNotify={onNotify} />
        </div>
      </div>

      {/* Top Quick Bento Grid: Next Prayer + Message For You Now */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4">
        {/* Compact Next Prayer & Quick Qibla Card */}
        <div
          className="lg:col-span-5 rounded-[24px] p-4 sm:p-5 flex flex-col justify-between gap-4 relative overflow-hidden"
          style={{
            background: prayer.isDaytime ? 'var(--arc-day-bg)' : 'var(--arc-night-bg)',
            border: '1px solid var(--border-strong)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                <MapPin className="w-3 h-3 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                <span className="truncate">{location.name}</span>
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                الصلاة القادمة
              </div>
              <div className="font-reading text-3xl sm:text-[34px] font-bold leading-none flex items-baseline gap-2.5 flex-wrap">
                <span style={{ color: 'var(--text-primary)' }}>{prayer.nextLabel}</span>
                <span className="font-ui text-sm sm:text-base font-semibold" style={{ color: 'var(--accent-primary)' }}>
                  {formatTimeAr(prayer.nextTime)}
                </span>
              </div>
            </div>

            <div
              className="px-3.5 py-2 rounded-2xl text-center shrink-0"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="text-[9.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
                المتبقي
              </div>
              <div
                className="text-lg sm:text-xl font-bold tabular-nums tracking-wider leading-tight mt-0.5"
                style={{ color: 'var(--accent-primary)' }}
                dir="ltr"
              >
                {formatCountdown(prayer.nextTime.getTime() - now.getTime())}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              type="button"
              onClick={() => setQiblaOpen(true)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 min-h-[42px] rounded-xl text-xs font-bold cursor-pointer transition-all hover:brightness-110 active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
                boxShadow: '0 8px 20px -10px var(--accent-primary-glow)',
              }}
            >
              <Compass className="w-4 h-4" />
              <span>بوصلة القبلة السريعة</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('prayer')}
              className="inline-flex items-center justify-center gap-1 py-2.5 px-3 min-h-[42px] rounded-xl text-xs font-semibold cursor-pointer transition-all hover:brightness-110 shrink-0"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <span>المواقيت</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* «رسالة لك الآن» Card */}
        <div
          className="lg:col-span-7 surface-card rounded-[24px] p-4 sm:p-5 flex flex-col justify-between gap-3.5 relative overflow-hidden"
          style={{ border: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--accent-primary-soft)',
                  color: 'var(--accent-primary)',
                  border: '1px solid var(--border-strong)',
                }}
              >
                <Sparkles className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-xs sm:text-sm font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>
                  رسالة لك الآن
                </h2>
                <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {message.category}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRefreshMessage}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-full text-[11px] font-semibold cursor-pointer transition-all hover:brightness-110 active:scale-95"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--accent-primary)',
                border: '1px solid var(--border-subtle)',
              }}
              aria-label="تجديد الرسالة"
            >
              <RefreshCw className={`w-3.5 h-3.5 transition-transform duration-300 ${refreshing ? 'rotate-180' : ''}`} />
              <span>رسالة أخرى</span>
            </button>
          </div>

          <div className="space-y-2">
            <p
              className="font-reading text-lg sm:text-[21px] leading-[1.78] font-medium"
              style={{ color: 'var(--text-primary)' }}
            >
              {message.text}
            </p>
            <div className="text-[11px] font-medium" style={{ color: 'var(--accent-primary)' }}>
              {message.source}
            </div>
            <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {message.reflection}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              type="button"
              onClick={() => void handleCopyMessage()}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-[11px] font-semibold cursor-pointer transition-all hover:brightness-110"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: copied ? 'var(--accent-secondary)' : 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShareMessage()}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-[11px] font-semibold cursor-pointer transition-all hover:brightness-110"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>مشاركة</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenStudio({
                  quote: message.text.replace(/^[«﴿]|[»﴾]$/g, ''),
                  bookTitle: message.category,
                  author: message.source,
                  template: 'dark',
                  accent: 'gold',
                  badgeLabel: 'رسالة من مِشكاة',
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-[11px] font-semibold cursor-pointer transition-all hover:brightness-110 mr-auto"
              style={{
                backgroundColor: 'var(--accent-primary-soft)',
                color: 'var(--accent-primary)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>تصميم بطاقة</span>
            </button>
          </div>
        </div>
      </div>

      {/* Fast Entry Section Shortcuts (المصحف، شبكة الأحاديث، المرصد، الأذكار، المجلس) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
        {[
          {
            id: 'quran' as const,
            title: 'المصحف الشريف',
            sub: '١١٤ سورة بالرسم العثماني',
            icon: BookOpen,
            color: '#D4AF37',
          },
          {
            id: 'isnad' as const,
            title: 'شبكة الأحاديث',
            sub: 'خريطة الرواة والكتب الستة',
            icon: Network,
            color: '#B48CE2',
          },
          {
            id: 'observatory' as const,
            title: 'المرصد والتقويم',
            sub: 'أطوار القمر والأيام الفاضلة',
            icon: MoonStar,
            color: '#5DA9FF',
          },
          {
            id: 'adhkar' as const,
            title: 'محراب الأذكار',
            sub: 'الصباح والمساء ومسبحة هادئة',
            icon: Heart,
            color: '#3BA385',
          },
          {
            id: 'majlis' as const,
            title: 'المجلس والمنشورات',
            sub: 'فوائد علمية وحسابات موثّقة',
            icon: Users,
            color: '#E09A58',
          },
        ].map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'observatory') {
                  onScrollToObservatory?.()
                } else {
                  onNavigate(item.id)
                }
              }}
              className="group flex items-center gap-3 p-3.5 rounded-2xl text-right cursor-pointer transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] surface-glass last:col-span-2 sm:last:col-span-1"
              style={{ border: '1px solid var(--border-subtle)' }}
            >
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105"
                style={{
                  backgroundColor: `${item.color}1C`,
                  color: item.color,
                  border: `1px solid ${item.color}38`,
                }}
              >
                <Icon className="w-[18px] h-[18px]" />
              </span>
              <div className="min-w-0">
                <div className="text-xs sm:text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                  {item.title}
                </div>
                <div className="text-[10px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {item.sub}
                </div>
              </div>
            </button>
          )
        })}
      </div>

      {/* Quick Qibla Modal */}
      <QuickQiblaModal
        open={qiblaOpen}
        onClose={() => setQiblaOpen(false)}
        onOpenFullPrayer={() => onNavigate('prayer')}
        onNotify={onNotify}
      />
    </section>
  )
}
