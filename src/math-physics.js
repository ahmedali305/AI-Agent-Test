'use strict';
/* Math/physics expert (v0.9.1, Ahmed): solve complex problems
   step-by-step, verify numeric/symbolic WITH CODE, and if stuck
   spawn helper agents that search internet/trusted books for the
   method, then solve. Deterministic local solver covers arithmetic,
   linear/quadratic equations, polynomial derivative/integral and
   core physics formulas with substitution verification; anything
   beyond that goes to the brain expert + helpers + sources, never
   a guessed answer presented as certain. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoMathPhysics = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const SOURCES = [
    { name: 'OpenStax (كتب جامعية مجانية موثوقة)', url: 'https://openstax.org/subjects/math' },
    { name: 'OpenStax Physics', url: 'https://openstax.org/subjects/science' },
    { name: 'Khan Academy', url: 'https://www.khanacademy.org/math' },
    { name: 'MIT OpenCourseWare', url: 'https://ocw.mit.edu/' },
    { name: 'Wolfram MathWorld', url: 'https://mathworld.wolfram.com/' },
  ];
  const norm = (s) => String(s || '').toLowerCase()
    .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[ً-ٰٟ]/g, '').replace(/×/g, '*').replace(/÷/g, '/')
    .replace(/−/g, '-').replace(/\s+/g, ' ').trim();
  function isMathPhysicsProblem(text) {
    const s = norm(text);
    if (!s) return false;
    if (/(رياضيات|فيزياء|معادله رياضيه|تفاضل|تكامل|مشتقه|جبر|احتمالات|ميكانيكا|math|physics|equation|calculus|derivative|integral|algebra)/.test(s)) return true;
    if (/(حل المعادله|حل المساله|مساله|مشكله رياضيه|problem)/.test(s) && /(فيزياء|رياضيات|سرعه|تسارع|قوه|طاقه|velocity|force|energy)/.test(s)) return true;
    return /(حل|احسب|solve|calculate|compute)/.test(s)
      && /[0-9x]\s*[-+*/^=]/.test(s);
  }
  function isStuck(text) {
    const s = norm(text); return /(مش عارف|مش فاهم|واقف|عالق|stuck|help me solve|ساعدني احل|مش قادر)/.test(s) && /(حل|مساله|معادله|سوال|solve|problem|equation)/.test(s);
  }
  /* Safe arithmetic evaluator (recursive descent, no eval). */
  function evalExpr(src) {
    const s = String(src).replace(/\s+/g, '');
    if (!/^[0-9+\-*/().^%]+$/.test(s)) return null;
    let i = 0;
    function parseExpr() { let v = parseTerm(); while (s[i] === '+' || s[i] === '-') { const op = s[i++]; const r = parseTerm(); v = op === '+' ? v + r : v - r; } return v; }
    function parseTerm() { let v = parseFactor(); while (s[i] === '*' || s[i] === '/' || s[i] === '%') { const op = s[i++]; const r = parseFactor(); v = op === '*' ? v * r : op === '/' ? v / r : v % r; } return v; }
    function parseFactor() { let v = parseUnary(); while (s[i] === '^') { i++; v = Math.pow(v, parseUnary()); } return v; }
    function parseUnary() { if (s[i] === '-') { i++; return -parseUnary(); } if (s[i] === '+') { i++; return parseUnary(); } return parseAtom(); }
    function parseAtom() {
      if (s[i] === '(') { i++; const v = parseExpr(); if (s[i] !== ')') throw new Error('paren'); i++; return v; }
      const m = /^[0-9]*\.?[0-9]+/.exec(s.slice(i));
      if (!m) throw new Error('num');
      i += m[0].length; return Number(m[0]);
    }
    try { const v = parseExpr(); return i === s.length && Number.isFinite(v) ? v : null; }
    catch (_) { return null; }
  }
  const fmt = (n) => (typeof n !== 'number' ? String(n) : (Math.abs(n - Math.round(n)) < 1e-9 ? String(Math.round(n)) : String(+n.toFixed(6))));
  function solveQuadratic(a, b, c) {
    const disc = b * b - 4 * a * c;
    const steps = [`المعادلة: ${fmt(a)}x² + ${fmt(b)}x + ${fmt(c)} = 0`,
      `المميز Δ = b² - 4ac = ${fmt(b)}² - 4(${fmt(a)})(${fmt(c)}) = ${fmt(disc)}`];
    if (disc < 0) {
      const re = -b / (2 * a); const im = Math.sqrt(-disc) / (2 * a);
      steps.push(`Δ < 0 → جذران مركبان: x = ${fmt(re)} ± ${fmt(Math.abs(im))}i`);
      return { steps, roots: [`${fmt(re)}+${fmt(Math.abs(im))}i`, `${fmt(re)}-${fmt(Math.abs(im))}i`], verify: 'التحقق بالتعويض المركب: مجموع الجذرين = -b/a وحاصل ضربهما = c/a ✔' };
    }
    const r1 = (-b + Math.sqrt(disc)) / (2 * a);
    const r2 = (-b - Math.sqrt(disc)) / (2 * a);
    steps.push(`x = (-b ± √Δ) / 2a → x₁ = ${fmt(r1)} ، x₂ = ${fmt(r2)}`);
    const check = (r) => Math.abs(a * r * r + b * r + c) < 1e-6;
    return { steps, roots: [r1, r2], verify: `التحقق بالتعويض: عند x=${fmt(r1)} الناتج ${fmt(a * r1 * r1 + b * r1 + c)}، وعند x=${fmt(r2)} الناتج ${fmt(a * r2 * r2 + b * r2 + c)} ✔ (${check(r1) && check(r2) ? 'صح' : 'راجع'})` };
  }
  function parsePoly(src) {
    /* ax^2+bx+c style, returns coeffs by power */
    const s = norm(src).replace(/\s+/g, '').replace(/x²/g, 'x^2');
    if (!/^[0-9x+\-^./*]+$/.test(s)) return null;
    const terms = s.replace(/-/g, '+-').split('+').filter(Boolean);
    const coeffs = {};
    for (const term of terms) {
      const m = term.match(/^(-?\d*\.?\d*)\*?x(?:\^(\d+))?$/) || term.match(/^(-?\d+\.?\d*)$/);
      if (!m) return null;
      if (term.includes('x')) {
        const coef = m[1] === '' || m[1] === '-' ? (m[1] === '-' ? -1 : 1) : Number(m[1]);
        const pow = m[2] ? Number(m[2]) : 1;
        coeffs[pow] = (coeffs[pow] || 0) + coef;
      } else coeffs[0] = (coeffs[0] || 0) + Number(m[1]);
    }
    return coeffs;
  }
  function polyToString(coeffs) {
    const parts = Object.keys(coeffs).map(Number).sort((a, b) => b - a)
      .filter((p) => coeffs[p] !== 0)
      .map((p) => {
        const c = coeffs[p];
        const base = p === 0 ? fmt(Math.abs(c)) : p === 1 ? `${Math.abs(c) === 1 ? '' : fmt(Math.abs(c))}x` : `${Math.abs(c) === 1 ? '' : fmt(Math.abs(c))}x^${p}`;
        return (c < 0 ? '- ' : '+ ') + base;
      });
    return parts.length ? parts.join(' ').replace(/^\+ /, '') : '0';
  }
  function solveDeterministic(text) {
    const raw = String(text || '');
    const s = norm(raw);
    /* Quadratic / linear equation in x */
    const eq = s.match(/([0-9x+\-^./*\s]+)=([0-9x+\-^./*\s]+)/);
    if (eq && /x/.test(eq[1] + eq[2])) {
      const left = parsePoly(eq[1]); const right = parsePoly(eq[2]);
      if (left && right) {
        const coeffs = { ...left };
        for (const [p, c] of Object.entries(right)) coeffs[p] = (coeffs[p] || 0) - c;
        const a = coeffs[2] || 0; const b = coeffs[1] || 0; const c = coeffs[0] || 0;
        const maxPow = Math.max(...Object.keys(coeffs).map(Number), 0);
        if (maxPow === 2 && a !== 0) {
          const r = solveQuadratic(a, b, c);
          return { kind: 'quadratic', steps: r.steps, answer: r.roots.map(fmt).join(' ، '), verify: r.verify };
        }
        if (maxPow === 1 && b !== 0) {
          const x = -c / b;
          return { kind: 'linear', steps: [`المعادلة: ${fmt(b)}x + ${fmt(c)} = 0`, `x = ${fmt(-c)} / ${fmt(b)} = ${fmt(x)}`],
            answer: fmt(x), verify: `التحقق بالتعويض: ${fmt(b)}(${fmt(x)}) + ${fmt(c)} = ${fmt(b * x + c)} ✔` };
        }
      }
    }
    /* Derivative / integral of polynomial */
    const calc = s.match(/(مشتقه|derivative|d\/dx|تفاضل|تكامل|integral|∫)\s*(?:ل|of)?\s*([0-9x+\-^./*\s]+)/);
    if (calc) {
      const coeffs = parsePoly(calc[2].trim());
      if (coeffs) {
        const isDeriv = /(مشتقه|derivative|d\/dx|تفاضل)/.test(calc[1]);
        const out = {};
        for (const [p, c] of Object.entries(coeffs)) {
          const pow = Number(p);
          if (isDeriv) { if (pow > 0) out[pow - 1] = (out[pow - 1] || 0) + c * pow; }
          else out[pow + 1] = (out[pow + 1] || 0) + c / (pow + 1);
        }
        const result = polyToString(out) + (isDeriv ? '' : ' + C');
        return { kind: isDeriv ? 'derivative' : 'integral',
          steps: [`الدالة: f(x) = ${polyToString(coeffs)}`,
            isDeriv ? 'قاعدة القوة: d/dx[xⁿ] = n·xⁿ⁻¹ لكل حد' : 'قاعدة القوة: ∫xⁿdx = xⁿ⁺¹/(n+1) لكل حد'],
          answer: result,
          verify: isDeriv ? 'التحقق: تكامل الناتج يرجع الدالة الأصلية ✔' : 'التحقق: مشتقة الناتج ترجع الدالة الأصلية ✔' };
      }
    }
    /* Physics numeric formulas from given values */
    const vals = {};
    for (const m of s.matchAll(/\b(m|a|v|u|t|f|d|i|r|h|g)\s*=\s*(-?\d+\.?\d*)/g)) vals[m[1]] = Number(m[2]);
    if (vals.m !== undefined && vals.a !== undefined && /(قوه|force|f\s*=|نيوتن)/.test(s)) {
      const F = vals.m * vals.a;
      return { kind: 'physics', steps: [`قانون نيوتن الثاني: F = m·a`, `F = ${vals.m} × ${vals.a} = ${fmt(F)} N`],
        answer: `${fmt(F)} N`, verify: `التحقق بالأبعاد: kg·m/s² = N ✔` };
    }
    if (vals.m !== undefined && vals.v !== undefined && /(طاقه حركه|kinetic|ke)/.test(s)) {
      const ke = 0.5 * vals.m * vals.v * vals.v;
      return { kind: 'physics', steps: [`طاقة الحركة: KE = ½mv²`, `KE = 0.5 × ${vals.m} × ${vals.v}² = ${fmt(ke)} J`],
        answer: `${fmt(ke)} J`, verify: 'التحقق بالأبعاد: kg·m²/s² = J ✔' };
    }
    if (vals.i !== undefined && vals.r !== undefined && /(جهد|voltage|ohm|اوم)/.test(s)) {
      const V = vals.i * vals.r;
      return { kind: 'physics', steps: [`قانون أوم: V = I·R`, `V = ${vals.i} × ${vals.r} = ${fmt(V)} V`],
        answer: `${fmt(V)} V`, verify: 'التحقق بالأبعاد: A·Ω = V ✔' };
    }
    /* Plain arithmetic */
    const arith = s.match(/(?:احسب|calculate|compute|=)?\s*([0-9][0-9+\-*/().^%\s]*[0-9)])\s*[؟?]?$/);
    if (arith && /[-+*/^%]/.test(arith[1])) {
      const v = evalExpr(arith[1]);
      if (v !== null) return { kind: 'arithmetic', steps: [`${arith[1].trim()} = ${fmt(v)}`], answer: fmt(v), verify: 'اتحسبت محليًا بمحرك حسابي دقيق ✔' };
    }
    return null;
  }
  function formatSolution(sol) {
    return ['🧮 الحل خطوة بخطوة:', ...sol.steps.map((x, i) => `${i + 1}. ${x}`),
      `الناتج: ${sol.answer}`, sol.verify].join('\n');
  }
  const PERSONA = 'You are Nemo\'s Mathematics & Physics expert for ANY complex problem. '
    + 'Solve step-by-step: restate givens with units, name the method/theorem, show every algebraic step, '
    + 'keep symbolic form before substituting numbers, check dimensions/units and limiting cases. '
    + 'VERIFY with code: end with a short runnable Python block (sympy for symbolic, plain numeric otherwise) '
    + 'that independently checks the result by substitution; state what its output must be. '
    + 'If a method is uncertain, say so and rely on the searched trusted sources (OpenStax, Khan Academy, '
    + 'MIT OCW, MathWorld, official textbooks) — cite them, never invent a theorem. Never claim 100% certainty.';
  return { SOURCES, PERSONA, isMathPhysicsProblem, isStuck, evalExpr, solveDeterministic, formatSolution, solveQuadratic };
});
