'use strict';
const assert = require('assert');
const { selectBrains, askWithFallback, PRESETS } = require('../src/brains.js');

const cloud1 = { name: 'Groq', kind: 'cloud', baseUrl: 'https://api.groq.com/openai/v1', model: 'm1', apiKey: 'test-key-1' };
const cloud2 = { name: 'Gemini', kind: 'cloud', baseUrl: 'https://example.com/v1', model: 'm2', apiKey: 'test-key-2' };
const local  = { name: 'Ollama', kind: 'local', baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5:3b', apiKey: '' };
const brains = [cloud1, cloud2, local];
const body = (b) => ({ model: b.model, messages: [{ role: 'user', content: 'hi' }] });
const okRes = (txt) => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: txt } }] }), text: async () => '' });
const errRes = (status) => ({ ok: false, status, json: async () => ({}), text: async () => 'err' });

(async () => {
  // 1) 429 on first cloud -> falls back to second cloud
  let calls = [];
  let r = await askWithFallback({ brains, mode: 'auto', online: true, buildBody: body,
    fetchFn: async (url) => { calls.push(url); return url.includes('groq') ? errRes(429) : okRes('from gemini'); } });
  assert.strictEqual(r.text, 'from gemini'); assert.strictEqual(r.brain.name, 'Gemini');
  assert.strictEqual(r.fallbackUsed, true); assert.strictEqual(calls.length, 2);
  console.log('PASS 1: 429 fallback to next cloud brain');

  // 2) all cloud fail (network + 500) -> local answers
  r = await askWithFallback({ brains, mode: 'auto', online: true, buildBody: body,
    fetchFn: async (url) => { if (url.includes('groq')) throw new Error('network down');
      if (url.includes('example')) return errRes(500); return okRes('from local'); } });
  assert.strictEqual(r.brain.kind, 'local'); assert.strictEqual(r.attempts.length, 3);
  console.log('PASS 2: cloud failures fall back to local Ollama');

  // 3) offline skips cloud entirely
  calls = [];
  r = await askWithFallback({ brains, mode: 'auto', online: false, buildBody: body,
    fetchFn: async (url) => { calls.push(url); return okRes('offline local'); } });
  assert.deepStrictEqual(calls, ['http://localhost:11434/v1/chat/completions']);
  console.log('PASS 3: offline goes straight to local, zero cloud calls');

  // 4) local-only mode even when online
  assert.deepStrictEqual(selectBrains(brains, 'local', true).map(b => b.name), ['Ollama']);
  // 5) cloud-only mode excludes local; offline cloud-only = empty
  assert.deepStrictEqual(selectBrains(brains, 'cloud', true).map(b => b.name), ['Groq', 'Gemini']);
  assert.deepStrictEqual(selectBrains(brains, 'cloud', false), []);
  console.log('PASS 4-5: mode selector filtering (local-only / cloud-only / offline)');

  // 6) 401 also falls back; first-choice success = no fallback note
  r = await askWithFallback({ brains, mode: 'auto', online: true, buildBody: body,
    fetchFn: async (url) => url.includes('groq') ? errRes(401) : okRes('ok2') });
  assert.strictEqual(r.brain.name, 'Gemini');
  r = await askWithFallback({ brains, mode: 'auto', online: true, buildBody: body,
    fetchFn: async () => okRes('first try') });
  assert.strictEqual(r.fallbackUsed, false);
  console.log('PASS 6: 401 fallback; first-choice success has fallbackUsed=false');

  // 7) local brain needs no key; cloud without key is unusable; presets sane
  assert.strictEqual(selectBrains([{ ...cloud1, apiKey: '' }, local], 'auto', true).length, 1);
  assert.strictEqual(PRESETS.ollama.baseUrl, 'http://localhost:11434/v1');
  console.log('PASS 7: keyless local usable, keyless cloud skipped, Ollama preset correct');

  // 8) streaming: SSE deltas emitted progressively, stream:true sent
  const sseRes = (chunks) => ({ ok: true, status: 200,
    body: { getReader: () => { let i = 0; return { read: async () =>
      i < chunks.length ? { done: false, value: new TextEncoder().encode(chunks[i++]) } : { done: true } }; } },
    text: async () => '' });
  const seen = [];
  let sentBody = null;
  r = await askWithFallback({ brains, mode: 'auto', online: true, buildBody: body,
    onToken: (soFar) => seen.push(soFar),
    fetchFn: async (url, opts) => { sentBody = JSON.parse(opts.body);
      return sseRes(['data: {"choices":[{"delta":{"content":"أهلًا "}}]}\n',
                     'data: {"choices":[{"delta":{"content":"بيك"}}]}\n\ndata: [DONE]\n']); } });
  assert.strictEqual(r.text, 'أهلًا بيك');
  assert.deepStrictEqual(seen, ['أهلًا ', 'أهلًا بيك']);
  assert.strictEqual(sentBody.stream, true);
  console.log('PASS 8: SSE streaming emits progressively');

  // 9) failure BEFORE first token still falls back to next brain
  r = await askWithFallback({ brains, mode: 'auto', online: true, buildBody: body,
    onToken: () => {},
    fetchFn: async (url) => url.includes('groq') ? errRes(429)
      : sseRes(['data: {"choices":[{"delta":{"content":"من التاني"}}]}\n']) });
  assert.strictEqual(r.text, 'من التاني'); assert.strictEqual(r.brain.name, 'Gemini');
  console.log('PASS 9: pre-token failure falls back while streaming');

  // 10) failure AFTER first token: no fallback, partial text preserved
  let calls10 = 0;
  await assert.rejects(
    askWithFallback({ brains, mode: 'auto', online: true, buildBody: body,
      onToken: () => {},
      fetchFn: async () => { calls10 += 1; return { ok: true, status: 200,
        body: { getReader: () => { let i = 0; return { read: async () => {
          i += 1;
          if (i === 1) return { done: false, value: new TextEncoder().encode('data: {"choices":[{"delta":{"content":"جزء"}}]}\n') };
          throw new Error('connection dropped');
        } }; } }, text: async () => '' }; } }),
    (e) => e.streamInterrupted === true && e.partialText === 'جزء');
  assert.strictEqual(calls10, 1, 'must not try another brain mid-message');
  console.log('PASS 10: mid-stream failure aborts with partial, no brain mixing');

  console.log('\nALL TESTS PASSED');
})().catch((e) => { console.error('FAIL:', e); process.exit(1); });
