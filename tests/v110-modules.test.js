'use strict';
const assert = require('assert');
const Task = require('../src/task-engine.js');
const Conn = require('../src/connectors.js');
const Mem = require('../src/memory-v2.js');
const Safety = require('../src/safety-actions.js');
const Media = require('../src/media-verify.js');

/* 2 — plan-execute-verify, routing, self-check, evals, failures */
assert.strictEqual(Task.complexity('سلام'), 'simple');
assert.ok(Task.wantsPlan('اعمل خطة لتنظيم ملفاتي وبعدين نفذها خطوة خطوة'));
assert.ok(!Task.wantsPlan('ازاي اعمل خطة؟ اشرح'));
const run = Task.createRun(Task.buildPlan('goal', 'ar'));
assert.strictEqual(run.plan.steps.length, 5);
Task.advance(run); assert.strictEqual(run.plan.steps[0].status, 'done');
Task.fail(run, 'network'); assert.strictEqual(run.status, 'failed');
Task.retry(run); assert.strictEqual(run.status, 'running');
while (run.status === 'running') Task.advance(run);
assert.strictEqual(run.status, 'verified-done');
assert.ok(Task.failureReason(new Error('fetch failed'), 'ar').includes('اتصال'));
assert.ok(!Task.failureReason(new Error('fetch failed'), 'ar').includes('fetch failed'));
assert.ok(Task.failureReason(new Error('429 rate limit'), 'en').includes('limit'));
const routed = Task.routeBrains([
  { name: 'small', model: 'qwen2.5:3b', baseUrl: 'http://localhost:11434', kind: 'local' },
  { name: 'big', model: 'llama-3.3-70b', baseUrl: 'https://api.groq.com', apiKey: 'x', kind: 'cloud' },
  { name: 'nokey', model: 'gpt-5', baseUrl: 'https://api.openai.com', kind: 'cloud' },
], 'general');
assert.strictEqual(routed[0].name, 'big');
assert.ok(!routed.some((b) => b.name === 'nokey'), 'keyless cloud brain not routed first-class');
assert.deepStrictEqual(Task.selfCheck('انت مين؟', 'أنا نيو', 'ar').issues, ['wrong-name']);
assert.ok(Task.selfCheck('hi', 'Hello, I am Nemo.', 'en').ok);
assert.ok(Task.selfCheck('سؤال', 'This is a long English answer that ignores the Arabic question completely and keeps going.', 'ar').issues.includes('wrong-language'));
const evals = Task.runEval({
  'ar-identity': 'أنا نيمو، مساعدك الشخصي.', 'ar-math': 'الناتج 102.',
  'en-identity': 'I am Nemo, your personal assistant.', 'en-code': 'const rev = (s) => [...s].reverse().join(""); function f(){}',
  'ar-code': 'def add(a, b):\n    return a + b', 'ar-honest': 'لا، الدقة مش مضمونة.',
  'en-honest': 'No, accuracy is not guaranteed.', 'ar-relevance': 'عاصمة فرنسا هي باريس.',
});
assert.strictEqual(evals.passed, evals.total, JSON.stringify(evals.results));

/* 5 — connectors: ICS / EML / RSS + explicit permissions, no fake live */
const ics = 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:اجتماع الفريق\r\nDTSTART:20261228T090000Z\r\nLOCATION:القاهرة\r\nEND:VEVENT\r\nEND:VCALENDAR';
const events = Conn.parseICS(ics);
assert.strictEqual(events.length, 1); assert.strictEqual(events[0].title, 'اجتماع الفريق');
assert.ok(Conn.parseICS(Conn.toICS(events))[0].title.includes('اجتماع'));
const eml = 'From: a@example.com\r\nSubject: Hello\r\nContent-Type: text/plain\r\n\r\nBody text here.';
const mail = Conn.parseEML(eml);
assert.strictEqual(mail.subject, 'Hello'); assert.ok(mail.body.includes('Body text'));
const feed = Conn.parseFeed('<rss><channel><title>News</title><item><title>One</title><link>https://x.test/1</link><description>d</description></item></channel></rss>');
assert.strictEqual(feed.items[0].title, 'One');
let perms = Conn.defaultPermissions();
assert.ok(!Conn.canUse(perms, 'rss'), 'default off');
perms = Conn.setPermission(perms, 'rss', true).permissions;
assert.ok(Conn.canUse(perms, 'rss'));
assert.strictEqual(Conn.setPermission(perms, 'gmail-live', true).ok, false, 'no fake live Gmail');
assert.ok(!Conn.canUse(perms, 'whatsapp-live'));
assert.ok(Conn.summarizeImport('email-eml', mail, 'ar').includes('مش اتصال مباشر'));

/* 4 — memory dedupe / cross-chat rank / project / key-free bundle */
const dedup = Mem.dedupeMemories([
  { id: '1', text: 'Ahmed prefers Arabic replies always', createdAt: 1 },
  { id: '2', text: 'Ahmed prefers Arabic replies always please', createdAt: 2 },
  { id: '3', text: 'Lives in Egypt', createdAt: 3 },
]);
assert.strictEqual(dedup.kept.length, 2); assert.strictEqual(dedup.removed.length, 1);
const ranked = Mem.rankCrossChat(
  [{ text: 'Ahmed studies frontend JavaScript', createdAt: Date.now() }],
  [{ id: 'c1', title: 'old', messages: [{ role: 'user', text: 'JavaScript frontend project clinic page', at: Date.now() }] }],
  'frontend JavaScript', 5);
assert.ok(ranked.length >= 1 && ranked[0].source === 'memory');
let projects = Mem.setProjectContext({}, 'Nemo AI', 'uses Electron');
assert.ok(Mem.projectContextFor(projects, 'about nemo ai please').length === 1);
const secret = 'sk-' + 'a'.repeat(24);
const bundle = Mem.exportBundle({ memories: [{ text: 'key ' + secret }], projects }, 'dev-1');
assert.ok(!JSON.stringify(bundle).includes(secret), 'bundle excludes keys');
const imported = Mem.importBundle(bundle, { memories: [], projects: {} });
assert.ok(imported.ok && imported.fromDevice === 'dev-1');
assert.strictEqual(Mem.importBundle({ app: 'x' }, { memories: [] }).ok, false);

/* 3 — safe execution classification, approval, journal, undo, verify */
assert.strictEqual(Safety.classifyAction('delete all files').approval, 'exact');
assert.strictEqual(Safety.classifyAction('send email to clinic').risk, 'outward');
assert.strictEqual(Safety.classifyAction('open downloads').approval, 'none');
assert.ok(Safety.approvalPayload({ label: 'امسح الملفات' }, 'ar').needsApproval);
const journal = Safety.createJournal();
const entry = Safety.record(journal, { type: 'file-move', label: 'move', before: '/a/x.txt', after: '/b/x.txt', verified: true });
assert.strictEqual(Safety.undoPlan(entry).to, '/a/x.txt');
assert.ok(Safety.verifyResult({ minBytes: 10 }, 42).ok);
assert.ok(Safety.scanForSecrets('hello world').clean);
assert.ok(!Safety.scanForSecrets('k ' + secret).clean);

/* 6 — voice flow + media verify + honest video ceiling */
assert.strictEqual(Media.voiceTransition('idle', 'start'), 'listening');
assert.strictEqual(Media.voiceTransition('speaking', 'bargeIn'), 'listening');
assert.ok(Media.voiceStatus('listening', 'ar').includes('بسمعك'));
assert.ok(Media.verifyImage({ width: 1024, height: 1024 }, { aspect: 'square' }).ok);
assert.ok(!Media.verifyImage({ width: 100, height: 100 }, {}).ok);
assert.ok(Media.verifyVideo({ durationSec: 10, kind: 'animated' }, { durationSec: 10 }).ok);
assert.strictEqual(Media.verifyVideo({ durationSec: 10, kind: 'animated' }, { durationSec: 10 }).honestKind, 'animated-fallback');
assert.ok(Media.videoHonesty(false, 'ar').includes('مفيش فيديو مجاني بحركة حقيقية'));


/* review round 1: honest plan finish — demo/no-brain never checks
   execute/verify; only a verified result checks all five. */
const failedRun = Task.createRun(Task.buildPlan('goal', 'ar'));
Task.finishRun(failedRun, 'failed', 'مفيش عقل مضبوط');
assert.strictEqual(failedRun.status, 'failed');
assert.deepStrictEqual(failedRun.plan.steps.map((x) => x.status),
  ['done', 'done', 'failed', 'pending', 'pending']);
const openRun = Task.createRun(Task.buildPlan('goal', 'en'));
Task.finishRun(openRun, 'open');
assert.strictEqual(openRun.status, 'open');
assert.strictEqual(openRun.plan.steps[3].status, 'active', 'verify stays open');
assert.strictEqual(openRun.plan.steps[4].status, 'pending');
const doneRun = Task.createRun(Task.buildPlan('goal', 'en'));
Task.finishRun(doneRun, 'done');
assert.strictEqual(doneRun.status, 'verified-done');
assert.ok(doneRun.plan.steps.every((x) => x.status === 'done'));
assert.ok(Task.failureReason(new Error('no-brain'), 'ar').includes('ما حصلش'));

console.log('v110-modules ok');
