const { app, BrowserWindow, ipcMain, screen, shell, session, dialog, net, clipboard, nativeImage } = require('electron');
const { fork } = require('child_process');
const NemoSearch = require('./src/search.js');
const LocalWhisper = require('./src/local-whisper.js');
const Languages = require('./src/languages.js');
const UniversalRunner = require('./src/universal-runner.js');
const AgentOS = require('./src/agent-os.js');
const DeviceHealth = require('./src/device-health.js');
const DiskCleanup = require('./src/disk-cleanup.js');
const { execFile } = require('child_process');
const { Notification } = require('electron');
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

/* v0.7.4 real browser tabs: Electron <webview> guests instead of
   iframes — YouTube/Google send X-Frame-Options/frame-ancestors, so
   the old iframe rendered blank white (ERR_BLOCKED_BY_RESPONSE in
   Ahmed's terminal). A webview is a real guest WebContents and is
   not subject to framing headers. Present a real Chrome UA (no
   Electron/Nemo tokens) so sites serve their normal pages. */
function realChromeUA() {
  const chrome = process.versions.chrome || '130.0.0.0';
  const osPart = process.platform === 'win32'
    ? 'Windows NT 10.0; Win64; x64'
    : process.platform === 'darwin'
      ? 'Macintosh; Intel Mac OS X 10_15_7'
      : 'X11; Linux x86_64';
  return `Mozilla/5.0 (${osPart}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chrome} Safari/537.36`;
}
function isBrowserUrl(url) {
  try {
    const u = new URL(String(url || ''));
    return u.protocol === 'https:' || u.protocol === 'http:' || u.href === 'about:blank';
  } catch (_) { return false; }
}
function installBrowserGuestHandlers() {
  app.userAgentFallback = realChromeUA();
  /* Behind an authenticated proxy (env https_proxy), Chromium asks
     via 'login'; answer from the env so browser tabs just work. */
  app.on('login', (event, _contents, _details, authInfo, callback) => {
    if (!authInfo.isProxy) return;
    try {
      const proxy = new URL(process.env.https_proxy || process.env.HTTPS_PROXY || '');
      if (proxy.username) {
        event.preventDefault();
        callback(decodeURIComponent(proxy.username), decodeURIComponent(proxy.password || ''));
      }
    } catch (_) {}
  });
  session.defaultSession.setUserAgent(realChromeUA());
  app.on('web-contents-created', (_e, contents) => {
    if (contents.getType() !== 'webview') return;
    contents.setUserAgent(realChromeUA());
    /* Links that would open a new window become a new Nemo tab. */
    contents.setWindowOpenHandler(({ url }) => {
      if (isBrowserUrl(url) && win && !win.isDestroyed()) {
        win.webContents.send('browser-new-tab', url);
      }
      return { action: 'deny' };
    });
    contents.on('will-navigate', (event, url) => {
      if (!isBrowserUrl(url)) event.preventDefault();
    });
    contents.on('will-redirect', (event, url) => {
      if (!isBrowserUrl(url)) event.preventDefault();
    });
  });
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
      /* v0.7.4: <webview> browser tabs (see realChromeUA above). */
      webviewTag: true,
    },
  });
  /* Harden every guest: no preload, no Node, isolated + sandboxed,
     http(s) only — a web page must never reach the app. */
  win.webContents.on('will-attach-webview', (event, webPreferences, params) => {
    delete webPreferences.preload;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.sandbox = true;
    if (!isBrowserUrl(params.src)) event.preventDefault();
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

/* v0.8.0 (Ahmed, critical): native dialogs steal keyboard focus
   from this frameless transparent always-on-top window on Windows
   (mouse works, typing dead). Refocus OS window + webContents
   after every native dialog, and on renderer request. */
function refocusWindow() {
  if (!win || win.isDestroyed()) return;
  try { if (win.isMinimized()) win.restore(); } catch (_) {}
  try { if (win.isVisible()) win.show(); } catch (_) {}
  try { win.focus(); } catch (_) {}
  try { win.webContents.focus(); } catch (_) {}
}
ipcMain.handle('focus-window', () => { refocusWindow(); return { ok: true }; });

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


/* v0.9.2 deeper device health — ON DEMAND ONLY (Ahmed): no permanent
   dashboard, no background polling. Metrics are collected only
   when he asks and only after he grants access; the grant is
   stored by main (guests cannot reach it) and revocable in
   Settings. Sensors the OS does not expose stay null — honest
   "unavailable", never invented numbers. */
function healthPermissionFile() { return path.join(app.getPath('userData'), 'device-health-permission.json'); }
function healthGranted() {
  try { return JSON.parse(fs.readFileSync(healthPermissionFile(), 'utf8')).granted === true; }
  catch (_) { return false; }
}
ipcMain.handle('device-health-permission', (_e, payload = {}) => {
  if (payload && typeof payload.granted === 'boolean') {
    try { fs.writeFileSync(healthPermissionFile(), JSON.stringify({ granted: payload.granted, at: new Date().toISOString() })); } catch (_) {}
  }
  return { granted: healthGranted() };
});
function cpuSnapshot() {
  return os.cpus().map((c) => ({ idle: c.times.idle, total: Object.values(c.times).reduce((a, b) => a + b, 0) }));
}
async function cpuUsagePct() {
  const a = cpuSnapshot();
  await new Promise((r) => setTimeout(r, 450));
  const b = cpuSnapshot();
  let idle = 0; let total = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
    idle += b[i].idle - a[i].idle; total += b[i].total - a[i].total;
  }
  if (!total) return null;
  return Math.round((1 - idle / total) * 100);
}
function runJson(cmd, args, timeoutMs) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: timeoutMs || 8000, maxBuffer: 256 * 1024, windowsHide: true },
      (err, stdout) => {
        if (err || !stdout) return resolve(null);
        try { resolve(JSON.parse(String(stdout).trim())); } catch (_) { resolve(null); }
      });
  });
}
async function windowsHealth() {
  /* v0.9.2 deeper, one PowerShell round-trip (on demand only):
     battery charge/health/cycles/capacities/runtime (WMI root\wmi),
     thermal zones, GPU, logical drives + physical-disk SMART health,
     top processes, network adapters + Wi-Fi signal, device model. */
  const script = [
    "$ErrorActionPreference='SilentlyContinue'",
    "$b=Get-CimInstance Win32_Battery | Select-Object -First 1",
    "$bd=Get-CimInstance -Namespace root\\wmi -ClassName BatteryStaticData | Select-Object -First 1",
    "$bf=Get-CimInstance -Namespace root\\wmi -ClassName BatteryFullChargedCapacity | Select-Object -First 1",
    "$bc=Get-CimInstance -Namespace root\\wmi -ClassName BatteryCycleCount | Select-Object -First 1",
    "$t=Get-CimInstance -Namespace root\\wmi -ClassName MSAcpi_ThermalZoneTemperature",
    "$temps=@($t | ForEach-Object { [math]::Round($_.CurrentTemperature/10 - 273.15,1) } | Where-Object { $_ -gt 0 -and $_ -lt 130 })",
    "$gpu=Get-CimInstance Win32_VideoController | Sort-Object AdapterRAM -Descending | Select-Object -First 1",
    "$logical=@(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object { [pscustomobject]@{ name=$_.DeviceID; totalGB=[math]::Round($_.Size/1e9,1); freeGB=[math]::Round($_.FreeSpace/1e9,1) } })",
    "$physical=@(Get-PhysicalDisk | ForEach-Object { [pscustomobject]@{ model=$_.FriendlyName; mediaType=[string]$_.MediaType; healthStatus=[string]$_.HealthStatus; sizeGB=[math]::Round($_.Size/1e9,1) } })",
    "$procs=@(Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Where-Object { $_.IDProcess -gt 0 -and $_.Name -notmatch '^(Idle|_Total)$' } | Sort-Object WorkingSetPrivate -Descending | Select-Object -First 5 | ForEach-Object { [pscustomobject]@{ name=$_.Name; pid=[int]$_.IDProcess; cpuPct=[math]::Min(100,[math]::Round($_.PercentProcessorTime/[Environment]::ProcessorCount)); ramMB=[math]::Round($_.WorkingSetPrivate/1MB) } })",
    "$adapters=@(Get-NetAdapter -Physical | Where-Object Status -eq 'Up' | ForEach-Object { $a=$_; $ip=(Get-NetIPAddress -InterfaceIndex $a.ifIndex -AddressFamily IPv4 | Select-Object -First 1).IPAddress; [pscustomobject]@{ name=$a.Name; ipv4=$ip; speedMbps=[math]::Round($a.LinkSpeed/1e6) } })",
    "$wifi=$null; $wlan=netsh wlan show interfaces 2>$null | Select-String 'Signal'; if($wlan -match '(\\d+)%'){ $wifi=[int]$Matches[1] }",
    "$cs=Get-CimInstance Win32_ComputerSystem",
    "$cpuInfo=Get-CimInstance Win32_Processor | Select-Object -First 1",
    "[pscustomobject]@{",
    " batteryPresent=[bool]$b;",
    " percent=if($b){[int]$b.EstimatedChargeRemaining}else{$null};",
    " status=if($b){[int]$b.BatteryStatus}else{$null};",
    " batteryName=if($b){$b.Name}else{$null};",
    " design=if($bd){[double]$bd.DesignedCapacity}else{$null};",
    " full=if($bf){[double]$bf.FullChargedCapacity}else{$null};",
    " cycles=if($bc){[int]$bc.CycleCount}else{$null};",
    " runtimeMin=if($b -and $b.EstimatedRunTime -and $b.EstimatedRunTime -lt 100000){[int]$b.EstimatedRunTime}else{$null};",
    " voltageV=if($b -and $b.DesignVoltage){[math]::Round($b.DesignVoltage/1000,2)}else{$null};",
    " temps=$temps;",
    " gpuName=if($gpu){$gpu.Name}else{$null};",
    " gpuVramGB=if($gpu -and $gpu.AdapterRAM -and $gpu.AdapterRAM -lt 4000000000){[math]::Round($gpu.AdapterRAM/1e9,1)}else{$null};",
    " gpuDriver=if($gpu){$gpu.DriverVersion}else{$null};",
    " drives=$logical; physicalDisks=$physical; topProcesses=$procs;",
    " adapters=$adapters; wifiSignalPct=$wifi;",
    " deviceModel=if($cs){($cs.Manufacturer + ' ' + $cs.Model).Trim()}else{$null};",
    " cpuSpeedMHz=if($cpuInfo){[int]$cpuInfo.MaxClockSpeed}else{$null}",
    "} | ConvertTo-Json -Compress -Depth 4",
  ].join(';');
  const d = await runJson('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], 15000);
  const gpuExtra = await nvidiaSmi();
  if (!d) return { battery: null, temperatureC: null, gpu: gpuExtra };
  const temps = Array.isArray(d.temps) ? d.temps : (d.temps == null ? [] : [d.temps]);
  const arr = (v) => (Array.isArray(v) ? v : (v == null ? [] : [v]));
  const physicalDisks = arr(d.physicalDisks);
  const drives = arr(d.drives); /* logical only — never index-map to physical */
  return {
    battery: {
      present: !!d.batteryPresent,
      percent: d.percent == null ? null : Math.min(100, Math.max(0, d.percent)),
      charging: [6, 7, 8, 9].includes(d.status), onAc: d.status === 2,
      healthPct: d.design > 0 && d.full > 0 ? Math.min(100, Math.round((d.full / d.design) * 100)) : null,
      designCapacityMWh: d.design > 0 ? Math.round(d.design) : null,
      fullCapacityMWh: d.full > 0 ? Math.round(d.full) : null,
      cycleCount: d.cycles == null ? null : d.cycles,
      estimatedRuntimeMin: d.runtimeMin || null,
      voltageV: d.voltageV || null,
      name: d.batteryName || null,
    },
    temperatureC: temps.length ? Math.max(...temps.map(Number)) : null,
    temperatureZonesC: temps.map(Number),
    gpu: gpuExtra || (d.gpuName ? { name: d.gpuName, vramGB: d.gpuVramGB || null, driverVersion: d.gpuDriver || null, temperatureC: null, utilizationPct: null } : null),
    drives,
    physicalDisks,
    topProcesses: arr(d.topProcesses),
    network: { online: arr(d.adapters).length > 0, wifiSignalPct: d.wifiSignalPct == null ? null : d.wifiSignalPct, interfaces: arr(d.adapters) },
    deviceModel: d.deviceModel || null,
    cpuSpeedMHz: d.cpuSpeedMHz || null,
  };
}
function nvidiaSmi() {
  return new Promise((resolve) => {
    execFile('nvidia-smi', ['--query-gpu=name,memory.total,temperature.gpu,utilization.gpu,driver_version', '--format=csv,noheader,nounits'],
      { timeout: 5000, windowsHide: true }, (err, stdout) => {
        if (err || !stdout) return resolve(null);
        const parts = String(stdout).trim().split(',').map((x) => x.trim());
        if (parts.length < 5) return resolve(null);
        resolve({ name: parts[0], vramGB: +(Number(parts[1]) / 1024).toFixed(1), temperatureC: Number(parts[2]), utilizationPct: Number(parts[3]), driverVersion: parts[4] });
      });
  });
}
function unixTopProcesses() {
  return new Promise((resolve) => {
    execFile('ps', ['-eo', 'pid,pcpu,rss,comm', '--sort=-rss'], { timeout: 5000 }, (err, stdout) => {
      if (err || !stdout) return resolve([]);
      const rows = String(stdout).trim().split('\n').slice(1, 6).map((line) => {
        const m = line.trim().match(/^(\d+)\s+([\d.]+)\s+(\d+)\s+(.+)$/);
        return m ? { pid: Number(m[1]), cpuPct: Math.round(Number(m[2])), ramMB: Math.round(Number(m[3]) / 1024), name: m[4].split('/').pop() } : null;
      }).filter(Boolean);
      resolve(rows);
    });
  });
}
function unixDrives() {
  return new Promise((resolve) => {
    execFile('df', ['-kP'], { timeout: 5000 }, (err, stdout) => {
      if (err || !stdout) return resolve([]);
      const seen = new Set(); const out = [];
      for (const line of String(stdout).trim().split('\n').slice(1)) {
        const parts = line.trim().split(/\s+/);
        if (parts.length < 6 || !parts[0].startsWith('/dev/')) continue;
        const mount = parts.slice(5).join(' ');
        if (seen.has(parts[0])) continue; seen.add(parts[0]);
        out.push({ name: mount, model: parts[0], totalGB: +(Number(parts[1]) * 1024 / 1e9).toFixed(1), freeGB: +(Number(parts[3]) * 1024 / 1e9).toFixed(1), healthStatus: null });
      }
      resolve(out.slice(0, 8));
    });
  });
}
function nodeNetwork() {
  const interfaces = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const item of list || []) {
      if (item.family === 'IPv4' && !item.internal) interfaces.push({ name, ipv4: item.address, speedMbps: null });
    }
  }
  return { online: interfaces.length > 0, wifiSignalPct: null, interfaces };
}
function linuxHealth() {
  let battery = null; let temperatureC = null;
  try {
    const base = '/sys/class/power_supply';
    for (const name of fs.readdirSync(base)) {
      if (!/^BAT/i.test(name)) continue;
      const read = (f) => { try { return fs.readFileSync(path.join(base, name, f), 'utf8').trim(); } catch (_) { return null; } };
      const cap = read('capacity'); const status = read('status') || '';
      const full = Number(read('charge_full') || read('energy_full'));
      const design = Number(read('charge_full_design') || read('energy_full_design'));
      battery = {
        present: true,
        percent: cap === null ? null : Math.min(100, Math.max(0, Number(cap))),
        charging: /^(charging|full)$/i.test(status.trim()),
        onAc: (() => { try { return fs.readdirSync(base).some((n) => /^AC/i.test(n)
          && fs.readFileSync(path.join(base, n, 'online'), 'utf8').trim() === '1'); } catch (_) { return false; } })(),
        healthPct: design > 0 && full > 0 ? Math.min(100, Math.round((full / design) * 100)) : null,
        cycleCount: read('cycle_count') === null ? null : Number(read('cycle_count')),
        designCapacityMWh: design > 0 ? Math.round(design / 1000) : null,
        fullCapacityMWh: full > 0 ? Math.round(full / 1000) : null,
        name: read('model_name'),
      };
      break;
    }
    if (!battery) battery = { present: false, percent: null, charging: false, healthPct: null };
  } catch (_) { battery = null; }
  try {
    const base = '/sys/class/thermal';
    const temps = [];
    for (const name of fs.readdirSync(base)) {
      if (!/^thermal_zone/.test(name)) continue;
      try {
        const v = Number(fs.readFileSync(path.join(base, name, 'temp'), 'utf8')) / 1000;
        if (v > 0 && v < 130) temps.push(v);
      } catch (_) {}
    }
    if (temps.length) temperatureC = Math.max(...temps);
  } catch (_) {}
  return { battery, temperatureC, temperatureZonesC: temperatureC === null ? [] : [temperatureC] };
}
async function macHealth() {
  const out = await new Promise((resolve) => {
    execFile('pmset', ['-g', 'batt'], { timeout: 5000 }, (err, stdout) => resolve(err ? '' : String(stdout)));
  });
  const m = out.match(/(\d+)%/);
  if (!m) return { battery: { present: false, percent: null, charging: false, healthPct: null }, temperatureC: null };
  return {
    battery: { present: true, percent: Number(m[1]), charging: /;\s*(charging|charged)\s*;/i.test(out), onAc: /AC Power/i.test(out), healthPct: null },
    temperatureC: null, /* macOS exposes no CPU temp without extra tools */
  };
}
ipcMain.handle('device-health', async () => {
  if (!healthGranted()) return { ok: false, error: 'permission-required' };
  const cpus = os.cpus();
  const totalGB = +(os.totalmem() / 1e9).toFixed(1);
  let freeGB = +(os.freemem() / 1e9).toFixed(1);
  if (process.platform === 'linux') {
    try {
      const m = fs.readFileSync('/proc/meminfo', 'utf8').match(/MemAvailable:\s*(\d+)\s*kB/);
      if (m) freeGB = +(Number(m[1]) * 1024 / 1e9).toFixed(1);
    } catch (_) {}
  }
  let disk = null;
  try {
    const stats = await fs.promises.statfs(os.homedir());
    disk = { totalGB: +(stats.blocks * stats.bsize / 1e9).toFixed(1), freeGB: +(stats.bavail * stats.bsize / 1e9).toFixed(1) };
  } catch (_) {}
  const [usagePct, extra, unixProcs, unixDriveList, gpuInfo] = await Promise.all([
    cpuUsagePct(),
    process.platform === 'win32' ? windowsHealth()
      : process.platform === 'darwin' ? macHealth()
        : Promise.resolve(linuxHealth()),
    process.platform === 'win32' ? Promise.resolve([]) : unixTopProcesses(),
    process.platform === 'win32' ? Promise.resolve([]) : unixDrives(),
    process.platform === 'win32' ? Promise.resolve(null) : nvidiaSmi(),
  ]);
  const metrics = {
    platform: `${os.type()} ${os.release()} (${os.arch()})`,
    hostname: os.hostname(),
    deviceModel: extra.deviceModel || null,
    cpu: { model: cpus[0] ? cpus[0].model.trim() : 'unknown', cores: cpus.length, usagePct, speedMHz: extra.cpuSpeedMHz || (cpus[0] ? cpus[0].speed : null) },
    ram: { totalGB, freeGB, usedPct: totalGB ? Math.round((1 - freeGB / totalGB) * 100) : null },
    disk,
    battery: extra.battery,
    temperatureC: extra.temperatureC,
    temperatureZonesC: extra.temperatureZonesC || [],
    gpu: extra.gpu || gpuInfo,
    drives: extra.drives && extra.drives.length ? extra.drives : unixDriveList,
    physicalDisks: extra.physicalDisks || [],
    topProcesses: extra.topProcesses && extra.topProcesses.length ? extra.topProcesses : unixProcs,
    network: extra.network || nodeNetwork(),
    uptimeHours: +(os.uptime() / 3600).toFixed(1),
    at: new Date().toISOString(),
  };
  return { ok: true, metrics, evaluation: DeviceHealth.evaluate(metrics) };
});


/* v0.9.3 disk cleanup follow-up (Ahmed): «المساحة قليلة عاوز حل»
   must produce actionable analysis, never specs. Scanning is bounded
   and on-demand behind the same device permission. Deletion is only
   for main-generated safe candidates (old temp files + Recycle Bin),
   only after explicit renderer confirmation of the exact plan, and
   free space is re-read from the disk afterwards to verify. Personal
   folders are analysis/review only — never auto-deleted. */
const cleanupPlans = new Map();
async function diskSpaceBytes(target) {
  try {
    const st = await fs.promises.statfs(target || os.homedir());
    return { totalBytes: st.blocks * st.bsize, freeBytes: st.bavail * st.bsize };
  } catch (_) { return null; }
}
async function scanPath(root, opts = {}) {
  const deadline = opts.deadline || (Date.now() + 12000);
  const maxFiles = opts.maxFiles || 60000;
  const maxDepth = opts.maxDepth == null ? 6 : opts.maxDepth;
  let bytes = 0; let fileCount = 0; let partial = false;
  const largestFiles = [];
  const stack = [{ dir: root, depth: 0 }];
  while (stack.length) {
    if (Date.now() > deadline || fileCount >= maxFiles) { partial = true; break; }
    const { dir, depth } = stack.pop();
    let entries = [];
    try { entries = await fs.promises.readdir(dir, { withFileTypes: true }); } catch (_) { continue; }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (depth < maxDepth) stack.push({ dir: full, depth: depth + 1 });
        else partial = true;
      } else if (entry.isFile()) {
        try {
          const st = await fs.promises.stat(full);
          bytes += st.size; fileCount += 1;
          largestFiles.push({ path: full, label: entry.name, bytes: st.size, mtimeMs: st.mtimeMs });
          if (largestFiles.length > 40) {
            largestFiles.sort((a, b) => b.bytes - a.bytes);
            largestFiles.length = 20;
          }
        } catch (_) {}
        if (fileCount >= maxFiles) { partial = true; break; }
      }
    }
  }
  largestFiles.sort((a, b) => b.bytes - a.bytes);
  return { path: root, bytes, fileCount, partial, largestFiles: largestFiles.slice(0, 8) };
}
async function oldTempCandidate(roots, deadline) {
  const cutoff = Date.now() - 7 * 24 * 3600 * 1000;
  const files = []; let bytes = 0; let oldest = 0; let partial = false;
  for (const root of roots) {
    const stack = [{ dir: root, depth: 0 }];
    while (stack.length) {
      if (Date.now() > deadline || files.length >= 5000) { partial = true; break; }
      const { dir, depth } = stack.pop();
      let entries = [];
      try { entries = await fs.promises.readdir(dir, { withFileTypes: true }); } catch (_) { continue; }
      for (const entry of entries) {
        if (entry.isSymbolicLink()) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) { if (depth < 4) stack.push({ dir: full, depth: depth + 1 }); continue; }
        if (!entry.isFile()) continue;
        try {
          const st = await fs.promises.stat(full);
          if (st.mtimeMs < cutoff) {
            files.push({ path: full, bytes: st.size, mtimeMs: st.mtimeMs });
            bytes += st.size;
            oldest = Math.max(oldest, Math.floor((Date.now() - st.mtimeMs) / 86400000));
          }
        } catch (_) {}
      }
    }
  }
  return { id: 'temp-old', kind: 'temp', label: 'Old temporary files (>7 days)', bytes,
    fileCount: files.length, oldestDays: oldest || null, files, roots, partial };
}
function cleanupRoots() {
  const home = os.homedir();
  const get = (name, fallback) => {
    try {
      const value = app.getPath(name);
      /* Some Linux/XDG setups return HOME for every known folder;
         prefer the conventional subfolder when it exists so the
         same tree is never scanned/counted twice. */
      if (path.resolve(value) === path.resolve(home) && fs.existsSync(fallback)) return fallback;
      return value;
    } catch (_) { return fallback; }
  };
  const personal = [
    { id: 'downloads', label: 'Downloads', path: get('downloads', path.join(home, 'Downloads')) },
    { id: 'documents', label: 'Documents', path: get('documents', path.join(home, 'Documents')) },
    { id: 'desktop', label: 'Desktop', path: get('desktop', path.join(home, 'Desktop')) },
    { id: 'pictures', label: 'Pictures', path: get('pictures', path.join(home, 'Pictures')) },
    { id: 'videos', label: 'Videos', path: get('videos', path.join(home, 'Videos')) },
    { id: 'music', label: 'Music', path: get('music', path.join(home, 'Music')) },
  ];
  const tempRoots = [os.tmpdir()];
  if (process.platform === 'win32') {
    if (process.env.LOCALAPPDATA) tempRoots.push(path.join(process.env.LOCALAPPDATA, 'Temp'));
    if (process.env.SystemRoot) tempRoots.push(path.join(process.env.SystemRoot, 'Temp'));
  }
  const recycleRoots = process.platform === 'win32'
    ? [path.join(path.parse(home).root, '$Recycle.Bin')]
    : process.platform === 'darwin'
      ? [path.join(home, '.Trash')]
      : [path.join(home, '.local', 'share', 'Trash', 'files')];
  const cacheRoots = process.platform === 'win32' && process.env.LOCALAPPDATA ? [
    { id: 'chrome-cache', label: 'Chrome cache', path: path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'User Data', 'Default', 'Cache') },
    { id: 'edge-cache', label: 'Edge cache', path: path.join(process.env.LOCALAPPDATA, 'Microsoft', 'Edge', 'User Data', 'Default', 'Cache') },
    { id: 'npm-cache', label: 'npm cache', path: path.join(process.env.LOCALAPPDATA, 'npm-cache') },
    { id: 'pip-cache', label: 'pip cache', path: path.join(process.env.LOCALAPPDATA, 'pip', 'Cache') },
  ] : [
    { id: 'npm-cache', label: 'npm cache', path: path.join(home, '.npm', '_cacache') },
    { id: 'pip-cache', label: 'pip cache', path: path.join(home, '.cache', 'pip') },
  ];
  return { home, personal, tempRoots: [...new Set(tempRoots)], recycleRoots, cacheRoots };
}
ipcMain.handle('disk-cleanup-analyze', async () => {
  if (!healthGranted()) return { ok: false, error: 'permission-required' };
  const deadline = Date.now() + 20000;
  const roots = cleanupRoots();
  const disk = await diskSpaceBytes(roots.home);
  const largest = []; const reviewCandidates = []; let partial = false;
  const seenRoots = new Set();
  for (const item of roots.personal) {
    const resolvedRoot = path.resolve(item.path);
    if (seenRoots.has(resolvedRoot)) continue;
    seenRoots.add(resolvedRoot);
    if (!fs.existsSync(item.path)) continue;
    const scan = await scanPath(item.path, { deadline, maxFiles: 25000, maxDepth: 5 });
    partial = partial || scan.partial;
    if (scan.bytes > 0) largest.push({ id: item.id, label: item.label, path: item.path, bytes: scan.bytes, fileCount: scan.fileCount });
    if (item.id === 'downloads') {
      const cutoff = Date.now() - 90 * 24 * 3600 * 1000;
      const oldLarge = scan.largestFiles.filter((f) => f.mtimeMs < cutoff || f.bytes >= 500e6);
      if (oldLarge.length) reviewCandidates.push({ id: 'downloads-review', label: 'Old/large Downloads',
        path: item.path, bytes: oldLarge.reduce((a, f) => a + f.bytes, 0), fileCount: oldLarge.length });
      for (const f of scan.largestFiles.slice(0, 3)) {
        if (f.bytes >= 100e6) reviewCandidates.push({ id: 'download-file', label: f.label, path: f.path, bytes: f.bytes, fileCount: 1 });
      }
    }
    /* Largest child folders inside each personal root (bounded). */
    try {
      const children = fs.readdirSync(item.path, { withFileTypes: true })
        .filter((e) => e.isDirectory() && !e.isSymbolicLink()).slice(0, 30);
      for (const child of children) {
        if (Date.now() > deadline) { partial = true; break; }
        const childPath = path.join(item.path, child.name);
        const childScan = await scanPath(childPath, { deadline, maxFiles: 8000, maxDepth: 4 });
        partial = partial || childScan.partial;
        if (childScan.bytes >= 100e6) largest.push({ id: 'folder', label: `${item.label} / ${child.name}`,
          path: childPath, bytes: childScan.bytes, fileCount: childScan.fileCount });
      }
    } catch (_) {}
  }
  for (const cache of roots.cacheRoots) {
    if (!fs.existsSync(cache.path) || Date.now() > deadline) continue;
    const scan = await scanPath(cache.path, { deadline, maxFiles: 12000, maxDepth: 4 });
    partial = partial || scan.partial;
    if (scan.bytes > 0) {
      largest.push({ id: cache.id, label: cache.label, path: cache.path, bytes: scan.bytes, fileCount: scan.fileCount });
      reviewCandidates.push({ id: cache.id, label: cache.label, path: cache.path, bytes: scan.bytes, fileCount: scan.fileCount });
    }
  }
  const temp = await oldTempCandidate(roots.tempRoots, deadline);
  partial = partial || temp.partial;
  let recycleBytes = 0; let recycleFiles = 0;
  for (const root of roots.recycleRoots) {
    if (!fs.existsSync(root)) continue;
    const scan = await scanPath(root, { deadline, maxFiles: 20000, maxDepth: 5 });
    partial = partial || scan.partial;
    recycleBytes += scan.bytes; recycleFiles += scan.fileCount;
  }
  const safeCandidates = [];
  if (temp.bytes > 0) safeCandidates.push(temp);
  if (recycleBytes > 0) safeCandidates.push({ id: 'recycle-bin', kind: 'recycle', label: 'Recycle Bin',
    bytes: recycleBytes, fileCount: recycleFiles, roots: roots.recycleRoots });
  for (const c of safeCandidates) largest.push({ id: c.id, label: c.label, bytes: c.bytes, fileCount: c.fileCount });
  largest.sort((a, b) => b.bytes - a.bytes);
  const planId = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  cleanupPlans.set(planId, { at: Date.now(), disk, safeCandidates });
  for (const [id, plan] of cleanupPlans) if (Date.now() - plan.at > 10 * 60 * 1000) cleanupPlans.delete(id);
  const pub = (c) => ({ id: c.id, kind: c.kind || null, label: c.label, path: c.path || null,
    bytes: c.bytes, fileCount: c.fileCount || 0, oldestDays: c.oldestDays || null });
  return { ok: true, planId, disk, largest: largest.slice(0, 10),
    safeCandidates: safeCandidates.map(pub),
    reviewCandidates: reviewCandidates.sort((a, b) => b.bytes - a.bytes).slice(0, 8), partial };
});
ipcMain.handle('disk-cleanup-run', async (_e, payload = {}) => {
  if (!healthGranted()) return { ok: false, error: 'permission-required' };
  if (payload.confirmed !== true) return { ok: false, error: 'confirmation-required' };
  const plan = cleanupPlans.get(String(payload.planId || ''));
  if (!plan || Date.now() - plan.at > 10 * 60 * 1000) return { ok: false, error: 'plan-expired' };
  const wanted = new Set(Array.isArray(payload.ids) ? payload.ids.map(String) : []);
  const chosen = plan.safeCandidates.filter((c) => wanted.has(c.id));
  if (!chosen.length) return { ok: false, error: 'nothing-selected' };
  cleanupPlans.delete(String(payload.planId));
  const before = await diskSpaceBytes(os.homedir());
  const results = [];
  const cutoff = Date.now() - 7 * 24 * 3600 * 1000;
  for (const candidate of chosen) {
    let deletedBytes = 0; let deleted = 0; let failed = 0;
    if (candidate.kind === 'temp') {
      const roots = candidate.roots.map((r) => path.resolve(r));
      for (const file of candidate.files || []) {
        const resolved = path.resolve(file.path);
        if (!roots.some((r) => resolved === r || resolved.startsWith(r + path.sep))) { failed += 1; continue; }
        try {
          const st = await fs.promises.lstat(resolved);
          if (!st.isFile() || st.isSymbolicLink() || st.mtimeMs >= cutoff) { failed += 1; continue; }
          await fs.promises.unlink(resolved);
          deleted += 1; deletedBytes += st.size;
        } catch (_) { failed += 1; }
      }
    } else if (candidate.kind === 'recycle') {
      if (process.platform === 'win32') {
        const ok = await new Promise((resolve) => {
          execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Clear-RecycleBin -DriveLetter ${path.parse(os.homedir()).root.replace(/[^A-Za-z]/g, '')} -Force -ErrorAction Stop`],
            { timeout: 30000, windowsHide: true }, (err) => resolve(!err));
        });
        if (ok) { deleted = candidate.fileCount || 1; deletedBytes = candidate.bytes; } else failed = 1;
      } else {
        for (const root of candidate.roots || []) {
          let entries = [];
          try { entries = await fs.promises.readdir(root); } catch (_) { continue; }
          for (const name of entries) {
            const target = path.join(root, name);
            try {
              const st = await fs.promises.lstat(target);
              if (st.isSymbolicLink()) { failed += 1; continue; }
              await fs.promises.rm(target, { recursive: true, force: false });
              deleted += 1; deletedBytes += st.isFile() ? st.size : 0;
            } catch (_) { failed += 1; }
          }
        }
        if (deleted && !deletedBytes) deletedBytes = candidate.bytes;
      }
    }
    results.push({ id: candidate.id, label: candidate.label, ok: deleted > 0 && failed === 0,
      partial: deleted > 0 && failed > 0, bytes: deletedBytes, deleted, failed });
  }
  const after = await diskSpaceBytes(os.homedir());
  return { ok: true, before, after, freedBytes: before && after ? Math.max(0, after.freeBytes - before.freeBytes) : null, results };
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
});
/* v1.1.3 avatar drag (Ahmed video: click without moving, orb sank
   to the bottom by itself and then would not drag up). Root cause:
   renderer screenX/screenY were trusted as DIP coordinates. On
   Windows display scaling they can disagree with window bounds, and
   each setPosition generated further pointermove events, feeding
   back into dragMove and walking the orb down-left while held.
   Fix: renderer coordinates never position the window. A plain
   click never starts a drag at all (drag starts only after real
   movement past the threshold); main then polls the OS cursor
   itself (same DIP space as bounds) and sets position =
   cursor - grabOffset, clamped to the work area. Stationary cursor
   = stationary orb; dragging up from the bottom edge works because
   the OS cursor point is absolute. */
let orbDrag = null;
function stopOrbDrag() {
  if (orbDrag && orbDrag.timer) clearInterval(orbDrag.timer);
  const was = orbDrag; orbDrag = null;
  if (win && collapsed) {
    const b = win.getBounds();
    if (b.width !== ORB.width || b.height !== ORB.height) {
      win.setSize(ORB.width, ORB.height);
    }
  }
  return was;
}
ipcMain.handle('window-drag-start', (_e, point) => {
  if (!win) return null;
  stopOrbDrag();
  const cursor = screen.getCursorScreenPoint();
  const b = win.getBounds();
  const size = collapsed ? ORB : { width: b.width, height: b.height };
  // Clamp the grab point inside the window: a stale/scaled offset
  // outside the orb is exactly what made it jump away from the mouse.
  const rawDX = point && Number.isFinite(point.grabDX) ? point.grabDX : cursor.x - b.x;
  const rawDY = point && Number.isFinite(point.grabDY) ? point.grabDY : cursor.y - b.y;
  const grabDX = Math.min(Math.max(rawDX, 0), size.width);
  const grabDY = Math.min(Math.max(rawDY, 0), size.height);
  orbDrag = { grabDX, grabDY, lastX: cursor.x, lastY: cursor.y, timer: null };
  orbDrag.timer = setInterval(() => {
    if (!win || !orbDrag) return;
    const c = screen.getCursorScreenPoint();
    if (c.x === orbDrag.lastX && c.y === orbDrag.lastY) return;
    orbDrag.lastX = c.x; orbDrag.lastY = c.y;
    const bb = win.getBounds();
    const sz = collapsed ? ORB : { width: bb.width, height: bb.height };
    const pos = clampPosition(c.x - orbDrag.grabDX, c.y - orbDrag.grabDY, sz);
    if (pos.x !== bb.x || pos.y !== bb.y) {
      // v1.1.4 (Ahmed live after v1.1.3): dragging up made the orb
      // sink slowly and refuse to rise. Re-forcing size with
      // setBounds on every 16ms tick fights Windows display scaling:
      // each scaled resize shifts the effective origin downward.
      // Size is already locked (lockSize + setResizable(false) when
      // collapsed), so move position ONLY during drag; size is
      // re-checked once in stopOrbDrag.
      win.setPosition(Math.round(pos.x), Math.round(pos.y));
    }
  }, 16);
  return { cursor, bounds: b, grabDX, grabDY };
});
/* Kept for preload compatibility; renderer points are ignored so a
   scaled/synthetic pointermove can never move the window. */
ipcMain.on('window-drag-move', () => {});
ipcMain.handle('window-drag-end', () => {
  const was = stopOrbDrag();
  return { ok: Boolean(was), bounds: win ? win.getBounds() : null };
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
  if (isBrowserUrl(url) && url !== 'about:blank') await shell.openExternal(url);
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
  /* v1.1.1 anti-hang: a stuck ONNX worker must never freeze the
     mic forever. Partial 25s, warm/download 10min, final 3min;
     on timeout the worker is killed and respawns on next use. */
  const timeoutMs = msg.type === 'warm' ? 600000
    : msg.partial ? 25000 : 180000;
  return new Promise((resolve) => {
    let settled = false;
    let id = null;
    const done = (r) => {
      if (!settled) {
        settled = true; clearTimeout(timer);
        if (id !== null) whisperPending.delete(id);
        resolve(r);
      }
    };
    const timer = setTimeout(() => {
      try { if (whisperChild && whisperPending.size <= 1) whisperChild.kill(); } catch (_) {}
      done({ ok: false, code: 'timeout' });
    }, timeoutMs);
    try {
      const child = spawnWhisperChild();
      id = ++whisperSeq;
      whisperPending.set(id, { resolve: done });
      child.send({ ...msg, id, cacheDir: whisperCacheDir() });
    } catch (_) {
      done({ ok: false, code: 'local-failed' });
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
  warmWhisper('partial').then((result) => {
    if (!result || !result.ok) partialDownloadStarted = false; // retry next take
  });
}

ipcMain.handle('warm-local-whisper', async (_e, payload = {}) => {
  /* Warm only what is already downloaded — app launch must never
     trigger a surprise 250MB/1.1GB download. */
  const quality = ['high','partial'].includes(payload.quality) ? payload.quality : 'fast';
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
    /* v1.1.1: prefer the small fast draft model (whisper-base).
       While it downloads in background, draft with whatever is
       already cached (fast, else selected) — never turbo by choice,
       only as a temporary fallback, and never silent. */
    if (whisperReady.has('partial') || modelCached('partial')) quality = 'partial';
    else if (whisperReady.has('fast') || modelCached('fast')) {
      quality = 'fast';
      if (payload.online !== false) startPartialModelDownload();
    } else if (quality && (whisperReady.has(quality) || modelCached(quality))) {
      if (payload.online !== false) startPartialModelDownload();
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
    partial: Boolean(payload.partial),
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
    let settled = false;
    let id = null;
    const done = (r) => {
      if (!settled) {
        settled = true; clearTimeout(timer);
        if (id !== null) visionPending.delete(id);
        resolve(r);
      }
    };
    const timer = setTimeout(() => {
      try { if (visionChild && visionPending.size <= 1) visionChild.kill(); } catch (_) {}
      done({ ok: false, code: 'local-vision-failed', causeCode: 'timeout',
        url: 'https://huggingface.co/' + LocalVision.MODEL.id,
        message: 'vision worker timeout' });
    }, 300000);
    try {
      const child = spawnVisionChild();
      id = ++visionSeq;
      visionPending.set(id, { resolve: done });
      child.send({ id, dataUrl, cacheDir: visionCacheDir() });
    } catch (err) { done({ ok: false, code: 'local-vision-failed',
      causeCode: String((err && err.code) || 'worker-send-failed'),
      url: 'https://huggingface.co/' + LocalVision.MODEL.id,
      message: String((err && err.message) || err).slice(0, 300) }); }
  });
});


/* Universal code runner (v0.7.5): ANY existing language.
   JS stays in the isolated vm sandbox; every other language runs
   through src/universal-runner.js with explicit approval. Missing
   runtime -> approval dialog offers install (winget/choco/brew/apt),
   Docker, WSL, or online judge (privacy consent, code leaves the
   device only then). Never "unsupported language". */
function runJsSandbox(code) {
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
ipcMain.handle('code-languages', async () => ({
  ok: true, count: Languages.count,
  languages: Languages.LANGS.map((l) => ({ id: l.id, name: l.name, ext: l.ext, kind: l.kind })),
}));
ipcMain.handle('run-code', async (_e, payload = {}) => {
  const code = String(payload.code || '').slice(0, 100000);
  if (!code.trim()) return { ok: false, error: 'empty code' };
  const resolved = Languages.resolve(payload.lang, code);
  const lang = resolved.lang;
  if (!lang) {
    return { ok: false, error: 'unknown-language', lang: null,
      guidance: Languages.guidance(null, process.platform)
        + (resolved.tag ? ' (tag: ' + resolved.tag + ')' : '') };
  }
  const markup = UniversalRunner.runMarkup(lang, code);
  if (markup) return { ...markup, name: lang.name, detected: resolved.source };
  if (lang.id === 'javascript' && !payload.fullNode) {
    const r = await runJsSandbox(code);
    return { ...r, lang: 'javascript', name: 'JavaScript', runtime: 'Nemo JS sandbox' };
  }
  const plan = UniversalRunner.plan(lang);
  const ask = async (message, detail, buttons) => {
    const choice = await dialog.showMessageBox(win, {
      type: 'warning', buttons, defaultId: buttons.length - 1,
      cancelId: buttons.length - 1, title: 'Nemo Terminal', message, detail,
    });
    refocusWindow();
    return choice.response;
  };
  if (plan.local) {
    /* Approval is decided HERE, never trusted from the renderer. */
    const r = await ask('Run this ' + lang.name + ' code on your device?',
      'Runtime: ' + plan.runtime + '\n\n' + code.slice(0, 4000)
      + (code.length > 4000 ? '\n… (' + code.length + ' chars total)' : ''),
      ['Run', 'Cancel']);
    if (r !== 0) return { ok: false, error: 'cancelled by user', lang: lang.id };
    const ran = await UniversalRunner.runLocal(lang, code,
      { stdin: payload.stdin, timeout: payload.timeout });
    return { ...ran, name: lang.name, detected: resolved.source };
  }
  /* Missing runtime: offer every route, approval-gated. */
  const options = [];
  if (plan.install && !plan.install.managerMissing) options.push(['install', 'Install ' + lang.name + ' (' + plan.install.display + ')']);
  if (plan.docker) options.push(['docker', 'Run in Docker (' + plan.dockerImage + ')']);
  if (plan.wsl) options.push(['wsl', 'Run in WSL']);
  if (plan.judge) options.push(['online', 'Run online — sends code to Judge0']);
  options.push(['cancel', 'Cancel']);
  const detail = lang.name + ' runtime is not installed on this device.\n\n'
    + plan.guidance + '\n\nOnline run sends your code to ce.judge0.com — '
    + 'choose it only if you agree to share this code.';
  const pick = await ask('No ' + lang.name + ' runtime found — how should Nemo run it?',
    detail, options.map(([, label]) => label));
  const route = (options[pick] || ['cancel'])[0];
  if (route === 'cancel') return { ok: false, error: 'cancelled by user', lang: lang.id,
    missing: true, guidance: plan.guidance, plan };
  if (route === 'install') {
    const installed = await UniversalRunner.installRuntime(lang);
    if (!installed.ok) return { ...installed, lang: lang.id, name: lang.name,
      guidance: plan.guidance };
    const ran = await UniversalRunner.runLocal(lang, code,
      { stdin: payload.stdin, timeout: payload.timeout });
    return { ...ran, name: lang.name, installed: plan.install.display };
  }
  if (route === 'docker') return { ...(await UniversalRunner.runDocker(lang, code,
    { stdin: payload.stdin, timeout: payload.timeout })), name: lang.name };
  if (route === 'wsl') return { ...(await UniversalRunner.runWsl(lang, code,
    { stdin: payload.stdin, timeout: payload.timeout })), name: lang.name };
  if (route === 'online') return { ...(await UniversalRunner.runOnline(lang, code,
    { stdin: payload.stdin, onlineConsent: true })), name: lang.name };
  return { ok: false, error: 'cancelled by user', lang: lang.id, guidance: plan.guidance };
});


/* Shell commands leave the sandbox: explicit user approval dialog
   every time, timeout, output capped. */
/* Full terminal (v0.7.4): real persistent shells like CMD/PowerShell.
   Pipe-based sessions (no native PTY dependency): stdin/stdout/stderr
   streamed to the renderer, ANSI passed through for color rendering,
   cwd tracked via a marker line after each command, Ctrl+C interrupts,
   resize sets COLUMNS/LINES (+ stty on POSIX). Destructive commands
   require an explicit approval dialog in main — normal commands run
   immediately like a real terminal. */
const terminalSessions = new Map(); // sessionId -> {child, shell, cwd, cols, rows}
const DESTRUCTIVE_RE = /(^|[\s;&|])(rm\s+(-[a-z]*[rf][a-z]*\s+|--recursive\b|--force\b)|del\s+\/[sq]|erase\s+\/[sq]|rd\s+\/s|rmdir\s+\/s|format\s+[a-z]:|diskpart|mkfs|dd\s+.*of=\/dev\/|shutdown|restart-computer|stop-computer|remove-item\b|clear-disk|initialize-disk|reg\s+delete|bcdedit|vssadmin\s+delete|git\s+push\s+.*--force|git\s+clean\s+-[a-z]*f|chmod\s+-r\s+777\s+\/|chown\s+-r\b.*\s+\/|:?>+\s*\/dev\/(sd|nvme|hd))/i;
function isDestructiveCommand(command) { return DESTRUCTIVE_RE.test(String(command || '')); }
function shellCandidates() {
  const win = process.platform === 'win32';
  const list = [];
  const exists = (p) => { try { return fs.existsSync(p); } catch (_) { return false; } };
  if (win) {
    const sys = process.env.SystemRoot || 'C:\\Windows';
    /* UTF-8 console + prompt-function cwd marker (v0.7.4 review):
       appending a marker command to every typed line broke
       multiline input and Arabic output was mojibake on Windows. */
    const psInit = "[Console]::OutputEncoding=[Text.Encoding]::UTF8; $OutputEncoding=[Text.Encoding]::UTF8; "
      + "function prompt { Write-Host ('__NEMO_CWD__' + (Get-Location).Path); 'PS ' + (Get-Location).Path + '> ' }";
    list.push({ id: 'powershell', label: 'PowerShell', bin: path.join(sys, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), args: ['-NoLogo', '-NoProfile', '-NoExit', '-Command', psInit] });
    list.push({ id: 'pwsh', label: 'PowerShell 7', bin: 'pwsh.exe', args: ['-NoLogo', '-NoProfile', '-NoExit', '-Command', psInit], probe: true });
    list.push({ id: 'cmd', label: 'CMD', bin: path.join(sys, 'System32', 'cmd.exe'), args: ['/K', 'chcp 65001>nul'],
      env: { PROMPT: '__NEMO_CWD__$P$_$P$G' } });
    for (const p of ['C:\\Program Files\\Git\\bin\\bash.exe', 'C:\\Program Files (x86)\\Git\\bin\\bash.exe',
      path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Git', 'bin', 'bash.exe')]) {
      if (exists(p)) { list.push({ id: 'gitbash', label: 'Git Bash', bin: p, args: ['--login', '-i'] }); break; }
    }
    if (exists(path.join(sys, 'System32', 'wsl.exe'))) {
      list.push({ id: 'wsl', label: 'WSL', bin: path.join(sys, 'System32', 'wsl.exe'), args: ['-e', 'bash', '-i'] });
    }
  } else {
    /* Interactive (-i) so multiline constructs, prompts and
       Ctrl+C behave like a real terminal (v0.7.4 review: plain
       pipe bash died on `for` loops and on SIGINT). */
    for (const [id, label, bin] of [['bash', 'Bash', '/bin/bash'], ['zsh', 'Zsh', '/bin/zsh'], ['sh', 'Shell', '/bin/sh']]) {
      if (exists(bin)) list.push({ id, label, bin, args: id === 'zsh' ? ['-f', '-i'] : ['-i'] });
    }
    list.push({ id: 'pwsh', label: 'PowerShell 7', bin: 'pwsh', args: ['-NoLogo', '-NoProfile', '-NoExit', '-Command',
      "function prompt { Write-Host ('__NEMO_CWD__' + (Get-Location).Path); 'PS ' + (Get-Location).Path + '> ' }"], probe: true });
  }
  return list;
}
function probeShell(spec) {
  if (!spec.probe) return Promise.resolve(true);
  return new Promise((resolve) => {
    const { spawn } = require('child_process');
    try {
      const c = spawn(spec.bin, ['--version'], { stdio: 'ignore', timeout: 3000 });
      c.on('error', () => resolve(false));
      c.on('close', (code) => resolve(code === 0));
    } catch (_) { resolve(false); }
  });
}
ipcMain.handle('terminal-shells', async () => {
  const out = [];
  for (const spec of shellCandidates()) {
    if (await probeShell(spec)) out.push({ id: spec.id, label: spec.label });
  }
  return out;
});
function sendTerminalData(sessionId, data, kind) {
  if (win && !win.isDestroyed()) win.webContents.send('terminal-data', { sessionId, data, kind });
}
ipcMain.handle('terminal-start', async (_e, payload = {}) => {
  const sessionId = String(payload.sessionId || 'default');
  const spec = shellCandidates().find((s) => s.id === payload.shell)
    || shellCandidates()[0];
  if (!spec) return { ok: false, error: 'no shell found' };
  const old = terminalSessions.get(sessionId);
  if (old) { try { old.child.kill(); } catch (_) {} terminalSessions.delete(sessionId); }
  const cwd = payload.cwd && fs.existsSync(payload.cwd) ? payload.cwd : os.homedir();
  const { spawn } = require('child_process');
  const child = spawn(spec.bin, spec.args, {
    cwd,
    /* Own process group on POSIX so Ctrl+C signals the foreground
       job + shell together; an interactive shell survives it. */
    detached: process.platform !== 'win32',
    env: { ...process.env, ...(spec.env || {}), TERM: 'xterm-256color', COLORTERM: 'truecolor',
      COLUMNS: String(payload.cols || 100), LINES: String(payload.rows || 30),
      FORCE_COLOR: '1', CLICOLOR_FORCE: '1',
      /* cwd via prompt hooks, never by appending to typed lines. */
      PROMPT_COMMAND: 'echo "__NEMO_CWD__$PWD"',
      PS1: '\\w $ ' },
    windowsHide: true,
  });
  const session = { child, shell: spec.id, cwd, cols: payload.cols || 100, rows: payload.rows || 30 };
  terminalSessions.set(sessionId, session);
  child.stdout.on('data', (d) => sendTerminalData(sessionId, d.toString(), 'out'));
  child.stderr.on('data', (d) => sendTerminalData(sessionId, d.toString(), 'err'));
  child.on('error', (err) => sendTerminalData(sessionId, `\r\n[shell error: ${err.message}]\r\n`, 'err'));
  child.on('close', (code) => {
    if (terminalSessions.get(sessionId) === session) terminalSessions.delete(sessionId);
    sendTerminalData(sessionId, `\r\n[process exited ${code == null ? '' : code}]\r\n`, 'exit');
  });
  return { ok: true, shell: spec.id, label: spec.label, cwd };
});
ipcMain.handle('terminal-input', async (_e, payload = {}) => {
  const session = terminalSessions.get(String(payload.sessionId || 'default'));
  if (!session) return { ok: false, error: 'no session' };
  const line = String(payload.line == null ? '' : payload.line);
  if (isDestructiveCommand(line)) {
    const choice = await dialog.showMessageBox(win, {
      type: 'warning', buttons: ['Run', 'Cancel'], defaultId: 1, cancelId: 1,
      title: 'Nemo Terminal', message: 'This command can delete or damage files. Run it?',
      detail: line.slice(0, 1000),
    });
    refocusWindow();
    if (choice.response !== 0) {
      sendTerminalData(String(payload.sessionId), '\r\n[cancelled — destructive command not run]\r\n', 'err');
      return { ok: false, error: 'cancelled by user', destructive: true };
    }
  }
  try {
    session.child.stdin.write(line + '\r\n');
    return { ok: true };
  } catch (err) { return { ok: false, error: String(err.message || err) }; }
});
ipcMain.handle('terminal-interrupt', async (_e, payload = {}) => {
  const sessionId = String(payload.sessionId || 'default');
  const session = terminalSessions.get(sessionId);
  if (!session) return { ok: false };
  if (process.platform !== 'win32') {
    /* Signal the whole foreground group; interactive shell lives. */
    try { process.kill(-session.child.pid, 'SIGINT'); }
    catch (_) { try { session.child.kill('SIGINT'); } catch (_) {} }
    return { ok: true };
  }
  /* Windows pipes have no console Ctrl+C: tree-kill the session
     (foreground job included, so no orphan dev server) and respawn
     the same shell in the same cwd — the tab keeps working. */
  const { shell, cols, rows } = session;
  const cwd = (payload.cwd && fs.existsSync(payload.cwd)) ? payload.cwd : session.cwd;
  terminalSessions.delete(sessionId);
  try {
    const { execFile } = require('child_process');
    await new Promise((r) => execFile('taskkill', ['/PID', String(session.child.pid), '/T', '/F'],
      () => r()));
  } catch (_) { try { session.child.kill(); } catch (_) {} }
  sendTerminalData(sessionId, '\r\n^C [interrupted — shell restarted]\r\n', 'err');
  const spec = shellCandidates().find((s) => s.id === shell);
  if (spec) {
    const { spawn } = require('child_process');
    const child = spawn(spec.bin, spec.args, {
      cwd: cwd && fs.existsSync(cwd) ? cwd : os.homedir(),
      env: { ...process.env, ...(spec.env || {}), TERM: 'xterm-256color',
        COLUMNS: String(cols || 100), LINES: String(rows || 30), FORCE_COLOR: '1' },
      windowsHide: true,
    });
    const next = { child, shell, cwd, cols, rows };
    terminalSessions.set(sessionId, next);
    child.stdout.on('data', (d) => sendTerminalData(sessionId, d.toString(), 'out'));
    child.stderr.on('data', (d) => sendTerminalData(sessionId, d.toString(), 'err'));
    child.on('close', (code) => {
      if (terminalSessions.get(sessionId) === next) terminalSessions.delete(sessionId);
      sendTerminalData(sessionId, `\r\n[process exited ${code == null ? '' : code}]\r\n`, 'exit');
    });
  }
  return { ok: true, restarted: true };
});
ipcMain.handle('terminal-resize', (_e, payload = {}) => {
  const session = terminalSessions.get(String(payload.sessionId || 'default'));
  if (!session) return { ok: false };
  session.cols = payload.cols || session.cols;
  session.rows = payload.rows || session.rows;
  /* Never inject a stty line into stdin — it lands inside whatever
     program is running. SIGWINCH lets the shell re-read COLUMNS. */
  if (process.platform !== 'win32' && session.child.pid) {
    try { process.kill(-session.child.pid, 'SIGWINCH'); } catch (_) {}
  }
  return { ok: true, cols: session.cols, rows: session.rows };
});
ipcMain.handle('terminal-kill', (_e, payload = {}) => {
  const sessionId = String(payload.sessionId || 'default');
  const session = terminalSessions.get(sessionId);
  if (session) { try { session.child.kill(); } catch (_) {} terminalSessions.delete(sessionId); }
  return { ok: true };
});
/* Project builder (v0.7.4): scaffold files into a workspace folder
   under userData/nemo-projects/<name>, path-traversal safe. Running
   install/dev commands requires explicit approval. */
ipcMain.handle('project-write', async (_e, payload = {}) => {
  const name = String(payload.name || 'nemo-project').replace(/[^a-zA-Z0-9-_]+/g, '-').slice(0, 60) || 'nemo-project';
  const root = path.join(app.getPath('userData'), 'nemo-projects', name);
  const files = Array.isArray(payload.files) ? payload.files.slice(0, 40) : [];
  if (!files.length) return { ok: false, error: 'no files' };
  try {
    for (const f of files) {
      const rel = String(f.path || '').replace(/\\/g, '/');
      if (!rel || rel.startsWith('/') || rel.includes('..')) return { ok: false, error: 'bad path: ' + rel };
      const dest = path.join(root, rel);
      if (!dest.startsWith(root + path.sep)) return { ok: false, error: 'path escapes project' };
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, String(f.content || '').slice(0, 200000));
    }
    return { ok: true, dir: root, files: files.map((f) => f.path) };
  } catch (err) { return { ok: false, error: String(err.message || err) }; }
});
ipcMain.handle('project-approve-run', async (_e, payload = {}) => {
  const choice = await dialog.showMessageBox(win, {
    type: 'question', buttons: ['Run', 'Cancel'], defaultId: 0, cancelId: 1,
    title: 'Nemo Project', message: 'Install/run this project?',
    detail: String(payload.command || '') + '\n' + String(payload.dir || ''),
  });
  refocusWindow();
  return { ok: choice.response === 0 };
});
ipcMain.handle('run-shell', async (_e, payload = {}) => {
  const command = String(payload.command || '').slice(0, 2000);
  if (!command.trim()) return { ok: false, error: 'empty command' };
  const { dialog } = require('electron');
  const choice = await dialog.showMessageBox(win, {
    type: 'warning', buttons: ['Run', 'Cancel'], defaultId: 1, cancelId: 1,
    title: 'Nemo Terminal', message: 'Run this shell command on your device?',
    detail: command,
  });
  refocusWindow();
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
  refocusWindow();
  if (canceled || !filePath) return { ok: false, code: 'cancelled' };
  await fs.promises.writeFile(filePath, buffer);
  return { ok: true, filename: path.basename(filePath) };
});

/* v1.0.0 full GitHub Releases update flow.
   Packaged builds use electron-updater when present (NSIS/AppImage/DMG
   metadata from GitHub Releases). Source/dev builds and any updater
   failure fall back to selecting the exact platform asset from the
   latest Release, downloading it into this device's userData folder
   with progress, verifying its size, and opening the installer only
   after the user presses Install. Nothing is downloaded or installed
   silently without that explicit action. */
let lastUpdate = null;
let downloadedUpdatePath = '';
let autoUpdateDownloaded = false;
let autoUpdater = null;
function updateEvent(payload) {
  try { if (win && !win.isDestroyed()) win.webContents.send('update-event', payload); } catch (_) {}
}
function loadAutoUpdater() {
  if (autoUpdater !== null) return autoUpdater;
  try {
    if (!app.isPackaged) { autoUpdater = false; return autoUpdater; }
    autoUpdater = require('electron-updater').autoUpdater;
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;
    autoUpdater.on('download-progress', (p) => updateEvent({ type: 'progress', percent: Math.round(p.percent || 0), transferred: p.transferred || 0, total: p.total || 0 }));
    autoUpdater.on('update-downloaded', (info) => { autoUpdateDownloaded = true; updateEvent({ type: 'downloaded', version: info && info.version, auto: true }); });
    autoUpdater.on('error', (e) => updateEvent({ type: 'error', error: String((e && e.message) || e) }));
  } catch (_) { autoUpdater = false; }
  return autoUpdater;
}
async function fetchLatestRelease() {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10000);
  try {
    const res = await fetch('https://api.github.com/repos/ahmedali305/AI-Agent-Test/releases/latest', {
      signal: ctl.signal,
      headers: { 'User-Agent': 'Nemo-AI', 'Accept': 'application/vnd.github+json' },
    });
    if (res.status === 404) return { noRelease: true };
    if (!res.ok) throw new Error('GitHub ' + res.status);
    const rel = await res.json();
    if (rel.html_url && !String(rel.html_url).startsWith('https://github.com/ahmedali305/AI-Agent-Test/')) {
      rel.html_url = 'https://github.com/ahmedali305/AI-Agent-Test/releases';
    }
    // Only ever download assets hosted by GitHub for this repository.
    rel.assets = (rel.assets || []).filter((a) => String(a.browser_download_url || '')
      .startsWith('https://github.com/ahmedali305/AI-Agent-Test/releases/download/'));
    return { rel };
  } finally { clearTimeout(timer); }
}
ipcMain.handle('check-update', async () => {
  try {
    const { rel, noRelease } = await fetchLatestRelease();
    if (noRelease) return { ok: true, current: app.getVersion(), latest: app.getVersion(), updateAvailable: false, noRelease: true };
    const info = AgentOS.updateFromRelease(app.getVersion(), rel);
    info.asset = AgentOS.selectUpdateAsset(info.assets, process.platform, process.arch);
    info.canAutoUpdate = !!loadAutoUpdater();
    info.packaged = app.isPackaged;
    lastUpdate = info;
    downloadedUpdatePath = ''; autoUpdateDownloaded = false;
    return info;
  } catch (e) { return { ok: false, error: String(e.message || e) }; }
});
ipcMain.handle('download-update', async () => {
  try {
    if (!lastUpdate || !lastUpdate.updateAvailable) return { ok: false, error: 'no-update-checked' };
    const updater = loadAutoUpdater();
    if (updater) {
      try {
        await updater.checkForUpdates();
        await updater.downloadUpdate();
        autoUpdateDownloaded = true;
        return { ok: true, auto: true, version: lastUpdate.latest };
      } catch (e) {
        // Unsigned macOS / metadata problems must not dead-end the user:
        // fall through to the exact GitHub asset download below.
        updateEvent({ type: 'fallback', error: String(e.message || e) });
      }
    }
    const asset = lastUpdate.asset;
    if (!asset || !asset.url) return { ok: false, error: 'no-platform-asset' };
    const dir = path.join(app.getPath('userData'), 'updates');
    fs.mkdirSync(dir, { recursive: true });
    const safeName = path.basename(asset.name).replace(/[^A-Za-z0-9._-]/g, '_');
    const dest = path.join(dir, safeName);
    const part = dest + '.part';
    const res = await fetch(asset.url, { headers: { 'User-Agent': 'Nemo-AI' }, signal: AbortSignal.timeout(900000) });
    if (!res.ok || !res.body) return { ok: false, error: 'GitHub ' + res.status };
    const total = Number(asset.size || res.headers.get('content-length') || 0);
    let transferred = 0; let lastPct = -1;
    const out = fs.createWriteStream(part);
    try {
      for await (const chunk of res.body) {
        transferred += chunk.length;
        if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
        const percent = total ? Math.min(100, Math.round(transferred * 100 / total)) : 0;
        if (percent !== lastPct) { lastPct = percent; updateEvent({ type: 'progress', percent, transferred, total }); }
      }
      await new Promise((resolve, reject) => { out.end(resolve); out.on('error', reject); });
    } catch (e) {
      try { out.destroy(); fs.rmSync(part, { force: true }); } catch (_) {}
      throw e;
    }
    const size = fs.statSync(part).size;
    if (total && size !== total) { fs.rmSync(part, { force: true }); return { ok: false, error: 'size-mismatch' }; }
    fs.renameSync(part, dest);
    downloadedUpdatePath = dest;
    updateEvent({ type: 'downloaded', version: lastUpdate.latest, auto: false, path: dest });
    return { ok: true, auto: false, version: lastUpdate.latest, path: dest, size };
  } catch (e) { updateEvent({ type: 'error', error: String(e.message || e) }); return { ok: false, error: String(e.message || e) }; }
});
ipcMain.handle('install-update', async () => {
  try {
    const updater = loadAutoUpdater();
    if (updater && app.isPackaged && autoUpdateDownloaded) { setImmediate(() => updater.quitAndInstall(false, true)); return { ok: true, auto: true }; }
    if (!downloadedUpdatePath || !fs.existsSync(downloadedUpdatePath)) return { ok: false, error: 'not-downloaded' };
    const err = await shell.openPath(downloadedUpdatePath);
    return err ? { ok: false, error: err } : { ok: true, auto: false, path: downloadedUpdatePath };
  } catch (e) { return { ok: false, error: String(e.message || e) }; }
});
ipcMain.handle('notify', (_e,p={})=>{ try{ if(Notification.isSupported()) new Notification({title:String(p.title||'Nemo AI').slice(0,80),body:String(p.body||'').slice(0,240)}).show(); return {ok:true}; }catch(e){return{ok:false,error:String(e.message||e)};} });
async function approveDevice(detail){
  const c=await dialog.showMessageBox(win,{type:'question',buttons:['Approve','Cancel'],defaultId:1,cancelId:1,title:'Nemo Device Control',message:'Allow Nemo to do this on your device?',detail:String(detail).slice(0,1000)});
  refocusWindow(); return c.response===0;
}
ipcMain.handle('device-action', async (_e,p={})=>{
  const type=String(p.type||'');
  const folders={downloads:app.getPath('downloads'),documents:app.getPath('documents'),desktop:app.getPath('desktop'),pictures:app.getPath('pictures'),home:app.getPath('home')};
  if(type==='open-folder'||type==='open-path'){
    const target=type==='open-folder'?folders[p.folder]:String(p.path||'').replace(/^~/,app.getPath('home'));
    if(!target||!fs.existsSync(target))return{ok:false,error:'path-not-found'};
    const exe=/\.(exe|msi|bat|cmd|ps1|sh|appimage|lnk|scr|hta|vbs|jar|url|com)$/i.test(target);if(!await approveDevice((exe?'WARNING executable file: ':'Open: ')+target))return{ok:false,error:'cancelled'};
    const err=await shell.openPath(target); return err?{ok:false,error:err}:{ok:true,target};
  }
  if(type==='open-app'){
    const cmds=process.platform==='win32'?{vscode:'code',chrome:'chrome',edge:'msedge',firefox:'firefox',notepad:'notepad',calculator:'calc',explorer:'explorer',terminal:'wt',word:'winword',excel:'excel'}:{vscode:'code',chrome:'google-chrome',edge:'microsoft-edge',firefox:'firefox',notepad:'gedit',calculator:'gnome-calculator',explorer:'xdg-open .',terminal:'gnome-terminal',word:'libreoffice --writer',excel:'libreoffice --calc'};
    const cmd=cmds[p.app]; if(!cmd)return{ok:false,error:'unknown-app'};
    if(!await approveDevice('Open app: '+p.app+' ('+cmd+')'))return{ok:false,error:'cancelled'};
    const {exec}=require('child_process');
    return new Promise(resolve=>{let done=false;const child=exec(cmd,{timeout:8000},err=>{if(!done){done=true;resolve(err?{ok:false,error:String(err.message).slice(0,300)}:{ok:true,app:p.app});}});child.on('error',e=>{if(!done){done=true;resolve({ok:false,error:String(e.message).slice(0,300)});}});setTimeout(()=>{if(!done&&child.exitCode===null){done=true;resolve({ok:true,app:p.app,launched:true});}},1500);});
  }
  if(type==='organize'){
    const root=folders[p.folder];if(!root)return{ok:false,error:'unknown-folder'};
    let entries=[]; try{entries=fs.readdirSync(root,{withFileTypes:true}).filter(e=>e.isFile());}catch(e){return{ok:false,error:String(e.message||e)};}
    const plan=entries.slice(0,500).map(e=>({name:e.name,cat:AgentOS.organizeCategory(e.name)}));
    if(!plan.length)return{ok:true,moved:0,root};
    if(!await approveDevice('Organize '+plan.length+' files in '+root+' into Nemo Organized/<category>. Nothing is deleted. Examples:\n'+plan.slice(0,8).map(x=>x.name+' -> '+x.cat).join('\n')))return{ok:false,error:'cancelled'};
    let moved=0;const movedList=[]; for(const item of plan){const destDir=path.join(root,'Nemo Organized',item.cat);fs.mkdirSync(destDir,{recursive:true});let dest=path.join(destDir,item.name);let i=1;while(fs.existsSync(dest)){const ext=path.extname(item.name);dest=path.join(destDir,path.basename(item.name,ext)+' ('+(i++)+')'+ext);}try{fs.renameSync(path.join(root,item.name),dest);moved++;movedList.push({from:item.name,to:dest});}catch(_){}}
    try{fs.writeFileSync(path.join(root,'Nemo Organized','manifest.json'),JSON.stringify({at:new Date().toISOString(),moved:movedList,plan},null,2));}catch(_){}return{ok:true,moved,root};
  }
  return{ok:false,error:'unknown-action'};
});

app.whenReady().then(() => {
  installPermissionHandlers();
  installBrowserGuestHandlers();
  createWindow();
});
app.on('window-all-closed', () => app.quit());

/* OAuth loopback callback (v1.1.1): listens ONLY on 127.0.0.1:8765
   during a user-started connect, verifies state, exchanges the
   code (PKCE + optional client secret for Google Desktop), stores
   the token in userData (never in the repo/chat). */
const http = require('http');
ipcMain.handle('oauth-connect', async (_e, payload = {}) => {
  const { provider, clientId, clientSecret, authUrl, tokenUrl, verifier, state } = payload;
  if (!provider || !clientId || !authUrl || !tokenUrl || !verifier || !state) {
    return { ok: false, code: 'missing-fields' };
  }
  return new Promise((resolve) => {
    let settled = false;
    const server = http.createServer(async (req, res) => {
      try {
        const url = new URL(req.url, 'http://127.0.0.1:8765');
        if (url.pathname !== '/oauth/callback') { res.writeHead(404); res.end(); return; }
        const code = url.searchParams.get('code');
        const returnedState = url.searchParams.get('state');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<h2>Nemo AI</h2><p>Done — you can close this tab and return to Nemo.</p>');
        if (returnedState !== state || !code) return done({ ok: false, code: 'state-mismatch' });
        const body = new URLSearchParams({
          client_id: clientId, code, code_verifier: verifier,
          grant_type: 'authorization_code',
          redirect_uri: 'http://127.0.0.1:8765/oauth/callback',
        });
        if (clientSecret) body.set('client_secret', clientSecret);
        const tokenRes = await fetch(tokenUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
          body: body.toString(), signal: AbortSignal.timeout(20000),
        });
        const tokenJson = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenJson.access_token) {
          return done({ ok: false, code: 'token-exchange-failed', status: tokenRes.status });
        }
        const file = path.join(app.getPath('userData'), 'oauth-tokens.json');
        let all = {};
        try { all = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) {}
        all[provider] = { ...tokenJson, savedAt: new Date().toISOString() };
        fs.writeFileSync(file, JSON.stringify(all, null, 2), { mode: 0o600 });
        done({ ok: true, provider });
      } catch (err) { done({ ok: false, code: 'oauth-failed', message: String(err.message || err) }); }
    });
    const timer = setTimeout(() => done({ ok: false, code: 'oauth-timeout' }), 300000);
    function done(result) {
      if (settled) return; settled = true; clearTimeout(timer);
      try { server.close(); } catch (_) {}
      resolve(result);
    }
    server.on('error', (err) => done({ ok: false, code: 'callback-port-busy', message: String(err.message || err) }));
    server.listen(8765, '127.0.0.1', () => { shell.openExternal(authUrl); });
  });
});
