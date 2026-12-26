'use strict';

/* Nemo AI v0.3.2 — hybrid: cloud brain, local hands, saved chats.
   The cloud brain is any OpenAI-compatible chat API. Each user adds
   their own API key in Settings; no key is ever shipped in the code. */

const $ = (id) => document.getElementById(id);
const messagesEl = $('messages');
const inputEl = $('input');
const sendBtn = $('sendBtn');

const { PRESETS, selectBrains, askWithFallback, temperatureFor,
  visionBrains, detectOllamaVisionModel, probeOllamaVision, failureReasonCode,
  POLLINATIONS_VISION, resolveDynamicVisionModel, testBrain, missingPresets, tierForBaseUrl, setupUrlForBaseUrl } = window.NemoBrains;
const Thinking = window.NemoThinking;
const CodeAgent = window.NemoCodeAgent;
const Identity = window.NemoIdentity;
const Images = window.NemoImages;
const ImageGen = window.NemoImageGen;
const Video = window.NemoVideo;
const I18n = window.NemoI18n;
const Lang = window.NemoLang;
const Regen = window.NemoRegen;
const Intent = window.NemoIntent;
const Veo = window.NemoVeo;
const Tts = window.NemoTts;
const Docs = window.NemoDocuments;
const Reminders = window.NemoReminders;
const LocalVision = window.NemoLocalVision;
const Attach = window.NemoAttachments;
const Experts = window.NemoExperts;
const FileMaker = window.NemoFileMaker;
const Encyclopedia = window.NemoEncyclopedia;
const Simulations = window.NemoSimulations;
const Projects = window.NemoProjects;
const Languages = window.NemoLanguages;
const CodeReview = window.NemoCodeReview;
const AgentOS = window.NemoAgentOS;
const DeviceHealth = window.NemoDeviceHealth;
const DiskCleanup = window.NemoDiskCleanup;
const Relevance = window.NemoRelevance;
const EgyptCurricula = window.NemoEgyptCurricula;
const MathPhysics = window.NemoMathPhysics;
const Islamic = window.NemoIslamic;
const DatabaseCv = window.NemoDatabaseCv;
const Accountant = window.NemoAccountant;
const TaskEngine = window.NemoTaskEngine;
const Connectors = window.NemoConnectors;
const MemoryV2 = window.NemoMemoryV2;
const SafetyActions = window.NemoSafetyActions;
const MediaVerify = window.NemoMediaVerify;
/* Reply language (v0.5.1, Ahmed): every RESULT follows the language
   he typed/spoke in, independent of app UI language. rt() = result
   strings in the reply language; t() = UI chrome in app language.
   Deterministic notes exist in the 11 dictionary languages; other
   reply languages get English notes (brain replies still follow
   the input language exactly via the system-prompt instruction). */
let lastUserLang = null;
try { lastUserLang = localStorage.getItem('nemo_last_user_lang') || null; } catch (_) {}
let currentReplyLang = lastUserLang || 'ar';
let pendingMicLang = null;   // detected mic language for the next send
let pendingMicText = '';
function rt(key, params, lang) {
  const l = lang || currentReplyLang;
  return I18n.t(I18n.APP_LANGUAGES.includes(l) ? l : 'en', key, params);
}
function resolveReplyLang(text, regenCtx) {
  if (regenCtx && regenCtx.replyLang) {
    /* v0.6.1: pin currentReplyLang too — returning the lang without
       setting it let rt()/askBrain fall back to a stale/UI language,
       so ↻ sometimes switched language (Ahmed live). */
    currentReplyLang = regenCtx.replyLang;
    return regenCtx.replyLang;
  }
  let resolved;
  if (pendingMicLang && pendingMicText && text.includes(pendingMicText.trim().slice(0, 24))) {
    resolved = { lang: pendingMicLang, source: 'mic' };
  } else {
    resolved = Lang.resolve(text, lastUserLang);
  }
  pendingMicLang = null; pendingMicText = '';
  if (resolved.source !== 'default') {
    lastUserLang = resolved.lang;
    try { localStorage.setItem('nemo_last_user_lang', lastUserLang); } catch (_) {}
  }
  currentReplyLang = resolved.lang;
  return resolved.lang;
}
/* App UI language (v0.4.8): program language only — mic language and
   reply language stay independent. applyAppLanguage() flips
   html lang/dir (full mirroring via logical CSS properties: mic
   button, composer order, drawer side, header controls, message
   alignment all mirror) and re-renders every dynamic label. */
let appLang = 'ar';
function t(key, params) { return I18n.t(appLang, key, params); }
function agentName(agent, lang) { return lang ? rt(agent.nameKey, null, lang) : t(agent.nameKey); }

const AGENTS = [
  { id: 'image', nameKey: 'agentImage', persona: 'You are an image specialist: generation, OCR, QR decoding and image conversion. Verify generated images before sending.',
    keywords: ['ارسم', 'صورة', 'draw image', 'generate image', 'ocr'] },
  { id: 'device', nameKey: 'agentDevice', persona: 'You are a device diagnostics specialist. Explain system status clearly and suggest fixes.',
    keywords: ['حالة الجهاز', 'الجهاز', 'رام', 'ram', 'cpu', 'معالج', 'بطارية', 'battery', 'disk', 'ديسك', 'مساحة', 'device', 'system status', 'ordinateur', 'ordenador', 'gerät'] },
  { id: 'code', nameKey: 'agentCode', persona: CodeAgent.PERSONA,
    keywords: CodeAgent.CODE_KEYWORDS },
  { id: 'study', nameKey: 'agentStudy', persona: 'You are a patient tutor. Explain step by step with simple examples.',
    keywords: ['اشرح', 'explain', 'علمني', 'درس', 'مذاكرة', 'study', 'explique', 'explica', 'erkläre'] },
  { id: 'research', nameKey: 'agentResearch', persona: 'You are a research assistant. Summarize, compare, and structure information clearly.',
    keywords: ['ابحث', 'بحث', 'research', 'قارن', 'compare', 'لخص', 'summarize', 'recherche', 'investiga'] },
  { id: 'montage', nameKey: 'agentMontage', persona: 'You are a video editing and montage expert. Nemo edits attached video locally: trim, merge, speed, mute/replace audio, captions burn-in, text overlay, GIF, social resize, convert, compress. Plan edits shot by shot with exact settings.',
    keywords: ['مونتاج', 'montage', 'video edit', 'إيديتينج', 'editing', 'قص الفيديو', 'ترجمة الفيديو', 'subtitles', 'reel', 'ريلز'] },
  { id: 'graphics', nameKey: 'agentGraphics', persona: 'You are a graphic design and montage expert: composition, visual hierarchy, typography, color theory, social-media sizes (IG 1080x1080, story 1080x1920, YT thumb 1280x720, FB cover 1640x924), logos and posters. Nemo can generate/edit images, remove backgrounds, upscale, extract palettes, overlay text, collage and resize — verify every visual result before sending, never claim perfection.',
    keywords: ['جرافيك', 'graphic', 'تصميم', 'لوجو', 'logo', 'بوستر', 'poster', 'design', 'diseño', 'gestaltung'] },
  { id: 'documents', nameKey: 'agentDocuments', persona: 'You are a documents specialist: create structured documents and PDF-ready content, summarize files, and extract key points.',
    keywords: ['pdf', 'مستند', 'document', 'ملف', 'لخص الملف', 'تقرير', 'report', 'résumé'] },
  { id: 'video', nameKey: 'agentVideo', persona: 'You are a video specialist: Nemo generates animated videos (Veo with a Gemini key), searches web video, describes/summarizes/transcribes attached video, and edits locally (trim, merge, speed, captions, GIF, resize, convert). Verify generated video frames before sending, state actual duration, never claim free true text-to-video.',
    keywords: ['اعمل فيديو', 'إنشاء فيديو', 'create video', 'generate video', 'فيديو من نص', 'video prompt'] },
  { id: 'literature', nameKey: 'agentLiterature', persona: 'You are a literature and language expert: poetry, novels, rhetoric, literary analysis, and writing in any language.',
    keywords: ['أدب', 'literature', 'شعر', 'poetry', 'رواية', 'novel', 'بلاغة', 'قصيدة', 'poem', 'littérature', 'literatura', 'literatur'] },
  { id: 'science', nameKey: 'agentScience', persona: 'You are a science encyclopedia: physics, chemistry, biology, astronomy. Explain precisely with examples and units.',
    keywords: ['فيزياء', 'physics', 'كيمياء', 'chemistry', 'أحياء', 'biology', 'فلك', 'astronomy', 'علمي', 'science', 'ciencia', 'wissenschaft'] },
  { id: 'business', nameKey: 'agentBusiness', persona: 'You are a business and marketing expert: management, marketing, startups, sales, and strategy with practical steps.',
    keywords: ['تسويق', 'marketing', 'إدارة أعمال', 'business', 'مشروع تجاري', 'startup', 'مبيعات', 'sales', 'negocios', 'geschäft'] },
  { id: 'health', nameKey: 'agentHealth', persona: 'You provide general health information only, clearly state you are not a doctor, and advise seeing a professional for diagnosis or treatment.',
    keywords: ['صحة', 'health', 'طب', 'medicine', 'أعراض', 'symptoms', 'دواء', 'santé', 'salud', 'gesundheit'] },
  ...Experts.EXPERTS,
  /* Encyclopedia domains win id collisions (v0.7.2): math / law /
     accounting / engineering exist ONLY here now — the old base
     duplicates shadowed these personas via AGENTS.find(). */
  ...Encyclopedia.DOMAINS,
  { id: 'general', nameKey: 'agentGeneral', persona: 'You are a helpful personal assistant.',
    keywords: [] },
].filter((agent, i, all) => !all.slice(i + 1).some((a) => a.id === agent.id));

let attachedImage = null; // data URL
let lastImageInChat = null; // last generated/uploaded image (contextual edits)
let lastImageSubject = ''; // subject of last image (style-edit anchor)
let lastVisionDiag = ''; // exact vision-chain diagnosis for details
let lastVideoInChat = null; // last video blob/url (contextual style)
let lastMediaKind = null; // 'image' | 'video' — contextual style targets newest
let attachedImages = []; // all attached (collage)
let attachedFiles = []; // paperclip: ANY file [{id,file,kind,dataUrl,parsed}]
let attachedGeneric = []; // archive/code/unknown entries for send
let sending = false;
let lastSendCtx = null; // {text,image,images} for ↻ regenerate // chat switching/new/delete are locked while a reply is pending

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
  if (!ok) renderMessage(t('storageFullLibrary'), 'system');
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
  del.title = t('delete'); del.setAttribute('aria-label', t('deleteItem', { text }));
  del.addEventListener('click', (e) => { e.stopPropagation(); onDelete(); });
  item.append(span, del);
  return item;
}
function renderLibrary() {
  const memList = $('memoriesList');
  const promptList = $('promptsList');
  if (!memList || !promptList) return;
  memList.innerHTML = memories.length ? '' : `<p class="library-empty">${t('noMemories')}</p>`;
  for (const m of [...memories].reverse()) {
    memList.appendChild(libraryItem(m.text, () => {
      Library.deleteRecord(memories, m.id); persistLibrary();
    }));
  }
  promptList.innerHTML = promptLibrary.length ? '' : `<p class="library-empty">${t('noPrompts')}</p>`;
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
    renderMessage(t('storageFullChats'), 'system');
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
        name: preset.name || t('cloudBrainDefault'),
        kind: 'cloud',
        baseUrl: s.baseUrl || preset.baseUrl || '',
        model: s.model || '',
        apiKey: s.apiKey || '',
      });
    }
    s = { brains, mode: 'auto', openBehavior: s.openBehavior, appLanguage: s.appLanguage };
    saveSettings(s);
  }
  if (!s.mode) s.mode = 'auto';
  /* v0.6.2 (Ahmed): source search is ALWAYS ON — no toggle anywhere.
     A previously saved OFF (or an imported OFF) is migrated to ON and
     persisted, so existing users get search back after updating. */
  if (s.searchEnabled !== true) { s.searchEnabled = true; saveSettings(s); }
  s.micLanguage = window.NemoVoice.normalizeLanguage(s.micLanguage);
  s.micEngine = window.NemoVoice.normalizeMicEngine(s.micEngine);
  s.micQuality = window.NemoVoice.normalizeMicQuality(s.micQuality);
  s.openBehavior = Chats.normalizeOpenBehavior(s.openBehavior);
  s.appLanguage = I18n.normalizeAppLanguage(s.appLanguage);
  s.videoDuration = Video.clampDuration(s.videoDuration || 10, 10);
  s.voiceReply = s.voiceReply === 'on' ? 'on' : 'off';
  s.voiceSpeed = Math.min(1.4, Math.max(0.7, Number(s.voiceSpeed) || 1));
  s.voiceChoice = s.voiceChoice || '';
  s.thinkingMode = Thinking.normalizeMode(s.thinkingMode);
  return s;
}
function saveSettings(s) { localStorage.setItem('paa_settings', JSON.stringify(s)); }


/* Image download (v0.4.8): every image shown in chat — attached by
   the user today, assistant images if they ever appear — gets a
   small download button. Electron saves through a native dialog
   (main process); a plain browser falls back to an anchor download.
   Nemo does not generate images yet; this covers images in chat. */
async function downloadImage(dataUrl) {
  if (!Images.isImageDataUrl(dataUrl)) return;
  const filename = Images.downloadFilename(Images.dataUrlMime(dataUrl));
  if (window.desktop && window.desktop.saveImage) {
    try {
      const result = await window.desktop.saveImage({ dataUrl, filename, title: t('saveImageDialog') });
      if (result && result.ok) renderMessage(t('imageDownloaded', { filename: result.filename || filename }), 'system');
      else if (result && result.code !== 'cancelled') {
        renderMessage(t('imageDownloadFailed'), 'system');
      }
      return;
    } catch (_) { /* fall through to anchor download */ }
  }
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
function makeImageDownloadButton(dataUrl) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'attachment-download';
  btn.title = t('downloadImage');
  btn.setAttribute('aria-label', t('downloadImage'));
  btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 11 5 5 5-5"/><path d="M5 21h14"/></svg>';
  btn.addEventListener('click', () => downloadImage(dataUrl));
  return btn;
}

/* Rich message text (v0.7.4): fenced code blocks render as LTR
   isolated <pre> even inside Arabic RTL bubbles (Ahmed screenshot:
   code was scrambled by bidi). Inline `code` likewise. */
function appendLinkifiedText(parent, text) {
  const re = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/gi;
  let last = 0; let m;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
    let rawUrl = (m[2] || m[3]).replace(/[.,;!?\u061F\u060C]+$/u, '');
    while (rawUrl.endsWith(')') && (rawUrl.match(/\)/g) || []).length > (rawUrl.match(/\(/g) || []).length) {
      rawUrl = rawUrl.slice(0, -1);
    }
    const trailing = (m[2] || m[3]).slice(rawUrl.length);
    const url = /^www\./i.test(rawUrl) ? 'https://' + rawUrl : rawUrl;
    const a = document.createElement('a');
    a.className = 'chat-link'; a.href = url; a.dir = 'ltr';
    a.textContent = m[1] || rawUrl; a.title = url;
    a.addEventListener('click', (e) => {
      e.preventDefault();
      openBrowserTab(url); // exact link, never the start page
    });
    parent.appendChild(a);
    if (trailing) parent.appendChild(document.createTextNode(trailing));
    last = m.index + m[0].length;
  }
  if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
}

function appendInlineMarkdown(parent,text){
  const re=/\*\*\*(.+?)\*\*\*|(\*\*|__)(.+?)\2|(?<!\*)\*(?![\s0-9])([^\*\n]+?)(?<![\s0-9])\*(?!\*)|~~(.+?)~~/g;let last=0,m;
  while((m=re.exec(text))!==null){
    if(m.index>last)appendLinkifiedText(parent,text.slice(last,m.index));
    const el=document.createElement(m[5]?'s':(m[4]?'em':'strong'));
    appendLinkifiedText(el,m[1]||m[3]||m[4]||m[5]||'');parent.appendChild(el);last=m.index+m[0].length;
  }
  if(last<text.length)appendLinkifiedText(parent,text.slice(last));
}
function appendMarkdownBlocks(parent,text){
  const lines=String(text||'').split('\n');let list=null;
  const closeList=()=>{list=null;};
  lines.forEach((line,i)=>{
    const h=/^(#{1,6})\s+(.+)$/.exec(line);const li=/^\s*(?:[-*•]|\d+[.)])\s+(.+)$/.exec(line);
    if(h){closeList();const el=document.createElement('strong');el.className='md-heading';appendInlineMarkdown(el,h[2]);parent.appendChild(el);}
    else if(li){const want=/^\s*\d/.test(line)?'ol':'ul';if(!list||list.tagName.toLowerCase()!==want){list=document.createElement(want);list.className='md-list';parent.appendChild(list);}const item=document.createElement('li');appendInlineMarkdown(item,li[1]);list.appendChild(item);}
    else{closeList();appendInlineMarkdown(parent,line);}
    if(i<lines.length-1&&!li)parent.appendChild(document.createTextNode('\n'));
  });
}
function renderRichText(div, text) {
  div.textContent = '';
  const parts = String(text || '').split(/```([^\s`]*)\n?([\s\S]*?)```/gi);
  // split with 2 capture groups: [text, lang, code, text, lang, code...]
  for (let i = 0; i < parts.length; i += 1) {
    if (i % 3 === 1) continue; // lang group
    if (i % 3 === 2) {
      const lang = parts[i - 1] || 'code';
      const code = parts[i].replace(/\n$/, '');
      const wrap = document.createElement('div');
      wrap.className = 'code-wrap'; wrap.dir = 'ltr';
      const head = document.createElement('div'); head.className = 'code-head';
      const langEl = document.createElement('span');
      langEl.className = 'code-lang';
      const resolvedLang = Languages ? Languages.resolve(lang, code) : null;
      langEl.textContent = resolvedLang && resolvedLang.lang
        ? resolvedLang.lang.name : lang;
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button'; copyBtn.textContent = '📋 Copy';
      copyBtn.addEventListener('click', async () => {
        if (await copyPlainText(code)) { copyBtn.textContent = '✅'; showToast(rt('copiedToast')); }
      });
      const expandBtn = document.createElement('button');
      expandBtn.type = 'button'; expandBtn.textContent = '⛶';
      expandBtn.addEventListener('click', () => {
        previewContent('code.' + (lang === 'code' ? 'txt' : lang),
          new Blob([code], { type: 'text/plain' }), code);
      });
      head.append(langEl, copyBtn, expandBtn);
      /* v0.7.5: Run/Review/Clean on EVERY code block, any language. */
      const runBtn = document.createElement('button');
      runBtn.type = 'button'; runBtn.textContent = rt('runBtn');
      runBtn.addEventListener('click', () => executeCodeBlock({ lang, code }));
      const reviewBtn = document.createElement('button');
      reviewBtn.type = 'button'; reviewBtn.textContent = rt('reviewBtn');
      reviewBtn.addEventListener('click', () => openCodeReview({ lang, code }));
      const cleanBtn = document.createElement('button');
      cleanBtn.type = 'button'; cleanBtn.textContent = rt('cleanBtn');
      cleanBtn.addEventListener('click', () => openCodeReview({ lang, code }, { clean: true }));
      head.append(runBtn, reviewBtn, cleanBtn);
      const pre = document.createElement('pre');
      pre.className = 'code-block'; pre.dir = 'ltr';
      pre.textContent = code;
      wrap.append(head, pre);
      div.appendChild(wrap);
    } else if (parts[i]) {
      const inline = parts[i].split(/`([^`\n]+)`/g);
      inline.forEach((chunk, j) => {
        if (!chunk) return;
        if (j % 2 === 1) {
          const code = document.createElement('code');
          code.className = 'inline-code'; code.dir = 'ltr'; code.textContent = chunk;
          div.appendChild(code);
        } else appendMarkdownBlocks(div, chunk);
      });
    }
  }
  return div;
}
function renderMessage(text, kind = 'assistant', imageDataUrl = null, beforeEl = null, lang = null, media = null) {
  const hint = $('emptyHint');
  if (hint) hint.remove();
  const div = document.createElement('div');
  div.className = `msg msg-${kind}`;
  /* Bubble direction follows the MESSAGE language (v0.5.1), not the
     UI: Arabic reply in English UI is RTL, French reply in Arabic
     UI is LTR. */
  const msgLang = lang || (kind === 'user' ? (Lang.detect(text) || {}).lang : currentReplyLang);
  div.dir = msgLang ? Lang.dirFor(msgLang) : 'auto';
  if (msgLang) div.lang = msgLang;
  if (imageDataUrl) {
    const wrap = document.createElement('span');
    wrap.className = 'attachment-wrap';
    const img = document.createElement('img');
    img.className = 'attachment';
    img.src = imageDataUrl;
    img.alt = '';
    wrap.appendChild(img);
    wrap.appendChild(makeImageDownloadButton(imageDataUrl));
    div.appendChild(wrap);
  }
  if (media) {
    const wrap = document.createElement('span');
    wrap.className = 'attachment-wrap';
    const url = media.url || (media.blob ? URL.createObjectURL(media.blob) : '');
    if (media.type === 'video') {
      const vid = document.createElement('video');
      vid.className = 'attachment video-attachment';
      vid.controls = true; vid.playsInline = true; vid.preload = 'metadata';
      vid.src = url;
      wrap.appendChild(vid);
      const btn = makeMediaDownloadButton(media.blob, media.mime, 'nemo-video');
      if (!media.blob) btn.dataset.url = url;
      wrap.appendChild(btn);
    } else if (media.type === 'audio') {
      const aud = document.createElement('audio');
      aud.className = 'audio-attachment'; aud.controls = true; aud.src = url;
      wrap.appendChild(aud);
      wrap.appendChild(makeMediaDownloadButton(media.blob, media.mime, 'nemo-audio', 'downloadVideo'));
    } else if (media.type === 'image-blob') {
      const img = document.createElement('img');
      img.className = 'attachment'; img.src = url; img.alt = '';
      wrap.appendChild(img);
      wrap.appendChild(makeMediaDownloadButton(media.blob, media.mime, 'nemo-image'));
    } else {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'secondary-btn file-download';
      btn.textContent = `⬇ ${media.name || 'file'}`;
      btn.addEventListener('click', () => downloadBlob(media.blob, media.mime, 'nemo-file', media.name || 'nemo-file.txt'));
      wrap.appendChild(btn);
    }
    div.appendChild(wrap);
  }
  const textWrap = document.createElement('span');
  renderRichText(textWrap, text);
  div.appendChild(textWrap);
  if (beforeEl) messagesEl.insertBefore(div, beforeEl); else messagesEl.appendChild(div);
  smoothScrollToBottom();
  return div;
}

/* Render + save into the active chat. Images are saved as a
   '[صورة مرفقة]' note only — never base64 (localStorage quota). */
function addMessage(text, kind = 'assistant', imageDataUrl = null, beforeEl = null, lang = null, media = null) {
  const note = media && media.type === 'video' ? rt('attachedVideoNote', null, lang)
    : imageDataUrl ? rt('attachedImageNote', null, lang) : null;
  const savedText = note ? (text ? `${text}\n${note}` : note) : text;
  Chats.addMessage(activeChat, kind, savedText);
  if (imageDataUrl) { lastImageInChat = imageDataUrl; lastMediaKind = 'image'; }
  if (media && media.type === 'video' && (media.blob || media.url)) { lastVideoInChat = media; lastMediaKind = 'video'; }
  const div = renderMessage(text, kind, imageDataUrl, beforeEl, lang, media);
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
  convertWorkingBubbleToReply(div);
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
/* ↻ Regenerate (v0.5.0): under every Nemo reply. Re-runs the same
   original request (new seed/variation for images, self-verify
   again), replaces the reply in place + history, never duplicates
   the user message. Disabled while generating. */
/* v0.8.0 (Ahmed, critical): NEVER window.confirm — on Windows the
   native modal steals keyboard focus from this frameless,
   transparent, always-on-top window: mouse clicks still work but
   typing goes nowhere, even after New Chat. In-app modal instead;
   removed from the DOM on close so it can never block the composer. */
let activeNemoConfirmFinish = null;
function nemoConfirm(message, opts = {}) {
  /* Single instance: a prior confirm resolves false (never orphaned). */
  if (activeNemoConfirmFinish) activeNemoConfirmFinish(false);
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'nemo-confirm-backdrop';
    backdrop.dir = document.documentElement.dir || 'auto';
    const card = document.createElement('div');
    card.className = 'nemo-confirm-card';
    card.setAttribute('role', 'alertdialog');
    card.setAttribute('aria-modal', 'true');
    const text = document.createElement('p');
    text.className = 'nemo-confirm-text';
    text.textContent = message;
    const row = document.createElement('div');
    row.className = 'nemo-confirm-row';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'nemo-confirm-cancel';
    cancelBtn.textContent = opts.cancelLabel || t('confirmCancel');
    const yesBtn = document.createElement('button');
    yesBtn.type = 'button';
    yesBtn.className = 'nemo-confirm-yes' + (opts.danger === false ? '' : ' danger');
    yesBtn.textContent = opts.yesLabel || t('confirmYes');
    row.append(cancelBtn, yesBtn);
    card.append(text, row);
    backdrop.appendChild(card);
    document.body.appendChild(backdrop);
    let done = false;
    const finish = (value) => {
      if (done) return; done = true;
      if (activeNemoConfirmFinish === finish) activeNemoConfirmFinish = null;
      document.removeEventListener('keydown', onKey, true);
      backdrop.remove();
      resolve(value);
    };
    activeNemoConfirmFinish = finish;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopImmediatePropagation(); finish(false);
      } else if (e.key === 'Tab') {
        /* Focus trap: cycle Cancel/Yes only, never behind the modal. */
        e.preventDefault(); e.stopImmediatePropagation();
        const next = document.activeElement === yesBtn ? cancelBtn : yesBtn;
        next.focus();
      } else if (e.key === 'Enter' && document.activeElement === yesBtn) {
        e.preventDefault(); e.stopImmediatePropagation(); finish(true);
      } else if (e.key === 'Enter' && document.activeElement === cancelBtn) {
        e.preventDefault(); e.stopImmediatePropagation(); finish(false);
      }
      /* Enter anywhere else does nothing: never a destructive default. */
    };
    document.addEventListener('keydown', onKey, true);
    cancelBtn.addEventListener('click', () => finish(false));
    yesBtn.addEventListener('click', () => finish(true));
    backdrop.addEventListener('pointerdown', (e) => { if (e.target === backdrop) finish(false); });
    /* Safe default focus, synchronously + visible ring class. */
    const first = opts.danger === false ? yesBtn : cancelBtn;
    first.classList.add('nemo-confirm-default');
    first.focus();
  });
}
/* Hard guarantee the composer can receive typing: clear menus that
   could intercept, re-enable, ask main to refocus the OS window +
   webContents, then focus. Never removes a live confirm backdrop
   directly (cancels it via its resolver), never steals focus from
   an open Settings surface. */
function ensureComposerFocusable(opts = {}) {
  if (activeNemoConfirmFinish) activeNemoConfirmFinish(false);
  document.querySelectorAll('.ctx-menu').forEach((el) => el.remove());
  if (opts.closeMenus !== false) {
    const menu = $('hamburgerMenu'); if (menu) menu.classList.add('hidden');
    ['attachMenu', 'newTabMenu'].forEach((id) => { const el = $(id); if (el) el.classList.add('hidden'); });
  }
  if (opts.closeDrawer && typeof setChatsPanelOpen === 'function'
      && document.body.classList.contains('chats-open')) setChatsPanelOpen(false);
  inputEl.disabled = false;
  inputEl.readOnly = false;
  inputEl.removeAttribute('disabled');
  inputEl.removeAttribute('readonly');
  let node = inputEl;
  while (node && node !== document.body) { if (node.inert) node.inert = false; node = node.parentElement; }
  if (window.desktop && window.desktop.focusWindow) {
    try { window.desktop.focusWindow(); } catch (_) {}
  }
  try { window.focus(); } catch (_) {}
  const settingsOpen = !$('settings').classList.contains('hidden');
  if (!settingsOpen) inputEl.focus({ preventScroll: true });
}
function showToast(msg) {
  let el = document.getElementById('nemoToast');
  if (!el) { el = document.createElement('div'); el.id = 'nemoToast'; el.className = 'nemo-toast';
    document.body.appendChild(el); }
  el.textContent = msg; el.classList.add('show');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 1600);
}
async function copyPlainText(text) {
  /* Main-process clipboard first (v0.6.1): renderer clipboard APIs
     are unreliable/blocked in Electron file://. */
  if (window.desktop && window.desktop.writeClipboardText) {
    try { await window.desktop.writeClipboardText(text); return true; } catch (_) {}
  }
  try { await navigator.clipboard.writeText(text); return true; }
  catch (_) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (_) {}
    ta.remove(); return ok;
  }
}
const REPLY_ACTION_ICONS = {
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/></svg>',
  regen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 3v5h-5"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4"/><path d="m7 8 5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.7" fill="currentColor" stroke="none"/></svg>',
  listen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4H4Z"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M18.5 6.5a8 8 0 0 1 0 11"/></svg>',
  stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2"/></svg>',
  download: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11"/><path d="m7 11 5 5 5-5"/><path d="M5 21h14"/></svg>',
  select: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14"/><path d="M5 12h10"/><path d="M5 19h14"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><path d="m6.5 7 1 13h9l1-13"/><path d="M10 11v6M14 11v6"/></svg>',
};
function makeReplyAction(icon, label, tooltip, className = '') {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `reply-action-btn ${className}`.trim();
  btn.title = tooltip;
  btn.setAttribute('aria-label', tooltip);
  const iconEl = document.createElement('span');
  iconEl.className = 'reply-action-icon';
  iconEl.innerHTML = REPLY_ACTION_ICONS[icon] || '';
  const labelEl = document.createElement('span');
  labelEl.className = 'reply-action-label';
  labelEl.textContent = label;
  btn.append(iconEl, labelEl);
  return btn;
}
function attachRegenerate(div) {
  if (!div || div.dataset.regen) return;
  div.dataset.regen = '1';
  const ctx = lastSendCtx ? { ...lastSendCtx } : null;
  const lang = div.lang || currentReplyLang;
  const row = document.createElement('div');
  row.className = 'regen-row reply-actions';
  row.dir = Lang.dirFor(lang);
  const replyText = () => (div.innerText || div.textContent || '').trim();

  /* Clear labeled actions (v0.7.6, Ahmed): icon + word, never a
     mystery glyph. Labels/tooltips follow the reply language. */
  const copyBtn = makeReplyAction('copy', rt('replyCopy', null, lang),
    rt('copyReply', null, lang), 'copy-btn');
  copyBtn.addEventListener('click', async () => {
    if (await copyPlainText(replyText())) showToast(rt('copiedToast', null, lang));
  });
  row.appendChild(copyBtn);

  let regenBtn = null;
  if (ctx) {
    regenBtn = makeReplyAction('regen', rt('regenerate', null, lang),
      rt('regenerate', null, lang), 'regen-action-btn');
    regenBtn.addEventListener('click', async () => {
      if (sending) return;
      regenBtn.disabled = true;
      const msgs = activeChat.messages;
      const clickedText = (div.textContent || '').trim();
      let removed = false;
      for (let i = msgs.length - 1; i >= 0; i -= 1) {
        if (msgs[i].role === 'assistant' && clickedText
            && (msgs[i].text || '').includes(clickedText.slice(0, 60))) {
          msgs.splice(i, 1); removed = true; break;
        }
      }
      if (!removed) {
        for (let i = msgs.length - 1; i >= 0; i -= 1) {
          if (msgs[i].role === 'assistant') { msgs.splice(i, 1); break; }
        }
      }
      persistChats();
      row.remove(); div.remove();
      ctx.webIndex = (ctx.webIndex || 0) + 1;
      ctx.previousReply = clickedText;
      ctx.regenCount = (ctx.regenCount || 0) + 1;
      await handleSend(ctx.text, ctx);
    });
    row.appendChild(regenBtn);
  }

  const shareBtn = makeReplyAction('share', rt('replyShare', null, lang),
    rt('shareReply', null, lang), 'share-btn');
  const shareReply = async () => {
    const text = replyText();
    if (navigator.share) {
      try { await navigator.share({ text }); return; } catch (err) { if (err && err.name === 'AbortError') return; }
    }
    if (text && await copyPlainText(text)) showToast(rt('copiedToast', null, lang));
  };
  shareBtn.addEventListener('click', shareReply);
  row.appendChild(shareBtn);

  const moreWrap = document.createElement('span');
  moreWrap.className = 'reply-more-wrap';
  const moreBtn = makeReplyAction('more', rt('replyMore', null, lang),
    rt('moreReply', null, lang), 'more-btn');
  moreBtn.setAttribute('aria-haspopup', 'menu');
  moreBtn.setAttribute('aria-expanded', 'false');
  const menu = document.createElement('div');
  menu.className = 'reply-more-menu hidden';
  menu.setAttribute('role', 'menu');
  menu.dir = Lang.dirFor(lang);

  const closeMenu = () => {
    menu.classList.add('hidden');
    moreBtn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outsideMenu, true);
    document.removeEventListener('keydown', menuKeys, true);
  };
  const outsideMenu = (event) => {
    if (!moreWrap.contains(event.target)) closeMenu();
  };
  const menuKeys = (event) => {
    if (event.key === 'Escape') { closeMenu(); moreBtn.focus(); }
  };
  const addMenuItem = (icon, labelKey, tooltipKey, action, extraClass = '') => {
    const item = makeReplyAction(icon, rt(labelKey, null, lang),
      rt(tooltipKey || labelKey, null, lang), `reply-menu-item ${extraClass}`.trim());
    item.setAttribute('role', 'menuitem');
    item.addEventListener('click', async () => { closeMenu(); await action(item); });
    menu.appendChild(item);
    return item;
  };

  /* Three-dot menu (Ahmed): Share + Delete message + more actions. */
  addMenuItem('share', 'replyShare', 'shareReply', shareReply);
  let listenItem;
  const setListenState = (speaking) => {
    if (!listenItem) return;
    listenItem.querySelector('.reply-action-icon').innerHTML =
      REPLY_ACTION_ICONS[speaking ? 'stop' : 'listen'];
    listenItem.querySelector('.reply-action-label').textContent =
      rt(speaking ? 'replyStop' : 'replyListen', null, lang);
    const tooltip = rt(speaking ? 'stopSpeaking' : 'speakReply', null, lang);
    listenItem.title = tooltip;
    listenItem.setAttribute('aria-label', tooltip);
  };
  listenItem = addMenuItem('listen', 'replyListen', 'speakReply', async () => {
    if (Tts.isSpeaking()) { Tts.stop(); setListenState(false); return; }
    const st = loadSettings();
    setListenState(true);
    try {
      await Tts.speak(replyText(), {
        lang, rate: st.voiceSpeed, voiceURI: st.voiceChoice || undefined,
        onEnd: () => setListenState(false),
        onError: () => setListenState(false),
      });
    } catch (_) { setListenState(false); }
  });
  addMenuItem('download', 'downloadReply', 'downloadReply', async () => {
    downloadBlob(new Blob([replyText()], { type: 'text/plain;charset=utf-8' }),
      'text/plain', 'nemo-reply', 'nemo-reply.txt');
  });
  addMenuItem('select', 'selectReply', 'selectReply', async () => {
    const range = document.createRange();
    range.selectNodeContents(div);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });

  const divider = document.createElement('div');
  divider.className = 'reply-menu-divider';
  divider.setAttribute('role', 'separator');
  menu.appendChild(divider);
  addMenuItem('trash', 'deleteReply', 'deleteReply', async () => {
    if (!(await nemoConfirm(rt('confirmDeleteReply', null, lang), { yesLabel: rt('confirmYes', null, lang), cancelLabel: rt('confirmCancel', null, lang) }))) { ensureComposerFocusable(); return; }
    const text = replyText();
    const msgs = activeChat && activeChat.messages ? activeChat.messages : [];
    for (let i = msgs.length - 1; i >= 0; i -= 1) {
      if (msgs[i].role === 'assistant' && text
          && (msgs[i].text || '').includes(text.slice(0, 60))) {
        msgs.splice(i, 1);
        break;
      }
    }
    persistChats();
    const sources = row.nextElementSibling;
    if (sources && sources.classList.contains('sources')) sources.remove();
    row.remove();
    div.remove();
    ensureComposerFocusable({ closeMenus: false });
    showToast(rt('deletedReply', null, lang));
  }, 'reply-menu-danger');

  moreBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    const opening = menu.classList.contains('hidden');
    document.querySelectorAll('.reply-more-menu:not(.hidden)').forEach((other) => {
      if (other !== menu) other.classList.add('hidden');
    });
    if (!opening) { closeMenu(); return; }
    setListenState(Tts.isSpeaking());
    menu.classList.remove('hidden', 'open-down');
    const listTop = messagesEl ? messagesEl.getBoundingClientRect().top : 0;
    if (menu.getBoundingClientRect().top < listTop + 8) menu.classList.add('open-down');
    moreBtn.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', outsideMenu, true);
    document.addEventListener('keydown', menuKeys, true);
    const first = menu.querySelector('button');
    if (first) first.focus();
  });
  moreWrap.append(moreBtn, menu);
  row.appendChild(moreWrap);

  if (loadSettings().voiceReply === 'on' && !div.dataset.autoSpoken) {
    div.dataset.autoSpoken = '1';
    const st = loadSettings();
    Tts.speak(replyText(), { lang, rate: st.voiceSpeed,
      voiceURI: st.voiceChoice || undefined }).catch(() => {});
  }
  div.after(row);
}

/* ▶ Run code (v0.7.5): any language, output in terminal tab,
   errors open the review panel with where + fix suggestion. */
function attachRunCode(div, text) {
  if (div.querySelector('.code-wrap')) return; // header buttons already there
  const blocks = Experts.extractCodeBlocks(text);
  if (!blocks.length || !window.desktop || !window.desktop.runCode) return;
  const row = document.createElement('div'); row.className = 'regen-row';
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'regen-btn';
  btn.textContent = '▶ Run';
  btn.addEventListener('click', async () => {
    btn.disabled = true; btn.textContent = '⏳';
    const result = await executeCodeBlock(blocks[0]);
    const out = document.createElement('pre');
    out.className = 'code-output'; out.dir = 'ltr';
    out.textContent = (result.ok ? '✅ ' : '❌ ')
      + (result.output || '') + (result.error ? '\n' + result.error : '')
      + (result.guidance ? '\n' + result.guidance : '');
    row.after(out);
    btn.disabled = false; btn.textContent = '▶ Run';
    smoothScrollToBottom();
  });
  row.appendChild(btn);
  div.after(row);
}

/* Settle the plan card honestly (review round 1): only an actual
   produced+verified result checks every step. Demo/no-brain and
   failure replies settle 'failed' (execute marked !, verify and
   summary stay open); produced-but-unverified settles 'open'. */
function settleActivePlan(outcome, reason) {
  const ap = window.__nemoActivePlan;
  if (!ap || ap.run.status !== 'running') return;
  TaskEngine.finishRun(ap.run, outcome || 'done', reason);
  updatePlanCard(ap.el, ap.run);
  window.__nemoActivePlan = null;
}
function finalizeAssistant(div, text, meta = null, lang = null, opts = null) {
  settleActivePlan((opts && opts.plan) || 'done', opts && opts.reason);
  convertWorkingBubbleToReply(div);
  div.classList.remove('typing', 'streaming');
  renderRichText(div, text);
  const l = lang || currentReplyLang;
  div.dir = Lang.dirFor(l); div.lang = l;
  Chats.addMessage(activeChat, 'assistant', text, Date.now(), meta);
  persistChats();
  if (meta && (meta.sources?.length || meta.confidence)) renderSources(meta.sources || [], meta.confidence, l);
  attachRegenerate(div);
  attachRunCode(div, text);
  smoothScrollToBottom();
}

/* Sources + qualitative confidence under a reply, as floating
   chips (v0.4.1): confidence chip first, then one pill per source
   with the site name — in the message flow under the reply, never
   an overlay. Built with DOM text nodes only (no HTML injection
   from search results); links open in the system browser, https
   only. Full title stays in the tooltip / aria-label. */
function renderSources(sources, confidenceLevel, lang = null) {
  const Search = window.NemoSearch;
  const computed = Search.confidenceFor(sources);
  const conf = confidenceLevel
    ? { level: confidenceLevel, detailCode: computed.detailCode }
    : computed;
  const confLabel = rt(conf.level === 'high' ? 'confidenceHigh'
    : conf.level === 'medium' ? 'confidenceMedium' : 'confidenceUnverified', null, lang);
  const confDetail = rt(conf.detailCode === 'multi' ? 'confidenceDetailMulti'
    : conf.detailCode === 'limited' ? 'confidenceDetailLimited'
    : conf.detailCode === 'single' ? 'confidenceDetailSingle' : 'confidenceDetailNone', null, lang);
  const box = document.createElement('div');
  box.className = 'sources';
  box.setAttribute('aria-label', sources.length ? rt('sources', null, lang) : rt('verification', null, lang));
  const row = document.createElement('div');
  row.className = 'sources-chips';
  const badge = document.createElement('span');
  badge.className = `confidence confidence-${conf.level}`;
  badge.textContent = confLabel;
  badge.title = confDetail;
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
    btn.setAttribute('aria-label', `${rt('sourceN', { n: i + 1, name: src.source || domain }, lang)} — ${src.title || domain}`);
    const num = document.createElement('span'); num.className = 'source-num'; num.textContent = `${i + 1}`;
    const name = document.createElement('span'); name.className = 'source-name'; name.dir = 'auto';
    name.textContent = src.source || domain;
    btn.append(num, name);
    /* Domain shows only when there is no friendly site name;
       otherwise it stays in the tooltip so chips stay compact
       enough to float side by side. */
    btn.addEventListener('click', () => {
      openBrowserTab(src.url);
    });
    row.appendChild(btn);
  });
  box.appendChild(row);
  if (confDetail) {
    const hint = document.createElement('p');
    hint.className = 'sources-hint';
    hint.textContent = confDetail;
    box.appendChild(hint);
  }
  messagesEl.appendChild(box);
  smoothScrollToBottom();
  return box;
}

/* Agents row removed (v0.7.4, Ahmed): routing stays automatic in
   the background, no chips row and no manager-created messages. */
function renderAgentChips() {}
function spawnAgentChip(agent) {
  Chats.noteAgent(activeChat, agent.id);
  return false;
}

function routeAgent(text) {
  if (Video.detectVideoIntent(text, { hasVideo: !!attachedVideo })) return AGENTS.find((a) => a.id === 'video');
  if (ImageGen.detectImageIntent(text)) return AGENTS.find((a) => a.id === 'image');
  /* Encyclopedia first (v0.7.2): curriculum priority when a school
     level (or country + curriculum wording) is detected over the
     subject; ة/ه-normalized keyword matching inside routeDomain /
     matchesKeyword («المادة الفعالة» -> Medicine). */
  const domain = Encyclopedia.routeDomain(text, CodeAgent.matchesKeyword);
  if (domain) return AGENTS.find((a) => a.id === domain.id);
  const expert = Experts.routeExpert(text, CodeAgent.matchesKeyword);
  if (expert) return AGENTS.find((a) => a.id === expert.id);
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
      rt('deviceOs', { value: s.platform }),
      rt('deviceName', { value: s.hostname }),
      rt('deviceCpu', { cpu: s.cpu, cores: s.cores }),
      rt('deviceRam', { free: s.ramFreeGB, total: s.ramTotalGB }),
    ];
    if (s.disk) lines.push(rt('deviceDisk', { free: s.disk.freeGB, total: s.disk.totalGB }));
    lines.push(rt('deviceUptime', { hours: s.uptimeHours }));
    return lines.join('\n');
  }
  // Browser demo fallback (real values the browser exposes)
  const lines = [
    rt('devicePlatform', { value: navigator.platform || rt('unknown') }),
    rt('deviceCores', { value: navigator.hardwareConcurrency || rt('unknown') }),
  ];
  if (navigator.deviceMemory) lines.push(rt('deviceRamApprox', { value: navigator.deviceMemory }));
  lines.push(rt('deviceLanguage', { value: navigator.language }));
  lines.push(rt('deviceInternet', { value: navigator.onLine ? rt('netConnected') : rt('netDisconnected') }));
  lines.push(rt('deviceBrowserNote'));
  return lines.join('\n');
}


/* v0.9.1 device health ON DEMAND (Ahmed): only when he asks
   («عرفني حالة الجهاز / الرامات / CPU»). Permission is requested
   first, stored by main, revocable in Settings → General. No
   permanent dashboard and no background polling, ever. */
async function ensureHealthPermission() {
  if (!window.desktop || !desktop.deviceHealth) return false;
  try {
    const cur = await desktop.deviceHealthPermission({});
    if (cur && cur.granted) return true;
  } catch (_) {}
  const ok = await nemoConfirm(rt('healthPermissionPrompt'),
    { yesLabel: rt('healthAllow'), danger: false });
  if (!ok) return false;
  try { await desktop.deviceHealthPermission({ granted: true }); } catch (_) {}
  syncHealthToggle();
  return true;
}
async function deviceHealthReply() {
  if (!(await ensureHealthPermission())) return rt('healthPermissionDenied');
  const r = await desktop.deviceHealth();
  if (!r || !r.ok) return rt('healthFailed', { reason: (r && r.error) || 'unknown' });
  return DeviceHealth.formatReport(r.metrics, currentReplyLang);
}
/* v0.9.3 disk cleanup follow-up (Ahmed): «المساحة قليلة عاوز حل»
   gets cleanup analysis + safe cleanup after explicit confirmation,
   never specs. Personal files are review-only. */
async function diskCleanupReply() {
  if (!window.desktop || !desktop.diskCleanupAnalyze) return rt('healthFailed', { reason: 'desktop-only' });
  if (!(await ensureHealthPermission())) return rt('healthPermissionDenied');
  const analysis = await desktop.diskCleanupAnalyze();
  if (!analysis || !analysis.ok) return rt('healthFailed', { reason: (analysis && analysis.error) || 'unknown' });
  const text = DiskCleanup.formatAnalysis(analysis, currentReplyLang);
  const safe = (analysis.safeCandidates || []).filter((c) => c.bytes > 0);
  if (!safe.length) return text;
  const ok = await nemoConfirm(DiskCleanup.confirmText(analysis, currentReplyLang),
    { yesLabel: DiskCleanup.labels(currentReplyLang).yes, danger: true });
  if (!ok) return text + '\n\n' + DiskCleanup.labels(currentReplyLang).cancelled;
  const result = await desktop.diskCleanupRun({
    planId: analysis.planId, ids: safe.map((c) => c.id), confirmed: true,
  });
  if (!result || !result.ok) return text + '\n\n' + rt('healthFailed', { reason: (result && result.error) || 'unknown' });
  return text + '\n\n' + DiskCleanup.formatResult(result, currentReplyLang);
}
async function syncHealthToggle() {
  const el = $('deviceHealthToggle');
  if (!el || !window.desktop || !desktop.deviceHealthPermission) return;
  try { const cur = await desktop.deviceHealthPermission({}); el.checked = !!(cur && cur.granted); } catch (_) {}
}

async function askBrain(agent, userText, imageDataUrl, priorHistory, onToken, sourceContext = '', corrective = false, brainsOverride = null, replyLang = null, tinyImageDataUrl = null, regenOpts = null, thinkOpts = null) {
  const s = loadSettings();
  /* v0.8.1 smarter thinking: route by complexity, plan/verify/
     consensus by mode, compact long history. Only for real chat
     turns (thinkOpts.enabled) — internal tool calls stay single-pass. */
  const thinkEnabled = !!(thinkOpts && thinkOpts.enabled && !imageDataUrl && !corrective);
  const routedBrains = thinkEnabled
    ? Thinking.routeBrains(brainsOverride || s.brains, {
        mode: s.thinkingMode,
        complexity: Thinking.complexityOf(userText, agent.id).level,
        brainMode: s.mode, online: navigator.onLine })
    : (brainsOverride || s.brains);
  const thinkPlan = thinkEnabled
    ? Thinking.planFor(userText, agent.id, s.thinkingMode, routedBrains.length)
    : null;
  if (thinkEnabled) priorHistory = Thinking.compactHistory(priorHistory, 6);
  const thinkStatus = (key) => { if (thinkOpts && thinkOpts.onStatus) thinkOpts.onStatus(key); };
  let planText = '';
  if (thinkPlan && thinkPlan.plan && routedBrains.length) {
    thinkStatus('planning');
    try {
      const pr = await askWithFallback({ brains: routedBrains, mode: s.mode,
        online: navigator.onLine, stream: false, onToken: null,
        fetchFn: (url, opts) => fetch(url, opts),
        buildBody: (brain) => ({ model: brain.model, temperature: 0.2, max_tokens: 350,
          messages: [{ role: 'user', content: Thinking.planPrompt(userText,
            Lang.nameFor(replyLang || currentReplyLang)) }] }) });
      planText = pr.text || '';
    } catch (_) { planText = ''; }
    thinkStatus('thinking');
  }
  /* v0.4.7: strong identity/honesty system prompt (name pinned to
     Nemo AI/نيمو, real capabilities only, clean same-language
     replies). The Code Agent keeps its terse formats. `corrective`
     adds the anti-garble rewrite instruction for the one retry. */
  const system = Identity.buildSystemPrompt({
    persona: agent.persona,
    agentId: agent.id,
    corrective,
    languageInstruction: Lang.instructionFor(replyLang || currentReplyLang),
    memoryContext: Library.memoryContext(
      MemoryV2.rankCrossChat(memories, chatState.chats, userText, 10)
        .map((r) => ({ text: r.text })))
      + MemoryV2.projectContextFor(loadProjectContexts(), userText)
        .map((pc) => '\n[Project: ' + pc.project + '] ' + pc.notes.join(' | ')).join(''),
    sourceContext,
  }) + '\n\n' + Relevance.instruction() + (planText ? '\n\nInternal plan to follow (do not repeat it verbatim):\n' + planText : '') + (regenOpts ? '\n\n' + Regen.variationInstruction(
    Lang.nameFor(replyLang || currentReplyLang), regenOpts.previousReply, regenOpts.strong) : '');
  const isVision = !!imageDataUrl;
  const effectiveBrains=isVision?(routedBrains||[]).filter(b=>b&&b.vision):routedBrains;
  if(isVision&&!effectiveBrains.length){const e=new Error('no-vision-model');e.code='no-vision-model';e.attempts=[];throw e;}
  let result = await askWithFallback({
    /* Vision queue is pre-built (vision models only); askWithFallback
       still applies mode/online filtering on top of it. */
    brains: effectiveBrains, mode: s.mode, online: navigator.onLine,
    /* v0.4.10: vision requests are NOT streamed — Groq scout
       rejected Ahmed's streamed, history-laden payload with a 400.
       Minimal clean payload below; reply reveals after completion. */
    onToken: isVision ? null : onToken, stream: !isVision,
    fetchFn: (url, opts) => fetch(url, opts),
    buildBody: (brain) => {
      if (isVision && brain.vision) {
        return { model: brain.model, max_completion_tokens: 1024, messages: [
          { role: 'system', content: system },
          { role: 'user', content: [
            { type: 'text', text: userText || `Describe this image in ${Lang.nameFor(replyLang || currentReplyLang)}.` },
            { type: 'image_url', image_url: { url: (brain.noKey && tinyImageDataUrl) ? tinyImageDataUrl : imageDataUrl } }] },
        ] };
      }
      return { model: brain.model,
        temperature: regenOpts ? Regen.regenTemperature(agent.id, regenOpts.strong)
          : thinkPlan ? thinkPlan.temperature
          : temperatureFor(agent.id, corrective), messages: [
        { role: 'system', content: system }, ...priorHistory,
        { role: 'user', content: userText || `Describe this image in ${Lang.nameFor(replyLang || currentReplyLang)}.` }] };
    },
  });
  /* Self-check / multi-brain consensus for hard tasks (v0.8.1).
     Any failure keeps the original streamed answer. */
  if (thinkPlan && (thinkPlan.verify || thinkPlan.consensus) && result && result.text) {
    try {
      if (thinkPlan.consensus) {
        thinkStatus('consensus');
        const others = routedBrains.filter((b) => b !== result.brain
          && (b.baseUrl !== result.brain.baseUrl || b.model !== result.brain.model));
        if (others.length) {
          const second = await askWithFallback({ brains: others, mode: s.mode,
            online: navigator.onLine, stream: false, onToken: null,
            fetchFn: (url, opts) => fetch(url, opts),
            buildBody: (brain) => ({ model: brain.model,
              temperature: thinkPlan.temperature, messages: [
                { role: 'system', content: system }, ...priorHistory,
                { role: 'user', content: userText }] }) });
          const synth = await askWithFallback({ brains: routedBrains, mode: s.mode,
            online: navigator.onLine, stream: false, onToken: null,
            fetchFn: (url, opts) => fetch(url, opts),
            buildBody: (brain) => ({ model: brain.model, temperature: 0.2,
              messages: [{ role: 'user', content: Thinking.consensusPrompt(userText,
                result.text, second.text, Lang.nameFor(replyLang || currentReplyLang)) }] }) });
          if (synth.text) {
            result = { ...synth, attempts: [...(result.attempts || []), ...(synth.attempts || [])] };
            if (onToken) onToken(result.text, result.text, result.brain);
          }
        }
      } else if (thinkPlan.verify) {
        thinkStatus('verifying');
        const vr = await askWithFallback({ brains: routedBrains, mode: s.mode,
          online: navigator.onLine, stream: false, onToken: null,
          fetchFn: (url, opts) => fetch(url, opts),
          buildBody: (brain) => ({ model: brain.model, temperature: 0.1,
            messages: [{ role: 'user', content: Thinking.verifyPrompt(userText,
              result.text, Lang.nameFor(replyLang || currentReplyLang)) }] }) });
        const verdict = Thinking.parseVerify(vr.text);
        if (!verdict.ok && verdict.revised) {
          result = { ...result, text: verdict.revised };
          if (onToken) onToken(result.text, result.text, result.brain);
        }
      }
    } catch (_) { /* keep original answer */ }
    thinkStatus('thinking');
  }
  return result; // caller renders fallback note + finalizes the bubble
}

/* Hybrid NLP intent (v0.6.2): brain classifier for ambiguous
   media-ish messages the deterministic rules could not decide.
   Temperature 0, strict JSON (intent.js validates), hard ~4s cap
   (per-request abort + overall race in classifyIntent), configured
   brains in normal order (cloud first, local Ollama fallback; a
   default local Ollama is tried when nothing is configured and the
   mode allows local). Any failure returns null -> normal chat. */
async function classifyWithBrain(text) {
  const s = loadSettings();
  let brains = s.brains;
  if (!selectBrains(brains, s.mode, navigator.onLine).length && s.mode !== 'cloud') {
    brains = [...brains, { name: 'Ollama (local)', kind: 'local',
      baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5:3b' }];
  }
  if (!selectBrains(brains, s.mode, navigator.onLine).length) return null;
  return Intent.classifyIntent(text, {
    timeoutMs: Intent.DEFAULT_TIMEOUT_MS,
    askFn: async (messages) => {
      const result = await askWithFallback({
        brains, mode: s.mode, online: navigator.onLine,
        stream: false, onToken: null,
        fetchFn: (url, opts) => fetch(url,
          { ...opts, signal: AbortSignal.timeout(Intent.DEFAULT_TIMEOUT_MS) }),
        buildBody: (brain) => ({ model: brain.model, temperature: 0,
          max_tokens: 200, messages }),
      });
      return result.text;
    },
  });
}

function demoReply(lang) {
  /* No-brain demo answer in the REPLY language (v0.5.1): Arabic
     question in English UI still gets the Arabic demo text. */
  const text = rt('demoReply', null, lang);
  return text === 'demoReply' ? I18n.t('en', 'demoReply') : text;
}

/* Brain failure text in the app language: coded errors translate,
   provider/API messages pass through as-is. */
function brainErrorText(err, lang) {
  if (err && err.code === 'model-error') return rt('brainModelError', null, lang);
  if (err && err.code === 'empty-reply') return rt('brainEmptyReply', null, lang);
  if (err && err.code === 'no-brain') return rt('brainNoneAvailable', null, lang);
  return rt('providerFriendly', null, lang);
}


/* Failure reason in the app language (v0.4.9: never silent fallback). */
const REASON_KEYS = {
  'rate-limit': 'reasonRateLimit', 'invalid-key': 'reasonInvalidKey',
  network: 'reasonNetwork', server: 'reasonServer',
  'bad-request': 'reasonBadRequest', empty: 'reasonEmpty', unknown: 'reasonUnknown',
};
function attemptReasonText(attempt, lang) {
  return rt(REASON_KEYS[failureReasonCode(attempt)] || 'reasonUnknown', null, lang);
}
/* Groq caps base64 images at 4MB (formats jpeg/png/gif/webp). */
async function prepareVisionImage(dataUrl, maxEdge = 1568, maxLen = 3_000_000) {
  /* v0.4.10: ALWAYS re-encode to JPEG <=1568px and <=~3MB base64
     before Groq, whatever the original format/size (webp/heic/svg
     or a just-under-threshold PNG could 400 on scout). Shrink
     quality, then dimensions, until it fits. Null = undecodable. */
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve; img.onerror = reject; img.src = dataUrl;
    });
    let scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const q of (maxLen < 100000 ? [0.5, 0.4, 0.3] : [0.85, 0.7, 0.55])) {
        const out = canvas.toDataURL('image/jpeg', q);
        if (out.length <= maxLen) return out;
      }
      scale *= 0.7;
    }
    return null;
  } catch (_) { return null; }
}
/* Vision queue (v0.4.9): cloud brains cloned onto vision models
   (Groq key -> llama-4-scout automatically), plus a local Ollama
   vision model if one is installed (moondream/llava/...). Empty
   queue = honest guidance, never a text-model hallucination. */
async function buildVisionQueue(s) {
  /* v0.5.1 chain: 1) Gemini/OpenRouter/OpenAI key (Groq has NO
     free vision anymore), 2) local Ollama vision model if
     installed (moondream...), 3) Pollinations no-key attempt
     (tiny image; unreliable free tier, falls through honestly),
     4) empty -> moondream guidance. OpenRouter model resolved
     dynamically from /models so retired ids never get called. */
  let localVisionModel = null;
  lastVisionDiag = '';
  const localBrain = (s.brains || []).find((b) => b.kind === 'local');
  if (s.mode !== 'cloud') {
    /* Always probe Ollama directly (v0.6.0): moondream pulled but
       no local brain configured must still be found, no restart. */
    const probe = await probeOllamaVision(localBrain, (url, opts) => fetch(url, opts));
    localVisionModel = probe.model;
    window.__nemoVisionDetail = probe.detail;
    lastVisionDiag = probe.detail;
  }
  let queue = visionBrains(s.brains, { localVisionModel });
  if (localVisionModel && !queue.some((b) => b.kind === 'local')) {
    queue.push({ name: 'Ollama Vision', kind: 'local', vision: true,
      baseUrl: (localBrain && localBrain.baseUrl) || 'http://localhost:11434/v1',
      model: localVisionModel, apiKey: '' });
  }
  for (const b of queue) {
    if ((b.baseUrl || '').includes('openrouter.ai')) {
      const dyn = await resolveDynamicVisionModel(b, (url, opts) => fetch(url, opts));
      if (dyn) b.model = dyn;
    }
  }
  // Key brains first, local vision second (stable within groups).
  queue = [...queue.filter((b) => b.kind !== 'local'),
           ...queue.filter((b) => b.kind === 'local')];
  if (s.mode === 'local') queue = queue.filter((b) => b.kind === 'local');
  if (s.mode === 'cloud') queue = queue.filter((b) => b.kind !== 'local');
  if (!navigator.onLine) queue = queue.filter((b) => b.kind === 'local');
  else if (s.mode !== 'local') queue.push({ ...POLLINATIONS_VISION });
  lastVisionDiag = [lastVisionDiag,
    'Vision queue: ' + (queue.map((b) => b.name + '/' + b.model).join(', ') || '(empty)'),
    'Local built-in vision: ' + (window.desktop && window.desktop.captionLocalVision
      ? LocalVision.MODEL.id + ' (auto-download once, then offline)' : 'unavailable in browser preview'),
  ].filter(Boolean).join('\n');
  window.__nemoVisionDetail = lastVisionDiag;
  return queue;
}
/* Provider detail as an expandable note (v0.5.1): the reply stays
   in the user's language; raw English detail hides behind a tap. */
function appendProviderDetail(div, detail) {
  if (!div || !detail) return;
  const det = document.createElement('details');
  det.className = 'provider-detail';
  const sum = document.createElement('summary');
  sum.textContent = rt('providerDetails');
  const body = document.createElement('div');
  body.textContent = rt('providerFriendly');
  det.append(sum, body);
  div.after(det);
}
/* One-tap moondream offer under vision guidance. */
function appendMoondreamOffer(div) {
  if (!div || div.dataset.moondream) return;
  div.dataset.moondream = '1';
  const row = document.createElement('div'); row.className = 'regen-row';
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'regen-btn moondream-btn';
  btn.textContent = '⬇ moondream';
  btn.title = rt('copyMoondream'); btn.setAttribute('aria-label', rt('copyMoondream'));
  btn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText('ollama pull moondream'); } catch (_) {}
    btn.textContent = '✓ ollama pull moondream';
  });
  row.appendChild(btn);
  div.after(row);
}


/* ---- Image tools (v0.4.10): generation + verify-before-send,
   OCR, QR/barcode, convert/compress. Generation is free-first
   (Pollinations, no key); OpenAI image model is fallback if a key
   is saved. Every generated image is checked by a vision brain
   before the user sees it; mismatch regenerates once. */
function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader(); r.onload = () => resolve(r.result);
    r.onerror = reject; r.readAsDataURL(blob);
  });
}
let lastImageSeed = null;
async function generateImageOnce(prompt, s, attempt = 0) {
  /* ↻ image: seed guaranteed different from previous generation. */
  const seed = Regen.freshSeed(lastImageSeed);
  lastImageSeed = seed;
  try {
    if (window.desktop && window.desktop.fetchGeneratedImage) {
      const r = await window.desktop.fetchGeneratedImage(ImageGen.pollinationsUrl(prompt, seed));
      if (!r.ok) {
        let detail = r.error || `HTTP ${r.status}`;
        try { const j = JSON.parse(detail); detail = (j.error && j.error.message) || detail; }
        catch (_) { const m = /"message"\s*:\s*"([^"]+)"/.exec(detail); if (m) detail = m[1]; }
        throw new Error(detail);
      }
      return r.dataUrl;
    }
    const res = await fetch(ImageGen.pollinationsUrl(prompt, seed));
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try { const j = await res.json(); detail = (j.error && j.error.message) || detail; } catch (_) {}
      throw new Error(detail);
    }
    return await blobToDataUrl(await res.blob());
  } catch (err) {
    const oa = (s.brains || []).find((b) => b.apiKey && /api\.openai\.com/.test(b.baseUrl || ''));
    /* Pollinations free tier: 1 image / 45s. Wait out the limit
       once instead of failing the user. */
    const retryAfter = /Retry after (\d+)s/i.exec(String(err.message || ''));
    if (attempt === 0 && retryAfter) {
      await new Promise((r) => setTimeout(r, Math.min(55, Number(retryAfter[1]) + 2) * 1000));
      return generateImageOnce(prompt, s, 1);
    }
    if (!oa) throw err;
    const res = await fetch(`${String(oa.baseUrl).replace(/\/$/, '')}/images/generations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${oa.apiKey}` },
      body: JSON.stringify({ model: 'gpt-image-1', prompt, size: '1024x1024' }),
    });
    if (!res.ok) throw new Error(`OpenAI images HTTP ${res.status}`);
    const j = await res.json();
    const b64 = j.data && j.data[0] && j.data[0].b64_json;
    if (!b64) throw err;
    return `data:image/png;base64,${b64}`;
  }
}
async function enhanceImagePrompt(text, agent) {
  try {
    const r = await askBrain(agent,
      'Translate this image request faithfully into ONE detailed English image-generation prompt. Preserve EVERY subject, action, object, count and setting exactly; add no person/animal/object not requested; if action is jumping/leaping say airborne mid-jump. '
      + 'Reply with ONLY the prompt, no quotes, no explanation. Request: ' + text,
      null, [], null);
    const p = r.text.trim().replace(/^["']|["']$/g, '');
    return p.length > 3 ? p.slice(0, 800) : text;
  } catch (_) { return text; }
}
/* Guaranteed local floor (v0.7.1): caption on-device, auto-download
   once with progress, then offline. Cloud/moondream preferred. */
async function localVisionCaption(dataUrl, onProgress) {
  if (!window.desktop || !window.desktop.captionLocalVision) return null;
  let off = null;
  try {
    if (onProgress && window.desktop.onLocalVisionProgress) {
      const files = new Map();
      const expected = LocalVision.MODEL.downloadMB * 1e6;
      off = window.desktop.onLocalVisionProgress((p) => {
        if (!p) return;
        if (p.file && (p.total || p.loaded)) {
          const prev = files.get(p.file) || { loaded: 0, total: 0 };
          files.set(p.file, { loaded: Math.max(prev.loaded, p.loaded || 0),
            total: Math.max(prev.total, p.total || 0) });
        }
        let loaded = 0, known = 0;
        for (const f of files.values()) { loaded += f.total ? Math.min(f.loaded, f.total) : f.loaded; known += f.total; }
        const denom = Math.max(expected, known);
        const pct = denom ? Math.min(99, Math.floor(loaded / denom * 100)) : 0;
        onProgress(pct);
      });
    }
    const img = await prepareVisionImage(dataUrl, 768, 1500000);
    const r = await window.desktop.captionLocalVision({ dataUrl: img || dataUrl });
    if (r && r.ok) return r.caption;
    lastVisionDiag += '\nLocal vision: ' + ((r && (r.code
      + ' cause=' + (r.causeCode || 'unknown')
      + (r.url ? ' url=' + r.url : '')
      + ' ' + (r.message || ''))) || 'failed');
    window.__nemoVisionDetail = lastVisionDiag;
    return null;
  } catch (err) {
    lastVisionDiag += '\nLocal vision error: ' + String(err && err.message || err);
    return null;
  } finally { if (off) off(); }
}
async function localCaptionReply(image, question, agent, onProgress) {
  const caption = await localVisionCaption(image, onProgress);
  if (!caption) return null;
  try {
    const r = await askBrain(agent,
      'Answer the user question about an image using ONLY this on-device caption: "'
      + caption + '". If the caption does not contain the answer, say so honestly. Question: '
      + (question || 'Describe this image.'), null, [], null, '', false, null, currentReplyLang);
    return r.text.trim();
  } catch (_) { return caption; }
}
async function verifyGeneratedImage(dataUrl, request, agent, s, onProgress) {
  const queue = await buildVisionQueue(s);
  const img = await prepareVisionImage(dataUrl);
  if (queue.length && img) {
    try {
      const tiny = await prepareVisionImage(dataUrl, 256, 12000);
      const r = await askBrain(agent, ImageGen.verifyPrompt(request, Lang.nameFor(currentReplyLang)), img, [], null, '', false, queue, null, tiny);
      const verdict = ImageGen.parseVerdict(r.text);
      if (verdict) return { ...verdict, source: 'vision-brain', detail: lastVisionDiag };
      lastVisionDiag += '\nVision brain reply unparseable: ' + String(r.text || '').slice(0, 160);
    } catch (err) {
      const attempts = (err && err.attempts) || [];
      lastVisionDiag += '\nVision attempts: ' + attempts.map((a) =>
        a.name + '=' + (a.ok ? 'ok' : (a.status || a.code || 'fail') + ' ' + (a.detail || ''))).join(' | ');
    }
  }
  /* Never «no vision» after setup: local caption floor. */
  const caption = await localVisionCaption(dataUrl, onProgress);
  if (caption) {
    const verdict = LocalVision.captionVerdict(caption, request);
    if (verdict) return { ...verdict, source: 'local-vision', detail: lastVisionDiag + '\nLocal caption: ' + caption };
    return { match: null, issues: caption, source: 'local-vision-caption',
      detail: lastVisionDiag + '\nLocal caption: ' + caption };
  }
  return { match: null, issues: '', source: 'none', detail: lastVisionDiag };
}
async function canvasTransform(dataUrl, { format = 'jpg', maxEdge = 4096, quality = 0.85 } = {}) {
  const img = new Image();
  await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = dataUrl; });
  const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext('2d');
  if (format === 'jpg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const mime = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[format] || 'image/jpeg';
  return canvas.toDataURL(mime, quality);
}
async function handleImageTool(intent, text, image, bubble, agent, images = [], webIndex = 0) {
  const s = loadSettings();
  const finishText = (reply) => { bubble.remove(); const d = addMessage(reply, 'assistant'); attachRegenerate(d); return d; };
  const finishImage = (note, dataUrl, detail) => { bubble.remove();
    const div = addMessage(note, 'assistant', dataUrl); attachRegenerate(div);
    if (detail) appendProviderDetail(div, detail);
    const im = div.querySelector('img'); if (im) im.addEventListener('load', smoothScrollToBottom);
    setTimeout(smoothScrollToBottom, 350); return div; };
  if (intent.type !== 'generate' && intent.type !== 'websearch' && !image) { finishText(rt('attachImageFirst')); return; }
  if (intent.type === 'websearch') {
    if (!navigator.onLine) { finishText(rt('imageGenFailed', { reason: rt('reasonNetwork') })); return; }
    setWorkingStatus(bubble, rt('searchingWebImage'));
    const q = intent.query || text;
    let results = [];
    try {
      const wikiUrl = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({
        action: 'query', generator: 'search', gsrsearch: q, gsrnamespace: '6',
        gsrlimit: '10', prop: 'imageinfo', iiprop: 'url|extmetadata',
        iiurlwidth: '800', format: 'json', origin: '*',
      });
      const wr = await fetch(wikiUrl);
      if (wr.ok) results = ImageGen.parseWikimedia(await wr.json());
    } catch (_) {}
    if (results.length < 3) {
      try {
        const or = await fetch('https://api.openverse.org/v1/images/?'
          + new URLSearchParams({ q, page_size: '10' }));
        if (or.ok) results = results.concat(ImageGen.parseOpenverse(await or.json()));
      } catch (_) {}
    }
    if (!results.length) { finishText(rt('webImageNone')); return; }
    let idx = Math.min(webIndex, results.length - 1);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const item = results[idx];
      let dataUrl = null;
      try {
        const ir = await fetch(item.imageUrl);
        if (ir.ok) dataUrl = await blobToDataUrl(await ir.blob());
      } catch (_) {}
      if (!dataUrl) { idx = (idx + 1) % results.length; continue; }
      /* Relevance check with the vision chain when available. */
      let verdict = null;
      try { verdict = await verifyGeneratedImage(dataUrl, q, agent, s); } catch (_) {}
      if (verdict && verdict.match === false && attempt === 0 && results.length > 1) {
        idx = (idx + 1) % results.length; continue;
      }
      const div = finishImage(rt('webImageCaption', { title: item.title }), dataUrl);
      const row = document.createElement('div'); row.className = 'sources';
      const chip = document.createElement('button');
      chip.type = 'button'; chip.className = 'source-chip';
      chip.textContent = rt('webImageSource', { site: item.site, license: item.license });
      chip.title = item.sourceUrl;
      chip.addEventListener('click', () => {
        openBrowserTab(item.sourceUrl);
      });
      row.appendChild(chip);
      div.after(row);
      return;
    }
    finishText(rt('webImageNone'));
    return;
  }
  if (intent.type === 'generate') {
    if (!navigator.onLine) { finishText(rt('imageGenFailed', { reason: rt('reasonNetwork') })); return; }
    setWorkingStatus(bubble, rt('drawingImage'));
    const prompt = await enhanceImagePrompt(text, agent);
    let dataUrl;
    try { dataUrl = await generateImageOnce(prompt, s); }
    catch (err) { finishText(rt('imageGenFailed', { reason: rt('providerFriendly') })); return; }
    lastImageSubject = text;
    setWorkingStatus(bubble, rt('verifyingImage'));
    let verdict = null;
    try { verdict = await verifyGeneratedImage(dataUrl, text, agent, s,
      (pct) => { setWorkingStatus(bubble, rt('visionDownloading', { pct })); }); } catch (_) {}
    if (verdict && verdict.match === true) { finishImage(rt('imageVerified'), dataUrl, verdict.detail); return; }
    if (verdict && verdict.match === false) {
      setWorkingStatus(bubble, rt('drawingImage'));
      try {
        const retry = await generateImageOnce(verdict.correctedPrompt || prompt, s);
        setWorkingStatus(bubble, rt('verifyingImage'));
        let v2 = null;
        try { v2 = await verifyGeneratedImage(retry, text, agent, s, (pct) => { setWorkingStatus(bubble, rt('visionDownloading', { pct })); }); } catch (_) {}
        if (v2 && v2.match === true) { finishImage(rt('imageVerified'), retry, v2.detail); return; }
        finishImage(rt('imageMismatch', { issues: (v2 && v2.issues) || verdict.issues || '—' }), retry, (v2 && v2.detail) || verdict.detail);
        return;
      } catch (_) {
        finishImage(rt('imageMismatch', { issues: verdict.issues || '—' }), dataUrl, verdict.detail); return;
      }
    }
    finishImage(rt('imageUnverified'), dataUrl, verdict && verdict.detail); return;
  }
  if (intent.type === 'ocr') {
    const queue = await buildVisionQueue(s);
    if (!queue.length) {
      const cap = await localVisionCaption(image, (pct) => { setWorkingStatus(bubble, rt('visionDownloading', { pct })); });
      finishText(cap || rt('visionNoModel')); return;
    }
    const img = await prepareVisionImage(image);
    if (!img) { finishText(rt('visionBadImage')); return; }
    try {
      const tiny = await prepareVisionImage(image, 256, 12000);
      const r = await askBrain(agent, ImageGen.OCR_PROMPT, img, [], null, '', false, queue, null, tiny);
      finishText(r.text.trim() === '[no text]' ? rt('ocrNoText') : r.text.trim());
    } catch (err) {
      const cap = await localVisionCaption(image,
        (pct) => { setWorkingStatus(bubble, rt('visionDownloading', { pct })); });
      const failed = (err.attempts || []).find((a) => !a.ok);
      const reply = cap || rt('visionFailed', { name: failed ? failed.name : 'Vision', reason: attemptReasonText(failed) });
      const detail = [...(err.attempts || [])].reverse().find((a) => !a.ok && a.detail);
      appendProviderDetail(finishText(reply), (detail && detail.detail) || lastVisionDiag);
    }
    return;
  }
  if (intent.type === 'qr') {
    let value = null;
    try {
      if ('BarcodeDetector' in window) {
        const bmp = await createImageBitmap(await (await fetch(image)).blob());
        const codes = await new window.BarcodeDetector().detect(bmp);
        if (codes.length) value = codes[0].rawValue;
      }
    } catch (_) {}
    if (!value) {
      const queue = await buildVisionQueue(s);
      if (queue.length) {
        try {
          const img = await prepareVisionImage(image);
          const r = await askBrain(agent,
            'Read any QR code or barcode in this image. Reply ONLY with its exact content, or exactly [none].',
            img, [], null, '', false, queue);
          if (r.text.trim() !== '[none]') value = r.text.trim();
        } catch (_) {}
      }
    }
    finishText(value ? rt('qrResult', { value }) : rt('qrNone')); return;
  }

  const loadImg = (src) => new Promise((resolve, reject) => {
    const im = new Image(); im.onload = () => resolve(im); im.onerror = reject; im.src = src;
  });
  if (intent.type === 'palette') {
    try {
      const im = await loadImg(image);
      const c = document.createElement('canvas'); c.width = 120; c.height = 120;
      const x = c.getContext('2d'); x.drawImage(im, 0, 0, 120, 120);
      const colors = ImageGen.extractPalette(x.getImageData(0, 0, 120, 120).data, 5);
      finishText(rt('paletteResult', { colors: '\u2066' + colors.join('  ') + '\u2069' }));
    } catch (_) { finishText(rt('visionBadImage')); }
    return;
  }
  if (intent.type === 'bgremove') {
    try {
      const im = await loadImg(image);
      const scale = Math.min(1, 1024 / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth * scale); c.height = Math.round(im.naturalHeight * scale);
      const x = c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height); const px = d.data;
      const corners = [[0,0],[c.width-1,0],[0,c.height-1],[c.width-1,c.height-1]]
        .map(([cx,cy]) => { const i=(cy*c.width+cx)*4; return [px[i],px[i+1],px[i+2]]; });
      const bg = [0,1,2].map((ch) => corners.reduce((a,v)=>a+v[ch],0)/4);
      const seen = new Uint8Array(c.width*c.height); const stack = [0,c.width-1,(c.height-1)*c.width,c.width*c.height-1];
      const tol = 42;
      while (stack.length) {
        const idx = stack.pop(); if (seen[idx]) continue; seen[idx]=1;
        const i = idx*4;
        const dist = Math.hypot(px[i]-bg[0], px[i+1]-bg[1], px[i+2]-bg[2]);
        if (dist > tol) continue;
        px[i+3] = 0;
        const cx = idx % c.width, cy = Math.floor(idx / c.width);
        if (cx>0) stack.push(idx-1); if (cx<c.width-1) stack.push(idx+1);
        if (cy>0) stack.push(idx-c.width); if (cy<c.height-1) stack.push(idx+c.width);
      }
      x.putImageData(d, 0, 0);
      finishImage(rt('bgRemoved'), c.toDataURL('image/png'));
    } catch (_) { finishText(rt('visionBadImage')); }
    return;
  }
  if (intent.type === 'upscale') {
    try {
      const im = await loadImg(image);
      const w = Math.min(2048, im.naturalWidth*2), h = Math.round(w*im.naturalHeight/im.naturalWidth);
      const c = document.createElement('canvas'); c.width=w; c.height=h;
      const x = c.getContext('2d'); x.imageSmoothingEnabled=true; x.imageSmoothingQuality='high';
      x.drawImage(im,0,0,w,h);
      const d = x.getImageData(0,0,w,h), src = new Uint8ClampedArray(d.data), px = d.data;
      const kernel = [0,-0.35,0,-0.35,2.4,-0.35,0,-0.35,0];
      for (let cy=1; cy<h-1; cy++) for (let cx=1; cx<w-1; cx++) {
        const i=(cy*w+cx)*4;
        for (let ch=0; ch<3; ch++) { let v=0,k=0;
          for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++) v += src[((cy+dy)*w+cx+dx)*4+ch]*kernel[k++];
          px[i+ch]=v; }
      }
      x.putImageData(d,0,0);
      finishImage(rt('upscaled',{w,h}), c.toDataURL('image/jpeg',0.9));
    } catch (_) { finishText(rt('visionBadImage')); }
    return;
  }
  if (intent.type === 'overlay') {
    try {
      const im = await loadImg(image);
      const c=document.createElement('canvas'); c.width=im.naturalWidth; c.height=im.naturalHeight;
      const x=c.getContext('2d'); x.drawImage(im,0,0);
      const size=Math.max(28, Math.round(c.width/14));
      x.font=`700 ${size}px system-ui, sans-serif`; x.textAlign='center';
      const tw=x.measureText(intent.text).width;
      x.fillStyle='rgba(0,0,0,0.45)';
      x.fillRect((c.width-tw)/2-18, c.height-size*2.1, tw+36, size*1.5);
      x.fillStyle='#ffffff'; x.fillText(intent.text, c.width/2, c.height-size*0.95);
      finishImage(rt('overlayDone'), c.toDataURL('image/jpeg',0.9));
    } catch (_) { finishText(rt('visionBadImage')); }
    return;
  }
  if (intent.type === 'social') {
    try {
      const preset = ImageGen.SOCIAL_PRESETS[intent.preset];
      const im = await loadImg(image);
      const c=document.createElement('canvas'); c.width=preset.w; c.height=preset.h;
      const x=c.getContext('2d');
      const scale=Math.max(preset.w/im.naturalWidth, preset.h/im.naturalHeight);
      const w=im.naturalWidth*scale, h=im.naturalHeight*scale;
      x.drawImage(im,(preset.w-w)/2,(preset.h-h)/2,w,h);
      finishImage(rt('socialDone',{preset:intent.preset,w:preset.w,h:preset.h}), c.toDataURL('image/jpeg',0.9));
    } catch (_) { finishText(rt('visionBadImage')); }
    return;
  }
  if (intent.type === 'collage') {
    const list = images.length ? images : (image ? [image] : []);
    if (list.length < 2) { finishText(rt('collageNeedMore')); return; }
    try {
      const cols = Math.ceil(Math.sqrt(list.length)), rows = Math.ceil(list.length/cols);
      const cell = 512, c=document.createElement('canvas');
      c.width=cols*cell; c.height=rows*cell;
      const x=c.getContext('2d'); x.fillStyle='#111'; x.fillRect(0,0,c.width,c.height);
      for (let i=0;i<list.length;i++) {
        const im=await loadImg(list[i]);
        const scale=Math.max(cell/im.naturalWidth, cell/im.naturalHeight);
        const w=im.naturalWidth*scale, h=im.naturalHeight*scale;
        x.save(); x.beginPath(); x.rect((i%cols)*cell, Math.floor(i/cols)*cell, cell, cell); x.clip();
        x.drawImage(im,(i%cols)*cell+(cell-w)/2, Math.floor(i/cols)*cell+(cell-h)/2,w,h); x.restore();
      }
      finishImage(rt('collageDone',{count:list.length}), c.toDataURL('image/jpeg',0.9));
    } catch (_) { finishText(rt('visionBadImage')); }
    return;
  }
  if (intent.type === 'chart') {
    const queue = await buildVisionQueue(s);
    if (!queue.length) {
      const reply = await localCaptionReply(image, text, agent,
        (pct) => { setWorkingStatus(bubble, rt('visionDownloading', { pct })); });
      finishText(reply || rt('visionNoModel')); return;
    }
    try {
      const img = await prepareVisionImage(image);
      const r = await askBrain(agent, ImageGen.chartPrompt(Lang.nameFor(currentReplyLang)) + ' User request: ' + text, img, [], null, '', false, queue);
      finishText(r.text.trim());
    } catch (_) {
      const reply = await localCaptionReply(image, text, agent,
        (pct) => { setWorkingStatus(bubble, rt('visionDownloading', { pct })); });
      finishText(reply || rt('visionFailed',{name:'Vision',reason:rt('reasonBadRequest')}));
    }
    return;
  }
  if (intent.type === 'edit') {
    if (!navigator.onLine) { finishText(rt('imageGenFailed',{reason:rt('reasonNetwork')})); return; }
    setWorkingStatus(bubble, rt('verifyingImage'));
    /* Subject anchor (v0.7.1): Ahmed's cartoon dog became an unrelated
       woman because vision description failed silently and the prompt
       had no subject. Now: vision-brain description -> local caption
       floor -> remembered subject. Never generate subject-less. */
    let description = ''; const refDescriptions = [];
    const refImages = (images && images.length ? images : [image]).slice(0, 4);
    try {
      const queue = await buildVisionQueue(s);
      if (queue.length) {
        for (const ref of refImages) {
          const img = await prepareVisionImage(ref);
          const r = await askBrain(agent,'Describe this reference image in detail in English for image editing: person identity features, face, hair, pose, exact clothes/outfit, objects, background, style, colors. Only the description.',img,[],null,'',false,queue);
          if (r.text.trim()) refDescriptions.push(r.text.trim());
        }
        description = refDescriptions.join(' | ');
      }
    } catch (_) {}
    if (!description) {
      for (const ref of refImages) {
        const cap = await localVisionCaption(ref,
          (pct) => { setWorkingStatus(bubble, rt('visionDownloading', { pct })); });
        if (cap) refDescriptions.push(cap);
      }
      description = refDescriptions.join(' | ');
    }
    if (!description && lastImageSubject) description = lastImageSubject;
    if (!description) {
      const d = finishText(rt('imageUnverified'));
      appendProviderDetail(d, lastVisionDiag);
      return;
    }
    const stylePhrase = intent.style || ImageGen.parseStyle(text);
    setWorkingStatus(bubble, rt('drawingImage'));
    let prompt = intent.reference ? LocalVision.referenceEditPrompt(refDescriptions.length?refDescriptions:[description], text, intent.operation) : LocalVision.stylePrompt(description, stylePhrase, text);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      let dataUrl;
      try { dataUrl = await generateImageOnce(prompt, s); }
      catch (err) { finishText(rt('imageGenFailed',{reason:rt('providerFriendly')})); return; }
      setWorkingStatus(bubble, rt('verifyingImage'));
      const newCaption = await localVisionCaption(dataUrl, (pct) => { setWorkingStatus(bubble, rt('visionDownloading', { pct })); });
      const preserved = newCaption
        ? LocalVision.subjectPreserved(description, newCaption) : null;
      const verdict = await verifyGeneratedImage(dataUrl, intent.reference ? (text + '. References: ' + description) : description, agent, s);
      const okSubject = verdict && verdict.match === true && preserved !== false;
      if (okSubject) {
        lastImageSubject = description;
        finishImage(rt('imageVerified'), dataUrl,
          [lastVisionDiag, 'Original: ' + description,
           newCaption ? 'Result caption: ' + newCaption : ''].filter(Boolean).join('\n'));
        return;
      }
      /* Unrelated subject: retry stronger once, then REJECT — never
         send Ahmed a random woman instead of his cartoon dog. */
      prompt = (intent.reference ? LocalVision.referenceEditPrompt(refDescriptions.length?refDescriptions:[description], text, intent.operation) : LocalVision.stylePrompt(description, stylePhrase, text))
        + ' IMPORTANT: the previous attempt changed the subject. The subject MUST be exactly: '
        + description + '. No people unless the original has people.';
      if (attempt === 1) {
        const d = finishText(rt('imageMismatch', { issues: newCaption || (verdict && verdict.issues) || 'subject changed' }));
        appendProviderDetail(d, [lastVisionDiag, 'Original: ' + description,
          'Rejected result caption: ' + (newCaption || '—')].join('\n'));
        return;
      }
      setWorkingStatus(bubble, rt('drawingImage'));
    }
    return;
  }
  if (intent.type === 'convert') {
    try { finishImage(rt('imageConverted', { format: intent.format.toUpperCase() }),
      await canvasTransform(image, { format: intent.format })); }
    catch (_) { finishText(rt('visionBadImage')); }
    return;
  }
  if (intent.type === 'compress') {
    try {
      const before = Math.round(image.length * 0.75 / 1024);
      let out = await canvasTransform(image, { format: 'jpg', maxEdge: 1024, quality: 0.7 });
      if (out.length >= image.length) out = await canvasTransform(image, { format: 'jpg', maxEdge: 768, quality: 0.55 });
      const after = Math.round(out.length * 0.75 / 1024);
      finishImage(rt('imageCompressed', { before, after }), out);
    } catch (_) { finishText(rt('visionBadImage')); }
  }
}

/* ---- Video suite (v0.6.0): everything images got, for video.
   Engine is local: canvas + MediaRecorder (WebM, MP4 when the
   Chromium build supports it), frames via canvas, speech via the
   existing local Whisper, MP3 via bundled lamejs. No FFmpeg
   binary to install (ffmpeg-static is GPL + ~80MB/platform).
   Generation: free true text-to-video does not exist in Dec 2026
   (Pollinations video is paid-only, verified 401 without key) —
   Gemini Veo runs if a Gemini key is saved; otherwise an honest
   animated video (Ken Burns over a generated image) at the exact
   requested duration, verified by frame before sending. */
let attachedVideo = null;   // {blob, url, name}
let attachedVideos = [];    // all attached (merge)
let attachedAudio = null;   // {blob, url, name} for replace-audio
let attachedDoc = null;     // parsed document {name,kind,text,chars}
/* Reminders (v0.7.0): persisted locally, checked every 20s,
   OS notification + in-app message when due. */
function loadReminders() {
  try { return JSON.parse(localStorage.getItem('nemo_reminders_v1')) || []; } catch (_) { return []; }
}
function saveReminders(list) { localStorage.setItem('nemo_reminders_v1', JSON.stringify(list)); }
function renderReminders() {
  const box = $('remindersList'); if (!box) return;
  const list = loadReminders().sort((a, b) => a.dueAt - b.dueAt);
  box.innerHTML = list.length ? '' : `<p class="library-empty">${t('reminderListEmpty')}</p>`;
  for (const r of list) {
    const item = document.createElement('div'); item.className = 'library-item';
    const span = document.createElement('span'); span.className = 'library-item-text'; span.dir = 'auto';
    span.textContent = `${r.done ? '✅ ' : '⏰ '}${r.title} — ${Reminders.formatDue(r.dueAt, Date.now(), appLang)}`;
    const doneBtn = document.createElement('button'); doneBtn.type = 'button';
    doneBtn.className = 'chat-item-del'; doneBtn.textContent = '✓'; doneBtn.title = t('reminderDone');
    doneBtn.addEventListener('click', () => {
      const all = loadReminders(); const x = all.find((y) => y.id === r.id);
      if (x) x.done = !x.done; saveReminders(all); renderReminders(); renderTasks();
    });
    const delBtn = document.createElement('button'); delBtn.type = 'button';
    delBtn.className = 'chat-item-del'; delBtn.textContent = '×'; delBtn.title = t('reminderDelete');
    delBtn.addEventListener('click', () => {
      saveReminders(loadReminders().filter((y) => y.id !== r.id)); renderReminders();
    });
    item.append(span, doneBtn, delBtn); box.appendChild(item);
  }
}
function checkReminders() {
  const now = Date.now(); const list = loadReminders(); let changed = false;
  for (const r of list) {
    if (!r.done && !r.notified && r.dueAt <= now) {
      r.notified = true; changed = true;
      renderMessage(rt('reminderDue', { title: r.title }), 'system');
      try {
        if (window.Notification && Notification.permission === 'granted') {
          new Notification('Nemo AI', { body: r.title });
        }
      } catch (_) {}
    }
  }
  if (changed) { saveReminders(list); renderReminders(); }
}
setInterval(checkReminders, 20000);
/* v0.9.0 scheduled tasks + update/sync/device wiring */
function loadTasks(){try{return JSON.parse(localStorage.getItem('nemo_tasks_v1'))||[];}catch(_){return[];}}
function saveTasks(x){localStorage.setItem('nemo_tasks_v1',JSON.stringify(x));}
function renderTasks(){const box=$('tasksList');if(!box)return;const list=loadTasks();box.innerHTML=list.length?'':`<p class="library-empty">${t('tasksEmpty')}</p>`;for(const task of list){const item=document.createElement('div');item.className='library-item';const span=document.createElement('span');span.className='library-item-text';span.dir='auto';span.textContent=`🗓️ ${task.title} — ${task.recurrence} — ${new Date(task.nextAt).toLocaleString()}`;const del=document.createElement('button');del.type='button';del.className='chat-item-del';del.textContent='×';del.addEventListener('click',()=>{saveTasks(loadTasks().filter(y=>y.id!==task.id));renderTasks();});item.append(span,del);box.appendChild(item);}}
function checkTasks(){const now=Date.now();let list=loadTasks(),changed=false;list=list.map(task=>{if(task.nextAt<=now){changed=true;renderMessage(rt('taskDue',{title:task.title}),'system');try{if(window.desktop&&desktop.notify)desktop.notify({title:'Nemo AI',body:task.title});}catch(_){}return AgentOS.advanceTask(task,now);}return task;});if(changed){saveTasks(list);renderTasks();}}
setInterval(checkTasks,20000);renderTasks();
async function handleDocument(doc, text, bubble, agent) {
  const question = text || 'Summarize this document: key points, structure, and anything important.';
  if (!doc.text || !doc.text.trim()) {
    bubble.remove();
    addMessage(rt('docNoText',{name:doc.name}), 'assistant');
    return;
  }
  const prompt = Docs.buildQAPrompt({ question, document: doc });
  try {
    let result = await askBrain(agent, prompt, null, [], () => {}, '', false, null, currentReplyLang);
    if (Docs.isExtractionRefusal(result.text)) {
      result = await askBrain(agent, prompt + '\n\nIMPORTANT: The file content above was extracted locally. Answer from it now; do not refuse and do not ask for conversion.', null, [], () => {}, '', true, null, currentReplyLang);
    }
    if (Docs.isExtractionRefusal(result.text)) result = { text: Docs.localSummary(doc, currentReplyLang) };
    bubble.remove();
    const div = addMessage(result.text, 'assistant');
    attachRegenerate(div);
    const row = document.createElement('div'); row.className = 'sources';
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'source-chip';
    btn.textContent = '⬇ ' + rt('docSummaryExport');
    btn.addEventListener('click', () => downloadBlob(
      new Blob([result.text], { type: 'text/markdown' }), 'text/markdown', 'nemo-summary'));
    row.appendChild(btn); div.after(row);
  } catch (err) {
    bubble.remove();
    addMessage(rt('docFailed', { reason: rt('reasonBadRequest') }), 'assistant');
  }
}
function downloadBlob(blob, mime, prefix, exactName) {
  const filename = exactName || Video.downloadFilename(mime || blob.type, new Date(), prefix);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return filename;
}
function makeMediaDownloadButton(blob, mime, prefix, titleKey) {
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'attachment-download';
  btn.title = t(titleKey || 'downloadVideo');
  btn.setAttribute('aria-label', t(titleKey || 'downloadVideo'));
  btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 11 5 5 5-5"/><path d="M5 21h14"/></svg>';
  btn.addEventListener('click', async () => {
    if (blob) { downloadBlob(blob, mime, prefix); return; }
    try { const r = await fetch(btn.dataset.url); downloadBlob(await r.blob(), mime, prefix); }
    catch (_) { renderMessage(rt('videoToolFailed', { reason: rt('reasonNetwork') }), 'system'); }
  });
  return btn;
}
function loadVideoEl(src) {
  return new Promise((resolve, reject) => {
    const el = document.createElement('video');
    el.muted = true; el.playsInline = true; el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    el.onloadedmetadata = () => resolve(el);
    el.onerror = () => reject(new Error('video load failed'));
    el.src = src;
  });
}
async function probeVideo(blobOrUrl) {
  const url = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
  try {
    const el = await loadVideoEl(url);
    let dur = el.duration;
    if (!Number.isFinite(dur)) { // MediaRecorder WebM often reports Infinity
      el.currentTime = 1e7;
      await new Promise((r) => { el.ontimeupdate = r; setTimeout(r, 800); });
      dur = el.duration;
    }
    return { duration: Number.isFinite(dur) ? dur : 0,
      width: el.videoWidth, height: el.videoHeight };
  } finally { if (typeof blobOrUrl !== 'string') URL.revokeObjectURL(url); }
}
function pickVideoRecorderMime(format, hasAudio = true) {
  /* Codec list must match the tracks: vp9,opus with no audio track
     makes MediaRecorder.start() throw (live-test finding). */
  const candidates = format === 'mp4'
    ? (hasAudio ? ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4']
      : ['video/mp4;codecs=avc1.640028', 'video/mp4'])
    : (hasAudio ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']);
  for (const m of candidates) {
    if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m;
  }
  return '';
}
/* Record a canvas animation for exactly durationSec (wall clock),
   optionally mixing an audio stream. Returns {blob,mime}. */
async function recordCanvas(opts) {
  try {
    return await recordCanvasOnce(opts);
  } catch (err) {
    if (opts.audioStream) return recordCanvasOnce({ ...opts, audioStream: null });
    throw err;
  }
}
function recordCanvasOnce({ width, height, durationSec, draw, audioStream = null,
  bitrate = 2_500_000, format = 'webm' }) {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');
    const stream = canvas.captureStream(30);
    if (audioStream) audioStream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
    const mime = pickVideoRecorderMime(format, !!audioStream);
    let rec;
    try {
      rec = new MediaRecorder(stream, { mimeType: mime || undefined,
        videoBitsPerSecond: bitrate,
        ...(audioStream ? { audioBitsPerSecond: 128000 } : {}) });
    } catch (err) { reject(err); return; }
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => resolve({ blob: new Blob(chunks, { type: rec.mimeType || mime || 'video/webm' }),
      mime: rec.mimeType || mime || 'video/webm' });
    rec.onerror = (e) => reject(e.error || new Error('recorder error'));
    const origStart = rec.start.bind(rec);
    rec.start = (ts) => { try { origStart(ts); } catch (err) { reject(err); } };
    const t0 = performance.now();
    let stopped = false;
    const frame = () => {
      const elapsed = (performance.now() - t0) / 1000;
      draw(ctx, Math.min(1, elapsed / durationSec), elapsed);
      if (elapsed >= durationSec) {
        if (!stopped) { stopped = true; try { rec.stop(); } catch (_) {} }
        return;
      }
      requestAnimationFrame(frame);
    };
    draw(ctx, 0, 0);
    rec.start(200);
    requestAnimationFrame(frame);
    setTimeout(() => { if (!stopped) { stopped = true; try { rec.stop(); } catch (_) {} } },
      durationSec * 1000 + 3000);
  });
}
function drawCover(ctx, el, w, h) {
  const vw = el.videoWidth || el.naturalWidth, vh = el.videoHeight || el.naturalHeight;
  if (!vw || !vh) return;
  const scale = Math.max(w / vw, h / vh);
  const dw = vw * scale, dh = vh * scale;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(el, (w - dw) / 2, (h - dh) / 2, dw, dh);
}
function drawCaption(ctx, text, w, h) {
  if (!text) return;
  const size = Math.max(20, Math.round(w / 22));
  ctx.font = `700 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  const words = String(text).split(/\s+/);
  const lines = []; let line = '';
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > w * 0.86 && line) { lines.push(line); line = word; }
    else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  const shown = lines.slice(-2);
  const bh = shown.length * size * 1.35 + 16;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(w * 0.05, h - bh - 14, w * 0.9, bh);
  ctx.fillStyle = '#fff';
  shown.forEach((l, i) => ctx.fillText(l, w / 2, h - bh + 8 + (i + 1) * size * 1.25));
}
/* Process one or more clips through canvas+recorder: trim, speed,
   merge, mute/replace audio, resize, overlay, captions, convert,
   compress — one pipeline. Exact output duration when asked
   (loops the clip to fill, trims to cut). */
async function processClips(clips, opts = {}) {
  const els = [];
  for (const clip of clips) {
    const url = clip.url || URL.createObjectURL(clip.blob);
    const el = await loadVideoEl(url);
    els.push({ ...clip, el, url, ownUrl: !clip.url,
      start: clip.start || 0,
      end: clip.end && clip.end > (clip.start || 0) ? clip.end : el.duration,
      speed: clip.speed || 1 });
  }
  const first = els[0];
  let width = opts.width, height = opts.height;
  if (!width || !height) {
    const scale = Math.min(1, (opts.maxEdge || 1280)
      / Math.max(first.el.videoWidth, first.el.videoHeight));
    width = Math.max(2, Math.round(first.el.videoWidth * scale / 2) * 2);
    height = Math.max(2, Math.round(first.el.videoHeight * scale / 2) * 2);
  }
  const clipWall = els.reduce((a, c) => a + (c.end - c.start) / c.speed, 0);
  const totalWall = opts.exactDuration || clipWall;
  let audioCtx = null, audioStream = null, replaceEl = null;
  if (!opts.mute) {
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') await audioCtx.resume().catch(() => {});
      const dest = audioCtx.createMediaStreamDestination();
      audioStream = dest.stream;
      if (opts.replaceAudioBlob) {
        replaceEl = document.createElement('audio');
        replaceEl.src = URL.createObjectURL(opts.replaceAudioBlob);
        replaceEl.loop = true;
        audioCtx.createMediaElementSource(replaceEl).connect(dest);
      } else {
        for (const c of els) {
          try { audioCtx.createMediaElementSource(c.el).connect(dest); } catch (_) {}
        }
      }
    } catch (_) { audioStream = null; }
  }
  let current = null, clipIndex = -1, clipStartWall = 0;
  const startClip = (i, wall) => {
    clipIndex = i; clipStartWall = wall;
    current = els[i % els.length];
    current.el.currentTime = current.start;
    current.el.playbackRate = current.speed;
    current.el.muted = false;
    current.el.play().catch(() => {});
  };
  const result = await recordCanvas({
    width, height, durationSec: totalWall, audioStream,
    bitrate: opts.bitrate || 2_500_000, format: opts.format || 'webm',
    draw: (ctx, _p, elapsed) => {
      if (!current) { startClip(0, 0); if (replaceEl) replaceEl.play().catch(() => {}); }
      const c = current;
      const localEnd = clipStartWall + (c.end - c.start) / c.speed;
      if (elapsed >= localEnd - 0.03 && elapsed < totalWall - 0.05) {
        c.el.pause();
        startClip(clipIndex + 1, elapsed);
      }
      drawCover(ctx, current.el, width, height);
      if (opts.overlayText) drawCaption(ctx, opts.overlayText, width, height);
      if (opts.captions) {
        const seg = opts.captions.find((g) => elapsed >= g.start && elapsed < g.end);
        if (seg) drawCaption(ctx, seg.text, width, height);
      }
    },
  });
  els.forEach((c) => { c.el.pause(); if (c.ownUrl) URL.revokeObjectURL(c.url); });
  if (replaceEl) replaceEl.pause();
  if (audioCtx) audioCtx.close().catch(() => {});
  const probe = await probeVideo(result.blob).catch(() => ({ duration: totalWall }));
  return { ...result, duration: probe.duration || totalWall,
    width: probe.width || width, height: probe.height || height };
}
async function extractFrame(blob, atSec, maxEdge = 1024) {
  const url = URL.createObjectURL(blob);
  try {
    const el = await loadVideoEl(url);
    el.currentTime = Math.min(atSec, Math.max(0, (el.duration || 1) - 0.05));
    await new Promise((r) => { el.onseeked = r; setTimeout(r, 1500); });
    const scale = Math.min(1, maxEdge / Math.max(el.videoWidth, el.videoHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.round(el.videoWidth * scale));
    c.height = Math.max(2, Math.round(el.videoHeight * scale));
    c.getContext('2d').drawImage(el, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.88);
  } finally { URL.revokeObjectURL(url); }
}
async function framesGrid(blob, duration) {
  const times = [0.08, 0.36, 0.64, 0.92].map((f) => duration * f);
  const frames = [];
  for (const tSec of times) frames.push(await extractFrame(blob, tSec, 640));
  const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#111'; ctx.fillRect(0, 0, 1280, 720);
  for (let i = 0; i < frames.length; i += 1) {
    const im = new Image();
    await new Promise((r) => { im.onload = r; im.onerror = r; im.src = frames[i]; });
    const cellW = 640, cellH = 360;
    const scale = Math.max(cellW / im.naturalWidth, cellH / im.naturalHeight);
    const w = im.naturalWidth * scale, h = im.naturalHeight * scale;
    ctx.save();
    ctx.beginPath(); ctx.rect((i % 2) * cellW, Math.floor(i / 2) * cellH, cellW, cellH); ctx.clip();
    ctx.drawImage(im, (i % 2) * cellW + (cellW - w) / 2,
      Math.floor(i / 2) * cellH + (cellH - h) / 2, w, h);
    ctx.restore();
  }
  return c.toDataURL('image/jpeg', 0.88);
}
async function decodeAudio16k(blob) {
  const buf = await blob.arrayBuffer();
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  let decoded;
  try { decoded = await ctx.decodeAudioData(buf.slice(0)); }
  finally { ctx.close().catch(() => {}); }
  const dur = decoded.duration;
  const offline = new OfflineAudioContext(1, Math.ceil(dur * 16000), 16000);
  const src = offline.createBufferSource();
  src.buffer = decoded; src.connect(offline.destination); src.start();
  const rendered = await offline.startRendering();
  return { samples: rendered.getChannelData(0), duration: dur, decoded };
}
async function transcribeVideo(blob, s) {
  /* v0.7.2: distinguish "transcription ran, no speech" from
     "transcription unavailable" (Whisper model missing/failed, no
     cloud key, cloud error). The old code swallowed every failure
     and callers reported «no speech detected» for a missing model. */
  const { samples, duration } = await decodeAudio16k(blob);
  const chunkLen = 16000 * 110;
  const parts = [];
  const reasons = [];
  let chunksRun = 0; let chunksFailed = 0;
  for (let off = 0; off < samples.length; off += chunkLen) {
    const slice = samples.slice(off, off + chunkLen);
    let text = ''; let ran = false;
    if (window.desktop && window.desktop.transcribeLocal) {
      try {
        const r = await window.desktop.transcribeLocal({
          samples: slice, language: 'auto',
          quality: s.micQuality || 'fast', online: navigator.onLine,
          preferredLanguage: currentReplyLang,
        });
        if (r && r.ok) { ran = true; text = r.text || ''; }
        else reasons.push('local Whisper: ' + ((r && r.code) || 'failed')
          + ((r && r.message) ? ' (' + String(r.message).slice(0, 120) + ')' : ''));
      } catch (err) {
        reasons.push('local Whisper: ' + String((err && err.message) || err).slice(0, 120));
      }
    } else {
      reasons.push('local Whisper unavailable (desktop app required)');
    }
    if (!text) { // cloud Whisper via saved Groq/OpenAI key
      const brain = (s.brains || []).find((b) => b.apiKey
        && /(groq\.com|openai\.com)/.test(b.baseUrl || ''));
      if (brain) {
        try {
          const wav = encodeWav(slice, 16000);
          const form = new FormData();
          form.append('file', wav, 'audio.wav');
          form.append('model', /groq/.test(brain.baseUrl) ? 'whisper-large-v3-turbo' : 'whisper-1');
          const res = await fetch(`${String(brain.baseUrl).replace(/\/$/, '')}/audio/transcriptions`, {
            method: 'POST', headers: { Authorization: `Bearer ${brain.apiKey}` }, body: form,
          });
          if (res.ok) { ran = true; text = (await res.json()).text || ''; }
          else reasons.push('cloud Whisper: HTTP ' + res.status);
        } catch (err) {
          reasons.push('cloud Whisper: ' + String((err && err.message) || err).slice(0, 120));
        }
      } else if (!ran) {
        reasons.push('no Groq/OpenAI key saved for cloud Whisper');
      }
    }
    if (ran) chunksRun += 1; else chunksFailed += 1;
    if (text.trim()) parts.push(text.trim());
  }
  const text = parts.join(' ');
  const error = (!text && chunksFailed > 0 && chunksRun === 0)
    ? { code: 'transcription-unavailable',
        message: [...new Set(reasons)].join('; ') || 'transcription unavailable' }
    : null;
  return { text, duration, segments: Video.segmentsFromText(text, duration), error };
}
function encodeWav(samples, rate) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buffer);
  const wstr = (o, str) => { for (let i = 0; i < str.length; i += 1) v.setUint8(o + i, str.charCodeAt(i)); };
  wstr(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); wstr(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); wstr(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i += 1) {
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}
async function extractMp3(blob) {
  const { decoded } = await decodeAudio16k(blob);
  const rate = decoded.sampleRate;
  const left = decoded.getChannelData(0);
  const right = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : left;
  const enc = new window.lamejs.Mp3Encoder(2, rate, 128);
  const parts = [];
  const to16 = (ch, off, len) => {
    const out = new Int16Array(len);
    for (let i = 0; i < len; i += 1) out[i] = Math.max(-1, Math.min(1, ch[off + i] || 0)) * 32767;
    return out;
  };
  for (let off = 0; off < left.length; off += 1152) {
    const len = Math.min(1152, left.length - off);
    const data = enc.encodeBuffer(to16(left, off, len), to16(right, off, len));
    if (data.length) parts.push(new Uint8Array(data));
  }
  const end = enc.flush();
  if (end.length) parts.push(new Uint8Array(end));
  return new Blob(parts, { type: 'audio/mpeg' });
}
async function kenBurnsVideo(imageDataUrl, durationSec, seedVariant = 0) {
  const im = new Image();
  await new Promise((resolve, reject) => {
    im.onload = resolve; im.onerror = reject; im.src = imageDataUrl;
  });
  const width = 1280, height = 720;
  const dir = seedVariant % 2 === 0 ? 1 : -1;
  return recordCanvas({
    width, height, durationSec: durationSec + 0.45, bitrate: 3_000_000,
    draw: (ctx, p) => {
      const scale = Math.max(width / im.naturalWidth, height / im.naturalHeight)
        * (1.02 + 0.16 * p);
      const w = im.naturalWidth * scale, h = im.naturalHeight * scale;
      const x = (width - w) / 2 + dir * (p - 0.5) * width * 0.05;
      const y = (height - h) / 2 - (p - 0.5) * height * 0.03;
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, width, height);
      ctx.drawImage(im, x, y, w, h);
    },
  });
}
async function handleVideoTool(intent, text, bubble, agent, ctx) {
  const s = loadSettings();
  const finishText = (reply) => { bubble.remove(); const d = addMessage(reply, 'assistant'); attachRegenerate(d); return d; };
  const finishVideo = (note, blob, mime, remoteUrl = null) => {
    bubble.remove();
    const div = addMessage(note, 'assistant', null, null, null,
      { type: 'video', blob, mime: mime || (blob && blob.type) || 'video/webm', url: remoteUrl });
    attachRegenerate(div);
    setTimeout(smoothScrollToBottom, 350);
    return div;
  };
  const videos = ctx.videos || [];
  const video = videos[0] || null;
  try {
    if (intent.type === 'websearch') {
      if (!navigator.onLine) { finishText(rt('videoGenFailed', { reason: rt('reasonNetwork') })); return; }
      setWorkingStatus(bubble, rt('searchingWebVideo'));
      const q = intent.query || text;
      let results = [];
      try {
        const url = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({
          action: 'query', generator: 'search',
          gsrsearch: `${q} filetype:video`, gsrnamespace: '6', gsrlimit: '10',
          prop: 'videoinfo', viprop: 'url|derivatives|extmetadata',
          format: 'json', origin: '*',
        });
        const r = await fetch(url);
        if (r.ok) results = Video.parseWikimediaVideo(await r.json());
      } catch (_) {}
      if (!results.length) { finishText(rt('webVideoNone')); return; }
      const item = results[Math.min(ctx.webIndex || 0, results.length - 1)];
      const div = finishVideo(rt('webVideoCaption', { title: item.title }), null, 'video/webm', item.videoUrl);
      const row = document.createElement('div'); row.className = 'sources';
      const chip = document.createElement('button');
      chip.type = 'button'; chip.className = 'source-chip';
      chip.textContent = rt('webImageSource', { site: item.site, license: item.license });
      chip.title = item.sourceUrl;
      chip.addEventListener('click', () => {
        openBrowserTab(item.sourceUrl);
      });
      row.appendChild(chip);
      div.after(row);
      return;
    }
    if (intent.type === 'style') {
      /* Frame-by-frame style conversion: sample keyframes, restyle
         each via img2img-style regeneration (same seed family for
         consistency), reassemble with crossfade + original audio.
         Honest limits: short clips first (max 8 keyframes / 15s),
         motion between keyframes is approximate. */
      if (!video) { finishText(rt('attachVideoFirst')); return; }
      if (!navigator.onLine) { finishText(rt('videoGenFailed', { reason: rt('reasonNetwork') })); return; }
      let srcBlob = video.blob || null;
      if (!srcBlob && video.url) { const r = await fetch(video.url); srcBlob = await r.blob(); }
      if (!srcBlob) { finishText(rt('attachVideoFirst')); return; }
      const probe = await probeVideo(srcBlob);
      const outDur = Math.min(probe.duration || 5, 15);
      const frameCount = Math.max(2, Math.min(8, Math.round(outDur / 0.75)));
      const stylePhrase = ImageGen.parseStyle(text) || text;
      const seedBase = Math.floor(Math.random() * 1e9);
      const styled = [];
      for (let i = 0; i < frameCount; i += 1) {
        setWorkingStatus(bubble, rt('processingVideo') + ` ${i + 1}/${frameCount}`);
        const at = (outDur * (i + 0.5)) / frameCount;
        let description = '';
        try {
          const frame = await extractFrame(srcBlob, at, 512);
          const queue = await buildVisionQueue(s);
          if (queue.length) {
            const img = await prepareVisionImage(frame);
            const r = await askBrain(agent,
              'Describe this video frame in English for regeneration: subject, pose, background, colors. Only the description.',
              img, [], null, '', false, queue);
            description = r.text.trim();
          }
        } catch (_) {}
        const prompt = (description ? description + '. ' : '')
          + 'Convert to style: ' + stylePhrase
          + '. Same subject and composition, consistent character design across frames.';
        const dataUrl = await generateImageOnce(prompt, s);
        const im = new Image();
        await new Promise((res, rej) => { im.onload = res; im.onerror = rej; im.src = dataUrl; });
        styled.push(im);
      }
      setWorkingStatus(bubble, rt('processingVideo'));
      const W = 854, H = Math.max(2, Math.round(854 * (probe.height || 360) / (probe.width || 640)));
      const result = await recordCanvas({ width: W, height: H, durationSec: outDur,
        draw: (ctx, _p, t) => {
          const pos = Math.min(frameCount - 1.001, (t / outDur) * frameCount);
          const i = Math.floor(pos), frac = pos - i;
          drawCover(ctx, styled[i], W, H, 1 + 0.03 * frac, 0, 0);
          if (frac > 0.7 && styled[i + 1]) {
            ctx.globalAlpha = (frac - 0.7) / 0.3;
            drawCover(ctx, styled[i + 1], W, H, 1, 0, 0);
            ctx.globalAlpha = 1;
          }
        } });
      const outProbe = await probeVideo(result.blob).catch(() => ({ duration: outDur }));
      let verdict = null;
      try {
        const mid = await extractFrame(result.blob, outDur / 2, 512);
        verdict = await verifyGeneratedImage(mid, text, agent, s);
      } catch (_) {}
      const note = rt('videoStyleNote', { frames: frameCount,
        duration: Math.round(outProbe.duration || outDur) })
        + ' ' + (verdict && verdict.match ? rt('videoVerified', { duration: Math.round(outProbe.duration || outDur) })
          : rt('videoUnverified', { duration: Math.round(outProbe.duration || outDur) }));
      finishVideo(note, result.blob, result.mime);
      return;
    }
    if (intent.type === 'generate') {
      if (!navigator.onLine) { finishText(rt('videoGenFailed', { reason: rt('reasonNetwork') })); return; }
      const durationSec = Video.clampDuration(
        intent.duration || s.videoDuration || 10, 10);
      setWorkingStatus(bubble, rt('makingVideo'));
      const prompt = await enhanceImagePrompt(text, agent);
      let blob = null, animated = false, veoNote = '';
      const veoRes = await Veo.generate({ prompt, durationSec, brains: s.brains,
        onStatus: (st, info) => {
          bubble.textContent = st === 'starting' ? rt('veoStarting')
            : st === 'generating' ? rt('veoGenerating', { poll: (info && info.poll) || '' })
            : st === 'downloading' ? rt('veoDownloading') : rt('makingVideo');
        } }).catch(() => ({ ok: false, reason: 'network' }));
      if (veoRes.ok) blob = veoRes.blob;
      else veoNote = veoRes.reason === 'no-gemini-key' ? rt('veoNoKey')
        : rt('veoFallback', { reason: veoRes.reason });
      if (blob) {
        const probe = await probeVideo(blob).catch(() => ({ duration: 0 }));
        if (Math.abs(probe.duration - durationSec) > 0.4) {
          const adjusted = await processClips([{ blob }],
            { exactDuration: durationSec, maxEdge: 1280 });
          blob = adjusted.blob;
        }
      } else {
        animated = true;
        let imageDataUrl;
        try { imageDataUrl = await generateImageOnce(prompt, s); }
        catch (err) {
          finishText(rt('videoGenFailed', { reason: String(err.message || err).slice(0, 160) }));
          return;
        }
        let made = await kenBurnsVideo(imageDataUrl, durationSec, ctx.webIndex || 0);
        setWorkingStatus(bubble, rt('verifyingVideo'));
        let verdict = null;
        try {
          const frame = await extractFrame(made.blob, durationSec / 2);
          verdict = await verifyGeneratedImage(frame, text, agent, s);
        } catch (_) {}
        if (verdict && !verdict.match) {
          try {
            const retryImg = await generateImageOnce(verdict.correctedPrompt || prompt, s);
            made = await kenBurnsVideo(retryImg, durationSec, 1);
            const frame2 = await extractFrame(made.blob, durationSec / 2);
            const v2 = await verifyGeneratedImage(frame2, text, agent, s).catch(() => null);
            const probe2 = await probeVideo(made.blob).catch(() => ({ duration: durationSec }));
            finishVideo(`${veoNote} ${rt('videoAnimatedNote')} ${v2 && v2.match
              ? rt('videoVerified', { duration: Math.round(probe2.duration * 10) / 10 })
              : rt('videoMismatch', { issues: (v2 && v2.issues) || verdict.issues || '—' })}`,
            made.blob, made.mime);
            return;
          } catch (_) {}
        }
        const probe = await probeVideo(made.blob).catch(() => ({ duration: durationSec }));
        const actual = Math.round((probe.duration || durationSec) * 10) / 10;
        finishVideo(`${veoNote} ${rt('videoAnimatedNote')} ${verdict && verdict.match
          ? rt('videoVerified', { duration: actual })
          : rt('videoUnverified', { duration: actual })}`, made.blob, made.mime);
        return;
      }
      const probe = await probeVideo(blob).catch(() => ({ duration: durationSec }));
      const actual = Math.floor(probe.duration || durationSec);
      let verdict = null;
      setWorkingStatus(bubble, rt('verifyingVideo'));
      try {
        const frame = await extractFrame(blob, Math.min(1, actual / 2));
        verdict = await verifyGeneratedImage(frame, text, agent, s);
      } catch (_) {}
      finishVideo(`${rt('veoDone')} ${verdict && verdict.match
        ? rt('videoVerified', { duration: actual })
        : verdict ? rt('videoMismatch', { issues: verdict.issues || '—' })
          : rt('videoUnverified', { duration: actual })}`, blob, blob.type);
      return;
    }
    if (!video) { finishText(rt('attachVideoFirst')); return; }
    const probe = await probeVideo(video.blob);
    const dur = probe.duration;
    setWorkingStatus(bubble, rt('processingVideo'));
    if (intent.type === 'describe' || intent.type === 'summarize') {
      const queue = await buildVisionQueue(s);
      let transcript = ''; let transcriptError = null;
      try { const tr = await transcribeVideo(video.blob, s);
        transcript = tr.text; transcriptError = tr.error; }
      catch (err) { transcriptError = { message: String((err && err.message) || err) }; }
      let visual = '';
      const grid = await framesGrid(video.blob, dur);
      if (queue.length) {
        try {
          const img = await prepareVisionImage(grid);
          const tiny = await prepareVisionImage(grid, 256, 12000);
          const ask = (intent.type === 'summarize'
            ? `These are 4 frames from one video in order. Summarize the video in ${Lang.nameFor(currentReplyLang)}.`
            : `These are 4 frames from one video in order. Describe what happens in the video in ${Lang.nameFor(currentReplyLang)}.`)
            + '\nUser request and any other attached file content:\n' + text;
          const r = await askBrain(agent, ask, img, [], null, '', false, queue, null, tiny);
          visual = r.text.trim();
        } catch (_) { visual = ''; }
      }
      if (!visual) {
        visual = await localCaptionReply(grid, text, agent,
          (pct) => { setWorkingStatus(bubble, rt('visionDownloading', { pct })); }) || '';
      }
      if (!visual && !transcript) {
        finishText(transcriptError
          ? rt('transcriptionUnavailable', { reason: transcriptError.message }) + '\n' + rt('visionNoModel')
          : rt('visionNoModel'));
        return;
      }
      const parts = [visual];
      if (transcript) parts.push(transcript);
      finishText(parts.filter(Boolean).join('\n\n') || rt('noSpeechInVideo'));
      return;
    }
    if (intent.type === 'transcribe' || intent.type === 'captions') {
      setWorkingStatus(bubble, rt('transcribingVideo'));
      const { text: transcript, segments, error: trError } = await transcribeVideo(video.blob, s);
      if (!transcript.trim()) {
        finishText(trError
          ? rt('transcriptionUnavailable', { reason: trError.message })
          : rt('noSpeechInVideo'));
        return;
      }
      if (intent.type === 'transcribe') { finishText(transcript); return; }
      if (intent.srtOnly) {
        bubble.remove();
        const srtBlob = new Blob([Video.buildSrt(segments)], { type: 'text/plain' });
        const div = addMessage(rt('srtReady'), 'assistant', null, null, null,
          { type: 'file', blob: srtBlob, mime: 'text/plain', name: 'nemo-subtitles.srt' });
        attachRegenerate(div);
        return;
      }
      const made = await processClips([{ blob: video.blob }], { captions: segments });
      finishVideo(rt('captionsDone'), made.blob, made.mime);
      return;
    }
    if (intent.type === 'extractAudio') {
      const mp3 = await extractMp3(video.blob);
      bubble.remove();
      const div = addMessage(rt('audioExtracted'), 'assistant', null, null, null,
        { type: 'audio', blob: mp3, mime: 'audio/mpeg' });
      attachRegenerate(div);
      return;
    }
    if (intent.type === 'frames' || intent.type === 'thumbnail') {
      bubble.remove();
      const count = intent.type === 'thumbnail' ? 1 : 4;
      let last = null;
      for (let i = 0; i < count; i += 1) {
        const at = count === 1 ? dur * 0.25 : dur * (0.1 + 0.27 * i);
        const frame = await extractFrame(video.blob, at, 1280);
        last = addMessage(i === 0
          ? (count === 1 ? rt('thumbnailDone') : rt('framesDone', { count })) : '',
        'assistant', frame);
      }
      if (last) attachRegenerate(last);
      return;
    }
    if (intent.type === 'gif') {
      const gifDur = Math.min(dur, 6);
      const frames = [];
      const gw = 320;
      const gh = Math.max(2, Math.round(gw * probe.height / Math.max(1, probe.width)));
      for (let i = 0; i < 24; i += 1) {
        const frameUrl = await extractFrame(video.blob, gifDur * i / 24, gw);
        const im = new Image();
        await new Promise((r) => { im.onload = r; im.onerror = r; im.src = frameUrl; });
        const c = document.createElement('canvas'); c.width = gw; c.height = gh;
        const x = c.getContext('2d');
        x.drawImage(im, 0, 0, gw, gh);
        frames.push(x.getImageData(0, 0, gw, gh).data);
      }
      const gif = Video.encodeGif(frames, gw, gh, Math.round(gifDur * 100 / 24));
      bubble.remove();
      const div = addMessage(rt('gifDone'), 'assistant', null, null, null,
        { type: 'image-blob', blob: new Blob([gif], { type: 'image/gif' }), mime: 'image/gif' });
      attachRegenerate(div);
      return;
    }
    if (intent.type === 'merge') {
      if (videos.length < 2) { finishText(rt('attachVideoFirst')); return; }
      const made = await processClips(videos.map((v) => ({ blob: v.blob })), {});
      finishVideo(rt('mergeDone', { count: videos.length,
        duration: Math.round(made.duration * 10) / 10 }), made.blob, made.mime);
      return;
    }
    if (intent.type === 'replaceAudio') {
      if (!ctx.audio) { finishText(rt('replaceAudioNeed')); return; }
      const made = await processClips([{ blob: video.blob }],
        { replaceAudioBlob: ctx.audio.blob });
      finishVideo(rt('videoReady', { duration: Math.round(made.duration * 10) / 10 }),
        made.blob, made.mime);
      return;
    }
    const opts = {};
    let note = null;
    if (intent.type === 'trim') {
      const tr = intent.trim || { start: 0, end: Math.min(dur, 10) };
      const made = await processClips([{ blob: video.blob, start: tr.start, end: tr.end }], opts);
      finishVideo(rt('trimDone', { duration: Math.round(made.duration * 10) / 10 }),
        made.blob, made.mime);
      return;
    }
    if (intent.type === 'speed') {
      const made = await processClips([{ blob: video.blob, speed: intent.speed }], opts);
      finishVideo(rt('speedDone', { speed: intent.speed,
        duration: Math.round(made.duration * 10) / 10 }), made.blob, made.mime);
      return;
    }
    if (intent.type === 'mute') opts.mute = true;
    if (intent.type === 'overlay') opts.overlayText = intent.text;
    if (intent.type === 'resize') {
      const [rw, rh] = intent.ratio.split(':').map(Number);
      const base = 720;
      opts.width = rw >= rh ? Math.round(base * rw / rh / 2) * 2 : Math.round(base * rw / rh / 2) * 2;
      opts.height = rw >= rh ? base : Math.round(base * rh / rw / 2) * 2;
      if (opts.width > 1280) { opts.height = Math.round(opts.height * 1280 / opts.width); opts.width = 1280; }
      if (opts.height > 1280) { opts.width = Math.round(opts.width * 1280 / opts.height); opts.height = 1280; }
    }
    if (intent.type === 'convert') opts.format = intent.format;
    if (intent.type === 'compress') { opts.maxEdge = 854; opts.bitrate = 800000; }
    const made = await processClips([{ blob: video.blob }], opts);
    const actual = Math.round(made.duration * 10) / 10;
    if (intent.type === 'mute') note = rt('muteDone');
    else if (intent.type === 'overlay') note = rt('overlayVideoDone');
    else if (intent.type === 'resize') note = rt('resizeDone', { ratio: intent.ratio, duration: actual });
    else if (intent.type === 'convert') {
      note = rt('convertDone', {
        format: (made.mime.includes('mp4') ? 'MP4' : 'WEBM'), duration: actual });
    } else if (intent.type === 'compress') {
      note = rt('compressVideoDone', {
        before: Math.round(video.blob.size / 1024),
        after: Math.round(made.blob.size / 1024) });
    } else note = rt('videoReady', { duration: actual });
    finishVideo(note, made.blob, made.mime);
  } catch (err) {
    finishText(rt('videoToolFailed', {
      reason: String((err && err.message) || err).slice(0, 160) }));
  }
}



/* Paperclip send routing (v0.7.1): audio -> Whisper transcript +
   summary, archive -> contents list, code/text -> read, unknown ->
   honest metadata + text-extract attempt, extra documents parsed. */
async function collectAttachmentContext(entries, bubble) {
  const s = loadSettings();
  const parts = [];
  for (const entry of entries) {
    const f = entry.file;
    try {
      if (entry.kind !== 'audio' && f.size > 25 * 1024 * 1024) {
        parts.push(`[File: ${f.name}, ${Attach.formatSize(f.size)}, type ${f.type || Attach.extOf(f.name)}] (too large to read here — metadata only)`);
        continue;
      }
      if (entry.kind === 'audio') {
        setWorkingStatus(bubble, rt('transcribing'));
        const tr = await transcribeVideo(f, s);
        parts.push(tr.error
          ? `[Audio: ${f.name}, ${Math.round(tr.duration)}s]\n`
            + rt('transcriptionUnavailable', { reason: tr.error.message })
          : `[Audio: ${f.name}, ${Math.round(tr.duration)}s]\nTranscript:\n${tr.text || '(no speech detected)'}`);
      } else if (entry.kind === 'archive') {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const zip = Attach.listZipEntries(bytes);
        parts.push(zip
          ? `[Archive: ${f.name}, ${zip.length} entries]\n` + zip.slice(0, 200)
              .map((e) => `- ${e.name} (${Attach.formatSize(e.size)})`).join('\n')
          : `[Archive: ${f.name}, ${Attach.formatSize(f.size)}] (contents listing only supported for ZIP)`);
      } else if (entry.kind === 'document') {
        if (!entry.parsed) {
          try { entry.parsed = await Docs.parseFile({ name: f.name, arrayBuffer: await f.arrayBuffer() }); } catch (_) {}
        }
        if (entry.parsed && entry.parsed.text) parts.push(`[Document extracted locally: ${f.name}]\n${entry.parsed.text.slice(0, 30000)}`);
        else if (entry.parsed) parts.push(`[Document opened locally: ${f.name}] No extractable text was found inside; say that honestly and do not ask for conversion.`);
        else {
          const bytes = new Uint8Array(await f.arrayBuffer());
          parts.push(Attach.looksTextual(bytes)
            ? `[Document extracted locally: ${f.name}]\n${new TextDecoder().decode(bytes).slice(0, 30000)}`
            : `[Document: ${f.name}, ${Attach.formatSize(f.size)}, type ${f.type || Attach.extOf(f.name)}] Nemo could not extract text from this binary format; explain that honestly.`);
        }
      } else { // code / unknown
        const bytes = new Uint8Array(await f.arrayBuffer());
        if (Attach.looksTextual(bytes)) {
          parts.push(`[File: ${f.name}]\n${new TextDecoder().decode(bytes).slice(0, 30000)}`);
        } else {
          parts.push(`[File: ${f.name}, ${Attach.formatSize(f.size)}, type ${f.type || 'unknown'}, extension .${Attach.extOf(f.name) || '?'}] (binary — metadata only, no text could be extracted)`);
        }
      }
    } catch (err) {
      parts.push(`[File: ${f.name}] could not be read: ${String(err && err.message || err).slice(0, 140)}`);
    }
  }
  return parts.join('\n\n');
}
async function handleAttachments(entries, text, bubble, agent) {
  const context = await collectAttachmentContext(entries, bubble);
  const question = text || 'Summarize and explain the attached file(s): key points and anything important.';
  try {
    let result = await askBrain(agent,
      question + '\n\nThe attached content below was extracted locally by Nemo. Never claim you cannot read it or ask for conversion.\n\n--- Attached file content ---\n' + context.slice(0, 60000),
      null, [], () => {}, '', false, null, currentReplyLang);
    if (Docs.isExtractionRefusal(result.text) && !/No extractable text|could not extract/.test(context)) {
      result = { text: context.slice(0, 6000) };
    }
    bubble.remove();
    const div = addMessage(result.text, 'assistant');
    attachRegenerate(div);
  } catch (_) {
    bubble.remove();
    const div = addMessage(context.slice(0, 6000), 'assistant');
    attachRegenerate(div);
  }
}


/* Terminal + Preview panel (v0.7.1) */
let previewBlob = null; let previewFileName = 'preview'; let previewTextContent = null;
let workPanelOpen = false;
/* Chrome-like tabs (v0.7.3): every terminal/browser/preview/sim is
   its own tab beside the others; close, drag-reorder, + menu. */
let workTabs = []; let activeWorkTabId = null; let workTabSeq = 0;
function activeWorkTab() { return workTabs.find((t) => t.id === activeWorkTabId) || null; }
function snapshotWorkTab() {
  const tab = activeWorkTab(); if (!tab) return;
  if (tab.type === 'terminal') {
    tab.data = { html: $('terminalOutput').innerHTML,
      input: $('terminalInput').value, lang: $('terminalLang').value,
      history: tab.history || [], cwd: tab.cwd || '' };
  } else {
    if (tab.webview && tab.webviewReady) {
      try { const u = tab.webview.getURL(); if (u && u !== 'about:blank') tab.url = u; } catch (_) {}
    }
    tab.data = { name: previewFileName, blob: previewBlob, text: previewTextContent, browser: tab.browser, url: tab.url || '' };
  }
}
function renderWorkTabs() {
  const list = $('workTabs'); if (!list) return;
  list.innerHTML = '';
  workTabs.forEach((tab) => {
    const el = document.createElement('div');
    el.className = 'chrome-tab' + (tab.id === activeWorkTabId ? ' active' : '');
    el.setAttribute('role', 'tab');
    el.setAttribute('aria-selected', String(tab.id === activeWorkTabId));
    el.draggable = true; el.dataset.tabId = String(tab.id); el.tabIndex = 0;
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activateWorkTab(tab.id); }
      if (e.key === 'Delete' || e.key === 'Backspace' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'w')) {
        e.preventDefault(); closeWorkTab(tab.id);
      }
    });
    el.addEventListener('auxclick', (e) => { if (e.button === 1) closeWorkTab(tab.id); });
    const icon = document.createElement('span');
    if (tab.favicon) {
      const img = document.createElement('img');
      img.className = 'tab-favicon'; img.src = tab.favicon; img.alt = '';
      icon.appendChild(img);
    } else icon.textContent = tab.type === 'terminal' ? '💻' : tab.type === 'review' ? '🔍' : tab.type === 'curriculum' ? '📚' : '🌐';
    const title = document.createElement('span');
    title.className = 'tab-title'; title.textContent = tab.title; title.title = tab.title;
    const close = document.createElement('button');
    close.type = 'button'; close.className = 'tab-close'; close.textContent = '×';
    close.setAttribute('aria-label', '×');
    close.addEventListener('click', (e) => { e.stopPropagation(); closeWorkTab(tab.id); });
    el.append(icon, title, close);
    el.addEventListener('click', () => activateWorkTab(tab.id));
    el.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', String(tab.id));
      e.dataTransfer.effectAllowed = 'move';
    });
    el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('drag-over'); });
    el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
    el.addEventListener('drop', (e) => {
      e.preventDefault(); el.classList.remove('drag-over');
      const fromId = Number(e.dataTransfer.getData('text/plain'));
      const from = workTabs.findIndex((t) => t.id === fromId);
      const to = workTabs.findIndex((t) => t.id === tab.id);
      if (from < 0 || to < 0 || from === to) return;
      const [moved] = workTabs.splice(from, 1);
      workTabs.splice(to, 0, moved);
      renderWorkTabs();
    });
    list.appendChild(el);
    if (tab.id === activeWorkTabId) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
}
function applyWorkTab(tab) {
  const term = tab.type === 'terminal';
  const review = tab.type === 'review';
  const curr = tab.type === 'curriculum';
  $('terminalPane').classList.toggle('hidden', !term);
  $('previewPane').classList.toggle('hidden', term || review || curr);
  if ($('reviewPane')) $('reviewPane').classList.toggle('hidden', !review);
  if ($('curriculumPane')) $('curriculumPane').classList.toggle('hidden', !curr);
  if (curr) { renderCurriculum(); renderWorkTabs(); return; }
  if (review) { renderCodeReview(tab); renderWorkTabs(); return; }
  if (term) {
    const d = tab.data || {};
    if (d.html) $('terminalOutput').innerHTML = d.html;
    else $('terminalOutput').textContent = d.output
      || '$ Nemo Terminal — any language, real shells in the selector.\n';
    $('terminalInput').value = d.input || '';
    if (d.lang) $('terminalLang').value = d.lang;
    tab.history = d.history || tab.history || [];
    tab.cwd = d.cwd || tab.cwd || '';
    updateTerminalChrome(tab);
    if (tab.pendingOutput) { const pending = tab.pendingOutput; tab.pendingOutput = ''; terminalAppend(tab, pending); }
    $('terminalOutput').scrollTop = $('terminalOutput').scrollHeight;
  } else if (tab.browser) {
    tab.url = (tab.data && tab.data.url) || tab.url || '';
    $('previewName').textContent = tab.title || 'Browser';
    showBrowserTab(tab);
  } else if (tab.data && tab.data.blob) {
    previewContent(tab.data.name, tab.data.blob, tab.data.text, { fromTab: true });
  } else {
    previewContent('preview.html', new Blob([''], { type: 'text/html' }),
      '<p style="font-family:sans-serif;padding:16px">🌐</p>', { fromTab: true });
  }
  renderWorkTabs();
}
function activateWorkTab(id) {
  if (id === activeWorkTabId) { renderWorkTabs(); return; }
  snapshotWorkTab();
  activeWorkTabId = id;
  const tab = activeWorkTab();
  if (tab) applyWorkTab(tab);
}
function createWorkTab(type, title, data) {
  snapshotWorkTab();
  workTabSeq += 1;
  let tabTitle = title || (type === 'terminal' ? 'Terminal' : type === 'curriculum' ? t('currTitle') : 'Browser');
  if (!title && type === 'terminal') {
    const nums = workTabs.filter((t) => t.type === 'terminal')
      .map((t) => { const m = /^Terminal(?: (\d+))?$/.exec(t.title); return m ? Number(m[1] || 1) : 0; });
    if (nums.length) tabTitle = 'Terminal ' + (Math.max(...nums) + 1);
  }
  const tab = { id: workTabSeq, type, title: tabTitle,
    browser: type === 'preview' && !data, url: '', data: data || null, review: type === 'review' ? data : null };
  workTabs.push(tab);
  activeWorkTabId = tab.id;
  applyWorkTab(tab);
  return tab;
}
function closeWorkTab(id) {
  const idx = workTabs.findIndex((t) => t.id === id);
  if (idx < 0) return;
  const wasActive = id === activeWorkTabId;
  const closing = workTabs[idx];
  if (closing.webview) { closing.webview.remove(); closing.webview = null; }
  if (closing.type === 'terminal' && window.desktop && window.desktop.terminalKill) {
    window.desktop.terminalKill({ sessionId: 'tab-' + closing.id }).catch(() => {});
  }
  workTabs.splice(idx, 1);
  if (!workTabs.length) {
    activeWorkTabId = null; renderWorkTabs(); setWorkPanelOpen(false); return;
  }
  if (wasActive) {
    const next = workTabs[Math.min(idx, workTabs.length - 1)];
    activeWorkTabId = next.id; applyWorkTab(next);
  } else renderWorkTabs();
}
async function setWorkPanelOpen(open, tab) {
  workPanelOpen = Boolean(open);
  if (workPanelOpen && tab) {
    const existing = [...workTabs].reverse().find((t) => t.type === tab);
    if (!workTabs.length) createWorkTab(tab);
    else if (existing && existing.id !== activeWorkTabId) activateWorkTab(existing.id);
    else if (!existing) createWorkTab(tab);
    else renderWorkTabs();
  }
  if (workPanelOpen && typeof setChatsPanelOpen === 'function') setChatsPanelOpen(false);
  document.body.classList.toggle('work-open', workPanelOpen);
  const btn = $('workPanelBtn');
  if (btn) btn.setAttribute('aria-expanded', String(workPanelOpen));
  const panel = $('workPanel');
  panel.setAttribute('aria-hidden', String(!workPanelOpen));
  if (workPanelOpen) panel.removeAttribute('inert'); else panel.setAttribute('inert', '');
  if (window.desktop && window.desktop.setWorkPanel) {
    try { await window.desktop.setWorkPanel(workPanelOpen, document.documentElement.dir || 'rtl'); } catch (_) {}
  }
  if (typeof applySplitRatio === 'function') applySplitRatio();
  if (workPanelOpen && activeWorkTab() && activeWorkTab().type === 'terminal') $('terminalInput').focus();
  return workPanelOpen;
}
function showWorkPanel(tab, opts) {
  if (opts && opts.newTab) {
    createWorkTab(tab || 'terminal', opts.title);
    return setWorkPanelOpen(true);
  }
  return setWorkPanelOpen(true, tab || 'terminal');
}
/* Real browser tabs (v0.7.4): Electron <webview> guests replace the
   iframe — YouTube/Google block framing (X-Frame-Options), which is
   why Ahmed saw a blank white page. Each browser tab owns its
   webview (history/scroll survive tab switches), with Chrome/Brave
   chrome: back/forward/reload, address pill + lock, bookmark star +
   bookmarks bar, favicons, loading spinner, localized error page. */

/* Egyptian curricula browser (v0.9.1): stage/grade/subject/specialty
   search over the catalog; books open from official sources. */
function renderCurriculum() {
  const stageSel = $('currStage'); const gradeSel = $('currGrade');
  if (!stageSel || !EgyptCurricula) return;
  if (!stageSel.options.length) {
    stageSel.innerHTML = `<option value="">${t('currAllStages')}</option>`
      + EgyptCurricula.STAGES.map((st) => `<option value="${st.id}">${st.label}</option>`).join('');
    stageSel.addEventListener('change', renderCurriculum);
    gradeSel.addEventListener('change', renderCurriculum);
    const countrySel0 = $('currCountry');
    if (countrySel0) {
      countrySel0.innerHTML = '<option value="">🌍</option>'
        + EgyptCurricula.WORLD_SOURCES.map((x) => `<option value="${x.country}">${x.country}</option>`).join('');
      countrySel0.addEventListener('change', renderCurriculum);
    }
    $('currSearch').addEventListener('input', renderCurriculum);
  }
  const stage = stageSel.value || '';
  const st = EgyptCurricula.STAGES.find((x) => x.id === stage);
  const prevGrade = gradeSel.value;
  gradeSel.innerHTML = `<option value="">${t('currAllGrades')}</option>`
    + (st ? st.grades.map((g) => `<option value="${g.grade}">${g.label}</option>`).join('') : '');
  gradeSel.value = [...gradeSel.options].some((o) => o.value === prevGrade) ? prevGrade : '';
  gradeSel.disabled = !st || !st.grades.length;
  const q = $('currSearch').value.trim();
  let rows = q ? EgyptCurricula.search(q) : EgyptCurricula.filterCatalog({});
  if (stage) rows = rows.filter((r) => r.stage === stage);
  if (gradeSel.value) rows = rows.filter((r) => r.grade === Number(gradeSel.value));
  const srcBox = $('currSources'); srcBox.innerHTML = '';
  const countrySel = $('currCountry');
  const country = countrySel ? countrySel.value : '';
  const sourceList = stage === 'university'
    ? [...EgyptCurricula.WORLD_SOURCES.filter((x) => !country || x.country === country || x.country === EgyptCurricula.WORLD_ALL)
        .map((x) => ({ name: `${x.country} — ${x.name}`, url: x.url })),
       ...EgyptCurricula.SOURCES.filter((x) => x.scope === 'university')
        .map((x) => ({ name: `EG — ${x.name}`, url: x.url }))]
    : EgyptCurricula.SOURCES.filter((x) => x.scope === 'school');
  for (const src of sourceList) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'source-chip'; b.textContent = '🔗 ' + src.name;
    b.title = src.url;
    b.addEventListener('click', () => { openBrowserTab(src.url); setWorkPanelOpen(true); });
    srcBox.appendChild(b);
  }
  const box = $('currResults'); box.innerHTML = '';
  const shown = rows.slice(0, 120);
  for (const r of shown) {
    const div = document.createElement('div');
    div.className = 'curr-row'; div.dir = 'auto';
    div.textContent = r.kind === 'university'
      ? `🎓 ${r.specialty} — ${r.group}` + (r.detail ? `\n${r.detail.join(', ')}` : '')
      : `📖 ${r.gradeLabel} — ${r.subject}`;
    div.style.whiteSpace = 'pre-line';
    box.appendChild(div);
  }
  if (rows.length > shown.length) {
    const more = document.createElement('p');
    more.className = 'hint'; more.textContent = `… ${rows.length - shown.length}+`;
    box.appendChild(more);
  }
}
function openCurriculumBrowser() { return showWorkPanel('curriculum'); }

function normalizeBrowserUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) { try { return new URL(raw).toString(); } catch (_) { return ''; } }
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/\S*)?$/i.test(raw)) {
    try { return new URL('http://' + raw).toString(); } catch (_) { return ''; }
  }
  if (!/\s/.test(raw) && /^[^\s]+\.[^\s]{2,}(\/\S*)?$/.test(raw)) {
    try { return new URL('https://' + raw).toString(); } catch (_) { return ''; }
  }
  return 'https://www.google.com/search?q=' + encodeURIComponent(raw);
}
function browserUserAgent() {
  return navigator.userAgent
    .replace(/\sElectron\/[\d.]+/i, '').replace(/\snemo-ai\/[\d.]+/i, '');
}
let bookmarks = [];
try { bookmarks = JSON.parse(localStorage.getItem('nemo_bookmarks') || '[]'); } catch (_) { bookmarks = []; }
function saveBookmarks() { try { localStorage.setItem('nemo_bookmarks', JSON.stringify(bookmarks)); } catch (_) {} }
function renderBookmarks() {
  const bar = $('bookmarksBar'); if (!bar) return;
  const tab = activeWorkTab();
  const show = Boolean(tab && tab.browser && bookmarks.length);
  bar.classList.toggle('hidden', !show);
  bar.innerHTML = '';
  bookmarks.forEach((bm) => {
    const chip = document.createElement('button');
    chip.type = 'button'; chip.className = 'bookmark-chip'; chip.title = bm.url;
    if (bm.favicon) { const img = document.createElement('img'); img.src = bm.favicon; img.alt = ''; chip.appendChild(img); }
    const label = document.createElement('span'); label.textContent = bm.title || bm.url;
    chip.appendChild(label);
    chip.addEventListener('click', () => navigateBrowserTab(activeWorkTab(), bm.url));
    chip.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      bookmarks = bookmarks.filter((b) => b.url !== bm.url);
      saveBookmarks(); renderBookmarks(); updateBrowserChrome();
    });
    bar.appendChild(chip);
  });
}
function updateBrowserChrome() {
  const tab = activeWorkTab();
  const isBrowser = Boolean(tab && tab.browser);
  $('browserNav').classList.toggle('hidden', !isBrowser);
  $('previewName').classList.toggle('hidden', isBrowser);
  $('previewDownload').classList.toggle('hidden', isBrowser);
  if (!isBrowser) { $('bookmarksBar').classList.add('hidden'); return; }
  const view = tab.webview;
  const ready = Boolean(view && tab.webviewReady);
  $('browserBack').disabled = !(ready && view.canGoBack());
  $('browserForward').disabled = !(ready && view.canGoForward());
  $('browserReload').classList.toggle('loading', Boolean(tab.loading));
  $('browserReload').textContent = tab.loading ? '↻' : '↻';
  const url = tab.url || '';
  const isStartPage = !url || url === 'about:blank';
  const start = $('browserStart');
  if (start) {
    start.classList.toggle('hidden', !isStartPage || Boolean(tab.error));
    $('browserStartTitle').textContent = t('browserStartTitle');
    $('browserStartInput').placeholder = t('browserSearchPlaceholder');
    $('browserStartInput').dir = I18n.dirFor(appLang);
    $('browserStartGo').setAttribute('aria-label', t('browserSearchPlaceholder'));
  }
  $('previewUrl').placeholder = t('browserAddressPlaceholder');
  $('previewUrl').dir = $('previewUrl').value ? 'ltr' : I18n.dirFor(appLang);
  if (document.activeElement !== $('previewUrl')) {
    $('previewUrl').value = isStartPage ? '' : url;
  }
  $('browserLock').textContent = url.startsWith('https://') ? '🔒' : '🌐';
  const starred = bookmarks.some((b) => b.url === url);
  $('browserStar').textContent = starred ? '★' : '☆';
  $('browserStar').classList.toggle('starred', starred);
  renderBookmarks();
  const err = $('browserError');
  if (tab.error) {
    $('browserErrorTitle').textContent = t('browserErrorTitle');
    $('browserErrorBody').textContent = t('browserErrorBody', { url: tab.error.url || url });
    $('browserErrorDetail').textContent = tab.error.detail || '';
    $('browserRetry').textContent = t('browserRetry');
    $('browserErrorExternal').textContent = t('browserOpenExternal');
    err.classList.remove('hidden');
  } else err.classList.add('hidden');
}
function ensureBrowserView(tab) {
  if (tab.webview) return tab.webview;
  const view = document.createElement('webview');
  view.setAttribute('partition', 'persist:nemo-browser');
  view.setAttribute('useragent', browserUserAgent());
  view.setAttribute('allowpopups', '');
  view.dataset.tabId = String(tab.id);
  tab.webview = view; tab.webviewReady = false; tab.loading = false;
  const sync = () => {
    try {
      const url = view.getURL();
      if (url && url !== 'about:blank') tab.url = url;
    } catch (_) {}
    if (activeWorkTab() === tab) updateBrowserChrome();
  };
  view.addEventListener('dom-ready', () => {
    tab.webviewReady = true;
    /* Navigation requested before dom-ready is lost by the guest
       (src set pre-attach stays about:blank) — replay it now. */
    try {
      const target = tab.pendingUrl || tab.url;
      tab.pendingUrl = '';
      const current = view.getURL();
      if (target && target !== 'about:blank' && current !== target) {
        view.loadURL(target).catch(() => {});
      }
    } catch (_) {}
    sync();
  });
  view.addEventListener('did-start-loading', () => { tab.loading = true; tab.error = null; sync(); });
  view.addEventListener('did-stop-loading', () => { tab.loading = false; sync(); });
  view.addEventListener('did-navigate', (e) => {
    /* The guest's initial about:blank must not clobber a real
       pending navigation (that left YouTube blank, v0.7.4 test). */
    if (e.url === 'about:blank' && tab.url && tab.url !== 'about:blank') return;
    tab.url = e.url; tab.error = null; sync();
  });
  view.addEventListener('did-navigate-in-page', (e) => { if (e.isMainFrame) { tab.url = e.url; sync(); } });
  view.addEventListener('page-title-updated', (e) => {
    if (e.title) { tab.title = e.title.slice(0, 60); renderWorkTabs(); }
  });
  view.addEventListener('page-favicon-updated', (e) => {
    if (e.favicons && e.favicons[0]) { tab.favicon = e.favicons[0]; renderWorkTabs(); }
  });
  view.addEventListener('did-fail-load', (e) => {
    if (!e.isMainFrame || e.errorCode === -3) return; // -3 = aborted (redirects)
    tab.loading = false;
    tab.error = { url: e.validatedURL || tab.url,
      detail: `${e.errorCode} ${e.errorDescription || ''}`.trim() };
    sync();
  });
  view.addEventListener('new-window', (e) => {
    e.preventDefault();
    if (e.url) openBrowserTab(e.url);
  });
  view.src = tab.url || 'about:blank';
  $('browserViews').appendChild(view);
  return view;
}
function showBrowserTab(tab) {
  $('browserViews').classList.remove('hidden');
  $('previewFrame').classList.add('hidden');
  $('previewCanvas').classList.add('hidden');
  $('previewText').classList.add('hidden');
  workTabs.forEach((other) => {
    if (other.webview) other.webview.classList.toggle('hidden', other !== tab);
  });
  if (window.desktop) ensureBrowserView(tab);
  else { // plain-browser demo fallback: iframe (may be frame-blocked)
    const frame = $('previewFrame');
    frame.classList.remove('hidden'); frame.removeAttribute('sandbox');
    frame.removeAttribute('srcdoc'); if (tab.url) frame.src = tab.url;
  }
  updateBrowserChrome();
}
function navigateBrowserTab(tab, input) {
  const url = normalizeBrowserUrl(input);
  if (!tab || !url) return;
  tab.browser = true; tab.url = url; tab.error = null;
  try { tab.title = new URL(url).hostname; } catch (_) {}
  showBrowserTab(tab);
  if (tab.webview) {
    if (tab.webviewReady) tab.webview.loadURL(url).catch(() => {});
    else tab.pendingUrl = url; // replayed on dom-ready
  }
  renderWorkTabs(); updateBrowserChrome();
}
function openBrowserTab(url) {
  const tab = createWorkTab('preview', 'Browser');
  tab.browser = true;
  setWorkPanelOpen(true);
  if (url) navigateBrowserTab(tab, url);
  else { tab.url = ''; tab.title = t('newBrowser'); showBrowserTab(tab); renderWorkTabs(); }
  return tab;
}

let previewPdfState = null; // { name, blob, text, canvasShown }
function pdfPluginAvailable() {
  try {
    const mime = navigator.mimeTypes && navigator.mimeTypes['application/pdf'];
    return !!(mime && mime.enabledPlugin);
  } catch (_) { return false; }
}
async function drawPdfCanvas(name, blob, text) {
  const canvas = $('previewCanvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width; const H = canvas.height;
  ctx.fillStyle = '#e8e8ee'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 12;
  ctx.fillRect(70, 14, W - 140, H - 28);
  ctx.shadowBlur = 0;
  let body = text || '';
  if (!body) {
    try {
      const parsed = await Docs.parseFile({ name, arrayBuffer: await blob.arrayBuffer() });
      body = parsed.text || '';
    } catch (_) { body = ''; }
  }
  const lines = (body || (name + ' — ' + Attach.formatSize(blob.size)))
    .split(/\n/).flatMap((line) => {
      const out = [];
      let rest = line;
      while (rest.length > 72) { out.push(rest.slice(0, 72)); rest = rest.slice(72); }
      out.push(rest); return out;
    }).slice(0, 17);
  const rtl = /[\u0600-\u06ff]/.test(body);
  ctx.fillStyle = '#16161f';
  ctx.font = '17px sans-serif';
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = rtl ? 'right' : 'left';
  lines.forEach((line, i) => {
    ctx.fillText(line.slice(0, 80), rtl ? W - 100 : 100, 58 + i * 23);
  });
  canvas.dataset.rendered = lines.join(' ').slice(0, 120);
  return body;
}
function showPdfCanvas(show) {
  const frame = $('previewFrame'); const canvas = $('previewCanvas');
  if (previewPdfState) previewPdfState.canvasShown = show;
  canvas.classList.toggle('hidden', !show);
  frame.classList.toggle('hidden', show);
  if (show && previewPdfState) {
    drawPdfCanvas(previewPdfState.name, previewPdfState.blob, previewPdfState.text);
  }
}
function previewContent(name, blob, text, opts) {
  if (!opts || !opts.fromTab) {
    createWorkTab('preview', name, { name, blob, text });
    setWorkPanelOpen(true);
    return;
  }
  previewBlob = blob; previewFileName = name; previewTextContent = text;
  if (!(opts && opts.browser)) {
    $('browserViews').classList.add('hidden');
    $('browserNav').classList.add('hidden');
    $('bookmarksBar').classList.add('hidden');
    $('previewName').classList.remove('hidden');
    $('previewDownload').classList.remove('hidden');
  }
  $('previewName').textContent = name;
  const frame = $('previewFrame'); const pre = $('previewText');
  const canvas = $('previewCanvas'); const toggle = $('previewPdfToggle');
  const ext = Attach.extOf(name);
  previewPdfState = null;
  toggle.classList.add('hidden');
  if (opts && opts.browser) {
    const tab = activeWorkTab();
    if (tab) { tab.browser = true; if (opts.url) navigateBrowserTab(tab, opts.url); else showBrowserTab(tab); }
  } else if (ext === 'html' || ext === 'htm') {
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.classList.remove('hidden'); pre.classList.add('hidden'); canvas.classList.add('hidden');
    frame.removeAttribute('src'); frame.srcdoc = text || '';
  } else if (ext === 'pdf') {
    /* v0.7.2: plugins:true in main enables the Chromium PDF viewer,
       but a blob-URL iframe still rendered blank grey in live
       Electron testing, so the guaranteed canvas page (rendered
       from the extracted text) shows FIRST; the page toggle
       switches to the plugin viewer. Never a blank grey box. */
    previewPdfState = { name, blob, text, canvasShown: false };
    toggle.classList.remove('hidden');
    pre.classList.add('hidden');
    frame.removeAttribute('sandbox'); // Chromium PDF plugin needs it
    frame.removeAttribute('srcdoc');
    frame.src = URL.createObjectURL(blob);
    showPdfCanvas(true); // canvas first; toggle -> plugin viewer
  } else if (Attach.classify({ name, type: blob.type }) === 'image') {
    frame.removeAttribute('sandbox');
    frame.classList.remove('hidden'); pre.classList.add('hidden'); canvas.classList.add('hidden');
    frame.removeAttribute('srcdoc'); frame.src = URL.createObjectURL(blob);
  } else if (text != null) {
    frame.classList.add('hidden'); canvas.classList.add('hidden'); pre.classList.remove('hidden');
    pre.textContent = text;
  } else {
    frame.classList.add('hidden'); canvas.classList.add('hidden'); pre.classList.remove('hidden');
    pre.textContent = name + ' — ' + Attach.formatSize(blob.size);
  }
}
/* Full terminal (v0.7.4): real shells (PowerShell/CMD/Git Bash/WSL/
   Bash…) as persistent sessions, ANSI colors, history, Ctrl+C,
   clear, cwd prompt, copy/paste, font resize. JS/Python stay as
   sandbox modes in the same selector. Destructive commands are
   approval-gated in main. */
const ANSI_COLORS = ['#1e1e2e','#f38ba8','#a6e3a1','#f9e2af','#89b4fa','#cba6f7','#94e2d5','#bac2de'];
const ANSI_BRIGHT = ['#585b70','#f38ba8','#a6e3a1','#f9e2af','#89b4fa','#cba6f7','#94e2d5','#ffffff'];
function ansiToHtml(text) {
  const esc = (x) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let html = ''; let bold = false; let color = ''; let bg = '';
  const parts = String(text).split(/\x1b\[([0-9;]*)m/);
  const wrap = (chunk) => {
    if (!chunk) return '';
    const style = [color ? `color:${color}` : '', bg ? `background:${bg}` : ''].filter(Boolean).join(';');
    const cls = bold ? ' class="ansi-bold"' : '';
    return (style || cls) ? `<span${cls}${style ? ` style="${style}"` : ''}>${esc(chunk)}</span>` : esc(chunk);
  };
  parts.forEach((part, i) => {
    if (i % 2 === 0) { html += wrap(part.replace(/\x1b\][^\x07]*\x07/g, '').replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')); return; }
    const codes = part === '' ? [0] : part.split(';').map(Number);
    for (let j = 0; j < codes.length; j += 1) {
      const c = codes[j];
      if (c === 0) { bold = false; color = ''; bg = ''; }
      else if (c === 1) bold = true;
      else if (c === 22) bold = false;
      else if (c >= 30 && c <= 37) color = ANSI_COLORS[c - 30];
      else if (c >= 90 && c <= 97) color = ANSI_BRIGHT[c - 90];
      else if (c === 39) color = '';
      else if (c >= 40 && c <= 47) bg = ANSI_COLORS[c - 40];
      else if (c === 49) bg = '';
      else if ((c === 38 || c === 48) && codes[j + 1] === 5) {
        const n = codes[j + 2] || 0;
        const col = n < 8 ? ANSI_COLORS[n] : n < 16 ? ANSI_BRIGHT[n - 8] : `rgb(${Math.min(255, (n - 16) * 10)},160,220)`;
        if (c === 38) color = col; else bg = col;
        j += 2;
      } else if ((c === 38 || c === 48) && codes[j + 1] === 2) {
        const col = `rgb(${codes[j + 2] || 0},${codes[j + 3] || 0},${codes[j + 4] || 0})`;
        if (c === 38) color = col; else bg = col;
        j += 4;
      }
    }
  });
  return html;
}
function terminalAppend(tab, text) {
  const out = $('terminalOutput');
  let clean = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n')
    .replace(/.*bash: cannot set terminal process group.*\n?/g, '')
    .replace(/.*bash: no job control in this shell\n?/g, '');
  const markers = [...clean.matchAll(/__NEMO_CWD__([^\n]*)\n?/g)];
  if (markers.length) {
    tab.cwd = markers[markers.length - 1][1].trim();
    clean = clean.replace(/__NEMO_CWD__[^\n]*\n?/g, '');
    if (activeWorkTab() === tab) updateTerminalChrome(tab);
  }
  /* Interactive shells print the prompt, then echo the typed line
     after a second prompt — drop the empty duplicate prompt line. */
  clean = clean.replace(/^([^\n]*[#$])\s*\n(?=\1\s)/gm, '');
  if (!clean) return;
  out.insertAdjacentHTML('beforeend', ansiToHtml(clean));
  while (out.innerHTML.length > 300000) out.removeChild(out.firstChild);
  out.scrollTop = out.scrollHeight;
}
function updateTerminalChrome(tab) {
  const cwd = (tab && tab.cwd) || '';
  $('terminalCwd').textContent = cwd;
  $('terminalCwd').title = cwd;
  const short = cwd ? cwd.split(/[\\/]/).filter(Boolean).pop() : '';
  $('terminalPrompt').textContent = short ? short + ' $' : '$';
  $('terminalPrompt').title = cwd;
}
function terminalColsRows() {
  const out = $('terminalOutput');
  const font = parseFloat(getComputedStyle(out).fontSize) || 12.5;
  return {
    cols: Math.max(40, Math.floor(out.clientWidth / (font * 0.6))),
    rows: Math.max(10, Math.floor(out.clientHeight / (font * 1.6))),
  };
}
async function ensureTerminalSession(tab, shell) {
  if (!window.desktop || !window.desktop.terminalStart) return false;
  if (tab.sessionShell === shell && tab.sessionStarted) return true;
  const { cols, rows } = terminalColsRows();
  const result = await window.desktop.terminalStart({
    sessionId: 'tab-' + tab.id, shell, cwd: tab.cwd || undefined, cols, rows,
  });
  if (result && result.ok) {
    tab.sessionShell = shell; tab.sessionStarted = true;
    tab.cwd = result.cwd || tab.cwd;
    updateTerminalChrome(tab);
    return true;
  }
  terminalAppend(tab, `\n[shell failed: ${(result && result.error) || 'unknown'}]\n`);
  return false;
}
async function runTerminal() {
  const tab = activeWorkTab();
  if (!tab || tab.type !== 'terminal') return;
  const lang = $('terminalLang').value;
  const code = $('terminalInput').value.trim();
  if (!code) return;
  tab.history = tab.history || [];
  if (tab.history[tab.history.length - 1] !== code) tab.history.push(code);
  tab.historyIndex = tab.history.length;
  $('terminalInput').value = '';
  if (code === 'clear' || code === 'cls') { $('terminalOutput').innerHTML = ''; return; }
  /* Real shells echo the command themselves; only sandbox modes
     need the renderer-side prompt echo (else duplicated lines). */
  if (['javascript', 'python', 'shell'].includes(lang) || lang.startsWith('lang:')) {
    terminalAppend(tab, ($('terminalPrompt').textContent || '$') + ' ' + code + '\n');
  }
  if (lang.startsWith('lang:')) {
    /* v0.7.5: any language from the terminal selector. */
    const result = await executeCodeBlock(
      { lang: lang.slice(5), code }, { reuseTab: true, noReview: true });
    if (!result.ok) openCodeReview({ lang: lang.slice(5), code }, { result });
    return;
  }
  if (lang === 'javascript' || lang === 'python') {
    const result = window.desktop && window.desktop.runCode
      ? await window.desktop.runCode({ lang, code })
      : { ok: false, error: 'sandbox needs the desktop app' };
    terminalAppend(tab, (result.output || '')
      + (result.error ? '\n❌ ' + result.error : '')
      + (result.ok && !result.output ? '✅' : '') + '\n');
    return;
  }
  if (lang === 'shell') { // legacy one-shot, approval in main
    const result = window.desktop && window.desktop.runShell
      ? await window.desktop.runShell({ command: code })
      : { ok: false, error: 'shell needs the desktop app' };
    terminalAppend(tab, (result.output || '')
      + (result.error ? '\n❌ ' + result.error : '') + '\n');
    return;
  }
  if (await ensureTerminalSession(tab, lang)) {
    await window.desktop.terminalInput({ sessionId: 'tab-' + tab.id, line: code });
  }
}
let terminalFontSize = 13.5;
function setTerminalFont(delta) {
  terminalFontSize = Math.min(20, Math.max(10, terminalFontSize + delta));
  $('terminalOutput').style.fontSize = terminalFontSize + 'px';
  const tab = activeWorkTab();
  if (tab && tab.sessionStarted && window.desktop && window.desktop.terminalResize) {
    window.desktop.terminalResize({ sessionId: 'tab-' + tab.id, ...terminalColsRows() }).catch(() => {});
  }
}
async function populateShellSelector() {
  const select = $('terminalLang');
  if (!select || !window.desktop || !window.desktop.terminalShells) return;
  try {
    const shells = await window.desktop.terminalShells();
    shells.forEach((shell) => {
      const opt = document.createElement('option');
      opt.value = shell.id; opt.textContent = shell.label;
      select.appendChild(opt);
    });
    if (Languages) {
      const group = document.createElement('optgroup');
      group.label = '🌍 ' + Languages.count + ' languages';
      for (const l of Languages.LANGS) {
        const opt = document.createElement('option');
        opt.value = 'lang:' + l.id; opt.textContent = l.name;
        group.appendChild(opt);
      }
      select.appendChild(group);
    }
    if (shells.length) select.value = shells[0].id;
  } catch (_) {}
}
if ($('workPanelBtn')) {
  $('workPanelBtn').addEventListener('click', () => setWorkPanelOpen(!workPanelOpen, 'terminal'));
  const newTabBtn = $('newWorkTab'); const newTabMenu = $('newTabMenu');
  if (newTabBtn && newTabMenu) {
    newTabBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = newTabMenu.classList.toggle('hidden') === false;
      newTabBtn.setAttribute('aria-expanded', String(open));
    });
    newTabMenu.querySelectorAll('[data-new-tab]').forEach((item) => {
      item.addEventListener('click', () => {
        newTabMenu.classList.add('hidden');
        newTabBtn.setAttribute('aria-expanded', 'false');
        showWorkPanel(item.dataset.newTab, { newTab: true });
      });
    });
    document.addEventListener('click', (e) => {
      if (!newTabMenu.classList.contains('hidden') && !newTabMenu.contains(e.target)) {
        newTabMenu.classList.add('hidden');
        newTabBtn.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !newTabMenu.classList.contains('hidden')) {
        newTabMenu.classList.add('hidden');
        newTabBtn.setAttribute('aria-expanded', 'false');
        newTabBtn.focus();
      }
    });
  }
  $('closeWorkPanel').addEventListener('click', () => setWorkPanelOpen(false));
  $('terminalRun').addEventListener('click', runTerminal);
  $('terminalClear').addEventListener('click', () => { $('terminalOutput').innerHTML = ''; $('terminalInput').focus(); });
  $('terminalFontUp').addEventListener('click', () => setTerminalFont(1));
  $('terminalFontDown').addEventListener('click', () => setTerminalFont(-1));
  $('terminalLang').addEventListener('change', async () => {
    const tab = activeWorkTab();
    if (!tab || tab.type !== 'terminal') return;
    const shell = $('terminalLang').value;
    if (!['javascript', 'python', 'shell'].includes(shell) && !shell.startsWith('lang:')) {
      tab.sessionStarted = false;
      await ensureTerminalSession(tab, shell);
    }
    $('terminalInput').focus();
  });
  $('terminalInput').addEventListener('keydown', async (e) => {
    const tab = activeWorkTab();
    if (e.key === 'Enter') { runTerminal(); return; }
    if (!tab) return;
    tab.history = tab.history || [];
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (tab.history.length) {
        tab.historyIndex = Math.max(0, (tab.historyIndex == null ? tab.history.length : tab.historyIndex) - 1);
        $('terminalInput').value = tab.history[tab.historyIndex] || '';
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      tab.historyIndex = Math.min(tab.history.length, (tab.historyIndex || 0) + 1);
      $('terminalInput').value = tab.history[tab.historyIndex] || '';
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
      e.preventDefault(); $('terminalOutput').innerHTML = '';
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c'
      && !window.getSelection().toString()) {
      e.preventDefault();
      terminalAppend(tab, '^C\n');
      if (window.desktop && window.desktop.terminalInterrupt) {
        await window.desktop.terminalInterrupt({ sessionId: 'tab-' + tab.id, cwd: tab.cwd || '' });
      }
    }
  });
  if (window.desktop && window.desktop.onTerminalData) {
    window.desktop.onTerminalData(({ sessionId, data }) => {
      const tab = workTabs.find((t) => 'tab-' + t.id === sessionId);
      if (!tab) return;
      if (activeWorkTab() === tab) terminalAppend(tab, data);
      else { tab.pendingOutput = (tab.pendingOutput || '') + data; }
    });
  }
  populateShellSelector();
  const urlBar = $('previewUrl');
  if (urlBar) {
    urlBar.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') navigateBrowserTab(activeWorkTab(), urlBar.value);
      if (e.key === 'Escape') urlBar.blur();
    });
    urlBar.addEventListener('focus', () => urlBar.select());
  }
  const startSearch = $('browserStartSearch');
  if (startSearch) {
    startSearch.addEventListener('submit', (e) => {
      e.preventDefault();
      navigateBrowserTab(activeWorkTab(), $('browserStartInput').value);
    });
  }
  document.querySelectorAll('[data-browser-shortcut]').forEach((btn) => {
    btn.addEventListener('click', () => navigateBrowserTab(activeWorkTab(), btn.dataset.browserShortcut));
  });
  $('browserBack').addEventListener('click', () => {
    const tab = activeWorkTab();
    if (tab && tab.webview && tab.webviewReady && tab.webview.canGoBack()) tab.webview.goBack();
  });
  $('browserForward').addEventListener('click', () => {
    const tab = activeWorkTab();
    if (tab && tab.webview && tab.webviewReady && tab.webview.canGoForward()) tab.webview.goForward();
  });
  $('browserReload').addEventListener('click', () => {
    const tab = activeWorkTab();
    if (!tab || !tab.webview) return;
    if (tab.loading) tab.webview.stop();
    else if (tab.webviewReady) tab.webview.reload();
  });
  const openCurrentExternal = () => {
    const tab = activeWorkTab();
    const url = tab && (tab.error ? tab.error.url : tab.url);
    if (!url) return;
    if (window.desktop && window.desktop.openExternal) window.desktop.openExternal(url);
    else window.open(url, '_blank', 'noopener');
  };
  $('browserExternal').addEventListener('click', openCurrentExternal);
  $('browserErrorExternal').addEventListener('click', openCurrentExternal);
  $('browserRetry').addEventListener('click', () => {
    const tab = activeWorkTab();
    if (tab) navigateBrowserTab(tab, tab.error ? tab.error.url : tab.url);
  });
  $('browserStar').addEventListener('click', () => {
    const tab = activeWorkTab();
    if (!tab || !tab.url) return;
    if (bookmarks.some((b) => b.url === tab.url)) {
      bookmarks = bookmarks.filter((b) => b.url !== tab.url);
    } else {
      bookmarks.push({ url: tab.url, title: tab.title || tab.url, favicon: tab.favicon || '' });
    }
    saveBookmarks(); updateBrowserChrome();
  });
  if (window.desktop && window.desktop.onBrowserNewTab) {
    window.desktop.onBrowserNewTab((url) => openBrowserTab(url));
  }
  $('previewDownload').addEventListener('click', () => {
    if (previewBlob) downloadBlob(previewBlob, previewBlob.type, 'nemo-file', previewFileName);
  });
  $('previewPdfToggle').addEventListener('click', () => {
    if (previewPdfState) showPdfCanvas(!previewPdfState.canvasShown);
  });
}
/* Create file any extension: brain writes content, FileMaker builds
   real bytes, preview + download chip. */
async function handleCreateFile(intent, text, bubble, agent) {
  let content = intent.topic && intent.topic.length > 120 ? intent.topic : '';
  if (!content) {
    try {
      const r = await askBrain(agent,
        'Create the full content for a .' + intent.ext + ' file. Topic/request: '
        + (intent.topic || text) + '. Reply with ONLY the file content, no explanation'
        + (intent.ext === 'html' ? ', a complete self-contained HTML page.' : '.'),
        null, [], null, '', false, null, currentReplyLang);
      content = Experts.extractCodeBlocks(r.text)[0]?.code || r.text.trim();
    } catch (_) { content = intent.topic || text; }
  }
  let made = FileMaker.makeFile(intent.ext, content);
  if (intent.ext === 'pdf' && /[\u0600-\u06ff]/.test(content)) {
    /* Arabic PDF: render text to canvas (correct shaping) and embed
       as image — raw Helvetica Tj would be mojibake. */
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1240; canvas.height = 1754;
      const x = canvas.getContext('2d');
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, canvas.width, canvas.height);
      x.fillStyle = '#111111'; x.font = '34px sans-serif'; x.direction = 'rtl';
      x.textAlign = 'right';
      content.split('\n').slice(0, 40).forEach((line, i) => {
        x.fillText(line.slice(0, 90), canvas.width - 70, 110 + i * 52);
      });
      const jpeg = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.9));
      const bytes = new Uint8Array(await jpeg.arrayBuffer());
      made = { ext: 'pdf', mime: 'application/pdf',
        bytes: FileMaker.makePdfImage(bytes, canvas.width, canvas.height) };
    } catch (_) {}
  }
  const blob = new Blob([made.bytes], { type: made.mime });
  const name = (intent.name ? intent.name + '.' : 'nemo-file.') + made.ext;
  bubble.remove();
  const div = addMessage('📎 ' + name + ' (' + Attach.formatSize(blob.size) + ')', 'assistant',
    null, null, null, { type: 'file', blob, mime: made.mime, name });
  attachRegenerate(div);
  previewContent(name, blob, ['html','htm','txt','md','csv','json','js','py','pdf'].includes(made.ext) ? content : null);
}


/* Books (legal only) + drugs (trusted sources) handlers. */
async function handleBookSearch(intent, bubble) {
  /* v0.7.2: Gutenberg + OpenLibrary in PARALLEL, each bounded by
     an ~8s AbortController timeout — a hung source can no longer
     stall the chat, and the empty message is about books. */
  const [gutenberg, openLibrary] = await Promise.allSettled([
    Encyclopedia.fetchJson(Encyclopedia.gutenbergUrl(intent.query), { timeoutMs: 8000 }),
    Encyclopedia.fetchJson(Encyclopedia.openLibraryUrl(intent.query), { timeoutMs: 8000 }),
  ]);
  const found = [];
  if (gutenberg.status === 'fulfilled') found.push(...Encyclopedia.parseGutenberg(gutenberg.value));
  if (openLibrary.status === 'fulfilled') found.push(...Encyclopedia.parseOpenLibrary(openLibrary.value));
  bubble.remove();
  if (!found.length) {
    const div = addMessage(rt('bookNone', { query: intent.query }), 'assistant');
    attachRegenerate(div); return;
  }
  const text = found.map((b) => '📚 ' + b.title
    + (b.author ? ' — ' + b.author : '') + (b.year ? ' (' + b.year + ')' : '')
    + '\n' + b.source + ': ' + b.url
    + (b.download ? '\n⬇ ' + b.download : '')).join('\n\n');
  const div = addMessage(text, 'assistant'); attachRegenerate(div);
  const row = document.createElement('div'); row.className = 'sources';
  for (const b of found.slice(0, 5)) {
    const chip = document.createElement('button');
    chip.type = 'button'; chip.className = 'source-chip';
    chip.textContent = b.source;
    chip.addEventListener('click', () => {
      openBrowserTab(b.download || b.url);
    });
    row.appendChild(chip);
  }
  div.after(row);
}
async function handleDrugInfo(intent, bubble, agent) {
  let info = null;
  try {
    info = Encyclopedia.parseFda(await Encyclopedia.fetchJson(
      Encyclopedia.fdaUrl(intent.drug), { timeoutMs: 8000 }));
  } catch (_) { /* timeout/HTTP: fall through to the brain + disclaimer */ }
  bubble.remove();
  let text;
  if (info && (info.active || info.generic)) {
    text = '💊 ' + (info.brand || intent.drug)
      + (info.generic ? '\n' + info.generic : '')
      + (info.active ? '\n' + info.active : '')
      + (info.purpose ? '\n' + info.purpose : '')
      + (info.warnings ? '\n⚠️ ' + info.warnings : '')
      + '\n\n' + Encyclopedia.MEDICAL_DISCLAIMER;
  } else {
    try {
      const r = await askBrain(agent,
        'What is the active ingredient of the drug "' + intent.drug
        + '"? Answer from trusted medical knowledge (DailyMed/FDA/PubMed style), '
        + 'information only, no dosage prescription.', null, [], null, '', false, null, currentReplyLang);
      text = r.text.trim() + '\n\n' + Encyclopedia.MEDICAL_DISCLAIMER;
    } catch (_) {
      text = Encyclopedia.MEDICAL_DISCLAIMER;
    }
  }
  const div = addMessage(text, 'assistant'); attachRegenerate(div);
  const row = document.createElement('div'); row.className = 'sources';
  for (const [label, url] of [['DailyMed', 'https://dailymed.nlm.nih.gov/dailymed/search.cfm?query=' + encodeURIComponent(intent.drug)],
      ['FDA', 'https://www.fda.gov/drugs'], ['PubMed', 'https://pubmed.ncbi.nlm.nih.gov/?term=' + encodeURIComponent(intent.drug)]]) {
    const chip = document.createElement('button');
    chip.type = 'button'; chip.className = 'source-chip'; chip.textContent = label;
    chip.addEventListener('click', () => {
      openBrowserTab(url);
    });
    row.appendChild(chip);
  }
  div.after(row);
}


/* Helper-agent manager (v0.7.1): registry of 50+ specialties,
   spawns only the needed helpers (cap 5) in parallel with progress
   chips, then synthesizes with sources. Never 200 running. */
async function handleDeepResearch(text, bubble, agent) {
  setWorkingStatus(bubble, rt('workingSearching'));
  const helpers = Experts.planHelpers(text);
  const row = document.createElement('div'); row.className = 'sources';
  const chips = helpers.map((h) => {
    const chip = document.createElement('span');
    chip.className = 'source-chip'; chip.textContent = '⏳ ' + h.id;
    row.appendChild(chip); return chip;
  });
  bubble.after(row);
  const Search = window.NemoSearch;
  let sources = [];
  try {
    sources = (window.desktop && window.desktop.searchSources)
      ? await window.desktop.searchSources(text)
      : await Search.searchSources(text, { fetchFn: (u, o) => fetch(u, o), timeoutMs: 7000 });
  } catch (_) {}
  const sourceContext = Search.buildSourceContext(sources);
  const results = await Experts.runHelperQueue(helpers, async (h, i) => {
    try {
      const r = await askBrain(agent,
        'You are the ' + h.id + ' helper agent. Task: ' + h.task
        + '. Question: ' + text + '\nUse the sources, be concise, flag uncertainty.',
        null, [], null, sourceContext, false, null, currentReplyLang);
      chips[i].textContent = '✅ ' + h.id;
      return '[' + h.id + '] ' + r.text.trim();
    } catch (_) {
      chips[i].textContent = '⚠️ ' + h.id;
      return '[' + h.id + '] (unavailable)';
    }
  }, 5); // unlimited helpers, max 5 parallel, rest queue
  let reply;
  try {
    const synth = await askBrain(agent,
      'Synthesize one final answer from these helper reports, with citations to sources. Question: '
      + text + '\n\n' + results.join('\n\n'),
      null, [], null, sourceContext, false, null, currentReplyLang);
    reply = synth.text.trim();
  } catch (_) {
    reply = results.join('\n\n');
  }
  await revealText(bubble, reply);
  finalizeAssistant(bubble, reply, { sources, confidence: Search.confidenceFor(sources).level });
}

/* Run-code intent (v0.7.5): ANY language. «رن انت الكود» executes
   the provided or last code block; errors show where + fix. */
function lastCodeBlocks(text) {
  let blocks = Experts.extractCodeBlocks(text || '');
  if (!blocks.length) {
    const msgs = (activeChat && activeChat.messages) || [];
    for (let i = msgs.length - 1; i >= 0 && !blocks.length; i -= 1) {
      blocks = Experts.extractCodeBlocks(msgs[i].text || '');
    }
  }
  return blocks;
}
async function executeCodeBlock(block, opts) {
  const o = opts || {};
  const resolved = Languages ? Languages.resolve(block.lang, block.code) : null;
  const lang = resolved && resolved.lang;
  const name = lang ? lang.name : (block.lang || 'code');
  if (lang && lang.kind === 'markup' && lang.id === 'html') {
    previewContent('preview.html', new Blob([block.code], { type: 'text/html' }), block.code);
    return { ok: true, output: '👁 HTML preview', lang: 'html', name };
  }
  await showWorkPanel('terminal', { newTab: !o.reuseTab, title: 'Terminal · ' + name });
  const tab = activeWorkTab();
  terminalAppend(tab, '$ [' + name + '] ' + block.code.split('\n')[0].slice(0, 120) + '\n');
  let result = window.desktop && window.desktop.runCode
    ? await window.desktop.runCode({ lang: block.lang, code: block.code, stdin: o.stdin })
    : { ok: false, error: 'runner needs the desktop app' };
  terminalAppend(tab, (result.ok ? '✅ ' : '❌ ')
    + (result.output || '') + (result.error ? '\n' + result.error : '')
    + (result.guidance ? '\n' + result.guidance : '')
    + (result.runtime ? '\n[' + result.runtime + ']' : '') + '\n');
  if (!result.ok && !o.noReview && result.error !== 'cancelled by user') {
    openCodeReview(block, { result });
  }
  return result;
}
/* Code review panel (v0.7.5): problems where + «لو عملت كذا هتبقى
   صح», diff of the proposed fix, apply + rerun verify loop. */
function reviewText(key) { return rt(key); }
function openCodeReview(block, opts) {
  const o = opts || {};
  const resolved = Languages ? Languages.resolve(block.lang, block.code) : null;
  const lang = resolved && resolved.lang;
  const data = { block, langId: lang ? lang.id : (block.lang || ''),
    name: lang ? lang.name : (block.lang || 'code'),
    result: o.result || null, clean: Boolean(o.clean),
    proposed: null, status: '' };
  if (data.clean && CodeReview) {
    data.proposed = CodeReview.cleanCode(data.langId, block.code);
  }
  const tab = createWorkTab('review', '🔍 ' + data.name, data);
  setWorkPanelOpen(true);
  return tab;
}
function renderCodeReview(tab) {
  const body = $('reviewBody'); if (!body || !tab.review) return;
  const d = tab.review;
  $('reviewTitle').textContent = '🔍 ' + d.name + ' — '
    + rt('codeReview');
  body.innerHTML = '';
  const issues = CodeReview ? CodeReview.analyze(d.langId, d.block.code) : [];
  if (d.result && !d.result.ok && d.result.error
      && d.result.error !== 'cancelled by user' && CodeReview) {
    issues.unshift(CodeReview.runtimeIssue(d.result));
    if (d.result.guidance) issues.push(CodeReview.guidanceIssue(d.result.guidance));
  }
  const head = document.createElement('div');
  head.innerHTML = issues.length
    ? '<strong>' + issues.length + '</strong> '
      + rt('problemsFound')
    : '<span class="review-ok">✅ ' + rt('noProblems') + '</span>';
  body.appendChild(head);
  for (const it of issues) {
    const el = document.createElement('div');
    el.className = 'review-issue ' + it.severity;
    const loc = document.createElement('span'); loc.className = 'loc';
    loc.textContent = (it.severity === 'error' ? '❌ ' : it.severity === 'warn' ? '⚠️ ' : 'ℹ️ ')
      + 'line ' + it.line + ':' + it.col + ' · ' + it.code;
    const msg = document.createElement('div');
    msg.textContent = currentReplyLang === 'ar' && it.messageAr ? it.messageAr : it.message;
    const fix = document.createElement('div'); fix.className = 'fix';
    fix.textContent = '💡 ' + rt('ifYouDoThis')
      + (currentReplyLang === 'ar' && it.fixAr ? it.fixAr : it.fix);
    el.append(loc, msg, fix);
    body.appendChild(el);
  }
  if (d.status) {
    const st = document.createElement('div'); st.className = 'review-ok';
    st.textContent = d.status; body.appendChild(st);
  }
  const actions = document.createElement('div'); actions.className = 'review-actions';
  const mkBtn = (label, fn) => {
    const b = document.createElement('button'); b.type = 'button';
    b.textContent = label; b.addEventListener('click', fn); actions.appendChild(b);
    return b;
  };
  mkBtn('▶ ' + rt('runTest'), async () => {
    d.result = await executeCodeBlock(d.block, { noReview: true });
    d.status = d.result.ok ? '✅ ' + rt('passed')
      : '❌ ' + rt('stillFailing');
    activateWorkTab(tab.id); renderCodeReview(tab);
  });
  mkBtn('🧹 Clean Code', () => {
    d.proposed = CodeReview.cleanCode(d.langId, d.block.code);
    renderCodeReview(tab);
  });
  mkBtn('🛠 ' + rt('fixVerify'), async (e) => {
    e.target.disabled = true;
    await fixAndVerify(tab, issues);
    e.target.disabled = false;
  });
  if (d.proposed && d.proposed !== d.block.code) {
    mkBtn('✅ ' + rt('applyFix'), async () => {
      d.block = { ...d.block, code: d.proposed };
      d.proposed = null;
      d.result = await executeCodeBlock(d.block, { noReview: true });
      d.status = d.result.ok ? '✅ ' + rt('verifiedOk')
        : '❌ ' + rt('stillFailing');
      activateWorkTab(tab.id); renderCodeReview(tab);
    });
    mkBtn('📋 ' + rt('copyFixed'), async () => {
      if (await copyPlainText(d.proposed)) showToast(rt('copiedToast'));
    });
  }
  body.appendChild(actions);
  if (d.proposed) {
    const title = document.createElement('div');
    title.innerHTML = '<strong>Diff</strong> — '
      + rt('proposedChange');
    body.appendChild(title);
    const diff = document.createElement('div'); diff.className = 'review-diff';
    for (const op of CodeReview.diffLines(d.block.code, d.proposed)) {
      const row = document.createElement('span');
      row.className = op.type;
      row.textContent = (op.type === 'add' ? '+ ' : op.type === 'del' ? '- ' : '  ')
        + op.text;
      diff.appendChild(row);
    }
    body.appendChild(diff);
  }
}
async function fixAndVerify(tab, issues) {
  const d = tab.review;
  let code = CodeReview.cleanCode(d.langId, d.block.code);
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    let result = await executeCodeBlock({ lang: d.langId, code },
      { noReview: true, reuseTab: attempt > 1 });
    if (result.ok) {
      d.proposed = code === d.block.code ? null : code;
      d.result = result;
      d.status = '✅ ' + rt('verifiedOk') + ' (' + attempt + ')';
      activateWorkTab(tab.id); renderCodeReview(tab);
      return result;
    }
    /* Ask the brain for a corrected version, then loop. */
    try {
      const agent = routeAgent(code);
      const diag = (issues || []).map((i) => 'line ' + i.line + ': ' + i.message).join('\n');
      const fix = await askBrain(agent,
        'Fix this ' + d.name + ' code. Problems:\n' + diag
        + '\nRun error: ' + String(result.error || '').slice(0, 1500)
        + '\nReply with ONLY the corrected complete code in one fenced block, clean code style.\n```'
        + d.langId + '\n' + code + '\n```',
        null, [], null, '', false, null, currentReplyLang);
      const fixed = Experts.extractCodeBlocks(fix.text)[0];
      if (!fixed || fixed.code === code) break;
      code = fixed.code;
    } catch (_) { break; }
  }
  d.proposed = code === d.block.code ? null : code;
  d.status = '⚠️ ' + rt('proposedReady');
  activateWorkTab(tab.id); renderCodeReview(tab);
  return d.result;
}
async function handleRunCodeIntent(text, bubble) {
  setWorkingStatus(bubble, rt('workingRunning'));
  const blocks = lastCodeBlocks(text);
  bubble.remove();
  if (!blocks.length) {
    const div = addMessage(rt('runCodeNone'), 'assistant');
    attachRegenerate(div);
    return;
  }
  const result = await executeCodeBlock(blocks[0]);
  const output = (result.output || '') + (result.error ? '\n' + result.error : '')
    + (result.guidance ? '\n' + result.guidance : '');
  const reply = rt('runCodeDone') + '\n```\n' + (output.trim() || '✅') + '\n```';
  const div = addMessage(reply, 'assistant');
  attachRegenerate(div);
}
async function handleCodeReviewIntent(text, bubble, clean) {
  const blocks = lastCodeBlocks(text);
  bubble.remove();
  if (!blocks.length) {
    const div = addMessage(rt('runCodeNone'), 'assistant');
    attachRegenerate(div);
    return;
  }
  openCodeReview(blocks[0], { clean });
  const div = addMessage(clean ? rt('cleanProposal') : rt('reviewProposal'), 'assistant');
  attachRegenerate(div);
}

/* Project builder (v0.7.4): scaffold -> preview -> run -> zip.
   Stack decided by Projects.parseProjectIntent; brain may generate
   richer files (validated), template is the guaranteed floor. */
async function handleProjectBuild(intent, text, bubble, agent) {
  setWorkingStatus(bubble, rt('workingBuilding'));
  const tpl = Projects.templateFiles(intent);
  let files = tpl.files;
  try {
    const r = await Promise.race([
      askBrain(agent,
      'Build a complete ' + intent.stack + ' ' + intent.kind + ' project. Request: ' + text
      + '\nReply with ONLY JSON: {"files":[{"path":"index.html","content":"..."}]}'
      + ' — complete working files, no placeholders, max 12 files.',
      null, [], null, '', false, null, currentReplyLang),
      new Promise((_, reject) => setTimeout(() => reject(new Error('brain timeout')), 20000)),
    ]);
    const json = r.text.slice(r.text.indexOf('{'), r.text.lastIndexOf('}') + 1);
    const parsed = Projects.validateBrainFiles(JSON.parse(json).files);
    if (parsed && parsed.some((f) => /index\.html$/.test(f.path) || f.path === 'server.js')) {
      const names = new Set(parsed.map((f) => f.path));
      files = [...parsed, ...tpl.files.filter((f) => !names.has(f.path)
        && (f.path === 'package.json' || f.path === 'preview.html' || f.path === 'README.md'))];
    }
  } catch (_) { /* template floor */ }
  for (const f of files.slice(0, 6)) {
    setWorkingStatus(bubble, rt('workingEditing', { file: f.path }));
    await new Promise((r) => setTimeout(r, 180));
  }
  const name = Projects.slug(intent.name || intent.topic, 'nemo-project') + '-' + intent.stack;
  let dir = '';
  if (window.desktop && window.desktop.projectWrite) {
    const written = await window.desktop.projectWrite({ name, files });
    if (written && written.ok) dir = written.dir;
  }
  bubble.remove();
  const zipBytes = FileMaker.zipStore(files.map((f) => ({ name: f.path, data: f.content })));
  const zipBlob = new Blob([zipBytes], { type: 'application/zip' });
  const list = files.map((f) => '• ' + f.path).join('\n');
  const div = addMessage('🏗️ ' + name + ' (' + intent.stack + ')\n' + list
    + (dir ? '\n📁 ' + dir : ''), 'assistant', null, null, null,
    { type: 'file', blob: zipBlob, mime: 'application/zip', name: name + '.zip' });
  attachRegenerate(div);
  // Preview in browser tab (inline entry so it works before install).
  const previewFile = files.find((f) => f.path === tpl.preview)
    || files.find((f) => /index\.html$/.test(f.path));
  if (previewFile) {
    let html = previewFile.content;
    const css = files.find((f) => /(^|\/)style\.css$/.test(f.path));
    const js = files.find((f) => /(^|\/)(script|game|app)\.js$/.test(f.path));
    if (css && !html.includes('<style')) html = html.replace('</head>', '<style>' + css.content + '</style></head>');
    if (js && !html.includes(js.content.slice(0, 40))) {
      html = html.replace(/<script src="[^"]+"><\/script>/, '<script>' + js.content + '<\/script>');
    }
    previewContent(name + '/' + previewFile.path,
      new Blob([html], { type: 'text/html' }), html);
  }
  // Run in terminal tab with approval (install/dev/server).
  if (tpl.run && dir && window.desktop && window.desktop.projectApproveRun) {
    const approved = await window.desktop.projectApproveRun({ command: tpl.run, dir });
    if (approved && approved.ok) {
      await showWorkPanel('terminal', { newTab: true, title: 'Terminal · ' + name });
      const shell = $('terminalLang').value;
      const tab = activeWorkTab();
      if (!['javascript', 'python', 'shell'].includes(shell)
        && await ensureTerminalSession(tab, shell)) {
        const cd = shell === 'cmd' ? 'cd /d "' + dir + '"'
          : shell === 'powershell' || shell === 'pwsh' ? 'Set-Location "' + dir + '"'
          : 'cd "' + dir.replace(/\\/g, '/') + '"';
        /* Windows: npm.ps1 is execution-policy blocked and PS 5.1
           has no && — use npm.cmd and ; (v0.7.4 review). */
        let runCmd = tpl.run;
        if (['cmd', 'powershell', 'pwsh'].includes(shell)) {
          runCmd = runCmd.replace(/\bnpm\b/g, 'npm.cmd')
            .replace(/^python\b/, 'py -3');
          if (shell === 'powershell') runCmd = runCmd.replace(/\s*&&\s*/g, '; ');
        }
        await window.desktop.terminalInput({ sessionId: 'tab-' + tab.id, line: cd });
        await window.desktop.terminalInput({ sessionId: 'tab-' + tab.id, line: runCmd });
        if (tpl.port) {
          setTimeout(() => openBrowserTab('http://localhost:' + tpl.port + '/'), 2500);
        }
      }
    }
  }
}

/* Cyber lab (v0.7.4): vuln-check own/local targets in terminal.
   Non-local targets require explicit authorization confirmation;
   unauthorized hacking is refused with a defensive alternative. */
async function handleCyberLab(intent, text, bubble) {
  setWorkingStatus(bubble, rt('workingScanning'));
  const target = intent.target || 'localhost';
  if (!intent.loopback) { // LAN/public: explicit authorization first
    const ok = await nemoConfirm('⚠️ ' + target + '\n' + t('cyberAuthConfirm'), { danger: false, yesLabel: t('confirmOk') });
    if (!ok) {
      ensureComposerFocusable({ closeMenus: false });
      bubble.remove();
      const div = addMessage('🛡️ ' + t('cyberRefuse'), 'assistant');
      attachRegenerate(div);
      return;
    }
  }
  await showWorkPanel('terminal', { newTab: true, title: 'Cyber Lab' });
  const shell = $('terminalLang').value;
  const tab = activeWorkTab();
  const host = intent.host || 'localhost';
  const url = /^https?:\/\//i.test(target) ? target : 'http://' + target;
  terminalAppend(tab, '🛡️ Cyber lab check: ' + target + ' (authorized/local)\n');
  if (!['javascript', 'python', 'shell'].includes(shell)
    && await ensureTerminalSession(tab, shell)) {
    const winShell = shell === 'cmd' || shell === 'powershell' || shell === 'pwsh';
    const cmds = winShell
      ? ['ping -n 2 ' + host, 'curl.exe -I ' + url]
      : ['ping -c 2 ' + host, 'curl -I --max-time 10 ' + url,
        'command -v nmap >/dev/null && nmap -sV --top-ports 20 ' + host + ' || echo "nmap not installed — headers/ping only"'];
    for (const cmd of cmds) {
      await window.desktop.terminalInput({ sessionId: 'tab-' + tab.id, line: cmd });
    }
  }
  bubble.remove();
  const div = addMessage('🛡️ ' + t('cyberStarted', { target }), 'assistant');
  attachRegenerate(div);
}

/* Mascot working indicator (v0.7.6, Ahmed): Nemo sitting at a
   laptop, animated and prominent at top center like Muse, with
   the actual status text underneath. It is a SEPARATE overlay —
   the reply/streaming text itself only ever renders in the
   assistant bubble inside the message list, never in the header. */
function removeWorkingOverlay(immediate = false) {
  const overlay = document.getElementById('nemoWorkingOverlay');
  if (!overlay) return;
  if (immediate || overlay.classList.contains('leaving')) {
    if (!immediate) return;
    overlay.remove();
    document.body.classList.remove('nemo-working');
    return;
  }
  /* Work stopped: animation stops first, then it fades out and
     disappears (Ahmed) instead of vanishing abruptly. */
  overlay.classList.add('leaving');
  document.body.classList.remove('nemo-working');
  overlay.setAttribute('aria-hidden', 'true');
  setTimeout(() => overlay.remove(), 340);
}
function makeWorkingBubble(lang) {
  const hint = $('emptyHint'); if (hint) hint.remove();
  removeWorkingOverlay(true);
  const overlay = document.createElement('div');
  overlay.id = 'nemoWorkingOverlay';
  overlay.className = 'working-overlay';
  overlay.dir = Lang.dirFor(lang || currentReplyLang);
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');
  const scene = document.createElement('div');
  scene.className = 'working-scene';
  scene.setAttribute('aria-hidden', 'true');
  const img = document.createElement('img');
  img.className = 'working-mascot'; img.src = 'assets/icon.png'; img.alt = '';
  const laptop = document.createElement('div');
  laptop.className = 'working-laptop';
  laptop.innerHTML = '<span class="working-laptop-screen"></span>'
    + '<span class="working-laptop-base"></span>';
  scene.append(img, laptop);
  const pill = document.createElement('span');
  pill.className = 'working-pill';
  pill.textContent = `\u2066Nemo\u2069 · ${rt('workingThinking', null, lang)}`;
  const dots = document.createElement('span');
  dots.className = 'working-dots'; dots.setAttribute('aria-hidden', 'true');
  dots.innerHTML = '<i></i><i></i><i></i>';
  overlay.append(scene, pill, dots);
  document.body.appendChild(overlay);
  document.body.classList.add('nemo-working');

  const div = document.createElement('div');
  div.className = 'msg msg-assistant working-bubble typing';
  div.dir = Lang.dirFor(lang || currentReplyLang);
  div.setAttribute('aria-label', rt('workingThinking', null, lang));
  const bubbleDots = document.createElement('span');
  bubbleDots.className = 'working-dots'; bubbleDots.setAttribute('aria-hidden', 'true');
  bubbleDots.innerHTML = '<i></i><i></i><i></i>';
  div.appendChild(bubbleDots);
  messagesEl.appendChild(div);
  smoothScrollToBottom();
  return div;
}
function setWorkingStatus(bubble, text) {
  const overlay = document.getElementById('nemoWorkingOverlay');
  const pill = overlay ? overlay.querySelector('.working-pill') : null;
  /* Status text lives only under the mascot. Once streaming has
     converted the bubble into the reply, never overwrite it. */
  if (pill) pill.textContent = `\u2066Nemo\u2069 · ${text}`;
  if (bubble && bubble.classList.contains('working-bubble')) {
    bubble.setAttribute('aria-label', text);
  }
  smoothScrollToBottom();
}
function convertWorkingBubbleToReply(div) {
  removeWorkingOverlay();
  if (!div || !div.classList.contains('working-bubble')) return div;
  div.classList.remove('working-bubble', 'typing');
  div.querySelectorAll('.working-mascot, .working-pill, .working-dots')
    .forEach((el) => el.remove());
  if (div.parentElement !== messagesEl) messagesEl.appendChild(div);
  return div;
}

async function handleSend(userText, regenCtx = null) {
  let text = (regenCtx ? regenCtx.text : userText).trim();
  if ((!text && !attachedFiles.length && !attachedImage && !attachedVideo && !regenCtx) || sending) return;
  /* Never send a provisional live draft mid-recording. */
  if (['requesting', 'recording', 'paused', 'stopping', 'transcribing'].includes(micState)) {
    renderMessage(rt('stopRecordingFirst'), 'system');
    return;
  }
  const replyLang = resolveReplyLang(text, regenCtx);
  const image = regenCtx ? regenCtx.image : attachedImage;
  const images = regenCtx ? (regenCtx.images || []) : attachedImages.slice();
  const videos = regenCtx ? (regenCtx.videos || []) : attachedVideos.slice();
  const audio = regenCtx ? (regenCtx.audio || null) : attachedAudio;
  const fileEntries = regenCtx ? (regenCtx.fileEntries || []) : attachedFiles.slice();
  if (!regenCtx) clearImage();
  lastSendCtx = { text, image, images, videos, audio, fileEntries, replyLang,
    webIndex: regenCtx ? (regenCtx.webIndex || 0) : 0,
    previousReply: regenCtx ? (regenCtx.previousReply || '') : '',
    regenCount: regenCtx ? (regenCtx.regenCount || 0) : 0 };
  let priorHistory = Chats.historyFor(activeChat, 10);
  if (regenCtx && priorHistory.length
      && priorHistory[priorHistory.length - 1].role === 'user'
      && priorHistory[priorHistory.length - 1].content.startsWith(text)) {
    priorHistory = priorHistory.slice(0, -1); // user turn re-appended by askBrain
  }

  if (!regenCtx) addMessage(text, 'user', image, null, (Lang.detect(text) || {}).lang || replyLang,
    videos[0] ? { type: 'video', blob: videos[0].blob, mime: videos[0].blob.type } : null);
  inputEl.value = '';
  autoGrow();
  sending = true;
  syncChatControls();

  const agent = routeAgent(text);
  if (spawnAgentChip(agent)) {
    addMessage(rt('managerCreated', { agent: agentName(agent, replyLang) }), 'system', null, null, replyLang);
  }
  /* v1.1 plan card: long tasks show plan → execute → verify. */
  let planRun = null; let planCardEl = null;
  if (!regenCtx && TaskEngine.wantsPlan(text)) {
    planRun = TaskEngine.createRun(TaskEngine.buildPlan(text, replyLang === 'ar' ? 'ar' : 'en'));
    planCardEl = renderPlanCard(planRun, replyLang);
    window.__nemoActivePlan = { run: planRun, el: planCardEl };
  }
  const bubble = makeWorkingBubble(replyLang);
  const onToken = (soFar) => {
    convertWorkingBubbleToReply(bubble);
    bubble.classList.remove('typing');
    bubble.classList.add('streaming');
    bubble.textContent = soFar;
    smoothScrollToBottom();
  };

  let sources = [];
  let meta = null;
  const docEntry = fileEntries.find((e) => e.kind === 'document' && e.parsed);
  const otherEntries = fileEntries.filter((e) => ['audio', 'archive', 'code', 'unknown'].includes(e.kind)
    || (e.kind === 'document' && e !== docEntry));
  if ((docEntry || otherEntries.length) && (image || videos.length)) {
    /* Mixed paperclip (dog.png + report.pdf + voice.mp3...): extract
       the non-media files and carry their content into the same
       request — nothing silently dropped. */
    const ctx = await collectAttachmentContext(
      [...(docEntry ? [docEntry] : []), ...otherEntries], bubble);
    const explicitTool = Experts.wantsExplicitTool(text);
    if (!explicitTool) {
      /* Combined answer: every attached file accounted for. */
      const parts = [ctx];
      for (const img of images.slice(0, 4)) {
        let cap = null;
        try {
          const queue = await buildVisionQueue(loadSettings());
          if (queue.length) {
            const prepared = await prepareVisionImage(img);
            const r = await askBrain(agent, 'Describe this image in detail.', prepared, [], null, '', false, queue);
            cap = r.text.trim();
          }
        } catch (_) {}
        if (!cap) cap = await localVisionCaption(img,
          (pct) => { setWorkingStatus(bubble, rt('visionDownloading', { pct })); });
        parts.push(cap ? '[Image description] ' + cap : '[Image attached — could not be described]');
      }
      if (images.length > 4) parts.push('[' + (images.length - 4) + ' more images not described]');
      if (videos.length > 2) parts.push('[' + (videos.length - 2) + ' more videos not described]');
      for (const v of videos.slice(0, 2)) {
        try {
          const probe = await probeVideo(v.blob);
          const grid = await framesGrid(v.blob, probe.duration);
          const cap = await localVisionCaption(grid);
          if (cap) parts.push('[Video frames caption] ' + cap);
          const tr = await transcribeVideo(v.blob, loadSettings());
          if (tr.text) parts.push('[Video transcript] ' + tr.text);
          else if (tr.error) parts.push('[Video] '
            + rt('transcriptionUnavailable', { reason: tr.error.message }));
        } catch (_) {}
      }
      try {
        const result = await askBrain(agent,
          (text || 'Describe and summarize everything attached.')
          + '\n\n--- Attached content ---\n' + parts.join('\n\n').slice(0, 60000),
          null, [], () => {}, '', false, null, replyLang);
        await revealText(bubble, result.text);
        finalizeAssistant(bubble, result.text);
      } catch (_) {
        const reply = parts.join('\n\n').slice(0, 6000);
        await revealText(bubble, reply);
        finalizeAssistant(bubble, reply);
      }
      sending = false; syncChatControls();
      return;
    }
    text = (text || 'Describe and summarize everything attached.')
      + '\n\n--- Attached file content ---\n' + ctx.slice(0, 60000);
  } else if ((docEntry || otherEntries.length) && !image && !videos.length) {
    try {
      if (docEntry && !otherEntries.length) await handleDocument(docEntry.parsed, text, bubble, agent);
      else await handleAttachments([...(docEntry ? [docEntry] : []), ...otherEntries], text, bubble, agent);
    } finally { settleActivePlan('open'); removeWorkingOverlay(); sending = false; syncChatControls(); }
    return;
  }
  if (!image && !videos.length
      && Experts.wantsDeepResearch(text)) {
    try { await handleDeepResearch(text, bubble, agent); }
    finally { settleActivePlan('open'); removeWorkingOverlay(); sending = false; syncChatControls(); }
    return;
  }
  const cyberIntent = !image && !videos.length && !Intent.isHowToChat(text) ? Experts.parseCyberLabIntent(text) : null;
  if (cyberIntent && cyberIntent.target) {
    try { await handleCyberLab(cyberIntent, text, bubble); }
    finally { settleActivePlan('open'); removeWorkingOverlay(); sending = false; syncChatControls(); }
    return;
  }
  if (!image && !videos.length && CodeReview
      && (CodeReview.wantsClean(text) || CodeReview.wantsReview(text))
      && lastCodeBlocks(text).length) {
    try { await handleCodeReviewIntent(text, bubble, CodeReview.wantsClean(text)); }
    finally { settleActivePlan('open'); removeWorkingOverlay(); sending = false; syncChatControls(); }
    return;
  }
  const projectIntent = !image && !videos.length && !Intent.isHowToChat(text)
    ? Projects.parseProjectIntent(text) : null;
  if (projectIntent) {
    try { await handleProjectBuild(projectIntent, text, bubble, agent); }
    finally { settleActivePlan('open'); removeWorkingOverlay(); sending = false; syncChatControls(); }
    return;
  }
  if (!image && !videos.length && Experts.wantsRun(text) && !Intent.isHowToChat(text)) {
    try { await handleRunCodeIntent(text, bubble); }
    finally { settleActivePlan('open'); removeWorkingOverlay(); sending = false; syncChatControls(); }
    return;
  }
  const simIntent = !image && !videos.length ? Simulations.parseSimIntent(text) : null;
  if (simIntent) {
    const sim = Simulations.buildSim(simIntent.type);
    bubble.remove();
    const blob = new Blob([sim.html], { type: 'text/html' });
    const div = addMessage('🧪 ' + sim.name, 'assistant', null, null, null,
      { type: 'file', blob, mime: 'text/html', name: sim.name });
    attachRegenerate(div);
    previewContent(sim.name, blob, sim.html);
    sending = false; syncChatControls();
    return;
  }
  if (!image && !videos.length && MathPhysics && MathPhysics.isMathPhysicsProblem(text)) {
    let sol = null; try { sol = MathPhysics.solveDeterministic(text); } catch (_) { sol = null; }
    if (sol) {
      const reply = MathPhysics.formatSolution(sol);
      await revealText(bubble, reply); finalizeAssistant(bubble, reply);
      sending = false; syncChatControls(); return;
    }
  }
  if (!image && !videos.length && MathPhysics && MathPhysics.isStuck(text)) {
    try { await handleDeepResearch(text, bubble, agent); }
    finally { settleActivePlan('open'); removeWorkingOverlay(); sending = false; syncChatControls(); }
    return;
  }
  if (!image && !videos.length && DatabaseCv && DatabaseCv.isCvIntent(text) && text.length > 300) {
    const parts = DatabaseCv.splitCvJob(text);
    const reply = DatabaseCv.formatScore(DatabaseCv.scoreCv(parts.cv, parts.job));
    await revealText(bubble, reply); finalizeAssistant(bubble, reply);
    sending = false; syncChatControls(); return;
  }
  if (!image && !videos.length && Islamic) {
    const verseRef = Islamic.wantsTafsir(text) ? null : Islamic.parseVerseRef(text);
    if (verseRef) {
      try {
        const verse = await Islamic.fetchVerse(verseRef, (u, o) => fetch(u, o));
        const reply = Islamic.formatVerse(verse);
        await revealText(bubble, reply); finalizeAssistant(bubble, reply);
      } catch (_) {
        const reply = Islamic.formatUnavailable(verseRef);
        await revealText(bubble, reply);
        finalizeAssistant(bubble, reply, null, null, { plan: 'failed', reason: reply });
      }
      sending = false; syncChatControls(); return;
    }
  }
  if (!image && !videos.length && DatabaseCv) {
    const dbIntent = DatabaseCv.parseDbIntent(text);
    if (dbIntent) {
      const store = DatabaseCv.createStore(localStorage);
      let reply;
      if (dbIntent.action === 'list') {
        const names = store.listDatabases();
        reply = DatabaseCv.formatDbReply('list', names);
      } else if (dbIntent.action === 'create') {
        const name = DatabaseCv.parseDbName(text);
        store.createDatabase(name); store.createTable(name, 'items', ['id', 'name', 'value']);
        reply = DatabaseCv.formatDbReply('create', null, name);
      } else if (dbIntent.action === 'export') {
        const names = store.listDatabases();
        reply = !names.length ? DatabaseCv.formatDbReply('export-empty')
          : dbIntent.format === 'json' ? store.exportJson(names[0])
          : dbIntent.format === 'csv' ? store.exportCsv(names[0], dbIntent.table || 'items')
          : store.exportSql(names[0]);
      } else if (dbIntent.action === 'insert' || dbIntent.action === 'select'
        || dbIntent.action === 'delete' || dbIntent.action === 'update') {
        reply = DatabaseCv.runDbAction(store, dbIntent, text);
      } else {
        reply = DatabaseCv.formatDbReply('help');
      }
      await revealText(bubble, reply); finalizeAssistant(bubble, reply);
      sending = false; syncChatControls(); return;
    }
  }
  if (!image && !videos.length && Accountant && Accountant.isAccountantIntent(text) && !Accountant.wantsExplain(text)) {
    const accAction = Accountant.parseAccountantAction(text);
    if (accAction && accAction.action === 'invoice') {
      const reply = Accountant.formatInvoice(Accountant.invoice(accAction.items));
      await revealText(bubble, reply); finalizeAssistant(bubble, reply);
      sending = false; syncChatControls(); return;
    }
    if (accAction && accAction.action === 'entry') {
      const ledger0 = Accountant.createLedger(localStorage);
      ledger0.addEntry({ account: accAction.account,
        debit: accAction.side === 'debit' ? accAction.amount : 0,
        credit: accAction.side === 'credit' ? accAction.amount : 0 });
      const tb0 = ledger0.trialBalance();
      const reply = Accountant.formatLedger(tb0, ledger0.profitLoss());
      await revealText(bubble, reply); finalizeAssistant(bubble, reply);
      sending = false; syncChatControls(); return;
    }
    const sheet = Accountant.analyzeSheet(text);
    if (sheet && sheet.columns.length && text.includes('\n')) {
      const reply = Accountant.formatSheet(sheet);
      await revealText(bubble, reply); finalizeAssistant(bubble, reply);
      sending = false; syncChatControls(); return;
    }
    if (!Accountant.wantsLedger(text)) { /* generic accountant request -> brain persona */ }
    else {
    const ledger = Accountant.createLedger(localStorage);
    const tb = ledger.trialBalance(); const pl = ledger.profitLoss();
    const reply = Accountant.formatLedger ? Accountant.formatLedger(tb, pl) : '';
    if (reply) {
      await revealText(bubble, reply); finalizeAssistant(bubble, reply);
      sending = false; syncChatControls(); return;
    }
    }
  }
  const currReq = !image && !videos.length && EgyptCurricula ? EgyptCurricula.parseRequest(text) : null;
  if (currReq) {
    if (currReq.openBrowser) openCurriculumBrowser();
    const reply = EgyptCurricula.formatAnswer(currReq);
    await revealText(bubble, reply); finalizeAssistant(bubble, reply);
    sending = false; syncChatControls(); return;
  }
  const drugIntent = !image && !videos.length ? Encyclopedia.parseDrugIntent(text) : null;
  if (drugIntent) {
    try { await handleDrugInfo(drugIntent, bubble, agent); }
    finally { settleActivePlan('open'); removeWorkingOverlay(); sending = false; syncChatControls(); }
    return;
  }
  const bookIntent = !image && !videos.length ? Encyclopedia.parseBookIntent(text) : null;
  if (bookIntent) {
    try { await handleBookSearch(bookIntent, bubble); }
    finally { settleActivePlan('open'); removeWorkingOverlay(); sending = false; syncChatControls(); }
    return;
  }
  const createFileIntent = !image && !videos.length
    ? FileMaker.parseCreateFileIntent(text) : null;
  if (createFileIntent) {
    try { await handleCreateFile(createFileIntent, text, bubble, agent); }
    finally { settleActivePlan('open'); removeWorkingOverlay(); sending = false; syncChatControls(); }
    return;
  }
  const curr = Encyclopedia.detectCurriculum(text);
  if (curr.country || curr.level) {
    text += '\n[Curriculum context: country=' + (curr.country || '?')
      + ', level=' + (curr.level || '?') + ']';
  }
  /* v1.1 connector recall + project note (deterministic, local) */
  if (!image && !videos.length) {
    const projNote = Connectors.parseProjectNote(text);
    if (projNote) {
      saveProjectContexts(MemoryV2.setProjectContext(loadProjectContexts(), projNote.project, projNote.note));
      renderProjects();
      const reply = Connectors.projectSaved(projNote.project, replyLang);
      await revealText(bubble, reply); finalizeAssistant(bubble, reply);
      sending = false; syncChatControls(); return;
    }
    const imports = loadConnectorImports();
    const recallKind = Connectors.parseRecallIntent(text);
    if (recallKind) {
      const reply = imports[recallKind]
        ? imports[recallKind].summary
        : Connectors.UI_TEXT[replyLang === 'ar' ? 'ar' : 'en'].nothingImported;
      await revealText(bubble, reply); finalizeAssistant(bubble, reply);
      sending = false; syncChatControls(); return;
    }
  }
  const scheduled = !image && !videos.length ? AgentOS.parseScheduledTask(text, Date.now()) : null;
  if (scheduled) { const list=loadTasks(); list.push({id:Date.now().toString(36),...scheduled}); saveTasks(list); renderTasks(); const reply=rt('taskSaved',{recurrence:scheduled.recurrence,title:scheduled.title}); await revealText(bubble,reply); finalizeAssistant(bubble,reply); sending=false; syncChatControls(); return; }
  if (!image && !videos.length && DiskCleanup.isCleanupRequest(text, (priorHistory || []).map((m) => m.content || '').join(' '))) {
    let reply;
    try { reply = await diskCleanupReply(); }
    catch (e) { reply = rt('healthFailed', { reason: String(e.message || e) }); }
    await revealText(bubble, reply);
    finalizeAssistant(bubble, reply, null, null,
      reply.startsWith(rt('healthFailed', { reason: '' }).slice(0, 12)) ? { plan: 'failed', reason: reply } : null);
    sending = false; syncChatControls(); return;
  }
  if (!image && !videos.length && DeviceHealth.isHealthRequest(text)) {
    let reply;
    try { reply = await deviceHealthReply(); }
    catch (e) { reply = rt('healthFailed', { reason: String(e.message || e) }); }
    await revealText(bubble, reply);
    finalizeAssistant(bubble, reply, null, null,
      reply.startsWith(rt('healthFailed', { reason: '' }).slice(0, 12)) ? { plan: 'failed', reason: reply } : null);
    sending = false; syncChatControls(); return;
  }
  const deviceIntent = !image && !videos.length ? AgentOS.parseDeviceIntent(text) : null;
  if (deviceIntent) { let reply; try { const r=await desktop.deviceAction(deviceIntent); reply=r&&r.ok?rt('deviceDone',{action:deviceIntent.type+(r.moved!==undefined?` (${r.moved})`:'')}):(r&&r.error==='cancelled'?rt('deviceCancelled'):rt('deviceFailed',{reason:(r&&r.error)||'unknown'})); } catch(e){ reply=rt('deviceFailed',{reason:String(e.message||e)}); } await revealText(bubble,reply); finalizeAssistant(bubble,reply,null,null,reply.startsWith(rt('deviceDone',{action:''}).slice(0,8))?null:{plan:'failed',reason:reply}); sending=false; syncChatControls(); return; }
  const reminderParsed = Reminders.parseReminder(text, new Date());
  if (reminderParsed && !image && !videos.length) {
    const list = loadReminders();
    list.push({ id: Date.now().toString(36), title: reminderParsed.title,
      dueAt: reminderParsed.dueAt, done: false, notified: false });
    saveReminders(list); renderReminders();
    try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch (_) {}
    const when = Reminders.formatDue(reminderParsed.dueAt, Date.now(), replyLang);
    const reply = rt('reminderSaved', { title: reminderParsed.title, when });
    await revealText(bubble, reply); finalizeAssistant(bubble, reply);
    sending = false; syncChatControls();
    return;
  }
  let garbleNote = false; // v0.4.7: reply stayed garbled after retry
  let pendingProviderDetail = null;
  try {
    let reply;
    /* Anti-hijack ahead of the rules layer (v0.6.2 review round
       2): non-initial how-to/explain («قولي ازاي اعمل فيديو كلب»,
       "tell me how to make a video…", «اشرح ازاي اعمل صورة كلب»)
       is answered as chat, never generated. The detect functions
       port the same guard; this shared Intent.isHowToChat check
       is defense-in-depth. Only generate/websearch intents are
       suppressed — attached-media tools (describe/style/edit)
       and «اعمل لي / make me…» requests are unaffected. */
    const howToChat = Intent.isHowToChat(text);
    let vidIntent = Video.detectVideoIntent(text, { hasVideo: !!(videos.length || (lastVideoInChat && lastMediaKind === 'video')) });
    if (howToChat && vidIntent
        && (vidIntent.type === 'generate' || vidIntent.type === 'websearch')) vidIntent = null;
    if (vidIntent) {
      await handleVideoTool(vidIntent, text, bubble, agent,
        { videos: videos.length ? videos : (lastVideoInChat && lastMediaKind === 'video' ? [lastVideoInChat] : []), audio, webIndex: regenCtx ? (regenCtx.webIndex || 0) : 0 });
      return;
    }
    let imgIntent = ImageGen.detectImageIntent(text, { hasImage: !!(image || lastImageInChat), imageCount: images.length });
    if (howToChat && imgIntent
        && (imgIntent.type === 'generate' || imgIntent.type === 'websearch')) imgIntent = null;
    if (imgIntent && !(imgIntent.type === 'generate' && image)) {
      await handleImageTool(imgIntent, text, image || lastImageInChat, bubble, agent, images, regenCtx ? (regenCtx.webIndex || 0) : 0);
      return;
    }
    /* Hybrid NLP intent (v0.6.2): rules above already decided the
       clear cases instantly. Only an ambiguous media-ish message
       (garbled verb/noun, «نفسي اشوف كلبي بينط في مقطع»...) reaches
       the brain classifier, capped at ~4s; chat/timeout/malformed
       falls through to normal handling below. Attached media is
       excluded — the rules + vision path own those. Reply language
       stays the input language (currentReplyLang untouched). */
    if (!image && !videos.length && Intent.shouldClassify(text,
        { hasImage: !!lastImageInChat, hasVideo: !!lastVideoInChat })) {
      setWorkingStatus(bubble, rt('thinking'));
      const classified = await classifyWithBrain(text).catch(() => null);
      if (classified && classified.intent !== 'chat') {
        const prompt = classified.subject || text;
        const videoCtx = { videos: (lastVideoInChat && lastMediaKind === 'video')
          ? [lastVideoInChat] : [], audio, webIndex: 0 };
        if (classified.intent === 'video_generate' || classified.intent === 'web_video'
            || (classified.intent === 'video_edit' && (classified.style || videoCtx.videos.length))
            || (classified.intent === 'style' && lastMediaKind === 'video' && lastVideoInChat)) {
          const intent = classified.intent === 'web_video'
            ? { type: 'websearch', query: prompt }
            : classified.intent === 'video_generate'
              ? { type: 'generate', prompt,
                  duration: classified.duration ?? Video.parseDurationSeconds(text) }
              : { type: 'style', prompt: text };
          await handleVideoTool(intent, text, bubble, agent, videoCtx);
          return;
        }
        if (classified.intent !== 'video_edit') {
          const intent = classified.intent === 'web_image'
            ? { type: 'websearch', query: prompt }
            : (classified.intent === 'image_edit' || classified.intent === 'style')
              ? { type: 'edit', prompt: text, contextual: true, style: classified.style }
              : { type: 'generate', prompt };
          await handleImageTool(intent, text, lastImageInChat, bubble, agent, images, 0);
          return;
        }
      }
    }
    /* Explicit memory / prompt commands — handled locally, no brain. */
    const remember = Library.parseRememberCommand(text);
    const savePrompt = remember ? null : Library.parseSavePromptCommand(text);
    if (remember) {
      Library.addMemory(memories, remember);
      persistLibrary();
      reply = rt('rememberSaved', { text: remember });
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
        reply = rt('promptSaved', { title: rec.title });
      } else {
        reply = rt('promptSaveHow');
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
    const identityRaw = !image ? Identity.identityReply(text) : null;
    const identity = identityRaw && identityRaw.lang === replyLang ? identityRaw : null;
    if (identity) {
      await revealText(bubble, identity.text);
      finalizeAssistant(bubble, identity.text);
      return;
    }
    /* Web search + sources for factual questions — always on
       (v0.6.2, no toggle); needsSearch still skips greetings/code/
       device questions that need no verification. */
    const Search = window.NemoSearch;
    if (!image && ((Search.needsSearch(text, agent.id) || Relevance.needsSources(text, agent.id))
        || Experts.EXPERTS.some((e) => e.id === agent.id)
        || Encyclopedia.DOMAINS.some((e) => e.id === agent.id))) {
      if (!navigator.onLine) {
        meta = { sources: [], confidence: 'unverified' };
      } else {
        setWorkingStatus(bubble, rt('searchingSources'));
        try {
          sources = (window.desktop && window.desktop.searchSources)
            ? await window.desktop.searchSources(text)
            : await Search.searchSources(text, { fetchFn: (u, o) => fetch(u, o), timeoutMs: 7000 });
        } catch (_) { sources = []; }
        meta = { sources, confidence: Search.confidenceFor(sources).level };
        setWorkingStatus(bubble, rt('thinking'));
      }
    }
    let planOutcome = 'done'; let planReason = '';
    if (agent.id === 'device' && !image) {
      reply = await getDeviceStatus(); // local hands: no cloud needed
    } else {
      const s = loadSettings();
      const queue = selectBrains(s.brains, s.mode, navigator.onLine);
      const visionQueue = image ? await buildVisionQueue(s) : null;
      if (image && !visionQueue.length) {
        /* Guaranteed local floor: on-device caption, then answer
           from the caption only. Never «no vision» after setup. */
        reply = await localCaptionReply(image, text, agent,
          (pct) => { setWorkingStatus(bubble, rt('visionDownloading', { pct })); })
          || rt('visionNoModel');
        if (reply === rt('visionNoModel')) { planOutcome = 'failed'; planReason = Connectors.UI_TEXT[replyLang === 'ar' ? 'ar' : 'en'].planNoBrain; }
        pendingProviderDetail = 'provider';
      } else if (!queue.length && !image) {
        /* No usable brain: the demo/offline reply is NOT execution. */
        planOutcome = 'failed';
        planReason = Connectors.UI_TEXT[replyLang === 'ar' ? 'ar' : 'en'].planNoBrain;
        reply = (s.brains.length && !navigator.onLine)
          ? rt('offlineNoLocal')
          : demoReply();
      } else {
        const visionImage = image ? await prepareVisionImage(image) : null;
        const tinyImage = image ? await prepareVisionImage(image, 256, 12000) : null;
        if (image && !visionImage) { reply = rt('visionBadImage'); planOutcome = 'failed'; planReason = reply; }
        let result = null;
        try {
          if (!reply) result = await askBrain(agent, text, visionImage, priorHistory, onToken,
            window.NemoSearch.buildSourceContext(sources), false,
            image ? visionQueue : null, replyLang, tinyImage,
            regenCtx ? { previousReply: regenCtx.previousReply || '', strong: false } : null,
            { enabled: !image, onStatus: (key) => setWorkingStatus(bubble, rt(key)) });
        } catch (err) {
          if (!image) throw err;
          const failed = (err.attempts || []).find((a) => !a.ok);
          reply = await localCaptionReply(image, text, agent,
            (pct) => { setWorkingStatus(bubble, rt('visionDownloading', { pct })); })
            || rt('visionFailed', {
              name: failed ? failed.name : 'Vision',
              reason: attemptReasonText(failed),
            });
          /* v0.4.10: surface the provider's actual (sanitized)
             error so a failure is diagnosable, never generic. */
          const detail = [...(err.attempts || [])].reverse()
            .find((a) => !a.ok && a.detail);
          if (detail) pendingProviderDetail = 'provider';
          result = null;
        }
        if (result) {
        if (image && result.text) {
          try {
            const verifierQueue=visionQueue.filter(b=>!result.brain||b.model!==result.brain.model||b.baseUrl!==result.brain.baseUrl);
            const vq=verifierQueue.length?verifierQueue:visionQueue;
            const verified=await askBrain(agent,
              'Verify this image description against the actual image. If it is accurate, repeat it unchanged. If any person/object/action is wrong, rewrite the whole description correctly in '+(currentReplyLang==='ar'?'Arabic':'the same language')+'. Only describe visible details; do not guess gender/identity if unclear. Description:\n'+result.text,
              visionImage, [], null, '', true, vq, replyLang, tinyImage);
            const vt=(verified.text||'').trim(); if(vt.length>=10&&!/cannot|can't|unable|\u0644\u0627 \u064a\u0645\u0643\u0646\u0646\u064a|\u0644\u0627 \u0623\u0633\u062a\u0637\u064a\u0639|as an ai/i.test(vt))result={...result,text:vt};
          } catch (_) {}
        }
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
            setWorkingStatus(bubble, rt('thinking'));
            retryResult = await askBrain(agent, text, visionImage, priorHistory, onToken,
              window.NemoSearch.buildSourceContext(sources), true,
              image ? visionQueue : null, replyLang, tinyImage,
              regenCtx ? { previousReply: regenCtx.previousReply || '', strong: true } : null);
            return retryResult.text;
          },
        });
        /* The fallback-brain note below must name the brain whose
           text was actually kept — if the guard kept the original
           (both garbled / retry empty), result stays the original. */
        if (guarded.kept === 'retry' && retryResult) result = retryResult;
        reply = guarded.text;
        /* v0.9.3 relevance guard (Ahmed core): unrelated replies
           (specs instead of solution, topic drift, code missing)
           retry once with a corrective prompt; source fallback if
           still drifting. Source chips meta is preserved. */
        if (!image) {
          const rel = Relevance.evaluate(text, reply, agent.id);
          if (!rel.ok) {
            try {
              setWorkingStatus(bubble, rt('thinking'));
              const again = await askBrain(agent,
                Relevance.correctivePrompt(text, reply, Lang.nameFor(replyLang)),
                null, priorHistory, onToken,
                window.NemoSearch.buildSourceContext(sources), true,
                null, replyLang, null, null, null);
              const rel2 = Relevance.evaluate(text, again.text, agent.id);
              if (again.text && (rel2.ok || rel2.score > rel.score)) {
                result = again; reply = again.text;
              } else {
                const fb = Relevance.sourceFallback(text, sources, replyLang);
                if (fb) reply = fb;
              }
            } catch (_) {
              const fb = Relevance.sourceFallback(text, sources, replyLang);
              if (fb) reply = fb;
            }
          }
        }
        /* v1.1 self-check: wrong name (Neo), wrong language, false
           guarantee, unfinished — retry once with the exact fix. */
        if (!image && reply) {
          const check = TaskEngine.selfCheck(text, reply, replyLang);
          if (!check.ok) {
            try {
              setWorkingStatus(bubble, rt('thinking'));
              const fixed = await askBrain(agent,
                text + '\n\n[Self-check fix: ' + TaskEngine.correctiveInstruction(check.issues, replyLang) + ']',
                null, priorHistory, onToken,
                window.NemoSearch.buildSourceContext(sources), true,
                null, replyLang, null, null, null);
              if (fixed.text && TaskEngine.selfCheck(text, fixed.text, replyLang).issues.length < check.issues.length) {
                result = fixed; reply = fixed.text;
              }
            } catch (_) { /* keep original reply */ }
          }
        }
        /* ↻ variation guard (v0.6.1, Ahmed): near-identical to the
           previous reply, or drifted to another language -> retry
           ONCE stronger (hotter + explicit variation + pinned lang),
           keep whichever is different and in the right language. */
        if (regenCtx && regenCtx.previousReply) {
          let bestText=reply;let bestScore=Regen.similarity(reply,regenCtx.previousReply);
          for(let attempt=0;attempt<3;attempt++){
            const det = Lang.detect(bestText);
            const langDrift = det && det.confidence === 'high' && det.lang !== replyLang && agent.id !== 'code';
            if(!langDrift && !Regen.isNearIdentical(bestText, regenCtx.previousReply))break;
            try {
              setWorkingStatus(bubble, rt('thinking'));
              const again = await askBrain(agent,
                attempt===2 ? ('Rewrite the following answer in completely different wording, same meaning/facts, only in '+Lang.nameFor(replyLang)+'. Do not reuse any sentence:\n'+regenCtx.previousReply) : text,
                visionImage, priorHistory, onToken,
                window.NemoSearch.buildSourceContext(sources), attempt>0,
                image ? visionQueue : null, replyLang, tinyImage,
                { previousReply: regenCtx.previousReply, strong: true });
              if(!again.text)continue;
              const score=Regen.similarity(again.text,regenCtx.previousReply);
              const det2=Lang.detect(again.text);const drift2=det2&&det2.confidence==='high'&&det2.lang!==replyLang;
              if(!drift2&&score<bestScore){result=again;bestText=again.text;bestScore=score;garbleNote=false;}
              if(!drift2&&!Regen.isNearIdentical(bestText,regenCtx.previousReply))break;
            } catch (_) { break; }
          }
          reply=bestText;
        }
        garbleNote = guarded.garbled;
        if (result.fallbackUsed && !(result.attempts || []).every((a) => a.name === result.brain.name)) {
          const kindLabel = result.brain.kind === 'local' ? rt('brainKindLocalNote') : rt('brainKindCloudNote');
          addMessage(rt('fallbackBrain', { kind: kindLabel, name: result.brain.name }), 'system', null, bubble);
          /* Why the earlier brain failed — rate limit/key/network —
             in the app language, never a silent switch (v0.4.9). */
          const failed = (result.attempts || []).find((a) => !a.ok);
          if (failed) {
            addMessage(rt('fallbackReason', {
              name: failed.name, reason: attemptReasonText(failed),
            }), 'system', null, bubble);
          }
        }
        }
      }
    }
    if (garbleNote && Identity.detectGarble(reply,{agentId:agent.id}).garbled) {
      reply=rt('unclearRetry');planOutcome='failed';planReason=reply;
    }
    if (bubble.textContent !== reply) await revealText(bubble, reply);
    finalizeAssistant(bubble, reply, meta, null, { plan: planOutcome, reason: planReason });
    if (pendingProviderDetail) appendProviderDetail(bubble, pendingProviderDetail);
    if (reply && reply.includes('ollama pull moondream')) appendMoondreamOffer(bubble);
  } catch (err) {
    if (err.streamInterrupted && err.partialText) {
      // Brain died mid-reply: keep what was shown, never mix in another brain.
      finalizeAssistant(bubble, err.partialText, meta, null,
        { plan: 'failed', reason: TaskEngine.failureReason(err, replyLang) });
      addMessage(rt('streamInterrupted'), 'system');
    } else {
      bubble.remove();
      settleActivePlan('failed', TaskEngine.failureReason(err, replyLang));
      addMessage(rt('allBrainsFailed', { error: brainErrorText(err) }), 'assistant');
    }
  } finally {
    removeWorkingOverlay();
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
['imageInput', 'importInput'].forEach((id) => {
  const el = $(id); if (!el) return;
  el.addEventListener('cancel', () => ensureComposerFocusable({ closeMenus: false }));
  el.addEventListener('change', () => {
    if (window.desktop && window.desktop.focusWindow) {
      try { window.desktop.focusWindow(); } catch (_) {}
    }
  });
});
$('composer').addEventListener('pointerdown', (e) => {
  if (e.target === inputEl || e.target === $('composer')) ensureComposerFocusable({ closeMenus: false });
});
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
/* Image upload (v0.4.8): picker, drag-and-drop onto the panel, or
   paste from clipboard — one image at a time (single-image scope),
   validated for type/size with a clear Arabic message. The preview
   and every chat image carry a download button. */
function clearImage() {
  attachedImage = null; attachedImages = [];
  attachedVideo = null; attachedVideos = []; attachedAudio = null;
  attachedDoc = null; attachedFiles = []; attachedGeneric = [];
  $('imagePreview').classList.add('hidden');
  const pv = $('previewVideo');
  if (pv) { pv.pause(); pv.removeAttribute('src'); pv.classList.add('hidden'); }
  $('previewImg').classList.remove('hidden');
  $('imageInput').value = '';
  renderAttachChips();
}
function renderAttachChips() {
  const box = $('attachChips');
  if (!box) return;
  box.innerHTML = '';
  box.classList.toggle('hidden', !attachedFiles.length);
  for (const entry of attachedFiles) {
    const chip = document.createElement('span');
    chip.className = 'attach-chip';
    if (entry.kind === 'image' && entry.dataUrl) {
      const im = document.createElement('img'); im.src = entry.dataUrl; im.alt = '';
      chip.appendChild(im);
    } else {
      const ic = document.createElement('span'); ic.textContent = Attach.iconFor(entry.kind);
      chip.appendChild(ic);
    }
    const nm = document.createElement('span'); nm.className = 'chip-name';
    nm.textContent = entry.file.name || entry.kind; nm.title = nm.textContent;
    const sz = document.createElement('span'); sz.className = 'chip-size';
    sz.textContent = Attach.formatSize(entry.file.size);
    const rm = document.createElement('button');
    rm.type = 'button'; rm.className = 'chip-remove'; rm.textContent = '×';
    rm.setAttribute('aria-label', '×');
    rm.addEventListener('click', () => {
      attachedFiles = attachedFiles.filter((e) => e.id !== entry.id);
      syncAttachments(); renderAttachChips();
    });
    chip.append(nm, sz, rm);
    box.appendChild(chip);
  }
}
function syncAttachments() {
  const imgs = attachedFiles.filter((e) => e.kind === 'image' && e.dataUrl);
  attachedImages = imgs.map((e) => e.dataUrl);
  attachedImage = attachedImages[0] || null;
  const vids = attachedFiles.filter((e) => e.kind === 'video');
  attachedVideos = vids.map((e) => ({ blob: e.file, name: e.file.name }));
  attachedVideo = attachedVideos[0] || null;
  const aud = attachedFiles.find((e) => e.kind === 'audio');
  attachedAudio = aud ? { blob: aud.file, name: aud.file.name } : null;
  const doc = attachedFiles.find((e) => e.kind === 'document' && e.parsed);
  attachedDoc = doc ? doc.parsed : null;
  attachedGeneric = attachedFiles.filter((e) => ['archive', 'code', 'unknown'].includes(e.kind));
  const pv = $('previewVideo');
  if (attachedVideo && !attachedImage) {
    /* Chips show the video; no black preview box for unplayable files. */
    pv.classList.add('hidden'); $('imagePreview').classList.add('hidden');
  } else if (attachedImage) {
    $('previewImg').src = attachedImage;
    $('previewImg').classList.remove('hidden'); pv.classList.add('hidden');
    $('imagePreview').classList.remove('hidden');
  } else {
    $('imagePreview').classList.add('hidden');
  }
}
/* Paperclip (v0.7.1): ANY file type, multi-file, chips with remove.
   Routing happens at send: image vision / video frames+audio /
   audio Whisper / document extract / archive list / code read /
   unknown metadata + text attempt. */
async function attachMediaFiles(files) {
  const all = Array.from(files || []);
  const room = Math.max(0, 10 - attachedFiles.length);
  if (all.length > room) renderMessage(t('docFailed', { reason: 'max 10 files' }), 'system');
  const list = all.slice(0, room);
  for (const file of list) {
    const entry = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      file, kind: Attach.classify(file), dataUrl: null, parsed: null };
    const cap = entry.kind === 'image' ? 10 * 1024 * 1024
      : entry.kind === 'video' ? 200 * 1024 * 1024 : 25 * 1024 * 1024;
    if (file.size > cap) {
      renderMessage(t('docFailed', { reason: file.name + ' > ' + Attach.formatSize(cap) }), 'system');
      continue;
    }
    attachedFiles.push(entry);
    renderAttachChips();
    try {
      const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
      const sniffed = Attach.sniffKind(head, file.name);
      if (sniffed) entry.kind = sniffed;
      if (entry.kind === 'image') {
        entry.dataUrl = await blobToDataUrl(file);
        if (!/^data:image\//i.test(entry.dataUrl)) {
          const ext = Attach.extOf(file.name);
          const mime = {png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',bmp:'image/bmp',svg:'image/svg+xml',avif:'image/avif'}[ext] || 'image/png';
          entry.dataUrl = entry.dataUrl.replace(/^data:[^;]*/, 'data:' + mime);
        }
      } else if (entry.kind === 'document') {
        entry.parsed = await Docs.parseFile({ name: file.name, arrayBuffer: await file.arrayBuffer() });
      }
    } catch (err) {
      renderMessage(t('docFailed', { reason: rt('reasonBadRequest') }), 'system');
    }
    syncAttachments(); renderAttachChips();
  }
  if (list.length) inputEl.focus();
}
function imageErrorText(verdict) {
  if (verdict.code === 'not-image') return t('imageErrorNotImage');
  if (verdict.code === 'too-large') return t('imageErrorTooLarge', { size: verdict.sizeMB || '10+' });
  if (verdict.code === 'empty') return t('imageErrorEmpty');
  return t('imageErrorNoFile');
}
function attachImageFile(file) {
  const verdict = Images.validateImageFile(file);
  if (!verdict.ok) { renderMessage(imageErrorText(verdict), 'system'); return false; }
  const reader = new FileReader();
  reader.onload = () => {
    attachedImage = reader.result;
    $('previewImg').src = attachedImage;
    $('imagePreview').classList.remove('hidden');
    inputEl.focus();
  };
  reader.onerror = () => renderMessage(t('imageReadFailed'), 'system');
  reader.readAsDataURL(file);
  return true;
}
function attachFirstImage(files) {
  const list = Array.from(files || []).filter((f) => Images.validateImageFile(f).ok);
  if (!list.length) { if (files && files.length) attachImageFile(files[0]); return; }
  attachedImages = [];
  list.slice(0, 9).forEach((file) => {
    const reader = new FileReader();
    reader.onload = () => { attachedImages.push(reader.result); };
    reader.readAsDataURL(file);
  });
  attachImageFile(list[0]);
}
$('imageInput').addEventListener('change', (e) => {
  attachMediaFiles(e.target.files);
  e.target.value = ''; // same file can be picked again after removal
});
$('removeImage').addEventListener('click', clearImage);
$('downloadPreviewImage').addEventListener('click', () => {
  if (attachedVideo) downloadBlob(attachedVideo.blob, attachedVideo.blob.type, 'nemo-video');
  else if (attachedImage) downloadImage(attachedImage);
});
/* Drag-and-drop anywhere on the panel. */
document.addEventListener('dragover', (e) => {
  if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
    e.preventDefault();
    document.body.classList.add('drag-over');
  }
});
document.addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) document.body.classList.remove('drag-over');
});
document.addEventListener('drop', (e) => {
  document.body.classList.remove('drag-over');
  if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
    e.preventDefault();
    attachMediaFiles(e.dataTransfer.files);
  }
});
/* Paste an image from the clipboard (screenshot etc.). Text paste
   is untouched — only image items are intercepted. */
document.addEventListener('paste', (e) => {
  /* Keyboard paste must work in EVERY text field (Ahmed): never
     intercept paste inside Settings/other inputs — only the
     composer (or non-editable areas) attach pasted media. */
  const tgt = e.target;
  const inEditable = tgt && tgt.closest && tgt.closest(window.NemoClipboard.EDITABLE_SELECTOR);
  if (inEditable && inEditable !== inputEl) return;
  const items = Array.from((e.clipboardData && e.clipboardData.items) || []);
  const mediaItem = items.find((item) => item.kind === 'file');
  if (!mediaItem) return;
  e.preventDefault();
  attachMediaFiles([mediaItem.getAsFile()]);
});

/* Microphone (v0.4.8): MediaRecorder + multilingual Whisper.
   Root cause of the old bug: webkitSpeechRecognition in Electron has
   no Google speech service behind it, so it errored and ended
   instantly ("starts then stops"), and its single navigator.language
   turned Arabic/English/French speech into gibberish, auto-sent with
   no chance to fix a word. Now: record locally, transcribe with
   Whisper (~100 languages, auto-detected) either on-device (local
   engine, zero keys, offline after one-time model download) or via
   a saved Groq/OpenAI key (cloud engine), then APPEND the text to
   the composer for review — never auto-send.
   States: idle -> requesting -> recording <-> paused -> stopping ->
   transcribing -> idle. 'stopping' makes double-stop a no-op.
   Esc / X cancels (composer restored); pause freezes timer+partials;
   60s of recorded audio max; mic tracks always stopped.
   Live draft (v0.4.8): while recording, the audio-so-far is
   transcribed every few seconds with the FAST small model locally
   (never cloud — no API spam) and shown in the composer as a
   provisional italic draft; the final pass (selected quality/
   engine) replaces it. First detected language locks. */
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
/* v0.4.8 live draft + pause state. micBaseText is the composer text
   from before recording: partials render after it, cancel restores
   it exactly, the final transcript appends to it. */
let micBaseText = '';
let micPartialText = '';
let micDraftPrefix = '';
let micPaused = false;
const micTimerClock = Voice.createRecordingTimer();
const micPartials = Voice.createPartialScheduler();
let micPartialPromise = null;
let micPartialGeneration = 0;
let micPcmChunks = [];
let micPcmRate = 0;
let micPcmNode = null;
let micPartialNote = '';
let webSpeechRec = null;
let webSpeechBaseText = '';
let webSpeechCancelled = false;
/* Generation token: a getUserMedia promise from a cancelled attempt
   must never resolve into (or reset) a newer session. */
const micSession = Voice.createMicSessionGuard();
let micSpeechStartedAt = 0;
let micFirstDraftMs = null;
function warmMicModels() {
  if (!window.desktop || !window.desktop.warmLocalWhisper) return;
  window.desktop.warmLocalWhisper({ quality: 'partial' }).catch(() => {});
  window.desktop.warmLocalWhisper({ quality: 'fast' }).catch(() => {});
}
/* Warm on hover/focus too: by click time the draft model is loaded. */
['pointerenter','focus','pointerdown'].forEach((ev) =>
  micBtn.addEventListener(ev, warmMicModels, { passive: true }));

function setMicStatus(text, { transcribing = false, timer = '' } = {}) {
  const bar = $('micStatus');
  if (!text) { bar.classList.add('hidden'); syncMicControls(); return; }
  bar.classList.remove('hidden');
  bar.classList.toggle('transcribing', transcribing);
  bar.classList.toggle('paused', micState === 'paused');
  $('micStatusText').textContent = text;
  $('micTimer').textContent = timer;
  syncMicControls();
}
/* Pause/resume + X-cancel live in the status bar, visible only
   while a take can still be paused/cancelled. Web Speech fallback
   has no pause — X (cancel) only. */
function syncMicControls() {
  const pauseBtn = $('micPauseBtn');
  const cancelBtn = $('micCancelBtn');
  if (!pauseBtn || !cancelBtn) return;
  const active = micState === 'recording' || micState === 'paused';
  pauseBtn.classList.toggle('hidden', !active || Boolean(webSpeechRec));
  cancelBtn.classList.toggle('hidden',
    !(active || micState === 'requesting' || micState === 'stopping'));
  const paused = micState === 'paused';
  pauseBtn.title = paused ? t('micResumeTitle') : t('micPauseTitle');
  pauseBtn.setAttribute('aria-label', paused ? t('micResumeTitle') : t('micPauseLabel'));
  pauseBtn.innerHTML = paused
    ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>'
    : '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
}
function syncMicButton() {
  const active = micState === 'recording' || micState === 'paused' || micState === 'stopping';
  micBtn.classList.toggle('listening', active);
  micBtn.classList.toggle('transcribing', micState === 'transcribing');
  micBtn.classList.toggle('requesting', micState === 'requesting');
  micBtn.setAttribute('aria-pressed', String(active));
  micBtn.title = active ? t('micStopTitle') : t('micSpeak');
  syncMicControls();
}
/* Mic-language display name in the app language: auto + Arabic are
   translated; other languages keep their native/English names. */
function micLanguageLabel(code) {
  if (!code || code === 'auto') return t('micLanguageAuto');
  if (code === 'ar') return t('micLanguageArabic');
  return Voice.languageLabel(code);
}
function formatMicTimer(ms) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function appendTranscript(text) {
  inputEl.classList.remove('partial-draft');
  const clean = String(text || '').trim();
  if (!clean) return;
  const existing = inputEl.value;
  inputEl.value = existing && !/\s$/.test(existing) ? `${existing} ${clean}` : existing + clean;
  autoGrow();
  inputEl.focus();
  inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
}
/* Voice/assess errors carry stable codes; translate by code so the
   message follows the app language (module Arabic is the fallback). */
const VOICE_ERROR_KEYS = {
  'no-provider': 'voiceErrorNoProvider', 'invalid-key': 'voiceErrorInvalidKey',
  'rate-limit': 'voiceErrorRateLimit', network: 'voiceErrorNetwork',
  offline: 'voiceErrorOffline', 'model-download': 'voiceErrorModelDownload',
  'local-unavailable': 'voiceErrorLocalUnavailable', 'local-failed': 'voiceErrorLocalFailed',
  decode: 'voiceErrorDecode', empty: 'voiceErrorEmpty', server: 'voiceErrorServer',
  'bad-request': 'voiceErrorBadRequest', unknown: 'voiceErrorUnknown',
};
function micErrorMessage(err) {
  const name = err && err.name;
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return t('micErrorPermission');
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return t('micErrorNotFound');
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return t('micErrorBusy');
  }
  if (err && err.code && VOICE_ERROR_KEYS[err.code]) return t(VOICE_ERROR_KEYS[err.code]);
  return t('micErrorGeneric');
}
function stopMicTracks() {
  if (micStream) micStream.getTracks().forEach((t) => { try { t.stop(); } catch (_) {} });
  micStream = null;
  if (micPcmNode) {
    micPcmNode.onaudioprocess = null;
    try { micPcmNode.disconnect(); } catch (_) {}
    micPcmNode = null;
  }
  if (micAudioCtx) { micAudioCtx.close().catch(() => {}); micAudioCtx = null; }
  micAnalyser = null;
}
function resetMic() {
  micState = 'idle';
  micRecorder = null;
  micChunks = [];
  micEngineInUse = null;
  micPaused = false;
  micPartialText = '';
  micPartialNote = '';
  micPcmChunks = [];
  micPartialGeneration += 1; // any in-flight partial becomes stale
  micPartials.reset();
  micTimerClock.reset();
  inputEl.classList.remove('partial-draft');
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


/* ---- Live partial draft (v0.4.8) ----
   PCM is tapped from the mic stream (ScriptProcessor; paused audio
   is excluded, matching MediaRecorder pause) and downsampled to
   16kHz. Every timer tick the scheduler decides whether a new
   partial may start: single in-flight, enough new audio, not
   paused. Partials ALWAYS run locally with the fast small model —
   even when the final engine is cloud — so no cloud API is spammed
   every few seconds. If the small model was never downloaded,
   partials report unavailable once (honest status note) and the
   final pass keeps its existing download flow. Partial failures
   are silent: recording continues, the draft just stays as-is. */
function micPcmAudioMs() {
  if (!micPcmRate) return 0;
  let total = 0;
  for (const chunk of micPcmChunks) total += chunk.length;
  return (total / micPcmRate) * 1000;
}
function micPcmSamples16k() {
  let total = 0;
  for (const chunk of micPcmChunks) total += chunk.length;
  const merged = new Float32Array(total);
  let offset = 0;
  for (const chunk of micPcmChunks) { merged.set(chunk, offset); offset += chunk.length; }
  const mono16k = Voice.downsampleTo16k(merged, micPcmRate || 16000);
  return Voice.partialWindow(Voice.trimLeadingSilence(mono16k, 16000), 16000, 15);
}
function showPartialDraft(text) {
  micPartialText = Voice.composePartialText(micDraftPrefix, String(text || '').trim());
  inputEl.value = Voice.composePartialText(micBaseText, micPartialText);
  inputEl.classList.toggle('partial-draft', Boolean(micPartialText));
  autoGrow();
}
function restoreComposerAfterCancel() {
  inputEl.value = micBaseText;
  inputEl.classList.remove('partial-draft');
  autoGrow();
}
async function runPartialTranscription(generation) {
  const settings = loadSettings();
  const language = micPartials.languageFor(settings.micLanguage);
  const samples = micPcmSamples16k();
  const result = await window.desktop.transcribeLocal({
    samples, language, online: navigator.onLine,
    /* Draft model choice is main's job (fast, else already-downloaded
       selected model, else background download) — pass the user's
       quality so main can fall back to a cached turbo. */
    quality: settings.micQuality, partial: true,
    preferredLanguage: appLang,
  });
  if (generation !== micPartialGeneration) return; // cancelled/stopped meanwhile
  if (!result || !result.ok) {
    /* Never silent (v0.4.9): the recording bar says what is
       happening in short words that fit — downloading the live
       model, or live writing paused while recording continues. */
    micPartials.fail();
    micPartialNote = result && result.code === 'partial-downloading'
      ? t('partialDownloading')
      : (result && result.code === 'empty' ? '' : t('partialFailed'));
    return;
  }
  micPartialNote = '';
  micPartials.end(result.detectedLanguage || null);
  if ((micState === 'recording' || micState === 'paused') && result.text) {
    if (micFirstDraftMs === null && micSpeechStartedAt) {
      micFirstDraftMs = Date.now() - micSpeechStartedAt;
      window.__nemoMicTiming = { firstDraftMs: micFirstDraftMs, model: result.model || null };
    }
    showPartialDraft(result.text);
    /* Commit long takes in segments so the rolling window never
       eats the beginning of the draft (review blocker). */
    if (micPcmAudioMs() >= 14000) {
      micDraftPrefix = micPartialText;
      micPcmChunks = [];
      micPartials.resetAudio();
    }
  }
}
function maybeStartPartial() {
  if (micState !== 'recording' || micPaused) return;
  /* Pure silence so far: Whisper hallucinates on silence — wait
     for real speech (peak unknown still allows the draft). */
  if (micPeakLevel !== null && micPeakLevel < Voice.SILENCE_PEAK) return;
  if (!window.desktop || !window.desktop.transcribeLocal) return;
  /* A partial from a cancelled take may still be in flight after an
     immediate restart: never run two local pipelines concurrently —
     wait for the stale one to settle (its result is discarded by the
     generation check) before scheduling this take's first draft. */
  if (micPartialPromise) return;
  const audioMs = micPcmAudioMs();
  if (!micPartials.shouldRun({ audioMs, paused: micPaused })) return;
  if (!micPartials.begin(audioMs)) return;
  const generation = micPartialGeneration;
  const promise = runPartialTranscription(generation)
    .catch(() => { if (generation === micPartialGeneration) micPartials.fail(); })
    .finally(() => { if (micPartialPromise === promise) micPartialPromise = null; });
  micPartialPromise = promise;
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
      preferredLanguage: appLang,
    });
    if (!result || !result.ok) {
      /* Code only: micErrorMessage translates it into the app
         language; the main-process message is never shown raw. */
      throw Voice.voiceError((result && result.code) || 'local-failed');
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
  micPaused = false;
  const durationMs = micTimerClock.elapsed(Date.now());
  const mimeType = (micRecorder && micRecorder.mimeType) || 'audio/webm';
  const blob = new Blob(micChunks, { type: mimeType });
  /* Locked detected language (from the live draft) wins over 'auto'
     for the final pass too — no flip-flop between draft and final.
     An explicit user language is always respected. */
  const requestedLanguage = loadSettings().micLanguage;
  const assessment = Voice.assessRecording({
    durationMs, peakLevel: micPeakLevel, byteSize: blob.size,
  });
  stopMicTracks();
  if (!assessment.ok) {
    restoreComposerAfterCancel(); // silent/too-short: draft was noise
    resetMic();
    renderMessage(t(assessment.reason === 'too-short' ? 'assessTooShort'
      : assessment.reason === 'silent' ? 'assessSilent' : 'assessEmpty'), 'system');
    inputEl.focus();
    return;
  }
  syncMicButton();
  setMicStatus(micEngineInUse === 'local' ? t('transcribingLocal') : t('transcribing'),
    { transcribing: true });
  try {
    /* Never run the final pass concurrently with a partial on the
       same local pipeline; the draft result itself is discarded. */
    if (micPartialPromise) { try { await micPartialPromise; } catch (_) {} }
    /* Read the language only now: the in-flight partial may have just
       learned (locked) the detected language, and the final pass must
       inherit that lock instead of the pre-await 'auto'. */
    const language = micPartials.languageFor(requestedLanguage);
    const { text, detectedLanguage, detectionFailed } =
      await transcribeRecording(blob, mimeType, language);
    const baseText = micBaseText;
    resetMic();
    inputEl.value = baseText; // final replaces the provisional draft
    appendTranscript(text); // review first — never auto-sent
    /* Mic language drives reply language (v0.5.1). */
    pendingMicLang = detectedLanguage || (requestedLanguage !== 'auto' ? requestedLanguage : null);
    pendingMicText = text;
    if (detectionFailed) {
      // Never silently pass off the English-default fallback as a
      // detection: tell the user how to get a reliable transcript.
      renderMessage(t('detectionFailed'), 'system');
    } else if (detectedLanguage && requestedLanguage === 'auto') {
      setMicStatus(t('detectedLanguage', { language: micLanguageLabel(detectedLanguage) }));
      setTimeout(() => { if (micState === 'idle') setMicStatus(''); }, 3500);
    }
  } catch (err) {
    resetMic(); // draft text stays in the composer, un-styled, editable
    renderMessage(micErrorMessage(err), 'system');
    inputEl.focus();
  }
}

async function startRecording(engine) {
  /* Create + resume the AudioContext NOW, inside the click's user
     activation. v0.4.8 created it after the getUserMedia await —
     activation gone, context 'suspended', PCM tap fed nothing and
     no live draft ever appeared. */
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx && !micAudioCtx) micAudioCtx = new Ctx();
    if (micAudioCtx && micAudioCtx.state === 'suspended') {
      micAudioCtx.resume().catch(() => {});
    }
  } catch (_) { micAudioCtx = null; }
  /* Warm the live-draft model in the background (only if already
     downloaded) so the first draft is inference, not model load. */
  warmMicModels();
  const generation = micSession.next();
  micState = 'requesting';
  micEngineInUse = engine;
  micCancelled = false;
  micPeakLevel = null;
  micSpeechStartedAt = 0;
  micFirstDraftMs = null;
  micBaseText = inputEl.value;
  micPartialText = '';
  micDraftPrefix = '';
  micPartialNote = '';
  micPaused = false;
  micPcmChunks = [];
  micPartials.reset();
  micPartialGeneration += 1;
  syncMicButton();
  setMicStatus(t('requestingMic'), { transcribing: true });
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
    renderMessage(t('micUnsupported'), 'system');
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
    if (micCancelled) {
      restoreComposerAfterCancel();
      resetMic(); inputEl.focus(); return;
    }
    finishRecording();
  };
  recorder.onerror = () => {
    if (micRecorder === recorder && (micState === 'recording' || micState === 'paused' || micState === 'stopping')) {
      restoreComposerAfterCancel();
      resetMic();
      renderMessage(t('micRecorderError'), 'system');
    }
  };
  /* Live level for silence detection (best-effort: recording still
     works if AudioContext is unavailable). */
  try {
    if (!micAudioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      micAudioCtx = new Ctx();
    }
    if (micAudioCtx.state === 'suspended' && micAudioCtx.resume) {
      micAudioCtx.resume().catch(() => {});
    }
    const source = micAudioCtx.createMediaStreamSource(stream);
    micAnalyser = micAudioCtx.createAnalyser();
    micAnalyser.fftSize = 2048;
    source.connect(micAnalyser);
    /* PCM tap for live partials: raw mono samples, paused audio
       excluded. Routed through a zero-gain node so nothing echoes. */
    micPcmRate = micAudioCtx.sampleRate;
    micPcmNode = micAudioCtx.createScriptProcessor(4096, 1, 1);
    micPcmNode.onaudioprocess = (e) => {
      if (micState !== 'recording' || micPaused) return;
      const chunk = new Float32Array(e.inputBuffer.getChannelData(0));
      micPcmChunks.push(chunk);
      const rms = Voice.rmsLevel(chunk);
      let peak = 0;
      for (let i = 0; i < chunk.length; i += 1) peak = Math.max(peak, Math.abs(chunk[i]));
      micPeakLevel = Math.max(micPeakLevel || 0, peak);
      if (!micSpeechStartedAt && rms >= 0.012) micSpeechStartedAt = Date.now();
      maybeStartPartial();
    };
    const mute = micAudioCtx.createGain();
    mute.gain.value = 0;
    source.connect(micPcmNode);
    micPcmNode.connect(mute);
    mute.connect(micAudioCtx.destination);
  } catch (_) { micAudioCtx = null; micAnalyser = null; micPcmNode = null; }

  micStartedAt = Date.now();
  micTimerClock.start(micStartedAt);
  micState = 'recording';
  syncMicButton();
  const langLabel = micLanguageLabel(loadSettings().micLanguage);
  const updateStatus = () => {
    if (micState !== 'recording' && micState !== 'paused') return;
    if (!micPaused) sampleMicLevel();
    const elapsed = micTimerClock.elapsed(Date.now());
    if (elapsed >= Voice.MAX_DURATION_MS) { stopRecording(false); return; }
    maybeStartPartial();
    /* Short status FIRST (v0.4.9): «بيسمع وبيكتب…» fits the bar;
       the old long sentence ellipsized away the important part. */
    if (micAudioCtx && micAudioCtx.state === 'suspended') {
      micAudioCtx.resume().catch(() => {});
    }
    const statusText = micState === 'paused'
      ? t('pausedStatus', { language: langLabel, draft: '' })
      : (micPartialNote || t('listeningWriting'));
    setMicStatus(statusText, { timer: formatMicTimer(elapsed) });
  };
  updateStatus();
  micTimerId = setInterval(updateStatus, 100);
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
  setMicStatus(cancel ? t('stoppingCancel') : t('stoppingTranscribe'),
    { transcribing: true });
  if (micTimerId) clearInterval(micTimerId);
  if (micMaxTimerId) clearTimeout(micMaxTimerId);
  micTimerId = null;
  micMaxTimerId = null;
  if (!micRecorder || micRecorder.state === 'inactive') {
    /* Recorder already inactive but onstop has not run (or never
       will): finish from the chunks we have instead of losing them. */
    if (micCancelled) {
      restoreComposerAfterCancel(); resetMic(); inputEl.focus();
    } else finishRecording();
    return;
  }
  try { micRecorder.stop(); } catch (_) {
    if (micCancelled) {
      restoreComposerAfterCancel(); resetMic(); inputEl.focus();
    } else finishRecording();
  }
}


/* Pause/resume (v0.4.8): MediaRecorder pause excludes the paused
   span from the audio; the PCM tap and the clock freeze too, and
   partials stop scheduling until resumed. */
function toggleMicPause() {
  if (webSpeechRec) return; // no pause in the browser fallback
  if (micState === 'recording' && micRecorder && micRecorder.state === 'recording') {
    try { micRecorder.pause(); } catch (_) { return; }
    micPaused = true;
    micState = 'paused';
    micTimerClock.pause(Date.now());
  } else if (micState === 'paused' && micRecorder && micRecorder.state === 'paused') {
    try { micRecorder.resume(); } catch (_) { return; }
    micPaused = false;
    micState = 'recording';
    micTimerClock.resume(Date.now());
  } else return;
  syncMicButton();
  /* Refresh the status line immediately (timer tick also does). */
  const langLabel = micLanguageLabel(loadSettings().micLanguage);
  setMicStatus(micState === 'paused'
    ? t('pausedStatus', { language: langLabel, draft: '' })
    : t('listeningWriting'),
    { timer: formatMicTimer(micTimerClock.elapsed(Date.now())) });
}
$('micPauseBtn').addEventListener('click', toggleMicPause);
$('micCancelBtn').addEventListener('click', () => {
  if (webSpeechRec) {
    webSpeechCancelled = true;
    try { webSpeechRec.abort(); } catch (_) {
      inputEl.value = webSpeechBaseText; autoGrow(); resetMic();
    }
  } else stopRecording(true); // X = cancel: discard, restore composer
});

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
  setMicStatus(t('webSpeechListening', { language: micLanguageLabel(language) }));
  rec.onresult = (e) => {
    /* Rebuild from the full results list every event — accumulating
       finals duplicates them, each event repeats earlier finals. */
    inputEl.value = Voice.composeWebSpeechText(webSpeechBaseText, e.results);
    autoGrow();
  };
  rec.onerror = (e) => {
    const messageKeys = {
      'not-allowed': 'webSpeechNotAllowed',
      'audio-capture': 'webSpeechNoMic',
      'no-speech': 'webSpeechNoSpeech',
      network: 'webSpeechNetwork',
      'language-not-supported': 'webSpeechLangUnsupported',
    };
    if (messageKeys[e.error]) renderMessage(t(messageKeys[e.error]), 'system');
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
  if (micState === 'recording' || micState === 'paused') {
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
    renderMessage(t(VOICE_ERROR_KEYS[selection.code] || 'voiceErrorUnknown'), 'system');
    if ($('settings').classList.contains('hidden')) toggleSettingsPanel();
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
  } else if (micState === 'recording' || micState === 'paused'
    || micState === 'requesting' || micState === 'stopping') stopRecording(true);
  else if (isChatsPanelOpen()) setChatsPanelOpen(false);
});

/* Local-model download progress from the main process. */
if (window.desktop && window.desktop.onLocalWhisperProgress) {
  window.desktop.onLocalWhisperProgress((progress) => {
    if (!['transcribing', 'recording', 'paused'].includes(micState)) return;
    if (progress.phase === 'downloading') {
      /* Percent + real MB ride in the timer slot (flex:none) so the
         ellipsis on the text can never truncate them at 400px.
         Percent is byte-honest since v0.4.6 (seeded model total). */
      const mb = progress.totalMB
        ? ` · ${progress.loadedMB || 0}/${progress.totalMB} MB` : '';
      setMicStatus(micState === 'transcribing' ? t('downloadingModel') : t('partialDownloading'),
        { transcribing: micState === 'transcribing', timer: `${progress.percent}%${mb}` });
    } else if ((progress.phase === 'loading' || progress.phase === 'ready')
      && micState === 'transcribing') {
      setMicStatus(t('transcribingLocal'), { transcribing: true });
    }
  });
}


/* Vision status test (v0.7.1): exact reason, never a bare «no vision».
   Shows cloud/moondream queue + guaranteed local floor state. */
if ($('visionTestBtn')) $('visionTestBtn').addEventListener('click', async () => {
  const out = $('visionStatus');
  const btn = $('visionTestBtn'); btn.disabled = true;
  out.textContent = t('visionTesting');
  try {
    const s = loadSettings();
    const queue = await buildVisionQueue(s);
    const ollamaLine = (lastVisionDiag.split('\n')[0] || '');
    let localLine = 'local floor: browser preview';
    if (window.desktop && window.desktop.captionLocalVision) {
      const blob = await (await fetch('assets/nemo.jpg')).blob();
      const dataUrl = await blobToDataUrl(blob);
      const caption = await localVisionCaption(dataUrl, (pct) => {
        out.textContent = t('visionDownloading', { pct });
      });
      localLine = caption ? 'local floor ✓ caption: ' + caption
        : 'local floor ✗ ' + lastVisionDiag.split('\n').slice(-1)[0];
    }
    out.textContent = '👁 ' + localLine
      + ' | configured (not pinged): ' + (queue.length
        ? queue.map((b) => b.name).join(', ') : 'local floor only')
      + ' | ' + ollamaLine;
  } catch (err) {
    out.textContent = '👁 Vision: ' + String(err && err.message || err);
  } finally { btn.disabled = false; }
});

/* Settings: multi-brain list */
let draftBrains = [];
function brainCard(brain, idx) {
  const card = document.createElement('div');
  card.className = 'brain-card';
  card.innerHTML = `
    <div class="brain-head">
      <span class="brain-kind ${brain.kind}">${brain.kind === 'local' ? t('brainKindLocal') : t('brainKindCloud')}${['free','paid','local'].includes(brain.tier || tierForBaseUrl(brain.baseUrl)) ? ' · ' + (brain.tier || tierForBaseUrl(brain.baseUrl)) : ''}</span>
      <span class="brain-name" dir="auto"></span>
      <span class="brain-order">#${idx + 1}</span>
      <button type="button" class="mini-btn" data-act="up" title="${t('brainPriorityUp')}">↑</button>
      <button type="button" class="mini-btn" data-act="down" title="${t('brainPriorityDown')}">↓</button>
      <button type="button" class="mini-btn" data-act="test" title="${t('testBrain')}">🩺</button>
      <button type="button" class="mini-btn danger" data-act="remove" title="${t('deleteBrain')}">×</button>
    </div>
    <label>${t('brainName')}<input data-f="name" type="text" dir="auto" /></label>
    <label>${t('brainApiUrl')}<input data-f="baseUrl" type="url" dir="ltr" /></label>
    <label>${t('brainModel')}<input data-f="model" type="text" dir="ltr" /></label>
    <label>${t('brainApiKey')} ${brain.kind === 'local' ? t('brainApiKeyOptional') : ''}<input data-f="apiKey" type="password" dir="ltr" autocomplete="off" placeholder="${brain.kind === 'local' ? t('brainNoKeyPlaceholder') : 'API key'}" /></label>`;
  card.querySelectorAll('input').forEach((inp) => { inp.value = brain[inp.dataset.f] || ''; });
  const nameEl = card.querySelector('.brain-name');
  nameEl.textContent = brain.name || '';
  nameEl.title = brain.name || '';
  const setupUrl = setupUrlForBaseUrl(brain.baseUrl);
  if (setupUrl) {
    const link = document.createElement('a');
    link.href = setupUrl; link.target = '_blank'; link.rel = 'noopener';
    link.className = 'hint'; link.textContent = '🔑 ' + t('getApiKey');
    card.appendChild(link);
  }
  card.addEventListener('input', (e) => {
    draftBrains[idx][e.target.dataset.f] = e.target.value.trim();
    if (e.target.dataset.f === 'name') { nameEl.textContent = e.target.value; nameEl.title = e.target.value; }
  });
  card.querySelectorAll('[data-act]').forEach((btn) => btn.addEventListener('click', async () => {
    if (btn.dataset.act === 'test') {
      btn.disabled = true;
      const r = await testBrain(draftBrains[idx], (url, opts) => fetch(url, opts));
      btn.disabled = false;
      let status = card.querySelector('.brain-health');
      if (!status) { status = document.createElement('p'); status.className = 'hint brain-health'; status.dir = 'auto'; card.appendChild(status); }
      status.textContent = r.ok && r.code === 'ok'
        ? t(r.modelFound === null ? 'brainHealthOkUnlisted' : 'brainHealthOk', { ms: r.ms })
        : t('brainHealthFail', { reason: r.code + (r.status ? ' ' + r.status : '') });
      return;
    }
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
  if (!draftBrains.length) list.innerHTML = `<p class="hint">${t('noBrains')}</p>`;
  draftBrains.forEach((b, i) => list.appendChild(brainCard(b, i)));
}
const addAllBtn = $('addAllBrainsBtn');
if (addAllBtn) addAllBtn.addEventListener('click', () => {
  for (const b of missingPresets(draftBrains)) draftBrains.push(b);
  renderBrains();
});
$('addBrainBtn').addEventListener('click', () => {
  const presetKey = $('presetSelect').value;
  const preset = PRESETS[presetKey] || PRESETS.custom;
  const presetName = presetKey === 'ollama' ? t('presetNameOllama')
    : presetKey === 'custom' ? t('presetNameCustom') : preset.name;
  draftBrains.push({ name: presetName, kind: preset.kind, baseUrl: preset.baseUrl, model: preset.model, tier: preset.tier || '', apiKey: '' });
  renderBrains();
});
/* Mic language: full Whisper list (~100 languages), auto first.
   Options are built from voice.js so the list lives in one place. */
function syncMicSettings() {
  const s = loadSettings();
  const langSelect = $('micLanguage');
  langSelect.innerHTML = '';
  for (const lang of Voice.LANGUAGES) {
    const option = document.createElement('option');
    option.value = lang.code;
    option.textContent = lang.code === 'auto' ? t('micLanguageAuto')
      : lang.code === 'ar' ? `${t('micLanguageArabic')} (ar)`
      : `${lang.label} (${lang.code})`;
    langSelect.appendChild(option);
  }
  langSelect.value = s.micLanguage;
  $('micEngine').value = s.micEngine;
  $('micQuality').value = s.micQuality;
  $('openBehavior').value = s.openBehavior;
  const vd = $('videoDuration'); if (vd) vd.value = String(s.videoDuration || 10);
  $('appLanguage').value = s.appLanguage;
  const vr = $('voiceReply'); if (vr) vr.value = s.voiceReply;
  const tm = $('thinkingMode'); if (tm) tm.value = s.thinkingMode;
  const mr = $('modelRecommend');
  if (mr) { const showRec = (ram) => { const rec = Thinking.recommendations(ram);
      mr.textContent = t('modelRecommend', { local: rec.local, cloud: rec.cloud }); };
    if (window.desktop && window.desktop.deviceStatus) {
      window.desktop.deviceStatus().then((st) => showRec(st && st.ramTotalGB)).catch(() => showRec(0));
    } else showRec(0); }
  const vs = $('voiceSpeed'); if (vs) vs.value = String(s.voiceSpeed);
  const vc = $('voiceChoice');
  if (vc && window.speechSynthesis) {
    const cur = s.voiceChoice;
    vc.innerHTML = `<option value="">${t('voiceAuto')}</option>`;
    for (const v of speechSynthesis.getVoices()) {
      const o = document.createElement('option');
      o.value = v.voiceURI; o.textContent = `${v.name} (${v.lang})`;
      vc.appendChild(o);
    }
    vc.value = cur || '';
  }
  renderReminders();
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
/* App language applies immediately — no restart, no Save needed. */
const videoDurationEl = $('videoDuration');
if (videoDurationEl) videoDurationEl.addEventListener('change', (e) => {
  const s = loadSettings();
  s.videoDuration = Video.clampDuration(Number(e.target.value) || 10, 10);
  saveSettings(s);
});
$('appLanguage').addEventListener('change', (e) => {
  const s = loadSettings();
  s.appLanguage = I18n.normalizeAppLanguage(e.target.value);
  saveSettings(s);
  applyAppLanguage(s.appLanguage);
});
const thinkingModeEl = $('thinkingMode');
if (thinkingModeEl) thinkingModeEl.addEventListener('change', (e) => {
  const s = loadSettings(); s.thinkingMode = Thinking.normalizeMode(e.target.value); saveSettings(s);
});
syncMicSettings();
if (window.speechSynthesis) speechSynthesis.onvoiceschanged = () => syncMicSettings();

/* Settings tabs (v0.4.9): one section at a time, segmented bar. */
function showSettingsSection(name) {
  document.querySelectorAll('[data-settings-tab]').forEach((tab) => {
    const active = tab.dataset.settingsTab === name;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('[data-settings-section]').forEach((card) => {
    card.classList.toggle('active', card.dataset.settingsSection === name);
  });
  const scroll = document.querySelector('.settings-scroll');
  if (scroll) scroll.scrollTop = 0;
}
document.querySelectorAll('[data-settings-tab]').forEach((tab) => {
  tab.addEventListener('click', () => showSettingsSection(tab.dataset.settingsTab));
});
showSettingsSection('language');

function toggleSettingsPanel() {
  const s = loadSettings();
  draftBrains = JSON.parse(JSON.stringify(s.brains));
  renderBrains();
  syncMicSettings();
  syncHealthToggle();
  const nowHidden = $('settings').classList.toggle('hidden');
  document.body.classList.toggle('settings-open', !nowHidden);
  if (!nowHidden) {
    setChatsPanelOpen(false);
    if (typeof workPanelOpen !== 'undefined' && workPanelOpen) setWorkPanelOpen(false);
    const back = $('settingsBackBtn'); if (back) back.focus();
  }
}
/* v0.7.9 (Ahmed): Settings must always have a clear way out —
   back button, X, or Esc returns to the chat (no forced app close). */
function closeSettingsPanel() {
  if ($('settings').classList.contains('hidden')) return false;
  $('settings').classList.add('hidden');
  document.body.classList.remove('settings-open');
  const input = $('input'); if (input) input.focus();
  return true;
}
$('settingsBackBtn').addEventListener('click', closeSettingsPanel);
$('settingsCloseBtn').addEventListener('click', closeSettingsPanel);
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('settings').classList.contains('hidden')) {
    e.preventDefault();
    closeSettingsPanel();
  }
});
$('saveSettings').addEventListener('click', () => {
  const s = loadSettings();
  s.brains = draftBrains.filter((b) => b.baseUrl || b.model || b.apiKey);
  s.micLanguage = Voice.normalizeLanguage($('micLanguage').value);
  s.micEngine = Voice.normalizeMicEngine($('micEngine').value);
  s.micQuality = Voice.normalizeMicQuality($('micQuality').value);
  s.openBehavior = Chats.normalizeOpenBehavior($('openBehavior').value);
  const vdEl = $('videoDuration');
  if (vdEl) s.videoDuration = Video.clampDuration(Number(vdEl.value) || 10, 10);
  s.appLanguage = I18n.normalizeAppLanguage($('appLanguage').value);
  s.voiceReply = $('voiceReply').value === 'on' ? 'on' : 'off';
  s.voiceSpeed = Math.min(1.4, Math.max(0.7, Number($('voiceSpeed').value) || 1));
  s.voiceChoice = $('voiceChoice').value || '';
  const tmEl = $('thinkingMode'); if (tmEl) s.thinkingMode = Thinking.normalizeMode(tmEl.value);
  saveSettings(s);
  syncModeSelect();
  closeSettingsPanel();
  renderMessage(t('settingsSaved', { count: s.brains.filter((b) => b.kind === 'local' || b.apiKey).length }), 'system');
});

/* Mode selector (header) + online/offline indicator */
function syncModeSelect() { $('headerMode').value = loadSettings().mode; }
$('headerMode').addEventListener('change', (e) => {
  const s = loadSettings(); s.mode = e.target.value; saveSettings(s);
});
function syncNetStatus() {
  const on = navigator.onLine;
  $('netDot').className = `net-dot ${on ? 'on' : 'off'}`;
  $('netLabel').textContent = on ? t('netConnected') : t('netDisconnected'); // UI chrome
  document.querySelectorAll('.status-dot, .orb-dot').forEach((d) => { d.style.background = on ? '#2ee06f' : '#e5a13d'; });
}
window.addEventListener('online', () => { syncNetStatus(); renderMessage(t('netBack'), 'system'); });
window.addEventListener('offline', () => { syncNetStatus(); renderMessage(t('netGone'), 'system'); });
syncModeSelect();
syncNetStatus();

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
  let startX = 0, startY = 0, lastX = 0, lastY = 0, grabDX = 0, grabDY = 0, dragging = false, moved = false, rafId = 0;
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (ignore && e.target.closest(ignore)) return;
    dragging = true; moved = false;
    startX = lastX = e.screenX || e.clientX; startY = lastY = e.screenY || e.clientY; grabDX = e.clientX || 0; grabDY = e.clientY || 0;
    try { el.setPointerCapture(e.pointerId); } catch (_) {}
    /* v1.1.3: do NOT start a window drag on pointerdown. A click
       with no movement must never move the orb (Ahmed video: it
       sank to the bottom by itself). Drag starts below, only after
       real movement past the threshold. */
  });
  el.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    if (!moved && Math.hypot((e.screenX || e.clientX) - startX, (e.screenY || e.clientY) - startY) < 5) return;
    if (!moved) {
      moved = true; document.body.classList.add('dragging');
      /* Main polls the OS cursor itself; renderer screen coords are
         never trusted for positioning (scaling feedback loop). */
      if (window.desktop && window.desktop.dragStart) {
        window.desktop.dragStart({ grabDX, grabDY }).catch(() => {});
      }
    }
    lastX = e.screenX; lastY = e.screenY;
  });
  const finish = (e) => {
    if (!dragging) return;
    dragging = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    document.body.classList.remove('dragging');
    if (moved && window.desktop && window.desktop.dragEnd) {
      window.desktop.dragEnd().catch(() => {});
    }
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
    return new Intl.DateTimeFormat(I18n.localeFor(appLang), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(ts));
  } catch (_) {
    return new Date(ts).toLocaleString();
  }
}

/* Untitled/default chat titles follow the app language; real
   titles (from the user's first message) are chat content. */
function displayChatTitle(chat) {
  const title = String((chat && chat.title) || '').trim();
  if (!title || title === 'محادثة جديدة' || title === 'New chat') return t('untitledChat');
  return title;
}

function renderChatsList() {
  const saved = chatState.chats.filter((c) => c.messages.length > 0);
  $('chatsCount').textContent = String(saved.length);
  const trash = $('deleteAllChatsBtn');
  if (trash) trash.disabled = !saved.length || sending;
  const list = $('chatsList');
  list.innerHTML = '';
  renderMenuChatsList(saved);
  if (!saved.length) {
    list.innerHTML = `<p class="chats-empty">${t('chatsEmpty')}</p>`;
    return;
  }
  const sorted = Chats.sortChats(saved); // pinned first (v0.4.8)
  let sectionShown = '';
  for (const chat of sorted) {
    const section = chat.pinned ? 'pinned' : 'all';
    if (section !== sectionShown && sorted.some((c) => c.pinned)) {
      sectionShown = section;
      const label = document.createElement('p');
      label.className = 'chats-section-label';
      label.textContent = section === 'pinned' ? t('pinnedSection') : t('allChatsSection');
      list.appendChild(label);
    }
    const item = document.createElement('div');
    item.className = `chat-item${chat.id === activeChat.id ? ' active' : ''}${chat.pinned ? ' pinned' : ''}`;
    item.setAttribute('role', 'button');
    item.tabIndex = 0;
    item.title = displayChatTitle(chat);
    const main = document.createElement('span');
    main.className = 'chat-item-main';
    const titleRow = document.createElement('span');
    titleRow.className = 'chat-item-title-row';
    const title = document.createElement('span');
    title.className = 'chat-item-title';
    title.dir = 'auto';
    title.textContent = displayChatTitle(chat);
    titleRow.appendChild(title);
    if (chat.id === activeChat.id) {
      const current = document.createElement('span');
      current.className = 'chat-current-badge';
      current.textContent = t('currentBadge');
      titleRow.appendChild(current);
    }
    const date = document.createElement('span');
    date.className = 'chat-item-date';
    date.textContent = formatChatDate(chat.updatedAt);
    main.append(titleRow, date);
    const pin = document.createElement('button');
    pin.type = 'button';
    pin.className = `chat-item-pin${chat.pinned ? ' pinned' : ''}`;
    pin.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="' + (chat.pinned ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 3h6l1 7 3 3H5l3-3z"/></svg>';
    pin.title = chat.pinned ? t('unpin') : t('pin');
    pin.setAttribute('aria-label', t(chat.pinned ? 'unpinChatLabel' : 'pinChatLabel', { title: displayChatTitle(chat) }));
    pin.setAttribute('aria-pressed', String(Boolean(chat.pinned)));
    pin.addEventListener('click', (e) => {
      e.stopPropagation(); // pinning never opens/switches/closes
      Chats.togglePin(chatState, chat.id);
      persistChats();
      renderChatsList(); // drawer stays open
    });
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'chat-item-del';
    del.textContent = '×';
    del.title = t('deleteChat');
    del.setAttribute('aria-label', t('deleteChatLabel', { title: displayChatTitle(chat) }));
    del.addEventListener('click', (e) => { e.stopPropagation(); deleteSavedChat(chat.id); });
    item.append(main, pin, del);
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
        <p class="welcome-title">${t('welcomeTitle')}</p>
        <p class="welcome-subtitle">${t('welcomeSubtitle')}</p>
        <div class="starter-chips"></div>
      </div>`;
    const chipsBox = messagesEl.querySelector('.starter-chips');
    const starters = Connectors.UI_TEXT[appLang === 'ar' ? 'ar' : 'en'].starters || [];
    for (const text of starters) {
      const chip = document.createElement('button');
      chip.type = 'button'; chip.className = 'starter-chip'; chip.textContent = text;
      chip.addEventListener('click', () => { if (!sending) handleSend(text); });
      chipsBox.appendChild(chip);
    }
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
  // Drawer + split page together would clip the terminal (review):
  // opening chats closes the work panel, symmetric with the reverse.
  if (open && typeof workPanelOpen !== 'undefined' && workPanelOpen) setWorkPanelOpen(false);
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

function focusComposerSoon() {
  sending = false; syncChatControls();
  ensureComposerFocusable({ closeDrawer: true });
  [60, 200, 450].forEach((ms) => setTimeout(() => {
    if (document.activeElement === inputEl) return;
    /* Abort retries if the user already moved on within the window. */
    if (!$('settings').classList.contains('hidden')) return;
    if (document.body.classList.contains('chats-open')) return;
    const menu = $('hamburgerMenu');
    if (menu && !menu.classList.contains('hidden')) return;
    if (activeNemoConfirmFinish) return;
    ensureComposerFocusable();
  }, ms));
}
function startNewChat() {
  if (sending) return;
  setChatsPanelOpen(false);
  closeHamburgerMenu();
  /* Always a visibly fresh chat (even from an empty draft after
     delete-all): replace the empty draft instead of accumulating. */
  const fresh = Chats.createChat();
  if (!activeChat.messages.length) {
    chatState.chats = chatState.chats.filter((c) => c.id !== activeChat.id);
  }
  activeChat = fresh;
  chatState.chats.push(fresh);
  chatState.activeId = fresh.id;
  inputEl.value = '';
  persistChats();
  renderActiveChat();
  focusComposerSoon();
}

function deleteSavedChat(id) {
  if (sending) return;
  const wasActive = id === activeChat.id;
  Chats.deleteChat(chatState, id);
  if (wasActive) {
    const next = Chats.sortChats(chatState.chats)[0];
    activeChat = next || Chats.createChat();
    chatState.activeId = activeChat.id;
  }
  persistChats();
  renderActiveChat();
}

async function deleteAllSavedChats() {
  if (sending) return;
  /* Ahmed: delete OLD chats only — the current chat stays until he
     finishes, deletes it himself, or leaves it. */
  const saved = chatState.chats.filter(
    (c) => c.messages.length > 0 && c.id !== activeChat.id);
  if (!saved.length) { focusComposerSoon(); return; }
  const pinned = saved.filter((c) => c.pinned).length;
  if (!(await nemoConfirm(t('deleteAllConfirm', { count: saved.length, pinned })))) { ensureComposerFocusable(); return; }
  chatState.chats = chatState.chats.filter((c) => c.id === activeChat.id);
  chatState.activeId = activeChat.id;
  persistChats();
  renderActiveChat();
  setChatsPanelOpen(false);
  closeHamburgerMenu();
  focusComposerSoon();
  if (typeof showToast === 'function') showToast(t('deletedAllChats', { count: saved.length }));
}
function renderMenuChatsList(saved) {
  const menu = $('menuChatsList'); if (!menu) return;
  menu.innerHTML = '';
  const items = saved || chatState.chats.filter((c) => c.messages.length > 0);
  if (!items.length) {
    const empty = document.createElement('span');
    empty.className = 'menu-chat-item'; empty.textContent = t('chatsEmpty');
    menu.appendChild(empty); return;
  }
  for (const chat of Chats.sortChats(items)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'menu-chat-item' + (chat.id === activeChat.id ? ' active' : '');
    const label = document.createElement('span');
    label.className = 'menu-chat-label';
    label.textContent = (chat.pinned ? '📌 ' : '') + displayChatTitle(chat);
    b.appendChild(label);
    if (chat.id === activeChat.id) {
      const badge = document.createElement('span');
      badge.className = 'chat-current-badge';
      badge.textContent = t('currentBadge');
      b.appendChild(badge);
    }
    b.title = displayChatTitle(chat);
    b.addEventListener('click', () => { closeHamburgerMenu(); openChat(chat.id); });
    menu.appendChild(b);
  }
}
function closeHamburgerMenu() {
  const menu = $('hamburgerMenu'); if (!menu) return;
  menu.classList.add('hidden');
  $('hamburgerBtn').setAttribute('aria-expanded', 'false');
}
if ($('hamburgerBtn')) {
  $('hamburgerBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    const menu = $('hamburgerMenu');
    const open = menu.classList.toggle('hidden') === false;
    $('hamburgerBtn').setAttribute('aria-expanded', String(open));
    if (open) {
      /* List visible immediately (review: count 3 but no list). */
      $('menuChatsList').classList.remove('hidden');
      $('chatsToggle').setAttribute('aria-expanded', 'true');
      renderChatsList();
    }
  });
  document.addEventListener('click', (e) => {
    const menu = $('hamburgerMenu');
    if (menu && !menu.classList.contains('hidden')
        && !menu.contains(e.target) && e.target !== $('hamburgerBtn')) {
      closeHamburgerMenu();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeHamburgerMenu();
  });
  $('menuDeleteAllChats').addEventListener('click', () => {
    closeHamburgerMenu(); deleteAllSavedChats();
  });
}
/* Draggable split divider (v0.7.5): chat vs side panel proportions,
   equal by default, small-screen aware, persisted. */
let splitRatio = 0.5;
try {
  const savedRatio = parseFloat(localStorage.getItem('nemo_split_ratio'));
  if (savedRatio >= 0.25 && savedRatio <= 0.75) splitRatio = savedRatio;
} catch (_) {}
function applySplitRatio() {
  const body = document.querySelector('.panel-body');
  const panel = $('workPanel'); const divider = $('splitDivider');
  if (!body || !panel) return;
  if (divider) divider.classList.toggle('hidden', !workPanelOpen);
  if (!workPanelOpen) { panel.style.removeProperty('--work-width'); return; }
  const total = body.clientWidth || window.innerWidth;
  const minChat = total < 640 ? 240 : 300;
  const width = Math.max(260, Math.min(total - minChat,
    Math.round(total * splitRatio)));
  panel.style.setProperty('--work-width', width + 'px');
  document.body.style.setProperty('--work-width', width + 'px');
}
if ($('splitDivider')) {
  const divider = $('splitDivider');
  divider.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    divider.setPointerCapture(e.pointerId);
    document.body.classList.add('split-dragging');
    const body = document.querySelector('.panel-body');
    const rect = body.getBoundingClientRect();
    const rtl = document.documentElement.dir === 'rtl';
    const move = (ev) => {
      const x = ev.clientX - rect.left;
      const panelWidth = rtl ? x : rect.width - x;
      splitRatio = Math.max(0.25, Math.min(0.75, panelWidth / rect.width));
      applySplitRatio();
    };
    const up = () => {
      document.body.classList.remove('split-dragging');
      divider.removeEventListener('pointermove', move);
      divider.removeEventListener('pointerup', up);
      divider.removeEventListener('pointercancel', up);
      try { localStorage.setItem('nemo_split_ratio', String(splitRatio)); } catch (_) {}
    };
    divider.addEventListener('pointermove', move);
    divider.addEventListener('pointerup', up);
      divider.addEventListener('pointercancel', up);
  });
  divider.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const rtl = document.documentElement.dir === 'rtl';
    const delta = (e.key === 'ArrowRight' ? 0.03 : -0.03) * (rtl ? -1 : 1);
    splitRatio = Math.max(0.25, Math.min(0.75, splitRatio + delta));
    applySplitRatio();
    try { localStorage.setItem('nemo_split_ratio', String(splitRatio)); } catch (_) {}
  });
  window.addEventListener('resize', applySplitRatio);
}
$('deleteAllChatsBtn').addEventListener('click', deleteAllSavedChats);
$('newChatBtn').addEventListener('click', () => { closeHamburgerMenu(); startNewChat(); });
/* v0.7.8 (Ahmed): small settings gear beside «محادثة جديدة» in the
   sidebar row; opens the settings panel (the only gear; header gear removed). */
if ($('sidebarSettingsBtn')) $('sidebarSettingsBtn').addEventListener('click', () => {
  closeHamburgerMenu();
  if ($('settings').classList.contains('hidden')) toggleSettingsPanel();
});
$('chatsToggle').addEventListener('click', (e) => {
  e.stopPropagation();
  if (sending) return;
  const list = $('menuChatsList');
  const open = list.classList.toggle('hidden') === false;
  $('chatsToggle').setAttribute('aria-expanded', String(open));
  if (open) renderChatsList();
});

/* Library UI: add prompt, clear memories, export/import */
$('addPromptBtn').addEventListener('click', () => {
  const text = $('newPromptText').value.trim();
  if (!text) return;
  Library.addPrompt(promptLibrary, text);
  $('newPromptText').value = '';
  persistLibrary();
});
$('clearMemories').addEventListener('click', async () => {
  if (!memories.length) return;
  const okClear = await nemoConfirm(t('clearMemoriesConfirm'));
  const cmBtn = $('clearMemories'); if (cmBtn) cmBtn.focus();
  if (!okClear) return;
  memories = [];
  persistLibrary();
});
$('exportIcsBtn').addEventListener('click', () => downloadBlob(new Blob([Reminders.toICS(loadReminders())], { type: 'text/calendar' }), 'text/calendar', 'nemo-reminders'));
const healthToggleEl = $('deviceHealthToggle');
if (healthToggleEl) healthToggleEl.addEventListener('change', async () => {
  if (!window.desktop || !desktop.deviceHealthPermission) { healthToggleEl.checked = false; return; }
  if (healthToggleEl.checked) {
    const ok = await nemoConfirm(t('healthPermissionPrompt'),
      { yesLabel: t('healthAllow'), danger: false });
    if (!ok) { healthToggleEl.checked = false; return; }
    await desktop.deviceHealthPermission({ granted: true });
  } else {
    await desktop.deviceHealthPermission({ granted: false });
  }
  syncHealthToggle();
});
syncHealthToggle();
let lastReleaseUrl='';
let lastUpdateInfo=null;
if (window.desktop && desktop.onUpdateEvent) desktop.onUpdateEvent((ev) => {
  const st = $('updateStatus'); if (!st || !ev) return;
  if (ev.type === 'progress') st.textContent = t('updateDownloading', { percent: ev.percent || 0 });
  else if (ev.type === 'downloaded') {
    st.textContent = t('updateDownloaded', { version: ev.version || (lastUpdateInfo && lastUpdateInfo.latest) || '' });
    $('installUpdateBtn').classList.remove('hidden');
    $('downloadUpdateBtn').classList.add('hidden');
  } else if (ev.type === 'error') st.textContent = TaskEngine.failureReason(ev.error || 'unknown', appLang);
});
$('checkUpdateBtn').addEventListener('click', async () => {
  const st = $('updateStatus'); st.textContent = t('updateChecking');
  $('downloadUpdateBtn').classList.add('hidden'); $('installUpdateBtn').classList.add('hidden');
  try {
    const r = await desktop.checkUpdate(); lastUpdateInfo = r;
    if (!r.ok) st.textContent = TaskEngine.failureReason(r.error || 'unknown', appLang);
    else if (r.noRelease) st.textContent = t('updateNoRelease');
    else if (r.updateAvailable) {
      st.textContent = t('updateAvailable', { version: r.latest }) + (r.asset ? ` (${r.asset.name})` : '');
      lastReleaseUrl = r.url; $('openReleaseBtn').classList.remove('hidden');
      if (r.asset || r.canAutoUpdate) $('downloadUpdateBtn').classList.remove('hidden');
      else st.textContent += ' ' + t('updateNoAsset');
    } else st.textContent = t('updateLatest', { version: r.current });
  } catch (e) { st.textContent = TaskEngine.failureReason(e, appLang); }
});
$('downloadUpdateBtn').addEventListener('click', async () => {
  const st = $('updateStatus'); $('downloadUpdateBtn').disabled = true;
  st.textContent = t('updateDownloading', { percent: 0 });
  try {
    const r = await desktop.downloadUpdate();
    if (!r.ok) st.textContent = TaskEngine.failureReason(r.error || 'unknown', appLang);
    else {
      st.textContent = t('updateDownloaded', { version: r.version || '' });
      $('installUpdateBtn').classList.remove('hidden'); $('downloadUpdateBtn').classList.add('hidden');
    }
  } catch (e) { st.textContent = TaskEngine.failureReason(e, appLang); }
  $('downloadUpdateBtn').disabled = false;
});
$('installUpdateBtn').addEventListener('click', async () => {
  const st = $('updateStatus'); st.textContent = t('updateInstalling');
  try { const r = await desktop.installUpdate(); if (!r.ok) st.textContent = TaskEngine.failureReason(r.error || 'unknown', appLang); }
  catch (e) { st.textContent = TaskEngine.failureReason(e, appLang); }
});
$('openReleaseBtn').addEventListener('click',()=>{if(lastReleaseUrl)desktop.openExternal(lastReleaseUrl);});
function buildSyncBundle(){return AgentOS.syncBundle({chats:chatState.chats,memories,prompts:promptLibrary,reminders:loadReminders(),tasks:loadTasks(),settings:loadSettings(),databases:(()=>{try{return JSON.parse(localStorage.getItem('nemo_databases')||'{}')}catch(_){return{}}})(),ledger:(()=>{try{return JSON.parse(localStorage.getItem('nemo_ledger')||'{"entries":[],"nextId":1}')}catch(_){return{entries:[],nextId:1}}})()});}
$('syncExportBtn').addEventListener('click',()=>{const data=buildSyncBundle();downloadBlob(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),'application/json','nemo-sync');});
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
  renderMessage(t('exported'), 'system');
});
function importProblemText(problem) {
  if (problem.code === 'not-export') return t('importProblemNotExport');
  if (problem.code === 'bad-version') return t('importProblemVersion');
  if (problem.code === 'bad-section') return t('importProblemSection', { section: problem.section });
  return t('importProblemInvalid');
}
$('importInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch (_) {
    renderMessage(t('importInvalidJson'), 'system');
    return;
  }
  const problem = Library.validateExport(data);
  if (problem) {
    renderMessage(t('importFailed', { problem: importProblemText(problem) }), 'system');
    return;
  }
  const incomingChats = (data.chats || [])
    .filter((c) => c && typeof c.id === 'string' && Array.isArray(c.messages))
    .map((c) => Chats.normalizeChat(c)); // pinned flag preserved
  const chatsMerge = Library.mergeRecords(chatState.chats, incomingChats);
  chatState.chats = chatsMerge.list;
  const memMerge = Library.mergeRecords(memories, data.memories || []);
  memories = memMerge.list;
  const promptMerge = Library.mergeRecords(promptLibrary, data.prompts || []);
  promptLibrary = promptMerge.list;
  const s = loadSettings();
  if (data.settings) {
    if (data.settings.mode) s.mode = data.settings.mode;
    s.searchEnabled = true; // v0.6.2: always on, imported OFF ignored
    if (data.settings.micLanguage !== undefined) s.micLanguage = Voice.normalizeLanguage(data.settings.micLanguage);
    if (data.settings.micEngine !== undefined) s.micEngine = Voice.normalizeMicEngine(data.settings.micEngine);
    if (data.settings.micQuality !== undefined) s.micQuality = Voice.normalizeMicQuality(data.settings.micQuality);
    if (data.settings.openBehavior !== undefined) s.openBehavior = Chats.normalizeOpenBehavior(data.settings.openBehavior);
    if (data.settings.appLanguage !== undefined) s.appLanguage = I18n.normalizeAppLanguage(data.settings.appLanguage);
    for (const b of data.settings.brains || []) {
      if (b.baseUrl && !s.brains.some((x) => x.baseUrl === b.baseUrl && x.model === b.model)) {
        s.brains.push({ name:String(b.name||'').slice(0,80), kind:b.kind==='local'?'local':'cloud', baseUrl:/^https?:\/\//i.test(String(b.baseUrl||''))?String(b.baseUrl).replace(/(https?:\/\/)[^/@\s]+@/gi,'$1'):'', model:String(b.model||'').slice(0,160), apiKey:'' }); // whitelist: keys/secrets never imported
      }
    }
    saveSettings(s);
    syncModeSelect(); syncMicSettings(); applyAppLanguage(s.appLanguage);
  }
  if(data.databases&&typeof data.databases==='object'&&!Array.isArray(data.databases)){let cur={};try{cur=JSON.parse(localStorage.getItem('nemo_databases')||'{}')}catch(_){}localStorage.setItem('nemo_databases',JSON.stringify(Library.stripSecrets({...data.databases,...cur})));}
  if(data.ledger&&Array.isArray(data.ledger.entries)){let cur={entries:[],nextId:1};try{cur=JSON.parse(localStorage.getItem('nemo_ledger')||'{"entries":[],"nextId":1}')}catch(_){}const ids=new Set((cur.entries||[]).map(e=>e.id));for(const e of data.ledger.entries)if(e&&!ids.has(e.id))cur.entries.push(Library.stripSecrets(e));cur.nextId=Math.max(cur.nextId||1,data.ledger.nextId||1);localStorage.setItem('nemo_ledger',JSON.stringify(cur));}
  if(Array.isArray(data.tasks)){const m=Library.mergeRecords(loadTasks(),data.tasks);saveTasks(m.list);renderTasks();} if(Array.isArray(data.reminders)){const m=Library.mergeRecords(loadReminders(),data.reminders);saveReminders(m.list);renderReminders();} persistChats(); persistLibrary(); renderActiveChat();
  renderMessage(t('importDone', { chats: chatsMerge.added + chatsMerge.updated, memories: memMerge.added + memMerge.updated, prompts: promptMerge.added + promptMerge.updated }), 'system');
});
/* ---- App UI language (v0.4.8) ----
   Setting «لغة البرنامج / App language»: Arabic RTL, the other ten
   languages LTR. Flipping document dir mirrors the whole layout
   (logical CSS properties + flex): mic button, composer order,
   drawer side, header controls, message alignment. Applies
   immediately; chat content/titles and reply language untouched. */
function buildAppLanguageOptions() {
  const select = $('appLanguage');
  select.innerHTML = '';
  for (const code of I18n.APP_LANGUAGES) {
    const option = document.createElement('option');
    option.value = code;
    option.textContent = I18n.LANGUAGE_NAMES[code];
    select.appendChild(option);
  }
  select.value = appLang;
}
function applyAppLanguage(lang) {
  appLang = I18n.normalizeAppLanguage(lang);
  document.documentElement.lang = appLang;
  document.documentElement.dir = I18n.dirFor(appLang);
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => {
    el.innerHTML = t(el.dataset.i18nHtml);
  });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    el.title = t(el.dataset.i18nTitle);
  });
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nAria));
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  document.querySelectorAll('[data-i18n-alt]').forEach((el) => {
    el.alt = t(el.dataset.i18nAlt);
  });
  inputEl.dir = 'auto'; // composer follows what the user types/says
  buildAppLanguageOptions();
  syncNetStatus();
  syncMicButton(); // mic + pause/cancel titles in the new language
  syncMicSettings(); // mic-language option labels (auto/Arabic)
  renderLibrary();
  renderChatsList();
  renderAgentChips();
  if (!$('settings').classList.contains('hidden')) renderBrains();
  /* Welcome block + saved source chips re-render in the new
     language; never while a reply is streaming into its bubble. */
  if (!sending) renderActiveChat();
}
buildAppLanguageOptions();
applyAppLanguage(loadSettings().appLanguage);
/* Warm the live-draft Whisper model in the background at launch
   (main only loads it if already downloaded — no surprise download),
   so the first recording drafts immediately (v0.4.9). */
warmMicModels();

renderLibrary();

/* Open on a fresh New Chat (default) or the last conversation, per Settings */
renderActiveChat();
inputEl.focus();

/* Paperclip type menu (v0.7.3): choose file/image/video/audio,
   then the picker opens filtered to that type. Esc/outside closes. */
(function initAttachMenu() {
  const btn = $('attachBtn'); const menu = $('attachMenu'); const input = $('imageInput');
  if (!btn || !menu || !input) return;
  const ACCEPT = { file: '*/*', image: 'image/*', video: 'video/*', audio: 'audio/*' };
  function setOpen(open) {
    menu.classList.toggle('hidden', !open);
    btn.setAttribute('aria-expanded', String(open));
    if (open) { const first = menu.querySelector('button'); if (first) first.focus(); }
  }
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(menu.classList.contains('hidden'));
  });
  menu.querySelectorAll('[data-attach-type]').forEach((item) => {
    item.addEventListener('click', () => {
      input.accept = ACCEPT[item.dataset.attachType] || '*/*';
      setOpen(false);
      input.click();
    });
  });
  document.addEventListener('click', (e) => {
    if (!menu.classList.contains('hidden') && !menu.contains(e.target)) setOpen(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.classList.contains('hidden')) {
      setOpen(false); btn.focus();
    }
  });
})();

/* Right-click context menu (Ahmed live: no options on right-click;
   v0.6.1: Paste appeared but did nothing — API-key field is
   type=password and navigator.clipboard.readText() is blocked in
   Electron. Now: clipboard via main process, Paste shown ONLY when
   the clipboard actually has content, insert at cursor in composer
   AND every settings input). */
(function initContextMenu() {
  const Clip = window.NemoClipboard;
  let menu = null;
  let menuToken = 0;
  function close() { if (menu) { menu.remove(); menu = null; } }
  document.addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  async function readClip() {
    if (window.desktop && window.desktop.readClipboard) {
      try { return await window.desktop.readClipboard(); } catch (_) {}
    }
    try {
      const text = await navigator.clipboard.readText();
      return { text, hasText: !!text, hasImage: false, imageDataUrl: null };
    } catch (_) { return { text: '', hasText: false, hasImage: false, imageDataUrl: null }; }
  }

  function insertText(editable, text, selStart, selEnd) {
    editable.focus();
    if (editable.isContentEditable) {
      if (!document.execCommand('insertText', false, text)) {
        document.execCommand('paste');
      }
    } else {
      /* execCommand keeps native undo (Ctrl+Z) alive; setRangeText
         fallback inserts at the saved cursor either way. */
      try { editable.setSelectionRange(selStart, selEnd); } catch (_) {}
      let done = false;
      try { done = document.execCommand('insertText', false, text); } catch (_) {}
      if (!done) {
        const r = Clip.insertIntoValue(editable.value, selStart, selEnd, text);
        editable.value = r.value;
        try { editable.setSelectionRange(r.caret, r.caret); } catch (_) {}
      }
    }
    editable.dispatchEvent(new Event('input', { bubbles: true }));
  }

  document.addEventListener('contextmenu', async (e) => {
    e.preventDefault(); close();
    const token = ++menuToken;
    const target = e.target;
    const editable = target.closest ? target.closest(Clip.EDITABLE_SELECTOR) : null;
    const isComposer = editable === inputEl;
    const img = target.closest ? target.closest('img') : null;
    const vid = target.closest ? target.closest('video') : null;
    const selection = String(window.getSelection ? window.getSelection() : '');
    const bubble = target.closest ? target.closest('.msg') : null;
    /* Save cursor/selection BEFORE the async clipboard check and
       before menu clicks steal focus. */
    const selStart = editable && !editable.isContentEditable ? editable.selectionStart : null;
    const selEnd = editable && !editable.isContentEditable ? editable.selectionEnd : null;
    const hasSel = editable && !editable.isContentEditable
      ? selStart !== selEnd : !!selection;
    const clip = await readClip();
    if (token !== menuToken) return; // a newer right-click won
    const items = [];
    const add = (label, fn, enabled = true) => items.push({ label, fn, enabled });
    add(t('ctxCopy'), async () => {
      const text = selection || (editable && !editable.isContentEditable
        ? editable.value.slice(selStart, selEnd) : '')
        || (bubble ? bubble.innerText.trim() : '');
      if (text && await copyPlainText(text)) showToast(rt('copiedToast'));
    }, !!(selection || bubble || hasSel));
    if (editable) {
      add(t('ctxCut'), async () => {
        if (editable.isContentEditable) {
          editable.focus(); document.execCommand('cut');
          editable.dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }
        const text = editable.value.slice(selStart, selEnd);
        if (text && await copyPlainText(text)) {
          editable.focus();
          try { editable.setSelectionRange(selStart, selEnd); } catch (_) {}
          if (!document.execCommand('delete')) {
            const r = Clip.insertIntoValue(editable.value, selStart, selEnd, '');
            editable.value = r.value;
            try { editable.setSelectionRange(r.caret, r.caret); } catch (_) {}
          }
          editable.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }, hasSel);
      /* Paste ONLY when clipboard really has content (Ahmed). */
      if (Clip.shouldShowPaste({ editable: true, isComposer,
          hasText: clip.hasText, hasImage: clip.hasImage })) {
        add(t('ctxPaste'), async () => {
          const fresh = await readClip(); // clipboard may have changed
          if (fresh.hasText) { insertText(editable, fresh.text, selStart, selEnd); return; }
          if (fresh.hasImage && isComposer && fresh.imageDataUrl) {
            const blob = await (await fetch(fresh.imageDataUrl)).blob();
            attachMediaFiles([new File([blob], 'pasted.png', { type: blob.type || 'image/png' })]);
            inputEl.focus();
          }
        });
      }
    }
    add(t('ctxSelectAll'), () => {
      if (editable) { editable.focus(); if (editable.select) editable.select();
        else document.execCommand('selectAll'); }
      else if (bubble) {
        const range = document.createRange(); range.selectNodeContents(bubble);
        const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
      }
    }, !!(editable || bubble));
    add(t('ctxShare'), async () => {
      const text = selection || (bubble ? bubble.innerText.trim() : '');
      if (navigator.share) { try { await navigator.share({ text }); return; } catch (_) {} }
      if (text && await copyPlainText(text)) showToast(rt('copiedToast'));
    }, !!(selection || bubble));
    if (img || vid) {
      add(t('ctxSaveMedia'), async () => {
        const src = (img || vid).currentSrc || (img || vid).src;
        try {
          const blob = await (await fetch(src)).blob();
          downloadBlob(blob, blob.type, img ? 'nemo-image' : 'nemo-video');
        } catch (_) { window.open(src, '_blank', 'noopener'); }
      });
    }
    if (img) {
      add(t('ctxCopyImage'), async () => {
        try {
          const blob = await (await fetch(img.currentSrc || img.src)).blob();
          const png = blob.type === 'image/png' ? blob : await (async () => {
            const bmp = await createImageBitmap(blob);
            const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
            c.getContext('2d').drawImage(bmp, 0, 0);
            return new Promise((r) => c.toBlob(r, 'image/png'));
          })();
          if (window.desktop && window.desktop.writeClipboardImage) {
            const dataUrl = await new Promise((r) => {
              const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(png);
            });
            if (await window.desktop.writeClipboardImage(dataUrl)) {
              showToast(rt('copiedToast')); return;
            }
          }
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
          showToast(rt('copiedToast'));
        } catch (_) {}
      });
    }
    menu = document.createElement('div');
    menu.className = 'ctx-menu'; menu.setAttribute('role', 'menu');
    for (const item of items) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ctx-item'; b.textContent = item.label;
      b.disabled = !item.enabled;
      /* mousedown preventDefault keeps the editable's selection/caret */
      b.addEventListener('mousedown', (ev) => ev.preventDefault());
      b.addEventListener('click', async (ev) => { ev.stopPropagation(); close(); await item.fn(); });
      menu.appendChild(b);
    }
    document.body.appendChild(menu);
    const mw = menu.offsetWidth, mh = menu.offsetHeight;
    menu.style.left = Math.max(4, Math.min(e.clientX, window.innerWidth - mw - 4)) + 'px';
    menu.style.top = Math.max(4, Math.min(e.clientY, window.innerHeight - mh - 4)) + 'px';
  });
})();


/* ================= v1.1.0 connectors / memory / plan UI ================= */
function loadProjectContexts() {
  try { return JSON.parse(localStorage.getItem('nemo_project_contexts') || '{}'); } catch (_) { return {}; }
}
function saveProjectContexts(store) {
  try { localStorage.setItem('nemo_project_contexts', JSON.stringify(store)); } catch (_) {}
}
function loadConnectorPerms() {
  try { return Object.assign(Connectors.defaultPermissions(), JSON.parse(localStorage.getItem('nemo_connector_perms') || '{}')); }
  catch (_) { return Connectors.defaultPermissions(); }
}
function saveConnectorPerms(perms) {
  try { localStorage.setItem('nemo_connector_perms', JSON.stringify(perms)); } catch (_) {}
}
function loadConnectorImports() {
  try { return JSON.parse(localStorage.getItem('nemo_connector_imports') || '{}'); } catch (_) { return {}; }
}
function saveConnectorImport(kind, summary) {
  const all = loadConnectorImports();
  all[kind] = { summary, at: Date.now() };
  try { localStorage.setItem('nemo_connector_imports', JSON.stringify(all)); } catch (_) {}
}
function v110() { return Connectors.UI_TEXT[appLang === 'ar' ? 'ar' : 'en']; }
function renderConnectors() {
  const L = v110();
  const set = (id, text) => { const el = $(id); if (el) el.textContent = text; };
  set('connectorsTabLabel', L.tab); set('connectorsTitle', L.title);
  set('connectorsHint', L.hint); set('connectorImportLabel', L.importLabel);
  set('rssUrlLabel', L.rss); set('rssFetchBtn', L.fetch);
  set('memoryV2Title', L.memTitle); set('memoryV2Hint', L.memHint);
  set('dedupeMemoriesBtn', L.dedupe); set('memoryExportBtn', L.memExport);
  set('projectNameLabel', L.project); set('projectNoteLabel', L.note);
  set('projectSaveBtn', L.save);
  const list = $('connectorsList'); if (!list) return;
  const perms = loadConnectorPerms();
  list.innerHTML = '';
  for (const c of Connectors.CATALOG) {
    const row = document.createElement('div');
    row.className = 'connector-row' + (perms[c.id] ? ' on' : '') + (c.needsAccount ? ' needs-account' : '');
    const label = document.createElement('span');
    label.textContent = appLang === 'ar' ? c.ar : c.en;
    const state = document.createElement('span');
    state.className = 'connector-state';
    state.textContent = c.needsAccount ? L.needs : (perms[c.id] ? L.on : L.off);
    const toggle = document.createElement('button');
    toggle.type = 'button'; toggle.className = 'connector-toggle';
    toggle.setAttribute('role', 'switch');
    toggle.setAttribute('aria-checked', String(!!perms[c.id]));
    toggle.setAttribute('aria-label', label.textContent);
    toggle.disabled = c.needsAccount;
    toggle.addEventListener('click', () => {
      const res = Connectors.setPermission(loadConnectorPerms(), c.id, !loadConnectorPerms()[c.id]);
      if (res.ok) { saveConnectorPerms(res.permissions); renderConnectors(); }
    });
    row.append(label, state, toggle);
    list.appendChild(row);
  }
  renderProjects();
}
function renderProjects() {
  const box = $('projectsList'); if (!box) return;
  const store = loadProjectContexts();
  box.innerHTML = '';
  for (const [project, notes] of Object.entries(store)) {
    const item = document.createElement('div');
    item.className = 'library-item';
    const span = document.createElement('span');
    span.className = 'library-item-text'; span.dir = 'auto';
    span.textContent = project + ': ' + notes.join(' | ');
    item.appendChild(span); box.appendChild(item);
  }
}
function connectorStatus(text, ok) {
  const el = $('connectorStatus'); if (!el) return;
  el.textContent = text;
  el.classList.toggle('connector-status-ok', !!ok && !!text);
  if (text) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
async function handleConnectorFile(file) {
  const L = v110();
  const name = (file && file.name || '').toLowerCase();
  const kind = name.endsWith('.ics') ? 'calendar-ics'
    : name.endsWith('.eml') ? 'email-eml'
    : /\.(xml|rss|atom)$/.test(name) ? 'rss' : null;
  if (!kind) { connectorStatus(L.badFile); return; }
  if (!Connectors.canUse(loadConnectorPerms(), kind)) { connectorStatus(L.denied); return; }
  try {
    const text = await file.text();
    const data = kind === 'calendar-ics' ? Connectors.parseICS(text)
      : kind === 'email-eml' ? Connectors.parseEML(text) : Connectors.parseFeed(text);
    const summary = Connectors.summarizeImport(kind, data, appLang === 'ar' ? 'ar' : 'en');
    saveConnectorImport(kind, summary);
    connectorStatus('✓ ' + file.name + '\n' + summary, true);
  } catch (e) { connectorStatus(TaskEngine.failureReason(e, appLang)); }
}
const connectorInput = $('connectorImportInput');
if (connectorInput) connectorInput.addEventListener('change', (e) => {
  if (e.target.files[0]) handleConnectorFile(e.target.files[0]);
  e.target.value = '';
});
const rssBtn = $('rssFetchBtn');
if (rssBtn) rssBtn.addEventListener('click', async () => {
  const L = v110();
  if (!Connectors.canUse(loadConnectorPerms(), 'rss')) { connectorStatus(L.denied); return; }
  const url = ($('rssUrl').value || '').trim();
  if (!/^https:\/\//i.test(url)) { connectorStatus(L.badFile); return; }
  connectorStatus(L.fetching);
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const feed = Connectors.parseFeed(await res.text());
    const summary = Connectors.summarizeImport('rss', feed, appLang === 'ar' ? 'ar' : 'en');
    saveConnectorImport('rss', summary);
    connectorStatus('✓ ' + url + '\n' + summary, true);
  } catch (e) { connectorStatus(TaskEngine.failureReason(e, appLang)); }
});
const dedupeBtn = $('dedupeMemoriesBtn');
if (dedupeBtn) dedupeBtn.addEventListener('click', () => {
  const { kept, removed } = MemoryV2.dedupeMemories(memories);
  memories = kept; persistLibrary();
  connectorStatus(Connectors.dedupeStatus(removed.length, kept.length, appLang));
});
const memExportBtn = $('memoryExportBtn');
if (memExportBtn) memExportBtn.addEventListener('click', () => {
  const bundle = MemoryV2.exportBundle(
    { memories, projects: loadProjectContexts(), prompts: promptLibrary },
    MemoryV2.deviceId(localStorage));
  downloadBlob(new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' }),
    'application/json', 'nemo-memory');
});
const projectSaveBtn = $('projectSaveBtn');
if (projectSaveBtn) projectSaveBtn.addEventListener('click', () => {
  const name = ($('projectName').value || '').trim();
  const note = ($('projectNote').value || '').trim();
  if (!name || !note) return;
  saveProjectContexts(MemoryV2.setProjectContext(loadProjectContexts(), name, note));
  $('projectNote').value = '';
  renderProjects();
});
function renderPlanCard(run, lang) {
  const card = document.createElement('div');
  card.className = 'plan-card';
  card.dir = lang === 'ar' ? 'rtl' : 'ltr';
  const title = document.createElement('p');
  title.className = 'plan-card-title';
  title.textContent = Connectors.UI_TEXT[lang === 'ar' ? 'ar' : 'en'].plan;
  card.dataset.lang = lang === 'ar' ? 'ar' : 'en';
  const status = document.createElement('p');
  status.className = 'plan-status';
  card.append(title, status);
  const steps = document.createElement('div');
  steps.className = 'plan-steps';
  card.appendChild(steps);
  messagesEl.appendChild(card);
  updatePlanCard(card, run);
  smoothScrollToBottom();
  return card;
}
function updatePlanCard(card, run) {
  if (!card || !run) return;
  const L = Connectors.UI_TEXT[card.dataset.lang === 'ar' ? 'ar' : 'en'];
  const status = card.querySelector('.plan-status');
  if (status) {
    status.textContent = run.status === 'verified-done' ? L.planDone
      : run.status === 'failed' ? L.planFailed
      : run.status === 'open' ? L.planOpen : L.planRunning;
    status.className = 'plan-status plan-status-' + run.status;
  }
  card.classList.toggle('plan-failed', run.status === 'failed');
  const box = card.querySelector('.plan-steps');
  if (!box) return;
  box.innerHTML = '';
  run.plan.steps.forEach((step, i) => {
    const row = document.createElement('div');
    row.className = 'plan-step ' + step.status;
    const mark = document.createElement('span');
    mark.className = 'plan-mark';
    mark.textContent = step.status === 'done' ? '✓' : step.status === 'failed' ? '!' : String(i + 1);
    const label = document.createElement('span');
    label.textContent = step.title + (step.note && step.status === 'failed' ? ' — ' + step.note : '');
    row.append(mark, label);
    box.appendChild(row);
  });
}
renderConnectors();

/* OAuth connector framework (v1.1.1): prepares a real PKCE flow
   with the user's own Client ID. Honest: no access until the user
   creates the OAuth app and approves in the browser. */
(function initOAuth() {
  const btn = $('oauthStartBtn'); if (!btn || !window.NemoOAuth) return;
  const saved = JSON.parse(localStorage.getItem('nemo_oauth_clients') || '{}');
  const providerSel = $('oauthProvider'); const clientInput = $('oauthClientId');
  const status = $('oauthStatus');
  function syncSaved() { clientInput.value = saved[providerSel.value] || ''; }
  providerSel.addEventListener('change', syncSaved); syncSaved();
  btn.addEventListener('click', async () => {
    const provider = providerSel.value;
    const clientId = clientInput.value.trim();
    const lang = appLang === 'ar' ? 'ar' : 'en';
    if (!clientId) {
      status.textContent = window.NemoOAuth.PROVIDERS[provider].setup[lang];
      return;
    }
    saved[provider] = clientId;
    localStorage.setItem('nemo_oauth_clients', JSON.stringify(saved));
    const verifier = window.NemoOAuth.randomVerifier();
    const state = window.NemoOAuth.randomVerifier().slice(0, 24);
    sessionStorage.setItem('nemo_oauth_verifier_' + provider, verifier);
    sessionStorage.setItem('nemo_oauth_state_' + provider, state);
    const challenge = await window.NemoOAuth.pkceChallenge(verifier);
    const built = window.NemoOAuth.buildAuthUrl(provider, { clientId, challenge, state });
    if (!built.ok) { status.textContent = built.code; return; }
    status.textContent = window.NemoOAuth.UI_TEXT[lang].opened;
    if (window.desktop && window.desktop.oauthConnect) {
      const result = await window.desktop.oauthConnect({
        provider, clientId,
        clientSecret: ($('oauthClientSecret') || {}).value || '',
        authUrl: built.url,
        tokenUrl: window.NemoOAuth.PROVIDERS[provider].tokenUrl,
        verifier, state,
      });
      status.textContent = result && result.ok
        ? window.NemoOAuth.UI_TEXT[lang].connected
        : ((result && result.code) || 'oauth-failed');
    } else window.open(built.url, '_blank');
  });
})();

/* First-run onboarding (v1.1.1, Ahmed idea): optional, skippable,
   never blocks; saved to local memory, editable in Settings. */
(function initOnboarding() {
  const OB = window.NemoOnboarding;
  if (!OB || !OB.shouldShow(localStorage)) return;
  const lang = appLang === 'ar' ? 'ar' : 'en';
  const L = OB.TEXT[lang];
  const backdrop = document.createElement('div');
  backdrop.className = 'onboard-backdrop';
  backdrop.id = 'onboarding';
  const card = document.createElement('div');
  card.className = 'onboard-card';
  card.dir = lang === 'ar' ? 'rtl' : 'ltr';
  card.innerHTML = '<h2></h2><p class="hint"></p>'
    + '<label class="ob-name-label"></label><input id="obName" type="text" autocomplete="name" />'
    + '<label class="ob-lang-label"></label><select id="obLanguage"></select>'
    + '<label class="ob-int-label"></label><textarea id="obInterests"></textarea>'
    + '<div class="onboard-section"><h3 class="ob-brains-title"></h3><p class="hint ob-brains-hint"></p>'
    + '<button type="button" class="secondary-btn" id="obBrainsBtn"></button></div>'
    + '<div class="onboard-section"><h3 class="ob-mic-title"></h3><p class="hint ob-mic-hint"></p>'
    + '<button type="button" class="secondary-btn" id="obMicBtn"></button> <span class="hint" id="obMicStatus"></span></div>'
    + '<p class="hint ob-privacy" style="margin-top:12px"></p>'
    + '<div class="onboard-row"><button type="button" class="onboard-skip" id="obSkip"></button>'
    + '<button type="button" class="onboard-save" id="obSave"></button></div>';
  card.querySelector('h2').textContent = L.title;
  card.querySelector('.hint').textContent = L.intro;
  card.querySelector('.ob-name-label').textContent = L.name;
  card.querySelector('#obName').placeholder = L.namePh;
  card.querySelector('.ob-lang-label').textContent = L.language;
  card.querySelector('.ob-int-label').textContent = L.interests;
  card.querySelector('#obInterests').placeholder = L.interestsPh;
  card.querySelector('.ob-brains-title').textContent = L.brains;
  card.querySelector('.ob-brains-hint').textContent = L.brainsHint;
  card.querySelector('#obBrainsBtn').textContent = L.brainsBtn;
  card.querySelector('.ob-mic-title').textContent = L.mic;
  card.querySelector('.ob-mic-hint').textContent = L.micHint;
  card.querySelector('#obMicBtn').textContent = L.micBtn;
  card.querySelector('.ob-privacy').textContent = L.privacy;
  card.querySelector('#obSkip').textContent = L.skip;
  card.querySelector('#obSave').textContent = L.save;
  const langSel = card.querySelector('#obLanguage');
  for (const code of I18n.APP_LANGUAGES) {
    const option = document.createElement('option');
    option.value = code; option.textContent = I18n.LANGUAGE_NAMES[code];
    langSel.appendChild(option);
  }
  langSel.value = appLang;
  backdrop.appendChild(card);
  document.body.appendChild(backdrop);
  if (window.NemoCustomSelect) window.NemoCustomSelect.enhanceAll(card);
  const close = () => { OB.markDone(localStorage); backdrop.remove(); inputEl.focus(); };
  card.querySelector('#obSkip').addEventListener('click', close);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  card.querySelector('#obBrainsBtn').addEventListener('click', () => {
    close();
    if ($('settings').classList.contains('hidden')) toggleSettingsPanel();
    showSettingsSection('brains');
  });
  card.querySelector('#obMicBtn').addEventListener('click', async () => {
    const status = card.querySelector('#obMicStatus');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      status.textContent = L.micOk;
    } catch (_) { status.textContent = L.micNo; }
  });
  card.querySelector('#obSave').addEventListener('click', () => {
    const texts = OB.memoryTexts(lang, {
      name: card.querySelector('#obName').value,
      interests: card.querySelector('#obInterests').value,
    });
    for (const text of texts) Library.addMemory(memories, text);
    if (texts.length) persistLibrary();
    const chosen = I18n.normalizeAppLanguage(langSel.value);
    if (chosen !== appLang) {
      const s = loadSettings(); s.appLanguage = chosen; saveSettings(s);
      applyAppLanguage(chosen);
    }
    close();
  });
  card.querySelector('#obName').focus();
})();

/* Optional self-host sync client (v1.1.1): talks to Ahmed's own
   server/ only when he configures it. Key-free bundles only. */
(function initSyncClient() {
  const status = $('syncServerStatus'); if (!status) return;
  const base = () => String($('syncServerUrl').value || '').replace(/\/$/, '');
  const call = async (pathName, opts = {}) => {
    const res = await fetch(base() + pathName, {
      ...opts, signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) throw new Error(data.code || ('HTTP ' + res.status));
    return data;
  };
  const auth = async (pathName) => {
    try {
      const data = await call(pathName, { method: 'POST', body: JSON.stringify({
        username: $('syncUsername').value.trim(), password: $('syncPassword').value }) });
      sessionStorage.setItem('nemo_sync_token', data.token);
      status.textContent = 'OK: ' + data.username;
    } catch (e) { status.textContent = String(e.message || e); }
  };
  $('syncRegisterBtn').addEventListener('click', () => auth('/register'));
  $('syncLoginBtn').addEventListener('click', () => auth('/login'));
  $('syncUploadBtn').addEventListener('click', async () => {
    try {
      const data = await call('/sync', { method: 'PUT',
        headers: { Authorization: 'Bearer ' + sessionStorage.getItem('nemo_sync_token') },
        body: JSON.stringify({ bundle: buildSyncBundle() }) });
      status.textContent = 'Uploaded ' + data.bytes + ' bytes';
    } catch (e) { status.textContent = String(e.message || e); }
  });
  $('syncDownloadBtn').addEventListener('click', async () => {
    try {
      const data = await call('/sync', {
        headers: { Authorization: 'Bearer ' + sessionStorage.getItem('nemo_sync_token') } });
      downloadBlob(new Blob([JSON.stringify(data.bundle, null, 2)],
        { type: 'application/json' }), 'application/json', 'nemo-sync-download');
      status.textContent = 'Downloaded sync bundle';
    } catch (e) { status.textContent = String(e.message || e); }
  });
})();
