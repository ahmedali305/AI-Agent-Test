'use strict';
/* Islamic studies (v0.9.1, Ahmed): trusted sources only.
   Quran exact text is FETCHED from AlQuran Cloud (quran-uthmani
   edition, Tanzil-based) with surah:ayah attribution — never
   generated from memory. Hadith must carry source + grading
   (Sunnah.com / Dorar); if grading is unknown, say so. Prophets'
   stories and companions from Quran + authenticated sources,
   cited. NO fabricated verses or hadith, ever. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoIslamic = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const SOURCES = [
    { name: 'Quran.com (النص والتفسير)', url: 'https://quran.com/' },
    { name: 'Tanzil (النص العثماني)', url: 'https://tanzil.net/' },
    { name: 'Sunnah.com (الأحاديث ودرجتها)', url: 'https://sunnah.com/' },
    { name: 'الدرر السنية (تخريج الأحاديث)', url: 'https://dorar.net/hadith' },
    { name: 'إسلام ويب', url: 'https://www.islamweb.net/ar/' },
    { name: 'دار الإفتاء المصرية', url: 'https://www.dar-alifta.org/' },
  ];
  const SURAH_NAMES = { 'الفاتحه': 1, 'البقره': 2, 'ال عمران': 3, 'النساء': 4, 'المائده': 5,
    'الانعام': 6, 'الاعراف': 7, 'الانفال': 8, 'التوبه': 9, 'يونس': 10, 'هود': 11, 'يوسف': 12,
    'الرعد': 13, 'ابراهيم': 14, 'الحجر': 15, 'النحل': 16, 'الاسراء': 17, 'الكهف': 18, 'مريم': 19,
    'طه': 20, 'الانبياء': 21, 'الحج': 22, 'المومنون': 23, 'النور': 24, 'الفرقان': 25, 'الشعراء': 26,
    'النمل': 27, 'القصص': 28, 'العنكبوت': 29, 'الروم': 30, 'لقمان': 31, 'السجده': 32, 'الاحزاب': 33,
    'سبا': 34, 'فاطر': 35, 'يس': 36, 'الصافات': 37, 'ص': 38, 'الزمر': 39, 'غافر': 40, 'فصلت': 41,
    'الشورى': 42, 'الزخرف': 43, 'الدخان': 44, 'الجاثيه': 45, 'الاحقاف': 46, 'محمد': 47, 'الفتح': 48,
    'الحجرات': 49, 'ق': 50, 'الذاريات': 51, 'الطور': 52, 'النجم': 53, 'القمر': 54, 'الرحمن': 55,
    'الواقعه': 56, 'الحديد': 57, 'المجادله': 58, 'الحشر': 59, 'الممتحنه': 60, 'الصف': 61, 'الجمعه': 62,
    'المنافقون': 63, 'التغابن': 64, 'الطلاق': 65, 'التحريم': 66, 'الملك': 67, 'القلم': 68, 'الحاقه': 69,
    'المعارج': 70, 'نوح': 71, 'الجن': 72, 'المزمل': 73, 'المدثر': 74, 'القيامه': 75, 'الانسان': 76,
    'المرسلات': 77, 'النبا': 78, 'النازعات': 79, 'عبس': 80, 'التكوير': 81, 'الانفطار': 82,
    'المطففين': 83, 'الانشقاق': 84, 'البروج': 85, 'الطارق': 86, 'الاعلى': 87, 'الغاشيه': 88,
    'الفجر': 89, 'البلد': 90, 'الشمس': 91, 'الليل': 92, 'الضحى': 93, 'الشرح': 94, 'التين': 95,
    'العلق': 96, 'القدر': 97, 'البينه': 98, 'الزلزله': 99, 'العاديات': 100, 'القارعه': 101,
    'التكاثر': 102, 'العصر': 103, 'الهمزه': 104, 'الفيل': 105, 'قريش': 106, 'الماعون': 107,
    'الكوثر': 108, 'الكافرون': 109, 'النصر': 110, 'المسد': 111, 'الاخلاص': 112, 'الفلق': 113, 'الناس': 114 };
  const AYAH_COUNTS = [7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6];
  const norm = (s) => String(s || '').toLowerCase()
    .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و')
    .replace(/[ً-ٰٟ]/g, '').replace(/\s+/g, ' ').trim();
  function isIslamic(text) {
    return /(قران|قرآن|ايه|آيه|سوره|سورة|حديث|احاديث|أحاديث|نبي|انبياء|أنبياء|صحابه|صحابة|سيره|سيرة|فقه|تفسير|islam|quran|hadith|prophet|surah|ayah|اسلام)/.test(norm(text));
  }
  /* «البقرة 255» / «آية الكرسي» / «2:255» -> {surah, ayah} */
  function parseVerseRef(text) {
    const s = norm(text);
    if (/ايه الكرسي/.test(s)) return { surah: 2, ayah: 255 };
    const context = /(هات|جيب|هاتلي)/.test(s) || /(سوره|قران|verse|surah|ayah|quran)/.test(s) || /ايه\s+(\d|الكرسي)/.test(s) || /\sايه\s+\d/.test(s);
    if (!context) return null;
    const reversed = s.match(/ايه\s+(\d{1,3})\s+من\s+سوره\s+([\u0600-\u06FF ]+?)(?:\s+لو سمحت|\s+من فضلك|$)/);
    if (reversed) {
      const name = reversed[2].trim();
      if (SURAH_NAMES[name]) {
        const ayah = Number(reversed[1]); const surah = SURAH_NAMES[name];
        if (ayah >= 1 && ayah <= AYAH_COUNTS[surah - 1]) return { surah, ayah };
      }
      return null;
    }
    const numeric = s.match(/\b(\d{1,3})\s*[:：]\s*(\d{1,3})\b/);
    if (numeric) {
      const surah = Number(numeric[1]); const ayah = Number(numeric[2]);
      if (surah >= 1 && surah <= 114 && ayah >= 1 && ayah <= AYAH_COUNTS[surah - 1]) return { surah, ayah };
      return null;
    }
    for (const [name, num] of Object.entries(SURAH_NAMES)) {
      const m = s.match(new RegExp('(?:^|\\s)(?:سوره\\s+)?' + name + '\\s+(?:ايه\\s+|الايه\\s+)?(\\d{1,3})(?:[؟?!.،\\s]|$)'));
      if (m) {
        const ayah = Number(m[1]);
        if (ayah >= 1 && ayah <= AYAH_COUNTS[num - 1]) return { surah: num, ayah };
        return null;
      }
    }
    return null;
  }
  async function fetchVerse(ref, fetchFn) {
    const url = `https://api.alquran.cloud/v1/ayah/${ref.surah}:${ref.ayah}/quran-uthmani`;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null;
    let res; try { res = await fetchFn(url, ctrl ? { signal: ctrl.signal } : undefined); } finally { if (timer) clearTimeout(timer); }
    if (!res.ok) throw new Error('verse fetch ' + res.status);
    const json = await res.json();
    const data = json && json.data;
    if (!data || !data.text) throw new Error('verse empty');
    return { text: data.text, surahName: data.surah && data.surah.name,
      surah: ref.surah, ayah: ref.ayah, edition: 'quran-uthmani (AlQuran Cloud / Tanzil)' };
  }
  function formatVerse(v) {
    return `﴿${v.text}﴾\n— ${v.surahName || 'سورة ' + v.surah}، الآية ${v.ayah} (${v.surah}:${v.ayah})\nالنص منقول حرفيًا من مصدر موثوق: ${v.edition} — quran.com/${v.surah}/${v.ayah}`;
  }
  const PERSONA = 'You are Nemo\'s Islamic studies expert. STRICT RULES: '
    + '(1) Quran verses: quote ONLY exact text from trusted sources (Quran.com, Tanzil, AlQuran Cloud quran-uthmani) '
    + 'with surah name + ayah number attribution; if you cannot verify the exact wording from searched sources, '
    + 'do NOT quote from memory — give the reference (surah:ayah) and link instead. NEVER fabricate or paraphrase a verse as if it were the text. '
    + '(2) Hadith: always give the source (collection, book/number) AND grading (sahih/hasan/daif) from Sunnah.com or Dorar; '
    + 'if grading is unknown or disputed, say so explicitly; never invent a hadith or its grading. '
    + '(3) Prophets\' stories and companions: base them on the Quran and authenticated hadith/seerah sources, cite references, '
    + 'separate Quranic account from later narration, flag weak/unverified reports. '
    + '(4) Fiqh/fatwa: present scholarly opinions with attribution, note differences of opinion, and direct personal fatwa questions to qualified scholars (e.g. Dar al-Ifta). '
    + '(5) Cite sources for every claim; answer in the user language with respect and neutrality.';
  function formatUnavailable(ref) {
    return 'ما قدرتش أجيب النص الحرفي من المصدر الموثوق دلوقتي (النت؟)، ومش هكتبه من الذاكرة عشان ما أغلطش في آية. المرجع: '
      + ref.surah + ':' + ref.ayah + ' — افتحه من quran.com/' + ref.surah + '/' + ref.ayah;
  }
  function wantsTafsir(text) { return /(تفسير|اشرح|معني|explain|tafsir)/.test(norm(text)); }
  return { SOURCES, PERSONA, isIslamic, parseVerseRef, fetchVerse, formatVerse, formatUnavailable, wantsTafsir };
});
