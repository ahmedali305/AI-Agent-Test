'use strict';
/* Nemo AI document tools: offline, dependency-free parsers for
   TXT / CSV / DOCX / XLSX / PPTX / PDF / ODF / EPUB / RTF / legacy Office so the user can attach a file and
   ask questions about it without any network or npm package.
   ZIP (DOCX/XLSX) is read with a minimal central-directory reader;
   DEFLATE uses Node zlib in tests/Electron-main and the browser
   DecompressionStream in the renderer. PDF text comes from content
   streams (FlateDecode, Tj/TJ/'/" operators, basic ToUnicode CMaps).
   Honest limits: no OCR (scanned PDFs yield no text), no encrypted
   files, no legacy .doc/.xls, PDF object streams are not unpacked
   (content streams are normally plain objects, so text still
   extracts; font/page metadata inside ObjStm may be missed), and
   complex PDF layout/RTL ordering is approximated, not reconstructed. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoDocuments = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const MAX_FILE_BYTES = 25 * 1024 * 1024; // attach limit
  const MAX_TEXT_CHARS = 2 * 1024 * 1024; // extracted-text cap
  const MAX_ZIP_ENTRIES = 2000;
  const MAX_ENTRY_BYTES = 50 * 1024 * 1024; // per zip entry, uncompressed
  const MAX_TOTAL_UNCOMPRESSED = 100 * 1024 * 1024; // zip-bomb guard
  const MAX_TABLE_ROWS = 50000;
  const MAX_TABLE_COLS = 256;
  const SUPPORTED_EXTENSIONS = ['txt','md','csv','tsv','docx','xlsx','pptx','ppsx','pptm','pdf','ppt','doc','xls','odt','ods','odp','rtf','epub','html','htm','json','xml'];

  let nodeZlib = null;
  try {
    if (typeof require === 'function' && typeof module !== 'undefined') {
      nodeZlib = require('zlib'); // Node / tests only; absent in renderer
    }
  } catch (e) { nodeZlib = null; }

  function docError(code, message) {
    const err = new Error(message);
    err.code = code;
    return err;
  }
  function toBytes(input) {
    if (!input) return new Uint8Array(0);
    if (ArrayBuffer.isView(input)) { // Uint8Array/Buffer/DataView, any realm
      return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    }
    if (input instanceof ArrayBuffer
        || (typeof input === 'object' && typeof input.byteLength === 'number'
          && typeof input.slice === 'function')) { // ArrayBuffer, any realm
      return new Uint8Array(input);
    }
    if (Array.isArray(input)) return Uint8Array.from(input);
    throw docError('bad-input', 'parseFile needs { name, arrayBuffer }');
  }
  /* Inflate with a hard output cap. format: 'deflate' (zlib wrapper,
     PDF FlateDecode) or 'deflate-raw' (zip entries). */
  async function inflate(bytes, format, cap) {
    const limit = cap || MAX_ENTRY_BYTES;
    if (nodeZlib) {
      const fn = format === 'deflate' ? nodeZlib.inflateSync : nodeZlib.inflateRawSync;
      try {
        return new Uint8Array(fn(bytes, { maxOutputLength: limit }));
      } catch (e) {
        if (format === 'deflate') { // some PDFs store raw deflate
          return new Uint8Array(nodeZlib.inflateRawSync(bytes, { maxOutputLength: limit }));
        }
        throw e;
      }
    }
    if (typeof DecompressionStream === 'undefined') {
      throw docError('no-inflate', 'DecompressionStream is not available here');
    }
    const tryStream = async (fmt) => {
      const stream = new Blob([bytes]).stream()
        .pipeThrough(new DecompressionStream(fmt));
      const reader = stream.getReader();
      const parts = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > limit) {
          try { await reader.cancel(); } catch (e) { /* ignore */ }
          throw docError('too-large', 'Decompressed data exceeds the size limit');
        }
        parts.push(value);
      }
      const out = new Uint8Array(total);
      let off = 0;
      for (const p of parts) { out.set(p, off); off += p.length; }
      return out;
    };
    try { return await tryStream(format); } catch (e) {
      if (format === 'deflate' && e.code !== 'too-large') return tryStream('deflate-raw');
      throw e;
    }
  }
  function decodeText(bytes) {
    if (bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
      return new TextDecoder('utf-8').decode(bytes.subarray(3));
    }
    if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) {
      return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    }
    if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
      return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    }
    // UTF-16 without BOM: NULs clustered on one side.
    if (bytes.length >= 4) {
      let even0 = 0; let odd0 = 0;
      const n = Math.min(bytes.length, 512);
      for (let i = 0; i < n; i += 1) {
        if (bytes[i] === 0) { if (i % 2) odd0 += 1; else even0 += 1; }
      }
      if (odd0 > n / 8 && even0 === 0) return new TextDecoder('utf-16le').decode(bytes);
      if (even0 > n / 8 && odd0 === 0) return new TextDecoder('utf-16be').decode(bytes);
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (e) {
      // Legacy Arabic Windows files are usually windows-1256.
      try { return new TextDecoder('windows-1256').decode(bytes); } catch (e2) {
        return new TextDecoder('utf-8').decode(bytes);
      }
    }
  }
  function xmlDecode(s) {
    return String(s || '')
      .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
      .replace(/&amp;/g, '&');
  }
  function capText(text, warnings) {
    let out = String(text || '').replace(/\r\n?/g, '\n')
      .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (out.length > MAX_TEXT_CHARS) {
      out = out.slice(0, MAX_TEXT_CHARS);
      warnings.push('text-truncated');
    }
    return out;
  }
  function extensionOf(name) {
    const m = /\.([a-z0-9]+)$/i.exec(String(name || '').trim());
    return m ? m[1].toLowerCase() : '';
  }

  /* ---------------- minimal ZIP reader (store + deflate) ---------------- */
  function readZipDirectory(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // End Of Central Directory: scan the tail (comment up to 64KiB).
    let eocd = -1;
    const min = Math.max(0, bytes.length - 22 - 65536);
    for (let i = bytes.length - 22; i >= min; i -= 1) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw docError('corrupt-zip', 'Not a valid ZIP/DOCX/XLSX file');
    let count = view.getUint16(eocd + 10, true);
    let cdOffset = view.getUint32(eocd + 16, true);
    if (count === 0xFFFF || cdOffset === 0xFFFFFFFF) {
      // ZIP64 locator sits right before the EOCD.
      const loc = eocd - 20;
      if (loc < 0 || view.getUint32(loc, true) !== 0x07064b50) {
        throw docError('corrupt-zip', 'ZIP64 directory not found');
      }
      const z64 = Number(view.getBigUint64(loc + 8, true));
      if (view.getUint32(z64, true) !== 0x06064b50) {
        throw docError('corrupt-zip', 'ZIP64 directory not found');
      }
      count = Number(view.getBigUint64(z64 + 32, true));
      cdOffset = Number(view.getBigUint64(z64 + 48, true));
    }
    if (count > MAX_ZIP_ENTRIES) throw docError('too-large', 'Too many entries in file');
    const entries = new Map();
    let p = cdOffset;
    let totalUncompressed = 0;
    for (let i = 0; i < count; i += 1) {
      if (p + 46 > bytes.length || view.getUint32(p, true) !== 0x02014b50) {
        throw docError('corrupt-zip', 'Corrupt ZIP central directory');
      }
      const flags = view.getUint16(p + 8, true);
      const method = view.getUint16(p + 10, true);
      let compSize = view.getUint32(p + 20, true);
      let size = view.getUint32(p + 24, true);
      const nameLen = view.getUint16(p + 28, true);
      const extraLen = view.getUint16(p + 30, true);
      const commentLen = view.getUint16(p + 32, true);
      let localOffset = view.getUint32(p + 42, true);
      const nameBytes = bytes.subarray(p + 46, p + 46 + nameLen);
      const name = new TextDecoder('utf-8').decode(nameBytes);
      // ZIP64 extra field carries the real values when 0xFFFFFFFF.
      let ep = p + 46 + nameLen;
      const extraEnd = ep + extraLen;
      while (ep + 4 <= extraEnd) {
        const tag = view.getUint16(ep, true);
        const len = view.getUint16(ep + 2, true);
        if (tag === 0x0001) {
          let q = ep + 4;
          if (size === 0xFFFFFFFF) { size = Number(view.getBigUint64(q, true)); q += 8; }
          if (compSize === 0xFFFFFFFF) { compSize = Number(view.getBigUint64(q, true)); q += 8; }
          if (localOffset === 0xFFFFFFFF) localOffset = Number(view.getBigUint64(q, true));
        }
        ep += 4 + len;
      }
      if (flags & 0x1) throw docError('encrypted', 'File is password-protected');
      if (size > MAX_ENTRY_BYTES) throw docError('too-large', `Entry ${name} is too large`);
      totalUncompressed += size;
      if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED) {
        throw docError('too-large', 'File expands beyond the size limit');
      }
      entries.set(name, { name, method, compSize, size, localOffset });
      p += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  }
  async function unzipEntry(bytes, entry) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const p = entry.localOffset;
    if (p + 30 > bytes.length || view.getUint32(p, true) !== 0x04034b50) {
      throw docError('corrupt-zip', `Corrupt ZIP entry ${entry.name}`);
    }
    const nameLen = view.getUint16(p + 26, true);
    const extraLen = view.getUint16(p + 28, true);
    const start = p + 30 + nameLen + extraLen;
    const data = bytes.subarray(start, start + entry.compSize);
    if (entry.method === 0) return new Uint8Array(data);
    if (entry.method === 8) return inflate(data, 'deflate-raw', MAX_ENTRY_BYTES);
    throw docError('unsupported-zip', `Unsupported ZIP compression method ${entry.method}`);
  }
  async function unzipText(bytes, entries, name) {
    const entry = entries.get(name);
    if (!entry) return null;
    return decodeText(await unzipEntry(bytes, entry));
  }

  /* ---------------- TXT / CSV ---------------- */
  function detectDelimiter(firstLine) {
    const counts = { ',': 0, ';': 0, '\t': 0, '|': 0 };
    let quoted = false;
    for (const ch of firstLine) {
      if (ch === '"') quoted = !quoted;
      else if (!quoted && ch in counts) counts[ch] += 1;
    }
    let best = ','; let bestN = 0;
    for (const [d, n] of Object.entries(counts)) {
      if (n > bestN) { best = d; bestN = n; }
    }
    return best;
  }
  function parseCsv(text, delimiter) {
    const src = String(text || '').replace(/^\uFEFF/, '');
    const delim = delimiter || detectDelimiter(src.split(/\r?\n/, 1)[0] || '');
    const rows = [];
    let row = []; let cell = ''; let quoted = false;
    for (let i = 0; i < src.length; i += 1) {
      const ch = src[i];
      if (quoted) {
        if (ch === '"') {
          if (src[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false;
        } else cell += ch;
      } else if (ch === '"' && cell === '') quoted = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && src[i + 1] === '\n') i += 1;
        row.push(cell); cell = '';
        rows.push(row); row = [];
        if (rows.length >= MAX_TABLE_ROWS) break;
      } else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
  }
  function rowsToText(rows) {
    return rows.map((r) => r.map((c) => String(c == null ? '' : c)).join('\t')).join('\n');
  }

  /* ---------------- DOCX ---------------- */
  /* Linear XML scan: paragraphs -> lines, tables -> rows of cells,
     cell text also lands in the main text as tab-separated lines. */
  function parseDocxXml(xml, tables) {
    const lines = [];
    let para = '';
    const tableStack = [];
    const tokenRe = /<[^>]+>|[^<]+/g;
    let m;
    const flushPara = () => {
      const t = para.replace(/[ \t]+/g, ' ').trim();
      para = '';
      const tbl = tableStack[tableStack.length - 1];
      if (tbl && tbl.cell !== null) {
        if (t) tbl.cell.push(t);
      } else if (t) lines.push(t);
    };
    while ((m = tokenRe.exec(xml)) !== null) {
      const tok = m[0];
      if (tok[0] !== '<') {
        // Character data only matters inside <w:t> (handled below via
        // lastTag); other text nodes are whitespace between tags.
        if (parseDocxXml._inText) para += xmlDecode(tok);
        continue;
      }
      const tag = /^<\s*(\/?)\s*(?:[A-Za-z0-9_-]+:)?([A-Za-z0-9_-]+)/.exec(tok);
      if (!tag) continue;
      const closing = tag[1] === '/';
      const selfClose = /\/\s*>$/.test(tok);
      const name = tag[2];
      if (name === 't') parseDocxXml._inText = !closing && !selfClose;
      else if (name === 'tab' && !closing) para += '\t';
      else if ((name === 'br' || name === 'cr') && !closing) para += '\n';
      else if (name === 'p' && closing) flushPara();
      else if (name === 'tbl' && !closing && !selfClose) {
        tableStack.push({ rows: [], row: null, cell: null });
      } else if (name === 'tr' && tableStack.length) {
        const tbl = tableStack[tableStack.length - 1];
        if (!closing) tbl.row = [];
        else if (tbl.row) { tbl.rows.push(tbl.row); tbl.row = null; }
      } else if (name === 'tc' && tableStack.length) {
        const tbl = tableStack[tableStack.length - 1];
        if (!closing) tbl.cell = [];
        else if (tbl.cell !== null) {
          const cellText = tbl.cell.join('\n');
          if (tbl.row) tbl.row.push(cellText);
          tbl.cell = null;
        }
      } else if (name === 'tbl' && closing && tableStack.length) {
        const tbl = tableStack.pop();
        if (tbl.rows.length) {
          tables.push({ name: `Table ${tables.length + 1}`, rows: tbl.rows });
          if (!tableStack.length) lines.push(rowsToText(tbl.rows));
        }
      }
    }
    flushPara();
    parseDocxXml._inText = false;
    return lines;
  }
  async function parseDocx(bytes) {
    const entries = readZipDirectory(bytes);
    if (!entries.has('word/document.xml')) {
      throw docError('unsupported', 'ZIP file is not a DOCX document');
    }
    const warnings = [];
    const tables = [];
    const parts = ['word/document.xml'];
    for (const name of entries.keys()) {
      if (/^word\/(header|footer|footnotes|endnotes)\d*\.xml$/.test(name)) parts.push(name);
    }
    const lines = [];
    for (const part of parts) {
      const xml = await unzipText(bytes, entries, part);
      if (xml) lines.push(...parseDocxXml(xml, tables));
    }
    const text = capText(lines.join('\n'), warnings);
    return { kind: 'docx', text, tables, warnings };
  }

  /* ---------------- XLSX ---------------- */
  function xmlAttr(tag, attr) {
    const m = new RegExp(`(?:^|\\s)(?:[A-Za-z0-9_-]+:)?${attr}="([^"]*)"`).exec(tag)
      || new RegExp(`(?:^|\\s)(?:[A-Za-z0-9_-]+:)?${attr}='([^']*)'`).exec(tag);
    return m ? xmlDecode(m[1]) : null;
  }
  /* All <t> text inside a fragment, skipping phonetic <rPh> runs. */
  function richText(fragment) {
    const clean = String(fragment || '')
      .replace(/<(?:[A-Za-z0-9_-]+:)?rPh[\s\S]*?<\/(?:[A-Za-z0-9_-]+:)?rPh>/g, '');
    let out = '';
    const re = /<(?:[A-Za-z0-9_-]+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?t>/g;
    let m;
    while ((m = re.exec(clean)) !== null) out += xmlDecode(m[1]);
    return out;
  }
  function parseSharedStrings(xml) {
    if (!xml) return [];
    const out = [];
    const re = /<(?:[A-Za-z0-9_-]+:)?si(?:\s[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?si>/g;
    let m;
    while ((m = re.exec(xml)) !== null) out.push(richText(m[1]));
    return out;
  }
  /* Which style indexes are dates: built-in date format ids plus
     custom formats that look like dates (y/m/d/h/s tokens). */
  function dateStyleIndexes(stylesXml) {
    const dateStyles = new Set();
    if (!stylesXml) return dateStyles;
    const custom = new Map();
    const fmtRe = /<(?:[A-Za-z0-9_-]+:)?numFmt\b[^>]*>/g;
    let m;
    while ((m = fmtRe.exec(stylesXml)) !== null) {
      const id = Number(xmlAttr(m[0], 'numFmtId'));
      const code = (xmlAttr(m[0], 'formatCode') || '')
        .replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '');
      if (/[ymdhHs]/.test(code) && /[-/:]/.test(code)) custom.set(id, true);
    }
    const builtinDate = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22,
      27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 57]);
    const xfs = /<(?:[A-Za-z0-9_-]+:)?cellXfs(?:\s[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?cellXfs>/
      .exec(stylesXml);
    if (xfs) {
      const xfRe = /<(?:[A-Za-z0-9_-]+:)?xf\b[^>]*>/g;
      let idx = 0;
      while ((m = xfRe.exec(xfs[1])) !== null) {
        const fmtId = Number(xmlAttr(m[0], 'numFmtId') || 0);
        if (builtinDate.has(fmtId) || custom.has(fmtId)) dateStyles.add(idx);
        idx += 1;
      }
    }
    return dateStyles;
  }
  function excelSerialToIso(serial) {
    const n = Number(serial);
    if (!Number.isFinite(n)) return String(serial);
    // Excel epoch 1899-12-30 absorbs the fake 1900-02-29 for dates
    // after it; earlier serials are off by one day (documented limit).
    const ms = Math.round((n - 25569) * 86400000);
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return String(serial);
    const iso = d.toISOString();
    return n % 1 === 0 ? iso.slice(0, 10) : iso.slice(0, 19).replace('T', ' ');
  }
  function columnIndex(ref) {
    const m = /^([A-Z]+)/i.exec(ref || '');
    if (!m) return -1;
    let idx = 0;
    for (const ch of m[1].toUpperCase()) idx = idx * 26 + (ch.charCodeAt(0) - 64);
    return idx - 1;
  }
  function parseSheetXml(xml, shared, dateStyles) {
    const rows = [];
    const rowRe = /<(?:[A-Za-z0-9_-]+:)?row\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?row>/g;
    let rm;
    while ((rm = rowRe.exec(xml)) !== null && rows.length < MAX_TABLE_ROWS) {
      const cells = [];
      const cellRe = /<(?:[A-Za-z0-9_-]+:)?c\b([^>]*)>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?c>|<(?:[A-Za-z0-9_-]+:)?c\b([^>]*)\/>/g;
      let cm;
      let nextCol = 0;
      while ((cm = cellRe.exec(rm[1])) !== null) {
        const attrs = cm[1] !== undefined ? cm[1] : (cm[3] || '');
        const inner = cm[2] || '';
        const ref = xmlAttr(`<c ${attrs}>`, 'r');
        let col = ref ? columnIndex(ref) : -1;
        if (col < 0) col = nextCol;
        nextCol = col + 1;
        if (col >= MAX_TABLE_COLS) continue;
        const type = xmlAttr(`<c ${attrs}>`, 't') || 'n';
        const styleIdx = Number(xmlAttr(`<c ${attrs}>`, 's') || -1);
        const vMatch = /<(?:[A-Za-z0-9_-]+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?v>/.exec(inner);
        const raw = vMatch ? xmlDecode(vMatch[1]) : null;
        let value = '';
        if (type === 's') value = shared[Number(raw)] != null ? shared[Number(raw)] : '';
        else if (type === 'inlineStr') value = richText(inner);
        else if (type === 'b') value = raw === '1' || raw === 'true' ? 'TRUE' : 'FALSE';
        else if (type === 'e') value = raw || '';
        else if (raw !== null && raw !== '') {
          value = dateStyles.has(styleIdx) ? excelSerialToIso(raw) : raw;
        } else {
          const f = /<(?:[A-Za-z0-9_-]+:)?f(?:\s[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?f>/.exec(inner);
          if (f) value = `=${xmlDecode(f[1])}`; // formula without cached value
        }
        while (cells.length <= col) cells.push('');
        cells[col] = value;
      }
      rows.push(cells);
    }
    const width = rows.reduce((w, r) => Math.max(w, r.length), 0);
    for (const r of rows) while (r.length < width) r.push('');
    return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
  }
  async function parseXlsx(bytes) {
    const entries = readZipDirectory(bytes);
    if (!entries.has('xl/workbook.xml')) {
      throw docError('unsupported', 'ZIP file is not an XLSX workbook');
    }
    const warnings = [];
    const shared = parseSharedStrings(await unzipText(bytes, entries, 'xl/sharedStrings.xml'));
    const dateStyles = dateStyleIndexes(await unzipText(bytes, entries, 'xl/styles.xml'));
    const workbook = await unzipText(bytes, entries, 'xl/workbook.xml');
    const relsXml = await unzipText(bytes, entries, 'xl/_rels/workbook.xml.rels');
    const rels = new Map();
    if (relsXml) {
      const relRe = /<Relationship\b[^>]*>/g;
      let m;
      while ((m = relRe.exec(relsXml)) !== null) {
        const id = xmlAttr(m[0], 'Id');
        let target = xmlAttr(m[0], 'Target') || '';
        target = target.replace(/^\//, '');
        if (target && !target.startsWith('xl/')) target = `xl/${target.replace(/^\.\//, '')}`;
        if (id) rels.set(id, target);
      }
    }
    const sheets = [];
    const sheetRe = /<(?:[A-Za-z0-9_-]+:)?sheet\b[^>]*>/g;
    let sm;
    let fallback = 1;
    while ((sm = sheetRe.exec(workbook)) !== null) {
      const name = xmlAttr(sm[0], 'name') || `Sheet${fallback}`;
      const rid = xmlAttr(sm[0], 'id'); // r:id (prefix stripped by xmlAttr)
      const path = (rid && rels.get(rid)) || `xl/worksheets/sheet${fallback}.xml`;
      sheets.push({ name, path });
      fallback += 1;
    }
    if (!sheets.length) { // odd workbook: take every worksheet part
      for (const name of entries.keys()) {
        if (/^xl\/worksheets\/sheet\d+\.xml$/.test(name)) {
          sheets.push({ name: name.split('/').pop().replace('.xml', ''), path: name });
        }
      }
    }
    const tables = [];
    const sections = [];
    for (const sheet of sheets) {
      const xml = await unzipText(bytes, entries, sheet.path);
      if (!xml) { warnings.push(`missing-sheet:${sheet.name}`); continue; }
      const rows = parseSheetXml(xml, shared, dateStyles);
      tables.push({ name: sheet.name, rows });
      sections.push(`## ${sheet.name}\n${rowsToText(rows)}`);
    }
    const text = capText(sections.join('\n\n'), warnings);
    return { kind: 'xlsx', text, tables, warnings };
  }

  /* ---------------- PDF ---------------- */
  function bytesToLatin1(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i += 8192) {
      out += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    }
    return out;
  }
  const WIN_ANSI_HIGH = {
    0x80: '€', 0x82: '‚', 0x83: 'ƒ', 0x84: '„', 0x85: '…',
    0x86: '†', 0x87: '‡', 0x88: 'ˆ', 0x89: '‰', 0x8A: 'Š',
    0x8B: '‹', 0x8C: 'Œ', 0x8E: 'Ž', 0x91: '‘', 0x92: '’',
    0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—',
    0x98: '˜', 0x99: '™', 0x9A: 'š', 0x9B: '›', 0x9C: 'œ',
    0x9E: 'ž', 0x9F: 'Ÿ',
  };
  function decodePdfBytes(binary, cmap) {
    if (binary.length >= 2 && binary.charCodeAt(0) === 0xFE
        && binary.charCodeAt(1) === 0xFF) {
      let out = '';
      for (let i = 2; i + 1 < binary.length; i += 2) {
        out += String.fromCharCode((binary.charCodeAt(i) << 8) | binary.charCodeAt(i + 1));
      }
      return out;
    }
    if (cmap && cmap.map.size) {
      const codeLen = cmap.codeLength || 1;
      let out = '';
      for (let i = 0; i < binary.length; i += codeLen) {
        let code = 0;
        for (let j = 0; j < codeLen && i + j < binary.length; j += 1) {
          code = (code << 8) | binary.charCodeAt(i + j);
        }
        if (cmap.map.has(code)) out += cmap.map.get(code);
        else if (codeLen === 2 && (code >> 8) === 0) {
          out += WIN_ANSI_HIGH[code] || String.fromCharCode(code);
        } else if (code >= 32 && code < 127) out += String.fromCharCode(code);
        // Unknown glyph codes are dropped rather than guessed.
      }
      return out;
    }
    let out = '';
    for (let i = 0; i < binary.length; i += 1) {
      const c = binary.charCodeAt(i);
      out += WIN_ANSI_HIGH[c] || String.fromCharCode(c);
    }
    return out;
  }
  function hexToUnicode(hex) {
    let out = '';
    const clean = hex.replace(/\s+/g, '');
    for (let i = 0; i + 3 < clean.length + 1 && i + 4 <= clean.length; i += 4) {
      out += String.fromCharCode(parseInt(clean.slice(i, i + 4), 16));
    }
    if (!out && clean.length >= 2) out = String.fromCharCode(parseInt(clean.slice(0, 2), 16));
    return out;
  }
  /* ToUnicode CMap: beginbfchar / beginbfrange (incl. array form). */
  function parseCMap(text) {
    const map = new Map();
    let codeLength = 1;
    const note = (srcHex) => {
      codeLength = Math.max(codeLength, Math.ceil(srcHex.length / 2));
    };
    let m;
    const bfchar = /beginbfchar([\s\S]*?)endbfchar/g;
    while ((m = bfchar.exec(text)) !== null) {
      const pair = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
      let p;
      while ((p = pair.exec(m[1])) !== null) {
        note(p[1]);
        map.set(parseInt(p[1], 16), hexToUnicode(p[2]));
      }
    }
    const bfrange = /beginbfrange([\s\S]*?)endbfrange/g;
    while ((m = bfrange.exec(text)) !== null) {
      const line = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(?:<([0-9A-Fa-f]+)>|\[([^\]]*)\])/g;
      let p;
      while ((p = line.exec(m[1])) !== null) {
        note(p[1]);
        const lo = parseInt(p[1], 16);
        const hi = parseInt(p[2], 16);
        if (hi - lo > 65536) continue;
        if (p[3]) {
          const base = hexToUnicode(p[3]);
          for (let c = lo; c <= hi; c += 1) {
            map.set(c, base.length === 1
              ? String.fromCharCode(base.charCodeAt(0) + (c - lo)) : base);
          }
        } else {
          const vals = [...p[4].matchAll(/<([0-9A-Fa-f]+)>/g)];
          vals.forEach((v, i) => map.set(lo + i, hexToUnicode(v[1])));
        }
      }
    }
    return map.size ? { map, codeLength } : null;
  }
  /* Split the file into indirect objects with their stream bytes. */
  function parsePdfObjects(binary) {
    const objects = new Map();
    const re = /(\d+)\s+\d+\s+obj\b/g;
    let m;
    while ((m = re.exec(binary)) !== null) {
      const num = Number(m[1]);
      const bodyStart = re.lastIndex;
      const endObj = binary.indexOf('endobj', bodyStart);
      if (endObj < 0) break;
      const streamKw = binary.indexOf('stream', bodyStart);
      let dict = binary.slice(bodyStart, endObj);
      let stream = null;
      if (streamKw >= 0 && streamKw < endObj) {
        dict = binary.slice(bodyStart, streamKw);
        let dataStart = streamKw + 6;
        if (binary[dataStart] === '\r' && binary[dataStart + 1] === '\n') dataStart += 2;
        else if (binary[dataStart] === '\n' || binary[dataStart] === '\r') dataStart += 1;
        const endStream = binary.lastIndexOf('endstream', endObj);
        if (endStream > dataStart) {
          let dataEnd = endStream;
          if (binary[dataEnd - 1] === '\n') dataEnd -= 1;
          if (binary[dataEnd - 1] === '\r') dataEnd -= 1;
          stream = { start: dataStart, end: dataEnd };
        }
        re.lastIndex = endObj + 6;
      }
      objects.set(num, { num, dict, stream, decoded: null });
    }
    return objects;
  }
  async function decodePdfStream(bytes, obj) {
    if (!obj.stream) return null;
    const raw = bytes.subarray(obj.stream.start, obj.stream.end);
    if (/\/FlateDecode\b/.test(obj.dict)) {
      try { return await inflate(raw, 'deflate', MAX_ENTRY_BYTES); } catch (e) { return null; }
    }
    if (/\/Filter\b/.test(obj.dict)) return null; // DCT/JBIG2/etc: not text
    return new Uint8Array(raw);
  }
  /* Tokenize one content stream and pull shown text in draw order. */
  function extractContentText(content, fontCmaps, fallbackCmap) {
    let out = '';
    let cmap = fallbackCmap;
    const stack = [];
    let i = 0;
    const pushNewline = () => { if (out && !out.endsWith('\n')) out += '\n'; };
    const show = (binary) => { out += decodePdfBytes(binary, cmap); };
    while (i < content.length) {
      const ch = content[i];
      if (ch === '%') { // comment
        while (i < content.length && content[i] !== '\n') i += 1;
      } else if (/\s/.test(ch)) i += 1;
      else if (ch === '(') { // literal string, nested + escapes
        let depth = 1; let s = ''; i += 1;
        while (i < content.length && depth > 0) {
          const c = content[i];
          if (c === '\\') {
            const n = content[i + 1];
            const esc = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' };
            if (n in esc) { s += esc[n]; i += 2; } else if (/[0-7]/.test(n || '')) {
              let oct = '';
              let j = i + 1;
              while (j < content.length && oct.length < 3 && /[0-7]/.test(content[j])) {
                oct += content[j]; j += 1;
              }
              s += String.fromCharCode(parseInt(oct, 8) & 0xFF);
              i = j;
            } else if (n === '\n') i += 2;
            else if (n === '\r') { i += 2; if (content[i] === '\n') i += 1; }
            else { s += n || ''; i += 2; }
          } else if (c === '(') { depth += 1; s += c; i += 1; } else if (c === ')') {
            depth -= 1;
            if (depth > 0) s += c;
            i += 1;
          } else { s += c; i += 1; }
        }
        stack.push({ str: s });
      } else if (ch === '<' && content[i + 1] !== '<') { // hex string
        const end = content.indexOf('>', i);
        if (end < 0) break;
        let hex = content.slice(i + 1, end).replace(/\s+/g, '');
        if (hex.length % 2) hex += '0';
        let s = '';
        for (let j = 0; j < hex.length; j += 2) {
          s += String.fromCharCode(parseInt(hex.slice(j, j + 2), 16));
        }
        stack.push({ str: s });
        i = end + 1;
      } else if (ch === '[') { stack.push({ mark: true }); i += 1; } else if (ch === ']') {
        const arr = [];
        while (stack.length && !stack[stack.length - 1].mark) arr.unshift(stack.pop());
        stack.pop();
        stack.push({ arr });
        i += 1;
      } else if (ch === '/') {
        const m = /^\/([^\s/<>()[\]{}%]+)/.exec(content.slice(i));
        stack.push({ name: m ? m[1] : '' });
        i += m ? m[0].length : 1;
      } else if (/[-+0-9.]/.test(ch)) {
        const m = /^[-+]?(?:\d+\.?\d*|\.\d+)/.exec(content.slice(i));
        if (m) { stack.push({ num: parseFloat(m[0]) }); i += m[0].length; } else i += 1;
      } else { // operator (letters, ', ", *)
        const m = /^(?:[A-Za-z*]+|'|")/.exec(content.slice(i));
        if (!m) { i += 1; continue; }
        const op = m[0];
        i += op.length;
        if (op === 'Tf') {
          const nameItem = stack.find((s) => s.name);
          // A selected font with no ToUnicode map decodes as WinAnsi;
          // the merged fallback must not corrupt it with 2-byte codes.
          // Fallback applies only before any Tf, or when no font
          // resource mapping could be resolved at all (ObjStm).
          cmap = nameItem
            ? (fontCmaps.get(nameItem.name)
              || (fontCmaps.size ? null : fallbackCmap))
            : fallbackCmap;
        } else if (op === 'Tj') {
          const s = stack[stack.length - 1];
          if (s && s.str !== undefined) show(s.str);
        } else if (op === 'TJ') {
          const a = stack[stack.length - 1];
          if (a && a.arr) {
            for (const item of a.arr) {
              if (item.str !== undefined) show(item.str);
              else if (item.num !== undefined && item.num <= -100
                  && out && !/[\s]$/.test(out)) out += ' ';
            }
          }
        } else if (op === "'" || op === '"') {
          pushNewline();
          const s = [...stack].reverse().find((x) => x.str !== undefined);
          if (s) show(s.str);
        } else if (op === 'Td' || op === 'TD') {
          const nums = stack.filter((s) => s.num !== undefined);
          if (nums.length >= 2 && nums[nums.length - 1].num !== 0) pushNewline();
          else if (out && !/[\s]$/.test(out)) out += ' ';
        } else if (op === 'T*' || op === 'ET') pushNewline();
        stack.length = 0;
      }
    }
    return out;
  }
  async function parsePdf(bytes) {
    const binary = bytesToLatin1(bytes);
    if (!binary.startsWith('%PDF-')) {
      throw docError('corrupt-pdf', 'Not a valid PDF file');
    }
    if (/\/Encrypt\b/.test(binary)) {
      throw docError('encrypted', 'PDF is password-protected');
    }
    const warnings = [];
    const objects = parsePdfObjects(binary);
    for (const obj of objects.values()) {
      const decoded = await decodePdfStream(bytes, obj);
      obj.decodedText = decoded ? bytesToLatin1(decoded) : null;
    }
    // ToUnicode CMaps, font objects, and resource-name -> cmap wiring.
    const cmapsByObj = new Map();
    for (const obj of objects.values()) {
      if (obj.decodedText && /beginbf(char|range)/.test(obj.decodedText)) {
        const cmap = parseCMap(obj.decodedText);
        if (cmap) cmapsByObj.set(obj.num, cmap);
      }
    }
    const cmapByFontObj = new Map();
    for (const obj of objects.values()) {
      const tu = /\/ToUnicode\s+(\d+)\s+\d+\s+R/.exec(obj.dict);
      if (tu && cmapsByObj.has(Number(tu[1]))) {
        cmapByFontObj.set(obj.num, cmapsByObj.get(Number(tu[1])));
      }
    }
    const fontCmaps = new Map();
    for (const obj of objects.values()) {
      const refRe = /\/([A-Za-z0-9_-]+)\s+(\d+)\s+\d+\s+R/g;
      let m;
      while ((m = refRe.exec(obj.dict)) !== null) {
        if (cmapByFontObj.has(Number(m[2]))) fontCmaps.set(m[1], cmapByFontObj.get(Number(m[2])));
      }
    }
    let fallbackCmap = null;
    if (cmapsByObj.size === 1) fallbackCmap = [...cmapsByObj.values()][0];
    else if (cmapsByObj.size > 1) { // merged fallback; per-font wins via Tf
      const merged = new Map();
      let codeLength = 1;
      for (const cmap of cmapsByObj.values()) {
        codeLength = Math.max(codeLength, cmap.codeLength);
        for (const [k, v] of cmap.map) if (!merged.has(k)) merged.set(k, v);
      }
      fallbackCmap = { map: merged, codeLength };
    }
    // Page order via /Kids when available; else object order.
    const pageObjs = [...objects.values()]
      .filter((o) => /\/Type\s*\/Page(?![a-zA-Z])/.test(o.dict));
    let pages = pageObjs.length;
    if (!pages) {
      const counts = [...binary.matchAll(/\/Count\s+(\d+)/g)]
        .map((m) => Number(m[1]));
      pages = counts.length ? Math.max(...counts) : 0;
    }
    const contentOrder = [];
    const seen = new Set();
    const addContents = (dict) => {
      const single = /\/Contents\s+(\d+)\s+\d+\s+R/.exec(dict);
      const multi = /\/Contents\s*\[([^\]]*)\]/.exec(dict);
      const nums = multi
        ? [...multi[1].matchAll(/(\d+)\s+\d+\s+R/g)].map((m) => Number(m[1]))
        : single ? [Number(single[1])] : [];
      for (const n of nums) if (!seen.has(n)) { seen.add(n); contentOrder.push(n); }
    };
    if (pageObjs.length) {
      for (const page of pageObjs.sort((a, b) => a.num - b.num)) addContents(page.dict);
    }
    if (!contentOrder.length) {
      for (const obj of [...objects.values()].sort((a, b) => a.num - b.num)) {
        if (obj.decodedText && /\bBT\b/.test(obj.decodedText)
            && /(?:Tj|TJ)/.test(obj.decodedText)
            && !/\/Subtype\s*\/Image/.test(obj.dict)
            && !/\/Type\s*\/ObjStm/.test(obj.dict)) {
          contentOrder.push(obj.num);
        }
      }
    }
    const pageTexts = [];
    for (const num of contentOrder) {
      const obj = objects.get(num);
      if (!obj || !obj.decodedText) continue;
      if (/beginbf(char|range)/.test(obj.decodedText)) continue;
      const t = extractContentText(obj.decodedText, fontCmaps, fallbackCmap)
        .replace(/[ \t]+\n/g, '\n').trim();
      if (t) pageTexts.push(t);
    }
    const text = capText(pageTexts.join('\n\n'), warnings);
    if (!text) warnings.push('no-extractable-text'); // scanned/image PDF
    return { kind: 'pdf', text, tables: [], pages: pages || undefined, warnings };
  }


  /* ---------------- PPTX / ODF / EPUB / RTF / legacy Office ---------------- */
  function xmlParagraphs(xml) {
    const lines=[]; const re=/<(?:[A-Za-z0-9_-]+:)?p(?:\s[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?p>/g; let m;
    while((m=re.exec(xml||''))!==null){let t=richText(m[1]);if(!t)t=xmlDecode(m[1].replace(/<[^>]+>/g,' '));t=t.replace(/\s+/g,' ').trim(); if(t)lines.push(t);}
    return lines;
  }
  function pptxTables(xml,tables,label){
    const tblRe=/<(?:[A-Za-z0-9_-]+:)?tbl(?:\s[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?tbl>/g; let tm;
    while((tm=tblRe.exec(xml||''))!==null){const rows=[];const trRe=/<(?:[A-Za-z0-9_-]+:)?tr(?:\s[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?tr>/g;let rm;
      while((rm=trRe.exec(tm[1]))!==null){const cells=[];const tcRe=/<(?:[A-Za-z0-9_-]+:)?tc(?:\s[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?tc>/g;let cm;
        while((cm=tcRe.exec(rm[1]))!==null)cells.push(xmlParagraphs(cm[1]).join('\n')||richText(cm[1]).trim());
        if(cells.some(Boolean))rows.push(cells);}
      if(rows.length)tables.push({name:`${label} table ${tables.length+1}`,rows});}
  }
  async function parsePptx(bytes){
    const entries=readZipDirectory(bytes); if(!entries.has('ppt/presentation.xml'))throw docError('unsupported','ZIP file is not a PPTX presentation');
    const warnings=[];const tables=[];const rels=new Map();
    const relXml=await unzipText(bytes,entries,'ppt/_rels/presentation.xml.rels');
    if(relXml){const re=/<Relationship\b[^>]*>/g;let m;while((m=re.exec(relXml))!==null){let target=xmlAttr(m[0],'Target')||'';target=target.replace(/^\//,'');if(target&&!target.startsWith('ppt/'))target='ppt/'+target.replace(/^\.\//,'');rels.set(xmlAttr(m[0],'Id'),target);}}
    const pres=await unzipText(bytes,entries,'ppt/presentation.xml')||'';let slidePaths=[];
    const idRe=/<(?:[A-Za-z0-9_-]+:)?sldId\b[^>]*>/g;let m;while((m=idRe.exec(pres))!==null){const rid=(/r:id="([^"]+)"/.exec(m[0])||[])[1];const path=rels.get(rid);if(path)slidePaths.push(path);}
    if(!slidePaths.length)slidePaths=[...entries.keys()].filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>Number(a.match(/\d+/)[0])-Number(b.match(/\d+/)[0]));
    const sections=[];
    for(let i=0;i<slidePaths.length;i++){
      const xml=await unzipText(bytes,entries,slidePaths[i]);if(!xml)continue;
      const before=tables.length;pptxTables(xml,tables,`Slide ${i+1}`);
      let lines=xmlParagraphs(xml);
      // Table cell paragraphs are in lines too; append structured rows once.
      const tableText=tables.slice(before).map(t=>rowsToText(t.rows));
      // Notes linked from slide rels, fallback same-number notesSlide.
      let notes='';
      const slideBase=slidePaths[i].split('/').pop();
      const srel=await unzipText(bytes,entries,`ppt/slides/_rels/${slideBase}.rels`);
      let notePath=null;
      if(srel){const rr=/<Relationship\b[^>]*>/g;let rm;while((rm=rr.exec(srel))!==null){const type=xmlAttr(rm[0],'Type')||'';if(/notesSlide/.test(type)){let target=xmlAttr(rm[0],'Target')||'';notePath=target.startsWith('/')?target.slice(1):('ppt/'+target.replace(/^\.\.\//,'').replace(/^\.\//,''));}}}
      if(!notePath){const num=(slideBase.match(/\d+/)||[])[0];if(num&&entries.has(`ppt/notesSlides/notesSlide${num}.xml`))notePath=`ppt/notesSlides/notesSlide${num}.xml`;}
      if(notePath){const nxml=await unzipText(bytes,entries,notePath);if(nxml)notes=xmlParagraphs(nxml).filter(x=>!/^\d+$/.test(x)).join('\n');}
      sections.push(`## Slide ${i+1}\n${lines.join('\n')}${tableText.length?'\n'+tableText.join('\n'):''}${notes?'\nNotes: '+notes:''}`.trim());
    }
    // SmartArt/diagram text often lives outside slides.
    for(const name of entries.keys())if(/^ppt\/diagrams\/data\d+\.xml$/.test(name)){const xml=await unzipText(bytes,entries,name);const lines=xmlParagraphs(xml);if(lines.length)sections.push('## Diagram\n'+lines.join('\n'));}
    const text=capText(sections.join('\n\n'),warnings);if(!text)warnings.push('no-extractable-text');
    return {kind:'pptx',text,tables,pages:slidePaths.length,warnings};
  }
  async function parseOdf(bytes,ext){
    const entries=readZipDirectory(bytes);const xml=await unzipText(bytes,entries,'content.xml');
    if(!xml)throw docError('unsupported','ZIP file is not an OpenDocument file');
    const warnings=[];const tables=[];
    // Rows/cells for ODS/ODP tables, paragraphs otherwise.
    const rowRe=/<(?:[A-Za-z0-9_-]+:)?table-row(?:\s[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?table-row>/g;let rm;const rows=[];
    while((rm=rowRe.exec(xml))!==null){const cells=[];const cellRe=/<(?:[A-Za-z0-9_-]+:)?(?:table-cell|covered-table-cell)(?:\s[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?(?:table-cell|covered-table-cell)>/g;let cm;while((cm=cellRe.exec(rm[1]))!==null)cells.push(xmlParagraphs(cm[1]).join('\n'));if(cells.some(Boolean))rows.push(cells);}
    if(rows.length)tables.push({name:'Table 1',rows});
    const lines=xmlParagraphs(xml);const text=capText(lines.join('\n'),warnings);
    return {kind:ext,text,tables,warnings};
  }
  async function parseEpub(bytes){
    const entries=readZipDirectory(bytes);const warnings=[];const sections=[];
    const names=[...entries.keys()].filter(n=>/\.(xhtml|html|htm)$/i.test(n)).sort();
    for(const name of names){const raw=await unzipText(bytes,entries,name);if(!raw)continue;
      const clean=raw.replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<style[\s\S]*?<\/style>/gi,' ')
       .replace(/<\/(p|div|h[1-6]|li|tr)>/gi,'\n').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,' ');
      const text=xmlDecode(clean).replace(/[ \t]+/g,' ').replace(/\n\s*\n+/g,'\n').trim();if(text)sections.push(text);}
    if(!sections.length)throw docError('unsupported','ZIP file is not an EPUB book');
    return {kind:'epub',text:capText(sections.join('\n\n'),warnings),tables:[],warnings};
  }
  function parseRtf(bytes){
    let src=decodeText(bytes);const warnings=[];for(let i=0;i<8;i++)src=src.replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|pict|object)[\s\S]*?\}\}/g,' ');
    src=src.replace(/\\'([0-9a-fA-F]{2})/g,(_,h)=>String.fromCharCode(parseInt(h,16)))
      .replace(/\\u(-?\d+)\??/g,(_,n)=>String.fromCharCode(Number(n)<0?Number(n)+65536:Number(n)))
      .replace(/\\par[d]?\b/g,'\n').replace(/\\tab\b/g,'\t').replace(/\\line\b/g,'\n')
      .replace(/\{\\\*[^}]*\}/g,' ').replace(/\\[a-zA-Z]+-?\d* ?/g,'').replace(/[{}]/g,'');
    return {kind:'rtf',text:capText(src,warnings),tables:[],warnings};
  }
  /* Legacy OLE Office (.ppt/.doc/.xls): no converter dependency is
     bundled, so recover readable UTF-16LE/ANSI text runs locally.
     This is honest best-effort extraction, not a full renderer. */
  function parseLegacyOffice(bytes,ext){
    const warnings=['legacy-office-best-effort'];const found=[];const seen=new Set();
    const add=(raw)=>{let t=String(raw||'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFD]/g,' ').replace(/\s+/g,' ').trim();
      if(t.length<3)return;const letters=(t.match(/[\p{L}\p{N}]/gu)||[]).length;if(letters/t.length<0.6)return;
      const cjk=(t.match(/[\u3400-\u9FFF\uAC00-\uD7AF]/g)||[]).length;if(cjk>Math.max(2,t.length*0.15))return;
      if(/^(Root Entry|PowerPoint Document|Current User|SummaryInformation|DocumentSummaryInformation|Workbook|WordDocument|Calibri|Arial|Times New Roman|Slide \d+)$/i.test(t))return;
      const key=t.toLowerCase();if(seen.has(key))return;seen.add(key);found.push(t);};
    if(ext==='ppt'){
      // PowerPoint binary records: header ver/inst(2)+type(2)+len(4).
      // TextCharsAtom=4000 UTF-16LE, TextBytesAtom=4008 ANSI.
      const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
      for(let i=0;i+8<bytes.length;i++){
        const type=view.getUint16(i+2,true);const len=view.getUint32(i+4,true);
        if((type!==4000&&type!==4008)||len<2||len>200000||i+8+len>bytes.length)continue;
        const data=bytes.subarray(i+8,i+8+len);
        const text=type===4000?new TextDecoder('utf-16le').decode(data):decodeText(data);
        if(/[\p{L}]{2,}/u.test(text))text.split(/[\r\n\u000B]+/).forEach(add);
        i+=7+len;
      }
    }
    if(!found.length){
      for(const offset of [0,1]){let cur='';for(let i=offset;i+1<bytes.length;i+=2){const code=bytes[i]|(bytes[i+1]<<8);
        const ok=code===9||code===10||code===13||(code>=32&&code<0xD800)||(code>0xDFFF&&code<0xFFFE);
        if(ok)cur+=String.fromCharCode(code);else{if(cur.length>=8&&cur.includes(' '))cur.split(/[\r\n]+/).forEach(add);cur='';}}
        if(cur.length>=8&&cur.includes(' '))cur.split(/[\r\n]+/).forEach(add);}
    }
    const text=capText(found.slice(0,500).join('\n'),warnings);if(!text)warnings.push('no-extractable-text');
    return {kind:ext,text,tables:[],warnings};
  }
  function isExtractionRefusal(text){
    const s=String(text||'');
    return /(لا يمكنني|لا أستطيع|مش قادر|غير قادر).{0,80}(استخراج|قراءة|فتح|تحويل|الملف|النص)|يرجى.{0,50}(تحويل|إرفاق).{0,50}(PDF|txt|نصي)|cannot|can't|unable to|not able to/i.test(s)
      && /(extract|read|open|convert|file|document|presentation|powerpoint|ppt|استخراج|قراءة|تحويل|ملف|عرض)/i.test(s);
  }
  function localSummary(doc,lang){
    const text=String((doc&&doc.text)||'').trim();if(!text)return '';
    const lines=text.split(/\n+/).map(x=>x.trim()).filter(Boolean);
    const picked=[];let used=0;for(const line of lines){if(used+line.length>3500)break;picked.push(line);used+=line.length;}
    const head=lang==='ar'?`قرأت الملف «${doc.name||''}» محليًا، وده أهم محتواه:`:`I read “${doc.name||''}” locally. Key content:`;
    return head+'\n\n'+picked.join('\n');
  }

  /* ---------------- public API ---------------- */
  function detectKind(name, bytes) {
    const ext = extensionOf(name);
    const head = bytesToLatin1(bytes.subarray(0, 8));
    if (head.startsWith('%PDF-')) return 'pdf';
    if (bytes[0] === 0x50 && bytes[1] === 0x4B) { // PK zip container
      if (['docx','xlsx','pptx','ppsx','pptm','odt','ods','odp','epub'].includes(ext)) return ext;
      return 'zip'; // resolved by contents in parseFile
    }
    if (bytes[0]===0xD0&&bytes[1]===0xCF&&bytes[2]===0x11&&bytes[3]===0xE0) return ['ppt','doc','xls'].includes(ext)?ext:'ppt';
    if (head.startsWith('{\\rtf')) return 'rtf';
    if (ext === 'csv' || ext === 'tsv') return 'csv';
    if (ext === 'txt' || ext === 'md' || ext === 'text' || ext === 'log') return 'txt';
    if (SUPPORTED_EXTENSIONS.includes(ext)) return ext;
    return null;
  }
  /* parseFile({ name, arrayBuffer }) -> Promise<{
       kind, name, text, tables: [{name, rows}], chars, pages?,
       warnings: string[] }>
     Throws Error with .code: unsupported | too-large | encrypted |
     corrupt-zip | corrupt-pdf | bad-input. */
  async function parseFile(file, opts = {}) {
    if (!file || file.arrayBuffer === undefined) {
      throw docError('bad-input', 'parseFile needs { name, arrayBuffer }');
    }
    const bytes = toBytes(file.arrayBuffer);
    const name = String(file.name || 'document');
    const maxBytes = opts.maxBytes || MAX_FILE_BYTES;
    if (bytes.length > maxBytes) {
      throw docError('too-large',
        `File is ${(bytes.length / 1048576).toFixed(1)}MB; limit is ${Math.round(maxBytes / 1048576)}MB`);
    }
    if (!bytes.length) throw docError('bad-input', 'File is empty');
    let kind = detectKind(name, bytes);
    let result;
    if (kind === 'zip') { // unknown extension: sniff the parts
      const entries = readZipDirectory(bytes);
      if (entries.has('word/document.xml')) kind = 'docx';
      else if (entries.has('xl/workbook.xml')) kind = 'xlsx';
      else if (entries.has('ppt/presentation.xml')) kind = 'pptx';
      else if (entries.has('content.xml')) kind = 'odt';
      else if ([...entries.keys()].some(n=>/\.(xhtml|html)$/i.test(n))) kind = 'epub';
      else throw docError('unsupported', 'ZIP archive is not a supported document');
    }
    if (kind === 'txt') {
      const warnings = [];
      result = { kind, text: capText(decodeText(bytes), warnings), tables: [], warnings };
    } else if (kind === 'csv') {
      const warnings = [];
      const rows = parseCsv(decodeText(bytes),
        extensionOf(name) === 'tsv' ? '\t' : undefined);
      result = {
        kind,
        text: capText(rowsToText(rows), warnings),
        tables: [{ name, rows }],
        warnings,
      };
    } else if (kind === 'docx') result = await parseDocx(bytes);
    else if (kind === 'xlsx') result = await parseXlsx(bytes);
    else if (kind === 'pdf') result = await parsePdf(bytes);
    else if (['pptx','ppsx','pptm'].includes(kind)) result = await parsePptx(bytes);
    else if (['odt','ods','odp'].includes(kind)) result = await parseOdf(bytes,kind);
    else if (kind === 'epub') result = await parseEpub(bytes);
    else if (kind === 'rtf') result = parseRtf(bytes);
    else if (['ppt','doc','xls'].includes(kind)) result = parseLegacyOffice(bytes,kind);
    else if (['html','htm'].includes(kind)) { const warnings=[]; const clean=decodeText(bytes).replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<style[\s\S]*?<\/style>/gi,' ').replace(/<\/(p|div|h[1-6]|li|tr)>/gi,'\n').replace(/<[^>]+>/g,' '); result={kind,text:capText(xmlDecode(clean),warnings),tables:[],warnings}; }
    else if (['json','xml'].includes(kind)) { const warnings=[]; result={kind,text:capText(decodeText(bytes),warnings),tables:[],warnings}; }
    else {
      throw docError('unsupported',
        `Unsupported file type. Supported: ${SUPPORTED_EXTENSIONS.join(', ')}`);
    }
    return {
      kind: result.kind,
      name,
      text: result.text,
      tables: result.tables || [],
      chars: result.text.length,
      ...(result.pages ? { pages: result.pages } : {}),
      warnings: result.warnings || [],
    };
  }

  /* Split text into overlapping chunks for an LLM context window.
     Breaks prefer paragraph > line > sentence > word boundaries. */
  function chunkText(text, opts = {}) {
    const src = String(text || '').replace(/\r\n?/g, '\n').trim();
    if (!src) return [];
    const maxChars = Math.max(200, opts.maxChars || 4000);
    const overlap = Math.min(Math.max(0, opts.overlap != null ? opts.overlap : 400),
      Math.floor(maxChars / 2));
    if (src.length <= maxChars) return [src];
    const chunks = [];
    let start = 0;
    while (start < src.length) {
      let end = Math.min(src.length, start + maxChars);
      if (end < src.length) {
        const windowStart = start + Math.floor(maxChars * 0.6);
        const slice = src.slice(windowStart, end);
        const breaks = [slice.lastIndexOf('\n\n'), slice.lastIndexOf('\n'),
          Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('؟ '),
            slice.lastIndexOf('! '), slice.lastIndexOf('۔ ')),
          slice.lastIndexOf(' ')];
        const best = breaks.find((b) => b > 0);
        if (best !== undefined && best > 0) end = windowStart + best + 1;
      }
      const chunk = src.slice(start, end).trim();
      if (chunk) chunks.push(chunk);
      if (end >= src.length) break;
      let next = Math.max(start + 1, end - overlap);
      const space = src.indexOf(' ', next);
      const newline = src.indexOf('\n', next);
      const snap = [space, newline].filter((x) => x > next && x < end)
        .sort((a, b) => a - b)[0];
      if (snap !== undefined) next = snap + 1;
      if (next <= start) next = end;
      start = next;
    }
    return chunks;
  }

  function questionTerms(question) {
    return [...new Set(String(question || '').toLowerCase()
      .split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3))];
  }
  /* Build a grounded Q&A prompt: relevant chunks only (keyword
     scoring), numbered for citation, answer-in-question-language,
     and an explicit "not in the document" escape hatch.
     Accepts buildQAPrompt({question, document|text, name, kind,
     maxChars}) or buildQAPrompt(question, documentOrText). */
  function buildQAPrompt(arg1, arg2) {
    const opts = typeof arg1 === 'string'
      ? { question: arg1, document: arg2 } : (arg1 || {});
    const question = String(opts.question || '').trim();
    const doc = opts.document || {};
    const text = typeof doc === 'string' ? doc : (opts.text || doc.text || '');
    const name = opts.name || doc.name || 'document';
    const kind = opts.kind || doc.kind || '';
    const maxChars = Math.max(1000, opts.maxChars || 12000);
    const chunks = chunkText(text, { maxChars: 3000, overlap: 200 });
    let picked = chunks.map((chunk, index) => ({ chunk, index }));
    let truncated = false;
    const total = chunks.reduce((n, c) => n + c.length, 0);
    if (total > maxChars) {
      truncated = true;
      const terms = questionTerms(question);
      const scored = picked.map((p) => {
        const lower = p.chunk.toLowerCase();
        let score = 0;
        for (const term of terms) {
          let at = lower.indexOf(term);
          while (at >= 0) { score += 1; at = lower.indexOf(term, at + term.length); }
        }
        return { ...p, score };
      }).sort((a, b) => b.score - a.score || a.index - b.index);
      const chosen = [];
      let used = 0;
      for (const p of scored) {
        if (used + p.chunk.length > maxChars && chosen.length) continue;
        chosen.push(p);
        used += p.chunk.length;
        if (used >= maxChars) break;
      }
      picked = chosen.sort((a, b) => a.index - b.index);
    }
    const body = picked
      .map((p) => `[Chunk ${p.index + 1}]\n${p.chunk}`)
      .join('\n\n');
    const task = question
      ? `Question: ${question}`
      : 'Task: Summarize this document clearly, keeping its key facts, names, and numbers.';
    return [
      'The attached file was ALREADY extracted locally by Nemo; the excerpts below are its real content. Never claim you cannot read/open/extract it and never ask the user to convert it to PDF/TXT.',
      'Answer using ONLY the document excerpts below. Do not use outside knowledge.',
      'Answer in the same language as the question.',
      'Cite the chunk numbers you used like [Chunk 2].',
      'If the answer is not in the excerpts, say plainly that it is not mentioned in the document — never invent details.',
      '',
      `Document: ${name}${kind ? ` (${kind})` : ''}`
        + (truncated ? ' — showing the most relevant excerpts only' : ''),
      '',
      body || '(no extractable text)',
      '',
      task,
    ].join('\n');
  }

  return {
    parseFile, chunkText, buildQAPrompt, detectKind, parseCsv, isExtractionRefusal, localSummary,
    SUPPORTED_EXTENSIONS, MAX_FILE_BYTES, MAX_TEXT_CHARS,
  };
});
