'use strict';
/* Optional self-hostable Nemo sync/accounts backend (v1.1.1).
   Zero dependencies. Run: node server/sync-server.js
   Env: PORT (default 8787), NEMO_SYNC_DIR (default ./sync-data).
   Accounts: scrypt-hashed passwords, bearer tokens (hashed at
   rest). Each user stores ONE key-free sync bundle; users cannot
   read each other's data. This is an OPTION Ahmed can self-host —
   Nemo works fully without it, per-device private by default.
   Put it behind HTTPS (reverse proxy) before real use. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function createSyncServer({ dataDir } = {}) {
  const dir = dataDir || process.env.NEMO_SYNC_DIR
    || path.join(__dirname, 'sync-data');
  fs.mkdirSync(dir, { recursive: true });
  const usersFile = path.join(dir, 'users.json');
  let users = {};
  try { users = JSON.parse(fs.readFileSync(usersFile, 'utf8')); } catch (_) {}
  const saveUsers = () => fs.writeFileSync(usersFile, JSON.stringify(users, null, 2));
  const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
  function hashPassword(password, salt) {
    return crypto.scryptSync(String(password), salt, 64).toString('hex');
  }
  function userForToken(token) {
    if (!token) return null;
    const th = hash(token);
    return Object.keys(users).find((name) => {
      const stored = users[name].tokenHash || '';
      return stored.length === th.length
        && crypto.timingSafeEqual(Buffer.from(stored), Buffer.from(th));
    }) || null;
  }
  function send(res, status, body) {
    const data = JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(data);
  }
  function readBody(req) {
    return new Promise((resolve) => {
      let data = '';
      req.on('data', (c) => { data += c; if (data.length > 5e6) req.destroy(); });
      req.on('end', () => {
        try { resolve(JSON.parse(data || '{}')); } catch (_) { resolve(null); }
      });
    });
  }
  const authAttempts = new Map();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/health') {
      return send(res, 200, { ok: true, service: 'nemo-sync', version: 1 });
    }
    if (req.method === 'POST' && (url.pathname === '/register' || url.pathname === '/login')) {
      const ip = req.socket.remoteAddress || 'local';
      const now = Date.now();
      const hits = (authAttempts.get(ip) || []).filter((t) => now - t < 60000);
      if (hits.length >= 10) return send(res, 429, { ok: false, code: 'rate-limited' });
      hits.push(now); authAttempts.set(ip, hits);
      const body = await readBody(req);
      const username = String((body && body.username) || '').trim().toLowerCase();
      const password = String((body && body.password) || '');
      if (!/^[a-z0-9_.-]{3,40}$/.test(username) || password.length < 8) {
        return send(res, 400, { ok: false, code: 'bad-credentials-format' });
      }
      if (url.pathname === '/register') {
        if (users[username]) return send(res, 409, { ok: false, code: 'user-exists' });
        const salt = crypto.randomBytes(16).toString('hex');
        users[username] = { salt, passwordHash: hashPassword(password, salt), tokenHash: null };
      } else {
        const user = users[username];
        const candidate = user ? hashPassword(password, user.salt) : '';
        if (!user || candidate.length !== user.passwordHash.length
          || !crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(user.passwordHash))) {
          return send(res, 401, { ok: false, code: 'invalid-login' });
        }
      }
      const token = crypto.randomBytes(32).toString('hex');
      users[username].tokenHash = hash(token);
      saveUsers();
      return send(res, 200, { ok: true, token, username });
    }
    const auth = /^Bearer\s+(.+)$/.exec(req.headers.authorization || '');
    const username = userForToken(auth && auth[1]);
    if (url.pathname === '/sync') {
      if (!username) return send(res, 401, { ok: false, code: 'unauthorized' });
      const bundleFile = path.join(dir, `bundle-${hash(username)}.json`);
      if (req.method === 'GET') {
        try {
          return send(res, 200, { ok: true, bundle: JSON.parse(fs.readFileSync(bundleFile, 'utf8')) });
        } catch (_) { return send(res, 404, { ok: false, code: 'no-bundle' }); }
      }
      if (req.method === 'PUT') {
        const body = await readBody(req);
        const bundle = body && body.bundle;
        if (!bundle || bundle.app !== 'nemo-ai') {
          return send(res, 400, { ok: false, code: 'not-nemo-bundle' });
        }
        const hasSecretKey = (v) => v && typeof v === 'object' && Object.entries(v)
          .some(([k, val]) => /api[_-]?key|password|secret|token/i.test(k) || hasSecretKey(val));
        if (hasSecretKey(bundle)) {
          return send(res, 400, { ok: false, code: 'secrets-not-allowed' });
        }
        const text = JSON.stringify(bundle);
        fs.writeFileSync(bundleFile, text);
        return send(res, 200, { ok: true, bytes: text.length, updatedAt: new Date().toISOString() });
      }
    }
    return send(res, 404, { ok: false, code: 'not-found' });
  });
  return server;
}
if (require.main === module) {
  const port = Number(process.env.PORT) || 8787;
  createSyncServer().listen(port, process.env.NEMO_SYNC_HOST || '127.0.0.1', () => {
    console.log(`Nemo sync server on http://127.0.0.1:${port} (put behind HTTPS for real use)`);
  });
}
module.exports = { createSyncServer };
