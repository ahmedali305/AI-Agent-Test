'use strict';
/* v0.9.3 core relevance guard (Ahmed): every request/question gets a
   directly relevant answer — code, general, or informational — with
   sources for informational replies. No silly unrelated replies:
   specs when he asked for a solution, greetings to a code question,
   or a different topic entirely must be caught and retried once. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoRelevance = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const norm = (s) => String(s || '').toLowerCase()
    .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[ً-ٰٟ]/g, '').replace(/\s+/g, ' ').trim();

  const STOP = new Set(('the a an and or of to in on for with is are was were be been what who when where why how do does did can could should would please tell me about explain يعني ايه ما هو ما هي من هو متى اين لماذا كيف هل اشرح قولي عرفني عايز عاوز لو سمحت من فضلك ده دي دا هذا هذه ذلك التي الذي في من الى على عن ان إن أن ما لا لم لن هو هي كان كانت يكون تكون عند لدى بين غير كل أي ايضا أيضاً ثم أو و يا').split(' '));
  function tokens(text) {
    return [...new Set(norm(text).split(/[^a-z0-9\u0600-\u06ff_+#.]+/i)
      .map((w) => w.replace(/^ال/, '').replace(/[.]+$/, ''))
      .filter((w) => w.length > 2 && !STOP.has(w)))];
  }

  function classify(text, agentId) {
    const s = norm(text);
    if (!s) return 'general';
    if (/^(هلا|اهلا|سلام|صباح الخير|مساء الخير|hi|hello|hey|bonjour|hola)[!. ]*$/.test(s)) return 'greeting';
    if (/(اكتب قصه|اكتب شعر|قصيده|تخيل|write a story|write a poem|imagine)/.test(s)) return 'creative';
    if (agentId === 'code' || /```|\b(code|function|bug|error|python|javascript|typescript|java|c\+\+|sql|api|algorithm|debug|compile|runtime)\b|كود|برمج|داله|خطا برمجي|خوارزميه/.test(s)) return 'code';
    if (/(عاوز حل|عايز حل|حل المشكله|صلح|نضف|فضي|امسح|احذف|شغل|افتح|اعمل|ابني|انشئ|fix|clean|delete|open|run|build|create|make me)/.test(s)) return 'action';
    if (/[؟?]\s*$/.test(String(text || '')) || /(ما هو|ما هي|من هو|متى|اين|لماذا|كيف يعمل|اشرح|عرفني|what|who|when|where|why|how does|explain|latest|news|price|capital|history|احدث|اخبار|سعر|عاصمه|تاريخ)/.test(s)) return 'informational';
    return 'general';
  }

  /* Sources belong under informational replies (and factual code
     questions about APIs/versions/errors) — not greetings, creative
     writing, personal/action/device-local answers. */
  function needsSources(text, agentId) {
    const kind = classify(text, agentId);
    if (kind === 'informational') return true;
    if (kind === 'code') {
      return /(api|version|latest|documentation|docs|error|exception|deprecated|release|اصدار|احدث|توثيق|خطا)/i.test(String(text || ''));
    }
    if (kind === 'general') return String(text || '').trim().length >= 25;
    return false;
  }

  function overlap(question, reply) {
    const q = tokens(question);
    if (!q.length) return 1;
    const r = new Set(tokens(reply));
    const hit = q.filter((w) => r.has(w) || [...r].some((x) => x.includes(w) || w.includes(x)));
    return hit.length / q.length;
  }

  const SPECS_ONLY = /(نظام التشغيل|الجهاز:|المعالج:|الرام:|الديسك:|الجهاز شغال من|operating system|hostname|cpu:|ram:|disk:|uptime)/i;
  const SOLUTION_WORDS = /(حل|نضف|تنظيف|امسح|احذف|فضي|انقل|حرك|مهملات|مؤقته|تنزيلات|clean|delete|remove|move|recycle|temp|downloads|free up)/i;
  const REFUSAL = /(مش قادر|ما اقدرش|لا استطيع|ليس لدي القدره|i can't|i cannot|unable to)/i;

  function evaluate(question, reply, agentId) {
    const q = String(question || ''); const r = String(reply || '').trim();
    const kind = classify(q, agentId);
    if (!r) return { ok: false, score: 0, kind, reason: 'empty' };
    if (kind === 'greeting' || kind === 'creative') return { ok: true, score: 1, kind, reason: 'exempt' };
    const wantsSolution = /(عاوز حل|عايز حل|حل|solution|fix)/i.test(norm(q));
    const diskProblem = /(المساحه|الديسك|الهارد|disk|storage|space)/i.test(norm(q));
    if (diskProblem && wantsSolution && SPECS_ONLY.test(r) && !SOLUTION_WORDS.test(r)) {
      return { ok: false, score: 0, kind, reason: 'specs-instead-of-solution' };
    }
    if (kind === 'code' && !/```|function|def |class |const |let |var |import |#include|SELECT |console\.|print\(|return |=>|خطا|error|fix|حل|سبب/i.test(r)
        && /(اكتب|اعمل|write|create|code|كود|function|داله)/i.test(q)) {
      return { ok: false, score: 0.1, kind, reason: 'code-missing' };
    }
    if (REFUSAL.test(r) && kind !== 'general') {
      return { ok: false, score: 0.1, kind, reason: 'generic-refusal' };
    }
    if (kind === 'code' && /```/.test(r)) return { ok: true, score: 1, kind, reason: 'code-block' };
    const score = overlap(q, r);
    const qTokens = tokens(q).length;
    /* Short questions share few tokens legitimately; only flag clear
       topic drift on substantive questions with near-zero overlap. */
    if (qTokens >= 2 && score < 0.12 && r.length > 40) {
      return { ok: false, score, kind, reason: 'topic-drift' };
    }
    return { ok: true, score, kind, reason: 'relevant' };
  }

  function correctivePrompt(question, badReply, langName) {
    return `Your previous reply did not answer the user's actual request. Answer ONLY this request directly and relevantly, in ${langName}. ` +
      `If it asks for a solution, give concrete steps/actions, not device specs or a different topic. ` +
      `If it is informational, use the provided sources and cite them. If it is code, give working code/fix.\n\n` +
      `User request:\n${question}\n\nIrrelevant previous reply (do not repeat it):\n${String(badReply || '').slice(0, 1200)}`;
  }

  function instruction() {
    return 'RELEVANCE RULE (core): Answer the user\'s exact request/question directly. ' +
      'Never reply with unrelated specs, greetings, generic refusals, or a different topic. ' +
      'Solution requests get concrete actionable steps. Informational answers use sources when provided and say when unverified. ' +
      'Code requests get working code or the exact fix. If unsure, ask one short clarifying question instead of guessing off-topic.';
  }

  /* Extractive source fallback: if retry still drifts and sources
     exist, answer from source snippets rather than unrelated text. */
  function sourceFallback(question, sources, lang) {
    const usable = (sources || []).filter((s) => s && s.snippet);
    if (!usable.length) return null;
    const head = lang === 'ar' ? 'من المصادر الموثوقة:' : 'From trusted sources:';
    return head + '\n' + usable.slice(0, 3).map((s, i) => `[${i + 1}] ${s.snippet}`).join('\n');
  }

  return { classify, needsSources, evaluate, overlap, tokens, correctivePrompt, instruction, sourceFallback };
});
