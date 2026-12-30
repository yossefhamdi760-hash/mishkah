import { ArrayBufferTarget, Muxer } from 'mp4-muxer'
import { getAyahAudioCorsUrl, stripLeadingBismillah, toArabicDigits } from '../services/quranApi'
import type {
  QuranAyah,
  QuranVideoAspect,
  QuranVideoThemeId,
  ReciterId,
} from '../types'
import {
  detectContainerFormat,
  inspectMp4Summary,
  patchWebmDuration,
  remuxToFaststartMp4,
} from './mp4ContainerFixer'
import { drawOrnateArabesqueDivider, drawTextureOverlay } from './quoteArtworks'
import { ensureFontsLoaded } from './quoteCanvas'

/* =========================================================
   Public Configuration & Presets
   ========================================================= */

export interface VideoAspectSpec {
  id: QuranVideoAspect
  label: string
  subtitle: string
  width: number
  height: number
  videoBitsPerSecond: number
}

export const QURAN_VIDEO_ASPECTS: VideoAspectSpec[] = [
  {
    id: '16:9',
    label: 'عريض 16:9',
    subtitle: '1920×1080 · فيسبوك ويوتيوب',
    width: 1920,
    height: 1080,
    videoBitsPerSecond: 5_500_000,
  },
  {
    id: '9:16',
    label: 'طولي 9:16',
    subtitle: '1080×1920 · حالات وريلز',
    width: 1080,
    height: 1920,
    videoBitsPerSecond: 5_000_000,
  },
  {
    id: '1:1',
    label: 'مربع 1:1',
    subtitle: '1080×1080 · منشورات عامة',
    width: 1080,
    height: 1080,
    videoBitsPerSecond: 4_000_000,
  },
]

export interface VideoThemeSpec {
  id: QuranVideoThemeId
  label: string
  subtitle: string
  swatch: string
  isLight: boolean
  inkPrimary: string
  inkMuted: string
  accent: string
  accentBright: string
  accentSoft: string
  cutoutColor: string
  progressTrack: string
  progressFillStart: string
  progressFillEnd: string
  badgeBg: string
  badgeBorder: string
}

export const QURAN_VIDEO_THEMES: VideoThemeSpec[] = [
  {
    id: 'celestial-night',
    label: 'ليلي فلكي داكن',
    subtitle: 'سماء مرصعة بلمسات ذهبية',
    swatch: 'radial-gradient(circle at 50% 30%, rgba(212,175,55,0.38), #0C152B 52%, #050811 100%)',
    isLight: false,
    inkPrimary: '#F7F1E3',
    inkMuted: 'rgba(235, 220, 184, 0.80)',
    accent: '#D4AF37',
    accentBright: '#F5DF98',
    accentSoft: 'rgba(212, 175, 55, 0.16)',
    cutoutColor: '#090F1E',
    progressTrack: 'rgba(255, 255, 255, 0.12)',
    progressFillStart: '#C59B27',
    progressFillEnd: '#F6E09B',
    badgeBg: 'rgba(212, 175, 55, 0.10)',
    badgeBorder: 'rgba(212, 175, 55, 0.36)',
  },
  {
    id: 'ottoman-parchment',
    label: 'رقّ عثماني دافئ',
    subtitle: 'ورق مخطوطة مذهّب وزخارف عربية',
    swatch: 'linear-gradient(135deg, #FBF4E4 0%, #F0E0BF 55%, #DEC599 100%)',
    isLight: true,
    inkPrimary: '#241A10',
    inkMuted: '#5E462B',
    accent: '#91631E',
    accentBright: '#B88332',
    accentSoft: 'rgba(145, 99, 30, 0.12)',
    cutoutColor: '#F1E2C2',
    progressTrack: 'rgba(104, 68, 28, 0.16)',
    progressFillStart: '#8B5D1A',
    progressFillEnd: '#C89843',
    badgeBg: 'rgba(145, 99, 30, 0.09)',
    badgeBorder: 'rgba(145, 99, 30, 0.34)',
  },
  {
    id: 'emerald-calm',
    label: 'أخضر زمردي هادئ',
    subtitle: 'سكينة أندلسية ونقش هندسي خافت',
    swatch: 'radial-gradient(circle at 50% 42%, rgba(76,193,157,0.34), #0C3B31 52%, #051814 100%)',
    isLight: false,
    inkPrimary: '#F3F7F4',
    inkMuted: 'rgba(202, 232, 221, 0.80)',
    accent: '#59C7A5',
    accentBright: '#E0C77B',
    accentSoft: 'rgba(89, 199, 165, 0.15)',
    cutoutColor: '#07241E',
    progressTrack: 'rgba(255, 255, 255, 0.12)',
    progressFillStart: '#42B692',
    progressFillEnd: '#DFC578',
    badgeBg: 'rgba(89, 199, 165, 0.10)',
    badgeBorder: 'rgba(89, 199, 165, 0.34)',
  },
]

export interface QuranVideoDisplayOptions {
  aspect: QuranVideoAspect
  theme: QuranVideoThemeId
  showSurahName: boolean
  showAyahNumber: boolean
  showReciterName: boolean
  showWatermark: boolean
}

export interface VideoMimeSelection {
  mimeType: string
  extension: 'mp4' | 'webm'
  label: string
}

export type VideoExportEngine = 'webcodecs-mp4' | 'mediarecorder-mp4-remux' | 'mediarecorder-webm'

export interface VideoExportCapability {
  supported: boolean
  mode: VideoExportEngine | 'unsupported'
  extension: 'mp4' | 'webm'
  label: string
  isFastEncode: boolean
}

export type VideoExportPhase =
  | 'idle'
  | 'fetching'
  | 'decoding'
  | 'encoding'
  | 'recording'
  | 'finalizing'
  | 'done'

export interface VideoExportProgress {
  phase: VideoExportPhase
  percent: number
  label: string
  currentAyahIndex: number
  totalAyahs: number
  currentAyahNumber: number
  elapsedSeconds: number
  totalSeconds: number
}

export interface VideoExportResult {
  blob: Blob
  url: string
  mimeType: string
  extension: 'mp4' | 'webm'
  filename: string
  durationSeconds: number
  fileSizeBytes: number
  posterDataUrl?: string
  exportEngine: VideoExportEngine
  isFastStartMp4: boolean
  isWebmFallback: boolean
  warningMessage?: string
}

export interface QuranVideoClipParams {
  canvas: HTMLCanvasElement
  surahNumber: number
  surahName: string
  surahEnglishName?: string
  reciterId: ReciterId
  reciterName: string
  ayahs: QuranAyah[]
  options: QuranVideoDisplayOptions
  monitorAudio: boolean
  onMonitorGainRef?: (gainNode: GainNode | null) => void
  onProgress: (progress: VideoExportProgress) => void
  signal: AbortSignal
}

/* =========================================================
   MIME Detection & Filename Helpers
   ========================================================= */

const CANDIDATE_MIME_TYPES: VideoMimeSelection[] = [
  { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', extension: 'mp4', label: 'MP4 (H.264 / AAC)' },
  { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4', label: 'MP4 (H.264 / AAC)' },
  { mimeType: 'video/mp4;codecs=h264,aac', extension: 'mp4', label: 'MP4 (H.264 / AAC)' },
  { mimeType: 'video/mp4', extension: 'mp4', label: 'MP4' },
  { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm', label: 'WebM (VP9 / Opus)' },
  { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm', label: 'WebM (VP8 / Opus)' },
  { mimeType: 'video/webm', extension: 'webm', label: 'WebM' },
]

export function detectSupportedVideoMime(): VideoMimeSelection | null {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return null
  }
  for (const candidate of CANDIDATE_MIME_TYPES) {
    try {
      if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
        return candidate
      }
    } catch {
      // Ignore individual MIME probe failures
    }
  }
  return null
}

export function isVideoExportSupported(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  if (hasWebCodecsPrimitives()) return true
  if (typeof MediaRecorder === 'undefined') return false
  const probe = document.createElement('canvas')
  return typeof probe.captureStream === 'function' && detectSupportedVideoMime() !== null
}

/* =========================================================
   WebCodecs Support Detection (H.264 Main/High/Baseline + AAC-LC)
   ========================================================= */

interface WebCodecsMp4Support {
  videoConfig: VideoEncoderConfig
  audioConfig: AudioEncoderConfig
}

const VIDEO_FPS = 30
const VIDEO_KEYFRAME_INTERVAL_FRAMES = VIDEO_FPS * 2 // Keyframe every 2 seconds (optimal for Facebook / WhatsApp)
const AUDIO_CHUNK_FRAMES = 1024 // Standard AAC-LC frame length

const H264_CODEC_CANDIDATES = [
  'avc1.4d002a', // Main Profile Level 4.2 (1080p / 9:16 1080x1920 @ 30fps)
  'avc1.4d0028', // Main Profile Level 4.0
  'avc1.64002a', // High Profile Level 4.2
  'avc1.640028', // High Profile Level 4.0
  'avc1.42002a', // Baseline Profile Level 4.2
  'avc1.420028', // Baseline Profile Level 4.0
  'avc1.42E01E', // Constrained Baseline Level 3.0
]

const AAC_CONFIG_CANDIDATES: Array<{ sampleRate: number; numberOfChannels: number; bitrate: number }> = [
  { sampleRate: 48000, numberOfChannels: 2, bitrate: 128_000 },
  { sampleRate: 44100, numberOfChannels: 2, bitrate: 128_000 },
  { sampleRate: 48000, numberOfChannels: 1, bitrate: 96_000 },
  { sampleRate: 44100, numberOfChannels: 1, bitrate: 96_000 },
]

function hasWebCodecsPrimitives(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof VideoEncoder !== 'undefined' &&
    typeof AudioEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined' &&
    typeof AudioData !== 'undefined'
  )
}

async function probeWebCodecsMp4Support(
  width: number,
  height: number,
  videoBitrate: number
): Promise<WebCodecsMp4Support | null> {
  if (!hasWebCodecsPrimitives()) return null

  let chosenVideo: VideoEncoderConfig | null = null
  const hwPrefs: HardwareAcceleration[] = ['prefer-hardware', 'no-preference']

  for (const codec of H264_CODEC_CANDIDATES) {
    for (const hardwareAcceleration of hwPrefs) {
      const candidate: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate: videoBitrate,
        framerate: VIDEO_FPS,
        avc: { format: 'avc' },
        hardwareAcceleration,
      }
      try {
        const res = await VideoEncoder.isConfigSupported(candidate)
        if (res.supported) {
          chosenVideo = res.config ?? candidate
          // Guarantee avc format is preserved for mp4-muxer
          chosenVideo = { ...chosenVideo, avc: { format: 'avc' } }
          break
        }
      } catch {
        // Continue trying next candidate
      }
    }
    if (chosenVideo) break
  }

  if (!chosenVideo) return null

  let chosenAudio: AudioEncoderConfig | null = null
  for (const preset of AAC_CONFIG_CANDIDATES) {
    const candidate: AudioEncoderConfig = {
      codec: 'mp4a.40.2',
      sampleRate: preset.sampleRate,
      numberOfChannels: preset.numberOfChannels,
      bitrate: preset.bitrate,
    }
    try {
      const res = await AudioEncoder.isConfigSupported(candidate)
      if (res.supported) {
        chosenAudio = res.config ?? candidate
        break
      }
    } catch {
      // Continue trying next candidate
    }
  }

  if (!chosenAudio) return null
  return { videoConfig: chosenVideo, audioConfig: chosenAudio }
}

export async function detectVideoExportCapability(
  aspect: QuranVideoAspect
): Promise<VideoExportCapability> {
  const spec = getAspectSpec(aspect)
  const webCodecs = await probeWebCodecsMp4Support(spec.width, spec.height, spec.videoBitsPerSecond)
  if (webCodecs) {
    return {
      supported: true,
      mode: 'webcodecs-mp4',
      extension: 'mp4',
      label: 'MP4 قياسي · FastStart',
      isFastEncode: true,
    }
  }

  const mime = detectSupportedVideoMime()
  const probe = typeof document !== 'undefined' ? document.createElement('canvas') : null
  const canCapture = Boolean(probe && typeof probe.captureStream === 'function' && mime)
  if (!canCapture || !mime) {
    return {
      supported: false,
      mode: 'unsupported',
      extension: 'mp4',
      label: 'غير مدعوم',
      isFastEncode: false,
    }
  }

  if (mime.extension === 'mp4') {
    return {
      supported: true,
      mode: 'mediarecorder-mp4-remux',
      extension: 'mp4',
      label: 'MP4 قياسي · FastStart',
      isFastEncode: false,
    }
  }

  return {
    supported: true,
    mode: 'mediarecorder-webm',
    extension: 'webm',
    label: 'WebM بديل',
    isFastEncode: false,
  }
}

export function buildVideoFilename(
  surahNumber: number,
  surahEnglishName: string | undefined,
  fromAyah: number,
  toAyah: number,
  extension: 'mp4' | 'webm'
): string {
  const cleanName = (surahEnglishName || `surah-${surahNumber}`)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const rangePart = fromAyah === toAyah ? `${fromAyah}` : `${fromAyah}-${toAyah}`
  return `mishkah-${cleanName || `surah-${surahNumber}`}-${rangePart}.${extension}`
}

export function getAspectSpec(aspect: QuranVideoAspect): VideoAspectSpec {
  return QURAN_VIDEO_ASPECTS.find((a) => a.id === aspect) ?? QURAN_VIDEO_ASPECTS[0]
}

export function getThemeSpec(theme: QuranVideoThemeId): VideoThemeSpec {
  return QURAN_VIDEO_THEMES.find((t) => t.id === theme) ?? QURAN_VIDEO_THEMES[0]
}

/* =========================================================
   Deterministic PRNG & Cached Static Background Layer
   ========================================================= */

function createRng(seedInit: number): () => number {
  let seed = seedInit >>> 0
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
}

const bgLayerCache = new Map<string, HTMLCanvasElement>()

function createOffscreen(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

const MISHKAH_LOGO_SRC = `${(import.meta.env.BASE_URL || '/').replace(/\/?$/, '/')}icons/icon-192.png`
let cachedLogoImg: HTMLImageElement | null = null
let logoLoadPromise: Promise<HTMLImageElement | null> | null = null

export function preloadMishkahLogo(): Promise<HTMLImageElement | null> {
  if (cachedLogoImg && cachedLogoImg.complete && cachedLogoImg.naturalWidth > 0) {
    return Promise.resolve(cachedLogoImg)
  }
  if (logoLoadPromise) return logoLoadPromise
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(null)
  }

  logoLoadPromise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => {
      if (img.naturalWidth > 0) {
        cachedLogoImg = img
        resolve(img)
      } else {
        logoLoadPromise = null
        resolve(null)
      }
    }
    img.onerror = () => {
      logoLoadPromise = null
      resolve(null)
    }
    img.src = MISHKAH_LOGO_SRC
  })

  return logoLoadPromise
}

function getReadyMishkahLogo(): HTMLImageElement | null {
  if (cachedLogoImg && cachedLogoImg.complete && cachedLogoImg.naturalWidth > 0) {
    return cachedLogoImg
  }
  return null
}

function drawMishkahEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  color: string,
  cutoutColor: string,
  alpha = 1
): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(scale, scale)
  ctx.globalAlpha = alpha

  ctx.beginPath()
  ctx.moveTo(0, -21)
  ctx.bezierCurveTo(-9, -15, -15, -7, -15, 5)
  ctx.lineTo(-15, 19)
  ctx.lineTo(15, 19)
  ctx.lineTo(15, 5)
  ctx.bezierCurveTo(15, -7, 9, -15, 0, -21)
  ctx.closePath()
  ctx.strokeStyle = color
  ctx.lineWidth = 2.4
  ctx.lineJoin = 'round'
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(0, -19)
  ctx.lineTo(0, -8)
  ctx.lineWidth = 1.6
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(0, -7)
  ctx.bezierCurveTo(-5.2, -0.5, -7.2, 4, -7.2, 8)
  ctx.arc(0, 8, 7.2, Math.PI, 0, true)
  ctx.bezierCurveTo(7.2, 4, 5.2, -0.5, 0, -7)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()

  ctx.beginPath()
  ctx.arc(0, 9.2, 2.3, 0, Math.PI * 2)
  ctx.fillStyle = cutoutColor
  ctx.fill()

  ctx.beginPath()
  ctx.moveTo(-19, 23)
  ctx.lineTo(19, 23)
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  ctx.stroke()

  ctx.restore()
}

function drawArabesqueCorner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sx: 1 | -1,
  sy: 1 | -1,
  size: number,
  color: string,
  cutoutColor: string
): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(sx, sy)
  const sc = size / 100
  ctx.scale(sc, sc)

  ctx.fillStyle = `${color}1C`
  ctx.fill(new Path2D('M 0 0 L 92 0 C 70 14, 52 24, 38 38 C 24 52, 14 70, 0 92 Z'))

  ctx.strokeStyle = color
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.lineWidth = 2.6
  ctx.stroke(new Path2D('M 0 96 L 0 0 L 96 0'))
  ctx.lineWidth = 1.9
  ctx.stroke(new Path2D('M 8 88 C 12 58, 30 30, 88 8'))
  ctx.stroke(new Path2D('M 14 14 L 14 66 C 24 54, 34 42, 42 34 C 50 26, 62 18, 66 14 Z'))
  ctx.lineWidth = 1.65
  ctx.stroke(new Path2D('M 22 48 C 30 46, 36 40, 36 32 C 36 24, 28 22, 24 28 C 21 33, 25 38, 30 36'))
  ctx.stroke(new Path2D('M 48 22 C 46 30, 40 36, 32 36 C 24 36, 22 28, 28 24 C 33 21, 38 25, 36 30'))

  ctx.fillStyle = color
  ctx.fill(new Path2D('M 76 12 C 84 8, 92 10, 96 14 C 90 18, 82 18, 76 12 Z'))
  ctx.fill(new Path2D('M 12 76 C 8 84, 10 92, 14 96 C 18 90, 18 82, 12 76 Z'))

  ctx.save()
  ctx.translate(14, 14)
  ctx.fillStyle = cutoutColor
  ctx.beginPath()
  ctx.arc(0, 0, 11.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = color
  ctx.lineWidth = 1.7
  ctx.strokeRect(-7.5, -7.5, 15, 15)
  ctx.rotate(Math.PI / 4)
  ctx.strokeRect(-7.5, -7.5, 15, 15)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(0, 0, 2.8, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  ctx.restore()
}

function drawRadialGirihLattice(
  width: number,
  height: number,
  strokeColor: string
): HTMLCanvasElement {
  const c = createOffscreen(width, height)
  const ctx = c.getContext('2d')!
  const step = Math.round(Math.min(width, height) / 8.2)

  ctx.strokeStyle = strokeColor
  ctx.lineWidth = 1.4

  for (let row = -1; row <= Math.ceil(height / step) + 1; row++) {
    for (let col = -1; col <= Math.ceil(width / step) + 1; col++) {
      const cx = col * step + (row % 2 === 0 ? 0 : step / 2)
      const cy = row * step
      const r = step * 0.42

      ctx.globalAlpha = 0.42
      for (const rot of [0, Math.PI / 4]) {
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(rot)
        ctx.strokeRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44)
        ctx.restore()
      }

      ctx.globalAlpha = 0.25
      ctx.beginPath()
      const pts = 8
      for (let i = 0; i <= pts * 2; i++) {
        const a = (i * Math.PI) / pts
        const rr = i % 2 === 0 ? r * 1.08 : r * 0.78
        const px = cx + Math.cos(a) * rr
        const py = cy + Math.sin(a) * rr
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.stroke()

      ctx.fillStyle = strokeColor
      ctx.globalAlpha = 0.34
      ctx.beginPath()
      ctx.arc(cx, cy, 3, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Softly fade lattice behind center text and toward outer vignette
  ctx.globalCompositeOperation = 'destination-in'
  ctx.globalAlpha = 1
  const mask = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    Math.min(width, height) * 0.16,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.64
  )
  mask.addColorStop(0, 'rgba(0,0,0,0.16)')
  mask.addColorStop(0.42, 'rgba(0,0,0,0.85)')
  mask.addColorStop(0.78, 'rgba(0,0,0,0.36)')
  mask.addColorStop(1, 'rgba(0,0,0,0.04)')
  ctx.fillStyle = mask
  ctx.fillRect(0, 0, width, height)

  return c
}

function getCachedBackgroundCanvas(
  themeId: QuranVideoThemeId,
  width: number,
  height: number
): HTMLCanvasElement {
  const key = `${themeId}:${width}x${height}`
  const existing = bgLayerCache.get(key)
  if (existing) return existing

  const canvas = createOffscreen(width, height)
  const ctx = canvas.getContext('2d')!
  const theme = getThemeSpec(themeId)
  const isVertical = height > width
  const isWide = width > height
  const pad = isWide ? 56 : isVertical ? 54 : 52

  if (themeId === 'celestial-night') {
    // Deep velvet astronomical night gradient
    const sky = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      20,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.78
    )
    sky.addColorStop(0, '#0E1B34')
    sky.addColorStop(0.48, '#080F20')
    sky.addColorStop(1, '#03050C')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, width, height)

    // Subtle cosmic nebula tints
    const neb1 = ctx.createRadialGradient(width * 0.2, height * 0.16, 12, width * 0.2, height * 0.16, width * 0.52)
    neb1.addColorStop(0, 'rgba(66, 114, 198, 0.16)')
    neb1.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = neb1
    ctx.fillRect(0, 0, width, height)

    const neb2 = ctx.createRadialGradient(width * 0.82, height * 0.84, 12, width * 0.82, height * 0.84, width * 0.48)
    neb2.addColorStop(0, 'rgba(212, 175, 55, 0.11)')
    neb2.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = neb2
    ctx.fillRect(0, 0, width, height)

    // Delicate starfield with occasional 4-point diffraction spikes
    const rand = createRng(4099)
    ctx.save()
    const starCount = isWide ? 210 : 180
    for (let i = 0; i < starCount; i++) {
      const x = rand() * width
      const y = rand() * height
      const m = rand()
      const r = m > 0.95 ? 2.6 : m > 0.72 ? 1.5 : 0.9
      ctx.fillStyle = m > 0.82 ? '#FFF3D4' : m > 0.5 ? '#D8E7FF' : '#FFFFFF'
      ctx.globalAlpha = 0.14 + rand() * 0.52
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
      if (m > 0.95) {
        ctx.globalAlpha = 0.34
        ctx.fillRect(x - 11, y - 0.7, 22, 1.4)
        ctx.fillRect(x - 0.7, y - 11, 1.4, 22)
      }
    }
    ctx.restore()

    // Subtle astronomical orbit ring centered quietly behind the text
    const cx = width / 2
    const cy = height * 0.49
    const orbitR = Math.min(width, height) * (isWide ? 0.42 : 0.36)
    ctx.save()
    ctx.strokeStyle = theme.accent
    ctx.globalAlpha = 0.15
    ctx.lineWidth = 1.3
    ctx.setLineDash([4, 14])
    ctx.beginPath()
    ctx.arc(cx, cy, orbitR, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])

    ctx.globalAlpha = 0.22
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(cx, cy, orbitR * 1.18, 0, Math.PI * 2)
    ctx.stroke()

    // Warm subtle center sanctuary glow behind text
    const centerAura = ctx.createRadialGradient(cx, cy, 10, cx, cy, orbitR * 1.5)
    centerAura.addColorStop(0, 'rgba(212, 175, 55, 0.11)')
    centerAura.addColorStop(0.55, 'rgba(18, 32, 62, 0.08)')
    centerAura.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.globalAlpha = 1
    ctx.fillStyle = centerAura
    ctx.fillRect(0, 0, width, height)

    // Delicate orbital star nodes
    ctx.fillStyle = theme.accentBright
    ctx.globalAlpha = 0.58
    for (const ang of [-Math.PI * 0.78, Math.PI * 0.22, -Math.PI * 0.18]) {
      ctx.beginPath()
      ctx.arc(cx + Math.cos(ang) * orbitR, cy + Math.sin(ang) * orbitR, 3.4, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()

    // Crisp fine double perimeter frame with gold corner ticks
    ctx.save()
    ctx.strokeStyle = theme.accent
    ctx.globalAlpha = 0.34
    ctx.lineWidth = 1.8
    ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.globalAlpha = 0.16
    ctx.lineWidth = 1.1
    ctx.strokeRect(pad + 14, pad + 14, width - (pad + 14) * 2, height - (pad + 14) * 2)

    ctx.globalAlpha = 0.78
    ctx.lineWidth = 2.6
    const tick = 32
    for (const [x, y, sx, sy] of [
      [pad, pad, 1, 1],
      [width - pad, pad, -1, 1],
      [pad, height - pad, 1, -1],
      [width - pad, height - pad, -1, -1],
    ] as const) {
      ctx.beginPath()
      ctx.moveTo(x + sx * tick, y)
      ctx.lineTo(x, y)
      ctx.lineTo(x, y + sy * tick)
      ctx.stroke()
    }
    ctx.restore()

    // Soft top vignette glow + analog film grain
    drawTextureOverlay(ctx, width, height, 'grain', 14, false)
  } else if (themeId === 'ottoman-parchment') {
    // Rich warm antique Ottoman manuscript parchment
    const pGrad = ctx.createLinearGradient(0, 0, width, height)
    pGrad.addColorStop(0, '#FCF5E6')
    pGrad.addColorStop(0.5, '#F2E3C5')
    pGrad.addColorStop(1, '#E2CA9E')
    ctx.fillStyle = pGrad
    ctx.fillRect(0, 0, width, height)

    const patina = ctx.createRadialGradient(
      width * 0.5,
      height * 0.48,
      Math.min(width, height) * 0.22,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.74
    )
    patina.addColorStop(0, 'rgba(255, 253, 246, 0.34)')
    patina.addColorStop(0.65, 'rgba(165, 120, 62, 0.08)')
    patina.addColorStop(1, 'rgba(104, 68, 28, 0.28)')
    ctx.fillStyle = patina
    ctx.fillRect(0, 0, width, height)

    drawTextureOverlay(ctx, width, height, 'cotton', 42, true)

    const inner = pad + 18
    const cornerSize = isWide ? 102 : isVertical ? 124 : 112
    ctx.save()
    ctx.strokeStyle = theme.accent
    ctx.globalAlpha = 0.66
    ctx.lineWidth = 2.8
    ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.globalAlpha = 0.34
    ctx.lineWidth = 1.2
    ctx.setLineDash([3, 7])
    ctx.strokeRect(pad + 9, pad + 9, width - (pad + 9) * 2, height - (pad + 9) * 2)
    ctx.setLineDash([])
    ctx.globalAlpha = 0.48
    ctx.lineWidth = 1.4
    ctx.strokeRect(inner, inner, width - inner * 2, height - inner * 2)

    ctx.globalAlpha = 0.86
    drawArabesqueCorner(ctx, inner, inner, 1, 1, cornerSize, theme.accent, theme.cutoutColor)
    drawArabesqueCorner(ctx, width - inner, inner, -1, 1, cornerSize, theme.accent, theme.cutoutColor)
    drawArabesqueCorner(ctx, inner, height - inner, 1, -1, cornerSize, theme.accent, theme.cutoutColor)
    drawArabesqueCorner(ctx, width - inner, height - inner, -1, -1, cornerSize, theme.accent, theme.cutoutColor)
    ctx.restore()
  } else {
    // Calm Sanctuary Emerald with Andalusian radial-fading Girih lattice
    const bg = ctx.createLinearGradient(0, 0, width, height)
    bg.addColorStop(0, '#0D4337')
    bg.addColorStop(0.5, '#07261F')
    bg.addColorStop(1, '#041411')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)

    // Soft ambient emerald halo + faint champagne gold apex glow
    const halo = ctx.createRadialGradient(
      width * 0.5,
      height * 0.48,
      16,
      width * 0.5,
      height * 0.48,
      Math.max(width, height) * 0.56
    )
    halo.addColorStop(0, 'rgba(89, 199, 165, 0.24)')
    halo.addColorStop(0.52, 'rgba(40, 120, 96, 0.09)')
    halo.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = halo
    ctx.fillRect(0, 0, width, height)

    const topGold = ctx.createRadialGradient(
      width * 0.5,
      height * 0.04,
      10,
      width * 0.5,
      height * 0.14,
      Math.max(width, height) * 0.48
    )
    topGold.addColorStop(0, 'rgba(224, 199, 123, 0.15)')
    topGold.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = topGold
    ctx.fillRect(0, 0, width, height)

    const lattice = drawRadialGirihLattice(width, height, theme.accentBright)
    ctx.save()
    ctx.globalAlpha = 0.56
    ctx.drawImage(lattice, 0, 0)
    ctx.restore()

    // Architectural perimeter border + top/bottom diamond crests
    ctx.save()
    ctx.strokeStyle = theme.accentBright
    ctx.globalAlpha = 0.34
    ctx.lineWidth = 1.6
    ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.strokeStyle = theme.accent
    ctx.globalAlpha = 0.20
    ctx.lineWidth = 1.1
    ctx.strokeRect(pad + 14, pad + 14, width - (pad + 14) * 2, height - (pad + 14) * 2)

    ctx.globalAlpha = 0.72
    ctx.fillStyle = theme.accentBright
    for (const [mx, my] of [
      [width / 2, pad],
      [width / 2, height - pad],
    ]) {
      ctx.beginPath()
      ctx.moveTo(mx, my - 7)
      ctx.lineTo(mx + 7, my)
      ctx.lineTo(mx, my + 7)
      ctx.lineTo(mx - 7, my)
      ctx.closePath()
      ctx.fill()
    }
    ctx.restore()

    drawTextureOverlay(ctx, width, height, 'grain', 15, false)
  }

  bgLayerCache.set(key, canvas)
  return canvas
}

/* =========================================================
   Smart Arabic Word Wrapping & Auto-Fit Ayah Slide Layout
   ========================================================= */

interface AyahSlideLayout {
  lines: string[]
  fontSize: number
  lineHeightPx: number
  weight: number
}

interface AyahSlideTiming {
  ayahIndex: number
  ayahNumberInSurah: number
  startTime: number
  endTime: number
  layout: AyahSlideLayout
}

function greedyWrapArabic(
  ctx: CanvasRenderingContext2D,
  words: string[],
  maxWidth: number
): string[] {
  if (words.length === 0) return []
  const lines: string[] = []
  let current = words[0]
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate
    } else {
      lines.push(current)
      current = words[i]
    }
  }
  lines.push(current)
  return lines
}

/**
 * Wraps Arabic words cleanly with line-balance refinement so multi-line verses
 * look harmonious without lonely orphan words on the final line.
 */
function wrapBalancedArabicWords(
  ctx: CanvasRenderingContext2D,
  words: string[],
  maxWidth: number
): string[] {
  const initial = greedyWrapArabic(ctx, words, maxWidth)
  if (initial.length <= 1) return initial

  const targetLines = initial.length
  let lo = maxWidth * 0.62
  let hi = maxWidth
  let best = initial

  for (let iter = 0; iter < 6; iter++) {
    const mid = (lo + hi) / 2
    const candidate = greedyWrapArabic(ctx, words, mid)
    if (candidate.length <= targetLines) {
      best = candidate
      hi = mid
    } else {
      lo = mid
    }
  }
  return best
}

function drawMishkahWatermark(
  ctx: CanvasRenderingContext2D,
  rightEdgeX: number,
  centerY: number,
  theme: VideoThemeSpec,
  themeId: QuranVideoThemeId,
  isWide: boolean,
  isVertical: boolean
): void {
  const iconSize = isWide ? 34 : isVertical ? 38 : 34
  const padX = isWide ? 14 : isVertical ? 16 : 14
  const padY = isWide ? 7 : isVertical ? 8 : 7
  const gap = isWide ? 11 : 12
  const arFontSize = isWide ? 24 : isVertical ? 27 : 23
  const sepFontSize = isWide ? 18 : isVertical ? 20 : 17
  const enFontSize = isWide ? 13 : isVertical ? 14 : 12

  const arFont = `700 ${arFontSize}px "Amiri", "IBM Plex Sans Arabic", serif`
  const sepFont = `400 ${sepFontSize}px "IBM Plex Sans Arabic", system-ui, sans-serif`
  const enFont = `600 ${enFontSize}px "IBM Plex Sans Arabic", system-ui, sans-serif`
  const spacedCtx = ctx as CanvasRenderingContext2D & { letterSpacing?: string }

  ctx.save()
  ctx.font = arFont
  const wArabic = ctx.measureText('مِشكاة').width
  ctx.font = sepFont
  const wDot = ctx.measureText('·').width + 14
  ctx.font = enFont
  ctx.direction = 'ltr'
  if ('letterSpacing' in spacedCtx) spacedCtx.letterSpacing = '2px'
  const wLatin = ctx.measureText('MISHKAH').width + 2
  if ('letterSpacing' in spacedCtx) spacedCtx.letterSpacing = '0px'

  const pillW = padX + iconSize + gap + wArabic + wDot + wLatin + padX
  const pillH = iconSize + padY * 2
  const pillX = rightEdgeX - pillW
  const pillY = centerY - pillH / 2
  const pillR = pillH / 2

  ctx.globalAlpha = 1
  ctx.beginPath()
  ctx.roundRect(pillX, pillY, pillW, pillH, pillR)
  ctx.fillStyle = theme.isLight
    ? 'rgba(252, 246, 233, 0.78)'
    : themeId === 'emerald-calm'
      ? 'rgba(5, 24, 20, 0.62)'
      : 'rgba(7, 11, 20, 0.62)'
  ctx.fill()
  ctx.strokeStyle = theme.badgeBorder
  ctx.lineWidth = 1.4
  ctx.stroke()

  // Right-to-left layout inside pill: [Logo Icon] مِشكاة · MISHKAH
  let cursorX = rightEdgeX - padX
  const iconX = cursorX - iconSize
  const iconY = centerY - iconSize / 2
  const iconR = Math.round(iconSize * 0.24)
  const logoImg = getReadyMishkahLogo()
  const accentColor = themeId === 'emerald-calm' ? theme.accentBright : theme.accent

  let drewImage = false
  if (logoImg) {
    try {
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(iconX, iconY, iconSize, iconSize, iconR)
      ctx.clip()
      ctx.drawImage(logoImg, iconX, iconY, iconSize, iconSize)
      ctx.restore()
      drewImage = true
    } catch {
      drewImage = false
    }
  }

  if (!drewImage) {
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(iconX, iconY, iconSize, iconSize, iconR)
    ctx.fillStyle = theme.isLight ? '#181410' : '#090D14'
    ctx.fill()
    ctx.restore()
    drawMishkahEmblem(
      ctx,
      iconX + iconSize / 2,
      iconY + iconSize / 2,
      iconSize / 56,
      theme.isLight ? '#D4AF37' : accentColor,
      theme.isLight ? '#181410' : '#090D14',
      0.98
    )
  }

  // Fine frame around logo tile for crisp contrast on every theme
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(iconX, iconY, iconSize, iconSize, iconR)
  ctx.strokeStyle = theme.badgeBorder
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.restore()

  cursorX = iconX - gap

  ctx.textBaseline = 'middle'
  ctx.globalAlpha = 0.96
  ctx.fillStyle = theme.isLight ? '#241A10' : accentColor
  ctx.direction = 'rtl'
  ctx.textAlign = 'right'
  ctx.font = arFont
  ctx.fillText('مِشكاة', cursorX, centerY + 1)
  cursorX -= wArabic

  ctx.globalAlpha = 0.56
  ctx.fillStyle = theme.inkMuted
  ctx.textAlign = 'center'
  ctx.font = sepFont
  ctx.fillText('·', cursorX - wDot / 2, centerY + 1)
  cursorX -= wDot

  ctx.globalAlpha = 0.9
  ctx.fillStyle = theme.isLight ? theme.accent : theme.inkPrimary
  ctx.direction = 'ltr'
  ctx.textAlign = 'right'
  ctx.font = enFont
  if ('letterSpacing' in spacedCtx) spacedCtx.letterSpacing = '2px'
  ctx.fillText('MISHKAH', cursorX, centerY + 1)
  if ('letterSpacing' in spacedCtx) spacedCtx.letterSpacing = '0px'

  ctx.restore()
}

function getSafeTextBounds(
  aspect: QuranVideoAspect,
  width: number,
  height: number,
  options: QuranVideoDisplayOptions
): { maxWidth: number; maxHeight: number; centerY: number; topReserve: number; bottomReserve: number } {
  const hasTop = options.showSurahName || options.showAyahNumber
  const hasBottomMeta = options.showReciterName
  const hasWatermark = options.showWatermark

  if (aspect === '16:9') {
    const topReserve = hasTop ? 200 : 120
    const bottomReserve = hasBottomMeta ? 185 : hasWatermark ? 156 : 130
    return {
      maxWidth: width - 320,
      maxHeight: height - topReserve - bottomReserve,
      centerY: topReserve + (height - topReserve - bottomReserve) / 2,
      topReserve,
      bottomReserve,
    }
  }

  if (aspect === '9:16') {
    const topReserve = hasTop ? 330 : 200
    const bottomReserve = hasBottomMeta ? 310 : hasWatermark ? 240 : 220
    return {
      maxWidth: width - 196,
      maxHeight: height - topReserve - bottomReserve,
      centerY: topReserve + (height - topReserve - bottomReserve) / 2,
      topReserve,
      bottomReserve,
    }
  }

  // 1:1
  const topReserve = hasTop ? 215 : 135
  const bottomReserve = hasBottomMeta ? 226 : hasWatermark ? 170 : 145
  return {
    maxWidth: width - 200,
    maxHeight: height - topReserve - bottomReserve,
    centerY: topReserve + (height - topReserve - bottomReserve) / 2,
    topReserve,
    bottomReserve,
  }
}

function getLineHeightFactor(aspect: QuranVideoAspect, lineCount: number): number {
  if (aspect === '16:9') return lineCount >= 5 ? 1.92 : 2.1
  if (aspect === '9:16') return lineCount >= 7 ? 1.98 : 2.16
  return lineCount >= 5 ? 1.96 : 2.14
}

function fitSingleBlockLayout(
  ctx: CanvasRenderingContext2D,
  text: string,
  aspect: QuranVideoAspect,
  maxWidth: number,
  maxHeight: number,
  minFontSize: number
): AyahSlideLayout | null {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const startFont = aspect === '16:9' ? 76 : aspect === '9:16' ? 62 : 60
  const weight = 400

  for (let fs = startFont; fs >= minFontSize; fs -= 2) {
    ctx.font = `${weight} ${fs}px "Amiri Quran", "Scheherazade New", "Amiri", serif`
    ctx.direction = 'rtl'
    const lines = wrapBalancedArabicWords(ctx, words, maxWidth)
    const lh = fs * getLineHeightFactor(aspect, lines.length)
    const totalH = lines.length * lh
    // Guard against any single ultra-long token overflowing horizontally
    const widest = lines.reduce((m, line) => Math.max(m, ctx.measureText(line).width), 0)
    if (totalH <= maxHeight && widest <= maxWidth * 1.04) {
      return { lines, fontSize: fs, lineHeightPx: lh, weight }
    }
  }
  return null
}

function splitTextIntoReadableChunks(text: string, targetChunks: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (words.length <= 2 || targetChunks <= 1) return [text.trim()]
  const chunks: string[] = []
  const chunkCount = Math.min(targetChunks, words.length)
  const baseSize = Math.floor(words.length / chunkCount)
  let extra = words.length % chunkCount
  let cursor = 0
  for (let i = 0; i < chunkCount; i++) {
    const size = baseSize + (extra > 0 ? 1 : 0)
    if (extra > 0) extra -= 1
    chunks.push(words.slice(cursor, cursor + size).join(' '))
    cursor += size
  }
  return chunks.filter(Boolean)
}

/**
 * Layouts an ayah at a comfortably readable Uthmani font size.
 * Normal ayahs always render on 1 serene screen; ultra-long ayahs (e.g. 2:282)
 * automatically split into balanced sequential slides so Arabic text stays crisp.
 */
function buildAyahSlides(
  ctx: CanvasRenderingContext2D,
  cleanText: string,
  aspect: QuranVideoAspect,
  maxWidth: number,
  maxHeight: number
): Array<{ text: string; layout: AyahSlideLayout; charWeight: number }> {
  const framedText = `﴿ ${cleanText} ﴾`
  const minComfort = aspect === '16:9' ? 32 : 28

  const single = fitSingleBlockLayout(ctx, framedText, aspect, maxWidth, maxHeight, minComfort)
  if (single) {
    return [{ text: framedText, layout: single, charWeight: Math.max(1, cleanText.length) }]
  }

  // Progressively split ultra-long ayahs until each slide reads comfortably
  const maxSplits = Math.min(12, Math.max(2, Math.ceil(cleanText.length / 110)))
  for (let parts = 2; parts <= maxSplits; parts++) {
    const rawChunks = splitTextIntoReadableChunks(cleanText, parts)
    const framedChunks = rawChunks.map((chunk, idx) => {
      if (idx === 0) return `﴿ ${chunk}`
      if (idx === rawChunks.length - 1) return `${chunk} ﴾`
      return chunk
    })

    const layouts: AyahSlideLayout[] = []
    let allFit = true
    for (const chunkText of framedChunks) {
      const fit = fitSingleBlockLayout(ctx, chunkText, aspect, maxWidth, maxHeight, minComfort)
      if (!fit) {
        allFit = false
        break
      }
      layouts.push(fit)
    }

    if (allFit) {
      return framedChunks.map((chunkText, idx) => ({
        text: chunkText,
        layout: layouts[idx],
        charWeight: Math.max(1, rawChunks[idx].length),
      }))
    }
  }

  // Ultimate fallback: smaller font on single screen so nothing is ever lost
  const fallbackFit = fitSingleBlockLayout(ctx, framedText, aspect, maxWidth, maxHeight, 16)
  if (fallbackFit) {
    return [{ text: framedText, layout: fallbackFit, charWeight: Math.max(1, cleanText.length) }]
  }
  const words = framedText.split(/\s+/)
  ctx.font = '400 18px "Amiri Quran", "Amiri", serif'
  const lines = wrapBalancedArabicWords(ctx, words, maxWidth)
  return [
    {
      text: framedText,
      layout: { lines, fontSize: 18, lineHeightPx: 18 * 1.9, weight: 400 },
      charWeight: 1,
    },
  ]
}

/* =========================================================
   Frame Renderer (Ultra-fast: Blit cached BG + text + bar)
   ========================================================= */

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return 1 - Math.pow(1 - c, 3)
}

function easeInCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return c * c * c
}

export interface RenderFrameParams {
  ctx: CanvasRenderingContext2D
  width: number
  height: number
  surahName: string
  reciterName: string
  ayahNumberInSurah: number
  layout: AyahSlideLayout
  options: QuranVideoDisplayOptions
  /** 0..1 opacity for smooth ayah fade transition */
  textAlpha: number
  /** subtle vertical offset in px (e.g. 10 -> 0 during fade-in) */
  textOffsetY?: number
  /** 0..1 overall video progress for the thin bottom bar */
  overallProgress: number
  /** Optional ayah marker positions (0..1) along the progress bar */
  markerFractions?: number[]
  /** 0..1 gentle breathing shimmer phase */
  ambientPhase?: number
}

export function renderQuranVideoFrame(params: RenderFrameParams): void {
  const {
    ctx,
    width,
    height,
    surahName,
    reciterName,
    ayahNumberInSurah,
    layout,
    options,
    textAlpha,
    textOffsetY = 0,
    overallProgress,
    markerFractions,
    ambientPhase = 0,
  } = params

  const theme = getThemeSpec(options.theme)
  const isWide = width > height
  const isVertical = height > width
  const pad = isWide ? 56 : isVertical ? 54 : 52

  // 1. Blit pre-rendered luxurious background layer (< 0.5ms)
  const bg = getCachedBackgroundCanvas(options.theme, width, height)
  ctx.drawImage(bg, 0, 0)

  // 2. Ultra-subtle living light breath (no filters, zero frame drops)
  if (!theme.isLight) {
    const pulse = 0.03 + 0.025 * (0.5 + 0.5 * Math.sin(ambientPhase))
    const glow = ctx.createRadialGradient(
      width * 0.5,
      height * 0.46,
      20,
      width * 0.5,
      height * 0.46,
      Math.min(width, height) * 0.52
    )
    glow.addColorStop(
      0,
      options.theme === 'celestial-night'
        ? `rgba(212, 175, 55, ${pulse})`
        : `rgba(89, 199, 165, ${pulse * 1.15})`
    )
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, width, height)
  }

  // 3. Top Header Metadata Pill (Surah Name and/or Ayah Number)
  const topY = isWide ? 128 : isVertical ? 196 : 132
  const headerParts: string[] = []
  if (options.showSurahName && surahName.trim()) headerParts.push(surahName.trim())
  if (options.showAyahNumber) headerParts.push(`الآية ${toArabicDigits(ayahNumberInSurah)}`)

  if (headerParts.length > 0) {
    const headerLabel = headerParts.join('  ·  ')
    const headerFontSize = isWide ? 30 : isVertical ? 34 : 28
    ctx.save()
    ctx.font = `600 ${headerFontSize}px "IBM Plex Sans Arabic", system-ui, sans-serif`
    ctx.direction = 'rtl'
    const tw = ctx.measureText(headerLabel).width
    const pillPadX = isWide ? 44 : 40
    const pillH = isWide ? 62 : isVertical ? 68 : 58
    const pillW = tw + pillPadX * 2

    ctx.beginPath()
    ctx.roundRect(width / 2 - pillW / 2, topY - pillH / 2, pillW, pillH, pillH / 2)
    ctx.fillStyle = theme.badgeBg
    ctx.fill()
    ctx.strokeStyle = theme.badgeBorder
    ctx.lineWidth = 1.6
    ctx.stroke()

    ctx.fillStyle = options.theme === 'emerald-calm' ? theme.accentBright : theme.accent
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(headerLabel, width / 2, topY + 1)

    // Delicate flanking dividers on wide/square & manuscript themes
    if (options.theme === 'ottoman-parchment') {
      drawOrnateArabesqueDivider(ctx, width / 2, topY + pillH * 0.85, isWide ? 96 : 82, theme.accent)
    } else {
      ctx.globalAlpha = 0.32
      ctx.strokeStyle = options.theme === 'emerald-calm' ? theme.accentBright : theme.accent
      ctx.lineWidth = 1.2
      const arm = isWide ? 110 : 72
      const gap = 22
      ctx.beginPath()
      ctx.moveTo(width / 2 - pillW / 2 - gap, topY)
      ctx.lineTo(width / 2 - pillW / 2 - gap - arm, topY)
      ctx.moveTo(width / 2 + pillW / 2 + gap, topY)
      ctx.lineTo(width / 2 + pillW / 2 + gap + arm, topY)
      ctx.stroke()
    }
    ctx.restore()
  }

  // 4. Main Ayah Text (balanced wrapping, Uthmani font, smooth fade)
  const bounds = getSafeTextBounds(options.aspect, width, height, options)
  const totalTextH = layout.lines.length * layout.lineHeightPx
  const startY = bounds.centerY - totalTextH / 2 + layout.lineHeightPx / 2 + textOffsetY

  if (textAlpha > 0.005) {
    ctx.save()
    ctx.globalAlpha = Math.max(0, Math.min(1, textAlpha))
    ctx.font = `${layout.weight} ${layout.fontSize}px "Amiri Quran", "Scheherazade New", "Amiri", serif`
    ctx.direction = 'rtl'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = theme.inkPrimary

    if (!theme.isLight) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
      ctx.shadowBlur = 18
      ctx.shadowOffsetY = 4
    }

    for (let i = 0; i < layout.lines.length; i++) {
      ctx.fillText(layout.lines[i], width / 2, startY + i * layout.lineHeightPx)
    }
    ctx.restore()
  }

  // 5. Bottom Reciter Label (if enabled)
  const progressY = height - pad - (isWide ? 24 : 30)
  const barMarginX = pad + (isWide ? 36 : 30)
  if (options.showReciterName && reciterName.trim()) {
    const reciterY = isWide ? height - 146 : isVertical ? height - 216 : height - 180
    const reciterText = `بصوت القارئ · ${reciterName.trim()}`
    const reciterFontSize = isWide ? 26 : isVertical ? 30 : 25

    ctx.save()
    if (options.theme === 'ottoman-parchment') {
      drawOrnateArabesqueDivider(ctx, width / 2, reciterY - 40, isWide ? 82 : 68, theme.accent)
    } else {
      ctx.strokeStyle = options.theme === 'emerald-calm' ? theme.accentBright : theme.accent
      ctx.globalAlpha = 0.42
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(width / 2 - 58, reciterY - 34)
      ctx.lineTo(width / 2 + 58, reciterY - 34)
      ctx.stroke()
      ctx.fillStyle = options.theme === 'emerald-calm' ? theme.accentBright : theme.accent
      ctx.beginPath()
      ctx.arc(width / 2, reciterY - 34, 3, 0, Math.PI * 2)
      ctx.fill()
    }

    ctx.globalAlpha = 0.94
    ctx.font = `500 ${reciterFontSize}px "IBM Plex Sans Arabic", system-ui, sans-serif`
    ctx.direction = 'rtl'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = theme.inkMuted
    ctx.fillText(reciterText, width / 2, reciterY)
    ctx.restore()
  }

  // 6. Refined Platform Watermark Badge («مِشكاة · MISHKAH» + Platform Logo)
  if (options.showWatermark) {
    const wmY = progressY - (isWide ? 46 : isVertical ? 52 : 46)
    drawMishkahWatermark(ctx, width - barMarginX, wmY, theme, options.theme, isWide, isVertical)
  }

  // 7. Thin Calm Progress Bar at the bottom of the frame
  const barW = width - barMarginX * 2
  const barH = isWide ? 6 : 7
  const barR = barH / 2
  const pct = Math.max(0, Math.min(1, overallProgress))

  ctx.save()
  ctx.beginPath()
  ctx.roundRect(barMarginX, progressY - barH / 2, barW, barH, barR)
  ctx.fillStyle = theme.progressTrack
  ctx.fill()

  // Optional delicate tick dividers between ayahs (only when <= 30 ayahs to stay clean)
  if (markerFractions && markerFractions.length > 0 && markerFractions.length <= 29) {
    ctx.fillStyle = theme.isLight ? 'rgba(90,62,24,0.28)' : 'rgba(255,255,255,0.24)'
    for (const frac of markerFractions) {
      if (frac <= 0.01 || frac >= 0.99) continue
      ctx.fillRect(barMarginX + barW * frac - 1, progressY - barH / 2 - 2, 2, barH + 4)
    }
  }

  if (pct > 0.002) {
    const fillW = Math.max(barH, barW * pct)
    const grad = ctx.createLinearGradient(barMarginX, 0, barMarginX + barW, 0)
    grad.addColorStop(0, theme.progressFillStart)
    grad.addColorStop(1, theme.progressFillEnd)
    ctx.beginPath()
    ctx.roundRect(barMarginX, progressY - barH / 2, fillW, barH, barR)
    ctx.fillStyle = grad
    ctx.fill()
  }
  ctx.restore()
}

/* =========================================================
   Live Static Preview Helper (used in UI before recording)
   ========================================================= */

export function renderQuranVideoPreview(
  canvas: HTMLCanvasElement,
  params: {
    surahNumber: number
    surahName: string
    reciterName: string
    ayah: QuranAyah | null
    options: QuranVideoDisplayOptions
    sampleProgress?: number
  }
): void {
  const aspectSpec = getAspectSpec(params.options.aspect)
  if (canvas.width !== aspectSpec.width) canvas.width = aspectSpec.width
  if (canvas.height !== aspectSpec.height) canvas.height = aspectSpec.height

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const rawText = params.ayah
    ? stripLeadingBismillah(params.surahNumber, params.ayah.numberInSurah, params.ayah.text)
    : 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ'
  const ayahNum = params.ayah?.numberInSurah ?? 1

  const bounds = getSafeTextBounds(params.options.aspect, aspectSpec.width, aspectSpec.height, params.options)
  const slides = buildAyahSlides(ctx, rawText, params.options.aspect, bounds.maxWidth, bounds.maxHeight)

  renderQuranVideoFrame({
    ctx,
    width: aspectSpec.width,
    height: aspectSpec.height,
    surahName: params.surahName,
    reciterName: params.reciterName,
    ayahNumberInSurah: ayahNum,
    layout: slides[0].layout,
    options: params.options,
    textAlpha: 1,
    textOffsetY: 0,
    overallProgress: params.sampleProgress ?? 0.36,
    ambientPhase: 0.9,
  })
}

/* =========================================================
   Audio Pre-Fetching (CORS via EveryAyah) + Bounded Concurrency
   ========================================================= */

async function fetchSingleAyahArrayBuffer(
  reciterId: ReciterId,
  surahNumber: number,
  ayahNumberInSurah: number,
  signal: AbortSignal
): Promise<ArrayBuffer> {
  const url = getAyahAudioCorsUrl(reciterId, surahNumber, ayahNumberInSurah)
  let lastErr: unknown = null

  for (let attempt = 0; attempt < 2; attempt++) {
    if (signal.aborted) {
      throw new DOMException('Aborted', 'AbortError')
    }
    try {
      const res = await fetch(url, { mode: 'cors', signal })
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      const buf = await res.arrayBuffer()
      if (buf.byteLength === 0) {
        throw new Error('ملف صوتي فارغ')
      }
      return buf
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err
      lastErr = err
      if (attempt === 0) {
        await new Promise((r) => window.setTimeout(r, 400))
      }
    }
  }

  throw new Error(
    `تعذر تحميل صوت الآية ${toArabicDigits(ayahNumberInSurah)} (${lastErr instanceof Error ? lastErr.message : 'خطأ شبكة'})`
  )
}

async function fetchAllAyahBuffers(
  reciterId: ReciterId,
  surahNumber: number,
  ayahs: QuranAyah[],
  signal: AbortSignal,
  onCount: (loaded: number, total: number, ayahNum: number) => void
): Promise<ArrayBuffer[]> {
  const results = new Array<ArrayBuffer>(ayahs.length)
  let nextIdx = 0
  let completed = 0
  const concurrency = Math.min(4, ayahs.length)

  const worker = async () => {
    while (nextIdx < ayahs.length) {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
      const current = nextIdx++
      const ayah = ayahs[current]
      results[current] = await fetchSingleAyahArrayBuffer(
        reciterId,
        surahNumber,
        ayah.numberInSurah,
        signal
      )
      completed += 1
      onCount(completed, ayahs.length, ayah.numberInSurah)
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()))
  return results
}

function getAudioContextCtor(): typeof AudioContext {
  const win = window as Window & { webkitAudioContext?: typeof AudioContext }
  const Ctor = window.AudioContext ?? win.webkitAudioContext
  if (!Ctor) {
    throw new Error('متصفحك لا يدعم Web Audio API المطلوب لدمج الصوت.')
  }
  return Ctor
}

/* =========================================================
   Main Export Pipeline:
   1. WebCodecs (H.264 + AAC-LC) + mp4-muxer (fastStart: 'in-memory')
   2. MediaRecorder (video/mp4) + Pure-TS non-fragmented faststart remuxer
   3. MediaRecorder (video/webm) + Pure-TS EBML duration patcher (.webm)
   ========================================================= */

const INTRO_PAD_SECONDS = 0.35
const AYAH_GAP_SECONDS = 0.14
const OUTRO_PAD_SECONDS = 0.65
const MAX_FULL_PREDECODE_BYTES = 15 * 1024 * 1024 // decode all upfront up to ~15MB MP3; stream-decode huge full-surah clips to avoid OOM
const WEBM_FALLBACK_WARNING =
  'متصفحك الحالي لا يدعم تصدير MP4 قياسي مباشرة، لذا حُفظ الفيديو بصيغة WebM الحقيقية مع ضبط المدة بدقة. لنشر الحالات/القصص على فيسبوك وواتساب يُنصح باستخدام Chrome أو Edge أو Safari حديث للحصول على ملف MP4 متوافق.'

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0))
}

function getOfflineAudioContextCtor(): typeof OfflineAudioContext {
  const win = window as Window & { webkitOfflineAudioContext?: typeof OfflineAudioContext }
  const Ctor = window.OfflineAudioContext ?? win.webkitOfflineAudioContext
  if (!Ctor) {
    throw new Error('متصفحك لا يدعم OfflineAudioContext المطلوب لمعالجة الصوت.')
  }
  return Ctor
}

async function resampleAudioBuffer(
  source: AudioBuffer,
  targetChannels: number,
  targetSampleRate: number
): Promise<AudioBuffer> {
  if (source.sampleRate === targetSampleRate && source.numberOfChannels === targetChannels) {
    return source
  }
  const targetLength = Math.max(1, Math.round(source.duration * targetSampleRate))
  const OfflineCtor = getOfflineAudioContextCtor()
  const offline = new OfflineCtor(targetChannels, targetLength, targetSampleRate)
  const srcNode = offline.createBufferSource()
  srcNode.buffer = source
  srcNode.connect(offline.destination)
  srcNode.start(0)
  return await offline.startRendering()
}

async function waitEncoderBackpressure(
  getQueueSize: () => number,
  maxQueue: number,
  signal: AbortSignal,
  getError: () => unknown
): Promise<void> {
  while (getQueueSize() > maxQueue) {
    if (signal.aborted) throw new DOMException('تم إلغاء إنشاء الفيديو', 'AbortError')
    const err = getError()
    if (err) throw err instanceof Error ? err : new Error(String(err))
    await new Promise((resolve) => window.setTimeout(resolve, 4))
  }
}

async function encodeSilenceSamples(params: {
  audioEncoder: AudioEncoder
  totalSamples: number
  startSampleOffset: number
  sampleRate: number
  numberOfChannels: number
  signal: AbortSignal
  getError: () => unknown
}): Promise<number> {
  const {
    audioEncoder,
    totalSamples,
    sampleRate,
    numberOfChannels,
    signal,
    getError,
  } = params
  let offset = params.startSampleOffset
  let remaining = totalSamples
  const maxChunk = Math.min(AUDIO_CHUNK_FRAMES * 4, Math.max(1, totalSamples))
  const zeros = new Float32Array(maxChunk * numberOfChannels)

  while (remaining > 0) {
    if (signal.aborted) throw new DOMException('تم إلغاء إنشاء الفيديو', 'AbortError')
    const err = getError()
    if (err) throw err instanceof Error ? err : new Error(String(err))
    await waitEncoderBackpressure(() => audioEncoder.encodeQueueSize, 24, signal, getError)

    const frames = Math.min(AUDIO_CHUNK_FRAMES, remaining)
    const slice =
      frames * numberOfChannels === zeros.length
        ? zeros
        : zeros.subarray(0, frames * numberOfChannels)
    const timestampUs = Math.round((offset / sampleRate) * 1_000_000)

    const audioData = new AudioData({
      format: 'f32-planar',
      sampleRate,
      numberOfFrames: frames,
      numberOfChannels,
      timestamp: timestampUs,
      data: slice,
    })
    try {
      audioEncoder.encode(audioData)
    } finally {
      audioData.close()
    }

    offset += frames
    remaining -= frames
  }

  return offset
}

async function encodeAudioBufferSamples(params: {
  audioEncoder: AudioEncoder
  buffer: AudioBuffer
  startSampleOffset: number
  sampleRate: number
  numberOfChannels: number
  signal: AbortSignal
  getError: () => unknown
}): Promise<number> {
  const {
    audioEncoder,
    buffer,
    sampleRate,
    numberOfChannels,
    signal,
    getError,
  } = params
  let offset = params.startSampleOffset
  const totalFrames = buffer.length
  const channels: Float32Array[] = []
  for (let ch = 0; ch < numberOfChannels; ch++) {
    channels.push(buffer.getChannelData(Math.min(ch, buffer.numberOfChannels - 1)))
  }

  const reusable = new Float32Array(AUDIO_CHUNK_FRAMES * numberOfChannels)
  let pos = 0

  while (pos < totalFrames) {
    if (signal.aborted) throw new DOMException('تم إلغاء إنشاء الفيديو', 'AbortError')
    const err = getError()
    if (err) throw err instanceof Error ? err : new Error(String(err))
    await waitEncoderBackpressure(() => audioEncoder.encodeQueueSize, 24, signal, getError)

    const frames = Math.min(AUDIO_CHUNK_FRAMES, totalFrames - pos)
    const planar =
      frames === AUDIO_CHUNK_FRAMES
        ? reusable
        : new Float32Array(frames * numberOfChannels)

    for (let ch = 0; ch < numberOfChannels; ch++) {
      planar.set(channels[ch].subarray(pos, pos + frames), ch * frames)
    }

    const timestampUs = Math.round((offset / sampleRate) * 1_000_000)
    const audioData = new AudioData({
      format: 'f32-planar',
      sampleRate,
      numberOfFrames: frames,
      numberOfChannels,
      timestamp: timestampUs,
      data: planar,
    })
    try {
      audioEncoder.encode(audioData)
    } finally {
      audioData.close()
    }

    pos += frames
    offset += frames
  }

  return offset
}

function resolveSlideVisualState(
  timeline: AyahSlideTiming[],
  nowTime: number,
  outroStartTime: number,
  firstAyahLayout: AyahSlideLayout,
  firstAyahNum: number
): { activeSlide: AyahSlideTiming; textAlpha: number; textOffsetY: number } {
  let activeSlide: AyahSlideTiming | null = null
  let lastStartedSlide: AyahSlideTiming | null = null

  for (let i = 0; i < timeline.length; i++) {
    const sl = timeline[i]
    if (nowTime >= sl.startTime) {
      lastStartedSlide = sl
    }
    if (nowTime >= sl.startTime && nowTime <= sl.endTime) {
      activeSlide = sl
      break
    }
  }

  if (activeSlide) {
    const dur = Math.max(0.15, activeSlide.endTime - activeSlide.startTime)
    const fadeDur = Math.min(0.42, dur * 0.22)
    const into = nowTime - activeSlide.startTime
    const left = activeSlide.endTime - nowTime
    if (into < fadeDur) {
      const p = easeOutCubic(into / fadeDur)
      return { activeSlide, textAlpha: p, textOffsetY: (1 - p) * 12 }
    }
    if (left < fadeDur) {
      const p = easeInCubic(left / fadeDur)
      return { activeSlide, textAlpha: p, textOffsetY: (1 - p) * -6 }
    }
    return { activeSlide, textAlpha: 1, textOffsetY: 0 }
  }

  if (timeline.length > 0 && nowTime > outroStartTime) {
    const last = timeline[timeline.length - 1]
    const after = nowTime - outroStartTime
    return {
      activeSlide: last,
      textAlpha: Math.max(0, 1 - easeInCubic(after / OUTRO_PAD_SECONDS)) * 0.9,
      textOffsetY: 0,
    }
  }

  if (lastStartedSlide) {
    return { activeSlide: lastStartedSlide, textAlpha: 0, textOffsetY: 0 }
  }

  return {
    activeSlide: {
      ayahIndex: 0,
      ayahNumberInSurah: firstAyahNum,
      startTime: INTRO_PAD_SECONDS,
      endTime: INTRO_PAD_SECONDS + 1,
      layout: firstAyahLayout,
    },
    textAlpha: 0,
    textOffsetY: 0,
  }
}

/* =========================================================
   Tier 1: WebCodecs (H.264 + AAC-LC) + mp4-muxer (fastStart: 'in-memory')
   Non-fragmented standard MP4, exact mvhd/tkhd/mdhd duration, faster than real-time
   ========================================================= */

async function generateWithWebCodecsMp4(params: {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  aspectSpec: VideoAspectSpec
  surahNumber: number
  surahName: string
  surahEnglishName?: string
  reciterName: string
  ayahs: QuranAyah[]
  rawBuffers: ArrayBuffer[]
  ayahSlideSets: Array<Array<{ text: string; layout: AyahSlideLayout; charWeight: number }>>
  options: QuranVideoDisplayOptions
  posterDataUrl?: string
  support: WebCodecsMp4Support
  onProgress: (progress: VideoExportProgress) => void
  signal: AbortSignal
}): Promise<VideoExportResult> {
  const {
    canvas,
    ctx,
    aspectSpec,
    surahNumber,
    surahName,
    surahEnglishName,
    reciterName,
    ayahs,
    rawBuffers,
    ayahSlideSets,
    options,
    posterDataUrl,
    support,
    onProgress,
    signal,
  } = params

  const abortError = () => new DOMException('تم إلغاء إنشاء الفيديو', 'AbortError')
  const sampleRate = support.audioConfig.sampleRate
  const numberOfChannels = support.audioConfig.numberOfChannels

  // Estimate initial total duration from MP3 byte sizes (128kbps = 16KB/s) for progress reporting
  let estimatedTotalDuration =
    INTRO_PAD_SECONDS +
    OUTRO_PAD_SECONDS +
    rawBuffers.reduce((sum, b) => sum + b.byteLength / 16_000, 0) +
    Math.max(0, ayahs.length - 1) * AYAH_GAP_SECONDS

  // Build initial marker fractions estimate
  const markerFractions: number[] = []
  {
    let c = INTRO_PAD_SECONDS
    for (let i = 0; i < rawBuffers.length; i++) {
      if (i > 0) markerFractions.push(Math.min(0.99, c / Math.max(0.1, estimatedTotalDuration)))
      c += rawBuffers[i].byteLength / 16_000
      if (i < rawBuffers.length - 1) c += AYAH_GAP_SECONDS
    }
  }

  const target = new ArrayBufferTarget()
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width: aspectSpec.width,
      height: aspectSpec.height,
      frameRate: VIDEO_FPS,
    },
    audio: {
      codec: 'aac',
      numberOfChannels,
      sampleRate,
    },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  })

  let videoError: unknown = null
  let audioError: unknown = null

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      try {
        muxer.addVideoChunk(chunk, meta)
      } catch (err) {
        videoError = err
      }
    },
    error: (err) => {
      videoError = err
    },
  })

  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => {
      try {
        muxer.addAudioChunk(chunk, meta)
      } catch (err) {
        audioError = err
      }
    },
    error: (err) => {
      audioError = err
    },
  })

  const AudioCtxCtor = getAudioContextCtor()
  const decodeCtx = new AudioCtxCtor()

  const closeAll = () => {
    try {
      if (videoEncoder.state !== 'closed') videoEncoder.close()
    } catch {
      // Ignore
    }
    try {
      if (audioEncoder.state !== 'closed') audioEncoder.close()
    } catch {
      // Ignore
    }
    void decodeCtx.close().catch(() => undefined)
  }

  try {
    videoEncoder.configure(support.videoConfig)
    audioEncoder.configure(support.audioConfig)

    const throwIfFailed = () => {
      if (signal.aborted) throw abortError()
      if (videoError) throw videoError instanceof Error ? videoError : new Error(String(videoError))
      if (audioError) throw audioError instanceof Error ? audioError : new Error(String(audioError))
    }

    const timeline: AyahSlideTiming[] = []
    let sampleOffset = 0
    let frameIdx = 0
    let lastUiUpdatePerf = 0
    let lastYieldPerf = performance.now()
    let lastAyahEndSec = INTRO_PAD_SECONDS

    const encodeFramesUpTo = async (
      targetEndSec: number,
      ayahIndexForUi: number,
      ayahNumForUi: number,
      isOutroPhase: boolean
    ) => {
      const targetFrames = Math.ceil(targetEndSec * VIDEO_FPS)
      const denomTotal = Math.max(estimatedTotalDuration, targetEndSec, 0.5)

      while (frameIdx < targetFrames) {
        throwIfFailed()
        await waitEncoderBackpressure(() => videoEncoder.encodeQueueSize, 6, signal, () => videoError)

        const frameTimeSec = frameIdx / VIDEO_FPS
        const { activeSlide, textAlpha, textOffsetY } = resolveSlideVisualState(
          timeline,
          frameTimeSec,
          lastAyahEndSec,
          ayahSlideSets[0][0].layout,
          ayahs[0].numberInSurah
        )

        const overallProgress = Math.max(0, Math.min(1, frameTimeSec / denomTotal))
        renderQuranVideoFrame({
          ctx,
          width: aspectSpec.width,
          height: aspectSpec.height,
          surahName,
          reciterName,
          ayahNumberInSurah: activeSlide.ayahNumberInSurah,
          layout: activeSlide.layout,
          options,
          textAlpha,
          textOffsetY,
          overallProgress,
          markerFractions,
          ambientPhase: frameTimeSec * 1.15,
        })

        const timestampUs = Math.round((frameIdx * 1_000_000) / VIDEO_FPS)
        const durationUs = Math.round(((frameIdx + 1) * 1_000_000) / VIDEO_FPS) - timestampUs
        const frame = new VideoFrame(canvas, {
          timestamp: timestampUs,
          duration: durationUs,
        })
        try {
          videoEncoder.encode(frame, {
            keyFrame: frameIdx % VIDEO_KEYFRAME_INTERVAL_FRAMES === 0,
          })
        } finally {
          frame.close()
        }

        frameIdx += 1

        const perfNow = performance.now()
        if (perfNow - lastUiUpdatePerf >= 90) {
          lastUiUpdatePerf = perfNow
          onProgress({
            phase: 'encoding',
            percent: Math.min(97, Math.round(overallProgress * 97)),
            label: isOutroPhase
              ? 'جارٍ ترميز الخاتمة وضبط بيانات المدة...'
              : `توليد MP4 قياسي... آية ${toArabicDigits(ayahNumForUi)} (${toArabicDigits(ayahIndexForUi + 1)} / ${toArabicDigits(ayahs.length)})`,
            currentAyahIndex: ayahIndexForUi,
            totalAyahs: ayahs.length,
            currentAyahNumber: ayahNumForUi,
            elapsedSeconds: frameTimeSec,
            totalSeconds: denomTotal,
          })
        }

        if (perfNow - lastYieldPerf >= 24) {
          lastYieldPerf = perfNow
          await yieldToEventLoop()
        }
      }
    }

    onProgress({
      phase: 'encoding',
      percent: 0,
      label: 'بدء التوليد السريع بصيغة MP4 قياسية (H.264 / AAC)...',
      currentAyahIndex: 0,
      totalAyahs: ayahs.length,
      currentAyahNumber: ayahs[0].numberInSurah,
      elapsedSeconds: 0,
      totalSeconds: estimatedTotalDuration,
    })

    // 1. Intro silence
    const introSamples = Math.round(INTRO_PAD_SECONDS * sampleRate)
    sampleOffset = await encodeSilenceSamples({
      audioEncoder,
      totalSamples: introSamples,
      startSampleOffset: sampleOffset,
      sampleRate,
      numberOfChannels,
      signal,
      getError: () => audioError,
    })

    // 2. Lockstep ayah-by-ayah decode -> resample -> encode audio + video frames
    const gapSamples = Math.round(AYAH_GAP_SECONDS * sampleRate)
    for (let i = 0; i < ayahs.length; i++) {
      throwIfFailed()
      const ayah = ayahs[i]
      const decodedRaw = await decodeCtx.decodeAudioData(rawBuffers[i].slice(0))
      throwIfFailed()
      const resampled = await resampleAudioBuffer(decodedRaw, numberOfChannels, sampleRate)
      throwIfFailed()

      const ayahStartSec = sampleOffset / sampleRate
      const ayahDurSec = resampled.length / sampleRate
      const ayahEndSec = (sampleOffset + resampled.length) / sampleRate

      // Refine remaining duration estimate dynamically for ultra-accurate progress %
      const remainingBytes = rawBuffers.slice(i + 1).reduce((s, b) => s + b.byteLength, 0)
      const remainingGaps = Math.max(0, ayahs.length - 1 - i) * AYAH_GAP_SECONDS
      estimatedTotalDuration = ayahEndSec + remainingBytes / 16_000 + remainingGaps + OUTRO_PAD_SECONDS

      const slides = ayahSlideSets[i]
      const weightSum = slides.reduce((s, sl) => s + sl.charWeight, 0)
      let slideCursor = ayahStartSec
      for (let s = 0; s < slides.length; s++) {
        const share = slides[s].charWeight / Math.max(1, weightSum)
        const slideDur = s === slides.length - 1 ? ayahEndSec - slideCursor : ayahDurSec * share
        timeline.push({
          ayahIndex: i,
          ayahNumberInSurah: ayah.numberInSurah,
          startTime: slideCursor,
          endTime: slideCursor + slideDur,
          layout: slides[s].layout,
        })
        slideCursor += slideDur
      }

      lastAyahEndSec = ayahEndSec

      // Encode this ayah's PCM audio chunks
      sampleOffset = await encodeAudioBufferSamples({
        audioEncoder,
        buffer: resampled,
        startSampleOffset: sampleOffset,
        sampleRate,
        numberOfChannels,
        signal,
        getError: () => audioError,
      })

      // Render & encode all video frames covering up to the end of this ayah (or gap)
      if (i < ayahs.length - 1) {
        sampleOffset = await encodeSilenceSamples({
          audioEncoder,
          totalSamples: gapSamples,
          startSampleOffset: sampleOffset,
          sampleRate,
          numberOfChannels,
          signal,
          getError: () => audioError,
        })
        await encodeFramesUpTo(sampleOffset / sampleRate, i, ayah.numberInSurah, false)
      } else {
        await encodeFramesUpTo(ayahEndSec, i, ayah.numberInSurah, false)
      }
    }

    // 3. Outro silence + gentle fade-out frames
    const outroSamples = Math.round(OUTRO_PAD_SECONDS * sampleRate)
    sampleOffset = await encodeSilenceSamples({
      audioEncoder,
      totalSamples: outroSamples,
      startSampleOffset: sampleOffset,
      sampleRate,
      numberOfChannels,
      signal,
      getError: () => audioError,
    })

    const exactTotalDurationSec = sampleOffset / sampleRate
    estimatedTotalDuration = exactTotalDurationSec
    await encodeFramesUpTo(
      exactTotalDurationSec,
      ayahs.length - 1,
      ayahs[ayahs.length - 1].numberInSurah,
      true
    )

    throwIfFailed()

    // 4. Flush encoders & finalize non-fragmented faststart MP4
    onProgress({
      phase: 'finalizing',
      percent: 98,
      label: 'جارٍ بناء ملف MP4 قياسي (FastStart + بيانات المدة)...',
      currentAyahIndex: ayahs.length - 1,
      totalAyahs: ayahs.length,
      currentAyahNumber: ayahs[ayahs.length - 1].numberInSurah,
      elapsedSeconds: exactTotalDurationSec,
      totalSeconds: exactTotalDurationSec,
    })

    await Promise.all([videoEncoder.flush(), audioEncoder.flush()])
    throwIfFailed()
    muxer.finalize()

    let mp4Buffer: ArrayBuffer = target.buffer
    let summary = inspectMp4Summary(mp4Buffer)

    // Belt-and-suspenders guard: guarantee non-fragmented faststart MP4 with accurate duration
    if (
      summary.isMp4 &&
      (summary.isFragmented || !summary.moovBeforeMdat || summary.movieDurationSeconds < 0.25)
    ) {
      mp4Buffer = remuxToFaststartMp4(mp4Buffer, exactTotalDurationSec)
      summary = inspectMp4Summary(mp4Buffer)
    }

    if (mp4Buffer.byteLength === 0) {
      throw new Error('لم تُنتج بيانات MP4 صالحة.')
    }

    const blob = new Blob([mp4Buffer], { type: 'video/mp4' })
    const filename = buildVideoFilename(
      surahNumber,
      surahEnglishName,
      ayahs[0].numberInSurah,
      ayahs[ayahs.length - 1].numberInSurah,
      'mp4'
    )
    const url = URL.createObjectURL(blob)
    const finalDuration =
      summary.movieDurationSeconds >= 0.25 ? summary.movieDurationSeconds : exactTotalDurationSec

    onProgress({
      phase: 'done',
      percent: 100,
      label: 'تم إنشاء فيديو MP4 قياسي بنجاح وجاهز للنشر والحالات!',
      currentAyahIndex: ayahs.length - 1,
      totalAyahs: ayahs.length,
      currentAyahNumber: ayahs[ayahs.length - 1].numberInSurah,
      elapsedSeconds: finalDuration,
      totalSeconds: finalDuration,
    })

    return {
      blob,
      url,
      mimeType: 'video/mp4',
      extension: 'mp4',
      filename,
      durationSeconds: finalDuration,
      fileSizeBytes: blob.size,
      posterDataUrl,
      exportEngine: 'webcodecs-mp4',
      isFastStartMp4: summary.moovBeforeMdat && !summary.isFragmented,
      isWebmFallback: false,
    }
  } finally {
    closeAll()
  }
}

export async function generateQuranVideoClip(
  params: QuranVideoClipParams
): Promise<VideoExportResult> {
  const {
    canvas,
    surahNumber,
    surahName,
    surahEnglishName,
    reciterId,
    reciterName,
    ayahs,
    options,
    monitorAudio,
    onMonitorGainRef,
    onProgress,
    signal,
  } = params

  if (ayahs.length === 0) {
    throw new Error('يرجى اختيار آية واحدة على الأقل.')
  }

  const aspectSpec = getAspectSpec(options.aspect)
  canvas.width = aspectSpec.width
  canvas.height = aspectSpec.height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('تعذر تهيئة سياق الرسم (Canvas 2D).')
  }

  const abortError = () => new DOMException('تم إلغاء إنشاء الفيديو', 'AbortError')
  if (signal.aborted) throw abortError()

  // 1. Ensure Uthmani/UI fonts & same-origin Mishkah logo are ready before drawing
  await Promise.all([
    ensureFontsLoaded(),
    options.showWatermark
      ? Promise.race([
          preloadMishkahLogo(),
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
        ])
      : Promise.resolve(null),
  ])
  if (signal.aborted) throw abortError()

  // 2. Pre-fetch all ayah audio files via CORS-enabled EveryAyah CDN
  onProgress({
    phase: 'fetching',
    percent: 0,
    label: `جارٍ تحميل صوتيات الآيات (٠ / ${toArabicDigits(ayahs.length)})...`,
    currentAyahIndex: 0,
    totalAyahs: ayahs.length,
    currentAyahNumber: ayahs[0].numberInSurah,
    elapsedSeconds: 0,
    totalSeconds: 0,
  })

  const rawBuffers = await fetchAllAyahBuffers(
    reciterId,
    surahNumber,
    ayahs,
    signal,
    (loaded, total, ayahNum) => {
      onProgress({
        phase: 'fetching',
        percent: Math.round((loaded / total) * 100),
        label: `جارٍ تحميل صوتيات الآيات (${toArabicDigits(loaded)} / ${toArabicDigits(total)})...`,
        currentAyahIndex: Math.max(0, loaded - 1),
        totalAyahs: total,
        currentAyahNumber: ayahNum,
        elapsedSeconds: 0,
        totalSeconds: 0,
      })
    }
  )
  if (signal.aborted) throw abortError()

  // 3. Pre-compute smart Arabic wrapping & layouts for EVERY selected ayah once
  const bounds = getSafeTextBounds(options.aspect, aspectSpec.width, aspectSpec.height, options)
  const ayahSlideSets = ayahs.map((a) => {
    const clean = stripLeadingBismillah(surahNumber, a.numberInSurah, a.text)
    return buildAyahSlides(ctx, clean, options.aspect, bounds.maxWidth, bounds.maxHeight)
  })

  // Ensure background canvas is cached before rendering starts
  getCachedBackgroundCanvas(options.theme, aspectSpec.width, aspectSpec.height)

  // Capture a crisp poster thumbnail (ayah 1 at full opacity) so <video> looks stunning at 0:00
  renderQuranVideoFrame({
    ctx,
    width: aspectSpec.width,
    height: aspectSpec.height,
    surahName,
    reciterName,
    ayahNumberInSurah: ayahs[0].numberInSurah,
    layout: ayahSlideSets[0][0].layout,
    options,
    textAlpha: 1,
    textOffsetY: 0,
    overallProgress: 0.08,
    ambientPhase: 0.4,
  })
  let posterDataUrl: string | undefined
  try {
    posterDataUrl = canvas.toDataURL('image/jpeg', 0.82)
  } catch {
    posterDataUrl = undefined
  }

  // 4. PREFERRED PATH: WebCodecs (H.264 + AAC-LC) + mp4-muxer (fastStart: 'in-memory')
  const webCodecsSupport = await probeWebCodecsMp4Support(
    aspectSpec.width,
    aspectSpec.height,
    aspectSpec.videoBitsPerSecond
  )
  if (signal.aborted) throw abortError()

  if (webCodecsSupport) {
    try {
      return await generateWithWebCodecsMp4({
        canvas,
        ctx,
        aspectSpec,
        surahNumber,
        surahName,
        surahEnglishName,
        reciterName,
        ayahs,
        rawBuffers,
        ayahSlideSets,
        options,
        posterDataUrl,
        support: webCodecsSupport,
        onProgress,
        signal,
      })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err
      // If a mobile hardware encoder rejects mid-flight, fall through seamlessly to MediaRecorder + Remux
      console.warn('[Mishkah Video Studio] WebCodecs failed, falling back to MediaRecorder:', err)
    }
  }

  // 5. FALLBACK PATH: MediaRecorder + pure-TS non-fragmented faststart MP4 remux (or WebM duration patch)
  const mimeSelection = detectSupportedVideoMime()
  if (!mimeSelection || typeof canvas.captureStream !== 'function') {
    throw new Error('متصفحك الحالي لا يدعم تصدير الفيديو داخل المتصفح. جرّب Chrome أو Edge أو Safari حديث.')
  }

  // Create & resume AudioContext for real-time MediaRecorder capture
  const AudioCtxCtor = getAudioContextCtor()
  const audioCtx = new AudioCtxCtor()
  if (audioCtx.state === 'suspended') {
    try {
      await audioCtx.resume()
    } catch {
      // Continue; resume fallback checked below
    }
  }

  let recorder: MediaRecorder | null = null
  let mediaStream: MediaStream | null = null
  let canvasStream: MediaStream | null = null
  let audioDest: MediaStreamAudioDestinationNode | null = null
  let monitorGain: GainNode | null = null
  let rafId = 0
  let bgIntervalId = 0
  const activeSources = new Set<AudioBufferSourceNode>()

  const cleanup = () => {
    if (rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
    if (bgIntervalId) {
      window.clearInterval(bgIntervalId)
      bgIntervalId = 0
    }
    for (const src of activeSources) {
      try {
        src.stop()
      } catch {
        // Already stopped
      }
      try {
        src.disconnect()
      } catch {
        // Ignore
      }
    }
    activeSources.clear()
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop()
      } catch {
        // Ignore
      }
    }
    recorder = null
    if (mediaStream) {
      for (const t of mediaStream.getTracks()) t.stop()
      mediaStream = null
    }
    if (canvasStream) {
      for (const t of canvasStream.getTracks()) t.stop()
      canvasStream = null
    }
    if (monitorGain) {
      try {
        monitorGain.disconnect()
      } catch {
        // Ignore
      }
      monitorGain = null
    }
    onMonitorGainRef?.(null)
    if (audioDest) {
      try {
        audioDest.disconnect()
      } catch {
        // Ignore
      }
      audioDest = null
    }
    void audioCtx.close().catch(() => undefined)
  }

  try {
    const totalRawBytes = rawBuffers.reduce((sum, b) => sum + b.byteLength, 0)
    const decodeAllUpfront = totalRawBytes <= MAX_FULL_PREDECODE_BYTES

    const decodedCache = new Map<number, AudioBuffer>()
    const decodeAt = async (index: number): Promise<AudioBuffer> => {
      const hit = decodedCache.get(index)
      if (hit) return hit
      const copy = rawBuffers[index].slice(0)
      const decoded = await audioCtx.decodeAudioData(copy)
      decodedCache.set(index, decoded)
      return decoded
    }

    const initialDecodeCount = decodeAllUpfront ? ayahs.length : Math.min(4, ayahs.length)
    onProgress({
      phase: 'decoding',
      percent: 0,
      label: 'جارٍ فك تشفير الصوت وتجهيز الإطارات...',
      currentAyahIndex: 0,
      totalAyahs: ayahs.length,
      currentAyahNumber: ayahs[0].numberInSurah,
      elapsedSeconds: 0,
      totalSeconds: 0,
    })

    for (let i = 0; i < initialDecodeCount; i++) {
      if (signal.aborted) throw abortError()
      await decodeAt(i)
      onProgress({
        phase: 'decoding',
        percent: Math.round(((i + 1) / initialDecodeCount) * 100),
        label: `جارٍ فك تشفير الصوت (${toArabicDigits(i + 1)} / ${toArabicDigits(initialDecodeCount)})...`,
        currentAyahIndex: i,
        totalAyahs: ayahs.length,
        currentAyahNumber: ayahs[i].numberInSurah,
        elapsedSeconds: 0,
        totalSeconds: 0,
      })
    }

    if (signal.aborted) throw abortError()

    let knownTotalDuration = INTRO_PAD_SECONDS + OUTRO_PAD_SECONDS
    if (decodeAllUpfront) {
      for (let i = 0; i < ayahs.length; i++) {
        knownTotalDuration += decodedCache.get(i)!.duration
        if (i < ayahs.length - 1) knownTotalDuration += AYAH_GAP_SECONDS
      }
    } else {
      for (let i = 0; i < ayahs.length; i++) {
        const d = decodedCache.get(i)?.duration ?? rawBuffers[i].byteLength / 16_000
        knownTotalDuration += d
        if (i < ayahs.length - 1) knownTotalDuration += AYAH_GAP_SECONDS
      }
    }

    if (audioCtx.state === 'suspended') {
      await audioCtx.resume()
    }
    audioDest = audioCtx.createMediaStreamDestination()
    monitorGain = audioCtx.createGain()
    monitorGain.gain.value = monitorAudio ? 0.92 : 0
    monitorGain.connect(audioCtx.destination)
    onMonitorGainRef?.(monitorGain)

    // Draw opening frame before captureStream starts so frame 0 is clean
    renderQuranVideoFrame({
      ctx,
      width: aspectSpec.width,
      height: aspectSpec.height,
      surahName,
      reciterName,
      ayahNumberInSurah: ayahs[0].numberInSurah,
      layout: ayahSlideSets[0][0].layout,
      options,
      textAlpha: 0,
      textOffsetY: 12,
      overallProgress: 0,
      ambientPhase: 0,
    })

    canvasStream = canvas.captureStream(VIDEO_FPS)
    const videoTracks = canvasStream.getVideoTracks()
    const audioTracks = audioDest.stream.getAudioTracks()
    mediaStream = new MediaStream([...videoTracks, ...audioTracks])

    const recorderOpts: MediaRecorderOptions = {
      mimeType: mimeSelection.mimeType,
      videoBitsPerSecond: aspectSpec.videoBitsPerSecond,
      audioBitsPerSecond: 128_000,
    }
    try {
      recorder = new MediaRecorder(mediaStream, recorderOpts)
    } catch {
      recorder = new MediaRecorder(mediaStream, { mimeType: mimeSelection.mimeType })
    }

    const chunks: BlobPart[] = []
    recorder.ondataavailable = (ev: BlobEvent) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data)
    }

    const stoppedPromise = new Promise<void>((resolve, reject) => {
      if (!recorder) {
        reject(new Error('تعذر تشغيل مسجل الفيديو.'))
        return
      }
      recorder.onstop = () => resolve()
      recorder.onerror = (ev) => {
        const msg =
          'error' in ev && ev.error instanceof Error
            ? ev.error.message
            : 'حدث خطأ أثناء تسجيل الفيديو.'
        reject(new Error(msg))
      }
    })
    void stoppedPromise.catch(() => undefined)

    const timeline: AyahSlideTiming[] = []
    const ayahStartFractions: number[] = []
    const startAudioTime = audioCtx.currentTime + 0.08
    let recordingEndTime = startAudioTime + knownTotalDuration

    if (decodeAllUpfront) {
      let cursor = startAudioTime + INTRO_PAD_SECONDS
      for (let i = 0; i < ayahs.length; i++) {
        const buffer = decodedCache.get(i)!
        const ayahStart = cursor
        const ayahEnd = ayahStart + buffer.duration
        if (i > 0) {
          ayahStartFractions.push((ayahStart - startAudioTime) / Math.max(0.1, knownTotalDuration))
        }

        const slides = ayahSlideSets[i]
        const weightSum = slides.reduce((s, sl) => s + sl.charWeight, 0)
        let slideCursor = ayahStart
        for (let s = 0; s < slides.length; s++) {
          const share = slides[s].charWeight / Math.max(1, weightSum)
          const slideDur = s === slides.length - 1 ? ayahEnd - slideCursor : buffer.duration * share
          timeline.push({
            ayahIndex: i,
            ayahNumberInSurah: ayahs[i].numberInSurah,
            startTime: slideCursor,
            endTime: slideCursor + slideDur,
            layout: slides[s].layout,
          })
          slideCursor += slideDur
        }

        const src = audioCtx.createBufferSource()
        src.buffer = buffer
        src.connect(audioDest)
        src.connect(monitorGain)
        src.start(ayahStart)
        activeSources.add(src)
        src.onended = () => activeSources.delete(src)

        cursor = ayahEnd + (i < ayahs.length - 1 ? AYAH_GAP_SECONDS : 0)
      }
      recordingEndTime = cursor + OUTRO_PAD_SECONDS
    }

    // Start MediaRecorder WITHOUT a tiny 250ms timeslice to reduce container fragmentation
    recorder.start()

    let streamTimelineDone = decodeAllUpfront
    let streamDecodeError: unknown = null
    if (!decodeAllUpfront) {
      void (async () => {
        try {
          let cursor = startAudioTime + INTRO_PAD_SECONDS
          for (let i = 0; i < ayahs.length; i++) {
            if (signal.aborted) return
            const buffer = await decodeAt(i)
            const ayahStart = Math.max(cursor, audioCtx.currentTime + 0.06)
            const ayahEnd = ayahStart + buffer.duration
            if (i > 0) {
              ayahStartFractions.push(
                Math.min(0.99, (ayahStart - startAudioTime) / Math.max(0.1, knownTotalDuration))
              )
            }

            const slides = ayahSlideSets[i]
            const weightSum = slides.reduce((s, sl) => s + sl.charWeight, 0)
            let slideCursor = ayahStart
            for (let s = 0; s < slides.length; s++) {
              const share = slides[s].charWeight / Math.max(1, weightSum)
              const slideDur =
                s === slides.length - 1 ? ayahEnd - slideCursor : buffer.duration * share
              timeline.push({
                ayahIndex: i,
                ayahNumberInSurah: ayahs[i].numberInSurah,
                startTime: slideCursor,
                endTime: slideCursor + slideDur,
                layout: slides[s].layout,
              })
              slideCursor += slideDur
            }

            const src = audioCtx.createBufferSource()
            src.buffer = buffer
            src.connect(audioDest!)
            src.connect(monitorGain!)
            src.start(ayahStart)
            activeSources.add(src)
            src.onended = () => {
              activeSources.delete(src)
              decodedCache.delete(i)
            }

            cursor = ayahEnd + (i < ayahs.length - 1 ? AYAH_GAP_SECONDS : 0)
            recordingEndTime = Math.max(recordingEndTime, cursor + OUTRO_PAD_SECONDS)

            while (!signal.aborted && i < ayahs.length - 1 && audioCtx.currentTime < ayahEnd - 2.0) {
              await new Promise((r) => window.setTimeout(r, 150))
            }
          }
          knownTotalDuration = Math.max(knownTotalDuration, recordingEndTime - startAudioTime)
          streamTimelineDone = true
        } catch (err) {
          streamDecodeError = err
          streamTimelineDone = true
        }
      })()
    }

    let lastDrawPerf = 0
    let lastUiUpdatePerf = 0

    await new Promise<void>((resolve, reject) => {
      const abortHandler = () => reject(abortError())
      signal.addEventListener('abort', abortHandler, { once: true })

      const drawTick = () => {
        if (signal.aborted) return
        if (streamDecodeError) {
          signal.removeEventListener('abort', abortHandler)
          reject(
            streamDecodeError instanceof Error
              ? streamDecodeError
              : new Error('تعذر فك تشفير أحد المقاطع الصوتية.')
          )
          return
        }
        const nowAudio = audioCtx.currentTime
        const elapsed = Math.max(0, nowAudio - startAudioTime)
        const total = Math.max(0.5, recordingEndTime - startAudioTime)
        const overallProgress = Math.max(0, Math.min(1, elapsed / total))

        const { activeSlide, textAlpha, textOffsetY } = resolveSlideVisualState(
          timeline,
          nowAudio,
          recordingEndTime - OUTRO_PAD_SECONDS,
          ayahSlideSets[0][0].layout,
          ayahs[0].numberInSurah
        )

        renderQuranVideoFrame({
          ctx,
          width: aspectSpec.width,
          height: aspectSpec.height,
          surahName,
          reciterName,
          ayahNumberInSurah: activeSlide.ayahNumberInSurah,
          layout: activeSlide.layout,
          options,
          textAlpha,
          textOffsetY,
          overallProgress,
          markerFractions: ayahStartFractions,
          ambientPhase: elapsed * 1.15,
        })

        const perfNow = performance.now()
        if (perfNow - lastUiUpdatePerf >= 120) {
          lastUiUpdatePerf = perfNow
          onProgress({
            phase: 'recording',
            percent: Math.min(97, Math.round(overallProgress * 97)),
            label: `جارٍ تسجيل الفيديو... آية ${toArabicDigits(activeSlide.ayahNumberInSurah)} (${toArabicDigits(activeSlide.ayahIndex + 1)} / ${toArabicDigits(ayahs.length)})`,
            currentAyahIndex: activeSlide.ayahIndex,
            totalAyahs: ayahs.length,
            currentAyahNumber: activeSlide.ayahNumberInSurah,
            elapsedSeconds: elapsed,
            totalSeconds: total,
          })
        }

        if (streamTimelineDone && nowAudio >= recordingEndTime) {
          signal.removeEventListener('abort', abortHandler)
          resolve()
        }
      }

      const rafLoop = (nowPerf: number) => {
        if (signal.aborted) return
        if (nowPerf - lastDrawPerf >= 31) {
          lastDrawPerf = nowPerf
          drawTick()
        }
        rafId = requestAnimationFrame(rafLoop)
      }

      bgIntervalId = window.setInterval(() => {
        if (!document.hidden || signal.aborted) return
        drawTick()
      }, 34)

      drawTick()
      rafId = requestAnimationFrame(rafLoop)
    })

    if (rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
    if (bgIntervalId) {
      window.clearInterval(bgIntervalId)
      bgIntervalId = 0
    }

    onProgress({
      phase: 'finalizing',
      percent: 98,
      label: 'جارٍ إصلاح حاوية الفيديو وضبط المدة الدقيقة (FastStart)...',
      currentAyahIndex: ayahs.length - 1,
      totalAyahs: ayahs.length,
      currentAyahNumber: ayahs[ayahs.length - 1].numberInSurah,
      elapsedSeconds: recordingEndTime - startAudioTime,
      totalSeconds: recordingEndTime - startAudioTime,
    })

    await new Promise((r) => window.setTimeout(r, 180))
    if (signal.aborted) throw abortError()

    if (recorder && recorder.state !== 'inactive') {
      recorder.stop()
    }
    await stoppedPromise
    if (signal.aborted) throw abortError()

    const actualMimeType = recorder?.mimeType || mimeSelection.mimeType
    const rawBlob = new Blob(chunks, { type: actualMimeType })
    if (rawBlob.size === 0) {
      throw new Error('لم تُنتج بيانات فيديو صالحة. جرّب متصفح Chrome أو Edge حديث.')
    }

    const durationSeconds = Math.max(0.5, recordingEndTime - startAudioTime)
    const rawArrayBuffer = await rawBlob.arrayBuffer()
    // Verify REAL container format via magic bytes so WebM is NEVER saved as a fake .mp4
    const magicFormat = detectContainerFormat(rawArrayBuffer)
    const isActuallyMp4 =
      magicFormat === 'mp4' ||
      (magicFormat === 'unknown' && actualMimeType.toLowerCase().includes('mp4'))

    let finalBlob: Blob
    let actualExt: 'mp4' | 'webm'
    let canonicalMime: string
    let exportEngine: VideoExportEngine
    let isFastStartMp4 = false
    let isWebmFallback = false
    let warningMessage: string | undefined
    let reportedDuration = durationSeconds

    if (isActuallyMp4) {
      actualExt = 'mp4'
      canonicalMime = 'video/mp4'
      exportEngine = 'mediarecorder-mp4-remux'
      try {
        const remuxed = remuxToFaststartMp4(rawArrayBuffer, durationSeconds)
        const summary = inspectMp4Summary(remuxed)
        finalBlob = new Blob([remuxed], { type: 'video/mp4' })
        isFastStartMp4 = summary.moovBeforeMdat && !summary.isFragmented
        if (summary.movieDurationSeconds >= 0.25) {
          reportedDuration = summary.movieDurationSeconds
        }
      } catch (err) {
        console.warn('[Mishkah Video Studio] MP4 remux failed, returning raw MP4:', err)
        finalBlob = new Blob([rawArrayBuffer], { type: 'video/mp4' })
        warningMessage =
          'تم حفظ الملف بصيغة MP4 دون إعادة تعبئة الفهرس الداخلي؛ إن ظهرت المدة غير صحيحة في فيسبوك جرّب Chrome أو Edge حديث.'
      }
    } else {
      actualExt = 'webm'
      canonicalMime = 'video/webm'
      exportEngine = 'mediarecorder-webm'
      isWebmFallback = true
      warningMessage = WEBM_FALLBACK_WARNING
      try {
        const patched = patchWebmDuration(rawArrayBuffer, durationSeconds)
        finalBlob = new Blob([patched], { type: 'video/webm' })
      } catch {
        finalBlob = new Blob([rawArrayBuffer], { type: 'video/webm' })
      }
    }

    const filename = buildVideoFilename(
      surahNumber,
      surahEnglishName,
      ayahs[0].numberInSurah,
      ayahs[ayahs.length - 1].numberInSurah,
      actualExt
    )
    const url = URL.createObjectURL(finalBlob)

    onProgress({
      phase: 'done',
      percent: 100,
      label: isWebmFallback
        ? 'تم إنشاء الفيديو بصيغة WebM مع ضبط المدة.'
        : 'تم إنشاء فيديو MP4 قياسي بنجاح وجاهز للتحميل!',
      currentAyahIndex: ayahs.length - 1,
      totalAyahs: ayahs.length,
      currentAyahNumber: ayahs[ayahs.length - 1].numberInSurah,
      elapsedSeconds: reportedDuration,
      totalSeconds: reportedDuration,
    })

    return {
      blob: finalBlob,
      url,
      mimeType: canonicalMime,
      extension: actualExt,
      filename,
      durationSeconds: reportedDuration,
      fileSizeBytes: finalBlob.size,
      posterDataUrl,
      exportEngine,
      isFastStartMp4,
      isWebmFallback,
      warningMessage,
    }
  } finally {
    cleanup()
  }
}

export function formatVideoDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  const m = Math.floor(s / 60)
  const rem = s % 60
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
