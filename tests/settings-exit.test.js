'use strict';
/* v0.7.9 (Ahmed): Settings exit (back/X/Esc -> chat) + working
   indicator topmost with no border/background box. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8');
const app = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
const i18n = fs.readFileSync(path.join(root, 'src/i18n.js'), 'utf8');
let n = 0;
const ok = (c, name) => { assert.ok(c, name); n += 1; console.log(`ok ${n} - ${name}`); };

const head = html.match(/<div class="settings-head">([\s\S]*?)<\/div>\s*<nav class="settings-tabs"/);
ok(!!head, 'settings head row sits above the settings tabs');
ok(head[1].includes('id="settingsBackBtn"') && head[1].includes('data-i18n="backToChat"'),
  'back button with translated label');
ok(head[1].includes('id="settingsCloseBtn"'), 'X close button in settings head');
ok((i18n.match(/backToChat/g) || []).length === 11, 'backToChat translated in all 11 languages');
ok(app.includes('function closeSettingsPanel()'), 'closeSettingsPanel exists');
ok(app.includes("$('settingsBackBtn').addEventListener('click', closeSettingsPanel)") &&
   app.includes("$('settingsCloseBtn').addEventListener('click', closeSettingsPanel)"),
  'back and X both close settings');
ok(/e\.key !== 'Escape'[\s\S]{0,200}closeSettingsPanel\(\)/.test(app),
  'Esc closes settings back to chat');
ok(app.includes("const input = $('input'); if (input) input.focus();"),
  'closing settings refocuses the composer');
ok(/\.working-overlay\{top:2px;[^}]*background:transparent;[^}]*border:none;[^}]*box-shadow:none\}/.test(css),
  'working overlay topmost, transparent, no border/box');
ok(/\.working-overlay \.working-pill\{background:transparent;border:none;/.test(css),
  'status text has no pill background/border');
ok(/\.working-overlay \.working-mascot\{border:none;/.test(css),
  'mascot has no border ring');
console.log(`settings-exit: ${n} checks passed`);
