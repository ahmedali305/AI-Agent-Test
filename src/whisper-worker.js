'use strict';
/* Nemo AI local Whisper worker (v0.4.9) — Node child process
   (Electron binary via ELECTRON_RUN_AS_NODE, forked from main).

   Why a child process: v0.4.8 ran Transformers.js/ONNX inside the
   Electron MAIN process. First partial = load 250MB model + detect
   + transcribe, all while the user is speaking: the main process
   stalled (recording timer jumped), nothing appeared in the
   composer for 10s+, and on some setups the native ONNX load can
   take the whole app down with it. Ahmed's live test: «الكلام ما
   بيطلعش وانا بتكلم». Here inference runs in its own process:
   main/renderer stay responsive, a native crash is isolated and
   reported (main respawns on next use), and the model can be
   warmed up in the background before the first recording.

   Protocol (child_process IPC):
     in : { id, type:'transcribe', samples, language, quality,
            online, preferredLanguage, cacheDir }
          { id, type:'warm', quality, cacheDir }
     out: { id, ok, text, model, quality, detectedLanguage,
            detectionFailed } | { id, ok:false, code, message }
          { type:'progress', progress }  (model download) */
const LocalWhisper = require('./local-whisper.js');

let transcriber = null;
let cacheDir = null;

function getTranscriber(dir) {
  if (!transcriber || (dir && dir !== cacheDir)) {
    cacheDir = dir || cacheDir;
    transcriber = LocalWhisper.createLocalTranscriber({
      onProgress: (progress) => send({ type: 'progress', progress }),
      loadPipeline: async ({ onProgress, modelId, dtype }) => {
        const { pipeline, env } = await import('@huggingface/transformers');
        if (cacheDir) env.cacheDir = cacheDir;
        const asr = await pipeline('automatic-speech-recognition', modelId, {
          dtype: dtype || 'q8',
          progress_callback: onProgress,
        });
        return {
          transcribe: (samples, options) => asr(samples, options),
          detectLanguage: (samples) =>
            LocalWhisper.detectLanguageWithPipeline(asr, samples),
        };
      },
    });
  }
  return transcriber;
}

async function handle(msg) {
  const { id } = msg;
  try {
    const t = getTranscriber(msg.cacheDir);
    if (msg.type === 'warm') {
      await t.ensureLoaded(msg.quality || 'fast');
      send({ id, ok: true, warmed: msg.quality || 'fast' });
      return;
    }
    const samples = msg.samples instanceof Float32Array
      ? msg.samples
      : Float32Array.from(msg.samples || []);
    const result = await t.transcribe(samples, msg.language || 'auto', {
      online: msg.online !== false,
      quality: msg.quality,
      preferredLanguage: msg.preferredLanguage || null,
      partial: Boolean(msg.partial),
    });
    send({
      id, ok: true, text: result.text, model: result.model,
      quality: result.quality,
      detectedLanguage: result.detectedLanguage || null,
      detectionFailed: Boolean(result.detectionFailed),
    });
  } catch (err) {
    send({
      id, ok: false,
      code: (err && err.code) || 'local-failed',
      message: err && err.message,
    });
  }
}

function send(msg) {
  if (typeof process.send === 'function') process.send(msg);
  else if (process.parentPort) process.parentPort.postMessage(msg);
}
if (typeof process.send === 'function') {
  process.on('message', (msg) => {
    if (msg && msg.id !== undefined) handle(msg);
  });
} else if (process.parentPort) {
  process.parentPort.on('message', (event) => {
    const msg = event && event.data;
    if (msg && msg.id !== undefined) handle(msg);
  });
}
