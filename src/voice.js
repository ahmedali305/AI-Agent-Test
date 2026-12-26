'use strict';
/* Nemo AI voice input (v0.4.8): record locally with MediaRecorder,
   transcribe with multilingual Whisper (~100 languages, auto-detect
   by default) — either locally on the device (Electron main process,
   see local-whisper.js; works with zero keys, offline after a
   one-time model download) or in the cloud through a Groq/OpenAI
   brain the user already saved.

   Why not webkitSpeechRecognition? In Electron there is no Google
   speech service behind it, so recognition errors out
   (service-not-allowed / network) and ends instantly — the mic
   "starts then stops". When it did produce text it used a single
   navigator.language, so Arabic/English/French speech came out as
   gibberish. Whisper fixes both, and the transcript is put in the
   composer for review — never auto-sent.

   Cloud path: only Groq and OpenAI brains are used, because those
   are the two providers whose OpenAI-compatible
   /audio/transcriptions endpoint and Whisper model names are known
   for sure. Gemini/OpenRouter support is NOT guessed.

   Works in browser (window.NemoVoice) and Node (module.exports). */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoVoice = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const LANGUAGES = [
    { code: 'auto', label: 'تلقائي — يكتشف اللغة', name: null },
    { code: 'ar', label: 'عربي', name: 'arabic' },
    { code: 'en', label: 'English', name: 'english' },
    { code: 'fr', label: 'Français', name: 'french' },
    { code: 'es', label: 'Español', name: 'spanish' },
    { code: 'de', label: 'Deutsch', name: 'german' },
    { code: 'af', label: 'Afrikaans', name: 'afrikaans' },
    { code: 'am', label: 'Amharic', name: 'amharic' },
    { code: 'as', label: 'Assamese', name: 'assamese' },
    { code: 'az', label: 'Azerbaijani', name: 'azerbaijani' },
    { code: 'ba', label: 'Bashkir', name: 'bashkir' },
    { code: 'be', label: 'Belarusian', name: 'belarusian' },
    { code: 'bg', label: 'Bulgarian', name: 'bulgarian' },
    { code: 'bn', label: 'Bengali', name: 'bengali' },
    { code: 'bo', label: 'Tibetan', name: 'tibetan' },
    { code: 'br', label: 'Breton', name: 'breton' },
    { code: 'bs', label: 'Bosnian', name: 'bosnian' },
    { code: 'ca', label: 'Catalan', name: 'catalan' },
    { code: 'cs', label: 'Czech', name: 'czech' },
    { code: 'cy', label: 'Welsh', name: 'welsh' },
    { code: 'da', label: 'Danish', name: 'danish' },
    { code: 'el', label: 'Greek', name: 'greek' },
    { code: 'et', label: 'Estonian', name: 'estonian' },
    { code: 'eu', label: 'Basque', name: 'basque' },
    { code: 'fa', label: 'Persian', name: 'persian' },
    { code: 'fi', label: 'Finnish', name: 'finnish' },
    { code: 'fo', label: 'Faroese', name: 'faroese' },
    { code: 'gl', label: 'Galician', name: 'galician' },
    { code: 'gu', label: 'Gujarati', name: 'gujarati' },
    { code: 'ha', label: 'Hausa', name: 'hausa' },
    { code: 'haw', label: 'Hawaiian', name: 'hawaiian' },
    { code: 'he', label: 'Hebrew', name: 'hebrew' },
    { code: 'hi', label: 'Hindi', name: 'hindi' },
    { code: 'hr', label: 'Croatian', name: 'croatian' },
    { code: 'ht', label: 'Haitian Creole', name: 'haitian creole' },
    { code: 'hu', label: 'Hungarian', name: 'hungarian' },
    { code: 'hy', label: 'Armenian', name: 'armenian' },
    { code: 'id', label: 'Indonesian', name: 'indonesian' },
    { code: 'is', label: 'Icelandic', name: 'icelandic' },
    { code: 'it', label: 'Italian', name: 'italian' },
    { code: 'ja', label: 'Japanese', name: 'japanese' },
    { code: 'jw', label: 'Javanese', name: 'javanese' },
    { code: 'ka', label: 'Georgian', name: 'georgian' },
    { code: 'kk', label: 'Kazakh', name: 'kazakh' },
    { code: 'km', label: 'Khmer', name: 'khmer' },
    { code: 'kn', label: 'Kannada', name: 'kannada' },
    { code: 'ko', label: 'Korean', name: 'korean' },
    { code: 'la', label: 'Latin', name: 'latin' },
    { code: 'lb', label: 'Luxembourgish', name: 'luxembourgish' },
    { code: 'ln', label: 'Lingala', name: 'lingala' },
    { code: 'lo', label: 'Lao', name: 'lao' },
    { code: 'lt', label: 'Lithuanian', name: 'lithuanian' },
    { code: 'lv', label: 'Latvian', name: 'latvian' },
    { code: 'mg', label: 'Malagasy', name: 'malagasy' },
    { code: 'mi', label: 'Maori', name: 'maori' },
    { code: 'mk', label: 'Macedonian', name: 'macedonian' },
    { code: 'ml', label: 'Malayalam', name: 'malayalam' },
    { code: 'mn', label: 'Mongolian', name: 'mongolian' },
    { code: 'mr', label: 'Marathi', name: 'marathi' },
    { code: 'ms', label: 'Malay', name: 'malay' },
    { code: 'mt', label: 'Maltese', name: 'maltese' },
    { code: 'my', label: 'Myanmar', name: 'myanmar' },
    { code: 'ne', label: 'Nepali', name: 'nepali' },
    { code: 'nl', label: 'Dutch', name: 'dutch' },
    { code: 'nn', label: 'Nynorsk', name: 'nynorsk' },
    { code: 'no', label: 'Norwegian', name: 'norwegian' },
    { code: 'oc', label: 'Occitan', name: 'occitan' },
    { code: 'pa', label: 'Punjabi', name: 'punjabi' },
    { code: 'pl', label: 'Polish', name: 'polish' },
    { code: 'ps', label: 'Pashto', name: 'pashto' },
    { code: 'pt', label: 'Portuguese', name: 'portuguese' },
    { code: 'ro', label: 'Romanian', name: 'romanian' },
    { code: 'ru', label: 'Russian', name: 'russian' },
    { code: 'sa', label: 'Sanskrit', name: 'sanskrit' },
    { code: 'sd', label: 'Sindhi', name: 'sindhi' },
    { code: 'si', label: 'Sinhala', name: 'sinhala' },
    { code: 'sk', label: 'Slovak', name: 'slovak' },
    { code: 'sl', label: 'Slovenian', name: 'slovenian' },
    { code: 'sn', label: 'Shona', name: 'shona' },
    { code: 'so', label: 'Somali', name: 'somali' },
    { code: 'sq', label: 'Albanian', name: 'albanian' },
    { code: 'sr', label: 'Serbian', name: 'serbian' },
    { code: 'su', label: 'Sundanese', name: 'sundanese' },
    { code: 'sv', label: 'Swedish', name: 'swedish' },
    { code: 'sw', label: 'Swahili', name: 'swahili' },
    { code: 'ta', label: 'Tamil', name: 'tamil' },
    { code: 'te', label: 'Telugu', name: 'telugu' },
    { code: 'tg', label: 'Tajik', name: 'tajik' },
    { code: 'th', label: 'Thai', name: 'thai' },
    { code: 'tk', label: 'Turkmen', name: 'turkmen' },
    { code: 'tl', label: 'Tagalog', name: 'tagalog' },
    { code: 'tr', label: 'Turkish', name: 'turkish' },
    { code: 'tt', label: 'Tatar', name: 'tatar' },
    { code: 'uk', label: 'Ukrainian', name: 'ukrainian' },
    { code: 'ur', label: 'Urdu', name: 'urdu' },
    { code: 'uz', label: 'Uzbek', name: 'uzbek' },
    { code: 'vi', label: 'Vietnamese', name: 'vietnamese' },
    { code: 'yi', label: 'Yiddish', name: 'yiddish' },
    { code: 'yo', label: 'Yoruba', name: 'yoruba' },
    { code: 'yue', label: 'Cantonese', name: 'cantonese' },
    { code: 'zh', label: 'Chinese', name: 'chinese' },
  ];
  const LANGUAGE_CODES = LANGUAGES.map((l) => l.code);

  /* Browser-only Web Speech fallback locales (plain Chrome, no key).
     'auto' has no fixed locale — caller falls back to the browser's
     own language there. */
  const WEB_SPEECH_LOCALES = {
    ar: 'ar-EG', en: 'en-US', fr: 'fr-FR', es: 'es-ES', de: 'de-DE',
    ja: 'ja-JP', ko: 'ko-KR', zh: 'zh-CN', hi: 'hi-IN', tr: 'tr-TR',
    pt: 'pt-BR', ru: 'ru-RU', it: 'it-IT', nl: 'nl-NL', pl: 'pl-PL',
    uk: 'uk-UA', id: 'id-ID', vi: 'vi-VN', th: 'th-TH', ur: 'ur-PK', yue: 'yue-Hant-HK',
  };
  /* Legacy/alternate ISO codes Whisper users may carry in settings. */
  const LANGUAGE_ALIASES = { iw: 'he', in: 'id', ji: 'yi', fil: 'tl', nb: 'no' };

  const MIN_DURATION_MS = 600;
  const MAX_DURATION_MS = 60000;
  const SILENCE_PEAK = 0.015; // normalized 0..1 peak below this = silence

  /* Accept any Whisper language: code ('ja'), locale ('ar-EG',
     'EN_us'), legacy alias ('iw'), or English name ('japanese').
     Anything unknown -> 'auto' (Whisper detects the language). */
  function normalizeLanguage(value) {
    const raw = String(value || '').trim().toLowerCase().replace('_', '-');
    if (!raw || raw === 'auto') return 'auto';
    const primary = raw.split('-')[0];
    if (LANGUAGE_CODES.includes(primary)) return primary;
    if (LANGUAGE_ALIASES[primary]) return LANGUAGE_ALIASES[primary];
    const byName = LANGUAGES.find((l) => l.name && l.name === raw);
    return byName ? byName.code : 'auto';
  }
  function isValidLanguage(value) {
    const raw = String(value || '').trim().toLowerCase();
    return LANGUAGE_CODES.includes(raw);
  }
  function languageLabel(code) {
    const found = LANGUAGES.find((l) => l.code === normalizeLanguage(code));
    return found ? found.label : 'تلقائي — يكتشف اللغة';
  }
  /* Cantonese ('yue') only exists in Whisper large-v3: the local
     whisper-small (99 language tokens) and OpenAI whisper-1 do not
     know it and would reject/error on it, while Groq's
     whisper-large-v3-turbo does. Engines without it get 'zh'
     (Chinese) — the closest supported token — instead of failing. */
  function supportsCantonese(kind, model) {
    return kind === 'groq' || /large-v3/.test(String(model || ''));
  }
  /* Language CODE to send a cloud engine; auto -> null (omit). */
  function transcriptionLanguageCode(code, { kind = null, model = null } = {}) {
    const lang = normalizeLanguage(code);
    if (lang === 'auto') return null;
    if (lang === 'yue' && !supportsCantonese(kind, model)) return 'zh';
    return lang;
  }
  /* Transformers.js wants the English language NAME ('arabic',
     'japanese'); auto -> null. NOTE: omitting the language does NOT
     make the local library detect it — it defaults to English.
     The local path therefore runs its own detection pass first
     (src/local-whisper.js) and passes the detected code here; only
     the cloud engines detect server-side when language is omitted.
     Local whisper-small has no Cantonese token, so yue -> 'chinese'
     there. */
  function whisperLanguageName(code, { kind = 'local', model = null } = {}) {
    const lang = normalizeLanguage(code);
    if (lang === 'auto') return null;
    if (lang === 'yue' && !supportsCantonese(kind, model)) return 'chinese';
    const found = LANGUAGES.find((l) => l.code === lang);
    return found ? found.name : null;
  }
  function webSpeechLocale(code) {
    const normalized = normalizeLanguage(code);
    if (normalized === 'auto') return null;
    return WEB_SPEECH_LOCALES[normalized] || normalized;
  }

  /* Whisper prompt hints, only for an explicit language. The Arabic
     hint names the Egyptian dialect and tells Whisper to keep English
     technical terms exactly as spoken instead of translating them —
     that mix is how Ahmed actually talks. */
  const PROMPTS = {
    ar: 'هذا تسجيل صوتي بالعربية، غالبًا باللهجة المصرية. اكتب الكلام كما قيل بالعربية، وحافظ على المصطلحات التقنية الإنجليزية كما نُطقت بالإنجليزية (مثل JavaScript وAPI وGitHub وFrontend) ولا تترجمها إلى العربية.',
    en: 'This is English speech. Transcribe it exactly as spoken, keeping technical terms and names as they were said.',
    fr: "Ceci est un enregistrement en français. Transcris exactement ce qui est dit, en gardant les termes techniques tels qu'ils sont prononcés.",
    es: 'Esta es una grabación en español. Transcribe exactamente lo que se dice, manteniendo los términos técnicos tal como se pronuncian.',
    de: 'Dies ist eine Aufnahme auf Deutsch. Transkribiere genau das Gesagte und behalte Fachbegriffe so bei, wie sie ausgesprochen wurden.',
  };
  function promptForLanguage(code) {
    return PROMPTS[normalizeLanguage(code)] || null; // auto -> no hint
  }

  function hostnameOf(baseUrl) {
    try { return new URL(String(baseUrl || '')).hostname.toLowerCase(); }
    catch (_) { return ''; }
  }

  /* Derive Whisper providers from saved brains, in saved order.
     Only brains with an API key on a known Groq/OpenAI host qualify;
     a local Ollama brain or a Gemini/OpenRouter key never does. */
  function providersFromBrains(brains) {
    const providers = [];
    const seen = new Set();
    for (const brain of brains || []) {
      if (!brain || !brain.baseUrl || !String(brain.apiKey || '').trim()) continue;
      const host = hostnameOf(brain.baseUrl);
      let kind = null;
      let model = null;
      if (host === 'api.groq.com' || host.endsWith('.groq.com')) {
        kind = 'groq'; model = 'whisper-large-v3-turbo';
      } else if (host === 'api.openai.com' || host.endsWith('.openai.com')) {
        kind = 'openai'; model = 'whisper-1';
      } else {
        continue;
      }
      const baseUrl = String(brain.baseUrl).replace(/\/+$/, '');
      const dedupeKey = `${baseUrl}|${String(brain.apiKey).trim()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      providers.push({
        name: brain.name || (kind === 'groq' ? 'Groq' : 'OpenAI'),
        kind,
        baseUrl,
        endpoint: `${baseUrl}/audio/transcriptions`,
        model,
        apiKey: String(brain.apiKey).trim(),
      });
    }
    return providers;
  }
  function hasTranscriptionProvider(brains) {
    return providersFromBrains(brains).length > 0;
  }

  /* Whisper decides the audio format from the filename extension,
     so it must match the real MediaRecorder mime type. */
  function extensionForMime(mimeType) {
    const mime = String(mimeType || '').toLowerCase();
    if (mime.includes('webm')) return 'webm';
    if (mime.includes('ogg')) return 'ogg';
    if (mime.includes('mp4') || mime.includes('m4a')) return 'mp4';
    if (mime.includes('wav') || mime.includes('wave')) return 'wav';
    if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3';
    if (mime.includes('flac')) return 'flac';
    return 'webm'; // MediaRecorder's usual default container
  }

  function buildTranscriptionForm({ blob, mimeType, language, model, kind = null, formDataImpl }) {
    const FormDataImpl = formDataImpl
      || (typeof FormData !== 'undefined' ? FormData : null);
    if (!FormDataImpl) throw new Error('FormData غير متاح في البيئة دي');
    const lang = normalizeLanguage(language);
    const type = mimeType || (blob && blob.type) || '';
    const form = new FormDataImpl();
    form.append('file', blob, `recording.${extensionForMime(type)}`);
    form.append('model', model);
    form.append('response_format', 'json');
    form.append('temperature', '0');
    const sendLang = transcriptionLanguageCode(lang, { kind, model });
    if (sendLang) {
      form.append('language', sendLang);
      const prompt = promptForLanguage(lang);
      if (prompt) form.append('prompt', prompt);
    }
    return form;
  }

  /* Arabic, user-facing error mapping. Every failure the mic can hit
     gets its own clear message and a stable `code` for the UI/tests. */
  const ERROR_MESSAGES = {
    'no-provider': 'المحرك السحابي للمايك محتاج مفتاح Groq (مجاني) أو OpenAI — نفس مفتاح العقل بيشتغل للمايك. أو اختار المحرك «المحلي» من الإعدادات واشتغل من غير أي مفتاح.',
    'invalid-key': 'مفتاح الـAPI اللي بيحوّل الكلام لنص مش صالح (401/403). اتأكد إن مفتاح Groq/OpenAI في الإعدادات صح ومش منتهي.',
    'rate-limit': 'وصلت لحد استخدام تحويل الكلام لنص دلوقتي (429). استنى شوية وحاول تاني، أو ضيف مفتاح تاني في الإعدادات.',
    network: 'مش قادر أوصل لخدمة تحويل الكلام لنص. اتأكد إن الإنترنت شغال وحاول تاني — التسجيل ما اتبعتش.',
    offline: 'انت Offline، والمحرك السحابي لتحويل الكلام لنص محتاج إنترنت. وصّل الإنترنت أو اختار المحرك المحلي من الإعدادات.',
    'model-download': 'نموذج السمع المحلي لسه ما اتنزّلش على جهازك، وأول تنزيل محتاج إنترنت مرة واحدة بس. وصّل الإنترنت ودوس المايك تاني، وبعدها هيشتغل Offline على طول.',
    'local-unavailable': 'المحرك المحلي لتحويل الكلام لنص متاح في نسخة سطح المكتب بس. في المتصفح اختار «تلقائي» أو «سحابي» من الإعدادات.',
    'local-failed': 'المحرك المحلي ما قدرش يحوّل التسجيل لنص. حاول تاني، ولو اتكررت جرّب المحرك السحابي من الإعدادات.',
    decode: 'ما قدرتش أقرأ التسجيل الصوتي عشان أحوّله لنص محليًا. حاول تسجيل تاني أقصر.',
    empty: 'ما سمعتش كلام واضح في التسجيل. قرّب من المايك واتكلم بصوت أوضح وحاول تاني.',
    server: 'خدمة تحويل الكلام لنص ردت بخطأ من عندها. حاول تاني بعد شوية.',
    'bad-request': 'خدمة تحويل الكلام لنص رفضت التسجيل (صيغة أو حجم). حاول تسجيل أقصر.',
    unknown: 'حصلت مشكلة في تحويل الكلام لنص. حاول تاني.',
  };
  function voiceError(code, status) {
    const err = new Error(ERROR_MESSAGES[code] || ERROR_MESSAGES.unknown);
    err.code = ERROR_MESSAGES[code] ? code : 'unknown';
    if (status) err.status = status;
    return err;
  }
  function errorForStatus(status) {
    if (status === 401 || status === 403) return voiceError('invalid-key', status);
    if (status === 429) return voiceError('rate-limit', status);
    if (status === 400 || status === 413 || status === 415 || status === 422) {
      return voiceError('bad-request', status);
    }
    if (status >= 500) return voiceError('server', status);
    return voiceError('unknown', status);
  }
  function mapTranscriptionError(err) {
    if (!err) return voiceError('unknown');
    if (err.code && ERROR_MESSAGES[err.code]) return err;
    if (err.status) return errorForStatus(err.status);
    // fetch TypeError / AbortError / DNS failures all land here.
    return voiceError('network');
  }

  /* Pure recording assessment so the UI (and tests) can reject a
     too-short or silent take BEFORE uploading it. peakLevel is the
     normalized 0..1 peak from an AnalyserNode, or null if unknown —
     then byte size is the only signal and only a near-empty file is
     rejected, so a quiet-but-real take is never thrown away. */
  function assessRecording({ durationMs = 0, peakLevel = null, byteSize = 0 } = {}) {
    if (!byteSize || byteSize < 256) {
      return { ok: false, reason: 'empty', message: 'التسجيل فاضي — المايك ما لقطش صوت. اتأكد إن المايك الصح مختار في إعدادات الصوت وحاول تاني.' };
    }
    if (durationMs < MIN_DURATION_MS) {
      return { ok: false, reason: 'too-short', message: 'التسجيل قصير قوي. دوس المايك، اتكلم، وبعدين دوسه تاني للإيقاف.' };
    }
    if (peakLevel !== null && peakLevel !== undefined && peakLevel < SILENCE_PEAK) {
      return { ok: false, reason: 'silent', message: 'ما سمعتش صوت في التسجيل — شكله سكوت أو المايك مكتوم. اتأكد إن المايك مش Mute وقرّب منه وحاول تاني.' };
    }
    return { ok: true, reason: null, message: '' };
  }

  /* Try each Whisper provider in saved order; fall back on any
     failure. Resolves { text, provider, model, detectedLanguage,
     attempts }; rejects with an Arabic voiceError (err.code set,
     err.attempts attached). */
  async function transcribeAudio(opts = {}) {
    const {
      brains, blob, mimeType, language = 'auto',
      fetchFn, online = true, formDataImpl, timeoutMs = 45000,
    } = opts;
    const providers = providersFromBrains(brains);
    if (!providers.length) throw voiceError('no-provider');
    if (online === false) throw voiceError('offline');
    const doFetch = fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
    if (!doFetch) throw voiceError('network');

    const attempts = [];
    const failures = [];
    for (const provider of providers) {
      let timer = null;
      try {
        const form = buildTranscriptionForm({
          blob, mimeType, language, model: provider.model,
          kind: provider.kind, formDataImpl,
        });
        const request = {
          method: 'POST',
          headers: { Authorization: `Bearer ${provider.apiKey}` },
          body: form,
        };
        if (timeoutMs > 0 && typeof AbortController !== 'undefined') {
          const controller = new AbortController();
          request.signal = controller.signal;
          timer = setTimeout(() => controller.abort(), timeoutMs);
        }
        const res = await doFetch(provider.endpoint, request);
        if (!res.ok) throw errorForStatus(res.status);
        const data = await res.json().catch(() => ({}));
        const text = String((data && data.text) || '').trim();
        if (!text) throw voiceError('empty');
        attempts.push({ name: provider.name, kind: provider.kind, ok: true });
        return {
          text,
          provider: provider.name,
          kind: provider.kind,
          model: provider.model,
          detectedLanguage: (data && data.language) || null,
          attempts,
        };
      } catch (err) {
        const mapped = mapTranscriptionError(err);
        attempts.push({ name: provider.name, kind: provider.kind, ok: false, code: mapped.code });
        failures.push(mapped);
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
    // Most actionable failure wins: a bad key needs fixing even if a
    // later provider also hit its limit or the network dropped.
    const priority = ['invalid-key', 'rate-limit', 'bad-request', 'server', 'empty', 'network'];
    const chosen = priority
      .map((code) => failures.find((f) => f.code === code))
      .find(Boolean) || failures[failures.length - 1] || voiceError('unknown');
    chosen.attempts = attempts;
    throw chosen;
  }

  /* Mic session guard (pure, unit-tested): every recording attempt
     gets a generation number. Cancelling while getUserMedia is still
     pending invalidates that generation, so when the stale promise
     finally resolves/rejects it is discarded (tracks stopped) and
     can never hijack or reset a newer session started meanwhile. */
  function createMicSessionGuard() {
    let generation = 0;
    return {
      next() { generation += 1; return generation; },
      invalidate() { generation += 1; return generation; },
      isCurrent(gen) { return gen === generation; },
      current() { return generation; },
    };
  }
  /* Pure stop decision for the recording state machine. The key
     invariant: 'recording' -> 'stopping' happens exactly once, so a
     second click / Esc / 60s-timer race during 'stopping' can never
     call recorder.stop() again (which throws and used to wipe the
     chunks, losing the transcript). Esc during 'stopping' only
     marks the take cancelled; onstop then discards it. */
  function micStopDecision(state, cancel = false) {
    if (state === 'requesting') return { action: 'cancel-request', nextState: 'idle' };
    if (state === 'recording' || state === 'paused') return { action: 'stop', nextState: 'stopping' };
    if (state === 'stopping') {
      return cancel
        ? { action: 'cancel-stopping', nextState: 'stopping' }
        : { action: 'ignore', nextState: 'stopping' };
    }
    return { action: 'ignore', nextState: state };
  }
  /* Rebuild Web Speech composer text from the FULL results list on
     every onresult event. Accumulating finals across events
     duplicates them, because each event repeats earlier finals. */
  function composeWebSpeechText(baseText, results) {
    let finalText = '';
    let interim = '';
    for (const result of results || []) {
      const transcript = result && result[0] ? result[0].transcript || '' : '';
      if (result && result.isFinal) finalText += transcript;
      else interim += transcript;
    }
    const shown = (finalText + interim).trim();
    const base = String(baseText || '');
    if (!shown) return base;
    return base ? `${base.replace(/\s$/, '')} ${shown}` : shown;
  }


  /* ---- Live partial transcription (v0.4.8) ----
     Local Whisper is chunk-based, not true streaming: while recording
     we periodically transcribe the audio-so-far with the FAST small
     model and show it in the composer as a provisional draft, so the
     user sees whether it is hearing correctly BEFORE stopping. The
     final transcription (selected quality/engine) replaces the draft.
     Scheduler invariants (pure, unit-tested): at most one partial in
     flight; a new partial needs enough NEW audio since the last one
     started; paused recording never schedules; the first detected
     language locks for later partials + final (no flip-flop), while
     an explicit user language is always respected. */
  const PARTIAL_MIN_AUDIO_MS = 900;  // v1.1.1: first draft after ~0.9s of speech (Ahmed: delay)
  const PARTIAL_MIN_NEW_MS = 700;    // then every >=0.7s of new audio
  function createPartialScheduler({ minAudioMs = PARTIAL_MIN_AUDIO_MS,
    minNewMs = PARTIAL_MIN_NEW_MS } = {}) {
    let inFlight = false;
    let lastStartedAudioMs = -Infinity;
    let lockedLanguage = null;
    let unavailable = false;
    return {
      shouldRun({ audioMs = 0, paused = false } = {}) {
        if (inFlight || unavailable || paused) return false;
        if (audioMs < minAudioMs) return false;
        return audioMs - lastStartedAudioMs >= minNewMs;
      },
      begin(audioMs = 0) {
        if (inFlight) return false;
        inFlight = true;
        lastStartedAudioMs = audioMs;
        return true;
      },
      end(detectedLanguage = null) {
        inFlight = false;
        const lang = normalizeLanguage(detectedLanguage);
        if (!lockedLanguage && lang !== 'auto') lockedLanguage = lang;
        return lockedLanguage;
      },
      fail() { inFlight = false; },
      markUnavailable() { inFlight = false; unavailable = true; },
      isInFlight: () => inFlight,
      isUnavailable: () => unavailable,
      lockedLanguage: () => lockedLanguage,
      /* Language to send for the next partial / the final pass. */
      languageFor(requested) {
        const req = normalizeLanguage(requested);
        if (req !== 'auto') return req;
        return lockedLanguage || 'auto';
      },
      reset() {
        inFlight = false;
        lastStartedAudioMs = -Infinity;
        lockedLanguage = null;
        unavailable = false;
      },
      /* After committing a draft segment, restart audio accounting
         without losing the locked language. */
      resetAudio() { inFlight = false; lastStartedAudioMs = -Infinity; },
    };
  }
  /* Composer text while a live draft is showing: pre-recording base
     text + provisional partial, replaced wholesale on every partial
     (never appended twice). Cancel restores the base exactly. */
  function composePartialText(baseText, partialText) {
    const base = String(baseText || '');
    const partial = String(partialText || '').trim();
    if (!partial) return base;
    return base && !/\s$/.test(base) ? `${base} ${partial}` : base + partial;
  }
  /* Recording clock that excludes paused time (pure, unit-tested).
     now values are injected so tests control time. */
  function createRecordingTimer() {
    let accumulatedMs = 0;
    let segmentStartedAt = null;
    return {
      start(now) { accumulatedMs = 0; segmentStartedAt = now; },
      pause(now) {
        if (segmentStartedAt === null) return;
        accumulatedMs += Math.max(0, now - segmentStartedAt);
        segmentStartedAt = null;
      },
      resume(now) { if (segmentStartedAt === null) segmentStartedAt = now; },
      elapsed(now) {
        return accumulatedMs
          + (segmentStartedAt === null ? 0 : Math.max(0, now - segmentStartedAt));
      },
      isPaused: () => segmentStartedAt === null,
      reset() { accumulatedMs = 0; segmentStartedAt = null; },
    };
  }
  /* v1.1.1 VAD helpers: RMS energy, trim leading silence (keep
     200ms pre-roll so first consonant survives), cap partial audio
     to a rolling window so inference cost stays flat on long takes. */
  function rmsLevel(samples) {
    if (!samples || !samples.length) return 0;
    let sum = 0;
    for (let i = 0; i < samples.length; i += 1) sum += samples[i] * samples[i];
    return Math.sqrt(sum / samples.length);
  }
  function trimLeadingSilence(samples, sampleRate = 16000, threshold = 0.012) {
    const input = samples instanceof Float32Array ? samples : Float32Array.from(samples || []);
    const frame = Math.max(1, Math.floor(sampleRate * 0.03));
    let start = 0;
    while (start + frame <= input.length
      && rmsLevel(input.subarray(start, start + frame)) < threshold) start += frame;
    const preroll = Math.floor(sampleRate * 0.2);
    return input.subarray(Math.max(0, start - preroll));
  }
  function partialWindow(samples, sampleRate = 16000, maxSeconds = 15) {
    const input = samples instanceof Float32Array ? samples : Float32Array.from(samples || []);
    const max = Math.floor(sampleRate * maxSeconds);
    return input.length > max ? input.subarray(input.length - max) : input;
  }
  /* Downsample mono PCM (any rate) to 16kHz for Whisper partials.
     Simple averaging decimation — plenty for a draft transcript. */
  function downsampleTo16k(samples, sampleRate) {
    const input = samples instanceof Float32Array
      ? samples : Float32Array.from(samples || []);
    if (!input.length || !sampleRate || sampleRate === 16000) return input;
    if (sampleRate < 16000) return input; // never invent samples
    const ratio = sampleRate / 16000;
    const outLength = Math.floor(input.length / ratio);
    const out = new Float32Array(outLength);
    for (let i = 0; i < outLength; i += 1) {
      const start = Math.floor(i * ratio);
      const end = Math.min(input.length, Math.floor((i + 1) * ratio));
      let sum = 0;
      for (let j = start; j < end; j += 1) sum += input[j];
      out[i] = sum / Math.max(1, end - start);
    }
    return out;
  }

  /* Engine selection. 'auto' (default): cloud Whisper only when a
     Groq/OpenAI key exists AND online; otherwise the local Whisper
     ear (Electron, zero keys, offline after one-time download);
     in a plain browser with no key, Web Speech is the last resort.
     Explicit 'local'/'cloud' are respected and report why they
     cannot run instead of silently switching. */
  const MIC_ENGINES = ['auto', 'local', 'cloud'];
  function normalizeMicEngine(value) {
    const v = String(value || '').trim().toLowerCase();
    return MIC_ENGINES.includes(v) ? v : 'auto';
  }
  /* Local model quality (v0.4.5): 'high' = whisper-large-v3-turbo
     (near large-v3 accuracy, ~1.1GB one-time download, slower CPU);
     'fast' = whisper-small (~250MB, quicker, weaker on dialects).
     Default 'high' — accuracy was the complaint; the size/speed
     trade-off is labelled in Settings so the choice is informed. */
  const MIC_QUALITIES = ['high', 'fast'];
  function normalizeMicQuality(value) {
    const v = String(value || '').trim().toLowerCase();
    return MIC_QUALITIES.includes(v) ? v : 'high';
  }
  function selectMicEngine({ engine = 'auto', brains = [], online = true,
    isElectron = false, webSpeechAvailable = false } = {}) {
    const mode = normalizeMicEngine(engine);
    const hasCloud = hasTranscriptionProvider(brains);
    if (mode === 'cloud') {
      if (!hasCloud) return { engine: null, code: 'no-provider' };
      if (!online) return { engine: null, code: 'offline' };
      return { engine: 'cloud', code: null };
    }
    if (mode === 'local') {
      return isElectron
        ? { engine: 'local', code: null }
        : { engine: null, code: 'local-unavailable' };
    }
    // auto
    if (hasCloud && online) return { engine: 'cloud', code: null };
    if (isElectron) return { engine: 'local', code: null };
    if (webSpeechAvailable) return { engine: 'webspeech', code: null };
    return { engine: null, code: 'no-provider' };
  }

  return {
    LANGUAGES, LANGUAGE_CODES, WEB_SPEECH_LOCALES, LANGUAGE_ALIASES,
    MIN_DURATION_MS, MAX_DURATION_MS, SILENCE_PEAK,
    normalizeLanguage, isValidLanguage, languageLabel, webSpeechLocale,
    whisperLanguageName, supportsCantonese, transcriptionLanguageCode,
    promptForLanguage,
    createMicSessionGuard, micStopDecision, composeWebSpeechText,
    providersFromBrains, hasTranscriptionProvider,
    extensionForMime, buildTranscriptionForm,
    ERROR_MESSAGES, voiceError, errorForStatus, mapTranscriptionError,
    assessRecording, transcribeAudio,
    MIC_ENGINES, normalizeMicEngine, selectMicEngine,
    MIC_QUALITIES, normalizeMicQuality,
    PARTIAL_MIN_AUDIO_MS, PARTIAL_MIN_NEW_MS,
    createPartialScheduler, composePartialText, rmsLevel, trimLeadingSilence, partialWindow, createRecordingTimer,
    downsampleTo16k,
  };
});
