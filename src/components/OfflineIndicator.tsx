import React, { useEffect, useState } from 'react'
import { WifiOff } from 'lucide-react'

/**
 * Compact indicator that appears ONLY when the device has lost internet connectivity.
 */
export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  )

  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  if (isOnline) return null

  return (
    <div
      role="status"
      aria-live="polite"
      dir="rtl"
      className="fixed top-[108px] md:top-[70px] left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-full inline-flex items-center gap-2 text-[11px] font-semibold animate-fade-in-up pointer-events-none"
      style={{
        backgroundColor: 'var(--badge-warn-bg)',
        color: 'var(--badge-warn-ink)',
        border: '1px solid var(--badge-warn-border)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        boxShadow: '0 10px 24px -10px rgba(0,0,0,0.55)',
      }}
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span className="whitespace-nowrap">أنت بدون إنترنت · المحتوى المحفوظ يعمل محلياً</span>
    </div>
  )
}
