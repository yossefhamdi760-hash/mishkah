import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Bot,
  Check,
  Copy,
  KeyRound,
  Loader2,
  Send,
  Settings2,
  Share2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import type { AiChatMessage, AiLaunchPayload, NavigationIntent } from '../types'
import { askMishkahAi, getStoredGeminiKey, setStoredGeminiKey } from '../utils/aiAssistant'

interface AiAssistantProps {
  messages: AiChatMessage[]
  onMessagesChange: React.Dispatch<React.SetStateAction<AiChatMessage[]>>
  launchPayload?: AiLaunchPayload | null
  onClearLaunchPayload?: () => void
  onNavigateIntent?: (intent: NavigationIntent) => void
  asDrawer?: boolean
  open?: boolean
  onClose?: () => void
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void
}

const QUICK_PROMPTS: Array<{
  id: 'explain' | 'benefits' | 'post'
  label: string
  template: (ctx: string) => string
}> = [
  {
    id: 'explain',
    label: 'اشرح غريب ألفاظ هذا الحديث أو النص',
    template: (ctx) =>
      ctx
        ? `اشرح غريب ألفاظ ومعاني هذا النص بأسلوب هادئ وواضح:\n«${ctx}»`
        : 'اشرح غريب ألفاظ هذا النص: «الطُّهُورُ شَطْرُ الْإِيمَانِ»',
  },
  {
    id: 'benefits',
    label: 'استخرج 3 فوائد عملية لحياتنا اليومية',
    template: (ctx) =>
      ctx
        ? `استخرج 3 فوائد عملية ومباشرة لحياتنا اليومية من هذا النص:\n«${ctx}»`
        : 'استخرج 3 فوائد عملية لحياتنا اليومية من مداومة القراءة العميقة وصيام النوافل.',
  },
  {
    id: 'post',
    label: 'صُغ منشوراً قصيراً وموثّقاً وجاهزاً للنشر على إكس وفيسبوك',
    template: (ctx) =>
      ctx
        ? `صُغ منشوراً قصيراً وموثّقاً وجاهزاً للنشر على إكس وفيسبوك استناداً إلى:\n«${ctx}»`
        : 'صُغ منشوراً قصيراً وموثّقاً وجاهزاً للنشر على إكس وفيسبوك للتذكير بصيام الأيام البيض.',
  },
]

function renderSimpleMarkdown(md: string): React.ReactNode {
  const lines = md.split('\n')
  return lines.map((line, i) => {
    const trimmed = line.trim()
    if (!trimmed) return <div key={i} className="h-2" />
    if (trimmed === '---') {
      return <hr key={i} className="my-2 border-0 h-px" style={{ backgroundColor: 'var(--border-subtle)' }} />
    }
    if (trimmed.startsWith('### ')) {
      return (
        <h4 key={i} className="font-semibold text-[13.5px] mt-1 mb-1" style={{ color: 'var(--accent-primary-text)' }}>
          {formatInline(trimmed.slice(4))}
        </h4>
      )
    }
    if (trimmed.startsWith('> ')) {
      return (
        <blockquote
          key={i}
          className="pr-3 py-1 my-1 text-xs rounded-l-lg opacity-90"
          style={{ borderRight: '2px solid var(--accent-primary)', backgroundColor: 'var(--accent-primary-soft)' }}
        >
          {formatInline(trimmed.slice(2))}
        </blockquote>
      )
    }
    if (/^([-*]|\d+\.)\s+/.test(trimmed)) {
      const cleaned = trimmed.replace(/^([-*]|\d+\.)\s+/, '')
      return (
        <div key={i} className="flex items-start gap-2 my-1">
          <span className="w-1.5 h-1.5 rounded-full mt-2 shrink-0" style={{ backgroundColor: 'var(--accent-primary)' }} />
          <span className="flex-1">{formatInline(cleaned)}</span>
        </div>
      )
    }
    return <p key={i} className="my-0.5 leading-relaxed">{formatInline(trimmed)}</p>
  })
}

function formatInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g)
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx} className="font-semibold" style={{ color: 'var(--text-primary)' }}>{part.slice(2, -2)}</strong>
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={idx} className="italic opacity-90">{part.slice(1, -1)}</em>
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>
  })
}

export const AiAssistantView: React.FC<AiAssistantProps> = ({
  messages,
  onMessagesChange,
  launchPayload,
  onClearLaunchPayload,
  onNavigateIntent,
  asDrawer = false,
  open = true,
  onClose,
  onNotify,
}) => {
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [apiSettingsOpen, setApiSettingsOpen] = useState(false)
  const [apiKeyDraft, setApiKeyDraft] = useState(() => getStoredGeminiKey())
  const [hasLiveKey, setHasLiveKey] = useState(() => Boolean(getStoredGeminiKey()))
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [activeContext, setActiveContext] = useState<{ text: string; title?: string } | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const lastLaunchRef = useRef<string>('')

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, sending])

  const sendMessage = async (promptText: string) => {
    const trimmed = promptText.trim()
    if (!trimmed || sending) return

    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: Date.now(),
    }

    onMessagesChange((prev) => [...prev, userMsg])
    setInput('')
    setSending(true)

    try {
      const reply = await askMishkahAi(trimmed, messages)
      const assistantMsg: AiChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: reply.text,
        timestamp: Date.now(),
        isDemo: reply.isDemo,
        actions: reply.actions,
      }
      onMessagesChange((prev) => [...prev, assistantMsg])
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر إتمام الطلب', 'error')
      onMessagesChange((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          content: `تعذر الاتصال الآن: ${err instanceof Error ? err.message : 'خطأ غير متوقع'}. يمكنك إزالة المفتاح للعودة إلى الوضع التجريبي أو التحقق منه في الإعدادات.`,
          timestamp: Date.now(),
        },
      ])
    } finally {
      setSending(false)
    }
  }

  // Handle deep-linked context launched from Reader / Lunar Map / Verify Observatory
  useEffect(() => {
    if (!launchPayload || !open) return
    const sig = `${launchPayload.contextTitle || ''}-${launchPayload.contextText.slice(0, 60)}-${launchPayload.autoPrompt || ''}`
    if (lastLaunchRef.current === sig) return
    lastLaunchRef.current = sig
    setActiveContext({ text: launchPayload.contextText, title: launchPayload.contextTitle })
    if (launchPayload.autoPrompt) {
      const qp = QUICK_PROMPTS.find((q) => q.id === launchPayload.autoPrompt)
      if (qp) {
        void sendMessage(qp.template(launchPayload.contextText))
      }
    }
    onClearLaunchPayload?.()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launchPayload, open])

  const handleSaveApiKey = () => {
    setStoredGeminiKey(apiKeyDraft)
    const connected = Boolean(apiKeyDraft.trim())
    setHasLiveKey(connected)
    setApiSettingsOpen(false)
    onNotify(connected ? 'تم حفظ مفتاح Gemini API محلياً — الوضع الحي مفعّل' : 'تم مسح المفتاح والعودة للوضع التجريبي', 'success')
  }

  const handleCopyReply = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      onNotify('نُسخ الرد إلى الحافظة', 'success')
      window.setTimeout(() => setCopiedId(null), 1600)
    } catch {
      onNotify('تعذر النسخ', 'error')
    }
  }

  const chatPanel = (
    <div className={`flex flex-col ${asDrawer ? 'h-full' : 'h-[calc(100dvh-13rem)] md:h-[calc(100dvh-5.5rem)] min-h-[540px] surface-card rounded-[26px] overflow-hidden'}`}>
      {/* Top Bar */}
      <div
        className="px-5 py-4 flex items-center justify-between gap-3 border-b shrink-0"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{
              background: 'linear-gradient(145deg, var(--accent-primary-soft), var(--accent-secondary-soft))',
              border: '1px solid var(--border-strong)',
              color: 'var(--accent-primary-text)',
            }}
          >
            <Bot className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h2 className="font-reading text-xl font-bold leading-none truncate" style={{ color: 'var(--text-primary)' }}>
              المُعين الذكي
            </h2>
            <div className="flex items-center gap-1.5 mt-1 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: hasLiveKey ? '#3B9B7E' : '#D4AF37' }}
              />
              <span>{hasLiveKey ? 'متصل بـ Gemini API' : 'الوضع التجريبي الذكي'}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setApiSettingsOpen((v) => !v)}
            title="إعدادات مفتاح Gemini API"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium cursor-pointer transition-all hover:brightness-110"
            style={{
              backgroundColor: apiSettingsOpen ? 'var(--accent-primary-soft)' : 'var(--bg-elevated-2)',
              color: apiSettingsOpen ? 'var(--accent-primary-text)' : 'var(--text-secondary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">API</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onMessagesChange([])
                setActiveContext(null)
              }}
              title="بدء محادثة جديدة"
              className="p-2 rounded-xl cursor-pointer hover:bg-white/5"
              style={{ color: 'var(--text-muted)' }}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}

          {asDrawer && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl cursor-pointer hover:brightness-110"
              style={{
                backgroundColor: 'var(--bg-elevated-2)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Inline API Key Configuration Drawer */}
      {apiSettingsOpen && (
        <div
          className="px-5 py-4 space-y-3 border-b animate-fade-in-up shrink-0"
          style={{ backgroundColor: 'var(--bg-sunken)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
            <KeyRound className="w-4 h-4" style={{ color: 'var(--accent-primary-text)' }} />
            <span>ربط مفتاح Gemini API الشخصي</span>
          </div>
          <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            يُحفظ المفتاح داخل متصفحك فقط (`localStorage`) ولا يُرسل إلى أي خادم وسيط. عند تركه فارغاً يعمل الوضع التجريبي الذكي تلقائياً.
          </p>
          <div className="flex gap-2">
            <input
              type="password"
              value={apiKeyDraft}
              onChange={(e) => setApiKeyDraft(e.target.value)}
              placeholder="AIzaSy..."
              dir="ltr"
              className="flex-1 px-3 py-2 rounded-xl text-xs outline-none font-mono"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-strong)',
              }}
            />
            <button
              type="button"
              onClick={handleSaveApiKey}
              className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
            >
              حفظ
            </button>
          </div>
        </div>
      )}

      {/* Active Context Banner */}
      {activeContext && (
        <div
          className="px-5 py-2.5 flex items-center justify-between gap-2 text-[11px] border-b shrink-0"
          style={{
            backgroundColor: 'var(--accent-primary-soft)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          <span className="truncate">
            <strong style={{ color: 'var(--accent-primary-text)' }}>السياق المرفق:</strong>{' '}
            {activeContext.title || activeContext.text.slice(0, 70)}
          </span>
          <button
            type="button"
            onClick={() => setActiveContext(null)}
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            aria-label="إزالة السياق"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-3 py-8 space-y-5">
            <span
              className="w-16 h-16 rounded-2xl flex items-center justify-center"
              style={{
                background: 'linear-gradient(145deg, var(--accent-primary-soft), var(--accent-secondary-soft))',
                border: '1px solid var(--border-strong)',
                color: 'var(--accent-primary-text)',
              }}
            >
              <Sparkles className="w-7 h-7" />
            </span>
            <div className="space-y-1.5 max-w-md">
              <h3 className="font-reading text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
                كيف أُعينك في القراءة والنشر اليوم؟
              </h3>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                اشرح غريب الألفاظ، استخرج الفوائد العملية، أو صُغ منشورات هادئة وموثّقة جاهزة للنشر بنقرة واحدة.
              </p>
            </div>
            <div className="w-full max-w-md space-y-2">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp.id}
                  type="button"
                  onClick={() => void sendMessage(qp.template(activeContext?.text || ''))}
                  className="w-full text-right px-4 py-3 rounded-2xl text-xs font-medium transition-all cursor-pointer hover:-translate-y-0.5 flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: 'var(--bg-sunken)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <span>{qp.label}</span>
                  <Share2 className="w-3.5 h-3.5 opacity-60 shrink-0" style={{ color: 'var(--accent-primary-text)' }} />
                </button>
              ))}
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
                {[
                  'خذني لسورة الكهف',
                  'أريد أذكار المساء',
                  'أرني سند حديث إنما الأعمال بالنيات',
                  'افتح استوديو البطاقات',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => void sendMessage(sample)}
                    className="px-2.5 py-1 rounded-full text-[10.5px] font-medium cursor-pointer transition-all hover:brightness-110"
                    style={{
                      backgroundColor: 'var(--accent-primary-soft)',
                      color: 'var(--accent-primary-text)',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user'
            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? 'justify-start' : 'justify-end'} animate-fade-in-up`}
              >
                <div
                  className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-xs sm:text-[13.5px] leading-relaxed ${
                    isUser ? 'rounded-tr-md' : 'rounded-tl-md'
                  }`}
                  style={
                    isUser
                      ? {
                          backgroundColor: 'var(--accent-primary-soft)',
                          color: 'var(--text-primary)',
                          border: '1px solid var(--border-strong)',
                        }
                      : {
                          backgroundColor: 'var(--bg-sunken)',
                          color: 'var(--text-secondary)',
                          border: '1px solid var(--border-subtle)',
                        }
                  }
                >
                  {isUser ? (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <>
                      <div className="space-y-1">{renderSimpleMarkdown(msg.content)}</div>
                      {msg.actions && msg.actions.length > 0 && onNavigateIntent && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {msg.actions.map((act) => (
                            <button
                              key={act.id}
                              type="button"
                              onClick={() => {
                                onNavigateIntent(act.intent)
                                if (asDrawer && onClose) onClose()
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer transition-all hover:brightness-110"
                              style={{
                                backgroundColor: 'var(--accent-primary)',
                                color: 'var(--accent-primary-ink)',
                              }}
                            >
                              <span>{act.label}</span>
                              <ArrowLeft className="w-3 h-3" />
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="mt-2.5 pt-2 border-t flex items-center justify-between gap-2 text-[10px]" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                        <span>{msg.isDemo ? 'الوضع التجريبي الذكي' : 'Gemini API'}</span>
                        <button
                          type="button"
                          onClick={() => void handleCopyReply(msg.id, msg.content)}
                          className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          {copiedId === msg.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedId === msg.id ? 'نُسخ' : 'نسخ'}</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )
          })
        )}

        {sending && (
          <div className="flex justify-end">
            <div
              className="px-4 py-3 rounded-2xl text-xs inline-flex items-center gap-2"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--text-muted)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: 'var(--accent-primary-text)' }} />
              <span>جارٍ الصياغة والتأمل...</span>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Quick Prompt Chips (when conversation already active) */}
      {messages.length > 0 && (
        <div className="px-4 pt-2 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {QUICK_PROMPTS.map((qp) => (
            <button
              key={qp.id}
              type="button"
              onClick={() => void sendMessage(qp.template(activeContext?.text || ''))}
              className="px-3 py-1.5 rounded-full text-[10.5px] font-medium whitespace-nowrap cursor-pointer hover:brightness-110 transition-all"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {qp.label.slice(0, 26)}...
            </button>
          ))}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void sendMessage(input)
        }}
        className="p-3.5 sm:p-4 border-t shrink-0"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div
          className="flex items-end gap-2 p-2 rounded-2xl"
          style={{
            backgroundColor: 'var(--bg-sunken)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void sendMessage(input)
              }
            }}
            rows={1}
            placeholder="اكتب سؤالك أو الصق نصاً لشرحه وصياغته..."
            className="flex-1 bg-transparent px-2.5 py-1.5 text-xs sm:text-sm outline-none resize-none max-h-28"
            style={{ color: 'var(--text-primary)' }}
          />
          <button
            type="submit"
            disabled={!input.trim() || sending}
            className="p-2.5 rounded-xl transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-ink)',
            }}
            aria-label="إرسال"
          >
            <Send className="w-4 h-4 -scale-x-100" />
          </button>
        </div>
      </form>
    </div>
  )

  if (!asDrawer) {
    return <div className="pb-nav-safe md:pb-6 animate-fade-in-up">{chatPanel}</div>
  }

  return (
    <div
      className={`fixed inset-0 z-[108] mishkah-backdrop ${
        open
          ? 'bg-black/68 opacity-100 pointer-events-auto'
          : 'bg-black/0 opacity-0 pointer-events-none'
      }`}
      onClick={onClose}
      aria-hidden={!open}
    >
      <aside
        className={`fixed top-0 left-0 bottom-0 w-full max-w-md surface-card mishkah-drawer-rtl ${
          open ? 'translate-x-0 opacity-100' : '-translate-x-full opacity-0'
        }`}
        style={{
          borderRight: '1px solid var(--border-subtle)',
          boxShadow: 'var(--shadow-float)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {chatPanel}
      </aside>
    </div>
  )
}
