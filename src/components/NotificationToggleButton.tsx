import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Bell, BellOff, BellRing, Check, Clock, Moon, Sparkles, Sunrise, X } from 'lucide-react'
import {
  getNotificationPermission,
  isNotificationsSupported,
  loadNotificationPrefs,
  requestNotificationPermission,
  saveNotificationPrefs,
  showMishkahNotification,
  type NotificationPrefs,
} from '../utils/notifications'

interface NotificationToggleButtonProps {
  compact?: boolean
  onNotify?: (message: string, tone?: 'success' | 'info' | 'error') => void
}

export const NotificationToggleButton: React.FC<NotificationToggleButtonProps> = ({
  compact = false,
  onNotify,
}) => {
  const [open, setOpen] = useState(false)
  const [prefs, setPrefs] = useState<NotificationPrefs>(() => loadNotificationPrefs())
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission()
  )
  const [requesting, setRequesting] = useState(false)

  useEffect(() => {
    const sync = () => {
      setPrefs(loadNotificationPrefs())
      setPermission(getNotificationPermission())
    }
    window.addEventListener('mishkah:notifications-updated', sync)
    return () => window.removeEventListener('mishkah:notifications-updated', sync)
  }, [])

  const isActive = prefs.enabled && permission === 'granted'

  const handleEnable = async () => {
    if (!isNotificationsSupported()) {
      onNotify?.('متصفحك الحالي لا يدعم إشعارات الويب.', 'info')
      return
    }
    setRequesting(true)
    const result = await requestNotificationPermission()
    setPermission(result)
    setRequesting(false)

    if (result === 'granted') {
      const next: NotificationPrefs = { ...prefs, enabled: true }
      setPrefs(next)
      saveNotificationPrefs(next)
      onNotify?.('فُعّلت تنبيهات مِشكاة بنجاح — يمكنك تخصيصها كما تحب', 'success')
      void showMishkahNotification(
        'مرحباً بك في تنبيهات مِشكاة',
        'سنذكّرك بلطف بمواقيت الصلاة وأذكار الصباح والمساء.',
        { tag: 'mishkah-welcome', section: 'home' }
      )
    } else if (result === 'denied') {
      onNotify?.('تم رفض الإذن من إعدادات المتصفح. يمكنك تغييره لاحقاً من إعدادات الموقع.', 'info')
    }
  }

  const toggleMaster = async () => {
    if (isActive) {
      const next: NotificationPrefs = { ...prefs, enabled: false }
      setPrefs(next)
      saveNotificationPrefs(next)
      onNotify?.('أُوقفت تنبيهات مِشكاة مؤقتاً.', 'info')
    } else {
      await handleEnable()
    }
  }

  const togglePref = (key: 'prayerTimes' | 'morningAdhkar' | 'eveningAdhkar') => {
    const next: NotificationPrefs = { ...prefs, [key]: !prefs[key] }
    setPrefs(next)
    saveNotificationPrefs(next)
  }

  const sendTest = async () => {
    if (permission !== 'granted') {
      await handleEnable()
      return
    }
    const ok = await showMishkahNotification(
      'تنبيه تجريبي من مِشكاة',
      '«كَلِمَتَانِ خَفِيفَتَانِ عَلَى اللِّسَانِ: سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ»',
      { tag: 'mishkah-test', section: 'adhkar' }
    )
    if (ok) onNotify?.('أُرسل تنبيه تجريبي بنجاح', 'success')
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="تنبيهات الصلاة والأذكار"
        title="تنبيهات الصلاة والأذكار"
        className={
          compact
            ? 'relative inline-flex items-center justify-center w-9 h-9 rounded-full cursor-pointer transition-all active:scale-95 shrink-0'
            : 'inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-semibold cursor-pointer transition-all hover:brightness-110 active:scale-[0.98] shrink-0'
        }
        style={{
          backgroundColor: isActive ? 'var(--accent-secondary-soft)' : 'var(--bg-elevated)',
          color: isActive ? 'var(--accent-secondary)' : 'var(--text-secondary)',
          border: isActive
            ? '1px solid color-mix(in srgb, var(--accent-secondary) 40%, transparent)'
            : '1px solid var(--border-subtle)',
        }}
      >
        {isActive ? <BellRing className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
        {!compact && <span>{isActive ? 'التنبيهات مفعّلة' : 'تنبيهات الصلاة'}</span>}
        {compact && isActive && (
          <span
            className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: 'var(--accent-secondary)' }}
          />
        )}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] bg-black/68 flex items-center justify-center p-4 animate-fade-in-up"
            style={{ animationDuration: '0.2s', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }}
            onClick={() => setOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="التنبيهات الهادئة"
              className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto surface-card rounded-[28px] p-5 sm:p-6 space-y-4 animate-scale-in"
              style={{
                border: '1px solid var(--border-strong)',
                boxShadow: 'var(--shadow-float)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
            {/* Mobile sheet handle */}
            <div className="sm:hidden w-10 h-1 rounded-full mx-auto mb-1" style={{ backgroundColor: 'var(--track-subtle)' }} />

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: isActive ? 'var(--accent-secondary-soft)' : 'var(--accent-primary-soft)',
                    color: isActive ? 'var(--accent-secondary)' : 'var(--accent-primary-text)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  {isActive ? <BellRing className="w-5 h-5" /> : <Bell className="w-5 h-5" />}
                </span>
                <div>
                  <h3 className="font-reading text-xl font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                    التنبيهات الهادئة
                  </h3>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    تذكير لطيف بمواقيت الصلاة وأذكار اليوم
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-2 rounded-xl cursor-pointer"
                style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-muted)' }}
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {permission === 'unsupported' ? (
              <div
                className="rounded-2xl p-4 text-xs leading-relaxed"
                style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-secondary)' }}
              >
                متصفحك الحالي لا يدعم إشعارات الويب. على هواتف iPhone يمكنك تثبيت «مِشكاة» على الشاشة الرئيسية لتعمل التنبيهات في الإصدارات الحديثة.
              </div>
            ) : (
              <>
                {permission === 'denied' ? (
                  <div
                    className="rounded-2xl p-3.5 text-xs leading-relaxed flex items-start gap-2.5"
                    style={{
                      backgroundColor: 'var(--badge-warn-bg)',
                      color: 'var(--badge-warn-ink)',
                      border: '1px solid var(--badge-warn-border)',
                    }}
                  >
                    <BellOff className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      الإشعارات محجوبة حالياً من المتصفح. لتفعيلها، اضغط على أيقونة القفل بجانب عنوان الموقع واختر «السماح بالإشعارات».
                    </span>
                  </div>
                ) : (
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    نحترم هدوء يومك: لن نرسل أي إشعارات دعائية أو مزعجة، فقط تنبيهات روحانية مختصرة حسب مدينتك المحفوظة محلياً.
                  </p>
                )}

                {/* Preference Switches */}
                <div className="space-y-2">
                  {[
                    { key: 'prayerTimes' as const, label: 'مواقيت الصلوات الخمس', sub: 'تنبيه هادئ عند دخول وقت الصلاة', icon: Clock },
                    { key: 'morningAdhkar' as const, label: 'أذكار الصباح', sub: 'تذكير لطيف بعد صلاة الفجر بـ ٢٠ دقيقة', icon: Sunrise },
                    { key: 'eveningAdhkar' as const, label: 'أذكار المساء', sub: 'تذكير هادئ بعد صلاة العصر بـ ١٥ دقيقة', icon: Moon },
                  ].map((item) => {
                    const Icon = item.icon
                    const checked = prefs[item.key]
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => togglePref(item.key)}
                        className="w-full flex items-center justify-between gap-3 p-3 rounded-2xl text-right cursor-pointer transition-all"
                        style={{
                          backgroundColor: 'var(--bg-sunken)',
                          border: checked ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon className="w-4 h-4 shrink-0" style={{ color: checked ? 'var(--accent-primary-text)' : 'var(--text-muted)' }} />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {item.label}
                            </div>
                            <div className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                              {item.sub}
                            </div>
                          </div>
                        </div>
                        <span
                          className="w-5 h-5 rounded-lg flex items-center justify-center shrink-0 transition-colors"
                          style={{
                            backgroundColor: checked ? 'var(--accent-primary)' : 'var(--bg-elevated)',
                            color: checked ? 'var(--accent-primary-ink)' : 'transparent',
                            border: checked ? 'none' : '1px solid var(--border-subtle)',
                          }}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    )
                  })}
                </div>

                {/* Action buttons */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={requesting}
                    onClick={() => void toggleMaster()}
                    className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-2xl text-xs font-bold cursor-pointer transition-all hover:brightness-110 disabled:opacity-60"
                    style={{
                      backgroundColor: isActive ? 'var(--bg-elevated-2)' : 'var(--accent-primary)',
                      color: isActive ? 'var(--text-primary)' : 'var(--accent-primary-ink)',
                      border: isActive ? '1px solid var(--border-subtle)' : 'none',
                    }}
                  >
                    {isActive ? <BellOff className="w-4 h-4" /> : <BellRing className="w-4 h-4" />}
                    <span>{requesting ? 'جارٍ طلب الإذن...' : isActive ? 'إيقاف التنبيهات' : 'تفعيل التنبيهات بلطف'}</span>
                  </button>
                  {isActive && (
                    <button
                      type="button"
                      onClick={() => void sendTest()}
                      className="inline-flex items-center gap-1.5 py-3 px-3.5 rounded-2xl text-xs font-semibold cursor-pointer transition-all hover:brightness-110"
                      style={{
                        backgroundColor: 'var(--accent-primary-soft)',
                        color: 'var(--accent-primary-text)',
                        border: '1px solid var(--border-strong)',
                      }}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>تجربة</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  )
}
