const assert = require('assert');
const R = require('../src/regen.js');
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

ok(R.similarity('الكلب بيجري في الحديقة', 'الكلب بيجري في الحديقة') === 1, 'identical = 1');
ok(R.isNearIdentical('الكلب بيجري في الحديقة بسرعة كبيرة', 'الكلب بيجري في الحديقة بسرعة كبيرة جدا'), 'near identical');
ok(!R.isNearIdentical('الكلب بيجري في الحديقة', 'القطة نائمة على الكنبة طوال اليوم'), 'different not identical');
ok(R.similarity('', '') === 1, 'both empty');
ok(R.similarity('abc', '') === 0, 'one empty');

const v = R.variationInstruction('Arabic', 'رد قديم', false);
ok(v.includes('ONLY in Arabic'), 'language pinned by name');
ok(v.includes('DIFFERENT wording'), 'variation asked');
ok(v.includes('رد قديم'), 'previous included');
ok(R.variationInstruction('Arabic', 'x', true).includes('too similar'), 'strong variant');

ok(R.regenTemperature('general', false) > 0.3, 'regen hotter than normal');
ok(R.regenTemperature('general', true) > R.regenTemperature('general', false), 'strong hotter');
ok(R.regenTemperature('code', false) < R.regenTemperature('general', false), 'code cooler');

ok(R.freshSeed(42, () => 0.000000042) !== 42, 'seed guaranteed different');
ok(R.freshSeed(null, () => 0.5) === 500000000, 'seed from random');

console.log(`regen.test.js: ${n} checks passed`);
