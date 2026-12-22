'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const M = require('../src/math-physics.js');
const E = require('../src/encyclopedia.js');
const CA = require('../src/code-agent.js');
const Experts = require('../src/experts.js');
let n = 0; const pass = (name) => { n += 1; console.log(`ok ${n} - ${name}`); };

assert.strictEqual(M.solveDeterministic('حل x^2-5x+6=0').answer, '3 ، 2');
assert.strictEqual(M.solveDeterministic('حل 2x+4=10').answer, '3');
assert.strictEqual(M.solveDeterministic('مشتقة 3x^2+2x').answer, '6x + 2');
assert.ok(M.solveDeterministic('تكامل x^2').answer.includes('x^3'));
assert.strictEqual(M.solveDeterministic('احسب قوة m=5 a=3').answer, '15 N');
assert.strictEqual(M.solveDeterministic('احسب 12*(3+4)^2').answer, '588');
assert.ok(M.formatSolution(M.solveDeterministic('حل x^2-5x+6=0')).includes('التحقق بالتعويض'));
assert.strictEqual(M.evalExpr('2+3*4'), 14);
assert.strictEqual(M.evalExpr('alert(1)'), null, 'no eval injection');
pass('deterministic solve step-by-step + verification');

assert.ok(M.isMathPhysicsProblem('مسألة فيزياء صعبة'));
assert.ok(M.isStuck('أنا واقف ومش عارف أحلها'));
const helpers = Experts.planHelpers('مسألة رياضيات وفيزياء صعبة');
for (const id of ['research', 'verify', 'math', 'physics', 'code']) {
  assert.ok(helpers.some((h) => h.id === id), id);
}
assert.ok(M.SOURCES.some((s) => s.url.includes('openstax.org')));
assert.ok(M.PERSONA.includes('VERIFY with code') && M.PERSONA.includes('sympy'));
pass('stuck -> helper agents search trusted books + code verify');

for (const [q, id] of [['اشرح الكيمياء العضوية', 'chemistry'], ['أحياء ووراثة', 'biology'],
  ['إعراب الجملة العربية', 'arabic'], ['english grammar tenses', 'english'],
  ['قواعد اللغة الفرنسية', 'french'], ['German grammar cases', 'german'],
  ['تعلم لغة ياباني', 'languages'], ['تاريخ مصر الفرعوني', 'history'],
  ['جغرافيا ومناخ', 'geography'], ['فلسفة ومنطق', 'philosophy'],
  ['علم نفس السلوك', 'psychology'], ['اقتصاد وتسويق', 'economics'],
  ['ما هو الثقب الأسود', 'astronomy'], ['زراعة ومحاصيل', 'agriculture'],
  ['موسيقى وسينما', 'arts'], ['اشرح أي حاجة', 'general-subject']]) {
  assert.strictEqual((E.routeDomain(q, CA.matchesKeyword) || {}).id, id, q);
}
pass('all subjects any language expert routing');

const app = fs.readFileSync(path.join(__dirname, '..', 'src/app.js'), 'utf8');
assert.ok(app.includes('MathPhysics.solveDeterministic'), 'chat solver wiring');
assert.ok(app.includes('MathPhysics.isStuck'), 'stuck helper wiring');
pass('wiring');
const Islamic = require('../src/islamic.js');
assert.deepStrictEqual(Islamic.parseVerseRef('آية الكرسي'), { surah: 2, ayah: 255 });
assert.deepStrictEqual(Islamic.parseVerseRef('سورة الكهف آية 10'), { surah: 18, ayah: 10 });
assert.ok(Islamic.PERSONA.includes('NEVER fabricate') && Islamic.PERSONA.includes('grading'));
assert.ok(Islamic.SOURCES.some((x) => x.url.includes('sunnah.com')));
assert.strictEqual((E.routeDomain('قصص الأنبياء والصحابة', CA.matchesKeyword) || {}).id, 'islamic');
pass('islamic trusted sources, no fabricated verses/hadith');
console.log(`math-physics: ${n} checks passed`);
