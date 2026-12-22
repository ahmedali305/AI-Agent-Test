'use strict';
/* v0.9.3 disk cleanup follow-up (Ahmed): when the health report says
   free space is low and he answers «عاوز حل», do actionable cleanup
   analysis — never specs again, never delete without confirmation.
   Pure logic here; scanning/deleting lives in main behind permission. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoDiskCleanup = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const norm = (s) => String(s || '').toLowerCase()
    .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[ً-ٰٟ]/g, '').replace(/\s+/g, ' ').trim();

  /* Cleanup intent: disk/space problem + wants action/solution, or a
     direct cleanup command. Explain/how-to and negation stay chat.
     Exact regression: «اعمل كده: المساحة الفاضية قليلة (7%) عاوز حل». */
  function isCleanupRequest(text, contextText) {
    const s = norm(text);
    if (!s) return false;
    if (/(ازاي|كيفاش|how (to|do|can)|اشرح|explain|يعني ايه|what does|what is|what's|don't|do not|never|ما تمسحش|متمسحش|لا تمسح|بلاش مسح|من غير ما تمسح|without deleting)/.test(s)) return false;
    /* Math/text "space" is not disk space. */
    if (/(مساحه المثلث|مساحه الدايره|مساحه المستطيل|area of|extra space|remove spaces|delete.*space.*string|spaces from)/.test(s)) return false;
    const disk = /(المساحه الفاضيه|المساحه قليله|مساحه قليله|الديسك|الهارد|القرص|disk|storage|drive|free space|التنزيلات|downloads|المهملات|recycle bin|ملفات مؤقته|temp files)/.test(s);
    const action = /(عاوز حل|عايز حل|حل|فضي|نضف|نظف|تنظيف|مسح|امسح|احذف|حذف|حرر|free up|clean ?up|cleanup|delete|remove|empty|solution|fix)/.test(s);
    if (disk && action) return true;
    /* Bare follow-up only with real low-disk context in recent chat. */
    const ctx = norm(contextText || '');
    const lowDiskContext = /(المساحه الفاضيه قليله|مساحه فاضيه قليله|disk.*low|low.*disk|drive.*free|قرص.*فاضي)/.test(ctx);
    if (lowDiskContext && /^(عاوز حل|عايز حل|حلها|فضيها|نضفها|clean it|free it)$/.test(s)) return true;
    return false;
  }

  function fmtGB(bytes) {
    const n = Number(bytes) || 0;
    if (n >= 1e9) return (n / 1e9).toFixed(n >= 10e9 ? 1 : 2) + ' GB';
    if (n >= 1e6) return Math.round(n / 1e6) + ' MB';
    if (n >= 1e3) return Math.round(n / 1e3) + ' KB';
    return n + ' B';
  }

  const L = {
    ar: {
      title: '🧹 حل المساحة القليلة — تحليل التنظيف',
      now: 'المساحة دلوقتي', free: 'فاضي', of: 'من',
      largest: 'أكبر الحاجات اللي واكلة مساحة',
      safe: 'آمن للتنظيف بعد موافقتك',
      review: 'راجعها بنفسك قبل أي حذف (مش همسحها لوحدي)',
      move: 'اقتراح نقل', moveHint: 'انقل الفيديوهات والملفات الكبيرة اللي مش بتستخدمها كل يوم لقرص تاني أو هارد خارجي، وسيب على C: بس اللي محتاجه.',
      none: 'ما لقيتش حاجة آمنة أمسحها تلقائيًا. راجع أكبر المجلدات تحت وانقل أو امسح بنفسك.',
      ask: 'أمسح الآمن بس؟', askDetail: 'هيتمسح: {items} — المجموع حوالي {size}. ملفاتك الشخصية (تنزيلات/مستندات/صور) مش هتتلمس.',
      yes: 'أيوه، نضّف الآمن', cancelled: 'تمام، ما مسحتش أي حاجة. التحليل فوق لو عايز تنظف بنفسك أو تنقل ملفات.',
      done: '✅ التنظيف خلص', freed: 'اتحرر فعليًا', before: 'قبل', after: 'بعد',
      deleted: 'اتمسح', failed: 'ما اتمسحش (ممكن يكون مفتوح أو محمي)',
      verify: 'اتأكدت من المساحة بعد التنظيف من القرص نفسه.',
      partial: 'ملحوظة: الفحص محدود بوقت وعدد ملفات عشان ما يعلّقش الجهاز، فالأحجام تقريبية لو المجلدات ضخمة جدًا.',
      temp: 'ملفات مؤقتة قديمة', recycle: 'سلة المهملات', downloadsOld: 'تنزيلات قديمة/كبيرة للمراجعة', cache: 'كاش تطبيقات للمراجعة',
      files: 'ملف', old: 'قديم', days: 'يوم',
    },
    en: {
      title: '🧹 Low disk space — cleanup analysis',
      now: 'Space now', free: 'free', of: 'of',
      largest: 'Largest space users',
      safe: 'Safe to clean after your approval',
      review: 'Review yourself before deleting (I will not delete these)',
      move: 'Move suggestion', moveHint: 'Move videos and large files you do not use daily to another drive or external disk; keep only what you need on the system drive.',
      none: 'I found nothing safe to delete automatically. Review the largest folders below and move or delete them yourself.',
      ask: 'Delete only the safe items?', askDetail: 'Will delete: {items} — about {size} total. Your personal files (Downloads/Documents/Pictures) will not be touched.',
      yes: 'Yes, clean the safe items', cancelled: 'OK, I deleted nothing. The analysis above is there if you want to clean or move files yourself.',
      done: '✅ Cleanup finished', freed: 'Actually freed', before: 'before', after: 'after',
      deleted: 'deleted', failed: 'not deleted (may be open or protected)',
      verify: 'I verified the free space on the disk itself after cleanup.',
      partial: 'Note: the scan is time/file bounded so it never hangs the device; sizes are approximate for huge folders.',
      temp: 'Old temporary files', recycle: 'Recycle Bin', downloadsOld: 'Old/large Downloads to review', cache: 'App caches to review',
      files: 'files', old: 'old', days: 'days',
    },
  };
  const labels = (lang) => L[lang] || L.en;

  function itemLine(item, lang) {
    const l = labels(lang);
    const localized = item.id === 'temp-old' ? l.temp
      : item.id === 'recycle-bin' ? l.recycle
      : item.id === 'downloads-review' ? l.downloadsOld
      : /cache$/.test(item.id || '') ? `${item.label || item.id} (${l.cache})` : null;
    const name = localized || item.label || item.path || item.id;
    const bits = [`${name}: \u2066${fmtGB(item.bytes)}\u2069`];
    if (item.fileCount) bits.push(`${item.fileCount} ${l.files}`);
    if (item.oldestDays) bits.push(`${l.old} ${item.oldestDays} ${l.days}`);
    return bits.join(' — ');
  }

  function formatAnalysis(a, lang) {
    const l = labels(lang);
    a = a || {};
    const lines = [l.title];
    if (a.disk && a.disk.totalBytes) {
      const pct = Math.round((a.disk.freeBytes / a.disk.totalBytes) * 100);
      lines.push(`${l.now}: \u2066${fmtGB(a.disk.freeBytes)}\u2069 ${l.free} ${l.of} \u2066${fmtGB(a.disk.totalBytes)}\u2069 (\u2066${pct}%\u2069)`);
    }
    const largest = Array.isArray(a.largest) ? a.largest.slice(0, 8) : [];
    if (largest.length) {
      lines.push('', `${l.largest}:`);
      for (const item of largest) lines.push(`• ${itemLine(item, lang)}${item.path ? `\n  ${item.path}` : ''}`);
    }
    const safe = Array.isArray(a.safeCandidates) ? a.safeCandidates.filter((x) => x.bytes > 0) : [];
    lines.push('', `${l.safe}:`);
    if (safe.length) for (const item of safe) lines.push(`• ${itemLine(item, lang)}`);
    else lines.push(`• ${l.none}`);
    const review = Array.isArray(a.reviewCandidates) ? a.reviewCandidates.filter((x) => x.bytes > 0).slice(0, 8) : [];
    if (review.length) {
      lines.push('', `${l.review}:`);
      for (const item of review) lines.push(`• ${itemLine(item, lang)}${item.path ? `\n  ${item.path}` : ''}`);
    }
    lines.push('', `${l.move}: ${l.moveHint}`);
    if (a.partial) lines.push(l.partial);
    return lines.join('\n');
  }

  function confirmText(a, lang) {
    const l = labels(lang);
    const safe = (a && a.safeCandidates || []).filter((x) => x.bytes > 0);
    const total = safe.reduce((sum, x) => sum + (Number(x.bytes) || 0), 0);
    return `${l.ask}\n${l.askDetail.replace('{items}', safe.map((x) => itemLine(x, lang)).join('؛ ')).replace('{size}', fmtGB(total))}`;
  }

  function formatResult(r, lang) {
    const l = labels(lang);
    r = r || {};
    const lines = [l.done];
    if (r.before && r.after) {
      lines.push(`${l.before}: \u2066${fmtGB(r.before.freeBytes)}\u2069 ${l.free} → ${l.after}: \u2066${fmtGB(r.after.freeBytes)}\u2069 ${l.free}`);
      lines.push(`${l.freed}: \u2066${fmtGB(Math.max(0, r.after.freeBytes - r.before.freeBytes))}\u2069`);
      lines.push(l.verify);
    }
    for (const item of (r.results || [])) {
      lines.push(`• ${itemLine({ ...item, bytes: item.bytes || 0 }, lang).split(':')[0]}: ${item.ok ? l.deleted : l.failed} (\u2066${fmtGB(item.bytes || 0)}\u2069)`);
    }
    return lines.join('\n');
  }

  return { isCleanupRequest, fmtGB, formatAnalysis, confirmText, formatResult, labels };
});
