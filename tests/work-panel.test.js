'use strict';
/* v0.7.3 side page: icon beside New Chat (not composer/mic),
   split column, auto-open paths, window widen/restore IPC. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
const html = read('src/index.html');
const css = read('src/styles.css');
const app = read('src/app.js');
const main = read('main.js');
const preload = read('preload.js');
const I18n = require('../src/i18n.js');
let n = 0;
const pass = (name) => { n += 1; console.log(`ok ${n} - ${name}`); };

// Icon sits in chats bar between New Chat and Chats toggle
const bar = html.slice(html.indexOf('chats-bar'), html.indexOf('panel-body'));
assert.ok(bar.indexOf('hamburgerBtn') < bar.indexOf('workPanelBtn'), 'hamburger beside panel icon');
assert.ok(bar.indexOf('newChatBtn') < bar.indexOf('chatsToggle'), 'new chat above chats in menu');
assert.ok(bar.includes('menuChatsList') && bar.includes('hamburger-arrow'), 'chats expand arrow');
assert.ok(html.includes('id="splitDivider"'), 'draggable split divider');
assert.ok(bar.includes('<rect x="3" y="4" width="18" height="16" rx="3"/>'), 'square panel icon');
assert.ok(!html.includes('terminalBtn'), 'no terminal button in composer beside mic');
pass('hamburger + panel icon, chats expand, split divider');

// Work panel is a panel-body column after chat column (inline-end side)
assert.ok(html.indexOf('chat-column') < html.indexOf('id="workPanel"'), 'side column after chat');
assert.ok(html.indexOf('id="workPanel"') < html.indexOf('</main>'), 'inside panel');
assert.ok(css.includes('width:var(--work-width'), 'split width variable');
assert.ok(app.includes('nemo_split_ratio') && app.includes('splitDivider'), 'divider drag persist');
assert.ok(/\[dir="rtl"\] \.work-toggle svg \{ transform:scaleX\(-1\)/.test(css), 'icon mirrors RTL');
pass('split-screen side column, RTL/LTR mirrored');

// Toggle + close + auto-open (preview/sim/file via previewContent, code run)
assert.ok(app.includes("$('workPanelBtn').addEventListener('click'"), 'click toggles');
assert.ok(app.includes("setWorkPanelOpen(false)"), 'close restores');
assert.ok(app.includes("createWorkTab('preview', name"), 'preview auto-opens as new tab');
assert.ok(app.includes("showWorkPanel('terminal', { newTab: true"), 'code run auto-opens new terminal tab');
assert.ok(app.includes('document.body.classList.toggle(\'work-open\''), 'body state');
pass('click, close, auto-open on preview and code run');

// Window widen/restore in main + preload bridge
assert.ok(preload.includes("setWorkPanel: (open, dir)"), 'preload bridge');
assert.ok(main.includes("ipcMain.handle('set-work-panel'"), 'main IPC');
assert.ok(main.includes('PANEL.width + WORK_WIDTH'), 'widens by work width');
assert.ok(main.includes("dir === 'rtl'"), 'RTL expands left, LTR right');
assert.ok(main.includes('b.width - WORK_WIDTH'), 'split resize saves chat width only');
pass('window widens on open, exact chat width restored on close');

for (const lang of I18n.APP_LANGUAGES) {
  assert.ok(I18n.t(lang, 'workPanel').length > 2, `${lang} workPanel label`);
}
pass('work panel label in all 11 languages');
// Paperclip menu: type choice then filtered picker, Esc closes
for (const t of ['file', 'image', 'video', 'audio']) {
  assert.ok(html.includes(`data-attach-type="${t}"`), `${t} menu item`);
}
assert.ok(app.includes("image: 'image/*'") && app.includes("video: 'video/*'")
  && app.includes("audio: 'audio/*'") && app.includes("file: '*/*'"), 'accept filters');
assert.ok(app.includes("e.key === 'Escape'"), 'Esc closes menu');
for (const lang of I18n.APP_LANGUAGES) {
  for (const k of ['attachFile', 'attachImage', 'attachVideo', 'attachAudio']) {
    assert.ok(I18n.t(lang, k).length > 1, `${lang}.${k}`);
  }
}
pass('paperclip menu types, filters, Esc, i18n');
assert.ok(app.includes('if (open && typeof workPanelOpen'), 'chats drawer closes work panel');
assert.ok(main.includes('width: PANEL.width + (workOpen ? WORK_WIDTH : 0), height: PANEL.height };\n  collapsed'), 'collapse anchor includes work width');
assert.ok(main.includes('b.width - WORK_WIDTH'), 'resize while split saves chat width + height');
pass('drawer/work exclusivity, collapse anchor, split resize');
assert.ok(html.includes('id="workTabs"') && html.includes('id="newWorkTab"'), 'chrome tab bar + button');
assert.ok(html.includes('data-new-tab="terminal"') && html.includes('data-new-tab="preview"'), '+ menu terminal/browser');
assert.ok(app.includes('function createWorkTab') && app.includes('function closeWorkTab')
  && app.includes('function activateWorkTab'), 'tab create/close/activate');
assert.ok(app.includes('draggable = true') && app.includes("addEventListener('drop'"), 'drag reorder');
assert.ok(app.includes('chrome-tab') && css.includes('.chrome-tab.active'), 'active tab state');
for (const lang of I18n.APP_LANGUAGES) {
  assert.ok(I18n.t(lang, 'newTerminal').length > 2 && I18n.t(lang, 'newBrowser').length > 2, `${lang} new tab labels`);
}
pass('chrome-like tabs: new/close/reorder/active/+ menu');
assert.ok(css.includes('.chrome-tab { flex:1 1 0; min-width:0;'), 'tabs shrink like Chrome');
assert.ok(html.includes('id="previewUrl"'), 'browser tab has URL bar');
assert.ok(app.includes('navigateBrowserTab(tab, opts.url)'), 'browser tab navigates via webview');
pass('tab shrink + real browser URL bar');
assert.ok(!app.includes('Type a URL above and press Enter</p>'), 'browser placeholder plain text');
assert.ok(app.includes('Math.max(...nums) + 1'), 'terminal numbering by max suffix');
assert.ok(app.includes("e.key === 'Delete'"), 'keyboard tab close');
pass('browser placeholder, numbering, keyboard close');
console.log(`work-panel: ${n} checks passed`);
