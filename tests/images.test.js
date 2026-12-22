'use strict';
/* v0.4.8 image upload/download helpers + wiring. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Images = require('../src/images.js');

let n = 0;
function pass(name) { n += 1; console.log(`ok ${n} - ${name}`); }

// Validation: type, size, empty
assert.strictEqual(Images.validateImageFile({ type: 'image/png', size: 1000 }).ok, true);
assert.strictEqual(Images.validateImageFile({ type: 'image/jpeg', size: 5 * 1048576 }).ok, true);
const notImage = Images.validateImageFile({ type: 'application/pdf', size: 1000 });
assert.strictEqual(notImage.ok, false);
assert.strictEqual(notImage.code, 'not-image');
assert.ok(/مش صورة/.test(notImage.message), 'Arabic non-image message');
const big = Images.validateImageFile({ type: 'image/png', size: 11 * 1048576 });
assert.strictEqual(big.code, 'too-large');
assert.ok(/10MB/.test(big.message));
assert.strictEqual(Images.validateImageFile({ type: 'image/png', size: 0 }).code, 'empty');
assert.strictEqual(Images.validateImageFile(null).ok, false);
assert.strictEqual(Images.validateImageFile({ type: 'IMAGE/WEBP; charset=binary', size: 10 }).ok, true,
  'mime normalized (case + parameters)');
pass('image validation: type/size/empty with Arabic messages');

// Mime -> extension + download filename
assert.strictEqual(Images.extensionForImageMime('image/png'), 'png');
assert.strictEqual(Images.extensionForImageMime('image/jpeg'), 'jpg');
assert.strictEqual(Images.extensionForImageMime('image/webp'), 'webp');
assert.strictEqual(Images.extensionForImageMime('image/unknown-thing'), 'png');
const when = new Date(2026, 11, 22, 4, 29, 5);
assert.strictEqual(Images.downloadFilename('image/jpeg', when),
  'nemo-image-20261222-042905.jpg');
assert.strictEqual(Images.downloadFilename('image/png', when),
  'nemo-image-20261222-042905.png');
pass('download filename carries timestamp + mime-true extension');

// Data URL mime detection
assert.strictEqual(Images.dataUrlMime('data:image/jpeg;base64,/9j/abc'), 'image/jpeg');
assert.strictEqual(Images.isImageDataUrl('data:image/png;base64,iVBOR'), true);
assert.strictEqual(Images.isImageDataUrl('data:text/html;base64,PHNjcmlwdD4='), false);
assert.strictEqual(Images.isImageDataUrl('https://example.com/x.png'), false);
assert.strictEqual(Images.isImageDataUrl(''), false);
pass('data-url mime detection rejects non-images');

// Wiring: upload paths + download buttons + main-process save
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const preload = fs.readFileSync(path.join(root, 'preload.js'), 'utf8');
assert.ok(html.includes('src="images.js"'), 'images.js loaded before app');
assert.ok(html.indexOf('images.js') < html.indexOf('app.js'), 'script order');
assert.ok(app.includes("addEventListener('drop'"), 'drag-and-drop upload');
assert.ok(app.includes("addEventListener('paste'"), 'clipboard paste upload');
assert.ok(app.includes('makeImageDownloadButton(imageDataUrl)'), 'chat image download button');
assert.ok(app.includes("$('downloadPreviewImage')"), 'preview download button');
assert.ok(app.includes('Images.validateImageFile'), 'upload validated');
assert.ok(main.includes("ipcMain.handle('save-image'"), 'main save dialog handler');
assert.ok(main.includes('showSaveDialog'), 'native save dialog');
assert.ok(preload.includes('saveImage'), 'preload bridge');
assert.ok(html.includes('id="micPauseBtn"') && html.includes('id="micCancelBtn"'),
  'recording pause + X cancel controls in status bar');
assert.ok(app.includes('toggleMicPause'), 'pause/resume wired');
assert.ok(app.includes('partial: true'), 'partials requested from main');
assert.ok(main.includes('partial-downloading'), 'missing fast model downloads in background, never silent');
assert.ok(main.includes('ELECTRON_RUN_AS_NODE'), 'whisper runs in child process (v0.4.9)');
assert.ok(app.includes('visionBrains') || app.includes('buildVisionQueue'), 'vision routing wired');
pass('wiring: drop/paste/download/pause/cancel/partial all connected');

console.log(`\n${n}/${n} images tests passed`);
