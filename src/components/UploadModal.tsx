import React, { useRef, useState } from 'react'
import { FileText, Loader2, Upload, X, BookMarked, AlertCircle } from 'lucide-react'
import { parseUploadedBook, type ParsedBookResult } from '../utils/parsers'

interface UploadModalProps {
  open: boolean
  onClose: () => void
  onBookImported: (result: ParsedBookResult, openImmediately: boolean) => Promise<void>
}

export const UploadModal: React.FC<UploadModalProps> = ({ open, onClose, onBookImported }) => {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [openNow, setOpenNow] = useState(true)

  if (!open) return null

  const processFile = async (file: File) => {
    setError(null)
    setBusy(true)
    try {
      const parsed = await parseUploadedBook(file)
      await onBookImported(parsed, openNow)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء معالجة الملف.')
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) void processFile(file)
  }

  return (
    <div
      className="fixed inset-0 z-[105] flex items-center justify-center p-4 bg-black/70"
      onClick={() => !busy && onClose()}
    >
      <div
        className="surface-card rounded-3xl w-full max-w-lg p-6 sm:p-7 animate-scale-in"
        style={{ borderColor: 'var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="font-reading text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
              إضافة كتاب أو نص جديد
            </h2>
            <p className="text-xs sm:text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
              يُحفظ الكتاب محلياً داخل IndexedDB بسعة كبيرة وخصوصية تامة.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="p-2 rounded-xl transition-colors cursor-pointer"
            style={{ color: 'var(--text-muted)', backgroundColor: 'var(--bg-elevated-2)' }}
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => !busy && inputRef.current?.click()}
          className="relative rounded-2xl border-2 border-dashed p-8 sm:p-10 text-center transition-all duration-200 cursor-pointer"
          style={{
            borderColor: dragging ? 'var(--accent-primary)' : 'var(--border-strong)',
            backgroundColor: dragging ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
          }}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".epub,.md,.markdown,.txt"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void processFile(file)
            }}
          />

          <div
            className="w-14 h-14 rounded-2xl mx-auto mb-4 flex items-center justify-center"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              color: 'var(--accent-primary-text)',
              border: '1px solid var(--border-strong)',
            }}
          >
            {busy ? <Loader2 className="w-7 h-7 animate-spin" /> : <Upload className="w-7 h-7" />}
          </div>

          {busy ? (
            <>
              <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                جارٍ تحليل الفصول وتجهيز النص...
              </p>
              <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                قد تستغرق كتب EPUB الكبيرة لحظاتٍ معدودة
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                اسحب الملف إلى هنا أو انقر للاختيار
              </p>
              <p className="text-xs mb-4" style={{ color: 'var(--text-muted)' }}>
                مع الحفاظ على العناوين والفقرات والاقتباسات
              </p>
              <div className="inline-flex flex-wrap items-center justify-center gap-2">
                {['EPUB', 'Markdown (.md)', 'TXT'].map((fmt) => (
                  <span
                    key={fmt}
                    className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-secondary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <FileText className="w-3 h-3" style={{ color: 'var(--accent-primary-text)' }} />
                    {fmt}
                  </span>
                ))}
              </div>
            </>
          )}
        </div>

        {error && (
          <div
            className="mt-4 flex items-start gap-2.5 p-3 rounded-xl text-xs"
            style={{
              backgroundColor: 'rgba(224, 112, 126, 0.12)',
              color: '#E78A96',
              border: '1px solid rgba(224, 112, 126, 0.28)',
            }}
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <label className="mt-5 flex items-center gap-2.5 text-xs sm:text-sm cursor-pointer select-none" style={{ color: 'var(--text-secondary)' }}>
          <input
            type="checkbox"
            checked={openNow}
            onChange={(e) => setOpenNow(e.target.checked)}
            className="w-4 h-4 rounded accent-[#D4AF37] cursor-pointer"
          />
          <BookMarked className="w-4 h-4" style={{ color: 'var(--accent-primary-text)' }} />
          <span>فتح الكتاب مباشرة في غرفة القراءة بعد الاستيراد</span>
        </label>
      </div>
    </div>
  )
}
