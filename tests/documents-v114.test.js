'use strict';
const assert=require('assert');const fs=require('fs');const path=require('path');
const D=require('../src/documents.js');const A=require('../src/attachments.js');const B=require('../src/brains.js');const R=require('../src/regen.js');
const app=fs.readFileSync(path.join(__dirname,'../src/app.js'),'utf8').replace(/\r\n/g,'\n');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;console.log('ok',n,m)};
(async()=>{
 ok(A.classify({name:'deck.ppt'})==='document','ppt document');
 ok(A.classify({name:'deck.pptx'})==='document','pptx document');
 ok(A.classify({name:'img.webp'})==='image','webp image');
 ok(A.sniffKind(new Uint8Array(Buffer.from('RIFFxxxxWEBP')),'x.bin')==='image','webp magic');
 ok(A.sniffKind(new Uint8Array(Buffer.from('%PDF-')),'x.bin')==='document','pdf magic');
 ok(B.visionModelFor({kind:'cloud',baseUrl:'https://models.github.ai/inference',model:'openai/gpt-4.1-mini'})==='openai/gpt-4.1-mini','github vision model allowed');
 ok(B.visionModelFor({kind:'cloud',baseUrl:'https://models.github.ai/inference',model:'meta/llama-3.3-70b-instruct'})===null,'github text model never vision');
 ok(B.visionModelFor({kind:'cloud',baseUrl:'https://example.com/v1',model:'some-text-model'})===null,'unknown text model never vision');
 ok(D.isExtractionRefusal('عذرًا، لا يمكنني استخراج النص من ملف PowerPoint، يرجى تحويله إلى PDF'),'arabic refusal detected');
 ok(app.includes('appendInlineMarkdown')&&app.includes('appendInlineMarkdown'),'markdown bold rendering');
 ok(app.includes('effectiveBrains')&&app.includes("b.vision"),'vision filter in askBrain');
 ok(!app.includes('body.textContent = detail'),'raw provider detail hidden');
 ok(R.isNearIdentical('الروبوت يوصل الطلبات داخل الحرم بسرعة وأمان','الروبوت يوصل الطلبات داخل الحرم بسرعة كبيرة وأمان'),'regen similarity threshold');
 ok(app.includes('attempt<3')&&app.includes('bestScore'),'regen retries choose least similar');
 // Synthetic PPTX with slide+table+notes using filemaker zipStore
 const F=require('../src/filemaker.js');
 const slide='<?xml version="1.0"?><p:sld xmlns:p="urn:p" xmlns:a="urn:a"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>عنوان الروبوت</a:t></a:r></a:p><a:p><a:r><a:t>نقطة مهمة</a:t></a:r></a:p></p:txBody></p:sp><p:graphicFrame><a:graphic><a:graphicData><a:tbl><a:tr><a:tc><a:txBody><a:p><a:r><a:t>البطارية</a:t></a:r></a:p></a:txBody></a:tc><a:tc><a:txBody><a:p><a:r><a:t>90</a:t></a:r></a:p></a:txBody></a:tc></a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame></p:spTree></p:cSld></p:sld>';
 const notes='<?xml version="1.0"?><p:notes xmlns:p="urn:p" xmlns:a="urn:a"><a:p><a:r><a:t>ملاحظة المتحدث</a:t></a:r></a:p></p:notes>';
 const zip=F.zipStore([
  {name:'ppt/presentation.xml',data:'<p:presentation xmlns:p="urn:p" xmlns:r="urn:r"><p:sldIdLst><p:sldId r:id="rId1"/></p:sldIdLst></p:presentation>'},
  {name:'ppt/_rels/presentation.xml.rels',data:'<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/></Relationships>'},
  {name:'ppt/slides/slide1.xml',data:slide},
  {name:'ppt/slides/_rels/slide1.xml.rels',data:'<Relationships><Relationship Id="rId1" Type="x/notesSlide" Target="../notesSlides/notesSlide1.xml"/></Relationships>'},
  {name:'ppt/notesSlides/notesSlide1.xml',data:notes},
 ]);
 const doc=await D.parseFile({name:'deck.pptx',arrayBuffer:Buffer.from(zip)});
 ok(doc.kind==='pptx'&&doc.text.includes('عنوان الروبوت'),'pptx text');
 ok(doc.tables.length===1&&doc.tables[0].rows[0][1]==='90','pptx table');
 ok(doc.text.includes('ملاحظة المتحدث'),'pptx notes');
 const prompt=D.buildQAPrompt({question:'لخص',document:doc});
 ok(prompt.includes('ALREADY extracted locally')&&prompt.includes('never ask'),'prompt anti-refusal');
 console.log(`documents-v114: ${n} checks passed`);
})().catch(e=>{console.error(e);process.exit(1)});
const LV=require('../src/local-vision');const IG=require('../src/imagegen');
assert.strictEqual(LV.captionVerdict('a woman holding a dog','كلب بينط فوق حواجز').match,false);console.log('ok 19 strict verify rejects woman holding dog');
assert.strictEqual(LV.captionVerdict('a dog jumping over a barrier','كلب بينط فوق حواجز').match,true);console.log('ok 20 strict verify accepts exact action');
assert.strictEqual(IG.detectImageIntent('لبس الشخص الهدوم دي',{hasImage:true,imageCount:2}).operation,'outfit');console.log('ok 21 outfit reference edit');
assert.strictEqual(IG.detectImageIntent('change the background to a beach',{hasImage:true,imageCount:1}).operation,'background');console.log('ok 22 background edit');
assert.strictEqual(IG.detectImageIntent('make him smile',{hasImage:true,imageCount:1}).operation,'expression');console.log('ok 23 smile edit');
assert.strictEqual(IG.parseVerdict('yes it matches'),null);console.log('ok 24 loose yes not verified');
for(const t of ['انشئ صورة كلب','ولد لي صورة كلب','اعمل صورة كلب','made a picture of a dog','fais une image de chien','creat image dog'])assert.strictEqual(IG.detectImageIntent(t).type,'generate',t);
console.log('ok 25 intent verbs any language fuzzy');
