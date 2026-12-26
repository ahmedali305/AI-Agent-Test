'use strict';
/* Nemo AI image tools (v0.4.10): generation intent (any language),
   OCR / QR / convert / compress intents, Pollinations URL, and the
   verify-before-send verdict parsing. Pure logic, Node-testable. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoImageGen = api;
})(typeof window !== 'undefined' ? window : null, function () {
  /* Generation intent, any language (v0.5.1): text is normalized
     first (Arabic إ/أ/ا، ة/ه، ي/ى، diacritics; Latin accents), so
     «انشئ لي صوره كلب» and "crée une image" match like the
     canonical spellings. */
  const GEN_PATTERNS = [
    /(?:انشي|انشئ|اعمل|ارسم|صمم|ولد|هات|اصنع|جيب|اخلق)\s*(?:لي|لنا)?\s*(?:صوره|وره|سوره|صورا|رسمه|لوحه|تصميم|لوجو|بوستر)/,
    /(?:عايز|عاوز|محتاج|نفسي في|اريد|بدي|ابغي)\s+(?:لي\s+)?(?:صوره|رسمه|لوحه)/,
    /^\s*(?:ارسم|draw|paint|dessine|dibuja|zeichne|disegna)\s+\S+/,
    /(?:صوره|رسمه)\s+(?:ل|عن|فيها|فيه)\s+\S+/,
    /\b(?:draw|generate|create|make|paint|render|design)\b[^.]{0,40}\b(?:image|picture|photo|drawing|illustration|art|logo|poster)\b/i,
    /\b(?:image|picture|photo)\s+of\b/i,
    /(?:اعمل|اصنع|صمم|generate|create|design|make)\s+(?:لي\s+|a\s+|an\s+)?(?:لوجو|logo)/i,
    /\b(?:dessine|genere|cree|fais|realise)\b[^.]{0,40}\b(?:image|dessin|photo|illustration)\b/i,
    /\b(?:une|un)\s+(?:image|dessin|photo)\s+(?:de|d)\b/i,
    /\b(?:dibuja|genera|crea|haz|disena)\b[^.]{0,40}\b(?:imagen|dibujo|foto|ilustracion)\b/i,
    /\b(?:una|un)\s+(?:imagen|dibujo|foto)\s+de\b/i,
    /\b(?:zeichne|generiere|erstelle|male|mach)\b[^.]{0,40}\b(?:bild|zeichnung|foto|illustration)\b/i,
    /\b(?:ein|eine)\s+(?:bild|zeichnung|foto)\s+von\b/i,
    /\b(?:disegna|genera|crea|fai)\b[^.]{0,40}\b(?:immagine|disegno|foto|illustrazione)\b/i,
    /\b(?:un|una)\s+(?:immagine|disegno|foto)\s+di\b/i,
    /(?:resim|goruntu|cizim|fotograf)\s*(?:olustur|ciz|yap|uret)/i,
    /(?:olustur|ciz|yap|uret)\b[^.]{0,30}\b(?:resim|goruntu|cizim)/i,
    /\S+\s+(?:ciz|olustur)\s*[.!]?$/i,
    /(?:нарисуй|сгенерируй|создай|сделай)\s+(?:картинку|изображение|рисунок|фото|картину)/i,
    /нарисуй\s+\S+/i,
    /(?:画像|絵|写真).{0,8}(?:生成|描いて|作って|作成)|(?:生成|描いて|作って).{0,8}(?:画像|絵|写真)/,
    /(?:生成|画|绘制|做|制作).{0,6}(?:图片|图像|画|照片)/,
    /画一[只个幅张]/,
    /(?:이미지|그림|사진).{0,8}(?:생성|그려|만들어|제작)|(?:생성|그려|만들어).{0,8}(?:이미지|그림|사진)/,
    /\b(?:cria|desenha|gera|faz)\b[^.]{0,40}\b(?:imagem|desenho|foto|ilustracao)\b/i,
    /\b(?:maak|teken|genereer)\b[^.]{0,40}\b(?:afbeelding|beeld|tekening|foto)\b/i,
    /\b(?:buat|hasilkan)\b[^.]{0,30}\b(?:gambar|foto|ilustrasi)\b/i,
    /(?:तस्वीर|छवि|फोटो)\s*(?:बनाओ|बनाएं|बना)|(?:बनाओ|बनाएं).{0,12}(?:तस्वीर|छवि|फोटो)/,
  ];
  /* Fallback classifier: image noun (any language) + imperative
     verb (any language) in one message -> generation, never a
     text refusal. Questions (how/comment/como...) excluded. */
  const IMAGE_NOUN = /(صوره|وره|سوره|صورا|رسمه|لوحه|\bimage\b|\bpicture\b|\bphoto\b|\bdrawing\b|\billustration\b|\bdessin\b|\bimagen\b|\bdibujo\b|\bbild\b|\bzeichnung\b|\bimmagine\b|\bdisegno\b|\bresim\b|\bgoruntu\b|картинк|изображени|рисунок|画像|絵|图片|图像|이미지|그림|\bimagem\b|\bafbeelding\b|\bgambar\b|तस्वीर|छवि)/i;
  const IMPERATIVE = /(انشي|اعمل|ارسم|صمم|ولد|هات|اصنع|جيب|\bdraw\b|\bcreate\b|\bcreated\b|\bgenerate\b|\bgenerated\b|\bmake\b|\bmade\b|\bpaint\b|\brender\b|\bdesign\b|\bdessine\b|\bcree\b|\bgenere\b|\bfais\b|\bdibuja\b|\bcrea\b|\bgenera\b|\bhaz\b|\bzeichne\b|\berstelle\b|\bgeneriere\b|\bmale\b|\bdisegna\b|\bfai\b|olustur|\bciz\b|нарисуй|создай|сгенерируй|描いて|作って|生成|画|绘制|그려|만들어|생성|\bcria\b|\bdesenha\b|\bgera\b|\bmaak\b|\bteken\b|\bbuat\b|बनाओ)/i;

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
     from intent.js isHowToChat — standalone module, regexes
     duplicated like CREATE_VERBS above. Round 1 guarded only
     initial how-to + the classifier gate, so «اشرح ازاي اعمل
     صورة كلب» / "explain how to create an image…" generated
     instead of answering as chat. 'strong' (how-to phrase
     anywhere) is always chat; 'explain' (اشرح/explain…) is chat
     unless it targets an attached image (tools/style edits),
     and never generates/searches. «ارسم لي / draw me…» exempt.
     Input is normalized text (not lowercased here — /i flags). */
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
  const OCR_PATTERNS = [
    /(?:استخرج|اقرا|اقرا|انسخ|طلع|طلع)\s*(?:لي)?\s*(?:النص|الكلام|الكتابه)/,
    /(?:النص|الكلام)\s*(?:اللي|المكتوب)?\s*(?:في|من)\s*الصوره/,
    /\bocr\b/i, /\b(?:extract|read|transcribe)\b[^.]{0,30}\btext\b/i,
    /\b(?:extrais|lis)\b[^.]{0,30}\btexte\b/i, /\b(?:extrae|lee)\b[^.]{0,30}\btexto\b/i,
    /\b(?:extrahiere|lies)\b[^.]{0,30}\btext\b/i, /(?:извлеки|прочитаи)\s+текст/i,
    /(?:文字|テキスト).{0,6}(?:抽出|読み取)/, /(?:提取|识别).{0,6}(?:文字|文本)/,
    /(?:텍스트|글자).{0,6}(?:추출|읽어)/,
  ];
  const QR_PATTERNS = [
    /(?:اقرا|اقرا|امسح|فك|استخرج)\s*(?:لي)?\s*(?:الـ?)?\s*(?:qr|كيو ار|باركود|كود)/i,
    /\b(?:scan|read|decode)\b[^.]{0,20}\b(?:qr|barcode)\b/i,
    /باركود/,
  ];
  function normalizeIntentText(text) {
    return String(text || '').normalize('NFC')
      .replace(/[\u064b-\u0652\u0670\u0640]/g, '')
      .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي').replace(/ئ/g, 'ي').replace(/ؤ/g, 'و')
      .replace(/ı/g, 'i')
      .normalize('NFD').replace(/([A-Za-z])[\u0300-\u036f]+/g, '$1')
      .normalize('NFC');
  }
  /* Style conversion any type (Ahmed: كرتون، أنمي، ليجو, any style
     named). Dictionary maps known styles any language to an English
     img2img style phrase; free-form styles pass through as written. */
  const STYLE_MAP = [
    [/(كرتون|cartoon|dessin anime|caricatura|dibujo animado|zeichentrick|cartone animato|cizgi film|мультфильм|アニメ風|卡通|만화)/i, 'cartoon style, bold outlines, flat vibrant colors'],
    [/(انمي|anime|аниме|アニメ|动漫|애니메)/i, 'anime style, Studio Ghibli inspired, cel shading'],
    [/(ليجو|lego|レゴ|乐高|레고)/i, 'LEGO brick style, everything built from LEGO bricks, minifigure characters'],
    [/(بيكسار|pixar|ピクサー|皮克斯|픽사)/i, 'Pixar 3D animation style, soft lighting, expressive characters'],
    [/(ديزني|disney|ディズニー|迪士尼|디즈니)/i, 'Disney animation style'],
    [/(الوان مائيه|الوان مايه|watercolor|watercolour|aquarelle|acuarela|aquarell|acquerello|suluboya|акварель|水彩|수채화)/i, 'watercolor painting style, soft washes, paper texture'],
    [/(زيتي|oil painting|peinture a l'huile|oleo|olgemalde|pittura a olio|масло|油画|유화)/i, 'classical oil painting style, visible brushstrokes'],
    [/(بكسل|pixel art|pixelado|пиксель|像素|픽셀)/i, 'pixel art style, retro 16-bit'],
    [/(ثلاثي الابعاد|3d|three dimensional|tridimensional|dreidimensional|трехмерн|3D|입체)/i, '3D render style, octane render, detailed'],
    [/(واقعي|photorealistic|realistic|realista|realistisch|realistico|gercekci|реалистич|写实|실사)/i, 'photorealistic, ultra detailed, natural lighting'],
    [/(ابيض واسود|black and white|noir et blanc|blanco y negro|schwarz weiss|bianco e nero|siyah beyaz|черно бел|黑白|흑백)/i, 'black and white photography'],
    [/(كوميكس|كوميك|comic|bande dessinee|comics|fumetto|комикс|漫画|만화책)/i, 'comic book style, halftone dots, bold ink outlines'],
    [/(كلاي|صلصال|clay|claymation|plastilina|пластилин|粘土|클레이)/i, 'claymation stop-motion style, plasticine figures'],
    [/(سايبربانك|cyberpunk|киберпанк|赛博朋克|사이버펑크)/i, 'cyberpunk style, neon lights, futuristic'],
    [/(فان جوخ|van gogh|вангог|梵高|반고흐)/i, 'Van Gogh post-impressionist style, swirling brushstrokes'],
    [/(انميشن|animation style|animacion|animazione|анимаци|动画|애니메이션)/i, 'animated film style'],
    [/(رسم يدوي|hand drawn|hand-drawn|dibujo a mano|handgezeichnet|disegno a mano|el cizimi|рисунок от руки|手绘|손그림)/i, 'hand-drawn sketch style, pencil lines'],
    [/(نيون|neon|неон|霓虹|네온)/i, 'neon glow style, dark background'],
    [/(رعب|horror|horreur|terror|grusel|orrore|korku|ужас|恐怖|공포)/i, 'horror style, dark moody atmosphere'],
    [/(كيوت|kawaii|cute style|mignon|tierno|suss|carino|sevimli|милый|可爱|귀여운)/i, 'kawaii cute style, pastel colors, chibi proportions'],
  ];
  function parseStyle(text) {
    const s = normalizeIntentText(text);
    for (const [re, phrase] of STYLE_MAP) if (re.test(s)) return phrase;
    return null;
  }
  function detectImageIntent(text, opts = {}) {
    const intent = detectIntentInner(text, opts);
    /* Anti-hijack gate: image TOOLS only fire with an attached
       image (or explicit reference to it). Ordinary chat/code that
       merely mentions backgrounds/colors/charts goes to the brain. */
    if (intent && intent.type !== 'generate' && intent.type !== 'websearch' && !intent.contextual && !opts.hasImage
        && !/(الصوره دي|الصوره المرفقه|this image|attached image)/i.test(normalizeIntentText(text))) {
      return null;
    }
    return intent;
  }
  /* Web image SEARCH (v0.5.1): «هات صورة برج إيفل من النت» is a
     search, not generation. Checked before generation patterns. */
  const WEBSEARCH_PATTERNS = [
    /(?:هات|ابحث|دور|جيب|وريني)\s+(?:لي\s+)?(?:عن\s+|علي\s+)?(?:صوره|رسمه)\s+(.+?)\s+(?:من النت|من الانترنت|علي النت|اونلاين|من الويب)/,
    /(?:ابحث|دور)\s+(?:لي\s+)?(?:عن\s+|علي\s+)?(?:صوره|رسمه)\s+(.+)/,
    /\b(?:find|search|get|show)\b[^.]{0,30}\b(?:image|picture|photo)\b[^.]{0,20}\b(?:online|web|internet)\b/i,
    /\b(?:find|search)\b[^.]{0,20}\b(?:image|picture|photo)\s+of\s+(.+)/i,
    /\b(?:cherche|trouve)\b[^.]{0,30}\b(?:image|photo)\b/i,
    /\b(?:busca|encuentra)\b[^.]{0,30}\b(?:imagen|foto)\b/i,
    /\b(?:suche|finde)\b[^.]{0,30}\b(?:bild|foto)\b/i,
    /\b(?:cerca|trova)\b[^.]{0,30}\b(?:immagine|foto)\b/i,
    /(?:resim|fotograf)\s+(?:ara|bul)/i,
    /(?:найди|поищи|покажи)\s+(?:картинку|фото|изображение)/i,
    /(?:画像|写真).{0,6}(?:探して|検索)/,
    /(?:找|搜索).{0,8}(?:图片|照片|图像)/,
    /(?:이미지|사진).{0,6}(?:찾아|검색)/,
    /\b(?:procura|busca)\b[^.]{0,30}\b(?:imagem|foto)\b/i,
  ];
  function extractWebQuery(text) {
    let q = String(text || '').trim(); // keep original spelling (برج إيفل) for search APIs
    q = q.replace(/^(?:هات|ابحث|دور|جيب|وريني)\s+(?:لي\s+)?(?:عن\s+|على\s+|علي\s+)?(?:صورة|صوره|رسمة|رسمه)\s+/, '')
      .replace(/\s+(?:من النت|من الإنترنت|من الانترنت|على النت|علي النت|اونلاين|أونلاين|من الويب)\s*$/, '')
      .replace(/^(?:find|search|get|show)(?:\s+me)?\s+(?:an?\s+)?(?:image|picture|photo)\s+(?:of\s+)?/i, '')
      .replace(/\s+(?:online|on the web|from the internet)\s*$/i, '')
      .replace(/^(?:cherche|trouve)(?:-moi)?\s+(?:une\s+)?(?:image|photo)\s+(?:de\s+|d\s*)?/i, '')
      .replace(/^(?:busca|encuentra)\s+(?:una\s+)?(?:imagen|foto)\s+(?:de\s+)?/i, '')
      .replace(/^(?:suche|finde)\s+(?:ein\s+)?(?:bild|foto)\s+(?:von\s+)?/i, '')
      .replace(/^(?:cerca|trova)\s+(?:un\s+|una\s+)?(?:immagine|foto)\s+(?:di\s+)?/i, '')
      .replace(/^(?:найди|поищи|покажи)\s+(?:картинку|фото|изображение)\s*/i, '')
      .trim();
    return q || String(text || '').trim();
  }
  /* Parse provider responses into {title,imageUrl,sourceUrl,site,license}. */
  function parseWikimedia(json) {
    const pages = Object.values((json && json.query && json.query.pages) || {});
    return pages.map((pg) => {
      const info = (pg.imageinfo || [])[0] || {};
      const meta = info.extmetadata || {};
      return {
        title: String(pg.title || '').replace(/^File:/, '').replace(/\.(jpe?g|png|webp|gif)$/i, ''),
        imageUrl: info.thumburl || info.url || '',
        sourceUrl: info.descriptionurl || ('https://commons.wikimedia.org/wiki/' + encodeURIComponent(pg.title || '')),
        site: 'Wikimedia Commons',
        license: (meta.LicenseShortName && meta.LicenseShortName.value) || 'See source',
      };
    }).filter((r) => r.imageUrl);
  }
  function parseOpenverse(json) {
    return ((json && json.results) || []).map((r) => ({
      title: r.title || 'Image',
      imageUrl: r.url || '',
      sourceUrl: r.foreign_landing_url || r.url || '',
      site: r.source || 'Openverse',
      license: [r.license, r.license_version].filter(Boolean).join(' ').toUpperCase() || 'See source',
    })).filter((r) => r.imageUrl);
  }
  function detectIntentInner(text, opts = {}) {
    const orig = String(text || '').trim();
    const s = normalizeIntentText(orig).trim();
    if (!s) return null;
    const hasImage = !!opts.hasImage;
    const explicitAttached = /(الصوره دي|الصوره المرفقه|this image|attached image)/i.test(s);
    /* Anti-hijack ahead of every rule below (round 2): strong
       how-to is chat even with an image attached; explain-start
       is chat with nothing attached/explicit to work on. */
    const howTo = howToKind(s);
    if (howTo === 'strong' || (howTo === 'explain' && !hasImage && !explicitAttached)) {
      return null;
    }
    if (!howTo && WEBSEARCH_PATTERNS.some((r) => r.test(s))) {
      return { type: 'websearch', query: extractWebQuery(orig) };
    }
    const refOp = /(لبس|يلبس|تلبس|هدوم|ملابس|outfit|dress (?:him|her|them|the person)|wear|vetir|vestir|anziehen|vestire|giydir|одень)/i.test(s) ? 'outfit'
      : /(ابتسام|يبتسم|تبتسم|ابتسم|ضحك|smile|smiling|sourire|sonrie|sonrisa|lacheln|sorriso|gulumse|улыб)/i.test(s) ? 'expression'
      : /(وضعيه|وضعية|pose|posture|posa|durus|поза)/i.test(s) && /(غير|بدل|change|make|خلي|haz|mach|cambia)/i.test(s) ? 'pose' : /(غير|بدل|خلي|change|make)[^.]{0,20}(وضعيته|وضعيتها|يقعد|تقعد|يقف|تقف|sit|sitting|stand|standing)/i.test(s) ? 'pose'
      : /(غير|بدل|خلي|change|replace|swap|make|cambia|changez|andere|degistir|замени)[^.]{0,30}(خلفيه|background|fond|fondo|hintergrund|sfondo|arka plan|фон)/i.test(s) ? 'background'
      : (opts.imageCount > 1 && /(ادمج|ركب|حط|combine|merge|put|place|ensemble|juntos|zusammen|insieme|birlestir|объедини)/i.test(s)) ? 'combine' : null;
    if (refOp && (hasImage || opts.imageCount > 0)) return { type: 'edit', prompt: orig, operation: refOp, reference: true };
    if (/(شيل|ازيل|ازل|احذف|remove|delete)[^.]{0,25}(خلفيه|background|bg\b)/i.test(s)
        || /(خلفيه|background)[^.]{0,15}(شفافه|transparent)/i.test(s)) return { type: 'bgremove' };
    if (/((استخرج|طلع|طلع|ايه|ايه).{0,20}(الوان|الوان).{0,15}(الصوره|الصوره)|color palette|dominant colors|palette of)/i.test(s)) return { type: 'palette' };
    if (/(حلل|حلل|تحليل|analyze|analyse|اشرح|explain)[^.]{0,25}(بياني|chart|graph|جدول|table)/i.test(s)) return { type: 'chart' };
    if (/(كولاج|collage|شبكه صور)/i.test(s)) return { type: 'collage' };
    const social = s.match(/(انستجرام|انستغرام|instagram|ig\b|ستوري|story|يوتيوب|youtube|thumbnail|فيسبوك|facebook|cover|غلاف)/i);
    if (social && /(مقاس|resize|حجم|size|اعملها|حول|حول|قص)/i.test(s)) {
      const k = social[1].toLowerCase();
      const preset = /ستوري|story/.test(k) ? 'story' : /يوتيوب|youtube|thumbnail/.test(k) ? 'youtube'
        : /فيسبوك|facebook|cover|غلاف/.test(k) ? 'fbcover' : 'igpost';
      return { type: 'social', preset };
    }
    const overlay = orig.match(/(?:اكتب|ضيف|اضف|add|write|put)\s+(?:نص\s+)?["«“](.+?)["»”]/i)
      || orig.match(/(?:اكتب|ضيف|أضف)\s+(.+?)\s+(?:على|علي)\s+(?:الصورة|الصوره)/i);
    if (overlay && /(اكتب|ضيف|اضف|add text|write)/i.test(s)) {
      return { type: 'overlay', text: overlay[1].trim().slice(0, 80) };
    }
    if (/(كبر|كبر|upscale|enhance|حسن|حسن|وضح|وضح|sharpen)/i.test(s)
        && /(صوره|image)/i.test(s) && !/(كود|code|خط|font)/i.test(s)) return { type: 'upscale' };
    if (OCR_PATTERNS.some((r) => r.test(s))) return { type: 'ocr' };
    if (QR_PATTERNS.some((r) => r.test(s))) return { type: 'qr' };
    const conv = s.match(/(?:حول|حول|convert|change)[^.]{0,30}?\b(png|jpe?g|webp)\b/i)
      || s.match(/\b(?:to|الي|الي)\s+(png|jpe?g|webp)\b/i);
    if (conv && /(حول|حول|convert|change|صوره|image)/i.test(s)) {
      return { type: 'convert', format: conv[1].toLowerCase().replace('jpeg', 'jpg') };
    }
    if (/(صغر|صغر|اضغط|قلل|قلل|compress|resize|shrink|smaller)/i.test(s)
        && /(صوره|image)/i.test(s) && !/(خط|font|كود|code)/i.test(s)) return { type: 'compress' };
    /* Contextual edit (Ahmed live: after generated dog, «خليها صوره
       كرتونيه» -> refusal garble). Pronoun edit verbs any language
       use the LAST image in chat as source; app asks for an image
       in the input language when none exists. Never text refusal. */
    if (/^(?:خليها|خليه|خليهم|حولها|حوله|عدلها|عدله|غيرها|غيره|اعملها|اعمله|بدلها|خلي الصوره|حول الصوره)(?:\s|$)/.test(s)
        || /^(?:make|turn|change|convert|transform|edit)\s+(?:it|this|that)\b/i.test(s)
        || /^(?:rends[- ]la|fais[- ]en|transforme[- ]la|change[- ]la)\b/i.test(s)
        || /^(?:hazla|conviertela|vuelvela|cambiala)\b/i.test(s)
        || /^(?:mach sie|verwandle sie|andere sie)\b/i.test(s)
        || /^(?:rendila|trasformala|cambiala)\b/i.test(s)
        || /^(?:onu|bunu)\b[^.]{0,40}\b(?:yap|cevir|donustur)\b/i.test(s)
        || /^(?:сделай ее|преврати ее|измени ее)/i.test(s)
        || /^(?:それを|これを)/.test(orig) || /^(?:把它|将它)/.test(orig)
        || /^(?:그걸|이걸|그것을)/.test(orig)) {
      return { type: 'edit', prompt: orig, contextual: true, style: parseStyle(orig) };
    }
    if (/(?:^|\s)(عدل|عدل|غير|غير|بدل|بدل)(?:\s|$)|\b(edit|change|modify|transform)\b/i.test(s)
        && /(الصوره|الصوره|this image|the image)/i.test(s) && !/(css|كود|code|صفحه|page)/i.test(s)) {
      return { type: 'edit', prompt: s };
    }
    /* Explain-start with an attached image reached here only for
       tools/edits above; it must never fall through to generation. */
    if (howTo) return null;
    if (GEN_PATTERNS.some((r) => r.test(s))) return { type: 'generate', prompt: orig };
    /* Bare «صوره كلب بيجري» / "image of a dog" style (no attached
       image to refer to). */
    if (!hasImage && /^(?:صوره|رسمه|لوحه)\s+(?!دي\b|ده\b|المرفقه\b)\S+/i.test(s)) {
      return { type: 'generate', prompt: orig };
    }
    /* Image noun + create verb (exact or voice-typo fuzzy, v0.6.2
       «تنشق لي صورة») ALWAYS generates, never a text refusal. */
    if (IMAGE_NOUN.test(s) && (IMPERATIVE.test(s) || hasFuzzyCreateVerb(s))) {
      return { type: 'generate', prompt: orig };
    }
    /* Bare subject (Ahmed live: «create dog cat» -> Spanish
       clarification, no image). create/make/draw/show + a short
       subject with no image noun = generate an image of it
       (dog and cat together). Tech/text creations excluded so
       «create a function/account/website» stays with the brain. */
    let bare = s.match(/^(?:create|make|made|draw|drew|paint|generate|render|design|produce|show(?:\s+me)?|fais|haz|mach|fai|faz|yap)\s+(?:me\s+)?(?:a\s+|an\s+|the\s+)?(.+)$/i);
    if (!bare) {
      const fuzzyBare = s.match(/^(\S+)\s+(?:لي\s+|me\s+)?(?:a\s+|an\s+|the\s+)?(.+)$/i);
      /* typoOnly: exact Arabic verbs keep old behavior («اعمل حساب»
         is not an image); only mangled verbs open the bare path. */
      if (fuzzyBare && isFuzzyCreateVerb(fuzzyBare[1].toLowerCase(), true)
          && !/(فيديو|video|clip|مقطع)/i.test(s)) bare = [fuzzyBare[0], fuzzyBare[2]];
    }
    if (bare) {
      const subject = bare[1].trim().replace(/[.?!]+$/, '');
      const words = subject.split(/\s+/).filter(Boolean);
      const notImage = /\b(function|code|app|application|website|webpage|page|account|password|file|folder|project|table|database|api|button|form|plan|list|summary|story|poem|song|essay|email|letter|resume|cv|presentation|document|spreadsheet|script|program|class|component|server|game|video|animation|gif|chart|graph|diagram|map|calendar|schedule|reminder|note|message|text|paragraph|article|blog|post|caption|title|name|idea|joke|recipe|workout|diet|budget)\b/i;
      if (words.length >= 1 && words.length <= 6 && !notImage.test(subject)) {
        return { type: 'generate', prompt: 'image of ' + subject, subject };
      }
    }
    return null;
  }
  function pollinationsUrl(prompt, seed) {
    const p = encodeURIComponent(String(prompt || '').slice(0, 800));
    return `https://image.pollinations.ai/prompt/${p}?width=1024&height=1024&model=flux&nologo=true&seed=${seed || Math.floor(Math.random() * 1e9)}`;
  }
  function verifyPrompt(request, replyLanguageName) {
    return 'You are verifying an AI-generated image before it is sent to the user. '
      + `The user asked for: "${request}". Look at the image carefully. `
      + 'STRICT checklist — match=true ONLY if EVERY item passes: (1) every requested subject/object is present, (2) the requested action/pose is actually happening (e.g. jumping means airborne over the barrier, not standing or being held), (3) requested setting/objects present, (4) NO extra person/animal/object that was not requested, (5) correct counts, (6) no garbled text, extra limbs/faces/fingers or broken anatomy. If any item fails or you are unsure, match=false. '
      + 'nothing obviously broken. Reply ONLY with JSON: '
      + '{"match": true or false, "checks":{"subjects":true,"action":true,"objects":true,"noExtra":true,"anatomy":true}, "issues": "short description or empty", '
      + '"correctedPrompt": "improved English generation prompt if match is false, else empty"}. '
      + 'Write "issues" in ' + (replyLanguageName || 'the user language') + ' (it is shown to the user); correctedPrompt stays English.';
  }
  function parseVerdict(text) {
    const s = String(text || '');
    const m = s.match(/\{[\s\S]*\}/);
    if (m) {
      try {
        const j = JSON.parse(m[0]);
        const checks=j.checks&&typeof j.checks==='object'?Object.values(j.checks):[]; return { match: !!j.match && checks.length>=5 && checks.every(v=>v===true), issues: String(j.issues || ''),
          correctedPrompt: String(j.correctedPrompt || '') };
      } catch (_) {}
    }
    /* Loose yes/match text is NOT verification — inconclusive. */
    return null; // unparseable = verification inconclusive
  }
  const SOCIAL_PRESETS = {
    igpost: { w: 1080, h: 1080 }, story: { w: 1080, h: 1920 },
    youtube: { w: 1280, h: 720 }, fbcover: { w: 1640, h: 924 },
  };
  /* k-means palette over sampled RGB pixels -> exact hex list. */
  function extractPalette(pixels, k = 5) {
    const pts = [];
    for (let i = 0; i < pixels.length; i += 16) pts.push([pixels[i], pixels[i+1], pixels[i+2]]);
    if (!pts.length) return [];
    let centers = pts.filter((_, i) => i % Math.max(1, Math.floor(pts.length / k)) === 0).slice(0, k);
    while (centers.length < k) centers.push(pts[centers.length % pts.length]);
    for (let iter = 0; iter < 12; iter += 1) {
      const groups = centers.map(() => []);
      for (const pt of pts) {
        let best = 0, bd = Infinity;
        centers.forEach((c, ci) => { const d = (pt[0]-c[0])**2 + (pt[1]-c[1])**2 + (pt[2]-c[2])**2;
          if (d < bd) { bd = d; best = ci; } });
        groups[best].push(pt);
      }
      centers = groups.map((g, ci) => g.length
        ? [0,1,2].map((ch) => Math.round(g.reduce((a, pt) => a + pt[ch], 0) / g.length))
        : centers[ci]);
    }
    const hex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
    return [...new Set(centers.map(hex))];
  }
  function chartPrompt(replyLanguageName) {
    return 'Analyze this chart/table image. Report: title, axes/labels, '
      + 'key values (exact numbers), trend/comparison, and the main takeaway. '
      + 'Answer ONLY in ' + (replyLanguageName || 'the user language')
      + ', regardless of the app interface language. '
      + 'Never invent numbers you cannot read; mark unreadable values.';
  }
  const CHART_PROMPT = chartPrompt(null);
  const OCR_PROMPT = 'Extract ALL text visible in this image exactly as written, '
    + 'preserving line breaks and the original language/script. '
    + 'Output ONLY the extracted text, no commentary. If there is no text, reply with exactly: [no text]';
  return { detectImageIntent, howToKind, parseStyle, normalizeIntentText, extractWebQuery, parseWikimedia, parseOpenverse, pollinationsUrl, verifyPrompt, parseVerdict, OCR_PROMPT, CHART_PROMPT, chartPrompt, SOCIAL_PRESETS, extractPalette };
});
