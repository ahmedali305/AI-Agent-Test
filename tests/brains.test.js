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

  console.log('\nALL TESTS PASSED');
})().catch((e) => { console.error('FAIL:', e); process.exit(1); });
