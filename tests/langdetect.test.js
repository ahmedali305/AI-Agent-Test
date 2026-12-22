'use strict';
const assert = require('assert');
const L = require('../src/langdetect.js');
let n = 0;
function eq(text, lang) {
  const d = L.detect(text);
  assert.strictEqual(d && d.lang, lang, `${text} -> ${lang}, got ${d && d.lang}`);
  n += 1;
}
// Every UI language + common others, from the typed text alone.
eq('اشرح لي الـflexbox ببساطة لو سمحت', 'ar');
eq('عايز اعرف ازاي اعمل responsive design في الـCSS', 'ar'); // mixed tech -> Arabic
eq('ازاي اصلح الـbug ده في الكود؟', 'ar');
eq('Please explain how flexbox works in CSS', 'en');
eq('What is the capital of France and why is it famous?', 'en');
eq("Explique-moi comment fonctionne le flexbox, s'il te plaît", 'fr');
eq('Quelle est la capitale de la France et pourquoi est-elle célèbre ?', 'fr');
eq('Explícame cómo funciona flexbox por favor', 'es');
eq('Erkläre mir bitte, wie Flexbox funktioniert', 'de');
eq('Spiegami come funziona flexbox per favore', 'it');
eq('Flexbox nasıl çalışır açıklar mısın lütfen', 'tr');
eq('Объясни мне, как работает flexbox', 'ru');
eq('flexboxの仕組みを教えてください', 'ja');
eq('请解释一下 flexbox 是如何工作的', 'zh');
eq('flexbox가 어떻게 작동하는지 설명해 주세요', 'ko');
eq('Explica-me como funciona o flexbox por favor', 'pt');
eq('مرحبا', 'ar'); eq('Bonjour', 'fr'); eq('Hola', 'es');
eq('Hallo', 'de'); eq('Ciao', 'it'); eq('Merhaba', 'tr');
eq('Olá', 'pt'); eq('Hello', 'en');
// Explicit override wins over typed language.
eq('رد بالإنجليزي: اشرح الفليكس بوكس', 'en');
eq('reply in French please: explain flexbox', 'fr');
eq('اكتب بالفرنساوي عن باريس', 'fr');
// Short/ambiguous -> last user language, never UI.
assert.strictEqual(L.detect('ok'), null); n += 1;
assert.strictEqual(L.detect('👍'), null); n += 1;
assert.strictEqual(L.detect('flexbox'), null); n += 1;
assert.strictEqual(L.resolve('ok', 'fr').lang, 'fr'); n += 1;
assert.strictEqual(L.resolve('👍', 'ar').lang, 'ar'); n += 1;
assert.strictEqual(L.resolve('ok', null).lang, 'ar'); n += 1; // Ahmed default, not UI
// Direction per reply language.
assert.strictEqual(L.dirFor('ar'), 'rtl'); n += 1;
assert.strictEqual(L.dirFor('fr'), 'ltr'); n += 1;
assert.strictEqual(L.dirFor('he'), 'rtl'); n += 1;
// Instruction pins the detected language explicitly.
assert.ok(L.instructionFor('fr').includes('ONLY in French')); n += 1;
assert.ok(L.instructionFor('ar').includes('ONLY in Arabic')); n += 1;
// Short English imperatives (Ahmed live: «create dog cat» -> Spanish reply)
assert.strictEqual(L.detect('create dog cat').lang, 'en'); n += 1;
assert.strictEqual(L.detect('make coffee').lang, 'en'); n += 1;
assert.strictEqual(L.detect('draw cat').lang, 'en'); n += 1;
console.log(`langdetect: ${n} checks passed`);
