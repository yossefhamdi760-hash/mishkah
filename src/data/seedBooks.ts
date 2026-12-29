import type { Book, BookContent, Highlight } from '../types'
import { estimateReadingMinutes, generateCoverStyle } from '../utils/covers'
import { parseMarkdownContent } from '../utils/parsers'

interface SeedSource {
  id: string
  title: string
  author: string
  subtitle: string
  category: string
  paletteId: string
  pattern: 'arch' | 'star' | 'rings'
  initialProgressBlock: number
  markdown: string
}

const SEED_SOURCES: SeedSource[] = [
  {
    id: 'seed-silence-wisdom',
    title: 'في جوهر الصمت والحكمة',
    author: 'نصوص من التراث الفلسفي',
    subtitle: 'تأملات في العزلة والبصيرة وصدق المعرفة',
    category: 'فلسفة وتأمل',
    paletteId: 'obsidian-gold',
    pattern: 'arch',
    initialProgressBlock: 4,
    markdown: `
# في جوهر الصمت والحكمة

## مدخل: صوتُ العقل حين يهدأ الضجيج

لا يبلغ الإنسانُ معنى الأشياء بزيادة الضجيج من حوله، بل حين يُرخي الستار على عَجَلةِ النهار ويُصغي إلى الصوتِ الخافت الذي يسكن أعماقَ نفسه. فالحكمةُ لا تحضر في الأسواق المزدحمة بالأحكام السريعة، وإنما تألفُ القلوبَ المتأنية التي تعرف متى تُطيل النظر ومتى تُمسك عن القول.

> ليس الصمتُ عجزاً عن الكلام، بل هو تربيةُ النفس على ألا تنطق إلا بما يُضيء معنىً أو يُصلح وهماً.

كان الأوائل يرون في الخلوةِ المتّزنةِ مدرسةً أولى للفهم؛ فالمسافةُ القصيرة التي نصنعها بيننا وبين أخبار العالم اليومية هي ذاتُها المساحةُ التي يستعيد فيها الذهنُ صفاءَه وقدرتَه على التمييز بين المهمّ والعابر.

## في أدب السؤال والدهشة

أوّلُ أبواب المعرفة سؤالٌ صادق يُلقى بلا استعلاء. فإن ظنَّ المرءُ أنه قد استوفى الجوابَ كلَّه، أغلق نافذةَ الفهمِ بيديه، وصار يدور حول يقينٍ ساكنٍ لا ينمو ولا يُثمر.

إنّ العقلَ الحيّ يتجدّد كلما اعترف بحدود ما يعرف. ومن هنا كانت الدهشةُ الصافيةُ علامةَ النضج لا علامةَ الجهل؛ فالذي لا يندهش أمام دقّة الكون وتقلّبات الروح قد اعتاد السطحَ حتى نسي أن للأشياء أعماقاً لا تُرى بنظرةٍ عاجلة.

> كلُّ حقيقةٍ عظيمةٍ تبدأ في خاطرٍ هادئٍ رفض أن يكتفيَ بالإجابة الجاهزة.

## ميزانُ الكلمة بين الحقّ والزينة

الكلامُ وعاءُ الفكر؛ فإن خفَّ الفكرُ اضطربتِ العبارةُ وكثُرت الزخارفُ لتُخفيَ فراغَ المعنى، وإن ثقلَ الفكرُ وصدقَ، خرجتِ الكلمةُ موزونَةً هادئةً كالماء النقيّ في إناءٍ شفاف.

وقد قيل في مأثور الأدب العربي إن البلاغةَ لمحةٌ دالّة؛ أي أن تضعَ المعنى في موضعه دون إسرافٍ يملّ ولا تقصيرٍ يُخلّ. فكم من جملةٍ واحدةٍ عاشت في ذاكرة القرون لأنها صدرت من تجربةٍ خالصة، وكم من مجلّداتٍ طواها النسيانُ لأنها صيغت لإبهار العيون لا لإنارة القلوب.

## خاتمة: نورٌ يسكن الداخل

حين تتعلّم أن تحرسَ هدوءك وسط اضطراب العالم، تكتشف أنّ الحكمةَ ليست كنزاً بعيداً في أقاصي الأرض، بل هي مصباحٌ صغيرٌ أُوقِد في داخلك؛ كلما أزلتَ عنه غبارَ العجلةِ والغفلة، اتّسعت دائرةُ ضوئه حتّى ترى خطوتك القادمة بوضوحٍ وسكينة.
`.trim(),
  },
  {
    id: 'seed-art-of-reading',
    title: 'أدب القراءة وبناء العقل',
    author: 'مختارات في البيان والتفكّر',
    subtitle: 'كيف نقرأ ببطء لنحيا بعمقٍ أوسع',
    category: 'أدب ومعرفة',
    paletteId: 'deep-emerald',
    pattern: 'star',
    initialProgressBlock: 0,
    markdown: `
# أدب القراءة وبناء العقل

## لماذا نقرأ ببطء؟

في زمنٍ تتسابق فيه الشاشاتُ لخطف انتباهنا في ثوانٍ معدودة، تغدو القراءةُ العميقةُ فعلاً من أفعال الحرية. أن تُمسك بكتابٍ وتمنحه ساعةً صافيةً من حضورك، يعني أن تستردّ حقَّك في التفكير الهادئ على إيقاعك الخاص.

لا يُقاس عمقُ القارئ بعدد الصفحات التي يطويها في شهر، بل بما يبقى في وجدانه بعد أن يُغلق الدفتر؛ كم فكرةً غيّرت زاوية نظره؟ وكم عبارةً تسلّلت إلى لغتهِ وتفكيرهِ دون تكلّف؟

> القراءةُ السريعةُ تمرُّ على السطور كما يمرُّ الطيرُ على الماء، أمّا القراءةُ المتأنّيةُ فتغوصُ لتعود بلؤلؤةٍ واحدةٍ تكفي لتبديل حياتك.

## الحوار الصامت مع المؤلفين

كلُّ كتابٍ عظيمٍ هو جلسةٌ مفتوحةٌ بين عقلين تفصل بينهما القرونُ والمسافات. وحين تقرأ بوعي، لا تبقى مُتلقّياً صامتاً يبتلعُ كلَّ ما يُعرض عليه، بل تصبح مُحاوراً يقظاً يوافق حين يقتنع، ويتوقّف حين يعترض، ويُقيّد في الهامش ما خطر له من أسئلة.

الهوامشُ والتظليلاتُ هي أثرُ العقل على الورق؛ فإذا عدتَ إلى كتابٍ قرأتَه قبل أعوامٍ فوجدتَ تعليقاتِك القديمة، أحسستَ كأنك تُصافح نسختَك الأولى وتقيس المسافةَ التي قطعتها في طريق النضج.

## شجرةُ المعرفة والترتيب

تُشبه القراءةُ المتفرقةُ مطراً غزيراً ينزل على أرضٍ بلا قنوات؛ يبتلُّ السطحُ ثم يزول الأثرُ سريعاً. أمّا القراءةُ المُنظّمةُ التي تبني الفكرةَ على أختها، فتُنشئ في الذهن شجرةً راسخةَ الجذور، متشابكةَ الأغصان، تُمكّنك من الربط بين الأدب والتاريخ والفلسفة دون تشتّت.

- خصّص وقتاً ثابتاً يومياً وإن كان عشرين دقيقةً خالصةً بلا مقاطعات.
- اختصر ما علّقت به في سطرين أو ثلاثة بلغتك أنت، فالكتابةُ ميزانُ الفهم.
- عُد إلى الكتب التي أحببتَها، فالكتابُ الواحدُ يتغيّر بتغيّر عمرك وتجربتك.

## ما يبقى بعد إغلاق الكتاب

قد ننسى تسلسلَ الفصول وأسماءَ الشخصيات، لكنّ الأثرَ الحقيقيَّ يظلُّ كامناً في طريقة نظرنا إلى الناس، وفي اتّساع لغتنا، وفي تلك الرقّةِ التي تكسو القلبَ كلّما اطّلع على تجربة إنسانٍ آخر.
`.trim(),
  },
  {
    id: 'seed-tranquility-time',
    title: 'رسالة في السكينة والزمن',
    author: 'دفتر التأملات المعاصرة',
    subtitle: 'عن الإيقاع الإنساني، الحضور، وجمال التفاصيل الصغيرة',
    category: 'سكينة وحضور',
    paletteId: 'burnt-amber',
    pattern: 'rings',
    initialProgressBlock: 0,
    markdown: `
# رسالة في السكينة والزمن

## وهمُ السباق الدائم

يشعر كثيرٌ منّا أنّ الأيامَ تُسرعُ أكثر من ذي قبل، والحقيقةُ أن الساعةَ لم تُغيّر دورتها منذ الأزل؛ الذي تغيّر هو ازدحامُ أذهاننا بما لم يحدث بعدُ وبما مضى وانقضى. فنحن نسكنُ اللحظةَ بأجسادنا بينما تتوزّع أرواحنا بين قلق الغد وندم الأمس.

حين نقبل أن لبعض الأشياء إيقاعها البطيء الذي لا يُستعجل، يخفُّ عن الصدر ثقلٌ عظيم. فالشجرةُ لا تَشُدُّ أغصانها لتكبرَ أسرع، والفصولُ لا تتزاحم في المجيء، ومع ذلك يُنجز كلٌّ منهما عملَه في كمالٍ مدهش.

> السكينةُ ليست خلوَّ الحياةِ من العواصف، بل هي أن تتعلّم كيف يبقى قلبُك موضعَ اتّزانٍ حين يشتدُّ الريحُ في الخارج.

## في قيمة التفاصيل المتواضعة

كثيراً ما نؤجّل الفرحَ إلى منجزٍ ضخمٍ قادم، ثم نفاجأ عند بلوغه أنّ البهجةَ زائرةٌ عابرة إن لم نُعوّد أنفسنا على إكرامها في التفاصيل اليومية الصغيرة: فنجانُ قهوةٍ يُشرب في الصباح ببطء، ضوءُ الشمس حين يتسلّل مائلاً عبر النافذة، صفحةٌ هادئةٌ قبل النوم، وكلمةٌ صادقةٌ تُقال دون انتظار مقابل.

إنّ الذوقَ الرفيعَ في العيش هو فنُّ الانتباه؛ أن ترى الجمالَ فيما يراه الآخرون مألوفاً وعابراً، وأن تصنع لنفسك رُكناً صغيراً يشبه روحك ويبعث فيها الطمأنينة.

## طقوس المساء واستعادة النفس

من أعظم ما يمنح النفسَ توازنها أن يختتم الإنسانُ نهارَه بطقسٍ لطيفٍ يقطع به صلةَ الذهن بضجيج العمل: يُخفّضُ الإضاءة، يفتحُ نصّاً أدبياً أو فلسفياً مُختاراً، ويُدوّن جملةً واحدةً مما تَعلّمه اليوم. بهذه الخطوة البسيطة ينتقل اليوم من رقمٍ منسيّ في التقويم إلى فصلٍ له طعمٌ ومعنى.

فالزمنُ ليس خصماً نطارده، بل هو الوعاءُ الكريمُ الذي ننسجُ فيه قصّتنا؛ وكلُّ ساعةٍ نعيشها بحضورٍ كاملٍ تُضاعفُ من عُمق أعمارنا وإن بدت في ظاهرها قصيرة.
`.trim(),
  },
]

export function buildSeedData(): {
  books: Book[]
  contents: BookContent[]
  highlights: Highlight[]
} {
  const now = Date.now()
  const books: Book[] = []
  const contents: BookContent[] = []
  const highlights: Highlight[] = []

  SEED_SOURCES.forEach((src, index) => {
    const parsed = parseMarkdownContent(src.markdown, src.id, src.title, src.author)
    const totalBlocks = parsed.blocks.length
    const progressIndex = Math.min(src.initialProgressBlock, Math.max(0, totalBlocks - 1))
    const progressPercent = totalBlocks > 1 ? Math.round((progressIndex / (totalBlocks - 1)) * 100) : 0

    const book: Book = {
      id: src.id,
      title: src.title,
      author: src.author,
      subtitle: src.subtitle,
      category: src.category,
      format: 'seed',
      coverStyle: generateCoverStyle(src.id, src.paletteId, src.pattern),
      totalBlocks,
      wordCount: parsed.wordCount,
      readingMinutes: estimateReadingMinutes(parsed.wordCount),
      createdAt: now - (3 - index) * 86_400_000,
      lastOpenedAt: index === 0 ? now - 25 * 60_000 : null,
      progressBlockIndex: progressIndex,
      progressPercent,
      isSeed: true,
    }

    books.push(book)
    contents.push({
      bookId: src.id,
      blocks: parsed.blocks,
      toc: parsed.toc,
    })

    // Seed two tasteful starter highlights so Vault & Studio shine immediately
    if (src.id === 'seed-silence-wisdom') {
      const quoteBlock = parsed.blocks.find((b) => b.type === 'blockquote')
      if (quoteBlock) {
        highlights.push({
          id: 'seed-hl-1',
          bookId: src.id,
          bookTitle: src.title,
          bookAuthor: src.author,
          chapterTitle: 'مدخل: صوتُ العقل حين يهدأ الضجيج',
          blockId: quoteBlock.id,
          blockIndex: quoteBlock.blockIndex,
          startOffset: 0,
          endOffset: quoteBlock.text.length,
          quote: quoteBlock.text,
          note: 'تذكير يومي قبل التسرّع في النقاشات أو إطلاق الأحكام.',
          color: 'gold',
          createdAt: now - 40 * 60_000,
          updatedAt: now - 40 * 60_000,
        })
      }
    }

    if (src.id === 'seed-art-of-reading') {
      const quoteBlock = parsed.blocks.find((b) => b.type === 'blockquote')
      if (quoteBlock) {
        highlights.push({
          id: 'seed-hl-2',
          bookId: src.id,
          bookTitle: src.title,
          bookAuthor: src.author,
          chapterTitle: 'لماذا نقرأ ببطء؟',
          blockId: quoteBlock.id,
          blockIndex: quoteBlock.blockIndex,
          startOffset: 0,
          endOffset: quoteBlock.text.length,
          quote: quoteBlock.text,
          note: 'تشبيه بليغ يلخّص الفارق بين التصفّح السطحي والقراءة العميقة.',
          color: 'emerald',
          createdAt: now - 3 * 3600_000,
          updatedAt: now - 3 * 3600_000,
        })
      }
    }

    if (src.id === 'seed-tranquility-time') {
      const quoteBlock = parsed.blocks.find((b) => b.type === 'blockquote')
      if (quoteBlock) {
        highlights.push({
          id: 'seed-hl-3',
          bookId: src.id,
          bookTitle: src.title,
          bookAuthor: src.author,
          chapterTitle: 'وهمُ السباق الدائم',
          blockId: quoteBlock.id,
          blockIndex: quoteBlock.blockIndex,
          startOffset: 0,
          endOffset: quoteBlock.text.length,
          quote: quoteBlock.text,
          note: '',
          color: 'amber',
          createdAt: now - 26 * 3600_000,
          updatedAt: now - 26 * 3600_000,
        })
      }
    }
  })

  return { books, contents, highlights }
}
