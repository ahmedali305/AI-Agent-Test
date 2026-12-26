'use strict';
/* Nemo AI local Whisper ear (v0.4.6) — Electron MAIN process only.

   Why: Ahmed's setup is Ollama-only (qwen2.5:3b, a TEXT model — it
   cannot hear). The mic must work with zero API keys, so speech is
   transcribed on-device with Whisper via @huggingface/transformers
   (ONNX Runtime). Two quality tiers (see MODELS): 'high'
   whisper-large-v3-turbo q8 by default, 'fast' whisper-small q8.
   Each downloads once into the app's userData cache, then works
   fully offline. Multilingual: ~100 languages.

   Language detection (v0.4.5): Transformers.js does NOT implement
   Whisper language detection — omitting `language` silently defaults
   to English ('No language specified - defaulting to English', a
   TODO in its modeling_whisper.js; Ahmed's Arabic came out as random
   English in v0.4.4). So for 'auto' we run the detection forward
   pass ourselves (see detectLanguageWithPipeline) and then
   transcribe with the detected language explicitly.

   This module is the testable core: pipeline loading is injected
   (main.js does the dynamic import), so unit tests mock the
   pipeline/IPC boundary and never download a model. */
const Voice = require('./voice.js');

const SAMPLE_RATE = 16000;

/* Local model quality tiers (v0.4.5). 'high' is the default:
   whisper-large-v3-turbo q8 — near large-v3 accuracy, far better
   Arabic/dialects than small, at the cost of a ~1.1GB one-time
   download (encoder_model_quantized.onnx ~645MB +
   decoder_model_merged_quantized.onnx ~440MB in
   onnx-community/whisper-large-v3-turbo; transformers.js v4
   dtype:'q8' resolves the '_quantized' file suffix) and slower CPU
   inference. 'fast' keeps whisper-small q8 (~250MB) for weaker
   machines. Each model caches separately in userData; switching
   quality lazily loads (and first time downloads) the other. */
const MODELS = {
  high: {
    quality: 'high',
    id: 'onnx-community/whisper-large-v3-turbo',
    dtype: 'q8',
    downloadMB: 1100,
  },
  fast: {
    quality: 'fast',
    id: 'Xenova/whisper-small',
    dtype: 'q8',
    downloadMB: 250,
  },
  /* v1.1.1 live-draft-only model: whisper-base is markedly faster
     than small/turbo on CPU, so words appear while speaking. Final
     pass still uses the user's selected quality for accuracy. */
  partial: {
    quality: 'partial',
    id: 'Xenova/whisper-base',
    dtype: 'q8',
    downloadMB: 145,
  },
};
const MODEL_ID = MODELS.high.id;
function modelForQuality(quality) {
  if (quality === 'partial') return MODELS.partial;
  return MODELS[Voice.normalizeMicQuality(quality)];
}

/* Transformers.js options for one transcription. Language NAME
   ('arabic', 'japanese', …) when known. 'auto' omits it — but that
   must only happen as a last-resort fallback after detection failed,
   because the library then defaults to English; the normal 'auto'
   path resolves detection first and passes the detected code here. */
function buildTranscribeOptions(language, modelId = MODEL_ID, { partial = false } = {}) {
  const options = {
    task: 'transcribe',
    chunk_length_s: partial ? 15 : 30,
    stride_length_s: partial ? 3 : 5,
  };
  /* Model matters for Cantonese: large-v3-turbo has a yue token
     ('cantonese'), whisper-small does not ('chinese' fallback) —
     whisperLanguageName decides from the model id. */
  const name = Voice.whisperLanguageName(language, { kind: 'local', model: modelId });
  if (name) options.language = name;
  return options;
}

/* Pure argmax over Whisper language tokens. langToId maps tokens
   like '<|ar|>' to vocab ids (model.generation_config.lang_to_id);
   logits is the first-step score vector (array-like, indexed by
   vocab id). Returns { code, tokenId, score } or null when nothing
   usable is present. Only language tokens compete — a higher score
   on some text token must never win. */
function pickDetectedLanguage(logits, langToId) {
  if (!logits || !langToId || typeof langToId !== 'object') return null;
  let best = null;
  let second = -Infinity;
  const scores = [];
  for (const [token, tokenId] of Object.entries(langToId)) {
    const match = /^<\|([a-z]{2,3})\|>$/.exec(token);
    if (!match || !Number.isInteger(tokenId)) continue;
    const score = logits[tokenId];
    if (typeof score !== 'number' || !Number.isFinite(score)) continue;
    scores.push(score);
    if (!best || score > best.score) {
      if (best) second = Math.max(second, best.score);
      best = { code: match[1], tokenId, score };
    } else if (score > second) second = score;
  }
  if (!best) return null;
  /* Softmax probability over language tokens only (v0.4.9 sanity):
     a short Arabic phrase («شايف ايه») was once detected as Chinese
     and transcribed as «你看什么?». Low confidence must not lock a
     language or override the user's app language. */
  const max = best.score;
  let denom = 0;
  for (const score of scores) denom += Math.exp(score - max);
  best.confidence = denom > 0 ? 1 / denom : 0;
  best.margin = second === -Infinity ? Infinity : best.score - second;
  return best;
}

/* One detection forward pass, the way Whisper itself does it:
   encode the first <=30s, feed only <|startoftranscript|> to the
   decoder, capture the first-step logits, argmax over language
   tokens. `asr` is the Transformers.js pipeline object, which
   exposes .model and .processor (verified against the installed
   @huggingface/transformers@4.3.2 source: Pipeline base class sets
   this.model/this.tokenizer/this.processor; model.generation_config
   carries lang_to_id + decoder_start_token_id; generate() accepts
   decoder_input_ids + max_new_tokens + logits_processor as an array
   of (inputIds, logits) => logits functions).
   Returns the pickDetectedLanguage result, or null. Throws only on
   unexpected shapes — callers treat any failure as "not detected". */
async function detectLanguageWithPipeline(asr, samples) {
  const model = asr && asr.model;
  const processor = asr && asr.processor;
  const config = model && model.generation_config;
  if (!model || typeof model.generate !== 'function'
    || typeof processor !== 'function'
    || !config || !config.lang_to_id
    || !Number.isInteger(config.decoder_start_token_id)) {
    return null;
  }
  const clip = samples.length > SAMPLE_RATE * 30
    ? samples.subarray(0, SAMPLE_RATE * 30)
    : samples;
  const inputs = await processor(clip);
  let captured = null;
  const capture = (_inputIds, logits) => {
    if (!captured && logits && logits.data) captured = Float32Array.from(logits.data);
    return logits;
  };
  await model.generate({
    inputs: inputs && inputs.input_features ? inputs.input_features : inputs,
    decoder_input_ids: [config.decoder_start_token_id],
    max_new_tokens: 1,
    logits_processor: [capture],
  });
  return pickDetectedLanguage(captured, config.lang_to_id);
}

/* Aggregate per-file download progress into one honest percent
   (v0.4.6 fix). Transformers.js reports {status, file, progress,
   loaded, total} per file, small config/tokenizer files first.
   The old aggregator summed only files seen so far, so those small
   files completing read as 100% while the big encoder/decoder were
   still downloading, and a never-go-backwards clamp pinned it
   there (Ahmed watched «100%» while it kept downloading).
   Fix: seed the denominator with the model's expected total bytes
   (expectedBytes, from MODELS downloadMB). Percent = real bytes
   loaded / max(expected, known file totals), capped at 99 while
   downloading — 100 is reported only at the loading/ready phase.
   Payload also carries loadedMB/totalMB so the UI can show
   «500 من 1100 MB» instead of a bare, easily-misread percent. */
function createProgressAggregator(onProgress, expectedBytes = 0) {
  const files = new Map(); // file -> {loaded, total} (loaded never shrinks)
  const expected = Number.isFinite(expectedBytes) && expectedBytes > 0 ? expectedBytes : 0;
  return function handleProgress(event) {
    if (!event || typeof event !== 'object') return;
    if (event.status === 'ready') {
      const totalMB = Math.round(expected / 1e6);
      onProgress({ phase: 'ready', percent: 100, loadedMB: totalMB, totalMB });
      return;
    }
    if (event.file && (event.total || event.loaded)) {
      const prev = files.get(event.file) || { loaded: 0, total: 0 };
      files.set(event.file, {
        loaded: Math.max(prev.loaded, event.loaded || 0),
        total: Math.max(prev.total, event.total || 0),
      });
    }
    let loaded = 0;
    let knownTotal = 0;
    for (const f of files.values()) {
      loaded += f.total > 0 ? Math.min(f.loaded, f.total) : f.loaded;
      knownTotal += f.total;
    }
    const denominator = Math.max(expected, knownTotal);
    let percent = 0;
    if (denominator > 0) percent = Math.floor((loaded / denominator) * 100);
    else if (typeof event.progress === 'number') percent = Math.floor(event.progress);
    /* All bytes in (or a 'done' with nothing left) => loading phase
       may show 100; while still downloading, never claim 100. */
    const allBytesIn = denominator > 0 && loaded >= denominator;
    const phase = allBytesIn ? 'loading' : 'downloading';
    if (phase === 'downloading') percent = Math.min(99, Math.max(0, percent));
    else percent = 100;
    onProgress({
      phase,
      percent,
      loadedMB: Math.round(loaded / 1e6),
      totalMB: Math.round(denominator / 1e6),
      file: event.file || null,
    });
  };
}

/* loadPipeline: async ({ onProgress }) => pipeline, where pipeline
   is either a transcribe function (samples, options) => ({ text })
   (optionally with a .detectLanguage(samples) property) or an object
   { transcribe, detectLanguage }. Injected by main.js (real
   Transformers.js) or by tests (mock). The pipeline loads lazily on
   first use and is then reused; a failed load is NOT cached, so
   fixing the connection and retrying works without restarting. */
function normalizePipeline(pipeline) {
  if (typeof pipeline === 'function') {
    return {
      transcribe: pipeline,
      detectLanguage: typeof pipeline.detectLanguage === 'function'
        ? pipeline.detectLanguage : null,
    };
  }
  if (pipeline && typeof pipeline.transcribe === 'function') {
    return {
      transcribe: pipeline.transcribe,
      detectLanguage: typeof pipeline.detectLanguage === 'function'
        ? pipeline.detectLanguage : null,
    };
  }
  return null;
}
/* Detection on the first 30s; if that throws or yields nothing and
   the take is longer, one retry on the next 30s (the opening may be
   silence/noise while the speech starts later). Returns the
   detection result or null — never throws. */
async function detectWithRetry(pipeline, audio) {
  if (!pipeline.detectLanguage) return null;
  const offsets = [0];
  if (audio.length > SAMPLE_RATE * 30) offsets.push(SAMPLE_RATE * 30);
  for (const offset of offsets) {
    try {
      const detected = await pipeline.detectLanguage(audio.subarray(offset));
      if (detected && detected.code) return detected;
    } catch (_) { /* try the next chunk, then give up honestly */ }
  }
  return null;
}

function createLocalTranscriber({ loadPipeline, onProgress = () => {} } = {}) {
  if (typeof loadPipeline !== 'function') {
    throw new Error('createLocalTranscriber needs a loadPipeline function');
  }
  /* One cached pipeline per model id: switching quality loads the
     other model lazily (downloading it first time, with progress)
     and switching back reuses the already-loaded one. */
  const pipelines = new Map(); // modelId -> Promise<normalized>
  const readyModels = new Set();

  function ensureLoaded(quality = 'high') {
    const spec = modelForQuality(quality);
    if (!pipelines.has(spec.id)) {
      const aggregate = createProgressAggregator(onProgress, spec.downloadMB * 1e6);
      const promise = Promise.resolve()
        .then(() => loadPipeline({
          onProgress: aggregate, modelId: spec.id, dtype: spec.dtype, quality: spec.quality,
        }))
        .then((pipeline) => {
          const normalized = normalizePipeline(pipeline);
          if (!normalized) throw new Error('pipeline غير صالحة');
          readyModels.add(spec.id);
          onProgress({
            phase: 'ready', percent: 100, model: spec.id,
            loadedMB: spec.downloadMB, totalMB: spec.downloadMB,
          });
          return normalized;
        })
        .catch((err) => {
          pipelines.delete(spec.id); // allow retry (e.g. after reconnecting)
          readyModels.delete(spec.id);
          throw err;
        });
      pipelines.set(spec.id, promise);
    }
    return pipelines.get(spec.id);
  }

  /* samples: 16kHz mono Float32Array (renderer decodes + resamples).
     online is only used to explain a first-download failure: a
     cached model loads fine offline, so we always try first. */
  async function transcribe(samples, language = 'auto', { online = true, quality = 'high', preferredLanguage = null, partial = false } = {}) {
    const audio = samples instanceof Float32Array
      ? samples
      : Float32Array.from(samples || []);
    if (!audio.length) throw Voice.voiceError('empty');
    const spec = modelForQuality(quality);
    let pipeline;
    try {
      pipeline = await ensureLoaded(spec.quality);
    } catch (err) {
      throw Voice.voiceError(online === false ? 'model-download' : 'local-failed');
    }
    /* 'auto': detect first (Transformers.js would otherwise default
       to English silently). Explicit language bypasses detection
       entirely. Detection failure is never hidden: we still
       transcribe (library English default) but flag
       detectionFailed so the UI can tell the user to pick a
       language explicitly instead of trusting gibberish. */
    const requested = Voice.normalizeLanguage(language);
    let effectiveLanguage = requested;
    let detectedLanguage = null;
    let detectionFailed = false;
    if (requested === 'auto') {
      const detected = await detectWithRetry(pipeline, audio);
      const preferred = Voice.normalizeLanguage(preferredLanguage);
      if (detected && Voice.isValidLanguage(detected.code) && detected.code !== 'auto') {
        detectedLanguage = detected.code;
        effectiveLanguage = detected.code;
        /* Sanity (v0.4.9): weak detection that disagrees with the
           app language is more likely a mis-detection (short phrase,
           noise) than a language switch — trust the app language.
           Strong detection always wins, any language still works. */
        const confidence = typeof detected.confidence === 'number' ? detected.confidence : 1;
        if (confidence < 0.6 && preferred !== 'auto' && preferred !== detected.code) {
          detectedLanguage = preferred;
          effectiveLanguage = preferred;
        }
      } else if (preferred !== 'auto') {
        detectedLanguage = preferred;
        effectiveLanguage = preferred;
      } else {
        detectionFailed = true;
      }
    }
    let result;
    try {
      result = await pipeline.transcribe(audio, buildTranscribeOptions(effectiveLanguage, spec.id, { partial }));
    } catch (err) {
      throw Voice.voiceError('local-failed');
    }
    const text = String((result && result.text) || '').trim();
    if (!text) throw Voice.voiceError('empty');
    return {
      text, engine: 'local', model: spec.id, quality: spec.quality,
      detectedLanguage, detectionFailed,
    };
  }

  return {
    transcribe, ensureLoaded,
    isReady: (quality = 'high') => readyModels.has(modelForQuality(quality).id),
    modelId: MODEL_ID,
  };
}

module.exports = {
  MODEL_ID, MODELS, SAMPLE_RATE, modelForQuality,
  buildTranscribeOptions, createProgressAggregator, createLocalTranscriber,
  pickDetectedLanguage, detectLanguageWithPipeline,
};
