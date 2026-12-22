'use strict';
const assert = require('assert');
const zlib = require('zlib');
const Documents = require('../src/documents.js');
let n = 0;
function pass(name) { n += 1; console.log(`ok ${n} - ${name}`); }

/* --- programmatic ZIP builder (store + optional deflate) --- */
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c;
  }
  return table;
})();
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function makeZip(entries) { // entries: [{name, data(string|Buffer), deflate?}]
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const raw = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, 'utf8');
    const stored = entry.deflate ? zlib.deflateRawSync(raw) : raw;
    const method = entry.deflate ? 8 : 0;
    const crc = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(stored.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, stored);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(stored.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += local.length + nameBuf.length + stored.length;
  }
  const cdSize = centrals.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdSize, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, eocd]);
}
const ab = (buf) => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);

function makeDocx() {
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
<w:p><w:r><w:t>تقرير المبيعات &amp; الأرباح</w:t></w:r></w:p>
<w:p><w:r><w:t xml:space="preserve">Hello </w:t></w:r><w:r><w:t>World &#8212; 2026</w:t></w:r><w:br/><w:r><w:t>Second line</w:t></w:r></w:p>
<w:tbl>
<w:tr><w:tc><w:p><w:r><w:t>المنتج</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>السعر</w:t></w:r></w:p></w:tc></w:tr>
<w:tr><w:tc><w:p><w:r><w:t>قلم</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>25</w:t></w:r></w:p></w:tc></w:tr>
</w:tbl>
<w:p><w:r><w:t>النهاية</w:t></w:r></w:p>
</w:body></w:document>`;
  const headerXml = `<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:p><w:r><w:t>شركة النور</w:t></w:r></w:p></w:hdr>`;
  return makeZip([
    { name: '[Content_Types].xml', data: '<Types/>' },
    { name: 'word/document.xml', data: documentXml, deflate: true },
    { name: 'word/header1.xml', data: headerXml },
  ]);
}
function makeXlsx() {
  const serial = Date.UTC(2024, 0, 15) / 86400000 + 25569; // 2024-01-15
  const workbook = `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
    xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="المبيعات" sheetId="1" r:id="rId1"/><sheet name="Notes" sheetId="2" r:id="rId2"/></sheets></workbook>`;
  const rels = `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="x/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="x/worksheet" Target="worksheets/sheet2.xml"/></Relationships>`;
  const shared = `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="3">
<si><t>الاسم</t></si><si><r><t>أحمد </t></r><r><t>علي</t></r></si><si><t>القاهرة</t></si></sst>`;
  const styles = `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts>
<cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="14" applyNumberFormat="1"/><xf numFmtId="164" applyNumberFormat="1"/></cellXfs></styleSheet>`;
  const sheet1 = `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="s"><v>2</v></c></row>
<row r="2"><c r="A2"><v>42.5</v></c><c r="B2" t="b"><v>1</v></c><c r="C2" s="1"><v>${serial}</v></c><c r="D2" t="inlineStr"><is><t>مباشر</t></is></c></row>
<row r="3"><c r="A3"><f>SUM(A2:A2)</f><v>42.5</v></c><c r="B3"><f>A2*2</f></c></row>
</sheetData></worksheet>`;
  const sheet2 = `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
<row r="1"><c r="A1" t="inlineStr"><is><t>second sheet</t></is></c></row>
</sheetData></worksheet>`;
  return makeZip([
    { name: 'xl/workbook.xml', data: workbook, deflate: true },
    { name: 'xl/_rels/workbook.xml.rels', data: rels },
    { name: 'xl/sharedStrings.xml', data: shared, deflate: true },
    { name: 'xl/styles.xml', data: styles },
    { name: 'xl/worksheets/sheet1.xml', data: sheet1, deflate: true },
    { name: 'xl/worksheets/sheet2.xml', data: sheet2 },
  ]);
}
function makePdf() {
  const content1 = [
    'BT /F1 24 Tf 72 720 Td (Hello \\(World\\)) Tj ET',
    'BT /F1 12 Tf 72 690 Td [(Ahmed) -250 (Ali) 40 ()] TJ ET',
    "BT /F1 12 Tf 72 660 Td (First) Tj (Second line) ' ET",
  ].join('\n');
  const content2 = 'BT /F2 12 Tf 72 720 Td <00010002> Tj 0 -20 Td <001000110012> Tj ET';
  const cmap = `/CIDInit /ProcSet findresource begin
12 dict begin begincmap
1 begincodespacerange <0000> <FFFF> endcodespacerange
2 beginbfchar
<0001> <0041>
<0002> <0627>
endbfchar
1 beginbfrange
<0010> <0012> <0042>
endbfrange
endcmap end end`;
  const flate = zlib.deflateSync(Buffer.from(content2, 'latin1'));
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /Contents 5 0 R /Resources << /Font << /F1 7 0 R >> >> >>',
    '<< /Type /Page /Parent 2 0 R /Contents 6 0 R /Resources << /Font << /F2 8 0 R >> >> >>',
    { dict: `<< /Length ${content1.length} >>`, stream: Buffer.from(content1, 'latin1') },
    { dict: `<< /Length ${flate.length} /Filter /FlateDecode >>`, stream: flate },
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type0 /BaseFont /Fake /ToUnicode 9 0 R >>',
    { dict: `<< /Length ${cmap.length} >>`, stream: Buffer.from(cmap, 'latin1') },
  ];
  const parts = [Buffer.from('%PDF-1.4\n', 'latin1')];
  objects.forEach((obj, i) => {
    parts.push(Buffer.from(`${i + 1} 0 obj\n`, 'latin1'));
    if (typeof obj === 'string') parts.push(Buffer.from(`${obj}\nendobj\n`, 'latin1'));
    else {
      parts.push(Buffer.from(`${obj.dict}\nstream\n`, 'latin1'), obj.stream,
        Buffer.from('\nendstream\nendobj\n', 'latin1'));
    }
  });
  parts.push(Buffer.from('trailer << /Root 1 0 R >>\n%%EOF\n', 'latin1'));
  return Buffer.concat(parts);
}

(async () => {
  // TXT: UTF-8 Arabic, UTF-16LE BOM, legacy windows-1256
  let doc = await Documents.parseFile({
    name: 'notes.txt', arrayBuffer: ab(Buffer.from('أهلا بالعالم\nسطر تاني', 'utf8')),
  });
  assert.strictEqual(doc.kind, 'txt');
  assert.ok(doc.text.includes('أهلا بالعالم'));
  assert.strictEqual(doc.chars, doc.text.length);
  assert.deepStrictEqual(doc.tables, []);
  const utf16 = Buffer.concat([Buffer.from([0xFF, 0xFE]),
    Buffer.from('سلام يا أحمد', 'utf16le')]);
  doc = await Documents.parseFile({ name: 'a.txt', arrayBuffer: ab(utf16) });
  assert.ok(doc.text.includes('سلام يا أحمد'), doc.text);
  doc = await Documents.parseFile({
    name: 'old.txt', arrayBuffer: ab(Buffer.from([0xD3, 0xE1, 0xC7, 0xE3])),
  });
  assert.strictEqual(doc.text, 'سلام');
  pass('TXT utf8/utf16/windows-1256');

  // CSV: quoted commas, embedded newline, escaped quotes, ; delimiter
  doc = await Documents.parseFile({
    name: 'data.csv',
    arrayBuffer: ab(Buffer.from(
      'name,note,price\n"أحمد, علي","قال ""أهلا""\nوسطر تاني",25\nسارة,عادي,30', 'utf8')),
  });
  assert.strictEqual(doc.kind, 'csv');
  assert.strictEqual(doc.tables[0].rows[1][0], 'أحمد, علي');
  assert.ok(doc.tables[0].rows[1][1].includes('قال "أهلا"'));
  assert.ok(doc.tables[0].rows[1][1].includes('سطر تاني'));
  assert.ok(doc.text.includes('سارة\tعادي\t30'));
  const semi = Documents.parseCsv('a;b;c\n1;2;3');
  assert.deepStrictEqual(semi[1], ['1', '2', '3']);
  pass('CSV quoting + delimiter detection');

  // DOCX: deflated document.xml, entities, table, header
  doc = await Documents.parseFile({ name: 'report.docx', arrayBuffer: ab(makeDocx()) });
  assert.strictEqual(doc.kind, 'docx');
  assert.ok(doc.text.includes('تقرير المبيعات & الأرباح'), doc.text);
  assert.ok(doc.text.includes('Hello World — 2026'));
  assert.ok(doc.text.includes('Second line'));
  assert.ok(doc.text.includes('شركة النور'), 'header included');
  assert.strictEqual(doc.tables.length, 1);
  assert.deepStrictEqual(doc.tables[0].rows,
    [['المنتج', 'السعر'], ['قلم', '25']]);
  assert.ok(doc.text.includes('قلم\t25'));
  // extension-less zip sniffing
  doc = await Documents.parseFile({ name: 'download.bin', arrayBuffer: ab(makeDocx()) });
  assert.strictEqual(doc.kind, 'docx');
  pass('DOCX paragraphs/table/header/deflate');

  // XLSX: shared strings, sparse cells, bool, date, inline, formulas, 2 sheets
  doc = await Documents.parseFile({ name: 'book.xlsx', arrayBuffer: ab(makeXlsx()) });
  assert.strictEqual(doc.kind, 'xlsx');
  assert.strictEqual(doc.tables.length, 2);
  assert.strictEqual(doc.tables[0].name, 'المبيعات');
  assert.deepStrictEqual(doc.tables[0].rows[0], ['الاسم', 'أحمد علي', '', 'القاهرة']);
  assert.deepStrictEqual(doc.tables[0].rows[1], ['42.5', 'TRUE', '2024-01-15', 'مباشر']);
  assert.deepStrictEqual(doc.tables[0].rows[2], ['42.5', '=A2*2', '', '']);
  assert.strictEqual(doc.tables[1].rows[0][0], 'second sheet');
  assert.ok(doc.text.includes('## المبيعات'));
  assert.ok(doc.text.includes('## Notes'));
  pass('XLSX sharedStrings/sheets/date/formula');

  // PDF: literal Tj + escapes, TJ spacing, ' operator, FlateDecode,
  // hex strings through ToUnicode bfchar + bfrange, page count
  doc = await Documents.parseFile({ name: 'doc.pdf', arrayBuffer: ab(makePdf()) });
  assert.strictEqual(doc.kind, 'pdf');
  assert.strictEqual(doc.pages, 2);
  assert.ok(doc.text.includes('Hello (World)'), doc.text);
  assert.ok(doc.text.includes('Ahmed Ali'), doc.text);
  assert.ok(doc.text.includes('Second line'), doc.text);
  assert.ok(doc.text.includes('Aا'), doc.text);
  assert.ok(doc.text.includes('BCD'), doc.text);
  pass('PDF FlateDecode/Tj/TJ/ToUnicode');

  // PDF with no text layer: honest warning, no invented text
  const blankPdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Page /Contents 2 0 R >>\n'
    + 'endobj\n2 0 obj\n<< /Length 0 >>\nstream\n\nendstream\nendobj\n%%EOF', 'latin1');
  doc = await Documents.parseFile({ name: 'scan.pdf', arrayBuffer: ab(blankPdf) });
  assert.strictEqual(doc.text, '');
  assert.ok(doc.warnings.includes('no-extractable-text'));
  pass('PDF scanned/no-text warning');

  // Errors carry codes
  await assert.rejects(
    Documents.parseFile({ name: 'x.exe', arrayBuffer: ab(Buffer.from('MZ1234')) }),
    (e) => e.code === 'unsupported');
  await assert.rejects(
    Documents.parseFile({ name: 'x.docx', arrayBuffer: ab(Buffer.from('PK\x03\x04junk')) }),
    (e) => e.code === 'corrupt-zip');
  await assert.rejects(
    Documents.parseFile({ name: 'x.txt', arrayBuffer: ab(Buffer.alloc(2048, 97)) },
      { maxBytes: 1024 }),
    (e) => e.code === 'too-large');
  await assert.rejects(
    Documents.parseFile({ name: 'x.pdf', arrayBuffer: ab(Buffer.from(
      '%PDF-1.4\ntrailer << /Encrypt 5 0 R >>\n%%EOF', 'latin1')) }),
    (e) => e.code === 'encrypted');
  await assert.rejects(Documents.parseFile({ name: 'x.txt' }),
    (e) => e.code === 'bad-input');
  pass('error codes unsupported/corrupt/too-large/encrypted');

  // chunkText: bounds, overlap, coverage, empty
  assert.deepStrictEqual(Documents.chunkText('   '), []);
  assert.deepStrictEqual(Documents.chunkText('قصير'), ['قصير']);
  const para = 'هذه فقرة تجريبية طويلة نسبيا لاختبار التقطيع والتداخل بين الأجزاء. ';
  const longText = Array.from({ length: 60 }, (_, i) => `فقرة ${i}. ${para.repeat(3)}`)
    .join('\n\n');
  const chunks = Documents.chunkText(longText, { maxChars: 1000, overlap: 150 });
  assert.ok(chunks.length > 5, `chunks=${chunks.length}`);
  assert.ok(chunks.every((c) => c.length <= 1000));
  assert.ok(chunks[0].includes('فقرة 0'));
  assert.ok(chunks[chunks.length - 1].includes('فقرة 59'));
  const tailWords = chunks[0].slice(-80).split(/\s+/).filter((w) => w.length > 3);
  assert.ok(tailWords.some((w) => chunks[1].includes(w)), 'overlap carries context');
  pass('chunkText bounds/overlap/coverage');

  // buildQAPrompt: grounded instructions + relevant-chunk picking
  const filler = Array.from({ length: 30 },
    (_, i) => `Filler section ${i} about cooking rice and pasta dishes at home.`).join('\n\n');
  const bigDoc = {
    name: 'contract.docx', kind: 'docx',
    text: `${filler}\n\nThe zebra clause says the payment deadline is 45 days.\n\n${filler}`,
  };
  const prompt = Documents.buildQAPrompt({
    question: 'What is the zebra payment deadline?', document: bigDoc, maxChars: 2000,
  });
  assert.ok(prompt.includes('ONLY the document excerpts'));
  assert.ok(prompt.includes('not mentioned in the document'));
  assert.ok(prompt.includes('45 days'), 'relevant chunk picked');
  assert.ok(prompt.includes('most relevant excerpts'));
  assert.ok(prompt.includes('same language as the question'));
  const summary = Documents.buildQAPrompt('لخص المستند ده', 'نص قصير عن الروبوتات');
  assert.ok(summary.includes('نص قصير عن الروبوتات'));
  assert.ok(summary.includes('لخص المستند ده'));
  const noQ = Documents.buildQAPrompt({ document: { name: 'a.txt', text: 'hello' } });
  assert.ok(noQ.includes('Summarize'));
  pass('buildQAPrompt grounding + relevance');

  console.log(`documents: ${n} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
