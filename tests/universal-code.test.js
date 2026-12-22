'use strict';
/* v0.7.5: universal languages + code review/clean/fix-diff. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const L = require('../src/languages.js');
const U = require('../src/universal-runner.js');
const R = require('../src/code-review.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const pass = (name) => { n += 1; console.log(`ok ${n} - ${name}`); };

assert.ok(L.count >= 100, 'registry 100+ languages: ' + L.count);
const ids = L.LANGS.map((x) => x.id);
assert.strictEqual(new Set(ids).size, ids.length, 'unique ids');
for (const tag of ['python','c++','c#','golang','rs','kt','ts','sh','ps1','sql','html','cobol','fortran','solidity','zig','nim','crystal','haskell','erlang','elixir','clojure','lua','perl','php','ruby','swift','dart','scala','groovy','julia','r']) {
  assert.ok(L.byTag(tag), 'tag ' + tag);
}
pass('registry ' + L.count + ' languages, aliases resolve');

// Content detection, unlabeled + mislabeled
const cases = [
  ['def f():\n    print(1)', 'python'],
  ['public class Main { public static void main(String[] a) { System.out.println(1); } }', 'java'],
  ['fn main() { println!("hi"); }', 'rust'],
  ['package main\nimport "fmt"\nfunc main() { fmt.Println(1) }', 'go'],
  ['#include <stdio.h>\nint main() { printf("hi"); return 0; }', 'c'],
  ['SELECT id FROM users WHERE id = 1', 'sql'],
  ['<?php echo "hi";', 'php'],
  ['console.log(42); const x = 1;', 'javascript'],
  ['<!DOCTYPE html><html><body>hi</body></html>', 'html'],
];
for (const [code, id] of cases) {
  const r = L.resolve('', code);
  assert.strictEqual(r.lang && r.lang.id, id, 'detect ' + id + ' got ' + (r.lang && r.lang.id));
}
assert.strictEqual(L.resolve('unknownlang', 'fn main(){println!("x");}').lang.id, 'rust');
assert.strictEqual(L.resolve('python', 'console.log(1)').lang.id, 'python', 'explicit tag wins');
pass('content detection + tag priority');

// Guidance for missing runtime: install/docker/online, never unsupported
const go = L.byTag('go');
const gWin = L.guidance(go, 'win32');
assert.ok(/winget/.test(gWin) && /Docker/.test(gWin) && /WSL/.test(gWin) && /Judge0/.test(gWin), gWin);
assert.ok(/apt/.test(L.guidance(go, 'linux')));
assert.ok(/brew/.test(L.guidance(go, 'darwin')));
pass('missing-runtime guidance per platform');

// Plan + install command construction
const plan = U.plan(go, { platform: 'win32', env: { PATH: '', PATHEXT: '.EXE' } });
assert.strictEqual(plan.local, false);
assert.ok(plan.install && plan.install.manager === 'winget');
assert.ok(plan.judge && plan.dockerImage);
pass('plan reports install/docker/judge options');

// Online judge consent guard — no consent, no send
(async () => {
  const denied = await U.runOnline(go, 'package main', {});
  assert.strictEqual(denied.error, 'online-consent-required');
  pass('online judge blocked without consent');

  // Live local runs for whatever runtimes exist here
  const samples = [
    ['python', 'print(6*7)', '42'],
    ['javascript', 'console.log(6*7)', '42'],
    ['c', '#include <stdio.h>\nint main(){printf("%d",42);return 0;}', '42'],
    ['perl', 'print 6*7', '42'],
    ['sql', 'SELECT 6*7;', '42'],
    ['bash', 'echo $((6*7))', '42'],
  ];
  let ran = 0;
  for (const [tag, code, expect] of samples) {
    const lang = L.byTag(tag);
    if (!U.plan(lang).local) continue;
    const r = await U.runLocal(lang, code, {});
    assert.ok(r.ok, tag + ' run: ' + (r.error || ''));
    assert.ok(r.output.includes(expect), tag + ' output ' + r.output);
    ran += 1;
  }
  assert.ok(ran >= 3, 'at least 3 live runtimes, got ' + ran);
  pass('live local runs (' + ran + ' languages here)');

  // Compile error surfaces with stage
  if (U.plan(L.byTag('c')).local) {
    const bad = await U.runLocal(L.byTag('c'), 'int main( { return; }', {});
    assert.ok(!bad.ok && bad.stage === 'compile', 'compile stage');
    pass('compile errors reported');
  }

  // Markup/data validation
  assert.ok(U.runMarkup(L.byTag('json'), '{"a":1}').ok);
  assert.ok(!U.runMarkup(L.byTag('json'), '{bad').ok);
  assert.ok(U.runMarkup(L.byTag('html'), '<p>hi</p>').preview);
  pass('markup preview / JSON validation');

  // Code review diagnostics: where + fix suggestion ar/en
  const issues = R.analyze('javascript', 'var x = 1;\nif (x == 1) { debugger; }\n');
  const codes = issues.map((i) => i.code);
  assert.ok(codes.includes('var') && codes.includes('eqeq') && codes.includes('debugger'), codes.join(','));
  assert.ok(issues.every((i) => i.line >= 1 && i.fix && i.fixAr && i.messageAr));
  const py = R.analyze('python', 'def f(a=[]):\n\tprint "hi"\n');
  assert.ok(py.some((i) => i.code === 'mutable-default'));
  assert.ok(py.some((i) => i.code === 'py2-print'));
  const unclosed = R.analyze('javascript', 'function f() {\n  return 1;\n');
  assert.ok(unclosed.some((i) => i.code === 'unclosed' && i.line === 1));
  pass('diagnostics with line + bilingual fix suggestions');

  // Clean code + diff
  const cleaned = R.cleanCode('javascript', 'var x = 1;  \nif (x == 1) {}\ndebugger;\n\n\n\n');
  assert.ok(!/\bvar\b/.test(cleaned) && cleaned.includes('===') && !/debugger/.test(cleaned));
  const diff = R.diffLines('a\nb\nc', 'a\nB\nc\nd');
  assert.ok(diff.some((o) => o.type === 'del' && o.text === 'b'));
  assert.ok(diff.some((o) => o.type === 'add' && o.text === 'B'));
  assert.ok(diff.some((o) => o.type === 'same' && o.text === 'a'));
  pass('clean code + line diff');

  // Runtime error location parsing
  assert.deepStrictEqual(
    (() => { const r = R.parseRuntimeError('python', 'Traceback\n  File "main.py", line 7, in <module>\nNameError'); return [r.line, r.col]; })(),
    [7, 1]);
  assert.strictEqual(R.parseRuntimeError('c', 'main.c:4:9: error: expected ;').line, 4);
  pass('runtime error line:col parsing');

  assert.ok(R.wantsClean('نضف الكود ده') && R.wantsClean('clean code please'));
  assert.ok(R.wantsReview('راجع الكود وشوف الأخطاء') && R.wantsReview('fix the code'));
  pass('clean/review intent ar/en');

  // Wiring: main/renderer/index
  const main = read('main.js'); const app = read('src/app.js');
  const html = read('src/index.html'); const preload = read('preload.js');
  assert.ok(main.includes("require('./src/universal-runner.js')"));
  assert.ok(!main.includes("error: 'unsupported language'"), 'no unsupported-language dead end');
  assert.ok(main.includes('onlineConsent: true') && /sends code to Judge0/.test(main));
  assert.ok(main.includes('Install ') && main.includes('Run in Docker') && main.includes('Run in WSL'));
  assert.ok(preload.includes('code-languages'));
  assert.ok(html.includes('languages.js') && html.includes('code-review.js') && html.includes('id="reviewPane"'));
  assert.ok(app.includes('openCodeReview') && app.includes('fixAndVerify') && app.includes('diffLines'));
  assert.ok(read('src/i18n.js').includes('لو عملت كذا هتبقى صح') && app.includes("rt('ifYouDoThis')"));
  assert.ok(app.includes("lang.startsWith('lang:')"), 'terminal any-language selector');
  pass('main/renderer wiring, consent + install/docker/wsl routes');

  // Review blockers regression
  assert.ok(!main.includes('payload.approved') && !main.includes('payload.route'),
    'approval never trusted from renderer');
  const cleanedStr = R.cleanCode('javascript', 'let s = "a == b"; var x = 1;');
  assert.ok(cleanedStr.includes('"a == b"') && cleanedStr.includes('let x'), cleanedStr);
  assert.strictEqual(R.analyze('javascript', '// var x == debugger').length, 0, 'comments not flagged');
  assert.strictEqual(R.parseRuntimeError('python',
    'File "a.py", line 10, in <module>\nFile "a.py", line 3, in f\nNameError').line, 3);
  assert.notStrictEqual(L.byTag('julia').judge, L.byTag('swift').judge, 'no judge id collision');
  const epipe = await U.runProcess(process.execPath, ['-e', 'process.exit(0)'],
    { stdin: 'x'.repeat(200000) });
  assert.ok(epipe.ok, 'EPIPE survived');
  pass('review blockers: approval, string-safe clean, comments, traceback, judge, EPIPE');

  // Round-3: plan honesty + multiline masking
  const fsx = require('fs'); const osx = require('os');
  const fake = fsx.mkdtempSync(path.join(osx.tmpdir(), 'nemo-fakebin-'));
  for (const b of ['scalac','javac','erlc','nasm','iverilog']) {
    fsx.writeFileSync(path.join(fake, b), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  }
  for (const id of ['scala','java','erlang','assembly','verilog']) {
    assert.strictEqual(U.plan(L.byTag(id), { env: { PATH: fake } }).local, false,
      id + ' compiler-only without run path is not local');
  }
  assert.ok(R.cleanCode('javascript', 'let s=`a\nvar x == 1\n`;').includes('var x == 1'));
  assert.ok(R.cleanCode('javascript', 'let r=/a==b/;').includes('/a==b/'));
  assert.ok(R.cleanCode('python', 's="""print hello"""').includes('print hello'));
  assert.strictEqual(R.analyze('javascript', '/* var x == debugger */').length, 0);
  pass('plan honesty + multiline template/regex/triple-quote masking');

  assert.ok(R.cleanCode('python', 's="""a\n\n\nb"""\nprint(1)').includes('b"""\nprint(1)'));
  assert.ok(R.cleanCode('javascript', 'const s=`a\n\n\nb`\nvar z=1;').includes('b`\nlet z=1;'));
  assert.ok(R.cleanCode('javascript', 'function f(s){return /a==b/.test(s);}').includes('/a==b/'));
  assert.ok(R.cleanCode('javascript', 'const f=(s)=>/a==b/.test(s);').includes('/a==b/'));
  pass('clean blank-line glue + regex after return/arrow');
  console.log(`universal-code: ${n} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
