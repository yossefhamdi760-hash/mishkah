/**
 * Arabic text normalization helpers for smart search, AI intent matching,
 * and Quranic word highlighting (tashkeel-insensitive & hamza-unified).
 */

const TASHKEEL_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED\u0640]/g

export function stripDiacritics(input: string): string {
  return input.replace(TASHKEEL_RE, '')
}

export function normalizeArabic(input: string): string {
  return input
    .replace(TASHKEEL_RE, '')
    .replace(/[\u0622\u0623\u0625\u0671\u0621]/g, 'ا') // آ أ إ ٱ ء -> ا
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

/**
 * Checks if `text` contains `query` after Arabic normalization.
 */
export function arabicIncludes(text: string, query: string): boolean {
  const nq = normalizeArabic(query)
  if (!nq) return true
  return normalizeArabic(text).includes(nq)
}

/**
 * Builds a regex that matches a normalized Arabic word/root inside diacritized Uthmani text.
 * Useful for highlighting occurrences of «الله» or user-chosen words inside Quran verses.
 */
export function buildArabicHighlightSegments(
  text: string,
  targets: Array<{ query: string; color: string; isAllah?: boolean }>
): Array<{ text: string; color?: string }> {
  const activeTargets = targets.filter((t) => t.isAllah || normalizeArabic(t.query).length >= 2)
  if (activeTargets.length === 0) return [{ text }]

  // Split preserving whitespace so Uthmani spacing stays pristine
  const tokens = text.split(/(\s+)/)
  const allahTarget = activeTargets.find((t) => t.isAllah)
  const customTargets = activeTargets
    .filter((t) => !t.isAllah)
    .map((t) => ({ norm: normalizeArabic(t.query), color: t.color }))
    .filter((t) => t.norm.length >= 2)

  // Normalized forms of Lafz al-Jalalah (with common attached prefixes: و، ف، ب، ل، ك، ت)
  const isAllahToken = (rawToken: string): boolean => {
    const clean = stripDiacritics(rawToken)
      .replace(/[^\p{L}]/gu, '')
      .replace(/ٱ/g, 'ا')
    if (!clean) return false
    return /^(?:[وفبلكت])?(?:ا?لله|لله|الله|الهم|اللهم)$/.test(clean)
  }

  return tokens.map((tok) => {
    if (/^\s+$/.test(tok)) return { text: tok }

    if (allahTarget && isAllahToken(tok)) {
      return { text: tok, color: allahTarget.color }
    }

    if (customTargets.length > 0) {
      const normTok = normalizeArabic(tok)
      for (const ct of customTargets) {
        if (normTok && normTok.includes(ct.norm)) {
          return { text: tok, color: ct.color }
        }
      }
    }

    return { text: tok }
  })
}
