'use strict';
/* First-run onboarding (v1.1.1, Ahmed idea): friendly, optional,
   skippable, never blocks. Asks the user to introduce themselves:
   name, language, interests/work, brains setup, mic permission,
   privacy note. Saved to local memory only; editable later in
   Settings → Data (memories list). Shown once per device. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoOnboarding = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const KEY = 'nemo_onboarded_v1';
  const TEXT = {
    ar: {
      title: 'أهلاً بيك في Nemo AI',
      intro: 'عرّفني بنفسك عشان أساعدك أحسن. كل ده اختياري، وتقدر تتخطاه وتعدّله بعدين.',
      name: 'اسمك إيه؟', namePh: 'مثال: أحمد',
      language: 'لغة البرنامج',
      interests: 'بتشتغل إيه أو مهتم بإيه؟', interestsPh: 'مثال: طالب هندسة ذكاء اصطناعي، مهتم بالبرمجة',
      brains: 'إعداد العقول', brainsHint: 'ضيف عقل سحابي مجاني بمفتاحك، أو شغّل Ollama محلي للأوفلاين.',
      brainsBtn: 'افتح إعدادات العقول',
      mic: 'المايك', micHint: 'اسمح بالمايك عشان تتكلم بدل ما تكتب، بأي لغة.',
      micBtn: 'اسمح بالمايك', micOk: 'المايك جاهز', micNo: 'ما اتسمحش بالمايك — تقدر تفعّله بعدين',
      privacy: 'خصوصيتك: ذاكرتك ومحادثاتك ومفاتيحك على جهازك انت بس، ومش بتتشارك مع حد.',
      save: 'احفظ وابدأ', skip: 'تخطي دلوقتي',
      savedName: 'اسم المستخدم: ', savedInterests: 'شغل/اهتمامات المستخدم: ',
    },
    en: {
      title: 'Welcome to Nemo AI',
      intro: 'Introduce yourself so I can help you better. Everything is optional — skip now, edit later.',
      name: 'What is your name?', namePh: 'e.g. Ahmed',
      language: 'App language',
      interests: 'What do you do or care about?', interestsPh: 'e.g. AI engineering student, into programming',
      brains: 'Brain setup', brainsHint: 'Add a free cloud brain with your own key, or run local Ollama for offline.',
      brainsBtn: 'Open brain settings',
      mic: 'Microphone', micHint: 'Allow the mic to talk instead of type, in any language.',
      micBtn: 'Allow microphone', micOk: 'Microphone ready', micNo: 'Mic not allowed — you can enable it later',
      privacy: 'Privacy: your memory, chats and keys stay on your own device only.',
      save: 'Save and start', skip: 'Skip for now',
      savedName: 'User name: ', savedInterests: 'User work/interests: ',
    },
  };
  function shouldShow(storage) {
    try { return !storage.getItem(KEY); } catch (_) { return false; }
  }
  function markDone(storage) {
    try { storage.setItem(KEY, new Date().toISOString()); } catch (_) {}
  }
  function memoryTexts(lang, { name, interests } = {}) {
    const L = TEXT[lang === 'ar' ? 'ar' : 'en'];
    const out = [];
    if (name && String(name).trim()) out.push(L.savedName + String(name).trim());
    if (interests && String(interests).trim()) {
      out.push(L.savedInterests + String(interests).trim());
    }
    return out;
  }
  return { KEY, TEXT, shouldShow, markDone, memoryTexts };
});
