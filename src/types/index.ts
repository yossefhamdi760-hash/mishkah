export type ThemeMode = 'obsidian' | 'sepia' | 'ivory'

export type AppSection =
  | 'home'
  | 'quran'
  | 'prayer'
  | 'adhkar'
  | 'wird'
  | 'verify'
  | 'isnad'
  | 'majlis'
  | 'library'
  | 'studio'
  | 'assistant'

export type LibrarySubTab = 'shelf' | 'vault'

export type HighlightColor = 'gold' | 'emerald' | 'amber' | 'rose' | 'slate'

export type BookFormat = 'seed' | 'epub' | 'md' | 'txt'

export type CoverPattern = 'arch' | 'star' | 'rings' | 'lines' | 'lattice'

export interface BookCoverStyle {
  paletteId: string
  from: string
  via: string
  to: string
  accent: string
  ink: string
  pattern: CoverPattern
}

export type BlockType = 'h1' | 'h2' | 'h3' | 'p' | 'blockquote' | 'li' | 'hr'

export interface BookBlock {
  id: string
  type: BlockType
  text: string
  /** Optional sanitized inline HTML (only strong/em/code/br/span) */
  html?: string
  chapterIndex: number
  blockIndex: number
}

export interface TocItem {
  id: string
  title: string
  level: 1 | 2 | 3
  blockId: string
  blockIndex: number
  chapterIndex: number
}

export interface Book {
  id: string
  title: string
  author: string
  subtitle?: string
  category?: string
  format: BookFormat
  coverStyle: BookCoverStyle
  coverImage?: string
  totalBlocks: number
  wordCount: number
  readingMinutes: number
  createdAt: number
  lastOpenedAt: number | null
  progressBlockIndex: number
  progressPercent: number
  isSeed?: boolean
}

export interface BookContent {
  bookId: string
  blocks: BookBlock[]
  toc: TocItem[]
}

export interface Highlight {
  id: string
  bookId: string
  bookTitle: string
  bookAuthor: string
  chapterTitle?: string
  blockId: string
  blockIndex: number
  startOffset: number
  endOffset: number
  quote: string
  note: string
  color: HighlightColor
  createdAt: number
  updatedAt: number
}

export type ReadingMode = 'scroll' | 'paginated'

export interface ReaderSettings {
  theme: ThemeMode
  fontFamily: 'amiri' | 'ibm'
  fontSize: number
  lineHeight: number
  maxWidth: number
  textAlign: 'right' | 'justify'
  focusMode: boolean
  timerMinutes: number
  readingMode: ReadingMode
  numeralSystem?: 'arabic' | 'hindi'
}

export type QuoteTemplate =
  | 'mihrab'
  | 'manuscript'
  | 'editorial'
  | 'eclipse'
  | 'andalusian'
  | 'glass'
  | 'cinematic'
  | 'marble'
  | 'royal-navy'
  | 'matte-charcoal'
  | 'dawn-gradient'
  | 'terracotta-earth'
  | 'damask-rosette'
  | 'minimal-ivory'
  | 'teal-horizon'
  | 'sage-serenity'
  | 'verify'
  // Legacy aliases retained for backwards compatibility
  | 'dark'
  | 'paper'
  | 'gradient'
  | 'lunar'
  | 'minimal'
export type QuoteFormat = 'square' | 'portrait' | 'landscape' | 'story'
export type QuoteAccent = 'gold' | 'emerald' | 'terracotta' | 'sapphire' | 'rose'
export type QuoteFrameStyle = 'none' | 'thin' | 'geometric' | 'arch' | 'editorial' | 'manuscript'
export type QuoteFontFamily = 'quran' | 'amiri' | 'naskh' | 'ruqaa' | 'ibm' | 'scheherazade'
export type QuoteTextureType = 'none' | 'grain' | 'cotton' | 'geometric'
export type QuoteLightMode = 'none' | 'top' | 'center'
export type QuoteMarbleVariant = 'dark' | 'light'
export type QuoteBgPreset =
  | 'template-default'
  | 'midnight-gold'
  | 'deep-emerald'
  | 'royal-navy'
  | 'desert-twilight'
  | 'warm-parchment'
  | 'obsidian-paper'
  | 'sage-mist'
  | 'aurora-plum'
  | 'amber-glow'
  | 'pure-ivory'
  | 'mist-slate'
  | 'crimson-velvet'
  | 'dawn-rose'
  | 'deep-teal'
  | 'terracotta-sand'
  | 'midnight-ink'
  | 'olive-linen'
  | 'golden-hour'
  | 'cool-alabaster'
export type QuoteTextAlign = 'right' | 'center' | 'left'

export interface QuoteCardConfig {
  quote: string
  /** Optional incorrect/spread phrase used in the 'verify' comparison template */
  spreadText?: string
  rulingLabel?: string
  bookTitle: string
  author: string
  chapterTitle?: string
  badgeLabel?: string
  publisherName?: string
  /** صدقة جارية خفية — hides publisher name & Mishkah signature completely */
  anonymousCharity: boolean
  template: QuoteTemplate
  bgPreset?: QuoteBgPreset
  format: QuoteFormat
  accent: QuoteAccent
  frameStyle?: QuoteFrameStyle
  fontFamily?: QuoteFontFamily
  customBgColor?: string
  customTextColor?: string
  customAccentColor?: string
  fontSize: number
  lineHeightMultiplier?: number
  textAlign: QuoteTextAlign
  showOrnament: boolean
  showQuoteMarks: boolean
  showSoftLight: boolean
  showMeta: boolean
  /** Procedural Texture Engine */
  textureType?: QuoteTextureType
  textureOpacity?: number
  /** Ambient Lighting / Glow Mode */
  lightMode?: QuoteLightMode
  /** Marble template variant */
  marbleVariant?: QuoteMarbleVariant
  /** Custom uploaded photo background (Data URL) */
  customBgImage?: string
  customBgOverlay?: number
  customBgBlur?: number
}

export type QuranVideoAspect = '16:9' | '9:16' | '1:1'
export type QuranVideoThemeId =
  | 'celestial-night'
  | 'ottoman-parchment'
  | 'emerald-calm'
  | 'royal-navy'
  | 'matte-charcoal'
  | 'dawn-horizon'
  | 'desert-terracotta'
  | 'damask-plum'
  | 'andalusian-ivory'
  | 'mediterranean-teal'
  | 'sage-botanical'
  | 'amber-night'

export interface StudioLaunchPayload {
  quote: string
  bookTitle: string
  author: string
  chapterTitle?: string
  template?: QuoteTemplate
  accent?: QuoteAccent
  badgeLabel?: string
  spreadText?: string
  rulingLabel?: string
  /** Optional launch mode for QuoteStudio ('card' default, 'video' opens Quran Video Clipper) */
  initialMode?: 'card' | 'video'
  surahNumber?: number
  fromAyah?: number
  toAyah?: number
  reciter?: ReciterId
}

export interface NavigationIntent {
  section: AppSection
  surahNumber?: number
  ayahNumber?: number
  adhkarCategory?: AdhkarCategoryId | 'tasbeeh'
  isnadHadithId?: string
  verifyQuery?: string
  librarySubTab?: LibrarySubTab
  openBookId?: string
  studioPayload?: StudioLaunchPayload
}

export interface AiActionLink {
  id: string
  label: string
  description?: string
  intent: NavigationIntent
}

export interface AiChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: number
  isDemo?: boolean
  actions?: AiActionLink[]
}

export interface AiLaunchPayload {
  contextText: string
  contextTitle?: string
  autoPrompt?: 'explain' | 'benefits' | 'post'
}

export interface ToastItem {
  id: string
  message: string
  tone: 'success' | 'info' | 'error'
}

/* =========================================================
   Quran (Mushaf) Types
   ========================================================= */

export interface SurahSummary {
  number: number
  name: string
  englishName: string
  englishNameTranslation: string
  numberOfAyahs: number
  revelationType: 'Meccan' | 'Medinan'
}

export interface QuranAyah {
  number: number // global ayah number 1..6236
  numberInSurah: number
  text: string
  juz: number
  manzil: number
  page: number
  ruku: number
  hizbQuarter: number
  sajda?: boolean | { id: number; recommended: boolean; obligatory: boolean }
}

export interface CachedSurah {
  surahNumber: number
  meta: SurahSummary
  ayahs: QuranAyah[]
  cachedAt: number
}

export interface QuranBookmark {
  id: string
  surahNumber: number
  surahName: string
  ayahNumberInSurah: number
  globalAyahNumber: number
  textPreview: string
  page: number
  createdAt: number
}

export type ReciterId = 'ar.husary' | 'ar.minshawi' | 'ar.alafasy'

export interface ReciterInfo {
  id: ReciterId
  name: string
  shortName: string
  style: string
}

/* =========================================================
   Prayer Times & Location Types
   ========================================================= */

export interface CityLocation {
  id: string
  name: string
  country: string
  lat: number
  lng: number
  calculationMethod:
    | 'UmmAlQura'
    | 'Egyptian'
    | 'MuslimWorldLeague'
    | 'Karachi'
    | 'Dubai'
    | 'Qatar'
    | 'Kuwait'
    | 'NorthAmerica'
    | 'Turkey'
}

/* =========================================================
   Adhkar Types
   ========================================================= */

export type AdhkarCategoryId = 'morning' | 'evening' | 'sleep' | 'after-prayer'

export interface DhikrItem {
  id: string
  category: AdhkarCategoryId
  text: string
  count: number
  source: string
  virtue: string
  label?: string
}

/* =========================================================
   Personal Worship Log & Khatmah Planner (IndexedDB Local)
   ========================================================= */

export interface WorshipDayLog {
  /** Local calendar key in YYYY-MM-DD format */
  dateKey: string
  ayahsRead: number
  pagesRead: number
  adhkarCompleted: string[] // category IDs completed today
  tasbeehCount: number
  fasted: boolean
  /** True if the day was one of the White Days (13, 14, 15 Hijri) */
  isWhiteDay?: boolean
  /** Track distinct surah:ayahs read today to avoid duplicate spam */
  readSurahsToday?: number[]
  updatedAt: number
}

export interface KhatmahPlan {
  id: 'default'
  targetDays: number
  startDateKey: string
  startPage: number
  totalPagesCompleted: number
  updatedAt: number
}

/* =========================================================
   Advanced Quran Memorization (وضع الحفظ) Types
   ========================================================= */

export type HifzMaskMode = 'none' | '25' | '50' | 'first-word' | 'all'

export type HifzModeId = 'complete' | 'arrange' | 'missing' | 'blur' | 'audio'

export type HifzLevelMode = 'simple' | 'advanced'

export type HifzRating = 'mastered' | 'review' | 'hard'

export interface HifzModeProgress {
  /** `${surahNumber}:${mode}` */
  id: string
  surahNumber: number
  mode: HifzModeId
  sessionsCompleted: number
  bestAccuracy: number
  lastAccuracy: number
  totalCorrect: number
  totalAttempts: number
  updatedAt: number
}

export interface HifzReviewItem {
  /** Deterministic key `${surahNumber}:${fromAyah}-${toAyah}` */
  id: string
  surahNumber: number
  surahName: string
  fromAyah: number
  toAyah: number
  rating: HifzRating
  /** SM-2 inspired local spaced repetition fields */
  easeFactor: number
  intervalDays: number
  reps: number
  totalSessions: number
  nextReviewAt: number
  lastReviewedAt: number
  updatedAt: number
}

export interface HifzLoopConfig {
  surahNumber: number
  fromAyah: number
  toAyah: number
  ayahRepeats: 1 | 3 | 5 | 7
  linkSegment: boolean
  linkRepeats: 1 | 2 | 3
}

export interface OfflineSurahMeta {
  /** `${surahNumber}:${reciter}` */
  key: string
  surahNumber: number
  surahName: string
  reciter: ReciterId
  ayahCount: number
  totalBytes: number
  downloadedAt: number
}

/* =========================================================
   Smart Local Learning Profile & Adaptive Hifz Analytics
   ========================================================= */

export type HifzLearningStyle = 'visual' | 'auditory' | 'kinesthetic' | 'balanced'

export type HifzWeaknessType = 'linking' | 'ordering' | 'mutashabihat' | 'none'

export interface HifzTelemetryEvent {
  id: string
  surahNumber: number
  surahName: string
  ayahNumber: number
  mode: HifzModeId
  correct: boolean
  responseMs: number
  hintsUsed: number
  timestamp: number
}

export interface HifzWeakAyahStat {
  /** `${surahNumber}:${ayahNumber}` */
  id: string
  surahNumber: number
  surahName: string
  ayahNumber: number
  attempts: number
  mistakes: number
  hintsUsed: number
  avgResponseMs: number
  errorByMode: Partial<Record<HifzModeId, number>>
  weaknessScore: number
  lastSeenAt: number
}

export interface AdaptiveStep {
  id: string
  ayahNumber: number
  mode: HifzModeId
  reasonLabel: string
  reasonTone: 'emerald' | 'gold' | 'sky' | 'violet' | 'rose'
  defaultBlur?: HifzMaskMode
  isRetry?: boolean
}

export interface AdaptiveSessionPlan {
  surahNumber: number
  surahName: string
  fromAyah: number
  toAyah: number
  mode: HifzModeId
  secondaryMode?: HifzModeId
  reason: string
  weakAyahNumbers: number[]
  /** Initial diverse queue across the 5 modes strictly scoped to surahNumber + [fromAyah..toAyah] */
  initialSteps?: AdaptiveStep[]
  isMultiMode: true
}

export interface HifzLearningProfile {
  ready: boolean
  totalSessions: number
  totalAttempts: number
  sessionsNeeded: number
  style: HifzLearningStyle
  styleLabel: string
  styleDescription: string
  styleScores: {
    visual: number
    auditory: number
    kinesthetic: number
  }
  weakness: HifzWeaknessType
  weaknessLabel: string
  weaknessSummary: string
  personalizedTip: string
  recommendedMode: HifzModeId
  recommendedModeReason: string
  topWeakAyahs: HifzWeakAyahStat[]
  adaptivePlan: AdaptiveSessionPlan | null
}
