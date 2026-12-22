'use strict';
/* v0.4.7 identity + anti-garble guard tests.
   Fixture: Ahmed's live screenshot reply (local qwen2.5:3b). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { INTROS, identityReply, buildSystemPrompt, detectGarble, guardReply } =
  require('../src/identity.js');
const { temperatureFor } = require('../src/brains.js');

let passed = 0;
function ok(name, fn) { fn(); passed++; console.log('ok -', name); }

const AHMED_GARBLED =
  'أنا نيو AI. نسخة شخصية مصممة خصيصاً لأجهزة الكمبيوتر اللوحية. ' +
  'أعمل كمساعد ذكي يساعدك على العديد من المهام، مثل تنظيم جداول ' +
  'الأscheduled، التذكير، البحث، وحل المشكلات التقنية. أعمل على ' +
  'الانترنت أو استطلاع الملفات المحلية للإجابة على أسئلتك وتنفيذ ' +
  'الأوامر التي توجهني بها.';

ok('identity positives: Arabic (Ahmed exact phrasing + variants)', () => {
  for (const s of ['نيمو عرفني بنفسك', 'عرفني بنفسك', 'عرّفني بنفسك لو سمحت',
    'انت مين؟', 'إنت مين يا نيمو', 'مين انت', 'اسمك ايه؟', 'إيه اسمك',
    'ما اسمك؟', 'كلمني عن نفسك', 'من أنت؟']) {
    const r = identityReply(s);
    assert.ok(r && r.lang === 'ar', 'should be ar identity: ' + s);
  }
});
ok('identity positives: en/fr/es/de', () => {
  assert.strictEqual(identityReply('who are you?').lang, 'en');
  assert.strictEqual(identityReply('Hey Nemo, introduce yourself').lang, 'en');
  assert.strictEqual(identityReply("what's your name?").lang, 'en');
  assert.strictEqual(identityReply('tell me about yourself').lang, 'en');
  assert.strictEqual(identityReply('qui es-tu ?').lang, 'fr');
  assert.strictEqual(identityReply('présente-toi').lang, 'fr');
  assert.strictEqual(identityReply('comment tu t\'appelles ?').lang, 'fr');
  assert.strictEqual(identityReply('¿quién eres?').lang, 'es');
  assert.strictEqual(identityReply('preséntate').lang, 'es');
  assert.strictEqual(identityReply('¿cómo te llamas?').lang, 'es');
  assert.strictEqual(identityReply('wer bist du?').lang, 'de');
  assert.strictEqual(identityReply('stell dich vor').lang, 'de');
  assert.strictEqual(identityReply('wie heißt du?').lang, 'de');
});
ok('identity negatives: introduce me TO a topic / other people', () => {
  for (const s of ['عرفني على الذكاء الاصطناعي', 'عرفني بالبرمجة',
    'مين هو أحمد علي؟', 'introduce me to machine learning',
    'who is Elon Musk?', 'who is Nemo in Finding Nemo?',
    'اشرح لي الفيزياء', 'إيه حالة الجهاز؟',
    'qui est Marie Curie ?', '¿quién es Messi?', 'wer ist Einstein?']) {
    assert.strictEqual(identityReply(s), null, 'false positive: ' + s);
  }
});
ok('canned intros: name is Nemo/نيمو, honest limits, never نيو/Neo', () => {
  for (const lang of ['ar', 'en', 'fr', 'es', 'de']) {
    const t = INTROS[lang];
    assert.ok(t.includes('Nemo'), lang + ' missing Nemo');
    assert.ok(!/نيو(?![\u0600-\u06FF])/.test(t.replace(/نيمو/g, '')), lang + ' contains نيو');
    assert.ok(!/\bNeo\b/.test(t), lang + ' contains Neo');
  }
  assert.ok(INTROS.ar.includes('أنا نيمو'));
  assert.ok(INTROS.ar.includes('ما بنفذش أوامر'));
  assert.ok(INTROS.ar.includes('ولا أتصفح ملفاتك'));
  assert.ok(INTROS.en.includes("can't run commands"));
});
ok('system prompt pins name, honest limits, language, style rules', () => {
  const p = buildSystemPrompt({ persona: 'You are a helpful personal assistant.', agentId: 'general' });
  for (const w of ['Nemo AI', 'نيمو', 'never "Neo"', 'never "نيو"',
    'NEVER refuse code execution', 'built-in Terminal', 'destructive shell commands need',
    'same language and dialect', 'scientific encyclopedia', 'uncertain']) {
    assert.ok(p.includes(w), 'prompt missing: ' + w);
  }
  const code = buildSystemPrompt({ persona: 'CODE PERSONA', agentId: 'code' });
  assert.ok(code.includes('CODE PERSONA'));
  assert.ok(!code.includes('scientific encyclopedia: structured'),
    'code agent must stay exempt from encyclopedia style');
  const corr = buildSystemPrompt({ persona: 'x', agentId: 'general', corrective: true });
  assert.ok(corr.includes('previous reply was garbled'));
});
ok('garble detector catches Ahmed screenshot reply', () => {
  const d = detectGarble(AHMED_GARBLED, { agentId: 'general' });
  assert.ok(d.garbled, 'screenshot reply must be flagged');
  assert.ok(d.reasons.includes('wrong-self-name'), JSON.stringify(d.reasons));
});
ok('garble detector: replacement char, loops, glued fragment', () => {
  assert.ok(detectGarble('الرد فيه حرف � مكسور هنا تماما').garbled);
  assert.ok(detectGarble('تمام تمام تمام تمام تمام تمام').garbled);
  assert.ok(detectGarble('هنظم جداول الأcheduled والتذكير والبحث وحل المشكلات التقنية كلها').garbled);
  assert.ok(detectGarble('I am Neo, your assistant.').garbled);
});
ok('garble detector negatives: clean Arabic + tech terms, English, code', () => {
  assert.ok(!detectGarble(
    'أنا نيمو، مساعدك الشخصي. بشتغل بعقل Ollama المحلي أو عقل سحابي، ' +
    'وبسمعك بالمايك بأي لغة. حالة الجهاز: الرام فاضية والـ CPU هادي.').garbled);
  assert.ok(!detectGarble(
    'Photosynthesis is how plants convert sunlight, water, and carbon ' +
    'dioxide into oxygen and glucose.').garbled);
  assert.ok(!detectGarble(
    'الحل:\n```js\nfunction scheduledTask() { return cheduled; }\n```',
    { agentId: 'code' }).garbled);
  assert.ok(!detectGarble('تمام، هساعدك في ده.').garbled);
});

ok('garble negatives: reviewer probes — normal Egyptian الـ+English tech', () => {
  for (const s of [
    'الـserver شغال كويس والـdatabase متصلة',
    'استخدم function دي عشان تحسب المجموع وترجع النتيجة للمستخدم في الصفحة',
    'افتح الـbrowser وروح على الـwebsite وبعدين اضغط على الـbutton اللي فوق',
    'بنخزنها في variable وبعدين نعرضها في الـheader بتاع الصفحة الرئيسية',
    'الـderivative بيقيس معدل التغير بتاع الدالة عند نقطة معينة على المنحنى',
    'الـcomponent ده responsive وبيتظبط مع حجم الشاشة والـlayout بتاعه مرن',
    'راجع الـcode بتاع الـform واتأكد ان الـinput والـoutput شغالين صح',
    'الـframework ده بيسهل بناء الـapplication وبيخلي الـdesign اسرع بكتير',
  ]) {
    const d = detectGarble(s, { agentId: 'general' });
    assert.ok(!d.garbled, 'false positive: ' + s + ' -> ' + d.reasons);
  }
});
ok('garble negatives: clean Arabic tech paragraphs (frontend student)', () => {
  const paras = [
    'عشان تعمل صفحة responsive، استخدم flex او grid في الـlayout، وخلي الـheader والـfooter بعرض الشاشة، وكل section جواه component مستقل. الـbutton لازم يكون واضح، والـinput ياخد قيمة من المستخدم ويخزنها في variable، وبعدين الـfunction تعالجها وترجع output يتعرض في الصفحة.',
    'الـserver بيستقبل الـrequest من الـbrowser ويرجع response فيها data من الـdatabase. لو الـnetwork وقعت، الـapplication لازم يعرض رسالة error واضحة بدل ما يقف. راجع الـconsole والـterminal عشان تشوف اي مشكلة في الـcode او الـsettings.',
    'في JavaScript، الـarray والـobject اهم structures هتستخدمها. الـloop بيلف على العناصر، والـcondition بيقرر المسار، والـfunction بترجع قيمة بـreturn. خلي اسماء الـvariables واضحة عشان الـcode يبقى مقروء لاي developer يشتغل بعدك على نفس الـproject.',
    'عملية الـphotosynthesis بتحول ضوء الشمس لطاقة، والـmitochondria هي المسؤولة عن انتاج الطاقة جوه الـcell. الـderivative والـintegral من اساسيات الـcalculus وبيستخدموا في حساب معدل التغير والمساحات تحت المنحنيات في مسائل الفيزياء والهندسة.',
  ];
  for (const s of paras) {
    const d = detectGarble(s, { agentId: 'general' });
    assert.ok(!d.garbled, 'false positive paragraph: ' + d.reasons);
  }
});
ok('garble: unknown whole words ok, only clear garble flags', () => {
  // one legit-but-unlisted term must not flag
  assert.ok(!detectGarble(
    'آلة trombone موسيقية صوتها مميز جدا وبتستخدم في فرق الاطفال المدرسية كتير').garbled);
  // two ordinary unknown whole words must not flag (err to silence)
  assert.ok(!detectGarble(
    'بنستخدم debugger ونحط breakpoint عشان نوقف التنفيذ عند السطر اللي فيه المشكلة').garbled);
  assert.ok(!detectGarble(
    'الكلام ده فيه blorpz و qwertzz من غير اي معنى واضح في الجملة العربية دي').garbled);
  // one broken fragment flags
  assert.ok(detectGarble(
    'هنظم جداول cheduled والتذكير والبحث وحل المشكلات التقنية كلها مع بعض').garbled);
  // three unknown strays piling up flag
  assert.ok(detectGarble(
    'الكلام ده فيه blorpz و qwertzz و zxqwrt من غير اي معنى واضح في الجملة العربية الطويلة دي خالص').garbled);
  // glued unknown WHOLE term does not flag (vocab is unbounded);
  // glued broken fragment and doubled article do
  assert.ok(!detectGarble('هنفتح الـgraphql ونراجع كل حاجة موجودة جواه بالتفصيل الكامل').garbled);
  assert.ok(!detectGarble('هنفتح الـbrowser ونراجع كل حاجة موجودة جواه بالتفصيل الكامل').garbled);
  assert.ok(detectGarble('هنظم جداول الـcheduled والتذكير والبحث وحل المشكلات التقنية كلها').garbled);
  assert.ok(detectGarble('هنظم جداول الأscheduled والتذكير والبحث وحل المشكلات التقنية كلها').garbled);
});
ok('garble negatives: round-2 reviewer probes (22 clean tech sentences)', () => {
  for (const s of [
    'الـcomponent بياخد props وبيحتفظ بـstate داخلي خاص بيه',
    'استخدم الـflexbox وخلي justify-content في النص و align-items فوق',
    'الـmiddleware بيعدي على الـauthentication قبل ما يوصل للـcontroller',
    'خزن البيانات في الـlocalStorage عشان تفضل موجودة بعد ما تقفل الصفحة',
    'اعمل commit وبعدين push للـrepository اللي على GitHub',
    'الـencryption بيحمي البيانات والـhashing بيخزن كلمات السر بشكل آمن',
    'الـmatrix دي فيها صفوف وأعمدة وبتستخدم في حسابات كتير في الهندسة',
    'استخدم semantic HTML tags عشان الصفحة تبقى واضحة لمحركات البحث',
    'حط breakpoint في الـdebugger عشان توقف التنفيذ عند السطر ده بالظبط',
    'الـgraphql والـwebsocket بيشتغلوا مع بعض في التطبيقات اللي محتاجة تحديث لحظي',
    'راجع الـtypescript types بتاعة الـprops قبل ما تبعت الـcomponent للمراجعة',
    'الـpagination بتقسم النتائج على صفحات والـbreadcrumb بيوريك مكانك في الموقع',
    'خلي الـborder-radius صغير والـbox-shadow خفيف عشان الـcard تبان نضيفة',
    'الـbackground-color لازم يبقى متناسق مع الـtheme والـz-index بتاع الـmodal اعلى',
    'بنعمل deploy على الـserver بعد ما نخلص الـtesting ونتأكد ان مفيش bugs',
    'الـresponsive design بيخلي الصفحة تشتغل على الموبايل والتابلت والكمبيوتر',
    'استخدم الـgrid عشان توزع الـcards وخلي الـgap بينهم ثابت على كل الشاشات',
    'الـauthentication بيتحقق من هوية المستخدم والـauthorization بيحدد صلاحياته',
    'حفظنا الـtoken في الـcookie والـsession بتتجدد تلقائيا كل ما المستخدم ينشط',
    'الـderivative والـintegral والـmatrix من اساسيات الرياضيات في هندسة الحاسبات',
    'الـphotosynthesis والـmitochondria والـchloroplast مصطلحات اساسية في الاحياء',
    'راجع الـconsole والـnetwork tab في الـbrowser عشان تشوف الـrequests اللي فشلت',
  ]) {
    const d = detectGarble(s, { agentId: 'general' });
    assert.ok(!d.garbled, 'false positive: ' + s + ' -> ' + d.reasons);
  }
});
ok('garble: phrase loop 5-word phrase x4 flags', () => {
  const s = 'مرحبا بك في خدمة العملاء مرحبا بك في خدمة العملاء ' +
    'مرحبا بك في خدمة العملاء مرحبا بك في خدمة العملاء';
  const d = detectGarble(s, { agentId: 'general' });
  assert.ok(d.garbled && d.reasons.includes('phrase-loop'),
    JSON.stringify(d.reasons));
  // a phrase mentioned twice in a normal reply is fine
  assert.ok(!detectGarble(
    'مرحبا بك في خدمة العملاء، احنا هنا عشان نساعدك في اي حاجة تحتاجها النهاردة').garbled);
});
ok('identity minors: form instruction / talking-to do not hijack', () => {
  for (const s of ['اكتب اسمك هنا', 'اكتب اسمك في الخانة دي',
    'who are you talking to', 'who are you speaking with',
    'what can you do about this error']) {
    assert.strictEqual(identityReply(s), null, 'false positive: ' + s);
  }
});
ok('identity: long capability-flavored requests go to the brain', () => {
  for (const s of [
    'تقدر تعمل ايه في الكود ده عشان تصلحه بسرعة من غير ما تبوظ الباقي',
    'تقدر تعمل ايه عشان تحسن سرعة الصفحة دي وتخليها اخف على الموبايل',
    'what can you do to fix this bug in my code without breaking anything',
    'قدراتك ايه في البرمجة والتصميم ولا انت متخصص في حاجة واحدة بس',
  ]) {
    assert.strictEqual(identityReply(s), null, 'hijacked real request: ' + s);
  }
});
ok('identity: capability questions get the canned honest intro', () => {
  assert.strictEqual(identityReply('تقدر تعمل ايه؟').lang, 'ar');
  assert.strictEqual(identityReply('ايه اللي تقدر تعمله').lang, 'ar');
  assert.strictEqual(identityReply('قدراتك ايه').lang, 'ar');
  assert.strictEqual(identityReply('what can you do?').lang, 'en');
  assert.strictEqual(identityReply('present yourself').lang, 'en');
  assert.strictEqual(identityReply('que peux-tu faire ?').lang, 'fr');
  assert.strictEqual(identityReply('¿qué puedes hacer?').lang, 'es');
  assert.strictEqual(identityReply('was kannst du?').lang, 'de');
});

ok('temperature: 0.3 general, 0.2 code and corrective retry', () => {
  assert.strictEqual(temperatureFor('general', false), 0.3);
  assert.strictEqual(temperatureFor('study', false), 0.3);
  assert.strictEqual(temperatureFor('code', false), 0.2);
  assert.strictEqual(temperatureFor('general', true), 0.2);
  // body shape exactly as app.js builds it
  const body = { model: 'qwen2.5:3b', temperature: temperatureFor('general', false), messages: [] };
  assert.strictEqual(body.temperature, 0.3);
});
ok('app.js wiring: identity branch, temperature in body, guard retry', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
  assert.ok(app.includes('Identity.identityReply(text)'));
  assert.ok(app.includes('temperatureFor(agent.id, corrective)'));
  assert.ok(app.includes('Regen.regenTemperature(agent.id, regenOpts.strong)'), 'regen hotter');
  assert.ok(app.includes('Identity.guardReply({'));
  assert.ok(app.includes('Identity.buildSystemPrompt({'));
  assert.ok(app.includes("guarded.kept === 'retry'"),
    'fallback note must name the brain whose text was kept');
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  assert.ok(html.indexOf('identity.js') > -1
    && html.indexOf('identity.js') < html.indexOf('app.js'),
    'identity.js must load before app.js');
});

(async () => {
  // guardReply: clean reply never retries
  let calls = 0;
  let r = await guardReply({
    reply: 'أنا نيمو، مساعدك الشخصي على جهازك.',
    agentId: 'general',
    retryFn: async () => { calls++; return 'x'; },
  });
  assert.strictEqual(calls, 0);
  assert.ok(!r.garbled && !r.retried);
  passed++; console.log('ok - guard: clean reply, no retry');

  // garbled -> one retry -> clean rewrite wins
  calls = 0;
  r = await guardReply({
    reply: AHMED_GARBLED,
    agentId: 'general',
    retryFn: async () => { calls++; return INTROS.ar; },
  });
  assert.strictEqual(calls, 1);
  assert.strictEqual(r.text, INTROS.ar);
  assert.ok(r.retried && !r.garbled);
  assert.strictEqual(r.kept, 'retry');
  passed++; console.log('ok - guard: garbled reply retried once, clean rewrite kept');

  // retry throws -> original kept, flagged garbled, exactly one attempt
  calls = 0;
  r = await guardReply({
    reply: AHMED_GARBLED,
    agentId: 'general',
    retryFn: async () => { calls++; throw new Error('brain down'); },
  });
  assert.strictEqual(calls, 1);
  assert.strictEqual(r.text, AHMED_GARBLED.replace('أنا نيو', 'أنا نيمو')); // name floor
  assert.ok(r.garbled && r.retryFailed);
  assert.strictEqual(r.kept, 'original');
  passed++; console.log('ok - guard: retry failure keeps original, never loops');

  // retry also garbled -> keep fewer-reasons text, still flagged
  r = await guardReply({
    reply: AHMED_GARBLED,
    agentId: 'general',
    retryFn: async () => 'أنا نيو AI، مساعدك الشخصي على جهازك وبساعدك في حاجات كتير.',
  });
  assert.ok(r.garbled && r.retried);
  assert.ok(r.kept === 'original' || r.kept === 'retry');
  assert.strictEqual(r.text, r.kept === 'original' ? AHMED_GARBLED.replace('أنا نيو', 'أنا نيمو')
    : 'أنا نيمو AI، مساعدك الشخصي على جهازك وبساعدك في حاجات كتير.');
  passed++; console.log('ok - guard: double garble kept + flagged for honest note');

  // both garble, original has fewer reasons -> original kept, so the
  // caller must name the ORIGINAL brain in its fallback note
  r = await guardReply({
    reply: 'أنا نيو AI، مساعدك الشخصي على جهازك وبساعدك في حاجات كتير اوي.',
    agentId: 'general',
    retryFn: async () => AHMED_GARBLED,
  });
  assert.strictEqual(r.kept, 'original');
  assert.ok(r.text.startsWith('أنا نيمو AI، مساعدك')); // name floor
  passed++; console.log('ok - guard: kept=original when retry is worse (brain note matches)');

  console.log(`\nidentity: ${passed} passed`);
})().catch((err) => { console.error(err); process.exit(1); });
// v0.5.1: identity in all 11 UI languages + false image refusal garble.
assert.strictEqual(identityReply('chi sei?').lang, 'it');
assert.strictEqual(identityReply('sen kimsin?').lang, 'tr');
assert.strictEqual(identityReply('кто ты?').lang, 'ru');
assert.strictEqual(identityReply('あなたは誰ですか').lang, 'ja');
assert.strictEqual(identityReply('你是谁').lang, 'zh');
assert.strictEqual(identityReply('너는 누구야?').lang, 'ko');
assert.ok(detectGarble('أنا مساعد نصي ومش بقدر أنشئ صور، والفيس بوكس نظام تخطيط').garbled);
assert.ok(detectGarble('Sorry, I cannot generate images because I am text-only.').garbled);
assert.ok(!detectGarble('الـflexbox نظام تخطيط مرن في CSS بيوزع العناصر على محور واحد').garbled);
assert.ok(!detectGarble('hello world this is a clean reply').garbled);
assert.ok(buildSystemPrompt({}).includes('NEVER refuse an image'));
assert.ok(buildSystemPrompt({ languageInstruction: 'REPLY ONLY IN French' }).includes('REPLY ONLY IN French'));
console.log('identity v0.5.1 extra checks passed');
