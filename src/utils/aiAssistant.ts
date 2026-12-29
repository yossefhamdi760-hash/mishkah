import { ISNAD_HADITHS } from '../data/isnadData'
import { SURAH_INDEX } from '../data/surahIndex'
import type { AiActionLink } from '../types'
import { normalizeArabic } from './arabicNormalize'

const API_KEY_STORAGE = 'mishkah_gemini_api_key'

export function getStoredGeminiKey(): string {
  try {
    return localStorage.getItem(API_KEY_STORAGE) || ''
  } catch {
    return ''
  }
}

export function setStoredGeminiKey(key: string): void {
  try {
    const trimmed = key.trim()
    if (!trimmed) localStorage.removeItem(API_KEY_STORAGE)
    else localStorage.setItem(API_KEY_STORAGE, trimmed)
  } catch {
    // Ignore storage errors silently
  }
}

export interface AiReplyResult {
  text: string
  isDemo: boolean
  actions: AiActionLink[]
}

const SYSTEM_INSTRUCTION = `أنت «المُعين الذكي» داخل منصة «مِشكاة | Mishkah» العربية للقراءة العميقة والثقافة الإسلامية الموثّقة.
قواعدك الصارمة:
- أجب بلغة عربية فصيحة، هادئة، راقية، ومنظّمة بنقاط واضحة.
- التزم بالأمانة العلمية ولا تنسب أي حديث للنبي ﷺ إلا إذا كنت متأكداً من صحته ومصدره (البخاري ومسلم أو السنن الثابتة).
- عند شرح غريب الألفاظ أو الآيات: قدّم تحليلاً لغوياً رصيناً يبيّن الجذر الدلالي والسياق البياني ثم المعنى الإجمالي.
- عند التدبر: استخرج لطائف عملية واقعية تلامس حياة القارئ اليومية.
- عند صياغة منشور لمنصات التواصل (فيسبوك / إكس): قدّم نصاً متوازناً ومؤثراً، موثّقاً بالمصدر الصحيح، مع خاتمة هادئة دون مبالغة.
- تذكّر أن المنصة تعرض أزرار انتقال فورية للأقسام والسور والأسانيد والأذكار حين يطلب المستخدم ذلك؛ لذا رحّب بتوجيهه وأرشده للضغط على الزر الظاهر أسفل رسالتك.`

/**
 * Detects actionable navigation intents inside a natural Arabic prompt
 * so the AI assistant can provide real one-click deep links across Mishkah.
 */
export function detectNavigationActions(prompt: string): AiActionLink[] {
  const norm = normalizeArabic(prompt)
  const actions: AiActionLink[] = []
  const seen = new Set<string>()

  const push = (action: AiActionLink) => {
    if (seen.has(action.id)) return
    seen.add(action.id)
    actions.push(action)
  }

  // 1. Check specific Surah requests (e.g., «خذني لسورة الكهف», «افتح الملك», «سورة البقرة»)
  for (const s of SURAH_INDEX) {
    const bareName = normalizeArabic(s.name.replace(/^سورة\s+/, ''))
    const fullName = normalizeArabic(s.name)
    if (
      norm.includes(fullName) ||
      ((norm.includes('سوره') || norm.includes('مصحف') || norm.includes('اقرا') || norm.includes('خذني') || norm.includes('افتح')) &&
        bareName.length >= 2 &&
        new RegExp(`(^|\\s)${bareName}(\\s|$)`).test(norm))
    ) {
      push({
        id: `surah-${s.number}`,
        label: `افتح ${s.name}`,
        description: `${s.revelation} · ${s.ayahs} آية`,
        intent: { section: 'quran', surahNumber: s.number },
      })
      break
    }
  }

  // 2. Check Isnad / chain of transmission requests
  for (const h of ISNAD_HADITHS) {
    const hTitle = normalizeArabic(h.title)
    const keywordMatch =
      (h.id === 'niyyah' && (norm.includes('الاعمال') || norm.includes('بالنيات') || norm.includes('النيات'))) ||
      (h.id === 'mutawatir_lie' && (norm.includes('كذب علي') || norm.includes('متواتر'))) ||
      (h.id === 'tuhur' && (norm.includes('الطهور') || norm.includes('شطر الايمان'))) ||
      (h.id === 'nasihah' && norm.includes('النصيحه')) ||
      (h.id === 'love_brother' && (norm.includes('يحب لاخيه') || norm.includes('لا يؤمن احدكم'))) ||
      (h.id === 'islamic_pillars' && (norm.includes('بني الاسلام') || norm.includes('اركان الاسلام')))

    if (keywordMatch || norm.includes(hTitle)) {
      push({
        id: `isnad-${h.id}`,
        label: `عرض سند «${h.title}»`,
        description: `${h.ruling} · ${h.pathsCount} طرق`,
        intent: { section: 'isnad', isnadHadithId: h.id },
      })
    }
  }

  if ((norm.includes('سند') || norm.includes('اسانيد') || norm.includes('اسناد') || norm.includes('رواه') || norm.includes('شجره السند')) && !actions.some((a) => a.id.startsWith('isnad-'))) {
    push({
      id: 'section-isnad',
      label: 'افتح شجرة السند',
      description: 'شبكة الأسانيد الحية المنظمة',
      intent: { section: 'isnad' },
    })
  }

  // 3. Check Adhkar categories
  if (norm.includes('اذكار المساء') || (norm.includes('مساء') && norm.includes('ذكر'))) {
    push({ id: 'adhkar-evening', label: 'افتح أذكار المساء', description: 'أذكار موثقة مع عدّاد هادئ', intent: { section: 'adhkar', adhkarCategory: 'evening' } })
  } else if (norm.includes('اذكار الصباح') || (norm.includes('صباح') && norm.includes('ذكر'))) {
    push({ id: 'adhkar-morning', label: 'افتح أذكار الصباح', description: 'حصنك مع بداية اليوم', intent: { section: 'adhkar', adhkarCategory: 'morning' } })
  } else if (norm.includes('اذكار النوم') || (norm.includes('نوم') && norm.includes('اذكار'))) {
    push({ id: 'adhkar-sleep', label: 'افتح أذكار النوم', description: 'سكينة قبل المنام', intent: { section: 'adhkar', adhkarCategory: 'sleep' } })
  } else if (norm.includes('بعد الصلاه') || norm.includes('مسبحه') || norm.includes('تسبيح')) {
    push({
      id: 'adhkar-tasbeeh',
      label: norm.includes('مسبحه') || norm.includes('تسبيح') ? 'افتح المسبحة الإلكترونية' : 'افتح أذكار بعد الصلاة',
      intent: { section: 'adhkar', adhkarCategory: norm.includes('مسبحه') || norm.includes('تسبيح') ? 'tasbeeh' : 'after-prayer' },
    })
  } else if (norm.includes('اذكار') || norm.includes('محراب')) {
    push({ id: 'section-adhkar', label: 'افتح محراب الأذكار', intent: { section: 'adhkar' } })
  }

  // 4. Studio, Verify, Prayer, Wird, Library, Observatory
  if (norm.includes('استوديو') || norm.includes('بطاقه') || norm.includes('بطاقات') || norm.includes('تصميم')) {
    push({ id: 'section-studio', label: 'افتح استوديو البطاقات', description: 'مقاسات فيسبوك 4:5 و1:1 وستوري', intent: { section: 'studio' } })
  }
  if (norm.includes('تثبت') || norm.includes('موضوع') || norm.includes('ضعيف') || norm.includes('لا يصح') || norm.includes('منتشر')) {
    push({ id: 'section-verify', label: 'افتح مرصد التثبت', description: 'تحقق من الأحاديث المنتشرة', intent: { section: 'verify' } })
  }
  if (norm.includes('مواقيت') || norm.includes('صلاه') || norm.includes('قبله') || norm.includes('اذان')) {
    push({ id: 'section-prayer', label: 'افتح المواقيت والسنن', description: 'مسار الشمس والقبلة', intent: { section: 'prayer' } })
  }
  if (norm.includes('وردي') || norm.includes('انجازي') || norm.includes('سجل') || norm.includes('اوسمه')) {
    push({ id: 'section-wird', label: 'افتح إنجازي ووردي', description: 'سجل المداومة والأوسمة', intent: { section: 'wird' } })
  }
  if (norm.includes('مكتبه') || norm.includes('كتب') || norm.includes('خلاصات') || norm.includes('تظليلات')) {
    push({
      id: 'section-library',
      label: norm.includes('خلاصات') || norm.includes('تظليلات') ? 'افتح دفتر الخلاصات' : 'افتح المكتبة والقراءة',
      intent: { section: 'library', librarySubTab: norm.includes('خلاصات') || norm.includes('تظليلات') ? 'vault' : 'shelf' },
    })
  }
  if (norm.includes('مرصد') || norm.includes('قمري') || norm.includes('هجري') || norm.includes('تقويم') || norm.includes('ايام البيض')) {
    push({ id: 'section-home', label: 'افتح المرصد الكوني والتقويم', intent: { section: 'home' } })
  }
  if ((norm.includes('مصحف') || norm.includes('قران')) && !actions.some((a) => a.id.startsWith('surah-'))) {
    push({ id: 'section-quran', label: 'افتح المصحف الشريف', intent: { section: 'quran' } })
  }

  return actions.slice(0, 4)
}

/** Smart offline Demo Mode response generator when no API key is configured */
function generateSmartDemoReply(userPrompt: string, actions: AiActionLink[]): string {
  const lower = userPrompt.toLowerCase()
  const norm = normalizeArabic(userPrompt)
  const quotedMatch = userPrompt.match(/[«"]([\s\S]{8,260})[»"]/)
  const snippet = quotedMatch?.[1]?.trim() || ''

  // Direct navigation request response
  if (actions.length > 0 && (norm.includes('خذني') || norm.includes('افتح') || norm.includes('اريد') || norm.includes('ارني') || norm.includes('اذهب'))) {
    const primary = actions[0]
    const lines = [
      `### توجيه مباشر داخل مِشكاة`,
      `أبشر! جهّزتُ لك زر انتقال فوري إلى **${primary.label.replace(/^افتح\s+|^عرض\s+/, '')}** مباشرة أسفل هذه الرسالة.`,
    ]
    if (primary.intent.section === 'isnad' && primary.intent.isnadHadithId) {
      const h = ISNAD_HADITHS.find((x) => x.id === primary.intent.isnadHadithId)
      if (h) {
        lines.push(``, `> ${h.matn}`)
        lines.push(`- **الحكم:** ${h.ruling} (${h.sourceSummary})`)
        lines.push(`- **مسار السند:** ${h.primaryPathLabel}`)
      }
    } else if (primary.intent.section === 'quran' && primary.intent.surahNumber) {
      const s = SURAH_INDEX.find((x) => x.number === primary.intent.surahNumber)
      if (s) {
        lines.push(``, `- **معلومات السورة:** ${s.name} — ${s.revelation}، عدد آياتها **${s.ayahs}** آية.`)
        lines.push(`- يمكنك داخل المصحف تفعيل **تخصيص الخلفية** و**تلوين لفظ الجلالة أو أي كلمة للتدبر**.`)
      }
    } else if (primary.intent.section === 'adhkar') {
      lines.push(``, `- ستجد الأذكار الموثّقة مرتبة مع عدّاد هادئ وإمكانية تحويل أي ذكر لبطاقة نشر.`)
    } else if (primary.intent.section === 'studio') {
      lines.push(``, `- يدعم الاستوديو المطور مقاسات فيسبوك الطولية **4:5** والمربعة **1:1** والأفقية **16:9** والستوري **9:16** مع إطارات وخطوط عربية متعددة.`)
    }
    return lines.join('\n')
  }

  if (lower.includes('غريب') || lower.includes('معن') || lower.includes('اشرح') || lower.includes('تفسير')) {
    return [
      `### التفسير اللغوي والبياني`,
      snippet
        ? `في النص المقتبس: *«${snippet.slice(0, 140)}${snippet.length > 140 ? '...' : ''}»*`
        : `تحليل دلالي مبسّط للنص المختار:`,
      ``,
      `- **المعنى الإجمالي والمقصد:** يدعو النص إلى صفاء النية وحضور القلب قبل الحركة والعمل، إذ إن قيمة القول تُقاس بصدق منبعه واتزان أثره في الواقع.`,
      `- **اللطف البياني:** يجمع اللفظ بين الإيجاز البلاغي وقوة الإشارة؛ فكل مفردة فيه تؤدي دوراً محورياً في ترسيخ التوازن بين العلم والعمل.`,
      `- **رسالة التدبّر:** اسأل نفسك بعد القراءة: *أيّ عادة يومية صغيرة يمكن أن أُصلحها اليوم عملاً بهذا المعنى؟*`,
      ``,
      `> 💡 *هذا التحليل من «الوضع التجريبي الذكي». أضف مفتاح Gemini API من أيقونة الإعدادات بالأعلى لتفسير لغوي وبلاغي حي ومخصّص لكل لفظ وجذر.*`,
    ].join('\n')
  }

  if (lower.includes('فوائد') || lower.includes('عملية') || lower.includes('استخرج') || lower.includes('تدبر')) {
    return [
      `### تأملات وفوائد عملية لحياتنا اليومية`,
      ``,
      `1. **تصفية الباعث والنية:** توقف لحظة قبل أي خطوة أو منشور، واستحضر الغاية الأسمى من فعلك لتثبت ثمرتُه.`,
      `2. **المداومة الهادئة:** العمل القليل المتزن الدائم — في القرآن أو الصيام أو القراءة أو الذكر — أعمق أثراً في تزكية النفس من الاندفاع المؤقت.`,
      `3. **الأمانة العلمية والتثبّت:** لا تشارك خبراً أو حديثاً قبل التحقق من مصدره؛ فصون الكلمة من أعظم وجوه الصدق.`,
      ``,
      `> 💡 *للحصول على استنباطات تدبّرية دقيقة ومفصّلة من نصّك حرفياً، اربط مفتاح Gemini API من إعدادات المساعد.*`,
    ].join('\n')
  }

  if (lower.includes('منشور') || lower.includes('إكس') || lower.includes('فيسبوك') || lower.includes('صُغ') || lower.includes('فيس')) {
    const body = snippet
      ? `«${snippet.slice(0, 200)}${snippet.length > 200 ? '...' : ''}»`
      : `«ليس الصمت عجزاً عن الكلام، بل هو تربية النفس على ألا تنطق إلا بما يُضيء معنىً أو يُصلح وهماً.»`
    return [
      `### مسودة منشور موثّق (فيسبوك / إكس)`,
      ``,
      `✨ **وقفة هادئة للتدبّر**`,
      body,
      ``,
      `في زحام الكلمات المتسارعة، تبقى الكلمة الهادئة الموثّقة هي الأبقى أثراً والأقرب للقلب. احفظها لنفسك أو شاركها صدقةً طيبة.`,
      ``,
      `#مشكاة #قراءة_عميقة #تأملات_موثقة`,
      ``,
      `---`,
      `> 💡 *اضغط «افتح استوديو البطاقات» لتنسيق هذا النص في مقاس فيسبوك 4:5 أو ستوري 9:16 بخطوط وإطارات فاخرة.*`,
    ].join('\n')
  }

  return [
    `أهلاً بك في **المُعين الذكي الملاحي** بمنصة «مِشكاة».`,
    snippet
      ? `التقطتُ النص المحدد: *«${snippet.slice(0, 110)}${snippet.length > 110 ? '...' : ''}»*.`
      : `أستطيع الآن **مرافقتك والتنقل بك فعلياً** داخل المنصة إلى جانب الشرح والتدبّر والصياغة!`,
    ``,
    `جرّب أن تقول لي مثلاً:`,
    `- «خذني لسورة الكهف»`,
    `- «أريد أذكار المساء»`,
    `- «أرني سند حديث إنما الأعمال بالنيات»`,
    `- «افتح استوديو البطاقات»`,
  ].join('\n')
}

export async function askMishkahAi(
  prompt: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>
): Promise<AiReplyResult> {
  const actions = detectNavigationActions(prompt)
  const apiKey = getStoredGeminiKey()
  if (!apiKey) {
    await new Promise((r) => setTimeout(r, 380))
    return { text: generateSmartDemoReply(prompt, actions), isDemo: true, actions }
  }

  const contents = [
    ...history.slice(-6).map((msg) => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    })),
    {
      role: 'user',
      parts: [{ text: prompt }],
    },
  ]

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents,
      generationConfig: {
        temperature: 0.65,
        maxOutputTokens: 1024,
      },
    }),
  })

  if (!response.ok) {
    const errText = await response.text().catch(() => '')
    throw new Error(
      response.status === 400 || response.status === 403
        ? 'تأكد من صحة مفتاح Gemini API في الإعدادات.'
        : `تعذر الاتصال بالمساعد (${response.status}): ${errText.slice(0, 80)}`
    )
  }

  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
  }
  const replyText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim()
  if (!replyText) {
    throw new Error('لم يُعد النموذج إجابة نصية صالحة.')
  }

  return { text: replyText, isDemo: false, actions }
}
