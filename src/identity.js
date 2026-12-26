'use strict';
/* Nemo AI identity + anti-garble guard (v0.4.7).
   Live bug: Ahmed asked «نيمو عرفني بنفسك» and the small local
   brain (Ollama qwen2.5:3b) answered calling itself «نيو AI» (Neo),
   with garbled Arabic, a broken Latin fragment ('cheduled'), and
   capabilities it does not have (executing commands, browsing
   files, scheduling). Defenses, in order:
   1. Identity questions are answered deterministically here, in the
      user's language, WITHOUT calling any brain — a weak local
      model cannot garble what it never writes.
   2. A stronger system prompt (buildSystemPrompt) pins the name,
      the honest capability list, and clean same-language replies.
   3. detectGarble + guardReply: a conservative heuristic check on
      every brain reply, with ONE silent corrective retry.
   Pure logic, unit-tested; works in browser (window.NemoIdentity)
   and Node (module.exports). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NemoIdentity = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  /* ---------- canned identity intros (honest, warm, concise) ---- */
  const INTROS = {
    ar: 'أنا نيمو (Nemo AI)، مساعدك الشخصي اللي عايش على جهازك. بشتغل أونلاين وأوفلاين: بعقل سحابي لو ضفت مفتاحك، أو بعقل محلي على جهازك من غير إنترنت. أقدر أساعدك في الأسئلة والشرح والبرمجة، وأقولك حالة جهازك، وتكلمني بالمايك بأي لغة، ومحادثاتك وذاكرتك الشخصية محفوظة على جهازك بس. وبتحقق من إجاباتي المعلوماتية من مصادر موثوقة وأوريك المصادر تحت الرد. وبصراحة: لسه ما بنفذش أوامر على الجهاز ولا أتصفح ملفاتك بنفسي، دي خطوات جاية. اسألني أي حاجة ونجرب!',
    en: "I'm Nemo (Nemo AI), your personal assistant living on your own device. I work online and offline: with a cloud brain if you add your key, or a local brain on your device with no internet. I can help with questions, explanations, and programming, tell you your device status, and you can talk to me by microphone in any language. Your chats and personal memory stay saved on your device only. I verify my factual answers against trusted sources and show you the sources under the reply. Honestly: I can't run commands on your device or browse your files myself yet — those are coming steps. Ask me anything and let's try!",
    fr: "Je suis Nemo (Nemo AI), ton assistant personnel qui vit sur ton appareil. Je fonctionne en ligne et hors ligne : avec un cerveau cloud si tu ajoutes ta clé, ou un cerveau local sur ton appareil sans internet. Je peux t'aider pour les questions, les explications et la programmation, te donner l'état de ton appareil, et tu peux me parler au micro dans n'importe quelle langue. Tes conversations et ta mémoire personnelle restent enregistrées sur ton appareil uniquement. Je vérifie mes réponses factuelles auprès de sources fiables et je te montre les sources sous la réponse. Honnêtement : je ne peux pas encore exécuter de commandes sur ton appareil ni parcourir tes fichiers moi-même, ce sont des étapes à venir. Pose-moi une question et essayons !",
    es: 'Soy Nemo (Nemo AI), tu asistente personal que vive en tu propio dispositivo. Trabajo en línea y sin conexión: con un cerebro en la nube si añades tu clave, o un cerebro local en tu dispositivo sin internet. Puedo ayudarte con preguntas, explicaciones y programación, decirte el estado de tu dispositivo, y puedes hablarme por micrófono en cualquier idioma. Tus conversaciones y tu memoria personal se guardan solo en tu dispositivo. Verifico mis respuestas factuales en fuentes fiables y te muestro las fuentes bajo la respuesta. Con honestidad: todavía no puedo ejecutar comandos en tu dispositivo ni explorar tus archivos por mí mismo; son pasos que vienen. ¡Pregúntame lo que sea y probemos!',
    de: 'Ich bin Nemo (Nemo AI), dein persönlicher Assistent, der auf deinem eigenen Gerät lebt. Ich arbeite online und offline: mit einem Cloud-Gehirn, wenn du deinen Schlüssel hinzufügst, oder einem lokalen Gehirn auf deinem Gerät ganz ohne Internet. Ich kann dir bei Fragen, Erklärungen und Programmierung helfen, dir den Status deines Geräts sagen, und du kannst per Mikrofon in jeder Sprache mit mir sprechen. Deine Chats und dein persönliches Gedächtnis bleiben nur auf deinem Gerät gespeichert. Ich prüfe meine faktischen Antworten anhand vertrauenswürdiger Quellen und zeige dir die Quellen unter der Antwort. Ehrlich gesagt: Ich kann noch keine Befehle auf deinem Gerät ausführen oder deine Dateien selbst durchsuchen — das sind kommende Schritte. Frag mich irgendetwas und probieren wir es aus!',
    it: "Sono Nemo (Nemo AI), il tuo assistente personale che vive sul tuo dispositivo. Funziono online e offline: con un cervello cloud se aggiungi la tua chiave, o un cervello locale senza internet. Posso aiutarti con domande, spiegazioni e programmazione, dirti lo stato del dispositivo, e puoi parlarmi al microfono in qualsiasi lingua. Le tue chat e la tua memoria personale restano solo sul tuo dispositivo. Onestamente: non posso ancora eseguire comandi né esplorare i tuoi file da solo. Chiedimi qualsiasi cosa!",
    tr: "Ben Nemo (Nemo AI), kendi cihazında yaşayan kişisel asistanın. Çevrimiçi ve çevrimdışı çalışırım: anahtarını eklersen bulut beyniyle, ya da internetsiz yerel beyinle. Sorularda, açıklamalarda ve programlamada yardım edebilir, cihaz durumunu söyleyebilirim; mikrofonla her dilde konuşabilirsin. Sohbetlerin ve kişisel hafızan yalnızca cihazında kalır. Dürüst olmak gerekirse: henüz cihazında komut çalıştıramam ya da dosyalarını kendim gezemem. Bana her şeyi sor!",
    ru: "Я Nemo (Nemo AI), твой личный помощник, который живёт на твоём устройстве. Работаю онлайн и офлайн: с облачным мозгом, если добавишь свой ключ, или с локальным мозгом без интернета. Могу помочь с вопросами, объяснениями и программированием, рассказать о состоянии устройства, а говорить со мной можно голосом на любом языке. Твои чаты и личная память хранятся только на твоём устройстве. Честно: я пока не могу выполнять команды на устройстве или сам просматривать твои файлы. Спрашивай что угодно!",
    ja: "私はNemo（Nemo AI）、あなたのデバイスに住むパーソナルアシスタントです。オンラインでもオフラインでも動きます。キーを追加すればクラウドブレイン、なければインターネット不要のローカルブレインで働きます。質問、説明、プログラミングを手伝い、デバイスの状態をお知らせでき、マイクでどの言語でも話せます。チャットと個人メモリはあなたのデバイスだけに保存されます。正直に言うと、まだデバイスでコマンドを実行したり、ファイルを自分で閲覧したりはできません。何でも聞いてください！",
    zh: "我是 Nemo（Nemo AI），住在你设备上的个人助手。我可以在线也可以离线工作：添加你的密钥就能用云端大脑，没有网络也能用本地大脑。我可以帮你回答问题、讲解和编程，告诉你设备状态，你还可以用麦克风用任何语言跟我说话。你的聊天和个人记忆只保存在你的设备上。老实说：我还不能在你的设备上执行命令，也不能自己浏览你的文件。随便问我吧！",
    ko: "저는 Nemo(Nemo AI), 당신의 기기에 사는 개인 비서예요. 온라인과 오프라인 모두 작동해요. 키를 추가하면 클라우드 브레인으로, 인터넷이 없어도 로컬 브레인으로 일해요. 질문, 설명, 프로그래밍을 돕고 기기 상태를 알려줄 수 있으며, 마이크로 어떤 언어로든 말할 수 있어요. 채팅과 개인 메모리는 당신의 기기에만 저장돼요. 솔직히 아직 기기에서 명령을 실행하거나 파일을 직접 탐색할 수는 없어요. 무엇이든 물어보세요!",
  };

  /* Normalize for matching: lowercase, strip Arabic diacritics and
     tatweel, unify alef forms, drop punctuation. */
  function normalize(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[ً-ٰٟ]/g, '')
      .replace(/ـ/g, '')
      .replace(/[إأآ]/g, 'ا')
      .replace(/[؟?!¿¡.,،؛:;'"«»()[\]{}]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* Identity patterns per language. Deliberately narrow: only when
     the user asks about Nemo itself. «عرفني على الذكاء الاصطناعي»
     (introduce me TO a topic) and 'who is <someone else>' must not
     match — those go to the brain as normal questions. */
  const IDENTITY_PATTERNS = {
    ar: [
      /(^|\s)(يا\s+)?نيمو\s+عرفني\s+(بنفسك|على نفسك|عن نفسك)(\s|$)/,
      /(^|\s)عرفني\s+(بنفسك|على نفسك|عن نفسك)(\s|$)/,
      /(^|\s)عرف\s+نفسك(\s|$)/,
      /(^|\s)(كلمني|احكيلي|احكي لي|حدثني)\s+عن\s+نفسك(\s|$)/,
      /(^|\s)(انت|إنت|انتا)\s+مين(\s|$)/,
      /(^|\s)مين\s+(انت|إنت)(\s|$)/,
      /(^|\s)من\s+(انت|أنت)(\s|$)/,
      /(^|\s)اسمك\s+(ايه|شنو)(\s|$)/,
      /(^|\s)ايه\s+اسمك(\s|$)/,
      /(^|\s)ما\s+اسمك(\s|$)/,
      /^اسمك$/,
      /(^|\s)(قولي|قول)\s+اسمك(\s|$)/,
      /(^|\s)(انت|إنت)\s+(ايه|إيه)\s+(بالظبط|بالضبط|اصلا|أصلا)?(\s|$)/,
    ],
    en: [
      /\bwho are you\b/,
      /\bintroduce yourself\b/,
      /\bwhat(?: s| is|s) your name\b/, // normalize() turns ' into a space
      /\btell me about yourself\b/,
      /\bwhat are you exactly\b/,
      /^(hey |hi )?(nemo[ ,]+)?who is nemo$/,
      /\bpresent yourself\b/,
    ],
    fr: [
      /\bqui es[- ]tu\b/,
      /\bprésente[- ]toi\b/,
      /\bcomment tu t appelles\b/, // normalize() turns ' into a space
      /\bquel est ton nom\b/,
      /\bparle[- ]moi de toi\b/,
    ],
    es: [
      /\bquién eres\b/,
      /\bpreséntate\b/,
      /\bcómo te llamas\b/,
      /\bcuál es tu nombre\b/,
      /\bháblame de ti\b/,
    ],
    de: [
      /\bwer bist du\b/,
      /\bstell dich vor\b/,
      /\bwie heißt du\b/,
      /\bwie ist dein name\b/,
      /\berzähl(?:e)? (?:mir )?(?:etwas )?von dir\b/,
    ],
    it: [/\bchi sei\b/, /\bpresentati\b/, /\bcome ti chiami\b/, /\bparlami di te\b/],
    tr: [/\bsen kimsin\b/, /\bkendini tanıt\b/, /\badın ne\b/, /\bkendinden bahset\b/],
    ru: [/кто ты/, /представься/, /как тебя зовут/, /расскажи о себе/],
    ja: [/あなたは誰/, /自己紹介/, /名前は何/, /君は誰/],
    zh: [/你是谁/, /介绍一下你自己/, /你叫什么名字/, /自我介绍/],
    ko: [/너는 누구/, /자기소개/, /이름이 뭐/, /당신은 누구/],
  };

  /* Capability questions get the same canned honest intro, but ONLY
     as short/pure asks (anchored to the whole message). A longer
     request that merely contains a capability phrase — «تقدر تعمل
     ايه في الكود ده عشان تصلحه بسرعة» — is a real task for the
     brain and must never be hijacked by the canned intro. */
  const CAPABILITY_PATTERNS = {
    ar: [
      /^(يا\s+نيمو\s+)?(تقدر|بتقدر|ممكن)\s+تعمل\s+(ايه|إيه)(\s+لو\s+سمحت)?$/,
      /^(يا\s+نيمو\s+)?ايه\s+اللي\s+تقدر\s+تعمله$/,
      /^(يا\s+نيمو\s+)?(قدراتك|مميزاتك|امكانياتك|إمكانياتك)(\s+(ايه|إيه))?$/,
      /^(يا\s+نيمو\s+)?بتساعد\s+في\s+(ايه|إيه)$/,
      /^(يا\s+نيمو\s+)?بتعمل\s+(ايه|إيه)$/,
      /^(يا\s+نيمو\s+)?ايه\s+فايدتك$/,
    ],
    en: [
      /^(hey\s+|hi\s+)?(nemo\s+)?what can you do( for me)?$/,
      /^(hey\s+|hi\s+)?(nemo\s+)?what do you do$/,
      /^(what are\s+)?your (capabilities|features)$/,
    ],
    fr: [
      /^que peux[- ]tu faire$/,
      /^quelles sont tes (capacités|fonctionnalités)$/,
    ],
    es: [
      /^qué puedes hacer$/,
      /^cuáles son tus (capacidades|funciones)$/,
    ],
    de: [
      /^was kannst du( tun| machen)?$/,
      /^(was sind\s+)?deine (fähigkeiten|funktionen)$/,
    ],
    it: [/^cosa sai fare$/, /^cosa puoi fare$/],
    tr: [/^neler yapabilirsin$/, /^ne yapabilirsin$/],
    ru: [/^что ты умеешь$/, /^что ты можешь$/],
    ja: [/何ができますか/, /何ができる/],
    zh: [/^你能做什么$/, /^你会什么$/],
    ko: [/무엇을 할 수 있/, /뭘 할 수 있/],
  };

  /* Explicit non-identity guards, checked first: asking to be
     introduced TO something/someone else, or about a third person. */
  const NOT_IDENTITY = [
    /عرفني\s+على\s+(?!نفسك)/,          // عرفني على الذكاء الاصطناعي
    /عرفني\s+ب(?!نفسك)/,               // عرفني بالبرمجة
    /مين\s+(هو|هي|ده|دي)\s/,           // مين هو أحمد
    /\bintroduce me to\b/,
    /\bwho is (?!nemo\b|you\b)/,        // who is Elon Musk
    /\bqui est (?!nemo\b)/,
    /\bquién es (?!nemo\b)/,
    /\bwer ist (?!nemo\b)/,
    /اكتب\s+اسمك/,                      // اكتب اسمك هنا (a form instruction)
    /\bwho are you (talking|speaking|referring|waiting|looking)\b/,
    /\bwhat can you do (about|with|to)\b/,
  ];

  /* Returns { lang, text } for identity questions, else null.
     Long messages are real requests with an identity phrase buried
     in them — leave those to the brain. */
  function identityReply(userText) {
    const raw = String(userText || '').trim();
    if (!raw || raw.length > 90 || raw.includes('```')) return null;
    const t = normalize(raw);
    if (NOT_IDENTITY.some((re) => re.test(t))) return null;
    for (const lang of Object.keys(IDENTITY_PATTERNS)) {
      if (IDENTITY_PATTERNS[lang].some((re) => re.test(t))) {
        return { lang, text: INTROS[lang] };
      }
    }
    for (const lang of Object.keys(CAPABILITY_PATTERNS)) {
      if (CAPABILITY_PATTERNS[lang].some((re) => re.test(t))) {
        return { lang, text: INTROS[lang] };
      }
    }
    return null;
  }

  /* ---------- system prompt (all brains, all agents) ------------- */
  const CORRECTIVE_ADDENDUM =
    'IMPORTANT CORRECTION: your previous reply was garbled (broken words, mixed-language fragments, or the wrong name). Rewrite the answer cleanly from scratch: only the user\'s language, complete well-formed sentences, no broken or half words, and your name is exactly Nemo AI (نيمو).';

  function buildSystemPrompt(opts) {
    const o = opts || {};
    const persona = o.persona || 'You are a helpful personal assistant.';
    const isCode = o.agentId === 'code';
    const parts = [
      persona,
      'IDENTITY: You are Nemo AI (in Arabic: نيمو), the user\'s personal AI agent living on their own device. Your name is exactly "Nemo AI" / "نيمو" — never "Neo", never "نيو", never any other name, in any language. If asked who you are, introduce yourself as Nemo AI.',
      'PRIVACY: You run for this one user on their device, online with a cloud brain or offline with a local brain. Their chats and personal memory stay on their device.',
      'REAL CAPABILITIES (only claim these): answering questions and explaining topics; programming help through the Code Agent; hearing the user by microphone in ~100 languages with automatic language detection; saved conversations; explicit personal memory the user asks you to save; a prompt library; verifying factual answers against trusted sources with shown sources (source search is always on, no toggle); reporting real device status; understanding images when a vision brain is connected (cloud or local); generating and editing images online with a vision self-check before sending; OCR, QR decoding, background removal, upscale, color palette extraction, chart analysis, text overlay, collage and social-media resizing of images; video: generating animated videos at a user-specified duration (true Veo generation with a Gemini key), searching web video with source, describing/summarizing/transcribing attached video with subtitles, and local video editing (trim, merge, speed, mute/replace audio, MP3 extraction, frames, GIF, captions, social resize, convert, compress); speaking replies aloud in the reply language (toggle in Settings, 🔊 button under replies); reading attached documents (PDF, Word, Excel, PowerPoint PPTX/PPT, CSV, TXT, OpenDocument, RTF, EPUB) offline and summarizing/answering about them; reminders/tasks in natural language with notifications and calendar .ics export; EXECUTING CODE: you CAN run JavaScript/Python in the built-in Terminal sandbox and real shells (PowerShell/CMD/Git Bash/WSL/Bash) in terminal tabs — when the user asks to run code («رن الكود», «شغل الكود», "run the code"), the app executes the last/provided code block and shows real output; NEVER refuse code execution claiming you cannot run code. You also have a real browser tab, file creation in any extension, simulations (Arduino/electrical/architecture), and helper expert agents.',
      'VIDEO: You CAN make videos (animated from generated images at the exact requested duration; Veo with a Gemini key) and edit attached video locally. NEVER refuse a video request claiming you are text-only. Free true text-to-video is not available — say so honestly when relevant. ' +
      'IMAGE GENERATION: You CAN generate and edit images (the app routes image requests to its image tools and verifies results before sending). NEVER refuse an image request claiming you are text-only or cannot create images. If an image request reaches you as text, describe what you would draw and tell the user to ask again with «ارسم لي صورة…» / "draw me an image…" so the image tool runs.',
      'HARD LIMITS — never claim otherwise: destructive shell commands need the user\'s approval first; you cannot send messages or emails as the user, and cannot access the user\'s accounts. Never invent a tool result — execution output comes from the Terminal only.',
      o.languageInstruction || 'LANGUAGE: Always reply in the same language and dialect the user wrote in (Egyptian Arabic for Egyptian Arabic, and likewise for English, French, Spanish, German, or any other), regardless of the app interface language. Write clean, complete sentences. Never mix in broken half-words or fragments from another language; technical terms (AI, Ollama, CPU) are fine as whole words.',
      isCode
        ? 'Keep the Code Agent formats above exactly; brevity and clean code over encyclopedia style.'
        : 'STYLE: For informational questions, answer like a scientific encyclopedia: structured, precise, with examples where useful. For conversation, be warm and natural, not a lecture.',
      'HONESTY: If a fact may be outdated or you are uncertain, say so instead of guessing.',
    ];
    if (o.corrective) parts.push(CORRECTIVE_ADDENDUM + (o.languageInstruction ? ' ' + o.languageInstruction : ''));
    return parts.join(' ') + (o.memoryContext || '') + (o.sourceContext || '');
  }

  /* ---------- garble detector (conservative) --------------------- */
  /* Latin words that legitimately appear inside Arabic replies:
     tech terms, product names, and common whole English words.
     Anything else lowercase and long inside Arabic-dominant text is
     suspicious — small models emit fragments like 'cheduled'. */
  const KNOWN_LATIN = new Set((
    // products / platforms / brands
    'ai nemo ollama groq gemini openrouter openai whisper cpu gpu ram pdf api url ' +
    'html css javascript typescript python java code agent agents offline online ' +
    'windows linux mac ios android github ffmpeg youtube google chatgpt qwen ' +
    'electron node npm json sql react angular vue docker git ssh vpn usb wifi ' +
    'kubernetes postgresql mysql mongodb redis firebase supabase vercel netlify ' +
    'tailwind bootstrap jquery webpack vite babel eslint prettier figma ' +
    'photoshop illustrator premiere blender unity unreal flutter kotlin swift ' +
    'rust golang php laravel django flask rails spring azure aws gcp xylophone ' +
    'bluetooth camera microphone keyboard mouse laptop computer phone tablet ' +
    'scheduled schedule meeting reminder task tasks file files folder download ' +
    'upload update install settings account password email message chat voice ' +
    'video audio image photo design logo poster marketing business science ' +
    'physics chemistry biology math history english arabic french spanish ' +
    'german hello thanks please welcome sorry yes okay error warning success ' +
    // frontend / programming (Ahmed's main use case — Egyptian Arabic
    // replies legitimately mix these whole English terms in)
    'server database function variable browser website framework derivative ' +
    'component responsive layout button header footer section element event ' +
    'click input output string number boolean array object class method loop ' +
    'condition return console terminal command program software hardware ' +
    'network internet storage processor screen application system data user ' +
    'admin page site link text language frontend backend fullstack developer ' +
    'programming algorithm variable variables constant scope closure callback ' +
    'promise async await fetch request response header headers cookie session ' +
    'token tokens model models prompt prompts memory cache query queries table ' +
    'column row record records field fields form forms modal dropdown menu ' +
    'sidebar navbar navigation breadcrumb pagination slider carousel gallery ' +
    'animation transition transform opacity shadow border radius margin ' +
    'padding flex grid block inline absolute relative fixed sticky hover ' +
    'focus active disabled checked selected placeholder label labels title ' +
    'content container wrapper card cards list lists item items icon icons ' +
    'font fonts color colors theme themes dark light mode modes style styles ' +
    'stylesheet script scripts module modules import export default const let ' +
    'var if else switch case break continue while foreach map filter reduce ' +
    'length index value values key keys property properties attribute ' +
    'attributes tag tags div span paragraph heading anchor href src alt ' +
    'viewport meta charset encoding unicode ascii binary decimal hexadecimal ' +
    'compiler interpreter runtime library libraries package packages ' +
    'dependency dependencies version versions release build deploy deployment ' +
    'hosting domain domains subdomain certificate security encryption ' +
    'authentication authorization login logout signup register profile ' +
    'dashboard panel panels widget widgets plugin plugins extension ' +
    'extensions template templates theme editor editors debugging debug ' +
    'testing test tests unit integration performance optimization speed ' +
    'loading loaded ready error errors bug bugs fix fixes feature features ' +
    'option options config configuration environment production development ' +
    'local remote cloud client clients service services platform platforms ' +
    'device devices mobile desktop tablet tablets smartphone smartphones ' +
    'battery batteries charging charger cable cables port ports adapter ' +
    'monitor monitors display displays resolution pixel pixels inch inches ' +
    'gigabyte megabyte kilobyte terabyte hertz gigahertz core cores thread ' +
    'threads process processes thread memory disk disks drive drives ssd hdd ' +
    'motherboard graphics graphic sound sounds speaker speakers headphone ' +
    'headphones printer printers scanner scanners router routers modem ' +
    'ethernet wireless signal signals connection connections connected ' +
    'disconnect disconnected reconnect network networks protocol protocols ' +
    'address addresses port ports firewall antivirus malware virus viruses ' +
    // science / study terms that appear in Arabic explanations
    'photosynthesis mitochondria derivative integral equation equations ' +
    'gravity velocity acceleration energy molecule molecules atom atoms cell ' +
    'cells protein proteins evolution climate temperature pressure volume ' +
    'mass weight force forces motion speed distance time times second ' +
    'seconds minute minutes hour hours day days week weeks month months ' +
    'year years calculus algebra geometry trigonometry logarithm exponent ' +
    'fraction fractions percentage percent ratio ratios angle angles triangle ' +
    'triangles circle circles square squares rectangle rectangles polygon ' +
    'polygons theorem theorems proof proofs hypothesis hypotheses experiment ' +
    'experiments observation observations conclusion conclusions result ' +
    'results analysis analyses theory theories concept concepts definition ' +
    'definitions example examples question questions answer answers problem ' +
    'problems solution solutions exercise exercises lesson lessons chapter ' +
    'chapters course courses lecture lectures student students teacher ' +
    'teachers school schools university universities college colleges ' +
    'research researches study studies book books article articles paper ' +
    'papers document documents presentation presentations slide slides ' +
    'project projects report reports summary summaries introduction ' +
    'conclusion conclusions reference references source sources citation ' +
    'citations bibliography appendix appendices index indexes glossary ' +
    // common whole English words in mixed Arabic replies
    'important different available possible necessary process processes ' +
    'support supports content contents version versions update updates ' +
    'option options result results project projects service services ' +
    'example examples problem problems solution solutions question ' +
    'questions answer answers information informations detail details ' +
    'general specific special normal regular simple complex easy difficult ' +
    'hard soft strong weak fast slow quick slowly carefully exactly ' +
    'actually really basically finally first second third next previous ' +
    'last new old good bad better best worse worst big small large ' +
    'little many much more most less least very too also only just ' +
    'even still already always never sometimes often usually today ' +
    'tomorrow yesterday morning evening night week weekend month year ' +
    'people person man woman child children family friend friends ' +
    'work works working job jobs business businesses company companies ' +
    'market markets price prices money cost costs free paid cheap ' +
    'expensive buy buys sell sells order orders delivery deliveries ' +
    'product products customer customers client clients store stores ' +
    'shop shops office offices home homes house houses room rooms ' +
    'kitchen bathroom bedroom living garden gardens street streets ' +
    'city cities country countries world worlds place places thing ' +
    'things way ways part parts point points case cases fact facts ' +
    'idea ideas reason reasons result results change changes difference ' +
    'differences level levels system systems program programs question ' +
    'questions government governments number numbers group groups ' +
    'area areas story stories fact facts month months lot lots right ' +
    'rights study studies book books eye eyes job jobs word words ' +
    'business businesses issue issues side sides kind kinds head heads ' +
    'house houses service services friend friends father fathers power ' +
    'powers hour hours game games line lines end ends member members ' +
    'law laws car cars city cities community communities name names ' +
    'team teams minute minutes idea ideas kid kids body bodies ' +
    'information informations back backs parent parents face faces ' +
    'others level levels office offices door doors health healths ' +
    'person persons art arts war wars history histories party parties ' +
    'result results change changes morning mornings reason reasons ' +
    'research researches girl girls boy boys moment moments air airs ' +
    'teacher teachers force forces education educations ' +
    // core dev vocabulary (round-2 reviewer probes: these are whole
    // legit terms in Egyptian tech Arabic, never garble evidence)
    'background backgrounds box boxes items item center centers ' +
    'state props flexbox middleware controller localstorage ' +
    'sessionstorage repository encryption hashing matrix semantic ' +
    'debugger breakpoint commit commits push pull merge merges branch ' +
    'branches clone checkout staging justify align alignment justify ' +
    'graphql websocket websockets typescript frontend backend rendering ' +
    'render renders rendered hydration bundler bundlers transpiler ' +
    'polyfill polyfills viewport breakpoints responsive accessibility ' +
    'aria semantic landmarks heading headings paragraph paragraphs ' +
    'anchor anchors button buttons input inputs textarea select option ' +
    'options checkbox radio toggle toggles tooltip tooltips popover ' +
    'accordion accordions tabs tabpanel dialog dialogs drawer drawers ' +
    'toast toasts banner banners hero heroes footer footers header ' +
    'headers sidebar sidebars navbar navbars breadcrumb breadcrumbs ' +
    'pagination paginations carousel carousels slider sliders gallery ' +
    'galleries thumbnail thumbnails avatar avatars badge badges chip ' +
    'chips tag tags label labels caption captions figure figures ' +
    'table tables row rows column columns cell cells grid grids flex ' +
    'flexbox container containers wrapper wrappers section sections ' +
    'article articles aside asides main mains nav navs form forms ' +
    'field fields fieldset legend legends validation validations ' +
    'sanitize sanitization escaping encoding decoding serialize ' +
    'deserialize parsing parser parsers lexer compiler compilers ' +
    'interpreter interpreters runtime runtimes garbage collector ' +
    'collectors stack stacks heap heaps queue queues linked tree trees ' +
    'graph graphs node nodes edge edges vertex vertices hash hashes ' +
    'hashtable hashtables dictionary dictionaries tuple tuples enum ' +
    'enums interface interfaces abstract abstracts virtual virtuals ' +
    'override overrides overload overloads generic generics template ' +
    'templates namespace namespaces module modules package packages ' +
    'library libraries framework frameworks sdk sdks api apis rest ' +
    'graphql grpc soap webhook webhooks endpoint endpoints route routes ' +
    'router routers routing middleware middlewares controller ' +
    'controllers service services repository repositories model models ' +
    'view views presenter presenters viewmodel viewmodels dto dtos ' +
    'entity entities migration migrations seeder seeders schema schemas ' +
    'index indexes indices constraint constraints foreign primary ' +
    'unique uniques nullable nullables transaction transactions ' +
    'deadlock deadlocks isolation isolations replication replications ' +
    'sharding shard shards cluster clusters node nodes replica replicas ' +
    'backup backups restore restores snapshot snapshots volume volumes ' +
    'container containers image images registry registries dockerfile ' +
    'compose kubernetes helm chart charts ingress ingresses service ' +
    'services deployment deployments pod pods namespace namespaces ' +
    'configmap configmaps secret secrets volume volumes persistent ' +
    'claims claim claims storageclass storageclasses ' +
    'authentication authorization oauth jwt session sessions cookie ' +
    'cookies token tokens refresh access bearer csrf xss cors ' +
    'encryption decryptions hashing salt salts bcrypt argon scrypt ' +
    'certificate certificates ssl tls https http2 websocket websockets ' +
    'polling longpolling sse streaming streams buffer buffers chunk ' +
    'chunks socket sockets tcp udp dns dhcp nat vpn vpns proxy proxies ' +
    'firewall firewalls loadbalancer loadbalancers cdn cdns cache ' +
    'caches caching invalidation invalidations ttl ttls redis memcached ' +
    'queue queues kafka rabbitmq pubsub publisher publishers subscriber ' +
    'subscribers topic topics partition partitions offset offsets ' +
    'consumer consumers producer producers broker brokers ' +
    'debugger debuggers breakpoint breakpoints watch watches callstack ' +
    'callstacks profiler profilers profiling benchmark benchmarks ' +
    'linter linters formatter formatters prettier eslint stylelint ' +
    'bundler bundlers webpack vite rollup parcel esbuild swc babel ' +
    'transpiler transpilers minifier minifiers uglify terser sourcemap ' +
    'sourcemaps treeshaking codesplitting lazy loading preload prefetch ' +
    'prefetching prerender prerendering ssr csr ssg isr hydration ' +
    'hydrations dehydration reconciler reconcilers virtualdom shadowdom ' +
    'component components props prop state states hook hooks usestate ' +
    'useeffect usememo usecallback usereducer usecontext useref ' +
    'customhooks context contexts provider providers consumer consumers ' +
    'reducer reducers action actions dispatch dispatches store stores ' +
    'selector selectors middleware middlewares thunk thunks saga sagas ' +
    'observable observables subject subjects behavior replay async ' +
    'await promise promises callback callbacks closure closures scope ' +
    'scopes hoisting hoistings temporal deadzone prototype prototypes ' +
    'inheritance inheritances polymorphism polymorphisms encapsulation ' +
    'encapsulations abstraction abstractions composition compositions ' +
    'aggregation aggregations association associations dependency ' +
    'dependencies injection injections singleton singletons factory ' +
    'factories builder builders observer observers strategy strategies ' +
    'adapter adapters facade facades decorator decorators proxy proxies ' +
    'iterator iterators generator generators yield yields ' +
    'matrix matrices vector vectors scalar scalars tensor tensors ' +
    'determinant determinants eigenvalue eigenvalues eigenvector ' +
    'eigenvectors gradient gradients hessian hessians jacobian ' +
    'jacobians derivative derivatives integral integrals differential ' +
    'differentials equation equations polynomial polynomials quadratic ' +
    'quadratics linear linears nonlinear nonlinears exponential ' +
    'exponentials logarithmic logarithms trigonometric trigonometrics ' +
    'sinusoidal sinusoidals amplitude amplitudes frequency frequencies ' +
    'wavelength wavelengths velocity velocities acceleration ' +
    'accelerations momentum momentums kinetic kinetics potential ' +
    'potentials thermal thermals thermodynamics thermodynamic ' +
    'entropy entropies enthalpy enthalpies catalyst catalysts reaction ' +
    'reactions oxidation oxidations reduction reductions acid acids ' +
    'alkaline alkalines neutral neutrals compound compounds element ' +
    'elements isotope isotopes electron electrons proton protons ' +
    'neutron neutrons nucleus nuclei orbital orbitals quantum quantums ' +
    'relativity relativities spacetime spacetimes gravitation ' +
    'gravitations electromagnetic electromagnetics spectrum spectrums ' +
    'spectra spectra diffraction diffractions refraction refractions ' +
    'reflection reflections absorption absorptions emission emissions ' +
    'photosynthesis respirations mitochondria chloroplast chloroplasts ' +
    'cytoplasm cytoplasms ribosome ribosomes chromosome chromosomes ' +
    'dna rna gene genes genome genomes mutation mutations evolution ' +
    'evolutions ecosystem ecosystems biodiversity biodiversities ' +
    'climate climates atmosphere atmospheres hydrosphere hydrospheres ' +
    'lithosphere lithospheres biosphere biospheres'
  ).split(' '));

  /* Is this Latin token a known whole word (allowing simple plurals
     and verb endings: servers, functions, loading, scheduled)? */
  function isKnownLatin(word) {
    const w = String(word || '').toLowerCase().replace(/'s$/, '');
    if (KNOWN_LATIN.has(w)) return true;
    // Hyphenated CSS/dev terms: justify-content, align-items,
    // border-radius, background-color, z-index, box-shadow...
    if (w.includes('-')) {
      const parts = w.split('-').filter(Boolean);
      if (parts.length > 1 && parts.every((p) => p.length <= 2 || isKnownLatin(p))) {
        return true;
      }
    }
    for (const suffix of ['es', 's', 'ing', 'ed', 'er', 'ers', 'ly']) {
      if (w.length > suffix.length + 3 && w.endsWith(suffix)
        && KNOWN_LATIN.has(w.slice(0, -suffix.length))) return true;
    }
    return false;
  }

  /* Does an unknown token look like a BROKEN fragment of a known
     word (missing its first/last letter: 'cheduled', 'erver',
     'unctio')? A single such token is strong garble evidence; a
     single merely-unknown whole word is not (it may be a legit
     term we simply have not listed). */
  function looksLikeFragment(word) {
    const w = String(word || '').toLowerCase();
    if (w.length < 5 || isKnownLatin(w)) return false;
    for (const known of KNOWN_LATIN) {
      if (known.length === w.length + 1
        && (known.slice(1) === w || known.slice(0, -1) === w)) return true;
    }
    // Impossible English onset clusters from a dropped first letter
    // pattern like 'cheduled' is covered above; also flag tokens
    // with no vowel at all (pure consonant mush).
    if (!/[aeiouy]/.test(w)) return true;
    return false;
  }

  function detectGarble(text, opts) {
    const o = opts || {};
    const t = String(text || '');
    const reasons = [];
    if (!t.trim()) return { garbled: false, reasons };
    // Code replies with code blocks are exempt: Latin tokens and
    // repetition are normal there.
    if (o.agentId === 'code' && t.includes('```')) return { garbled: false, reasons };

    if (t.includes('�')) reasons.push('replacement-char');

    // False capability refusal: Nemo CAN generate/edit images;
    // a brain claiming text-only is garble and gets one retry.
    if (/(مش بقدر|ما اقدرش|لا استطيع|لا أستطيع|مش قادر).{0,40}(انشئ|أنشئ|اعمل|ارسم|اصنع|توليد).{0,25}(صوره|صورة|صور)/.test(t)
      || /(مساعد نصي|نموذج نصي).{0,30}(مش|لا|ما).{0,20}(صوره|صورة|صور)/.test(t)
      || /\b(can't|cannot|can not|unable to)\b[^.]{0,40}\b(generate|create|draw|make)\b[^.]{0,25}\b(images?|pictures?)\b/i.test(t)
      || /\btext[- ]only\b[^.]{0,40}\b(images?|pictures?)\b/i.test(t)) {
      reasons.push('false-image-refusal');
    }
    // Broken Arabic transliteration of an English term
    // («فيس بوكس» for flexbox, Ahmed's screenshot).
    if (/(فيس|فلكس)\s*بوكس/.test(t) && !/flexbox/i.test(t)) {
      reasons.push('broken-transliteration');
    }

    // Wrong self-name: «أنا نيو», "I am Neo", "my name is Neo"...
    if (/(انا|أنا|اسمي)\s+(نيو|نيومي|نيومى|نومي|نومى|نيموا|نيموو+)(\s|$|[.,،!؟?])/.test(t)
      || /\b(i am|i'm|my name is|je suis|soy|ich bin)\s+(neo|nomi|nemoa|nemoo+)\b/i.test(t)
      || /\bnomi ai\b/i.test(t)
      || (/(نيومي|نيومى)/.test(t) && /(انا|أنا|اسمي)/.test(t))) {
      reasons.push('wrong-self-name');
    }

    // Latin glued to Arabic with no space. NORMAL Egyptian usage is
    // الـ + an English term («الـserver», «الـcomponent»,
    // «بالـfunction») — and the term vocabulary is UNBOUNDED
    // (graphql, websocket, middleware, localStorage, ...), so an
    // unknown-but-whole glued word is NOT garble evidence; a word
    // list can never cover it. The detector errs toward silence:
    // glued Latin flags ONLY on clear garble —
    //   (a) a doubled/broken article («الأscheduled» — the exact
    //       screenshot failure), or
    //   (b) a token that looks like a BROKEN fragment of a known
    //       word («الـcheduled», «الـerver»).
    // Whole unknown terms, however many, never flag here.
    const glued = t.match(/[؀-ۿ]+[A-Za-z]+|[A-Za-z]+[؀-ۿ]+/g) || [];
    for (const g of glued) {
      const latin = (g.match(/[A-Za-z]+/) || [''])[0];
      if (latin.length < 3) continue;
      const arabicPart = g.replace(/[A-Za-z]+/g, '');
      if (/^(الأ|الا|الإ|الى)$/.test(arabicPart)
        || looksLikeFragment(latin)) {
        reasons.push('glued-latin-fragment');
        break;
      }
    }

    // Stray unknown lowercase Latin tokens inside Arabic text.
    const arabicChars = (t.match(/[؀-ۿ]/g) || []).length;
    const latinChars = (t.match(/[A-Za-z]/g) || []).length;
    if (arabicChars >= 30 && arabicChars > latinChars * 2) {
      const tokens = t.match(/[A-Za-z][A-Za-z'-]*/g) || [];
      const stray = tokens.filter((w) =>
        w.length >= 5 && w === w.toLowerCase() && !isKnownLatin(w));
      // Err toward silence: one or two merely-unknown whole words
      // are probably legit terms («debugger» + «breakpoint» in one
      // clean sentence must not flag). Flag only a broken fragment,
      // or >=3 unknown strays piling up in one reply.
      if (stray.length >= 3 || stray.some(looksLikeFragment)) {
        reasons.push('stray-latin:' + stray.slice(0, 3).join(','));
      }
    }

    // Repetition loops: same word 5+ times in a row, same line 3+,
    // or the same 4-word phrase 4+ times.
    const words = t.split(/\s+/).filter(Boolean);
    let run = 1;
    for (let i = 1; i < words.length; i++) {
      run = words[i] === words[i - 1] ? run + 1 : 1;
      if (run >= 5) { reasons.push('word-loop'); break; }
    }
    const lines = t.split('\n').map((l) => l.trim()).filter((l) => l.length > 8);
    const lineCounts = {};
    for (const l of lines) {
      lineCounts[l] = (lineCounts[l] || 0) + 1;
      if (lineCounts[l] >= 3) { reasons.push('line-loop'); break; }
    }
    // Phrase loops: the same 4- or 5-word phrase 4+ times. The
    // length gate must be low enough to catch a 5-word phrase
    // repeated 4 times (20 words: «مرحبا بك في خدمة العملاء» x4),
    // which a >=24 gate missed. Punctuation is stripped so
    // «العملاء، مرحبا» still matches «العملاء مرحبا».
    const bare = words.map((w) => w.replace(/[؟?!.,،؛:;'"«»()[\]{}]/g, ''));
    if (bare.length >= 16) {
      let looped = false;
      for (const size of [4, 5]) {
        const grams = {};
        for (let i = 0; i + size <= bare.length && !looped; i++) {
          const g = bare.slice(i, i + size).join(' ');
          grams[g] = (grams[g] || 0) + 1;
          if (grams[g] >= 4) looped = true;
        }
        if (looped) break;
      }
      if (looped) reasons.push('phrase-loop');
    }

    return { garbled: reasons.length > 0, reasons };
  }

  /* Deterministic name floor (v0.7.4 review): even if the retry
     also garbles the self-name, the delivered text never says
     nomi/نيومي — only self-reference patterns are rewritten, a
     legit discussion of someone called Nomi is untouched. */
  function sanitizeName(text) {
    return String(text || '')
      .replace(/((?:انا|أنا|اسمي)\s+)(?:نيو|نيومي|نيومى|نومي|نومى|نيموا|نيموو+)(?=[\s.,،!؟?]|$)/g, '$1نيمو')
      .replace(/\b((?:i am|i'm|my name is|je suis|soy|ich bin)\s+)(?:neo|nomi|nemoa|nemoo+)\b/gi, '$1Nemo')
      .replace(/\bnomi ai\b/gi, 'Nemo AI');
  }

  /* One silent corrective retry. Never loops, never loses the
     original on retry error. Returns { text, retried, garbled,
     reasons } — garbled=true means even the kept text is suspect,
     so the caller can add an honest note. */
  async function guardReply(opts) {
    const o = opts || {};
    const first = detectGarble(o.reply, { agentId: o.agentId });
    if (!first.garbled || typeof o.retryFn !== 'function') {
      return { text: sanitizeName(o.reply), retried: false, garbled: first.garbled, reasons: first.reasons, kept: 'original' };
    }
    let retryText;
    try {
      retryText = await o.retryFn(first.reasons);
    } catch (_) {
      return { text: sanitizeName(o.reply), retried: true, garbled: true, reasons: first.reasons, retryFailed: true, kept: 'original' };
    }
    if (!retryText || !String(retryText).trim()) {
      return { text: sanitizeName(o.reply), retried: true, garbled: true, reasons: first.reasons, retryFailed: true, kept: 'original' };
    }
    const second = detectGarble(retryText, { agentId: o.agentId });
    if (!second.garbled) {
      return { text: sanitizeName(retryText), retried: true, garbled: false, reasons: first.reasons, kept: 'retry' };
    }
    // Both garbled: keep the one with fewer problems (tie: original).
    const keepRetry = second.reasons.length < first.reasons.length;
    return {
      text: sanitizeName(keepRetry ? retryText : o.reply),
      retried: true,
      garbled: true,
      reasons: keepRetry ? second.reasons : first.reasons,
      kept: keepRetry ? 'retry' : 'original',
    };
  }

  return { INTROS, identityReply, buildSystemPrompt, detectGarble, guardReply, sanitizeName, CORRECTIVE_ADDENDUM };
});
