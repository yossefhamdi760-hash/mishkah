import type { HadithBookId, LoadedHadithNetwork, NetworkNarrator } from '../data/hadithNetworkLoader'

export type NarratorGradeKey =
  | 'prophet'
  | 'companion'
  | 'thiqah_thabt'
  | 'thiqah_hafiz'
  | 'thiqah'
  | 'saduq'

export interface NarratorGradeMeta {
  key: NarratorGradeKey
  label: string
  shortLabel: string
  description: string
  color: string
  order: number
}

export const NARRATOR_GRADES: NarratorGradeMeta[] = [
  {
    key: 'prophet',
    label: 'النبي ﷺ (مصدر الوحي)',
    shortLabel: 'النبي ﷺ',
    description: 'رسول الله ﷺ مركز الأسانيد ومنبعها',
    color: '#F2C94C',
    order: 0,
  },
  {
    key: 'companion',
    label: 'صحابي جليل',
    shortLabel: 'صحابي',
    description: 'الصحابة رضوان الله عليهم أجمعين — كلهم عدول',
    color: '#34D399',
    order: 1,
  },
  {
    key: 'thiqah_thabt',
    label: 'إمام ثقة ثبت / حجة',
    shortLabel: 'ثقة ثبت',
    description: 'أعلى مراتب التعديل والضبط والإتقان',
    color: '#38BDF8',
    order: 2,
  },
  {
    key: 'thiqah_hafiz',
    label: 'ثقة حافظ / فقيه',
    shortLabel: 'ثقة حافظ',
    description: 'كثير الحفظ والعلم والضبط في الرواية',
    color: '#A78BFA',
    order: 3,
  },
  {
    key: 'thiqah',
    label: 'ثقة',
    shortLabel: 'ثقة',
    description: 'عدل ضابط مقبول الرواية',
    color: '#F472B6',
    order: 4,
  },
  {
    key: 'saduq',
    label: 'صدوق',
    shortLabel: 'صدوق',
    description: 'حسن الحديث عند أئمة الجرح والتعديل',
    color: '#FB923C',
    order: 5,
  },
]

export const NARRATOR_GRADE_MAP: Record<NarratorGradeKey, NarratorGradeMeta> =
  NARRATOR_GRADES.reduce(
    (acc, g) => {
      acc[g.key] = g
      return acc
    },
    {} as Record<NarratorGradeKey, NarratorGradeMeta>
  )

/**
 * Classifies a narrator into a clear Jarh wa Ta'dil grade bucket based on
 * the documented `reliability` string and `layer`.
 */
export function classifyNarratorGrade(narrator: NetworkNarrator): NarratorGradeMeta {
  if (narrator.layer === 0 || narrator.id === 'prophet') {
    return NARRATOR_GRADE_MAP.prophet
  }
  const rel = narrator.reliability || ''
  if (narrator.layer === 1 || rel.includes('صحابي')) {
    return NARRATOR_GRADE_MAP.companion
  }
  if (rel.includes('صدوق')) {
    return NARRATOR_GRADE_MAP.saduq
  }
  if (
    rel.includes('ثبت') ||
    rel.includes('أمير المؤمنين') ||
    rel.includes('إمام دار الهجرة') ||
    rel.includes('سلسلة الذهب') ||
    rel.includes('حجة') ||
    rel.includes('جبل') ||
    rel.includes('أثبت') ||
    rel.includes('متقن')
  ) {
    return NARRATOR_GRADE_MAP.thiqah_thabt
  }
  if (rel.includes('حافظ') || rel.includes('فقيه') || rel.includes('إمام') || rel.includes('أعلم')) {
    return NARRATOR_GRADE_MAP.thiqah_hafiz
  }
  return NARRATOR_GRADE_MAP.thiqah
}

/**
 * Parses the Hijri death year (e.g. "ت 59 هـ", "10 ق.هـ — 73 هـ", "53 ق.هـ — 11 هـ")
 * into a numeric Hijri year. Falls back cleanly based on layer if unexpected.
 */
export function parseDeathYearHijri(narrator: NetworkNarrator): number {
  const era = narrator.deathYear || narrator.era || ''
  const match = era.match(/(\d+)\s*هـ\s*$/)
  if (match) {
    const val = Number(match[1])
    if (Number.isFinite(val) && val > 0) return val
  }
  const fallbackByLayer: Record<number, number> = {
    0: 11,
    1: 60,
    2: 90,
    3: 118,
    4: 142,
    5: 182,
    6: 238,
  }
  return fallbackByLayer[narrator.layer] ?? 150
}

/**
 * Parses the Hijri birth year if explicitly present in `era` (returns null if unknown).
 */
export function parseBirthYearHijri(narrator: NetworkNarrator): number | null {
  const era = narrator.era || ''
  const preHijri = era.match(/(\d+)\s*ق\.هـ/)
  if (preHijri) {
    const val = Number(preHijri[1])
    if (Number.isFinite(val)) return -val
  }
  const range = era.match(/^\s*(\d+)\s*[—–-]/)
  if (range) {
    const val = Number(range[1])
    if (Number.isFinite(val)) return val
  }
  return null
}

/**
 * Extracts a simplified 4-group generation label for the 1–300 AH timeline.
 */
export type TimelineGenerationKey = 'sahabah' | 'tabiun' | 'atbaa' | 'aimmah'

export function getTimelineGeneration(narrator: NetworkNarrator): {
  key: TimelineGenerationKey
  label: string
  color: string
  range: string
} {
  if (narrator.layer === 0) {
    return { key: 'sahabah', label: 'العهد النبوي والصحابة', color: '#F2C94C', range: '1–110 هـ' }
  }
  if (narrator.layer === 1) {
    return { key: 'sahabah', label: 'الصحابة', color: '#34D399', range: '11–110 هـ' }
  }
  if (narrator.layer >= 2 && narrator.layer <= 4) {
    return { key: 'tabiun', label: 'التابعون', color: '#38BDF8', range: '60–155 هـ' }
  }
  if (narrator.layer === 5) {
    return { key: 'atbaa', label: 'تابعو التابعين', color: '#A78BFA', range: '150–215 هـ' }
  }
  return { key: 'aimmah', label: 'شيوخ الأئمة والأئمة', color: '#F472B6', range: '210–303 هـ' }
}

export interface BookChapterStat {
  chapter: string
  count: number
  narratorIds: Set<string>
  hadithIndices: number[]
}

/**
 * Builds the list of chapters extracted from `hadithPool` for a given book,
 * ordered by real occurrence count (descending).
 */
export function getChaptersForBook(
  net: LoadedHadithNetwork,
  bookId: HadithBookId
): BookChapterStat[] {
  const map = new Map<string, BookChapterStat>()
  for (const h of net.hadithPool) {
    if (h.b !== bookId) continue
    const ch = (h.c || '').trim()
    if (!ch) continue
    let stat = map.get(ch)
    if (!stat) {
      stat = { chapter: ch, count: 0, narratorIds: new Set<string>(), hadithIndices: [] }
      map.set(ch, stat)
    }
    stat.count += 1
    stat.hadithIndices.push(h.i)
    for (const nid of h.r) {
      stat.narratorIds.add(nid)
    }
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count)
}
