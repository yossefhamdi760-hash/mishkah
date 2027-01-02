import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Download, Share, Smartphone, X } from 'lucide-react'
import { usePwaInstall } from '../hooks/usePwaInstall'

interface PwaInstallButtonProps {
  compact?: boolean
  onNotify?: (message: string, tone?: 'success' | 'info' | 'error') => void
}

export const PwaInstallButton: React.FC<PwaInstallButtonProps> = ({ compact = false, onNotify }) => {
  const { isInstalled, canPromptNatively, isIosSafari, promptInstall } = usePwaInstall()
  const [guideOpen, setGuideOpen] = useState(false)

  useEffect(() => {
    if (!guideOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGuideOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [guideOpen])

  if (isInstalled) {
    if (compact) return null
    return (
      <span
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold shrink-0 whitespace-nowrap"
        style={{
          backgroundColor: 'var(--accent-secondary-soft)',
          color: 'var(--accent-secondary)',
          border: '1px solid color-mix(in srgb, var(--accent-secondary) 32%, transparent)',
        }}
      >
        <Check className="w-3.5 h-3.5" />
        <span>مُثبّت كتطبيق</span>
      </span>
    )
  }

  const handleClick = async () => {
    if (canPromptNatively) {
      const outcome = await promptInstall()
      if (outcome === 'accepted') {
        onNotify?.('تم تثبيت «مِشكاة» كتطبيق على جهازك بنجاح', 'success')
      }
      return
    }
    setGuideOpen(true)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title="تثبيت مِشكاة كتطبيق"
        aria-label="تثبيت كتطبيق"
        className={
          compact
            ? 'inline-flex items-center justify-center w-9 h-9 rounded-full cursor-pointer transition-all hover:brightness-110 active:scale-95 shrink-0'
            : 'inline-flex items-center gap-1.5 px-3 h-9 rounded-full text-[11.5px] font-semibold cursor-pointer transition-all hover:brightness-110 active:scale-95 shrink-0 whitespace-nowrap'
        }
        style={{
          backgroundColor: 'var(--accent-primary-soft)',
          color: 'var(--accent-primary-text)',
          border: '1px solid var(--border-strong)',
        }}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        {!compact && <span className="hidden lg:inline">تثبيت كتطبيق</span>}
      </button>

      {guideOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 animate-fade-in"
            style={{ backgroundColor: 'var(--overlay-backdrop)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
            onClick={() => setGuideOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="تثبيت مِشكاة كتطبيق"
              className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-3xl p-5 space-y-4 animate-scale-in"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-strong)',
                boxShadow: 'var(--shadow-float)',
                color: 'var(--text-primary)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'var(--accent-primary-soft)',
                      color: 'var(--accent-primary-text)',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    <Smartphone className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="font-reading text-xl font-bold">تثبيت «مِشكاة» كتطبيق</h3>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      وصول سريع وعمل دون إنترنت على جهازك
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  className="p-1.5 rounded-xl cursor-pointer shrink-0"
                  style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-muted)' }}
                  aria-label="إغلاق"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isIosSafari ? (
                <ol className="space-y-2.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  <li className="flex items-center gap-2.5 p-2.5 rounded-xl" style={{ backgroundColor: 'var(--bg-sunken)' }}>
                    <Share className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary-text)' }} />
                    <span>اضغط على أيقونة <strong>المشاركة (Share)</strong> أسفل متصفح Safari.</span>
                  </li>
                  <li className="flex items-center gap-2.5 p-2.5 rounded-xl" style={{ backgroundColor: 'var(--bg-sunken)' }}>
                    <Download className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary-text)' }} />
                    <span>اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.</span>
                  </li>
                  <li className="flex items-center gap-2.5 p-2.5 rounded-xl" style={{ backgroundColor: 'var(--bg-sunken)' }}>
                    <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-secondary)' }} />
                    <span>اضغط <strong>إضافة</strong> وسيظهر تطبيق مِشكاة على شاشتك الرئيسية.</span>
                  </li>
                </ol>
              ) : (
                <div className="space-y-2.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  <p>
                    يمكنك تثبيت منصة «مِشكاة» مباشرة من قائمة متصفحك (Chrome أو Edge أو Safari):
                  </p>
                  <ul className="space-y-1.5 pr-4 list-disc">
                    <li>على الكمبيوتر: اضغط أيقونة التثبيت في شريط العنوان أعلى المتصفح.</li>
                    <li>على أندرويد: افتح قائمة المتصفح (⋮) ثم اختر «تثبيت التطبيق» أو «إضافة للشاشة الرئيسية».</li>
                  </ul>
                </div>
              )}

              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="w-full py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-ink)',
                }}
              >
                فهمت، شكراً
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}
