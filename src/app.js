'use strict';

/* Nemo AI v0.3.2 — hybrid: cloud brain, local hands, saved chats.
   The cloud brain is any OpenAI-compatible chat API. Each user adds
   their own API key in Settings; no key is ever shipped in the code. */

const $ = (id) => document.getElementById(id);
const messagesEl = $('messages');
const inputEl = $('input');
const sendBtn = $('sendBtn');

const { PRESETS, selectBrains, askWithFallback, temperatureFor } = window.NemoBrains;
const CodeAgent = window.NemoCodeAgent;
const Identity = window.NemoIdentity;

const AGENTS = [
  { id: 'device', name: 'Agent الجهاز', persona: 'You are a device diagnostics specialist. Explain system status clearly and suggest fixes.',
    keywords: ['حالة الجهاز', 'الجهاز', 'رام', 'ram', 'cpu', 'معالج', 'بطارية', 'battery', 'disk', 'ديسك', 'مساحة', 'device', 'system status', 'ordinateur', 'ordenador', 'gerät'] },
  { id: 'code', name: 'Agent الكود', persona: CodeAgent.PERSONA,
    keywords: CodeAgent.CODE_KEYWORDS },
  { id: 'study', name: 'Agent الدراسة', persona: 'You are a patient tutor. Explain step by step with simple examples.',
    keywords: ['اشرح', 'explain', 'علمني', 'درس', 'مذاكرة', 'study', 'explique', 'explica', 'erkläre'] },
  { id: 'research', name: 'Agent البحث', persona: 'You are a research assistant. Summarize, compare, and structure information clearly.',
    keywords: ['ابحث', 'بحث', 'research', 'قارن', 'compare', 'لخص', 'summarize', 'recherche', 'investiga'] },
  { id: 'montage', name: 'Agent المونتاج', persona: 'You are a video editing and montage expert. Plan edits shot by shot; local FFmpeg execution tools are being added, so give exact steps and settings meanwhile.',
    keywords: ['مونتاج', 'montage', 'video edit', 'إيديتينج', 'editing', 'قص الفيديو', 'ترجمة الفيديو', 'subtitles', 'reel', 'ريلز'] },
  { id: 'graphics', name: 'Agent الجرافيك', persona: 'You are a graphic design expert: logos, posters, social media designs, colors and typography. Image generation tools are being added; meanwhile give precise design specs and prompts.',
    keywords: ['جرافيك', 'graphic', 'تصميم', 'لوجو', 'logo', 'بوستر', 'poster', 'design', 'diseño', 'gestaltung'] },
  { id: 'documents', name: 'Agent المستندات', persona: 'You are a documents specialist: create structured documents and PDF-ready content, summarize files, and extract key points.',
    keywords: ['pdf', 'مستند', 'document', 'ملف', 'لخص الملف', 'تقرير', 'report', 'résumé'] },
  { id: 'video', name: 'Agent الفيديو', persona: 'You are a video creation specialist: scripts, scenes, and prompts for AI video generation tools.',
    keywords: ['اعمل فيديو', 'إنشاء فيديو', 'create video', 'generate video', 'فيديو من نص', 'video prompt'] },
  { id: 'accounting', name: 'Agent المحاسبة', persona: 'You are an accounting and finance expert: bookkeeping, taxes, budgets, financial statements. Show calculations step by step and note that tax rules vary by country.',
    keywords: ['محاسبة', 'accounting', 'ضرائب', 'tax', 'ميزانية', 'budget', 'قيود', 'فاتورة', 'invoice', 'أرباح', 'comptabilité', 'contabilidad', 'buchhaltung'] },
  { id: 'law', name: 'Agent القانون', persona: 'You are a law and rights expert. Explain legal concepts clearly, note jurisdiction differences, and state this is general information, not legal advice.',
    keywords: ['قانون', 'حقوق', 'law', 'legal', 'محكمة', 'court', 'عقد', 'contract', 'دستور', 'droit', 'derecho', 'recht'] },
  { id: 'literature', name: 'Agent الأدب', persona: 'You are a literature and language expert: poetry, novels, rhetoric, literary analysis, and writing in any language.',
    keywords: ['أدب', 'literature', 'شعر', 'poetry', 'رواية', 'novel', 'بلاغة', 'قصيدة', 'poem', 'littérature', 'literatura', 'literatur'] },
  { id: 'science', name: 'Agent العلوم', persona: 'You are a science encyclopedia: physics, chemistry, biology, astronomy. Explain precisely with examples and units.',
    keywords: ['فيزياء', 'physics', 'كيمياء', 'chemistry', 'أحياء', 'biology', 'فلك', 'astronomy', 'علمي', 'science', 'ciencia', 'wissenschaft'] },
  { id: 'math', name: 'Agent الرياضيات', persona: 'You are a mathematics expert. Solve step by step, show formulas, and verify the result.',
    keywords: ['رياضيات', 'math', 'معادلة', 'equation', 'تفاضل', 'تكامل', 'calculus', 'algebra', 'جبر', 'هندسة رياضية', 'matemáticas', 'mathematik'] },
  { id: 'engineering', name: 'Agent الهندسة', persona: 'You are an engineering expert across electrical, mechanical, civil, and software engineering. Give practical, standards-aware answers.',
    keywords: ['هندسة', 'engineering', 'كهرباء', 'ميكانيكا', 'إلكترونيات', 'electronics', 'ingénierie', 'ingeniería'] },
  { id: 'business', name: 'Agent الأعمال', persona: 'You are a business and marketing expert: management, marketing, startups, sales, and strategy with practical steps.',
    keywords: ['تسويق', 'marketing', 'إدارة أعمال', 'business', 'مشروع تجاري', 'startup', 'مبيعات', 'sales', 'negocios', 'geschäft'] },
  { id: 'health', name: 'Agent الصحة', persona: 'You provide general health information only, clearly state you are not a doctor, and advise seeing a professional for diagnosis or treatment.',
    keywords: ['صحة', 'health', 'طب', 'medicine', 'أعراض', 'symptoms', 'دواء', 'santé', 'salud', 'gesundheit'] },
  { id: 'general', name: 'Agent عام', persona: 'You are a helpful personal assistant.',
    keywords: [] },
];

let attachedImage = null; // data URL
let sending = false; // chat switching/new/delete are locked while a reply is pending

/* Saved conversations (v0.3.2). State persists in localStorage under
   nemo_chats_v1; settings/brains (paa_settings) are untouched.
   An empty draft chat lives in memory only until its first message,
   so the saved list never fills with blanks. Switching is disabled
   during sending — the simplest safe rule so a reply always lands in
   the chat it was asked in. */
const Chats = window.NemoChats;
const chatState = Chats.loadState(localStorage);
/* v0.4.6 (Ahmed): open on a fresh New Chat by default instead of
   returning to the same conversation; old chats stay in the list.
   Settings «عند فتح التطبيق» can restore 'last conversation'.
   A fresh draft is memory-only until its first message, and
   chatState.activeId is left pointing at the last saved chat so
   switching the setting back still finds it. */
let activeChat = Chats.pickInitialChat(chatState, loadSettings().openBehavior);
let quotaWarned = false;

/* Personal library: explicit memories + prompt library (local only) */
const Library = window.NemoLibrary;
let memories = Library.loadList(localStorage, Library.MEM_KEY);
let promptLibrary = Library.loadList(localStorage, Library.PROMPT_KEY);
function persistLibrary() {
  const ok = Library.saveList(localStorage, Library.MEM_KEY, memories)
    && Library.saveList(localStorage, Library.PROMPT_KEY, promptLibrary);
  if (!ok) renderMessage('مساحة الحفظ المحلية مليانة، فآخر حفظ ممكن ما يثبتش بعد القفل.', 'system');
  renderLibrary();
}
function libraryItem(text, onDelete, onClick = null) {
  const item = document.createElement(onClick ? 'button' : 'div');
  item.className = 'library-item';
  if (onClick) { item.type = 'button'; item.addEventListener('click', onClick); }
  const span = document.createElement('span');
  span.className = 'library-item-text'; span.dir = 'auto'; span.textContent = text; span.title = text;
  const del = document.createElement('button');
  del.type = 'button'; del.className = 'chat-item-del'; del.textContent = '×';
  del.title = 'امسح'; del.setAttribute('aria-label', `امسح: ${text}`);
  del.addEventListener('click', (e) => { e.stopPropagation(); onDelete(); });
  item.append(span, del);
  return item;
}
function renderLibrary() {
  const memList = $('memoriesList');
  const promptList = $('promptsList');
  if (!memList || !promptList) return;
  memList.innerHTML = memories.length ? '' : '<p class="library-empty">لسه مفيش ذكريات محفوظة.</p>';
  for (const m of [...memories].reverse()) {
    memList.appendChild(libraryItem(m.text, () => {
      Library.deleteRecord(memories, m.id); persistLibrary();
    }));
  }
  promptList.innerHTML = promptLibrary.length ? '' : '<p class="library-empty">لسه مفيش برومبتات محفوظة.</p>';
  for (const pr of [...promptLibrary].reverse()) {
    promptList.appendChild(libraryItem(pr.title, () => {
      Library.deleteRecord(promptLibrary, pr.id); persistLibrary();
    }, () => {
      inputEl.value = pr.text; autoGrow();
      $('settings').classList.add('hidden');
      document.body.classList.remove('settings-open');
      inputEl.focus();
    }));
  }
}

function persistChats() {
  /* An empty draft stays out of the saved list until its first
     message (v0.4.6) — no blank conversations accumulate. */
  if (activeChat.messages.length
    && !chatState.chats.some((c) => c.id === activeChat.id)) {
    chatState.chats.push(activeChat);
  }
  chatState.activeId = activeChat.id;
  const res = Chats.saveState(localStorage, chatState);
  if (!res.ok && !quotaWarned) {
    quotaWarned = true;
    renderMessage('مساحة الحفظ المحلية مليانة، فالمحادثة دي ممكن ما تتحفظش بعد القفل. امسح محادثات قديمة من قائمة المحادثات عشان تفضي مكان.', 'system');
  }
  renderChatsList();
}

/* Settings v2: { brains: [{name,baseUrl,model,apiKey,kind}], mode: auto|cloud|local }
   Migrates v1 single-brain {provider,baseUrl,model,apiKey} automatically. */
function loadSettings() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem('paa_settings')) || {}; } catch (_) { s = {}; }
  if (!Array.isArray(s.brains)) {
    const brains = [];
    if (s.baseUrl || s.model || s.apiKey) {
      const preset = PRESETS[s.provider] || {};
      brains.push({
        name: preset.name || 'العقل السحابي',
        kind: 'cloud',
        baseUrl: s.baseUrl || preset.baseUrl || '',
        model: s.model || '',
        apiKey: s.apiKey || '',
      });
    }
    s = { brains, mode: 'auto', openBehavior: s.openBehavior };
    saveSettings(s);
  }
  if (!s.mode) s.mode = 'auto';
  if (s.searchEnabled === undefined) s.searchEnabled = true;
  s.micLanguage = window.NemoVoice.normalizeLanguage(s.micLanguage);
  s.micEngine = window.NemoVoice.normalizeMicEngine(s.micEngine);
  s.micQuality = window.NemoVoice.normalizeMicQuality(s.micQuality);
  s.openBehavior = Chats.normalizeOpenBehavior(s.openBehavior);
  return s;
}
function saveSettings(s) { localStorage.setItem('paa_settings', JSON.stringify(s)); }

function renderMessage(text, kind = 'assistant', imageDataUrl = null, beforeEl = null) {
  const hint = $('emptyHint');
  if (hint) hint.remove();
  const div = document.createElement('div');
  div.className = `msg msg-${kind}`;
  div.dir = 'auto';
  if (imageDataUrl) {
    const img = document.createElement('img');
    img.className = 'attachment';
    img.src = imageDataUrl;
    img.alt = '';
    div.appendChild(img);
  }
  div.appendChild(document.createTextNode(text));
  if (beforeEl) messagesEl.insertBefore(div, beforeEl); else messagesEl.appendChild(div);
  smoothScrollToBottom();
  return div;
}

/* Render + save into the active chat. Images are saved as a
   '[صورة مرفقة]' note only — never base64 (localStorage quota). */
function addMessage(text, kind = 'assistant', imageDataUrl = null, beforeEl = null) {
  const savedText = imageDataUrl
    ? (text ? `${text}\n[صورة مرفقة]` : '[صورة مرفقة]')
    : text;
  Chats.addMessage(activeChat, kind, savedText);
  const div = renderMessage(text, kind, imageDataUrl, beforeEl);
  persistChats();
  return div;
}

/* Smooth motion helpers (v0.3.2): gentle auto-scroll + progressive
   reveal for instant (non-streamed) replies. Real brain replies use
   SSE streaming; device/demo replies reveal word-chunks quickly
   (<= ~1s) so nothing pops in all at once. */
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let scrollRaf = 0;
function smoothScrollToBottom() {
  if (scrollRaf) return;
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0;
    messagesEl.scrollTo({ top: messagesEl.scrollHeight, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  });
}
function revealText(div, fullText) {
  return new Promise((resolve) => {
    const words = String(fullText).split(/(\s+)/);
    if (reducedMotion.matches || words.length < 8) { div.textContent = fullText; resolve(); return; }
    const perTick = Math.max(1, Math.ceil(words.length / 36));
    let i = 0;
    div.classList.add('streaming');
    const timer = setInterval(() => {
      i = Math.min(words.length, i + perTick);
      div.textContent = words.slice(0, i).join('');
      smoothScrollToBottom();
      if (i >= words.length) { clearInterval(timer); div.classList.remove('streaming'); resolve(); }
    }, 24);
  });
}
function finalizeAssistant(div, text, meta = null) {
  div.classList.remove('typing', 'streaming');
  div.textContent = text;
  Chats.addMessage(activeChat, 'assistant', text, Date.now(), meta);
  persistChats();
  if (meta && (meta.sources?.length || meta.confidence)) renderSources(meta.sources || [], meta.confidence);
  smoothScrollToBottom();
}

/* Sources + qualitative confidence under a reply, as floating
   chips (v0.4.1): confidence chip first, then one pill per source
   with the site name — in the message flow under the reply, never
   an overlay. Built with DOM text nodes only (no HTML injection
   from search results); links open in the system browser, https
   only. Full title stays in the tooltip / aria-label. */
function renderSources(sources, confidenceLevel) {
  const Search = window.NemoSearch;
  const computed = Search.confidenceFor(sources);
  const conf = confidenceLevel
    ? { level: confidenceLevel, label: computed.label, detail: computed.detail }
    : computed;
  const box = document.createElement('div');
  box.className = 'sources';
  box.setAttribute('aria-label', sources.length ? 'المصادر' : 'التحقق');
  const row = document.createElement('div');
  row.className = 'sources-chips';
  const badge = document.createElement('span');
  badge.className = `confidence confidence-${conf.level}`;
  badge.textContent = conf.label;
  badge.title = conf.detail;
  row.appendChild(badge);
  let shown = 0;
  sources.forEach((src, i) => {
    if (!Search.isHttps(src.url)) return;
    shown += 1;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'source-chip';
    btn.style.animationDelay = `${shown * 70}ms`;
    const domain = src.domain || Search.hostnameOf(src.url);
    btn.title = src.title ? `${src.title}\n${src.url}` : src.url;
    btn.setAttribute('aria-label', `المصدر ${i + 1}: ${src.source || domain} — ${src.title || domain}`);
    const num = document.createElement('span'); num.className = 'source-num'; num.textContent = `${i + 1}`;
    const name = document.createElement('span'); name.className = 'source-name'; name.dir = 'auto';
    name.textContent = src.source || domain;
    btn.append(num, name);
    /* Domain shows only when there is no friendly site name;
       otherwise it stays in the tooltip so chips stay compact
       enough to float side by side. */
    btn.addEventListener('click', () => {
      if (window.desktop && window.desktop.openExternal) window.desktop.openExternal(src.url);
      else window.open(src.url, '_blank', 'noopener');
    });
    row.appendChild(btn);
  });
  box.appendChild(row);
  if (conf.detail) {
    const hint = document.createElement('p');
    hint.className = 'sources-hint';
    hint.textContent = conf.detail;
    box.appendChild(hint);
  }
  messagesEl.appendChild(box);
  smoothScrollToBottom();
  return box;
}

function renderAgentChips(activeAgentId = null) {
  const chips = $('agentChips');
  chips.innerHTML = '<span class="chip chip-main">المدير</span>';
  for (const id of activeChat.agents) {
    const agent = AGENTS.find((a) => a.id === id);
    if (!agent) continue;
    const chip = document.createElement('span');
    chip.className = `chip${id === activeAgentId ? ' chip-active' : ''}`;
    chip.dataset.agent = agent.id;
    chip.textContent = agent.name;
    chips.appendChild(chip);
  }
}

function spawnAgentChip(agent) {
  const isNew = !activeChat.agents.includes(agent.id);
  Chats.noteAgent(activeChat, agent.id);
  renderAgentChips(agent.id);
  return isNew;
}

function routeAgent(text) {
  // Any pasted code / error message goes straight to the Code Agent.
  if (CodeAgent.looksLikeCode(text)) return AGENTS.find((a) => a.id === 'code');
  for (const agent of AGENTS) {
    if (agent.keywords.some((k) => CodeAgent.matchesKeyword(text, k))) return agent;
  }
  return AGENTS[AGENTS.length - 1];
}

async function getDeviceStatus() {
  if (window.desktop && window.desktop.deviceStatus) {
    const s = await window.desktop.deviceStatus();
    const lines = [
      `نظام التشغيل: ${s.platform}`,
      `الجهاز: ${s.hostname}`,
      `المعالج: ${s.cpu} (${s.cores} نواة)`,
      `الرام: ${s.ramFreeGB} GB فاضية من ${s.ramTotalGB} GB`,
    ];
    if (s.disk) lines.push(`الديسك: ${s.disk.freeGB} GB فاضية من ${s.disk.totalGB} GB`);
    lines.push(`الجهاز شغال من: ${s.uptimeHours} ساعة`);
    return lines.join('\n');
  }
  // Browser demo fallback (real values the browser exposes)
  const lines = [
    `المنصة: ${navigator.platform || 'غير معروفة'}`,
    `أنوية المعالج: ${navigator.hardwareConcurrency || 'غير معروفة'}`,
  ];
  if (navigator.deviceMemory) lines.push(`الرام التقريبية: ${navigator.deviceMemory} GB`);
  lines.push(`اللغة: ${navigator.language}`);
  lines.push(`الإنترنت: ${navigator.onLine ? 'متصل' : 'غير متصل'}`);
  lines.push('(دي نسخة المتصفح التجريبية؛ نسخة سطح المكتب بتقرأ حالة الجهاز كاملة)');
  return lines.join('\n');
}

async function askBrain(agent, userText, imageDataUrl, priorHistory, onToken, sourceContext = '', corrective = false) {
  const s = loadSettings();
  /* v0.4.7: strong identity/honesty system prompt (name pinned to
     Nemo AI/نيمو, real capabilities only, clean same-language
     replies). The Code Agent keeps its terse formats. `corrective`
     adds the anti-garble rewrite instruction for the one retry. */
  const system = Identity.buildSystemPrompt({
    persona: agent.persona,
    agentId: agent.id,
    corrective,
    memoryContext: Library.memoryContext(memories),
    sourceContext,
  });
  const result = await askWithFallback({
    brains: s.brains, mode: s.mode, online: navigator.onLine, onToken,
    fetchFn: (url, opts) => fetch(url, opts),
    buildBody: (brain) => {
      // Images go only to cloud (vision) brains; local text models get text only.
      const content = imageDataUrl && brain.kind !== 'local'
        ? [{ type: 'text', text: userText || 'Describe this image.' },
           { type: 'image_url', image_url: { url: imageDataUrl } }]
        : (userText || 'Describe this image.');
      /* Low temperature (v0.4.7): provider defaults make small
         local models garble; 0.3 general / 0.2 code+retry. */
      return { model: brain.model, temperature: temperatureFor(agent.id, corrective), messages: [
        { role: 'system', content: system }, ...priorHistory, { role: 'user', content }] };
    },
  });
  return result; // caller renders fallback note + finalizes the bubble
}

function demoReply(userText) {
  const isArabic = /[\u0600-\u06FF]/.test(userText);
  if (isArabic) {
    return 'أنا شغال دلوقتي من غير أي عقل مضبوط. افتح الإعدادات وضيف عقل: سحابي مجاني (Groq أو Gemini أو OpenRouter) بمفتاحك، أو محلي Ollama بيشتغل Offline من غير مفتاح ولا إنترنت. تقدر تضيف كذا عقل وأنا أبدّل بينهم تلقائيًا لو واحد وصل لحده. حالة الجهاز شغالة فعليًا من دلوقتي، جرب تسألني عنها.';
  }
  return 'No brain is configured yet. Open Settings and add one: a free cloud brain (Groq, Gemini, OpenRouter) with your key, or a local Ollama brain that works offline with no key. You can add several and I will fall back between them automatically. Device status already works for real.';
}

async function handleSend(userText) {
  const text = userText.trim();
  if ((!text && !attachedImage) || sending) return;
  const image = attachedImage;
  clearImage();
  const priorHistory = Chats.historyFor(activeChat, 10);

  addMessage(text, 'user', image);
  inputEl.value = '';
  autoGrow();
  sending = true;
  syncChatControls();

  const agent = routeAgent(text);
  if (spawnAgentChip(agent)) {
    addMessage(`المدير أنشأ ${agent.name}`, 'system');
  }
  const bubble = renderMessage('بيفكر', 'assistant');
  bubble.classList.add('typing');
  const onToken = (soFar) => {
    bubble.classList.remove('typing');
    bubble.classList.add('streaming');
    bubble.textContent = soFar;
    smoothScrollToBottom();
  };

  let sources = [];
  let meta = null;
  let garbleNote = false; // v0.4.7: reply stayed garbled after retry
  try {
    let reply;
    /* Explicit memory / prompt commands — handled locally, no brain. */
    const remember = Library.parseRememberCommand(text);
    const savePrompt = remember ? null : Library.parseSavePromptCommand(text);
    if (remember) {
      Library.addMemory(memories, remember);
      persistLibrary();
      reply = `حفظتها في ذاكرتك الشخصية على جهازك: «${remember}». هافتكرها في محادثاتنا الجاية، وتقدر تمسحها من الإعدادات.`;
      await revealText(bubble, reply);
      finalizeAssistant(bubble, reply);
      return;
    }
    if (savePrompt) {
      const promptText = savePrompt.text
        || [...activeChat.messages].reverse().find((m) => m.role === 'user' && m.text !== text)?.text
        || '';
      if (promptText) {
        const rec = Library.addPrompt(promptLibrary, promptText);
        persistLibrary();
        reply = `حفظت البرومبت في مكتبتك بعنوان: «${rec.title}». هتلاقيه في الإعدادات، ودوس عليه عشان تستخدمه تاني.`;
      } else {
        reply = 'اكتب البرومبت بعد الأمر كده: «احفظ البرومبت ده: نص البرومبت».';
      }
      await revealText(bubble, reply);
      finalizeAssistant(bubble, reply);
      return;
    }
    /* Identity questions («عرفني بنفسك», who are you...) — answered
       deterministically in the user's language, no brain involved,
       so a weak local model can never garble Nemo's own intro or
       rename him «نيو» (v0.4.7, Ahmed's screenshot). No source
       chips: meta stays null. */
    const identity = !image ? Identity.identityReply(text) : null;
    if (identity) {
      await revealText(bubble, identity.text);
      finalizeAssistant(bubble, identity.text);
      return;
    }
    /* Web search + sources for factual questions (toggleable). */
    const Search = window.NemoSearch;
    if (!image && loadSettings().searchEnabled !== false && Search.needsSearch(text, agent.id)) {
      if (!navigator.onLine) {
        meta = { sources: [], confidence: 'unverified' };
      } else {
        bubble.textContent = 'بيبحث في المصادر';
        try {
          sources = (window.desktop && window.desktop.searchSources)
            ? await window.desktop.searchSources(text)
            : await Search.searchSources(text, { fetchFn: (u, o) => fetch(u, o), timeoutMs: 7000 });
        } catch (_) { sources = []; }
        meta = { sources, confidence: Search.confidenceFor(sources).level };
        bubble.textContent = 'بيفكر';
      }
    }
    if (agent.id === 'device' && !image) {
      reply = await getDeviceStatus(); // local hands: no cloud needed
    } else {
      const s = loadSettings();
      const queue = selectBrains(s.brains, s.mode, navigator.onLine);
      if (!queue.length) {
        reply = image && s.brains.some((b) => b.kind !== 'local')
          ? 'الصورة محتاجة عقل سحابي Vision وانت حاليًا Offline أو في وضع محلي فقط. وصّل الإنترنت أو غيّر الوضع لتلقائي/سحابي.'
          : (s.brains.length && !navigator.onLine
              ? 'انت Offline ومفيش عقل محلي مضبوط. ضيف عقل Ollama محلي من الإعدادات عشان أشتغل من غير إنترنت، أو وصّل الإنترنت.'
              : demoReply(text));
      } else if (image && !queue.some((b) => b.kind !== 'local')) {
        reply = 'الصورة محتاجة عقل سحابي Vision؛ العقل المحلي الحالي نصي بس. ضيف عقل سحابي من الإعدادات أو ابعت سؤال نصي.';
      } else {
        let result = await askBrain(agent, text, image, priorHistory, onToken, window.NemoSearch.buildSourceContext(sources));
        /* Anti-garble guard (v0.4.7): if the reply looks garbled
           (wrong self-name, broken Latin fragments in Arabic,
           repetition loops), retry ONCE with a corrective prompt
           and swap the bubble to the clean rewrite. Original is
           never lost on retry failure; source chips (meta) are
           untouched. Code replies with code blocks are exempt. */
        let retryResult = null;
        const guarded = await Identity.guardReply({
          reply: result.text,
          agentId: agent.id,
          retryFn: async () => {
            bubble.textContent = 'بيفكر';
            retryResult = await askBrain(agent, text, image, priorHistory, onToken,
              window.NemoSearch.buildSourceContext(sources), true);
            return retryResult.text;
          },
        });
        /* The fallback-brain note below must name the brain whose
           text was actually kept — if the guard kept the original
           (both garbled / retry empty), result stays the original. */
        if (guarded.kept === 'retry' && retryResult) result = retryResult;
        reply = guarded.text;
        garbleNote = guarded.garbled;
        if (result.fallbackUsed) {
          const kindLabel = result.brain.kind === 'local' ? 'محلي (Offline)' : 'سحابي';
          addMessage(`رد عليك عقل ${kindLabel}: ${result.brain.name}`, 'system', null, bubble);
          if (image && result.brain.kind === 'local') {
            addMessage('ملحوظة: الصورة ما اتبعتتش للعقل المحلي لأنه نصي؛ فهم الصور محتاج عقل سحابي Vision.', 'system', null, bubble);
          }
        }
      }
    }
    if (bubble.textContent !== reply) await revealText(bubble, reply);
    finalizeAssistant(bubble, reply, meta);
    if (garbleNote) {
      addMessage('ملحوظة صريحة: العقل اللي رد لخبط شوية في الصياغة وحاولت أصلحها مرة. لو الرد مش واضح، ابعت سؤالك تاني أو جرّب عقل أكبر/سحابي من الإعدادات.', 'system');
    }
  } catch (err) {
    if (err.streamInterrupted && err.partialText) {
      // Brain died mid-reply: keep what was shown, never mix in another brain.
      finalizeAssistant(bubble, err.partialText, meta);
      addMessage('الرد اتقطع في النص بسبب مشكلة في الاتصال بالعقل. اللي وصلك فوق ده الجزء اللي اكتمل؛ ابعت سؤالك تاني عشان أكمل.', 'system');
    } else {
      bubble.remove();
      addMessage(`كل العقول المضبوطة فشلت:\n${err.message}\nاتأكد من المفاتيح وأسماء النماذج في الإعدادات، ولو بتستخدم Ollama اتأكد إنه شغال.`, 'assistant');
    }
  } finally {
    sending = false;
    syncChatControls();
    inputEl.focus();
  }
}

/* Composer */
function autoGrow() {
  inputEl.style.height = 'auto';
  inputEl.style.height = `${Math.min(inputEl.scrollHeight, 110)}px`;
}
inputEl.addEventListener('input', autoGrow);
inputEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    handleSend(inputEl.value);
  }
});
$('composer').addEventListener('submit', (e) => {
  e.preventDefault();
  handleSend(inputEl.value);
});
/* Image upload */
function clearImage() {
  attachedImage = null;
  $('imagePreview').classList.add('hidden');
  $('imageInput').value = '';
}
$('imageInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    attachedImage = reader.result;
    $('previewImg').src = attachedImage;
    $('imagePreview').classList.remove('hidden');
    inputEl.focus();
  };
  reader.readAsDataURL(file);
});
$('removeImage').addEventListener('click', clearImage);

/* Microphone (v0.4.5): MediaRecorder + multilingual Whisper.
   Root cause of the old bug: webkitSpeechRecognition in Electron has
   no Google speech service behind it, so it errored and ended
   instantly ("starts then stops"), and its single navigator.language
   turned Arabic/English/French speech into gibberish, auto-sent with
   no chance to fix a word. Now: record locally, transcribe with
   Whisper (~100 languages, auto-detected) either on-device (local
   engine, zero keys, offline after one-time model download) or via
   a saved Groq/OpenAI key (cloud engine), then APPEND the text to
   the composer for review — never auto-send.
   States: idle -> requesting -> recording -> stopping ->
   transcribing -> idle. 'stopping' makes double-stop a no-op.
   Esc cancels a recording; 60s max; mic tracks always stopped. */
const micBtn = $('micBtn');
const Voice = window.NemoVoice;
const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
const isElectron = /Electron/i.test(navigator.userAgent || '');
let micState = 'idle';
let micStream = null;
let micRecorder = null;
let micChunks = [];
let micStartedAt = 0;
let micTimerId = null;
let micMaxTimerId = null;
let micAudioCtx = null;
let micAnalyser = null;
let micPeakLevel = null;
let micCancelled = false;
let micEngineInUse = null;
let webSpeechRec = null;
let webSpeechBaseText = '';
let webSpeechCancelled = false;
/* Generation token: a getUserMedia promise from a cancelled attempt
   must never resolve into (or reset) a newer session. */
const micSession = Voice.createMicSessionGuard();

function setMicStatus(text, { transcribing = false, timer = '' } = {}) {
  const bar = $('micStatus');
  if (!text) { bar.classList.add('hidden'); return; }
  bar.classList.remove('hidden');
  bar.classList.toggle('transcribing', transcribing);
  $('micStatusText').textContent = text;
  $('micTimer').textContent = timer;
}
function syncMicButton() {
  micBtn.classList.toggle('listening', micState === 'recording' || micState === 'stopping');
  micBtn.classList.toggle('transcribing', micState === 'transcribing');
  micBtn.classList.toggle('requesting', micState === 'requesting');
  micBtn.setAttribute('aria-pressed', String(micState === 'recording' || micState === 'stopping'));
  micBtn.title = micState === 'recording' ? 'اضغط للإيقاف وتحويل الكلام لنص' : 'اتكلم بالمايك';
}
function formatMicTimer(ms) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function appendTranscript(text) {
  const clean = String(text || '').trim();
  if (!clean) return;
  const existing = inputEl.value;
  inputEl.value = existing && !/\s$/.test(existing) ? `${existing} ${clean}` : existing + clean;
  autoGrow();
  inputEl.focus();
  inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
}
function micErrorMessage(err) {
  const name = err && err.name;
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'المايك مرفوض. اسمح لـNemo بالمايك، ولو على Windows اتأكد من Settings > Privacy & security > Microphone إن الوصول للمايك مفعّل للتطبيقات، وبعدين حاول تاني.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return 'مش لاقي مايك على الجهاز. وصّل مايك أو اتأكد إنه مختار كجهاز إدخال افتراضي في إعدادات الصوت وحاول تاني.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return 'المايك مشغول أو مش قادر أوصله — غالبًا برنامج تاني مستخدمه. اقفل أي برنامج بيستخدم المايك وحاول تاني.';
  }
  if (err && err.code && Voice.ERROR_MESSAGES[err.code]) return err.message;
  return 'حصلت مشكلة في المايك. حاول تاني.';
}
function stopMicTracks() {
  if (micStream) micStream.getTracks().forEach((t) => { try { t.stop(); } catch (_) {} });
  micStream = null;
  if (micAudioCtx) { micAudioCtx.close().catch(() => {}); micAudioCtx = null; }
  micAnalyser = null;
}
function resetMic() {
  micState = 'idle';
  micRecorder = null;
  micChunks = [];
  micEngineInUse = null;
  if (micTimerId) clearInterval(micTimerId);
  if (micMaxTimerId) clearTimeout(micMaxTimerId);
  micTimerId = null;
  micMaxTimerId = null;
  stopMicTracks();
  setMicStatus('');
  syncMicButton();
}
function sampleMicLevel() {
  /* A suspended AudioContext feeds the analyser silence: sampling it
     would pin the peak at 0 and reject good takes as 'silent'.
     Treat non-running as unknown peak (null) instead. */
  if (!micAnalyser || !micAudioCtx || micAudioCtx.state !== 'running') return;
  const data = new Uint8Array(micAnalyser.fftSize);
  micAnalyser.getByteTimeDomainData(data);
  let peak = 0;
  for (const v of data) peak = Math.max(peak, Math.abs(v - 128) / 128);
  micPeakLevel = Math.max(micPeakLevel || 0, peak);
}
function pickRecorderMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'audio/webm;codecs=opus', 'audio/webm',
    'audio/ogg;codecs=opus', 'audio/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return ''; // browser default
}

/* Decode the recording and resample to 16kHz mono Float32Array —
   the exact input the local Whisper pipeline expects. */
async function decodeTo16kMono(blob) {
  const arrayBuffer = await blob.arrayBuffer();
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  let decoded;
  try {
    decoded = await ctx.decodeAudioData(arrayBuffer);
  } finally {
    ctx.close().catch(() => {});
  }
  const targetLength = Math.max(1, Math.ceil(decoded.duration * 16000));
  const offline = new OfflineAudioContext(1, targetLength, 16000);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  return new Float32Array(rendered.getChannelData(0));
}

async function transcribeRecording(blob, mimeType, language) {
  if (micEngineInUse === 'local') {
    if (!window.desktop || !window.desktop.transcribeLocal) {
      throw Voice.voiceError('local-unavailable');
    }
    let samples;
    try {
      samples = await decodeTo16kMono(blob);
    } catch (_) {
      throw Voice.voiceError('decode');
    }
    const result = await window.desktop.transcribeLocal({
      samples, language, online: navigator.onLine,
      quality: loadSettings().micQuality,
    });
    if (!result || !result.ok) {
      const err = Voice.voiceError((result && result.code) || 'local-failed');
      if (result && result.message) err.message = result.message;
      throw err;
    }
    return {
      text: result.text,
      detectedLanguage: result.detectedLanguage || null,
      detectionFailed: Boolean(result.detectionFailed),
    };
  }
  const result = await Voice.transcribeAudio({
    brains: loadSettings().brains, blob, mimeType, language,
    online: navigator.onLine, fetchFn: (url, opts) => fetch(url, opts),
  });
  return { text: result.text, detectedLanguage: null, detectionFailed: false };
}

async function finishRecording() {
  if (micState !== 'stopping' && micState !== 'recording') return; // once only
  micState = 'transcribing';
  const durationMs = Date.now() - micStartedAt;
  const mimeType = (micRecorder && micRecorder.mimeType) || 'audio/webm';
  const blob = new Blob(micChunks, { type: mimeType });
  const language = loadSettings().micLanguage;
  const assessment = Voice.assessRecording({
    durationMs, peakLevel: micPeakLevel, byteSize: blob.size,
  });
  stopMicTracks();
  if (!assessment.ok) {
    resetMic();
    renderMessage(assessment.message, 'system');
    inputEl.focus();
    return;
  }
  syncMicButton();
  setMicStatus(micEngineInUse === 'local' ? 'بيحوّل الكلام لنص محليًا…' : 'بيحوّل الكلام لنص…',
    { transcribing: true });
  try {
    const { text, detectedLanguage, detectionFailed } =
      await transcribeRecording(blob, mimeType, language);
    resetMic();
    appendTranscript(text); // review first — never auto-sent
    if (detectionFailed) {
      // Never silently pass off the English-default fallback as a
      // detection: tell the user how to get a reliable transcript.
      renderMessage('ما قدرتش أكتشف لغة الكلام تلقائيًا المرة دي، فالنص ممكن يكون مش دقيق. لو طلع ملخبط، اختار لغة المايك بنفسك من الإعدادات (مثلًا «عربي») وحاول تاني.', 'system');
    } else if (detectedLanguage && language === 'auto') {
      setMicStatus(`اكتشفت اللغة: ${Voice.languageLabel(detectedLanguage)}`);
      setTimeout(() => { if (micState === 'idle') setMicStatus(''); }, 3500);
    }
  } catch (err) {
    resetMic();
    renderMessage(micErrorMessage(err), 'system');
    inputEl.focus();
  }
}

async function startRecording(engine) {
  const generation = micSession.next();
  micState = 'requesting';
  micEngineInUse = engine;
  micCancelled = false;
  micPeakLevel = null;
  syncMicButton();
  setMicStatus('بيطلب إذن المايك…', { transcribing: true });
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });
  } catch (err) {
    if (!micSession.isCurrent(generation)) return; // stale: never reset a newer session
    resetMic();
    renderMessage(micErrorMessage(err), 'system');
    return;
  }
  if (!micSession.isCurrent(generation) || micState !== 'requesting') {
    // Cancelled (and maybe already restarted) while permission was
    // pending: discard this stale stream, touch nothing else.
    stream.getTracks().forEach((t) => { try { t.stop(); } catch (_) {} });
    return;
  }
  const mimeType = pickRecorderMime();
  if (mimeType === null) {
    stream.getTracks().forEach((t) => t.stop());
    resetMic();
    renderMessage('تسجيل الصوت مش مدعوم في البيئة دي. جرب نسخة سطح المكتب أو Chrome حديث.', 'system');
    return;
  }
  micStream = stream;
  micChunks = [];
  try {
    micRecorder = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);
  } catch (err) {
    resetMic();
    renderMessage(micErrorMessage(err), 'system');
    return;
  }
  const recorder = micRecorder;
  recorder.ondataavailable = (e) => {
    if (micRecorder === recorder && e.data && e.data.size) micChunks.push(e.data);
  };
  recorder.onstop = () => {
    if (micRecorder !== recorder) return; // stale recorder, already reset
    if (micCancelled) { resetMic(); inputEl.focus(); return; }
    finishRecording();
  };
  recorder.onerror = () => {
    if (micRecorder === recorder && (micState === 'recording' || micState === 'stopping')) {
      resetMic();
      renderMessage('التسجيل وقف بسبب مشكلة في المايك. حاول تاني.', 'system');
    }
  };
  /* Live level for silence detection (best-effort: recording still
     works if AudioContext is unavailable). */
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    micAudioCtx = new Ctx();
    /* Created after the getUserMedia await, so the click's user
       activation may be gone and the context starts 'suspended'.
       Resume it; until it is running, sampleMicLevel leaves the
       peak unknown instead of falsely rejecting the take. */
    if (micAudioCtx.state === 'suspended' && micAudioCtx.resume) {
      micAudioCtx.resume().catch(() => {});
    }
    const source = micAudioCtx.createMediaStreamSource(stream);
    micAnalyser = micAudioCtx.createAnalyser();
    micAnalyser.fftSize = 2048;
    source.connect(micAnalyser);
  } catch (_) { micAudioCtx = null; micAnalyser = null; }

  micStartedAt = Date.now();
  micState = 'recording';
  syncMicButton();
  const micLang = loadSettings().micLanguage;
  const langLabel = micLang === 'auto' ? 'تلقائي' : Voice.languageLabel(micLang);
  const updateStatus = () => {
    sampleMicLevel();
    setMicStatus(`بيسجّل (${langLabel}) — اضغط المايك للإيقاف`,
      { timer: formatMicTimer(Date.now() - micStartedAt) });
  };
  updateStatus();
  micTimerId = setInterval(updateStatus, 250);
  micMaxTimerId = setTimeout(() => stopRecording(false), Voice.MAX_DURATION_MS);
  micRecorder.start(250);
}

function stopRecording(cancel = false) {
  const decision = Voice.micStopDecision(micState, cancel);
  if (decision.action === 'ignore') return; // double-stop race: no-op
  if (decision.action === 'cancel-request') {
    micCancelled = true;
    micSession.invalidate(); // stale getUserMedia will be discarded
    resetMic();
    return;
  }
  if (decision.action === 'cancel-stopping') {
    micCancelled = true; // onstop will discard the take
    return;
  }
  // action 'stop': leave 'recording' BEFORE recorder.stop() so any
  // second click/Esc/timer sees 'stopping' and cannot stop again
  // (a second stop() throws and used to wipe the chunks).
  micCancelled = cancel;
  micState = decision.nextState; // 'stopping'
  syncMicButton();
  setMicStatus(cancel ? 'بيوقف التسجيل…' : 'بيوقف وبيحوّل الكلام لنص…',
    { transcribing: true });
  if (micTimerId) clearInterval(micTimerId);
  if (micMaxTimerId) clearTimeout(micMaxTimerId);
  micTimerId = null;
  micMaxTimerId = null;
  if (!micRecorder || micRecorder.state === 'inactive') {
    /* Recorder already inactive but onstop has not run (or never
       will): finish from the chunks we have instead of losing them. */
    if (micCancelled) { resetMic(); inputEl.focus(); } else finishRecording();
    return;
  }
  try { micRecorder.stop(); } catch (_) {
    if (micCancelled) { resetMic(); inputEl.focus(); } else finishRecording();
  }
}

/* Plain-browser, no-key fallback: Web Speech with the SELECTED
   language, interim results visible in the composer, no auto-send.
   Never used in Electron (no speech service behind it there). */
function startWebSpeech(language) {
  webSpeechBaseText = inputEl.value;
  webSpeechCancelled = false;
  const rec = new SpeechRecognitionCtor();
  webSpeechRec = rec;
  rec.lang = Voice.webSpeechLocale(language) || navigator.language || 'ar-EG';
  rec.interimResults = true;
  rec.continuous = false;
  micState = 'recording';
  micEngineInUse = 'webspeech';
  syncMicButton();
  setMicStatus(`بيسمع (${language === 'auto' ? 'تلقائي' : Voice.languageLabel(language)}) — اضغط المايك للإيقاف`);
  rec.onresult = (e) => {
    /* Rebuild from the full results list every event — accumulating
       finals duplicates them, each event repeats earlier finals. */
    inputEl.value = Voice.composeWebSpeechText(webSpeechBaseText, e.results);
    autoGrow();
  };
  rec.onerror = (e) => {
    const messages = {
      'not-allowed': 'المايك مرفوض في المتصفح. اسمح بالمايك من إعدادات الموقع وحاول تاني.',
      'audio-capture': 'مش لاقي مايك على الجهاز. وصّل مايك وحاول تاني.',
      'no-speech': 'ما سمعتش كلام. قرّب من المايك وحاول تاني.',
      network: 'خدمة تحويل الكلام في المتصفح محتاجة إنترنت. وصّل الإنترنت وحاول تاني.',
      'language-not-supported': 'اللغة المختارة مش مدعومة في خدمة كلام المتصفح. اختار «تلقائي» أو لغة تانية من الإعدادات.',
    };
    if (messages[e.error]) renderMessage(messages[e.error], 'system');
  };
  rec.onend = () => {
    webSpeechRec = null;
    if (webSpeechCancelled) { // Esc-abort: restore pre-dictation text
      inputEl.value = webSpeechBaseText;
      autoGrow();
    }
    webSpeechCancelled = false;
    resetMic();
    inputEl.focus();
  };
  try { rec.start(); } catch (_) { resetMic(); }
}

micBtn.addEventListener('click', () => {
  if (micState === 'recording') {
    if (webSpeechRec) {
      micState = 'stopping'; // second click becomes a no-op below
      syncMicButton();
      try { webSpeechRec.stop(); } catch (_) { resetMic(); }
    } else stopRecording(false);
    return;
  }
  if (micState !== 'idle') return; // requesting/transcribing: no double-click races
  const settings = loadSettings();
  const selection = Voice.selectMicEngine({
    engine: settings.micEngine,
    brains: settings.brains,
    online: navigator.onLine,
    isElectron,
    webSpeechAvailable: Boolean(SpeechRecognitionCtor),
  });
  if (!selection.engine) {
    /* Never record-and-lose: explain first, open Settings. */
    renderMessage(Voice.ERROR_MESSAGES[selection.code] || Voice.ERROR_MESSAGES.unknown, 'system');
    if ($('settings').classList.contains('hidden')) $('settingsBtn').click();
    return;
  }
  if (selection.engine === 'webspeech') startWebSpeech(settings.micLanguage);
  else startRecording(selection.engine);
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (webSpeechRec) {
    webSpeechCancelled = true; // onend restores the base text
    try { webSpeechRec.abort(); } catch (_) {
      inputEl.value = webSpeechBaseText; autoGrow(); resetMic();
    }
  } else if (micState === 'recording' || micState === 'requesting'
    || micState === 'stopping') stopRecording(true);
  else if (isChatsPanelOpen()) setChatsPanelOpen(false);
});

/* Local-model download progress from the main process. */
if (window.desktop && window.desktop.onLocalWhisperProgress) {
  window.desktop.onLocalWhisperProgress((progress) => {
    if (micState !== 'transcribing' || micEngineInUse !== 'local') return;
    if (progress.phase === 'downloading') {
      /* Percent + real MB ride in the timer slot (flex:none) so the
         ellipsis on the text can never truncate them at 400px.
         Percent is byte-honest since v0.4.6 (seeded model total). */
      const mb = progress.totalMB
        ? ` · ${progress.loadedMB || 0}/${progress.totalMB} MB` : '';
      setMicStatus('بينزّل نموذج السمع (مرة واحدة)…',
        { transcribing: true, timer: `${progress.percent}%${mb}` });
    } else if (progress.phase === 'loading' || progress.phase === 'ready') {
      setMicStatus('بيحوّل الكلام لنص محليًا…', { transcribing: true });
    }
  });
}

/* Settings: multi-brain list */
let draftBrains = [];
function brainCard(brain, idx) {
  const card = document.createElement('div');
  card.className = 'brain-card';
  card.innerHTML = `
    <div class="brain-head">
      <span class="brain-kind ${brain.kind}">${brain.kind === 'local' ? 'محلي · Offline' : 'سحابي · Online'}</span>
      <span class="brain-name" dir="auto"></span>
      <span class="brain-order">#${idx + 1}</span>
      <button type="button" class="mini-btn" data-act="up" title="قدّم في الأولوية">↑</button>
      <button type="button" class="mini-btn" data-act="down" title="أخّر في الأولوية">↓</button>
      <button type="button" class="mini-btn danger" data-act="remove" title="امسح العقل">×</button>
    </div>
    <label>الاسم<input data-f="name" type="text" dir="auto" /></label>
    <label>رابط الـAPI<input data-f="baseUrl" type="url" dir="ltr" /></label>
    <label>اسم النموذج<input data-f="model" type="text" dir="ltr" /></label>
    <label>مفتاح الـAPI ${brain.kind === 'local' ? '(مش محتاج مفتاح)' : ''}<input data-f="apiKey" type="password" dir="ltr" autocomplete="off" placeholder="${brain.kind === 'local' ? 'بدون مفتاح' : 'API key'}" /></label>`;
  card.querySelectorAll('input').forEach((inp) => { inp.value = brain[inp.dataset.f] || ''; });
  const nameEl = card.querySelector('.brain-name');
  nameEl.textContent = brain.name || '';
  nameEl.title = brain.name || '';
  card.addEventListener('input', (e) => {
    draftBrains[idx][e.target.dataset.f] = e.target.value.trim();
    if (e.target.dataset.f === 'name') { nameEl.textContent = e.target.value; nameEl.title = e.target.value; }
  });
  card.querySelectorAll('[data-act]').forEach((btn) => btn.addEventListener('click', () => {
    const act = btn.dataset.act;
    if (act === 'remove') draftBrains.splice(idx, 1);
    if (act === 'up' && idx > 0) [draftBrains[idx - 1], draftBrains[idx]] = [draftBrains[idx], draftBrains[idx - 1]];
    if (act === 'down' && idx < draftBrains.length - 1) [draftBrains[idx + 1], draftBrains[idx]] = [draftBrains[idx], draftBrains[idx + 1]];
    renderBrains();
  }));
  return card;
}
function renderBrains() {
  const list = $('brainsList');
  list.innerHTML = '';
  if (!draftBrains.length) list.innerHTML = '<p class="hint">لسه مفيش عقول. ضيف عقل سحابي مجاني أو عقل Ollama محلي من تحت.</p>';
  draftBrains.forEach((b, i) => list.appendChild(brainCard(b, i)));
}
$('addBrainBtn').addEventListener('click', () => {
  const preset = PRESETS[$('presetSelect').value] || PRESETS.custom;
  draftBrains.push({ name: preset.name, kind: preset.kind, baseUrl: preset.baseUrl, model: preset.model, apiKey: '' });
  renderBrains();
});
/* Mic language: full Whisper list (~100 languages), auto first.
   Options are built from voice.js so the list lives in one place. */
function syncMicSettings() {
  const s = loadSettings();
  const langSelect = $('micLanguage');
  if (langSelect.options.length !== Voice.LANGUAGES.length) {
    langSelect.innerHTML = '';
    for (const lang of Voice.LANGUAGES) {
      const option = document.createElement('option');
      option.value = lang.code;
      option.textContent = lang.code === 'auto' ? lang.label : `${lang.label} (${lang.code})`;
      langSelect.appendChild(option);
    }
  }
  langSelect.value = s.micLanguage;
  $('micEngine').value = s.micEngine;
  $('micQuality').value = s.micQuality;
  $('openBehavior').value = s.openBehavior;
}
$('micLanguage').addEventListener('change', (e) => {
  const s = loadSettings();
  s.micLanguage = Voice.normalizeLanguage(e.target.value);
  saveSettings(s);
});
$('micEngine').addEventListener('change', (e) => {
  const s = loadSettings();
  s.micEngine = Voice.normalizeMicEngine(e.target.value);
  saveSettings(s);
});
$('micQuality').addEventListener('change', (e) => {
  const s = loadSettings();
  s.micQuality = Voice.normalizeMicQuality(e.target.value);
  saveSettings(s);
});
$('openBehavior').addEventListener('change', (e) => {
  const s = loadSettings();
  s.openBehavior = Chats.normalizeOpenBehavior(e.target.value);
  saveSettings(s);
});
syncMicSettings();

$('settingsBtn').addEventListener('click', () => {
  const s = loadSettings();
  draftBrains = JSON.parse(JSON.stringify(s.brains));
  renderBrains();
  syncMicSettings();
  const nowHidden = $('settings').classList.toggle('hidden');
  document.body.classList.toggle('settings-open', !nowHidden);
  if (!nowHidden) setChatsPanelOpen(false);
});
$('saveSettings').addEventListener('click', () => {
  const s = loadSettings();
  s.brains = draftBrains.filter((b) => b.baseUrl || b.model || b.apiKey);
  s.micLanguage = Voice.normalizeLanguage($('micLanguage').value);
  s.micEngine = Voice.normalizeMicEngine($('micEngine').value);
  s.micQuality = Voice.normalizeMicQuality($('micQuality').value);
  s.openBehavior = Chats.normalizeOpenBehavior($('openBehavior').value);
  saveSettings(s);
  syncModeSelect();
  $('settings').classList.add('hidden');
  document.body.classList.remove('settings-open');
  renderMessage(`اتحفظت الإعدادات على جهازك: ${s.brains.length} عقل. اسألني أي حاجة دلوقتي.`, 'system');
});

/* Mode selector (header) + online/offline indicator */
function syncModeSelect() { $('headerMode').value = loadSettings().mode; }
$('headerMode').addEventListener('change', (e) => {
  const s = loadSettings(); s.mode = e.target.value; saveSettings(s);
});
function syncNetStatus() {
  const on = navigator.onLine;
  $('netDot').className = `net-dot ${on ? 'on' : 'off'}`;
  $('netLabel').textContent = on ? 'متصل' : 'غير متصل';
  document.querySelectorAll('.status-dot, .orb-dot').forEach((d) => { d.style.background = on ? '#2ee06f' : '#e5a13d'; });
}
window.addEventListener('online', () => { syncNetStatus(); renderMessage('رجع الإنترنت — العقول السحابية متاحة تاني.', 'system'); });
window.addEventListener('offline', () => { syncNetStatus(); renderMessage('الإنترنت قطع — هكمل بالعقل المحلي لو مضبوط.', 'system'); });
syncModeSelect();
syncNetStatus();
function syncSearchToggle() {
  $('searchToggle').setAttribute('aria-pressed', String(loadSettings().searchEnabled !== false));
}
$('searchToggle').addEventListener('click', () => {
  const s = loadSettings();
  s.searchEnabled = s.searchEnabled === false ? true : false;
  saveSettings(s);
  syncSearchToggle();
  renderMessage(s.searchEnabled ? 'البحث في المصادر مفعّل — الأسئلة المعلوماتية هتتحقق من مصادر موثوقة قبل الرد.' : 'البحث في المصادر متوقف — الردود من العقل مباشرة من غير تحقق.', 'system');
});
syncSearchToggle();

/* Collapse to floating avatar orb / close / drag window */
async function setCollapsed(collapsed) {
  $('panel').classList.toggle('hidden', collapsed);
  $('orb').classList.toggle('hidden', !collapsed);
  if (window.desktop && window.desktop.setCollapsed) {
    await window.desktop.setCollapsed(collapsed);
  }
}
$('collapseBtn').addEventListener('click', () => setCollapsed(true));
$('closeBtn').addEventListener('click', () => {
  if (window.desktop && window.desktop.quitApp) window.desktop.quitApp();
  else window.close();
});

/* Manual window drag for the floating orb only: it needs click-to-open
   plus drag-to-move, and -webkit-app-region: drag would swallow the
   click in the renderer. The panel header uses native OS dragging via
   -webkit-app-region: drag in CSS (v0.3.4) because manual IPC dragging
   made the window grow on Windows with display scaling above 100%.
   A plain orb click still works: movement under the threshold is a
   click; past it, it's a drag and the click is suppressed. Native
   image drag is disabled in CSS/HTML so the cursor never shows
   not-allowed. */
function makeDraggable(el, { onClick = null, ignore = null } = {}) {
  let startX = 0, startY = 0, lastX = 0, lastY = 0, dragging = false, moved = false;
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (ignore && e.target.closest(ignore)) return;
    dragging = true; moved = false;
    startX = lastX = e.screenX; startY = lastY = e.screenY;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    if (!moved && Math.hypot(e.screenX - startX, e.screenY - startY) < 5) return;
    if (!moved) { moved = true; document.body.classList.add('dragging'); }
    const dx = e.screenX - lastX, dy = e.screenY - lastY;
    lastX = e.screenX; lastY = e.screenY;
    if ((dx || dy) && window.desktop && window.desktop.moveWindowBy) {
      window.desktop.moveWindowBy(dx, dy);
    }
  });
  const finish = (e) => {
    if (!dragging) return;
    dragging = false;
    document.body.classList.remove('dragging');
    if (!moved && onClick) onClick(e);
    moved = false;
  };
  el.addEventListener('pointerup', finish);
  el.addEventListener('pointercancel', finish);
  el.addEventListener('dragstart', (e) => e.preventDefault());
}
makeDraggable($('orb'), { onClick: () => setCollapsed(false) });

/* Saved conversations UI (v0.3.2) */
function formatChatDate(ts) {
  try {
    return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(ts));
  } catch (_) {
    return new Date(ts).toLocaleString();
  }
}

function renderChatsList() {
  const saved = chatState.chats.filter((c) => c.messages.length > 0);
  $('chatsCount').textContent = String(saved.length);
  const list = $('chatsList');
  list.innerHTML = '';
  if (!saved.length) {
    list.innerHTML = '<p class="chats-empty">لسه مفيش محادثات محفوظة.<br />ابعت أول رسالة وهتتحفظ هنا تلقائيًا.</p>';
    return;
  }
  const sorted = [...saved].sort((a, b) => b.updatedAt - a.updatedAt);
  for (const chat of sorted) {
    const item = document.createElement('div');
    item.className = `chat-item${chat.id === activeChat.id ? ' active' : ''}`;
    item.setAttribute('role', 'button');
    item.tabIndex = 0;
    item.title = chat.title;
    const main = document.createElement('span');
    main.className = 'chat-item-main';
    const titleRow = document.createElement('span');
    titleRow.className = 'chat-item-title-row';
    const title = document.createElement('span');
    title.className = 'chat-item-title';
    title.dir = 'auto';
    title.textContent = chat.title;
    titleRow.appendChild(title);
    if (chat.id === activeChat.id) {
      const current = document.createElement('span');
      current.className = 'chat-current-badge';
      current.textContent = 'الحالية';
      titleRow.appendChild(current);
    }
    const date = document.createElement('span');
    date.className = 'chat-item-date';
    date.textContent = formatChatDate(chat.updatedAt);
    main.append(titleRow, date);
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'chat-item-del';
    del.textContent = '×';
    del.title = 'امسح المحادثة دي';
    del.setAttribute('aria-label', `امسح محادثة: ${chat.title}`);
    del.addEventListener('click', (e) => { e.stopPropagation(); deleteSavedChat(chat.id); });
    item.append(main, del);
    item.addEventListener('click', () => openChat(chat.id));
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openChat(chat.id); }
    });
    list.appendChild(item);
  }
}

function renderActiveChat() {
  messagesEl.innerHTML = '';
  if (!activeChat.messages.length) {
    messagesEl.innerHTML = `<div id="emptyHint" class="empty-hint">
        <img src="assets/icon.png" alt="" draggable="false" />
        <p>اسألني عن أي حاجة، بأي لغة.<br />مونتاج، جرافيك، PDF، كود، شرح، أو حالة جهازك.</p>
      </div>`;
  } else {
    for (const m of activeChat.messages) {
      renderMessage(m.text, m.role);
      if (m.role === 'assistant' && (m.sources?.length || m.confidence)) {
        renderSources(m.sources || [], m.confidence);
      }
    }
  }
  renderAgentChips();
  renderChatsList();
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

/* Side drawer (v0.4.6): slides in from the side, chat reflows
   beside it; selecting a conversation closes it (openChat). */
function setChatsPanelOpen(open) {
  const drawer = $('chatsPanel');
  drawer.setAttribute('aria-hidden', String(!open));
  drawer.inert = !open; // keep keyboard focus out while closed
  $('chatsToggle').setAttribute('aria-expanded', String(open));
  document.body.classList.toggle('chats-open', open);
  if (open) renderChatsList();
}
function isChatsPanelOpen() {
  return document.body.classList.contains('chats-open');
}

function syncChatControls() {
  sendBtn.disabled = sending;
  $('newChatBtn').disabled = sending;
  $('chatsToggle').disabled = sending;
  if (sending) setChatsPanelOpen(false);
}

function openChat(id) {
  if (sending) return;
  setChatsPanelOpen(false); // picking a chat closes the drawer
  if (id === activeChat.id) { inputEl.focus(); return; }
  const chat = chatState.chats.find((c) => c.id === id);
  if (!chat) return;
  activeChat = chat;
  chatState.activeId = chat.id;
  persistChats();
  renderActiveChat();
  inputEl.focus();
}

function startNewChat() {
  if (sending) return;
  setChatsPanelOpen(false);
  if (!activeChat.messages.length) { inputEl.focus(); return; } // already a fresh draft
  activeChat = Chats.createChat();
  chatState.activeId = activeChat.id;
  persistChats();
  renderActiveChat();
  inputEl.focus();
}

function deleteSavedChat(id) {
  if (sending) return;
  const wasActive = id === activeChat.id;
  Chats.deleteChat(chatState, id);
  if (wasActive) {
    const next = [...chatState.chats].sort((a, b) => b.updatedAt - a.updatedAt)[0];
    activeChat = next || Chats.createChat();
    chatState.activeId = activeChat.id;
  }
  persistChats();
  renderActiveChat();
}

$('newChatBtn').addEventListener('click', startNewChat);
$('chatsToggle').addEventListener('click', () => {
  if (sending) return;
  setChatsPanelOpen(!isChatsPanelOpen());
});

/* Library UI: add prompt, clear memories, export/import */
$('addPromptBtn').addEventListener('click', () => {
  const text = $('newPromptText').value.trim();
  if (!text) return;
  Library.addPrompt(promptLibrary, text);
  $('newPromptText').value = '';
  persistLibrary();
});
$('clearMemories').addEventListener('click', () => {
  if (!memories.length) return;
  if (!window.confirm('تمسح كل ذكرياتك الشخصية المحفوظة؟ ده مش هيتمسح من المحادثات نفسها.')) return;
  memories = [];
  persistLibrary();
});
$('exportBtn').addEventListener('click', () => {
  const data = Library.buildExport({
    chats: chatState.chats, memories, prompts: promptLibrary, settings: loadSettings(),
  });
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `nemo-export-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  renderMessage('اتصدّرت بياناتك في ملف JSON (محادثات + ذاكرة + برومبتات + إعدادات) من غير مفاتيح API.', 'system');
});
$('importInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch (_) {
    renderMessage('الاستيراد فشل: الملف مش JSON صالح. اختار ملف تصدير من Nemo.', 'system');
    return;
  }
  const problem = Library.validateExport(data);
  if (problem) {
    renderMessage(`الاستيراد فشل: ${problem}.`, 'system');
    return;
  }
  const chatsMerge = Library.mergeRecords(chatState.chats, data.chats || []);
  chatState.chats = chatsMerge.list;
  const memMerge = Library.mergeRecords(memories, data.memories || []);
  memories = memMerge.list;
  const promptMerge = Library.mergeRecords(promptLibrary, data.prompts || []);
  promptLibrary = promptMerge.list;
  const s = loadSettings();
  if (data.settings) {
    if (data.settings.mode) s.mode = data.settings.mode;
    if (data.settings.searchEnabled !== undefined) s.searchEnabled = data.settings.searchEnabled;
    if (data.settings.micLanguage !== undefined) s.micLanguage = Voice.normalizeLanguage(data.settings.micLanguage);
    if (data.settings.micEngine !== undefined) s.micEngine = Voice.normalizeMicEngine(data.settings.micEngine);
    if (data.settings.micQuality !== undefined) s.micQuality = Voice.normalizeMicQuality(data.settings.micQuality);
    if (data.settings.openBehavior !== undefined) s.openBehavior = Chats.normalizeOpenBehavior(data.settings.openBehavior);
    for (const b of data.settings.brains || []) {
      if (b.baseUrl && !s.brains.some((x) => x.baseUrl === b.baseUrl && x.model === b.model)) {
        s.brains.push({ ...b, apiKey: '' }); // keys are never imported
      }
    }
    saveSettings(s);
    syncModeSelect(); syncSearchToggle(); syncMicSettings();
  }
  persistChats(); persistLibrary(); renderActiveChat();
  renderMessage(`تم الاستيراد والدمج: ${chatsMerge.added + chatsMerge.updated} محادثة، ${memMerge.added + memMerge.updated} ذكرى، ${promptMerge.added + promptMerge.updated} برومبت. مفاتيح API مش بتتنقل — دخّلها تاني من الإعدادات لو ضفت عقول جديدة.`, 'system');
});
renderLibrary();

/* Open on a fresh New Chat (default) or the last conversation, per Settings */
renderActiveChat();
inputEl.focus();

/* Keyboard access for image upload label */
$('imageLabel').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    $('imageInput').click();
  }
});
