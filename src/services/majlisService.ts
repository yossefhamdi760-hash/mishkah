/**
 * Majlis (Posts & Verified Profiles) Service Layer
 * ------------------------------------------------
 * Architected as a drop-in adapter for Supabase (`posts`, `profiles`, `auth`).
 * Currently serves curated editorial seed data locally with zero backend dependency.
 *
 * Future Supabase schema mapping:
 * - public.majlis_profiles (id uuid, handle text, display_name text, bio text, specialty text, role text, verified boolean, avatar_color text)
 * - public.majlis_posts (id uuid, author_id uuid references majlis_profiles, category text, title text, body text, reference text, tags text[], created_at timestamptz, likes_count int)
 */

export type MajlisUserRole = 'guest' | 'member' | 'verified_scholar' | 'admin'

export type MajlisCategory = 'الكل' | 'تدبّر قرآني' | 'لطائف حديثية' | 'فوائد سلفية' | 'لغة وبلاغة' | 'رقائق وعمل'

export interface MajlisProfile {
  id: string
  handle: string
  displayName: string
  title: string
  bio: string
  specialty: string
  role: MajlisUserRole
  verified: boolean
  avatarInitials: string
  avatarFrom: string
  avatarTo: string
  joinedLabel: string
  postsCount: number
  followersLabel: string
}

export interface MajlisPost {
  id: string
  authorId: string
  category: Exclude<MajlisCategory, 'الكل'>
  title: string
  body: string
  reference: string
  tags: string[]
  createdAtLabel: string
  readingMinutes: number
  likesCount: number
}

export interface MajlisSession {
  userId: string | null
  displayName: string
  role: MajlisUserRole
  verified: boolean
}

export function canUserPublish(session: MajlisSession): boolean {
  return session.verified && (session.role === 'verified_scholar' || session.role === 'admin')
}

export function getCurrentMajlisSession(): MajlisSession {
  // When Supabase Auth is connected, read user + role from profile table here
  return {
    userId: null,
    displayName: 'زائر مِشكاة',
    role: 'guest',
    verified: false,
  }
}

export const MAJLIS_CATEGORIES: MajlisCategory[] = [
  'الكل',
  'تدبّر قرآني',
  'لطائف حديثية',
  'فوائد سلفية',
  'لغة وبلاغة',
  'رقائق وعمل',
]

export const MAJLIS_SEED_PROFILES: MajlisProfile[] = [
  {
    id: 'mishkah-editorial',
    handle: '@mishkah_desk',
    displayName: 'هيئة تحرير مِشكاة',
    title: 'المنصة العلمية والتدبّرية',
    bio: 'فريق بحثي يُعنى بانتقاء الفوائد الموثّقة من القرآن الكريم والسنة الصحيحة وكتب التراث المحقّقة، بعرض هادئ ومُختصر يناسب القراءة اليومية.',
    specialty: 'الحديث والتدبّر والتوثيق',
    role: 'admin',
    verified: true,
    avatarInitials: 'م',
    avatarFrom: '#D4AF37',
    avatarTo: '#8C6B18',
    joinedLabel: 'منذ ١٤٤٦ هـ',
    postsCount: 3,
    followersLabel: '٤.٨ ألف',
  },
  {
    id: 'tafsir-corner',
    handle: '@tadabbur_notes',
    displayName: 'د. عبد الرحمن المنصور',
    title: 'باحث في التفسير وعلوم القرآن',
    bio: 'وقَفات موجزة مع لطائف التعبير القرآني وأسرار النظم، وتنزيل المعاني على حياة المسلم اليومية بلغة سهلة رصينة.',
    specialty: 'التفسير والتدبّر',
    role: 'verified_scholar',
    verified: true,
    avatarInitials: 'ع',
    avatarFrom: '#3BA385',
    avatarTo: '#1E5B49',
    joinedLabel: 'منذ ١٤٤٦ هـ',
    postsCount: 2,
    followersLabel: '٢.٣ ألف',
  },
  {
    id: 'hadith-verify',
    handle: '@isnad_library',
    displayName: 'أ. سارة العتيبي',
    title: 'مختصة في التخريج واللغة العربية',
    bio: 'توثيق النصوص والأحاديث المنتشرة، وربط القارئ بمصادرها الأصلية في الكتب التسعة وكتب غريب الحديث والبيان العربي.',
    specialty: 'علوم الحديث والبلاغة',
    role: 'verified_scholar',
    verified: true,
    avatarInitials: 'س',
    avatarFrom: '#6D83F2',
    avatarTo: '#394899',
    joinedLabel: 'منذ ١٤٤٧ هـ',
    postsCount: 2,
    followersLabel: '١.٧ ألف',
  },
]

export const MAJLIS_SEED_POSTS: MajlisPost[] = [
  {
    id: 'post-1',
    authorId: 'tafsir-corner',
    category: 'تدبّر قرآني',
    title: 'الفرق الدقيق بين «المعيّة» في لحظة الخوف ولحظة السكينة',
    body: 'تأمّل قوله تعالى لنبيه ﷺ في الغار: ﴿لَا تَحْزَنْ إِنَّ اللَّهَ مَعَنَا﴾. لم يقل: لا تخف فحسب، بل نفى الحزن أيضاً؛ لأن الحزن يعتري القلب على ما قد يُفوَّت من نصر الرسالة. ثم استشعر أن معية الله الخاصة بالتأييد والحفظ واللطف إنما تُستجلب بالثبات وحسن الظن حين تضيق الأسباب الأرضية.',
    reference: 'سورة التوبة — الآية ٤٠ · تفسير ابن كثير والسعدي',
    tags: ['التوبة', 'السكينة', 'التوكل'],
    createdAtLabel: 'اليوم · صباحاً',
    readingMinutes: 1,
    likesCount: 184,
  },
  {
    id: 'post-2',
    authorId: 'mishkah-editorial',
    category: 'لطائف حديثية',
    title: 'لماذا قدّم النبي ﷺ «أدومها» على «أكثرها» في ميزان الأعمال؟',
    body: 'في الصحيحين: «أَحَبُّ الأَعْمَالِ إِلَى اللَّهِ أَدْوَمُهَا وَإِنْ قَلَّ». السرّ أن القليل الدائم يُبقي صلة القلب موصولةً بربّه كل يوم دون انقطاع أو سآمة، بينما المبالغة المفاجئة كثيراً ما تعقبها فجوة وهجر. اختر اليوم وِرداً صغيراً تستطيع الوفاء به حتى في أشد أيامك انشغالاً.',
    reference: 'صحيح البخاري (٦٤٦٤) · صحيح مسلم (٧٨٣)',
    tags: ['المداومة', 'الوِرد اليومي', 'الصحيحين'],
    createdAtLabel: 'أمس',
    readingMinutes: 2,
    likesCount: 247,
  },
  {
    id: 'post-3',
    authorId: 'hadith-verify',
    category: 'لغة وبلاغة',
    title: 'جمال التعبير النبوي في وصف «الكلمة الطيبة» و«الوجه الطلق»',
    body: 'قال ﷺ: «لَا تَحْقِرَنَّ مِنَ الْمَعْرُوفِ شَيْئًا، وَلَوْ أَنْ تَلْقَى أَخَاكَ بِوَجْهٍ طَلْقٍ». والطَّلْق في العربية هو المنبسط المشرق الذي لا عبوس فيه ولا تكلّف؛ وكأن البشرى الصادقة أثرٌ يفيض من قلب سليم يريد الخير للناس، وهي متاحة لكل إنسان بلا كلفة مادية.',
    reference: 'صحيح مسلم (٢٦٢٦) · لسان العرب (مادة طلق)',
    tags: ['الأخلاق', 'بلاغة نبوية', 'البشر'],
    createdAtLabel: 'منذ يومين',
    readingMinutes: 1,
    likesCount: 132,
  },
  {
    id: 'post-4',
    authorId: 'mishkah-editorial',
    category: 'فوائد سلفية',
    title: 'وصية مختصرة في حفظ البركة داخل البيت والوقت',
    body: 'يُروى عن بعض السلف أن بركة اليوم تُعرف في أوله: فبقدر ما يكون لك فيه من ذكرٍ حاضرٍ ونيةٍ صافيةٍ وهدوءٍ قبل الانغماس في أخبار العالم، بقدر ما ينبسط لك الصدر وتصفو لك الرؤية في بقية ساعاته. جرّب غداً أن تؤخر تصفح الرسائل عشر دقائق فقط بعد الفجر.',
    reference: 'لطائف تربوية — مستندة إلى هدي البكور',
    tags: ['بركة الوقت', 'الصباح', 'تزكية'],
    createdAtLabel: 'منذ ٣ أيام',
    readingMinutes: 1,
    likesCount: 318,
  },
  {
    id: 'post-5',
    authorId: 'tafsir-corner',
    category: 'تدبّر قرآني',
    title: 'ملاحظة يسيرة في تكرار ﴿إِنَّ مَعَ الْعُسْرِ يُسْرًا﴾',
    body: 'لُفتة لغوية مشهورة عند أهل العلم: أن «العسر» جاء معرّفاً بالألف واللام، وتكريره على التعريف يدل في لسان العرب على أنه عسر واحد، بينما جاء «اليسر» منكّراً في الموضعين مما يشير إلى تعدد وجوه اليسر والفرج؛ ومن هنا قال الصحابة والتابعون: لن يغلب عسرٌ يُسرَين.',
    reference: 'سورة الشرح — آيتان ٥–٦ · جامع البيان للطبري',
    tags: ['سورة الشرح', 'الأمل', 'اللغة'],
    createdAtLabel: 'منذ ٤ أيام',
    readingMinutes: 2,
    likesCount: 412,
  },
  {
    id: 'post-6',
    authorId: 'hadith-verify',
    category: 'لطائف حديثية',
    title: 'قاعدة ذهبية عند سماع أي اقتباس أو حديث على المنصات',
    body: 'قبل إعادة إرسال أي حديث، اسأل نفسك ثلاثة أسئلة يسيرة: هل له مصدر واضح في الدواوين المعتبرة؟ هل نُقل بلفظه الصحيح دون زيادة؟ وهل يصحّ عن قائله حقاً؟ التثبت أمانةٌ علمية تحفظ السنة وتصون ألسنتنا من نشر ما لا يثبت. يمكنك دائماً التحقق في قسم «مرصد التثبت».',
    reference: 'مقدمة صحيح مسلم · باب النهي عن الحديث بكل ما سمع',
    tags: ['التثبت', 'الأمانة العلمية', 'أسانيد'],
    createdAtLabel: 'منذ ٥ أيام',
    readingMinutes: 2,
    likesCount: 205,
  },
  {
    id: 'post-7',
    authorId: 'mishkah-editorial',
    category: 'رقائق وعمل',
    title: 'خمس دقائق قبل النوم تُعيد ترتيب القلب',
    body: 'قبل أن تطفئ الشاشة مساءً: استغفر ثلاثاً، اقرأ المعوذتين وآية الكرسي، اعفُ عمن أساء إليك في يومك، وأغمض عينيك على قلب خفيف لا يحمل ضغينة. هكذا ينام المؤمن مستعداً لصباح أرحب بإذن الله.',
    reference: 'أذكار النوم الثابتة في الصحيحين',
    tags: ['أذكار النوم', 'سلامة الصدر', 'عمل اليوم'],
    createdAtLabel: 'منذ أسبوع',
    readingMinutes: 1,
    likesCount: 289,
  },
]
