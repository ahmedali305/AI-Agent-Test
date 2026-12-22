'use strict';
const assert = require('assert');
const Voice = require('../src/voice.js');

const groq = { name: 'Groq', kind: 'cloud', baseUrl: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-120b', apiKey: 'test-groq-key' };
const openai = { name: 'OpenAI', kind: 'cloud', baseUrl: 'https://api.openai.com/v1/', model: 'gpt-4o-mini', apiKey: 'test-openai-key' };
const gemini = { name: 'Gemini', kind: 'cloud', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash', apiKey: 'test-gemini-key' };
const openrouter = { name: 'OpenRouter', kind: 'cloud', baseUrl: 'https://openrouter.ai/api/v1', model: 'x:free', apiKey: 'test-or-key' };
const ollama = { name: 'Ollama', kind: 'local', baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5:3b', apiKey: '' };
const groqNoKey = { ...groq, apiKey: '  ' };
const blob = new Blob(['fake-audio-bytes'], { type: 'audio/webm;codecs=opus' });

/* Mock FormData that records appends (filename included). */
class MockFormData {
  constructor() { this.entries = []; }
  append(name, value, filename) { this.entries.push({ name, value, filename }); }
  get(name) { const e = this.entries.find((x) => x.name === name); return e ? e.value : null; }
  has(name) { return this.entries.some((x) => x.name === name); }
}
const okRes = (text) => ({ ok: true, status: 200, json: async () => ({ text, language: 'ar' }) });
const errRes = (status) => ({ ok: false, status, json: async () => ({}) });

(async () => {
  let n = 0;
  const pass = (label) => { n += 1; console.log(`ok - ${label}`); };

  // 1) Language options: full Whisper list (~100), auto first
  assert.strictEqual(Voice.LANGUAGES[0].code, 'auto', 'auto (detection) is first/default');
  assert.ok(Voice.LANGUAGES.length >= 100,
    `full Whisper language list expected, got ${Voice.LANGUAGES.length}`);
  assert.deepStrictEqual(Voice.LANGUAGES.slice(1, 6).map((l) => l.code),
    ['ar', 'en', 'fr', 'es', 'de']);
  for (const code of ['ja', 'tr', 'hi', 'zh', 'ko', 'ru', 'pt', 'ur', 'fa', 'yue', 'haw']) {
    assert.ok(Voice.LANGUAGE_CODES.includes(code), `${code} in language list`);
  }
  assert.strictEqual(new Set(Voice.LANGUAGE_CODES).size, Voice.LANGUAGE_CODES.length, 'no duplicate codes');
  assert.strictEqual(Voice.normalizeLanguage('ar-EG'), 'ar');
  assert.strictEqual(Voice.normalizeLanguage('EN_us'), 'en');
  assert.strictEqual(Voice.normalizeLanguage('fr-FR'), 'fr');
  assert.strictEqual(Voice.normalizeLanguage('ja'), 'ja');
  assert.strictEqual(Voice.normalizeLanguage('japanese'), 'ja');
  assert.strictEqual(Voice.normalizeLanguage('iw'), 'he');
  assert.strictEqual(Voice.normalizeLanguage('xx'), 'auto');
  assert.strictEqual(Voice.normalizeLanguage(''), 'auto');
  assert.strictEqual(Voice.normalizeLanguage(undefined), 'auto');
  assert.strictEqual(Voice.isValidLanguage('de'), true);
  assert.strictEqual(Voice.isValidLanguage('ja'), true);
  assert.strictEqual(Voice.isValidLanguage('de-DE'), false);
  assert.strictEqual(Voice.languageLabel('ar'), 'عربي');
  assert.strictEqual(Voice.whisperLanguageName('ar'), 'arabic');
  assert.strictEqual(Voice.whisperLanguageName('ja'), 'japanese');
  assert.strictEqual(Voice.whisperLanguageName('tr'), 'turkish');
  assert.strictEqual(Voice.whisperLanguageName('hi'), 'hindi');
  assert.strictEqual(Voice.whisperLanguageName('auto'), null);
  assert.strictEqual(Voice.webSpeechLocale('ar'), 'ar-EG');
  assert.strictEqual(Voice.webSpeechLocale('en'), 'en-US');
  assert.strictEqual(Voice.webSpeechLocale('fr'), 'fr-FR');
  assert.strictEqual(Voice.webSpeechLocale('es'), 'es-ES');
  assert.strictEqual(Voice.webSpeechLocale('de'), 'de-DE');
  assert.strictEqual(Voice.webSpeechLocale('ja'), 'ja-JP');
  assert.strictEqual(Voice.webSpeechLocale('auto'), null);
  pass('full Whisper language list (~100, auto first), normalize/validate, locales');

  // 2) Provider selection: only Groq/OpenAI with keys, saved order kept
  let providers = Voice.providersFromBrains([gemini, openai, ollama, groq, openrouter, groqNoKey]);
  assert.deepStrictEqual(providers.map((p) => p.kind), ['openai', 'groq'],
    'Gemini/OpenRouter/Ollama/keyless must never become Whisper providers');
  assert.strictEqual(providers[0].model, 'whisper-1');
  assert.strictEqual(providers[0].endpoint, 'https://api.openai.com/v1/audio/transcriptions');
  assert.strictEqual(providers[1].model, 'whisper-large-v3-turbo');
  assert.strictEqual(providers[1].endpoint, 'https://api.groq.com/openai/v1/audio/transcriptions');
  providers = Voice.providersFromBrains([groq, groq, openai]);
  assert.deepStrictEqual(providers.map((p) => p.kind), ['groq', 'openai'], 'exact duplicates deduped');
  assert.strictEqual(Voice.hasTranscriptionProvider([gemini, ollama]), false);
  assert.strictEqual(Voice.hasTranscriptionProvider([groq]), true);
  assert.deepStrictEqual(Voice.providersFromBrains(null), []);
  assert.deepStrictEqual(Voice.providersFromBrains([{ baseUrl: 'not a url', apiKey: 'k' }]), []);
  pass('provider selection/order: Groq+OpenAI with keys only, correct models/endpoints');

  // 3) FormData: auto omits language+prompt; explicit ar sends both
  let form = Voice.buildTranscriptionForm({
    blob, mimeType: 'audio/webm;codecs=opus', language: 'auto',
    model: 'whisper-large-v3-turbo', formDataImpl: MockFormData,
  });
  assert.strictEqual(form.has('language'), false, 'auto must omit language (Whisper detects)');
  assert.strictEqual(form.has('prompt'), false, 'auto must omit prompt');
  assert.strictEqual(form.get('model'), 'whisper-large-v3-turbo');
  assert.strictEqual(form.get('response_format'), 'json');
  assert.strictEqual(form.get('temperature'), '0');
  assert.strictEqual(form.entries.find((e) => e.name === 'file').filename, 'recording.webm');

  form = Voice.buildTranscriptionForm({
    blob, mimeType: 'audio/ogg;codecs=opus', language: 'ar',
    model: 'whisper-large-v3-turbo', formDataImpl: MockFormData,
  });
  assert.strictEqual(form.get('language'), 'ar');
  assert.ok(form.get('prompt').includes('المصرية'), 'ar prompt must mention Egyptian dialect');
  assert.ok(form.get('prompt').includes('JavaScript'), 'ar prompt must keep English tech terms');
  assert.strictEqual(form.entries.find((e) => e.name === 'file').filename, 'recording.ogg');
  for (const lang of ['en', 'fr', 'es', 'de']) {
    assert.ok(Voice.promptForLanguage(lang), `${lang} prompt exists`);
  }
  assert.strictEqual(Voice.promptForLanguage('auto'), null);
  // Any other Whisper language: ISO code passes to cloud, no prompt hint
  for (const lang of ['ja', 'tr', 'hi']) {
    const f = Voice.buildTranscriptionForm({
      blob, mimeType: 'audio/webm', language: lang,
      model: 'whisper-large-v3-turbo', formDataImpl: MockFormData,
    });
    assert.strictEqual(f.get('language'), lang, `${lang} ISO code sent to cloud Whisper`);
    assert.strictEqual(f.has('prompt'), false, `${lang} gets no biased prompt hint`);
    assert.strictEqual(Voice.promptForLanguage(lang), null);
  }
  pass('FormData: auto omits language/prompt; ar prompt; ja/tr/hi ISO pass-through');

  // 4) Extension mapping from mime
  assert.strictEqual(Voice.extensionForMime('audio/webm;codecs=opus'), 'webm');
  assert.strictEqual(Voice.extensionForMime('audio/ogg;codecs=opus'), 'ogg');
  assert.strictEqual(Voice.extensionForMime('audio/mp4'), 'mp4');
  assert.strictEqual(Voice.extensionForMime('audio/x-m4a'), 'mp4');
  assert.strictEqual(Voice.extensionForMime('audio/wav'), 'wav');
  assert.strictEqual(Voice.extensionForMime('audio/x-wav'), 'wav');
  assert.strictEqual(Voice.extensionForMime(''), 'webm');
  pass('extension mapping webm/ogg/mp4/wav (+fallback)');

  // 5) Transcribe happy path: endpoint, auth header, no manual Content-Type
  let seen = null;
  let r = await Voice.transcribeAudio({
    brains: [groq], blob, mimeType: blob.type, language: 'ar',
    formDataImpl: MockFormData,
    fetchFn: async (url, opts) => { seen = { url, opts }; return okRes('  إيه حالة الجهاز؟  '); },
  });
  assert.strictEqual(r.text, 'إيه حالة الجهاز؟');
  assert.strictEqual(r.kind, 'groq');
  assert.strictEqual(seen.url, 'https://api.groq.com/openai/v1/audio/transcriptions');
  assert.strictEqual(seen.opts.method, 'POST');
  assert.strictEqual(seen.opts.headers.Authorization, 'Bearer test-groq-key');
  assert.strictEqual(seen.opts.headers['Content-Type'], undefined,
    'multipart boundary must be left to fetch/FormData');
  pass('transcribe happy path: Groq endpoint, Bearer auth, trimmed text');

  // 6) Fallback in saved order: Groq 429 -> OpenAI answers
  const calls = [];
  r = await Voice.transcribeAudio({
    brains: [groq, openai], blob, language: 'auto', formDataImpl: MockFormData,
    fetchFn: async (url) => {
      calls.push(url);
      return url.includes('groq') ? errRes(429) : okRes('from openai');
    },
  });
  assert.strictEqual(r.text, 'from openai');
  assert.deepStrictEqual(calls, [
    'https://api.groq.com/openai/v1/audio/transcriptions',
    'https://api.openai.com/v1/audio/transcriptions',
  ]);
  assert.strictEqual(r.attempts.length, 2);
  pass('fallback: 429 on Groq tries OpenAI next, in saved order');

  // 7) Error mapping: no provider / offline / 401 / 429 / network / empty
  await assert.rejects(
    Voice.transcribeAudio({ brains: [gemini, ollama], blob, fetchFn: async () => okRes('x') }),
    (e) => e.code === 'no-provider' && /Groq/.test(e.message));
  let fetched = false;
  await assert.rejects(
    Voice.transcribeAudio({
      brains: [groq], blob, online: false,
      fetchFn: async () => { fetched = true; return okRes('x'); },
    }),
    (e) => e.code === 'offline');
  assert.strictEqual(fetched, false, 'offline must not upload');
  await assert.rejects(
    Voice.transcribeAudio({ brains: [groq], blob, formDataImpl: MockFormData, fetchFn: async () => errRes(401) }),
    (e) => e.code === 'invalid-key' && e.status === 401);
  await assert.rejects(
    Voice.transcribeAudio({ brains: [groq], blob, formDataImpl: MockFormData, fetchFn: async () => errRes(403) }),
    (e) => e.code === 'invalid-key');
  await assert.rejects(
    Voice.transcribeAudio({ brains: [groq], blob, formDataImpl: MockFormData, fetchFn: async () => errRes(429) }),
    (e) => e.code === 'rate-limit');
  await assert.rejects(
    Voice.transcribeAudio({
      brains: [groq], blob, formDataImpl: MockFormData,
      fetchFn: async () => { throw new TypeError('fetch failed'); },
    }),
    (e) => e.code === 'network');
  await assert.rejects(
    Voice.transcribeAudio({ brains: [groq], blob, formDataImpl: MockFormData, fetchFn: async () => okRes('   ') }),
    (e) => e.code === 'empty');
  await assert.rejects(
    Voice.transcribeAudio({ brains: [groq], blob, formDataImpl: MockFormData, fetchFn: async () => errRes(503) }),
    (e) => e.code === 'server');
  // All fail: most actionable error (invalid key) wins over later network drop
  await assert.rejects(
    Voice.transcribeAudio({
      brains: [groq, openai], blob, formDataImpl: MockFormData,
      fetchFn: async (url) => {
        if (url.includes('groq')) return errRes(401);
        throw new TypeError('fetch failed');
      },
    }),
    (e) => e.code === 'invalid-key' && e.attempts.length === 2);
  // Every mapped message is Arabic and distinct
  const messages = Object.values(Voice.ERROR_MESSAGES);
  assert.strictEqual(new Set(messages).size, messages.length);
  for (const m of messages) assert.ok(/[\u0600-\u06FF]/.test(m), 'error message in Arabic');
  pass('error mapping: no-provider/offline/401/403/429/network/empty/5xx, Arabic + distinct');

  // 8) Recording assessment: too short / silent / empty / ok
  assert.strictEqual(Voice.assessRecording({ durationMs: 300, peakLevel: 0.5, byteSize: 4000 }).reason, 'too-short');
  assert.strictEqual(Voice.assessRecording({ durationMs: 3000, peakLevel: 0.001, byteSize: 20000 }).reason, 'silent');
  assert.strictEqual(Voice.assessRecording({ durationMs: 3000, peakLevel: 0.5, byteSize: 0 }).reason, 'empty');
  assert.strictEqual(Voice.assessRecording({ durationMs: 3000, peakLevel: 0.5, byteSize: 100 }).reason, 'empty');
  assert.strictEqual(Voice.assessRecording({ durationMs: 3000, peakLevel: 0.4, byteSize: 20000 }).ok, true);
  // Unknown peak (no AnalyserNode): a real-sized take is never rejected as silent
  assert.strictEqual(Voice.assessRecording({ durationMs: 3000, peakLevel: null, byteSize: 20000 }).ok, true);
  assert.ok(/[\u0600-\u06FF]/.test(Voice.assessRecording({ durationMs: 1, byteSize: 10 }).message));
  pass('assessRecording: too-short/silent/empty rejected, normal + unknown-peak accepted');

  // 9) Cantonese yue: only Groq large-v3-turbo keeps it; whisper-1
  //    and local whisper-small fall back to Chinese instead of erroring
  assert.strictEqual(Voice.transcriptionLanguageCode('yue', { kind: 'groq', model: 'whisper-large-v3-turbo' }), 'yue');
  assert.strictEqual(Voice.transcriptionLanguageCode('yue', { kind: 'openai', model: 'whisper-1' }), 'zh');
  assert.strictEqual(Voice.transcriptionLanguageCode('yue', { kind: 'local' }), 'zh');
  assert.strictEqual(Voice.transcriptionLanguageCode('yue'), 'zh', 'unknown engine must not receive yue');
  assert.strictEqual(Voice.transcriptionLanguageCode('ar', { kind: 'openai', model: 'whisper-1' }), 'ar');
  assert.strictEqual(Voice.transcriptionLanguageCode('auto', { kind: 'groq' }), null);
  assert.strictEqual(Voice.whisperLanguageName('yue'), 'chinese', 'local whisper-small has no cantonese token');
  assert.strictEqual(Voice.whisperLanguageName('yue', { kind: 'groq', model: 'whisper-large-v3-turbo' }), 'cantonese');
  assert.strictEqual(Voice.whisperLanguageName('zh'), 'chinese');
  let yueForm = Voice.buildTranscriptionForm({
    blob, mimeType: 'audio/webm', language: 'yue',
    model: 'whisper-1', kind: 'openai', formDataImpl: MockFormData,
  });
  assert.strictEqual(yueForm.get('language'), 'zh', 'OpenAI whisper-1 form must send zh, not yue');
  yueForm = Voice.buildTranscriptionForm({
    blob, mimeType: 'audio/webm', language: 'yue',
    model: 'whisper-large-v3-turbo', kind: 'groq', formDataImpl: MockFormData,
  });
  assert.strictEqual(yueForm.get('language'), 'yue', 'Groq large-v3-turbo form keeps yue');
  // End-to-end: yue via OpenAI brain sends zh; via Groq sends yue
  const sentLangs = [];
  await Voice.transcribeAudio({
    brains: [openai], blob, language: 'yue', formDataImpl: MockFormData,
    fetchFn: async (url, opts) => { sentLangs.push(opts.body.get('language')); return okRes('你好'); },
  });
  await Voice.transcribeAudio({
    brains: [groq], blob, language: 'yue', formDataImpl: MockFormData,
    fetchFn: async (url, opts) => { sentLangs.push(opts.body.get('language')); return okRes('你好'); },
  });
  assert.deepStrictEqual(sentLangs, ['zh', 'yue']);
  pass('yue mapping: Groq large-v3 keeps yue; whisper-1 + local map to zh/chinese');

  // 10) Double-stop idempotence + generation-token stale sessions
  assert.deepStrictEqual(Voice.micStopDecision('recording', false),
    { action: 'stop', nextState: 'stopping' });
  // Second click / timer race during 'stopping' must be a no-op
  assert.strictEqual(Voice.micStopDecision('stopping', false).action, 'ignore');
  assert.strictEqual(Voice.micStopDecision('stopping', false).nextState, 'stopping');
  // Esc during 'stopping' only marks cancel, never stops again
  assert.strictEqual(Voice.micStopDecision('stopping', true).action, 'cancel-stopping');
  assert.strictEqual(Voice.micStopDecision('requesting', true).action, 'cancel-request');
  assert.strictEqual(Voice.micStopDecision('idle', false).action, 'ignore');
  assert.strictEqual(Voice.micStopDecision('transcribing', true).action, 'ignore');
  // Simulate the exact race: stop, stop, Esc — recorder.stop called once
  let simState = 'recording'; let stopCalls = 0; let cancelled = false;
  for (const cancel of [false, false, true]) {
    const d = Voice.micStopDecision(simState, cancel);
    if (d.action === 'stop') { stopCalls += 1; cancelled = cancel; }
    if (d.action === 'cancel-stopping') cancelled = true;
    simState = d.nextState;
  }
  assert.strictEqual(stopCalls, 1, 'recorder.stop() must fire exactly once');
  assert.strictEqual(cancelled, true);
  // Generation guard: cancel-while-requesting then restart
  const guard = Voice.createMicSessionGuard();
  const gen1 = guard.next();          // first attempt requesting
  guard.invalidate();                  // Esc cancels it
  const gen2 = guard.next();          // immediate restart
  assert.strictEqual(guard.isCurrent(gen1), false, 'stale session discarded');
  assert.strictEqual(guard.isCurrent(gen2), true, 'new session untouched');
  pass('double-stop is a no-op; generation token discards stale sessions');

  // 11) Web Speech text rebuild: repeated finals never duplicate
  const fin = (t) => Object.assign([{ transcript: t }], { isFinal: true });
  const inter = (t) => Object.assign([{ transcript: t }], { isFinal: false });
  assert.strictEqual(Voice.composeWebSpeechText('', [inter('اهلا')]), 'اهلا');
  assert.strictEqual(Voice.composeWebSpeechText('', [fin('اهلا '), inter('بيك')]), 'اهلا بيك');
  // Next event repeats the same final plus a new one (the old bug
  // appended it again -> 'اهلا اهلا بيك عامل ايه')
  assert.strictEqual(
    Voice.composeWebSpeechText('', [fin('اهلا '), fin('بيك '), inter('عامل')]),
    'اهلا بيك عامل');
  assert.strictEqual(Voice.composeWebSpeechText('نص قديم', [fin('جديد')]), 'نص قديم جديد');
  assert.strictEqual(Voice.composeWebSpeechText('نص قديم', []), 'نص قديم');
  pass('web speech rebuild: finals not duplicated, base text preserved');


  // 12) Live partial scheduler: single in-flight, new-audio gate,
  //     pause gate, language lock, explicit language respected
  const sched = Voice.createPartialScheduler();
  assert.strictEqual(sched.shouldRun({ audioMs: 1000 }), false, 'too little audio for first draft');
  assert.strictEqual(sched.shouldRun({ audioMs: 1800 }), true, 'v0.4.9 first draft at 1.8s');
  assert.strictEqual(sched.shouldRun({ audioMs: 9000, paused: true }), false, 'paused never schedules');
  assert.strictEqual(sched.begin(1800), true);
  assert.strictEqual(sched.shouldRun({ audioMs: 20000 }), false, 'single in-flight');
  assert.strictEqual(sched.begin(20000), false, 'second begin rejected while in flight');
  assert.strictEqual(sched.end('ar'), 'ar', 'first detection locks');
  assert.strictEqual(sched.languageFor('auto'), 'ar', 'locked language reused');
  assert.strictEqual(sched.languageFor('fr'), 'fr', 'explicit language beats lock');
  assert.strictEqual(sched.shouldRun({ audioMs: 3000 }), false, 'needs >=1.5s new audio');
  assert.strictEqual(sched.shouldRun({ audioMs: 3300 }), true);
  sched.begin(3300); sched.fail();
  assert.strictEqual(sched.isInFlight(), false, 'failure frees the slot silently');
  assert.strictEqual(sched.lockedLanguage(), 'ar', 'lock survives a failed partial');
  sched.markUnavailable();
  assert.strictEqual(sched.shouldRun({ audioMs: 30000 }), false, 'unavailable stops partials');
  sched.reset();
  assert.strictEqual(sched.lockedLanguage(), null);
  assert.strictEqual(sched.shouldRun({ audioMs: 1800 }), true, 'reset re-arms scheduler');
  // Paused state stops like recording (finish from pause)
  assert.deepStrictEqual(Voice.micStopDecision('paused', false),
    { action: 'stop', nextState: 'stopping' });
  assert.deepStrictEqual(Voice.micStopDecision('paused', true),
    { action: 'stop', nextState: 'stopping' });
  pass('partial scheduler: in-flight/new-audio/pause gates + language lock');

  // 13) Partial composer composition + cancel restore contract
  assert.strictEqual(Voice.composePartialText('', 'اهلا بيك'), 'اهلا بيك');
  assert.strictEqual(Voice.composePartialText('نص قديم', 'جديد'), 'نص قديم جديد');
  assert.strictEqual(Voice.composePartialText('نص قديم ', 'جديد'), 'نص قديم جديد');
  assert.strictEqual(Voice.composePartialText('نص قديم', ''), 'نص قديم',
    'empty partial leaves base untouched (cancel restores base)');
  assert.strictEqual(Voice.composePartialText('', ''), '');
  pass('partial draft composes after base text, replaced not appended');

  // 14) Recording timer excludes paused time
  const clock = Voice.createRecordingTimer();
  clock.start(1000);
  assert.strictEqual(clock.elapsed(4000), 3000);
  clock.pause(4000);
  assert.strictEqual(clock.isPaused(), true);
  assert.strictEqual(clock.elapsed(14000), 3000, 'timer frozen while paused');
  clock.resume(14000);
  assert.strictEqual(clock.elapsed(16000), 5000, 'only recorded time counts');
  clock.pause(16000); clock.pause(17000);
  assert.strictEqual(clock.elapsed(20000), 5000, 'double pause is a no-op');
  clock.reset();
  assert.strictEqual(clock.elapsed(99999), 0);
  pass('recording timer freezes on pause, resumes cleanly');

  // 15) PCM downsample to 16kHz for partials
  const tone48 = new Float32Array(48000).fill(0.5);
  const down = Voice.downsampleTo16k(tone48, 48000);
  assert.strictEqual(down.length, 16000);
  assert.ok(Math.abs(down[0] - 0.5) < 1e-6);
  assert.strictEqual(Voice.downsampleTo16k(tone48, 16000), tone48, '16k passes through');
  assert.strictEqual(Voice.downsampleTo16k(new Float32Array(0), 48000).length, 0);
  pass('downsampleTo16k: 48k -> 16k, passthrough at 16k');

  // 16) v0.4.8 addendum wiring: welcome + partial concurrency/language
  const fs = require('fs');
  const path = require('path');
  const appSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  /* Welcome is app-language driven now (v0.4.8 i18n): English mode
     shows the exact two-liner; Arabic mode its Arabic twin. */
  assert.ok(htmlSrc.includes('data-i18n="welcomeTitle"'), 'welcome title via i18n');
  assert.ok(htmlSrc.includes('data-i18n="welcomeSubtitle"'), 'welcome subtitle via i18n');
  assert.ok(appSrc.includes("${t('welcomeTitle')}"), 'dynamic welcome via i18n');
  const I18n = require('../src/i18n.js');
  assert.strictEqual(I18n.t('en', 'welcomeTitle'), "Hi, I'm Nemo");
  assert.strictEqual(I18n.t('en', 'welcomeSubtitle'), 'Your personal assistant');
  assert.ok(!htmlSrc.includes('اسألني عن أي حاجة، بأي لغة.'), 'old Arabic welcome removed');
  // Stale partial from a cancelled take blocks a new partial (no
  // concurrent local pipelines after cancel -> immediate restart).
  const gateAt = appSrc.indexOf('if (micPartialPromise) return;');
  const beginAt = appSrc.indexOf('micPartials.begin(audioMs)');
  assert.ok(gateAt !== -1 && beginAt !== -1 && gateAt < beginAt, 'partial gate before begin');
  assert.ok(appSrc.includes('if (generation === micPartialGeneration) micPartials.fail();'),
    'stale partial rejection cannot fail the new scheduler');
  // Final language is read after awaiting the in-flight partial.
  const awaitAt = appSrc.indexOf('await micPartialPromise');
  const langAt = appSrc.indexOf('const language = micPartials.languageFor(requestedLanguage);');
  assert.ok(awaitAt !== -1 && langAt > awaitAt, 'final language read after partial await');
  pass('welcome two-liner via i18n + partial concurrency/language wiring');

  console.log(`\n${n}/${n} voice tests passed`);
})().catch((e) => { console.error('FAIL:', e); process.exit(1); });
