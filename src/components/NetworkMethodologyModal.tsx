import React, { useEffect, useState } from 'react'
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  GitBranch,
  MessageSquarePlus,
  Scale,
  ShieldCheck,
  X,
} from 'lucide-react'
import {
  buildCorrectionIssueUrl,
  type CorrectionContextPayload,
} from '../utils/hadithScholarship'

interface NetworkMethodologyModalProps {
  open: boolean
  initialTab?: 'methodology' | 'correction'
  correctionContext?: CorrectionContextPayload | null
  totalHadiths: number
  totalNarrators: number
  totalPaths: number
  onClose: () => void
  onNotify?: (message: string, tone?: 'success' | 'info' | 'error') => void
}

const CORRECTION_CATEGORIES = [
  'تصحيح نسبة حديث أو رقم باب',
  'ملاحظة على حكم حديث من السنن',
  'تصحيح رابط إسناد أو تمييز راوٍ متشابه',
  'تعديل ترجمة راوٍ أو سنة وفاة',
  'خطأ إملائي أو طباعي في المتن',
]

export const NetworkMethodologyModal: React.FC<NetworkMethodologyModalProps> = ({
  open,
  initialTab = 'methodology',
  correctionContext = null,
  totalHadiths,
  totalNarrators,
  totalPaths,
  onClose,
  onNotify,
}) => {
  const [tab, setTab] = useState<'methodology' | 'correction'>(initialTab)
  const [category, setCategory] = useState(CORRECTION_CATEGORIES[0])
  const [note, setNote] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!open) return
    setTab(initialTab)
    setCopied(false)
    if (correctionContext?.kind === 'narrator') {
      setCategory(CORRECTION_CATEGORIES[2])
    } else if (correctionContext?.kind === 'hadith') {
      setCategory(CORRECTION_CATEGORIES[1])
    }
  }, [open, initialTab, correctionContext])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const issueUrl = buildCorrectionIssueUrl(correctionContext, category, note)

  const handleCopyReport = () => {
    const lines = [
      `اقتراح تصحيح علمي — منصة مِشكاة`,
      `النوع: ${category}`,
      ...(correctionContext?.reference ? [`المرجع: ${correctionContext.reference}`] : []),
      ...(correctionContext?.title ? [`العنوان: ${correctionContext.title}`] : []),
      ...(correctionContext?.excerpt ? [`المقتطف: ${correctionContext.excerpt.slice(0, 280)}`] : []),
      `التفاصيل: ${note.trim() || '—'}`,
    ]
    void navigator.clipboard.writeText(lines.join('\n')).then(() => {
      setCopied(true)
      onNotify?.('نُسخ نص البلاغ العلمي للحافظة — يمكنك إرساله للمراجعة', 'success')
      window.setTimeout(() => setCopied(false), 1800)
    })
  }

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
              {tab === 'methodology' ? 'المنهجية والمصادر' : 'اقتراح تصحيح علمي'}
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

        {/* Mode Tabs */}
        <div className="inline-flex items-center p-1 rounded-2xl bg-white/[0.05] border border-white/10">
          <button
            type="button"
            onClick={() => setTab('methodology')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all"
            style={{
              backgroundColor: tab === 'methodology' ? 'rgba(212, 175, 55, 0.22)' : 'transparent',
              color: tab === 'methodology' ? '#F7DC88' : '#94A3B8',
            }}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>المنهجية والمصادر</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('correction')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all"
            style={{
              backgroundColor: tab === 'correction' ? 'rgba(52, 211, 153, 0.18)' : 'transparent',
              color: tab === 'correction' ? '#6EE7B7' : '#94A3B8',
            }}
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>اقتراح تصحيح</span>
          </button>
        </div>

        {tab === 'methodology' ? (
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
                <span>أولاً: مصدر البيانات (الكتب الستة)</span>
              </h3>
              <p>
                تعتمد «شبكة الأحاديث والرواة» ومستكشف الكتب على نصوص دواوين الكتب الستة المسندة من قواعد بيانات حديثية مفتوحة:
                <strong className="text-slate-100"> صحيح البخاري، وصحيح مسلم، وسنن أبي داود، وجامع الترمذي، وسنن النسائي (المجتبى)، وسنن ابن ماجه</strong>.
                وتُعرض الأسانيد والمتون كما وردت في أصول النسخ الرقمية، مع قابلية التوسعة والتدقيق المستمرين.
              </p>
            </section>

            {/* 2. Extraction Mechanism */}
            <section className="rounded-2xl p-4 bg-white/[0.03] border border-white/[0.08] space-y-1.5">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <span>ثانياً: آلية استخراج الروابط بين الرواة</span>
              </h3>
              <p>
                تُستخلص مسارات الرواية وأعداد المرويات برمجياً عبر فحص صدور الأسانيد العربية بعد تطبيع الحروف وتجريد التشكيل، ثم مطابقة أسماء الرواة وفق معجم مضبوط لتجنب التداخل بين الأسماء والكُنى المتشابهة، وبناء الروابط من الشيخ إلى التلميذ انتهاءً بالصحابي وبوابات الكتب الستة.
              </p>
              <p className="text-[11.5px] text-slate-400 pt-1">
                ونظراً لطبيعة الاستخراج الآلي في بعض الكُنى المشتركة أو الأسانيد المختصرة (مثل التحويل بـ «ح» أو إهمال اسم الأب)، فإن هذه الأرقام والمسارات أداةُ استكشافٍ بصريةٍ ومعرفيةٍ ولا تُغني عن كتب التراجم والأطراف والتحف المحققة.
              </p>
            </section>

            {/* 3. Sahihayn vs Sunan */}
            <section className="rounded-2xl p-4 bg-white/[0.03] border border-white/[0.08] space-y-2.5">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#34D399] shrink-0" />
                <span>ثالثاً: الفرق المنهجي بين الصحيحين والسنن الأربعة</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-xl p-3 bg-[#34D399]/10 border border-[#34D399]/25 space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6EE7B7]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>الصحيحان (البخاري ومسلم)</span>
                  </div>
                  <p className="text-[11.5px] leading-relaxed text-slate-300">
                    اشترط الإمامان البخاري ومسلم الصحة في أصول كتابيهما، وتلقتهما الأمة بالقبول؛ لذا تُميَّز مروياتهما بشارة{' '}
                    <strong className="text-[#6EE7B7]">«من الصحيحين · صحيح»</strong>.
                  </p>
                </div>
                <div className="rounded-xl p-3 bg-slate-500/10 border border-slate-400/25 space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-200">
                    <AlertCircle className="w-3.5 h-3.5 text-[#FDBA74]" />
                    <span>السنن الأربعة</span>
                  </div>
                  <p className="text-[11.5px] leading-relaxed text-slate-300">
                    أبو داود والترمذي والنسائي وابن ماجه تجمع بين الصحيح والحسن والضعيف. يُعرض حكم الإمام المصنِّف أو المحدِّث إن وجد منسوباً إليه، وإلا عُرضت بشارة{' '}
                    <strong className="text-slate-100">«حديث مُسند — يُراجع حكمه»</strong> دون الجزم بالصحة.
                  </p>
                </div>
              </div>
            </section>

            {/* 4. Call for Human Verification */}
            <section className="rounded-2xl p-4 bg-[#D4AF37]/10 border border-[#D4AF37]/28 space-y-2.5">
              <h3 className="text-sm font-bold text-[#F7DC88] flex items-center gap-2">
                <MessageSquarePlus className="w-4 h-4 shrink-0" />
                <span>دعوة لطلبة العلم للمشاركة في التدقيق البشري</span>
              </h3>
              <p className="text-[12px] text-slate-200">
                لا يزال هذا المشروع في تطوير وتدقيق مستمرَّين. إذا لاحظتَ اشتباهاً في نسبة رابط بين راويين، أو خطأً في رقم حديث أو باب، أو إضافة حكم تخريجي موثّق لحديث في السنن، نرحّب بمساهمتك الكريمة عبر زر <strong className="text-white">«اقتراح تصحيح»</strong> لنراجعه ونحدّثه بإذن الله.
              </p>
              <button
                type="button"
                onClick={() => setTab('correction')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all hover:brightness-110"
                style={{
                  backgroundColor: 'rgba(52, 211, 153, 0.2)',
                  color: '#6EE7B7',
                  border: '1px solid rgba(52, 211, 153, 0.38)',
                }}
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span>اقتراح تصحيح الآن</span>
              </button>
            </section>
          </div>
        ) : (
          <div className="space-y-4 text-xs sm:text-[13px]">
            <p className="text-slate-300 leading-relaxed">
              جزاك الله خيراً على مساهمتك في حفظ الدقة الحديثية. اكتب ملاحظتك مع ذكر المصدر المعتمد (إن تيسّر)، ثم انسخ البلاغ أو افتحه مباشرة في قائمة المراجعة.
            </p>

            {correctionContext && (
              <div className="rounded-2xl p-3.5 bg-white/[0.04] border border-white/10 space-y-1">
                <div className="text-[10.5px] font-bold text-[#F7DC88]">الموضع المحدد للبلاغ:</div>
                <div className="text-xs font-semibold text-white">{correctionContext.title}</div>
                {correctionContext.reference && (
                  <div className="text-[11px] text-slate-400">{correctionContext.reference}</div>
                )}
                {correctionContext.excerpt && (
                  <p className="text-[11.5px] text-slate-300 line-clamp-2 pt-1 font-reading leading-relaxed">
                    «{correctionContext.excerpt}»
                  </p>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-[11.5px] font-bold text-slate-200">نوع الملاحظة العلمية</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-10 rounded-xl px-3 text-xs outline-none cursor-pointer bg-[#0B1224] text-slate-100 border border-white/15"
              >
                {CORRECTION_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11.5px] font-bold text-slate-200">
                تفاصيل التصحيح المقترح والمصدر (كتاب التخريج أو التراجم)
              </label>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={4}
                placeholder="مثال: الراوي المقصود هنا هو سفيان بن عيينة لا الثوري، أو حكم الحديث في التخريج كذا مع ذكر المصدر..."
                className="w-full rounded-xl p-3 text-xs leading-relaxed outline-none bg-[#0B1224] text-slate-100 border border-white/15 placeholder:text-slate-500 resize-y"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={issueUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold transition-all hover:brightness-110"
                style={{
                  backgroundColor: 'rgba(212, 175, 55, 0.22)',
                  color: '#F7DC88',
                  border: '1px solid rgba(242, 201, 76, 0.45)',
                }}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>إرسال للمراجعة (GitHub)</span>
              </a>
              <button
                type="button"
                onClick={handleCopyReport}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer bg-white/[0.08] text-slate-100 hover:bg-white/[0.14] border border-white/10"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'نُسخ البلاغ' : 'نسخ نص البلاغ'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
