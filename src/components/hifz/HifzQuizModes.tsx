import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  CheckCircle2,
  Lightbulb,
  RotateCcw,
  Undo2,
  XCircle,
} from 'lucide-react'
import { toArabicDigits } from '../../services/quranApi'
import {
  BASMALA_UTHMANI,
  generateArrangeAyahQuestions,
  generateCompleteAyahQuestions,
  generateMissingWordQuestions,
  shouldShowStaticBasmalaHeader,
  type ArrangeChunk,
} from '../../utils/hifzEngine'
import type { CachedSurah, HifzModeId } from '../../types'

export interface MushafThemeStyle {
  bg: string
  ink: string
  border: string
  accent: string
  isDark: boolean
}

export interface SessionResult {
  correct: number
  total: number
  hintsUsed?: number
}

export interface HifzAttemptPayload {
  ayahNumber: number
  mode: HifzModeId
  correct: boolean
  responseMs: number
  hintsUsed: number
}

interface CommonQuizProps {
  surah: CachedSurah
  fromAyah: number
  toAyah: number
  roundSeed: number
  mushafTheme: MushafThemeStyle
  baseFontSize: number
  onProgress: (done: number, total: number, correctSoFar: number) => void
  onAttempt?: (attempt: HifzAttemptPayload) => void
  onComplete: (result: SessionResult) => void
  extraAyahPool?: string[]
  extraWordPool?: string[]
}

/* =========================================================
   Mode 1: «أكمل الآية»
   ========================================================= */

export const CompleteAyahSession: React.FC<CommonQuizProps> = ({
  surah,
  fromAyah,
  toAyah,
  roundSeed,
  mushafTheme,
  baseFontSize,
  onProgress,
  onAttempt,
  onComplete,
  extraAyahPool = [],
}) => {
  const questions = useMemo(
    () => generateCompleteAyahQuestions(surah, fromAyah, toAyah, roundSeed, extraAyahPool),
    [surah, fromAyah, toAyah, roundSeed, extraAyahPool]
  )

  const [idx, setIdx] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [correctCount, setCorrectCount] = useState(0)
  const [shakeId, setShakeId] = useState<string | null>(null)
  const questionStartRef = useRef(0)

  useEffect(() => {
    questionStartRef.current = Date.now()
  }, [idx, roundSeed])

  const current = questions[idx]

  if (questions.length === 0) {
    return (
      <div className="surface-card rounded-[24px] p-8 text-center space-y-2">
        <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
          لا تتوفر أسئلة كافية لهذا النطاق. جرّب توسيع نطاق الآيات.
        </p>
      </div>
    )
  }

  if (!current) return null

  const answered = selectedId !== null
  const isCorrect = answered && selectedId === current.correctOptionId

  const handleSelect = (optionId: string) => {
    if (answered) return
    setSelectedId(optionId)
    const ok = optionId === current.correctOptionId
    onAttempt?.({
      ayahNumber: current.ayahNumber,
      mode: 'complete',
      correct: ok,
      responseMs: Date.now() - questionStartRef.current,
      hintsUsed: 0,
    })
    const nextCorrect = correctCount + (ok ? 1 : 0)
    if (ok) {
      setCorrectCount(nextCorrect)
    } else {
      setShakeId(optionId)
      window.setTimeout(() => setShakeId(null), 420)
    }
    onProgress(idx + 1, questions.length, nextCorrect)
  }

  const handleNext = () => {
    if (idx + 1 >= questions.length) {
      onComplete({ correct: correctCount, total: questions.length })
      return
    }
    setIdx((i) => i + 1)
    setSelectedId(null)
    questionStartRef.current = Date.now()
  }

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div
        className="rounded-[26px] p-5 sm:p-8 space-y-5"
        style={{
          background: mushafTheme.bg,
          border: `1.5px solid ${mushafTheme.border}`,
          boxShadow: '0 20px 44px -24px rgba(0,0,0,0.45)',
        }}
      >
        {shouldShowStaticBasmalaHeader(surah.surahNumber) && idx === 0 && fromAyah === 1 && (
          <p className="text-center font-quran text-xl sm:text-2xl pb-1" style={{ color: mushafTheme.accent }}>
            {BASMALA_UTHMANI}
          </p>
        )}

        <div className="flex items-center justify-between gap-2 text-xs font-bold" style={{ color: mushafTheme.accent }}>
          <span>{current.promptLabel}</span>
          <span className="tabular-nums px-2.5 py-0.5 rounded-full" style={{ backgroundColor: 'var(--bg-sunken)' }}>
            {toArabicDigits(idx + 1)} / {toArabicDigits(questions.length)}
          </span>
        </div>

        {/* Prompt Ayah */}
        <div
          className="rounded-2xl p-5 sm:p-6 text-center"
          style={{
            backgroundColor: mushafTheme.isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.035)',
            border: `1px solid ${mushafTheme.border}`,
          }}
        >
          <p
            className="font-quran leading-[2.2]"
            style={{ fontSize: `${Math.min(36, Math.max(22, baseFontSize))}px`, color: mushafTheme.ink }}
          >
            ﴿{current.promptText}﴾
          </p>
        </div>

        {/* 4 Smart Options */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {current.options.map((opt) => {
            const isPicked = selectedId === opt.id
            const isRight = opt.id === current.correctOptionId
            let bg = 'var(--bg-elevated)'
            let border = 'var(--border-subtle)'
            let ink = 'var(--text-primary)'

            if (answered) {
              if (isRight) {
                bg = 'rgba(229, 193, 88, 0.2)'
                border = '#E5C158'
                ink = '#FFF9EC'
              } else if (isPicked && !isRight) {
                bg = 'var(--badge-danger-bg)'
                border = 'var(--badge-danger-border)'
                ink = 'var(--badge-danger-ink)'
              } else {
                bg = 'var(--bg-sunken)'
                ink = 'var(--text-muted)'
              }
            }

            return (
              <button
                key={opt.id}
                type="button"
                disabled={answered}
                onClick={() => handleSelect(opt.id)}
                className={`rounded-2xl p-4 text-right transition-all duration-200 cursor-pointer disabled:cursor-default hover:brightness-110 ${
                  shakeId === opt.id ? 'animate-hifz-shake' : ''
                } ${answered && isRight ? 'animate-hifz-pop' : ''}`}
                style={{
                  backgroundColor: bg,
                  border: `1.5px solid ${border}`,
                  color: ink,
                  boxShadow: answered && isRight
                    ? '0 0 0 1px rgba(229, 193, 88, 0.45), 0 0 22px -6px rgba(229, 193, 88, 0.55)'
                    : 'none',
                }}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <span className="font-quran text-lg sm:text-xl leading-[2.0] flex-1">
                    {opt.text}
                  </span>
                  {answered && isRight && (
                    <CheckCircle2 className="w-5 h-5 shrink-0 mt-1" style={{ color: 'var(--accent-secondary)' }} />
                  )}
                  {answered && isPicked && !isRight && (
                    <XCircle className="w-5 h-5 shrink-0 mt-1" style={{ color: 'var(--badge-danger-ink)' }} />
                  )}
                </div>
              </button>
            )
          })}
        </div>

        {/* Feedback + Next Button */}
        {answered && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 animate-fade-in-up">
            <div className="text-xs font-bold flex items-center gap-2" style={{ color: isCorrect ? 'var(--accent-secondary)' : 'var(--badge-danger-ink)' }}>
              {isCorrect ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>إجابة صحيحة! أحسنت يا حافظ كتاب الله ✨</span>
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4" />
                  <span>ليست هذه — الإجابة الصحيحة مظلّلة بالأخضر</span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-all hover:brightness-110"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
            >
              <span>{idx + 1 >= questions.length ? 'عرض النتيجة' : 'السؤال التالي'}</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/* =========================================================
   Mode 2: «رتّب الآية»
   ========================================================= */

export const ArrangeAyahSession: React.FC<CommonQuizProps> = ({
  surah,
  fromAyah,
  toAyah,
  roundSeed,
  mushafTheme,
  baseFontSize,
  onProgress,
  onAttempt,
  onComplete,
}) => {
  const questions = useMemo(
    () => generateArrangeAyahQuestions(surah, fromAyah, toAyah, roundSeed),
    [surah, fromAyah, toAyah, roundSeed]
  )

  const [idx, setIdx] = useState(0)
  const [placed, setPlaced] = useState<ArrangeChunk[]>([])
  const [hadMistakeThisAyah, setHadMistakeThisAyah] = useState(false)
  const [ayahHintsUsed, setAyahHintsUsed] = useState(0)
  const [correctCount, setCorrectCount] = useState(0)
  const [hintsUsed, setHintsUsed] = useState(0)
  const [wrongChunkId, setWrongChunkId] = useState<string | null>(null)
  const [solved, setSolved] = useState(false)
  const questionStartRef = useRef(0)

  useEffect(() => {
    questionStartRef.current = Date.now()
  }, [idx, roundSeed])

  const current = questions[idx]

  if (questions.length === 0) {
    return (
      <div className="surface-card rounded-[24px] p-8 text-center">
        <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
          لا تتوفر آيات مناسبة للترتيب في هذا النطاق.
        </p>
      </div>
    )
  }

  if (!current) return null

  const placedIds = new Set(placed.map((c) => c.id))
  const remaining = current.shuffledChunks.filter((c) => !placedIds.has(c.id))

  const handleTapChunk = (chunk: ArrangeChunk) => {
    if (solved) return
    const expectedOrder = placed.length
    if (chunk.orderIndex === expectedOrder) {
      const nextPlaced = [...placed, chunk]
      setPlaced(nextPlaced)
      if (nextPlaced.length === current.correctChunks.length) {
        setSolved(true)
        const ok = !hadMistakeThisAyah
        const nextCorrect = correctCount + (ok ? 1 : 0)
        if (ok) setCorrectCount(nextCorrect)
        onAttempt?.({
          ayahNumber: current.ayahNumber,
          mode: 'arrange',
          correct: ok,
          responseMs: Date.now() - questionStartRef.current,
          hintsUsed: ayahHintsUsed,
        })
        onProgress(idx + 1, questions.length, nextCorrect)
      }
    } else {
      setHadMistakeThisAyah(true)
      setWrongChunkId(chunk.id)
      window.setTimeout(() => setWrongChunkId(null), 400)
    }
  }

  const handleUndo = () => {
    if (solved || placed.length === 0) return
    setPlaced((prev) => prev.slice(0, -1))
  }

  const handleHint = () => {
    if (solved) return
    const nextChunk = current.correctChunks[placed.length]
    if (!nextChunk) return
    const nextHintCount = ayahHintsUsed + 1
    setHintsUsed((h) => h + 1)
    setAyahHintsUsed(nextHintCount)
    setHadMistakeThisAyah(true)
    const nextPlaced = [...placed, nextChunk]
    setPlaced(nextPlaced)
    if (nextPlaced.length === current.correctChunks.length) {
      setSolved(true)
      onAttempt?.({
        ayahNumber: current.ayahNumber,
        mode: 'arrange',
        correct: false,
        responseMs: Date.now() - questionStartRef.current,
        hintsUsed: nextHintCount,
      })
      onProgress(idx + 1, questions.length, correctCount)
    }
  }

  const handleResetAyah = () => {
    setPlaced([])
    setSolved(false)
    setWrongChunkId(null)
  }

  const handleNext = () => {
    if (idx + 1 >= questions.length) {
      onComplete({ correct: correctCount, total: questions.length, hintsUsed })
      return
    }
    setIdx((i) => i + 1)
    setPlaced([])
    setSolved(false)
    setHadMistakeThisAyah(false)
    setAyahHintsUsed(0)
    setWrongChunkId(null)
    questionStartRef.current = Date.now()
  }

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div
        className="rounded-[26px] p-5 sm:p-8 space-y-5"
        style={{
          background: mushafTheme.bg,
          border: `1.5px solid ${mushafTheme.border}`,
          boxShadow: '0 20px 44px -24px rgba(0,0,0,0.45)',
        }}
      >
        {shouldShowStaticBasmalaHeader(surah.surahNumber) && idx === 0 && fromAyah === 1 && (
          <p className="text-center font-quran text-xl sm:text-2xl pb-1" style={{ color: mushafTheme.accent }}>
            {BASMALA_UTHMANI}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold" style={{ color: mushafTheme.accent }}>
          <span>
            رتّب الآية {toArabicDigits(current.ayahNumber)}
            {current.isPhraseChunked ? ' (مقاطع متوازنة)' : ' (كلمة بكلمة)'}
          </span>
          <span className="tabular-nums px-2.5 py-0.5 rounded-full" style={{ backgroundColor: 'var(--bg-sunken)' }}>
            {toArabicDigits(placed.length)} / {toArabicDigits(current.correctChunks.length)}
          </span>
        </div>

        {current.excerptNote && (
          <p className="text-[11px] px-3 py-1.5 rounded-xl inline-block" style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary-text)' }}>
            {current.excerptNote}
          </p>
        )}

        {/* Answer Assembly Area */}
        <div
          dir="rtl"
          className={`min-h-[116px] rounded-2xl p-4 flex flex-wrap items-center content-start gap-2 transition-all ${
            solved ? 'animate-hifz-pop' : ''
          }`}
          style={{
            backgroundColor: solved
              ? 'var(--accent-secondary-soft)'
              : mushafTheme.isDark
                ? 'rgba(255,255,255,0.04)'
                : 'rgba(0,0,0,0.035)',
            border: solved
              ? '1.5px solid var(--accent-secondary)'
              : `1.5px dashed ${mushafTheme.border}`,
          }}
        >
          {placed.length === 0 ? (
            <span className="text-xs font-medium m-auto" style={{ color: 'var(--text-muted)' }}>
              اضغط على الكلمات بالأسفل حسب ترتيبها الصحيح في الآية...
            </span>
          ) : (
            placed.map((chunk) => (
              <span
                key={chunk.id}
                className="font-quran px-3 py-1.5 rounded-xl leading-relaxed animate-hifz-pop"
                style={{
                  fontSize: `${Math.min(30, Math.max(20, baseFontSize - 2))}px`,
                  backgroundColor: solved ? 'rgba(229, 193, 88, 0.2)' : 'rgba(58, 125, 216, 0.24)',
                  color: mushafTheme.ink,
                  border: solved ? '1.5px solid #E5C158' : '1.5px solid #3A7DD8',
                  boxShadow: solved
                    ? '0 0 18px -6px rgba(229, 193, 88, 0.55)'
                    : '0 0 14px -6px rgba(58, 125, 216, 0.55)',
                }}
              >
                {chunk.text}
              </span>
            ))
          )}
        </div>

        {/* Scrambled Word/Phrase Bank */}
        {!solved && (
          <div dir="rtl" className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {remaining.map((chunk) => {
              const isWrong = wrongChunkId === chunk.id
              return (
                <button
                  key={chunk.id}
                  type="button"
                  onClick={() => handleTapChunk(chunk)}
                  className={`font-quran px-3.5 py-2 rounded-2xl cursor-pointer transition-all duration-150 hover:-translate-y-0.5 active:scale-95 ${
                    isWrong ? 'animate-hifz-shake' : ''
                  }`}
                  style={{
                    fontSize: `${Math.min(30, Math.max(20, baseFontSize - 2))}px`,
                    backgroundColor: isWrong ? 'var(--badge-danger-bg)' : 'var(--bg-elevated)',
                    color: isWrong ? 'var(--badge-danger-ink)' : 'var(--text-primary)',
                    border: isWrong ? '1.5px solid var(--badge-danger-border)' : '1.5px solid var(--border-subtle)',
                    boxShadow: isWrong ? 'none' : '0 8px 18px -10px rgba(3, 8, 22, 0.55)',
                  }}
                >
                  {chunk.text}
                </button>
              )
            })}
          </div>
        )}

        {/* Controls Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t" style={{ borderColor: mushafTheme.border }}>
          {!solved ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={placed.length === 0}
                onClick={handleUndo}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-35"
                style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>تراجع</span>
              </button>
              <button
                type="button"
                onClick={handleHint}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary-text)', border: '1px solid var(--border-strong)' }}
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span>تلميح الكلمة التالية</span>
              </button>
              <button
                type="button"
                disabled={placed.length === 0}
                onClick={handleResetAyah}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-35"
                style={{ color: 'var(--text-muted)' }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>إعادة</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 w-full">
              <div className="text-xs font-bold flex items-center gap-2" style={{ color: 'var(--accent-secondary)' }}>
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {hadMistakeThisAyah
                    ? 'أحسنت! أتممت ترتيب الآية بنجاح 🌟'
                    : 'ممتاز! ترتيب متقن من المحاولة الأولى ✨'}
                </span>
              </div>
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer hover:brightness-110"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
              >
                <span>{idx + 1 >= questions.length ? 'عرض النتيجة' : 'الآية التالية'}</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/* =========================================================
   Mode 3: «الكلمة المفقودة»
   ========================================================= */

export const MissingWordSession: React.FC<CommonQuizProps> = ({
  surah,
  fromAyah,
  toAyah,
  roundSeed,
  mushafTheme,
  baseFontSize,
  onProgress,
  onAttempt,
  onComplete,
  extraWordPool = [],
}) => {
  const questions = useMemo(
    () => generateMissingWordQuestions(surah, fromAyah, toAyah, roundSeed, extraWordPool),
    [surah, fromAyah, toAyah, roundSeed, extraWordPool]
  )

  const [idx, setIdx] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [correctCount, setCorrectCount] = useState(0)
  const [shakeId, setShakeId] = useState<string | null>(null)
  const questionStartRef = useRef(0)

  useEffect(() => {
    questionStartRef.current = Date.now()
  }, [idx, roundSeed])

  const current = questions[idx]

  if (questions.length === 0) {
    return (
      <div className="surface-card rounded-[24px] p-8 text-center">
        <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
          لا تتوفر كلمات مناسبة لهذا النطاق.
        </p>
      </div>
    )
  }

  if (!current) return null

  const answered = selectedId !== null
  const isCorrect = answered && selectedId === current.correctOptionId

  const handleSelect = (optionId: string) => {
    if (answered) return
    setSelectedId(optionId)
    const ok = optionId === current.correctOptionId
    onAttempt?.({
      ayahNumber: current.ayahNumber,
      mode: 'missing',
      correct: ok,
      responseMs: Date.now() - questionStartRef.current,
      hintsUsed: 0,
    })
    const nextCorrect = correctCount + (ok ? 1 : 0)
    if (ok) {
      setCorrectCount(nextCorrect)
    } else {
      setShakeId(optionId)
      window.setTimeout(() => setShakeId(null), 400)
    }
    onProgress(idx + 1, questions.length, nextCorrect)
  }

  const handleNext = () => {
    if (idx + 1 >= questions.length) {
      onComplete({ correct: correctCount, total: questions.length })
      return
    }
    setIdx((i) => i + 1)
    setSelectedId(null)
    questionStartRef.current = Date.now()
  }

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div
        className="rounded-[26px] p-5 sm:p-8 space-y-5"
        style={{
          background: mushafTheme.bg,
          border: `1.5px solid ${mushafTheme.border}`,
          boxShadow: '0 20px 44px -24px rgba(0,0,0,0.45)',
        }}
      >
        {shouldShowStaticBasmalaHeader(surah.surahNumber) && idx === 0 && fromAyah === 1 && (
          <p className="text-center font-quran text-xl sm:text-2xl pb-1" style={{ color: mushafTheme.accent }}>
            {BASMALA_UTHMANI}
          </p>
        )}

        <div className="flex items-center justify-between gap-2 text-xs font-bold" style={{ color: mushafTheme.accent }}>
          <span>اختر الكلمة المفقودة في الآية {toArabicDigits(current.ayahNumber)}</span>
          <span className="tabular-nums px-2.5 py-0.5 rounded-full" style={{ backgroundColor: 'var(--bg-sunken)' }}>
            {toArabicDigits(idx + 1)} / {toArabicDigits(questions.length)}
          </span>
        </div>

        {/* Ayah Sentence with Inline Blank */}
        <div
          dir="rtl"
          className="rounded-2xl p-5 sm:p-6 text-center"
          style={{
            backgroundColor: mushafTheme.isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.035)',
            border: `1px solid ${mushafTheme.border}`,
          }}
        >
          <p
            className="font-quran leading-[2.35]"
            style={{ fontSize: `${Math.min(36, Math.max(22, baseFontSize))}px`, color: mushafTheme.ink }}
          >
            {current.beforeText && <span>{current.beforeText} </span>}
            <span
              className="inline-flex items-center justify-center px-3 py-0.5 mx-1 rounded-xl align-middle transition-all duration-300"
              style={{
                minWidth: '3.2em',
                backgroundColor: answered
                  ? isCorrect
                    ? 'var(--accent-secondary-soft)'
                    : 'var(--accent-primary-soft)'
                  : 'var(--accent-primary-soft)',
                color: answered
                  ? isCorrect
                    ? 'var(--accent-secondary)'
                    : 'var(--accent-primary)'
                  : 'var(--accent-primary)',
                borderBottom: answered
                  ? `2px solid ${isCorrect ? 'var(--accent-secondary)' : 'var(--accent-primary)'}`
                  : '2px dashed var(--accent-primary)',
              }}
            >
              {answered ? current.missingWord : 'ــــــ'}
            </span>
            {current.afterText && <span> {current.afterText}</span>}
          </p>
        </div>

        {/* 4 Word Choices */}
        <div className="grid grid-cols-2 gap-3">
          {current.options.map((opt) => {
            const isPicked = selectedId === opt.id
            const isRight = opt.id === current.correctOptionId
            let bg = 'var(--bg-elevated)'
            let border = 'var(--border-subtle)'
            let ink = 'var(--text-primary)'

            if (answered) {
              if (isRight) {
                bg = 'rgba(229, 193, 88, 0.22)'
                border = '#E5C158'
                ink = '#FFF9EC'
              } else if (isPicked && !isRight) {
                bg = 'var(--badge-danger-bg)'
                border = 'var(--badge-danger-border)'
                ink = 'var(--badge-danger-ink)'
              } else {
                bg = 'var(--bg-sunken)'
                ink = 'var(--text-muted)'
              }
            }

            return (
              <button
                key={opt.id}
                type="button"
                disabled={answered}
                onClick={() => handleSelect(opt.id)}
                className={`rounded-2xl py-3.5 px-4 font-quran text-2xl sm:text-3xl cursor-pointer transition-all hover:brightness-110 disabled:cursor-default ${
                  shakeId === opt.id ? 'animate-hifz-shake' : ''
                } ${answered && isRight ? 'animate-hifz-pop' : ''}`}
                style={{
                  backgroundColor: bg,
                  border: `1.5px solid ${border}`,
                  color: ink,
                  boxShadow: answered && isRight
                    ? '0 0 0 1px rgba(229, 193, 88, 0.45), 0 0 22px -6px rgba(229, 193, 88, 0.55)'
                    : 'none',
                }}
              >
                {opt.text}
              </button>
            )
          })}
        </div>

        {answered && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 animate-fade-in-up">
            <div className="text-xs font-bold flex items-center gap-2" style={{ color: isCorrect ? 'var(--accent-secondary)' : 'var(--badge-danger-ink)' }}>
              {isCorrect ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>رائع! اختيار دقيق وموفّق ✨</span>
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4" />
                  <span>الكلمة الصحيحة: <span className="font-quran text-lg">{current.missingWord}</span></span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer hover:brightness-110"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
            >
              <span>{idx + 1 >= questions.length ? 'عرض النتيجة' : 'الكلمة التالية'}</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
