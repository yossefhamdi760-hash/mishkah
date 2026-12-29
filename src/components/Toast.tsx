import React from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import type { ToastItem } from '../types'

interface ToastContainerProps {
  toasts: ToastItem[]
  onDismiss: (id: string) => void
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null

  return (
    <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[120] flex flex-col gap-2 items-center pointer-events-none px-4 w-full max-w-md">
      {toasts.map((toast) => {
        const Icon =
          toast.tone === 'success' ? CheckCircle2 : toast.tone === 'error' ? AlertCircle : Info
        const iconColor =
          toast.tone === 'success'
            ? 'var(--accent-secondary)'
            : toast.tone === 'error'
              ? '#E0707E'
              : 'var(--accent-primary)'

        return (
          <div
            key={toast.id}
            className="surface-glass pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-full text-xs sm:text-[13px] font-medium animate-scale-in"
            style={{
              color: 'var(--text-primary)',
              boxShadow: 'var(--shadow-float)',
            }}
            role="status"
          >
            <Icon className="w-4 h-4 shrink-0" style={{ color: iconColor }} />
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="p-0.5 rounded-full opacity-60 hover:opacity-100 transition-opacity cursor-pointer"
              aria-label="إغلاق التنبيه"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
