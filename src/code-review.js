'use strict';
/* Code review (v0.7.5): Ahmed — detect errors in code he gives in
   any language, clean code on request, run/test it, show problems
   where + «لو عملت كذا هتبقى صح» fix suggestions, apply the fix
   and verify in a loop, with a diff panel. Static diagnostics here
   are deterministic and language-aware; runtime/compiler errors are
   parsed back to line:col; the brain adds deeper fixes in app.js. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoCodeReview = api;
})(typeof window !== 'undefined' ? window : null, function () {
  function issue(severity, line, col, code, en, ar, fixEn, fixAr, auto) {
    return { severity, line: line || 1, col: col || 1, code,
      message: en, messageAr: ar, fix: fixEn, fixAr, auto: Boolean(auto) };
  }
  function stripStrings(line) {
    return line.replace(/'(?:\\.|[^'\\])*'/g, "''")
      .replace(/"(?:\\.|[^"\\])*"/g, '""')
      .replace(/`(?:\\.|[^`\\])*`/g, '``');
  }
  function analyze(langId, code) {
    const lang = String(langId || '').toLowerCase();
    const text = String(code || '');
    /* Blank out multiline comments/strings (keep line numbers) so
       diagnostics never flag code inside them. */
    const blanked = text
      .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
      .replace(/`(?:\\.|[^`\\])*`/g, (m) => m.replace(/[^\n]/g, ' '))
      .replace(/"""[\s\S]*?"""|'''[\s\S]*?'''/g, (m) => m.replace(/[^\n]/g, ' '));
    const lines = blanked.split('\n');
    const rawLines = text.split('\n');
    const out = [];
    const jsLike = ['javascript','typescript','jsx','tsx','java','csharp','cpp','c','go','rust','swift','kotlin','scala','php','dart','groovy'].includes(lang);
    lines.forEach((raw, i) => { const rawOrig = rawLines[i] || raw;
      const n = i + 1;
      const line = stripStrings(raw)
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/, '')
        .replace(/(^|\s)#.*$/, '$1');
      if (/[ \t]+$/.test(rawOrig)) out.push(issue('info', n, rawOrig.length, 'trailing-ws',
        'Trailing whitespace', 'مسافات زايدة في آخر السطر',
        'Remove the trailing spaces', 'شيل المسافات اللي في آخر السطر', true));
      if (rawOrig.length > 140) out.push(issue('info', n, 141, 'long-line',
        'Very long line (' + rawOrig.length + ' chars) — hard to read',
        'سطر طويل جدًا (' + rawOrig.length + ' حرف) صعب يقرأ',
        'Split it into shorter lines', 'قسّمه على سطور أقصر'));
      if (/\b(TODO|FIXME|XXX)\b/.test(raw)) out.push(issue('info', n, raw.search(/\b(TODO|FIXME|XXX)\b/) + 1, 'todo',
        'Unfinished marker left in code', 'علامة شغل غير مكتمل في الكود',
        'Finish it or remove the marker', 'كمّله أو شيل العلامة'));
      if (lang === 'javascript' || lang === 'typescript' || lang === 'jsx' || lang === 'tsx') {
        if (/\bvar\s+\w+/.test(line)) out.push(issue('warn', n, line.search(/\bvar\b/) + 1, 'var',
          'var is function-scoped and hoists — surprising bugs',
          'var نطاقها الدالة كلها وبتعمل لخبطة',
          'Use let (or const if never reassigned) instead of var',
          'استخدم let (أو const لو مش هيتغير) بدل var', true));
        if (/[^=!<>]==[^=]/.test(line)) out.push(issue('warn', n, line.search(/==/) + 1, 'eqeq',
          '== coerces types ("5" == 5 is true)',
          '== بيحوّل الأنواع ("5" == 5 صح)',
          'Use === for exact comparison', 'استخدم === للمقارنة الدقيقة', true));
        if (/\bdebugger\b/.test(line)) out.push(issue('warn', n, line.search(/\bdebugger\b/) + 1, 'debugger',
          'debugger statement left in code', 'أمر debugger متساب في الكود',
          'Remove the debugger statement', 'شيل أمر debugger', true));
        if (/\beval\s*\(/.test(line)) out.push(issue('error', n, line.search(/\beval\b/) + 1, 'eval',
          'eval() runs arbitrary strings — security hole',
          'eval() بيشغّل أي نص — ثغرة أمنية',
          'Parse the data instead (JSON.parse / a real function)',
          'حلّل البيانات بدل كده (JSON.parse أو دالة حقيقية)'));
        if (/\.innerHTML\s*=/.test(line)) out.push(issue('warn', n, line.search(/innerHTML/) + 1, 'innerhtml',
          'innerHTML with untrusted data = XSS risk',
          'innerHTML مع بيانات غير موثوقة = خطر XSS',
          'Use textContent, or sanitize before innerHTML',
          'استخدم textContent أو عقّم قبل innerHTML'));
        if (/catch\s*(\([^)]*\))?\s*\{\s*\}/.test(line)) out.push(issue('warn', n, line.search(/catch/) + 1, 'empty-catch',
          'Empty catch swallows errors silently', 'catch فاضية بتبلع الأخطاء بصمت',
          'Log or handle the error inside catch', 'سجّل الخطأ أو عالجه جوّه catch'));
      }
      if (lang === 'python') {
        if (/^\t/.test(raw) && lines.some((l) => /^ {4}/.test(l))) out.push(issue('error', n, 1, 'mixed-indent',
          'Tabs mixed with spaces — Python raises TabError',
          'تابات مخلوطة بمسافات — بايثون هيدي TabError',
          'Use 4 spaces for every indent level', 'استخدم 4 مسافات لكل مستوى', true));
        if (/^\s*except\s*:/.test(raw)) out.push(issue('warn', n, 1, 'bare-except',
          'Bare except catches everything, even KeyboardInterrupt',
          'except العارية بتمسك كل حاجة حتى إيقاف الكيبورد',
          'Catch a specific exception: except ValueError:',
          'امسك استثناء محدد: except ValueError:'));
        if (/def\s+\w+\([^)]*=\s*(\[\]|\{\})/.test(raw)) out.push(issue('error', n, 1, 'mutable-default',
          'Mutable default argument is shared between calls',
          'القيمة الافتراضية القابلة للتغيير مشتركة بين كل الاستدعاءات',
          'Default to None and create the list/dict inside',
          'خلّيها None واعمل الليست/الديكت جوّه الدالة'));
        if (/\bprint\s*\(/.test(line) && /debug/i.test(raw)) out.push(issue('info', n, 1, 'debug-print',
          'Debug print left in code', 'طباعة تجريبية متسابة',
          'Remove it or use logging', 'شيلها أو استخدم logging'));
      }
      if (lang === 'sql' && /\bSELECT\s+\*/i.test(raw)) out.push(issue('warn', n, raw.search(/SELECT/i) + 1, 'select-star',
        'SELECT * fetches every column — slow and fragile',
        'SELECT * بيجيب كل الأعمدة — بطيء وهش',
        'Name the columns you actually need', 'سمّي الأعمدة اللي محتاجها بس'));
      if ((lang === 'c' || lang === 'cpp') && /\b(gets|strcpy|strcat|sprintf)\s*\(/.test(line)) {
        out.push(issue('error', n, 1, 'unsafe-c',
          'Unsafe C function — buffer overflow risk', 'دالة C غير آمنة — خطر تجاوز الذاكرة',
          'Use the bounded version (fgets/strncpy/snprintf)',
          'استخدم النسخة المحدودة (fgets/strncpy/snprintf)'));
      }
      if (lang === 'php' && /\$_(GET|POST|REQUEST)\b/.test(line) && /\becho\b/.test(line)) {
        out.push(issue('error', n, 1, 'php-xss',
          'Echoing user input directly = XSS', 'طباعة مدخل المستخدم مباشرة = XSS',
          'Wrap with htmlspecialchars(..., ENT_QUOTES)',
          'غلّفه بـ htmlspecialchars(..., ENT_QUOTES)'));
      }
      if (lang === 'java' && /System\.out\.println/.test(line)) out.push(issue('info', n, 1, 'sysout',
        'Debug print to stdout', 'طباعة تجريبية',
        'Use a logger in real code', 'استخدم logger في الكود الحقيقي'));
    });
    /* Balanced delimiters (strings stripped) — catches the classic
       missing-brace class of errors in any brace language. */
    if (jsLike || ['php','css','scss','json','rust'].includes(lang)) {
      const pairs = { '{': '}', '(': ')', '[': ']' };
      const stack = [];
      lines.forEach((raw, i) => { const rawOrig = rawLines[i] || raw;
        const line = stripStrings(raw).replace(/\/\/.*$/, '')
          .replace(/\/(?:\\.|[^/\\\n])+\/[gimsuy]*/g, '/re/');
        for (let c = 0; c < line.length; c += 1) {
          const ch = line[c];
          if (pairs[ch]) stack.push({ ch, line: i + 1, col: c + 1 });
          else if (ch === '}' || ch === ')' || ch === ']') {
            const top = stack.pop();
            if (!top || pairs[top.ch] !== ch) {
              out.push(issue('error', i + 1, c + 1, 'unbalanced',
                'Closing ' + ch + ' has no matching opener',
                'القوس ' + ch + ' مالوش فتحة مقابلة',
                'Remove it or add the missing opener before',
                'شيله أو ضيف الفتحة الناقصة قبله'));
            }
          }
        }
      });
      for (const open of stack.slice(0, 3)) {
        out.push(issue('error', open.line, open.col, 'unclosed',
          open.ch + ' opened here is never closed',
          'القوس ' + open.ch + ' اتفتح هنا ومتقفلش',
          'Add the matching ' + pairs[open.ch] + ' at the end of the block',
          'ضيف ' + pairs[open.ch] + ' المقابلة في آخر البلوك'));
      }
    }
    if (lang === 'python' && /\bprint\s+[^(]/.test(text)) {
      const n = lines.findIndex((l) => /\bprint\s+[^(]/.test(l)) + 1;
      out.push(issue('error', n, 1, 'py2-print',
        'Python 2 print statement — syntax error in Python 3',
        'print بتاعة بايثون 2 — خطأ في بايثون 3',
        'Use print(...) with parentheses', 'استخدم print(...) بأقواس', true));
    }
    if ((lang === 'c' || lang === 'cpp') && !/\bmain\s*\(/.test(text)) {
      out.push(issue('warn', 1, 1, 'no-main',
        'No main() — this will not link as a program',
        'مفيش main() — مش هيتربط كبرنامج',
        'Add int main() { ... return 0; }', 'ضيف int main() { ... return 0; }'));
    }
    if (lang === 'java' && !/class\s+\w+/.test(text)) {
      out.push(issue('error', 1, 1, 'no-class',
        'Java code needs a class', 'كود جافا محتاج class',
        'Wrap it: public class Main { public static void main(String[] args) { ... } }',
        'غلّفه: public class Main { public static void main(String[] args) { ... } }'));
    }
    const order = { error: 0, warn: 1, info: 2 };
    return out.sort((a, b) => order[a.severity] - order[b.severity] || a.line - b.line);
  }
  /* Parse compiler/runtime output back to a location. */
  function parseRuntimeError(langId, output) {
    const text = String(output || '');
    const patterns = [
      /File "[^"]+", line (\d+)(?:, in (\S+))?/,                    // python
      /([\w./\\-]+\.(?:js|ts|mjs|cjs)):(\d+):(\d+)/,                 // node
      /([\w./\\-]+\.(?:c|cc|cpp|cxx|h|hpp|rs|go|java|kt|scala|swift|cs|fs|d|nim|zig|cr|pas|f90)):(\d+):(\d+)/,
      /([\w./\\-]+\.(?:rb|php|pl|lua|exs?|erl|hs|ml|jl|r|groovy|dart)):(\d+)(?::(\d+))?/,
      /line (\d+)(?:, column (\d+))?/i,
      /:(\d+):(\d+):\s*(?:error|fatal)/i,
      /:(\d+):\s*(?:error|syntax error)/i,
    ];
    const pyFrames = [...text.matchAll(/File "[^"]+", line (\d+)/g)];
    if (pyFrames.length) {
      const last = pyFrames[pyFrames.length - 1];
      const firstLine = text.split('\n').filter(Boolean).pop() || '';
      return { line: Number(last[1]), col: 1, message: String(firstLine).slice(0, 300) };
    }
    for (const re of patterns) {
      const m = re.exec(text);
      if (!m) continue;
      const nums = m.slice(1).filter((x) => x && /^\d+$/.test(x)).map(Number);
      if (nums.length) {
        const firstLine = text.split('\n').find((l) => /error|exception|traceback/i.test(l)) || text.split('\n')[0];
        return { line: nums[0], col: nums[1] || 1, message: String(firstLine || '').slice(0, 300) };
      }
    }
    return null;
  }
  /* Safe automatic clean: never rewrites inside strings. */
  function cleanCode(langId, code) {
    const lang = String(langId || '').toLowerCase();
    /* Mask multiline templates / regex / triple-quoted strings
       across the WHOLE text first: clean must never change semantics. */
    const protectedParts = [];
    const protect = (re) => (m) => {
      protectedParts.push(m);
      return '\u0001' + (protectedParts.length - 1) + '\u0002'
        + '\n\u0005'.repeat((m.match(/\n/g) || []).length);
    };
    let whole = String(code || '').replace(/\r\n/g, '\n');
    if (lang === 'python') {
      whole = whole.replace(/"""[\s\S]*?"""|'''[\s\S]*?'''/g, protect());
    } else {
      whole = whole.replace(/`(?:\\.|[^`\\])*`/g, protect())
        .replace(/\/(?:\\.|[^/\\\n])+\/[gimsuy]*/g, (m, off, str) => {
          const before = str.slice(0, off).trimEnd();
          return /[=(:,[!&|?{};]$/.test(before) || before === '' || /\b(?:return|case|typeof|throw|else|in|of|yield|await)$/.test(before) || before.endsWith('=>') ? protect()(m) : m;
        });
    }
    let lines = whole.split('\n')
      .map((l) => l.replace(/[ \t]+$/, ''));
    if (lang === 'python') {
      lines = lines.map((l) => l.replace(/^\t+/, (t) => '    '.repeat(t.length))
        .replace(/^(\s*)print\s+(?!\()(.+)$/, '$1print($2)'));
    }
    if (['javascript','typescript','jsx','tsx'].includes(lang)) {
      lines = lines.map((l) => {
        /* Protect string literals: clean must never change semantics. */
        const strings = [];
        const masked = l.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g,
          (m) => { strings.push(m); return '\u0003' + (strings.length - 1) + '\u0004'; });
        const cleaned = masked.replace(/(^|[;{]\s*)var\s+/g, '$1let ')
          .replace(/([^=!<>])==([^=])/g, '$1===$2')
          .replace(/^\s*debugger;?\s*$/, '');
        return cleaned.replace(/\u0003(\d+)\u0004/g, (_, i) => strings[Number(i)]);
      });
    }
    const out = [];
    let blanks = 0;
    for (const l of lines) {
      if (!l.trim()) { blanks += 1; if (blanks > 2) continue; } else blanks = 0;
      out.push(l);
    }
    while (out.length && !out[out.length - 1].trim()) out.pop();
    return out.join('\n').replace(/\u0001(\d+)\u0002((?:\n\u0005)*)/g,
      (_, i) => protectedParts[Number(i)]) + '\n';
  }
  /* Line diff (LCS) for the review panel. */
  function diffLines(before, after) {
    const a = String(before || '').split('\n');
    const b = String(after || '').split('\n');
    const m = a.length; const n = b.length;
    if (m * n > 400000) { // too big: coarse replace view
      return [...a.map((text) => ({ type: 'del', text })),
        ...b.map((text) => ({ type: 'add', text }))];
    }
    const dp = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
    for (let i = m - 1; i >= 0; i -= 1) {
      for (let j = n - 1; j >= 0; j -= 1) {
        dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const ops = []; let i = 0; let j = 0;
    while (i < m && j < n) {
      if (a[i] === b[j]) { ops.push({ type: 'same', text: a[i], line: i + 1 }); i += 1; j += 1; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push({ type: 'del', text: a[i], line: i + 1 }); i += 1; }
      else { ops.push({ type: 'add', text: b[j], line: j + 1 }); j += 1; }
    }
    while (i < m) { ops.push({ type: 'del', text: a[i], line: i + 1 }); i += 1; }
    while (j < n) { ops.push({ type: 'add', text: b[j], line: j + 1 }); j += 1; }
    return ops;
  }
  function wantsClean(text) {
    return /(نضف|نظف|نضّف|نظّف|clean|refactor|حسّن|حسن)[^.\n]{0,30}(الكود|code)/i.test(String(text || ''))
      || /(الكود|code)[^.\n]{0,30}(نضف|نظف|clean|refactor)/i.test(String(text || ''))
      || /clean code/i.test(String(text || ''));
  }
  function wantsReview(text) {
    return /(راجع|راجعه|اكشف|شوف|فيه|في)[^.\n]{0,30}(أخطاء|اخطاء|غلط|مشاكل|الكود)/i.test(String(text || ''))
      || /(review|check|find|detect)\b[^.\n]{0,30}(errors?|bugs?|problems?|code)/i.test(String(text || ''))
      || /(صلح|صلّح|fix)[^.\n]{0,20}(الكود|code|الأخطاء|الاخطاء)/i.test(String(text || ''));
  }
  function runtimeIssue(result) {
    const loc = parseRuntimeError('', (result.output || '') + '\n' + (result.error || ''));
    const first = String(result.error || '').split('\n')[0].slice(0, 240);
    return issue('error', loc ? loc.line : 1, loc ? loc.col : 1, 'runtime',
      'Run failed: ' + first, 'التشغيل فشل: ' + first,
      'Fix this line and rerun to verify', 'صلّح السطر ده وشغّل تاني للتأكد');
  }
  function guidanceIssue(guidance) {
    return issue('info', 1, 1, 'runtime-missing', guidance, guidance,
      'Install the runtime, or use Docker/WSL/online from the Run dialog',
      'ثبّت بيئة التشغيل، أو استخدم Docker/WSL/الأونلاين من نافذة التشغيل');
  }
  return { analyze, parseRuntimeError, cleanCode, diffLines, wantsClean, wantsReview,
    runtimeIssue, guidanceIssue };
});
