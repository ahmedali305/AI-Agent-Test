'use strict';
/* Memory / prompts / export-import logic tests (mocked storage). */
const assert = require('assert');
const L = require('../src/library.js');

let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log(`ok - ${name}`); }

check('remember command parsing (Arabic + English, explicit only)', () => {
  assert.strictEqual(L.parseRememberCommand('احفظ إن اسمي أحمد وبحب الشاي'), 'اسمي أحمد وبحب الشاي');
  assert.strictEqual(L.parseRememberCommand('افتكر إن عندي امتحان يوم الخميس'), 'عندي امتحان يوم الخميس');
  assert.strictEqual(L.parseRememberCommand('remember that I live in Cairo'), 'I live in Cairo');
  assert.strictEqual(L.parseRememberCommand('اسمي أحمد'), null, 'no auto-save from normal chat');
});

check('save-prompt command parsing', () => {
  assert.deepStrictEqual(L.parseSavePromptCommand('احفظ البرومبت ده: اشرح لي {الموضوع} ببساطة'),
    { text: 'اشرح لي {الموضوع} ببساطة' });
  assert.deepStrictEqual(L.parseSavePromptCommand('احفظ البرومبت ده'), { text: '' });
  assert.strictEqual(L.parseSavePromptCommand('اشرح لي كذا'), null);
});

check('memories/prompts: add, dedupe, delete, context injection', () => {
  const mems = [];
  L.addMemory(mems, 'اسمي أحمد', 1000);
  L.addMemory(mems, 'اسمي أحمد', 2000);
  assert.strictEqual(mems.length, 1, 'duplicate memory not stored twice');
  assert.ok(mems[0].id && mems[0].updatedAt === 2000);
  assert.ok(L.memoryContext(mems).includes('اسمي أحمد'));
  const prompts = [];
  const p = L.addPrompt(prompts, 'لخص النص ده في 3 نقط', '', 3000);
  assert.ok(p.title.length > 0 && p.id);
  assert.strictEqual(L.deleteRecord(prompts, p.id), true);
  assert.strictEqual(prompts.length, 0);
});

check('export never contains API keys', () => {
  const data = L.buildExport({
    chats: [{ id: 'c1', messages: [] }], memories: [], prompts: [],
    settings: { mode: 'auto', searchEnabled: true,
      brains: [{ name: 'Groq', kind: 'cloud', baseUrl: 'https://api.groq.com/openai/v1', model: 'm', apiKey: 'SECRET-KEY-123' }] },
  });
  assert.ok(!JSON.stringify(data).includes('SECRET-KEY-123'));
  assert.strictEqual(data.settings.brains[0].apiKey, undefined);
  assert.strictEqual(L.validateExport(data), null);
});

check('import validation rejects corrupt/foreign files', () => {
  assert.ok(L.validateExport(null));
  assert.ok(L.validateExport({ app: 'other', version: 1 }));
  assert.ok(L.validateExport({ app: 'nemo-ai', version: 99 }));
  assert.ok(L.validateExport({ app: 'nemo-ai', version: 1, chats: 'x' }));
});

check('merge by id: no duplicates, newer updatedAt wins', () => {
  const existing = [{ id: 'a', text: 'old', updatedAt: 100 }, { id: 'b', text: 'keep', updatedAt: 100 }];
  const incoming = [{ id: 'a', text: 'new', updatedAt: 200 }, { id: 'c', text: 'added', updatedAt: 50 },
                    { id: 'b', text: 'stale', updatedAt: 10 }];
  const { list, added, updated } = L.mergeRecords(existing, incoming);
  assert.strictEqual(list.length, 3);
  assert.strictEqual(added, 1); assert.strictEqual(updated, 1);
  assert.strictEqual(list.find((r) => r.id === 'a').text, 'new');
  assert.strictEqual(list.find((r) => r.id === 'b').text, 'keep');
});

console.log(`\n${passed}/6 library tests passed`);
