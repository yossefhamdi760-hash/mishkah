import React, { useEffect } from 'react'
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  GitBranch,
  Scale,
  ShieldCheck,
  X,
} from 'lucide-react'

interface NetworkMethodologyModalProps {
  open: boolean
  totalHadiths: number
  totalNarrators: number
  totalPaths: number
  onClose: () => void
}

export const NetworkMethodologyModal: React.FC<NetworkMethodologyModalProps> = ({
  open,
  totalHadiths,
  totalNarrators,
  totalPaths,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[95] bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="methodology-modal-title"
    >
      <div
        className="w-full max-w-2xl max-h-[88dvh] overflow-y-auto rounded-3xl p-5 sm:p-6 space-y-5 text-slate-100 animate-slide-up"
        style={{
          backgroundColor: 'rgba(8, 13, 28, 0.96)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          border: '1px solid rgba(242, 201, 76, 0.28)',
          boxShadow: '0 30px 80px -20px rgba(0, 0, 0, 0.92)',
        }}
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/10">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#F7DC88]">
              <Scale className="w-3.5 h-3.5" />
              <span>الأمانة العلمية والتوثيق</span>
            </div>
            <h2
              id="methodology-modal-title"
              className="font-reading text-xl sm:text-2xl font-bold text-white"
            >
              المنهجية والمصادر
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 text-slate-400 hover:text-white cursor-pointer shrink-0"
            aria-label="إغلاق النافذة"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4 text-xs sm:text-[13px] leading-[1.9] text-slate-300">
          {/* Compact numeric summary */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl p-3 bg-white/[0.04] border border-white/[0.08]">
              <div className="text-base sm:text-lg font-bold text-[#F7DC88] tabular-nums">
                {totalHadiths.toLocaleString('en-US')}
              </div>
              <div className="text-[10.5px] text-slate-400">مروية مسندة</div>
            </div>
            <div className="rounded-2xl p-3 bg-white/[0.04] border border-white/[0.08]">
              <div className="text-base sm:text-lg font-bold text-[#6EE7B7] tabular-nums">
                {totalNarrators.toLocaleString('en-US')}
              </div>
              <div className="text-[10.5px] text-slate-400">راوٍ مفهرس</div>
            </div>
            <div className="rounded-2xl p-3 bg-white/[0.04] border border-white/[0.08]">
              <div className="text-base sm:text-lg font-bold text-[#7DD3FC] tabular-nums">
                {totalPaths.toLocaleString('en-US')}
              </div>
              <div className="text-[10.5px] text-slate-400">رابط إسناد مستخرج</div>
            </div>
          </div>

          {/* 1. Sources */}
          <section className="rounded-2xl p-4 bg-white/[0.03] border border-white/[0.08] space-y-1.5">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#F2C94C] shrink-0" />
              <span>أولاً: مصدر البيانات (الكتب التسعة)</span>
            </h3>
            <p>
              تعتمد «شبكة الأحاديث والرواة» ومستكشف الكتب على نصوص دواوين الكتب التسعة المسندة:
              <strong className="text-slate-100">
                {' '}صحيح البخاري، وصحيح مسلم، وسنن أبي داود، وجامع الترمذي، وسنن النسائي (المجتبى)، وسنن ابن ماجه، وموطأ مالك، ومسند الإمام أحمد، وسنن الدارمي
              </strong>
              . وتُعرض الأسانيد والمتون كما وردت في أصول النسخ الرقمية.
            </p>
            <p className="text-[11.5px] text-slate-400 pt-1">
              ملاحظة توثيقية: النسخة المحلية المفهرسة من مسند الإمام أحمد تحتوي حالياً على <strong className="text-slate-200">1,374 حديثاً</strong> (مقتطف أولي وليس كامل المسند)، كما أن موطأ مالك يضم <strong className="text-slate-200">1,860 نصاً عربياً</strong> مفهرساً من أصل ملف المصدر.
            </p>
          </section>

          {/* 2. Extraction Mechanism */}
          <section className="rounded-2xl p-4 bg-white/[0.03] border border-white/[0.08] space-y-1.5">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-[#38BDF8] shrink-0" />
              <span>ثانياً: آلية استخراج الروابط بين الرواة</span>
            </h3>
            <p>
              تُستخلص مسارات الرواية وأعداد المرويات برمجياً عبر فحص صدور الأسانيد العربية بعد تطبيع الحروف وتجريد التشكيل، ثم مطابقة أسماء الرواة وفق معجم مضبوط لتجنب التداخل بين الأسماء والكُنى المتشابهة، وبناء الروابط من الشيخ إلى التلميذ انتهاءً بالصحابي وبوابات الكتب التسعة.
            </p>
            <p className="text-[11.5px] text-slate-400 pt-1">
              ونظراً لطبيعة الاستخراج الآلي في بعض الكُنى المشتركة أو الأسانيد المختصرة (مثل التحويل بـ «ح» أو إهمال اسم الأب)، فإن هذه الأرقام والمسارات أداةُ استكشافٍ بصريةٍ ومعرفيةٍ ولا تُغني عن كتب التراجم والأطراف والتحف المحققة.
            </p>
          </section>

          {/* 3. Sahihayn vs Sunan */}
          <section className="rounded-2xl p-4 bg-white/[0.03] border border-white/[0.08] space-y-2.5">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#34D399] shrink-0" />
              <span>ثالثاً: الفرق المنهجي بين الصحيحين والسنن والمسانيد</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-xl p-3 bg-[#34D399]/10 border border-[#34D399]/25 space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6EE7B7]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>الصحيحان (البخاري ومسلم)</span>
                </div>
                <p className="text-[11.5px] leading-relaxed text-slate-300">
                  اشترط الإمامان البخاري ومسلم الصحة في أصول كتابيهما، وتلقتهما الأمة بالقبول؛ لذا تُميَّز مروياتهما حصراً بشارة{' '}
                  <strong className="text-[#6EE7B7]">«من الصحيحين · صحيح»</strong>.
                </p>
              </div>
              <div className="rounded-xl p-3 bg-slate-500/10 border border-slate-400/25 space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-200">
                  <AlertCircle className="w-3.5 h-3.5 text-[#FDBA74]" />
                  <span>السنن والمسانيد والموطأ (7 كتب)</span>
                </div>
                <p className="text-[11.5px] leading-relaxed text-slate-300">
                  أبو داود والترمذي والنسائي وابن ماجه وموطأ مالك ومسند أحمد وسنن الدارمي تجمع بين الصحيح والحسن والضعيف. يُعرض حكم الإمام المصنِّف أو المحدِّث إن وجد صريحاً وموثّقاً ومُنسَباً إليه، وإلا عُرضت حصراً بشارة{' '}
                  <strong className="text-slate-100">«حديث مُسند — يُراجع حكمه»</strong> دون الجزم بالصحة.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
