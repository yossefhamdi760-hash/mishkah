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
  getAyahAudioCorsUrl,
  getAyahAudioUrl,
  RECITERS,
  toArabicDigits,
} from '../services/quranApi'
import { getCachedAudioBlobUrl } from '../services/offlineCache'
import type { CachedSurah, HifzLoopConfig, ReciterId } from '../types'

const RECITER_KEY = 'quran-reciter'
const PLAYBACK_RATE_KEY = 'quran-playback-rate'

export type PlaybackRate = 0.75 | 1 | 1.25 | 1.5
export const PLAYBACK_RATES: PlaybackRate[] = [0.75, 1, 1.25, 1.5]

export interface HifzLoopStatus {
  active: boolean
  config: HifzLoopConfig | null
  phase: 'idle' | 'ayah' | 'link' | 'completed'
  ayahRepeatDone: number
  linkRoundDone: number
  completedNonce: number
}

// Batch preloading configuration: preload 5 ayahs ahead, refill when fewer than 3 remain
const PRELOAD_BATCH_SIZE = 5
const PRELOAD_REFILL_THRESHOLD = 3
// Max time to wait on an in-flight Blob fetch before falling back to direct streaming
const IN_FLIGHT_WAIT_TIMEOUT_MS = 2500

type CacheEntryStatus = 'loading' | 'ready' | 'error'

interface AyahBlobCacheEntry {
  key: string
  surahNumber: number
  ayahIndex: number
  globalAyahNumber: number
  ayahNumberInSurah: number
  reciter: ReciterId
  corsUrl: string
  status: CacheEntryStatus
  blobUrl: string | null
  controller: AbortController | null
  promise: Promise<string>
  resolve: (blobUrl: string) => void
  reject: (err: unknown) => void
  epoch: number
}

interface ActiveDirectPlayback {
  key: string
  urls: string[]
  urlIndex: number
  isBlob: boolean
  blobKey: string | null
}

function makeTrackKey(reciter: ReciterId, surahNumber: number, ayahIndex: number): string {
  return `${reciter}:${surahNumber}:${ayahIndex}`
}

function createAudioElement(): HTMLAudioElement {
  const audio = new Audio()
  audio.preload = 'auto'
  return audio
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError'
}

function isNotAllowedError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'NotAllowedError'
}

function waitForBlobWithTimeout(
  promise: Promise<string>,
  timeoutMs: number
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('IN_FLIGHT_TIMEOUT'))
    }, timeoutMs)
    promise.then(
      (blobUrl) => {
        window.clearTimeout(timer)
        resolve(blobUrl)
      },
      (err: unknown) => {
        window.clearTimeout(timer)
        reject(err)
      }
    )
  })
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
  playbackRate: PlaybackRate
  hifzLoop: HifzLoopStatus
  playAyahAtIndex: (
    surahData: CachedSurah,
    index: number,
    reciterId?: ReciterId,
    resetRepeat?: boolean,
    preserveHifzLoop?: boolean
  ) => void
  startHifzLoop: (surahData: CachedSurah, config: HifzLoopConfig) => void
  stopHifzLoop: () => void
  setPlaybackRate: (rate: PlaybackRate) => void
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
  // Single reusable unlocked HTMLAudioElement for reliable mobile autoplay & minimal RAM
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const activeCleanupRef = useRef<(() => void) | null>(null)

  // Local Blob Cache Map (key -> entry with in-flight promise, AbortController, and blob: URL)
  const blobCacheRef = useRef<Map<string, AyahBlobCacheEntry>>(new Map())
  const preloadQueueRef = useRef<string[]>([])
  const queueRunningRef = useRef(false)
  const cacheEpochRef = useRef(0)

  // Track which Blob key / direct fallback URLs are currently bound to audio.src
  const activeBlobKeyRef = useRef<string | null>(null)
  const activePlaybackRef = useRef<ActiveDirectPlayback | null>(null)
  const isSwappingRef = useRef(false)

  const playAyahAtIndexRef = useRef<
    ((surahData: CachedSurah, index: number, reciterId?: ReciterId, resetRepeat?: boolean, preserveHifzLoop?: boolean) => void) | null
  >(null)

  const requestIdRef = useRef(0)
  const repeatDoneRef = useRef(0)
  const shouldResumeWithNewReciterRef = useRef(false)

  const [reciter, setReciter] = useState<ReciterId>('ar.alafasy')
  const [playbackRate, setPlaybackRateState] = useState<PlaybackRate>(1)
  const [playingSurah, setPlayingSurah] = useState<CachedSurah | null>(null)
  const [playingAyahIndex, setPlayingAyahIndex] = useState<number | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [continuousMode, setContinuousMode] = useState(true)
  const [repeatCount, setRepeatCount] = useState<1 | 3 | 5 | 10>(1)
  const [repeatDone, setRepeatDone] = useState(0)
  const [audioProgress, setAudioProgress] = useState(0)
  const [hifzLoop, setHifzLoop] = useState<HifzLoopStatus>({
    active: false,
    config: null,
    phase: 'idle',
    ayahRepeatDone: 0,
    linkRoundDone: 0,
    completedNonce: 0,
  })
  const hifzLoopRef = useRef<HifzLoopStatus>(hifzLoop)

  // Refs for latest values inside native audio event listeners & async callbacks
  const stateRef = useRef({
    playingSurah,
    playingAyahIndex,
    continuousMode,
    repeatCount,
    reciter,
    playbackRate,
  })
  useEffect(() => {
    stateRef.current = {
      playingSurah,
      playingAyahIndex,
      continuousMode,
      repeatCount,
      reciter,
      playbackRate,
    }
  }, [playingSurah, playingAyahIndex, continuousMode, repeatCount, reciter, playbackRate])

  useEffect(() => {
    hifzLoopRef.current = hifzLoop
  }, [hifzLoop])

  // Load saved reciter and playback speed once
  useEffect(() => {
    let active = true
    void Promise.all([
      getSettingValue<ReciterId>(RECITER_KEY, 'ar.alafasy'),
      getSettingValue<PlaybackRate>(PLAYBACK_RATE_KEY, 1),
    ]).then(([savedReciter, savedRate]) => {
      if (!active) return
      if (savedReciter) {
        setReciter(savedReciter)
        stateRef.current.reciter = savedReciter
      }
      if (savedRate && PLAYBACK_RATES.includes(savedRate)) {
        setPlaybackRateState(savedRate)
        stateRef.current.playbackRate = savedRate
        if (audioRef.current) {
          audioRef.current.defaultPlaybackRate = savedRate
          audioRef.current.playbackRate = savedRate
        }
      }
    })
    return () => {
      active = false
    }
  }, [])

  const detachActiveListeners = useCallback(() => {
    if (activeCleanupRef.current) {
      activeCleanupRef.current()
      activeCleanupRef.current = null
    }
  }, [])

  const ensureAudioElement = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = createAudioElement()
      const rate = stateRef.current.playbackRate || 1
      audioRef.current.defaultPlaybackRate = rate
      audioRef.current.playbackRate = rate
    }
    return audioRef.current
  }, [])

  const setPlaybackRate = useCallback((rate: PlaybackRate) => {
    setPlaybackRateState(rate)
    stateRef.current.playbackRate = rate
    void setSettingValue(PLAYBACK_RATE_KEY, rate)
    if (audioRef.current) {
      audioRef.current.defaultPlaybackRate = rate
      audioRef.current.playbackRate = rate
    }
  }, [])

  // Revoke a single cached Blob URL and cancel its fetch if still running
  const revokeAndRemoveEntry = useCallback((key: string | null) => {
    if (!key) return
    const entry = blobCacheRef.current.get(key)
    if (entry) {
      if (entry.controller) {
        entry.controller.abort()
        entry.controller = null
      }
      if (entry.blobUrl) {
        URL.revokeObjectURL(entry.blobUrl)
        entry.blobUrl = null
      }
      blobCacheRef.current.delete(key)
    }
    preloadQueueRef.current = preloadQueueRef.current.filter((k) => k !== key)
    if (activeBlobKeyRef.current === key) {
      activeBlobKeyRef.current = null
    }
  }, [])

  // Cancel all pending preloads and clear every Blob URL from memory
  const clearBlobCache = useCallback((preserveKey?: string | null) => {
    cacheEpochRef.current += 1
    for (const [key, entry] of blobCacheRef.current.entries()) {
      if (preserveKey && key === preserveKey) {
        entry.epoch = cacheEpochRef.current
        continue
      }
      if (entry.controller) {
        entry.controller.abort()
        entry.controller = null
      }
      if (entry.blobUrl) {
        URL.revokeObjectURL(entry.blobUrl)
        entry.blobUrl = null
      }
      blobCacheRef.current.delete(key)
    }
    preloadQueueRef.current = []
    queueRunningRef.current = false
    if (!preserveKey || activeBlobKeyRef.current !== preserveKey) {
      activeBlobKeyRef.current = null
    }
  }, [])

  // Release the current audio.src cleanly and revoke its Blob if it was playing from memory
  const releaseActiveMedia = useCallback(() => {
    const audio = audioRef.current
    const prevBlobKey = activeBlobKeyRef.current
    isSwappingRef.current = true
    try {
      if (audio) {
        audio.pause()
        audio.removeAttribute('src')
        audio.load()
      }
    } finally {
      isSwappingRef.current = false
    }
    activePlaybackRef.current = null
    if (prevBlobKey) {
      revokeAndRemoveEntry(prevBlobKey)
    }
  }, [revokeAndRemoveEntry])

  // Sequential background worker: downloads queued ayahs one at a time in playback order
  // so N+1 gets 100% of weak-network bandwidth and completes before the current ayah ends.
  const pumpPreloadQueue = useCallback(() => {
    if (queueRunningRef.current) return
    const workerEpoch = cacheEpochRef.current
    queueRunningRef.current = true

    const run = async () => {
      try {
        while (preloadQueueRef.current.length > 0 && workerEpoch === cacheEpochRef.current) {
          const nextKey = preloadQueueRef.current.shift()
          if (!nextKey) continue
          const entry = blobCacheRef.current.get(nextKey)
          if (!entry || entry.epoch !== workerEpoch || entry.status !== 'loading' || entry.controller) {
            continue
          }

          const controller = new AbortController()
          entry.controller = controller

          try {
            // Check persistent Cache Storage first (for explicitly downloaded surahs)
            const offlineBlobUrl = await getCachedAudioBlobUrl(entry.corsUrl)
            if (offlineBlobUrl) {
              if (
                controller.signal.aborted ||
                entry.epoch !== cacheEpochRef.current ||
                blobCacheRef.current.get(entry.key) !== entry
              ) {
                URL.revokeObjectURL(offlineBlobUrl)
                entry.controller = null
                entry.reject(new DOMException('Preload aborted', 'AbortError'))
                continue
              }
              entry.blobUrl = offlineBlobUrl
              entry.status = 'ready'
              entry.controller = null
              entry.resolve(offlineBlobUrl)
              continue
            }

            const res = await fetch(entry.corsUrl, {
              signal: controller.signal,
              mode: 'cors',
            })
            if (!res.ok) {
              throw new Error(`Audio preload HTTP ${res.status}`)
            }
            const contentType = res.headers.get('content-type')?.toLowerCase() ?? ''
            if (
              contentType &&
              !contentType.startsWith('audio/') &&
              contentType !== 'application/octet-stream'
            ) {
              throw new Error(`Unexpected audio content-type: ${contentType}`)
            }
            const blob = await res.blob()
            if (blob.size === 0) {
              throw new Error('Empty audio blob')
            }

            if (
              controller.signal.aborted ||
              entry.epoch !== cacheEpochRef.current ||
              blobCacheRef.current.get(entry.key) !== entry
            ) {
              entry.controller = null
              entry.reject(new DOMException('Preload aborted', 'AbortError'))
              continue
            }

            const blobUrl = URL.createObjectURL(blob)

            // Re-check membership immediately after creating the object URL to guarantee zero leaks
            if (
              controller.signal.aborted ||
              entry.epoch !== cacheEpochRef.current ||
              blobCacheRef.current.get(entry.key) !== entry
            ) {
              URL.revokeObjectURL(blobUrl)
              entry.controller = null
              entry.reject(new DOMException('Preload aborted', 'AbortError'))
              continue
            }

            entry.blobUrl = blobUrl
            entry.status = 'ready'
            entry.controller = null
            entry.resolve(blobUrl)
          } catch (err: unknown) {
            entry.controller = null
            entry.status = 'error'
            entry.reject(err)
          }
        }
      } finally {
        if (workerEpoch === cacheEpochRef.current) {
          queueRunningRef.current = false
        }
      }
    }

    void run()
  }, [])

  const enqueueAyahPreload = useCallback(
    (
      surahData: CachedSurah,
      index: number,
      targetReciter: ReciterId,
      prioritize = false
    ): AyahBlobCacheEntry | null => {
      const ayah = surahData.ayahs[index]
      if (!ayah) return null

      const key = makeTrackKey(targetReciter, surahData.surahNumber, index)
      const existing = blobCacheRef.current.get(key)
      if (existing && (existing.status === 'ready' || existing.status === 'loading')) {
        if (prioritize && existing.status === 'loading' && !existing.controller) {
          preloadQueueRef.current = [
            key,
            ...preloadQueueRef.current.filter((k) => k !== key),
          ]
          pumpPreloadQueue()
        }
        return existing
      }

      if (existing) {
        revokeAndRemoveEntry(key)
      }

      let resolvePromise!: (blobUrl: string) => void
      let rejectPromise!: (err: unknown) => void
      const promise = new Promise<string>((resolve, reject) => {
        resolvePromise = resolve
        rejectPromise = reject
      })
      // Prevent unhandled rejection warnings for background prefetches not awaited yet
      void promise.catch(() => undefined)

      const entry: AyahBlobCacheEntry = {
        key,
        surahNumber: surahData.surahNumber,
        ayahIndex: index,
        globalAyahNumber: ayah.number,
        ayahNumberInSurah: ayah.numberInSurah,
        reciter: targetReciter,
        corsUrl: getAyahAudioCorsUrl(targetReciter, surahData.surahNumber, ayah.numberInSurah),
        status: 'loading',
        blobUrl: null,
        controller: null,
        promise,
        resolve: resolvePromise,
        reject: rejectPromise,
        epoch: cacheEpochRef.current,
      }

      blobCacheRef.current.set(key, entry)
      if (prioritize) {
        preloadQueueRef.current = [key, ...preloadQueueRef.current.filter((k) => k !== key)]
      } else {
        preloadQueueRef.current.push(key)
      }
      pumpPreloadQueue()
      return entry
    },
    [pumpPreloadQueue, revokeAndRemoveEntry]
  )

  // Ensures a sliding lookahead buffer of 5 ayahs; triggers next batch of 5 when fewer than 3 remain ahead
  const ensurePreloadAhead = useCallback(
    (surahData: CachedSurah, currentIndex: number, targetReciter: ReciterId) => {
      if (!stateRef.current.continuousMode) return

      const total = surahData.ayahs.length
      if (currentIndex + 1 >= total) return

      // Count ready or in-flight ayahs ahead of currentIndex
      let remainingAhead = 0
      const scanEnd = Math.min(total, currentIndex + PRELOAD_BATCH_SIZE * 2 + 1)
      for (let i = currentIndex + 1; i < scanEnd; i++) {
        const entry = blobCacheRef.current.get(makeTrackKey(targetReciter, surahData.surahNumber, i))
        if (entry && (entry.status === 'ready' || entry.status === 'loading')) {
          remainingAhead += 1
        }
      }

      // Refill with a fresh batch of exactly 5 whenever fewer than 3 ayahs remain preloaded ahead
      if (remainingAhead < PRELOAD_REFILL_THRESHOLD) {
        let queuedCount = 0
        for (let i = currentIndex + 1; i < total && queuedCount < PRELOAD_BATCH_SIZE; i++) {
          const key = makeTrackKey(targetReciter, surahData.surahNumber, i)
          const existing = blobCacheRef.current.get(key)
          if (existing && (existing.status === 'ready' || existing.status === 'loading')) {
            continue
          }
          enqueueAyahPreload(surahData, i, targetReciter, i === currentIndex + 1)
          queuedCount += 1
        }
        return
      }

      // Otherwise still ensure the immediate next ayah (N+1) is queued if missing or failed
      const immediateNextKey = makeTrackKey(targetReciter, surahData.surahNumber, currentIndex + 1)
      const immediateNextEntry = blobCacheRef.current.get(immediateNextKey)
      if (!immediateNextEntry || immediateNextEntry.status === 'error') {
        enqueueAyahPreload(surahData, currentIndex + 1, targetReciter, true)
      }
    },
    [enqueueAyahPreload]
  )

  const attemptNextDirectFallback = useCallback(
    (audio: HTMLAudioElement, reqId: number): boolean => {
      const tryNext = (): boolean => {
        const playback = activePlaybackRef.current
        if (!playback) return false

        // If a Blob URL unexpectedly failed to decode, revoke it and fall back to direct URLs
        if (playback.isBlob && playback.blobKey) {
          revokeAndRemoveEntry(playback.blobKey)
          playback.isBlob = false
          playback.blobKey = null
        }

        const nextUrlIndex = playback.urlIndex + 1
        if (nextUrlIndex >= playback.urls.length) return false

        playback.urlIndex = nextUrlIndex
        const fallbackUrl = playback.urls[nextUrlIndex]

        isSwappingRef.current = true
        try {
          audio.pause()
          audio.src = fallbackUrl
        } finally {
          isSwappingRef.current = false
        }

        const playPromise = audio.play()
        if (playPromise) {
          playPromise
            .then(() => {
              if (requestIdRef.current !== reqId) return
              setIsLoading(false)
              setIsPlaying(true)
            })
            .catch((err: unknown) => {
              if (requestIdRef.current !== reqId || isAbortError(err)) return
              if (isNotAllowedError(err)) {
                setIsLoading(false)
                setIsPlaying(false)
                return
              }
              if (!tryNext()) {
                setIsLoading(false)
                setIsPlaying(false)
                onNotify('تعذر تشغيل التلاوة الصوتية حالياً.', 'error')
              }
            })
        }
        return true
      }

      return tryNext()
    },
    [onNotify, revokeAndRemoveEntry]
  )

  const attachActiveListeners = useCallback(
    (audio: HTMLAudioElement) => {
      detachActiveListeners()

      const onTimeUpdate = () => {
        if (audioRef.current !== audio) return
        if (audio.duration && Number.isFinite(audio.duration)) {
          setAudioProgress(Math.min(100, (audio.currentTime / audio.duration) * 100))
        }
      }
      const onPlay = () => {
        if (audioRef.current !== audio) return
        setIsPlaying(true)
      }
      const onPlaying = () => {
        if (audioRef.current !== audio) return
        setIsLoading(false)
        setIsPlaying(true)
      }
      const onWaiting = () => {
        if (audioRef.current !== audio) return
        if (!audio.paused && !isSwappingRef.current) setIsLoading(true)
      }
      const onPause = () => {
        if (audioRef.current !== audio || isSwappingRef.current) return
        // Avoid flickering paused state during intentional src swap or natural ended boundary
        if (audio.getAttribute('src') && !audio.ended) {
          setIsPlaying(false)
          setIsLoading(false)
        }
      }
      const onEnded = () => {
        if (audioRef.current !== audio) return
        const {
          playingSurah: curSurah,
          playingAyahIndex: curIdx,
          continuousMode: isContinuous,
          repeatCount: curRepeat,
          reciter: curReciter,
        } = stateRef.current

        // Hifz Smart Loop & Link Mode (وضع التسميع والتكرار الذكي)
        const loop = hifzLoopRef.current
        if (
          loop.active &&
          loop.config &&
          curSurah &&
          curIdx !== null &&
          curSurah.surahNumber === loop.config.surahNumber
        ) {
          const fromIdx = Math.max(
            0,
            curSurah.ayahs.findIndex((a) => a.numberInSurah === loop.config!.fromAyah)
          )
          const rawToIdx = curSurah.ayahs.findIndex((a) => a.numberInSurah === loop.config!.toAyah)
          const toIdx = rawToIdx >= fromIdx ? rawToIdx : fromIdx

          if (loop.phase === 'ayah') {
            if (loop.ayahRepeatDone + 1 < loop.config.ayahRepeats) {
              const nextLoop: HifzLoopStatus = {
                ...loop,
                ayahRepeatDone: loop.ayahRepeatDone + 1,
              }
              hifzLoopRef.current = nextLoop
              setHifzLoop(nextLoop)
              const reqId = ++requestIdRef.current
              audio.currentTime = 0
              audio.defaultPlaybackRate = stateRef.current.playbackRate
              audio.playbackRate = stateRef.current.playbackRate
              audio.play().catch((err: unknown) => {
                if (requestIdRef.current !== reqId || isAbortError(err)) return
                setIsPlaying(false)
              })
              return
            }
            // Move to next ayah or transition into Link Phase
            if (curIdx < toIdx) {
              const nextLoop: HifzLoopStatus = { ...loop, ayahRepeatDone: 0 }
              hifzLoopRef.current = nextLoop
              setHifzLoop(nextLoop)
              playAyahAtIndexRef.current?.(curSurah, curIdx + 1, curReciter, true, true)
              return
            }
            if (loop.config.linkSegment && fromIdx < toIdx) {
              const nextLoop: HifzLoopStatus = {
                ...loop,
                phase: 'link',
                ayahRepeatDone: 0,
                linkRoundDone: 0,
              }
              hifzLoopRef.current = nextLoop
              setHifzLoop(nextLoop)
              playAyahAtIndexRef.current?.(curSurah, fromIdx, curReciter, true, true)
              return
            }
            // Finished full Hifz loop!
            const doneLoop: HifzLoopStatus = {
              ...loop,
              active: false,
              phase: 'completed',
              ayahRepeatDone: 0,
              completedNonce: loop.completedNonce + 1,
            }
            hifzLoopRef.current = doneLoop
            setHifzLoop(doneLoop)
            releaseActiveMedia()
            setIsLoading(false)
            setIsPlaying(false)
            setAudioProgress(100)
            return
          }

          if (loop.phase === 'link') {
            if (curIdx < toIdx) {
              playAyahAtIndexRef.current?.(curSurah, curIdx + 1, curReciter, true, true)
              return
            }
            if (loop.linkRoundDone + 1 < loop.config.linkRepeats) {
              const nextLoop: HifzLoopStatus = {
                ...loop,
                linkRoundDone: loop.linkRoundDone + 1,
              }
              hifzLoopRef.current = nextLoop
              setHifzLoop(nextLoop)
              playAyahAtIndexRef.current?.(curSurah, fromIdx, curReciter, true, true)
              return
            }
            // Completed link rounds!
            const doneLoop: HifzLoopStatus = {
              ...loop,
              active: false,
              phase: 'completed',
              ayahRepeatDone: 0,
              linkRoundDone: 0,
              completedNonce: loop.completedNonce + 1,
            }
            hifzLoopRef.current = doneLoop
            setHifzLoop(doneLoop)
            releaseActiveMedia()
            setIsLoading(false)
            setIsPlaying(false)
            setAudioProgress(100)
            return
          }
        }

        // Standard repeat: keep the current ayah's Blob alive until all configured repeats complete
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

        if (isContinuous && curSurah && curIdx !== null && curIdx + 1 < curSurah.ayahs.length) {
          playAyahAtIndexRef.current?.(curSurah, curIdx + 1, curReciter, true)
          return
        }

        // Playback finished (end of surah or continuous mode off): release finished ayah Blob RAM
        releaseActiveMedia()
        setIsLoading(false)
        setIsPlaying(false)
        setAudioProgress(100)
      }
      const onError = () => {
        if (audioRef.current !== audio || isSwappingRef.current) return
        if (!audio.getAttribute('src')) return
        const reqId = ++requestIdRef.current
        if (attemptNextDirectFallback(audio, reqId)) return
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
    [attemptNextDirectFallback, detachActiveListeners, releaseActiveMedia]
  )

  const playAyahAtIndex = useCallback(
    (
      surahData: CachedSurah,
      index: number,
      reciterId?: ReciterId,
      resetRepeat = true,
      preserveHifzLoop = false
    ) => {
      const ayah = surahData.ayahs[index]
      if (!ayah) return

      if (!preserveHifzLoop && hifzLoopRef.current.active) {
        const cleared: HifzLoopStatus = {
          active: false,
          config: null,
          phase: 'idle',
          ayahRepeatDone: 0,
          linkRoundDone: 0,
          completedNonce: hifzLoopRef.current.completedNonce,
        }
        hifzLoopRef.current = cleared
        setHifzLoop(cleared)
      }

      const targetReciter = reciterId ?? stateRef.current.reciter
      const prevSurah = stateRef.current.playingSurah
      const prevIndex = stateRef.current.playingAyahIndex
      const prevReciter = stateRef.current.reciter
      const isSequentialNext =
        prevSurah !== null &&
        prevIndex !== null &&
        prevSurah.surahNumber === surahData.surahNumber &&
        prevReciter === targetReciter &&
        index === prevIndex + 1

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

      const audio = ensureAudioElement()
      attachActiveListeners(audio)

      const desiredKey = makeTrackKey(targetReciter, surahData.surahNumber, index)
      const corsUrl = getAyahAudioCorsUrl(targetReciter, surahData.surahNumber, ayah.numberInSurah)
      const islamicUrl = getAyahAudioUrl(targetReciter, ayah.number)
      const prevActiveBlobKey = activeBlobKeyRef.current

      // Jumping to another surah, non-adjacent ayah, or reciter: cancel in-flight fetches & wipe cache
      if (!isSequentialNext) {
        releaseActiveMedia()
        clearBlobCache(null)
      }

      const startSource = (
        src: string,
        isBlob: boolean,
        blobKey: string | null,
        directFallbackUrls: string[],
        releasePrevKey: string | null
      ) => {
        if (requestIdRef.current !== reqId) return

        activePlaybackRef.current = {
          key: desiredKey,
          urls: isBlob ? [src, ...directFallbackUrls] : directFallbackUrls,
          urlIndex: 0,
          isBlob,
          blobKey,
        }
        activeBlobKeyRef.current = isBlob ? blobKey : null

        isSwappingRef.current = true
        try {
          audio.src = src
          audio.defaultPlaybackRate = stateRef.current.playbackRate
          audio.playbackRate = stateRef.current.playbackRate
        } finally {
          isSwappingRef.current = false
        }

        // Free the previous ayah's Blob URL only after audio.src has switched off it
        if (releasePrevKey && releasePrevKey !== blobKey) {
          revokeAndRemoveEntry(releasePrevKey)
        }

        // Clean up any stale earlier cached entries during sequential playback
        if (isSequentialNext) {
          for (const [key, entry] of blobCacheRef.current.entries()) {
            if (
              key !== blobKey &&
              entry.surahNumber === surahData.surahNumber &&
              entry.reciter === targetReciter &&
              entry.ayahIndex < index
            ) {
              revokeAndRemoveEntry(key)
            }
          }
        }

        if (isBlob) {
          setIsLoading(false)
          setIsPlaying(true)
        } else {
          setIsPlaying(false)
          setIsLoading(true)
        }

        // Immediately start or top up the 5-ayah background preload batch
        ensurePreloadAhead(surahData, index, targetReciter)

        const playPromise = audio.play()
        if (playPromise) {
          playPromise
            .then(() => {
              if (requestIdRef.current !== reqId) return
              setIsLoading(false)
              setIsPlaying(true)
            })
            .catch((err: unknown) => {
              if (requestIdRef.current !== reqId || isAbortError(err)) return
              if (isNotAllowedError(err)) {
                setIsLoading(false)
                setIsPlaying(false)
                return
              }
              if (!attemptNextDirectFallback(audio, reqId)) {
                setIsLoading(false)
                setIsPlaying(false)
                onNotify('تعذر تشغيل التلاوة الصوتية حالياً.', 'error')
              }
            })
        }
      }

      const cachedEntry = blobCacheRef.current.get(desiredKey)

      // Fast path: local Blob URL is ready in RAM — play instantaneously with zero network requests
      if (cachedEntry && cachedEntry.status === 'ready' && cachedEntry.blobUrl) {
        startSource(
          cachedEntry.blobUrl,
          true,
          desiredKey,
          [corsUrl, islamicUrl],
          isSequentialNext ? prevActiveBlobKey : null
        )
        return
      }

      // In-flight path: await the ongoing download Promise briefly before falling back to direct stream
      if (cachedEntry && cachedEntry.status === 'loading') {
        // Free finished previous ayah's Blob and abort any earlier queued/in-flight ayahs
        if (isSequentialNext) {
          releaseActiveMedia()
          for (const [key, entry] of blobCacheRef.current.entries()) {
            if (
              key !== desiredKey &&
              entry.surahNumber === surahData.surahNumber &&
              entry.reciter === targetReciter &&
              entry.ayahIndex < index
            ) {
              revokeAndRemoveEntry(key)
            }
          }
        }
        setIsPlaying(false)
        setIsLoading(true)

        // Ensure this needed ayah is prioritized at the front of the queue
        if (!cachedEntry.controller) {
          enqueueAyahPreload(surahData, index, targetReciter, true)
        }

        // Keep background preloading queued so upcoming ayahs follow seamlessly
        ensurePreloadAhead(surahData, index, targetReciter)

        void waitForBlobWithTimeout(cachedEntry.promise, IN_FLIGHT_WAIT_TIMEOUT_MS)
          .then((blobUrl) => {
            if (requestIdRef.current !== reqId) return
            const live = blobCacheRef.current.get(desiredKey)
            if (live && live.status === 'ready' && live.blobUrl === blobUrl) {
              startSource(blobUrl, true, desiredKey, [corsUrl, islamicUrl], null)
              return
            }
            startSource(corsUrl, false, null, [corsUrl, islamicUrl], null)
          })
          .catch(() => {
            if (requestIdRef.current !== reqId) return
            // Cancel the slow/failed Blob download so direct streaming gets full bandwidth & never leaks
            revokeAndRemoveEntry(desiredKey)
            // Prefer the mirror CDN first if corsUrl fetch just failed, with corsUrl as secondary direct fallback
            startSource(islamicUrl, false, null, [islamicUrl, corsUrl], null)
          })
        return
      }

      // Cold start or previously failed preload entry: check persistent offline cache first!
      if (cachedEntry) {
        revokeAndRemoveEntry(desiredKey)
      }
      setIsPlaying(false)
      setIsLoading(true)
      void getCachedAudioBlobUrl(corsUrl)
        .then((offlineBlobUrl) => {
          if (requestIdRef.current !== reqId) {
            if (offlineBlobUrl) URL.revokeObjectURL(offlineBlobUrl)
            return
          }
          if (offlineBlobUrl) {
            // Register inside blobCacheRef so cleanup revokes it automatically on stop/next
            let resolveFn!: (v: string) => void
            let rejectFn!: (e: unknown) => void
            const p = new Promise<string>((res, rej) => {
              resolveFn = res
              rejectFn = rej
            })
            resolveFn(offlineBlobUrl)
            void rejectFn
            blobCacheRef.current.set(desiredKey, {
              key: desiredKey,
              surahNumber: surahData.surahNumber,
              ayahIndex: index,
              globalAyahNumber: ayah.number,
              ayahNumberInSurah: ayah.numberInSurah,
              reciter: targetReciter,
              corsUrl,
              status: 'ready',
              blobUrl: offlineBlobUrl,
              controller: null,
              promise: p,
              resolve: resolveFn,
              reject: rejectFn,
              epoch: cacheEpochRef.current,
            })
            startSource(
              offlineBlobUrl,
              true,
              desiredKey,
              [corsUrl, islamicUrl],
              isSequentialNext ? prevActiveBlobKey : null
            )
            return
          }
          startSource(
            corsUrl,
            false,
            null,
            [corsUrl, islamicUrl],
            isSequentialNext ? prevActiveBlobKey : null
          )
        })
        .catch(() => {
          if (requestIdRef.current !== reqId) return
          startSource(
            corsUrl,
            false,
            null,
            [corsUrl, islamicUrl],
            isSequentialNext ? prevActiveBlobKey : null
          )
        })
    },
    [
      attachActiveListeners,
      attemptNextDirectFallback,
      clearBlobCache,
      enqueueAyahPreload,
      ensureAudioElement,
      ensurePreloadAhead,
      onNotify,
      releaseActiveMedia,
      revokeAndRemoveEntry,
    ]
  )

  useEffect(() => {
    playAyahAtIndexRef.current = playAyahAtIndex
  }, [playAyahAtIndex])

  const togglePlayPause = useCallback(() => {
    const {
      playingSurah: curSurah,
      playingAyahIndex: curIdx,
      reciter: curReciter,
    } = stateRef.current
    if (!curSurah || curIdx === null) return

    const audio = ensureAudioElement()
    if (isPlaying || isLoading) {
      // Invalidate any pending play / in-flight await promises from starting after pause
      requestIdRef.current += 1
      audio.pause()
      setIsLoading(false)
      setIsPlaying(false)
      return
    }

    // If reciter changed while paused, or track ended / has no src, start fresh
    if (
      shouldResumeWithNewReciterRef.current ||
      !audio.getAttribute('src') ||
      audio.ended
    ) {
      playAyahAtIndex(curSurah, curIdx, curReciter, false)
      return
    }

    const reqId = ++requestIdRef.current
    setIsLoading(true)
    const playPromise = audio.play()
    if (playPromise) {
      playPromise
        .then(() => {
          if (requestIdRef.current !== reqId) return
          setIsLoading(false)
          setIsPlaying(true)
          ensurePreloadAhead(curSurah, curIdx, curReciter)
        })
        .catch((err: unknown) => {
          if (requestIdRef.current !== reqId || isAbortError(err)) return
          setIsLoading(false)
          setIsPlaying(false)
          onNotify('تعذر استئناف التلاوة الصوتية.', 'error')
        })
    }
  }, [ensureAudioElement, ensurePreloadAhead, isLoading, isPlaying, onNotify, playAyahAtIndex])

  const stopHifzLoop = useCallback(() => {
    const cleared: HifzLoopStatus = {
      active: false,
      config: null,
      phase: 'idle',
      ayahRepeatDone: 0,
      linkRoundDone: 0,
      completedNonce: hifzLoopRef.current.completedNonce,
    }
    hifzLoopRef.current = cleared
    setHifzLoop(cleared)
    requestIdRef.current += 1
    detachActiveListeners()
    releaseActiveMedia()
    clearBlobCache(null)
    setIsPlaying(false)
    setIsLoading(false)
    setAudioProgress(0)
  }, [clearBlobCache, detachActiveListeners, releaseActiveMedia])

  const startHifzLoop = useCallback(
    (surahData: CachedSurah, config: HifzLoopConfig) => {
      const fromIdx = Math.max(
        0,
        surahData.ayahs.findIndex((a) => a.numberInSurah === config.fromAyah)
      )
      const nextLoop: HifzLoopStatus = {
        active: true,
        config,
        phase: 'ayah',
        ayahRepeatDone: 0,
        linkRoundDone: 0,
        completedNonce: hifzLoopRef.current.completedNonce,
      }
      hifzLoopRef.current = nextLoop
      setHifzLoop(nextLoop)
      playAyahAtIndex(surahData, fromIdx, stateRef.current.reciter, true, true)
    },
    [playAyahAtIndex]
  )

  const stopAndClose = useCallback(() => {
    requestIdRef.current += 1
    shouldResumeWithNewReciterRef.current = false
    repeatDoneRef.current = 0
    const cleared: HifzLoopStatus = {
      active: false,
      config: null,
      phase: 'idle',
      ayahRepeatDone: 0,
      linkRoundDone: 0,
      completedNonce: hifzLoopRef.current.completedNonce,
    }
    hifzLoopRef.current = cleared
    setHifzLoop(cleared)

    detachActiveListeners()
    releaseActiveMedia()
    clearBlobCache(null)

    stateRef.current.playingSurah = null
    stateRef.current.playingAyahIndex = null

    setIsPlaying(false)
    setIsLoading(false)
    setPlayingSurah(null)
    setPlayingAyahIndex(null)
    setAudioProgress(0)
    setRepeatDone(0)
  }, [clearBlobCache, detachActiveListeners, releaseActiveMedia])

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

      const { playingSurah: curSurah, playingAyahIndex: curIdx } = stateRef.current
      const audio = audioRef.current
      const activelyPlaying =
        isPlaying ||
        isLoading ||
        Boolean(audio && audio.getAttribute('src') && !audio.paused && !audio.ended)

      // Abort all old reciter downloads & revoke all cached Blob URLs immediately
      releaseActiveMedia()
      clearBlobCache(null)

      if (curSurah && curIdx !== null) {
        if (activelyPlaying) {
          playAyahAtIndex(curSurah, curIdx, next, false)
        } else {
          shouldResumeWithNewReciterRef.current = true
          setIsPlaying(false)
          setIsLoading(false)
        }
      }
    },
    [clearBlobCache, isLoading, isPlaying, playAyahAtIndex, releaseActiveMedia]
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
        ensurePreloadAhead(curSurah, curIdx, curReciter)
      } else if (!next) {
        // Cancel queued/preloaded future ayahs while keeping the currently playing Blob intact
        clearBlobCache(activeBlobKeyRef.current)
      }
      return next
    })
  }, [clearBlobCache, ensurePreloadAhead])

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

  // Initialize audio element and abort/revoke all cached Blobs on unmount
  useEffect(() => {
    ensureAudioElement()
    return () => {
      requestIdRef.current += 1
      detachActiveListeners()
      releaseActiveMedia()
      clearBlobCache(null)
      audioRef.current = null
    }
  }, [clearBlobCache, detachActiveListeners, ensureAudioElement, releaseActiveMedia])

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
        playbackRate,
        hifzLoop,
        playAyahAtIndex,
        startHifzLoop,
        stopHifzLoop,
        setPlaybackRate,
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
      className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] md:bottom-4 inset-x-2.5 sm:inset-x-4 z-[45] max-w-4xl mx-auto surface-glass rounded-2xl overflow-hidden animate-slide-up"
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
                color: isPlaying ? 'var(--accent-secondary)' : 'var(--accent-primary-text)',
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
                  style={{ color: 'var(--accent-primary-text)' }}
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
                color: repeatCount > 1 ? 'var(--accent-primary-text)' : 'var(--text-muted)',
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
