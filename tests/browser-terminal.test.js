'use strict';
/* v0.7.4: real webview browser, full terminal, delete-all chats. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = read('src/index.html'); const css = read('src/styles.css');
const app = read('src/app.js'); const main = read('main.js'); const preload = read('preload.js');
const I18n = require('../src/i18n.js'); const Chats = require('../src/chats.js');
let n = 0; const pass = (name) => { n += 1; console.log(`ok ${n} - ${name}`); };

// Webview, not iframe, for browser tabs
assert.ok(main.includes('webviewTag: true'), 'webviewTag enabled');
assert.ok(main.includes("document.createElement('webview')") === false, 'webview created in renderer');
assert.ok(app.includes("document.createElement('webview')"), 'renderer creates webview');
assert.ok(app.includes("setAttribute('partition', 'persist:nemo-browser')"), 'persistent partition');
assert.ok(!app.includes('frame.src = opts.url'), 'no iframe navigation for browser tabs');
assert.ok(main.includes('realChromeUA') && main.includes('Chrome/${chrome}'), 'real Chrome UA');
assert.ok(!/Chrome\/${chrome} Safari[^`]*Electron/.test(main), 'UA template has no Electron token');
pass('webview guests with real Chrome UA, iframe path gone');

// Guest hardening + new-window -> new tab
assert.ok(main.includes('will-attach-webview'), 'attach hardening');
assert.ok(main.includes('delete webPreferences.preload'), 'no preload in guest');
assert.ok(main.includes('nodeIntegration = false'), 'no node in guest');
assert.ok(main.includes('setWindowOpenHandler') && main.includes("send('browser-new-tab'"), 'window.open -> new tab');
assert.ok(preload.includes('onBrowserNewTab'), 'preload bridge');
assert.ok(app.includes("addEventListener('new-window'"), 'renderer new-window');
pass('guest hardening + new-tab links');

// Browser chrome: nav, address, bookmarks, error page i18n
for (const id of ['browserBack','browserForward','browserReload','browserExternal','browserStar','bookmarksBar','browserError','browserRetry','browserErrorExternal']) {
  assert.ok(html.includes(`id="${id}"`), id);
}
assert.ok(app.includes('canGoBack()') && app.includes('goBack()') && app.includes('goForward()') && app.includes('.reload()'), 'nav controls');
assert.ok(app.includes("addEventListener('did-fail-load'"), 'fail-load error page');
assert.ok(app.includes('nemo_bookmarks'), 'bookmarks persisted');
assert.ok(css.includes('.address-wrap') && css.includes('.bookmark-chip'), 'chrome polish css');
for (const lang of I18n.APP_LANGUAGES) {
  for (const k of ['browserBack','browserForward','browserReload','browserOpenExternal','browserErrorTitle','browserErrorBody','browserRetry','deleteAllChats','deleteAllConfirm','deletedAllChats']) {
    assert.ok(I18n.t(lang, k).length > 1, `${lang}.${k}`);
  }
}
pass('browser chrome + localized error/bookmarks');

// Full terminal main sessions
for (const ch of ['terminal-shells','terminal-start','terminal-input','terminal-interrupt','terminal-resize','terminal-kill']) {
  assert.ok(main.includes(`ipcMain.handle('${ch}'`), ch);
  assert.ok(preload.includes(ch.replace(/-([a-z])/g, (_, c) => c.toUpperCase()).replace('terminal','terminal')) || preload.includes(ch), `preload ${ch}`);
}
for (const shell of ['powershell','pwsh','cmd','gitbash','wsl','bash']) {
  assert.ok(main.includes(`'${shell}'`), `shell ${shell}`);
}
assert.ok(main.includes('isDestructiveCommand') && main.includes('DESTRUCTIVE_RE'), 'destructive gate');
assert.ok(main.includes('__NEMO_CWD__'), 'cwd marker');
assert.ok(main.includes("TERM: 'xterm-256color'"), 'ansi env');
pass('terminal sessions, shells, destructive approval, cwd');

// Terminal renderer
assert.ok(app.includes('ansiToHtml'), 'ANSI renderer');
assert.ok(app.includes("e.key === 'ArrowUp'") && app.includes("e.key === 'ArrowDown'"), 'history arrows');
assert.ok(app.includes('terminalInterrupt'), 'Ctrl+C interrupt');
assert.ok(app.includes('populateShellSelector'), 'shell selector populated');
assert.ok(html.includes('id="terminalCwd"') && html.includes('id="terminalClear"'), 'cwd + clear');
assert.ok(css.includes('#terminalOutput'), 'terminal styling');
pass('terminal UI: ANSI/history/Ctrl+C/clear/cwd');

// Delete-all chats incl pinned -> fresh chat
const state = { chats: [
  { id: 'a', pinned: true, messages: [{ text: 'x' }] },
  { id: 'b', pinned: false, messages: [{ text: 'y' }] },
  { id: 'c', pinned: false, messages: [] },
], activeId: 'a' };
const result = Chats.deleteAllChats(state);
assert.strictEqual(result.deleted, 2); assert.strictEqual(result.pinned, 1);
assert.strictEqual(state.chats.length, 1);
assert.strictEqual(state.chats[0].messages.length, 0);
assert.strictEqual(state.activeId, state.chats[0].id);
assert.ok(html.includes('id="deleteAllChatsBtn"') && html.includes('🗑'), 'trash button');
assert.ok(app.includes("t('deleteAllConfirm'"), 'confirm dialog i18n');
assert.ok(app.includes('c.id !== activeChat.id'), 'delete old chats only, current kept');
pass('delete-all incl pinned, fresh chat after');

// Run-code intent regression: «رن انت الكود» executes, never refuses
const Experts = require('../src/experts.js');
assert.ok(Experts.wantsRun('رن انت الكود'), 'exact phrase');
assert.ok(Experts.wantsRun('رن الكود') && Experts.wantsRun('run the code'), 'run variants');
assert.ok(!Experts.wantsRun('اشرح الكود'), 'explain is not run');
assert.ok(app.includes('handleRunCodeIntent') && app.includes('executeCodeBlock'), 'run handler');
assert.ok(app.includes('renderRichText') && css.includes('pre.code-block'), 'LTR code blocks');
const identity = read('src/identity.js');
assert.ok(identity.includes('NEVER refuse code execution'), 'prompt never refuses');
assert.ok(!identity.includes('you cannot execute commands'), 'stale limit removed');
pass('run-code intent + LTR code + prompt');

// Project builder + cyber lab + unlimited helpers + name garble
const Projects = require('../src/projects.js');
assert.strictEqual(Projects.parseProjectIntent('ابني لي لعبة ثعبان').stack, 'game');
assert.strictEqual(Projects.parseProjectIntent('ابني تطبيق React').stack, 'react');
assert.strictEqual(Projects.parseProjectIntent('اعمل مشروع Angular').stack, 'angular');
assert.strictEqual(Projects.parseProjectIntent('ابني موقع باك اند وفرونت اند').stack, 'fullstack');
assert.strictEqual(Projects.parseProjectIntent('ارسم صورة كلب'), null);
for (const stack of ['game','react','angular','node','fullstack','static']) {
  const tpl = Projects.templateFiles({ stack, kind: 'app', topic: 'test', name: 'Test' });
  assert.ok(tpl.files.length >= 3 && tpl.preview, stack + ' template');
}
assert.ok(main.includes("ipcMain.handle('project-write'"), 'scaffold IPC');
assert.ok(main.includes("ipcMain.handle('project-approve-run'"), 'run approval');
assert.ok(app.includes('handleProjectBuild') && app.includes('zipStore'), 'preview+zip');
assert.strictEqual(Experts.parseCyberLabIntent('افحص localhost:3000').local, true);
assert.strictEqual(Experts.parseCyberLabIntent('scan example.com').local, false);
assert.ok(Experts.planHelpers('ml nlp cyber frontend backend python javascript math physics law').length > 5, 'helpers uncapped');
const Identity = require('../src/identity.js');
assert.ok(Identity.detectGarble('أنا نيومي مساعدك').garbled, 'nomi garble');
assert.ok(!Identity.detectGarble('أنا نيمو مساعدك').garbled, 'nemo clean');
pass('project builder, cyber lab, unlimited helpers, name guard');

// v0.7.4 independent-review regressions
assert.strictEqual(Projects.parseProjectIntent('اعمل صورة لعبة كلب'), null, 'image not project');
assert.strictEqual(Projects.parseProjectIntent('اعمل فيديو عن موقع'), null, 'video not project');
assert.strictEqual(Projects.parseProjectIntent('صمم صفحة هبوط لعيادة').stack, 'static', 'landing');
assert.strictEqual(Projects.parseProjectIntent('اعمل سيرفر node').stack, 'node', 'node server');
assert.strictEqual(Projects.parseProjectIntent('اعمل برنامج بايثون').stack, 'python', 'python program');
assert.strictEqual(Projects.parseProjectIntent('اعمل لي لعبة ثعبان').topic, 'لعبة ثعبان', 'topic clean');
assert.ok(Experts.wantsRun('رن انت الكود ده بسرعة') && Experts.wantsRun('نفذ الكود اللي فوق'), 'run variants 2');
assert.strictEqual(Experts.parseCyberLabIntent('scan http://example.com/$(id)').target, 'http://example.com', 'cyber injection stripped');
assert.strictEqual(Experts.parseCyberLabIntent('افحص http://example.com;id').target, '', 'cyber metachar rejected');
assert.strictEqual(Experts.parseCyberLabIntent('افحص 192.168.1.1').loopback, false, 'LAN needs confirm');
assert.ok(app.includes('!Intent.isHowToChat(text) ? Experts.parseCyberLabIntent'), 'cyber how-to guard');
assert.ok(app.includes("normalizeBrowserUrl") && app.includes('127\\.0\\.0\\.1'), 'localhost normalize');
assert.ok(main.includes("'-i'") && main.includes('PROMPT_COMMAND'), 'interactive shell + cwd hook');
assert.ok(!main.includes('cwdMarkerCommand(session.shell)'), 'no marker appended to typed lines');
assert.ok(main.includes("process.kill(-session.child.pid, 'SIGINT')"), 'group Ctrl+C');
assert.ok(main.includes('taskkill') && main.includes('chcp 65001'), 'windows interrupt/utf8');
assert.ok(app.includes('npm.cmd'), 'windows npm.cmd project run');
assert.ok(Identity.detectGarble('اسمي نيومى').garbled, 'name variant');
assert.strictEqual(Identity.sanitizeName('أنا نيومي'), 'أنا نيمو', 'name floor');
pass('review regressions: hijack/injection/terminal/windows/name');

// v0.7.6 browser start page: never white about:blank
for (const id of ['browserStart','browserStartSearch','browserStartInput']) {
  assert.ok(html.includes(`id="${id}"`), id);
}
for (const url of ['https://www.google.com/','https://www.youtube.com/','https://www.facebook.com/','https://github.com/']) {
  assert.ok(html.includes(`data-browser-shortcut="${url}"`), url);
}
assert.ok(app.includes("const isStartPage = !url || url === 'about:blank'"), 'blank shows start page');
assert.ok(app.includes("start.classList.toggle('hidden', !isStartPage"), 'start visibility');
assert.ok(app.includes("navigateBrowserTab(activeWorkTab(), $('browserStartInput').value)"), 'start search navigates');
assert.ok(app.includes('btn.dataset.browserShortcut'), 'shortcuts navigate');
assert.ok(app.includes("'https://www.google.com/search?q=' + encodeURIComponent(raw)"), 'address words search Google');
assert.ok(css.includes('.browser-start{') && css.includes('.browser-shortcuts{'), 'start page styled');
for (const lang of I18n.APP_LANGUAGES) {
  for (const k of ['browserStartTitle','browserSearchPlaceholder','browserAddressPlaceholder']) {
    assert.ok(I18n.t(lang, k).length > 3, `${lang}.${k}`);
  }
}
pass('browser start page + shortcuts + address search');
assert.ok(app.includes('appendLinkifiedText') && app.includes("a.className = 'chat-link'"), 'chat links linkified');
assert.ok(app.includes('openBrowserTab(url); // exact link, never the start page'), 'chat link exact URL');
assert.ok(app.includes('openBrowserTab(src.url)') && app.includes('openBrowserTab(item.sourceUrl)'), 'source chips internal');
assert.strictEqual((app.match(/desktop\.openExternal/g) || []).length, 3, 'external only: browser button + release page (OAuth via main callback)');
assert.ok(css.includes('.chat-link{'), 'chat link styled');
pass('chat/source links open exact URL in browser tab');

console.log(`browser-terminal: ${n} checks passed`);
