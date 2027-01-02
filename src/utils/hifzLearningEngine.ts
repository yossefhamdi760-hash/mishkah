import type {
  AdaptiveSessionPlan,
  HifzLearningProfile,
  HifzLearningStyle,
  HifzModeId,
  HifzModeProgress,
  HifzTelemetryEvent,
  HifzWeakAyahStat,
  HifzWeaknessType,
} from '../types'

/**
 * Pure, offline-capable Learning Profile & Adaptive Session Engine.
 * Zero DOM/IndexedDB dependencies so it can be unit-tested directly in Node.js.
 */

const MIN_SESSIONS_FOR_PROFILE = 2
const MIN_ATTEMPTS_FOR_PROFILE = 5

const STYLE_META: Record<
  HifzLearningStyle,
  { label: string; description: string }
> = {
  visual: {
    label: 'بصري',
    description: 'تتذكّر مواضع الكلمات والسطور بسرعة عالية عبر المصحف المموّه والكلمة المفقودة.',
  },
  auditory: {
    label: 'سمعي',
    description: 'يثبت حفظك بقوة عبر الاستماع والتكرار الإيقاعي والربط الصوتي بين الآيات.',
  },
  kinesthetic: {
    label: 'تفاعلي / تركيبي',
    description: 'تتألق عند التفاعل المباشر مع تركيب الكلمات وبناء تسلسل الآيات بيديك.',
  },
  balanced: {
    label: 'متوازن',
    description: 'أداؤك متناغم عبر الأساليب البصرية والسمعية والتفاعلية — وهذه ميزة نادرة للحفظ المتين.',
  },
}

const WEAKNESS_META: Record<
  HifzWeaknessType,
  { label: string; summary: string }
> = {
  linking: {
    label: 'ربط الآية بالتي تليها',
    summary: 'أغلب الأخطاء تظهر عند الانتقال من نهاية آية إلى بداية الآية التالية.',
  },
  ordering: {
    label: 'ترتيب الكلمات داخل الآية',
    summary: 'تحتاج الآيات إلى تثبيت تسلسل ألفاظها وعباراتها الداخلية بدقة أكبر.',
  },
  mutashabihat: {
    label: 'الكلمات المتشابهة',
    summary: 'قد تختلط عليك بعض الكلمات المحورية أو الفواصل القرآنية المتشابهة.',
  },
  none: {
    label: 'حفظ مستقر ومتوازن',
    summary: 'لم نرصد نقطة ضعف بارزة حتى الآن — استمر بالمراجعة المتباعدة للحفاظ على الإتقان.',
  },
}

function clamp100(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)))
}

function computeStyleScore(
  events: HifzTelemetryEvent[],
  progressRows: HifzModeProgress[],
  modes: HifzModeId[]
): number {
  const modeSet = new Set<HifzModeId>(modes)
  const relevantEvents = events.filter((e) => modeSet.has(e.mode))
  const relevantProgress = progressRows.filter((p) => modeSet.has(p.mode))

  if (relevantEvents.length === 0 && relevantProgress.length === 0) {
    return 0
  }

  // Base accuracy from telemetry events when available, else from saved session progress
  let accuracy = 0
  if (relevantEvents.length > 0) {
    const correctCount = relevantEvents.filter((e) => e.correct).length
    accuracy = (correctCount / relevantEvents.length) * 100
  } else {
    const totalAttempts = relevantProgress.reduce((s, r) => s + r.totalAttempts, 0)
    const totalCorrect = relevantProgress.reduce((s, r) => s + r.totalCorrect, 0)
    accuracy = totalAttempts > 0 ? (totalCorrect / totalAttempts) * 100 : 0
  }

  // Speed & hint independence bonuses (only meaningful for interactive quiz events)
  let speedScore = 70
  let independenceScore = 80
  if (relevantEvents.length > 0) {
    const avgMs =
      relevantEvents.reduce((s, e) => s + Math.max(400, Math.min(30_000, e.responseMs)), 0) /
      relevantEvents.length
    // <= 3.5s -> 100, >= 18s -> 25
    speedScore = clamp100(100 - ((avgMs - 3500) / 14500) * 75)

    const avgHints =
      relevantEvents.reduce((s, e) => s + Math.max(0, e.hintsUsed), 0) / relevantEvents.length
    independenceScore = clamp100(100 - avgHints * 45)
  }

  // Slight engagement bonus for auditory mode when user completes repeat loops
  const sessionsCount = relevantProgress.reduce((s, r) => s + r.sessionsCompleted, 0)
  const weighted = accuracy * 0.62 + speedScore * 0.18 + independenceScore * 0.2
  const engagementBonus = modes.includes('audio') ? Math.min(12, sessionsCount * 3) : 0
  return clamp100(weighted + engagementBonus)
}

function buildPersonalizedTip(
  style: HifzLearningStyle,
  weakness: HifzWeaknessType
): string {
  if (weakness === 'linking') {
    if (style === 'auditory') {
      return 'استمع إلى آخر كلمتين من الآية مع بداية التالية 3 مرات متتالية لترسيخ الوصل الصوتي.'
    }
    if (style === 'visual') {
      return 'افتح المصحف المموّه بنمط «أول كلمة فقط» وركّز على ربط كل آية بأول كلمة من الآية التي تليها.'
    }
    return 'ابدأ بجولة سريعة في «أكمل الآية» ثم اتبعها بجولة «ربط المقطع كاملاً» بالصوت لتثبيت الانتقال.'
  }

  if (weakness === 'ordering') {
    if (style === 'visual') {
      return 'تصوّر مكان كل كلمة في سطرها داخل المصحف المموّه ثم ارجع لتمرين «رتّب الآية» دون تلميح.'
    }
    if (style === 'auditory') {
      return 'اقرأ الآية بصوت مسموع بإيقاع هادئ ثم أعد ترتيب بطاقاتها لتطابق النغم القرآني.'
    }
    return 'قسّم الآية إلى مقاطع من 3 كلمات في وضع «رتّب الآية» وكررها مرتين حتى تختفي الحاجة للتلميح.'
  }

  if (weakness === 'mutashabihat') {
    if (style === 'visual') {
      return 'ميّز الكلمة المحورية بصرياً في وضع «المصحف المموّه» وتأمل الفاصلة القرآنية في نهاية كل آية.'
    }
    return 'ركّز في وضع «الكلمة المفقودة» على قراءة الجملة قبل الفراغ وبعده لتثبيت اللفظ الدقيق ومنع التداخل.'
  }

  if (style === 'auditory') {
    return 'حفظك متوازن ورائع! خصّص دقيقتين يومياً للاستماع المتصل للأجزاء الأقدم للمراجعة المتباعدة.'
  }
  return 'أداء ممتاز ومتماسك! جرّب رفع التحدي إلى «إخفاء كامل» في المصحف المموّه لتثبيت الإتقان.'
}

function chooseRecommendedMode(
  weakness: HifzWeaknessType,
  style: HifzLearningStyle,
  progressList: HifzModeProgress[]
): { mode: HifzModeId; secondary?: HifzModeId; reason: string } {
  if (weakness === 'linking') {
    return {
      mode: 'complete',
      secondary: 'audio',
      reason: 'تعالج ضعف ربط الآيات مباشرة ثم تثبّته بالتكرار الصوتي.',
    }
  }
  if (weakness === 'ordering') {
    return {
      mode: 'arrange',
      secondary: style === 'visual' ? 'blur' : 'audio',
      reason: 'تركّز على إعادة بناء ترتيب الكلمات والمقاطع داخل الآية.',
    }
  }
  if (weakness === 'mutashabihat') {
    return {
      mode: 'missing',
      secondary: 'blur',
      reason: 'تدقّق التركيز على الكلمات المحورية وتمنع خلط المتشابهات.',
    }
  }

  // No prominent weakness -> play user's strongest style or least-practiced mode for variety
  const counts: Record<HifzModeId, number> = {
    complete: 0,
    arrange: 0,
    missing: 0,
    blur: 0,
    audio: 0,
  }
  for (const row of progressList) {
    counts[row.mode] = (counts[row.mode] ?? 0) + row.sessionsCompleted
  }
  if (style === 'visual' && counts.blur <= 2) {
    return { mode: 'blur', reason: 'يناسب أسلوبك البصري لترسيخ صورة الآيات في ذهنك.' }
  }
  if (style === 'auditory' && counts.audio <= 2) {
    return { mode: 'audio', reason: 'يعزّز أسلوبك السمعي ويحافظ على ثبات التلاوة.' }
  }
  const leastMode = (Object.entries(counts).sort((a, b) => a[1] - b[1])[0]?.[0] ?? 'blur') as HifzModeId
  return { mode: leastMode, reason: 'تنويع ذكي لتقوية جميع مهارات الحفظ بالتساوي.' }
}

export function computeLearningProfile(input: {
  progressList: HifzModeProgress[]
  weakAyahs: HifzWeakAyahStat[]
  events: HifzTelemetryEvent[]
  fallbackSurah?: { surahNumber: number; surahName: string; totalAyahs: number }
}): HifzLearningProfile {
  const { progressList, weakAyahs, events, fallbackSurah } = input

  const totalSessions = progressList.reduce((s, r) => s + r.sessionsCompleted, 0)
  const totalAttempts = events.length || progressList.reduce((s, r) => s + r.totalAttempts, 0)
  const ready =
    totalSessions >= MIN_SESSIONS_FOR_PROFILE || totalAttempts >= MIN_ATTEMPTS_FOR_PROFILE
  const sessionsNeeded = Math.max(0, MIN_SESSIONS_FOR_PROFILE - totalSessions)

  // Compute style scores (0-100)
  const visual = computeStyleScore(events, progressList, ['blur', 'missing'])
  const auditory = computeStyleScore(events, progressList, ['audio'])
  const kinesthetic = computeStyleScore(events, progressList, ['arrange', 'complete'])

  const styleEntries: Array<{ id: HifzLearningStyle; score: number }> = (
    [
      { id: 'visual', score: visual },
      { id: 'auditory', score: auditory },
      { id: 'kinesthetic', score: kinesthetic },
    ] satisfies Array<{ id: HifzLearningStyle; score: number }>
  ).sort((a, b) => b.score - a.score)

  let style: HifzLearningStyle = 'balanced'
  const activeStyles = styleEntries.filter((s) => s.score > 0)
  if (activeStyles.length >= 1) {
    const top = styleEntries[0]
    const second = styleEntries[1]
    if (top.score >= 45 && top.score - second.score >= 7) {
      style = top.id
    } else if (activeStyles.length === 1 && top.score >= 55) {
      style = top.id
    } else {
      style = 'balanced'
    }
  }

  // Detect precise weakness type from weighted errors & hints
  const weightByWeakness: Record<'linking' | 'ordering' | 'mutashabihat', number> = {
    linking: 0,
    ordering: 0,
    mutashabihat: 0,
  }

  for (const ev of events) {
    if (ev.correct && ev.hintsUsed === 0) continue
    const penalty = (ev.correct ? 0 : 1.0) + ev.hintsUsed * 0.65
    if (ev.mode === 'complete') weightByWeakness.linking += penalty
    else if (ev.mode === 'arrange') weightByWeakness.ordering += penalty
    else if (ev.mode === 'missing') weightByWeakness.mutashabihat += penalty
  }

  // Also include aggregate weak ayah mode counts in case events rotated out
  if (events.length === 0) {
    for (const wa of weakAyahs) {
      weightByWeakness.linking += wa.errorByMode.complete ?? 0
      weightByWeakness.ordering += wa.errorByMode.arrange ?? 0
      weightByWeakness.mutashabihat += wa.errorByMode.missing ?? 0
    }
  }

  let weakness: HifzWeaknessType = 'none'
  const sortedWeakness = (
    Object.entries(weightByWeakness) as Array<['linking' | 'ordering' | 'mutashabihat', number]>
  ).sort((a, b) => b[1] - a[1])

  if (sortedWeakness[0][1] >= 1) {
    weakness = sortedWeakness[0][0]
  }

  const topWeakAyahs = weakAyahs
    .filter((w) => w.weaknessScore >= 20 || w.mistakes > 0 || w.hintsUsed > 0)
    .sort((a, b) => b.weaknessScore - a.weaknessScore || b.mistakes - a.mistakes)
    .slice(0, 5)

  const rec = chooseRecommendedMode(weakness, style, progressList)
  const tip = buildPersonalizedTip(style, weakness)

  // Build focused adaptive drill plan around the weakest ayah(s)
  let adaptivePlan: AdaptiveSessionPlan | null = null
  if (topWeakAyahs.length > 0) {
    const anchor = topWeakAyahs[0]
    const sameSurahWeak = topWeakAyahs
      .filter((w) => w.surahNumber === anchor.surahNumber)
      .map((w) => w.ayahNumber)
      .sort((a, b) => a - b)

    const minNum = sameSurahWeak[0]
    const maxNum = sameSurahWeak[sameSurahWeak.length - 1]
    // Keep session focused & short (at most 5 consecutive ayahs around the weakest spot)
    const fromAyah = Math.max(1, minNum)
    const toAyah = Math.min(fromAyah + 4, Math.max(maxNum, fromAyah + 2))

    adaptivePlan = {
      surahNumber: anchor.surahNumber,
      surahName: anchor.surahName,
      fromAyah,
      toAyah,
      mode: rec.mode,
      secondaryMode: rec.secondary,
      reason: rec.reason,
      weakAyahNumbers: sameSurahWeak,
    }
  } else if (fallbackSurah) {
    adaptivePlan = {
      surahNumber: fallbackSurah.surahNumber,
      surahName: fallbackSurah.surahName,
      fromAyah: 1,
      toAyah: Math.min(fallbackSurah.totalAyahs, 5),
      mode: rec.mode,
      secondaryMode: rec.secondary,
      reason: rec.reason,
      weakAyahNumbers: [],
    }
  }

  return {
    ready,
    totalSessions,
    totalAttempts,
    sessionsNeeded,
    style,
    styleLabel: STYLE_META[style].label,
    styleDescription: STYLE_META[style].description,
    styleScores: { visual, auditory, kinesthetic },
    weakness,
    weaknessLabel: WEAKNESS_META[weakness].label,
    weaknessSummary: WEAKNESS_META[weakness].summary,
    personalizedTip: tip,
    recommendedMode: rec.mode,
    recommendedModeReason: rec.reason,
    topWeakAyahs,
    adaptivePlan,
  }
}
