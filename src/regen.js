/* Regenerate variation (v0.6.1, Ahmed live): ↻ sometimes switched
   reply language and sometimes returned the identical result.
   Fixes: original replyLang pinned explicitly, variation instruction,
   higher temperature, similarity check with one stronger retry,
   image seed guaranteed different from the previous one. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.NemoRegen = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  function normalize(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[\u064B-\u0652\u0640]/g, '') // Arabic diacritics/tatweel
      .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  function tokens(text) {
    const n = normalize(text);
    return n ? new Set(n.split(' ')) : new Set();
  }
  /* Token Jaccard similarity 0..1 (1 = same words). */
  function similarity(a, b) {
    const A = tokens(a); const B = tokens(b);
    if (!A.size && !B.size) return 1;
    if (!A.size || !B.size) return 0;
    let inter = 0;
    A.forEach((t) => { if (B.has(t)) inter += 1; });
    return inter / (A.size + B.size - inter);
  }
  function isNearIdentical(a, b, threshold) {
    return similarity(a, b) >= (threshold == null ? 0.65 : threshold);
  }

  /* System-prompt addendum for a regenerate pass. Language pinned by
     NAME so the brain cannot drift to the UI language. */
  function variationInstruction(langName, previousReply, strong) {
    const lang = langName || 'the user\'s language';
    let s = 'REGENERATE: Answer the SAME request again with the SAME meaning and facts, '
      + 'but DIFFERENT wording and structure — do not repeat the previous reply. '
      + 'Reply ONLY in ' + lang + ', exactly like the previous reply; '
      + 'never switch to the app interface language or any other language.';
    if (strong) {
      s += ' The previous attempt was too similar: rewrite from scratch, change every sentence, the opening, the order of points, '
        + 'and the examples/analogies, while keeping the same facts and staying in ' + lang + ' only. Do not reuse any full sentence from the previous reply.';
    }
    if (previousReply) {
      s += '\nPrevious reply (do NOT copy it):\n"""'
        + String(previousReply).slice(0, 1200) + '"""';
    }
    return s;
  }

  /* Regen temperature: normal replies stay low (anti-garble);
     regenerate needs real variation. */
  function regenTemperature(agentId, strong) {
    if (agentId === 'code') return strong ? 0.7 : 0.5;
    return strong ? 1.0 : 0.8;
  }

  /* Image seed guaranteed different from the previous generation. */
  function freshSeed(previousSeed, randomFn) {
    const rnd = randomFn || Math.random;
    let seed = Math.floor(rnd() * 1e9);
    if (previousSeed != null && seed === previousSeed) seed = (seed + 1) % 1000000000;
    return seed;
  }

  return { normalize, similarity, isNearIdentical, variationInstruction, regenTemperature, freshSeed };
});
