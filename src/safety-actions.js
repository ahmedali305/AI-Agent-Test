'use strict';
/* Nemo v1.1.0 — deeper but safe execution: every browser/device/
   file action is classified by risk, destructive or outward
   actions need explicit approval of the exact action, each run
   leaves a checkpoint journal, results are verified, and file
   moves/renames/creates carry an undo plan. Deletes go to a
   review/trash step — never silent permanent deletion. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoSafetyActions = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const DESTRUCTIVE = /(delete|remove|erase|format|wipe|امسح|احذف|حذف|فرمت|فضي)/i;
  const OUTWARD = /(send|post|publish|share|email|message|ابعت|انشر|شارك|راسل)/i;
  const SYSTEM = /(install|uninstall|registry|admin|sudo|ثبت|شيل برنامج|صلاحيات)/i;
  const READ_ONLY = /(open|show|read|list|search|check|افتح|اعرض|اقرأ|ابحث|افحص)/i;
  function classifyAction(action) {
    const text = String((action && (action.label || action.type)) || action || '');
    if (DESTRUCTIVE.test(text)) return { risk: 'destructive', approval: 'exact', undo: 'trash-review' };
    if (OUTWARD.test(text)) return { risk: 'outward', approval: 'exact', undo: 'none-after-send' };
    if (SYSTEM.test(text)) return { risk: 'system', approval: 'exact', undo: 'manual' };
    if (READ_ONLY.test(text)) return { risk: 'read-only', approval: 'none', undo: 'not-needed' };
    return { risk: 'change', approval: 'confirm', undo: 'journal' };
  }
  function approvalPayload(action, lang) {
    const ar = lang === 'ar';
    const c = classifyAction(action);
    const label = String((action && action.label) || action || '');
    return {
      needsApproval: c.approval !== 'none',
      risk: c.risk,
      prompt: ar
        ? `هتنفذ: ${label}\nالمخاطرة: ${c.risk}. أوافق على التنفيذ بالظبط كده؟`
        : `About to do: ${label}\nRisk: ${c.risk}. Approve exactly this action?`,
      verifyStep: ar ? 'بعد التنفيذ هتحقق من النتيجة وأعرضها.' : 'After running, the result will be verified and shown.',
      undo: c.undo,
    };
  }
  /* Checkpoint journal with undo plans for reversible file ops. */
  function createJournal() { return { entries: [] }; }
  function record(journal, entry) {
    const e = { id: 'j' + (journal.entries.length + 1), at: Date.now(),
      type: entry.type || 'action', label: entry.label || '',
      before: entry.before || null, after: entry.after || null,
      verified: !!entry.verified, undone: false };
    journal.entries.push(e);
    return e;
  }
  function undoPlan(entry) {
    if (!entry || entry.undone) return null;
    if (entry.type === 'file-move' && entry.before && entry.after)
      return { type: 'file-move', from: entry.after, to: entry.before, label: 'Undo move: ' + entry.after + ' → ' + entry.before };
    if (entry.type === 'file-rename' && entry.before && entry.after)
      return { type: 'file-rename', from: entry.after, to: entry.before, label: 'Undo rename: ' + entry.after + ' → ' + entry.before };
    if (entry.type === 'file-create' && entry.after)
      return { type: 'file-trash', target: entry.after, label: 'Move created file to trash (review first): ' + entry.after };
    if (entry.type === 'organize' && Array.isArray(entry.moves) && entry.moves.length)
      return { type: 'organize-undo', moves: entry.moves.map((m) => ({ from: m.to, to: m.from })),
        label: 'Undo organizing (' + entry.moves.length + ' files back)' };
    return null;
  }
  function verifyResult(expected, actual) {
    if (expected == null) return { ok: !!actual, reason: actual ? 'present' : 'missing' };
    if (typeof expected === 'object' && expected.minBytes != null)
      return { ok: Number(actual) >= expected.minBytes, reason: 'size ' + actual + ' vs >= ' + expected.minBytes };
    return { ok: String(expected) === String(actual), reason: String(actual) };
  }
  /* Secret scan for packages/exports: flag, never print values. */
  const SECRET_PATTERNS = [
    /\bsk-[A-Za-z0-9_-]{20,}\b/, /\bgsk_[A-Za-z0-9_-]{20,}\b/,
    /\bghp_[A-Za-z0-9]{20,}\b/, /\bgithub_pat_[A-Za-z0-9_]{20,}\b/,
    /\bAIza[A-Za-z0-9_-]{20,}\b/, /\bAKIA[A-Z0-9]{16}\b/,
    /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  ];
  function scanForSecrets(text) {
    const hits = [];
    SECRET_PATTERNS.forEach((re, i) => { if (re.test(String(text || ''))) hits.push('pattern-' + (i + 1)); });
    return { clean: hits.length === 0, hits };
  }
  return { classifyAction, approvalPayload, createJournal, record,
    undoPlan, verifyResult, scanForSecrets };
});
