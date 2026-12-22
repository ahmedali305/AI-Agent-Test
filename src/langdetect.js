'use strict';
/* Nemo AI reply-language detection (v0.5.1, Ahmed's rule):
   The language of every RESULT follows the language the user
   typed/spoke in — completely independent of the app UI language.
   Arabic in -> Arabic out even if the UI is English; French in ->
   French out even if the UI is Arabic.
   Detection: explicit "reply in X" override, then script, then
   stopwords/diacritics for Latin-script languages. Mixed
   Arabic+English tech talk counts as Arabic (Ahmed's everyday
   style). Short/ambiguous input returns null so the caller falls
   back to the user's LAST language — never to the UI language.
   Pure logic, unit-tested; browser (window.NemoLang) + Node. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoLang = api;
})(typeof window !== 'undefined' ? window : null, function () {

  const NAMES = {
    ar: 'Arabic', en: 'English', fr: 'French', es: 'Spanish', de: 'German',
    it: 'Italian', tr: 'Turkish', ru: 'Russian', ja: 'Japanese', zh: 'Chinese',
    ko: 'Korean', pt: 'Portuguese', nl: 'Dutch', id: 'Indonesian', ms: 'Malay',
    vi: 'Vietnamese', pl: 'Polish', sv: 'Swedish', da: 'Danish', no: 'Norwegian',
    fi: 'Finnish', cs: 'Czech', ro: 'Romanian', hu: 'Hungarian', uk: 'Ukrainian',
    bg: 'Bulgarian', sr: 'Serbian', el: 'Greek', he: 'Hebrew', fa: 'Persian',
    ur: 'Urdu', hi: 'Hindi', bn: 'Bengali', ta: 'Tamil', te: 'Telugu',
    th: 'Thai', hy: 'Armenian', ka: 'Georgian', am: 'Amharic', sw: 'Swahili',
  };
  const RTL = new Set(['ar', 'he', 'fa', 'ur']);
  function isRtl(lang) { return RTL.has(lang); }
  function dirFor(lang) { return isRtl(lang) ? 'rtl' : 'ltr'; }
  function nameFor(lang) { return NAMES[lang] || lang || 'the user\'s language'; }

  /* Explicit override: «رد بالإنجليزي», "reply in French",
     «réponds en arabe»... wins over the typed language. */
  const LANG_WORDS = [
    ['ar', /العربي|بالعربي|arabic|arabe|árabe|arabisch|arapça|арабск/i],
    ['en', /الإنجليزي|الانجليزي|بالإنجليزي|english|anglais|inglés|englisch|inglese|ingilizce|английск/i],
    ['fr', /الفرنساوي|الفرنسي|بالفرنسي|french|français|francés|französisch|francese|fransızca|французск/i],
    ['es', /الإسباني|الاسباني|spanish|espagnol|español|spanisch|spagnolo|ispanyolca|испанск/i],
    ['de', /الألماني|الالماني|german|allemand|alemán|deutsch|tedesco|almanca|немецк/i],
    ['it', /الإيطالي|الايطالي|italian|italien|italiano|italienisch|italyanca|итальянск/i],
    ['tr', /التركي|turkish|turc|turco|türkisch|türkçe|турецк/i],
    ['ru', /الروسي|russian|russe|ruso|russisch|russo|rusça|русск/i],
    ['ja', /الياباني|japanese|japonais|japonés|japanisch|giapponese|日本語/i],
    ['zh', /الصيني|chinese|chinois|chino|chinesisch|cinese|中文/i],
    ['ko', /الكوري|korean|coréen|coreano|koreanisch|한국어/i],
    ['pt', /البرتغالي|portuguese|portugais|portugués|português/i],
  ];
  function explicitReplyLanguage(text) {
    const s = String(text || '');
    const trigger = /(رد|جاوب|اكتب|كلمني|اتكلم|reply|answer|respond|write|speak|réponds|reponds|répondez|responde|contesta|antworte|schreib|rispondi|scrivi|cevapla|yaz|ответь|напиши)/i;
    if (!trigger.test(s)) return null;
    for (const [code, re] of LANG_WORDS) if (re.test(s)) return code;
    return null;
  }

  /* Stopwords per Latin-script language (function words only —
     content words like "code"/"image" are shared and useless). */
  const STOP = {
    en: 'the a an and or but if then else when what why how who where which is are was were be been do does did can could should would will shall may might i you he she it we they me him her us them my your his its our their this that these those with without for from to of in on at by about into over after before between please thanks thank hello hi yes no not very just also more most other some any all each',
    fr: 'le la les un une des et ou mais si alors quand quoi pourquoi comment qui où quel quelle est sont était étaient être je tu il elle nous vous ils elles me te se lui leur mon ma mes ton ta tes son sa ses notre votre ce cette ces avec sans pour de du au aux en dans sur chez par entre après avant très aussi plus merci bonjour oui non pas ne que',
    es: 'el la los las un una unos unas y o pero si entonces cuando qué por qué cómo quién dónde cuál es son era eran ser yo tú él ella nosotros vosotros ellos me te se le les mi mis tu tus su sus nuestro este esta estos estas con sin para de del al en sobre entre después antes muy también más gracias hola sí no gracias por favor',
    de: 'der die das ein eine einen einem einer und oder aber wenn dann wann was warum wie wer wo welche ist sind war waren sein ich du er sie es wir ihr sie mich dich sich uns euch mein meine dein deine sein seine unser euer dieser diese dieses mit ohne für von zu aus in im am an auf bei nach vor zwischen sehr auch mehr danke hallo ja nein nicht bitte',
    it: 'il lo la i gli le un uno una e o ma se allora quando cosa perché come chi dove quale è sono era erano essere io tu lui lei noi voi loro mi ti si ci vi mio mia tuo tua suo sua nostro questo questa questi queste con senza per di del della al alla in su tra dopo prima molto anche più grazie ciao sì no non prego',
    tr: 'bir ve veya ama eğer o zaman ne neden nasıl kim nerede hangi ben sen o biz siz onlar bana sana ona bize size onlara benim senin onun bizim sizin bu şu bunlar ile için gibi çok daha en teşekkür merhaba evet hayır değil lütfen nasılsın',
    pt: 'o a os as um uma uns umas e ou mas se então quando o que por que como quem onde qual é são era eram ser eu você ele ela nós vocês eles me te se lhe meu minha seu sua nosso este esta estes estas com sem para de do da ao à em no na sobre entre depois antes muito também mais obrigado olá sim não por favor',
    nl: 'de het een en of maar als dan wanneer wat waarom hoe wie waar welke is zijn was waren ik jij hij zij wij jullie zij mij jou hem haar ons hun mijn jouw zijn haar dit deze dat die met zonder voor van tot in op aan bij na voor tussen zeer ook meer dank hallo ja nee niet alsjeblieft',
    id: 'yang dan atau tetapi jika maka kapan apa mengapa bagaimana siapa di mana mana adalah saya kamu dia kami kita mereka ini itu dengan tanpa untuk dari ke di pada tentang setelah sebelum sangat juga lebih terima kasih halo ya tidak tolong',
    vi: 'và hoặc nhưng nếu thì khi nào gì tại sao thế nào ai ở đâu cái là tôi bạn anh chị chúng ta họ này đó với không có cho từ đến trong trên về sau trước rất cũng hơn cảm ơn xin chào vâng không làm ơn',
    pl: 'i lub ale jeśli wtedy kiedy co dlaczego jak kto gdzie który jest są był byli ja ty on ona my wy oni mnie cię go ją nas was ich mój twój jego jej nasz ten ta to te z bez dla od do w na o po przed bardzo też więcej dziękuję cześć tak nie proszę',
    sv: 'och eller men om då när vad varför hur vem var vilken är var jag du han hon vi ni de mig dig honom henne oss er dem min din hans hennes vår denna detta dessa med utan för från till i på om efter före mycket också mer tack hej ja nej inte snälla',
    da: 'og eller men hvis så hvornår hvad hvorfor hvordan hvem hvor hvilken er var jeg du han hun vi I de mig dig ham hende os jer dem min din hans hendes vores denne dette disse med uden for fra til i på om efter før meget også mere tak hej ja nej ikke venligst',
    no: 'og eller men hvis så når hva hvorfor hvordan hvem hvor hvilken er var jeg du han hun vi dere de meg deg ham henne oss dere dem min din hans hennes vår denne dette disse med uten for fra til i på om etter før mye også mer takk hei ja nei ikke vennligst',
    fi: 'ja tai mutta jos sitten milloin mitä miksi miten kuka missä mikä on oli olen olet hän me te he minä sinä minun sinun hänen meidän tämä nämä kanssa ilman varten mistä mihin missä jälkeen ennen hyvin myös enemmän kiitos hei kyllä ei ole hyvä',
    cs: 'a nebo ale pokud pak kdy co proč jak kdo kde který je jsou byl byli já ty on ona my vy oni mě tě ho ji nás vás je můj tvůj jeho její náš tento tato toto tyto s bez pro od do v na o po před velmi také více děkuji ahoj ano ne prosím',
    ro: 'și sau dar dacă atunci când ce de ce cum cine unde care este sunt era erau eu tu el ea noi voi ei ele mine tine lui ei nostru acest aceasta acești aceste cu fără pentru de la în pe despre după înainte foarte de asemenea mai mulțumesc salut da nu vă rog',
    sw: 'na au lakini kama basi lini nini kwa nini vipi nani wapi ambayo ni ilikuwa mimi wewe yeye sisi ninyi wao yangu yako yake yetu hii hiyo hizi na bila kwa kutoka hadi katika juu kuhusu baada kabla sana pia zaidi asante habari ndiyo hapana tafadhali',
  };
  const STOP_SETS = {};
  for (const [code, words] of Object.entries(STOP)) {
    STOP_SETS[code] = new Set(words.split(/\s+/));
  }
  /* Diacritic hints (small bonus, stopwords decide). */
  const DIACRITICS = [
    ['es', /[ñ¡¿]/g, 3], ['pt', /[ãõ]/g, 3], ['de', /ß/g, 3],
    ['tr', /[ğışİ]/g, 2], ['fr', /[àâçèêëîïôùûÿœ]/g, 1],
    ['de', /[äöü]/g, 1], ['vi', /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/g, 2],
    ['pl', /[ąćęłńśźż]/g, 2], ['cs', /[čďěňřšťůž]/g, 2],
    ['ro', /[ăâîșț]/g, 2], ['sv', /[å]/g, 2],
  ];

  function clean(text) {
    return String(text || '')
      .replace(/```[\s\S]*?```/g, ' ')          // code blocks carry no spoken language
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/`[^`]*`/g, ' ');
  }
  function count(re, s) { const m = s.match(re); return m ? m.length : 0; }

  /* detect(text) -> { lang, confidence: 'high'|'low' } | null.
     null = too short/ambiguous; caller uses the last user language. */
  function detect(text) {
    const raw = clean(text).trim();
    if (!raw) return null;
    const explicit = explicitReplyLanguage(raw);
    if (explicit) return { lang: explicit, confidence: 'high', explicit: true };

    const arabic = count(/[\u0600-\u06FF\u0750-\u077F]/g, raw);
    const latin = count(/[A-Za-zÀ-ÖØ-öø-ÿĀ-ſƀ-ɏ]/g, raw);
    const cyrillic = count(/[\u0400-\u04FF]/g, raw);
    const hebrew = count(/[\u0590-\u05FF]/g, raw);
    const greek = count(/[\u0370-\u03FF]/g, raw);
    const armenian = count(/[\u0530-\u058F]/g, raw);
    const georgian = count(/[\u10A0-\u10FF]/g, raw);
    const devanagari = count(/[\u0900-\u097F]/g, raw);
    const bengali = count(/[\u0980-\u09FF]/g, raw);
    const tamil = count(/[\u0B80-\u0BFF]/g, raw);
    const telugu = count(/[\u0C00-\u0C7F]/g, raw);
    const thai = count(/[\u0E00-\u0E7F]/g, raw);
    const amharic = count(/[\u1200-\u137F]/g, raw);
    const hangul = count(/[\uAC00-\uD7AF\u1100-\u11FF]/g, raw);
    const kana = count(/[\u3040-\u30FF]/g, raw);
    const han = count(/[\u4E00-\u9FFF]/g, raw);

    /* Arabic (incl. Persian/Urdu script): distinguish fa/ur by
       their extra letters + common words; otherwise Arabic.
       Mixed Arabic+English tech -> Arabic when Arabic is a real
       part of the sentence, not one quoted word. */
    if (arabic >= 3) {
      const share = arabic / Math.max(1, arabic + latin);
      const arabicWords = (raw.match(/[\u0600-\u06FF]+/g) || []).length;
      if (share >= 0.22 || arabicWords >= 3 || latin === 0) {
        if (/[پچگژ]/.test(raw) && /(می|نمی|است|را|که|من|تو|این|آن)/.test(raw)) {
          return { lang: 'fa', confidence: 'high' };
        }
        if (/[ٹڈڑےھ]/.test(raw) && /(ہے|میں|کا|کی|اور|آپ)/.test(raw)) {
          return { lang: 'ur', confidence: 'high' };
        }
        return { lang: 'ar', confidence: share >= 0.5 ? 'high' : 'low' };
      }
    }
    if (hangul >= 2) return { lang: 'ko', confidence: 'high' };
    if (kana >= 2) return { lang: 'ja', confidence: 'high' };
    if (han >= 2) return { lang: 'zh', confidence: 'high' };
    if (hebrew >= 3) return { lang: 'he', confidence: 'high' };
    if (greek >= 3) return { lang: 'el', confidence: 'high' };
    if (armenian >= 3) return { lang: 'hy', confidence: 'high' };
    if (georgian >= 3) return { lang: 'ka', confidence: 'high' };
    if (devanagari >= 3) return { lang: 'hi', confidence: 'high' };
    if (bengali >= 3) return { lang: 'bn', confidence: 'high' };
    if (tamil >= 3) return { lang: 'ta', confidence: 'high' };
    if (telugu >= 3) return { lang: 'te', confidence: 'high' };
    if (thai >= 3) return { lang: 'th', confidence: 'high' };
    if (amharic >= 3) return { lang: 'am', confidence: 'high' };
    if (cyrillic >= 3) {
      if (/[іїєґ]/i.test(raw)) return { lang: 'uk', confidence: 'high' };
      if (count(/ъ/g, raw.toLowerCase()) >= 2 && !/[ыэ]/.test(raw)) return { lang: 'bg', confidence: 'low' };
      if (/[ђћџ]/.test(raw)) return { lang: 'sr', confidence: 'high' };
      return { lang: 'ru', confidence: 'high' };
    }

    /* Latin-script: stopword scoring. */
    const words = raw.toLowerCase().match(/[\p{L}][\p{L}'’-]*/gu) || [];
    if (!words.length) return null;
    const scores = {};
    for (const w of words) {
      const bare = w.replace(/['’-]/g, '');
      for (const [code, set] of Object.entries(STOP_SETS)) {
        if (set.has(w) || set.has(bare)) scores[code] = (scores[code] || 0) + 1;
      }
    }
    for (const [code, re, bonus] of DIACRITICS) {
      const n = count(re, raw.toLowerCase());
      if (n) scores[code] = (scores[code] || 0) + Math.min(3, n) * bonus * 0.5;
    }
    /* Greeting anchors for very short messages. */
    const joined = ' ' + words.join(' ') + ' ';
    const anchors = [
      ['fr', / (bonjour|salut|merci) /], ['es', / (hola|gracias) /],
      ['de', / (hallo|danke) /], ['it', / (ciao|grazie) /],
      ['tr', / (merhaba|teşekkürler|selam) /], ['pt', / (olá|obrigado|obrigada) /],
      ['en', / (hello|hi|hey|thanks|thank) /],
    ];
    for (const [code, re] of anchors) if (re.test(joined)) scores[code] = (scores[code] || 0) + 2;
    /* Short English imperatives (Ahmed live: «create dog cat» got a
       Spanish clarification). A leading English command verb is
       English even with zero stopwords. */
    if (/^(create|make|draw|show|generate|paint|design|render|write|explain|tell|give|find|describe|translate|summarize|fix|build|add|remove|change|turn|convert)\b/.test(joined.trim())) {
      scores.en = (scores.en || 0) + 3;
    }

    const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
    if (!ranked.length) {
      /* Pure tech/code-ish Latin with no function words: ambiguous
         unless it is a longer English-looking sentence. */
      return null;
    }
    const [best, bestScore] = ranked[0];
    const second = ranked[1] ? ranked[1][1] : 0;
    if (bestScore >= 2 && bestScore > second) {
      return { lang: best, confidence: bestScore >= 3 ? 'high' : 'low' };
    }
    if (bestScore >= 1 && second === 0 && words.length <= 4) {
      return { lang: best, confidence: 'low' };
    }
    if (bestScore > second * 1.5 && bestScore >= 2) {
      return { lang: best, confidence: 'low' };
    }
    return null;
  }

  /* resolve(text, lastLang): detected language, else the user's
     last language, else Arabic (Ahmed's default) — NEVER the UI
     language. Returns { lang, source }. */
  function resolve(text, lastLang) {
    const d = detect(text);
    if (d) return { lang: d.lang, source: d.explicit ? 'explicit' : 'detected', confidence: d.confidence };
    if (lastLang && NAMES[lastLang]) return { lang: lastLang, source: 'last', confidence: 'low' };
    return { lang: 'ar', source: 'default', confidence: 'low' };
  }

  /* Strong system-prompt instruction pinned to the detected
     language — the brain must not drift to the UI language or to
     the language of sources/history. */
  function instructionFor(lang) {
    const name = nameFor(lang);
    return `REPLY LANGUAGE (strict, overrides everything else): The user wrote in ${name}. `
      + `Reply ONLY in ${name} — every sentence, heading, list item, explanation, error note, `
      + `and code comment must be in ${name}, even if the app interface, the conversation `
      + `history, or the sources are in another language. Technical terms and proper nouns `
      + `may stay as whole words. If the user mixed ${name} with English technical terms, `
      + `keep answering in ${name}. Never switch languages unless the user explicitly asks.`;
  }

  return { detect, resolve, explicitReplyLanguage, instructionFor, nameFor, isRtl, dirFor, NAMES };
});
