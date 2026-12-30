import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import {
  Loader2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
  X,
} from 'lucide-react'
import { getSettingValue, setSettingValue } from '../db/database'
import {
  getAyahAudioFallbackUrl,
  getAyahAudioUrl,
  RECITERS,
  toArabicDigits,
} from '../services/quranApi'
import type { CachedSurah, ReciterId } from '../types'

const RECITER_KEY = 'quran-reciter'

interface AudioSlot {
  audio: HTMLAudioElement
  key: string | null
  surahNumber: number | null
  ayahIndex: number | null
  globalAyahNumber: number | null
  ayahNumberInSurah: number | null
  reciter: ReciterId | null
  fallbackAttempted: boolean
  hasError: boolean
  preloadErrorHandler: (() => void) | null
}

function makeTrackKey(reciter: ReciterId, surahNumber: number, ayahIndex: number): string {
  return `${reciter}:${surahNumber}:${ayahIndex}`
}

function createAudioSlot(): AudioSlot {
  const audio = new Audio()
  audio.preload = 'auto'
  return {
    audio,
    key: null,
    surahNumber: null,
    ayahIndex: null,
    globalAyahNumber: null,
    ayahNumberInSurah: null,
    reciter: null,
    fallbackAttempted: false,
    hasError: false,
    preloadErrorHandler: null,
  }
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError'
}

function isNotAllowedError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'NotAllowedError'
}

interface QuranAudioContextValue {
  reciter: ReciterId
  playingSurah: CachedSurah | null
  playingAyahIndex: number | null
  activePlayingGlobal: number | null
  activePlayingAyahNumber: number | null
  isPlaying: boolean
  isLoading: boolean
  hasActiveTrack: boolean
  continuousMode: boolean
  repeatCount: 1 | 3 | 5 | 10
  repeatDone: number
  audioProgress: number
  playAyahAtIndex: (
    surahData: CachedSurah,
    index: number,
    reciterId?: ReciterId,
    resetRepeat?: boolean
  ) => void
  togglePlayPause: () => void
  stopAndClose: () => void
  playPrevAyah: () => void
  playNextAyah: () => void
  handleReciterChange: (next: ReciterId) => void
  toggleContinuousMode: () => void
  cycleRepeatCount: () => void
}

const QuranAudioContext = createContext<QuranAudioContextValue | null>(null)

interface QuranAudioProviderProps {
  children: React.ReactNode
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void
}

export const QuranAudioProvider: React.FC<QuranAudioProviderProps> = ({
  children,
  onNotify,
}) => {
  // Rolling 3-slot audio buffer pool: active (N) + next (N+1) + lookahead (N+2)
  const activeSlotRef = useRef<AudioSlot | null>(null)
  const nextSlotRef = useRef<AudioSlot | null>(null)
  const lookaheadSlotRef = useRef<AudioSlot | null>(null)
  const activeCleanupRef = useRef<(() => void) | null>(null)
  const playAyahAtIndexRef = useRef<
    ((surahData: CachedSurah, index: number, reciterId?: ReciterId, resetRepeat?: boolean) => void) | null
  >(null)

  const requestIdRef = useRef(0)
  const repeatDoneRef = useRef(0)
  const shouldResumeWithNewReciterRef = useRef(false)

  const [reciter, setReciter] = useState<ReciterId>('ar.alafasy')
  const [playingSurah, setPlayingSurah] = useState<CachedSurah | null>(null)
  const [playingAyahIndex, setPlayingAyahIndex] = useState<number | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [continuousMode, setContinuousMode] = useState(true)
  const [repeatCount, setRepeatCount] = useState<1 | 3 | 5 | 10>(1)
  const [repeatDone, setRepeatDone] = useState(0)
  const [audioProgress, setAudioProgress] = useState(0)

  // Refs for latest values inside native audio event listeners
  const stateRef = useRef({
    playingSurah,
    playingAyahIndex,
    continuousMode,
    repeatCount,
    reciter,
  })
  useEffect(() => {
    stateRef.current = {
      playingSurah,
      playingAyahIndex,
      continuousMode,
      repeatCount,
      reciter,
    }
  }, [playingSurah, playingAyahIndex, continuousMode, repeatCount, reciter])

  // Load saved reciter once
  useEffect(() => {
    let active = true
    void getSettingValue<ReciterId>(RECITER_KEY, 'ar.alafasy').then((saved) => {
      if (active && saved) {
        setReciter(saved)
        stateRef.current.reciter = saved
      }
    })
    return () => {
      active = false
    }
  }, [])

  const detachPreloadListener = useCallback((slot: AudioSlot) => {
    if (slot.preloadErrorHandler) {
      slot.audio.removeEventListener('error', slot.preloadErrorHandler)
      slot.preloadErrorHandler = null
    }
  }, [])

  const detachActiveListeners = useCallback(() => {
    if (activeCleanupRef.current) {
      activeCleanupRef.current()
      activeCleanupRef.current = null
    }
  }, [])

  const resetSlot = useCallback(
    (slot: AudioSlot) => {
      detachPreloadListener(slot)
      if (activeSlotRef.current === slot) {
        detachActiveListeners()
      }
      slot.audio.pause()
      try {
        slot.audio.currentTime = 0
      } catch {
        // ignore if media not ready
      }
      slot.audio.removeAttribute('src')
      slot.audio.load()
      slot.key = null
      slot.surahNumber = null
      slot.ayahIndex = null
      slot.globalAyahNumber = null
      slot.ayahNumberInSurah = null
      slot.reciter = null
      slot.fallbackAttempted = false
      slot.hasError = false
    },
    [detachActiveListeners, detachPreloadListener]
  )

  const ensureSlots = useCallback(() => {
    if (!activeSlotRef.current) activeSlotRef.current = createAudioSlot()
    if (!nextSlotRef.current) nextSlotRef.current = createAudioSlot()
    if (!lookaheadSlotRef.current) lookaheadSlotRef.current = createAudioSlot()
    return {
      active: activeSlotRef.current,
      next: nextSlotRef.current,
      lookahead: lookaheadSlotRef.current,
    }
  }, [])

  const clearPreloadBuffers = useCallback(() => {
    if (nextSlotRef.current) resetSlot(nextSlotRef.current)
    if (lookaheadSlotRef.current) resetSlot(lookaheadSlotRef.current)
  }, [resetSlot])

  const preloadIntoSlot = useCallback(
    (slot: AudioSlot, surahData: CachedSurah, index: number, targetReciter: ReciterId) => {
      const ayah = surahData.ayahs[index]
      if (!ayah) {
        if (slot.key !== null || slot.audio.getAttribute('src')) {
          resetSlot(slot)
        }
        return
      }

      const desiredKey = makeTrackKey(targetReciter, surahData.surahNumber, index)
      if (
        slot.key === desiredKey &&
        !slot.hasError &&
        !slot.audio.error &&
        slot.audio.getAttribute('src')
      ) {
        return
      }

      resetSlot(slot)
      slot.key = desiredKey
      slot.surahNumber = surahData.surahNumber
      slot.ayahIndex = index
      slot.globalAyahNumber = ayah.number
      slot.ayahNumberInSurah = ayah.numberInSurah
      slot.reciter = targetReciter
      slot.fallbackAttempted = false
      slot.hasError = false
      slot.audio.preload = 'auto'

      const onPreloadError = () => {
        if (slot.key !== desiredKey || activeSlotRef.current === slot) return
        if (!slot.audio.getAttribute('src')) return
        if (!slot.fallbackAttempted) {
          slot.fallbackAttempted = true
          slot.audio.src = getAyahAudioFallbackUrl(
            targetReciter,
            ayah.number,
            surahData.surahNumber,
            ayah.numberInSurah
          )
          slot.audio.load()
        } else {
          slot.hasError = true
        }
      }

      slot.preloadErrorHandler = onPreloadError
      slot.audio.addEventListener('error', onPreloadError)
      slot.audio.src = getAyahAudioUrl(targetReciter, ayah.number)
      slot.audio.load()
    },
    [resetSlot]
  )

  const syncPreloadBuffers = useCallback(
    (surahData: CachedSurah, currentIndex: number, targetReciter: ReciterId) => {
      if (!stateRef.current.continuousMode) {
        clearPreloadBuffers()
        return
      }
      const { next, lookahead } = ensureSlots()
      preloadIntoSlot(next, surahData, currentIndex + 1, targetReciter)
      preloadIntoSlot(lookahead, surahData, currentIndex + 2, targetReciter)
    },
    [clearPreloadBuffers, ensureSlots, preloadIntoSlot]
  )

  const attachActiveListeners = useCallback(
    (slot: AudioSlot) => {
      detachActiveListeners()
      const { audio } = slot

      const onTimeUpdate = () => {
        if (activeSlotRef.current !== slot) return
        if (audio.duration && Number.isFinite(audio.duration)) {
          setAudioProgress(Math.min(100, (audio.currentTime / audio.duration) * 100))
        }
      }
      const onPlay = () => {
        if (activeSlotRef.current !== slot) return
        setIsPlaying(true)
      }
      const onPlaying = () => {
        if (activeSlotRef.current !== slot) return
        setIsLoading(false)
        setIsPlaying(true)
        const {
          playingSurah: curSurah,
          playingAyahIndex: curIdx,
          reciter: curReciter,
        } = stateRef.current
        if (curSurah && curIdx !== null) {
          syncPreloadBuffers(curSurah, curIdx, curReciter)
        }
      }
      const onWaiting = () => {
        if (activeSlotRef.current !== slot) return
        if (!audio.paused) setIsLoading(true)
      }
      const onPause = () => {
        if (activeSlotRef.current !== slot) return
        // Avoid flickering paused state during intentional src swap or natural ended boundary
        if (audio.getAttribute('src') && !audio.ended) {
          setIsPlaying(false)
          setIsLoading(false)
        }
      }
      const onEnded = () => {
        if (activeSlotRef.current !== slot) return
        const {
          playingSurah: curSurah,
          playingAyahIndex: curIdx,
          continuousMode: isContinuous,
          repeatCount: curRepeat,
          reciter: curReciter,
        } = stateRef.current

        if (curSurah && curIdx !== null && curRepeat > 1) {
          const nextCount = repeatDoneRef.current + 1
          if (nextCount < curRepeat) {
            repeatDoneRef.current = nextCount
            setRepeatDone(nextCount)
            const reqId = ++requestIdRef.current
            audio.currentTime = 0
            audio.play().catch((err: unknown) => {
              if (requestIdRef.current !== reqId || isAbortError(err)) return
              setIsPlaying(false)
            })
            return
          }
          repeatDoneRef.current = 0
          setRepeatDone(0)
        }

        if (isContinuous && curSurah && curIdx !== null) {
          if (curIdx + 1 < curSurah.ayahs.length) {
            playAyahAtIndexRef.current?.(curSurah, curIdx + 1, curReciter, true)
            return
          }
        }

        setIsLoading(false)
        setIsPlaying(false)
        setAudioProgress(100)
      }
      const onError = () => {
        if (activeSlotRef.current !== slot) return
        if (!audio.getAttribute('src')) return
        const {
          playingSurah: curSurah,
          playingAyahIndex: curIdx,
          reciter: curReciter,
        } = stateRef.current
        if (!slot.fallbackAttempted && curSurah && curIdx !== null) {
          const ayah = curSurah.ayahs[curIdx]
          if (ayah) {
            slot.fallbackAttempted = true
            const reqId = ++requestIdRef.current
            audio.src = getAyahAudioFallbackUrl(
              curReciter,
              ayah.number,
              curSurah.surahNumber,
              ayah.numberInSurah
            )
            audio.load()
            audio
              .play()
              .then(() => {
                if (requestIdRef.current !== reqId) return
                setIsLoading(false)
                setIsPlaying(true)
                syncPreloadBuffers(curSurah, curIdx, curReciter)
              })
              .catch((err: unknown) => {
                if (requestIdRef.current !== reqId || isAbortError(err)) return
                setIsLoading(false)
                setIsPlaying(false)
              })
            return
          }
        }
        slot.hasError = true
        setIsLoading(false)
        setIsPlaying(false)
      }

      audio.addEventListener('timeupdate', onTimeUpdate)
      audio.addEventListener('play', onPlay)
      audio.addEventListener('playing', onPlaying)
      audio.addEventListener('waiting', onWaiting)
      audio.addEventListener('pause', onPause)
      audio.addEventListener('ended', onEnded)
      audio.addEventListener('error', onError)

      activeCleanupRef.current = () => {
        audio.removeEventListener('timeupdate', onTimeUpdate)
        audio.removeEventListener('play', onPlay)
        audio.removeEventListener('playing', onPlaying)
        audio.removeEventListener('waiting', onWaiting)
        audio.removeEventListener('pause', onPause)
        audio.removeEventListener('ended', onEnded)
        audio.removeEventListener('error', onError)
      }
    },
    [detachActiveListeners, syncPreloadBuffers]
  )

  const playAyahAtIndex = useCallback(
    (
      surahData: CachedSurah,
      index: number,
      reciterId?: ReciterId,
      resetRepeat = true
    ) => {
      const ayah = surahData.ayahs[index]
      if (!ayah) return

      const targetReciter = reciterId ?? stateRef.current.reciter
      const reqId = ++requestIdRef.current
      shouldResumeWithNewReciterRef.current = false

      if (resetRepeat) {
        repeatDoneRef.current = 0
        setRepeatDone(0)
      }

      // Sync refs immediately so back-to-back native audio events see the new position
      stateRef.current.playingSurah = surahData
      stateRef.current.playingAyahIndex = index
      stateRef.current.reciter = targetReciter

      setPlayingSurah(surahData)
      setPlayingAyahIndex(index)
      setAudioProgress(0)

      const slots = ensureSlots()
      const desiredKey = makeTrackKey(targetReciter, surahData.surahNumber, index)
      const isReusable = (slot: AudioSlot) =>
        slot.key === desiredKey &&
        !slot.hasError &&
        !slot.audio.error &&
        Boolean(slot.audio.getAttribute('src'))

      const playWithFallback = (
        slot: AudioSlot,
        unlockedRecycleSlot: AudioSlot | null
      ) => {
        const startFallback = () => {
          if (slot.fallbackAttempted) {
            slot.hasError = true
            setIsLoading(false)
            setIsPlaying(false)
            onNotify('تعذر تشغيل التلاوة الصوتية حالياً.', 'error')
            return
          }
          slot.fallbackAttempted = true
          const fallbackUrl = getAyahAudioFallbackUrl(
            targetReciter,
            ayah.number,
            surahData.surahNumber,
            ayah.numberInSurah
          )
          detachActiveListeners()
          slot.audio.pause()
          slot.audio.src = fallbackUrl
          slot.audio.load()
          attachActiveListeners(slot)
          slot.audio
            .play()
            .then(() => {
              if (requestIdRef.current !== reqId) return
              setIsLoading(false)
              setIsPlaying(true)
              syncPreloadBuffers(surahData, index, targetReciter)
            })
            .catch((fallbackErr: unknown) => {
              if (requestIdRef.current !== reqId || isAbortError(fallbackErr)) return
              slot.hasError = true
              setIsLoading(false)
              setIsPlaying(false)
              onNotify('تعذر تشغيل التلاوة الصوتية حالياً.', 'error')
            })
        }

        const playPromise = slot.audio.play()
        if (playPromise) {
          playPromise
            .then(() => {
              if (requestIdRef.current !== reqId) return
              setIsLoading(false)
              setIsPlaying(true)
              syncPreloadBuffers(surahData, index, targetReciter)
            })
            .catch((err: unknown) => {
              if (requestIdRef.current !== reqId || isAbortError(err)) return
              // On strict mobile autoplay policies, a newly swapped Audio element may be rejected
              // inside onended; retry on the previously user-unlocked element (now warm in HTTP cache).
              if (
                isNotAllowedError(err) &&
                unlockedRecycleSlot &&
                unlockedRecycleSlot === lookaheadSlotRef.current &&
                !unlockedRecycleSlot.audio.getAttribute('src')
              ) {
                const retryUrl =
                  slot.audio.getAttribute('src') || getAyahAudioUrl(targetReciter, ayah.number)
                const wasFallbackAttempted = slot.fallbackAttempted
                resetSlot(slot)
                activeSlotRef.current = unlockedRecycleSlot
                lookaheadSlotRef.current = slot
                unlockedRecycleSlot.key = desiredKey
                unlockedRecycleSlot.surahNumber = surahData.surahNumber
                unlockedRecycleSlot.ayahIndex = index
                unlockedRecycleSlot.globalAyahNumber = ayah.number
                unlockedRecycleSlot.ayahNumberInSurah = ayah.numberInSurah
                unlockedRecycleSlot.reciter = targetReciter
                unlockedRecycleSlot.fallbackAttempted = wasFallbackAttempted
                unlockedRecycleSlot.hasError = false
                unlockedRecycleSlot.audio.preload = 'auto'
                unlockedRecycleSlot.audio.src = retryUrl
                unlockedRecycleSlot.audio.load()
                attachActiveListeners(unlockedRecycleSlot)
                playWithFallback(unlockedRecycleSlot, null)
                return
              }
              startFallback()
            })
        } else {
          syncPreloadBuffers(surahData, index, targetReciter)
        }
      }

      // Fast path 1: N+1 hit — zero-gap promotion from secondary preload buffer
      if (isReusable(slots.next)) {
        const oldActive = slots.active
        const promoted = slots.next
        const remaining = slots.lookahead

        detachActiveListeners()
        detachPreloadListener(promoted)

        activeSlotRef.current = promoted
        nextSlotRef.current = remaining
        lookaheadSlotRef.current = oldActive

        resetSlot(oldActive)

        if (promoted.audio.currentTime !== 0) {
          try {
            promoted.audio.currentTime = 0
          } catch {
            // ignore if media not seekable yet
          }
        }

        const isBuffered = promoted.audio.readyState >= 3
        if (isBuffered) {
          setIsLoading(false)
          setIsPlaying(true)
        } else {
          setIsPlaying(false)
          setIsLoading(true)
        }

        attachActiveListeners(promoted)
        playWithFallback(promoted, oldActive)
        return
      }

      // Fast path 2: N+2 hit (e.g. user jumped two ayahs ahead)
      if (isReusable(slots.lookahead)) {
        const oldActive = slots.active
        const oldNext = slots.next
        const promoted = slots.lookahead

        detachActiveListeners()
        detachPreloadListener(promoted)

        activeSlotRef.current = promoted
        nextSlotRef.current = oldActive
        lookaheadSlotRef.current = oldNext

        resetSlot(oldActive)
        resetSlot(oldNext)

        if (promoted.audio.currentTime !== 0) {
          try {
            promoted.audio.currentTime = 0
          } catch {
            // ignore if media not seekable yet
          }
        }

        const isBuffered = promoted.audio.readyState >= 3
        if (isBuffered) {
          setIsLoading(false)
          setIsPlaying(true)
        } else {
          setIsPlaying(false)
          setIsLoading(true)
        }

        attachActiveListeners(promoted)
        playWithFallback(promoted, oldActive)
        return
      }

      // Cold start / reciter change / jump: release all old preload buffers and load fresh
      clearPreloadBuffers()
      resetSlot(slots.active)

      slots.active.key = desiredKey
      slots.active.surahNumber = surahData.surahNumber
      slots.active.ayahIndex = index
      slots.active.globalAyahNumber = ayah.number
      slots.active.ayahNumberInSurah = ayah.numberInSurah
      slots.active.reciter = targetReciter
      slots.active.fallbackAttempted = false
      slots.active.hasError = false
      slots.active.audio.preload = 'auto'

      setIsPlaying(false)
      setIsLoading(true)

      attachActiveListeners(slots.active)
      slots.active.audio.src = getAyahAudioUrl(targetReciter, ayah.number)
      slots.active.audio.load()
      playWithFallback(slots.active, null)
    },
    [
      attachActiveListeners,
      clearPreloadBuffers,
      detachActiveListeners,
      detachPreloadListener,
      ensureSlots,
      onNotify,
      resetSlot,
      syncPreloadBuffers,
    ]
  )

  useEffect(() => {
    playAyahAtIndexRef.current = playAyahAtIndex
  }, [playAyahAtIndex])

  const togglePlayPause = useCallback(() => {
    const { playingSurah: curSurah, playingAyahIndex: curIdx, reciter: curReciter } = stateRef.current
    if (!curSurah || curIdx === null) return

    const { active } = ensureSlots()
    if (isPlaying || isLoading) {
      // Invalidate any pending play/fallback promise from starting after pause
      requestIdRef.current += 1
      active.audio.pause()
      setIsLoading(false)
      setIsPlaying(false)
      return
    }

    // If reciter changed while paused, or track ended / has no src, start fresh
    if (
      shouldResumeWithNewReciterRef.current ||
      !active.audio.getAttribute('src') ||
      active.audio.ended ||
      active.hasError
    ) {
      playAyahAtIndex(curSurah, curIdx, curReciter, false)
      return
    }

    const reqId = ++requestIdRef.current
    setIsLoading(true)
    const playPromise = active.audio.play()
    if (playPromise) {
      playPromise
        .then(() => {
          if (requestIdRef.current !== reqId) return
          setIsLoading(false)
          setIsPlaying(true)
          syncPreloadBuffers(curSurah, curIdx, curReciter)
        })
        .catch((err: unknown) => {
          if (requestIdRef.current !== reqId || isAbortError(err)) return
          setIsLoading(false)
          setIsPlaying(false)
          onNotify('تعذر استئناف التلاوة الصوتية.', 'error')
        })
    }
  }, [ensureSlots, isLoading, isPlaying, onNotify, playAyahAtIndex, syncPreloadBuffers])

  const stopAndClose = useCallback(() => {
    requestIdRef.current += 1
    shouldResumeWithNewReciterRef.current = false
    repeatDoneRef.current = 0

    detachActiveListeners()
    if (activeSlotRef.current) resetSlot(activeSlotRef.current)
    clearPreloadBuffers()

    stateRef.current.playingSurah = null
    stateRef.current.playingAyahIndex = null

    setIsPlaying(false)
    setIsLoading(false)
    setPlayingSurah(null)
    setPlayingAyahIndex(null)
    setAudioProgress(0)
    setRepeatDone(0)
  }, [clearPreloadBuffers, detachActiveListeners, resetSlot])

  const playPrevAyah = useCallback(() => {
    const { playingSurah: curSurah, playingAyahIndex: curIdx } = stateRef.current
    if (!curSurah || curIdx === null || curIdx <= 0) return
    playAyahAtIndex(curSurah, curIdx - 1)
  }, [playAyahAtIndex])

  const playNextAyah = useCallback(() => {
    const { playingSurah: curSurah, playingAyahIndex: curIdx } = stateRef.current
    if (!curSurah || curIdx === null || curIdx >= curSurah.ayahs.length - 1) return
    playAyahAtIndex(curSurah, curIdx + 1)
  }, [playAyahAtIndex])

  const handleReciterChange = useCallback(
    (next: ReciterId) => {
      setReciter(next)
      stateRef.current.reciter = next
      void setSettingValue(RECITER_KEY, next)
      // Stop and release any preloaded buffers belonging to the previous reciter
      clearPreloadBuffers()

      const { playingSurah: curSurah, playingAyahIndex: curIdx } = stateRef.current
      if (curSurah && curIdx !== null) {
        const activeEl = activeSlotRef.current?.audio
        const activelyPlaying =
          isPlaying ||
          isLoading ||
          Boolean(activeEl && activeEl.getAttribute('src') && !activeEl.paused && !activeEl.ended)
        if (activelyPlaying) {
          playAyahAtIndex(curSurah, curIdx, next, false)
        } else {
          shouldResumeWithNewReciterRef.current = true
        }
      }
    },
    [clearPreloadBuffers, isLoading, isPlaying, playAyahAtIndex]
  )

  const toggleContinuousMode = useCallback(() => {
    setContinuousMode((v) => {
      const next = !v
      stateRef.current.continuousMode = next
      const {
        playingSurah: curSurah,
        playingAyahIndex: curIdx,
        reciter: curReciter,
      } = stateRef.current
      if (next && curSurah && curIdx !== null) {
        syncPreloadBuffers(curSurah, curIdx, curReciter)
      } else if (!next) {
        clearPreloadBuffers()
      }
      return next
    })
  }, [clearPreloadBuffers, syncPreloadBuffers])

  const cycleRepeatCount = useCallback(() => {
    setRepeatCount((prev) => {
      const seq: Array<1 | 3 | 5 | 10> = [1, 3, 5, 10]
      const next = seq[(seq.indexOf(prev) + 1) % seq.length]
      repeatDoneRef.current = 0
      setRepeatDone(0)
      onNotify(
        next === 1
          ? 'أُوقف تكرار الآية'
          : `سيتم تكرار كل آية ${next} مرات للحفظ`,
        'info'
      )
      return next
    })
  }, [onNotify])

  // Initialize audio slots and clean up all buffers on unmount
  useEffect(() => {
    ensureSlots()
    return () => {
      requestIdRef.current += 1
      detachActiveListeners()
      if (activeSlotRef.current) resetSlot(activeSlotRef.current)
      clearPreloadBuffers()
    }
  }, [clearPreloadBuffers, detachActiveListeners, ensureSlots, resetSlot])

  const activePlayingAyah =
    playingSurah && playingAyahIndex !== null
      ? playingSurah.ayahs[playingAyahIndex] ?? null
      : null

  return (
    <QuranAudioContext.Provider
      value={{
        reciter,
        playingSurah,
        playingAyahIndex,
        activePlayingGlobal: activePlayingAyah?.number ?? null,
        activePlayingAyahNumber: activePlayingAyah?.numberInSurah ?? null,
        isPlaying,
        isLoading,
        hasActiveTrack: Boolean(playingSurah && playingAyahIndex !== null),
        continuousMode,
        repeatCount,
        repeatDone,
        audioProgress,
        playAyahAtIndex,
        togglePlayPause,
        stopAndClose,
        playPrevAyah,
        playNextAyah,
        handleReciterChange,
        toggleContinuousMode,
        cycleRepeatCount,
      }}
    >
      {children}
    </QuranAudioContext.Provider>
  )
}

export function useQuranAudio(): QuranAudioContextValue {
  const ctx = useContext(QuranAudioContext)
  if (!ctx) {
    throw new Error('useQuranAudio must be used within a QuranAudioProvider')
  }
  return ctx
}

interface QuranMiniAudioPlayerProps {
  onJumpToAyah?: (surahNumber: number, ayahNumber: number) => void
}

/**
 * Global sticky mini audio player bar pinned to the bottom of the screen.
 * Persists across scrolling and switching between sections until explicitly stopped.
 */
export const QuranMiniAudioPlayer: React.FC<QuranMiniAudioPlayerProps> = ({
  onJumpToAyah,
}) => {
  const {
    reciter,
    playingSurah,
    playingAyahIndex,
    isPlaying,
    isLoading,
    continuousMode,
    repeatCount,
    repeatDone,
    audioProgress,
    togglePlayPause,
    stopAndClose,
    playPrevAyah,
    playNextAyah,
    handleReciterChange,
    toggleContinuousMode,
    cycleRepeatCount,
  } = useQuranAudio()

  if (!playingSurah || playingAyahIndex === null) return null

  const currentAyah = playingSurah.ayahs[playingAyahIndex]
  const ayahNum = currentAyah?.numberInSurah ?? 1
  const canPrev = playingAyahIndex > 0
  const canNext = playingAyahIndex < playingSurah.ayahs.length - 1

  return (
    <aside
      role="region"
      aria-label="مشغّل صوت القرآن الكريم"
      dir="rtl"
      className="fixed bottom-[calc(5.1rem+env(safe-area-inset-bottom,0px))] md:bottom-4 inset-x-2.5 sm:inset-x-4 z-[45] max-w-4xl mx-auto surface-glass rounded-2xl overflow-hidden animate-slide-up"
      style={{
        boxShadow: '0 20px 50px -12px rgba(0, 0, 0, 0.72), 0 0 0 1px var(--border-strong)',
        border: '1px solid var(--border-strong)',
        backdropFilter: 'blur(18px)',
        WebkitBackdropFilter: 'blur(18px)',
      }}
    >
      {/* Top progress bar */}
      <div className="h-[3px] w-full" style={{ backgroundColor: 'var(--track-subtle)' }}>
        <div
          className="h-full transition-all duration-150"
          style={{
            width: `${audioProgress}%`,
            background: isPlaying
              ? 'linear-gradient(90deg, var(--accent-secondary), var(--accent-primary))'
              : 'var(--accent-primary)',
          }}
        />
      </div>

      <div className="px-3 sm:px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        {/* Track Info (Surah name, Ayah number, Reciter) */}
        <div className="flex items-center justify-between sm:justify-start gap-2.5 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: isPlaying
                  ? 'var(--accent-secondary-soft)'
                  : 'var(--accent-primary-soft)',
                color: isPlaying ? 'var(--accent-secondary)' : 'var(--accent-primary)',
                border: isPlaying
                  ? '1px solid rgba(59, 163, 133, 0.4)'
                  : '1px solid var(--border-strong)',
              }}
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isPlaying ? (
                <Volume2 className="w-4 h-4 animate-pulse" />
              ) : (
                <Pause className="w-4 h-4" />
              )}
              {isPlaying && !isLoading && (
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#3BA385] ring-2 ring-[var(--bg-elevated)]" />
              )}
            </div>

            <div className="min-w-0">
              <button
                type="button"
                onClick={() => onJumpToAyah?.(playingSurah.surahNumber, ayahNum)}
                className="block text-right text-xs sm:text-[13px] font-bold truncate cursor-pointer hover:underline max-w-full"
                style={{ color: 'var(--text-primary)' }}
                title="الانتقال إلى هذه الآية في المصحف"
              >
                {playingSurah.meta.name} · آية {toArabicDigits(ayahNum)}
                {repeatCount > 1 && (
                  <span
                    className="mr-1.5 text-[10px] font-bold"
                    style={{ color: 'var(--accent-secondary)' }}
                  >
                    (تكرار {repeatDone + 1}/{repeatCount})
                  </span>
                )}
              </button>
              <div className="flex items-center gap-2">
                <span
                  className="text-[10px] font-medium shrink-0"
                  style={{
                    color: isLoading
                      ? 'var(--accent-primary)'
                      : isPlaying
                        ? 'var(--accent-secondary)'
                        : 'var(--text-muted)',
                  }}
                >
                  {isLoading ? 'جارٍ التحميل...' : isPlaying ? 'قيد التلاوة' : 'متوقف مؤقتاً'}
                </span>
                <span className="opacity-30 text-[10px]">·</span>
                <select
                  value={reciter}
                  onChange={(e) => handleReciterChange(e.target.value as ReciterId)}
                  aria-label="اختيار القارئ"
                  className="bg-transparent text-[10.5px] sm:text-[11px] font-medium outline-none cursor-pointer truncate max-w-[175px] sm:max-w-[240px]"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  {RECITERS.map((r) => (
                    <option
                      key={r.id}
                      value={r.id}
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      الشيخ {r.name} ({r.style})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Mobile-only compact close/stop X indicator is replaced by the labeled button row below */}
        </div>

        {/* Playback Controls: Clear Pause/Play & Stop/Close */}
        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5 shrink-0">
          {/* Secondary controls */}
          <div className="flex items-center gap-0.5 sm:gap-1">
            <button
              type="button"
              onClick={cycleRepeatCount}
              title="تكرار الآية للحفظ (3 / 5 / 10 مرات)"
              aria-label={`تكرار الآية ${repeatCount} مرات`}
              className="inline-flex items-center gap-0.5 px-1.5 sm:px-2 py-1.5 min-h-[36px] rounded-xl text-[10.5px] font-bold cursor-pointer transition-colors"
              style={{
                color: repeatCount > 1 ? 'var(--accent-primary)' : 'var(--text-muted)',
                backgroundColor: repeatCount > 1 ? 'var(--accent-primary-soft)' : 'transparent',
                border:
                  repeatCount > 1
                    ? '1px solid var(--border-strong)'
                    : '1px solid transparent',
              }}
            >
              <Repeat1 className="w-3.5 h-3.5" />
              <span>{repeatCount}×</span>
            </button>

            <button
              type="button"
              onClick={toggleContinuousMode}
              title="متابعة السورة تلقائياً"
              aria-label={continuousMode ? 'إيقاف المتابعة التلقائية' : 'تفعيل المتابعة التلقائية'}
              className="p-1.5 sm:p-2 min-h-[36px] min-w-[32px] sm:min-w-[36px] flex items-center justify-center rounded-xl cursor-pointer transition-colors"
              style={{
                color: continuousMode ? 'var(--accent-secondary)' : 'var(--text-muted)',
                backgroundColor: continuousMode
                  ? 'var(--accent-secondary-soft)'
                  : 'transparent',
              }}
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              disabled={!canPrev}
              onClick={playPrevAyah}
              className="p-1.5 min-h-[36px] min-w-[32px] flex items-center justify-center rounded-xl cursor-pointer disabled:opacity-30 transition-colors hover:bg-white/5"
              style={{ color: 'var(--text-primary)' }}
              aria-label="الآية السابقة"
              title="الآية السابقة"
            >
              <SkipForward className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={!canNext}
              onClick={playNextAyah}
              className="p-1.5 min-h-[36px] min-w-[32px] flex items-center justify-center rounded-xl cursor-pointer disabled:opacity-30 transition-colors hover:bg-white/5"
              style={{ color: 'var(--text-primary)' }}
              aria-label="الآية التالية"
              title="الآية التالية"
            >
              <SkipBack className="w-4 h-4" />
            </button>
          </div>

          {/* Primary prominent controls: Pause/Play + Stop & Close */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlayPause}
              className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 min-h-[38px] rounded-xl text-xs font-bold cursor-pointer transition-all active:scale-95 hover:brightness-110 shrink-0"
              style={{
                backgroundColor: isPlaying
                  ? 'var(--accent-primary)'
                  : 'var(--accent-secondary)',
                color: isPlaying ? 'var(--accent-primary-ink)' : '#FFFFFF',
                boxShadow: '0 6px 18px -6px rgba(0, 0, 0, 0.45)',
              }}
              aria-label={isPlaying ? 'إيقاف مؤقت للتلاوة' : 'تشغيل التلاوة'}
            >
              {isLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current" />
              )}
              <span>{isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}</span>
            </button>

            <button
              type="button"
              onClick={stopAndClose}
              className="inline-flex items-center justify-center gap-1 px-2.5 sm:px-3 min-h-[38px] rounded-xl text-xs font-bold cursor-pointer transition-all active:scale-95 hover:brightness-110 shrink-0"
              style={{
                backgroundColor: 'var(--badge-danger-bg)',
                color: 'var(--badge-danger-ink)',
                border: '1px solid var(--badge-danger-border)',
              }}
              aria-label="إيقاف كامل وإغلاق المشغّل"
              title="إيقاف التلاوة نهائياً وإغلاق الشريط"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>إيقاف</span>
              <X className="w-3.5 h-3.5 opacity-80" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  )
}
