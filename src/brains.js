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

  /* Sampling temperature (v0.4.7 anti-garble): provider defaults
     (~0.7-1.0) make small local models garble Arabic and invent
     fragments. Low temperature keeps replies clean and factual.
     Ollama's OpenAI-compatible /v1/chat/completions accepts a
     top-level `temperature` field (documented supported field),
     as do Groq/Gemini/OpenRouter/OpenAI. */
  function temperatureFor(agentId, corrective) {
    if (corrective) return 0.2;
    return agentId === 'code' ? 0.2 : 0.3;
  }

  function isRetryableStatus(status) {
    return status === 429 || status === 401 || status === 403 || status >= 500;
  }

  /* Read an OpenAI-compatible SSE stream, emitting cumulative text.
     Returns full text. Throws on stream errors; err.partialText holds
     whatever was already shown so callers never silently restart. */
  async function readStream(res, onToken, brain) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let text = '';
    const emit = (delta) => {
      if (!delta) return;
      text += delta;
      if (onToken) onToken(text, delta, brain);
    };
    const handleLine = (line) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) return;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === '[DONE]') return;
      let data;
      try { data = JSON.parse(payload); } catch (_) { return; }
      if (data.error) throw new Error(data.error.message || 'خطأ من النموذج أثناء الرد');
      const choice = data.choices && data.choices[0];
      if (!choice) return;
      emit((choice.delta && choice.delta.content) || (choice.message && choice.message.content) || '');
    };
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();
        for (const line of lines) handleLine(line);
      }
      buffer += decoder.decode();
      if (buffer.trim()) handleLine(buffer);
    } catch (err) {
      err.partialText = text;
      err.streamInterrupted = text.length > 0;
      throw err;
    }
    return text;
  }

  /* Try brains in order. buildBody(brain) returns request body object.
     With onToken, requests stream:true and emits text progressively.
     Fallback rule: a brain may be replaced only BEFORE its first token;
     once text is on screen, a failure aborts with err.partialText
     instead of mixing two brains in one message.
     Returns { text, brain, fallbackUsed, attempts:[{name, ok, error?}] } */
  async function askWithFallback(opts) {
    const { brains, mode = 'auto', online = true, fetchFn, buildBody, onToken = null } = opts;
    const queue = selectBrains(brains, mode, online);
    const attempts = [];
    let lastError = null;
    for (const brain of queue) {
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (brain.apiKey) headers.Authorization = `Bearer ${brain.apiKey}`;
        const bodyObj = buildBody(brain);
        if (onToken) bodyObj.stream = true;
        const res = await fetchFn(`${String(brain.baseUrl).replace(/\/$/, '')}/chat/completions`, {
          method: 'POST', headers, body: JSON.stringify(bodyObj),
        });
        if (!res.ok) {
          const body = res.text ? await res.text().catch(() => '') : '';
          const err = new Error(`API ${res.status}: ${String(body).slice(0, 200)}`);
          err.status = res.status;
          throw err;
        }
        let text;
        if (onToken && res.body && typeof res.body.getReader === 'function') {
          text = (await readStream(res, onToken, brain)).trim();
        } else {
          const data = await res.json();
          text = data.choices?.[0]?.message?.content?.trim();
          if (text && onToken) onToken(text, text, brain);
        }
        if (!text) throw new Error('رد فاضي من النموذج');
        attempts.push({ name: brain.name, ok: true });
        return { text, brain, attempts, fallbackUsed: attempts.length > 1 || brain.kind === 'local' };
      } catch (err) {
        attempts.push({ name: brain.name, ok: false, error: err.message });
        if (err.streamInterrupted) { err.attempts = attempts; throw err; }
        lastError = err;
        continue;
      }
    }
    const e = new Error(lastError ? lastError.message : 'مفيش عقل متاح');
    e.attempts = attempts;
    e.noBrains = queue.length === 0;
    throw e;
  }

  return { PRESETS, isUsable, selectBrains, temperatureFor, isRetryableStatus, askWithFallback };
});
