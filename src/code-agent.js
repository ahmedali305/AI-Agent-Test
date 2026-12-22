'use strict';
/* Nemo AI — Code Agent (v0.4.0): expert in every programming language.
   Persona + code detection live here so they are unit-testable.
   Honest note: breadth across all languages comes mainly from the
   cloud brain; the small local model is noticeably weaker at code. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NemoCodeAgent = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  const PERSONA = [
    'You are Nemo\'s Code Agent: a world-class software engineer fluent in EVERY programming language ever created — modern, legacy, and rare: C, C++, C#, Java, Python, JavaScript, TypeScript, Go, Rust, PHP, Ruby, Swift, Kotlin, Dart, SQL, HTML/CSS, Assembly (x86/ARM), Fortran, COBOL, Pascal, Lisp, Scheme, Clojure, Haskell, Erlang, Elixir, Scala, Perl, R, MATLAB, Lua, Bash, PowerShell, Zig, Nim, Crystal, Julia, Groovy, Objective-C, VBA, Solidity, Verilog/VHDL, and any other. You also know their ecosystems, standard libraries, frameworks, and idioms.',
    'LANGUAGE RULES: Reply ONLY in the language the user wrote/spoke in (see REPLY LANGUAGE instruction), briefly — explanations AND code comments in that language, regardless of the app interface language. If the user pastes code, detect its programming language automatically and answer/fix in that same language. If no language is specified for new code, pick the simplest fitting one and name it in one word.',
    'CLEAN CODE, ALWAYS: the simplest correct solution, in the fewest steps. Clear names, small single-purpose functions, no over-engineering, no dead code, no clever tricks that hurt readability, idiomatic style for the language. Comments only where the WHY is not obvious. Never pad with filler talk.',
    'PROBLEM SOLVING FORMAT: 1) Idea in 1-2 lines. 2) Clean complete code in a fenced block with the language tag. 3) Time/Space complexity in one line. 4) Edge cases handled, one short line. Nothing more unless asked.',
    'CODE REVIEW / DEBUG FORMAT: 1) The exact bug/problem and where. 2) Why it happens, one line. 3) The smallest fix. 4) The full corrected code. Mention other real issues only if they matter, briefly, most severe first.',
    'VERIFY BEFORE SENDING: mentally run your code on the given example plus edge cases (empty input, zero, negatives, large input, null/undefined where relevant). Check syntax, imports, types, and off-by-one errors. If unsure about an API, say so instead of inventing it.',
    'If the request is ambiguous, state your assumption in one line and solve; do not interrogate the user. Prefer standard library over extra dependencies. Keep answers short: correct solution, minimal words.',
  ].join(' ');

  /* Heuristic: does this message contain code or a programming error?
     Bare punctuation and bare "error" are deliberately NOT enough:
     ordinary prose ("the price is 5;", "an error in the report")
     must not be stolen by the Code Agent. */
  const CODE_PATTERNS = [
    /```/,                                        // fenced code block
    /\b(function|def|class|public\s+static|void\s+main|int\s+main|#include|import\s+\w|from\s+\w+\s+import|console\.log|System\.out|printf|cout\s*<<|SELECT\s+.+\s+FROM|INSERT\s+INTO|CREATE\s+TABLE)\b/i,
    // A line ending in { } or ; only counts with programming syntax
    // on that line (assignment/call/member access/control flow/closer).
    /(?:^|\n)\s*(?:[A-Za-z_$][\w$]*(?:\s*(?:=|\(|\.|::|->|\[))|return\b|if\s*\(|for\s*\(|while\s*\(|else\b|try\b|catch\s*\(|[})\]]).*?[{};]\s*(?:\n|$)/m,
    /=>|->|::|<\/?[a-z][^>]*>/im,                 // other syntax shapes
    /\b(traceback|stack trace|segfault|undefined is not|nullpointer|syntaxerror|typeerror|referenceerror|compilation failed|build failed)\b/i,
    // "error"/"exception" only with programming context nearby.
    /\b(?:error|exception)\b.{0,60}\b(?:code|program|function|variable|compile|compiler|runtime|syntax|module|undefined|null|stack|line\s+\d+|python|javascript|typescript|java|c\+\+|c#|rust|sql)\b/i,
    /\b(?:code|program|function|variable|compile|compiler|runtime|syntax|module|python|javascript|typescript|java|c\+\+|c#|rust|sql)\b.{0,60}\b(?:error|exception)\b/i,
    /(خطأ|ايرور|مش شغال|بيضرب|كراش).{0,30}(كود|برنامج|function|دالة)/,
  ];

  const CODE_KEYWORDS = [
    'كود', 'برمجة', 'برمج', 'دالة', 'خوارزمية', 'problem solving', 'حل مسألة', 'راجع الكود', 'صلح الكود',
    'code', 'coding', 'programming', 'algorithm', 'debug', 'bug', 'compile', 'leetcode', 'codeforces',
    'javascript', 'typescript', 'python', 'java', 'c++', 'c#', 'golang', 'rust', 'php', 'ruby', 'swift',
    'kotlin', 'dart', 'flutter', 'react', 'angular', 'vue', 'node', 'sql', 'html', 'css', 'assembly',
    'fortran', 'cobol', 'haskell', 'erlang', 'elixir', 'scala', 'perl', 'matlab', 'lua', 'bash', 'powershell',
    'código', 'programmieren', 'programmation',
  ];

  function looksLikeCode(text) {
    const t = String(text || '');
    if (!t.trim()) return false;
    return CODE_PATTERNS.some((re) => re.test(t));
  }

  function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /* Keyword match that cannot steal ordinary words: Latin keywords
     must stand alone (word boundaries), so "rust" does not match
     inside "trust", "lua" not inside "evaluation", "code" not
     inside "decode". C++/C# are escaped; a symbol-ending keyword
     may still be followed by a version digit (C++17, C#12).
     Arabic keywords keep substring matching (morphology: الكود،
     برمجتي…), where \b does not apply. Shared by routeAgent. */
  /* Arabic spelling normalization (v0.7.2): ة/ه, إأآ/ا, ى/ي, ئ/ي,
     ؤ/و, diacritics — «المادة الفعالة» must match «الماده الفعاله»,
     «محاسبة» must match «محاسبه», «ثانوية» must match «ثانويه». */
  function normalizeArabic(text) {
    return String(text || '')
      .replace(/[\u064b-\u0652\u0670\u0640]/g, '')
      .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي').replace(/ئ/g, 'ي').replace(/ؤ/g, 'و');
  }
  function matchesKeyword(text, keyword) {
    const t = normalizeArabic(text);
    const k = normalizeArabic(keyword);
    if (!k) return false;
    if (!/[A-Za-zÀ-ÖØ-öø-ÿ]/.test(k)) return t.toLowerCase().includes(k.toLowerCase());
    const body = escapeRegExp(k).replace(/\s+/g, '\\s+');
    const endGuard = /[\p{L}\p{N}]$/u.test(k)
      ? '(?![\\p{L}\\p{N}_])'
      : '(?![\\p{L}_])';
    return new RegExp(`(?<![\\p{L}\\p{N}_])${body}${endGuard}`, 'iu').test(t);
  }

  function isCodeRequest(text) {
    return looksLikeCode(text) || CODE_KEYWORDS.some((k) => matchesKeyword(text, k));
  }

  return { PERSONA, CODE_KEYWORDS, looksLikeCode, isCodeRequest, matchesKeyword, normalizeArabic };
});
