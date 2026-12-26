'use strict';
/* Nemo v1.1.0 — local connectors framework. Feasible without any
   account or credential: import a calendar .ics, an email .eml
   export, or an RSS/Atom feed file/URL the user chooses. Explicit
   per-connector permissions, default OFF. Honest ceiling: there is
   NO live Gmail/WhatsApp/Drive connection here — those need the
   user's own account authorization on a hosted service, and Nemo
   never pretends otherwise. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoConnectors = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const CATALOG = [
    { id: 'calendar-ics', kind: 'local-file', needsAccount: false,
      ar: 'تقويم ⁦.ics⁩ — ملف من جهازك', en: 'Calendar (.ics) — import a file from your device' },
    { id: 'email-eml', kind: 'local-file', needsAccount: false,
      ar: 'إيميل ⁦.eml⁩ مُصدّر — مش ⁦Gmail⁩ مباشر', en: 'Email (.eml) — import an exported message, not live Gmail' },
    { id: 'rss', kind: 'public-feed', needsAccount: false,
      ar: 'أخبار ⁦RSS⁩ — ملف أو رابط عام', en: 'RSS/Atom news — a file or public link you choose' },
    { id: 'gmail-live', kind: 'needs-account', needsAccount: true,
      ar: '⁦Gmail⁩ مباشر — غير متاح حاليًا', en: 'Live Gmail — needs an account + hosted service, not available yet' },
    { id: 'whatsapp-live', kind: 'needs-account', needsAccount: true,
      ar: 'واتساب مباشر — غير متاح حاليًا', en: 'Live WhatsApp — needs an account + official linking, not available yet' },
  ];
  function defaultPermissions() {
    const out = {};
    for (const c of CATALOG) out[c.id] = false;
    return out;
  }
  function setPermission(perms, id, granted) {
    const next = Object.assign(defaultPermissions(), perms || {});
    const entry = CATALOG.find((c) => c.id === id);
    if (!entry || entry.needsAccount) return { ok: false, reason: 'needs-account', permissions: next };
    next[id] = !!granted;
    return { ok: true, permissions: next };
  }
  function canUse(perms, id) {
    const entry = CATALOG.find((c) => c.id === id);
    if (!entry || entry.needsAccount) return false;
    return !!(perms && perms[id]);
  }

  const unescapeIcs = (s) => String(s || '').replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\').trim();
  function parseIcsDate(v) {
    const m = String(v || '').match(/(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?)?/);
    if (!m) return null;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 9), +(m[5] || 0), +(m[6] || 0)));
    return isNaN(d) ? null : d.getTime();
  }
  function parseICS(text) {
    const unfolded = String(text || '').replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
    const events = [];
    for (const block of unfolded.split(/BEGIN:VEVENT/i).slice(1)) {
      const get = (key) => {
        const m = block.match(new RegExp('^' + key + '(?:;[^:\\n]*)?:(.*)$', 'mi'));
        return m ? unescapeIcs(m[1]) : '';
      };
      const title = get('SUMMARY');
      const start = parseIcsDate(get('DTSTART'));
      if (!title && !start) continue;
      events.push({ title: title || '(no title)', start, end: parseIcsDate(get('DTEND')),
        location: get('LOCATION'), description: get('DESCRIPTION').slice(0, 500) });
    }
    return events.sort((a, b) => (a.start || 0) - (b.start || 0));
  }
  function toICS(events) {
    const fmt = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\n/g, '\\n');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nemo AI//v1.1.0//EN'];
    (events || []).forEach((e, i) => {
      lines.push('BEGIN:VEVENT', 'UID:nemo-' + (e.start || Date.now()) + '-' + i + '@nemo-ai',
        'DTSTAMP:' + fmt(Date.now()), 'DTSTART:' + fmt(e.start || Date.now()),
        'SUMMARY:' + esc(e.title || 'Nemo event'));
      if (e.location) lines.push('LOCATION:' + esc(e.location));
      if (e.description) lines.push('DESCRIPTION:' + esc(e.description));
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  }

  function decodeBody(body, encoding) {
    const enc = String(encoding || '').toLowerCase();
    try {
      if (enc.includes('base64')) {
        const clean = String(body).replace(/[^A-Za-z0-9+/=]/g, '');
        if (typeof Buffer !== 'undefined') return Buffer.from(clean, 'base64').toString('utf8');
        return decodeURIComponent(escape(atob(clean)));
      }
      if (enc.includes('quoted-printable')) {
        const bytes = String(body).replace(/=\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g,
          (_, h) => String.fromCharCode(parseInt(h, 16)));
        try { return decodeURIComponent(escape(bytes)); } catch (_) { return bytes; }
      }
    } catch (_) { /* fall through to raw */ }
    return String(body || '');
  }
  function parseEML(text) {
    const raw = String(text || '');
    const splitAt = raw.search(/\r?\n\r?\n/);
    const head = splitAt >= 0 ? raw.slice(0, splitAt) : raw;
    let body = splitAt >= 0 ? raw.slice(splitAt).replace(/^\r?\n\r?\n/, '') : '';
    const unfolded = head.replace(/\r?\n[ \t]/g, ' ');
    const header = (name) => {
      const m = unfolded.match(new RegExp('^' + name + ':\\s*(.*)$', 'mi'));
      return m ? m[1].trim() : '';
    };
    const boundary = (header('Content-Type').match(/boundary="?([^";]+)"?/i) || [])[1];
    if (boundary) {
      const parts = body.split('--' + boundary);
      const plain = parts.find((p) => /Content-Type:\s*text\/plain/i.test(p)) || parts[1] || '';
      const pSplit = plain.search(/\r?\n\r?\n/);
      const enc = (plain.match(/Content-Transfer-Encoding:\s*(\S+)/i) || [])[1];
      body = decodeBody(pSplit >= 0 ? plain.slice(pSplit).replace(/^\r?\n\r?\n/, '') : plain, enc);
    } else {
      body = decodeBody(body, header('Content-Transfer-Encoding'));
    }
    body = body.replace(/<[^>]+>/g, ' ').replace(/\s+\n/g, '\n').trim().slice(0, 20000);
    return { from: header('From'), to: header('To'), subject: header('Subject') || '(no subject)',
      date: header('Date'), body };
  }

  const stripTags = (s) => String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ').trim();
  function parseFeed(xml) {
    const raw = String(xml || '');
    const items = [];
    const blocks = raw.match(/<item[\s>][\s\S]*?<\/item>/gi)
      || raw.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
    for (const block of blocks.slice(0, 50)) {
      const tag = (name) => {
        const m = block.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'i'));
        return m ? stripTags(m[1]) : '';
      };
      let link = tag('link');
      if (!link) link = (block.match(/<link[^>]*href="([^"]+)"/i) || [])[1] || '';
      const title = tag('title');
      if (!title) continue;
      items.push({ title, link, summary: (tag('description') || tag('summary') || tag('content')).slice(0, 400),
        date: tag('pubDate') || tag('published') || tag('updated') });
    }
    const feedTitle = stripTags((raw.match(/<channel>[\s\S]*?<title>([\s\S]*?)<\/title>/i) || [])[1]
      || (raw.match(/<feed[\s>][\s\S]*?<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
    return { title: feedTitle, items };
  }

  function summarizeImport(kind, data, lang) {
    const ar = lang === 'ar';
    if (kind === 'calendar-ics') {
      const list = (data || []).slice(0, 8).map((e) =>
        '• ' + e.title + (e.start ? ' — ' + new Date(e.start).toLocaleString(ar ? 'ar-EG' : 'en-GB') : '')
        + (e.location ? ' @ ' + e.location : '')).join('\n');
      return (ar ? `استوردت ${(data || []).length} حدث من التقويم:\n` : `Imported ${(data || []).length} calendar events:\n`) + list;
    }
    if (kind === 'email-eml') {
      return (ar ? 'استوردت رسالة مُصدّرة (مش اتصال مباشر بـGmail):\n' : 'Imported an exported message (not a live Gmail connection):\n')
        + `From: ${data.from}\nSubject: ${data.subject}\n\n${String(data.body || '').slice(0, 1200)}`;
    }
    if (kind === 'rss') {
      const list = (data.items || []).slice(0, 8).map((i) => '• ' + i.title + (i.link ? '\n  ' + i.link : '')).join('\n');
      return (ar ? `أحدث عناوين ${data.title || 'RSS'}:\n` : `Latest from ${data.title || 'RSS'}:\n`) + list;
    }
    return '';
  }


  /* v1.1 UI strings (ar/en; other app languages fall back to en,
     matching rt() behaviour for deterministic notes). Kept here so
     app.js stays free of Arabic UI literals (i18n test). */
  const UI_TEXT = {
    ar: { tab: 'الروابط', title: 'الروابط والذاكرة',
      hint: 'صلاحيات واضحة ومقفولة افتراضيًا. مفيش ⁦Gmail⁩ أو واتساب مباشر حاليًا.',
      on: 'مسموح', off: 'مقفل', needs: 'غير متاح', importLabel: 'استورد ملف ⁦(.ics / .eml / RSS)⁩',
      rss: 'رابط ⁦RSS⁩ عام', fetch: 'اجلب', fetching: 'بجلب…', memTitle: 'ذاكرة أنضف',
      memHint: 'الذاكرة على جهازك ده بس، بتترتب عبر المحادثات من غير تكرار. الحزمة من غير مفاتيح أبدًا.',
      dedupe: 'نضّف الذكريات المكررة', memExport: 'حزمة ذاكرة (من غير مفاتيح)',
      project: 'سياق مشروع', note: 'ملحوظة للمشروع ده', save: 'احفظ',
      denied: 'فعّل صلاحية الرابط ده الأول من القائمة فوق.',
      badFile: 'مش عارف أقرأ الملف ده — لازم ⁦.ics⁩ أو ⁦.eml⁩ أو ⁦RSS/XML⁩.',
      plan: 'خطة المهمة — تنفيذ وتحقق',
      planRunning: 'شغالة دلوقتي…', planDone: 'خلصت واتحقق منها ✓',
      planFailed: 'ما كملتش — اللي بعد علامة ! لسه مفتوح',
      planOpen: 'في نتيجة تحت، بس التحقق لسه مفتوح',
      planNoBrain: 'مفيش عقل مضبوط',
      starters: ['عرّفني بنفسك', 'حالة الجهاز', 'ساعدني أتعلم حاجة جديدة'],
      nothingImported: 'لسه ما استوردتش حاجة من النوع ده. افتح الإعدادات ← الروابط، فعّل الصلاحية، واستورد ملف من جهازك. مفيش اتصال مباشر بـGmail أو واتساب حاليًا.' },
    en: { tab: 'Connectors', title: 'Connectors & memory',
      hint: 'Explicit permissions, off by default. No live Gmail or WhatsApp yet.',
      on: 'Allowed', off: 'Off', needs: 'Not available', importLabel: 'Import file (.ics / .eml / RSS)',
      rss: 'Public RSS link', fetch: 'Fetch', fetching: 'Fetching…', memTitle: 'Cleaner memory',
      memHint: 'Memory stays on this device only, ranked across chats without repeats. Bundles never include keys.',
      dedupe: 'Remove duplicate memories', memExport: 'Memory bundle (no keys)',
      project: 'Project context', note: 'Note for this project', save: 'Save',
      denied: 'Allow this connector first in the list above.',
      badFile: 'Could not read that file — it must be .ics, .eml, or RSS/XML.',
      plan: 'Task plan — execute & verify',
      planRunning: 'Running now…', planDone: 'Done and verified ✓',
      planFailed: 'Not completed — steps after ! are still open',
      planOpen: 'A result is below, but verification is still open',
      planNoBrain: 'No brain configured',
      starters: ['Introduce yourself', 'Device status', 'Help me learn something new'],
      nothingImported: 'Nothing imported of that kind yet. Open Settings → Connectors, allow it, and import a file from your device. There is no live Gmail or WhatsApp connection yet.' },
  };
  function parseProjectNote(text) {
    const m = String(text || '').match(/^(?:افتكر|احفظ)\s+لمشروع\s+(.+?)[:：]\s*(.+)$/)
      || String(text || '').match(/^remember for project\s+(.+?)[:：]\s*(.+)$/i);
    return m ? { project: m[1].trim(), note: m[2].trim() } : null;
  }
  function parseRecallIntent(text) {
    const t = String(text || '');
    if (/(آخر أخبار|اخر اخبار|أخبار rss|latest rss|rss news)/i.test(t)) return 'rss';
    if (/(مواعيدي|تقويمي المستورد|my imported calendar|calendar events)/i.test(t)) return 'calendar-ics';
    if (/(آخر إيميل مستورد|اخر ايميل|imported email)/i.test(t)) return 'email-eml';
    return null;
  }
  function dedupeStatus(removed, kept, lang) {
    return lang === 'ar'
      ? 'نضّفت ' + removed + ' ذاكرة مكررة، وفاضل ' + kept + '.'
      : 'Removed ' + removed + ' duplicate memories; ' + kept + ' remain.';
  }
  function projectSaved(project, lang) {
    return lang === 'ar'
      ? 'حفظتها لسياق مشروع «' + project + '» على جهازك ده بس.'
      : 'Saved to the "' + project + '" project context on this device only.';
  }

  return { CATALOG, UI_TEXT, parseProjectNote, parseRecallIntent, dedupeStatus, projectSaved, defaultPermissions, setPermission, canUse,
    parseICS, toICS, parseEML, parseFeed, summarizeImport };
});
