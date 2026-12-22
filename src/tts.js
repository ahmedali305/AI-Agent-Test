'use strict';
/* Nemo AI voice reply / text-to-speech.
   Local first: the OS speechSynthesis voices (Electron on Windows
   uses the installed Windows voices — e.g. an Arabic voice reads
   Arabic replies with zero keys and fully offline). Optional cloud:
   when the caller passes a cloudKey, an OpenAI-compatible
   POST /audio/speech is tried first and any failure falls back to
   the local voice, so a dead key or dropped network never leaves
   the reply silent.
   The spoken language follows the REPLY language (langdetect.js),
   never the app UI language: an Arabic reply is read by an Arabic
   voice even if the UI is English. Markdown, code fences and emoji
   are stripped before speaking — nobody wants to hear "asterisk
   asterisk". Long replies are chunked at sentence boundaries
   because Chromium cuts off long utterances (~15s, remote voices).
   Pure helpers + injectable synth/fetch/audio, so Node tests drive
   a fake synth. Browser (window.NemoTts) + Node (module.exports). */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoTts = api;
})(typeof window !== 'undefined' ? window : null, function () {
  /* The 11 app UI languages (i18n.js APP_LANGUAGES). */
  const UI_LANGUAGES = ['ar', 'en', 'fr', 'es', 'de', 'it', 'tr', 'ru', 'ja', 'zh', 'ko'];

  /* Primary language -> default BCP47 tag for speechSynthesis.
     Covers the 11 UI languages plus every reply language
     langdetect.js can return. Arabic defaults to ar-EG (Ahmed's
     dialect; Windows ships an Egyptian voice) — an explicit region
     from the caller ('ar-SA', 'en-GB') is always preserved. */
  const LANG_TO_BCP47 = {
    // 11 UI languages
    ar: 'ar-EG', en: 'en-US', fr: 'fr-FR', es: 'es-ES', de: 'de-DE',
    it: 'it-IT', tr: 'tr-TR', ru: 'ru-RU', ja: 'ja-JP', zh: 'zh-CN', ko: 'ko-KR',
    // Reply languages (langdetect.js NAMES)
    pt: 'pt-BR', nl: 'nl-NL', id: 'id-ID', ms: 'ms-MY', vi: 'vi-VN',
    pl: 'pl-PL', sv: 'sv-SE', da: 'da-DK', no: 'nb-NO', fi: 'fi-FI',
    cs: 'cs-CZ', ro: 'ro-RO', hu: 'hu-HU', uk: 'uk-UA', bg: 'bg-BG',
    sr: 'sr-RS', el: 'el-GR', he: 'he-IL', fa: 'fa-IR', ur: 'ur-PK',
    hi: 'hi-IN', bn: 'bn-BD', ta: 'ta-IN', te: 'te-IN', th: 'th-TH',
    hy: 'hy-AM', ka: 'ka-GE', am: 'am-ET', sw: 'sw-KE',
    // Extra reply languages a brain may answer in
    tl: 'fil-PH', fil: 'fil-PH', yue: 'yue-Hant-HK', nb: 'nb-NO',
    nn: 'nn-NO', sk: 'sk-SK', sl: 'sl-SI', hr: 'hr-HR', lt: 'lt-LT',
    lv: 'lv-LV', et: 'et-EE', ca: 'ca-ES', gl: 'gl-ES', eu: 'eu-ES',
    az: 'az-AZ', kk: 'kk-KZ', uz: 'uz-UZ', km: 'km-KH', my: 'my-MM',
    ne: 'ne-NP', si: 'si-LK', ml: 'ml-IN', mr: 'mr-IN', gu: 'gu-IN',
    pa: 'pa-IN', kn: 'kn-IN', ps: 'ps-AF', sq: 'sq-AL', mk: 'mk-MK',
    bs: 'bs-BA', cy: 'cy-GB', ga: 'ga-IE', is: 'is-IS', mt: 'mt-MT',
    lb: 'lb-LU', af: 'af-ZA', zu: 'zu-ZA', ha: 'ha-NG', yo: 'yo-NG',
    ig: 'ig-NG', so: 'so-SO', mn: 'mn-MN', be: 'be-BY', tg: 'tg-TJ',
  };
  /* Legacy ISO codes some settings/voices still carry. */
  const LANG_ALIASES = { iw: 'he', in: 'id', ji: 'yi', jw: 'jv' };

  const DEFAULT_LANG = 'ar';
  const MAX_CHUNK_CHARS = 200;    // local utterance chunk (Chromium cutoff guard)
  const CLOUD_MAX_CHARS = 2000;   // per /audio/speech request (API limit 4096)
  const CLOUD_DEFAULT_BASE_URL = 'https://api.openai.com/v1';
  const CLOUD_DEFAULT_MODEL = 'tts-1';
  const CLOUD_DEFAULT_VOICE = 'alloy';

  function primaryOf(tag) {
    return String(tag || '').trim().toLowerCase().replace(/_/g, '-').split('-')[0];
  }

  /* 'ar' -> 'ar-EG', 'EN_us' -> 'en-US', 'zh-hant-tw' -> 'zh-Hant-TW',
     'iw' -> 'he-IL'. Unknown primary with no region passes through
     as-is (speechSynthesis may still know it); empty -> default. */
  function toBCP47(lang) {
    const raw = String(lang || '').trim().replace(/_/g, '-');
    if (!raw) return LANG_TO_BCP47[DEFAULT_LANG];
    const parts = raw.split('-').filter(Boolean);
    let primary = parts[0].toLowerCase();
    if (LANG_ALIASES[primary]) primary = LANG_ALIASES[primary];
    if (parts.length === 1) return LANG_TO_BCP47[primary] || primary;
    const rest = parts.slice(1).map((p) => {
      if (/^[a-z]{4}$/i.test(p)) return p[0].toUpperCase() + p.slice(1).toLowerCase(); // script
      if (/^([a-z]{2}|\d{3})$/i.test(p)) return p.toUpperCase(); // region
      return p.toLowerCase(); // variant / extension
    });
    return [primary, ...rest].join('-');
  }

  /* Pick the best installed voice for a language.
     Exact BCP47 tag wins, then same primary language (preferring a
     local/offline voice and the system default as tie-breakers).
     An explicit voiceURI (user's saved choice) wins over language.
     No same-language voice -> null: the caller still sets
     utterance.lang and lets the OS choose, instead of forcing e.g.
     an English voice to read Arabic. */
  function pickVoice(voices, lang, opts = {}) {
    const list = Array.isArray(voices) ? voices.filter(Boolean) : [];
    if (!list.length) return null;
    if (opts.voiceURI) {
      const chosen = list.find((v) => v.voiceURI === opts.voiceURI);
      if (chosen) return chosen;
    }
    const target = toBCP47(lang);
    const targetPrimary = primaryOf(target);
    let best = null;
    let bestScore = 0;
    for (const voice of list) {
      const voiceTag = String(voice.lang || '').replace(/_/g, '-');
      if (primaryOf(voiceTag) !== targetPrimary) continue;
      let score = 60; // same language, different region
      if (voiceTag.toLowerCase() === target.toLowerCase()) score = 100;
      if (voice.localService) score += 5; // works offline, no network stall
      if (voice.default) score += 2;
      if (score > bestScore) { bestScore = score; best = voice; }
    }
    return best;
  }

  /* Spoken placeholder for a removed code block, per UI language. */
  const CODE_MARKERS = {
    ar: 'كود.', en: 'code.', fr: 'code.', es: 'código.', de: 'Code.',
    it: 'codice.', tr: 'kod.', ru: 'код.', ja: 'コード。', zh: '代码。', ko: '코드.',
  };

  const ENTITIES = {
    '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"',
    '&#39;': "'", '&apos;': "'", '&nbsp;': ' ',
  };

  /* Markdown/emoji/code -> plain text worth hearing. Keeps the
     words, drops the syntax: headings/bold/links keep their text,
     fenced code becomes a short marker, inline code keeps its
     content (commands are meant to be read), URLs and emoji go. */
  function stripForSpeech(text, lang) {
    const marker = CODE_MARKERS[primaryOf(lang)] || CODE_MARKERS.en;
    let s = String(text || '');
    s = s.replace(/```[\s\S]*?(?:```|$)/g, ` ${marker} `);      // fenced code
    s = s.replace(/~~~[\s\S]*?(?:~~~|$)/g, ` ${marker} `);
    s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');                 // images
    s = s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');               // links -> text
    s = s.replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1');              // reference links
    s = s.replace(/`([^`]+)`/g, '$1');                           // inline code -> content
    s = s.replace(/https?:\/\/\S+/gi, ' ');                      // bare URLs
    s = s.replace(/<[^>]+>/g, ' ');                              // HTML tags
    s = s.replace(/&(?:amp|lt|gt|quot|apos|nbsp);|&#39;/g, (m) => ENTITIES[m] || ' ');
    s = s.replace(/^\s*\|?[\s:|-]+\|?\s*$/gm, ' ');              // table separator rows
    s = s.replace(/^\s*\|/gm, '').replace(/\|\s*$/gm, '');        // table edge pipes
    s = s.replace(/\|/g, ', ');                                   // table cells -> pauses
    s = s.replace(/^\s{0,3}#{1,6}\s+/gm, '');                    // headings
    s = s.replace(/^\s*>\s?/gm, '');                             // blockquotes
    s = s.replace(/^\s*(?:[-*+]|\d{1,3}[.)])\s+/gm, '');         // list markers
    s = s.replace(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/gm, ' ');      // horizontal rules
    s = s.replace(/(\*\*|__)([\s\S]*?)\1/g, '$2');               // bold
    s = s.replace(/~~([\s\S]*?)~~/g, '$1');                      // strikethrough
    s = s.replace(/(^|[^*\w])\*([^*\n]+)\*/g, '$1$2');           // italic *
    s = s.replace(/(^|[^_\w])_([^_\n]+)_/g, '$1$2');             // italic _
    // Emoji: pictographs, flags (regional indicators), skin tones,
    // variation selectors, ZWJ sequences, keycaps. Digits/#/* stay.
    s = s.replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D\u20E3]/gu, ' ');
    s = s.replace(/[#*_~`^\\]/g, ' ');                           // leftover syntax
    // Line breaks become sentence pauses so lists don't run together.
    s = s.split(/\n+/).map((line) => line.trim()).filter(Boolean)
      .map((line) => (/[.!?؟。…:،,;؛]$/.test(line) ? line : `${line}.`))
      .join(' ');
    s = s.replace(/\s+/g, ' ').replace(/\s+([.!?؟،,;؛:])/g, '$1')
      .replace(/([.!?؟])\1+/g, '$1').replace(/,\s*,/g, ',').trim();
    return s;
  }

  /* Split spoken text into <= maxLen chunks at sentence ends, then
     clause ends, then spaces — never mid-word unless one word is
     longer than the whole chunk. */
  function chunkText(text, maxLen = MAX_CHUNK_CHARS) {
    const limit = Math.max(20, Math.floor(maxLen) || MAX_CHUNK_CHARS);
    const s = String(text || '').trim();
    if (!s) return [];
    if (s.length <= limit) return [s];
    const sentences = s.match(/[^.!?؟。…]+[.!?؟。…]+["'»)]*\s*|[^.!?؟。…]+$/g) || [s];
    const chunks = [];
    let current = '';
    const push = () => { if (current.trim()) chunks.push(current.trim()); current = ''; };
    for (const sentence of sentences) {
      let rest = sentence.trim();
      while (rest.length > limit) {
        if (current) { push(); continue; }
        let cut = -1;
        for (const sep of [', ', '، ', '; ', '؛ ', ': ', ' ']) {
          const at = rest.lastIndexOf(sep, limit);
          if (at > limit * 0.4) { cut = at + sep.length; break; }
        }
        if (cut <= 0) cut = limit;
        chunks.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
      }
      if (!rest) continue;
      if (current && current.length + 1 + rest.length > limit) push();
      current = current ? `${current} ${rest}` : rest;
    }
    push();
    return chunks;
  }

  function clampRate(rate, min, max) {
    const n = Number(rate);
    if (!Number.isFinite(n) || n <= 0) return 1;
    return Math.min(max, Math.max(min, n));
  }
  /* Pitch/volume legitimately include 0, unlike rate. */
  function clampValue(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  /* Arabic user-facing errors, stable codes (same pattern as
     voice.js) so i18n can translate by code later. */
  const ERROR_MESSAGES = {
    unsupported: 'قراءة الردود بصوت مش مدعومة في البيئة دي. جرّب نسخة سطح المكتب.',
    empty: 'مفيش نص يتقري بصوت.',
    'cloud-invalid-key': 'مفتاح خدمة الصوت السحابية مش صالح (401/403)، فقرأت الرد بالصوت المحلي.',
    'cloud-rate-limit': 'خدمة الصوت السحابية وصلت لحد الاستخدام (429)، فقرأت الرد بالصوت المحلي.',
    'cloud-network': 'مش قادر أوصل لخدمة الصوت السحابية، فقرأت الرد بالصوت المحلي.',
    'cloud-server': 'خدمة الصوت السحابية ردت بخطأ، فقرأت الرد بالصوت المحلي.',
    'synth-error': 'الصوت المحلي وقف بسبب مشكلة. جرّب تاني.',
    cancelled: 'اتوقفت القراءة.',
    unknown: 'حصلت مشكلة في قراءة الرد بصوت. جرّب تاني.',
  };
  function ttsError(code, status) {
    const err = new Error(ERROR_MESSAGES[code] || ERROR_MESSAGES.unknown);
    err.code = ERROR_MESSAGES[code] ? code : 'unknown';
    if (status) err.status = status;
    return err;
  }
  function cloudErrorForStatus(status) {
    if (status === 401 || status === 403) return ttsError('cloud-invalid-key', status);
    if (status === 429) return ttsError('cloud-rate-limit', status);
    if (status >= 500) return ttsError('cloud-server', status);
    return ttsError('unknown', status);
  }

  /* Voices often load async (empty getVoices() at first). Wait for
     voiceschanged, but never hang: resolve with whatever exists
     after timeoutMs. Synths without the event resolve immediately. */
  function waitForVoices(synth, timeoutMs = 600) {
    const now = synth && synth.getVoices ? synth.getVoices() || [] : [];
    if (now.length || !synth) return Promise.resolve(now);
    const canListen = typeof synth.addEventListener === 'function'
      || 'onvoiceschanged' in synth;
    if (!canListen || timeoutMs <= 0) return Promise.resolve(now);
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (typeof synth.removeEventListener === 'function') {
          synth.removeEventListener('voiceschanged', finish);
        }
        resolve(synth.getVoices ? synth.getVoices() || [] : []);
      };
      const timer = setTimeout(finish, timeoutMs);
      if (typeof synth.addEventListener === 'function') {
        synth.addEventListener('voiceschanged', finish);
      } else {
        const previous = synth.onvoiceschanged;
        synth.onvoiceschanged = (event) => {
          if (typeof previous === 'function') previous(event);
          finish();
        };
      }
    });
  }

  function defaultSynth() {
    return typeof globalThis !== 'undefined' ? globalThis.speechSynthesis || null : null;
  }
  function defaultUtterance(text) {
    const Ctor = typeof globalThis !== 'undefined'
      ? globalThis.SpeechSynthesisUtterance : null;
    if (!Ctor) throw ttsError('unsupported');
    return new Ctor(text);
  }

  /* A speaker owns one playback at a time: speak() replaces any
     current speech, stop() cancels it. Generation tokens make
     late onend/onerror events from a cancelled utterance harmless
     (same guard as voice.js mic sessions). States: 'idle',
     'loading' (cloud fetch), 'speaking'. */
  function createSpeaker(deps = {}) {
    let state = 'idle';
    let generation = 0;
    let pending = null; // { gen, resolve, reject, audio, objectUrl, urlFactory }
    const listeners = new Set();

    function setState(next, detail) {
      const changed = next !== state;
      state = next;
      if (!changed && next !== 'idle') return;
      for (const fn of [...listeners]) {
        try { fn(next, detail || {}); } catch (_) { /* listener bugs never break speech */ }
      }
    }
    function onStateChange(fn) {
      if (typeof fn === 'function') listeners.add(fn);
      return () => listeners.delete(fn);
    }
    function getState() { return state; }
    function isSpeaking() { return state === 'speaking' || state === 'loading'; }

    function settle(gen, how, value) {
      if (!pending || pending.gen !== gen) return false;
      const p = pending;
      pending = null;
      if (p.objectUrl && p.urlFactory) {
        try { p.urlFactory.revoke(p.objectUrl); } catch (_) { /* already gone */ }
      }
      p[how](value);
      return true;
    }

    function stop() {
      generation += 1;
      const synth = deps.synth || defaultSynth();
      if (synth && typeof synth.cancel === 'function') {
        try { synth.cancel(); } catch (_) { /* nothing speaking */ }
      }
      if (pending && pending.audio) {
        try { pending.audio.pause(); } catch (_) { /* already stopped */ }
        if ('currentTime' in pending.audio) {
          try { pending.audio.currentTime = 0; } catch (_) { /* ignore */ }
        }
      }
      const wasActive = state !== 'idle' || !!pending;
      if (pending) settle(pending.gen, 'resolve', { ok: false, cancelled: true, engine: pending.engine || null });
      if (wasActive) setState('idle', { cancelled: true });
    }

    async function speakLocal(gen, spoken, opts) {
      const synth = opts.synth || deps.synth || defaultSynth();
      if (!synth || typeof synth.speak !== 'function') throw ttsError('unsupported');
      const makeUtterance = opts.utteranceFactory || deps.utteranceFactory || defaultUtterance;
      const voices = await waitForVoices(synth, opts.voicesTimeoutMs);
      if (gen !== generation) return { ok: false, cancelled: true, engine: 'local' };
      const tag = toBCP47(opts.lang);
      const voice = pickVoice(voices, opts.lang, { voiceURI: opts.voiceURI });
      const chunks = chunkText(spoken, opts.maxChunkChars || MAX_CHUNK_CHARS);
      if (!chunks.length) return { ok: false, reason: 'empty', engine: 'local' };
      return new Promise((resolve, reject) => {
        pending = { gen, resolve, reject, engine: 'local' };
        let ended = 0;
        let failed = false;
        setState('speaking', { engine: 'local', lang: tag, voiceURI: voice ? voice.voiceURI : null });
        if (typeof opts.onStart === 'function') opts.onStart({ engine: 'local', lang: tag });
        for (const chunk of chunks) {
          const utterance = makeUtterance(chunk);
          utterance.lang = tag;
          utterance.rate = clampRate(opts.rate, 0.5, 2);
          if (opts.pitch !== undefined) utterance.pitch = clampValue(opts.pitch, 0, 2, 1);
          if (opts.volume !== undefined) utterance.volume = clampValue(opts.volume, 0, 1, 1);
          if (voice) utterance.voice = voice;
          utterance.onend = () => {
            if (gen !== generation || failed) return;
            ended += 1;
            if (ended >= chunks.length) {
              setState('idle', { engine: 'local', lang: tag });
              if (typeof opts.onEnd === 'function') opts.onEnd({ engine: 'local', lang: tag });
              settle(gen, 'resolve', {
                ok: true, engine: 'local', lang: tag, chunks: chunks.length,
                voiceURI: voice ? voice.voiceURI : null,
              });
            }
          };
          utterance.onerror = (event) => {
            if (gen !== generation || failed) return;
            const kind = event && event.error;
            // stop()/new speak() cancels queued utterances; Chromium
            // reports that as interrupted/canceled — not a failure.
            if (kind === 'interrupted' || kind === 'canceled' || kind === 'cancelled') return;
            failed = true;
            try { synth.cancel(); } catch (_) { /* ignore */ }
            const err = ttsError('synth-error');
            err.synthError = kind || null;
            setState('idle', { engine: 'local', error: err });
            if (typeof opts.onError === 'function') opts.onError(err);
            settle(gen, 'reject', err);
          };
          synth.speak(utterance);
        }
      });
    }

    async function speakCloud(gen, spoken, opts) {
      const doFetch = opts.fetchFn || deps.fetchFn
        || (typeof fetch !== 'undefined' ? fetch : null);
      if (!doFetch) throw ttsError('cloud-network');
      const baseUrl = String(opts.cloudBaseUrl || CLOUD_DEFAULT_BASE_URL).replace(/\/+$/, '');
      const tag = toBCP47(opts.lang);
      const chunks = chunkText(spoken, CLOUD_MAX_CHARS);
      setState('loading', { engine: 'cloud', lang: tag });
      for (const chunk of chunks) {
        if (gen !== generation) return { ok: false, cancelled: true, engine: 'cloud' };
        let res;
        try {
          res = await doFetch(`${baseUrl}/audio/speech`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${String(opts.cloudKey).trim()}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: opts.cloudModel || CLOUD_DEFAULT_MODEL,
              input: chunk,
              voice: opts.cloudVoice || CLOUD_DEFAULT_VOICE,
              response_format: 'mp3',
              speed: clampRate(opts.rate, 0.25, 4),
            }),
          });
        } catch (_) {
          throw ttsError('cloud-network');
        }
        if (gen !== generation) return { ok: false, cancelled: true, engine: 'cloud' };
        if (!res || !res.ok) throw cloudErrorForStatus(res ? res.status : 0);
        const blob = await res.blob();
        if (gen !== generation) return { ok: false, cancelled: true, engine: 'cloud' };

        const urlFactory = opts.urlFactory || deps.urlFactory
          || (typeof URL !== 'undefined' && URL.createObjectURL
            ? { create: (b) => URL.createObjectURL(b), revoke: (u) => URL.revokeObjectURL(u) }
            : null);
        const audioFactory = opts.audioFactory || deps.audioFactory
          || (typeof Audio !== 'undefined' ? (src) => new Audio(src) : null);
        if (!audioFactory) throw ttsError('unsupported');
        const objectUrl = urlFactory ? urlFactory.create(blob) : null;
        const audio = audioFactory(objectUrl || blob);
        const played = await new Promise((resolve, reject) => {
          pending = { gen, resolve, reject, engine: 'cloud', audio, objectUrl, urlFactory };
          audio.onended = () => {
            if (gen !== generation) return;
            settle(gen, 'resolve', { ok: true, engine: 'cloud', lang: tag, chunks: chunks.length });
          };
          audio.onerror = () => {
            if (gen !== generation) return;
            settle(gen, 'reject', ttsError('synth-error'));
          };
          setState('speaking', { engine: 'cloud', lang: tag });
          if (typeof opts.onStart === 'function') opts.onStart({ engine: 'cloud', lang: tag });
          Promise.resolve(audio.play()).catch((err) => {
            if (gen === generation) settle(gen, 'reject', err || ttsError('synth-error'));
          });
        });
        if (!played.ok) return played;
      }
      setState('idle', { engine: 'cloud', lang: tag });
      if (typeof opts.onEnd === 'function') opts.onEnd({ engine: 'cloud', lang: tag });
      return { ok: true, engine: 'cloud', lang: tag, chunks: chunks.length };
    }

    /* speak(text, { lang, rate, voiceURI, cloudKey, ... })
       Resolves { ok, engine, lang, chunks, voiceURI? } on finish,
       { ok:false, cancelled:true } when stop()/a newer speak()
       interrupts, { ok:false, reason:'empty' } when nothing is
       left after stripping. Rejects only on real failure (no synth
       and no working cloud). cloudKey present -> cloud first with
       local fallback (opts.cloudFallback === false disables it);
       the fallback reason rides along as result.cloudError. */
    async function speak(text, opts = {}) {
      const spoken = stripForSpeech(text, opts.lang);
      if (!spoken) return { ok: false, reason: 'empty', engine: null };
      stop(); // replace whatever is playing
      const gen = generation;
      const unlisten = typeof opts.onState === 'function'
        ? onStateChange(opts.onState) : null;
      try {
        if (opts.cloudKey && String(opts.cloudKey).trim()) {
          try {
            return await speakCloud(gen, spoken, opts);
          } catch (cloudErr) {
            if (gen !== generation) return { ok: false, cancelled: true, engine: 'cloud' };
            if (opts.cloudFallback === false) {
              setState('idle', { engine: 'cloud', error: cloudErr });
              if (typeof opts.onError === 'function') opts.onError(cloudErr);
              throw cloudErr;
            }
            const result = await speakLocal(gen, spoken, opts);
            if (result.ok) result.cloudError = cloudErr;
            return result;
          }
        }
        return await speakLocal(gen, spoken, opts);
      } catch (err) {
        if (gen === generation && state !== 'idle') {
          setState('idle', { error: err });
        }
        throw err;
      } finally {
        if (unlisten) unlisten();
      }
    }

    return { speak, stop, getState, isSpeaking, onStateChange };
  }

  /* Default singleton for the app; tests build their own speakers
     with fake synths via createSpeaker(). */
  const defaultSpeaker = createSpeaker();

  return {
    UI_LANGUAGES, LANG_TO_BCP47, LANG_ALIASES, DEFAULT_LANG,
    MAX_CHUNK_CHARS, CLOUD_MAX_CHARS,
    CLOUD_DEFAULT_BASE_URL, CLOUD_DEFAULT_MODEL, CLOUD_DEFAULT_VOICE,
    toBCP47, pickVoice, stripForSpeech, chunkText, clampRate,
    ERROR_MESSAGES, ttsError, cloudErrorForStatus, waitForVoices,
    createSpeaker,
    speak: (text, opts) => defaultSpeaker.speak(text, opts),
    stop: () => defaultSpeaker.stop(),
    getState: () => defaultSpeaker.getState(),
    isSpeaking: () => defaultSpeaker.isSpeaking(),
    onStateChange: (fn) => defaultSpeaker.onStateChange(fn),
  };
});
