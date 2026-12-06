/* Мини-CAS: разбор выражения, упрощение, производные любого порядка, вывод в HTML.
   Без зависимостей. Переменная — x. */
(function (root) {
  'use strict';
  const big = BigInt;

  /* ---------- рациональные числа ---------- */
  function gcd(a, b) { if (a < 0n) a = -a; if (b < 0n) b = -b; while (b) { const t = a % b; a = b; b = t; } return a; }
  function N(p, q) {
    p = big(p); q = q === undefined ? 1n : big(q);
    if (q === 0n) throw new Error('Деление на ноль');
    if (q < 0n) { p = -p; q = -q; }
    const g = gcd(p, q) || 1n;
    return { t: 'num', p: p / g, q: q / g };
  }
  const ZERO = N(0), ONE = N(1), MONE = N(-1), HALF = N(1, 2);
  const X = { t: 'var' };
  const CE = { t: 'const', name: 'e' }, CPI = { t: 'const', name: 'pi' };
  const ADD = a => ({ t: 'add', a }), MUL = a => ({ t: 'mul', a });
  const POW = (b, e) => ({ t: 'pow', b, e }), FN = (f, u) => ({ t: 'fn', f, u });
  const isNum = n => n.t === 'num';
  const isInt = n => n.t === 'num' && n.q === 1n;
  const isVal = (n, v) => n.t === 'num' && n.q === 1n && n.p === big(v);
  const nadd = (a, b) => N(a.p * b.q + b.p * a.q, a.q * b.q);
  const nmul = (a, b) => N(a.p * b.p, a.q * b.q);
  const nneg = a => N(-a.p, a.q);

  /* ---------- разбор ---------- */
  const FUNCS = {
    sin: 'sin', cos: 'cos', tan: 'tan', tg: 'tan', cot: 'cot', ctg: 'cot', ln: 'ln', log: 'ln', exp: 'exp',
    sqrt: 'sqrt', arcsin: 'arcsin', asin: 'arcsin', arccos: 'arccos', acos: 'arccos', arctan: 'arctan',
    atan: 'arctan', arctg: 'arctan', arccot: 'arccot', arcctg: 'arccot', sinh: 'sinh', sh: 'sinh',
    cosh: 'cosh', ch: 'cosh', tanh: 'tanh', th: 'tanh'
  };
  const IDS = Object.keys(FUNCS).concat(['x', 'e', 'pi']).sort((a, b) => b.length - a.length);

  function tokenize(src) {
    const s = String(src).toLowerCase()
      .replace(/\s+/g, '')
      .replace(/[−–—]/g, '-').replace(/[×·*]/g, '*').replace(/[÷:]/g, '/')
      .replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/,/g, '.')
      .replace(/х/g, 'x'); // кириллическая «х»
    const toks = []; let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (/[0-9.]/.test(ch)) {
        let j = i; while (j < s.length && /[0-9]/.test(s[j])) j++;
        const intPart = s.slice(i, j); let frac = '';
        if (s[j] === '.') { j++; const st = j; while (j < s.length && /[0-9]/.test(s[j])) j++; frac = s.slice(st, j); }
        if (intPart === '' && frac === '') throw new Error('Лишняя точка');
        toks.push({ k: 'num', v: N(big((intPart || '0') + frac), big(10) ** big(frac.length)) });
        i = j;
      } else if (/[a-z]/.test(ch)) {
        let j = i; while (j < s.length && /[a-z]/.test(s[j])) j++;
        let w = s.slice(i, j);
        while (w) {
          const id = IDS.find(n => w.startsWith(n));
          if (!id) throw new Error('Не понял «' + w + '»');
          toks.push({ k: 'id', v: id }); w = w.slice(id.length);
        }
        i = j;
      } else if ('+-*/^()'.includes(ch)) { toks.push({ k: 'op', v: ch }); i++; }
      else throw new Error('Символ «' + ch + '» не поддерживается');
    }
    return toks;
  }

  function parse(src) {
    const toks = tokenize(src);
    if (!toks.length) throw new Error('Введите выражение');
    let open = 0;
    for (const t of toks) if (t.k === 'op') { if (t.v === '(') open++; else if (t.v === ')') open--; if (open < 0) throw new Error('Лишняя )'); }
    while (open-- > 0) toks.push({ k: 'op', v: ')' });
    let i = 0;
    const peek = () => toks[i], next = () => toks[i++];
    const isOp = v => peek() && peek().k === 'op' && peek().v === v;
    const starts = t => t && (t.k === 'num' || t.k === 'id' || (t.k === 'op' && t.v === '('));
    function expr() {
      const parts = [term()];
      while (isOp('+') || isOp('-')) { const op = next().v; const t = term(); parts.push(op === '-' ? MUL([MONE, t]) : t); }
      return parts.length === 1 ? parts[0] : ADD(parts);
    }
    function term() {
      const f = [unary()];
      for (;;) {
        if (isOp('*')) { next(); f.push(unary()); }
        else if (isOp('/')) { next(); f.push(POW(unary(), MONE)); }
        else if (starts(peek())) f.push(power());
        else break;
      }
      return f.length === 1 ? f[0] : MUL(f);
    }
    function unary() {
      if (isOp('-')) { next(); return MUL([MONE, unary()]); }
      if (isOp('+')) { next(); return unary(); }
      return power();
    }
    function power() {
      const b = atom();
      if (isOp('^')) { next(); const e = unary(); return (b.t === 'const' && b.name === 'e') ? FN('exp', e) : POW(b, e); }
      return b;
    }
    function close() { if (isOp(')')) next(); else throw new Error('Нет закрывающей )'); }
    function atom() {
      const t = next();
      if (!t) throw new Error('Выражение оборвано');
      if (t.k === 'num') return t.v;
      if (t.k === 'op') {
        if (t.v === '(') { const e = expr(); close(); return e; }
        throw new Error('Неожиданный знак «' + t.v + '»');
      }
      if (t.v === 'x') return X;
      if (t.v === 'e') return CE;
      if (t.v === 'pi') return CPI;
      const name = FUNCS[t.v];
      let pw = null;
      if (isOp('^') && toks[i + 1] && toks[i + 1].k === 'num') { next(); pw = next().v; }
      let arg;
      if (isOp('(')) { next(); arg = expr(); close(); } else arg = unary();
      let node = name === 'sqrt' ? POW(arg, HALF) : FN(name, arg);
      if (pw) node = POW(node, pw);
      return node;
    }
    const r = expr();
    if (i < toks.length) throw new Error('Лишние символы в конце');
    return r;
  }

  /* ---------- ключи, размер ---------- */
  function key(n) {
    switch (n.t) {
      case 'num': return n.p + '/' + n.q;
      case 'var': return 'x';
      case 'const': return n.name;
      case 'add': return '(' + n.a.map(key).sort().join('+') + ')';
      case 'mul': return '[' + n.a.map(key).sort().join('*') + ']';
      case 'pow': return '<' + key(n.b) + '^' + key(n.e) + '>';
      case 'fn': return n.f + '(' + key(n.u) + ')';
    }
  }
  function size(n) {
    switch (n.t) {
      case 'add': case 'mul': return 1 + n.a.reduce((s, c) => s + size(c), 0);
      case 'pow': return 1 + size(n.b) + size(n.e);
      case 'fn': return 1 + size(n.u);
      default: return 1;
    }
  }
  const hasX = n => {
    switch (n.t) {
      case 'var': return true;
      case 'add': case 'mul': return n.a.some(hasX);
      case 'pow': return hasX(n.b) || hasX(n.e);
      case 'fn': return hasX(n.u);
      default: return false;
    }
  };

  /* ---------- упрощение ---------- */
  function S(n) {
    if (n._s) return n;
    let r;
    switch (n.t) {
      case 'add': r = sAdd(n.a); break;
      case 'mul': r = sMul(n.a); break;
      case 'pow': r = sPow(n.b, n.e); break;
      case 'fn': r = sFn(n.f, n.u); break;
      default: r = n;
    }
    r._s = true;
    return r;
  }
  function splitCoef(t) {
    if (isNum(t)) return [t, null];
    if (t.t === 'mul' && isNum(t.a[0])) return [t.a[0], t.a.length === 2 ? t.a[1] : MUL(t.a.slice(1))];
    return [ONE, t];
  }
  function withCoef(c, rest) {
    if (isVal(c, 1)) return rest;
    return rest.t === 'mul' ? MUL([c].concat(rest.a)) : MUL([c, rest]);
  }
  const expFactors = t => t.t === 'fn' && t.f === 'exp' ? [t] : t.t === 'mul' ? t.a.filter(f => f.t === 'fn' && f.f === 'exp') : [];
  function removeFactor(t, k) {
    if (t.t === 'fn') return ONE;
    const rest = t.a.slice(); const idx = rest.findIndex(f => f.t === 'fn' && f.f === 'exp' && key(f) === k);
    rest.splice(idx, 1);
    return rest.length === 0 ? ONE : rest.length === 1 ? rest[0] : MUL(rest);
  }
  function polyRank(t) {
    const fs = t.t === 'mul' ? t.a : [t]; let d = 0, np = 0;
    for (const f of fs) {
      if (isNum(f)) continue;
      if (f.t === 'var') d += 1;
      else if (f.t === 'pow' && f.b.t === 'var' && isNum(f.e)) d += Number(f.e.p) / Number(f.e.q);
      else np = 1;
    }
    return [np, -d];
  }
  const isMono = f => isNum(f) || f.t === 'var' || (f.t === 'pow' && f.b.t === 'var' && isNum(f.e));
  function canDistribute(m) {   // c·xⁿ·(сумма) → раскрыть скобки
    const sums = m.a.filter(f => f.t === 'add');
    return sums.length === 1 && sums[0].a.length <= 8 && m.a.every(f => f.t === 'add' || isMono(f));
  }
  function sAdd(args) {
    const flat = [];
    for (const a of args) {
      const s = S(a);
      if (s.t === 'add') flat.push(...s.a);
      else if (s.t === 'mul' && canDistribute(s)) {
        const sum = s.a.find(f => f.t === 'add'), others = s.a.filter(f => f !== sum);
        sum.a.forEach(t => flat.push(sMul(others.concat([t]))));
      }
      else flat.push(s);
    }
    // после раскрытия возможны вложенные суммы
    const flat2 = []; flat.forEach(t => t.t === 'add' ? flat2.push(...t.a) : flat2.push(t));
    let c = ZERO; const map = new Map(); const order = [];
    for (const t of flat2) {
      if (isNum(t)) { c = nadd(c, t); continue; }
      const [k, rest] = splitCoef(t); const kk = key(rest);
      if (map.has(kk)) { const o = map.get(kk); o.c = nadd(o.c, k); } else { const o = { c: k, rest }; map.set(kk, o); order.push(o); }
    }
    let terms = [];
    for (const o of order) { if (!isVal(o.c, 0)) terms.push(withCoef(o.c, o.rest)); }
    if (!isVal(c, 0)) terms.push(c);
    if (terms.length === 0) return ZERO;
    if (terms.length === 1) return terms[0];
    // вынос общего e^(...)
    const lists = terms.map(expFactors);
    if (lists.every(l => l.length)) {
      const ck = lists[0].map(key).find(k => lists.every(l => l.some(e => key(e) === k)));
      if (ck) {
        const ex = lists[0].find(e => key(e) === ck);
        return sMul([ex, sAdd(terms.map(t => removeFactor(t, ck)))]);
      }
    }
    terms.sort((p, q) => {
      const a = polyRank(p), b = polyRank(q);
      return a[0] - b[0] || a[1] - b[1] || (key(p) < key(q) ? -1 : 1);
    });
    return ADD(terms);
  }
  function factorRank(f) {
    if (f.t === 'var' || (f.t === 'pow' && f.b.t === 'var')) return 0;
    if (f.t === 'fn' && f.f === 'exp') return 1;
    if (f.t === 'const' || f.t === 'pow' || f.t === 'add') return 2;
    return 3;
  }
  function sMul(args) {
    const flat = [];
    for (const a of args) { const s = S(a); if (s.t === 'mul') flat.push(...s.a); else flat.push(s); }
    let c = ONE; const rest = [];
    for (const f of flat) { if (isNum(f)) c = nmul(c, f); else rest.push(f); }
    if (isVal(c, 0)) return ZERO;
    const exps = rest.filter(f => f.t === 'fn' && f.f === 'exp');
    const others = rest.filter(f => !(f.t === 'fn' && f.f === 'exp'));
    const groups = new Map(); const order = [];
    for (const f of others) {
      let b = f, e = ONE; if (f.t === 'pow') { b = f.b; e = f.e; }
      const k = key(b);
      if (groups.has(k)) { const g = groups.get(k); g.es.push(e); g.single = null; }
      else { const g = { b, es: [e], single: f }; groups.set(k, g); order.push(g); }
    }
    const facs = [];
    for (const g of order) {
      if (g.single) { facs.push(g.single); continue; }
      const p = S(POW(g.b, ADD(g.es)));
      if (isNum(p)) c = nmul(c, p);
      else if (p.t === 'mul') p.a.forEach(q => isNum(q) ? (c = nmul(c, q)) : facs.push(q));
      else facs.push(p);
    }
    if (exps.length) {
      const arg = exps.length === 1 ? exps[0].u : S(ADD(exps.map(e => e.u)));
      const ex = S(FN('exp', arg));
      if (isNum(ex)) c = nmul(c, ex); else facs.push(ex);
    }
    if (isVal(c, 0)) return ZERO;
    facs.sort((p, q) => factorRank(p) - factorRank(q) || (key(p) < key(q) ? -1 : 1));
    if (!facs.length) return c;
    if (facs.length === 1 && isVal(c, 1)) return facs[0];
    return MUL(isVal(c, 1) ? facs : [c].concat(facs));
  }
  function iroot(n, k) {
    if (n < 0n) return null;
    const r = Math.round(Math.pow(Number(n), 1 / k));
    for (const c of [r - 1, r, r + 1]) { if (c >= 0 && big(c) ** big(k) === n) return big(c); }
    return null;
  }
  function sPow(bb, ee) {
    const b = S(bb), e = S(ee);
    if (isVal(e, 0)) return ONE;
    if (isVal(e, 1)) return b;
    if (isVal(b, 1)) return ONE;
    if (isVal(b, 0) && isNum(e) && e.p > 0n) return ZERO;
    if (isNum(b) && isInt(e) && e.p > -200n && e.p < 200n) {
      const m = e.p < 0n ? -e.p : e.p; const p = b.p ** m, q = b.q ** m;
      return e.p < 0n ? N(q, p) : N(p, q);
    }
    if (isNum(b) && isNum(e) && b.p > 0n && e.q > 1n && e.q < 6n) {
      const rp = iroot(b.p, Number(e.q)), rq = iroot(b.q, Number(e.q));
      if (rp !== null && rq !== null) return sPow(N(rp, rq), N(e.p));
    }
    if (b.t === 'fn' && b.f === 'exp') return S(FN('exp', MUL([b.u, e])));
    if (b.t === 'pow' && isInt(e)) return sPow(b.b, MUL([b.e, e]));
    if (b.t === 'mul' && isInt(e)) return sMul(b.a.map(f => POW(f, e)));
    return POW(b, e);
  }
  function sFn(f, uu) {
    const u = S(uu);
    if (isVal(u, 0)) {
      if (['sin', 'tan', 'sinh', 'tanh', 'arcsin', 'arctan'].includes(f)) return ZERO;
      if (['cos', 'cosh', 'exp'].includes(f)) return ONE;
    }
    if (f === 'ln') { if (isVal(u, 1)) return ZERO; if (u.t === 'const' && u.name === 'e') return ONE; if (u.t === 'fn' && u.f === 'exp') return u.u; }
    if (f === 'exp') { if (isVal(u, 1)) return CE; if (u.t === 'fn' && u.f === 'ln') return u.u; }
    if (u.t === 'const' && u.name === 'pi') { if (f === 'sin' || f === 'tan') return ZERO; if (f === 'cos') return MONE; }
    return FN(f, u);
  }

  /* ---------- производная ---------- */
  function diff(n) {
    switch (n.t) {
      case 'num': case 'const': return ZERO;
      case 'var': return ONE;
      case 'add': return ADD(n.a.map(diff));
      case 'mul': return ADD(n.a.map((f, i) => MUL(n.a.map((g, j) => i === j ? diff(g) : g))));
      case 'pow': {
        const b = n.b, e = n.e;
        if (!hasX(e)) return MUL([e, POW(b, ADD([e, MONE])), diff(b)]);
        if (!hasX(b)) return MUL([n, FN('ln', b), diff(e)]);
        return MUL([n, ADD([MUL([diff(e), FN('ln', b)]), MUL([e, diff(b), POW(b, MONE)])])]);
      }
      case 'fn': {
        const u = n.u; let g;
        switch (n.f) {
          case 'sin': g = FN('cos', u); break;
          case 'cos': g = MUL([MONE, FN('sin', u)]); break;
          case 'tan': g = POW(FN('cos', u), N(-2)); break;
          case 'cot': g = MUL([MONE, POW(FN('sin', u), N(-2))]); break;
          case 'ln': g = POW(u, MONE); break;
          case 'exp': g = n; break;
          case 'arcsin': g = POW(ADD([ONE, MUL([MONE, POW(u, N(2))])]), N(-1, 2)); break;
          case 'arccos': g = MUL([MONE, POW(ADD([ONE, MUL([MONE, POW(u, N(2))])]), N(-1, 2))]); break;
          case 'arctan': g = POW(ADD([ONE, POW(u, N(2))]), MONE); break;
          case 'arccot': g = MUL([MONE, POW(ADD([ONE, POW(u, N(2))]), MONE)]); break;
          case 'sinh': g = FN('cosh', u); break;
          case 'cosh': g = FN('sinh', u); break;
          case 'tanh': g = POW(FN('cosh', u), N(-2)); break;
          default: throw new Error('Функция не поддерживается');
        }
        return MUL([diff(u), g]);
      }
    }
  }

  const LIMIT = 6000;
  function derive(f, order) {
    let cur = S(f);
    for (let k = 0; k < order; k++) {
      cur = S(diff(cur));
      if (size(cur) > LIMIT) throw new Error('Слишком громоздко');
    }
    return cur;
  }

  /* ---------- численная проверка ---------- */
  function evalNode(n, x) {
    switch (n.t) {
      case 'num': return Number(n.p) / Number(n.q);
      case 'var': return x;
      case 'const': return n.name === 'e' ? Math.E : Math.PI;
      case 'add': return n.a.reduce((s, c) => s + evalNode(c, x), 0);
      case 'mul': return n.a.reduce((s, c) => s * evalNode(c, x), 1);
      case 'pow': return Math.pow(evalNode(n.b, x), evalNode(n.e, x));
      case 'fn': {
        const u = evalNode(n.u, x);
        switch (n.f) {
          case 'sin': return Math.sin(u); case 'cos': return Math.cos(u); case 'tan': return Math.tan(u);
          case 'cot': return 1 / Math.tan(u); case 'ln': return Math.log(u); case 'exp': return Math.exp(u);
          case 'arcsin': return Math.asin(u); case 'arccos': return Math.acos(u); case 'arctan': return Math.atan(u);
          case 'arccot': return Math.PI / 2 - Math.atan(u);
          case 'sinh': return Math.sinh(u); case 'cosh': return Math.cosh(u); case 'tanh': return Math.tanh(u);
        }
      }
    }
  }

  /* ---------- вывод в HTML ---------- */
  const NAMES = { sin: 'sin', cos: 'cos', tan: 'tg', cot: 'ctg', ln: 'ln', arcsin: 'arcsin', arccos: 'arccos', arctan: 'arctg', arccot: 'arcctg', sinh: 'sh', cosh: 'ch', tanh: 'th' };
  const par = h => '<span class="pr">(</span>' + h + '<span class="pr">)</span>';
  const frac = (a, b) => '<span class="frac"><span class="fn">' + a + '</span><span class="fd">' + b + '</span></span>';
  const isAtomArg = u => u.t === 'var' || u.t === 'const' || (isInt(u) && u.p >= 0n);
  function prec(n) {
    if (n.t === 'add') return 1;
    if (n.t === 'mul') return 2;
    if (n.t === 'pow') return 3;
    if (n.t === 'num') return (n.p < 0n || n.q !== 1n) ? 1 : 4;
    if (n.t === 'fn' && n.f === 'exp') return 3;
    return 4;
  }
  function splitSign(t) {
    if (isNum(t) && t.p < 0n) return { neg: true, body: nneg(t) };
    if (t.t === 'mul' && isNum(t.a[0]) && t.a[0].p < 0n) {
      const c = nneg(t.a[0]); const rest = t.a.slice(1);
      const arr = isVal(c, 1) ? rest : [c].concat(rest);
      return { neg: true, body: arr.length === 1 ? arr[0] : MUL(arr) };
    }
    return { neg: false, body: t };
  }
  function R(n) {
    switch (n.t) {
      case 'num':
        if (n.p < 0n) return '−' + R(nneg(n));
        return n.q === 1n ? String(n.p) : frac(String(n.p), String(n.q));
      case 'var': return '<i>x</i>';
      case 'const': return n.name === 'e' ? '<i>e</i>' : 'π';
      case 'add': {
        let out = '';
        n.a.forEach((t, i) => {
          const s = splitSign(t); const h = R(s.body);
          if (i === 0) out += '<span class="t">' + (s.neg ? '−' : '') + h + '</span>';
          else out += '<span class="t"><span class="op">' + (s.neg ? '−' : '+') + '</span>' + h + '</span>';
        });
        return out;
      }
      case 'mul': return printMul(n);
      case 'pow': return printPow(n);
      case 'fn': return printFn(n, null);
    }
  }
  function startsDigit(n) { return isNum(n) || (n.t === 'pow' && isNum(n.b)); }
  function joinItems(items, wrapAdd) {
    // items: {s:'строка'} | {n:узел}
    let out = '', prevDigit = false;
    items.forEach((it, i) => {
      let h, dig;
      if (it.s !== undefined) { h = it.s; dig = true; }
      else { h = R(it.n); if (it.n.t === 'add' && wrapAdd) h = par(h); dig = startsDigit(it.n); }
      if (i > 0) out += (prevDigit && dig) ? '<span class="dot">·</span>' : '<span class="sp"></span>';
      out += h; prevDigit = (it.s !== undefined) ? true : false;
    });
    return out;
  }
  function printMul(n) {
    let c = ONE, fs = n.a.slice();
    if (isNum(fs[0])) { c = fs[0]; fs = fs.slice(1); }
    const neg = c.p < 0n, cp = neg ? -c.p : c.p, cq = c.q;
    const nf = [], df = [];
    for (const f of fs) {
      if (f.t === 'pow' && isNum(f.e) && f.e.p < 0n) { const pe = N(-f.e.p, f.e.q); df.push(isVal(pe, 1) ? f.b : POW(f.b, pe)); }
      else nf.push(f);
    }
    const ni = []; if (cp !== 1n || nf.length === 0) ni.push({ s: String(cp) }); nf.forEach(f => ni.push({ n: f }));
    const di = []; if (cq !== 1n) di.push({ s: String(cq) }); df.forEach(f => di.push({ n: f }));
    const sign = neg ? '−' : '';
    const numH = joinItems(ni, ni.length > 1);
    if (!di.length) return sign + numH;
    return sign + frac(numH, joinItems(di, di.length > 1));
  }
  function printPow(n) {
    const { b, e } = n;
    if (isNum(e) && e.p < 0n) return printMul(MUL([ONE, n]));
    if (isNum(e) && e.p === 1n && e.q === 2n) return '<span class="rad"><span class="rs">√</span><span class="rb">' + R(b) + '</span></span>';
    if (b.t === 'fn' && b.f !== 'exp' && isInt(e) && e.p > 0n) return printFn(b, R(e));
    let bh = R(b); if (prec(b) < 4) bh = par(bh);
    return bh + '<sup>' + R(e) + '</sup>';
  }
  function printFn(n, sup) {
    if (n.f === 'exp') return '<i>e</i><sup>' + R(n.u) + '</sup>';
    const nm = NAMES[n.f] + (sup ? '<sup>' + sup + '</sup>' : '');
    return '<span class="t">' + nm + (isAtomArg(n.u) ? '<span class="sp"></span>' + R(n.u) : par(R(n.u))) + '</span>';
  }

  root.CAS = {
    parse, simplify: S, diff, derive, evalNode, toHTML: R, hasX, size,
    nth(src, order) { return derive(parse(src), order); }
  };
  if (typeof module !== 'undefined') module.exports = root.CAS;
})(typeof window !== 'undefined' ? window : globalThis);
