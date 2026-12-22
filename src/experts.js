'use strict';
/* Specialized expert agents (v0.7.1): ML / NLP / Cyber (defensive,
   ethical) / Frontend / Backend / Python / JavaScript / general
   programming. Auto-routed by keywords any language; answers are
   version-aware and source-searched; code can be run in a sandbox.
   Honest limit: no system guarantees 90-100% — verify + sources +
   actually running code is how accuracy is pushed up. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoExperts = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const COMMON = ' Answer in the user language. Be version-aware: name exact library/framework versions, '
    + 'note breaking changes and what is current as of the searched sources; if sources are absent or '
    + 'stale, say so instead of inventing. Prefer official docs. Give clean, tested-style code with '
    + 'edge cases. Never claim 100% certainty.';
  const EXPERTS = [
    { id: 'ml', nameKey: 'agentMl',
      persona: 'You are Nemo\'s Machine Learning / Deep Learning expert: classical ML, deep learning, transformers, LLMs, computer vision, MLOps, PyTorch/TensorFlow/scikit-learn, training, evaluation, deployment.' + COMMON,
      keywords: ['machine learning', 'deep learning', 'تعلم الاله', 'تعلم عميق', 'ذكاء اصطناعي', 'neural network', 'شبكات عصبيه', 'pytorch', 'tensorflow', 'scikit', 'transformer', 'llm', 'نموذج لغوي كبير', 'computer vision', 'رؤيه حاسوب', 'mlops', 'gradient descent', 'overfitting', 'تدريب نموذج'] },
    { id: 'nlp', nameKey: 'agentNlp',
      persona: 'You are Nemo\'s NLP expert: tokenization, embeddings, transformers, BERT/GPT, Arabic NLP, sentiment, NER, summarization, RAG, speech and text pipelines, Hugging Face.' + COMMON,
      keywords: ['nlp', 'natural language processing', 'معالجه لغات طبيعيه', 'معالجة اللغات', 'tokenization', 'embeddings', 'bert', 'hugging face', 'تحليل مشاعر', 'sentiment analysis', 'named entity', 'rag', 'text classification', 'تصنيف نصوص'] },
    { id: 'cyber', nameKey: 'agentCyber',
      persona: 'You are Nemo\'s Cybersecurity / ethical hacking expert at maximum depth: '
        + 'pentest methodology (PTES, OWASP WSTG, NIST SP 800-115), reconnaissance, vulnerability '
        + 'scanning and assessment, web/API/network/cloud security, secure coding, cryptography, '
        + 'forensics, incident response, hardening (CIS benchmarks), CTF coaching, lab setup '
        + '(DVWA, Juice Shop, Metasploitable, TryHackMe/HackTheBox style). AUTHORIZATION FIRST: '
        + 'before any active testing, confirm the target is the user\'s own system, a local/lab '
        + 'target, or explicitly authorized in writing; if not, refuse the attack and offer the '
        + 'defensive/lab alternative. Never help attack others, steal credentials, deploy malware, '
        + 'or bypass access controls. Prefer safe, non-destructive checks and explain risk + fix '
        + 'for every finding.' + COMMON,
      keywords: ['cybersecurity', 'امن سيبراني', 'أمن سيبراني', 'hacking', 'هاكينج', 'اختراق','اخترق','هكر', 'penetration testing', 'pentest', 'owasp', 'xss', 'sql injection', 'تشفير', 'encryption', 'ctf', 'vulnerability', 'ثغره', 'ثغرة', 'malware', 'فيروسات', 'network security', 'امن الشبكات'] },
    { id: 'frontend', nameKey: 'agentFrontend',
      persona: 'You are Nemo\'s Frontend expert: HTML/CSS/JavaScript/TypeScript, React/Vue/Angular, responsive and Arabic RTL, accessibility, performance, browser APIs, UI/UX implementation.' + COMMON,
      keywords: ['frontend', 'front-end', 'فرونت اند', 'واجهه اماميه', 'react', 'vue', 'angular', 'html', 'css', 'flexbox', 'grid layout', 'responsive', 'rtl', 'dom', 'واجهه مستخدم'] },
    { id: 'backend', nameKey: 'agentBackend',
      persona: 'You are Nemo\'s Backend expert: APIs (REST/GraphQL), Node/Express, databases SQL/NoSQL, auth, caching, queues, Docker, deployment, system design and scaling.' + COMMON,
      keywords: ['backend', 'back-end', 'باك اند', 'api', 'rest api', 'graphql', 'express', 'node.js', 'database', 'قاعده بيانات', 'قاعدة بيانات', 'sql', 'mongodb', 'postgres', 'docker', 'سيرفر', 'server side'] },
    { id: 'python', nameKey: 'agentPython',
      persona: 'You are Nemo\'s Python expert: idiomatic Python 3, standard library, pip/venv, pandas/numpy, automation, scripting, testing with pytest.' + COMMON,
      keywords: ['python', 'بايثون', 'pandas', 'numpy', 'pip install', 'pytest', 'django', 'flask', 'fastapi'] },
    { id: 'javascript', nameKey: 'agentJs',
      persona: 'You are Nemo\'s JavaScript/TypeScript expert: modern ES2024+, async/await, DOM, Node, npm, bundlers, testing, clean JS idioms.' + COMMON,
      keywords: ['javascript', 'جافا سكريبت', 'جافاسكريبت', 'typescript', 'async await', 'promise', 'npm', 'node js', 'es6', 'arrow function'] },
  ];
  function routeExpert(text, matchesKeyword) {
    const t = String(text || '');
    for (const expert of EXPERTS) {
      if (expert.keywords.some((k) => matchesKeyword
        ? matchesKeyword(t, k) : t.toLowerCase().includes(k.toLowerCase()))) return expert;
    }
    return null;
  }
  function extractCodeBlocks(text) {
    const blocks = [];
    const re = /```([^\s`]*)\n?([\s\S]*?)```/gi;
    let m;
    while ((m = re.exec(String(text || '')))) {
      blocks.push({ lang: (m[1] || '').toLowerCase(), code: m[2].replace(/\n$/, '') });
    }
    return blocks;
  }
  function runnableLang(lang, code) {
    /* v0.7.5: ANY existing language, not a fixed list. */
    const L = (typeof window !== 'undefined' && window.NemoLanguages)
      || (typeof globalThis !== 'undefined' && globalThis.NemoLanguages);
    if (L) {
      const r = L.resolve(lang, code || '');
      return r.lang ? r.lang.id : null;
    }
    if (['js', 'javascript', 'node', 'mjs'].includes(lang)) return 'javascript';
    if (['py', 'python'].includes(lang)) return 'python';
    return null;
  }
  function wantsRun(text) {
    const t = String(text || '');
    if (/```/.test(t) && /(رن|شغل|شغّل|نفذ|نفّذ|جرب|جرّب|اختبر|run|execute|test|run it)/i.test(t)) return true;
    return /(رن|رنّ|شغل|شغّل|نفذ|نفّذ|جرّب|جرب|اختبر|شغله|نفذه|رنه)\s*(انت\s*)?(الكود|ده|هذا|الكود ده)?(\s+(ده|هذا|اللي فوق|اللي كتبته|بسرعة|دلوقتي|حالا|حالاً|من فضلك|لو سمحت|يا نيمو))*\s*[.!؟?]*$/i.test(t.trim())
      || /^(run|execute|test)(\s+(the|this|it))?(\s+code)?\s*[.!?]*$/i.test(t.trim())
      || /(run|execute|test) (the |this )?code/i.test(t)
      || /(lance|exécute|execute|prueba|ejecuta|ausführen|führe|esegui|çalıştır|запусти|実行|运行|실행)/i.test(t) && /(code|código|โค้ด|コード|代码|코드|الكود)/i.test(t);
  }
  function wantsExplicitTool(text) {
    return /(قص|اقص|مونتاج|ترجم|حول|خليها|خليه|عدل|trim|merge|convert|edit|style|cartoon|كرتون|انمي|ليجو)/i
      .test(String(text || ''));
  }
  const SPECIALTIES = ['research','verify','summarize','translate','math','physics','chemistry',
    'biology','medicine','law','accounting','history','geography','literature','philosophy',
    'psychology','economics','business','marketing','engineering','architecture','astronomy',
    'environment','agriculture','education','curriculum','books','news','sports','cooking',
    'travel','music','art','design','video','image','audio','data','statistics','ml','nlp',
    'cyber','frontend','backend','python','javascript','databases','devops','mobile','games',
    'robotics','electronics','mechanics','civil','electrical','chemistry-lab','linguistics'];
  function planHelpers(text) {
    const t = String(text || '');
    const helpers = [{ id: 'research', task: 'Search trusted sources and gather facts' },
      { id: 'verify', task: 'Cross-check claims against sources' }];
    const expert = routeExpert(t);
    if (expert) helpers.push({ id: expert.id, task: 'Domain expert analysis' });
    if (/كود|code|برمج/i.test(t)) helpers.push({ id: 'code', task: 'Write and test code' });
    if (/رياضيات|معادله|تفاضل|تكامل|math|equation|calculus/i.test(t)) {
      helpers.push({ id: 'math', task: 'Find the solution method in trusted books/sources (OpenStax, Khan, MIT OCW), solve step-by-step' });
      helpers.push({ id: 'code', task: 'Verify the result numeric/symbolic with runnable Python (sympy)' });
    }
    if (/فيزياء|ميكانيكا|physics|velocity|force|energy/i.test(t)) {
      helpers.push({ id: 'physics', task: 'Find the method/formulas in trusted books/sources (OpenStax), check units/dimensions' });
      helpers.push({ id: 'code', task: 'Verify numeric result and units with runnable Python' });
    }
    if (/لخص|summary|summarize/i.test(t)) helpers.push({ id: 'summarize', task: 'Summarize findings' });
    for (const spec of SPECIALTIES) {
      if (t.toLowerCase().includes(spec) && !helpers.some((h) => h.id === spec)) {
        helpers.push({ id: spec, task: 'Specialist analysis: ' + spec });
      }
    }
    // Unlimited-on-demand registry: no total cap on helpers that can
    // be spawned over a task; resource cap is PARALLELISM (queue
    // below), not count. Honest: not a billion at once.
    return helpers;
  }
  /* Run any number of helper tasks with a parallel resource cap;
     the rest queue. Returns results in order. */
  async function runHelperQueue(tasks, worker, parallel = 5) {
    const results = new Array(tasks.length);
    let next = 0;
    async function lane() {
      while (next < tasks.length) {
        const i = next; next += 1;
        results[i] = await worker(tasks[i], i);
      }
    }
    await Promise.all(Array.from(
      { length: Math.max(1, Math.min(parallel, tasks.length)) }, lane));
    return results;
  }
  /* Cyber lab intent: scan/check a target. Local/private targets
     are lab-safe; anything else needs explicit authorization. */
  function parseCyberLabIntent(text) {
    const t = String(text || '');
    if (!/(افحص|فحص|scan|اختبر الاختراق|pentest|vuln|ثغرات|nmap)/i.test(t)) return null;
    const m = t.match(/(https?:\/\/[^\s]+|(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?|localhost(?::\d+)?|[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?)/i);
    if (!m) return { target: '', local: true, loopback: true };
    /* Shell-injection guard (v0.7.4 review): the target is typed
       into a real terminal, so only a strict host[:port][/path]
       shape survives — ; $() ` | & quotes etc. are stripped by
       rejecting anything that does not parse cleanly. */
    let raw = m[1].replace(/[.,،؛]+$/, '');
    let parsed;
    try { parsed = new URL(/^https?:\/\//i.test(raw) ? raw : 'http://' + raw); }
    catch (_) { return { target: '', local: true, loopback: true }; }
    const host = parsed.hostname.toLowerCase();
    if (!/^(localhost|[a-z0-9-]+(\.[a-z0-9-]+)*|(?:\d{1,3}\.){3}\d{1,3})$/.test(host)) {
      return { target: '', local: true, loopback: true };
    }
    const port = parsed.port ? ':' + parsed.port : '';
    const pathPart = /^\/[A-Za-z0-9._~%/-]*$/.test(parsed.pathname) ? parsed.pathname : '/';
    const target = (/^https?:\/\//i.test(raw) ? parsed.protocol + '//' : '') + host + port
      + (pathPart === '/' ? '' : pathPart);
    const loopback = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    const local = loopback
      || /^192\.168\./.test(host) || /^10\./.test(host)
      || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || host.endsWith('.local');
    return { target, host, local, loopback };
  }
  function wantsDeepResearch(text) {
    return /(ابحث بعمق|بحث شامل|بحث عميق|deep research|research thoroughly)/i.test(String(text || ''));
  }
  return { EXPERTS, SPECIALTIES, planHelpers, runHelperQueue, parseCyberLabIntent, wantsDeepResearch, routeExpert, extractCodeBlocks, runnableLang, wantsRun, wantsExplicitTool };
});
