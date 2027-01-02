import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  EyeOff,
  HelpCircle,
  ListChecks,
  Puzzle,
  Repeat1,
  Sparkles,
  Zap,
} from 'lucide-react'
import { toArabicDigits } from '../../services/quranApi'
import { getCleanHifzAyahText, splitUthmaniWords } from '../../utils/hifzEngine'
import { adaptQueueAfterStep } from '../../utils/hifzLearningEngine'
import type { AdaptiveStep, CachedSurah, HifzModeId } from '../../types'
import { useQuranAudio } from '../QuranAudioPlayer'
import { AudioLoopSession, SmartBlurSession } from './HifzBlurAndAudioModes'
import {
  ArrangeAyahSession,
  CompleteAyahSession,
  MissingWordSession,
  type HifzAttemptPayload,
  type MushafThemeStyle,
  type SessionResult,
} from './HifzQuizModes'

interface AdaptiveMultiModeSessionProps {
  surah: CachedSurah
  initialSteps: AdaptiveStep[]
  roundSeed: number
  baseFontSize: number
  lineHeight: number
  mushafTheme: MushafThemeStyle
  onAttempt?: (attempt: HifzAttemptPayload) => void
  onDownloaded?: (surahNumber: number) => void
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void
  onComplete: (result: SessionResult) => void
}

const MODE_META: Record<
  HifzModeId,
  { label: string; color: string; bg: string; border: string; icon: React.ComponentType<{ className?: string }> }
> = {
  complete: {
    label: 'أكمل الآية',
    color: '#E5C158',
    bg: 'rgba(229, 193, 88, 0.16)',
    border: 'rgba(229, 193, 88, 0.45)',
    icon: ListChecks,
  },
  arrange: {
    label: 'رتّب الآية',
    color: '#B8D7FF',
    bg: 'rgba(58, 125, 216, 0.24)',
    border: '#3A7DD8',
    icon: Puzzle,
  },
  missing: {
    label: 'الكلمة المفقودة',
    color: '#E5C158',
    bg: 'rgba(229, 193, 88, 0.14)',
    border: 'rgba(229, 193, 88, 0.4)',
    icon: HelpCircle,
  },
  blur: {
    label: 'المصحف المموّه',
    color: '#B8D7FF',
    bg: 'rgba(58, 125, 216, 0.2)',
    border: '#295A96',
    icon: EyeOff,
  },
  audio: {
    label: 'التكرار الصوتي',
    color: '#4FD1A5',
    bg: 'rgba(79, 209, 165, 0.16)',
    border: 'rgba(79, 209, 165, 0.45)',
    icon: Repeat1,
  },
}

const REASON_TONE_STYLE: Record<
  AdaptiveStep['reasonTone'],
  { color: string; bg: string; border: string }
> = {
  emerald: {
    color: 'var(--accent-secondary)',
    bg: 'var(--accent-secondary-soft)',
    border: 'color-mix(in srgb, var(--accent-secondary) 45%, transparent)',
  },
  gold: {
    color: 'var(--accent-primary-text)',
    bg: 'var(--accent-primary-soft)',
    border: 'var(--border-strong)',
  },
  sky: {
    color: '#38BDF8',
    bg: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.42)',
  },
  violet: {
    color: '#A78BFA',
    bg: 'rgba(167, 139, 250, 0.14)',
    border: 'rgba(167, 139, 250, 0.42)',
  },
  rose: {
    color: 'var(--badge-danger-ink)',
    bg: 'var(--badge-danger-bg)',
    border: 'var(--badge-danger-border)',
  },
}

export const AdaptiveMultiModeSession: React.FC<AdaptiveMultiModeSessionProps> = ({
  surah,
  initialSteps,
  roundSeed,
  baseFontSize,
  lineHeight,
  mushafTheme,
  onAttempt,
  onDownloaded,
  onNotify,
  onComplete,
}) => {
  const { stopHifzLoop } = useQuranAudio()

  const [queue, setQueue] = useState<AdaptiveStep[]>(initialSteps)
  const [stepIdx, setStepIdx] = useState(0)
  const [totalCorrect, setTotalCorrect] = useState(0)
  const [totalGraded, setTotalGraded] = useState(0)
  const [adaptBanner, setAdaptBanner] = useState<string | null>(null)
  const retriedAyahsRef = useRef<Set<number>>(new Set())
  const latestQueueRef = useRef<AdaptiveStep[]>(initialSteps)
  const bannerTimerRef = useRef<number | null>(null)

  useEffect(() => {
    latestQueueRef.current = queue
  }, [queue])

  useEffect(() => {
    return () => {
      stopHifzLoop()
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current)
    }
  }, [stopHifzLoop])

  const wordCountsByAyah = useMemo(() => {
    const map: Record<number, number> = {}
    for (const a of surah.ayahs) {
      const clean = getCleanHifzAyahText(surah.surahNumber, a.numberInSurah, a.text)
      map[a.numberInSurah] = splitUthmaniWords(clean).length
    }
    return map
  }, [surah])

  const currentStep = queue[stepIdx]

  const flashAdaptBanner = useCallback((msg: string) => {
    setAdaptBanner(msg)
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current)
    bannerTimerRef.current = window.setTimeout(() => {
      setAdaptBanner(null)
    }, 4200)
  }, [])

  const handleStepAttempt = useCallback(
    (attempt: HifzAttemptPayload) => {
      onAttempt?.(attempt)
      if (!currentStep) return

      const { nextQueue, injectedLabel } = adaptQueueAfterStep({
        queue: latestQueueRef.current,
        currentIndex: stepIdx,
        currentStep,
        correct: attempt.correct,
        hintsUsed: attempt.hintsUsed,
        responseMs: attempt.responseMs,
        surahNumber: surah.surahNumber,
        retriedAyahs: retriedAyahsRef.current,
        canUseWordModeForAyah: (wordCountsByAyah[currentStep.ayahNumber] ?? 0) >= 2,
      })

      if (nextQueue !== latestQueueRef.current) {
        latestQueueRef.current = nextQueue
        setQueue(nextQueue)
      }
      if (injectedLabel) {
        flashAdaptBanner(injectedLabel)
      }
    },
    [currentStep, flashAdaptBanner, onAttempt, stepIdx, surah.surahNumber, wordCountsByAyah]
  )

  const handleStepComplete = useCallback(
    (res: SessionResult) => {
      stopHifzLoop()
      const isQuiz =
        currentStep?.mode === 'complete' ||
        currentStep?.mode === 'arrange' ||
        currentStep?.mode === 'missing'
      const nextCorrect = totalCorrect + (isQuiz ? res.correct : 0)
      const nextGraded = totalGraded + (isQuiz ? res.total : 0)
      setTotalCorrect(nextCorrect)
      setTotalGraded(nextGraded)

      if (stepIdx + 1 >= latestQueueRef.current.length) {
        const finalTotal = Math.max(1, nextGraded || latestQueueRef.current.length)
        const finalCorrect = nextGraded > 0 ? nextCorrect : finalTotal
        onComplete({ correct: finalCorrect, total: finalTotal })
        return
      }
      setStepIdx((i) => i + 1)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    [currentStep?.mode, onComplete, stepIdx, stopHifzLoop, totalCorrect, totalGraded]
  )

  if (!currentStep) {
    return (
      <div className="surface-card rounded-[24px] p-8 text-center">
        <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
          لا تتوفر آيات في هذا النطاق لبدء الجلسة الذكية.
        </p>
      </div>
    )
  }

  const modeMeta = MODE_META[currentStep.mode]
  const ModeIcon = modeMeta.icon
  const toneStyle = REASON_TONE_STYLE[currentStep.reasonTone]
  const progressPct = Math.round((stepIdx / Math.max(1, queue.length)) * 100)
  const stepKey = `${currentStep.id}-${roundSeed}`

  return (
    <div className="space-y-3.5 animate-fade-in-up">
      {/* Adaptive Multi-Mode Header: Progress + Reason Badge + Upcoming Mode Pills */}
      <section
        className="surface-card rounded-[22px] p-3.5 sm:p-4 space-y-3"
        style={{ border: '1px solid var(--border-strong)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Explicit Reason Badge explaining WHY this mode was selected now */}
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold"
              style={{
                backgroundColor: toneStyle.bg,
                color: toneStyle.color,
                border: `1px solid ${toneStyle.border}`,
              }}
            >
              <Zap className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>{currentStep.reasonLabel}</span>
            </span>

            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold"
              style={{
                backgroundColor: modeMeta.bg,
                color: modeMeta.color,
                border: `1px solid ${modeMeta.border}`,
              }}
            >
              <ModeIcon className="w-3.5 h-3.5" />
              <span>{modeMeta.label} · آية {toArabicDigits(currentStep.ayahNumber)}</span>
            </span>
          </div>

          <span className="text-[11px] font-bold tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            الخطوة {toArabicDigits(stepIdx + 1)} / {toArabicDigits(queue.length)}
          </span>
        </div>

        {/* Smooth Celestial Progress Bar */}
        <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--track-subtle)' }}>
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${Math.max(4, progressPct)}%`,
              background: 'linear-gradient(90deg, #3A7DD8 0%, #B8D7FF 100%)',
              boxShadow: '0 0 12px -2px rgba(184, 215, 255, 0.55)',
            }}
          />
        </div>

        {/* Compact Queue Flow Dots (visualizing diversity across the 5 modes) */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide pb-0.5">
          {queue.map((st, i) => {
            const m = MODE_META[st.mode]
            const Icon = m.icon
            const isDone = i < stepIdx
            const isNow = i === stepIdx
            return (
              <span
                key={st.id}
                title={`${m.label} · آية ${st.ayahNumber} (${st.reasonLabel})`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 transition-all"
                style={{
                  backgroundColor: isNow ? m.bg : isDone ? 'var(--accent-secondary-soft)' : 'var(--bg-sunken)',
                  color: isNow ? m.color : isDone ? 'var(--accent-secondary)' : 'var(--text-muted)',
                  border: isNow ? `1.5px solid ${m.color}` : '1px solid var(--border-subtle)',
                  opacity: isDone ? 0.72 : 1,
                }}
              >
                <Icon className="w-3 h-3" />
                <span className="tabular-nums">{toArabicDigits(st.ayahNumber)}</span>
              </span>
            )
          })}
        </div>

        {adaptBanner && (
          <div
            className="rounded-xl px-3 py-1.5 text-[11px] font-bold flex items-center gap-1.5 animate-fade-in-up"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              color: 'var(--accent-primary-text)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{adaptBanner}</span>
          </div>
        )}
      </section>

      {/* Active Dynamic Step UI */}
      {currentStep.mode === 'complete' ? (
        <CompleteAyahSession
          key={stepKey}
          surah={surah}
          fromAyah={currentStep.ayahNumber}
          toAyah={currentStep.ayahNumber}
          roundSeed={roundSeed + stepIdx * 31}
          mushafTheme={mushafTheme}
          baseFontSize={baseFontSize}
          onProgress={() => undefined}
          onAttempt={handleStepAttempt}
          onComplete={handleStepComplete}
        />
      ) : currentStep.mode === 'arrange' ? (
        <ArrangeAyahSession
          key={stepKey}
          surah={surah}
          fromAyah={currentStep.ayahNumber}
          toAyah={currentStep.ayahNumber}
          roundSeed={roundSeed + stepIdx * 31}
          mushafTheme={mushafTheme}
          baseFontSize={baseFontSize}
          onProgress={() => undefined}
          onAttempt={handleStepAttempt}
          onComplete={handleStepComplete}
        />
      ) : currentStep.mode === 'missing' ? (
        <MissingWordSession
          key={stepKey}
          surah={surah}
          fromAyah={currentStep.ayahNumber}
          toAyah={currentStep.ayahNumber}
          roundSeed={roundSeed + stepIdx * 31}
          mushafTheme={mushafTheme}
          baseFontSize={baseFontSize}
          onProgress={() => undefined}
          onAttempt={handleStepAttempt}
          onComplete={handleStepComplete}
        />
      ) : currentStep.mode === 'blur' ? (
        <SmartBlurSession
          key={stepKey}
          surah={surah}
          fromAyah={currentStep.ayahNumber}
          toAyah={currentStep.ayahNumber}
          baseFontSize={baseFontSize}
          lineHeight={lineHeight}
          mushafTheme={mushafTheme}
          defaultMaskMode={currentStep.defaultBlur ?? '25'}
          ctaLabel="أتممت التثبيت · التالي ←"
          onMarkComplete={handleStepComplete}
        />
      ) : (
        <AudioLoopSession
          key={stepKey}
          surah={surah}
          fromAyah={currentStep.ayahNumber}
          toAyah={currentStep.ayahNumber}
          baseFontSize={baseFontSize}
          lineHeight={lineHeight}
          mushafTheme={mushafTheme}
          defaultAyahRepeats={3}
          advanceLabel="أتممت الاستماع · التالي ←"
          onDownloaded={onDownloaded}
          onNotify={onNotify}
          onComplete={handleStepComplete}
        />
      )}
    </div>
  )
}
