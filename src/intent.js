'use strict';
/* Nemo AI hybrid NLP intent layer (v0.6.2, Ahmed: «add NLP intent
   understanding generally»).
   Layer 1 (existing): fast deterministic rules in video.js /
   imagegen.js — they decide instantly; only the deterministic
   how-to/explain anti-hijack guard (isHowToChat, shared with both
   detect functions and handleSend) runs ahead of them.
   Layer 2 (here): ONLY when the rules are uncertain AND the message
   looks media-ish (media noun incl. misspellings, create/want verb,
   style word, scene + duration...) a brain classifies it into
   strict JSON at temperature 0, capped at ~4s. Timeout, no brain,
   or malformed JSON -> fall back to the rules result (normal chat).
   Normal chat never reaches the classifier, so it is never delayed
   or misrouted by it. Pure logic, Node-testable; app.js owns the
   actual brain call (configured cloud brain, local Ollama fallback
   via the normal brain order). */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoIntent = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const INTENTS = ['chat', 'image_generate', 'image_edit',
    'video_generate', 'video_edit', 'web_image', 'web_video', 'style'];
  const DEFAULT_TIMEOUT_MS = 4000;

  /* Same normalization as image/video intent (Arabic إ/ة/ى/ئ,
     diacritics, Latin accents) so garbled spellings compare equal. */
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

  /* Damerau edit-distance <= 1 (substitution, insertion, deletion,
     adjacent transposition): vidio~video, تنشق~تنشي, creat~create. */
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
  function tokensOf(s) {
    return s.split(/\s+/).map((t) => t.replace(/[^\p{L}\p{N}]/gu, ''))
      .filter(Boolean);
  }
  function fuzzyHasToken(tokens, canonicals) {
    return tokens.some((tok) => {
      /* Exact membership BEFORE stripping a leading و/ف conjunction:
         «فيديو» itself starts with ف, so stripping first turned it
         into «يديو» and the media noun never matched (v0.6.2 review
         B1: «عايز فيديو كلب» stayed text chat). */
      if (canonicals.includes(tok)) return true;
      let t = tok;
      if (t.length > 4 && (t[0] === 'و' || t[0] === 'ف')) t = t.slice(1);
      if (canonicals.includes(t)) return true;
      return [tok, t].some((c) => c.length >= 4
        && canonicals.some((v) => v[0] === c[0] && editDistance1(c, v)));
    });
  }

  const MEDIA_NOUNS = [
    'فيديو', 'مقطع', 'صوره', 'وره', 'سوره', 'رسمه', 'لوحه', 'تصميم',
    'video', 'clip', 'film', 'image', 'picture', 'photo', 'drawing',
    'illustration', 'dessin', 'imagen', 'dibujo', 'bild', 'zeichnung',
    'immagine', 'disegno', 'resim', 'goruntu', 'imagem', 'afbeelding',
    'gambar', 'видео', 'картинку', 'изображение',
  ];
  const CREATE_VERBS = [
    'انشي', 'تنشي', 'انشا', 'تنشا', 'اعمل', 'اصنع', 'ارسم', 'صمم',
    'ولد', 'اخلق', 'create', 'generate', 'make', 'draw', 'paint',
    'design', 'render', 'produce', 'cree', 'genere', 'dessine',
    'crea', 'genera', 'dibuja', 'erstelle', 'generiere', 'zeichne',
    'disegna', 'olustur', 'cria', 'desenha', 'gera', 'maak', 'teken',
    'buat', 'made','created','creating','generated','generating','drew','drawing','painted','designed','rendered','produced','fais','fait','fabrique','haz','hecho','disena','mach','mache','gemacht','male','fai','fatto','yap','yapti','faz','feito','gemaakt','dibuat','banao','banaya','بساز','درست','צור','צייר','φτιαξε','zrob','stworz','створи','tao','lam','ทำ','สร้าง', 'создай', 'сгенерируй', 'сделай', 'нарисуй',
  ];
  const WANT_RE = /(عايز|عاوز|نفسي|اريد|بدي|ابغي|محتاج|\bwant\b|\bwish\b|je veux|je voudrais|quiero|ich will|ich mochte|voglio|istiyorum|хочу)/i;
  const STYLE_RE = /(كرتون|انمي|ليجو|بيكسار|ديزني|ستايل|cartoon|anime|lego|pixar|disney|watercolor|pixel|style|estilo|stile|stil|стиль)/i;
  const SCENE_RE = /(بينط|بيجري|بيمشي|بيرقص|بيطير|jumping|running|walking|dancing|flying|sauter|saute|courir|saltando|corriendo|springt|lauft|salta|corre)/i;
  const DURATION_RE = /(\d+\s*(ثواني|ثانيه|seconds?|secondes?|segundos?|sekunden?)|خمس ثواني|عشر ثواني|five seconds|cinq secondes)/i;
  const EDIT_RE = /(خليها|خليه|حولها|حوله|عدلها|غيرها|make it|turn it|change it|rends-la|hazla|mach sie|rendila)/i;
  /* Deterministic anti-hijack guards (v0.6.2 review B2): how-to /
     explain questions and past-event mentions are chat, decided
     HERE — never left to a weak classifier that could route
     «ازاي اعمل فيديو كلب بينط خمس ثواني؟» to generation. The
     starter pattern mirrors the rules guard in video.js/imagegen.js
     (normalized text: cómo->como, nasıl->nasil, vidéo->video);
     the phrase pattern catches non-initial «how to…» / «ازاي اعمل…».
     Explicit «اعمل لي / make me…» requests are exempt, as in rules. */
  const HOWTO_START_RE = /^[¿¡\s]*(?:(?:how|what|comment|como|wie|come|nasil|как)\b|(?:ازاي|كيف|ايه)(?:\s|$))/i;
  const HOWTO_PHRASE_RE = /(\bhow to\b|\bcomment (?:faire|creer)\b|\bcomo (?:hacer|crear)\b|\bwie man\b|\bcome (?:fare|creare)\b|\bnasil yapilir\b|как (?:сделать|создать)|(?:ازاي|كيف)\s+(?:اعمل|اصنع|انشي|ارسم|اصمم|اخلق))/i;
  const EXPLAIN_START_RE = /^[¿¡\s]*(?:(?:اشرح|علمني|عرفني)(?:\s|$)|(?:explain|describe|teach me|explique|explica|erklar\w*|spiega|anlat|объясни|説明|解释|설명)\b)/i;
  const MAKE_ME_RE = /(اعمل لي|ارسم لي|make me|draw me|cree-moi|dessine-moi|dibuja)/i;
  const PAST_EVENT_RE = /(شفت|شاهدت|امبارح|(?:^|\s)امس(?:\s|$)|\bsaw\b|\bwatched\b|\byesterday\b|\bhier\b|\bayer\b|\bgestern\b|\bieri\b|\bdun\b|вчера|昨日|昨天|어제)/i;
  /* Shared anti-hijack predicate (v0.6.2 review round 2): the
     guards above must ALSO run ahead of the rules layer — round 1
     only closed the classifier gate, so non-initial how-to
     («قولي ازاي اعمل فيديو كلب», "tell me how to make a video…",
     «اشرح ازاي اعمل صورة كلب») still generated via video.js /
     imagegen.js detect. Exported for app.js handleSend; the same
     regexes are ported into both detect functions (standalone
     modules, no imports). «اعمل لي / make me…» stays exempt. */
  function isHowToChat(text) {
    const s = normalizeText(text).trim();
    if (!s || MAKE_ME_RE.test(s)) return false;
    return HOWTO_START_RE.test(s) || HOWTO_PHRASE_RE.test(s)
      || EXPLAIN_START_RE.test(s);
  }

  /* Gate: is this message media-ish enough to spend a classifier
     call on, given the rules already said "not sure"? Normal chat,
     questions, code and explanations return false and are never
     delayed. Attached media lowers the bar (edit/style talk). */
  function shouldClassify(text, opts = {}) {
    const s = normalizeText(text).trim();
    if (!s || s.length < 3) return false;
    if (isHowToChat(s)) return false;
    const tokens = tokensOf(s);
    const mediaNoun = fuzzyHasToken(tokens, MEDIA_NOUNS)
      || /(動画|ビデオ|视频|影片|동영상|画像|絵|图片|图像|이미지|그림)/.test(s);
    const createVerb = fuzzyHasToken(tokens, CREATE_VERBS);
    const want = WANT_RE.test(s);
    const style = STYLE_RE.test(s);
    const scene = SCENE_RE.test(s);
    /* Past-event mention («شفت فيديو امبارح») is chat unless the
       same message also asks for something new (want/create/edit). */
    if (PAST_EVENT_RE.test(s) && !want && !createVerb && !EDIT_RE.test(s)) {
      return false;
    }
    if (mediaNoun) return true;
    if (createVerb && (scene || style || DURATION_RE.test(s))) return true;
    if (want && (scene || style)) return true;
    if (style && (EDIT_RE.test(s) || opts.hasImage || opts.hasVideo)) return true;
    if (EDIT_RE.test(s) && (opts.hasImage || opts.hasVideo)) return true;
    return false;
  }

  /* Strict-JSON classifier prompt. Subject for generation is an
     English visual description (image/video models understand it
     best); the REPLY language is handled by the app from the input
     language, never from this JSON. */
  function buildClassifierMessages(text) {
    return [
      { role: 'system', content:
        'You are an intent classifier for a personal AI assistant. '
        + 'The user message may be garbled voice transcription in any language '
        + '(e.g. Arabic «تنشق» means «تنشئ» create, «ورة» means «صورة» image, '
        + 'French "vidio" means "vidéo"). Understand the MEANING, not the spelling.\n'
        + 'Reply with ONLY one JSON object, no markdown, no explanation:\n'
        + '{"intent":"chat|image_generate|image_edit|video_generate|video_edit|web_image|web_video|style",'
        + '"subject":"...","duration":null,"style":null,"lang":"ar"}\n'
        + 'Rules:\n'
        + '- image_generate / video_generate: user asks to CREATE a new image/video '
        + '(subject = concise English visual description of what to generate).\n'
        + '- image_edit / video_edit: user asks to change attached/existing media.\n'
        + '- web_image / web_video: user asks to FIND existing media online '
        + '(subject = search query in the user language).\n'
        + '- style: user asks to restyle media into a named style (style = the style).\n'
        + '- chat: everything else — questions, explanations, code, mentions of '
        + 'media in passing, past events, how-to questions. When in doubt, chat.\n'
        + '- duration: video length in seconds as a number if stated '
        + '(spelled-out numbers count: خمس ثواني / five seconds / cinq secondes = 5), else null.\n'
        + '- lang: ISO code of the user message language.\n'
        + 'Examples:\n'
        + '«تعرف تنشق لي في فيديو كلبي بيمشي أو كلبي بينط حاجز تمام خمس ثواني» -> '
        + '{"intent":"video_generate","subject":"a dog walking and jumping over a barrier","duration":5,"style":null,"lang":"ar"}\n'
        + '«نفسي اشوف كلبي وهو بينط فوق سور في مقطع قصير» -> '
        + '{"intent":"video_generate","subject":"a dog jumping over a fence","duration":null,"style":null,"lang":"ar"}\n'
        + '"tu peux me crée une vidio de mon chien qui saute une barrière, cinq secondes" -> '
        + '{"intent":"video_generate","subject":"a dog jumping over a barrier","duration":5,"style":null,"lang":"fr"}\n'
        + '«شفت فيديو امبارح عن القطط» -> '
        + '{"intent":"chat","subject":"","duration":null,"style":null,"lang":"ar"}' },
      { role: 'user', content: String(text || '').slice(0, 600) },
    ];
  }

  function cleanString(v, cap) {
    if (typeof v !== 'string') return '';
    return v.replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ').trim().slice(0, cap);
  }
  /* Validate/sanitize the classifier reply. Anything malformed,
     off-schema or unknown-intent returns null (= fall back). */
  function parseClassifierReply(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return null;
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    let data;
    try { data = JSON.parse(raw.slice(start, end + 1)); } catch (_) { return null; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    if (!INTENTS.includes(data.intent)) return null;
    let duration = null;
    if (data.duration !== null && data.duration !== undefined) {
      const n = Number(data.duration);
      if (Number.isFinite(n) && n > 0) duration = Math.min(600, Math.max(1, Math.round(n * 10) / 10));
    }
    const lang = typeof data.lang === 'string' && /^[a-z]{2,3}$/i.test(data.lang.trim())
      ? data.lang.trim().toLowerCase() : null;
    return {
      intent: data.intent,
      subject: cleanString(data.subject, 200),
      duration,
      style: cleanString(data.style, 60) || null,
      lang,
    };
  }

  /* Classify with a hard latency cap. askFn(messages) -> raw text
     (app wires it to the configured brains at temperature 0).
     Timeout / error / malformed -> null, caller falls back. */
  async function classifyIntent(text, { askFn, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    if (!askFn) return null;
    let timer = null;
    try {
      const raw = await Promise.race([
        Promise.resolve().then(() => askFn(buildClassifierMessages(text))),
        new Promise((resolve) => { timer = setTimeout(() => resolve(null), timeoutMs); }),
      ]);
      return parseClassifierReply(raw);
    } catch (_) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /* Hybrid resolution: rules first (injected so this stays pure),
     classifier only when rules are uncertain + media-ish.
     Returns { source:'rules'|'classifier'|'chat', video, image, classified }. */
  async function resolveIntent(text, opts = {}) {
    let { ruleVideo = null, ruleImage = null } = opts;
    const { askFn = null,
      timeoutMs = DEFAULT_TIMEOUT_MS, hasImage = false, hasVideo = false } = opts;
    /* Anti-hijack ahead of rules (round 2): a how-to/explain
       question is chat even if a rules layer handed us a
       generate/websearch intent. Attached-media tool intents
       (describe/style/edit…) are not generation and pass through. */
    if (isHowToChat(text)) {
      if (ruleVideo && (ruleVideo.type === 'generate' || ruleVideo.type === 'websearch')) ruleVideo = null;
      if (ruleImage && (ruleImage.type === 'generate' || ruleImage.type === 'websearch')) ruleImage = null;
    }
    if (ruleVideo || ruleImage) {
      return { source: 'rules', video: ruleVideo, image: ruleImage, classified: null };
    }
    if (!askFn || !shouldClassify(text, { hasImage, hasVideo })) {
      return { source: 'chat', video: null, image: null, classified: null };
    }
    const classified = await classifyIntent(text, { askFn, timeoutMs });
    if (!classified || classified.intent === 'chat') {
      return { source: 'chat', video: null, image: null, classified };
    }
    return { source: 'classifier', video: null, image: null, classified };
  }

  return {
    INTENTS, DEFAULT_TIMEOUT_MS, normalizeText, shouldClassify,
    isHowToChat, HOWTO_START_RE, HOWTO_PHRASE_RE, EXPLAIN_START_RE,
    MAKE_ME_RE, buildClassifierMessages, parseClassifierReply,
    classifyIntent, resolveIntent,
  };
});
