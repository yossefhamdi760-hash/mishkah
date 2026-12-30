#!/usr/bin/env node
/**
 * Builds a compact, real-data `src/data/hadith-network.json` directly from
 * the Nine Books JSON files in `raw-hadith-data/`:
 *   bukhari.json, muslim.json, abudawud.json, tirmidhi.json, nasai.json,
 *   ibnmajah.json, malik.json, ahmed.json, darimi.json
 *
 * Also exports compact explorer payloads for `ahmed` and `darimi` to
 * `public/hadith-data/` (since they are not hosted on fawazahmed0/hadith-api).
 *
 * Usage:
 *   node scripts/build-hadith-network.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const RAW_DIR = path.join(ROOT, 'raw-hadith-data')
const SEED_NETWORK_PATH = path.join(ROOT, 'src', 'data', 'hadithNetwork.json')
const EXPANDED_PATH = path.join(ROOT, 'src', 'data', 'expandedNarrators.ts')
const OUTPUT_PATH = path.join(ROOT, 'src', 'data', 'hadith-network.json')
const PUBLIC_EXPLORER_DIR = path.join(ROOT, 'public', 'hadith-data')

const NINE_BOOKS = [
  { id: 'bukhari', file: 'bukhari.json', color: '#34D399' },
  { id: 'muslim', file: 'muslim.json', color: '#38BDF8' },
  { id: 'abudawud', file: 'abudawud.json', color: '#F2C94C' },
  { id: 'tirmidhi', file: 'tirmidhi.json', color: '#A78BFA' },
  { id: 'nasai', file: 'nasai.json', color: '#F472B6' },
  { id: 'ibnmajah', file: 'ibnmajah.json', color: '#FB923C' },
  { id: 'malik', file: 'malik.json', color: '#2DD4BF' },
  { id: 'ahmed', file: 'ahmed.json', color: '#E879F9' },
  { id: 'darimi', file: 'darimi.json', color: '#60A5FA' },
]

const LOCAL_EXPLORER_BOOK_IDS = new Set(['ahmed', 'darimi'])

const MAX_SAMPLES_PER_NARRATOR = 8
const MAX_SAMPLES_PER_BOOK = 40
const MAX_HADITH_TEXT_CHARS = 460

const TASHKEEL_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED\u0640\u200E\u200F]/g

function normalizeArabic(str) {
  if (!str) return ''
  return str
    .replace(TASHKEEL_RE, '')
    .replace(/[\u0622\u0623\u0625\u0671\u0621]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function cleanDisplayText(str) {
  if (!str) return ''
  return str
    .replace(/[\u200E\u200F\u202A-\u202E]/g, '')
    .replace(/‏/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function truncateCleanly(str, maxLen) {
  const clean = cleanDisplayText(str)
  if (clean.length <= maxLen) return clean
  const slice = clean.slice(0, maxLen)
  const lastSpace = slice.lastIndexOf(' ')
  return `${(lastSpace > maxLen * 0.75 ? slice.slice(0, lastSpace) : slice).trim()}…`
}

/**
 * Extracts explicit compiler rulings from the FULL untruncated Arabic text
 * (primarily Imam al-Tirmidhi in Jami' al-Tirmidhi, and explicit remarks in
 * Sunan Abi Dawud / Sunan Ibn Majah). Keeps nuances/qualifications intact.
 */
function extractCompilerRuling(bookId, rawText) {
  if (!rawText || bookId === 'bukhari' || bookId === 'muslim') return undefined
  const clean = cleanDisplayText(rawText).replace(TASHKEEL_RE, '').replace(/\s+/g, ' ').trim()

  if (bookId === 'tirmidhi') {
    const markerIdx = Math.max(
      clean.lastIndexOf('قال ابو عيسى'),
      clean.lastIndexOf('قال أبو عيسى')
    )
    if (markerIdx === -1) return undefined
    const tail = clean.slice(markerIdx)

    const qualifiedMatch = tail.match(
      /(?:قال [أا]بو عيسى\s+)(?:و)?هذا حديث ((?:حسن|صحيح|غريب|ضعيف|منكر|مرسل)(?:\s+(?:صحيح|حسن|غريب|ضعيف|منكر|مرسل))*\s+(?:ليس إسناده بذاك القائم|ليس اسناده بذاك القائم|فيه اضطراب|منقطع|مرسل|لا نعرفه مرفوعا|غريب لا نعرفه إلا من هذا الوجه|غريب لا نعرفه الا من هذا الوجه))/
    )
    if (qualifiedMatch) {
      return `قول الترمذي: حديث ${qualifiedMatch[1].replace('اسناده', 'إسناده').replace('الا', 'إلا').trim()}`
    }

    const directPatterns = [
      /(?:قال [أا]بو عيسى\s+)(?:و)?هذا حديث (حسن صحيح غريب)/,
      /(?:قال [أا]بو عيسى\s+)(?:و)?هذا حديث (صحيح حسن غريب)/,
      /(?:قال [أا]بو عيسى\s+)(?:و)?هذا حديث (حسن صحيح)/,
      /(?:قال [أا]بو عيسى\s+)(?:و)?هذا حديث (صحيح غريب)/,
      /(?:قال [أا]بو عيسى\s+)(?:و)?هذا حديث (حسن غريب)/,
      /(?:قال [أا]بو عيسى\s+)(?:و)?هذا حديث (صحيح)/,
      /(?:قال [أا]بو عيسى\s+)(?:و)?هذا حديث (حسن)/,
      /(?:قال [أا]بو عيسى\s+)(?:و)?هذا حديث (غريب)/,
      /(?:قال [أا]بو عيسى\s+)(?:و)?هذا حديث (ضعيف)/,
      /(?:قال [أا]بو عيسى\s+)(?:و)?هذا حديث (منكر)/,
      /(?:قال [أا]بو عيسى\s+)(?:و)?هذا حديث (فيه اضطراب)/,
      /(?:قال [أا]بو عيسى\s+)(?:و)?هذا حديث (مرسل)/,
      /(?:قال [أا]بو عيسى\s+)(?:و)?هذا الحديث (أصح شيء في هذا الباب(?: وأحسن)?|اصح شيء في هذا الباب(?: واحسن)?)/,
      /(?:قال [أا]بو عيسى\s+)حديث (حسن صحيح غريب|حسن صحيح|حسن غريب|صحيح غريب|صحيح|حسن|غريب|ضعيف|منكر)/,
    ]
    for (const re of directPatterns) {
      const m = tail.match(re)
      if (!m) continue
      const label = m[1].replace('اصح', 'أصح').replace('واحسن', 'وأحسن').trim()
      const after = tail.slice((m.index ?? 0) + m[0].length).trim()
      if (/^(?:ليس [إا]سناده بذاك[^.,؛]{0,20})/.test(after)) {
        const caveat = after.match(/^(?:ليس [إا]سناده بذاك[^.,؛]{0,20})/)[0].replace('اسناده', 'إسناده').trim()
        return `قول الترمذي: حديث ${label} (${caveat})`
      }
      if (label.startsWith('أصح شيء') || label.startsWith('فيه اضطراب')) {
        return `قول الترمذي: ${label}`
      }
      return `قول الترمذي: حديث ${label}`
    }

    const fallback = tail.match(
      /هذا حديث (حسن صحيح غريب|صحيح حسن غريب|حسن صحيح|صحيح غريب|حسن غريب|ضعيف|منكر|مرسل|فيه اضطراب)/
    )
    if (fallback) {
      const label = fallback[1].trim()
      if (label.startsWith('فيه اضطراب')) return `قول الترمذي: ${label}`
      return `قول الترمذي: حديث ${label}`
    }
    return undefined
  }

  if (bookId === 'abudawud') {
    const idx = Math.max(clean.lastIndexOf('قال ابو داود'), clean.lastIndexOf('قال أبو داود'))
    if (idx === -1) return undefined
    const tail = clean.slice(idx)
    const m = tail.match(/هذا حديث (منكر|غريب إسناده جيد|غريب اسناده جيد|غريب|ضعيف|صحيح|حسن|مرسل)/)
    if (m) return `قول أبي داود: حديث ${m[1].replace('اسناده', 'إسناده').trim()}`
    return undefined
  }

  if (bookId === 'ibnmajah') {
    const m = clean.match(/هذا حديث (غريب|منكر|ضعيف|صحيح|حسن)/)
    if (m && clean.indexOf(m[0]) > clean.length * 0.65) {
      return `تعليق في السنن: حديث ${m[1].trim()}`
    }
    return undefined
  }

  return undefined
}

/**
 * Safely parse CORE_NARRATOR_ENRICHMENT and EXTRA_TUPLES from expandedNarrators.ts
 * without executing TypeScript.
 */
function loadExpandedData() {
  const src = fs.readFileSync(EXPANDED_PATH, 'utf8')
  const enrichment = {}
  const extras = []

  // Extract CORE_NARRATOR_ENRICHMENT entries
  const enrichMatch = src.match(/export const CORE_NARRATOR_ENRICHMENT[\s\S]*?=\s*\{([\s\S]*?)\n\}/)
  if (enrichMatch) {
    const body = enrichMatch[1]
    const lineRe = /^\s*([a-z0-9_]+)\s*:\s*\{([^}]+)\}/gm
    let m
    while ((m = lineRe.exec(body)) !== null) {
      const id = m[1]
      const inner = m[2]
      const termsM = inner.match(/searchTerms\s*:\s*\[([^\]]*)\]/)
      const booksM = inner.match(/bookGateways\s*:\s*\[([^\]]*)\]/)
      const searchTerms = termsM
        ? Array.from(termsM[1].matchAll(/'([^']+)'/g)).map((x) => x[1])
        : undefined
      const bookGateways = booksM
        ? Array.from(booksM[1].matchAll(/'([^']+)'/g)).map((x) => x[1])
        : undefined
      enrichment[id] = { searchTerms, bookGateways }
    }
  }

  // Extract EXTRA_TUPLES
  const tuplesMatch = src.match(/const EXTRA_TUPLES[^=]*=\s*\[([\s\S]*?)\n\]/)
  if (tuplesMatch) {
    const body = tuplesMatch[1]
    const lines = body.split('\n')
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed.startsWith('[')) continue
      try {
        const jsonLike = trimmed
          .replace(/,\s*$/, '')
          .replace(/undefined/g, 'null')
          .replace(/'/g, '"')
          .replace(/,\s*]/g, ']')
        const arr = JSON.parse(jsonLike)
        const [id, shortName, name, layer, city, era, _count, teachers, bookGateways, searchTerms] = arr
        extras.push({
          id,
          shortName,
          name,
          layer,
          city,
          era,
          deathYear: era,
          reliability:
            layer === 1
              ? 'صحابي جليل — الصحابة كلهم عدول'
                : layer === 6
                ? 'ثقة حافظ من شيوخ أئمة الحديث'
                : layer === 5
                  ? 'ثقة ثبت إمام من كبار أتباع التابعين'
                  : 'ثقة من أعلام رواة الحديث النبوي',
          bio: `${name} (${era}) — من أعلام ${
            layer === 1
              ? 'الصحابة'
              : layer === 2
                ? 'كبار التابعين'
                : layer === 3
                  ? 'أوساط التابعين'
                  : layer === 4
                    ? 'صغار التابعين'
                    : layer === 5
                      ? 'أتباع التابعين'
                      : 'شيوخ الأئمة'
          } في ${city}.`,
          teachers: Array.isArray(teachers) ? teachers.filter((t) => !t.endsWith('_dummy')) : [],
          bookGateways: Array.isArray(bookGateways) ? bookGateways : undefined,
          searchTerms: Array.isArray(searchTerms) ? searchTerms : undefined,
        })
      } catch {
        // Skip malformed comment/line
      }
    }
  }

  return { enrichment, extras }
}

/**
 * Curated disambiguation aliases (normalized Arabic) to ensure high precision
 * when matching Arabic isnads from the Nine Books.
 */
const STRICT_ALIASES = {
  // Prevent false substring matches for very short or ambiguous names
  abuhurairah: ['ابو هريره', 'ابي هريره', 'ابا هريره'],
  umar: ['عمر بن الخطاب', 'سمعت عمر', 'عن عمر رضي', 'ان عمر بن الخطاب', 'عن عمر ان'],
  ibnumar: ['ابن عمر', 'عبد الله بن عمر', 'نافع عن ابن عمر'],
  ibn_amr: ['عبد الله بن عمرو', 'ابن عمرو بن العاص', 'عن عبد الله بن عمرو'],
  ibnabbas: ['ابن عباس', 'عبد الله بن عباس'],
  ibnmasud: ['ابن مسعود', 'عبد الله بن مسعود'],
  anas: ['انس بن مالك', 'عن انس', 'سمعت انسا'],
  aisha: ['عايشه', 'ام المومنين عايشه'],
  jabir: ['جابر بن عبد الله', 'عن جابر بن عبد الله', 'عن جابر ان', 'سمعت جابرا'],
  abusaed: ['ابي سعيد الخدري', 'ابو سعيد الخدري', 'عن ابي سعيد'],
  ali: ['علي بن ابي طالب', 'عن علي رضي', 'عن علي ان', 'سمعت عليا'],
  abumusa: ['ابي موسي الاشعري', 'ابو موسي الاشعري', 'ابي موسي'],
  abubakr: ['ابو بكر الصديق', 'ابي بكر الصديق', 'عن ابي بكر رضي', 'ان ابا بكر'],
  uthman: ['عثمان بن عفان', 'عن عثمان رضي', 'ان عثمان بن عفان'],
  muawiyah: ['معاويه بن ابي سفيان', 'عن معاويه', 'سمعت معاويه'],
  sahl: ['سهل بن سعد'],
  samurah: ['سمره بن جندب', 'عن سمره'],
  jarir: ['جرير بن عبد الله', 'عن جرير'],
  hakim: ['حكيم بن حزام'],
  suhayb: ['صهيب بن سنان', 'عن صهيب'],
  tamim: ['تميم الداري', 'تميم بن اوس'],
  abumalik: ['ابي مالك الاشعري', 'ابو مالك الاشعري'],
  numan: ['النعمان بن بشير'],
  imran: ['عمران بن حصين'],
  umm_salamah: ['ام سلمه'],
  abudarda: ['ابي الدرداء', 'ابو الدرداء'],
  muadh: ['معاذ بن جبل'],
  ubadah: ['عباده بن الصامت'],
  hudhayfah: ['حذيفه بن اليمان', 'عن حذيفه'],
  bara_azib: ['البراء بن عازب', 'عن البراء'],
  abu_ayyub: ['ابي ايوب الانصاري', 'ابو ايوب الانصاري', 'عن ابي ايوب'],
  abu_dharr: ['ابي ذر الغفاري', 'ابو ذر الغفاري', 'عن ابي ذر'],
  salman: ['سلمان الفارسي', 'عن سلمان'],
  saad_waqqas: ['سعد بن ابي وقاص'],
  zubayr: ['الزبير بن العوام', 'عن الزبير بن العوام'],
  talhah: ['طلحه بن عبيد الله'],
  abdulrahman_awf: ['عبد الرحمن بن عوف'],
  zaid_thabit: ['زيد بن ثابت'],
  ubayy_kab: ['ابي بن كعب'],
  mughirah: ['المغيره بن شعبه', 'عن المغيره'],
  abu_qutadah: ['ابي قتاده', 'ابو قتاده'],
  abu_bakrah: ['ابي بكره', 'ابو بكره'],
  umm_habibah: ['ام حبيبه'],
  hafsah: ['حفصه بنت عمر', 'عن حفصه'],
  maymunah: ['ميمونه بنت الحارث', 'عن ميمونه'],
  asma_abibakr: ['اسماء بنت ابي بكر'],
  abdullah_zubayr: ['عبد الله بن الزبير', 'ابن الزبير'],
  // Tabi'un & Imams
  zuhri: ['الزهري', 'ابن شهاب', 'محمد بن مسلم بن شهاب'],
  nafi: ['عن نافع', 'نافع مولي ابن عمر'],
  qatadah: ['قتاده بن دعامه', 'عن قتاده', 'حدثنا قتاده'],
  amash: ['الاعمش', 'سليمان بن مهران'],
  malik: ['مالك بن انس', 'حدثنا مالك', 'اخبرنا مالك', 'عن مالك عن'],
  shubah: ['شعبه بن الحجاج', 'حدثنا شعبه', 'اخبرنا شعبه', 'عن شعبه'],
  sufyan_thawri: ['سفيان الثوري', 'عن الثوري', 'حدثنا الثوري'],
  sufyan_uyaynah: ['سفيان بن عيينه', 'ابن عيينه', 'حدثنا سفيان بن عيينه'],
  hisham_urwah: ['هشام بن عروه'],
  yahya_said_ansari: ['يحيي بن سعيد الانصاري'],
  yahya_qattan: ['يحيي بن سعيد القطان', 'يحيي القطان'],
  ayyub_sakhtiyani: ['ايوب السختياني', 'عن ايوب عن', 'حدثنا ايوب'],
  hasan_basri: ['الحسن البصري', 'عن الحسن قال', 'سمعت الحسن'],
  ibn_sirin: ['محمد بن سيرين', 'ابن سيرين'],
  said_musayyib: ['سعيد بن المسيب'],
  urwah: ['عروه بن الزبير', 'عن عروه'],
  abusalama: ['ابو سلمه بن عبد الرحمن', 'ابي سلمه بن عبد الرحمن', 'عن ابي سلمه'],
  abusalih: ['ابو صالح السمان', 'ابي صالح عن ابي هريره', 'عن ابي صالح'],
  al_araj: ['الاعرج عن ابي هريره', 'الاعرج'],
  salim_ibnumar: ['سالم بن عبد الله', 'عن سالم عن ابيه'],
  saed_jubayr: ['سعيد بن جبير'],
  shaabi: ['الشعبي', 'عامر الشعبي'],
  alqamah: ['علقمه بن قيس', 'علقمه بن وقاص', 'عن علقمه'],
  masruq: ['مسروق بن الاجدع', 'عن مسروق'],
  shaqiq: ['ابي وايل', 'ابو وايل', 'شقيق بن سلمه'],
  waki: ['وكيع بن الجراح', 'حدثنا وكيع', 'اخبرنا وكيع', 'عن وكيع'],
  hammad_zayd: ['حماد بن زيد'],
  layth: ['الليث بن سعد', 'حدثنا الليث', 'اخبرنا الليث', 'عن الليث'],
  ibn_wahb: ['عبد الله بن وهب', 'ابن وهب'],
  abdullah_mubarak: ['عبد الله بن المبارك', 'ابن المبارك'],
  abdurrahman_mahdi: ['عبد الرحمن بن مهدي', 'ابن مهدي'],
  qutaybah: ['قتيبه بن سعيد', 'حدثنا قتيبه', 'اخبرنا قتيبه'],
  ibn_abishaiba: ['ابو بكر بن ابي شيبه', 'ابي بكر بن ابي شيبه', 'ابن ابي شيبه'],
  ahmad: ['احمد بن حنبل', 'حدثنا احمد بن'],
  musaddad: ['حدثنا مسدد', 'مسدد بن مسرهد', 'عن مسدد'],
  bundar: ['محمد بن بشار', 'بندار'],
  yahya_tamimi: ['يحيي بن يحيي'],
  abdullah_yusuf: ['عبد الله بن يوسف'],
  ishaq_rahawayh: ['اسحاق بن ابراهيم', 'اسحاق بن راهويه'],
  humaydi: ['الحميدي'],
  ali_madini: ['علي بن عبد الله المديني', 'علي بن المديني', 'حدثنا علي بن عبد الله'],
  hannad: ['هناد بن السري', 'حدثنا هناد', 'اخبرنا هناد'],
  ibn_maeen: ['يحيي بن معين'],
  sulayman_harb: ['سليمان بن حرب'],
  ismail_abi_uways: ['اسماعيل بن ابي اويس'],
  amr_dinar: ['عمرو بن دينار'],
  mansur_mutamir: ['منصور بن المعتمر', 'عن منصور عن'],
  humayd_tawil: ['حميد الطويل', 'عن حميد عن انس'],
  abuzinad: ['ابي الزناد', 'ابو الزناد'],
  ibn_munkadir: ['محمد بن المنكدر', 'ابن المنكدر'],
  suhail_abusalih: ['سهيل بن ابي صالح', 'عن سهيل عن'],
  thabit_bunani: ['ثابت البناني', 'عن ثابت عن انس'],
  abu_hazim: ['ابي حازم', 'ابو حازم'],
  abu_qilabah: ['ابي قلابه', 'ابو قلابه'],
  ibrahim_taymi: ['محمد بن ابراهيم التيمي', 'ابراهيم التيمي'],
  abuburda: ['ابي برده', 'ابو برده'],
  abuidris: ['ابي ادريس الخولاني', 'ابو ادريس'],
}

// Weak trailing tokens that make a truncated name prefix match hundreds of unrelated people
const WEAK_TAIL_WORDS = new Set([
  'بن', 'ابن', 'بنت', 'ابو', 'ابي', 'ابا', 'ام', 'عبد', 'الله', 'عن', 'في',
  'من', 'الي', 'علي', 'رضي', 'رحمه', 'ال', 'الامام', 'ابيه', 'مولي',
])

// Generic words we should NEVER allow as standalone narrator aliases
const FORBIDDEN_SINGLE_WORDS = new Set([
  'علي', 'عمر', 'انس', 'سالم', 'مالك', 'احمد', 'سفيان', 'يحيي', 'حميد',
  'ثابت', 'ايوب', 'سعيد', 'محمد', 'ابراهيم', 'اسماعيل', 'عبد', 'الله',
  'منصور', 'سليمان', 'خالد', 'مسلم', 'داود', 'شعيب', 'عاصم', 'نافع',
  'جابر', 'حفصه', 'ميمونه', 'عايشه', 'سلمان', 'جرير', 'صهيب', 'سمره',
  'امام', 'الامام', 'ابو', 'ابي', 'ابا', 'ابن', 'بنت', 'ام', 'النبي',
  'رسول', 'الله', 'صلي', 'عليه', 'وسلم', 'حدثنا', 'اخبرنا', 'عن',
  'اسحاق', 'يعقوب', 'يوسف', 'موسي', 'عيسي', 'زيد', 'عمرو', 'بكر',
  'عثمان', 'معاويه', 'حسن', 'حسين', 'جعفر', 'عباس', 'معاذ', 'شعبه',
  'قتاده', 'وكيع', 'الليث', 'قتيبه', 'مسدد', 'هناد', 'بشار', 'بندار',
  'حماد', 'هشام', 'عروه', 'علقمه', 'مسروق', 'شقيق', 'سهيل', 'ربيعه',
  'حذيفه', 'البراء', 'المغيره', 'النعمان', 'عمران', 'الزبير', 'طلحه',
  'عباده', 'اسماء', 'وايل', 'رافع', 'عوف', 'شداد', 'معقل', 'جبير',
  'عطا', 'طاوس', 'مجاهد', 'عكرمه', 'يزيد', 'وليد', 'زياد', 'مهدي',
  'مبارك', 'وهب', 'حرب', 'معين', 'ماجه', 'البخاري', 'الترمذي', 'النسائي',
])

function isValidAlias(norm, narratorId) {
  if (!norm || norm.length < 4) return false
  const words = norm.split(' ').filter(Boolean)
  if (words.length === 0) return false
  const last = words[words.length - 1]
  const prev = words.length >= 2 ? words[words.length - 2] : ''
  // Allow full names ending in "عبد الله" (e.g. "جابر بن عبد الله", "جرير بن عبد الله")
  const endsWithAbdullah = prev === 'عبد' && last === 'الله' && words.length >= 3
  // Never allow a phrase ending in "بن", "عبد", "ابو", "ابي", etc. (or bare "الله")
  if (!endsWithAbdullah && WEAK_TAIL_WORDS.has(last)) return false
  // Disallow overly short generic 2-word fragments like "عبد الله", "عبد الرحمن", "ابو بكر" (unless explicitly in STRICT_ALIASES)
  if (words.length === 2 && !STRICT_ALIASES[narratorId]?.includes(norm)) {
    const joined = words.join(' ')
    if (/^(عبد |ابو |ابي |ابا |ام |ابن ابي )/.test(joined)) return false
  }
  if (words.length === 1 && FORBIDDEN_SINGLE_WORDS.has(norm) && !STRICT_ALIASES[narratorId]?.includes(norm)) {
    return false
  }
  return true
}

function buildAliasList(narrator) {
  const rawSet = new Set()
  if (STRICT_ALIASES[narrator.id]) {
    for (const a of STRICT_ALIASES[narrator.id]) rawSet.add(a)
  } else {
    if (Array.isArray(narrator.searchTerms)) {
      for (const t of narrator.searchTerms) rawSet.add(t)
    }
    rawSet.add(narrator.shortName)
  }

  const out = []
  for (const raw of rawSet) {
    const norm = normalizeArabic(raw)
    if (isValidAlias(norm, narrator.id)) out.push(norm)
  }

  // Only include full-name 4-word prefix when not overridden by STRICT_ALIASES and it ends on a real name
  if (!STRICT_ALIASES[narrator.id]) {
    const cleanName = normalizeArabic(
      narrator.name.replace(
        /رضي الله عنهما|رضي الله عنه|رضي الله عنها|رحمه الله|ام المومنين|الامام|صلي الله عليه وسلم|ﷺ/g,
        ''
      )
    )
    const nameWords = cleanName.split(' ').filter(Boolean)
    if (nameWords.length >= 4) {
      const p4 = nameWords.slice(0, 4).join(' ')
      if (isValidAlias(p4, narrator.id) && p4.length >= 10) out.push(p4)
    } else if (nameWords.length === 3) {
      const p3 = nameWords.join(' ')
      if (isValidAlias(p3, narrator.id) && p3.length >= 10) out.push(p3)
    }
  }

  return Array.from(new Set(out))
}

/**
 * Extracts the isnad portion of a hadith text (before the Prophet's saying/matn).
 * Preserves `ح و` multi-chain segments and caps length so we never accidentally
 * match narrator names mentioned inside long stories in the matn.
 */
function extractIsnadPrefix(normalizedText) {
  const markers = [
    ' صلي الله عليه وسلم ',
    ' رسول الله ',
    ' ان النبي ',
    ' عن النبي ',
    ' سمعت النبي ',
    ' رايت النبي ',
    ' قال رسول ',
  ]
  let cut = Math.min(normalizedText.length, 380)
  let found = false
  for (const mk of markers) {
    const idx = normalizedText.indexOf(mk)
    if (idx > 8 && idx < cut + 90) {
      cut = Math.max(cut, Math.min(idx + mk.length + 12, 420))
      // Cut right after the FIRST prophetic marker (plus a few words for Tirmidhi? No, keep tight)
      if (!found || idx < cut) {
        cut = Math.min(idx + mk.length, 420)
        found = true
      }
    }
  }
  return normalizedText.slice(0, cut)
}

/**
 * Builds a fast inverted token index: first/key Arabic word -> candidate matchers.
 * Scanning 40,800+ hadiths × ~300 narrators runs in ~1–2 seconds!
 */
function buildFastMatcher(narrators) {
  // Each phrase rule: { narratorId, layer, phrase, tokens, firstToken, length }
  const byToken = new Map()
  const allRules = []

  // Common Arabic prefixes/particles to skip as anchor keys when possible
  const STOP_KEYS = new Set(['عن', 'حدثنا', 'حدثني', 'اخبرنا', 'اخبرني', 'سمعت', 'ان', 'قال', 'ابي', 'ابو', 'ابا', 'بن', 'ابن', 'بنت', 'ام', 'عبد', 'الله'])

  for (const n of narrators) {
    if (n.id === 'prophet') continue
    const aliases = buildAliasList(n)
    for (const phrase of aliases) {
      const tokens = phrase.split(' ').filter(Boolean)
      if (tokens.length === 0) continue
      // Choose the rarest / most informative token as the inverted-index anchor
      let anchor = tokens[0]
      for (const tok of tokens) {
        if (!STOP_KEYS.has(tok) && tok.length >= 3) {
          anchor = tok
          break
        }
      }
      const rule = {
        id: n.id,
        layer: n.layer,
        phrase,
        padded: ` ${phrase} `,
        length: phrase.length,
        anchor,
      }
      allRules.push(rule)
      let bucket = byToken.get(anchor)
      if (!bucket) {
        bucket = []
        byToken.set(anchor, bucket)
      }
      bucket.push(rule)
    }
  }

  // Sort each bucket longest-phrase first so more specific names win over shorter ones
  for (const bucket of byToken.values()) {
    bucket.sort((a, b) => b.length - a.length)
  }

  return { byToken, ruleCount: allRules.length }
}

function main() {
  const t0 = Date.now()
  console.log('📖 Loading curated narrator seed taxonomy...')
  const seed = JSON.parse(fs.readFileSync(SEED_NETWORK_PATH, 'utf8'))
  const { enrichment, extras } = loadExpandedData()

  // Merge base + expanded narrators
  const narratorMap = new Map()
  for (const n of seed.narrators) {
    const enr = enrichment[n.id] ?? {}
    narratorMap.set(n.id, {
      id: n.id,
      name: n.name,
      shortName: n.shortName,
      layer: n.layer,
      era: n.era ?? '',
      deathYear: n.deathYear ?? n.era ?? '',
      city: n.city ?? '',
      reliability: n.reliability ?? '',
      bio: n.bio ?? '',
      searchTerms: enr.searchTerms ?? n.searchTerms,
      bookGateways: enr.bookGateways ?? n.bookGateways,
      seedTeachers: Array.isArray(n.teachers) ? n.teachers : [],
      seedStudents: Array.isArray(n.students) ? n.students : [],
    })
  }
  for (const ex of extras) {
    if (narratorMap.has(ex.id)) {
      const prev = narratorMap.get(ex.id)
      narratorMap.set(ex.id, {
        ...prev,
        searchTerms: ex.searchTerms ?? prev.searchTerms,
        bookGateways: ex.bookGateways ?? prev.bookGateways,
        seedTeachers: Array.from(new Set([...prev.seedTeachers, ...ex.teachers])),
      })
    } else {
      narratorMap.set(ex.id, {
        ...ex,
        seedTeachers: ex.teachers ?? [],
        seedStudents: [],
      })
    }
  }

  const narrators = Array.from(narratorMap.values())
  console.log(`👥 Seed narrators loaded: ${narrators.length}`)

  const matcher = buildFastMatcher(narrators)
  console.log(`🔎 Compiled ${matcher.ruleCount} Arabic isnad phrase rules across ${matcher.byToken.size} anchor tokens.`)

  // Counters & extracted graph state
  const realCountByNarrator = new Map()
  const bookCountsByNarrator = new Map()
  const sampleIdsByNarrator = new Map()
  const realEdgesMap = new Map() // key: `${from}->${to}` => { from, to, weight, books: Set }
  const bookGatewayEdgeMap = new Map() // key: `${from}->book:${bookId}` => { from, to, weight, bookId }

  // Also count direct Prophet occurrences
  let totalHadithsScanned = 0
  const booksMeta = []
  const hadithPool = [] // compact entries: { id, book, num, ch, text, r }
  const hadithIdByKey = new Map() // `${book}:${num}` => id
  const sampleIdsByBook = {}

  const ensureNarratorMaps = (id) => {
    if (!realCountByNarrator.has(id)) realCountByNarrator.set(id, 0)
    if (!bookCountsByNarrator.has(id)) bookCountsByNarrator.set(id, {})
    if (!sampleIdsByNarrator.has(id)) sampleIdsByNarrator.set(id, [])
  }
  for (const n of narrators) ensureNarratorMaps(n.id)

  const addOrGetHadithSample = (bookId, num, chapter, rawText, matchedIds) => {
    const key = `${bookId}:${num}`
    let existingId = hadithIdByKey.get(key)
    if (existingId !== undefined) return existingId
    const id = hadithPool.length
    hadithIdByKey.set(key, id)
    const entry = {
      i: id,
      b: bookId,
      n: num,
      c: chapter,
      t: truncateCleanly(rawText, MAX_HADITH_TEXT_CHARS),
      r: matchedIds.slice(0, 8),
    }
    const compilerRuling = extractCompilerRuling(bookId, rawText)
    if (compilerRuling) entry.g = compilerRuling
    hadithPool.push(entry)
    return id
  }

  for (const bookDef of NINE_BOOKS) {
    const filePath = path.join(RAW_DIR, bookDef.file)
    if (!fs.existsSync(filePath)) {
      console.warn(`⚠️ Missing file: ${filePath}`)
      continue
    }
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'))
    const chapterMap = new Map()
    const sections = {}
    for (const ch of raw.chapters ?? []) {
      const chTitle = cleanDisplayText(ch.arabic ?? '')
      chapterMap.set(ch.id, chTitle)
      if (ch.id > 0 && chTitle) sections[String(ch.id)] = chTitle
    }
    const allRawHadiths = raw.hadiths ?? []
    const hadiths = allRawHadiths.filter((h) => cleanDisplayText(h.arabic ?? '').length > 0)
    totalHadithsScanned += hadiths.length
    sampleIdsByBook[bookDef.id] = []

    if (LOCAL_EXPLORER_BOOK_IDS.has(bookDef.id)) {
      fs.mkdirSync(PUBLIC_EXPLORER_DIR, { recursive: true })
      const explorerPayload = {
        metadata: {
          name: raw.metadata?.arabic?.title ?? bookDef.id,
          sections,
        },
        hadiths: hadiths.map((h, i) => {
          const num = h.idInBook ?? h.id ?? i + 1
          const entry = {
            hadithnumber: num,
            text: cleanDisplayText(h.arabic ?? ''),
          }
          if (h.chapterId !== undefined && h.chapterId > 0) {
            entry.reference = { book: h.chapterId, hadith: num }
          }
          return entry
        }),
      }
      const explorerOut = path.join(PUBLIC_EXPLORER_DIR, `${bookDef.id}.json`)
      fs.writeFileSync(explorerOut, JSON.stringify(explorerPayload))
      const expMB = (fs.statSync(explorerOut).size / 1024 / 1024).toFixed(2)
      console.log(`📦 Exported explorer JSON: ${path.relative(ROOT, explorerOut)} (${expMB} MB, ${hadiths.length} hadiths)`)
    }

    // Spread book sample evenly across chapters
    const bookSampleStride = Math.max(1, Math.floor(hadiths.length / MAX_SAMPLES_PER_BOOK))
    const seenChaptersForBook = new Set()

    // Track matches inside each hadith
    for (let idx = 0; idx < hadiths.length; idx++) {
      const h = hadiths[idx]
      const arabicRaw = h.arabic ?? ''
      if (!arabicRaw || arabicRaw.length < 15) continue
      const num = h.idInBook ?? h.id ?? idx + 1
      const chapter = chapterMap.get(h.chapterId) ?? ''

      const normFull = normalizeArabic(arabicRaw)
      const isnad = extractIsnadPrefix(normFull)
      const paddedIsnad = ` ${isnad} `
      const tokens = isnad.split(' ')
      const seenTokens = new Set(tokens)

      // Collect matched narrator IDs and their FIRST character position in the isnad
      const hits = new Map() // id -> firstPos
      const claimedRanges = []

      const isOverlapping = (start, end) => {
        for (let r = 0; r < claimedRanges.length; r++) {
          const [cs, ce] = claimedRanges[r]
          if (start < ce && end > cs) return true
        }
        return false
      }

      // Gather candidate rules triggered by anchor tokens in this isnad
      const candidateRules = []
      const seenRuleIdx = new Set()
      for (const tok of seenTokens) {
        const bucket = matcher.byToken.get(tok)
        if (!bucket) continue
        for (let k = 0; k < bucket.length; k++) {
          const rule = bucket[k]
          if (!seenRuleIdx.has(rule)) {
            seenRuleIdx.add(rule)
            candidateRules.push(rule)
          }
        }
      }

      // Sort candidates longest-first so "عبد الله بن عمر" claims its span before "عمر"
      candidateRules.sort((a, b) => b.length - a.length)

      for (let k = 0; k < candidateRules.length; k++) {
        const rule = candidateRules[k]
        const pos = paddedIsnad.indexOf(rule.padded)
        if (pos === -1) continue
        const end = pos + rule.padded.length - 1
        // Avoid double-claiming overlapping spans by different narrators
        if (isOverlapping(pos + 1, end)) continue
        claimedRanges.push([pos + 1, end])
        const prevPos = hits.get(rule.id)
        if (prevPos === undefined || pos < prevPos) {
          hits.set(rule.id, pos)
        }
      }

      // Prevent Al-Humaydi's full name "الحميدي عبد الله بن الزبير" from double-counting the Companion Ibn al-Zubayr
      if (hits.has('humaydi') && hits.has('abdullah_zubayr') && paddedIsnad.includes('الحميدي عبد الله بن الزبير')) {
        hits.delete('abdullah_zubayr')
      }

      // Special disambiguation: handle generic "سفيان" inside isnad ONLY if neither Thawri nor Uyaynah matched
      if (!hits.has('sufyan_thawri') && !hits.has('sufyan_uyaynah')) {
        if (paddedIsnad.includes(' حدثنا سفيان ') || paddedIsnad.includes(' اخبرنا سفيان ')) {
          const pos = Math.max(
            paddedIsnad.indexOf(' حدثنا سفيان '),
            paddedIsnad.indexOf(' اخبرنا سفيان ')
          )
          // In Bukhari via Humaydi/Ali ibn al-Madini it's usually Ibn Uyaynah; otherwise Thawri
          const chosen = bookDef.id === 'bukhari' && (hits.has('humaydi') || hits.has('ali_madini'))
            ? 'sufyan_uyaynah'
            : 'sufyan_thawri'
          hits.set(chosen, pos)
        }
      }

      const orderedHits = Array.from(hits.entries())
        .sort((a, b) => a[1] - b[1])
        .map(([id]) => id)

      // Sample hadiths for book portal (diverse across chapters)
      const wantBookSample =
        sampleIdsByBook[bookDef.id].length < MAX_SAMPLES_PER_BOOK &&
        (idx % bookSampleStride === 0 || (!seenChaptersForBook.has(chapter) && chapter.length > 0)) &&
        arabicRaw.length >= 60 &&
        arabicRaw.length <= 1600

      if (wantBookSample) {
        seenChaptersForBook.add(chapter)
        const sid = addOrGetHadithSample(bookDef.id, num, chapter, arabicRaw, orderedHits)
        sampleIdsByBook[bookDef.id].push(sid)
      }

      if (orderedHits.length === 0) continue

      // Update real counts per narrator
      let sampleIdForThisHadith = undefined
      for (const nid of orderedHits) {
        realCountByNarrator.set(nid, (realCountByNarrator.get(nid) ?? 0) + 1)
        const bmap = bookCountsByNarrator.get(nid)
        bmap[bookDef.id] = (bmap[bookDef.id] ?? 0) + 1

        // Keep up to MAX_SAMPLES_PER_NARRATOR diverse hadiths per narrator (prefer spread across books)
        const list = sampleIdsByNarrator.get(nid)
        if (list.length < MAX_SAMPLES_PER_NARRATOR) {
          const perBookCount = bmap[bookDef.id]
          // Take early occurrences or spread evenly so a narrator has samples from multiple books
          const perBookCap = Math.max(2, Math.ceil(MAX_SAMPLES_PER_NARRATOR / 3))
          if (perBookCount <= perBookCap || idx % 17 === 0) {
            if (sampleIdForThisHadith === undefined) {
              sampleIdForThisHadith = addOrGetHadithSample(bookDef.id, num, chapter, arabicRaw, orderedHits)
            }
            if (!list.includes(sampleIdForThisHadith)) {
              list.push(sampleIdForThisHadith)
            }
          }
        }
      }

      // Connect earliest narrator in isnad directly to this Book Gateway (imam -> sheikh)
      const topSheikh = orderedHits[0]
      if (topSheikh) {
        const gKey = `${topSheikh}->${bookDef.id}`
        let g = bookGatewayEdgeMap.get(gKey)
        if (!g) {
          g = { from: topSheikh, to: `book:${bookDef.id}`, weight: 0, bookId: bookDef.id }
          bookGatewayEdgeMap.set(gKey, g)
        }
        g.weight += 1
      }

      // Extract REAL directed transmission edges (teacher -> student)
      // In an Arabic isnad, order runs from student (later layer) -> teacher (earlier layer) -> Companion (layer 1).
      // So reversing `orderedHits` gives teacher -> student!
      const reversed = [...orderedHits].reverse()
      // Connect companion (last in isnad) to Prophet ﷺ
      const companionCandidate = reversed[0]
      if (companionCandidate && narratorMap.get(companionCandidate)?.layer === 1) {
        const eKey = `prophet->${companionCandidate}`
        let edge = realEdgesMap.get(eKey)
        if (!edge) {
          edge = { from: 'prophet', to: companionCandidate, weight: 0, books: new Set() }
          realEdgesMap.set(eKey, edge)
        }
        edge.weight += 1
        edge.books.add(bookDef.id)
      }

      for (let i = 0; i < reversed.length - 1; i++) {
        const fromId = reversed[i]
        const toId = reversed[i + 1]
        if (fromId === toId) continue
        const fromL = narratorMap.get(fromId)?.layer ?? 0
        const toL = narratorMap.get(toId)?.layer ?? 0
        // Keep transmission flow oriented from older generation (lower layer) -> younger (higher layer)
        if (fromL > toL) continue
        const eKey = `${fromId}->${toId}`
        let edge = realEdgesMap.get(eKey)
        if (!edge) {
          edge = { from: fromId, to: toId, weight: 0, books: new Set() }
          realEdgesMap.set(eKey, edge)
        }
        edge.weight += 1
        edge.books.add(bookDef.id)
      }
    }

    const seedBook = seed.books.find((b) => b.id === bookDef.id) ?? {}
    booksMeta.push({
      id: bookDef.id,
      name: seedBook.name ?? raw.metadata?.arabic?.title ?? bookDef.id,
      shortName: seedBook.shortName ?? bookDef.id,
      author: seedBook.author ?? raw.metadata?.arabic?.author ?? '',
      deathYear: seedBook.deathYear ?? '',
      color: seedBook.color ?? bookDef.color,
      description: seedBook.description ?? '',
      hadithTotalApprox: hadiths.length.toLocaleString('en-US'),
      realCount: hadiths.length,
      chapterCount: (raw.chapters ?? []).length,
      sampleIds: sampleIdsByBook[bookDef.id],
    })

    console.log(
      `✅ ${bookDef.id.padEnd(9)} | ${String(hadiths.length).padStart(5)} hadiths | ${String((raw.chapters ?? []).length).padStart(2)} chapters | ${sampleIdsByBook[bookDef.id].length} book samples`
    )
  }

  // Prophet total real count = total Arabic entries scanned across all 9 books
  realCountByNarrator.set('prophet', totalHadithsScanned)
  const prophetBooks = {}
  for (const b of booksMeta) prophetBooks[b.id] = b.realCount
  bookCountsByNarrator.set('prophet', prophetBooks)
  sampleIdsByNarrator.set(
    'prophet',
    booksMeta.flatMap((b) => b.sampleIds.slice(0, 2))
  )

  // Second pass: for any narrator that got fewer than 2 samples due to strict sampling stride,
  // reuse any sampleId from bookPool? No — keep strictly real matches only!

  // Build final teacher/student adjacency from real extracted edges + seed fallback
  const teachersMap = new Map()
  const studentsMap = new Map()
  for (const n of narrators) {
    teachersMap.set(n.id, new Map()) // teacherId -> weight
    studentsMap.set(n.id, new Map()) // studentId -> weight
  }

  const finalEdges = []
  for (const edge of realEdgesMap.values()) {
    if (edge.weight < 1) continue
    finalEdges.push({
      f: edge.from,
      t: edge.to,
      w: edge.weight,
      k: 'i',
      b: Array.from(edge.books),
    })
    teachersMap.get(edge.to)?.set(edge.from, edge.weight)
    studentsMap.get(edge.from)?.set(edge.to, edge.weight)
  }

  // Add top real book gateway edges per book (so visual stays crisp and real)
  const byBook = new Map()
  for (const g of bookGatewayEdgeMap.values()) {
    const arr = byBook.get(g.bookId) ?? []
    arr.push(g)
    byBook.set(g.bookId, arr)
  }
  for (const [bookId, list] of byBook.entries()) {
    list.sort((a, b) => b.weight - a.weight)
    // Keep top 45 real gateways per book + any curated layer-6 sheikh with >=1 hit
    const kept = list.filter(
      (g, idx) => idx < 45 || (narratorMap.get(g.from)?.layer === 6 && g.weight >= 1)
    )
    for (const g of kept) {
      finalEdges.push({
        f: g.from,
        t: g.to,
        w: g.weight,
        k: 'b',
        b: [bookId],
      })
    }
  }

  // Filter final narrators: keep prophet + all narrators with real hits >= 1
  // (plus any curated core narrator so the graph never loses iconic companions)
  const coreIds = new Set(seed.narrators.map((n) => n.id))
  const activeNarrators = []
  let matchedCount = 0

  for (const n of narrators) {
    const count = realCountByNarrator.get(n.id) ?? 0
    if (count > 0) matchedCount++
    if (n.id !== 'prophet' && count === 0 && !coreIds.has(n.id)) continue

    const sortedTeachers = Array.from(teachersMap.get(n.id)?.entries() ?? [])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14)
      .map(([id]) => id)
    const sortedStudents = Array.from(studentsMap.get(n.id)?.entries() ?? [])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14)
      .map(([id]) => id)

    const mergedTeachers = sortedTeachers.length > 0 ? sortedTeachers : n.seedTeachers.slice(0, 8)
    const mergedStudents = sortedStudents.length > 0 ? sortedStudents : n.seedStudents.slice(0, 8)

    activeNarrators.push({
      id: n.id,
      name: n.name,
      shortName: n.shortName,
      layer: n.layer,
      era: n.era,
      city: n.city || undefined,
      reliability: n.reliability,
      bio: n.bio,
      narrationCount: count,
      bookCounts: bookCountsByNarrator.get(n.id) ?? {},
      teachers: mergedTeachers,
      students: mergedStudents,
      bookGateways: n.bookGateways,
      sampleIds: sampleIdsByNarrator.get(n.id) ?? [],
    })
  }

  // Sort narrators by layer then real count desc
  activeNarrators.sort((a, b) => a.layer - b.layer || b.narrationCount - a.narrationCount)

  // Print Top 12 real Companions & Top 10 Tabi'un/Imams for verification
  console.log('\n🏆 Top 12 Companions by REAL count in Nine Books:')
  for (const n of activeNarrators.filter((x) => x.layer === 1).slice(0, 12)) {
    console.log(`   - ${n.shortName.padEnd(20)} : ${n.narrationCount.toLocaleString('en-US')} hadiths`)
  }
  console.log('\n⭐ Top 10 Tabi\'un & Imams (Layers 2–6) by REAL count:')
  for (const n of activeNarrators
    .filter((x) => x.layer >= 2 && x.layer <= 6)
    .sort((a, b) => b.narrationCount - a.narrationCount)
    .slice(0, 10)) {
    console.log(`   - [L${n.layer}] ${n.shortName.padEnd(20)} : ${n.narrationCount.toLocaleString('en-US')} hadiths`)
  }

  // Keep only edges with weight >= 2 for layers 1..6 to keep file super compact & graph crisp,
  // while always preserving edges where weight >= 1 for prophet or book gateways or rare narrators
  const keptEdgeCount = new Set()
  const compactEdges = finalEdges.filter((e) => {
    if (e.k === 'b' || e.f === 'prophet') return true
    if (e.w >= 2) return true
    // Ensure small narrators keep at least 1 real edge
    if (!keptEdgeCount.has(e.t)) {
      keptEdgeCount.add(e.t)
      return true
    }
    return false
  })

  const output = {
    schemaVersion: '4.0-nine-books',
    generatedAt: new Date().toISOString(),
    source: 'دواوين الكتب التسعة المسندة (raw-hadith-data)',
    title: 'شبكة الأحاديث والرواة الكبرى — الكتب التسعة المسندة',
    description:
      'أسانيد ومرويات مستخرجة من دواوين الكتب التسعة: صحيح البخاري، صحيح مسلم، سنن أبي داود، جامع الترمذي، سنن النسائي، سنن ابن ماجه، موطأ مالك، مسند الإمام أحمد (مقتطف 1,374 حديثاً حالياً)، وسنن الدارمي — مع التمييز المنهجي بين الصحيحين والسنن والمسانيد.',
    totalHadithsScanned,
    totalNarratorsMatched: matchedCount,
    layers: seed.layers,
    themes: seed.themes,
    books: booksMeta,
    narrators: activeNarrators,
    edges: compactEdges,
    hadithPool,
  }

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true })
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(output))

  const sizeBytes = fs.statSync(OUTPUT_PATH).size
  const elapsed = ((Date.now() - t0) / 1000).toFixed(2)
  console.log(`\n✨ Generated: ${path.relative(ROOT, OUTPUT_PATH)}`)
  console.log(`   Total scanned : ${totalHadithsScanned.toLocaleString('en-US')} hadiths`)
  console.log(`   Narrators     : ${activeNarrators.length} (${matchedCount} with real matches > 0)`)
  console.log(`   Real edges    : ${compactEdges.length.toLocaleString('en-US')}`)
  console.log(`   Sample pool   : ${hadithPool.length.toLocaleString('en-US')} real hadiths`)
  console.log(`   File size     : ${(sizeBytes / 1024 / 1024).toFixed(2)} MB (raw JSON)`)
  console.log(`   Duration      : ${elapsed}s`)
}

main()
