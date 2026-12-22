'use strict';
/* Gemini Veo real-motion video (v0.7.0). Key comes only from the
   user's saved Gemini brain in Settings; never shipped/logged.
   Injectable fetch/sleep so the full long-running-operation flow is
   mock-tested without a key. Status callbacks let the UI say
   exactly where it is instead of silently falling back. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoVeo = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const BASE = 'https://generativelanguage.googleapis.com/v1beta';
  const MODEL = 'veo-3.1-fast-generate-preview';
  function findGeminiBrain(brains) {
    return (brains || []).find((b) => b && b.apiKey
      && /(generativelanguage\.googleapis\.com|gemini)/i.test(`${b.baseUrl || ''} ${b.name || ''}`)) || null;
  }
  function veoDuration(requested) {
    const d = Number(requested) || 8;
    return d <= 4 ? 4 : d <= 6 ? 6 : 8; // Veo clip lengths
  }
  function extractUri(op) {
    const r = op && op.response && op.response.generateVideoResponse;
    const s = r && r.generatedSamples && r.generatedSamples[0];
    return (s && s.video && s.video.uri) || null;
  }
  function errorReason(status, bodyText) {
    if (status === 400) return 'bad-request';
    if (status === 401 || status === 403) return 'key-or-permission';
    if (status === 404) return 'model-unavailable';
    if (status === 429) return 'quota';
    if (status >= 500) return 'provider';
    return 'http-' + status;
  }
  async function generate({ prompt, durationSec, brains, fetchImpl, sleep, onStatus, maxPolls }) {
    const brain = findGeminiBrain(brains);
    if (!brain) return { ok: false, reason: 'no-gemini-key' };
    const doFetch = fetchImpl || fetch;
    const wait = sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
    const say = onStatus || (() => {});
    const headers = { 'Content-Type': 'application/json', 'x-goog-api-key': brain.apiKey };
    say('starting');
    let res;
    try {
      res = await doFetch(`${BASE}/models/${MODEL}:predictLongRunning`, {
        method: 'POST', headers,
        body: JSON.stringify({ instances: [{ prompt }],
          parameters: { durationSeconds: veoDuration(durationSec), aspectRatio: '16:9' } }),
      });
    } catch (_) { return { ok: false, reason: 'network' }; }
    if (!res.ok) return { ok: false, reason: errorReason(res.status), status: res.status };
    let op = await res.json();
    const polls = maxPolls || 72; // ~6 min at 5s
    for (let i = 0; i < polls && !op.done; i += 1) {
      say('generating', { poll: i + 1 });
      await wait(5000);
      let pr;
      try { pr = await doFetch(`${BASE}/${op.name}`, { headers: { 'x-goog-api-key': brain.apiKey } }); }
      catch (_) { return { ok: false, reason: 'network' }; }
      if (!pr.ok) return { ok: false, reason: errorReason(pr.status), status: pr.status };
      op = await pr.json();
      if (op.error) return { ok: false, reason: 'provider', detail: String(op.error.message || '').slice(0, 160) };
    }
    if (!op.done) return { ok: false, reason: 'timeout' };
    const uri = extractUri(op);
    if (!uri) return { ok: false, reason: 'no-video' };
    say('downloading');
    let vr;
    try { vr = await doFetch(uri, { headers: { 'x-goog-api-key': brain.apiKey } }); }
    catch (_) { return { ok: false, reason: 'network' }; }
    if (!vr.ok) return { ok: false, reason: errorReason(vr.status), status: vr.status };
    const blob = await vr.blob();
    if (!blob || !blob.size) return { ok: false, reason: 'no-video' };
    say('done');
    return { ok: true, blob, veoDuration: veoDuration(durationSec) };
  }
  return { BASE, MODEL, findGeminiBrain, veoDuration, extractUri, errorReason, generate };
});
