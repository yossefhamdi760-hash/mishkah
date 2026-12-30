import type { SixBookId } from '../data/hadithNetworkLoader'

export type BookCollectionScope = 'all' | 'sahihayn' | 'sunan'

export const SAHIHAYN_IDS: readonly SixBookId[] = ['bukhari', 'muslim']
export const SUNAN_IDS: readonly SixBookId[] = ['abudawud', 'tirmidhi', 'nasai', 'ibnmajah']

const SAHIHAYN_SET = new Set<SixBookId>(SAHIHAYN_IDS)

export const SUNAN_REVIEW_NOTE =
  'تنبيه منهجي: تجمع السنن الأربعة بين الصحيح والحسن والضعيف، ويُرجع في الحكم التفصيلي إلى كتب التخريج وأقوال أهل العلم.'

export const SAHIHAYN_METHOD_NOTE =
  'من الصحيحين: أخرج الإمامان البخاري ومسلم ما صحّ عندهما بالإسناد المتصل، وقد تلقتهما الأمة بالقبول.'

export const COLLECTION_SCOPE_OPTIONS: Array<{
  id: BookCollectionScope
  label: string
  shortLabel: string
  description: string
}> = [
  {
    id: 'all',
    label: 'الكتب الستة كاملة',
    shortLabel: 'الكتب الستة',
    description: 'عرض دواوين الصحيحين والسنن الأربعة مع التمييز المنهجي لكل مروية',
  },
  {
    id: 'sahihayn',
    label: 'الصحيحين فقط (البخاري ومسلم)',
    shortLabel: 'الصحيحان فقط',
    description: 'حصر العرض في الصحيحين (صحيح البخاري وصحيح مسلم)',
  },
  {
    id: 'sunan',
    label: 'السنن الأربعة',
    shortLabel: 'السنن الأربعة',
    description: 'أبو داود والترمذي والنسائي وابن ماجه (تجمع بين الصحيح والحسن والضعيف)',
  },
]

export function isSahihaynBook(bookId: SixBookId): boolean {
  return SAHIHAYN_SET.has(bookId)
}

export function isSunanBook(bookId: SixBookId): boolean {
  return !SAHIHAYN_SET.has(bookId)
}

export function matchesCollectionScope(bookId: SixBookId, scope: BookCollectionScope): boolean {
  if (scope === 'all') return true
  if (scope === 'sahihayn') return isSahihaynBook(bookId)
  return isSunanBook(bookId)
}

export function getBookGroupLabel(bookId: SixBookId): string {
  return isSahihaynBook(bookId) ? 'من الصحيحين' : 'من السنن الأربعة'
}

const TASHKEEL_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED\u0640\u200E\u200F\u202A-\u202E]/g

function stripDiacritics(raw: string): string {
  return raw
    .replace(TASHKEEL_RE, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Extracts an explicit scholarly ruling from the compiler himself inside the
 * full Arabic hadith text (primarily Imam al-Tirmidhi in Jami' al-Tirmidhi,
 * and rare explicit remarks in Sunan Abi Dawud / Sunan Ibn Majah).
 *
 * Preserves key qualifications (e.g. "ليس إسناده بذاك القائم") so nuanced
 * classical gradings are never flattened into a misleading bare label.
 */
export function extractCompilerRulingFromText(bookId: SixBookId, rawText: string): string | undefined {
  if (!rawText || isSahihaynBook(bookId)) return undefined
  const clean = stripDiacritics(rawText)

  if (bookId === 'tirmidhi') {
    const markerIdx = Math.max(
      clean.lastIndexOf('قال ابو عيسى'),
      clean.lastIndexOf('قال أبو عيسى')
    )
    if (markerIdx === -1) return undefined
    const tail = clean.slice(markerIdx)

    // Prioritize primary statement referring to the hadith itself right after "قال أبو عيسى"
    const qualifiedMatch = tail.match(
      /(?:قال [أا]بو عيسى\s+)(?:و)?هذا حديث ((?:حسن|صحيح|غريب|ضعيف|منكر|مرسل)(?:\s+(?:صحيح|حسن|غريب|ضعيف|منكر|مرسل))*\s+(?:ليس إسناده بذاك القائم|ليس اسناده بذاك القائم|فيه اضطراب|منقطع|مرسل|لا نعرفه مرفوعا|غريب لا نعرفه إلا من هذا الوجه|غريب لا نعرفه الا من هذا الوجه))/
    )
    if (qualifiedMatch) {
      return `قول الترمذي: حديث ${qualifiedMatch[1].replace('اسناده', 'إسناده').replace('الا', 'إلا').trim()}`
    }

    const directPatterns: RegExp[] = [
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
      let label = m[1].replace('اصح', 'أصح').replace('واحسن', 'وأحسن').trim()
      // Check immediately trailing "ليس إسناده بذاك..." / "فيه اضطراب" even if not caught above
      const after = tail.slice((m.index ?? 0) + m[0].length).trim()
      if (/^(?:ليس [إا]سناده بذاك[^\.,؛]{0,20})/.test(after)) {
        const caveat = after.match(/^(ليس [إا]سناده بذاك[^\.,؛]{0,20})/)![1].replace('اسناده', 'إسناده').trim()
        return `قول الترمذي: حديث ${label} (${caveat})`
      }
      if (label.startsWith('أصح شيء') || label.startsWith('فيه اضطراب')) {
        return `قول الترمذي: ${label}`
      }
      return `قول الترمذي: حديث ${label}`
    }

    // Secondary phrasing when Imam al-Tirmidhi says "وفي الباب..." then rules on the main hadith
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
    if (m) {
      return `قول أبي داود: حديث ${m[1].replace('اسناده', 'إسناده').trim()}`
    }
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

export type HadithRulingTone = 'sahih' | 'graded_good' | 'graded_neutral' | 'graded_caution' | 'review'

export interface HadithScholarlyStatus {
  tier: 'sahihayn' | 'sunan_graded' | 'sunan_ungraded'
  collectionLabel: string
  badgeLabel: string
  rulingText?: string
  tone: HadithRulingTone
  needsReviewNote: boolean
  reviewNote?: string
  /** Dark-surface colors (used inside the cosmic Isnad drawer) */
  cosmicBadge: { bg: string; fg: string; border: string }
  /** Theme-adaptive colors (used inside HadithExplorerPanel) */
  surfaceBadge: { bg: string; fg: string; border: string }
}

function resolveToneForRuling(label: string): HadithRulingTone {
  const norm = stripDiacritics(label)
  if (/ضعيف|منكر|موضوع|مضطرب|اضطراب|ليس اسناده|ليس إسناده|مرسل|منقطع/.test(norm)) {
    return 'graded_caution'
  }
  if (/صحيح/.test(norm) && !/غريب/.test(norm)) {
    return 'graded_good'
  }
  if (/حسن/.test(norm) && !/غريب/.test(norm)) {
    return 'graded_good'
  }
  if (/غريب/.test(norm)) {
    return 'graded_neutral'
  }
  return 'graded_neutral'
}

/**
 * Classifies any hadith from the Six Books according to strict scholarly ethics:
 * - Sahih al-Bukhari & Sahih Muslim: clearly badged as «من الصحيحين (صحيح)».
 * - Four Sunan WITH an explicit ruling (from API `grades` or compiler's statement):
 *   displays the attributed ruling clearly without conflating it with the Sahihayn.
 * - Four Sunan WITHOUT an explicit ruling:
 *   NEVER describes it as sahih — displays «حديث مُسند — يُراجع حكمه» with a calm scholarly note.
 */
export function classifyHadithStatus(
  bookId: SixBookId,
  text?: string,
  explicitGrade?: string
): HadithScholarlyStatus {
  if (isSahihaynBook(bookId)) {
    return {
      tier: 'sahihayn',
      collectionLabel: 'من الصحيحين',
      badgeLabel: 'من الصحيحين · صحيح',
      rulingText: 'صحيح (مخرّج في الصحيحين)',
      tone: 'sahih',
      needsReviewNote: false,
      cosmicBadge: {
        bg: 'rgba(52, 211, 153, 0.14)',
        fg: '#6EE7B7',
        border: 'rgba(52, 211, 153, 0.34)',
      },
      surfaceBadge: {
        bg: 'rgba(52, 211, 153, 0.13)',
        fg: '#34D399',
        border: 'rgba(52, 211, 153, 0.32)',
      },
    }
  }

  const trimmedExplicit = explicitGrade?.trim()
  const compilerRuling = text ? extractCompilerRulingFromText(bookId, text) : undefined
  const isBareLegacyGrade =
    Boolean(trimmedExplicit) &&
    !trimmedExplicit!.includes(':') &&
    trimmedExplicit!.length <= 16 &&
    /^(صحيح|حسن|حسن صحيح|ضعيف|موضوع)$/.test(trimmedExplicit!)

  const resolvedRuling =
    trimmedExplicit && !isBareLegacyGrade
      ? trimmedExplicit
      : compilerRuling
        ? compilerRuling
        : trimmedExplicit
          ? `حكم مرفق من المصدر: ${trimmedExplicit}`
          : undefined

  if (resolvedRuling) {
    const tone = resolveToneForRuling(resolvedRuling)
    const palette =
      tone === 'graded_caution'
        ? {
            cosmic: {
              bg: 'rgba(251, 146, 60, 0.14)',
              fg: '#FDBA74',
              border: 'rgba(251, 146, 60, 0.36)',
            },
            surface: {
              bg: 'var(--badge-warn-bg)',
              fg: 'var(--badge-warn-ink)',
              border: 'rgba(245, 158, 11, 0.35)',
            },
          }
        : tone === 'graded_good'
          ? {
              cosmic: {
                bg: 'rgba(56, 189, 248, 0.14)',
                fg: '#7DD3FC',
                border: 'rgba(56, 189, 248, 0.34)',
              },
              surface: {
                bg: 'rgba(56, 189, 248, 0.12)',
                fg: '#38BDF8',
                border: 'rgba(56, 189, 248, 0.32)',
              },
            }
          : {
              cosmic: {
                bg: 'rgba(167, 139, 250, 0.14)',
                fg: '#C4B5FD',
                border: 'rgba(167, 139, 250, 0.34)',
              },
              surface: {
                bg: 'rgba(167, 139, 250, 0.12)',
                fg: '#A78BFA',
                border: 'rgba(167, 139, 250, 0.32)',
              },
            }

    return {
      tier: 'sunan_graded',
      collectionLabel: 'من السنن الأربعة',
      badgeLabel: resolvedRuling,
      rulingText: resolvedRuling,
      tone,
      needsReviewNote: false,
      cosmicBadge: palette.cosmic,
      surfaceBadge: palette.surface,
    }
  }

  return {
    tier: 'sunan_ungraded',
    collectionLabel: 'من السنن الأربعة',
    badgeLabel: 'حديث مُسند — يُراجع حكمه',
    tone: 'review',
    needsReviewNote: true,
    reviewNote: SUNAN_REVIEW_NOTE,
    cosmicBadge: {
      bg: 'rgba(148, 163, 184, 0.14)',
      fg: '#CBD5E1',
      border: 'rgba(148, 163, 184, 0.32)',
    },
    surfaceBadge: {
      bg: 'var(--bg-sunken)',
      fg: 'var(--text-secondary)',
      border: 'var(--border-strong)',
    },
  }
}

export interface CorrectionContextPayload {
  kind: 'hadith' | 'narrator' | 'book' | 'general'
  title: string
  reference?: string
  excerpt?: string
}

export const MISHKAH_GITHUB_ISSUES_URL = 'https://github.com/yossefhamdi760-hash/mishkah/issues/new'

export function buildCorrectionIssueUrl(
  ctx: CorrectionContextPayload | null,
  category: string,
  note: string
): string {
  const titleParts = ['[تصحيح علمي]', category]
  if (ctx?.title) titleParts.push(ctx.title)
  const issueTitle = titleParts.join(' — ')
  const lines = [
    '### نوع الملاحظة',
    category,
    '',
    ...(ctx?.reference ? ['### المرجع / الموضع', ctx.reference, ''] : []),
    ...(ctx?.excerpt ? ['### النص المعروض', `> ${ctx.excerpt.slice(0, 320)}`, ''] : []),
    '### تفاصيل التصحيح المقترح والمصدر المعتمد',
    note.trim() || '(يُرجى كتابة التصحيح المقترح مع ذكر المصدر أو رابط التخريج)',
    '',
    '---',
    '_بلاغ مرسل من شبكة الأحاديث والرواة في منصة مِشكاة | Mishkah_',
  ]
  const params = new URLSearchParams({
    title: issueTitle,
    body: lines.join('\n'),
  })
  return `${MISHKAH_GITHUB_ISSUES_URL}?${params.toString()}`
}
