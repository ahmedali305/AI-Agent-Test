const { app, BrowserWindow, ipcMain, screen, shell, session } = require('electron');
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
const PANEL = { width: 400, height: 620 };
const ORB = { width: 96, height: 96 };

function lockSize(size) {
  win.setMinimumSize(size.width, size.height);
  win.setMaximumSize(size.width, size.height);
}

function createWindow() {
  const { width } = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({
    width: PANEL.width,
    height: PANEL.height,
    minWidth: PANEL.width,
    maxWidth: PANEL.width,
    minHeight: PANEL.height,
    maxHeight: PANEL.height,
    x: width - 420,
    y: 40,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  lockSize(PANEL);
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
  const size = collapsed ? ORB : PANEL;
  const pos = clampPosition(b.x + Math.round(dx), b.y + Math.round(dy), size);
  win.setPosition(pos.x, pos.y);
  // Correct any DPI growth from the move in the same call.
  win.setSize(size.width, size.height);
});

ipcMain.handle('set-collapsed', (_e, next) => {
  const prevSize = collapsed ? ORB : PANEL;
  collapsed = Boolean(next);
  const b = win.getBounds();
  // Anchor the top-inline-end corner so the orb stays where the panel
  // header was (and the panel reopens from the orb) instead of jumping.
  const size = collapsed ? ORB : PANEL;
  const pos = clampPosition(b.x + prevSize.width - size.width, b.y, size);
  // Loosen the size lock before resizing (expanding past the orb's
  // 96×96 maximum would otherwise be refused), then re-lock.
  win.setMinimumSize(1, 1);
  win.setMaximumSize(PANEL.width, PANEL.height);
  win.setSize(size.width, size.height);
  win.setPosition(pos.x, pos.y);
  lockSize(size);
  return collapsed;
});

ipcMain.handle('quit-app', () => app.quit());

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

/* Local Whisper ear (v0.4.5): runs in the main process so the
   renderer stays light and the model cache lives in userData —
   downloaded once (~250MB quantized), then fully offline with zero
   API keys. Transformers.js is ESM, hence dynamic import. The
   pipeline object exposes .model/.processor, which the local
   language-detection pass needs (the library itself defaults to
   English when no language is given — see src/local-whisper.js). */
let localTranscriber = null;
function getLocalTranscriber() {
  if (!localTranscriber) {
    localTranscriber = LocalWhisper.createLocalTranscriber({
      onProgress: (progress) => {
        if (win && !win.isDestroyed()) {
          win.webContents.send('local-whisper-progress', progress);
        }
      },
      loadPipeline: async ({ onProgress, modelId, dtype }) => {
        const { pipeline, env } = await import('@huggingface/transformers');
        env.cacheDir = path.join(app.getPath('userData'), 'whisper-models');
        const transcriber = await pipeline('automatic-speech-recognition', modelId, {
          dtype: dtype || 'q8',
          progress_callback: onProgress,
        });
        return {
          transcribe: (samples, options) => transcriber(samples, options),
          detectLanguage: (samples) =>
            LocalWhisper.detectLanguageWithPipeline(transcriber, samples),
        };
      },
    });
  }
  return localTranscriber;
}

ipcMain.handle('transcribe-local', async (_e, payload = {}) => {
  try {
    const samples = payload.samples instanceof Float32Array
      ? payload.samples
      : Float32Array.from(payload.samples || []);
    // 60s at 16kHz is the recording cap; reject anything absurd.
    if (!samples.length || samples.length > LocalWhisper.SAMPLE_RATE * 120) {
      return { ok: false, code: 'empty' };
    }
    const result = await getLocalTranscriber().transcribe(
      samples, payload.language || 'auto',
      { online: payload.online !== false, quality: payload.quality });
    return {
      ok: true, text: result.text, engine: 'local', model: result.model,
      quality: result.quality,
      detectedLanguage: result.detectedLanguage || null,
      detectionFailed: Boolean(result.detectionFailed),
    };
  } catch (err) {
    return {
      ok: false,
      code: (err && err.code) || 'local-failed',
      message: err && err.message,
    };
  }
});

app.whenReady().then(() => {
  installPermissionHandlers();
  createWindow();
});
app.on('window-all-closed', () => app.quit());
