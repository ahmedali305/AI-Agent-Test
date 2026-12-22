'use strict';
/* Nemo AI web search + sources (v0.3.2). Free, no extra API key:
   - Wikipedia API (Arabic + English by question language): reliable,
     keyless, descriptive User-Agent required by Wikimedia policy.
   - DuckDuckGo Instant Answer: keyless but NOT a full web search —
     returns an abstract (usually Wikipedia) for known topics and
     nothing for most queries. Used only as a bonus source; its
     absence never blocks an answer. DDG HTML scraping was rejected:
     unofficial, rate-limited/bot-challenged, fragile.
   Pure logic + injectable fetchFn so it is unit-testable in Node.
   In Electron the main process runs this (no CORS); in the browser
   demo it fetches directly (Wikipedia allows origin=* CORS). */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoSearch = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const USER_AGENT = 'NemoAI/0.3.2 (personal assistant; https://github.com/ahmedali305/AI-Agent-Test)';
  const MAX_SOURCES = 5;

  const TRUSTED_SUFFIXES = ['.gov', '.edu', '.ac.uk', '.gov.eg', '.edu.eg', '.mil', '.int'];
  const TRUSTED_DOMAINS = [
    'wikipedia.org', 'who.int', 'un.org', 'unesco.org', 'nasa.gov', 'nih.gov',
    'nature.com', 'science.org', 'britannica.com', 'reuters.com', 'apnews.com',
    'bbc.com', 'bbc.co.uk', 'aljazeera.net', 'skynewsarabia.com',
    'developer.mozilla.org', 'w3.org', 'ietf.org', 'python.org', 'nodejs.org',
  ];
  const WEAK_DOMAINS = [
    'facebook.com', 'twitter.com', 'x.com', 'instagram.com', 'tiktok.com',
    'reddit.com', 'quora.com', 'medium.com', 'blogspot.com', 'wordpress.com',
    'youtube.com', 'pinterest.com',
  ];

  function hostnameOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch (_) { return ''; }
  }
  function isHttps(url) {
    try { return new URL(url).protocol === 'https:'; } catch (_) { return false; }
  }

  /* 0-100 reliability: official/scientific/government/university and
     Wikipedia rank high; social/forums/blogs rank low. */
  function reliabilityScore(url) {
    const host = hostnameOf(url);
    if (!host || !isHttps(url)) return 0;
    if (WEAK_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))) return 15;
    if (host.endsWith('.wikipedia.org') || host === 'wikipedia.org') return 85;
    if (TRUSTED_SUFFIXES.some((s) => host.endsWith(s)) || /(^|\.)(gov|go|gob|gouv)\.[a-z]{2}$/.test(host) || /(^|\.)edu\.[a-z]{2}$/.test(host)) return 90;
    if (TRUSTED_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))) return 80;
    if (host.endsWith('.org')) return 60;
    return 45;
  }

  function familyOf(url) {
    const host = hostnameOf(url);
    if (host.endsWith('wikipedia.org')) return 'wikipedia';
    return host.split('.').slice(-2).join('.');
  }

  function rankSources(sources, max = MAX_SOURCES) {
    const seen = new Set();
    return (sources || [])
      .filter((s) => s && s.url && isHttps(s.url) && s.title)
      .map((s) => ({ ...s, domain: hostnameOf(s.url), score: reliabilityScore(s.url) }))
      .filter((s) => s.score >= 40) // drop social/forum/blog tier
      .filter((s) => { const k = s.url.split('#')[0]; if (seen.has(k)) return false; seen.add(k); return true; })
      .sort((a, b) => b.score - a.score)
      .slice(0, max);
  }

  /* Qualitative confidence only — never a fake percentage.
     high: >=2 trusted sources from different families agree in being
     present; medium: one trusted or several mid-tier; else unverified. */
  function confidenceFor(sources) {
    const ranked = rankSources(sources);
    const trustedFamilies = new Set(ranked.filter((s) => s.score >= 75).map((s) => familyOf(s.url)));
    if (trustedFamilies.size >= 2) return { level: 'high', label: 'ثقة عالية', detail: 'مصادر موثوقة متعددة', detailCode: 'multi' };
    if (trustedFamilies.size === 1 || ranked.length >= 2) return { level: 'medium', label: 'ثقة متوسطة', detail: 'مصدر موثوق واحد أو مصادر محدودة', detailCode: 'limited' };
    if (ranked.length === 1) return { level: 'medium', label: 'ثقة متوسطة', detail: 'مصدر واحد', detailCode: 'single' };
    return { level: 'unverified', label: 'غير موثّق', detail: 'من غير تحقق من مصادر موثوقة', detailCode: 'none' };
  }

  const CREATIVE = ['اكتب قصة', 'اكتب شعر', 'قصيدة عن', 'اكتب لي قصة', 'تخيل', 'write a story', 'write a poem', 'imagine'];
  const FACTUAL = [
    'ما هو', 'ما هي', 'ماذا', 'من هو', 'من هي', 'متى', 'أين', 'لماذا', 'كيف يعمل', 'كيف تعمل',
    'حقيقة', 'أحدث', 'آخر أخبار', 'سعر', 'كم عدد', 'كم يبلغ', 'هل صحيح', 'تاريخ', 'عاصمة',
    'what is', 'what are', 'who is', 'when did', 'where is', 'why does', 'how does', 'how many',
    'latest', 'news', 'price of', 'capital of', 'history of', 'is it true',
    "qu'est-ce", 'qui est', 'cuándo', 'dónde', 'wer ist', 'wann',
  ];
  /* Heuristic: search for factual questions; never for device status,
     code writing, or creative writing. */
  function needsSearch(text, agentId) {
    const t = String(text || '').trim();
    if (t.length < 8) return false;
    if (['device', 'code', 'montage', 'graphics', 'video'].includes(agentId)) return false;
    const lower = t.toLowerCase();
    if (CREATIVE.some((k) => lower.includes(k))) return false;
    if (FACTUAL.some((k) => lower.includes(k))) return true;
    return /[؟?]\s*$/.test(t) && t.length >= 15;
  }

  function stripHtml(html) {
    return String(html || '')
      .replace(/<[^>]*>/g, '')
      .replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
  }

  function parseWikipedia(data, lang) {
    const rows = (data && data.query && data.query.search) || [];
    return rows.map((r) => ({
      title: r.title,
      url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(String(r.title).replace(/ /g, '_'))}`,
      snippet: stripHtml(r.snippet).slice(0, 320),
      source: lang === 'ar' ? 'ويكيبيديا العربية' : 'Wikipedia',
    }));
  }

  function parseDuckDuckGo(data) {
    const out = [];
    if (data && data.AbstractText && data.AbstractURL) {
      out.push({
        title: data.Heading || data.AbstractSource || 'DuckDuckGo',
        url: data.AbstractURL,
        snippet: stripHtml(data.AbstractText).slice(0, 320),
        source: data.AbstractSource || 'DuckDuckGo',
      });
    }
    for (const r of (data && data.Results) || []) {
      if (r && r.FirstURL && r.Text) {
        out.push({ title: stripHtml(r.Text).slice(0, 90), url: r.FirstURL, snippet: stripHtml(r.Text).slice(0, 320), source: hostnameOf(r.FirstURL) });
      }
    }
    return out;
  }

  function withTimeout(fetchFn, url, opts, timeoutMs) {
    if (typeof AbortController === 'undefined') return fetchFn(url, opts);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    return fetchFn(url, { ...opts, signal: ctrl.signal }).finally(() => clearTimeout(timer));
  }

  async function fetchJson(fetchFn, url, timeoutMs) {
    const res = await withTimeout(fetchFn, url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } }, timeoutMs);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  /* Search Wikipedia (question language first, then the other) +
     DuckDuckGo Instant Answer in parallel. Individual failures are
     tolerated; returns ranked sources (possibly empty). */
  /* Strip question framing so Wikipedia search matches the topic,
     e.g. 'ما هي عاصمة اليابان؟' -> 'عاصمة اليابان'. */
  function cleanQuery(query) {
    return String(query || '')
      .replace(/[؟?!.،,]/g, ' ')
      .replace(/^(ما هو|ما هي|ماذا|من هو|من هي|متى|أين|لماذا|هل صحيح أن|هل|كيف يعمل|كيف تعمل|اشرح لي|اشرح|حدثني عن)\s+/u, '')
      .replace(/^(what is|what are|who is|when did|where is|why does|how does|how many|tell me about|explain)\s+(the\s+|a\s+)?/i, '')
      .replace(/\s+/g, ' ').trim().slice(0, 200);
  }

  async function searchSources(query, { fetchFn, timeoutMs = 6000 } = {}) {
    const q = cleanQuery(query) || String(query || '').trim().slice(0, 200);
    if (!q || !fetchFn) return [];
    const isArabic = /[\u0600-\u06FF]/.test(q);
    const langs = isArabic ? ['ar', 'en'] : ['en', 'ar'];
    const jobs = langs.map((lang) => {
      const url = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=4&format=json&origin=*`;
      return fetchJson(fetchFn, url, timeoutMs).then((d) => parseWikipedia(d, lang)).catch(() => []);
    });
    jobs.push(
      fetchJson(fetchFn, `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`, timeoutMs)
        .then(parseDuckDuckGo).catch(() => []),
    );
    const all = (await Promise.all(jobs)).flat();
    return rankSources(all);
  }

  function buildSourceContext(sources) {
    if (!sources.length) return '';
    const lines = sources.map((s, i) => `[${i + 1}] ${s.title} (${s.domain})\n${s.snippet}\n${s.url}`);
    return '\n\nTrusted sources found by web search. Answer from these sources first; ' +
      'if they conflict, say so explicitly; never invent links, numbers, or facts not in them; ' +
      'if they do not cover the question, say the sources are insufficient and mark that part as unverified.\n' +
      lines.join('\n\n');
  }

  return {
    USER_AGENT, MAX_SOURCES, hostnameOf, isHttps, reliabilityScore, familyOf,
    rankSources, confidenceFor, needsSearch, stripHtml,
    parseWikipedia, parseDuckDuckGo, cleanQuery, searchSources, buildSourceContext,
  };
});
