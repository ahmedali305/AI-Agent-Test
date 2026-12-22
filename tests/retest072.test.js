'use strict';
/* v0.7.2 retest blockers: PDF preview, duplicate agent ids,
   book/drug timeouts + intent false positives, ة/ه routing +
   curriculum priority, transcription-unavailable honesty,
   vision worker cause code + URL. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const E = require('../src/encyclopedia.js');
const Code = require('../src/code-agent.js');
const Experts = require('../src/experts.js');
const LocalVision = require('../src/local-vision.js');
const I18n = require('../src/i18n.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n += 1; };
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const app = read('src/app.js'); const main = read('main.js');
const html = read('src/index.html');

/* 1 PDF preview: plugin enabled + canvas fallback wired */
ok(/plugins:\s*true/.test(main), 'main webPreferences plugins:true');
ok(html.includes('id="previewCanvas"') && html.includes('id="previewPdfToggle"'),
  'canvas fallback + toggle in preview pane');
ok(app.includes('pdfPluginAvailable') && app.includes('drawPdfCanvas')
  && app.includes('showPdfCanvas(true)'),
  'canvas page shown first, toggle to plugin viewer');

/* 2 Duplicate agent ids: encyclopedia personas win */
const appIds = [...app.matchAll(/\{ id: '([a-z]+)', nameKey:/g)].map((m) => m[1]);
const allIds = [...appIds, ...Experts.EXPERTS.map((e) => e.id),
  ...E.DOMAINS.map((d) => d.id)];
for (const id of ['math', 'law', 'accounting', 'engineering']) {
  ok(allIds.filter((x) => x === id).length === 1, `single ${id} agent`);
  ok(!appIds.includes(id), `${id} only from encyclopedia`);
}
ok(/Mathematics & Statistics/.test(E.DOMAINS.find((d) => d.id === 'math').persona),
  'encyclopedia math persona');
ok(app.includes("!all.slice(i + 1).some((a) => a.id === agent.id)"),
  'AGENTS dedupe keeps last (encyclopedia)');

/* 3 Book/drug timeouts, parallel, empty message, false positives */
ok(app.includes('Promise.allSettled') && app.includes('timeoutMs: 8000'),
  'book sources parallel with 8s timeout');
ok(app.includes("rt('bookNone'") && !/handleBookSearch[\s\S]{0,900}webImageNone/.test(app),
  'book empty message is not the image message');
ok(I18n.t('ar', 'bookNone', { query: 'X' }).includes('صورة') === false
  && I18n.t('ar', 'bookNone', { query: 'X' }).includes('نسخة قانونية'),
  'Arabic bookNone message');
ok(E.parseBookIntent('ابحث واكتب ملخص') === null, 'search+write summary is not book');
ok(E.parseBookIntent('ابحث واكتب ملخص عن كتاب Pride and Prejudice') === null,
  'summarize a book is chat, not copy lookup');
ok(E.parseBookIntent('هات كتاب Pride and Prejudice').query.includes('Pride'),
  'explicit book request still works');
ok(E.parseBookIntent('نزل كتاب Pride and Prejudice') !== null,
  'download book still works');
ok(E.parseDrugIntent('دواء للصداع') === null, 'medicine for headache is not a drug name');
ok(E.parseDrugIntent('عايز دواء للبرد') === null, 'medicine for cold is not a drug name');
ok(E.parseDrugIntent('المادة الفعالة في بنادول').drug === 'بنادول',
  'active ingredient with ة parses');
ok(E.parseDrugIntent('دواء بنادول للصداع').drug === 'بنادول', 'named drug + symptom trimmed');
ok(E.parseDrugIntent('الماده الفعاله ل Panadol').drug === 'Panadol',
  'active ingredient with ه parses');
(async () => {
  let aborted = false;
  const slowFetch = (url, opts) => new Promise((resolve, reject) => {
    opts.signal.addEventListener('abort', () => {
      aborted = true;
      const e = new Error('aborted'); e.name = 'AbortError'; reject(e);
    });
  });
  const t0 = Date.now();
  await assert.rejects(
    E.fetchJson('https://example.invalid/slow', { fetchFn: slowFetch, timeoutMs: 60 }),
    (e) => e.code === 'timeout' && /example\.invalid/.test(e.url));
  ok(aborted && Date.now() - t0 < 2000, 'fetchJson aborts on timeout');
  const json = await E.fetchJson('https://example.invalid/ok', {
    fetchFn: async () => ({ ok: true, status: 200, json: async () => ({ a: 1 }) }),
  });
  ok(json.a === 1, 'fetchJson returns JSON');
  await assert.rejects(
    E.fetchJson('https://example.invalid/404', {
      fetchFn: async () => ({ ok: false, status: 404, json: async () => ({}) }),
    }), (e) => e.code === 'http-404');
  ok(true, 'fetchJson HTTP error coded');

  /* 4 ة/ه routing + curriculum priority */
  ok(Code.matchesKeyword('المادة الفعالة', 'الماده الفعاله'), 'ة matches ه keyword');
  ok(Code.matchesKeyword('محاسبة', 'محاسبه'), 'محاسبة matches محاسبه');
  ok(E.routeDomain('إيه المادة الفعالة؟', Code.matchesKeyword).id === 'medicine',
    'المادة الفعالة routes to Medicine');
  ok(E.routeDomain('رياضيات ثانوية عامة مصر', Code.matchesKeyword).id === 'curriculum',
    'level+country curriculum beats math subject');
  ok(E.routeDomain('منهج رياضيات مصر', Code.matchesKeyword).id === 'curriculum',
    'country+curriculum wording beats subject');
  ok(E.routeDomain('فيزياء أولى ابتدائي', Code.matchesKeyword).id === 'curriculum',
    'primary level beats physics subject');
  ok(E.routeDomain('قانون في مصر', Code.matchesKeyword).id === 'law',
    'bare country is not curriculum');
  ok(E.routeDomain('حل معادلة رياضيات', Code.matchesKeyword).id === 'math',
    'plain math still math');
  ok(E.detectCurriculum('ثانوية عامة').level === 'secondary/Thanaweya',
    'detectCurriculum ة form');

  /* 5 Transcription unavailable, not no-speech */
  ok(app.includes("code: 'transcription-unavailable'"), 'transcribeVideo coded error');
  ok(app.includes("rt('transcriptionUnavailable'"), 'unavailable message used');
  ok((app.match(/transcriptionUnavailable/g) || []).length >= 4,
    'audio + video paths surface unavailable');
  ok(I18n.t('ar', 'transcriptionUnavailable', { reason: 'model-download' })
    .includes('مش متاح'), 'Arabic unavailable message');
  ok(app.includes('chunksRun === 0'), 'no-speech only when transcription ran');

  /* 6 Vision worker error cause code + URL */
  const err = new Error('fetch failed https://huggingface.co/Xenova/vit-gpt2-image-captioning/resolve/main/config.json');
  err.cause = Object.assign(new Error('getaddrinfo ENOTFOUND huggingface.co'),
    { code: 'ENOTFOUND' });
  const detail = LocalVision.formatVisionError(err);
  ok(detail.causeCode === 'ENOTFOUND', 'vision cause code surfaced');
  ok(/huggingface\.co/.test(detail.url), 'vision failing URL surfaced');
  ok(detail.code === 'local-vision-failed' && /ENOTFOUND/.test(detail.message),
    'vision message keeps cause chain');
  ok(read('src/vision-worker.js').includes('formatVisionError'),
    'worker sends formatted detail');
  ok(app.includes("cause=' + (r.causeCode") && app.includes("' url=' + r.url"),
    'renderer diag includes cause + url');

  /* Version */
  ok(['0.7.2','0.7.3'].includes(require('../package.json').version), 'version >= 0.7.2');

  console.log(`retest072: ${n} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
