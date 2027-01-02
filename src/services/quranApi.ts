import {
  getCachedSurah,
  getCachedTafsir,
  getSettingValue,
  putCachedSurah,
  putCachedTafsir,
  searchCachedSurahs,
  setSettingValue,
} from '../db/database'
import type { CachedSurah, QuranAyah, ReciterId, ReciterInfo, SurahSummary } from '../types'

const API_BASE = 'https://api.alquran.cloud/v1'
const SURAH_LIST_KEY = 'quran-surah-list-v1'

const EVERYAYAH_FOLDER_BY_RECITER: Record<ReciterId, string> = {
  'ar.husary': 'Husary_128kbps',
  'ar.minshawi': 'Minshawy_Murattal_128kbps',
  'ar.alafasy': 'Alafasy_128kbps',
}

export const RECITERS: ReciterInfo[] = [
  { id: 'ar.husary', name: 'محمود خليل الحصري', shortName: 'الحصري', style: 'مرتّل' },
  { id: 'ar.minshawi', name: 'محمد صديق المنشاوي', shortName: 'المنشاوي', style: 'مرتّل' },
  { id: 'ar.alafasy', name: 'مشاري راشد العفاسي', shortName: 'العفاسي', style: 'مرتّل' },
]

export function getAyahAudioUrl(reciter: ReciterId, globalAyahNumber: number): string {
  // All three reciters (Husary, Minshawi Murattal, Alafasy) are available at 128kbps
  return `https://cdn.islamic.network/quran/audio/128/${reciter}/${globalAyahNumber}.mp3`
}

/**
 * CORS-enabled 128kbps MP3 URL (BunnyCDN via EveryAyah) for fetch() + Blob caching.
 * cdn.islamic.network omits Access-Control-Allow-Origin headers, which blocks browser fetch().
 */
export function getAyahAudioCorsUrl(
  reciter: ReciterId,
  surahNumber: number,
  ayahNumberInSurah: number
): string {
  const surahPad = String(surahNumber).padStart(3, '0')
  const ayahPad = String(ayahNumberInSurah).padStart(3, '0')
  return `https://everyayah.com/data/${EVERYAYAH_FOLDER_BY_RECITER[reciter]}/${surahPad}${ayahPad}.mp3`
}

export function getAyahAudioFallbackUrl(
  reciter: ReciterId,
  globalAyahNumber: number,
  surahNumber?: number,
  ayahNumberInSurah?: number
): string {
  // EveryAyah 128kbps mirror is identical to Islamic Network 128kbps and avoids
  // the HTTP 403 returned by cdn.islamic.network/quran/audio/64/ar.minshawi/*
  if (surahNumber !== undefined && ayahNumberInSurah !== undefined) {
    return getAyahAudioCorsUrl(reciter, surahNumber, ayahNumberInSurah)
  }
  return `https://cdn.islamic.network/quran/audio/64/${reciter}/${globalAyahNumber}.mp3`
}

export function toArabicDigits(num: number | string): string {
  return String(num).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)])
}

/** Normalizes Arabic diacritics and alif variants solely for structural matching */
function normalizeForBasmalaCheck(s: string): string {
  return s
    .replace(/\uFEFF/g, '')
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[ٱأإآ]/g, 'ا')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Returns true when an ayah text is purely the Basmala (e.g., Al-Fatihah 1:1) */
export function isPureBasmala(text: string): boolean {
  return normalizeForBasmalaCheck(text) === 'بسم الله الرحمن الرحيم'
}

/** Strips leading Bismillah returned inside ayah 1 of surahs other than Al-Fatihah (1) and At-Tawbah (9) */
export function stripLeadingBismillah(surahNumber: number, ayahNumberInSurah: number, text: string): string {
  if (surahNumber === 1 || surahNumber === 9 || ayahNumberInSurah !== 1) return text
  const raw = text.replace(/^\uFEFF/, '').trim()
  const cleaned = raw
    .replace(/^بِسْمِ\s+ٱللَّهِ\s+ٱلرَّحْمَٰنِ\s+ٱلرَّحِيمِ\s*/, '')
    .replace(/^بِسْمِ\s+اللَّهِ\s+الرَّحْمَٰنِ\s+الرَّحِيمِ\s*/, '')
    .trim()
  if (cleaned && cleaned !== raw) return cleaned

  // Unicode-resilient fallback: strip the first 4 words only if they normalize to Basmala
  const tokens = raw.split(/\s+/)
  if (tokens.length > 4) {
    const head = normalizeForBasmalaCheck(tokens.slice(0, 4).join(' '))
    if (head === 'بسم الله الرحمن الرحيم') {
      return tokens.slice(4).join(' ').trim()
    }
  }
  return raw
}

export async function fetchAllSurahs(): Promise<SurahSummary[]> {
  const cached = await getSettingValue<SurahSummary[] | null>(SURAH_LIST_KEY, null)
  if (cached && Array.isArray(cached) && cached.length === 114) {
    return cached
  }

  const res = await fetch(`${API_BASE}/surah`)
  if (!res.ok) throw new Error('تعذر تحميل فهرس السور')
  const json = (await res.json()) as { data?: SurahSummary[] }
  if (!json.data || json.data.length !== 114) {
    throw new Error('استجابة غير مكتملة لفهرس السور')
  }
  await setSettingValue(SURAH_LIST_KEY, json.data)
  return json.data
}

export async function fetchSurahUthmani(surahNumber: number): Promise<{ data: CachedSurah; fromCache: boolean }> {
  const cached = await getCachedSurah(surahNumber)
  if (cached && cached.ayahs.length > 0) {
    return { data: cached, fromCache: true }
  }

  const res = await fetch(`${API_BASE}/surah/${surahNumber}/quran-uthmani`)
  if (!res.ok) throw new Error('تعذر تحميل نص السورة')
  const json = (await res.json()) as {
    data: {
      number: number
      name: string
      englishName: string
      englishNameTranslation: string
      numberOfAyahs: number
      revelationType: 'Meccan' | 'Medinan'
      ayahs: QuranAyah[]
    }
  }
  const entry: CachedSurah = {
    surahNumber: json.data.number,
    meta: {
      number: json.data.number,
      name: json.data.name,
      englishName: json.data.englishName,
      englishNameTranslation: json.data.englishNameTranslation,
      numberOfAyahs: json.data.numberOfAyahs,
      revelationType: json.data.revelationType,
    },
    ayahs: json.data.ayahs,
    cachedAt: Date.now(),
  }
  await putCachedSurah(entry)
  return { data: entry, fromCache: false }
}

export async function fetchSurahTafsirMuyassar(surahNumber: number): Promise<Record<number, string>> {
  const cached = await getCachedTafsir(surahNumber)
  if (cached && Object.keys(cached.ayahs).length > 0) {
    return cached.ayahs
  }

  const res = await fetch(`${API_BASE}/surah/${surahNumber}/ar.muyassar`)
  if (!res.ok) throw new Error('تعذر تحميل التفسير الميسّر')
  const json = (await res.json()) as {
    data: {
      ayahs: Array<{ numberInSurah: number; text: string }>
    }
  }
  const map: Record<number, string> = {}
  for (const a of json.data.ayahs) {
    map[a.numberInSurah] = a.text
  }
  await putCachedTafsir(surahNumber, map)
  return map
}

export interface QuranSearchHit {
  surahNumber: number
  surahName: string
  ayahNumberInSurah: number
  globalAyahNumber: number
  text: string
  source: 'api' | 'offline'
}

export async function searchQuranVerses(query: string): Promise<QuranSearchHit[]> {
  const q = query.trim()
  if (q.length < 2) return []

  try {
    const res = await fetch(`${API_BASE}/search/${encodeURIComponent(q)}/all/quran-simple-clean`)
    if (res.ok) {
      const json = (await res.json()) as {
        data?: {
          matches?: Array<{
            number: number
            numberInSurah: number
            text: string
            surah: { number: number; name: string }
          }>
        }
      }
      const matches = json.data?.matches || []
      return matches.slice(0, 50).map((m) => ({
        surahNumber: m.surah.number,
        surahName: m.surah.name,
        ayahNumberInSurah: m.numberInSurah,
        globalAyahNumber: m.number,
        text: m.text,
        source: 'api',
      }))
    }
  } catch {
    // Offline fallback below
  }

  const local = await searchCachedSurahs(q)
  return local.map((item) => ({ ...item, source: 'offline' }))
}
