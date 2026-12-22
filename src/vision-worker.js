'use strict';
/* Local vision worker (v0.7.1): image-to-text captioning in a Node
   child (same isolation as whisper-worker). Model downloads once
   into userData cache, then fully offline, no key/Ollama needed. */
const LocalVision = require('./local-vision.js');
let captioner = null;
let cacheDir = null;
function send(msg) { if (typeof process.send === 'function') process.send(msg); }
async function getCaptioner(dir) {
  if (!captioner) {
    cacheDir = dir || cacheDir;
    const { pipeline, env } = await import('@huggingface/transformers');
    if (cacheDir) env.cacheDir = cacheDir;
    captioner = await pipeline('image-to-text', LocalVision.MODEL.id, {
      dtype: LocalVision.MODEL.dtype,
      progress_callback: (p) => send({ type: 'progress', progress: p }),
    });
  }
  return captioner;
}
async function handle(msg) {
  const { id } = msg;
  try {
    const m = /^data:image\/[a-z0-9.+-]+;base64,([A-Za-z0-9+/=]+)$/i.exec(String(msg.dataUrl || ''));
    if (!m) { send({ id, ok: false, code: 'bad-image' }); return; }
    const { RawImage } = await import('@huggingface/transformers');
    const buf = Buffer.from(m[1], 'base64');
    const image = await RawImage.fromBlob(new Blob([buf]));
    const cap = await getCaptioner(msg.cacheDir);
    const out = await cap(image);
    const text = Array.isArray(out) ? (out[0] && out[0].generated_text) : out && out.generated_text;
    if (!text) { send({ id, ok: false, code: 'empty-caption' }); return; }
    send({ id, ok: true, caption: String(text).trim(), model: LocalVision.MODEL.id });
  } catch (err) {
    /* v0.7.2: include cause code + failing URL, never bare failure. */
    const detail = LocalVision.formatVisionError(err);
    if (!detail.url) detail.url = 'https://huggingface.co/' + LocalVision.MODEL.id;
    send({ id, ok: false, ...detail });
  }
}
if (typeof process.send === 'function') {
  process.on('message', (msg) => { if (msg && msg.id !== undefined) handle(msg); });
}
