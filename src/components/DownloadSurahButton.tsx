import React, { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, CloudDownload, Loader2, Trash2, X } from 'lucide-react'
import {
  downloadSurahForOffline,
  formatBytesAr,
  isSurahAudioDownloaded,
  removeSurahOfflineAudio,
  type SurahDownloadProgress,
} from '../services/offlineCache'
import { RECITERS, toArabicDigits } from '../services/quranApi'
import type { OfflineSurahMeta, ReciterId } from '../types'

interface DownloadSurahButtonProps {
  surahNumber: number
  surahName: string
  ayahCount: number
  reciter: ReciterId
  compact?: boolean
  onDownloaded?: (surahNumber: number) => void
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void
}

export const DownloadSurahButton: React.FC<DownloadSurahButtonProps> = ({
  surahNumber,
  surahName,
  ayahCount,
  reciter,
  compact = false,
  onDownloaded,
  onNotify,
}) => {
  const [meta, setMeta] = useState<OfflineSurahMeta | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [progress, setProgress] = useState<SurahDownloadProgress | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  const reciterShort = RECITERS.find((r) => r.id === reciter)?.shortName ?? 'القارئ'

  const refreshStatus = useCallback(() => {
    void isSurahAudioDownloaded(surahNumber, reciter).then((found) => {
      setMeta(found ?? null)
    })
  }, [surahNumber, reciter])

  useEffect(() => {
    refreshStatus()
    setConfirmRemove(false)
    const onUpdated = () => refreshStatus()
    window.addEventListener('mishkah:offline-updated', onUpdated)
    return () => {
      window.removeEventListener('mishkah:offline-updated', onUpdated)
    }
  }, [refreshStatus])

  // Cancel any in-flight download on unmount or surah/reciter switch
  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      abortRef.current = null
    }
  }, [surahNumber, reciter])

  const handleDownload = async () => {
    if (downloading) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      onNotify('أنت غير متصل بالإنترنت حالياً. يتطلب تحميل الصوت اتصالاً بالشبكة.', 'error')
      return
    }
    const controller = new AbortController()
    abortRef.current = controller
    setDownloading(true)
    setProgress({ done: 0, total: ayahCount, failed: 0, bytes: 0, stage: 'text' })
    try {
      const saved = await downloadSurahForOffline(
        surahNumber,
        reciter,
        (p) => setProgress(p),
        controller.signal
      )
      setMeta(saved)
      onDownloaded?.(surahNumber)
      onNotify(
        `تم حفظ ${surahName} (${reciterShort}) للعمل بدون إنترنت · ${formatBytesAr(saved.totalBytes)}`,
        'success'
      )
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        onNotify('أُلغي تحميل السورة', 'info')
      } else {
        onNotify(
          err instanceof Error ? err.message : 'تعذر حفظ السورة أوفلاين حالياً.',
          'error'
        )
      }
    } finally {
      abortRef.current = null
      setDownloading(false)
      setProgress(null)
    }
  }

  const handleCancel = () => {
    abortRef.current?.abort()
  }

  const handleRemove = async () => {
    await removeSurahOfflineAudio(surahNumber, ayahCount, reciter)
    setMeta(null)
    setConfirmRemove(false)
    onNotify(`حُذف صوت ${surahName} (${reciterShort}) من التخزين المحلي`, 'info')
  }

  if (downloading && progress) {
    const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0
    return (
      <div
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold"
        style={{
          backgroundColor: 'var(--accent-primary-soft)',
          color: 'var(--accent-primary-text)',
          border: '1px solid var(--border-strong)',
        }}
      >
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        <span className="tabular-nums whitespace-nowrap">
          {progress.stage === 'text'
            ? 'تجهيز النص...'
            : `${toArabicDigits(progress.done)}/${toArabicDigits(progress.total)} (${toArabicDigits(pct)}%)`}
        </span>
        <button
          type="button"
          onClick={handleCancel}
          className="p-0.5 rounded-md cursor-pointer hover:bg-black/15"
          aria-label="إلغاء التحميل"
          title="إلغاء التحميل"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    )
  }

  if (meta) {
    if (confirmRemove) {
      return (
        <div
          className="inline-flex items-center gap-1 px-2 py-1 rounded-xl text-[10.5px] font-semibold"
          style={{
            backgroundColor: 'var(--badge-danger-bg)',
            color: 'var(--badge-danger-ink)',
            border: '1px solid var(--badge-danger-border)',
          }}
        >
          <span>حذف الصوت؟</span>
          <button
            type="button"
            onClick={() => void handleRemove()}
            className="px-1.5 py-0.5 rounded-md cursor-pointer font-bold hover:brightness-110"
            style={{ backgroundColor: 'rgba(220,38,38,0.22)' }}
          >
            نعم
          </button>
          <button
            type="button"
            onClick={() => setConfirmRemove(false)}
            className="p-0.5 rounded-md cursor-pointer opacity-80 hover:opacity-100"
            aria-label="تراجع"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )
    }

    return (
      <button
        type="button"
        onClick={() => setConfirmRemove(true)}
        title={`محفوظة أوفلاين بصوت ${reciterShort} (${formatBytesAr(meta.totalBytes)}) · اضغط للحذف`}
        className="group inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer transition-all hover:brightness-110"
        style={{
          backgroundColor: 'var(--accent-secondary-soft)',
          color: 'var(--accent-secondary)',
          border: '1px solid color-mix(in srgb, var(--accent-secondary) 40%, transparent)',
        }}
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 group-hover:hidden" />
        <Trash2 className="w-3.5 h-3.5 shrink-0 hidden group-hover:block" />
        <span className={compact ? 'hidden sm:inline' : ''}>
          محفوظة أوفلاين
        </span>
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={() => void handleDownload()}
      title={`حفظ نص وصوت ${surahName} (${reciterShort}) للعمل بدون إنترنت`}
      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer transition-all hover:brightness-110"
      style={{
        backgroundColor: 'var(--bg-elevated-2)',
        color: 'var(--text-primary)',
        border: '1px solid var(--border-subtle)',
      }}
    >
      <CloudDownload className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-secondary)' }} />
      <span className={compact ? 'hidden sm:inline' : ''}>حفظ هذه السورة أوفلاين</span>
    </button>
  )
}
