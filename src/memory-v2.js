'use strict';
/* Nemo v1.1.0 — memory v2: cross-chat ranking without repeats,
   near-duplicate dedupe, per-project context, key-free
   export/import, and per-device isolation. Every device keeps its
   own memory; a bundle moves only when the user exports/imports
   it explicitly, and it never carries keys. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoMemoryV2 = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const norm = (s) => String(s || '').toLowerCase()
    .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[ً-ٰٟ]/g, '').replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ').trim();
  const tokens = (s) => new Set(norm(s).split(' ')
    .map((w) => w.replace(/^ال/, '')).filter((w) => w.length > 2));
  function similarity(a, b) {
    const A = tokens(a), B = tokens(b);
    if (!A.size || !B.size) return norm(a) === norm(b) && norm(a) ? 1 : 0;
    let hit = 0;
    for (const w of A) if (B.has(w)) hit += 1;
    return hit / Math.max(A.size, B.size);
  }
  /* Keep the newest wording of each near-duplicate cluster. */
  function dedupeMemories(memories, threshold) {
    const t = threshold || 0.8;
    const kept = [];
    const removed = [];
    const sorted = [...(memories || [])].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    for (const m of sorted) {
      const text = typeof m === 'string' ? m : (m && m.text) || '';
      if (!text.trim()) { removed.push(m); continue; }
      if (kept.some((k) => similarity(typeof k === 'string' ? k : k.text, text) >= t)) removed.push(m);
      else kept.push(m);
    }
    return { kept: kept.reverse(), removed };
  }
  /* Rank explicit memories + snippets from other chats for a query,
     deduped, newest relevant first. Personal facts outrank chat
     snippets; nothing is shared between devices by this. */
  function rankCrossChat(memories, chats, query, limit) {
    const q = tokens(query);
    const candidates = [];
    for (const m of memories || []) {
      const text = typeof m === 'string' ? m : (m && m.text) || '';
      if (text) candidates.push({ text, source: 'memory', at: (m && m.createdAt) || 0 });
    }
    for (const chat of chats || []) {
      for (const msg of (chat && chat.messages) || []) {
        const text = String((msg && (msg.text || msg.content)) || '');
        if (text.length >= 12 && text.length <= 400 && msg.role === 'user')
          candidates.push({ text, source: 'chat:' + (chat.title || chat.id || ''), at: msg.at || chat.updatedAt || 0 });
      }
    }
    const seen = [];
    return candidates.map((c) => {
      const words = tokens(c.text);
      let overlap = 0;
      for (const w of q) if (words.has(w)) overlap += 1;
      let score = overlap * 10 + (c.source === 'memory' ? 5 : 0);
      if (/(بحب|افضل|عايز|دايما|prefer|like|always|my name|اسمي)/.test(norm(c.text))) score += 3;
      const ageDays = c.at ? Math.max(0, (Date.now() - c.at) / 86400000) : 60;
      score += Math.max(0, 3 - ageDays / 60);
      return { ...c, score, overlap };
    }).filter((c) => !q.size || c.overlap > 0)
      .sort((a, b) => b.score - a.score)
      .filter((c) => {
        if (seen.some((s) => similarity(s, c.text) >= 0.85)) return false;
        seen.push(c.text); return true;
      }).slice(0, limit || 8);
  }
  /* Per-project context: facts pinned to a project name, recalled
     only when that project is mentioned. */
  function setProjectContext(store, project, note) {
    const next = Object.assign({}, store || {});
    const key = norm(project);
    if (!key || !String(note || '').trim()) return next;
    const list = Array.isArray(next[key]) ? next[key].slice() : [];
    if (!list.some((n) => similarity(n, note) >= 0.9)) list.push(String(note).trim().slice(0, 500));
    next[key] = list.slice(-20);
    return next;
  }
  function projectContextFor(store, text) {
    const s = norm(text);
    const out = [];
    for (const [project, notes] of Object.entries(store || {})) {
      if (project && s.includes(project)) out.push({ project, notes: notes.slice() });
    }
    return out;
  }
  const SECRET_RE = /\b(sk-[A-Za-z0-9_-]{12,}|csk-[A-Za-z0-9_-]{12,}|xai-[A-Za-z0-9_-]{12,}|gsk_[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{12,}|github_pat_[A-Za-z0-9_]{12,}|AIza[A-Za-z0-9_-]{12,}|hf_[A-Za-z0-9_-]{12,})\b/g;
  function stripSecrets(value) {
    if (Array.isArray(value)) return value.map(stripSecrets);
    if (value && typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value)) {
        if (/api.?key|token|secret|pass(word|wd)?|authorization|credential|private.?key|cookie|bearer|^key$|^auth$/i.test(k)) continue;
        out[k] = stripSecrets(v);
      }
      return out;
    }
    return typeof value === 'string'
      ? value.replace(SECRET_RE, '[redacted]')
        .replace(/(password|api[_-]?key|كلمة السر)\s*(?:is|:|=)\s*\S+/gi, '$1: [redacted]')
        .replace(/(https?:\/\/)[^/@\s]+@/gi, '$1[redacted]@')
      : value;
  }
  function exportBundle(data, deviceId) {
    return stripSecrets({
      app: 'nemo-ai', kind: 'memory-bundle', version: 2,
      privacy: 'per-device-private; API keys excluded',
      deviceId: String(deviceId || 'this-device'),
      exportedAt: new Date().toISOString(),
      memories: dedupeMemories(data.memories || []).kept,
      projects: data.projects || {},
      prompts: data.prompts || [],
    });
  }
  function importBundle(bundle, current) {
    if (!bundle || bundle.app !== 'nemo-ai' || bundle.kind !== 'memory-bundle')
      return { ok: false, reason: 'not-nemo-memory-bundle' };
    const clean = stripSecrets(bundle);
    const merged = dedupeMemories([...(current.memories || []), ...(clean.memories || [])]).kept;
    const projects = Object.assign({}, current.projects || {});
    for (const [k, notes] of Object.entries(clean.projects || {}))
      for (const n of notes || []) Object.assign(projects, setProjectContext(projects, k, n));
    return { ok: true, memories: merged, projects,
      added: Math.max(0, merged.length - (current.memories || []).length),
      fromDevice: clean.deviceId || 'unknown' };
  }
  function deviceId(storage) {
    try {
      let id = storage.getItem('nemo_device_id');
      if (!id) {
        id = 'dev-' + Math.random().toString(36).slice(2, 10) + '-' + Date.now().toString(36);
        storage.setItem('nemo_device_id', id);
      }
      return id;
    } catch (_) { return 'this-device'; }
  }
  return { norm, similarity, dedupeMemories, rankCrossChat,
    setProjectContext, projectContextFor, stripSecrets,
    exportBundle, importBundle, deviceId };
});
