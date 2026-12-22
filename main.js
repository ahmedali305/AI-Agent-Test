const { app, BrowserWindow, ipcMain, screen, shell, session, dialog, net, clipboard, nativeImage } = require('electron');
const { fork } = require('child_process');
const NemoSearch = require('./src/search.js');
const LocalWhisper = require('./src/local-whisper.js');
const os = require('os');
const fs = require('fs');
const path = require('path');

let win;
let collapsed = false;

/* Fixed target sizes — never derived from getBounds(). On Windows with
   display scaling above 100%, repeatedly moving/resizing a frameless,
   transparent window through IPC adds the DPI difference every time,
   so the window grew a little on every drag until it filled the
   screen (setBounds in v0.3.2, and even setPosition alone in v0.3.3).
   v0.3.4 therefore: the panel header drags natively via
   -webkit-app-region: drag; the orb's manual move re-forces the fixed
   size in the same call; and min/max size are locked to the current
   fixed size so the window can never exceed it. */
const PANEL_DEFAULT = { width: 400, height: 620 };
const PANEL_MIN = { width: 340, height: 520 };
const PANEL_MAX = { width: 720, height: 960 }; // closed/chat width
const WORK_WIDTH = 420; // v0.7.3 side page extra width
const WORK_MAX_WIDTH = PANEL_MAX.width + WORK_WIDTH;
let workOpen = false;
const ORB = { width: 96, height: 96 };
/* v0.6.0: panel resizable by dragging edges/corners (Ahmed asked
   for resize arrows), size remembered across launches. The orb
   stays locked. Growth-bug guard: sizes always clamped to bounds
   and moves re-force the CURRENT remembered size, never bounds-
   derived increments. */
let PANEL = { ...PANEL_DEFAULT };
function panelSizeFile() { return path.join(app.getPath('userData'), 'panel-size.json'); }
function loadPanelSize() {
  try {
    const saved = JSON.parse(fs.readFileSync(panelSizeFile(), 'utf8'));
    PANEL = {
      width: Math.min(PANEL_MAX.width, Math.max(PANEL_MIN.width, Math.round(saved.width) || PANEL_DEFAULT.width)),
      height: Math.min(PANEL_MAX.height, Math.max(PANEL_MIN.height, Math.round(saved.height) || PANEL_DEFAULT.height)),
    };
  } catch (_) { PANEL = { ...PANEL_DEFAULT }; }
}
let saveTimer = null;
function savePanelSize() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { fs.writeFileSync(panelSizeFile(), JSON.stringify(PANEL)); } catch (_) {}
  }, 300);
}
function lockSize(size) {
  win.setMinimumSize(size.width, size.height);
  win.setMaximumSize(size.width, size.height);
}
function panelBounds() {
  win.setMinimumSize(PANEL_MIN.width + (workOpen ? WORK_WIDTH : 0), PANEL_MIN.height);
  win.setMaximumSize(workOpen ? WORK_MAX_WIDTH : PANEL_MAX.width, PANEL_MAX.height);
  win.setResizable(true);
}

function createWindow() {
  loadPanelSize();
  const { width } = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({
    width: PANEL.width,
    height: PANEL.height,
    minWidth: PANEL_MIN.width,
    maxWidth: WORK_MAX_WIDTH,
    minHeight: PANEL_MIN.height,
    maxHeight: PANEL_MAX.height,
    x: Math.max(0, width - PANEL.width - 20),
    y: 40,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: true,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      /* v0.7.2: Chromium PDF plugin — without this the PDF preview
         iframe renders blank grey in Electron. Canvas fallback in
         the renderer covers builds with no PDF plugin. */
      plugins: true,
    },
  });
  panelBounds();
  win.on('resize', () => {
    if (collapsed) return;
    const b = win.getBounds();
    // While split, chat width = total - work column; height always saved.
    const chatWidth = workOpen ? b.width - WORK_WIDTH : b.width;
    PANEL = {
      width: Math.min(PANEL_MAX.width, Math.max(PANEL_MIN.width, chatWidth)),
      height: Math.min(PANEL_MAX.height, Math.max(PANEL_MIN.height, b.height)),
    };
    savePanelSize();
  });
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
}

ipcMain.handle('device-status', async () => {
  const cpus = os.cpus();
  let disk = null;
  try {
    const stats = await fs.promises.statfs(os.homedir());
    disk = {
      totalGB: +(stats.blocks * stats.bsize / 1e9).toFixed(1),
      freeGB: +(stats.bavail * stats.bsize / 1e9).toFixed(1),
    };
  } catch (_) { /* disk info is optional */ }
  return {
    platform: `${os.type()} ${os.release()} (${os.arch()})`,
    hostname: os.hostname(),
    cpu: cpus[0] ? cpus[0].model.trim() : 'unknown',
    cores: cpus.length,
    ramTotalGB: +(os.totalmem() / 1e9).toFixed(1),
    ramFreeGB: +(os.freemem() / 1e9).toFixed(1),
    uptimeHours: +(os.uptime() / 3600).toFixed(1),
    disk,
  };
});

function clampPosition(x, y, size) {
  const display = screen.getDisplayMatching({ x, y, width: size.width, height: size.height });
  const area = display.workArea;
  return {
    x: Math.min(Math.max(x, area.x), area.x + area.width - size.width),
    y: Math.min(Math.max(y, area.y), area.y + area.height - size.height),
  };
}

ipcMain.handle('window-move-by', (_e, dx, dy) => {
  if (!win) return;
  const b = win.getBounds();
  const size = collapsed ? ORB : { width: b.width, height: b.height };
  const pos = clampPosition(b.x + Math.round(dx), b.y + Math.round(dy), size);
  win.setPosition(pos.x, pos.y);
  // Correct any DPI growth from the move in the same call.
  win.setSize(size.width, size.height);
});

ipcMain.handle('set-collapsed', (_e, next) => {
  const prevSize = collapsed ? ORB : { width: PANEL.width + (workOpen ? WORK_WIDTH : 0), height: PANEL.height };
  collapsed = Boolean(next);
  const b = win.getBounds();
  // Anchor the top-inline-end corner so the orb stays where the panel
  // header was (and the panel reopens from the orb) instead of jumping.
  const size = collapsed ? ORB : { width: PANEL.width + (workOpen ? WORK_WIDTH : 0), height: PANEL.height };
  const pos = clampPosition(b.x + prevSize.width - size.width, b.y, size);
  // Loosen the size lock before resizing (expanding past the orb's
  // 96×96 maximum would otherwise be refused), then re-lock.
  win.setMinimumSize(1, 1);
  win.setMaximumSize(WORK_MAX_WIDTH, PANEL_MAX.height);
  win.setResizable(true);
  win.setSize(size.width, size.height);
  win.setPosition(pos.x, pos.y);
  if (collapsed) { win.setResizable(false); lockSize(ORB); }
  else panelBounds();
  return collapsed;
});

/* v0.7.3 side page: widen window by WORK_WIDTH on open (expand
   toward inline-end: left in RTL, right in LTR), restore exact
   remembered chat width on close. Clamped to the display work area. */
ipcMain.handle('set-work-panel', (_e, open, dir) => {
  if (!win || collapsed) return { open: workOpen, width: win ? win.getBounds().width : 0 };
  const next = Boolean(open);
  if (next === workOpen) return { open: workOpen, width: win.getBounds().width };
  const b = win.getBounds();
  const area = screen.getDisplayMatching(b).workArea;
  const target = next
    ? Math.min(area.width, PANEL.width + WORK_WIDTH)
    : PANEL.width;
  let x = b.x;
  if (dir === 'rtl') x = next ? b.x - (target - b.width) : b.x + (b.width - target);
  x = Math.min(Math.max(x, area.x), area.x + area.width - target);
  workOpen = next;
  win.setMinimumSize(1, 1);
  win.setMaximumSize(WORK_MAX_WIDTH, PANEL_MAX.height);
  win.setResizable(true);
  win.setBounds({ x: Math.round(x), y: b.y, width: target, height: b.height });
  panelBounds();
  return { open: workOpen, width: target };
});

ipcMain.handle('quit-app', () => app.quit());

/* Clipboard via main (v0.6.1): navigator.clipboard.readText() is
   blocked in Electron/file://, so context-menu Paste silently did
   nothing (Ahmed couldn't paste his Gemini key). Main-process
   clipboard always works. Read returns text + presence flags so the
   menu can show Paste ONLY when something was actually copied. */
ipcMain.handle('clipboard-read', () => {
  const text = clipboard.readText() || '';
  const img = clipboard.readImage();
  const hasImage = !!(img && !img.isEmpty());
  return {
    text, hasText: text.length > 0, hasImage,
    imageDataUrl: hasImage ? img.toDataURL() : null,
    formats: clipboard.availableFormats(),
  };
});
ipcMain.handle('clipboard-write-text', (_e, text) => {
  clipboard.writeText(String(text == null ? '' : text));
  return true;
});
ipcMain.handle('clipboard-write-image', (_e, dataUrl) => {
  const img = nativeImage.createFromDataURL(String(dataUrl || ''));
  if (img.isEmpty()) return false;
  clipboard.writeImage(img);
  return true;
});

/* Web search runs in the main process (no CORS, proper User-Agent).
   Only the query leaves the machine; results are ranked sources. */
ipcMain.handle('search-sources', async (_e, query) => {
  try {
    return await NemoSearch.searchSources(String(query || ''), { fetchFn: fetch, timeoutMs: 7000 });
  } catch (_) {
    return [];
  }
});

/* Open source links in the system browser — https only. */
/* Image generation fetch in main (renderer fetch to Pollinations
   failed SSL/CORS from file:// in live test). Host allowlist only. */
ipcMain.handle('fetch-generated-image', async (_e, url) => {
  const u = new URL(String(url || ''));
  if (u.hostname !== 'image.pollinations.ai') return { ok: false, error: 'host not allowed' };
  try {
    const res = await net.fetch(u.toString(), { headers: { 'User-Agent': 'NemoAI/0.5' }, signal: AbortSignal.timeout(120000) });
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 15 * 1024 * 1024) return { ok: false, error: 'image too large' };
    if (!res.ok) return { ok: false, status: res.status, error: buf.toString('utf8').slice(0, 300) };
    const mime = res.headers.get('content-type') || 'image/jpeg';
    if (!mime.startsWith('image/')) return { ok: false, error: 'not an image: ' + mime };
    return { ok: true, dataUrl: `data:${mime};base64,${buf.toString('base64')}` };
  } catch (err) { return { ok: false, error: String(err.message || err) }; }
});
ipcMain.handle('open-external', async (_e, url) => {
  if (NemoSearch.isHttps(url)) await shell.openExternal(url);
});

/* Microphone permission (v0.4.4): grant ONLY media/audio capture to
   the app's own src/index.html renderer; deny everything else (camera,
   geolocation, notifications, …) and any other origin. Without a
   handler Electron denies getUserMedia by default in some setups,
   which was part of "the mic starts then stops". Windows itself may
   still block the mic in Settings > Privacy > Microphone — the
   renderer explains that when permission is denied. */
function installPermissionHandlers() {
  /* Only the app's own page (src/index.html) — not any file:// URL.
     A bare file:// origin (what the check handler may report) is
     accepted only when the webContents itself is on that page. */
  const isOwnPage = (url) => {
    if (typeof url !== 'string') return false;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'file:') return false;
      return decodeURIComponent(parsed.pathname).endsWith('/src/index.html');
    } catch (_) { return false; }
  };
  const isOwnRenderer = (url, webContents) => {
    if (isOwnPage(url)) return true;
    const bareOrigin = url === 'file://' || url === 'file:///' || !url;
    return bareOrigin && Boolean(webContents) && isOwnPage(webContents.getURL());
  };
  const isAudioRequest = (permission, details = {}) => {
    if (permission === 'audioCapture') return true;
    if (permission !== 'media') return false;
    const types = details.mediaTypes || [];
    return types.length > 0 && types.every((t) => t === 'audio');
  };
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const url = (details && details.requestingUrl) || webContents.getURL();
    callback(isOwnRenderer(url, webContents) && isAudioRequest(permission, details));
  });
  session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
    const url = (details && details.requestingUrl) || requestingOrigin || '';
    return isOwnRenderer(url, webContents) && isAudioRequest(permission, details || {});
  });
}

/* Local Whisper ear (v0.4.9): runs in a Node CHILD process
   (src/whisper-worker.js), not in main. v0.4.8 loaded ONNX in main:
   first live partial stalled the app (timer jumped, no draft for
   10s+) and Ahmed saw nothing while speaking. Child process =
   responsive UI, crash isolation + respawn, background warm-up.
   Model cache lives in userData, downloaded once, then offline. */
function whisperCacheDir() {
  return path.join(app.getPath('userData'), 'whisper-models');
}
function modelCached(quality) {
  const spec = LocalWhisper.modelForQuality(quality);
  try {
    const dir = path.join(whisperCacheDir(), ...spec.id.split('/'), 'onnx');
    return fs.readdirSync(dir).some((f) => f.endsWith('.onnx'));
  } catch (_) { return false; }
}
let whisperChild = null;
let whisperSeq = 0;
const whisperPending = new Map(); // id -> {resolve}
const whisperReady = new Set();   // qualities loaded in the child
let partialDownloadStarted = false;

function sendWhisperProgress(progress) {
  if (win && !win.isDestroyed()) {
    win.webContents.send('local-whisper-progress', progress);
  }
}
function spawnWhisperChild() {
  if (whisperChild) return whisperChild;
  /* ELECTRON_RUN_AS_NODE: the Electron binary re-run as plain Node.
     Native ONNX inside Electron's own processes can crash the app
     (verified here: utilityProcess inference exited mid-transcribe);
     as a Node child it is stable and fully isolated. */
  const child = fork(path.join(__dirname, 'src', 'whisper-worker.js'), [], {
    execPath: process.execPath,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    serialization: 'advanced', // Float32Array samples survive IPC
  });
  whisperChild = child;
  child.on('message', (msg) => {
    if (!msg) return;
    if (msg.type === 'progress') { sendWhisperProgress(msg.progress); return; }
    const pending = whisperPending.get(msg.id);
    if (pending) { whisperPending.delete(msg.id); pending.resolve(msg); }
  });
  child.on('exit', () => {
    /* Native crash/OOM in ONNX must never kill Nemo: fail pending
       requests honestly, respawn lazily on next use. */
    if (whisperChild === child) whisperChild = null;
    whisperReady.clear();
    for (const [, pending] of whisperPending) {
      pending.resolve({ ok: false, code: 'local-failed' });
    }
    whisperPending.clear();
  });
  return child;
}
function whisperRequest(msg) {
  return new Promise((resolve) => {
    try {
      const child = spawnWhisperChild();
      const id = ++whisperSeq;
      whisperPending.set(id, { resolve });
      child.send({ ...msg, id, cacheDir: whisperCacheDir() });
    } catch (_) {
      resolve({ ok: false, code: 'local-failed' });
    }
  });
}
async function warmWhisper(quality) {
  const result = await whisperRequest({ type: 'warm', quality });
  if (result && result.ok) whisperReady.add(quality);
  return result;
}
/* Background download of the fast partial model (once), with the
   same honest progress events the final pass uses. Never blocks
   recording; when it lands, later partials just start working. */
function startPartialModelDownload() {
  if (partialDownloadStarted) return;
  partialDownloadStarted = true;
  warmWhisper('fast').then((result) => {
    if (!result || !result.ok) partialDownloadStarted = false; // retry next take
  });
}

ipcMain.handle('warm-local-whisper', async (_e, payload = {}) => {
  /* Warm only what is already downloaded — app launch must never
     trigger a surprise 250MB/1.1GB download. */
  const quality = payload.quality === 'high' ? 'high' : 'fast';
  if (!modelCached(quality) && !whisperReady.has(quality)) {
    return { ok: false, code: 'not-cached' };
  }
  return warmWhisper(quality);
});

ipcMain.handle('transcribe-local', async (_e, payload = {}) => {
  const samples = payload.samples instanceof Float32Array
    ? payload.samples
    : Float32Array.from(payload.samples || []);
  if (!samples.length || samples.length > LocalWhisper.SAMPLE_RATE * 120) {
    return { ok: false, code: 'empty' };
  }
  let quality = payload.quality;
  if (payload.partial) {
    /* Live draft model choice (v0.4.9), never silent-unavailable:
       fast if cached/ready; else the selected model if THAT is
       cached (Ahmed had turbo from v0.4.5); else kick off the fast
       download in the background and say so in the recording bar. */
    if (whisperReady.has('fast') || modelCached('fast')) quality = 'fast';
    else if (quality && (whisperReady.has(quality) || modelCached(quality))) {
      /* use already-downloaded selected model for the draft */
    } else {
      if (payload.online !== false) startPartialModelDownload();
      return { ok: false, code: 'partial-downloading' };
    }
  }
  const result = await whisperRequest({
    type: 'transcribe', samples,
    language: payload.language || 'auto',
    quality, online: payload.online !== false,
    preferredLanguage: payload.preferredLanguage || null,
  });
  if (result && result.ok) whisperReady.add(quality || 'high');
  /* Final-pass resilience: high model download/load failed but the
     fast model is already on disk -> transcribe with fast instead
     of losing the take to an error. */
  if (!payload.partial && result && !result.ok && quality === 'high'
    && (whisperReady.has('fast') || modelCached('fast'))) {
    const retry = await whisperRequest({
      type: 'transcribe', samples,
      language: payload.language || 'auto',
      quality: 'fast', online: payload.online !== false,
      preferredLanguage: payload.preferredLanguage || null,
    });
    if (retry && retry.ok) { whisperReady.add('fast'); return retry; }
  }
  return result;
});


/* Local vision fallback (v0.7.1): guaranteed floor online+offline.
   Caption model in isolated child, auto-downloads once on first
   need with progress, then works offline with no key/Ollama. */
const LocalVision = require('./src/local-vision.js');
function visionCacheDir() { return path.join(app.getPath('userData'), 'vision-models'); }
function visionModelCached() {
  try {
    const dir = path.join(visionCacheDir(), ...LocalVision.MODEL.id.split('/'), 'onnx');
    return fs.readdirSync(dir).some((f) => f.endsWith('.onnx'));
  } catch (_) { return false; }
}
let visionChild = null; let visionSeq = 0; const visionPending = new Map();
function spawnVisionChild() {
  if (visionChild) return visionChild;
  const child = fork(path.join(__dirname, 'src', 'vision-worker.js'), [], {
    execPath: process.execPath,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  });
  visionChild = child;
  child.on('message', (msg) => {
    if (!msg) return;
    if (msg.type === 'progress') {
      if (win && !win.isDestroyed()) win.webContents.send('local-vision-progress', msg.progress);
      return;
    }
    const pending = visionPending.get(msg.id);
    if (pending) { visionPending.delete(msg.id); pending.resolve(msg); }
  });
  child.on('exit', (exitCode, signal) => {
    if (visionChild === child) visionChild = null;
    const detail = { ok: false, code: 'local-vision-failed',
      causeCode: 'worker-exit-' + (signal || exitCode),
      url: 'https://huggingface.co/' + LocalVision.MODEL.id,
      message: 'vision worker exited (code=' + exitCode + ', signal=' + signal + ')' };
    for (const [, pending] of visionPending) pending.resolve(detail);
    visionPending.clear();
  });
  child.on('error', (err) => {
    const detail = { ok: false, code: 'local-vision-failed',
      causeCode: String((err && err.code) || 'worker-spawn-failed'),
      url: 'https://huggingface.co/' + LocalVision.MODEL.id,
      message: String((err && err.message) || err).slice(0, 300) };
    for (const [, pending] of visionPending) pending.resolve(detail);
    visionPending.clear();
  });
  return child;
}
ipcMain.handle('local-vision-status', async () => ({
  ok: true, model: LocalVision.MODEL.id, downloadMB: LocalVision.MODEL.downloadMB,
  cached: visionModelCached(),
}));
ipcMain.handle('local-vision-caption', async (_e, payload = {}) => {
  const dataUrl = String(payload.dataUrl || '');
  if (!/^data:image\//.test(dataUrl) || dataUrl.length > 8_000_000) {
    return { ok: false, code: 'bad-image' };
  }
  return new Promise((resolve) => {
    try {
      const child = spawnVisionChild();
      const id = ++visionSeq;
      visionPending.set(id, { resolve });
      child.send({ id, dataUrl, cacheDir: visionCacheDir() });
    } catch (err) { resolve({ ok: false, code: 'local-vision-failed',
      causeCode: String((err && err.code) || 'worker-send-failed'),
      url: 'https://huggingface.co/' + LocalVision.MODEL.id,
      message: String((err && err.message) || err).slice(0, 300) }); }
  });
});


/* Code sandbox (v0.7.1): JS in isolated vm child (no fs/network),
   Python via python3/python -I with timeout in a temp dir. */
ipcMain.handle('run-code', async (_e, payload = {}) => {
  const code = String(payload.code || '').slice(0, 50000);
  if (!code.trim()) return { ok: false, error: 'empty code' };
  if (payload.lang === 'javascript') {
    return new Promise((resolve) => {
      const child = fork(path.join(__dirname, 'src', 'code-runner.js'), [], {
        execPath: process.execPath,
        env: { ELECTRON_RUN_AS_NODE: '1' },
        stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
      });
      let settled = false;
      const done = (r) => { if (!settled) { settled = true; clearTimeout(timer); resolve(r); } };
      const timer = setTimeout(() => { child.kill(); done({ ok: false, error: 'timeout (3s)' }); }, 4000);
      child.on('message', (msg) => { child.kill(); done(msg); });
      child.on('exit', () => done({ ok: false, error: 'sandbox worker exited (async error or import)' }));
      child.on('error', () => done({ ok: false, error: 'sandbox worker error' }));
      child.send({ id: 1, code });
    });
  }
  if (payload.lang === 'python') {
    /* Python is NOT a true sandbox: same approval as Shell. */
    const { dialog } = require('electron');
    const choice = await dialog.showMessageBox(win, {
      type: 'warning', buttons: ['Run', 'Cancel'], defaultId: 1, cancelId: 1,
      title: 'Nemo Terminal', message: 'Run this Python code on your device?',
      detail: code.slice(0, 1000),
    });
    if (choice.response !== 0) return { ok: false, error: 'cancelled by user' };
    const { spawn } = require('child_process');
    const os = require('os');
    for (const bin of ['python3', 'python']) {
      const result = await new Promise((resolve) => {
        let out = ''; let err = '';
        const child = spawn(bin, ['-I', '-c', code], {
          cwd: os.tmpdir(), timeout: 5000,
          env: { PATH: process.env.PATH || '', PYTHONDONTWRITEBYTECODE: '1' },
        });
        child.stdout.on('data', (d) => { out += d; });
        child.stderr.on('data', (d) => { err += d; });
        child.on('error', () => resolve(null));
        child.on('close', (exitCode) => resolve({
          ok: exitCode === 0, output: out.slice(0, 8000),
          error: exitCode === 0 ? undefined : err.slice(0, 1000) || ('exit ' + exitCode),
        }));
      });
      if (result) return result;
    }
    return { ok: false, error: 'Python not found on this device' };
  }
  return { ok: false, error: 'unsupported language' };
});


/* Shell commands leave the sandbox: explicit user approval dialog
   every time, timeout, output capped. */
ipcMain.handle('run-shell', async (_e, payload = {}) => {
  const command = String(payload.command || '').slice(0, 2000);
  if (!command.trim()) return { ok: false, error: 'empty command' };
  const { dialog } = require('electron');
  const choice = await dialog.showMessageBox(win, {
    type: 'warning', buttons: ['Run', 'Cancel'], defaultId: 1, cancelId: 1,
    title: 'Nemo Terminal', message: 'Run this shell command on your device?',
    detail: command,
  });
  if (choice.response !== 0) return { ok: false, error: 'cancelled by user' };
  const { exec } = require('child_process');
  return new Promise((resolve) => {
    exec(command, { timeout: 15000, maxBuffer: 512 * 1024 }, (err, stdout, stderr) => {
      resolve({ ok: !err, output: String(stdout || '').slice(0, 8000),
        error: err ? String(stderr || err.message).slice(0, 1000) : undefined });
    });
  });
});

/* Save a chat image to the device (v0.4.8): native save dialog,
   data URL validated as an image and size-capped in main too —
   the renderer is never trusted with arbitrary file writes. */
ipcMain.handle('save-image', async (_e, payload = {}) => {
  const match = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i
    .exec(String(payload.dataUrl || ''));
  if (!match) return { ok: false, code: 'not-image' };
  const buffer = Buffer.from(match[2], 'base64');
  if (!buffer.length || buffer.length > 25 * 1024 * 1024) {
    return { ok: false, code: 'too-large' };
  }
  const safeName = String(payload.filename || 'nemo-image.png')
    .replace(/[^\w.-]+/g, '_');
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: String(payload.title || 'Save image').slice(0, 80),
    defaultPath: path.join(app.getPath('downloads'), safeName),
  });
  if (canceled || !filePath) return { ok: false, code: 'cancelled' };
  await fs.promises.writeFile(filePath, buffer);
  return { ok: true, filename: path.basename(filePath) };
});

app.whenReady().then(() => {
  installPermissionHandlers();
  createWindow();
});
app.on('window-all-closed', () => app.quit());
