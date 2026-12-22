'use strict';
/* v0.4.8 app UI language: 11 dictionaries, key parity, t() fallback,
   dir rules (Arabic RTL only), setting persistence/export-import,
   welcome strings, and wiring (data-i18n coverage + mirroring). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const I18n = require('../src/i18n.js');
const Library = require('../src/library.js');

let n = 0;
function pass(name) { n += 1; console.log(`ok ${n} - ${name}`); }

const LANGS = ['ar', 'en', 'fr', 'es', 'de', 'it', 'tr', 'ru', 'ja', 'zh', 'ko'];
assert.deepStrictEqual(I18n.APP_LANGUAGES, LANGS, 'eleven app languages');
assert.deepStrictEqual(
  LANGS.map((l) => I18n.LANGUAGE_NAMES[l]),
  ['العربية', 'English', 'Français', 'Español', 'Deutsch', 'Italiano',
    'Türkçe', 'Русский', '日本語', '中文', '한국어'],
  'native selector names');
pass('eleven languages with native names');

// Key parity across EVERY language + placeholder parity vs English
const enKeys = I18n.keys('en').sort();
assert.ok(enKeys.length > 200, `dictionary is comprehensive (${enKeys.length} keys)`);
const placeholders = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
for (const lang of LANGS) {
  assert.deepStrictEqual(I18n.keys(lang).sort(), enKeys, `${lang} key parity`);
  for (const key of enKeys) {
    const value = I18n.STRINGS[lang][key];
    assert.ok(typeof value === 'string' && value.trim().length > 0,
      `${lang}.${key} non-empty`);
    assert.deepStrictEqual(placeholders(value), placeholders(I18n.STRINGS.en[key]),
      `${lang}.${key} placeholders match en`);
  }
}
pass(`key + placeholder parity across all 11 languages (${enKeys.length} keys)`);

// Welcome two-liner in each language
assert.strictEqual(I18n.t('ar', 'welcomeTitle'), 'أهلاً، أنا نيمو');
assert.strictEqual(I18n.t('ar', 'welcomeSubtitle'), 'مساعدك الشخصي');
assert.strictEqual(I18n.t('en', 'welcomeTitle'), "Hi, I'm Nemo");
assert.strictEqual(I18n.t('en', 'welcomeSubtitle'), 'Your personal assistant');
for (const lang of LANGS) {
  assert.ok(I18n.t(lang, 'welcomeTitle').includes(lang === 'ar' ? 'نيمو' : 'Nemo'), `${lang} welcome names Nemo`);
  assert.ok(I18n.t(lang, 'welcomeSubtitle').length > 3, `${lang} welcome subtitle`);
}
pass('welcome two-liner in every language');

// Composer placeholder must fit one line in the 400px panel (live-test
// found the old long strings wrapped and clipped in the 49px textarea)
for (const lang of LANGS) {
  const ph = I18n.t(lang, 'composerPlaceholder');
  assert.ok([...ph].length <= 24, `${lang} composer placeholder one-line short: ${ph}`);
}
const placeholderCss = fs.readFileSync(path.join(__dirname, '..', 'src', 'styles.css'), 'utf8');
assert.ok(/\.composer textarea::placeholder \{[^}]*white-space: nowrap/.test(placeholderCss),
  'placeholder never wraps/clips');

// normalize + dir: Arabic RTL only, everything else LTR (mirrored)
assert.strictEqual(I18n.normalizeAppLanguage('ar'), 'ar');
assert.strictEqual(I18n.normalizeAppLanguage('ar-EG'), 'ar');
assert.strictEqual(I18n.normalizeAppLanguage('EN_us'), 'en');
assert.strictEqual(I18n.normalizeAppLanguage('zh-CN'), 'zh');
assert.strictEqual(I18n.normalizeAppLanguage('pt'), 'ar', 'unsupported -> Arabic default');
assert.strictEqual(I18n.normalizeAppLanguage(undefined), 'ar', 'existing users keep Arabic');
assert.strictEqual(I18n.normalizeAppLanguage(''), 'ar');
assert.strictEqual(I18n.dirFor('ar'), 'rtl');
for (const lang of LANGS.filter((l) => l !== 'ar')) {
  assert.strictEqual(I18n.dirFor(lang), 'ltr', `${lang} is LTR`);
}
assert.strictEqual(I18n.localeFor('ar'), 'ar-EG-u-nu-latn');
assert.strictEqual(I18n.localeFor('ja'), 'ja-JP');
pass('normalize/dir/locale: RTL only Arabic');

// t(): interpolation + fallback chain
assert.strictEqual(
  I18n.t('en', 'settingsSaved', { count: 2 }),
  'Settings saved on your device: 2 brain(s). Ask me anything now.');
assert.ok(I18n.t('ar', 'detectedLanguage', { language: 'عربي' }).includes('عربي'));
assert.strictEqual(I18n.t('en', 'noSuchKey'), 'noSuchKey', 'missing key visible, never blank');
assert.strictEqual(I18n.t('xx', 'welcomeTitle'), 'أهلاً، أنا نيمو', 'unknown lang -> Arabic');
assert.ok(I18n.t('de', 'pin').length > 0 && I18n.t('de', 'pin') !== 'pin');
pass('t() interpolation + fallback');

// Export/import carries appLanguage, validated
for (const lang of LANGS) {
  const data = Library.buildExport({ chats: [], memories: [], prompts: [], settings: { appLanguage: lang } });
  assert.strictEqual(data.settings.appLanguage, lang, `export keeps ${lang}`);
}
assert.strictEqual(
  Library.buildExport({ settings: { appLanguage: 'pt' } }).settings.appLanguage, 'ar',
  'export validates appLanguage');
assert.strictEqual(Library.buildExport({ settings: {} }).settings.appLanguage, 'ar');
assert.strictEqual(Library.validateExport({ app: 'nemo-ai', version: 1 }), null);
assert.strictEqual(Library.validateExport(null).code, 'invalid');
assert.strictEqual(Library.validateExport({ app: 'x', version: 1 }).code, 'not-export');
assert.strictEqual(Library.validateExport({ app: 'nemo-ai', version: 9 }).code, 'bad-version');
assert.strictEqual(
  Library.validateExport({ app: 'nemo-ai', version: 1, chats: 'x' }).code, 'bad-section');
pass('export/import appLanguage + coded validation');

// Wiring: static data-i18n coverage + dynamic t() + mirroring
const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'styles.css'), 'utf8');
assert.ok(html.includes('src="i18n.js"'), 'i18n.js loaded');
assert.ok(html.indexOf('src="i18n.js"') < html.indexOf('src="app.js"'), 'i18n before app');
assert.ok(html.includes('id="appLanguage"'), 'app language selector present');
const htmlKeys = [...html.matchAll(/data-i18n(?:-html|-title|-aria|-placeholder|-alt)?="(\w+)"/g)]
  .map((m) => m[1]);
assert.ok(htmlKeys.length >= 60, `static coverage (${htmlKeys.length} attrs)`);
for (const key of htmlKeys) {
  assert.ok(enKeys.includes(key), `html key ${key} exists in dictionary`);
}
assert.ok(app.includes('applyAppLanguage(loadSettings().appLanguage)'), 'applied on load');
assert.ok(app.includes('document.documentElement.dir = I18n.dirFor(appLang)'), 'dir flips');
assert.ok(app.includes("s.appLanguage = I18n.normalizeAppLanguage(e.target.value)"),
  'setting persisted on change');
assert.ok(app.includes('applyAppLanguage(s.appLanguage)'), 'applies immediately');
/* Arabic literals may remain ONLY as: comments, the default-title
   sentinel (display-translated), and agent routing keywords
   (input matching, not UI). demoReply() has NO exemption: the
   no-brain demo answer is an i18n key in all 11 languages, keyed
   to the app language with English fallback. */
const appAudited = app
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/keywords: \[[^\]]*\]/g, 'keywords: []')
  .replace(/'محادثة جديدة'/g, "''");
assert.ok(!/[\u0600-\u06FF]/.test(appAudited),
  'no Arabic UI literals left in app.js (comments/sentinel/keywords only)');
assert.ok(html.includes('<span class="agents-label" data-i18n="agentsLabel">'),
  'agents-label span wired to agentsLabel');
assert.ok(html.includes('data-i18n="headerTagline"'), 'header tagline wired');
/* v0.5.1 (Ahmed): demoReply follows the REPLY (input) language,
   not the app UI language. */
assert.ok(app.includes("const text = rt('demoReply', null, lang);"), 'demoReply uses reply language');
assert.ok(app.includes("I18n.t('en', 'demoReply')"), 'demoReply English fallback');
for (const lang of LANGS) {
  assert.ok(I18n.t(lang, 'demoReply').length > 80, `${lang} demoReply translated`);
  assert.ok(I18n.t(lang, 'headerTagline').length > 3, `${lang} headerTagline translated`);
  assert.ok(I18n.t(lang, 'agentsLabel').length > 1, `${lang} agentsLabel translated`);
}
assert.notStrictEqual(I18n.t('fr', 'demoReply'), I18n.t('en', 'demoReply'));
assert.notStrictEqual(I18n.t('ja', 'demoReply'), I18n.t('en', 'demoReply'));
/* Full mirroring relies on logical properties + flex direction:
   no physical left/right positioning that would pin the mic,
   drawer, or messages to one side. */
assert.ok(!/(^|[;{]\s*)(left|right)\s*:/m.test(css), 'no physical left/right in CSS');
assert.ok(css.includes('inset-inline-end') && css.includes('border-inline-end'),
  'logical properties drive mirroring');
pass('wiring: data-i18n coverage, immediate apply, logical-CSS mirroring');

/* Settings redesign: 5 grouped cards, scrollable body, sticky save. */
assert.strictEqual((html.match(/data-settings-section=/g) || []).length, 5, 'five settings sections');
  assert.strictEqual((html.match(/data-settings-tab=/g) || []).length, 5, 'five settings tabs (v0.4.9)');
  assert.ok(app.includes('showSettingsSection'), 'settings tab switching wired');
  for (const key of ['listeningWriting', 'partialDownloading', 'visionNoModel', 'visionFailed', 'fallbackReason']) {
    assert.ok(I18n.t('ar', key) !== key && I18n.t('ko', key) !== key, `${key} translated`);
  }
for (const key of ['sectionBrains', 'sectionMicrophone', 'sectionGeneral', 'sectionData']) {
  assert.ok(html.includes(`data-i18n="${key}"`), `${key} header wired`);
  for (const lang of I18n.APP_LANGUAGES) assert.ok(I18n.t(lang, key).length > 1, `${lang} ${key}`);
}
assert.ok(html.includes('class="settings-scroll"'), 'scrollable settings body');
assert.ok(html.indexOf('settings-scroll') < html.indexOf('settings-footer'), 'footer after scroll body');
assert.ok(html.indexOf('id="saveSettings"') > html.indexOf('settings-footer'), 'save in sticky footer');
assert.ok(html.indexOf('id="headerMode"') > html.indexOf('sectionBrains'), 'mode inside Brains card');
assert.ok(css.includes('.settings-footer') && css.includes('position: sticky'), 'sticky save footer');
assert.ok(css.includes('.settings-scroll') && css.includes('overflow-y: auto'), 'settings scrolls');
pass('settings cards: grouped, scrollable, sticky save, mode in Brains');

console.log(`\n${n}/${n} i18n tests passed`);
