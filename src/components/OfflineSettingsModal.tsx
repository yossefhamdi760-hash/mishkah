import React, { useCallback, useEffect, useState } from 'react'
import {
  BookOpen,
  CheckCircle2,
  Database,
  HardDrive,
  Headphones,
  Loader2,
  Network,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import {
  clearAllOfflineCaches,
  formatBytesAr,
  getOfflineStorageSummary,
  removeSurahOfflineAudio,
  type OfflineStorageSummary,
} from '../services/offlineCache'
import { RECITERS, toArabicDigits } from '../services/quranApi'
import type { OfflineSurahMeta } from '../types'

interface OfflineSettingsModalProps {
  open: boolean
  onClose: () => void
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void
}

export const OfflineSettingsModal: React.FC<OfflineSettingsModalProps> = ({
  open,
  onClose,
  onNotify,
}) => {
  const [summary, setSummary] = useState<OfflineStorageSummary | null>(null)
  const [loading, setLoading] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  )

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const s = await getOfflineStorageSummary()
      setSummary(s)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    setConfirmClear(false)
    void refresh()
    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    const onUpdated = () => void refresh()
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    window.addEventListener('mishkah:offline-updated', onUpdated)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('mishkah:offline-updated', onUpdated)
    }
  }, [open, refresh])

  if (!open) return null

  const totalMishkahCached = summary
    ? summary.audioBytes +
      summary.quranTextBytes +
      summary.constellationBytes +
      summary.hadithBytes +
      summary.appShellBytes
    : 0

  const quotaPct =
    summary && summary.quotaBytes > 0
      ? Math.min(100, Math.max(0.5, (summary.usageBytes / summary.quotaBytes) * 100))
      : 0

  const handleClearAll = async () => {
    setClearing(true)
    try {
      await clearAllOfflineCaches()
      setConfirmClear(false)
      await refresh()
      onNotify('تم مسح الملفات المحفوظة مؤقتاً مع الحفاظ على علاماتك وحفظك وكتبك.', 'success')
    } catch {
      onNotify('تعذر مسح بعض الملفات المحفوظة.', 'error')
    } finally {
      setClearing(false)
    }
  }

  const handleRemoveOneSurah = async (item: OfflineSurahMeta) => {
    await removeSurahOfflineAudio(item.surahNumber, item.ayahCount, item.reciter)
    onNotify(`حُذف صوت ${item.surahName} من الكاش`, 'info')
  }

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--overlay-backdrop)' }}
      onClick={onClose}
      dir="rtl"
    >
      <div
        className="w-full max-w-xl surface-card rounded-[26px] p-5 sm:p-6 space-y-5 max-h-[88dvh] overflow-y-auto animate-scale-in"
        style={{ border: '1px solid var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center gap-3">
            <span
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--accent-primary-soft)',
                color: 'var(--accent-primary-text)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <HardDrive className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                إعدادات الأوفلاين ومساحة التخزين
              </h2>
              <div className="flex items-center gap-1.5 text-[11px] mt-0.5">
                {isOnline ? (
                  <>
                    <Wifi className="w-3.5 h-3.5" style={{ color: 'var(--accent-secondary)' }} />
                    <span style={{ color: 'var(--accent-secondary)' }}>متصل بالإنترنت</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5" style={{ color: 'var(--badge-warn-ink)' }} />
                    <span style={{ color: 'var(--badge-warn-ink)' }}>وضع العمل بدون إنترنت</span>
                  </>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl cursor-pointer hover:brightness-110"
            style={{ backgroundColor: 'var(--bg-elevated-2)', color: 'var(--text-secondary)' }}
            aria-label="إغلاق الإعدادات"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading && !summary ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
            <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--accent-primary-text)' }} />
            <span>جارٍ حساب مساحة الكاش المحلية...</span>
          </div>
        ) : summary ? (
          <>
            {/* Overall usage bar */}
            <div
              className="rounded-2xl p-4 space-y-2.5"
              style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  المساحة المستخدمة في الكاش
                </span>
                <span className="font-bold tabular-nums" style={{ color: 'var(--accent-primary-text)' }}>
                  {formatBytesAr(summary.usageBytes > 0 ? summary.usageBytes : totalMishkahCached)}
                </span>
              </div>
              {summary.quotaBytes > 0 && (
                <>
                  <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--track-subtle)' }}>
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${quotaPct}%`,
                        background: 'linear-gradient(90deg, var(--accent-secondary), var(--accent-primary))',
                      }}
                    />
                  </div>
                  <div className="text-[10.5px] flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
                    <span>تخزين تدريجي عند الطلب (لا يُحمَّل شيء تلقائياً)</span>
                    <span className="tabular-nums">المتاح: {formatBytesAr(summary.quotaBytes)}</span>
                  </div>
                </>
              )}
            </div>

            {/* Breakdown grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div
                className="rounded-2xl p-3.5 flex items-center gap-3"
                style={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
              >
                <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: 'var(--accent-secondary-soft)', color: 'var(--accent-secondary)' }}>
                  <Headphones className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>صوتيات السور المحفوظة</div>
                  <div className="text-sm font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {formatBytesAr(summary.audioBytes)}
                  </div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {toArabicDigits(summary.offlineSurahs.length)} سورة · {toArabicDigits(summary.audioEntries)} مقطع
                  </div>
                </div>
              </div>

              <div
                className="rounded-2xl p-3.5 flex items-center gap-3"
                style={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
              >
                <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary-text)' }}>
                  <BookOpen className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>السور والتفسير (IndexedDB)</div>
                  <div className="text-sm font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {formatBytesAr(summary.quranTextBytes)}
                  </div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {toArabicDigits(summary.surahsCount)} سورة · {toArabicDigits(summary.tafsirsCount)} تفسير
                  </div>
                </div>
              </div>

              <div
                className="rounded-2xl p-3.5 flex items-center gap-3"
                style={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
              >
                <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#38BDF8' }}>
                  <Network className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>الكوكبة وكتب الأحاديث</div>
                  <div className="text-sm font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {formatBytesAr(summary.constellationBytes + summary.hadithBytes)}
                  </div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {toArabicDigits(summary.constellationEntries)} ملف · {toArabicDigits(summary.hadithBooksCount)} كتاب
                  </div>
                </div>
              </div>

              <div
                className="rounded-2xl p-3.5 flex items-center gap-3"
                style={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
              >
                <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary-text)' }}>
                  <Sparkles className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>الواجهة والخطوط والأذكار</div>
                  <div className="text-sm font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {formatBytesAr(summary.appShellBytes)}
                  </div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    جاهزة للفتح الفوري أوفلاين
                  </div>
                </div>
              </div>
            </div>

            {/* Downloaded offline surahs list */}
            {summary.offlineSurahs.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                  <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--accent-secondary)' }} />
                  <span>السور المحفوظة بالصوت للعمل بدون إنترنت</span>
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                  {summary.offlineSurahs.map((item) => {
                    const rName = RECITERS.find((r) => r.id === item.reciter)?.shortName ?? item.reciter
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs"
                        style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}
                      >
                        <div className="min-w-0">
                          <span className="font-quran text-base font-normal" style={{ color: 'var(--text-primary)' }}>
                            {item.surahName}
                          </span>
                          <span className="mx-1.5 opacity-40">·</span>
                          <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                            {rName} · {formatBytesAr(item.totalBytes)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleRemoveOneSurah(item)}
                          className="p-1.5 rounded-lg cursor-pointer opacity-70 hover:opacity-100"
                          style={{ color: 'var(--badge-danger-ink)' }}
                          aria-label={`حذف ${item.surahName}`}
                          title="حذف صوت هذه السورة"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Safe notice */}
            <div
              className="rounded-2xl px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] leading-relaxed"
              style={{
                backgroundColor: 'var(--accent-secondary-soft)',
                color: 'var(--text-secondary)',
                border: '1px solid color-mix(in srgb, var(--accent-secondary) 28%, transparent)',
              }}
            >
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent-secondary)' }} />
              <span>
                مسح الملفات المحفوظة يزيل فقط ملفات الكاش المؤقتة (الصوتيات والنصوص المخزنة مؤقتاً وبيانات الكوكبة)،
                ولا يحذف علامات الختمة أو سجل الحفظ والمراجعة أو دفتر الخلاصات أو كتبك المرفوعة.
              </span>
            </div>

            {/* Clear cache action */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => void refresh()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-elevated-2)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Database className="w-3.5 h-3.5" />
                <span>تحديث</span>
              </button>

              {confirmClear ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={clearing}
                    onClick={() => void handleClearAll()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                    style={{
                      backgroundColor: '#DC2626',
                      color: '#FFFFFF',
                    }}
                  >
                    {clearing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                    <span>تأكيد المسح</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-3 py-2 rounded-xl text-xs font-medium cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    إلغاء
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all hover:brightness-110"
                  style={{
                    backgroundColor: 'var(--badge-danger-bg)',
                    color: 'var(--badge-danger-ink)',
                    border: '1px solid var(--badge-danger-border)',
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>مسح الملفات المحفوظة</span>
                </button>
              )}
            </div>
          </>
        ) : null}
      </div>
    </div>
  )
}
