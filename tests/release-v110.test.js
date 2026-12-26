'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Safety = require('../src/safety-actions.js');
const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
assert.ok(['1.1.0','1.1.1','1.1.2','1.1.3','1.1.4'].includes(pkg.version));

const html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
for (const mod of ['task-engine.js', 'connectors.js', 'memory-v2.js', 'safety-actions.js', 'media-verify.js'])
  assert.ok(html.includes(mod), 'index loads ' + mod);
assert.ok(html.includes('data-settings-tab="connectors"'), 'connectors tab');
assert.ok(!html.includes('tab-icon" aria-hidden="true">🌐'), 'no emoji tab icons (tofu boxes)');
assert.ok(html.includes('<svg'), 'svg icons');

const css = fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8');
assert.ok(css.includes('grid-template-columns: repeat(3, minmax(0, 1fr))'), 'settings tabs equal columns');
assert.ok(css.includes('body.settings-open .composer'), 'composer hidden under settings');
assert.ok(css.includes('.plan-card'), 'plan card styles');

const app = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
for (const needle of ['TaskEngine.wantsPlan', 'TaskEngine.selfCheck', 'TaskEngine.failureReason',
  'Connectors.canUse', 'MemoryV2.rankCrossChat', 'MemoryV2.dedupeMemories',
  'renderConnectors', 'Connectors.parseRecallIntent'])
  assert.ok(app.includes(needle), 'app wiring: ' + needle);
assert.ok(!app.includes("updateFailed', { reason:"), 'no raw update error reasons');

const sw = fs.readFileSync(path.join(root, 'src/pwa/sw.js'), 'utf8');
assert.ok(sw.includes('nemo-pwa-v1.1.0'));
const notes = fs.readFileSync(path.join(root, 'RELEASE_NOTES_v1.1.0.md'), 'utf8');
for (const needle of ['Nemo-AI-Setup-1.1.0-x64.exe', 'unsigned', 'SmartScreen',
  'No live Gmail/WhatsApp', 'Own frontier model', 'git tag v1.1.0',
  'Paid code signing', 'Hosted accounts'])
  assert.ok(notes.includes(needle), 'release notes: ' + needle);
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
assert.ok(/Download Nemo AI v1\.\d+\.\d+/.test(readme));
assert.ok(/RELEASE_NOTES_v1\.\d+\.\d+\.md/.test(readme));

/* secret scan over shipped source (patterns only, values never printed) */
for (const f of ['src/app.js', 'src/task-engine.js', 'src/connectors.js',
  'src/memory-v2.js', 'src/safety-actions.js', 'src/media-verify.js', 'main.js']) {
  const scan = Safety.scanForSecrets(fs.readFileSync(path.join(root, f), 'utf8'));
  assert.ok(scan.clean, 'secret scan clean: ' + f + ' ' + scan.hits.join(','));
}

/* review round 1 blockers */
assert.ok(app.includes("settleActivePlan('failed'"), 'failure paths settle plan failed');
assert.ok(app.includes('planOutcome'), 'no-brain path tracked for plan');
assert.ok(!app.includes('while (ap.run.status'), 'finalize no longer force-checks all steps');
assert.ok(css.includes('.settings-scroll { padding-bottom: 36px'), 'settings scroll clearance');
assert.ok(css.includes('.settings-footer { position: static'), 'save footer never overlays content');
assert.ok(css.includes('.nemo-toast { top: 158px'), 'toast never covers latest reply');
assert.ok(app.includes("$('menuChatsList').classList.remove('hidden')"), 'sidebar list visible on open');
const i18nSrc = fs.readFileSync(path.join(root, 'src/i18n.js'), 'utf8');
assert.ok(i18nSrc.includes('اتمسحت المحادثات القديمة ({count}) — الحالية فضلت زي ما هي'), 'delete toast honest: old only, current kept');
assert.ok(app.includes("t('deletedAllChats', { count: saved.length })"), 'delete toast carries count');
const pwa = fs.readFileSync(path.join(root, 'src/pwa/index.html'), 'utf8');
assert.ok(!pwa.includes('امسح بيانات الجهاز ده'), 'pwa button no lone wrap word');
assert.ok(!pwa.includes('id="install" class="secondary" disabled'), 'pwa install not pale-dead');

console.log('release-v110 ok');
