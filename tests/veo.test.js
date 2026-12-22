'use strict';
const assert = require('assert');
const Veo = require('../src/veo.js');
let n = 0; const ok = (c, m) => { assert(c, m); n += 1; };
(async () => {
  ok(Veo.veoDuration(3) === 4 && Veo.veoDuration(5) === 6 && Veo.veoDuration(10) === 8, 'durations');
  ok(!Veo.findGeminiBrain([{ name: 'Groq', baseUrl: 'https://api.groq.com', apiKey: 'x' }]), 'groq not gemini');
  ok(Veo.findGeminiBrain([{ name: 'Gemini', baseUrl: '', apiKey: 'k' }]), 'gemini found');
  const noKey = await Veo.generate({ prompt: 'dog', durationSec: 5, brains: [] });
  ok(!noKey.ok && noKey.reason === 'no-gemini-key', 'no key honest');
  // Mock full flow: start -> poll -> done -> download
  const statuses = []; let calls = 0;
  const fetchImpl = async (url, opts) => {
    calls += 1;
    ok(!String(url).includes('secret-key'), 'key never in URL');
    if (String(url).includes('predictLongRunning')) {
      const body = JSON.parse(opts.body);
      ok(body.parameters.durationSeconds === 6, 'requested 5 -> veo 6');
      return { ok: true, json: async () => ({ name: 'operations/abc', done: false }) };
    }
    if (String(url).includes('operations/abc')) {
      return { ok: true, json: async () => ({ done: true, response: { generateVideoResponse:
        { generatedSamples: [{ video: { uri: 'https://example.test/v.mp4' } }] } } }) };
    }
    return { ok: true, blob: async () => new Blob(['fakevideo'], { type: 'video/mp4' }) };
  };
  const r = await Veo.generate({ prompt: 'dog running', durationSec: 5,
    brains: [{ name: 'Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', apiKey: 'secret-key' }],
    fetchImpl, sleep: async () => {}, onStatus: (s) => statuses.push(s) });
  ok(r.ok && r.blob.size > 0, 'mock veo success');
  ok(statuses.join(',') === 'starting,generating,downloading,done', 'status flow ' + statuses);
  // Quota error surfaces reason, no silent swallow
  const q = await Veo.generate({ prompt: 'x', durationSec: 8,
    brains: [{ name: 'Gemini', apiKey: 'k' }],
    fetchImpl: async () => ({ ok: false, status: 429 }), sleep: async () => {} });
  ok(!q.ok && q.reason === 'quota', 'quota reason');
  console.log(`veo: ${n} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
