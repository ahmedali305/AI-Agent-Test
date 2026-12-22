'use strict';
const assert = require('assert');
const Local = require('../src/local-whisper.js');
const Voice = require('../src/voice.js');

const samples = new Float32Array(16000).fill(0.1); // 1s of 16kHz mono

(async () => {
  let n = 0;
  const pass = (label) => { n += 1; console.log(`ok - ${label}`); };

  // 1) Options: auto omits language (fallback only — detection runs
  //    before this and passes the detected code); explicit maps to NAME
  let opts = Local.buildTranscribeOptions('auto');
  assert.strictEqual(opts.task, 'transcribe');
  assert.strictEqual(opts.chunk_length_s, 30);
  assert.strictEqual(opts.stride_length_s, 5);
  assert.strictEqual('language' in opts, false, 'auto fallback omits language');
  assert.strictEqual(Local.buildTranscribeOptions('ar').language, 'arabic');
  assert.strictEqual(Local.buildTranscribeOptions('en').language, 'english');
  assert.strictEqual(Local.buildTranscribeOptions('fr').language, 'french');
  assert.strictEqual(Local.buildTranscribeOptions('es').language, 'spanish');
  assert.strictEqual(Local.buildTranscribeOptions('de').language, 'german');
  // Languages beyond the original five pass through too
  assert.strictEqual(Local.buildTranscribeOptions('ja').language, 'japanese');
  assert.strictEqual(Local.buildTranscribeOptions('tr').language, 'turkish');
  assert.strictEqual(Local.buildTranscribeOptions('hi').language, 'hindi');
  assert.strictEqual(Local.buildTranscribeOptions('xx').language, undefined);
  // Cantonese: large-v3-turbo (default/high) has a yue token;
  // whisper-small (fast) does not and must map to chinese
  assert.strictEqual(Local.buildTranscribeOptions('yue').language, 'cantonese');
  assert.strictEqual(
    Local.buildTranscribeOptions('yue', 'Xenova/whisper-small').language, 'chinese');
  assert.strictEqual(
    Local.buildTranscribeOptions('yue', 'onnx-community/whisper-large-v3-turbo').language,
    'cantonese');
  assert.strictEqual(Local.buildTranscribeOptions('zh').language, 'chinese');
  pass('local options: ar/en/fr/es/de/ja/tr/hi map to Whisper names');

  // 2) Mocked pipeline: lazy load once, reused, text trimmed
  let loads = 0;
  const seen = [];
  const transcriber = Local.createLocalTranscriber({
    loadPipeline: async () => {
      loads += 1;
      return async (audio, options) => {
        seen.push({ len: audio.length, isF32: audio instanceof Float32Array, options });
        return { text: '  إيه حالة الجهاز؟  ' };
      };
    },
  });
  assert.strictEqual(transcriber.isReady(), false);
  let r = await transcriber.transcribe(samples, 'ar');
  assert.strictEqual(r.text, 'إيه حالة الجهاز؟');
  assert.strictEqual(r.engine, 'local');
  assert.strictEqual(r.model, 'onnx-community/whisper-large-v3-turbo',
    'default quality is high (turbo)');
  r = await transcriber.transcribe(samples, 'ja');
  assert.strictEqual(loads, 1, 'pipeline must load once and be reused');
  assert.strictEqual(transcriber.isReady(), true);
  assert.strictEqual(seen[0].isF32, true);
  assert.strictEqual(seen[1].options.language, 'japanese');
  pass('mocked pipeline: lazy single load, reuse, trimmed Arabic text');

  // 3) Progress aggregation: per-file events -> one monotonic percent
  const progress = [];
  const withProgress = Local.createLocalTranscriber({
    onProgress: (p) => progress.push(p),
    loadPipeline: async ({ onProgress }) => {
      onProgress({ status: 'progress', file: 'encoder.onnx', loaded: 50, total: 100, progress: 50 });
      onProgress({ status: 'progress', file: 'decoder.onnx', loaded: 0, total: 300, progress: 0 });
      onProgress({ status: 'progress', file: 'encoder.onnx', loaded: 100, total: 100, progress: 100 });
      onProgress({ status: 'progress', file: 'decoder.onnx', loaded: 300, total: 300, progress: 100 });
      return async () => ({ text: 'تمام' });
    },
  });
  await withProgress.transcribe(samples, 'auto');
  const percents = progress.map((p) => p.percent);
  assert.ok(percents.every((p, i) => i === 0 || p >= percents[i - 1]),
    `percent must never go backwards: ${percents}`);
  assert.strictEqual(percents[percents.length - 1], 100);
  assert.strictEqual(progress[progress.length - 1].phase, 'ready');
  pass('download progress aggregates to monotonic percent ending at ready/100');

  // 4) First download while offline -> model-download message; retry works
  let attempt = 0;
  const flaky = Local.createLocalTranscriber({
    loadPipeline: async () => {
      attempt += 1;
      if (attempt === 1) throw new Error('network unreachable');
      return async () => ({ text: 'اشتغل' });
    },
  });
  await assert.rejects(flaky.transcribe(samples, 'ar', { online: false }),
    (e) => e.code === 'model-download' && /مرة واحدة/.test(e.message));
  r = await flaky.transcribe(samples, 'ar', { online: true });
  assert.strictEqual(r.text, 'اشتغل', 'failed load must not be cached; retry succeeds');
  // Load failure while online -> local-failed (not the offline message)
  const broken = Local.createLocalTranscriber({
    loadPipeline: async () => { throw new Error('boom'); },
  });
  await assert.rejects(broken.transcribe(samples, 'ar', { online: true }),
    (e) => e.code === 'local-failed');
  pass('offline first-download message; failed load retried, not cached');

  // 5) Empty audio / empty transcript / pipeline throw
  await assert.rejects(transcriber.transcribe(new Float32Array(0), 'ar'),
    (e) => e.code === 'empty');
  const silent = Local.createLocalTranscriber({
    loadPipeline: async () => async () => ({ text: '   ' }),
  });
  await assert.rejects(silent.transcribe(samples, 'ar'), (e) => e.code === 'empty');
  const throwing = Local.createLocalTranscriber({
    loadPipeline: async () => async () => { throw new Error('onnx died'); },
  });
  await assert.rejects(throwing.transcribe(samples, 'ar'),
    (e) => e.code === 'local-failed' && /[\u0600-\u06FF]/.test(e.message));
  pass('empty audio/transcript and pipeline failure map to Arabic errors');

  // 6) Engine selection matrix (auto/local/cloud × key/online/Electron)
  const groq = [{ name: 'Groq', kind: 'cloud', baseUrl: 'https://api.groq.com/openai/v1', model: 'm', apiKey: 'k' }];
  const ollamaOnly = [{ name: 'Ollama', kind: 'local', baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5:3b', apiKey: '' }];
  // Ahmed's exact setup: Ollama only, Electron -> local, zero keys needed
  assert.strictEqual(Voice.selectMicEngine({ engine: 'auto', brains: ollamaOnly, online: true, isElectron: true }).engine, 'local');
  assert.strictEqual(Voice.selectMicEngine({ engine: 'auto', brains: ollamaOnly, online: false, isElectron: true }).engine, 'local');
  assert.strictEqual(Voice.selectMicEngine({ engine: 'auto', brains: [], online: true, isElectron: true }).engine, 'local');
  // Auto prefers cloud only with key AND online
  assert.strictEqual(Voice.selectMicEngine({ engine: 'auto', brains: groq, online: true, isElectron: true }).engine, 'cloud');
  assert.strictEqual(Voice.selectMicEngine({ engine: 'auto', brains: groq, online: false, isElectron: true }).engine, 'local');
  // Browser: no key -> Web Speech fallback; with key+online -> cloud
  assert.strictEqual(Voice.selectMicEngine({ engine: 'auto', brains: [], online: true, isElectron: false, webSpeechAvailable: true }).engine, 'webspeech');
  assert.strictEqual(Voice.selectMicEngine({ engine: 'auto', brains: groq, online: true, isElectron: false, webSpeechAvailable: true }).engine, 'cloud');
  // Explicit modes are respected with reasons, never silently switched
  assert.deepStrictEqual(Voice.selectMicEngine({ engine: 'cloud', brains: ollamaOnly, online: true, isElectron: true }),
    { engine: null, code: 'no-provider' });
  assert.deepStrictEqual(Voice.selectMicEngine({ engine: 'cloud', brains: groq, online: false, isElectron: true }),
    { engine: null, code: 'offline' });
  assert.deepStrictEqual(Voice.selectMicEngine({ engine: 'local', brains: [], online: true, isElectron: false }),
    { engine: null, code: 'local-unavailable' });
  assert.strictEqual(Voice.normalizeMicEngine('bogus'), 'auto');
  pass('engine selection: Ollama-only -> local; cloud needs key+online; explicit respected');

  // 7) pickDetectedLanguage: argmax over language tokens ONLY
  const langToId = { '<|en|>': 50259, '<|ar|>': 50272, '<|ja|>': 50305, '<|fr|>': 50265 };
  const logits = new Float32Array(51865).fill(-10);
  logits[50272] = 5; // arabic wins among languages
  logits[50259] = 3;
  logits[1000] = 99; // a text token scores higher — must be ignored
  let picked = Local.pickDetectedLanguage(logits, langToId);
  assert.strictEqual(picked.code, 'ar');
  assert.strictEqual(picked.tokenId, 50272);
  logits[50305] = 8;
  assert.strictEqual(Local.pickDetectedLanguage(logits, langToId).code, 'ja');
  assert.strictEqual(Local.pickDetectedLanguage(null, langToId), null);
  assert.strictEqual(Local.pickDetectedLanguage(logits, null), null);
  assert.strictEqual(Local.pickDetectedLanguage(new Float32Array(10), langToId), null,
    'out-of-range token ids yield null, not a crash');
  const weak = new Float32Array(10); weak[1] = 5; weak[2] = 4.9;
  const weakPick = Local.pickDetectedLanguage(weak, { '<|zh|>': 1, '<|ar|>': 2 });
  assert.ok(weakPick.confidence < 0.6, 'close call = low confidence (sanity gate)');
  const strong = new Float32Array(10); strong[2] = 9;
  assert.ok(Local.pickDetectedLanguage(strong, { '<|zh|>': 1, '<|ar|>': 2 }).confidence > 0.9);
  pass('pickDetectedLanguage argmaxes over lang_to_id tokens only');

  // 8) detectLanguageWithPipeline: one generate step, captured logits
  let generateArgs = null;
  const fakeAsr = {
    processor: async (clip) => ({ input_features: { clipLen: clip.length } }),
    model: {
      generation_config: { lang_to_id: langToId, decoder_start_token_id: 50258 },
      generate: async (args) => {
        generateArgs = args;
        const data = new Float32Array(51865).fill(-5);
        data[50272] = 7; // arabic
        data[50259] = 1;
        args.logits_processor[0]([[50258n]], { data });
        return [[50258n, 50272n]];
      },
    },
  };
  picked = await Local.detectLanguageWithPipeline(fakeAsr, new Float32Array(16000 * 45));
  assert.strictEqual(picked.code, 'ar');
  assert.deepStrictEqual(generateArgs.decoder_input_ids, [50258]);
  assert.strictEqual(generateArgs.max_new_tokens, 1);
  assert.strictEqual(generateArgs.inputs.clipLen, 16000 * 30, 'detection clip capped at 30s');
  assert.strictEqual(await Local.detectLanguageWithPipeline({}, samples), null,
    'missing model/processor -> null, not a throw');
  pass('detectLanguageWithPipeline runs one step and picks arabic');

  // 9) Auto flow: detection result drives explicit language option;
  //    explicit selection bypasses detection entirely
  const autoSeen = [];
  let detectCalls = 0;
  const autoTranscriber = Local.createLocalTranscriber({
    loadPipeline: async () => ({
      transcribe: async (audio, options) => { autoSeen.push(options); return { text: 'تمام' }; },
      detectLanguage: async () => { detectCalls += 1; return { code: 'ar', tokenId: 50272, score: 7 }; },
    }),
  });
  r = await autoTranscriber.transcribe(samples, 'auto');
  assert.strictEqual(detectCalls, 1);
  assert.strictEqual(autoSeen[0].language, 'arabic', 'detected arabic must be passed explicitly');
  assert.strictEqual(r.detectedLanguage, 'ar');
  assert.strictEqual(r.detectionFailed, false);
  r = await autoTranscriber.transcribe(samples, 'fr');
  assert.strictEqual(detectCalls, 1, 'explicit language must bypass detection');
  assert.strictEqual(autoSeen[1].language, 'french');
  assert.strictEqual(r.detectedLanguage, null);
  // Japanese detection passes through too (any language, not just ar)
  const jaTranscriber = Local.createLocalTranscriber({
    loadPipeline: async () => ({
      transcribe: async (audio, options) => { autoSeen.push(options); return { text: 'こんにちは' }; },
      detectLanguage: async () => ({ code: 'ja', tokenId: 50305, score: 9 }),
    }),
  });
  r = await jaTranscriber.transcribe(samples, 'auto');
  assert.strictEqual(autoSeen[2].language, 'japanese');
  assert.strictEqual(r.detectedLanguage, 'ja');
  pass('auto detection drives language (ar/ja); explicit bypasses detection');

  // 10) Detection failure: flagged, never silent; retry on 2nd chunk
  const failSeen = [];
  const failTranscriber = Local.createLocalTranscriber({
    loadPipeline: async () => ({
      transcribe: async (audio, options) => { failSeen.push(options); return { text: 'fallback' }; },
      detectLanguage: async () => { throw new Error('onnx died'); },
    }),
  });
  r = await failTranscriber.transcribe(samples, 'auto');
  assert.strictEqual(r.text, 'fallback', 'transcription still attempted');
  assert.strictEqual(r.detectedLanguage, null);
  assert.strictEqual(r.detectionFailed, true, 'failure must be surfaced, not silent English');
  assert.strictEqual('language' in failSeen[0], false);
  // No detector at all (old mock shape) -> also flagged
  const noDetector = Local.createLocalTranscriber({
    loadPipeline: async () => async () => ({ text: 'x' }),
  });
  r = await noDetector.transcribe(samples, 'auto');
  assert.strictEqual(r.detectionFailed, true);
  // First chunk fails, second chunk (long take) succeeds
  let detectAttempt = 0;
  const retryTranscriber = Local.createLocalTranscriber({
    loadPipeline: async () => ({
      transcribe: async (audio, options) => { failSeen.push(options); return { text: 'تمام' }; },
      detectLanguage: async () => {
        detectAttempt += 1;
        if (detectAttempt === 1) throw new Error('silence at start');
        return { code: 'ar', tokenId: 50272, score: 6 };
      },
    }),
  });
  r = await retryTranscriber.transcribe(new Float32Array(16000 * 45), 'auto');
  assert.strictEqual(detectAttempt, 2, 'long take retries detection on next chunk');
  assert.strictEqual(r.detectedLanguage, 'ar');
  assert.strictEqual(failSeen[1].language, 'arabic');
  pass('detection failure flagged + second-chunk retry recovers');

  // 11) Quality tiers: model selection, per-model cache, persistence
  assert.strictEqual(Local.modelForQuality('high').id, 'onnx-community/whisper-large-v3-turbo');
  assert.strictEqual(Local.modelForQuality('fast').id, 'Xenova/whisper-small');
  assert.strictEqual(Local.modelForQuality('bogus').quality, 'high', 'unknown quality -> high');
  assert.strictEqual(Local.modelForQuality(undefined).quality, 'high', 'default quality is high');
  assert.strictEqual(Local.MODELS.high.dtype, 'q8');
  assert.strictEqual(Local.MODELS.fast.dtype, 'q8');
  assert.ok(Local.MODELS.high.downloadMB > Local.MODELS.fast.downloadMB);
  assert.strictEqual(Voice.normalizeMicQuality('fast'), 'fast');
  assert.strictEqual(Voice.normalizeMicQuality('nope'), 'high');
  const loadedModels = [];
  const qualityTranscriber = Local.createLocalTranscriber({
    loadPipeline: async ({ modelId, dtype }) => {
      loadedModels.push({ modelId, dtype });
      return {
        transcribe: async () => ({ text: `نص ${modelId}` }),
        detectLanguage: async () => ({ code: 'ar', tokenId: 50272, score: 5 }),
      };
    },
  });
  r = await qualityTranscriber.transcribe(samples, 'auto', { quality: 'high' });
  assert.strictEqual(r.model, 'onnx-community/whisper-large-v3-turbo');
  assert.strictEqual(r.quality, 'high');
  assert.strictEqual(r.detectedLanguage, 'ar', 'detection works on the turbo pipeline too');
  r = await qualityTranscriber.transcribe(samples, 'auto', { quality: 'fast' });
  assert.strictEqual(r.model, 'Xenova/whisper-small');
  assert.strictEqual(r.detectedLanguage, 'ar', 'detection works on the small pipeline too');
  r = await qualityTranscriber.transcribe(samples, 'auto', { quality: 'high' });
  assert.strictEqual(loadedModels.length, 2, 'switching back reuses the cached pipeline');
  assert.deepStrictEqual(loadedModels.map((m) => m.dtype), ['q8', 'q8']);
  assert.strictEqual(qualityTranscriber.isReady('high'), true);
  assert.strictEqual(qualityTranscriber.isReady('fast'), true);
  // Export/import persistence of the quality setting
  const Library = require('../src/library.js');
  const exported = Library.buildExport({
    chats: [], memories: [], prompts: [],
    settings: { micQuality: 'fast', micLanguage: 'ar', micEngine: 'local', brains: [] },
  });
  assert.strictEqual(exported.settings.micQuality, 'fast');
  const exportedBad = Library.buildExport({
    chats: [], memories: [], prompts: [], settings: { micQuality: 'ultra', brains: [] },
  });
  assert.strictEqual(exportedBad.settings.micQuality, 'high', 'invalid quality exports as high');
  pass('quality tiers: turbo default, small fast, per-model cache, export persistence');

  // Honest download progress (v0.4.6): small files finish first and
  // must NOT read as 100% while the big encoder/decoder download.
  {
    const MB = 1e6;
    const events = [];
    const agg = Local.createProgressAggregator((p) => events.push(p), 1100 * MB);
    // config + tokenizer (small) complete first — the live bug sequence
    agg({ status: 'progress', file: 'config.json', loaded: 2 * MB, total: 2 * MB, progress: 100 });
    agg({ status: 'done', file: 'config.json', loaded: 2 * MB, total: 2 * MB, progress: 100 });
    agg({ status: 'progress', file: 'tokenizer.json', loaded: 3 * MB, total: 3 * MB, progress: 100 });
    assert.ok(events.every((p) => p.percent < 5),
      `small files first must stay near 0%, got ${events.map((p) => p.percent)}`);
    assert.ok(events.every((p) => p.phase === 'downloading' && p.totalMB === 1100));
    // encoder halfway: ~ (5 + 322) / 1100 = 29%
    agg({ status: 'progress', file: 'onnx/encoder_model_quantized.onnx', loaded: 322 * MB, total: 645 * MB, progress: 50 });
    let last = events[events.length - 1];
    assert.strictEqual(last.percent, 29);
    assert.strictEqual(last.loadedMB, 327);
    // encoder done, decoder untouched: 650/1100 = 59%, never 100
    agg({ status: 'done', file: 'onnx/encoder_model_quantized.onnx', loaded: 645 * MB, total: 645 * MB, progress: 100 });
    last = events[events.length - 1];
    assert.strictEqual(last.percent, 59);
    assert.strictEqual(last.phase, 'downloading');
    // everything in: only now 100 + loading, then ready
    agg({ status: 'done', file: 'onnx/decoder_model_merged_quantized.onnx', loaded: 450 * MB, total: 450 * MB, progress: 100 });
    last = events[events.length - 1];
    assert.strictEqual(last.percent, 100);
    assert.strictEqual(last.phase, 'loading');
    agg({ status: 'ready' });
    last = events[events.length - 1];
    assert.deepStrictEqual([last.phase, last.percent], ['ready', 100]);
    // percent is monotonic across the whole realistic sequence
    const pcts = events.map((p) => p.percent);
    assert.ok(pcts.every((p, i) => i === 0 || p >= pcts[i - 1]), `monotonic: ${pcts}`);
    // fast tier seeding: 250MB total reported honestly too
    const fastEvents = [];
    const fastAgg = Local.createProgressAggregator((p) => fastEvents.push(p),
      Local.MODELS.fast.downloadMB * MB);
    fastAgg({ status: 'progress', file: 'config.json', loaded: 1 * MB, total: 1 * MB, progress: 100 });
    assert.strictEqual(fastEvents[0].totalMB, 250);
    assert.strictEqual(fastEvents[0].percent, 0);
    pass('honest progress: small-files-first never pins 100%, MB reported');
  }

  console.log(`\n${n}/${n} local-whisper tests passed`);
})().catch((e) => { console.error('FAIL:', e); process.exit(1); });
