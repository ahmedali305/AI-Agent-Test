'use strict';
/* Nemo AI personal library (v0.3.2): explicit memories + prompt library
   + export/import. Everything is LOCAL to this device/user — Nemo is a
   product anyone can download; each person's data stays on their own
   machine. Memories are saved ONLY when the user explicitly says
   «احفظ إن… / remember that…» — never auto-extracted from chat, so
   secrets mentioned in conversation are not silently stored.
   Every record has a stable id + updatedAt so a future cloud-sync
   phase (per-user accounts, row-level security) can merge safely.
   API keys are NEVER exported. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoLibrary = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const MEM_KEY = 'nemo_memories_v1';
  const PROMPT_KEY = 'nemo_prompts_v1';
  const MAX_MEMORIES = 200;
  const MAX_PROMPTS = 200;
  const EXPORT_APP = 'nemo-ai';
  const EXPORT_VERSION = 1;

  let counter = 0;
  function makeId(prefix, now) {
    counter += 1;
    return `${prefix}${now.toString(36)}${counter.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  }

  /* «احفظ إن اسمي أحمد» / «افتكر إن…» / "remember that I like tea" */
  function parseRememberCommand(text) {
    const m = String(text || '').trim().match(
      /^(?:احفظ|افتكر|تذكّر|تذكر)\s+(?:إن|ان|أن)\s+(.+)$/u,
    ) || String(text || '').trim().match(/^remember\s+(?:that\s+)?(.+)$/i);
    if (!m) return null;
    const memory = m[1].trim();
    return memory ? memory.slice(0, 500) : null;
  }

  /* «احفظ البرومبت ده: اشرح لي…» (text optional -> caller uses last msg) */
  function parseSavePromptCommand(text) {
    const t = String(text || '').trim();
    const m = t.match(/^(?:احفظ\s+البرومبت\s+ده|save\s+this\s+prompt)\s*[:：]?\s*(.*)$/iu);
    if (!m) return null;
    return { text: (m[1] || '').trim().slice(0, 4000) };
  }

  function loadList(storage, key) {
    try {
      const data = JSON.parse(storage.getItem(key));
      return Array.isArray(data) ? data.filter((r) => r && typeof r.id === 'string') : [];
    } catch (_) { return []; }
  }
  function saveList(storage, key, list) {
    try { storage.setItem(key, JSON.stringify(list)); return true; } catch (_) { return false; }
  }

  function addMemory(list, text, now = Date.now()) {
    const clean = String(text || '').trim().slice(0, 500);
    if (!clean) return null;
    const existing = list.find((m) => m.text === clean);
    if (existing) { existing.updatedAt = now; return existing; }
    const rec = { id: makeId('m', now), text: clean, createdAt: now, updatedAt: now };
    list.push(rec);
    if (list.length > MAX_MEMORIES) list.splice(0, list.length - MAX_MEMORIES);
    return rec;
  }

  function addPrompt(list, text, title, now = Date.now()) {
    const clean = String(text || '').trim().slice(0, 4000);
    if (!clean) return null;
    const cleanTitle = String(title || '').trim().slice(0, 60)
      || (clean.length > 42 ? `${clean.slice(0, 41)}…` : clean);
    const rec = { id: makeId('p', now), title: cleanTitle, text: clean, createdAt: now, updatedAt: now };
    list.push(rec);
    if (list.length > MAX_PROMPTS) list.splice(0, list.length - MAX_PROMPTS);
    return rec;
  }

  function deleteRecord(list, id) {
    const i = list.findIndex((r) => r.id === id);
    if (i < 0) return false;
    list.splice(i, 1);
    return true;
  }

  function memoryContext(memories, limit = 30) {
    const items = (memories || []).slice(-limit);
    if (!items.length) return '';
    return '\n\nThings the user explicitly asked you to remember about them ' +
      '(use naturally when relevant, do not recite unprompted):\n' +
      items.map((m) => `- ${m.text}`).join('\n');
  }

  function stripSecrets(value) {
    if (Array.isArray(value)) return value.map(stripSecrets);
    if (value && typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value)) {
        if (/api.?key|token|secret|pass(word|wd)?|pwd|authorization|credential|private.?key|session|cookie|bearer|jwt|^key$|^auth$/i.test(k)) continue;
        out[k] = stripSecrets(v);
      }
      return out;
    }
    return typeof value === 'string'
      ? value.replace(/\b(sk-[A-Za-z0-9_-]{12,}|csk-[A-Za-z0-9_-]{12,}|xai-[A-Za-z0-9_-]{12,}|pplx-[A-Za-z0-9_-]{12,}|AKIA[A-Z0-9]{16}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}|gsk_[A-Za-z0-9_-]{12,}|hf_[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{12,}|github_pat_[A-Za-z0-9_]{12,}|AIza[A-Za-z0-9_-]{12,}|xox[baprs]-[A-Za-z0-9-]{12,})\b/g, '[redacted]')
        .replace(/Bearer\s+[A-Za-z0-9._-]{12,}/gi, 'Bearer [redacted]')
        .replace(/(password|passwd|pwd|api[_-]?key|كلمه السر|كلمة السر)\s*(?:is|:|=)\s*\S+/gi, '$1: [redacted]')
        .replace(/(https?:\/\/)[^/@\s]+@/gi, '$1[redacted]@')
      : value;
  }

  /* Export: chats + memories + prompts + non-sensitive settings.
     Brains are exported WITHOUT apiKey — keys never leave the device. */
  function buildExport({ chats, memories, prompts, settings }, now = Date.now()) {
    return stripSecrets({
      app: EXPORT_APP,
      version: EXPORT_VERSION,
      exportedAt: new Date(now).toISOString(),
      chats: chats || [],
      memories: memories || [],
      prompts: prompts || [],
      settings: {
        mode: (settings && settings.mode) || 'auto',
        searchEnabled: true, // v0.6.2: source search always on, no toggle
        micLanguage: settings && /^[a-z]{2,3}$/.test(settings.micLanguage || '')
          ? settings.micLanguage : 'auto',
        micEngine: ['auto', 'local', 'cloud'].includes(settings && settings.micEngine)
          ? settings.micEngine : 'auto',
        micQuality: ['high', 'fast'].includes(settings && settings.micQuality)
          ? settings.micQuality : 'high',
        openBehavior: settings && settings.openBehavior === 'last' ? 'last' : 'new',
        appLanguage: settings && ['ar', 'en', 'fr', 'es', 'de', 'it', 'tr', 'ru', 'ja', 'zh', 'ko']
          .includes(settings.appLanguage) ? settings.appLanguage : 'ar',
        brains: ((settings && settings.brains) || []).map((b) => ({
          name: b.name || '', kind: b.kind || 'cloud',
          baseUrl: b.baseUrl || '', model: b.model || '',
          // apiKey intentionally omitted
        })),
      },
    });
  }

  /* Returns null when valid, else { code, section?, message } —
     code lets the UI translate; message is the Arabic fallback. */
  function validateExport(data) {
    if (!data || typeof data !== 'object') {
      return { code: 'invalid', message: 'الملف مش JSON صالح' };
    }
    if (data.app !== EXPORT_APP) {
      return { code: 'not-export', message: 'الملف ده مش ملف تصدير من Nemo AI' };
    }
    if (data.version !== EXPORT_VERSION) {
      return { code: 'bad-version', message: 'إصدار ملف التصدير غير مدعوم' };
    }
    for (const k of ['chats', 'memories', 'prompts']) {
      if (data[k] !== undefined && !Array.isArray(data[k])) {
        return { code: 'bad-section', section: k, message: `قسم ${k} تالف في الملف` };
      }
    }
    return null;
  }

  /* Merge by id; newer updatedAt wins. Returns merged list + counts. */
  function mergeRecords(existing, incoming) {
    const byId = new Map((existing || []).map((r) => [r.id, r]));
    let added = 0; let updated = 0;
    for (const rec of incoming || []) {
      if (!rec || typeof rec.id !== 'string') continue;
      const cur = byId.get(rec.id);
      if (!cur) { byId.set(rec.id, rec); added += 1; }
      else if ((rec.updatedAt || 0) > (cur.updatedAt || 0)) { byId.set(rec.id, rec); updated += 1; }
    }
    return { list: [...byId.values()], added, updated };
  }

  return {
    MEM_KEY, PROMPT_KEY, MAX_MEMORIES, MAX_PROMPTS, EXPORT_APP, EXPORT_VERSION,
    parseRememberCommand, parseSavePromptCommand, loadList, saveList,
    addMemory, addPrompt, deleteRecord, memoryContext,
    buildExport, validateExport, mergeRecords, stripSecrets,
  };
});
