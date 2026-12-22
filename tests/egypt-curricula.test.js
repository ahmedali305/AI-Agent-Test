'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('../src/egypt-curricula.js');
let n = 0; const pass = (name) => { n += 1; console.log(`ok ${n} - ${name}`); };

assert.deepStrictEqual(C.STAGES.map((s) => s.grades.length), [2, 6, 3, 3, 0],
  'KG2 + primary6 + prep3 + secondary3 + university');
pass('all school stages complete');
for (const name of ['هندسة مدنية', 'الذكاء الاصطناعي', 'علوم الحاسب', 'الحقوق',
  'الفنون الجميلة (عمارة، ديكور، تصوير، نحت، جرافيك)', 'الآداب (عربي، إنجليزي، تاريخ، جغرافيا، فلسفة، علم نفس، اجتماع)']) {
  assert.ok(C.SPECIALTIES.some((s) => s.name === name), name);
}
assert.ok(C.SPECIALTIES.length >= 50, `${C.SPECIALTIES.length} specialties`);
pass('university specialties engineering/AI/CS/law/fine arts/literature etc');

for (const med of ['الطب البشري', 'طب الأسنان', 'الصيدلة (فارم دي وكلينيكال)',
  'العلاج الطبيعي', 'الطب البيطري', 'التمريض', 'العلوم الصحية التطبيقية']) {
  assert.ok(C.MEDICAL_DETAIL[med] && C.MEDICAL_DETAIL[med].length >= 7, med);
}
assert.ok(C.search('علاج الجذور').some((r) => r.specialty === 'طب الأسنان'));
assert.ok(C.search('تمريض الحالات الحرجة').some((r) => r.specialty === 'التمريض'));
pass('medical curricula all with core subjects');

assert.deepStrictEqual(
  (({ stage, grade, subject }) => ({ stage, grade, subject }))(C.parseRequest('منهج خامسة ابتدائي رياضيات')),
  { stage: 'primary', grade: 5, subject: 'الرياضيات' });
assert.strictEqual(C.parseRequest('مناهج مصر').stage, null);
assert.strictEqual(C.parseRequest('تخصصات الجامعة').stage, 'university');
assert.strictEqual(C.parseRequest('منهج الطب البشري').specialty, 'الطب البشري');
assert.strictEqual(C.parseRequest('اشرح درس الكسور'), null, 'lesson stays tutor chat');
pass('request parsing stage/grade/subject/specialty');

const ans = C.formatAnswer(C.parseRequest('منهج تالتة ثانوي فيزياء'));
assert.ok(ans.includes('الثالث الثانوي') && ans.includes('الفيزياء'));
assert.ok(ans.includes('https://studentbooks.moe.gov.eg/'), 'official MOE source');
assert.ok(ans.includes('مش مدمجة'), 'honest not bundled');
const uni = C.formatAnswer(C.parseRequest('منهج هندسة'));
assert.ok(uni.includes('scu.eg') && uni.includes('بتختلف حسب الجامعة'), 'honest university variance');
assert.ok(C.SOURCES.every((s) => /^https:\/\/(studentbooks\.moe\.gov\.eg|ellibrary\.moe\.gov\.eg|moe\.gov\.eg|study\.ekb\.eg|scu\.eg|mohesr\.gov\.eg)\//.test(s.url)),
  'official sources only');
pass('answers with official sources + honest updates note');

const app = fs.readFileSync(path.join(__dirname, '..', 'src/app.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'src/index.html'), 'utf8');
assert.ok(html.includes('id="curriculumPane"') && html.includes('id="currSearch"'), 'browser pane');
assert.ok(app.includes('renderCurriculum') && app.includes('EgyptCurricula.parseRequest'), 'wiring');
assert.strictEqual(C.parseRequest('منهج خامسة عربي').stage, 'primary');
assert.strictEqual(C.parseRequest('منهج خامسة رياضيات').subject, 'الرياضيات');
assert.ok(C.parseRequest('منهج تالتة فيزياء'));
assert.strictEqual(C.parseRequest('منهج الطب في أمريكا').country, 'الولايات المتحدة');
assert.strictEqual(C.parseRequest('تخصصات الجامعة في ألمانيا').country, 'ألمانيا');
const worldAns = C.formatAnswer(C.parseRequest('منهج الطب في أمريكا'));
assert.ok(worldAns.includes('educationusa.state.gov') && worldAns.includes('بيختلف حسب الدولة'));
assert.ok(C.WORLD_SOURCES.length >= 10);
pass('worldwide university + grade/subject guard');
console.log(`egypt-curricula: ${n} checks passed`);
