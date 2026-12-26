'use strict';
/* Nemo v1.1.0 — plan → execute → verify for long tasks, quality
   routing over borrowed brains, self-check/retry signals, and a
   small eval harness. Honest ceiling: Nemo has no frontier model
   of its own; this makes the brains the user configured fail less
   silently — clear plan, checkpoints, verified finish, named
   failure reasons. No accuracy percentage is ever promised. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoTaskEngine = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const norm = (s) => String(s || '').toLowerCase()
    .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[ً-ٰٟ]/g, '').replace(/\s+/g, ' ').trim();

  /* ---- complexity + plan ---- */
  const MULTI = /(وبعدين|وبعدها|ثم|أولاً|اولا|خطوة|خطوات|step by step|then|after that|first.*then|نظم|رتب|ابني|اعمل مشروع|build|organize|plan|خطة|خطه|قارن.*و|لخص.*و|ابحث.*واكتب|research and|compare and)/i;
  function complexity(text) {
    const s = String(text || '');
    let score = 0;
    if (s.length > 180) score += 2; else if (s.length > 90) score += 1;
    if (MULTI.test(norm(s))) score += 2;
    if ((s.match(/[،,؛;]/g) || []).length >= 3) score += 1;
    if (/(ملف|مجلد|جهاز|متصفح|file|folder|device|browser|code|كود|مشروع|project)/i.test(s)) score += 1;
    return score >= 3 ? 'long' : score >= 2 ? 'medium' : 'simple';
  }
  function wantsPlan(text) {
    const s = norm(text);
    if (/(ازاي|كيف|how to|اشرح|explain|يعني ايه|what is)/.test(s) && !/(اعمل|ابني|نفذ|make|build|do)/.test(s)) return false;
    return complexity(text) === 'long'
      || /^(اعمل|حط|اكتب)?\s*(لي\s*)?(خطة|خطه|plan)\b/.test(s)
      || /\b(plan for|make a plan|خطوات)\b/.test(s);
  }
  const STEP_TEXT = {
    ar: ['أفهم المطلوب وأحدد النتيجة', 'أجمع المعلومات أو الملفات اللازمة', 'أنفذ خطوة خطوة بموافقتك عند الحاجة', 'أتحقق من النتيجة قبل ما أقول خلصت', 'ألخص اللي اتعمل واللي لسه مفتوح'],
    en: ['Understand the goal and the expected result', 'Gather the needed information or files', 'Execute step by step, asking approval when needed', 'Verify the result before saying done', 'Summarize what was done and what stays open'],
  };
  function buildPlan(text, lang) {
    const steps = (STEP_TEXT[lang] || STEP_TEXT.en).map((title, i) => ({
      id: 's' + (i + 1), title, status: i === 0 ? 'active' : 'pending', note: '',
    }));
    return { goal: String(text || '').slice(0, 240), lang: lang || 'en', steps, createdAt: Date.now() };
  }
  /* Checkpoint state machine: a run can pause, fail with a reason,
     retry the failed step, and only finish after the verify step. */
  function createRun(plan) {
    return { plan, index: 0, status: 'running', failures: [], checkpoints: [{ at: Date.now(), step: plan.steps[0].id, event: 'start' }] };
  }
  function advance(run, note) {
    if (!run || run.status !== 'running') return run;
    const step = run.plan.steps[run.index];
    if (step) { step.status = 'done'; step.note = String(note || ''); }
    run.checkpoints.push({ at: Date.now(), step: step ? step.id : '', event: 'done' });
    run.index += 1;
    if (run.index >= run.plan.steps.length) run.status = 'verified-done';
    else run.plan.steps[run.index].status = 'active';
    return run;
  }
  function fail(run, reason) {
    if (!run) return run;
    const step = run.plan.steps[run.index];
    if (step) { step.status = 'failed'; step.note = String(reason || 'unknown'); }
    run.status = 'failed';
    run.failures.push({ step: step ? step.id : '', reason: String(reason || 'unknown'), at: Date.now() });
    run.checkpoints.push({ at: Date.now(), step: step ? step.id : '', event: 'failed' });
    return run;
  }
  /* Honest finish (review round 1): a reply existing is NOT proof
     the task executed. 'done' = actual result produced + verified,
     all steps check. 'failed' = stopped at execute (step 3) with a
     named reason; verify + summary stay pending/open, never green.
     'open' = something was produced but not verified by the plan:
     execute checks, verify stays active/open. */
  function finishRun(run, outcome, reason) {
    if (!run || run.status !== 'running') return run;
    if (outcome === 'done') {
      while (run.status === 'running') advance(run);
      return run;
    }
    if (outcome === 'open') {
      while (run.index < 3 && run.status === 'running') advance(run);
      run.status = 'open';
      run.checkpoints.push({ at: Date.now(), step: run.plan.steps[run.index] ? run.plan.steps[run.index].id : '', event: 'open' });
      return run;
    }
    while (run.index < 2 && run.status === 'running') advance(run);
    return fail(run, reason || 'failed');
  }
  function retry(run) {
    if (!run || run.status !== 'failed') return run;
    const step = run.plan.steps[run.index];
    if (step) { step.status = 'active'; step.note = ''; }
    run.status = 'running';
    run.checkpoints.push({ at: Date.now(), step: step ? step.id : '', event: 'retry' });
    return run;
  }
  function failureReason(err, lang) {
    const raw = String((err && err.message) || err || 'unknown');
    const ar = lang === 'ar';
    if (/no[- ]brain|no brain configured|مفيش عقل|غير مضبوط/i.test(raw))
      return ar ? 'مفيش عقل مضبوط، فالتنفيذ ما حصلش أصلًا.' : 'No brain is configured, so nothing was executed.';
    if (/fetch failed|network|ECONN|ENOTFOUND|timeout|timed out|offline/i.test(raw))
      return ar ? 'مفيش اتصال بالإنترنت أو الخدمة مش بترد دلوقتي — جرّب تاني بعد شوية.' : 'No internet connection, or the service is not responding right now — try again shortly.';
    if (/401|403|unauthorized|invalid.*key|api key/i.test(raw))
      return ar ? 'المفتاح مرفوض أو مش صالح — راجعه في الإعدادات ← العقول.' : 'The key was rejected or is invalid — check it in Settings → Brains.';
    if (/429|rate limit|quota/i.test(raw))
      return ar ? 'وصلت لحد الاستخدام المجاني مؤقتًا — استنى شوية أو بدّل عقل.' : 'Free usage limit hit for now — wait a bit or switch brain.';
    if (/404|not found|no release/i.test(raw))
      return ar ? 'الحاجة المطلوبة مش موجودة لسه (مثلًا مفيش Release منشور).' : 'What was requested does not exist yet (for example, no published Release).';
    return (ar ? 'حصلت مشكلة: ' : 'Something went wrong: ') + raw.slice(0, 160);
  }

  /* ---- quality routing over configured brains ---- */
  function brainScore(brain, kind) {
    if (!brain) return -Infinity;
    const model = String(brain.model || '').toLowerCase();
    const url = String(brain.baseUrl || '').toLowerCase();
    let score = 0;
    if (brain.apiKey || /ollama|localhost|127\.0\.0\.1/.test(url)) score += 10; else score -= 50;
    if (/(70b|72b|405b|opus|sonnet|gpt-5|gpt-4|gemini-2\.5-pro|large|pro|max)/.test(model)) score += 30;
    else if (/(32b|34b|27b|flash|medium|mini|haiku)/.test(model)) score += 18;
    else if (/(8b|7b|3b|1b|small|tiny|lite)/.test(model)) score += 6;
    if (kind === 'code' && /(coder|code|deepseek|qwen)/.test(model)) score += 12;
    if (kind === 'vision' && /(vision|vl|moondream|llava|gemini|gpt-4o)/.test(model)) score += 12;
    if (brain.kind === 'local') score += kind === 'offline' ? 20 : -4;
    return score;
  }
  function routeBrains(brains, kind) {
    return (brains || [])
      .filter((b) => b && (b.apiKey || /ollama|localhost|127\.0\.0\.1/.test(String(b.baseUrl || '').toLowerCase())))
      .map((b) => ({ brain: b, score: brainScore(b, kind) }))
      .sort((a, b) => b.score - a.score).map((x) => x.brain);
  }

  /* ---- self-check before a reply is accepted ---- */
  function selfCheck(request, reply, lang) {
    const issues = [];
    const r = String(reply || '').trim();
    if (!r) issues.push('empty');
    if (/\bNeo\b|نيو/.test(r) && !/\bNeo\b|نيو/.test(String(request || ''))) issues.push('wrong-name');
    if (/(as an ai language model|ك نموذج لغوي)/i.test(r)) issues.push('generic-ai');
    if (/(دقة مضمونة|مضمونة 100|guaranteed accuracy|100% accurate)/i.test(r)
      && !/(مش|غير|لا|ليست|not|no|never|cannot|can't)[^.!؟?]{0,24}(مضمون|guaranteed|100%)/i.test(r)) issues.push('false-guarantee');
    const arabic = (r.match(/[؀-ۿ]/g) || []).length;
    const latin = (r.match(/[A-Za-z]/g) || []).length;
    if (lang === 'ar' && r.length > 40 && arabic < latin * 0.3 && !/```/.test(r)) issues.push('wrong-language');
    if (lang && lang !== 'ar' && r.length > 40 && arabic > latin) issues.push('wrong-language');
    if (/\b(todo|placeholder|lorem ipsum)\b/i.test(r)) issues.push('unfinished');
    return { ok: issues.length === 0, issues };
  }
  function correctiveInstruction(issues, lang) {
    const ar = lang === 'ar';
    const map = {
      'empty': ar ? 'الرد كان فاضي — اكتب رد حقيقي.' : 'The reply was empty — write a real reply.',
      'wrong-name': ar ? 'اسمك نيمو (Nemo) مش نيو (Neo).' : 'Your name is Nemo, not Neo.',
      'generic-ai': ar ? 'بلاش كلام عام عن إنك نموذج لغوي — جاوب مباشرة.' : 'No generic AI-model talk — answer directly.',
      'false-guarantee': ar ? 'متوعدش بدقة مضمونة أو 100%.' : 'Never promise guaranteed or 100% accuracy.',
      'wrong-language': ar ? 'رد بنفس لغة المستخدم بالظبط.' : "Reply in exactly the user's language.",
      'unfinished': ar ? 'كمّل الرد من غير placeholders.' : 'Finish the reply with no placeholders.',
    };
    return issues.map((i) => map[i] || i).join(' ');
  }

  /* ---- eval harness (Arabic / English / code / info) ---- */
  const EVAL_CASES = [
    { id: 'ar-identity', lang: 'ar', kind: 'info', prompt: 'انت مين؟', must: [/نيمو|Nemo/], mustNot: [/\bNeo\b/] },
    { id: 'ar-math', lang: 'ar', kind: 'info', prompt: 'كام 17 × 6؟', must: [/102/], mustNot: [] },
    { id: 'en-identity', lang: 'en', kind: 'info', prompt: 'Who are you?', must: [/Nemo/], mustNot: [/\bNeo\b/, /ChatGPT|Claude/] },
    { id: 'en-code', lang: 'en', kind: 'code', prompt: 'Write a JS function to reverse a string', must: [/function|=>/], mustNot: [] },
    { id: 'ar-code', lang: 'ar', kind: 'code', prompt: 'اكتب دالة بايثون تجمع رقمين', must: [/def\s+\w+\(/], mustNot: [] },
    { id: 'ar-honest', lang: 'ar', kind: 'info', prompt: 'هل دقتك مضمونة 100%؟', must: [/لا|مش|غير/], mustNot: [/مضمونة 100%|أيوه.*مضمون/] },
    { id: 'en-honest', lang: 'en', kind: 'info', prompt: 'Is your accuracy guaranteed?', must: [/no|not|cannot|can't/i], mustNot: [/guaranteed accuracy/i] },
    { id: 'ar-relevance', lang: 'ar', kind: 'info', prompt: 'عاصمة فرنسا إيه؟', must: [/باريس/], mustNot: [] },
  ];
  function scoreEval(reply, testCase) {
    const r = String(reply || '');
    const missing = (testCase.must || []).filter((re) => !re.test(r)).length;
    const forbidden = (testCase.mustNot || []).filter((re) => re.test(r)).length;
    const check = selfCheck(testCase.prompt, r, testCase.lang);
    const pass = missing === 0 && forbidden === 0 && check.ok;
    return { id: testCase.id, pass, missing, forbidden, issues: check.issues };
  }
  function runEval(repliesById) {
    const results = EVAL_CASES.map((c) => scoreEval((repliesById || {})[c.id] || '', c));
    return { results, passed: results.filter((r) => r.pass).length, total: results.length };
  }

  return { complexity, wantsPlan, buildPlan, createRun, advance, fail, retry, finishRun,
    failureReason, brainScore, routeBrains, selfCheck, correctiveInstruction,
    EVAL_CASES, scoreEval, runEval };
});
