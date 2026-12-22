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
      persona: 'You are Nemo\'s Cybersecurity expert, DEFENSIVE and ethical only: secure coding, OWASP, authentication, encryption, network security, CTF learning, pentesting ONLY on systems the user owns or is authorized to test, incident response, hardening. Refuse help attacking others, malware, credential theft, or bypassing access controls; offer the defensive alternative.' + COMMON,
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
    const re = /```([a-z0-9+#-]*)\n([\s\S]*?)```/gi;
    let m;
    while ((m = re.exec(String(text || '')))) {
      blocks.push({ lang: (m[1] || '').toLowerCase(), code: m[2].replace(/\n$/, '') });
    }
    return blocks;
  }
  function runnableLang(lang) {
    if (['js', 'javascript', 'node', 'mjs'].includes(lang)) return 'javascript';
    if (['py', 'python'].includes(lang)) return 'python';
    return null;
  }
  function wantsRun(text) {
    return /(شغل|شغّل|نفذ|جرّب|جرب|اختبر)\s*(الكود|ده|هذا)?|run (the |this )?code|execute (the |this )?code|test (the |this )?code/i
      .test(String(text || ''));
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
    if (/لخص|summary|summarize/i.test(t)) helpers.push({ id: 'summarize', task: 'Summarize findings' });
    return helpers.slice(0, 5); // cap: spawn only needed, never 200 running
  }
  function wantsDeepResearch(text) {
    return /(ابحث بعمق|بحث شامل|بحث عميق|deep research|research thoroughly)/i.test(String(text || ''));
  }
  return { EXPERTS, SPECIALTIES, planHelpers, wantsDeepResearch, routeExpert, extractCodeBlocks, runnableLang, wantsRun, wantsExplicitTool };
});
