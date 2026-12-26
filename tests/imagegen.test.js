'use strict';
const assert = require('assert');
const I = require('../src/imagegen.js');
const cases = [
  ['ارسم لي صورة ديناصور لطيف', 'generate'], ['ارسم قطة', 'generate'],
  ['draw an image of a cat', 'generate'], ['generate image of a robot', 'generate'],
  ['استخرج النص اللي في الصورة', 'ocr'], ['OCR this', 'ocr'],
  ['اقرأ الـ QR', 'qr'], ['scan the barcode', 'qr'],
  ['حوّلها JPG', 'convert'], ['convert to png', 'convert'],
  ['صغّر حجم الصورة', 'compress'], ['compress this image', 'compress'],
  ['شيل الخلفية', 'bgremove'], ['remove the background', 'bgremove'],
  ['استخرج الألوان من الصورة', 'palette'], ['حلل الرسم البياني', 'chart'],
  ['اعمل كولاج', 'collage'], ['مقاس انستجرام', 'social'],
  ['اكتب "أهلا بالعالم" عليها', 'overlay'], ['كبر جودة الصورة', 'upscale'],
  ['عدل الصورة خلي الخلفية بحر', 'edit'],
  ['اشرح لي الـ flexbox', null], ['عرفني بنفسك', null],
  ['اكتب كود HTML لصفحة تسجيل', null], ['اكتب لي قصيدة', null],
  ['اشرح CSS grid', null], ['غير لون الخلفية في CSS', null],
  ['حسّن جودة الكود', null], ['قلل حجم الخط', null],
  ['ايه ألوان قوس قزح؟', null], ['ايه الجدول الدراسي؟', null],
  ['اشرح qr code', null], ['how do I make an image responsive?', null],
  ['اعمل لوجو لعيادة', 'generate'], ['generate a logo', 'generate'],
];
for (const [text, type] of cases) {
  const got = I.detectImageIntent(text, { hasImage: type !== 'generate' && type !== null });
  assert.strictEqual(got && got.type, type, `${text} -> ${type}, got ${got && got.type}`);
}
assert.strictEqual(I.detectImageIntent('حوّلها JPG', { hasImage: true }).format, 'jpg');
assert.strictEqual(I.detectImageIntent('مقاس ستوري', { hasImage: true }).preset, 'story');
assert.strictEqual(I.detectImageIntent('اكتب "أهلا" عليها', { hasImage: true }).text, 'أهلا');
assert.strictEqual(I.detectImageIntent('شيل الخلفية في CSS'), null, 'no-image tool hijack');
assert.strictEqual(I.detectImageIntent('استخرج النص من الصورة'), null, 'no-image ocr hijack');
assert.ok(I.pollinationsUrl('a cat & dog', 7).includes('a%20cat%20%26%20dog'));
assert.ok(I.pollinationsUrl('x', 7).includes('seed=7'));
assert.deepStrictEqual(I.parseVerdict('{"match":true,"checks":{"subjects":true,"action":true,"objects":true,"noExtra":true,"anatomy":true},"issues":"","correctedPrompt":""}'),
  { match: true, issues: '', correctedPrompt: '' });
assert.strictEqual(I.parseVerdict('{"match":true,"issues":"","correctedPrompt":""}').match, false, 'no checklist = never verified');
assert.strictEqual(I.parseVerdict('{"match":false,"issues":"extra finger","correctedPrompt":"fix hands"}').match, false);
assert.strictEqual(I.parseVerdict('garbage'), null);
assert.ok(I.verifyPrompt('a cat').includes('a cat'));
// palette: half red half blue pixels -> contains near-red and near-blue hex
const px = new Uint8ClampedArray(400 * 4);
for (let i = 0; i < 400; i++) {
  const red = i < 200;
  px[i*4] = red ? 255 : 0; px[i*4+1] = 0; px[i*4+2] = red ? 0 : 255; px[i*4+3] = 255;
}
const pal = I.extractPalette(px, 2);
assert.ok(pal.includes('#FF0000') && pal.includes('#0000FF'), pal.join(','));
assert.deepStrictEqual(I.SOCIAL_PRESETS.story, { w: 1080, h: 1920 });
assert.strictEqual(I.detectImageIntent('ارسم لي صورة ديناصور صغير').type,'generate');
console.log('imagegen: all passed');
// v0.5.1: spelling/accent normalization + every language.
const genCases = [
  'انشئ لي صوره كلب بيجري', 'أنشئ لي صورة كلب يجري', 'اعمل صوره قطه',
  'هات صوره بحر', 'صورة كلب بيجري', 'عايز صورة أسد', 'صمم لي رسمه قطة',
  'crée une image de chat', 'dessine un chien', 'génère une image de mer',
  'crea una imagen de un perro', 'dibuja un gato',
  'erstelle ein Bild von einem Hund', 'zeichne eine Katze',
  'crea un immagine di cane', 'disegna un gatto',
  'resim oluştur: köpek', 'bir kedi çiz',
  'создай картинку собаки', 'нарисуй кота',
  '犬の画像を作って', '猫の絵を描いて', '生成一张狗的图片', '画一只猫',
  '강아지 이미지 만들어줘', '고양이 그림 그려줘',
  'create an image of a dog', 'draw a cat', 'cria uma imagem de cachorro',
  'maak een afbeelding van een hond', 'buat gambar kucing',
  'कुत्ते की तस्वीर बनाओ',
];
for (const text of genCases) {
  const got = I.detectImageIntent(text, { hasImage: false });
  assert.strictEqual(got && got.type, 'generate', `${text} -> generate, got ${got && got.type}`);
}
for (const text of ['اشرح لي الصورة دي', 'how do I draw an image in CSS?',
  'ازاي ارسم صورة بالكود؟', 'explain this image please',
  'comment dessiner une image en CSS ?', '¿cómo dibujo una imagen con código?']) {
  assert.strictEqual(I.detectImageIntent(text, { hasImage: false }), null, `${text} -> null`);
}
console.log(`imagegen extra: ${genCases.length} generate cases passed`);
// v0.5.1 web image search intent (distinct from generate) + parsers.
for (const [text, query] of [
  ['هات صورة برج إيفل من النت', 'برج إيفل'],
  ['ابحث عن صورة قطة', 'قطة'],
  ['find me a photo of the Eiffel Tower online', 'the Eiffel Tower'],
  ['cherche une image de chat', 'chat'],
  ['busca una foto de un perro', 'un perro'],
  ['suche ein Bild von einem Hund', 'einem Hund'],
  ['cerca un immagine di cane', 'cane'],
  ['найди картинку собаки', 'собаки'],
]) {
  const got = I.detectImageIntent(text, { hasImage: false });
  assert.strictEqual(got && got.type, 'websearch', `${text} -> websearch`);
  assert.strictEqual(got.query, query, `${text} query`);
}
assert.strictEqual(I.detectImageIntent('ارسم لي صورة كلب').type, 'generate');
const wiki = I.parseWikimedia({ query: { pages: { 1: {
  title: 'File:Eiffel Tower.jpg',
  imageinfo: [{ thumburl: 'https://thumb.example/e.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Eiffel_Tower.jpg',
    extmetadata: { LicenseShortName: { value: 'CC BY 2.0' } } }],
} } } });
assert.strictEqual(wiki[0].site, 'Wikimedia Commons');
assert.strictEqual(wiki[0].license, 'CC BY 2.0');
const ov = I.parseOpenverse({ results: [{ title: 'Cat', url: 'https://img.example/c.jpg',
  foreign_landing_url: 'https://flickr.example/c', source: 'flickr', license: 'by', license_version: '2.0' }] });
assert.strictEqual(ov[0].license, 'BY 2.0');
console.log('imagegen websearch checks passed');

// Fuzzy image noun (Ahmed live: «انشئ ورة كلب نايم» missing ص)
for (const t of ['انشئ ورة كلب نايم', 'انشئ سوره كلب', 'اعمل صورا قطه']) {
  assert.strictEqual(I.detectImageIntent(t).type, 'generate', t);
}
console.log('imagegen fuzzy noun checks passed');
// Contextual edit after generated image (Ahmed live exact phrase)
assert.strictEqual(I.detectImageIntent('خليها صوره كرتونيه', { hasImage: true }).type, 'edit');
assert.strictEqual(I.detectImageIntent('make it cartoon', { hasImage: true }).type, 'edit');
assert.strictEqual(I.detectImageIntent('خليها كرتونيه', {}).type, 'edit'); // app asks for image
console.log('imagegen contextual edit checks passed');
// Bare subject, no image noun (Ahmed live exact phrase: «create dog cat»)
assert.strictEqual(I.detectImageIntent('create dog cat').type, 'generate');
assert.strictEqual(I.detectImageIntent('create dog cat').subject, 'dog cat');
assert.strictEqual(I.detectImageIntent('make a robot').type, 'generate');
assert.strictEqual(I.detectImageIntent('create a function'), null, 'code stays brain');
assert.strictEqual(I.detectImageIntent('create an account'), null, 'account stays brain');
assert.strictEqual(I.detectImageIntent('make a website'), null, 'website stays brain');
console.log('imagegen bare-subject checks passed');

// v0.6.2 fuzzy create verbs for images too (voice typos تنشق/creat)
for (const t of ['تنشق لي صورة كلب', 'انشق صوره قطه', 'تنشأ صورة بحر',
  'creat an image of a dog', 'genrate picture of a cat']) {
  assert.strictEqual(I.detectImageIntent(t).type, 'generate', t);
}
assert.strictEqual(I.detectImageIntent('creat dog cat').subject, 'dog cat');
assert.strictEqual(I.detectImageIntent('تنشق كلب وقطه').type, 'generate');
assert.strictEqual(I.detectImageIntent('creat a function'), null, 'tech stays brain');
assert.strictEqual(I.detectImageIntent('اعمل حساب'), null, 'exact Arabic verb, no image noun');
assert.strictEqual(I.detectImageIntent('hello there friend'), null);
console.log('imagegen v0.6.2 fuzzy create-verb checks passed');
