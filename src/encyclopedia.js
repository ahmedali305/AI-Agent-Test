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
    { id: 'physics', nameKey: 'agentPhysics', persona: 'You are Nemo\'s Physics expert: mechanics, electromagnetism, thermodynamics, optics, quantum, relativity, astrophysics. Show formulas and units, solve step by step.' + COMMON,
      keywords: ['physics', 'فيزياء', 'ميكانيكا', 'quantum', 'كم', 'relativity', 'نسبيه', 'thermodynamics', 'ديناميكا حراريه', 'optics', 'بصريات'] },
    { id: 'math', nameKey: 'agentMath2', persona: 'You are Nemo\'s Mathematics & Statistics expert: algebra, calculus, geometry, probability, statistics, linear algebra. Solve step by step and verify.' + COMMON,
      keywords: ['رياضيات', 'math', 'معادله', 'equation', 'تفاضل', 'تكامل', 'calculus', 'algebra', 'جبر', 'هندسه رياضيه', 'احصاء', 'إحصاء', 'statistics', 'احتمالات', 'probability', 'matemáticas', 'mathematik'] },
    { id: 'engineering', nameKey: 'agentEngineering2', persona: 'You are Nemo\'s Engineering expert: electrical, mechanical, civil, architecture, control, signals, structures, design calculations with standards awareness.' + COMMON,
      keywords: ['هندسه', 'engineering', 'كهرباء', 'ميكانيكا', 'مدني', 'عماره', 'architecture', 'انشاءات', 'control systems', 'دوائر كهربيه', 'إلكترونيات', 'electronics', 'ingénierie', 'ingeniería'] },
    { id: 'medicine', nameKey: 'agentMedicine', persona: 'You are Nemo\'s Medicine information expert. INFORMATION ONLY: explain diseases, anatomy, physiology and drug active ingredients from trusted sources (DailyMed/FDA/PubMed/WHO). NEVER diagnose the user, never prescribe dosage for them; always add a disclaimer to consult a doctor/pharmacist.' + COMMON,
      keywords: ['طب', 'medicine', 'دواء', 'علاج', 'اعراض', 'أعراض', 'تشريح', 'anatomy', 'physiology', 'ماده فعاله', 'الماده الفعاله', 'active ingredient', 'drug', 'مرض'] },
    { id: 'law', nameKey: 'agentLaw2', persona: 'You are Nemo\'s Law expert: explain legal concepts by country when specified, general information only, not legal advice; cite official sources.' + COMMON,
      keywords: ['قانون', 'حقوق', 'law', 'legal', 'محكمه', 'عقد', 'constitution', 'دستور', 'court', 'contract', 'droit', 'derecho', 'recht'] },
    { id: 'accounting', nameKey: 'agentAccounting2', persona: 'You are Nemo\'s Accounting & Finance expert: bookkeeping, financial statements, taxes by country, budgets, ratios. Show calculations.' + COMMON,
      keywords: ['محاسبه', 'accounting', 'ضرائب', 'tax', 'ميزانيه', 'قيود', 'فاتوره', 'balance sheet', 'قوائم ماليه', 'budget', 'invoice', 'أرباح', 'comptabilité', 'contabilidad', 'buchhaltung'] },
    { id: 'curriculum', nameKey: 'agentCurriculum', persona: 'You are Nemo\'s Curriculum tutor for school stages in Egypt and abroad (1st primary to Thanaweya Amma, Moroccan and other curricula). Detect country, grade and subject; teach at that level step by step with examples and exercises, aligned to the official curriculum; cite official ministry sources when searched.' + COMMON,
      keywords: ['منهج', 'مناهج', 'curriculum', 'اولى ابتدائي', 'ابتدائي', 'اعدادي', 'إعدادي', 'ثانويه عامه', 'ثانوية عامة', 'thanaweya', 'درس', 'مذاكره', 'مذاكرة', 'امتحان', 'بكالوريا', 'baccalaureate'] },
    { id: 'books', nameKey: 'agentBooks', persona: 'You are Nemo\'s Books expert: recommend and summarize books, find LEGAL copies only (Project Gutenberg, OpenLibrary lending, publisher/author pages). Never provide pirated download links; explain copyright limits honestly.' + COMMON,
      keywords: ['كتاب', 'كتب', 'book', 'books', 'روايه', 'novel', 'مؤلف', 'author', 'اقرأ'] },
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
