'use strict';
/* Nemo AI video tools (v0.6.0): intent detection in any language,
   duration/time parsing, SRT building, web-video parsing, and a
   small GIF89a encoder. Pure logic, Node-testable. The renderer
   (app.js) owns playback/canvas/MediaRecorder; main owns saving. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoVideo = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
  const VIDEO_EXTENSIONS = {
    'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
    'video/x-matroska': 'mkv', 'video/ogg': 'ogv', 'video/x-msvideo': 'avi',
  };
  function normalizeMime(m) { return String(m || '').trim().toLowerCase().split(';')[0].trim(); }
  function isVideoMime(m) { return normalizeMime(m).startsWith('video/'); }
  function isAudioMime(m) { return normalizeMime(m).startsWith('audio/'); }
  function extensionForMime(m) {
    return VIDEO_EXTENSIONS[normalizeMime(m)]
      || ({ 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/ogg': 'ogg',
        'audio/mp4': 'm4a', 'image/gif': 'gif', 'image/png': 'png',
        'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg',
        'text/plain': 'txt', 'text/markdown': 'md', 'text/calendar': 'ics',
        'text/csv': 'csv', 'text/html': 'html', 'application/pdf': 'pdf',
        'application/json': 'json',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
        'application/zip': 'zip' })[normalizeMime(m)]
      || 'bin';
  }
  function validateVideoFile(file) {
    if (!file) return { ok: false, code: 'no-file' };
    if (!isVideoMime(file.type) && !/\.(mp4|webm|mov|mkv|ogv|avi|m4v)$/i.test(file.name || '')) {
      return { ok: false, code: 'not-video' };
    }
    if ((Number(file.size) || 0) > MAX_VIDEO_BYTES) return { ok: false, code: 'too-large' };
    if (!file.size) return { ok: false, code: 'empty' };
    return { ok: true, code: null };
  }
  function downloadFilename(mime, date = new Date(), prefix = 'nemo-video') {
    const d = date instanceof Date ? date : new Date(date);
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
      + `-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
    return `${prefix}-${stamp}.${extensionForMime(mime)}`;
  }
  /* Same normalization as image intent (Arabic إ/ة/ى, accents,
     Arabic-Indic digits) so «انشئ فيديو ١٠ ثواني» just works. */
  function normalizeText(text) {
    return String(text || '').normalize('NFC')
      .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660))
      .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x6f0))
      .replace(/[\u064b-\u0652\u0670\u0640]/g, '')
      .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي').replace(/ئ/g, 'ي').replace(/ؤ/g, 'و')
      .replace(/ı/g, 'i')
      .normalize('NFD').replace(/([A-Za-z])[\u0300-\u036f]+/g, '$1')
      .normalize('NFC').toLowerCase();
  }
  const SECOND_WORDS = '(?:ثانيه|ثواني|ثوان|ث|seconds?|secs?|secondes?|segundos?|sekunden?|secondi|saniye|секунд\w*|秒|초)';
  const MINUTE_WORDS = '(?:دقيقه|دقايق|دقائق|minutes?|mins?|minutos?|minuten|dakika|минут\w*|分|분)';
  /* Duration the user asked for, in seconds (v0.6.0 addendum):
     «فيديو 10 ثواني», "15-second video", «دقيقة», "2 minutes",
     «نص دقيقة», 1:30. Null = not specified (setting default). */
  /* Spelled-out numbers (v0.6.2: «خمس ثواني» = 5s — Ahmed said the
     duration in words and it was ignored). Normalized spellings. */
  const NUMBER_WORDS = {
    'واحد': 1, 'واحده': 1, 'اتنين': 2, 'اثنين': 2, 'اثنتين': 2,
    'تلاته': 3, 'ثلاثه': 3, 'ثلاث': 3, 'اربعه': 4, 'اربع': 4,
    'خمسه': 5, 'خمس': 5, 'سته': 6, 'ست': 6, 'سبعه': 7, 'سبع': 7,
    'تمانيه': 8, 'ثمانيه': 8, 'ثمان': 8, 'تسعه': 9, 'تسع': 9,
    'عشره': 10, 'عشر': 10, 'خمستاشر': 15, 'عشرين': 20, 'ثلاثين': 30,
    'اربعين': 40, 'خمسين': 50, 'ستين': 60,
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
    eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30,
    sixty: 60, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5,
    sept: 7, huit: 8, neuf: 9, dix: 10, quinze: 15, vingt: 20,
    trente: 30, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5,
    seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, quince: 15,
    veinte: 20, eins: 1, zwei: 2, drei: 3, vier: 4, funf: 5,
    sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, funfzehn: 15,
    zwanzig: 20, dreissig: 30, due: 2, tre: 3, quattro: 4,
    cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10,
    quindici: 15, venti: 20, trenta: 30, bir: 1, iki: 2, uc: 3,
    dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10,
    onbes: 15, yirmi: 20, otuz: 30, 'один': 1, 'два': 2, 'три': 3,
    'четыре': 4, 'пять': 5, 'шесть': 6, 'семь': 7, 'восемь': 8,
    'девять': 9, 'десять': 10, 'пятнадцать': 15, 'двадцать': 20,
    'тридцать': 30,
  };
  const NUMBER_WORD_RE = Object.keys(NUMBER_WORDS)
    .sort((a, b) => b.length - a.length).join('|');
  function parseDurationSeconds(text) {
    const s = normalizeText(text);
    const clock = s.match(/\b(\d{1,2}):([0-5]\d)\b/);
    const min = s.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${MINUTE_WORDS}`));
    const sec = s.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*-?\\s*${SECOND_WORDS}`));
    if (min || sec) {
      return Math.round(((min ? parseFloat(min[1]) * 60 : 0)
        + (sec ? parseFloat(sec[1]) : 0)) * 10) / 10;
    }
    const wordMin = s.match(new RegExp(`(${NUMBER_WORD_RE})\\s+${MINUTE_WORDS}`));
    const wordSec = s.match(new RegExp(`(${NUMBER_WORD_RE})\\s+${SECOND_WORDS}`));
    if (wordMin || wordSec) {
      return (wordMin ? NUMBER_WORDS[wordMin[1]] * 60 : 0)
        + (wordSec ? NUMBER_WORDS[wordSec[1]] : 0);
    }
    if (/ثانيتين/.test(s)) return 2;
    if (/دقيقتين/.test(s)) return 120;
    if (/(نص|نصف)\s*دقيقه|half a minute|demi-minute|media minuto|halbe minute/.test(s)) return 30;
    if (new RegExp(MINUTE_WORDS).test(s)
        && /(فيديو|video|مدته|طوله|duration|long)/.test(s)) return 60;
    if (clock && /(فيديو|video|مدته|طوله|duration)/.test(s)) {
      return Number(clock[1]) * 60 + Number(clock[2]);
    }
    return null;
  }
  function clampDuration(sec, fallback = 10) {
    const n = Number(sec);
    if (!Number.isFinite(n) || n <= 0) return fallback;
    return Math.min(600, Math.max(1, Math.round(n * 10) / 10));
  }
  /* «من 5 ل 12 ثانية» / "from 0:05 to 0:12" / "first 5 seconds" */
  function parseTrim(text, duration) {
    const s = normalizeText(text);
    const toSec = (v) => {
      const c = /^(\d+):([0-5]\d)$/.exec(v);
      return c ? Number(c[1]) * 60 + Number(c[2]) : parseFloat(v);
    };
    let m = s.match(/(?:من|from|de|desde|von|da)\s*(\d+(?::[0-5]\d)?(?:\.\d+)?)\s*(?:ل|الى|إلى|to|a|bis|a|до|-|–)\s*(\d+(?::[0-5]\d)?(?:\.\d+)?)/);
    if (m) return { start: toSec(m[1]), end: toSec(m[2]) };
    m = s.match(new RegExp(`(?:اول|first|premiere?s?|primeros?|erste?n?)\\s*(\\d+(?:\\.\\d+)?)\\s*${SECOND_WORDS}`));
    if (m) return { start: 0, end: parseFloat(m[1]) };
    m = s.match(new RegExp(`(?:اخر|last|dernieres?|ultimos?|letzte?n?)\\s*(\\d+(?:\\.\\d+)?)\\s*${SECOND_WORDS}`));
    if (m && duration) return { start: Math.max(0, duration - parseFloat(m[1])), end: duration };
    m = s.match(new RegExp(`(?:قص|اقطع|trim|cut|recorta|corta|schneide|taglia|kes|обрежь)[^.]{0,20}?(\\d+(?:\\.\\d+)?)\\s*${SECOND_WORDS}`));
    if (m) return { start: 0, end: parseFloat(m[1]) };
    return null;
  }
  function parseSpeed(text) {
    const s = normalizeText(text);
    const m = s.match(/(\d+(?:\.\d+)?)\s*(?:x|×|مرات|times)/)
      || s.match(/(?:سرعه|speed|vitesse|velocidad|geschwindigkeit|velocita|hiz)\D{0,8}(\d+(?:\.\d+)?)/);
    if (m) return Math.min(4, Math.max(0.25, parseFloat(m[1])));
    if (/(ضعف السرعه|double speed|twice as fast|اسرع مرتين)/.test(s)) return 2;
    if (/(نص السرعه|نصف السرعه|half speed|slow motion|حركه بطيئه|بطيء)/.test(s)) return 0.5;
    if (/(اسرع|faster|plus vite|mas rapido|schneller|daha hizli)/.test(s)) return 1.5;
    if (/(ابطا|slower|plus lent|mas lento|langsamer|daha yavas)/.test(s)) return 0.75;
    return null;
  }
  const VIDEO_NOUN = /(فيديو|مقطع|\bvideo\b|\bclip\b|\bfilm\b|видео|動画|ビデオ|视频|影片|동영상|비디오|\bvid[ée]o\b)/i;
  const GEN_VERBS = /(انشي|اعمل|اصنع|ولد|صمم|هات|جيب|\bcreate\b|\bcreated\b|\bgenerate\b|\bgenerated\b|\bmake\b|\bmade\b|\bproduce\b|\bproduced\b|\bcree\b|\bgener[ae]\b|\bhaz\b|\berstelle\b|\bgeneriere\b|\bcrea\b|olustur|\bciz\b|создай|сгенерируй|сделай|作って|生成|制作|만들어|생성|\bcria\b|\bgera\b|\bmaak\b|\bbuat\b|बनाओ)/i;

  /* Fuzzy create verbs (v0.6.2, Ahmed live voice typo: «تعرف تنشق
     لي في فيديو كلبي بيمشي... خمس ثواني» got a text reply, no
     video). Voice transcription mangles «تنشئ» into تنشق/انشق/تنشأ
     and Latin verbs into creat/genrate. A token within Damerau
     edit-distance 1 of a canonical create verb (same first letter,
     length >= 4) counts as that verb — but ONLY as a fallback next
     to a media noun, so ordinary chat is never hijacked. */
  const CREATE_VERBS = [
    'انشي', 'تنشي', 'انشا', 'تنشا', 'اعمل', 'اصنع', 'ارسم', 'صمم',
    'ولد', 'اخلق', 'create', 'generate', 'make', 'draw', 'paint',
    'design', 'render', 'produce', 'cree', 'genere', 'dessine',
    'crea', 'genera', 'dibuja', 'erstelle', 'generiere', 'zeichne',
    'disegna', 'olustur', 'cria', 'desenha', 'gera', 'maak', 'teken',
    'buat', 'made','created','creating','generated','generating','drew','drawing','painted','designed','rendered','produced','fais','fait','fabrique','haz','hecho','disena','mach','mache','gemacht','male','fai','fatto','yap','yapti','faz','feito','gemaakt','dibuat','banao','banaya','بساز','درست','צור','צייר','φτιαξε','zrob','stworz','створи','tao','lam','ทำ','สร้าง', 'создай', 'сгенерируй', 'сделай', 'нарисуй',
  ];
  function editDistance1(a, b) {
    if (a === b) return true;
    const la = a.length; const lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    if (la === lb) {
      const diff = [];
      for (let i = 0; i < la; i += 1) if (a[i] !== b[i]) diff.push(i);
      if (diff.length === 1) return true;
      return diff.length === 2 && diff[1] === diff[0] + 1
        && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]];
    }
    const [short, long] = la < lb ? [a, b] : [b, a];
    let i = 0; let j = 0; let skipped = false;
    while (i < short.length && j < long.length) {
      if (short[i] === long[j]) { i += 1; j += 1; }
      else if (!skipped) { skipped = true; j += 1; }
      else return false;
    }
    return true;
  }
  function isFuzzyCreateVerb(token, typoOnly = false) {
    let tok = String(token || '').replace(/[^\p{L}\p{N}]/gu, '');
    /* Exact membership BEFORE stripping a leading و/ف conjunction
       (same fix as intent.js B1: a canonical starting with و/ف must
       not be mangled by the strip before it is checked). */
    if (CREATE_VERBS.includes(tok)) return !typoOnly;
    const bare = (tok.length > 4 && (tok[0] === 'و' || tok[0] === 'ف'))
      ? tok.slice(1) : tok;
    if (CREATE_VERBS.includes(bare)) return !typoOnly;
    return [tok, bare].some((c) => c.length >= 4
      && CREATE_VERBS.some((v) => v[0] === c[0] && editDistance1(c, v)));
  }
  function hasFuzzyCreateVerb(normalizedText) {
    return String(normalizedText || '').split(/\s+/).some(isFuzzyCreateVerb);
  }
  /* Deterministic anti-hijack (v0.6.2 review round 2), ported
     from intent.js isHowToChat — this module is standalone, so
     the regexes are duplicated like CREATE_VERBS above. Round 1
     guarded only initial how-to + the classifier gate, so
     non-initial «قولي ازاي اعمل فيديو كلب» / "tell me how to make
     a video…" generated instead of answering as chat.
     'strong' (how-to phrase anywhere) is always chat;
     'explain' (اشرح/explain…) is chat unless it targets attached
     media (describe/style tools), and never generates/searches.
     «اعمل لي / make me…» is exempt. Input is normalized text. */
  const HOWTO_START_RE = /^[¿¡\s]*(?:(?:how|what|comment|como|wie|come|nasil|как)\b|(?:ازاي|كيف|ايه)(?:\s|$))/i;
  const HOWTO_PHRASE_RE = /(\bhow to\b|\bcomment (?:faire|creer)\b|\bcomo (?:hacer|crear)\b|\bwie man\b|\bcome (?:fare|creare)\b|\bnasil yapilir\b|как (?:сделать|создать)|(?:ازاي|كيف)\s+(?:اعمل|اصنع|انشي|ارسم|اصمم|اخلق))/i;
  const EXPLAIN_START_RE = /^[¿¡\s]*(?:(?:اشرح|علمني|عرفني)(?:\s|$)|(?:explain|describe|teach me|explique|explica|erklar\w*|spiega|anlat|объясни|説明|解释|설명)\b)/i;
  const MAKE_ME_RE = /(اعمل لي|ارسم لي|make me|draw me|cree-moi|dessine-moi|dibuja)/i;
  function howToKind(normalizedText) {
    const s = String(normalizedText || '');
    if (MAKE_ME_RE.test(s)) return null;
    if (HOWTO_START_RE.test(s) || HOWTO_PHRASE_RE.test(s)) return 'strong';
    if (EXPLAIN_START_RE.test(s)) return 'explain';
    return null;
  }
  const WEB_PATTERNS = [
    /(?:هات|ابحث|دور|جيب|وريني)\s+(?:لي\s+)?(?:عن\s+|علي\s+)?(?:فيديو|مقطع)\s+(.+?)\s+(?:من النت|من الانترنت|علي النت|اونلاين|من الويب)/,
    /(?:ابحث|دور)\s+(?:لي\s+)?(?:عن\s+|علي\s+)?(?:فيديو|مقطع)\s+(.+)/,
    /\b(?:find|search|get|show)\b[^.]{0,30}\b(?:video|clip)\b[^.]{0,20}\b(?:online|web|internet)\b/i,
    /\b(?:find|search)\b[^.]{0,20}\b(?:video|clip)\s+of\s+(.+)/i,
    /\b(?:cherche|trouve)\b[^.]{0,30}\bvideo\b/i,
    /\b(?:busca|encuentra)\b[^.]{0,30}\bvideo\b/i,
    /\b(?:suche|finde)\b[^.]{0,30}\bvideo\b/i,
    /\b(?:cerca|trova)\b[^.]{0,30}\bvideo\b/i,
    /(?:video)\s+(?:ara|bul)/i,
    /(?:найди|поищи|покажи)\s+видео/i,
    /(?:動画|ビデオ).{0,6}(?:探して|検索)/,
    /(?:找|搜索).{0,8}(?:视频|影片)/,
    /(?:동영상|비디오).{0,6}(?:찾아|검색)/,
  ];
  function extractWebQuery(text) {
    let q = String(text || '').trim();
    q = q.replace(/^(?:هات|ابحث|دور|جيب|وريني)\s+(?:لي\s+)?(?:عن\s+|على\s+|علي\s+)?(?:فيديو|مقطع)\s+/, '')
      .replace(/\s+(?:من النت|من الإنترنت|من الانترنت|على النت|علي النت|اونلاين|أونلاين|من الويب)\s*$/, '')
      .replace(/^(?:find|search|get|show)(?:\s+me)?\s+(?:an?\s+)?(?:video|clip)\s+(?:of\s+)?/i, '')
      .replace(/\s+(?:online|on the web|from the internet)\s*$/i, '')
      .replace(/^(?:cherche|trouve)(?:-moi)?\s+(?:une\s+)?vid[ée]o\s+(?:de\s+|d\s*)?/i, '')
      .replace(/^(?:busca|encuentra)\s+(?:un\s+)?video\s+(?:de\s+)?/i, '')
      .replace(/^(?:suche|finde)\s+(?:ein\s+)?video\s+(?:von\s+)?/i, '')
      .replace(/^(?:cerca|trova)\s+(?:un\s+)?video\s+(?:di\s+)?/i, '')
      .replace(/^(?:найди|поищи|покажи)\s+видео\s*/i, '')
      .trim();
    return q || String(text || '').trim();
  }
  /* Intent: tools need an attached video (anti-hijack, like images);
     generate/websearch fire without one. */
  function detectVideoIntent(text, opts = {}) {
    const orig = String(text || '').trim();
    const s = normalizeText(orig).trim();
    if (!s) return null;
    const hasVideo = !!opts.hasVideo;
    const explicit = /(الفيديو ده|الفيديو المرفق|المقطع ده|this video|attached video|ce video|este video|dieses video|questo video|bu video|это видео)/i.test(s);
    /* Anti-hijack ahead of every rule below (round 2): strong
       how-to is chat even with a video attached; explain-start
       is chat with nothing attached/explicit to describe. */
    const howTo = howToKind(s);
    if (howTo === 'strong' || (howTo === 'explain' && !hasVideo && !explicit)) {
      return null;
    }
    if (!howTo && WEB_PATTERNS.some((r) => r.test(s))) {
      return { type: 'websearch', query: extractWebQuery(orig) };
    }
    const tool = (type, extra = {}) => (hasVideo || explicit ? { type, ...extra } : null);
    /* Style conversion for VIDEO (Ahmed: كرتون/أنمي/ليجو/any style),
       incl. contextual «خليه أنمي» on the last video in chat. */
    const STYLE_WORDS = /(كرتون|انمي|ليجو|بيكسار|ديزني|cartoon|anime|lego|pixar|disney|watercolor|pixel|كوميكس|comic|clay|صلصال|سايبربانك|cyberpunk|kawaii|كيوت|الوان مائيه|زيتي|ابيض واسود|black and white|photorealistic|واقعي|ستايل|style|estilo|stile|stil| tarz|стиль|スタイル|风格|스타일)/i;
    if (STYLE_WORDS.test(s) && (hasVideo || explicit || VIDEO_NOUN.test(s))
        && /(خلي|حول|غير|عدل|اعمل|بدل|make|turn|change|convert|transform|rends|hazlo|convierte|mach|rendilo|yap|сделай)/i.test(s)) {
      return { type: 'style', prompt: orig };
    }
    if (/(ادمج|اجمع|merge|combine|fusionne|une los|fusiona|verbinde|unisci|birlestir|объедини|結合|合并|합쳐)/i.test(s)
        && (VIDEO_NOUN.test(s) || hasVideo)) return tool('merge');
    if (/(ترجمه|ترجمة|subtitles?|captions?|sous-titres|subtitulos|untertitel|sottotitoli|altyazi|субтитр|字幕|자막)/i.test(s)
        && /(ضيف|اضف|حط|حرق|burn|add|ajoute|anade|fuge|aggiungi|ekle|добавь|付け|添加|추가|srt)/i.test(s)) {
      return tool('captions', { srtOnly: /\bsrt\b/i.test(s) && !/(حرق|burn|ضيف|add)/i.test(s) });
    }
    if (/\bsrt\b/i.test(s)) return tool('captions', { srtOnly: true });
    if (/(فرغ|تفريغ|اكتب الكلام|transcribe|transcript|transcription|transcribe|transkribiere|trascrivi|transkript|расшифруй|文字起こし|转录|받아쓰)/i.test(s)) {
      return tool('transcribe');
    }
    if (/(لخص|ملخص|summar|resume|zusammenfass|riassumi|ozetle|кратко|要約|总结|요약)/i.test(s)
        && (VIDEO_NOUN.test(s) || hasVideo)) return tool('summarize');
    if (/(اشرح|اوصف|وصف|describe|explain|decris|describe|beschreibe|descrivi|acikla|опиши|説明|描述|설명)/i.test(s)
        && (VIDEO_NOUN.test(s) || hasVideo)) return tool('describe');
    if (/(شايف ايه|فيه ايه|بيحصل ايه|what happens|what is in)/i.test(s) && hasVideo) return { type: 'describe' };
    if (/(استخرج|طلع|extract|extrais|extrae|extrahiere|estrai|cikar|извлеки|抽出|提取|추출)/i.test(s)
        && /(صوت|audio|mp3|son|audio|ton|ses|звук|音声|音频|오디오)/i.test(s)) return tool('extractAudio');
    if (/(استخرج|طلع|extract|extrais|extrae|extrahiere|estrai|cikar|извлеки|抽出|提取|추출)/i.test(s)
        && /(صور|فريم|لقطات|frames?|images|bilder|immagini|kare|кадр|フレーム|帧|프레임)/i.test(s)) return tool('frames');
    if (/(صوره مصغره|thumbnail|miniature|miniatura|kapak|обложк|サムネイル|缩略图|썸네일)/i.test(s)) return tool('thumbnail');
    if (/\bgif\b|جيف/i.test(s) && (VIDEO_NOUN.test(s) || hasVideo || /(حول|convert|اعمل|make)/i.test(s))) return tool('gif');
    if (/(اكتم|كتم|mute|silenc|stumm|silenzia|sessiz|без звука|消音|静音|음소거|شيل الصوت|remove (the )?audio|sans son|sin sonido|ohne ton)/i.test(s)) return tool('mute');
    if (/(بدل|غير|استبدل|replace|change|remplace|cambia|ersetze|sostituisci|degistir|замени)/i.test(s)
        && /(صوت|audio|son|ton|ses|звук|音声|音频|오디오)/i.test(s)) return tool('replaceAudio');
    const overlay = orig.match(/(?:اكتب|ضيف|اضف|add|write|put)\s+(?:نص\s+)?["«“](.+?)["»”]/i)
      || orig.match(/(?:اكتب|ضيف|أضف)\s+(.+?)\s+(?:على|علي)\s+(?:الفيديو|المقطع)/i);
    if (overlay && hasVideo) return { type: 'overlay', text: overlay[1].trim().slice(0, 80) };
    const ratio = s.match(/\b(9\s*:\s*16|16\s*:\s*9|1\s*:\s*1|4\s*:\s*5)\b/);
    const social = /(ريلز|reels?|ستوري|story|تيك توك|tiktok|شورتس|shorts|يوتيوب|youtube|انستجرام|instagram)/i.test(s);
    if ((ratio || social) && /(مقاس|resize|حجم|size|اعمل|حول|قص|format|taille|tamano|grosse|dimensione|boyut|размер|サイズ|尺寸|크기)/i.test(s)) {
      const r = ratio ? ratio[1].replace(/\s/g, '')
        : /(يوتيوب|youtube)/i.test(s) ? '16:9' : /(انستجرام|instagram)/i.test(s) && !/(ريلز|reels|ستوري|story)/i.test(s) ? '1:1' : '9:16';
      return tool('resize', { ratio: r });
    }
    const conv = s.match(/(?:حول|convert|change|convierte|konvertiere|converti|donustur|конвертируй)[^.]{0,30}?\b(mp4|webm|mov)\b/i)
      || s.match(/\b(?:to|الي|إلى)\s+(mp4|webm)\b/i);
    if (conv && (VIDEO_NOUN.test(s) || hasVideo)) {
      return tool('convert', { format: conv[1].toLowerCase() });
    }
    if (/(صغر|اضغط|قلل|compress|shrink|smaller|reduis|comprime|verkleinere|comprimi|kucult|сожми|圧縮|压缩|압축)/i.test(s)
        && (VIDEO_NOUN.test(s) || hasVideo) && !/(خط|font|كود|code)/i.test(s)) return tool('compress');
    const speed = parseSpeed(orig);
    if (speed && (/(سرعه|speed|vitesse|velocidad|geschwindigkeit|velocita|hiz|скорость|速度|속도)/i.test(s)
        || /\d\s*(?:x|×)/i.test(s) || /(اسرع|ابطا|faster|slower|slow motion)/i.test(s))) {
      return tool('speed', { speed });
    }
    /* قص as a whole word only: «مقطع قصير» (short clip) is NOT a
       trim request (v0.6.2 live-test find). */
    if (/(?:^|\s)(?:قص|اقطع)(?:\s|$)|\b(?:trim|cut|recorta|corta|schneide|taglia|kes)\b|обрежь|切り取|剪|자르/i.test(s)
        && (VIDEO_NOUN.test(s) || hasVideo)) {
      return tool('trim', { trim: parseTrim(orig, opts.duration) });
    }
    /* Explain-start with attached media reached here only for
       tools above; it must never fall through to generation. */
    if (howTo) return null;
    /* Create verb (exact or voice-typo fuzzy) + video noun ALWAYS
       generates — never a text description instead (v0.6.2). */
    if (VIDEO_NOUN.test(s) && (GEN_VERBS.test(s) || hasFuzzyCreateVerb(s))) {
      return { type: 'generate', prompt: orig, duration: parseDurationSeconds(orig) };
    }
    if (!hasVideo && /^(?:فيديو|مقطع)\s+(?!ده\b|دي\b|المرفق\b)\S+/i.test(s)) {
      return { type: 'generate', prompt: orig, duration: parseDurationSeconds(orig) };
    }
    if (hasVideo && /(عدل|غير|edit|modify|modifie|edita|bearbeite|modifica|duzenle|редактируй|編集|编辑|편집)/i.test(s)) {
      return { type: 'describe' }; // vague edit: describe + guidance, never fake-edit
    }
    return null;
  }
  /* SRT from timed segments [{start,end,text}] (seconds). */
  function srtTime(sec) {
    const ms = Math.max(0, Math.round(Number(sec || 0) * 1000));
    const pad = (n, l = 2) => String(n).padStart(l, '0');
    return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}`
      + `:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
  }
  function buildSrt(segments) {
    return (segments || []).filter((g) => g && String(g.text || '').trim())
      .map((g, i) => `${i + 1}\n${srtTime(g.start)} --> ${srtTime(Math.max(g.end, g.start + 0.4))}\n${String(g.text).trim()}\n`)
      .join('\n');
  }
  /* Split a transcript into caption cues across the duration when
     the transcriber gives no timestamps (honest approximation). */
  function segmentsFromText(text, duration) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length || !duration) return [];
    const per = 8;
    const cues = Math.ceil(words.length / per);
    const each = duration / cues;
    const out = [];
    for (let i = 0; i < cues; i += 1) {
      out.push({ start: i * each, end: (i + 1) * each,
        text: words.slice(i * per, (i + 1) * per).join(' ') });
    }
    return out;
  }
  function parseWikimediaVideo(json) {
    const pages = Object.values((json && json.query && json.query.pages) || {});
    return pages.map((pg) => {
      const info = (pg.videoinfo || [])[0] || {};
      const meta = info.extmetadata || {};
      const derivs = (info.derivatives || [])
        .filter((d) => /video\/(mp4|webm)/.test(d.type || '') && d.src)
        .sort((a, b) => (a.width || 9999) - (b.width || 9999));
      const pick = derivs.find((d) => (d.width || 0) >= 320 && (d.width || 0) <= 854)
        || derivs[0] || null;
      return {
        title: String(pg.title || '').replace(/^File:/, '').replace(/\.(webm|ogv|mp4|mov)$/i, ''),
        videoUrl: (pick && pick.src) || info.url || '',
        sourceUrl: info.descriptionurl
          || ('https://commons.wikimedia.org/wiki/' + encodeURIComponent(pg.title || '')),
        site: 'Wikimedia Commons',
        license: (meta.LicenseShortName && meta.LicenseShortName.value) || 'See source',
        duration: info.duration || null,
      };
    }).filter((r) => r.videoUrl);
  }
  /* --- Minimal GIF89a encoder (3-3-2 palette + LZW) --- */
  function encodeGif(frames, width, height, delayCs = 12) {
    const bytes = [];
    const push = (...b) => bytes.push(...b);
    const pushStr = (str) => { for (const c of str) bytes.push(c.charCodeAt(0)); };
    pushStr('GIF89a');
    push(width & 255, width >> 8, height & 255, height >> 8, 0xF7, 0, 0);
    for (let i = 0; i < 256; i += 1) {
      push(((i >> 5) & 7) * 36, ((i >> 2) & 7) * 36, (i & 3) * 85);
    }
    push(0x21, 0xFF, 11); pushStr('NETSCAPE2.0'); push(3, 1, 0, 0, 0);
    for (const frame of frames) {
      const idx = new Uint8Array(width * height);
      for (let p = 0; p < width * height; p += 1) {
        const o = p * 4;
        idx[p] = ((frame[o] >> 5) << 5) | ((frame[o + 1] >> 5) << 2) | (frame[o + 2] >> 6);
      }
      push(0x21, 0xF9, 4, 0, delayCs & 255, delayCs >> 8, 0, 0);
      push(0x2C, 0, 0, 0, 0, width & 255, width >> 8, height & 255, height >> 8, 0);
      push(8); // LZW min code size
      const compressed = lzwGif(idx);
      for (let i = 0; i < compressed.length; i += 255) {
        const chunk = compressed.slice(i, i + 255);
        push(chunk.length, ...chunk);
      }
      push(0);
    }
    push(0x3B);
    return new Uint8Array(bytes);
  }
  function lzwGif(idx) {
    const out = [];
    let bitBuf = 0, bitLen = 0;
    let codeSize = 9, nextCode = 258;
    let dict = new Map();
    const reset = () => { dict = new Map(); nextCode = 258; codeSize = 9; };
    const emit = (code) => {
      bitBuf |= code << bitLen; bitLen += codeSize;
      while (bitLen >= 8) { out.push(bitBuf & 255); bitBuf >>= 8; bitLen -= 8; }
    };
    reset(); emit(256);
    let prefix = idx[0];
    for (let i = 1; i < idx.length; i += 1) {
      const k = idx[i];
      const key = prefix * 256 + k;
      if (dict.has(key)) { prefix = dict.get(key); continue; }
      emit(prefix);
      if (nextCode < 4096) {
        dict.set(key, nextCode); nextCode += 1;
        if (nextCode > (1 << codeSize) && codeSize < 12) codeSize += 1;
      } else { emit(256); reset(); }
      prefix = k;
    }
    emit(prefix); emit(257);
    if (bitLen > 0) out.push(bitBuf & 255);
    return out;
  }
  return {
    MAX_VIDEO_BYTES, normalizeMime, isVideoMime, isAudioMime,
    extensionForMime, validateVideoFile, downloadFilename,
    normalizeText, parseDurationSeconds, clampDuration, parseTrim,
    parseSpeed, detectVideoIntent, howToKind, extractWebQuery, srtTime,
    buildSrt, segmentsFromText, parseWikimediaVideo, encodeGif,
  };
});
