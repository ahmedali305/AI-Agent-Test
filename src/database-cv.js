'use strict';
/* Databases + CV ATS (v0.9.1, Ahmed).
   Databases: local tables saved WITH the app (localStorage in the
   renderer, persists across restarts), full CRUD, export JSON/CSV
   and SQLite-compatible .sql dump (CREATE TABLE + INSERTs) that
   imports into real SQLite; import JSON back.
   CV ATS: parse a CV, score it like ATS/AI screening (sections,
   contact, keywords vs job description, quantified achievements,
   dates, formatting risks), fix-loop suggestions, generate an
   ATS-safe CV text in any language, export PDF/DOCX via FileMaker.
   Honest: no tool can guarantee passing every ATS; this maximizes
   parseability + keyword match and self-tests the score. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoDatabaseCv = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const norm = (s) => String(s || '').toLowerCase()
    .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();
  /* ---------- Local database (tables CRUD) ---------- */
  function createStore(storage, key) {
    const KEY = key || 'nemo_databases';
    function load() {
      try { return JSON.parse(storage.getItem(KEY) || '{}'); } catch (_) { return {}; }
    }
    function save(db) { storage.setItem(KEY, JSON.stringify(db)); }
    return {
      listDatabases() { return Object.keys(load()); },
      createDatabase(name) {
        const db = load(); if (!db[name]) db[name] = { tables: {} }; save(db); return name;
      },
      createTable(dbName, table, columns) {
        const db = load(); if (!db[dbName]) db[dbName] = { tables: {} };
        if (!db[dbName].tables[table]) db[dbName].tables[table] = { columns: columns || ['id'], rows: [], nextId: 1 };
        save(db); return table;
      },
      insert(dbName, table, row) {
        const db = load(); const t = db[dbName] && db[dbName].tables[table];
        if (!t) throw new Error('table not found: ' + table);
        const record = { id: t.nextId++, ...row };
        for (const k of Object.keys(record)) if (!t.columns.includes(k)) t.columns.push(k);
        t.rows.push(record); save(db); return record;
      },
      select(dbName, table, where) {
        const db = load(); const t = db[dbName] && db[dbName].tables[table];
        if (!t) return [];
        return where ? t.rows.filter((r) => Object.entries(where).every(([k, v]) => String(r[k]) === String(v))) : [...t.rows];
      },
      update(dbName, table, id, patch) {
        const db = load(); const t = db[dbName] && db[dbName].tables[table];
        if (!t) return null;
        const row = t.rows.find((r) => r.id === id); if (!row) return null;
        Object.assign(row, patch); save(db); return row;
      },
      remove(dbName, table, id) {
        const db = load(); const t = db[dbName] && db[dbName].tables[table];
        if (!t) return false;
        const before = t.rows.length;
        t.rows = t.rows.filter((r) => r.id !== id); save(db);
        return t.rows.length < before;
      },
      exportJson(dbName) { return JSON.stringify(load()[dbName] || {}, null, 2); },
      importJson(dbName, json) {
        const db = load(); db[dbName] = JSON.parse(json); save(db); return dbName;
      },
      exportCsv(dbName, table) {
        const db = load(); const t = db[dbName] && db[dbName].tables[table];
        if (!t) return '';
        const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
        return [t.columns.join(','), ...t.rows.map((r) => t.columns.map((c) => esc(r[c])).join(','))].join('\n');
      },
      exportSql(dbName) {
        const db = load(); const data = db[dbName] || { tables: {} };
        const lines = ['-- Nemo AI database export (SQLite-compatible)', 'BEGIN TRANSACTION;'];
        for (const [table, t] of Object.entries(data.tables)) {
          const cols = t.columns.map((c) => c === 'id' ? '"id" INTEGER PRIMARY KEY' : `"${c}" TEXT`).join(', ');
          lines.push(`CREATE TABLE IF NOT EXISTS "${table}" (${cols});`);
          for (const r of t.rows) {
            const vals = t.columns.map((c) => r[c] === undefined || r[c] === null ? 'NULL'
              : typeof r[c] === 'number' ? String(r[c]) : `'${String(r[c]).replace(/'/g, "''")}'`).join(', ');
            lines.push(`INSERT INTO "${table}" (${t.columns.map((c) => `"${c}"`).join(', ')}) VALUES (${vals});`);
          }
        }
        lines.push('COMMIT;');
        return lines.join('\n');
      },
    };
  }
  function parseDbIntent(text) {
    const s = norm(text);
    if (/(ازاي|كيف|اشرح|يعني ايه|ما هي|ما هو|اتعلم|تعلم|how to|explain|what is|learn)/.test(s)) return null;
    if (/جدول (الضرب|مقارنه|مقارنة)/.test(s)) return null;
    if (/جدول.*(html|اكسل|excel)/.test(s)) return null;
    if (!/(قاعده|قواعد|البيانات|database|جدول|table|sqlite)/.test(s)) return null;
    if (/(اعرض|show|list)/.test(s) && /قواعد/.test(s)) return { action: 'list' };
    if (/(ضيف|اضف|insert|add)/.test(s)) return { action: 'insert', table: (s.match(/(?:جدول|table)\s+([\w-]+)/) || [])[1] || 'items' };
    if (/(امسح|احذف|delete|remove)/.test(s)) return { action: 'delete', table: (s.match(/(?:جدول|table)\s+([\w-]+)/) || [])[1] || 'items' };
    if (/(عدل|update)/.test(s)) return { action: 'update', table: (s.match(/(?:جدول|table)\s+([\w-]+)/) || [])[1] || 'items' };
    if (/(اعرض|show|select)/.test(s) && /(جدول|table|البيانات)/.test(s)) return { action: 'select', table: (s.match(/(?:جدول|table)\s+([\w-]+)/) || [])[1] || 'items' };
    if (/(اعمل|انشئ|create|new)/.test(s)) return { action: 'create' };
    if (/(صدر|export|نزل|حمل)/.test(s)) return { action: 'export', format: /json/.test(s) ? 'json' : /csv/.test(s) ? 'csv' : 'sql', table: (s.match(/(?:جدول|table)\s+([\w-]+)/) || [])[1] || 'items' };
    if (/(اعرض|show|list|قواعد)/.test(s)) return { action: 'list' };
    return { action: 'help' };
  }
  /* ---------- CV ATS ---------- */
  const SECTIONS = [
    ['summary', /(summary|objective|profile|ملخص|نبذه|هدف)/],
    ['experience', /(experience|employment|work history|خبره|خبرات|العمل)/],
    ['education', /(education|تعليم|مؤهل|جامعه|bachelor|degree)/],
    ['skills', /(skills|مهارات|تقنيات|technologies)/],
    ['projects', /(projects|مشاريع|اعمال)/],
  ];
  function parseCv(text) {
    const t = String(text || '');
    const email = (t.match(/[\w.+-]+@[\w-]+\.[\w.]+/) || [])[0] || null;
    const phoneCandidates = [...t.matchAll(/(\+\d{1,3}[\s-]?\d{3}[\s-]?\d{3,4}[\s-]?\d{4}|01[0125]\d{8}|01[0125][\s-]\d{4}[\s-]\d{4})/g)].map((m) => m[1]);
    const phone = phoneCandidates.find((c) => !/^(19|20)\d{2}[\s/-]+(19|20)\d{2}$/.test(c.trim())
      && c.replace(/\D/g, '').length >= 9) || null;
    const links = t.match(/(https?:\/\/[^\s]+|linkedin\.com\/[^\s]+|github\.com\/[^\s]+)/gi) || [];
    const sections = SECTIONS.filter(([, re]) => re.test(norm(t))).map(([id]) => id);
    const dates = t.match(/\b(19|20)\d{2}\b/g) || [];
    const quantified = t.match(/\d+\s*(%|x|\+|users|clients|مشروع|عميل|نسبه)/gi) || [];
    const words = t.split(/\s+/).filter(Boolean).length;
    return { email, phone, links, sections, dates: dates.length, quantified: quantified.length, words };
  }
  function keywordMatch(cvText, jobText) {
    if (!jobText) return { matched: [], missing: [], ratio: null };
    const stop = new Set('the and for with you will are our this that from have has work team years experience required skills ability مطلوب خبره سنوات العمل فريق مهارات القدره على في من الى'.split(' '));
    const words = [...new Set(norm(jobText).match(/[a-z][a-z0-9+#.-]{2,}|[\u0600-\u06FF]{3,}/g) || [])]
      .filter((w) => !stop.has(w));
    const cv = norm(cvText);
    const matched = words.filter((w) => cv.includes(w));
    const missing = words.filter((w) => !cv.includes(w));
    return { matched, missing: missing.slice(0, 25), ratio: words.length ? matched.length / words.length : null };
  }
  function scoreCv(cvText, jobText) {
    const p = parseCv(cvText);
    const kw = keywordMatch(cvText, jobText);
    let score = 0; const fixes = [];
    if (p.email) score += 10; else fixes.push('ضيف إيميل مهني واضح في أول الـCV');
    if (p.phone) score += 8; else fixes.push('ضيف رقم موبايل بصيغة دولية');
    if (p.links.length) score += 7; else fixes.push('ضيف لينك LinkedIn/GitHub');
    score += Math.min(25, p.sections.length * 5);
    for (const [id] of SECTIONS) if (!p.sections.includes(id)) fixes.push('ناقص قسم: ' + id);
    if (p.dates >= 2) score += 10; else fixes.push('ضيف تواريخ واضحة (سنة البداية والنهاية) لكل خبرة/تعليم');
    if (p.quantified >= 2) score += 10; else fixes.push('قيس إنجازاتك بأرقام (٪، عدد مستخدمين/عملاء/مشاريع)');
    if (p.words >= 250 && p.words <= 900) score += 10;
    else fixes.push(p.words < 250 ? 'الـCV قصير أوي — زوّد تفاصيل خبرة ومشاريع' : 'الـCV طويل — اختصر لصفحة أو صفحتين');
    if (kw.ratio !== null) {
      score += Math.round(kw.ratio * 20);
      if (kw.missing.length) fixes.push('كلمات الوظيفة الناقصة (ضيف اللي ينطبق عليك فعلًا بس): ' + kw.missing.slice(0, 12).join(', '));
    } else score += 10;
    return { score: Math.min(100, score), parsed: p, keywords: kw, fixes };
  }
  function formatScore(result) {
    const lines = [`📄 تقييم CV ضد ATS: ${result.score}/100`,
      `الأقسام الموجودة: ${result.parsed.sections.join(', ') || 'مفيش'}`,
      `إيميل: ${result.parsed.email || 'ناقص'} | موبايل: ${result.parsed.phone || 'ناقص'} | لينكات: ${result.parsed.links.length}`,
      `إنجازات بأرقام: ${result.parsed.quantified} | تواريخ: ${result.parsed.dates} | كلمات: ${result.parsed.words}`];
    if (result.keywords.ratio !== null) {
      lines.push(`تطابق كلمات الوظيفة: ${Math.round(result.keywords.ratio * 100)}٪`);
    }
    if (result.fixes.length) lines.push('الإصلاحات (fix loop):', ...result.fixes.map((f) => '• ' + f));
    lines.push('ملحوظة صادقة: مفيش أداة تضمن تعدي كل ATS؛ ده بيظبط القراءة الآلية والكلمات لأعلى درجة، وبعد الإصلاح ابعته تاني أعيد التقييم.');
    return lines.join('\n');
  }
  function isCvIntent(text) {
    return /(cv|resume|سيره ذاتيه|سيرة ذاتية|السيره الذاتيه|السيرة الذاتية|ats)/i.test(String(text || ''));
  }
  const PERSONA = 'You are Nemo\'s CV/ATS expert. Build ATS-safe CVs in the user language: single column, '
    + 'standard section headings (Summary, Experience, Education, Skills, Projects), no tables/graphics/text-boxes, '
    + 'keywords mirrored truthfully from the job description (never invent experience), quantified achievements, '
    + 'consistent dates. Self-test: parse your own output, score sections/contact/keywords, fix gaps, then export PDF/DOCX.';
  function formatDbReply(action, names, created) {
    if (action === 'list') return names.length ? 'قواعد البيانات المحفوظة مع التطبيق:\n' + names.map((x) => '• ' + x).join('\n') : 'مفيش قواعد بيانات لسه. قول: اعمل قاعدة بيانات اسمها mydb';
    if (action === 'create') return 'اتعملت قاعدة بيانات محلية محفوظة مع التطبيق: ' + created + ' (جدول items). تقدر تضيف/تعدل/تمسح/تصدر JSON/CSV/SQL.';
    if (action === 'export-empty') return 'مفيش قاعدة بيانات للتصدير لسه.';
    return 'قواعد البيانات المحلية: اعمل قاعدة بيانات اسمها X، اعرض قواعد البيانات، صدر قاعدة البيانات (SQL متوافق مع SQLite + JSON/CSV).';
  }
  return { createStore, parseDbIntent, parseCv, keywordMatch, scoreCv, formatScore, isCvIntent, PERSONA, splitCvJob: (text) => {
      const m = String(text).split(/(?:الوظيفه|الوظيفة|وصف الوظيفه|job description|job)\s*[:：]/i);
      return m.length > 1 ? { cv: m[0], job: m.slice(1).join(' ') } : { cv: String(text), job: null };
    },
    runDbAction: (store, intent, text) => {
      const names = store.listDatabases();
      if (!names.length) return 'مفيش قاعدة بيانات لسه — اعمل واحدة الأول.';
      const db = names[0]; const table = intent.table || 'items';
      try { store.createTable(db, table, ['id', 'name', 'value']); } catch (_) {}
      if (intent.action === 'insert') {
        const value = String(text).replace(/.*(?:ضيف|اضف|insert|add)\s+/i, '').replace(/\s+في جدول.*$/i, '').trim();
        const row = store.insert(db, table, { name: value });
        return 'اتضاف صف رقم ' + row.id + ' في جدول ' + table + ': ' + value;
      }
      if (intent.action === 'select') {
        const rows = store.select(db, table);
        return rows.length ? rows.map((r) => JSON.stringify(r)).join('\n') : 'الجدول فاضي.';
      }
      if (intent.action === 'delete') {
        const id = Number((String(text).match(/\d+/) || [])[0]);
        return store.remove(db, table, id) ? 'اتمسح الصف ' + id : 'الصف مش موجود.';
      }
      if (intent.action === 'update') {
        const id = Number((String(text).match(/\d+/) || [])[0]);
        const value = String(text).split(/[:：]/).pop().trim();
        const row = store.update(db, table, id, { name: value });
        return row ? 'اتعدل الصف ' + id + ': ' + value : 'الصف مش موجود.';
      }
      return 'مش فاهم العملية.';
    },
    formatDbReply, parseDbName: (text) => (String(text).match(/(?:اسمها|name)\s+([\w-]+)/i) || [])[1] || 'nemo_db' };
});
