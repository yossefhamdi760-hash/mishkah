import type { HadithBookId } from './hadithNetworkLoader'

export interface HistoricCity {
  id: string
  name: string
  region: string
  lat: number
  lng: number
}

export interface ImamJourneyStop {
  cityId: string
  note: string
}

export interface ImamJourney {
  id: HadithBookId
  name: string
  shortName: string
  lifespan: string
  color: string
  summary: string
  stops: ImamJourneyStop[]
}

/**
 * Coordinates (WGS84 lat/lng) of major historic Hadith centers (1–303 AH).
 */
export const HISTORIC_CITIES: Record<string, HistoricCity> = {
  madinah: { id: 'madinah', name: 'المدينة المنورة', region: 'الحجاز', lat: 24.47, lng: 39.61 },
  makkah: { id: 'makkah', name: 'مكة المكرمة', region: 'الحجاز', lat: 21.42, lng: 39.83 },
  yemen: { id: 'yemen', name: 'صنعاء / اليمن', region: 'اليمن', lat: 15.37, lng: 44.19 },
  kufa: { id: 'kufa', name: 'الكوفة', region: 'العراق', lat: 32.03, lng: 44.40 },
  basra: { id: 'basra', name: 'البصرة', region: 'العراق', lat: 30.51, lng: 47.78 },
  baghdad: { id: 'baghdad', name: 'بغداد', region: 'العراق', lat: 33.31, lng: 44.36 },
  wasit: { id: 'wasit', name: 'واسط', region: 'العراق', lat: 32.19, lng: 46.29 },
  madain: { id: 'madain', name: 'المدائن', region: 'العراق', lat: 33.09, lng: 44.58 },
  damascus: { id: 'damascus', name: 'دمشق', region: 'الشام', lat: 33.51, lng: 36.29 },
  hims: { id: 'hims', name: 'حمص', region: 'الشام', lat: 34.73, lng: 36.71 },
  jerusalem: { id: 'jerusalem', name: 'بيت المقدس', region: 'الشام', lat: 31.77, lng: 35.23 },
  asqalan: { id: 'asqalan', name: 'عسقلان / فلسطين', region: 'الشام', lat: 31.67, lng: 34.57 },
  beirut: { id: 'beirut', name: 'بيروت', region: 'الشام', lat: 33.89, lng: 35.50 },
  egypt: { id: 'egypt', name: 'مصر (الفسطاط)', region: 'مصر', lat: 30.01, lng: 31.23 },
  jazirah: { id: 'jazirah', name: 'الجزيرة / الرها', region: 'الجزيرة', lat: 37.16, lng: 38.79 },
  rayy: { id: 'rayy', name: 'الري', region: 'الجبال', lat: 35.60, lng: 51.43 },
  qazwin: { id: 'qazwin', name: 'قزوين', region: 'الجبال', lat: 36.27, lng: 50.00 },
  nishapur: { id: 'nishapur', name: 'نيسابور', region: 'خراسان', lat: 36.21, lng: 58.80 },
  marw: { id: 'marw', name: 'مرو', region: 'خراسان', lat: 37.66, lng: 62.19 },
  balkh: { id: 'balkh', name: 'بلخ / بغلان', region: 'خراسان', lat: 36.76, lng: 66.90 },
  bukhara: { id: 'bukhara', name: 'بخارى', region: 'ما وراء النهر', lat: 39.77, lng: 64.42 },
  samarkand: { id: 'samarkand', name: 'سمرقند', region: 'ما وراء النهر', lat: 39.65, lng: 66.96 },
  tirmidh: { id: 'tirmidh', name: 'الترمذ', region: 'ما وراء النهر', lat: 37.22, lng: 67.28 },
  sijistan: { id: 'sijistan', name: 'سجستان', region: 'خراسان', lat: 30.96, lng: 61.50 },
  nasa: { id: 'nasa', name: 'نسا', region: 'خراسان', lat: 38.00, lng: 58.20 },
  kash: { id: 'kash', name: 'كش', region: 'ما وراء النهر', lat: 39.06, lng: 66.83 },
}

/**
 * Maps raw narrator city strings from `hadith-network.json` to normalized city keys.
 */
export function normalizeCityKey(rawCity?: string): string | null {
  if (!rawCity) return null
  const c = rawCity.trim()
  if (c.includes('المدينة') || c.includes('الربذة')) return 'madinah'
  if (c.includes('مكة') || c.includes('سرف')) return 'makkah'
  if (c.includes('الكوفة')) return 'kufa'
  if (c.includes('البصرة')) return 'basra'
  if (c.includes('بغداد')) return 'baghdad'
  if (c.includes('واسط')) return 'wasit'
  if (c.includes('المدائن')) return 'madain'
  if (c.includes('دمشق') || c === 'الشام') return 'damascus'
  if (c.includes('حمص')) return 'hims'
  if (c.includes('بيت المقدس')) return 'jerusalem'
  if (c.includes('عسقلان') || c.includes('فلسطين') || c.includes('قيسارية')) return 'asqalan'
  if (c.includes('بيروت')) return 'beirut'
  if (c.includes('مصر') || c.includes('أيلة')) return 'egypt'
  if (c.includes('الجزيرة') || c.includes('الرها') || c.includes('حديثة')) return 'jazirah'
  if (c.includes('اليمن') || c.includes('اليمامة')) return 'yemen'
  if (c.includes('الري')) return 'rayy'
  if (c.includes('نيسابور')) return 'nishapur'
  if (c.includes('مرو')) return 'marw'
  if (c.includes('بغلان')) return 'balkh'
  if (c.includes('بخارى')) return 'bukhara'
  if (c.includes('كش')) return 'kash'
  return null
}

/**
 * Historical journeys of the Nine Imams in gathering and verifying Hadith.
 */
export const IMAM_JOURNEYS: ImamJourney[] = [
  {
    id: 'bukhari',
    name: 'الإمام البخاري',
    shortName: 'البخاري',
    lifespan: '194–256 هـ',
    color: '#34D399',
    summary: 'رحلة عظيمة امتدت من بخارى إلى الحجاز والشام ومصر والعراق وخراسان لمدة أربعين عاماً.',
    stops: [
      { cityId: 'bukhara', note: 'النشأة وبداية طلب العلم وحفظ الحديث' },
      { cityId: 'balkh', note: 'السماع من شيوخ بلخ في بداية رحلته' },
      { cityId: 'marw', note: 'لقاء علماء مرو والاستفادة من كتبهم' },
      { cityId: 'nishapur', note: 'الاجتماع بإسحاق بن راهويه ومسلم' },
      { cityId: 'makkah', note: 'الحج والسماع من الحميدي' },
      { cityId: 'madinah', note: 'تأليف «التاريخ الكبير» عند قبر النبي ﷺ' },
      { cityId: 'egypt', note: 'الأخذ عن علماء الفسطاط ومصر' },
      { cityId: 'damascus', note: 'السماع من شيوخ الشام' },
      { cityId: 'baghdad', note: 'مناظرته الشهيرة واختبار أهل بغداد له' },
      { cityId: 'basra', note: 'أكثر من الرواية عن شيوخ البصرة' },
      { cityId: 'kufa', note: 'الرحلة المتكررة إلى الكوفة' },
      { cityId: 'samarkand', note: 'وفاته في خرتنك قرب سمرقند' },
    ],
  },
  {
    id: 'muslim',
    name: 'الإمام مسلم',
    shortName: 'مسلم',
    lifespan: '204–261 هـ',
    color: '#38BDF8',
    summary: 'جاب خراسان والحجاز والعراق والشام ومصر، وتلمّذ على البخاري في نيسابور.',
    stops: [
      { cityId: 'nishapur', note: 'المولد والاستقرار وتصنيف الصحيح' },
      { cityId: 'makkah', note: 'الحج والسماع من القعنبي' },
      { cityId: 'madinah', note: 'الرواية عن شيوخ المدينة' },
      { cityId: 'egypt', note: 'السماع من حرملة وعمرو بن سواد' },
      { cityId: 'damascus', note: 'الأخذ عن شيوخ الشام' },
      { cityId: 'baghdad', note: 'لقاء الإمام أحمد بن حنبل' },
      { cityId: 'kufa', note: 'الأخذ عن ابن أبي شيبة' },
      { cityId: 'basra', note: 'السماع من شيوخ البصرة' },
      { cityId: 'rayy', note: 'الاجتماع بأبي زرعة الرازي' },
      { cityId: 'nishapur', note: 'العودة والوفاة في نيسابور' },
    ],
  },
  {
    id: 'abudawud',
    name: 'الإمام أبو داود',
    shortName: 'أبو داود',
    lifespan: '202–275 هـ',
    color: '#F2C94C',
    summary: 'رحل من سجستان إلى خراسان والعراق والشام ومصر والحجاز في جمع أحاديث الأحكام.',
    stops: [
      { cityId: 'sijistan', note: 'النشأة وبداية الطلب' },
      { cityId: 'nishapur', note: 'السماع من شيوخ خراسان' },
      { cityId: 'baghdad', note: 'الإقامة وملازمة الإمام أحمد' },
      { cityId: 'kufa', note: 'الأخذ عن كبار محدثي الكوفة' },
      { cityId: 'basra', note: 'الاستقرار الأخير والتدريس بالبصرة' },
      { cityId: 'damascus', note: 'الرحلة إلى دمشق وحمص' },
      { cityId: 'egypt', note: 'السماع من علماء مصر' },
      { cityId: 'makkah', note: 'أداء الحج والسماع' },
      { cityId: 'basra', note: 'وفاته في البصرة سنة 275 هـ' },
    ],
  },
  {
    id: 'tirmidhi',
    name: 'الإمام الترمذي',
    shortName: 'الترمذي',
    lifespan: '209–279 هـ',
    color: '#A78BFA',
    summary: 'انطلق من الترمذ إلى خراسان والعراق والحجاز، وصحب البخاري ولازمه في العلل.',
    stops: [
      { cityId: 'tirmidh', note: 'النشأة والموطن الأصلي' },
      { cityId: 'balkh', note: 'بداية رحلته العلمية' },
      { cityId: 'marw', note: 'السماع من شيوخ مرو' },
      { cityId: 'nishapur', note: 'صحبة البخاري وتعلم علم العلل' },
      { cityId: 'rayy', note: 'الأخذ عن شيوخ الري' },
      { cityId: 'baghdad', note: 'لقاء علماء العراق' },
      { cityId: 'kufa', note: 'الرواية عن هناد بن السري وغيره' },
      { cityId: 'basra', note: 'السماع من محدثي البصرة' },
      { cityId: 'madinah', note: 'زيارة المدينة والحرمين' },
      { cityId: 'tirmidh', note: 'العودة وتصنيف الجامع والوفاة' },
    ],
  },
  {
    id: 'nasai',
    name: 'الإمام النسائي',
    shortName: 'النسائي',
    lifespan: '215–303 هـ',
    color: '#F472B6',
    summary: 'خرج من نسا إلى خراسان والعراق والحجاز والشام ثم استقر طويلاً بمصر.',
    stops: [
      { cityId: 'nasa', note: 'المولد في نسا بخراسان' },
      { cityId: 'balkh', note: 'الرحلة المبكرة إلى قتيبة بن سعيد' },
      { cityId: 'nishapur', note: 'السماع من إسحاق بن راهويه' },
      { cityId: 'baghdad', note: 'لقاء شيوخ العراق' },
      { cityId: 'kufa', note: 'الرواية عن محدثي الكوفة' },
      { cityId: 'basra', note: 'الأخذ عن شيوخ البصرة' },
      { cityId: 'makkah', note: 'الحج والسماع بالحرمين' },
      { cityId: 'damascus', note: 'دخول دمشق في أواخر عمره' },
      { cityId: 'egypt', note: 'الإقامة الطويلة والتدريس في الفسطاط' },
    ],
  },
  {
    id: 'ibnmajah',
    name: 'الإمام ابن ماجه',
    shortName: 'ابن ماجه',
    lifespan: '209–273 هـ',
    color: '#FB923C',
    summary: 'رحل من قزوين إلى الري وبغداد والبصرة والكوفة ومكة والمدينة ودمشق ومصر.',
    stops: [
      { cityId: 'qazwin', note: 'المولد والمنشأ وتصنيف السنن' },
      { cityId: 'rayy', note: 'الأخذ عن أبي زرعة ومحمد بن مسلم' },
      { cityId: 'baghdad', note: 'السماع من شيوخ بغداد' },
      { cityId: 'kufa', note: 'الرواية عن أبي بكر بن أبي شيبة' },
      { cityId: 'basra', note: 'لقاء شيوخ البصرة' },
      { cityId: 'madinah', note: 'السماع في مدينة رسول الله ﷺ' },
      { cityId: 'makkah', note: 'الحج والرواية' },
      { cityId: 'damascus', note: 'السماع من محدثي الشام' },
      { cityId: 'egypt', note: 'الأخذ عن علماء الفسطاط' },
      { cityId: 'qazwin', note: 'العودة والوفاة بقزوين' },
    ],
  },
  {
    id: 'malik',
    name: 'الإمام مالك',
    shortName: 'موطأ مالك',
    lifespan: '93–179 هـ',
    color: '#2DD4BF',
    summary: 'إمام دار الهجرة؛ لازم المدينة المنورة ولم يخرج منها إلا حاجّاً إلى مكة المكرمة.',
    stops: [
      { cityId: 'madinah', note: 'حياته كلها في المدينة المنورة وتعليم الأمة' },
      { cityId: 'makkah', note: 'رحلاته المتكررة للحج ولقاء العلماء' },
      { cityId: 'madinah', note: 'تأليف الموطأ ووفاته بالمدينة سنة 179 هـ' },
    ],
  },
  {
    id: 'ahmed',
    name: 'الإمام أحمد بن حنبل',
    shortName: 'مسند أحمد',
    lifespan: '164–241 هـ',
    color: '#E879F9',
    summary: 'رحل في طلب الحديث إلى الكوفة والبصرة والحجاز واليمن والشام والجزيرة.',
    stops: [
      { cityId: 'baghdad', note: 'الموطن الأصلي وبداية الطلب سنة 179 هـ' },
      { cityId: 'kufa', note: 'الرحلة المتعددة للأخذ عن شيوخها' },
      { cityId: 'basra', note: 'السماع من كبار حفاظ البصرة' },
      { cityId: 'makkah', note: 'الأخذ عن سفيان بن عيينة والشافعي' },
      { cityId: 'madinah', note: 'الرحلة إلى المدينة' },
      { cityId: 'yemen', note: 'الرحلة المشهورة ماشياً إلى عبد الرزاق بصنعاء' },
      { cityId: 'damascus', note: 'السماع من شيوخ الشام' },
      { cityId: 'jazirah', note: 'المرور بالجزيرة في طلب الحديث' },
      { cityId: 'baghdad', note: 'جمع المسند ووفاته ببغداد سنة 241 هـ' },
    ],
  },
  {
    id: 'darimi',
    name: 'الإمام الدارمي',
    shortName: 'الدارمي',
    lifespan: '181–255 هـ',
    color: '#60A5FA',
    summary: 'رحل من سمرقند إلى خراسان والعراق والشام ومصر والحجاز لجمع المسند.',
    stops: [
      { cityId: 'samarkand', note: 'المولد والمنشأ والموطن' },
      { cityId: 'marw', note: 'السماع من شيوخ خراسان' },
      { cityId: 'baghdad', note: 'الأخذ عن علماء بغداد' },
      { cityId: 'kufa', note: 'السماع من شيوخ الكوفة' },
      { cityId: 'basra', note: 'الرواية عن محدثي البصرة' },
      { cityId: 'damascus', note: 'الرحلة إلى دمشق وحمص' },
      { cityId: 'egypt', note: 'الأخذ عن علماء مصر' },
      { cityId: 'makkah', note: 'الحج والسماع بالحرمين' },
      { cityId: 'samarkand', note: 'العودة إلى سمرقند وتأليف السنن' },
    ],
  },
]
