import {
  clearDisposableIndexedDbCaches,
  deleteOfflineSurahAudioMeta,
  getAllOfflineSurahAudioMeta,
  getIndexedDbCacheStats,
  getOfflineSurahAudioMeta,
  putOfflineSurahAudioMeta,
} from '../db/database'
import {
  fetchSurahTafsirMuyassar,
  fetchSurahUthmani,
  getAyahAudioCorsUrl,
} from './quranApi'
import type { OfflineSurahMeta, ReciterId } from '../types'

export const AUDIO_CACHE_NAME = 'mishkah-audio-v1'
export const API_CACHE_NAME = 'mishkah-quran-api-v1'
export const CONSTELLATION_CACHE_NAME = 'mishkah-constellation-v1'
export const HADITH_DATA_CACHE_NAME = 'mishkah-hadith-data-v1'
export const FONTS_CACHE_NAME = 'mishkah-fonts-v1'

const DISPOSABLE_CACHE_NAMES = [
  AUDIO_CACHE_NAME,
  API_CACHE_NAME,
  CONSTELLATION_CACHE_NAME,
  HADITH_DATA_CACHE_NAME,
  FONTS_CACHE_NAME,
]

export function makeOfflineAudioKey(surahNumber: number, reciter: ReciterId): string {
  return `${surahNumber}:${reciter}`
}

export function formatBytesAr(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 ك.ب'
  if (bytes < 1024) return `${Math.round(bytes)} بايت`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} ك.ب`
  const mb = kb / 1024
  if (mb < 1024) return `${mb.toFixed(mb < 10 ? 2 : 1)} م.ب`
  return `${(mb / 1024).toFixed(2)} ج.ب`
}

function hasCacheStorage(): boolean {
  return typeof window !== 'undefined' && 'caches' in window
}

/** Fast lookup used by QuranAudioPlayer to serve explicitly downloaded ayahs offline */
export async function getCachedAudioBlobUrl(corsUrl: string): Promise<string | null> {
  if (!hasCacheStorage()) return null
  try {
    const cache = await caches.open(AUDIO_CACHE_NAME)
    const match = await cache.match(corsUrl)
    if (!match || !match.ok) return null
    const blob = await match.blob()
    if (!blob || blob.size === 0) return null
    return URL.createObjectURL(blob)
  } catch {
    return null
  }
}

export async function isSurahAudioDownloaded(
  surahNumber: number,
  reciter: ReciterId
): Promise<OfflineSurahMeta | undefined> {
  return getOfflineSurahAudioMeta(makeOfflineAudioKey(surahNumber, reciter))
}

export interface SurahDownloadProgress {
  done: number
  total: number
  failed: number
  bytes: number
  stage: 'text' | 'audio' | 'done'
}

/**
 * Downloads ONLY the requested surah's text, tafsir, and ayah MP3 audio into local
 * IndexedDB & Cache Storage. Never runs automatically in the background.
 */
export async function downloadSurahForOffline(
  surahNumber: number,
  reciter: ReciterId,
  onProgress?: (progress: SurahDownloadProgress) => void,
  signal?: AbortSignal
): Promise<OfflineSurahMeta> {
  if (!hasCacheStorage()) {
    throw new Error('متصفحك لا يدعم تخزين Cache Storage للعمل بدون إنترنت.')
  }

  onProgress?.({ done: 0, total: 1, failed: 0, bytes: 0, stage: 'text' })

  const { data: surah } = await fetchSurahUthmani(surahNumber)
  // Quietly cache concise Muyassar tafsir JSON alongside text
  await fetchSurahTafsirMuyassar(surahNumber).catch(() => undefined)

  if (signal?.aborted) {
    throw new DOMException('Download cancelled', 'AbortError')
  }

  const cache = await caches.open(AUDIO_CACHE_NAME)
  const total = surah.ayahs.length
  let done = 0
  let failed = 0
  let totalBytes = 0

  onProgress?.({ done: 0, total, failed: 0, bytes: 0, stage: 'audio' })

  for (const ayah of surah.ayahs) {
    if (signal?.aborted) {
      throw new DOMException('Download cancelled', 'AbortError')
    }
    const url = getAyahAudioCorsUrl(reciter, surahNumber, ayah.numberInSurah)
    try {
      const existing = await cache.match(url)
      if (existing && existing.ok) {
        const lenHeader = Number(existing.headers.get('content-length') || 0)
        if (lenHeader > 0) {
          totalBytes += lenHeader
        } else {
          const blob = await existing.clone().blob()
          totalBytes += blob.size
        }
        done += 1
        onProgress?.({ done, total, failed, bytes: totalBytes, stage: 'audio' })
        continue
      }

      const res = await fetch(url, { mode: 'cors', signal })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const blob = await res.clone().blob()
      if (blob.size === 0) throw new Error('Empty audio')
      totalBytes += blob.size

      const headers = new Headers(res.headers)
      if (!headers.get('content-length')) {
        headers.set('content-length', String(blob.size))
      }
      if (!headers.get('content-type')) {
        headers.set('content-type', 'audio/mpeg')
      }
      await cache.put(url, new Response(blob, { status: 200, headers }))
      done += 1
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err
      }
      failed += 1
    }
    onProgress?.({ done, total, failed, bytes: totalBytes, stage: 'audio' })
  }

  if (done === 0) {
    throw new Error('تعذر تحميل ملفات صوت السورة. تأكد من اتصالك بالإنترنت.')
  }

  const meta: OfflineSurahMeta = {
    key: makeOfflineAudioKey(surahNumber, reciter),
    surahNumber,
    surahName: surah.meta.name,
    reciter,
    ayahCount: done,
    totalBytes,
    downloadedAt: Date.now(),
  }
  await putOfflineSurahAudioMeta(meta)
  onProgress?.({ done, total, failed, bytes: totalBytes, stage: 'done' })
  window.dispatchEvent(new CustomEvent('mishkah:offline-updated'))
  return meta
}

export async function removeSurahOfflineAudio(
  surahNumber: number,
  ayahCount: number,
  reciter: ReciterId
): Promise<void> {
  if (hasCacheStorage()) {
    const cache = await caches.open(AUDIO_CACHE_NAME)
    for (let a = 1; a <= Math.max(ayahCount, 286); a++) {
      const url = getAyahAudioCorsUrl(reciter, surahNumber, a)
      await cache.delete(url).catch(() => undefined)
      if (a > ayahCount && ayahCount > 0) break
    }
  }
  await deleteOfflineSurahAudioMeta(makeOfflineAudioKey(surahNumber, reciter))
  window.dispatchEvent(new CustomEvent('mishkah:offline-updated'))
}

async function estimateCacheBucketSize(cacheName: string): Promise<{ bytes: number; entries: number }> {
  if (!hasCacheStorage()) return { bytes: 0, entries: 0 }
  try {
    const exists = await caches.has(cacheName)
    if (!exists) return { bytes: 0, entries: 0 }
    const cache = await caches.open(cacheName)
    const keys = await cache.keys()
    let bytes = 0
    for (const req of keys) {
      const res = await cache.match(req)
      if (!res) continue
      const cl = Number(res.headers.get('content-length') || 0)
      if (cl > 0) {
        bytes += cl
      } else {
        try {
          const buf = await res.clone().arrayBuffer()
          bytes += buf.byteLength
        } catch {
          // ignore opaque responses
        }
      }
    }
    return { bytes, entries: keys.length }
  } catch {
    return { bytes: 0, entries: 0 }
  }
}

export interface OfflineStorageSummary {
  quotaBytes: number
  usageBytes: number
  audioBytes: number
  audioEntries: number
  quranTextBytes: number
  surahsCount: number
  tafsirsCount: number
  constellationBytes: number
  constellationEntries: number
  hadithBooksCount: number
  hadithBytes: number
  appShellBytes: number
  offlineSurahs: OfflineSurahMeta[]
}

export async function getOfflineStorageSummary(): Promise<OfflineStorageSummary> {
  const [estimate, idbStats, audioMeta, audioBucket, constBucket, hadithBucket, apiBucket, fontsBucket] =
    await Promise.all([
      navigator.storage?.estimate?.().catch(() => ({ quota: 0, usage: 0 })) ??
        Promise.resolve({ quota: 0, usage: 0 }),
      getIndexedDbCacheStats(),
      getAllOfflineSurahAudioMeta(),
      estimateCacheBucketSize(AUDIO_CACHE_NAME),
      estimateCacheBucketSize(CONSTELLATION_CACHE_NAME),
      estimateCacheBucketSize(HADITH_DATA_CACHE_NAME),
      estimateCacheBucketSize(API_CACHE_NAME),
      estimateCacheBucketSize(FONTS_CACHE_NAME),
    ])

  // Estimate workbox precache size for App Shell display
  let appShellBytes = fontsBucket.bytes
  if (hasCacheStorage()) {
    try {
      const keys = await caches.keys()
      for (const k of keys) {
        if (k.startsWith('workbox-precache') || k.startsWith('mishkah-v')) {
          const b = await estimateCacheBucketSize(k)
          appShellBytes += b.bytes
        }
      }
    } catch {
      // ignore
    }
  }

  return {
    quotaBytes: estimate.quota ?? 0,
    usageBytes: estimate.usage ?? 0,
    audioBytes: audioBucket.bytes,
    audioEntries: audioBucket.entries,
    quranTextBytes: idbStats.textBytesApprox + apiBucket.bytes,
    surahsCount: idbStats.surahsCount,
    tafsirsCount: idbStats.tafsirsCount,
    constellationBytes: constBucket.bytes + hadithBucket.bytes,
    constellationEntries: constBucket.entries + hadithBucket.entries,
    hadithBooksCount: idbStats.hadithBooksCount,
    hadithBytes: idbStats.hadithBytesApprox,
    appShellBytes,
    offlineSurahs: audioMeta,
  }
}

/**
 * Deletes all disposable offline caches (audio, lazy constellation/hadith data, cached surahs/tafsirs)
 * while keeping App Shell precache intact AND preserving all user bookmarks, notes, books, logs & Hifz reviews.
 */
export async function clearAllOfflineCaches(): Promise<void> {
  if (hasCacheStorage()) {
    const keys = await caches.keys()
    await Promise.all(
      keys
        .filter((k) => DISPOSABLE_CACHE_NAMES.includes(k) || k.startsWith('mishkah-runtime'))
        .map((k) => caches.delete(k))
    )
  }
  await clearDisposableIndexedDbCaches()
  window.dispatchEvent(new CustomEvent('mishkah:offline-updated'))
}
