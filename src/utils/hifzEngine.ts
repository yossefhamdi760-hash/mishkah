import type { CachedSurah, QuranAyah } from '../types'

/**
 * Pure, Uthmani-safe exercise engine for Mishkah's 5-mode Quran Memorization Hub.
 * Zero DOM/browser dependencies so it can be unit-tested directly in Node.js.
 */

export const BASMALA_UTHMANI = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ'

/** Standalone Quranic stop/ornament symbols that must stay attached to the preceding word */
const STANDALONE_MARK_RE = /^[\u06D6-\u06ED\u06DE\u06E9\u06DD\u0600-\u0605]+$/

/** Removes diacritics, waqf signs, and normalizes alif/ya/ta solely for comparison/deduplication */
export function normalizeArabicCompare(raw: string): string {
  return raw
    .replace(/\uFEFF/g, '')
    .replace(/[\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u06DE\u06E9]/g, '')
    .replace(/[ٱأإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Strips leading Bismillah returned inside ayah 1 of surahs other than Al-Fatihah (1) and At-Tawbah (9) */
export function getCleanHifzAyahText(
  surahNumber: number,
  ayahNumberInSurah: number,
  rawText: string
): string {
  const cleanedRaw = rawText.replace(/^\uFEFF/, '').trim()
  if (surahNumber === 1 || surahNumber === 9 || ayahNumberInSurah !== 1) {
    return cleanedRaw
  }
  const exact = cleanedRaw
    .replace(/^بِسْمِ\s+ٱللَّهِ\s+ٱلرَّحْمَٰنِ\s+ٱلرَّحِيمِ\s*/, '')
    .replace(/^بِسْمِ\s+اللَّهِ\s+الرَّحْمَٰنِ\s+الرَّحِيمِ\s*/, '')
    .trim()
  if (exact && exact !== cleanedRaw) return exact

  // Unicode-resilient fallback: strip the first 4 whitespace tokens if they normalize to Basmala
  const parts = cleanedRaw.split(/\s+/)
  if (parts.length > 4) {
    const head = normalizeArabicCompare(parts.slice(0, 4).join(' '))
    if (head === 'بسم الله الرحمن الرحيم') {
      return parts.slice(4).join(' ').trim()
    }
  }
  return cleanedRaw
}

/** True when Basmala should be displayed once as a static header above the surah exercises */
export function shouldShowStaticBasmalaHeader(surahNumber: number): boolean {
  // Al-Fatihah (1) includes Basmala as Ayah 1; At-Tawbah (9) has no Basmala.
  return surahNumber !== 1 && surahNumber !== 9
}

/**
 * Safely splits Uthmani Quranic text into whole words without ever breaking
 * Arabic letters from combining harakat or isolating floating waqf symbols.
 */
export function splitUthmaniWords(text: string): string[] {
  const rawTokens = text
    .replace(/\uFEFF/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)

  const words: string[] = []
  for (const token of rawTokens) {
    if (STANDALONE_MARK_RE.test(token)) {
      if (words.length > 0) {
        words[words.length - 1] = `${words[words.length - 1]} ${token}`
      }
      // If a standalone ornament mark appears before any word, ignore it safely
      continue
    }
    words.push(token)
  }
  return words
}

/** Counts bare Arabic letters (ignoring tashkeel/waqf marks) in a word */
export function bareArabicLength(word: string): number {
  return normalizeArabicCompare(word).replace(/\s+/g, '').length
}

/** Truncates text strictly on whole word boundaries (never slicing mid-word or diacritic) */
export function truncateWordsSafe(text: string, maxWords: number): string {
  const words = splitUthmaniWords(text)
  if (words.length <= maxWords) return words.join(' ')
  return `${words.slice(0, maxWords).join(' ')} ...`
}

/** Deterministic PRNG (Mulberry32) so tests and rounds are reproducible when seeded */
function makeRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

/** Authentic fallback ayah snippets used ONLY when a very short surah (e.g. Al-Kawthar) lacks 4 unique options */
const AUTHENTIC_FALLBACK_AYAHS: string[] = [
  'وَلَمْ يَكُن لَّهُۥ كُفُوًا أَحَدٌۢ',
  'فَصَلِّ لِرَبِّكَ وَٱنْحَرْ',
  'إِنَّ شَانِئَكَ هُوَ ٱلْأَبْتَرُ',
  'إِنَّ ٱلْإِنسَٰنَ لَفِى خُسْرٍ',
  'فَوَيْلٌ لِّلْمُصَلِّينَ',
  'ٱلَّذِينَ هُمْ عَن صَلَاتِهِمْ سَاهُونَ',
  'وَتَوَاصَوْا۟ بِٱلْحَقِّ وَتَوَاصَوْا۟ بِٱلصَّبْرِ',
  'لَكُمْ دِينُكُمْ وَلِىَ دِينِ',
  'وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ',
  'وَمِن شَرِّ حَاسِدٍ إِذَا حَسَدَ',
  'ٱلَّذِى يُوَسْوِسُ فِى صُدُورِ ٱلنَّاسِ',
  'مِنَ ٱلْجِنَّةِ وَٱلنَّاسِ',
  'قُلْ أَعُوذُ بِرَبِّ ٱلْفَلَقِ',
  'لَمْ يَلِدْ وَلَمْ يُولَدْ',
  'ٱللَّهُ ٱلصَّمَدُ',
  'فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ',
  'فَإِنَّ مَعَ ٱلْعُسْرِ يُسْرًا',
  'إِنَّ مَعَ ٱلْعُسْرِ يُسْرًا',
  'وَإِلَىٰ رَبِّكَ فَٱرْغَب',
  'سَلَٰمٌ هِىَ حَتَّىٰ مَطْلَعِ ٱلْفَجْرِ',
  'إِنَّا أَعْطَيْنَٰكَ ٱلْكَوْثَرَ',
  'فَجَعَلَهُمْ كَعَصْفٍ مَّأْكُولٍۢ',
]

/** Authentic Quranic vocabulary fallback pool for Missing Word distractors */
const AUTHENTIC_FALLBACK_WORDS: string[] = [
  'ٱللَّهُ',
  'رَبِّكَ',
  'ٱلْعَٰلَمِينَ',
  'ٱلرَّحْمَٰنُ',
  'ٱلرَّحِيمُ',
  'ٱلْحَقِّ',
  'ٱلصَّبْرِ',
  'ٱلصَّلَوٰةَ',
  'ٱلزَّكَوٰةَ',
  'قُلُوبِهِمْ',
  'ٱلسَّمَٰوَٰتِ',
  'ٱلْأَرْضِ',
  'مُّبِينًا',
  'عَلِيمٌ',
  'حَكِيمٌ',
  'غَفُورٌ',
  'بَصِيرًا',
  'سَمِيعٌ',
  'شَٰهِدًا',
  'مُّؤْمِنِينَ',
  'ٱلْمُتَّقِينَ',
  'ٱلْعَظِيمِ',
  'ٱلْكَرِيمِ',
  'خَٰلِدِينَ',
  'أَحَدٌ',
  'ٱلنَّاسِ',
  'ٱلْعُسْرِ',
  'يُسْرًا',
  'هُدًى',
  'رَحْمَةً',
]

export interface PreparedHifzAyah {
  ayah: QuranAyah
  indexInSurah: number
  cleanText: string
  words: string[]
}

export function getRangeAyahs(
  surah: CachedSurah,
  fromAyah: number,
  toAyah: number
): PreparedHifzAyah[] {
  const safeFrom = Math.max(1, Math.min(surah.ayahs.length, fromAyah))
  const safeTo = Math.max(safeFrom, Math.min(surah.ayahs.length, toAyah))
  return surah.ayahs
    .map((ayah, indexInSurah) => {
      const cleanText = getCleanHifzAyahText(surah.surahNumber, ayah.numberInSurah, ayah.text)
      return {
        ayah,
        indexInSurah,
        cleanText,
        words: splitUthmaniWords(cleanText),
      }
    })
    .filter(
      (item) =>
        item.ayah.numberInSurah >= safeFrom &&
        item.ayah.numberInSurah <= safeTo &&
        item.words.length > 0
    )
}

/* =========================================================
   Mode 1: «أكمل الآية» (Complete the Ayah)
   ========================================================= */

export interface CompleteAyahQuestion {
  id: string
  kind: 'next-ayah' | 'half-ayah'
  ayahNumber: number
  promptLabel: string
  promptText: string
  correctOptionId: string
  options: Array<{ id: string; text: string; ayahNumber?: number }>
  fullAnswerText: string
}

export function generateCompleteAyahQuestions(
  surah: CachedSurah,
  fromAyah: number,
  toAyah: number,
  seed = Date.now(),
  extraDistractorPool: string[] = []
): CompleteAyahQuestion[] {
  const rng = makeRng(seed)
  const range = getRangeAyahs(surah, fromAyah, toAyah)
  const allSurahClean = surah.ayahs.map((a) => ({
    num: a.numberInSurah,
    text: getCleanHifzAyahText(surah.surahNumber, a.numberInSurah, a.text),
    words: splitUthmaniWords(getCleanHifzAyahText(surah.surahNumber, a.numberInSurah, a.text)),
  }))

  const questions: CompleteAyahQuestion[] = []

  for (let i = 0; i < range.length; i++) {
    const item = range[i]
    const nextInRange = range[i + 1]
    const nextInSurah = allSurahClean.find((a) => a.num === item.ayah.numberInSurah + 1)

    // Choose 'half-ayah' for long ayahs (>= 10 words), the last ayah in surah, or single-ayah ranges
    const useHalf =
      item.words.length >= 10 ||
      !nextInSurah ||
      (range.length === 1 && item.words.length >= 4)

    if (useHalf && item.words.length >= 4) {
      // For very long ayahs (like Ayat Al-Dayn 2:282), slice a crisp readable 12-word segment
      const total = item.words.length
      const segmentWords =
        total > 16
          ? item.words.slice(0, 14)
          : item.words
      const splitIdx = Math.max(2, Math.min(segmentWords.length - 2, Math.floor(segmentWords.length / 2)))
      const promptPart = segmentWords.slice(0, splitIdx).join(' ')
      const answerPart = segmentWords.slice(splitIdx).join(' ')
      const answerNorm = normalizeArabicCompare(answerPart)

      const distractorTexts: string[] = []
      const seenNorms = new Set<string>([answerNorm, normalizeArabicCompare(promptPart)])

      // 1. Pull half-phrases from OTHER ayahs in the same surah
      const otherHalves = shuffleWithRng(
        allSurahClean.filter((a) => a.num !== item.ayah.numberInSurah && a.words.length >= 4),
        rng
      )
      for (const other of otherHalves) {
        if (distractorTexts.length >= 3) break
        const oWords = other.words.length > 14 ? other.words.slice(0, 12) : other.words
        const oSplit = Math.max(2, Math.floor(oWords.length / 2))
        const candidate = oWords.slice(oSplit).join(' ')
        const norm = normalizeArabicCompare(candidate)
        if (norm && !seenNorms.has(norm)) {
          seenNorms.add(norm)
          distractorTexts.push(candidate)
        }
      }

      // 2. Pull half-phrases from OTHER sections of the same long ayah if needed
      if (distractorTexts.length < 3 && total > 18) {
        for (let start = 14; start + 5 < total && distractorTexts.length < 3; start += 8) {
          const candidate = item.words.slice(start, start + Math.min(7, total - start)).join(' ')
          const norm = normalizeArabicCompare(candidate)
          if (norm && !seenNorms.has(norm)) {
            seenNorms.add(norm)
            distractorTexts.push(candidate)
          }
        }
      }

      // 3. Fallback pool (cached surahs + authentic short-surah ayahs)
      for (const raw of shuffleWithRng([...extraDistractorPool, ...AUTHENTIC_FALLBACK_AYAHS], rng)) {
        if (distractorTexts.length >= 3) break
        const candidate = truncateWordsSafe(raw, 8)
        const norm = normalizeArabicCompare(candidate)
        if (norm && !seenNorms.has(norm)) {
          seenNorms.add(norm)
          distractorTexts.push(candidate)
        }
      }

      const rawOptions = [
        { id: `c-${item.ayah.numberInSurah}-ok`, text: answerPart },
        ...distractorTexts.slice(0, 3).map((t, di) => ({
          id: `c-${item.ayah.numberInSurah}-d${di}`,
          text: t,
        })),
      ]
      questions.push({
        id: `complete-${surah.surahNumber}-${item.ayah.numberInSurah}-half`,
        kind: 'half-ayah',
        ayahNumber: item.ayah.numberInSurah,
        promptLabel: `أكمل النصف الثاني من الآية ${item.ayah.numberInSurah}`,
        promptText: `${promptPart} ...`,
        correctOptionId: `c-${item.ayah.numberInSurah}-ok`,
        options: shuffleWithRng(rawOptions, rng),
        fullAnswerText: `${promptPart} ${answerPart}`,
      })
      continue
    }

    // Next-ayah completion
    const targetNext = nextInRange
      ? { num: nextInRange.ayah.numberInSurah, text: nextInRange.cleanText }
      : nextInSurah
        ? { num: nextInSurah.num, text: nextInSurah.text }
        : null

    if (!targetNext) continue

    const targetPreview = truncateWordsSafe(targetNext.text, 12)
    const seenNorms = new Set<string>([
      normalizeArabicCompare(targetPreview),
      normalizeArabicCompare(truncateWordsSafe(item.cleanText, 12)),
    ])

    const distractors: Array<{ text: string; ayahNumber?: number }> = []
    const otherAyahs = shuffleWithRng(
      allSurahClean.filter(
        (a) => a.num !== item.ayah.numberInSurah && a.num !== targetNext.num
      ),
      rng
    )
    for (const cand of otherAyahs) {
      if (distractors.length >= 3) break
      const preview = truncateWordsSafe(cand.text, 12)
      const norm = normalizeArabicCompare(preview)
      if (norm && !seenNorms.has(norm)) {
        seenNorms.add(norm)
        distractors.push({ text: preview, ayahNumber: cand.num })
      }
    }

    for (const raw of shuffleWithRng([...extraDistractorPool, ...AUTHENTIC_FALLBACK_AYAHS], rng)) {
      if (distractors.length >= 3) break
      const preview = truncateWordsSafe(raw, 12)
      const norm = normalizeArabicCompare(preview)
      if (norm && !seenNorms.has(norm)) {
        seenNorms.add(norm)
        distractors.push({ text: preview })
      }
    }

    const correctId = `n-${item.ayah.numberInSurah}-ok`
    const rawOptions = [
      { id: correctId, text: targetPreview, ayahNumber: targetNext.num },
      ...distractors.slice(0, 3).map((d, di) => ({
        id: `n-${item.ayah.numberInSurah}-d${di}`,
        text: d.text,
        ayahNumber: d.ayahNumber,
      })),
    ]

    questions.push({
      id: `complete-${surah.surahNumber}-${item.ayah.numberInSurah}-next`,
      kind: 'next-ayah',
      ayahNumber: item.ayah.numberInSurah,
      promptLabel: `اختر الآية التي تلي الآية ${item.ayah.numberInSurah}`,
      promptText: truncateWordsSafe(item.cleanText, 14),
      correctOptionId: correctId,
      options: shuffleWithRng(rawOptions, rng),
      fullAnswerText: targetNext.text,
    })
  }

  return questions
}

/* =========================================================
   Mode 2: «رتّب الآية» (Arrange the Ayah)
   ========================================================= */

export interface ArrangeChunk {
  id: string
  orderIndex: number
  text: string
}

export interface ArrangeAyahQuestion {
  id: string
  ayahNumber: number
  fullText: string
  isPhraseChunked: boolean
  isPartialExcerpt: boolean
  excerptNote?: string
  correctChunks: ArrangeChunk[]
  shuffledChunks: ArrangeChunk[]
}

export function generateArrangeAyahQuestions(
  surah: CachedSurah,
  fromAyah: number,
  toAyah: number,
  seed = Date.now()
): ArrangeAyahQuestion[] {
  const rng = makeRng(seed)
  const range = getRangeAyahs(surah, fromAyah, toAyah)
  const questions: ArrangeAyahQuestion[] = []

  for (const item of range) {
    if (item.words.length < 2) continue

    // For extraordinarily long ayahs (e.g. Ayat Al-Dayn 2:282 with ~128 words),
    // group into balanced phrase cards from the opening excerpt so UX stays fun & responsive!
    let targetWords = item.words
    let isPartialExcerpt = false
    let excerptNote: string | undefined
    if (item.words.length > 36) {
      targetWords = item.words.slice(0, 24)
      isPartialExcerpt = true
      excerptNote = 'مقطع افتتاحي مُختصر من هذه الآية الطويلة لتسهيل الترتيب'
    }

    const chunkTexts: string[] = []
    let isPhraseChunked = false

    if (targetWords.length <= 12) {
      chunkTexts.push(...targetWords)
    } else {
      isPhraseChunked = true
      const targetCards = Math.min(10, Math.max(6, Math.ceil(targetWords.length / 3)))
      const baseSize = Math.floor(targetWords.length / targetCards)
      let remainder = targetWords.length % targetCards
      let cursor = 0
      while (cursor < targetWords.length) {
        const size = baseSize + (remainder > 0 ? 1 : 0)
        if (remainder > 0) remainder -= 1
        chunkTexts.push(targetWords.slice(cursor, cursor + size).join(' '))
        cursor += size
      }
    }

    const correctChunks: ArrangeChunk[] = chunkTexts.map((text, idx) => ({
      id: `arr-${item.ayah.numberInSurah}-${idx}`,
      orderIndex: idx,
      text,
    }))

    // Guarantee genuinely scrambled order whenever >= 2 chunks
    let shuffled = shuffleWithRng(correctChunks, rng)
    if (correctChunks.length >= 2) {
      let guard = 0
      while (
        shuffled.every((c, i) => c.orderIndex === correctChunks[i].orderIndex) &&
        guard < 8
      ) {
        shuffled = shuffleWithRng(correctChunks, rng)
        guard += 1
      }
      if (shuffled.every((c, i) => c.orderIndex === correctChunks[i].orderIndex)) {
        shuffled = [...correctChunks.slice(1), correctChunks[0]]
      }
    }

    questions.push({
      id: `arrange-${surah.surahNumber}-${item.ayah.numberInSurah}`,
      ayahNumber: item.ayah.numberInSurah,
      fullText: targetWords.join(' '),
      isPhraseChunked,
      isPartialExcerpt,
      excerptNote,
      correctChunks,
      shuffledChunks: shuffled,
    })
  }

  return questions
}

/* =========================================================
   Mode 3: «الكلمة المفقودة» (Missing Word)
   ========================================================= */

export interface MissingWordQuestion {
  id: string
  ayahNumber: number
  /** Contextual display segments rendered around the blank */
  beforeText: string
  afterText: string
  missingWord: string
  correctOptionId: string
  options: Array<{ id: string; text: string }>
  fullContextText: string
}

export function generateMissingWordQuestions(
  surah: CachedSurah,
  fromAyah: number,
  toAyah: number,
  seed = Date.now(),
  extraWordPool: string[] = []
): MissingWordQuestion[] {
  const rng = makeRng(seed)
  const range = getRangeAyahs(surah, fromAyah, toAyah)

  // Collect vocabulary across the entire surah for authentic same-surah distractors
  const surahVocabSet = new Map<string, string>()
  for (const a of surah.ayahs) {
    const clean = getCleanHifzAyahText(surah.surahNumber, a.numberInSurah, a.text)
    for (const w of splitUthmaniWords(clean)) {
      const bare = bareArabicLength(w)
      if (bare >= 2) {
        const norm = normalizeArabicCompare(w)
        if (!surahVocabSet.has(norm)) surahVocabSet.set(norm, w)
      }
    }
  }
  const surahVocab = Array.from(surahVocabSet.values())

  const questions: MissingWordQuestion[] = []

  for (const item of range) {
    const words = item.words
    if (words.length < 2) continue

    // Pick pivotal content word indices (prefer bare length >= 3, skip pure particles when possible)
    const candidateIndices = words
      .map((w, idx) => ({ idx, bareLen: bareArabicLength(w) }))
      .filter((x) => x.bareLen >= 3)

    const pool = candidateIndices.length > 0 ? candidateIndices : words.map((w, idx) => ({ idx, bareLen: bareArabicLength(w) }))

    // Pick 1 blank for short/medium ayahs; pick up to 2 blanks for long ayahs (>= 18 words)
    const blanksCount = words.length >= 18 ? 2 : 1
    const chosenIndices: number[] = []
    const shuffledPool = shuffleWithRng(pool, rng)
    for (const cand of shuffledPool) {
      if (chosenIndices.length >= blanksCount) break
      // Keep spacing between two blanks in the same ayah
      if (chosenIndices.every((existing) => Math.abs(existing - cand.idx) >= 3)) {
        chosenIndices.push(cand.idx)
      }
    }
    chosenIndices.sort((a, b) => a - b)

    for (const blankIdx of chosenIndices) {
      const targetWord = words[blankIdx]
      // Strip trailing standalone waqf mark from choice text if attached so choice looks crisp
      const cleanChoiceWord = targetWord.replace(/\s+[\u06D6-\u06ED\u06DE\u06E9]+$/g, '').trim()
      const targetNorm = normalizeArabicCompare(cleanChoiceWord)
      const targetLen = bareArabicLength(cleanChoiceWord)

      // Context window: for very long ayahs (> 20 words), show crisp readable window around blank
      let winStart = 0
      let winEnd = words.length
      if (words.length > 20) {
        winStart = Math.max(0, blankIdx - 7)
        winEnd = Math.min(words.length, blankIdx + 8)
      }
      const beforeWords = words.slice(winStart, blankIdx)
      const afterWords = words.slice(blankIdx + 1, winEnd)
      const beforeText = `${winStart > 0 ? '... ' : ''}${beforeWords.join(' ')}`.trim()
      const afterText = `${afterWords.join(' ')}${winEnd < words.length ? ' ...' : ''}`.trim()

      const seenNorms = new Set<string>([targetNorm])
      const distractors: string[] = []

      // Prefer same-surah words of comparable length
      const sameSurahSorted = shuffleWithRng(
        surahVocab.filter((w) => {
          const cleanW = w.replace(/\s+[\u06D6-\u06ED\u06DE\u06E9]+$/g, '').trim()
          return normalizeArabicCompare(cleanW) !== targetNorm
        }),
        rng
      ).sort((a, b) => Math.abs(bareArabicLength(a) - targetLen) - Math.abs(bareArabicLength(b) - targetLen))

      for (const w of sameSurahSorted) {
        if (distractors.length >= 3) break
        const cleanW = w.replace(/\s+[\u06D6-\u06ED\u06DE\u06E9]+$/g, '').trim()
        const norm = normalizeArabicCompare(cleanW)
        if (norm && !seenNorms.has(norm)) {
          seenNorms.add(norm)
          distractors.push(cleanW)
        }
      }

      for (const w of shuffleWithRng([...extraWordPool, ...AUTHENTIC_FALLBACK_WORDS], rng)) {
        if (distractors.length >= 3) break
        const cleanW = w.replace(/\s+[\u06D6-\u06ED\u06DE\u06E9]+$/g, '').trim()
        const norm = normalizeArabicCompare(cleanW)
        if (norm && !seenNorms.has(norm)) {
          seenNorms.add(norm)
          distractors.push(cleanW)
        }
      }

      const correctId = `mw-${item.ayah.numberInSurah}-${blankIdx}-ok`
      const options = shuffleWithRng(
        [
          { id: correctId, text: cleanChoiceWord },
          ...distractors.slice(0, 3).map((t, di) => ({
            id: `mw-${item.ayah.numberInSurah}-${blankIdx}-d${di}`,
            text: t,
          })),
        ],
        rng
      )

      questions.push({
        id: `missing-${surah.surahNumber}-${item.ayah.numberInSurah}-${blankIdx}`,
        ayahNumber: item.ayah.numberInSurah,
        beforeText,
        afterText,
        missingWord: cleanChoiceWord,
        correctOptionId: correctId,
        options,
        fullContextText: words.slice(winStart, winEnd).join(' '),
      })
    }
  }

  return questions
}
