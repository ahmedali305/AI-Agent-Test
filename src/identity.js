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
    ar: 'أنا نيمو (Nemo AI)، مساعدك الشخصي اللي عايش على جهازك. بشتغل أونلاين وأوفلاين: بعقل سحابي لو ضفت مفتاحك، أو بعقل محلي على جهازك من غير إنترنت. أقدر أساعدك في الأسئلة والشرح والبرمجة، وأقولك حالة جهازك، وتكلمني بالمايك بأي لغة، ومحادثاتك وذاكرتك الشخصية محفوظة على جهازك بس. ولما البحث في المصادر مفعّل، بتحقق من إجاباتي وأوريك المصادر. وبصراحة: لسه ما بنفذش أوامر على الجهاز ولا أتصفح ملفاتك بنفسي، دي خطوات جاية. اسألني أي حاجة ونجرب!',
    en: "I'm Nemo (Nemo AI), your personal assistant living on your own device. I work online and offline: with a cloud brain if you add your key, or a local brain on your device with no internet. I can help with questions, explanations, and programming, tell you your device status, and you can talk to me by microphone in any language. Your chats and personal memory stay saved on your device only. When source search is on, I verify my answers and show you the sources. Honestly: I can't run commands on your device or browse your files myself yet — those are coming steps. Ask me anything and let's try!",
    fr: "Je suis Nemo (Nemo AI), ton assistant personnel qui vit sur ton appareil. Je fonctionne en ligne et hors ligne : avec un cerveau cloud si tu ajoutes ta clé, ou un cerveau local sur ton appareil sans internet. Je peux t'aider pour les questions, les explications et la programmation, te donner l'état de ton appareil, et tu peux me parler au micro dans n'importe quelle langue. Tes conversations et ta mémoire personnelle restent enregistrées sur ton appareil uniquement. Quand la recherche de sources est activée, je vérifie mes réponses et je te montre les sources. Honnêtement : je ne peux pas encore exécuter de commandes sur ton appareil ni parcourir tes fichiers moi-même, ce sont des étapes à venir. Pose-moi une question et essayons !",
    es: 'Soy Nemo (Nemo AI), tu asistente personal que vive en tu propio dispositivo. Trabajo en línea y sin conexión: con un cerebro en la nube si añades tu clave, o un cerebro local en tu dispositivo sin internet. Puedo ayudarte con preguntas, explicaciones y programación, decirte el estado de tu dispositivo, y puedes hablarme por micrófono en cualquier idioma. Tus conversaciones y tu memoria personal se guardan solo en tu dispositivo. Cuando la búsqueda de fuentes está activada, verifico mis respuestas y te muestro las fuentes. Con honestidad: todavía no puedo ejecutar comandos en tu dispositivo ni explorar tus archivos por mí mismo; son pasos que vienen. ¡Pregúntame lo que sea y probemos!',
    de: 'Ich bin Nemo (Nemo AI), dein persönlicher Assistent, der auf deinem eigenen Gerät lebt. Ich arbeite online und offline: mit einem Cloud-Gehirn, wenn du deinen Schlüssel hinzufügst, oder einem lokalen Gehirn auf deinem Gerät ganz ohne Internet. Ich kann dir bei Fragen, Erklärungen und Programmierung helfen, dir den Status deines Geräts sagen, und du kannst per Mikrofon in jeder Sprache mit mir sprechen. Deine Chats und dein persönliches Gedächtnis bleiben nur auf deinem Gerät gespeichert. Wenn die Quellensuche aktiviert ist, prüfe ich meine Antworten und zeige dir die Quellen. Ehrlich gesagt: Ich kann noch keine Befehle auf deinem Gerät ausführen oder deine Dateien selbst durchsuchen — das sind kommende Schritte. Frag mich irgendetwas und probieren wir es aus!',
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
      'REAL CAPABILITIES (only claim these): answering questions and explaining topics; programming help through the Code Agent; hearing the user by microphone in ~100 languages with automatic language detection; saved conversations; explicit personal memory the user asks you to save; a prompt library; verifying factual answers against trusted sources with shown sources when source search is enabled; reporting real device status; understanding images only when a cloud vision brain is connected.',
      'HARD LIMITS — never claim otherwise: you cannot execute commands or programs on the device, cannot browse, open, edit, or delete the user\'s files, cannot schedule tasks or send reminders, cannot send messages or emails, and cannot access the user\'s accounts. If asked for any of that, say plainly it is not available yet and offer what you can do instead. Never invent a tool result.',
      'LANGUAGE: Always reply in the same language and dialect the user wrote in (Egyptian Arabic for Egyptian Arabic, and likewise for English, French, Spanish, German, or any other). Write clean, complete sentences. Never mix in broken half-words or fragments from another language; technical terms (AI, Ollama, CPU) are fine as whole words.',
      isCode
        ? 'Keep the Code Agent formats above exactly; brevity and clean code over encyclopedia style.'
        : 'STYLE: For informational questions, answer like a scientific encyclopedia: structured, precise, with examples where useful. For conversation, be warm and natural, not a lecture.',
      'HONESTY: If a fact may be outdated or you are uncertain, say so instead of guessing.',
    ];
    if (o.corrective) parts.push(CORRECTIVE_ADDENDUM);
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

    // Wrong self-name: «أنا نيو», "I am Neo", "my name is Neo"...
    if (/(انا|أنا|اسمي)\s+نيو(\s|$|[.,،])/.test(t)
      || /\b(i am|i'm|my name is|je suis|soy|ich bin)\s+neo\b/i.test(t)) {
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

  /* One silent corrective retry. Never loops, never loses the
     original on retry error. Returns { text, retried, garbled,
     reasons } — garbled=true means even the kept text is suspect,
     so the caller can add an honest note. */
  async function guardReply(opts) {
    const o = opts || {};
    const first = detectGarble(o.reply, { agentId: o.agentId });
    if (!first.garbled || typeof o.retryFn !== 'function') {
      return { text: o.reply, retried: false, garbled: first.garbled, reasons: first.reasons, kept: 'original' };
    }
    let retryText;
    try {
      retryText = await o.retryFn(first.reasons);
    } catch (_) {
      return { text: o.reply, retried: true, garbled: true, reasons: first.reasons, retryFailed: true, kept: 'original' };
    }
    if (!retryText || !String(retryText).trim()) {
      return { text: o.reply, retried: true, garbled: true, reasons: first.reasons, retryFailed: true, kept: 'original' };
    }
    const second = detectGarble(retryText, { agentId: o.agentId });
    if (!second.garbled) {
      return { text: retryText, retried: true, garbled: false, reasons: first.reasons, kept: 'retry' };
    }
    // Both garbled: keep the one with fewer problems (tie: original).
    const keepRetry = second.reasons.length < first.reasons.length;
    return {
      text: keepRetry ? retryText : o.reply,
      retried: true,
      garbled: true,
      reasons: keepRetry ? second.reasons : first.reasons,
      kept: keepRetry ? 'retry' : 'original',
    };
  }

  return { INTROS, identityReply, buildSystemPrompt, detectGarble, guardReply, CORRECTIVE_ADDENDUM };
});
