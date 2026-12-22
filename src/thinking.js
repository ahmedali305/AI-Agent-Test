'use strict';
/* Nemo AI v0.8.1 — smarter thinking layer.
   Pure logic (browser + Node tests): task complexity, brain routing
   by strength/speed, reasoning modes, plan/verify/consensus policy,
   per-task temperature, history compaction, model recommendations.
   Honest limits: routing/verification improve reliability, they do
   not turn a small local model into a frontier model, and extra
   passes cost time (and cloud quota) — hence fast/balanced/deep. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoThinking = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const MODES = ['fast', 'balanced', 'deep'];
  function normalizeMode(m) { return MODES.includes(m) ? m : 'balanced'; }

  const HARD_RE = /(برهن|اثبت|إثبات|حلّل|حلل بعمق|قارن بين|مقارنة شاملة|خطة كاملة|استراتيجية|debug|prove|proof|derive|optimi[sz]e|architecture|معمارية|خوارزمية|algorithm|complexity|تعقيد|احسب بدقة|معادلة|integral|تكامل|احتمالات|probability|سبب.*ونتيجة|لماذا.*بالضبط|trade-?off|مفاضلة)/i;
  const MEDIUM_RE = /(اشرح|explain|كيف|how|لماذا|why|لخص|summar|اكتب|write|ترجم|translate|مثال|example|خطوات|steps|فرق بين|difference|كود|code|برنامج|function|دالة)/i;
  const CREATIVE_RE = /(قصة|شعر|قصيدة|story|poem|اكتب لي.*(قصة|نص|مقال)|brainstorm|أفكار|افكار)/i;
  const FACTUAL_RE = /(متى|أين|من هو|ما هو|كم|when|where|who is|what is|how many|سعر|price|تاريخ|date|عاصمة|capital)/i;

  function complexityOf(text, agentId) {
    const s = String(text || '').trim();
    let score = 0;
    if (s.length > 400) score += 2; else if (s.length > 160) score += 1;
    if ((s.match(/[؟?]/g) || []).length >= 2) score += 1;
    if (HARD_RE.test(s)) score += 3;
    else if (MEDIUM_RE.test(s)) score += 1;
    if (/```/.test(s) || (s.match(/\n/g) || []).length >= 6) score += 2;
    if (['code', 'ml', 'cyber', 'math', 'engineering'].includes(agentId)) score += 1;
    const level = score >= 4 ? 'hard' : score >= 2 ? 'medium' : 'simple';
    const task = agentId === 'code' || /```|كود|code|function|دالة|bug|خطأ في/.test(s) ? 'code'
      : CREATIVE_RE.test(s) ? 'creative'
      : FACTUAL_RE.test(s) ? 'factual' : 'general';
    return { level, score, task };
  }

  /* Brain strength/speed heuristics from provider + model id.
     Bigger named models and frontier clouds rank higher; Groq is
     fastest; small local models are private/offline but weakest. */
  function brainProfile(brain) {
    const model = String((brain && brain.model) || '').toLowerCase();
    const host = String((brain && brain.baseUrl) || '').toLowerCase();
    let strength = 50; let speed = 50;
    const size = model.match(/(\d+(?:\.\d+)?)\s*b\b/);
    if (size) strength += Math.min(35, Number(size[1]) * 0.6);
    if (/opus|gpt-5|o3|o4|120b|405b|large|pro\b/.test(model)) strength += 28;
    if (/sonnet|gpt-4o(?!-mini)|gemini-2\.5-pro|deepseek-v4-pro|mistral-large/.test(model)) strength += 22;
    if (/flash|mini|small|haiku|3b|7b|8b/.test(model)) { strength -= 8; speed += 18; }
    if (host.includes('groq.com')) speed += 35;
    if (host.includes('anthropic.com') || host.includes('openai.com')) strength += 12;
    if (host.includes('deepseek.com')) strength += 8;
    if (brain && brain.kind === 'local') { strength -= 18; speed -= 5; }
    return { strength: Math.round(strength), speed: Math.round(speed) };
  }

  /* Route by complexity + reasoning mode, respecting the user's
     cloud/local mode and connectivity. Simple+fast prefers the
     quickest usable brain (often Groq or local); hard+deep prefers
     the strongest cloud brain, local last. User order breaks ties. */
  function routeBrains(brains, opts) {
    const { mode = 'balanced', complexity = 'simple', brainMode = 'auto', online = true } = opts || {};
    let list = (brains || []).filter((b) => b && b.baseUrl && b.model
      && (b.kind === 'local' || b.noKey || b.apiKey));
    if (brainMode === 'local') list = list.filter((b) => b.kind === 'local');
    if (brainMode === 'cloud') list = online ? list.filter((b) => b.kind !== 'local') : [];
    if (!online) list = list.filter((b) => b.kind === 'local');
    const wantStrength = complexity === 'hard' || (mode === 'deep' && complexity === 'medium');
    const wantSpeed = mode === 'fast' || complexity === 'simple';
    return list.map((b, i) => {
      const p = brainProfile(b);
      let score = -i * 2; // user order tie-break
      if (wantStrength) score += p.strength * 2 + p.speed * 0.3;
      else if (wantSpeed) score += p.speed * 2 + p.strength * 0.4;
      else score += p.strength + p.speed;
      if (complexity === 'simple' && b.kind === 'local' && mode !== 'deep') score += 25; // private+free for easy
      if (complexity === 'hard' && b.kind === 'local') score -= 40;
      return { b, score };
    }).sort((a, z) => z.score - a.score).map((x) => x.b);
  }

  function temperatureForTask(task, mode, corrective) {
    if (corrective) return 0.2;
    if (task === 'code' || task === 'factual') return mode === 'deep' ? 0.15 : 0.2;
    if (task === 'creative') return mode === 'fast' ? 0.6 : 0.75;
    return mode === 'deep' ? 0.25 : 0.35;
  }

  /* Policy: which extra passes run. Fast = single pass always.
     Balanced = plan for medium+, verify hard factual/code.
     Deep = plan medium+, verify hard, consensus hard when 2+
     distinct brains are available. */
  function planFor(text, agentId, mode, brainCount) {
    const c = complexityOf(text, agentId);
    const m = normalizeMode(mode);
    const plan = m !== 'fast' && c.level !== 'simple';
    const verify = (m === 'deep' && c.level === 'hard')
      || (m === 'balanced' && c.level === 'hard' && c.task !== 'creative');
    const consensus = m === 'deep' && c.level === 'hard' && (brainCount || 0) >= 2;
    return { ...c, mode: m, plan, verify: verify && !consensus, consensus,
      temperature: temperatureForTask(c.task, m, false) };
  }

  function planPrompt(text, langName) {
    return `Plan how to answer this request well. Reply with ONLY a short numbered plan (max 6 steps) in ${langName}, no answer yet, no preamble.\n\nRequest: ${text}`;
  }
  function verifyPrompt(text, draft, langName) {
    return `You are a strict reviewer. Check the draft answer to the request for factual errors, logic errors, missing parts, and unclear wording. Reply ONLY with JSON: {"ok":true} if it is correct and complete, or {"ok":false,"revised":"<full corrected answer in ${langName}>"} with the complete fixed answer (not a diff).\n\nRequest: ${text}\n\nDraft:\n${draft}`;
  }
  function consensusPrompt(text, a, b, langName) {
    return `Two assistants answered the same request. Produce ONE final answer in ${langName}: keep what both agree on, resolve disagreements by correctness, drop anything unsupported, and do not mention the two drafts.\n\nRequest: ${text}\n\nDraft A:\n${a}\n\nDraft B:\n${b}`;
  }
  function parseVerify(text) {
    try {
      const m = String(text || '').match(/\{[\s\S]*\}/);
      if (!m) return { ok: true };
      const j = JSON.parse(m[0]);
      if (j.ok === false && typeof j.revised === 'string' && j.revised.trim()) {
        return { ok: false, revised: j.revised.trim() };
      }
      return { ok: true };
    } catch (_) { return { ok: true }; }
  }

  /* History compaction: keep the newest turns verbatim and fold
     older turns into one extractive summary message, so long chats
     keep context without blowing the context window. */
  function compactHistory(history, keepRecent) {
    const list = Array.isArray(history) ? history : [];
    const keep = Math.max(2, keepRecent || 6);
    if (list.length <= keep + 2) return list;
    const older = list.slice(0, -keep);
    const recent = list.slice(-keep);
    const lines = older.map((m) => {
      const who = m.role === 'user' ? 'User' : 'Nemo';
      const text = String(m.content || '').replace(/\s+/g, ' ').trim().slice(0, 160);
      return text ? `${who}: ${text}` : '';
    }).filter(Boolean).slice(-14);
    if (!lines.length) return recent;
    return [{ role: 'system',
      content: `Summary of earlier conversation (for context, do not repeat it):\n${lines.join('\n')}` },
      ...recent];
  }

  /* Local model guidance by RAM. Honest: bigger local models need
     RAM and are slower; cloud free tiers (Groq/Gemini/OpenRouter)
     are stronger for hard tasks when online. */
  function recommendations(ramGB) {
    const ram = Number(ramGB) || 0;
    if (ram > 0 && ram < 8) return { local: 'qwen2.5:3b', localNote: 'light',
      cloud: 'Groq / Gemini (free tier)' };
    if (ram >= 8 && ram < 16) return { local: 'qwen2.5:7b', localNote: 'balanced',
      cloud: 'Groq / Gemini / OpenRouter (free tiers)' };
    if (ram >= 16 && ram < 32) return { local: 'qwen2.5:14b', localNote: 'strong',
      cloud: 'Groq / Gemini / Claude / DeepSeek' };
    if (ram >= 32) return { local: 'qwen2.5:32b', localNote: 'max',
      cloud: 'Groq / Gemini / Claude / DeepSeek' };
    return { local: 'qwen2.5:7b', localNote: 'unknown-ram',
      cloud: 'Groq / Gemini / OpenRouter (free tiers)' };
  }

  return { MODES, normalizeMode, complexityOf, brainProfile, routeBrains,
    temperatureForTask, planFor, planPrompt, verifyPrompt, consensusPrompt,
    parseVerify, compactHistory, recommendations };
});
