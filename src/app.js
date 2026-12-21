'use strict';

/* Personal AI Agent v0.1 — hybrid: cloud brain, local hands.
   The cloud brain is any OpenAI-compatible chat API. Each user adds
   their own API key in Settings; no key is ever shipped in the code. */

const $ = (id) => document.getElementById(id);
const messagesEl = $('messages');
const inputEl = $('input');
const sendBtn = $('sendBtn');

const PROVIDERS = {
  openai: 'https://api.openai.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai',
  groq: 'https://api.groq.com/openai/v1',
  openrouter: 'https://openrouter.ai/api/v1',
};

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

function loadSettings() {
  try { return JSON.parse(localStorage.getItem('paa_settings')) || {}; }
  catch (_) { return {}; }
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

async function askCloudBrain(agent, userText, imageDataUrl) {
  const s = loadSettings();
  const baseUrl = (s.baseUrl || PROVIDERS.openai).replace(/\/$/, '');
  const content = imageDataUrl
    ? [
        { type: 'text', text: userText || 'Describe this image.' },
        { type: 'image_url', image_url: { url: imageDataUrl } },
      ]
    : userText;

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${s.apiKey}`,
    },
    body: JSON.stringify({
      model: s.model,
      messages: [
        {
          role: 'system',
          content:
            `${agent.persona} You are Nemo AI, a personal assistant living on the user's laptop. ` +
            'Always reply in the same language the user wrote in (Arabic, English, French, Spanish, German, or any other). ' +
            'Answer like a scientific encyclopedia: structured, precise, with examples where useful. ' +
            'If a fact may be outdated or uncertain, say so instead of guessing.',
        },
        ...history.slice(-10),
        { role: 'user', content },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`API ${res.status}: ${body.slice(0, 200)}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content?.trim() || '(رد فاضي من النموذج)';
}

function demoReply(userText) {
  const isArabic = /[\u0600-\u06FF]/.test(userText);
  if (isArabic) {
    return 'أنا شغال دلوقتي في الوضع التجريبي من غير عقل سحابي. افتح الإعدادات وحط مفتاح API من أي مزود (OpenAI أو Gemini أو Groq أو OpenRouter) واسم النموذج، وبعدها هقدر أجاوبك عن أي حاجة وبأي لغة. حالة الجهاز شغالة فعليًا من دلوقتي، جرب تسألني عنها.';
  }
  return 'I am running in demo mode without a cloud brain. Open Settings and add an API key from any provider (OpenAI, Gemini, Groq, or OpenRouter) plus a model name, then I can answer anything in any language. Device status already works for real — try asking about it.';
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
      reply = s.apiKey && s.model ? await askCloudBrain(agent, text, image) : demoReply(text);
    }
    typing.remove();
    addMessage(reply, 'assistant');
    history.push({ role: 'user', content: text });
    history.push({ role: 'assistant', content: reply });
  } catch (err) {
    typing.remove();
    addMessage(`حصلت مشكلة في الاتصال بالعقل السحابي:\n${err.message}\nاتأكد من المفتاح واسم النموذج ورابط الـAPI في الإعدادات.`, 'assistant');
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

/* Settings */
function fillSettings() {
  const s = loadSettings();
  $('provider').value = s.provider || 'custom';
  $('baseUrl').value = s.baseUrl || '';
  $('model').value = s.model || '';
  $('apiKey').value = s.apiKey || '';
}
$('provider').addEventListener('change', (e) => {
  const url = PROVIDERS[e.target.value];
  if (url) $('baseUrl').value = url;
});
$('settingsBtn').addEventListener('click', () => {
  fillSettings();
  $('settings').classList.toggle('hidden');
});
$('saveSettings').addEventListener('click', () => {
  saveSettings({
    provider: $('provider').value,
    baseUrl: $('baseUrl').value.trim(),
    model: $('model').value.trim(),
    apiKey: $('apiKey').value.trim(),
  });
  $('settings').classList.add('hidden');
  addMessage('اتحفظت الإعدادات على جهازك. اسألني أي حاجة دلوقتي.', 'system');
});

/* Collapse to floating avatar orb */
async function setCollapsed(collapsed) {
  $('panel').classList.toggle('hidden', collapsed);
  $('orb').classList.toggle('hidden', !collapsed);
  if (window.desktop && window.desktop.toggleCollapse) {
    await window.desktop.toggleCollapse();
  }
}
$('collapseBtn').addEventListener('click', () => setCollapsed(true));
$('orb').addEventListener('click', () => setCollapsed(false));

/* Welcome: empty hint in index.html greets the user */
inputEl.focus();

/* Keyboard access for image upload label */
$('imageLabel').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    $('imageInput').click();
  }
});
