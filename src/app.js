'use strict';

/* Nemo AI v0.3.0 — hybrid: cloud brain, local hands.
   The cloud brain is any OpenAI-compatible chat API. Each user adds
   their own API key in Settings; no key is ever shipped in the code. */

const $ = (id) => document.getElementById(id);
const messagesEl = $('messages');
const inputEl = $('input');
const sendBtn = $('sendBtn');

const { PRESETS, selectBrains, askWithFallback } = window.NemoBrains;

const AGENTS = [
  { id: 'device', name: 'Agent الجهاز', persona: 'You are a device diagnostics specialist. Explain system status clearly and suggest fixes.',
    keywords: ['حالة الجهاز', 'الجهاز', 'رام', 'ram', 'cpu', 'معالج', 'بطارية', 'battery', 'disk', 'ديسك', 'مساحة', 'device', 'system status', 'ordinateur', 'ordenador', 'gerät'] },
  { id: 'code', name: 'Agent الكود', persona: 'You are an expert programming assistant. Give clean, working code with brief explanations.',
    keywords: ['كود', 'code', 'javascript', 'python', 'برمجة', 'function', 'bug', 'خطأ في الكود', 'html', 'css', 'código', 'programmieren'] },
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
const spawnedAgents = new Set();
const history = [];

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
    s = { brains, mode: 'auto' };
    saveSettings(s);
  }
  if (!s.mode) s.mode = 'auto';
  return s;
}
function saveSettings(s) { localStorage.setItem('paa_settings', JSON.stringify(s)); }

function addMessage(text, kind = 'assistant', imageDataUrl = null) {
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
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return div;
}

function spawnAgentChip(agent) {
  const chips = $('agentChips');
  chips.querySelectorAll('.chip-active').forEach((c) => c.classList.remove('chip-active'));
  let chip = chips.querySelector(`[data-agent="${agent.id}"]`);
  if (!chip) {
    chip = document.createElement('span');
    chip.className = 'chip';
    chip.dataset.agent = agent.id;
    chip.textContent = agent.name;
    chips.appendChild(chip);
  }
  chip.classList.add('chip-active');
}

function routeAgent(text) {
  const lower = text.toLowerCase();
  for (const agent of AGENTS) {
    if (agent.keywords.some((k) => lower.includes(k))) return agent;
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

async function askBrain(agent, userText, imageDataUrl) {
  const s = loadSettings();
  const system =
    `${agent.persona} You are Nemo AI, a personal assistant living on the user's laptop. ` +
    'Always reply in the same language the user wrote in (Arabic, English, French, Spanish, German, or any other). ' +
    'Answer like a scientific encyclopedia: structured, precise, with examples where useful. ' +
    'If a fact may be outdated or uncertain, say so instead of guessing.';
  const result = await askWithFallback({
    brains: s.brains, mode: s.mode, online: navigator.onLine,
    fetchFn: (url, opts) => fetch(url, opts),
    buildBody: (brain) => {
      // Images go only to cloud (vision) brains; local text models get text only.
      const content = imageDataUrl && brain.kind !== 'local'
        ? [{ type: 'text', text: userText || 'Describe this image.' },
           { type: 'image_url', image_url: { url: imageDataUrl } }]
        : (userText || 'Describe this image.');
      return { model: brain.model, messages: [
        { role: 'system', content: system }, ...history.slice(-10), { role: 'user', content }] };
    },
  });
  if (result.fallbackUsed) {
    const kindLabel = result.brain.kind === 'local' ? 'محلي (Offline)' : 'سحابي';
    addMessage(`رد عليك عقل ${kindLabel}: ${result.brain.name}`, 'system');
    if (imageDataUrl && result.brain.kind === 'local') {
      addMessage('ملحوظة: الصورة ما اتبعتتش للعقل المحلي لأنه نصي؛ فهم الصور محتاج عقل سحابي Vision.', 'system');
    }
  }
  return result.text;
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
  if (!text && !attachedImage) return;
  const image = attachedImage;
  clearImage();
  const hint = $('emptyHint');
  if (hint) hint.remove();

  addMessage(text, 'user', image);
  inputEl.value = '';
  autoGrow();
  sendBtn.disabled = true;

  const agent = routeAgent(text);
  spawnAgentChip(agent);
  if (!spawnedAgents.has(agent.id)) {
    spawnedAgents.add(agent.id);
    addMessage(`المدير أنشأ ${agent.name}`, 'system');
  }
  const typing = addMessage('بيفكر', 'assistant');
  typing.classList.add('typing');

  try {
    let reply;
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
        reply = await askBrain(agent, text, image);
      }
    }
    typing.remove();
    addMessage(reply, 'assistant');
    history.push({ role: 'user', content: text });
    history.push({ role: 'assistant', content: reply });
  } catch (err) {
    typing.remove();
    addMessage(`كل العقول المضبوطة فشلت:\n${err.message}\nاتأكد من المفاتيح وأسماء النماذج في الإعدادات، ولو بتستخدم Ollama اتأكد إنه شغال.`, 'assistant');
  } finally {
    sendBtn.disabled = false;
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
document.querySelectorAll('.quick-actions button').forEach((btn) => {
  btn.addEventListener('click', () => handleSend(btn.dataset.prompt));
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

/* Microphone (Web Speech API where available) */
const micBtn = $('micBtn');
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRecognition) {
  const recognition = new SpeechRecognition();
  recognition.lang = navigator.language || 'ar-EG';
  recognition.interimResults = false;
  let listening = false;
  recognition.onresult = (e) => {
    const transcript = e.results[0][0].transcript;
    inputEl.value = transcript;
    autoGrow();
    handleSend(transcript);
  };
  recognition.onend = () => { listening = false; micBtn.classList.remove('listening'); };
  recognition.onerror = () => { listening = false; micBtn.classList.remove('listening'); };
  micBtn.addEventListener('click', () => {
    if (listening) { recognition.stop(); return; }
    listening = true;
    micBtn.classList.add('listening');
    recognition.start();
  });
} else {
  micBtn.addEventListener('click', () => {
    addMessage('المايك مش مدعوم في البيئة دي. جربه في Chrome، أو في نسخة سطح المكتب بعد تفعيل خدمة تحويل الكلام لنص سحابيًا.', 'assistant');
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
$('settingsBtn').addEventListener('click', () => {
  const s = loadSettings();
  draftBrains = JSON.parse(JSON.stringify(s.brains));
  renderBrains();
  const nowHidden = $('settings').classList.toggle('hidden');
  document.body.classList.toggle('settings-open', !nowHidden);
});
$('saveSettings').addEventListener('click', () => {
  const s = loadSettings();
  s.brains = draftBrains.filter((b) => b.baseUrl || b.model || b.apiKey);
  saveSettings(s);
  syncModeSelect();
  $('settings').classList.add('hidden');
  document.body.classList.remove('settings-open');
  addMessage(`اتحفظت الإعدادات على جهازك: ${s.brains.length} عقل. اسألني أي حاجة دلوقتي.`, 'system');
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
window.addEventListener('online', () => { syncNetStatus(); addMessage('رجع الإنترنت — العقول السحابية متاحة تاني.', 'system'); });
window.addEventListener('offline', () => { syncNetStatus(); addMessage('الإنترنت قطع — هكمل بالعقل المحلي لو مضبوط.', 'system'); });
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

/* Manual window drag (orb + panel header). A plain click still works:
   movement under the threshold is a click; past it, it's a drag and the
   click is suppressed. Native image drag is disabled in CSS/HTML so the
   cursor never shows not-allowed. */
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
makeDraggable(document.querySelector('.header'), { ignore: 'button, select, input, a, label' });

/* Welcome: empty hint in index.html greets the user */
inputEl.focus();

/* Keyboard access for image upload label */
$('imageLabel').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    $('imageInput').click();
  }
});
