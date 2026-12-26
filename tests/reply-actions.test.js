'use strict';
/* v0.7.6: clear labeled reply actions (Ahmed screenshot). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const I18n = require('../src/i18n.js');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8').replace(/\r\n/g, '\n');
const css = fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8').replace(/\r\n/g, '\n');
let n = 0;
const ok = (cond, name) => { assert.ok(cond, name); n += 1; console.log(`ok ${n} - ${name}`); };

assert.strictEqual(I18n.t('ar', 'replyCopy'), 'نسخ');
assert.strictEqual(I18n.t('ar', 'regenerate'), 'إعادة توليد');
assert.strictEqual(I18n.t('ar', 'replyShare'), 'مشاركة');
assert.strictEqual(I18n.t('ar', 'replyMore'), 'المزيد');
assert.strictEqual(I18n.t('en', 'replyCopy'), 'Copy');
assert.strictEqual(I18n.t('en', 'regenerate'), 'Regenerate');
assert.strictEqual(I18n.t('en', 'replyShare'), 'Share');
assert.strictEqual(I18n.t('en', 'replyMore'), 'More');
ok(true, 'Arabic and English visible labels are exact and clear');

for (const lang of I18n.APP_LANGUAGES) {
  for (const key of ['replyCopy', 'replyShare', 'replyMore', 'replyListen',
    'replyStop', 'shareReply', 'moreReply', 'downloadReply', 'selectReply',
    'deleteReply', 'confirmDeleteReply', 'deletedReply']) {
    assert.ok(I18n.t(lang, key).trim().length > 0, `${lang}.${key}`);
  }
}
ok(true, 'all 11 languages carry labels and tooltips');

for (const token of [
  "makeReplyAction('copy', rt('replyCopy', null, lang)",
  "makeReplyAction('regen', rt('regenerate', null, lang)",
  "makeReplyAction('share', rt('replyShare', null, lang)",
  "makeReplyAction('more', rt('replyMore', null, lang)",
  "btn.title = tooltip",
  "btn.setAttribute('aria-label', tooltip)",
  "labelEl.textContent = label",
  "navigator.share({ text })",
  "addMenuItem('listen', 'replyListen', 'speakReply'",
  "addMenuItem('download', 'downloadReply', 'downloadReply'",
  "addMenuItem('select', 'selectReply', 'selectReply'",
]) assert.ok(app.includes(token), token);
ok(true, 'copy/regenerate/share/more/delete are labeled and functional');

assert.ok(!app.includes("copyBtn.textContent = '📋'"), 'no mystery clipboard glyph');
assert.ok(!app.includes("btn.textContent = '↻'"), 'no mystery regenerate glyph');
assert.ok(app.includes("row.dir = Lang.dirFor(lang)"), 'actions follow reply direction');
assert.ok(css.includes('.reply-actions{flex-wrap:wrap'), 'actions wrap on small screens');
assert.ok(css.includes('.reply-action-btn{'), 'chic pill actions styled');
assert.ok(css.includes('.reply-more-menu{'), 'more menu styled');
ok(true, 'no icon-only mystery actions; RTL/LTR and wrapping covered');

assert.ok(app.includes('function convertWorkingBubbleToReply(div)'), 'working bubble converts to reply');
assert.ok(app.includes('convertWorkingBubbleToReply(bubble);\n    bubble.classList.remove'), 'streaming converts before text');
assert.ok(!css.includes('.working-bubble{position:fixed'), 'reply bubble is not fixed in header');
assert.ok(css.includes('.working-bubble{position:static'), 'working bubble stays in message list');
assert.ok(!app.includes('else bubble.textContent = text;'), 'status never overwrites reply');
assert.ok(app.includes("overlay.id = 'nemoWorkingOverlay'"), 'separate working overlay');
assert.ok(app.includes("laptop.className = 'working-laptop'"), 'Nemo laptop scene');
assert.ok(css.includes('.working-overlay{position:fixed;inset-inline:0;margin-inline:auto;top:70px'), 'indicator top center');
assert.ok(css.includes('.working-overlay.leaving{opacity:0'), 'indicator fades out');
assert.ok(css.includes('.working-overlay.leaving .working-mascot'), 'animation stops before fade');
assert.ok(app.includes("setTimeout(() => overlay.remove(), 340)"), 'indicator disappears after fade');
assert.ok(app.includes('pill.textContent = `\\u2066Nemo\\u2069 · ${text}`'), 'pill shows Nemo + real status');
ok(true, 'greeting in message list; animated laptop indicator top center fades out');

assert.ok(app.includes("menu.getBoundingClientRect().top < listTop + 8") && css.includes('.reply-more-menu.open-down'), 'more menu flips down, Share never clipped');
assert.ok(css.includes('border-radius:999px;padding:2px 10px'), 'status is a real pill');
console.log(`reply-actions.test.js: ${n} checks passed`);

assert.ok(css.includes('.working-scene{position:relative;width:52px;height:41px'), 'v0.7.7 compact scene');
assert.ok(css.includes('width:35px;height:35px;z-index:2'), 'v0.7.7 compact mascot');
assert.ok(css.includes('font-size:11.5px;font-weight:700'), 'v0.7.7 compact pill');

assert.ok(css.includes('#workPanelBtn{margin-inline-start:auto}'), 'panel icon far side, hamburger stays (ar left / en right)');
assert.ok(css.includes('.working-overlay{top:138px'), 'overlay below header, no Connected clipping');
assert.ok(css.includes('.msg.working-bubble{display:none}'), 'single working indicator');
