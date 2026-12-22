'use strict';
/* Hybrid NLP intent layer (v0.6.2): rules first, brain classifier
   only for ambiguous media-ish messages, strict-JSON validation,
   timeout/malformed fallback, normal chat never delayed/misrouted.
   Mock brain only — no network. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Intent = require('../src/intent.js');
const Video = require('../src/video.js');
const ImageGen = require('../src/imagegen.js');

let n = 0;
function pass(name) { n += 1; console.log(`ok ${n} - ${name}`); }
const rules = (text) => ({
  ruleVideo: Video.detectVideoIntent(text, {}),
  ruleImage: ImageGen.detectImageIntent(text, {}),
});

(async () => {
  /* Rules decide clear/garbled-known cases instantly; the brain
     classifier is NOT called (no latency, no override). */
  let calls = 0;
  const countingBrain = async () => { calls += 1; return '{"intent":"chat"}'; };
  for (const [text, kind] of [
    ['تعرف تنشق لي في فيديو كلبي بيمشي أو كلبي بينط حاجز تمام خمس ثواني', 'video'],
    ['انشئ ورة كلب نايم', 'image'],
    ['create dog cat', 'image'],
  ]) {
    const r = await Intent.resolveIntent(text, { ...rules(text), askFn: countingBrain });
    assert.strictEqual(r.source, 'rules', `${text} -> rules`);
    assert.ok(kind === 'video' ? r.video : r.image, `${text} -> ${kind} intent`);
    if (kind === 'video') assert.strictEqual(r.video.duration, 5);
  }
  assert.strictEqual(calls, 0, 'classifier not called when rules decide');
  pass('rules first: Ahmed exact phrase / ورة / create dog cat, brain untouched');

  /* Ambiguous media-ish in ar/en/fr -> classifier (mock brain). */
  const mockBrain = (json) => async (messages) => {
    assert.ok(messages[0].content.includes('ONLY one JSON object'),
      'strict-JSON system prompt');
    return JSON.stringify(json);
  };
  const cases = [
    ['نفسي اشوف كلبي وهو بينط فوق سور في مقطع قصير',
      { intent: 'video_generate', subject: 'a dog jumping over a fence', duration: null, style: null, lang: 'ar' }],
    ['i wish i could see my dog jumping over a fence in a short clip',
      { intent: 'video_generate', subject: 'a dog jumping over a fence', duration: null, style: null, lang: 'en' }],
    ['tu peux me crée une vidio de mon chien qui saute une barrière, cinq secondes',
      { intent: 'video_generate', subject: 'a dog jumping over a barrier', duration: 5, style: null, lang: 'fr' }],
    ['يا سلام لو اشوف قطتي نايمة تحت شجرة في لوحة',
      { intent: 'image_generate', subject: 'a cat sleeping under a tree', duration: null, style: null, lang: 'ar' }],
  ];
  for (const [text, json] of cases) {
    const r0 = rules(text);
    assert.ok(!r0.ruleVideo && !r0.ruleImage, `${text} is rule-ambiguous`);
    assert.strictEqual(Intent.shouldClassify(text), true, `${text} media-ish gate`);
    const r = await Intent.resolveIntent(text, { ...r0, askFn: mockBrain(json) });
    assert.strictEqual(r.source, 'classifier', `${text} -> classifier`);
    assert.strictEqual(r.classified.intent, json.intent);
    assert.strictEqual(r.classified.lang, json.lang, 'input language preserved');
    if (json.duration) assert.strictEqual(r.classified.duration, json.duration);
  }
  pass('ambiguous ar/en/fr media-ish -> classifier with subject/duration/lang');

  /* Normal chat: gate closed, classifier never called, no delay. */
  calls = 0;
  const t0 = Date.now();
  for (const text of ['ازيك عامل ايه النهارده', 'اشرح لي الذكاء الاصطناعي',
    'اكتب لي كود جافا سكريبت', 'ما هي عاصمة اليابان؟', 'عايز اتعلم برمجة',
    'hello, how are you today?', 'explain quantum computing please']) {
    assert.strictEqual(Intent.shouldClassify(text), false, `${text} gate closed`);
    const r = await Intent.resolveIntent(text, { ...rules(text), askFn: countingBrain });
    assert.strictEqual(r.source, 'chat', `${text} -> chat`);
  }
  assert.strictEqual(calls, 0, 'normal chat never reaches classifier');
  assert.ok(Date.now() - t0 < 500, 'normal chat not delayed');
  pass('normal chat: no classifier call, no delay, no misroute');

  /* B1 regression (review): «فيديو» starts with ف — exact canonical
     membership must be checked before stripping a leading و/ف, or
     the media noun becomes «يديو» and the gate never opens. */
  for (const text of ['عايز فيديو كلب', 'كلبي بينط في فيديو', 'وريني فيديو']) {
    const r0 = rules(text);
    assert.ok(!r0.ruleVideo && !r0.ruleImage, `${text} is rule-ambiguous`);
    assert.strictEqual(Intent.shouldClassify(text), true, `${text} gate opens`);
    const r = await Intent.resolveIntent(text, {
      ...r0,
      askFn: mockBrain({ intent: 'video_generate', subject: 'a dog', duration: null, style: null, lang: 'ar' }),
    });
    assert.strictEqual(r.source, 'classifier', `${text} -> classifier`);
    assert.strictEqual(r.classified.intent, 'video_generate');
  }
  assert.strictEqual(Intent.shouldClassify('وفيديو كلب'), true,
    'conjunction-prefixed فيديو still opens the gate');
  /* Duplicated fuzzy helpers in video.js/imagegen.js audited for the
     same pattern: conjunction forms still generate via rules. */
  assert.strictEqual(Video.detectVideoIntent('واعمل فيديو كلب', {}).type, 'generate');
  assert.strictEqual(Video.detectVideoIntent('وتنشق لي فيديو كلب', {}).type, 'generate');
  assert.strictEqual(ImageGen.detectImageIntent('فاعمل صورة كلب', {}).type, 'generate');
  pass('B1: فيديو probes open classifier gate; conjunction verbs still generate');

  /* B2 regression (review): how-to/explain is deterministic chat.
     An adversarial brain that always says video_generate must never
     even be called for these, in any language. */
  let adversarialCalls = 0;
  const adversarialBrain = async () => {
    adversarialCalls += 1;
    return '{"intent":"video_generate","subject":"a jumping dog","duration":5,"style":null,"lang":"ar"}';
  };
  for (const text of [
    'ازاي اعمل فيديو كلب بينط خمس ثواني؟',
    'اشرح لي ازاي اعمل فيديو كلب',
    'how do i make a video of a jumping dog, five seconds?',
    'explain how to make a video of a dog',
    'comment faire une vidéo de chien qui saute',
    '¿cómo hago un video de un perro saltando?',
    'wie mache ich ein video von einem springenden hund',
  ]) {
    const r0 = rules(text);
    assert.ok(!r0.ruleVideo && !r0.ruleImage, `${text} rules stay null`);
    assert.strictEqual(Intent.shouldClassify(text), false, `${text} gate closed`);
    const r = await Intent.resolveIntent(text, { ...r0, askFn: adversarialBrain });
    assert.strictEqual(r.source, 'chat', `${text} stays chat`);
  }
  assert.strictEqual(adversarialCalls, 0,
    'how-to never reaches the classifier (deterministic, not brain-decided)');
  pass('B2: how-to/explain ar/en/fr/es/de stays chat, adversarial brain uncalled');

  /* B2 round 2 (review): non-initial how-to hijacked the RULES
     layer (detect in handleSend runs before the Intent gate), so
     these generated instead of answering as chat. The shared
     isHowToChat guard now runs ahead of rules in handleSend, is
     ported into both detect functions, and filters injected
     generate/websearch rules in resolveIntent. Every probe must
     be chat with the classifier never called — also with media
     attached/last-in-chat, and even if a rules layer handed us a
     hijacking generate intent. */
  adversarialCalls = 0;
  for (const text of [
    'قولي ازاي اعمل فيديو كلب',
    'عايز اعرف ازاي اعمل فيديو',
    'tell me how to make a video of a dog',
    'i want to know how to make a video',
    'اشرح ازاي اعمل صورة كلب',
    'اشرح لي ازاي اعمل صورة كلب',
    'explain how to create an image of a cat',
    'explain how to make an image of a cat',
  ]) {
    assert.strictEqual(Intent.isHowToChat(text), true, `${text} isHowToChat`);
    assert.strictEqual(Video.detectVideoIntent(text, {}), null, `${text} video rules null`);
    assert.strictEqual(ImageGen.detectImageIntent(text, {}), null, `${text} image rules null`);
    assert.strictEqual(Video.detectVideoIntent(text, { hasVideo: true }), null,
      `${text} video rules null even with video attached`);
    assert.strictEqual(ImageGen.detectImageIntent(text, { hasImage: true }), null,
      `${text} image rules null even with image attached`);
    assert.strictEqual(Intent.shouldClassify(text), false, `${text} gate closed`);
    const r = await Intent.resolveIntent(text, { ...rules(text), askFn: adversarialBrain });
    assert.strictEqual(r.source, 'chat', `${text} stays chat`);
    const hijacked = await Intent.resolveIntent(text, {
      ruleVideo: { type: 'generate', prompt: text },
      ruleImage: { type: 'generate', prompt: text },
      askFn: adversarialBrain,
    });
    assert.strictEqual(hijacked.source, 'chat',
      `${text} chat even if rules handed over a generate intent`);
  }
  assert.strictEqual(adversarialCalls, 0,
    'round-2 how-to probes never reach the classifier');
  pass('B2 round 2: non-initial how-to probes chat, rules+classifier uncalled');

  /* Round 2 must not break generation or style edits:
     «عايز فيديو كلب» still generates (classifier path), exact
     fuzzy phrase + «اعمل لي/make me» exemption still generate via
     rules, create dog cat, and style edits are unaffected. */
  const want = await Intent.resolveIntent('عايز فيديو كلب', {
    ...rules('عايز فيديو كلب'),
    askFn: mockBrain({ intent: 'video_generate', subject: 'a dog', duration: null, style: null, lang: 'ar' }),
  });
  assert.strictEqual(want.source, 'classifier');
  assert.strictEqual(want.classified.intent, 'video_generate',
    '«عايز فيديو كلب» still generates');
  for (const [text, kind] of [
    ['تعرف تنشق لي في فيديو كلبي بيمشي أو كلبي بينط حاجز تمام خمس ثواني', 'video'],
    ['اعمل لي فيديو كلب', 'video'],
    ['make me a video of a dog', 'video'],
    ['قولي ازاي اعمل لي فيديو كلب', 'video'], // make-me exemption wins
    ['ارسم لي صورة كلب', 'image'],
    ['draw me a cat', 'image'],
    ['create dog cat', 'image'],
  ]) {
    assert.strictEqual(Intent.isHowToChat(text), false, `${text} not how-to chat`);
    const r0 = rules(text);
    assert.strictEqual((kind === 'video' ? r0.ruleVideo : r0.ruleImage).type, 'generate',
      `${text} still generates via rules`);
  }
  assert.strictEqual(ImageGen.detectImageIntent('خليها كرتون', {}).type, 'edit',
    'contextual style edit unaffected');
  assert.strictEqual(ImageGen.detectImageIntent('make it cartoon', {}).type, 'edit',
    'english style edit unaffected');
  assert.strictEqual(Video.detectVideoIntent('خليه انمي', { hasVideo: true }).type, 'style',
    'video style edit unaffected');
  assert.strictEqual(Video.detectVideoIntent('اشرح الفيديو ده', { hasVideo: true }).type,
    'describe', 'explain attached video still describes');
  pass('B2 round 2: generation, make-me exemption, style edits unaffected');

  /* Past-event mention: deterministic chat, classifier uncalled —
     unless the same message asks for something new. */
  const mention = await Intent.resolveIntent('شفت فيديو امبارح عن القطط', {
    ...rules('شفت فيديو امبارح عن القطط'),
    askFn: adversarialBrain,
  });
  assert.strictEqual(mention.source, 'chat');
  assert.strictEqual(adversarialCalls, 0, 'past-event mention never reaches classifier');
  assert.strictEqual(Intent.shouldClassify('شفت فيديو امبارح وعايز واحد زيه'), true,
    'past mention + new request still opens the gate');
  pass('past-event mention stays chat; past + want still classifies');

  /* Malformed / unknown / throwing / slow brain -> fall back. */
  for (const [name, askFn, timeoutMs] of [
    ['malformed', async () => 'sure! here is your video', 4000],
    ['unknown intent', async () => '{"intent":"delete_everything"}', 4000],
    ['throws', async () => { throw new Error('brain down'); }, 4000],
    ['timeout', () => new Promise((r) => setTimeout(
      () => r('{"intent":"video_generate","subject":"dog"}'), 300)), 50],
  ]) {
    const text = 'نفسي اشوف كلبي وهو بينط فوق سور في مقطع قصير';
    const start = Date.now();
    const r = await Intent.resolveIntent(text,
      { ...rules(text), askFn, timeoutMs });
    assert.strictEqual(r.source, 'chat', `${name} -> fallback chat`);
    assert.ok(Date.now() - start < 1000, `${name} fallback is fast`);
  }
  pass('malformed/unknown/error/timeout -> rules fallback (chat), capped latency');

  /* JSON validation/sanitization. */
  const fenced = Intent.parseClassifierReply(
    '```json\n{"intent":"video_generate","subject":"  a dog  ","duration":9999,"style":null,"lang":"AR"}\n```');
  assert.strictEqual(fenced.intent, 'video_generate');
  assert.strictEqual(fenced.subject, 'a dog');
  assert.strictEqual(fenced.duration, 600, 'duration clamped');
  assert.strictEqual(fenced.lang, 'ar');
  assert.strictEqual(Intent.parseClassifierReply('{"intent":"chat","lang":"arabic!!"}').lang, null);
  assert.strictEqual(Intent.parseClassifierReply('not json'), null);
  assert.strictEqual(Intent.parseClassifierReply('{"intent":"video_generate","duration":-3}').duration, null);
  assert.ok(Intent.parseClassifierReply(
    `{"intent":"image_generate","subject":"${'x'.repeat(500)}"}`).subject.length <= 200);
  pass('strict JSON parse + sanitize/clamp');

  /* App wiring: temperature 0, abort cap, gate before classify,
     script loaded, reply language untouched by classifier. */
  const app = fs.readFileSync(path.join(__dirname, '..', 'src/app.js'), 'utf8');
  assert.ok(app.includes('temperature: 0'), 'classifier temperature 0');
  assert.ok(app.includes('AbortSignal.timeout(Intent.DEFAULT_TIMEOUT_MS)'),
    'per-request abort cap');
  assert.ok(app.includes('Intent.shouldClassify(text'), 'gate wired in handleSend');
  assert.ok(app.includes('const howToChat = Intent.isHowToChat(text);'),
    'round-2 anti-hijack wired in handleSend');
  assert.ok(app.indexOf('Intent.isHowToChat(text)')
    < app.indexOf('await handleVideoTool(vidIntent'),
    'anti-hijack runs ahead of rules handling');
  assert.ok(app.includes('classified.duration ?? Video.parseDurationSeconds(text)'),
    'duration falls back to spelled-out parse');
  const html = fs.readFileSync(path.join(__dirname, '..', 'src/index.html'), 'utf8');
  assert.ok(html.includes('<script src="intent.js"></script>'), 'intent.js loaded');
  assert.ok(Intent.DEFAULT_TIMEOUT_MS <= 4000, 'latency cap ~4s');
  pass('app wiring: temp 0, ~4s cap, gate, script tag');

  console.log(`\n${n}/${n} intent tests passed`);
})().catch((e) => { console.error('FAIL:', e); process.exit(1); });
