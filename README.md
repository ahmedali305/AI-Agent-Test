# Nemo AI — مساعدك الشخصي العائم

مساعد AI شخصي يعيش على اللابتوب: أفاتار عائم على جنب الشاشة فوق أي برنامج، تدوس عليه وتكلمه كتابة أو بالمايك، ترفع له صور، وتسأله عن حالة جهازك، ويرد عليك بنفس لغتك — عربي، إنجليزي، فرنساوي، إسباني، ألماني، أو أي لغة.

وراه نظام Multi-Agent: مدير (Orchestrator) بينشئ Agent متخصص لكل مهمة (جهاز، كود، دراسة، بحث...)، فالعدد مش ثابت.

## الفكرة: هجين — عقل سحابي + إيدين محلية

- **العقل سحابي:** المعرفة الواسعة واللغات وفهم الصور بتيجي من نموذج لغوي كبير شغال على سيرفرات المزود، والبرنامج بيكلمه عن طريق API. عشان كده بيشتغل بنفس القوة على أي لاب وأي نظام تشغيل.
- **الإيدين محلية:** حالة الجهاز (CPU، رام، ديسك، نظام التشغيل) بتتقرأ من جهازك نفسه، ومش محتاجة إنترنت.
- **كل مستخدم بيحط مفتاح الـAPI بتاعه** في الإعدادات، وبيتحفظ على جهازه بس. **ممنوع تحط مفتاحك في الكود أو ترفعه على GitHub** — أي حد هيشوفه ويستخدمه على حسابك.

## التشغيل

### كبرنامج سطح مكتب (Windows / macOS / Linux)

محتاج [Node.js](https://nodejs.org) مثبت:

```bash
npm install
npm start
```

### كنسخة تجريبية في المتصفح

افتح `src/index.html` في المتصفح على طول. حالة الجهاز هتبقى محدودة باللي المتصفح يعرضه، والمايك بيشتغل في Chrome.

## توصيل العقل السحابي

1. اعمل حساب عند أي مزود API متوافق مع OpenAI وجيب مفتاح API.
2. افتح البرنامج، دوس ⚙ الإعدادات، واختار المزود.
3. حط اسم النموذج اللي المزود مديهولك، والمفتاح بتاعك، واحفظ.

| المزود | رابط الـAPI |
|---|---|
| OpenAI | `https://api.openai.com/v1` |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` |
| Groq | `https://api.groq.com/openai/v1` |
| OpenRouter | `https://openrouter.ai/api/v1` |

من غير مفتاح، البرنامج بيشتغل في وضع تجريبي، وحالة الجهاز بتفضل شغالة فعليًا.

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

نسخة أولى (v0.1): أفاتار عائم، شات متعدد اللغات، مايك، رفع صور، حالة جهاز حقيقية، وتوجيه مهام لـAgents متخصصين (جهاز، كود، دراسة، بحث، مونتاج، جرافيك، مستندات/PDF، فيديو). الرؤية الكاملة ومراحل الويب والموبايل والمتاجر (Google Play وMicrosoft Store) في [ROADMAP.md](ROADMAP.md)، وبناء الموسوعة العلمية متعددة المجالات والنماذج في [KNOWLEDGE.md](KNOWLEDGE.md).

## English summary

A cross-platform floating personal AI assistant (Electron). Hybrid architecture: a cloud LLM brain via any OpenAI-compatible API (each user adds their own key in Settings — never commit a key), plus local hands that read real device status. An orchestrator spawns specialized agents per task. Run with `npm install && npm start`, or open `src/index.html` for a browser demo. `npm run dist` builds an installer; the included GitHub Actions workflow builds Windows/macOS/Linux releases on version tags.

## License

MIT
