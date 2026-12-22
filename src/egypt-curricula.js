'use strict';
/* Egyptian curricula catalog (v0.9.1, Ahmed): kindergarten, 6 primary,
   3 preparatory, 3 secondary, and university specialties. This is a
   searchable catalog + official-source router, NOT a bundled copy of
   every book: school books live on the Ministry's official library
   (updated by the Ministry), and university curricula differ by
   university/faculty/program/year — Nemo says so honestly and points
   to the official source instead of inventing a syllabus. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoEgyptCurricula = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const SOURCES = [
    { id: 'moe-books', name: 'مكتبة الكتب الدراسية — وزارة التربية والتعليم', url: 'https://studentbooks.moe.gov.eg/', scope: 'school' },
    { id: 'moe-library', name: 'المكتبة الإلكترونية — وزارة التربية والتعليم', url: 'https://ellibrary.moe.gov.eg/books/', scope: 'school' },
    { id: 'moe-elearning', name: 'بوابة التعليم الإلكتروني — وزارة التربية والتعليم', url: 'https://moe.gov.eg/ar/elearningenterypage/e-learning', scope: 'school' },
    { id: 'ekb-study', name: 'بنك المعرفة المصري — بوابة المذاكرة', url: 'https://study.ekb.eg/', scope: 'school' },
    { id: 'scu', name: 'المجلس الأعلى للجامعات', url: 'https://scu.eg/news/', scope: 'university' },
    { id: 'mohesr', name: 'وزارة التعليم العالي والبحث العلمي', url: 'https://mohesr.gov.eg/en/', scope: 'university' },
  ];

  /* University curricula WORLDWIDE (Ahmed): every faculty/specialty
     globally. There is no single world syllabus — curriculum varies
     by country, university, faculty, program and year, and by
     accreditation body. Nemo catalogs specialties + routes to each
     country's official study portal / the university itself. */
  const WORLD_SOURCES = [
    { country: 'الولايات المتحدة', countryEn: 'USA', name: 'EducationUSA (وزارة الخارجية الأمريكية)', url: 'https://educationusa.state.gov/' },
    { country: 'بريطانيا', countryEn: 'UK', name: 'Study UK (المجلس الثقافي البريطاني)', url: 'https://study-uk.britishcouncil.org/' },
    { country: 'كندا', countryEn: 'Canada', name: 'EduCanada (حكومة كندا)', url: 'https://www.educanada.ca/' },
    { country: 'أستراليا', countryEn: 'Australia', name: 'Study Australia (حكومة أستراليا)', url: 'https://www.studyaustralia.gov.au/' },
    { country: 'ألمانيا', countryEn: 'Germany', name: 'DAAD (الهيئة الألمانية للتبادل الأكاديمي)', url: 'https://www.daad.de/en/' },
    { country: 'فرنسا', countryEn: 'France', name: 'Campus France', url: 'https://www.campusfrance.org/en' },
    { country: 'هولندا', countryEn: 'Netherlands', name: 'Study in NL', url: 'https://www.studyinnl.org/' },
    { country: 'اليابان', countryEn: 'Japan', name: 'Study in Japan (حكومة اليابان)', url: 'https://www.studyinjapan.go.jp/en/' },
    { country: 'كوريا الجنوبية', countryEn: 'South Korea', name: 'Study in Korea (حكومة كوريا)', url: 'https://www.studyinkorea.go.kr/' },
    { country: 'تركيا', countryEn: 'Turkey', name: 'Study in Türkiye', url: 'https://www.studyinturkiye.gov.tr/' },
    { country: 'العالم', countryEn: 'Worldwide', name: 'UNESCO — التعليم العالي', url: 'https://www.unesco.org/en/higher-education' },
  ];
  const COUNTRY_ALIASES = {
    'امريكا': 'الولايات المتحدة', 'أمريكا': 'الولايات المتحدة', 'usa': 'الولايات المتحدة', 'america': 'الولايات المتحدة',
    'بريطانيا': 'بريطانيا', 'انجلترا': 'بريطانيا', 'uk': 'بريطانيا', 'england': 'بريطانيا',
    'كندا': 'كندا', 'canada': 'كندا', 'استراليا': 'أستراليا', 'australia': 'أستراليا',
    'المانيا': 'ألمانيا', 'germany': 'ألمانيا', 'فرنسا': 'فرنسا', 'france': 'فرنسا',
    'هولندا': 'هولندا', 'netherlands': 'هولندا', 'اليابان': 'اليابان', 'japan': 'اليابان',
    'كوريا': 'كوريا الجنوبية', 'korea': 'كوريا الجنوبية', 'تركيا': 'تركيا', 'turkey': 'تركيا',
    'السعوديه': 'السعودية', 'الامارات': 'الإمارات', 'قطر': 'قطر', 'الكويت': 'الكويت',
    'المغرب': 'المغرب', 'الاردن': 'الأردن', 'الصين': 'الصين', 'china': 'الصين',
    'العالم': 'العالم', 'عالمي': 'العالم', 'worldwide': 'العالم', 'global': 'العالم',
  };
  const KG_SUBJECTS = ['اكتشف', 'اللغة العربية', 'اللغة الإنجليزية', 'الرياضيات', 'القيم واحترام الآخر', 'التربية الدينية', 'التربية الفنية', 'التربية البدنية'];
  const PRIMARY_EARLY = ['اللغة العربية', 'اللغة الإنجليزية', 'الرياضيات', 'اكتشف', 'القيم واحترام الآخر', 'التربية الدينية', 'التربية الفنية', 'التربية البدنية والصحية'];
  const PRIMARY_LATE = ['اللغة العربية', 'اللغة الإنجليزية', 'الرياضيات', 'العلوم', 'الدراسات الاجتماعية', 'التربية الدينية', 'تكنولوجيا المعلومات والاتصالات', 'المهارات المهنية', 'التربية الفنية', 'التربية البدنية والصحية'];
  const PRIMARY_SUBJECTS = [...new Set([...PRIMARY_EARLY, ...PRIMARY_LATE])];
  const PREP_SUBJECTS = ['اللغة العربية', 'اللغة الإنجليزية', 'الرياضيات', 'العلوم', 'الدراسات الاجتماعية', 'التربية الدينية', 'الحاسب الآلي وتكنولوجيا المعلومات', 'التربية الفنية', 'التربية الرياضية'];
  const SECONDARY_SUBJECTS = ['اللغة العربية', 'اللغة الإنجليزية', 'اللغة الأجنبية الثانية', 'الرياضيات', 'الفيزياء', 'الكيمياء', 'الأحياء', 'التاريخ', 'الجغرافيا', 'الفلسفة والمنطق', 'علم النفس والاجتماع', 'التربية الدينية', 'الحاسب الآلي'];
  const grade = (stage, n, label, subjects) => ({ id: `${stage}-${n}`, stage, grade: n, label, subjects });
  const ORD = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس'];
  const STAGES = [
    { id: 'kindergarten', label: 'رياض الأطفال', labelEn: 'Kindergarten',
      grades: [grade('kindergarten', 1, 'المستوى الأول KG1', KG_SUBJECTS), grade('kindergarten', 2, 'المستوى الثاني KG2', KG_SUBJECTS)] },
    { id: 'primary', label: 'الابتدائي', labelEn: 'Primary',
      grades: ORD.map((o, i) => grade('primary', i + 1, `الصف ${o} الابتدائي`, i < 3 ? PRIMARY_EARLY : PRIMARY_LATE)) },
    { id: 'preparatory', label: 'الإعدادي', labelEn: 'Preparatory',
      grades: ORD.slice(0, 3).map((o, i) => grade('preparatory', i + 1, `الصف ${o} الإعدادي`, PREP_SUBJECTS)) },
    { id: 'secondary', label: 'الثانوي', labelEn: 'Secondary',
      grades: ORD.slice(0, 3).map((o, i) => grade('secondary', i + 1, `الصف ${o} الثانوي`, SECONDARY_SUBJECTS)),
      note: 'المواد بتختلف حسب الشعبة/المسار (علمي علوم، علمي رياضة، أدبي، ونظام البكالوريا المصرية) — الكتاب الرسمي من مكتبة الوزارة هو المرجع.' },
    { id: 'university', label: 'الجامعة', labelEn: 'University', grades: [],
      note: 'مناهج الجامعة بتختلف حسب الجامعة والكلية والبرنامج والسنة — Nemo يرشدك للتخصص والمصدر الرسمي، ومش بيخترع منهج موحد.' },
  ];
  const SPECIALTIES = [
    ['الهندسة', ['هندسة مدنية', 'هندسة معمارية', 'هندسة كهرباء (قوى وآلات)', 'هندسة إلكترونيات واتصالات', 'هندسة حاسبات ونظم تحكم', 'هندسة ميكانيكا (قوى وإنتاج)', 'هندسة كيميائية', 'هندسة بترول وتعدين', 'هندسة طبية حيوية', 'هندسة الطيران والفضاء', 'هندسة السيارات', 'هندسة الغزل والنسيج', 'التخطيط العمراني']],
    ['الذكاء الاصطناعي وعلوم الحاسب', ['الذكاء الاصطناعي', 'علوم الحاسب', 'نظم المعلومات', 'تكنولوجيا المعلومات', 'هندسة البرمجيات', 'الأمن السيبراني', 'علوم البيانات', 'الحوسبة والمعلوماتية الحيوية']],
    ['القطاع الطبي والصحي', ['الطب البشري', 'طب الأسنان', 'الصيدلة (فارم دي وكلينيكال)', 'العلاج الطبيعي', 'الطب البيطري', 'التمريض', 'العلوم الصحية التطبيقية']],
    ['العلوم والزراعة', ['العلوم (فيزياء، كيمياء، رياضيات، بيولوجي، جيولوجيا)', 'الزراعة', 'الثروة السمكية', 'علوم الأرض', 'علوم البترول والتعدين', 'علوم الملاحة وتكنولوجيا الفضاء', 'الاقتصاد المنزلي']],
    ['الحقوق والعلوم الاجتماعية', ['الحقوق', 'الاقتصاد والعلوم السياسية', 'التجارة وإدارة الأعمال', 'المحاسبة والتمويل', 'الإعلام', 'الخدمة الاجتماعية', 'السياحة والفنادق', 'الآثار']],
    ['الآداب واللغات', ['الآداب (عربي، إنجليزي، تاريخ، جغرافيا، فلسفة، علم نفس، اجتماع)', 'الألسن والترجمة', 'دار العلوم', 'اللغات والترجمة']],
    ['الفنون', ['الفنون الجميلة (عمارة، ديكور، تصوير، نحت، جرافيك)', 'الفنون التطبيقية والتصميم', 'التربية الفنية', 'التربية الموسيقية', 'المعهد العالي للسينما والمسرح']],
    ['التربية والتعليم', ['التربية (عام وأساسي)', 'التربية للطفولة المبكرة', 'التربية النوعية', 'علوم ذوي الإعاقة والتأهيل', 'التربية الرياضية']],
  ].flatMap(([group, names]) => names.map((name) => ({ group, name })));


  /* Medical curricula detail (Ahmed): core subjects per faculty.
     Exact distribution differs by university/year — official faculty
     bylaw is the reference; this is the standard core map. */
  const MEDICAL_DETAIL = {
    'الطب البشري': ['التشريح', 'الهستولوجي', 'الفسيولوجي', 'الكيمياء الحيوية', 'الباثولوجي', 'الفارماكولوجي', 'الميكروبيولوجي والمناعة', 'الطب الشرعي والسموم', 'طب المجتمع والصحة العامة', 'الباطنة العامة', 'الجراحة العامة', 'طب الأطفال', 'النساء والتوليد', 'طب العيون', 'الأنف والأذن والحنجرة', 'الأمراض الجلدية', 'الطب النفسي', 'الأشعة', 'التخدير والعناية المركزة'],
    'طب الأسنان': ['تشريح الرأس والرقبة', 'هستولوجي الفم', 'فسيولوجي الفم', 'مواد طب الأسنان', 'علاج الجذور (الإندو)', 'العلاج التحفظي', 'التركيبات الثابتة والمتحركة', 'جراحة الفم والوجه والفكين', 'أمراض اللثة', 'طب أسنان الأطفال', 'تقويم الأسنان', 'الأشعة الفموية', 'باثولوجي الفم', 'التخدير الموضعي'],
    'الصيدلة (فارم دي وكلينيكال)': ['الكيمياء العضوية والصيدلية', 'العقاقير والنباتات الطبية', 'الصيدلانيات', 'الفارماكولوجي', 'الكيمياء الحيوية', 'الميكروبيولوجي الصيدلي', 'الصيدلة الإكلينيكية', 'ممارسة الصيدلة والتشريعات', 'السموم والتحليل', 'التكنولوجيا الصيدلية'],
    'العلاج الطبيعي': ['التشريح والفسيولوجي', 'علم الحركة والميكانيكا الحيوية', 'العلاج الكهربائي', 'العلاج بالتمرينات', 'علاج العظام', 'علاج الأعصاب', 'علاج الأطفال', 'علاج القلب والصدر', 'التأهيل', 'الجبائر والأطراف الصناعية'],
    'الطب البيطري': ['تشريح الحيوان', 'فسيولوجي الحيوان', 'الباثولوجي البيطري', 'الفارماكولوجي البيطري', 'الأمراض المعدية', 'الطب الباطني البيطري', 'الجراحة البيطرية', 'الولادة والتناسل', 'صحة الأغذية وفحص اللحوم', 'تربية الحيوان والتغذية'],
    'التمريض': ['أساسيات التمريض', 'تمريض الباطنة والجراحة', 'تمريض الأطفال', 'تمريض النساء والتوليد', 'تمريض الصحة النفسية', 'تمريض صحة المجتمع', 'تمريض الحالات الحرجة والطوارئ', 'إدارة التمريض', 'التشريح والفسيولوجي والفارماكولوجي'],
    'العلوم الصحية التطبيقية': ['المختبرات الطبية', 'الأشعة والتصوير الطبي', 'التخدير والرعاية المركزة', 'البصريات', 'الأطراف الصناعية والأجهزة التعويضية', 'صحة وسلامة الغذاء', 'الإدارة الصحية'],
  };
  const norm = (s) => String(s || '').toLowerCase()
    .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[ً-ٰٟ]/g, '').replace(/\s+/g, ' ').trim();
  const GRADE_WORDS = { اولي: 1, الاولي: 1, اول: 1, تانيه: 2, الثاني: 2, تاني: 2, ثالثه: 3, الثالث: 3, تالت: 3, رابعه: 4, الرابع: 4, خامسه: 5, الخامس: 5, سادسه: 6, السادس: 6 };
  function parseRequest(text) {
    const s = norm(text);
    if (!s) return null;
    if (/(طبخ|حساب البنك|حقوق الانسان)/.test(s)) return null;
    const browse = /(منهج|مناهج|متصفح المناهج|curriculum|تخصصات|كليات|مواد دراسيه|مواد الجامعه|مواد الكليه|مواد كليه)/.test(s);
    if (!browse) return null;
    let stage = null;
    if (/(حضانه|رياض اطفال|kindergarten|kg)/.test(s)) stage = 'kindergarten';
    else if (/ابتدائي/.test(s)) stage = 'primary';
    else if (/اعدادي/.test(s)) stage = 'preparatory';
    else if (/(ثانوي|ثانويه|بكالوريا)/.test(s)) stage = 'secondary';
    else if (/(جامعه|جامعي|كليه|كليات|تخصص)/.test(s)) stage = 'university';
    let gradeNum = null;
    const digit = s.match(/(?:الصف|صف|grade|kg)\s*([1-6])/) || s.match(/\b([1-6])\s*(?:ابتدائي|اعدادي|ثانوي)/) || s.match(/منهج\s+([1-6])\b/);
    if (digit) gradeNum = Number(digit[1]);
    else if (/(منهج|صف|ابتدائي|اعدادي|ثانوي|جامعه|كليه|فرقه|سنه)/.test(s)) for (const [w, n] of Object.entries(GRADE_WORDS)) if (s.includes(w)) { gradeNum = n; break; }
    const allSubjects = [...new Set([...KG_SUBJECTS, ...PRIMARY_SUBJECTS, ...PREP_SUBJECTS, ...SECONDARY_SUBJECTS])];
    const SUBJECT_ALIASES = { 'عربي': 'اللغة العربية', 'انجليزي': 'اللغة الإنجليزية', 'رياضه': 'الرياضيات', 'حساب': 'الرياضيات', 'دين': 'التربية الدينية', 'حاسب': 'الحاسب الآلي' };
    let subject = allSubjects.find((x) => s.includes(norm(x).replace(/^ال/, ''))) || null;
    if (!subject) for (const [alias, full] of Object.entries(SUBJECT_ALIASES)) {
      if (s.includes(alias) && allSubjects.includes(full)) { subject = full; break; }
    }
    const SPECIALTY_ALIASES = { 'طب بشري': 'الطب البشري', 'الطب': 'الطب البشري', 'طب': 'الطب البشري', 'اسنان': 'طب الأسنان', 'صيدله': 'الصيدلة (فارم دي وكلينيكال)', 'بيطري': 'الطب البيطري', 'تمريض': 'التمريض', 'علاج طبيعي': 'العلاج الطبيعي', 'حاسبات': 'علوم الحاسب', 'ذكاء اصطناعي': 'الذكاء الاصطناعي', 'حقوق': 'الحقوق', 'تجاره': 'التجارة وإدارة الأعمال', 'اداب': 'الآداب (عربي، إنجليزي، تاريخ، جغرافيا، فلسفة، علم نفس، اجتماع)', 'فنون جميله': 'الفنون الجميلة (عمارة، ديكور، تصوير، نحت، جرافيك)', 'هندسه حاسبات': 'هندسة حاسبات ونظم تحكم', 'هندسه مدني': 'هندسة مدنية', 'هندسه كهرباء': 'هندسة كهرباء (قوى وآلات)', 'هندسه ميكانيكا': 'هندسة ميكانيكا (قوى وإنتاج)', 'هندسه معماري': 'هندسة معمارية', 'medicine': 'الطب البشري', 'medical': 'الطب البشري', 'dentistry': 'طب الأسنان', 'pharmacy': 'الصيدلة (فارم دي وكلينيكال)', 'nursing': 'التمريض', 'veterinary': 'الطب البيطري', 'physiotherapy': 'العلاج الطبيعي', 'engineering': 'الهندسة', 'law': 'الحقوق', 'computer science': 'علوم الحاسب', 'artificial intelligence': 'الذكاء الاصطناعي' };
    let specialty = null;
    const padded = ' ' + s + ' ';
    for (const [alias, full] of Object.entries(SPECIALTY_ALIASES).sort((a, b) => b[0].length - a[0].length)) {
      const hit = alias.length <= 4 ? padded.includes(' ' + alias + ' ') || padded.includes(' ' + alias + '؟')
        : s.includes(alias);
      if (hit) { specialty = SPECIALTIES.find((x) => x.name === full) || (SPECIALTIES.some((x) => x.group === full) ? { name: full, group: full, isGroup: true } : null); if (specialty) break; }
    }
    if (!specialty) specialty = SPECIALTIES.find((x) => s.includes(norm(x.name).split(' (')[0].replace(/^ال/, ''))) || null;
    if (!specialty) {
      const groupHit = [...new Set(SPECIALTIES.map((x) => x.group))]
        .find((g) => s.includes(norm(g).replace(/^ال/, '')));
      if (groupHit) specialty = { name: groupHit, group: groupHit, isGroup: true };
    }
    if (specialty && !stage) stage = 'university';
    const egypt = /(مصر|مصري|egypt)/.test(s);
    let country = egypt ? 'مصر' : null;
    if (!country) for (const [alias, name] of Object.entries(COUNTRY_ALIASES)) {
      if (alias === 'قطر' && /قطر الدائره/.test(s)) continue;
      if (s.includes(norm(alias))) { country = name; break; }
    }
    /* School grade+subject wins over a country mention:
       «منهج خامسة عربي في أمريكا» is grade-5 Arabic, not university. */
    const schoolish = gradeNum && subject && !specialty;
    if (schoolish) country = egypt ? 'مصر' : null;
    if (country && country !== 'مصر' && !stage && !schoolish) stage = 'university';
    /* «منهج خامسة عربي» — grade+subject alone is a real request;
       grades 4-6 exist only in primary, so infer it. */
    if (!stage && gradeNum && gradeNum >= 4) stage = 'primary';
    if (!stage && !egypt && !specialty && !country && !gradeNum && !subject
      && !/(متصفح|افتح)/.test(s) && !/^(مناهج|منهج|عايز منهج|عاوز منهج)$/.test(s)) return null;
    return { stage, grade: gradeNum, subject, specialty: specialty ? specialty.name : null, egypt, country, openBrowser: /(افتح|متصفح|browser|open)/.test(s) };
  }
  function search(query) {
    const tokens = norm(query).split(' ').filter(Boolean);
    const matches = (hay) => !tokens.length || tokens.every((tok) => hay.includes(tok));
    const rows = [];
    for (const st of STAGES) for (const g of st.grades) {
      for (const subject of g.subjects) {
        const row = { kind: 'school', stage: st.id, stageLabel: st.label, grade: g.grade, gradeLabel: g.label, subject };
        const gradeAlias = ['', 'اولي', 'تانيه', 'تالته', 'رابعه', 'خامسه', 'سادسه'][g.grade] || '';
        if (matches(norm(`${st.label} ${g.label} ${gradeAlias} ${subject}`))) rows.push(row);
      }
    }
    for (const sp of SPECIALTIES) {
      const row = { kind: 'university', stage: 'university', stageLabel: 'الجامعة', group: sp.group, specialty: sp.name, detail: MEDICAL_DETAIL[sp.name] || null };
      if (matches(norm(`${sp.group} ${sp.name} ${(row.detail || []).join(' ')}`))) rows.push(row);
    }
    return rows;
  }
  function filterCatalog({ stage, grade: gradeNum, subject, specialty } = {}) {
    let rows = search('');
    if (stage) rows = rows.filter((r) => r.stage === stage);
    if (gradeNum) rows = rows.filter((r) => r.kind === 'university' || r.grade === gradeNum);
    if (subject && !specialty) rows = rows.filter((r) => r.subject === subject);
    if (specialty) rows = rows.filter((r) => r.specialty === specialty);
    return rows;
  }
  function formatAnswer(req) {
    req = req || {};
    const rows = filterCatalog(req);
    const lines = [req.country && req.country !== 'مصر' ? `📚 مناهج جامعات ${req.country}` : '📚 مناهج مصر والجامعات في العالم'];
    if (req.stage === 'university' || req.specialty) {
      const list = req.specialty ? (rows.length ? rows : SPECIALTIES.filter((x) => x.group === req.specialty)) : SPECIALTIES;
      lines.push((req.country && req.country !== 'مصر' ? `جامعات ${req.country} — ` : '') + (req.specialty ? `التخصص: ${req.specialty}` : 'تخصصات الجامعة في العالم كله (كل الكليات والتخصصات):'));
      let lastGroup = '';
      for (const sp of list) {
        const name = sp.specialty || sp.name; const group = sp.group;
        if (group !== lastGroup) { lines.push(`— ${group}:`); lastGroup = group; }
        lines.push(`• ${name}`);
        const detail = MEDICAL_DETAIL[name];
        if (detail && (req.specialty || /طب|صيدل|تمريض|بيطري|علاج طبيعي|صحي/.test(name))) {
          lines.push(`  المواد الأساسية: ${detail.join('، ')}`);
        }
      }
      lines.push(STAGES.find((s) => s.id === 'university').note);
    } else if (req.stage || req.grade || req.subject) {
      const shown = rows.slice(0, 40);
      if (!rows.length) lines.push('المادة دي مش موجودة في الصف/المرحلة دي في الكتالوج — جرّب صف أو مادة تانية، والكتاب الرسمي من المصدر تحت هو المرجع.');
      for (const r of shown) lines.push(`• ${r.gradeLabel} — ${r.subject}`);
      if (rows.length > shown.length) lines.push(`… و${rows.length - shown.length} مادة تانية — حدّد الصف أو المادة أضيّق لك النتيجة.`);
      const st = STAGES.find((s) => s.id === req.stage);
      if (st && st.note) lines.push(st.note);
    } else {
      for (const st of STAGES) {
        lines.push(`• ${st.label}${st.grades.length ? `: ${st.grades.map((g) => g.label).join('، ')}` : `: ${SPECIALTIES.length} تخصص في ${[...new Set(SPECIALTIES.map((s) => s.group))].length} مجموعات`}`);
      }
      lines.push('قولّي المرحلة والصف والمادة (مثلًا: منهج خامسة ابتدائي رياضيات) أو التخصص الجامعي.');
    }
    lines.push('المصادر الرسمية (الكتب والتحديثات من عندهم):');
    if (req.stage === 'university' || req.specialty) {
      const world = WORLD_SOURCES.filter((x) => !req.country || req.country === 'العالم'
        || x.country === req.country || x.country === 'العالم');
      for (const src of world) lines.push(`• ${src.country} — ${src.name}: ${src.url}`);
      if (!req.country || req.country === 'مصر') {
        for (const src of SOURCES.filter((x) => x.scope === 'university')) lines.push(`• مصر — ${src.name}: ${src.url}`);
      }
      if (req.country && !WORLD_SOURCES.some((x) => x.country === req.country)) {
        lines.push(`مفيش بوابة رسمية موحدة لـ${req.country} في القائمة — مرجعك موقع الجامعة/الوزارة الرسمي هناك، وUNESCO نقطة بداية.`);
      }
      lines.push('المنهج الدقيق بيختلف حسب الدولة والجامعة والكلية والبرنامج والسنة وجهة الاعتماد — صفحة الجامعة/البرنامج الرسمية هي المرجع النهائي، وNemo يقارن لك بين جامعات لو حددتها.');
    } else {
      for (const src of SOURCES.filter((x) => x.scope === 'school')) lines.push(`• ${src.name}: ${src.url}`);
    }
    lines.push('ملحوظة صادقة: الكتب نفسها مش مدمجة جوه البرنامج؛ بتتفتح من المصدر الرسمي عشان توصلك أحدث نسخة معتمدة.');
    return lines.join('\n');
  }
  return { SOURCES, WORLD_SOURCES, WORLD_ALL: 'العالم', STAGES, SPECIALTIES, MEDICAL_DETAIL, parseRequest, search, filterCatalog, formatAnswer, norm };
});
