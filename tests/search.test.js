'use strict';
/* Search logic tests with mocked fetch (no network). */
const assert = require('assert');
const S = require('../src/search.js');

let passed = 0;
function check(name, fn) { return Promise.resolve().then(fn).then(() => { passed += 1; console.log(`ok - ${name}`); }); }

(async () => {
  await check('reliability ranking: gov/edu/wiki high, social dropped', () => {
    assert.ok(S.reliabilityScore('https://www.nasa.gov/x') >= 85);
    assert.ok(S.reliabilityScore('https://ar.wikipedia.org/wiki/x') >= 80);
    assert.ok(S.reliabilityScore('https://www.facebook.com/x') < 40);
    assert.strictEqual(S.reliabilityScore('http://example.com/x'), 0, 'https only');
    const ranked = S.rankSources([
      { title: 'fb', url: 'https://facebook.com/post' },
      { title: 'wiki', url: 'https://en.wikipedia.org/wiki/Japan' },
      { title: 'gov', url: 'https://www.japan.go.jp/x' },
      { title: 'dup', url: 'https://en.wikipedia.org/wiki/Japan#geo' },
    ]);
    assert.deepStrictEqual(ranked.map((r) => r.title), ['gov', 'wiki']);
  });

  await check('confidence: qualitative levels, no percentages', () => {
    assert.strictEqual(S.confidenceFor([
      { title: 'a', url: 'https://en.wikipedia.org/wiki/X' },
      { title: 'b', url: 'https://www.nasa.gov/x' },
    ]).level, 'high');
    assert.strictEqual(S.confidenceFor([
      { title: 'a', url: 'https://ar.wikipedia.org/wiki/X' },
      { title: 'b', url: 'https://en.wikipedia.org/wiki/X' },
    ]).level, 'medium', 'same family (wikipedia) is not high');
    assert.strictEqual(S.confidenceFor([]).level, 'unverified');
    assert.ok(!/%/.test(S.confidenceFor([]).label));
  });

  await check('needsSearch heuristic', () => {
    assert.strictEqual(S.needsSearch('ما هي عاصمة اليابان؟', 'general'), true);
    assert.strictEqual(S.needsSearch('What is quantum computing?', 'science'), true);
    assert.strictEqual(S.needsSearch('اكتب لي كود JavaScript', 'code'), false);
    assert.strictEqual(S.needsSearch('إيه حالة الجهاز؟', 'device'), false);
    assert.strictEqual(S.needsSearch('اكتب قصة قصيرة عن البحر', 'literature'), false);
    assert.strictEqual(S.needsSearch('هلا', 'general'), false);
  });

  await check('cleanQuery strips question framing', () => {
    assert.strictEqual(S.cleanQuery('ما هي عاصمة اليابان؟'), 'عاصمة اليابان');
    assert.strictEqual(S.cleanQuery('What is the capital of Japan?'), 'capital of Japan');
  });

  await check('searchSources with mocked fetch: wiki ar+en, DDG empty tolerated', async () => {
    const fetchFn = async (url) => {
      if (url.includes('ar.wikipedia')) return { ok: true, json: async () => ({ query: { search: [
        { title: 'اليابان', snippet: 'دولة <span class="searchmatch">جزرية</span> في شرق آسيا' }] } }) };
      if (url.includes('en.wikipedia')) return { ok: true, json: async () => ({ query: { search: [
        { title: 'Japan', snippet: 'island country' }] } }) };
      return { ok: true, json: async () => ({ AbstractText: '', AbstractURL: '', Results: [] }) };
    };
    const sources = await S.searchSources('ما هي عاصمة اليابان؟', { fetchFn });
    assert.strictEqual(sources.length, 2);
    assert.strictEqual(sources[0].snippet.includes('<'), false, 'HTML stripped');
    assert.ok(S.buildSourceContext(sources).includes('never invent links'));
  });

  await check('search failure of every engine returns empty, never throws', async () => {
    const sources = await S.searchSources('ما هي عاصمة اليابان؟', {
      fetchFn: async () => { throw new Error('network down'); },
    });
    assert.deepStrictEqual(sources, []);
    assert.strictEqual(S.confidenceFor(sources).level, 'unverified');
  });

  console.log(`\n${passed}/6 search tests passed`);
})().catch((e) => { console.error('FAIL:', e); process.exit(1); });
