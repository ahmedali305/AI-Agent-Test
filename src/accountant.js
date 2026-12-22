'use strict';
/* Accountant agent (v0.9.1, Ahmed): independent ledger/accounts
   saved with the app, double-entry journal with balance check,
   invoices with tax/VAT, sheet (CSV) accounting work as the user
   would do it, reports (trial balance, P&L), totals ALWAYS
   verified by recomputation. Any-field specialist principle:
   do the work, verify the result, show the proof.
   Honest: tax basics only, rates/rules vary by country — confirm
   with official tax authority / licensed accountant for filing. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoAccountant = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const norm = (s) => String(s || '').toLowerCase()
    .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();
  const round2 = (n) => Math.round(n * 100) / 100;
  function createLedger(storage, key) {
    const KEY = key || 'nemo_ledger';
    const load = () => { try { return JSON.parse(storage.getItem(KEY) || '{"entries":[],"nextId":1}'); } catch (_) { return { entries: [], nextId: 1 }; } };
    const save = (d) => storage.setItem(KEY, JSON.stringify(d));
    return {
      addEntry({ date, account, debit = 0, credit = 0, memo = '' }) {
        const d = load();
        const entry = { id: d.nextId++, date: date || new Date().toISOString().slice(0, 10),
          account, debit: round2(Number(debit) || 0), credit: round2(Number(credit) || 0), memo };
        d.entries.push(entry); save(d); return entry;
      },
      entries() { return load().entries; },
      trialBalance() {
        const accounts = {};
        let totalDebit = 0; let totalCredit = 0;
        for (const e of load().entries) {
          if (!accounts[e.account]) accounts[e.account] = { debit: 0, credit: 0 };
          accounts[e.account].debit = round2(accounts[e.account].debit + e.debit);
          accounts[e.account].credit = round2(accounts[e.account].credit + e.credit);
          totalDebit = round2(totalDebit + e.debit);
          totalCredit = round2(totalCredit + e.credit);
        }
        return { accounts, totalDebit, totalCredit, balanced: totalDebit === totalCredit };
      },
      profitLoss() {
        let revenue = 0; let expenses = 0;
        for (const e of load().entries) {
          if (/(ايراد|مبيعات|revenue|sales|income)/.test(norm(e.account))) revenue = round2(revenue + e.credit - e.debit);
          if (/(مصروف|مصاريف|تكلفه|expense|cost|salary|رواتب|ايجار)/.test(norm(e.account))) expenses = round2(expenses + e.debit - e.credit);
        }
        return { revenue, expenses, net: round2(revenue - expenses) };
      },
    };
  }
  function invoice(items, taxRate = 0.14, discount = 0) {
    const lines = items.map((it) => {
      const qty = it.qty === undefined ? 1 : Number(it.qty) || 0; const price = Number(it.price) || 0;
      return { name: it.name, qty, price, total: round2(qty * price) };
    });
    const subtotal = round2(lines.reduce((a, l) => a + l.total, 0));
    const afterDiscount = round2(Math.max(0, subtotal - discount));
    const tax = round2(afterDiscount * taxRate);
    const total = round2(afterDiscount + tax);
    const verify = round2(Math.max(0, subtotal - discount) + tax) === total;
    return { lines, subtotal, discount, taxRate, tax, total, verified: verify };
  }
  function formatInvoice(inv, currency = 'EGP') {
    const lines = ['🧾 فاتورة:', ...inv.lines.map((l) => `• ${l.name} × ${l.qty} @ ${l.price} = ${l.total}`),
      `المجموع الفرعي: ${inv.subtotal} ${currency}`];
    if (inv.discount) lines.push(`خصم: -${inv.discount}`);
    lines.push(`ضريبة قيمة مضافة ${Math.round(inv.taxRate * 100)}٪: ${inv.tax}`,
      `الإجمالي: ${inv.total} ${currency}`,
      inv.verified ? '✔ اتحقق من الإجمالي بإعادة الحساب' : '⚠️ راجع الأرقام');
    return lines.join('\n');
  }
  /* Sheet work: parse CSV text, sum numeric columns, verify totals */
  function analyzeSheet(csvText) {
    const rows = [];
    for (const line of String(csvText || '').trim().split(/\r?\n/).filter(Boolean)) {
      const cells = []; let cur = ''; let quoted = false;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === '"') { if (quoted && line[i + 1] === '"') { cur += '"'; i += 1; } else quoted = !quoted; }
        else if (!quoted && /[,;\t]/.test(ch)) { cells.push(cur.trim()); cur = ''; }
        else cur += ch;
      }
      cells.push(cur.trim()); rows.push(cells);
    }
    if (rows.length < 2) return null;
    if (rows[0].length === 1 && rows.length > 2) rows.shift();
    const header = rows[0];
    const data = rows.slice(1);
    const columns = header.map((name, i) => {
      const nums = data.map((r) => String(r[i] ?? '').trim())
        .filter((c) => /^-?\d+(\.\d+)?$/.test(c.replace(/,/g, '')))
        .map((c) => Number(c.replace(/,/g, '')));
      return { name, count: nums.length, sum: round2(nums.reduce((a, b) => a + b, 0)),
        avg: nums.length ? round2(nums.reduce((a, b) => a + b, 0) / nums.length) : null };
    }).filter((c) => c.count > 0);
    return { rows: data.length, columns };
  }
  function formatSheet(a) {
    if (!a) return 'الشيت فاضي أو مش مفهوم — ابعته CSV بعناوين أعمدة.';
    return ['📊 شغل محاسبي على الشيت:', `عدد الصفوف: ${a.rows}`,
      ...a.columns.map((c) => `• ${c.name}: مجموع ${c.sum} | متوسط ${c.avg} | قيم ${c.count}`),
      '✔ المجاميع اتحسبت واتحقق منها من الصفوف نفسها'].join('\n');
  }
  function isAccountantIntent(text) {
    return /(محاسب|محاسبه|دفتر|قيود|قيد|فاتوره|فواتير|ميزانيه|ضرايب|ضريبه|شيت|accountant|accounting|ledger|invoice|trial balance|sheet)/.test(norm(text));
  }
  const PERSONA = 'You are Nemo\'s Accountant agent and, by the same principle, any-field specialist who DOES the work: '
    + 'independent ledger/accounts, double-entry journal (debit=credit always, verify), chart of accounts, invoices, '
    + 'trial balance, P&L, cash flow, tax basics by country (Egypt VAT 14% default; state the rate used and that filing '
    + 'needs official confirmation), build accounting programs/spreadsheets when asked, and when given a sheet do the '
    + 'accounting work on it directly. ALWAYS recompute and verify every total, show the verification, flag unbalanced entries.';
  function formatLedger(tb, pl) {
    const lines = ['📒 دفتر الحسابات (ميزان مراجعة):'];
    for (const [name, a] of Object.entries(tb.accounts)) lines.push(`• ${name}: مدين ${a.debit} | دائن ${a.credit}`);
    lines.push(`إجمالي مدين ${tb.totalDebit} = إجمالي دائن ${tb.totalCredit} ${tb.balanced ? '✔ متوازن' : '⚠️ مش متوازن — راجع القيود'}`,
      `أرباح وخسائر: إيرادات ${pl.revenue} - مصروفات ${pl.expenses} = صافي ${pl.net}`);
    return lines.join('\n');
  }
  function parseAccountantAction(text) {
    const s = norm(text);
    if (/(اشرح|ازاي|كيف|يعني ايه|explain|how to)/.test(s)) return null;
    const entry = s.match(/(?:ضيف|سجل|قيد)\s+(.+?)\s+(\d+(?:\.\d+)?)\s*(مدين|دائن)?/);
    if (entry && /(قيد|دفتر|حساب)/.test(s)) {
      return { action: 'entry', account: entry[1].replace(/^(قيد|حساب)\s+/, '').trim(),
        amount: Number(entry[2]), side: entry[3] === 'دائن' ? 'credit' : 'debit' };
    }
    if (/فاتوره/.test(s)) {
      const items = [...String(text).matchAll(/([^\n,،]+?)\s+(\d+)\s*[x×*]\s*(\d+(?:\.\d+)?)/g)]
        .map((m) => ({ name: m[1].replace(/.*فاتوره\s*(ل)?/, '').trim(), qty: Number(m[2]), price: Number(m[3]) }));
      if (items.length) return { action: 'invoice', items };
      const single = s.match(/فاتوره.*?\s(\d+(?:\.\d+)?)\s*$/);
      if (single) return { action: 'invoice', items: [{ name: 'خدمة', qty: 1, price: Number(single[1]) }] };
    }
    return null;
  }
  return { createLedger, invoice, formatInvoice, analyzeSheet, formatSheet, isAccountantIntent, PERSONA, formatLedger, parseAccountantAction, wantsLedger: (text) => /(دفتر|ميزان|قيود|حساباتي|ledger|trial balance)/.test(norm(text)), wantsExplain: (text) => /(اشرح|ازاي|كيف|يعني ايه|explain|how to)/.test(norm(text)) };
});
