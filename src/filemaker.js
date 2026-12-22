'use strict';
/* Create files any extension (v0.7.1): txt/md/code/html/csv/json,
   real minimal PDF, DOCX and XLSX (stored-zip OOXML). Pure logic. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoFileMaker = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const enc = new TextEncoder();
  function crc32(bytes) {
    let table = crc32.table;
    if (!table) {
      table = crc32.table = [];
      for (let n = 0; n < 256; n += 1) {
        let c = n;
        for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        table[n] = c >>> 0;
      }
    }
    let crc = 0xffffffff;
    for (const b of bytes) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }
  function zipStore(entries) {
    const parts = []; const central = []; let offset = 0;
    for (const { name, data } of entries) {
      const nameB = enc.encode(name);
      const bytes = typeof data === 'string' ? enc.encode(data) : data;
      const crc = crc32(bytes);
      const local = new Uint8Array(30 + nameB.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true);
      lv.setUint32(14, crc, true); lv.setUint32(18, bytes.length, true);
      lv.setUint32(22, bytes.length, true); lv.setUint16(26, nameB.length, true);
      local.set(nameB, 30);
      parts.push(local, bytes);
      const cen = new Uint8Array(46 + nameB.length);
      const cv = new DataView(cen.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
      cv.setUint32(16, crc, true); cv.setUint32(20, bytes.length, true);
      cv.setUint32(24, bytes.length, true); cv.setUint16(28, nameB.length, true);
      cv.setUint32(42, offset, true);
      cen.set(nameB, 46);
      central.push(cen);
      offset += local.length + bytes.length;
    }
    const centralSize = central.reduce((a, c) => a + c.length, 0);
    const eocd = new Uint8Array(22); const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true);
    const out = new Uint8Array(offset + centralSize + 22);
    let pos = 0;
    for (const part of [...parts, ...central, eocd]) { out.set(part, pos); pos += part.length; }
    return out;
  }
  const escXml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function makeDocx(text) {
    const paras = String(text || '').split(/\n/).map((line) =>
      `<w:p><w:r><w:t xml:space="preserve">${escXml(line)}</w:t></w:r></w:p>`).join('');
    return zipStore([
      { name: '[Content_Types].xml', data: '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
      { name: 'word/document.xml', data: `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paras}</w:body></w:document>` },
    ]);
  }
  function makeXlsx(text) {
    const rows = String(text || '').split(/\n/).filter((l) => l.length);
    const sheetRows = rows.map((line, r) => '<row r="' + (r + 1) + '">'
      + line.split(/[,\t;]/).map((cell, c) =>
        `<c r="${String.fromCharCode(65 + c)}${r + 1}" t="inlineStr"><is><t>${escXml(cell.trim())}</t></is></c>`).join('')
      + '</row>').join('');
    return zipStore([
      { name: '[Content_Types].xml', data: '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: 'xl/workbook.xml', data: '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
      { name: 'xl/worksheets/sheet1.xml', data: `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>` },
    ]);
  }
  function makePdf(text) {
    const lines = String(text || '').split(/\n/).slice(0, 45);
    const content = 'BT /F1 12 Tf 50 800 Td 16 TL '
      + lines.map((l) => `(${l.replace(/[\\()]/g, ' ').slice(0, 110)}) Tj T*`).join(' ')
      + ' ET';
    const objs = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ];
    let pdf = '%PDF-1.4\n'; const offsets = [];
    objs.forEach((body, i) => {
      offsets.push(pdf.length);
      pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    });
    const xref = pdf.length;
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`
      + offsets.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')
      + `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return enc.encode(pdf);
  }
  function makePptx(text) {
    const lines = String(text || '').split(/\n/).filter(Boolean);
    const shapes = lines.map((line, i) =>
      `<p:sp><p:nvSpPr><p:cNvPr id="${i + 2}" name="TextBox ${i + 1}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>`
      + `<p:spPr><a:xfrm><a:off x="457200" y="${457200 + i * 685800}"/><a:ext cx="8229600" cy="685800"/></a:xfrm>`
      + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>'
      + `<p:txBody><a:bodyPr wrap="square"><a:normAutofit/></a:bodyPr><a:lstStyle/>`
      + `<a:p><a:r><a:rPr lang="en-US" sz="${i === 0 ? 3200 : 1800}"/><a:t>${escXml(line)}</a:t></a:r></a:p></p:txBody></p:sp>`).join('');
    const slideLayout = '<?xml version="1.0"?><p:sldLayout xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" type="blank"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';
    const slideMaster = '<?xml version="1.0"?><p:sldMaster xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>';
    const theme = '<?xml version="1.0"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office Theme"><a:themeElements><a:clrScheme name="Office"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="44546A"/></a:dk2><a:lt2><a:srgbClr val="E7E6E6"/></a:lt2><a:accent1><a:srgbClr val="4472C4"/></a:accent1><a:accent2><a:srgbClr val="ED7D31"/></a:accent2><a:accent3><a:srgbClr val="A5A5A5"/></a:accent3><a:accent4><a:srgbClr val="FFC000"/></a:accent4><a:accent5><a:srgbClr val="5B9BD5"/></a:accent5><a:accent6><a:srgbClr val="70AD47"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="Office"><a:majorFont><a:latin typeface="Calibri"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
    return zipStore([
      { name: '[Content_Types].xml', data: '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>' },
      { name: 'ppt/presentation.xml', data: '<?xml version="1.0"?><p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId2"/></p:sldIdLst><p:sldSz cx="9144000" cy="6858000" type="screen4x3"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>' },
      { name: 'ppt/_rels/presentation.xml.rels', data: '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/></Relationships>' },
      { name: 'ppt/slides/slide1.xml', data: `<?xml version="1.0"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>` },
      { name: 'ppt/slides/_rels/slide1.xml.rels', data: '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>' },
      { name: 'ppt/slideLayouts/slideLayout1.xml', data: slideLayout },
      { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', data: '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>' },
      { name: 'ppt/slideMasters/slideMaster1.xml', data: slideMaster },
      { name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', data: '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/officeDocument/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>' },
      { name: 'ppt/theme/theme1.xml', data: theme },
    ]);
  }
  function makeOdt(text) {
    const paras = String(text || '').split(/\n/)
      .map((l) => `<text:p>${escXml(l)}</text:p>`).join('');
    return zipStore([
      { name: 'mimetype', data: 'application/vnd.oasis.opendocument.text' },
      { name: 'content.xml', data: `<?xml version="1.0"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:body><office:text>${paras}</office:text></office:body></office:document-content>` },
      { name: 'META-INF/manifest.xml', data: '<?xml version="1.0"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>' },
    ]);
  }
  const MIME = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', html: 'text/html',
    txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json' };
  function makeFile(ext, content) {
    const e = String(ext || 'txt').toLowerCase().replace(/^\./, '');
    let bytes;
    if (e === 'pdf') bytes = makePdf(content);
    else if (e === 'docx') bytes = makeDocx(content);
    else if (e === 'xlsx') bytes = makeXlsx(content);
    else if (e === 'pptx') bytes = makePptx(content);
    else if (e === 'odt') bytes = makeOdt(content);
    else if (e === 'zip') bytes = zipStore([{ name: 'nemo.txt', data: String(content || '') }]);
    else if (e === 'rtf') bytes = enc.encode('{\\rtf1\\ansi ' + String(content || '')
      .replace(/\\/g, '\\\\').replace(/\{/g, '\\{').replace(/\}/g, '\\}')
      .replace(/\n/g, '\\par ') + '}');
    else bytes = enc.encode(String(content || ''));
    return { ext: e, mime: MIME[e] || 'application/octet-stream', bytes };
  }
  const KNOWN_EXT = ['pdf','docx','xlsx','pptx','txt','md','csv','json','html','htm','xml','js','py','css','zip','rtf','odt'];
  function parseCreateFileIntent(text) {
    const t = String(text || '');
    if (/(ازاي|كيف|اشرح|how to|how do|explain)/i.test(t)) return null;
    const cvFile = /(?:اعملي|اعمل|انشئ|أنشئ|اصنع|create|make|generate)(?:لي)?\s*(?:لي\s+|me\s+)?(?:a\s+)?(?:cv|resume|سيره ذاتيه|سيرة ذاتية)\s*\.?\s*(pdf|docx|word|وورد)?/i.exec(t);
    if (cvFile) return { ext: /docx|word|وورد/i.test(cvFile[1] || '') ? 'docx' : 'pdf', topic: 'ATS CV: ' + t, name: 'cv' };
    const named = /(?:named|called|اسمه|باسم)\s+([\w\u0600-\u06ff-]+)\.([a-z0-9]{1,10})\b/i.exec(t);
    if (named && /(create|make|generate|اعمل|انشئ|اصنع)/i.test(t)) {
      return { ext: named[2].toLowerCase(), topic: t.replace(named[0], '').trim(), name: named[1] };
    }
    const kindMap = [[/excel|اكسل|إكسل/i, 'xlsx'], [/word|وورد/i, 'docx'],
      [/presentation|powerpoint|عرض تقديمي/i, 'pptx'], [/python|بايثون/i, 'py'],
      [/صفحة|page|موقع|website/i, 'html']];
    let m = /(?:اعمل|انشئ|أنشئ|اصنع|create|make|generate)\s+(?:لي\s+|me\s+)?(?:a\s+|an\s+)?(?:ملف|file)(?:\s*\.?([a-z0-9]{1,10})\b)?/i.exec(t)
      || /(?:اعمل|انشئ|أنشئ|اصنع|create|make|generate)\s+(?:لي\s+|me\s+)?(?:a\s+|an\s+)?\.?([a-z0-9]{2,10})\b/i.exec(t);
    if (!m) {
      if (!/(اعمل|انشئ|أنشئ|اصنع|create|make|generate)/i.test(t)) return null;
      const kind = kindMap.find(([re]) => re.test(t));
      if (!kind) return null;
      return { ext: kind[1], topic: t };
    }
    let ext = (m[1] || 'txt').toLowerCase();
    if (!m[1]) {
      const kind = kindMap.find(([re]) => re.test(t));
      if (kind) return { ext: kind[1], topic: t };
    }
    if (!KNOWN_EXT.includes(ext)) {
      /* «create a file about cats» / «اعمل ملف عن الكلاب»: default txt,
         the word after file is topic, not extension. */
      const kind = kindMap.find(([re]) => re.test(t));
      if (kind) return { ext: kind[1], topic: t };
      if (/ملف|file/i.test(m[0])) ext = 'txt';
      else return null;
    }
    const topic = t.slice(m.index + m[0].length).replace(/^[\s:،-]+/, '').trim();
    return { ext, topic: KNOWN_EXT.includes((m[1] || '').toLowerCase()) ? topic : (m[1] ? m[1] + ' ' + topic : topic) };
  }
  function makePdfImage(jpegBytes, width, height) {
    const head = enc.encode('%PDF-1.4\n');
    const content = `q ${width} 0 0 ${height} 0 0 cm /Im1 Do Q`;
    const objs = [
      enc.encode('<< /Type /Catalog /Pages 2 0 R >>'),
      enc.encode('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
      enc.encode(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> >> >>`),
      enc.encode(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`),
      null, // image object assembled below
    ];
    const imgHead = enc.encode(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`);
    const imgTail = enc.encode('\nendstream');
    objs[4] = new Uint8Array(imgHead.length + jpegBytes.length + imgTail.length);
    objs[4].set(imgHead); objs[4].set(jpegBytes, imgHead.length);
    objs[4].set(imgTail, imgHead.length + jpegBytes.length);
    const parts = [head]; const offsets = []; let pos = head.length;
    objs.forEach((body, i) => {
      const pre = enc.encode(`${i + 1} 0 obj\n`);
      const post = enc.encode('\nendobj\n');
      offsets.push(pos);
      parts.push(pre, body, post);
      pos += pre.length + body.length + post.length;
    });
    const xref = pos;
    parts.push(enc.encode(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`
      + offsets.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')
      + `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`));
    const out = new Uint8Array(parts.reduce((a, x) => a + x.length, 0));
    let at = 0;
    for (const part of parts) { out.set(part, at); at += part.length; }
    return out;
  }
  return { makeFile, makePdf, makePdfImage, makeDocx, makeXlsx, zipStore, parseCreateFileIntent, MIME };
});
