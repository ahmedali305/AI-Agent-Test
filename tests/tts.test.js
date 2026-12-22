'use strict';
const assert = require('assert');
const Tts = require('../src/tts.js');

const tick = () => new Promise((resolve) => setImmediate(resolve));
const utteranceFactory = (text) => ({ text });

class FakeSynth {
  constructor(voices = []) {
    this.voices = voices;
    this.spoken = [];
    this.cancelCalls = 0;
    this.listeners = {};
  }
  getVoices() { return this.voices; }
  speak(utterance) { this.spoken.push(utterance); }
  cancel() { this.cancelCalls += 1; }
  addEventListener(name, fn) { (this.listeners[name] = this.listeners[name] || []).push(fn); }
  removeEventListener(name, fn) {
    this.listeners[name] = (this.listeners[name] || []).filter((f) => f !== fn);
  }
  fireVoicesChanged() { (this.listeners.voiceschanged || []).slice().forEach((fn) => fn()); }
  endAll() { this.spoken.forEach((u) => u.onend && u.onend()); }
}

const VOICES = [
  { name: 'Microsoft David', lang: 'en-US', voiceURI: 'david', localService: true, default: true },
  { name: 'Microsoft Hoda', lang: 'ar-EG', voiceURI: 'hoda', localService: true },
  { name: 'Microsoft Naayf', lang: 'ar-SA', voiceURI: 'naayf', localService: true },
  { name: 'Google Français', lang: 'fr-FR', voiceURI: 'gfr', localService: false },
  { name: 'Microsoft Hortense', lang: 'fr-FR', voiceURI: 'hortense', localService: true },
];

(async () => {
  let n = 0;
  const pass = (label) => { n += 1; console.log(`ok - ${label}`); };

  // 1) Language map: 11 UI langs + reply langs -> BCP47
  assert.deepStrictEqual(Tts.UI_LANGUAGES,
    ['ar', 'en', 'fr', 'es', 'de', 'it', 'tr', 'ru', 'ja', 'zh', 'ko']);
  for (const lang of Tts.UI_LANGUAGES) {
    assert.ok(Tts.LANG_TO_BCP47[lang], `${lang} mapped`);
    assert.strictEqual(Tts.toBCP47(lang), Tts.LANG_TO_BCP47[lang]);
  }
  assert.strictEqual(Tts.toBCP47('ar'), 'ar-EG', 'Arabic defaults to Egyptian voice tag');
  assert.strictEqual(Tts.toBCP47('en'), 'en-US');
  assert.strictEqual(Tts.toBCP47('ja'), 'ja-JP');
  assert.strictEqual(Tts.toBCP47('zh'), 'zh-CN');
  // Reply languages beyond the UI 11 (langdetect.js set)
  for (const [lang, tag] of [['pt', 'pt-BR'], ['nl', 'nl-NL'], ['hi', 'hi-IN'],
    ['ur', 'ur-PK'], ['he', 'he-IL'], ['fa', 'fa-IR'], ['uk', 'uk-UA'],
    ['th', 'th-TH'], ['vi', 'vi-VN'], ['pl', 'pl-PL'], ['no', 'nb-NO']]) {
    assert.strictEqual(Tts.toBCP47(lang), tag, `${lang} -> ${tag}`);
  }
  // Explicit region/script preserved, casing normalized, aliases resolved
  assert.strictEqual(Tts.toBCP47('ar-SA'), 'ar-SA');
  assert.strictEqual(Tts.toBCP47('EN_gb'), 'en-GB');
  assert.strictEqual(Tts.toBCP47('zh-hant-tw'), 'zh-Hant-TW');
  assert.strictEqual(Tts.toBCP47('iw'), 'he-IL');
  assert.strictEqual(Tts.toBCP47(''), 'ar-EG', 'empty falls back to default Arabic');
  assert.strictEqual(Tts.toBCP47(undefined), 'ar-EG');
  assert.strictEqual(Tts.toBCP47('xx'), 'xx', 'unknown primary passes through');
  pass('lang map: 11 UI + reply langs to BCP47, region preserved, aliases');

  // 2) pickVoice: exact > same-language > null; voiceURI override
  assert.strictEqual(Tts.pickVoice(VOICES, 'ar').voiceURI, 'hoda', 'ar -> ar-EG exact');
  assert.strictEqual(Tts.pickVoice(VOICES, 'ar-SA').voiceURI, 'naayf');
  assert.strictEqual(Tts.pickVoice(VOICES, 'ar-MA').voiceURI, 'hoda',
    'no ar-MA voice -> another Arabic voice, never English');
  assert.strictEqual(Tts.pickVoice(VOICES, 'fr').voiceURI, 'hortense',
    'local/offline voice beats remote at same tag');
  assert.strictEqual(Tts.pickVoice(VOICES, 'de'), null, 'no German voice -> null (OS decides by lang)');
  assert.strictEqual(Tts.pickVoice([], 'ar'), null);
  assert.strictEqual(Tts.pickVoice(null, 'ar'), null);
  assert.strictEqual(Tts.pickVoice(VOICES, 'ar', { voiceURI: 'naayf' }).voiceURI, 'naayf',
    'saved voiceURI choice wins over language match');
  assert.strictEqual(Tts.pickVoice(VOICES, 'ar', { voiceURI: 'gone' }).voiceURI, 'hoda',
    'stale voiceURI falls back to language match');
  pass('pickVoice: exact/same-lang/local tie-break/voiceURI override/null');

  // 3) stripForSpeech: markdown, code, emoji, links, tables
  assert.strictEqual(
    Tts.stripForSpeech('## أهلاً **بيك** يا *أحمد* 😀🎉', 'ar'),
    'أهلاً بيك يا أحمد.');
  assert.strictEqual(
    Tts.stripForSpeech('شوف [الموقع](https://example.com/x) أو https://example.com/y', 'ar'),
    'شوف الموقع أو.');
  const withCode = Tts.stripForSpeech(
    'جرّب الأمر ده:\n```js\nconst x = 1;\nconsole.log(x);\n```\nوبعدين `npm start`', 'ar');
  assert.ok(!withCode.includes('const'), 'fenced code content never spoken');
  assert.ok(withCode.includes('كود.'), 'code block becomes a short Arabic marker');
  assert.ok(withCode.includes('npm start'), 'inline code content is spoken');
  assert.strictEqual(
    Tts.stripForSpeech('- أول حاجة\n- تاني حاجة\n1. خطوة', 'ar'),
    'أول حاجة. تاني حاجة. خطوة.');
  assert.strictEqual(
    Tts.stripForSpeech('| الاسم | العمر |\n|---|---|\n| أحمد | 22 |', 'ar'),
    'الاسم, العمر. أحمد, 22.');
  assert.strictEqual(Tts.stripForSpeech('Hello 🇪🇬👍🏽 world!', 'en'), 'Hello world!');
  assert.strictEqual(Tts.stripForSpeech('> اقتباس ~~محذوف~~', 'ar'), 'اقتباس محذوف.');
  assert.strictEqual(Tts.stripForSpeech('😀🎉 ***', 'ar'), '', 'emoji/syntax only -> empty');
  assert.strictEqual(Tts.stripForSpeech('', 'ar'), '');
  assert.strictEqual(Tts.stripForSpeech(null, 'ar'), '');
  assert.ok(Tts.stripForSpeech('النتيجة 3.5 من 5', 'ar').includes('3.5'),
    'digits survive emoji stripping');
  pass('stripForSpeech: markdown/code/emoji/links/tables stripped, words kept');

  // 4) chunkText: sentence-boundary chunks within the limit
  assert.deepStrictEqual(Tts.chunkText(''), []);
  assert.deepStrictEqual(Tts.chunkText('قصير.'), ['قصير.']);
  const long = Array.from({ length: 12 }, (_, i) => `دي الجملة رقم ${i + 1} في الرد الطويل.`).join(' ');
  const chunks = Tts.chunkText(long, 80);
  assert.ok(chunks.length > 1);
  for (const c of chunks) assert.ok(c.length <= 80, `chunk within limit: ${c.length}`);
  assert.strictEqual(chunks.join(' '), long, 'no words lost or reordered');
  const noPunct = Tts.chunkText('كلمة '.repeat(60).trim(), 50);
  for (const c of noPunct) assert.ok(c.length <= 50);
  pass('chunkText: splits long replies at sentence ends, lossless');

  // 5) Local speak happy path: voice/lang/rate, state callbacks
  {
    const synth = new FakeSynth(VOICES);
    const speaker = Tts.createSpeaker({ synth, utteranceFactory });
    const states = [];
    speaker.onStateChange((s) => states.push(s));
    const promise = speaker.speak('**أهلاً** بيك 😀', { lang: 'ar', rate: 5 });
    await tick();
    assert.strictEqual(synth.spoken.length, 1);
    assert.strictEqual(synth.spoken[0].text, 'أهلاً بيك.');
    assert.strictEqual(synth.spoken[0].lang, 'ar-EG');
    assert.strictEqual(synth.spoken[0].voice.voiceURI, 'hoda');
    assert.strictEqual(synth.spoken[0].rate, 2, 'rate clamped to local max');
    assert.strictEqual(speaker.getState(), 'speaking');
    assert.strictEqual(speaker.isSpeaking(), true);
    synth.endAll();
    const result = await promise;
    assert.deepStrictEqual(
      { ok: result.ok, engine: result.engine, lang: result.lang, voiceURI: result.voiceURI },
      { ok: true, engine: 'local', lang: 'ar-EG', voiceURI: 'hoda' });
    assert.deepStrictEqual(states, ['speaking', 'idle']);
    assert.strictEqual(speaker.isSpeaking(), false);
    pass('local speak: stripped text, ar-EG voice, clamped rate, state callbacks');
  }

  // 6) Multi-chunk speak finishes only after the last chunk ends
  {
    const synth = new FakeSynth(VOICES);
    const speaker = Tts.createSpeaker({ synth, utteranceFactory });
    let settled = false;
    const promise = speaker.speak(long, { lang: 'ar', maxChunkChars: 80 })
      .then((r) => { settled = true; return r; });
    await tick();
    assert.ok(synth.spoken.length > 1, 'long reply queued as chunks');
    synth.spoken.slice(0, -1).forEach((u) => u.onend());
    await tick();
    assert.strictEqual(settled, false, 'not done before last chunk');
    synth.spoken[synth.spoken.length - 1].onend();
    const result = await promise;
    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.chunks, synth.spoken.length);
    pass('multi-chunk speak resolves after final chunk only');
  }

  // 7) stop(): cancels synth, resolves cancelled, late events ignored
  {
    const synth = new FakeSynth(VOICES);
    const speaker = Tts.createSpeaker({ synth, utteranceFactory });
    const states = [];
    const promise = speaker.speak('رد طويل هيتوقف في النص.', {
      lang: 'ar', onState: (s) => states.push(s),
    });
    await tick();
    speaker.stop();
    const result = await promise;
    assert.strictEqual(result.ok, false);
    assert.strictEqual(result.cancelled, true);
    assert.ok(synth.cancelCalls >= 1, 'synth.cancel called');
    assert.strictEqual(speaker.getState(), 'idle');
    synth.endAll(); // stale onend must not resurrect state
    await tick();
    assert.strictEqual(speaker.getState(), 'idle');
    assert.deepStrictEqual(states, ['speaking', 'idle']);
    speaker.stop(); // idempotent
    pass('stop cancels, resolves cancelled, stale onend ignored');
  }

  // 8) A newer speak() replaces the current one
  {
    const synth = new FakeSynth(VOICES);
    const speaker = Tts.createSpeaker({ synth, utteranceFactory });
    const first = speaker.speak('الرد الأول.', { lang: 'ar' });
    await tick();
    const second = speaker.speak('الرد التاني.', { lang: 'ar' });
    await tick();
    assert.strictEqual((await first).cancelled, true, 'first speech interrupted');
    assert.strictEqual(synth.spoken.length, 2);
    synth.spoken[0].onend(); // stale event from replaced utterance
    await tick();
    assert.strictEqual(speaker.getState(), 'speaking', 'second speech untouched');
    synth.spoken[1].onend();
    assert.strictEqual((await second).ok, true);
    pass('new speak replaces current speech (generation guard)');
  }

  // 9) Synth error rejects with a coded Arabic error; empty/unsupported
  {
    const synth = new FakeSynth(VOICES);
    const speaker = Tts.createSpeaker({ synth, utteranceFactory });
    const promise = speaker.speak('هيحصل خطأ.', { lang: 'ar' });
    await tick();
    synth.spoken[0].onerror({ error: 'synthesis-failed' });
    await assert.rejects(promise, (e) => e.code === 'synth-error'
      && /[\u0600-\u06FF]/.test(e.message));
    assert.strictEqual(speaker.getState(), 'idle');

    const empty = await speaker.speak('😀🎉', { lang: 'ar' });
    assert.deepStrictEqual(
      { ok: empty.ok, reason: empty.reason }, { ok: false, reason: 'empty' });
    assert.strictEqual(synth.spoken.length, 1, 'empty text never reaches synth');

    const noSynth = Tts.createSpeaker({ synth: null, utteranceFactory });
    await assert.rejects(noSynth.speak('أهلاً', { lang: 'ar' }),
      (e) => e.code === 'unsupported');
    pass('synth error coded+Arabic; empty resolves; no synth rejects unsupported');
  }

  // 10) Async voice loading: empty getVoices() waits for voiceschanged
  {
    const synth = new FakeSynth([]);
    const speaker = Tts.createSpeaker({ synth, utteranceFactory });
    const promise = speaker.speak('أهلاً بيك.', { lang: 'ar', voicesTimeoutMs: 1000 });
    await tick();
    assert.strictEqual(synth.spoken.length, 0, 'waits for voices instead of speaking voiceless');
    synth.voices = VOICES;
    synth.fireVoicesChanged();
    await tick();
    assert.strictEqual(synth.spoken.length, 1);
    assert.strictEqual(synth.spoken[0].voice.voiceURI, 'hoda');
    synth.endAll();
    assert.strictEqual((await promise).ok, true);
    pass('waitForVoices: async voiceschanged honored before speaking');
  }

  // Cloud fakes
  function cloudDeps(fetchFn) {
    const audios = [];
    const revoked = [];
    return {
      audios, revoked,
      fetchFn,
      urlFactory: {
        create: () => 'blob:fake-audio',
        revoke: (u) => revoked.push(u),
      },
      audioFactory: (src) => {
        const audio = {
          src, played: false, paused: false,
          play() { this.played = true; return Promise.resolve(); },
          pause() { this.paused = true; },
        };
        audios.push(audio);
        return audio;
      },
    };
  }
  const okAudioRes = () => ({
    ok: true, status: 200,
    blob: async () => new Blob(['fake-mp3'], { type: 'audio/mpeg' }),
  });

  // 11) Cloud speak: /audio/speech request shape, playback, cleanup
  {
    let seen = null;
    const deps = cloudDeps(async (url, opts) => { seen = { url, opts }; return okAudioRes(); });
    const synth = new FakeSynth(VOICES);
    const speaker = Tts.createSpeaker({ synth, utteranceFactory, ...deps });
    const states = [];
    const promise = speaker.speak('**Hello** there 😀', {
      lang: 'en', rate: 9, cloudKey: 'test-cloud-key',
      onState: (s) => states.push(s),
    });
    await tick(); await tick();
    assert.strictEqual(seen.url, 'https://api.openai.com/v1/audio/speech');
    assert.strictEqual(seen.opts.method, 'POST');
    assert.strictEqual(seen.opts.headers.Authorization, 'Bearer test-cloud-key');
    const body = JSON.parse(seen.opts.body);
    assert.strictEqual(body.model, 'tts-1');
    assert.strictEqual(body.input, 'Hello there.', 'cloud also gets stripped text');
    assert.strictEqual(body.voice, 'alloy');
    assert.strictEqual(body.speed, 4, 'cloud speed clamped to API max');
    assert.strictEqual(deps.audios.length, 1);
    assert.strictEqual(deps.audios[0].src, 'blob:fake-audio');
    assert.strictEqual(deps.audios[0].played, true);
    assert.strictEqual(synth.spoken.length, 0, 'cloud success never touches local synth');
    deps.audios[0].onended();
    const result = await promise;
    assert.deepStrictEqual(
      { ok: result.ok, engine: result.engine, lang: result.lang },
      { ok: true, engine: 'cloud', lang: 'en-US' });
    assert.deepStrictEqual(states, ['loading', 'speaking', 'idle']);
    assert.deepStrictEqual(deps.revoked, ['blob:fake-audio'], 'object URL revoked');
    pass('cloud speak: /audio/speech shape, playback, states, URL cleanup');
  }

  // 12) Cloud failure falls back to local; fallback can be disabled;
  //     no key means no fetch at all
  {
    const deps = cloudDeps(async () => ({ ok: false, status: 401, blob: async () => null }));
    const synth = new FakeSynth(VOICES);
    const speaker = Tts.createSpeaker({ synth, utteranceFactory, ...deps });
    const promise = speaker.speak('أهلاً بيك.', { lang: 'ar', cloudKey: 'bad-key' });
    await tick(); await tick();
    assert.strictEqual(synth.spoken.length, 1, 'fell back to local voice');
    synth.endAll();
    const result = await promise;
    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.engine, 'local');
    assert.strictEqual(result.cloudError.code, 'cloud-invalid-key');

    const strict = Tts.createSpeaker({ synth: new FakeSynth(VOICES), utteranceFactory, ...deps });
    await assert.rejects(
      strict.speak('أهلاً', { lang: 'ar', cloudKey: 'bad-key', cloudFallback: false }),
      (e) => e.code === 'cloud-invalid-key');

    let fetched = false;
    const localOnly = Tts.createSpeaker({
      synth: new FakeSynth(VOICES), utteranceFactory,
      ...cloudDeps(async () => { fetched = true; return okAudioRes(); }),
    });
    const localPromise = localOnly.speak('أهلاً', { lang: 'ar' });
    await tick();
    assert.strictEqual(fetched, false, 'no cloudKey -> local only, zero network');
    localOnly.stop();
    await localPromise;
    pass('cloud 401 falls back to local with cloudError; no key = no fetch');
  }

  // 13) stop() during cloud playback pauses audio; unsubscribe works
  {
    const deps = cloudDeps(async () => okAudioRes());
    const speaker = Tts.createSpeaker({
      synth: new FakeSynth(VOICES), utteranceFactory, ...deps,
    });
    const states = [];
    const unsubscribe = speaker.onStateChange((s) => states.push(s));
    const promise = speaker.speak('Hello.', { lang: 'en', cloudKey: 'k' });
    await tick(); await tick();
    speaker.stop();
    const result = await promise;
    assert.strictEqual(result.cancelled, true);
    assert.strictEqual(deps.audios[0].paused, true, 'cloud audio paused on stop');
    assert.strictEqual(speaker.getState(), 'idle');
    unsubscribe();
    const again = speaker.speak('Hello again.', { lang: 'en' });
    await tick();
    speaker.stop();
    await again;
    assert.deepStrictEqual(states, ['loading', 'speaking', 'idle'],
      'unsubscribed listener hears nothing more');
    pass('stop pauses cloud audio; onStateChange unsubscribe works');
  }

  console.log(`\n${n}/${n} tts tests passed`);
})().catch((e) => { console.error('FAIL:', e); process.exit(1); });
