'use strict';
const assert = require('assert');
const { PERSONA, looksLikeCode, isCodeRequest } = require('../src/code-agent.js');

let passed = 0;
function ok(name, fn) { fn(); passed++; console.log('ok -', name); }

ok('persona covers all languages + clean code + formats', () => {
  for (const w of ['Fortran', 'COBOL', 'Assembly', 'Rust', 'Haskell', 'CLEAN CODE',
    'PROBLEM SOLVING', 'CODE REVIEW', 'VERIFY BEFORE SENDING', 'complexity']) {
    assert.ok(PERSONA.includes(w), 'missing: ' + w);
  }
});
ok('detects fenced code block', () => assert.ok(looksLikeCode('شوف ده ```js\nlet x=1\n```')));
ok('detects raw code without fences', () => assert.ok(looksLikeCode('def solve(n):\n    return n*2')));
ok('detects error messages', () => assert.ok(looksLikeCode('TypeError: undefined is not a function')));
ok('detects SQL', () => assert.ok(looksLikeCode('SELECT name FROM users WHERE id=1')));
ok('plain chat is not code', () => assert.ok(!looksLikeCode('إيه حالة الجهاز؟')));
ok('code requests by keyword (Arabic + language names)', () => {
  assert.ok(isCodeRequest('حل مسألة على Codeforces'));
  assert.ok(isCodeRequest('اكتب لي كود Rust'));
  assert.ok(!isCodeRequest('اشرح لي الفيزياء'));
});
ok('ordinary prose is not stolen by substrings/punctuation', () => {
  // Regression cases from the v0.4.0 review: none may route to code.
  for (const s of [
    'what is trust in relationships?',   // rust inside trust
    'evaluation of the project',         // lua inside evaluation
    'decode this message',               // code inside decode
    'I saw an error in the report',      // bare error, no code context
    'the price is 5;',                   // bare semicolon, no code syntax
  ]) {
    assert.ok(!isCodeRequest(s), 'false positive: ' + s);
    assert.ok(!looksLikeCode(s), 'looksLikeCode false positive: ' + s);
  }
});
ok('standalone language names and symbols still detected', () => {
  assert.ok(isCodeRequest('teach me Rust'));
  assert.ok(isCodeRequest('Lua tables explained'));
  assert.ok(isCodeRequest('write code for sorting'));
  assert.ok(isCodeRequest('C++ templates'));
  assert.ok(isCodeRequest('C++17 features'));
  assert.ok(isCodeRequest('C# async await'));
  assert.ok(isCodeRequest('SQL joins'));
});
ok('real errors and code lines still detected', () => {
  assert.ok(looksLikeCode('Traceback (most recent call last):'));
  assert.ok(looksLikeCode('I got an error in my Python code'));
  assert.ok(looksLikeCode('x = 5;'));
  assert.ok(looksLikeCode('if (ready) {'));
  assert.ok(looksLikeCode('SELECT name FROM users WHERE id=1'));
});

console.log(`\n${passed}/10 code-agent tests passed`);
