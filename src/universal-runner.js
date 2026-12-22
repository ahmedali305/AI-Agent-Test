'use strict';
/* Universal code runner (v0.7.5) — main-process side.
   Any existing language: resolve from fence tag or content, find a
   real installed interpreter/compiler (never the WindowsApps Python
   stub), compile+run in a temp dir with timeout/stdin/output caps.
   Missing runtime is never "unsupported": plan() reports install
   command (winget/choco/brew/apt), Docker image, WSL and Judge0
   options; main.js gates install/Docker/WSL/online behind explicit
   approval, and online judge additionally needs privacy consent —
   code leaves the device only then. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const { spawn } = require('child_process');
const Languages = require('./languages.js');

function findExecutable(bin, env, platform) {
  const e = env || process.env;
  const plat = platform || process.platform;
  if (!bin) return null;
  if (plat === 'win32' && /^python3?$/.test(bin)) {
    for (const v of ['313','312','311','310']) {
      for (const cand of [path.join(e.LOCALAPPDATA || '', 'Programs', 'Python', 'Python' + v, 'python.exe'),
        'C:\\Python' + v + '\\python.exe']) {
        try { if (fs.existsSync(cand)) return cand; } catch (_) {}
      }
    }
  }
  const hasSep = bin.includes('/') || bin.includes('\\');
  const exts = plat === 'win32'
    ? String(e.PATHEXT || '.EXE;.CMD;.BAT;.COM').split(';').filter(Boolean)
    : [''];
  const dirs = hasSep ? [''] : String(e.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    for (const ext of exts) {
      const candidate = dir ? path.join(dir, bin + ext.toLowerCase()) : bin;
      const variants = ext && !candidate.toLowerCase().endsWith(ext.toLowerCase())
        ? [candidate, path.join(dir, bin + ext)] : [candidate];
      for (const v of variants) {
        try {
          if (fs.existsSync(v) && fs.statSync(v).isFile()) {
            if (plat === 'win32' && /windowsapps/i.test(v) && /python/i.test(bin)) continue;
            return v;
          }
        } catch (_) {}
      }
    }
  }
  return null;
}
function splitCommand(template) {
  /* Templates are ours (registry), never user input: simple split,
     quoted segments kept together. */
  const parts = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(template))) parts.push(m[1] ?? m[2] ?? m[3]);
  return parts;
}
function fill(template, vars) {
  return template.replace(/\{(file|exe|dir|base|class)\}/g, (_, k) => vars[k] || '');
}
function candidatePlan(candidates, vars, env, platform) {
  for (const tpl of candidates || []) {
    const parts = splitCommand(tpl);
    if (!parts.length) continue;
    const bin = fill(parts[0], vars);
    if (bin === vars.exe) return { bin, args: parts.slice(1).map((p) => fill(p, vars)), template: tpl, selfExe: true };
    const found = findExecutable(bin, env, platform);
    if (found) return { bin: found, args: parts.slice(1).map((p) => fill(p, vars)), template: tpl };
  }
  return null;
}
function varsFor(lang, dir) {
  const base = lang.id === 'java' ? 'Main' : 'main';
  const file = path.join(dir, base + '.' + lang.ext);
  const exe = path.join(dir, process.platform === 'win32' ? 'main.exe' : 'main');
  return { file, exe, dir, base, class: base };
}
/* What can run this language here, right now? */
function plan(lang, opts) {
  const o = opts || {};
  const platform = o.platform || process.platform;
  const env = o.env || process.env;
  const dir = o.dir || os.tmpdir();
  const vars = varsFor(lang, dir);
  const compile = lang.compile.length ? candidatePlan(lang.compile, vars, env, platform) : null;
  const run = candidatePlan(lang.run, vars, env, platform);
  /* Compiler-only languages (rustc/csc/ghc/dmd/scalac/tsc...):
     a compiler alone is enough — after compiling we run the exe /
     jar / class / emitted JS. Script runners remain preferred. */
  const scriptRun = run && !run.selfExe && !/\{exe\}/.test(run.template)
    && !(lang.id === 'typescript' && /main\.js/.test(run.template));
  const needsCompile = lang.compile.length > 0 && !scriptRun;
  /* Post-compile run path must exist too, else plan is dishonest:
     scalac without scala/java, javac without java, erlc without
     erl, nasm without ld -> offer install/Docker/online instead. */
  const postRunBins = { java: ['java'], scala: ['scala', 'java'],
    kotlin: ['java', 'kotlin'], erlang: ['erl'], assembly: ['ld'],
    verilog: ['vvp'], vhdl: ['ghdl'] }[lang.id];
  const postRunOk = !postRunBins
    || postRunBins.some((b) => findExecutable(b, env, platform));
  const local = needsCompile ? Boolean(compile && postRunOk) : Boolean(run);
  const dockerBin = lang.docker ? findExecutable('docker', env, platform) : null;
  const wslBin = platform === 'win32'
    ? findExecutable(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'wsl.exe'), env, platform)
    : null;
  const install = installCommand(lang, platform, env);
  return { lang: lang.id, name: lang.name, kind: lang.kind, local,
    runtime: local ? (compile || run).bin : null,
    compileTemplate: compile && compile.template,
    runTemplate: run && run.template,
    docker: Boolean(dockerBin), dockerImage: lang.docker || '',
    wsl: Boolean(wslBin), judge: Boolean(lang.judge), judgeId: lang.judge || 0,
    install, guidance: Languages.guidance(lang, platform) };
}
function installCommand(lang, platform, env) {
  const plat = platform || process.platform;
  const e = env || process.env;
  if (plat === 'win32') {
    if (lang.install.winget && findExecutable('winget', e, plat)) {
      return { manager: 'winget', bin: 'winget',
        args: ['install', '--id', lang.install.winget, '-e', '--accept-source-agreements', '--accept-package-agreements'],
        display: 'winget install --id ' + lang.install.winget + ' -e' };
    }
    if (lang.install.choco && findExecutable('choco', e, plat)) {
      return { manager: 'choco', bin: 'choco', args: ['install', lang.install.choco, '-y'],
        display: 'choco install ' + lang.install.choco + ' -y' };
    }
    if (lang.install.winget) return { manager: 'winget', bin: 'winget',
      args: ['install', '--id', lang.install.winget, '-e', '--accept-source-agreements', '--accept-package-agreements'],
      display: 'winget install --id ' + lang.install.winget + ' -e', managerMissing: true };
    return null;
  }
  if (plat === 'darwin' && lang.install.brew) {
    return { manager: 'brew', bin: 'brew', args: ['install', lang.install.brew],
      display: 'brew install ' + lang.install.brew,
      managerMissing: !findExecutable('brew', e, plat) };
  }
  if (lang.install.apt) {
    return { manager: 'apt', bin: 'sudo', args: ['apt-get', 'install', '-y', lang.install.apt],
      display: 'sudo apt install ' + lang.install.apt };
  }
  return null;
}
function runProcess(bin, args, opts) {
  const o = opts || {};
  return new Promise((resolve) => {
    let out = ''; let err = ''; let settled = false;
    let child;
    try {
      /* Windows .cmd/.bat shims (ts-node, sass...) cannot spawn
         directly on patched Node/Electron (EINVAL): go via cmd.exe. */
      const isCmdShim = process.platform === 'win32' && /\.(cmd|bat)$/i.test(bin);
      const spawnBin = isCmdShim ? (process.env.ComSpec || 'cmd.exe') : bin;
      const spawnArgs = isCmdShim ? ['/d', '/s', '/c', bin, ...args] : args;
      child = spawn(spawnBin, spawnArgs, { cwd: o.cwd || os.tmpdir(),
        env: { ...process.env, ...(o.env || {}) },
        timeout: o.timeout || 10000, windowsHide: true });
    } catch (e) { resolve({ ok: false, output: '', error: String(e.message || e) }); return; }
    const done = (r) => { if (!settled) { settled = true; resolve(r); } };
    child.stdout.on('data', (d) => { out = (out + d).slice(0, 64000); });
    child.stderr.on('data', (d) => { err = (err + d).slice(0, 64000); });
    child.on('error', (e) => done({ ok: false, output: out, error: String(e.message || e) }));
    child.on('close', (code, signal) => {
      if (/Python was not found|run without arguments to install/i.test(out + err)) {
        return done({ ok: false, output: '', error: 'windowsapps-stub', stub: true });
      }
      done({ ok: code === 0, output: out.slice(0, 16000),
        error: code === 0 ? undefined
          : (err.slice(0, 4000) || ('exit ' + (signal || code))),
        exitCode: code });
    });
    child.stdin.on('error', () => {}); // EPIPE: child exited early
    if (o.stdin != null) { try { child.stdin.write(String(o.stdin)); } catch (_) {} }
    try { child.stdin.end(); } catch (_) {}
  });
}
async function runLocal(lang, code, opts) {
  const o = opts || {};
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nemo-run-'));
  try {
    const vars = varsFor(lang, dir);
    /* Java: file must match the public class name. */
    if (lang.id === 'java') {
      const m = /public\s+class\s+(\w+)/.exec(code);
      if (m) { vars.base = m[1]; vars.class = m[1]; vars.file = path.join(dir, m[1] + '.java'); }
    }
    fs.writeFileSync(vars.file, code, 'utf8');
    const p = plan(lang, { dir });
    if (!p.local) return { ok: false, missing: true, plan: p,
      error: 'runtime-missing', guidance: p.guidance };
    const timeout = Math.min(60000, Math.max(1000, o.timeout || 15000));
    if (p.compileTemplate) {
      const c = candidatePlan(lang.compile, vars);
      const compiled = await runProcess(c.bin, c.args, { cwd: dir, timeout });
      if (!compiled.ok) return { ...compiled, stage: 'compile', lang: lang.id, runtime: c.bin };
      if (lang.id === 'assembly') {
        const ld = findExecutable('ld');
        if (!ld) return { ok: false, stage: 'compile', lang: lang.id,
          error: 'nasm assembled main.o but no linker (ld) found', guidance: p.guidance };
        const linked = await runProcess(ld, [path.join(dir, 'main.o'), '-o', vars.exe],
          { cwd: dir, timeout });
        if (!linked.ok) return { ...linked, stage: 'compile', lang: lang.id, runtime: ld };
      }
      /* Java runs the class, not the file, after compiling. */
      if (lang.id === 'scala') {
        const scalaBin = findExecutable('scala');
        const javaBin = findExecutable('java');
        const classMatch = /object\s+(\w+)/.exec(code);
        const cls = classMatch ? classMatch[1] : 'Main';
        if (scalaBin) {
          const ran = await runProcess(scalaBin, ['-cp', dir, cls],
            { cwd: dir, timeout, stdin: o.stdin });
          return { ...ran, stage: 'run', lang: lang.id, runtime: scalaBin };
        }
        if (javaBin) {
          const ran = await runProcess(javaBin, ['-cp', dir, cls],
            { cwd: dir, timeout, stdin: o.stdin });
          return { ...ran, stage: 'run', lang: lang.id, runtime: javaBin };
        }
        return { ok: false, missing: true, plan: p, error: 'runtime-missing', guidance: p.guidance };
      }
      if (lang.id === 'erlang') {
        const erlBin = findExecutable('erl');
        const modMatch = /-module\s*\(\s*(\w+)\s*\)/.exec(code);
        const mod = modMatch ? modMatch[1] : 'main';
        if (!erlBin) return { ok: false, missing: true, plan: p, error: 'runtime-missing', guidance: p.guidance };
        const ran = await runProcess(erlBin,
          ['-noshell', '-pa', dir, '-s', mod, 'main', '-s', 'init', 'stop'],
          { cwd: dir, timeout, stdin: o.stdin });
        return { ...ran, stage: 'run', lang: lang.id, runtime: erlBin };
      }
      if (lang.id === 'java') {
        const javaBin = findExecutable('java');
        if (!javaBin) return { ok: false, missing: true, plan: p, error: 'runtime-missing', guidance: p.guidance };
        const ran = await runProcess(javaBin, ['-cp', dir, vars.class],
          { cwd: dir, timeout, stdin: o.stdin });
        return { ...ran, stage: 'run', lang: lang.id, runtime: javaBin };
      }
      if (lang.id === 'kotlin' && /app\.jar/.test(p.compileTemplate)) {
        const javaBin = findExecutable('java');
        if (javaBin) {
          const ran = await runProcess(javaBin, ['-jar', path.join(dir, 'app.jar')],
            { cwd: dir, timeout, stdin: o.stdin });
          return { ...ran, stage: 'run', lang: lang.id, runtime: javaBin };
        }
      }
    }
    let r = candidatePlan(lang.run, vars);
    if ((!r || r.selfExe) && fs.existsSync(vars.exe)) {
      r = { bin: vars.exe, args: [], template: '{exe}' };
    }
    if (lang.id === 'typescript' && p.compileTemplate) {
      const nodeBin = findExecutable('node');
      if (nodeBin && fs.existsSync(path.join(dir, 'main.js'))) {
        r = { bin: nodeBin, args: [path.join(dir, 'main.js')], template: 'node {dir}/main.js' };
      }
    }
    if (!r) return { ok: false, missing: true, plan: p, error: 'runtime-missing', guidance: p.guidance };
    const ran = await runProcess(r.bin, r.args, { cwd: dir, timeout, stdin: o.stdin });
    if (ran.stub) return { ok: false, missing: true, plan: p, error: 'runtime-missing', guidance: p.guidance };
    return { ...ran, stage: 'run', lang: lang.id, runtime: r.bin };
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
  }
}
function shellQuote(s) { return "'" + String(s).replace(/'/g, "'\\''") + "'"; }
async function runDocker(lang, code, opts) {
  const o = opts || {};
  if (!lang.docker) return { ok: false, error: 'no Docker image known for ' + lang.name };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nemo-docker-'));
  try {
    const vars = varsFor(lang, '/work');
    fs.writeFileSync(path.join(dir, path.basename(vars.file)), code, 'utf8');
    const steps = [];
    if (lang.compile.length) {
      const c = splitCommand(lang.compile[0]).map((p) => fill(p, vars));
      steps.push(c.map(shellQuote).join(' '));
    }
    const runTpl = lang.id === 'java' ? 'java -cp /work ' + vars.class
      : (lang.run[0] || '{exe}');
    steps.push(splitCommand(runTpl).map((p) => fill(p, vars)).map(shellQuote).join(' '));
    const docker = findExecutable('docker');
    if (!docker) return { ok: false, missing: true, error: 'Docker is not installed', guidance: 'Install Docker Desktop, or use install/online options.' };
    const ran = await runProcess(docker,
      ['run', '--rm', '-i', '--network', 'none', '--memory', '512m',
        '-v', dir + ':/work', '-w', '/work', lang.docker, 'sh', '-c', steps.join(' && ')],
      { timeout: Math.min(120000, o.timeout || 60000), stdin: o.stdin });
    return { ...ran, stage: 'docker', lang: lang.id, runtime: 'docker ' + lang.docker };
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
  }
}
function wslPath(winPath) {
  const m = /^([a-zA-Z]):\\(.*)$/.exec(winPath);
  if (!m) return winPath.replace(/\\/g, '/');
  return '/mnt/' + m[1].toLowerCase() + '/' + m[2].replace(/\\/g, '/');
}
async function runWsl(lang, code, opts) {
  const o = opts || {};
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nemo-wsl-'));
  try {
    const vars = varsFor(lang, dir);
    fs.writeFileSync(vars.file, code, 'utf8');
    const wvars = { ...vars, file: wslPath(vars.file), exe: wslPath(vars.exe), dir: wslPath(dir) };
    const steps = [];
    if (lang.compile.length) steps.push(splitCommand(lang.compile[0]).map((p) => fill(p, wvars)).map(shellQuote).join(' '));
    const runTpl = lang.id === 'java' ? 'java -cp ' + wvars.dir + ' ' + vars.class : (lang.run[0] || '{exe}');
    steps.push(splitCommand(runTpl).map((p) => fill(p, wvars)).map(shellQuote).join(' '));
    const wsl = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'wsl.exe');
    const ran = await runProcess(wsl, ['-e', 'bash', '-lc', steps.join(' && ')],
      { timeout: Math.min(120000, o.timeout || 60000), stdin: o.stdin });
    return { ...ran, stage: 'wsl', lang: lang.id, runtime: 'WSL' };
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
  }
}
/* Online judge: ONLY with explicit consent — code leaves device. */
function runOnline(lang, code, opts) {
  const o = opts || {};
  if (!o.onlineConsent) {
    return Promise.resolve({ ok: false, error: 'online-consent-required',
      guidance: 'Online run sends your code to Judge0 (ce.judge0.com). It runs only after you explicitly agree.' });
  }
  if (!lang.judge) return Promise.resolve({ ok: false, error: 'no online judge for ' + lang.name });
  const body = JSON.stringify({
    source_code: Buffer.from(code, 'utf8').toString('base64'),
    language_id: lang.judge,
    stdin: Buffer.from(String(o.stdin || ''), 'utf8').toString('base64'),
  });
  return new Promise((resolve) => {
    const req = https.request({
      hostname: 'ce.judge0.com', path: '/submissions?base64_encoded=true&wait=true',
      method: 'POST', timeout: 30000,
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    }, (res) => {
      let data = '';
      res.on('data', (d) => { data += d; });
      res.on('end', () => {
        try {
          const j = JSON.parse(data);
          const dec = (x) => (x ? Buffer.from(x, 'base64').toString('utf8') : '');
          const out = dec(j.stdout); const err = dec(j.stderr) || dec(j.compile_output);
          const ok = j.status && j.status.id === 3;
          resolve({ ok, output: out.slice(0, 16000),
            error: ok ? undefined : (err.slice(0, 4000) || (j.status && j.status.description) || 'judge error'),
            stage: 'online', lang: lang.id, runtime: 'Judge0 online' });
        } catch (e) { resolve({ ok: false, error: 'online judge bad reply: ' + e.message }); }
      });
    });
    req.on('timeout', () => { req.destroy(); resolve({ ok: false, error: 'online judge timeout' }); });
    req.on('error', (e) => resolve({ ok: false, error: 'online judge unreachable: ' + e.message }));
    req.end(body);
  });
}
async function installRuntime(lang, opts) {
  const cmd = installCommand(lang, (opts || {}).platform);
  if (!cmd) return { ok: false, error: 'no known installer for ' + lang.name, guidance: Languages.guidance(lang, process.platform) };
  if (cmd.managerMissing) return { ok: false, error: cmd.manager + ' is not installed', guidance: 'Install ' + cmd.manager + ' first, then run: ' + cmd.display };
  const bin = findExecutable(cmd.bin) || cmd.bin;
  const ran = await runProcess(bin, cmd.args, { timeout: 600000 });
  if (ran.ok) await refreshWindowsPath();
  return { ...ran, stage: 'install', runtime: cmd.display };
}
/* Markup/data languages: preview or validate instead of executing. */
function runMarkup(lang, code) {
  if (lang.id === 'json') {
    try { JSON.parse(code); return { ok: true, output: '✅ Valid JSON', stage: 'validate', lang: lang.id }; }
    catch (e) { return { ok: false, output: '', error: 'Invalid JSON: ' + e.message, stage: 'validate', lang: lang.id }; }
  }
  if (lang.kind === 'markup' || lang.kind === 'data') {
    return { ok: true, preview: true, output: '👁 Preview opened in the side panel (' + lang.name + ')',
      stage: 'preview', lang: lang.id };
  }
  return null;
}
async function refreshWindowsPath() {
  if (process.platform !== 'win32') return;
  const reg = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe');
  const paths = [];
  for (const key of ['HKCU\\Environment',
    'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment']) {
    const r = await runProcess(reg, ['query', key, '/v', 'Path'], { timeout: 5000 });
    const m = /Path\s+REG_(?:EXPAND_)?SZ\s+(.+)/.exec(r.output || '');
    if (m) paths.push(m[1].trim());
  }
  if (paths.length) {
    const expanded = paths.join(';').replace(/%([^%]+)%/g,
      (_, name) => process.env[name] || '');
    process.env.PATH = expanded + ';' + (process.env.PATH || '');
  }
}
module.exports = { findExecutable, refreshWindowsPath, splitCommand, plan, installCommand,
  runLocal, runDocker, runWsl, runOnline, installRuntime, runMarkup,
  runProcess, varsFor, wslPath };
