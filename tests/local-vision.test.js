'use strict';
const assert = require('assert');
const LV = require('../src/local-vision.js');
const Brains = require('../src/brains.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n += 1; };

ok(LV.captionVerdict('a brown dog sleeping on a bed', 'انشئ صوره كلب نايم').match === true, 'dog caption matches Arabic request');
ok(LV.captionVerdict('a woman with blue hair', 'كلب نايم').match === false, 'woman caption rejects dog request');
ok(LV.captionVerdict('a red car', 'create dog cat').match === false, 'car rejects dog/cat');
ok(LV.captionVerdict('a dog and a cat together', 'create dog cat').match === true, 'dog+cat matches');
ok(LV.captionVerdict('something', 'ارسم منظر طبيعي') === null, 'unknown subject = no fake verdict');
ok(LV.subjectPreserved('a brown dog sleeping', 'a cartoon dog sleeping') === true, 'cartoon dog preserved');
ok(LV.subjectPreserved('a brown dog sleeping', 'a woman with blue hair and a tiara') === false, 'Ahmed bug: woman rejected');
ok(JSON.stringify(LV.subjectsIn('a woman in cartoon style')) === '["woman"]', 'woman/cartoon no man/car false positive');
ok(LV.subjectPreserved('a man standing', 'a woman standing') === false, 'man->woman swap rejected');
ok(LV.subjectPreserved('a mint dinosaur mascot', 'a woman with blue hair') === false, 'unknown subject unrelated rejected');
ok(LV.subjectPreserved('a mint dinosaur mascot', 'a cartoon dinosaur') === true, 'unknown subject overlap preserved');
ok(/SAME subject/.test(LV.stylePrompt('a dog', 'cartoon style', 'خليها كرتونيه')), 'style prompt anchors subject');
ok(/a dog/.test(LV.stylePrompt('a dog', 'cartoon style', 'x')), 'style prompt carries description');

(async () => {
  const tags = async () => ({ ok: true, json: async () => ({ models: [{ name: 'qwen2.5:3b' }, { name: 'moondream:latest' }] }) });
  let probe = await Brains.probeOllamaVision(null, tags);
  ok(probe.code === 'ok' && probe.model === 'moondream:latest', 'mock tags finds moondream:latest');
  probe = await Brains.probeOllamaVision(null, async () => ({ ok: true, json: async () => ({ models: [{ name: 'qwen2.5:3b' }] }) }));
  ok(probe.code === 'no-model' && /moondream missing/.test(probe.detail), 'no-model exact reason');
  probe = await Brains.probeOllamaVision(null, async () => { throw new Error('ECONNREFUSED'); });
  ok(probe.code === 'unreachable' && /is Ollama running/.test(probe.detail), 'unreachable exact reason');
  probe = await Brains.probeOllamaVision(null, async () => ({ ok: false, status: 500 }));
  ok(probe.code === 'http' && probe.status === 500, 'http exact reason');
  probe = await Brains.probeOllamaVision(null, (url, opts) => new Promise((_, rej) => {
    opts.signal.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; rej(e); });
  }), 30);
  ok(probe.code === 'timeout', 'timeout exact reason');
  console.log(`local-vision: ${n} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
