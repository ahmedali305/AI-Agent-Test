'use strict';
/* v0.8.0 CRITICAL regression (Ahmed video): after deleting old
   chats the composer refused all typing, and New Chat too.
   Root cause: window.confirm native modal steals keyboard focus
   from the frameless transparent always-on-top window on Windows.
   Fix: in-app confirm modal, no window.confirm anywhere, hard
   composer refocus + main-process window/webContents refocus. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8');
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const preload = fs.readFileSync(path.join(root, 'preload.js'), 'utf8');
const i18n = fs.readFileSync(path.join(root, 'src/i18n.js'), 'utf8');
let n = 0;
const ok = (c, name) => { assert.ok(c, name); n += 1; console.log(`ok ${n} - ${name}`); };

const codeOnly = app.replace(/\/\*[\s\S]*?\*\//g, '');
ok(!/window\.confirm\s*\(/.test(codeOnly), 'no window.confirm call anywhere in app.js');
ok(!/window\.alert\s*\(/.test(codeOnly), 'no window.alert call anywhere in app.js');
ok(app.includes('function nemoConfirm('), 'in-app nemoConfirm modal exists');
ok(app.includes("backdrop.remove()"), 'confirm backdrop removed from DOM on close (never blocks composer)');
ok((app.match(/nemoConfirm\(/g) || []).length >= 5, 'all former confirm sites use nemoConfirm');
ok(app.includes('async function deleteAllSavedChats()'), 'delete-all is async with in-app confirm');
ok(/deleteAllConfirm[\s\S]{0,160}ensureComposerFocusable\(\)/.test(app),
  'cancelling delete-all refocuses composer');
ok(app.includes('function ensureComposerFocusable(opts = {})'), 'ensureComposerFocusable exists');
ok(app.includes("querySelectorAll('.ctx-menu')") && app.includes('activeNemoConfirmFinish(false)'),
  'focus guarantee clears menus and cancels live confirm via resolver');
ok(app.includes('inputEl.readOnly = false') && app.includes('inputEl.disabled = false'),
  'composer re-enabled and un-readonly');
ok(app.includes('window.desktop.focusWindow'), 'renderer asks main to refocus OS window');
ok(/\[60, 200, 450\]/.test(app), 'focus retries until composer is activeElement');
ok(app.includes("$('composer').addEventListener('pointerdown'"),
  'clicking composer always focuses it (safety net)');
ok(preload.includes("focusWindow: () => ipcRenderer.invoke('focus-window')"),
  'preload exposes focusWindow');
ok(main.includes("ipcMain.handle('focus-window'"), 'main handles focus-window IPC');
ok(main.includes('win.webContents.focus()') && main.includes('win.focus()'),
  'main refocuses window and webContents');
ok((main.match(/refocusWindow\(\);/g) || []).length >= 5,
  'refocus after every native dialog in main');
ok(css.includes('.nemo-confirm-backdrop{position:fixed;inset:0;z-index:12000'),
  'confirm backdrop styled, top layer only while open');
for (const key of ['confirmYes', 'confirmCancel', 'confirmOk']) {
  ok((i18n.match(new RegExp(key + ':', 'g')) || []).length === 11,
    key + ' translated in all 11 languages');
}
console.log(`composer-after-delete: ${n} checks passed`);
// --- review round 1 blockers ---
ok(app.includes("e.key === 'Enter' && document.activeElement === yesBtn"),
  'Enter confirms only when Yes itself is focused');
ok(!app.includes('activeElement !== cancelBtn'), 'no Enter-anywhere destructive default');
ok(app.includes('stopImmediatePropagation'), 'Esc/Tab/Enter isolated from other handlers');
ok(app.includes("e.key === 'Tab'"), 'focus trap cycles modal buttons');
ok(app.includes('activeNemoConfirmFinish'), 'single-instance confirm, prior resolves false');
ok(!app.includes("querySelectorAll('.nemo-confirm-backdrop"),
  'nothing removes a live confirm backdrop directly');
ok(app.includes('first.focus()'), 'safe default focus is synchronous');
ok((app.match(/ensureComposerFocusable\(\{ closeMenus: false \}\)/g) || []).length >= 3,
  'delete-reply yes / cyber cancel / composer click refocus without closing menus');
ok(app.includes("const cmBtn = $('clearMemories'); if (cmBtn) cmBtn.focus();"),
  'clear-memories returns focus to settings control both ways');
ok(app.includes("el.addEventListener('cancel'"), 'file picker cancel refocuses composer');
console.log(`composer-after-delete total: ${n} checks passed`);
