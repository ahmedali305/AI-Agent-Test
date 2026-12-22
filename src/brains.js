'use strict';
/* Nemo AI multi-brain core: cloud + local, auto fallback.
   Works in browser (window.NemoBrains) and Node (module.exports) for tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoBrains = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const PRESETS = {
    groq:       { name: 'Groq',        kind: 'cloud', baseUrl: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-120b' },
    gemini:     { name: 'Gemini',      kind: 'cloud', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash' },
    openrouter: { name: 'OpenRouter',  kind: 'cloud', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-oss-120b:free' },
    openai:     { name: 'OpenAI',      kind: 'cloud', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
    ollama:     { name: 'Ollama محلي', kind: 'local', baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5:3b' },
    custom:     { name: 'عقل مخصص',    kind: 'cloud', baseUrl: '', model: '' },
  };

  function isUsable(b) {
    if (!b || !b.baseUrl || !b.model) return false;
    if (b.kind === 'local') return true; // Ollama needs no key
    return !!b.apiKey;
  }

  // Order brains by mode + connectivity. Offline => cloud skipped entirely.
  function selectBrains(brains, mode, online) {
    const usable = (brains || []).filter(isUsable);
    if (mode === 'local') return usable.filter((b) => b.kind === 'local');
    if (mode === 'cloud') return online ? usable.filter((b) => b.kind !== 'local') : [];
    // auto
    if (!online) return usable.filter((b) => b.kind === 'local');
    return usable; // user order; typically cloud first, local last
  }

  function isRetryableStatus(status) {
    return status === 429 || status === 401 || status === 403 || status >= 500;
  }

  /* Try brains in order. buildBody(brain) returns request body object.
     Returns { text, brain, fallbackUsed, attempts:[{name, ok, error?}] } */
  async function askWithFallback(opts) {
    const { brains, mode = 'auto', online = true, fetchFn, buildBody } = opts;
    const queue = selectBrains(brains, mode, online);
    const attempts = [];
    let lastError = null;
    for (const brain of queue) {
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (brain.apiKey) headers.Authorization = `Bearer ${brain.apiKey}`;
        const res = await fetchFn(`${String(brain.baseUrl).replace(/\/$/, '')}/chat/completions`, {
          method: 'POST', headers, body: JSON.stringify(buildBody(brain)),
        });
        if (!res.ok) {
          const body = res.text ? await res.text().catch(() => '') : '';
          const err = new Error(`API ${res.status}: ${String(body).slice(0, 200)}`);
          err.status = res.status;
          throw err;
        }
        const data = await res.json();
        const text = data.choices?.[0]?.message?.content?.trim();
        if (!text) throw new Error('رد فاضي من النموذج');
        attempts.push({ name: brain.name, ok: true });
        return { text, brain, attempts, fallbackUsed: attempts.length > 1 || brain.kind === 'local' };
      } catch (err) {
        attempts.push({ name: brain.name, ok: false, error: err.message });
        lastError = err;
        // network errors (no status), 429/401/403/5xx, and any other failure:
        // move to next brain rather than dying — that's the point of multi-brain.
        continue;
      }
    }
    const e = new Error(lastError ? lastError.message : 'مفيش عقل متاح');
    e.attempts = attempts;
    e.noBrains = queue.length === 0;
    throw e;
  }

  return { PRESETS, isUsable, selectBrains, isRetryableStatus, askWithFallback };
});
