# Nemo AI — مساعدك الشخصي العائم

## Download Nemo AI v1.1.4

Download the ready app from **GitHub Releases** — no Terminal and no npm for normal users:

https://github.com/ahmedali305/AI-Agent-Test/releases

- **Windows:** download `Nemo-AI-Setup-1.1.4-x64.exe`, run it, then open **Nemo AI**.
- **macOS:** download the `.dmg`, open it, and drag Nemo AI to Applications.
- **Linux:** download the `.AppImage`, make it executable, and run it.
- **Web/mobile:** open https://ahmedali305.github.io/AI-Agent-Test/ after GitHub Pages is enabled for this repository (workflow included), install it from the browser, then import a key-free sync bundle exported from the desktop app. The PWA is a viewer/search/sync companion, not a full chat and it has no API-key entry.

### ⚠️ Windows SmartScreen warning — expected / تحذير SmartScreen على Windows — متوقع

**English:** The Windows installer is currently **unsigned** (no paid code-signing certificate yet), so Microsoft Defender SmartScreen may show **“Windows protected your PC”** when you run it. This warning is expected for now and does not by itself mean the file is harmful. To continue, **only if you downloaded the installer from this official repository's Releases page**:

1. Click **More info**.
2. Click **Run anyway**.
3. Finish the setup normally.

If you got the file from anywhere else, do not run it — download it again from the official Releases page above.

**العربية:** ملف التثبيت على Windows حاليًا **غير موقّع** (لسه مفيش شهادة توقيع كود مدفوعة)، فممكن Microsoft Defender SmartScreen يطلع رسالة **«Windows protected your PC»** لما تشغّله. التحذير ده متوقع حاليًا، ومش معناه لوحده إن الملف ضار. عشان تكمل، **بس لو نزّلت الملف من صفحة Releases الرسمية للمستودع ده**:

1. دوس **More info**.
2. دوس **Run anyway**.
3. كمّل التثبيت عادي.

لو جبت الملف من أي مكان تاني ما تشغّلهوش، ونزّله من جديد من صفحة Releases الرسمية اللي فوق.

### Private memory for every device

Yes — every download is separate. Each person's chats, explicit memories, settings, databases and API keys stay on **their own device**. There is no shared memory between people. Export/sync bundles never include API keys, tokens, passwords or credentials; sync happens only when the user explicitly exports on one device and imports on another.

### Updates

Nemo checks this repository's GitHub Releases. When a newer version exists, Settings → General shows **Download update** with progress, then **Install update**. Packaged builds use electron-updater when available; otherwise Nemo downloads the exact platform installer from this repository and opens it only after the user presses Install.

### Developers

```bash
npm install
npm test
npm start
```

Release process and legal/name/icon gates: see `RELEASE_CHECKLIST.md` and `RELEASE_NOTES_v1.1.4.md`.


## v1.1.4 — Attachments, vision and regenerate fixes

PDF, Word, Excel, PowerPoint (PPTX and legacy PPT), text, CSV, OpenDocument, RTF, EPUB, HTML and code files are extracted locally before answering; PNG/JPG/WebP and other images go only to vision-capable models, with description verification. Raw provider errors are hidden behind friendly Arabic/English notes, Markdown bold/headings/lists render correctly in Arabic, and Regenerate enforces different wording with similarity retries. See `RELEASE_NOTES_v1.1.4.md`.

## v1.1.3 — GitHub Actions CRLF hotfix (cumulative on v1.1.1)

The v1.1.1 release build failed in GitHub Actions at `npm test`
(`chats.test.js:264`) because source-string tests assumed LF line
endings while Windows checkouts use CRLF. Tests now normalize CRLF and
`.gitattributes` pins LF checkout; delete-all behavior itself was
already correct and is re-verified live. See
`RELEASE_NOTES_v1.1.4.md`.

## v1.1.1 — Frontier-gap build (cumulative on v1.0.0)

Visual defects from the v1.0.0 review (8.1/10) fixed: SVG settings
icons (no emoji tofu boxes), 3×2 settings tab grid, composer hidden
under open settings, friendly localized update errors, equal PWA
buttons. New: plan → execute → verify card for long tasks with
checkpoints, quality brain routing, self-check/retry (name/language/
false-guarantee), Arabic/English/code/info eval harness, safe-action
risk classification + approval + undo journal, memory v2 (cross-chat
ranking, dedupe, per-project context, key-free bundle), local
connectors with explicit default-off permissions (calendar `.ics`,
exported email `.eml`, RSS/Atom — **no live Gmail/WhatsApp**, those
need account authorization on a hosted service), voice state flow
with barge-in, image/video verification, honest animated-video
labeling. Nemo has no frontier model of its own and never guarantees
accuracy. Deferred ceilings are listed in `RELEASE_NOTES_v1.1.1.md`.
Update from source: copy files over the existing folder (keep
`node_modules` and `.git`), then `npm.cmd start`; no install.

## v0.9.3 — Disk cleanup solution + core relevance guard

«المساحة الفاضية قليلة (7%) عاوز حل» now gets actionable cleanup
analysis (largest folders, old temp files, Downloads review, Recycle
Bin, app caches, move suggestions), never device specs. Only old
temp files + Recycle Bin are safe candidates, deleted only after
explicit confirmation of the exact plan; personal files are
review-only. Free space is re-read after cleanup to verify what was
actually freed. Core relevance guard: every request/question gets a
directly relevant answer (code/general/informational), unrelated
replies retry once with a corrective prompt, and source chips stay
under informational replies.

## v0.9.2 — Deeper device health (battery cycles/capacities, GPU, drives SMART, top processes, network; on demand + permission only)

## v0.9.1 — Device health on demand + Egyptian curricula

Device health ONLY when Ahmed asks («عرفني حالة الجهاز / الرامات /
CPU»): permission prompt first (stored by main, revocable in
Settings → General), then a real report — CPU usage, RAM, disk,
battery charge/health, temperature where the OS exposes it
(Windows WMI, Linux sysfs, macOS pmset), honest "unavailable"
otherwise, warning thresholds. No permanent dashboard, no polling.
Egyptian + worldwide university curricula catalog + browser/search (country selector, official portals per country): kindergarten KG1–KG2,
primary 1–6 (per-grade subjects), preparatory 1–3, secondary 1–3,
and 57 university specialties in 8 groups including full medical
faculties with core subjects. Books open from official sources
(Ministry student-books library, e-library, e-learning portal,
Egyptian Knowledge Bank, Supreme Council of Universities, Ministry
of Higher Education) so updates come from the source; university
curricula honestly vary by university/faculty/program/year.

## v0.9.0 — Agent OS

GitHub Release update check, approved device control (open apps/files/folders, organize files with manifest, nothing deleted), recurring scheduled tasks while Nemo is open, relevance-ranked long memory, key-free sync bundle import/export + PWA companion in `src/pwa`, and Windows NSIS installer config/scripts (`build-installer.ps1`). Installer is unsigned until a code-signing certificate is added, so SmartScreen may warn. Real-motion free video remains unavailable: Veo with a Gemini key, otherwise honest animated fallback.

## v0.8.0 — Composer typing after deleting chats (critical fix)

Deleting old chats no longer kills typing: the native
`window.confirm` modal (which steals keyboard focus from the
frameless transparent window on Windows — mouse works, typing
dead, even in a New Chat) is replaced everywhere by an in-app
confirm modal with a safe Cancel default, Tab focus trap, and
Esc isolation. After delete / New Chat / cancel, the composer is
hard-refocused (main process refocuses the OS window too, also
after native dialogs and file-picker cancel). Current chat is
still kept when old chats are deleted. Update: copy files over
the existing folder (keep `node_modules` and `.git`), then
`npm.cmd start`; no install.

## v0.7.6 — Clear labeled reply actions

Reply actions are no longer mystery icons: every reply shows chic
icon + word pills — **نسخ / Copy**, **إعادة توليد / Regenerate**
(circular arrow), **مشاركة / Share**, and **المزيد / More** — with
localized tooltips in all 11 app languages and labels following
the reply language/direction. The three-dot More menu contains Share, Listen/Stop, Download
reply as text, Select reply text, and Delete message (with
confirmation; removes the bubble and its saved history entry). Share uses the system share
sheet when available and falls back to copying. While working, an animated
Nemo-at-a-laptop indicator with “Nemo · status” sits at top center;
when work stops its animation stops and it fades out. It is
separate from the in-flow reply bubble, so streaming/reveal text
only renders in the message list — never in the header/top pill. A new browser tab opens a Nemo start page (search + Google /
YouTube / Facebook / GitHub shortcuts), never a white
`about:blank`; words typed in the address bar search Google.
Links in chat replies and source chips open that exact link in a
browser tab; the start page is only for an empty new tab.
Update: copy files
over the existing folder (keep `node_modules` and `.git`), then
`npm.cmd start`; no install.

## v0.7.5 — Universal code runner + code review

- **Any existing language** (149-entry registry): fence-tag or content
  detection, real installed interpreter/compiler auto-detected
  (WindowsApps Python stub skipped), compile+run with stdin/timeout.
- Missing runtime is never "unsupported": approval dialog offers
  install (winget/choco/brew/apt), Docker, WSL, or online Judge0 —
  online only with explicit privacy consent (code leaves the device).
- **Code review panel**: errors detected with line:col and
  «لو عملت كذا هتبقى صح» fix suggestions (Arabic/English), Clean Code
  on request, diff of the proposed fix, apply + rerun verify loop.
- Run/Review/Clean buttons on every code block; terminal selector
  lists every language.


## v0.7.4 — Real browser + full terminal + delete-all chats
Browser tabs are real Electron `<webview>` guests (not iframes), so
YouTube/Google no longer render blank white from X-Frame-Options.
Real Chrome user-agent, back/forward/reload, address pill with lock,
bookmark star + bookmarks bar, favicons, loading state, links that
want a new window open a new Nemo tab, and a localized error page
with Retry / Open externally. The terminal is CMD/PowerShell-grade:
shell selector (PowerShell, PowerShell 7, CMD, Git Bash, WSL, Bash —
whatever is installed), persistent sessions, cwd prompt, history
arrows, Ctrl+C interrupt, Ctrl+L/clear, ANSI colors, copy/paste,
font resize; destructive commands ask approval first. Saved chats
drawer has a 🗑 delete-all button (confirm includes pinned count),
leaving a fresh new chat.

## v0.7.3 — Terminal/Preview side page
The square panel icon beside «محادثة جديدة» / New Chat opens the
Terminal + Preview as a split-screen side page: the app window widens
(chat + panel), direction-aware in RTL/LTR, auto-opens for code runs,
file previews and simulations, and closing restores the chat width.
It no longer sits in the composer beside the microphone. Inside,
Chrome-like tabs: each terminal/browser/file/simulation opens as its
own tab beside the others, with close, drag-reorder, active state and
a + menu (new terminal / new browser). The paperclip opens a
ملف/صورة/فيديو/صوت menu, then a picker filtered to that type.

مساعد AI شخصي يعيش على اللابتوب: أفاتار عائم على جنب الشاشة فوق أي برنامج، تدوس عليه وتكلمه كتابة أو بالمايك، ترفع له صور، وتسأله عن حالة جهازك، ويرد عليك بنفس لغتك — عربي، إنجليزي، فرنساوي، إسباني، ألماني، أو أي لغة.

وراه نظام Multi-Agent: مدير (Orchestrator) بينشئ Agent متخصص لكل مهمة (جهاز، كود، دراسة، بحث...)، فالعدد مش ثابت.

## v0.7.2 — Retest blockers fixed

PDF preview no longer renders blank grey: the Chromium PDF plugin is
enabled (`plugins: true`), and a canvas page rendered from the extracted
text shows first (📄 toggle in the Preview bar switches to the plugin
viewer), so the preview is never a blank grey box. Duplicate agent ids removed — math/law/accounting/engineering
now exist once, with the encyclopedia personas. Book (Gutenberg +
OpenLibrary, in parallel) and drug (FDA) lookups have ~8s
AbortController timeouts, the empty-book message is about books (not
images), «ابحث واكتب ملخص» is a summarize chat (not a book lookup),
and «دواء للصداع» is no longer parsed as a drug name. Arabic ة/ه
normalization routes «المادة الفعالة» to the Medicine agent, and a
detected school level (or country + curriculum wording) routes to the
Curriculum tutor ahead of the subject expert. Audio/video attachments
say "transcription unavailable + reason" when the Whisper model is
missing/fails instead of claiming no speech. Vision worker errors now
include the cause code and failing URL. Update: copy files +
`npm.cmd start`, no install.

## v0.7.0 — Veo status, voice reply, documents, reminders
Gemini Veo real-motion video with clear status (starting/generating/downloading) and honest fallback reason (no key/quota/permission) before the animated fallback; key only from Settings. Voice reply: 🔊 under every reply + optional auto-speak toggle, voice/speed settings, follows reply language, local speechSynthesis (cloud TTS module support). Documents: attach PDF/DOCX/XLSX/CSV/TXT, parsed offline with bundled zero-dependency parsers, summarize/Q&A in input language, download summary .md. Reminders: natural language any language («فكرني بكرة 9 اشرب ميه»), list/done/delete in Settings>Data, OS + in-app notification, .ics calendar export. Installer intentionally postponed to the end. Update: copy files + `npm.cmd start`, no install.

> **v0.4.9 — الكتابة الحية اتصلحت فعليًا + إعدادات بتبويبات + فهم صور حقيقي:** في v0.4.8 الكلام ما كانش بيظهر وانت بتتكلم. الأسباب: نموذج السمع كان بيتحمّل وبيشتغل جوه العملية الرئيسية فبيجمّد التطبيق، وأول مسودة كانت محتاجة 3 ثواني + تحميل نموذج + اكتشاف لغة + تحويل، من غير أي إشارة إن حاجة بتحصل، ولو النموذج السريع مش موجود المسودة كانت بتقف بصمت. دلوقتي: السمع شغال في **عملية منفصلة** (التطبيق ما بيجمدش، ولو النموذج وقع ما بيوقعش Nemo)، النموذج بيتحمّل في الخلفية من فتح التطبيق لو موجود على جهازك، أول مسودة بعد ~1.8 ثانية كلام، وشريط التسجيل بيقول بوضوح «بيسمع وبيكتب…» أو «بينزّل نموذج الكتابة الحية…» بنسبة حقيقية — مفيش فشل صامت. لو النموذج السريع مش موجود بس الكبير موجود بيستخدمه للمسودة، ولو الاتنين مش موجودين بينزّل السريع في الخلفية مرة واحدة. وكمان اكتشاف اللغة بقى ليه فحص ثقة: جملة عربي قصيرة اتفهمت صيني قبل كده («你看什么?»)، دلوقتي الاكتشاف الضعيف ما بيغلبش لغة البرنامج. **الإعدادات** اتعادت بشكل أوضح بكتير: شريط تبويبات فوق (🌐 لغة البرنامج، 🧠 العقول، 🎙️ المايكروفون، ⚙️ عام، 💾 البيانات) وكل قسم لوحده بأيقونة ملوّنة وعنوان كبير — مش قائمة طويلة زي قبل كده. **فهم الصور:** صورة الدكتور اللي بعتها رد عليها العقل المحلي النصي لأنه ما شافهاش أصلًا (نموذج Groq النصي رفض الصورة فبدّل بصمت). دلوقتي الصورة بتروح تلقائيًا لنموذج **Vision** بنفس مفتاح Groq (`meta-llama/llama-4-scout-17b-16e-instruct`)، أو لنموذج رؤية محلي لو مثبت عندك في Ollama (زي `moondream` أو `llava` — بيكتشفه لوحده)، ولو مفيش أي عقل Vision هيقولك صراحة تعمل إيه (`ollama pull moondream` مرة واحدة ~1.7GB) بدل ما يخمن محتوى الصورة. ولو عقل فشل وبدّل لغيره هيقولك السبب (حد استخدام/مفتاح/شبكة) بلغتك. **لو بتحدّث من v0.4.8:** انسخ الملفات وشغّل `npm.cmd start` — مفيش مكتبات جديدة.
>
> **v0.4.8 — كتابة حية وانت بتسجّل + تحكم في التسجيل + صور + تثبيت محادثات:** وانت بتتكلم بالمايك، الكلام بقى يظهر **مسودة حية** في خانة الكتابة كل كام ثانية (بأي لغة) عشان تشوفه بيكتب صح ولا غلط قبل ما توقف. **بصراحة في الآلية:** Whisper المحلي مش Streaming حقيقي، فالمسودة بتتعمل بالنموذج السريع الصغير على الصوت لحد دلوقتي كل ~3 ثواني (حسب سرعة جهازك)، ولما توقف بيستبدلها النص النهائي بجودتك المختارة أو بالمحرك السحابي — المسودة تقريبية وممكن تتغير. المسودة دايمًا محلية حتى لو النهائي سحابي، ولو النموذج السريع لسه ما اتنزّلش على جهازك المسودة مش هتشتغل لحد ما ينزّل مرة واحدة (هيقولك كده في شريط التسجيل) والنهائي شغال عادي. وفيه زرار **إيقاف مؤقت** (العداد بيقف وتقدر تكمّل) وزرار **×** لإلغاء التسجيل ورجوع خانة الكتابة زي ما كانت. الصور: ارفع من الزرار أو **اسحب صورة وسيبها** على النافذة أو **الصقها** بـCtrl+V (صورة واحدة، لحد 10MB)، وأي صورة في الشات أو في المعاينة ليها زرار **تنزيل** بيحفظها على جهازك (Nemo لسه ما بيولّدش صور، التنزيل للصور الموجودة في الشات). والمحادثات: كل محادثة محفوظة ليها زرار **📌 تثبيت** في الدرج الجانبي، والمثبتة بتفضل فوق القائمة دايمًا. وشاشة البداية الفاضية بقت أنضف: صورة نيمو وتحتها سطرين بس. و**لغة البرنامج** بقت اختيار في الإعدادات — 11 لغة (العربية، English، Français، Español، Deutsch، Italiano، Türkçe، Русский، 日本語، 中文، 한국어) — الواجهة كلها بتتقلب فورًا من غير إعادة تشغيل: الترحيب والإعدادات والأزرار والدرج ورسائل النظام ووسم Agents وشعار الهيدر ورد «مفيش عقل مضبوط»، والعربية RTL وباقي اللغات LTR مع انعكاس كامل للاتجاه (المايك والدرج وأزرار الهيدر ومحاذاة الرسائل بتتبدل أماكنها). الافتراضي عربي، ولغة البرنامج مستقلة تمامًا عن لغة المايك وعن لغة الرد (Nemo بيرد دايمًا بلغة كلامك انت). والإعدادات نفسها اتنظمت في كروت واضحة: 🌐 لغة البرنامج، 🧠 العقول (الوضع والقائمة والإضافة)، 🎙️ المايكروفون، ⚙️ عام، 💾 البيانات — جسم قابل للتمرير وزرار حفظ ثابت تحت. **لو بتحدّث من v0.4.7:** انسخ الملفات وشغّل `npm.cmd start` — مفيش مكتبات جديدة.
>
> **v0.4.7 — شخصية نيمو اتثبتت + حماية من اللخبطة:** لما سألت «نيمو عرفني بنفسك» العقل المحلي الصغير سمّى نفسه «نيو» ولخبط في الكلام ووعد بقدرات مش موجودة. دلوقتي أسئلة الهوية («عرفني بنفسك»، «انت مين»، who are you وباقي اللغات) بيرد عليها نيمو بنفسه بتعريف ثابت مكتوب كويس بلغتك ومن غير ما العقل يتدخل أصلًا، وبيقول حدوده بصراحة (لسه ما بينفذش أوامر ولا يتصفح ملفاتك). وكمان كل الردود بقت محمية: حرارة توليد واطية (0.3، والكود 0.2) عشان اللخبطة تقل من الأساس، وكاشف لخبطة بيراجع كل رد (اسم غلط، كلمات مكسورة، تكرار) ولو لقاه ملخبط بيعيد المحاولة مرة واحدة بصمت ويبدّل الرد بالنسخة النضيفة، ولو لسه ملخبط بيقولك بصراحة. **بصراحة:** النماذج المحلية الصغيرة ممكن تلخبط أحيانًا رغم الحماية؛ نموذج محلي أكبر (`ollama pull qwen2.5:7b`) أو عقل سحابي مجاني بيرفعوا الجودة بفرق واضح. **لو بتحدّث من v0.4.6:** انسخ الملفات وشغّل `npm.cmd start` على طول — مفيش مكتبات جديدة ومش محتاج `npm.cmd install`.
>
> **v0.4.6 — فتح على محادثة جديدة + درج محادثات جانبي + نسبة تحميل صادقة:** التطبيق بقى يفتح على **محادثة جديدة فاضية** كل مرة بدل ما يرجع لنفس المحادثة، والمحادثات القديمة محفوظة في القائمة زي ما هي (ولو عايز السلوك القديم، من الإعدادات «عند فتح التطبيق» اختار «آخر محادثة»). وقائمة المحادثات بقت **عمود جانبي** بينزلق من الجنب والمحادثة تتظبط جنبه Responsive، بدل ما تنزل من فوق زي سحابة — دوس على أي محادثة فالقائمة تختفي وتظهر هي بس بعرض النافذة كله، ودوس «المحادثات» تاني عشان تختار غيرها (Esc بيقفل الدرج). وكمان نسبة تحميل نموذج السمع بقت **حقيقية**: كانت بتوريك 100% وهي لسه بتنزّل الملفات الكبيرة، دلوقتي النسبة محسوبة من الحجم الكلي للنموذج وبيظهر نزل قد إيه بالميجا (زي `45% · 500/1100 MB`). **لو بتحدّث من v0.4.5:** انسخ الملفات وشغّل `npm.cmd start` على طول — مفيش مكتبات جديدة ومش محتاج `npm.cmd install`.
>
> **v0.4.5 — اكتشاف لغة المايك المحلي اتصلح + دقة أعلى:** في v0.4.4 المايك المحلي كان بيسجّل وبيشتغل، بس الكلام العربي طلع إنجليزي عشوائي. السبب إن مكتبة `@huggingface/transformers` ما بتنفّذش اكتشاف لغة Whisper أصلًا — لو ما حددتش لغة بتفترض إنجليزي بصمت (`No language specified - defaulting to English`). دلوقتي Nemo بيعمل خطوة اكتشاف اللغة بنفسه محليًا قبل التحويل (نفس طريقة Whisper الأصلية)، وبيوريك اللغة اللي اكتشفها، ولو الاكتشاف فشل بيقولك صراحة بدل ما يطلّع كلام ملخبط. وكمان بقى فيه **جودة مايك محلي** من الإعدادات: الافتراضي «دقة عالية» بنموذج `whisper-large-v3-turbo` (قريب من دقة large-v3 وأحسن بكتير في العربي واللهجات؛ تنزيل مرة واحدة حوالي 1.1GB وأبطأ شوية على CPU)، أو «سريع» بنموذج `whisper-small` الأخف (~250MB). أول استخدام للمايك بعد التحديث هينزّل النموذج الكبير مرة واحدة لو الجودة على «دقة عالية». **لو بتحدّث من v0.4.4:** انسخ الملفات وشغّل `npm.cmd start` على طول — مفيش مكتبات جديدة ومش محتاج `npm.cmd install` تاني، ونموذج السمع اللي نزّلته قبل كده هيُستخدم زي ما هو.
>
> **v0.4.4 — المايك اتصلح جذريًا:** المايك كان بيفتح ويقفل على طول، ولما اشتغل طلّع كلام مش مفهوم. السبب إن تقنية المتصفح القديمة (`webkitSpeechRecognition`) مالهاش خدمة تحويل كلام وراها داخل Electron أصلًا، وكانت مضبوطة على لغة واحدة. دلوقتي Nemo بيسجّل صوتك ويحوّله لنص بـ**Whisper متعدد اللغات (حوالي 100 لغة، بيكتشف اللغة تلقائيًا)**: يا إما **محليًا على جهازك من غير أي مفتاح** (نموذج `whisper-small` بيتنزّل مرة واحدة وبعدها يشتغل Offline — بيشتغل حتى لو عقلك الوحيد Ollama المحلي)، يا إما سحابيًا بنفس مفتاح Groq/OpenAI بتاع العقل لو موجود. النص بيتحط في خانة الكتابة عشان تراجعه وتصلّح أي كلمة قبل الإرسال — **مش بيتبعت لوحده أبدًا**. ⚠️ **لو بتحدّث من نسخة أقدم:** بعد نسخ الملفات شغّل `npm.cmd install` مرة واحدة عشان مكتبة السمع المحلي الجديدة تتثبت.
>
> **v0.4.3 — لمسات أخف:** كلمة «المصادر» اتشالت من الشريط العلوي وبقى زرار أيقونة بحث بس (نفس وظيفة التبديل، والحالة باينة من لونه، والـtooltip بيشرحه)، وchips المصادر وشارة الثقة صغرت أكثر وبقت أخف تحت الرد.

> **v0.4.2 — واجهة أنضف:** chips المصادر وشارة الثقة بقت أصغر وأخف، واتشال صف الأزرار السريعة كله (حالة الجهاز/اشرح لي/اكتب كود/راجع كود/حل مسألة) لأن Nemo بيفهم سؤالك ويوجّهه للـAgent الصح لوحده — اكتب «إيه حالة الجهاز؟» أو الصق كودك أو مسألتك على طول. المساحة اللي اتوفّرت راحت لمنطقة الرسائل.

> **v0.4.1 — المصادر Chips عائمة:** بدل قائمة «المصادر» النصية، بتظهر المصادر بعد الرد كـchips صغيرة عائمة فيها اسم الموقع، بـborder بنفسجي وظل خفيف وanimation دخول متدرجة هادية (بتحترم تقليل الحركة)، وشارة الثقة chip مميزة اللون جنبها. كل chip بتتضغط وتفتح المصدر، وهي داخل تدفق الرسالة تحت الرد فمش بتغطي أي كلام.

> **v0.4.0 — Agent الكود:** خبير كل لغات البرمجة (حديثة وقديمة ونادرة: من Assembly وFortran وCOBOL لحد Rust وGo وTypeScript). بيكتشف لغة الكود اللي تبعته ويرد بنفسها، وبيحل Problem Solving ويعمل Code Review/Debug بصيغة ثابتة مختصرة: فكرة، كود Clean بأقل خطوات، تعقيد Time/Space، وحالات حدية — من غير كلام حشو. أي كود أو رسالة خطأ أو مسألة تلصقها بتروح له تلقائيًا. **بصراحة:** شمول «كل اللغات» بييجي أساسًا من العقل السحابي الكبير؛ العقل المحلي الصغير أضعف بفرق واضح في الكود، خصوصًا في اللغات النادرة.

> **v0.3.4:** إصلاح جذري لBug ويندوز كان بيخلي النافذة تكبر تدريجيًا مع كل سحبة لما Display Scaling أعلى من 100%: سحب هيدر البانل بقى Native من نظام التشغيل (`-webkit-app-region: drag`) بدل السحب اليدوي، وحجم النافذة مقفول بحدود دنيا/قصوى على 400×620 أو 96×96 فلا يمكن أن يتجاوزها أبدًا.

## v0.5.0 — Image studio + self-verification
Generate/edit images online (Pollinations free-first, OpenAI fallback if key saved); Nemo verifies every generated/edited image with a vision brain before sending, regenerates once on mismatch, and notes honestly if imperfect/unverified. OCR (vision brain, exact transcription), QR/barcode (BarcodeDetector + vision fallback), background removal (local flood-fill, best on solid backgrounds), upscale+sharpen (canvas), color palette (exact hex), chart/table analysis, text overlay, collage (drop multiple images), social resize presets (IG/story/YT/FB), format convert + compress. ↻ regenerate button under every reply. Vision hotfix: minimal non-streamed Groq payload, image always re-encoded JPEG <=1568px, scout 400 retries on maverick, provider error detail shown sanitized. Update: copy files + `npm.cmd start`, no install.

## v0.5.1 — Reply language follows YOUR language + image intent in every language
Ahmed's rule: write/speak Arabic -> the result is Arabic even if the app UI is English; French in -> French out even if the UI is Arabic. Input language is detected from script + stopwords (mixed Arabic+English tech counts as Arabic; short/ambiguous messages keep your last language, never the UI language; mic transcript language drives the reply too; «رد بالإنجليزي» / "reply in French" overrides). It applies to brain replies (explicit system-prompt instruction incl. code comments), identity answers (now all 11 UI languages), vision/OCR/chart notes, image-tool notes, errors/fallback/demo text, device status, source-confidence chips, and regenerate. UI chrome stays in the app language; each bubble's direction follows its own language. Vision chain v0.5.1: Groq removed from vision (scout/maverick retired, no free Groq multimodal); Gemini/OpenRouter/OpenAI key first (OpenRouter free-vision model resolved dynamically from /models), then local Ollama vision model (moondream), then a Pollinations no-key attempt with a tiny image, then honest moondream guidance with a one-tap copy-command button. Provider error detail is expandable, never a raw English dump in the reply. Web image search: «هات صورة برج إيفل من النت» / "find me a photo of X online" (any language) searches Wikimedia Commons + Openverse (licensed), shows the image with download + a clickable source/license chip, ↻ fetches the next result, relevance-checked by the vision chain when available. Image generation intent now normalizes spelling/accents in every language («انشئ لي صوره كلب بيجري», "crée une image", "erstelle ein Bild", «создай картинку», 画像を作って…) with an image-noun+imperative fallback, and Nemo never refuses claiming to be text-only (that refusal is now caught by the garble guard with one corrective retry). Update: copy files + `npm.cmd start`, no install.

## v0.6.2 — Source search always on (toggle removed)
Ahmed's request: the magnifier toggle beside «+ New Chat» is gone — no enable/disable button anywhere (header or Settings, all 11 languages, RTL/LTR, no leftover gap). Trusted-source search is permanently ON: a previously saved OFF setting (or an imported OFF) is migrated to ON automatically on update, and exports always record it on. Informational questions are still verified against trusted sources with source/confidence chips under the reply exactly as before (greetings/code/device questions still skip search — they need no verification). Also fixed from Ahmed's live screenshot: voice-typo create verbs («تنشق» for «تنشئ», انشق/تنشأ, creat/genrate — edit-distance-1 fuzzy matching in any language) + a video/image noun now ALWAYS generate instead of replying with text, and spelled-out durations parse («خمس ثواني» = 5s, "five seconds", «عشر ثواني» = 10s), so «تعرف تنشق لي في فيديو كلبي بيمشي أو كلبي بينط حاجز تمام خمس ثواني» generates a 5-second video. Plus a hybrid NLP intent layer: the fast deterministic rules still decide clear requests instantly; only ambiguous media-ish messages («نفسي اشوف كلبي وهو بينط فوق سور في مقطع قصير», garbled French "vidio"...) go to your configured brain (cloud, or local Ollama fallback) as a temperature-0 strict-JSON intent classifier {intent, subject, duration, style, lang}, capped at ~4 seconds — timeout/malformed/no-brain falls back to normal chat, and normal chat never reaches the classifier so it is never delayed or misrouted. How-to/explain questions («قولي ازاي اعمل فيديو كلب», "tell me how to make a video…", «اشرح ازاي اعمل صورة كلب») are answered as chat by a deterministic guard ahead of both layers — they never trigger generation, while «اعمل لي / make me…» still generates. All v0.6.1 features preserved. Update: copy files + `npm.cmd start`, no install.

## v0.6.1 — Paste hotfix (context menu + keyboard, everywhere)
Ahmed live: right-click Paste appeared but did nothing when pasting his Gemini API key into Settings. Root causes: the API-key field is type=password and was excluded from the context menu's editable selector, and navigator.clipboard.readText() is blocked in Electron/file://. Now clipboard read/write (text + image) goes through the Electron main process via preload IPC; Paste appears ONLY when the clipboard actually holds copied content (text into any editable incl. password/API-key fields; an image only into the composer as an attachment), and inserts at the saved cursor with input event + native undo preserved. Copy/Cut/Copy-image also use main-process clipboard. Keyboard services verified in composer, settings inputs and every text field: Ctrl+C/X/V/A/Z/Y, arrows/Home/End/Delete — no global handler swallows them, and media-paste interception no longer blocks text paste inside Settings. Regenerate ↻ fixed too: original reply language pinned explicitly (never UI/other — the regen path returned the language without setting it), variation instruction (same request/meaning, different wording/structure), higher regen temperature, similarity + language-drift check with one stronger retry if near-identical or wrong-language, and image seed guaranteed different from the previous generation. Short English imperatives are detected as English («create dog cat» no longer gets a Spanish clarification), and create/make/draw + a bare subject with no image noun generates an image of it (dog and cat together; «create a function/account/website» still goes to the brain). Update: copy files + `npm.cmd start`, no install.

## v0.6.0 — Video studio + style conversion + copy/context-menu/resizable panel
Everything images could do, now for video (any language, reply follows your language): attach/upload video (picker/drag/paste), play + download in chat; describe/summarize via extracted frames + vision chain; transcribe audio with local Whisper -> SRT file or burned-in captions; edit locally (trim, merge, speed, mute/replace audio, extract MP3, frames/thumbnail, GIF, text overlay, social resize 9:16/16:9/1:1, MP4/WebM convert, compress) — processing is realtime (a 6s clip takes ~6s). Generate video at YOUR exact duration («فيديو 10 ثواني», "15-second video", دقيقة; default in Settings): free true text-to-video is unavailable (Pollinations video is paid/key-only, verified 401), so Nemo honestly makes an animated Ken Burns video from a generated image at the exact requested seconds, verifies a frame + the actual file duration before sending, retries once on mismatch; with a Gemini key saved it tries Veo first and loops/trims to your exact duration. Web video search «هات فيديو X من النت» (Wikimedia Commons, source/license chip, ↻ = next). Style conversion any type for image AND video — كرتون/أنمي/ليجو/Pixar/watercolor/pixel/3D or any free-form style named, contextual «خليها صوره كرتونيه» / «خليه أنمي» uses the last image/video in chat (video: frame-by-frame restyle + reassemble, short clips first, motion approximate). Fuzzy image noun («انشئ ورة كلب») understood. Vision detection fixed: Ollama /api/tags is probed directly every time, so a pulled moondream is found even with no local brain configured and no restart. 📋 copy button under every reply + selectable bubble text + right-click menu (Copy/Cut/Paste/Select All/Share/Save media/Copy image, app language). Panel resizable by dragging edges/corners (340x520..720x960, size remembered), header/orb drag-move with move cursor. Update: copy files + `npm.cmd start`, no install (MP3 encoder vendored).

## الفكرة: هجين — Online وOffline في نفس الوقت (v0.3.2)

Nemo تطبيقك المستقل، وجواه **كذا عقل** بيشتغلوا مع بعض:

- **عقول سحابية (Online):** نماذج كبيرة عند مزودين زي Groq وGemini وOpenRouter وOpenAI — معرفة واسعة، لغات، وفهم صور، عن طريق API بمفتاحك انت.
- **عقل محلي (Offline):** نموذج مفتوح المصدر شغال على جهازك نفسه بـ[Ollama](https://ollama.com) — بيشتغل من غير إنترنت ومن غير مفتاح ومن غير أي شركة، وunlimited فعليًا، بس أضعف وأبطأ من السحابي.
- **تبديل تلقائي:** العقول بتتجرب بالترتيب اللي انت مرتبه. لو عقل وصل لحده اليومي (429) أو فشل، Nemo بيبدّل للي بعده لوحده. ولو الإنترنت قطع، بيروح للمحلي على طول. وبيقولك في رسالة صغيرة مين اللي رد لما يحصل تبديل.
- **عمليًا unlimited مجانًا:** كل مفتاح مجاني ليه حد يومي، بس لو حطيت مفاتيح من كذا شركة + العقل المحلي، مجموعهم ضخم لدرجة إنك عمليًا مش هتخلّصه في استخدامك الشخصي.
- **أوضاع:** تلقائي / سحابي فقط / محلي فقط — من الهيدر أو الإعدادات. وفي مؤشر متصل/غير متصل في الهيدر.
- **الإيدين محلية:** حالة الجهاز (CPU، رام، ديسك، نظام التشغيل) بتتقرأ من جهازك نفسه، ومش محتاجة إنترنت.
- **كل مستخدم بيحط مفاتيحه** في الإعدادات، وبتتحفظ على جهازه بس. **ممنوع تحط مفتاحك في الكود أو ترفعه على GitHub** — أي حد هيشوفه ويستخدمه على حسابك.

## المحادثات المحفوظة (v0.3.2)

- زرار **«+ محادثة جديدة»** فوق بيفتح محادثة فارغة من غير ما يمسح القديمة، وزرار **«المحادثات»** بيفتح قائمة بكل محادثاتك المحفوظة (العنوان من أول رسالة + التاريخ). دوس على أي محادثة عشان تكملها بنفس السياق، و× الصغير بيمسح محادثة واحدة.
- المحادثات بتتحفظ **محليًا على جهازك بس** (localStorage) وبترجع زي ما هي بعد ما تقفل التطبيق وتفتحه. كل محادثة ليها سياقها والـAgents بتوعها لوحدها.
- الصور المرفقة مش بتتحفظ كصورة في المحادثة (عشان ما تملاش مساحة الحفظ)؛ بيتحفظ مكانها ملحوظة «[صورة مرفقة]». الصورة نفسها بتتبعت للعقل السحابي مرة واحدة وقت السؤال.
- **ردود smooth:** الرد بيظهر تدريجيًا أثناء الكتابة (streaming حقيقي SSE من العقول السحابية والمحلية)، وحركات الواجهة هادية وبتحترم إعداد تقليل الحركة في نظامك. لو عقل فشل قبل ما يبدأ الرد بيتبدل للي بعده؛ لو فشل في نص الرد، الجزء اللي وصل بيتحفظ وبيظهر تنبيه بدل خلط ردين في رسالة واحدة.
- الحدود: لحد 50 محادثة و200 رسالة في المحادثة الواحدة؛ الأقدم بيتمسح تلقائيًا عند الامتلاء. وتبديل المحادثات مقفول أثناء انتظار الرد عشان الرد يوصل للمحادثة الصح.

## البحث والمصادر (v0.3.2)

- الأسئلة المعلوماتية (بحث المصادر شغال دايمًا من v0.6.2 — مفيش زرار تشغيل/إيقاف) بتتبحث الأول في **ويكيبيديا العربية والإنجليزية** + **DuckDuckGo Instant Answer** — مجانًا ومن غير أي مفتاح إضافي — وبعدين العقل بيجاوب من المصادر دي أولًا.
- تحت الرد بيظهر قسم **«المصادر»** بروابط تضغط عليها تفتح في متصفحك، ومؤشر **ثقة نوعي** صريح: عالية (مصادر موثوقة متعددة) / متوسطة / غير موثّق. مفيش نسبة مئوية وهمية، ومفيش ضمان دقة 100% — المصادر نفسها ممكن تخطئ أو تتقادم، فالرابط موجود عشان تتحقق بنفسك.
- ترتيب الموثوقية: نطاقات رسمية/حكومية/جامعات/علمية وويكيبيديا أعلى؛ السوشيال والمنتديات والمدونات مستبعدة. DuckDuckGo Instant Answer مش بحث ويب كامل — غالبًا بيرجع فاضي إلا للمواضيع المشهورة، فالاعتماد الأساسي على ويكيبيديا.
- Offline أو لو البحث فشل: الرد بييجي من العقل المتاح مع تنبيه «غير موثّق — من غير تحقق من مصادر موثوقة». أسئلة الكود والمونتاج والإبداع وحالة الجهاز مش بيتبحث لها إجباريًا.

## ذاكرتك ومكتبتك وبياناتك (v0.3.2)

Nemo منتج لأي حد: أي شخص ينزّله من GitHub على لابه يبقى مساعده الشخصي هو، وبيانات كل شخص خاصة بيه على جهازه ومحدش يقدر يطلع على بيانات غيره.

- **ذاكرة شخصية:** قول «احفظ إن…» أو «remember that…» فيُحفظ صراحةً على جهازك ويُستخدم في محادثاتك الجاية. الحفظ **صريح فقط** — مفيش حفظ تلقائي من كلامك العادي. شوفها وامسحها من الإعدادات.
- **مكتبة برومبتات:** «احفظ البرومبت ده: …» أو من الإعدادات، ودوس على أي برومبت عشان يتحط في خانة الكتابة.
- **تصدير/استيراد:** ملف JSON واحد (محادثات + ذاكرة + برومبتات + إعدادات غير حساسة) تنقله لجهاز تاني ويندمج بأمان (الأحدث يكسب، من غير تكرار). **مفاتيح API لا تُصدَّر أبدًا.**

## المايك — بيفهم أي لغة (v0.4.5)

دوس زرار المايك، اتكلم، ودوسه تاني للإيقاف (أو `Esc` للإلغاء، وأقصى تسجيل 60 ثانية). شريط فوق خانة الكتابة بيوريك إن التسجيل شغال والوقت واللغة. الكلام بيتحوّل لنص بـ**Whisper** — نموذج متعدد اللغات بيفهم **حوالي 100 لغة** — والنص بيتحط في خانة الكتابة (بيتزوّد على اللي كتبته) عشان تراجعه قبل ما تبعت. **مش بيتبعت لوحده أبدًا.**

- **لغة المايك (من الإعدادات):** الافتراضي **«تلقائي — يكتشف اللغة»**، وده المسار الأساسي: اتكلم عربي أو إنجليزي أو فرنساوي أو ياباني أو أي لغة وهو يكتشفها. الاكتشاف المحلي بيحصل على جهازك قبل التحويل (خطوة اكتشاف منفصلة، لأن مكتبة التشغيل نفسها ما بتكتشفش وبتفترض إنجليزي)، وبعد التحويل بيظهر لك «اكتشفت اللغة: …» للتأكيد؛ ولو الاكتشاف فشل بيقولك صراحة ويقترح تثبيت اللغة من الإعدادات بدل ما يسيبك مع نص ملخبط. القائمة فيها كل لغات Whisper لو عايز تثبّت لغة معينة؛ اختيار «عربي» مفيد لو بتتكلم عربي بمصطلحات تقنية إنجليزي، عشان تتكتب زي ما نطقتها (`JavaScript`، `API`...). الدقة بتختلف حسب اللغة واللهجة والضوضاء — ده حد حقيقي لأي نموذج سمع.
- **محرك المايك (من الإعدادات):**
  - **تلقائي (الافتراضي):** سحابي لو عندك مفتاح Groq/OpenAI والإنترنت شغال، وإلا محلي.
  - **محلي على جهازي:** Whisper شغال على جهازك نفسه — **من غير أي مفتاح**، وبيشتغل حتى لو عقلك الوحيد Ollama المحلي (Ollama نموذج نصي، ما بيسمعش؛ عشان كده فيه «ودن» محلية منفصلة). الجودة من الإعدادات: **«دقة عالية» (الافتراضي)** نموذج `whisper-large-v3-turbo` مضغوط q8 — دقة قريبة من large-v3 وأحسن بكتير في العربي واللهجة المصرية من النموذج الصغير، بس تنزيله مرة واحدة حوالي **1.1GB** والتحويل على CPU أبطأ (ثواني لكل جملة حسب قوة جهازك). **«سريع»** نموذج `whisper-small` (~250MB) أخف وأسرع بس دقته أقل خصوصًا في اللهجات. كل نموذج بيتنزّل مرة واحدة وبيتحفظ على جهازك، وبعدها المايك بيشتغل **Offline تمامًا**، والتبديل بين الجودتين بيحمّل النموذج التاني عند أول استخدام له.
  - **سحابي:** نفس مفتاح **Groq** المجاني بتاع العقل بيشتغل للمايك (`whisper-large-v3-turbo`)، أو مفتاح OpenAI (`whisper-1`) — مش محتاج مفتاح تاني. أسرع وأدق خصوصًا في اللغات النادرة، بس محتاج إنترنت ومفتاح.
- **خصوصية:** بالمحرك المحلي صوتك ما بيطلعش من جهازك أصلًا. بالسحابي التسجيل بيتبعت لمزود المفتاح بتاعك بس عشان يتحوّل لنص.
- **لو المايك اترفض على Windows:** افتح `Settings > Privacy & security > Microphone` وفعّل «Microphone access» و«Let desktop apps access your microphone»، واتأكد إن المايك الصح مختار كجهاز إدخال ومش Mute. Nemo بيقولك ده بنفسه لو الإذن اترفض، وبيفرّق بين: مفيش مايك، المايك مشغول، تسجيل ساكت/قصير، Offline، مفتاح غلط، وحد استخدام.
- **نسخة المتصفح التجريبية:** المحرك المحلي متاح في نسخة سطح المكتب بس؛ في Chrome من غير مفتاح بيشتغل تحويل كلام المتصفح باللغة المختارة كبديل.

## التشغيل

### كبرنامج سطح مكتب (Windows / macOS / Linux)

محتاج [Node.js](https://nodejs.org) مثبت:

```bash
npm install
npm start
```

على Windows استخدم `npm.cmd install` لو PowerShell منع `npm.ps1`. و**لو بتحدّث من نسخة أقدم من v0.4.4** بنسخ الملفات فوقها (مع الاحتفاظ بـ`node_modules`)، شغّل `npm.cmd install` مرة واحدة بعد التحديث — v0.4.4 ضافت مكتبة السمع المحلي (`@huggingface/transformers`) ولازم تتثبت عشان المايك المحلي يشتغل. التحديث من v0.4.4 إلى v0.4.5 مش محتاج تثبيت تاني (مفيش مكتبات جديدة).

### كنسخة تجريبية في المتصفح

افتح `src/index.html` في المتصفح على طول. حالة الجهاز هتبقى محدودة باللي المتصفح يعرضه، والمايك في Chrome بيشتغل سحابيًا بمفتاح Groq/OpenAI أو بتحويل كلام المتصفح؛ المحرك المحلي Offline خاص بنسخة سطح المكتب.

## توصيل العقول

### عقل سحابي مجاني (Online)

1. اعمل حساب عند مزود مجاني وجيب مفتاح API: [Groq](https://console.groq.com/keys) أو [Google Gemini](https://aistudio.google.com/apikey) أو [OpenRouter](https://openrouter.ai/keys).
2. افتح البرنامج، دوس ⚙ الإعدادات، اختار المزود من القائمة ودوس «+ ضيف عقل».
3. حط مفتاحك (واسم النموذج جاهز من الإعداد المسبق، عدّله لو المزود غيّره)، واحفظ.
4. كرر مع مزود تاني عشان التبديل التلقائي يبقى عندك احتياطي.

| المزود | رابط الـAPI | نموذج مقترح |
|---|---|---|
| Groq | `https://api.groq.com/openai/v1` | `openai/gpt-oss-120b` |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.5-flash` |
| OpenRouter | `https://openrouter.ai/api/v1` | `openai/gpt-oss-120b:free` |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |

### عقل محلي Offline بـOllama (بدون مفتاح ولا إنترنت)

1. نزّل Ollama من [ollama.com](https://ollama.com/download) وثبّته (Windows/macOS/Linux).
2. نزّل نموذج صغير — `qwen2.5:3b` الأفضل للعربي، أو `llama3.2:3b`:

```bash
ollama pull qwen2.5:3b
```

3. في إعدادات Nemo اختار «Ollama — محلي Offline» ودوس «+ ضيف عقل» واحفظ. الرابط الافتراضي `http://localhost:11434/v1` ومش محتاج مفتاح.
4. جرّب: اقطع الإنترنت واسأله — هيرد من جهازك. النموذج المحلي أضعف من السحابي، فخليه للأسئلة اليومية والطوارئ، والسحابي للصعب وفهم الصور (الصور بتتبعت للعقول السحابية Vision بس).

من غير أي عقل مضبوط، البرنامج بيشتغل في وضع تجريبي، وحالة الجهاز بتفضل شغالة فعليًا.

## بناء نسخة قابلة للتثبيت

```bash
npm run dist
```

هيطلع ملف تثبيت لنظامك في مجلد `dist/` (مكتبة السمع المحلي وملفات ONNX الأصلية بتتفك بره الـasar تلقائيًا عن طريق `asarUnpack` في `package.json`، فالمثبّت أكبر من النسخ القديمة — ده تمن المايك المحلي). وملف `.github/workflows/build.yml` بيبني نسخ Windows وmacOS وLinux تلقائيًا على GitHub Actions لما تعمل Tag زي `v0.1.0`، فأي حد يقدر ينزل النسخة الجاهزة لنظامه من صفحة Releases من غير ما يثبت Node.

## هيكل المشروع

```
nemo-ai/
├── main.js            # Electron: النافذة، حالة الجهاز، إذن المايك، Whisper المحلي
├── preload.js         # جسر آمن بين الواجهة والنظام
├── package.json
├── tests/             # اختبارات العقول/المحادثات/البحث/المكتبة/الكود/الصوت
└── src/
    ├── index.html     # الواجهة
    ├── styles.css     # الشكل
    ├── app.js         # المدير، الـAgents، العقول، تسجيل المايك، الصور
    ├── brains.js      # عقول متعددة + تبديل تلقائي
    ├── voice.js       # لغات Whisper (~100) + محرك سحابي + اختيار المحرك
    ├── local-whisper.js # الودن المحلية (main process، من غير مفتاح)
    ├── identity.js    # تعريف نيمو الثابت + كاشف اللخبطة وإعادة المحاولة
    ├── chats.js / search.js / library.js / code-agent.js
    └── assets/        # الأفاتار والأيقونة
```

## الحالة

v0.4.8: مسودة كتابة حية أثناء التسجيل (نموذج سريع محلي كل كام ثانية، النهائي يستبدلها)، إيقاف مؤقت وإلغاء × للتسجيل، رفع صور بالسحب واللصق وتنزيل أي صورة في الشات، تثبيت محادثات 📌 فوق القائمة، ولغة برنامج بـ11 لغة (العربية RTL والباقي LTR بانعكاس كامل، فوري من الإعدادات، مستقلة عن لغة المايك والرد). v0.4.7: تعريف هوية ثابت بلغتك من غير العقل («عرفني بنفسك» مستحيل تتلخبط أو يتسمى «نيو»)، برومبت شخصية أقوى بحدود صادقة، حرارة توليد واطية، وكاشف لخبطة بإعادة محاولة واحدة صامتة. v0.4.6: فتح على محادثة جديدة افتراضيًا (اختيار «عند فتح التطبيق» في الإعدادات)، درج محادثات جانبي والمحادثة تتظبط جنبه، ونسبة تحميل نموذج سمع صادقة بالميجا. v0.4.5: إصلاح اكتشاف لغة المايك المحلي (المكتبة كانت بتفترض إنجليزي بصمت؛ دلوقتي الاكتشاف بيحصل محليًا قبل التحويل وبيتعلن للمستخدم) + جودة مايك محلي «دقة عالية» افتراضيًا (whisper-large-v3-turbo، ~1.1GB مرة واحدة) أو «سريع» (whisper-small، ~250MB). v0.4.4: مايك Whisper متعدد اللغات (~100 لغة) بمحرك محلي من غير مفتاح (Offline بعد تنزيل النموذج مرة واحدة) أو سحابي بمفتاح Groq/OpenAI، ونص بيتراجع قبل الإرسال. v0.3.1: أفاتار عائم قابل للسحب لأي مكان على الشاشة (اضغط للفتح، اسحب للتحريك)، زرار إغلاق نهائي (×) منفصل عن زرار التصغير للأفاتار، وسحب اللوحة من الهيدر. v0.3.0: عقول متعددة سحابية + محلية (Ollama) بتبديل تلقائي، أوضاع تلقائي/سحابي/محلي، مؤشر اتصال، أفاتار عائم، شات متعدد اللغات، مايك، رفع صور، حالة جهاز حقيقية، وتوجيه مهام لـAgents متخصصين في كل المجالات. الرؤية الكاملة ومراحل الويب والموبايل والمتاجر (Google Play وMicrosoft Store) في [ROADMAP.md](ROADMAP.md)، وبناء الموسوعة العلمية متعددة المجالات والنماذج في [KNOWLEDGE.md](KNOWLEDGE.md).

## English summary

A cross-platform floating personal AI assistant (Electron). Hybrid architecture: multiple brains — free cloud APIs (Groq/Gemini/OpenRouter/OpenAI, each user adds their own keys, never commit a key) plus a local Ollama brain for true offline use — with automatic fallback between them, auto/cloud-only/local-only modes, saved chats, trusted-source search, a personal memory/prompt library, and local hands that read real device status. v0.4.9 fixes live transcription for real (Whisper now runs in an isolated Node child process with background warm-up, first draft at ~1.8s, visible «Listening & writing…» status, background fast-model download or cached-turbo fallback instead of silent failure, and detection-confidence sanity so a short Arabic phrase is not misread as Chinese), redesigns Settings as a segmented tab bar with one section at a time and colored icon chips, and makes image understanding actually work: images route automatically to a vision model (Groq key -> meta-llama/llama-4-scout-17b-16e-instruct, or a detected local Ollama vision model such as moondream/llava), never to a text model, with honest guidance (ollama pull moondream) when no vision brain exists and fallback reasons (rate limit/key/network) surfaced in the app language. v0.4.8 adds a live transcription draft while recording (fast local model re-transcribes the audio-so-far every few seconds — approximate and CPU-dependent, replaced by the final pass at your selected quality/engine; partials are always local, and unavailable until the fast model has downloaded once), pause/resume and X-cancel recording controls, image upload by picker/drag-and-drop/paste with a download button on every chat/preview image (no image generation yet), pinned conversations that stay at the top of the drawer, a clean two-line empty-state welcome under the mascot, and an **App language** setting with 11 full UI languages (Arabic, English, French, Spanish, German, Italian, Turkish, Russian, Japanese, Chinese, Korean) that flips the whole interface immediately (including the Agents label, header tagline, and the no-brain demo reply) — Arabic RTL, the rest LTR with full mirroring of drawer, composer, header controls and message alignment; default Arabic, independent of mic language and reply language (Nemo always replies in the language you speak/write). Settings are reorganized into clear cards — 🌐 App language, 🧠 Brains (mode, list, add), 🎙️ Microphone, ⚙️ General, 💾 Data — with a scrollable body and a sticky save button. v0.4.7 pins Nemo's identity: identity questions ("introduce yourself", who are you, and equivalents) are answered deterministically in the user's language without calling any brain — a weak local model can no longer rename him "Neo" or overclaim capabilities — plus a stronger honesty system prompt, low sampling temperature (0.3, code 0.2), and a garble detector with one silent corrective retry on every reply (small local models can still occasionally garble; a bigger local model such as qwen2.5:7b or a free cloud brain improves quality further). v0.4.6 opens on a fresh New Chat by default (Settings toggle for last conversation), moves saved chats into a responsive side drawer, and makes the local-model download percent byte-honest with MB shown. Voice input (v0.4.5) is multilingual Whisper (~100 languages): on-device with zero keys (quality setting: high-accuracy whisper-large-v3-turbo, ~1.1GB one-time download, default; or fast whisper-small, ~250MB; then fully offline; language auto-detection runs locally before transcription, since the runtime library itself defaults to English) or cloud via your Groq/OpenAI key; transcripts land in the composer for review, never auto-sent. An orchestrator spawns specialized agents per task. Run with `npm install && npm start` (updating from before v0.4.4 needs one `npm install` for the local-speech dependency; v0.4.4 → v0.4.9 needs none), or open `src/index.html` for a browser demo. `npm run dist` builds an installer; the included GitHub Actions workflow builds Windows/macOS/Linux releases on version tags.

## License

MIT


## v0.4.10
- Vision hotfix: minimal non-streamed Groq vision payload (system + single user text/image), image always re-encoded JPEG <=1568px/<=~3MB, scout 400 retries once on maverick, provider error detail shown sanitized.


## Expert agents (v0.7.1)

Auto-routed specialists: Machine Learning, NLP, Cybersecurity
(defensive/ethical only), Frontend, Backend, Python, JavaScript,
plus the general Code Agent for every programming language.
Expert answers are version-aware and source-searched online.
JS/Python code in replies can be run with the ▶ Run button in a
sandbox (JS: no fs/network; Python: isolated, timeout) with one
auto-fix loop on error.

**Honest limit:** no AI system guarantees 90-100% accuracy.
Nemo pushes accuracy up with sources, verification, and actually
running code — always review critical output yourself.


## Scientific encyclopedia (v0.7.1)

Domain experts: physics, math/statistics, engineering/architecture,
medicine, law, accounting, curricula (Egypt and abroad, 1st primary
to Thanaweya), and books. Books come only from legal sources
(Project Gutenberg, OpenLibrary) — no pirated copies. Drug active
ingredients come from trusted sources (FDA/DailyMed/PubMed) as
information only with a disclaimer, never diagnosis or prescription.


> Key-storage disclosure: in this release API keys are stored locally on the user device in app settings storage, not in a hardware keychain and not encrypted with Electron safeStorage yet. They are never exported or synced, but anyone with access to that device profile may be able to read them. Use provider keys with limits and revoke them if the device is shared or lost.
