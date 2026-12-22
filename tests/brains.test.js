'use strict';
const assert = require('assert');
const { selectBrains, askWithFallback, PRESETS, visionBrains, visionModelFor,
  pickOllamaVisionModel, ollamaTagsUrl, detectOllamaVisionModel, probeOllamaVision, failureReasonCode, sanitizeProviderDetail, providerDetailFromBody } = require('../src/brains.js');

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


  // 11) Vision routing v0.5.1: Groq OUT of vision (scout/maverick
  //     retired), Gemini key in, local text dropped, moondream in
  const groqText = { name: 'Groq', kind: 'cloud', baseUrl: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-120b', apiKey: 'k' };
  const gemini = { name: 'Gemini', kind: 'cloud', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash', apiKey: 'k' };
  assert.strictEqual(visionModelFor(groqText), null, 'Groq has no vision anymore');
  assert.strictEqual(visionModelFor(gemini), 'gemini-2.5-flash');
  assert.strictEqual(visionModelFor(local), null, 'qwen2.5:3b is text-only');
  let vq = visionBrains([groqText, gemini, local]);
  assert.strictEqual(vq.length, 1); assert.strictEqual(vq[0].vision, true);
  assert.strictEqual(vq[0].model, 'gemini-2.5-flash');
  vq = visionBrains([groqText, local], { localVisionModel: 'moondream:latest' });
  assert.strictEqual(vq.length, 1); assert.strictEqual(vq[0].model, 'moondream:latest');
  assert.strictEqual(ollamaTagsUrl('http://localhost:11434/v1'), 'http://localhost:11434/api/tags');
  assert.strictEqual(pickOllamaVisionModel({ models: [{ name: 'qwen2.5:3b' }, { name: 'llava:7b' }] }), 'llava:7b');
  assert.strictEqual(pickOllamaVisionModel({ models: [{ name: 'qwen2.5:3b' }] }), null);
  const detected = await detectOllamaVisionModel(local, async (url) => {
    assert.strictEqual(url, 'http://localhost:11434/api/tags');
    return { ok: true, json: async () => ({ models: [{ name: 'moondream:latest' }] }) };
  });
  assert.strictEqual(detected, 'moondream:latest');
  assert.strictEqual(failureReasonCode({ status: 429 }), 'rate-limit');
  assert.strictEqual(failureReasonCode({ status: 401 }), 'invalid-key');
  assert.strictEqual(failureReasonCode({}), 'network');
  r = await askWithFallback({ brains, mode: 'auto', online: true, buildBody: body,
    fetchFn: async (url) => url.includes('groq') ? errRes(429) : okRes('ok') });
  assert.strictEqual(r.attempts[0].status, 429);
  console.log('PASS 11: vision chain (no Groq) + ollama vision detect + failure reasons');

  // 12) v0.5.1: Pollinations no-key vision brain usable, dynamic
  //     OpenRouter free-vision pick, clean payload, sanitized detail
  const { POLLINATIONS_VISION, pickOpenRouterVisionModel } = require('../src/brains.js');
  assert.strictEqual(POLLINATIONS_VISION.noKey, true);
  assert.strictEqual(pickOpenRouterVisionModel({ data: [
    { id: 'x/text:free', architecture: { input_modalities: ['text'] }, pricing: { prompt: '0', completion: '0' } },
    { id: 'y/vision:free', architecture: { input_modalities: ['text', 'image'] }, pricing: { prompt: '0', completion: '0' } },
  ] }), 'y/vision:free');
  const payloads = [];
  r = await askWithFallback({ brains: [gemini && { ...gemini, vision: true }, POLLINATIONS_VISION],
    mode: 'auto', online: true, stream: false, onToken: () => {},
    buildBody: (b) => ({ model: b.model, max_completion_tokens: 1024, messages: [
      { role: 'system', content: 'sys' },
      { role: 'user', content: [{ type: 'text', text: 'شايف ايه' },
        { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAA' } }] }] }),
    fetchFn: async (url, opts) => { const bd = JSON.parse(opts.body); payloads.push({ url, bd });
      if (url.includes('googleapis')) return { ok: false, status: 400,
        text: async () => JSON.stringify({ error: { message: 'image too large gsk_EXAMPLEKEY000' } }),
        json: async () => ({}) };
      return okRes('شايف دكتور'); } });
  assert.strictEqual(r.text, 'شايف دكتور');
  assert.strictEqual(payloads.length, 2);
  assert.ok(payloads[1].url.includes('text.pollinations.ai/openai'));
  assert.strictEqual(payloads[0].bd.stream, undefined, 'vision must not stream');
  assert.strictEqual(payloads[0].bd.max_completion_tokens, 1024);
  assert.strictEqual(payloads[0].bd.messages.length, 2, 'no history in vision payload');
  assert.strictEqual(r.attempts[0].detail, 'image too large [key]');
  assert.strictEqual(sanitizeProviderDetail('Bearer <redacted> gsk_xyz'), 'Bearer [key] [key]');
  assert.strictEqual(providerDetailFromBody('{"error":{"message":"bad image"}}'), 'bad image');
  console.log('PASS 12: pollinations vision fallback + dynamic model + sanitized detail');

  // moondream detection with NO configured local brain (Ahmed live bug)
  const mockTags = async () => ({ ok: true, json: async () => ({ models: [{ name: 'qwen2.5:3b' }, { name: 'moondream:latest' }] }) });
  assert.strictEqual(await detectOllamaVisionModel(null, mockTags), 'moondream:latest');
  const probe = await probeOllamaVision(null, mockTags);
  assert.strictEqual(probe.model, 'moondream:latest');
  assert.ok(probe.detail.includes('moondream:latest'));
  console.log('PASS 13: moondream detected without configured local brain');

  console.log('\nALL TESTS PASSED');
})().catch((e) => { console.error('FAIL:', e); process.exit(1); });
