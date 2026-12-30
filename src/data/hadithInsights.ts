/**
 * Curated Scholarly Hadith Insights for the Mishkah Home Feed
 * -----------------------------------------------------------
 * Every insight is anchored to a verified authentic hadith ID inside
 * `src/data/hadithNetwork.json`, enabling instant deep-linking straight
 * into the glowing cosmic isnad chain.
 */

export type InsightCategory = 'الكل' | 'رقائق وتزكية' | 'أخلاق وتعامل' | 'علم وفقه' | 'عبادة وذكر'

export interface HadithInsightAuthor {
  name: string
  role: string
  initials: string
  from: string
  to: string
  verified: boolean
}

export interface HadithInsightItem {
  id: string
  /** Real curated hadith ID inside `HADITH_NETWORK.hadithsById` */
  hadithId: string
  hadithTitle: string
  hadithSnippet: string
  sourceLabel: string
  sourceColor: string
  rulingBadge: string
  category: Exclude<InsightCategory, 'الكل'>
  benefitTitle: string
  benefitBody: string
  author: HadithInsightAuthor
  publishedLabel: string
  initialLikes: number
}

const AUTHORS: Record<'editorial' | 'mansour' | 'otaibi', HadithInsightAuthor> = {
  editorial: {
    name: 'هيئة تحرير مِشكاة',
    role: 'البحث والتوثيق الحديثي',
    initials: 'م',
    from: '#D4AF37',
    to: '#8C6B18',
    verified: true,
  },
  mansour: {
    name: 'د. عبد الرحمن المنصور',
    role: 'باحث في التفسير والسنة',
    initials: 'ع',
    from: '#3BA385',
    to: '#1E5B49',
    verified: true,
  },
  otaibi: {
    name: 'أ. سارة العتيبي',
    role: 'مختصة في التخريج واللغة',
    initials: 'س',
    from: '#6D83F2',
    to: '#394899',
    verified: true,
  },
}

export const INSIGHT_CATEGORIES: InsightCategory[] = [
  'الكل',
  'رقائق وتزكية',
  'أخلاق وتعامل',
  'علم وفقه',
  'عبادة وذكر',
]

export const HADITH_INSIGHTS: HadithInsightItem[] = [
  {
    id: 'ins-niyyah',
    hadithId: 'niyyah',
    hadithTitle: 'إنما الأعمال بالنيات',
    hadithSnippet:
      '«إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ، وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى…»',
    sourceLabel: 'صحيح البخاري (1) · مسلم (1907)',
    sourceColor: '#D4AF37',
    rulingBadge: 'متفق عليه',
    category: 'رقائق وتزكية',
    benefitTitle: 'كيف تُحوّل عادات يومك العادية إلى عبادات جارية؟',
    benefitBody:
      'قال العلماء: بالنية الصالحة تنقلب المباحات إلى قربات. فنومك لتتقوّى على الفجر، وابتسامتك في بيتك لإدخال السرور، وعملك لإعفاف نفسك ونفع الناس — كلها تكتب في ميزانك متى استحضرت فيها وجه الله قبل أن تبدأها.',
    author: AUTHORS.editorial,
    publishedLabel: 'اليوم · صباحاً',
    initialLikes: 342,
  },
  {
    id: 'ins-two-words',
    hadithId: 'two_light_words',
    hadithTitle: 'كلمتان خفيفتان على اللسان',
    hadithSnippet:
      '«كَلِمَتَانِ خَفِيفَتَانِ عَلَى اللِّسَانِ، ثَقِيلَتَانِ فِي الْمِيزَانِ، حَبِيبَتَانِ إِلَى الرَّحْمَنِ: سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ»',
    sourceLabel: 'صحيح البخاري (6406، 6682، 7563) · مسلم (2694)',
    sourceColor: '#34D399',
    rulingBadge: 'متفق عليه',
    category: 'عبادة وذكر',
    benefitTitle: 'سرّ ختام صحيح البخاري بهاتين الكلمتين',
    benefitBody:
      'لأنها تجمع بين التنزيه المطلق (سبحان الله) والثناء التام (وبحمده) والتعظيم الدائم (العظيم)؛ فأراد الإمام البخاري أن يكون آخر ما يقرأه طالب العلم من كتابه ذكراً يثقل ميزانه ولا يشق على لسانه في أي حال.',
    author: AUTHORS.mansour,
    publishedLabel: 'أمس',
    initialLikes: 289,
  },
  {
    id: 'ins-guard-tongue',
    hadithId: 'guard_tongue',
    hadithTitle: 'فليقل خيراً أو ليصمت',
    hadithSnippet:
      '«مَنْ كَانَ يُؤْمِنُ بِاللَّهِ وَالْيَوْمِ الآخِرِ فَلْيَقُلْ خَيْرًا أَوْ لِيَصْمُتْ»',
    sourceLabel: 'صحيح البخاري (6018) · مسلم (47)',
    sourceColor: '#38BDF8',
    rulingBadge: 'متفق عليه',
    category: 'أخلاق وتعامل',
    benefitTitle: 'ميزان الكلمة في عصر التغريد والتعليق السريع',
    benefitBody:
      'لم يقل النبي ﷺ: "فليقل خيراً أو شراً"، بل جعل الصمت سياجاً للكلمة قبل خروجها. وقبل أن ترسل رسالة أو تعليقاً، اسأل نفسك: هل فيه نفعٌ ظاهر أم سلامةُ صمت؟ فربّ صمتٍ هادئ حفظ عليك قلبك ومروءتك.',
    author: AUTHORS.otaibi,
    publishedLabel: 'منذ يومين',
    initialLikes: 264,
  },
  {
    id: 'ins-path-knowledge',
    hadithId: 'path_knowledge',
    hadithTitle: 'من سلك طريقاً يلتمس فيه علماً',
    hadithSnippet:
      '«مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا، سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ»',
    sourceLabel: 'صحيح مسلم (2699)',
    sourceColor: '#A78BFA',
    rulingBadge: 'صحيح مسلم',
    category: 'علم وفقه',
    benefitTitle: 'ليس الطريق مجازاً للرحلة فحسب',
    benefitBody:
      'يشمل السلوك المعنوي كل وسيلةٍ توصلك إلى الفهم الصحيح: فتحُ كتابٍ موثق، أو مراجعةُ تخريج حديث، أو الاستماعُ لشرحٍ نافع. وتأمل لطف التعبير: "سهّل الله له به"، أي أن العلم الصادق نفسه يُضيء لك المسالك الملتبسة في حياتك.',
    author: AUTHORS.editorial,
    publishedLabel: 'منذ ٣ أيام',
    initialLikes: 198,
  },
  {
    id: 'ins-true-strength',
    hadithId: 'true_strength',
    hadithTitle: 'ليس الشديد بالصُّرعة',
    hadithSnippet:
      '«لَيْسَ الشَّدِيدُ بِالصُّرَعَةِ، إِنَّمَا الشَّدِيدُ الَّذِي يَمْلِكُ نَفْسَهُ عِنْدَ الْغَضَبِ»',
    sourceLabel: 'صحيح البخاري (6114) · مسلم (2609)',
    sourceColor: '#38BDF8',
    rulingBadge: 'متفق عليه',
    category: 'أخلاق وتعامل',
    benefitTitle: 'إعادة تعريف القوة الحقيقية داخل النفس',
    benefitBody:
      'قد يغلب المرء خصمه بالصوت العالي أو الرد القاسي، لكنه يكون قد انهزم أمام انفعاله أولاً. المنتصر حقاً هو من يمتلك فرامل نفسه حين تشتعل اللحظة، فيؤجل الرد حتى يعود لعقله وهدوئه ويمتلك زمام الموقف.',
    author: AUTHORS.mansour,
    publishedLabel: 'منذ ٤ أيام',
    initialLikes: 317,
  },
  {
    id: 'ins-alive-dead-dhikr',
    hadithId: 'alive_dead_dhikr',
    hadithTitle: 'مثل الذي يذكر ربه والذي لا يذكر ربه',
    hadithSnippet:
      '«مَثَلُ الَّذِي يَذْكُرُ رَبَّهُ وَالَّذِي لَا يَذْكُرُ رَبَّهُ، مَثَلُ الْحَيِّ وَالْمَيِّتِ»',
    sourceLabel: 'صحيح البخاري (6407)',
    sourceColor: '#34D399',
    rulingBadge: 'صحيح البخاري',
    category: 'عبادة وذكر',
    benefitTitle: 'حياة القلوب تُقاس بالصلة لا بالضجيج',
    benefitBody:
      'صوّر الحديث القلب الغافل بمظهرٍ ساكن ولو تحرّك الجسد طول النهار؛ لأن الروح تتنفس بالذكر كما يتنفس الجسد بالهواء. جرّب أن تجعل لنفسك أذكاراً خفية بين مهامك تبعث الدفء والسكينة في يومك كله.',
    author: AUTHORS.otaibi,
    publishedLabel: 'منذ ٥ أيام',
    initialLikes: 231,
  },
  {
    id: 'ins-best-quran',
    hadithId: 'best_quran',
    hadithTitle: 'خيركم من تعلّم القرآن وعلّمه',
    hadithSnippet:
      '«خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ»',
    sourceLabel: 'صحيح البخاري (5027)',
    sourceColor: '#D4AF37',
    rulingBadge: 'صحيح البخاري',
    category: 'علم وفقه',
    benefitTitle: 'شرف يبدأ ولو بآية واحدة تتدارسها مع أهلك',
    benefitBody:
      'لا يُشترط لتنال طرفاً من هذه الخيرية أن تكون إماماً في القراءات؛ بل يكفي أن تصحّح تلاوة سورةٍ قصيرة ثم تنقلها لأطفالك أو رفقائك برفق. من هنا قال أبو عبد الرحمن السلمي: "فذاك الذي أقعدني مقعدي هذا".',
    author: AUTHORS.mansour,
    publishedLabel: 'منذ أسبوع',
    initialLikes: 276,
  },
  {
    id: 'ins-generous-selling',
    hadithId: 'generous_selling',
    hadithTitle: 'رحم الله رجلاً سمحاً إذا باع',
    hadithSnippet:
      '«رَحِمَ اللَّهُ رَجُلًا سَمْحًا إِذَا بَاعَ، وَإِذَا اشْتَرَى، وَإِذَا اقْتَضَى»',
    sourceLabel: 'صحيح البخاري (2076)',
    sourceColor: '#FB923C',
    rulingBadge: 'صحيح البخاري',
    category: 'أخلاق وتعامل',
    benefitTitle: 'السماحة المالية مفتاح للرحمة والبركة',
    benefitBody:
      'يقرن النبي ﷺ هنا دعوةً صريحةً بالرحمة لمن يتعامل بليونة ويسر بعيداً عن المشاحنة والاستغلال في البيع والشراء والمطالبة بالحقوق. السماحة لا تُنقص المال، بل ترفع قدر صاحبها وتملأ معيشته بركةً وقبولاً.',
    author: AUTHORS.editorial,
    publishedLabel: 'منذ أسبوع',
    initialLikes: 185,
  },
  {
    id: 'ins-love-brother',
    hadithId: 'love_brother',
    hadithTitle: 'لا يؤمن أحدكم حتى يحب لأخيه',
    hadithSnippet:
      '«لَا يُؤْمِنُ أَحَدُكُمْ حَتَّى يُحِبَّ لأَخِيهِ مَا يُحِبُّ لِنَفْسِهِ»',
    sourceLabel: 'صحيح البخاري (13) · مسلم (45)',
    sourceColor: '#F472B6',
    rulingBadge: 'متفق عليه',
    category: 'رقائق وتزكية',
    benefitTitle: 'أقصر اختبار يومي لسلامة الصدر من الحسد',
    benefitBody:
      'حين ترى نعمةً على غيرك، توقّف لحظة ولاحظ حركة قلبك: هل تسرّ بها أم تضيق؟ هذا الحديث لا يكتفي بدفع الأذى عن الناس، بل يرفع السقف إلى سلامة النية ومحبة الخير للآخرين كما تطلبه تماماً لنفسك.',
    author: AUTHORS.otaibi,
    publishedLabel: 'منذ ١٠ أيام',
    initialLikes: 304,
  },
]
