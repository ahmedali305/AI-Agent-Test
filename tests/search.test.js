'use strict';
/* Search logic tests with mocked fetch (no network). */
const assert = require('assert');
const S = require('../src/search.js');
const fs = require('fs');
const path = require('path');
const Library = require('../src/library.js');
const I18n = require('../src/i18n.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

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


  /* v0.6.2 (Ahmed): source search ALWAYS ON, toggle removed. */
  await check('v0.6.2: no search toggle element rendered anywhere', () => {
    const html = read('src/index.html');
    assert.ok(!html.includes('searchToggle'), 'no toggle button in HTML');
    assert.ok(!html.includes('search-toggle'), 'no toggle class in HTML');
    // chats-bar: hamburger menu (new chat + chats expand) beside panel icon — no search toggle
    const bar = html.match(/<section class="chats-bar"[\s\S]*?<\/section>/)[0];
    const ids = [...bar.matchAll(/id="(\w+)"/g)].map((m) => m[1]);
    assert.deepStrictEqual(ids, ['hamburgerBtn', 'hamburgerMenu', 'newChatBtn', 'sidebarSettingsBtn', 'chatsToggle', 'chatsCount', 'menuChatsList', 'menuDeleteAllChats', 'workPanelBtn']);
    assert.ok(!read('src/styles.css').includes('.search-toggle'), 'no toggle CSS');
    const app = read('src/app.js');
    assert.ok(!app.includes('syncSearchToggle'), 'no toggle wiring');
    assert.ok(!app.includes("t('searchOn')") && !app.includes("t('searchOff')"),
      'no on/off system messages');
    for (const lang of I18n.APP_LANGUAGES) {
      for (const key of ['searchToggle', 'searchOn', 'searchOff']) {
        assert.ok(!(key in I18n.STRINGS[lang]), `${lang} has no ${key} string`);
      }
    }
  });

  await check('v0.6.2: search forced ON despite saved/imported OFF', () => {
    const app = read('src/app.js');
    // loadSettings migrates any non-true saved value to true + persists
    assert.ok(app.includes('if (s.searchEnabled !== true) { s.searchEnabled = true; saveSettings(s); }'),
      'saved OFF migrated to ON on load');
    // the search gate itself no longer consults the setting at all
    assert.ok(!app.includes('searchEnabled !== false'), 'gate unconditional');
    assert.ok(app.includes('Search.needsSearch(text, agent.id)') && app.includes('Experts.EXPERTS.some'),
      'informational questions always searched');
    // import ignores an OFF from an old export file
    assert.ok(app.includes('s.searchEnabled = true; // v0.6.2'),
      'imported OFF ignored');
    assert.ok(!app.includes('s.searchEnabled = data.settings.searchEnabled'),
      'import never copies the old value');
    // export always records ON, even from a stale OFF settings object
    const data = Library.buildExport({ chats: [], memories: [], prompts: [],
      settings: { mode: 'auto', searchEnabled: false, brains: [] } });
    assert.strictEqual(data.settings.searchEnabled, true);
    // chips path untouched: confidence still computed for replies
    assert.strictEqual(S.confidenceFor([
      { title: 'a', url: 'https://en.wikipedia.org/wiki/X' },
    ]).level, 'medium');
  });

  console.log(`\n${passed}/8 search tests passed`);
})().catch((e) => { console.error('FAIL:', e); process.exit(1); });
