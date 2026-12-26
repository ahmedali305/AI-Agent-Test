'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Voice = require('../src/voice.js');
const LocalWhisper = require('../src/local-whisper.js');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// 1) Custom dropdowns: dark visible options, hover, selected blue.
const css = read('src/styles.css');
assert.match(css, /\.nemo-select-option\{[^}]*color:#f2f3f8/);
assert.match(css, /\.nemo-select-option:hover[^{]*\{[^}]*background:#3a3f63[^}]*color:#ffffff/);
assert.match(css, /\.nemo-select-option\.selected\{background:#2563eb;color:#ffffff/);
assert.match(css, /\.nemo-select-popup\{[^}]*background:#1b1e2e[^}]*color:#f2f3f8/);
const cs = read('src/custom-select.js');
assert.match(cs, /querySelectorAll\('select/);
assert.match(cs, /dispatchEvent\(new Event\('change'/);
assert.match(read('src/index.html'), /custom-select\.js/);

// 2) Mic speed: 0.9s first draft, 0.7s updates, base draft model,
// VAD trim + rolling window, warm on hover/launch.
assert.strictEqual(Voice.PARTIAL_MIN_AUDIO_MS, 900);
assert.strictEqual(Voice.PARTIAL_MIN_NEW_MS, 700);
assert.strictEqual(LocalWhisper.modelForQuality('partial').id, 'Xenova/whisper-base');
assert.strictEqual(LocalWhisper.buildTranscribeOptions('ar', 'Xenova/whisper-base', { partial: true }).chunk_length_s, 15);
const silenceThenSpeech = new Float32Array(16000 * 2);
silenceThenSpeech.fill(0.2, 16000);
const trimmed = Voice.trimLeadingSilence(silenceThenSpeech, 16000);
assert.ok(trimmed.length < 16000 * 1.3 && trimmed.length > 16000, 'leading silence trimmed with preroll');
assert.strictEqual(Voice.partialWindow(new Float32Array(16000 * 30), 16000, 15).length, 16000 * 15);
assert.ok(Voice.rmsLevel(new Float32Array([0.1, -0.1])) > 0.09);
const app = read('src/app.js');
assert.match(app, /pointerenter.*warmMicModels|warmMicModels.*pointerenter/s);
assert.match(app, /setInterval\(updateStatus, 100\)/);
assert.match(read('main.js'), /whisperReady\.has\('partial'\)/);

// 3) Avatar absolute drag: grab offset from OS cursor, no resize
// during move, clamp, click threshold preserved.
const main = read('main.js');
assert.match(main, /getCursorScreenPoint\(\)/);
assert.match(main, /grabDX = Math\.min\(Math\.max\(rawDX/);
assert.match(main, /c\.x - orbDrag\.grabDX/);
const moveBlock = main.slice(main.indexOf("ipcMain.on('window-drag-move'"), main.indexOf("ipcMain.handle('window-drag-end'"));
assert.ok(!moveBlock.includes('setSize'), 'no resize during drag move');
assert.match(app, /Math\.hypot\(\(e\.screenX \|\| e\.clientX\) - startX/);
assert.match(app, /dragStart\(\{ grabDX, grabDY \}\)/);
assert.match(read('preload.js'), /dragMove/);

console.log('v111-fixes: all assertions passed');
