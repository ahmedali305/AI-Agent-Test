'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const OAuth = require('../src/oauth-connectors.js');
const { createSyncServer } = require('../server/sync-server.js');

(async () => {
  const verifier = OAuth.randomVerifier();
  const challenge = await OAuth.pkceChallenge(verifier);
  assert.ok(challenge.length >= 40 && !challenge.includes('='));
  const built = OAuth.buildAuthUrl('google', { clientId: 'test-client', challenge, state: 's1' });
  assert.ok(built.ok && built.url.startsWith('https://accounts.google.com/'));
  assert.ok(built.url.includes('code_challenge_method=S256'));
  assert.ok(built.url.includes('gmail.readonly'));
  assert.strictEqual(OAuth.buildAuthUrl('google', { challenge }).code, 'missing-client-id');
  const tok = OAuth.tokenRequest('github', { clientId: 'c', code: 'x', verifier });
  assert.ok(tok.ok && tok.body.includes('code_verifier='));

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nemo-sync-'));
  const server = createSyncServer({ dataDir: dir });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const reg = await (await fetch(base + '/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'ahmed', password: 'long-password' }),
    })).json();
    assert.ok(reg.ok && reg.token);
    const put = await (await fetch(base + '/sync', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + reg.token },
      body: JSON.stringify({ bundle: { app: 'nemo-ai', memories: ['x'] } }),
    })).json();
    assert.ok(put.ok);
    const got = await (await fetch(base + '/sync', {
      headers: { Authorization: 'Bearer ' + reg.token },
    })).json();
    assert.deepStrictEqual(got.bundle.memories, ['x']);
    const noAuth = await fetch(base + '/sync');
    assert.strictEqual(noAuth.status, 401);
    const secretPut = await fetch(base + '/sync', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + reg.token },
      body: JSON.stringify({ bundle: { app: 'nemo-ai', apiKey: 'nope' } }),
    });
    assert.strictEqual(secretPut.status, 400);
    console.log('oauth-sync: all assertions passed');
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e); process.exit(1); });
