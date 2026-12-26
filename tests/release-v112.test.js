'use strict';
/* v1.1.2: GitHub Actions CRLF regression. Source-string assertions must
   not depend on checkout line endings (Windows runners use CRLF). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const norm = (s) => s.replace(/\r\n/g, '\n');

assert.strictEqual(JSON.parse(read('package.json')).version, '1.1.2');
assert.ok(read('.gitattributes').includes('* text=auto eol=lf'),
  'gitattributes pins LF checkout on every OS');
// Simulate a Windows CRLF checkout of app.js and prove the exact
// delete-all assertion from chats.test.js holds after normalization.
const crlfApp = norm(read('src/app.js')).replace(/\n/g, '\r\n');
assert.ok(!crlfApp.includes('closeHamburgerMenu();\n  focusComposerSoon();'),
  'raw CRLF really breaks the old literal (reproduced)');
assert.ok(norm(crlfApp).includes('closeHamburgerMenu();\n  focusComposerSoon();'),
  'normalized CRLF passes delete-all closes sidebar + refocuses');
for (const f of ['tests/chats.test.js', 'tests/reply-actions.test.js',
  'tests/sidebar-settings.test.js', 'tests/work-panel.test.js']) {
  assert.ok(read(f).includes("replace(/\\r\\n/g, '\\n')"),
    `${f} normalizes CRLF before source assertions`);
}
assert.ok(fs.existsSync(path.join(root, 'RELEASE_NOTES_v1.1.2.md')),
  'release notes present');
console.log('release-v112: CRLF regression checks passed');

// CI resilience: all three OS builds must survive the v1.1.1 failures.
const workflow = read('.github/workflows/build.yml');
assert.ok(workflow.includes('ONNXRUNTIME_NODE_INSTALL: skip'),
  'skip optional CUDA download (CPU binaries are bundled)');
assert.ok(workflow.includes('for attempt in 1 2 3') && workflow.includes('npm ci'),
  'npm ci retries transient network failures');
assert.ok(workflow.includes('actions/cache@v4'), 'npm/electron cache enabled');
assert.ok(workflow.includes('onnxruntime CPU binaries'),
  'CI verifies runtime deps present before packaging');
// Signing env only when a certificate secret exists; empty CSC_LINK
// broke the macOS build (electron-builder treated "" as a cert path).
assert.ok(workflow.includes("HAS_CSC_LINK: ${{ secrets.CSC_LINK != '' }}"),
  'certificate presence promoted as boolean job env');
assert.ok(workflow.includes("if: env.HAS_CSC_LINK == 'true'"),
  'signed build gated on certificate secret');
assert.ok(workflow.includes("if: env.HAS_CSC_LINK != 'true'"),
  'unsigned build when no certificate');
assert.ok(!/^\s+if:.*secrets\./m.test(workflow),
  'secrets context never used in step if: (invalid workflow)');
assert.ok(workflow.includes("CSC_IDENTITY_AUTO_DISCOVERY: 'false'"),
  'unsigned build disables identity auto-discovery');
const unsignedBlock = workflow.split('Build installer (unsigned)')[1] || '';
assert.ok(!/^\s+CSC_LINK:/m.test(unsignedBlock.split('- uses:')[0]),
  'unsigned build never passes empty CSC_LINK');
console.log('release-v112: CI signing + npm resilience checks passed');
