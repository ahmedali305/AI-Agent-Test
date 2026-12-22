'use strict';
/* Nemo AI reminders: natural-language reminder parsing in any
   language (focus ar/en/fr/es/de), .ics export, and due-time
   formatting. Pure logic, Node-testable; the renderer owns
   storage, timers, and notifications.

   parseReminder(text, now) -> { title, dueAt } | null
     dueAt is epoch ms (like chats createdAt). `now` may be ms,
     a Date, or omitted. A reminder trigger AND a time expression
     are both required: «فكرني اشرب ميه» has intent but no time,
     so it returns null and the app can ask «امتى؟».
   detectReminderIntent(text) -> boolean (trigger only, with the
     usual how-to / cancel anti-hijack guards).
   toICS(reminders, opts) -> iCalendar string (CRLF, VALARM).
   formatDue(dueAt, now, lang) -> «بكرة 9:00 الصبح» / "tomorrow
     at 9:00 AM" / ... lang defaults to 'ar' (app default).

   Time rules worth knowing:
   - Relative («بعد ساعة», "in 30 minutes", "dans une heure",
     "en 30 minutos", "in einer Stunde") is exact: now + delta.
     Day-granular relative + a clock («بعد يومين الساعة 9»)
     lands on that date at that clock time.
   - Date with no clock defaults to 09:00 local (tonight: 20:00;
     today with 09:00 already past: now + 1 hour).
   - Clock with no date: today, or tomorrow if already past.
     A bare hour (1-12, no am/pm/الصبح/بالليل) means the NEXT
     am-or-pm occurrence («at 9» said at 10:30 -> 21:00 today);
     with an explicit future date it means morning for 6-12 and
     afternoon for 1-5 («بكرة 9» -> 09:00, «بكرة 3» -> 15:00).
   - Weekday: next occurrence; today counts if the time is still
     ahead, otherwise it rolls a week («الجمعة الجاية» said on
     Friday also rolls a week). Explicit today + a past fixed
     time returns null instead of silently moving the day. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoReminders = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const BL = '(?<![\\p{L}\\p{N}])'; // left word boundary (Arabic-safe)
  const BR = '(?![\\p{L}\\p{N}])';

  /* Normalization like video.js/intent.js (Arabic إ/ة/ى, accents,
     Arabic-Indic digits), but keeping an index map back into the
     original string so the title can be cut out of the user's own
     words, spelling and casing intact. */
  function normalizeWithMap(text) {
    const orig = String(text || '');
    let out = '';
    const map = [];
    for (let i = 0; i < orig.length; i += 1) {
      let ch = orig[i];
      const code = ch.charCodeAt(0);
      if (code >= 0x660 && code <= 0x669) ch = String(code - 0x660);
      else if (code >= 0x6f0 && code <= 0x6f9) ch = String(code - 0x6f0);
      else if ((code >= 0x64b && code <= 0x652) || code === 0x670 || code === 0x640) continue;
      else if ('إأآٱ'.includes(ch)) ch = 'ا';
      else if (ch === 'ة') ch = 'ه';
      else if (ch === 'ى' || ch === 'ئ') ch = 'ي';
      else if (ch === 'ؤ') ch = 'و';
      else if (ch === 'ß') ch = 'ss';
      else if (ch === 'œ' || ch === 'Œ') ch = 'oe';
      else if (ch === 'æ' || ch === 'Æ') ch = 'ae';
      else if (ch === 'ı') ch = 'i';
      else if (ch === '’' || ch === '‘') ch = "'";
      else {
        ch = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .normalize('NFC').toLowerCase();
      }
      for (const c of ch) { out += c; map.push(i); }
    }
    return { text: out, map };
  }
  function normalizeText(text) { return normalizeWithMap(text).text; }

  /* Spelled-out numbers (normalized spellings), ar/en/fr/es/de. */
  const NUMBER_WORDS = {
    'واحد': 1, 'واحده': 1, 'اتنين': 2, 'اثنين': 2, 'اثنتين': 2,
    'تلاته': 3, 'ثلاثه': 3, 'ثلاث': 3, 'اربعه': 4, 'اربع': 4,
    'خمسه': 5, 'خمس': 5, 'سته': 6, 'ست': 6, 'سبعه': 7, 'سبع': 7,
    'تمانيه': 8, 'ثمانيه': 8, 'ثمان': 8, 'تسعه': 9, 'تسع': 9,
    'عشره': 10, 'عشر': 10, 'حداشر': 11, 'اتناشر': 12, 'اثناشر': 12,
    'تلتاشر': 13, 'اربعتاشر': 14, 'خمستاشر': 15, 'ستاشر': 16,
    'سبعتاشر': 17, 'تمنتاشر': 18, 'تسعتاشر': 19, 'عشرين': 20,
    'ثلاثين': 30, 'تلاتين': 30, 'اربعين': 40, 'خمسين': 50,
    'ستين': 60, 'سبعين': 70, 'تمانين': 80, 'تسعين': 90,
    a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
    seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
    seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
    thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
    eighty: 80, ninety: 90,
    un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, sept: 7,
    huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13,
    quatorze: 14, quinze: 15, seize: 16, vingt: 20, trente: 30,
    quarante: 40, cinquante: 50, soixante: 60,
    una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6,
    siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12,
    trece: 13, catorce: 14, quince: 15, dieciseis: 16, veinte: 20,
    treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60,
    ein: 1, eine: 1, einer: 1, einem: 1, einen: 1, eins: 1,
    zwei: 2, drei: 3, vier: 4, funf: 5, sechs: 6, sieben: 7,
    acht: 8, neun: 9, zehn: 10, elf: 11, zwolf: 12, dreizehn: 13,
    vierzehn: 14, funfzehn: 15, sechzehn: 16, siebzehn: 17,
    achtzehn: 18, neunzehn: 19, zwanzig: 20, dreissig: 30,
    vierzig: 40, funfzig: 50, sechzig: 60,
  };
  const NUM_WORD_RE = Object.keys(NUMBER_WORDS)
    .sort((a, b) => b.length - a.length).join('|');
  /* A number: digits, one word, or a compound («خمسة وعشرين»,
     "twenty five", "vingt cinq" all sum to 25). */
  const NUM_PHRASE_RE = `(?:\\d+(?:[.,]\\d+)?|(?:${NUM_WORD_RE})(?:[ -](?:و)?(?:${NUM_WORD_RE}))?)`;
  function numberValue(phrase) {
    const p = String(phrase || '').trim();
    if (/^\d/.test(p)) return parseFloat(p.replace(',', '.'));
    return p.split(/[ -]+/).reduce((sum, w) => {
      const bare = (w.length > 2 && w[0] === 'و' && !(w in NUMBER_WORDS))
        ? w.slice(1) : w;
      return sum + (NUMBER_WORDS[bare] || 0);
    }, 0);
  }

  /* ---- reminder trigger -------------------------------------- */
  const TRIGGERS = [
    { lang: 'ar', re: new RegExp(`${BL}(?:و|ف)?(?:فكرني|فكرنا|تفكرني|ذكرني|نبهني|تنبهني)${BR}`, 'u') },
    { lang: 'ar', re: new RegExp(`${BL}(?:اعمل|حط|ضيف|انشي|عايز|عاوز|محتاج)(?:\\s+لي|لي)?\\s+تذكير${BR}`, 'u') },
    { lang: 'ar', re: new RegExp(`(?:^|\\s)تذكير\\s*[:：]`, 'u') },
    { lang: 'en', re: new RegExp(`${BL}(?:remind\\s+(?:me|us)|set\\s+(?:me\\s+)?(?:a\\s+)?reminder|(?:create|add|make)\\s+(?:a\\s+)?reminder|reminder\\s*(?::|to\\b|for\\b)|don'?t\\s+let\\s+me\\s+forget|do\\s+not\\s+let\\s+me\\s+forget|ping\\s+me|nudge\\s+me)${BR}`, 'u') },
    { lang: 'fr', re: new RegExp(`${BL}(?:rappelle[\\s-]moi|rappelez[\\s-]moi|(?:mets|mettre|cree|ajoute)\\s+(?:un\\s+)?rappel|rappel\\s*(?::|de\\b))${BR}`, 'u') },
    { lang: 'es', re: new RegExp(`${BL}(?:recuerdame|acuerdame|(?:pon|crea|anade|agrega)\\s+(?:un\\s+)?recordatorio|recordatorio\\s*(?::|de\\b|para\\b))${BR}`, 'u') },
    { lang: 'de', re: new RegExp(`${BL}(?:erinnere\\s+mich|erinner\\s+mich|erinnere\\s+uns|(?:stell|stelle|erstelle|setze|lege)\\s+(?:eine\\s+)?erinnerung|erinnerung\\s*:)${BR}`, 'u') },
    /* A few more languages for free; time words below stay ar/en/fr/es/de. */
    { lang: 'it', re: new RegExp(`${BL}ricordami${BR}`, 'u') },
    { lang: 'pt', re: new RegExp(`${BL}(?:lembra[\\s-]me|me\\s+lembra)${BR}`, 'u') },
    { lang: 'tr', re: new RegExp(`${BL}hatirlat${BR}`, 'u') },
    { lang: 'ru', re: new RegExp(`${BL}напомни${BR}`, 'u') },
    { lang: 'nl', re: new RegExp(`${BL}herinner\\s+(?:me|mij)${BR}`, 'u') },
  ];
  const REMINDER_NOUN_RE = /(تذكير|\breminder\b|\brappel\b|\brecordatorio\b|\berinnerung\b)/u;
  const CANCEL_RE = new RegExp(
    `${BL}(?:الغي|امسح|احذف|شيل|cancel|delete|remove|annule|supprime|cancela|elimina|borra|losche|entferne|storniere)${BR}[^.]{0,24}?${REMINDER_NOUN_RE.source}`, 'u');
  const HOWTO_PHRASE_RE = /(\bhow to\b|\bcomment (?:faire|creer)\b|\bcomo (?:hacer|crear)\b|\bwie man\b|(?:ازاي|كيف)\s+(?:اعمل|انشي|اضيف))/u;
  const MEANING_RE = /(معنى|بالانجليزي|بالعربي|ترجم|\bmeaning\b|\btranslate\b|signifie|significa|bedeutet)/u;
  const HOWTO_START_RE = /^[¿¡\s]*(?:(?:how|what|comment|como|wie)\b|(?:ازاي|كيف)(?:\s|$))/u;
  const EXPLAIN_START_RE = /^[¿¡\s]*(?:(?:اشرح|علمني|عرفني)(?:\s|$)|(?:explain|describe|teach me|explique|explica|erklar\w*)\b)/u;

  function findTrigger(s) {
    let best = null;
    for (const t of TRIGGERS) {
      const m = t.re.exec(s);
      if (m && (!best || m.index < best.start)) {
        best = { start: m.index, end: m.index + m[0].length, lang: t.lang };
      }
    }
    return best;
  }
  function detectReminderIntent(text) {
    const s = normalizeText(text).trim();
    if (!s) return false;
    const trigger = findTrigger(s);
    if (!trigger) return false;
    /* «الغي التذكير» cancels; «فكرني بكرة امسح التذكير القديم» is
       a reminder whose task is deleting, so only a cancel that
       comes before the trigger blocks creation. */
    const cancel = CANCEL_RE.exec(s);
    if (cancel && cancel.index < trigger.start) return false;
    /* Anti-hijack: «ازاي اعمل تذكير؟» / "how do I set a reminder"
       is a question about reminders, not a reminder. A greeting
       («كيف حالك، فكرني بكرة») still creates one. */
    if (MEANING_RE.test(s)) return false;
    if (HOWTO_PHRASE_RE.test(s)) return false;
    if (HOWTO_START_RE.test(s) && REMINDER_NOUN_RE.test(s)) return false;
    if (EXPLAIN_START_RE.test(s)) return false;
    return true;
  }

  /* ---- relative time («بعد ساعة», "in 30 minutes") ------------ */
  const UNITS = {
    'ثانيه': ['sec', 1], 'ثواني': ['sec', 1], 'ثوان': ['sec', 1],
    'ثانيتين': ['sec', 2], seconds: ['sec', 1], second: ['sec', 1],
    secs: ['sec', 1], sec: ['sec', 1], secondes: ['sec', 1],
    seconde: ['sec', 1], segundos: ['sec', 1], segundo: ['sec', 1],
    sekunden: ['sec', 1], sekunde: ['sec', 1],
    'دقيقه': ['min', 1], 'دقائق': ['min', 1], 'دقايق': ['min', 1],
    'دقيقتين': ['min', 2], minutes: ['min', 1], minute: ['min', 1],
    mins: ['min', 1], min: ['min', 1], minutos: ['min', 1],
    minuto: ['min', 1], minuten: ['min', 1],
    'ساعه': ['hour', 1], 'ساعات': ['hour', 1], 'ساعتين': ['hour', 2],
    hours: ['hour', 1], hour: ['hour', 1], hrs: ['hour', 1],
    hr: ['hour', 1], heures: ['hour', 1], heure: ['hour', 1],
    horas: ['hour', 1], hora: ['hour', 1], stunden: ['hour', 1],
    stunde: ['hour', 1],
    'يوم': ['day', 1], 'ايام': ['day', 1], 'يومين': ['day', 2],
    'يومان': ['day', 2], days: ['day', 1], day: ['day', 1],
    jours: ['day', 1], jour: ['day', 1], dias: ['day', 1],
    dia: ['day', 1], tage: ['day', 1], tag: ['day', 1],
    tagen: ['day', 1],
    'اسبوع': ['week', 1], 'اسابيع': ['week', 1], 'اسبوعين': ['week', 2],
    weeks: ['week', 1], week: ['week', 1], semaines: ['week', 1],
    semaine: ['week', 1], semanas: ['week', 1], semana: ['week', 1],
    wochen: ['week', 1], woche: ['week', 1],
    'شهر': ['month', 1], 'شهور': ['month', 1], 'اشهر': ['month', 1],
    'شهرين': ['month', 2], months: ['month', 1], month: ['month', 1],
    mois: ['month', 1], meses: ['month', 1], mes: ['month', 1],
    monate: ['month', 1], monat: ['month', 1], monaten: ['month', 1],
    'سنه': ['year', 1], 'سنين': ['year', 1], 'سنوات': ['year', 1],
    'سنتين': ['year', 2], years: ['year', 1], year: ['year', 1],
    ans: ['year', 1], an: ['year', 1], annees: ['year', 1],
    annee: ['year', 1], anos: ['year', 1], ano: ['year', 1],
    jahre: ['year', 1], jahr: ['year', 1], jahren: ['year', 1],
  };
  const UNIT_RE = Object.keys(UNITS).sort((a, b) => b.length - a.length).join('|');
  const UNIT_MS = { sec: 1e3, min: 6e4, hour: 36e5, day: 864e5, week: 6048e5 };
  const HALF_WORDS = { 'نص': 30, 'نصف': 30, 'ربع': 15, 'تلت': 20, 'ثلث': 20 };

  /* Scan «ساعة ونص» / "an hour and a half" style component chains
     starting at pos. Returns {ms, months, dayGranular, end} | null. */
  function scanRelative(s, pos) {
    let ms = 0;
    let months = 0;
    let dayGranular = true;
    let end = pos;
    let count = 0;
    const compRe = new RegExp(
      '^\\s*(?:(?:و|and|et|y|und)\\s*)?(?:'
      + '(anderthalb)\\s+(?:stunden|stunde)'
      + `|(نص|نصف|ربع|تلت|ثلث)\\s+ساعه`
      + '|(half\\s+an?|une?\\s+demi|demi|media|halbe[rn]?)\\s*[- ]\\s*(?:hour|heure|hora|stunde)'
      + `|(${NUM_PHRASE_RE})?\\s*-?\\s*(${UNIT_RE})${BR}`
      + '|(نص|نصف|ربع|تلت|ثلث|a half|half|demie|media)'
      + ')', 'u');
    while (count < 4) {
      const m = compRe.exec(s.slice(end));
      if (!m) break;
      const [whole, anderthalb, arHalfHour, halfHour, num, unit, arHalfAlone] = m;
      if (arHalfAlone && count === 0) break; // «بعد نص» alone is incomplete
      if (anderthalb) { ms += 90 * 6e4; dayGranular = false; }
      else if (arHalfHour) { ms += HALF_WORDS[arHalfHour] * 6e4; dayGranular = false; }
      else if (halfHour) { ms += 30 * 6e4; dayGranular = false; }
      else if (arHalfAlone) { ms += (HALF_WORDS[arHalfAlone] || 30) * 6e4; dayGranular = false; }
      else {
        const [kind, mult] = UNITS[unit];
        const n = num ? numberValue(num) : mult;
        if (!(n > 0)) return null;
        if (kind === 'month') months += n;
        else if (kind === 'year') months += n * 12;
        else ms += n * UNIT_MS[kind];
        if (kind === 'sec' || kind === 'min' || kind === 'hour') dayGranular = false;
      }
      end += whole.length;
      count += 1;
    }
    if (!count || (ms <= 0 && months <= 0)) return null;
    if (months > 120 || ms > 10 * 365.25 * 864e5) return { invalid: true };
    return { ms, months, dayGranular, end };
  }
  function findRelative(s) {
    const markerRe = new RegExp(`${BL}(?:بعد|كمان|خلال|in|dans|dentro\\s+de|en)\\s+`, 'gu');
    let m;
    while ((m = markerRe.exec(s))) {
      const scanned = scanRelative(s, m.index + m[0].length);
      if (scanned) return { start: m.index, ...scanned };
    }
    /* "30 minutes from now" / «ساعة من دلوقتي» */
    const fromNow = new RegExp(
      `${BL}(${NUM_PHRASE_RE})?\\s*-?\\s*(${UNIT_RE})\\s+(?:from\\s+now|من\\s+(?:دلوقتي|الان))${BR}`, 'u')
      .exec(s);
    if (fromNow) {
      const scanned = scanRelative(s, fromNow.index);
      if (scanned) return { ...scanned, start: fromNow.index, end: fromNow.index + fromNow[0].length };
    }
    return null;
  }

  /* ---- clock time --------------------------------------------- */
  const QUALIFIER_WORDS = {
    'الصبح': 'am', 'صباحا': 'am', 'صباح': 'am', 'الفجر': 'am', 'فجرا': 'am',
    'بالليل': 'pm', 'مساء': 'pm', 'ليلا': 'pm', 'الليل': 'pm',
    'العصر': 'pm', 'عصرا': 'pm', 'المغرب': 'pm', 'مغربا': 'pm',
    'الظهر': 'noon', 'الضهر': 'noon', 'ظهرا': 'noon',
    am: 'am', 'a.m.': 'am', pm: 'pm', 'p.m.': 'pm',
    morning: 'am', evening: 'pm', afternoon: 'pm', night: 'pm',
    'du matin': 'am', 'du soir': 'pm', 'de la manana': 'am',
    'de la tarde': 'pm', 'de la noche': 'pm',
    morgens: 'am', abends: 'pm', nachmittags: 'pm', mittags: 'noon',
  };
  const QUAL_RE = Object.keys(QUALIFIER_WORDS)
    .sort((a, b) => b.length - a.length).join('|');
  const AR_MINUTES = {
    'ونص': 30, 'وربع': 15, 'وتلت': 20, 'وخمسه': 5, 'وعشره': 10,
    'الا ربع': -15, 'الا تلت': -20, 'الا خمسه': -5, 'الا عشره': -10,
  };
  const AR_MIN_RE = Object.keys(AR_MINUTES).sort((a, b) => b.length - a.length).join('|');

  function clockCandidate(start, end, hour, minute, qualifier) {
    let total = hour * 60 + minute;
    if (total < 0) total += 12 * 60; // «12 الا ربع» -> 11:45
    const h = Math.floor(total / 60);
    const min = total % 60;
    if (h > 24 || (h === 24 && min > 0)) return null;
    return {
      start, end, hour: h, minute: min, qualifier: qualifier || null,
      bare: !qualifier && h >= 1 && h <= 12,
    };
  }
  function findClock(s) {
    /* A broken HH:MM («25:00») is an attempted time: fail the
       parse so the app asks, instead of silently using 09:00. */
    const broken = /\b(\d{1,2}):(\d{2})\b/g;
    let bm;
    while ((bm = broken.exec(s))) {
      if (Number(bm[1]) > 24 || Number(bm[2]) > 59) return { invalid: true };
    }
    const found = [];
    const push = (c) => { if (c) found.push(c); };
    const qualOf = (w) => (w ? QUALIFIER_WORDS[w.trim()] || null : null);
    let m;
    /* HH:MM, optionally preceded by الساعة/at/à/a las/um */
    const colonRe = new RegExp(
      `(?:${BL}(?:الساعه|at|a las|las|a|um)\\s+)?${BL}(\\d{1,2}):([0-5]\\d)(?::[0-5]\\d)?\\s*(${QUAL_RE})?${BR}`, 'gu');
    while ((m = colonRe.exec(s))) {
      push(clockCandidate(m.index, m.index + m[0].length,
        Number(m[1]), Number(m[2]), qualOf(m[3])));
    }
    /* German 9.30 Uhr / الساعة 9.30 (a bare 9.30 stays a date/decimal) */
    const dotRe = new RegExp(
      `(?:${BL}(?:الساعه|at|a las|um)\\s+|${BL})(\\d{1,2})\\.([0-5]\\d)(?:\\s*uhr)?${BR}`, 'gu');
    while ((m = dotRe.exec(s))) {
      if (!/uhr|الساعه|at|a las|um/.test(m[0])) continue;
      push(clockCandidate(m.index, m.index + m[0].length,
        Number(m[1]), Number(m[2]), null));
    }
    /* French 9h / 9h30 / à 9h */
    const hRe = new RegExp(`(?:${BL}a\\s+)?${BL}(\\d{1,2})h([0-5]\\d)?${BR}`, 'gu');
    while ((m = hRe.exec(s))) {
      push(clockCandidate(m.index, m.index + m[0].length,
        Number(m[1]), Number(m[2] || 0), null));
    }
    /* Marker + hour: الساعة 9 / الساعة تسعة / at nine / a las 9 / um 9 */
    const markerRe = new RegExp(
      `${BL}(?:الساعه|at|a las|las|um)\\s+(?:ال)?(\\d{1,2}|${NUM_WORD_RE})(?:\\s*(?:uhr|heures?|o'clock))?\\s*(${AR_MIN_RE})?\\s*(${QUAL_RE})?${BR}`, 'gu');
    while ((m = markerRe.exec(s))) {
      const hour = /^\d/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1]];
      if (hour === undefined || hour > 24) continue;
      push(clockCandidate(m.index, m.index + m[0].length, hour,
        m[2] ? AR_MINUTES[m[2]] : 0, qualOf(m[3])));
    }
    const markerDigitRe = new RegExp(
      `${BL}a\\s+(\\d{1,2})(?:\\s*(?:uhr|heures?))?\\s*(${QUAL_RE})?${BR}`, 'gu');
    while ((m = markerDigitRe.exec(s))) {
      push(clockCandidate(m.index, m.index + m[0].length,
        Number(m[1]), 0, qualOf(m[2])));
    }
    /* Suffix hour: 9 Uhr / neun Uhr / neuf heures (et demie) / 9 o'clock */
    const suffixRe = new RegExp(
      `${BL}(\\d{1,2}|${NUM_WORD_RE})\\s*(?:heures?|uhr|o'clock|oclock)`
      + `\\s*(et demie|et quart|moins le quart)?\\s*(${QUAL_RE})?${BR}`, 'gu');
    while ((m = suffixRe.exec(s))) {
      const hour = /^\d/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1]];
      if (hour === undefined || hour > 24) continue;
      const extra = m[2] === 'et demie' ? 30 : m[2] === 'et quart' ? 15
        : m[2] === 'moins le quart' ? -15 : 0;
      push(clockCandidate(m.index, m.index + m[0].length, hour, extra, qualOf(m[3])));
    }
    /* Spanish nueve y media / y cuarto / menos cuarto */
    const esRe = new RegExp(
      `${BL}(${NUM_WORD_RE})\\s+(y media|y cuarto|menos cuarto)\\s*(${QUAL_RE})?${BR}`, 'gu');
    while ((m = esRe.exec(s))) {
      const hour = NUMBER_WORDS[m[1]];
      if (hour === undefined || hour > 12) continue;
      const extra = m[2] === 'y media' ? 30 : m[2] === 'y cuarto' ? 15 : -15;
      push(clockCandidate(m.index, m.index + m[0].length, hour, extra, qualOf(m[3])));
    }
    /* English half/quarter past/to nine; German halb zehn (= 9:30),
       viertel nach/vor neun */
    const pastToRe = new RegExp(
      `${BL}(half|quarter)\\s+(past|to)\\s+(\\d{1,2}|${NUM_WORD_RE})${BR}`, 'gu');
    while ((m = pastToRe.exec(s))) {
      const hour = /^\d/.test(m[3]) ? Number(m[3]) : NUMBER_WORDS[m[3]];
      if (hour === undefined || hour > 12) continue;
      const extra = (m[1] === 'half' ? 30 : 15) * (m[2] === 'to' ? -1 : 1);
      push(clockCandidate(m.index, m.index + m[0].length, hour, extra, null));
    }
    const halbRe = new RegExp(`${BL}halb\\s+(${NUM_WORD_RE})${BR}`, 'gu');
    while ((m = halbRe.exec(s))) {
      const hour = NUMBER_WORDS[m[1]];
      if (hour === undefined || hour > 12) continue;
      push(clockCandidate(m.index, m.index + m[0].length, hour, -30, null));
    }
    const viertelRe = new RegExp(
      `${BL}viertel\\s+(nach|vor)\\s+(${NUM_WORD_RE})${BR}`, 'gu');
    while ((m = viertelRe.exec(s))) {
      const hour = NUMBER_WORDS[m[2]];
      if (hour === undefined || hour > 12) continue;
      push(clockCandidate(m.index, m.index + m[0].length, hour,
        m[1] === 'nach' ? 15 : -15, null));
    }
    /* Arabic/Egyptian: 9 الصبح, تسعة ونص بالليل, 9 الا ربع, 9pm */
    const arRe = new RegExp(
      `${BL}(\\d{1,2}|${NUM_WORD_RE})(?:\\s*(${AR_MIN_RE}))?\\s+(${QUAL_RE})${BR}`, 'gu');
    while ((m = arRe.exec(s))) {
      const hour = /^\d/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1]];
      if (hour === undefined || hour > 24) continue;
      push(clockCandidate(m.index, m.index + m[0].length, hour,
        m[2] ? AR_MINUTES[m[2]] : 0, qualOf(m[3])));
    }
    const arMinRe = new RegExp(
      `${BL}(\\d{1,2}|${NUM_WORD_RE})\\s*(${AR_MIN_RE})(?:\\s+(${QUAL_RE}))?${BR}`, 'gu');
    while ((m = arMinRe.exec(s))) {
      const hour = /^\d/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1]];
      if (hour === undefined || hour > 12) continue;
      push(clockCandidate(m.index, m.index + m[0].length, hour,
        AR_MINUTES[m[2]], qualOf(m[3])));
    }
    const ampmRe = new RegExp(
      `${BL}(\\d{1,2})\\s*(am|pm|a\\.m\\.|p\\.m\\.)${BR}`, 'gu');
    while ((m = ampmRe.exec(s))) {
      push(clockCandidate(m.index, m.index + m[0].length,
        Number(m[1]), 0, qualOf(m[2])));
    }
    if (!found.length) return null;
    found.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
    return found[0];
  }

  /* Daypart alone («بكرة الصبح», "tomorrow evening"): a default
     hour, and an am/pm qualifier for a bare clock next to it. */
  const DAYPARTS = [
    { re: 'نص الليل|منتصف الليل|midnight|minuit|medianoche|mitternacht', hour: 0, qualifier: 'am' },
    { re: 'بعد الظهر', hour: 15, qualifier: 'pm' },
    { re: 'الضهر|الظهر|ظهرا|noon|midday|midi|mediodia|mittag', hour: 12, qualifier: 'noon' },
    { re: 'الفجر|فجرا', hour: 5, qualifier: 'am' },
    { re: 'الصبح|صباحا|في الصباح|الصباح|morning|matin|por la manana|morgens', hour: 9, qualifier: 'am' },
    { re: 'العصر|عصرا|afternoon|apres-midi|por la tarde|nachmittag', hour: 15, qualifier: 'pm' },
    { re: 'المغرب|مغربا', hour: 18, qualifier: 'pm' },
    { re: 'بالليل|في الليل|مساء|في المساء|المساء|ليلا|evening|soir|por la noche|abend', hour: 20, qualifier: 'pm' },
  ];
  function findDaypart(s, exclude) {
    let best = null;
    for (const d of DAYPARTS) {
      const re = new RegExp(`${BL}(?:${d.re})${BR}`, 'gu');
      let m;
      while ((m = re.exec(s))) {
        const cand = {
          start: m.index, end: m.index + m[0].length,
          hour: d.hour, qualifier: d.qualifier,
        };
        if (exclude && cand.start < exclude.end && exclude.start < cand.end) continue;
        if (!best || cand.start < best.start) best = cand;
      }
    }
    return best;
  }

  /* ---- dates --------------------------------------------------- */
  const MONTHS = {
    'يناير': 1, 'فبراير': 2, 'مارس': 3, 'ابريل': 4, 'مايو': 5,
    'يونيو': 6, 'يوليو': 7, 'اغسطس': 8, 'سبتمبر': 9, 'اكتوبر': 10,
    'نوفمبر': 11, 'ديسمبر': 12, 'كانون الثاني': 1, 'شباط': 2,
    'اذار': 3, 'نيسان': 4, 'ايار': 5, 'حزيران': 6, 'تموز': 7,
    'اب': 8, 'ايلول': 9, 'تشرين الاول': 10, 'تشرين الثاني': 11,
    'كانون الاول': 12,
    january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
    july: 7, august: 8, september: 9, october: 10, november: 11,
    december: 12, jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7,
    aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
    janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6,
    juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11,
    decembre: 12,
    enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6,
    julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10,
    noviembre: 11, diciembre: 12,
    januar: 1, februar: 2, marz: 3, juni: 6, juli: 7,
    oktober: 10, dezember: 12,
  };
  const MONTH_RE = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');
  const WEEKDAYS = {
    'الاحد': 0, 'الحد': 0, 'الاثنين': 1, 'الاتنين': 1,
    'الثلاثاء': 2, 'التلات': 2, 'الاربعاء': 3, 'الاربع': 3,
    'الخميس': 4, 'الجمعه': 5, 'جمعه': 5, 'السبت': 6,
    sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4,
    friday: 5, saturday: 6, sun: 0, mon: 1, tue: 2, tues: 2,
    wed: 3, thu: 4, thur: 4, fri: 5, sat: 6,
    dimanche: 0, lundi: 1, mardi: 2, mercredi: 3, jeudi: 4,
    vendredi: 5, samedi: 6,
    domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4,
    viernes: 5, sabado: 6,
    sonntag: 0, montag: 1, dienstag: 2, mittwoch: 3,
    donnerstag: 4, freitag: 5, samstag: 6, sonnabend: 6,
  };
  const WEEKDAY_RE = Object.keys(WEEKDAYS).sort((a, b) => b.length - a.length).join('|');
  const OFFSETS = [
    { re: 'بعد بكره|بعد غد|day after tomorrow|apres-demain|pasado manana|ubermorgen', days: 2 },
    { re: "الليله|tonight|ce soir|esta noche|heute abend|heute nacht", days: 0, tonight: true },
    { re: "الاسبوع الجاي|الاسبوع القادم|next week|semaine prochaine|semana que viene|proxima semana|nachste woche|kommende woche", days: 7 },
    { re: 'الشهر الجاي|الشهر القادم|next month|mois prochain|mes que viene|proximo mes|nachsten monat|nachster monat', months: 1 },
    { re: "النهارده|اليوم|today|aujourd'hui|hoy|heute|esta manana|ce matin", days: 0 },
    { re: 'بكره|غدا|tomorrow|demain|manana|morgen', days: 1 },
  ];

  function validDay(year, month, day) {
    if (month < 1 || month > 12 || day < 1 || day > 31) return false;
    const d = new Date(year, month - 1, day);
    return d.getFullYear() === year && d.getMonth() === month - 1
      && d.getDate() === day;
  }
  function findDates(s) {
    const found = [];
    let m;
    const isoRe = new RegExp(`${BL}(\\d{4})[/.-](\\d{1,2})[/.-](\\d{1,2})${BR}`, 'gu');
    while ((m = isoRe.exec(s))) {
      const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
      if (validDay(y, mo, d)) {
        found.push({ start: m.index, end: m.index + m[0].length, kind: 'explicit', year: y, month: mo, day: d, hasYear: true });
      }
    }
    /* 25/12[/2026] — day first (ar/fr/es/de); swap only if the
       day-first reading is impossible (12/25). */
    const numRe = new RegExp(`${BL}(\\d{1,2})([/.-])(\\d{1,2})(?:\\2(\\d{2,4}))?${BR}`, 'gu');
    while ((m = numRe.exec(s))) {
      let day = Number(m[1]);
      let month = Number(m[3]);
      if (month > 12 && day <= 12 && m[2] !== '.') { const t = day; day = month; month = t; }
      let year = m[4] ? Number(m[4]) : null;
      if (year !== null && year < 100) year += 2000;
      if (validDay(year || 2024, month, day)) {
        found.push({ start: m.index, end: m.index + m[0].length, kind: 'explicit', year, month, day, hasYear: year !== null });
      }
    }
    const dayMonthRe = new RegExp(
      `${BL}(?:يوم\\s+)?(\\d{1,2})(?:st|nd|rd|th|er|º|\\.)?\\s+(?:من\\s+|de\\s+)?(${MONTH_RE})(?:\\s+(?:de\\s+)?(\\d{4}))?${BR}`, 'gu');
    while ((m = dayMonthRe.exec(s))) {
      const day = Number(m[1]);
      const month = MONTHS[m[2]];
      const year = m[3] ? Number(m[3]) : null;
      if (validDay(year || 2024, month, day)) {
        found.push({ start: m.index, end: m.index + m[0].length, kind: 'explicit', year, month, day, hasYear: year !== null });
      }
    }
    const monthDayRe = new RegExp(
      `${BL}(${MONTH_RE})\\s+(?:يوم\\s+)?(\\d{1,2})(?:st|nd|rd|th|er|º)?(?:\\s*,?\\s*(\\d{4}))?${BR}`, 'gu');
    while ((m = monthDayRe.exec(s))) {
      const month = MONTHS[m[1]];
      const day = Number(m[2]);
      const year = m[3] ? Number(m[3]) : null;
      if (validDay(year || 2024, month, day)) {
        found.push({ start: m.index, end: m.index + m[0].length, kind: 'explicit', year, month, day, hasYear: year !== null });
      }
    }
    const domRe = new RegExp(
      `${BL}(?:يوم|on the|el dia|dia|le|am)\\s+(\\d{1,2})(?:st|nd|rd|th|er|º|\\.)?${BR}`, 'gu');
    while ((m = domRe.exec(s))) {
      const day = Number(m[1]);
      if (day >= 1 && day <= 31) {
        found.push({ start: m.index, end: m.index + m[0].length, kind: 'dayOfMonth', day });
      }
    }
    const ordinalRe = new RegExp(`${BL}(\\d{1,2})(?:st|nd|rd|th)${BR}`, 'gu');
    while ((m = ordinalRe.exec(s))) {
      const day = Number(m[1]);
      if (day >= 1 && day <= 31) {
        found.push({ start: m.index, end: m.index + m[0].length, kind: 'dayOfMonth', day });
      }
    }
    const weekdayRe = new RegExp(
      `${BL}(?:(يوم|on|le|el|am|next|proximo|proxima|nachsten|nachste|this|ce|este|diesen)\\s+)?`
      + `(${WEEKDAY_RE})`
      + `(?:\\s+(الجاي|الجايه|القادم|القادمه|اللي جاي|اللي جايه|prochain|prochaine|proximo|proxima|دي|ده))?${BR}`, 'gu');
    while ((m = weekdayRe.exec(s))) {
      const before = m[1] || '';
      const after = m[3] || '';
      const isNext = /next|proxim|nachst|الجاي|القادم|اللي جاي/.test(before + ' ' + after);
      const isThis = /this|ce|este|diesen|دي|ده/.test(before + ' ' + after);
      found.push({
        start: m.index, end: m.index + m[0].length, kind: 'weekday',
        weekday: WEEKDAYS[m[2]], next: isNext, this: isThis && !isNext,
      });
    }
    for (const o of OFFSETS) {
      const re = new RegExp(`${BL}(?:${o.re})${BR}`, 'gu');
      while ((m = re.exec(s))) {
        found.push({
          start: m.index, end: m.index + m[0].length, kind: 'offset',
          days: o.days || 0, months: o.months || 0, tonight: !!o.tonight,
        });
      }
    }
    /* The longest (most specific) overlapping span wins — «بعد
       بكرة» over «بكرة», «25 décembre» over «le 25» — then the
       primary date is the earliest accepted one. */
    found.sort((a, b) => (b.end - b.start) - (a.end - a.start) || a.start - b.start);
    const accepted = [];
    for (const d of found) {
      if (accepted.some((a) => d.start < a.end && a.start < d.end)) continue;
      accepted.push(d);
    }
    return accepted.sort((a, b) => a.start - b.start);
  }

  /* A bare hour hugging the date/trigger: «بكرة 9 اشرب»,
     "tomorrow 9 ...", «9 بكرة». Guarded against quantities
     («بكرة 2 لتر ميه» is two litres, not 02:00). */
  const MEASURE_WORDS = new Set(('لتر كيلو جرام مره مرات حبه حبات قرص اقراص كوب اكواب '
    + 'صفحه صفحات كتاب كتب دقيقه دقايق ساعه ساعات يوم ايام اسبوع شهر سنه متر سم دولار جنيه يورو '
    + 'liters litres kilos times pages minutes hours days litros veces paginas minutos horas '
    + 'fois heures mal seiten minuten stunden meter').split(' '));
  function bareHourNear(s, span, allowSpelled) {
    const after = new RegExp(
      `^\\s*[,،]?\\s*(\\d{1,2})${BR}\\s*(\\S+)?`, 'u').exec(s.slice(span.end));
    if (after) {
      const hour = Number(after[1]);
      const nextWord = (after[2] || '').replace(/[^\p{L}\p{N}]/gu, '');
      if (hour >= 1 && hour <= 24 && !MEASURE_WORDS.has(nextWord)) {
        const start = span.end + after[0].indexOf(after[1]);
        return clockCandidate(start, start + after[1].length, hour, 0, null);
      }
    }
    if (allowSpelled) {
      const spelled = new RegExp(
        `^\\s*[,،]?\\s*(${NUM_WORD_RE})${BR}\\s*(\\S+)?`, 'u').exec(s.slice(span.end));
      if (spelled && /[\u0600-\u06ff]/.test(spelled[1])) {
        const hour = NUMBER_WORDS[spelled[1]];
        const nextWord = (spelled[2] || '').replace(/[^\p{L}\p{N}]/gu, '');
        if (hour >= 1 && hour <= 12 && !MEASURE_WORDS.has(nextWord)) {
          const start = span.end + spelled[0].indexOf(spelled[1]);
          return clockCandidate(start, start + spelled[1].length, hour, 0, null);
        }
      }
    }
    const before = new RegExp(`(\\d{1,2})\\s*$`, 'u')
      .exec(s.slice(0, span.start));
    if (before) {
      const hour = Number(before[1]);
      const start = span.start - before[0].length;
      const prevChar = start > 0 ? s[start - 1] : ' ';
      if (hour >= 1 && hour <= 24 && !/[\p{L}\p{N}:]/u.test(prevChar)) {
        return clockCandidate(start, start + before[1].length, hour, 0, null);
      }
    }
    return null;
  }

  /* ---- combining date + clock ---------------------------------- */
  function atTime(date, hour, minute) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(),
      hour, minute, 0, 0);
    return d.getTime();
  }
  function addDays(date, days) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days,
      date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds());
    return d;
  }
  function addMonths(date, months) {
    const day = date.getDate();
    const d = new Date(date.getFullYear(), date.getMonth() + months, 1,
      date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds());
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
    return d;
  }
  /* Fixed hour from a qualifier: 9 بالليل -> 21, 12 الصبح -> 0,
     1 الظهر -> 13, 21 بالليل stays 21. */
  function qualifiedHour(hour, qualifier) {
    if (hour > 12) return hour;
    if (qualifier === 'am') return hour % 12;
    return (hour % 12) + 12; // pm / noon
  }
  /* Bare hour on a future date: 6-12 morning/noon, 1-5 afternoon. */
  function futureBareHour(hour) {
    return hour >= 1 && hour <= 5 ? hour + 12 : hour;
  }

  function resolveDue(now, relative, date, clock, daypart) {
    const nowDate = new Date(now);
    /* Sub-day relative is exact and wins over everything else. */
    if (relative && !relative.dayGranular) return now + relative.ms;
    if (relative && relative.dayGranular) {
      let base = addMonths(nowDate, relative.months);
      base = addDays(base, Math.round(relative.ms / 864e5));
      if (!clock && !daypart) {
        return addMonths(nowDate, relative.months).getTime() + relative.ms;
      }
      const c = clock || { hour: daypart.hour, minute: 0, bare: false, qualifier: daypart.qualifier };
      const hour = c.bare ? futureBareHour(c.hour)
        : c.qualifier ? qualifiedHour(c.hour, c.qualifier) : c.hour;
      return atTime(base, hour, c.minute);
    }
    if (!date && !clock && !daypart) return null;
    /* Implied qualifier: tonight -> pm; a daypart next to a bare
       clock («بكرة بالليل 9») qualifies it. */
    let implied = null;
    if (date && date.tonight) implied = 'pm';
    if (daypart && clock && clock.bare) implied = daypart.qualifier;
    const effectiveClock = clock
      || (daypart ? { hour: daypart.hour, minute: 0, bare: false, qualifier: daypart.qualifier } : null);

    /* Target calendar date (local midnight) + how a past result
       may roll forward. */
    let target = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
    let roll = 'tomorrow'; // no date at all: clock rolls to tomorrow
    if (date) {
      if (date.kind === 'offset') {
        target = addDays(target, date.days);
        if (date.months) target = addMonths(target, date.months);
        roll = date.days === 0 && !date.months ? 'today' : 'none';
      } else if (date.kind === 'weekday') {
        let delta = (date.weekday - nowDate.getDay() + 7) % 7;
        if (date.next && delta === 0) delta = 7;
        target = addDays(target, delta);
        roll = delta === 0 ? (date.this ? 'today' : 'week') : 'none';
      } else if (date.kind === 'dayOfMonth') {
        target = new Date(nowDate.getFullYear(), nowDate.getMonth(),
          Math.min(date.day, new Date(nowDate.getFullYear(), nowDate.getMonth() + 1, 0).getDate()));
        roll = 'month';
      } else if (date.kind === 'explicit') {
        const year = date.hasYear ? date.year : nowDate.getFullYear();
        if (!validDay(year, date.month, date.day)) return null;
        target = new Date(year, date.month - 1, date.day);
        roll = date.hasYear ? 'none' : 'year';
        if (date.hasYear && target.getTime() < atTime(nowDate, 0, 0)) return null;
      }
    }
    const isToday = target.getFullYear() === nowDate.getFullYear()
      && target.getMonth() === nowDate.getMonth()
      && target.getDate() === nowDate.getDate();

    if (!effectiveClock) {
      const due = atTime(target, date && date.tonight ? 20 : 9, 0);
      if (due > now) return due;
      if (roll === 'today') return now + 36e5; // «النهاردة» said late: in an hour
      if (roll === 'week') return atTime(addDays(target, 7), 9, 0);
      if (roll === 'month') return atTime(addMonths(target, 1), 9, 0);
      if (roll === 'year') return atTime(addMonths(target, 12), 9, 0);
      if (isToday) return now + 36e5;
      return null;
    }
    const c = effectiveClock;
    if (c.bare && !implied) {
      if (isToday) {
        /* Next am-or-pm occurrence today («at 9» at 10:30 -> 21:00). */
        const options = [c.hour % 12, (c.hour % 12) + 12]
          .map((h) => atTime(target, h, c.minute))
          .filter((t) => t > now)
          .sort((a, b) => a - b);
        if (options.length) return options[0];
        if (roll === 'today' || roll === 'none') return null;
        if (roll === 'week') return atTime(addDays(target, 7), futureBareHour(c.hour), c.minute);
        if (roll === 'month') return atTime(addMonths(target, 1), futureBareHour(c.hour), c.minute);
        if (roll === 'year') return atTime(addMonths(target, 12), futureBareHour(c.hour), c.minute);
        return atTime(addDays(target, 1), futureBareHour(c.hour), c.minute);
      }
      return atTime(target, futureBareHour(c.hour), c.minute);
    }
    const hour = c.qualifier || implied
      ? qualifiedHour(c.hour, c.qualifier || implied) : c.hour;
    const due = atTime(target, hour, c.minute);
    if (due > now) return due;
    if (roll === 'tomorrow') return atTime(addDays(target, 1), hour, c.minute);
    if (roll === 'week') return atTime(addDays(target, 7), hour, c.minute);
    if (roll === 'month') return atTime(addMonths(target, 1), hour, c.minute);
    if (roll === 'year') return atTime(addMonths(target, 12), hour, c.minute);
    return null; // explicit today / past fixed time
  }

  /* ---- title ---------------------------------------------------- */
  const LEADING_DROP = new Set(('اني ان بان عشان to that de que daran bitte a for '
    + 'ممكن please يا le el la les los las der die das den am').split(' '));
  const LEADING_PHRASES = ['من فضلك', 'لو سمحت', 'can you', 'could you',
    "s'il te plait", 'por favor', 'kannst du', 'peux-tu', 'puedes'];
  const TRAILING_PHRASES = ['من فضلك', 'لو سمحت', 'please', 'por favor',
    'bitte', "s'il te plait"];
  function cleanTitle(raw) {
    let title = String(raw || '').replace(/\s+/g, ' ').trim()
      .replace(/^[\s:：،,.!?؟;؛\-–—"'«»()]+/, '')
      .replace(/[\s:：،,.!?؟;؛\-–—"'«»()]+$/, '');
    let changed = true;
    while (changed && title) {
      changed = false;
      const norm = normalizeText(title);
      for (const phrase of LEADING_PHRASES) {
        if (norm === phrase || norm.startsWith(phrase + ' ')) {
          title = title.split(/\s+/).slice(phrase.split(' ').length).join(' ');
          changed = true;
        }
      }
      const tokens = title.split(/\s+/).filter(Boolean);
      if (tokens.length > 1) {
        const first = normalizeText(tokens[0]).replace(/[^\p{L}\p{N}']/gu, '');
        if (LEADING_DROP.has(first)) {
          title = tokens.slice(1).join(' ');
          changed = true;
        }
      }
      const normEnd = normalizeText(title);
      for (const phrase of TRAILING_PHRASES) {
        if (normEnd.endsWith(' ' + phrase)) {
          title = title.split(/\s+/).slice(0, -phrase.split(' ').length).join(' ');
          changed = true;
        }
      }
      title = title.replace(/^[\s:：،,.!?؟;؛\-–—"'«»()]+/, '')
        .replace(/[\s:：،,.!?؟;؛\-–—"'«»()]+$/, '').trim();
    }
    return title.slice(0, 200).trim();
  }
  const DEFAULT_TITLES = {
    ar: 'تذكير', en: 'Reminder', fr: 'Rappel', es: 'Recordatorio',
    de: 'Erinnerung', it: 'Promemoria', pt: 'Lembrete', tr: 'Hatırlatma',
    ru: 'Напоминание', nl: 'Herinnering',
  };

  function parseReminder(text, now) {
    const orig = String(text || '');
    if (!orig.trim() || !detectReminderIntent(orig)) return null;
    const nowMs = now instanceof Date ? now.getTime()
      : Number.isFinite(Number(now)) && now !== undefined && now !== null
        ? Number(now) : Date.now();
    const { text: s, map } = normalizeWithMap(orig);
    const trigger = findTrigger(s);
    const relative = findRelative(s);
    if (relative && relative.invalid) return null;
    let clock = findClock(s);
    if (clock && clock.invalid) return null;
    const daypart = findDaypart(s, clock);
    const dates = findDates(s).filter((d) => {
      if (clock && d.start < clock.end && clock.start < d.end) return false;
      if (daypart && d.kind === 'offset' && d.days === 1
          && d.start >= daypart.start && d.end <= daypart.end) return false;
      return true;
    });
    const date = dates[0] || null;
    if (!clock && !(relative && !relative.dayGranular)) {
      /* Bare hour only hugging a date, a day-granular relative,
         or the trigger itself — never a stray number in the title. */
      const anchors = [date, relative, daypart, trigger].filter(Boolean);
      for (const anchor of anchors) {
        clock = bareHourNear(s, anchor, anchor === date);
        if (clock) break;
      }
    }
    const dueAt = resolveDue(nowMs, relative, date, clock, daypart);
    if (dueAt === null || !Number.isFinite(dueAt)) return null;
    /* Cut trigger + every time span out of the original words. */
    const spans = [trigger, relative, clock, daypart, ...dates]
      .filter(Boolean)
      .map((sp) => {
        let end = (map[sp.end - 1] || 0) + 1;
        /* Swallow trailing diacritics («غداً», «صباحاً») that
           normalization dropped, so they don't leak into the title. */
        while (end < orig.length
            && /[\u064b-\u0652\u0670\u0640]/.test(orig[end])) end += 1;
        return [map[sp.start], end];
      })
      .sort((a, b) => a[0] - b[0]);
    let title = '';
    let cursor = 0;
    for (const [start, end] of spans) {
      if (start > cursor) title += orig.slice(cursor, start) + ' ';
      cursor = Math.max(cursor, end);
    }
    title += ' ' + orig.slice(cursor);
    title = cleanTitle(title);
    if (!title) {
      const lang = /[\u0600-\u06ff]/.test(orig) ? 'ar' : trigger.lang;
      title = DEFAULT_TITLES[lang] || DEFAULT_TITLES.en;
    }
    return { title, dueAt };
  }

  /* ---- formatDue ------------------------------------------------ */
  const FORMAT = {
    ar: {
      weekdays: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
      months: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
      today: 'النهاردة', tomorrow: 'بكرة', overdue: 'فات معاده: ',
      lessThanMinute: 'بعد أقل من دقيقة', justNow: 'من شوية',
      inMinutes: (n) => (n === 1 ? 'بعد دقيقة' : n === 2 ? 'بعد دقيقتين'
        : n <= 10 ? `بعد ${n} دقايق` : `بعد ${n} دقيقة`),
      agoMinutes: (n) => (n === 1 ? 'من دقيقة' : n === 2 ? 'من دقيقتين'
        : n <= 10 ? `من ${n} دقايق` : `من ${n} دقيقة`),
      date: (d, months) => `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`,
      join: (day, time) => `${day} ${time}`,
      time: (h, min) => {
        const period = h === 0 ? 'نص الليل' : h < 12 ? 'الصبح'
          : h === 12 ? 'الظهر' : h < 18 ? 'العصر' : 'بالليل';
        const h12 = h % 12 === 0 ? 12 : h % 12;
        return `${h12}:${String(min).padStart(2, '0')} ${period}`;
      },
    },
    en: {
      weekdays: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
      today: 'today', tomorrow: 'tomorrow', overdue: 'overdue: ',
      lessThanMinute: 'in less than a minute', justNow: 'just now',
      inMinutes: (n) => (n === 1 ? 'in 1 minute' : `in ${n} minutes`),
      agoMinutes: (n) => (n === 1 ? '1 minute ago' : `${n} minutes ago`),
      date: (d, months) => `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`,
      join: (day, time) => `${day} at ${time}`,
      time: (h, min) => `${h % 12 === 0 ? 12 : h % 12}:${String(min).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`,
    },
    fr: {
      weekdays: ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
      months: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
      today: "aujourd'hui", tomorrow: 'demain', overdue: 'en retard : ',
      lessThanMinute: "dans moins d'une minute", justNow: "à l'instant",
      inMinutes: (n) => (n === 1 ? 'dans 1 minute' : `dans ${n} minutes`),
      agoMinutes: (n) => (n === 1 ? 'il y a 1 minute' : `il y a ${n} minutes`),
      date: (d, months) => `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`,
      join: (day, time) => `${day} à ${time}`,
      time: (h, min) => `${h}:${String(min).padStart(2, '0')}`,
    },
    es: {
      weekdays: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
      months: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
      today: 'hoy', tomorrow: 'mañana', overdue: 'vencido: ',
      lessThanMinute: 'en menos de un minuto', justNow: 'hace un momento',
      inMinutes: (n) => (n === 1 ? 'en 1 minuto' : `en ${n} minutos`),
      agoMinutes: (n) => (n === 1 ? 'hace 1 minuto' : `hace ${n} minutos`),
      date: (d, months) => `${d.getDate()} de ${months[d.getMonth()]} de ${d.getFullYear()}`,
      join: (day, time) => `${day} a las ${time}`,
      time: (h, min) => `${h}:${String(min).padStart(2, '0')}`,
    },
    de: {
      weekdays: ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'],
      months: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
      today: 'heute', tomorrow: 'morgen', overdue: 'überfällig: ',
      lessThanMinute: 'in weniger als einer Minute', justNow: 'gerade eben',
      inMinutes: (n) => (n === 1 ? 'in 1 Minute' : `in ${n} Minuten`),
      agoMinutes: (n) => (n === 1 ? 'vor 1 Minute' : `vor ${n} Minuten`),
      date: (d, months) => `${d.getDate()}. ${months[d.getMonth()]} ${d.getFullYear()}`,
      join: (day, time) => `${day} um ${time} Uhr`,
      time: (h, min) => `${h}:${String(min).padStart(2, '0')}`,
    },
  };
  function toMs(value) {
    if (value && typeof value === 'object' && !(value instanceof Date)
        && 'dueAt' in value) return toMs(value.dueAt);
    if (value instanceof Date) return value.getTime();
    const n = Number(value);
    return Number.isFinite(n) && value !== null && value !== undefined
      && value !== '' ? n : NaN;
  }
  /* formatDue(dueAt, now?, lang?) — now/lang may be omitted, and
     lang may be passed as the second argument. */
  function formatDue(dueAt, now, lang) {
    if (typeof now === 'string' && lang === undefined) { lang = now; now = undefined; }
    const due = toMs(dueAt);
    if (!Number.isFinite(due)) return '';
    const nowMs = now === undefined || now === null ? Date.now() : toMs(now);
    const f = FORMAT[lang] || (lang ? FORMAT.en : FORMAT.ar);
    const diff = due - nowMs;
    if (diff >= 0 && diff < 45e3) return f.lessThanMinute;
    if (diff < 0 && diff > -45e3) return f.justNow;
    if (Math.abs(diff) < 90 * 6e4) {
      const mins = Math.max(1, Math.round(Math.abs(diff) / 6e4));
      return diff > 0 ? f.inMinutes(mins) : f.agoMinutes(mins);
    }
    const d = new Date(due);
    const n = new Date(nowMs);
    const dayDiff = Math.round(
      (new Date(d.getFullYear(), d.getMonth(), d.getDate())
        - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
    const time = f.time(d.getHours(), d.getMinutes());
    let day;
    if (dayDiff === 0) day = f.today;
    else if (dayDiff === 1) day = f.tomorrow;
    else if (dayDiff > 1 && dayDiff < 7) day = f.weekdays[d.getDay()];
    else day = f.date(d, f.months);
    const text = f.join(day, time);
    return diff < 0 ? f.overdue + text : text;
  }

  /* ---- .ics export ---------------------------------------------- */
  function icsEscape(text) {
    return String(text || '')
      .replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,')
      .replace(/\r\n|\r|\n/g, '\\n');
  }
  function icsStamp(ms) {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`
      + `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
  }
  /* RFC 5545 folding: lines of at most 75 octets, continuation
     lines start with a space, never split a UTF-8 character. */
  function foldLine(line) {
    const out = [];
    let current = '';
    let bytes = 0;
    for (const ch of line) {
      const cp = ch.codePointAt(0);
      const size = cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
      if (bytes + size > 75) {
        out.push(current);
        current = ' ' + ch;
        bytes = 1 + size;
      } else {
        current += ch;
        bytes += size;
      }
    }
    out.push(current);
    return out;
  }
  function hashCode(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  }
  function toICS(reminders, opts = {}) {
    const list = (Array.isArray(reminders) ? reminders : [reminders])
      .filter((r) => r && Number.isFinite(toMs(r.dueAt)));
    const lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0',
      'PRODID:-//Nemo AI//Reminders//EN',
      'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    ];
    for (const r of list) {
      const due = toMs(r.dueAt);
      const title = String(r.title || '').trim() || DEFAULT_TITLES.en;
      const end = Number.isFinite(toMs(r.endAt)) ? toMs(r.endAt)
        : due + (Number(opts.durationMinutes) > 0
          ? Number(opts.durationMinutes) : 30) * 6e4;
      const stampRaw = opts.now !== undefined ? toMs(opts.now) : toMs(r.createdAt);
      const stamp = Number.isFinite(stampRaw) ? stampRaw : Date.now();
      const uid = r.id
        ? `${String(r.id).replace(/[^A-Za-z0-9._-]/g, '-')}@nemo-ai`
        : `nemo-${hashCode(title + '|' + due)}-${due}@nemo-ai`;
      lines.push('BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${icsStamp(stamp)}`,
        `DTSTART:${icsStamp(due)}`, `DTEND:${icsStamp(end)}`,
        `SUMMARY:${icsEscape(title)}`);
      const description = r.description || r.notes;
      if (description) lines.push(`DESCRIPTION:${icsEscape(description)}`);
      if (r.location) lines.push(`LOCATION:${icsEscape(r.location)}`);
      lines.push('STATUS:CONFIRMED', 'SEQUENCE:0');
      if (opts.alarm !== false) {
        lines.push('BEGIN:VALARM', 'ACTION:DISPLAY',
          `DESCRIPTION:${icsEscape(title)}`, 'TRIGGER:-PT0M', 'END:VALARM');
      }
      lines.push('END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    return lines.flatMap(foldLine).join('\r\n') + '\r\n';
  }

  return {
    parseReminder, detectReminderIntent, toICS, formatDue, normalizeText,
  };
});
