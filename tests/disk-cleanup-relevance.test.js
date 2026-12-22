'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('../src/disk-cleanup.js');
const R = require('../src/relevance.js');
let n = 0; const pass = (name) => { n += 1; console.log(`ok ${n} - ${name}`); };

/* Exact Ahmed regression */
assert.ok(C.isCleanupRequest('اعمل كده: المساحة الفاضية قليلة (7%) عاوز حل'));
assert.ok(C.isCleanupRequest('نضف الديسك'));
assert.ok(C.isCleanupRequest('free up disk space'));
assert.ok(!C.isCleanupRequest('عاوز حل'), 'bare solution without disk context stays chat');
assert.ok(C.isCleanupRequest('عاوز حل', 'المساحة الفاضية قليلة (7%)'));
for (const q of ['حل مسألة مساحة المثلث', 'delete extra space in this string', 'remove spaces from the text']) {
  assert.ok(!C.isCleanupRequest(q), q);
}
for (const q of ['ازاي أنضف الديسك؟', 'اشرح المساحة', 'ما تمسحش حاجة من الديسك', 'ارسم صورة ديسك', '']) {
  assert.ok(!C.isCleanupRequest(q), q);
}
pass('cleanup intent incl exact 7% solution regression, how-to/negation excluded');

const analysis = {
  disk: { totalBytes: 227.8e9, freeBytes: 15.1e9 },
  largest: [
    { label: 'Downloads', path: 'C:\\Users\\Ahmed\\Downloads', bytes: 42e9, fileCount: 300 },
    { label: 'Videos / Courses', path: 'C:\\Users\\Ahmed\\Videos\\Courses', bytes: 25e9, fileCount: 40 },
  ],
  safeCandidates: [
    { id: 'temp-old', label: 'Old temporary files (>7 days)', bytes: 3.2e9, fileCount: 900, oldestDays: 120 },
    { id: 'recycle-bin', label: 'Recycle Bin', bytes: 1.1e9, fileCount: 55 },
  ],
  reviewCandidates: [
    { label: 'old-installer.iso', path: 'C:\\Users\\Ahmed\\Downloads\\old-installer.iso', bytes: 4e9, fileCount: 1 },
  ],
  partial: false,
};
const ar = C.formatAnalysis(analysis, 'ar');
for (const needle of ['حل المساحة', 'أكبر الحاجات', 'Downloads', 'آمن للتنظيف', 'راجعها بنفسك', 'اقتراح نقل', '7%']) {
  assert.ok(ar.includes(needle), 'analysis missing ' + needle);
}
assert.ok(!ar.includes('نظام التشغيل:'), 'never specs-only');
const confirm = C.confirmText(analysis, 'ar');
assert.ok(confirm.includes('أمسح الآمن بس') && confirm.includes('مش هتتلمس'));
const result = C.formatResult({
  before: { freeBytes: 15.1e9 }, after: { freeBytes: 19.4e9 },
  results: [{ id: 'temp-old', label: 'Old temporary files', ok: true, bytes: 3.2e9 }],
}, 'ar');
assert.ok(result.includes('اتحرر فعليًا') && result.includes('4.30 GB') && result.includes('اتأكدت'));
pass('analysis largest/safe/review/move + confirm + verified freed result');

const specs = 'نظام التشغيل: Windows_NT 10.0.26300 (x64)\nالجهاز: Eng_Ahmed\nالمعالج: i7-12700H\nالرام: GB 3.2 فاضية\nالديسك: GB 15.1 فاضية\nالجهاز شغال من: 11.1 ساعة';
const bad = R.evaluate('اعمل كده: المساحة الفاضية قليلة (7%) عاوز حل', specs, 'general');
assert.strictEqual(bad.ok, false);
assert.strictEqual(bad.reason, 'specs-instead-of-solution');
const good = R.evaluate('اعمل كده: المساحة الفاضية قليلة (7%) عاوز حل',
  'حل المساحة: نضف الملفات المؤقتة وسلة المهملات بعد موافقتك، وراجع التنزيلات الكبيرة وانقل الفيديوهات لقرص تاني.', 'general');
assert.ok(good.ok, JSON.stringify(good));
assert.ok(!R.evaluate('اكتب دالة بايثون تجمع رقمين', 'أهلا بيك، عامل ايه النهاردة؟', 'code').ok);
assert.ok(R.evaluate('اكتب دالة بايثون تجمع رقمين', '```python\ndef add(a, b):\n    return a + b\n```', 'code').ok);
assert.ok(!R.evaluate('ما هي عاصمة اليابان؟', 'الجو حلو والقهوة جميلة والموسيقى هادية جدا النهاردة', 'general').ok);
assert.ok(R.evaluate('ما هي عاصمة اليابان؟', 'عاصمة اليابان هي طوكيو.', 'general').ok);
pass('relevance guard: specs/code-missing/topic-drift caught, relevant passes');

assert.ok(R.needsSources('ما هي عاصمة اليابان؟', 'general'));
assert.ok(R.needsSources('latest Python version documentation', 'code'));
assert.ok(!R.needsSources('هلا', 'general'));
assert.ok(!R.needsSources('اكتب قصة عن قطة', 'general'));
assert.ok(!R.needsSources('عاوز حل المساحة قليلة', 'general'), 'local action no web chips');
assert.ok(R.correctivePrompt('سؤال', 'رد غلط', 'Arabic').includes('did not answer'));
assert.ok(R.instruction().includes('RELEVANCE RULE'));
assert.ok(R.sourceFallback('q', [{ snippet: 'Tokyo is the capital.' }], 'en').includes('Tokyo'));
pass('source chips informational only + corrective/source fallback');

const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const app = fs.readFileSync(path.join(__dirname, '..', 'src/app.js'), 'utf8');
const preload = fs.readFileSync(path.join(__dirname, '..', 'preload.js'), 'utf8');
for (const needle of ["ipcMain.handle('disk-cleanup-analyze'", "ipcMain.handle('disk-cleanup-run'",
  'confirmation-required', 'Clear-RecycleBin -DriveLetter', 'oldTempCandidate', 'diskSpaceBytes(os.homedir())',
  'healthGranted()']) assert.ok(main.includes(needle), 'main missing ' + needle);
assert.ok(app.includes('DiskCleanup.isCleanupRequest(text,'), 'cleanup routing before health');
assert.ok(app.indexOf('DiskCleanup.isCleanupRequest(text,') < app.indexOf('DeviceHealth.isHealthRequest(text)'));
assert.ok(app.includes('nemoConfirm(DiskCleanup.confirmText'), 'explicit confirm before delete');
assert.ok(app.includes('Relevance.evaluate(text, reply, agent.id)'), 'relevance guard wired');
assert.ok(app.includes('Relevance.instruction()'), 'relevance system rule');
assert.ok(preload.includes('diskCleanupAnalyze') && preload.includes('diskCleanupRun'));
pass('wiring: permission, confirm-only delete, verify after, relevance guard');
console.log(`disk-cleanup-relevance: ${n} checks passed`);
