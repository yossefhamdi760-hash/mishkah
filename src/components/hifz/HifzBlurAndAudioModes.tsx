import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Gauge,
  Link2,
  Loader2,
  Pause,
  Play,
  Repeat1,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react'
import { RECITERS, toArabicDigits } from '../../services/quranApi'
import {
  BASMALA_UTHMANI,
  getRangeAyahs,
  shouldShowStaticBasmalaHeader,
} from '../../utils/hifzEngine'
import type { CachedSurah, HifzMaskMode, ReciterId } from '../../types'
import { DownloadSurahButton } from '../DownloadSurahButton'
import { PLAYBACK_RATES, useQuranAudio } from '../QuranAudioPlayer'
import type { MushafThemeStyle, SessionResult } from './HifzQuizModes'

/* =========================================================
   Mode 4: «المصحف المموّه الذكي» (Smart CSS Blur Mushaf)
   ========================================================= */

interface SmartBlurSessionProps {
  surah: CachedSurah
  fromAyah: number
  toAyah: number
  baseFontSize: number
  lineHeight: number
  mushafTheme: MushafThemeStyle
  defaultMaskMode?: HifzMaskMode
  ctaLabel?: string
  onMarkComplete: (result: SessionResult) => void
}

const BLUR_OPTIONS: Array<{ id: HifzMaskMode; label: string }> = [
  { id: 'none', label: 'إظهار كامل' },
  { id: '25', label: 'تمويه 25%' },
  { id: '50', label: 'تمويه 50%' },
  { id: 'first-word', label: 'أول كلمة فقط' },
  { id: 'all', label: 'إخفاء كامل' },
]

function isWordBlurred(
  mode: HifzMaskMode,
  surahNumber: number,
  ayahNumber: number,
  wordIndex: number,
  totalWords: number
): boolean {
  if (mode === 'none') return false
  if (mode === 'all') return true
  if (mode === 'first-word') return wordIndex > 0
  if (totalWords <= 1) return false

  const h =
    Math.abs(
      Math.imul(surahNumber, 73856093) ^
        Math.imul(ayahNumber, 19349663) ^
        Math.imul(wordIndex + 1, 83492791)
    ) % 100

  if (mode === '25') return wordIndex > 0 && h < 28
  return wordIndex > 0 && (wordIndex % 2 === 1 || h < 12)
}

const MAX_BLUR_AYAHS_PER_VIEW = 15

export const SmartBlurSession: React.FC<SmartBlurSessionProps> = ({
  surah,
  fromAyah,
  toAyah,
  baseFontSize,
  lineHeight,
  mushafTheme,
  defaultMaskMode = '25',
  ctaLabel = 'أتممت القراءة غيباً',
  onMarkComplete,
}) => {
  const [maskMode, setMaskMode] = useState<HifzMaskMode>(defaultMaskMode)
  const [peekAll, setPeekAll] = useState(false)
  const [pageIdx, setPageIdx] = useState(0)
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({})
  const timersRef = useRef<Map<string, number>>(new Map())

  const rangeAyahs = useMemo(
    () => getRangeAyahs(surah, fromAyah, toAyah),
    [surah, fromAyah, toAyah]
  )

  // Paginate large ranges (e.g. full Al-Baqarah) so mobile GPUs never render thousands of blur layers at once
  const totalBlurPages = Math.max(1, Math.ceil(rangeAyahs.length / MAX_BLUR_AYAHS_PER_VIEW))
  const safePageIdx = Math.min(pageIdx, totalBlurPages - 1)
  const visibleAyahs = useMemo(
    () =>
      rangeAyahs.slice(
        safePageIdx * MAX_BLUR_AYAHS_PER_VIEW,
        (safePageIdx + 1) * MAX_BLUR_AYAHS_PER_VIEW
      ),
    [rangeAyahs, safePageIdx]
  )

  useEffect(() => {
    const timers = timersRef.current
    return () => {
      for (const id of timers.values()) window.clearTimeout(id)
      timers.clear()
    }
  }, [])

  const toggleWord = useCallback((key: string) => {
    setRevealedKeys((prev) => {
      const next = !prev[key]
      const existing = timersRef.current.get(key)
      if (existing) {
        window.clearTimeout(existing)
        timersRef.current.delete(key)
      }
      if (next) {
        const timer = window.setTimeout(() => {
          setRevealedKeys((cur) => {
            if (!cur[key]) return cur
            const copy = { ...cur }
            delete copy[key]
            return copy
          })
          timersRef.current.delete(key)
        }, 3500)
        timersRef.current.set(key, timer)
      }
      return { ...prev, [key]: next }
    })
  }, [])

  return (
    <div className="space-y-4 animate-fade-in-up">
      {/* Blur Level Toolbar */}
      <div
        className="surface-card rounded-[22px] p-3.5 space-y-2.5"
        style={{ border: '1px solid var(--border-strong)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <EyeOff className="w-4 h-4" style={{ color: 'var(--accent-primary-text)' }} />
            <span>درجة التمويه الذكي (CSS Blur)</span>
          </div>
          <div className="flex items-center gap-1.5">
            {maskMode !== 'none' && (
              <button
                type="button"
                onClick={() => setPeekAll((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer"
                style={{
                  backgroundColor: peekAll ? 'var(--accent-primary)' : 'var(--bg-sunken)',
                  color: peekAll ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                {peekAll ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{peekAll ? 'إعادة التمويه' : 'كشف الكل مؤقتاً'}</span>
              </button>
            )}
            {Object.keys(revealedKeys).length > 0 && (
              <button
                type="button"
                onClick={() => setRevealedKeys({})}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <RotateCcw className="w-3 h-3" />
                <span>تمويه الكل</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          {BLUR_OPTIONS.map((opt) => {
            const active = maskMode === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setMaskMode(opt.id)
                  setPeekAll(false)
                  setRevealedKeys({})
                }}
                className="px-2 py-2 rounded-xl text-[11px] font-bold cursor-pointer transition-all"
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-sunken)',
                  color: active ? 'var(--accent-primary-text)' : 'var(--text-secondary)',
                  border: active ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                }}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Authentic Mushaf Container with Smooth CSS Blur */}
      <article
        className="rounded-[26px] px-5 sm:px-9 lg:px-12 py-7 sm:py-9 space-y-5"
        style={{
          background: mushafTheme.bg,
          border: `1.5px solid ${mushafTheme.border}`,
          boxShadow: '0 22px 48px -24px rgba(0,0,0,0.45)',
        }}
      >
        {shouldShowStaticBasmalaHeader(surah.surahNumber) && fromAyah === 1 && safePageIdx === 0 && (
          <div className="text-center pb-2">
            <p className="font-quran text-2xl sm:text-3xl" style={{ color: mushafTheme.accent }}>
              {BASMALA_UTHMANI}
            </p>
          </div>
        )}

        {totalBlurPages > 1 && (
          <div className="flex items-center justify-between gap-2 pb-2 border-b text-[11px] font-bold" style={{ borderColor: mushafTheme.border, color: mushafTheme.accent }}>
            <button
              type="button"
              disabled={safePageIdx <= 0}
              onClick={() => {
                setPageIdx((p) => Math.max(0, p - 1))
                setRevealedKeys({})
              }}
              className="px-3 py-1 rounded-lg cursor-pointer disabled:opacity-30"
              style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-primary)' }}
            >
              الجزء السابق
            </button>
            <span className="tabular-nums">
              صفحة {toArabicDigits(safePageIdx + 1)} / {toArabicDigits(totalBlurPages)}
            </span>
            <button
              type="button"
              disabled={safePageIdx >= totalBlurPages - 1}
              onClick={() => {
                setPageIdx((p) => Math.min(totalBlurPages - 1, p + 1))
                setRevealedKeys({})
              }}
              className="px-3 py-1 rounded-lg cursor-pointer disabled:opacity-30"
              style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-primary)' }}
            >
              الجزء التالي
            </button>
          </div>
        )}

        <div
          dir="rtl"
          className="font-quran text-justify"
          style={{
            fontSize: `${baseFontSize}px`,
            lineHeight: Math.max(2.35, lineHeight),
            color: mushafTheme.ink,
          }}
        >
          {visibleAyahs.map((item) => (
            <span key={item.ayah.number}>
              {item.words.map((word, wIdx) => {
                const key = `${surah.surahNumber}-${item.ayah.numberInSurah}-${wIdx}`
                const blurred =
                  !peekAll &&
                  isWordBlurred(
                    maskMode,
                    surah.surahNumber,
                    item.ayah.numberInSurah,
                    wIdx,
                    item.words.length
                  )
                const revealed = Boolean(revealedKeys[key])

                if (!blurred) {
                  return (
                    <React.Fragment key={key}>
                      <span>{word}</span>{' '}
                    </React.Fragment>
                  )
                }

                return (
                  <React.Fragment key={key}>
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={() => toggleWord(key)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          toggleWord(key)
                        }
                      }}
                      className={`inline rounded-lg px-0.5 cursor-pointer ${
                        revealed ? 'hifz-blur-revealed' : 'hifz-blur-word'
                      }`}
                      style={
                        revealed
                          ? {
                              backgroundColor: 'var(--accent-primary-soft)',
                              color: mushafTheme.accent,
                            }
                          : undefined
                      }
                      title={revealed ? 'اضغط لإعادة التمويه' : 'المس لكشف الكلمة مؤقتاً'}
                    >
                      {word}
                    </span>{' '}
                  </React.Fragment>
                )
              })}
              <span className="ayah-marker">{toArabicDigits(item.ayah.numberInSurah)}</span>{' '}
            </span>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t" style={{ borderColor: mushafTheme.border }}>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            المس أي كلمة مموّهة لكشفها بسلاسة ثم تعود للتمويه تلقائياً.
          </span>
          <button
            type="button"
            onClick={() => onMarkComplete({ correct: rangeAyahs.length, total: rangeAyahs.length })}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer hover:brightness-110"
            style={{ backgroundColor: 'var(--accent-secondary)', color: '#FFFFFF' }}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{ctaLabel}</span>
          </button>
        </div>
      </article>
    </div>
  )
}

/* =========================================================
   Mode 5: «التكرار والربط الصوتي» (Stable Audio Loop & Link)
   ========================================================= */

interface AudioLoopSessionProps {
  surah: CachedSurah
  fromAyah: number
  toAyah: number
  baseFontSize: number
  lineHeight: number
  mushafTheme: MushafThemeStyle
  defaultAyahRepeats?: 1 | 3 | 5 | 7
  advanceLabel?: string
  onDownloaded?: (surahNumber: number) => void
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void
  onComplete: (result: SessionResult) => void
}

const REPEAT_CHOICES: Array<1 | 3 | 5 | 7> = [1, 3, 5, 7]

export const AudioLoopSession: React.FC<AudioLoopSessionProps> = ({
  surah,
  fromAyah,
  toAyah,
  baseFontSize,
  lineHeight,
  mushafTheme,
  defaultAyahRepeats = 3,
  advanceLabel,
  onDownloaded,
  onNotify,
  onComplete,
}) => {
  const {
    reciter,
    playingSurah,
    activePlayingAyahNumber,
    isPlaying,
    isLoading,
    playbackRate,
    hifzLoop,
    startHifzLoop,
    stopHifzLoop,
    togglePlayPause,
    playAyahAtIndex,
    setPlaybackRate,
    handleReciterChange,
  } = useQuranAudio()

  const [ayahRepeats, setAyahRepeats] = useState<1 | 3 | 5 | 7>(defaultAyahRepeats)
  const [linkSegment, setLinkSegment] = useState(true)
  const [linkRepeats, setLinkRepeats] = useState<1 | 2 | 3>(2)
  const lastCompletedNonceRef = useRef(hifzLoop.completedNonce)

  const rangeAyahs = useMemo(
    () => getRangeAyahs(surah, fromAyah, toAyah),
    [surah, fromAyah, toAyah]
  )

  // Guarantee zero audio overlap/leak when leaving Audio Loop mode
  useEffect(() => {
    return () => {
      stopHifzLoop()
    }
  }, [stopHifzLoop])

  // Auto-scroll highlighted ayah into view
  useEffect(() => {
    if (
      playingSurah?.surahNumber === surah.surahNumber &&
      activePlayingAyahNumber !== null
    ) {
      const el = document.getElementById(`hifz-audio-ayah-${activePlayingAyahNumber}`)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }
  }, [playingSurah?.surahNumber, surah.surahNumber, activePlayingAyahNumber])

  // Trigger round completion card automatically when full Loop & Link finishes
  useEffect(() => {
    if (hifzLoop.completedNonce !== lastCompletedNonceRef.current) {
      lastCompletedNonceRef.current = hifzLoop.completedNonce
      if (hifzLoop.config?.surahNumber === surah.surahNumber) {
        onComplete({ correct: rangeAyahs.length, total: rangeAyahs.length })
      }
    }
  }, [hifzLoop.completedNonce, hifzLoop.config?.surahNumber, surah.surahNumber, onComplete, rangeAyahs.length])

  const isLoopActiveHere =
    hifzLoop.active && hifzLoop.config?.surahNumber === surah.surahNumber

  const handleStart = () => {
    // Explicitly stop any prior track/loop first to guarantee zero overlapping sound
    stopHifzLoop()
    startHifzLoop(surah, {
      surahNumber: surah.surahNumber,
      fromAyah,
      toAyah,
      ayahRepeats,
      linkSegment,
      linkRepeats,
    })
  }

  return (
    <div className="space-y-4 animate-fade-in-up">
      {/* Loop Controls Card */}
      <section
        className="surface-card rounded-[22px] p-4 space-y-3"
        style={{ border: '1px solid var(--border-strong)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
            <Repeat1 className="w-4 h-4" style={{ color: 'var(--accent-secondary)' }} />
            <span>إعدادات التكرار والربط الصوتي</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={reciter}
              onChange={(e) => {
                stopHifzLoop()
                handleReciterChange(e.target.value as ReciterId)
              }}
              aria-label="اختيار القارئ"
              className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold outline-none cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--accent-primary-text)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {RECITERS.map((r) => (
                <option key={r.id} value={r.id} style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}>
                  الشيخ {r.name}
                </option>
              ))}
            </select>
            <DownloadSurahButton
              surahNumber={surah.surahNumber}
              surahName={surah.meta.name}
              ayahCount={surah.ayahs.length}
              reciter={reciter}
              compact
              onDownloaded={onDownloaded}
              onNotify={onNotify}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {/* Repeat per ayah */}
          <div className="rounded-xl p-2.5 flex items-center justify-between" style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}>
            <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>تكرار الآية</span>
            <div className="flex items-center gap-1">
              {REPEAT_CHOICES.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setAyahRepeats(n)}
                  className="w-7 h-7 rounded-lg text-[11px] font-bold cursor-pointer transition-all"
                  style={{
                    backgroundColor: ayahRepeats === n ? 'var(--accent-primary)' : 'transparent',
                    color: ayahRepeats === n ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
                  }}
                >
                  {toArabicDigits(n)}
                </button>
              ))}
            </div>
          </div>

          {/* Link full segment */}
          <button
            type="button"
            onClick={() => setLinkSegment((v) => !v)}
            className="rounded-xl p-2.5 flex items-center justify-between cursor-pointer transition-all"
            style={{
              backgroundColor: linkSegment ? 'var(--accent-secondary-soft)' : 'var(--bg-sunken)',
              color: linkSegment ? 'var(--accent-secondary)' : 'var(--text-muted)',
              border: linkSegment ? '1px solid var(--accent-secondary)' : '1px solid var(--border-subtle)',
            }}
          >
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold">
              <Link2 className="w-3.5 h-3.5" />
              <span>ربط المقطع كاملاً</span>
            </span>
            {linkSegment && (
              <select
                value={linkRepeats}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => setLinkRepeats(Number(e.target.value) as 1 | 2 | 3)}
                className="bg-transparent text-[11px] font-bold outline-none cursor-pointer"
                aria-label="عدد دورات الربط"
              >
                <option value={1} style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}>1×</option>
                <option value={2} style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}>2×</option>
                <option value={3} style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}>3×</option>
              </select>
            )}
          </button>

          {/* Speed */}
          <div className="rounded-xl p-2 flex items-center justify-between gap-1" style={{ backgroundColor: 'var(--bg-sunken)', border: '1px solid var(--border-subtle)' }}>
            <Gauge className="w-3.5 h-3.5 shrink-0 mr-1" style={{ color: 'var(--accent-primary-text)' }} />
            <div className="flex items-center gap-1">
              {PLAYBACK_RATES.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setPlaybackRate(rate)}
                  className="px-1.5 py-1 rounded-lg text-[10.5px] font-bold tabular-nums cursor-pointer"
                  style={{
                    backgroundColor: playbackRate === rate ? 'var(--accent-primary-soft)' : 'transparent',
                    color: playbackRate === rate ? 'var(--accent-primary-text)' : 'var(--text-muted)',
                  }}
                >
                  {rate}×
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Action buttons & live phase badge */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {isLoopActiveHere ? (
              <>
                <button
                  type="button"
                  onClick={togglePlayPause}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: isPlaying ? 'var(--accent-primary)' : 'var(--accent-secondary)',
                    color: isPlaying ? 'var(--accent-primary-ink)' : '#FFFFFF',
                  }}
                >
                  {isLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                  <span>{isPlaying ? 'إيقاف مؤقت' : 'متابعة'}</span>
                </button>
                <button
                  type="button"
                  onClick={stopHifzLoop}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--badge-danger-bg)',
                    color: 'var(--badge-danger-ink)',
                    border: '1px solid var(--badge-danger-border)',
                  }}
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>إيقاف كامل</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleStart}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-all hover:brightness-110"
                style={{ backgroundColor: 'var(--accent-secondary)', color: '#FFFFFF' }}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>ابدأ التكرار ({toArabicDigits(fromAyah)}–{toArabicDigits(toAyah)})</span>
              </button>
            )}

            {isLoopActiveHere && (
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold"
                style={{
                  backgroundColor: hifzLoop.phase === 'link' ? 'var(--accent-secondary-soft)' : 'var(--accent-primary-soft)',
                  color: hifzLoop.phase === 'link' ? 'var(--accent-secondary)' : 'var(--accent-primary-text)',
                  border: '1px solid var(--border-strong)',
                }}
              >
                <Volume2 className="w-3.5 h-3.5 animate-pulse" />
                <span>
                  {hifzLoop.phase === 'link'
                    ? `ربط المقطع (${toArabicDigits(hifzLoop.linkRoundDone + 1)}/${toArabicDigits(linkRepeats)})`
                    : `الآية ${toArabicDigits(activePlayingAyahNumber ?? fromAyah)} · تكرار (${toArabicDigits(hifzLoop.ayahRepeatDone + 1)}/${toArabicDigits(ayahRepeats)})`}
                </span>
              </span>
            )}
          </div>
          {advanceLabel && (
            <button
              type="button"
              onClick={() => {
                stopHifzLoop()
                onComplete({ correct: rangeAyahs.length, total: rangeAyahs.length })
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer hover:brightness-110"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{advanceLabel}</span>
            </button>
          )}
        </div>
      </section>

      {/* Highlighted Ayahs Follow-Along Panel */}
      <article
        className="rounded-[26px] p-5 sm:p-8 space-y-3"
        style={{
          background: mushafTheme.bg,
          border: `1.5px solid ${mushafTheme.border}`,
        }}
      >
        {shouldShowStaticBasmalaHeader(surah.surahNumber) && fromAyah === 1 && (
          <p className="text-center font-quran text-2xl sm:text-3xl pb-2" style={{ color: mushafTheme.accent }}>
            {BASMALA_UTHMANI}
          </p>
        )}

        <div className="space-y-3">
          {rangeAyahs.map((item) => {
            const active =
              playingSurah?.surahNumber === surah.surahNumber &&
              activePlayingAyahNumber === item.ayah.numberInSurah
            return (
              <button
                key={item.ayah.number}
                id={`hifz-audio-ayah-${item.ayah.numberInSurah}`}
                type="button"
                onClick={() => {
                  stopHifzLoop()
                  playAyahAtIndex(surah, item.indexInSurah)
                }}
                className={`w-full rounded-2xl p-4 sm:p-5 text-right transition-all duration-300 cursor-pointer flex items-start justify-between gap-3 ${
                  active ? 'scale-[1.01]' : 'hover:brightness-105'
                }`}
                style={{
                  backgroundColor: active
                    ? 'rgba(59, 163, 133, 0.2)'
                    : mushafTheme.isDark
                      ? 'rgba(255,255,255,0.035)'
                      : 'rgba(0,0,0,0.03)',
                  border: active
                    ? '1.5px solid var(--accent-secondary)'
                    : `1px solid ${mushafTheme.border}`,
                  boxShadow: active ? '0 8px 24px -12px rgba(59,163,133,0.6)' : 'none',
                }}
              >
                <p
                  className="font-quran flex-1"
                  style={{
                    fontSize: `${Math.min(36, Math.max(22, baseFontSize))}px`,
                    lineHeight: Math.max(2.05, lineHeight - 0.1),
                    color: mushafTheme.ink,
                  }}
                >
                  {item.cleanText}
                </p>
                <div className="flex flex-col items-center gap-1.5 shrink-0 pt-1">
                  <span
                    className="ayah-marker"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--accent-secondary)',
                            color: '#FFFFFF',
                            borderColor: 'var(--accent-secondary)',
                          }
                        : undefined
                    }
                  >
                    {toArabicDigits(item.ayah.numberInSurah)}
                  </span>
                  {active && isPlaying && (
                    <Volume2 className="w-4 h-4 animate-pulse" style={{ color: 'var(--accent-secondary)' }} />
                  )}
                </div>
              </button>
            )
          })}
        </div>
      </article>
    </div>
  )
}
