'use strict';
/* Project builder (v0.7.4): full games/programs/websites with
   frontend+backend, React/Angular/Node. Nemo decides the stack
   itself when Ahmed doesn't name one, scaffolds real files into a
   workspace folder (main process), previews in a browser tab, runs
   in a terminal tab with approval, and offers a zip download.
   Pure logic here (intent + templates); brain-generated files are
   validated in the renderer before writing. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoProjects = api;
})(typeof window !== 'undefined' ? window : null, function () {
  function parseProjectIntent(text) {
    const t = String(text || '');
    const buildVerb = /(ابني|ابنِ|اعمل|اعملي|انشئ|أنشئ|صمم|برمج|طور|build|create|make|develop|code)\b/i.test(t)
      || /(ابني|ابنِ|اعمل|اعملي|انشئ|أنشئ|صمم|صممي|برمج|طوّر|طور)/.test(t);
    if (!buildVerb) return null;
    // Image/video requests are media, never a project scaffold
    // («اعمل صورة لعبة كلب» / «اعمل فيديو عن موقع» — v0.7.4 review),
    // unless an explicit project word overrides.
    if (/(صورة|صور|فيديو|مقطع|image|picture|photo|video)/i.test(t)
      && !/(مشروع|project)/i.test(t)) return null;
    const kindMatch = t.match(/(موقع|ويب\s*سايت|website|web\s*site|لعبة|game|تطبيق|app|برنامج|program|مشروع|project|داشبورد|dashboard|متجر|store|shop|صفحة|landing|سيرفر|server|api)/i);
    if (!kindMatch) return null;
    let kind = 'website';
    if (/(لعبة|game)/i.test(t)) kind = 'game';
    else if (/(تطبيق|app|برنامج|program|داشبورد|dashboard)/i.test(t)) kind = 'app';
    else if (/(مشروع|project)/i.test(t)) kind = 'project';
    let stack = null;
    if (/(بايثون|python)/i.test(t) && !/(react|angular)/i.test(t)) stack = 'python';
    else if (/react/i.test(t)) stack = 'react';
    else if (/angular/i.test(t)) stack = 'angular';
    else if (/(node|express|باك\s*اند|backend|back-end)/i.test(t) && /(فرونت|frontend|front-end|موقع|website|full)/i.test(t)) stack = 'fullstack';
    else if (/(node|express|باك\s*اند|backend|back-end|api|سيرفر|server)/i.test(t)) stack = 'node';
    else if (/(فرونت|frontend|front-end)/i.test(t)) stack = 'static';
    // Decide itself when unnamed.
    if (!stack) stack = kind === 'game' ? 'game' : kind === 'app' ? 'react' : 'static';
    const nameMatch = t.match(/(?:اسمه|اسمها|named|called)\s+["«]?([\p{L}\p{N} _-]{2,40})/iu);
    const topic = t.replace(/^(ابني|ابنِ|اعمل|اعملي|انشئ|أنشئ|صمم|برمج|طوّر|طور|build|create|make|develop)\s+(ليا?\s+|for me\s+)?/i, '')
      .replace(/^(a|an|the)\s+/i, '').trim();
    return { kind, stack, topic, name: nameMatch ? nameMatch[1].trim() : '' };
  }

  function slug(name, fallback) {
    const s = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return s || fallback || 'nemo-project';
  }
  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function templateFiles(intent) {
    const title = esc(intent.name || intent.topic || 'Nemo Project').slice(0, 80);
    const pkg = slug(intent.name || intent.topic, 'nemo-project');
    if (intent.stack === 'game') {
      return { run: null, preview: 'index.html', files: [
        { path: 'index.html', content: `<!DOCTYPE html>\n<html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${title}</title><link rel="stylesheet" href="style.css"></head>\n<body><h1>🎮 ${title}</h1><p>النتيجة: <b id="score">0</b> — الأسهم أو WASD للحركة</p><canvas id="game" width="480" height="480"></canvas><script src="game.js"></script></body></html>\n` },
        { path: 'style.css', content: 'body{font-family:sans-serif;background:#12121c;color:#fff;text-align:center}canvas{background:#1c1c2c;border:2px solid #7c5cff;border-radius:12px}\n' },
        { path: 'game.js', content: `const c=document.getElementById('game'),x=c.getContext('2d');const N=24,S=20;let snake=[{x:12,y:12}],dir={x:1,y:0},food=spawn(),score=0;\nfunction spawn(){return{x:Math.floor(Math.random()*N),y:Math.floor(Math.random()*N)}}\naddEventListener('keydown',e=>{const k=e.key.toLowerCase();if(k==='arrowup'||k==='w')dir={x:0,y:-1};if(k==='arrowdown'||k==='s')dir={x:0,y:1};if(k==='arrowleft'||k==='a')dir={x:-1,y:0};if(k==='arrowright'||k==='d')dir={x:1,y:0};});\nsetInterval(()=>{const h={x:(snake[0].x+dir.x+N)%N,y:(snake[0].y+dir.y+N)%N};if(snake.some(p=>p.x===h.x&&p.y===h.y)){snake=[{x:12,y:12}];score=0;}snake.unshift(h);if(h.x===food.x&&h.y===food.y){score++;food=spawn();}else snake.pop();document.getElementById('score').textContent=score;x.clearRect(0,0,480,480);x.fillStyle='#f43f5e';x.fillRect(food.x*S,food.y*S,S-2,S-2);x.fillStyle='#2dd4bf';snake.forEach(p=>x.fillRect(p.x*S,p.y*S,S-2,S-2));},140);\n` },
        { path: 'README.md', content: `# ${title}\n\nلعبة متصفح — افتح index.html والعب بالأسهم أو WASD.\n` },
      ] };
    }
    if (intent.stack === 'react') {
      return { run: 'npm install && npm run dev', preview: 'preview.html', files: [
        { path: 'package.json', content: JSON.stringify({ name: pkg, version: '1.0.0', type: 'module',
          scripts: { dev: 'vite', build: 'vite build' },
          dependencies: { react: '^18.3.1', 'react-dom': '^18.3.1' },
          devDependencies: { vite: '^5.4.0', '@vitejs/plugin-react': '^4.3.0' } }, null, 2) + '\n' },
        { path: 'vite.config.js', content: "import { defineConfig } from 'vite';\nimport react from '@vitejs/plugin-react';\nexport default defineConfig({ plugins: [react()] });\n" },
        { path: 'index.html', content: `<!DOCTYPE html>\n<html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${title}</title></head><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>\n` },
        { path: 'src/main.jsx', content: "import React from 'react';\nimport { createRoot } from 'react-dom/client';\nimport App from './App.jsx';\nimport './style.css';\ncreateRoot(document.getElementById('root')).render(<App />);\n" },
        { path: 'src/App.jsx', content: `import { useState } from 'react';\nexport default function App() {\n  const [count, setCount] = useState(0);\n  return (<main className="app"><h1>⚛️ ${title}</h1><p>تطبيق React جاهز للتطوير.</p><button onClick={() => setCount(count + 1)}>العداد: {count}</button></main>);\n}\n` },
        { path: 'src/style.css', content: 'body{font-family:sans-serif;background:#12121c;color:#fff}.app{max-width:720px;margin:40px auto;text-align:center}button{background:#7c5cff;color:#fff;border:0;border-radius:999px;padding:10px 22px;cursor:pointer}\n' },
        { path: 'preview.html', content: `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${title}</title><style>body{font-family:sans-serif;background:#12121c;color:#fff;text-align:center;padding:40px}button{background:#7c5cff;color:#fff;border:0;border-radius:999px;padding:10px 22px;cursor:pointer}</style></head><body><div id="root"></div><script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"></script><script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script><script>const{useState}=React;function App(){const[c,setC]=useState(0);return React.createElement('main',null,React.createElement('h1',null,'⚛️ ${title}'),React.createElement('p',null,'معاينة React فورية — المشروع الكامل Vite في الملفات.'),React.createElement('button',{onClick:()=>setC(c+1)},'العداد: '+c));}ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(App));</script></body></html>\n` },
        { path: 'README.md', content: `# ${title}\n\nReact + Vite. التشغيل: \`npm install && npm run dev\`\n` },
      ] };
    }
    if (intent.stack === 'angular') {
      return { run: 'npm install && npm start', preview: 'preview.html', files: [
        { path: 'package.json', content: JSON.stringify({ name: pkg, version: '1.0.0',
          scripts: { start: 'ng serve', build: 'ng build' },
          dependencies: { '@angular/common': '^18.0.0', '@angular/compiler': '^18.0.0', '@angular/core': '^18.0.0', '@angular/platform-browser': '^18.0.0', rxjs: '^7.8.0', tslib: '^2.3.0', 'zone.js': '^0.14.0' },
          devDependencies: { '@angular/cli': '^18.0.0', '@angular/compiler-cli': '^18.0.0', typescript: '^5.4.0' } }, null, 2) + '\n' },
        { path: 'angular.json', content: JSON.stringify({ $schema: './node_modules/@angular/cli/lib/config/schema.json', version: 1, newProjectRoot: 'projects',
          projects: { [pkg]: { projectType: 'application', root: '', sourceRoot: 'src',
            architect: { build: { builder: '@angular-devkit/build-angular:application',
              options: { outputPath: 'dist/' + pkg, index: 'src/index.html', browser: 'src/main.ts', polyfills: ['zone.js'], tsConfig: 'tsconfig.app.json' } },
              serve: { builder: '@angular-devkit/build-angular:dev-server' } } } } }, null, 2) + '\n' },
        { path: 'tsconfig.json', content: JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ES2022', experimentalDecorators: true, moduleResolution: 'bundler' } }, null, 2) + '\n' },
        { path: 'tsconfig.app.json', content: JSON.stringify({ extends: './tsconfig.json', files: ['src/main.ts'] }, null, 2) + '\n' },
        { path: 'src/index.html', content: `<!DOCTYPE html>\n<html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${title}</title><base href="/"></head><body><app-root></app-root></body></html>\n` },
        { path: 'src/main.ts', content: "import { bootstrapApplication } from '@angular/platform-browser';\nimport { AppComponent } from './app/app.component';\nbootstrapApplication(AppComponent).catch((e) => console.error(e));\n" },
        { path: 'src/app/app.component.ts', content: `import { Component } from '@angular/core';\n@Component({ selector: 'app-root', standalone: true, template: \`<main><h1>🅰️ ${title}</h1><p>تطبيق Angular جاهز.</p><button (click)="count = count + 1">العداد: {{ count }}</button></main>\`, styles: ['main{font-family:sans-serif;text-align:center;padding:40px}'] })\nexport class AppComponent { count = 0; }\n` },
        { path: 'preview.html', content: `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${title}</title><style>body{font-family:sans-serif;background:#12121c;color:#fff;text-align:center;padding:40px}button{background:#dd0031;color:#fff;border:0;border-radius:999px;padding:10px 22px;cursor:pointer}</style></head><body><h1>🅰️ ${title}</h1><p>معاينة شكلية — مشروع Angular الكامل في الملفات، شغّله بـ npm start.</p><button onclick="this.textContent='العداد: '+(++window.__c||(window.__c=1))">العداد: 0</button></body></html>\n` },
        { path: 'README.md', content: `# ${title}\n\nAngular. التشغيل: \`npm install && npm start\`\n` },
      ] };
    }
    if (intent.stack === 'node' || intent.stack === 'fullstack') {
      return { run: 'node server.js', preview: 'public/index.html', port: 3000, files: [
        { path: 'package.json', content: JSON.stringify({ name: pkg, version: '1.0.0',
          scripts: { start: 'node server.js', dev: 'node --watch server.js' } }, null, 2) + '\n' },
        { path: 'server.js', content: `const http = require('http');\nconst fs = require('fs');\nconst path = require('path');\nconst server = http.createServer((req, res) => {\n  if (req.url === '/api/hello') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ message: 'أهلا من السيرفر 👋', time: new Date().toISOString() })); }\n  const file = path.join(__dirname, 'public', req.url === '/' ? 'index.html' : req.url);\n  fs.readFile(file, (err, data) => { if (err) { res.writeHead(404); return res.end('404'); } res.writeHead(200, { 'Content-Type': file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8' }); res.end(data); });\n});\nserver.listen(3000, () => console.log('🚀 http://localhost:3000'));\n` },
        { path: 'public/index.html', content: `<!DOCTYPE html>\n<html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${title}</title><link rel="stylesheet" href="style.css"></head>\n<body><main><h1>🟢 ${title}</h1><p>Frontend + Node backend.</p><button id="btn">كلّم الـAPI</button><pre id="out"></pre></main><script src="app.js"></script></body></html>\n` },
        { path: 'public/style.css', content: 'body{font-family:sans-serif;background:#12121c;color:#fff}main{max-width:720px;margin:40px auto;text-align:center}button{background:#2dd4bf;border:0;border-radius:999px;padding:10px 22px;cursor:pointer}\n' },
        { path: 'public/app.js', content: "document.getElementById('btn').onclick = async () => {\n  const r = await fetch('/api/hello');\n  document.getElementById('out').textContent = JSON.stringify(await r.json(), null, 2);\n};\n" },
        { path: 'README.md', content: `# ${title}\n\nNode backend + frontend. التشغيل: \`node server.js\` ثم http://localhost:3000\n` },
      ] };
    }
    if (intent.stack === 'python') {
      return { run: 'python main.py', preview: 'README.md', files: [
        { path: 'main.py', content: '# ' + title + '\n\n\n\ndef main():\n    print("أهلا من ' + title + ' 🐍")\n\n\nif __name__ == "__main__":\n    main()\n' },
        { path: 'requirements.txt', content: '' },
        { path: 'README.md', content: `# ${title}\n\nبرنامج Python. التشغيل: \`python main.py\`\n` },
      ] };
    }
    return { run: null, preview: 'index.html', files: [
      { path: 'index.html', content: `<!DOCTYPE html>\n<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><link rel="stylesheet" href="style.css"></head>\n<body><header><h1>${title}</h1><p>موقع جاهز للتطوير — عدّل المحتوى من index.html</p><button id="cta">ابدأ</button></header><section><h2>المميزات</h2><div class="cards"><article>⚡ سريع</article><article>📱 متجاوب</article><article>🎨 عربي RTL</article></div></section><script src="script.js"></script></body></html>\n` },
      { path: 'style.css', content: '*{box-sizing:border-box}body{font-family:sans-serif;margin:0;background:#12121c;color:#fff}header{text-align:center;padding:64px 20px}button{background:#7c5cff;color:#fff;border:0;border-radius:999px;padding:12px 28px;cursor:pointer;font-size:16px}section{max-width:900px;margin:auto;padding:20px}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px}article{background:#1c1c2c;border-radius:16px;padding:24px;text-align:center}\n' },
      { path: 'script.js', content: "document.getElementById('cta').addEventListener('click', () => alert('أهلا بيك 👋'));\n" },
      { path: 'README.md', content: `# ${title}\n\nموقع ثابت — افتح index.html.\n` },
    ] };
  }

  function validateBrainFiles(files) {
    if (!Array.isArray(files) || !files.length || files.length > 40) return null;
    const out = [];
    for (const f of files) {
      const p = String((f && f.path) || '').replace(/\\/g, '/');
      const content = String((f && f.content) || '');
      if (!p || p.startsWith('/') || p.includes('..') || content.length > 200000) return null;
      out.push({ path: p, content });
    }
    return out;
  }

  return { parseProjectIntent, templateFiles, validateBrainFiles, slug };
});
