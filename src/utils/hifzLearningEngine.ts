import type {
  AdaptiveSessionPlan,
  AdaptiveStep,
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

export interface ActiveSurahScope {
  surahNumber: number
  surahName: string
  fromAyah: number
  toAyah: number
  totalAyahs: number
  /** Optional word counts per ayahNumberInSurah so 1-word ayahs skip arrange/missing safely */
  ayahWordCounts?: Record<number, number>
}

const MAX_ADAPTIVE_STEPS = 12
const MAX_RETRY_STEPS_PER_SESSION = 14

function canUseWordMode(scope: ActiveSurahScope, ayahNum: number): boolean {
  const wc = scope.ayahWordCounts?.[ayahNum]
  return wc === undefined || wc >= 2
}

/**
 * Builds an intelligent, diverse multi-mode queue strictly scoped to the CURRENTLY
 * selected surah and ayah range — weaving together all 5 Hifz modes seamlessly.
 */
export function buildAdaptiveSessionQueue(input: {
  scope: ActiveSurahScope
  weakAyahs: HifzWeakAyahStat[]
  style: HifzLearningStyle
  weakness: HifzWeaknessType
}): AdaptiveStep[] {
  const { scope, weakAyahs, style, weakness } = input
  const safeFrom = Math.max(1, Math.min(scope.totalAyahs, scope.fromAyah))
  const safeTo = Math.max(safeFrom, Math.min(scope.totalAyahs, scope.toAyah))

  const weakMap = new Map<number, HifzWeakAyahStat>()
  for (const w of weakAyahs) {
    if (w.surahNumber === scope.surahNumber && w.ayahNumber >= safeFrom && w.ayahNumber <= safeTo) {
      weakMap.set(w.ayahNumber, w)
    }
  }

  // Pick up to 5 focused ayahs inside the selected range (weakest first, then ascending)
  const candidateAyahs: number[] = []
  for (let a = safeFrom; a <= safeTo; a++) candidateAyahs.push(a)

  const sortedByPriority = [...candidateAyahs].sort((a, b) => {
    const wa = weakMap.get(a)?.weaknessScore ?? 0
    const wb = weakMap.get(b)?.weaknessScore ?? 0
    if (wb !== wa) return wb - wa
    return a - b
  })

  const selectedAyahs = sortedByPriority
    .slice(0, Math.min(5, candidateAyahs.length))
    .sort((a, b) => a - b)

  const steps: AdaptiveStep[] = []
  const pushStep = (step: Omit<AdaptiveStep, 'id'>) => {
    if (steps.length >= MAX_ADAPTIVE_STEPS) return
    steps.push({ ...step, id: `adp-${scope.surahNumber}-${step.ayahNumber}-${step.mode}-${steps.length}` })
  }

  const stabilizeMode: HifzModeId =
    style === 'auditory' || weakness === 'linking' ? 'audio' : 'blur'

  // Round 1: Stabilize weak ayahs first, or introduce new ayahs across diverse modes
  const diverseIntroOrder: HifzModeId[] =
    style === 'auditory'
      ? ['audio', 'missing', 'blur', 'arrange', 'complete']
      : style === 'visual'
        ? ['blur', 'missing', 'audio', 'arrange', 'complete']
        : ['missing', 'arrange', 'audio', 'blur', 'complete']

  selectedAyahs.forEach((ayahNum, i) => {
    const wStat = weakMap.get(ayahNum)
    const isWeak = Boolean(wStat && (wStat.mistakes > 0 || wStat.hintsUsed > 0 || wStat.weaknessScore >= 25))
    const wordOk = canUseWordMode(scope, ayahNum)

    if (isWeak) {
      pushStep({
        ayahNumber: ayahNum,
        mode: stabilizeMode,
        reasonLabel: 'لمعالجة خطأ سابق · تثبيت',
        reasonTone: stabilizeMode === 'audio' ? 'emerald' : 'violet',
        defaultBlur: '25',
      })
      const followup: HifzModeId =
        weakness === 'ordering' && wordOk
          ? 'arrange'
          : weakness === 'mutashabihat' && wordOk
            ? 'missing'
            : 'complete'
      pushStep({
        ayahNumber: ayahNum,
        mode: followup,
        reasonLabel:
          followup === 'complete'
            ? 'لتثبيت ربط الآية'
            : followup === 'arrange'
              ? 'إتقان ترتيب الكلمات'
              : 'تمييز الكلمات المتشابهة',
        reasonTone: followup === 'complete' ? 'gold' : followup === 'arrange' ? 'sky' : 'rose',
      })
      return
    }

    // New/fresh ayah in selected surah -> mix across all 5 modes smoothly!
    let mode = diverseIntroOrder[i % diverseIntroOrder.length]
    if (!wordOk && (mode === 'missing' || mode === 'arrange')) {
      mode = i % 2 === 0 ? 'audio' : 'complete'
    }
    const labelMap: Record<HifzModeId, { label: string; tone: AdaptiveStep['reasonTone'] }> = {
      audio: { label: 'تثبيت أولي بالتكرار الصوتي', tone: 'emerald' },
      blur: { label: 'تثبيت بصري بالمصحف المموّه', tone: 'violet' },
      missing: { label: 'تقييم الكلمات المحورية', tone: 'rose' },
      arrange: { label: 'تحدي ترتيب الآية', tone: 'sky' },
      complete: { label: 'لتثبيت ربط الآية', tone: 'gold' },
    }
    pushStep({
      ayahNumber: ayahNum,
      mode,
      reasonLabel: labelMap[mode].label,
      reasonTone: labelMap[mode].tone,
      defaultBlur: '25',
    })
  })

  // Guarantee variety: make sure the session includes both a challenge mode and a stabilization mode
  // (weaving up to all 5 modes across the selected ayahs)
  const usedModes = new Set<HifzModeId>(steps.map((s) => s.mode))
  const desiredModes: HifzModeId[] = ['audio', 'blur', 'missing', 'arrange', 'complete']
  let extraCursor = 0
  for (const dm of desiredModes) {
    if (steps.length >= MAX_ADAPTIVE_STEPS) break
    if (usedModes.has(dm)) continue
    const targetAyah =
      selectedAyahs.find((a) => (dm !== 'missing' && dm !== 'arrange') || canUseWordMode(scope, a)) ??
      selectedAyahs[extraCursor % selectedAyahs.length]
    extraCursor += 1
    if (!targetAyah) continue
    if ((dm === 'missing' || dm === 'arrange') && !canUseWordMode(scope, targetAyah)) continue
    usedModes.add(dm)
    const meta: Record<HifzModeId, { label: string; tone: AdaptiveStep['reasonTone'] }> = {
      audio: { label: 'تثبيت إيقاعي بالصوت', tone: 'emerald' },
      blur: { label: 'مراجعة بصرية بالمموّه', tone: 'violet' },
      missing: { label: 'اختبار الكلمة المفقودة', tone: 'rose' },
      arrange: { label: 'إتقان ترتيب الكلمات', tone: 'sky' },
      complete: { label: 'لتثبيت ربط الآية', tone: 'gold' },
    }
    pushStep({
      ayahNumber: targetAyah,
      mode: dm,
      reasonLabel: meta[dm].label,
      reasonTone: meta[dm].tone,
      defaultBlur: dm === 'blur' ? '50' : undefined,
    })
  }

  return steps
}

/**
 * Dynamically adapts the remaining in-session queue based on immediate performance:
 * - Mistake or hint -> insert stabilization step (audio/blur) + harder re-test on the same ayah.
 * - Fast mastery -> upgrade or append a higher challenge (complete / arrange) to lock retention.
 */
export function adaptQueueAfterStep(params: {
  queue: AdaptiveStep[]
  currentIndex: number
  currentStep: AdaptiveStep
  correct: boolean
  hintsUsed: number
  responseMs: number
  surahNumber: number
  retriedAyahs: Set<number>
  canUseWordModeForAyah: boolean
}): { nextQueue: AdaptiveStep[]; injectedLabel?: string } {
  const {
    queue,
    currentIndex,
    currentStep,
    correct,
    hintsUsed,
    responseMs,
    surahNumber,
    retriedAyahs,
    canUseWordModeForAyah,
  } = params

  const isQuizStep =
    currentStep.mode === 'missing' ||
    currentStep.mode === 'arrange' ||
    currentStep.mode === 'complete'

  if (!isQuizStep) return { nextQueue: queue }

  const before = queue.slice(0, currentIndex + 1)
  const after = queue.slice(currentIndex + 1)

  // Case 1: Mistake or hint used -> insert stabilization + re-test (at most once per ayah!)
  if ((!correct || hintsUsed > 0) && !retriedAyahs.has(currentStep.ayahNumber) && queue.length < MAX_RETRY_STEPS_PER_SESSION - 1) {
    retriedAyahs.add(currentStep.ayahNumber)
    const stabilizeMode: HifzModeId = currentStep.mode === 'complete' ? 'audio' : 'blur'
    const retestMode: HifzModeId =
      currentStep.mode === 'missing' && canUseWordModeForAyah
        ? 'arrange'
        : currentStep.mode === 'arrange'
          ? 'complete'
          : currentStep.mode

    const stabStep: AdaptiveStep = {
      id: `rt-stab-${surahNumber}-${currentStep.ayahNumber}-${Date.now()}`,
      ayahNumber: currentStep.ayahNumber,
      mode: stabilizeMode,
      reasonLabel: stabilizeMode === 'audio' ? 'لمعالجة الخطأ · تثبيت صوتي' : 'لمعالجة الخطأ · تمويه خفيف',
      reasonTone: stabilizeMode === 'audio' ? 'emerald' : 'violet',
      defaultBlur: '25',
      isRetry: true,
    }
    const retestStep: AdaptiveStep = {
      id: `rt-test-${surahNumber}-${currentStep.ayahNumber}-${Date.now() + 1}`,
      ayahNumber: currentStep.ayahNumber,
      mode: retestMode,
      reasonLabel: 'إعادة اختبار بعد التثبيت',
      reasonTone: 'rose',
      isRetry: true,
    }
    return {
      nextQueue: [...before, stabStep, retestStep, ...after],
      injectedLabel: 'أُضيف تمرين تثبيت ثم إعادة اختبار لهذه الآية',
    }
  }

  // Case 2: Fast, hint-free mastery -> upgrade/add a linking challenge if not already queued
  const fastMastery = correct && hintsUsed === 0 && responseMs <= 7500
  if (
    fastMastery &&
    currentStep.mode !== 'complete' &&
    !after.some((s) => s.ayahNumber === currentStep.ayahNumber && (s.mode === 'complete' || s.mode === 'arrange')) &&
    queue.length < MAX_RETRY_STEPS_PER_SESSION
  ) {
    const upgradeMode: HifzModeId =
      currentStep.mode === 'missing' && canUseWordModeForAyah ? 'arrange' : 'complete'
    const upgradeStep: AdaptiveStep = {
      id: `up-${surahNumber}-${currentStep.ayahNumber}-${Date.now()}`,
      ayahNumber: currentStep.ayahNumber,
      mode: upgradeMode,
      reasonLabel: upgradeMode === 'complete' ? 'تحدي إتقان · ربط الآية' : 'تحدي إتقان · ترتيب الآية',
      reasonTone: upgradeMode === 'complete' ? 'gold' : 'sky',
    }
    return {
      nextQueue: [...before, upgradeStep, ...after],
      injectedLabel: 'تقدّم سريع! أُضيف تحدي إتقان أعلى لهذه الآية',
    }
  }

  return { nextQueue: queue }
}

export function computeLearningProfile(input: {
  progressList: HifzModeProgress[]
  weakAyahs: HifzWeakAyahStat[]
  events: HifzTelemetryEvent[]
  /** Strictly locks the adaptive plan to the CURRENTLY selected surah and ayah range */
  activeScope?: ActiveSurahScope
  fallbackSurah?: { surahNumber: number; surahName: string; totalAyahs: number }
}): HifzLearningProfile {
  const { progressList, weakAyahs, events, activeScope, fallbackSurah } = input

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

  // Strictly filter top weak ayahs to the ACTIVE SURAH when provided (never leak old surahs into current session!)
  const scopedWeakAyahs = activeScope
    ? weakAyahs.filter(
        (w) =>
          w.surahNumber === activeScope.surahNumber &&
          w.ayahNumber >= activeScope.fromAyah &&
          w.ayahNumber <= activeScope.toAyah
      )
    : weakAyahs

  const topWeakAyahs = scopedWeakAyahs
    .filter((w) => w.weaknessScore >= 20 || w.mistakes > 0 || w.hintsUsed > 0)
    .sort((a, b) => b.weaknessScore - a.weaknessScore || b.mistakes - a.mistakes)
    .slice(0, 5)

  const rec = chooseRecommendedMode(weakness, style, progressList)
  const tip = buildPersonalizedTip(style, weakness)

  // Build diverse multi-mode adaptive plan ALWAYS locked to the currently selected surah & range
  let adaptivePlan: AdaptiveSessionPlan | null = null
  const targetScope: ActiveSurahScope | null = activeScope
    ? activeScope
    : fallbackSurah
      ? {
          surahNumber: fallbackSurah.surahNumber,
          surahName: fallbackSurah.surahName,
          fromAyah: 1,
          toAyah: Math.min(fallbackSurah.totalAyahs, 5),
          totalAyahs: fallbackSurah.totalAyahs,
        }
      : null

  if (targetScope) {
    const initialSteps = buildAdaptiveSessionQueue({
      scope: targetScope,
      weakAyahs: scopedWeakAyahs,
      style,
      weakness,
    })
    const weakNums = topWeakAyahs.map((w) => w.ayahNumber).sort((a, b) => a - b)
    adaptivePlan = {
      surahNumber: targetScope.surahNumber,
      surahName: targetScope.surahName,
      fromAyah: targetScope.fromAyah,
      toAyah: targetScope.toAyah,
      mode: initialSteps[0]?.mode ?? rec.mode,
      secondaryMode: rec.secondary,
      reason:
        weakNums.length > 0
          ? `تركّز على الآيات الأضعف في ${targetScope.surahName} وتتنقّل بذكاء بين الأوضاع الخمسة.`
          : `جلسة متنوّعة بين الأوضاع الخمسة لاكتشاف وتثبيت ${targetScope.surahName} وبناء ملفك الذكي.`,
      weakAyahNumbers: weakNums,
      initialSteps,
      isMultiMode: true,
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
