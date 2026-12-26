'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const AgentOS = require('../src/agent-os.js');
const Library = require('../src/library.js');
const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

assert.ok(['1.0.0','1.1.0','1.1.1','1.1.2','1.1.3','1.1.4'].includes(pkg.version), 'version is a known release');
assert.ok(pkg.dependencies['electron-updater'], 'electron-updater dependency');
assert.strictEqual(pkg.build.publish[0].provider, 'github');
assert.strictEqual(pkg.build.publish[0].owner, 'ahmedali305');
assert.strictEqual(pkg.build.publish[0].repo, 'AI-Agent-Test');
assert.ok(pkg.build.win.artifactName.includes('${version}'));
assert.strictEqual(pkg.build.win.signAndEditExecutable, false, 'unsigned installer is explicit');

const assets = [
  { name: 'Nemo-AI-Setup-1.0.0-x64.exe', url: 'https://github.com/ahmedali305/AI-Agent-Test/releases/download/v1.0.0/Nemo-AI-Setup-1.0.0-x64.exe', size: 10 },
  { name: 'Nemo-AI-1.0.0-arm64.dmg', url: 'https://github.com/ahmedali305/AI-Agent-Test/releases/download/v1.0.0/Nemo-AI-1.0.0-arm64.dmg', size: 10 },
  { name: 'Nemo-AI-1.0.0-x86_64.AppImage', url: 'https://github.com/ahmedali305/AI-Agent-Test/releases/download/v1.0.0/Nemo-AI-1.0.0-x86_64.AppImage', size: 10 },
  { name: 'latest.yml', url: 'https://github.com/ahmedali305/AI-Agent-Test/releases/download/v1.0.0/latest.yml', size: 1 },
];
assert.strictEqual(AgentOS.selectUpdateAsset(assets, 'win32', 'x64').name, assets[0].name);
assert.strictEqual(AgentOS.selectUpdateAsset(assets, 'darwin', 'arm64').name, assets[1].name);
assert.ok(AgentOS.selectUpdateAsset(assets, 'linux', 'x64').name.endsWith('.AppImage'));
assert.strictEqual(AgentOS.selectUpdateAsset(assets, 'win32', 'arm64'), null, 'refuse wrong-arch installer');
assert.strictEqual(AgentOS.selectUpdateAsset([{name:'Nemo-arm64.AppImage',url:'u'},{name:'Nemo-x86_64.AppImage',url:'u2'}], 'linux', 'x64').name, 'Nemo-x86_64.AppImage');

const secret = 'sk-12345678901234567890';
const bundle = AgentOS.syncBundle({
  chats: [{ id: 'c1', title: 'x', messages: [{ role: 'user', text: `key ${secret}` }] }],
  memories: [{ id: 'm1', text: 'private memory' }],
  settings: { brains: [{ name: 'Groq', apiKey: secret, baseUrl: 'https://user:pass@example.com', model: 'm' }] },
});
assert.deepStrictEqual(AgentOS.validateSyncBundle(bundle), { ok: true });
assert.ok(!JSON.stringify(bundle).includes(secret), 'sync bundle excludes typed and stored keys');
assert.ok(!JSON.stringify(bundle).includes('user:pass'), 'sync bundle excludes URL credentials');
assert.ok(bundle.privacy.includes('per-device-private'));

const exp = Library.buildExport({
  chats: [{ id: 'c1', messages: [{ text: secret }] }],
  memories: [], prompts: [],
  settings: { brains: [{ apiKey: secret, baseUrl: 'https://user:pass@example.com' }] },
});
assert.ok(!JSON.stringify(exp).includes(secret), 'export excludes keys');
assert.ok(!JSON.stringify(exp).includes('user:pass'), 'export excludes URL credentials');
for (const leaked of ['csk-123456789012345', 'xai-123456789012345', 'pplx-123456789012345', 'AKIAIOSFODNN7EXAMPLE', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signaturepart']) {
  const b = AgentOS.syncBundle({ chats: [{ id: 'x', messages: [{ text: leaked }] }] });
  const e = Library.buildExport({ chats: [{ id: 'x', messages: [{ text: leaked }] }], settings: {} });
  assert.ok(!JSON.stringify(b).includes(leaked), `sync redacts ${leaked.slice(0, 4)}`);
  assert.ok(!JSON.stringify(e).includes(leaked), `export redacts ${leaked.slice(0, 4)}`);
}
assert.ok(!JSON.stringify(Library.buildExport({ chats: [{ id: 'x', messages: [{ text: 'password is hunter2' }] }], settings: {} })).includes('hunter2'));

const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
for (const needle of ["ipcMain.handle('check-update'", "ipcMain.handle('download-update'", "ipcMain.handle('install-update'", "require('electron-updater')", 'releases/download/']) {
  assert.ok(main.includes(needle), `main update flow: ${needle}`);
}
const preload = fs.readFileSync(path.join(root, 'preload.js'), 'utf8');
assert.ok(preload.includes('downloadUpdate') && preload.includes('installUpdate') && preload.includes('onUpdateEvent'));

const pwa = fs.readFileSync(path.join(root, 'src/pwa/index.html'), 'utf8');
assert.ok(pwa.includes('per-device') || pwa.includes('كل جهاز'));
assert.ok(pwa.includes('beforeinstallprompt') && pwa.includes('stripSecrets'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'src/pwa/manifest.webmanifest'), 'utf8'));
assert.deepStrictEqual(manifest.icons.map((i) => i.sizes), ['192x192', '512x512']);
for (const icon of manifest.icons) assert.ok(fs.existsSync(path.join(root, 'src/pwa', icon.src)), icon.src);
const sw = fs.readFileSync(path.join(root, 'src/pwa/sw.js'), 'utf8');
assert.ok(/nemo-pwa-v1\.[01]\.0/.test(sw) && sw.includes('skipWaiting'));

const workflow = fs.readFileSync(path.join(root, '.github/workflows/build.yml'), 'utf8');
assert.ok(workflow.includes('contents: write'));
assert.ok(workflow.includes('gh release create') && workflow.includes('latest*.yml'));
assert.ok(workflow.includes('windows-latest') && workflow.includes('macos-latest') && workflow.includes('ubuntu-latest'));

const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
assert.ok(/Download Nemo AI v1\.\d+\.\d+/.test(readme))
assert.ok(readme.includes('Private memory for every device'));
assert.ok(readme.includes('unsigned'));
assert.ok(fs.existsSync(path.join(root, 'RELEASE_NOTES_v1.0.0.md')));
const checklist = fs.readFileSync(path.join(root, 'RELEASE_CHECKLIST.md'), 'utf8');
assert.ok(/trademark/i.test(checklist) && /unsigned/i.test(checklist) && /512/.test(checklist));

console.log('release-v100 ok');
