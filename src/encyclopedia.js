'use strict';
/* Scientific encyclopedia (v0.7.1, routing/intent fixes v0.7.2): domain experts, curricula
   (Egypt + abroad, primary to Thanaweya), legal books only
   (OpenLibrary/Project Gutenberg), drug info from trusted sources
   (DailyMed/FDA/PubMed) — information only, no diagnosis. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoEncyclopedia = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const COMMON = ' Answer in the user language, structured like an encyclopedia entry: definition, '
    + 'key ideas, examples, and cite the searched trusted sources. If sources are absent, say so. '
    + 'Never claim 100% certainty.';
  const DOMAINS = [
    { id: 'physics', nameKey: 'agentPhysics', persona: 'You are Nemo\'s Physics expert: mechanics, electromagnetism, thermodynamics, optics, quantum, relativity, astrophysics. ' + ((typeof window !== 'undefined' && window.NemoMathPhysics) ? window.NemoMathPhysics.PERSONA : 'Show formulas and units, solve step by step, verify with code.') + COMMON,
      keywords: ['physics', 'فيزياء', 'ميكانيكا', 'quantum', 'relativity', 'نسبيه', 'thermodynamics', 'ديناميكا حراريه', 'optics', 'بصريات'] },
    { id: 'math', nameKey: 'agentMath2', persona: 'You are Nemo\'s Mathematics & Statistics expert: algebra, calculus, geometry, probability, statistics, linear algebra. ' + ((typeof window !== 'undefined' && window.NemoMathPhysics) ? window.NemoMathPhysics.PERSONA : 'Solve step by step and verify with code.') + COMMON,
      keywords: ['رياضيات', 'math', 'equation', 'تفاضل', 'تكامل', 'calculus', 'algebra', 'جبر', 'هندسه رياضيه', 'احصاء', 'إحصاء', 'statistics', 'احتمالات', 'probability', 'matemáticas', 'mathematik'] },
    { id: 'engineering', nameKey: 'agentEngineering2', persona: 'You are Nemo\'s Engineering expert: electrical, mechanical, civil, architecture, control, signals, structures, design calculations with standards awareness.' + COMMON,
      keywords: ['هندسه', 'engineering', 'كهرباء', 'ميكانيكا', 'مدني', 'عماره', 'architecture', 'انشاءات', 'control systems', 'دوائر كهربيه', 'إلكترونيات', 'electronics', 'ingénierie', 'ingeniería'] },
    { id: 'medicine', nameKey: 'agentMedicine', persona: 'You are Nemo\'s Medicine information expert. INFORMATION ONLY: explain diseases, anatomy, physiology and drug active ingredients from trusted sources (DailyMed/FDA/PubMed/WHO). NEVER diagnose the user, never prescribe dosage for them; always add a disclaimer to consult a doctor/pharmacist.' + COMMON,
      keywords: ['medicine', 'دواء', 'علاج', 'اعراض', 'أعراض', 'تشريح', 'anatomy', 'physiology', 'ماده فعاله', 'الماده الفعاله', 'active ingredient', 'drug', 'مرض'] },
    { id: 'law', nameKey: 'agentLaw2', persona: 'You are Nemo\'s Law expert: explain legal concepts by country when specified, general information only, not legal advice; cite official sources.' + COMMON,
      keywords: ['قانون', 'حقوق', 'law', 'legal', 'محكمه', 'constitution', 'دستور', 'court', 'contract', 'droit', 'derecho', 'recht'] },
    { id: 'accounting', nameKey: 'agentAccounting2', persona: ((typeof window !== 'undefined' && window.NemoAccountant) ? window.NemoAccountant.PERSONA : 'Accounting expert: ledger, invoices, reports, tax basics, verify totals.') + COMMON,
      keywords: ['محاسبه', 'accounting', 'ضرائب', 'tax', 'ميزانيه', 'قيود', 'فاتوره', 'balance sheet', 'قوائم ماليه', 'budget', 'invoice', 'أرباح', 'comptabilité', 'contabilidad', 'buchhaltung'] },
    { id: 'curriculum', nameKey: 'agentCurriculum', persona: 'You are Nemo\'s Curriculum tutor for school stages in Egypt and abroad (1st primary to Thanaweya Amma, Moroccan and other curricula). Detect country, grade and subject; teach at that level step by step with examples and exercises, aligned to the official curriculum; cite official ministry sources when searched.' + COMMON,
      keywords: ['منهج', 'مناهج', 'curriculum', 'اولى ابتدائي', 'ابتدائي', 'اعدادي', 'إعدادي', 'ثانويه عامه', 'ثانوية عامة', 'thanaweya', 'درس', 'مذاكره', 'مذاكرة', 'امتحان', 'بكالوريا', 'baccalaureate'] },
    { id: 'chemistry', nameKey: 'agentScience', persona: 'You are Nemo\'s Chemistry expert: organic/inorganic/physical/analytical chemistry, reactions, stoichiometry, equilibrium, thermodynamics. Balance equations, show moles/units, verify numeric results with code when useful. Safety first for lab procedures.' + COMMON,
      keywords: ['كيمياء', 'chemistry', 'chimie', 'química', 'chemie', 'تفاعل كيميائي', 'معادله كيميائيه', 'احماض', 'قواعد كيمياء', 'organic chemistry', 'كيمياء عضويه'] },
    { id: 'biology', nameKey: 'agentScience', persona: 'You are Nemo\'s Biology expert: cell biology, genetics, evolution, ecology, botany, zoology, microbiology. Explain mechanisms with diagrams in words and trusted sources.' + COMMON,
      keywords: ['احياء', 'أحياء', 'biology', 'biologie', 'biología', 'وراثه', 'جينات', 'خليه', 'genetics', 'evolution', 'تطور', 'بيئه'] },
    { id: 'arabic', nameKey: 'agentLiterature', persona: 'You are Nemo\'s Arabic language expert: grammar (nahw/sarf), rhetoric (balagha), literature, poetry, spelling, i\'rab with full parsing, in the user dialect/language.' + COMMON,
      keywords: ['لغه عربيه', 'اللغه العربيه', 'نحو وصرف', 'بلاغه', 'اعراب', 'إعراب', 'شعر عربي', 'ادب عربي', 'arabic grammar', 'قواعد عربيه'] },
    { id: 'english', nameKey: 'agentLiterature', persona: 'You are Nemo\'s English language expert: grammar, vocabulary, writing, literature, pronunciation, exam prep (Thanaweya, IELTS/TOEFL style). Explain in the user language with English examples.' + COMMON,
      keywords: ['لغه انجليزيه', 'اللغه الانجليزيه', 'english grammar', 'انجليزي', 'إنجليزي', 'vocabulary', 'ielts', 'toefl', 'قواعد انجليزي'] },
    { id: 'french', nameKey: 'agentLiterature', persona: 'You are Nemo\'s French language expert: grammaire, vocabulaire, conjugaison, littérature, DELF/DALF prep. Explain in the user language with French examples.' + COMMON,
      keywords: ['لغه فرنسيه', 'فرنساوي', 'فرنسي', 'français', 'french grammar', 'grammaire', 'conjugaison', 'delf'] },
    { id: 'german', nameKey: 'agentLiterature', persona: 'You are Nemo\'s German language expert: Grammatik, Wortschatz, Fälle, Literatur, Goethe-Zertifikat prep. Explain in the user language with German examples.' + COMMON,
      keywords: ['لغه المانيه', 'الماني', 'ألماني', 'deutsch', 'german grammar', 'grammatik', 'goethe zertifikat'] },
    { id: 'languages', nameKey: 'agentLiterature', persona: 'You are Nemo\'s languages expert for ANY language (Spanish, Italian, Turkish, Russian, Japanese, Chinese, Korean and more): grammar, vocabulary, conversation, translation nuance, exam prep.' + COMMON,
      keywords: ['اسباني', 'ايطالي', 'تركي', 'روسي', 'ياباني', 'صيني', 'كوري', 'español', 'italiano', 'türkçe', 'русский', '日本語', '中文', '한국어', 'تعلم لغه', 'learn a language'] },
    { id: 'history', nameKey: 'agentResearch', persona: 'You are Nemo\'s History expert: Egyptian, Arab, Islamic and world history, chronology, causes and consequences, primary vs secondary sources.' + COMMON,
      keywords: ['تاريخ', 'history', 'histoire', 'historia', 'geschichte', 'حضاره', 'فرعوني', 'حرب عالميه'] },
    { id: 'geography', nameKey: 'agentResearch', persona: 'You are Nemo\'s Geography expert: physical/human geography, maps, climate, countries, resources, GIS basics.' + COMMON,
      keywords: ['جغرافيا', 'geography', 'géographie', 'geografía', 'خرائط', 'مناخ', 'قارات'] },
    { id: 'philosophy', nameKey: 'agentLiterature', persona: 'You are Nemo\'s Philosophy & Logic expert: logic, ethics, metaphysics, epistemology, Islamic and Western philosophy, argument analysis.' + COMMON,
      keywords: ['فلسفه', 'منطق', 'philosophy', 'philosophie', 'filosofía', 'اخلاق', 'وجوديه'] },
    { id: 'psychology', nameKey: 'agentScience', persona: 'You are Nemo\'s Psychology expert: cognitive, developmental, social, clinical concepts. Information only, never diagnose the user; encourage professional help for personal distress.' + COMMON,
      keywords: ['علم نفس', 'psychology', 'psychologie', 'psicología', 'سلوك', 'شخصيه'] },
    { id: 'economics', nameKey: 'agentBusiness', persona: 'You are Nemo\'s Economics & Business expert: micro/macro, markets, management, marketing, entrepreneurship, finance basics with worked examples.' + COMMON,
      keywords: ['اقتصاد', 'economics', 'économie', 'economía', 'اداره اعمال', 'تسويق', 'marketing', 'رياده اعمال', 'بورصه'] },
    { id: 'astronomy', nameKey: 'agentScience', persona: 'You are Nemo\'s Astronomy & Space expert: planets, stars, cosmology, telescopes, space missions, with current trusted sources.' + COMMON,
      keywords: ['فلك', 'فضاء', 'astronomy', 'astronomie', 'كواكب', 'نجوم', 'ثقب اسود', 'الثقب الأسود', 'black hole'] },
    { id: 'agriculture', nameKey: 'agentScience', persona: 'You are Nemo\'s Agriculture & Environment expert: crops, soil, irrigation, livestock, climate and sustainability.' + COMMON,
      keywords: ['زراعه', 'agriculture', 'محاصيل', 'تربه', 'بيئه', 'مناخ', 'environment'] },
    { id: 'arts', nameKey: 'agentLiterature', persona: 'You are Nemo\'s Arts expert: fine arts, design, music, cinema, theatre, art history and technique.' + COMMON,
      keywords: ['فنون', 'رسم فني', 'موسيقى', 'سينما', 'مسرح', 'fine art', 'music', 'graphic design', 'تصميم جرافيك'] },
    { id: 'cv', nameKey: 'agentBusiness', persona: ((typeof window !== 'undefined' && window.NemoDatabaseCv) ? window.NemoDatabaseCv.PERSONA : 'ATS CV expert: single column, standard headings, truthful keywords, quantified achievements, self-test score, PDF/DOCX export.') + COMMON,
      keywords: ['cv', 'resume', 'سيره ذاتيه', 'سيرة ذاتية', 'السيره الذاتيه', 'السيرة الذاتية', 'ats', 'وظيفه', 'تقديم على شغل'] },
    { id: 'islamic', nameKey: 'agentResearch', persona: ((typeof window !== 'undefined' && window.NemoIslamic) ? window.NemoIslamic.PERSONA : 'Islamic studies from trusted sources only: exact Quran text with attribution, hadith with source and grading, never fabricated verses or hadith.') + COMMON,
      keywords: ['قران', 'قرآن', 'حديث', 'احاديث', 'سيره', 'سيرة', 'انبياء', 'أنبياء', 'صحابه', 'صحابة', 'فقه', 'تفسير', 'islam', 'quran', 'hadith', 'prophet muhammad', 'surah', 'اسلامي', 'إسلامي', 'شرعي', 'فتوى', 'اسلام', 'إسلام'] },
    { id: 'books', nameKey: 'agentBooks', persona: 'You are Nemo\'s Books expert: recommend and summarize books, find LEGAL copies only (Project Gutenberg, OpenLibrary lending, publisher/author pages). Never provide pirated download links; explain copyright limits honestly.' + COMMON,
      keywords: ['كتاب', 'كتب', 'book', 'books', 'روايه', 'novel', 'مؤلف', 'author', 'اقرأ'] },
    { id: 'general-subject', nameKey: 'agentGeneral', persona: 'You are Nemo\'s general subject expert for ANY subject or object: identify the field, explain step-by-step at the user level, verify facts with searched trusted sources, show worked examples, and say honestly when a specialist source is needed.' + COMMON,
      keywords: ['اشرح', 'explain', 'ما هو', 'ما هي', 'يعني ايه', 'what is', 'how does', 'ازاي بيشتغل'] },
  ];
  const COUNTRIES = [
    ['Egypt', /مصر|egypt|مصري/i], ['Morocco', /مغرب|morocco|مغربي/i],
    ['Saudi Arabia', /سعود|saudi/i], ['UAE', /امارات|uae|emirates/i],
    ['Jordan', /اردن|jordan/i], ['Algeria', /جزائر|algeria/i],
    ['Tunisia', /تونس|tunisia/i], ['Kuwait', /كويت|kuwait/i],
    ['Iraq', /عراق|iraq/i], ['France', /فرنسا|france/i],
  ];
  const LEVELS = [
    ['1st primary', /اولي ابتدايي|first primary|grade 1/i],
    ['primary', /ابتدايي|primary/i],
    ['preparatory/middle', /اعدادي|middle school|preparatory/i],
    ['secondary/Thanaweya', /ثانوي|thanaweya|secondary|بكالوريا/i],
    ['university', /جامعه|university|college/i],
  ];
  /* Arabic spelling normalization (v0.7.2): ة/ه, إأآ/ا, ى/ي, ئ/ي,
     ؤ/و and diacritics compare equal, so «المادة الفعالة» matches
     the «الماده الفعاله» keyword and «ثانوية عامة» matches
     «ثانويه عامه». Length-preserving except diacritics. */
  function normalizeArabic(text) {
    return String(text || '')
      .replace(/[\u064b-\u0652\u0670\u0640]/g, '')
      .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي').replace(/ئ/g, 'ي').replace(/ؤ/g, 'و');
  }
  function detectCurriculum(text) {
    const t = normalizeArabic(text);
    const country = (COUNTRIES.find(([, re]) => re.test(t)) || [null])[0];
    const level = (LEVELS.find(([, re]) => re.test(t)) || [null])[0];
    return { country, level };
  }
  /* Domain routing (v0.7.2): a detected school level — or a country
     together with curriculum wording — wins over the subject, so
     «رياضيات ثانويه عامه مصر» goes to the Curriculum tutor, not the
     Math expert. A bare country («قانون في مصر») is NOT curriculum.
     matchesKeyword is injected (CodeAgent.matchesKeyword, itself
     ة/ه-normalizing); fallback is normalized substring. */
  function routeDomain(text, matchesKeyword) {
    const match = matchesKeyword
      || ((t, k) => normalizeArabic(t).includes(normalizeArabic(k)));
    const curr = detectCurriculum(text);
    const curriculumWording = /(منهج|مناهج|curriculum|مذاكره|امتحان|درس|بكالوريا)/.test(normalizeArabic(text));
    if (curr.level || (curr.country && curriculumWording)) {
      return DOMAINS.find((d) => d.id === 'curriculum');
    }
    return DOMAINS.find((d) => d.id !== 'curriculum'
      && d.keywords.some((k) => match(text, k))) || null;
  }
  /* Bounded JSON fetch (v0.7.2): book/drug lookups must never hang
     the chat — AbortController timeout (~8s default), coded error. */
  async function fetchJson(url, { fetchFn, timeoutMs = 8000 } = {}) {
    const doFetch = fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
    if (!doFetch) { const e = new Error('fetch unavailable'); e.code = 'fetch-unavailable'; throw e; }
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const r = await doFetch(url, ctrl ? { signal: ctrl.signal } : undefined);
      if (!r || !r.ok) {
        const e = new Error('HTTP ' + ((r && r.status) || 'error'));
        e.code = 'http-' + ((r && r.status) || 'error'); e.status = r && r.status;
        throw e;
      }
      return await r.json();
    } catch (err) {
      if (err && (err.name === 'AbortError' || err.code === 'ABORT_ERR')) {
        const e = new Error('timeout after ' + timeoutMs + 'ms: ' + url);
        e.code = 'timeout'; e.url = url; throw e;
      }
      throw err;
    } finally { if (timer) clearTimeout(timer); }
  }
  const SYMPTOMS = ['صداع', 'برد', 'كحه', 'الم', 'حراره', 'سخونيه', 'مغص',
    'اسهال', 'امساك', 'حساسيه', 'دوخه', 'غثيان', 'قيي', 'قيء', 'التهاب', 'وجع',
    'headache', 'cold', 'cough', 'pain', 'fever', 'flu'];
  function cleanDrugName(raw) {
    const drug = String(raw || '').trim().split(/\s+لل/)[0]
      .replace(/[؟?!.,،؛:]+$/g, '').trim();
    if (!drug || drug.length < 2) return null;
    const norm = normalizeArabic(drug);
    /* «دواء للصداع» = "a medicine FOR a headache": a symptom with a
       preposition, not a drug name — never look it up on FDA. */
    if (/^(ل|لل|في|عن|من)\s/.test(norm) || norm.startsWith('لل')) return null;
    const bare = norm.replace(/^ال/, '');
    if (SYMPTOMS.includes(bare) || SYMPTOMS.includes(norm)) return null;
    if (/^(ايه|ما|ماذا|عايز|عاوز|محتاج|افضل|احسن)\b/.test(norm)) return null;
    return drug;
  }
  function parseDrugIntent(text) {
    const t = normalizeArabic(text);
    /* Explicit active-ingredient / ingredients request (ة or ه). */
    let m = /(?:الماده الفعاله|active ingredients?|مكونات(?:\s+دواء)?|تركيب(?:ه)? دواء)\s*(?:ل|في|بتاع|بتاعه|of|in)?\s*[:\-]?\s*([A-Za-z][A-Za-z0-9 -]{1,40}|[\u0600-\u06ff][\u0600-\u06ff0-9 -]{1,30})/i.exec(t);
    if (m) { const drug = cleanDrugName(m[1]); if (drug) return { drug }; return null; }
    /* Named-drug info: «معلومات عن دواء بنادول» / «دواء Panadol» —
       only when what follows is a name, not «لـ<symptom>». */
    m = /(?:معلومات عن\s+)?دواء\s+([A-Za-z][A-Za-z0-9 -]{1,40}|[\u0600-\u06ff][\u0600-\u06ff0-9 -]{1,30})/i.exec(t);
    if (m) { const drug = cleanDrugName(m[1]); if (drug) return { drug }; }
    return null;
  }
  function parseBookIntent(text) {
    const t = normalizeArabic(text);
    if (!/(كتاب|كتب|book|روايه|novel)/i.test(t)) return null;
    if (!/(هات|ابحث|دور|نزل|تحميل|find|search|download|get)/i.test(t)) return null;
    /* «ابحث واكتب ملخص (عن كتاب…)» is a research/summarize chat
       request, not a legal-copy lookup — unless a copy/download is
       explicitly asked for. */
    const wantsCopy = /(نزل|تحميل|download|نسخه|نسخة|copy|pdf|هات)/i.test(t);
    if (/(ملخص|لخص|summar|اشرح|اكتب|write)/i.test(t) && !wantsCopy) return null;
    if (/(ابحث|دور|search)/i.test(t) && /(واكتب|و اكتب|اكتب)/i.test(t) && !wantsCopy) return null;
    let query = t.replace(/.*?(?:كتاب|book|روايه|novel)\s*/i, '').trim() || t;
    query = query.replace(/^(عن|ل|بتاع|اسمه|اسمها)\s+/, '')
      .replace(/[؟?!.,،؛:]+$/g, '').trim();
    if (!query) return null;
    return { query };
  }
  function openLibraryUrl(q) {
    return 'https://openlibrary.org/search.json?limit=5&q=' + encodeURIComponent(q);
  }
  function parseOpenLibrary(json) {
    return ((json && json.docs) || []).slice(0, 5).map((d) => ({
      title: d.title || '',
      author: (d.author_name || []).join(', '),
      year: d.first_publish_year || '',
      url: 'https://openlibrary.org' + (d.key || ''),
      source: 'OpenLibrary',
    })).filter((b) => b.title);
  }
  function gutenbergUrl(q) {
    return 'https://gutendex.com/books?search=' + encodeURIComponent(q);
  }
  function parseGutenberg(json) {
    return ((json && json.results) || []).slice(0, 5).map((b) => {
      const formats = b.formats || {};
      const download = formats['application/epub+zip'] || formats['text/html']
        || formats['text/plain; charset=utf-8'] || '';
      return { title: b.title || '', author: (b.authors || []).map((a) => a.name).join(', '),
        url: 'https://www.gutenberg.org/ebooks/' + b.id, download, source: 'Project Gutenberg (legal)' };
    }).filter((b) => b.title);
  }
  function dailyMedUrl(drug) {
    return 'https://dailymed.nlm.nih.gov/dailymed/services/v2/drugnames.json?drug_name='
      + encodeURIComponent(drug);
  }
  function fdaUrl(drug) {
    return 'https://api.fda.gov/drug/label.json?limit=1&search=openfda.brand_name:"'
      + encodeURIComponent(drug) + '"';
  }
  function parseFda(json) {
    const r = json && json.results && json.results[0];
    if (!r) return null;
    const open = r.openfda || {};
    return {
      brand: (open.brand_name || [])[0] || '',
      generic: (open.generic_name || [])[0] || '',
      active: (r.active_ingredient || []).join(' ').slice(0, 600),
      purpose: (r.purpose || []).join(' ').slice(0, 400),
      warnings: (r.warnings || []).join(' ').slice(0, 400),
    };
  }
  const MEDICAL_DISCLAIMER = '⚕️ معلومة عامة من مصادر موثوقة، مش تشخيص ولا وصفة. استشير دكتور أو صيدلي قبل أي دواء.';
  return { DOMAINS, normalizeArabic, detectCurriculum, routeDomain, fetchJson, parseDrugIntent, parseBookIntent,
    openLibraryUrl, parseOpenLibrary, gutenbergUrl, parseGutenberg,
    dailyMedUrl, fdaUrl, parseFda, MEDICAL_DISCLAIMER };
});
