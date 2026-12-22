'use strict';
/* Code sandbox worker (v0.7.1): JS in a vm context with NO host
   objects leaked (console is created inside the context) and code
   generation from strings disabled — Function-constructor escape
   to process/require is blocked. Hard timeout, captured console. */
const vm = require('vm');
process.on('unhandledRejection', () => {});
process.on('uncaughtException', () => {});
function send(msg) { if (typeof process.send === 'function') process.send(msg); }
function runJs(code) {
  const context = vm.createContext(Object.create(null), {
    codeGeneration: { strings: false, wasm: false },
  });
  try {
    vm.runInContext(
      'globalThis.__lines = [];' +
      'globalThis.console = { log: (...a) => { __lines.push(a.map(String).join(" ")); },' +
      ' error: (...a) => { __lines.push(a.map(String).join(" ")); },' +
      ' warn: (...a) => { __lines.push(a.map(String).join(" ")); } };',
      context, { timeout: 1000 });
    const script = new vm.Script(String(code || ''), { filename: 'nemo-sandbox.js',
      importModuleDynamically: () => { throw new Error('imports are not allowed in the sandbox'); } });
    const result = script.runInContext(context, { timeout: 3000 });
    const lines = vm.runInContext('__lines', context) || [];
    if (result !== undefined) lines.push(String(result));
    return { ok: true, output: lines.join('\n').slice(0, 8000) };
  } catch (err) {
    let lines = [];
    try { lines = vm.runInContext('__lines', context) || []; } catch (_) {}
    return { ok: false, output: lines.join('\n').slice(0, 8000),
      error: String(err && err.message || err).slice(0, 1000) };
  }
}
if (typeof process.send === 'function') {
  process.on('message', (msg) => {
    if (!msg || msg.id === undefined) return;
    send({ id: msg.id, ...runJs(msg.code) });
  });
}
module.exports = { runJs };
