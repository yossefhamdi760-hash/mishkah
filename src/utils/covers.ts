import type { BookCoverStyle, CoverPattern } from '../types'

interface CoverPalette {
  id: string
  from: string
  via: string
  to: string
  accent: string
  ink: string
}

export const LUXURY_COVER_PALETTES: CoverPalette[] = [
  {
    id: 'obsidian-gold',
    from: '#1B1F27',
    via: '#111419',
    to: '#080A0D',
    accent: '#D4AF37',
    ink: '#F3ECE0',
  },
  {
    id: 'deep-emerald',
    from: '#173A32',
    via: '#0E2621',
    to: '#071411',
    accent: '#D6B97A',
    ink: '#F1EDE4',
  },
  {
    id: 'burnt-amber',
    from: '#4B281B',
    via: '#2F1810',
    to: '#170B07',
    accent: '#E2B46A',
    ink: '#F6ECE0',
  },
  {
    id: 'midnight-sapphire',
    from: '#1A263F',
    via: '#11192B',
    to: '#090D18',
    accent: '#D8BA75',
    ink: '#EDF0F5',
  },
  {
    id: 'royal-plum',
    from: '#382032',
    via: '#231320',
    to: '#110910',
    accent: '#DFB684',
    ink: '#F5ECEF',
  },
  {
    id: 'desert-ochre',
    from: '#443523',
    via: '#2A2014',
    to: '#140F09',
    accent: '#E4C27D',
    ink: '#F6EFE2',
  },
  {
    id: 'verdigris-slate',
    from: '#20333B',
    via: '#142026',
    to: '#0A1014',
    accent: '#C9B17C',
    ink: '#ECEFF1',
  },
]

const PATTERNS: CoverPattern[] = ['arch', 'star', 'rings', 'lattice', 'lines']

function hashString(input: string): number {
  let hash = 2166136261
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return Math.abs(hash)
}

export function generateCoverStyle(seed: string, preferredPaletteId?: string, preferredPattern?: CoverPattern): BookCoverStyle {
  const hash = hashString(seed || 'mishkah')
  const palette =
    (preferredPaletteId && LUXURY_COVER_PALETTES.find((p) => p.id === preferredPaletteId)) ||
    LUXURY_COVER_PALETTES[hash % LUXURY_COVER_PALETTES.length]
  const pattern = preferredPattern || PATTERNS[(hash >>> 3) % PATTERNS.length]

  return {
    paletteId: palette.id,
    from: palette.from,
    via: palette.via,
    to: palette.to,
    accent: palette.accent,
    ink: palette.ink,
    pattern,
  }
}

export function estimateReadingMinutes(wordCount: number): number {
  // Arabic deep literary reading speed ~165 words/minute
  return Math.max(1, Math.ceil(wordCount / 165))
}

export function countWords(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) return 0
  return trimmed.split(/\s+/).length
}

export function formatRelativeArabicDate(timestamp: number | null): string {
  if (!timestamp) return 'لم تبدأ بعد'
  const diff = Date.now() - timestamp
  const minute = 60_000
  const hour = 60 * minute
  const day = 24 * hour

  if (diff < minute) return 'الآن'
  if (diff < hour) {
    const mins = Math.floor(diff / minute)
    return mins === 1 ? 'منذ دقيقة' : `منذ ${mins} د`
  }
  if (diff < day) {
    const hrs = Math.floor(diff / hour)
    return hrs === 1 ? 'منذ ساعة' : `منذ ${hrs} س`
  }
  if (diff < 7 * day) {
    const days = Math.floor(diff / day)
    return days === 1 ? 'أمس' : `منذ ${days} أيام`
  }
  return new Intl.DateTimeFormat('ar-EG', {
    day: 'numeric',
    month: 'short',
  }).format(timestamp)
}
