'use strict';
const assert = require('assert');
const Video = require('../src/video.js');
let n = 0;
function pass(name) { n += 1; console.log(`ok ${n} - ${name}`); }

// Duration parsing, any language (Ahmed addendum)
assert.strictEqual(Video.parseDurationSeconds('اعمل فيديو 10 ثواني لكلب بيجري'), 10);
assert.strictEqual(Video.parseDurationSeconds('فيديو ١٥ ثانية'), 15);
assert.strictEqual(Video.parseDurationSeconds('make a 15-second video of a dog'), 15);
assert.strictEqual(Video.parseDurationSeconds('video de 20 segundos'), 20);
assert.strictEqual(Video.parseDurationSeconds('vidéo de 8 secondes'), 8);
assert.strictEqual(Video.parseDurationSeconds('اعمل فيديو دقيقة عن البحر'), 60);
assert.strictEqual(Video.parseDurationSeconds('نص دقيقة فيديو'), 30);
assert.strictEqual(Video.parseDurationSeconds('2 minutes video'), 120);
assert.strictEqual(Video.parseDurationSeconds('فيديو كلب بيجري'), null);
assert.strictEqual(Video.clampDuration(0, 10), 10);
assert.strictEqual(Video.clampDuration(9999, 10), 600);
pass('duration parsing any language');

// Generate intent any language + duration carried
let i = Video.detectVideoIntent('انشئ لي فيديو 10 ثواني كلب بيجري');
assert.strictEqual(i.type, 'generate'); assert.strictEqual(i.duration, 10);
assert.strictEqual(Video.detectVideoIntent('create a video of a cat').type, 'generate');
assert.strictEqual(Video.detectVideoIntent('crée une vidéo de 5 secondes').type, 'generate');
assert.strictEqual(Video.detectVideoIntent('erstelle ein Video von einem Hund').type, 'generate');
assert.strictEqual(Video.detectVideoIntent('bir video oluştur').type, 'generate');
assert.strictEqual(Video.detectVideoIntent('создай видео про кота').type, 'generate');
assert.strictEqual(Video.detectVideoIntent('猫の動画を作って').type, 'generate');
assert.strictEqual(Video.detectVideoIntent('生成一个猫的视频').type, 'generate');
assert.strictEqual(Video.detectVideoIntent('고양이 동영상 만들어').type, 'generate');
assert.strictEqual(Video.detectVideoIntent('ازاي اعمل فيديو؟'), null);
pass('generate intent matrix');

// v0.6.2 fuzzy create verbs + spelled durations (Ahmed live exact phrase:
// voice typo «تنشق» for «تنشئ» got a text reply, no video generated)
i = Video.detectVideoIntent('تعرف تنشق لي في فيديو كلبي بيمشي أو كلبي بينط حاجز تمام خمس ثواني');
assert.strictEqual(i && i.type, 'generate', 'exact Ahmed phrase -> video generate');
assert.strictEqual(i.duration, 5, 'خمس ثواني = 5s');
for (const t of ['تنشئ لي فيديو كلب', 'انشق فيديو قطه عشر ثواني',
  'تنشأ لي فيديو بحر', 'انشئ فيديو كلب خمسة ثواني',
  'creat a video of a dog five seconds', 'genrate a video of a cat',
  'crée une vidéo de cinq secondes']) {
  assert.strictEqual(Video.detectVideoIntent(t).type, 'generate', t);
}
assert.strictEqual(Video.detectVideoIntent('انشق فيديو قطه عشر ثواني').duration, 10);
assert.strictEqual(Video.detectVideoIntent('creat a video of a dog five seconds').duration, 5);
assert.strictEqual(Video.parseDurationSeconds('ثانيتين'), 2);
assert.strictEqual(Video.parseDurationSeconds('خمس دقايق'), 300);
assert.strictEqual(Video.parseDurationSeconds('diez segundos'), 10);
// anti-hijack: questions / meaning / describe stay non-generate
assert.strictEqual(Video.detectVideoIntent('ازاي اعمل فيديو؟'), null);
assert.strictEqual(Video.detectVideoIntent('ايه معنى كلمة فيديو؟'), null);
assert.strictEqual(Video.detectVideoIntent('اشرح لي الفيديو ده').type, 'describe');
assert.strictEqual(
  Video.detectVideoIntent('نفسي اشوف كلبي وهو بينط فوق سور في مقطع قصير خمس ثواني',
    { hasVideo: true }), null, 'قصير (short) is not قص (trim)');
assert.strictEqual(Video.detectVideoIntent('قص الفيديو من 2 ل 5 ثواني',
  { hasVideo: true }).type, 'trim', 'real trim still works');
pass('v0.6.2 fuzzy create verb + spelled duration');

// Web search distinct from generate
i = Video.detectVideoIntent('هات فيديو برج إيفل من النت');
assert.strictEqual(i.type, 'websearch'); assert.ok(i.query.includes('برج'));
assert.strictEqual(Video.detectVideoIntent('find a video of Paris online').type, 'websearch');
pass('web video search intent');

// Tools need attached video (anti-hijack)
assert.strictEqual(Video.detectVideoIntent('قص الفيديو'), null);
assert.strictEqual(Video.detectVideoIntent('قص الفيديو من 2 ل 5 ثواني', { hasVideo: true }).type, 'trim');
assert.deepStrictEqual(
  Video.detectVideoIntent('قص الفيديو من 2 ل 5 ثواني', { hasVideo: true }).trim,
  { start: 2, end: 5 });
assert.strictEqual(Video.detectVideoIntent('لخص الفيديو ده', { hasVideo: true }).type, 'summarize');
assert.strictEqual(Video.detectVideoIntent('اشرح الفيديو', { hasVideo: true }).type, 'describe');
assert.strictEqual(Video.detectVideoIntent('فرغ كلام الفيديو', { hasVideo: true }).type, 'transcribe');
assert.strictEqual(Video.detectVideoIntent('ضيف ترجمة على الفيديو', { hasVideo: true }).type, 'captions');
assert.strictEqual(Video.detectVideoIntent('اعمل SRT للفيديو', { hasVideo: true }).srtOnly, true);
assert.strictEqual(Video.detectVideoIntent('ادمج الفيديوهات', { hasVideo: true }).type, 'merge');
assert.strictEqual(Video.detectVideoIntent('سرعة الفيديو 2x', { hasVideo: true }).speed, 2);
assert.strictEqual(Video.detectVideoIntent('اكتم صوت الفيديو', { hasVideo: true }).type, 'mute');
assert.strictEqual(Video.detectVideoIntent('استخرج الصوت من الفيديو', { hasVideo: true }).type, 'extractAudio');
assert.strictEqual(Video.detectVideoIntent('استخرج صور من الفيديو', { hasVideo: true }).type, 'frames');
assert.strictEqual(Video.detectVideoIntent('حول الفيديو GIF', { hasVideo: true }).type, 'gif');
assert.strictEqual(Video.detectVideoIntent('مقاس ريلز 9:16 للفيديو', { hasVideo: true }).ratio, '9:16');
assert.strictEqual(Video.detectVideoIntent('حول الفيديو mp4', { hasVideo: true }).format, 'mp4');
assert.strictEqual(Video.detectVideoIntent('اضغط الفيديو', { hasVideo: true }).type, 'compress');
assert.strictEqual(Video.detectVideoIntent('اكتب "أهلا" على الفيديو', { hasVideo: true }).text, 'أهلا');
assert.strictEqual(Video.detectVideoIntent('بدل صوت الفيديو', { hasVideo: true }).type, 'replaceAudio');
pass('video tool intents');

// SRT
const srt = Video.buildSrt([{ start: 0, end: 2.5, text: 'أهلا' }, { start: 2.5, end: 5, text: 'بالعالم' }]);
assert.ok(srt.includes('00:00:00,000 --> 00:00:02,500'));
assert.ok(srt.includes('أهلا'));
assert.ok(Video.segmentsFromText('one two three four five six seven eight nine', 10).length === 2);
pass('SRT building');

// Wikimedia video parsing picks a derivative + source + license
const parsed = Video.parseWikimediaVideo({ query: { pages: { 1: {
  title: 'File:Eiffel.webm',
  videoinfo: [{ url: 'https://upload.wikimedia.org/eiffel.webm',
    descriptionurl: 'https://commons.wikimedia.org/wiki/File:Eiffel.webm',
    duration: 42,
    derivatives: [
      { type: 'video/webm; codecs="vp9"', width: 1920, src: 'https://upload.wikimedia.org/eiffel-1080.webm' },
      { type: 'video/webm; codecs="vp9"', width: 640, src: 'https://upload.wikimedia.org/eiffel-640.webm' },
    ],
    extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' } } }],
} } } });
assert.strictEqual(parsed[0].videoUrl, 'https://upload.wikimedia.org/eiffel-640.webm');
assert.strictEqual(parsed[0].license, 'CC BY-SA 4.0');
pass('wikimedia video parsing');

// GIF encoder produces a valid header/trailer
const frame = new Uint8ClampedArray(4 * 4 * 4).fill(200);
const gif = Video.encodeGif([frame, frame], 4, 4, 10);
assert.strictEqual(String.fromCharCode(...gif.slice(0, 6)), 'GIF89a');
assert.strictEqual(gif[gif.length - 1], 0x3B);
pass('GIF encoder');

// Validation + naming
assert.strictEqual(Video.validateVideoFile({ type: 'video/mp4', size: 1000 }).ok, true);
assert.strictEqual(Video.validateVideoFile({ type: 'text/plain', size: 1000 }).ok, false);
assert.ok(Video.downloadFilename('video/webm').endsWith('.webm'));
assert.ok(Video.downloadFilename('audio/mpeg').endsWith('.mp3'));
pass('validation + filenames');

console.log(`video: ${n} checks passed`);
// video style conversion intent
assert.strictEqual(Video.detectVideoIntent('خليه أنمي', { hasVideo: true }).type, 'style');
assert.strictEqual(Video.detectVideoIntent('حول الفيديو لليجو', { hasVideo: true }).type, 'style');
assert.strictEqual(Video.detectVideoIntent('make it cartoon', { hasVideo: true }).type, 'style');
console.log('video style checks passed');
