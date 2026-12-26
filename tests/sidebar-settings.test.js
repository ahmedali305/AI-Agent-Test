'use strict';
/* v0.7.8 (Ahmed): sidebar «محادثة جديدة» slightly narrower with a
   small settings gear beside it in the same row. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8').replace(/\r\n/g, '\n');
const css = fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8').replace(/\r\n/g, '\n');
const app = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8').replace(/\r\n/g, '\n');
let n = 0;
const ok = (cond, name) => { assert.ok(cond, name); n += 1; console.log(`ok ${n} - ${name}`); };

const row = html.match(/<span class="hamburger-new-row">([\s\S]*?)<\/span>\s*<button type="button" id="chatsToggle"/);
ok(!!row, 'new-chat row exists directly above the chats toggle');
ok(row[1].includes('id="newChatBtn"') && row[1].includes('id="sidebarSettingsBtn"'),
  'row holds both new-chat button and settings gear');
ok(row[1].indexOf('newChatBtn') < row[1].indexOf('sidebarSettingsBtn'),
  'gear sits beside (after) the new-chat button');
ok(/id="sidebarSettingsBtn"[^>]*data-i18n-title="settings"[^>]*data-i18n-aria="settings"/.test(row[1]),
  'gear tooltip/aria use the translated settings label');
ok(/\.hamburger-new-row\{display:flex;align-items:stretch;gap:8px/.test(css),
  'row is a flex row with a small gap');
ok(/\.hamburger-new-row \.hamburger-new\{flex:1 1 auto;width:auto/.test(css),
  'new-chat button flexes narrower instead of full width');
ok(/\.hamburger-settings\{flex:none;width:44px/.test(css),
  'gear is a small fixed square');
ok(app.includes("$('sidebarSettingsBtn').addEventListener('click'") &&
   app.includes("closeHamburgerMenu();\n  if ($('settings').classList.contains('hidden')) toggleSettingsPanel();"),
  'gear closes the sidebar and opens the real settings panel');
ok(!html.includes('id="settingsBtn"') && !app.includes("$('settingsBtn')"),
  'header settings gear removed; sidebar gear is the only one');
ok(html.includes('id="collapseBtn"') && html.includes('id="closeBtn"'),
  'minimize and close remain in the header');
console.log(`sidebar-settings: ${n} checks passed`);
