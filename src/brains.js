'use strict';
/* Nemo AI multi-brain core: cloud + local, auto fallback.
   Works in browser (window.NemoBrains) and Node (module.exports) for tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoBrains = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const PRESETS = {
    groq:       { name: 'Groq',        kind: 'cloud', baseUrl: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-120b', tier: 'free', setupUrl: 'https://console.groq.com/keys' },
    gemini:     { name: 'Gemini',      kind: 'cloud', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash', tier: 'free', setupUrl: 'https://aistudio.google.com/apikey' },
    openrouter: { name: 'OpenRouter',  kind: 'cloud', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-oss-120b:free', tier: 'free', setupUrl: 'https://openrouter.ai/keys' },
    openai:     { name: 'OpenAI',      kind: 'cloud', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', tier: 'paid', setupUrl: 'https://platform.openai.com/api-keys' },
    claude:     { name: 'Claude',      kind: 'cloud', baseUrl: 'https://api.anthropic.com/v1', model: 'claude-sonnet-4-5', tier: 'paid', setupUrl: 'https://console.anthropic.com/settings/keys' },
    deepseek:   { name: 'DeepSeek',    kind: 'cloud', baseUrl: 'https://api.deepseek.com', model: 'deepseek-v4-flash', tier: 'paid', setupUrl: 'https://platform.deepseek.com/api_keys' },
    mistral:    { name: 'Mistral',     kind: 'cloud', baseUrl: 'https://api.mistral.ai/v1', model: 'mistral-small-latest', tier: 'paid', setupUrl: 'https://console.mistral.ai/api-keys' },
    cerebras:   { name: 'Cerebras',    kind: 'cloud', baseUrl: 'https://api.cerebras.ai/v1', model: 'gpt-oss-120b', tier: 'free', setupUrl: 'https://cloud.cerebras.ai' },
    github:     { name: 'GitHub Models', kind: 'cloud', baseUrl: 'https://models.github.ai/inference', model: 'openai/gpt-4o-mini', tier: 'free', setupUrl: 'https://github.com/marketplace/models' },
    sambanova:  { name: 'SambaNova',   kind: 'cloud', baseUrl: 'https://api.sambanova.ai/v1', model: 'Meta-Llama-3.3-70B-Instruct', tier: 'free', setupUrl: 'https://cloud.sambanova.ai' },
    ollama:     { name: 'Ollama محلي', kind: 'local', baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5:3b', tier: 'local' },
    custom:     { name: 'عقل مخصص',    kind: 'cloud', baseUrl: '', model: '' },
  };

  function isUsable(b) {
    if (!b || !b.baseUrl || !b.model) return false;
    if (b.kind === 'local') return true; // Ollama needs no key
    if (b.noKey) return true; // Pollinations vision: no key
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
      if (data.error) {
          const err = new Error('provider-error'); err.code='model-error'; err.providerDetail=data.error.message||null;
          throw err;
        }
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

  /* Provider error detail, sanitized for display (v0.4.10): Groq's
     actual message (e.g. why scout rejected the request) must reach
     the user instead of a generic 'bad request', but never a key. */
  function sanitizeProviderDetail(text) {
    return String(text || '')
      .replace(/gsk_[A-Za-z0-9_-]+/g, '[key]')
      .replace(/sk-[A-Za-z0-9_-]{8,}/g, '[key]')
      .replace(/Bearer\s+\S+/gi, 'Bearer [key]')
      .replace(/\s+/g, ' ').trim().slice(0, 300);
  }
  function providerDetailFromBody(body) {
    try {
      const j = JSON.parse(body);
      const m = (j.error && (j.error.message || j.error.code)) || j.message;
      if (m) return sanitizeProviderDetail(m);
    } catch (_) {}
    return sanitizeProviderDetail(body);
  }

  /* Try brains in order. buildBody(brain) returns request body object.
     With onToken, requests stream:true and emits text progressively.
     Fallback rule: a brain may be replaced only BEFORE its first token;
     once text is on screen, a failure aborts with err.partialText
     instead of mixing two brains in one message.
     Returns { text, brain, fallbackUsed, attempts:[{name, ok, error?}] } */
  async function askWithFallback(opts) {
    const { brains, mode = 'auto', online = true, fetchFn, buildBody, onToken = null, stream = true,
      timeoutMs = null, stallMs = 30000 } = opts;
    const queue = selectBrains(brains, mode, online).slice();
    const attempts = [];
    let lastError = null;
    for (let qi = 0; qi < queue.length; qi += 1) {
      const brain = queue[qi];
      /* v1.1.1 anti-hang (Ahmed: offline sometimes freezes): every
         attempt has a hard timeout. Cloud first-token 30s, local
         (Ollama cold start) 90s; streaming stall 30s between
         tokens. Timeout before first token => fallback to next
         brain; after tokens => partialText, never a frozen UI. */
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      let timer = null;
      let sawToken = false;
      const armTimer = (ms) => {
        if (!ctl) return;
        clearTimeout(timer);
        timer = setTimeout(() => ctl.abort(), ms);
      };
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (brain.apiKey) headers.Authorization = `Bearer ${brain.apiKey}`;
        const bodyObj = buildBody(brain);
        if (onToken && stream) bodyObj.stream = true;
        armTimer(timeoutMs || (brain.kind === 'local' ? 90000 : 30000));
        const res = await fetchFn(`${String(brain.baseUrl).replace(/\/$/, '')}${brain.chatPath || '/chat/completions'}`, {
          method: 'POST', headers, body: JSON.stringify(bodyObj),
          ...(ctl ? { signal: ctl.signal } : {}),
        });
        if (!res.ok) {
          const body = res.text ? await res.text().catch(() => '') : '';
          const err = new Error('provider-error');
          err.status = res.status;
          err.providerDetail = providerDetailFromBody(body);
          throw err;
        }
        let text;
        const emitToken = onToken ? (full, delta, b) => {
          sawToken = true; armTimer(stallMs); onToken(full, delta, b);
        } : null;
        if (onToken && res.body && typeof res.body.getReader === 'function') {
          armTimer(stallMs);
          text = (await readStream(res, emitToken, brain)).trim();
        } else {
          const data = await res.json();
          text = data.choices?.[0]?.message?.content?.trim();
          if (text && emitToken) emitToken(text, text, brain);
        }
        clearTimeout(timer);
        if (!text) {
          const err = new Error('رد فاضي من النموذج');
          err.code = 'empty-reply';
          throw err;
        }
        attempts.push({ name: brain.name, ok: true });
        return { text, brain, attempts, fallbackUsed: attempts.length > 1 || brain.kind === 'local' };
      } catch (err) {
        clearTimeout(timer);
        if (err && (err.name === 'AbortError' || /abort/i.test(err.message || ''))) {
          err.code = 'timeout';
          err.message = sawToken ? 'stream stalled (timeout)' : 'brain timeout — no response';
          if (sawToken && !err.partialText) err.streamInterrupted = false;
        }
        attempts.push({ name: brain.name, ok: false, error: err.message, status: err.status || null, code: err.code || null, detail: err.providerDetail || null, model: brain.model });
        if (err.streamInterrupted) { err.attempts = attempts; throw err; }
        lastError = err;
        /* v0.4.10: Groq scout 400 -> retry once on maverick (same
           key/payload) before giving up on this brain. */
        if (brain.vision && brain.fallbackModel && err.status === 400
            && brain.model !== brain.fallbackModel) {
          queue.splice(qi + 1, 0, { ...brain, model: brain.fallbackModel, fallbackModel: null });
        }
        continue;
      }
    }
    const e = new Error(lastError ? lastError.message : 'مفيش عقل متاح');
    if (!lastError) e.code = 'no-brain';
    else if (lastError.code) e.code = lastError.code;
    e.attempts = attempts;
    e.noBrains = queue.length === 0;
    throw e;
  }


  /* ---- Vision routing (v0.4.9) ----
     Ahmed sent a doctor image + «شايف ايه» and the LOCAL text model
     answered because the Groq brain's model (gpt-oss-120b) is
     text-only: the image content part made the API reject the
     request and fallback silently landed on Ollama qwen2.5:3b,
     which never saw the image. Fix: when an image is attached,
     each cloud brain is cloned onto a VISION model for its host
     (same key/baseUrl), and a local brain is used only if an
     Ollama vision model is actually installed. A text model must
     never receive (or pretend to see) an image. */
  /* v0.5.1: Groq REMOVED from vision — scout/maverick retired
     (Ahmed's screenshot: model does not exist / no access), and
     Groq has no free multimodal model now. Groq stays a text
     brain. Vision chain: Gemini/OpenRouter/OpenAI key ->
     local Ollama vision model (moondream...) -> Pollinations
     no-key attempt -> honest moondream guidance. */
  const VISION_MODELS = {
    'openrouter.ai': 'meta-llama/llama-3.2-11b-vision-instruct:free',
    // Gemini (gemini-2.5-flash) and OpenAI (gpt-4o-mini) presets are
    // already vision-capable; unknown/custom hosts keep their model.
  };
  const VISION_FALLBACK_MODELS = {};
  const POLLINATIONS_VISION = {
    name: 'Pollinations Vision', kind: 'cloud', noKey: true, vision: true,
    baseUrl: 'https://text.pollinations.ai', chatPath: '/openai', model: 'openai',
  };
  const OLLAMA_VISION_RE = /(moondream|llava|llama3\.2-vision|minicpm-v|bakllava|qwen2(\.5)?-vl|gemma3)/i;
  function hostnameOf(baseUrl) {
    try { return new URL(String(baseUrl || '')).hostname.toLowerCase(); }
    catch (_) { return ''; }
  }
  function visionModelFor(brain) {
    if (!brain) return null;
    const model=String(brain.model||'');
    if (brain.kind === 'local') return OLLAMA_VISION_RE.test(model) ? model : null;
    const host = hostnameOf(brain.baseUrl);
    if (host === 'api.groq.com' || host.endsWith('.groq.com')) return null;
    if (['api.deepseek.com','api.mistral.ai','api.cerebras.ai','api.sambanova.ai'].includes(host)) return null;
    if (VISION_MODELS[host]) return VISION_MODELS[host];
    const m=model.toLowerCase();
    const knownVision=/(vision|multimodal|-vl\b|vl-|qwen.*vl|llava|moondream|bakllava|minicpm-v|phi-4-multimodal|gemini-(1\.5|2|2\.5|3)|gpt-4o|gpt-4\.1|gpt-5|o[134](?!-mini)(-|$)|claude-(3|sonnet|opus|haiku)|grok-.*vision|llama-3\.2-.*vision|llama-4-(scout|maverick)|pixtral|internvl|glm-4v|step-1v|yi-vision)/i.test(m);
    if (knownVision) return model;
    // Never send an image to an unknown/text model (GitHub Models
    // text models caused "does not support image input").
    return null;
  }
  /* Clone usable brains onto vision models, preserving user order.
     Local text brains are dropped (visionModelFor -> null) unless a
     detected Ollama vision model is supplied via localVisionModel. */
  function visionBrains(brains, { localVisionModel = null } = {}) {
    const out = [];
    for (const brain of brains || []) {
      if (!isUsable(brain)) continue;
      if (brain.kind === 'local') {
        const model = visionModelFor(brain) || localVisionModel;
        if (model) out.push({ ...brain, model, vision: true });
        continue;
      }
      const model = visionModelFor(brain);
      if (model) out.push({ ...brain, model, vision: true,
        fallbackModel: VISION_FALLBACK_MODELS[hostnameOf(brain.baseUrl)] || null });
    }
    return out;
  }
  /* Ollama native tags endpoint from an OpenAI-compatible baseUrl:
     http://localhost:11434/v1 -> http://localhost:11434/api/tags */
  function ollamaTagsUrl(baseUrl) {
    try {
      const u = new URL(String(baseUrl || ''));
      return `${u.protocol}//${u.host}/api/tags`;
    } catch (_) { return null; }
  }
  function pickOllamaVisionModel(tagsJson) {
    const models = (tagsJson && tagsJson.models) || [];
    const names = models.map((m) => String((m && (m.name || m.model)) || '')).filter(Boolean);
    return names.find((n) => OLLAMA_VISION_RE.test(n)) || null;
  }
  /* v0.6.0 (Ahmed live bug): query Ollama /api/tags REGARDLESS of
     configured brains — he pulled moondream successfully but had
     no local brain entry, so detection never ran and verify said
     "no Vision brain". Default localhost:11434, fresh query every
     time (no restart/cache), reason surfaced for diagnostics. */
  async function detectOllamaVisionModel(brain, fetchFn) {
    if (!fetchFn) return null;
    if (brain && brain.kind === 'local' && visionModelFor(brain)) return brain.model;
    const base = (brain && brain.baseUrl) || 'http://localhost:11434/v1';
    const url = ollamaTagsUrl(base);
    if (!url) return null;
    try {
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctl ? setTimeout(() => ctl.abort(), 2500) : null;
      try {
        const res = await fetchFn(url, { method: 'GET', ...(ctl ? { signal: ctl.signal } : {}) });
        if (!res.ok) return null;
        return pickOllamaVisionModel(await res.json());
      } finally { if (timer) clearTimeout(timer); }
    } catch (_) { return null; }
  }
  async function probeOllamaVision(brain, fetchFn, timeoutMs = 2500) {
    const base = (brain && brain.baseUrl) || 'http://localhost:11434/v1';
    const url = ollamaTagsUrl(base);
    if (!url || !fetchFn) return { model: null, code: 'no-url', baseUrl: base, detail: 'no Ollama URL' };
    let timer = null;
    try {
      const opts = { method: 'GET' };
      if (typeof AbortController !== 'undefined' && timeoutMs > 0) {
        const ctl = new AbortController(); opts.signal = ctl.signal;
        timer = setTimeout(() => ctl.abort(), timeoutMs);
      }
      const res = await fetchFn(url, opts);
      if (!res.ok) return { model: null, code: 'http', status: res.status, baseUrl: base, detail: `Ollama /api/tags HTTP ${res.status} at ${url}` };
      const json = await res.json();
      const names = ((json && json.models) || []).map((m) => m.name || m.model).filter(Boolean);
      const model = pickOllamaVisionModel(json);
      return { model, code: model ? 'ok' : 'no-model', models: names, baseUrl: base,
        detail: model ? `Ollama vision model: ${model} (${url})`
          : `Ollama reachable at ${url}, models: ${names.join(', ') || '(none)'} — no vision model (moondream missing)` };
    } catch (err) {
      const msg = String(err && err.message || err);
      const timeout = /abort|timeout/i.test(msg) || (err && err.name === 'AbortError');
      return { model: null, code: timeout ? 'timeout' : 'unreachable', baseUrl: base,
        detail: timeout ? `Ollama timeout after ${timeoutMs}ms at ${url} — is Ollama running?`
          : `Ollama unreachable at ${url}: ${msg} — is Ollama running?` };
    } finally { if (timer) clearTimeout(timer); }
  }
  /* Dynamic model check (v0.5.1): ask OpenRouter's /models for a
     currently-listed FREE vision model instead of trusting a
     hard-coded id that may retire (the scout lesson). */
  function pickOpenRouterVisionModel(modelsJson) {
    const data = (modelsJson && modelsJson.data) || [];
    const free = data.filter((m) => {
      const mods = (m.architecture && m.architecture.input_modalities) || [];
      const pricing = m.pricing || {};
      const isFree = String(m.id || '').endsWith(':free')
        || (Number(pricing.prompt || 0) === 0 && Number(pricing.completion || 0) === 0);
      return mods.includes('image') && isFree;
    });
    return free.length ? free[0].id : null;
  }
  async function resolveDynamicVisionModel(brain, fetchFn) {
    if (!brain || !fetchFn) return null;
    if (hostnameOf(brain.baseUrl) !== 'openrouter.ai') return null;
    try {
      const res = await fetchFn('https://openrouter.ai/api/v1/models', { method: 'GET' });
      if (!res.ok) return null;
      return pickOpenRouterVisionModel(await res.json());
    } catch (_) { return null; }
  }
  /* Why a brain attempt failed, as a stable code the UI translates
     into the app language (never silent fallback). */
  function failureReasonCode(attempt) {
    const detail=String((attempt&&attempt.detail)||''); if(/does not support image|image input|multimodal|vision/i.test(detail)) return 'bad-request';
    if (!attempt) return 'unknown';
    if (attempt.status === 429) return 'rate-limit';
    if (attempt.status === 401 || attempt.status === 403) return 'invalid-key';
    if (attempt.status >= 500) return 'server';
    if (attempt.status) return 'bad-request';
    if (attempt.code === 'empty-reply') return 'empty';
    return 'network';
  }

  /* Health test (v0.8.1): GET /models with the brain's key (no
     generation, no quota burn). Classifies ok / invalid-key /
     rate-limit / unreachable / model-missing honestly. */
  async function testBrain(brain, fetchFn, timeoutMs = 8000) {
    if (!brain || !brain.baseUrl) return { ok: false, code: 'no-url' };
    if (brain.kind !== 'local' && !brain.noKey && !brain.apiKey) return { ok: false, code: 'no-key' };
    const url = `${String(brain.baseUrl).replace(/\/$/, '')}/models`;
    const headers = {};
    if (brain.apiKey) headers.Authorization = `Bearer ${brain.apiKey}`;
    let timer = null;
    try {
      const opts = { method: 'GET', headers };
      if (typeof AbortController !== 'undefined' && timeoutMs > 0) {
        const ctl = new AbortController(); opts.signal = ctl.signal;
        timer = setTimeout(() => ctl.abort(), timeoutMs);
      }
      const started = Date.now();
      const res = await fetchFn(url, opts);
      const ms = Date.now() - started;
      if (res.status === 401 || res.status === 403) return { ok: false, code: 'invalid-key', status: res.status, ms };
      if (res.status === 429) return { ok: false, code: 'rate-limit', status: res.status, ms };
      if (res.status === 402) return { ok: false, code: 'billing-required', status: res.status, ms };
      if (!res.ok) return { ok: false, code: 'http', status: res.status, ms };
      let modelFound = null;
      try {
        const j = await res.json();
        const ids = ((j && j.data) || []).map((m) => m && m.id).filter(Boolean);
        if (ids.length && brain.model) {
          const want = String(brain.model).toLowerCase();
          modelFound = ids.some((id) => { const v = String(id).toLowerCase();
            return v === want || v.startsWith(want) || want.startsWith(v); });
          if (!modelFound) modelFound = null; // alias may still work in chat; don't false-fail
        }
      } catch (_) {}
      return { ok: true, code: 'ok', ms, modelFound };
    } catch (err) {
      const msg = String((err && err.message) || err);
      const timeout = /abort|timeout/i.test(msg) || (err && err.name === 'AbortError');
      return { ok: false, code: timeout ? 'timeout' : 'unreachable', detail: sanitizeProviderDetail(msg) };
    } finally { if (timer) clearTimeout(timer); }
  }
  function tierForBaseUrl(baseUrl) {
    const norm = String(baseUrl || '').replace(/\/$/, '');
    const hit = Object.values(PRESETS).find((p) => p.baseUrl && p.baseUrl.replace(/\/$/, '') === norm);
    return hit ? hit.tier : '';
  }
  function setupUrlForBaseUrl(baseUrl) {
    const norm = String(baseUrl || '').replace(/\/$/, '');
    const hit = Object.values(PRESETS).find((p) => p.baseUrl && p.baseUrl.replace(/\/$/, '') === norm);
    return hit ? (hit.setupUrl || '') : '';
  }
  /* One-click add: preset brains not already configured. */
  function missingPresets(brains) {
    const have = new Set((brains || []).map((b) => String(b.baseUrl || '').replace(/\/$/, '')));
    return Object.entries(PRESETS)
      .filter(([key, p]) => key !== 'custom' && p.baseUrl && !have.has(p.baseUrl.replace(/\/$/, '')))
      .map(([key, p]) => ({ key, ...p, apiKey: '' }));
  }

  return { PRESETS, testBrain, missingPresets, tierForBaseUrl, setupUrlForBaseUrl, VISION_MODELS, VISION_FALLBACK_MODELS, POLLINATIONS_VISION, pickOpenRouterVisionModel, resolveDynamicVisionModel, sanitizeProviderDetail, providerDetailFromBody, visionModelFor, visionBrains,
    ollamaTagsUrl, pickOllamaVisionModel, detectOllamaVisionModel, probeOllamaVision, failureReasonCode, isUsable, selectBrains, temperatureFor, isRetryableStatus, askWithFallback };
});
