'use strict';
/* Nemo v1.1.0 — voice/media honesty + verification. Voice gets a
   realtime-feel state flow (listen → transcribe → think → speak,
   with barge-in), generated image/video results are checked
   against the request before sending, and the free real-motion
   video ceiling is stated plainly: without a provider key Nemo
   makes an animated fallback, never fake "real" video. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoMediaVerify = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const VOICE_STATES = ['idle', 'listening', 'transcribing', 'thinking', 'speaking'];
  function voiceTransition(state, event) {
    const table = {
      idle: { start: 'listening' },
      listening: { stop: 'transcribing', cancel: 'idle', bargeIn: 'listening' },
      transcribing: { done: 'thinking', cancel: 'idle', fail: 'idle' },
      thinking: { reply: 'speaking', cancel: 'idle', fail: 'idle' },
      speaking: { done: 'idle', bargeIn: 'listening', cancel: 'idle' },
    };
    const next = table[state] && table[state][event];
    return next || state;
  }
  function voiceStatus(state, lang) {
    const ar = lang === 'ar';
    const map = {
      idle: ar ? 'جاهز' : 'Ready',
      listening: ar ? 'بسمعك… اتكلم' : 'Listening… speak now',
      transcribing: ar ? 'بحوّل كلامك لنص…' : 'Turning your voice into text…',
      thinking: ar ? 'بفكر في الرد…' : 'Thinking…',
      speaking: ar ? 'برد بصوت — قاطعني أي وقت' : 'Speaking — interrupt me anytime',
    };
    return map[state] || map.idle;
  }
  function verifyImage(result, request) {
    const issues = [];
    if (!result || !result.width || !result.height) issues.push('no-dimensions');
    else if (result.width < 256 || result.height < 256) issues.push('too-small');
    if (request && request.aspect) {
      const ratio = result && result.width && result.height ? result.width / result.height : 0;
      const want = { square: 1, wide: 16 / 9, tall: 9 / 16 }[request.aspect];
      if (want && Math.abs(ratio - want) / want > 0.25) issues.push('wrong-aspect');
    }
    if (result && result.blank) issues.push('blank');
    return { ok: issues.length === 0, issues,
      label: issues.length ? 'needs-retry' : 'verified' };
  }
  function verifyVideo(result, request) {
    const issues = [];
    const want = request && request.durationSec;
    if (!result || !result.durationSec) issues.push('no-duration');
    else if (want && Math.abs(result.durationSec - want) > Math.max(1.5, want * 0.2))
      issues.push('wrong-duration');
    if (result && result.hasMotion === false && result.kind === 'real-motion')
      issues.push('claimed-motion-but-static');
    return { ok: issues.length === 0, issues,
      honestKind: result && result.kind === 'real-motion' ? 'real-motion' : 'animated-fallback' };
  }
  function videoHonesty(hasProviderKey, lang) {
    const ar = lang === 'ar';
    if (hasProviderKey) return ar
      ? 'فيديو بحركة حقيقية عبر مفتاح المزود بتاعك (Veo/Gemini)، ومدته هتتأكد قبل الإرسال.'
      : 'Real-motion video via your provider key (Veo/Gemini); duration is verified before sending.';
    return ar
      ? 'من غير مفتاح مزود، مفيش فيديو مجاني بحركة حقيقية — هعمل فيديو متحرك (صور/زوم) بالمدة المطلوبة بالظبط وأقولك إنه كده، مش هسميه حركة حقيقية.'
      : 'Without a provider key there is no free real-motion video — I will make an animated video (images/zoom) at exactly the requested duration and label it as such, never as real motion.';
  }
  return { VOICE_STATES, voiceTransition, voiceStatus,
    verifyImage, verifyVideo, videoHonesty };
});
