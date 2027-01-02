import React, { useEffect, useState } from 'react'
import { AlertTriangle, Check, Copy, Flag, Send, Trash2, X } from 'lucide-react'

export interface ErrorReportTarget {
  kind: 'hadith' | 'narrator'
  id: string
  title: string
  excerpt?: string
  source?: string
}

export interface StoredErrorReport {
  id: string
  targetKind: 'hadith' | 'narrator'
  targetId: string
  targetTitle: string
  source?: string
  category: string
  description: string
  suggestedSource: string
  createdAt: number
}

const STORAGE_KEY = 'mishkah:error-reports:v1'

const HADITH_CATEGORIES = [
  'خطأ في نص الحديث أو التشكيل',
  'خطأ في سلسلة الإسناد أو الراوي',
  'خطأ في رقم الحديث أو الكتاب/الباب',
  'ملاحظة على حكم الحديث أو تخريجه',
  'ملاحظة أخرى',
]

const NARRATOR_CATEGORIES = [
  'خطأ في اسم الراوي أو كنيته',
  'خطأ في سنة الوفاة أو الطبقة',
  'خطأ في درجة الجرح والتعديل',
  'خطأ في الشيوخ أو التلاميذ',
  'خطأ في المدينة/البلد',
  'ملاحظة أخرى',
]

function loadReports(): StoredErrorReport[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveReports(list: StoredErrorReport[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 100)))
  } catch {
    // ignore quota errors
  }
}

interface ReportErrorModalProps {
  target: ErrorReportTarget | null
  onClose: () => void
  onNotify?: (message: string, tone?: 'success' | 'info' | 'error') => void
}

export const ReportErrorModal: React.FC<ReportErrorModalProps> = ({
  target,
  onClose,
  onNotify,
}) => {
  const categories = target?.kind === 'narrator' ? NARRATOR_CATEGORIES : HADITH_CATEGORIES
  const [category, setCategory] = useState(categories[0])
  const [description, setDescription] = useState('')
  const [suggestedSource, setSuggestedSource] = useState('')
  const [submitted, setSubmitted] = useState<StoredErrorReport | null>(null)
  const [history, setHistory] = useState<StoredErrorReport[]>([])
  const [showHistory, setShowHistory] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!target) return
    const list = target.kind === 'narrator' ? NARRATOR_CATEGORIES : HADITH_CATEGORIES
    setCategory(list[0])
    setDescription('')
    setSuggestedSource('')
    setSubmitted(null)
    setShowHistory(false)
    setHistory(loadReports())
  }, [target])

  if (!target) return null

  const formatReportText = (rep: StoredErrorReport): string => {
    return [
      `[بلاغ تصحيح — منصة مِشكاة]`,
      `النوع: ${rep.targetKind === 'hadith' ? 'حديث نبوي' : 'راوٍ'}`,
      `العنصر: ${rep.targetTitle}`,
      rep.source ? `المصدر الحالي: ${rep.source}` : '',
      `تصنيف الخطأ: ${rep.category}`,
      `وصف الخطأ: ${rep.description}`,
      rep.suggestedSource ? `المصدر المقترح: ${rep.suggestedSource}` : '',
      `التاريخ: ${new Date(rep.createdAt).toLocaleString('ar-EG')}`,
    ]
      .filter(Boolean)
      .join('\n')
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!description.trim()) {
      onNotify?.('يرجى كتابة وصف مختصر للخطأ المراد تصحيحه.', 'info')
      return
    }
    const entry: StoredErrorReport = {
      id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      targetKind: target.kind,
      targetId: target.id,
      targetTitle: target.title,
      source: target.source,
      category,
      description: description.trim(),
      suggestedSource: suggestedSource.trim(),
      createdAt: Date.now(),
    }
    const next = [entry, ...loadReports()]
    saveReports(next)
    setHistory(next)
    setSubmitted(entry)
    onNotify?.('تم تسجيل بلاغ الخطأ بنجاح وحفظه للمراجعة العلمية', 'success')
  }

  const handleCopy = (rep: StoredErrorReport) => {
    void navigator.clipboard.writeText(formatReportText(rep)).then(() => {
      setCopied(true)
      onNotify?.('نُسخ نص البلاغ لإرساله أو مشاركته', 'success')
      window.setTimeout(() => setCopied(false), 1600)
    })
  }

  const handleDelete = (id: string) => {
    const next = history.filter((r) => r.id !== id)
    saveReports(next)
    setHistory(next)
  }

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-3.5 sm:p-5 animate-fade-in"
      style={{ backgroundColor: 'var(--overlay-backdrop)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-3xl p-5 sm:p-6 space-y-4 animate-scale-in"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center gap-2.5">
            <span
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--badge-warn-bg)',
                color: 'var(--badge-warn-ink)',
                border: '1px solid var(--badge-warn-border)',
              }}
            >
              <Flag className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-reading text-xl font-bold leading-tight">أبلغ عن خطأ علمي</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                تُسجّل الملاحظة محلياً ويمكن نسخها لإرسالها للمراجعة والتحرير
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl cursor-pointer"
            style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-muted)' }}
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Target summary */}
        <div
          className="rounded-2xl p-3 space-y-1 text-xs"
          style={{
            backgroundColor: 'var(--bg-sunken)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold" style={{ color: 'var(--accent-primary-text)' }}>
              {target.kind === 'hadith' ? 'بطاقة حديث' : 'بطاقة راوٍ'}
            </span>
            {target.source && (
              <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                {target.source}
              </span>
            )}
          </div>
          <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
            {target.title}
          </div>
          {target.excerpt && (
            <p className="text-[11px] line-clamp-2 font-reading leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {target.excerpt}
            </p>
          )}
        </div>

        {submitted ? (
          <div className="space-y-3 py-2 text-center">
            <div
              className="w-12 h-12 rounded-full mx-auto flex items-center justify-center"
              style={{
                backgroundColor: 'var(--accent-secondary-soft)',
                color: 'var(--accent-secondary)',
                border: '1px solid color-mix(in srgb, var(--accent-secondary) 35%, transparent)',
              }}
            >
              <Check className="w-6 h-6" />
            </div>
            <h4 className="font-reading text-xl font-bold">جزاك الله خيراً على التنبيه</h4>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              تم حفظ بلاغك في سجل المراجعة المحلي. يمكنك نسخ نص البلاغ المنظّم لمشاركته مع فريق التحرير.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleCopy(submitted)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-ink)',
                }}
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'تم النسخ' : 'نسخ البلاغ'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-sunken)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                إغلاق
              </button>
            </div>
          </div>
        ) : showHistory ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">سجل البلاغات المحفوظة ({history.length})</span>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="text-[11px] font-semibold cursor-pointer"
                style={{ color: 'var(--accent-primary-text)' }}
              >
                العودة للنموذج
              </button>
            </div>
            {history.length === 0 ? (
              <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                لا توجد بلاغات مسجلة بعد.
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                {history.map((rep) => (
                  <div
                    key={rep.id}
                    className="rounded-xl p-3 space-y-1.5 text-xs"
                    style={{
                      backgroundColor: 'var(--bg-sunken)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold truncate">{rep.targetTitle}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopy(rep)}
                          className="p-1 rounded-lg cursor-pointer hover:brightness-110"
                          style={{ color: 'var(--accent-primary-text)' }}
                          title="نسخ"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(rep.id)}
                          className="p-1 rounded-lg cursor-pointer hover:brightness-110"
                          style={{ color: 'var(--badge-danger-ink)' }}
                          title="حذف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="text-[10.5px]" style={{ color: 'var(--badge-warn-ink)' }}>
                      {rep.category}
                    </div>
                    <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {rep.description}
                    </p>
                    {rep.suggestedSource && (
                      <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                        المصدر المقترح: {rep.suggestedSource}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                نوع الملاحظة
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-10 px-3 rounded-xl text-xs outline-none cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-sunken)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                وصف الخطأ <span style={{ color: 'var(--badge-danger-ink)' }}>*</span>
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                required
                placeholder="اذكر الخطأ بدقة (مثل لفظ مختلف أو تصحيف أو رقم حديث أو سنة وفاة)..."
                className="w-full p-3 rounded-xl text-xs leading-relaxed outline-none resize-none"
                style={{
                  backgroundColor: 'var(--bg-sunken)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                المصدر المقترح / المرجع العلمي (اختياري)
              </label>
              <input
                type="text"
                value={suggestedSource}
                onChange={(e) => setSuggestedSource(e.target.value)}
                placeholder="مثال: تقريب التهذيب لابن حجر / فتح الباري / الطبعة السلطانية..."
                className="w-full h-10 px-3 rounded-xl text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-sunken)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              />
            </div>

            <div
              className="flex items-start gap-2 text-[10.5px] rounded-xl p-2.5 leading-relaxed"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--text-muted)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--badge-warn-ink)' }} />
              <span>التثبت من النص ومصدره أمانة علمية؛ تُحفظ البلاغات حالياً داخل جهازك ويمكنك نسخها ومشاركتها.</span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {history.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setShowHistory(true)}
                  className="text-[11px] font-semibold cursor-pointer hover:underline"
                  style={{ color: 'var(--text-muted)' }}
                >
                  عرض بلاغاتي السابقة ({history.length})
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-sunken)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer hover:brightness-110"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary-ink)',
                  }}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>تسجيل البلاغ</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
