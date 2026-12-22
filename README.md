# Nemo AI — مساعدك الشخصي العائم

مساعد AI شخصي يعيش على اللابتوب: أفاتار عائم على جنب الشاشة فوق أي برنامج، تدوس عليه وتكلمه كتابة أو بالمايك، ترفع له صور، وتسأله عن حالة جهازك، ويرد عليك بنفس لغتك — عربي، إنجليزي، فرنساوي، إسباني، ألماني، أو أي لغة.

وراه نظام Multi-Agent: مدير (Orchestrator) بينشئ Agent متخصص لكل مهمة (جهاز، كود، دراسة، بحث...)، فالعدد مش ثابت.

## الفكرة: هجين — Online وOffline في نفس الوقت (v0.3.1)

Nemo تطبيقك المستقل، وجواه **كذا عقل** بيشتغلوا مع بعض:

- **عقول سحابية (Online):** نماذج كبيرة عند مزودين زي Groq وGemini وOpenRouter وOpenAI — معرفة واسعة، لغات، وفهم صور، عن طريق API بمفتاحك انت.
- **عقل محلي (Offline):** نموذج مفتوح المصدر شغال على جهازك نفسه بـ[Ollama](https://ollama.com) — بيشتغل من غير إنترنت ومن غير مفتاح ومن غير أي شركة، وunlimited فعليًا، بس أضعف وأبطأ من السحابي.
- **تبديل تلقائي:** العقول بتتجرب بالترتيب اللي انت مرتبه. لو عقل وصل لحده اليومي (429) أو فشل، Nemo بيبدّل للي بعده لوحده. ولو الإنترنت قطع، بيروح للمحلي على طول. وبيقولك في رسالة صغيرة مين اللي رد لما يحصل تبديل.
- **عمليًا unlimited مجانًا:** كل مفتاح مجاني ليه حد يومي، بس لو حطيت مفاتيح من كذا شركة + العقل المحلي، مجموعهم ضخم لدرجة إنك عمليًا مش هتخلّصه في استخدامك الشخصي.
- **أوضاع:** تلقائي / سحابي فقط / محلي فقط — من الهيدر أو الإعدادات. وفي مؤشر متصل/غير متصل في الهيدر.
- **الإيدين محلية:** حالة الجهاز (CPU، رام، ديسك، نظام التشغيل) بتتقرأ من جهازك نفسه، ومش محتاجة إنترنت.
- **كل مستخدم بيحط مفاتيحه** في الإعدادات، وبتتحفظ على جهازه بس. **ممنوع تحط مفتاحك في الكود أو ترفعه على GitHub** — أي حد هيشوفه ويستخدمه على حسابك.

## التشغيل

### كبرنامج سطح مكتب (Windows / macOS / Linux)

محتاج [Node.js](https://nodejs.org) مثبت:

```bash
npm install
npm start
```

### كنسخة تجريبية في المتصفح

افتح `src/index.html` في المتصفح على طول. حالة الجهاز هتبقى محدودة باللي المتصفح يعرضه، والمايك بيشتغل في Chrome.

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

هيطلع ملف تثبيت لنظامك في مجلد `dist/`. وملف `.github/workflows/build.yml` بيبني نسخ Windows وmacOS وLinux تلقائيًا على GitHub Actions لما تعمل Tag زي `v0.1.0`، فأي حد يقدر ينزل النسخة الجاهزة لنظامه من صفحة Releases من غير ما يثبت Node.

## هيكل المشروع

```
nemo-ai/
├── main.js            # Electron: النافذة العائمة + قراءة حالة الجهاز
├── preload.js         # جسر آمن بين الواجهة والنظام
├── package.json
└── src/
    ├── index.html     # الواجهة
    ├── styles.css     # الشكل
    ├── app.js         # المدير، الـAgents، العقل السحابي، المايك، الصور
    └── assets/        # الأفاتار والأيقونة
```

## الحالة

v0.3.1: أفاتار عائم قابل للسحب لأي مكان على الشاشة (اضغط للفتح، اسحب للتحريك)، زرار إغلاق نهائي (×) منفصل عن زرار التصغير للأفاتار، وسحب اللوحة من الهيدر. v0.3.0: عقول متعددة سحابية + محلية (Ollama) بتبديل تلقائي، أوضاع تلقائي/سحابي/محلي، مؤشر اتصال، أفاتار عائم، شات متعدد اللغات، مايك، رفع صور، حالة جهاز حقيقية، وتوجيه مهام لـAgents متخصصين في كل المجالات. الرؤية الكاملة ومراحل الويب والموبايل والمتاجر (Google Play وMicrosoft Store) في [ROADMAP.md](ROADMAP.md)، وبناء الموسوعة العلمية متعددة المجالات والنماذج في [KNOWLEDGE.md](KNOWLEDGE.md).

## English summary

A cross-platform floating personal AI assistant (Electron). Hybrid architecture (v0.3.0): multiple brains — free cloud APIs (Groq/Gemini/OpenRouter/OpenAI, each user adds their own keys, never commit a key) plus a local Ollama brain for true offline use — with automatic fallback between them, auto/cloud-only/local-only modes, and local hands that read real device status. An orchestrator spawns specialized agents per task. Run with `npm install && npm start`, or open `src/index.html` for a browser demo. `npm run dist` builds an installer; the included GitHub Actions workflow builds Windows/macOS/Linux releases on version tags.

## License

MIT
