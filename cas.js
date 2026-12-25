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
  const CE = { t: 'const', name: 'e' }, CPI = { t: 'const', name: 'pi' }, YC = { t: 'const', name: 'Y' };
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
    sqrt: 'sqrt', cbrt: 'cbrt', rtfour: 'rtfour', rtfive: 'rtfive', arcsin: 'arcsin', asin: 'arcsin', arccos: 'arccos', acos: 'arccos', arctan: 'arctan',
    atan: 'arctan', arctg: 'arctan', arccot: 'arccot', arcctg: 'arccot', sinh: 'sinh', sh: 'sinh',
    cosh: 'cosh', ch: 'cosh', tanh: 'tanh', th: 'tanh', abs: 'abs'
  };
  const IDS = Object.keys(FUNCS).concat(['x', 'y', 'e', 'pi']).sort((a, b) => b.length - a.length);

  function tokenize(src) {
    const s = String(src).toLowerCase()
      .replace(/\s+/g, '')
      .replace(/[−–—]/g, '-').replace(/[×·*]/g, '*').replace(/[÷:]/g, '/')
      .replace(/π/g, 'pi').replace(/⁵√/g, 'rtfive').replace(/∜/g, 'rtfour').replace(/∛/g, 'cbrt').replace(/√/g, 'sqrt').replace(/,/g, '.')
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
      } else if ('+-*/^()!'.includes(ch)) { toks.push({ k: 'op', v: ch }); i++; }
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
      let b = atom(); while (isOp('!')) { next(); if (isOp('!')) throw new Error('Двойной факториал !! не считаю'); b = FN('fact', b); }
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
      if (t.v === 'y') return YC;
      if (t.v === 'e') return CE;
      if (t.v === 'pi') return CPI;
      const name = FUNCS[t.v];
      let pw = null;
      if (isOp('^') && toks[i + 1] && toks[i + 1].k === 'num') { next(); pw = next().v; }
      let arg;
      if (isOp('(')) { next(); arg = expr(); close(); } else arg = unary();
      const RT = { sqrt: HALF, cbrt: N(1, 3), rtfour: N(1, 4), rtfive: N(1, 5) };
      let node = RT[name] ? POW(arg, RT[name]) : FN(name, arg);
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
    if (facs.length === 1 && isVal(c, -1) && facs[0].t === 'add') return sAdd(facs[0].a.map(t => MUL([MONE, t])));
    return MUL(isVal(c, 1) ? facs : [c].concat(facs));
  }
  function sqFactor(n) {          // наибольшее s: s² | n
    let s = 1n; for (let d = 2n; d * d <= n && d < 2000n; d++) while (n % (d * d) === 0n) { n /= d * d; s *= d; }
    return s;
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
    if (isNum(b) && isNum(e) && b.p > 0n && e.q > 1n && e.q < 6n && e.p > e.q) {     // 2^(3/2) = 2·√2
      const k = e.p / e.q; return sMul([sPow(b, N(k)), sPow(b, N(e.p - k * e.q, e.q))]);
    }
    if (isNum(b) && isNum(e) && b.p > 0n && e.q > 1n && e.q < 6n) {
      const rp = iroot(b.p, Number(e.q)), rq = iroot(b.q, Number(e.q));
      if (rp !== null && rq !== null) return sPow(N(rp, rq), N(e.p));
      if (e.q === 2n && (b.q !== 1n || sqFactor(b.p) > 1n)) {       // вынести квадраты из-под корня
        let P = b.p * b.q; const sf = sqFactor(P), m = P / (sf * sf);
        const r = MUL([N(sf, b.q), POW(N(m), HALF)]);                 // √(p/q) = sf/q·√m
        return sPow(r, N(e.p));
      }
    }
    if (b.t === 'fn' && b.f === 'exp') return S(FN('exp', MUL([b.u, e])));
    if (b.t === 'pow' && isInt(e)) return sPow(b.b, MUL([b.e, e]));
    if (b.t === 'mul' && isInt(e)) return sMul(b.a.map(f => POW(f, e)));
    return POW(b, e);
  }
  function sinPi(r) {            // sin(r·π) для r кратных 1/6, 1/4
    let p = ((r.p % (2n * r.q)) + 2n * r.q) % (2n * r.q); r = N(p, r.q);
    let sgn = 1n;
    if (nval(r) >= 1) { r = nadd(r, MONE); sgn = -1n; }
    if (nval(r) > 0.5) r = nadd(ONE, nneg(r));
    const k = r.p + '/' + r.q;
    const T = { '0/1': ZERO, '1/6': HALF, '1/4': S(MUL([HALF, POW(N(2), HALF)])), '1/3': S(MUL([HALF, POW(N(3), HALF)])), '1/2': ONE };
    const v = T[k]; if (!v) return null;
    return sgn < 0n ? S(MUL([MONE, v])) : v;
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
    if (f === 'abs' && isNum(u)) return u.p < 0n ? nneg(u) : u;
    if (f === 'fact' && isInt(u) && u.p >= 0n && u.p < 40n) return N(fact(u.p));
    if (u.t === 'mul' && isNum(u.a[0]) && u.a[0].p < 0n) {
      const nu = sMul([MONE, u]);
      if (f === 'cos' || f === 'cosh' || f === 'abs') return sFn(f, nu);
      if (['sin', 'tan', 'cot', 'sinh', 'tanh', 'arcsin', 'arctan'].includes(f)) return sMul([MONE, sFn(f, nu)]);
    }
    if (['arctan', 'arcsin', 'arccos', 'arccot'].includes(f)) {     // табличные значения обратных функций
      const v = evalNode(u, 0);
      if (isFinite(v) && !hasX(u) && !key(u).includes('Y') && !key(u).includes('T')) {
        const r = f === 'arctan' ? Math.atan(v) : f === 'arcsin' ? Math.asin(v) : f === 'arccos' ? Math.acos(v) : Math.PI / 2 - Math.atan(v);
        for (const q of [12, 6, 4, 3, 2, 1]) { const p = Math.round(r / Math.PI * q); if (p && Math.abs(r - p * Math.PI / q) < 1e-12) return sMul([N(p, q), CPI]); }
      }
    }
    if ((f === 'sin' || f === 'cos') && u.t === 'mul' && u.a.length === 2 && isNum(u.a[0]) && u.a[1].t === 'const' && u.a[1].name === 'pi') {
      const v = sinPi(f === 'sin' ? u.a[0] : nadd(u.a[0], HALF)); if (v) return v;
    }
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
        if (n.f === 'ln' && u.t === 'fn' && u.f === 'abs') return MUL([diff(u.u), POW(u.u, MONE)]);   // (ln|u|)′ = u′/u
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
          case 'abs': g = MUL([u, POW(FN('abs', u), MONE)]); break;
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
  const GC = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  function gammaF(u) {                       // u! (для целых — точно, иначе Γ(u + 1))
    if (u < 0 && Number.isInteger(u)) return NaN;
    if (Number.isInteger(u) && u < 171) { let r = 1; for (let i = 2; i <= u; i++) r *= i; return r; }
    if (u > 170.6) return Infinity; if (u < -0.5) return Math.PI / (Math.sin(Math.PI * (u + 1)) * gammaF(-u - 1));
    let a = GC[0]; const t = u + 7.5; for (let i = 1; i < 9; i++) a += GC[i] / (u + i); return Math.sqrt(2 * Math.PI) * Math.pow(t, u + 0.5) * Math.exp(-t) * a;
  }
  function evalNode(n, x) {
    switch (n.t) {
      case 'num': return Number(n.p) / Number(n.q);
      case 'var': return x;
      case 'const': return n.name === 'e' ? Math.E : n.name === 'pi' ? Math.PI : NaN;
      case 'add': return n.a.reduce((s, c) => s + evalNode(c, x), 0);
      case 'mul': return n.a.reduce((s, c) => s * evalNode(c, x), 1);
      case 'pow': {
        const b = evalNode(n.b, x), e = evalNode(n.e, x);
        if (b < 0 && n.e.t === 'num' && n.e.q % 2n === 1n && n.e.q !== 1n) { const r = Math.pow(-b, e); return n.e.p % 2n === 0n ? r : -r; }
        return Math.pow(b, e);
      }
      case 'fn': {
        const u = evalNode(n.u, x);
        switch (n.f) {
          case 'sin': return Math.sin(u); case 'cos': return Math.cos(u); case 'tan': return Math.tan(u);
          case 'cot': return 1 / Math.tan(u); case 'ln': return Math.log(u); case 'exp': return Math.exp(u);
          case 'arcsin': return Math.asin(u); case 'arccos': return Math.acos(u); case 'arctan': return Math.atan(u);
          case 'arccot': return Math.PI / 2 - Math.atan(u);
          case 'sinh': return Math.sinh(u); case 'cosh': return Math.cosh(u); case 'tanh': return Math.tanh(u);
          case 'abs': return Math.abs(u);
          case 'fact': return gammaF(u);
        }
      }
    }
  }

  /* ---------- вывод в HTML ---------- */
  const NAMES = { abs: '', sin: 'sin', cos: 'cos', tan: 'tg', cot: 'ctg', ln: 'ln', arcsin: 'arcsin', arccos: 'arccos', arctan: 'arctg', arccot: 'arcctg', sinh: 'sh', cosh: 'ch', tanh: 'th' };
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
      case 'const': return n.name === 'e' ? '<i>e</i>' : n.name === 'xi' ? '<i>ξ</i>' : n.name === 'T' ? '<i>t</i>' : n.name === 'Y' ? '<i>y</i>' : n.name === 'YP' ? '<i>y</i>′' : n.name === 'XC' ? '<i>x</i>' : n.name === '$H' ? n.h : n.name.charAt(0) === '$' ? '<i>' + n.name.slice(1) + '</i>' : 'π';
      case 'add': {
        let out = '', arr = n.a;
        if (splitSign(arr[0]).neg) { const j = arr.findIndex(t => !splitSign(t).neg); if (j > 0) arr = [arr[j]].concat(arr.filter((_, i) => i !== j)); }
        arr.forEach((t, i) => {
          const s = splitSign(t); const h = s.neg && s.body.t === 'add' ? par(R(s.body)) : R(s.body);
          if (i === 0) out += '<span class="t">' + (s.neg ? '−' : '') + h + '</span>';
          else out += '<wbr><span class="t"><span class="op">' + (s.neg ? '−' : '+') + '</span>' + h + '</span>';
        });
        return out;
      }
      case 'mul': return printMul(n);
      case 'pow': return printPow(n);
      case 'fn': return printFn(n, null);
    }
  }
  function startsDigit(n) { return isNum(n) || (n.t === 'pow' && isNum(n.b) && !(isNum(n.e) && n.e.p > 0n && n.e.q > 1n)); }
  function joinItems(items, wrapAdd) {
    // items: {s:'строка'} | {n:узел}
    let out = '', prevDigit = false, prevFrac = false, prevH = null;
    items.forEach((it, i) => {
      let h, dig;
      if (it.s !== undefined) { h = it.s; dig = true; }
      else { h = R(it.n); if ((it.n.t === 'add' && wrapAdd) || (i > 0 && h.charAt(0) === '−')) h = par(h); dig = startsDigit(it.n); }
      if (i > 0) out += (prevDigit && dig) || (h.startsWith('<span class="frac">') || prevFrac || (i > 0 && h === prevH)) ? '<span class="dot">·</span>' : '<span class="sp"></span>';
      out += h; prevDigit = (it.s !== undefined) ? true : false; prevFrac = h.startsWith('<span class="frac">'); prevH = h;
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
      else if (f.t === 'fn' && f.f === 'exp' && isNum(f.u) && f.u.p < 0n) df.push(FN('exp', nneg(f.u)));
      else nf.push(f);
    }
    const ni = []; if (cp !== 1n || nf.length === 0) ni.push({ s: String(cp) }); nf.forEach(f => ni.push({ n: f }));
    const di = []; if (cq !== 1n) di.push({ s: String(cq) }); df.forEach(f => di.push({ n: f }));
    const sign = neg ? '−' : '';
    const numH = joinItems(ni, ni.length > 1 || (neg && !di.length));
    if (!di.length) return sign + numH;
    return sign + frac(numH, joinItems(di, di.length > 1));
  }
  function printPow(n) {
    const { b, e } = n;
    if (isNum(e) && e.p < 0n) return printMul(MUL([ONE, n]));
    if (isNum(e) && e.p === 1n && e.q === 2n) return '<span class="rad"><span class="rs">√</span><span class="rb">' + R(b) + '</span></span>';
    if (isNum(e) && e.p > 0n && e.q >= 3n && e.q <= 24n) {
      const ix = ({ 3: '∛', 4: '∜', })[Number(e.q)] || '<sup class="ri">' + e.q + '</sup>√';
      return '<span class="rad"><span class="rs">' + ix + '</span><span class="rb">' + (e.p === 1n ? R(b) : R(S(POW(b, N(e.p))))) + '</span></span>';
    }
    if (b.t === 'fn' && b.f !== 'exp' && isInt(e) && e.p > 0n) return printFn(b, R(e));
    let bh = R(b); if (prec(b) < 4 || (b.t === 'fn' && b.f !== 'exp' && b.f !== 'abs')) bh = par(bh);
    return '<span class="t">' + bh + '<sup>' + R(e) + '</sup></span>';
  }
  const POSM = new Map();
  function alwaysPos(n) {                          // > 0 при всех x: квадратный трёхчлен с D < 0, x⁴ + 1, eˣ + 2, 2 + cos x …
    if (n.t !== 'add') return n.t === 'fn' && (n.f === 'exp' || n.f === 'cosh'); const k = key(n); if (POSM.has(k)) return POSM.get(k);
    let r = false; const pc = polyCoeffs(n);
    if (pc) { if (deg(pc) === 2) { const D = nsub(nmul(pc[1], pc[1]), nmul(N(4), nmul(pc[2], pc[0]))); r = pc[2].p > 0n && D.p < 0n; } else if (deg(pc) >= 4) r = pc.every((c, i) => isVal(c, 0) || (i % 2 === 0 && c.p > 0n)) && pc[0].p > 0n; }
    else { const c0 = n.a.find(q => isNum(q)); r = !!c0 && c0.p > 0n && n.a.every(q => { if (isNum(q)) return true; const cs = q.t === 'mul' ? q.a.filter(z => !hasX(z)) : [], b = q.t === 'mul' ? q.a.filter(hasX) : [q]; return cs.every(z => isNum(z) && z.p > 0n) && b.every(z => (z.t === 'fn' && (z.f === 'exp' || z.f === 'cosh')) || (z.t === 'pow' && isInt(z.e) && z.e.p > 0n && z.e.p % 2n === 0n)); });
      if (!r && c0 && n.a.length === 2) { const q = n.a.find(z => !isNum(z)), b = splitSign(q).body, c = b.t === 'mul' ? b.a.find(z => isNum(z)) || ONE : ONE, z = b.t === 'mul' ? mk(b.a.filter(y => !isNum(y))) : b; r = c0.p > 0n && z.t === 'fn' && (z.f === 'sin' || z.f === 'cos') && nval(c) < nval(c0); } }
    POSM.set(k, r); return r;
  }
  function printFn(n, sup) {
    if (n.f === 'exp' && isNum(n.u) && n.u.p < 0n) { const m = nneg(n.u); return frac('1', '<i>e</i>' + (isVal(m, 1) ? '' : '<sup>' + R(m) + '</sup>')); }
    if (n.f === 'exp' && isVal(n.u, 1)) return '<i>e</i>';
    if (n.f === 'exp') return '<i>e</i><sup>' + R(n.u) + '</sup>';
    if (n.f === 'fact') { const h = (isAtomArg(n.u) ? R(n.u) : par(R(n.u))) + '!'; return '<span class="t">' + (sup ? par(h) + '<sup>' + sup + '</sup>' : h) + '</span>'; }
    if (n.f === 'abs') return '<span class="t">|' + R(n.u) + '|' + (sup ? '<sup>' + sup + '</sup>' : '') + '</span>';
    if (n.f === 'ln' && n.u.t === 'fn' && n.u.f === 'abs' && alwaysPos(n.u.u)) return '<span class="t">ln' + (sup ? '<sup>' + sup + '</sup>' : '') + par(R(n.u.u)) + '</span>';
    if (n.f === 'ln' && n.u.t === 'fn' && n.u.f === 'abs') return '<span class="t">ln' + (sup ? '<sup>' + sup + '</sup>' : '') + R(n.u) + '</span>';
    const nm = NAMES[n.f] + (sup ? '<sup>' + sup + '</sup>' : '');
    return '<span class="t">' + nm + (isAtomArg(n.u) ? '<span class="sp"></span>' + R(n.u) : par(R(n.u))) + '</span>';
  }


  /* ---------- пошаговое решение (один уровень: правило + u, u′) ---------- */
  const Dv = n => S(diff(n));
  const I = v => '<i>' + v + '</i>';
  const OP = c => '<span class="op">' + c + '</span>';
  function P(n) { const h = R(n); return n.t === 'var' ? h + '′' : par(h) + '′'; }
  function mk(list) { return list.length === 0 ? ONE : list.length === 1 ? list[0] : S(MUL(list)); }
  function join2(t1, t2) {           // «t1 ± t2» с правильным знаком
    const s = splitSign(t2); let b = R(s.body); if (s.body.t === 'add') b = par(b);
    return R(t1) + OP(s.neg ? '−' : '+') + b;
  }
  function tableRule(f, isX) {
    const A = isX ? I('x') : I('u'), up = isX ? '1' : I('u') + '′', m = isX ? '' : '·' + I('u') + '′';
    const nm = NAMES[f];
    const lhs = f === 'exp' ? par(I('e') + '<sup>' + A + '</sup>') + '′' : par(nm + ' ' + A) + '′';
    let rhs;
    switch (f) {
      case 'sin': rhs = 'cos ' + A + m; break;
      case 'cos': rhs = '−sin ' + A + m; break;
      case 'tan': rhs = frac(up, 'cos<sup>2</sup>' + A); break;
      case 'cot': rhs = '−' + frac(up, 'sin<sup>2</sup>' + A); break;
      case 'ln': rhs = frac(up, A); break;
      case 'exp': rhs = I('e') + '<sup>' + A + '</sup>' + m; break;
      case 'arcsin': rhs = frac(up, '√(1 − ' + A + '<sup>2</sup>)'); break;
      case 'arccos': rhs = '−' + frac(up, '√(1 − ' + A + '<sup>2</sup>)'); break;
      case 'arctan': rhs = frac(up, '1 + ' + A + '<sup>2</sup>'); break;
      case 'arccot': rhs = '−' + frac(up, '1 + ' + A + '<sup>2</sup>'); break;
      case 'sinh': rhs = 'ch ' + A + m; break;
      case 'cosh': rhs = 'sh ' + A + m; break;
      case 'tanh': rhs = frac(up, 'ch<sup>2</sup>' + A); break;
    }
    return lhs + ' = ' + rhs;
  }
  function ruleName(t) {
    switch (t.t) {
      case 'num': case 'const': return 'константа → 0';
      case 'var': return 'x′ = 1';
      case 'add': return 'сумма';
      case 'mul': {
        if (isNum(t.a[0]) && t.a.length === 2) return t.a[1].t === 'var' ? 'константа × x' : 'константа × ' + ruleName(t.a[1]);
        const hasDen = t.a.some(f => f.t === 'pow' && isNum(f.e) && f.e.p < 0n && hasX(f.b));
        return hasDen ? 'производная частного' : 'производная произведения';
      }
      case 'pow':
        if (hasX(t.b) && !hasX(t.e)) return t.b.t === 'var' ? 'степенная' : 'сложная степенная';
        if (!hasX(t.b)) return 'показательная';
        return 'логарифмическое дифференцирование';
      case 'fn': return t.u.t === 'var' ? 'табличная' : 'сложная функция';
    }
  }
  const uLines = (u, name) => [
    { h: I(name || 'u') + ' = ' + R(u) },
    { h: I(name || 'u') + '′ = ' + R(Dv(u)) }
  ];
  function explain(f) {
    const st = [];
    switch (f.t) {
      case 'num': case 'const':
        st.push({ cap: 'Производная константы равна нулю', h: P(f) + ' = 0' }); break;
      case 'var':
        st.push({ cap: 'Табличная производная', h: I('x') + '′ = 1' }); break;
      case 'add':
        st.push({ cap: 'Производная суммы = сумма производных', rule: true,
          h: par(I('u') + OP('+') + I('v')) + '′ = ' + I('u') + '′' + OP('+') + I('v') + '′' });
        st.push({ cap: 'Берём производную каждого слагаемого', h: '' });
        f.a.forEach(t => st.push({ cap: ruleName(t), h: P(t) + ' = ' + R(Dv(t)), sub: true }));
        st.push({ cap: 'Складываем и приводим подобные', h: '' });
        break;
      case 'mul': {
        let core = f, cTxt = '';
        if (isNum(f.a[0])) {
          const c = f.a[0]; cTxt = c.q === 1n ? String(c.p).replace('-', '−') : 'константу'; core = f.a.length === 2 ? f.a[1] : MUL(f.a.slice(1));
          st.push({ cap: 'Выносим константу за знак производной', rule: true,
            h: P(f) + ' = ' + R(c) + '·' + P(core) });
          if (core.t !== 'mul') { explain(core).forEach(x => st.push(x)); st.push({ cap: 'Умножаем на ' + cTxt, h: '' }); break; }
        }
        const num = [], den = [];
        core.a.forEach(g => {
          if (g.t === 'pow' && isNum(g.e) && g.e.p < 0n && hasX(g.b)) { const pe = N(-g.e.p, g.e.q); den.push(isVal(pe, 1) ? g.b : POW(g.b, pe)); }
          else num.push(g);
        });
        if (den.length && num.some(hasX)) {
          const u = mk(num), v = mk(den), du = Dv(u), dv = Dv(v);
          st.push({ cap: 'Производная частного', rule: true,
            h: par(frac(I('u'), I('v'))) + '′ = ' + frac(I('u') + '′' + I('v') + OP('−') + I('u') + I('v') + '′', I('v') + '<sup>2</sup>') });
          uLines(u, 'u').concat(uLines(v, 'v')).forEach(x => st.push(x));
          st.push({ cap: 'Подставляем', h: frac(join2(S(MUL([du, v])), S(MUL([MONE, u, dv]))), R(S(POW(v, N(2))))) });
          st.push({ cap: cTxt ? 'Умножаем на ' + cTxt + ' и упрощаем' : 'Упрощаем', h: '' });
        } else {
          const u = core.a[0], v = mk(core.a.slice(1)), du = Dv(u), dv = Dv(v);
          st.push({ cap: 'Производная произведения', rule: true,
            h: par(I('u') + I('v')) + '′ = ' + I('u') + '′' + I('v') + OP('+') + I('u') + I('v') + '′' });
          uLines(u, 'u').concat(uLines(v, 'v')).forEach(x => st.push(x));
          st.push({ cap: 'Подставляем', h: join2(S(MUL([du, v])), S(MUL([u, dv]))) });
          st.push({ cap: cTxt ? 'Умножаем на ' + cTxt + ' и упрощаем' : 'Упрощаем', h: '' });
        }
        break;
      }
      case 'pow': {
        const b = f.b, e = f.e;
        if (hasX(b) && !hasX(e)) {
          if (b.t === 'var') {
            st.push({ cap: 'Степенная функция', rule: true, h: par(I('x') + '<sup>' + I('n') + '</sup>') + '′ = ' + I('n') + I('x') + '<sup>' + I('n') + '−1</sup>' });
            st.push({ cap: 'Здесь n = ' + R(e), h: '', raw: true });
          } else if (isNum(e) && e.p === 1n && e.q === 2n) {
            st.push({ cap: 'Производная корня (сложная функция)', rule: true, h: par('√' + I('u')) + '′ = ' + frac(I('u') + '′', '2√' + I('u')) });
            uLines(b).forEach(x => st.push(x));
          } else {
            st.push({ cap: 'Степень сложной функции', rule: true,
              h: par(I('u') + '<sup>' + I('n') + '</sup>') + '′ = ' + I('n') + I('u') + '<sup>' + I('n') + '−1</sup>·' + I('u') + '′' });
            st.push({ cap: 'Здесь n = ' + R(e), h: '', raw: true });
            uLines(b).forEach(x => st.push(x));
          }
        } else if (!hasX(b)) {
          st.push({ cap: 'Показательная функция', rule: true,
            h: par(I('a') + '<sup>' + I('u') + '</sup>') + '′ = ' + I('a') + '<sup>' + I('u') + '</sup>ln ' + I('a') + '·' + I('u') + '′' });
          st.push({ cap: 'Здесь a = ' + R(b), h: '', raw: true });
          if (e.t !== 'var') uLines(e).forEach(x => st.push(x));
        } else {
          st.push({ cap: 'Логарифмическое дифференцирование', rule: true,
            h: I('y') + ' = ' + I('u') + '<sup>' + I('v') + '</sup>' });
          st.push({ h: 'ln ' + I('y') + ' = ' + I('v') + '·ln ' + I('u') });
          st.push({ h: I('y') + '′ = ' + I('y') + '·' + par(I('v') + ' ln ' + I('u')) + '′' });
          uLines(b, 'u').concat(uLines(e, 'v')).forEach(x => st.push(x));
        }
        break;
      }
      case 'fn': {
        const isX = f.u.t === 'var';
        st.push({ cap: isX ? 'Табличная производная' : 'Сложная функция: внешняя′ · внутренняя′', rule: true, h: tableRule(f.f, isX) });
        if (!isX) uLines(f.u).forEach(x => st.push(x));
        break;
      }
    }
    return st;
  }


  /* ---------- цепочка преобразований: (f)′ = … = … = ответ ---------- */
  function subs(n, u) {
    switch (n.t) {
      case 'var': return u;
      case 'add': return ADD(n.a.map(c => subs(c, u)));
      case 'mul': return MUL(n.a.map(c => subs(c, u)));
      case 'pow': return POW(subs(n.b, u), subs(n.e, u));
      case 'fn': return FN(n.f, subs(n.u, u));
      default: return n;
    }
  }
  const DOT = '<span class="dot">·</span>';
  function wv(n) { const h = R(n); return (n.t === 'add' || splitSign(n).neg) ? par(h) : h; }  // множитель в произведении
  function wm(n) { const h = R(n); return n.t === 'add' ? par(h) : h; }
  function prod(a, b) {           // a·b, где a, b — узлы; множители 1 опускаются
    if (isVal(a, 1)) return wm(b);
    if (isVal(b, 1)) return R(a.t === 'add' ? a : a);
    return wm(a) + DOT + wv(b);
  }
  function signed(list) {         // [{neg, h}] → «a − b + c»
    return list.map((x, i) => i === 0 ? (x.neg ? '−' : '') + x.h : OP(x.neg ? '−' : '+') + x.h).join('');
  }
  const tail = (m, d) => m === 'prime' ? null : isVal(d, 1) ? '' : DOT + wv(d);
  function outerPrime(f, u) { return S(subs(S(diff(FN(f, X))), u)); }
  // mode: 'prime' — внутренние производные штрихами; 'value' — подставлены значения
  function expand(n, mode) {
    switch (n.t) {
      case 'num': case 'const': return mode === 'prime' ? null : '0';
      case 'var': return mode === 'prime' ? null : '1';
      case 'add':
        return signed(n.a.map(t => {
          const s = splitSign(t);
          if (mode === 'prime') return { neg: s.neg, h: P(s.body) };
          const d = Dv(s.body); const sd = splitSign(d);
          // «− (−a)» → «+ a»
          return { neg: s.neg !== sd.neg, h: sd.body.t === 'add' ? par(R(sd.body)) : R(sd.body) };
        }));
      case 'mul': {
        if (isNum(n.a[0])) {
          const c = n.a[0], core = n.a.length === 2 ? n.a[1] : MUL(n.a.slice(1));
          if (mode === 'prime') return R(c) + DOT + P(core);
          const inner = expand(core, 'value');
          const simple = core.t === 'var' || core.t === 'fn' && core.u.t === 'var' || core.t === 'pow' && core.b.t === 'var';
          return R(c) + DOT + (simple ? wv(Dv(core)) : par(inner));
        }
        const num = [], den = [];
        n.a.forEach(g => {
          if (g.t === 'pow' && isNum(g.e) && g.e.p < 0n && hasX(g.b)) { const pe = N(-g.e.p, g.e.q); den.push(isVal(pe, 1) ? g.b : POW(g.b, pe)); }
          else num.push(g);
        });
        if (den.length && num.some(hasX)) {
          const u = mk(num), v = mk(den), v2 = R(S(POW(v, N(2))));
          if (mode === 'prime') return frac(P(u) + DOT + wm(v) + OP('−') + wm(u) + DOT + P(v), v2);
          return frac(prod(Dv(u), v) + OP('−') + (isVal(Dv(v), 1) ? wm(u) : wm(u) + DOT + wv(Dv(v))), v2);
        }
        const u = n.a[0], v = mk(n.a.slice(1));
        if (mode === 'prime') return P(u) + DOT + wm(v) + OP('+') + wm(u) + DOT + P(v);
        const du = Dv(u), dv = Dv(v);
        const t1 = isVal(du, 1) ? wm(v) : wv(du) + DOT + wm(v);
        const t2 = isVal(dv, 1) ? wm(u) : wm(u) + DOT + wv(dv);
        return t1 + OP('+') + t2;
      }
      case 'pow': {
        const b = n.b, e = n.e;
        if (hasX(b) && !hasX(e)) {
          if (b.t === 'var') return mode === 'prime' ? null : R(Dv(n));
          const outer = S(MUL([e, POW(b, ADD([e, MONE]))]));
          return R(outer) + (mode === 'prime' ? DOT + P(b) : tail(mode, Dv(b)));
        }
        if (!hasX(b)) {
          const head = R(n) + DOT + 'ln ' + R(b);
          if (e.t === 'var') return mode === 'prime' ? null : R(Dv(n));
          return head + (mode === 'prime' ? DOT + P(e) : tail(mode, Dv(e)));
        }
        const inner = S(MUL([e, FN('ln', b)]));
        return R(n) + DOT + (mode === 'prime' ? P(inner) : wv(Dv(inner)));
      }
      case 'fn': {
        if (n.u.t === 'var') return mode === 'prime' ? null : R(Dv(n));
        const o = outerPrime(n.f, n.u);
        return wm(o) + (mode === 'prime' ? DOT + P(n.u) : tail(mode, Dv(n.u)));
      }
    }
  }
  function chain(f) {
    const res = Dv(f), out = [P(f)];
    for (const m of ['prime', 'value']) { let h = null; try { h = expand(f, m); } catch (e) {} if (h) out.push(h); }
    out.push(R(res));
    return out.filter((h, i) => i === 0 || h !== out[i - 1]);
  }


  /* =====================================================================
     ИНТЕГРАЛЫ: табличные, линейная подстановка, замена переменной,
     по частям, рациональные дроби, тригонометрия. Ответ проверяется
     дифференцированием (численно) — неверный ответ не показывается.
     ===================================================================== */
  const T_ = { t: 'const', name: 'T' };
  const ABS = u => FN('abs', u);
  const LNA = u => FN('ln', ABS(u));
  const nsub = (a, b) => nadd(a, nneg(b));
  const ndiv = (a, b) => N(a.p * b.q, a.q * b.p);
  const nval = n => Number(n.p) / Number(n.q);
  function replaceKey(n, k, by) {
    if (key(n) === k) return by;
    switch (n.t) {
      case 'add': return ADD(n.a.map(c => replaceKey(c, k, by)));
      case 'mul': return MUL(n.a.map(c => replaceKey(c, k, by)));
      case 'pow': return POW(replaceKey(n.b, k, by), replaceKey(n.e, k, by));
      case 'fn': return FN(n.f, replaceKey(n.u, k, by));
      default: return n;
    }
  }
  const tToX = n => replaceKey(n, 'T', X);
  const hasFc = n => !!((n.t === 'fn' && n.f === 'fact') || (n.a && n.a.some(hasFc)) || (n.b && (hasFc(n.b) || hasFc(n.e))) || (n.u && hasFc(n.u)));
  function linear(n) {
    if (hasFc(n)) return null;          // n = a·x + b, a — число ≠ 0
    if (!hasX(n)) return null;
    const d = Dv(n);
    if (!isNum(d) || isVal(d, 0)) return null;
    return { a: d, b: S(subs(n, ZERO)) };
  }
  // разложение многочленов: раскрыть скобки
  function mulExp(a, b) {
    const ta = a.t === 'add' ? a.a : [a], tb = b.t === 'add' ? b.a : [b];
    if (ta.length * tb.length > 120) throw new Error('big');
    const out = [];
    ta.forEach(x => tb.forEach(y => out.push(S(MUL([x, y])))));
    return S(ADD(out));
  }
  function expandAll(n) {
    n = S(n);
    switch (n.t) {
      case 'add': return S(ADD(n.a.map(expandAll)));
      case 'mul': return n.a.map(expandAll).reduce((p, c) => mulExp(p, c));
      case 'pow':
        if (n.b.t === 'add' && isInt(n.e) && n.e.p > 1n && n.e.p <= 12n) {
          const b = expandAll(n.b); let r = b;
          for (let i = 1n; i < n.e.p; i++) r = mulExp(r, b);
          return r;
        }
        return n;
      default: return n;
    }
  }
  // многочлены с рациональными коэффициентами
  function polyCoeffs(n) {
    let e; try { e = expandAll(n); } catch (er) { return null; }
    const terms = e.t === 'add' ? e.a : [e], c = [];
    const put = (k, v) => { while (c.length <= k) c.push(ZERO); c[k] = nadd(c[k], v); };
    for (const t of terms) {
      let coef = ONE, rest = t;
      if (t.t === 'mul' && isNum(t.a[0]) && t.a.length === 2) { coef = t.a[0]; rest = t.a[1]; }
      if (isNum(rest)) put(0, nmul(coef, rest));
      else if (rest.t === 'var') put(1, coef);
      else if (rest.t === 'pow' && rest.b.t === 'var' && isInt(rest.e) && rest.e.p > 0n && rest.e.p < 40n) put(Number(rest.e.p), coef);
      else return null;
    }
    while (c.length > 1 && isVal(c[c.length - 1], 0)) c.pop();
    return c.length ? c : [ZERO];
  }
  const deg = c => c.length - 1;
  function polyNode(c) { return S(ADD(c.map((v, k) => k === 0 ? v : MUL([v, POW(X, N(k))])))); }
  function polyDiv(A, B) {
    const q = []; let r = A.slice();
    for (let i = deg(A) - deg(B); i >= 0; i--) {
      const f = ndiv(r[i + deg(B)], B[deg(B)]); q[i] = f;
      for (let j = 0; j <= deg(B); j++) r[i + j] = nsub(r[i + j], nmul(f, B[j]));
    }
    for (let i = 0; i < q.length; i++) if (!q[i]) q[i] = ZERO;
    r = r.slice(0, Math.max(1, deg(B)));
    while (r.length > 1 && isVal(r[r.length - 1], 0)) r.pop();
    return { q: q.length ? q : [ZERO], r };
  }
  const polyEval = (c, x) => c.reduceRight((s, v) => nadd(nmul(s, x), v), ZERO);
  const polyDer = c => c.slice(1).map((v, k) => nmul(v, N(k + 1)));
  function divisors(n) { n = n < 0n ? -n : n; const out = []; for (let d = 1n; d <= n && d <= 400n; d++) if (n % d === 0n) out.push(d); return out; }
  function rationalRoots(c) {   // c — коэффициенты, корни-дроби p/q
    let L = 1n; c.forEach(v => { L = L * v.q / (gcd(L, v.q) || 1n); });
    const ic = c.map(v => v.p * (L / v.q));
    const roots = [];
    if (ic[0] === 0n) roots.push(ZERO);
    let k = 0; while (k < ic.length && ic[k] === 0n) k++;
    if (k < ic.length) {
      const ps = divisors(ic[k]), qs = divisors(ic[ic.length - 1]);
      for (const p of ps) for (const q of qs) for (const s of [1n, -1n]) {
        const r = N(s * p, q);
        if (isVal(polyEval(c, r), 0) && !roots.some(x => x.p === r.p && x.q === r.q)) roots.push(r);
      }
    }
    return roots;
  }

  const sqrtN = n => S(POW(n, HALF));
  // ∫ (p·x + q)/(α x² + β x + γ) dx
  function quadFrac(p, q, al, be, ga) {
    const den = polyNode([ga, be, al]);
    const h = ndiv(be, nmul(N(2), al)), k = nsub(ndiv(ga, al), nmul(h, h));
    const parts = [];
    if (!isVal(p, 0)) parts.push(MUL([ndiv(p, nmul(N(2), al)), LNA(den)]));
    const c = nsub(q, ndiv(nmul(p, be), nmul(N(2), al)));      // остаток при 1/den
    if (!isVal(c, 0)) {
      const D = nsub(nmul(N(4), nmul(al, ga)), nmul(be, be)), lin = S(ADD([MUL([nmul(N(2), al), X]), be]));   // D = 4αγ − β², 2αx + β
      if (D.p > 0n && h.q === 1n) { const ri = k.p === 1n ? sqrtN(ndiv(ONE, k)) : POW(sqrtN(k), MONE); parts.push(MUL([ndiv(c, al), ri, FN('arctan', MUL([ADD([X, h]), ri]))])); }
      else if (D.p > 0n) { const r = sqrtN(D); parts.push(MUL([nmul(N(2), c), POW(r, MONE), FN('arctan', MUL([lin, POW(r, MONE)]))])); }
      else if (D.p < 0n) {
        const m = sqrtN(nneg(D)); let lin2 = lin, m2 = m;
        if (D.q === 1n && al.q === 1n && be.q === 1n) {          // сокращаем общий множитель: (6t+8 ± 2√13) → (3t+4 ± √13)
          let sN = -D.p, k = 1n; for (let f = 2n; f * f <= sN; f++) while (sN % (f * f) === 0n) { sN /= f * f; k *= f; }
          const g = gcd(gcd(2n * al.p, be.p), k);
          if (g > 1n) { lin2 = S(ADD([MUL([N(2n * al.p / g), X]), N(be.p / g)])); m2 = S(MUL([N(k / g), POW(N(sN), HALF)])); }
        }
        parts.push(MUL([c, POW(m, MONE), LNA(MUL([ADD([lin2, MUL([MONE, m2])]), POW(ADD([lin2, m2]), MONE)]))]));
      }
      else parts.push(MUL([nmul(N(-2), c), POW(lin, MONE)]));
    }
    return S(ADD(parts.length ? parts : [ZERO]));
  }
  function tryRational(f, d) {
    const fs = f.t === 'mul' ? f.a : [f], num = [], den = [];
    fs.forEach(g => {
      if (g.t === 'pow' && isInt(g.e) && g.e.p < 0n && hasX(g.b)) den.push(POW(g.b, N(-g.e.p)));
      else num.push(g);
    });
    if (!den.length) return null;
    const A = polyCoeffs(mk(num)), B = polyCoeffs(mk(den));
    if (!A || !B || deg(B) < 1) return null;
    const parts = []; let R = A;
    if (deg(A) >= deg(B)) {
      const dv = polyDiv(A, B); R = dv.r;
      const Q = polyNode(dv.q); if (!isVal(Q, 0)) { const iq = integ(Q, d + 1); if (!iq) return null; parts.push(iq); }
    }
    if (!(R.length === 1 && isVal(R[0], 0))) {
      if (deg(B) === 1) parts.push(MUL([ndiv(R[0], B[1]), LNA(polyNode(B))]));
      else if (deg(B) === 2) parts.push(quadFrac(R[1] || ZERO, R[0], B[2], B[1], B[0]));
      else {                                                    // разные рациональные корни
        const roots = rationalRoots(B);
        if (roots.length !== deg(B)) return null;
        const dB = polyDer(B);
        roots.forEach(r => parts.push(MUL([ndiv(polyEval(R, r), polyEval(dB, r)), LNA(S(ADD([X, nneg(r)])))])));
      }
    }
    return S(ADD(parts));
  }

  // табличные интегралы от g(x) (аргумент — ровно x)
  function tableX(n) {
    if (n.t === 'var') return MUL([HALF, POW(X, N(2))]);
    if (n.t === 'pow' && n.b.t === 'var' && !hasX(n.e)) {
      if (isVal(n.e, -1)) return LNA(X);
      const e1 = S(ADD([n.e, ONE])); return MUL([POW(e1, MONE), POW(X, e1)]);
    }
    if (n.t === 'pow' && !hasX(n.b) && n.e.t === 'var') return MUL([n, POW(FN('ln', n.b), MONE)]);
    if (n.t === 'fn' && n.u.t === 'var') {
      switch (n.f) {
        case 'exp': return n;
        case 'sin': return MUL([MONE, FN('cos', X)]);
        case 'cos': return FN('sin', X);
        case 'tan': return MUL([MONE, LNA(FN('cos', X))]);
        case 'cot': return LNA(FN('sin', X));
        case 'sinh': return FN('cosh', X);
        case 'cosh': return FN('sinh', X);
        case 'tanh': return FN('ln', FN('cosh', X));
        case 'ln': return ADD([MUL([X, FN('ln', X)]), MUL([MONE, X])]);
        case 'arctan': return ADD([MUL([X, FN('arctan', X)]), MUL([N(-1, 2), FN('ln', ADD([ONE, POW(X, N(2))]))])]);
        case 'arccot': return ADD([MUL([X, FN('arccot', X)]), MUL([HALF, FN('ln', ADD([ONE, POW(X, N(2))]))])]);
        case 'arcsin': return ADD([MUL([X, FN('arcsin', X)]), POW(ADD([ONE, MUL([MONE, POW(X, N(2))])]), HALF)]);
        case 'arccos': return ADD([MUL([X, FN('arccos', X)]), MUL([MONE, POW(ADD([ONE, MUL([MONE, POW(X, N(2))])]), HALF)])]);
      }
    }
    if (n.t === 'pow' && n.b.t === 'fn' && n.b.u.t === 'var' && isInt(n.e)) {
      const f = n.b.f, e = Number(n.e.p);
      if (e === -2 && f === 'cos') return FN('tan', X);
      if (e === -2 && f === 'sin') return MUL([MONE, FN('cot', X)]);
      if (e === -2 && f === 'cosh') return FN('tanh', X);
      if (e === -2 && f === 'sinh') return MUL([MONE, POW(FN('tanh', X), MONE)]);
      if (e === 2 && f === 'tan') return ADD([FN('tan', X), MUL([MONE, X])]);
      if (e === 2 && f === 'cot') return ADD([MUL([MONE, FN('cot', X)]), MUL([MONE, X])]);
    }
    return null;
  }
  // g(a·x + b): табличный интеграл / a
  function tryTable(f) {
    let form = null, lin = null;
    if (f.t === 'var' || (f.t === 'pow' && f.b.t === 'var' && !hasX(f.e))) return tableX(f);
    if (f.t === 'fn' && (lin = linear(f.u))) form = FN(f.f, X);
    else if (f.t === 'pow' && !hasX(f.e) && (lin = linear(f.b))) form = POW(X, f.e);
    else if (f.t === 'pow' && !hasX(f.b) && (lin = linear(f.e))) form = POW(f.b, X);
    else if (f.t === 'pow' && f.b.t === 'fn' && isInt(f.e) && (lin = linear(f.b.u))) form = POW(FN(f.b.f, X), f.e);
    if (!form) return null;
    const G = tableX(form); if (!G) return null;
    const arg = f.t === 'fn' ? f.u : f.t === 'pow' && f.b.t === 'fn' ? f.b.u : hasX(f.b) ? f.b : f.e;
    return S(MUL([POW(lin.a, MONE), subs(G, arg)]));
  }
  // 1/(αx²+γ), 1/√(αx²+γ)
  function tryQuadRoot(f) {
    if (f.t !== 'pow' || !isNum(f.e)) return null;
    const c = polyCoeffs(f.b); if (!c || deg(c) !== 2) return null;
    const al = c[2], be = c[1], ga = c[0];
    if (isVal(f.e, -1)) return quadFrac(ZERO, ONE, al, be, ga);
    if (!(f.e.p === -1n && f.e.q === 2n)) return null;
    const h = ndiv(be, nmul(N(2), al)), k = nsub(ndiv(ga, al), nmul(h, h)), xh = S(ADD([X, h]));
    if (al.p > 0n) return MUL([POW(sqrtN(al), MONE), LNA(ADD([xh, POW(polyNode(pScale(c, ndiv(ONE, al))), HALF)]))]);
    if (k.p < 0n) {                                    // arcsin((−2αx − β)/√(β² − 4αγ))/√(−α)
      const Dl = nsub(nmul(be, be), nmul(N(4), nmul(al, ga))), lin = S(ADD([MUL([nmul(N(-2), al), X]), nneg(be)]));
      return MUL([POW(sqrtN(nneg(al)), MONE), FN('arcsin', MUL([lin, POW(sqrtN(Dl), MONE)]))]);
    }
    return null;
  }
  // замена переменной t = u(x)
  function candidates(f) {
    const out = new Map();
    (function walk(n, top) {
      if (n.t === 'add' || n.t === 'mul') n.a.forEach(c => walk(c, false));
      else if (n.t === 'pow') { walk(n.b, false); walk(n.e, false); }
      else if (n.t === 'fn') walk(n.u, false);
      if (!top && hasX(n) && n.t !== 'var' && !linear(n)) out.set(key(n), n);
    })(f, true);
    return [...out.values()].sort((a, b) => size(b) - size(a)).slice(0, 14);
  }
  function trySubst(f, d) {
    if (d > 3) return null;
    for (const u of candidates(f)) {
      const du = Dv(u); if (isVal(du, 0)) continue;
      const q = S(MUL([replaceKey(f, key(u), T_), POW(du, MONE)]));
      if (hasX(q)) continue;
      const qx = S(tToX(q));
      if (key(qx) === key(f)) continue;
      const h0 = HOW; const G = integ(qx, d + 1);
      if (G) { HOW = h0; howSet(d, { cap: '', line: '∫' + tH(qx) + '<span class="dx"> d<i>t</i></span>', steps: [NL(HW('занесение под знак дифференциала') + I('t') + ' = ' + R(u) + ', d' + I('t') + ' = ' + wm(du) + DOT + 'd' + I('x'))] }); return S(subs(G, u)); }
    }
    return null;
  }
  // по частям
  const isPolyNode = n => !!polyCoeffs(n) && hasX(n);
  const PARTS_DV = new Set(['exp', 'sin', 'cos', 'sinh', 'cosh']);
  const PARTS_U = new Set(['ln', 'arctan', 'arcsin', 'arccos', 'arccot']);
  function partsHow(d, u, dv, V, rest2) {
    howSet(d, { cap: '', line: wm(u) + DOT + wm(V) + OP('−') + '∫' + wm(rest2) + '<span class="dx"> d<i>x</i></span>',
      steps: [NL(HW('интегрирование по частям') + '∫' + I('u') + ' d' + I('v') + ' = ' + I('uv') + ' − ∫' + I('v') + ' d' + I('u')),
        NL(I('u') + ' = ' + R(u) + ', d' + I('v') + ' = ' + (isVal(dv, 1) ? '' : wm(dv)) + 'd' + I('x') + ' ⇒ d' + I('u') + ' = ' + wm(Dv(u)) + DOT + 'd' + I('x') + ', ' + I('v') + ' = ' + R(V))] });
  }
  function tryParts(f, d) {
    if (d > 6) return null;
    if (f.t === 'fn' && PARTS_U.has(f.f) && (!linear(f.u) || d <= 1) && d < 4) {          // ∫ arctg(√x) dx …
      const rest2 = S(MUL([X, Dv(f)])), h0 = HOW, I2 = integ(rest2, d + 1);
      if (I2) { HOW = h0; partsHow(d, f, ONE, X, rest2); return S(ADD([MUL([X, f]), MUL([MONE, I2])])); }
      HOW = h0;
    }
    if (f.t === 'pow' && f.b.t === 'fn' && f.b.f === 'ln' && f.b.u.t === 'var' && isInt(f.e) && f.e.p > 1n) {
      const rest2 = S(MUL([X, Dv(f)])), h0 = HOW, I2 = integ(rest2, d + 1);
      if (I2) { HOW = h0; partsHow(d, f, ONE, X, rest2); }
      return I2 ? S(ADD([MUL([X, f]), MUL([MONE, I2])])) : null;
    }
    if (f.t !== 'mul') return null;
    for (let i = 0; i < f.a.length; i++) {
      const g = f.a[i], rest = mk(f.a.filter((_, j) => j !== i));
      // ∫ P·g: g легко интегрируется (eˣ, sin, cos, aˣ)
      const easy = (g.t === 'fn' && PARTS_DV.has(g.f) && linear(g.u)) || (g.t === 'pow' && !hasX(g.b) && linear(g.e)) || (g.t === 'pow' && g.b.t === 'fn' && (g.b.f === 'sin' || g.b.f === 'cos') && linear(g.b.u) && isInt(g.e) && g.e.p > 1n && g.e.p < 5n);
      if (easy && isPolyNode(rest)) {
        const h0 = HOW;
        const G = integ(g, d + 1); if (!G) continue;
        const rest2 = S(MUL([Dv(rest), G])), I2 = integ(rest2, d + 1); if (!I2) { HOW = h0; continue; }
        HOW = h0; partsHow(d, rest, g, G, rest2);
        return S(ADD([MUL([rest, G]), MUL([MONE, I2])]));
      }
      // ∫ P·ln, P·arctg …: u = g, dv = P dx
      const hard = (g.t === 'fn' && PARTS_U.has(g.f) && (linear(g.u) || d < 3)) || (g.t === 'pow' && g.b.t === 'fn' && g.b.f === 'ln' && isInt(g.e) && g.e.p > 1n);
      if (hard && (isPolyNode(rest) || (rest.t === 'pow' && rest.b.t === 'var' && isNum(rest.e) && !isVal(rest.e, -1)))) {
        const h0 = HOW;
        const V = integ(rest, d + 1); if (!V) continue;
        const rest2 = S(MUL([V, Dv(g)])), I2 = integ(rest2, d + 1); if (!I2) { HOW = h0; continue; }
        HOW = h0; partsHow(d, g, rest, V, rest2);
        return S(ADD([MUL([g, V]), MUL([MONE, I2])]));
      }
    }
    // e^(ax+b)·sin(cx+d) / cos
    if (f.a.length === 2) {
      const e = f.a.find(g => g.t === 'fn' && g.f === 'exp' && linear(g.u));
      const t = f.a.find(g => g.t === 'fn' && (g.f === 'sin' || g.f === 'cos') && linear(g.u));
      if (e && t) {
        const a = linear(e.u).a, b = linear(t.u).a, den = nadd(nmul(a, a), nmul(b, b));
        const sn = FN('sin', t.u), cs = FN('cos', t.u);
        const body = t.f === 'sin' ? ADD([MUL([a, sn]), MUL([nneg(b), cs])]) : ADD([MUL([a, cs]), MUL([b, sn])]);
        howSet(d, { cap: '', line: R(S(MUL([POW(den, MONE), e, body]))), steps: [NL(HW('интегрирование по частям дважды') + I('u') + ' = ' + R(t) + ', d' + I('v') + ' = ' + R(e) + ' d' + I('x') + '; после второго раза получаем уравнение на искомый интеграл ' + I('J') + ' и выражаем ' + I('J'))] });
        return S(MUL([POW(den, MONE), e, body]));
      }
    }
    return null;
  }
  // тригонометрия: степени и произведения
  function tryTrig(f, d) {
    if (f.t === 'pow' && f.b.t === 'fn' && (f.b.f === 'sin' || f.b.f === 'cos') && isInt(f.e) && f.e.p > 1n && linear(f.b.u)) {
      const L = f.b.u, n = Number(f.e.p), other = f.b.f === 'sin' ? 'cos' : 'sin';
      if (n % 2 === 1) {   // sin^(2k+1) = sin·(1 − cos²)^k
        const r = MUL([f.b, POW(ADD([ONE, MUL([MONE, POW(FN(other, L), N(2))])]), N((n - 1) / 2))]);
        return integ(S(r), d + 1) || integ(expandAll(r), d + 1);
      }
      const half = MUL([HALF, ADD([ONE, MUL([f.b.f === 'sin' ? MONE : ONE, FN('cos', MUL([N(2), L]))])])]);
      return integ(expandAll(POW(half, N(n / 2))), d + 1);
    }
    if (f.t === 'mul' && f.a.length === 2 && f.a.every(g => g.t === 'fn' && (g.f === 'sin' || g.f === 'cos') && linear(g.u))) {
      let [p, q] = f.a; if (p.f === 'cos' && q.f === 'sin') [p, q] = [q, p];
      const A = p.u, B = q.u, s = S(ADD([A, B])), m = S(ADD([A, MUL([MONE, B])]));
      let r;
      if (p.f === 'sin' && q.f === 'cos') r = MUL([HALF, ADD([FN('sin', s), FN('sin', m)])]);
      else if (p.f === 'sin') r = MUL([HALF, ADD([FN('cos', m), MUL([MONE, FN('cos', s)])])]);
      else r = MUL([HALF, ADD([FN('cos', m), FN('cos', s)])]);
      const h0 = HOW, G = integ(S(r), d + 1); HOW = h0; if (!G) return null;
      const al = I('α'), bt = I('β');
      const fm = p.f === 'sin' && q.f === 'cos' ? 'sin ' + al + ' cos ' + bt + ' = ' + frac('1', '2') + '(sin(' + al + ' + ' + bt + ') + sin(' + al + ' − ' + bt + '))'
        : p.f === 'sin' ? 'sin ' + al + ' sin ' + bt + ' = ' + frac('1', '2') + '(cos(' + al + ' − ' + bt + ') − cos(' + al + ' + ' + bt + '))'
        : 'cos ' + al + ' cos ' + bt + ' = ' + frac('1', '2') + '(cos(' + al + ' − ' + bt + ') + cos(' + al + ' + ' + bt + '))';
      howSet(d, { cap: '', line: '∫' + wm(S(r)) + '<span class="dx"> d<i>x</i></span>', steps: [NL(HW('произведение в сумму') + fm)] });
      return G;
    }
    return null;
  }
  function tryExpand(f, d) {
    if (f.t !== 'mul' && f.t !== 'pow') return null;
    let e; try { e = expandAll(f); } catch (er) { return null; }
    if (key(e) === key(f)) return null;
    return integ(e, d + 1);
  }

  /* ===== v8: многочлены, рациональные дроби (общий случай), подстановки ===== */
  const pTrim = a => { a = a.slice(); while (a.length > 1 && isVal(a[a.length - 1], 0)) a.pop(); return a.length ? a : [ZERO]; };
  const pZero = a => pTrim(a).every(v => isVal(v, 0));
  function pAdd(a, b) { const n = Math.max(a.length, b.length), r = []; for (let i = 0; i < n; i++) r.push(nadd(a[i] || ZERO, b[i] || ZERO)); return pTrim(r); }
  const pScale = (a, c) => pTrim(a.map(v => nmul(v, c)));
  function pMul(a, b) { const r = []; for (let i = 0; i < a.length + b.length - 1; i++) r.push(ZERO); a.forEach((x, i) => b.forEach((y, j) => { r[i + j] = nadd(r[i + j], nmul(x, y)); })); return pTrim(r); }
  function pDivmod(A, B) { A = pTrim(A); B = pTrim(B); if (deg(A) < deg(B)) return { q: [ZERO], r: A }; const d = polyDiv(A, B); return { q: pTrim(d.q), r: pTrim(d.r) }; }
  function pGcd(A, B) { A = pTrim(A); B = pTrim(B); let it = 0; while (!pZero(B) && it++ < 50) { const r = pDivmod(A, B).r; A = B; B = r; } return pScale(A, ndiv(ONE, A[deg(A)])); }
  function pPow(a, k) { let r = [ONE]; for (let i = 0; i < k; i++) r = pMul(r, a); return r; }
  // рациональное выражение → [P, Q] (многочлены, Q приведён)
  function rat(n) {
    switch (n.t) {
      case 'num': return [[n], [ONE]];
      case 'var': return [[ZERO, ONE], [ONE]];
      case 'add': { let r = [[ZERO], [ONE]]; for (const c of n.a) { const s = rat(c); if (!s) return null; r = [pAdd(pMul(r[0], s[1]), pMul(s[0], r[1])), pMul(r[1], s[1])]; } return ratReduce(r); }
      case 'mul': { let r = [[ONE], [ONE]]; for (const c of n.a) { const s = rat(c); if (!s) return null; r = [pMul(r[0], s[0]), pMul(r[1], s[1])]; } return ratReduce(r); }
      case 'pow': {
        if (!isInt(n.e) || n.e.p > 40n || n.e.p < -40n) return null;
        const s = rat(n.b); if (!s) return null; const k = Number(n.e.p);
        return ratReduce(k >= 0 ? [pPow(s[0], k), pPow(s[1], k)] : [pPow(s[1], -k), pPow(s[0], -k)]);
      }
      default: return null;
    }
  }
  function ratReduce([P, Q]) {
    if (pZero(Q)) throw new Error('0');
    const g = pGcd(P, Q);
    if (deg(g) > 0) { P = pDivmod(P, g).q; Q = pDivmod(Q, g).q; }
    const lc = Q[deg(Q)]; return [pScale(P, ndiv(ONE, lc)), pScale(Q, ndiv(ONE, lc))];
  }
  function gauss(M, b) {
    const n = b.length, A = M.map((row, i) => row.concat([b[i]]));
    for (let c = 0; c < n; c++) {
      let p = c; while (p < n && isVal(A[p][c], 0)) p++;
      if (p === n) return null;
      [A[c], A[p]] = [A[p], A[c]];
      const inv = ndiv(ONE, A[c][c]);
      for (let j = c; j <= n; j++) A[c][j] = nmul(A[c][j], inv);
      for (let i = 0; i < n; i++) if (i !== c && !isVal(A[i][c], 0)) { const f = A[i][c]; for (let j = c; j <= n; j++) A[i][j] = nsub(A[i][j], nmul(f, A[c][j])); }
    }
    return A.map(r => r[n]);
  }
  function ostroRat(A, B, d) {                 // ∫A/B = P₁/Q₁ + ∫P₂/Q₂, Q₁ = НОД(B, B′)
    const Q1 = pGcd(B, polyDer(B)); if (deg(Q1) < 1) return null;
    const Q2 = pDivmod(B, Q1).q, H = pDivmod(pMul(Q2, polyDer(Q1)), Q1);
    if (!pZero(H.r)) return null;
    const n1 = deg(Q1), n2 = deg(Q2), n = deg(B), cols = [];
    const mon = i => Array.from({ length: i + 1 }, (_, k) => k === i ? ONE : ZERO);
    for (let i = 0; i < n1; i++) { const dxi = i ? pScale(mon(i - 1), N(i)) : [ZERO]; cols.push(pAdd(pMul(dxi, Q2), pScale(pMul(mon(i), H.q), MONE))); }
    for (let j = 0; j < n2; j++) cols.push(pMul(mon(j), Q1));
    const M = []; for (let i = 0; i < n; i++) M.push(cols.map(c => c[i] || ZERO));
    const sol = gauss(M, Array.from({ length: n }, (_, i) => A[i] || ZERO)); if (!sol) return null;
    const P1 = pTrim(sol.slice(0, n1)), P2 = pTrim(sol.slice(n1));
    const rest = pZero(P2) ? { F: ZERO } : integRat(P2, Q2, d + 1); if (!rest) return null;
    return { F: S(ADD([MUL([polyNode(P1), POW(polyNode(Q1), MONE)]), rest.F])), P1, Q1, P2, Q2 };
  }
  let HOW = null;                              // как найден интеграл верхнего уровня (для цепочки)
  const howSet = (d, h) => { if (d <= 1 && !HOW) HOW = h; };
  // ∫ A/B dx, B приведён, deg B ≥ 1 — простейшие дроби
  function integRat(A, B, d, noHow) {
    A = pTrim(A); B = pTrim(B);
    const parts = [], dec = [];
    const info = { B, polyQ: null };
    if (deg(A) >= deg(B)) { const qr = pDivmod(A, B); A = qr.r; const Qn = polyNode(qr.q); if (!isVal(Qn, 0)) { parts.push(integ(Qn, d + 1)); dec.push(Qn); info.polyQ = Qn; } }
    info.A = A;
    if (pZero(A)) return parts.every(Boolean) ? { F: S(ADD(parts)), dec: S(ADD(dec)), info } : null;
    if (B.slice(0, -1).every(v => isVal(v, 0))) {             // знаменатель xᵏ
      const g = expandAll(MUL([polyNode(A), POW(X, N(-deg(B)))]));
      parts.push(integ(g, d + 1)); dec.push(g);
    } else {
      let Bt = B; const facs = [];
      for (const r of rationalRoots(B)) { let m = 0; while (deg(Bt) > 0 && isVal(polyEval(Bt, r), 0)) { Bt = pDivmod(Bt, [nneg(r), ONE]).q; m++; } if (m) facs.push({ r, m }); }
      if (deg(Bt) > 2) {                                     // кратные квадратичные множители — метод Остроградского
        const o = ostroRat(A, B, d); if (!o) return null;
        info.ostro = o; parts.push(o.F);
        return parts.every(Boolean) ? { F: S(ADD(parts)), dec: S(ADD(dec.concat([MUL([polyNode(A), POW(polyNode(B), MONE)])]))), info } : null;
      }
      const basis = [], kinds = [];
      facs.forEach(({ r, m }) => { for (let j = 1; j <= m; j++) { basis.push(pDivmod(B, pPow([nneg(r), ONE], j)).q); kinds.push({ r, j }); } });
      if (deg(Bt) === 2) { const BB = pDivmod(B, Bt).q; basis.push(pMul(BB, [ZERO, ONE])); kinds.push({ q: 'p' }); basis.push(BB); kinds.push({ q: 'q' }); }
      const n = deg(B), M = [];
      for (let i = 0; i < n; i++) M.push(basis.map(p => p[i] || ZERO));
      const sol = gauss(M, Array.from({ length: n }, (_, i) => A[i] || ZERO)); if (!sol) return null;
      let pq = { p: ZERO, q: ZERO };
      info.facs = facs; info.Bt = Bt; info.sol = sol; info.kinds = kinds; info.pq = pq;
      kinds.forEach((k, i) => {
        const c = sol[i];
        if (k.q) { pq[k.q] = c; return; }
        if (isVal(c, 0)) return;
        const L = S(ADD([X, nneg(k.r)]));
        dec.push(MUL([c, POW(L, N(-k.j))]));
        parts.push(k.j === 1 ? MUL([c, LNA(L)]) : MUL([ndiv(c, N(1 - k.j)), POW(L, N(1 - k.j))]));
      });
      if (deg(Bt) === 2 && !(isVal(pq.p, 0) && isVal(pq.q, 0))) {
        dec.push(MUL([ADD([MUL([pq.p, X]), pq.q]), POW(polyNode(Bt), MONE)]));
        let Lq = 1n; Bt.forEach(v => { Lq = Lq * v.q / (gcd(Lq, v.q) || 1n); });   // целые коэффициенты
        let g = 0n; Bt.forEach(v => { g = gcd(g, v.p * (Lq / v.q)); }); const sc = N(Lq, g || 1n); info.sc = sc;
        parts.push(quadFrac(nmul(pq.p, sc), nmul(pq.q, sc), nmul(Bt[2], sc), nmul(Bt[1], sc), nmul(Bt[0], sc)));
      }
    }
    if (!parts.every(Boolean)) return null;
    return { F: S(ADD(parts)), dec: S(ADD(dec)), info };
  }
  const NL = h => '\u0001' + h;                 // строка-пояснение в цепочке (без «=»)
  const HW = c => '<span class="how">' + c + ':</span> ';
  function pfSteps(f, info) {
    const st = [];
    if (!info) return st;
    const left0 = info.polyQ ? ratHTML(info.A, info.B).replace(/<i>t<\/i>/g, '<i>x</i>') : R(f);
    if (info.polyQ) st.push(NL(HW('выделяем целую часть') + R(f) + ' = ' + R(info.polyQ) + OP('+') + left0));
    if (info.ostro) {
      const o = info.ostro, xr = h => h.replace(/<i>t<\/i>/g, '<i>x</i>');
      st.push(NL(HW('метод Остроградского') + '∫' + frac(I('P'), I('Q')) + 'd' + I('x') + ' = ' + frac(I('P') + '<sub>1</sub>', I('Q') + '<sub>1</sub>') + ' + ∫' + frac(I('P') + '<sub>2</sub>', I('Q') + '<sub>2</sub>') + 'd' + I('x') + ', ' + I('Q') + '<sub>1</sub> = НОД(' + I('Q') + ', ' + I('Q') + '′) = ' + R(polyNode(o.Q1))));
      st.push(NL(I('P') + '<sub>1</sub> = ' + R(polyNode(o.P1)) + ', ' + I('P') + '<sub>2</sub> = ' + R(polyNode(o.P2)) + ', ' + I('Q') + '<sub>2</sub> = ' + R(polyNode(o.Q2))));
      return st;
    }
    if (!info.kinds) return st;
    if (!info.polyQ && info.kinds.length && info.kinds.every(k => k.q) && deg(info.Bt) === 2) {      // (px + q)/(αx² + βx + γ)
      const sc = info.sc || ONE, Bs = pScale(info.Bt, sc), p = nmul(info.pq.p, sc), q = nmul(info.pq.q, sc);
      const al = Bs[2], be = Bs[1], ga = Bs[0], dB = [be, nmul(N(2), al)];
      const kD = ndiv(p, nmul(N(2), al)), rest = nsub(q, nmul(kD, be));
      const h = ndiv(be, nmul(N(2), al)), kk = nsub(ndiv(ga, al), nmul(h, h));
      const denH = R(polyNode(Bs)), dBH = R(polyNode(dB));
      const sqN = S(ADD([POW(S(ADD([X, h])), N(2)), kk])), sqI = R(POW(S(ADD([X, h])), N(2))) + OP(kk.p < 0n ? '−' : '+') + R(kk.p < 0n ? nneg(kk) : kk), sqH = (isVal(al, 1) ? sqI : R(al) + par(sqI));
      const cf = c => isVal(c, 1) ? '' : isVal(c, -1) ? '−' : R(c) + DOT;
      if (!isVal(p, 0) && !isVal(rest, 0)) st.push(NL(HW('выделяем в числителе производную знаменателя') + '(' + denH + ')′ = ' + dBH + ', ' + R(polyNode([q, p])) + ' = ' + cf(kD) + par(dBH) + OP(rest.p < 0n ? '−' : '+') + R(rest.p < 0n ? nneg(rest) : rest)));
      if (!isVal(rest, 0)) st.push(NL(HW('выделяем полный квадрат') + denH + ' = ' + sqH));
      if (!st.length) return st;
      let ln = '';
      if (!isVal(kD, 0)) ln += cf(kD) + '∫' + frac(dBH, denH) + 'd' + I('x');
      if (!isVal(rest, 0)) { const rr = ndiv(rest, al), neg = rr.p < 0n, ra = neg ? nneg(rr) : rr; ln += (ln ? OP(neg ? '−' : '+') : neg ? '−' : '') + (isVal(ra, 1) ? '' : R(ra) + DOT) + '∫' + frac('d' + I('x'), sqI); }
      st.line = ln;
      return st;
    }
    const nLin = info.kinds.filter(k => !k.q).length, quad = info.kinds.some(k => k.q);
    if (nLin + (quad ? 1 : 0) < 2 && !(nLin >= 1 && info.kinds.some(k => k.j > 1))) return st;
    const LET = 'ABCDEFGHKLMNPQ'.split(''); let li = 0; const terms = [], vals = [];
    const scQ = info.sc || ONE;
    info.kinds.forEach((k, i) => {
      if (k.q) return;
      const Lx = R(S(ADD([X, nneg(k.r)]))), den = k.j > 1 ? par(Lx) + '<sup>' + k.j + '</sup>' : Lx;
      const L = LET[li++]; terms.push(frac(I(L), den)); vals.push(I(L) + ' = ' + R(info.sol[i]));
    });
    if (quad) {
      const L1 = LET[li++], L2 = LET[li++];
      terms.push(frac(I(L1) + I('x') + OP('+') + I(L2), R(polyNode(pScale(info.Bt, scQ)))));
      vals.push(I(L1) + ' = ' + R(nmul(info.pq.p, scQ)), I(L2) + ' = ' + R(nmul(info.pq.q, scQ)));
    }
    const facH = [];
    info.facs.forEach(({ r, m }) => { const Lx = R(S(ADD([X, nneg(r)]))), bare = isVal(r, 0); facH.push(m > 1 ? (bare ? Lx : par(Lx)) + '<sup>' + m + '</sup>' : bare ? Lx : par(Lx)); });
    if (quad) facH.push(par(R(polyNode(pScale(info.Bt, scQ)))));
    st.push(NL(HW('метод неопределённых коэффициентов') + left0 + ' = ' + terms.join(OP('+'))));
    st.push(NL('общий знаменатель ' + facH.join('') + ', сравниваем коэффициенты при ' + I('x') + '<sup><i>k</i></sup>:'));
    st.push(NL(vals.join(', ')));
    const pcs = [];
    if (info.polyQ) { const sp = splitSign(info.polyQ); pcs.push({ neg: sp.neg, h: R(sp.body) }); }
    info.kinds.forEach((k, i) => {
      if (k.q || isVal(info.sol[i], 0)) return;
      const c = info.sol[i], L = S(ADD([X, nneg(k.r)])), den = k.j > 1 ? par(R(L)) + '<sup>' + k.j + '</sup>' : R(L);
      const cc = c.p < 0n ? nneg(c) : c;
      pcs.push({ neg: c.p < 0n, h: isInt(cc) ? frac(R(cc), den) : frac(R(N(cc.p)), (cc.q !== 1n ? String(cc.q) + DOT : '') + (k.j > 1 || cc.q === 1n ? den : par(R(L)))) });
    });
    if (quad) {
      const pp = nmul(info.pq.p, scQ), qq = nmul(info.pq.q, scQ);
      if (!(isVal(pp, 0) && isVal(qq, 0))) {
        let Lc = 1n; [pp, qq].forEach(v => { Lc = blcm(Lc, v.q); });
        let numP = [nmul(qq, N(Lc)), nmul(pp, N(Lc))], neg = false;
        if ((isVal(numP[1], 0) ? numP[0] : numP[1]).p < 0n) { numP = numP.map(nneg); neg = true; }
        const den = (Lc !== 1n ? String(Lc) + DOT : '') + (Lc !== 1n ? par(R(polyNode(pScale(info.Bt, scQ)))) : R(polyNode(pScale(info.Bt, scQ))));
        pcs.push({ neg, h: frac(R(polyNode(numP)), den) });
      }
    }
    st.line = '∫' + par(signed(pcs)) + '<span class="dx"> d<i>x</i></span>';
    return st;
  }
  function tryRational2(f, d) {
    const r = rat(f); if (!r || deg(r[1]) < 1) return null;
    const res = integRat(r[0], r[1], d); if (!res) return null;
    const st = pfSteps(f, res.info);
    if (st.line || key(res.dec) !== key(f)) howSet(d, { line: st.line || '∫' + par(R(res.dec)) + '<span class="dx"> d<i>x</i></span>', cap: st.line ? '' : 'простейшие дроби', steps: st });
    return res.F;
  }
  // ∫ g(u) du по переменной X, затем u → back
  function integU(g, d) {
    const r = rat(g);
    if (r && deg(r[1]) >= 1) { const res = integRat(r[0], r[1], d + 1); return res ? res.F : null; }
    let e; try { e = expandAll(g); } catch (er) { return null; }
    return integ(e, d + 1);
  }
  function ratHTML(P, Q, sym) {
    let L = 1n; P.concat(Q).forEach(v => { L = L * v.q / (gcd(L, v.q) || 1n); });
    let P2 = P.map(v => nmul(v, N(L))), Q2 = Q.map(v => nmul(v, N(L)));
    let g = 0n; P2.concat(Q2).forEach(v => { g = gcd(g, v.p); }); if (g > 1n) { P2 = P2.map(v => ndiv(v, N(g))); Q2 = Q2.map(v => ndiv(v, N(g))); }
    if (Q2[deg(Q2)].p < 0n) { P2 = P2.map(nneg); Q2 = Q2.map(nneg); }
    const h = c => tH(polyNode(c));
    return deg(Q2) === 0 && isVal(Q2[0], 1) ? h(P2) : frac(h(P2), h(Q2));
  }
  const tH = g => R(S(g)).replace(/<i>x<\/i>/g, '<i>t</i>');
  function tLine(g, sub) { const r = rat(g); return r && deg(r[1]) >= 1 ? { line: '∫' + ratHTML(r[0], r[1]) + '<span class="dx"> d<i>t</i></span>', cap: sub } : dtLine(g, sub); }
  const dtLine = (g, sub) => ({ line: '∫' + tH(g) + '<span class="dx"> d<i>t</i></span>', cap: sub });
  // sinᵃ·cosᵇ (a или b нечётное; или оба чётные ≥ 0)
  function tryTrigOdd(f, d) {
    const fs = f.t === 'mul' ? f.a : [f]; let L = null, a = 0, b = 0;
    for (const g of fs) {
      let base = g, e = 1;
      if (g.t === 'pow' && isInt(g.e)) { base = g.b; e = Number(g.e.p); }
      if (base.t !== 'fn' || !['sin', 'cos', 'tan', 'cot'].includes(base.f)) return null;
      if (L && key(L) !== key(base.u)) return null; L = base.u;
      if (base.f === 'sin') a += e; else if (base.f === 'cos') b += e;
      else if (base.f === 'tan') { a += e; b -= e; } else { a -= e; b += e; }
    }
    const lin = L && linear(L); if (!lin) return null;
    const inv = POW(lin.a, MONE), U2 = ADD([ONE, MUL([MONE, POW(X, N(2))])]);
    const xl = L.t === 'var' ? I('x') : par(R(L));
    if (Math.abs(b) % 2 === 1) {                           // t = sin
      const g = S(MUL([POW(X, N(a)), POW(U2, N((b - 1) / 2))])); const G = integU(g, d); if (!G) return null;
      { const hl = tLine(S(MUL([inv, g])), ''); hl.steps = [NL(HW('занесение под знак дифференциала') + 'cos ' + xl + ' d' + I('x') + ' = d(sin ' + xl + '), ' + I('t') + ' = sin ' + xl)]; howSet(d, hl); }
      return S(MUL([inv, subs(G, FN('sin', L))]));
    }
    if (Math.abs(a) % 2 === 1) {                           // t = cos
      const g = S(MUL([MONE, POW(X, N(b)), POW(U2, N((a - 1) / 2))])); const G = integU(g, d); if (!G) return null;
      { const hl = tLine(S(MUL([inv, g])), ''); hl.steps = [NL(HW('занесение под знак дифференциала') + 'sin ' + xl + ' d' + I('x') + ' = −d(cos ' + xl + '), ' + I('t') + ' = cos ' + xl)]; howSet(d, hl); }
      return S(MUL([inv, subs(G, FN('cos', L))]));
    }
    if (a >= 0 && b >= 0 && a + b > 0 && d < 6) {          // понижение степени
      const c2 = FN('cos', MUL([N(2), L]));
      const r = MUL([POW(MUL([HALF, ADD([ONE, MUL([MONE, c2])])]), N(a / 2)), POW(MUL([HALF, ADD([ONE, c2])]), N(b / 2))]);
      const e = S(expandAll(r)), h0 = HOW, G = integ(e, d + 1); HOW = h0; if (!G) return null;
      const fm = [], L2 = L.t === 'var' ? '2' + I('x') : '2' + par(R(L));
      if (a) fm.push('sin<sup>2</sup>' + xl + ' = ' + frac('1 − cos ' + L2, '2'));
      if (b) fm.push('cos<sup>2</sup>' + xl + ' = ' + frac('1 + cos ' + L2, '2'));
      howSet(d, { cap: '', line: '∫' + wm(e) + '<span class="dx"> d<i>x</i></span>', steps: [NL(HW('понижение степени') + fm.join(', '))] });
      return G;
    }
    return null;
  }
  // универсальная подстановка t = tg(x/2)
  function tryWeier(f, d) {
    let trig = false;
    function w(n) {
      switch (n.t) {
        case 'var': throw new Error('x');
        case 'add': return ADD(n.a.map(w));
        case 'mul': return MUL(n.a.map(w));
        case 'pow': if (hasX(n.e)) throw new Error('x'); return POW(w(n.b), n.e);
        case 'fn': {
          if (n.u.t !== 'var') throw new Error('x'); trig = true;
          const t2 = POW(X, N(2)), den = POW(ADD([ONE, t2]), MONE), om = ADD([ONE, MUL([MONE, t2])]);
          if (n.f === 'sin') return MUL([N(2), X, den]);
          if (n.f === 'cos') return MUL([om, den]);
          if (n.f === 'tan') return MUL([N(2), X, POW(om, MONE)]);
          if (n.f === 'cot') return MUL([om, POW(MUL([N(2), X]), MONE)]);
          throw new Error('x');
        }
        default: return n;
      }
    }
    let g; try { g = w(f); } catch (e) { return null; }
    if (!trig) return null;
    g = MUL([g, N(2), POW(ADD([ONE, POW(X, N(2))]), MONE)]);
    const r = rat(g); if (!r || deg(r[1]) < 1) return null;
    const res = integRat(r[0], r[1], d + 1); if (!res) return null;
    const tt = I('t'), t2 = tt + '<sup>2</sup>', uses = new Set(); (function sc(n) { if (n.t === 'fn') uses.add(n.f); if (n.a) n.a.forEach(sc); if (n.b) { sc(n.b); sc(n.e); } if (n.u) sc(n.u); })(f);
    const fm = [];
    if (uses.has('sin')) fm.push('sin ' + I('x') + ' = ' + frac('2' + tt, '1 + ' + t2));
    if (uses.has('cos')) fm.push('cos ' + I('x') + ' = ' + frac('1 − ' + t2, '1 + ' + t2));
    if (uses.has('tan')) fm.push('tg ' + I('x') + ' = ' + frac('2' + tt, '1 − ' + t2));
    if (uses.has('cot')) fm.push('ctg ' + I('x') + ' = ' + frac('1 − ' + t2, '2' + tt));
    fm.push('d' + I('x') + ' = ' + frac('2d' + tt, '1 + ' + t2));
    howSet(d, { line: '∫' + ratHTML(r[0], r[1]) + '<span class="dx"> d<i>t</i></span>', cap: '', steps: [NL(HW('универсальная тригонометрическая подстановка') + tt + ' = tg ' + frac(I('x'), '2') + ':'), NL(fm.join(', '))] });
    return S(subs(res.F, FN('tan', MUL([HALF, X]))));
  }
  // корни: P/√(ax²+bx+c), P·√(…), √((x+a)/(x+b)), P·(ax+b)^(k/2)
  let DOMAIN = null;
  function ostro(Pc, Qc, d) {     // ∫P/√Q = U·√Q + λ∫dx/√Q
    const n = deg(Pc), Qn = polyNode(Qc), sq = POW(Qn, HALF), dQ = polyDer(Qc);
    const I0 = tryQuadRoot(POW(Qn, N(-1, 2))); if (!I0) return null;
    if (n === 0 || pZero(Pc)) return { F: S(MUL([Pc[0], I0])), U: [ZERO], lam: Pc[0] };
    const cols = [];
    for (let j = 0; j < n; j++) {
      const xj = Array.from({ length: j + 1 }, (_, i) => i === j ? ONE : ZERO);
      const dxj = j ? Array.from({ length: j }, (_, i) => i === j - 1 ? N(j) : ZERO) : [ZERO];
      cols.push(pAdd(pMul(dxj, Qc), pScale(pMul(xj, dQ), HALF)));
    }
    cols.push([ONE]);
    const M = []; for (let i = 0; i <= n; i++) M.push(cols.map(c => c[i] || ZERO));
    const sol = gauss(M, Array.from({ length: n + 1 }, (_, i) => Pc[i] || ZERO)); if (!sol) return null;
    const U = sol.slice(0, n), lam = sol[n];
    return { F: S(ADD([MUL([polyNode(U), sq]), MUL([lam, I0])])), U, lam, Qn };
  }
  function tryAlgebraic(f, d) {
    let fs = f.t === 'mul' ? f.a : [f], ratio = false;
    const flat = [];
    for (const g of fs) {
      if (g.t === 'pow' && isNum(g.e) && g.e.q === 2n && g.b.t === 'mul') {
        ratio = true;
        g.b.a.forEach(h => { if (isNum(h)) flat.push(S(POW(h, g.e))); else if (h.t === 'pow' && isInt(h.e)) flat.push(POW(h.b, nmul(h.e, g.e))); else flat.push(POW(h, g.e)); });
      } else flat.push(g);
    }
    const halfs = [], polys = [];
    for (const g of flat) {
      if (!hasX(g)) { polys.push(g); continue; }
      if (g.t === 'pow' && isNum(g.e) && g.e.q === 2n && polyCoeffs(g.b) && deg(polyCoeffs(g.b)) >= 1) halfs.push(g);
      else if (polyCoeffs(g)) polys.push(g);
      else return null;
    }
    if (!halfs.length) return null;
    let P = polyCoeffs(mk(polys)); if (!P) return null;
    const hs = halfs.map(h => ({ c: polyCoeffs(h.b), e: h.e, b: h.b }));
    if (hs.length === 1 && deg(hs[0].c) === 1) {          // t = ax + b
      const { c, e, b } = hs[0], a = c[1];
      const xt = S(MUL([POW(a, MONE), ADD([X, nneg(c[0])])]));
      const g = expandAll(MUL([POW(a, MONE), expandAll(subs(polyNode(P), xt)), POW(X, e)]));
      const G = integ(g, d + 1); if (!G) return null;
      howSet(d, dtLine(g, '<i>t</i> = ' + R(b)));
      return S(subs(G, b));
    }
    let Q;
    if (hs.length === 1 && deg(hs[0].c) === 2 && (isVal(hs[0].e, -1) || hs[0].e.p === -1n || hs[0].e.p === 1n)) {
      Q = hs[0].c; if (hs[0].e.p === 1n) P = pMul(P, Q); else if (hs[0].e.p !== -1n) return null;
    } else if (hs.length === 2 && hs.every(h => deg(h.c) === 1 && (h.e.p === 1n || h.e.p === -1n))) {
      Q = pMul(hs[0].c, hs[1].c);
      hs.forEach(h => { if (h.e.p === 1n) P = pMul(P, h.c); });
      if (ratio) DOMAIN = hs.map(h => h.b);
    } else return null;
    const o = ostro(P, Q, d); if (!o) return null;
    if (deg(P) > 0) howSet(d, { cap: '', steps: (hs.length === 1 && hs[0].e.p === 1n ? [NL(R(f) + ' = ' + frac(R(S(MUL([mk(polys), polyNode(Q)]))), R(POW(polyNode(Q), HALF))))] : []).concat([
        NL(HW('метод неопределённых коэффициентов') + '∫' + frac(I('P') + '<sub><i>n</i></sub>(' + I('x') + ')', '√' + I('Q')) + 'd' + I('x') + ' = ' + I('U') + '<sub><i>n</i>−1</sub>(' + I('x') + ')√' + I('Q') + ' + λ∫' + frac('d' + I('x'), '√' + I('Q'))),
        NL('дифференцируем обе части и сравниваем коэффициенты: ' + I('U') + ' = ' + R(polyNode(o.U)) + ', λ = ' + R(o.lam))]), line: wm(polyNode(o.U)) + DOT + R(POW(polyNode(Q), HALF)) + OP(o.lam.p < 0n ? '−' : '+') + (isVal(o.lam, 1) || isVal(o.lam, -1) ? '' : R(o.lam.p < 0n ? nneg(o.lam) : o.lam) + DOT) + '∫' + frac('d<i>x</i>', R(POW(polyNode(Q), HALF))) });
    return o.F;
  }

  /* ===== v19: Чебышёв, корни x^(1/n), t = e^x, t = xᵏ ===== */
  const blcm = (a, b) => a / (gcd(a, b) || 1n) * b;
  function monoX(t) {                               // c·xᵉ → {c, e}
    if (t.t === 'var') return { c: ONE, e: ONE };
    if (t.t === 'pow' && t.b.t === 'var' && isNum(t.e)) return { c: ONE, e: t.e };
    if (t.t === 'mul' && t.a.length === 2 && isNum(t.a[0])) { const m = monoX(t.a[1]); if (m && isVal(m.c, 1)) return { c: t.a[0], e: m.e }; }
    return null;
  }
  function backT(G, back) { return S(subs(G, back)); }
  function tryCheb(f, d) {
    const fs = f.t === 'mul' ? f.a : [f]; let c = ONE, m = ZERO, bin = null;
    for (const g of fs) {
      if (!hasX(g)) { if (!isNum(g)) return null; c = nmul(c, g); continue; }
      const mo = monoX(g); if (mo) { c = nmul(c, mo.c); m = nadd(m, mo.e); continue; }
      if (!bin && g.t === 'pow' && isNum(g.e) && g.b.t === 'add' && g.b.a.length === 2) {
        const cn = g.b.a.find(z => !hasX(z)), mt = g.b.a.find(hasX), m2 = mt && monoX(mt);
        if (cn && isNum(cn) && m2 && !isVal(m2.e, 0)) { bin = { a: cn, b: m2.c, n: m2.e, p: g.e }; continue; }
      }
      return null;
    }
    if (!bin) return null;
    const { a, b, n, p } = bin;
    if (isInt(p) && isInt(m) && isInt(n)) return null;          // обычная рациональная функция
    const k = ndiv(nadd(m, ONE), n);
    let g, back, cas;
    const tt = I('t');
    if (isInt(p)) {                                             // 1) p ∈ ℤ: x = t^N
      const L = blcm(m.q, n.q), NN = N(L);
      g = MUL([c, POW(X, nmul(m, NN)), POW(ADD([a, MUL([b, POW(X, nmul(n, NN))])]), p), NN, POW(X, N(L - 1n))]);
      back = POW(X, N(1n, L));
      cas = [NL(I('p') + ' = ' + R(p) + ' ∈ ℤ ⇒ ' + I('x') + ' = ' + tt + '<sup>' + L + '</sup>, d' + I('x') + ' = ' + L + tt + (L - 1n === 1n ? '' : '<sup>' + (L - 1n) + '</sup>') + 'd' + tt + ' (' + tt + ' = ' + R(back) + ')')];
    } else {
      let mm = m, nn = n, aa = a, bb = b, ok = isInt(k), j = null;
      if (!ok) { j = nadd(k, p); if (!isInt(j)) return null; mm = nadd(m, nmul(n, p)); nn = nneg(n); aa = b; bb = a; }
      const kk = ndiv(nadd(mm, ONE), nn), s = p.q, sN = N(s);
      if (!isInt(kk)) return null;
      // u = x^nn, t = (aa + bb·u)^(1/s): u = (tˢ − aa)/bb
      const u = MUL([POW(bb, MONE), ADD([POW(X, sN), nneg(aa)])]);
      g = MUL([c, POW(nn, MONE), POW(u, nadd(kk, MONE)), POW(X, nmul(p, sN)), sN, POW(bb, MONE), POW(X, N(s - 1n))]);
      back = POW(ADD([aa, MUL([bb, POW(X, nn)])]), N(1n, s));
      cas = [NL((ok ? frac(I('m') + ' + 1', I('n')) + ' = ' + R(k) : frac(I('m') + ' + 1', I('n')) + ' + ' + I('p') + ' = ' + R(j)) + ' ∈ ℤ ⇒ ' + tt + ' = ' + R(back) + (ok ? '' : ' = ' + R(POW(ADD([MUL([a, POW(X, nneg(n))]), b]), N(1n, s)))))];
    }
    g = S(g);
    const r = rat(g); if (!r) return null;
    const h0 = HOW;
    const G = deg(r[1]) >= 1 ? (integRat(r[0], r[1], d + 1) || {}).F : integ(g, d + 1);
    HOW = h0; if (!G) return null;
    DOMAIN = [X];
    howSet(d, { cap: '', line: '∫' + (deg(r[1]) >= 1 ? ratHTML(r[0], r[1]) : tH(g)) + '<span class="dx"> d<i>t</i></span>',
      steps: [NL(HW('дифференциальный бином (подстановки Чебышёва)') + I('x') + '<sup><i>m</i></sup>(' + I('a') + ' + ' + I('b') + I('x') + '<sup><i>n</i></sup>)<sup><i>p</i></sup>: ' + I('m') + ' = ' + R(m) + ', ' + I('n') + ' = ' + R(n) + ', ' + I('p') + ' = ' + R(p))].concat(cas) });
    return backT(G, back);
  }
  function tryRootSub(f, d) {                       // R(x, x^(1/q₁), …): x = t^N
    let L = 1n, fr = false;
    try {
      (function sc(n) {
        if (!hasX(n)) return;
        if (n.t === 'var') return;
        if (n.t === 'pow' && n.b.t === 'var' && isNum(n.e)) { if (n.e.q !== 1n) { fr = true; L = blcm(L, n.e.q); } return; }
        if (n.t === 'pow') { if (!isInt(n.e)) throw 0; sc(n.b); return; }
        if (n.t === 'add' || n.t === 'mul') { n.a.forEach(sc); return; }
        if (n.t === 'fn' && n.f !== 'abs') { sc(n.u); return; }
        throw 0;
      })(f);
    } catch (e) { return null; }
    if (!fr || L > 24n) return null;
    const NN = N(L);
    const w = n => !hasX(n) ? n : n.t === 'var' ? POW(X, NN) : n.t === 'pow' && n.b.t === 'var' ? POW(X, nmul(n.e, NN)) : n.t === 'pow' ? POW(w(n.b), n.e) : n.t === 'fn' ? FN(n.f, w(n.u)) : n.t === 'add' ? ADD(n.a.map(w)) : MUL(n.a.map(w));
    const g = S(MUL([w(f), NN, POW(X, N(L - 1n))]));
    const r = rat(g) || [null, [ONE]];
    const h0 = HOW; const G = integU(g, d); HOW = h0; if (!G) return null;
    DOMAIN = [X];
    const tt = I('t'), back = POW(X, N(1n, L));
    howSet(d, { cap: '', line: '∫' + (deg(r[1]) >= 1 ? ratHTML(r[0], r[1]) : tH(g)) + '<span class="dx"> d<i>t</i></span>',
      steps: [NL(HW('замена переменной (избавляемся от корней)') + I('x') + ' = ' + tt + '<sup>' + L + '</sup>, d' + I('x') + ' = ' + L + tt + (L - 1n === 1n ? '' : '<sup>' + (L - 1n) + '</sup>') + 'd' + tt + ', ' + tt + ' = ' + R(back))] });
    return backT(G, back);
  }
  function tryExpSub(f, d) {                        // R(e^(cx)): t = e^(gx)
    const cs = [];
    try {
      (function sc(n) {
        if (!hasX(n)) return;
        if (n.t === 'fn' && n.f === 'exp') { const l = linear(n.u); if (!l || !isVal(l.b || ZERO, 0)) throw 0; cs.push(l.a); return; }
        if (n.t === 'pow') { if (!isInt(n.e)) throw 0; sc(n.b); return; }
        if (n.t === 'add' || n.t === 'mul') { n.a.forEach(sc); return; }
        throw 0;
      })(f);
    } catch (e) { return null; }
    if (!cs.length) return null;
    let gp = 0n, gq = 1n; cs.forEach(c => { gp = gcd(gp, c.p); gq = blcm(gq, c.q); });
    const gN = N(gp, gq);
    const w = n => !hasX(n) ? n : n.t === 'fn' ? POW(X, ndiv(linear(n.u).a, gN)) : n.t === 'pow' ? POW(w(n.b), n.e) : n.t === 'add' ? ADD(n.a.map(w)) : MUL(n.a.map(w));
    const g = S(MUL([w(f), POW(MUL([gN, X]), MONE)]));
    const r = rat(g); if (!r) return null;
    const h0 = HOW; const G = integU(g, d); HOW = h0; if (!G) return null;
    const back = FN('exp', S(MUL([gN, X]))), tt = I('t');
    howSet(d, { cap: '', line: '∫' + (deg(r[1]) >= 1 ? ratHTML(r[0], r[1]) : tH(g)) + '<span class="dx"> d<i>t</i></span>',
      steps: [NL(HW('замена переменной') + tt + ' = ' + R(back) + ', d' + I('x') + ' = ' + frac('d' + tt, (isVal(gN, 1) ? '' : R(gN)) + tt))] });
    return backT(G, back);
  }
  function trySubPow(f, d) {                        // xᵏ⁻¹dx = d(xᵏ)/k
    if (d > 4) return null;
    for (let k = 2; k <= 8; k++) {
      let q = S(MUL([f, POW(MUL([N(k), POW(X, N(k - 1))]), MONE)]));
      if (f.t === 'mul') {
        const pf = f.a.filter(g => g.t === 'add' && polyCoeffs(g)), of = f.a.filter(g => !pf.includes(g));
        const Pc = pf.length && polyCoeffs(mk(pf));
        if (Pc && deg(Pc) >= k - 1 && Pc.slice(0, k - 1).every(v => isVal(v, 0))) q = S(MUL([N(1, k), polyNode(Pc.slice(k - 1))].concat(of)));
      }
      let ok = true, any = false;
      const w = n => {
        if (!hasX(n)) return n;
        if (n.t === 'var') { ok = false; return n; }
        if (n.t === 'pow' && n.b.t === 'var') { const e = ndiv(n.e, N(k)); if (!isInt(e)) { ok = false; return n; } any = true; return POW(T_, e); }
        if (n.t === 'pow') return POW(w(n.b), w(n.e));
        if (n.t === 'fn') return FN(n.f, w(n.u));
        if (n.t === 'add') return ADD(n.a.map(w));
        if (n.t === 'mul') return MUL(n.a.map(w));
        ok = false; return n;
      };
      const qt = w(q); if (!ok || !any) continue;
      const qx = S(tToX(qt)); if (key(qx) === key(f)) continue;
      const h0 = HOW; const G = integ(qx, d + 1); HOW = h0;
      if (!G) continue;
      howSet(d, { cap: '', line: '∫' + tH(qx) + '<span class="dx"> d<i>t</i></span>',
        steps: [NL(HW('занесение под знак дифференциала') + (k === 2 ? I('x') : I('x') + '<sup>' + (k - 1) + '</sup>') + 'd' + I('x') + ' = ' + frac('d(' + I('x') + '<sup>' + k + '</sup>)', String(k)) + ', ' + I('t') + ' = ' + I('x') + '<sup>' + k + '</sup>')] });
      return S(subs(G, POW(X, N(k))));
    }
    return null;
  }

  /* ===== v20: семинары — дробно-линейная иррациональность, Q(x)e^(ax), t = tg x ===== */
  function tryFracRoot(f, d) {                      // R(x, ((αx+β)/(x+δ))^(k/s)): t = ((αx+β)/(x+δ))^(1/s)
    const pows = []; let bad = false;
    (function sc(n) {
      if (bad || !hasX(n)) return;
      if (n.t === 'var') return;
      if (n.t === 'pow' && isNum(n.e) && n.e.q > 1n) { pows.push(n); return; }
      if (n.t === 'pow') { if (!isInt(n.e)) { bad = true; return; } sc(n.b); return; }
      if (n.t === 'add' || n.t === 'mul') { n.a.forEach(sc); return; }
      bad = true;
    })(f);
    if (bad || !pows.length) return null;
    const bk = key(pows[0].b); if (pows.some(p => key(p.b) !== bk)) return null;
    const B = pows[0].b, r = rat(B);
    if (!r || deg(r[0]) > 1 || deg(r[1]) !== 1) return null;
    const al = r[0][1] || ZERO, be = r[0][0], de = r[1][0];          // B = (αx + β)/(x + δ)
    if (isVal(nsub(nmul(al, de), be), 0)) return null;
    let s = 1n; pows.forEach(p => { s = blcm(s, p.e.q); });
    if (s > 12n) return null;
    const sN = N(s), TS = POW(X, sN);
    const xt = S(MUL([ADD([be, MUL([nneg(de), TS])]), POW(ADD([TS, nneg(al)]), MONE)]));
    let q = f; pows.forEach(p => { q = replaceKey(q, key(p), POW(T_, nmul(p.e, sN))); });
    q = replaceKey(q, 'x', replaceKey(xt, 'x', T_));
    const g = S(MUL([tToX(q), Dv(xt)]));
    const rg = rat(g); if (!rg) return null;
    const h0 = HOW;
    const G = deg(rg[1]) >= 1 ? (integRat(rg[0], rg[1], d + 1) || {}).F : integ(polyNode(rg[0]), d + 1);
    HOW = h0; if (!G) return null;
    const back = POW(B, N(1n, s)), tt = I('t'), rx = rat(xt), rdx = rat(Dv(xt));
    const Gt = combineRat(G);
    howSet(d, { cap: '', line: '∫' + tH(ratNode(rg[0], rg[1])) + '<span class="dx"> d<i>t</i></span>',
      final: tH(Gt) + OP('+') + '<i>C</i>, где <span style="white-space:nowrap">' + tt + ' = ' + R(back) + '</span>',
      steps: [NL(HW('замена переменной') + tt + ' = ' + R(back)),
        NL(tt + '<sup>' + s + '</sup> = ' + R(B) + ' ⇒ ' + I('x') + ' = ' + tH(ratNode(rx[0], rx[1])) + ', d' + I('x') + ' = ' + tH(ratNode(rdx[0], rdx[1])) + 'd' + tt)] });
    return backT(Gt, back);
  }
  function facNode(Q) {                              // унитарный многочлен → {n: произведение множителей с целыми коэффициентами, s}: n = s·Q
    let c = Q.slice(), sc = ONE; const out = [], rs = [];
    const add = (pc, m) => { const pp = primPoly(pc), k = ndiv(pp[deg(pp)], pc[deg(pc)]); for (let i = 0; i < m; i++) sc = nmul(sc, k); out.push(m === 1 ? polyNode(pp) : POW(polyNode(pp), N(m))); };
    for (const r of rationalRoots(c)) { let m = 0; while (deg(c) >= 1 && isVal(polyEval(c, r), 0)) { c = polyDiv(c, [nneg(r), ONE]).q; m++; } if (m) rs.push({ r, m }); }
    const used = new Set();
    rs.forEach((a, i) => {
      if (used.has(i)) return;
      const j = rs.findIndex((b, k) => k !== i && !used.has(k) && isVal(nadd(a.r, b.r), 0) && b.m === a.m);
      if (j >= 0 && !isVal(a.r, 0)) { used.add(i); used.add(j); add([nneg(nmul(a.r, a.r)), ZERO, ONE], a.m); }
      else { used.add(i); add([nneg(a.r), ONE], a.m); }
    });
    if (deg(c) >= 1) {
      const h = pGcd(c, polyDer(c)); let done = false;
      if (deg(h) >= 1) { const q = pDivmod(c, h).q, m = deg(c) / deg(q); if (Number.isInteger(m) && m > 1 && pZero(pAdd(pPow(q, m), pScale(c, MONE)))) { add(q, m); done = true; } }
      if (!done) add(c, 1);
    }
    else if (!isVal(c[0], 1)) out.push(c[0]);
    return { n: out.length ? mk(out) : ONE, s: sc };
  }
  function ratNode(P, Q) {
    const lc = Q[deg(Q)]; P = pScale(P, ndiv(ONE, lc)); Q = pScale(Q, ndiv(ONE, lc));
    let L = 1n; P.forEach(v => { L = blcm(L, v.q); }); let g = 0n; P.forEach(v => { g = gcd(g, v.p * (L / v.q)); });
    let k = N(g || 1n, L); if (P[deg(P)].p < 0n) k = nneg(k);
    const Pi = pScale(P, ndiv(ONE, k));
    let z = 0; while (z < deg(Pi) && isVal(Pi[z], 0)) z++;
    const Pr = Pi.slice(z), num = [];
    if (z) num.push(POW(X, N(z)));
    if (deg(Pr) >= 1 || !isVal(Pr[0], 1)) num.push(polyNode(Pr));
    const fn = deg(Q) >= 1 ? facNode(Q) : null;
    const parts = [fn ? nmul(k, fn.s) : k].concat(num);
    if (fn) parts.push(POW(fn.n, MONE));
    return MUL(parts);
  }
  function combineRat(G) {                           // сложить рациональные слагаемые в одну дробь
    const ts = G.t === 'add' ? G.a : [G], rt = [], ot = [];
    ts.forEach(t => { const r = rat(t); if (r && deg(r[1]) >= 1) rt.push(t); else ot.push(t); });
    if (rt.length < 2) return G;
    const r = rat(ADD(rt)); if (!r) return G;
    const out = deg(r[1]) >= 1 ? ratNode(r[0], r[1]) : polyNode(r[0]);
    return ADD([out].concat(ot));
  }
  function tryPolyExp(f, d) {                        // ∫P(x)e^(ax+b)dx = Q(x)e^(ax+b)
    if (f.t !== 'mul') return null;
    const e = f.a.find(g => g.t === 'fn' && g.f === 'exp' && linear(g.u)); if (!e) return null;
    const P = polyCoeffs(mk(f.a.filter(g => g !== e))); if (!P || deg(P) < 2) return null;
    const a = linear(e.u).a, n = deg(P), Q = [];
    Q[n] = ndiv(P[n], a);
    for (let k = n - 1; k >= 0; k--) Q[k] = ndiv(nsub(P[k], nmul(N(k + 1), Q[k + 1])), a);
    const LET = 'abcdfghkmp'.split(''), Lk = k => I(LET[n - k]);
    const xp = k => k === 0 ? '' : k === 1 ? I('x') : I('x') + '<sup>' + k + '</sup>';
    const lin = cs => { let h = ''; cs.forEach(([c, L], i) => { if (isVal(c, 0)) return; const neg = c.p < 0n, cc = neg ? nneg(c) : c; h += (h ? OP(neg ? '−' : '+') : neg ? '−' : '') + (isVal(cc, 1) ? '' : R(cc)) + L; }); return h || '0'; };
    const Qgen = Array.from({ length: n + 1 }, (_, i) => n - i).map(k => [ONE, Lk(k) + xp(k)]);
    const eqs = [];
    for (let k = n; k >= 0; k--) eqs.push('<br>' + (k === 0 ? I('x') + '<sup>0</sup>' : xp(k)) + ': ' + lin(k < n ? [[N(k + 1), Lk(k + 1)], [a, Lk(k)]] : [[a, Lk(k)]]) + ' = ' + R(P[k] || ZERO));
    const F = S(MUL([polyNode(Q), e]));
    const ea = R(e);
    howSet(d, { cap: '', line: '',
      steps: [NL(HW('метод неопределённых коэффициентов') + '∫' + I('P') + '(' + I('x') + ')' + ea + 'd' + I('x') + ' = ' + I('Q') + '(' + I('x') + ')' + ea + ', deg ' + I('Q') + ' = ' + n),
        NL('ищем ' + I('Q') + ' = ' + lin(Qgen) + ' с неизвестными коэффициентами'),
        NL('дифференцируем: (' + I('Q') + ea + ')′ = ' + I('Q') + '′' + ea + ' ' + (a.p < 0n ? '− ' : '+ ') + (isVal(a, 1) || isVal(a, -1) ? '' : R(a.p < 0n ? nneg(a) : a)) + I('Q') + ea + ' — это должно равняться подынтегральной функции ' + par(R(polyNode(P))) + ea),
        NL('сокращаем на ' + ea + ': ' + I('Q') + '′ ' + (a.p < 0n ? '− ' : '+ ') + (isVal(a, 1) || isVal(a, -1) ? '' : R(a.p < 0n ? nneg(a) : a)) + I('Q') + ' = ' + R(polyNode(P))),
        NL('приравниваем коэффициенты при одинаковых степенях ' + I('x') + ':' + eqs.join('')),
        NL(Array.from({ length: n + 1 }, (_, i) => n - i).map(k => Lk(k) + ' = ' + R(Q[k])).join(', '))] });
    return F;
  }
  function tryTanSub(f, d) {                         // R(−sin, −cos) = R(sin, cos) ⇒ t = tg x
    let trig = false; const used = new Set();
    const c = POW(ADD([ONE, POW(X, N(2))]), N(-1, 2));
    function w(n) {
      switch (n.t) {
        case 'var': throw 0;
        case 'add': return ADD(n.a.map(w));
        case 'mul': return MUL(n.a.map(w));
        case 'pow': if (hasX(n.e) || !isInt(n.e)) throw 0; return POW(w(n.b), n.e);
        case 'fn':
          if (n.u.t !== 'var') throw 0; trig = true; used.add(n.f);
          if (n.f === 'sin') return MUL([X, c]); if (n.f === 'cos') return c;
          if (n.f === 'tan') return X; if (n.f === 'cot') return POW(X, MONE);
          throw 0;
        default: return n;
      }
    }
    let g; try { g = w(f); } catch (e) { return null; }
    if (!trig) return null;
    for (const x of [0.3, 0.7, 1.1, 2.3]) { const a = evalNode(f, x), b = evalNode(f, x + Math.PI); if (!isFinite(a) || !isFinite(b) || Math.abs(a - b) > 1e-9 * (1 + Math.abs(a))) return null; }
    g = S(MUL([g, POW(ADD([ONE, POW(X, N(2))]), MONE)]));
    let r = rat(g); if (!r) { try { r = rat(S(expandAll(g))); } catch (e) { r = null; } }
    if (!r) return null;
    const h0 = HOW;
    const G = deg(r[1]) >= 1 ? (integRat(r[0], r[1], d + 1) || {}).F : integ(polyNode(r[0]), d + 1);
    HOW = h0; if (!G) return null;
    const tt = I('t'), t2 = tt + '<sup>2</sup>', fm = [];
    if (used.has('sin')) fm.push('sin<sup>2</sup>' + I('x') + ' = ' + frac(t2, '1 + ' + t2));
    if (used.has('cos') || used.has('sin')) fm.push('cos<sup>2</sup>' + I('x') + ' = ' + frac('1', '1 + ' + t2));
    fm.push('d' + I('x') + ' = ' + frac('d' + tt, '1 + ' + t2) + ' (' + frac('d' + I('x'), 'cos<sup>2</sup>' + I('x')) + ' = d(tg ' + I('x') + '))');
    howSet(d, { cap: '', line: '∫' + (deg(r[1]) >= 1 ? ratHTML(r[0], r[1]) : tH(polyNode(r[0]))) + '<span class="dx"> d<i>t</i></span>',
      steps: [NL(HW('замена ' + tt + ' = tg ' + I('x')) + 'функция не меняется при sin ' + I('x') + ' → −sin ' + I('x') + ', cos ' + I('x') + ' → −cos ' + I('x')), NL(fm.join(', '))] });
    return S(subs(G, FN('tan', X)));
  }
  // «неберущиеся» интегралы (для сообщения, когда первообразная не найдена)
  function nonElem(f) {
    let hit = false; f = S(f);
    (function sc(n) {
      if (n.t === 'fn' && ['exp', 'sin', 'cos', 'sinh', 'cosh'].includes(n.f)) { const c = polyCoeffs(n.u); if (c && deg(c) >= 2) hit = true; }
      if (n.t === 'pow' && !hasX(n.b) && hasX(n.e)) { const c = polyCoeffs(n.e); if (c && deg(c) >= 2) hit = true; }
      if (n.t === 'pow' && n.b.t === 'fn' && n.b.f === 'ln' && isNum(n.e) && n.e.p < 0n) hit = true;
      if (n.a) n.a.forEach(sc); if (n.b) { sc(n.b); sc(n.e); } if (n.u) sc(n.u);
    })(f);
    if (!hit && f.t === 'mul') {
      const tr = f.a.some(g => g.t === 'fn' && ['exp', 'sin', 'cos', 'sinh', 'cosh'].includes(g.f) && linear(g.u));
      const neg = f.a.some(g => g.t === 'pow' && isNum(g.e) && g.e.p < 0n && polyCoeffs(g.b) && hasX(g.b));
      if (tr && neg) hit = true;
    }
    return hit;
  }
  // ∫ с одним модулем |P(x)|: раскрываем модуль по промежуткам знакопостоянства
  function absChain(f) {
    const abss = []; (function sc(n) { if (n.t === 'fn' && n.f === 'abs') abss.push(n); if (n.a) n.a.forEach(sc); if (n.b) { sc(n.b); sc(n.e); } if (n.u) sc(n.u); })(f);
    if (!abss.length || new Set(abss.map(key)).size !== 1) return null;
    const A = abss[0], u = A.u, P = polyCoeffs(u); if (!P || deg(P) < 1) return null;
    const roots = polyRoots(P).filter(p => isFinite(p.v) && !((p.m || 1) % 2 === 0)).sort((a, b) => a.v - b.v);
    const xr = p => p.node ? R(p.node) : String(+p.v.toFixed(4)).replace('-', '−').replace('.', ',');
    const regs = [];
    for (let i = 0; i <= roots.length; i++) {
      const lo = i ? roots[i - 1] : null, hi = i < roots.length ? roots[i] : null;
      const mid = lo && hi ? (lo.v + hi.v) / 2 : lo ? lo.v + 1 : hi ? hi.v - 1 : 0.5;
      const sg = evalNode(u, mid) >= 0 ? 1 : -1, le = sg > 0 ? ' ≤ ' : ' &lt; ';
      const cond = lo && hi ? xr(lo) + le + I('x') + le + xr(hi) : lo ? I('x') + (sg > 0 ? ' ≥ ' : ' &gt; ') + xr(lo) : hi ? I('x') + le + xr(hi) : '';
      const fr = S(replaceKey(f, key(A), sg > 0 ? u : S(MUL([MONE, u]))));
      const tr = solveTop(fr); if (!tr) return null;
      regs.push({ lo, hi, sg, cond, fr, G: tr.F });
    }
    const uH = R(u), mu = '|' + uH + '|', nu = R(S(MUL([MONE, u])));
    const lines = ['∫' + R(f) + '<span class="dx"> d<i>x</i></span>'];
    if (regs.length === 1) {
      lines.push(NL(HW('раскрываем модуль') + uH + (regs[0].sg > 0 ? ' ≥ 0' : ' &lt; 0') + ' при всех ' + I('x') + ' ⇒ ' + mu + ' = ' + (regs[0].sg > 0 ? uH : nu)));
      return Object.assign(integChain(regs[0].fr), {});
    }
    const pos = regs.filter(r => r.sg > 0).map(r => r.cond).join(' или '), negs = regs.filter(r => r.sg < 0).map(r => r.cond).join(' или ');
    lines.push(NL(HW('раскрываем модуль') + mu + ' = ' + uH + ' при ' + pos + '; ' + mu + ' = ' + nu + ' при ' + negs));
    regs.forEach(r => lines.push(NL('при ' + r.cond + ': ∫' + wm(r.fr) + 'd' + I('x') + ' = ' + R(r.G))));
    const exact = roots.every(p => p.node);
    let base = regs.findIndex(r => (!r.lo || r.lo.v < 0) && (!r.hi || r.hi.v > 0)); if (base < 0) base = 0;
    const cst = regs.map(() => ZERO); let cont = exact;
    if (exact) {
      try {
        for (let i = base + 1; i < regs.length; i++) { const p = regs[i].lo.node; cst[i] = S(ADD([cst[i - 1], S(subs(regs[i - 1].G, p)), MUL([MONE, S(subs(regs[i].G, p))])])); }
        for (let i = base - 1; i >= 0; i--) { const p = regs[i].hi.node; cst[i] = S(ADD([cst[i + 1], S(subs(regs[i + 1].G, p)), MUL([MONE, S(subs(regs[i].G, p))])])); }
        if (cst.some(c => !isFinite(evalNode(c, 0)))) { cont = false; cst.fill(ZERO); }
      } catch (e) { cont = false; cst.fill(ZERO); }
      if (cont) lines.push(NL('постоянные подбираем так, чтобы первообразная была непрерывна в ' + (roots.length > 1 ? 'точках ' : 'точке ') + roots.map(p => I('x') + ' = ' + xr(p)).join(', ')));
    }
    const rows = regs.map((r, i) => '<span class="cs">' + R(S(ADD([r.G, cst[i]]))) + OP('+') + '<i>C</i>, <span class=\"nb\">' + r.cond + '</span></span>');
    lines.push('<span class="cases">' + rows.join('') + '</span>');
    const Gp = regs.find(r => r.sg > 0).G, Gn = regs.find(r => r.sg < 0).G;
    const F = S(ADD([MUL([HALF, ADD([Gp, Gn])]), MUL([HALF, ADD([Gp, MUL([MONE, Gn])]), FN('abs', u), POW(u, MONE)])]));
    return { F, note: null, lines, checkH: 'на каждом промежутке производная равна подынтегральной функции ✓', cases: true };
  }
  /* ---- корень из полного квадрата → модуль; модуль → знак ---- */
  const posN = n => n.t === 'num' ? n.p > 0n : n.t === 'const' ? (n.name === 'e' || n.name === 'pi') : n.t === 'fn' ? ['exp', 'cosh'].includes(n.f) : n.t === 'pow' ? posN(n.b) : n.t === 'mul' ? n.a.every(q => posN(q) || (q.t === 'pow' && isInt(q.e) && q.e.p % 2n === 0n)) && n.a.some(posN) : n.t === 'add' ? n.a.every(q => posN(q) || nonNeg(q)) && n.a.some(posN) : false;
  const nonNeg = n => (n.t === 'pow' && isInt(n.e) && n.e.p % 2n === 0n) || (n.t === 'mul' && n.a.every(q => posN(q) || nonNeg(q)));
  function rootOf(t) {                              // √(одночлена), если он — точный квадрат
    if (t.t === 'num') { if (t.p < 0n) return null; const r = sqrtN(t); return r && isNum(S(r)) ? S(r) : null; }
    if (t.t === 'mul') { const q = t.a.map(rootOf); return q.every(Boolean) ? S(MUL(q)) : null; }
    if (t.t === 'pow' && isNum(t.e)) { const e = ndiv(t.e, N(2)); return isInt(t.e) && t.e.p % 2n === 0n ? S(POW(t.b, e)) : null; }
    if (t.t === 'pow' && !hasX(t.b)) return S(POW(t.b, MUL([HALF, t.e])));
    if (t.t === 'fn' && t.f === 'exp') return S(FN('exp', MUL([HALF, t.u])));
    return null;
  }
  let DEEP = false;
  function sqOf(B) {                                // √B = c·|g|
    B = S(B); const I2 = '<sup>2</sup>', ar = u => { const h = R(u); return u.t === 'var' ? ' ' + h : par(h); };
    if (!hasX(B)) return null;
    const r0 = rootOf(B); if (r0) return { c: ONE, g: r0, why: null };
    if (B.t === 'mul' || (B.t === 'pow' && isVal(B.e, -1))) {        // (1 − cos x)/(1 + cos x) и подобные
      if (B.t === 'mul' && B.a.length === 2) {       // (1 ∓ sin x)/(1 ± sin x) = (1 ∓ sin x)²/cos²x
        const nq = B.a.find(q => q.t === 'add'), dq = B.a.find(q => q.t === 'pow' && isVal(q.e, -1) && q.b.t === 'add');
        if (nq && dq && bounded(nq) && bounded(dq.b)) { const S0 = nq.a.find(hasX), sb = splitSign(S0).body, one = nq.a.find(q => isNum(q));
          if (isVal(one, 1) && sb.t === 'fn' && sb.f === 'sin' && key(S(ADD([nq, dq.b]))) === key(N(2))) { const cu = FN('cos', sb.u); return { c: ONE, g: MUL([nq, POW(cu, MONE)]), why: 'умножаем числитель и знаменатель на ' + R(nq) + ': ' + frac(par(R(nq)) + I2, '1 − ' + R(POW(sb, N(2)))) + ' = ' + frac(par(R(nq)) + I2, R(POW(cu, N(2)))) }; } }
      }
      const l = (B.t === 'mul' ? B.a : [B]).map(q => { const r = rootOf(q); if (r) return { c: ONE, g: r }; if (q.t === 'pow' && isInt(q.e)) { const z = sqOf(q.b); return z && { c: POW(z.c, q.e), g: POW(z.g, q.e), why: z.why }; } return sqOf(q); });
      if (!l.every(Boolean) || !l.some(q => q.why)) return null;
      let g = S(MUL(l.map(q => q.g))); if (g.t === 'mul' && g.a.length === 2) { const S1 = g.a.find(q => q.t === 'fn' && (q.f === 'sin' || q.f === 'cos')), D1 = g.a.find(q => q.t === 'pow' && isVal(q.e, -1) && q.b.t === 'fn' && (q.b.f === 'sin' || q.b.f === 'cos')); if (S1 && D1 && S1.f !== D1.b.f && key(S1.u) === key(D1.b.u)) g = FN(S1.f === 'sin' ? 'tan' : 'cot', S1.u); }
      return { c: S(MUL(l.map(q => q.c))), g, why: l.map(q => q.why).filter(Boolean).join('; ') };
    }
    if (B.t !== 'add') return null;
    if (B.a.length === 2 && !DEEP) {                 // sin x − sin³x = sin x·cos²x
      const [a, b] = B.a; for (const [m, o] of [[a, b], [b, a]]) { if (!hasX(m) || !hasX(o)) continue; DEEP = true; let z = null; try { z = sqOf(S(ADD([ONE, MUL([o, POW(m, MONE)])]))); } finally { DEEP = false; }
        const tr = n => n.t === 'fn' ? ['sin', 'cos'].includes(n.f) : n.t === 'pow' ? tr(n.b) : n.t === 'mul' ? n.a.every(q => !hasX(q) || tr(q)) : false;
        if (z && z.why && tr(m) && rootOf(m)) return { c: z.c, g: S(MUL([rootOf(m), z.g])), why: R(B) + ' = ' + R(m) + '·' + par(R(S(ADD([ONE, MUL([o, POW(m, MONE)])])))) + ' = ' + R(S(MUL([m, POW(z.g, N(2))]))) };
        if (z && z.why && tr(m)) return { c: z.c, g: z.g, m, why: R(B) + ' = ' + R(m) + '·' + par(R(S(ADD([ONE, MUL([o, POW(m, MONE)])])))) + ' = ' + R(S(MUL([m, POW(z.g, N(2))]))) }; }
    }
    if (B.a.length === 2) {
      const k = B.a.find(q => !hasX(q)), w = B.a.find(hasX); if (!k || !w || !isNum(k)) return null;
      const sp = splitSign(w), cs = sp.body.t === 'mul' ? sp.body.a.filter(q => !hasX(q)) : [], core = sp.body.t === 'mul' ? mk(sp.body.a.filter(hasX)) : sp.body;
      const cf = cs.length ? S(mk(cs)) : ONE; if (!isNum(cf) || nval(cf) !== Math.abs(nval(k))) return null;
      const c = sqrtN(cf), kp = k.p > 0n, wm1 = isVal(cf, 1) ? '' : R(cf);
      if (kp && core.t === 'fn' && core.f === 'sin') { const h = S(MUL([HALF, core.u])), g = S(ADD([FN('sin', h), MUL([sp.neg ? MONE : ONE, FN('cos', h)])])), sg = sp.neg ? ' − ' : ' + ';
        return { c, g, why: '1' + sg + 'sin' + ar(core.u) + ' = sin' + I2 + ar(h) + ' + cos' + I2 + ar(h) + sg + '2sin' + ar(h) + '·cos' + ar(h) + ' = (sin' + ar(h) + sg + 'cos' + ar(h) + ')' + I2 }; }
      if (kp && core.t === 'fn' && core.f === 'cos') { const h = S(MUL([HALF, core.u])), fn = sp.neg ? 'sin' : 'cos'; return { c: S(MUL([c, sqrtN(N(2))])), g: FN(fn, h), why: '1' + (sp.neg ? ' − ' : ' + ') + 'cos' + ar(core.u) + ' = 2' + fn + I2 + ar(h) }; }
      if (core.t === 'fn' && core.f === 'cosh' && !sp.neg) { const h = S(MUL([HALF, core.u])), fn = kp ? 'cosh' : 'sinh', fh = kp ? 'ch' : 'sh'; return { c: S(MUL([c, sqrtN(N(2))])), g: FN(fn, h), why: 'ch' + ar(core.u) + (kp ? ' + ' : ' − ') + '1 = 2' + fh + I2 + ar(h) }; }
      if (core.t === 'pow' && core.b.t === 'fn' && isVal(core.e, 2) && !sp.neg && ((core.b.f === 'sinh' && kp) || (core.b.f === 'cosh' && !kp))) { const u = core.b.u; return { c, g: FN(kp ? 'cosh' : 'sinh', u), why: 'ch' + I2 + ar(u) + ' − sh' + I2 + ar(u) + ' = 1' }; }
      if (core.t === 'pow' && core.b.t === 'fn' && isInt(core.e)) { const fn = core.b.f, u = core.b.u, e2 = isVal(core.e, 2), em = isVal(core.e, -2);
        if (kp && sp.neg && e2 && (fn === 'sin' || fn === 'cos')) { const o = fn === 'sin' ? 'cos' : 'sin'; return { c, g: FN(o, u), why: '1 − ' + fn + I2 + ar(u) + ' = ' + o + I2 + ar(u) }; }
        if (kp && !sp.neg && e2 && (fn === 'tan' || fn === 'cot')) { const o = fn === 'tan' ? 'cos' : 'sin'; return { c, g: POW(FN(o, u), MONE), why: '1 + ' + (fn === 'tan' ? 'tg' : 'ctg') + I2 + ar(u) + ' = ' + frac('1', o + I2 + ar(u)) }; }
        if (!kp && !sp.neg && em && (fn === 'sin' || fn === 'cos')) { const o = fn === 'cos' ? 'tan' : 'cot'; return { c, g: FN(o, u), why: frac('1', fn + I2 + ar(u)) + ' − 1 = ' + (fn === 'cos' ? 'tg' : 'ctg') + I2 + ar(u) }; } }
      void wm1; return null;
    }
    if (B.a.length === 3) for (let i = 0; i < 3; i++) {
      const t3 = B.a[i], ab = B.a.filter((_, j) => j !== i).map(rootOf); if (!ab[0] || !ab[1]) continue;
      const d = S(MUL([N(2), ab[0], ab[1]])); const sg = key(d) === key(S(t3)) ? 1 : key(S(MUL([MONE, d]))) === key(S(t3)) ? -1 : 0; if (!sg) continue;
      const g = S(ADD([ab[0], MUL([N(sg), ab[1]])])); return { c: ONE, g, why: R(B) + ' = (' + R(g) + ')' + I2 };
    }
    { const rr = rat(B); if (rr && deg(rr[1]) >= 1 && deg(rr[0]) >= 2) { const q = polySqrt(rr[0]); if (q) { const md = polyNode(rr[1]), g = polyNode(q); return { c: ONE, g, md, why: R(B) + ' = ' + frac(par(R(g)) + I2, R(polyNode(rr[1]))) }; } } }
    const pc = polyCoeffs(B); if (pc && deg(pc) >= 4 && deg(pc) % 2 === 0) { const q = polySqrt(pc); if (q) { const g = polyNode(q); return { c: ONE, g, why: R(B) + ' = (' + R(g) + ')' + I2 }; } }
    return null;
  }
  function polySqrt(c) {                            // точный корень многочлена с рациональными коэффициентами
    const n = deg(c); if (n % 2) return null; const m = n / 2, l = rootOf(c[n]); if (!l || !isNum(l)) return null;
    const q = Array(m + 1).fill(ZERO); q[m] = l;
    for (let k = m - 1; k >= 0; k--) { let t = c[m + k] || ZERO; for (let i = k + 1; i < m; i++) { const j = m + k - i; if (j > k && j <= m && j >= 0) t = nsub(t, nmul(q[i], q[j])); } q[k] = ndiv(t, nmul(N(2), l)); }
    const z = pMul(q, q); for (let i = 0; i <= n; i++) if (!isVal(nsub(z[i] || ZERO, c[i] || ZERO), 0)) return null;
    return q;
  }
  function auxLines(r, tail) {                      // решение вложенного интеграла — вспомогательным блоком
    return r.lines.map((h, i) => { const c = h.charAt(0); if (i === r.lines.length - 1 && tail) h = h;
      h = h.replace(/(<wbr>)?<span class="op">\+<\/span><i>C<\/i>/g, '');
      if (c === '\u0001') return '\u00051' + h.slice(1); if (/[\u0002\u0003\u0005]/.test(c)) return c + Math.min(3, +h.charAt(1) + 1) + h.slice(2); return (i ? '\u00031' : '\u00021') + h; });
  }
  let SQDEP = 0;
  const wp = n => n.t === 'add' || splitSign(n).neg ? par(R(n)) : R(n);
  const sgOf = q => {                               // под sgn оставляем только то, что влияет на знак
    q = S(q); if (q.t === 'pow' && isInt(q.e)) return sgOf(q.b);
    if (q.t === 'mul') { const l = q.a.filter(z => !posN(z) && !bounded(z) && !(z.t === 'pow' && z.b.t !== 'fn' && bounded(z.b))); if (l.length && l.length < q.a.length) return sgOf(mk(l)); }
    return q; };
  const bounded = g => {                            // k + c·sin … ≥ 0 при |c| ≤ k
    if (g.t !== 'add' || g.a.length !== 2) return false; const k = g.a.find(q => isNum(q)), w = g.a.find(hasX); if (!k || !w || k.p < 0n) return false;
    const b = splitSign(w).body, c = b.t === 'mul' ? b.a.find(q => isNum(q)) || ONE : ONE, z = b.t === 'mul' ? mk(b.a.filter(q => !isNum(q))) : b;
    return z.t === 'fn' && (z.f === 'sin' || z.f === 'cos') && nval(c) <= nval(k); };
  const signed1 = (lead, sg, H, plus) => {          // lead ± sgn(g)·H — минус выносим вперёд
    const parts = H.t === 'add' ? H.a : [H], neg = parts.every(t => splitSign(t).neg), B = neg ? S(MUL([MONE, H])) : H, mi = neg !== !plus;
    return (lead ? lead + OP(mi ? '−' : '+') : mi ? '−' : '') + sg + DOT + wp(B) + OP('+') + '<i>C</i>'; };
  function modChain(f0) {
    if (SQDEP > 1) return null;
    const pre = [], dxH = '<span class="dx"> d<i>x</i></span>', whys = [];
    const w = n => { if (!n || !hasX(n)) return n;
      if (n.t === 'pow' && isNum(n.e) && n.e.q === 2n) { const q = sqOf(n.b); if (q) { const p1 = posN(q.g) || bounded(q.g), A = p1 ? q.g : FN('abs', q.g); whys.push((q.why ? q.why + ', поэтому ' : '') + R(POW(n.b, HALF)) + ' = ' + (isVal(q.c, 1) ? '' : R(q.c)) + (q.m ? R(POW(q.m, HALF)) + '·' : '') + (q.md && !p1 ? frac(R(A), R(POW(q.md, HALF))) : '') + (q.md && !p1 ? '' : p1 ? (q.g.t === 'add' && !isVal(q.c, 1) ? par(R(q.g)) : R(q.g)) + (q.md ? ' / ' + R(POW(q.md, HALF)) : '') + (posN(q.g) ? ' (это выражение положительно)' : ' (это выражение неотрицательно)') : R(A))); return MUL([POW(MUL([q.c, A]), N(n.e.p)), q.m ? POW(q.m, n.e) : ONE, q.md ? POW(q.md, nneg(n.e)) : ONE]); } }
      if (n.t === 'add') return ADD(n.a.map(w)); if (n.t === 'mul') return MUL(n.a.map(w)); if (n.t === 'pow') return POW(w(n.b), w(n.e)); if (n.t === 'fn') return FN(n.f, w(n.u)); return n; };
    let f = S(f0), f1 = S(w(f));
    if (f1.t === 'mul') {                             // |a|·|b| → |ab|
      const isA = q => (q.t === 'fn' && q.f === 'abs') || (q.t === 'pow' && q.b.t === 'fn' && q.b.f === 'abs' && isInt(q.e) && q.e.p % 2n !== 0n), l = f1.a.filter(isA);
      if (l.length > 1) f1 = MUL(f1.a.filter(q => !isA(q)).concat([FN('abs', S(MUL(l.map(q => q.t === 'fn' ? q.u : POW(q.b.u, q.e)))))]));
    } const first = '∫' + (f.t === 'add' ? par(R(f)) : R(f)) + dxH;
    if (whys.length) [...new Set(whys)].forEach((h, i) => pre.push(NL((i ? '' : HW('полный квадрат под корнем')) + h)));
    const wrapIn = r => r && (r.lines[0] = '∫' + (f1.t === 'add' ? par(R(f1)) : R(f1)) + dxH, Object.assign(r, { lines: whys.length ? [first].concat(pre, r.lines) : r.lines }));
    const abss = []; (function sc(n) { if (n.t === 'fn' && n.f === 'abs') abss.push(n); if (n.a) n.a.forEach(sc); if (n.b) { sc(n.b); sc(n.e); } if (n.u) sc(n.u); })(f1);
    const rec = g => { SQDEP++; try { return integChain(g); } finally { SQDEP--; } };
    if (!abss.length) { if (whys.length) { const r = rec(f1); return r && !r.cases ? wrapIn(r) : null; } return arcSq(f, first); }
    if (new Set(abss.map(key)).size !== 1) { const r = manyAbs(f1, abss); return r && wrapIn(r); }
    const A = abss[0]; let g = A.u;
    if (polyCoeffs(g)) { if (key(f1) === key(f)) return null; const r = absChain(f1); return r ? wrapIn(r) : null; }
    const fp = S(replaceKey(f1, key(A), g)), fm = S(replaceKey(f1, key(A), S(MUL([MONE, g])))), lines = whys.length ? [first].concat(pre, ['∫' + (f1.t === 'add' ? par(R(f1)) : R(f1)) + dxH]) : [first];
    const chk = 'на каждом промежутке производная равна подынтегральной функции ✓';
    let odd = 0; for (const x of [0.37, 0.9, 1.3, 1.91, 2.63, 3.7, 4.4, 5.2]) { const y = evalNode(fp, x), z = evalNode(fm, x); if (!isFinite(y) || !isFinite(z)) continue; if (Math.abs(y + z) > 1e-9 * (1 + Math.abs(y))) { odd = -99; break; } odd++; }
    if (odd >= 3) {       // f = |g|·h: знак выносится
      const r = rec(fp); if (!r || r.note || r.cases || r.sgn) return null;
      const G = r.F, gs = sgOf(g);
      const F = S(MUL([G, FN('abs', g), POW(g, MONE)])); if (!verify(f, F, null)) return null;
      const sg = 'sgn' + par(R(gs)), same = key(gs) === key(S(g));
      lines.push(NL(HW('раскрываем модуль') + '|' + R(g) + '| = ' + sg + '·' + wp(g) + (same ? '' : ' (знак тот же)') + ', где sgn ' + I('u') + ' = 1 при ' + I('u') + ' &gt; 0 и −1 при ' + I('u') + ' &lt; 0'));
      lines.push(NL('на промежутке, где ' + R(gs) + ' не меняет знак, sgn — постоянная, выносим её за знак интеграла'));
      lines.push(sg + DOT + '∫' + (fp.t === 'add' ? par(R(fp)) : R(fp)) + dxH);
      if (r.lines.length > 1) lines.push(...auxLines(r, true));
      lines.push(NL('постоянная ' + I('C') + ' — своя на каждом таком промежутке'));
      lines.push(signed1('', sg, G, true));
      return { F, note: null, lines, checkH: chk, cases: true, sgn: true };
    }
    const a = rec(fp), b = rec(fm); if (!a || !b || a.note || b.note || a.cases || b.cases) return null;
    const F = S(ADD([MUL([HALF, ADD([a.F, b.F])]), MUL([HALF, ADD([a.F, MUL([MONE, b.F])]), FN('abs', g), POW(g, MONE)])])); if (!verify(f, F, null)) return null;
    const gh = R(g), mg = S(MUL([MONE, g]));
    lines.push(NL(HW('раскрываем модуль') + '|' + gh + '| = ' + gh + ' при ' + gh + ' ≥ 0; |' + gh + '| = ' + R(mg) + ' при ' + gh + ' &lt; 0'));
    lines.push(NL('первый случай: ' + gh + ' ≥ 0')); lines.push(...auxLines(a, true)); lines.push(NL('второй случай: ' + gh + ' &lt; 0')); lines.push(...auxLines(b, true));
    lines.push(NL('постоянная ' + I('C') + ' — своя на каждом промежутке, где ' + gh + ' не меняет знак'));
    lines.push('<span class="cases">' + [[a.F, ' ≥ 0'], [b.F, ' &lt; 0']].map(q => '<span class="cs">' + R(q[0]) + OP('+') + '<i>C</i>, <span class=\"nb\">' + gh + q[1] + '</span></span>').join('') + '</span>');
    return { F, note: null, lines, checkH: chk, cases: true };
  }
  function manyAbs(f, abss) {                       // несколько модулей многочленов: делим ось всеми нулями
    const us = [...new Map(abss.map(a => [key(a), a])).values()]; if (us.length > 4 || !us.every(a => polyCoeffs(a.u))) return null;
    const rts = []; for (const a of us) for (const p of polyRoots(polyCoeffs(a.u))) if (isFinite(p.v) && (p.m || 1) % 2 === 1) { if (!p.node) return null; if (!rts.some(z => Math.abs(z.v - p.v) < 1e-9)) rts.push(p); }
    rts.sort((a, b) => a.v - b.v); if (!rts.length || rts.length > 6) return null;
    const regs = []; for (let i = 0; i <= rts.length; i++) {
      const lo = i ? rts[i - 1] : null, hi = rts[i] || null, mid = lo && hi ? (lo.v + hi.v) / 2 : lo ? lo.v + 1 : hi.v - 1; let g = f; us.forEach(a => { g = replaceKey(g, key(a), evalNode(a.u, mid) >= 0 ? a.u : S(MUL([MONE, a.u]))); }); g = S(g);
      const t = solveTop(g); if (!t) return null; regs.push({ g, G: t.F, cond: lo && hi ? R(lo.node) + ' ≤ ' + I('x') + ' ≤ ' + R(hi.node) : lo ? I('x') + ' ≥ ' + R(lo.node) : I('x') + ' ≤ ' + R(hi.node) }); }
    const c = [ZERO]; for (let i = 1; i < regs.length; i++) c[i] = S(ADD([c[i - 1], subs(regs[i - 1].G, rts[i - 1].node), MUL([MONE, subs(regs[i].G, rts[i - 1].node)])]));
    if (c.some(q => !isFinite(evalNode(q, 0)))) return null;
    const P = regs.map((r, i) => S(ADD([r.G, c[i]])));
    const F = S(ADD([P[0]].concat(rts.map((p, i) => { const d = ADD([X, MUL([MONE, p.node])]); return MUL([HALF, ADD([P[i + 1], MUL([MONE, P[i]])]), ADD([ONE, MUL([FN('abs', d), POW(d, MONE)])])]); }))));
    if (!verify(f, F, null)) return null;
    const lines = ['', NL(HW('раскрываем модули') + 'выражения под модулями равны нулю при ' + rts.map(p => I('x') + ' = ' + R(p.node)).join(', ') + '; эти точки делят ось на промежутки')];
    regs.forEach(r => lines.push(NL('при ' + r.cond + ': ∫' + wm(r.g) + 'd' + I('x') + ' = ' + R(r.G))));
    lines.push(NL('постоянные подбираем так, чтобы первообразная была непрерывна в этих точках'));
    lines.push('<span class="cases">' + regs.map((r, i) => '<span class="cs">' + R(P[i]) + OP('+') + '<i>C</i>, <span class=\"nb\">' + r.cond + '</span></span>').join('') + '</span>');
    return { F, note: null, lines, checkH: 'на каждом промежутке производная равна подынтегральной функции ✓', cases: true };
  }
  // h(x)·arcsin r(x), где 1 − r² — полный квадрат: производная содержит sgn
  function arcSq(f, first) {
    const fs = f.t === 'mul' ? f.a : [f], A = fs.find(q => q.t === 'fn' && (q.f === 'arcsin' || q.f === 'arccos') && hasX(q.u) && !linear(q.u)); if (!A) return null;
    const rest = fs.filter(q => q !== A), h = rest.length ? S(mk(rest)) : ONE; if (hasX(h) && !polyCoeffs(h)) return null;
    const r = rat(A.u); if (!r || deg(r[1]) < 1) return null;
    const D = rat(S(ADD([ONE, MUL([MONE, POW(ratNode(r[0], r[1]), N(2))])]))); if (!D) return null;
    let P = D[0], Q = D[1]; if (P[deg(P)].p < 0n) { P = pScale(P, MONE); Q = pScale(Q, MONE); }
    const l = Q[deg(Q)]; P = pScale(P, ndiv(ONE, l)); Q = pScale(Q, ndiv(ONE, l));
    const p = polySqrt(P), q = polySqrt(Q); if (!p || !q) return null;
    const pn = polyNode(p), qn = polyNode(q), sgp = pn, H = hasX(h) ? S(polyNode([ZERO].concat(polyCoeffs(h).map((c, k) => ndiv(c, N(k + 1)))))) : S(MUL([h, X]));
    if (!posN(qn)) return null;
    const rr = S(ratNode(r[0], r[1])), dr = S(Dv(rr)), rd = rat(S(MUL([dr, qn, POW(pn, MONE)]))); if (!rd) return null;
    const k = A.f === 'arcsin' ? ONE : MONE, core = deg(rd[1]) >= 1 ? S(ratNode(rd[0], rd[1])) : polyNode(rd[0]);
    const inn = rat(S(MUL([H, core]))); if (!inn) return null; const g = deg(inn[1]) >= 1 ? S(ratNode(inn[0], inn[1])) : polyNode(inn[0]);
    SQDEP++; let z; try { z = integChain(g); } finally { SQDEP--; } if (!z || z.note || z.cases) return null;
    const sgF = S(MUL([FN('abs', sgp), POW(sgp, MONE)])), F = S(ADD([MUL([H, A]), MUL([MONE, k, sgF, z.F])])); if (!verify(f, F, null)) return null;
    const dxH = '<span class="dx"> d<i>x</i></span>', sgs = sgOf(sgp), sg = 'sgn' + par(R(sgs)), abs2 = '|' + R(sgp) + '|', nm = A.f === 'arcsin' ? '' : '−';
    const lines = [first, NL(HW('интегрирование по частям') + '∫' + I('u') + ' d' + I('v') + ' = ' + I('uv') + ' − ∫' + I('v') + ' d' + I('u')),
      NL('берём ' + I('u') + ' = ' + R(A) + ', d' + I('v') + ' = ' + (isVal(h, 1) ? '' : wm(h)) + 'd' + I('x') + ', ' + I('v') + ' = ' + R(H)),
      NL('под корнем полный квадрат: 1 − ' + par(R(rr)) + '<sup>2</sup> = ' + frac(par(R(pn)) + '<sup>2</sup>', par(R(qn)) + '<sup>2</sup>') + ', корень равен ' + frac(abs2, R(qn))),
      NL('d' + I('u') + ' = ' + nm + par(R(rr)) + '′·' + frac(R(qn), abs2) + ' d' + I('x') + ' = ' + nm + sg + '·' + wp(core) + ' d' + I('x') + ', где sgn ' + I('u') + ' = 1 при ' + I('u') + ' &gt; 0 и −1 при ' + I('u') + ' &lt; 0'),
      NL('на промежутке, где ' + R(sgs) + ' не меняет знак, sgn — постоянная, выносим её за знак интеграла'),
      R(S(MUL([H, A]))) + OP(nm ? '+' : '−') + sg + DOT + '∫' + (g.t === 'add' ? par(R(g)) : R(g)) + dxH];
    lines.push(...auxLines(z, true)); lines.push(NL('постоянная ' + I('C') + ' — своя на каждом таком промежутке'));
    lines.push(signed1(R(S(MUL([H, A]))), sg, z.F, !!nm));
    return { F, note: null, lines, checkH: 'на каждом промежутке производная равна подынтегральной функции ✓', cases: true, sgn: true };
  }
  function integ(f, d) {
    d = d || 0; if (d > 8) return null;
    f = S(f);
    if (!hasX(f)) return S(MUL([f, X]));
    if (f.t === 'add') {
      const parts = []; for (const t of f.a) { const r = integ(t, d + 1); if (!r) return null; parts.push(r); }
      return S(ADD(parts));
    }
    if (f.t === 'mul') {
      const cs = f.a.filter(g => !hasX(g)), xs = f.a.filter(hasX);
      if (cs.length) { const r = integ(mk(xs), d + 1); return r ? S(MUL(cs.concat([r]))) : null; }
    }
    if (f.t === 'mul' || (f.t === 'pow' && !linear(f.b))) {   // многочлен — почленно по коэффициентам
      const pc = polyCoeffs(f);
      if (pc && deg(pc) >= 1) return S(ADD(pc.map((c, k) => MUL([ndiv(c, N(k + 1)), POW(X, N(k + 1))]))));
    }
    let r = null;
    if (d <= 1 && f.t === 'fn' && PARTS_U.has(f.f)) {          // ∫ln, arctg, arcsin … — показываем по частям
      const h0 = HOW;
      try { r = tryParts(f, d); } catch (e) { r = null; }
      if (r && (d > 0 || checkAnti(f, S(r)))) return S(r);
      HOW = h0; r = null;
    }
    for (const t of [tryTable, tryQuadRoot]) { try { r = t(f); } catch (e) { r = null; } if (r) return S(r); }
    for (const t of [trySubst, trySubPow, tryTrigOdd, tryTrig, tryRational2, tryFracRoot, tryAlgebraic, tryCheb, tryRootSub, tryExpSub, tryPolyExp, tryParts, tryTanSub, tryWeier, tryExpand]) {
      const h0 = HOW, D0 = DOMAIN;
      try { r = t(f, d); } catch (e) { r = null; }
      if (!r) { DOMAIN = D0; continue; }
      r = S(r);
      if (d === 0 && !checkAnti(f, r)) { HOW = h0; DOMAIN = D0; continue; }      // неверный путь — пробуем следующий метод
      return r;
    }
    return null;
  }
  function checkAnti(f, F) {
    const dF = Dv(F); let ok = 0;
    for (const x of [0.37, 0.61, 0.83, 1.27, 1.91, 2.63, 3.4, -0.29, -0.71, -1.43, -2.2, 0.13, 0.05, 0.21, 0.29, 0.45, -0.13, -0.45, 0.97, -0.97]) {
      if (DOMAIN && DOMAIN.some(L => !(evalNode(L, x) > 0))) continue;
      const a = evalNode(f, x), b = evalNode(dF, x);
      if (!isFinite(a) || !isFinite(b) || Math.abs(a) > 1e8) continue;
      if (Math.abs(a - b) > 1e-6 * Math.max(1, Math.abs(a))) return false;
      ok++;
    }
    return ok >= 3;
  }
  function integrate(f) {
    f = S(f);
    let F = null; HOW = null; DOMAIN = null;
    try { F = integ(f, 0); } catch (e) { F = null; }
    if (!F || !checkAnti(f, F)) return null;
    return F;
  }
  // цепочка для ∫: разбиение по линейности → ответ
  function integChainOld(f) {
    f = S(f);
    const F = integrate(f); if (!F) return null;
    const I = h => '∫' + h + '<span class="dx"> d<i>x</i></span>';
    const lines = [I(R(f))];
    const terms = f.t === 'add' ? f.a : [f];
    const split = terms.map(t => {
      const s = splitSign(t), b = s.body; let c = null, g = b;
      if (b.t === 'mul' && b.a.some(z => !hasX(z)) && b.a.some(hasX)) { c = mk(b.a.filter(z => !hasX(z))); g = mk(b.a.filter(hasX)); }
      return { neg: s.neg, c, g };
    });
    const how = HOW, dom = DOMAIN;
    if (how && terms.length === 1) { (how.steps || []).forEach(h => lines.push(h)); if (how.line) lines.push((how.cap ? '<span class="how">' + how.cap + ':</span> ' : '') + how.line); }
    else if (terms.length > 1 || split[0].c) {
      lines.push(split.map((p, i) => (i ? OP(p.neg ? '−' : '+') : p.neg ? '−' : '') + (p.c ? wm(p.c) + DOT : '') + (hasX(p.g) ? I(R(p.g)) : R(p.g) + DOT + I('1'))).join(''));
      const pieces = split.map(p => { const G = hasX(p.g) ? S(integ(p.g, 1)) : X; return { neg: p.neg, h: (p.c ? wm(p.c) + DOT : '') + wv(G) }; });
      if (pieces.every(p => p.h)) lines.push(signed(pieces));
    }
    lines.push(how && terms.length === 1 && how.final ? how.final : R(F) + OP('+') + '<i>C</i>');
    let note = null;
    if (dom) {
      let lo = -Infinity, hi = Infinity;
      dom.forEach(L => { const c = polyCoeffs(L), a = nval(c[1]), r = -nval(c[0]) / a; if (a > 0) lo = Math.max(lo, r); else hi = Math.min(hi, r); });
      const f2 = v => String(+v.toFixed(4)).replace('-', '−').replace('.', ',');
      note = 'при ' + (isFinite(lo) && isFinite(hi) ? f2(lo) + ' < <i>x</i> < ' + f2(hi) : isFinite(lo) ? '<i>x</i> > ' + f2(lo) : '<i>x</i> < ' + f2(hi));
    }
    return { F, note, lines: lines.filter((h, i) => i === 0 || h !== lines[i - 1]) };
  }

  /* =====================================================================
     ФОРМУЛА ТЕЙЛОРА
     ===================================================================== */
  const XI = { t: 'const', name: 'xi' };
  function fact(n) { let r = 1n; for (let i = 2n; i <= BigInt(n); i++) r *= i; return r; }
  function taylor(f, x0, n) {
    f = S(f); x0 = S(x0);
    const ders = [f], vals = [], coefs = [];
    for (let k = 1; k <= n + 1; k++) { ders.push(S(diff(ders[k - 1]))); if (size(ders[k]) > 4000) throw new Error('Слишком громоздко'); }
    for (let k = 0; k <= n; k++) {
      const v = S(subs(ders[k], x0));
      if (!isFinite(evalNode(v, 0))) throw new Error('f не определена в x₀');
      vals.push(v); coefs.push(S(MUL([v, N(1n, fact(k))])));
    }
    const base = isVal(x0, 0) ? X : S(ADD([X, MUL([MONE, x0])]));
    const terms = coefs.map((c, k) => S(MUL([c, POW(base, N(k))])));
    const poly = signed(terms.filter(t => !isVal(t, 0)).map(t => { const s = splitSign(t); return { neg: s.neg, h: R(s.body) }; })) || '0';
    const baseH = R(base), wrapB = base.t === 'add' ? par(baseH) : baseH;
    const rem = S(MUL([N(1n, fact(n + 1)), subs(ders[n + 1], XI)]));
    return { ders, vals, coefs, terms, poly, base, baseH: wrapB, rem, remH: wm(rem) + DOT + wrapB + '<sup>' + (n + 1) + '</sup>' };
  }


  /* =====================================================================
     ПРЕДЕЛЫ ПО ТЕЙЛОРУ: ряды вида Σ cₖ·tᵉᵏ + o(tᴼ), показатели — дроби,
     коэффициенты — точные узлы (дроби, e, π, √2 …). t → 0.
     ===================================================================== */
  const rc = (a, b) => { const d = a.p * b.q - b.p * a.q; return d < 0n ? -1 : d > 0n ? 1 : 0; };   // сравнение дробей
  const rmin = (a, b) => a === null ? b : b === null ? a : (rc(a, b) <= 0 ? a : b);
  const radd = (a, b) => a === null || b === null ? null : nadd(a, b);   // null = ∞ (ряд точный)
  function zc(c) {                    // коэффициент равен нулю?
    c = S(c); if (isVal(c, 0)) return true;
    const v = evalNode(c, 0); return isFinite(v) && Math.abs(v) < 1e-12;
  }
  const SR = (terms, O) => ({ terms, O });
  function srClean(terms, O) {        // склеить одинаковые степени, убрать нули и всё, что ≥ O
    const m = new Map();
    for (const t of terms) {
      if (O !== null && rc(t.e, O) >= 0) continue;
      const k = t.e.p + '/' + t.e.q;
      if (m.has(k)) m.get(k).c.push(t.c); else m.set(k, { e: t.e, c: [t.c] });
    }
    const out = [];
    for (const v of m.values()) { const c = S(ADD(v.c)); if (!zc(c)) out.push({ e: v.e, c }); }
    out.sort((a, b) => rc(a.e, b.e));
    return SR(out, O);
  }
  const lead = s => s.terms.length ? s.terms[0].e : s.O;            // показатель главного члена (или нижняя граница)
  const srConst = c => zc(c) ? SR([], null) : SR([{ e: ZERO, c: S(c) }], null);
  const srTrunc = (s, K) => srClean(s.terms, rmin(s.O, K));
  function srAdd(list) { let O = null, t = []; list.forEach(s => { O = rmin(O, s.O); t = t.concat(s.terms); }); return srClean(t, O); }
  function srMul(a, b) {
    const O = rmin(radd(a.O, lead(b)), radd(b.O, lead(a)));
    const t = [];
    a.terms.forEach(x => b.terms.forEach(y => t.push({ e: nadd(x.e, y.e), c: MUL([x.c, y.c]) })));
    return srClean(t, O);
  }
  const srScale = (s, c, e) => srClean(s.terms.map(x => ({ e: nadd(x.e, e), c: MUL([x.c, c]) })), s.O === null ? null : nadd(s.O, e));
  let srFrac = false;                 // встретились дробные степени t ⇒ только t → 0⁺
  // (c·tᵛ·(1+W))^α
  function srPow(s, al, K) {
    if (!s.terms.length) {
      if (rc(al, ZERO) > 0 && s.O !== null) return SR([], nmul(al, s.O));
      throw new Error('мало точности');
    }
    if (isInt(al) && al.p >= 0n && al.p <= 8n) { let r = srConst(ONE); for (let i = 0n; i < al.p; i++) r = srMul(r, s); return srTrunc(r, K); }
    const c = s.terms[0].c, v = s.terms[0].e;
    const W = srScale(SR(s.terms.slice(1), s.O), S(POW(c, MONE)), nneg(v));
    const rel = s.O === null ? nadd(K, nneg(nmul(al, v))) : nadd(s.O, nneg(v));      // относительная точность
    let ca;
    const cv = evalNode(c, 0);
    if (cv < 0 && !isInt(al)) {
      if (al.q % 2n === 0n) throw new Error('Корень чётной степени из отрицательного');
      ca = S(MUL([MONE, POW(MUL([MONE, c]), al)]));
    } else ca = S(POW(c, al));
    const e0 = nmul(al, v); if (e0.q !== 1n) srFrac = true;
    let res = srConst(ONE), term = srConst(ONE), k = 0n;
    const vW = lead(W);
    if (W.terms.length) {
      let coef = ONE;
      for (k = 1n; k < 40n; k++) {
        if (rc(nmul(N(k), vW), rel) >= 0) break;
        coef = nmul(coef, ndiv(nadd(al, N(-(k - 1n))), N(k)));
        term = srTrunc(srMul(term, W), rel);
        res = srAdd([res, srScale(term, coef, ZERO)]);
      }
    }
    let O = rel; if (W.terms.length && W.O !== null) O = rmin(O, W.O);
    if (!W.terms.length && W.O !== null) O = rmin(O, W.O);
    res = srTrunc(res, O);
    return srScale(res, ca, e0);
  }
  // коэффициенты Маклорена известных функций в нуле
  const TANC = [N(1), N(1, 3), N(2, 15), N(17, 315), N(62, 2835), N(1382, 155925), N(21844, 6081075), N(929569, 638512875)];
  const ASINC = [N(1), N(1, 6), N(3, 40), N(5, 112), N(35, 1152), N(63, 2816), N(231, 13312), N(143, 10240)];
  function mac(f, k) {                // коэффициент при uᵏ в разложении f(u) около u = 0
    const kk = Number(k), odd = kk % 2 === 1, m = (kk - 1) / 2, sg = m % 2 === 0 ? 1n : -1n;
    switch (f) {
      case 'exp': return N(1n, fact(kk));
      case 'sin': return odd ? N(sg, fact(kk)) : ZERO;
      case 'sinh': return odd ? N(1n, fact(kk)) : ZERO;
      case 'cos': return odd ? ZERO : N((kk / 2) % 2 === 0 ? 1n : -1n, fact(kk));
      case 'cosh': return odd ? ZERO : N(1n, fact(kk));
      case 'arctan': return odd ? N(sg, kk) : ZERO;
      case 'tan': return odd ? (TANC[m] || null) : ZERO;
      case 'tanh': return odd ? (TANC[m] ? nmul(TANC[m], N(sg)) : null) : ZERO;
      case 'arcsin': return odd ? (ASINC[m] || null) : ZERO;
      case 'ln1': return kk === 0 ? ZERO : N(kk % 2 ? 1n : -1n, kk);        // ln(1+u)
    }
    return undefined;
  }
  const dcache = new Map();
  function derAt(f, u0, k) {          // f⁽ᵏ⁾(u0)/k! через символьное дифференцирование
    const id = f + '|' + key(u0) + '|' + k;
    if (dcache.has(id)) return dcache.get(id);
    let d = FN(f, X); for (let i = 0; i < k; i++) { d = S(diff(d)); if (size(d) > 3000) throw new Error('Слишком громоздко'); }
    const v = S(MUL([subs(d, u0), N(1n, fact(k))]));
    if (!isFinite(evalNode(v, 0))) throw new Error('Функция не раскладывается в этой точке');
    dcache.set(id, v); return v;
  }
  function srFn(f, u, K) {
    if (u.terms.length && rc(u.terms[0].e, ZERO) < 0) throw new Error('Аргумент функции уходит в ∞ — сделайте замену');
    let u0 = ZERO, W = u;
    if (u.terms.length && rc(u.terms[0].e, ZERO) === 0) { u0 = u.terms[0].c; W = SR(u.terms.slice(1), u.O); }
    const vW = lead(W);
    if (vW !== null && rc(vW, ZERO) <= 0) throw new Error('мало точности');
    // какую функцию раскладываем по степеням W и с какими коэффициентами
    let pre = ONE, g = f, z = W, coefAt = null;
    const isZ = zc(u0);
    if (f === 'ln') {
      if (isZ) throw new Error('ln(0) — предел не по Тейлору');
      pre = null; g = 'ln1'; z = srScale(W, S(POW(u0, MONE)), ZERO);       // ln u0 + ln(1 + W/u0)
    } else if (f === 'exp' && !isZ) { pre = S(FN('exp', u0)); g = 'exp'; }
    if (f === 'sin' || f === 'cos') {
      if (!isZ) {                     // sin(u0+W) = sin u0·cos W + cos u0·sin W
        const sW = srFn('sin', W, K), cW = srFn('cos', W, K);
        const a = S(FN(f, u0)), b = S(FN(f === 'sin' ? 'cos' : 'sin', u0));
        return srAdd([srScale(f === 'sin' ? cW : cW, a, ZERO), srScale(sW, f === 'sin' ? b : S(MUL([MONE, b])), ZERO)]);
      }
    }
    const useMac = (g === 'ln1') || (isZ && mac(g, 1) !== undefined) || (f === 'exp');
    if (f === 'arccos' && isZ) { const r = srFn('arcsin', u, K); return srAdd([srConst(S(MUL([HALF, CPI]))), srScale(r, MONE, ZERO)]); }
    if (f === 'arccot' && isZ) { const r = srFn('arctan', u, K); return srAdd([srConst(S(MUL([HALF, CPI]))), srScale(r, MONE, ZERO)]); }
    if (f === 'abs') {
      if (isZ) throw new Error('|·| около нуля — разберите знак вручную');
      return srScale(u, evalNode(u0, 0) < 0 ? MONE : ONE, ZERO);
    }
    let res = SR([], null), term = srConst(ONE);
    const zv = lead(z);
    let kmax = 0;
    for (let k = 0; k < 40; k++) {
      if (k > 0 && (zv === null || rc(nmul(N(k), zv), K) >= 0)) break;
      let a;
      if (useMac) { a = mac(g, k); if (a === null) throw new Error('Нужно слишком много членов'); }
      else a = derAt(f, u0, k);
      if (k > 0) term = srTrunc(srMul(term, z), K);
      if (!zc(a)) res = srAdd([res, srScale(term, a, ZERO)]);
      kmax = k;
    }
    let O = K;
    if (zv !== null) O = rmin(O, nmul(N(kmax + 1), zv));
    if (z.O !== null) O = rmin(O, z.O);
    res = srTrunc(SR(res.terms, O), O);
    if (pre === null) res = srAdd([srConst(S(FN('ln', u0))), res]);
    else if (!isVal(pre, 1)) res = srScale(res, pre, ZERO);
    return res;
  }
  let REC = null;                     // запись разложений блоков для показа решения
  function ser(n, K) {
    const r = ser0(n, K);
    if (REC && (n.t === 'fn' || n.t === 'pow') && hasX(n)) {
      const k = key(n), o = REC.get(k);
      if (!o || rc(K, o.K) > 0) REC.set(k, { s: r, K });
    }
    return r;
  }
  function ser0(n, K) {
    switch (n.t) {
      case 'num': case 'const': return srConst(n);
      case 'var': return SR([{ e: ONE, c: ONE }], null);
      case 'add': return srTrunc(srAdd(n.a.map(c => ser(c, K))), K);
      case 'mul': {
        let req = n.a.map(() => K), parts = null;
        for (let it = 0; it < 4; it++) {
          parts = n.a.map((c, i) => ser(c, req[i]));
          const vs = parts.map(lead);
          if (vs.some(v => v === null)) break;
          const tot = vs.reduce((s, v) => nadd(s, v), ZERO);
          const need = vs.map(v => nadd(K, nneg(nadd(tot, nneg(v)))));
          let more = false;
          need.forEach((q, i) => { if (parts[i].O !== null && rc(parts[i].O, q) < 0 && rc(q, req[i]) > 0) { req[i] = q; more = true; } });
          if (!more) break;
        }
        return srTrunc(parts.reduce((p, c) => srMul(p, c)), K);
      }
      case 'pow': {
        if (hasX(n.e)) return ser(FN('exp', MUL([n.e, FN('ln', n.b)])), K);
        const al = S(n.e);
        if (!isNum(al)) return ser(FN('exp', MUL([al, FN('ln', n.b)])), K);
        let Kb = K, b = ser(n.b, Kb);
        for (let it = 0; it < 3; it++) {
          const v = lead(b); if (v === null) break;
          const need = nadd(K, nmul(v, nadd(ONE, nneg(al))));     // O_b ≥ K + v(1 − α)
          if (b.O === null || rc(b.O, need) >= 0 || rc(need, Kb) <= 0) break;
          Kb = need; b = ser(n.b, Kb);
        }
        if (!b.terms.length && rc(al, ZERO) < 0 && b.O !== null) {       // знаменатель «пустой» — поднимаем точность
          for (let j = 1; j <= 6 && !b.terms.length; j++) { Kb = nadd(Kb, N(2)); b = ser(n.b, Kb); }
        }
        return srTrunc(srPow(b, al, K), K);
      }
      case 'fn': {
        if (n.f === 'cot') return ser(MUL([FN('cos', n.u), POW(FN('sin', n.u), MONE)]), K);
        if (n.f === 'tan' && n.u.t !== 'var') { const u0 = S(subs(n.u, ZERO)); const c = evalNode(u0, 0); if (isFinite(c) && Math.abs(Math.cos(c)) < 1e-9) return ser(MUL([FN('sin', n.u), POW(FN('cos', n.u), MONE)]), K); }
        return srTrunc(srFn(n.f, ser(n.u, K), K), K);
      }
    }
    throw new Error('Не умею раскладывать');
  }
  // старший член ряда с нужной точностью
  function serLead(n, maxK) {
    let last = null;
    for (let K = 2; K <= (maxK || 18); K += 2) {
      let s;
      try { s = ser(n, N(K)); } catch (e) { if (e.message === 'мало точности') continue; throw e; }
      last = s;
      if (s.terms.length) return s;
    }
    if (last && !last.terms.length) throw new Error('Похоже, выражение ≡ 0');
    throw new Error('Не удалось разложить');
  }

  /* ---------- вывод ряда ---------- */
  function srHTML(s, V, upto, noO) {     // V — узел переменной (x или t)
    const ts = s.terms.filter(t => upto === undefined || upto === null || rc(t.e, upto) <= 0);
    const list = ts.map(t => {
      const node = S(MUL([t.c, POW(V, t.e)]));
      const sp = splitSign(node);
      return { neg: sp.neg, h: R(sp.body) };
    });
    let h = signed(list) || '0';
    const oe = upto !== undefined && upto !== null ? upto : s.O;
    if (!noO && oe !== null) h += OP('+') + '<i>o</i>' + par(isVal(oe, 0) ? '1' : R(S(POW(V, oe))));
    return h;
  }
  const srLeadNode = (s, V) => S(MUL([s.terms[0].c, POW(V, s.terms[0].e)]));

  // блоки, которые надо разложить: функции и дробные/отрицательные степени
  function blocks(n, out) {
    if (!hasX(n)) return out;
    if (n.t === 'fn') { out.push(n); return out; }
    if (n.t === 'pow') {
      if (hasX(n.e) || !isInt(S(n.e)) || (n.b.t !== 'var' && !isNum(S(n.e)))) { out.push(n); return out; }
      if (n.b.t !== 'var' && n.b.t !== 'add') blocks(n.b, out);
      else if (n.b.t === 'add') { n.b.a.forEach(c => blocks(c, out)); }
      return out;
    }
    if (n.t === 'add' || n.t === 'mul') n.a.forEach(c => blocks(c, out));
    return out;
  }


  const FORMULA = {
    exp: 'e<sup><i>u</i></sup> = 1 + <i>u</i> + ' + frac('<i>u</i><sup>2</sup>', '2') + ' + ' + frac('<i>u</i><sup>3</sup>', '6') + ' + …',
    sin: 'sin <i>u</i> = <i>u</i> − ' + frac('<i>u</i><sup>3</sup>', '6') + ' + ' + frac('<i>u</i><sup>5</sup>', '120') + ' − …',
    cos: 'cos <i>u</i> = 1 − ' + frac('<i>u</i><sup>2</sup>', '2') + ' + ' + frac('<i>u</i><sup>4</sup>', '24') + ' − …',
    ln: 'ln(1 + <i>u</i>) = <i>u</i> − ' + frac('<i>u</i><sup>2</sup>', '2') + ' + ' + frac('<i>u</i><sup>3</sup>', '3') + ' − …',
    tan: 'tg <i>u</i> = <i>u</i> + ' + frac('<i>u</i><sup>3</sup>', '3') + ' + ' + frac('2<i>u</i><sup>5</sup>', '15') + ' + …',
    arctan: 'arctg <i>u</i> = <i>u</i> − ' + frac('<i>u</i><sup>3</sup>', '3') + ' + ' + frac('<i>u</i><sup>5</sup>', '5') + ' − …',
    arcsin: 'arcsin <i>u</i> = <i>u</i> + ' + frac('<i>u</i><sup>3</sup>', '6') + ' + ' + frac('3<i>u</i><sup>5</sup>', '40') + ' + …',
    sinh: 'sh <i>u</i> = <i>u</i> + ' + frac('<i>u</i><sup>3</sup>', '6') + ' + …',
    cosh: 'ch <i>u</i> = 1 + ' + frac('<i>u</i><sup>2</sup>', '2') + ' + …',
    tanh: 'th <i>u</i> = <i>u</i> − ' + frac('<i>u</i><sup>3</sup>', '3') + ' + …',
    pow: '(1 + <i>u</i>)<sup>α</sup> = 1 + α<i>u</i> + ' + frac('α(α − 1)', '2') + '<i>u</i><sup>2</sup> + …'
  };
  const isLinX = n => { try { const d = Dv(n); return !hasX(d); } catch (e) { return false; } };
  function addTerms(n) { return n.t === 'add' ? n.a : [n]; }
  function cancelled(n, sv) {         // сократились ли младшие степени при сложении
    if (n.t !== 'add' || !sv.terms.length) return false;
    try { return n.a.some(t => { const st = serLead(S(t)); return rc(lead(st), sv.terms[0].e) < 0; }); } catch (e) { return false; }
  }
  function toExp(n) {                 // u^v с x в показателе → e^(v·ln u), чтобы экспоненты склеились
    switch (n.t) {
      case 'add': return ADD(n.a.map(toExp));
      case 'mul': return MUL(n.a.map(toExp));
      case 'pow': return hasX(n.e) ? FN('exp', MUL([toExp(n.e), FN('ln', toExp(n.b))])) : POW(toExp(n.b), n.e);
      case 'fn': return FN(n.f, toExp(n.u));
      default: return n;
    }
  }
  function limit(f, a) {
    try { return limit0(f, a); }
    catch (e) {
      if (a.expand) throw e;
      let r = null; try { r = a.kind === 'inf' ? limExpInf(S(f), a) : limSides(S(f), a); } catch (e2) { r = null; }
      if (r) return r; throw e;
    }
  }
  function limSides(f, a) {                        // e^(1/x) и т. п.: два односторонних предела
    const node = S(a.node), p = { node, v: evalNode(node, 0) };
    const Lm = sideLimit(f, p, -1), Lp = sideLimit(f, p, 1);
    if (!Lm || !Lp) return null;
    const pH = R(node), eq = limH(Lm) === limH(Lp);
    const steps = [{ cap: 'Показатель (аргумент) уходит в ∞ при ' + I('x') + ' → ' + pH + ' — считаем односторонние пределы', h: [
      'lim<sub><i>x</i>→' + pH + '−0</sub> ' + R(f) + ' = ' + limH(Lm),
      'lim<sub><i>x</i>→' + pH + '+0</sub> ' + R(f) + ' = ' + limH(Lp)] }];
    const ans = eq ? limH(Lm) : 'не существует';
    steps.push({ cap: eq ? 'Односторонние пределы равны' : 'Односторонние пределы разные ⇒ предела нет', h: 'lim = ' + ans, ans: true });
    return { ans, ansNode: eq && Lm.val ? Lm.val : null, kind: eq && Lm.val ? 'num' : 'inf', side: 'слева ' + limH(Lm) + ', справа ' + limH(Lp), oneSide: false, leadH: '—', sub: null, steps, varH: '<i>x</i>' };
  }
  // x → ±∞: выносим главную экспоненту из-под ln, экспоненты → 0 заменяем нулём
  function limExpInf(f, a) {
    const sg = a.sign, f2 = lnExpInf(f, sg), steps = [];
    const flat = [];
    const z = n => {
      if (!hasX(n)) return n;
      if (n.t === 'fn' && n.f === 'exp') { const l = linear(n.u); if (l && nval(l.a) * sg < 0) { flat.push(n); return ZERO; } return FN(n.f, z(n.u)); }
      if (n.t === 'add' || n.t === 'mul') return { t: n.t, a: n.a.map(z) };
      if (n.t === 'pow') return POW(z(n.b), z(n.e));
      if (n.t === 'fn') return FN(n.f, z(n.u));
      return n;
    };
    const f3 = S(z(f2));
    if (!flat.length) return null;
    const xa = '<i>x</i> → ' + (sg > 0 ? '+∞' : '−∞');
    if (key(f2) !== key(f)) steps.push({ cap: 'Выносим главную экспоненту из-под логарифма: ln(… + e<sup><i>h</i></sup>) = <i>h</i> + ln((… + e<sup><i>h</i></sup>)·e<sup>−<i>h</i></sup>)', h: R(f) + ' = ' + R(f2) });
    steps.push({ cap: 'При ' + xa + ': ' + [...new Map(flat.map(q => [key(q), q])).values()].map(q => R(q) + ' → 0').join(', '), h: 'lim ' + R(f2) + ' = lim ' + R(f3) });
    let ans, kind = 'num', ansNode = null;
    if (!hasX(f3)) { ans = R(f3); ansNode = f3; }
    else { const r = limit0(f3, a); r.steps.forEach(s => steps.push(s)); return Object.assign(r, { steps }); }
    steps.push({ cap: 'Получили число — это и есть предел', h: 'lim = ' + ans, ans: true });
    return { ans, ansNode, kind, side: '', oneSide: false, leadH: ans, sub: null, steps, varH: '<i>x</i>' };
  }
  function limit0(f, a) {                // a: {kind:'num', node} | {kind:'inf', sign:±1}
    srFrac = false; dcache.clear();
    f = S(f);
    let g, V = X, sub = null, side = '';
    if (a.kind === 'inf') {
      g = S(subs(f, a.sign > 0 ? POW(X, MONE) : MUL([MONE, POW(X, MONE)])));
      V = T_; sub = '<i>t</i> = ' + (a.sign > 0 ? '' : '−') + frac('1', '<i>x</i>') + ', <i>t</i> → 0<sup>+</sup>';
    } else if (!isVal(S(a.node), 0)) {
      g = S(subs(f, ADD([X, a.node])));
      V = T_; sub = '<i>t</i> = <i>x</i>' + OP('−') + wm(S(a.node)) + ', <i>t</i> → 0';
    } else g = f;
    const gE = S(toExp(g));
    const s = serLead(gE);
    const oneSide = a.kind === 'inf' || srFrac || s.terms.some(t => t.e.q !== 1n);
    const c = s.terms[0].c, e = s.terms[0].e, cv = evalNode(c, 0);
    let ans, ansH, kind;
    if (rc(e, ZERO) > 0) { ans = ZERO; ansH = '0'; kind = 'zero'; }
    else if (rc(e, ZERO) === 0) { ans = c; ansH = R(c); kind = 'num'; }
    else {
      const sg = cv > 0 ? 1 : -1;
      if (oneSide || (e.q === 1n && e.p % 2n === 0n)) { ansH = (sg > 0 ? '+' : '−') + '∞'; kind = 'inf'; }
      else { ansH = '∞'; kind = 'inf2'; side = 'слева ' + (sg > 0 ? '−' : '+') + '∞, справа ' + (sg > 0 ? '+' : '−') + '∞ — двустороннего предела нет'; }
    }
    // ---- решение ----
    const W = n => S(subs(n, V === X ? X : T_));      // показать в нужной переменной
    const steps = [];
    if (sub) steps.push({ cap: a.kind === 'inf' ? 'При x → ∞ Тейлор не применить: вводим малую переменную' : 'Сдвигаем точку в ноль: разложения Тейлора пишутся около нуля', h: sub });
    if (sub) steps.push({ cap: 'Подставляем x = ' + (a.kind === 'inf' ? (a.sign > 0 ? '1/t' : '−1/t') : 'a + t'), h: R(W(g)) });
    // числитель / знаменатель
    let num = g, den = null;
    if (g.t === 'mul' && !a.expand) {
      const nf = [], df = [];
      g.a.forEach(q => { if (q.t === 'pow' && isNum(q.e) && q.e.p < 0n && hasX(q.b)) df.push(S(POW(q.b, nneg(q.e)))); else nf.push(q); });
      if (df.length) { num = nf.length ? S(MUL(nf)) : ONE; den = df.length === 1 ? df[0] : S(MUL(df)); }
    }
    let sN = null, sD = null;
    try {
      if (den) { sD = serLead(den); sN = ser(num, nadd(lead(sD), nadd(e, ONE))); if (!sN.terms.length) sN = serLead(num); }
    } catch (er) { sN = sD = null; }
    const upN = den && sN && sN.terms.length ? sN.terms[0].e : e;
    if (den && sD && sD.terms.length) {
      const dl = srLeadNode(sD, V), need = sN && sN.terms.length ? sN.terms[0].e : null;
      steps.push({ cap: 'До какого порядка раскладывать', h: 'знаменатель ~ ' + R(dl) + ' ⇒ числитель раскладываем до ' + R(S(POW(V, lead(sD)))) + ' включительно',
        note: 'всё более мелкое после деления даст 0' });
    }
    // ---------- подробные шаги ----------
    const cut = (sr, up, noO) => srHTML(SR(sr.terms.filter(t => rc(t.e, up) <= 0), null), V, up, noO);
    const serUp = (n, up) => ser(S(toExp(n)), nadd(up, ONE));
    const pwH = ee => isVal(ee, 0) ? 'свободный член' : 'при ' + R(S(POW(V, ee)));
    const leadOf = n => { try { return lead(serLead(S(toExp(n)))); } catch (er) { return ZERO; } };
    const plus1 = u => { const sp = splitSign(u); return '1' + OP(sp.neg ? '−' : '+') + (sp.body.t === 'add' ? par(R(sp.body)) : R(sp.body)); };
    const sumH = cs => signed(cs.map(cc => { const sp = splitSign(cc); return { neg: sp.neg, h: sp.body.t === 'add' ? par(R(sp.body)) : R(sp.body) }; }));
    // сколько точности нужно каждому блоку
    const need = new Map(), order = [];
    function assign(n, up, mp, od) {
      mp = mp || need; od = od || order;
      if (!hasX(n)) return;
      const isBlock = n.t === 'fn' || (n.t === 'pow' && (hasX(n.e) || !isInt(S(n.e))));
      if (isBlock) {
        if (n.t === 'pow' && !hasX(n.e) && (n.b.t === 'var' || (n.b.t === 'pow' && n.b.b.t === 'var'))) return;
        const k = key(n), o = mp.get(k);
        if (!o) { mp.set(k, { n, up }); od.push(k); } else if (rc(up, o.up) > 0) o.up = up;
        return;
      }
      if (n.t === 'add') n.a.forEach(c => assign(c, up, mp, od));
      else if (n.t === 'mul') {
        const ls = n.a.map(leadOf), tot = ls.reduce((p, q) => nadd(p, q), ZERO);
        n.a.forEach((c, i) => assign(c, nadd(up, nneg(nadd(tot, nneg(ls[i])))), mp, od));
      } else if (n.t === 'pow' && isInt(S(n.e))) {
        const d = leadOf(n.b); assign(n.b, nadd(up, nneg(nmul(nadd(S(n.e), MONE), d))), mp, od);
      }
    }
    let depth = 0;
    function detailBlock(b, up) {
      if (rc(up, leadOf(b)) < 0) return;
      const before = steps.length;
      try {
        if (b.t === 'pow' && hasX(b.e)) {
          const ex = S(toExp(b));
          steps.push({ cap: 'Показательно-степенная: u<sup>v</sup> = e<sup>v·ln u</sup>', h: R(W(b)) + ' = ' + R(W(ex)) });
          detailFn(ex, up);
        } else if (b.t === 'pow') detailPow(b, up); else detailFn(b, up);
      } catch (er) {
        steps.length = before;
        try { steps.push({ cap: 'Разложение', h: R(W(b)) + ' = ' + cut(serUp(b, up), up) }); } catch (er2) {}
      }
    }
    function detailInner(arg, up) {          // разложить то, что стоит внутри (сначала внутренние функции)
      if (depth > 2 || !blocks(arg, []).length) return;
      depth++;
      const mp = new Map(), od = [];
      assign(arg, up, mp, od);
      od.slice(0, 4).forEach(k => detailBlock(mp.get(k).n, mp.get(k).up));
      depth--;
    }
    // коэффициенты (1+u)^α
    function binomLines(al, kmax) {
      const out = []; let c = ONE, fac = ONE, txt = 'α';
      for (let k = 1; k <= kmax; k++) {
        c = nmul(c, nadd(al, N(-(k - 1))));
        if (k > 1) txt += '(α − ' + (k - 1) + ')';
        const kf = N(fact(k)), val = ndiv(c, kf);
        const parts = []; for (let j = 0; j < k; j++) parts.push(wv(nadd(al, N(-j))));
        out.push((k === 1 ? 'α' : frac(txt, k + '!')) + ' = ' + (k === 1 ? R(al) : frac(parts.join(DOT), String(fact(k))) + ' = ' + R(val)));
      }
      return out;
    }
    function detailPow(b, up) {
      const al = S(b.e); if (!isNum(al)) throw new Error('x');
      const sb = serLead(b.b), c0 = sb.terms[0].c, v0 = sb.terms[0].e;
      const lead0 = S(MUL([c0, POW(X, v0)]));
      let u = S(ADD([MUL([b.b, POW(lead0, MONE)]), MONE])); try { u = expandAll(u); } catch (er) {}
      const fac = S(MUL([POW(c0, al), POW(X, nmul(al, v0))]));
      const one = isVal(c0, 1) && isVal(v0, 0);
      const alH = '<sup>' + R(al) + '</sup>';
      if (!one) {
        steps.push({ cap: 'Выносим главный член основания, чтобы в скобке было «1 + малое»', h: [R(W(b.b)) + ' = ' + wm(W(lead0)) + DOT + par(plus1(W(u))),
          R(W(b)) + ' = ' + par(R(W(lead0))) + alH + DOT + par(plus1(W(u))) + alH,
          '= ' + (isVal(fac, 1) ? '' : wm(W(fac)) + DOT) + par(plus1(W(u))) + alH],
          note: isNum(c0) && !isVal(c0, 1) ? R(c0) + alH + ' = ' + R(S(POW(c0, al))) : '' });
      }
      const relUp = nadd(up, nneg(nmul(al, v0)));            // до какой степени нужна скобка (1+u)^α
      const su = serUp(u, relUp), vu = lead(su);
      if (vu === null || rc(vu, ZERO) <= 0) throw new Error('x');
      let kmax = 0; while (kmax < 6 && rc(nmul(N(kmax + 1), vu), relUp) <= 0) kmax++;
      if (kmax < 1) kmax = 1;
      steps.push({ cap: 'Формула: ' + FORMULA.pow + ',&nbsp; здесь α = ' + R(al) + ',&nbsp; <i>u</i> = ' + R(W(u)), h: binomLines(al, kmax),
        note: 'берём члены до ' + R(S(POW(V, relUp))) + ': более высокие степени u дают o(…)' });
      // подстановка
      let cf = ONE; const pieces = ['1'];
      for (let k = 1; k <= kmax; k++) {
        cf = nmul(cf, ndiv(nadd(al, N(-(k - 1))), N(k)));
        const sp = splitSign(cf);
        pieces.push(OP(sp.neg ? '−' : '+') + (isVal(sp.body, 1) ? '' : R(sp.body) + DOT) + par(R(W(u))) + (k > 1 ? '<sup>' + k + '</sup>' : ''));
      }
      const inner = serUp(S(POW(ADD([ONE, u]), al)), relUp);
      const res = serUp(b, up);
      const gp = ['1'], sp2 = ['1'], uP = par(R(W(u)));
      let at = 'α', av = wv(al);
      for (let k = 1; k <= kmax; k++) {
        if (k > 1) { at += '(α − ' + (k - 1) + ')'; av += par(R(al) + ' − ' + (k - 1)); }
        const uk = k > 1 ? '<sup>' + k + '</sup>' : '';
        gp.push(OP('+') + (k === 1 ? 'α<i>u</i>' : frac(at, k + '!') + '<i>u</i>' + uk));
        sp2.push(OP('+') + (k === 1 ? av + DOT + uP : frac(av, k + '!') + DOT + uP + uk));
      }
      const hs = ['<span class="hint">общий вид (до <i>u</i>' + (kmax > 1 ? '<sup>' + kmax + '</sup>' : '') + ', остальное — в <i>o</i>):</span>',
        '(1 + <i>u</i>)<sup>α</sup> = ' + gp.join('') + OP('+') + '<i>o</i>(<i>u</i>' + (kmax > 1 ? '<sup>' + kmax + '</sup>' : '') + ')',
        '<span class="hint">подставляем α = ' + R(al) + ', <i>u</i> = ' + R(W(u)) + ':</span>',
        par(plus1(W(u))) + alH + ' = ' + sp2.join('') + OP('+') + '<i>o</i>' + par(R(S(POW(V, relUp)))),
        ...(kmax > 1 ? ['<span class="hint">считаем коэффициенты:</span>', par(plus1(W(u))) + alH + ' = ' + pieces.join('') + OP('+') + '<i>o</i>' + par(R(S(POW(V, relUp))))] : []), '= ' + cut(inner, relUp)];
      if (!one) hs.push(R(W(b)) + ' = ' + (isVal(fac, 1) ? '' : wm(W(fac)) + DOT) + par(cut(inner, relUp)) + ' = ' + cut(res, up));
      steps.push({ cap: 'Подставляем и упрощаем каждое слагаемое' + (!one ? ', потом умножаем на ' + R(W(fac)) : ''), h: hs });
    }
    function genTerm(g, k, uh, co) {          // член формулы Маклорена в общем виде: ±uᵏ/k!
      const pw = k === 0 ? '1' : k === 1 ? uh : uh + '<sup>' + k + '</sup>';
      const fr = d => k === 0 ? '1' : k === 1 && d === '1' ? uh : frac(pw, d);
      const even = k % 2 === 0;
      switch (g) {
        case 'exp': return { neg: false, h: fr(k <= 1 ? '1' : k + '!') };
        case 'sinh': return even ? null : { neg: false, h: fr(k <= 1 ? '1' : k + '!') };
        case 'cosh': return even ? { neg: false, h: fr(k <= 1 ? '1' : k + '!') } : null;
        case 'sin': return even ? null : { neg: ((k - 1) / 2) % 2 === 1, h: fr(k <= 1 ? '1' : k + '!') };
        case 'cos': return even ? { neg: (k / 2) % 2 === 1, h: fr(k <= 1 ? '1' : k + '!') } : null;
        case 'ln1': return k === 0 ? null : { neg: k % 2 === 0, h: fr(String(k)) };
        case 'arctan': return even ? null : { neg: ((k - 1) / 2) % 2 === 1, h: fr(String(k)) };
      }
      const a = co(k); if (zc(a)) return null;
      const sp = splitSign(a);
      return { neg: sp.neg, h: k === 0 ? R(sp.body) : (isVal(sp.body, 1) ? '' : R(sp.body) + DOT) + pw };
    }
    function detailFn(b, up) {
      let f = b.f, arg = b.u, g = f, u = arg, preH = '', u0 = ZERO;
      const sa = serUp(arg, up);
      if (sa.terms.length && rc(sa.terms[0].e, ZERO) === 0) u0 = sa.terms[0].c;
      if (f === 'ln') {
        g = 'ln1';
        if (isVal(u0, 1)) u = S(ADD([arg, MONE]));
        else { u = S(MUL([ADD([arg, nneg(u0)]), POW(u0, MONE)])); preH = 'ln ' + R(W(arg)) + ' = ln ' + R(u0) + ' + ln' + par('1 + …'); }
        try { u = expandAll(u); } catch (er) {}
      } else if (f === 'exp' && !zc(u0)) {
        u = S(ADD([arg, MUL([MONE, u0])])); try { u = expandAll(u); } catch (er) {}
        preH = R(W(b)) + ' = ' + R(S(FN('exp', u0))) + DOT + '<i>e</i><sup><i>u</i></sup>';
      } else if (!zc(u0)) throw new Error('x');
      if (!FORMULA[f === 'ln' ? 'ln' : f]) throw new Error('x');
      if (blocks(arg, []).length) {
        detailInner(arg, up);
        if (!(arg.t === 'fn' || arg.t === 'pow')) { let mid = null; try { mid = termDetail(arg, up); } catch (er) {} steps.push({ cap: 'Аргумент', h: R(W(arg)) + ' = ' + (mid ? mid + ' = ' : '') + cut(sa, up) }); }
      }
      const su = serUp(u, up), vu = lead(su);
      if (f === 'exp' && !zc(u0) && !su.terms.some(t => rc(t.e, up) <= 0)) {
        steps.push({ cap: 'Показатель стремится к числу', h: R(W(arg)) + ' → ' + R(u0) + ' ⇒ ' + R(W(b)) + ' → ' + R(S(FN('exp', u0))) });
        return;
      }
      if (vu === null || rc(vu, ZERO) <= 0) throw new Error('x');
      let kmax = 0; while (kmax < 8 && rc(nmul(N(kmax + 1), vu), up) <= 0) kmax++;
      const co = k => g === 'ln1' ? mac('ln1', k) : mac(f, k);
      if ([...Array(kmax + 1).keys()].some(k => co(k) === undefined || co(k) === null)) throw new Error('x');
      const uH = R(W(u));
      steps.push({ cap: 'Формула: ' + FORMULA[f === 'ln' ? 'ln' : f], h: (preH ? preH + ',&nbsp; ' : '') + '<i>u</i> = ' + uH,
        note: 'нужна точность до ' + R(S(POW(V, up))) + ' ⇒ берём степени u до u<sup>' + kmax + '</sup> (u ~ ' + R(S(POW(V, vu))) + ')' });
      const monoU = su.terms.length === 1 && su.O === null;
      const hs = [];
      const powS = [srConst(ONE)];
      for (let k = 1; k <= kmax; k++) powS.push(srTrunc(srMul(powS[k - 1], su), nadd(up, ONE)));
      if (!monoU) {
        hs.push('<i>u</i> = ' + cut(su, up));
        for (let k = 2; k <= kmax; k++) if (!zc(co(k))) hs.push('<i>u</i><sup>' + k + '</sup> = ' + cut(powS[k], up));
        if (blocks(arg, []).length) hs.push('<span class="hint">u берём с той же точностью, что нужна в ответе, — иначе потеряются члены</span>');
      }
      const pieces = [];
      for (let k = 0; k <= kmax; k++) {
        const a = co(k); if (zc(a)) continue;
        const sp = splitSign(a); const body = k === 0 ? R(sp.body) : (isVal(sp.body, 1) ? '' : R(sp.body) + DOT) + par(monoU ? uH : cut(powS[k], up, true)) + (monoU && k > 1 ? '<sup>' + k + '</sup>' : '');
        pieces.push({ neg: sp.neg, h: body });
      }
      const lhs = preH ? (f === 'ln' ? 'ln' + par('1 + <i>u</i>') : '<i>e</i><sup><i>u</i></sup>') : R(W(b));
      // общий вид до uᵏ с o(uᵏ), затем подстановка без сокращений
      const gl = [], sl = [];
      const uPar = u.t === 'var' ? uH : par(uH);
      for (let k = 0; k <= kmax; k++) { const t1 = genTerm(g, k, '<i>u</i>', co), t2 = genTerm(g, k, uPar, co); if (t1) gl.push(t1); if (t2) sl.push(t2); }
      const gLhs = { exp: '<i>e</i><sup><i>u</i></sup>', ln1: 'ln' + par('1 + <i>u</i>') }[g] || (NAMES[f] + ' <i>u</i>');
      hs.unshift('<span class="hint">общий вид (до <i>u</i>' + (kmax > 1 ? '<sup>' + kmax + '</sup>' : '') + ', остальное — в <i>o</i>):</span>', gLhs + ' = ' + signed(gl) + OP('+') + '<i>o</i>(<i>u</i>' + (kmax > 1 ? '<sup>' + kmax + '</sup>' : '') + ')',
        '<span class="hint">подставляем <i>u</i> = ' + uH + ':</span>', lhs + ' = ' + signed(sl) + OP('+') + '<i>o</i>' + par(R(S(POW(V, up)))));
      const calcL = lhs + ' = ' + signed(pieces) + OP('+') + '<i>o</i>' + par(R(S(POW(V, up))));
      const subL = lhs + ' = ' + signed(sl) + OP('+') + '<i>o</i>' + par(R(S(POW(V, up))));
      if (calcL !== subL && !(u.t === 'var' && pieces.length === sl.length && !kmax)) { hs.push('<span class="hint">считаем коэффициенты и степени:</span>'); hs.push(calcL); }
      const res = serUp(b, up);
      hs.push(R(W(b)) + ' = ' + cut(res, up));
      steps.push({ cap: 'Подставляем ' + (monoU ? '' : 'степени u ') + 'и приводим подобные', h: hs });
    }
    const isMonoN = t => (t.t === 'pow' && !hasX(t.e) && (t.b.t === 'var' || (t.b.t === 'pow' && t.b.b.t === 'var'))) || !blocks(t, []).length && t.t !== 'add' && (() => { try { const st = serUp(t, ZERO); return st.terms.length <= 1; } catch (er) { return false; } })();
    function termDetail(t, up) {           // t = множитель·множитель…: показать, как перемножаются разложения
      const fs = t.t === 'mul' ? t.a : [t];
      if (!fs.some(f => blocks(f, []).length)) return null;
      const ls = fs.map(leadOf), tot = ls.reduce((p, q) => nadd(p, q), ZERO);
      const parts = fs.map((f, i) => {
        const upi = nadd(up, nneg(nadd(tot, nneg(ls[i]))));
        if (isVal(f, -1)) return '−';
        if (!blocks(f, []).length) return isNum(f) ? R(f) : wm(W(f));
        if (f.t === 'pow' && isInt(S(f.e)) && rc(S(f.e), ONE) > 0) {
          const nn = S(f.e), d = leadOf(f.b), upb = nadd(upi, nneg(nmul(nadd(nn, MONE), d)));
          return par(cut(serUp(f.b, upb), upb)) + '<sup>' + R(nn) + '</sup>';
        }
        return par(cut(serUp(f, upi), upi));
      });
      if (parts.length === 1 && !(fs[0].t === 'pow' && isInt(S(fs[0].e)))) return null;
      return parts.join(DOT).replace('−' + DOT, '−');
    }
    function detailCombine(n, up, label) {
      const sn = serUp(n, up);
      if (n.t === 'add') {
        const per = n.a.map(t => ({ t, s: serUp(t, up) }));
        per.forEach(({ t, s: st }) => {
          if (!hasX(t) || need.has(key(t))) return;
          if (st.O === null && st.terms.length <= 1) return;
          if (!st.terms.some(tt => rc(tt.e, up) <= 0)) return;
          if (isMonoN(t)) return;
          if (t.t === 'mul' && t.a.length === 2 && isVal(t.a[0], -1) && need.has(key(t.a[1]))) return;      // −(блок): уже разложен
          let mid = null; try { mid = termDetail(t, up); } catch (er) { mid = null; }
          steps.push({ cap: mid ? 'Слагаемое: подставляем разложения и перемножаем' : 'Слагаемое', h: R(W(t)) + ' = ' + (mid ? mid + ' = ' : '') + cut(st, up) });
        });
        const ex = []; per.forEach(p => p.s.terms.forEach(tt => { if (rc(tt.e, up) <= 0 && !ex.some(q => rc(q, tt.e) === 0)) ex.push(tt.e); }));
        ex.sort(rc);
        let multi = false;
        const lines = ex.map(ee => {
          const cs = per.map(p => { const tt = p.s.terms.find(q => rc(q.e, ee) === 0); return tt ? tt.c : null; }).filter(Boolean);
          if (cs.length > 1) multi = true;
          const tot = S(ADD(cs));
          return pwH(ee) + ': ' + (cs.length > 1 ? sumH(cs) + ' = ' : '') + R(tot) + (zc(tot) ? ' <span class="hint">сократилось</span>' : '');
        });
        if (lines.length && multi) steps.push({ cap: label + ': складываем коэффициенты при одинаковых степенях', h: lines });
      } else if (n.t === 'mul') {
        const ls = n.a.map(leadOf), tot = ls.reduce((p, q) => nadd(p, q), ZERO);
        n.a.forEach((c, i) => { if (c.t === 'add') detailCombine(c, nadd(up, nneg(nadd(tot, nneg(ls[i])))), 'Скобка'); });
        if (n.a.length > 1) steps.push({ cap: 'Перемножаем', h: n.a.map(c => {
          if (isMonoN(c)) return wm(W(c));
          const upc = nadd(up, nneg(nadd(tot, nneg(leadOf(c))))); return par(cut(serUp(c, upc), upc)); }).join(DOT) + ' = ' + cut(sn, up) });
        return sn;
      }
      steps.push({ cap: label + ' — итог', h: cut(sn, up), note: cancelled(n, sn) ? 'младшие степени сократились — поэтому нужен Тейлор, а не просто эквивалентности' : '' });
      return sn;
    }
    // --- запуск ---
    if (a.expand) {                                     // режим «разложение с o-малым»
      const up = N(a.expand);
      assign(gE, up);
      order.slice(0, 8).forEach(k => { const o = need.get(k); detailBlock(o.n, o.up); });
      const isBlk = gE.t === 'fn' || gE.t === 'pow';
      if (!isBlk || !steps.length) detailCombine(gE, up, 'Всё выражение');
      const res = cut(serUp(gE, up), up);
      steps.push({ cap: 'Ответ: разложение до ' + R(S(POW(V, up))) + ' с o-малым', h: R(W(g)) + ' = ' + res, ans: true });
      return { series: res, steps, sub, varH: V === X ? '<i>x</i>' : '<i>t</i>' };
    }
    if (den && sN && sD) { assign(num, sN.terms[0].e); assign(den, sD.terms[0].e); }
    else assign(gE, e);
    order.slice(0, 8).forEach(k => { const o = need.get(k); detailBlock(o.n, o.up); });
    if (den && sN && sD) {
      detailCombine(num, sN.terms[0].e, 'Числитель');
      if (!isMonoN(den)) detailCombine(den, sD.terms[0].e, 'Знаменатель');
      else steps.push({ cap: 'Знаменатель', h: R(W(den)) });
      const vD = sD.terms[0].e, dv = S(POW(V, vD));
      const nN = srScale(SR(sN.terms.filter(t => rc(t.e, sN.terms[0].e) <= 0), null), ONE, nneg(vD));
      const nD = srScale(SR(sD.terms.slice(0, 1), null), ONE, nneg(vD));
      steps.push({ cap: 'Делим числитель и знаменатель на ' + R(dv) + ' (o(…) превращается в o(…) поменьше и в пределе → 0)',
        h: [frac(cut(sN, sN.terms[0].e), cut(sD, vD)) + ' = ' + frac(srHTML(nN, V, nadd(sN.terms[0].e, nneg(vD))), srHTML(nD, V, ZERO))] });
    } else {
      detailCombine(gE, e, 'Всё выражение');
    }
    const vH = V === X ? '<i>x</i>' : '<i>t</i>';
    let fin;
    if (kind === 'zero') fin = 'Главный член ' + R(srLeadNode(s, V)) + ' → 0 (положительная степень)';
    else if (kind === 'num') fin = 'Главный член — число, это и есть предел';
    else fin = 'Главный член ' + R(srLeadNode(s, V)) + ': отрицательная степень → ∞, знак по коэффициенту' + (side ? '; ' + side : '');
    steps.push({ cap: fin, h: 'lim = ' + ansH, ans: true });
    return { ans: ansH, ansNode: kind === 'num' ? ans : null, kind, side, oneSide: oneSide && a.kind !== 'inf', leadH: R(srLeadNode(s, V)), sub, steps, varH: vH };
  }

  /* ---------- логарифмическое дифференцирование y = u^v ---------- */
  function logDiff(f) {
    f = S(f);
    if (f.t !== 'pow' || !hasX(f.b) || !hasX(f.e)) return null;
    const u = f.b, v = f.e, du = Dv(u), dv = Dv(v);
    const lnu = FN('ln', u);
    const rhs = S(ADD([MUL([dv, lnu]), MUL([v, du, POW(u, MONE)])]));
    const vH = wv(v), uH = isAtomArg(u) ? R(u) : par(R(u));
    return [
      { cap: 'y = u^v: и основание, и показатель зависят от x — логарифмируем', h: I('y') + ' = ' + R(f) },
      { cap: 'Берём ln обеих частей', h: 'ln ' + I('y') + ' = ' + vH + DOT + 'ln ' + uH },
      { cap: 'u и v', h: I('u') + ' = ' + R(u) + ',&nbsp; ' + I('v') + ' = ' + R(v) },
      { cap: 'u′ и v′', h: I('u') + '′ = ' + R(du) + ',&nbsp; ' + I('v') + '′ = ' + R(dv) },
      { cap: 'Дифференцируем: (ln y)′ = y′/y, справа — производная произведения', h: frac(I('y') + '′', I('y')) + ' = ' + I('v') + '′' + DOT + 'ln ' + I('u') + OP('+') + I('v') + DOT + frac(I('u') + '′', I('u')) },
      { cap: 'Подставляем', h: frac(I('y') + '′', I('y')) + ' = ' + R(rhs) },
      { cap: 'Умножаем на y = ' + R(f), h: I('y') + '′ = ' + wm(f) + DOT + par(R(rhs)), ans: true }
    ];
  }


  /* =====================================================================
     НЕЯВНАЯ ФУНКЦИЯ F(x, y) = G(x, y), ПАРАМЕТРИЧЕСКАЯ x(t), y(t), КАСАТЕЛЬНАЯ
     ===================================================================== */
  const YP = { t: 'const', name: 'YP' }, XC = { t: 'const', name: 'XC' };
  const hasY = n => key(n).includes('Y');
  const dX = n => S(diff(n));                                       // y — как константа
  function dY(n) {                                                  // частная по y
    const sw = replaceKey(replaceKey(n, 'x', XC), 'Y', X);
    const d = S(diff(sw));
    return S(replaceKey(replaceKey(d, 'x', YC), 'XC', X));
  }
  const atPt = (n, x0, y0) => S(replaceKey(subs(n, x0), 'Y', y0));
  const totD = n => S(ADD([dX(n), MUL([dY(n), YP])]));
  function splitFrac(n) {                                          // n = num/den
    n = S(n);
    if (n.t === 'pow' && isNum(n.e) && n.e.p < 0n && (hasX(n.b) || hasY(n.b))) return { num: ONE, den: S(POW(n.b, nneg(n.e))) };
    if (n.t !== 'mul') return { num: n, den: ONE };
    const nf = [], df = [];
    n.a.forEach(q => { if (q.t === 'pow' && isNum(q.e) && q.e.p < 0n && (hasX(q.b) || hasY(q.b))) df.push(S(POW(q.b, nneg(q.e)))); else nf.push(q); });
    return { num: nf.length ? S(MUL(nf)) : ONE, den: df.length ? S(MUL(df)) : ONE };
  }
  function tryExpand(n) { try { const e = expandAll(n); return size(e) <= size(n) * 3 + 20 ? e : n; } catch (er) { return n; } }
  function tangentLines(x0, y0, k, varH) {                         // k = null → вертикальная
    const out = [];
    if (k === null) {
      out.push({ cap: 'Касательная вертикальна (x′ = 0)', h: '<i>x</i> = ' + R(x0) });
      out.push({ cap: 'Нормаль горизонтальна', h: '<i>y</i> = ' + R(y0) });
      return out;
    }
    const dxH = isVal(x0, 0) ? '<i>x</i>' : par('<i>x</i>' + join2(ZERO, MUL([MONE, x0])).replace(/^0/, ''));
    const tan = S(ADD([y0, MUL([k, ADD([X, MUL([MONE, x0])])])]));
    out.push({ cap: 'Касательная: y = y₀ + y′(x₀)·(x − x₀)', h: ['<i>y</i> = ' + R(y0) + OP('+') + wv(k) + DOT + dxH, '<i>y</i> = ' + R(tan)], ans: true });
    if (isVal(k, 0)) out.push({ cap: 'Нормаль: перпендикулярна касательной', h: '<i>x</i> = ' + R(x0) });
    else {
      const nk = S(MUL([MONE, POW(k, MONE)]));
      const nor = S(ADD([y0, MUL([nk, ADD([X, MUL([MONE, x0])])])]));
      out.push({ cap: 'Нормаль: угловой коэффициент −1/y′(x₀) = ' + R(nk), h: ['<i>y</i> = ' + R(y0) + OP('+') + wv(nk) + DOT + dxH, '<i>y</i> = ' + R(nor)] });
    }
    return out;
  }

  /* ---- приведение к одной дроби с сокращением общих множителей ---- */
  function monoPow(t, k) {               // степень множителя k (x или y) в одночлене t
    const fs = t.t === 'mul' ? t.a : [t];
    let p = ZERO;
    fs.forEach(f => { if (key(f) === k) p = nadd(p, ONE); else if (f.t === 'pow' && key(f.b) === k && isNum(f.e)) p = nadd(p, f.e); });
    return p;
  }
  function content(sum) {                // вынести общий одночлен xᵃyᵇ из суммы
    if (sum.t !== 'add') return { m: [], rest: sum };
    const m = [];
    ['x', 'Y'].forEach(k => {
      let mn = null;
      for (const t of sum.a) { const p = monoPow(t, k); mn = mn === null || rc(p, mn) < 0 ? p : mn; }
      if (mn && rc(mn, ZERO) > 0) m.push(S(POW(k === 'x' ? X : YC, mn)));
    });
    let g = 0n;
    for (const t of sum.a) { const [c] = splitCoef(t); if (!isNum(c) || c.q !== 1n) { g = 0n; break; } g = gcd(g, c.p); }
    if (g > 1n) m.push(N(g));
    if (!m.length) return { m, rest: sum };
    let rest = S(MUL([sum, POW(MUL(m), MONE)]));
    try { rest = expandAll(rest); } catch (er) {}
    return { m, rest };
  }
  function together(n) {
    n = S(n);
    const fl = l => l.flatMap(f => f.t === 'mul' ? f.a : [f]);
    switch (n.t) {
      case 'mul': { const p = n.a.map(together); return { nf: fl(p.flatMap(q => q.nf)), df: fl(p.flatMap(q => q.df)) }; }
      case 'pow':
        if (isInt(n.e) && (hasX(n.b) || hasY(n.b))) {
          const k = Number(n.e.p), q = together(n.b), rep = (l, m) => { const o = []; for (let i = 0; i < m; i++) o.push(...l); return o; };
          return k > 0 ? { nf: rep(q.nf, k), df: rep(q.df, k) } : { nf: rep(q.df, -k), df: rep(q.nf, -k) };
        }
        if (isNum(n.e) && rc(n.e, ZERO) < 0 && (hasX(n.b) || hasY(n.b))) return { nf: [], df: [S(POW(n.b, nneg(n.e)))] };
        return { nf: [n], df: [] };
      case 'add': {
        const ps = n.a.map(together);
        const common = [];
        ps.forEach(q => { const cnt = new Map(); q.df.forEach(f => { const k = key(f); cnt.set(k, (cnt.get(k) || 0) + 1); const have = common.filter(g => key(g) === k).length; if (cnt.get(k) > have) common.push(f); }); });
        const terms = ps.map(q => {
          const rest = common.slice();
          q.df.forEach(f => { const i = rest.findIndex(g => key(g) === key(f)); if (i >= 0) rest.splice(i, 1); });
          return S(MUL(q.nf.concat(rest)));
        });
        let num = tryExpand(S(ADD(terms)));
        const c = content(num);
        return { nf: c.m.concat([c.rest]), df: common };
      }
      default: return { nf: [n], df: [] };
    }
  }
  function cancelFrac(nf, df) {
    nf = nf.slice(); df = df.slice();
    for (let i = nf.length - 1; i >= 0; i--) { const j = df.findIndex(g => key(g) === key(nf[i])); if (j >= 0) { nf.splice(i, 1); df.splice(j, 1); } }
    // одинаковые основания со степенями: x^a / x^b
    const num = S(MUL(nf.length ? nf : [ONE])), den = S(MUL(df.length ? df : [ONE]));
    return S(MUL([num, POW(den, MONE)]));
  }
  function implicit(L0, R0, x0, y0) {
    let L = S(L0), Rr = S(R0);
    const steps = [], yp = I('y') + '′';
    steps.push({ cap: 'Уравнение. Здесь y — функция от x: y = y(x)', h: R(L) + ' = ' + R(Rr) });
    // избавляемся от дробей
    const fl = splitFrac(L), fr = splitFrac(Rr);
    if (!isVal(fl.den, 1) || !isVal(fr.den, 1)) {
      const L2 = tryExpand(S(MUL([fl.num, fr.den]))), R2 = tryExpand(S(MUL([fr.num, fl.den])));
      steps.push({ cap: 'Сначала избавляемся от дроби: умножаем обе части на знаменатель' + (isVal(fr.den, 1) || isVal(fl.den, 1) ? '' : 'и'),
        h: [wm(fl.num) + (isVal(fr.den, 1) ? '' : DOT + wv(fr.den)) + ' = ' + wm(fr.num) + (isVal(fl.den, 1) ? '' : DOT + wv(fl.den)), R(L2) + ' = ' + R(R2)],
        note: 'так производная получится проще, без производной частного' });
      L = L2; Rr = R2;
    }
    steps.push({ cap: 'Дифференцируем обе части по x. Правило: когда берём производную от выражения с y, домножаем на y′ — это производная сложной функции, ведь y = y(x)',
      h: ['(' + R(L) + ')′ = (' + R(Rr) + ')′'] });
    const termLines = side => (side.t === 'add' ? side.a : [side]).filter(t => hasX(t) || hasY(t)).map(t => {
      const tx = dX(t), ty = dY(t);
      let why = '';
      if (hasX(t) && hasY(t)) why = ' <span class="hint">произведение/частное: x и y вместе</span>';
      else if (hasY(t)) why = ' <span class="hint">есть y ⇒ ·y′</span>';
      return '(' + R(t) + ')′ = ' + R(S(ADD([tx, MUL([ty, YP])]))) + why;
    });
    const tl = termLines(L), tr = termLines(Rr);
    if (tl.length) steps.push({ cap: 'Левая часть по слагаемым', h: tl });
    if (tr.length) steps.push({ cap: 'Правая часть по слагаемым', h: tr });
    const Lx = dX(L), Ly = dY(L), Rx = dX(Rr), Ry = dY(Rr);
    steps.push({ cap: 'Получили равенство', h: R(S(ADD([Lx, MUL([Ly, YP])]))) + ' = ' + R(S(ADD([Rx, MUL([Ry, YP])]))) });
    const A = S(ADD([Ly, MUL([MONE, Ry])])), B = S(ADD([Rx, MUL([MONE, Lx])]));
    if (isVal(A, 0)) throw new Error('y′ не выражается');
    steps.push({ cap: 'Слагаемые с y′ — влево, без y′ — вправо (переносим со сменой знака)', h: R(S(ADD([MUL([Ly, YP]), MUL([MONE, Ry, YP])]))) + ' = ' + R(B) });
    steps.push({ cap: 'Выносим y′ за скобку', h: yp + DOT + par(R(A)) + ' = ' + R(B) });
    let res = S(MUL([B, POW(A, MONE)]));
    steps.push({ cap: 'Делим на скобку', h: [yp + ' = ' + frac(R(B), R(A))] });
    let nice = null;
    try { const tb = together(B), ta = together(A); nice = cancelFrac(tb.nf.concat(ta.df), tb.df.concat(ta.nf)); } catch (er) { nice = null; }
    if (nice && size(nice) < size(res) && Math.abs(evalNode(replaceKey(subs(nice, N(3, 7)), 'Y', N(5, 11)), 0) - evalNode(replaceKey(subs(res, N(3, 7)), 'Y', N(5, 11)), 0)) < 1e-9) {
      steps.push({ cap: 'Упрощаем: приводим к общему знаменателю, сокращаем общие множители', h: yp + ' = ' + R(nice), ans: true });
      res = nice;
    } else { steps[steps.length - 1].h.push(yp + ' = ' + R(res)); steps[steps.length - 1].ans = true; }
    const out = { yp: res, steps, A, B };
    if (x0 && y0) {
      const F = S(ADD([L, MUL([MONE, Rr])])), Fv = evalNode(atPt(F, x0, y0), 0);
      const pt = '(' + R(S(x0)) + '; ' + R(S(y0)) + ')';
      if (!isFinite(Fv) || Math.abs(Fv) > 1e-9) steps.push({ cap: 'Внимание', h: 'точка ' + pt + ' не лежит на кривой', note: 'проверь x₀ и y₀' });
      const Av = atPt(A, x0, y0), Bv = atPt(B, x0, y0);
      if (isVal(Av, 0)) { steps.push(...tangentLines(S(x0), S(y0), null)); out.k = null; }
      else {
        const k = S(MUL([Bv, POW(Av, MONE)]));
        steps.push({ cap: 'Подставляем точку ' + pt, h: [yp + ' = ' + frac(R(Bv), R(Av)) + ' = ' + R(k)] });
        steps.push(...tangentLines(S(x0), S(y0), k));
        out.k = k;
      }
    }
    return out;
  }
  function trig1(n) {                         // c·sin²u + c·cos²u → c
    switch (n.t) {
      case 'mul': return S(MUL(n.a.map(trig1)));
      case 'pow': return S(POW(trig1(n.b), n.e));
      case 'fn': return n;
      case 'add': {
        let a = n.a.map(trig1);
        const sq = (t, f) => { const [c, r] = splitCoef(t); return r && r.t === 'pow' && isVal(r.e, 2) && r.b.t === 'fn' && r.b.f === f ? { c, u: key(r.b.u) } : null; };
        for (let i = 0; i < a.length; i++) {
          const p = sq(a[i], 'sin'); if (!p) continue;
          const j = a.findIndex((t, k) => { const q = sq(t, 'cos'); return q && q.u === p.u && isNum(q.c) && isNum(p.c) && rc(q.c, p.c) === 0; });
          if (j >= 0) { const c = p.c; a = a.filter((t, k) => k !== i && k !== j); a.push(c); return trig1(S(ADD(a))); }
        }
        return S(ADD(a));
      }
      default: return n;
    }
  }
  function cancelNeg(q) {                     // множители, отличающиеся знаком: (a − b)/(b − a) → −1
    if (!q.nf || !q.df) return q;
    const nf = q.nf.map(S), df = q.df.map(S); let hit = false;
    for (let i = 0; i < nf.length; i++) {
      if (nf[i].t !== 'add') continue;
      const m = key(S(expandAll(MUL([MONE, nf[i]])))), j = df.findIndex(g => g.t === 'add' && key(S(g)) === m);
      if (j >= 0) { nf[i] = MONE; df.splice(j, 1); hit = true; }
    }
    return hit ? niceFrac(S(MUL(nf.concat(df.map(g => POW(g, MONE))))), true) : q;
  }
  function param(xt, yt, t0) {
    xt = S(xt); yt = S(yt);
    const nf = n => { try { n = trig1(n); let q = niceFrac(n, true); const t2 = trig1(q.node); if (key(t2) !== key(q.node)) q = niceFrac(t2, true); q = cancelNeg(q); return size(q.node) <= size(n) + 2 ? q : { node: n, h: R(n) }; } catch (e) { return { node: n, h: R(n) }; } };
    const dxN = nf(S(diff(xt))), dyN = nf(S(diff(yt)));
    const dx = dxN.node, dy = dyN.node;
    if (isVal(dx, 0)) throw new Error('x′(t) = 0');
    const ypN = nf(S(MUL([dy, POW(dx, MONE)]))), yp = ypN.node;
    const dypN = nf(S(diff(yp))), dyp = dypN.node; if (size(dyp) > 3000) throw new Error('Слишком громоздко');
    const yppN = nf(S(MUL([dyp, POW(dx, MONE)]))), ypp = yppN.node;
    const TT = h => h.replace(/<i>x<\/i>/g, '<i>t</i>');
    const RT = n => TT(R(n));
    const ch = n => { try { return chain(n).map(TT); } catch (e) { return [TT(P(n)), RT(S(diff(n)))]; } };
    const xs = I('x') + '′<sub>' + I('t') + '</sub>', ys = I('y') + '′<sub>' + I('t') + '</sub>', yx = I('y') + '′<sub>' + I('x') + '</sub>', yxx = I('y') + '″<sub>' + I('xx') + '</sub>';
    const steps = [];
    steps.push({ cap: 'Формулы для параметрической функции', h: [yx + ' = ' + frac(ys, xs), yxx + ' = ' + frac('(' + yx + ')′<sub>' + I('t') + '</sub>', xs)],
      note: 'обе производные по t, потом делим' });
    const plain = h => h.replace(/<[^>]+>/g, '').replace(/\s/g, '');
    const withNice = (lines, N) => { const last = lines[lines.length - 1].replace(/^(.*? )?= /, ''); if (plain(TT(N.h)) !== plain(last)) lines.push('<span class="hint">приводим к общему знаменателю:</span>', '= ' + TT(N.h)); return lines; };
    const mulH = (a, b) => (a.t === 'add' ? par(RT(a)) : RT(a)) + DOT + (b.t === 'add' ? par(RT(b)) : RT(b));
    steps.push({ cap: 'Производная x(t)', h: withNice(ch(xt).map((h, i) => (i === 0 ? xs + ' = ' : '= ') + h), dxN) });
    steps.push({ cap: 'Производная y(t)', h: withNice(ch(yt).map((h, i) => (i === 0 ? ys + ' = ' : '= ') + h), dyN) });
    steps.push({ cap: 'Первая производная', h: [yx + ' = ' + frac(TT(dyN.h), TT(dxN.h)), '<span class="hint">делить на дробь = умножить на перевёрнутую, сокращаем:</span>', '= ' + TT(ypN.h)], ans: true });
    steps.push({ cap: 'Для второй производной сначала дифференцируем y′ₓ по t', h: withNice(ch(yp).map((h, i) => (i === 0 ? '(' + yx + ')′<sub>' + I('t') + '</sub> = ' : '= ') + h), dypN) });
    steps.push({ cap: 'Вторая производная: делим ещё раз на x′ₜ', h: [yxx + ' = ' + frac(TT(dypN.h), TT(dxN.h)), '= ' + TT(yppN.h)] });
    const out = { yp, ypp, dx, dy, steps };
    if (t0) {
      const x0 = S(subs(xt, t0)), y0 = S(subs(yt, t0)), dxv = S(subs(dx, t0)), dyv = S(subs(dy, t0));
      steps.push({ cap: 'Точка при t = ' + R(S(t0)), h: [I('x') + '₀ = ' + R(x0) + ',&nbsp; ' + I('y') + '₀ = ' + R(y0), xs + ' = ' + R(dxv) + ',&nbsp; ' + ys + ' = ' + R(dyv)] });
      if (isVal(dxv, 0)) { steps.push(...tangentLines(x0, y0, null)); out.k = null; }
      else {
        const k = S(MUL([dyv, POW(dxv, MONE)]));
        steps.push({ cap: 'Угловой коэффициент касательной', h: yx + ' = ' + frac(R(dyv), R(dxv)) + ' = ' + R(k) });
        steps.push(...tangentLines(x0, y0, k)); out.k = k;
      }
      out.x0 = x0; out.y0 = y0;
    }
    return out;
  }
  function tangentExplicit(f, x0) {
    f = S(f); x0 = S(x0);
    const y0 = S(subs(f, x0)), d = S(diff(f)), k = S(subs(d, x0));
    if (!isFinite(evalNode(y0, 0)) || !isFinite(evalNode(k, 0))) throw new Error('Не определено в x₀');
    const steps = [
      { cap: 'Значение функции в точке', h: I('y') + '₀ = ' + I('f') + '(' + R(x0) + ') = ' + R(y0) },
      { cap: 'Производная в точке', h: [I('f') + '′(' + I('x') + ') = ' + R(d), I('f') + '′(' + R(x0) + ') = ' + R(k)] }
    ].concat(tangentLines(x0, y0, k));
    return { y0, k, steps };
  }


  /* =====================================================================
     ПРИБЛИЖЁННОЕ ЗНАЧЕНИЕ С ТОЧНОСТЬЮ Δ (остаток в форме Лагранжа)
     ===================================================================== */
  function fmtN(v, d) {
    if (!isFinite(v)) return '—';
    if (v !== 0 && Math.abs(v) < 1e-4) {
      const e = Math.floor(Math.log10(Math.abs(v))), m = v / Math.pow(10, e);
      return (+m.toFixed(2)).toString().replace('.', ',').replace('-', '−') + '·10<sup>' + String(e).replace('-', '−') + '</sup>';
    }
    return (+v.toFixed(d === undefined ? 6 : d)).toString().replace('.', ',').replace('-', '−');
  }
  const numH = n => { const v = evalNode(n, 0); return (isNum(n) && n.q === 1n) ? R(n) : R(n) + ' ≈ ' + fmtN(v); };
  // по числу подобрать f(x) (раскладываем в нуле) и x; при необходимости вынести множитель
  function apxSetup(E) {
    if (!(E.t === 'pow' && isNum(S(E.e)))) E = S(E);
    else E = POW(S(E.b), S(E.e));
    if (E.t === 'const' && E.name === 'e') return { f: FN('exp', X), x: ONE, mult: ONE, pre: [] };
    if (E.t === 'pow' && isNum(E.e) && !isInt(E.e) && isNum(S(E.b))) {
      const B = S(E.b), al = E.e, q = Number(al.q), bv = nval(B);
      let r = Math.round(Math.pow(bv, 1 / q)); if (r < 1) r = 1;
      const c = N(big(r) ** big(q)), u = S(ADD([MUL([B, POW(c, MONE)]), MONE]));
      const f = POW(ADD([ONE, X]), al);
      if (isVal(c, 1)) return { f, x: u, mult: ONE, pre: [] };
      const mult = S(POW(c, al)), inner = S(ADD([ONE, u]));
      return { f, x: u, mult, pre: [R(POW(B, al)) + ' = ' + par(R(c) + DOT + par(plus1H(u))) + '<sup>' + R(al) + '</sup> = ' + R(mult) + DOT + par(plus1H(u)) + '<sup>' + R(al) + '</sup>'] };
    }
    if (E.t === 'fn' && !hasX(E.u)) {
      const c = S(E.u), cv = evalNode(c, 0);
      if (!isFinite(cv)) throw new Error('Неверное число');
      if (E.f === 'ln') { const u = S(ADD([c, MONE])); return { f: FN('ln', ADD([ONE, X])), x: u, mult: ONE, pre: ['ln ' + R(c) + ' = ln' + par(plus1H(u))] }; }
      if (['exp', 'sin', 'cos', 'tan', 'arctan', 'arcsin', 'sinh', 'cosh', 'tanh'].includes(E.f)) {
        if (Math.abs(cv) > 1.6) throw new Error('Аргумент далеко от 0 — задайте x₀ в «Тейлоре»');
        return { f: FN(E.f, X), x: c, mult: ONE, pre: [] };
      }
    }
    throw new Error('Не узнаю число: √, ∛, sin, cos, eˣ, ln…');
  }
  function plus1H(u) { const sp = splitSign(u); return '1' + OP(sp.neg ? '−' : '+') + R(sp.body); }
  function approx(E, deltaNode) {
    const st = apxSetup(E), f = S(st.f), xN = S(st.x), mult = S(st.mult);
    const D = evalNode(deltaNode, 0), mv = Math.abs(evalNode(mult, 0));
    if (!(D > 0)) throw new Error('Δ должна быть > 0');
    const xv = evalNode(xN, 0), Dr = D / mv;
    const xH = fmtN(xv), steps = [];
    const lo = Math.min(0, xv), hi = Math.max(0, xv);
    // подбор n
    const ders = [f], fails = [];
    let chosen = null, info = null;
    for (let n = 1; n <= 10; n++) {
      while (ders.length <= n + 1) { const d = S(diff(ders[ders.length - 1])); if (size(d) > 3000) throw new Error('Слишком громоздко'); ders.push(d); }
      const d = ders[n + 1], K = 200, vals = [];
      for (let i = 0; i <= K; i++) vals.push(Math.abs(evalNode(d, lo + (hi - lo) * i / K)));
      if (vals.some(v => !isFinite(v))) throw new Error('Производная не определена на отрезке');
      let inc = true, dec = true;
      for (let i = 1; i <= K; i++) { if (vals[i] < vals[i - 1] - 1e-15) inc = false; if (vals[i] > vals[i - 1] + 1e-15) dec = false; }
      let M = Math.max(...vals), MH, why;
      const at0 = (dec && lo === 0) || (inc && hi === 0);
      if (at0) {
        let ex = S(subs(d, ZERO)); if (evalNode(ex, 0) < 0) ex = S(MUL([MONE, ex]));
        M = Math.abs(evalNode(ex, 0)); MH = R(ex);
        why = 'наибольшее при ξ = 0 (функция ' + (dec ? 'убывает' : 'возрастает') + ' на отрезке)';
        if (dec && /\^/.test('') === false && key(d).includes('<') && xv > 0) why = 'ξ &gt; 0 ⇒ 1 + ξ &gt; 1 ⇒ знаменатель больше, чем при ξ = 0 ⇒ |' + I('f') + '<sup>(' + (n + 1) + ')</sup>(ξ)| &lt; |' + I('f') + '<sup>(' + (n + 1) + ')</sup>(0)| = ' + MH;
      } else {
        const trig = /sin|cos/.test(key(d)) && !/exp|ln/.test(key(d)) && M <= 1 + 1e-12;
        if (trig && Math.abs(M - 1) < 1e-9) { M = 1; MH = '1'; why = '|sin|, |cos| ≤ 1'; }
        else { MH = fmtN(Math.ceil(M * 1e4) / 1e4, 4); M = Math.ceil(M * 1e4) / 1e4; why = 'наибольшее значение на отрезке ' + (dec || inc ? '(на конце ξ = ' + xH + ')' : ''); }
      }
      const fact1 = Number(fact(n + 1)), bound = M * Math.pow(Math.abs(xv), n + 1) / fact1;
      if (bound < Dr) { chosen = n; info = { d, MH, why, bound, fact1 }; break; }
      fails.push('<i>n</i> = ' + n + ': |<i>R</i><sub>' + n + '</sub>| ≤ ' + fmtN(bound) + ' &gt; ' + fmtN(Dr) + ' — мало');
    }
    if (chosen === null) throw new Error('Не хватило 10 членов');
    const n = chosen;
    // 1. запись
    const fH = R(st.f);
    steps.push({ cap: 'Записываем через функцию, которую раскладываем в нуле', h: st.pre.concat([I('f') + '(' + I('x') + ') = ' + fH + ',&nbsp; ' + I('x') + ' = ' + R(xN) + (isNum(xN) && xN.q === 1n ? '' : ' = ' + xH)]) });
    const PR = ['', '′', '″', '‴'];
    const fk = k => I('f') + (k <= 3 ? PR[k] : '<sup>(' + k + ')</sup>');
    const derL = []; let usedPow = false;
    for (let k = 1; k <= n + 1; k++) {
      let mid = '';
      try {
        const [c, rest] = splitCoef(ders[k - 1]);
        if (isNum(c) && rest.t === 'pow' && isNum(rest.e) && isVal(S(diff(rest.b)), 1)) {
          const e1 = nsub(rest.e, ONE);
          mid = ' = ' + (isVal(c, 1) ? '' : wv(c) + DOT) + wv(rest.e) + DOT + R(POW(rest.b, e1));
        }
      } catch (er) {}
      if (mid) usedPow = true;
      derL.push(fk(k) + '(' + I('x') + ') = (' + R(ders[k - 1]) + ')′' + mid + ' = ' + R(ders[k]));
    }
    if (usedPow) derL.push('<span class="hint">степень: (' + I('u') + '<sup>' + I('a') + '</sup>)′ = ' + I('a') + DOT + I('u') + '<sup>' + I('a') + '−1</sup> — показатель выносим множителем и уменьшаем на 1</span>');
    steps.push({ cap: 'Находим производные по очереди: ' + fk(1) + ', потом ' + fk(2) + (n + 1 >= 3 ? ', потом ' + fk(3) : '') + (n + 1 > 3 ? ' … до ' + fk(n + 1) : '') + ' (каждую — из предыдущей)', h: derL.filter(h => h) });
    // 2. разложение
    const vals = []; for (let k = 0; k <= n; k++) vals.push(S(subs(ders[k], ZERO)));
    steps.push({ cap: 'Значения в нуле (подставляем x = 0)', h: vals.map((v, k) => fk(k) + '(0) = ' + R(ders[k]).replace(/(\d)?((?:<span class="sp"><\/span>|<[^\/>][^>]*>)*)<i>x<\/i>/g, (m, d, t) => (d ? d + DOT : '') + t + '0') + ' = ' + R(v)) });
    const cs = []; for (let k = 0; k <= n; k++) cs.push(S(MUL([vals[k], N(1n, fact(k))])));
    const gen = [I('f') + '(0)'].concat(vals.slice(1).map((v, k) => (k + 1 === 1 ? fk(1) + '(0)' + DOT + I('x') : frac(fk(k + 1) + '(0)', (k + 1) + '!') + DOT + I('x') + '<sup>' + (k + 1) + '</sup>'))).join(OP('+'));
    const subH = vals.map((v, k) => k === 0 ? R(v) : (k === 1 ? wv(v) + DOT + I('x') : frac(R(v), (k) + '!') + DOT + I('x') + '<sup>' + k + '</sup>')).join(OP('+'));
    const polyH = signed(cs.map((c, k) => ({ c, k })).filter(o => !zc(o.c)).map(o => { const sp = splitSign(S(MUL([o.c, POW(X, N(o.k))]))); return { neg: sp.neg, h: R(sp.body) }; }));
    steps.push({ cap: 'Раскладываем по формуле Маклорена', h: [I('f') + '(' + I('x') + ') = ' + gen + OP('+') + I('R') + '<sub>' + n + '</sub>', fH + ' = ' + subH + OP('+') + I('R') + '<sub>' + n + '</sub>', '= ' + polyH + OP('+') + I('R') + '<sub>' + n + '</sub>'] });
    // 3. остаток
    const remLines = [].concat([
      I('R') + '<sub>' + n + '</sub> = ' + frac(I('f') + '<sup>(' + (n + 1) + ')</sup>(ξ)', (n + 1) + '!') + DOT + I('x') + '<sup>' + (n + 1) + '</sup>,&nbsp; ξ ∈ ' + (xv > 0 ? '(0; ' + xH + ')' : '(' + xH + '; 0)'),
      I('f') + '<sup>(' + (n + 1) + ')</sup>(ξ) = ' + R(S(subs(info.d, { t: 'const', name: 'xi' }))),
      '|' + I('f') + '<sup>(' + (n + 1) + ')</sup>(ξ)| ≤ ' + info.MH,
      '|' + I('R') + '<sub>' + n + '</sub>| ≤ ' + frac(info.MH + DOT + (xv < 0 ? '|' + xH + '|' : xH) + '<sup>' + (n + 1) + '</sup>', (n + 1) + '!') + ' ≈ ' + fmtN(info.bound) + ' &lt; ' + fmtN(Dr) + ' ✓'
    ]);
    steps.push({ cap: 'Оцениваем остаток (поэтому берём n = ' + n + ')', h: remLines,
      note: info.why + (mv !== 1 ? '. Ответ потом умножаем на ' + R(mult) + ', поэтому нужно |R| &lt; Δ/' + R(mult) : '') + (fails.length ? '<br>' + fails.join('<br>') : '') });
    // 4. вычисление
    const parts = [], nums = []; let sum = 0;
    cs.forEach((c, k) => {
      if (zc(c)) return;
      const tv = evalNode(c, 0) * Math.pow(xv, k); sum += tv;
      const sp = splitSign(c), xp = (xv < 0 ? '(' + xH + ')' : xH) + (k > 1 ? '<sup>' + k + '</sup>' : '');
      parts.push({ neg: sp.neg, h: k === 0 ? R(sp.body) : (isVal(sp.body, 1) ? '' : R(sp.body) + DOT) + xp });
      nums.push({ neg: tv < 0, h: fmtN(Math.abs(tv), 7) });
    });
    const sumH = fmtN(sum, 7);
    const calc = [signed(parts), '= ' + signed(nums), '= ' + sumH];
    let val = sum;
    if (mv !== 1) { val = sum * evalNode(mult, 0); calc.push(R(mult) + DOT + sumH + ' = ' + fmtN(val, 7)); }
    steps.push({ cap: 'Подставляем x = ' + xH, h: calc });
    const digits = Math.max(1, Math.ceil(-Math.log10(D)));
    const tru = evalNode(E, 0);
    steps.push({ cap: 'Ответ', h: ['≈ ' + fmtN(val, digits + 1)], ans: true,
      note: 'проверка: точно ' + fmtN(tru, digits + 3) + ', ошибка ' + fmtN(Math.abs(tru - val)) + ' &lt; Δ' });
    return { value: val, n, steps, truth: tru, digits, D };
  }

  /* ---------- исследование функции ---------- */
  const TOL = 1e-10;
  function recog(v) {                       // число → дробь с маленьким знаменателем (если похоже)
    if (!isFinite(v)) return null;
    if (Math.abs(v) < 1e-9) return ZERO;
    for (let q = 1; q <= 12; q++) { const p = Math.round(v * q); if (Math.abs(v - p / q) < 1e-9 * Math.max(1, Math.abs(v))) return N(p, q); }
    for (let k = -3; k <= 3; k++) if (k && Math.abs(v - Math.exp(k)) < 1e-9 * Math.max(1, Math.abs(v))) return S(FN('exp', N(k)));
    return null;
  }
  const mkPt = (node, v) => ({ node, v: v === undefined ? evalNode(node, 0) : v });
  function uniqPts(list) {
    const out = [];
    list.filter(p => isFinite(p.v)).sort((a, b) => a.v - b.v).forEach(p => {
      const o = out.find(q => Math.abs(q.v - p.v) < 1e-8 * Math.max(1, Math.abs(p.v)));
      if (!o) out.push(p); else if (!o.node && p.node) { o.node = p.node; }
    });
    return out;
  }
  const ptH = p => p.node && simpleNode(p.node) ? R(p.node) : '≈ ' + fmtN(p.v, 3);
  const isRootPow = n => n.t === 'pow' && isNum(n.e) && n.e.q > 1n;
  function hasRoot(n) { return isRootPow(n) || ((n.t === 'add' || n.t === 'mul') && n.a.some(hasRoot)) || (n.t === 'pow' && (hasRoot(n.b) || hasRoot(n.e))) || (n.t === 'fn' && hasRoot(n.u)); }
  function nestedRoot(n) {
    if (isRootPow(n) && hasRoot(n.b)) return true;
    if (n.t === 'add' || n.t === 'mul') return n.a.some(nestedRoot);
    if (n.t === 'pow') return nestedRoot(n.b) || nestedRoot(n.e);
    if (n.t === 'fn') return nestedRoot(n.u);
    return false;
  }
  const simpleNode = n => size(n) <= 10 && !nestedRoot(n);
  const ptHn = p => p.node && simpleNode(p.node) ? R(p.node) : fmtN(p.v, Math.abs(p.v) < 0.1 ? 3 : 2);
  const isRat = p => p.node && isNum(p.node);
  // ----- корни многочлена -----
  function quadRoots(a, b, c) {             // a, b, c — дроби
    const D = nsub(nmul(b, b), nmul(N(4), nmul(a, c)));
    if (rc(D, ZERO) < 0) return [];
    if (rc(D, ZERO) === 0) return [mkPt(ndiv(nneg(b), nmul(N(2), a)))];
    const r0 = ndiv(nneg(b), nmul(N(2), a)), sq = S(POW(ndiv(D, nmul(N(4), nmul(a, a))), HALF));
    return [S(ADD([r0, MUL([MONE, sq])])), S(ADD([r0, sq]))].map(n => mkPt(n));
  }
  function numPolyRoots(c) {
    const cv = c.map(nval), n = cv.length - 1, lc = cv[n];
    const B = 1 + Math.max(...cv.slice(0, n).map(v => Math.abs(v / lc)));
    const P = x => cv.reduceRight((s, v) => s * x + v, 0);
    return scanZeros(P, -B, B, 6000).map(v => mkPt(recog(v) || null, v)).map(p => p.node ? p : { node: null, v: p.v });
  }
  function binom(c) {                       // a·xⁿ + c₀ = 0 → точные корни
    const n = deg(c); if (n < 3 || isVal(c[0], 0) || c.slice(1, n).some(v => !isVal(v, 0))) return null;
    const r = ndiv(nneg(c[0]), c[n]), neg = rc(r, ZERO) < 0;
    const rt = v => S(MUL([N(1n, v.q), POW(N(v.p * v.q ** big(n - 1)), N(1, n))]));       // ∛(1/2) → ∛4/2
    if (n % 2 === 0) { if (neg) return []; const q = rt(r); return [mkPt(S(MUL([MONE, q]))), mkPt(q)]; }
    const q = rt(neg ? nneg(r) : r); return [mkPt(neg ? S(MUL([MONE, q])) : q)];
  }
  function polyRoots(c) {
    c = c.slice(); const out = [];
    if (deg(c) < 1) return out;
    for (const r of rationalRoots(c)) {
      let m = 0;
      while (deg(c) >= 1 && isVal(polyEval(c, r), 0)) { c = polyDiv(c, [nneg(r), ONE]).q; m++; }
      out.push({ node: r, v: nval(r), m });
    }
    if (deg(c) === 2) out.push(...quadRoots(c[2], c[1], c[0]));
    else if (deg(c) === 4 && isVal(c[1], 0) && isVal(c[3], 0)) {
      quadRoots(c[4], c[2], c[0]).forEach(s => {
        if (s.v > 0) { const r = S(POW(s.node, HALF)); out.push(mkPt(S(MUL([MONE, r]))), mkPt(r)); }
        else if (Math.abs(s.v) < 1e-14) out.push(mkPt(ZERO));
      });
    } else if (deg(c) >= 3 && binom(c)) out.push(...binom(c));
    else if (deg(c) >= 3) { out.push(...numPolyRoots(c)); const u = uniqPts(out); u.num = true; return u; }
    return uniqPts(out);
  }
  // ----- численный поиск нулей -----
  function scanZeros(F, a, b, K) {
    const out = [], h = (b - a) / K;
    let x0 = a, f0 = F(x0);
    for (let i = 1; i <= K; i++) {
      const x1 = a + h * i, f1 = F(x1);
      if (isFinite(f0) && f0 === 0) out.push(x0);
      else if (isFinite(f0) && isFinite(f1) && f0 * f1 < 0) {
        let l = x0, r = x1, fl = f0;
        for (let j = 0; j < 80; j++) { const m = (l + r) / 2, fm = F(m); if (!isFinite(fm)) break; if (fl * fm <= 0) r = m; else { l = m; fl = fm; } }
        const z = (l + r) / 2, fz = F(z);
        if (isFinite(fz) && Math.abs(fz) < 1e-6 * Math.max(1, Math.abs(f0), Math.abs(f1))) out.push(z);   // не полюс
      }
      x0 = x1; f0 = f1;
    }
    return out;
  }
  function numZeros(g) {
    const F = x => evalNode(g, x);
    const raw = scanZeros(F, -30, 30, 12000); if (raw.length > 3000) return { pts: [], num: true, all: true };          // тождественный ноль на куске
    let dg = null; try { dg = S(diff(g)); } catch (e) {}
    if (dg && size(dg) < 400) {                  // касания: g = 0 и g′ = 0 (1 + cos x)
      let sc = 0; for (let i = 0; i <= 40; i++) { const v = Math.abs(F(-30 + 1.5 * i)); if (isFinite(v)) sc = Math.max(sc, Math.min(v, 1)); }
      const z1 = scanZeros(x => evalNode(dg, x), -30.0137, 30.0211, 6000); if (z1.length < 1000) z1.forEach(z => { if (Math.abs(F(z)) < 1e-10 * Math.max(sc, 1e-3) && !raw.some(q => Math.abs(q - z) < 1e-4)) raw.push(z); });
    }
    const pts = raw.map(v => { const r = recog(v); return r ? mkPt(r) : { node: null, v }; });
    return { pts, num: true };
  }
  // ----- нули выражения -----
  const ZC = { t: 'const', name: 'Z' };
  function atoms(n, out) {                   // «нелинейные» блоки с x: ln(..), e^.., корни
    if (!hasX(n)) return out;
    if (n.t === 'fn' || (n.t === 'pow' && (!isInt(n.e) || hasX(n.e)))) { const k = key(n); if (!out.some(a => key(a) === k)) out.push(n); return out; }
    if (n.t === 'add' || n.t === 'mul') n.a.forEach(c => atoms(c, out));
    if (n.t === 'pow') atoms(n.b, out);
    return out;
  }
  function zerosOf(u, depth) {               // → { pts, num }
    depth = depth || 0; u = S(u);
    if (!hasX(u) || depth > 6) return { pts: [], num: depth > 6 };
    const c = polyCoeffs(u); if (c) { const pr = polyRoots(c); return { pts: pr, num: !!pr.num }; }
    switch (u.t) {
      case 'mul': { const rs = u.a.map(f => zerosOf(f, depth + 1)); return { pts: uniqPts(rs.flatMap(r => r.pts)), num: rs.some(r => r.num) }; }
      case 'pow':
        if (hasX(u.e)) return { pts: [], num: false };
        return rc(S(u.e), ZERO) > 0 ? zerosOf(u.b, depth + 1) : { pts: [], num: false };
      case 'fn':
        switch (u.f) {
          case 'exp': case 'cosh': return { pts: [], num: false };
          case 'ln': return zerosOf(ADD([u.u, MONE]), depth + 1);
          case 'arccos': return zerosOf(ADD([u.u, MONE]), depth + 1);
          case 'abs': case 'sinh': case 'tanh': case 'arctan': case 'arcsin': return zerosOf(u.u, depth + 1);
        }
        return numZeros(u);
      case 'add': {
        // общие множители e^(…) / степени — выносим
        const ef = expFactors(u.a[0]).filter(e => u.a.every(t => expFactors(t).some(g => key(g) === key(e))));
        if (ef.length) return zerosOf(S(ADD(u.a.map(t => removeFactor(t, key(ef[0]))))), depth + 1);
        let tg = null; try { tg = together(u); } catch (e) { tg = null; }
        if (tg && (tg.df.length || tg.nf.length > 1)) {
          const nn = S(MUL(tg.nf.length ? tg.nf : [ONE]));
          if (key(nn) !== key(u) || tg.nf.length > 1) {
            const rs = tg.nf.map(f => zerosOf(f, depth + 1));
            return { pts: uniqPts(rs.flatMap(r => r.pts)), num: rs.some(r => r.num) };
          }
        }
        // замена: один «блок» A(x) = ln x, eˣ, ∛x …  → многочлен от A
        const at = atoms(u, []);
        if (at.length === 1) {
          const A = at[0], w = S(replaceKey(u, key(A), ZC));
          if (!hasX(w)) {
            const pc = polyCoeffs(S(replaceKey(w, 'Z', X)));
            if (pc) {
              const rs = polyRoots(pc), out = [];
              for (const r of rs) {
                let x = null;
                if (A.t === 'fn' && A.f === 'ln' && A.u.t === 'var') x = S(FN('exp', r.node || N(0)));
                else if (A.t === 'fn' && A.f === 'exp' && A.u.t === 'var') { if (r.v > 0) x = S(FN('ln', r.node)); else continue; }
                else if (A.t === 'pow' && A.b.t === 'var' && isNum(A.e)) {
                  const inv = ndiv(ONE, A.e);
                  if (r.v < 0 && A.e.q % 2n === 0n) continue;
                  x = S(POW(r.node, inv));
                }
                if (x && r.node) out.push(mkPt(x));
                else return numZeros(u);
              }
              return { pts: uniqPts(out), num: false };
            }
          }
        }
        return numZeros(u);
      }
    }
    return numZeros(u);
  }
  // ----- условия области определения -----
  function condsOf(n, out) {
    out = out || [];
    const push = (u, rel) => { u = S(u); if (!hasX(u)) return; const k = key(u) + rel; if (!out.some(c => c.k === k)) out.push({ u, rel, k }); };
    switch (n.t) {
      case 'add': case 'mul': n.a.forEach(c => condsOf(c, out)); break;
      case 'fn':
        condsOf(n.u, out);
        if (n.f === 'ln') push(n.u, 'gt');
        else if (n.f === 'arcsin' || n.f === 'arccos') push(n.u, 'le1');
        else if (n.f === 'tan') push(FN('cos', n.u), 'ne');
        else if (n.f === 'cot') push(FN('sin', n.u), 'ne');
        break;
      case 'pow': {
        condsOf(n.b, out); condsOf(n.e, out);
        if (hasX(n.e)) { push(n.b, 'gt'); break; }
        const e = S(n.e);
        if (!isNum(e)) break;
        const neg = rc(e, ZERO) < 0;
        if (e.q % 2n === 0n) push(n.b, neg ? 'gt' : 'ge');
        else if (neg) push(n.b, 'ne');
        break;
      }
    }
    return out;
  }
  const condH = c => {
    const u = R(c.u);
    if (c.rel === 'le1') return '−1 ≤ ' + u + ' ≤ 1';
    return u + ' ' + ({ ne: '≠', gt: '&gt;', ge: '≥' })[c.rel] + ' 0';
  };
  function sgnAt(u, p) {                       // знак u в точке p (−1/0/1, NaN — не определено)
    if (p.node) {
      try {
        const w = S(subs(u, p.node));
        if (isNum(w)) return w.p === 0n ? 0 : w.p > 0n ? 1 : -1;
        const v = evalNode(w, 0); if (isFinite(v)) return Math.abs(v) < 1e-12 ? 0 : Math.sign(v);
      } catch (e) {}
    }
    const v = evalNode(u, p.v);
    return !isFinite(v) ? NaN : Math.abs(v) < 1e-11 * Math.max(1, Math.abs(p.v)) ? 0 : Math.sign(v);
  }
  function condOk(c, p) {
    if (c.rel === 'le1') { const a = sgnAt(ADD([c.u, MONE]), p), b = sgnAt(ADD([c.u, ONE]), p); return a <= 0 && b >= 0; }
    const s = sgnAt(c.u, p);
    if (isNaN(s)) return false;
    return c.rel === 'ne' ? s !== 0 : c.rel === 'gt' ? s > 0 : s >= 0;
  }
  const condOkNum = (c, x) => {
    const v = evalNode(c.u, x);
    if (!isFinite(v)) return false;
    return c.rel === 'le1' ? Math.abs(v) <= 1 : c.rel === 'ne' ? v !== 0 : c.rel === 'gt' ? v > 0 : v >= 0;
  };
  function condPts(c) {                        // граничные точки условия
    if (c.rel === 'le1') { const a = zerosOf(ADD([c.u, MONE])), b = zerosOf(ADD([c.u, ONE])); return { pts: uniqPts(a.pts.concat(b.pts)), num: a.num || b.num }; }
    return zerosOf(c.u);
  }
  // точки разбиения → интервалы; test(x) / testP(p) — принадлежность
  function chart(pts, testX, testP) {
    const segs = [];
    const P = pts;
    for (let i = 0; i <= P.length; i++) {
      const a = i ? P[i - 1].v : -Infinity, b = i < P.length ? P[i].v : Infinity;
      const m = !isFinite(a) && !isFinite(b) ? 0.5 : !isFinite(a) ? b - 1 - Math.abs(b) * 0.1 : !isFinite(b) ? a + 1 + Math.abs(a) * 0.1 : (a + b) / 2;
      segs.push({ a, b, m, ok: testX(m) });
    }
    const pin = P.map(p => testP(p));
    return { P, segs, pin };
  }
  function domain(f) {
    const conds = condsOf(S(f));
    const lines = [], allPts = []; let num = false;
    conds.forEach(c => {
      const z = condPts(c); num = num || z.num;
      allPts.push(...z.pts);
      lines.push({ c, z });
    });
    const P = uniqPts(allPts);
    const fin = x => isFinite(evalNode(f, x));
    const ch = chart(P, x => conds.every(c => condOkNum(c, x)) && fin(x), p => conds.every(c => condOk(c, p)) && (fin(p.v) || !!p.node));
    const many = conds.some(c => trigOsc(c.u)) && !(ch.segs.every(s => s.ok) && ch.pin.every(Boolean)) && P.length > 2; if (many) [ch.segs[0], ch.segs[ch.segs.length - 1]].forEach(s => { s.osc = true; });
    return { conds, lines, P, segs: ch.segs, pin: ch.pin, num, many };
  }
  const inD = (D, x) => {
    for (let i = 0; i < D.P.length; i++) if (Math.abs(D.P[i].v - x) < 1e-9 * Math.max(1, Math.abs(x))) return D.pin[i];
    const s = D.segs.find(s => x > s.a && x < s.b); return !!(s && s.ok);
  };
  function setH(segs, P, pin) {                // объединение интервалов в виде строки
    const pieces = []; let cur = null;
    const bH = v => v === -Infinity ? '−∞' : v === Infinity ? '+∞' : null;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (s.ok) {
        if (!cur) cur = { l: i === 0 ? '(−∞' : (pin[i - 1] ? '[' : '(') + ptHn(P[i - 1]) };
        const closes = i === segs.length - 1 || !pin[i];
        if (closes) { pieces.push(cur.l + '; ' + (i === segs.length - 1 ? '+∞)' : ptHn(P[i]) + ')')); cur = null; }
      } else {
        if (cur) { pieces.push(cur.l + '; ' + ptHn(P[i - 1]) + ']'); cur = null; }
        if (i < P.length && pin[i] && !(i + 1 < segs.length && segs[i + 1].ok)) pieces.push('{' + ptHn(P[i]) + '}');
      }
    }
    const s0 = segs[0], s1 = segs[segs.length - 1];
    if (s1.osc) { if (s1.ok) pieces.pop(); pieces.push('…'); } if (s0.osc) { if (s0.ok) pieces.shift(); pieces.unshift('…'); }
    return pieces.length ? pieces.join(' ∪ ') : '∅';
  }
  // ----- предел в точке с одной стороны и на бесконечности -----
  function numLimit(F, hs) {
    const vs = hs.map(F);
    if (vs.some(v => isNaN(v))) return null;
    const last = vs[vs.length - 1];
    if (!isFinite(last)) return { inf: Math.sign(last) };
    const d1 = Math.abs(vs[vs.length - 1] - vs[vs.length - 2]), d0 = Math.abs(vs[vs.length - 2] - vs[vs.length - 3]);
    if (d1 < 1e-4 * Math.max(1, Math.abs(last)) && d1 <= d0 + 1e-15) {
      const r = Math.abs(last) < 1e-4 ? ZERO : recog(last);
      return r ? { val: r } : { valN: last };
    }
    const a = vs.map(Math.abs);
    if (a[a.length - 1] > a[a.length - 2] && a[a.length - 2] > a[a.length - 3]) return { inf: Math.sign(last) };
    return null;
  }
  function sideLimit(f, p, side) {             // x → p ± 0
    try {
      if (!p.node) throw 0;
      srFrac = false; dcache.clear();
      const g = S(toExp(S(subs(f, ADD([p.node, MUL([N(side), X])])))));
      const s = serLead(g, 12), t0 = s.terms[0], cv = evalNode(t0.c, 0);
      if (!isFinite(cv)) throw 0;
      if (rc(t0.e, ZERO) < 0) return { inf: Math.sign(cv) };
      return { val: rc(t0.e, ZERO) > 0 ? ZERO : S(t0.c) };
    } catch (e) {}
    const ex = LIM.exSide(f, p, side); if (ex) return ex;
    return numLimit(h => evalNode(f, p.v + side * h), [1e-3, 1e-4, 1e-5, 1e-6, 1e-7, 1e-8]);
  }
  function infSeries(f, sg) {                  // ряд по t = 1/|x| (t → 0⁺), члены до t⁰ включительно
    srFrac = false; dcache.clear();
    const g = S(toExp(S(subs(f, sg > 0 ? POW(X, MONE) : MUL([MONE, POW(X, MONE)])))));
    for (let K = 1; K <= 7; K += 2) {
      let s; try { s = ser(g, N(K)); } catch (e) { if (e.message === 'мало точности') continue; throw e; }
      const t = s.terms.filter(q => rc(q.e, ONE) < 0);
      if (s.O === null || rc(s.O, ONE) >= 0) return t;
      if (t.length && rc(t[0].e, ZERO) < -0) { /* главный член уже есть */ }
    }
    throw new Error('мало точности');
  }
  // ln(… + e^h + …), h → +∞:  ln u = h + ln(u·e^(−h))
  function lnExpInf(n, sg) {
    if (!n || !hasX(n)) return n;
    if (n.t === 'add' || n.t === 'mul') return S({ t: n.t, a: n.a.map(c => lnExpInf(c, sg)) });
    if (n.t === 'pow') return S(POW(lnExpInf(n.b, sg), lnExpInf(n.e, sg)));
    if (n.t !== 'fn') return n;
    const u = lnExpInf(n.u, sg);
    if (n.f === 'ln' && u.t === 'add') {
      let best = null, bk = 0;
      u.a.forEach(t => {
        const e = t.t === 'fn' && t.f === 'exp' ? t : t.t === 'mul' ? t.a.find(q => q.t === 'fn' && q.f === 'exp') : null;
        const l = e && linear(e.u); if (!l) return;
        const kk = nval(l.a) * sg; if (kk > bk) { bk = kk; best = e.u; }
      });
      if (best) { const v = S(expandAll(MUL([u, FN('exp', MUL([MONE, best]))]))); return S(ADD([best, FN('ln', v)])); }
    }
    return S(FN(n.f, u));
  }
  function atInf(f, sg) {                      // {lim, k, b, num}
    try { f = lnExpInf(f, sg); } catch (e) {}
    const X10 = [1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8].map(v => v * sg);
    try {
      const ts = infSeries(f, sg);
      if (ts.some(t => !isFinite(evalNode(t.c, 0)))) throw 0;
      const L = !ts.length ? { val: ZERO } : rc(ts[0].e, ZERO) < 0 ? { inf: Math.sign(evalNode(ts[0].c, 0)) } : rc(ts[0].e, ZERO) === 0 ? { val: S(ts[0].c) } : { val: ZERO };
      const bad = ts.some(t => rc(t.e, ZERO) < 0 && !isVal(t.e, -1));
      const t1 = ts.find(t => isVal(t.e, -1)), t0 = ts.find(t => isVal(t.e, 0));
      if (bad) return { lim: L, k: ts.some(t => rc(t.e, MONE) < 0) ? { inf: 1 } : { val: ZERO }, b: { inf: 1 } };
      const k = t1 ? S(MUL([t1.c, N(sg)])) : ZERO;
      return { lim: L, k: { val: k }, b: { val: t0 ? S(t0.c) : ZERO } };
    } catch (e) {}
    const ex = LIM.exInf(f, sg); if (ex) return ex;
    const lim = numLimit(x => evalNode(f, x), X10);
    const kL = numLimit(x => evalNode(f, x) / x, X10);
    let b = null;
    if (kL && kL.val) { const kv = evalNode(kL.val, 0); b = numLimit(x => evalNode(f, x) - kv * x, X10); }
    return { lim, k: kL, b, num: true };
  }
  const limH = L => !L ? '?' : L.dne ? 'не существует' : L.inf !== undefined ? (L.inf > 0 ? '+∞' : '−∞') : L.val ? R(L.val) : '≈ ' + fmtN(L.valN, 4);
  // ----- знаки выражения на D -----
  const trigOsc = n => n.t === 'fn' ? (/^(sin|cos|tan|cot)$/.test(n.f) && hasX(n.u) && [1, -1].some(s => Math.abs(evalNode(n.u, s * 1e5) - evalNode(n.u, s * 1e4)) > 1)) || trigOsc(n.u) : n.a ? n.a.some(trigOsc) : n.t === 'pow' ? trigOsc(n.b) || trigOsc(n.e) : false;   // колеблется до бесконечности
  function magN(n, x) {                        // размер слагаемых: |u| намного меньше ⇒ это ноль, а не число
    if (n.t === 'add') return n.a.reduce((q, c) => q + magN(c, x), 0);
    if (n.t === 'mul') return n.a.reduce((q, c) => q * magN(c, x), 1);
    if (n.t === 'pow' && !hasX(n.e)) { const e = evalNode(n.e, 0); return e > 0 ? Math.pow(magN(n.b, x), e) : Math.abs(evalNode(n, x)); }
    return Math.abs(evalNode(n, x));
  }
  const sgAt = (u, x, full) => { const v = evalNode(u, x); return !isFinite(v) ? NaN : (full || Math.abs(v) < 1e-7 * Math.max(1, x * x)) && Math.abs(v) <= 1e-14 * magN(u, x) ? 0 : Math.sign(v); };
  const OUTT = [1e-4, 1e-3, 3e-3, 1e-2], OUTN = OUTT.slice(); for (let k = 1; k <= 64; k++) OUTT.push(k * 0.31); for (let t = 26; t < 1.2e4; t *= 1.31) OUTT.push(t); for (let t = 0.03; t < 1.2e4; t *= 1.33) OUTN.push(t);
  function segSigns(u, a, b, K, OUT, full) {         // знаки в точках интервала: [x, знак]
    let xs = [];
    if (!isFinite(a) && !isFinite(b)) xs = OUT.map(t => -t).reverse().concat([0], OUT);
    else if (!isFinite(b)) { const s = Math.max(1, Math.abs(a)); xs = OUT.map((t, i) => a + t * (i < 4 ? s : 1)); }
    else if (!isFinite(a)) { const s = Math.max(1, Math.abs(b)); xs = OUT.map((t, i) => b - t * (i < 4 ? s : 1)).reverse(); }
    else { xs.push(a + (b - a) * 0.01); for (let i = 1; i <= K; i++) xs.push(a + (b - a) * i / (K + 1)); xs.push(b - (b - a) * 0.01); }
    return xs.map(x => [x, sgAt(u, x, full)]).filter(q => !isNaN(q[1]));
  }
  function signChart(u, D, extra, pass) {
    pass = pass || 0; const z = zerosOf(u), und = [], more = [], trg = trigOsc(u), hasAbs = key(u).indexOf('abs') >= 0, full = hasAbs || !hasX(u) || [0.37, 1.3, 2.7, -1.7, 11.3].some(x => sgAt(u, x, true) === 0); if (pass) z.pts = uniqPts(z.pts.concat(extra));
    condsOf(u).forEach(c => { const q = condPts(c); und.push(...q.pts); });
    const inside = p => inD(D, p.v);
    const zp = z.pts.filter(p => inside(p) && Math.abs(evalNode(u, p.v)) < 1e-7 * Math.max(1, Math.abs(p.v)));
    const up = und.filter(p => inside(p) && !isFinite(evalNode(u, p.v)) || (inside(p) && condsOf(u).some(c => !condOk(c, p))));
    const P = uniqPts(D.P.concat(zp, up, extra || []));
    const segs = [];
    for (let i = 0; i <= P.length; i++) {
      const a = i ? P[i - 1].v : -Infinity, b = i < P.length ? P[i].v : Infinity;
      const m = !isFinite(a) && !isFinite(b) ? 0.5 : !isFinite(a) ? b - 1 - Math.abs(b) * 0.1 : !isFinite(b) ? a + 1 + Math.abs(a) * 0.1 : (a + b) / 2;
      const sg = { a, b, m, ok: inD(D, m), s: 0, sl: 0, sr: 0 }; segs.push(sg); if (!sg.ok) continue;
      const w = segSigns(u, a, b, Math.max(4, Math.min(24, Math.floor(900 / (P.length + 1)))), trg ? OUTT : OUTN, full), nz = w.filter(q => q[1]); let ch = 0; for (let k = 1; k < nz.length; k++) if (nz[k][1] !== nz[k - 1][1]) ch++;
      const inf = !isFinite(a) || !isFinite(b); if (nz.length) { sg.sl = nz[0][1]; sg.sr = nz[nz.length - 1][1]; }
      if (inf && D.many) { sg.osc = true; continue; } if (!nz.length) { sg.zero = w.length > 0; continue; }
      const runs = hasAbs && w.some((q, k) => k > 3 && [0, 1, 2, 3].every(j => !w[k - j][1])), part = trg && inf && runs && pass < 2 && !zp.some(p => Math.abs(p.v) > 12);        // |sin x| + sin x: нули целыми кусками
      const edge = v => inf && trg && (!isFinite(v) && v < 0 ? zp.some(p => p.v < -12) : zp.some(p => p.v > 12));
      if (!part && (ch > 8 || (ch && pass > 1) || (trg && inf && (ch > 1 || runs || (!isFinite(a) && edge(-Infinity)) || (!isFinite(b) && edge(Infinity)))))) { sg.osc = true; continue; }     // корней бесконечно много
      if (pass < 2) {
        const was = more.length, add = (l, r, t) => { for (let j = 0; j < 70; j++) { const c = (l + r) / 2; if (t(c)) r = c; else l = c; } const v = (l + r) / 2, q = recog(v); more.push(q && Math.abs(evalNode(q, 0) - v) < 1e-9 * Math.max(1, Math.abs(v)) ? mkPt(q) : { node: null, v }); };
        for (let k = 1; k < nz.length; k++) if (nz[k][1] !== nz[k - 1][1] && (!part || Math.abs(nz[k][0]) <= 30)) { const s0 = nz[k - 1][1], l = nz[k - 1][0], r = nz[k][0]; add(l, r, c => sgAt(u, c, full) !== s0); const v = more[more.length - 1].v; if (!(Math.abs(evalNode(u, v)) < 1e-6 * Math.max(1, Math.abs(evalNode(u, l)), Math.abs(evalNode(u, r))))) more.pop(); }   // пропущенный корень (не полюс)
        if (hasAbs) for (let k = 1; k < w.length; k++) if (!w[k][1] !== !w[k - 1][1]) { const z0 = !w[k - 1][1], run = z0 ? w.slice(Math.max(0, k - 4), k) : w.slice(k, k + 4); if (run.length > 3 && run.every(q => !q[1]) && (!part || Math.abs(w[k][0]) <= 30)) add(w[k - 1][0], w[k][0], c => !sgAt(u, c, full) !== z0); }                         // где кончается кусок u = 0
        if (part && more.length === was) { sg.osc = true; continue; }
      }
      sg.s = sg.sl; const g = nz.filter(q => q[1] === sg.s); sg.m = g[g.length >> 1][0];
    }
    if (more.length) return signChart(u, D, (extra || []).concat(more), (pass || 0) + 1);
    const kind = P.map(p => !inD(D, p.v) ? 'out' : zp.some(q => Math.abs(q.v - p.v) < 1e-9 * Math.max(1, Math.abs(p.v))) ? 'zero' : up.some(q => Math.abs(q.v - p.v) < 1e-9 * Math.max(1, Math.abs(p.v))) ? 'und' : 'in');
    return { P, segs, kind, num: z.num, zp, up };
  }
  function signLine(ch, sym) {                 // «− (−1) + (3) −» в виде строки со стрелками
    const cell = s => !s.ok ? '<span class="sl-x">∅</span>' : s.osc || s.zero ? '<span class="sl-x">' + (s.osc ? '…' : '= 0') + '</span>' :
      '<span class="sl-s ' + (s.s > 0 ? 'pl' : 'ng') + '">' + (s.s > 0 ? '+' : '−') + (sym ? '<br>' + (s.s > 0 ? sym[0] : sym[1]) : '') + '</span>';
    let h = '<span class="sl">';
    ch.segs.forEach((s, i) => {
      h += cell(s);
      if (i < ch.P.length) h += '<span class="sl-p' + (ch.kind[i] === 'out' || ch.kind[i] === 'und' ? ' ex' : '') + '">' + ptHn(ch.P[i]) + '</span>';
    });
    return h + '</span>';
  }
  const ivH = s => '(' + (s.a === -Infinity ? '−∞' : fmtShort(s.a)) + '; ' + (s.b === Infinity ? '+∞' : fmtShort(s.b)) + ')';
  let PTMAP = [];
  function fmtShort(v) { const p = PTMAP.find(q => Math.abs(q.v - v) < 1e-9 * Math.max(1, Math.abs(v))); return p ? ptHn(p) : fmtN(v, 3); }
  // ----- красивая дробь из together -----
  function factorsH(list, cs) {                // → { coef, h } (h — без числового множителя); cs — перед ним будет число
    const g = [];
    list.forEach(f => { f = S(f); if (isVal(f, 1)) return; const k = key(f), o = g.find(q => q.k === k); if (o) o.m++; else g.push({ k, f, m: 1 }); });
    let coef = ONE; const rest = [];
    g.forEach(q => { if (isNum(q.f)) { for (let i = 0; i < q.m; i++) coef = nmul(coef, q.f); } else rest.push(q); });
    const rank = q => q.f.t === 'fn' && q.f.f === 'exp' ? 3 : q.f.t === 'fn' ? 2 : q.f.t === 'add' ? 1 : 0;
    rest.sort((a, b) => rank(a) - rank(b));
    const parts = rest.map(q => {
      const b = q.f, h = R(b);
      const wrap = b.t === 'add' || (q.m > 1 && (b.t === 'mul' || (b.t === 'pow' && !(isNum(b.e) && b.e.q > 1n)) || (b.t === 'fn' && b.f === 'exp')));
      return (wrap && (rest.length > 1 || q.m > 1 || cs) ? par(h) : h) + (q.m > 1 ? '<sup>' + q.m + '</sup>' : '');
    });
    return { coef, h: parts.join('') };
  }
  function factorPoly(f, noRoots) {            // многочлен → [число, (x − a), …, остаток]
    const c = polyCoeffs(f);
    if (!c || deg(c) < 1) return [f];
    let L = 1n, G = 0n; c.forEach(v => { L = L * v.q / (gcd(L, v.q) || 1n); });
    c.forEach(v => { G = gcd(G, v.p * (L / v.q)); });
    let cont = N(G, L);
    const nNeg = c.filter(v => rc(v, ZERO) < 0).length, nPos = c.filter(v => rc(v, ZERO) > 0).length;
    if (rc(c[deg(c)], ZERO) < 0 && nNeg > nPos) cont = nneg(cont);
    let q = c.map(v => ndiv(v, cont));
    const out = [cont];
    if (deg(q) >= 2 && !noRoots) {
      for (const r of rationalRoots(q)) {
        while (deg(q) >= 1 && isVal(polyEval(q, r), 0)) {
          const lin = [nneg(N(r.p)), N(r.q)];                       // r.q·x − r.p
          q = polyDiv(q, lin).q; out.push(polyNode(lin));
        }
      }
    }
    out.push(polyNode(q));
    return out;
  }
  function niceFrac(n, noFactor) {
    let tg; try { tg = together(n); } catch (e) { return { h: R(n), node: n }; }
    let nf = tg.nf.slice(), df = tg.df.slice();
    nf = nf.flatMap(q => factorPoly(q, noFactor)); df = df.flatMap(q => factorPoly(q, noFactor));
    for (let i = nf.length - 1; i >= 0; i--) { const j = df.findIndex(g => !isNum(S(g)) && key(S(g)) === key(S(nf[i]))); if (j >= 0) { nf.splice(i, 1); df.splice(j, 1); } }
    let a = factorsH(nf), b = factorsH(df);
    const C = ndiv(a.coef, b.coef), neg = rc(C, ZERO) < 0, Cp = neg ? -C.p : C.p;
    if (Cp !== 1n) a = factorsH(nf, true);
    if (C.q !== 1n) b = factorsH(df, true);
    const top = (Cp === 1n ? '' : String(Cp)) + a.h || '1', bot = (C.q === 1n ? '' : String(C.q)) + b.h;
    const h = (neg ? '−' : '') + (bot ? frac(top, bot) : top);
    const node = S(MUL([N(C.p, C.q), S(MUL(nf.filter(f => !isNum(S(f))).concat([ONE]))), POW(S(MUL(df.filter(f => !isNum(S(f))).concat([ONE]))), MONE)]));
    return { h, node, nf, df };
  }
  function normRoots(n) {                      // (xᵃ)^(1/q), q нечётное → x^(a/q)
    switch (n.t) {
      case 'add': return ADD(n.a.map(normRoots));
      case 'mul': return MUL(n.a.map(normRoots));
      case 'fn': return FN(n.f, normRoots(n.u));
      case 'pow': {
        const b = normRoots(n.b), e = n.e;
        if (b.t === 'pow' && isNum(b.e) && isNum(e)) { const pe = nmul(b.e, e); if (pe.q % 2n === 1n && b.e.q % 2n === 1n) return POW(b.b, pe); }
        return POW(b, normRoots(e));
      }
      default: return n;
    }
  }
  function recogPi(v) {
    for (let k = -24; k <= 24; k++) {
      if (!k) continue;
      const a = v - k / 12 * Math.PI;
      for (let q = 1; q <= 6; q++) { const p = Math.round(a * q); if (Math.abs(a - p / q) < 1e-10 * Math.max(1, Math.abs(v))) return S(ADD([N(p, q), MUL([N(k, 12), CPI])])); }
    }
    return null;
  }
  function fixOdd(n) {                         // ∛(−2) → −∛2
    switch (n.t) {
      case 'add': return ADD(n.a.map(fixOdd));
      case 'mul': return MUL(n.a.map(fixOdd));
      case 'pow': if (isNum(n.b) && n.b.p < 0n && isNum(n.e) && n.e.q % 2n === 1n) return n.e.p % 2n === 0n ? POW(nneg(n.b), n.e) : MUL([MONE, POW(nneg(n.b), n.e)]); return POW(fixOdd(n.b), n.e);
      case 'fn': return FN(n.f, fixOdd(n.u));
      default: return n;
    }
  }
  const valAt = (f, p) => {
    const v0 = evalNode(f, p.v); if (v0 !== 0 && Math.abs(v0) < 1e-13 && Math.abs(p.v) > 1e-9 && trigOsc(f) && Math.abs(v0) < 1e-12 * Math.max(Math.abs(evalNode(f, p.v + 0.37)) || 0, Math.abs(evalNode(f, p.v - 0.37)) || 0)) return { node: ZERO, v: 0 };          // sin(πk) — погрешность, а не число
    if (p.node) { try { let w = S(subs(f, p.node)); const v = evalNode(w, 0), r = recog(v); if (r && isNum(r)) return { node: r, v }; w = S(fixOdd(w));
      if (/arc/.test(key(w))) { const rp = recogPi(v); if (rp) return { node: rp, v }; }
      if (size(w) < 40 && isFinite(v)) return { node: w, v }; } catch (e) {} }
    return { node: null, v: evalNode(f, p.v) };
  };
  const valH = q => q.node && size(q.node) <= 25 && !nestedRoot(q.node) ? R(q.node) : '≈ ' + fmtN(q.v, 3);

  function subsH(f, p) {                       // f(x) с подставленным числом — без упрощения
    const pn = p.node ? S(p.node) : null;
    const v = pn ? R(pn) : fmtN(p.v, 3);
    const wrap = !pn || !(isNum(pn) && pn.p >= 0n && pn.q === 1n) || pn.t === 'const';
    const vv = wrap && !(pn && (pn.t === 'const' || (isNum(pn) && pn.p >= 0n && pn.q === 1n))) ? par(v) : v;
    return R(f).replace(/(\d)?((?:<span class="sp"><\/span>|<[^\/>][^>]*>)*)<i>x<\/i>/g, (m, d, t) => (d ? d + DOT : '') + t + vv);
  }
  function niceTest(a, b) {                    // «удобное» число внутри (a; b)
    if (!isFinite(a) && !isFinite(b)) return 1;
    if (!isFinite(a)) return Math.floor(b) - 1;
    if (!isFinite(b)) return Math.ceil(a) + 1;
    const lo = Math.floor(a) + 1, hi = Math.ceil(b) - 1;
    if (lo <= hi) { const m = (a + b) / 2; let best = lo; for (let k = lo; k <= hi; k++) if (Math.abs(k - m) < Math.abs(best - m)) best = k; return best; }
    for (const d of [2, 4, 10, 100, 1e3, 1e4, 1e5, 1e6]) { const k = Math.floor(a * d) + 1; if (k / d < b) return k / d; }
    return (a + b) / 2;
  }
  /* ---- подробное решение уравнений ---- */
  const subI = (b, i) => b + '<sub>' + i + '</sub>';
  function quadLines(a, b, c, v, out) {        // a·v² + b·v + c = 0 → строки, корни [{node, v}]
    if (isVal(b, 0)) {                            // неполное: a·v² + c = 0
      const r = ndiv(nneg(c), a);
      out.push(v + '<sup>2</sup> = ' + R(r));
      if (rc(r, ZERO) < 0) { out.push('квадрат не может быть отрицательным ⇒ корней нет'); return []; }
      if (rc(r, ZERO) === 0) { out.push(v + ' = 0'); return [mkPt(ZERO)]; }
      const q = S(POW(r, HALF)); out.push(v + ' = ±' + R(q) + (isNum(q) ? '' : ' ≈ ±' + fmtN(evalNode(q, 0), 3)));
      return [mkPt(S(MUL([MONE, q]))), mkPt(q)];
    }
    const Dn = nsub(nmul(b, b), nmul(N(4), nmul(a, c)));
    out.push(I('D') + ' = ' + I('b') + '<sup>2</sup> − 4' + I('ac') + ' = ' + wv(b) + '<sup>2</sup> − 4' + DOT + wv(a) + DOT + wv(c) + ' = ' + R(Dn));
    if (rc(Dn, ZERO) < 0) { out.push(I('D') + ' &lt; 0 ⇒ действительных корней нет'); return []; }
    const r0 = ndiv(nneg(b), nmul(N(2), a));
    if (rc(Dn, ZERO) === 0) { out.push(I('D') + ' = 0 ⇒ ' + v + ' = ' + frac('−' + I('b'), '2' + I('a')) + ' = ' + R(r0)); return [mkPt(r0)]; }
    const sqD = S(POW(Dn, HALF)), den = nmul(N(2), a);
    const rs = quadRoots(a, b, c);
    let nb = isVal(b, 0) ? '' : R(nneg(b)) + ' ', one = rc(den, ZERO) > 0 && isVal(den, 1);
    let sqH = R(sqD), dH = R(den);
    { // сокращаем (−b ± k√m)/(2a) на общий делитель
      const kk = sqD.t === 'mul' && isInt(sqD.a[0]) ? sqD.a[0].p : sqD.t === 'pow' ? 1n : isInt(sqD) ? sqD.p : 0n;
      const mb = nneg(b);
      if (kk && isInt(mb) && isInt(den)) {
        const g0 = gcd(gcd(mb.p, kk), den.p);
        if (g0 > 1n) {
          const rest = sqD.t === 'mul' ? S(MUL(sqD.a.slice(1))) : sqD.t === 'pow' ? sqD : ONE;
          const k2 = kk / g0, sq2 = isInt(sqD) ? N(kk / g0) : S(MUL([N(k2), rest]));
          out.push(subI(v, '1,2') + ' = ' + frac('−' + I('b') + ' ± √' + I('D'), '2' + I('a')) + ' = ' + frac(nb + '± ' + R(sqD), R(den)) + ' = <span class="hint">(сокращаем на ' + g0 + ')</span>');
          nb = isVal(b, 0) ? '' : R(N(mb.p / g0)) + ' '; sqH = R(sq2); dH = R(N(den.p / g0)); one = den.p / g0 === 1n;
        }
      }
    }
    out.push(subI(v, '1,2') + ' = ' + (one ? nb + '± ' + sqH : frac(nb + '± ' + sqH, dH)));
    rs.forEach((r, i) => {
      const h = one ? nb + (i ? '+ ' : '− ') + sqH : frac(nb + (i ? '+ ' : '− ') + sqH, dH);
      r.hp = simpleNode(r.node) && size(r.node) <= 8 ? R(r.node) : h;
      r.hp = h;
      const st = x => x.replace(/<[^>]+>/g, '').replace(/\s/g, '');
      out.push(subI(v, i + 1) + ' = ' + h + (st(R(r.node)) !== st(h) && size(r.node) <= 5 ? ' = ' + R(r.node) : '') + ' ≈ ' + fmtN(r.v, 3));
    });
    return rs;
  }
  function polyLines(c, out) {                 // P(x) = 0 подробно → корни
    c = c.slice(); while (c.length > 1 && isVal(c[c.length - 1], 0)) c.pop();
    const d = deg(c), P = polyNode(c), Xh = I('x');
    if (d < 1) { out.push(isVal(c[0], 0) ? 'верно при всех ' + Xh : R(P) + ' ≠ 0 — решений нет'); return []; }
    if (d === 1) { const r = ndiv(nneg(c[0]), c[1]); out.push(P.t === 'var' ? Xh + ' = 0' : R(P) + ' = 0 ⇒ ' + Xh + ' = ' + R(r)); return [mkPt(r)]; }
    const fac = factorPoly(P), lin = fac.filter(g => { const q = polyCoeffs(g); return q && deg(q) === 1; }), rest = fac.filter(g => { const q = polyCoeffs(g); return q && deg(q) >= 2; });
    if (lin.length) {
      const fh = factorsH(fac.filter(g => !isNum(S(g))), !isVal(fac[0], 1));
      out.push(R(P) + ' = ' + (isVal(fac[0], 1) ? '' : isVal(fac[0], -1) ? '−' : R(fac[0])) + fh.h + ' = 0');
      if (fac.filter(g => !isNum(S(g))).length > 1) out.push('произведение = 0, когда хотя бы один множитель = 0:');
      const roots = [];
      lin.forEach(g => { const q = polyCoeffs(g), r = ndiv(nneg(q[0]), q[1]); if (!roots.some(t => rc(t.node, r) === 0)) { out.push(g.t === 'var' ? Xh + ' = 0' : R(g) + ' = 0 ⇒ ' + Xh + ' = ' + R(r)); roots.push(mkPt(r)); } });
      rest.forEach(g => { out.push(R(g) + ' = 0:'); roots.push(...polyLines(polyCoeffs(g), out)); });
      return uniqPts(roots);
    }
    if (d === 2) { out.push(R(P) + ' = 0'); return quadLines(c[2], c[1], c[0], Xh, out); }
    if (d === 4 && isVal(c[1], 0) && isVal(c[3], 0)) {
      const t = I('t');
      out.push(R(P) + ' = 0 — биквадратное, замена ' + t + ' = ' + Xh + '<sup>2</sup> ≥ 0:');
      out.push(R(S(polyNode([c[0], c[2], c[4]]))).replace(/<i>x<\/i>/g, t) + ' = 0');
      const ts = quadLines(c[4], c[2], c[0], t, out), roots = [];
      ts.forEach((tp, i) => {
        const th = (tp.hp || R(tp.node)) + (isNum(tp.node) ? '' : ' ≈ ' + fmtN(tp.v, 3));
        if (tp.v < -1e-15) out.push(t + ' = ' + th + ' &lt; 0 — не подходит');
        else if (Math.abs(tp.v) < 1e-15) { out.push(Xh + '<sup>2</sup> = 0 ⇒ ' + Xh + ' = 0'); roots.push(mkPt(ZERO)); }
        else {
          const r = S(POW(tp.node, HALF));
          const th2 = tp.hp || R(tp.node);
          out.push(Xh + '<sup>2</sup> = ' + th2 + ' ⇒ ' + Xh + ' = ±' + (simpleNode(r) ? R(r) + (isNum(r) ? '' : ' ≈ ±' + fmtN(evalNode(r, 0), 3)) : '<span class="rad"><span class="rs">√</span><span class="rb">' + th2 + '</span></span> ≈ ±' + fmtN(Math.sqrt(tp.v), 3)));
          roots.push(mkPt(S(MUL([MONE, r]))), mkPt(r));
        }
      });
      return uniqPts(roots);
    }
    const bn = binom(c);
    if (bn) {
      const r = ndiv(nneg(c[0]), c[d]);
      out.push(R(P) + ' = 0 ⇒ ' + Xh + '<sup>' + d + '</sup> = ' + R(r) + (bn.length ? ' ⇒ ' + Xh + ' = ' + (bn.length > 1 ? '±' : '') + R(bn[bn.length - 1].node) + (isNum(bn[0].node) ? '' : ' ≈ ' + (bn.length > 1 ? '±' : '') + fmtN(bn[bn.length - 1].v, 3)) : ' &lt; 0 ⇒ корней нет'));
      return bn;
    }
    const rr = polyRoots(c);
    out.push(R(P) + ' = 0 — точно не решается, ищем корни численно: ' + (rr.length ? rr.map(p => Xh + ' ≈ ' + fmtN(p.v, 3)).join(', ') : 'корней нет'));
    return rr;
  }
  function factorLines(g, out, depth) {        // один множитель = 0
    depth = depth || 0; g = S(g);
    const Xh = I('x');
    if (!hasX(g) || depth > 4) return [];
    const c = polyCoeffs(g); if (c) return polyLines(c, out);
    if (g.t === 'pow' && isNum(g.e) && rc(g.e, ZERO) > 0) { out.push(R(g) + ' = 0 ⇔ ' + R(g.b) + ' = 0'); return factorLines(g.b, out, depth + 1); }
    if (g.t === 'pow' && isNum(g.e)) { out.push(R(g) + ' ≠ 0 (это дробь с единицей в числителе)'); return []; }
    if (g.t === 'fn' && g.f === 'exp') { out.push(R(g) + ' &gt; 0 — в ноль не обращается'); return []; }
    if (g.t === 'fn' && g.f === 'ln') { const u1 = S(ADD([g.u, MONE])); out.push(R(g) + ' = 0 ⇒ ' + R(g.u) + ' = 1'); return factorLines(u1, out, depth + 1); }
    if (g.t === 'mul') { const r = []; g.a.forEach(h => r.push(...factorLines(h, out, depth + 1))); return uniqPts(r); }
    const z = zerosOf(g), at = atoms(g, []);
    if (!z.num && at.length === 1 && at[0].t === 'fn' && at[0].f === 'ln' && at[0].u.t === 'var') {
      const w = S(replaceKey(g, key(at[0]), ZC)), pc = polyCoeffs(S(replaceKey(w, 'Z', X)));
      if (pc && deg(pc) === 1) { const r = ndiv(nneg(pc[0]), pc[1]); out.push(R(g) + ' = 0 ⇒ ln ' + Xh + ' = ' + R(r) + ' ⇒ ' + Xh + ' = ' + R(S(FN('exp', r)))); return z.pts; }
    }
    if (z.num && ZP) z.pts = uniqPts(z.pts.concat(ZP.filter(p => Math.abs(evalNode(g, p.v)) < 1e-7 * Math.max(1, Math.abs(evalNode(g, p.v * 1.1 + 0.1))))));
    if (z.all) { out.push(R(g) + ' = 0 на целом промежутке'); return z.pts; }
    out.push(R(g) + ' = 0 ⇒ ' + (z.pts.length ? z.pts.map(p => Xh + (p.node ? ' = ' + R(p.node) : ' ≈ ' + fmtN(p.v, 3))).join(', ') : 'решений нет') + (z.num ? ' (численно)' : ''));
    return z.pts;
  }
  let ZP = null;                               // корни с таблицы знаков: там список полнее
  function zeroLines(g, name, D, zp) {         // g = 0 подробно (дробь → числитель)
    ZP = zp; try { return zeroLines0(g, name, D); } finally { ZP = null; }
  }
  function zeroLines0(g, name, D) {
    const out = [];
    let tg = null; try { tg = together(S(g)); } catch (e) { tg = null; }
    const all = tg ? tg.nf.filter(h => hasX(S(h))) : [S(g)], hasDen = tg && tg.df.some(h => hasX(S(h)));
    const nfs = []; all.forEach(h => { if (!nfs.some(q => key(S(q)) === key(S(h)))) nfs.push(h); });
    if (hasDen) out.push(name + ' = 0 ⇔ числитель = 0 (знаменатель ≠ 0):');
    if (nfs.length > 1) { out.push(factorsH(all).h + ' = 0'); out.push('произведение = 0, когда хотя бы один множитель = 0:'); }
    else if (all.length > 1) out.push(factorsH(all).h + ' = 0 ⇔ ' + R(S(nfs[0])) + ' = 0');
    const roots = [];
    nfs.forEach(h => roots.push(...factorLines(h, out)));
    if (!nfs.length) out.push('числитель не зависит от ' + I('x') + ' ⇒ решений нет');
    uniqPts(roots).forEach(p => { if (D && !inD(D, p.v)) out.push(I('x') + ' = ' + ptHn(p) + ' ∉ ' + I('D') + ' — не подходит'); });
    return out;
  }
  function testLines(g, ch, name, D) {         // пробные точки в интервалах
    const out = [];
    ch.segs.forEach(sg => {
      if (!sg.ok || sg.osc) return;
      if (sg.zero) { out.push(ivH(sg) + ': ' + name + ' = 0'); return; }
      let t = niceTest(sg.a, sg.b); if (sgAt(g, t) !== sg.s) t = sg.m;
      const rt = recog(t), nd = t === 0 ? ZERO : rt && isNum(rt) && Math.abs(evalNode(rt, 0) - t) < 1e-12 ? rt : null, tp = { node: nd, v: t }, q0 = valAt(g, tp), q = q0.node && isVal(q0.node, 0) ? { node: null, v: evalNode(g, t) } : q0, dg = v => v && Math.abs(v) < 0.01 ? 1 - Math.floor(Math.log10(Math.abs(v))) : 3;
      const vh = q.node && simpleNode(q.node) ? R(q.node) + (isNum(q.node) ? '' : ' ≈ ' + fmtN(q.v, dg(q.v))) : '≈ ' + fmtN(q.v, dg(q.v));
      out.push(ivH(sg) + ': ' + name + '(' + (nd ? ptHn(tp) : fmtN(t, 6)) + ')' + (/^≈/.test(vh) ? ' ' : ' = ') + vh + (sg.s > 0 ? ' &gt; 0 ⇒ +' : ' &lt; 0 ⇒ −'));
    });
    return out;
  }
  // где корней бесконечно много, честно говорим, что расписана только часть
  function moreLines(ch, what) {
    const o = []; if (ch.segs.some(s => s.osc && (!isFinite(s.a) || !isFinite(s.b)))) o.push('<span class="hint">' + (what || 'таких точек') + ' бесконечно много, расписаны только те, что при |' + I('x') + '| ≤ 30</span>');
    ch.segs.forEach(s => { if (s.osc && isFinite(s.a) && isFinite(s.b)) o.push('<span class="hint">на ' + ivH(s) + ' корней слишком много, знаки там не расписаны</span>'); }); return o;
  }
  const isMore = ch => ch.segs.some(s => s.osc), allZero = ch => ch.segs.some(s => s.ok) && ch.segs.every(s => !s.ok || s.zero);
  function derivLines(g, name, out) {          // производная подробно: правило → подстановка → общий знаменатель → множители
    let ch = null; try { ch = chain(g); } catch (e) { ch = null; }
    const d = S(diff(g));
    let tg = null; try { tg = together(S(g)); } catch (e) { tg = null; }
    const quot = tg && tg.df.some(h => hasX(S(h))) && tg.nf.some(h => hasX(S(h)));
    if (ch && ch.length) {
      const use = quot && ch.length > 2 ? ch.slice(0, -1) : ch;
      out.push(name + ' = ' + use[0]); use.slice(1).forEach(h => out.push('= ' + h));
    } else out.push(name + ' = ' + R(d));
    const b = niceFrac(d);
    let prevH = out[out.length - 1].replace(/^(.*? )?= /, '');
    if (quot) {
      const u = S(MUL(tg.nf)), v = S(MUL(tg.df));
      let Nn = S(ADD([MUL([S(diff(u)), v]), MUL([MONE, u, S(diff(v))])]));
      try { const e = expandAll(Nn); if (size(e) < 120) Nn = e; } catch (e) {}
      const vH = factorsH(tg.df.concat(tg.df)).h;
      const h = frac(R(Nn), vH);
      if (h !== prevH) { out.push('<span class="hint">раскрываем скобки в числителе, приводим подобные:</span>'); out.push('= ' + h); prevH = h; }
      try {
        const c0 = content(Nn), fl = c0.m.concat(factorPoly(c0.rest)).flatMap(q => polyCoeffs(q) && deg(polyCoeffs(q)) >= 2 ? factorPoly(q) : [q]);
        const fh = factorsH(fl, true), cf = fh.coef, cneg = rc(cf, ZERO) < 0, ca = cneg ? nneg(cf) : cf;
        const top = (cneg ? '−' : '') + (isVal(ca, 1) ? '' : R(ca)) + fh.h;
        const h2 = frac(top || '1', vH);
        if (h2 !== prevH && top !== R(Nn) && fl.some(q => hasX(S(q)))) { out.push('<span class="hint">раскладываем числитель на множители:</span>'); out.push('= ' + h2); prevH = h2; }
      } catch (e) {}
    } else {
      const a = niceFrac(d, true);
      if (a.h !== prevH && a.h !== R(d)) { out.push('<span class="hint">' + (a.df.some(q => hasX(S(q))) ? 'приводим к общему знаменателю:' : 'выносим общие множители за скобки:') + '</span>'); out.push('= ' + a.h); prevH = a.h; }
    }
    if (b.h !== prevH) { out.push('<span class="hint">сокращаем одинаковые множители:</span>'); out.push('= ' + b.h); }
    return { d, nice: b };
  }
  function investigate(f0) {
    const f = S(normRoots(S(f0))), steps = [];
    if (!hasX(f)) throw new Error('Нужна функция от x');
    const Y = I('y'), Xh = I('x');
    // 1. ОДЗ
    const D = domain(f);
    PTMAP = D.P.slice();
    const dLines = [];
    D.lines.forEach(({ c, z }) => {
      dLines.push('<b>' + condH(c) + '</b>');
      if (c.u.t === 'var') return;
      const pc = polyCoeffs(c.u);
      if (c.rel === 'ne') {
        if (pc) { if (deg(pc) > 1) dLines.push('<span class="hint">решаем ' + R(c.u) + ' = 0:</span>'); polyLines(pc, dLines); }
        dLines.push(z.pts.length ? '⇒ ' + z.pts.map(p => Xh + ' ≠ ' + ptHn(p)).join(', ') : '⇒ верно при всех ' + Xh);
      } else {
        const one = chart(uniqPts(z.pts), x => condOkNum(c, x), p => condOk(c, p));
        if (pc && c.rel !== 'le1') {
          dLines.push('<span class="hint">метод интервалов: корни ' + R(c.u) + ' = 0</span>'); polyLines(pc, dLines);
          one.segs.forEach(sg => { const t = niceTest(sg.a, sg.b), v = evalNode(c.u, t); dLines.push(ivH(sg) + ': при ' + Xh + ' = ' + fmtN(t, 2) + ' ' + R(c.u) + ' = ' + fmtN(v, 3) + (v > 0 ? ' &gt; 0' : ' &lt; 0')); });
        }
        dLines.push('⇒ ' + Xh + ' ∈ ' + setH(one.segs, one.P, one.pin));
      }
    });
    const DH = setH(D.segs, D.P, D.pin), allR = DH === '(−∞; +∞)';
    dLines.push(I('D') + '(' + Y + ') = ' + (allR ? 'ℝ' : DH)); if (D.many) dLines.push('<span class="hint">таких точек бесконечно много, выписаны только те, что при |' + Xh + '| ≤ 30</span>');
    steps.push({ cap: '1. Область определения', h: dLines, note: D.conds.length ? 'выписываем ограничения: знаменатель ≠ 0, под корнем чётной степени ≥ 0, под логарифмом &gt; 0' : 'ограничений нет: нет знаменателей с x, корней чётной степени и логарифмов' });
    // 2. чётность
    const fm = S(subs(f, MUL([MONE, X])));
    const symD = D.P.every(p => D.P.some(q => Math.abs(q.v + p.v) < 1e-9 * Math.max(1, Math.abs(p.v)))) && [0.37, 1.3, 2.71, 5.2, 0.83].every(x => inD(D, x) === inD(D, -x));
    let parity = 'none';
    const pLines = [], fx = Y + '(' + Xh + ')', fmx = Y + '(−' + Xh + ')';
    pLines.push('чётная: ' + fmx + ' = ' + fx + ';  нечётная: ' + fmx + ' = −' + fx);
    pLines.push('сначала проверяем, что ' + I('D') + '(' + Y + ') симметрична: вместе с ' + Xh + ' содержит и −' + Xh);
    const fv1 = p => { const q = valAt(f, p); return q.node ? R(q.node) : fmtN(q.v, 3); };
    if (!symD) {
      let w = null;
      for (const p of D.P) { const m = -p.v; if (inD(D, m) && !inD(D, p.v)) { w = { a: p.node ? S(MUL([MONE, p.node])) : null, av: m, b: p }; break; } }
      if (!w) { const t = [1, 2, 3, 5, 10, 20, 0.5].map(v => [v, -v]).flat().find(v => inD(D, v) && !inD(D, -v)); if (t !== undefined) w = { a: recog(t), av: t, b: mkPt(recog(-t), -t) }; }
      if (w) pLines.push(Xh + ' = ' + (w.a ? R(w.a) : fmtN(w.av, 3)) + ' ∈ ' + I('D') + ', а ' + Xh + ' = ' + ptHn(w.b) + ' ∉ ' + I('D'));
      pLines.push('⇒ ' + I('D') + '(' + Y + ') не симметрична ⇒ функция ни чётная, ни нечётная (общего вида)');
    } else {
      const tx = [0.37, 1.3, 2.71, 0.83, 1.9].filter(x => inD(D, x)), fv = tx.map(x => evalNode(f, x)), gv = tx.map(x => evalNode(f, -x));
      const close = (a, b) => Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a));
      if (tx.length && tx.every((x, i) => close(gv[i], fv[i]))) parity = 'even';
      else if (tx.length && tx.every((x, i) => close(gv[i], -fv[i]))) parity = 'odd';
      pLines.push(I('D') + '(' + Y + ') ' + (allR ? '= ℝ — ' : '') + 'симметрична ✓');
      pLines.push('подставляем −' + Xh + ' вместо ' + Xh + ':');
      const raw = R(f).replace(/(\d)?<i>x<\/i>/g, (m, d) => (d ? d + DOT : '') + par('−' + Xh));
      pLines.push(fmx + ' = ' + raw);
      if (R(fm) !== raw) pLines.push('= ' + R(fm));
      if (parity === 'even') pLines.push('= ' + fx + ' ⇒ функция чётная, график симметричен относительно оси O' + Y);
      else if (parity === 'odd') pLines.push('= −(' + R(f) + ') = −' + fx + ' ⇒ функция нечётная, график симметричен относительно начала координат');
      else {
        pLines.push('это не ' + fx + ' и не −' + fx);
        const t = [1, 2, 3, 0.5].find(v => inD(D, v) && inD(D, -v));
        if (t !== undefined) {
          const p1 = mkPt(recog(t)), p2 = mkPt(recog(-t));
          pLines.push('например: ' + Y + '(' + ptHn(p1) + ') = ' + fv1(p1) + ',  ' + Y + '(' + ptHn(p2) + ') = ' + fv1(p2));
        }
        pLines.push('⇒ функция общего вида (ни чётная, ни нечётная)');
      }
    }
    steps.push({ cap: '2. Чётность', h: pLines, note: /sin|cos|tan|cot/.test(key(f)) ? null : 'функция не периодическая' });
    // 3. нули и знаки
    const zLines = [], special = [];
    zLines.push('<b>с осью O' + Y + '</b> (там ' + Xh + ' = 0):');
    if (inD(D, 0)) { const p0 = mkPt(ZERO), q = valAt(f, p0); zLines.push(Y + '(0) = ' + subsH(f, p0) + ' = ' + valH(q) + ' ⇒ точка (0; ' + (q.node ? R(q.node) : fmtN(q.v, 3)) + ')'); special.push({ x: 0, y: q.v, t: 'y0' }); }
    else zLines.push('0 ∉ ' + I('D') + ' ⇒ ось O' + Y + ' не пересекает');
    const sf = signChart(f, D);
    const zs = sf.zp;
    PTMAP = uniqPts(PTMAP.concat(zs));
    zLines.push('<b>с осью O' + Xh + '</b> (там ' + Y + ' = 0):');
    zLines.push(Y + ' = ' + R(f) + ' = 0');
    zLines.push(...zeroLines(f, Y, D, sf.zp));
    const zseg = sf.segs.filter(s => s.zero).map(ivH);
    if (zseg.length) zLines.push('⇒ ' + Y + ' = 0 при всех ' + Xh + ' ∈ ' + zseg.join(' ∪ '));
    else zLines.push('⇒ ' + (zs.length ? zs.map(p => Xh + (p.node && simpleNode(p.node) ? ' = ' : ' ') + ptH(p)).join(', ') : 'нулей нет'));
    zLines.push(...moreLines(sf, 'нулей'));
    if (zs.length && !zseg.length) zLines.push('⇒ точки ' + zs.map(p => '(' + ptHn(p) + '; 0)').join(', '));
    zs.forEach(p => special.push({ x: p.v, y: 0, t: 'zero' }));
    zLines.push('<b>знаки</b>: отмечаем на прямой нули и выколотые точки, в каждом интервале берём любое число и смотрим знак ' + Y + ':');
    zLines.push(signLine(sf));
    zLines.push(...testLines(f, sf, Y, D));
    const plus = sf.segs.filter(s => s.ok && s.s > 0).map(ivH), minus = sf.segs.filter(s => s.ok && s.s < 0).map(ivH);
    if (plus.length) zLines.push(Y + ' &gt; 0 (график выше O' + Xh + ') при ' + Xh + ' ∈ ' + plus.join(' ∪ '));
    if (minus.length) zLines.push(Y + ' &lt; 0 (график ниже O' + Xh + ') при ' + Xh + ' ∈ ' + minus.join(' ∪ '));
    steps.push({ cap: '3. Пересечение с осями и знаки', h: zLines, note: sf.num ? 'корни найдены численно' : null });
    // 4. разрывы и вертикальные асимптоты
    const vLines = [], VA = [];
    const fH = R(f), fP = fH;
    const tgF = (() => { try { return together(f); } catch (e) { return null; } })();
    const numF = tgF ? S(MUL(tgF.nf.length ? tgF.nf : [ONE])) : null, denF = tgF && tgF.df.length ? S(MUL(tgF.df)) : null;
    function whyLim(p, side, L) {
      const sd = side < 0 ? '−0' : '+0', h = 1e-7 * Math.max(1, Math.abs(p.v));
      if (denF && numF) {
        const nq = valAt(numF, p), dv = evalNode(denF, p.v + side * h), dz = Math.abs(evalNode(denF, p.v)) < 1e-9;
        if (dz && isFinite(nq.v) && Math.abs(nq.v) > 1e-12 && L && L.inf !== undefined) {
          return ['<span class="hint">числитель ' + R(numF) + ' → ' + (nq.node && simpleNode(nq.node) ? R(nq.node) : fmtN(nq.v, 3)) + ', знаменатель ' + R(denF) + ' → ' + (dv > 0 ? '+0' : '−0') + ' ⇒ ' +
            (nq.v > 0 ? '+' : '−') + '/' + (dv > 0 ? '+0' : '−0') + ' = ' + (L.inf > 0 ? '+∞' : '−∞') + '</span>'];
        }
      }
      const ln = atoms(f, []).find(a => a.t === 'fn' && a.f === 'ln');
      if (ln && Math.abs(evalNode(ln.u, p.v)) < 1e-9) return ['<span class="hint">при ' + Xh + ' → ' + ptHn(p) + sd + ': ' + R(ln.u) + ' → +0, ' + R(ln) + ' → −∞</span>'];
      const t1 = p.v + side * 1e-3, t2 = p.v + side * 1e-6;
      return ['<span class="hint">проверка: ' + Y + '(' + fmtN(t1, 4) + ') ≈ ' + fmtN(evalNode(f, t1), 3) + ', ' + Y + '(' + fmtN(t2, 7) + ') ≈ ' + fmtN(evalNode(f, t2), 3) + '</span>'];
    }
    D.P.forEach((p, i) => {
      const L = D.segs[i].ok, Rr = D.segs[i + 1].ok, inside = D.pin[i];
      if (inside) return;                                              // точка из D — там функция непрерывна
      if (!L && !Rr) return;
      const pl = L ? sideLimit(f, p, -1) : null, pr = Rr ? sideLimit(f, p, 1) : null;
      const xa = Xh + '→' + ptHn(p);
      vLines.push('<b>' + Xh + ' = ' + ptHn(p) + '</b> — ' + Xh + ' ∉ ' + I('D') + ', считаем односторонние пределы:');
      if (L) { vLines.push('lim<sub>' + xa + '−0</sub> ' + fP + ' = ' + limH(pl)); vLines.push(...whyLim(p, -1, pl)); }
      if (Rr) { vLines.push('lim<sub>' + xa + '+0</sub> ' + fP + ' = ' + limH(pr)); vLines.push(...whyLim(p, 1, pr)); }
      const inf = (pl && pl.inf !== undefined) || (pr && pr.inf !== undefined);
      if (inf) { vLines.push('⇒ ' + Xh + ' = ' + ptHn(p) + ' — вертикальная асимптота' + (L && Rr ? ' (разрыв 2-го рода)' : '')); VA.push({ v: p.v, h: ptHn(p), l: pl, r: pr }); }
      else if (L && Rr && pl && pr && pl.val && pr.val) {
        const same = Math.abs(evalNode(pl.val, 0) - evalNode(pr.val, 0)) < 1e-9;
        vLines.push('⇒ ' + Xh + ' = ' + ptHn(p) + (same ? ' — устранимый разрыв (асимптоты нет)' : ' — разрыв 1-го рода (скачок)'));
      } else if (pl || pr) vLines.push((pl && pl.dne) || (pr && pr.dne) ? '⇒ предела нет, но в бесконечность ' + Y + ' не уходит: вертикальной асимптоты нет' : '⇒ предел конечен, вертикальной асимптоты нет');
    });
    if (D.many && VA.length) vLines.push('<span class="hint">таких точек бесконечно много, расписаны только те, что при |' + Xh + '| ≤ 30</span>');
    if (!vLines.length) vLines.push('функция непрерывна на всей ' + I('D') + '(' + Y + ') ⇒ вертикальных асимптот нет');
    steps.push({ cap: '4. Непрерывность, вертикальные асимптоты', h: vLines, note: 'проверяем точки, где функция не определена (концы интервалов ' + I('D') + ')' });
    // 5. на бесконечности: наклонные/горизонтальные
    const oLines = [], OBL = [];
    const sides = [];
    if (D.segs[0].ok) sides.push(-1);
    if (D.segs[D.segs.length - 1].ok) sides.push(1);
    const infs = sides.map(sg => ({ sg, r: atInf(f, sg) }));
    const leadOf = (g, sg) => {
      try {
        srFrac = false; dcache.clear();
        const gg = S(toExp(S(subs(g, sg > 0 ? POW(X, MONE) : MUL([MONE, POW(X, MONE)])))));
        const t0 = serLead(gg, 10).terms[0]; if (!isInt(t0.e) && sg < 0) return null;
        if (!isFinite(evalNode(t0.c, 0))) return null;
        return S(MUL([t0.c, POW(MUL([N(sg), X]), nneg(t0.e))]));
      } catch (e) { return null; }
    };
    let sgNow = 1;
    const growHint = (g, L) => {
      const at = atoms(g, []);
      const ex = at.find(q => q.t === 'fn' && q.f === 'exp'), lg = at.find(q => q.t === 'fn' && q.f === 'ln');
      if (ex) {
        let h = '';
        const e = g.t === 'fn' ? g : g.t === 'mul' ? g.a.find(q => q.t === 'fn' && q.f === 'exp') : null;
        const rest = g.t === 'mul' ? S(MUL(g.a.filter(q => q !== e))) : ONE;
        if (e) {
          const X0 = 30 * (L && L.inf !== undefined ? 1 : 1), xs = g === f ? 1 : 1;
          const sgn = r => r;
          const ev = Math.abs(evalNode(e, 40 * sgNow)), rv = Math.abs(evalNode(rest, 40 * sgNow));
          if (ev < 1e-6 && rv > 1) { const inv = S(FN('exp', S(MUL([MONE, e.u])))); h = 'перепишем: ' + frac(R(rest), R(inv)) + '; ' + R(inv) + ' растёт быстрее любой степени ' + Xh; }
          else if (ev < 1e-6) h = R(e) + ' → 0' + (hasX(rest) ? ' и ' + R(rest) + ' → ' + (rv < 0.1 ? '0' : 'число') : '');
          else if (rv < 1e-3 && hasX(rest)) h = R(e) + ' растёт быстрее любой степени ' + Xh;
          else h = 'оба множителя → ∞';
          return '<span class="hint">(' + h + ' ⇒ ' + limH(L) + ')</span>';
        }
        return '<span class="hint">(показательная функция растёт быстрее любой степени ' + Xh + ' ⇒ ' + limH(L) + ')</span>';
      }
      if (lg) {
        let rw = null; try { rw = lnExpInf(lg, sgNow); } catch (e) { rw = null; }
        if (rw && key(rw) !== key(lg)) return '<span class="hint">(' + R(lg) + ' = ' + R(rw) + ' ⇒ ' + limH(L) + ')</span>';
        const av = evalNode(lg.u, 60 * sgNow);
        if (isFinite(av) && Math.abs(av) < 1e6) { const r = recog(av); return '<span class="hint">(' + R(lg.u) + ' → ' + (r ? R(r) : fmtN(av, 3)) + ' ⇒ ' + limH(L) + ')</span>'; }
        return '<span class="hint">(ln растёт медленнее любой степени ' + Xh + ' ⇒ ' + limH(L) + ')</span>';
      }
      return null;
    };
    const limLine = (lhs, xa, g, sg, L, prev) => {
      const gh = niceFrac(g, true).h, ld = leadOf(g, sg);
      const out = gh === prev ? [] : [lhs + 'lim<sub>' + xa + '</sub> ' + gh + ' = ' + limH(L)];
      if (ld && R(ld) !== gh && !(L && L.val && key(S(ld)) === key(S(L.val)))) out.push('<span class="hint">(оставляем старшие степени: ' + gh + ' ≈ ' + R(ld) + ' → ' + limH(L) + ')</span>');
      else if (!ld) { sgNow = sg; const gh2 = growHint(g, L); if (gh2) out.push(gh2); }
      return out;
    };
    oLines.push('здесь ' + Y + ' — сама функция: ' + Y + ' = ' + fH);
    oLines.push('<span class="hint">сначала считаем lim ' + Y + ': если он конечен (= ' + I('b') + '), то ' + Y + ' = ' + I('b') + ' — горизонтальная асимптота; если бесконечен — ищем наклонную ' + Y + ' = ' + I('kx') + ' + ' + I('b') + '</span>');
    const keyOf = r => limH(r.lim) + '|' + limH(r.k) + '|' + limH(r.b);
    const groups = infs.length === 2 && keyOf(infs[0].r) === keyOf(infs[1].r) ? [{ sg: 1, r: infs[1].r, both: true }] : infs.map(q => ({ sg: q.sg, r: q.r, both: false }));
    groups.forEach(({ sg, r, both }) => {
      const to = both ? '±∞' : sg > 0 ? '+∞' : '−∞', xa = Xh + '→' + to;
      oLines.push('<b>' + xa + '</b>');
      oLines.push(...limLine('', xa, f, sg, r.lim));
      if (r.lim && (r.lim.val || r.lim.valN !== undefined)) {
        const bv = r.lim.val ? R(r.lim.val) : fmtN(r.lim.valN, 3);
        oLines.push('⇒ предел конечен ⇒ ' + Y + ' = ' + bv + ' — горизонтальная асимптота при ' + xa);
        OBL.push({ sides: both ? [-1, 1] : [sg], k: 0, b: r.lim.val ? evalNode(r.lim.val, 0) : r.lim.valN, h: Y + ' = ' + bv });
        return;
      }
      oLines.push(r.lim && r.lim.inf !== undefined ? '⇒ предел бесконечен, горизонтальной асимптоты нет; ищем наклонную:' : '⇒ предела нет, горизонтальной асимптоты нет; проверяем наклонную:');
      const k = r.k, b = r.b;
      const kg = S(MUL([f, POW(X, MONE)])), same = niceFrac(kg, true).h === frac(fH, Xh);
      oLines.push(I('k') + ' = lim<sub>' + xa + '</sub> ' + frac(Y, Xh) + ' = lim<sub>' + xa + '</sub> ' + frac(fH, Xh) + (same ? ' = ' + limH(k) : ''));
      oLines.push(...limLine('= ', xa, kg, sg, k, same ? niceFrac(kg, true).h : null));
      if (k && k.val && !isVal(k.val, 0)) {
        const kn = k.val, kneg = splitSign(kn).neg, ka = kneg ? S(MUL([MONE, kn])) : kn;
        const kx = OP(kneg ? '+' : '−') + (isVal(ka, 1) ? '' : wv(ka)) + Xh;
        oLines.push(I('b') + ' = lim<sub>' + xa + '</sub> (' + Y + kx + ') = lim<sub>' + xa + '</sub> (' + fH + kx + ')');
        oLines.push(...limLine('= ', xa, S(ADD([f, MUL([MONE, kn, X])])), sg, b));
        if (b && b.val) {
          const line = S(ADD([MUL([kn, X]), b.val]));
          oLines.push('⇒ ' + Y + ' = ' + R(line) + ' — наклонная асимптота при ' + xa);
          OBL.push({ sides: both ? [-1, 1] : [sg], k: evalNode(kn, 0), b: evalNode(b.val, 0), h: Y + ' = ' + R(line) });
        } else oLines.push('⇒ ' + I('b') + (b && b.dne ? ' не существует' : ' бесконечен') + ': асимптоты при ' + xa + ' нет');
      } else if (k && k.val) oLines.push('⇒ ' + I('k') + ' = 0, но сама функция → ∞: асимптоты при ' + xa + ' нет');
      else oLines.push('⇒ ' + I('k') + (k && k.inf === undefined ? ' не существует' : ' бесконечен') + ': наклонной асимптоты при ' + xa + ' нет');
    });
    if (!sides.length) oLines.push(I('D') + '(' + Y + ') ограничена — на ±∞ не исследуем');
    steps.push({ cap: '5. Поведение на ±∞: горизонтальные и наклонные асимптоты', h: oLines, note: 'наклонная ' + Y + ' = ' + I('kx') + ' + ' + I('b') + ' есть, если оба предела ' + I('k') + ' и ' + I('b') + ' конечны' });
    // 6. первая производная
    const d1raw = S(diff(f)); if (size(d1raw) > 2500) throw new Error('Производная слишком громоздкая');
    const d1 = niceFrac(d1raw);
    const d1u = niceFrac(d1raw, true).node;
    const d1n = size(d1u) < size(d1raw) * 1.5 ? d1u : size(d1.node) < size(d1raw) * 1.5 ? d1.node : d1raw;
    const s1 = signChart(d1n, D);
    PTMAP = uniqPts(PTMAP.concat(s1.P));
    const mLines = [];
    derivLines(f, Y + '′', mLines);
    const crit = s1.P.filter((p, i) => s1.kind[i] === 'zero' || s1.kind[i] === 'und');
    const czero = crit.filter((p) => s1.kind[s1.P.indexOf(p)] === 'zero'), cund = crit.filter(p => s1.kind[s1.P.indexOf(p)] === 'und');
    mLines.push('<b>критические точки</b> (' + Y + '′ = 0 или не существует):');
    const c1 = allZero(s1), cst = s1.segs.filter(s => s.ok && s.zero).map(ivH); if (c1) mLines.push(Y + '′ = 0 всюду на ' + I('D')); else mLines.push(...zeroLines(d1n, Y + '′', D, s1.zp));
    if (!c1 && cst.length) mLines.push('⇒ ' + Y + '′ = 0 при всех ' + Xh + ' ∈ ' + cst.join(' ∪ '));
    else if (!c1 && mLines[mLines.length - 1].indexOf('не зависит') < 0) mLines.push('⇒ ' + (czero.length ? czero.map(p => Xh + (p.node && simpleNode(p.node) ? ' = ' : ' ') + ptH(p)).join(', ') : 'решений нет'));
    if (cund.length) mLines.push(Y + '′ не существует (знаменатель = 0), но точка из ' + I('D') + ': ' + cund.map(p => Xh + ' = ' + ptHn(p)).join(', '));
    if (!c1) { mLines.push('<b>знаки ' + Y + '′</b> на интервалах (пробные точки):');
    mLines.push(signLine(s1, ['↗', '↘']));
    mLines.push(...testLines(d1n, s1, Y + '′', D)); }
    const inc = s1.segs.filter(s => s.ok && s.s > 0).map(ivH), dec = s1.segs.filter(s => s.ok && s.s < 0).map(ivH);
    if (inc.length) mLines.push('возрастает на ' + inc.join(', '));
    if (dec.length) mLines.push('убывает на ' + dec.join(', '));
    if (cst.length) mLines.push('постоянна на ' + cst.join(', '));
    mLines.push(...moreLines(s1));
    const ext = [];
    s1.P.forEach((p, i) => {
      if (!inD(D, p.v)) return;
      const l = s1.segs[i], r = s1.segs[i + 1];
      if (!l.ok || !r.ok || l.sr === r.sl || !l.sr || !r.sl) return;
      const q = valAt(f, p), isMax = l.sr > 0; if (!(p.node && simpleNode(p.node))) q.node = null;
      ext.push({ p, q, isMax });
      mLines.push((isMax ? Y + '<sub>max</sub>' : Y + '<sub>min</sub>') + ' = ' + Y + '(' + ptHn(p) + ') = ' + subsH(f, p) + ' = ' + valH(q));
      special.push({ x: p.v, y: q.v, t: isMax ? 'max' : 'min' });
    });
    if (!ext.length) mLines.push(cst.length ? '⇒ строгих экстремумов нет' : 'знак ' + Y + '′ нигде не меняется ⇒ экстремумов нет');
    steps.push({ cap: '6. Монотонность и экстремумы (' + Y + '′)', h: mLines, note: 'экстремум — где ' + Y + '′ меняет знак: + → − максимум, − → + минимум' + (s1.num ? '; корни ' + Y + '′ найдены численно' : '') });
    // 7. вторая производная
    const d2raw = S(diff(d1n)); if (size(d2raw) > 4000) throw new Error('Вторая производная слишком громоздкая');
    const d2 = niceFrac(d2raw);
    const d2n = size(d2.node) < size(d2raw) * 1.5 ? d2.node : d2raw;
    const s2 = signChart(d2n, D);
    PTMAP = uniqPts(PTMAP.concat(s2.P));
    const cLines = [];
    derivLines(d1n, Y + '″', cLines);
    const z2 = s2.P.filter((p, i) => s2.kind[i] === 'zero'), u2 = s2.P.filter((p, i) => s2.kind[i] === 'und');
    const c2 = allZero(s2), str = s2.segs.filter(s => s.ok && s.zero).map(ivH); if (c2) cLines.push(Y + '″ = 0 всюду' + (u2.length ? ', где существует' : ' на ' + I('D'))); else cLines.push(...zeroLines(d2n, Y + '″', D, s2.zp));
    if (!c2 && str.length) cLines.push('⇒ ' + Y + '″ = 0 при всех ' + Xh + ' ∈ ' + str.join(' ∪ '));
    else if (!c2 && cLines[cLines.length - 1].indexOf('не зависит') < 0) cLines.push('⇒ ' + (z2.length ? z2.map(p => Xh + (p.node && simpleNode(p.node) ? ' = ' : ' ') + ptH(p)).join(', ') : 'решений нет'));
    if (u2.length) cLines.push(Y + '″ не существует, но точка из ' + I('D') + ': ' + u2.map(p => Xh + ' = ' + ptHn(p)).join(', '));
    if (!c2) { cLines.push('<b>знаки ' + Y + '″</b> на интервалах:');
    cLines.push(signLine(s2, ['∪', '∩']));
    cLines.push(...testLines(d2n, s2, Y + '″', D)); }
    const cu = s2.segs.filter(s => s.ok && s.s > 0).map(ivH), ca = s2.segs.filter(s => s.ok && s.s < 0).map(ivH);
    if (cu.length) cLines.push('выпукла вниз ∪ на ' + cu.join(', '));
    if (ca.length) cLines.push('выпукла вверх ∩ на ' + ca.join(', '));
    if (str.length) cLines.push('прямолинейна на ' + str.join(', ') + ' (там график — прямая)');
    cLines.push(...moreLines(s2));
    const infl = [];
    s2.P.forEach((p, i) => {
      if (!inD(D, p.v)) return;
      const l = s2.segs[i], r = s2.segs[i + 1];
      if (!l.ok || !r.ok || !l.sr || !r.sl || l.sr === r.sl) return;
      const q = valAt(f, p); if (!(p.node && simpleNode(p.node))) q.node = null; infl.push({ p, q });
      cLines.push(Y + '(' + ptHn(p) + ') ' + (p.node && simpleNode(p.node) ? '= ' + subsH(f, p) + ' = ' + valH(q) : valH(q)));
      cLines.push('⇒ перегиб: (' + ptHn(p) + '; ' + valH(q).replace(/^≈ /, '') + ')');
      special.push({ x: p.v, y: q.v, t: 'infl' });
    });
    if (!infl.length) cLines.push(c2 ? '⇒ точек перегиба нет' : 'знак ' + Y + '″ не меняется ⇒ точек перегиба нет');
    steps.push({ cap: '7. Выпуклость и перегибы (' + Y + '″)', h: cLines, note: Y + '″ &gt; 0 — выпукла вниз (∪), ' + Y + '″ &lt; 0 — выпукла вверх (∩); перегиб — где ' + Y + '″ меняет знак' + (s2.num ? '; корни найдены численно' : '') });
    // 8. итог
    const sum = [];
    sum.push(I('D') + ' = ' + (allR ? 'ℝ' : DH));
    if (parity !== 'none') sum.push(parity === 'even' ? 'чётная' : 'нечётная');
    VA.forEach(a => sum.push('верт. асимптота ' + Xh + ' = ' + a.h));
    OBL.forEach(o => sum.push(o.h + (o.sides.length === 2 ? '' : ' при ' + Xh + '→' + (o.sides[0] > 0 ? '+∞' : '−∞'))));
    ext.forEach(e => sum.push((e.isMax ? 'max' : 'min') + ' (' + ptHn(e.p) + '; ' + valH(e.q).replace(/^≈ /, '') + ')'));
    infl.forEach(e => sum.push('перегиб (' + ptHn(e.p) + '; ' + valH(e.q).replace(/^≈ /, '') + ')'));
    const mo = { z: isMore(sf), e: ext.length > 0 && isMore(s1), i: infl.length > 0 && isMore(s2), a: !!D.many && VA.length > 0 }; if (mo.z || mo.e || mo.i || mo.a) sum.push('… и дальше: точек бесконечно много');
    steps.push({ cap: '8. Итог — строим график', h: sum, ans: true, note: 'отмечаем асимптоты (пунктир), нули, экстремумы и перегибы, соединяем по таблицам знаков' });
    PTMAP = [];
    steps.forEach(st => { st.h = [].concat(st.h).map(h => h.replace(/<wbr>/g, '')); });
    return {
      steps, D: { segs: D.segs.map(s => ({ a: s.a, b: s.b, ok: s.ok })) }, parity,
      zeros: zs.map(p => ({ v: p.v, h: ptH(p) })), VA, OBL,
      ext: ext.map(e => ({ x: e.p.v, y: e.q.v, isMax: e.isMax, h: '(' + ptHn(e.p) + '; ' + valH(e.q).replace(/^≈ /, '') + ')' })),
      infl: infl.map(e => ({ x: e.p.v, y: e.q.v, h: '(' + ptHn(e.p) + '; ' + valH(e.q).replace(/^≈ /, '') + ')' })),
      special, DH: allR ? 'ℝ' : DH, d1H: d1.h, d2H: d2.h, f, more: mo
    };
  }

  /* =====================================================================
     ПАРАМЕТРИЧЕСКАЯ КРИВАЯ: как построить график x(t), y(t)
     Возвращает шаги с пояснениями и данные для рисунка (рисует app.js).
     ===================================================================== */
  const TT = h => h.replace(/<i>x<\/i>/g, '<i>t</i>');
  const isTrigFn = n => n.t === 'fn' && (n.f === 'sin' || n.f === 'cos' || n.f === 'tan' || n.f === 'cot');
  function trigNodes(n, out) {
    if (!hasX(n)) return out;
    if (n.t === 'fn') { if (isTrigFn(n)) out.push(n); else trigNodes(n.u, out); }
    else if (n.a) n.a.forEach(c => trigNodes(c, out));
    else if (n.t === 'pow') { trigNodes(n.b, out); trigNodes(n.e, out); }
    return out;
  }
  function recogT(v) {                         // число → 0, kπ/12, дробь, eᵏ
    if (Math.abs(v) < 1e-9) return ZERO;
    const k = Math.round(v / Math.PI * 12);
    if (k && Math.abs(v - k * Math.PI / 12) < 1e-9 * Math.max(1, Math.abs(v))) return S(MUL([N(k, 12), CPI]));
    return recog(v);
  }
  const TS = [0.137, 0.71, 1.23, 1.97, 2.61, 3.37, 4.29, 5.11, 5.83, 0.453];
  const near = (a, b) => Math.abs(a - b) < 1e-8 * Math.max(1, Math.abs(a), Math.abs(b));
  function trigPeriod(xt, yt) {                // общий период (или сдвиг, как у циклоиды)
    const tr = trigNodes(yt, trigNodes(xt, []));
    if (!tr.length) return null;
    const as = tr.map(q => S(diff(q.u)));
    if (as.some(hasX)) return { T: null };
    let a1 = as[0]; if (evalNode(a1, 0) < 0) a1 = S(MUL([MONE, a1]));
    let L = 1n, G = 0n;
    for (const a of as) { const r = recog(Math.abs(evalNode(a, 0) / evalNode(a1, 0))); if (!r || !isNum(r)) return { T: null }; L = L * r.q / gcd(L, r.q); G = gcd(G, r.p); }
    let T = S(MUL([N(2n * L, G), CPI, POW(a1, MONE)]));
    const shift = (f, Tv) => {
      let c = null, n = 0;
      for (const s of TS) { const p = evalNode(f, s), q = evalNode(f, s + Tv); if (isFinite(p) !== isFinite(q)) return null; if (!isFinite(p) || Math.abs(p) > 1e6) continue; if (c === null) c = q - p; else if (!near(q - p, c)) return null; n++; }
      return n > 3 ? c : null;
    };
    const test = T => { const v = evalNode(T, 0), cx = shift(xt, v), cy = shift(yt, v); return cx === null || cy === null ? null : { T, v, cx, cy }; };
    let r = test(T);
    if (!r) return { T: null, T0: T };
    for (let i = 0; i < 3; i++) { const q = test(S(MUL([HALF, r.T]))); if (q) r = q; else break; }
    r.closed = Math.abs(r.cx) < 1e-8 && Math.abs(r.cy) < 1e-8;
    return r;
  }
  // нули g на [lo; hi] с узнаванием точных значений
  function tZeros(g, lo, hi, depth) {
    g = S(g); depth = depth || 0;
    if (!hasX(g)) return [];
    const inW = p => p.v >= lo - 1e-9 && p.v <= hi + 1e-9;
    if (g.t === 'mul') return uniqPts(g.a.flatMap(q => tZeros(q, lo, hi, depth)));
    if (g.t === 'pow' && !hasX(g.e)) return evalNode(g.e, 0) > 0 ? tZeros(g.b, lo, hi, depth) : [];
    if (g.t === 'fn' && (g.f === 'exp' || g.f === 'cosh')) return [];
    let tg = null; if (depth < 2) { try { tg = together(g); } catch (e) { tg = null; } }
    if (tg && tg.df.some(q => hasX(S(q)))) return tZeros(S(MUL(tg.nf.length ? tg.nf : [ONE])), lo, hi, depth + 1);
    const trig = trigNodes(g, []).length > 0;
    let base = [];
    if (!trig) { const z = zerosOf(g); base = z.pts.filter(inW); if (!z.num) return base; }
    const a = Math.max(lo, -30), b = Math.min(hi, 30), len = b - a, F = x => evalNode(g, x);
    const raw = scanZeros(F, a - len * 0.00731, b + len * 0.00619, 3200);
    let dg = null; try { dg = S(diff(g)); } catch (e) {}
    if (dg && size(dg) < 600) {                // касания: g = 0 и g′ = 0
      const D1 = x => evalNode(dg, x); let sc = 0; for (let i = 0; i <= 20; i++) { const v = Math.abs(F(a + len * i / 20)); if (isFinite(v)) sc = Math.max(sc, v); }
      scanZeros(D1, a - len * 0.00731, b + len * 0.00619, 3200).forEach(z => { if (Math.abs(F(z)) < 1e-9 * Math.max(sc, 1e-3)) raw.push(z); });
    }
    const out = base.slice();
    [lo, hi, 0].forEach(v => { if (isFinite(v) && v >= lo && v <= hi && Math.abs(F(v)) < 1e-13 * Math.max(1, Math.abs(v))) raw.unshift(v); });   // концы промежутка: кратные корни
    raw.forEach(v => {
      if (out.some(p => Math.abs(p.v - v) < 1e-4 * Math.max(1, Math.abs(v)) && (Math.abs(p.v - v) < 1e-7 || Math.abs(F((p.v + v) / 2)) < 1e-12))) return;
      let r = recogT(v);
      for (const d of [8, 6, 5, 4]) if (!r) { const q = recogT(+v.toFixed(d)) || recogT(Math.round(v / Math.PI * 12) * Math.PI / 12), w = q ? evalNode(q, 0) : NaN; if (q && Math.abs(w - v) < 3 * Math.pow(10, -d) && Math.abs(F(w)) <= Math.max(Math.abs(F(v)), 1e-15)) r = q; }
      if (r && Math.abs(F(evalNode(r, 0))) > 1e-7) r = null;
      out.push(r ? mkPt(r) : { node: null, v });
    });
    return uniqPts(out).filter(inW);
  }
  // a·sin 2t + b·sin t … → произведение простых множителей
  function trigFactor(g) {
    const tr = trigNodes(g, []).filter(q => q.f === 'sin' || q.f === 'cos');
    if (!tr.length || trigNodes(g, []).length !== tr.length) return null;
    const cs = tr.map(q => { const l = linear(q.u); return l && isVal(l.b, 0) ? l.a : null; });
    if (cs.some(c => !c || c.p < 0n)) return null;
    let G = 0n, L = 1n; cs.forEach(c => { L = L * c.q / gcd(L, c.q); }); cs.forEach(c => { G = gcd(G, c.p * (L / c.q)); });
    const w = N(G, L), u = S(MUL([w, X])), s = FN('sin', u), c = FN('cos', u);
    const ks = cs.map(q => ndiv(q, w)); if (ks.some(k => !isInt(k) || k.p > 4n)) return null;
    let h = g; const used = [];
    const Zs = { t: 'const', name: 'Zs' }, Zc = { t: 'const', name: 'Zc' };
    const cosK = { 1: Zc, 2: ADD([MUL([N(2), POW(Zc, N(2))]), MONE]), 3: ADD([MUL([N(4), POW(Zc, N(3))]), MUL([N(-3), Zc])]), 4: ADD([MUL([N(8), POW(Zc, N(4))]), MUL([N(-8), POW(Zc, N(2))]), ONE]) };
    const sinK = { 1: Zs, 2: MUL([N(2), Zs, Zc]), 3: MUL([Zs, ADD([MUL([N(4), POW(Zc, N(2))]), MONE])]), 4: MUL([Zs, ADD([MUL([N(8), POW(Zc, N(3))]), MUL([N(-4), Zc])])]) };
    tr.forEach((q, i) => { const k = Number(ks[i].p); h = replaceKey(h, key(S(q)), (q.f === 'sin' ? sinK : cosK)[k]); if (k > 1 && !used.includes(q.f + k)) used.push(q.f + k); });
    h = S(h); if (hasX(h)) return null;
    h = expandAll(h);
    const mons = (h.t === 'add' ? h.a : [h]).map(t => {
      let co = ONE, i = 0, j = 0, bad = false;
      (t.t === 'mul' ? t.a : [t]).forEach(f => {
        const b = f.t === 'pow' ? f.b : f, e = f.t === 'pow' ? S(f.e) : ONE;
        if (isNum(f)) co = nmul(co, f);
        else if (b.t === 'const' && (b.name === 'Zs' || b.name === 'Zc') && isInt(e) && e.p > 0n) { if (b.name === 'Zs') i += Number(e.p); else j += Number(e.p); }
        else bad = true;
      });
      return bad ? null : { co, i, j };
    });
    if (mons.some(m => !m)) return null;
    const i0 = Math.min(...mons.map(m => m.i)), j0 = Math.min(...mons.map(m => m.j));
    mons.forEach(m => { m.i -= i0; m.j -= j0; });
    const fs = [];
    if (i0) fs.push(s); if (j0) fs.push(c);
    if (mons.length === 1) return { fs, u, s, c, used, lead: mons[0].co, i0, j0, rest: null };
    if (mons.length === 2 && mons.every(m => m.i + m.j === 1)) {           // a·sin + b·cos = 0
      const a = mons.find(m => m.i === 1), b = mons.find(m => m.j === 1);
      return { fs, u, s, c, used, tg: nneg(ndiv(b.co, a.co)), a: a.co, b: b.co, i0, j0 };
    }
    const poly = (ev, od, inS) => {            // чётные степени одной функции переводим в другую
      if (!mons.every(m => m[od] % 2 === 0)) return null;
      if (mons.some(m => m[od]) && !used.includes(od === 'i' ? 'sq1' : 'sq2')) used.push(od === 'i' ? 'sq1' : 'sq2');
      let p = [ZERO]; const add = (q, k) => { while (p.length <= k) p.push(ZERO); p[k] = nadd(p[k], q); };
      mons.forEach(m => { let row = [ONE]; for (let r = 0; r < m[od] / 2; r++) { const n = row.concat([ZERO, ZERO]); row.forEach((v, k) => { n[k + 2] = nadd(n[k + 2], nneg(v)); }); row = n; } row.forEach((v, k) => add(nmul(v, m.co), k + m[ev])); });
      while (p.length > 1 && isVal(p[p.length - 1], 0)) p.pop();
      return { p, f: inS ? s : c };
    };
    const P = poly('j', 'i', false) || poly('i', 'j', true); if (!P) return null;
    const list = factorPoly(polyNode(P.p));
    list.forEach(q => { if (!isNum(S(q))) fs.push(S(replaceKey(q, 'x', P.f))); });
    let co = ONE; list.forEach(q => { if (isNum(S(q))) co = nmul(co, S(q)); });
    return { fs, u, s, c, used, lead: co, i0, j0, all: true };
  }
  const ptT = p => p.node && simpleNode(p.node) ? TT(R(p.node)) : '≈ ' + fmtN(p.v, 3);
  const tEq = p => I('t') + (p.node && simpleNode(p.node) ? ' = ' : ' ') + ptT(p);
  const tList = pts => I('t') + (pts.every(p => p.node && simpleNode(p.node)) ? ' = ' : ' ≈ ') + pts.map(p => ptT(p).replace(/^≈ /, '')).join('; ');
  function eqT(g, lo, hi, winH) {              // решаем g(t) = 0 с пояснениями → { pts, lines }
    g = S(g); const pts = tZeros(g, lo, hi), lines = [];
    if (!hasX(g)) return { pts: [], lines: ['это число, в 0 не обращается'] };
    if (!trigNodes(g, []).length) {
      const l = zeroLines(g, '', null).map(TT).map(h => h.replace(/^ = 0 ⇔ /, ''));
      const pl = h => h.replace(/<[^>]+>/g, '').replace(/\s/g, '');
      l.filter(h => !/^произведение = 0/.test(h)).forEach(h => { const q = pl(h); if (!lines.some(z => pl(z) === q || pl(z).endsWith('⇔' + q))) lines.push(h); });
      const all = zerosOf(g).pts || [];
      if (winH && all.some(p => !(p.v >= lo - 1e-9 && p.v <= hi + 1e-9))) lines.push('берём только ' + winH + (pts.length ? ': ' + tList(pts) : ': таких корней нет'));
      return { pts, lines };
    }
    let nf = [g]; try { const tg = together(g); if (tg.df.some(q => hasX(S(q)))) { nf = tg.nf.map(S).filter(hasX); if (!nf.length) return { pts: [], lines: ['числитель не равен 0 ⇒ решений нет'] }; } else if (tg.nf.length) nf = tg.nf.map(S).filter(hasX); } catch (e) {}
    const seen = []; nf = nf.filter(h => { const k = key(h.t === 'pow' && isNum(h.e) ? h.b : h); if (seen.includes(k)) return false; seen.push(k); return true; });
    const one = h => {
      h = S(h); if (h.t === 'pow' && !hasX(h.e)) h = S(h.b);
      const z = () => tZeros(h, lo, hi), res = q => q.length ? tList(q) : 'на нашем промежутке корней нет';
      if (h.t === 'fn' && h.f === 'exp') { lines.push(TT(R(h)) + ' &gt; 0, в ноль не обращается'); return; }
      if (h.t === 'fn') { lines.push(TT(R(h)) + ' = 0 ⇒ ' + res(z())); return; }
      const tr = trigNodes(h, []);
      if (h.t === 'add' && tr.length === 1) {
        const pc = polyCoeffs(S(replaceKey(h, key(S(tr[0])), X))), hx = hasX(S(replaceKey(h, key(S(tr[0])), ZC)));
        if (pc && !hx && deg(pc) === 1) {
          const r = ndiv(nneg(pc[0]), pc[1]), fh = TT(R(S(tr[0])));
          const no = (tr[0].f === 'sin' || tr[0].f === 'cos') && Math.abs(nval(r)) > 1;
          lines.push(fh + ' = ' + R(r) + (no ? ' — не бывает, |' + fh + '| ≤ 1' : ' ⇒ ' + res(z()))); return;
        }
      }
      if (h.t === 'add' && tr.length && tr.every(q => key(S(q)) === key(S(tr[0])))) {
        const w = S(replaceKey(h, key(S(tr[0])), ZC)), pc = hasX(w) ? null : polyCoeffs(S(replaceKey(w, 'Z', X)));
        if (pc && deg(pc) === 2) {
          const fh = TT(R(S(tr[0]))), rs = polyRoots(pc);
          lines.push(TT(R(h)) + ' = 0 <span class="hint">квадратное относительно ' + fh + '</span>');
          if (!rs.length) lines.push(I('D') + ' &lt; 0 ⇒ корней нет');
          rs.forEach(r => {
            const no = (tr[0].f === 'sin' || tr[0].f === 'cos') && Math.abs(r.v) > 1 + 1e-12, rh = r.node ? R(r.node) + (isNum(r.node) ? '' : ' ≈ ' + fmtN(r.v, 3)) : '≈ ' + fmtN(r.v, 3);
            lines.push(fh + ' = ' + rh + (no ? ' — не бывает, |' + fh + '| ≤ 1' : ' ⇒ ' + res(r.node ? tZeros(ADD([S(tr[0]), MUL([MONE, r.node])]), lo, hi) : [])));
          });
          return;
        }
      }
      const q = z(); lines.push(TT(R(h)) + ' = 0 ⇒ ' + res(q) + (q.some(p => !p.node) || !q.length ? ' <span class="hint">(численно)</span>' : ''));
    };
    nf.forEach(h => {
      let tf = null; if (h.t === 'add') { try { tf = trigFactor(h); } catch (e) { tf = null; } }
      if (!tf) { one(h); return; }
      const FM = { sq1: 'sin²α = 1 − cos²α', sq2: 'cos²α = 1 − sin²α', sin2: 'sin 2α = 2 sin α·cos α', cos2: 'cos 2α = 2cos²α − 1', sin3: 'sin 3α = sin α·(4cos²α − 1)', cos3: 'cos 3α = 4cos³α − 3cos α', sin4: 'sin 4α = 4 sin α·cos α·cos 2α', cos4: 'cos 4α = 8cos⁴α − 8cos²α + 1' };
      const prod = tf.fs.length > 1 || (tf.used.length && tf.fs.length);
      if (prod || tf.used.length) lines.push(TT(R(h)) + ' = 0');
      if (tf.used.length) lines.push('<span class="hint">' + tf.used.map(k => FM[k]).join(', ') + '</span>');
      if (tf.tg !== undefined) {
        tf.fs.forEach(one);
        lines.push(TT(R(S(MUL([tf.a, tf.s])))) + ' = ' + TT(R(S(MUL([nneg(tf.b), tf.c])))));
        const q = tZeros(ADD([MUL([tf.a, tf.s]), MUL([tf.b, tf.c])]), lo, hi);
        lines.push('tg ' + (isAtomArg(tf.u) ? TT(R(tf.u)) : par(TT(R(tf.u)))) + ' = ' + R(tf.tg) + ' ⇒ ' + (q.length ? tList(q) : 'на нашем промежутке корней нет')); return;
      }
      if (prod && tf.fs.length > 1) lines.push(TT(factorsH((isVal(tf.lead, 1) ? [] : [tf.lead]).concat(tf.fs), true).h) + ' = 0');
      const dn = []; tf.fs.forEach(q => { if (!dn.includes(key(S(q)))) { dn.push(key(S(q))); one(q); } });
    });
    return { pts, lines };
  }
  function paramStudy(xt, yt) {
    xt = S(xt); yt = S(yt);
    const pr = param(xt, yt, null), dx = pr.dx, dy = pr.dy, ypp = pr.ypp;
    const FX = t => evalNode(xt, t), FY = t => evalNode(yt, t);
    const xh = I('x'), yh = I('y'), th = I('t'), x1 = xh + '′<sub>' + th + '</sub>', y1 = yh + '′<sub>' + th + '</sub>', y2 = yh + '″<sub>' + I('xx') + '</sub>';
    const steps = [], fin = t => isFinite(FX(t)) && isFinite(FY(t));
    // ---- 1. какие t брать ----
    const L1 = [], per = trigPeriod(xt, yt);
    let lo = -Infinity, hi = Infinity, loN = null, hiN = null, spiral = false;
    const conds = condsOf(yt, condsOf(xt, []));
    const winText = () => {
      const a = lo === -Infinity ? '(−∞' : '[' + (loN ? R(loN) : fmtN(lo, 3)), b = hi === Infinity ? '+∞)' : (hiN ? R(hiN) : fmtN(hi, 3)) + ']';
      return lo === -Infinity && hi === Infinity ? 'все ' + th : hi === Infinity ? th + ' ≥ ' + (loN ? R(loN) : fmtN(lo, 3)) : th + ' ∈ ' + a + '; ' + b;
    };
    const setW = (a, b) => { loN = a; hiN = b; lo = a ? evalNode(a, 0) : -Infinity; hi = b ? evalNode(b, 0) : Infinity; };
    if (per && per.T) setW(ZERO, per.T);
    else if (per) { spiral = true; const T0 = per.T0 || S(MUL([N(2), CPI])); setW(ZERO, /exp|sinh|cosh/.test(key(xt) + key(yt)) ? T0 : S(MUL([N(2), T0]))); }
    // область определения
    const dom = [];
    conds.forEach(c => {
      const g = c.rel === 'le1' ? [ADD([c.u, MONE]), ADD([c.u, ONE])] : [c.u], ps = uniqPts(g.flatMap(q => tZeros(q, lo, hi)));
      dom.push(...ps);
      const h = TT(condH(c));
      if (c.rel === 'ne') { L1.push(h + (ps.length ? ' ⇒ ' + ps.map(p => th + ' ≠ ' + ptT(p)).join(', ') : ' — верно всегда')); return; }
      if (c.u.t === 'var') { L1.push(h); return; }
      const one = chart(ps, x => condOkNum(c, x), p => condOk(c, p));
      const st = setH(one.segs, one.P, one.pin); L1.push(h + (st === '(−∞; +∞)' ? ' — верно всегда' : ' ⇒ ' + th + ' ∈ ' + st));
    });
    if (!conds.length) L1.push(xh + '(' + th + ') и ' + yh + '(' + th + ') определены при всех ' + th);
    const dP = uniqPts(dom), okPt = p => conds.every(c => condOk(c, p)) && fin(p.v), okX = t => conds.every(c => condOkNum(c, t)) && fin(t);
    if (per && per.T) {
      const Th = R(per.T);
      if (per.closed) L1.push(xh + '(' + th + ' + ' + Th + ') = ' + xh + '(' + th + '), ' + yh + '(' + th + ' + ' + Th + ') = ' + yh + '(' + th + ')', 'всё повторяется через ' + Th + ' ⇒ хватает ' + winText());
      else {
        const cH = v => { const r = recogT(Math.abs(v)); return (v < 0 ? ' − ' : ' + ') + (r ? R(r) : fmtN(Math.abs(v), 3)); }, z = v => Math.abs(v) < 1e-8;
        L1.push(xh + '(' + th + ' + ' + Th + ') = ' + xh + '(' + th + ')' + (z(per.cx) ? '' : cH(per.cx)) + ', ' + yh + '(' + th + ' + ' + Th + ') = ' + yh + '(' + th + ')' + (z(per.cy) ? '' : cH(per.cy)),
          'через ' + Th + ' кусок повторяется со сдвигом ⇒ строим один: ' + winText());
      }
    } else if (spiral) L1.push('кривая не повторяется (витки), показываем ' + winText());
    // симметрия
    const maps = [{ sx: 1, sy: 1 }], symL = [];
    const symOf = sv => {                      // t → s − t
      const r = { sx: 0, sy: 0 }; let n = 0;
      for (const [k, F] of [['sx', FX], ['sy', FY]]) {
        let p = true, m = true;
        for (const t of TS) { const a = F(t), b = F(sv - t); if (isFinite(a) !== isFinite(b)) return null; if (!isFinite(a)) continue; n++; if (!near(a, b)) p = false; if (!near(a, -b)) m = false; }
        r[k] = p ? 1 : m ? -1 : 0;
      }
      return r.sx && r.sy && n > 5 ? r : null;
    };
    const symTxt = (r, a) => {
      const w = r.sx === 1 && r.sy === 1 ? 'точка та же, по кривой просто возвращаемся назад' : r.sx === 1 ? 'симметрия относительно O' + xh : r.sy === 1 ? 'симметрия относительно O' + yh : 'симметрия относительно начала координат';
      return [xh + '(' + a + ') = ' + (r.sx > 0 ? '' : '−') + xh + '(' + th + '), ' + yh + '(' + a + ') = ' + (r.sy > 0 ? '' : '−') + yh + '(' + th + ')', '⇒ ' + w];
    };
    const addMap = (r, word) => {
      if (r.sx === 1 && r.sy === 1) return;
      maps.slice().forEach(m => { const q = { sx: m.sx * r.sx, sy: m.sy * r.sy }; if (!maps.some(z => z.sx === q.sx && z.sy === q.sy)) maps.push(q); });
      symL.push(word);
    };
    const wordOf = r => r.sx === 1 ? 'отражаем относительно O' + xh : r.sy === 1 ? 'отражаем относительно O' + yh : 'поворачиваем на 180° вокруг начала координат';
    if (!(per && per.T && !per.closed)) {
      const s0 = symOf(0);
      if (s0) {
        L1.push(...symTxt(s0, '−' + th));
        if (per && per.closed) {
          const half = S(MUL([HALF, per.T])); setW(ZERO, half); addMap(s0, wordOf(s0));
          const s1 = symOf(evalNode(half, 0));
          if (s1) { L1.push(...symTxt(s1, R(half) + ' − ' + th)); setW(ZERO, S(MUL([N(1, 4), per.T]))); addMap(s1, wordOf(s1)); }
        } else { if (!spiral) setW(ZERO, null); addMap(s0, wordOf(s0)); }
        L1.push('⇒ достаточно ' + winText() + (symL.length ? ', остальное отразим' : ''));
      } else if (per && per.closed) {
        const half = S(MUL([HALF, per.T])), s1 = symOf(evalNode(half, 0));
        if (s1) { const q = S(MUL([HALF, half])); L1.push(...symTxt(s1, R(half) + ' − ' + th)); setW(q, S(ADD([q, half]))); addMap(s1, wordOf(s1)); L1.push('⇒ достаточно ' + winText() + (symL.length ? ', остальное отразим' : '')); }
      }
    }
    steps.push({ cap: '1. Какие t берём', h: L1 });
    const W = winText(), limited = lo !== -Infinity || hi !== Infinity;
    // ---- 2. производные ----
    const e1 = eqT(dx, lo, hi, limited ? W : ''), e2 = eqT(dy, lo, hi, limited ? W : '');
    const inOk = p => p.v >= lo - 1e-9 && p.v <= hi + 1e-9 && okPt(p);
    const z1 = e1.pts.filter(inOk), z2 = e2.pts.filter(inOk), same = (p, q) => Math.abs(p.v - q.v) < 1e-7 * Math.max(1, Math.abs(p.v));
    const und = []; condsOf(dy, condsOf(dx, [])).forEach(c => { if (c.rel === 'le1' || conds.some(q => q.k === c.k)) return; und.push(...tZeros(c.u, lo, hi).filter(inOk).filter(p => !isFinite(evalNode(dx, p.v)) || !isFinite(evalNode(dy, p.v)))); });
    const L2 = ['<b>' + x1 + ' = ' + TT(R(dx)) + '</b>', ...e1.lines, '<b>' + y1 + ' = ' + TT(R(dy)) + '</b>', ...e2.lines];
    const crit = uniqPts(z1.concat(z2, und).map(p => ({ node: p.node, v: p.v }))), kinds = [];
    const dirAt = t => { const a = evalNode(dx, t), b = evalNode(dy, t), r = Math.hypot(a, b); return [a / r, b / r]; };
    crit.forEach(p => {
      const a = z1.some(q => same(p, q)), b = z2.some(q => same(p, q)), h = 1e-4 * Math.max(1, Math.abs(p.v));
      if (a && b || !a && !b) {
        const u = dirAt(p.v - h), v = dirAt(p.v + h), sd = okX(p.v + h) ? 1 : -1; let kl = null; try { kl = size(pr.yp) < 80 ? sideLimit(pr.yp, p, sd) : null; } catch (e) {}
        const w0 = sd > 0 ? v : u, k = kl ? (kl.inf ? Infinity : kl.val ? evalNode(kl.val, 0) : kl.valN) : w0[1] / w0[0], turn = u[0] * v[0] + u[1] * v[1] < -0.5;
        const kt = Math.abs(k) < 2e-3 ? 'касательная горизонтальна' : Math.abs(k) > 500 ? 'касательная вертикальна' : 'наклон касательной ' + (kl && kl.val && simpleNode(kl.val) ? R(kl.val) : '≈ ' + fmtN(k, 2));
        L2.push(tEq(p) + ': ' + (a ? x1 + ' = ' + y1 + ' = 0' : 'производная не существует') + (turn ? ' ⇒ остриё, ' : ', ') + kt); kinds.push(turn ? 'cusp' : 'reg');
      } else { L2.push(tEq(p) + ': ' + (a ? x1 + ' = 0 ⇒ касательная вертикальна' : y1 + ' = 0 ⇒ касательная горизонтальна')); kinds.push(a ? 'v' : 'h'); }
    });
    if (!crit.length) L2.push('⇒ горизонтальных и вертикальных касательных нет');
    steps.push({ cap: '2. Где касательная горизонтальна или вертикальна', h: L2, note: y1 + ' = 0 — горизонтальна, ' + x1 + ' = 0 — вертикальна' });
    // ---- 3. оси ----
    const a1 = eqT(xt, lo, hi, limited ? W : ''), a2 = eqT(yt, lo, hi, limited ? W : '');
    const ugly = n => n.t === 'fn' ? !(n.f === 'exp' && isInt(n.u)) && !(n.f === 'ln' && isNum(n.u)) : n.t === 'pow' ? ugly(n.b) || ugly(n.e) : n.a ? n.a.some(ugly) : false;
    const valT = (f, p) => { const q = valAt(f, p); if (q.node && (size(q.node) > 9 || !simpleNode(q.node) || ugly(q.node))) q.node = null; return q; };
    const cH = q => q.node ? R(q.node) : fmtN(q.v, 2);
    const zr = q => { if (Math.abs(q.v) < 1e-9) { q.v = 0; q.node = ZERO; } return q; };
    const ptXY = p => { const a = zr(valT(xt, p)), b = zr(valT(yt, p)); return { x: a.v, y: b.v, h: '(' + cH(a) + '; ' + cH(b) + ')', dec: (a.node && !isInt(a.node)) || (b.node && !isInt(b.node)) ? ' ≈ (' + fmtN(a.v, 2) + '; ' + fmtN(b.v, 2) + ')' : '' }; };
    const cx = a1.pts.filter(inOk), cy = a2.pts.filter(inOk);
    const L3 = ['<b>с осью O' + yh + '</b>: ' + xh + ' = 0', ...a1.lines, cx.length ? '⇒ ' + [...new Set(cx.map(p => ptXY(p).h))].join(', ') : '⇒ не пересекает', '<b>с осью O' + xh + '</b>: ' + yh + ' = 0', ...a2.lines, cy.length ? '⇒ ' + [...new Set(cy.map(p => ptXY(p).h))].join(', ') : '⇒ не пересекает'];
    steps.push({ cap: '3. Пересечение с осями', h: L3 });
    // ---- 4. куда идёт кривая ----
    const ends = []; if (loN) ends.push(mkPt(loN)); if (hiN) ends.push(mkPt(hiN));
    const sgn = v => !isFinite(v) || Math.abs(v) < 1e-12 ? 0 : Math.sign(v);
    const big2 = size(ypp) > 150, line = isVal(S(ypp), 0);
    let infl = (big2 ? [] : tZeros(ypp, lo, hi)).filter(inOk).filter(p => !crit.some(q => same(p, q)) && !ends.some(q => same(p, q))).filter(p => { const h = 1e-4 * Math.max(1, Math.abs(p.v)); return sgn(evalNode(ypp, p.v - h)) * sgn(evalNode(ypp, p.v + h)) < 0; });
    const inW = p => p.v >= lo - 1e-9 && p.v <= hi + 1e-9;
    const mk = list => {
      const P = uniqPts(dP.filter(inW).concat(ends, crit, list).map(p => ({ node: p.node, v: p.v }))), out = [];
      const E = (lo === -Infinity ? [{ v: -Infinity }] : []).concat(P, hi === Infinity ? [{ v: Infinity }] : []);
      for (let i = 0; i + 1 < E.length; i++) {
        const a = E[i], b = E[i + 1], fa = isFinite(a.v), fb = isFinite(b.v), m = fa && fb ? (a.v + b.v) / 2 : fa ? a.v + 1 + Math.abs(a.v) * 0.1 : fb ? b.v - 1 - Math.abs(b.v) * 0.1 : 0.5;
        if (!okX(m)) continue;
        out.push({ a, b, m, sx: sgn(evalNode(dx, m)), sy: sgn(evalNode(dy, m)), s2: sgn(evalNode(ypp, m)) });
      }
      return out;
    };
    let rows = mk(infl); if (rows.length > 9 && infl.length) { infl = []; rows = mk([]); }
    const osc = spiral;
    const limT = (f, p, side) => {             // предел в конце промежутка
      if (isFinite(p.v)) { if (okPt(p)) { const q = zr(valT(f, p)); return { val: q.node, v: q.v, at: true }; } const l = sideLimit(f, p, side); return l && l.val ? { val: l.val, v: evalNode(l.val, 0) } : l && l.valN !== undefined ? { v: l.valN } : l && l.inf ? { inf: l.inf } : null; }
      if (osc) return null;
      const l = atInf(f, p.v > 0 ? 1 : -1).lim; return l && l.val ? { val: l.val, v: evalNode(l.val, 0) } : l && l.valN !== undefined ? { v: l.valN } : l && l.inf ? { inf: l.inf } : null;
    };
    const EXPK = /exp|sinh|cosh|tanh/;
    const limExp = (f, p) => {                 // eᵗ, ch t … : сходится быстро, хватает t ≈ 6…14
      if (isFinite(p.v) || osc || !EXPK.test(key(f))) return null;
      const v = [6, 8, 10, 12, 14].map(q => evalNode(f, q * Math.sign(p.v))), d = v.slice(1).map((q, i) => Math.abs(q - v[i])); if (v.some(q => !isFinite(q))) return null;
      if (d[3] < 2e-4 * Math.max(1, Math.abs(v[4])) && d[3] <= d[2] + 1e-12) { const r = recog(+v[4].toFixed(4)); return Math.abs(v[4]) < 2e-4 ? { val: ZERO, v: 0 } : r && Math.abs(evalNode(r, 0) - v[4]) < 1e-4 ? { val: r, v: evalNode(r, 0) } : { v: v[4] }; }
      return Math.abs(v[4]) > 1.5 * Math.abs(v[3]) && Math.abs(v[3]) > 1.5 * Math.abs(v[2]) ? { inf: Math.sign(v[4]) } : null;
    };
    const lH = l => !l ? '?' : l.inf ? (l.inf > 0 ? '+∞' : '−∞') : l.val && simpleNode(l.val) ? R(l.val) : fmtN(l.v, 2);
    const endH = (p, side) => { const a = limT(xt, p, side), b = limT(yt, p, side); return { a, b, h: '(' + lH(a) + '; ' + lH(b) + ')' }; };
    const L4 = [big2 ? 'знак ' + y2 + ' считаем численно, формула — в карточке ' + y2 : y2 + ' = ' + TT(R(ypp)), '<span class="hint">берём любое ' + th + ' внутри промежутка и смотрим знаки</span>'];
    const ivT = r => '(' + (isFinite(r.a.v) ? ptT(r.a).replace(/^≈ /, '') : '−∞') + '; ' + (isFinite(r.b.v) ? ptT(r.b).replace(/^≈ /, '') : '+∞') + ')';
    rows.forEach(r => {
      const H = r.sx > 0 ? 'вправо' : r.sx < 0 ? 'влево' : '', V = r.sy > 0 ? 'вверх' : r.sy < 0 ? 'вниз' : '';
      const ar = r.sx > 0 ? (r.sy > 0 ? '↗' : r.sy < 0 ? '↘' : '→') : r.sx < 0 ? (r.sy > 0 ? '↖' : r.sy < 0 ? '↙' : '←') : r.sy > 0 ? '↑' : '↓';
      const sg = s => s > 0 ? ' &gt; 0' : s < 0 ? ' &lt; 0' : ' = 0';
      r.e1 = endH(r.a, 1); r.e2 = endH(r.b, -1); r.ar = ar;
      L4.push('<b>' + th + ' ∈ ' + ivT(r) + '</b>', x1 + sg(r.sx) + ', ' + y1 + sg(r.sy) + ' ⇒ ' + ar + ' ' + [H, V].filter(Boolean).join(' и '),
        y2 + sg(r.s2) + (r.s2 ? ' ⇒ ' + (r.s2 > 0 ? '∪ выпукла вниз' : '∩ выпукла вверх') : ' ⇒ отрезок прямой'), 'от ' + r.e1.h + ' к ' + r.e2.h);
    });
    infl.forEach(p => { const q = ptXY(p); L4.push(tEq(p) + ': ' + y2 + ' меняет знак ⇒ перегиб ' + q.h + q.dec); });
    // ---- 5. асимптоты ----
    const AS = [], L5 = [];
    if (line) L4.push('⇒ ' + y2 + ' = 0 всюду, это прямая (или её часть)');
    else rows.forEach(r => [[r.a, 1, r.e1], [r.b, -1, r.e2]].forEach(([p, side, e]) => {
      if (!e.a || !e.b || (!e.a.inf && !e.b.inf)) return;
      const to = th + ' → ' + (isFinite(p.v) ? ptT(p) + (side > 0 ? '+0' : '−0') : p.v > 0 ? '+∞' : '−∞') + ': ' + xh + ' → ' + lH(e.a) + ', ' + yh + ' → ' + lH(e.b);
      L5.push(to);
      const put = a => { if (!AS.some(q => q.h === a.h)) AS.push(a); L5.push('⇒ асимптота ' + a.h); };
      if (e.a.inf && !e.b.inf) { put({ h: yh + ' = ' + lH(e.b), k: 0, b: e.b.v }); return; }
      if (!e.a.inf && e.b.inf) { put({ h: xh + ' = ' + lH(e.a), x: e.a.v }); return; }
      const lim = f => { const q = S(f); let g = q; try { g = niceFrac(q, true).node; } catch (z) {} return limT(g, p, side) || limExp(q, p); };
      const k = lim(MUL([yt, POW(xt, MONE)]));
      if (!k) { L5.push(xh + ' и ' + yh + ' растут без ограничения, асимптоту найти не удалось'); return; }
      if (k.inf || Math.abs(k.v) < 1e-12) { L5.push(I('k') + ' = lim ' + frac(yh, xh) + ' = ' + lH(k) + ' ⇒ наклонной асимптоты нет'); return; }
      const kn = k.val || recog(k.v) || null, b = kn ? lim(ADD([yt, MUL([MONE, kn, xt])])) : null;
      const nval0 = n => evalNode(n, 0), ka = kn && nval0(kn) < 0 ? S(MUL([MONE, kn])) : kn, KX = kn ? (isVal(ka, 1) ? '' : wm(ka)) + xh : '';
      L5.push(I('k') + ' = lim ' + frac(yh, xh) + ' = ' + lH(k));
      if (!b) { L5.push(I('b') + ' = lim (' + yh + ' − ' + I('kx') + ') найти не удалось'); return; }
      if (b.inf || !b.val) { L5.push(I('b') + ' = lim (' + yh + ' − ' + I('kx') + ') = ' + lH(b) + ' ⇒ наклонной асимптоты нет'); return; }
      L5.push(I('b') + ' = lim (' + yh + (nval0(kn) < 0 ? ' + ' : ' − ') + KX + ') = ' + lH(b));
      put({ h: yh + ' = ' + R(S(ADD([MUL([kn, X]), b.val]))), k: k.v, b: b.v });
    }));
    // открытые концы: точка не достигается
    const open = [];
    rows.forEach(r => [[r.a, r.e1, 1], [r.b, r.e2, -1]].forEach(([p, e, side]) => { if (e.a && e.b && !e.a.inf && !e.b.inf && !e.a.at) { const to = th + ' → ' + (isFinite(p.v) ? ptT(p) + (side > 0 ? '+0' : '−0') : p.v > 0 ? '+∞' : '−∞'); const on = rows.some(z => [z.e1, z.e2].some(w => w.a && w.b && w.a.at && near(w.a.v, e.a.v) && near(w.b.v, e.b.v))); L5.push(to + ': приближаемся к ' + e.h + (on ? '' : ', но не доходим')); if (!on && !open.some(q => near(q.x, e.a.v) && near(q.y, e.b.v))) open.push({ x: e.a.v, y: e.b.v }); } }));
    steps.push({ cap: '4. Куда идёт кривая, когда t растёт', h: L4, note: xh + '′ &gt; 0 — вправо, ' + yh + '′ &gt; 0 — вверх' });
    let num = 5; if (L5.length) steps.push({ cap: num++ + '. Уходим в бесконечность: асимптоты', h: L5 });
    // ---- 6. точки ----
    let T = uniqPts(ends.filter(okPt).concat(crit, cx, cy, infl).map(p => ({ node: p.node, v: p.v })));
    const e0 = Math.max(0, ...T.map(p => Math.max(Math.abs(FX(p.v)), Math.abs(FY(p.v))))), ext0 = e0 > 0.3 ? 2.6 * e0 : 4, isTr = trigNodes(xt, trigNodes(yt, [])).length > 0;
    const extra = v => { const n = recogT(v), p = n ? mkPt(n) : { node: null, v }; if (!okPt(p) || Math.max(Math.abs(FX(v)), Math.abs(FY(v))) > ext0 || T.some(q => same(p, q) || Math.hypot(FX(v) - FX(q.v), FY(v) - FY(q.v)) < 0.12 * Math.max(e0, 1))) return 0; T.push(p); return 1; };
    const extras = (vs, k) => { for (const v of vs) { if (k <= 0) return; k -= extra(v); } };
    const n0 = T.length;
    rows.forEach(r => {
      const fa = isFinite(r.a.v), fb = isFinite(r.b.v), far = e => e.a && e.b && (e.a.inf || e.b.inf) ? 2 : 1;
      if (T.length > 8) return;
      if (fa && fb) { if (n0 < 4 || !okPt(r.a) || !okPt(r.b)) extras(isTr ? [r.m].concat([4, 6, 3, 12].flatMap(d => Array.from({ length: 4 * d }, (_, k) => (k + 1) * Math.PI / d).sort((p, q) => Math.abs(p - r.m) - Math.abs(q - r.m)))).filter(v => v > r.a.v + 1e-6 && v < r.b.v - 1e-6 && recogT(v)) : [niceTest(r.a.v, r.b.v)].concat([2, 4, 10].flatMap(d => { const o = []; for (let k = Math.floor(r.a.v * d) + 1; k / d < r.b.v && o.length < 20; k++) o.push(k / d); return o.sort((p, q) => Math.abs(p - r.m) - Math.abs(q - r.m)); })), 1); }
      else if (fa) { const f = Math.floor(r.a.v + 1e-9); extras([f + 1, f + 2, f + 1.5, f + 0.5].filter(v => v > r.a.v), far(r.e2)); }
      else if (fb) { const c = Math.ceil(r.b.v - 1e-9); extras([c - 1, c - 2, c - 1.5, c - 0.5].filter(v => v < r.b.v), far(r.e1)); }
      else extras([0, 1, -1, 2, -2], 5);
    });
    T = uniqPts(T);
    const pts = [], L6 = [];
    T.forEach(p => { const q = ptXY(p), o = pts.find(z => near(z.x, q.x) && near(z.y, q.y)); if (o) o.t.push(p); else pts.push({ x: q.x, y: q.y, h: q.h, dec: q.dec, t: [p] }); });
    pts.forEach((q, i) => { q.n = i + 1; L6.push('<b>' + q.n + ')</b> ' + tList(q.t) + ': ' + q.h + q.dec); });
    steps.push({ cap: num++ + '. Точки по порядку', h: L6, note: 'подставляем ' + th + ' в ' + xh + '(' + th + ') и ' + yh + '(' + th + ')' });
    // ---- 7. рисуем ----
    const L7 = ['%G%', (pts.length > 1 ? 'ставим точки 1–' + pts.length + ' и соединяем их, пока ' + th + ' растёт, по стрелкам из шага 4' : 'ведём кривую по стрелкам из шага 4')];
    if (AS.length) L7.push('пунктир — асимптоты: ' + AS.map(a => a.h).join(', '));
    if (symL.length) L7.push('бледную часть получаем так: ' + symL.join(', потом '));
    if (per && per.T && !per.closed) L7.push('дальше такие же куски со сдвигом');
    if (spiral) L7.push('дальше витки продолжаются');
    steps.push({ cap: num + '. Рисуем', h: L7, ans: false });
    steps.forEach(st => { st.h = [].concat(st.h).map(h => h.replace(/<wbr>/g, '')); });
    return { steps, pts: pts.map(p => ({ x: p.x, y: p.y, n: p.n })), maps, AS, open, unbounded: rows.some(r => [r.e1, r.e2].some(e => !e.a || !e.b || e.a.inf || e.b.inf)) && !(spiral), spiral,
      rows: rows.map(r => ({ a: r.a.v, b: r.b.v, sx: r.sx, sy: r.sy, s2: r.s2, m: r.m })), lo, hi, xt, yt, X: FX, Y: FY };
  }

  /* =====================================================================
     ПРЕДЕЛЫ v34. Часть 1: точный счёт. Каждое выражение раскладываем при X → +∞
     по шкале роста e^(…) · Xᵖ · (ln X)^q · (ln ln X)^r, держим n старших членов.
     Точку a переносим так: x = a ± 1/X, −∞: x = −X.
     ===================================================================== */
  const LIM = (function () {
    const no = m => { const e = new Error(m); e.lim = m; return e; };          // PREC — мало членов, DOM — не определено, OSC — колебания
    const nv = n => evalNode(n, 0);
    const cA = (a, b) => isNum(a) && isNum(b) ? nadd(a, b) : S(ADD([a, b]));
    const cM = (a, b) => isNum(a) && isNum(b) ? nmul(a, b) : S(MUL([a, b]));
    const isZ = c => isNum(c) ? c.p === 0n : !hasX(c) && Math.abs(nv(c)) < 1e-13;
    const M1 = { E: [], p: ZERO, q: ZERO, r: ZERO, w: ZERO };
    const mono = o => Object.assign({ E: [], p: ZERO, q: ZERO, r: ZERO, w: ZERO }, o);
    const LN1 = mono({ q: ONE }), LN2 = mono({ r: ONE }), LN3 = mono({ w: ONE });
    const mk = m => m.k || (m.k = m.E.map(t => key(t.c) + '@' + mk(t.m)).sort().join('&') + '|' + key(m.p) + '|' + key(m.q) + '|' + key(m.r) + '|' + key(m.w));
    function mergeE(a, b, s) {
      const map = new Map();
      a.forEach(t => map.set(mk(t.m), { c: t.c, m: t.m }));
      b.forEach(t => { const k = mk(t.m), c = s < 0 ? cM(MONE, t.c) : t.c; if (map.has(k)) { const o = map.get(k), z = cA(o.c, c); if (isZ(z)) map.delete(k); else map.set(k, { c: z, m: t.m }); } else map.set(k, { c, m: t.m }); });
      return [...map.values()];
    }
    const mMul = (a, b) => ({ E: mergeE(a.E, b.E, 1), p: cA(a.p, b.p), q: cA(a.q, b.q), r: cA(a.r, b.r), w: cA(a.w, b.w) });
    const mPow = (a, k) => ({ E: a.E.map(t => ({ c: cM(t.c, k), m: t.m })), p: cM(a.p, k), q: cM(a.q, k), r: cM(a.r, k), w: cM(a.w, k) });
    function mSgn(a) {                         // ln(моном) → +∞ (1), −∞ (−1) или 0
      const d = a.E.slice();
      if (!isZ(a.p)) d.push({ c: a.p, m: LN1 }); if (!isZ(a.q)) d.push({ c: a.q, m: LN2 }); if (!isZ(a.r)) d.push({ c: a.r, m: LN3 });
      if (!d.length) return isZ(a.w) ? 0 : Math.sign(nv(a.w));
      let b = d[0]; for (const t of d.slice(1)) if (mCmp(t.m, b.m) > 0) b = t;
      return Math.sign(nv(b.c));
    }
    function mCmp(a, b) { return mk(a) === mk(b) ? 0 : mSgn({ E: mergeE(a.E, b.E, -1), p: cA(a.p, cM(MONE, b.p)), q: cA(a.q, cM(MONE, b.q)), r: cA(a.r, cM(MONE, b.r)), w: cA(a.w, cM(MONE, b.w)) }); }
    const mMax = (a, b) => a === null ? b : b === null ? a : mCmp(a, b) >= 0 ? a : b;
    let NT = 4, OPS = 0;
    const tick = k => { OPS += k; if (OPS > 60000) throw no('LONG'); };
    function norm(ts, O) {
      const map = new Map(); tick(ts.length);
      for (const t of ts) { const k = mk(t.m), o = map.get(k), a = hasX(t.c) ? 1 : Math.abs(nv(t.c)); if (o) { o.c.push(t.c); o.a = Math.max(o.a, a); } else map.set(k, { m: t.m, c: [t.c], a }); }
      let out = [];
      for (const o of map.values()) {
        let c = o.c.length === 1 ? o.c[0] : S(ADD(o.c));
        if (o.c.length > 1 && !isNum(c)) { if (hasX(c)) { try { c = trig1(S(expandAll(c))); } catch (e) {} } else if (Math.abs(nv(c)) < 1e-12 * o.a) c = ZERO; else if (size(c) > 12) { try { const q = S(expandAll(c)); if (size(q) < size(c)) c = q; } catch (e) {} } }
        if (isNum(c) && c.p === 0n) continue;
        if (!hasX(c) && !isFinite(nv(c))) throw no('DOM');
        out.push({ m: o.m, c });
      }
      out.sort((a, b) => mCmp(b.m, a.m));
      if (O) out = out.filter(t => mCmp(t.m, O) > 0);
      if (out.length > NT) { O = mMax(O, out[NT].m); out = out.slice(0, NT); }
      return { t: out, O };
    }
    const con = c => ({ t: isZ(c) ? [] : [{ m: M1, c }], O: null });
    const add = l => { let O = null, t = []; l.forEach(s => { O = mMax(O, s.O); t = t.concat(s.t); }); return norm(t, O); };
    const ld = s => s.t.length ? s.t[0].m : s.O;
    function mul(a, b) {
      if ((!a.t.length && !a.O) || (!b.t.length && !b.O)) return { t: [], O: null };
      let O = null; if (a.O) O = mMax(O, mMul(a.O, ld(b))); if (b.O) O = mMax(O, mMul(b.O, ld(a)));
      const t = []; a.t.forEach(x => b.t.forEach(y => t.push({ m: mMul(x.m, y.m), c: cM(x.c, y.c) })));
      return norm(t, O);
    }
    const scale = (s, c, m) => ({ t: s.t.map(x => ({ m: m ? mMul(x.m, m) : x.m, c: cM(x.c, c) })), O: s.O && m ? mMul(s.O, m) : s.O });
    // колеблющийся коэффициент: какие значения принимает
    function osc(c) { let lo = Infinity, hi = -Infinity; for (let i = 0; i < 900; i++) { const v = evalNode(c, 40 + i * 0.7391 + i * i * 0.013); if (!isFinite(v)) return null; lo = Math.min(lo, v); hi = Math.max(hi, v); } return { lo, hi }; }
    function powS(s, al) {
      if (!isNum(al)) return expS(scale(lnS(s), al));
      if (!s.t.length) { if (s.O === null) { if (al.p > 0n) return { t: [], O: null }; throw no('DOM'); } if (al.p > 0n) return { t: [], O: mPow(s.O, al) }; throw no('PREC'); }
      const L = s.t[0]; let ca;
      if (hasX(L.c)) { if (al.p > 0n && isInt(al)) { let r = con(ONE); for (let i = 0n; i < al.p; i++) r = mul(r, s); return r; } const o = osc(L.c); if (!o || (o.lo < 0.02 && o.hi > -0.02)) throw no('OSC'); ca = S(POW(L.c, al)); }
      else if (nv(L.c) < 0 && !isInt(al)) { if (al.q % 2n === 0n) throw no('DOM'); ca = S(POW(S(MUL([MONE, L.c])), al)); if (al.p % 2n !== 0n) ca = cM(MONE, ca); }
      else ca = S(POW(L.c, al));
      const W = scale({ t: s.t.slice(1), O: s.O }, S(POW(L.c, MONE)), mPow(L.m, MONE));
      return scale(binom(W, k => ndiv(nadd(al, N(-(k - 1))), N(k)), isInt(al) && al.p > 0n ? Number(al.p) : Infinity), ca, mPow(L.m, al));
    }
    function binom(W, ratio, kmax) {           // Σ cₖ Wᵏ, cₖ = cₖ₋₁·ratio(k)
      let res = con(ONE), term = con(ONE);
      if (!W.t.length && !W.O) return res;
      for (let k = 1; k <= kmax; k++) {
        term = scale(mul(term, W), ratio(k)); if (!term.t.length && !term.O) return res;
        res = add([res, term]);
        if (!term.t.length || (res.O && mCmp(term.t[0].m, res.O) <= 0)) return res;
        if (k > 40) return { t: res.t, O: mMax(res.O, ld(mul(term, W))) };
      }
      return res;
    }
    const split = s => { if (s.O && mSgn(s.O) >= 0) throw no('PREC'); return { big: s.t.filter(t => mSgn(t.m) > 0), c0: (s.t.find(t => mSgn(t.m) === 0) || { c: ZERO }).c, w: { t: s.t.filter(t => mSgn(t.m) < 0), O: s.O } }; };
    function expS(s) {
      const { big, c0, w } = split(s); if (big.some(t => hasX(t.c))) throw no('OSC');
      const m = mono({}); m.E = [];
      big.forEach(t => { const k = mk(t.m); if (k === mk(LN1)) m.p = cA(m.p, t.c); else if (k === mk(LN2)) m.q = cA(m.q, t.c); else if (k === mk(LN3)) m.r = cA(m.r, t.c); else m.E.push(t); });
      return scale(binom(w, k => N(1, k), Infinity), S(FN('exp', c0)), m);
    }
    function lnS(s) {
      if (!s.t.length) throw no(s.O ? 'PREC' : 'DOM');
      const L = s.t[0]; if (hasX(L.c)) { const o = osc(L.c); if (!o || o.lo < 0.02) throw no('OSC'); } else if (nv(L.c) <= 0) throw no('DOM');
      const W = scale({ t: s.t.slice(1), O: s.O }, S(POW(L.c, MONE)), mPow(L.m, MONE)), o = [con(S(FN('ln', L.c)))];
      if (!isZ(L.m.w)) throw no('LONG');
      o.push({ t: L.m.E.concat([[L.m.p, LN1], [L.m.q, LN2], [L.m.r, LN3]].filter(z => !isZ(z[0])).map(z => ({ c: z[0], m: z[1] }))), O: null });
      if (W.t.length || W.O) { const q = mul(W, binom(W, k => N(-k, k + 1), Infinity)); o.push(q); }
      return add(o);
    }
    const mNode = m => MUL([m.E.length ? FN('exp', ADD(m.E.map(t => MUL([t.c, mNode(t.m)])))) : ONE, POW(X, m.p), POW(FN('ln', X), m.q), POW(FN('ln', FN('ln', X)), m.r)]);
    const macS = (w, f) => {                   // нечётные/чётные ряды в нуле
      let res = con(mac(f, 0) || ZERO), term = con(ONE); if (!w.t.length && !w.O) return res;
      for (let k = 1; k <= 15; k++) { term = mul(term, w); const a = mac(f, k); if (a === null || a === undefined) return { t: res.t, O: mMax(res.O, ld(term)) }; if (!isZ(a)) res = add([res, scale(term, a)]); if (!term.t.length || (res.O && mCmp(term.t[0].m, res.O) <= 0)) return res; }
      return { t: res.t, O: mMax(res.O, ld(mul(term, w))) };
    };
    function sc(f, s) {
      const { big, c0, w } = split(s);
      const B = big.length ? S(ADD(big.map(t => MUL([t.c, mNode(t.m)])).concat([c0]))) : c0;
      const z = q => { const c = S(FN(q, B)); return !hasX(c) && Math.abs(nv(c)) < 1e-14 ? ZERO : c; };
      const a = z(f), b = f === 'sin' ? z('cos') : cM(MONE, z('sin'));
      return add([scale(macS(w, 'cos'), a), scale(macS(w, 'sin'), b)].map(q => ({ t: q.t.filter(t => !isZ(t.c)), O: q.O })));
    }
    function g(n) {
      tick(1);
      switch (n.t) {
        case 'num': case 'const': return con(n);
        case 'var': return { t: [{ m: mono({ p: ONE }), c: ONE }], O: null };
        case 'add': return add(n.a.map(g));
        case 'mul': return n.a.map(g).reduce((a, b) => mul(a, b));
        case 'pow': if (hasX(n.e)) return expS(mul(g(n.e), lnS(g(n.b)))); return powS(g(n.b), S(n.e));
      }
      const u = n.u, f = n.f;
      if (f === 'exp') return expS(g(u));
      if (f === 'ln') return lnS(g(u));
      const s = g(u);
      const top = s.t.length ? mSgn(s.t[0].m) : -1;
      if (top > 0 && hasX(s.t[0].c) && f !== 'sin' && f !== 'cos' && f !== 'abs') throw no('OSC');
      const osB = () => { const w = split(s); if (hasX(w.c0)) { const c = S(FN(f, w.c0)); if (!osc(c)) throw no('OSC'); return { t: [{ m: M1, c }], O: mono({ E: [], q: N(-1, 1) , p: ZERO }) }; } return null; };
      switch (f) {
        case 'sin': case 'cos': { const w = split(s); if (hasX(w.c0) || w.big.some(t => hasX(t.c))) { return { t: [{ m: M1, c: S(FN(f, u)) }], O: null }; } return sc(f, s); }
        case 'tan': return mul(sc('sin', s), powS(sc('cos', s), MONE));
        case 'cot': return mul(sc('cos', s), powS(sc('sin', s), MONE));
        case 'abs': { if (!s.t.length) { if (s.O) throw no('PREC'); return s; } if (hasX(s.t[0].c)) return { t: [{ m: s.t[0].m, c: S(FN('abs', s.t[0].c)) }], O: s.t[1] ? s.t[1].m : s.O }; return nv(s.t[0].c) < 0 ? scale(s, MONE) : s; }
        case 'sinh': case 'cosh': case 'tanh': {
          if (top < 0) return macS(s, f);
          const p = expS(s), q = expS(scale(s, MONE)), sh = scale(add([p, scale(q, MONE)]), HALF), ch = scale(add([p, q]), HALF);
          return f === 'sinh' ? sh : f === 'cosh' ? ch : mul(sh, powS(ch, MONE));
        }
        case 'arccot': return add([con(S(MUL([HALF, CPI]))), scale(g(FN('arctan', u)), MONE)]);
        case 'arctan': {
          if (top > 0) { const sg = nv(s.t[0].c) > 0 ? ONE : MONE; return add([con(S(MUL([sg, HALF, CPI]))), scale(macS(powS(s, MONE), 'arctan'), MONE)]); }
          const o = osB(); if (o) return o; return taylorS('arctan', s);
        }
        case 'arcsin': case 'arccos': {
          if (top > 0) throw no('DOM');
          const { c0, w } = split(s), v = hasX(c0) ? NaN : nv(c0);
          if (isNaN(v)) return osB();
          if (Math.abs(v) > 1 + 1e-12) throw no('DOM');
          if (Math.abs(Math.abs(v) - 1) < 1e-12) {
            const z = scale(w, N(v > 0 ? -1 : 1, 2)); if (z.t.length && nv(z.t[0].c) < 0) throw no('DOM');
            const h = scale(macS(powS(z, HALF), 'arcsin'), N(2));                    // arccos|u| = 2·arcsin√((1−|u|)/2)
            const ac = v > 0 ? h : add([con(CPI), scale(h, MONE)]);
            return f === 'arccos' ? ac : add([con(S(MUL([HALF, CPI]))), scale(ac, MONE)]);
          }
          const r = taylorS('arcsin', s); return f === 'arcsin' ? r : add([con(S(MUL([HALF, CPI]))), scale(r, MONE)]);
        }
      }
      if (f === 'fact') {
        if (top <= 0 || hasX(s.t[0].c) || nv(s.t[0].c) < 0) throw no('DOM');
        const l = lnS(s), iv = powS(s, MONE), st = add([mul(s, l), scale(s, MONE), scale(l, HALF), con(S(MUL([HALF, FN('ln', MUL([N(2), CPI]))]))), scale(iv, N(1, 12)), scale(powS(s, N(-3)), N(-1, 360))]);
        return expS({ t: st.t, O: mMax(st.O, mPow(s.t[0].m, N(-5))) });
      }
      throw no('LONG');
    }
    function taylorS(f, s) {
      const { c0, w } = split(s); if (isZ(c0)) return macS(w, f);
      let res = con(S(FN(f, c0))), term = con(ONE); if (!w.t.length && !w.O) return res;
      for (let k = 1; k <= Math.min(NT + 1, 7); k++) { term = mul(term, w); const a = derAt(f, c0, k); if (!isZ(a)) res = add([res, scale(term, a)]); if (!term.t.length || (res.O && mCmp(term.t[0].m, res.O) <= 0)) return res; }
      return { t: res.t, O: mMax(res.O, ld(mul(term, w))) };
    }
    function valueInf(n) {                     // lim n при X → +∞ → {k:'num',c} | {k:'inf',s} | {k:'dne',o} | {k:'dom'}
      let last = null;
      for (const nt of [2, 4, 7, 12, 20]) {
        NT = nt; OPS = 0; dcache.clear();
        let s; try { s = g(n); } catch (e) { if (!e.lim) throw e; last = e.lim; if (e.lim === 'PREC') continue; if (e.lim === 'DOM') return { k: 'dom' }; if (e.lim === 'OSC') return { k: 'dne', o: null }; return null; }
        if (!s.t.length) { if (s.O === null) return { k: 'num', c: ZERO, zero: true }; if (mSgn(s.O) < 0 && nt >= 7) return { k: 'num', c: ZERO }; last = 'PREC'; continue; }
        const L = s.t[0], sg = mSgn(L.m);
        if (hasX(L.c)) {
          if (sg < 0) return { k: 'num', c: ZERO, osc: true };
          const o = osc(L.c); if (!o) return { k: 'dne', o: null };
          if (sg === 0) { if (s.t.length === 1 && s.O && mSgn(s.O) >= 0) continue; return o.hi - o.lo < 1e-9 ? { k: 'num', c: recogT((o.lo + o.hi) / 2) || ZERO } : { k: 'dne', o }; }
          return o.lo > 0.02 ? { k: 'inf', s: 1 } : o.hi < -0.02 ? { k: 'inf', s: -1 } : { k: 'dne', o: null };
        }
        return sg > 0 ? { k: 'inf', s: Math.sign(nv(L.c)), L } : sg < 0 ? { k: 'num', c: ZERO, L } : { k: 'num', c: L.c, L };
      }
      return null;
    }
    // подстановка точки: сторона d = ±1
    const toInf = (n, a, d) => a.kind === 'inf' ? (a.sign > 0 ? n : S(subs(n, MUL([MONE, X])))) : S(subs(n, isVal(S(a.node), 0) ? MUL([N(d), POW(X, MONE)]) : ADD([a.node, MUL([N(d), POW(X, MONE)])])));
    /* ---------- Часть 2: решение по шагам ---------- */
    const NO = m => { const e = new Error('NO ' + (m || '')); e.no = true; return e; };
    const uniq = a => [...new Set(a)];
    const hint = h => '<span class="hint">' + h + '</span>';
    const num = (n, v) => S(n), neg1 = n => S(MUL([MONE, n])), sub1 = (a, b) => S(ADD([a, MUL([MONE, b])])), div = (a, b) => S(MUL([a, POW(b, MONE)]));
    const at0 = c => c.a.kind === 'num' && isVal(S(c.a.node), 0), isInf = c => c.a.kind === 'inf';
    const ordN = (n, inf) => {                        // число в сумме ставим в конец: 4ˣ − 2 + 5ˣ → 4ˣ + 5ˣ − 2
      if (!hasX(n) || isNum(n)) return n; const mk2 = o => { o._s = true; return o; };
      if (n.t === 'add') { let a = n.a.map(q => ordN(q, inf)); if (a.length > 1 && !polyCoeffs(n)) { const k = a.filter(t => !hasX(t)), x = a.filter(hasX), p = x.filter(t => !splitSign(t).neg), m = x.filter(t => splitSign(t).neg); a = p.length ? p.concat(m, k) : k.concat(m); if (inf && k.length && k.every(t => !splitSign(t).neg) && x.every(t => { const v = Math.abs(evalNode(t, inf * 1e4)); return v < 0.3; })) a = k.concat(p, m); } return mk2({ t: 'add', a }); }
      if (n.t === 'mul') return mk2({ t: 'mul', a: n.a.map(q => ordN(q, inf)) }); if (n.t === 'pow') return mk2({ t: 'pow', b: ordN(n.b, inf), e: ordN(n.e, inf) }); if (n.t === 'fn') return mk2({ t: 'fn', f: n.f, u: ordN(n.u, inf) }); return n;
    };
    const plainT = h => { let p; do { p = h; h = h.replace(/<span class="frac"><span class="fn">((?:(?!<span class="frac">).)*?)<\/span><span class="fd">((?:(?!<span class="frac">).)*?)<\/span><\/span>/g, '$1/$2'); } while (p !== h); return h.replace(/<[^>]+>/g, ''); };
    const H = (n, c) => R((c.v === 'n' ? dnm : z => z)(ordN(S(n), isInf(c) ? c.a.sign : 0))).replace(/<i>x<\/i>/g, '<i>' + c.v + '</i>');
    const vI = c => '<i>' + c.v + '</i>';
    const ptC = c => isInf(c) ? (c.a.sign > 0 ? '+∞' : '−∞') : (c.d && at0(c) ? '' : R(S(c.a.node))) + (c.d > 0 ? '+0' : c.d < 0 ? '−0' : '');
    const LM = c => '<span class="lm">lim<sub>' + vI(c) + '→' + ptC(c) + '</sub></span> ';
    const lim1 = (n, c) => LM(c) + (S(n).t === 'add' ? par(H(S(n), c)) : H(S(n), c));
    const cc = (c, o) => Object.assign({}, c, o);
    const factorsOf = n => n.t === 'mul' ? n.a : [n];
    const termsOf = n => n.t === 'add' ? n.a : [n];
    const baseExp = f => f.t === 'pow' && !hasX(f.e) ? [f.b, S(f.e)] : [f, ONE];
    const has = (n, t) => !!(t(n) || (n.a && n.a.some(q => has(q, t))) || (n.b && (has(n.b, t) || has(n.e, t))) || (n.u && has(n.u, t)));
    const hasFn = (n, fs) => has(n, q => q.t === 'fn' && fs.includes(q.f) && hasX(q.u));
    const hasRootX = n => has(n, q => q.t === 'pow' && hasX(q.b) && !hasX(q.e) && !isInt(S(q.e)));
    const hasPowX = n => has(n, q => q.t === 'pow' && hasX(q.e));
    const algebraic = n => !has(n, q => (q.t === 'fn' && hasX(q.u)) || (q.t === 'pow' && hasX(q.e)));
    // ---- значение предела в контексте ----
    let VC = new Map();
    function same(p, q) { if (!p || !q || p.k !== q.k) return false; if (p.k === 'num') { const a = nv(p.c), b = nv(q.c); return Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a)); } if (p.k === 'inf') return p.s === q.s; return true; }
    function val(n, c) {
      n = S(n); if (!hasX(n)) { const v = nv(n); return isFinite(v) ? { k: 'num', c: n } : { k: 'dom' }; }
      const k = key(n) + '@' + (isInf(c) ? c.a.sign + 'i' : key(S(c.a.node)) + '/' + c.d); if (VC.has(k)) return VC.get(k);
      let r;
      if (isInf(c)) r = valueInf(toInf(n, c.a, 1));
      else if (c.d) r = valueInf(toInf(n, c.a, c.d));
      else {
        const L = valueInf(toInf(n, c.a, -1)), P = valueInf(toInf(n, c.a, 1));
        if (!L || !P) r = null;
        else if (same(L, P)) r = L.k === 'dne' ? { k: 'dne', osc: true, o: L.o, L, P } : Object.assign({}, P, { L, P });
        else if (L.k === 'dom') r = Object.assign({}, P, { only: 1 }); else if (P.k === 'dom') r = Object.assign({}, L, { only: -1 });
        else if (L.k === 'inf' && P.k === 'inf') r = { k: 'inf', s: 0, L, P };
        else r = { k: 'dne', L, P };
      }
      VC.set(k, r); return r;
    }
    const valH = v => !v ? '?' : v.k === 'num' ? R(nice(v.c)) : v.k === 'inf' ? (v.s > 0 ? '+∞' : v.s < 0 ? '−∞' : '∞') : 'не существует';
    // ---- красивое число ----
    function nice(c) {
      c = S(c); if (isNum(c)) { if (c.p > 999999n || c.p < -999999n || c.q > 999999n) { const ap = c.p < 0n ? -c.p : c.p; for (let k = 60; k > 1; k--) { const p = iroot(ap, k), q = iroot(c.q, k); if (p !== null && q !== null && (p > 1n || q > 1n)) { const w = { t: 'pow', b: N(p, q), e: N(k), _s: true }; return c.p < 0n ? { t: 'mul', a: [MONE, w], _s: true } : w; } } } return c; }
      try { const q = S(expandAll(c)); if (size(q) < size(c)) c = q; } catch (e) {}
      const nc = nv(c), r = Math.abs(nc) < 1e4 ? recogT(nc) : null; if (r && size(r) < size(c) && !/ln/.test(key(c))) return r;
      if (c.t === 'fn' && c.f === 'exp') { const p = expNice(c.u); if (p) return p; if (isNum(c.u) && c.u.q > 1n && c.u.q < 10n) return POW(CE, c.u); }
      if (c.t === 'mul' || c.t === 'pow') {      // корень из знаменателя наверх: 1/(2√2) → √2/4
        let co = ONE; const o = []; let bad = false;
        factorsOf(c).forEach(f => { if (isNum(f)) co = nmul(co, f); else if (f.t === 'pow' && isInt(f.b) && isNum(f.e) && f.e.p < 0n && f.e.q <= 3n && f.b.p > 0n) { co = ndiv(co, f.b); o.push(S(POW(f.b, nadd(f.e, ONE)))); if (nadd(f.e, ONE).p < 0n) bad = true; } else o.push(f); });
        if (!bad) c = S(MUL([co].concat(o)));
      }
      const ln = lnNice(c); return ln || c;
    }
    function lnParts(u) {                      // Σ qᵢ·ln aᵢ + q₀
      const out = []; let q0 = ZERO;
      try { u = S(expandAll(u)); } catch (e) {}
      for (const t of termsOf(S(u))) { if (isNum(t)) { q0 = nadd(q0, t); continue; } const [k, r] = splitCoef(t); if (r && r.t === 'fn' && r.f === 'ln' && isNum(r.u) && r.u.p > 0n) out.push([k, r.u]); else return null; }
      return { out, q0 };
    }
    function expNice(u) {
      const P = lnParts(u); if (!P || !P.out.length || P.q0.p !== 0n) return null;
      let D = 1n; P.out.forEach(([k]) => { D = D * k.q / gcd(D, k.q); });
      let b = ONE; for (const [k, a] of P.out) { const e = k.p * (D / k.q); if (e > 40n || e < -40n) return null; b = nmul(b, S(POW(a, N(e)))); }
      if (b.p > 100000000n || b.q > 100000000n) return null;
      for (let g = D; g > 1n; g--) if (D % g === 0n) { const p = iroot(b.p, Number(g)), q = iroot(b.q, Number(g)); if (p !== null && q !== null) { b = N(p, q); D /= g; break; } }
      if (D === 1n) return b;
      return b.p === 1n ? POW(N(b.q), N(-1, D)) : S(POW(b, N(1, D)));
    }
    function lnNice(c) {
      const [k0, r0] = splitCoef(c), P = r0 && (r0.t === 'add' || c.t === 'add') ? lnParts(c) : null; if (!P || P.out.length < 2 || P.q0.p !== 0n) return null;
      const m = P.out[0][0], ab = m.p < 0n ? nneg(m) : m; let b = ONE;
      for (const [k, a] of P.out) { const e = ndiv(k, ab); if (!isInt(e) || (e.p !== 1n && e.p !== -1n)) return null; b = nmul(b, S(POW(a, e))); }
      return b.p < b.q ? S(MUL([nneg(ab), FN('ln', N(b.q, b.p))])) : S(MUL([ab, FN('ln', b)]));
    }
    // ---- главный член в исходной переменной ----
    function toVar(m, k, c, d) {               // k·моном(X) → узел от x
      if (isInf(c)) { const n = S(MUL([k, mNode(m)])); return c.a.sign > 0 ? n : S(subs(n, MUL([MONE, X]))); }
      const dx = at0(c) ? X : ADD([X, MUL([MONE, c.a.node])]);
      if (!m.E.length && isZ(m.q) && isZ(m.r)) {
        const p = cM(MONE, m.p); if (d > 0) return S(MUL([k, POW(dx, p)]));
        if (isNum(p) && p.q % 2n === 1n) return S(MUL([p.p % 2n === 0n ? k : MUL([MONE, k]), POW(dx, p)]));
        return S(MUL([k, POW(MUL([MONE, dx]), p)]));
      }
      const ad = d > 0 ? S(dx) : S(MUL([MONE, dx])), lnA = FN('ln', ad);          // ln X = −ln|x − a|
      if (!m.E.length) return S(MUL([k, POW(ad, cM(MONE, m.p)), POW(MUL([MONE, lnA]), m.q), POW(FN('ln', MUL([MONE, lnA])), m.r)]));
      return S(subs(MUL([k, mNode(m)]), d > 0 ? POW(dx, MONE) : MUL([MONE, POW(dx, MONE)])));
    }
    const LC = new Map();
    function lead(n, c) {                      // { n: узел ~, m: моном } или null
      n = S(n); if (!hasX(n)) return { n, m: M1 };
      const kk = key(n) + '@' + (isInf(c) ? c.a.sign + 'i' : key(S(c.a.node)) + '/' + c.d); if (LC.has(kk)) return LC.get(kk);
      const one = d => { const v = valueInf(toInf(n, c.a, d)); return v && v.L ? { n: toVar(v.L.m, v.L.c, c, d), m: v.L.m } : null; };
      let r; if (isInf(c)) r = one(1); else if (c.d) r = one(c.d);
      else { const a = one(-1), b = one(1); r = a && b && (key(a.n) === key(b.n) || Math.abs(evalNode(S(ADD([a.n, MUL([MONE, b.n])])), 0.37)) < 1e-10) ? b : null; if (a && b && !r) r = { sides: true }; }
      LC.set(kk, r); return r;
    }
    const mono1 = (n, c) => {                  // c·(x)ᵖ, ln x, aˣ … — уже главный член
      if (!hasX(n)) return true;
      return factorsOf(n).every(f => { const [b, e] = baseExp(f); if (!hasX(f)) return true; if (hasX(e)) return false; if (b.t === 'var' || b.t === 'mul' && b.a.length === 2 && isVal(b.a[0], -1) && b.a[1].t === 'var') return true; if (!at0(c) && !isInf(c) && linear(b) && Math.abs(evalNode(b, nv(S(c.a.node)))) < 1e-12) return true; if (!isInf(c) && (b.t === 'pow' || b.t === 'fn' && b.f === 'exp')) { const v = val(b, c); if (!v || v.k === 'dne' || v.k === 'num' && !isZ(v.c)) return false; } if (b.t === 'pow' && hasX(b.e) && !hasX(b.b)) return linear(b.e) !== null; if (b.t === 'fn' && b.f === 'exp') return !!linear(b.u) || factorsOf(S(b.u)).every(q => !hasX(q) || baseExp(q)[0].t === 'var'); if (b.t === 'fn' && b.f === 'ln') return b.u.t === 'var'; return false; });
    };
    // ---- «арифметика» пределов без неопределённостей ----
    const extC = c => {
      const lines = [], put = h => { if (!lines.includes(h)) lines.push(h); };
      const arrow = (n, v) => H(n, c) + ' → ' + (v.k === 'osc' ? 'колеблется' : v.k === 'num' ? R(nice(v.c)) : v.s ? (v.s > 0 ? '+∞' : '−∞') : '∞');
      const E = n => {
        n = S(n);
        if (!hasX(n)) return { k: 'num', c: n };
        if (n.t === 'var') return isInf(c) ? { k: 'inf', s: c.a.sign } : { k: 'num', c: S(c.a.node), pt: true };
        const V = () => { const v = val(n, c); return v && (v.k === 'num' || v.k === 'inf') && !v.only ? v : null; };
        if (n.t === 'add') {
          const q = n.a.map(E); if (q.some(z => !z)) return null;
          const inf = q.filter(z => z.k === 'inf'), os = q.some(z => z.k === 'osc');
          if (inf.length) { if (inf.some(z => z.s !== inf[0].s || (inf.length > 1 && !z.s))) return null; return { k: 'inf', s: inf[0].s }; }
          if (os) return { k: 'osc' }; return { k: 'num', c: S(ADD(q.map(z => z.c))), lim: q.some(z => z.lim) };
        }
        if (n.t === 'mul') {
          const q = n.a.map(E); if (q.some(z => !z)) return null;
          const inf = q.some(z => z.k === 'inf'), zero = q.some(z => z.k === 'num' && isZ(z.c)), os = q.some(z => z.k === 'osc');
          if (inf && zero) return null; if (os) return zero ? { k: 'num', c: ZERO, bnd: true, lim: true } : inf ? null : { k: 'osc' };
          if (inf) { const v = V(); return v && v.k === 'inf' ? v : null; }
          return { k: 'num', c: S(MUL(q.map(z => z.c))), lim: q.some(z => z.lim) };
        }
        if (n.t === 'pow') {
          const b = E(n.b), e = E(n.e); if (b && b.k === 'osc' && isInt(S(n.e)) && S(n.e).p > 0n) return { k: 'osc' }; if (!b || !e || b.k === 'osc' || e.k === 'osc') return null;
          if (!hasX(n.e)) {
            const al = nv(S(n.e));
            if (b.k === 'inf') { const v = V(); if (!v) return null; if (n.b.t !== 'var') put(arrow(n.b, b)); return Object.assign({ lim: true }, v); }
            if (isZ(b.c)) { if (al > 0) return { k: 'num', c: ZERO, lim: b.lim }; const v = V(); if (!v || v.k !== 'inf') return null; return Object.assign({ lim: true }, v); }
            if (nv(b.c) < 0 && !isInt(S(n.e)) && S(n.e).q % 2n === 0n) return null;
            return { k: 'num', c: S(POW(b.c, n.e)), lim: b.lim };
          }
          if (b.k === 'num' && e.k === 'num' && !isZ(b.c)) { if (nv(b.c) <= 0) return null; return { k: 'num', c: S(POW(b.c, e.c)), lim: b.lim || e.lim }; }
          if (b.k === 'num' && e.k === 'inf' && e.s && !isZ(b.c) && Math.abs(nv(b.c) - 1) > 1e-9) { const v = V(); if (!v) return null; if (n.e.t !== 'var') put(arrow(n.e, e)); put(arrow(n, v) + (hasX(n.b) ? ' ' + hint('основание → ' + R(nice(b.c))) : nv(b.c) < 1 !== e.s < 0 && v.k === 'num' ? '' : '')); return Object.assign({ lim: true }, v); }
          if ((b.k === 'inf' || isZ(b.c)) && e.k === 'inf' && e.s) { const v = V(); if (!v) return null; put(arrow(n.b, b) + ', ' + arrow(n.e, e)); return Object.assign({ lim: true }, v); }
          if ((b.k === 'inf' || isZ(b.c)) && e.k === 'num' && !isZ(e.c)) { const v = V(); return v ? Object.assign({ lim: true }, v) : null; }
          return null;
        }
        const u = E(n.u); if (!u || u.k === 'osc' && !['sin', 'cos', 'arctan'].includes(n.f)) return null;
        if ((n.f === 'sin' || n.f === 'cos') && (u.k === 'inf' || u.k === 'osc')) return { k: 'osc' };
        if (u.k === 'osc') return { k: 'osc' };
        if (u.k === 'inf') { const v = V(); if (!v) return null; if (n.u.t !== 'var') put(arrow(n.u, u)); put(arrow(n, v)); return Object.assign({ lim: true }, v); }
        const v = V(); if (!v) return null; if (v.k === 'inf') { put(arrow(n.u, u)); put(arrow(n, v)); return Object.assign({ lim: true }, v); }
        const r = S(FN(n.f, u.c)), rv = nv(r); return isFinite(rv) && Math.abs(rv - nv(v.c)) < 1e-9 * Math.max(1, Math.abs(rv)) ? { k: 'num', c: r, lim: u.lim } : null;
      };
      return { E, lines };
    };
    // тип неопределённости
    function typeOf(f, c) {
      const X2 = extC(c), z = n => X2.E(n) || val(n, c), sh = v => !v ? '?' : v.k === 'inf' ? '∞' : v.k === 'num' ? (isZ(v.c) ? '0' : R(nice(v.c))) : '?';
      if (f.t === 'pow' && hasX(f.e)) { const a = val(f.b, c), b = val(f.e, c); return '{' + sh(a) + '<sup>' + sh(b) + '</sup>}'; }
      if (f.t === 'add') return '{∞ − ∞}';
      const nf = [], df = []; factorsOf(f).forEach(q => { if (q.t === 'pow' && !hasX(q.e) && nv(S(q.e)) < 0) df.push(S(POW(q.b, neg1(q.e)))); else nf.push(q); });
      const A = val(S(MUL(nf.concat([ONE]))), c), B = df.length ? val(S(MUL(df)), c) : null, a = sh(A), b = B ? sh(B) : '';
      if (B && (a === '0' && b === '0' || a === '∞' && b === '∞')) return '{' + frac(a, b) + '}';
      const vs = factorsOf(f).map(q => sh(val(q, c))); if (vs.includes('0') && vs.includes('∞')) return '{0·∞}';
      return '';
    }
    // ---- эквивалентные ----
    const TIL = ' ~ ';
    const grow = (a, b, c) => { const x = lead(a, c), y = lead(b, c); if (!x || !y || x.sides || y.sides) throw NO('grow'); const s = mCmp(x.m, y.m); return s; };   // 1: a главнее b
    const eqN = (a, b) => key(S(a)) === key(S(b));
    const isC0 = v => v && v.k === 'num' && isZ(v.c);
    function chk(h, r, c) { const L = lead(h, c); if (!L || L.sides) return !!r; const x = 0.3712; let a = evalNode(L.n, x), b = evalNode(r.n, x); if (!isFinite(a) || !isFinite(b)) { a = evalNode(L.n, -x); b = evalNode(r.n, -x); } if (!isFinite(a) || Math.abs(a - b) > 1e-9 * Math.max(1, Math.abs(a))) throw NO('eq'); return true; }
    function eq(h, c, dep) {                   // h → 0:  { n, rows }
      h = S(h); dep = dep || 0; if (dep > 7) throw NO('deep');
      if (mono1(h, c)) return { n: h, rows: [] };
      const [k, h1] = splitCoef(h); if (!isVal(k, 1)) { const r = eq(h1, c, dep + 1); return { n: S(MUL([k, r.n])), rows: r.rows }; }
      const r = eq0(h, c, dep); r.n = S(r.n); chk(h, r, c); if (has(r.n, q => q.t === 'pow' && q.b.t === 'mul' && hasX(q.b) && !isInt(S(q.e)))) { const L = lead(h, c); if (L && !L.sides) r.n = L.n; } return r;
    }
    const row = (a, b, c, ex) => H(S(a), c) + TIL + (S(b).t === 'add' ? H(S(b), c) : H(S(b), c)) + (ex || '');
    // u → 0 внутри функции: F(u) ~ k·uᵃ, дальше само u
    function inner(headH, u, mk, c, dep, extra) {
      u = S(u); const q = eq(u, c, dep + 1), n = S(mk(q.n));
      const mid = eqN(u, q.n) ? '' : TIL + H(S(mk(u)), c);
      return { n, rows: q.rows.concat([headH + mid + TIL + H(n, c) + (extra || '')]) };
    }
    function eq0(h, c, dep) {
      if (h.t === 'mul') { const q = h.a.map(f => anyEq(f, c, dep + 1)); return { n: S(MUL(q.map(z => z.n))), rows: uniq(q.flatMap(z => z.rows)) }; }
      if (h.t === 'pow' && !hasX(h.e)) {
        const al = S(h.e), q = anyEq(h.b, c, dep + 1), L = lead(h, c); if (L && L.sides) throw NO('sides');
        let n = S(POW(q.n, al)); if (L && !isInt(al)) n = L.n;
        return { n, rows: q.rows.concat(isInt(al) ? [] : [H(h, c) + TIL + H(n, c)]) };
      }
      if (h.t === 'fn') {
        const u = S(h.u), f = h.f, vu = val(u, c), hh = H(h, c);
        if (['sin', 'tan', 'arcsin', 'arctan', 'sinh', 'tanh'].includes(f) && isC0(vu)) { c.used[f] = 1; return inner(hh, u, z => z, c, dep); }
        if (f === 'ln' && vu && vu.k === 'num' && Math.abs(nv(vu.c) - 1) < 1e-12) {
          const w = less1(u, ONE); c.used.ln = 1; const wh = H(w, c), sg = splitSign(w);
          return inner(plain1(u, w, c) ? hh : hh + ' = ln' + par('1 ' + (sg.neg && w.t !== 'add' ? '− ' + H(sg.body, c) : '+ ' + (w.t === 'add' ? par(wh) : wh))), w, z => z, c, dep);
        }
        if (f === 'arccos' && vu && vu.k === 'num' && Math.abs(nv(vu.c) - 1) < 1e-12) { const w = less1(ONE, u); return inner(hh, w, z => POW(MUL([N(2), z]), HALF), c, dep, ' ' + hint('α = arccos u: 1 − cos α ~ α²/2')); }
      }
      if (h.t === 'add') return eqSum(h, c, dep);
      throw NO('eq form');
    }
    const plain1 = (u, w, c) => u.t === 'add' && u.a.some(t => isVal(t, 1));
    function tidy(n) {                         // дробь с сокращением: (x+1)/(x−2) − 1 → 3/(x−2)
      n = S(n); if (n.t !== 'add') return n;
      let q = n; try { const t = together(n); if (t.df.some(z => hasX(S(z)))) { const P = ratOut(S(expandAll(S(MUL(t.nf.length ? t.nf : [ONE]))))), D = S(MUL(t.df)); q = S(MUL([P, POW(D, MONE)])); if (size(q) > size(n) + 1) q = n; } else { const e = S(expandAll(n)); if (size(e) <= size(n)) q = e; } } catch (e) {}
      return ratOut(q);
    }
    function ratOut(n) {                       // a/2 + b/2 − 1 → (a + b − 2)/2
      n = S(n); if (n.t !== 'add' || polyCoeffs(n)) return n; let L = 1n; n.a.forEach(t => { const k = isNum(t) ? t : splitCoef(t)[0]; L = L * k.q / gcd(L, k.q); });
      return L === 1n || L > 100n ? n : MUL([N(1, L), S(ADD(n.a.map(t => S(MUL([N(L), t])))))]);
    }
    function less1(a, b) {                     // a − b, аккуратно
      const d = S(ADD([a, MUL([MONE, b])])); return tidy(d);
    }
    function anyEq(f, c, dep) {                // множитель: → число, → 0 или → ∞
      f = S(f); if (!hasX(f)) return { n: f, rows: [] }; if (hasFact(f)) throw NO('fact');
      if (mono1(f, c)) return { n: f, rows: [] };
      const v = val(f, c); if (!v) throw NO('val');
      if (v.k === 'num' && !isZ(v.c)) { const E = extC(c).E(f); return { n: v.c, rows: [H(f, c) + ' → ' + R(nice(v.c))], cst: true, easy: !!E }; }
      if (v.k === 'num' && !v.osc) return eq(f, c, dep);
      if (v.k === 'inf') return eqBig(f, c, dep);
      if (v.k === 'dne' && v.osc && dep < 2) return { n: f, rows: [] };
      throw NO('any');
    }
    function eqBig(h, c, dep) {                // h → ∞: старший член
      dep = dep || 0; if (dep > 7) throw NO('deep'); h = S(h); if (mono1(h, c)) return { n: h, rows: [] };
      const fin1 = r => { r.n = S(r.n); chk(h, r, c); return r; };
      if (h.t === 'mul') { const q = h.a.map(f => anyEq(f, c, dep + 1)); return fin1({ n: S(MUL(q.map(z => z.n))), rows: uniq(q.flatMap(z => z.rows)) }); }
      if (h.t === 'pow' && !hasX(h.e)) { const q = anyEq(h.b, c, dep + 1), L = lead(h, c); if (!L || L.sides) throw NO('sides'); const al = S(h.e); return fin1({ n: isInt(al) ? S(POW(q.n, al)) : L.n, rows: q.rows.concat(isInt(al) ? [] : [H(h, c) + TIL + H(L.n, c)]) }); }
      if (h.t === 'add') {
        let b = null; const inf = h.a.filter(t => { const v = val(t, c); return v && v.k === 'inf'; }); if (!inf.length) throw NO('big');
        inf.forEach(t => { if (!b || grow(t, b, c) > 0) b = t; });
        const top = inf.filter(t => grow(t, b, c) === 0), q = top.map(t => eqBig(t, c, dep + 1)), n = S(ADD(q.map(z => z.n))); if (!hasX(n)) throw NO('cancel');
        return fin1({ n, rows: q.flatMap(z => z.rows).concat([H(h, c) + TIL + H(n, c) + ' ' + hint('растёт быстрее всех')]) });
      }
      if (h.t === 'fn') {
        if (h.f === 'ln') {
          const u = S(h.u), v = val(u, c), L = lead(h, c); if (!L || L.sides) throw NO('ln');
          if (v.k === 'inf' || isC0(v)) { const q = anyEq(u, c, dep + 1), n = L.n, nx = S(FN('ln', q.n)); let ex = nx; try { ex = lnOpen(q.n, c); } catch (e) {} return fin1({ n, rows: q.rows.concat([H(h, c) + (eqN(q.n, u) ? '' : TIL + H(nx, c)) + (eqN(ex, nx) || eqN(ex, h) ? '' : ' = ' + H(ex, c)) + (eqN(ex, n) || H(n, c) === H(h, c) || val(sub1(h, n), c) && isC0(val(sub1(h, n), c)) && eqN(q.n, u) ? '' : TIL + H(n, c))]).filter(r => / ~ | = /.test(r)) }); }
        }
        if (h.f === 'sinh' || h.f === 'cosh') { const v = val(h.u, c); if (v.k === 'inf' && v.s) { const n = S(MUL([v.s < 0 && h.f === 'sinh' ? N(-1, 2) : HALF, FN('exp', v.s < 0 ? MUL([MONE, h.u]) : h.u)])); return fin1({ n, rows: [H(h, c) + ' = ' + frac(H(S(FN('exp', h.u)), c) + (h.f === 'sinh' ? ' − ' : ' + ') + H(S(FN('exp', MUL([MONE, h.u]))), c), '2') + TIL + H(n, c)] }); } }
        if (h.f === 'cot') { const q = eq(S(FN('tan', h.u)), c, dep + 1); return fin1({ n: S(POW(q.n, MONE)), rows: q.rows.concat([H(h, c) + ' = ' + frac('1', H(S(FN('tan', h.u)), c)) + TIL + H(S(POW(q.n, MONE)), c)]) }); }
        if (h.f === 'exp') { return lone(h, c); }
      }
      if (h.t === 'pow') return lone(h, c);
      throw NO('big');
    }
    const lone = (h, c) => { const L = lead(h, c); if (L && !L.sides && size(L.n) <= size(h)) return { n: L.n, rows: [H(h, c) + TIL + H(L.n, c)] }; throw NO('exp'); };
    function lnOpen(n, c) { let o = []; if (!isInf(c) && !c.d) return S(FN('ln', n)); const sx = isInf(c) ? 40 : 0.37 * c.d; const fl = factorsOf(S(n)); if (fl.length > 1 && fl.some(f => isNum(f) && f.p < 0n) || fl.some(f => { const v = evalNode(f, sx); return !(v > 0); })) return S(FN('ln', n)); fl.forEach(f => { if (f.t === 'pow') o.push(MUL([f.e, FN('ln', evalNode(f.b, sx) < 0 ? MUL([MONE, f.b]) : f.b)])); else o.push(FN('ln', f)); }); return S(ADD(o)); }
    // T → a ≠ 0: T − a
    function piece(T, a, c, dep) {
      const fs = factorsOf(T), k = []; let co = ONE; fs.forEach(f => { if (!hasX(f)) co = S(MUL([co, f])); else k.push(f); });
      if (!k.length) return { n: ZERO, rows: [] };
      const A = k.length === 1 ? k[0] : null;
      if (!A) {                                 // AB − ab
        const vs = k.map(f => { const v = val(f, c); if (!v || v.k !== 'num' || isZ(v.c)) throw NO('prod'); return v.c; });
        const ps = k.map((f, i) => piece(f, vs[i], c, dep + 1)), pr = S(MUL(vs)), n = S(MUL([co, pr, ADD(ps.map((p, i) => MUL([p.n, POW(vs[i], MONE)])))]));
        const one = vs.every(v => isVal(S(v), 1)); return { n, rows: ps.flatMap(p => p.rows).concat([(one ? H(S(MUL(k)), c) + ' − 1' + TIL + H(S(ADD(ps.map(p => p.n))), c) + ' ' : '') + hint(k.length === 2 ? 'AB − 1 = (A − 1)·B + (B − 1), поэтому главные члены складываются' : 'главные члены множителей складываются')]) };
      }
      const a0 = val(A, c).c, dif = H(A, c) + (isVal(S(a0), 1) ? ' − 1' : nv(a0) < 0 ? ' + ' + H(neg1(a0), c) : ' − ' + (S(a0).t === 'add' ? par(H(S(a0), c)) : H(S(a0), c)));
      const wrap = r => ({ n: S(MUL([co, r.n])), rows: r.rows, big: r.big });
      if (A.t === 'fn') {
        const u = S(A.u), vu = val(u, c); if (!vu || vu.k !== 'num') { // arctg ∞ и т. п.
          if (A.f === 'arctan' && vu && vu.k === 'inf' && vu.s) { const w = S(POW(u, MONE)), r = eq(w, c, dep + 1); return wrap({ n: neg1(r.n), rows: r.rows.concat([dif + ' = −arctg ' + par(H(w, c)) + TIL + H(neg1(r.n), c)]) }); }
          throw NO('piece'); }
        const u0 = vu.c, z0 = isZ(u0), w = z0 ? u : less1(u, u0);
        if (A.f === 'exp') { c.used.exp = 1; return wrap(z0 ? inner(dif, w, z => z, c, dep) : inner(dif + ' = ' + R(nice(a0)) + DOT + par('e<sup>' + H(w, c) + '</sup> − 1'), w, z => MUL([a0, z]), c, dep)); }
        if (A.f === 'cos' && z0) { c.used.cos = 1; const q = inner('1 − ' + H(A, c), w, z => MUL([HALF, POW(z, N(2))]), c, dep); return wrap({ n: neg1(q.n), rows: q.rows }); }
        if (A.f === 'cosh' && z0) return wrap(inner(dif, w, z => MUL([HALF, POW(z, N(2))]), c, dep));
        if (A.f === 'ln') { const w1 = less1(S(expandAll(S(MUL([u, POW(u0, MONE)])))), ONE); c.used.ln = 1; return wrap(inner(dif + ' = ln ' + par('1 + ' + (S(w1).t === 'add' || splitSign(w1).neg ? par(H(w1, c)) : H(w1, c))), w1, z => z, c, dep)); }
        if (A.f === 'arcsin' && Math.abs(Math.abs(nv(u0)) - 1) < 1e-12) { const up1 = nv(u0) > 0, q = eq(less1(ONE, up1 ? u : neg1(u)), c, dep + 1), z = S(POW(MUL([N(2), q.n]), HALF)), n = up1 ? neg1(z) : z; return wrap({ n, rows: q.rows.concat([dif + ' = ' + (up1 ? '−arccos ' : 'arccos ') + par(H(up1 ? u : neg1(u), c)) + TIL + H(n, c) + ' ' + hint('α = arccos u: 1 − cos α ~ α²/2')]) }); }
        const d1 = S(subs(S(diff(FN(A.f, X))), u0)), dv = nv(d1); if (isFinite(dv) && Math.abs(dv) > 1e-12) { const q = eq(w, c, dep + 1); return wrap({ n: S(MUL([d1, q.n])), rows: q.rows.concat([dif + TIL + H(S(MUL([d1, q.n])), c) + ' ' + hint('f(u) − f(u₀) ~ f′(u₀)·(u − u₀)')]) }); }
        throw NO('piece fn');
      }
      if (A.t === 'pow' && hasX(A.e) && !hasX(A.b)) { const e0 = val(A.e, c); if (!e0 || e0.k !== 'num') throw NO('a^'); const w = isZ(e0.c) ? S(A.e) : less1(A.e, e0.c), L = S(FN('ln', A.b)); c.used.exp = 1; return wrap(inner(isZ(e0.c) ? dif : dif + ' = ' + R(nice(a0)) + DOT + par(H(S(POW(A.b, w)), c) + ' − 1'), w, z => MUL([a0, z, L]), c, dep, ' ' + hint('aᵘ − 1 ~ u·ln a'))); }
      if (A.t === 'pow' && hasX(A.e)) { if (!isVal(S(a0), 1)) throw NO('u^v'); const w = S(MUL([A.e, FN('ln', A.b)])); return wrap(inner(dif + ' = e<sup>' + H(w, c) + '</sup> − 1', w, z => z, c, dep)); }
      if (A.t === 'pow') { const al = S(A.e), b0 = val(A.b, c); if (!b0 || b0.k !== 'num' || isZ(b0.c)) throw NO('b^'); const one = isVal(S(b0.c), 1), w = less1(one ? A.b : S(expandAll(S(MUL([A.b, POW(b0.c, MONE)])))), ONE); c.used.pow = 1; const wh = S(w).t === 'add' || splitSign(w).neg ? par(H(w, c)) : H(w, c);
        return wrap(inner(one ? dif : dif + ' = ' + (isVal(S(a0), 1) ? '' : isVal(S(a0), -1) ? '−' : R(nice(a0)) + DOT) + par(H(S(POW(ADD([ONE, w]), al)), c) + ' − 1'), w, z => MUL([a0, al, z]), c, dep, one ? '' : '')); }
      if (A.t === 'add') { const q = eq(less1(A, a0), c, dep + 1); return wrap(q); }
      throw NO('piece');
    }
    function eqSum(h, c, dep) {
      if (polyCoeffs(h) || h.a.every(t => mono1(t, c))) {
        const zs = h.a.filter(t => isC0(val(t, c))); if (zs.length !== h.a.length) throw NO('poly');
        let b = h.a[0]; h.a.forEach(t => { if (grow(t, b, c) > 0) b = t; }); return { n: b, rows: [H(h, c) + TIL + H(b, c) + ' ' + hint('остальное меньше')] };
      }
      // tg u − sin u = tg u·(1 − cos u)
      if (h.a.length === 2) { const t = h.a.map(splitCoef), i = t.findIndex(z => z[1] && z[1].t === 'fn' && z[1].f === 'tan'), j = 1 - i; if (i >= 0 && t[j][1] && t[j][1].t === 'fn' && t[j][1].f === 'sin' && eqN(t[i][1].u, t[j][1].u) && rc(t[i][0], nneg(t[j][0])) === 0) { const p = S(MUL([t[i][0], t[i][1], ADD([ONE, MUL([MONE, FN('cos', t[i][1].u)])])])), q = eq(p, c, dep + 1); return { n: q.n, rows: [H(h, c) + ' = ' + H(p, c)].concat(q.rows) }; } }
      const P = [], heads = [];
      try {
        h.a.forEach(T => {
          if (!hasX(T)) return; const v = val(T, c); if (!v || v.k !== 'num' || v.osc) throw NO('term');
          if (isZ(v.c)) { const r = eq(T, c, dep + 1); P.push({ n: r.n, rows: r.rows, T }); { const s = splitSign(S(T)); heads.push({ neg: s.neg, h: H(s.body, c) }); } }
          else { const r = piece(T, v.c, c, dep + 1); P.push({ n: r.n, rows: r.rows, T }); const nc = nv(v.c) < 0; heads.push(nc ? { neg: true, h: par(H(neg1(T), c) + ' − ' + H(neg1(v.c), c)) } : par(H(T, c) + ' − ' + H(v.c, c))); }
        });
        let b = null; P.forEach(p => { if (!isZ(p.n) && (!b || grow(p.n, b, c) > 0)) b = p.n; }); if (!b) throw NO('all0');
        const tp0 = P.filter(p => !isZ(p.n) && grow(p.n, b, c) === 0), top = tp0.filter(p => !splitSign(S(p.n)).neg).concat(tp0.filter(p => splitSign(S(p.n)).neg)), n = S(expandAll(S(ADD(top.map(p => p.n)))));
        if (!hasX(n)) throw NO('cancel'); const rest = P.length - top.length;
        const L = lead(h, c); if (L && !L.sides && mCmp(lead(n, c).m, L.m) !== 0) throw NO('cancel');
        if (P.length === heads.length) { const ix = P.map((p, i) => i).sort((i, j) => (heads[i].neg ? 1 : 0) - (heads[j].neg ? 1 : 0) || i - j), P2 = ix.map(i => P[i]), h2 = ix.map(i => heads[i]); P.splice(0, P.length, ...P2); heads.splice(0, heads.length, ...h2); }
        const rows = [], grp = P.length > 1 ? H(h, c) + ' = ' + signed(heads.map(q => q.h ? q : { neg: false, h: q })) : '';
        if (grp && P.length > 1 && h.a.some(T => hasX(T) && !isC0(val(T, c)))) rows.push(grp);
        P.forEach(p => rows.push(...p.rows));
        if (P.length > 1) rows.push(H(h, c) + TIL + (top.length > 1 ? signed(top.map(p => { const s = splitSign(S(p.n)); return { neg: s.neg, h: H(s.body, c) }; })) + (size(n) < 60 ? ' = ' + H(collect(n), c) : '') : H(n, c)) + (rest ? ' ' + hint('остальное меньше') : ''));
        return { n: collect(n), rows: uniq(rows), sum: P.length > 1 };
      } catch (e) { if (!e.no && !e.lim) throw e; }
      return eqTaylor(h, c);
    }
    function collect(n) {                      // x·ln4 − x·ln3 → x(ln4 − ln3)
      n = S(n); if (n.t !== 'add') return n; const p = []; let cs = [];
      for (const t of n.a) { const x = [], k = []; factorsOf(t).forEach(f => (hasX(f) ? x : k).push(f)); p.push(S(MUL(x.concat([ONE])))); cs.push(S(MUL(k.concat([ONE])))); }
      if (p.every(q => key(q) === key(p[0]))) return S(MUL([nice(S(ADD(cs))), p[0]])); return n;
    }
    // главные члены сократились: формула Тейлора с o(…)
    function eqTaylor(h, c) {
      const L = lead(h, c); if (!L || L.sides || L.m.E.length || !isZ(L.m.q) || !isZ(L.m.r)) throw NO('taylor'); if (isInf(c) || !at0(c)) throw NO('taylor pt');
      const rows = [hint('главные члены сокращаются ⇒ раскладываем по Тейлору точнее')], ord = cM(MONE, L.m.p), dd = c.d || 1, oh = '<i>o</i>' + par(H(S(POW(isInt(ord) || dd > 0 ? X : MUL([MONE, X]), ord)), c)), cs = [];
      const FL = { sin: 1, cos: 1, exp: 1, tan: 1, arctan: 1, arcsin: 1, ln: 1, sinh: 1, cosh: 1, tanh: 1 }, fm = new Set();
      const scan = n => { if (!hasX(n)) return; if (n.t === 'fn') { if (FL[n.f]) fm.add(n.f); scan(n.u); } else if (n.t === 'pow') { if (hasX(n.e)) { fm.add('exp'); if (hasX(n.b)) fm.add('ln'); } else if (!isInt(S(n.e)) || nv(S(n.e)) < 0) fm.add('pow'); scan(n.b); scan(n.e); } else if (n.a) n.a.forEach(scan); };
      h.a.forEach(T => { if (!mono1(T, c)) scan(T); });
      [...fm].slice(0, 3).forEach(f => rows.push(hint(FORMULA[f])));
      const ex = T => {
        for (const nt of [4, 7, 12, 20]) { NT = nt; OPS = 0; dcache.clear(); let s; try { s = g(toInf(T, c.a, dd)); } catch (e) { if (e.lim === 'PREC') continue; throw e; } if (s.O && mCmp(s.O, L.m) >= 0) continue; const ts = s.t.filter(t => mCmp(t.m, L.m) >= 0); if (ts.some(t => t.m.E.length || !isZ(t.m.q) || hasX(t.c))) throw NO('scale'); return { ts: ts.map(t => S(MUL([collectC(t.c), S(toVar(t.m, ONE, c, dd))]))), cut: s.t.length > ts.length || s.O }; }
        throw NO('prec');
      };
      const list = h.a.filter(T => hasX(T) && !(mono1(T, c))); if (list.length > 6) throw NO('many');
      list.forEach(T => { const [k, b] = splitCoef(T), neg = isVal(k, -1), q = ex(neg ? b : T); rows.push(H(neg ? b : T, c) + ' = ' + (signed(q.ts.map(t => { const s = splitSign(t); return { neg: s.neg, h: H(s.body, c) }; })) || '0') + (q.cut ? ' + ' + oh : '')); });
      const n = isInt(ord) ? S(MUL([collectC(S(MUL([L.n, POW(X, MUL([MONE, ord]))]))), POW(X, ord)])) : L.n; rows.push(H(h, c) + ' = ' + H(n, c) + ' + ' + oh + TIL + H(n, c));
      c.used.taylor = 1; return { n, rows, sum: true };
    }
    const collectC = k => { try { return nice(k); } catch (e) { return k; } };
    // ---- решатель ----
    const RULES = [];
    function solve(f, c, out, dep) {
      f = S(f); const V = val(f, c); if (!V) throw NO('value');
      if (dep > 9) throw NO('depth');
      for (const r of RULES) {
        const o = [], t0 = c.tags.length;
        try { if (r(f, c, o, dep, V)) { o.forEach(s => { if (s._v === undefined) s._v = V; }); out.push(...o); return V; } }
        catch (e) { if (!e.no && !e.lim) { if (DBG.on) console.log(r.name, e.stack); } else if (DBG.on === 2) console.log(' '.repeat(dep), r.name, e.message); }
        c.tags.length = t0;
      }
      throw NO('no rule');
    }
    const next = (f, c, out, dep, V) => { const W = val(S(f), c); if (V && !same(V, W)) throw NO('mismatch'); c.shown = key(S(f)); return solve(f, c, out, dep + 1); };
    const tag = (c, t) => { if (!c.tags.includes(t)) c.tags.push(t); };
    const fin = (o, c, V) => { o.push({ cap: 'Ответ', h: 'lim = ' + valH(V), ans: true }); };
    const hint1 = l => { const s = []; return l.map(h => h.replace(/ ?<span class="hint">((?:(?!<span class="hint">).)*)<\/span>$/, (m, q) => { if (!h.replace(m, '').trim()) return m; if (s.includes(q)) return ''; s.push(q); return m; })); };
    const fr = (up, dn, c) => {                // дробь из узлов: числа собираем в одно p/q
      let k = ONE; const go = l => { const o = []; l.forEach(q => factorsOf(S(q)).forEach(f => { if (isNum(f)) k = l === up ? nmul(k, f) : ndiv(k, f); else o.push(f); })); return o; };
      const a = go(up), b = go(dn), neg = k.p < 0n, ka = neg ? nneg(k) : k, A = S(MUL([N(ka.p)].concat(a))), B = S(MUL([N(ka.q)].concat(b)));
      return (neg ? '−' : '') + (isVal(B, 1) ? (neg && A.t === 'add' ? par(H(A, c)) : H(A, c)) : frac(H(A, c), H(B, c)));
    };
    const fracH = (nh, dh) => dh ? frac(nh || '1', dh) : nh || '1';
    // 1. подстановка / нет неопределённости
    RULES.push(function direct(f, c, o, dep, V) {
      if (V.k === 'dne') return false;
      const X2 = extC(c), r = X2.E(f); if (!r || r.k === 'osc') return false;
      if (r.k !== V.k || (r.k === 'num' && Math.abs(nv(r.c) - nv(V.c)) > 1e-9 * Math.max(1, Math.abs(nv(V.c))))) return false;
      const zs = []; (function small(n, top) { if (!hasX(n)) return; if (n.t === 'add') n.a.forEach(t => { if (hasX(t) && isC0(val(t, c)) && t.t !== 'var' && !(!isInf(c) && !r.lim)) zs.push(H(splitCoef(S(t))[1] || t, c) + ' → 0'); else small(t); }); else if (n.a) n.a.forEach(q => small(q)); else if (n.t === 'pow') { small(n.b); small(n.e); } else if (n.u) small(n.u); })(f, true);
      const ls = X2.lines.concat(isInf(c) ? zs : zs.filter(z => !X2.lines.some(q => q === z))).filter((h, i, a) => a.indexOf(h) === i).slice(0, 6);
      if (!hasX(f)) { if (dep === 0) o.push({ cap: 'Предел постоянной — она сама', h: ['lim = ' + valH(V)] }); return true; }
      let cap = 'Неопределённости нет', h = [];
      const pl = !isInf(c) && !r.lim && V.k === 'num';
      if (pl) { cap = 'Подставляем ' + vI(c) + ' = ' + R(S(c.a.node)); const sh = size(f) < 26 ? subsH(S(f), mkPt(S(c.a.node))) : ''; const s2 = sh && sh !== valH(V) && !isVal(S(c.a.node), 0) ? ' = ' + sh : ''; h.push(c.shown === key(f) ? (s2 + ' = ' + valH(V)).trim() : lim1(f, c) + s2 + ' = ' + valH(V)); }
      else {
        if (f.t === 'mul' && V.k === 'num' && isZ(V.c) && factorsOf(f).some(q => { const z = X2.E(q); return z && z.k === 'osc'; })) { const b = factorsOf(f).filter(q => { const z = X2.E(q); return z && z.k === 'osc'; }), m = factorsOf(f).filter(q => !b.includes(q)); bnd(b, m, f, c, o, V); return true; }
        if (V.k === 'inf' && !isInf(c)) {
          const df = factorsOf(f).filter(q => q.t === 'pow' && !hasX(q.e) && nv(S(q.e)) < 0 && isC0(val(q.b, c)));
          if (df.length) { cap = 'Знаменатель → 0, числитель нет ⇒ бесконечность'; if (V.L && !V.s) h.push('слева: ' + valH(V.L), 'справа: ' + valH(V.P)); else if (V.L) h.push('слева и справа знак один: ' + valH(V)); tag(c, 'знак бесконечности'); }
        }
        h = ls.concat(h); h.push(c.shown === key(f) && h.length ? '⇒ предел = ' + valH(V) : lim1(f, c) + ' = ' + valH(V));
      }
      o.push({ cap, h }); if (dep === 0 && pl) tag(c, 'подстановка'); return true;
    });
    function bnd(b, m, f, c, o, V) {
      tag(c, 'ограниченная × бесконечно малая'); const bn = S(MUL(b)), mn = S(MUL(m)), q = osc(S(toInf(bn, c.a, c.d || 1)));
      const std = b.length === 1 && b[0].t === 'fn' && (b[0].f === 'sin' || b[0].f === 'cos');
      o.push({ cap: 'Ограниченная × бесконечно малая', h: [std ? '|' + H(bn, c) + '| ≤ 1' : H(bn, c) + ' ограничена' + (q ? ': от ' + fmtN(q.lo, 2) + ' до ' + fmtN(q.hi, 2) : ''), H(mn, c) + ' → 0', '⇒ ' + lim1(f, c) + ' = 0'] });
    }
    // 2. модуль
    RULES.push(function modul(f, c, o, dep, V) {
      if (!hasFn(f, ['abs'])) return false;
      const sd = c.d ? [c.d] : isInf(c) ? [1] : [-1, 1], ab = []; has(f, q => { if (q.t === 'fn' && q.f === 'abs' && hasX(q.u) && !ab.some(z => eqN(z, q))) ab.push(S(q)); return false; });
      const sg = d => ab.map(q => { const W = valueInf(toInf(S(q.u), c.a, d)); if (!W) throw NO('abs'); if (W.k === 'inf') return W.s; if (W.k !== 'num') throw NO('abs'); if (!isZ(W.c)) return Math.sign(nv(W.c)); if (!W.L) throw NO('abs'); return Math.sign(nv(W.L.c)); });
      const s = sd.map(sg); if (s.length === 2 && s[0].join() !== s[1].join()) return false;
      let g1 = f; ab.forEach((q, i) => { g1 = S(replaceKey(g1, key(q), s[0][i] < 0 ? MUL([MONE, q.u]) : q.u)); });
      o.push({ cap: 'Раскрываем модуль', h: ab.map((q, i) => H(q.u, c) + (s[0][i] > 0 ? ' &gt; 0' : ' &lt; 0') + ' ⇒ ' + H(q, c) + ' = ' + H(S(s[0][i] < 0 ? MUL([MONE, q.u]) : q.u), c)).concat(['= ' + lim1(g1, c)]) }); tag(c, 'раскрытие модуля');
      next(g1, c, o, dep, V); return true;
    });
    // 3. разные односторонние
    const twoSides = (f, c, o, dep, V, why) => {
      if (c.d || isInf(c)) return false; tag(c, 'односторонние пределы');
      const p = [-1, 1].map(d => { const q = [], cd = cc(c, { d }), W = val(f, cd); if (!W || W.k === 'dom') throw NO('side'); solve(f, cd, q, dep + 1); return { d, q, W }; });
      o.push({ cap: why, _v: false, h: [lim1(f, cc(c, { d: -1 })), lim1(f, cc(c, { d: 1 }))] });
      p.forEach(z => { z.q.forEach((s, i) => { o.push(i ? s : Object.assign({}, s, { cap: '<b>' + (z.d < 0 ? 'Слева' : 'Справа') + '.</b> ' + s.cap })); }); });
      o.push({ cap: V.k === 'dne' ? 'Слева и справа разное ⇒ предела нет' : V.k === 'inf' && !V.s ? 'Слева и справа бесконечность, но знаки разные' : 'Слева и справа одно и то же', h: ['слева ' + valH(p[0].W) + ', справа ' + valH(p[1].W)] }); return true;
    };
    RULES.push(function sides(f, c, o, dep, V) { if (V.k !== 'dne' || V.osc || !V.L || V.L.k === 'dne' || V.P.k === 'dne') return false; const rt = hasRootX(f) && !hasFn(f, ['exp', 'arctan', 'abs', 'tanh']) && !hasPowX(f); return twoSides(f, c, o, dep, V, rt ? 'Чётный корень: √' + vI(c) + '² = |' + vI(c) + '|, знак слева и справа разный ⇒ считаем отдельно' : 'Слева и справа ведёт себя по-разному, считаем отдельно'); });
    // 4. колебания
    RULES.push(function wave(f, c, o, dep, V) {
      if (V.k !== 'dne') return false; tag(c, 'колебания'); let at = null; const X2 = extC(c);
      has(f, q => { if (!at && q.t === 'fn' && isTrigFn(q) && hasX(q.u)) { const v = X2.E(q.u) || val(q.u, c); if (v && v.k === 'inf') at = S(q); } return false; });
      const h = []; let cap = 'Функция колеблется ⇒ предела нет';
      if (at && (at.f === 'sin' || at.f === 'cos')) {
        const u = H(at.u, c); h.push(u + ' → ∞, поэтому ' + H(at, c) + ' всё время колеблется от −1 до 1');
        h.push('там, где ' + u + (at.f === 'sin' ? ' = π<i>n</i>: ' + H(at, c) + ' = 0' : ' = 2π<i>n</i>: ' + H(at, c) + ' = 1'), 'там, где ' + u + (at.f === 'sin' ? ' = π/2 + 2π<i>n</i>: ' + H(at, c) + ' = 1' : ' = π + 2π<i>n</i>: ' + H(at, c) + ' = −1'));
        if (!eqN(at, f)) { const q = V.o || (V.P && V.P.o); h.push(q ? 'вся функция при этом меняется примерно от ' + fmtN(q.lo, 2) + ' до ' + fmtN(q.hi, 2) : 'вся функция при этом не приближается ни к одному числу'); }
      } else if (at) h.push(H(at, c) + ' при ' + H(at.u, c) + ' → ∞ снова и снова уходит в бесконечность'); else h.push('значения не приближаются ни к какому числу');
      h.push('⇒ предел не существует'); o.push({ cap, h }); return true;
    });
    // 5. x → −∞: t = −x
    RULES.push(function minus(f, c, o, dep, V) {
      if (!isInf(c) || c.a.sign > 0 || (!hasRootX(f) && !hasPowX(f) && !hasFn(f, ['exp', 'ln', 'sinh', 'cosh', 'tanh', 'abs', 'arctan', 'arccot']))) return false;
      if (f.t === 'pow' && hasX(f.e) && algebraic(f.b)) { const b = val(f.b, c); if (b && b.k === 'num' && Math.abs(nv(b.c) - 1) < 1e-12) return false; }
      const v = c.v === 't' ? 's' : 't', c2 = cc(c, { v, a: { kind: 'inf', sign: 1 } }), g1 = S(evenOdd(S(subs(f, MUL([MONE, X]))))); tag(c, 'замена ' + v + ' = −' + c.v);
      o.push({ cap: 'Замена <i>' + v + '</i> = −' + vI(c) + ', чтобы <i>' + v + '</i> → +∞', h: [vI(c) + ' = −<i>' + v + '</i>', '= ' + lim1(g1, c2)] }); next(g1, c2, o, dep, V); return true;
    });
    const evenOdd = n => { n = S(n); if (n.t === 'pow' && !hasX(n.e)) { const b = evenOdd(n.b); return S(POW(polyCoeffs(b) ? S(expandAll(b)) : b, n.e)); } if (n.t === 'add') return S(ADD(n.a.map(evenOdd))); if (n.t === 'mul') return S(MUL(n.a.map(evenOdd))); if (n.t === 'fn') return S(FN(n.f, evenOdd(n.u))); return n; };
    // 6. u^v
    function gatherPow(f) {                    // (x+1)ˣ·x⁻ˣ → ((x+1)/x)ˣ
      const fs = factorsOf(f), p = fs.filter(q => q.t === 'pow' && hasX(q.e) && hasX(q.b)), r = fs.filter(q => !p.includes(q)); if (p.length < 2) return null;
      const e = p[0].e, b = p.map(q => { const k = S(MUL([q.e, POW(e, MONE)])); return isNum(k) ? POW(q.b, k) : null; }); if (b.some(q => !q)) return null; return S(MUL(r.concat([POW(S(MUL(b)), e)])));
    }
    const expWrap = (b, h) => (b || '<i>e</i>') + '<sup>' + h + '</sup>';
    RULES.push(function powexp(f, c, o, dep, V) {
      const gp = gatherPow(f); if (gp && gp.t === 'pow') { o.push({ cap: 'Собираем в одну степень', h: ['= ' + lim1(gp, c)] }); next(gp, c, o, dep, V); return true; }
      if (f.t !== 'pow' || !hasX(f.e) || !hasX(f.b)) return false;
      const b = val(f.b, c), e = val(f.e, c); if (!b || !e) return false; const tp = typeOf(f, c), rs = () => valH(V);
      if (b.k === 'num' && Math.abs(nv(b.c) - 1) < 1e-12) {
        tag(c, '2-й замечательный предел'); const w = less1(f.b, ONE), q = S(MUL([w, f.e])), W = val(q, c); if (!W) return false;
        const wh = S(w).t === 'add' || splitSign(S(w)).neg ? par(H(S(w), c)) : H(S(w), c), eh = f.e.t === 'add' ? par(H(f.e, c)) : H(f.e, c), l = [lim1(f, c) + ' = ' + tp];
        l.push('(1 + α)<sup>1/α</sup> → <i>e</i> при α → 0', 'здесь α = основание − 1 = ' + H(S(w), c), '⇒ предел = ' + expWrap('', 'lim α·' + eh) );
        o.push({ cap: 'Второй замечательный предел', h: l }); const sub = []; const c3 = cc(c, {}); solve(q, c3, sub, dep + 1);
        o.push({ cap: 'Предел показателя', _v: W, h: [lim1(q, c) + (typeOf(q, c) ? ' = ' + typeOf(q, c) : '')] }); o.push(...sub); backExp(o, W, V, c); return true;
      }
      if (b.k === 'num' && nv(b.c) > 0 && e.k === 'inf' && e.s && (V.k === 'inf' || V.k === 'num')) {
        const sub = []; if (!extC(c).E(f.b)) { sub.push({ cap: 'Предел основания', _v: b, h: [lim1(f.b, c) + (typeOf(S(f.b), c) ? ' = ' + typeOf(S(f.b), c) : '')] }); solve(f.b, c, sub, dep + 1); } o.push(...sub); tag(c, 'степень с бесконечным показателем');
        const lt = nv(b.c) < 1; o.push({ cap: 'Основание ' + (lt ? 'меньше' : 'больше') + ' 1, показатель → ' + (e.s > 0 ? '+∞' : '−∞'), h: [H(f.b, c) + ' → ' + R(nice(b.c)) + (lt ? ' &lt; 1' : ' &gt; 1'), H(f.e, c) + ' → ' + (e.s > 0 ? '+∞' : '−∞'), '⇒ ' + lim1(f, c) + ' = ' + valH(V)] }); return true;
      }
      const q = S(MUL([f.e, FN('ln', f.b)])), W = val(q, c); if (!W || W.k === 'dne') return false; tag(c, 'u^v = e^(v·ln u)'); const sub = []; solve(q, c, sub, dep + 1);
      o.push({ cap: 'Степень с переменным основанием и показателем: <i>u<sup>v</sup></i> = <i>e</i><sup><i>v</i> ln <i>u</i></sup>', h: [lim1(f, c) + ' = ' + tp, '= ' + expWrap('', 'lim ' + H(q, c))] }, { cap: 'Предел показателя', _v: W, h: [lim1(q, c) + (typeOf(q, c) ? ' = ' + typeOf(q, c) : '')] }); o.push(...sub); backExp(o, W, V, c); return true;
    });
    function backExp(o, W, V, c, b) { const a = W.k === 'num' ? R(nice(W.c)) : valH(W), l = expWrap(b, a), r = valH(V); o.push({ cap: 'Возвращаемся к степени', h: [l + (l.replace(/<[^>]+>/g, '') === r.replace(/<[^>]+>/g, '') || (W.k === 'num' && isVal(S(W.c), 1) && !b) ? (r.replace(/<[^>]+>/g, '') === l.replace(/<[^>]+>/g, '') ? '' : ' = ' + r) : ' = ' + r)] }); }
    // 7. внешняя непрерывная функция
    RULES.push(function outer(f, c, o, dep, V) {
      let u = null, w = null, hd = null;
      if (f.t === 'fn' && ['exp', 'ln', 'arctan', 'arcsin', 'arccos', 'cos', 'sin', 'tan', 'arccot', 'tanh'].includes(f.f)) { u = f.u; w = z => S(FN(f.f, z)); hd = h => f.f === 'exp' ? expWrap('', h) : NAMES[f.f] + ' ' + par(h); }
      else if (f.t === 'pow' && !hasX(f.b)) { u = f.e; w = z => S(POW(f.b, z)); hd = h => expWrap(R(f.b), h); }
      else if (f.t === 'pow' && !hasX(f.e) && !isInt(S(f.e))) { u = f.b; w = z => S(POW(z, f.e)); hd = h => par(h) + '<sup>' + R(f.e) + '</sup>'; }
      if (!u) return false; const W = val(u, c); if (!W || W.k === 'dne' || W.k === 'inf' && !W.s || V.k !== 'num' && V.k !== 'inf') return false; if (isC0(W) && !(f.t === 'fn' && f.f === 'exp') && !(f.t === 'pow' && !hasX(f.b)) && V.k !== 'inf') { if (f.t !== 'pow' && !['cos', 'arccos', 'arctan', 'arcsin', 'sin', 'tan', 'arccot'].includes(f.f)) return false; }
      const sub = []; solve(u, c, sub, dep + 1); const ty = typeOf(S(u), c);
      o.push({ cap: 'Функция непрерывна ⇒ предел заносим внутрь', _v: W, h: ['= ' + hd('lim ' + H(S(u), c)), lim1(u, c) + (ty ? ' = ' + ty : '')] }); o.push(...sub); o.push({ cap: 'Возвращаемся', h: [hd(valH(W)) + ' = ' + valH(V)] }); return true;
    });
    // 8. ln A − ln B
    RULES.push(function lnDiff(f, c, o, dep, V) {
      let done = null; const go = n => { if (done || n.t !== 'add') return n; const l = n.a.filter(t => { const [k, r] = splitCoef(t); return r && r.t === 'fn' && r.f === 'ln' && hasX(r); }); if (l.length !== 2) return n; const [p, q] = l.map(splitCoef); if (rc(p[0], nneg(q[0])) !== 0) return n; const pos = p[0].p > 0n ? p : q, neg = pos === p ? q : p, v = val(pos[1], c); if (!v || (v.k !== 'inf' && !c.d)) return n; const r = S(ADD(n.a.filter(t => !l.includes(t)).concat([MUL([pos[0], FN('ln', div(pos[1].u, neg[1].u))])]))); done = [S(ADD(l)), S(MUL([pos[0], FN('ln', div(pos[1].u, neg[1].u))]))]; return r; };
      const g1 = S(f.t === 'add' ? go(f) : MUL(factorsOf(f).map(q => { const [b, e] = baseExp(q); return e === ONE || isInt(e) ? POW(go(b), e) : q; }))); if (!done) return false;
      o.push({ cap: 'Разность логарифмов = логарифм частного', h: [H(done[0], c) + ' = ' + H(done[1], c), '= ' + lim1(g1, c)] }); next(g1, c, o, dep, V); return true;
    });
    // 8б. ln A − B = ln(A/eᴮ);  xˣ·e⁻ˣ = e^(x ln x − x)
    RULES.push(function lnMinus(f, c, o, dep, V) {
      if (f.t === 'add' && isInf(c)) {
        const l = f.a.filter(t => { const [k, r] = splitCoef(t); return r && r.t === 'fn' && r.f === 'ln' && (hasFn(r.u, ['exp']) || hasPowX(r.u)); }); if (l.length !== 1) return false; const [k, r] = splitCoef(l[0]), rest = S(ADD(f.a.filter(t => t !== l[0]))); const v = val(rest, c); if (!v || v.k !== 'inf') return false;
        const g1 = S(MUL([k, FN('ln', S(expandAll(MUL([r.u, FN('exp', MUL([rest, POW(k, MONE)]))]))))])); if (size(g1) > 40) return false; const sb = splitSign(S(MUL([rest, POW(k, MONE)])));
        o.push({ cap: 'Заносим под логарифм: <i>B</i> = ln <i>e<sup>B</sup></i>', h: ['= ' + lim1(g1, c)] }); next(g1, c, o, dep, V); return true;
      }
      const fs = factorsOf(f), p = fs.filter(q => q.t === 'pow' && hasX(q.e) || q.t === 'fn' && q.f === 'exp'); if (p.length < 2 || !p.some(q => q.t === 'pow' && hasX(q.b))) return false;
      const ex = S(ADD(p.map(q => q.t === 'fn' ? q.u : MUL([q.e, FN('ln', q.b)])))), rest = fs.filter(q => !p.includes(q)); if (rest.some(hasX)) return false; const g1 = S(FN('exp', ex)); if (eqN(g1, f)) return false;
      o.push({ cap: 'Собираем в одну экспоненту: <i>u<sup>v</sup></i> = <i>e</i><sup><i>v</i> ln <i>u</i></sup>', h: ['= ' + (rest.length ? lim1(S(MUL(rest.concat([g1]))), c) : LM(c) + expWrap('', H(ex, c)))] }); next(S(MUL(rest.concat([g1]))), c, o, dep, V); return true;
    });
    // 8а. sin A − sin B при A, B → ∞
    RULES.push(function sumProd(f, c, o, dep, V) {
      let done = null; const go = n => { if (done || n.t !== 'add' || n.a.length !== 2) return n; const [p, q] = n.a.map(splitCoef); if (!p[1] || !q[1] || p[1].t !== 'fn' || q[1].t !== 'fn' || p[1].f !== q[1].f || !['sin', 'cos'].includes(p[1].f) || rc(p[0], nneg(q[0])) !== 0) return n; const v = val(p[1].u, c); if (!v || v.k !== 'inf') return n;
        const [P, Q] = p[0].p > 0n ? [p, q] : [q, p], A = P[1].u, B = Q[1].u, hd = S(MUL([HALF, ADD([A, MUL([MONE, B])])])), hs = S(MUL([HALF, ADD([A, B])])), r = P[1].f === 'sin' ? S(MUL([N(2), P[0], FN('sin', hd), FN('cos', hs)])) : S(MUL([N(-2), P[0], FN('sin', hs), FN('sin', hd)])); done = [n, r]; return r; };
      const g1 = S(f.t === 'add' ? go(f) : MUL(factorsOf(f).map(go))); if (!done) return false; tag(c, 'разность в произведение');
      const w = factorsOf(done[1]).filter(q => q.t === 'fn' && q.f === 'sin').find(q => { const z = val(q.u, c); return z && isC0(z); }), sub2 = []; if (w && !extC(c).E(w.u)) { solve(w.u, c, sub2, dep + 1); }
      o.push({ cap: 'Разность превращаем в произведение', h: [H(done[0], c) + ' = ' + H(done[1], c), '= ' + lim1(g1, c)] }); if (sub2.length) o.push({ cap: 'Аргумент синуса', _v: { k: 'num', c: ZERO }, h: [lim1(w.u, c) + (typeOf(S(w.u), c) ? ' = ' + typeOf(S(w.u), c) : '')] }, ...sub2);
      if (V.k === 'num' && isZ(V.c)) { const b = factorsOf(g1).filter(q => hasX(q) && q !== w); if (w && b.every(q => q.t === 'fn')) { bnd(b, [w], g1, c, o, V); return true; } } next(g1, c, o, dep, V); return true;
    });
    // 9. сумма конечных пределов
    RULES.push(function sums(f, c, o, dep, V) {
      if (f.t !== 'add' || V.k !== 'num') return false; const vs = f.a.map(t => val(t, c)); if (vs.some(v => !v || v.k !== 'num')) return false;
      const hard = f.a.filter(t => hasX(t) && !extC(c).E(t)); if (!hard.length) return false;
      o.push({ cap: 'Предел суммы = сумма пределов', _v: false, h: f.a.map(t => lim1(t, c)) }); for (const t of f.a) { if (!hasX(t)) continue; const q = [], W = solve(t, c, q, dep + 1); if (hard.includes(t)) q.forEach((s, i) => o.push(i ? s : Object.assign({}, s, { cap: '<b>' + H(t, c) + '</b>: ' + s.cap }))); else o.push(...q); }
      o.push({ cap: 'Складываем', h: [signed(vs.map(v => { const s = splitSign(nice(v.c)); return { neg: s.neg, h: R(s.body) }; })) + ' = ' + valH(V)] }); return true;
    });
    // 10. ∞ − ∞ в конечной точке: общий знаменатель
    RULES.push(function common(f, c, o, dep, V) {
      if (isInf(c) || f.t !== 'add' || !f.a.some(t => { const v = val(t, c); return v && v.k === 'inf'; })) return false;
      const cotF = n => { n = S(n); if (n.t === 'fn' && n.f === 'cot') return S(MUL([FN('cos', n.u), POW(FN('sin', n.u), MONE)])); if (n.t === 'pow') return S(POW(cotF(n.b), n.e)); if (n.a) return S({ t: n.t, a: n.a.map(cotF) }); return n; };
      const f1 = cotF(f), t = together(f1); if (!t.df.some(q => hasX(S(q)))) return false; let Nn = S(MUL(t.nf.length ? t.nf : [ONE])); const e = S(expandAll(Nn)); if (polyCoeffs(e) || size(e) < size(Nn)) Nn = e; const Dn = S(MUL(t.df)), g1 = S(MUL([Nn, POW(Dn, MONE)])); if (eqN(g1, f)) return false;
      tag(c, 'общий знаменатель'); o.push({ cap: '{∞ − ∞}: приводим к общему знаменателю', h: ['= ' + LM(c) + frac(H(Nn, c), H(Dn, c))] }); next(g1, c, o, dep, V); return true;
    });
    // 11. многочлены в точке: выносим (x − a)
    RULES.push(function factor(f, c, o, dep, V) {
      if (isInf(c) || !isNum(S(c.a.node))) return false; const a = S(c.a.node), fs = factorsOf(f), z = [];
      const base = fs.map(q => { const [b, e] = baseExp(q); if (!isInt(e)) return { b, e }; const p = polyCoeffs(b); if (!p || deg(p) < 1 || deg(p) > 14 || !isVal(polyEval(p, a), 0)) return { b, e }; let w = p, m = 0; while (deg(w) >= 1 && isVal(polyEval(w, a), 0)) { w = polyDiv(w, [nneg(a), ONE]).q; m++; } z.push(e.p * BigInt(m)); return { b, e, m, w: polyNode(w) }; });
      if (z.length < 2 || !z.some(q => q > 0n) || !z.some(q => q < 0n)) return false;
      const lin = S(ADD([X, nneg(a)])), up = [], dn = []; let ku = ONE, kd = ONE; base.forEach(q => { const neg = isNum(q.e) && q.e.p < 0n, L = neg ? dn : up, e = neg ? nneg(q.e) : q.e, wr = n => hasX(n) && S(n).t === 'add' ? par(H(S(n), c)) : H(S(n), c); const pw = (h, k) => isVal(k, 1) ? h : h + '<sup>' + R(k) + '</sup>'; const nm = q.m ? S(q.w) : S(q.b); if (isNum(nm) && isInt(e)) { const z = S(POW(nm, e)); if (neg) kd = nmul(kd, z); else ku = nmul(ku, z); if (!q.m) return; } if (q.m) { if (q.w && !isNum(S(q.w))) L.push(pw(wr(q.w), e)); L.push(pw(lin.t === 'var' ? H(lin, c) : par(H(lin, c)), nmul(e, N(q.m)))); } else if (!isVal(S(q.b), 1)) L.push(pw(S(q.b).t === 'add' ? par(H(S(q.b), c)) : H(S(q.b), c), isNum(e) || !hasX(e) ? e : e)); });
      const kf = k => { const z = k.p < 0n ? nneg(k) : k; return isVal(z, 1) ? '' : R(z); }; const g1 = S(MUL(base.map(q => q.m ? POW(MUL([q.w, POW(lin, N(q.m))]), q.e) : POW(q.b, q.e)))); if (eqN(g1, f)) return false; const lh = lin.t === 'var' ? H(lin, c) : par(H(lin, c)); tag(c, 'сокращение');
      const triv = isVal(a, 0) && base.filter(q => q.m).every(q => S(q.w).t === 'num' );
      o.push({ cap: typeOf(f, c) + (triv ? ': сокращаем' : ': ' + vI(c) + ' = ' + R(a) + ' — корень, выносим ' + lh), h: ['= ' + LM(c) + (ku.p < 0n !== kd.p < 0n ? '−' : '') + fracH(kf(ku) + up.join(''), kf(kd) + dn.join('')), '= ' + lim1(g1, c)] }); next(g1, c, o, dep, V); return true;
    });
    // 12. сопряжённое
    RULES.push(function conj(f, c, o, dep, V) {
      if (at0(c) || !hasRootX(f)) return false; const fs = factorsOf(f), ri = new Set(); has(f, q => { if (q.t === 'pow' && hasX(q.b) && !hasX(q.e) && isNum(S(q.e)) && !isInt(S(q.e))) ri.add(String(S(q.e).q)); return false; }); if (ri.size > 1) return false;
      const rt = q => { const r = factorsOf(q).filter(z => z.t === 'pow' && hasX(z.b) && !hasX(z.e) && !isInt(S(z.e))); return r; };
      for (let i = 0; i < fs.length; i++) {
        const [b, e] = baseExp(fs[i]); if (b.t !== 'add' || !isInt(e) || (e.p !== 1n && e.p !== -1n)) continue; const v = val(b, c), ts = b.a, wr = ts.filter(t => rt(t).length); if (!wr.length || wr.length > 2) continue;
        if (!isC0(v)) { const inf = ts.map(t => val(t, c)); if (!inf.some(z => z && z.k === 'inf' && z.s > 0) || !inf.some(z => z && z.k === 'inf' && z.s < 0)) continue; }
        const q0 = S(rt(wr[0])[0].e).q; if (rt(wr[0]).length !== 1 || (wr[1] && (rt(wr[1]).length !== 1 || S(rt(wr[1])[0].e).q !== q0)) || (q0 !== 2n && q0 !== 3n) || (q0 === 3n && !isInf(c))) continue; if (wr.length === 2 && ts.length > 2) continue;
        const A = wr[0], B = S(ADD(ts.filter(t => t !== A))); if (hasFn(b, ['sin', 'cos', 'ln', 'tan'].concat(isInf(c) ? [] : ['exp'])) || !isInf(c) && hasPowX(b)) continue;
        const cj = q0 === 2n ? S(ADD([A, MUL([MONE, B])])) : S(ADD([POW(A, N(2)), MUL([MONE, A, B]), POW(B, N(2))])), k = q0 === 2n ? S(expandAll(ADD([POW(A, N(2)), MUL([MONE, POW(B, N(2))])]))) : S(expandAll(ADD([POW(A, N(3)), POW(B, N(3))])));
        if (hasRootX(k) && wr.length === 1 && !hasRootX(B)) continue; if (hasRootX(k) || size(k) > 34 || (polyCoeffs(k) && deg(polyCoeffs(k)) > 5)) continue; const cv = val(cj, c); if (isC0(cv)) continue;
        const nb = S(MUL([k, POW(cj, MONE)])), g1 = S(MUL(fs.map((q, j) => j === i ? POW(nb, e) : q))); tag(c, 'сопряжённое'); const flip = nv(splitCoef(A)[0]) < 0 && q0 === 2n, cs = flip ? neg1(cj) : cj, ks = flip ? neg1(k) : k;
        const nm = [], dm = []; fs.forEach((q, j) => { if (j === i) return; const [bb, ee] = baseExp(q); if (isNum(ee) && ee.p < 0n) { const w = S(POW(bb, nneg(ee))); dm.push(w.t === 'add' ? par(H(w, c)) : H(w, c)); } else nm.push(q.t === 'add' ? par(H(q, c)) : H(q, c)); });
        const pr = h => par(h), upH = e.p > 0n ? nm.concat([pr(H(ks, c))]) : nm.concat([pr(H(cs, c))]), dnH = e.p > 0n ? dm.concat([pr(H(cs, c))]) : dm.concat([pr(H(ks, c))]);
        o.push({ cap: q0 === 2n ? 'Умножаем и делим на сопряжённое' : 'Умножаем и делим на неполный квадрат, чтобы убрать кубический корень', h: [par(H(b, c)) + DOT + par(H(cs, c)) + ' = ' + H(ks, c), '= ' + LM(c) + frac((upH.length === 1 ? upH[0].replace(/^<span class="pr">\(<\/span>([\s\S]*)<span class="pr">\)<\/span>$/, '$1') : upH.join(DOT)), (dnH.length === 1 ? dnH[0].replace(/^<span class="pr">\(<\/span>([\s\S]*)<span class="pr">\)<\/span>$/, '$1') : dnH.join(DOT)))] });
        next(g1, c, o, dep, V); return true;
      }
      return false;
    });
    // 13. t = x − a
    function shiftFn(n) {                      // sin(t + π/4) и т. п.; возвращает узел, копит формулы
      n = S(n); if (!hasX(n) || n.t === 'var') return n; const a = z => shiftFn(z);
      if (n.t === 'add') return S(ADD(n.a.map(a))); if (n.t === 'mul') return S(MUL(n.a.map(a)));
      if (n.t === 'pow') { const b = a(n.b), e = S(n.e); if (polyCoeffs(b)) return S(POW(S(expandAll(b)), hasX(e) ? S(expandAll(e)) : e)); return S(POW(b, hasX(e) ? S(expandAll(e)) : e)); }
      let u = S(expandAll(a(n.u))); if (!isTrigFn(n) || u.t !== 'add') return S(FN(n.f, u));
      const k = S(ADD(u.a.filter(t => !hasX(t)).concat([ZERO]))), w = S(ADD(u.a.filter(hasX))), m = nv(k) / Math.PI * 12; if (isZ(k) || Math.abs(m - Math.round(m)) > 1e-9) return S(FN(n.f, u));
      const sk = S(FN('sin', S(MUL([N(BigInt(Math.round(m)), 12), CPI])))), ck = S(FN('cos', S(MUL([N(BigInt(Math.round(m)), 12), CPI])))); if (hasFn(sk, ['sin']) || size(sk) > 12) return S(FN(n.f, u)); const sn = FN('sin', w), cs = FN('cos', w);
      if (n.f === 'sin') return S(ADD([MUL([sn, ck]), MUL([cs, sk])])); if (n.f === 'cos') return S(ADD([MUL([cs, ck]), MUL([MONE, sn, sk])]));
      const T0 = isZ(ck), Z0 = isZ(sk); if (n.f === 'tan') return Z0 ? S(FN('tan', w)) : T0 ? S(MUL([MONE, FN('cot', w)])) : S(MUL([ADD([FN('tan', w), div(sk, ck)]), POW(ADD([ONE, MUL([MONE, div(sk, ck), FN('tan', w)])]), MONE)]));
      return Z0 ? S(FN('cot', w)) : T0 ? S(MUL([MONE, FN('tan', w)])) : S(MUL([ADD([FN('cos', w)]), ONE, POW(FN('sin', S(u)), MONE)]));
    }
    function shiftRows(n, c2, a, out) { has(n, q => { if (isTrigFn(q) && q.f !== 'cot' && hasX(q.u)) { const raw = S(subs(q, ADD([X, a]))), r = shiftFn(raw); if (!eqN(raw, r)) { const h = H(raw, c2) + ' = ' + H(r, c2); if (!out.includes(h)) out.push(h); } } return false; }); return out; }
    RULES.push(function shift(f, c, o, dep, V) {
      if (isInf(c) || at0(c)) return false; const a = S(c.a.node), v = c.v === 't' ? 's' : 't', c2 = cc(c, { v, a: { kind: 'num', node: ZERO } }), raw = S(subs(f, ADD([X, a]))), g1 = tidyMul(shiftFn(raw)); tag(c, 'замена ' + v + ' = ' + plainT(H(S(ADD([X, MUL([MONE, a])])), c)));
      const sp = splitSign(a); o.push({ cap: 'Замена, чтобы новая переменная шла к 0', h: ['<i>' + v + '</i> = ' + H(S(ADD([X, MUL([MONE, a])])), c) + ', ' + vI(c) + ' = <i>' + v + '</i>' + (sp.neg ? ' − ' : ' + ') + R(sp.body)].concat(shiftRows(f, c2, a, []).slice(0, 3), ['= ' + lim1(g1, c2)]) }); next(g1, c2, o, dep, V); return true;
    });
    const tidyMul = n => S(MUL(factorsOf(S(n)).map(q => { const [b, e] = baseExp(q); if (b.t !== 'add') return q; let r = b; try { r = S(expandAll(b)); if (size(r) > size(b) + 2) r = b; } catch (x) {} return S(POW(r, e)); })));
    // 14. x → ∞: старшие степени
    function strip(T, c) {                     // порядок роста слагаемого в «школьном» виде
      const o = []; for (const f of factorsOf(S(T))) { if (!hasX(f)) continue; const [b, e] = baseExp(f); if (b.t === 'var') { o.push(f); continue; } const v = val(f, c); if (v && (v.k === 'dne' || v.k === 'num' && !isZ(v.c))) continue;
        if (b.t === 'fn' && b.f === 'ln' && b.u.t === 'var') { o.push(f); continue; } if (b.t === 'fn' && b.f === 'exp') { const l = S(b.u), nc = termsOf(l).filter(hasX); if (nc.some(t => { const w = val(t, c); return !w || w.k !== 'inf'; })) return null; o.push(POW(FN('exp', S(ADD(nc))), e)); continue; }
        if (b.t === 'pow' && !hasX(b.b)) { const nc = termsOf(S(expandAll(b.e))).filter(hasX); o.push(POW(POW(b.b, S(ADD(nc))), e)); continue; }
        if (b.t === 'add') { let m = null; for (const t of b.a) { if (!hasX(t)) { const q = ONE; if (!m) m = q; continue; } const s = strip(t, c); if (!s) return null; if (!m || grow(s, m, c) > 0) m = s; } if (!m) return null; o.push(POW(m, e)); continue; }
        if (f.t === 'pow' && !hasX(f.e)) { const s = strip(f.b, c); if (!s) return null; o.push(POW(s, f.e)); continue; } return null; }
      return joinExp(S(MUL(o.concat([ONE]))));
    }
    function joinExp(n) {                      // 2ˣ/3ˣ → (2/3)ˣ
      n = S(n); if (n.t === 'add') return S(ADD(n.a.map(joinExp))); if (n.t !== 'mul') return n; const g2 = new Map(), r = []; let cf = [];
      const exN = n.a.filter(f => (f.t === 'pow' && hasX(f.e) && isNum(f.b)) || (f.t === 'fn' && f.f === 'exp')); if (exN.length < 2 && !exN.some(f => termsOf(S(expandAll(f.u || f.e))).some(t => !hasX(t)))) return n; n.a.forEach(f => { let b = null, e = null; if (f.t === 'pow' && hasX(f.e) && isNum(f.b)) { b = f.b; e = f.e; } else if (f.t === 'fn' && f.f === 'exp' && linear(S(f.u))) { b = CE; e = f.u; } const l = b ? linear(S(expandAll(e))) : null; if (!l) { r.push(f); return; } if (!isVal(l.b, 0)) cf.push(POW(b, l.b)); const k = S(MUL([l.a, X])), s = l.a.p < 0n ? nneg(l.a) : l.a, kk = key(s), o = g2.get(kk) || { s, b: [] }; o.b.push(l.a.p < 0n ? POW(b, MONE) : b); g2.set(kk, o); });
      const out = []; g2.forEach(q => { let b = S(MUL(q.b)); if (isVal(b, 1)) return; if (!isInt(q.s) || q.s.p === 1n || !isNum(b)) out.push(b.t === 'const' ? FN('exp', MUL([q.s, X])) : POW(b, MUL([q.s, X]))); else out.push(POW(S(POW(b, q.s)), X)); });
      return S(MUL(r.concat(cf, out, [ONE])));
    }
    function rootMono(n) {                     // √(2x) → √2·√x при x > 0
      n = S(n); if (n.t === 'mul') return S(MUL(n.a.map(rootMono))); if (n.t === 'pow' && !hasX(n.e) && isNum(S(n.e))) { const b = rootMono(n.b); if (b.t === 'mul' && b.a.every(q => isNum(q) ? q.p > 0n : baseExp(q)[0].t === 'var' || (q.t === 'pow' && !hasX(q.b)) || !hasX(q))) return S(MUL(b.a.map(q => q.t === 'pow' && !hasX(q.e) ? POW(q.b, MUL([q.e, n.e])) : POW(q, n.e)))); if (b.t === 'pow' && b.b.t === 'var') return S(POW(b.b, MUL([b.e, n.e]))); return S(POW(b, n.e)); } return n;
    }
    function divIn(T, m) {                     // T/m, степень x заносим под корень
      T = rootMono(S(T)); m = rootMono(S(m)); if (T.t === 'add') return S(ADD(T.a.map(t => divIn(t, m)))); const fs = factorsOf(T), mp = factorsOf(m).find(q => baseExp(q)[0].t === 'var'), i = fs.findIndex(f => f.t === 'pow' && f.b.t === 'add' && !hasX(f.e) && isNum(S(f.e)) && nv(S(f.e)) > 0);
      if (i >= 0) { const f = fs[i], al = S(f.e), rest = fs.filter((q, j) => j !== i), b = divIn(f.b, S(POW(m, ndiv(ONE, al)))); if (!mp && !factorsOf(m).every(q => hasX(q))) return joinExp(S(MUL([T, POW(m, MONE)]))); return joinExp(S(MUL(rest.concat([POW(b, al)])))); }
      return joinExp(S(MUL([T, POW(m, MONE)])));
    }
    RULES.push(function dominant(f, c, o, dep, V) {
      if (!isInf(c) || c.a.sign < 0 && !algebraic(f) || V.k === 'dne') return false; const fs = factorsOf(f), M = [], G = []; let any = false;
      for (const q of fs) { const [b, e] = baseExp(q); if (b.t !== 'add' || !hasX(b)) { M.push(q); continue; } const vb = val(b, c); if (!vb || vb.k === 'num' && !vb.osc && !isZ(vb.c)) { G.push(q); continue; }
        let m = null; for (const t of b.a) { const s = hasX(t) ? strip(t, c) : ONE; if (!s) return false; if (!m || grow(s, m, c) > 0) m = s; } if (!hasX(m)) return false;
        const b2 = S(ADD(b.a.map(t => divIn(t, m)))), w = val(b2, c); if (!w || w.k !== 'num' || isZ(w.c)) return false; any = true; M.push(c.a.sign > 0 ? rootMono(S(POW(m, e))) : S(POW(m, e))); G.push(S(POW(b2, e))); q.m = m; }
      if (!any) return false; const P = joinExp(S(MUL(M.concat([ONE])))), g1 = S(MUL([P].concat(G))); if (eqN(g1, f)) return false;
      const ds = fs.filter(q => q.m && isNum(baseExp(q)[1]) && baseExp(q)[1].p < 0n), top = fs.find(q => q.m), one = !hasX(P), sameM = ds.length === 1 && isVal(baseExp(ds[0])[1], -1) && ds[0].m; fs.forEach(q => { delete q.m; });
      tag(c, 'старшая степень'); const ty = typeOf(f, c);
      const up = [P], dn = []; G.forEach(q => { const [b, e] = baseExp(q); if (isNum(e) && e.p < 0n) dn.push(S(POW(b, nneg(e)))); else up.push(q); });
      o.push({ cap: (ty ? ty + ': ' : '') + (one && sameM ? 'делим числитель и знаменатель на ' + (/rad/.test(H(S(sameM), c)) ? 'старшую степень' : H(S(sameM), c)) : 'выносим то, что растёт быстрее всех'), h: ['= ' + LM(c) + fr(up, dn, c)] }); next(g1, c, o, dep, V); return true;
    });
    // 15. эквивалентные
    RULES.push(function equiv(f, c, o, dep, V) {
      if (!at0(c) && !isInf(c)) return false; if (V.k === 'dne' || f.t === 'add' && V.k === 'num' && !isZ(V.c)) return false; if (f.t === 'add' && V.k === 'inf') { const q = eqBig(f, c, 0); o.push({ cap: 'Главный член суммы', h: q.rows.concat(['⇒ ' + valH(V)]) }); return true; }
      const fs = factorsOf(f); if (fs.every(q => mono1(q, c))) return false; const c1 = cc(c, { used: {} }), rows = [], up = [], dn = [], nn = []; let trg = 0, oth = 0, csts = 0;
      for (const q of fs) { const [b, e] = baseExp(q); if (!hasX(q)) { up.push(q); nn.push(q); continue; } let r; if (isInt(e) || !hasX(e)) { const v = val(b, c), ab = anyEq(b, c1, 0); r = isInt(e) ? { n: S(POW(ab.n, e)), rows: ab.rows } : anyEq(q, c1, 0); if (ab.cst) csts++; } else r = anyEq(q, c1, 0);
        rows.push(...r.rows); nn.push(r.n); if (isNum(e) && e.p < 0n) dn.push(S(POW(r.n, MONE))); else up.push(r.n); const bb = b; if (bb.t === 'fn' && ['sin', 'tan'].includes(bb.f) && mono1(S(bb.u), c)) trg++; else if (!mono1(bb, c)) oth++; }
      const g1 = S(MUL(nn)); if (eqN(g1, f)) return false; const W = val(g1, c); if (!same(W, V)) throw NO('eq mismatch');
      const mu = up.filter(hasX), line = '= ' + LM(c) + (!dn.length && mu.length > 1 && !hasX(g1) ? up.map(q => S(q).t === 'add' || splitSign(S(q)).neg ? par(H(q, c)) : H(q, c)).join(DOT) : fr(up, dn, c)) + (hasX(g1) ? (dn.length && !eqN(g1, S(MUL(up))) ? ' = ' + lim1(g1, c) : '') : ' = ' + valH(V));
      const used = c1.used, tl = used.taylor, first = trg && !oth && !csts && trg <= 2;
      if (first && !hasX(g1)) {                  // первый замечательный предел
        tag(c, '1-й замечательный предел'); const tr = fs.filter(q => { const b = baseExp(q)[0]; return b.t === 'fn'; }), rt0 = 0, rt = tr.map(q => { const b = baseExp(q)[0]; return LM(c) + frac(H(b, c), H(S(b.u), c)) + ' = 1'; });
        o.push({ cap: 'Первый замечательный предел: sin <i>u</i>/<i>u</i> → 1', first: rt.length, h: rt.concat([hint('значит, ' + rows.map(r => r.replace(/<span class="hint">.*?<\/span>/g, '')).join(', ')), line]) }); return true;
      }
      const onlyC = rows.length && rows.every(r => / → /.test(r)); if (!onlyC) tag(c, tl ? 'формула Тейлора' : 'эквивалентные'); const ty = typeOf(f, c);
      o.push({ cap: (ty ? ty + ': ' : '') + (onlyC ? 'множитель с конечным пределом заменяем его значением' : tl ? 'раскладываем и берём главные члены' : 'заменяем на эквивалентные'), h: hint1(uniq(rows).filter(q => { const z = q.split(' ~ '); return z.length !== 2 || z[0] !== z[1]; })).concat([line]) });
      if (hasX(g1)) next(g1, c, o, dep, V); return true;
    });
    // 16. рост: ln < степень < показательная; Лопиталь
    RULES.push(function growth(f, c, o, dep, V) {
      const fs = factorsOf(f); if (!fs.every(q => mono1(q, c) || !hasX(q)) || V.k === 'dne') return false; const j = joinExp(f); if (!eqN(j, f)) { o.push({ cap: 'Собираем степени', h: ['= ' + lim1(j, c)] }); next(j, c, o, dep, V); return true; }
      const ln = fs.filter(q => baseExp(q)[0].t === 'fn' && baseExp(q)[0].f === 'ln'), ex = fs.filter(q => (q.t === 'pow' && hasX(q.e)) || (q.t === 'fn' && q.f === 'exp') || (q.t === 'pow' && q.b.t === 'fn' && q.b.f === 'exp')), pw = fs.filter(q => baseExp(q)[0].t === 'var'), cs = fs.filter(q => !hasX(q)); if (!ln.length && !ex.length) return false;
      const lop = (Nn, Dn, k) => { const st = []; let a = Nn, b = Dn, ck = c; for (let i = 0; i < k; i++) { const da = S(diff(a)), db = S(diff(b)); let r = S(MUL([da, POW(db, MONE)])); st.push('= ' + LM(c) + frac('(' + H(a, c) + ')′', '(' + H(b, c) + ')′') + ' = ' + LM(c) + frac(H(da, c), H(db, c))); a = da; b = db; if (i === k - 1) st.push('= ' + (hasX(r) ? lim1(joinExp(r), c) : valH(V)) + (hasX(r) ? ' = ' + valH(V) : '')); } return st; };
      if (ln.length === 1 && !ex.length && pw.length === 1 && isVal(baseExp(ln[0])[1], 1)) { const e = baseExp(pw[0])[1], co = S(MUL(cs.concat([ONE]))), Dn = S(POW(pw[0], MONE)), L = val(pw[0], c); if (L && isC0(L)) { tag(c, 'правило Лопиталя'); const Nn = S(MUL([co, ln[0]])); o.push({ cap: typeOf(f, c) + ': правило Лопиталя, (<i>f</i>/<i>g</i>) → (<i>f</i>′/<i>g</i>′)', h: (isInf(c) ? [] : ['= ' + LM(c) + frac(H(Nn, c), H(Dn, c))]).concat(lop(Nn, Dn, 1)) }); return true; } }
      if (!ln.length && ex.length === 1 && pw.length === 1 && isInf(c)) { const e = baseExp(pw[0])[1], v = val(ex[0], c), q = S(POW(ex[0], MONE)); if (isInt(e) && e.p > 0n && e.p <= 2n && isC0(v) && linear(S(ex[0].t === 'fn' ? ex[0].u : ex[0].e))) { tag(c, 'правило Лопиталя'); const Dn = joinInv(q); o.push({ cap: '{' + frac('∞', '∞') + '}: правило Лопиталя' + (e.p > 1n ? ' ' + e.p + ' раза' : ''), h: ['= ' + LM(c) + frac(H(S(MUL(cs.concat(pw))), c), H(Dn, c))].concat(lop(S(MUL(cs.concat(pw))), Dn, Number(e.p))) }); return true; } }
      tag(c, 'сравнение роста'); o.push({ cap: 'Сравниваем скорость роста', h: [hint('логарифм растёт медленнее любой степени, степень медленнее показательной'), lim1(f, c) + ' = ' + valH(V)] }); return true;
    });
    const joinInv = n => { n = S(n); if (n.t === 'pow' && isNum(n.b) && n.b.p < n.b.q) return S(POW(N(n.b.q, n.b.p), S(MUL([MONE, n.e])))); if (n.t === 'pow' && n.b.t === 'pow') return S(POW(n.b.b, S(MUL([n.b.e, n.e])))); return n; };
    // 17. x → ∞: t = 1/x
    function pull(n) {                         // выносим степень t: ∛(1/t³ + 5/t²) → ∛(1 + 5t)/t
      n = S(n); const po = q => { const f = factorsOf(q).find(z => baseExp(z)[0].t === 'var'); return f ? baseExp(f)[1] : ZERO; };
      if (n.t === 'add') { const ts = n.a.map(pull), ps = ts.map(po); if (ps.some(p => !isNum(p))) return S(ADD(ts)); let m = ps[0]; ps.forEach(p => { if (rc(p, m) < 0) m = p; }); if (rc(m, ZERO) >= 0) return S(ADD(ts)); return S(MUL([POW(X, m), ADD(ts.map(t => MUL([t, POW(X, nneg(m))])))])); }
      if (n.t === 'mul') return S(MUL(n.a.map(pull))); if (n.t === 'pow' && !hasX(n.e)) { const b = pull(n.b), p = po(b), e = S(n.e); if (isNum(p) && p.p !== 0n && isNum(e)) return S(MUL([POW(X, nmul(p, e)), POW(S(MUL([b, POW(X, nneg(p))])), e)])); return S(POW(b, e)); }
      if (n.t === 'pow') return S(POW(pull(n.b), n.e)); if (n.t === 'fn') return S(FN(n.f, pull2(n.u))); return n;
    }
    const pull2 = u => { const p = pull(u); return size(p) <= size(S(u)) + 6 ? p : S(u); };
    RULES.push(function inv(f, c, o, dep, V) {
      if (!isInf(c)) return false; const v = c.v === 't' ? 's' : 't', c2 = cc(c, { v, a: { kind: 'num', node: ZERO }, d: c.a.sign }), g1 = pull(S(subs(f, POW(X, MONE)))); tag(c, 'замена ' + v + ' = 1/' + c.v);
      o.push({ cap: 'Замена <i>' + v + '</i> = 1/' + vI(c) + ', тогда <i>' + v + '</i> → ' + (c.a.sign > 0 ? '+0' : '−0'), h: ['= ' + lim1(g1, c2)] }); next(g1, c2, o, dep, V); return true;
    });
    // 18. корень из чётной степени: слева и справа разный знак
    RULES.push(function rootSides(f, c, o, dep, V) { if (c.d || isInf(c)) return false; const rt = hasRootX(f) && !hasFn(f, ['exp', 'arctan', 'abs', 'tanh']) && !hasPowX(f); return twoSides(f, c, o, dep, V, rt ? 'Чётный корень: √' + vI(c) + '² = |' + vI(c) + '| ⇒ считаем слева и справа' : 'Слева и справа ведёт себя по-разному, считаем отдельно'); });
    RULES.push(function hyper(f, c, o, dep, V) {
      if (!hasFn(f, ['sinh', 'cosh', 'tanh'])) return false; const go = n => { n = S(n); if (!hasX(n)) return n; if (n.t === 'fn') { const u = go(n.u), p = FN('exp', u), q = FN('exp', MUL([MONE, u])); if (n.f === 'sinh') return S(MUL([HALF, ADD([p, MUL([MONE, q])])])); if (n.f === 'cosh') return S(MUL([HALF, ADD([p, q])])); if (n.f === 'tanh') return S(ADD([ONE, MUL([N(-2), POW(ADD([ONE, FN('exp', MUL([N(2), u]))]), MONE)])])); return S(FN(n.f, u)); } if (n.a) return S({ t: n.t, a: n.a.map(go) }); if (n.t === 'pow') return S(POW(go(n.b), go(n.e))); return n; };
      const g1 = go(f); if (eqN(g1, f)) return false; const fl = []; if (hasFn(f, ['sinh'])) fl.push('sh <i>u</i> = ' + frac('<i>e<sup>u</sup></i> − <i>e</i><sup>−<i>u</i></sup>', '2')); if (hasFn(f, ['cosh'])) fl.push('ch <i>u</i> = ' + frac('<i>e<sup>u</sup></i> + <i>e</i><sup>−<i>u</i></sup>', '2')); if (hasFn(f, ['tanh'])) fl.push('th <i>u</i> = 1 − ' + frac('2', '1 + <i>e</i><sup>2<i>u</i></sup>')); o.push({ cap: 'Записываем через экспоненты', h: fl.map(hint).concat(['= ' + lim1(g1, c)]) }); next(g1, c, o, dep, V); return true;
    });
    // 19. Лопиталь для остального
    RULES.push(function lopital(f, c, o, dep, V) {
      if (c.lop > 2 || V.k === 'dne') return false; const nf = [], df = []; factorsOf(f).forEach(q => { const [b, e] = baseExp(q); if (isNum(e) && e.p < 0n) df.push(S(POW(b, nneg(e)))); else nf.push(q); }); let Nn = S(MUL(nf.concat([ONE]))), Dn = S(MUL(df.concat([ONE])));
      if (!df.length) { const z = nf.filter(q => isC0(val(q, c))), r = nf.filter(q => !z.includes(q)); if (!z.length || !r.length) return false; Dn = S(POW(S(MUL(z)), MONE)); Nn = S(MUL(r)); }
      const a = val(Nn, c), b = val(Dn, c); if (!a || !b || !(isC0(a) && isC0(b) || a.k === 'inf' && b.k === 'inf')) return false; const da = S(diff(Nn)), db = S(diff(Dn)), g1 = S(MUL([da, POW(db, MONE)])); if (size(g1) > 90) return false; tag(c, 'правило Лопиталя'); const c2 = cc(c, { lop: (c.lop || 0) + 1 });
      o.push({ cap: '{' + frac(isC0(a) ? '0' : '∞', isC0(b) ? '0' : '∞') + '}: правило Лопиталя, производные числителя и знаменателя', h: ['= ' + LM(c) + frac('(' + H(Nn, c) + ')′', '(' + H(Dn, c) + ')′'), '= ' + LM(c) + frac(H(da, c), H(db, c))] }); next(g1, c2, o, dep, V); return true;
    });
    function limitAny(f0, a, d0) {
      VC = new Map(); LC.clear(); const f = S(f0); if (a.kind === 'num') a = { kind: 'num', node: S(a.node) };
      const c = { v: 'x', a, d: a.kind === 'num' ? d0 || 0 : 0, tags: [], used: {} }; let V = val(f, c); if (!V) throw new Error('Не удалось'); if (V.k === 'dom') throw new Error('Функция не определена около точки');
      const steps = []; if (V.only) { c.d = V.only; const pt = R(S(a.node)); steps.push({ cap: V.only > 0 ? 'Слева от точки функция не определена ⇒ берём предел справа' : 'Справа от точки функция не определена ⇒ берём предел слева', h: ['<i>x</i> → ' + (isVal(S(a.node), 0) ? '' : pt) + (V.only > 0 ? '+0' : '−0')] }); }
      const V0 = V; V = val(f, c) || V;
      let noSteps = false; try { solve(f, c, steps, 0); } catch (e) { if (!e.no && !e.lim) throw e; noSteps = true; steps.length = 0; c.tags = []; const fz = hasFact(f) && a.kind === 'inf' && a.sign > 0 && (isC0(V) || V.k === 'inf') ? limSteps(f) : null; if (fz && fz.tags && fz.tags[0] === 'отношение соседних') { noSteps = false; c.tags = fz.tags.slice(); steps.push({ cap: 'Натуральные числа', h: ['факториал определён для натуральных чисел, поэтому пишем <i>n</i> вместо <i>x</i>'] }, ...fz.st); } else steps.push({ cap: 'Пошаговое решение подобрать не удалось', h: ['ответ посчитан точно, по скорости роста функций'] }); }
      // одинаковые подряд строки убираем
      steps.forEach(s => { s.h = [].concat(s.h).filter(Boolean).map(h => h.replace(/<wbr>/g, '')); s.cap = s.cap.replace(/<wbr>/g, '').replace(/^(<b>.*?<\/b> ?)?([а-я])/, (m, b, l) => (b || '') + l.toUpperCase()); });
      const ans = valH(V0), L = V0.L && V0.P && (V0.k === 'dne' && !V0.osc || (V0.k === 'inf' && !V0.s)) ? 'слева ' + valH(V0.L) + ', справа ' + valH(V0.P) : '';
      steps.push({ cap: 'Ответ', h: ['lim = ' + ans], ans: true });
      const cn = V0.k === 'num' ? nice(V0.c) : null;
      return { ans, ansNode: cn, kind: V0.k, side: L, oneSide: V0.only || 0, steps, tags: uniq(c.tags), noSteps, V: V0, approx: cn && !isInt(cn) ? fmtN(nv(cn), 4) : '' };
    }
    /* =====================================================================
       Часть 3 (v35): последовательности — N(ε), ряды — сходимость. Внутри n — это X.
       ===================================================================== */
    const INF = { kind: 'inf', sign: 1 }, newC = () => ({ v: 'n', a: INF, d: 0, tags: [], used: {} }), CN = newC(), CEP = { v: 'ε', a: { kind: 'num', node: ZERO }, d: 1 }, CMM = { v: 'M', a: INF, d: 0 };
    const pwS = n => {                         // 3ⁿ⁺¹ → 3·3ⁿ
      n = S(n); if (!hasX(n) || n.t === 'var') return n; if (n.t === 'fn') return S(FN(n.f, pwS(n.u))); if (n.a) return S({ t: n.t, a: n.a.map(pwS) });
      if (hasX(n.e) && !hasX(n.b)) { let l = null; try { l = linear(S(expandAll(n.e))); } catch (e) {} if (l && !isZ(l.b)) return S(MUL([POW(n.b, l.b), POW(n.b, S(MUL([l.a, X])))])); return n; } return S(POW(pwS(n.b), pwS(n.e)));
    };
    const dnm = n => {                         // 2⁻ⁿ → 1/2ⁿ (только для показа)
      if (!hasX(n) || n.t === 'var') return n; const mk2 = o => { o._s = true; return o; };
      if (n.t === 'pow' && hasX(n.e) && !hasX(n.b) || n.t === 'fn' && n.f === 'exp') { const e = n.t === 'pow' ? n.e : n.u; if (termsOf(e).every(t => splitSign(t).neg || !hasX(t)) && splitSign(termsOf(e).find(hasX)).neg) { const p = S(MUL([MONE, e])); return mk2({ t: 'pow', b: mk2(n.t === 'pow' ? { t: 'pow', b: n.b, e: p } : { t: 'fn', f: 'exp', u: p }), e: MONE }); } return n; }
      if (n.a) return mk2({ t: n.t, a: n.a.map(dnm) }); if (n.t === 'pow') return mk2({ t: 'pow', b: dnm(n.b), e: dnm(n.e) }); return mk2({ t: 'fn', f: n.f, u: dnm(n.u) });
    };
    const hn = n => H(S(n), CN).replace(/<i>y<\/i>/g, '<i>x</i>'), LE = ' ≤ ', GE = ' ≥ ', LT = ' &lt; ', GT = ' &gt; ', an = '<i>a<sub>n</sub></i>', bn = '<i>b<sub>n</sub></i>', nI = '<i>n</i>', mod = h => '|' + h + '|';
    const ev = (f, n) => evalNode(f, n);
    // (−1)ⁿ и cos πn отделяем: f = A + (−1)ⁿ·B
    const SGC = { t: 'const', name: 'Sg' };
    function altSplit(f) {
      let hit = false; const lin2 = u => { try { return linear(S(expandAll(u))); } catch (e) { return null; } };
      const sg = l => { if (!l || !isInt(l.a) || !isInt(l.b)) return null; hit = hit || l.a.p % 2n !== 0n; return S(MUL([l.b.p % 2n === 0n ? ONE : MONE, l.a.p % 2n === 0n ? ONE : SGC])); };
      const go = n => { n = S(n); if (!hasX(n) || n.t === 'var') return n;
        if (n.t === 'pow' && hasX(n.e) && isNum(n.b) && n.b.p < 0n) { const s = sg(lin2(n.e)); if (!s) throw new Error('Отрицательное основание в степени'); return S(MUL([s, isVal(n.b, -1) ? ONE : POW(nneg(n.b), n.e)])); }
        if (n.t === 'fn' && n.f === 'cos') { const s = sg(lin2(S(MUL([n.u, POW(CPI, MONE)])))); if (s) return s; }
        if (n.t === 'fn' && n.f === 'sin') { const l = lin2(S(MUL([n.u, POW(CPI, MONE)]))); if (l && isInt(l.a) && isInt(l.b)) return ZERO; if (l && isInt(l.a) && l.b.q === 2n) { const s = sg({ a: l.a, b: nadd(l.b, N(-1, 2)) }); if (s) return s; } }
        if (n.a) return S({ t: n.t, a: n.a.map(go) }); if (n.t === 'pow') return S(POW(go(n.b), go(n.e))); return S(FN(n.f, go(n.u))); };
      const g1 = go(f); if (!hit) return { A: S(f), B: null };
      const at = v => S(replaceKey(g1, 'Sg', v)), p = at(ONE), q = at(MONE);
      const h2 = z => { z = S(tidy(z)); const gI = (a, b) => b ? gI(b, a % b) : a < 0n ? -a : a; let k = HALF; const fs = factorsOf(z).map(q => { if (q.t !== 'add') return q; const cs = q.a.map(t => splitCoef(t)[0]); if (!cs.every(isInt)) return q; const g0 = cs.reduce((a, c) => gI(a, c.p), 0n); if (g0 < 2n) return q; k = S(MUL([k, N(g0)])); return S(ADD(q.a.map(t => S(MUL([N(1, g0), t]))))); }); return S(MUL(fs.concat([k]))); }; return { A: h2(ADD([p, q])), B: h2(ADD([p, MUL([MONE, q])])) };
    }
    function limSteps(f) {                     // решение предела при n → ∞ для вставки
      const c = newC(), st = []; const V = val(f, c); if (!V) return { V: null, st: [] };
      if (hasFact(f) && (isC0(V) || V.k === 'inf')) { const un = '<i>u<sub>n</sub></i>', z = facLim(S(f), un); if (z && (isC0(V) ? z.zero : z.inf)) return { V, st: [{ cap: 'Обозначение', _v: V, h: [un + ' = ' + hn(f)] }].concat(z.st), tags: ['отношение соседних'] }; }
      try { solve(S(f), c, st, 0); } catch (e) { if (!e.no && !e.lim) throw e; st.length = 0; st.push({ cap: 'Предел', _v: V, h: [lim1(f, c) + ' = ' + valH(V)] }); }
      return { V, st, tags: c.tags };
    }
    const clean = s => { s.forEach(q => { q.h = [].concat(q.h).filter(Boolean).filter((h, i, a) => !i || h !== a[i - 1]).map(h => h.replace(/<wbr>|<!--w-->/g, '')); q.cap = q.cap.replace(/<wbr>/g, '').replace(/^(<b>.*?<\/b> ?)?([а-я])/, (m, b, l) => (b || '') + l.toUpperCase()); }); return s; };
    /* ---------- оценки: |f| ≤ c·nᵖ·qⁿ и f ≥ c·nᵖ·qⁿ при n ≥ n0 ---------- */
    const B0 = (c, p, q, n0, rows) => ({ c: S(c), p: p || ZERO, q: S(q || ONE), n0: n0 || 1, rows: rows || [] });
    const bForm = b => S(MUL([b.c, POW(X, b.p), isVal(b.q, 1) ? ONE : b.q.t === 'const' ? FN('exp', X) : POW(b.q, X)]));
    const lastNeg = f => {                     // наименьшее n0: f(n) ≥ 0 при всех n ≥ n0 (многочлен)
      const c = polyCoeffs(f); let m = 0; polyRoots(c).forEach(r => { m = Math.max(m, r.v); }); let k = Math.max(1, Math.ceil(m - 1e-9)); while (k > 1 && ev(f, k - 1) >= -1e-12) k--; while (ev(f, k) < -1e-12) k++; return k;
    };
    const lastRt = f => { const c = polyCoeffs(f); let m = 1; if (c && deg(c) > 0) polyRoots(c).forEach(r => { m = Math.max(m, Math.ceil(r.v - 1e-9)); }); return m; };   // все вещественные корни левее
    const suf = n0 => n0 > 1 ? ' при ' + nI + GE + n0 : '';
    function polyB(f, up) {
      let c = polyCoeffs(f); const D = deg(c); let g0 = f; if (nval(c[D]) < 0) { c = c.map(nneg); g0 = S(polyNode(c)); }
      const mono = c.filter(v => v.p !== 0n).length === 1, lead1 = c[D]; if (D === 0) return B0(lead1);
      if (mono) return B0(lead1, N(D));
      const ns = lastNeg(g0), neg = c.slice(0, D).some(v => v.p < 0n);
      if (up) {
        let s = ZERO; c.forEach(v => { if (v.p > 0n) s = nadd(s, v); }); const mid = c.map((v, k) => v.p > 0n ? S(MUL([v, POW(X, N(D))])) : null).filter(Boolean).reverse(), r = S(MUL([s, POW(X, N(D))]));
        return B0(s, N(D), ONE, ns, [hn(g0) + LE + (mid.length > 1 ? mid.map(hn).join(' + ') + ' = ' : '') + hn(r) + suf(ns)]);
      }
      if (!neg) return B0(lead1, N(D), ONE, 1, [hn(g0) + GT + hn(S(MUL([lead1, POW(X, N(D))])))]);
      const h = ndiv(lead1, N(2)), rest = S(ADD([g0, MUL([nneg(h), POW(X, N(D))])])), n0 = lastNeg(rest);
      return B0(h, N(D), ONE, n0, [hn(g0) + GE + hn(S(MUL([h, POW(X, N(D))]))) + suf(n0) + ' ' + hint('разность ' + hn(rest) + ' ≥ 0')]);
    }
    const big1 = (a, b) => { const q = nv(a.q) - nv(b.q); return Math.abs(q) > 1e-12 ? q : nval(a.p) - nval(b.p); };
    function bnd2(f, up) {
      f = S(f); if (!hasX(f)) return B0(nv(f) < 0 ? S(MUL([MONE, f])) : f);
      if (polyCoeffs(f)) return polyB(f, up);
      const mulB = l => l.reduce((a, b) => B0(MUL([a.c, b.c]), nadd(a.p, b.p), MUL([a.q, b.q]), Math.max(a.n0, b.n0), a.rows.concat(b.rows)));
      if (f.t === 'mul' && up && hasFact(f)) {
        const fs = f.a, i = fs.findIndex(q => q.t === 'pow' && isVal(S(q.e), -1) && q.b.t === 'fn' && q.b.f === 'fact' && q.b.u.t === 'var'), j = fs.findIndex(q => q.t === 'pow' && q.e.t === 'var' && isInt(q.b) && q.b.p > 0n);
        if (i >= 0 && j >= 0) { const k = fs[j].b.p, K = N(k ** k, fact(k)), C = nmul(K, N(k)), rest = fs.filter((q, z) => z !== i && z !== j), w = S(MUL([fs[i], fs[j]])), r = B0(C, N(-1), ONE, Number(k) + 1, [hn(w) + ' = ' + frac(String(k), '1') + DOT + frac(String(k), '2') + DOT + '…' + DOT + frac(String(k), nI), hn(w) + LE + (isVal(K, 1) ? '' : R(K) + DOT) + frac(String(k), nI) + suf(Number(k) + 1) + ' ' + hint('множители после ' + k + '/' + k + ' меньше 1')]); return rest.length ? mulB([r].concat(rest.map(q => bnd2(q, up)))) : r; }
      }
      if (up && hasFact(f)) { const r = facUp(f); if (r) return r; }
      if (f.t === 'mul') return mulB(f.a.map(q => bnd2(q, up)));
      if (f.t === 'pow' && !hasX(f.e)) {
        const e = S(f.e); if (!isNum(e)) throw NO('e'); const neg = e.p < 0n, b = bnd2(f.b, neg ? !up : up);
        return B0(POW(b.c, e), nmul(b.p, e), POW(b.q, e), b.n0, b.rows);
      }
      if (f.t === 'pow' && !hasX(f.b) || f.t === 'fn' && f.f === 'exp') { const b = f.t === 'pow' ? f.b : CE, l = linear(S(expandAll(f.t === 'pow' ? f.e : f.u))); if (!l) throw NO('exp'); if (nv(b) < 0 && !up) throw NO('exp'); const ab = absC(b); return B0(POW(ab, l.b), ZERO, POW(ab, l.a)); }
      if (f.t === 'pow') { if (!up) { const b = bnd2(f.b, false); if (b.p.p > 0n && f.e.t === 'var' && f.b.t === 'var') return B0(ONE, N(2), ONE, 2, [hn(f) + GE + hn(POW(X, N(2))) + suf(2)]); } throw NO('u^v'); }
      if (f.t === 'fn') {
        if (up && (f.f === 'sin' || f.f === 'cos')) return B0(ONE, ZERO, ONE, 1, [mod(hn(f)) + LE + '1']);
        if (f.f === 'arctan') { if (up) return B0(MUL([HALF, CPI]), ZERO, ONE, 1, [mod(hn(f)) + LT + 'π/2']); if (f.u.t === 'var') return B0(MUL([N(1, 4), CPI]), ZERO, ONE, 1, [hn(f) + GE + 'π/4']); }
        if (f.f === 'ln' && f.u.t === 'var') return up ? B0(ONE, HALF, ONE, 1, [hn(f) + LT + '√' + nI + ' ' + hint('наибольшее значение ln x/√x равно 2/e < 1')]) : B0(ONE, ZERO, ONE, 3, [hn(f) + GT + '1' + suf(3)]);
        if (f.f === 'fact' && !up && f.u.t === 'var') return B0(HALF, ZERO, N(2), 1, [nI + '! ≥ 2<sup>' + nI + '−1</sup>']);
        throw NO('fn');
      }
      // ⁿ√c − 1 и ⁿ√n − 1: неравенство Бернулли
      if (up && f.a.length === 2) { const i = f.a.findIndex(q => q.t === 'pow' && eqN(q.e, POW(X, MONE))), k = f.a[1 - i]; if (i >= 0 && isVal(k, -1)) { const b = f.a[i].b, al = '<i>α</i>', rt = hn(f.a[i]);
        if (isNum(b) && nval(b) > 1) return B0(nadd(b, MONE), N(-1), ONE, 1, [al + ' = ' + rt + ' − 1' + GT + '0', '(1 + ' + al + ')<sup>' + nI + '</sup> = ' + R(b) + ' и (1 + ' + al + ')<sup>' + nI + '</sup> ≥ 1 + ' + nI + al + ' ' + hint('неравенство Бернулли'), '⇒ ' + al + LE + frac(R(nadd(b, MONE)), nI)]);
        if (b.t === 'var') return B0(N(2), N(-1, 2), ONE, 2, [al + ' = ' + rt + ' − 1' + GT + '0', nI + ' = (1 + ' + al + ')<sup>' + nI + '</sup> ≥ ' + frac(nI + '(' + nI + ' − 1)', '2') + al + '<sup>2</sup> ' + hint('бином Ньютона'), '⇒ ' + al + '<sup>2</sup>' + LE + frac('2', nI + ' − 1') + LE + frac('4', nI) + ' при ' + nI + GE + '2']); } }
      // сумма
      const ts = f.a, sg = ts.map(t => { let s = 0; for (const k of [5, 9, 20, 41]) { const v = Math.sign(ev(t, k)); if (s && v !== s) s = NaN; else s = s === 0 ? v : s; } return s; });
      if (up) {
        const l = ts.map(t => bnd2(t, true)); let q = l[0].q, p = l[0].p, c = l[0].c, n0 = l[0].n0; l.slice(1).forEach(b => { if (nv(b.q) > nv(q)) q = b.q; if (rc(b.p, p) > 0) p = b.p; c = S(ADD([c, b.c])); n0 = Math.max(n0, b.n0); });
        const r = B0(c, p, q, n0, l.flatMap(b => b.rows)); r.rows.push((sg.every(s => s > 0) ? hn(f) : mod(hn(f))) + LE + hn(bForm(r)) + suf(n0)); return r;
      }
      if (sg.some(s => !s)) { const ob = ts.filter((t, i) => !sg[i] || !isFinite(sg[i])).map(t => ival(t)); if (ob.some(z => !z)) throw NO('sign'); const lo = S(ADD(ts.filter((t, i) => sg[i] && isFinite(sg[i])).concat(ob.map(z => z.lo)))), b = bnd2(lo, false); b.rows.unshift(...ob.flatMap(z => z.rows), hn(f) + GE + hn(lo)); return b; } let F = f, s2 = sg; const pos = ts.filter((t, i) => sg[i] > 0), nt = ts.filter((t, i) => sg[i] < 0); if (!pos.length) return bnd2(S(MUL([MONE, f])), false);
      const lp = pos.map(t => bnd2(t, false)); let j = 0; lp.forEach((b, i) => { if (big1(b, lp[j]) > 0) j = i; });
      if (!nt.length) {
        const eqs = lp.filter(b => Math.abs(big1(b, lp[j])) < 1e-12), r = B0(S(ADD(eqs.map(b => b.c))), lp[j].p, lp[j].q, Math.max(...eqs.map(b => b.n0)), eqs.flatMap(b => b.rows)); const rh = hn(bForm(r)); if (rh !== hn(f)) r.rows.push(hn(f) + GE + rh + suf(r.n0)); return r;
      }
      const bn2 = nt.map(t => bnd2(t, true)), G = bForm(lp[j]); if (bn2.some(b => big1(b, lp[j]) > -1e-12)) throw NO('neg');
      let n0 = Math.max(lp[j].n0, 1); const okN = n => { for (let k = n; k < n + 60; k++) if (!(ev(f, k) >= ev(G, k) / 2 - 1e-12)) return false; return true; }; while (n0 < 200 && !okN(n0)) n0++; if (n0 >= 200) throw NO('n0');
      const r = B0(MUL([HALF, lp[j].c]), lp[j].p, lp[j].q, n0, lp[j].rows.slice()); r.rows.push(hn(f) + GE + hn(bForm(r)) + suf(n0) + '<!--w-->'); return r;
    }
    // √A − B → (A − B²)/(√A + B)
    function conjN(f) {
      const out = []; const g1 = S(MUL(factorsOf(S(f)).map(q => {
        const [b, e] = baseExp(q); if (b.t !== 'add' || !isVal(e, 1)) return q; const inf = b.a.filter(t => { const v = val(t, CN); return v && v.k === 'inf'; }); const wr = b.a.filter(t => hasRootX(t)); if (!wr.length || (inf.length < 2 && !isC0(val(b, CN)))) return q;
        const rq = new Set(); has(b, z => { if (z.t === 'pow' && hasX(z.b) && !hasX(z.e) && !isInt(S(z.e))) rq.add(S(z.e).q); return false; }); if (rq.size !== 1) return q; const m = [...rq][0]; if (m !== 2n && m !== 3n) return q;
        const A = wr[0], Bn = S(ADD(b.a.filter(t => t !== A))); if (hasRootX(Bn) && Bn.t === 'add') return q;
        const cj = m === 2n ? S(ADD([A, MUL([MONE, Bn])])) : S(ADD([POW(A, N(2)), MUL([MONE, A, Bn]), POW(Bn, N(2))])), k = S(expandAll(m === 2n ? ADD([POW(A, N(2)), MUL([MONE, POW(Bn, N(2))])]) : ADD([POW(A, N(3)), POW(Bn, N(3))]))); if (hasRootX(k)) return q;
        const flip = nv(splitCoef(A)[0]) < 0 && m === 2n; out.push(m === 2n ? 'умножаем и делим на сопряжённое' : 'умножаем и делим на неполный квадрат'); return S(MUL([flip ? neg1(k) : k, POW(flip ? neg1(cj) : cj, MONE)]));
      })));
      return out.length ? { n: g1, why: out[0] } : null;
    }
    // точный вид: c/(kn + b)ᵐ или c·qⁿ
    function exact(d) {
      d = S(d); let c = ONE, L = null, m = ZERO, q = null; { const w = factorsOf(d).filter(hasX); if (w.length === 1) { const [b, e] = baseExp(w[0]); if (b.t === 'fn' && b.f === 'ln' && isNum(e) && e.p < 0n) { const l = b.u.t === 'var' ? { a: ONE, b: ZERO } : linear(b.u); if (l && l.a.p > 0n) return { c: S(MUL(factorsOf(d).filter(z => !hasX(z)).concat([ONE]))), L: l, m: nneg(e), ln: b }; } } } const fs = factorsOf(joinExp(d)).flatMap(f => { const [b, e] = baseExp(f); if (!polyCoeffs(b) || !hasX(b) || !isNum(e) || deg(polyCoeffs(b)) < 2) return [f]; return factorPoly(b).map(z => S(POW(z, e))); });
      for (const f of fs) {
        if (!hasX(f)) { c = S(MUL([c, f])); continue; } const [b, e] = baseExp(f);
        if (f.t === 'pow' && hasX(f.e) && !hasX(f.b) || f.t === 'fn' && f.f === 'exp') { const l = linear(S(expandAll(f.u || f.e))), bb = f.t === 'pow' ? f.b : CE; if (!l || q) return null; q = S(POW(bb, l.a)); c = S(MUL([c, POW(bb, l.b)])); continue; }
        if (!isNum(e) || e.p >= 0n) return null; const l = b.t === 'var' ? { a: ONE, b: ZERO } : linear(b); if (!l) return null; const r = ndiv(l.b, l.a); if (L && rc(ndiv(L.b, L.a), r) !== 0) return null; if (L) { c = S(MUL([c, POW(ndiv(l.a, L.a), e)])); m = nadd(m, nneg(e)); } else { L = l; m = nneg(e); }
      }
      if (q && L) return null; if (q) return nv(q) > 0 && nv(q) < 1 ? { q, c } : null; if (!L) return null;
      if (L.a.p < 0n) { L = { a: nneg(L.a), b: nneg(L.b) }; if (!isInt(m)) return null; if (m.p % 2n !== 0n) c = S(MUL([MONE, c])); } return { c, L, m };
    }
    const absN = c => nv(c) < 0 ? S(MUL([MONE, c])) : S(c);
    // решаем c/(kn+b)ᵐ < ε или c·qⁿ < ε, пишем строки; z — переменная (ε или 1/M)
    function solveIneq(E, isM) {
      const C1 = isM ? CMM : CEP, z = isM ? MUL([X]) : POW(X, MONE), h = [], c = absN(E.c), he = n => H(S(n), C1), rhs = S(MUL([c, z])), lim = isM ? '<i>M</i>' : '<i>ε</i>';
      let Nn;
      if (E.ln) {
        const im = ndiv(ONE, E.m), r = S(POW(rhs, im)); if (!isVal(E.m, 1)) h.push(hn(POW(E.ln, E.m)) + GT + he(rhs)); h.push(hn(E.ln) + GT + he(r)); const ex = S(FN('exp', r)); if (E.ln.u.t !== 'var') h.push(hn(E.ln.u) + GT + he(ex)); Nn = S(ADD([MUL([ex, POW(E.L.a, MONE)]), nneg(ndiv(E.L.b, E.L.a))])); h.push(nI + GT + he(Nn));
      } else if (E.q) {
        const Q = S(POW(E.q, MONE)), lhs = Q.t === 'const' ? '<i>e<sup>n</sup></i>' : hn(POW(Q, X)); h.push(lhs + GT + he(rhs)); Nn = S(MUL([FN('ln', rhs), Q.t === 'const' ? ONE : POW(FN('ln', Q), MONE)]));
        h.push(Q.t === 'const' ? nI + GT + he(Nn) : nI + GT + 'log<sub>' + R(Q) + '</sub>' + par(he(rhs)) + ' = ' + frac(he(FN('ln', rhs)), he(FN('ln', Q))));
      } else {
        const ln = S(ADD([MUL([E.L.a, X]), E.L.b])), im = ndiv(ONE, E.m), one = isVal(E.m, 1); if (!one) h.push(hn(POW(ln, E.m)) + GT + he(rhs));
        const r = S(POW(rhs, im)); if (ln.t !== 'var') h.push(hn(ln) + GT + he(r)); Nn = S(ADD([MUL([r, POW(E.L.a, MONE)]), nneg(ndiv(E.L.b, E.L.a))])); h.push(nI + GT + he(Nn));
      }
      return { h, Nn, lim };
    }
    function seqN(f0, eps) {
      VC = new Map(); LC.clear(); const f = S(f0), steps = [], tags = []; if (!hasX(f)) { const h = R(nice(f)); if (!isFinite(nv(f))) throw new Error('Нужна формула от n'); return { steps: clean([{ cap: 'Все члены одинаковые', _v: false, h: [an + ' = ' + h + ' ⇒ <i>a</i> = ' + h, mod(an + ' − <i>a</i>') + ' = 0' + LT + '<i>ε</i> при любом ' + nI] }, { cap: 'Ответ', _v: false, h: ['подходит любой номер, N(<i>ε</i>) = 1'] }]), ans: '1', a: h, av: nv(f), Nf: () => 1, tags: [], nums: [], n0: 1, proved: true, f }; } const { A, B } = altSplit(f), hf = hn(f);
      if ([1000, 1001, 1002, 1003].some(k => !isFinite(ev(f, k)) && !/fact|pow/.test(key(f) + 'pow'))) throw new Error('Не определена при больших n');
      const VA = val(A, CN), VB = B ? val(B, CN) : null; if (!VA || (B && !VB)) throw new Error('Не удалось');
      if (B && !isC0(VB)) { const p = val(S(ADD([A, B])), CN), q = val(S(ADD([A, MUL([MONE, B])])), CN); return { none: true, steps: clean([{ cap: 'Чётные и нечётные номера ведут себя по-разному', h: ['при чётных ' + nI + ': ' + an + ' → ' + valH(p), 'при нечётных ' + nI + ': ' + an + ' → ' + valH(q), '⇒ предела нет, N(<i>ε</i>) не существует'] }]), ans: 'предела нет', tags: [] }; }
      if (VA.k === 'dne' || VA.k === 'dom') { let st0 = null; try { st0 = noLim2(A); } catch (e) { st0 = null; } if (st0) return { none: true, steps: clean(st0), ans: 'предела нет', tags: [] }; const s = limSteps(A); return { none: true, steps: clean(s.st), ans: 'предела нет', tags: [] }; }
      if (VA.k === 'inf') return seqM(f, A, B, VA, eps);
      const a = nice(VA.c), aH = R(a), ls = hasX(A) ? limSteps(A) : { st: [] };
      steps.push({ cap: 'Находим предел', _v: false, h: ls.st.length ? [] : [] }, ...ls.st.map(s => s)); if (!steps[0].h.length) steps[0].h = [LM(CN) + hf]; if (B) steps.push({ cap: '(−1)ⁿ ограничена, множитель при ней → 0', _v: false, h: [hn(S(MUL([POW(MONE, X), B]))) + ' → 0'] });
      const az = isZ(a); steps.push({ cap: 'Предел найден', _v: VA, h: ['<i>a</i> = ' + aH] });
      // --- разность ---
      let d = tidy(sub1(pwS(A), a)); if (hasRootX(A) && !az0(a)) { const fs = factorsOf(S(A)), dn = fs.filter(q => { const [b, e] = baseExp(q); return isNum(e) && e.p < 0n && polyCoeffs(b); }); if (dn.length) { const D = S(MUL(dn.map(q => POW(q, MONE)))), U = S(MUL(fs.filter(q => !dn.includes(q)).concat([ONE]))), nn = S(ADD([U, S(expandAll(MUL([MONE, a, D])))])), d2 = S(MUL([ratOut(nn), POW(D, MONE)])); if (conjN(d2)) d = d2; } }
      let hd = mod(hf + (az ? '' : (nv(a) < 0 ? ' + ' + R(neg1(a)) : ' − ' + (a.t === 'add' ? par(aH) : aH)))), h2 = []; const zeroA = !hasX(d) && isZ(d);
      if (B) { h2.push(hd + (zeroA ? ' = ' + hn(absH(B)) : ' ≤ ' + mod(hn(absH(d))) + ' + ' + mod(hn(absH(B))))); }
      else { const pt0 = h => h.replace(/<[^>]+>/g, '').replace(/\s/g, ''), z = mod(hn(absH(d))); h2.push(hd + (pt0(z) === pt0(hd) ? '' : ' = ' + z)); }
      if (!B && zeroA) { steps.push({ cap: 'Все члены равны пределу', h: [hd + ' = 0' + LT + '<i>ε</i> всегда'] }); return { steps: clean(steps), ans: '1', a: aH, av: nv(a), Nf: () => 1, tags, nums: [], n0: 1 }; }
      const sp = B || zeroA ? null : splitRoots(d); if (sp) { h2.push(hint('для каждого корня берём свою прямую и пользуемся |<i>x</i> + <i>y</i>| ≤ |<i>x</i>| + |<i>y</i>|'), LE.trim() + ' ' + sp.map(q => mod(hn(q))).join(' + ')); }
      let parts = sp || (B ? (zeroA ? [B] : [d, B]) : [d]); parts = parts.map(q => { const k = conjN(q); if (k) { if (!h2.includes(hint(k.why))) h2.push(hint(k.why)); h2.push((sp || B ? mod(hn(absH(q))) + ' ' : '') + '= ' + mod(hn(absH(k.n)))); return tidy1(k.n); } return q; });
      steps.push({ cap: 'Насколько ' + an + ' отличается от предела', h: h2 });
      const E = parts.length === 1 ? exact(parts[0]) : null; let n0 = 1, form = null, proved = true, note = ''; const h3 = [];
      const err = n => Math.abs(ev(f, n) - nv(a)), chkF = (G, m) => { for (let k = m; k < m + 400; k++) { const e = err(k), g2 = ev(G, k); if (isFinite(e) && e > g2 * (1 + 1e-9) + 1e-13) return false; } return true; };
      if (E) {
        form = E; const c = absN(E.c);
        if (E.ln) { form.G = S(MUL([c, POW(E.ln, nneg(E.m))])); if (nv(E.c) < 0) steps.push({ cap: 'Раскрываем модуль', h: [mod(an + ' − <i>a</i>') + ' = ' + hn(form.G)] }); let k = 1; while (!(ev(E.ln, k) > 0)) k++; if (k > 1) n0 = k; }
        else if (!E.q) { const ln = S(ADD([MUL([E.L.a, X]), E.L.b])), r = -nval(E.L.b) / nval(E.L.a), G = S(MUL([c, POW(ln, nneg(E.m))])); let k = 1; while (!(ev(ln, k) > 0)) k++; if (r >= 1 - 1e-12) { h3.push(hn(ln) + GT + '0 при ' + nI + GE + k); note = 'это число больше ' + R(S(nneg(ndiv(E.L.b, E.L.a)))) + ', поэтому условие ' + nI + GE + k + ' выполнено само'; } h3.push(mod(an + ' − <i>a</i>') + ' = ' + hn(G)); if (h3.length > 1 || nv(E.c) < 0) steps.push({ cap: 'Раскрываем модуль', h: h3 }); form.G = G; }
        else { { const Q = S(POW(E.q, MONE)); form.G = S(MUL([c, Q.t === 'const' ? FN('exp', MUL([MONE, X])) : POW(Q, MUL([MONE, X]))])); } if (nv(E.c) < 0) steps.push({ cap: 'Раскрываем модуль', h: [mod(an + ' − <i>a</i>') + ' = ' + hn(form.G)] }); }
      } else {
        try {
          const bs = parts.map(q => bnd2(q, true)); let b = bs[0]; if (bs.length > 1) { let q = bs[0].q, p = bs[0].p; bs.forEach(z => { if (nv(z.q) > nv(q)) q = z.q; if (rc(z.p, p) > 0) p = z.p; }); b = B0(ADD(bs.map(z => z.c)), p, q, Math.max(...bs.map(z => z.n0)), bs.flatMap(z => z.rows)); }
          const rows = uniq(b.rows), qv = nv(b.q); let n1 = b.n0;
          if (qv < 1 - 1e-12) {
            if (rc(b.p, ZERO) > 0) { const k = BigInt(Math.ceil(nval(b.p))) + 1n, Q = S(POW(b.q, MONE)); let m = 1; const ok = z => { for (let j = z; j < z + 300; j++) if (j * Math.log(nv(Q)) < Number(k) * Math.log(j) - 1e-12) return false; return true; }; while (m < 5000 && !ok(m)) m++; if (m >= 5000) throw NO('slow'); rows.push(hn(POW(Q, X)) + GE + hn(POW(X, N(k))) + suf(m) + ' ' + hint('показательная растёт быстрее степени')); n1 = Math.max(n1, m); b = B0(b.c, nadd(b.p, N(-k)), ONE, n1); }
            else { b = B0(b.c, ZERO, b.q, n1); }
          }
          if (nv(b.q) > 1 + 1e-12 || (Math.abs(nv(b.q) - 1) < 1e-12 && rc(b.p, ZERO) >= 0)) throw NO('weak');
          const G = bForm(b); if (!chkF(G, n1)) throw NO('bad bound'); n0 = n1; rows.push('⇒ ' + mod(an + ' − <i>a</i>') + LE + hn(G) + suf(n1)); steps.push({ cap: 'Оцениваем сверху чем-то простым', h: rows, note: 'числитель увеличиваем, знаменатель уменьшаем — дробь только растёт' });
          form = Math.abs(nv(b.q) - 1) > 1e-12 ? { q: b.q, c: b.c, G } : { c: b.c, L: { a: ONE, b: ZERO }, m: nneg(b.p), G }; tags.push('оценка сверху');
        } catch (e) {
          if (!e.no && !e.lim) throw e; if (parts.some(hasFact)) throw new Error('Не умею оценить'); const Lq = parts.map(q => lead(q, CN)); if (Lq.some(l => !l || l.m.E.length || !isZ(l.m.q) || !isNum(l.m.p) || l.m.p.p >= 0n)) throw new Error('Не умею оценить'); let p = Lq[0].m.p; Lq.forEach(l => { if (rc(l.m.p, p) > 0) p = l.m.p; }); let s = 0; Lq.forEach(l => { if (rc(l.m.p, p) === 0) s += Math.abs(evalNode(l.n, 1)); });
          const c = N(BigInt(Math.max(1, Math.ceil(s * 2 * 4 - 1e-9))), 4n), G = S(MUL([c, POW(X, p)])); let m = 1; while (m < 3000 && !chkF(G, m)) m++; if (m >= 3000) throw new Error('Не умею оценить'); n0 = m; proved = false;
          steps.push({ cap: 'Оцениваем с запасом', h: Lq.map((l, i) => mod(hn(parts[i])) + ' ~ ' + hn(absH(l.n))).concat(['⇒ ' + mod(an + ' − <i>a</i>') + LE + hn(G) + suf(m)]), note: 'запас взят с проверкой на числах, строгим выводом это не подкреплено' }); form = { c, L: { a: ONE, b: ZERO }, m: nneg(p), G }; tags.push('оценка с запасом');
        }
      }
      const I3 = solveIneq(form, false); steps.push({ cap: 'Требуем, чтобы было меньше ε', h: [hn(form.G) + LT + '<i>ε</i>'].concat(I3.h) });
      return finN(f, steps, tags, I3, n0, note, a, eps, false, proved);
    }
    function splitRoots(d) {                   // √P − √Q − c → (√P − αn − β) − (√Q − γn − δ)
      const [k0, r0] = splitCoef(S(d)); const s = d.t === 'add' ? d : r0 && r0.t === 'add' ? r0 : null; if (!s) return null; const k = d.t === 'add' ? ONE : k0, rt = s.a.filter(t => hasRootX(t)); if (rt.length !== 2) return null;
      const out = []; let L = ZERO; for (const t of rt) { const [c, r] = splitCoef(t); if (!r || r.t !== 'pow' || !isVal(S(MUL([r.e, N(2)])), 1)) return null; const p = polyCoeffs(r.b); if (!p || deg(p) !== 2) return null; const al = S(POW(p[2], HALF)); const be = S(MUL([p[1], HALF, POW(al, MONE)])), l = S(ADD([MUL([al, X]), be])); L = S(ADD([L, MUL([c, l])])); out.push(S(MUL([k, c, ADD([r, MUL([MONE, l])])]))); }
      const rest = S(expandAll(S(ADD(s.a.filter(t => !rt.includes(t)).concat([L]))))); return isVal(rest, 0) || (!hasX(rest) && Math.abs(nv(rest)) < 1e-12) ? out : null;
    }
    const az0 = a => isZ(a);
    const absH = n => { const s = splitSign(S(n)); return s.body; };
    const tidy1 = n => { const t = tidy(n); return size(t) <= size(n) ? t : S(n); };
    function finN(f, steps, tags, I3, n0, note, a, eps, isM, proved) {
      const C1 = isM ? CMM : CEP, nh = H(I3.Nn, C1), ans = n0 > 1 ? 'max' + par(n0 + '; ' + nh) : nh, NV = z => Math.max(n0 > 1 ? n0 : -Infinity, evalNode(I3.Nn, z)), nums = [], bad = [];
      steps.push({ cap: 'Ответ', h: ['N(' + I3.lim + ') = ' + ans].concat(note ? [hint(note)] : []), final: true });
      const D = k => isM ? ev(f, k) : Math.abs(ev(f, k) - nv(a)), list = eps ? [eps] : isM ? [100, 1000] : [0.1, 0.01], low = isM && nv({ t: 'num', p: 1n, q: 1n }) && ev(f, 5000) < 0;
      const okv = (k, z) => { const v = D(k); return isM ? (low ? v < -z : v > z) : v < z + 1e-15; };
      for (const z of (isM ? [3, 10, 100, 1e4] : [0.5, 0.1, 0.03, 1e-2, 1e-3]).concat(eps ? [eps] : [])) { const s = Math.max(1, Math.floor(NV(z)) + 1); if (s > 1e9) continue; for (let k = s; k < s + 500; k++) { const v = D(k); if (isFinite(v) && Math.abs(v) > 1e-9 && !okv(k, z)) { bad.push([z, k, v]); break; } } }
      if (bad.length) throw new Error('Проверка на числах не сошлась');
      const hl = []; list.forEach(z => { const v = NV(z), s = Math.max(1, Math.floor(v + 1e-9) + 1); if (!(v < 1e9) || !isFinite(D(s)) && hasFact(f)) return; nums.push({ z, N: v, n: s, d: D(s) }); hl.push(I3.lim + ' = ' + fmtN(z, 6) + ': N ≈ ' + fmtN(v, 2) + ' ⇒ начиная с ' + nI + ' = ' + s, isM ? '<i>a</i><sub>' + s + '</sub> ≈ ' + fmtN(D(s), 3) : '|<i>a</i><sub>' + s + '</sub> − <i>a</i>| ≈ ' + fmtN(D(s), 5) + LT + fmtN(z, 6) + ' ✓'); });
      if (hl.length) steps.push({ cap: 'Проверка на числах', h: hl });
      return { steps: clean(steps), ans, a: a ? R(a) : '', av: a ? nv(a) : null, Nf: NV, tags, nums, n0, isM, proved, f };
    }
    function seqM(f, A, B, VA, eps) {          // aₙ → ±∞: ищем N(M)
      const steps = [], tags = ['N(M)'], ls = limSteps(A), s = VA.s, g0 = s > 0 ? f : S(MUL([MONE, f])); steps.push({ cap: 'Находим предел', _v: false, h: [LM(CN) + hn(f)] }, ...ls.st, { cap: 'Предел бесконечен', _v: false, h: [hint('тогда вместо ε берут большое число M: ' + (s > 0 ? 'aₙ > M' : 'aₙ < −M') + ' при всех n > N(M)')] });
      let b; const E1 = B ? null : exact(S(POW(g0, MONE))); if (E1 && !E1.q && nv(E1.c) > 0) { b = null; const G = g0; steps.push({ cap: 'Требуем ' + (s > 0 ? an + GT + '<i>M</i>' : an + LT + '−<i>M</i>'), h: [hn(G) + GT + '<i>M</i>'] }); const I = solveIneq({ c: E1.c, L: E1.L, m: E1.m, ln: E1.ln }, true); steps[steps.length - 1].h.push(...I.h); return finN(f, steps, tags, I, 1, '', null, eps, true, true); }
      try { b = bnd2(B ? S(ADD([s > 0 ? A : MUL([MONE, A]), MUL([MONE, FN('abs', B)])])) : g0, false); } catch (e) { if (!e.no && !e.lim) throw e; throw new Error('Предел бесконечен, оценить не умею'); }
      const G = bForm(b); if (!(nv(b.q) > 1 + 1e-12) && !(rc(b.p, ZERO) > 0)) throw new Error('Предел бесконечен, оценить не умею'); let bb = b; if (nv(b.q) > 1 + 1e-12 && rc(b.p, ZERO) > 0) bb = B0(b.c, ZERO, b.q, b.n0, b.rows.concat([hn(G) + GE + hn(bForm(B0(b.c, ZERO, b.q)))])); if (nv(b.q) > 1 + 1e-12 && rc(b.p, ZERO) < 0) throw new Error('Предел бесконечен, оценить не умею');
      const G2 = bForm(bb); steps.push({ cap: 'Оцениваем снизу чем-то простым', h: uniq(bb.rows).concat(['⇒ ' + (s > 0 ? an : '−' + an) + GE + hn(G2) + suf(bb.n0)]) });
      const F2 = nv(bb.q) > 1 + 1e-12 ? { q: S(POW(bb.q, MONE)), c: POW(bb.c, MONE) } : { c: POW(bb.c, MONE), L: { a: ONE, b: ZERO }, m: bb.p }, I = solveIneq(F2, true); steps.push({ cap: 'Требуем, чтобы было больше M', h: [hn(G2) + GT + '<i>M</i>'].concat(I.h) });
      return finN(f, steps, tags, I, bb.n0, '', null, eps, true, true);
    }
    /* ---------- ряды (v36): задача на выбор, каждое утверждение со ссылкой на теорему ---------- */
    let NST = 1;                               // с какого номера начинается ряд
    const SUM = h => '<span class="sg">∑</span> ' + h, PS = p => isVal(S(p), 1) ? frac('1', nI) : hn(POW(X, S(MUL([MONE, p])))), aN = mod(an), nxt = nm => nm.replace(/n<\/sub>/, 'n+1</sub>');
    const TH = {
      nec: '<b>Необходимый признак.</b> Если ряд сходится, то его общий член стремится к 0. Значит, если предел не равен 0 или не существует, ряд расходится.',
      geo: '<b>Геометрический ряд</b> ∑ <i>c·qⁿ</i> (<i>c</i> ≠ 0) сходится тогда и только тогда, когда |<i>q</i>| &lt; 1.',
      ref: '<b>Обобщённый гармонический ряд</b> ∑ 1/<i>n<sup>p</sup></i> сходится при <i>p</i> &gt; 1 и расходится при <i>p</i> ≤ 1.',
      dal: '<b>Признак Даламбера.</b> Пусть члены положительны и отношение следующего члена к предыдущему стремится к <i>q</i>. При <i>q</i> &lt; 1 ряд сходится, при <i>q</i> &gt; 1 расходится, при <i>q</i> = 1 признак ответа не даёт.',
      kos: '<b>Радикальный признак Коши.</b> Пусть члены неотрицательны и корень <i>n</i>-й степени из них стремится к <i>q</i>. При <i>q</i> &lt; 1 ряд сходится, при <i>q</i> &gt; 1 расходится, при <i>q</i> = 1 признак ответа не даёт.',
      cmL: '<b>Предельный признак сравнения.</b> Пусть члены обоих рядов положительны и предел их отношения равен <i>K</i>. Если 0 &lt; <i>K</i> &lt; +∞, ряды сходятся или расходятся одновременно.',
      cm0: '<b>Предельный признак сравнения.</b> Пусть члены обоих рядов положительны и предел отношения равен 0. Если ряд в знаменателе сходится, то сходится и ряд в числителе.',
      cmI: '<b>Предельный признак сравнения.</b> Пусть члены обоих рядов положительны и отношение стремится к +∞. Если ряд в знаменателе расходится, то расходится и ряд в числителе.',
      cmp: '<b>Признак сравнения.</b> Пусть 0 ≤ <i>u<sub>n</sub></i> ≤ <i>v<sub>n</sub></i> с некоторого номера. Если сходится ∑ <i>v<sub>n</sub></i>, то сходится ∑ <i>u<sub>n</sub></i>. Если расходится ∑ <i>u<sub>n</sub></i>, то расходится ∑ <i>v<sub>n</sub></i>.',
      gus: '<b>Признак сгущения Коши.</b> Если <i>a<sub>n</sub></i> ≥ 0 и <i>a<sub>n</sub></i> не возрастает (с некоторого номера), то ряды ∑ <i>a<sub>n</sub></i> и ∑ 2<sup><i>k</i></sup><i>a</i><sub>2<sup><i>k</i></sup></sub> сходятся или расходятся одновременно.',
      lei: '<b>Признак Лейбница.</b> Если <i>b<sub>n</sub></i> ≥ 0, последовательность <i>b<sub>n</sub></i> убывает (с некоторого номера) и <i>b<sub>n</sub></i> → 0, то ряд ∑ (−1)<sup><i>n</i></sup><i>b<sub>n</sub></i> сходится.',
      abs: '<b>Теорема об абсолютной сходимости.</b> Если сходится ряд из модулей ∑ |<i>a<sub>n</sub></i>|, то сходится и сам ряд ∑ <i>a<sub>n</sub></i>. Такую сходимость называют абсолютной.',
      con: '<b>Определение.</b> Если ряд сходится, а ряд из модулей расходится, сходимость называют условной.',
      dir: '<b>Признак Дирихле.</b> Если частичные суммы ряда ∑ <i>c<sub>n</sub></i> ограничены, а <i>b<sub>n</sub></i> монотонно стремится к 0, то ряд ∑ <i>c<sub>n</sub>b<sub>n</sub></i> сходится.',
      lin: '<b>Свойство сходящихся рядов.</b> Сумма двух сходящихся рядов сходится. Сумма сходящегося и расходящегося рядов расходится.',
      sgn: '<b>Свойство предела.</b> Если предел отношения положителен, то с некоторого номера и само отношение положительно.',
      fin: '<b>Свойство рядов.</b> Конечное число первых членов на сходимость не влияет.',
      def: '<b>Определение суммы.</b> Ряд сходится, если его частичные суммы <i>S<sub>N</sub></i> имеют конечный предел. Этот предел и называют суммой ряда.',
      rle: '<b>Остаток ряда Лейбница.</b> |<i>S</i> − <i>S<sub>N</sub></i>| ≤ <i>b<sub>N+1</sub></i>: ошибка не больше первого отброшенного члена.'
    };
    const th = k => '<span class="th">' + TH[k] + '</span>';
    const shift1 = n => { n = S(n); if (!hasX(n)) return n; if (n.t === 'var') return S(ADD([X, ONE])); if (n.t === 'fn') { const u = shift1(n.u); return S(FN(n.f, polyCoeffs(u) || linear(u) ? S(expandAll(u)) : u)); } if (n.t === 'pow') { const b = shift1(n.b); return S(POW(polyCoeffs(b) && deg(polyCoeffs(b)) === 1 ? S(expandAll(b)) : b, hasX(n.e) ? S(expandAll(shift1(n.e))) : n.e)); } if (polyCoeffs(n)) { const r = S(subs(n, ADD([X, ONE]))); if (deg(polyCoeffs(n)) > 3) return r; try { return S(expandAll(r)); } catch (e) { return r; } } return S({ t: n.t, a: n.a.map(shift1) }); };
    const hasFact = n => has(n, q => q.t === 'fn' && q.f === 'fact'), absC = c => nv(c) < 0 ? S(MUL([MONE, c])) : S(c);
    const isExpF = f => (f.t === 'pow' && hasX(f.e) && !hasX(f.b)) || (f.t === 'fn' && f.f === 'exp') || (f.t === 'pow' && !hasX(f.e) && f.b.t === 'pow' && hasX(f.b.e) && !hasX(f.b.b));
    const isUV = f => { const q = f.t === 'pow' && !hasX(f.e) ? f.b : f; return q.t === 'pow' && hasX(q.e) && hasX(q.b); };
    /* ---- положительность: { m, rows } — при n ≥ m, или null ---- */
    function posP(f, d) {
      f = S(f); d = d || 0; if (d > 8) return null; const ok = (m, r) => ({ m: Math.max(1, m), rows: r || [] });
      if (!hasX(f)) return nv(f) > 0 ? ok(1) : null; if (f.t === 'var') return ok(1);
      const pc = polyCoeffs(f); if (pc) { if (nval(pc[deg(pc)]) < 0) return null; if (pc.every(c => c.p >= 0n)) return ok(1); let m = lastNeg(f); if (Math.abs(ev(f, m)) < 1e-12) m++; return ok(m, [hn(f) + GT + '0' + suf(m)]); }
      const all = l => l.every(Boolean) ? ok(Math.max(...l.map(z => z.m)), uniq(l.flatMap(z => z.rows))) : null;
      if (f.t === 'mul') { const neg = f.a.filter(q => !hasX(q) && nv(q) < 0).length; const l = f.a.map(q => !hasX(q) ? ok(1) : posP(q, d + 1)); if (!neg) return all(l); const g0 = S(MUL([MONE, f])); return null; }
      if (f.t === 'pow') { if (!hasX(f.b)) return nv(f.b) > 0 ? ok(1) : null; if (!hasX(f.e) && isInt(S(f.e)) && S(f.e).p % 2n === 0n) { const p = posP(f.b, d + 1) || posP(S(MUL([MONE, f.b])), d + 1); return p || null; } return posP(f.b, d + 1); }
      if (f.t === 'fn') {
        if (f.f === 'exp' || f.f === 'cosh' || f.f === 'fact') return ok(1); if (f.f === 'cos') { const p = posP(f.u, d + 1), m = p && small1(f.u); return m ? ok(Math.max(m, p.m), ['0' + LT + hn(f.u) + LE + '1' + suf(Math.max(m, p.m)) + ' ⇒ ' + hn(f) + GT + '0']) : null; }
        if (f.f === 'ln' && f.u.t === 'fn' && f.u.f === 'fact' && polyCoeffs(f.u.u)) { let m = 1; while (m < 50 && !(ev(f.u.u, m) >= 2)) m++; if (posP(f.u.u) && m < 50) return ok(m, [hn(f.u) + GT + '1' + suf(m) + ' ⇒ ' + hn(f) + GT + '0']); return null; }
        if (f.f === 'ln') { const w = less1(f.u, ONE), p = posP(w, d + 1); return p ? ok(p.m, (f.u.t === 'var' || f.u.t === 'fn' ? [] : p.rows).concat([hn(f.u) + GT + '1' + suf(p.m) + ' ⇒ ' + hn(f) + GT + '0'])) : null; }
        if (['sin', 'tan', 'arcsin', 'arctan', 'sinh', 'tanh'].includes(f.f)) { const p = posP(f.u, d + 1); if (!p) return null; if (['arctan', 'sinh', 'tanh'].includes(f.f)) return ok(p.m, p.rows.concat([hn(f.u) + GT + '0 ⇒ ' + hn(f) + GT + '0'])); const m = small1(f.u); return m ? ok(Math.max(m, p.m), p.rows.concat(['0' + LT + hn(f.u) + LE + '1' + suf(Math.max(m, p.m)) + ' ⇒ ' + hn(f) + GT + '0'])) : null; }
        return null;
      }
      if (f.t === 'add') {
        if (f.a.length === 2) { const c = f.a.find(isNum), z = f.a.find(q => q !== c), [k, r] = z ? splitCoef(z) : [ONE, null]; if (c && c.p < 0n && r && r.t === 'fn' && r.f === 'ln' && r.u.t === 'var' && nv(k) > 0) { const m = Math.floor(Math.exp(-nv(c) / nv(k)) + 1e-9) + 1; return m < 1e6 ? ok(m, [hn(f) + GT + '0' + suf(m)]) : null; } }
        const l = f.a.map(q => posP(q, d + 1)); if (l.every(Boolean)) return all(l); const iv = ival(f); if (iv && nv(iv.lo) > 0) return ok(1, iv.rows.concat([hn(f) + GE + R(iv.lo) + GT + '0']));
        if (f.a.length === 2 || f.a.length === 3) {
          const t = f.a.map(splitCoef), g1 = (fn, k) => f.a.find(q => { const [c, r] = splitCoef(q); return r && r.t === 'fn' && r.f === fn && isVal(c, k); }), rest = q => S(ADD(f.a.filter(z => z !== q)));
          let q = g1('cos', -1); if (q && eqN(rest(q), ONE)) { const u = splitCoef(q)[1].u, p = posP(u, d + 1), m = p && small1(u); if (m) return ok(Math.max(p.m, m), ['0' + LT + hn(u) + LE + '1' + suf(Math.max(p.m, m)) + ' ⇒ cos ' + par(hn(u)) + LT + '1 ⇒ ' + hn(f) + GT + '0']); }
          q = g1('sin', -1) || g1('arctan', -1); if (q) { const u = splitCoef(q)[1].u; if (eqN(rest(q), u) && posP(u, d + 1)) return ok(posP(u).m, ['при <i>u</i> &gt; 0: ' + (g1('sin', -1) ? 'sin' : 'arctg') + ' <i>u</i> &lt; <i>u</i>, здесь <i>u</i> = ' + hn(u)]); }
          q = g1('tan', 1); if (q) { const u = splitCoef(q)[1].u; if (eqN(rest(q), S(MUL([MONE, u]))) && posP(u, d + 1) && small1(u)) return ok(small1(u), ['при 0 &lt; <i>u</i> &lt; π/2: tg <i>u</i> &gt; <i>u</i>, здесь <i>u</i> = ' + hn(u)]); }
          q = g1('ln', -1); if (q) { const u = less1(splitCoef(q)[1].u, ONE); if (eqN(rest(q), u) && posP(u, d + 1)) return ok(posP(u).m, ['при <i>u</i> &gt; 0: ln(1 + <i>u</i>) &lt; <i>u</i>, здесь <i>u</i> = ' + hn(u)]); }
          if (f.a.length === 2 && f.a.some(z => isVal(z, -1))) { const E = f.a.find(z => !isVal(z, -1)); if (E.t === 'fn' && E.f === 'exp' && posP(E.u, d + 1)) return ok(posP(E.u).m, [hn(E.u) + GT + '0 ⇒ ' + hn(E) + GT + '1']); if (E.t === 'pow' && !hasX(E.b) && nv(E.b) > 1 && posP(E.e, d + 1)) return ok(1, [hn(E.e) + GT + '0 ⇒ ' + hn(E) + GT + '1']); if (E.t === 'pow' && !hasX(E.e) && nv(E.e) > 0) { const p = posP(less1(E.b, ONE), d + 1); if (p) return ok(p.m, p.rows.concat([hn(E.b) + GT + '1 ⇒ ' + hn(E) + GT + '1'])); } }
        }
        const cj = conjN(f); if (cj) { const p = posP(cj.n, d + 1); if (p) return ok(p.m, p.rows.concat([hn(f) + ' = ' + hn(cj.n) + GT + '0'])); }
        // aⁿ − bⁿ
        if (f.a.length === 2) { const [c1, r1] = splitCoef(f.a[0]), [c2, r2] = splitCoef(f.a[1]); const q = f.a.map(t => exact(S(POW(t, MONE)))); if (q[0] && q[1] && q[0].q && q[1].q) { const i = nv(q[0].q) < nv(q[1].q) ? 0 : 1; if (nv(q[i].c) > 0) { let m = 1; while (m < 200 && !(ev(f, m) > 0)) m++; if (m < 200) return ok(m, [hn(f) + GT + '0' + suf(m) + ' ' + hint('отношение слагаемых меняется монотонно')]); } } }
      }
      return null;
    }
    function small1(u) { try { const b = bnd2(u, true); if (nv(b.q) > 1 + 1e-12 || rc(b.p, ZERO) > 0) return 0; for (let m = b.n0; m < 400; m++) if (nv(b.c) * Math.pow(m, nval(b.p)) * Math.pow(nv(b.q), m) <= 1 + 1e-12) return m; } catch (e) { if (!e.no) throw e; } return 0; }
    // точные границы для sin, cos: 2 + sin n ∈ [1; 3]
    function ival(f) {
      f = S(f); if (!hasX(f)) return { lo: f, hi: f, rows: [] }; const cmpv = (a, b) => nv(a) - nv(b);
      if (sgAlt(f)) return { lo: MONE, hi: ONE, rows: ['−1' + LE + hn(f) + LE + '1'] };
      if (f.t === 'fn' && (f.f === 'sin' || f.f === 'cos')) return { lo: MONE, hi: ONE, rows: ['−1' + LE + hn(f) + LE + '1'] };
      if (f.t === 'fn' && f.f === 'arctan') return { lo: S(MUL([N(-1, 2), CPI])), hi: S(MUL([HALF, CPI])), rows: [mod(hn(f)) + LT + 'π/2'] };
      if (f.t === 'fn' && f.f === 'abs') { const i = ival(f.u); if (!i) return null; const m = cmpv(absC(i.lo), absC(i.hi)) > 0 ? absC(i.lo) : absC(i.hi); return { lo: nv(i.lo) > 0 ? i.lo : ZERO, hi: m, rows: i.rows }; }
      if (f.t === 'add') { const l = f.a.map(ival); if (l.some(z => !z)) return null; const r = { lo: S(ADD(l.map(z => z.lo))), hi: S(ADD(l.map(z => z.hi))), rows: uniq(l.flatMap(z => z.rows)) }; r.rows.push(R(r.lo) + LE + hn(f) + LE + R(r.hi)); return r; }
      if (f.t === 'mul') { const c = S(MUL(f.a.filter(q => !hasX(q)).concat([ONE]))), l = f.a.filter(hasX).map(ival); if (l.some(z => !z)) return null; let r = l[0]; for (const z of l.slice(1)) { const v = [[r.lo, z.lo], [r.lo, z.hi], [r.hi, z.lo], [r.hi, z.hi]].map(p => S(MUL(p))).sort(cmpv); r = { lo: v[0], hi: v[3], rows: r.rows.concat(z.rows) }; } const v = [S(MUL([c, r.lo])), S(MUL([c, r.hi]))].sort(cmpv); return { lo: v[0], hi: v[1], rows: r.rows }; }
      if (f.t === 'pow' && isNum(S(f.e)) && !(isInt(S(f.e)) && S(f.e).p > 0n)) { const i = ival(f.b), e = S(f.e); if (!i || nv(i.lo) <= 1e-12) return null; const v = [S(POW(i.lo, e)), S(POW(i.hi, e))].sort(cmpv); return { lo: v[0], hi: v[1], rows: i.rows.concat([R(v[0]) + LE + hn(f) + LE + R(v[1])]) }; }
      if (f.t === 'pow' && isInt(S(f.e)) && S(f.e).p > 0n) { const i = ival(f.b); if (!i) return null; const e = S(f.e), v = [S(POW(i.lo, e)), S(POW(i.hi, e))].sort(cmpv); if (e.p % 2n === 0n) return { lo: nv(i.lo) > 0 || nv(i.hi) < 0 ? v[0] : ZERO, hi: v[1], rows: ['0' + LE + hn(f) + LE + R(v[1])] }; return { lo: v[0], hi: v[1], rows: i.rows }; }
      return null;
    }
    /* ---- монотонность (доказательство): { d: ±1, m, why } ---- */
    function monoP(f, d) {
      f = S(f); d = d || 0; if (d > 8) return null; if (!hasX(f)) return { d: 0, m: 1, why: [] }; if (f.t === 'var') return { d: 1, m: 1, why: [] }; const H1 = hn(f);
      const pc = polyCoeffs(f); if (pc) { if (pc.slice(1).every(c => c.p >= 0n)) return { d: 1, m: 1, why: [] }; if (pc.slice(1).every(c => c.p <= 0n)) return { d: -1, m: 1, why: [] }; const dp = S(diff(f)), s = nval(pc[deg(pc)]) > 0 ? 1 : -1, m = lastRt(dp); return { d: s, m, why: [H1 + (s > 0 ? ' возрастает' : ' убывает') + suf(m) + ': ' + par(hx(f)) + '′ = ' + hx(dp) + (s > 0 ? GE : LE) + '0'] }; }
      const join = (l, dd) => ({ d: dd, m: Math.max(...l.map(z => z.m)), why: uniq(l.flatMap(z => z.why)) });
      if (isUV(f)) {
        const [q, e] = f.t === 'pow' && !hasX(f.e) ? [f.b, f.e] : [f, ONE], k = S(MUL([q.e, POW(X, MONE)])), one = b => eqN(S(expandAll(S(MUL([less1(S(expandAll(b)), ONE), X])))), ONE); if (hasX(k) || !isNum(S(k)) || !isNum(S(e))) return null;
        const up = one(q.b), dn = !up && one(S(POW(q.b, MONE))); if (!up && !dn) return null; const pw = S(MUL([k, e, up ? ONE : MONE])), W0 = '(1 + 1/<i>n</i>)<sup><i>n</i></sup>', why = W0 + ' возрастает (доказывают, когда вводят число <i>e</i>)';
        return { d: Math.sign(nv(pw)), m: 1, why: (isVal(pw, 1) && up ? [] : [H1 + ' = ' + (isVal(pw, 1) ? '' : isVal(pw, -1) ? '1 / ' : '') + (isVal(absC(pw), 1) ? W0 : '(' + W0 + ')<sup>' + R(pw) + '</sup>')]).concat([why]) };
      }
      if (f.t === 'pow' && !hasX(f.e)) { const e = S(f.e), g0 = monoP(f.b, d + 1), p = posP(f.b); if (!g0 || !p || !isFinite(nv(e))) return null; return { d: g0.d * Math.sign(nv(e)), m: Math.max(g0.m, p.m), why: g0.why.concat(p.rows) }; }
      if (f.t === 'pow' && !hasX(f.b)) { const u = monoP(f.e, d + 1); return u ? { d: u.d * Math.sign(nv(f.b) - 1), m: u.m, why: u.why } : null; }
      if (f.t === 'fn') { const u = monoP(f.u, d + 1); if (!u) return null; if (['exp', 'ln', 'arctan', 'sinh', 'tanh'].includes(f.f)) return { d: u.d, m: u.m, why: u.why }; if (f.f === 'fact') return u; if (f.f === 'cos') { const p = posP(f.u), m = p && small1(f.u); if (!m) return null; return { d: -u.d, m: Math.max(u.m, m, p.m), why: u.why.concat(['cos <i>u</i> убывает при 0 ≤ <i>u</i> ≤ 1, а <i>u</i> = ' + hn(f.u) + (u.d < 0 ? ' убывает' : ' возрастает')]) }; } if (['sin', 'tan', 'arcsin'].includes(f.f)) { const p = posP(f.u), m = p && small1(f.u); if (!m) return null; return { d: u.d, m: Math.max(u.m, m, p.m), why: u.why.concat([NAMES[f.f] + ' <i>u</i> возрастает при 0 ≤ <i>u</i> ≤ 1, а <i>u</i> = ' + hn(f.u) + (u.d < 0 ? ' убывает' : ' возрастает')]) }; } return null; }
      if (f.t === 'add') {
        const l = f.a.map(q => monoP(q, d + 1)); if (l.every(Boolean)) { const s = uniq(l.map(z => z.d).filter(z => z)); if (s.length === 1) return join(l, s[0]); }
        const c = f.a.find(q => { const [k, r] = splitCoef(q); return r && r.t === 'fn' && r.f === 'cos' && isVal(k, -1); }); if (c && f.a.length === 2) { const u0 = splitCoef(c)[1].u, u = monoP(u0, d + 1), m = u && posP(u0) && small1(u0); if (m) return { d: u.d, m: Math.max(m, u.m), why: ['1 − cos <i>u</i> возрастает при 0 ≤ <i>u</i> ≤ 1, а <i>u</i> = ' + hn(u0) + (u.d < 0 ? ' убывает' : ' возрастает')] }; }
        const cj = conjN(f); if (cj) { const q = monoP(cj.n, d + 1); if (q) return { d: q.d, m: q.m, why: [H1 + ' = ' + hn(cj.n)].concat(q.why) }; } return null;
      }
      if (f.t === 'mul') { const c = S(MUL(f.a.filter(q => !hasX(q)).concat([ONE]))), fs = f.a.filter(hasX), l = fs.map(q => monoP(q, d + 1)), p = fs.map(q => posP(q)); if (l.some(z => !z) || p.some(z => !z)) return null; const s = uniq(l.map(z => z.d).filter(z => z)); if (s.length !== 1) return null; const r = join(l, s[0] * Math.sign(nv(c))); r.m = Math.max(r.m, ...p.map(z => z.m)); r.why = r.why.concat(p.flatMap(z => z.rows)); return r; }
      return null;
    }
    const hx = n => H(S(n), { v: 'x', a: INF, d: 0 });
    // знак множителя при x > x0
    function signFrom(g0) {
      g0 = S(g0); if (!hasX(g0)) return { s: Math.sign(nv(g0)), x: 0, h: '' }; const p = posP(g0); if (p && !p.rows.length) return { s: 1, x: p.m, h: '' };
      const polyS = (q, back) => { const c = polyCoeffs(q); if (!c || deg(c) < 1) return null; const s = nval(c[deg(c)]) > 0 ? 1 : -1; let r = -Infinity, rn = null; polyRoots(c).forEach(z => { if (z.v > r) { r = z.v; rn = z; } }); return { s, r, rn, back }; };
      let q = polyS(g0); const say = (s, xh, x) => ({ s, x, h: hx(g0) + (s > 0 ? GT : LT) + '0' + (xh ? ' при <i>x</i> &gt; ' + xh : '') }); const nh = z => z && z.node && simpleNode(z.node) ? R(z.node) : null;
      if (q) return q.r < 1 - 1e-9 ? say(q.s, '', 1) : say(q.s, nh(q.rn) || String(Math.ceil(q.r - 1e-9)), q.r);
      const lnx = FN('ln', X), at = atoms(g0, []); if (at.length === 1 && eqN(at[0], lnx)) { const w = S(replaceKey(g0, key(S(lnx)), ZC)); if (!hasX(w)) { q = polyS(S(replaceKey(w, 'Z', X))); if (q) return q.r === -Infinity ? say(q.s, '', 1) : say(q.s, nh(q.rn) ? hx(FN('exp', q.rn.node)) : String(Math.ceil(Math.exp(q.r) - 1e-9)), Math.exp(q.r)); } }
      if (at.every(z => z.t === 'pow' && z.b.t === 'var' && isNum(S(z.e)) && S(z.e).q === 2n)) { const w = S(expandAll(rootMono(S(subs(g0, POW(X, N(2))))))); q = polyS(w); if (q) return q.r < 1 - 1e-9 ? say(q.s, '', 1) : say(q.s, nh(q.rn) ? R(nice(S(POW(q.rn.node, N(2))))) : String(Math.ceil(q.r * q.r - 1e-9)), q.r * q.r); }
      if (p) return { s: 1, x: p.m, h: '' }; const p2 = posP(S(MUL([MONE, g0]))); if (p2) return { s: -1, x: p2.m, h: '' };
      // сумма слагаемых одного знака
      if (g0.t === 'add') { const l = g0.a.map(signFrom); if (l.every(z => z && z.s === l[0].s)) return { s: l[0].s, x: Math.max(...l.map(z => z.x)), h: l.map(z => z.h).filter(Boolean).join('; ') }; }
      return null;
    }
    // (3ⁿ + 2ⁿ)·3⁻ⁿ → 1 + (2/3)ⁿ
    function distE(n) { const fs = factorsOf(S(n)), ex = fs.filter(isExpF), ad = fs.filter(z => z.t === 'add' && z.a.some(t => factorsOf(t).some(isExpF))); if (!ex.length || ad.length !== 1) return null; return S(MUL(fs.filter(z => !ex.includes(z) && z !== ad[0]).concat([S(ADD(ad[0].a.map(t => joinExp(pwS(S(MUL([t].concat(ex))))))))]))); }
    function decP(q, nm, n0) {                 // доказываем, что q убывает; → { m, rows } или null
      const cj0 = conjN(q), dE = cj0 ? null : distE(q), cjq = cj0 || (dE ? { n: dE } : null), q1 = cjq ? cjq.n : q, a = monoP(q1); if (a && a.d < 0) {
        const fs = factorsOf(S(q1)).filter(hasX), den = fs.every(z => { const [, e] = baseExp(z); return isNum(e) && e.p < 0n; }), D = S(MUL(fs.map(z => POW(z, MONE)))); const rows = cjq ? [nm + ' = ' + hn(q1)] : []; rows.push(...a.why);
        rows.push(den && !(fs.length === 1 && fs[0].t === 'fn') ? 'знаменатель ' + hn(D) + ' положителен и возрастает' + suf(Math.max(a.m, 1)) + ' ⇒ ' + nm + ' убывает' : nm + ' убывает' + suf(a.m) + (fs.length > 1 ? ' (произведение положительных убывающих)' : '')); return { m: a.m, rows: uniq(rows) };
      }
      // производная
      try {
        const d1 = S(diff(q1)); let tg = null; { const z = niceFrac(d1, true); if (size(z.node) < size(d1) * 1.6 + 6) tg = z; } if (tg) {
          const all = (tg.nf || []).concat((tg.df || []).map(z => S(POW(z, MONE)))).map(S), l = all.map(z => { const [bb, e] = baseExp(z); if (isInt(e) && e.p % 2n === 0n && bb.t !== 'var') { const s0 = signFrom(bb); return s0 ? { s: 1, x: s0.x, h: '' } : null; } if (!isInt(e)) { const p = posP(bb); return p ? { s: 1, x: p.m, h: '' } : null; } return signFrom(bb); });
          if (l.length && l.every(Boolean)) { const s = l.reduce((x, z) => x * z.s, 1), x0 = Math.max(1, ...l.map(z => z.x)); if (s < 0) { const m = Math.max(1, Math.ceil(x0 - 1e-9)); return { m, rows: ['рассмотрим <i>b</i>(<i>x</i>) = ' + hx(q1) + ', <i>x</i>' + GE + '1', '<i>b</i>′(<i>x</i>) = ' + tg.h].concat(uniq(l.map(z => z.h).filter(Boolean)), ['⇒ <i>b</i>′(<i>x</i>)' + LT + '0 при <i>x</i>' + GT + (Math.abs(x0 - Math.round(x0)) < 1e-9 ? Math.round(x0) : fmtN(x0, 2)) + ' ⇒ ' + nm + ' убывает' + suf(m)]) }; } }
        }
      } catch (e) { if (!e.no && !e.lim && DBG.on) console.log(e.stack); }
      // степени многочленов: знак (ln b)′ = Σ eᵢ·fᵢ′/fᵢ
      try { const fs = factorsOf(S(q1)).filter(hasX).map(baseExp), P = fs.map(([z]) => posP(z)); if (fs.every(([z, e]) => polyCoeffs(z) && isNum(S(e))) && P.every(Boolean)) { const G = S(expandAll(S(ADD(fs.map(([z, e], i) => MUL([e, diff(z)].concat(fs.filter((_, j) => j !== i).map(w => w[0]))))))));
        const lc = polyCoeffs(G), K = N(fs.reduce((m, [, e]) => { const d = S(e).q; let a = m, b = d; while (b) [a, b] = [b, a % b]; return m / a * d; }, 1n)), G1 = S(expandAll(S(MUL([K, G])))), D = S(MUL([K].concat(fs.map(w => w[0])))); if (lc && nval(lc[deg(lc)]) < 0) { const m = Math.max(lastRt(G), ...P.map(z => z.m)), neg = S(expandAll(S(MUL([MONE, G1])))); return { m, rows: ['рассмотрим <i>b</i>(<i>x</i>) = ' + hx(q1) + GT + '0; знак <i>b</i>′ такой же, как у (ln <i>b</i>)′ = <i>b</i>′/<i>b</i>', '(ln <i>b</i>)′ = ' + signed(fs.map(([z, e]) => { const t = splitSign(S(MUL([e, diff(z), POW(z, MONE)]))); return { neg: t.neg, h: hx(t.body) }; })), '= −' + frac(hx(neg), hx(D)), '⇒ <i>b</i>′(<i>x</i>)' + LT + '0 при <i>x</i>' + GT + m + ' ⇒ ' + nm + ' убывает' + suf(m)] }; } } } catch (e) { if (!e.no && !e.lim && DBG.on) console.log(e.stack); }
      // отношение соседних (только для целых n)
      if (n0 !== 'fun') try { const r = ratioN(q1).r; { const mr = hasX(r) && monoP(r), vr = mr && mr.d > 0 && val(r, CN); if (vr && vr.k === 'num' && nv(vr.c) <= 1 + 1e-12) return { m: mr.m, rows: [frac(nxt(nm), nm) + ' = ' + hn(r)].concat(mr.why, ['это отношение возрастает и стремится к ' + valH(vr) + ' ⇒ оно меньше ' + valH(vr) + (isVal(S(vr.c), 1) ? '' : LT + '1'), '⇒ ' + nm + ' убывает' + suf(mr.m)]) }; } const tg = together(S(ADD([ONE, MUL([MONE, r])]))), P = S(expandAll(S(MUL(tg.nf.concat([ONE]))))), Q = S(MUL(tg.df.concat([ONE]))); if (polyCoeffs(P)) { const p = posP(P), z = posP(Q); if (p && z) { const m = Math.max(p.m, z.m); return { m, rows: [frac(nxt(nm), nm) + ' = ' + hn(r), '1 − ' + frac(nxt(nm), nm) + ' = ' + hn(S(MUL([P, POW(Q, MONE)]))) + GT + '0' + suf(m), '⇒ ' + nm + ' убывает' + suf(m)] }; } } } catch (e) { if (!e.no && !e.lim && DBG.on) console.log(e.message); }
      return null;
    }
    function ratioN(b) {                       // bₙ₊₁/bₙ с сокращением
      const fl = [], r = factorsOf(S(b)).map(f => {
        if (!hasX(f)) return ONE; let e = ONE, g0 = f; if (f.t === 'pow' && !hasX(f.e)) { g0 = f.b; e = S(f.e); }
        let q; if (g0.t === 'fn' && g0.f === 'fact') { const l = linear(S(expandAll(g0.u))); if (!l || !isInt(l.a) || l.a.p <= 0n || l.a.p > 6n) throw NO('fact'); const ms = []; for (let j = 1n; j <= l.a.p; j++) ms.push(S(expandAll(ADD([g0.u, N(j)])))); q = S(MUL(ms)); const h = hn(shift1(g0)) + ' = ' + hn(g0) + ms.map(m => m.t === 'add' ? DOT + par(hn(m)) : DOT + hn(m)).join(''); if (!fl.includes(h)) fl.push(h); }
        else if (g0.t === 'fn' && g0.f === 'exp') q = S(FN('exp', S(expandAll(ADD([shift1(g0.u), MUL([MONE, g0.u])])))));
        else if (g0.t === 'pow' && hasX(g0.e)) { const de = S(expandAll(ADD([shift1(g0.e), MUL([MONE, g0.e])]))), u1 = shift1(g0.b); q = hasX(g0.b) ? S(MUL([POW(u1, de), POW(S(MUL([u1, POW(g0.b, MONE)])), g0.e)])) : S(POW(g0.b, de)); }
        else q = S(MUL([shift1(g0), POW(g0, MONE)])); return S(POW(q, e)); });
      let q = S(MUL(r.concat([ONE]))); try { const pf = [], ot = []; factorsOf(q).forEach(f => { const [bb, e] = baseExp(f); if (polyCoeffs(bb) && hasX(bb) && isInt(e)) factorPoly(bb).forEach(z => pf.push(S(POW(z, e)))); else ot.push(f); }); const z = S(MUL(pf.concat(ot, [ONE]))); if (size(z) <= size(q) + 2) q = z; } catch (e) {} return { r: q, fl };
    }
    /* ---- признаки: каждый возвращает { ok, conv, short, steps, tag } ---- */
    const NA = why => ({ na: true, short: 'не подходит', steps: [{ cap: 'Почему не подходит', h: [why] }] });
    const lowM = (b, m) => { while (m > NST && ev(b, m - 1) > 0) m--; return m; };
    const posStep = (b, nm) => { const p = posP(b); if (p && p.m > NST) { const m2 = lowM(b, p.m); if (m2 <= NST && !p.rows.length) p.m = m2; } if (p) return { cap: 'Проверяем условие: ' + nm + ' > 0', h: p.rows.concat([nm + ' = ' + hn(b) + GT + '0' + (p.m > NST ? suf(p.m) : ' при всех ' + nI)]).concat(p.m > NST ? [th('fin')] : []) }; return null; };
    const byLim = nm => ({ cap: 'Условие ' + nm + ' > 0', h: [th('sgn'), nm + GT + '0 с некоторого номера, так как предел отношения положителен, а ряд для сравнения положительный'] });
    const T = {};
    T.nec = (b, nm) => {
      const V = val(b, CN), h = [th('nec')]; if (!V) return NA('предел общего члена найти не удалось'); if (hasFact(b)) { const z = facLim(b, nm); if (!z) return NA('предел общего члена обосновать не удалось'); return z.zero ? { ok: true, zero: true, short: 'предел 0', V, steps: [{ cap: 'Необходимый признак', h }, ...z.st, { cap: 'Вывод', h: ['lim ' + nm + ' = 0: необходимое условие выполнено', 'сходимость отсюда ещё не следует, нужен достаточный признак'] }] } : { ok: true, conv: false, short: 'расходится', V, tag: 'необходимый признак', steps: [{ cap: 'Необходимый признак', h: h }, ...z.st, { cap: 'Вывод', h: [nm + ' не стремится к 0 ⇒ по необходимому признаку ряд расходится'] }] }; }
      if ((V.k === 'dne' || V.k === 'inf') && has(b, q => isTr(q) && hasX(q.u))) { const iv = ival(b), fs = factorsOf(S(b)), tr = fs.filter(q => ival(q) && has(q, isTr)), g1 = S(MUL(fs.filter(q => !tr.includes(q)).concat([ONE]))), w = tr.length ? ival(S(MUL(tr))) : null, vg = hasX(g1) ? val(g1, CN) : { k: 'num', c: g1 }; if (w && nv(w.lo) > 1e-12 && vg && !isC0(vg) && vg.k !== 'dne') return { ok: true, conv: false, short: 'расходится', V, tag: 'необходимый признак', steps: [{ cap: 'Необходимый признак', h: h.concat(w.rows, hasX(g1) ? [hn(g1) + ' → ' + valH(vg)] : [], ['⇒ ' + nm + ' не меньше положительного числа и не стремится к 0', '⇒ по необходимому признаку ряд расходится']) }] }; void iv; const abs0 = has(b, q => q.t === 'fn' && q.f === 'abs'), b0 = abs0 ? (function go(q) { q = S(q); if (q.t === 'fn' && q.f === 'abs') return q.u; if (q.t === 'mul') return S(MUL(q.a.map(go))); return q; })(b) : b, z = noLim2(b0); if (z && abs0) z.unshift({ cap: 'Модуль', h: ['|<i>t</i>| → 0 только тогда, когда <i>t</i> → 0, поэтому проверяем выражение без модуля'] }); if (z) return { ok: true, conv: false, short: 'расходится', V, tag: 'необходимый признак', steps: [{ cap: 'Необходимый признак', h: h.concat([nm + ' = ' + hn(b)]) }].concat(z, [{ cap: 'Вывод', h: ['предела нет ⇒ ' + nm + ' не стремится к 0 ⇒ ряд расходится'] }]) }; return NA('предел общего члена найти не удалось'); }
      const l = limSteps(b); const st = [{ cap: 'Необходимый признак', _v: false, h: h.concat([LM(CN) + (S(b).t === 'add' ? par(hn(b)) : hn(b)) + ' — ?']) }, ...l.st];
      if (isC0(V)) return { ok: true, zero: true, short: 'предел 0, условие выполнено', V, steps: st.concat([{ cap: 'Вывод', h: ['lim ' + nm + ' = 0: необходимое условие выполнено', 'сходимость отсюда ещё не следует (пример: ∑ 1/<i>n</i>), нужен достаточный признак'] }]) };
      return { ok: true, conv: false, short: 'расходится', V, tag: 'необходимый признак', steps: st.concat([{ cap: 'Вывод', h: [(V.k === 'dne' ? 'lim ' + nm + ' не существует' : 'lim ' + nm + ' = ' + valH(V) + ' ≠ 0') + ' ⇒ по необходимому признаку ряд расходится'] }]) };
    };
    /* факториалы: предел и сходимость через отношение соседних членов */
    const facMin = (n, l) => { if (n.t === 'fn' && n.f === 'fact') { const z = linear(S(expandAll(n.u))); if (!z || !isInt(z.a) || !isInt(z.b)) throw NO('fact'); l.push(z); return l; } if (n.a) n.a.forEach(z => facMin(z, l)); if (n.b) { facMin(n.b, l); facMin(n.e, l); } if (n.u) facMin(n.u, l); return l; };
    // 1/n! − 1/(n + 1)! → n/(n + 1)!
    function facSum(b) {
      if (S(b).t !== 'add') return null; let l; try { l = facMin(b, []); } catch (e) { if (!e.no) throw e; return null; } if (!l.length || l.some(z => !eqN(z.a, l[0].a))) return null; const mx = l.reduce((m, z) => nval(z.b) > nval(m) ? z.b : m, l[0].b), top = S(ADD([MUL([l[0].a, X]), mx]));
      const go = n => { n = S(n); if (n.t === 'fn' && n.f === 'fact') { const z = linear(S(expandAll(n.u))), d = Number(nadd(mx, nneg(z.b)).p), m = []; for (let k = 0; k < d; k++) m.push(POW(S(expandAll(ADD([top, N(-k)]))), MONE)); return S(MUL([FN('fact', top)].concat(m))); } if (n.a) return S({ t: n.t, a: n.a.map(go) }); if (n.t === 'pow') return S(POW(go(n.b), go(n.e))); return n; };
      const F = S(FN('fact', top)), T = S(go(b)); if (T.t !== 'add') return T; const ps = T.a.map(t => factorsOf(t)), ex = ps.map(f => f.filter(z => eqN(baseExp(z)[0], F)).map(z => baseExp(z)[1])); if (ex.some(e => e.length !== 1 || !eqN(e[0], ex[0][0]))) return null;
      const rest = S(ADD(ps.map(f => MUL(f.filter(z => !eqN(baseExp(z)[0], F)).concat([ONE]))))); let w = rest; try { w = niceFrac(rest, true).node; } catch (e) {} return S(MUL([w, POW(F, ex[0][0])]));
    }
    // отношение соседних и n(1 − отношение)
    function rateF(b, nm) {
      let rr; try { rr = ratioN(b); } catch (e) { if (!e.no) throw e; return null; } if (hasFact(rr.r)) return null; const q = rr.r, Q = frac(nxt(nm), nm), l = hasX(q) ? limSteps(q) : { V: { k: 'num', c: S(q) }, st: [] }; if (!l.V || !['num', 'inf'].includes(l.V.k)) return null;
      const v = l.V.k === 'inf' ? Infinity : nv(l.V.c), o = { q, Q, v, V: l.V, st: [{ cap: 'Отношение соседних', _v: l.V, h: rr.fl.concat([Q + ' = ' + hn(q)], hasX(q) ? [LM(CN) + (S(q).t === 'add' ? par(hn(q)) : hn(q))] : []) }, ...l.st] }; if (Math.abs(v - 1) > 1e-9) return o;
      const w = S(ADD([ONE, MUL([MONE, q])])); let D = null; try { const t = together(w), P = polyCoeffs(S(expandAll(S(MUL(t.nf.concat([ONE])))))); if (P && t.df.every(z => polyCoeffs(S(z)))) { o.w = niceFrac(S(MUL([polyNode(P)].concat(t.df.map(z => POW(z, MONE))))), true).node; D = niceFrac(S(MUL([polyNode(P)].concat(t.df.map(z => POW(z, MONE)), [X]))), true).node; } } catch (e) {} if (!D) D = S(MUL([X, w]));
      const l2 = limSteps(D); if (!l2.V || !['num', 'inf'].includes(l2.V.k)) return o; o.D = D; o.rV = l2.V; o.r = l2.V.k === 'inf' ? l2.V.s * Infinity : nv(l2.V.c); o.st2 = [{ cap: 'Насколько оно меньше 1', _v: l2.V, h: [nI + par('1 − ' + Q) + ' = ' + hn(D), LM(CN) + (S(D).t === 'add' ? par(hn(D)) : hn(D))] }, ...l2.st]; return o;
    }
    const atI = (nm, k) => nm.replace(/n<\/sub>/, k + '</sub>'), some1 = ' с некоторого номера <i>m</i>:';
    // предел выражения с факториалами → { zero, st }
    function facLim(b, nm) {
      const fs = facSum(b); if (fs && !eqN(fs, b)) { const z = facLim(fs, nm); if (z) z.st.unshift({ cap: 'Общий знаменатель', h: [nm + ' = ' + hn(fs)] }); return z; }
      const t = rateF(b, nm); if (!t) { const B = facBd(b); if (!B) return null; const up = val(B.up, CN), lo = val(B.lo, CN); if (up && isC0(up)) { const l = limSteps(B.up); return { zero: true, st: [{ cap: 'Оцениваем факториал', h: B.rowsU.concat(['0' + LE + nm + LE + hn(B.up)]) }, { cap: 'Предел оценки', _v: up, h: [LM(CN) + hn(B.up)] }, ...l.st, { cap: 'Вывод о пределе', h: ['⇒ ' + nm + ' → 0'] }] }; } if (lo && !isC0(lo)) { const l = limSteps(B.lo); return { zero: false, st: [{ cap: 'Оцениваем факториал', h: B.rowsL.concat([nm + GE + hn(B.lo)]) }, { cap: 'Предел оценки', _v: lo, h: [LM(CN) + hn(B.lo)] }, ...l.st, { cap: 'Вывод о пределе', h: ['⇒ ' + nm + ' не стремится к 0'] }] }; } return null; }
      const rr = '<i>r</i>', k = '<i>C</i>', pw = k + DOT + rr + '<sup><i>n</i></sup>';
      if (t.v < 1 - 1e-9) return { zero: true, st: t.st.concat([{ cap: 'Вывод о пределе', h: ['берём число ' + rr + ': ' + valH(t.V) + LT + rr + LT + '1', some1.trim() + ' ' + nxt(nm) + LT + rr + DOT + nm, '⇒ 0' + LT + nm + LT + pw + ' → 0, поэтому ' + nm + ' → 0'] }]) };
      if (t.v > 1 + 1e-9) return { zero: false, st: t.st.concat([{ cap: 'Вывод о пределе', h: ['берём число ' + rr + ': 1' + LT + rr + (t.v === Infinity ? '' : LT + valH(t.V)), some1.trim() + ' ' + nxt(nm) + GT + rr + DOT + nm, '⇒ ' + nm + GT + pw + ' → +∞, поэтому ' + nm + ' → +∞'] }]), inf: true };
      if (t.r === undefined || Math.abs(t.r) < 1e-9) return null; if (t.r < 0) return { zero: false, st: t.st.concat(t.st2, [{ cap: 'Вывод о пределе', h: ['предел отрицателен ⇒' + some1 + ' ' + t.Q + GT + '1', '⇒ ' + nm + ' возрастает и не стремится к 0'] }]) };
      const c = '<i>c</i>', Lh = '<i>L</i>'; return { zero: true, st: t.st.concat(t.st2, [{ cap: 'Почему ' + nm + ' → 0', h: ['предел положителен ⇒ есть число ' + c + GT + '0, что' + some1 + ' 1 − ' + t.Q + GE + frac(c, nI), '⇒ ' + nm + ' убывает и больше 0 ⇒ имеет предел ' + Lh + GE + '0', 'пусть ' + Lh + GT + '0. Тогда ' + nm + GE + Lh + ' и', nm + ' − ' + nxt(nm) + ' = ' + nm + par('1 − ' + t.Q) + GE + frac(c + Lh, nI), 'складываем такие разности: слева соседние сокращаются, сумма не больше ' + atI(nm, 'm'), 'справа ' + SUM(frac(c + Lh, nI)) + ' расходится: противоречие', '⇒ ' + Lh + ' = 0'] }]) };
    }
    // n! внутри логарифма или корня: (n/e)ⁿ ≤ n! ≤ nⁿ
    function facBd(b) {
      const fs = factorsOf(S(b)), ff = fs.filter(hasFact); if (ff.length !== 1) return null; let u = null, ok = true; (function go(n) { if (n.t === 'fn' && n.f === 'fact') { if (u && !eqN(u, n.u)) ok = false; u = n.u; return; } if (n.t === 'fn' && n.f === 'ln') return go(S(n.u)); if (n.t === 'pow') { if (hasFact(n.e)) { ok = false; return; } return go(S(n.b)); } if (n.t === 'mul') { const h = n.a.filter(hasFact); if (h.length !== 1) { ok = false; return; } return go(h[0]); } ok = false; })(ff[0]); if (!ok || !u) return null; const lu = linear(S(expandAll(u))); if (!lu || nval(lu.a) <= 0) return null;
      const sb = to => { const go = n => { n = S(n); if (n.t === 'fn' && n.f === 'fact') return to; if (n.t === 'fn' && n.f === 'ln') { const z = S(n.u); if (z.t === 'fn' && z.f === 'fact') return to === UP ? S(MUL([u, FN('ln', u)])) : S(MUL([u, ADD([FN('ln', u), MONE])])); return S(FN('ln', go(z))); } if (n.t === 'pow') { const e = S(n.e); if (n.b.t === 'fn' && n.b.f === 'fact') return to === UP ? S(POW(u, S(expandAll(MUL([u, e]))))) : S(MUL([POW(u, S(expandAll(MUL([u, e])))), POW(CE, S(expandAll(MUL([MONE, u, e]))))])); return S(POW(go(n.b), e)); } if (n.a) return S({ t: n.t, a: n.a.map(go) }); return n; }; return tidyMul(go(b)); }, UP = S(POW(u, u)), DN = S(POW(MUL([u, POW(CE, MONE)]), u)), A = sb(UP), Z = sb(DN); if (hasFact(A) || hasFact(Z)) return null;
      let s = 0; for (const n of [12, 40, 100]) { const v = ev(b, n), a = ev(A, n), z = ev(Z, n); if (![v, a, z].every(isFinite)) continue; const s1 = a >= v * (1 - 1e-12) && z <= v * (1 + 1e-12) ? 1 : a <= v * (1 + 1e-12) && z >= v * (1 - 1e-12) ? -1 : 0; if (!s1 || s && s1 !== s) return null; s = s1; } if (!s) return null;
      const uh = hn(u), fh = hn(FN('fact', u)), rU = fh + LE + hn(UP) + ' ' + hint('каждый множитель не больше последнего'), rD = [frac(par1(uh) + '<sup>' + uh + '</sup>', fh) + LE + '<i>e</i><sup>' + uh + '</sup> ' + hint('это одно слагаемое ряда для экспоненты'), '⇒ ' + fh + GE + par(frac(uh, '<i>e</i>')) + '<sup>' + uh + '</sup>'];
      return s > 0 ? { up: A, lo: Z, rowsU: [rU], rowsL: rD } : { up: Z, lo: A, rowsU: rD, rowsL: [rU] };
    }
    // оценка сверху для N(ε)
    function facUp(f) {
      let r; try { r = ratioN(f).r; } catch (e) { if (!e.no) throw e; return null; } if (hasFact(r) || !posP(f)) return null; const V = val(r, CN), v = V && V.k === 'num' ? nv(V.c) : null, un = '<i>u<sub>n</sub></i>', Q = frac(nxt(un), un), at = m => S(subs(f, N(BigInt(m)))), h0 = [un + ' = ' + hn(f), Q + ' = ' + hn(r)]; if (v === null) return null;
      const dif = (a, b) => { try { const t = together(S(ADD([a, MUL([MONE, b])]))), P = S(expandAll(S(MUL(t.nf.concat([ONE]))))); if (!polyCoeffs(P)) return null; return posP(S(MUL([P, POW(S(MUL(t.df.concat([ONE]))), MONE)]))); } catch (e) { return null; } };
      if (v < 1 - 1e-9) { const rho = v < 0.5 - 1e-9 ? HALF : recog(Math.round((v + 1) / 2 * 12) / 12); if (!rho || !(nv(rho) > v && nv(rho) < 1)) return null; let p = hasX(r) ? dif(rho, r) : { m: 1, rows: [] }, own = []; if (!p) { const d = decP(r, Q); if (!d) return null; let m = d.m; while (m < 60 && !(ev(r, m) <= nv(rho) - 1e-9)) m++; if (m >= 60) return null; p = { m }; own = d.rows; } const m = p.m; return B0(MUL([at(m), POW(rho, N(BigInt(-m)))]), ZERO, rho, m, h0.concat(own, [Q + LE + R(rho) + suf(m), 'каждый следующий член не больше ' + R(rho) + ' от предыдущего ⇒ ' + un + LE + atI(un, String(m)) + DOT + (isInt(S(rho)) ? R(rho) : par(R(rho))) + '<sup>' + (m ? nI + ' − ' + m : nI) + '</sup>', atI(un, String(m)) + ' = ' + R(at(m))])); }
      if (Math.abs(v - 1) > 1e-9) return null; const rv = val(S(MUL([X, ADD([ONE, MUL([MONE, r])])])), CN); if (!rv || rv.k !== 'num' || nv(rv.c) < 1e-9) return null; const k = Math.floor(1 / nv(rv.c) + 1e-9) + 1; if (k > 6) return null; const K = N(BigInt(k)), rk = S(POW(r, K)), p = dif(S(MUL([X, POW(ADD([X, ONE]), MONE)])), rk); if (!p) return null; const m = p.m, up = k === 1 ? un : un.replace('</sub></i>', '</sub></i><sup>' + k + '</sup>'), C = S(MUL([N(BigInt(m)), POW(at(m), K)]));
      return B0(POW(C, N(1n, BigInt(k))), N(-1n, BigInt(k)), ONE, m, h0.concat([(k === 1 ? Q : par(Q) + '<sup>' + k + '</sup>') + LE + frac(nI, nI + ' + 1') + suf(m) + ' ' + hint('после приведения к общему знаменателю разность положительна'), '⇒ числа ' + nI + DOT + up + ' не возрастают ⇒ ' + nI + DOT + up + LE + R(C) + ' ' + hint('значение при <i>n</i> = ' + m)]));
    }
    const par1 = h => /^<i>n<\/i>$/.test(h) ? h : par(h);
    // сходимость, когда отношение → 1
    T.tel = (b, nm) => {
      const fs = facSum(b); if (fs && !eqN(fs, b)) { const r = posAuto(fs, nm); return r && r.conv !== undefined ? Object.assign({}, r, { steps: [{ cap: 'Общий знаменатель', h: [nm + ' = ' + hn(fs)] }].concat(r.steps) }) : NA('ряд исследовать не удалось'); }
      const ps = posStep(b, nm); if (!ps) return NA('не удалось доказать, что ' + nm + ' &gt; 0'); const t = rateF(b, nm);
      if (!t) { const B = facBd(b); if (!B) return NA('оценить факториал не удалось'); for (const up of [true, false]) { const g1 = up ? B.up : B.lo, d = '<i>d<sub>n</sub></i>'; if (!posP(g1)) continue; const r = posAuto(g1, d); if (!r || r.conv !== up) continue; return { ok: true, conv: up, short: up ? 'сходится' : 'расходится', tag: 'признак сравнения', tag2: r.tag, steps: [{ cap: 'Признак сравнения', h: [th('cmp')] }, ps, { cap: 'Оцениваем факториал', h: (up ? B.rowsU : B.rowsL).concat([nm + (up ? LE : GE) + hn(g1) + ' = ' + d]) }, { cap: 'Исследуем ' + SUM(d), h: [d + ' = ' + hn(g1)] }, ...r.steps, { cap: 'Вывод', h: [(up ? 'больший ряд сходится' : 'меньший ряд расходится') + ' ⇒ по признаку сравнения ряд ' + (up ? 'сходится' : 'расходится')] }] }; } return NA('подходящая оценка не нашлась'); }
      if (Math.abs(t.v - 1) > 1e-9 || t.r === undefined) return NA('достаточно признака Даламбера'); const nx = nxt(nm), m = '<i>m</i>', nm1 = par(nI + ' − 1') + nm;
      if (t.r > 1 + 1e-9) { const c = t.r === Infinity ? N(2) : recog((1 + t.r) / 2); if (!c || !isNum(c)) return NA('предел слишком сложный'); const c1 = nadd(c, MONE), ch = isVal(c1, 1) ? '' : R(c1) + DOT;
        return { ok: true, conv: true, short: 'сходится', tag: 'критерий для положительных рядов', steps: [ps, ...t.st, ...t.st2, { cap: 'Оценка', h: [valH(t.rV) + GT + R(c) + ' ⇒' + some1 + ' ' + nI + par('1 − ' + t.Q) + GE + R(c), 'умножаем на ' + nm + ': ' + nI + nm + ' − ' + nI + nx + GE + R(c) + DOT + nm, '⇒ ' + ch + nm + LE + nm1 + ' − ' + nI + nx + ' при ' + nI + GE + m] }, { cap: 'Складываем от m до N', h: ['справа соседние слагаемые сокращаются:', ch + par(atI(nm, 'm') + ' + … + ' + atI(nm, 'N')) + LE + par(m + ' − 1') + atI(nm, 'm') + ' − <i>N</i>' + DOT + atI(nm, 'N+1') + LE + par(m + ' − 1') + atI(nm, 'm')] }, { cap: 'Вывод', h: [th('kpo'), 'частичные суммы ограничены ⇒ ряд сходится'] }] }; }
      let h0 = 0, E = null, row; if (t.r < 1 - 1e-9) row = [valH(t.rV) + LT + '1 ⇒' + some1 + ' ' + nI + par('1 − ' + t.Q) + LE + '1']; else { if (!t.w) return NA('предел равен 1, оценка ответа не даёт'); for (let h = 0; h < 7 && !E; h++) { const nh = S(ADD([X, N(-h)])); let e; try { const z = together(S(ADD([POW(nh, MONE), MUL([MONE, t.w])]))), P = polyCoeffs(S(expandAll(S(MUL(z.nf.concat([ONE])))))); if (!P) break; e = S(MUL([polyNode(P)].concat(z.df.map(y => POW(y, MONE))))); } catch (x) { break; } const p = posP(e); if (p) { E = { e, m: Math.max(p.m, h + 1) }; h0 = h; } } if (!E) return NA('предел равен 1, оценка ответа не даёт'); const nh = hn(S(ADD([X, N(-h0)]))); row = [frac('1', nh) + ' − ' + par('1 − ' + t.Q) + ' = ' + hn(E.e) + GT + '0' + suf(E.m), '⇒ ' + (h0 ? par(nh) : nI) + par('1 − ' + t.Q) + LE + '1' + suf(E.m)]; }
      const a = h0 ? par(nI + ' − ' + h0) : nI, a1 = nI + ' − ' + (h0 + 1); return { ok: true, conv: false, short: 'расходится', tag: 'признак сравнения', steps: [ps, ...t.st, ...t.st2, { cap: 'Оценка', h: row.concat(['умножаем на ' + nm + ': ' + a + nx + GE + par(a1) + nm, '⇒ числа ' + par(a1) + nm + ' не убывают ⇒ они не меньше некоторого <i>C</i>' + GT + '0', '⇒ ' + nm + GE + frac('<i>C</i>', a1) + GT + frac('<i>C</i>', nI)]) }, { cap: 'Вывод', h: [th('cmp'), th('ref'), SUM(frac('<i>C</i>', nI)) + ' расходится ⇒ больший ряд тоже расходится'] }] };
    };
    T.geo = (b, nm, sg) => {
      const jb = joinExp(pwS(S(b))), fs = factorsOf(jb), x = fs.filter(hasX); let q = null; if (x.length === 1 && isExpF(x[0])) { const w = x[0].t === 'pow' && !hasX(x[0].e) ? { b: x[0].b.b, e: S(MUL([x[0].b.e, x[0].e])) } : { b: x[0].t === 'pow' ? x[0].b : CE, e: x[0].u || x[0].e }, l = linear(S(expandAll(w.e))); if (l) q = S(POW(w.b, l.a)); }
      if (!q) return NA('общий член не имеет вида <i>c·qⁿ</i>'); if (sg) q = S(MUL([MONE, q])); const conv = Math.abs(nv(q)) < 1 - 1e-12;
      return { ok: true, conv, q, short: '|<i>q</i>| = ' + R(nice(absC(q))) + (conv ? ' &lt; 1, сходится' : ' ≥ 1, расходится'), tag: 'геометрический ряд', steps: [{ cap: 'Геометрический ряд', h: [th('geo'), nm + ' = ' + (sg ? '(−1)<sup><i>n</i></sup>' + DOT : '') + (hn(jb) !== hn(b) ? hn(b) + ' = ' + (sg ? '(−1)<sup><i>n</i></sup>' + DOT : '') + hn(jb) : hn(b)), '<i>q</i> = ' + R(nice(q)) + ', |<i>q</i>|' + (conv ? LT + '1 ⇒ ряд сходится' : GE + '1 ⇒ ряд расходится')] }] };
    };
    T.ref = (b, nm) => { const [k, r] = splitCoef(S(b)), m = r && (r.t === 'pow' && r.b.t === 'var' && !hasX(r.e) || r.t === 'var') ? S(MUL([MONE, baseExp(r)[1]])) : null; let c = k, rr = m; if (!m) { const fs = factorsOf(S(b)).filter(hasX); if (fs.length === 1 && baseExp(fs[0])[0].t === 'var') { rr = S(MUL([MONE, baseExp(fs[0])[1]])); c = S(MUL(factorsOf(S(b)).filter(q => !hasX(q)).concat([ONE]))); } } if (!rr || nv(rr) <= 0) return NA('общий член не имеет вида <i>c</i>/<i>n<sup>p</sup></i>'); const conv = nv(rr) > 1 + 1e-12; return { ok: true, conv, p: rr, short: '<i>p</i> = ' + R(rr) + (conv ? ' &gt; 1, сходится' : ' ≤ 1, расходится'), tag: 'обобщённый гармонический ряд', steps: [{ cap: 'Обобщённый гармонический ряд', h: [th('ref'), nm + ' = ' + hn(b) + ', <i>p</i> = ' + R(rr) + (conv ? GT : LE) + '1' + (isVal(rr, 1) ? ' ' + hint('гармонический ряд') : ''), '⇒ ряд ' + (conv ? 'сходится' : 'расходится')] }] }; };
    const verdQ = (V, st, nm, who, tag, kk) => {
      const one = V.k === 'num' && Math.abs(nv(V.c) - 1) < 1e-9, conv = V.k === 'num' && nv(V.c) < 1; const qh = '<i>q</i> = ' + valH(V);
      if (one) return { ok: true, none: true, short: '<i>q</i> = 1: ответа не даёт', steps: st.concat([{ cap: 'Вывод', h: [qh + ' ⇒ ' + who + ' ответа не даёт, нужен другой признак'] }]) };
      return { ok: true, conv, short: '<i>q</i> = ' + valH(V) + ': ' + (conv ? 'сходится' : 'расходится'), tag, qV: V, steps: st.concat([{ cap: 'Вывод', h: [qh + (conv ? LT : GT) + '1 ⇒ по ' + kk + ' ряд ' + (conv ? 'сходится' : 'расходится')] }]) };
    };
    // длинные многочлены: в отношении и под корнем заменяем aₙ эквивалентной степенью
    const mainP = (b, len) => { if (plainT(hn(b)).length < len || !factorsOf(S(b)).every(f => { if (!hasX(f)) return true; const [z, e] = baseExp(f); return polyCoeffs(z) && isNum(S(e)); })) return null; const L = lead(b, CN); return L && !L.sides ? S(L.n) : null; };
    const mainRow = (b, nm, v) => ['в каждом многочлене главный член — старшая степень:', nm + ' = ' + hn(b) + TIL + hn(v)];
    T.dal = (b, nm) => {
      { const v = mainP(b, 14), ps = v && posStep(b, nm); if (ps) { const r = ratioN(v).r, l = limSteps(r); if (l.V && l.V.k === 'num') return verdQ(l.V, [{ cap: 'Признак Даламбера', h: [th('dal')] }, ps, { cap: 'Главная часть', h: mainRow(b, nm, v) }, { cap: 'Отношение соседних членов', h: ['эквивалентные можно подставить в отношение:', frac(nxt(nm), nm) + TIL + frac(hn(shift1(v)), hn(v)) + ' = ' + hn(r)] }, { cap: 'Предел отношения', _v: l.V, h: [LM(CN) + hn(r)] }, ...l.st], nm, 'признак Даламбера', 'признак Даламбера', 'признаку Даламбера'); } }
      const ps = posStep(b, nm); let rr; try { rr = ratioN(b); } catch (e) { if (!e.no) throw e; return NA('отношение соседних членов упростить не удалось'); } const l = limSteps(rr.r); if (!l.V || !['num', 'inf'].includes(l.V.k)) return NA('предел отношения ' + frac(nxt(nm), nm) + ' не существует'); if (!ps) return NA('не удалось доказать, что ' + nm + ' > 0');
      const b1 = shift1(b), raw = S(MUL([b1, POW(b, MONE)])), h = [nxt(nm) + ' = ' + hn(b1)].concat(rr.fl, [frac(nxt(nm), nm) + ' = ' + hn(raw)]); if (hn(raw) !== hn(rr.r)) h.push('= ' + hn(rr.r));
      return verdQ(l.V, [{ cap: 'Признак Даламбера', h: [th('dal')] }, ps, { cap: 'Отношение соседних членов', h }, { cap: 'Предел отношения', _v: l.V, h: [LM(CN) + (rr.r.t === 'add' ? par(hn(rr.r)) : hn(rr.r))] }, ...l.st], nm, 'признак Даламбера', 'признак Даламбера', 'признаку Даламбера');
    };
    T.kos = (b, nm) => {
      { const v = mainP(b, 14), ps = v && posStep(b, nm); if (ps) { const r = S(MUL(factorsOf(v).map(f => POW(f, POW(X, MONE))))), l = limSteps(r), rn = '<sup class="ri"><i>n</i></sup>√' + nm; if (l.V && l.V.k === 'num') return verdQ(l.V, [{ cap: 'Радикальный признак Коши', h: [th('kos')] }, ps, { cap: 'Главная часть', h: mainRow(b, nm, v) }, { cap: 'Корень n-й степени', h: [nm + ' = ' + hn(v) + DOT + '<i>β<sub>n</sub></i>, где <i>β<sub>n</sub></i> → 1 ⇒ <sup class="ri"><i>n</i></sup>√<i>β<sub>n</sub></i> → 1', 'lim ' + rn + ' = lim ' + hn(r)] }, { cap: 'Предел корня', _v: l.V, h: [LM(CN) + hn(r)] }, ...l.st], nm, 'признак Коши', 'радикальный признак Коши', 'радикальному признаку Коши'); } }
      if (hasFact(b)) return NA('под корнем остаётся факториал, удобнее признак Даламбера'); const ps = posStep(b, nm); if (!ps) return NA('не удалось доказать, что ' + nm + ' ≥ 0');
      const rt = S(MUL(factorsOf(S(b)).map(f => { const q = f.t === 'pow' && !hasX(f.e) ? [f.b, f.e] : [f, ONE]; if (q[0].t === 'pow' && hasX(q[0].e)) { const e = S(expandAll(MUL([q[0].e, q[1], POW(X, MONE)]))); return POW(q[0].b, e); } if (q[0].t === 'fn' && q[0].f === 'exp') return FN('exp', S(expandAll(MUL([q[0].u, q[1], POW(X, MONE)])))); return POW(f, POW(X, MONE)); })));
      const l = limSteps(rt); if (!l.V || !['num', 'inf'].includes(l.V.k)) return NA('предел корня найти не удалось'); const rn = '<sup class="ri"><i>n</i></sup>√' + nm;
      return verdQ(l.V, [{ cap: 'Радикальный признак Коши', h: [th('kos')] }, ps, { cap: 'Корень n-й степени', h: [rn + ' = ' + hn(rt)] }, { cap: 'Предел корня', _v: l.V, h: [LM(CN) + (rt.t === 'add' ? par(hn(rt)) : hn(rt))] }, ...l.st], nm, 'признак Коши', 'радикальный признак Коши', 'радикальному признаку Коши');
    };
    // предельное сравнение
    T.cmL = (b, nm) => {
      if (T.ref(b, nm).ok || T.geo(b, nm).ok) return NA('ряд сам эталонный, сравнивать его не с чем'); const L = lead(b, CN); if (!L || L.sides) return NA('порядок убывания общего члена определить не удалось'); const m = L.m; const fc = hasFact(b); if (fc && !m.E.length) return NA('предел отношения с факториалом напрямую не найти, смотри решение в «Сходимости»');
      const cmp = (ref, st0, thk, kind) => { const bh = hn(ref), t = tidyMul(S(MUL([b, POW(ref, MONE)]))), fl = fc ? facLim(t, '<i>k<sub>n</sub></i>') : null, l = fc ? fl && fl.zero ? { V: { k: 'num', c: ZERO }, st: fl.st } : {} : limSteps(t); if (!l.V) return null; const good = kind === 'fin' ? l.V.k === 'num' && nv(l.V.c) > 0 : kind === '0' ? isC0(l.V) : l.V.k === 'inf' && l.V.s > 0; if (!good) return null; const ps = posStep(b, nm);
        return { l, st: [{ cap: 'Предельный признак сравнения', h: [th(thk)] }, ...(ps ? [ps] : []), { cap: 'С чем сравниваем', h: [bn2 + ' = ' + bh].concat(st0 || []) }, { cap: 'Отношение', _v: fc ? false : l.V, h: fc ? ['<i>k<sub>n</sub></i> = ' + frac(nm, bn2) + ' = ' + hn(t)] : [frac(nm, bn2) + ' = ' + hn(t), LM(CN) + (t.t === 'add' ? par(hn(t)) : hn(t))] }, ...l.st, ...(ps ? [] : [byLim(nm)])] }; };
      const bn2 = nm === an || nm === aN ? '<i>c<sub>n</sub></i>' : '<i>d<sub>n</sub></i>';
      const end = (r, conv, why, sh) => ({ ok: true, conv, short: sh + ': ' + (conv ? 'сходится' : 'расходится'), tag: 'предельный признак сравнения', steps: r.st.concat([{ cap: 'Вывод', h: why.concat(['⇒ по предельному признаку сравнения ряд ' + (conv ? 'сходится' : 'расходится')]) }]) });
      const refL = (p, conv) => SUM(PS(p)) + (conv ? ' сходится' : ' расходится') + ': обобщённый гармонический ряд, <i>p</i> = ' + R(p) + (conv ? GT : LE) + '1', shP = p => 'с ' + PS(p);
      if (m.E.length) {
        // показательные: сравниваем с геометрическим
        const sj = !fc && strip(S(b), CN); if (sj && nv(S(ONE))) { const g0 = T.geo(sj, bn2); if (g0.ok) { const r = cmp(sj, [SUM(hn(sj)) + ' — геометрический, <i>q</i> = ' + R(nice(g0.q)) + (g0.conv ? LT + '1 ⇒ сходится' : GE + '1 ⇒ расходится'), th('geo')], 'cmL', 'fin'); if (r) return end(r, g0.conv, ['<i>K</i> = ' + valH(r.l.V) + ': конечное число, не 0'], 'с геометрическим'); } }
        if (mSgn(m) > 0) return NA('общий член не стремится к 0, достаточно необходимого признака'); const r = cmp(S(POW(X, N(-2))), [refL(N(2), true), th('ref')], 'cm0', '0'); return r ? end(r, true, ['<i>K</i> = 0, а ' + SUM(PS(N(2))) + ' сходится'], 'с ' + PS(N(2))) : NA('подходящий ряд для сравнения не нашёлся'); }
      const p = S(MUL([MONE, m.p])), pv = nv(p), lg = !isZ(m.q) || !isZ(m.r); if (pv < 1e-12 && !lg) return NA('общий член не стремится к 0, достаточно необходимого признака');
      if (!lg) { const r = cmp(S(POW(X, m.p)), [refL(p, pv > 1 + 1e-12), th('ref')], 'cmL', 'fin'); return r ? end(r, pv > 1 + 1e-12, ['<i>K</i> = ' + valH(r.l.V) + ': конечное число, не 0 ⇒ ряды ведут себя одинаково'], shP(p)) : NA('подходящий ряд для сравнения не нашёлся'); }
      if (Math.abs(pv - 1) > 1e-9) { const conv = pv > 1, s = conv ? recog((1 + pv) / 2) || N(3, 2) : ONE, r = cmp(S(POW(X, nneg(s))), [refL(s, conv), th('ref')], conv ? 'cm0' : 'cmI', conv ? '0' : 'inf'); return r ? end(r, conv, [conv ? '<i>K</i> = 0, а ' + SUM(PS(s)) + ' сходится' : '<i>K</i> = +∞, а ' + SUM(PS(s)) + ' расходится'], shP(s)) : NA('подходящий ряд для сравнения не нашёлся'); }
      if (nv(m.q) > 1e-9 || Math.abs(nv(m.q)) < 1e-9 && nv(m.r) > 0) { const r = cmp(S(POW(X, MONE)), [refL(ONE, false), th('ref')], 'cmI', 'inf'); return r ? end(r, false, ['<i>K</i> = +∞, а ' + SUM(PS(ONE)) + ' расходится'], 'с ' + PS(ONE)) : NA('подходящий ряд для сравнения не нашёлся'); }
      const ref = S(MUL([POW(X, MONE), POW(FN('ln', X), m.q), POW(FN('ln', FN('ln', X)), m.r)])); if (!hasX(S(MUL([b, POW(ref, MONE)])))) return NA('с рядами ∑ 1/<i>n<sup>p</sup></i> сравнение ответа не даёт, нужен признак сгущения'); const I = T.gus(ref, bn2); if (!I.ok || I.none) return NA('подходящий ряд для сравнения не нашёлся'); const r = cmp(ref, [SUM(hn(ref)) + (I.conv ? ' сходится' : ' расходится') + ' — докажем ниже'], 'cmL', 'fin'); return r ? { ok: true, conv: I.conv, short: 'с логарифмическим: ' + (I.conv ? 'сходится' : 'расходится'), tag: 'предельный признак сравнения', tag2: 'признак сгущения Коши', steps: r.st.concat([{ cap: 'Ряды ведут себя одинаково', h: ['<i>K</i> = ' + valH(r.l.V) + ': конечное число, не 0', 'осталось исследовать ' + SUM(hn(ref))] }], I.steps, [{ cap: 'Общий вывод', h: [SUM(bn2) + (I.conv ? ' сходится' : ' расходится') + ' ⇒ по предельному признаку сравнения исходный ряд тоже ' + (I.conv ? 'сходится' : 'расходится')] }]) } : NA('подходящий ряд для сравнения не нашёлся');
    };
    // сравнение неравенством
    T.cmp = (b, nm) => {
      const L = lead(b, CN), p0 = posStep(b, nm), os = factorsOf(S(b)).filter(f => { const v = val(f, CN); return v && v.k === 'dne'; }); const tryB = up => { try { const c = conjN(b), q = c ? c.n : b, r = bnd2(q, up); if (c) r.rows.unshift(nm + ' = ' + hn(q)); return r; } catch (e) { if (!e.no && !e.lim) throw e; return null; } };
      if (os.length) {                         // множитель вида 2 + sin n
        const g0 = S(MUL(factorsOf(S(b)).filter(f => !os.includes(f)).concat([ONE]))), O = S(MUL(os)), iv = ival(O); if (!iv || nv(iv.lo) < -1e-12 || !hasX(g0)) return NA('границы множителя определить не удалось'); const r = posAuto(g0, bn); if (!r || r.conv === undefined) return NA('ряд для сравнения исследовать не удалось'); const co = r.conv ? iv.hi : iv.lo; if (!r.conv && nv(iv.lo) < 1e-12) return NA('оценка снизу равна 0, сравнение ответа не даёт'); const ch = isVal(S(co), 1) ? '' : R(S(co)) + DOT;
        return { ok: true, conv: r.conv, short: r.conv ? 'сходится' : 'расходится', tag: 'признак сравнения', tag2: r.tag, steps: [{ cap: 'Признак сравнения', h: [th('cmp')] }, { cap: 'Оценка', h: uniq(iv.rows).concat([r.conv ? '0' + LE + nm + LE + ch + bn + ', где ' + bn + ' = ' + hn(g0) : nm + GE + ch + bn + GE + '0, где ' + bn + ' = ' + hn(g0)]) }, { cap: 'Исследуем ' + SUM(bn), h: [bn + ' = ' + hn(g0)] }, ...r.steps, { cap: 'Вывод', h: [(r.conv ? 'больший ряд сходится' : 'меньший ряд расходится') + ' ⇒ по признаку сравнения ряд ' + (r.conv ? 'сходится' : 'расходится')] }] };
      }
      if (hasFact(b)) return NA('для факториалов удобнее признак Даламбера'); if (T.ref(b, nm).ok || T.geo(b, nm).ok) return NA('ряд сам эталонный, сравнивать его не с чем'); if (!p0) return NA('не удалось доказать, что ' + nm + ' ≥ 0');
      for (const up of [true, false]) { const B = tryB(up); if (!B) continue; const q = nv(B.q), pp = -nval(B.p), g2 = Math.abs(q - 1) > 1e-12, cv = up ? (g2 ? q < 1 && pp >= 0 : pp > 1) : (g2 ? q > 1 && pp <= 0 : pp <= 1); if (!cv) continue; const B2 = g2 ? B0(nice(B.c), ZERO, B.q, B.n0) : B0(nice(B.c), B.p, B.q, B.n0), G = bForm(B2), ref = g2 ? S(POW(B.q, X)) : S(POW(X, B.p)); if (eqN(ref, b) || !hasX(ref)) continue; let okk = true; for (let k = B.n0; k < B.n0 + 200; k++) { const v = ev(b, k), w = ev(G, k); if (isFinite(v) && (up ? v > w * (1 + 1e-9) : v < w * (1 - 1e-9))) { okk = false; break; } } if (!okk || B.rows.some(r => /разностей|½|<!--w-->/.test(r))) continue;
        const P = N(BigInt(-B.p.p), B.p.q); return { ok: true, conv: up, short: (g2 ? 'с геометрическим' : 'с ' + PS(P)) + ': ' + (up ? 'сходится' : 'расходится'), tag: 'признак сравнения', steps: [{ cap: 'Признак сравнения', h: [th('cmp')] }, p0, { cap: up ? 'Оцениваем сверху' : 'Оцениваем снизу', h: uniq(B.rows).concat(['⇒ ' + nm + (up ? LE : GE) + hn(G) + suf(B.n0)]) }, { cap: 'Ряд для сравнения', h: g2 ? [th('geo'), SUM(hn(ref)) + ': <i>q</i> = ' + R(nice(B.q)) + (up ? LT + '1, сходится' : GT + '1, расходится')] : [th('ref'), SUM(hn(ref)) + ': <i>p</i> = ' + R(P) + (up ? GT + '1, сходится' : LE + '1, расходится')] }, { cap: 'Вывод', h: [(up ? 'больший ряд сходится (постоянный множитель не влияет)' : 'меньший ряд расходится (постоянный множитель не влияет)') + ' ⇒ по признаку сравнения ряд ' + (up ? 'сходится' : 'расходится')] }] }; }
      return NA('подходящее неравенство не нашлось, возьми предельный признак сравнения');
    };
    // n = 2ᵏ: ln n → k·ln 2
    const toK = (steps, L) => steps.map(z => Object.assign({}, z, { cap: letK(z.cap, L), h: z.h.map(h => /^<span class="th">/.test(h) ? h : letK(h, L)) }));
    const letK = (h, L) => String(h).replace(/<i>n<\/i>/g, '<i>' + L + '</i>').replace(/(<i>[a-z])<sub>n(\+1)?<\/sub>/g, '$1<sub>' + L + '$2</sub>');
    let GD = 0;
    T.gus = (b, nm) => {
      if (GD > 2) return NA('признак сгущения уже применён дважды'); if (!isC0(val(b, CN))) return NA('общий член не стремится к 0, расходимость сразу даёт необходимый признак'); if (hasFact(b) || factorsOf(S(b)).some(z => isUV(z) || isExpF(z))) return NA('после замены <i>n</i> = 2<sup><i>k</i></sup> ряд станет сложнее'); if (has(b, z => z.t === 'pow' && !hasX(z.e) && !isInt(S(z.e)) && z.b.t === 'add' && hasX(z.b)) && !has(b, z => z.t === 'fn' && z.f === 'ln')) return NA('с корнями из суммы удобнее предельный признак сравнения'); const p = posP(b), d = decP(b, nm); if (!p) return NA('не удалось доказать, что ' + nm + ' ≥ 0'); if (!d) return NA('не удалось доказать, что ' + nm + ' убывает');
      const two = POW(N(2), X), go = n => { n = S(n); if (!hasX(n)) return n; if (n.t === 'var') return two; if (n.t === 'fn' && n.f === 'ln') { const [z, e] = baseExp(n.u); if (z.t === 'var' && !hasX(e)) return S(MUL([e, X, FN('ln', N(2))])); return S(FN('ln', go(n.u))); } if (n.t === 'pow' && n.b.t === 'var' && !hasX(n.e)) return S(POW(N(2), MUL([X, n.e]))); if (n.a) return S({ t: n.t, a: n.a.map(go) }); if (n.t === 'pow') return S(POW(go(n.b), go(n.e))); return S(FN(n.f, go(n.u))); };
      const g1 = mergeQ(joinExp(pwS(S(MUL([two, go(b)]))))), G = '<i>g<sub>n</sub></i>', L = 'kmj'[GD]; if (hasX(g1) && size(g1) > 30) return NA('после замены <i>n</i> = 2<sup><i>k</i></sup> ряд станет сложнее'); GD++; let r; const st0 = NST; NST = 1; try { r = hasX(g1) ? posAuto(g1, G) : { ok: true, conv: false, steps: [{ cap: 'Необходимый признак', h: [th('nec'), G + ' = ' + R(nice(g1)) + ' не стремится к 0 ⇒ ряд расходится'] }] }; } finally { GD--; NST = st0; } if (!r || r.conv === undefined) return NA('ряд после замены исследовать не удалось');
      const nt = letK(nm, L), ix = nm.replace(/<sub>n<\/sub>/, '<sub>2<sup>' + L + '</sup></sub>').replace(/<i>([a-z])<sub>2<sup>(.)<\/sup><\/sub><\/i>/, '<i>$1</i><sub>2<sup><i>$2</i></sup></sub>'); void nt;
      return { ok: true, conv: r.conv, g: g1, m: Math.max(p.m, d.m), short: 'с 2<sup><i>k</i></sup>: ' + (r.conv ? 'сходится' : 'расходится'), tag: 'признак сгущения Коши', steps: [{ cap: 'Признак сгущения Коши', h: [th('gus'), nm + ' = ' + hn(b)] }, { cap: 'Условие 1: ' + nm + ' ≥ 0', h: p.rows.concat([nm + GT + '0' + (p.m > NST ? suf(p.m) : ' при всех ' + nI)]) }, { cap: 'Условие 2: ' + nm + ' убывает', h: d.rows.filter(z => !p.rows.includes(z)) }, { cap: 'Берём n = 2' + '<sup>' + L + '</sup>', h: (has(b, z => z.t === 'fn' && z.f === 'ln') ? ['ln 2<sup><i>' + L + '</i></sup> = <i>' + L + '</i> ln 2'] : []).concat([letK(G, L) + ' = 2<sup><i>' + L + '</i></sup>' + DOT + ix + ' = ' + letK(hn(g1), L)]) }, ...toK(r.steps, L), { cap: 'Вывод', h: [SUM(letK(G, L)) + (r.conv ? ' сходится' : ' расходится'), '⇒ по признаку сгущения ряд ' + (r.conv ? 'сходится' : 'расходится')] }] };
    };
    // aₙ = n^(−φ), φ = −ln aₙ/ln n → s: сравнение с 1/nᵖ
    T.log = (b, nm) => {
      if (hasFact(b)) return NA('для факториалов удобнее признак Даламбера'); const ps = posStep(b, nm); if (!ps) return NA('не удалось доказать, что ' + nm + ' &gt; 0'); const t = factorsOf(S(b)).map(f => { if (!hasX(f)) return FN('ln', f); const [z, e] = f.t === 'pow' ? [f.b, f.e] : [f, ONE]; if (z.t === 'fn' && z.f === 'exp') return MUL([e, z.u]); return MUL([e, z.t === 'pow' ? MUL([z.e, FN('ln', z.b)]) : FN('ln', z)]); }), ph = S(MUL([MONE, ADD(t), POW(FN('ln', X), MONE)])); const l = limSteps(ph), V = l.V; if (!V || !['num', 'inf'].includes(V.k)) return NA('показатель <i>φ</i> не имеет предела'); const v = V.k === 'inf' ? V.s * Infinity : nv(V.c); if (Math.abs(v - 1) < 1e-9) return { ok: true, none: true, short: 'ответа не даёт', steps: [{ cap: 'Показатель', h: ['<i>φ</i> → 1: ответа не даёт'] }] };
      const conv = v > 1, s = conv ? (v === Infinity ? N(2) : recog(Math.round((1 + v) / 2 * 12) / 12)) : ONE, F = '<i>φ<sub>n</sub></i>'; if (!s || conv && !(nv(s) > 1 && nv(s) < v)) return NA('показатель слишком близок к 1');
      return { ok: true, conv, short: 'с ' + PS(s) + ': ' + (conv ? 'сходится' : 'расходится'), tag: 'признак сравнения', steps: [{ cap: 'Признак сравнения', h: [th('cmp')] }, ps, { cap: 'Записываем ' + nm + ' как степень n', h: [nm + ' = <i>e</i><sup>ln ' + nm + '</sup> = <i>n</i><sup>−' + F + '</sup>, где ' + F + ' = −' + frac('ln ' + nm, 'ln <i>n</i>'), F + ' = ' + hn(ph)] }, { cap: 'Предел показателя', _v: V, h: [LM(CN) + (S(ph).t === 'add' ? par(hn(ph)) : hn(ph))] }, ...l.st, { cap: 'Сравниваем', h: [F + ' → ' + valH(V) + ' ⇒ с некоторого номера ' + F + (conv ? GT : LT) + R(s), '⇒ ' + nm + (conv ? LT : GT) + PS(s)] }, { cap: 'Ряд для сравнения', h: [th('ref'), SUM(PS(s)) + ': <i>p</i> = ' + R(s) + (conv ? GT + '1, сходится' : LE + '1, расходится')] }, { cap: 'Вывод', h: ['⇒ по признаку сравнения ряд ' + (conv ? 'сходится' : 'расходится')] }] };
    };
    T.lei = (q, n0, nm) => { nm = nm || bn;                       // Σ(−1)ⁿ q
      const V = val(q, CN); if (!V) return NA('предел найти не удалось'); if (!isC0(V)) return { ok: true, none: true, short: nm + ' не → 0', steps: [{ cap: 'Признак Лейбница', h: [th('lei')] }, { cap: 'Условие не выполнено', h: ['lim ' + nm + ' = ' + valH(V) + ' ≠ 0 ⇒ признак Лейбница неприменим, работает необходимый признак'] }] };
      const p = posStep(q, nm), d = decP(q, nm), l = hasFact(q) ? facLim(q, nm) : limSteps(q); if (!l || l.zero === false) return NA('предел обосновать не удалось'); if (!p) return NA('не удалось доказать, что ' + nm + ' ≥ 0'); if (!d) return NA('не удалось доказать, что ' + nm + ' убывает');
      return { ok: true, conv: true, m: Math.max(d.m, n0, posP(q).m), short: 'сходится', tag: 'признак Лейбница', steps: [{ cap: 'Признак Лейбница', h: [th('lei'), nm + ' = ' + hn(q)] }, p, { cap: 'Условие 1: ' + nm + ' убывает', h: d.rows }, { cap: 'Условие 2: ' + nm + ' → 0', _v: V, h: [LM(CN) + (S(q).t === 'add' ? par(hn(q)) : hn(q))] }, ...l.st, { cap: 'Вывод', h: ['оба условия выполнены ⇒ по признаку Лейбница ряд сходится'] }] };
    };
    // выбор признака для положительного ряда
    function posAuto(b, nm) {
      b = S(b); const use = r => r.ok && r.conv !== undefined ? r : null; let r = use(T.geo(b, nm)) || use(T.ref(b, nm)); if (r) return r;
      const V = val(b, CN), fc = hasFact(b), fs = factorsOf(b); if (V && V.k !== 'dne' && !isC0(V) && !fc) return use(T.nec(b, nm)); if (V && V.k === 'dne' && !V.o && !V.L) { r = use(T.nec(b, nm)); if (r) return r; }
      if (V && (V.k === 'dne' || V.osc) || fs.some(f => { const v = val(f, CN); return v && v.k === 'dne'; })) { if (V && V.k === 'dne') return use(T.nec(b, nm)); return use(T.cmp(b, nm)); }
      if (!fc && fs.some(isUV)) { r = use(T.kos(b, nm)); if (r) return r; } if (fc || fs.some(isExpF) || fs.some(isUV)) { r = use(T.dal(b, nm)); if (r) return r; if (fc) { if (V && !isC0(V) && V.k !== 'dne') { r = use(T.nec(b, nm)); if (r) return r; } r = use(T.tel(b, nm)); if (r) return r; } }
      if (V && !isC0(V) && V.k !== 'dne') return use(T.nec(b, nm)); r = T.cmL(b, nm); if (use(r)) return r; return use(T.gus(b, nm)) || use(T.log(b, nm)) || use(T.cmp(b, nm));
    }
    const TH2 = {
      gsm: '<b>Сумма геометрического ряда.</b> При |<i>q</i>| &lt; 1 сумма равна первому члену, делённому на 1 − <i>q</i>.',
      dif: '<b>Теорема о почленном дифференцировании.</b> Степенной ряд внутри интервала сходимости можно почленно дифференцировать.',
      exp: '<b>Ряд Маклорена.</b> <i>e<sup>x</sup></i> = ∑ <i>x<sup>n</sup></i>/<i>n</i>! (сумма от <i>n</i> = 0) при всех <i>x</i>.',
      log: '<b>Ряд Маклорена.</b> ln(1 − <i>x</i>) = −∑ <i>x<sup>n</sup></i>/<i>n</i> (сумма от <i>n</i> = 1) при −1 ≤ <i>x</i> &lt; 1.',
      atn: '<b>Ряд Маклорена.</b> arctg <i>x</i> = ∑ (−1)<sup><i>n</i></sup><i>x</i><sup>2<i>n</i>+1</sup>/(2<i>n</i> + 1) (сумма от <i>n</i> = 0) при |<i>x</i>| ≤ 1.',
      eul: '<b>Известный результат Эйлера.</b> ∑ 1/<i>n</i>² = π²/6, ∑ 1/<i>n</i>⁴ = π⁴/90. Доказывается через ряды Фурье, в 1 курсе на него ссылаются как на готовый факт.',
      irm: '<b>Оценка остатка разностями.</b> По теореме Лагранжа для <i>f</i>(<i>x</i>) = <i>x</i><sup>1−<i>s</i></sup> при <i>s</i> &gt; 1: 1/<i>n<sup>s</sup></i> ≤ (1/(<i>n</i> − 1)<sup><i>s</i>−1</sup> − 1/<i>n</i><sup><i>s</i>−1</sup>)/(<i>s</i> − 1). Складываем с номера <i>N</i> + 1: соседние сокращаются, поэтому остаток ∑ 1/<i>n<sup>s</sup></i> не больше 1/((<i>s</i> − 1)<i>N</i><sup><i>s</i>−1</sup>).',
      sin: '<b>Ряды Маклорена.</b> sin <i>x</i> = ∑ (−1)<sup><i>n</i></sup><i>x</i><sup>2<i>n</i>+1</sup>/(2<i>n</i> + 1)!, cos <i>x</i> = ∑ (−1)<sup><i>n</i></sup><i>x</i><sup>2<i>n</i></sup>/(2<i>n</i>)! (суммы от <i>n</i> = 0) при всех <i>x</i>.',
      shh: '<b>Ряды Маклорена.</b> sh <i>x</i> = ∑ <i>x</i><sup>2<i>n</i>+1</sup>/(2<i>n</i> + 1)!, ch <i>x</i> = ∑ <i>x</i><sup>2<i>n</i></sup>/(2<i>n</i>)! (суммы от <i>n</i> = 0) при всех <i>x</i>.',
      ath: '<b>Из ряда Маклорена для логарифма:</b> ½·ln((1 + <i>x</i>)/(1 − <i>x</i>)) = ∑ <i>x</i><sup>2<i>n</i>+1</sup>/(2<i>n</i> + 1) (сумма от <i>n</i> = 0) при |<i>x</i>| &lt; 1.',
      cnt: '<b>Непрерывность суммы.</b> Если ряд из непрерывных функций сходится равномерно на отрезке, то его сумма непрерывна на этом отрезке.',
      krk: '<b>Критерий Коши.</b> Ряд сходится тогда и только тогда, когда для любого <i>ε</i> &gt; 0 найдётся номер <i>N</i> такой, что при всех <i>n</i> &gt; <i>N</i> и всех <i>p</i> ≥ 1 выполнено |<i>a</i><sub><i>n</i>+1</sub> + … + <i>a</i><sub><i>n</i>+<i>p</i></sub>| &lt; <i>ε</i>.',
      krn: '<b>Отрицание критерия Коши.</b> Ряд расходится тогда и только тогда, когда найдётся <i>ε</i><sub>0</sub> &gt; 0 такое, что для любого <i>N</i> есть <i>n</i> &gt; <i>N</i> и <i>p</i> ≥ 1, при которых |<i>a</i><sub><i>n</i>+1</sub> + … + <i>a</i><sub><i>n</i>+<i>p</i></sub>| ≥ <i>ε</i><sub>0</sub>.',
      kpo: '<b>Критерий для положительных рядов.</b> Ряд с <i>a<sub>n</sub></i> ≥ 0 сходится тогда и только тогда, когда его частичные суммы ограничены сверху.',
      grm: '<b>Оценка остатка прогрессией.</b> Остаток не больше суммы геометрического ряда, который его мажорирует.'
    };
    Object.assign(TH, TH2);
    const alt1 = '(−1)<sup><i>n</i></sup>';
    // сумма слагаемого t·σⁿ, n ≥ n0; σ = −1, если sg
    function sumTerm(t, sg, n0, sym) {
      let c = ONE, Q = sg ? MONE : ONE, P = ONE, fk = null, pw = null; const x = [];
      for (const f of factorsOf(joinExp(pwS(S(t))))) {
        if (!hasX(f)) { c = S(MUL([c, f])); continue; } const [b, e] = baseExp(f);
        if (isExpF(f)) { const w = f.t === 'pow' && !hasX(f.e) ? { b: f.b.b, e: S(MUL([f.b.e, f.e])) } : { b: f.t === 'pow' ? f.b : CE, e: f.u || f.e }, l = linear(S(expandAll(w.e))); if (!l) return null; Q = S(MUL([Q, POW(w.b, l.a)])); c = S(MUL([c, POW(w.b, l.b)])); continue; }
        if (b.t === 'fn' && b.f === 'fact' && isVal(e, -1) && !fk) { const l = linear(S(expandAll(b.u))); if (!l || !isVal(l.a, 1) || !isInt(l.b)) return null; fk = l.b; continue; }
        if (polyCoeffs(b) && isInt(e) && e.p > 0n) { P = S(expandAll(MUL([P, f]))); continue; }
        if (isInt(e) && e.p < 0n && (b.t === 'var' || linear(b)) && !pw) { pw = { l: b.t === 'var' ? { a: ONE, b: ZERO } : linear(b), m: -e.p }; continue; } return null; }
      const pc = polyCoeffs(P) || [P], D = pc.length - 1, qv = sym ? 0.3 : nv(Q), QH = R(nice(Q)), one = S(ADD([ONE, MUL([MONE, Q])])), pre = (g0, from) => { const o = []; for (let k = from; k < n0; k++) o.push(MUL([MONE, g0(N(BigInt(k)))])); return o; };
      const Qp = k => S(POW(Q, k)), rows = [], h = [];
      if (!fk && !pw) {
        if (sym ? key(Q) === key(ONE) : Math.abs(qv) >= 1 - 1e-12) return null; if (D > 3) return null;
        const L = [POW(one, MONE), MUL([Q, POW(one, N(-2))]), MUL([Q, ADD([ONE, Q]), POW(one, N(-3))]), MUL([Q, ADD([ONE, MUL([N(4), Q]), POW(Q, N(2))]), POW(one, N(-4))])];
        if (D === 0) { const first = nice(S(MUL([c, pc[0], Qp(N(BigInt(n0)))]))), V = nice(S(MUL([first, POW(one, MONE)]))); return { V, th: ['gsm'], rows: ['<i>q</i> = ' + QH + (sym ? '' : ', |<i>q</i>|' + LT + '1') + ', первый член ' + R(first), 'сумма = ' + frac(R(first), '1 − ' + (nv(Q) < 0 || S(Q).t === 'add' ? par(QH) : QH)) + ' = ' + R(V)] }; }
        const V = nice(S(MUL([c, ADD(pc.map((p, k) => MUL([p, L[k]])).concat(pre(k => MUL([subs(P, k), Qp(k)]), 0)))]))); const F = ['∑ <i>x<sup>n</sup></i> = ' + frac('1', '1 − <i>x</i>'), '∑ <i>n x<sup>n</sup></i> = <i>x</i>·(∑ <i>x<sup>n</sup></i>)′ = ' + frac('<i>x</i>', '(1 − <i>x</i>)<sup>2</sup>'), '∑ <i>n</i><sup>2</sup><i>x<sup>n</sup></i> = ' + frac('<i>x</i>(1 + <i>x</i>)', '(1 − <i>x</i>)<sup>3</sup>'), '∑ <i>n</i><sup>3</sup><i>x<sup>n</sup></i> = ' + frac('<i>x</i>(1 + 4<i>x</i> + <i>x</i><sup>2</sup>)', '(1 − <i>x</i>)<sup>4</sup>')];
        return { V, th: ['dif'], rows: ['при |<i>x</i>| &lt; 1, суммы от <i>n</i> = 0:'].concat(F.slice(0, D + 1), [(sym ? '' : 'берём <i>x</i> = ' + QH + ', |<i>x</i>|' + LT + '1') + (pc.filter(p => !isVal(p, 0)).length > 1 ? (sym ? '' : ', ') + 'складываем: ' + pc.map((p, k) => isVal(p, 0) ? null : (isVal(p, 1) && k ? '' : R(p)) + (k ? '∑ <i>n</i>' + (k > 1 ? '<sup>' + k + '</sup>' : '') + '<i>x<sup>n</sup></i>' : '∑ <i>x<sup>n</sup></i>')).filter(Boolean).reverse().join(' + ') : ''), n0 > 1 || n0 === 1 && !isVal(pc[0], 0) ? 'вычитаем члены с <i>n</i>' + LT + n0 : '', 'сумма = ' + R(V)].filter(Boolean)) };
      }
      if (fk && !pw) {
        const k = Number(fk.p); if (k !== 0 && D > 0 || D > 2) return null; const eQ = FN('exp', Q);
        if (k === 0) { const L = [eQ, MUL([Q, eQ]), MUL([ADD([Q, POW(Q, N(2))]), eQ])], V = nice(S(MUL([c, ADD(pc.map((p, j) => MUL([p, L[j]])).concat(pre(j => MUL([subs(P, j), Qp(j), POW(N(fact(j.p)), MONE)]), 0)))]))); return { V, th: ['exp'], rows: [(sym ? '' : 'берём <i>x</i> = ' + QH + ': ') + '∑ ' + (sym ? '' : '') + '<i>x<sup>n</sup></i>/<i>n</i>! = <i>e<sup>x</sup></i>' + (sym ? '' : ' = ' + R(nice(S(eQ))))].concat(D > 0 ? ['∑ <i>n x<sup>n</sup></i>/<i>n</i>! = <i>x</i>(<i>e<sup>x</sup></i>)′ = <i>x e<sup>x</sup></i>'] : [], D > 1 ? ['∑ <i>n</i><sup>2</sup><i>x<sup>n</sup></i>/<i>n</i>! = <i>x</i>(<i>x e<sup>x</sup></i>)′ = (<i>x</i> + <i>x</i><sup>2</sup>)<i>e<sup>x</sup></i>'] : [], n0 > 0 ? ['вычитаем члены с <i>n</i>' + LT + n0] : [], ['сумма = ' + R(V)]) }; }
        const s = []; for (let j = 0; j < k + n0; j++) s.push(MUL([MONE, Qp(N(BigInt(j))), POW(N(fact(BigInt(j))), MONE)])); const V = nice(S(MUL([c, pc[0], Qp(N(BigInt(-k))), ADD([eQ].concat(s))]))); return { V, th: ['exp'], rows: ['сдвигаем номер: <i>m</i> = <i>n</i> + ' + k, 'из суммы для <i>e<sup>x</sup></i> при <i>x</i> = ' + QH + ' убираем члены с <i>m</i>' + LT + (k + n0), 'сумма = ' + R(V)] };
      }
      if (pw && !fk && D === 0) {
        const C = S(MUL([c, pc[0]])), sh = pw.l; if (isVal(sh.a, 1) && isInt(sh.b) && sh.b.p >= 0n && pw.m === 1n && (sym || Math.abs(qv - 1) > 1e-12 && Math.abs(qv) <= 1 + 1e-12)) {
          const k = Number(sh.b.p), s = []; for (let j = 1; j < k + n0; j++) s.push(MUL([MONE, Qp(N(BigInt(j))), N(1, BigInt(j))])); const V = nice(S(MUL([C, Qp(N(BigInt(-k))), ADD([MUL([MONE, FN('ln', one)])].concat(s))]))); return { V, th: ['log'], rows: [k ? 'сдвигаем номер: <i>m</i> = <i>n</i> + ' + k : '', (sym ? '' : 'берём <i>x</i> = ' + QH + ': ') + '∑ <i>x<sup>n</sup></i>/<i>n</i> = −ln(1 − <i>x</i>)' + (sym ? '' : ' = ' + R(nice(S(MUL([MONE, FN('ln', one)]))))), k + n0 > 1 ? 'вычитаем первые члены' : '', 'сумма = ' + R(V)].filter(Boolean) }; }
        if (!sym && sh.b.p === 0n && isVal(sh.a, 1) && (pw.m === 2n || pw.m === 4n) && Math.abs(Math.abs(qv) - 1) < 1e-12) { const base = pw.m === 2n ? MUL([N(1, 6), POW(CPI, N(2))]) : MUL([N(1, 90), POW(CPI, N(4))]), full = qv > 0 ? base : MUL([S(ADD([N(1, pw.m === 2n ? 2 : 8), MONE])), base]), s = []; for (let j = 1; j < n0; j++) s.push(MUL([MONE, POW(Q, N(BigInt(j))), N(1, BigInt(j) ** pw.m)])); const V = S(MUL([C, ADD([full].concat(s))])); return { V: s.length ? S(expandAll(V)) : V, th: ['eul'], rows: (qv < 0 ? ['∑ (−1)<sup><i>n</i></sup>/<i>n</i><sup>' + pw.m + '</sup> = 2∑ 1/(2<i>n</i>)<sup>' + pw.m + '</sup> − ∑ 1/<i>n</i><sup>' + pw.m + '</sup>'] : []).concat(n0 > 1 ? ['вычитаем члены с <i>n</i>' + LT + n0] : [], ['сумма = ' + R(V)]) }; }
        if (!sym && isVal(sh.a, 2) && isInt(sh.b) && sh.b.p % 2n !== 0n && pw.m === 1n && Math.abs(qv + 1) < 1e-12) { const k = Number((sh.b.p - 1n) / 2n), s = []; if (k + n0 < 0) return null; for (let j = 0; j < k + n0; j++) s.push(N(j % 2 ? 1 : -1, 2 * j + 1)); const V = S(expandAll(S(MUL([C, k % 2 ? MONE : ONE, ADD([MUL([N(1, 4), CPI])].concat(s))])))); return { V, th: ['atn'], rows: ['берём <i>x</i> = 1: ∑ (−1)<sup><i>n</i></sup>/(2<i>n</i> + 1) = arctg 1 = π/4', k ? 'сдвигаем номер на ' + Math.abs(k) + (Math.abs(k) % 2 ? ', знак меняется' : '') : '', k + n0 > 0 ? 'вычитаем первые члены' : '', 'сумма = ' + R(V)].filter(Boolean) }; }
      }
      return null;
    }
    const rootsM = c => { const o = []; let p = c, g0 = 0; while (deg(p) > 0 && g0++ < 12) { const r = [...new Map(rationalRoots(p).map(z => [key(z), z])).values()]; if (!r.length) break; for (const z of r) { p = polyDiv(p, [nneg(z), ONE]).q; o.push(z); } } return o; };
    function telescope(f, n0) {                // S_N точно → { rows, V }
      f = S(f); const t0 = N(BigInt(n0)), NI = '<i>N</i>', hN = z => hn(z).replace(/<i>n<\/i>/g, NI);
      const tel = (T1, pre) => { const Z = shift1(T1), okT = [7.3, 19.1, 33.7].every(z => Math.abs(ev(S(ADD([T1, MUL([MONE, Z]), MUL([MONE, f])])), z)) < 1e-10 * Math.max(1e-3, Math.abs(ev(T1, z)))); if (!okT) return null;
        const a0 = S(subs(T1, t0)), v = val(Z, CN); if (!v || v.k === 'dne' || !isFinite(nv(a0))) return null; const s = splitSign(S(MUL([MONE, Z]))), a1 = nice(a0), sn = (isZ(a0) ? (s.neg ? '−' : '') : R(a1) + (s.neg ? ' − ' : ' + ')) + hN(s.body), T0 = '<i>T<sub>n</sub></i>', V = v.k === 'num' ? { k: 'num', c: nice(S(ADD([a0, MUL([MONE, v.c])]))) } : { k: 'inf', s: -v.s };
        return { rows: (pre || []).concat(['обозначим ' + T0 + ' = ' + hn(T1) + ', тогда ' + an + ' = ' + T0 + ' − <i>T</i><sub><i>n</i>+1</sub>', '<i>S<sub>N</sub></i> = (<i>T</i><sub>' + n0 + '</sub> − <i>T</i><sub>' + (n0 + 1) + '</sub>) + (<i>T</i><sub>' + (n0 + 1) + '</sub> − <i>T</i><sub>' + (n0 + 2) + '</sub>) + … + (<i>T<sub>N</sub></i> − <i>T</i><sub><i>N</i>+1</sub>) = <i>T</i><sub>' + n0 + '</sub> − <i>T</i><sub><i>N</i>+1</sub>', '<i>S<sub>N</sub></i> = ' + sn]), V }; };
      if (f.t === 'add' && f.a.length === 2) for (const q of f.a) { const z = shift1(q); if ([7.3, 19.1, 33.7].every(w => Math.abs(ev(S(ADD([f, MUL([MONE, q]), z])), w)) < 1e-11 * Math.max(1, Math.abs(ev(q, w))))) { const r = tel(q); if (r) return r; } }
      const [kf, bf] = splitCoef(f), pR = q => polyCoeffs(S(q)), rat2 = q => { try { const t = together(S(q)), P = pR(S(expandAll(S(MUL(t.nf.concat([ONE])))))), Q = pR(S(expandAll(S(MUL(t.df.concat([ONE])))))); return P && Q ? { P, Q } : null; } catch (e) { return null; } };
      if (bf && bf.t === 'fn' && bf.f === 'arctan') { const r = rat2(bf.u); if (r && deg(r.P) === 0 && deg(r.Q) === 2) { const c = r.Q.map(z => ndiv(z, r.P[0])), a = c[2], b = nmul(nadd(c[1], nneg(a)), HALF); if (a.p > 0n && key(S(nmul(a, c[0]))) === key(S(nadd(ONE, nmul(b, nadd(a, b)))))) { const A = S(ADD([MUL([a, X]), b])), A1 = S(expandAll(shift1(A))), z = tel(S(MUL([MONE, kf, FN('arctan', A)])), ['arctg <i>α</i> − arctg <i>β</i> = arctg ' + frac('<i>α</i> − <i>β</i>', '1 + <i>αβ</i>') + ' ' + hint('при <i>αβ</i> &gt; −1'), 'при <i>α</i> = ' + hn(A1) + ', <i>β</i> = ' + hn(A) + ' справа как раз ' + hn(bf)]); if (z) return z; } } }
      if (bf && bf.t === 'fn' && bf.f === 'ln') { const r = rat2(bf.u); if (r && nval(r.P[deg(r.P)]) === nval(r.Q[deg(r.Q)]) && deg(r.P) === deg(r.Q) && deg(r.P) > 0 && deg(r.P) < 5) { const a = rootsM(r.P), b = rootsM(r.Q); if (a.length === deg(r.P) && b.length === deg(r.Q)) { const all = a.concat(b).map(nneg).sort(rc), b0 = all[0]; if (all.every(z => isInt(nadd(z, nneg(b0)))) && nval(b0) + n0 > 0) { const top = Number(nadd(all[all.length - 1], nneg(b0)).p), cnt = (l, z) => l.filter(q => key(nneg(q)) === key(z)).length; let c = 0; const fT = []; for (let j = 0; j < top; j++) { const z = nadd(b0, N(BigInt(j))); c += cnt(a, z) - cnt(b, z); if (c) fT.push(POW(ADD([X, z]), N(c))); } if (fT.length) { const z = tel(S(MUL([kf, FN('ln', MUL(fT))])), ['разбиваем логарифм частного на разность']); if (z) return z; } } } } }
      { const r = rat2(f); if (r) { const rs = rootsM(r.Q), ds = [...new Map(rs.map(z => [key(z), z])).values()].sort(rc); if (rs.length === deg(r.Q) && ds.length === 2 && rs.length > 2 && isVal(nadd(ds[1], nneg(ds[0])), 1) && rs.filter(z => key(z) === key(ds[0])).length * 2 === rs.length && nval(ds[1]) < n0) { const m = rs.length / 2, T0 = S(POW(ADD([X, nneg(ds[1])]), N(-m))), D0 = S(ADD([T0, MUL([MONE, shift1(T0)])])), v1 = ev(f, 7) / ev(D0, 7), c = recog(v1); if (c) { const z = tel(S(MUL([c, T0]))); if (z) return z; } } } }
      let tg; try { tg = together(f); } catch (e) { return null; } if (tg.nf.concat(tg.df).some(q => !polyCoeffs(S(q)))) return null; const P = polyCoeffs(S(expandAll(S(MUL(tg.nf.concat([ONE])))))), Qq = polyCoeffs(S(expandAll(S(MUL(tg.df.concat([ONE])))))); if (!P || !Qq || deg(Qq) < 2 || deg(Qq) > 4 || deg(P) > deg(Qq) - 2) return null; const rs = rationalRoots(Qq); if (new Set(rs.map(key)).size !== deg(Qq)) return null;
      const dQ = S(diff(polyNode(Qq))), Tt = [...new Map(rs.map(r => [key(r), r])).values()].map(r => ({ r: nneg(r), A: ndiv(S(polyEval(P, r)), S(subs(dQ, r))) })).sort((a, b) => rc(a.r, b.r)), r0 = Tt[0].r, rm = Tt[Tt.length - 1].r; if (Tt.some(t => !isInt(nadd(t.r, nneg(r0)))) || nval(r0) + n0 <= 0) return null;
      let c = ZERO; const tail = new Map(); Tt.forEach(t => { const k = Number(nadd(t.r, nneg(r0)).p), kk = Number(nadd(rm, nneg(t.r)).p); for (let j = 0; j < k; j++) c = nadd(c, nmul(nneg(t.A), ndiv(ONE, nadd(nadd(t0, r0), N(BigInt(j)))))); for (let j = 1; j <= kk; j++) { const z = nadd(t.r, N(BigInt(j))), q = key(z), o = tail.get(q) || { z, a: ZERO }; o.a = nadd(o.a, nneg(t.A)); tail.set(q, o); } });
      const tl = [...tail.values()].filter(o => o.a.p !== 0n).sort((a, b) => rc(a.z, b.z)).map(o => { const s = splitSign(S(MUL([o.a, POW(ADD([X, o.z]), MONE)]))); return { neg: s.neg, h: hN(s.body) }; }), pf = signed(Tt.filter(t => t.A.p !== 0n).sort((a, b) => (a.A.p < 0n ? 1 : 0) - (b.A.p < 0n ? 1 : 0)).map(t => { const z = splitSign(S(MUL([t.A, POW(ADD([X, t.r]), MONE)]))); return { neg: z.neg, h: hn(z.body) }; }));
      return { rows: ['раскладываем на простейшие: ' + hn(f) + ' = ' + pf, 'складываем от ' + n0 + ' до <i>N</i>: одинаковые дроби сокращаются', '<i>S<sub>N</sub></i> = ' + signed([{ neg: c.p < 0n, h: R(c.p < 0n ? nneg(c) : c) }].concat(tl))], V: { k: 'num', c } };
    }
    function prS(V) {                          // −ln(1/2) → ln 2,  1/(e(1 − 1/e)) → 1/(e − 1)
      const go = n => { n = S(n); if (n.t === 'fn' && n.f === 'ln' && isNum(S(n.u)) && S(n.u).p > 0n && S(n.u).q > S(n.u).p) { const u = S(n.u); return S(MUL([MONE, FN('ln', N(u.q, u.p))])); } if (n.a) return S({ t: n.t, a: n.a.map(go) }); return n; }; let best = go(V); const v = nv(V); try { const e2 = n => { if (n.t === 'const' && n.name === 'e') return X; if (n.t === 'fn' && n.f === 'exp' && isInt(S(n.u))) return POW(X, S(n.u)); if (n.a) return S({ t: n.t, a: n.a.map(e2) }); if (n.t === 'pow') return S(POW(e2(n.b), e2(n.e))); return n; }, z = S(e2(best)); if (hasX(z)) { const nf = niceFrac(z, true).node; if (!has(nf, y => y.t === 'const' && y.name === 'e')) { const w = S(subs(nf, FN('exp', ONE))); if (Math.abs(nv(w) - v) < 1e-10 * Math.max(1, Math.abs(v)) && R(w).length < R(best).length) best = w; } } } catch (e) {} return Math.abs(nv(best) - v) < 1e-9 * Math.max(1, Math.abs(v)) ? best : V;
    }
    function numSum(f, n0) { let s = 0; for (let k = n0; k < n0 + 200000; k++) { const v = ev(f, k); if (!isFinite(v)) break; s += v; if (Math.abs(v) < 1e-17 && k > n0 + 40) break; } return s; }
    function sumExact(f, A, B, n0) {
      const chk1 = V => { const s = numSum(f, n0), v = nv(V); return Math.abs(s - v) < 2e-2 * Math.max(0.05, Math.abs(v)); }; const isRat = q => { try { const t = together(q); return t.nf.concat(t.df).every(z => polyCoeffs(S(z))); } catch (e) { return false; } };
      if (!B) { const t = telescope(f, n0); if (t && t.V.k === 'num' && chk1(t.V.c)) { const p1 = prS(t.V.c); return { V: p1, steps: [{ cap: 'Частичная сумма', h: [th('def')].concat(t.rows) }, { cap: 'Предел частичных сумм', h: ['<i>S</i> = lim <i>S<sub>N</sub></i> = ' + R(t.V.c) + (R(p1) !== R(t.V.c) ? ' = ' + R(p1) : '')] }] }; } }
      const list = []; const push = (g0, sg) => { if (!g0 || isZ(g0) && !hasX(g0)) return; let z = S(g0); const w = sumTerm(z, sg, n0) || sumNum(z, sg, n0); if (w) { list.push({ t: z, sg, w }); return; } let e = z; try { e = S(expandAll(pwS(z))); } catch (x) {} const ts = termsOf(e).map(q => joinExp(q)), rat = ts.filter(isRat), ot = ts.filter(q => !isRat(q)); if (ts.length < 2) throw NO('sum'); if (rat.length && !sg) { const R0 = S(ADD(rat)), tq = telescope(R0, n0); if (tq && tq.V.k === 'num') { list.push({ t: R0, sg, w: { V: tq.V.c, th: ['def'], rows: tq.rows.concat(['<i>S</i> = lim <i>S<sub>N</sub></i> = ' + R(tq.V.c)]) } }); rat.length = 0; } } ot.concat(rat).forEach(q => { const w2 = sumTerm(q, sg, n0) || sumNum(q, sg, n0); if (!w2) throw NO('sum'); list.push({ t: q, sg, w: w2 }); }); };
      try { if (!B || !isZ(A) || hasX(A)) push(B ? A : f, false); if (B) push(B, true); } catch (e) { if (!e.no && !e.lim) throw e; return null; } if (!list.length) return null;
      const V = prS(nice(S(ADD(list.map(z => z.w.V))))); list.forEach(z => { const h = R(z.w.V), w = R(prS(z.w.V)); if (h !== w && z.w.rows.length && z.w.rows[z.w.rows.length - 1].endsWith(h)) z.w.rows[z.w.rows.length - 1] += ' = ' + w; z.w.V = prS(z.w.V); }); if (!isFinite(nv(V)) || !chk1(V)) return null; const st = [], hh = z => (z.sg ? alt1 + DOT : '') + (S(z.t).t === 'add' || z.sg && /^−/.test(hn(z.t)) ? par(hn(z.t)) : hn(z.t));
      if (list.length > 1) st.push({ cap: 'Разбиваем на сходящиеся ряды', h: [th('lin'), an + ' = ' + list.map(hh).join(' + ')] }); list.forEach((z, i) => st.push({ cap: list.length > 1 ? 'Ряд ' + (i + 1) : 'Находим сумму', h: z.w.th.map(th).concat([(list.length > 1 ? 'слагаемое' : an) + ' = ' + hh(z)], z.w.rows) })); if (list.length > 1) st.push({ cap: 'Складываем', h: ['<i>S</i> = ' + signed(list.map(z => { const s = splitSign(S(z.w.V)); return { neg: s.neg, h: R(s.body) }; })) + ' = ' + R(V)] }); return { V, steps: st };
    }
    /* ---- сам ряд ---- */
    const big5 = v => { const a = Math.abs(v); if (a < 1e7 && a > 1e-3 || a === 0) return fmtN(v, 5); const e = Math.floor(Math.log10(a)); return fmtN(v / Math.pow(10, e), 4) + '·10<sup>' + String(e).replace('-', '−') + '</sup>'; };
    function series(f0, start, tol, opt) {
      opt = opt || {}; if (!opt.sub) { VC = new Map(); LC.clear(); GD = 0; } let f = foldEv(S(f0)); const f00 = f; start = start === undefined ? 1 : start; if (has(f, q => q.t === 'const' && q.name === 'Y')) { let e1 = null; try { return powSer(f, start); } catch (e) { if (DBG.on) console.log('powSer', e.message); e1 = e; } VC = new Map(); LC.clear(); void e1; let ns = start; for (let k = start; k < start + 30; k++) { const g1 = S(replaceKey(f, 'Y', X)); void g1; if ([N(31, 100), N(-23, 100), N(17, 10)].every(z => !isFinite(evalNode(S(replaceKey(f, 'Y', z)), k)))) ns = k + 1; } return funSer(f, ns); } if (isVal(f, 0)) throw new Error('Все члены равны 0'); const cstF = !hasX(f);
      const okA = k => { const v = ev(f, k); return isFinite(v) || v === Infinity && hasFact(f) || isNaN(v) && (k > 100 && hasPowX(f) || k > 20 && hasFact(f)); }; let n0 = start, last = -1; for (let k = start; k < start + 60; k++) if (!okA(k)) last = k; if (last >= 0) n0 = last + 1; NST = n0; const pre = last >= 0 ? [{ cap: 'Начало ряда', h: [an + ' не определён при ' + nI + ' = ' + last + ' ⇒ начинаем с ' + nI + ' = ' + n0, th('fin')] }] : [];
      if (!cstF) { const rd = reduceTrig(f); if (rd) { pre.push(...rd.steps); f = rd.f; if (!hasX(f)) f = S(f); pre.push({ cap: 'Общий член', h: [an + ' = ' + hn(f)] }); } }
      let OS = null; if (!cstF && hasOsc(f)) { OS = oscSer(f, n0); const posT = factorsOf(f).filter(hasOsc).every(z => { const w = ival(z); return w && nv(w.lo) > 1e-12; }); if (!OS && !posT) { const dr = dropOsc(f); if (dr) { const s1 = series(dr.m, n0, tol, { sub: true, lite: true }), c1 = s1.items.find(z => z.id === 'conv'), D = '<i>r<sub>n</sub></i>', vv = '<i>v<sub>n</sub></i>', G = bForm(dr.b), rr = posAuto(G, mod(D)); if (rr && rr.conv) { const strip = z => z.steps.filter(q => !q.ans).map(q => { const w = h => /^<span class="th">/.test(h) ? h : h.replace(/<i>a<sub>n/g, '<i>v<sub>n'); return Object.assign({}, q, { cap: w(q.cap), h: q.h.map(w) }); }), head = [{ cap: 'Выделяем главную часть', h: [th('lin'), an + ' = ' + vv + ' + ' + D, vv + ' = ' + hn(dr.m), D + ' = ' + hn(dr.d)] }, { cap: 'Остаток ' + SUM(D), h: uniq(dr.b.rows).concat([mod(D) + LE + hn(G) + suf(dr.b.n0)]) }, ...posAuto(G, bn).steps, { cap: 'Вывод про остаток', h: [th('cmp'), SUM(D) + ' сходится абсолютно'] }, { cap: 'Ряд ' + SUM(vv), h: [vv + ' = ' + hn(dr.m)] }]; const ab = s1.items.find(z => z.id === 'abs'); OS = { drop: true, conv: s1.conv, abs: s1.abs, tags: s1.tags, steps: head.concat(strip(c1), [{ cap: 'Вывод', h: [SUM(vv) + (s1.conv ? ' сходится' : ' расходится') + ', ' + SUM(D) + ' сходится ⇒ исходный ряд ' + (s1.conv ? 'сходится' : 'расходится')] }]), stepsM: ab && s1.conv ? [{ cap: s1.abs ? 'Абсолютная сходимость' : 'Почему не абсолютно', h: [s1.abs ? 'оба ряда сходятся абсолютно' : 'остаток сходится абсолютно ⇒ всё решает ряд ' + SUM(mod(vv))] }].concat(s1.abs ? [] : strip({ steps: s1.modS || ab.steps })) : null }; } } } }
      const sgF = cstF ? null : factorsOf(f).find(z => z.t === 'pow' && isVal(z.b, -1) && polyCoeffs(S(expandAll(z.e))) && deg(polyCoeffs(S(expandAll(z.e)))) > 1), sp = cstF || sgF || OS ? { A: f, B: null } : altSplit(f), A = sp.A, B = sp.B; const signN = g0 => { g0 = S(g0); if (!hasX(g0)) return Math.sign(nv(g0)); if (posP(g0)) return 1; if (posP(S(MUL([MONE, g0])))) return -1; const v = lead(g0, CN); if (v && !v.sides) { const L = valueInf(g0); if (L && L.L) return Math.sign(nv(L.L.c)); } const iv = ival(g0); if (iv) return nv(iv.lo) >= 0 ? 1 : nv(iv.hi) <= 0 ? -1 : 0; const tr = factorsOf(g0).filter(q => ival(q) && hasX(q)); if (tr.length) { const w = ival(S(MUL(tr))), r = S(MUL(factorsOf(g0).filter(q => !tr.includes(q)).concat([ONE]))); if (w && nv(w.lo) >= 0) return signN(r); if (w && nv(w.hi) <= 0) return -signN(r); return 0; } return 0; };
      let type, q; if (OS) { type = 'osc'; q = null; } else if (B && isZ(A)) { type = 'alt'; const s = signN(B); if (!s) throw new Error('Не умею исследовать этот ряд'); q = s < 0 ? S(MUL([MONE, B])) : B; } else if (B) type = 'mix'; else if (sgF) { type = 'osc'; q = S(MUL(factorsOf(f).filter(z => z !== sgF).concat([ONE]))); if (hasX(q) ? signN(q) < 0 : nv(q) < 0) q = S(MUL([MONE, q])); } else { const s = signN(A); type = s > 0 ? 'pos' : s < 0 ? 'neg' : 'osc'; q = s < 0 ? S(MUL([MONE, A])) : A; }
      const memo = {}, once = (k, fn) => k in memo ? memo[k] : memo[k] = fn(), mods = () => once('mods', () => posAuto(q, type === 'pos' ? an : type === 'neg' ? bn : aN));
      const bad = () => { throw new Error('Не умею исследовать этот ряд'); };
      const sfx = (() => { if (!q || !hasX(q)) return ''; const p = posP(q); return p ? (p.m > n0 ? suf(p.m) : '') : ' с некоторого номера'; })(), eqMod = [{ cap: 'Ряд из модулей', h: [aN + ' = ' + (q ? hn(q) + sfx : '')] }];
      const altR = () => once('altR', () => altTry(q, n0));
      const sq1 = () => { const fs = factorsOf(S(q)), z = fs.find(w => { const b = w.t === 'pow' && isVal(w.e, 2) ? w.b : w.t === 'fn' && w.f === 'abs' ? w.u : null; return b && b.t === 'fn' && (b.f === 'sin' || b.f === 'cos'); }); if (!z) return null; const g0 = S(MUL(fs.filter(w => w !== z).concat([ONE]))), pw = z.t === 'pow', tr = pw ? z.b : z.u, d1 = S(diff(tr.u)); if (!hasX(g0) || hasX(d1) || Math.abs(Math.sin(nv(d1))) < 1e-9) return null; const r = posAuto(g0, bn), V = val(g0, CN), d = decP(g0, bn), sn = tr.f === 'sin' ? 'sin' : 'cos', sg1 = tr.f === 'sin' ? ' − ' : ' + ', two = hn(S(MUL([N(2), tr.u]))); if (!r || r.conv || !isC0(V) || !d) return null; const uu = '<i>u<sub>n</sub></i>', vv = '<i>v<sub>n</sub></i>', hf = hn(S(d1)), E = frac(bn, '2') + sg1 + frac(bn + ' cos ' + par(two), '2');
        return { ok: true, conv: false, tag: pw ? 'свойство рядов' : 'признак сравнения', tag2: 'признак Дирихле', steps: [{ cap: 'Понижаем степень', h: [bn + ' = ' + hn(g0), pw ? hn(z) + ' = ' + frac('1' + sg1 + 'cos ' + par(two), '2') : hn(z) + GE + sn + '²' + par(hn(tr.u)) + ' = ' + frac('1' + sg1 + 'cos ' + par(two), '2') + ' ' + hint('так как |' + sn + ' <i>u</i>| ≤ 1'), an + (pw ? ' = ' : GE) + E] }, { cap: 'Первый ряд ' + SUM(bn), h: [bn + ' = ' + hn(g0)] }, ...r.steps, { cap: 'Второй ряд ' + SUM(bn + ' cos ' + par(two)), h: [th('dir'), 'частичные суммы косинусов ограничены: |' + SUM('cos ' + par(two)) + '|' + LE + frac('1', '|sin ' + par(hf) + '|')].concat(d.rows, [bn + ' → 0 ⇒ по признаку Дирихле ряд сходится']) }, { cap: 'Вывод', h: [th('lin'), pw ? 'расходящийся ряд плюс сходящийся ⇒ ряд расходится' : 'меньший ряд расходится ⇒ по признаку сравнения расходится и наш ряд'].concat(pw ? [] : [th('cmp')]) }] }; };
      const lei = () => once('lei', () => T.lei(q, n0)), out = [];
      // частные случаи с sin n
      const per = () => {
        const V = val(q, CN), hd = { cap: 'Ряд из модулей', h: ['|' + hn(sgF) + '| = 1 ⇒ ' + aN + ' = ' + hn(q)] }; if (!isC0(V)) { const r = T.nec(q, aN); return { conv: false, abs: false, tags: ['необходимый признак'], steps: [hd, ...r.steps, { cap: 'Для самого ряда', h: [aN + ' не стремится к 0 ⇒ и ' + an + ' не стремится к 0 ⇒ ряд расходится'] }] }; }
        const r = posAuto(q, aN); if (!r) return null; if (r.conv) return { conv: true, abs: true, tags: [r.tag, 'теорема об абсолютной сходимости'], steps: [hd, ...r.steps, { cap: 'Вывод', h: [th('abs'), '⇒ ряд сходится, причём абсолютно'] }] };
        const sq = []; for (let j = 0; j < 8; j++) { const e = Math.round(ev(sgF.e, n0 + j)); sq.push(e % 2 === 0 ? 1 : -1); } if (!sq.slice(0, 4).every((z, j) => z === sq[j + 4]) || sq.slice(0, 4).reduce((a, b) => a + b, 0) !== 0 || deg(polyCoeffs(S(expandAll(sgF.e)))) > 2) return null; const d = decP(q, bn); if (!d) return null; let s = 0, mx = 0; for (const z of sq) { s += z; mx = Math.max(mx, Math.abs(s)); } const l = limSteps(q);
        return { conv: true, abs: false, tags: ['признак Дирихле'], tagsM: [r.tag], stepsM: [hd, ...r.steps, { cap: 'Вывод про модули', h: [SUM(aN) + ' расходится'] }], steps: [{ cap: 'Признак Дирихле', h: [th('dir'), '<i>c<sub>n</sub></i> = ' + hn(sgF) + ', ' + bn + ' = ' + hn(q)] }, { cap: 'Условие 1: частичные суммы ограничены', h: ['при замене <i>n</i> на <i>n</i> + 4 показатель меняется на чётное число', '⇒ знаки повторяются через 4 номера: ' + sq.slice(0, 4).map(z => z > 0 ? '+' : '−').join(' ') + ' …', 'сумма за период равна 0 ⇒ |' + SUM('<i>c<sub>k</sub></i>') + '|' + LE + mx] }, { cap: 'Условие 2: ' + bn + ' монотонно → 0', _v: V, h: d.rows.concat([LM(CN) + (S(q).t === 'add' ? par(hn(q)) : hn(q))]) }, ...l.st, { cap: 'Вывод', h: ['оба условия выполнены ⇒ по признаку Дирихле ряд сходится'] }] };
      };
      const osc1 = () => once('osc', () => { if (sgF) return per(); if (OS) return OS;
        const fs = factorsOf(S(A)), tr = fs.filter(z => { if (!hasX(z) || !ival(z)) return false; const v = val(z, CN); return !v || v.k === 'dne' || v.k === 'dom'; }), g0 = S(MUL(fs.filter(z => !tr.includes(z)).concat([ONE]))); if (!tr.length || !hasX(g0)) return null; const iv = ival(S(MUL(tr))), sg = signN(g0); if (!sg) return null; const gp = sg < 0 ? S(MUL([MONE, g0])) : g0; if (!isC0(val(gp, CN))) return null; const r = posAuto(gp, bn); if (!r || !r.conv) return null; const co = nv(absC(iv.lo)) > nv(absC(iv.hi)) ? absC(iv.lo) : absC(iv.hi), ch = isVal(S(co), 1) ? '' : R(S(co)) + DOT;
        return { conv: true, abs: true, tags: ['признак сравнения', r.tag], steps: [{ cap: 'Оцениваем модуль', h: [th('cmp')].concat(iv.rows, [aN + LE + ch + bn + ', где ' + bn + ' = ' + hn(gp)]) }, ...r.steps, { cap: 'Вывод', h: [SUM(bn) + ' сходится ⇒ по признаку сравнения сходится ' + SUM(aN), th('abs'), '⇒ ряд сходится, причём абсолютно'] }] };
      });
      // два ряда
      const mix2 = () => once('mix', () => {
        const vA = val(A, CN), vB = val(B, CN); if (!vA || !vB) return null; if (!isC0(vA) || !isC0(vB)) { const s = valH(val(S(ADD([A, B])), CN)), t = valH(val(S(ADD([A, MUL([MONE, B])])), CN)); return { conv: false, abs: false, tags: ['необходимый признак'], steps: [{ cap: 'Необходимый признак', h: [th('nec'), 'при чётных ' + nI + ': ' + an + ' → ' + s, 'при нечётных ' + nI + ': ' + an + ' → ' + t, 'предел не равен 0 ⇒ по необходимому признаку ряд расходится'] }] }; }
        const sA = signN(A), sB = signN(B); if (!sA || !sB) return null; const a1 = sA < 0 ? S(MUL([MONE, A])) : A, b1 = sB < 0 ? S(MUL([MONE, B])) : B, u = '<i>u<sub>n</sub></i>', w = '<i>v<sub>n</sub></i>', rA = posAuto(a1, sA < 0 ? mod(u) : u), mB = posAuto(b1, mod(w)); if (!rA || !mB) return null; const lB = mB.conv ? null : altTry(b1, n0, mod(w)); if (!mB.conv && !(lB.ok && lB.conv)) return null; const head = { cap: 'Разбиваем на два ряда', h: [th('lin'), an + ' = ' + u + ' + ' + w, u + ' = ' + hn(A), w + ' = ' + alt1 + DOT + (S(B).t === 'add' ? par(hn(B)) : hn(B))] };
        const secA = [{ cap: 'Первый ряд ' + SUM(u), h: [(sA < 0 ? mod(u) : u) + ' = ' + hn(a1)] }, ...rA.steps], secB = mB.conv ? [{ cap: 'Второй ряд ' + SUM(w) + ', модули', h: [mod(w) + ' = ' + hn(b1)] }, ...mB.steps, { cap: 'Второй ряд: вывод', h: [th('abs'), SUM(w) + ' сходится абсолютно'] }] : [{ cap: 'Второй ряд ' + SUM(w), h: ['знакочередующийся, ' + mod(w) + ' = ' + hn(b1)] }, ...lB.steps]; const conv = rA.conv; return { conv, abs: conv && mB.conv, tags: uniq([rA.tag, mB.conv ? mB.tag : 'признак Лейбница']), steps: [head, ...secA, ...secB, { cap: 'Вывод', h: [SUM(u) + (rA.conv ? ' сходится' : ' расходится') + ', ' + SUM(w) + ' сходится', '⇒ по свойству сходящихся рядов ряд ' + (conv ? 'сходится' : 'расходится')] }], stepsM: conv && !mB.conv ? [{ cap: 'Почему не абсолютно', h: ['если бы ' + SUM(aN) + ' сходился, то из |' + w + '|' + LE + aN + ' + |' + u + '| сошёлся бы и ' + SUM('|' + w + '|'), 'но этот ряд расходится:'] }, ...mB.steps] : conv ? [{ cap: 'Абсолютная сходимость', h: [aN + LE + '|' + u + '| + |' + w + '|, оба ряда из модулей сходятся', '⇒ по признаку сравнения ' + SUM(aN) + ' сходится'] }] : [] };
      });
      const fin2 = (h, v) => ({ cap: 'Ответ', h, ans: true, _v: false }); const wrapT = (st, h) => clean(pre.concat(st, [fin2([].concat(h))]));
      /* --- 1. сходимость --- */
      const conv1 = once('conv', () => {
        if (cstF) return { conv: false, abs: false, tags: ['необходимый признак'], steps: [{ cap: 'Необходимый признак', h: [th('nec'), an + ' = ' + R(f) + ' не стремится к 0', '⇒ по необходимому признаку ряд расходится'] }] };
        if (type === 'pos') { const r = mods() || sq1(); return r ? { conv: r.conv, abs: r.conv, tags: [r.tag, r.tag2].filter(Boolean), steps: r.steps } : null; }
        if (type === 'neg') { const r = mods(); return r ? { conv: r.conv, abs: r.conv, tags: [r.tag, r.tag2].filter(Boolean), steps: [{ cap: 'Все члены отрицательные', h: [an + ' = −' + bn + ', ' + bn + ' = ' + hn(q), 'множитель −1 на сходимость не влияет, исследуем ' + SUM(bn)] }, ...r.steps] } : null; }
        if (type === 'osc') return osc1(); if (type === 'mix') return mix2();
        const g0 = T.geo(q, an, true); if (g0.ok) return { conv: g0.conv, abs: g0.conv, tags: [g0.tag], steps: g0.steps }; const V = val(q, CN); if (V && !isC0(V)) { const r = T.nec(q, aN); return { conv: false, abs: false, tags: ['необходимый признак'], steps: r.steps.concat([{ cap: 'Для самого ряда', h: [aN + ' не стремится к 0 ⇒ и ' + an + ' не стремится к 0 ⇒ ряд расходится'] }]) }; }
        const r = mods(); if (r && r.conv) return { conv: true, abs: true, tags: [r.tag, r.tag2].filter(Boolean), steps: [...eqMod, ...r.steps, { cap: 'Возвращаемся к исходному ряду', h: [th('abs'), '⇒ исходный ряд сходится'] }] }; const l = altR(); if (l.ok && l.conv) return { conv: true, abs: r ? false : undefined, tags: [l.tag], steps: [{ cap: 'Ряд знакочередующийся', h: [an + ' = ' + alt1 + DOT + (S(B).t === 'add' ? par(hn(B)) : hn(B))] }, ...l.steps] }; return null;
      }); if (!conv1) bad();
      const cv = conv1.conv, add = (id, group, name, short, kind, steps) => out.push({ id, group, name, short, kind, steps });
      add('conv', 'what', 'Сходимость', cv ? 'ряд сходится' : 'ряд расходится', cv ? 'yes' : 'no', wrapT(conv1.steps, 'ряд ' + (cv ? 'сходится' : 'расходится')));
      /* --- 2. абсолютная / условная --- */
      { let st = null, sh, kd; if (!cv) { st = conv1.steps.concat([{ cap: 'Вывод', h: ['ряд расходится ⇒ ни абсолютной, ни условной сходимости нет'] }]); sh = 'расходится'; kd = 'no'; }
        else if (type === 'pos' || type === 'neg') { st = [{ cap: 'Члены одного знака', h: [(type === 'pos' ? aN + ' = ' + an : aN + ' = −' + an) + sfx, 'ряд из модулей ' + (type === 'pos' ? 'совпадает с исходным' : 'отличается от исходного множителем −1') + ' ⇒ обычная сходимость равносильна абсолютной'] }, ...conv1.steps, { cap: 'Вывод', h: [th('abs'), 'ряд из модулей сходится ⇒ сходимость абсолютная'] }]; sh = 'сходится абсолютно'; kd = 'yes'; }
        else if (type === 'osc' && osc1().abs === undefined) st = null; else if (type === 'osc') { const o = osc1(); st = o.abs ? o.steps.concat(OS && o.stepsM ? o.stepsM : []) : [...(o.drop ? o.steps.concat(o.stepsM) : o.stepsM.concat([{ cap: 'Теперь сам ряд', h: [an + ' = ' + hn(f)] }], o.steps.filter(z => z.cap !== 'Преобразуем в сумму'))), { cap: 'Вывод', h: [th('con'), 'ряд сходится, ряд из модулей расходится ⇒ сходимость условная'] }]; sh = o.abs ? 'сходится абсолютно' : 'сходится условно'; kd = o.abs ? 'yes' : 'cond'; }
        else if (type === 'mix') { const o = mix2(); st = [...o.steps, ...o.stepsM, { cap: 'Вывод', h: [th(o.abs ? 'abs' : 'con'), '⇒ сходимость ' + (o.abs ? 'абсолютная' : 'условная')] }]; sh = o.abs ? 'сходится абсолютно' : 'сходится условно'; kd = o.abs ? 'yes' : 'cond'; }
        else { const r = mods(); if (r && r.conv) { st = [...eqMod, ...r.steps, { cap: 'Вывод', h: [th('abs'), SUM(aN) + ' сходится ⇒ исходный ряд сходится абсолютно'] }]; sh = 'сходится абсолютно'; kd = 'yes'; } else if (r) { const l = altR(); st = [...eqMod, ...r.steps, { cap: 'Итог по модулям', h: [SUM(aN) + ' расходится ⇒ абсолютной сходимости нет', 'проверяем сам ряд'] }, ...l.steps, { cap: 'Вывод', h: [th('con'), 'ряд сходится, ряд из модулей расходится ⇒ сходимость условная'] }]; sh = 'сходится условно'; kd = 'cond'; } }
        if (st) add('abs', 'what', 'Абсолютная или условная', sh, kd, wrapT(st, sh === 'расходится' ? 'ряд расходится' : 'ряд ' + sh)); }
      if (opt.lite) return { modS: type === 'alt' ? (mods() ? [...eqMod, ...mods().steps] : null) : type === 'osc' ? (osc1().stepsM || null) : type === 'mix' ? mix2().stepsM : null, items: out, tests: () => [], n0, conv: cv, abs: conv1.abs, tags: conv1.tags, sum: null, apx: null, type };
      /* --- 3. сумма --- */
      let SX = null; if (cv) { try { SX = sumExact(f, A, B, n0); } catch (e) { if (!e.no && !e.lim) throw e; } if ((!SX || R(SX.V).replace(/<[^>]+>/g, '').length > 34) && n0 > 1) { const n1 = okA(0) ? 0 : 1; let S1 = null; if (n1 < n0 && okA(n1)) try { S1 = sumExact(f, A, B, n1); } catch (e) { if (!e.no && !e.lim) throw e; } if (S1 && R(S1.V).replace(/<[^>]+>/g, '').length < 34) { let z = 0; for (let k = n1; k < n0; k++) z += ev(f, k); const ad = n0 - n1 === 1 ? '<i>a</i><sub>' + n1 + '</sub>' : n0 - n1 === 2 ? '<i>a</i><sub>' + n1 + '</sub> + <i>a</i><sub>' + (n1 + 1) + '</sub>' : '<i>a</i><sub>' + n1 + '</sub> + … + <i>a</i><sub>' + (n0 - 1) + '</sub>', hh = R(S1.V) + ' − (' + ad + ')'; SX = { V: S1.V, vv: nv(S1.V) - z, h: hh, steps: [{ cap: 'Сумма всего ряда с n = ' + n1, h: ['сначала находим сумму от <i>n</i> = ' + n1 + ', потом вычтем лишние первые члены'] }].concat(S1.steps, [{ cap: 'Вычитаем первые члены', h: [ad + ' ≈ ' + fmtN(z, 6), '<i>S</i> = ' + hh] }]) }; } }
        if (SX) add('sum', 'what', 'Сумма', '<i>S</i> = ' + (SX.h || R(SX.V)), 'val', wrapT(SX.steps, SX.h ? ['<i>S</i> = ' + SX.h, '<i>S</i> ≈ ' + big5(SX.vv)] : '<i>S</i> = ' + R(SX.V) + (isInt(S(SX.V)) ? '' : (isNum(S(SX.V)) && 100000n % S(SX.V).q === 0n ? ' = ' : ' ≈ ') + big5(nv(SX.V))))); else add('sum', 'what', 'Сумма', 'точной формулы не нашёл', 'na', wrapT([{ cap: 'Что проверено', h: ['геометрический ряд, сокращение частичных сумм, ряды Маклорена для ' + '<i>e<sup>x</sup></i>, ln(1 − <i>x</i>), arctg <i>x</i>', 'ни к одному виду общий член не сводится', 'можно найти сумму с заданной точностью: пункт «Сумма приближённо»'] }], 'точная сумма не найдена')); }
      else { const t = !B && telescope(f, n0); add('sum', 'what', 'Сумма', 'ряд расходится, суммы нет', 'no', wrapT(t && t.V.k === 'inf' ? [{ cap: 'Частичная сумма', h: [th('def')].concat(t.rows, ['<i>S<sub>N</sub></i> → ' + valH(t.V) + ' ⇒ суммы нет, ряд расходится']) }] : conv1.steps, 'суммы нет: ряд расходится')); }
      /* --- 4. приближённо --- */
      let TLc = null; const TL = () => TLc || (TLc = tails()); let AP = null; if (cv) { const a4 = AP = approx(tol || 0.01); if (a4) add('apx', 'what', 'Сумма приближённо', a4.short, 'val', wrapT(a4.steps, a4.ans)); else add('apx', 'what', 'Сумма приближённо', q && (conv1.tags.includes('признак Даламбера') || conv1.tags.includes('радикальный признак Коши')) ? 'оценку остатка не нашёл' : 'слишком медленно сходится', 'na', wrapT([{ cap: 'Почему нет', h: ['доказанной оценки остатка с точностью ' + fmtN(tol || 0.01, 8) + ' при разумном числе членов не получилось', 'попробуй взять точность грубее'] }], 'оценка не найдена')); }
      // оценки отрезка ряда a_{n+1} + … + a_{n+p}: { m, E(n), rows, bd — оценка через n, thk }
      function tails() {
        const o = [], nN = h => h.replace(/<i>n<\/i>/g, '<i>N</i>'); if (type === 'alt') { const l = lei(); if (l.ok && l.conv) o.push({ kind: 'lei', m: Math.max(n0, l.m), E: k => ev(q, k + 1), rows: [bn + ' = ' + hn(q) + ' убывает и → 0 (признак Лейбница, см. «Сходимость»)'], bd: shift1(q), G: q, thk: 'rle' }); }
        if (OS && OS.g && OS.tl && OS.conv && !OS.abs && OS.parts) { const d = decP(OS.g, bn); if (d) { const Ms = OS.parts.map(z => z.t.k === '1' ? { M: ONE, h: '1' } : dirB(z.t)), Mn = S(MUL([N(2), ADD(OS.parts.map((z, i) => MUL([absC(z.t.c), Ms[i].M])))])), one = OS.parts.length === 1; o.push({ kind: 'dir', m: Math.max(n0, d.m), E: k => nv(Mn) * ev(OS.g, k + 1), rows: [bn + ' = ' + hn(OS.g) + ' монотонно → 0'].concat(OS.parts.map((z, i) => '|' + SUM(trH(z.t).replace(/<i>n<\/i>/g, '<i>k</i>')) + '|' + LE + '<i>M</i>' + (one ? '' : '<sub>' + (i + 1) + '</sub>') + ' = ' + (z.t.k === '1' ? '1' : frac('1', Ms[i].h)) + (isVal(S(absC(z.t.c)), 1) ? '' : ', множитель ' + R(absC(z.t.c)))), ['преобразование Абеля: |<i>c</i><sub><i>n</i>+1</sub><i>b</i><sub><i>n</i>+1</sub> + … + <i>c</i><sub><i>n</i>+<i>p</i></sub><i>b</i><sub><i>n</i>+<i>p</i></sub>|' + LE + '2<i>M b</i><sub><i>n</i>+1</sub>' + (one ? '' : ' для каждого слагаемого')]), bd: S(MUL([Mn, shift1(OS.g)])), G: S(MUL([Mn, OS.g])), thk: null }); } }
        if (!conv1.abs) return o; const Q = type === 'mix' || type === 'osc' && !sgF ? f : q;
        const fc = q && (hasFact(Q) || factorsOf(S(Q)).some(isExpF)); if (fc) { let rr = null; try { rr = ratioN(Q); } catch (e) {} const V = rr && val(rr.r, CN); if (V && V.k === 'num' && nv(V.c) < 1) { const lv = nv(V.c), rho = lv < 0.5 - 1e-9 ? HALF : recog(Math.round((lv + 1) / 2 * 12) / 12) || null; if (rho && nv(rho) > lv && nv(rho) < 1) { let p = null; if (!hasX(rr.r)) p = { m: 1, rows: [] }; else { let D = S(ADD([rho, MUL([MONE, rr.r])])); try { const t = together(D); D = S(MUL([S(expandAll(S(MUL(t.nf.concat([ONE]))))), POW(S(MUL(t.df.concat([ONE]))), MONE)])); } catch (e) {} p = posP(D); if (!p) { const dr = decP(rr.r, frac(aN.replace('n</sub>', 'n+1</sub>'), aN)); if (dr) { let m1 = Math.max(dr.m, n0); while (m1 < 60 && !(ev(rr.r, m1) <= nv(rho) - 1e-9)) m1++; if (m1 < 60) p = { m: m1, rows: [], own: dr.rows.concat(['при ' + nI + ' = ' + m1 + ' оно ≈ ' + fmtN(ev(rr.r, m1), 3) + LT + R(rho)]) }; } } } const pq = p && posP(Q); if (p && pq) { p.m = Math.max(p.m, pq.m); const rv = hasX(rr.r) ? nv(rho) : lv, rh = hasX(rr.r) ? rho : nice(rr.r), rn = R(rh), m = Math.max(p.m, n0); o.push({ kind: 'rat', m, E: k => ev(Q, k + 1) / (1 - rv), rows: [frac(aN.replace('n</sub>', 'n+1</sub>'), aN) + ' = ' + hn(rr.r) + (hasX(rr.r) ? LE + rn + suf(m) : '')].concat(p.own || [], p.rows.length ? [hint(p.rows[p.rows.length - 1].replace(/<[^>]+>/g, '').length > 60 ? 'раскрываем скобки: разность правой и левой частей положительна' + suf(m) : 'так как ' + p.rows[p.rows.length - 1].replace(/<span class="hint">.*?<\/span>/g, ''))] : []), bdH: frac('|<i>a</i><sub><i>n</i>+1</sub>|', '1 − ' + rn), rho: rh, C: S(MUL([subs(Q, N(BigInt(m))), POW(rh, N(BigInt(1 - m))), POW(S(ADD([ONE, MUL([MONE, rh])])), MONE)])), Cm: m, thk: 'grm' }); } } } }
        let Bq = null; try { const c = conjN(Q); Bq = bnd2(c ? c.n : Q, true); if (c) Bq.rows.unshift(hn(Q) + ' = ' + hn(c.n)); } catch (e) { if (!e.no && !e.lim) throw e; Bq = null; } if (Bq && Bq.rows.some(r => /<!--w-->/.test(r))) Bq = null; if (Bq) { const p = -nval(Bq.p), c = nv(Bq.c), gq = nv(Bq.q), m = Math.max(n0, Bq.n0);
        if (gq < 1 - 1e-12 && p >= 0) { const B3 = B0(Bq.c, ZERO, Bq.q, Bq.n0); o.push({ kind: 'geo', m, E: k => c * Math.pow(gq, k + 1) / (1 - gq), rows: uniq(Bq.rows).concat([aN + LE + hn(bForm(B3)) + suf(Bq.n0)]), bdH: frac(hn(S(MUL([Bq.c, POW(Bq.q, ADD([X, ONE]))]))), '1 − ' + R(nice(Bq.q))), rho: nice(Bq.q), C: S(MUL([Bq.c, Bq.q, POW(S(ADD([ONE, MUL([MONE, Bq.q])])), MONE)])), thk: 'grm' }); }
        else if (Math.abs(gq - 1) < 1e-12 && p > 1 + 1e-9) { const p1 = nadd(nneg(Bq.p), MONE), C = S(MUL([Bq.c, POW(p1, MONE)])); o.push({ kind: 'pow', m, E: k => c / ((p - 1) * Math.pow(k, p - 1)), rows: uniq(Bq.rows).concat([aN + LE + hn(bForm(Bq)) + suf(Bq.n0), '<i>s</i> = ' + R(nneg(Bq.p))]), bd: S(MUL([C, POW(X, nneg(p1))])), C, p1, thk: 'irm' }); }
        }
        if (!o.length && (type === 'pos' || type === 'neg' || type === 'alt')) { const g1 = T.gus(q, aN); if (g1.ok && g1.conv && g1.g) { const r = T.ref(g1.g, bn); if (r.ok && r.conv) { const s1 = nadd(r.p, MONE); if (isNum(s1)) { const c = S(MUL([g1.g, POW(X, r.p)])), C = nice(S(MUL([c, POW(s1, MONE)]))); o.push({ kind: 'gus', m: Math.max(n0, g1.m, 4), E: k => nv(C) / Math.pow(Math.max(1, Math.floor(Math.log2(k)) - 1), nv(s1)), rows: [aN + ' убывает ⇒ сумма членов с номерами от 2<sup><i>j</i></sup> до 2<sup><i>j</i>+1</sup> − 1 не больше 2<sup><i>j</i></sup>|<i>a</i><sub>2<sup><i>j</i></sup></sub>|', '2<sup><i>j</i></sup>|<i>a</i><sub>2<sup><i>j</i></sup></sub>| = ' + letK(hn(g1.g), 'j')], bdH: letK(hn(S(MUL([C, POW(ADD([X, MONE]), nneg(s1))]))), 'k'), C, s1, thk: 'irm' }); } } } }
        if (!o.length && q && !hasFact(q) && !cstF && (type === 'pos' || type === 'neg' || type === 'alt' || sgF)) { const L = lead(q, CN), ss = []; if (L && !L.sides && !L.m.E.length && isNum(L.m.p)) { const pw = nneg(L.m.p), lg = !isZ(L.m.q) || !isZ(L.m.r); if (!lg) ss.push(pw); else if (nval(pw) > 1 + 1e-9) ss.push(recog(Math.round((1 + nval(pw)) / 2 * 12) / 12)); } else ss.push(N(2), N(3, 2)); for (const s1 of ss) { if (!s1 || nv(s1) <= 1 + 1e-9) continue; let v = null; try { v = val(S(MUL([q, POW(X, s1)])), CN); } catch (e) { if (!e.no && !e.lim) throw e; } if (v && v.k === 'num' && nv(v.c) >= -1e-12) { const z0 = isC0(v), c = z0 ? ONE : nice(S(MUL([N(2), v.c]))), p1 = nadd(s1, MONE), C = S(MUL([c, POW(p1, MONE)])); o.push({ kind: 'lim', m: 1, E: () => NaN, rows: ['<i>n<sup>s</sup></i>·' + aN + ' → ' + valH(v) + ' при <i>s</i> = ' + R(s1) + ' ⇒ есть номер <i>n</i><sub>1</sub>, после которого ' + aN + LE + hn(S(MUL([c, POW(X, nneg(s1))])))], bd: S(MUL([C, POW(X, nneg(p1))])), C, p1, thk: 'irm' }); break; } } }
        void nN; return o;
      }
      function approx(d) {
        const dH = fmtN(d, 8), SN = '<i>S<sub>N</sub></i>', nN = h => h.replace(/<i>n<\/i>/g, '<i>N</i>'), part = N1 => { let s = 0; for (let k = n0; k <= N1; k++) s += ev(f, k); return s; }, dig = Math.max(1, Math.ceil(-Math.log10(d) - 1e-9)), show = (N1, er, rows, thk) => { if (N1 - n0 > 2e5) return null; const s = part(N1), first = []; if (!isFinite(s)) return null; for (let k = n0; k <= Math.min(N1, n0 + 3); k++) first.push(ev(f, k)); const v = fmtN(s, dig + 1); return { v: s, short: '<i>S</i> ≈ ' + v + ' (±' + dH + ')', ans: ['<i>S</i> ≈ <i>S</i><sub>' + N1 + '</sub> ≈ ' + fmtN(s, dig + 3), '|<i>S</i> − <i>S</i><sub>' + N1 + '</sub>|' + LE + dH], steps: [{ cap: 'Оценка остатка', h: (thk ? [th(thk)] : []).concat(rows) }, { cap: 'Сколько членов взять', h: ['нужно, чтобы ошибка была ≤ ' + dH, 'берём <i>N</i> = ' + N1 + ': ошибка ≤ ' + fmtN(er, dig + 4)] }, { cap: 'Считаем', h: ['<i>S</i><sub>' + N1 + '</sub> = ' + first.map((z, i) => (i ? (z < 0 ? ' − ' : ' + ') : z < 0 ? '−' : '') + fmtN(Math.abs(z), 5)).join('') + (N1 > n0 + 3 ? (' + …') : '') + ' ≈ ' + fmtN(s, dig + 3)] }] }; };
        const srch = (E, m) => { let a = m, b = m; if (E(a) <= d) return a; while (E(b) > d) { a = b; b = b * 2 + 1; if (b > 1e13) return null; } while (b - a > 1) { const c = Math.floor((a + b) / 2); if (E(c) <= d) b = c; else a = c; } return b; };
        for (const t of TL().filter(z => z.kind !== 'gus' && z.kind !== 'lim')) { const N1 = srch(t.E, t.m); if (N1 === null) continue; const r = show(N1, t.E(N1), t.rows.concat(['|<i>S</i> − ' + SN + '|' + LE + nN(t.bdH || hn(t.bd))]), t.thk); if (r) return r; } return null;
      }
      /* критерий Коши */
      function cauchy() {
        const seg = '<i>a</i><sub><i>n</i>+1</sub> + … + <i>a</i><sub><i>n</i>+<i>p</i></sub>', sg0 = '|' + seg + '|', eH = '<i>ε</i>', C1 = CEP, he = z => H(S(z), C1), eps = POW(X, MONE); const equiv = w => ({ short: w ? 'выполнен' : 'нарушен', kind: 'na', ans: 'условие Коши ' + (w ? 'выполнено' : 'нарушено'), steps: [{ cap: 'Критерий Коши', h: [th('krk'), 'это необходимое и достаточное условие: оно выполнено ровно тогда, когда ряд сходится', 'сходимость уже исследована (' + conv1.tags.join(', ') + '): ряд ' + (w ? 'сходится' : 'расходится'), hint('явный номер для этого ряда выписать не удалось')] }] });
        if (cv) {
          const t = TL()[0]; if (!t) return equiv(true); const st = [{ cap: 'Критерий Коши', h: [th('krk')] }], mx = h => t.kind === 'lim' ? 'max' + par('<i>n</i><sub>1</sub>; ' + h) : t.m > 1 ? 'max' + par((t.m - 1) + '; ' + h) : h; let NH, extra = [];
          if (t.kind === 'lei') st.push({ cap: 'Оцениваем отрезок ряда', h: t.rows.concat([sg0 + ' = <i>b</i><sub><i>n</i>+1</sub> − <i>b</i><sub><i>n</i>+2</sub> + <i>b</i><sub><i>n</i>+3</sub> − …', '= <i>b</i><sub><i>n</i>+1</sub> − (<i>b</i><sub><i>n</i>+2</sub> − <i>b</i><sub><i>n</i>+3</sub>) − …' + LE + '<i>b</i><sub><i>n</i>+1</sub> ' + hint('все скобки ≥ 0, так как bₙ убывает'), '<i>b</i><sub><i>n</i>+1</sub>' + LE + bn + ' = ' + hn(q)]) });
          else if (t.kind === 'dir') st.push({ cap: 'Оцениваем отрезок ряда', h: t.rows.concat([sg0 + LE + hn(t.bd) + LE + hn(t.G)]) });
          else if (t.kind === 'gus') st.push({ cap: 'Оцениваем отрезок ряда', h: t.rows.concat([th('irm'), 'при <i>n</i>' + GE + '2<sup><i>k</i></sup>: ' + sg0 + LE + '∑<sub><i>j</i>≥<i>k</i></sub> 2<sup><i>j</i></sup>|<i>a</i><sub>2<sup><i>j</i></sup></sub>|' + LE + t.bdH]) });
          else st.push({ cap: 'Оцениваем отрезок ряда', h: [th(t.thk), sg0 + LE + '|<i>a</i><sub><i>n</i>+1</sub>| + … + |<i>a</i><sub><i>n</i>+<i>p</i></sub>|'].concat(t.rows, ['⇒ ' + sg0 + LE + (t.bdH || hn(t.bd)) + ' при всех <i>p</i>']) });
          if (t.kind === 'pow' || t.kind === 'lim') { const e = S(POW(t.p1, MONE)); NH = he(S(POW(S(MUL([t.C, eps])), e))); extra = [hn(t.bd) + LT + eH + ' ⇔ <i>n</i>' + GT + NH]; }
          else if (t.kind === 'rat' || t.kind === 'geo') { const Ci = nice(t.C), B1 = S(POW(t.rho, MONE)), b1 = R(nice(B1)); if (t.kind === 'rat') extra.push('|<i>a<sub>k</sub></i>|' + LE + '|<i>a</i><sub>' + t.m + '</sub>|' + DOT + (isAtomArg(t.rho) && isInt(t.rho) ? R(t.rho) : par(R(t.rho))) + '<sup><i>k</i>−' + t.m + '</sup> при <i>k</i>' + GE + t.m); extra.push('⇒ ' + sg0 + LE + 'C·' + par(R(t.rho)) + '<sup><i>n</i></sup>, <i>C</i> = ' + (R(Ci).replace(/<[^>]+>/g, '').length > 14 ? '≈ ' + fmtN(nv(Ci), 4) : R(Ci))); const cs = R(Ci).replace(/<[^>]+>/g, '').length > 14; NH = 'log<sub>' + b1 + '</sub>' + par(cs ? frac(fmtN(nv(Ci), 4), eH) : he(S(MUL([Ci, eps])))); extra.push('<i>C</i>·' + par(R(t.rho)) + '<sup><i>n</i></sup>' + LT + eH + ' ⇔ <i>n</i>' + GT + NH); }
          else if (t.kind === 'gus') { const e = S(POW(t.s1, MONE)), z = he(S(POW(S(MUL([t.C, eps])), e))); extra = [t.bdH + LT + eH + ' ⇔ <i>k</i>' + GT + '1 + ' + z]; NH = '2<sup><i>k</i></sup>, <i>k</i> = [' + z + '] + 2'; }
          else { let r = null; const sv = NST; try { r = seqN(t.G); } catch (e) { if (!/[а-я]/i.test(e.message)) throw e; r = null; } NST = sv; if (r && !r.none && r.ans && r.proved !== false) { const i = r.steps.findIndex(z => /^Требуем/.test(z.cap)), be = r.steps.filter(z => /^Оцениваем/.test(z.cap)).flatMap(z => z.h).map(h => h.replace(/\|<i>a<sub>n<\/sub><\/i> − <i>a<\/i>\|/g, hn(t.G))); extra = be.concat(i >= 0 ? r.steps[i].h : []); NH = r.ans; } else { extra = [hn(t.G) + ' → 0 ⇒ для любого ' + eH + GT + '0 найдётся <i>N</i>, начиная с которого ' + hn(t.G) + LT + eH]; NH = null; } }
          st.push({ cap: 'Подбираем N по ε', h: extra.concat(NH ? ['<i>N</i>(' + eH + ') = ' + (t.kind === 'gus' ? NH : '[' + (t.kind === 'lei' || t.kind === 'dir' ? (t.m > 1 && !/^max/.test(NH) ? mx(NH) : NH) : mx(NH)) + ']')] : []) }); st.push({ cap: 'Вывод', h: ['при всех <i>n</i> &gt; <i>N</i> и любом <i>p</i>: ' + sg0 + LT + eH, '⇒ условие Коши выполнено, а оно необходимо и достаточно ⇒ ряд сходится'] });
          if (type === 'pos' && t.kind !== 'gus' && t.kind !== 'lim') { const k = t.m, s = (() => { let z = 0; for (let j = n0; j <= k; j++) z += ev(f, j); return z; })(), b = s + t.E(k); if (isFinite(b)) st.push({ cap: 'То же для положительного ряда', h: [th('kpo'), '<i>S<sub>n</sub></i>' + LE + '<i>S</i><sub>' + k + '</sub> + остаток' + LE + fmtN(s, 4) + ' + ' + fmtN(t.E(k) + 5e-5, 4) + ' ⇒ частичные суммы ограничены'] }); }
          return { short: 'выполнен', kind: 'yes', ans: ['условие Коши выполнено ⇒ ряд сходится'].concat(NH ? ['<i>N</i>(' + eH + ') = ' + (t.kind === 'gus' ? NH : '[' + (t.kind === 'lei' || t.kind === 'dir' ? (t.m > 1 && !/^max/.test(NH) ? mx(NH) : NH) : mx(NH)) + ']')] : []), steps: st, NE: t };
        }
        const st = [{ cap: 'Отрицание критерия Коши', h: [th('krn')] }], done = (e0, rows) => ({ short: 'нарушен', kind: 'no', ans: ['условие Коши нарушено ⇒ ряд расходится', '<i>ε</i><sub>0</sub> = ' + e0], steps: st.concat(rows, [{ cap: 'Вывод', h: ['такие <i>n</i> есть после любого <i>N</i> ⇒ условие Коши не выполнено', 'оно необходимо и достаточно ⇒ ряд расходится'] }]) });
        const zero = cstF ? false : type === 'mix' ? isC0(val(A, CN)) && isC0(val(B, CN)) : type === 'osc' ? !/необходимый/.test(conv1.tags.join()) : isC0(val(q, CN));
        if (!zero) { const V = cstF ? { k: 'num', c: f } : q ? val(q, CN) : null, e0 = V && V.k === 'num' ? R(nice(S(MUL([HALF, absC(V.c)])))) : '1'; if (V && (V.k === 'num' || V.k === 'inf')) return done(e0, [{ cap: 'Берём p = 1', h: ['тогда сумма из одного члена: ' + '|<i>a</i><sub><i>n</i>+1</sub>|', cstF ? aN + ' = ' + R(absC(f)) : aN + ' → ' + valH(V) + ' ⇒ с некоторого номера ' + aN + GT + e0, '⇒ при любом большом <i>n</i>: |<i>a</i><sub><i>n</i>+1</sub>|' + GE + e0] }]); return done('какое-то число &gt; 0', [{ cap: 'Берём p = 1', h: [an + ' не стремится к 0 (см. «Сходимость») ⇒ есть <i>ε</i><sub>0</sub> &gt; 0 и сколь угодно большие номера, для которых |<i>a</i><sub><i>n</i>+1</sub>|' + GE + '<i>ε</i><sub>0</sub>'] }]); }
        const q0 = q; { let q = q0; if (type === 'mix') q = signG(A) < 0 ? S(MUL([MONE, f])) : f;
        if (type === 'pos' || type === 'neg' || type === 'mix') {
          const L = type === 'mix' ? { m: { E: [], p: MONE, q: ZERO, r: ZERO } } : {}; if (L) { let c = null, rows = null, m = 1; try { const cj = conjN(q), b = bnd2(cj ? cj.n : q, false); if (!b.rows.some(r => /<!--w-->/.test(r)) && Math.abs(nv(b.q) - 1) < 1e-12 && nval(b.p) >= -1 - 1e-12) { c = nice(b.c); m = b.n0; rows = (cj ? [hn(q) + ' = ' + hn(cj.n)] : []).concat(uniq(b.rows), rc(b.p, MONE) > 0 || nval(b.p) !== -1 ? [aN + GE + hn(bForm(b)) + suf(m)] : []); if (nval(b.p) !== -1) rows.push(aN + GE + hn(S(MUL([c, POW(X, MONE)]))) + suf(m)); else rows.push(aN + GE + hn(S(MUL([c, POW(X, MONE)]))) + suf(m)); } } catch (e) { if (!e.no && !e.lim) throw e; }
            let q1 = q, pre1 = []; if (!c && type !== 'mix' && hasFact(q)) { const B = facBd(q); if (B) { q1 = B.lo; pre1 = B.rowsL.concat([aN + GE + hn(B.lo)]); } else { const Ch = '<i>C</i>', e0 = frac(Ch, '2'); return done(e0, [{ cap: 'Оценка снизу', h: ['с некоторого номера ' + aN + GT + frac(Ch, nI) + ', ' + Ch + GT + '0 (доказано в пункте «Сходимость»)'] }, { cap: 'Берём p = n', h: ['в отрезке <i>n</i> членов с номерами от <i>n</i> + 1 до 2<i>n</i>, каждый по модулю > ' + frac(Ch, '2<i>n</i>'), sg0 + GT + '<i>n</i>' + DOT + frac(Ch, '2<i>n</i>') + ' = ' + e0] }]); } }
            if (!c && type !== 'mix') { let v = null; try { v = val(S(MUL([q1, X])), CN); } catch (e) { if (!e.no && !e.lim) throw e; } if (v && v.k === 'num' && nv(v.c) > 0) { c = nice(S(MUL([HALF, v.c]))); rows = pre1.concat(q1 === q ? [] : ['умножаем оценку на <i>n</i>: предел ' + valH(v)]).concat(['<i>n</i>·' + aN + (q1 === q ? ' → ' + valH(v) : ' не меньше выражения с этим пределом') + ' ⇒ с некоторого номера ' + aN + GE + hn(S(MUL([c, POW(X, MONE)])))]); } else if (v && v.k === 'inf') { c = ONE; rows = pre1.concat(['<i>n</i>·' + aN + ' → +∞ ⇒ с некоторого номера ' + aN + GE + frac('1', nI)]); } }
            if (c) { const e0 = R(nice(S(MUL([HALF, c])))); return done(e0, [{ cap: 'Оценка снизу', h: uniq(rows) }, { cap: 'Берём p = n', h: ['в отрезке <i>n</i> членов с номерами от <i>n</i> + 1 до 2<i>n</i>, каждый по модулю ≥ ' + frac(R(c), '2<i>n</i>'), sg0 + GE + '<i>n</i>' + DOT + frac(R(c), '2<i>n</i>') + ' = ' + e0 + (type === 'neg' ? ' ' + hint('все члены одного знака') : '')] }]); } }
          const g1 = type === 'mix' ? {} : T.gus(q, aN); if (g1.ok && !g1.conv && g1.g) { const v = val(S(MUL([g1.g, X])), CN), c = v && (v.k === 'num' && nv(v.c) > 0 ? S(MUL([HALF, v.c])) : v.k === 'inf' ? ONE : null); if (c) { const e0 = R(nice(S(MUL([N(1, 4), c])))), gk = '2<sup><i>k</i></sup>|<i>a</i><sub>2<sup><i>k</i></sup></sub>|'; return done(e0, [{ cap: 'Отрезки от 2ᵏ⁻¹ до 2ᵏ', h: [aN + ' убывает ⇒ сумма членов с номерами от 2<sup><i>k</i>−1</sup> + 1 до 2<sup><i>k</i></sup> не меньше 2<sup><i>k</i>−1</sup>|<i>a</i><sub>2<sup><i>k</i></sup></sub>| = ' + frac('1', '2') + DOT + gk, gk + ' = ' + letK(hn(g1.g), 'k') + GE + frac(R(nice(c)), '<i>k</i>') + ' при больших <i>k</i>'] }, { cap: 'Берём n = 2ᵐ, n + p = 2²ᵐ', h: ['в отрезок входят куски с <i>k</i> от <i>m</i> + 1 до 2<i>m</i>, их <i>m</i> штук', sg0 + GE + '<i>m</i>' + DOT + frac('1', '2') + DOT + frac(R(nice(c)), '2<i>m</i>') + ' = ' + e0] }]); } }
        }
        } return equiv(false);
      }
      /* --- 5. необходимый признак --- */
      if (!cstF) { let r, sh; if (type === 'mix' || type === 'osc') { const a0 = type === 'mix' ? isC0(val(A, CN)) && isC0(val(B, CN)) : cv || (sgF ? isC0(val(q, CN)) : !/необходимый/.test(conv1.tags.join())); r = a0 ? { steps: [{ cap: 'Необходимый признак', h: [th('nec'), LM(CN) + hn(f) + ' = 0 ' + hint(type === 'mix' ? 'оба слагаемых → 0' : sgF ? 'модуль ' + hn(q) + ' → 0' : 'ограниченная × бесконечно малая'), 'условие выполнено, но сходимость из него не следует'] }] } : { steps: conv1.steps }; sh = a0 ? an + ' → 0, выполнено' : 'не выполнено'; } else { r = T.nec(q, type === 'pos' ? an : type === 'neg' ? bn : aN); sh = r.zero ? an + ' → 0, выполнено' : 'не выполнено'; if (type !== 'pos') r = { steps: [{ cap: 'Достаточно предела модуля', h: [an + ' → 0 тогда и только тогда, когда ' + aN + ' → 0', (type === 'neg' ? bn + ' = ' : '') + aN + ' = ' + hn(q) + sfx] }, ...r.steps] }; } if (r.steps) add('nec', 'what', 'Необходимое условие', sh, /^не /.test(sh) ? 'no' : 'val', wrapT(r.steps, /^не /.test(sh) ? 'условие не выполнено, ряд расходится' : 'условие выполнено, вопрос о сходимости открыт')); }
      { let k = null; try { k = cauchy(); } catch (e) { if (!e.no && !e.lim) { if (DBG.on) console.log(e.stack); } } if (k) add('krk', 'what', 'Необходимое и достаточное', 'критерий Коши ' + k.short, k.kind, wrapT(k.steps, k.ans)); }
      /* --- 6. признаки на выбор --- */
      const tests = () => { NST = n0; if (out.done) return out.filter(z => z.group === 'test'); out.done = true; if (!q || cstF || type === 'osc') return []; const nm = type === 'pos' ? an : type === 'neg' ? bn : aN, md = type === 'alt', L = [['geo', 'Геометрический ряд', () => T.geo(q, md ? an : nm, md)], ['ref', 'Обобщённый гармонический ряд', () => T.ref(q, nm)], ['dal', 'Признак Даламбера', () => T.dal(q, nm)], ['kos', 'Радикальный признак Коши', () => T.kos(q, nm)], ['cmL', 'Предельный признак сравнения', () => T.cmL(q, nm)], ['cmp', 'Признак сравнения (неравенство)', () => T.cmp(q, nm)], ['gus', 'Признак сгущения Коши', () => T.gus(q, nm)]]; if (md) L.push(['lei', 'Признак Лейбница', lei]);
        for (const [id, name, fn] of L) { let r; try { r = fn(); } catch (e) { if (!e.no && !e.lim) { if (DBG.on) console.log(id, e.stack); } r = NA('для этого ряда признак применить не удалось'); } if ((id === 'geo' || id === 'ref') && r.na) continue; const whole = id === 'lei' || id === 'geo'; let st = r.steps.slice(), sh = r.short, an2; if (r.na) an2 = 'признак здесь не подходит'; else if (r.conv === undefined) an2 = id === 'lei' ? 'признак неприменим, ряд расходится по необходимому признаку' : 'признак ответа не даёт'; else an2 = 'ряд ' + (r.conv ? 'сходится' : 'расходится');
          if (md && !whole && !r.na) { st.unshift({ cap: 'Применяем к ряду из модулей', h: [aN + ' = ' + hn(q) + sfx, hint('признак работает только для положительных рядов')] }); if (r.conv === true) { st.push({ cap: 'Для самого ряда', h: [th('abs'), '⇒ исходный ряд сходится абсолютно'] }); an2 = 'ряд сходится абсолютно'; sh = 'модули: ' + sh; } else if (r.conv === false) { if ((id === 'dal' || id === 'kos')) { st.push({ cap: 'Для самого ряда', h: ['<i>q</i>' + GT + '1 ⇒ ' + aN + ' не стремится к 0 ⇒ по необходимому признаку расходится и исходный ряд'] }); an2 = 'ряд расходится'; } else { st.push({ cap: 'Для самого ряда', h: ['расходится только ряд из модулей: абсолютной сходимости нет', 'о самом ряде это ничего не говорит, нужен признак Лейбница'] }); an2 = 'ряд из модулей расходится'; sh = 'модули: ' + sh; } } }
          if (r.conv !== undefined && !r.na && (md && !whole ? conv1.abs !== undefined && r.conv !== conv1.abs : r.conv !== cv)) { if (DBG.on) console.log('ПРОТИВОРЕЧИЕ', id, r.short); continue; } add(id, 'test', name, sh, r.na || r.conv === undefined ? 'na' : r.conv ? 'yes' : 'no', wrapT(st, an2)); }
        return out.filter(z => z.group === 'test'); };
      return { items: out, tests, n0, conv: cv, abs: conv1.abs, tags: conv1.tags, sum: SX && !SX.h ? SX.V : null, sumv: SX ? (SX.h ? SX.vv : nv(SX.V)) : null, TL: cv ? TL() : [], apx: AP ? AP.v : null, type };
    }
    /* ---- степенной ряд ---- */
    function powSer(f, n0) {
      const cs = [], ys = []; factorsOf(S(f)).forEach(q => (has(q, z => z.t === 'const' && z.name === 'Y') ? ys : cs).push(q)); let base = null, ex = ZERO; const yx = n => S(replaceKey(n, 'Y', X));
      for (const y of ys) { let b, e; if (y.t === 'pow') { b = y.b; e = y.e; } else { b = y; e = ONE; } if (hasX(b)) throw new Error('В скобке с x не должно быть n'); if (b.t === 'mul') { b.a.forEach(z => { if (has(z, w => w.t === 'const' && w.name === 'Y')) return; cs.push(S(POW(z, e))); }); b = S(MUL(b.a.filter(z => has(z, w => w.t === 'const' && w.name === 'Y')))); } if (b.t === 'pow' && !hasX(b.e)) { e = S(MUL([b.e, e])); b = b.b; } if (base && !eqN(base, b)) throw new Error('Нужен степенной ряд: одна скобка с x'); base = b; ex = S(ADD([ex, e])); }
      const pb = polyCoeffs(yx(base)), le = ex.t === 'var' ? { a: ONE, b: ZERO } : linear(S(expandAll(ex))); if (!pb || deg(pb) !== 1 || !le || !isInt(le.a) || le.a.p <= 0n || !isInt(le.b)) throw new Error('Нужен степенной ряд вида cₙ(x − x₀)ⁿ'); const k = le.a, al = pb[1], x0 = ndiv(nneg(pb[0]), pb[1]), c0 = S(MUL(cs.concat([ONE]))); const sp = hasX(c0) ? altSplit(c0) : { A: c0, B: null }; let q, sg = false; if (sp.B && isZ(sp.A)) { q = sp.B; sg = true; } else if (!sp.B) q = c0; else throw new Error('Не умею исследовать этот ряд'); let sg0 = 1; if (!hasX(q) ? nv(q) < 0 : !posP(q) && posP(S(MUL([MONE, q])))) { q = S(MUL([MONE, q])); sg0 = -1; }
      const xh = '<i>x</i>', bh = hn(base), bA = '|' + bh + '|', un = '<i>u<sub>n</sub></i>', st = [{ cap: 'Степенной ряд', h: [un + ' = ' + hn(f) + ', <i>x</i>₀ = ' + R(x0)] }]; let V, l; const upv = !hasFact(q) && factorsOf(q).some(isUV);
      if (upv) { const rt = S(MUL(factorsOf(S(q)).map(z => { const w = z.t === 'pow' && !hasX(z.e) ? [z.b, z.e] : [z, ONE]; if (w[0].t === 'pow' && hasX(w[0].e)) return POW(w[0].b, S(expandAll(MUL([w[0].e, w[1], POW(X, MONE)])))); return POW(z, POW(X, MONE)); }))); l = limSteps(rt); V = l.V; st.push({ cap: 'Радикальный признак Коши для модулей', h: [th('kos'), 'берём ряд из модулей при ' + xh + ' ≠ ' + R(x0) + ':', '<sup class="ri"><i>n</i></sup>√|' + un + '| → ' + bA + (isVal(k, 1) ? '' : '<sup>' + R(k) + '</sup>') + ' · lim ' + hn(rt)] }, { cap: 'Предел', _v: V, h: [LM(CN) + (rt.t === 'add' ? par(hn(rt)) : hn(rt))] }, ...l.st); }
      else { let rr; if (!hasX(q)) rr = { r: ONE, fl: [] }; else { try { rr = ratioN(q); } catch (e) { throw new Error('Не умею исследовать этот ряд'); } } l = limSteps(rr.r); V = l.V; st.push({ cap: 'Признак Даламбера для модулей', h: [th('dal'), 'берём ряд из модулей при ' + xh + ' ≠ ' + R(x0) + ':'].concat(rr.fl, [frac('|<i>u</i><sub><i>n</i>+1</sub>|', '|' + un + '|') + ' = ' + bA + (isVal(k, 1) ? '' : '<sup>' + R(k) + '</sup>') + (isVal(rr.r, 1) ? '' : ' · ' + (rr.r.t === 'add' ? par(hn(rr.r)) : hn(rr.r)))]) }); if (hasX(rr.r)) st.push({ cap: 'Предел множителя', _v: V, h: [LM(CN) + (rr.r.t === 'add' ? par(hn(rr.r)) : hn(rr.r))] }, ...l.st); }
      if (!V || !['num', 'inf'].includes(V.k)) throw new Error('Предел найти не удалось'); const items = [], add = (id, name, short, steps, a, kind) => items.push({ id, group: 'what', name, short, kind: kind || 'val', steps: clean(steps.concat([{ cap: 'Ответ', h: [].concat(a), ans: true, _v: false }])) });
      if (V.k === 'inf') { st.push({ cap: 'Вывод', h: ['при ' + xh + ' ≠ ' + R(x0) + ' предел равен +∞' + GT + '1 ⇒ ряд расходится', 'при ' + xh + ' = ' + R(x0) + ' все члены, кроме, может быть, первого, равны 0 ⇒ ряд сходится'] }); add('dom', 'Область сходимости', 'только ' + xh + ' = ' + R(x0), st, ['<i>R</i> = 0', 'сходится только при ' + xh + ' = ' + R(x0)]); return { items, power: true, R: 0, n0, dom: { R: 0, x0: nval(x0) } }; }
      if (isZ(V.c)) { st.push({ cap: 'Вывод', h: ['предел равен 0' + LT + '1 при любом ' + xh + ' ⇒ ряд сходится абсолютно при всех ' + xh] }); add('dom', 'Область сходимости', '(−∞; +∞)', st, ['<i>R</i> = +∞', xh + ' ∈ (−∞; +∞), сходимость абсолютная']); addUni('inf'); addSum(null); return { items, power: true, R: Infinity, n0, dom: { R: Infinity, x0: nval(x0) } }; }
      const w = nice(S(POW(V.c, S(MUL([MONE, POW(k, MONE)]))))), Rr = nice(S(MUL([w, POW(absC(al), MONE)]))), lo = nice(S(ADD([x0, MUL([MONE, Rr])]))), hi = nice(S(ADD([x0, Rr])));
      st.push({ cap: 'Интервал сходимости', h: [(isVal(S(V.c), 1) ? '' : R(nice(V.c)) + DOT) + bA + (isVal(k, 1) ? '' : '<sup>' + R(k) + '</sup>') + LT + '1 ⇔ ' + bA + LT + R(w), '<i>R</i> = ' + R(Rr) + ', ряд сходится абсолютно при ' + xh + ' ∈ (' + R(lo) + '; ' + R(hi) + ')', 'при |' + xh + (isZ(x0) ? '' : (x0.p < 0n ? ' + ' : ' − ') + R(absC(x0))) + '|' + GT + R(Rr) + ': ' + (upv ? '<sup class="ri"><i>n</i></sup>√|' + un + '|' : frac('|<i>u</i><sub><i>n</i>+1</sub>|', '|' + un + '|')) + ' → числу' + GT + '1 ⇒ ' + (upv ? '|' + un + '|' + GT + '1 с некоторого номера' : '|' + un + '| возрастает с некоторого номера'), '⇒ ' + un + ' не стремится к 0 ⇒ ряд расходится'] });
      const st0 = st.slice(), inc = [], mode = []; let all = true; for (const [sd, xe] of [[-1, lo], [1, hi]]) { const s2 = sd * Math.sign(nval(al)), neg = s2 < 0, odd = (sg ? 1n : 0n) + (neg ? k.p : 0n), cs1 = sg0 * (neg && le.b.p % 2n !== 0n ? -1 : 1), wn = S(POW(w, S(ADD([MUL([k, X]), le.b])))); let fe = S(MUL([cs1 < 0 ? MONE : ONE, odd % 2n !== 0n ? POW(MONE, X) : ONE, tidyMul(mergeQ(joinExp(S(MUL([q, pwS(wn)])))))])); { const d2 = distE(fe); if (d2) fe = d2; } let r; try { const svV = VC, svL = new Map(LC); r = series(fe, n0, undefined, { sub: true, lite: true }); VC = svV; } catch (e) { if (DBG.on) console.log(e.stack); st.push({ cap: 'Конец ' + xh + ' = ' + R(xe), h: ['подставляем: ' + SUM(hn(fe)), 'исследовать этот числовой ряд не удалось'] }); inc.push(null); mode.push(null); all = false; continue; } const it = r.items.find(z => z.id === 'conv'), ab = r.items.find(z => z.id === 'abs'); st.push({ cap: 'Конец ' + xh + ' = ' + R(xe), h: ['подставляем: ' + SUM(hn(fe))] }, ...it.steps.filter(z => !z.ans), { cap: 'Итог на конце ' + xh + ' = ' + R(xe), h: [r.conv ? (ab && /условно/.test(ab.short) ? 'сходится условно' : 'сходится') + ' ⇒ точку включаем' : 'расходится ⇒ точку не включаем'] }); inc.push(r.conv); mode.push(!r.conv ? null : endU(S(tidyMul(mergeQ(joinExp(S(MUL([q, pwS(wn)])))))), r.abs, odd % 2n !== 0n, n0)); }
      const dom = (inc[0] ? '[' : '(') + R(lo) + '; ' + R(hi) + (inc[1] ? ']' : ')'); if (all) add('dom', 'Область сходимости', dom, st, ['<i>R</i> = ' + R(Rr), xh + ' ∈ ' + dom]); else add('dom', 'Область сходимости', 'концы исследовать не удалось', st, ['<i>R</i> = ' + R(Rr)], 'na'); add('rad', 'Радиус и интервал', '<i>R</i> = ' + R(Rr), st0, ['<i>R</i> = ' + R(Rr), 'интервал (' + R(lo) + '; ' + R(hi) + ')']); if (all) addUni('fin'); addSum(dom); return { items, power: true, R: nv(Rr), n0, dom: { R: nv(Rr), x0: nval(x0), l: inc[0], r: inc[1] } };
      function addUni(k) {
        const inner = w1 => ({ cap: 'Отрезок внутри интервала', h: [th('wei'), 'при ' + bA + LE + '<i>r</i>' + (w1 ? LT + w1 : '') + ':', '|' + un + '|' + LE + (isVal(S(q), 1) ? '' : hn(q) + DOT) + '<i>r</i><sup>' + hn(ex) + '</sup>', 'ряд из этих чисел — ряд из модулей при ' + bA + ' = <i>r</i>, он сходится ⇒ сходимость равномерная'] });
        if (k === 'inf') { add('uni', 'Равномерная сходимость', 'на любом отрезке [−<i>a</i>; <i>a</i>]', [inner('')], ['сходится равномерно на любом отрезке [−<i>a</i>; <i>a</i>]']); return; }
        const [a, b] = mode, L = R(lo), Hh = R(hi), seg = (a ? '[' + L : '[<i>α</i>') + '; ' + (b ? Hh + ']' : '<i>β</i>]'), cond = [a ? '' : '<i>α</i>' + GT + L, b ? '' : '<i>β</i>' + LT + Hh].filter(Boolean).join(', '), W = R(w), st2 = [];
        if (a && a.k === 'abs') st2.push({ cap: 'Признак Вейерштрасса', h: [th('wei'), 'при ' + xh + ' ∈ [' + L + '; ' + Hh + '] ' + bA + LE + W + ' ⇒ |' + un + '|' + LE + hn(a.b), 'ряд из этих чисел сходится ' + '(исследован на концах)' + ' ⇒ сходимость равномерная'] });
        else { st2.push(inner(W)); [[a, '[' + L + '; ' + R(x0) + ']'], [b, '[' + R(x0) + '; ' + Hh + ']']].forEach(([z, sg1]) => { if (z) st2.push({ cap: 'Отрезок ' + sg1, h: [th('rle'), 'знаки ' + un + ' чередуются, |' + un + '| = ' + bn + DOT + '<i>t</i><sup>' + hn(ex) + '</sup>', bn + ' = ' + hn(z.b) + ', <i>t</i> = ' + (isVal(w, 1) ? bA : bA + ' / ' + (S(w).t === 'num' && isInt(S(w)) ? W : par(W))) + ' ∈ [0; 1]'].concat(z.rows, ['⇒ |' + un + '| тоже убывает и → 0, поэтому остаток ряда', '|<i>r<sub>n</sub></i>(<i>x</i>)|' + LE + '|<i>u</i><sub><i>n</i>+1</sub>|' + LE + '<i>b</i><sub><i>n</i>+1</sub> → 0', 'оценка не зависит от ' + xh + ' ⇒ сходимость равномерная']) }); }); }
        const dv = [inc[0] ? '' : L, inc[1] ? '' : Hh].filter(Boolean); if (dv.length) st2.push({ cap: 'Почему не на всём промежутке', h: [th('ab4'), 'на конце ' + dv.join(' и ') + ' ряд расходится ⇒ вплоть до него равномерной сходимости нет'] });
        add('uni', 'Равномерная сходимость', 'на ' + seg + (cond ? ', ' + cond : ''), st2, ['сходится равномерно на ' + seg + (cond ? ', ' + cond : '')]);
      }
      function addSum(dm) {
        let c1 = sg0 < 0 ? MONE : ONE, zc = sg ? MONE : ONE; const rest = []; try {
          for (const u of factorsOf(joinExp(pwS(S(q))))) { if (!hasX(u)) { c1 = S(MUL([c1, u])); continue; } if (isExpF(u)) { const g0 = u.t === 'fn' ? { b: CE, e: u.u } : hasX(u.e) ? { b: u.b, e: u.e } : { b: u.b.b, e: S(MUL([u.b.e, u.e])) }, l2 = linear(S(expandAll(g0.e))); if (!l2) return; zc = S(MUL([zc, POW(g0.b, l2.a)])); c1 = S(MUL([c1, POW(g0.b, l2.b)])); continue; } rest.push(u); }
          const Z = S(MUL([zc, POW(base, k)])), rt = k.p % 2n === 0n ? { neg: nv(zc) < 0, t: S(MUL([nice(S(POW(absC(zc), HALF))), POW(base, N(k.p / 2n))])) } : null, r = sumSym(rest, Z, n0, rt); if (!r) return;
          const bk = n => S(replaceKey(n, 'Y', X)); let V3 = bk(S(MUL([c1, POW(base, le.b), r.V]))); if (r.simp) try { V3 = niceFrac(V3, true).node; } catch (e) {} else try { const e1 = S(expandAll(V3)); if (size(e1) <= size(V3)) V3 = e1; } catch (e) {}
          for (const f1 of [0.31, -0.23]) { const xv = Math.round((nval(x0) + (V.k === 'num' && !isZ(V.c) ? nv(w) / Math.abs(nval(al)) : 1) * f1) * 1e6), xn = N(BigInt(xv), 1000000n); let s1 = 0; const ft = S(replaceKey(f, 'Y', xn)); for (let j = n0; j < n0 + 160; j++) { const v = evalNode(ft, j); if (!isFinite(v)) break; s1 += v; } if (!(Math.abs(evalNode(V3, xv / 1e6) - s1) < 1e-6 * Math.max(1, Math.abs(s1)))) { if (DBG.on) console.log('сумма не сошлась', R(V3)); return; } }
          const closed = dm && /[\[\]]/.test(dm), okE = dm && inc.every((z, i) => !z || mode[i]), zz = '<i>z</i>'; add('sum', 'Сумма S(x)', '<i>S</i>(<i>x</i>) = ' + R(V3), [{ cap: 'Обозначение', h: [zz + ' = ' + hn(Z)].concat(rt && r.tt ? ['<i>t</i> = ' + hn(rt.t)] : [], [un + ' = ' + (isVal(S(c1), 1) && isZ(le.b) && !rest.length ? '' : hn(S(MUL([c1, POW(base, le.b)].concat(rest)))) + DOT) + zz + '<sup><i>n</i></sup>']) }, { cap: 'Находим сумму', h: r.th.map(th).concat(r.rows, ['<i>S</i>(<i>x</i>) = ' + R(V3)]) }].concat(closed && okE ? [{ cap: 'На концах', h: [th('cnt'), 'до конца, где ряд сходится, сходимость равномерная ' + '(пункт «Равномерная сходимость»)', 'формула для <i>S</i>(<i>x</i>) там тоже непрерывна ⇒ равенство верно и на конце']}] : []), ['<i>S</i>(<i>x</i>) = ' + R(V3), 'при ' + xh + ' ∈ ' + (!dm ? '(−∞; +∞)' : okE ? dm : '(' + R(lo) + '; ' + R(hi) + ')')].concat(r.sh ? ['при ' + xh + ' = ' + R(x0) + ' берём предел этого выражения'] : []));
        } catch (e) { if (DBG.on) console.log(e.stack); }
      }
    }
    // Σ rest(n)·Zⁿ, n ≥ n0; Z — число или выражение с x; rt = { neg, t }: Z = ±t²
    function sumSym(rest, Z, n0, rt) {
      const z = '<i>z</i>', o1 = S(ADD([ONE, MUL([MONE, Z])])), Zp = j => POW(Z, N(BigInt(j))), zn = z + '<sup><i>n</i></sup>', NN = j => N(BigInt(j)), cut = n0 > 0 ? ['вычитаем члены с <i>n</i>' + LT + n0] : [], T1 = '<i>t</i>'; let P = ONE, D = ONE, fk = null;
      for (const u of rest) { const [b, e] = baseExp(u); if (polyCoeffs(u)) { P = S(expandAll(MUL([P, u]))); continue; } if (b.t === 'fn' && b.f === 'fact' && isVal(e, -1) && !fk) { const l = linear(S(expandAll(b.u))); if (!l || !isInt(l.a) || !isInt(l.b)) return null; fk = { a: Number(l.a.p), b: Number(l.b.p) }; continue; } if (isInt(e) && e.p < 0n && polyCoeffs(b)) { D = S(expandAll(MUL([D, POW(b, N(-e.p))]))); continue; } return null; }
      const pc = polyCoeffs(P) || [P], dc = polyCoeffs(D) || [D], res = { V: [], th: [], rows: [] }; const push = (v, t, r) => { res.V.push(v); if (t && !res.th.includes(t)) res.th.push(t); r.forEach(q => { if (q && !res.rows.includes(q)) res.rows.push(q); }); };
      if (fk) {
        if (deg(dc) > 0) return null; const c0 = ndiv(ONE, dc[0]);
        if (fk.a === 1) { const b = fk.b; if (b < 0 && n0 + b < 0 || b > 6) return null; const P2 = b ? S(expandAll(subs(P, S(ADD([X, N(-b)]))))) : P, p2 = polyCoeffs(P2) || [P2]; if (deg(p2) > 2) return null; const eZ = FN('exp', Z), L = [eZ, MUL([Z, eZ]), MUL([ADD([Z, POW(Z, N(2))]), eZ])], s = []; for (let j = 0; j < n0 + b; j++) s.push(MUL([MONE, subs(P2, NN(j)), Zp(j), POW(N(fact(BigInt(j))), MONE)])); return { V: MUL([c0, POW(Z, NN(-b)), ADD(p2.map((p, j) => MUL([p, L[j]])).concat(s))]), th: deg(p2) ? ['exp', 'dif'] : ['exp'], sh: b !== 0, rows: (b ? ['сдвигаем номер: <i>m</i> = <i>n</i>' + (b > 0 ? ' + ' : ' − ') + Math.abs(b) + (deg(p2) ? ', тогда ' + hn(P) + ' = ' + hn(P2).replace(/<i>n<\/i>/g, '<i>m</i>') : '')] : []).concat(['∑ ' + zn + '/<i>n</i>! = <i>e<sup>z</sup></i>'], deg(p2) > 0 ? ['∑ <i>n</i>' + zn + '/<i>n</i>! = ' + z + '(<i>e<sup>z</sup></i>)′ = ' + z + '<i>e<sup>z</sup></i>'] : [], deg(p2) > 1 ? ['∑ <i>n</i><sup>2</sup>' + zn + '/<i>n</i>! = (' + z + ' + ' + z + '<sup>2</sup>)<i>e<sup>z</sup></i>'] : [], n0 + b > 0 ? ['убираем лишние первые члены'] : []) }; }
        if (deg(pc) > 0) return null; const c = nmul(c0, pc[0]);
        if (fk.a !== 2 || !rt) return null; const od = Math.abs(fk.b) % 2 === 1, j0 = od ? (fk.b - 1) / 2 : fk.b / 2; if (n0 + j0 < 0 || n0 + j0 > 6) return null; const s = []; for (let m = 0; m < n0 + j0; m++) s.push(MUL([MONE, Zp(m), POW(N(fact(BigInt(2 * m + (od ? 1 : 0)))), MONE)])); const F = FN(rt.neg ? (od ? 'sin' : 'cos') : od ? 'sinh' : 'cosh', rt.t), nm = rt.neg ? (od ? 'sin ' : 'cos ') : od ? 'sh ' : 'ch ';
        return { tt: true, V: MUL([c, POW(Z, NN(-j0)), ADD([od ? MUL([F, POW(rt.t, MONE)]) : F].concat(s))]), th: [rt.neg ? 'sin' : 'shh'], sh: od || j0 !== 0, rows: [z + ' = ' + (rt.neg ? '−' : '') + T1 + '<sup>2</sup>', '∑ ' + zn + '/(2<i>n</i>' + (od ? ' + 1' : '') + ')! = ' + (od ? frac(nm + T1, T1) : nm + T1)].concat(j0 ? ['сдвигаем номер на ' + Math.abs(j0)] : [], n0 + j0 > 0 ? ['вычитаем лишние первые члены'] : []) };
      }
      let qt = pc, rm = [ZERO], rs = []; if (deg(dc) > 0) { const dv = polyDiv(pc, dc); qt = dv.q; rm = dv.r; rs = rationalRoots(dc); if (rs.length !== deg(dc) || new Set(rs.map(key)).size !== rs.length) return null; } else qt = pc.map(c => ndiv(c, dc[0])); const Qn = polyNode(qt);
      if (!isVal(S(Qn), 0)) { const d = deg(qt); if (d > 2) return null; const L = [POW(o1, MONE), MUL([Z, POW(o1, N(-2))]), MUL([Z, ADD([ONE, Z]), POW(o1, N(-3))])], s = []; for (let j = 0; j < n0; j++) s.push(MUL([MONE, subs(Qn, NN(j)), Zp(j)])); push(ADD(qt.map((p, j) => MUL([p, L[j]])).concat(s)), d ? 'dif' : 'gsm', ['при |' + z + '| &lt; 1: ∑ ' + zn + ' = ' + frac('1', '1 − ' + z), d > 0 ? '∑ <i>n</i>' + zn + ' = ' + z + DOT + par(frac('1', '1 − ' + z)) + '′ = ' + frac(z, '(1 − ' + z + ')<sup>2</sup>') : '', d > 1 ? '∑ <i>n</i><sup>2</sup>' + zn + ' = ' + frac(z + '(1 + ' + z + ')', '(1 − ' + z + ')<sup>3</sup>') : ''].concat(cut)); if (!rs.length) res.simp = true; }
      const dD = S(diff(polyNode(dc))); if (rs.length > 1 || rs.length && !isVal(S(Qn), 0)) res.rows.push('раскладываем: ' + hn(S(MUL([P, POW(D, MONE)]))) + ' = ' + hn(S(ADD([Qn].concat(rs.map(r => MUL([ndiv(polyEval(rm, r), S(subs(dD, r))), POW(ADD([X, nneg(r)]), MONE)])))))));
      for (const r of rs) {
        const A = ndiv(polyEval(rm, r), S(subs(dD, r))), h = nneg(r); if (isInt(h)) { const j0 = Number(h.p); if (n0 + j0 < 1 || n0 + j0 > 8) return null; const s = []; for (let m = 1; m < n0 + j0; m++) s.push(MUL([MONE, Zp(m), N(1, BigInt(m))])); push(MUL([A, POW(Z, NN(-j0)), ADD([MUL([MONE, FN('ln', o1)])].concat(s))]), 'log', ['∑ ' + zn + '/<i>n</i> = −ln(1 − ' + z + ')', j0 ? '∑ ' + zn + '/(<i>n</i> ' + (j0 > 0 ? '+ ' : '− ') + Math.abs(j0) + '): сдвигаем номер на ' + Math.abs(j0) : '', n0 + j0 > 1 ? 'вычитаем лишние первые члены' : '']); if (j0) res.sh = true; continue; }
        if (h.q !== 2n || !rt) return null; const j0 = Number((h.p - 1n) / 2n); if (n0 + j0 < 0 || n0 + j0 > 6) return null; const s = []; for (let m = 0; m < n0 + j0; m++) s.push(MUL([MONE, Zp(m), N(1, BigInt(2 * m + 1))])); const F = rt.neg ? FN('arctan', rt.t) : MUL([HALF, FN('ln', MUL([ADD([ONE, rt.t]), POW(ADD([ONE, MUL([MONE, rt.t])]), MONE)]))]); push(MUL([N(2), A, POW(Z, NN(-j0)), ADD([MUL([F, POW(rt.t, MONE)])].concat(s))]), rt.neg ? 'atn' : 'ath', [z + ' = ' + (rt.neg ? '−' : '') + T1 + '<sup>2</sup>', '∑ ' + zn + '/(2<i>n</i> + 1) = ' + (rt.neg ? frac('arctg ' + T1, T1) : frac('1', '2' + T1) + DOT + 'ln ' + frac('1 + ' + T1, '1 − ' + T1)), j0 ? 'сдвигаем номер на ' + Math.abs(j0) : '', n0 + j0 > 0 ? 'вычитаем лишние первые члены' : '']); res.sh = res.tt = true;
      }
      res.V = ADD(res.V); return res;
    }
    // то же для числового ряда: t·σⁿ
    function sumNum(t, sg, n0) {
      let c = ONE, Q = sg ? MONE : ONE; const rest = []; for (const f of factorsOf(joinExp(pwS(S(t))))) { if (!hasX(f)) { c = S(MUL([c, f])); continue; } if (isExpF(f)) { const w = f.t === 'fn' ? { b: CE, e: f.u } : hasX(f.e) ? { b: f.b, e: f.e } : { b: f.b.b, e: S(MUL([f.b.e, f.e])) }, l = linear(S(expandAll(w.e))); if (!l) return null; Q = S(MUL([Q, POW(w.b, l.a)])); c = S(MUL([c, POW(w.b, l.b)])); continue; } rest.push(f); }
      const qv = nv(Q), fc = rest.some(hasFact); if (!fc && (qv > 1 - 1e-12 || qv < -1 - 1e-12)) return null; if (!fc && Math.abs(qv + 1) < 1e-12) { let R1 = ONE; try { const tg = together(S(MUL(rest.concat([ONE])))), a = polyCoeffs(S(expandAll(S(MUL(tg.nf.concat([ONE])))))), b = polyCoeffs(S(expandAll(S(MUL(tg.df.concat([ONE])))))); if (!a || !b || deg(a) >= deg(b)) return null; } catch (e) { return null; } void R1; }
      const r = sumSym(rest, Q, n0, { neg: qv < 0, t: nice(S(POW(absC(Q), HALF))) }); if (!r) return null; let V = S(MUL([c, r.V])); try { V = S(expandAll(V)); } catch (e) {} V = nice(V); return { V, th: r.th, rows: ['<i>z</i> = ' + R(nice(Q)) + (r.tt ? ', <i>t</i> = ' + R(nice(S(POW(absC(Q), HALF)))) : '')].concat(r.rows, ['сумма = ' + R(V)]) };
    }
    function mergeQ(n) {                       // (1/27)ⁿ·27ⁿ → 1
      const o = []; let Q = ONE, c = ONE, k = 0; for (const f of factorsOf(S(n))) { const w = f.t === 'pow' && hasX(f.e) && !hasX(f.b) ? { b: f.b, e: f.e } : f.t === 'pow' && !hasX(f.e) && f.b.t === 'pow' && hasX(f.b.e) && !hasX(f.b.b) ? { b: f.b.b, e: S(MUL([f.b.e, f.e])) } : null, l = w && nv(w.b) > 0 && linear(S(expandAll(w.e))); if (!l) { o.push(f); continue; } k++; Q = S(MUL([Q, POW(w.b, l.a)])); c = S(MUL([c, POW(w.b, l.b)])); } return k > 1 ? S(MUL(o.concat([c, isVal(nice(Q), 1) ? ONE : POW(Q, X)]))) : n;
    }
    function foldSg(f) {                       // собрать (−1)ⁿ·(−1)²ⁿ⁺¹… в один знак
      const { A, B } = altSplit(f); if (B && isZ(A)) return S(MUL([POW(MONE, X), tidyMul(B)])); return B ? f : tidyMul(A);
    }
    /* ---------- колебания: sin, cos от линейного аргумента, приведение аргумента, возмущения ---------- */
    Object.assign(TH, {
      avg: '<b>Теорема Коши о среднем арифметическом.</b> Если <i>x<sub>n</sub></i> → <i>x</i>, то и (<i>x</i><sub>1</sub> + … + <i>x<sub>N</sub></i>)/<i>N</i> → <i>x</i>.',
      trg: '<b>Произведение в сумму.</b> sin <i>α</i> sin <i>β</i> = ½(cos(<i>α</i> − <i>β</i>) − cos(<i>α</i> + <i>β</i>)), cos <i>α</i> cos <i>β</i> = ½(cos(<i>α</i> − <i>β</i>) + cos(<i>α</i> + <i>β</i>)), sin <i>α</i> cos <i>β</i> = ½(sin(<i>α</i> + <i>β</i>) + sin(<i>α</i> − <i>β</i>)).'
    });
    const linP = z => { let d; try { d = S(diff(S(z))); } catch (e) { return null; } if (hasX(d) || isVal(d, 0) || !isFinite(nv(d))) return null; return { a: d, b: S(subs(S(z), ZERO)) }; };
    const isTr = q => q.t === 'fn' && (q.f === 'sin' || q.f === 'cos'), piK = a => { const r = S(MUL([a, POW(CPI, MONE)])); return isNum(r) ? r : Math.abs(nv(r) - Math.round(nv(r))) < 1e-12 ? N(BigInt(Math.round(nv(r)))) : null; };
    const oscA = q => { if (!isTr(q) || !hasX(q.u)) return false; const l = linP(q.u); if (!l) return false; const k = piK(l.a); return !(k && isInt(k)); }, hasOsc = n => has(n, oscA), sgAlt = q => { if (q.t !== 'pow' || !isVal(q.b, -1) || !hasX(q.e)) return null; const l = linear(S(expandAll(q.e))); return l && isInt(l.a) && isInt(l.b) ? { alt: l.a.p % 2n !== 0n, s: l.b.p % 2n === 0n ? 1 : -1 } : null; };
    // многочлен от sin, cos, (−1)ⁿ → [{ c, alt, k: '1'|'c'|'s', u }]
    function trigPoly(T) {
      T = S(T); const one = (c, alt) => [{ c: S(c), alt: !!alt, k: '1', u: null }]; if (!hasX(T)) return one(T); const al = sgAlt(T); if (al) return one(N(BigInt(al.s)), al.alt);
      const fix = t => { if (t.k === '1') return t; const l = linP(t.u); if (!l) return Object.assign({}, t, { c: S(MUL([t.c, FN(t.k === 'c' ? 'cos' : 'sin', S(t.u))])), k: '1', u: null }); const m = piK(l.a); if (m && isInt(m)) return { c: S(MUL([t.c, FN(t.k === 'c' ? 'cos' : 'sin', l.b)])), alt: t.alt !== (m.p % 2n !== 0n), k: '1', u: null }; if (nv(l.a) < 0) return { c: t.k === 's' ? S(MUL([MONE, t.c])) : t.c, alt: t.alt, k: t.k, u: S(expandAll(S(MUL([MONE, t.u])))) }; return t; };
      const merge = l => { const m = new Map(); l.map(fix).forEach(t => { const k = t.alt + t.k + (t.u ? key(t.u) : ''), o = m.get(k); if (o) o.c = S(ADD([o.c, t.c])); else m.set(k, Object.assign({}, t)); }); return [...m.values()].filter(t => !isZ(t.c) && Math.abs(nv(t.c)) > 1e-14); };
      const mul2 = (A, B) => { const o = []; for (const a of A) for (const b of B) { const c = S(MUL([a.c, b.c])), alt = a.alt !== b.alt, h = S(MUL([HALF, c])), add = () => S(expandAll(S(ADD([a.u, b.u])))), sub = () => S(expandAll(S(ADD([a.u, MUL([MONE, b.u])])))); if (a.k === '1') o.push({ c, alt, k: b.k, u: b.u }); else if (b.k === '1') o.push({ c, alt, k: a.k, u: a.u }); else if (a.k === 'c' && b.k === 'c') o.push({ c: h, alt, k: 'c', u: sub() }, { c: h, alt, k: 'c', u: add() }); else if (a.k === 's' && b.k === 's') o.push({ c: h, alt, k: 'c', u: sub() }, { c: S(MUL([MONE, h])), alt, k: 'c', u: add() }); else { const [s, k2] = a.k === 's' ? [a, b] : [b, a]; o.push({ c: h, alt, k: 's', u: S(expandAll(S(ADD([s.u, k2.u])))) }, { c: h, alt, k: 's', u: S(expandAll(S(ADD([s.u, MUL([MONE, k2.u])])))) }); } } return merge(o); };
      if (isTr(T)) return linP(T.u) ? merge([{ c: ONE, alt: false, k: T.f === 'cos' ? 'c' : 's', u: S(expandAll(T.u)) }]) : null;
      if (T.t === 'pow') { const e = S(T.e); if (!isInt(e) || e.p < 1n || e.p > 6n) return null; const b = trigPoly(T.b); if (!b) return null; let r = b; for (let j = 1n; j < e.p; j++) r = mul2(r, b); return r; }
      if (T.t === 'mul') { let r = null; for (const q of T.a) { const w = trigPoly(q); if (!w) return null; r = r ? mul2(r, w) : w; } return r; }
      if (T.t === 'add') { const l = T.a.map(trigPoly); return l.every(Boolean) ? merge(l.flat()) : null; }
      return null;
    }
    const trNode = t => t.k === '1' ? (t.alt ? POW(MONE, X) : ONE) : S(MUL([t.alt ? POW(MONE, X) : ONE, FN(t.k === 'c' ? 'cos' : 'sin', t.u)])), trH = t => t.k === '1' ? (t.alt ? '(−1)<sup><i>n</i></sup>' : '1') : (t.alt ? '(−1)<sup><i>n</i></sup> ' : '') + (t.k === 'c' ? 'cos ' : 'sin ') + (isAtomArg(S(t.u)) ? hn(t.u) : par(hn(t.u)));
    const polyH = l => hn(S(ADD(l.map(t => MUL([t.c, trNode(t)])))));
    // знак выражения при больших n
    function signG(g0) { g0 = S(g0); if (!hasX(g0)) return Math.sign(nv(g0)); if (posP(g0)) return 1; if (posP(S(MUL([MONE, g0])))) return -1; const v = lead(g0, CN); if (v && !v.sides) { const L = valueInf(g0); if (L && L.L) return Math.sign(nv(L.L.c)); } return 0; }
    // главная часть + остаток с абсолютно сходящимся рядом
    function mainRest(q) { const L = lead(q, CN); if (!L || L.sides || hasFact(q)) return null; const v0 = S(L.n); if (eqN(v0, q)) return null; const d = S(ADD([q, MUL([MONE, v0])])), sd = signG(d); if (!sd) return null; const d1 = sd < 0 ? S(MUL([MONE, d])) : d, r = posAuto(d1, mod('<i>r<sub>n</sub></i>')); return r && r.conv ? { v0, d1, r } : null; }
    // ∑ (−1)ⁿq: Лейбниц, иначе разбиение множителя, иначе главная часть
    function altTry(q, n0, nm) {
      nm = nm || bn; const l0 = T.lei(q, n0, nm); if (l0.ok && l0.conv) return l0; if (l0.none) return l0; const fs = factorsOf(S(q)), un = '<i>u<sub>n</sub></i>', W = '<i>w<sub>n</sub></i>', alt1 = '(−1)<sup><i>n</i></sup>', cn = '<i>c<sub>n</sub></i>';
      for (const w of fs) { const z = splitW(w, fs, nm); if (!z) continue; const l = T.lei(z.u, n0, un); if (!l.ok || !l.conv) continue; return { ok: true, conv: true, tag: 'признак Лейбница', steps: [z.head, { cap: 'Ряд ' + SUM(alt1 + un), h: ['применяем признак Лейбница'] }, ...l.steps, { cap: 'Ряд ' + SUM(alt1 + un + z.D), h: z.prod.concat(['⇒ по признаку Лейбница ряд сходится']) }, { cap: 'Вывод', h: [th('lin'), 'оба ряда сходятся ⇒ сходится и ' + SUM(alt1 + nm)] }] }; }
      const mr = mainRest(q); if (mr) { const vv = '<i>v<sub>n</sub></i>', D = '<i>r<sub>n</sub></i>', l = T.lei(mr.v0, n0, vv); if (l.ok && l.conv) return { ok: true, conv: true, tag: 'признак Лейбница', steps: [{ cap: 'Выделяем главную часть', h: [th('lin'), nm + ' = ' + hn(q), nm + ' = ' + vv + ' + ' + D + ', где ' + vv + ' = ' + hn(mr.v0)] }, { cap: 'Ряд ' + SUM(alt1 + vv), h: [vv + ' = ' + hn(mr.v0) + ', применяем признак Лейбница'] }, ...l.steps, { cap: 'Ряд ' + SUM(alt1 + D), h: [mod(D) + ' = ' + hn(mr.d1) + (posP(mr.d1) ? '' : ' с некоторого номера')] }, ...mr.r.steps, { cap: 'Для остатка', h: [th('abs'), '⇒ ' + SUM(alt1 + D) + ' сходится'] }, { cap: 'Вывод', h: ['оба ряда сходятся ⇒ сходится и их сумма'] }] }; }
      return l0;
    }
    // множитель w монотонно → L ≠ 0: u·w = L·u ± u·δ, δ = |w − L| убывает к 0
    function splitW(w, fs, nm) {
      if (!hasX(w)) return null; const V = val(w, CN); if (!V || V.k !== 'num' || isC0(V)) return null; const m = monoP(w); if (!m || !m.d) return null; const u = S(MUL(fs.filter(z => z !== w).concat([ONE]))); if (!hasX(u)) return null;
      const un = '<i>u<sub>n</sub></i>', W = '<i>w<sub>n</sub></i>', D = '<i>δ<sub>n</sub></i>', L = R(V.c), up = m.d > 0, Lp = S(V.c).t === 'add' ? par(L) : L;
      return { u, D, head: { cap: 'Разбиваем множитель', h: [nm + ' = ' + un + W + ', ' + un + ' = ' + hn(u) + ', ' + W + ' = ' + hn(w)].concat(m.why, [W + (up ? ' возрастает' : ' убывает') + suf(m.m) + ', ' + W + ' → ' + valH(V), D + ' = ' + (up ? L + ' − ' + W : W + ' − ' + (nv(V.c) < 0 ? par(L) : L)) + ' ⇒ ' + D + GE + '0, убывает и → 0', nm + ' = ' + (isVal(S(V.c), 1) ? '' : Lp + DOT) + un + (up ? ' − ' : ' + ') + un + D]) },
        prod: [un + ' и ' + D + ' неотрицательны, убывают и → 0 ⇒ ' + un + D + ' тоже убывает и → 0'] };
    }
    // чем доказать равномерную сходимость вплоть до конца: модули сходятся или остаток ряда Лейбница
    function endU(b, abs, alt, n0) { if (abs) return { k: 'abs', b }; if (!alt) return null; const l = T.lei(b, n0, bn), d = l.ok && l.conv && decP(b, bn); return d ? { k: 'lei', b, rows: d.rows } : null; }
    // границы частичных сумм ∑cos(αk + β), с (−1)ᵏ и без
    const dirB = t => { const a = S(MUL([HALF, linP(t.u).a])), ah = isAtomArg(a) ? R(a) : par(R(a)); return { M: S(POW(FN('abs', FN(t.alt ? 'cos' : 'sin', a)), MONE)), h: '|' + (t.alt ? 'cos ' : 'sin ') + ah + '|', mul: '2 ' + (t.alt ? 'cos ' : 'sin ') + ah }; };
    function dirTry(G, t, nm) {               // ∑ G·cos(αn + β)
      nm = nm || bn; const B = dirB(t), cn = '<i>c<sub>n</sub></i>', V = val(G, CN); if (!isC0(V)) return null; const fs = factorsOf(S(G)); const cond = h => ({ cap: 'Условие 1: частичные суммы ограничены', h: ['умножаем сумму на ' + B.mul + ' и сокращаем соседние слагаемые: |' + SUM('<i>c<sub>k</sub></i>') + '|' + LE + frac('1', B.h)] });
      const go = (g0, n1) => { const d = decP(g0, n1), p = posP(g0); if (!d || !p) return null; const l = limSteps(g0); return { m: Math.max(d.m, p.m), steps: [{ cap: 'Признак Дирихле', h: [th('dir'), cn + ' = ' + trH(t) + ', ' + n1 + ' = ' + hn(g0)] }, cond(), { cap: 'Условие 2: ' + n1 + ' монотонно → 0', _v: V, h: d.rows.concat([LM(CN) + (S(g0).t === 'add' ? par(hn(g0)) : hn(g0))]) }, ...l.st, { cap: 'Вывод', h: ['оба условия выполнены ⇒ по признаку Дирихле ряд ' + SUM(cn + n1) + ' сходится'] }] }; };
      const r = go(G, nm); if (r) return { conv: true, tag: 'признак Дирихле', M: B, mono: r.m, steps: r.steps };
      for (const w of fs) { const z = splitW(w, fs, nm); if (!z) continue; const un = '<i>u<sub>n</sub></i>', r2 = go(z.u, un); if (!r2) continue; return { conv: true, tag: 'признак Дирихле', steps: [z.head, ...r2.steps, { cap: 'Ряд ' + SUM(cn + un + z.D), h: z.prod.concat(['⇒ по признаку Дирихле ряд сходится']) }, { cap: 'Вывод', h: [th('lin'), 'оба ряда сходятся ⇒ сходится и ' + SUM(cn + nm)] }] }; }
      const mr = mainRest(G); if (mr) { const vv = '<i>v<sub>n</sub></i>', D = '<i>r<sub>n</sub></i>', r3 = go(mr.v0, vv); if (r3) return { conv: true, tag: 'признак Дирихле', steps: [{ cap: 'Выделяем главную часть', h: [th('lin'), nm + ' = ' + vv + ' + ' + D + ', где ' + vv + ' = ' + hn(mr.v0)] }, ...r3.steps, { cap: 'Остаток', h: ['|' + cn + D + '|' + LE + mod(D) + ' = ' + hn(mr.d1) + (posP(mr.d1) ? '' : ' с некоторого номера')] }, ...mr.r.steps, { cap: 'Вывод', h: [th('abs'), 'ряд с остатком сходится абсолютно ⇒ сходится и сумма двух рядов'] }] }; }
      return null;
    }
    const isAltOnly = l => l.every(t => t.k === '1');
    // ряд с колебаниями: разбиваем на ∑ G_e·e
    function oscSer(f, n0) {
      f = S(f); let ts = termsOf(f); const an1 = an, split = t => { const fs = factorsOf(S(t)), tr = [], gs = []; for (const q of fs) { if (!hasX(q)) { tr.push(q); continue; } if (hasOsc(q) || sgAlt(q)) { const w = trigPoly(q); if (!w) return null; tr.push(q); } else gs.push(q); } return { g: S(MUL(gs.concat([ONE]))), T: S(MUL(tr.concat([ONE]))) }; };
      let P = ts.map(split); if (P.some(z => !z)) { try { ts = termsOf(S(expandAll(f))); } catch (e) { return null; } P = ts.map(split); if (P.some(z => !z)) return null; }
      if (!P.some(z => hasOsc(z.T))) return null;
      const single = P.length === 1 || P.every(z => eqN(z.g, P[0].g)), g0 = P[0].g, Tn = single ? S(ADD(P.map(z => z.T))) : null, sg = single ? signG(g0) : 1; if (single && !sg) return null; const gp = single ? (sg < 0 ? S(MUL([MONE, g0])) : g0) : null;
      const tl = single ? trigPoly(Tn) : null, m = new Map(); (single ? tl.map(t => ({ g: gp, t: sg < 0 ? Object.assign({}, t, { c: S(MUL([MONE, t.c])) }) : t })) : P.flatMap(z => (trigPoly(z.T) || []).map(t => ({ g: z.g, t })))).forEach(({ g, t }) => { const k = t.alt + t.k + (t.u ? key(t.u) : ''), o = m.get(k); if (o) { o.G = S(ADD([o.G, MUL([t.c, g])])); } else m.set(k, { t: Object.assign({}, t, { c: ONE }), G: S(MUL([t.c, g])) }); });
      const comps = [...m.values()].filter(c => !isZ(c.G)); if (!comps.length) return null; const plain = single && comps.length === 1 && isTr(S(Tn)) || single && comps.length === 1; const hs = '<i>u<sub>n</sub></i>', exp0 = [];
      const Th = single ? hn(Tn) : ''; if (single && !eqN(S(ADD(tl.map(t => MUL([t.c, trNode(t)])))), S(Tn))) exp0.push({ cap: 'Преобразуем в сумму', h: [th('trg'), (S(Tn).t === 'add' ? par(Th) : Th) + ' = ' + polyH(tl)] });
      /* общий член не стремится к 0 */
      const lims = comps.map(c => hasX(c.G) ? val(c.G, CN) : { k: 'num', c: c.G }); if (lims.some(v => !v || v.k === 'dne' || v.k === 'dom')) return null;
      if (lims.some(v => !isC0(v))) {
        const nz = comps.filter((c, i) => !isC0(lims[i])), st = []; if (!single && nz.length < comps.length && nz.length === 1 && nz[0].t.k === '1' && !nz[0].t.alt) { return { conv: false, abs: false, tags: ['необходимый признак'], steps: [{ cap: 'Необходимый признак', h: [th('nec'), 'слагаемые с sin и cos → 0, остаётся ' + hn(nz[0].G) + ' → ' + valH(lims[comps.indexOf(nz[0])]), '⇒ ' + an + ' не стремится к 0 ⇒ ряд расходится'] }] }; }
        if (!single) return null; const V = hasX(gp) ? val(gp, CN) : { k: 'num', c: gp }; if (hasX(gp)) st.push('множитель ' + hn(gp) + ' → ' + valH(V) + ', поэтому из ' + an + ' → 0 следовало бы ' + (Th.length > 30 ? '<i>T<sub>n</sub></i>' : Th) + ' → 0'); 
        if (tl.length === 1) { const t = tl[0], u = hn(t.u), l = linP(t.u), ah = isAtomArg(S(l.a)) ? R(l.a) : par(R(l.a)), s = t.k === 's', uh = isAtomArg(S(t.u)) ? u : par(u); return { conv: false, abs: false, tags: ['необходимый признак'], steps: exp0.concat([{ cap: 'Необходимый признак', h: [th('nec'), an + ' = ' + hn(f)].concat(st) }, { cap: 'Почему ' + (s ? 'синус' : 'косинус') + ' не стремится к 0', h: ['от противного: пусть ' + (s ? 'sin ' : 'cos ') + uh + ' → 0', 'тогда и следующий член ' + (s ? 'sin ' : 'cos ') + par(u + ' + ' + R(l.a)) + ' = ' + (s ? 'sin ' + uh + ' cos ' + ah + ' + cos ' + uh + ' sin ' + ah : 'cos ' + uh + ' cos ' + ah + ' − sin ' + uh + ' sin ' + ah) + ' → 0', 'sin ' + ah + ' ≠ 0 ⇒ ' + (s ? 'cos ' : 'sin ') + uh + ' → 0', 'но sin² + cos² = 1 — противоречие'] }, { cap: 'Вывод', h: [an + ' не стремится к 0 ⇒ по необходимому признаку ряд расходится'] }]) }; }
        const t2 = trigPoly(S(POW(Tn, N(2)))); if (!t2) return null; const mean = t2.find(t => t.k === '1' && !t.alt); if (!mean || nv(mean.c) <= 0) return null; return { conv: false, abs: false, tags: ['необходимый признак'], steps: exp0.concat([{ cap: 'Необходимый признак', h: [th('nec'), an + ' = ' + hn(f)].concat(st) }, { cap: 'Почему ' + '<i>T<sub>n</sub></i> не стремится к 0', h: ['<i>T<sub>n</sub></i> = ' + Th, '<i>T<sub>n</sub></i><sup>2</sup> = ' + polyH(t2), 'суммы синусов, косинусов и (−1)<sup><i>n</i></sup> ограничены ⇒ среднее арифметическое <i>T<sub>n</sub></i><sup>2</sup> → ' + R(nice(mean.c)), th('avg'), 'если бы <i>T<sub>n</sub></i> → 0, среднее стремилось бы к 0 — противоречие'] }, { cap: 'Вывод', h: [an + ' не стремится к 0 ⇒ по необходимому признаку ряд расходится'] }]) };
      }
      /* абсолютная сходимость сравнением */
      if (single) { const r = posAuto(gp, bn), iv = ival(Tn); const M = iv ? (nv(absC(iv.lo)) > nv(absC(iv.hi)) ? absC(iv.lo) : absC(iv.hi)) : S(ADD(tl.map(t => absC(t.c)))); if (!r) return null; const ch = isVal(S(M), 1) ? '' : R(S(M)) + DOT;
        if (r.conv) return { conv: true, abs: true, tags: ['признак сравнения', r.tag], steps: [{ cap: 'Оцениваем модуль', h: [th('cmp')].concat(iv ? iv.rows : ['|' + polyH(tl) + '|' + LE + R(M)], [aN + LE + ch + bn + ', где ' + bn + ' = ' + hn(gp)]) }, ...r.steps, { cap: 'Вывод', h: [SUM(bn) + ' сходится ⇒ по признаку сравнения сходится ' + SUM(aN), th('abs'), '⇒ ряд сходится, причём абсолютно'] }] };
        // условная или расходимость
        const mn = tl.find(t => t.k === '1' && !t.alt), os = tl.filter(t => !(t.k === '1' && !t.alt)), parts = []; for (const t of os) { const r2 = t.k === '1' ? altTry(gp, n0, bn) : dirTry(gp, t, bn); if (!r2 || !r2.conv) return null; parts.push({ t, r: r2 }); }
        const many = tl.length > 1, st = [{ cap: many ? 'Разбиваем ряд' : 'Обозначения', h: (many ? [th('lin')] : []).concat([an + ' = ' + bn + DOT + (tl.length > 1 || S(tl[0].c).t === 'add' ? par(polyH(tl.map(t => sg < 0 ? Object.assign({}, t, { c: S(MUL([MONE, t.c])) }) : t))) : polyH(tl.map(t => sg < 0 ? Object.assign({}, t, { c: S(MUL([MONE, t.c])) }) : t))), bn + ' = ' + hn(gp)]) }];
        const one = (z, i) => (many ? [{ cap: 'Ряд ' + SUM(bn + ' ' + trH(z.t)), h: ['числовой множитель на сходимость не влияет'] }] : []).concat(z.r.steps); const seenD = []; const body = parts.flatMap((z, i) => { if (i && z.t.k !== '1' && seenD.length) { const B = dirB(z.t); return [{ cap: 'Ряд ' + SUM(bn + ' ' + trH(z.t)), h: ['так же: |' + SUM(trH(z.t).replace(/<i>n<\/i>/g, '<i>k</i>')) + '|' + LE + frac('1', B.h) + ', ' + bn + ' монотонно → 0 ⇒ по признаку Дирихле сходится'] }]; } if (z.t.k !== '1') seenD.push(1); return one(z, i); });
        if (mn) return { conv: false, abs: false, tags: ['свойство рядов', 'признак Дирихле'], steps: exp0.concat(st, body, [{ cap: 'Ряд ' + SUM(bn), h: [bn + ' = ' + hn(gp)] }, ...r.steps, { cap: 'Вывод', h: [th('lin'), 'все ряды с колебаниями сходятся, а ' + SUM(R(nice(mn.c)) === '1' ? bn : R(nice(mn.c)) + DOT + bn) + ' расходится', '⇒ ряд расходится'] }]) };
        // почему не абсолютно: |T| ≥ T²/M
        const T2 = S(POW(Tn, N(2))), t2 = trigPoly(T2), mm = t2 && t2.find(t => t.k === '1' && !t.alt); let stM = null; if (t2 && mm && nv(mm.c) > 0 && t2.filter(t => t !== mm).every(t => { if (t.k === '1') { const l = altTry(gp, n0); return l.ok && l.conv; } return !!decP(gp, bn) || !!dirTry(gp, t, bn); })) { const ot = t2.filter(t => t !== mm), Mh = R(S(M)), T0 = tl.length === 1 && isVal(absC(tl[0].c), 1) ? trH(tl[0]) : '<i>T<sub>n</sub></i>', T0s = T0 === '<i>T<sub>n</sub></i>'; const m1 = isVal(S(M), 1);
          stM = exp0.concat([{ cap: 'Ряд из модулей', h: [th('cmp')].concat(T0s ? ['<i>T<sub>n</sub></i> = ' + Th] : [], ['|' + T0 + '|' + LE + Mh + ' ⇒ |' + T0 + '|' + GE + (m1 ? (T0s ? T0 + '<sup>2</sup>' : par(T0) + '<sup>2</sup>') : frac(T0s ? T0 + '<sup>2</sup>' : par(T0) + '<sup>2</sup>', Mh)), (T0s ? T0 : par(T0)) + '<sup>2</sup> = ' + polyH(t2), aN + ' = ' + bn + DOT + '|' + T0 + '|' + GE + (m1 ? '' : frac('1', Mh) + DOT) + bn + par(polyH(t2)) + ', ' + bn + ' = ' + hn(gp)]) }, { cap: 'Ряд ' + SUM(bn), h: [bn + ' = ' + hn(gp)] }, ...r.steps, { cap: 'Остальные слагаемые', h: ot.some(t => t.k !== '1') ? [th('dir')] : [] }]); const ox = stM[stM.length - 1]; ot.forEach(t => ox.h.push(t.k === '1' ? SUM('(−1)<sup><i>n</i></sup>' + bn) + ' сходится (' + (altTry(gp, n0).tag || 'признак Лейбница') + ')' : '|' + SUM(trH(t).replace(/<i>n<\/i>/g, '<i>k</i>')) + '|' + LE + frac('1', dirB(t).h) + ' ⇒ ' + SUM(bn + ' ' + trH(t)) + ' сходится')); const dd = decP(gp, bn); if (dd) ox.h.push(...dd.rows, bn + ' → 0'); stM.push({ cap: 'Вывод про модули', h: [th('lin'), 'расходящийся ряд плюс сходящиеся ⇒ меньший ряд расходится', '⇒ ' + SUM(aN) + ' расходится'] }); }
        const tg = uniq(parts.map(z => z.r.tag)); return { conv: true, abs: stM ? false : undefined, tags: tg, tagsM: ['признак сравнения'], stepsM: stM, steps: exp0.concat(st, body, many ? [{ cap: 'Вывод', h: ['все ряды сходятся ⇒ сходится и их сумма'] }] : []), g: gp, tl, parts };
      }
      /* несколько разных множителей */
      const N0 = i => '<i>a<sub>n</sub></i><sup>' + '(' + (i + 1) + ')</sup>', head = { cap: 'Разбиваем ряд', h: [th('lin')].concat(comps.map((c, i) => (i ? '+ ' : an + ' = ') + (S(c.G).t === 'add' ? par(hn(c.G)) : hn(c.G)) + (c.t.k === '1' && !c.t.alt ? '' : DOT + trH(c.t)))) }, out = [head], res = []; for (const c of comps) { const s = signG(c.G); if (!s) return null; const G = s < 0 ? S(MUL([MONE, c.G])) : c.G, ra = posAuto(G, bn); if (!ra) return null; let rc1 = null; if (!ra.conv && !(c.t.k === '1' && !c.t.alt)) { rc1 = c.t.k === '1' ? altTry(G, n0, bn) : dirTry(G, c.t, bn); if (!rc1 || !rc1.conv) return null; } const nm1 = c.t.k === '1' && !c.t.alt ? bn : bn + ' ' + trH(c.t); res.push({ c, abs: ra.conv, conv: ra.conv || !!rc1, ra }); out.push({ cap: 'Ряд ' + SUM(nm1), h: [bn + ' = ' + hn(G)].concat(ra.conv && nm1 !== bn ? ['|' + nm1 + '|' + LE + bn] : []) }, ...(rc1 || ra).steps); if (ra.conv && nm1 !== bn) out.push({ cap: 'Вывод по этому ряду', h: [th('cmp'), th('abs'), 'сходится абсолютно'] }); }
      const conv = res.every(z => z.conv), ab = res.every(z => z.abs), slow = res.filter(z => !z.abs); out.push({ cap: 'Вывод', h: [conv ? 'все ряды сходятся ⇒ сходится и их сумма' : 'один ряд расходится, остальные сходятся ⇒ сумма расходится'] }); if (!conv && res.filter(z => !z.conv).length > 1) return null;
      let stM = null, abs = conv && ab; if (conv && !ab) { if (slow.length === 1) { const z = slow[0], sub = z.c.t.k === '1' ? null : oscSer(S(MUL([z.c.G, trNode(z.c.t)])), n0); if (z.c.t.k === '1' || sub && sub.stepsM) stM = [{ cap: 'Почему не абсолютно', h: ['остальные ряды сходятся абсолютно, поэтому ' + SUM(aN) + ' сошёлся бы только вместе с рядом модулей для ' + hn(S(MUL([z.c.G, trNode(z.c.t)])))] }].concat(z.c.t.k === '1' ? z.ra.steps : sub.stepsM); } if (!stM) abs = undefined; }
      return { conv, abs, tags: uniq(res.map(z => z.abs ? 'признак сравнения' : z.c.t.k === '1' ? 'признак Лейбница' : 'признак Дирихле')), tagsM: [], steps: out, stepsM: abs === true ? [{ cap: 'Абсолютная сходимость', h: ['каждый из рядов сходится абсолютно ⇒ сумма тоже'] }] : stM };
    }
    const foldEv = n => { n = S(n); if (!hasX(n) || n.t === 'var') return n; const p = sgAlt(n); if (p && !p.alt) return N(BigInt(p.s)); if (n.t === 'pow' && hasX(n.e) && !p && (hasX(n.b) && !hasYc(n.b))) { const l = linear(S(expandAll(n.e))); if (l && isInt(l.a) && isInt(l.b)) { const [c] = splitCoef(n.b), nb = S(MUL([MONE, n.b])); if (nv(c) < 0 || !posP(n.b) && posP(nb)) return S(MUL([POW(MONE, n.e), POW(nb, n.e)])); } } if (n.a) return S({ t: n.t, a: n.a.map(foldEv) }); if (n.t === 'pow') return S(POW(foldEv(n.b), foldEv(n.e))); return S(FN(n.f, foldEv(n.u))); };   // (−1)²ⁿ → 1
    // sin(π√(n²+1)) → (−1)ⁿ·sin(π(√(n²+1) − n))
    function reduceTrig(f) {
      const st = []; const go = n => { n = S(n); if (!hasX(n) || n.t === 'var') return n; if (isTr(n) || n.t === 'fn' && n.f === 'tan') { const u = S(n.u); if (linP(u)) return n; const v = val(u, CN); if (!v || v.k !== 'inf') return n; const a0 = val(S(MUL([u, POW(X, MONE)])), CN); if (!a0 || a0.k !== 'num' || isZ(a0.c)) return n; const a = nice(a0.c); let d = S(ADD([u, MUL([MONE, a, X])])); const b0 = val(d, CN); if (!b0 || b0.k !== 'num') return n; const b = nice(b0.c); let r = S(ADD([d, MUL([MONE, b])])); try { const [k, z] = splitCoef(S(MUL([r, POW(CPI, MONE)]))); void k; void z; } catch (e) {}
          const pi = !!piK(a), w = pi ? S(expandAll(S(MUL([u, POW(CPI, MONE)])))) : u, a1 = pi ? piK(a) : a, b1 = pi ? S(MUL([b, POW(CPI, MONE)])) : b; let rr = S(ADD([w, MUL([MONE, a1, X]), MUL([MONE, b1])])); const cj = conjN(rr); if (cj) rr = cj.n; else { try { const tg = together(rr); rr = S(MUL([S(expandAll(S(MUL(tg.nf.concat([ONE]))))), POW(S(MUL(tg.df.concat([ONE]))), MONE)])); } catch (e) {} } if (!isC0(val(rr, CN))) return n;
          const rho = pi ? S(MUL([CPI, rr])) : rr, L = S(ADD([MUL([a, X]), b])); st.push({ cap: 'Приводим аргумент', h: [hn(u) + ' = ' + hn(L) + ' + <i>ρ<sub>n</sub></i>, где <i>ρ<sub>n</sub></i> = ' + hn(rho) + ' → 0'].concat(cj ? [hint(cj.why)] : []) });
          const pr = (k, l, b9) => { const m = piK(a); if (m && isInt(m)) return S(MUL([m.p % 2n !== 0n ? POW(MONE, X) : ONE, FN(k, b9)])); return FN(k, l); }; const sL = pr('sin', L, b), cL = pr('cos', L, b), ex = n.f === 'sin' ? S(ADD([MUL([sL, FN('cos', rho)]), MUL([cL, FN('sin', rho)])])) : n.f === 'cos' ? S(ADD([MUL([cL, FN('cos', rho)]), MUL([MONE, sL, FN('sin', rho)])])) : null; if (!ex) { st.pop(); const m = piK(a); if (m && isInt(m)) { st.push({ cap: 'Приводим аргумент', h: [hn(u) + ' = ' + hn(L) + ' + ' + hn(rho), 'период тангенса π'] }); return S(FN('tan', S(ADD([b, rho])))); } return n; } st[st.length - 1].h.push(hn(n) + ' = ' + hn(ex)); return ex; }
        if (n.a) return S({ t: n.t, a: n.a.map(go) }); if (n.t === 'pow') return S(POW(go(n.b), go(n.e))); return S(FN(n.f, go(n.u))); };
      const g1 = go(f); return st.length ? { f: foldEv(g1), steps: st } : null;
    }
    // sin n в знаменателе: выделяем ряд без него, остаток оцениваем
    function dropOsc(f) {
      let hit = false; const zero = n => { n = S(n); if (!hasX(n) || n.t === 'var') return n; if (oscA(n) || sgAlt(n)) { hit = true; return ZERO; } if (n.a) return S({ t: n.t, a: n.a.map(zero) }); if (n.t === 'pow') return S(POW(zero(n.b), n.e)); return S(FN(n.f, zero(n.u))); };
      const go = n => { n = S(n); if (n.t === 'pow' && !hasX(n.e) && n.b.t === 'add' && (hasOsc(n.b) || has(n.b, sgAlt))) return S(POW(zero(n.b), n.e)); if (n.a) return S({ t: n.t, a: n.a.map(go) }); return n; };
      const m = go(f); if (!hit || eqN(m, f)) return null; let d = S(ADD([f, MUL([MONE, m])])); try { const t = together(d); d = S(MUL([S(expandAll(S(MUL(t.nf.concat([ONE]))))), POW(S(MUL(t.df.concat([ONE]))), MONE)])); } catch (e) {} let b; try { b = bnd2(d, true); } catch (e) { if (!e.no && !e.lim) throw e; return null; } if (b.rows.some(r => /<!--w-->/.test(r)) || Math.abs(nv(b.q) - 1) > 1e-12 && nv(b.q) > 1 || Math.abs(nv(b.q) - 1) < 1e-12 && -nval(b.p) <= 1) return null; return { m, d, b };
    }
    // у sin n, cos 2n + 3 и т. п. предела нет: доказательство для натуральных n
    function noLim(A) {
      const tp = trigPoly(A); if (!tp) return null; const os = tp.filter(t => !(t.k === '1' && !t.alt)); if (!os.length) return null; const mn = tp.find(t => t.k === '1' && !t.alt), c0 = mn ? mn.c : ZERO;
      if (os.length === 1 && os[0].k !== '1' && !os[0].alt) { const t = os[0], l = linP(t.u), u = hn(t.u), uh = isAtomArg(S(t.u)) ? u : par(u), a = isAtomArg(S(l.a)) ? R(l.a) : par(R(l.a)), s = t.k === 's', p1 = par(u + ' + ' + R(l.a)), p2 = par(u + ' − ' + R(l.a)); return [{ cap: 'Предела нет: от противного', h: ['пусть ' + (s ? 'sin ' : 'cos ') + uh + ' → <i>L</i>', 'тогда и соседние члены → <i>L</i>, поэтому их разность → 0:', s ? 'sin ' + p1 + ' − sin ' + p2 + ' = 2 sin ' + a + ' cos ' + uh + ' → 0 ⇒ cos ' + uh + ' → 0' : 'cos ' + p2 + ' − cos ' + p1 + ' = 2 sin ' + a + ' sin ' + uh + ' → 0 ⇒ sin ' + uh + ' → 0', s ? 'и так же cos ' + p2 + ' − cos ' + p1 + ' = 2 sin ' + a + ' sin ' + uh + ' → 0 ⇒ sin ' + uh + ' → 0' : 'и так же sin ' + p1 + ' − sin ' + p2 + ' = 2 sin ' + a + ' cos ' + uh + ' → 0 ⇒ cos ' + uh + ' → 0', 'но sin² + cos² = 1 — противоречие'] }]; }
      const T0 = S(ADD(os.map(t => MUL([t.c, trNode(t)])))), t2 = trigPoly(S(POW(T0, N(2)))), m2 = t2 && t2.find(t => t.k === '1' && !t.alt); if (!m2 || nv(m2.c) <= 0) return null; return [{ cap: 'Предела нет: от противного', h: [th('avg'), an + ' = ' + (isZ(c0) ? '' : R(c0) + ' + ') + '<i>T<sub>n</sub></i>, <i>T<sub>n</sub></i> = ' + polyH(os), 'среднее арифметическое <i>T<sub>n</sub></i> → 0, так как суммы синусов, косинусов и (−1)<sup><i>n</i></sup> ограничены', 'если бы предел был, то <i>T<sub>n</sub></i> → 0', 'но среднее <i>T<sub>n</sub></i><sup>2</sup> → ' + R(nice(m2.c)) + ' ≠ 0 — противоречие'] }];
    }
    function noLim2(A) { const r = noLim(A); if (r) return r; const fs = factorsOf(S(A)), T0 = S(MUL(fs.filter(q => !hasX(q) || hasOsc(q)).concat([ONE]))), g1 = S(MUL(fs.filter(q => hasX(q) && !hasOsc(q)).concat([ONE]))); if (!hasX(g1) || !hasOsc(T0)) return null; const v = val(g1, CN), z = v && (v.k === 'num' && !isC0(v) || v.k === 'inf') && noLim(T0); return z ? [{ cap: 'Множитель', h: [hn(g1) + ' → ' + valH(v) + (v.k === 'num' ? ' ≠ 0' : '') + ', поэтому предел ' + an + ' означал бы предел у ' + hn(T0)] }].concat(z) : null; }
    /* ---------- функциональные ряды: ∑ uₙ(x) ---------- */
    Object.assign(TH, {
      fun: '<b>Область сходимости</b> функционального ряда ∑ <i>u<sub>n</sub></i>(<i>x</i>) — множество тех <i>x</i>, при которых сходится числовой ряд.',
      wei: '<b>Признак Вейерштрасса.</b> Если |<i>u<sub>n</sub></i>(<i>x</i>)| ≤ <i>M<sub>n</sub></i> при всех <i>x</i> ∈ <i>E</i> и числовой ряд ∑ <i>M<sub>n</sub></i> сходится, то ∑ <i>u<sub>n</sub></i>(<i>x</i>) сходится на <i>E</i> абсолютно и равномерно.',
      ab4: '<b>Равномерная сходимость и конец.</b> Если ряд из непрерывных функций сходится равномерно на промежутке, то он сходится и в его концах.'
    });
    const hasYc = n => has(n, z => z.t === 'const' && z.name === 'Y'), toX = n => S(replaceKey(n, 'Y', X)), atY = (n, v) => { v = S(v); if (isZ(v)) { const z = q => { q = S(q); if (!hasYc(q)) return q; if (q.t === 'pow' && hasX(q.e) && !hasX(q.b) && Math.abs(evalNode(S(replaceKey(q.b, 'Y', ZERO)), 1)) < 1e-300 && evalNode(S(replaceKey(q.e, 'Y', ZERO)), NST) > 0) return ZERO; if (q.t === 'const') return q; if (q.a) return S({ t: q.t, a: q.a.map(z) }); if (q.t === 'pow') return S(POW(z(q.b), z(q.e))); return S(FN(q.f, z(q.u))); }; n = z(n); } return foldEv(S(replaceKey(n, 'Y', v))); }, atYs = (n, v) => { try { return atY(n, v); } catch (e) { return null; } }, xx = '<i>x</i>', unx = '<i>u<sub>n</sub></i>(<i>x</i>)', hY = n => hn(n), FAIL = () => { throw new Error('Не умею исследовать этот ряд'); };
    // корни E(x) = c; точные, где получается
    function solveEq(E, c) {
      E = S(E); c = S(c); const pt = z => ({ node: z, v: nv(z) }); if (!hasX(E)) return []; if (E.t === 'var') return [pt(c)];
      try { const t = together(S(ADD([E, MUL([MONE, c])]))), P = t.nf.map(z => S(z)); if (P.every(z => !hasX(z) || polyCoeffs(S(expandAll(z)))) && t.df.every(z => polyCoeffs(S(expandAll(S(z)))))) { const o = []; for (const z of P) if (hasX(z)) for (const r of polyRoots(polyCoeffs(S(expandAll(z))))) o.push(r.node ? { node: nice(r.node), v: r.v } : { node: null, v: r.v }); return o.filter(z => Math.abs(evalNode(E, z.v) - nv(c)) < 1e-6 * Math.max(1, Math.abs(nv(c)))); } } catch (e) {}
      const cv = nv(c), all = l => l.some(z => !z) ? null : l.flat();
      if (E.t === 'fn') { if (E.f === 'ln') return solveEq(E.u, FN('exp', c)); if (E.f === 'exp') return cv > 0 ? solveEq(E.u, FN('ln', c)) : []; if (E.f === 'arctan') return Math.abs(cv) < Math.PI / 2 ? solveEq(E.u, cv < 0 ? MUL([MONE, FN('tan', MUL([MONE, c]))]) : FN('tan', c)) : []; if (E.f === 'abs') return cv < 0 ? [] : isZ(c) ? solveEq(E.u, c) : all([solveEq(E.u, c), solveEq(E.u, MUL([MONE, c]))]); if (E.f === 'sinh' || E.f === 'tanh') return isZ(c) ? solveEq(E.u, ZERO) : null; return null; }
      if (E.t === 'pow' && !hasX(E.b)) return cv > 0 ? solveEq(E.e, MUL([FN('ln', c), POW(FN('ln', E.b), MONE)])) : [];
      if (E.t === 'pow' && !hasX(E.e)) { const p = S(E.e), ip = S(POW(p, MONE)); if (isZ(c)) return nv(p) > 0 ? solveEq(E.b, ZERO) : []; if (isInt(p)) { if (p.p % 2n === 0n) return cv < 0 ? [] : all([solveEq(E.b, POW(c, ip)), solveEq(E.b, MUL([MONE, POW(c, ip)]))]); return solveEq(E.b, cv > 0 ? POW(c, ip) : MUL([MONE, POW(MUL([MONE, c]), ip)])); } return cv < 0 ? [] : solveEq(E.b, POW(c, ip)); }
      if (E.t === 'mul') { const k = S(MUL(E.a.filter(z => !hasX(z)).concat([ONE]))), r = E.a.filter(hasX); if (isZ(c)) return all(r.map(z => solveEq(z, ZERO))); if (r.length === 1) return solveEq(r[0], MUL([c, POW(k, MONE)])); }
      if (E.t === 'add') { const k = E.a.filter(z => !hasX(z)), r = E.a.filter(hasX); if (r.length === 1 && k.length) return solveEq(r[0], ADD([c, MUL([MONE, ADD(k)])])); }
      const o = scanZeros(z => evalNode(E, z) - cv, -40, 40, 16000).map(v => { const r = recog(v); return { node: r && Math.abs(evalNode(E, nv(r)) - cv) < 1e-9 * Math.max(1, Math.abs(cv)) ? r : null, v }; }); return o;
    }
    // точки, где выражение может быть не определено
    function singX(E) { const o = []; const go = n => { n = S(n); if (!hasX(n) || n.t === 'var') return; if (n.t === 'pow') { if (!hasX(n.e)) { const e = S(n.e); if (nv(e) < 0 || isNum(e) && e.q % 2n === 0n || !isNum(e)) o.push(...(solveEq(n.b, ZERO) || [])); } go(n.b); go(n.e); return; } if (n.t === 'fn') { if (n.f === 'ln') o.push(...(solveEq(n.u, ZERO) || [])); if (n.f === 'arcsin' || n.f === 'arccos') o.push(...(solveEq(n.u, ONE) || []), ...(solveEq(n.u, MONE) || [])); go(n.u); return; } if (n.a) n.a.forEach(go); }; go(E); return o; }
    function buildSet(crit, open, point) {
      const c = []; crit.filter(z => z && isFinite(z.v)).sort((a, b) => a.v - b.v).forEach(z => { const l = c[c.length - 1]; if (l && Math.abs(l.v - z.v) < 1e-9 * Math.max(1, Math.abs(z.v))) { if (!l.node) l.node = z.node; } else c.push(Object.assign({}, z)); });
      const mids = c.length ? [c[0].v - 1.37].concat(c.slice(1).map((z, i) => c[i].v + (z.v - c[i].v) * 0.4371), [c[c.length - 1].v + 1.37]) : [0.4137], op = mids.map(open), pt = c.map(point); const out = []; let cur = null; const NI = { v: -Infinity }, PI1 = { v: Infinity };
      for (let i = 0; i < op.length; i++) { if (op[i]) { if (!cur) cur = { a: i ? c[i - 1] : NI, ia: i ? pt[i - 1] : false }; } if (i < c.length) { if (cur && (!op[i + 1] || !pt[i])) { out.push(Object.assign(cur, { b: c[i], ib: pt[i] })); cur = null; } else if (!cur && pt[i] && !op[i + 1]) out.push({ a: c[i], b: c[i], ia: true, ib: true, one: true }); } } if (cur) out.push(Object.assign(cur, { b: PI1, ib: false }));
      const H1 = z => z.v === Infinity ? '+∞' : z.v === -Infinity ? '−∞' : z.node ? R(z.node) : '≈' + fmtN(z.v, 4); const html = !out.length ? '∅' : out.map(z => z.one ? '{' + H1(z.a) + '}' : (z.ia ? '[' : '(') + H1(z.a) + '; ' + H1(z.b) + (z.ib ? ']' : ')')).join(' ∪ ');
      return { html, out, has: v => out.some(z => (v > z.a.v + 1e-9 || z.ia && Math.abs(v - z.a.v) <= 1e-9) && (v < z.b.v - 1e-9 || z.ib && Math.abs(v - z.b.v) <= 1e-9)), c };
    }
    const subSer = (g0, n0) => { const sv = VC, sn = NST; let r = null; try { r = isZ(S(g0)) ? { conv: true, abs: true, zero: true, items: [] } : series(g0, n0, undefined, { sub: true, lite: true }); } catch (e) { if (DBG.on) console.log('subSer', e.message, R(S(g0))); r = null; } VC = sv; NST = sn; return r; };
    const convSteps = r => { const z = r.items.find(i => i.id === 'conv'); return z ? z.steps.filter(q => !q.ans) : []; }, kindH = r => { const a = r.items.find(i => i.id === 'abs'); return !r.conv ? 'расходится' : a && /условно/.test(a.short) ? 'сходится условно' : r.abs ? 'сходится абсолютно' : 'сходится'; };
    const trY = n => has(n, z => z.t === 'fn' && ['sin', 'cos', 'tan'].includes(z.f) && hasYc(z.u));
    function funSer(f, n0) {
      f = S(f); const fs = factorsOf(joinExpY(f)), cs = [], hs = [], Gs = [], Ps = [], tr = [], gen = [], st = [{ cap: 'Функциональный ряд', h: [th('fun'), unx + ' = ' + hY(f)] }];
      for (const q of fs) { const y = hasYc(q), x = hasX(q); if (!y) { cs.push(q); continue; } if (!x) { hs.push(q); continue; }
        if (q.t === 'pow' && !hasX(q.b)) { const l = linear(S(expandAll(q.e))); if (l) { Gs.push(S(POW(q.b, l.a))); hs.push(S(POW(q.b, l.b))); continue; } }
        if (q.t === 'fn' && q.f === 'exp' || q.t === 'pow' && !hasX(q.b) && !hasYc(q.b)) { const u = S(expandAll(q.u || q.e)), d = S(diff(u)); if (!hasX(d)) { const b = q.t === 'fn' ? CE : q.b, u0 = S(subs(u, ZERO)); Gs.push(S(POW(b, d))); hs.push(S(POW(b, u0))); continue; } }
        if (q.t === 'pow' && !hasX(q.e) && !hasYc(q.b)) { const L = lead(q.b, CN); if (L && !L.sides && !L.m.E.length && isZ(L.m.q) && isZ(L.m.r) && isNum(L.m.p)) { Ps.push({ e: q.e, d: L.m.p, q }); continue; } }
        const tq = q.t === 'pow' && isInt(S(q.e)) && S(q.e).p > 0n ? q.b : q; if (tq.t === 'fn' && (tq.f === 'sin' || tq.f === 'cos')) { tr.push(q); continue; } gen.push(q); }
      const c0 = S(MUL(cs.concat([ONE]))), h0 = S(MUL(hs.concat([ONE]))), G = S(MUL(Gs.concat([ONE]))); let res;
      if (gen.length) res = genSer(f, n0, { c0, h0, G, gen, tr, st }); else if (tr.length) res = trigFun(f, n0, { c0, h0, G, tr, Ps, st }); else if (Ps.length) res = powX(f, n0, { c0, h0, G, Ps, st }); else res = geoFun(f, n0, { c0, h0, G, st });
      if (!res) { const st1 = [st[0]]; st.length = 0; st.push(...st1); res = supPow(f, n0, st) || genSer(f, n0, { st }); } if (!res) { st.length = 1; res = shiftSer(f, n0, st); } if (!res) { st.length = 1; res = twoSer(f, n0, st); }
      if (!res) FAIL(); // защита: сверяем с числовым исследованием в отдельных точках
      if (res.set) { const smp = [-7, -5, N(-7, 2), -2, N(-3, 2), -1, N(-2, 3), N(-1, 4), N(1, 5), N(1, 3), N(4, 5), 1, N(7, 5), N(5, 2), 3, 5].map(z => typeof z === 'number' ? N(BigInt(z)) : z); for (const z of smp) { const g1 = atYs(f, z); if (!g1) continue; const v = [n0 + 11, n0 + 16].map(k => evalNode(g1, k)); if (v.some(w => isNaN(w))) continue; { let hole = false; for (let k = n0; k < n0 + 40; k++) { const w = evalNode(g1, k); if ((Math.abs(w) === Infinity || isNaN(w)) && !hasFact(g1)) { hole = true; break; } } if (hole) { if (res.set.has(nval(z))) FAIL(); continue; } } const r = subSer(g1, n0); if (r && r.conv !== res.set.has(nval(z))) { if (DBG.on) console.log('ФУНКЦ. ПРОТИВОРЕЧИЕ', R(z), r.conv, res.set.html); FAIL(); } } }
      const items = [{ id: 'dom', group: 'what', name: 'Область сходимости', short: res.dom, kind: 'val', steps: clean(st.concat([{ cap: 'Ответ', h: [].concat(res.ans || [xx + ' ∈ ' + res.dom]), ans: true, _v: false }])) }]; if (res.uni) items.push({ id: 'uni', group: 'what', name: 'Равномерная сходимость', short: res.uni.short, kind: 'val', steps: clean(res.uni.steps.concat([{ cap: 'Ответ', h: [].concat(res.uni.ans), ans: true, _v: false }])) }); if (res.sum) items.push(res.sum);
      return { items, power: true, fun: true, n0, set: res.set };
    }
    // xⁿ·x²ⁿ и e^{nx}·e^{−n}: собираем степени с одинаковым основанием
    function joinExpY(f) { const go = n => { n = S(n); if (!hasX(n) || !hasYc(n)) return n; if (n.t === 'pow' && hasX(n.e)) { const b = n.b.t === 'mul' ? n.b.a : null; if (b && b.some(hasYc)) return S(MUL(b.map(z => POW(z, n.e)))); if (n.b.t === 'pow' && !hasX(n.b.e) && !hasYc(n.b.e) && isInt(S(n.b.e))) return S(POW(n.b.b, S(expandAll(MUL([n.b.e, n.e]))))); return n; } if (n.t === 'mul') return S(MUL(n.a.map(go))); return n; }; let g0 = S(f); for (let i = 0; i < 3; i++) g0 = go(g0); return g0; }
    // c(n)·h(x)·G(x)ⁿ
    function geoFun(f, n0, o) {
      const { c0, h0, G, st } = o, Gx = toX(G), hx0 = toX(h0), sp = hasX(c0) ? altSplit(c0) : { A: c0, B: null }; let q, sg = false; if (sp.B && isZ(sp.A)) { q = sp.B; sg = true; } else if (!sp.B) q = c0; else return null; const s0 = hasX(q) ? signG(q) : Math.sign(nv(q)); if (!s0) return null; if (s0 < 0) q = S(MUL([MONE, q])); const GH = hY(G), gA = posAbs(Gx) ? GH : '|' + GH + '|', un = '|' + unx + '|';
      let V, l; const upv = hasX(q) && !hasFact(q) && factorsOf(q).some(isUV);
      if (!hasX(Gx)) { const r = subSer(S(MUL([c0, POW(G, X)])), n0); if (!r) return null; const z = hasX(hx0) && !has(hx0, isTr) ? solveEq(hx0, ZERO) : [], cH = hn(S(MUL([c0, isVal(G, 1) ? ONE : POW(G, X)]))); if (!z) return null; const cr = z.concat(singX(hx0)), dh = v => isFinite(evalNode(hx0, v)); st.push({ cap: 'Множитель с x', h: [unx + ' = ' + hY(h0) + DOT + cH, 'множитель ' + hY(h0) + ' не зависит от ' + nI + ', поэтому исследуем числовой ряд ' + SUM(cH)] }, ...convSteps(r)); const set = r.conv ? buildSet(singX(hx0), dh, p => dh(p.v)) : buildSet(cr, () => false, p => dh(p.v) && Math.abs(evalNode(hx0, p.v)) < 1e-12); st.push({ cap: 'Вывод', h: [r.conv ? 'числовой ряд сходится ⇒ сходится при любом допустимом ' + xx : 'числовой ряд расходится ⇒ остаётся только ' + hY(h0) + ' = 0, где все члены равны 0'] }); if (!r.conv && has(hx0, z1 => isTr(z1))) { const u = factorsOf(hx0).find(z1 => isTr(z1)); const l = u && factorsOf(hx0).filter(hasX).length === 1 && linP(u.u); if (!l) return null; const w = S(MUL([S(ADD([u.f === 'cos' ? MUL([HALF, CPI]) : ZERO, MUL([MONE, l.b])])), POW(l.a, MONE)])), hh = (isZ(w) ? '' : R(nice(w)) + ' + ') + R(nice(S(MUL([CPI, POW(absC(l.a), MONE)])))) + '·<i>k</i>'; return { dom: xx + ' = ' + hh, ans: ['сходится только при ' + xx + ' = ' + hh + ', <i>k</i> ∈ ℤ'] }; } return { dom: set.html, set, uni: r.conv && r.abs ? { short: 'где ' + hY(h0) + ' ограничена', steps: [{ cap: 'Мажоранта', h: [th('wei'), 'если |' + hY(h0) + '|' + LE + '<i>C</i>, то |' + unx + '|' + LE + '<i>C</i>·|' + cH + '|, ряд из этих чисел сходится'] }], ans: ['сходится равномерно на любом множестве, где ' + hY(h0) + ' ограничена'] } : null }; }
      if (upv) { const rt = S(MUL(factorsOf(S(q)).map(z => { const w = z.t === 'pow' && !hasX(z.e) ? [z.b, z.e] : [z, ONE]; if (w[0].t === 'pow' && hasX(w[0].e)) return POW(w[0].b, S(expandAll(MUL([w[0].e, w[1], POW(X, MONE)])))); return POW(z, POW(X, MONE)); }))); l = limSteps(rt); V = l.V; st.push({ cap: 'Радикальный признак Коши для модулей', h: [th('kos'), '<sup class="ri"><i>n</i></sup>√' + un + ' → ' + gA + ' · lim ' + hn(rt)] }, { cap: 'Предел', _v: V, h: [LM(CN) + (rt.t === 'add' ? par(hn(rt)) : hn(rt))] }, ...l.st); }
      else { let rr; if (!hasX(q)) rr = { r: ONE, fl: [] }; else try { rr = ratioN(q); } catch (e) { return null; } l = limSteps(rr.r); V = l.V; st.push({ cap: 'Признак Даламбера для модулей', h: [th('dal'), 'фиксируем ' + xx + ', берём ряд из модулей:'].concat(rr.fl, [frac('|<i>u</i><sub><i>n</i>+1</sub>(<i>x</i>)|', un) + ' = ' + gA + (isVal(rr.r, 1) ? '' : ' · ' + (rr.r.t === 'add' ? par(hn(rr.r)) : hn(rr.r)))]) }); if (hasX(rr.r)) st.push({ cap: 'Предел множителя', _v: V, h: [LM(CN) + (rr.r.t === 'add' ? par(hn(rr.r)) : hn(rr.r))] }, ...l.st); }
      if (!V || !['num', 'inf'].includes(V.k)) return null; const defd = v => isFinite(evalNode(Gx, v)) && isFinite(evalNode(hx0, v)); const crit0 = [...(singX(Gx) || []), ...(singX(hx0) || [])]; const per = has(Gx, z => z.t === 'fn' && ['sin', 'cos', 'tan'].includes(z.f) && hasX(z.u));
      if (V.k === 'inf') { if (per) return null; const z0 = solveEq(Gx, ZERO), zh = hasX(hx0) ? solveEq(hx0, ZERO) : []; if (!z0 || !zh) return null; const set = buildSet(z0.concat(zh, crit0), () => false, p => defd(p.v)); st.push({ cap: 'Вывод', h: ['предел равен +∞ при ' + GH + ' ≠ 0 ⇒ ряд расходится', GH + ' = 0 — единственный случай сходимости'] }); return { dom: set.html, set }; }
      if (isZ(V.c)) { if (per) return null; const set = buildSet(crit0, defd, p => defd(p.v)); st.push({ cap: 'Вывод', h: ['предел равен 0' + LT + '1 при любом допустимом ' + xx + ' ⇒ ряд сходится абсолютно всюду, где определены члены'] }); return { dom: set.html, set, uni: { short: 'там, где |' + GH + '| ≤ <i>r</i>', ans: ['сходится равномерно на любом множестве, где ' + gA + LE + '<i>r</i>' + (hasX(hx0) ? ' и |' + hY(h0) + '| ограничена' : '')], steps: [{ cap: 'Мажоранта', h: [th('wei'), 'пусть ' + gA + LE + '<i>r</i>', un + LE + '<i>C</i>·' + (isVal(q, 1) ? '' : hn(q) + DOT) + '<i>r<sup>n</sup></i>', 'ряд ∑ ' + (isVal(q, 1) ? '' : hn(q) + DOT) + '<i>r<sup>n</sup></i> сходится по признаку Даламбера при любом <i>r</i>'] }] } }; }
      const Rn = nice(S(POW(V.c, MONE))), RH = R(Rn); st.push({ cap: 'Условие сходимости', h: [(isVal(S(V.c), 1) ? '' : R(nice(V.c)) + DOT) + gA + LT + '1 ⇔ ' + gA + LT + RH + ': сходится абсолютно', gA + GT + RH + ': общий член не стремится к 0, ряд расходится', gA + ' = ' + RH + ': проверяем отдельно'] });
      // границы
      const bnds = [], conv = {}, absb = {}, eb = {}; const cn = S(MUL([s0 < 0 ? MONE : ONE, sg ? POW(MONE, X) : ONE])); for (const s of [1, -1]) { const could = per || ((solveEq(Gx, s > 0 ? Rn : S(MUL([MONE, Rn]))) || [1]).some(z => z === 1 || Math.abs(evalNode(Gx, z.v) - s * nv(Rn)) < 1e-6)); if (!could) { conv[s] = null; continue; } let fe = S(MUL([cn, s < 0 ? POW(MONE, X) : ONE, tidyMul(mergeQ(joinExp(S(MUL([q, pwS(S(POW(Rn, X)))])))))])); { const d2 = distE(fe); if (d2) fe = d2; } fe = foldAlt(fe); const r = subSer(fe, n0); if (!r) return null; conv[s] = r.conv; absb[s] = r.abs; eb[s] = r.conv ? endU(S(tidyMul(mergeQ(joinExp(S(MUL([q, pwS(S(POW(Rn, X)))])))))), r.abs, sg ? s > 0 : s < 0, n0) : null; st.push({ cap: 'Граница ' + GH + ' = ' + (s > 0 ? '' : '−') + RH, h: ['получаем ' + SUM(hn(fe)) + (hasX(hx0) ? ' (множитель, не зависящий от <i>n</i>, на сходимость не влияет)' : '')] }, ...convSteps(r), { cap: 'Итог на границе', h: ['при ' + GH + ' = ' + (s > 0 ? '' : '−') + RH + ' ряд ' + kindH(r)] }); }
      const inP = v => { const g1 = evalNode(Gx, v), Rv = nv(Rn); if (!defd(v)) return false; if (Math.abs(evalNode(hx0, v)) < 1e-12) return true; if (Math.abs(g1 - Rv) < 1e-7 * Math.max(1, Rv)) return !!conv[1]; if (Math.abs(g1 + Rv) < 1e-7 * Math.max(1, Rv)) return !!conv[-1]; return Math.abs(g1) < Rv; };
      let dom, set = null, ans = null; if (per) { const p = perSet(Gx, Rn, conv); if (!p) return null; st.push({ cap: 'Решаем неравенство', h: p.rows }); dom = p.html; ans = p.ans; } else { const a = solveEq(Gx, Rn), b = solveEq(Gx, S(MUL([MONE, Rn]))), z = hasX(hx0) ? solveEq(hx0, ZERO) : []; if (!a || !b || !z) return null; set = buildSet(a.concat(b, z, crit0), v => defd(v) && Math.abs(evalNode(Gx, v)) < nv(Rn), p => inP(p.v)); dom = set.html; const nm = l => l.map(q1 => q1.node ? R(q1.node) : '≈ ' + fmtN(q1.v, 4)).join('; '); st.push({ cap: 'Решаем ' + gA + ' < ' + RH, h: [GH + ' = ' + RH + (a.length ? ' при ' + xx + ' = ' + nm(a) : ' решений не имеет'), GH + ' = −' + RH + (b.length ? ' при ' + xx + ' = ' + nm(b) : ' решений не имеет')].concat(crit0.length ? ['не определено или меняет вид при ' + xx + ' = ' + nm(crit0)] : [], z.length ? ['при ' + hY(h0) + ' = 0 все члены равны 0, ряд сходится'] : [], ['проверяем знак в каждом промежутке ⇒ ' + xx + ' ∈ ' + dom]) }); }
      const fullE = [1, -1].every(s => conv[s] === null || absb[s]); const uni = { short: fullE ? 'там, где ' + gA + ' ≤ ' + RH : 'там, где ' + gA + ' ≤ <i>r</i>, <i>r</i> &lt; ' + RH, steps: [{ cap: 'Мажоранта', h: [th('wei'), 'пусть ' + gA + LE + (fullE ? RH : '<i>r</i>' + LT + RH) + (hasX(hx0) ? ' и |' + hY(h0) + '| ≤ <i>C</i>' : ''), un + LE + (hasX(hx0) ? '<i>C</i>·' : '') + (isVal(q, 1) ? '' : hn(q) + DOT) + (fullE ? RH : '<i>r</i>') + '<sup><i>n</i></sup> = <i>M<sub>n</sub></i>', fullE ? 'ряд ∑ <i>M<sub>n</sub></i> сходится (граница исследована в «Области сходимости»)' : 'ряд ∑ <i>M<sub>n</sub></i> сходится: по признаку Даламбера предел отношения равен ' + (isVal(S(V.c), 1) ? '' : R(nice(V.c)) + DOT) + '<i>r</i>' + LT + '1'] }], ans: ['сходится равномерно при ' + gA + LE + (fullE ? RH : '<i>r</i> для любого <i>r</i>' + LT + RH) + (hasX(hx0) ? ' (если там ' + hY(h0) + ' ограничена)' : '')] };
      const sum = sumFun(f, q, s0, sg, G, h0, n0, dom, set, conv, eb, GH, RH); return { dom, set, ans, uni, sum };
    }
    const foldAlt = f => { let n1 = 0, s = 1; const o = []; for (const q of factorsOf(S(f))) { const a = sgAlt(q); if (a) { if (a.alt) n1++; if (a.s < 0) s = -s; } else if (q.t === 'pow' && isInt(S(q.e)) && sgAlt(q.b)) { const b = sgAlt(q.b); if (b.alt && S(q.e).p % 2n !== 0n) n1++; } else o.push(q); } return S(MUL([s < 0 ? MONE : ONE, n1 % 2 ? POW(MONE, X) : ONE].concat(o))); };
    function sumFun(f, q, s0, sg, G, h0, n0, dom, set, conv, eb, GH, RH) {
      let c1 = s0 < 0 ? MONE : ONE, zc = sg ? MONE : ONE; const rest = []; try {
        if (hasX(q)) for (const u of factorsOf(joinExp(pwS(S(q))))) { if (!hasX(u)) { c1 = S(MUL([c1, u])); continue; } if (isExpF(u)) { const g0 = u.t === 'fn' ? { b: CE, e: u.u } : hasX(u.e) ? { b: u.b, e: u.e } : { b: u.b.b, e: S(MUL([u.b.e, u.e])) }, l2 = linear(S(expandAll(g0.e))); if (!l2) return null; zc = S(MUL([zc, POW(g0.b, l2.a)])); c1 = S(MUL([c1, POW(g0.b, l2.b)])); continue; } rest.push(u); } else c1 = S(MUL([c1, q]));
        const Z = S(MUL([zc, G])), r = sumSym(rest, Z, n0, null); if (!r) return null; let V3 = toX(S(MUL([c1, h0, r.V]))); try { const w = niceFrac(V3, true).node; if (size(w) < size(V3)) V3 = w; } catch (e) {} try { const e1 = S(expandAll(V3)); if (size(e1) < size(V3)) V3 = e1; } catch (e) {}
        let ok = 0; for (const x0 of [0.31, -0.23, 0.77, 1.7, -1.6, 2.9, -3.3, 0.05]) { if (set && !set.has(x0)) continue; const Gv = evalNode(toX(G), x0); if (!isFinite(Gv)) continue; let s1 = 0, last = 1; const xn = N(BigInt(Math.round(x0 * 1e6)), 1000000n), ft = atY(f, xn); for (let j = n0; j < n0 + 400; j++) { const v = evalNode(ft, j); if (!isFinite(v)) { last = 1; break; } s1 += v; last = Math.abs(v); } if (last > 1e-9) continue; const w = evalNode(V3, x0); if (!(Math.abs(w - s1) < 1e-6 * Math.max(1, Math.abs(s1)))) return null; ok++; } if (!ok) return null;
        const zz = '<i>z</i>', es = [1, -1].filter(s => conv[s]), okE = es.every(s => eb[s]); return { id: 'sum', group: 'what', name: 'Сумма S(x)', short: '<i>S</i>(<i>x</i>) = ' + R(V3), kind: 'val', steps: clean([{ cap: 'Обозначение', h: [zz + ' = ' + hn(Z), unx + ' = ' + hn(S(MUL([c1, h0].concat(rest)))) + DOT + zz + '<sup><i>n</i></sup>'] }, { cap: 'Находим сумму', h: r.th.map(th).concat(r.rows, ['<i>S</i>(<i>x</i>) = ' + R(V3)]) }].concat(es.length && okE ? [{ cap: 'На границе ' + es.map(s => GH + ' = ' + (s > 0 ? '' : '−') + RH).join(' и '), h: [th('cnt')].concat(es.some(s => eb[s].k === 'abs') ? ['члены по модулю не больше членов ряда на границе, а он сходится абсолютно ⇒ по признаку Вейерштрасса сходимость по ' + zz + ' равномерная вплоть до границы'] : [th('rle'), 'знаки чередуются ⇒ остаток не больше числа <i>b</i><sub><i>n</i>+1</sub> → 0, оно не зависит от ' + zz + ' ⇒ сходимость по ' + zz + ' равномерная вплоть до границы'], ['обе части равенства непрерывны по ' + zz + ' ⇒ оно верно и на границе']) }] : [], [{ cap: 'Ответ', h: ['<i>S</i>(<i>x</i>) = ' + R(V3), 'при ' + xx + (es.length && !okE ? ' внутри области сходимости' : ' из области сходимости')].concat(r.sh ? ['при ' + zz + ' = 0 берём предел этого выражения'] : []), ans: true, _v: false }])) };
      } catch (e) { if (DBG.on) console.log(e.stack); return null; }
    }
    // |C·sinᵐ(kx+b)| < R
    function perSet(Gx, Rn, conv) {
      let C = ONE, t = null, m = ONE; for (const q of factorsOf(Gx)) { if (!hasX(q)) { C = S(MUL([C, q])); continue; } const [b, e] = baseExp(q); if (t || b.t !== 'fn' || !['sin', 'cos', 'tan'].includes(b.f) || !isInt(e) || e.p < 1n) return null; t = b; m = e; } const l = t && linP(t.u); if (!l) return null; const r = nice(S(POW(S(MUL([Rn, POW(absC(C), MONE)])), POW(m, MONE)))), rv = nv(r), nm = NAMES[t.f] || t.f, u = R(S(t.u)), uh = isAtomArg(S(t.u)) ? u : par(u), T0 = nm + ' ' + uh, rows = ['|' + R(Gx) + '|' + LT + R(Rn) + ' ⇔ |' + T0 + '|' + LT + R(r)], even = m.p % 2n === 0n, Cs = nv(C) > 0; const at = s => { const g1 = even ? (Cs ? 1 : -1) : (Cs ? s : -s); return conv[g1]; }; const cP = at(1), cM = at(-1);
      if (t.f !== 'tan' && rv > 1 + 1e-9) return { rows: rows.concat(['|' + T0 + '|' + LE + '1' + LT + R(r) + ' всегда']), html: '(−∞; +∞)', ans: [xx + ' ∈ (−∞; +∞)'] };
      const inv = t.f === 'tan' ? nice(S(FN('arctan', r))) : Math.abs(rv - 1) < 1e-9 ? S(MUL([HALF, CPI])) : nice(S(FN('arcsin', r))), a = l.a, sh = l.b, sol = c => { const v = S(MUL([S(ADD([c, MUL([MONE, sh])])), POW(a, MONE)])); return isZ(v) ? '' : R(nice(v)); }, per = R(nice(S(MUL([CPI, POW(absC(a), MONE)])))) + '·<i>k</i>', cen = t.f === 'cos' ? S(MUL([HALF, CPI])) : ZERO, J = z => (z ? z + ' + ' : '') + per, both = cP && cM, none = !cP && !cM;
      if (t.f !== 'tan' && Math.abs(rv - 1) < 1e-9) { rows.push('|' + T0 + '|' + LE + '1 всегда, равенство только при |' + T0 + '| = 1'); if (both) return { rows, html: '(−∞; +∞)', ans: [xx + ' ∈ (−∞; +∞)'] }; const p1 = t.f === 'sin' ? S(MUL([HALF, CPI])) : ZERO; if (none) { const z = J(sol(p1)); return { rows: rows.concat([T0 + ' = ±1 при ' + xx + ' = ' + z]), html: 'все ' + xx + ' ≠ ' + z, ans: ['все ' + xx + ', кроме ' + xx + ' = ' + z + ', <i>k</i> ∈ ℤ'] }; } const bs = cP ? S(MUL([MONE, t.f === 'sin' ? ONE : ONE])) : ONE, pb = t.f === 'sin' ? S(MUL([bs, HALF, CPI])) : cP ? CPI : ZERO, p2 = R(nice(S(MUL([N(2), CPI, POW(absC(a), MONE)])))) + '·<i>k</i>', z = (sol(pb) ? sol(pb) + ' + ' : '') + p2; return { rows: rows.concat(['расходится только при ' + T0 + ' = ' + R(bs)]), html: 'все ' + xx + ' ≠ ' + z, ans: ['все ' + xx + ', кроме ' + xx + ' = ' + z + ', <i>k</i> ∈ ℤ'] }; }
      const lo = S(ADD([cen, MUL([MONE, inv])])), hi = S(ADD([cen, inv])), w = nice(S(MUL([inv, POW(absC(a), MONE)]))), c1 = sol(cen); rows.push('⇔ |' + xx + ' − ' + (c1 ? par(J(c1)) : par(per)) + '|' + LT + R(w) + ', <i>k</i> ∈ ℤ'); void lo; void hi; const ci = c1 ? par(J(c1)) : par(per), op = both ? LE : LT; const html = '|' + xx + ' − ' + (c1 ? par(J(c1)) : per) + '|' + op + R(w); const ans = [html.replace(per, per) + ', <i>k</i> ∈ ℤ']; void ci; if (!both && !none) { ans.push('и ещё точки, где ' + T0 + ' = ' + (cP ? '' : '−') + R(r)); } return { rows, html: html + (both || none ? '' : ' и точки ' + T0 + ' = ' + (cP ? '' : '−') + R(r)), ans };
    }
    // 1/nˣ
    function powX(f, n0, o) {
      const { c0, h0, G, Ps, st } = o; if (hasYc(G)) return null; const sp = hasX(c0) ? altSplit(c0) : { A: c0, B: null }; let q, alt = false; if (sp.B && isZ(sp.A)) { q = sp.B; alt = true; } else if (!sp.B) q = c0; else return null; let s = ZERO, lg = false; if (hasX(q)) { const L = lead(q, CN); if (!L || L.sides || L.m.E.length || !isNum(L.m.p)) return null; s = nneg(L.m.p); lg = !isZ(L.m.q) || !isZ(L.m.r); if (lg && nv(L.m.q) === undefined) return null; }
      const px = S(ADD([s].concat(Ps.map(z => MUL([MONE, z.d, toX(z.e)]))))), hx0 = toX(h0), PH = R(px), pn = '<i>p</i>(<i>x</i>)'; if (!hasX(px)) return null;
      const main = hY(S(MUL([POW(X, S(ADD([nneg(s)].concat(Ps.map(z => MUL([z.d, z.e]))))))]))); st.push({ cap: 'Показатель при n', h: ['при фиксированном ' + xx + ' общий член ведёт себя как ' + (alt ? '(−1)<sup><i>n</i></sup>·' : '') + (lg ? '(степень логарифма)·' : '') + frac('1', '<i>n</i><sup>' + PH + '</sup>'), pn + ' = ' + PH] }); if (Ps.some(z => z.q.b.t !== 'var') || hasX(q) && !isExact(q)) st.push({ cap: 'Почему так', h: [th('cmL'), 'отношение |' + unx + '| к ' + frac('1', '<i>n</i><sup>' + pn + '</sup>') + (lg ? ' с тем же логарифмом' : '') + ' стремится к конечному числу, не равному 0'] }); void main;
      st.push({ cap: 'Когда сходится абсолютно', h: [th('ref'), pn + GT + '1: сходится абсолютно' + (lg ? ' (логарифм не мешает: берём показатель между 1 и ' + pn + ')' : ''), pn + LT + '1: ряд из модулей расходится'] }); if (alt) st.push({ cap: 'Знакочередующийся ряд', h: [th('lei'), '0' + LT + pn + LE + '1: ' + frac('1', '<i>n</i><sup>' + pn + '</sup>') + ' убывает и → 0 ⇒ сходится условно', pn + LE + '0: общий член не стремится к 0 ⇒ расходится'] });
      const e1 = solveEq(px, ONE), e0 = alt ? solveEq(px, ZERO) : [], zh = hasX(hx0) ? solveEq(hx0, ZERO) : [], sg = singX(px).concat(singX(hx0)); if (!e1 || !e0 || !zh) return null; const thr = alt ? 0 : 1, ok = v => isFinite(evalNode(px, v)) && isFinite(evalNode(hx0, v)); const memo = new Map(), ptT = p => { if (!ok(p.v)) return false; const P1 = evalNode(px, p.v); if (Math.abs(P1 - 1) > 1e-7 && Math.abs(P1) > 1e-7) return P1 > thr; const r = p.node ? subSer(atY(f, p.node), n0) : null; if (!r) throw NO('pt'); memo.set(p.v, { p, r }); return r.conv; };
      let set; try { set = buildSet(e1.concat(e0, zh, sg), v => ok(v) && evalNode(px, v) > thr + 1e-12, ptT); } catch (e) { if (!e.no) throw e; return null; } for (const { p, r } of memo.values()) if (!r.zero) st.push({ cap: 'Граница ' + xx + ' = ' + R(p.node), h: ['получаем ' + SUM(hn(atY(f, p.node)))] }, ...convSteps(r), { cap: 'Итог на границе', h: ['ряд ' + kindH(r)] }); st.push({ cap: 'Решаем неравенство', h: [PH + GT + thr + ' ⇒ ' + xx + ' ∈ ' + set.html] });
      const uni = { short: 'там, где <i>p</i>(<i>x</i>) ≥ <i>s</i> &gt; 1', steps: [{ cap: 'Мажоранта', h: [th('wei'), 'пусть ' + PH + GE + '<i>s</i>' + LT.replace('&lt;', '&gt;') + '1', '|' + unx + '|' + LE + '<i>C</i>' + DOT + frac('1', '<i>n<sup>s</sup></i>') + ', а ' + SUM(frac('1', '<i>n<sup>s</sup></i>')) + ' сходится при <i>s</i> &gt; 1'] }], ans: ['сходится равномерно на любом множестве, где ' + PH + GE + '<i>s</i> с некоторым <i>s</i> &gt; 1'] }; return { dom: set.html, set, uni: lg || hasX(hx0) ? null : uni };
    }
    const isExact = q => { const r = splitCoef(S(q))[1]; return !r || r.t === 'var' || r.t === 'pow' && r.b.t === 'var' && !hasX(r.e); };
    // синусы и косинусы от nx
    function trigFun(f, n0, o) {
      const { c0, h0, G, tr, Ps, st } = o; if (hasYc(G) || Ps.length) return null; const sp = hasX(c0) ? altSplit(c0) : { A: c0, B: null }; let q, alt = false; if (sp.B && isZ(sp.A)) { q = sp.B; alt = true; } else if (!sp.B) q = c0; else return null; const s0 = hasX(q) ? signG(q) : Math.sign(nv(q)); if (!s0) return null; if (s0 < 0) q = S(MUL([MONE, q])); const hx0 = toX(h0), TH1 = tr.map(hY).join(''), V = hasX(q) ? val(q, CN) : { k: 'num', c: q }; if (!V) return null; const r = hasX(q) ? posAuto(q, bn) : null; const okh = v => isFinite(evalNode(hx0, v));
      if (r && r.conv) { const set = buildSet(singX(hx0), okh, p => okh(p.v)), one = !hasX(hx0); st.push({ cap: 'Оцениваем модуль', h: [th('cmp'), '|' + TH1 + '|' + LE + '1 при всех ' + xx + ' и ' + nI, '|' + unx + '|' + LE + (one ? '' : '|' + hY(h0) + '|·') + bn + ', ' + bn + ' = ' + hn(q)] }, ...r.steps, { cap: 'Вывод', h: ['при любом допустимом ' + xx + ' ряд сходится абсолютно'] }); return { dom: set.html, set, uni: { short: one ? 'на всей прямой' : 'где |' + hY(h0) + '| ограничена', steps: [{ cap: 'Мажоранта', h: [th('wei'), '|' + unx + '|' + LE + (one ? '' : '<i>C</i>·') + hn(q) + ' = <i>M<sub>n</sub></i> при всех ' + xx] }, ...r.steps, { cap: 'Вывод', h: ['оценка не зависит от ' + xx + ' ⇒ сходимость равномерная'] }], ans: ['сходится равномерно ' + (one ? 'на всей прямой' : 'на любом множестве, где ' + hY(h0) + ' ограничена')] } }; }
      if (tr.length !== 1 || !(tr[0].t === 'fn')) return null; const t = tr[0], u = S(expandAll(t.u)), w = S(diff(u)); if (hasX(w)) return null; const wx = toX(w), u0 = S(subs(u, ZERO)), lw = linear(wx) || (wx.t === 'var' ? { a: ONE, b: ZERO } : null); if (!lw || !isZ(u0) || !isZ(S(lw.b))) return null; const kx = S(lw.a), sin = t.f === 'sin', P2 = R(nice(S(MUL([N(2), CPI, POW(absC(kx), MONE)])))) + '·<i>k</i>', pi1 = R(nice(S(MUL([CPI, POW(absC(kx), MONE)])))), bad = alt ? pi1 + ' + ' + P2 : P2, al = isVal(absC(kx), 1) ? xx : hY(w), two = alt ? 'cos ' : 'sin ', hal = frac(R(wx), '2'); if (hasX(hx0) && singX(hx0).length) return null;
      if (!isC0(V)) { if (V.k !== 'num' && V.k !== 'inf') return null; st.push({ cap: 'Необходимый признак', h: [th('nec'), hn(q) + ' → ' + valH(V) + ' ≠ 0, поэтому нужно ' + TH1 + ' → 0', sin ? 'если ' + xx + ' не кратен ' + pi1 + ': из sin <i>nα</i> → 0 следует sin(<i>n</i> + 1)<i>α</i> → 0, значит cos <i>nα</i> → 0, а sin² + cos² = 1 — противоречие' : 'cos <i>nα</i> → 0 невозможно: тогда и cos 2<i>nα</i> = 2cos² <i>nα</i> − 1 → −1, но cos 2<i>nα</i> тоже должен → 0'] }); if (sin) st.push({ cap: 'Особые точки', h: ['при ' + xx + ' = ' + pi1 + '·<i>k</i> все синусы равны 0 ⇒ ряд сходится'] }); return { dom: sin ? xx + ' = ' + pi1 + '·<i>k</i>' : '∅', ans: [sin ? 'сходится только при ' + xx + ' = ' + pi1 + '·<i>k</i>, <i>k</i> ∈ ℤ' : 'расходится при всех ' + xx] }; }
      const d = decP(q, bn), p = posP(q); if (!d || !p) return null; const l = limSteps(q); st.push({ cap: 'Признак Дирихле', h: [th('dir'), '<i>c<sub>n</sub></i> = ' + (alt ? '(−1)<sup><i>n</i></sup> ' : '') + TH1 + ', ' + bn + ' = ' + hn(q)] }, { cap: 'Условие 1: частичные суммы ограничены', h: ['при ' + xx + ' ≠ ' + bad + ':', '|' + SUM('<i>c<sub>k</sub></i>') + '|' + LE + frac('1', '|' + two + hal + '|')] }, { cap: 'Условие 2: ' + bn + ' монотонно → 0', _v: V, h: d.rows.concat([LM(CN) + (S(q).t === 'add' ? par(hn(q)) : hn(q))]) }, ...l.st, { cap: 'Вывод', h: ['по признаку Дирихле ряд сходится при ' + xx + ' ≠ ' + bad] }, { cap: 'Точки ' + xx + ' = ' + bad, h: sin ? ['там все синусы равны 0 ⇒ ряд из нулей сходится'] : ['там ' + (alt ? '(−1)<sup><i>n</i></sup> ' : '') + TH1 + ' = 1, получаем ' + SUM(hn(q))] }, ...(sin ? [] : r ? r.steps : [])); if (!sin && !r) return null;
      const uni = { short: 'на отрезках без точек ' + bad, steps: [{ cap: 'Признак Дирихле для равномерной сходимости', h: ['если на отрезке |' + two + hal + '| ≥ <i>δ</i> &gt; 0, то частичные суммы ограничены числом 1/<i>δ</i>, общим для всех ' + xx, bn + ' = ' + hn(q) + ' не зависит от ' + xx + ', монотонно → 0', '⇒ ряд сходится равномерно на этом отрезке'] }], ans: ['сходится равномерно на любом отрезке, не содержащем точек ' + bad] }; return { dom: sin ? '(−∞; +∞)' : 'все ' + xx + ' ≠ ' + bad, ans: [sin ? xx + ' ∈ (−∞; +∞)' : 'все ' + xx + ', кроме ' + xx + ' = ' + bad + ', <i>k</i> ∈ ℤ'], uni };
    }
    const posAbs = q => [-5.2, -3.3, -1.7, -0.6, 0.4, 1.9, 4.1].every(v => { const w = evalNode(q, v); return !isFinite(w) || w > 0; });
    // c(n)·b(x)^{P(n)}, P — многочлен степени ≥ 2
    function supPow(f, n0, st) {
      let bs = null, e = null; const cs = [], hs = []; for (const q of factorsOf(joinExpY(f))) { if (!hasYc(q)) { cs.push(q); continue; } if (!hasX(q)) { hs.push(q); continue; } let b1, e1; if (q.t === 'pow' && !hasX(q.b) && !hasYc(q.e)) { b1 = q.b; e1 = S(expandAll(q.e)); } else if (q.t === 'fn' && q.f === 'exp') { const u = S(expandAll(q.u)), ts = termsOf(u); let ux = null, un = []; for (const t of ts) { const fs = factorsOf(t), y = S(MUL(fs.filter(hasYc).concat([ONE]))), n = S(MUL(fs.filter(z => !hasYc(z)).concat([ONE]))); if (hasX(y)) return null; if (ux && !eqN(ux, y)) return null; ux = y; un.push(n); } b1 = S(FN('exp', ux)); e1 = S(ADD(un)); } else return null; if (bs) return null; bs = b1; e = e1; } { const ve = e && hasX(e) && val(e, CN); if (ve && ve.k === 'inf' && ve.s < 0) { e = S(expandAll(MUL([MONE, e]))); bs = S(bs.t === 'fn' ? FN('exp', MUL([MONE, bs.u])) : POW(bs, MONE)); } }
      if (!bs || !e || !hasX(e)) return null; const pe = polyCoeffs(e), slow = !pe; if (pe && (deg(pe) < 2 || nval(pe[deg(pe)]) <= 0)) return null; if (slow) { const v1 = val(e, CN), v2 = val(S(MUL([e, POW(FN('ln', X), MONE)])), CN); if (!v1 || v1.k !== 'inf' || v1.s < 0 || !v2 || v2.k !== 'inf' || has(e, z => isTr(z))) return null; } const c = S(MUL(cs.concat([ONE]))), h = S(MUL(hs.concat([ONE]))), gx = toX(bs), hx0 = toX(h), GH = hY(bs), gA = posAbs(gx) ? GH : '|' + GH + '|'; const rt = hasX(c) ? (() => { try { return val(ratioN(hasX(c) && altSplit(c).B ? altSplit(c).B : c).r, CN); } catch (x) { return null; } })() : { k: 'num', c: ONE }; if (!rt || rt.k !== 'num' || isZ(rt.c)) return null; if (slow && hasX(c)) { const L = lead(altSplit(c).B || c, CN); if (!L || L.sides || L.m.E.length) return null; }
      if (slow) st.push({ cap: 'Сравниваем со степенью n', h: [th('cmp'), gA + '<sup>' + hn(e) + '</sup> = <i>n</i><sup>−<i>φ</i></sup>, <i>φ</i> = −' + frac(hn(e), 'ln <i>n</i>') + DOT + 'ln ' + gA, frac(hn(e), 'ln <i>n</i>') + ' → +∞ ⇒ при ' + gA + LT + '1 показатель <i>φ</i> → +∞', '⇒ с некоторого номера |' + unx + '|' + LT + frac('1', '<i>n</i><sup>2</sup>') + ' ⇒ сходится абсолютно', gA + GT + '1: общий член → ∞ ⇒ расходится'] }); else st.push({ cap: 'Радикальный признак Коши', h: [th('kos'), '<sup class="ri"><i>n</i></sup>√|' + unx + '| ведёт себя как ' + gA + '<sup>' + hn(S(expandAll(MUL([e, POW(X, MONE)])))) + '</sup>' + (isVal(rt.c, 1) ? '' : DOT + R(rt.c)), gA + LT + '1: корень → 0' + LT + '1 ⇒ сходится абсолютно', gA + GT + '1: корень → +∞ ⇒ расходится'] });
      const a = solveEq(gx, ONE), b = solveEq(gx, MONE), z = solveEq(gx, ZERO), sg = singX(gx).concat(singX(hx0)); if (!a || !b || !z) return null; const res = {}; for (const s of [1, -1]) { if (!(s > 0 ? a : b).length) continue; const r = subSer(S(MUL([c, s > 0 ? ONE : POW(MONE, e)])), n0); if (!r) return null; res[s] = r.conv; st.push({ cap: 'Точка ' + GH + ' = ' + (s > 0 ? '1' : '−1'), h: ['получаем ' + SUM(hn(S(MUL([c, s > 0 ? ONE : POW(MONE, e)])))) + ': ряд ' + kindH(r)] }, ...convSteps(r)); }
      const ok = v => { const g1 = evalNode(gx, v); if (!isFinite(g1) || !isFinite(evalNode(hx0, v))) return false; if (Math.abs(evalNode(hx0, v)) < 1e-13) return true; if (Math.abs(Math.abs(g1) - 1) < 1e-8) return !!res[g1 > 0 ? 1 : -1]; return Math.abs(g1) < 1; }; const set = buildSet(a.concat(b, z, sg, hasX(hx0) ? solveEq(hx0, ZERO) || [] : []), ok, p => ok(p.v)); st.push({ cap: 'Решаем ' + gA + ' < 1', h: [xx + ' ∈ ' + set.html] }); return { dom: set.html, set };
    }
    // x² + n ~ n: при фиксированном x слагаемое с x не влияет
    function shiftSer(f, n0, st) {
      const rows = [], holes = []; let hit = false, ne0 = false; const split = t => { const fs = factorsOf(S(t)); if (fs.some(z => hasYc(z) && hasX(z))) return null; return { y: S(MUL(fs.filter(hasYc).concat([ONE]))), n: S(MUL(fs.filter(z => !hasYc(z)).concat([ONE]))) }; };
      let dm = null; const small = u => { const z = split(u); return z && hasX(z.n) && isC0(val(z.n, CN)) ? z : null; };
      const go = n => { n = S(n); if (!hasX(n) || !hasYc(n)) return n; if (n.t === 'fn' && ['sin', 'tan', 'arcsin', 'arctan', 'sinh', 'tanh'].includes(n.f) && small(n.u) && n.f !== 'tan' && n.f !== 'arcsin') { hit = true; ne0 = split(n.u).y; rows.push(hn(n) + TIL + hn(n.u) + ' ' + hint('эквивалентные при t → 0')); return S(n.u); } if (n.t === 'fn' && n.f === 'ln') { const w = less1(n.u, ONE), z = small(w), pc = z && polyCoeffs(S(expandAll(toX(z.y)))); if (z && pc && deg(pc) === 1 && pc[0].p === 0n && !dm) { hit = true; ne0 = z.y; const g1 = S(subs(z.n, N(BigInt(n0)))), md = monoP(z.n); if (!md || md.d > 0 || nv(g1) <= 0) return n; const b = nice(S(MUL([MONE, POW(S(MUL([pc[1], g1])), MONE)]))); dm = { b, up: nval(pc[1]) > 0, h: '1 + ' + hn(w) + GT + '0 при всех ' + nI + GE + n0 }; rows.push(hn(n) + TIL + hn(w) + ' ' + hint('ln(1 + t) ~ t при t → 0')); return S(w); } return n; } if (n.t === 'add') { const y = n.a.filter(hasYc), m0 = S(ADD(n.a.filter(z => !hasYc(z)))), P = y.map(split); if (P.some(z => !z)) return n; const by = new Map(); P.forEach(z => { const k = key(z.n), o = by.get(k); if (o) o.y = S(ADD([o.y, z.y])); else by.set(k, z); }); const all = [...by.values()].concat(isZ(m0) ? [] : [{ y: ONE, n: m0 }]); let best = null; for (const z of all) { if (all.every(w => { if (w === z) return true; const v = val(S(MUL([w.n, POW(z.n, MONE)])), CN); return isC0(v); })) best = z; } if (!best) return n; const yy = hasYc(best.y); if (!hasX(best.n) && !yy) return n; hit = true; if (yy) ne0 = best.y; const m = S(MUL([best.y, best.n])); rows.push(hn(n) + TIL + hn(m) + ' ' + hint('при фиксированном x' + (yy ? ' ≠ 0' : ''))); holes.push({ n, y: P, m0 }); return m; } if (n.a) return S({ t: n.t, a: n.a.map(go) }); if (n.t === 'pow') return S(POW(go(n.b), n.e)); return n; };
      const m = go(f); if (!hit) return null; const fs = factorsOf(m), hy = fs.filter(hasYc); if (hy.some(hasX)) return null; const mn = S(MUL(fs.filter(z => !hasYc(z)).concat([ONE]))), h = S(MUL(hy.concat([ONE]))), hx0 = toX(h); const sp = hasX(mn) ? altSplit(mn) : { A: mn, B: null }, alt = sp.B && isZ(sp.A); let conv, abs = false; if (sp.B && !alt) return null; const q = alt ? sp.B : mn, s = hasX(q) ? signG(q) : Math.sign(nv(q)); if (!s || !hasX(q)) return null; const q1 = s < 0 ? S(MUL([MONE, q])) : q, r = posAuto(q1, bn); if (!r) return null; const nz = ne0 ? ' ≠ 0' : '';
      if (!alt || r.conv) { conv = r.conv; abs = conv; st.push({ cap: 'Главная часть', h: [th('cmL')].concat(rows, ['|' + unx + '|' + TIL + (hasYc(h) ? '|' + hY(h) + '|·' : '') + bn + ', ' + bn + ' = ' + hn(q1)]) }, ...r.steps, { cap: 'Вывод', h: ['при любом допустимом ' + xx + nz + ' ряд ' + (conv ? 'сходится абсолютно' : 'расходится')] }); }
      else {
        // знаменатель растёт по n: Лейбниц при фиксированном x
        const F = factorsOf(f).filter(z => hasX(z) && !sgAlt(z)), inc = z => { const [b, e] = baseExp(z); if (hasX(e) || hasYc(e) || nv(S(e)) >= 0) return false; const n1 = b.t === 'add' ? S(ADD(b.a.filter(w => !hasYc(w)))) : b; if (b.t === 'add' && b.a.some(w => hasYc(w) && hasX(w))) return false; if (hasYc(n1)) return false; const mo = monoP(n1); return mo && mo.d > 0; }; const V0 = val(q1, CN);
        if (F.length && F.every(inc) && isC0(V0)) { conv = true; st.push({ cap: 'Признак Лейбница при фиксированном x', h: [th('lei'), unx + ' = ' + hY(f)].concat(rows, ['знаменатель возрастает по ' + nI + ' и → +∞ ⇒ модуль члена убывает (с некоторого номера) и → 0', '⇒ по признаку Лейбница ряд сходится']) }, { cap: 'Абсолютная сходимость', h: ['|' + unx + '|' + TIL + 'const' + DOT + hn(q1) + ', ряд ' + SUM(hn(q1)) + ' расходится (' + r.tag + ') ⇒ сходимость условная'] }); }
        else { let d = S(ADD([f, MUL([MONE, m])])); try { const t = together(d); d = S(MUL([S(expandAll(S(MUL(t.nf.concat([ONE]))))), POW(S(MUL(t.df.concat([ONE]))), MONE)])); } catch (e) { return null; } const D = go(d); if (factorsOf(D).some(z => hasYc(z) && hasX(z))) return null; const Dn = S(MUL(factorsOf(D).filter(z => !hasYc(z) && !sgAlt(z)).concat([ONE]))), sd = signG(Dn); if (!sd) return null; const rd = posAuto(sd < 0 ? S(MUL([MONE, Dn])) : Dn, mod('<i>r<sub>n</sub></i>')); if (!rd || !rd.conv) return null; const l = altTry(q1, n0, bn); if (!l.ok || !l.conv) return null; conv = true; st.push({ cap: 'Выделяем главную часть', h: [th('lin')].concat(uniq(rows), [unx + ' = <i>v<sub>n</sub></i> + <i>r<sub>n</sub></i>, <i>v<sub>n</sub></i> = ' + hn(m), '<i>r<sub>n</sub></i> = ' + hn(d)]) }, { cap: 'Остаток', h: ['|<i>r<sub>n</sub></i>|' + TIL + 'const' + DOT + hn(sd < 0 ? S(MUL([MONE, Dn])) : Dn)] }, ...rd.steps, { cap: 'Ряд ' + SUM('<i>v<sub>n</sub></i>'), h: ['знакочередующийся, ' + bn + ' = ' + hn(q1)] }, ...l.steps, { cap: 'Вывод', h: ['при любом допустимом ' + xx + nz + ' ряд сходится условно'] }); }
      }
      let c0 = true; if (ne0) { const g1 = atYs(f, ZERO), r0 = g1 && subSer(g1, n0); if (!r0) return null; c0 = r0.conv; st.push({ cap: 'Точка ' + xx + ' = 0', h: ['получаем ' + SUM(hn(g1)) + ': ' + (r0.zero ? 'все члены 0, ряд сходится' : 'ряд ' + kindH(r0))] }, ...(r0.zero ? [] : convSteps(r0))); }
      // где члены не определены
      const hl = []; for (const z of holes) { let neg = false; (function sc(n) { n = S(n); if (n.t === 'pow' && eqN(n.b, z.n) && nv(S(n.e)) < 0) neg = true; if (n.a) n.a.forEach(sc); if (n.b) { sc(n.b); sc(n.e); } if (n.u) sc(n.u); })(f); if (!neg) continue; const cf = [z.m0, ZERO, ZERO]; let bad = false; z.y.forEach(w => { const p = polyCoeffs(S(expandAll(toX(w.y)))); if (!p || deg(p) > 2) { bad = true; return; } p.forEach((c, i) => { cf[i] = S(ADD([cf[i], MUL([c, w.n])])); }); }); if (bad) return null; if (isZ(cf[2]) && !isZ(cf[1])) hl.push(hn(S(MUL([MONE, cf[0], POW(cf[1], MONE)])))); else if (isZ(cf[1])) { const w = S(MUL([MONE, cf[0], POW(cf[2], MONE)])); if (ev(w, n0 + 3) > 0) hl.push('±' + hn(S(POW(w, HALF)))); } else return null; } const H1 = uniq(hl);
      const okk = v => { for (let k = n0; k < n0 + 60; k++) if (!isFinite(evalNode(toX1(f, k), v))) return false; return isFinite(evalNode(hx0, v)) || !!ne0 && Math.abs(v) < 1e-12; }; if (H1.length) st.push({ cap: 'Где члены определены', h: ['знаменатель не равен 0: ' + xx + ' ≠ ' + H1.join(', ') + ' при ' + nI + GE + n0] }); if (dm) st.push({ cap: 'Где члены определены', h: [dm.h + ' ⇔ ' + xx + (dm.up ? GT : LT) + R(dm.b)] }); const ex = (ne0 && !c0 ? ['0'] : []).concat(H1), full = dm ? (dm.up ? '(' + R(dm.b) + '; +∞)' : '(−∞; ' + R(dm.b) + ')') : '(−∞; +∞)'; if (dm && ex.length) return null;
      const only0 = !conv && ne0 && c0, set = { html: conv ? (ex.length ? 'все ' + xx + ' ≠ ' + ex.join(', ') : full) : only0 ? '{0}' : '∅', has: v => (Math.abs(v) < 1e-12 && ne0 ? c0 : conv) && okk(v) }; return { dom: set.html, set, ans: conv ? [ex.length ? 'все ' + xx + ', кроме ' + xx + ' = ' + ex.join(', ') + (H1.length ? ', ' + nI + GE + n0 : '') : xx + ' ∈ ' + full] : [only0 ? 'сходится только при ' + xx + ' = 0' : 'расходится при всех ' + xx] };
    }
    // сумма нескольких рядов: пересечение областей
    function twoSer(f, n0, st) {
      let ts = termsOf(S(f)); if (ts.length < 2) { try { ts = termsOf(S(expandAll(S(f)))); } catch (e) { return null; } } if (ts.length < 2 || ts.length > 3) return null; const rs = []; for (const t of ts) { if (!hasYc(t)) { const r = subSer(t, n0); if (!r) return null; rs.push({ t, has: () => r.conv, steps: convSteps(r), h: r.conv ? 'сходится' : 'расходится', all: true, conv: r.conv }); continue; } let r; try { r = series(t, n0, undefined, { sub: true }); } catch (e) { return null; } const d = r.dom, set = r.set || (d && { out: d.R === Infinity ? [] : [{ a: { v: d.x0 - d.R }, b: { v: d.x0 + d.R } }], has: x => { if (d.R === Infinity) return true; const u = (x - d.x0) / d.R; return Math.abs(u) < 1 - 1e-9 || Math.abs(u - 1) < 1e-9 && d.r || Math.abs(u + 1) < 1e-9 && d.l; } }); if (!set || !set.out) return null; const it = r.items[0]; rs.push({ t, has: set.has, set, steps: it.steps.filter(z => !z.ans && z.cap !== 'Функциональный ряд'), h: it.short, nodes: r.nodes || (r.set ? r.set.c : null), d }); }
      const cr = rs.flatMap(z => z.nodes || (z.set ? z.set.out.flatMap(w => [w.a, w.b]) : [])).filter(z => isFinite(z.v)).map(z => ({ node: z.node || recog(z.v), v: z.v })); let bad = false; const cnt = v => rs.filter(z => !z.has(v)).length, T1 = v => { const c = cnt(v); if (c > 1) { const r = recog(v), q = r && atYs(f, r), w = q && subSer(q, n0); if (!w) bad = true; else return w.conv; } return c === 0; }; const set = buildSet(cr, v => { const c = cnt(v); if (c > 1) { const w0 = N(BigInt(Math.round(v * 1000)), 1000n), q = atYs(f, w0), w = q && subSer(q, n0); if (!w) bad = true; else return w.conv; } return c === 0; }, p => T1(p.v)); if (bad) return null;
      st.push({ cap: 'Разбиваем на ряды', h: [th('lin')].concat(ts.map((t, i) => (i ? '+ ' : unx + ' = ') + (S(t).t === 'add' ? par(hn(t)) : hn(t)))) }); rs.forEach((z, i) => st.push({ cap: 'Ряд ' + (i + 1) + ': ' + 'общий член', h: [SUM(hn(z.t))] }, ...z.steps, { cap: 'Итог по ряду ' + (i + 1), h: [(z.all ? '' : xx + ' ∈ ') + z.h] })); st.push({ cap: 'Общая часть', h: ['сумма сходится там, где сходятся все ряды', 'если расходится ровно один, расходится и сумма ⇒ ' + xx + ' ∈ ' + set.html] }); return { dom: set.html, set };
    }
    const evenY = q => { if (!hasYc(q)) return false; const p = toX(q); if (hasX(q)) return false; return [-3.3, -1.7, -0.6, 0.4, 1.9, 4.1].every(v => { const w = evalNode(p, v); return isFinite(w) && w > 0; }) && Math.abs(evalNode(p, 0)) < 1e-300 || [-3.3, -1.7, -0.6, 0.4, 1.9, 4.1, 0].every(v => evalNode(p, v) > 0); };
    const absY = q => { q = S(q); if (!hasYc(q)) return absC(q); return [-3.3, -1.7, -0.6, 0.4, 1.9, 4.1].every(v => evalNode(toX(q), v) > 0) ? q : S(FN('abs', q)); };
    // |q| ≤ c(x)·g(n): список вариантов { c, g, rows, ne0 }
    function maj(q, d) {
      q = S(q); d = d || 0; if (d > 6) return []; if (!hasYc(q)) { if (!hasX(q)) return [{ c: absC(q), g: ONE, rows: [] }]; if (sgAlt(q)) return [{ c: ONE, g: ONE, rows: [] }]; const s = signG(q); return s ? [{ c: ONE, g: s < 0 ? S(MUL([MONE, q])) : q, rows: [] }] : ival(q) ? [{ c: ONE, g: ONE, rows: [mod(hn(q)) + LE + '1'] }] : []; } if (!hasX(q)) return [{ c: absY(q), g: ONE, rows: [] }];
      const comb = (A, B) => A.flatMap(a => B.map(b => ({ c: S(MUL([a.c, b.c])), g: S(MUL([a.g, b.g])), rows: a.rows.concat(b.rows), ne0: a.ne0 || b.ne0 }))).slice(0, 12);
      if (q.t === 'mul') return q.a.map(z => maj(z, d + 1)).reduce(comb); const u0 = '<i>t</i>';
      if (q.t === 'fn') { if (['sin', 'arctan', 'tanh'].includes(q.f)) { const nm = NAMES[q.f] || q.f; return maj(q.u, d + 1).map(z => ({ c: z.c, g: z.g, ne0: z.ne0, rows: ['|' + nm + ' ' + u0 + '|' + LE + '|' + u0 + '|'].concat(z.rows) })).concat(q.f === 'arctan' ? [{ c: S(MUL([HALF, CPI])), g: ONE, rows: ['|arctg ' + u0 + '|' + LT + 'π/2'] }] : [{ c: ONE, g: ONE, rows: ['|' + nm + ' ' + u0 + '|' + LE + '1'] }]); } if (q.f === 'cos') return [{ c: ONE, g: ONE, rows: ['|cos ' + u0 + '|' + LE + '1'] }]; if (q.f === 'ln') { const w = less1(q.u, ONE); if (posAll(w)) return maj(w, d + 1).map(z => Object.assign({}, z, { rows: ['0' + LE + 'ln(1 + ' + u0 + ')' + LE + u0 + ' при ' + u0 + GE + '0'].concat(z.rows) })); } if (q.f === 'exp') { if (posAll(S(MUL([MONE, q.u])))) return [{ c: ONE, g: ONE, rows: [hn(q) + LE + '1'] }]; } return []; }
      if (q.t === 'pow' && !hasX(q.e) && !hasYc(q.e)) { const e = S(q.e); if (nv(e) > 0) return maj(q.b, d + 1).map(z => ({ c: S(POW(z.c, e)), g: S(POW(z.g, e)), rows: z.rows, ne0: z.ne0 })); const bt = q.b.t === 'add' ? q.b.a : [q.b]; if (!bt.every(posAll)) return []; const nn = bt.filter(z => !hasYc(z)), xs = bt.filter(hasYc), o = []; if (nn.length) { const m = S(ADD(nn)); o.push({ c: ONE, g: S(POW(m, e)), rows: xs.length ? [hn(q.b) + GE + hn(m)] : [] }); } for (const t of xs) { const M = maj(t, d + 1)[0], fs = factorsOf(t), cx = S(MUL(fs.filter(z => !hasX(z)).concat([ONE]))), gn = S(MUL(fs.filter(z => hasX(z)).concat([ONE]))); if (hasYc(gn)) continue; o.push({ c: S(POW(cx, e)), g: S(POW(gn, e)), rows: [hn(q.b) + GE + hn(t)], ne0: true }); if (nn.length === 1 && isNum(S(MUL([e, N(1)])))) { const a = nn[0]; o.push({ c: S(MUL([POW(N(2), e), POW(cx, MUL([HALF, e]))])), g: S(POW(MUL([a, gn]), MUL([HALF, e]))), rows: [hn(q.b) + GE + '2√(' + hn(a) + DOT + hn(t) + ') ' + hint('среднее арифметическое ≥ среднего геометрического')], ne0: true }); } } return o; }
      if (q.t === 'add') { const c = q.a.find(z => !hasX(z) && !hasYc(z)), r = q.a.find(z => z !== c); if (q.a.length === 2 && c && isVal(c, 1) && r) { const [k, z] = splitCoef(r); if (isVal(k, -1) && z.t === 'fn' && z.f === 'cos') return maj(z.u, d + 1).map(w => ({ c: S(MUL([HALF, POW(w.c, N(2))])), g: S(POW(w.g, N(2))), rows: ['0' + LE + '1 − cos ' + u0 + LE + u0 + '²/2'].concat(w.rows), ne0: w.ne0 })); } }
      return [];
    }
    // неотрицательность при всех x и n
    function posAll(q) { q = S(q); if (!hasYc(q)) return hasX(q) ? !!posP(q) && posP(q).m <= 30 : nv(q) >= 0; if (!hasX(q)) return [-5.2, -3.3, -1.7, -0.6, 0, 0.4, 1.9, 4.1].every(v => { const w = evalNode(toX(q), v); return isFinite(w) && w >= 0; }); if (q.t === 'mul') return q.a.every(posAll); if (q.t === 'add') return q.a.every(posAll); if (q.t === 'pow') return !hasX(q.e) && !hasYc(q.e) && isInt(S(q.e)) && S(q.e).p % 2n === 0n && S(q.e).p > 0n || posAll(q.b); return q.t === 'fn' && ['exp', 'cosh', 'abs'].includes(q.f); }
    function genSer(f, n0, o) {
      const { st } = o; if (!has(f, z => z.t === 'pow' && hasX(z.e) && hasYc(z.b))) {
        const M = maj(f); const tryM = z => { const r = hasX(z.g) ? posAuto(z.g, bn) : null; return r && r.conv ? r : null; };
        const L = M.map(z => ({ z, r: null })), score = z => (z.ne0 ? 2 : 0) + (hasYc(z.c) ? 1 : 0); L.sort((a, b) => score(a.z) - score(b.z)); let best = null; for (const w of L) { w.r = tryM(w.z); if (w.r) { best = w; break; } } if (!best) return null; const { z, r } = best, cx = toX(z.c), dx = v => isFinite(evalNode(toX1(f, n0 + 1), v)) && isFinite(evalNode(toX1(f, n0 + 2), v)); let at0 = null; const crit = singX(cx); if (z.ne0) { const r0 = subSer(atY(f, ZERO), n0); if (!r0) return null; at0 = r0; crit.push({ node: ZERO, v: 0 }); }
        const set = buildSet(crit, dx, p => dx(p.v) && (Math.abs(p.v) < 1e-12 && at0 ? at0.conv : true)); const bH = '|' + unx + '|' + LE + (hasYc(z.c) || !isVal(z.c, 1) ? hY(z.c) + DOT : '') + bn + ', ' + bn + ' = ' + hn(z.g); st.push({ cap: 'Оцениваем модуль', h: [th('cmp')].concat(uniq(z.rows), [bH + (z.ne0 ? ' при ' + xx + ' ≠ 0' : '')]) }, ...r.steps); if (at0) st.push({ cap: 'Точка ' + xx + ' = 0', h: ['получаем ' + SUM(hn(atY(f, ZERO))) + ': ' + (at0.zero ? 'все члены 0, сходится' : 'ряд ' + kindH(at0))] }, ...(at0.zero ? [] : convSteps(at0))); st.push({ cap: 'Вывод', h: ['при ' + (z.ne0 ? xx + ' ≠ 0' : 'любом допустимом ' + xx) + ' по признаку сравнения ряд сходится абсолютно'] });
        const un1 = L.map(w => w.z.ne0 && hasYc(w.z.c) ? null : w.r === null ? (tryM(w.z) ? w : null) : w).filter(Boolean).find(w => !hasYc(w.z.c)), u2 = un1 || (hasYc(z.c) && !z.ne0 ? best : null); let uni = null; if (u2) { const cH = isVal(u2.z.c, 1) ? '' : hY(u2.z.c) + DOT, all = !hasYc(u2.z.c), rr = tryM(u2.z); uni = { short: all ? 'на всей области' : 'на любом отрезке [−<i>a</i>; <i>a</i>]', steps: [{ cap: 'Мажоранта', h: [th('wei')].concat(uniq(u2.z.rows), ['|' + unx + '|' + LE + (all ? cH : '<i>C</i>·') + hn(u2.z.g) + ' = <i>M<sub>n</sub></i>' + (all ? '' : ', <i>C</i> — наибольшее значение ' + hY(u2.z.c) + ' на отрезке')]) }, ...rr.steps, { cap: 'Вывод', h: ['оценка не зависит от ' + xx + ' ⇒ сходимость равномерная'] }], ans: [all ? 'сходится равномерно на всей области сходимости' : 'сходится равномерно на любом отрезке [−<i>a</i>; <i>a</i>]'] }; }
        return { dom: set.html, set, uni };
      }
      // всё выражено через g(x)ⁿ
      let g0 = null, bad = false; (function sc(n) { n = S(n); if (!hasYc(n)) return; if (n.t === 'pow' && hasX(n.e)) { if (hasX(n.b) || hasYc(n.e) || !linear(S(expandAll(n.e))) || !isNum(linear(S(expandAll(n.e))).a)) { bad = true; return; } if (g0 && !eqN(g0, n.b)) bad = true; g0 = n.b; return; } if (n.t === 'const') return; if (n.a) n.a.forEach(sc); if (n.b) { sc(n.b); sc(n.e); } if (n.u) { if (hasX(n.u) && hasYc(n.u)) bad = true; sc(n.u); } })(f); if (bad || !g0) return null; const gx = toX(g0), GH = hY(g0);
      const parse = t => { let a = ZERO, b = ZERO; const o2 = []; for (const q of factorsOf(S(t))) { if (q.t === 'pow' && hasX(q.e) && eqN(q.b, g0)) { const l = linear(S(expandAll(q.e))); a = nadd(a, l.a); b = S(ADD([b, l.b])); } else if (hasYc(q) && hasX(q)) return null; else o2.push(q); } return { a, b, r: S(MUL(o2.concat([ONE]))) }; };
      const region = big => { const rows = []; let A = ZERO, Bb = ZERO, rest = []; for (const q of factorsOf(f)) { if (!(hasYc(q) && hasX(q))) { rest.push(q); continue; } const [bs, e] = q.t === 'pow' && hasX(q.e) ? [q, ONE] : baseExp(q); if (bs.t !== 'add') { const p = parse(bs); if (!p || !isNum(S(e))) return null; A = nadd(A, nmul(p.a, S(e))); Bb = S(ADD([Bb, MUL([p.b, e])])); rest.push(POW(p.r, e)); continue; } const P = bs.a.map(parse); if (P.some(z => !z) || !isNum(S(e))) return null; if (P.some(z => { const c = S(MUL(factorsOf(z.r).filter(w => !hasYc(w)).concat([ONE]))); if (!hasX(c)) return false; let v = null; try { v = val(ratioN(c).r, CN); } catch (x) {} return !(v && v.k === 'num' && Math.abs(Math.abs(nv(v.c)) - 1) < 1e-9); })) return null; const key1 = P.map(z => nval(z.a)), m = big ? Math.max(...key1) : Math.min(...key1), mi = P.filter(z => nval(z.a) === m); const main = S(ADD(mi.map(z => MUL([z.r, POW(g0, z.b)])))); const mt = S(MUL([main, POW(g0, MUL([mi[0].a, X]))])); if (hasX(main) && mi.length > 1) return null; if (P.length > mi.length) rows.push(hn(bs) + TIL + hn(mt)); A = nadd(A, nmul(mi[0].a, S(e))); rest.push(POW(main, e)); } const cf = S(MUL(rest.concat([POW(g0, Bb)]))), cn = S(MUL(factorsOf(cf).filter(z => !hasYc(z)).concat([ONE]))), hx = S(MUL(factorsOf(cf).filter(hasYc).concat([ONE]))); return { A, cn, hx, rows }; };
      const res = {}; for (const big of [false, true]) { const z = region(big); if (!z) return null; const av = nval(z.A), nm = big ? '|' + GH + '| &gt; 1' : '|' + GH + '| &lt; 1', dir = big ? -av : av; const stp = [], tl = [unx + TIL + hn(S(MUL([z.hx, z.cn, POW(g0, MUL([z.A, X]))])))]; let ok; if (dir > 0) { const V = !hasX(z.cn) ? { k: 'num', c: ONE } : (() => { try { return val(ratioN(S(z.cn)).r, CN); } catch (e) { return null; } })(); if (!V || V.k !== 'num' || Math.abs(nv(V.c) - 1) > 1e-9) return null; ok = true; const qh = '|' + GH + '|<sup>' + R(z.A) + '</sup>'; stp.push(th('dal'), 'отношение соседних модулей → ' + qh + LT + '1 ⇒ ряд сходится абсолютно'); } else if (dir < 0) { ok = false; stp.push(th('nec'), 'общий член не стремится к 0 ⇒ ряд расходится'); } else { const c = z.cn; if (hasX(c) && !signG(c)) return null; if (!hasX(c)) { ok = false; stp.push(th('nec'), unx + ' → ' + hn(S(MUL([z.hx, c]))) + ' ≠ 0 ⇒ ряд расходится'); } else { const r = posAuto(signG(c) < 0 ? S(MUL([MONE, c])) : c, bn); if (!r) return null; ok = r.conv; stp.push(th('cmL'), 'сравниваем с ' + SUM(hn(c)) + ', он ' + (ok ? 'сходится' : 'расходится') + ' (' + r.tag + ')'); } } res[big] = { ok, z }; st.push({ cap: 'Случай ' + nm, h: [GH + '<sup><i>n</i></sup> → ' + (big ? '∞' : '0') + (z.rows.length ? ', главные члены:' : '')].concat(z.rows, tl, stp) }); }
      const ptv = {}; for (const s of [1, -1]) { const sols = solveEq(gx, s > 0 ? ONE : MONE); if (!sols) return null; if (!sols.length) continue; const rp = n => { n = S(n); if (!hasYc(n)) return n; if (n.t === 'pow' && hasX(n.e) && eqN(n.b, g0)) return s > 0 ? ONE : S(POW(MONE, n.e)); if (n.t === 'const') return n; if (n.a) return S({ t: n.t, a: n.a.map(rp) }); if (n.t === 'pow') return S(POW(rp(n.b), rp(n.e))); return S(FN(n.f, rp(n.u))); }; let fe = null; try { fe = foldEv(rp(f)); } catch (e) { fe = null; } if (!fe) { ptv[s] = false; st.push({ cap: 'Точка ' + GH + ' = ' + (s > 0 ? '1' : '−1'), h: ['знаменатель равен 0, члены ряда не определены'] }); continue; } if (hasYc(fe)) { if (sols.length !== 1 || !sols[0].node) return null; fe = atY(fe, sols[0].node); } let def = true; for (let k = n0; k < n0 + 30; k++) if (!isFinite(evalNode(fe, k))) def = false; if (!def) { ptv[s] = false; st.push({ cap: 'Точка ' + GH + ' = ' + (s > 0 ? '1' : '−1'), h: ['члены ряда не определены (знаменатель равен 0)'] }); continue; } const r = subSer(fe, n0); if (!r) return null; ptv[s] = r.conv; st.push({ cap: 'Точка ' + GH + ' = ' + (s > 0 ? '1' : '−1'), h: ['получаем ' + SUM(hn(fe)) + ': ряд ' + kindH(r)] }, ...convSteps(r)); }
      const cr = solveEq(gx, ONE).concat(solveEq(gx, MONE), singX(gx), solveEq(gx, ZERO) || []), ev0 = v => { const g1 = evalNode(gx, v); if (!isFinite(g1)) return false; if (Math.abs(Math.abs(g1) - 1) < 1e-8) return !!ptv[g1 > 0 ? 1 : -1]; if (g1 === 0 || Math.abs(g1) < 1e-13) { const r = subSer(atY(f, recog(v) || ZERO), n0); return !!(r && r.conv); } return res[Math.abs(g1) > 1].ok; }; const set = buildSet(cr, ev0, p => ev0(p.v)); st.push({ cap: 'Собираем', h: [xx + ' ∈ ' + set.html] }); return { dom: set.html, set };
    }
    const toX1 = (f, k) => S(replaceKey(subs(f, N(BigInt(k))), 'Y', X));
    /* ---------- разложение f(x) в ряд Маклорена ---------- */
    Object.assign(TH, {
      bin: '<b>Биномиальный ряд.</b> (1 + <i>x</i>)<sup><i>α</i></sup> = 1 + ∑ <i>α</i>(<i>α</i> − 1)…(<i>α</i> − <i>n</i> + 1)/<i>n</i>! · <i>x<sup>n</sup></i> (сумма от <i>n</i> = 1) при |<i>x</i>| &lt; 1. На концах: при <i>x</i> = 1 верно, если <i>α</i> &gt; −1, при <i>x</i> = −1 верно, если <i>α</i> &gt; 0.',
      asn: '<b>Ряд Маклорена.</b> arcsin <i>x</i> = ∑ (2<i>n</i>)!/(4<sup><i>n</i></sup>(<i>n</i>!)²(2<i>n</i> + 1)) · <i>x</i><sup>2<i>n</i>+1</sup> (сумма от <i>n</i> = 0) при |<i>x</i>| ≤ 1.',
      gms: '<b>Геометрический ряд.</b> 1/(1 − <i>x</i>) = ∑ <i>x<sup>n</sup></i> (сумма от <i>n</i> = 0) при |<i>x</i>| &lt; 1.',
      lgp: '<b>Ряд Маклорена.</b> ln(1 + <i>x</i>) = ∑ (−1)<sup><i>n</i>−1</sup><i>x<sup>n</sup></i>/<i>n</i> (сумма от <i>n</i> = 1) при −1 &lt; <i>x</i> ≤ 1.',
      unq: '<b>Единственность.</b> Если функция разложена в степенной ряд, это и есть её ряд Тейлора, каким бы способом его ни получили.'
    });
    function expand(f0) {
      VC = new Map(); LC.clear(); GD = 0; NST = 1; const f = S(f0); if (!hasX(f)) throw new Error('Нужна буква n или x'); const at0 = isFinite(evalNode(f, 0)); if (!at0) { const w = [1e-4, -1e-4].map(z => evalNode(f, z)); if (!w.every(isFinite) || Math.abs(w[0] - w[1]) > 1e-2 * Math.max(1, Math.abs(w[0]))) throw new Error('В точке 0 функция не определена'); } const Xn = S(YC), pieces = [], terms = [];
      // u = a·xᵏ
      const mono1 = u => { u = S(u); const p = polyCoeffs(u); if (p) { const nz = p.map((c, i) => [c, i]).filter(([c]) => c.p !== 0n); return nz.length === 1 && nz[0][1] > 0 ? { a: nz[0][0], k: nz[0][1] } : null; } const fs = factorsOf(u), x = fs.filter(hasX); if (x.length !== 1) return null; const [b, e] = baseExp(x[0]); if (b.t !== 'var' || !isInt(e) || e.p < 1n) return null; return { a: S(MUL(fs.filter(z => !hasX(z)).concat([ONE]))), k: Number(e.p) }; };
      const pwC = (a, e) => { a = S(a); if (!isNum(a)) return POW(a, e); const s = a.p < 0n, p = s ? -a.p : a.p; return MUL([s ? POW(MONE, e) : ONE, p === 1n ? ONE : POW(N(p), e), a.q === 1n ? ONE : POW(N(a.q), MUL([MONE, e]))]); };
      const YP = (e) => POW(YC, S(expandAll(e))), nX = X; let curSh = 0; const add = (c, coef, ex, n1, lim, thk, why) => terms.push({ sh: curSh, c: S(c), coef, ex: S(expandAll(ex)), n1, lim, thk, why });      // c·∑ coef(n)·x^{ex(n)}
      const RAD = (m, incl) => ({ r: S(POW(absC(m.a), N(-1, BigInt(m.k)))), k: m.k, neg: nv(m.a) < 0, incl });
      const known = (g0, c, sh) => {          // g0(x)·c·x^sh
        g0 = S(g0); curSh = sh; const pw = (m, e) => ADD([MUL([N(BigInt(m.k)), e]), N(BigInt(sh))]);
        if (polyCoeffs(g0)) { polyCoeffs(g0).forEach((k, i) => { if (k.p !== 0n) pieces.push(S(MUL([c, k, POW(X, N(BigInt(i + sh)))]))); }); return true; }
        if (g0.t === 'fn' && g0.f === 'exp' || g0.t === 'pow' && !hasX(g0.b)) { const u = g0.t === 'fn' ? g0.u : S(MUL([g0.e, FN('ln', g0.b)])), p = S(expandAll(u)), k = polyCoeffs(p) ? S(subs(p, ZERO)) : ZERO, m = mono1(S(ADD([p, MUL([MONE, k])]))); if (!m) return false; add(MUL([c, FN('exp', k)]), MUL([pwC(m.a, nX), POW(FN('fact', nX), MONE)]), pw(m, nX), 0, null, 'exp', R(g0)); return true; }
        if (g0.t === 'fn' && ['sin', 'cos', 'sinh', 'cosh'].includes(g0.f)) { const m = mono1(g0.u); if (!m) return false; const od = g0.f === 'sin' || g0.f === 'sinh', tr1 = g0.f === 'sin' || g0.f === 'cos', e = ADD([MUL([N(2), nX]), od ? ONE : ZERO]); add(c, MUL([tr1 ? POW(MONE, nX) : ONE, pwC(m.a, e), POW(FN('fact', e), MONE)]), pw(m, e), 0, null, tr1 ? 'sin' : 'shh', R(g0)); return true; }
        if (g0.t === 'pow' && isInt(S(g0.e)) && S(g0.e).p > 1n && has(g0.b, isTr)) { const tp = trigPoly(g0); if (!tp) return false; return tp.every(t => known(t.k === '1' ? ONE : FN(t.k === 'c' ? 'cos' : 'sin', t.u), S(MUL([c, t.c])), sh)); }
        if (g0.t === 'fn' && g0.f === 'ln') { let ok = true; { const p = polyCoeffs(S(expandAll(g0.u))), m = p && nval(p[0]) > 0 && mono1(S(MUL([ADD([polyNode(p), nneg(p[0])]), POW(p[0], MONE)]))); if (m) { add(c, MUL([POW(MONE, ADD([nX, MONE])), pwC(m.a, nX), POW(nX, MONE)]), pw(m, nX), 1, RAD(m, 'ln'), 'lgp', 'ln' + par('1 ' + (nv(m.a) < 0 ? '− ' : '+ ') + R(S(MUL([absC(m.a), POW(X, N(BigInt(m.k)))]))))); if (!isVal(p[0], 1)) pieces.push(S(MUL([c, FN('ln', p[0]), POW(X, N(BigInt(sh)))]))); return true; } } const t = together(g0.u); const fac = l => l.map(z => S(z)).flatMap(z => { const [b, e] = baseExp(z); return polyCoeffs(b) && hasX(b) && deg(polyCoeffs(b)) > 1 ? factorPoly(b).map(w => [w, e]) : [[b, e]]; }); const F = fac(t.nf).concat(fac(t.df).map(([b, e]) => [b, S(MUL([MONE, e]))])); let k0 = ONE; for (const [b, e] of F) { if (!hasX(b)) { k0 = S(MUL([k0, POW(b, e)])); continue; } const p = polyCoeffs(S(expandAll(b))); if (!p || p[0].p === 0n) { ok = false; break; } const m = mono1(S(MUL([ADD([S(expandAll(b)), nneg(p[0])]), POW(p[0], MONE)]))); if (!m) { ok = false; break; } k0 = S(MUL([k0, POW(p[0], e)])); add(MUL([c, e]), MUL([POW(MONE, ADD([nX, MONE])), pwC(m.a, nX), POW(nX, MONE)]), pw(m, nX), 1, RAD(m, 'ln'), 'lgp', 'ln' + par('1 ' + (nv(m.a) < 0 ? '− ' : '+ ') + R(S(MUL([absC(m.a), POW(X, N(BigInt(m.k)))]))))); } if (!ok) return false; if (nv(k0) <= 0) return false; if (!isVal(k0, 1)) pieces.push(S(MUL([c, FN('ln', k0), POW(X, N(BigInt(sh)))]))); return true; }
        if (g0.t === 'fn' && g0.f === 'arctan') { const m = mono1(g0.u); if (!m) return false; const e = ADD([MUL([N(2), nX]), ONE]); add(c, MUL([POW(MONE, nX), pwC(m.a, e), POW(e, MONE)]), pw(m, e), 0, RAD(m, 'both'), 'atn', R(g0)); return true; }
        if (g0.t === 'fn' && g0.f === 'arcsin') { const m = mono1(g0.u); if (!m) return false; const e = ADD([MUL([N(2), nX]), ONE]); add(c, MUL([FN('fact', MUL([N(2), nX])), pwC(m.a, e), POW(MUL([POW(N(4), nX), POW(FN('fact', nX), N(2)), e]), MONE)]), pw(m, e), 0, RAD(m, 'both'), 'asn', R(g0)); return true; }
        if (g0.t === 'pow' && !hasX(g0.e)) { const b = S(expandAll(g0.b)), e = S(g0.e), p = polyCoeffs(b); if (!p || p[0].p === 0n) return false; const m = mono1(S(MUL([ADD([b, nneg(p[0])]), POW(p[0], MONE)]))); if (!m || !isNum(e)) return false; const c2 = S(MUL([c, POW(p[0], e)])); if (nval(p[0]) < 0 && !isInt(e)) return false; const why = R(g0);
          if (isVal(e, -1)) { add(c2, pwC(S(MUL([MONE, m.a])), nX), pw(m, nX), 0, RAD(m, 'none'), 'gms', why); return true; }
          if (isInt(e) && e.p < 0n && e.p >= -4n) { const r = Number(-e.p); let P = ONE; for (let j = 1; j < r; j++) P = MUL([P, ADD([nX, N(BigInt(j))])]); add(c2, MUL([S(P), POW(N(fact(BigInt(r - 1))), MONE), pwC(S(MUL([MONE, m.a])), nX)]), pw(m, nX), 0, RAD(m, 'none'), 'bin', why); return true; }
          if (e.q === 2n && (e.p === -1n || e.p === 1n)) { const cf = [FN('fact', MUL([N(2), nX])), POW(MUL([POW(N(4), nX), POW(FN('fact', nX), N(2))]), MONE)]; if (e.p === -1n) add(c2, MUL([pwC(S(MUL([MONE, m.a])), nX)].concat(cf)), pw(m, nX), 0, RAD(m, 'half'), 'bin', why); else add(MUL([MONE, c2]), MUL([pwC(S(MUL([MONE, m.a])), nX), POW(ADD([MUL([N(2), nX]), MONE]), MONE)].concat(cf)), pw(m, nX), 0, RAD(m, 'both'), 'bin', why); return true; }
          terms.push({ sh, c: S(c2), gen: { p: e, a: m.a, k: m.k }, coef: null, ex: S(expandAll(pw(m, nX))), n1: 1, lim: RAD(m, nv(e) > 0 ? 'both' : nv(e) > -1 ? 'half' : 'none'), thk: 'bin', why }); pieces.push(S(MUL([c2, POW(X, N(BigInt(sh)))]))); return true; }
        return false; };
      const cAt = (t, j) => { if (t.coef) return S(subs(t.coef, N(BigInt(j)))); let r = ONE; for (let i = 0; i < j; i++) r = S(MUL([r, ADD([t.gen.p, N(BigInt(-i))]), N(1, BigInt(i + 1))])); return S(MUL([r, POW(t.gen.a, N(BigInt(j)))])); };
      const doT = t => { const fs = factorsOf(S(t)); let c = ONE, sh = 0; const r = []; for (const q of fs) { if (!hasX(q)) { c = S(MUL([c, q])); continue; } const [b, e] = baseExp(q); if (b.t === 'var' && isInt(e)) { sh += Number(e.p); continue; } r.push(q); } if (!r.length) { pieces.push(S(t)); return true; } const po = r.filter(q => polyCoeffs(q)), no = r.filter(q => !polyCoeffs(q)); if (no.length > 1) { const T = S(MUL(no)); if (no.every(q => has(q, isTr) && trigPoly(q))) { const tp = trigPoly(T); return !!tp && tp.every(z => known(z.k === '1' ? ONE : FN(z.k === 'c' ? 'cos' : 'sin', z.u), S(MUL([c, z.c])), sh)); } return false; } const g0 = no[0] || ONE; if (!po.length) return known(g0, c, sh); const P = polyCoeffs(S(expandAll(S(MUL(po))))); return P.every((k, i) => k.p === 0n || known(g0, S(MUL([c, k])), sh + i)); };
      let ok = false; const parts = []; const tryAll = l => { pieces.length = 0; terms.length = 0; return l.every(doT); }; let rows0 = [];
      ok = tryAll(termsOf(f)); if (!ok) { try { const t = together(f); const P = polyCoeffs(S(expandAll(S(MUL(t.nf.concat([ONE])))))), Q = polyCoeffs(S(expandAll(S(MUL(t.df.concat([ONE])))))); if (P && Q && deg(Q) > 0) { const dv = polyDiv(P, Q), rs = rationalRoots(Q); if (rs.length === deg(Q) && new Set(rs.map(key)).size === rs.length) { const dD = S(diff(polyNode(Q))), l = [S(polyNode(dv.q))].filter(z => !isZ(z)).concat(rs.map(r => { const A = ndiv(polyEval(dv.r, r), S(subs(dD, r))); return S(MUL([A, POW(S(ADD([X, nneg(r)])), MONE)])); })); rows0 = ['раскладываем на простейшие: ' + R(f) + ' = ' + R(S(ADD(l)))]; ok = tryAll(l); } } } catch (e) {} } if (!ok) { try { const e1 = S(expandAll(f)); if (!eqN(e1, f)) { ok = tryAll(termsOf(e1)); if (ok) rows0 = [R(f) + ' = ' + R(e1)]; } } catch (e) {} } if (!ok || !terms.length && !pieces.length) throw new Error('Общий член не выписывается, возьми «Тейлор»');
      for (const t of terms) { for (let g1 = 0; g1 < 8; g1++) { const e = Number(S(subs(t.ex, N(BigInt(t.n1)))).p); if (e >= 0) break; const v = S(MUL([t.c, cAt(t, t.n1), POW(X, N(BigInt(e)))])), i = pieces.findIndex(p => isZ(S(ADD([p, v])))); if (i < 0) break; pieces.splice(i, 1); t.n1++; } } if (pieces.some(p => { const [b, e] = baseExp(factorsOf(S(p)).find(hasX) || ONE); return b.t === 'var' && isInt(e) && e.p < 0n; })) throw new Error('В точке 0 у функции особенность');
      if (terms.some(t => { const m = polyCoeffs(t.ex); return m && nval(m[0]) + t.n1 * nval(m[1] || ZERO) < 0; })) { const neg = terms.filter(t => { const m = polyCoeffs(t.ex); return nval(m[0]) + t.n1 * nval(m[1]) < 0; }); if (neg.length) throw new Error('В точке 0 у функции особенность'); }
      const HN = z => hn(z), sTerm = t => foldEv(S(MUL([t.coef, POW(YC, t.ex)]))), genH = t => { const p = t.gen.p, ph = isInt(p) && p.p > 0n ? R(p) : par(R(p)), y = S(MUL([pwC(t.gen.a, nX), POW(YC, t.ex)])); return frac(ph + par(R(p) + ' − 1') + '…' + par(R(p) + ' − <i>n</i> + 1'), '<i>n</i>!') + DOT + hn(tidyMul(y)); }, sH = t => '∑<sub><i>n</i>=' + t.n1 + '</sub><sup>∞</sup> ', cH = t => { if (t.gen) { const s = splitSign(S(t.c)); return { neg: s.neg, h: (isVal(s.body, 1) ? '' : R(s.body) + DOT) + sH(t) + genH(t) }; } let nt = tidyMul(sTerm(t)); const s1 = splitSign(nt), s = splitSign(S(MUL([t.c, s1.neg ? MONE : ONE]))); if (s1.neg) nt = s1.body; return { neg: s.neg, h: (isVal(s.body, 1) ? '' : R(s.body) + DOT) + sH(t) + HN(nt) }; };
      const baseH = t => { const t0 = Object.assign({}, t, { c: ONE, ex: S(expandAll(S(ADD([t.ex, N(BigInt(-t.sh))])))) }), b = cH(t0), f1 = z => (z.neg ? '−' : '') + z.h, a = t.c && isVal(t.c, 1) && !t.sh; const own = !t.gen && nv(t.c) !== undefined; return a || !own ? [f1(cH(t))] : [t.why + ' = ' + f1(b), 'с множителем ' + R(S(MUL([t.c, POW(X, N(BigInt(t.sh)))]))) + ': ' + f1(cH(t))]; };
      // проверка численно
      let Rm = Infinity; terms.forEach(t => { if (t.lim) Rm = Math.min(Rm, nv(t.lim.r)); }); for (const z of [0.31, -0.42]) { const x0 = z * Math.min(1, Rm); let s = 0; pieces.forEach(p => { s += evalNode(p, x0); }); for (const t of terms) { let w = 0; const ex2 = polyCoeffs(t.ex), g1 = t.coef ? S(t.coef) : null; let cg = 1; if (t.gen) for (let i = 0; i < t.n1; i++) cg *= (nval(t.gen.p) - i) / (i + 1) * nval(t.gen.a); for (let j = t.n1; j < 90; j++) { const v = (g1 ? evalNode(g1, j) : cg) * Math.pow(x0, nval(ex2[0]) + j * nval(ex2[1])); if (t.gen) cg *= (nval(t.gen.p) - j) / (j + 1) * nval(t.gen.a); if (isFinite(v)) w += v; } s += nv(t.c) * w; } if (!(Math.abs(s - evalNode(f, x0)) < 1e-7 * Math.max(1, Math.abs(s)))) { if (DBG.on) console.log('разложение не сошлось', x0, s, evalNode(f, x0)); throw new Error('Не умею разложить эту функцию'); } }
      const pc = pieces.length ? S(ADD(pieces)) : null, sum = signed((pc && !isZ(pc) ? [{ neg: false, h: R(pc) }] : []).concat(terms.map(cH))), LH = '<i>f</i>(<i>x</i>) = ';
      const domT = t => { if (!t.lim) return null; const r = R(nice(t.lim.r)), i = t.lim.incl, ev1 = t.lim.k % 2 === 0; const L0 = i === 'both' ? [true, true] : i === 'none' ? [false, false] : i === 'ln' || i === 'half' ? (ev1 ? (t.lim.neg ? [false, false] : [true, true]) : t.lim.neg ? [true, false] : [false, true]) : [false, false]; return { r: nv(t.lim.r), rh: r, l: L0[0], h: L0[1] }; };
      const ds = terms.map(domT).filter(Boolean), mn = ds.length ? Math.min(...ds.map(d => d.r)) : Infinity, at = ds.filter(d => Math.abs(d.r - mn) < 1e-9), dom = ds.length ? (at.every(d => d.l) ? '[' : '(') + '−' + at[0].rh + '; ' + at[0].rh + (at.every(d => d.h) ? ']' : ')') : '(−∞; +∞)';
      const seen = new Set(), st = []; if (rows0.length) st.push({ cap: 'Готовим функцию', h: rows0 }); for (const t of terms) { const d = domT(t), mk1 = t.why + t.thk; if (seen.has(mk1)) continue; seen.add(mk1); st.push({ cap: 'Раскладываем ' + t.why, h: [th(t.thk)].concat(baseH(t), [d ? 'верно при |' + xx + '|' + LT + d.rh + (d.l || d.h ? ' и на ' + (d.l && d.h ? 'обоих концах' : d.h ? 'правом конце' : 'левом конце') : '') : 'верно при всех ' + xx]) }); }
      st.push({ cap: 'Собираем', h: [LH + sum] });
      // первые члены
      const cf = new Map(); let hi = 0; const addc = (e, v) => { const k = Number(e); if (k > 40) return; const o = cf.get(k); cf.set(k, o ? S(ADD([o, v])) : S(v)); }; pieces.forEach(p => { const fs = factorsOf(S(p)); let e = 0n, c = ONE; fs.forEach(q => { const [b, x] = baseExp(q); if (b.t === 'var') e += x.p; else c = S(MUL([c, q])); }); addc(e, c); }); terms.forEach(t => { for (let j = t.n1; j < t.n1 + 9; j++) { const e = S(subs(t.ex, N(BigInt(j)))); addc(e.p, S(MUL([t.c, cAt(t, j)]))); hi = Math.max(hi, Number(e.p)); } }); const mins = Math.min(...terms.map(t => Number(S(subs(t.ex, N(BigInt(t.n1 + 9)))).p)), 99), fl = [...cf.entries()].filter(([e, v]) => !isZ(v) && e < mins).sort((a, b) => a[0] - b[0]).slice(0, 6), first = signed(fl.map(([e, v]) => { const s = splitSign(S(MUL([nice(v), POW(X, N(BigInt(e)))]))); return { neg: s.neg, h: R(s.body) }; })) + (terms.length ? ' + …' : '');
      const mk = (id, name, short, steps, a) => ({ id, group: 'what', name, short, kind: 'val', steps: clean(steps.concat([{ cap: 'Ответ', h: a, ans: true, _v: false }])) });
      return { items: [mk('exp', 'Разложение в ряд', LH + sum, st.concat([{ cap: 'Почему это ряд Маклорена', h: [th('unq')] }]), [LH + sum, 'при ' + xx + ' ∈ ' + dom].concat(at0 ? [] : ['в точке 0 вместо <i>f</i>(<i>x</i>) берём её предел'])), mk('fir', 'Первые члены', first, [{ cap: 'Подставляем n = 0, 1, 2, …', h: [LH + sum] }], [LH + first]), mk('dom', 'Где верно', dom, terms.map(t => { const d = domT(t); return { cap: 'Ряд для ' + t.why, h: [th(t.thk), d ? xx + ' ∈ ' + (d.l ? '[' : '(') + '−' + d.rh + '; ' + d.rh + (d.h ? ']' : ')') : 'при всех ' + xx] }; }).concat(terms.length > 1 ? [{ cap: 'Общая часть', h: ['равенство верно там, где сходятся все ряды'] }] : []), [xx + ' ∈ ' + dom])], power: true, exp: true, n0: 0, dom: { R: mn, l: ds.length ? at.every(d => d.l) : false, r: ds.length ? at.every(d => d.h) : false }, terms, pieces };
    }

    /* ---------- полярные координаты: r = f(φ), строим как на семинаре ---------- */
    function polar(f0, opt) {
      opt = opt || {}; let f = S(f0), idn = ''; const FI = '<i>φ</i>', rh = '<i>r</i>', xh = '<i>x</i>', yh = '<i>y</i>', kh = '<i>k</i>', skip = !!opt.skip;
      { const fs = factorsOf(f), v = fs.filter(hasX); const u2 = u => S(expandAll(S(MUL([N(2), u])))); if (v.length === 2 && v.every(z => z.t === 'fn') && v.map(z => z.f).sort().join() === 'cos,sin' && eqN(v[0].u, v[1].u)) { const u = v[0].u, c = S(MUL(fs.filter(z => !hasX(z)).concat([HALF]))); f = S(MUL([c, FN('sin', u2(u))])); idn = 'sin α cos α = ' + frac('1', '2') + ' sin 2α'; }
        else if (f.t === 'add' && f.a.length === 2) { const q = f.a.map(z => { const w = factorsOf(z), y = w.filter(hasX); return y.length === 1 && y[0].t === 'pow' && isNum(S(y[0].e)) && isVal(S(y[0].e), 2) && y[0].b.t === 'fn' ? { c: S(MUL(w.filter(t => !hasX(t)).concat([ONE]))), g: y[0].b } : null; }); if (q[0] && q[1]) { const cs = q.find(z => z.g.f === 'cos'), sn = q.find(z => z.g.f === 'sin'); if (cs && sn && eqN(cs.g.u, sn.g.u) && eqN(S(MUL([MONE, cs.c])), sn.c)) { f = S(MUL([cs.c, FN('cos', u2(cs.g.u))])); idn = 'cos² α − sin² α = cos 2α'; } } } }
      const PH = n => R(S(n)).replace(/<i>x<\/i>/g, FI), TF = h => h.replace(/<i>[tx]<\/i>/g, FI), F = t => evalNode(f, t), RI = rh + '(' + FI + ')';
      const PI2 = S(MUL([N(2), CPI])), nz = v => Math.abs(v) < 1e-9, sqN = v => { const q = recog(v * v); return q && isNum(q) && q.p > 0n && q.q <= 100n && q.p < 1000n && Math.abs(nv(q) - v * v) < 1e-11 * Math.max(1, v * v) ? nice(S(MUL([v < 0 ? MONE : ONE, POW(q, HALF)]))) : null; }, tn = n => { const q = S(n), v = nv(q); return recogT(v) || (isNum(q) ? q : sqN(v)) || nice(q); }, pt = n => { const q = tn(n); return { node: q, v: nv(q) }; };
      const pH = p => p.node && simpleNode(p.node) ? R(p.node) : '≈ ' + fmtN(p.v, 2), pB = p => pH(p).replace(/^≈ /, ''), same = (a, b) => Math.abs(a.v - b.v) < 1e-7, okv = t => isFinite(F(t)) && Math.abs(F(t)) < 1e7 || !isFinite(F(t)) && [1, -1].some(q => { const v = F(t + q * 1e-9); return isFinite(v) && Math.abs(v) < 1e-3; });
      const cnt = [0.137, 0.71, 1.23, 1.97, 2.61, 3.37, 4.29, 5.11, 5.83, 0.453];
      const eqF = g => { let n = 0; for (const t of cnt) { const a = F(t), b = g(t); if (isFinite(a) !== isFinite(b)) return false; if (!isFinite(a)) continue; if (Math.abs(a - b) > 1e-8 * Math.max(1, Math.abs(a))) return false; n++; } return n > 1; };
      const conds = condsOf(f, []); if (!hasX(f) && !isFinite(nv(f))) throw new Error('Не удалось вычислить r');
      // ---- период ----
      let per = 0; const trg = has(f, z => z.t === 'fn' && ['sin', 'cos', 'tan', 'cot'].includes(z.f) && hasX(z.u)); if (!hasX(f)) per = 1; else if (trg) for (let k = 1; k <= 12 && !per; k++) if (eqF(t => F(t + 2 * Math.PI * k))) per = k;
      let half = 0; if (per) for (let j = 1; j < 2 * per + 1 && !half; j += 2) if (hasX(f) && eqF(t => -F(t + Math.PI * j))) half = j;
      const user = opt.a || opt.b; let lo, hi; if (user) { lo = pt(opt.a || ZERO); hi = pt(opt.b || S(ADD([lo.node, per ? MUL([N(per), PI2]) : MUL([N(2), PI2])]))); if (!(hi.v > lo.v)) throw new Error('Нужно: φ от меньше, чем φ до'); if (hi.v - lo.v > 60) throw new Error('Слишком большой промежуток φ'); }
      else if (per) { lo = pt(ZERO); hi = pt(MUL([N(per), PI2])); }
      else { const g = Math.abs(F(4 * Math.PI)) / Math.abs(F(2 * Math.PI)); if (g > 30 && okv(-1)) { lo = pt(MUL([MONE, CPI])); hi = pt(CPI); } else { lo = pt(ZERO); hi = pt(MUL([N(2), PI2])); } if (![0.3, 1, 2, 3, 5, 8, 11].some(okv) && okv(-1)) { lo = pt(MUL([N(-2), PI2])); hi = pt(ZERO); } }
      const Tv = hi.v - lo.v, full = !user && !!per;
      // ---- r = A + B·sin u, C/(…), C·√(…) ----
      const one = g => {                       // A + B·trig(mφ + b)
        g = S(g); const ts = g.t === 'add' ? g.a : [g], c = ts.filter(z => !hasX(z)), v = ts.filter(hasX); if (v.length !== 1) return null; const fs = factorsOf(v[0]), k = S(MUL(fs.filter(z => !hasX(z)).concat([ONE]))), w = fs.filter(hasX); if (w.length !== 1 || w[0].t !== 'fn' || !['sin', 'cos'].includes(w[0].f)) return null; const l = linear(S(expandAll(w[0].u))); if (!l || !(nv(l.a) > 0)) return null;
        return { A: S(ADD(c.concat([ZERO]))), B: k, fn: w[0].f, u: w[0].u, m: l.a, b: l.b, T: w[0] };
      };
      const shape = (() => { const fs = factorsOf(f), c = S(MUL(fs.filter(z => !hasX(z)).concat([ONE]))), v = fs.filter(hasX); if (v.length !== 1) return { kind: 'gen', E: f, c: ONE, one: one(f) }; const z = v[0], e = z.t === 'pow' && !hasX(z.e) ? S(z.e) : ONE, E = z.t === 'pow' && !hasX(z.e) ? S(z.b) : z; if (!isNum(e)) return { kind: 'gen', E: f, c: ONE }; const o = one(E); if (isInt(e)) return { kind: e.p % 2n === 0n ? 'even' : e.p < 0n ? 'inv' : 'val', c, E, e, one: o }; return { kind: 'root', c, E, e, one: o }; })();
      // решаем A + B·trig(u) ≥ 0 (или > 0) → { rows, secs }
      function ineq(o, strict, neg, lead) {
        const s = nv(o.B) * (neg ? -1 : 1) > 0 ? 1 : -1, c = nice(S(MUL([MONE, o.A, POW(o.B, MONE)]))), cv = nv(c), G1 = strict ? GT : GE, L1 = strict ? LT : LE, th1 = PH(o.T), uh = PH(o.u); const rows = lead ? [lead] : [], rel = th1 + (s > 0 ? G1 : L1) + R(c);
        if (s > 0 ? cv < -1 - 1e-12 || !strict && cv <= -1 + 1e-12 : cv > 1 + 1e-12 || !strict && cv >= 1 - 1e-12) return { all: true, rows: rows.concat([rel + ' верно при всех ' + FI]) }; if (s > 0 ? cv > 1 + 1e-12 || strict && cv >= 1 - 1e-12 : cv < -1 - 1e-12 || strict && cv <= -1 + 1e-12) return { none: true, rows: rows.concat([rel + ' не бывает']) };
        const al = tn(FN(o.fn === 'sin' ? 'arcsin' : 'arccos', c)); const [a, b] = o.fn === 'sin' ? (s > 0 ? [al, ADD([CPI, MUL([MONE, al])])] : [ADD([CPI, MUL([MONE, al])]), ADD([PI2, al])]) : (s > 0 ? [MUL([MONE, al]), al] : [al, ADD([PI2, MUL([MONE, al])])]); const A = tn(a), B = tn(b), sh = z => isZ(z) ? '' : R(z) + ' + ';
        if (!lead || lead.replace(/^.*⇔ /, '') !== rel) rows.push(rel); rows.push(sh(A) + '2π' + kh + L1 + uh + L1 + R(B) + ' + 2π' + kh); const st = tn(MUL([PI2, POW(o.m, MONE)])), a1 = tn(MUL([ADD([A, MUL([MONE, o.b])]), POW(o.m, MONE)])), b1 = tn(MUL([ADD([B, MUL([MONE, o.b])]), POW(o.m, MONE)])), q0 = recog(nv(st) / Math.PI), stH = q0 && isNum(q0) ? (q0.q === 1n ? (q0.p === 1n ? '' : q0.p) + 'π' + kh : frac((q0.p === 1n ? '' : q0.p) + 'π' + kh, String(q0.q))) : R(st) + kh;
        if (!isVal(S(o.m), 1) || !isZ(o.b)) rows.push(sh(a1) + stH + L1 + FI + L1 + sh(b1).replace(/ \+ $/, '') + (isZ(b1) ? '' : ' + ') + stH);
        const secs = [], mid0 = (nv(a1) + nv(b1)) / 2, w = nv(st), k0 = Math.ceil((lo.v - mid0) / w - 1e-9); for (let k = k0; secs.length < 40; k++) { const m = mid0 + k * w; if (full ? m >= hi.v - 1e-9 : nv(a1) + k * w >= hi.v - 1e-9) break; secs.push({ a: pt(ADD([a1, MUL([N(BigInt(k)), st])])), b: pt(ADD([b1, MUL([N(BigInt(k)), st])])), k }); }
        if (!full) { const p = { a: pt(ADD([a1, MUL([N(BigInt(k0 - 1)), st])])), b: pt(ADD([b1, MUL([N(BigInt(k0 - 1)), st])])), k: k0 - 1 }; if (p.b.v > lo.v + 1e-9) secs.unshift(p); secs.forEach(q => { if (q.a.v < lo.v) q.a = lo; if (q.b.v > hi.v) q.b = hi; }); }
        const br = q => (strict ? '(' : '[') + pB(q.a) + '; ' + pB(q.b) + (strict ? ')' : ']'); secs.slice(0, 12).forEach(q => rows.push((secs.length > 1 ? kh + ' = ' + (q.k < 0 ? '−' : '') + Math.abs(q.k) + ': ' : '') + FI + ' ∈ ' + br(q))); return { rows, secs, strict, br };
      }
      // ---- какие φ ----
      const L1 = [], dz = []; let dSec = null;
      conds.forEach(c => { const h = TF(condH(c)); if (c.rel !== 'ne' && shape.kind === 'root' && shape.one && key(S(c.u)) === key(S(shape.E))) { const q = ineq(shape.one, nv(shape.e) < 0, false, h); L1.push(...q.rows); if (q.none) throw new Error('r не определён'); if (q.secs) dSec = q; if (q.secs) q.secs.forEach(z => dz.push(z.a, z.b)); return; }
        const ps = uniqPts((c.rel === 'le1' ? [ADD([c.u, MONE]), ADD([c.u, ONE])] : [c.u]).flatMap(q => tZeros(q, lo.v, hi.v))); dz.push(...ps); if (c.rel === 'ne') { const w = ps.map(p => FI + ' ≠ ' + pH(p)).join(', '); L1.push(h + (ps.length && w !== h ? ' ⇒ ' + w : '')); } else L1.push(h); });
      const Th = full ? R(hi.node) : '', wH = (okv(lo.v) || full ? '[' : '(') + pB(lo) + '; ' + pB(hi) + ']';
      if (idn) L1.unshift(idn + ' ⇒ ' + rh + ' = ' + PH(f));
      if (!hasX(f)) L1.push(rh + ' не зависит от ' + FI + ', берём ' + FI + ' ∈ [0; 2π]');
      else if (user) L1.push('по условию ' + FI + ' ∈ ' + wH);
      else if (per) L1.push(rh + '(' + FI + ' + ' + Th + ') = ' + RI + ' ⇒ хватает промежутка длиной ' + Th);
      else L1.push((trg ? 'кривая не замыкается' : rh + ' не повторяется, это спираль') + ' ⇒ показываем ' + FI + ' ∈ ' + wH + ', дальше так же');
      if (hasX(f) && full) { const s1 = eqF(t => F(-t)), s2 = eqF(t => F(Math.PI - t)); if (s1) L1.push(rh + '(−' + FI + ') = ' + RI + ' ⇒ симметрия относительно O' + xh); if (s2) L1.push(rh + '(π − ' + FI + ') = ' + RI + ' ⇒ симметрия относительно O' + yh); }
      const steps = [], fm = { cap: 'Формулы', h: [xh + ' = ' + rh + ' cos ' + FI + ', ' + yh + ' = ' + rh + ' sin ' + FI, rh + '<sup>2</sup> = ' + xh + '<sup>2</sup> + ' + yh + '<sup>2</sup>', FI + ' — угол от оси O' + xh + ' против часовой стрелки, ' + rh + ' — расстояние до O'] };
      // ---- оценка r ----
      const oo = shape.kind === 'val' && isVal(shape.e || ONE, 1) || shape.kind === 'gen' ? one(f) : null; let rng = null; const L2 = [];
      if (oo) { const b = absC(oo.B), a = nice(S(ADD([oo.A, MUL([MONE, b])]))), z = nice(S(ADD([oo.A, b]))); rng = [a, z]; L2.push('−1' + LE + PH(oo.T) + LE + '1 ⇒ ' + R(a) + LE + rh + LE + R(z)); }
      // ---- где r ≥ 0 ----
      const rat = v => N(BigInt(Math.round(v * 1e6)), 1000000n), L3 = []; let pos = null, neg = null, sH = '', allPos = false, allNeg = false;
      const na = g => { g = S(g); if (g.t === 'mul') return S(MUL(g.a.map(na))); if (g.t === 'pow' && !hasX(g.e)) return S(POW(na(g.b), g.e)); return g.t === 'fn' && g.f === 'abs' ? S(g.u) : g; }; const zs = uniqPts(tZeros(na(f), lo.v, hi.v).filter(p => okv(p.v))), dz1 = uniqPts(dz.filter(p => p.v > lo.v - 1e-9 && p.v < hi.v + 1e-9));
      const brk = uniqPts([lo, hi].concat(zs, dz1)), prt = []; for (let i = 0; i + 1 < brk.length; i++) { const m = (brk[i].v + brk[i + 1].v) / 2, v = F(m); if (isFinite(v)) prt.push({ a: brk[i], b: brk[i + 1], s: Math.sign(v) }); } if (!prt.length) throw new Error('r не определён на этом промежутке');
      const hasNeg = prt.some(p => p.s < 0), hasPos = prt.some(p => p.s > 0);
      if (!hasNeg) { allPos = true; sH = 'при всех ' + FI + (!per && hasX(f) ? ' из этого промежутка' : conds.length ? ' из области определения' : ''); L3.push(rh + GE + '0 ' + sH + (dSec ? ', на концах секторов ' + rh + (nv(shape.e) > 0 ? ' = 0' : ' → ∞') : zs.length && zs.length < 6 ? ', ' + rh + ' = 0 при ' + FI + ' = ' + zs.map(pB).join('; ') : '')); if (dSec) sH = dSec.secs.slice(0, 6).map(dSec.br).join(' ∪ '); }
      else if ((shape.kind === 'val' || shape.kind === 'inv' || shape.kind === 'gen') && shape.one && !(shape.kind === 'inv' && nv(shape.c) < 0)) { const cs = nv(shape.c) < 0, st = shape.kind === 'inv', hd = rh + (st ? GT : GE) + '0 ⇔ ' + PH(cs ? S(MUL([MONE, shape.E])) : shape.E) + (st ? GT : GE) + '0'; const p = ineq(shape.one, st, cs, hd); L3.push(...p.rows); if (p.secs) { pos = p; sH = p.secs.slice(0, 8).map(p.br).join(' ∪ '); neg = ineq(shape.one, st, !cs, ''); } else if (p.none) { allNeg = true; sH = 'таких ' + FI + ' нет'; } }
      else { const e = zs.length || trg ? eqT(f, lo.v, hi.v, '') : { lines: [] }; if (e.lines.length) L3.push(rh + ' = 0: ' + TF(e.lines[0]), ...e.lines.slice(1).map(TF)); const join = s => { const o = []; prt.filter(p => p.s === s).forEach(p => { const l = o[o.length - 1]; if (l && same(l.b, p.a) && okv(p.a.v)) l.b = p.b; else o.push({ a: p.a, b: p.b }); }); if (full && o.length > 1 && same(o[0].a, lo) && same(o[o.length - 1].b, hi) && okv(lo.v)) { const z = o.pop(); o[0] = { a: pt(ADD([z.a.node || rat(z.a.v), MUL([MONE, hi.node])])), b: o[0].b }; } return o; }, P1 = join(1), N1 = join(-1), bb = q => (okv(q.a.v) ? '[' : '(') + pB(q.a) + '; ' + pB(q.b) + (okv(q.b.v) ? ']' : ')'); pos = { secs: P1, br: bb, gen: true }; neg = { secs: N1, br: bb, gen: true }; sH = P1.length ? P1.slice(0, 8).map(bb).join(' ∪ ') : 'таких ' + FI + ' нет'; if (!P1.length) allNeg = true; if (P1.length) L3.push('проверяем знак в каждом промежутке', rh + GE + '0 при ' + FI + ' ∈ ' + sH); else L3.push(rh + LE + '0 всюду'); }
      const red = hasNeg && full && half > 0, useNeg = hasNeg && !red && !skip; if (allNeg && skip) throw new Error('r ≥ 0 нигде не выполнено');
      if (hasNeg) { if (red) L3.push('при остальных ' + FI + ' ' + rh + LT + '0', rh + '(' + FI + ' + ' + (half > 1 ? half : '') + 'π) = −' + RI + ' ⇒ там получаются те же точки, второй раз не рисуем'); else if (skip) L3.push('берём только ' + rh + GE + '0'); else L3.push('при остальных ' + FI + ' ' + rh + LT + '0: откладываем |' + rh + '| в противоположную сторону'); }
      // ---- таблица ----
      const dr = S(diff(f)), cr = hasX(f) ? uniqPts(tZeros(dr, lo.v, hi.v).filter(p => okv(p.v))) : [], inW = p => p.v > lo.v - 1e-9 && p.v < hi.v + 1e-9, sgOk = p => okv(p.v) && (useNeg || F(p.v) > -1e-9);
      let T = []; const secT = s => { const m = pt(MUL([HALF, ADD([s.a.node || rat(s.a.v), s.b.node || rat(s.b.v)])])); return [s.a, m, s.b]; };
      const src = pos && pos.secs && !pos.gen ? pos.secs.concat(useNeg && neg && neg.secs ? neg.secs : []) : dSec ? dSec.secs : null; let cut = 0;
      if (src) { let l = src.slice().sort((a, b) => a.a.v - b.a.v); if (l.length > 6) { cut = l.length; l = l.slice(0, 2); } T = l.flatMap(secT); } else T = [lo, hi].concat(zs, cr.length < 9 ? cr : [], dz1);
      T = uniqPts(T.filter(p => okv(p.v)).map(p => ({ node: p.node, v: p.v })));
      const rngT = src ? [Math.min(...src.map(s => s.a.v)), Math.max(...src.map(s => s.b.v))] : [lo.v, hi.v], addK = (d, mx) => { const a = []; for (let k = Math.ceil(rngT[0] / (Math.PI / d) - 1e-9); k * Math.PI / d <= rngT[1] + 1e-9; k++) { const p = pt(MUL([N(BigInt(k), BigInt(d)), CPI])); if (sgOk(p) && !T.some(q => Math.abs(q.v - p.v) < 0.02)) a.push(p); } if (a.length && T.length + a.length <= mx) T = uniqPts(T.concat(a)); };
      if (!cut) { addK(2, 14); if (T.length < 5) addK(4, 12); if (T.length < 5) addK(6, 12); }
      if (!src && T.length < 12) { const q = T.slice(); for (let i = 0; i + 1 < q.length; i++) if (nz(F(q[i].v)) && nz(F(q[i + 1].v))) { const m = pt(MUL([HALF, ADD([q[i].node || rat(q[i].v), q[i + 1].node || rat(q[i + 1].v)])])); if (sgOk(m) && T.length < 16) T.push(m); } T = uniqPts(T); }
      const val = p => { const q = !isFinite(F(p.v)) ? { v: 0 } : p.node ? valAt(f, p) : { v: F(p.v), node: null }; if (nz(q.v)) return { v: 0, h: '0' }; const h = q.node && simpleNode(q.node) ? R(q.node) : '', s = h.replace(/<[^>]+>/g, ''); return { v: q.v, h: h && s.length < 5 && (!has(q.node, z => z.t === 'const') || size(q.node) < 6) ? h : '', d: fmtN(q.v, 2) }; };
      const tab = T.map(p => { const q = val(p), x = q.v * Math.cos(p.v), y = q.v * Math.sin(p.v); return { p, v: q.v, rh: q.h || q.d, dec: q.h && q.h !== q.d ? q.d : '', x: nz(x) ? 0 : x, y: nz(y) ? 0 : y }; }), pts = [];
      tab.forEach(q => { const o = pts.find(z => Math.hypot(z.x - q.x, z.y - q.y) < 1e-6 * Math.max(1, Math.abs(q.x))); if (o) q.n = o.n; else { q.n = pts.length + 1; pts.push({ x: q.x, y: q.y, n: q.n }); } });
      const tabH = '<table class="ptab"><tr><th>№</th><th>' + FI + '</th><th>' + rh + '</th><th>(' + xh + '; ' + yh + ')</th></tr>' + tab.map(q => '<tr><td>' + q.n + '</td><td>' + (h => /arc/.test(h) ? '≈' + fmtN(q.p.v, 2) : h)(pB(q.p)) + '</td><td>' + q.rh + (q.dec ? '<span class="hint"> ≈' + q.dec + '</span>' : '') + '</td><td><span>(' + fmtN(q.x, 2) + ';</span> <span>' + fmtN(q.y, 2) + ')</span></td></tr>').join('') + '</table>';
      const pure = src && (dSec ? nv(shape.e) > 0 : shape.one && isZ(shape.one.A) && shape.kind === 'val'), L4 = ['%T%']; if (pure) L4.unshift('в каждом секторе берём начало, середину и конец' + (T.length > 3 * Math.min(src.length, cut ? 2 : 9) ? ', ещё удобные углы между ними' : '')); else if (cr.length && cr.length < 9) L4.unshift('берём удобные углы и точки, где ' + rh + '′ = 0: ' + FI + ' = ' + cr.map(pB).join('; ')); if (cut) L4.push('секторов всего ' + cut + ', остальные такие же, только повёрнуты');
      // ---- асимптоты ----
      const AS = [], L6 = [], infA = []; const infM = new Map(), inf1 = (v, s) => { const kk = v + '|' + s; if (!infM.has(kk)) infM.set(kk, inf0(v, s)); return infM.get(kk); }, inf0 = (v, s) => { const r0 = recogT(v); if (r0) try { const l = sideLimit(f, mkPt(r0), s); if (l && l.inf) return true; if (l && (l.val || l.valN !== undefined)) return false; } catch (e) {} const a = Math.abs(F(v + s * 1e-4)), b = Math.abs(F(v + s * 1e-7)); return a > 50 && b > 5 * a || b > 1e5; };
      uniqPts(dz1.concat([lo, hi])).forEach(p => [1, -1].forEach(s => { if (okv(p.v) && !nz(p.v - lo.v) && !nz(p.v - hi.v)) return; const v = p.v + s * 1e-4; if (v < lo.v || v > hi.v || !isFinite(F(v)) || !inf1(p.v, s)) return; if (!useNeg && F(v) < 0) return; infA.push({ p, s });
        const g0 = S(MUL([f, FN('sin', ADD([X, MUL([MONE, p.node || rat(p.v)])]))])); let l = null; try { l = sideLimit(g0, p, s); } catch (e) {} let d = l && l.val ? { h: R(nice(l.val)), v: nv(l.val) } : null; if (!d) { const q = evalNode(g0, p.v + s * 1e-6), q2 = evalNode(g0, p.v + s * 1e-5); if (isFinite(q) && Math.abs(q - q2) < 1e-3 && Math.abs(q) < 1e3) { const r = recogT(+q.toFixed(4)); d = { h: r ? R(r) : fmtN(q, 2), v: q }; } } const to = FI + ' → ' + pB(p) + (s > 0 ? ' + 0' : ' − 0') + ': ' + rh + ' → ' + (F(v) > 0 ? '+∞' : '−∞'); if (!d) { L6.push(to + ', прямой асимптоты нет'); return; }
        const c = Math.cos(p.v), sn = Math.sin(p.v); let h, a; const sg = (z, hh) => z < 0 ? '−' + hh.replace(/^−/, '') : hh.replace(/^−/, ''); if (nz(sn)) { a = { k: 0, b: d.v / c }; h = yh + ' = ' + (nz(d.v) ? '0' : sg(d.v / c, d.h)); } else if (nz(c)) { a = { x: -d.v / sn }; h = xh + ' = ' + (nz(d.v) ? '0' : sg(-d.v / sn, d.h)); } else { const kn = tn(FN('tan', p.node || rat(p.v))), k = sn / c, b = d.v / c; a = { k, b }; h = yh + ' = ' + (isVal(kn, 1) ? '' : isVal(kn, -1) ? '−' : R(kn)) + xh + (nz(b) ? '' : (b < 0 ? ' − ' : ' + ') + (r => r ? R(r) : fmtN(Math.abs(b), 2))(recogT(Math.abs(b)) || sqN(Math.abs(b)))); }
        a.h = h; L6.push({ p, s, d: d.h, to, row: 'расстояние до луча: ' + rh + ' sin' + (nz(p.v) ? ' ' + FI : '(' + FI + (p.v < 0 ? ' + ' : ' − ') + pB({ node: p.node && S(absC(p.node)), v: Math.abs(p.v) }) + ')') + ' → ' + d.h + ' ⇒ асимптота ' + h }); if (!AS.some(q => q.h === h)) AS.push(a); }));
      { const o = []; for (let i = 0; i < L6.length; i++) { const q = L6[i], z = L6[i + 1]; if (typeof q === 'string') { o.push(q); continue; } if (z && z.p === q.p && z.row === q.row) { o.push(FI + ' → ' + pB(q.p) + ': |' + rh + '| → +∞', q.row); i++; } else o.push(q.to, q.row); } L6.length = 0; L6.push(...o); }
      // ---- как идёт точка ----
      const L5 = ['%R%'], K = uniqPts([lo, hi].concat(zs, cr, dz1).map(p => ({ node: p.node, v: p.v }))), end = (p, s) => { if (okv(p.v)) { const q = val(p); return q.h || q.d; } const v = F(p.v + s * 1e-4); if (inf1(p.v, s)) return v > 0 ? '+∞' : '−∞'; return fmtN(F(p.v + s * 1e-9), 2); };
      if (hasX(f)) { const w = []; for (let i = 0; i + 1 < K.length; i++) { const a = K[i], b = K[i + 1], m = (a.v + b.v) / 2; if (!isFinite(F(m)) || (!useNeg && !red && F(m) < 0)) continue; w.push({ a, b, up: F(m + 1e-4) > F(m), n: F(m) < 0 }); }  if (red) for (let i = w.length - 1; i >= 0; i--) if (w[i].n) w.splice(i, 1); if (!pure && w.length && w.length < 9) w.forEach(q => L5.push(FI + ' от ' + pB(q.a) + ' до ' + pB(q.b) + ': ' + rh + (q.up ? ' растёт' : ' убывает') + ' от ' + end(q.a, 1) + ' до ' + end(q.b, -1) + (q.n && !red ? ', ' + rh + LT + '0' : ''))); else if (src) { const s = src.slice().sort((a, b) => a.a.v - b.a.v)[0], [a, m, b] = secT(s), va = val(m); if (okv(a.v) && okv(b.v) && nz(val(a).v)) L5.push(...[(src.length > 1 ? 'в одном секторе: ' : '') + FI + ' от ' + pB(a) + ' до ' + pB(m), rh + ' растёт от 0 до ' + (va.h || va.d), 'дальше до ' + pB(b) + ' убывает до 0'].concat(src.length > 1 ? ['получается лепесток, остальные такие же'] : []).concat(useNeg ? ['в секторах, где ' + rh + LT + '0, так же меняется |' + rh + '|'] : [])); } }
      // ---- название и x, y ----
      const D = polName(); const rays = src && (hasNeg || dSec) ? uniqPts(src.flatMap(s => [s.a, s.b])).map(p => p.v) : [];
      const draw = ['%G%']; if (rays.length) draw.push('пунктир — лучи на границах секторов'); if (AS.length && D.kind !== 'line') draw.push('пунктир — асимптоты: ' + AS.map(a => a.h).join(', ')); if (useNeg && hasPos) draw.push('бледным показано, где ' + rh + LT + '0'); draw.push('ставим точки 1–' + pts.length + ' и соединяем по порядку роста ' + FI); if (!per && !user) draw.push('дальше витки продолжаются'); if (D.name) draw.push('⇒ ' + D.name);
      if (hasNeg && !red && !skip) fm.h.push('если ' + rh + LT + '0, откладываем |' + rh + '| в противоположную сторону');
      const tbl = [{ cap: 'Какие φ берём', h: L1 }]; if (L2.length) tbl.push({ cap: 'Оценка r', h: L2 }); tbl.push({ cap: 'Где r ≥ 0', h: L3 }, { cap: 'Таблица', h: L4 }); if (hasX(f)) tbl.push({ cap: 'Как меняется r', h: L5 }); if (L6.length && D.kind !== 'line') tbl.push({ cap: 'Где r уходит в бесконечность', h: L6 }); tbl.push({ cap: 'Рисуем', h: draw });
      const easy = ['circle', 'line', 'conic'].includes(D.kind); const st1 = easy ? [fm, { cap: 'Переходим к x и y', h: D.rows }, { cap: 'Рисуем', h: ['%G%', '⇒ ' + D.name] }] : [fm].concat(tbl);
      const capF = l => l.map(s => ({ cap: s.cap.replace(/φ/g, FI).replace(/\bx и y/, xh + ' и ' + yh).replace(/ r( |$)/g, ' ' + rh + '$1'), h: s.h.map(h => h.replace(/<wbr>/g, '')) }));
      const segs = prt.filter(p => p.s > 0 || useNeg || (red && !hasPos)).map(p => ({ a: p.a.v, b: p.b.v, neg: p.s < 0, za: !infA.some(q => same(q.p, p.a)) && okv(p.a.v) && nz(val(p.a).v), zb: !infA.some(q => same(q.p, p.b)) && okv(p.b.v) && nz(val(p.b).v), ia: infA.some(q => same(q.p, p.a) && q.s > 0), ib: infA.some(q => same(q.p, p.b) && q.s < 0) }));
      return { F, f, lo: lo.v, hi: hi.v, segs, pts, rays, AS: D.kind === 'line' ? [] : AS, unbounded: infA.length > 0, per, zs: zs.map(p => p.v), tab: tab.map(q => ({ v: q.p.v, r: q.v, n: q.n })), tabH, name: D.short || D.name, eq: D.eq || '', kind: D.kind, sect: sH, choice: hasNeg && !red && hasPos, skip, steps: capF(st1), byPts: capF([fm].concat(tbl)), dec: D.rows ? capF([fm, { cap: 'Переходим к x и y', h: D.rows }]) : null, where: capF([{ cap: 'Какие φ берём', h: L1 }].concat(L2.length ? [{ cap: 'Оценка r', h: L2 }] : [], [{ cap: 'Где r ≥ 0', h: L3 }])), easy };

      function polName() {
        const x2 = xh + '<sup>2</sup>', y2 = yh + '<sup>2</sup>', r2 = rh + '<sup>2</sup>', mu = (c, h) => { c = nice(S(c)); return isVal(c, 1) ? h : isVal(c, -1) ? '−' + h : R(c) + h; }, sum = l => { let o = ''; l.forEach(([c, h]) => { c = nice(S(c)); if (isZ(c)) return; const n = nv(c) < 0, a = nice(S(absC(c))), t = h ? (isVal(a, 1) ? h : R(a) + h) : R(a); o += o ? (n ? ' − ' : ' + ') + t : (n ? '−' : '') + t; }); return o || '0'; };
        const sq = (v, c) => { c = nice(S(c)); return isZ(c) ? v + '<sup>2</sup>' : '(' + v + (nv(c) > 0 ? ' − ' : ' + ') + R(nice(absC(c))) + ')<sup>2</sup>'; }, rc = rh + ' cos ' + FI, rs = rh + ' sin ' + FI, sub = 'подставляем ' + r2 + ' = ' + x2 + ' + ' + y2 + ', ';
        if (!hasX(f)) { const c = nice(absC(f)); return isZ(c) ? { name: 'точка O' } : { kind: 'circle', name: 'окружность: центр (0; 0), радиус ' + R(c), eq: x2 + ' + ' + y2 + ' = ' + R(nice(MUL([c, c]))), rows: [rh + ' = ' + R(f) + ' ⇒ ' + r2 + ' = ' + R(nice(MUL([c, c]))), x2 + ' + ' + y2 + ' = ' + R(nice(MUL([c, c]))), 'окружность: центр (0; 0), радиус ' + R(c)] }; }
        const lin = g => { const o = { a: [], b: [], c: [] }, ge = S(expandAll(S(g))); for (const t of ge.t === 'add' ? ge.a : [ge]) { const fs = factorsOf(t), k = MUL(fs.filter(z => !hasX(z)).concat([ONE])), w = fs.filter(hasX); if (!w.length) o.c.push(k); else if (w.length === 1 && w[0].t === 'fn' && w[0].u.t === 'var' && w[0].f === 'cos') o.a.push(k); else if (w.length === 1 && w[0].t === 'fn' && w[0].u.t === 'var' && w[0].f === 'sin') o.b.push(k); else if (w.length === 1 && w[0].t === 'fn' && ['sin', 'cos'].includes(w[0].f)) { const l = linear(S(expandAll(w[0].u))); if (!l || !isVal(S(l.a), 1)) return null; const cb = tn(FN('cos', l.b)), sb = tn(FN('sin', l.b)), sn = w[0].f === 'sin'; o.sh = true; o.a.push(MUL([k, sn ? sb : cb])); o.b.push(MUL([k, sn ? cb : MUL([MONE, sb])])); } else return null; } const s = l => nice(S(ADD(l.concat([ZERO])))); return { a: s(o.a), b: s(o.b), c: s(o.c), sh: o.sh }; };
        const L = lin(f), fs = factorsOf(f), C = S(MUL(fs.filter(z => !hasX(z)).concat([ONE]))), v = fs.filter(hasX), whole = full || (user && Tv > 2 * Math.PI - 1e-6), part = whole ? '' : ' (часть)';
        if (L && isZ(L.c)) { const h2 = c => nice(S(MUL([HALF, c]))), ca = h2(L.a), cb = h2(L.b), q = nice(S(ADD([MUL([ca, ca]), MUL([cb, cb])]))), rd = nice(S(POW(q, HALF))), rt = sum([[L.a, rc], [L.b, rs]]), xy = sum([[L.a, xh], [L.b, yh]]), eq = sq(xh, ca) + ' + ' + sq(yh, cb) + ' = ' + R(q), z0 = zs.length ? pB(zs[0]) : ''; const nm = 'окружность: центр (' + R(ca) + '; ' + R(cb) + '), радиус ' + R(rd); return { kind: 'circle', name: nm + part, eq, rows: (L.sh ? ['раскрываем по формуле ' + (one(f) && one(f).fn === 'sin' ? 'sin(α + β)' : 'cos(α + β)')] : []).concat([rh + ' = ' + sum([[L.a, 'cos ' + FI], [L.b, 'sin ' + FI]]) + ' | · ' + rh, r2 + ' = ' + rt, sub + (isZ(L.a) ? '' : rc + ' = ' + xh) + (!isZ(L.a) && !isZ(L.b) ? ', ' : '') + (isZ(L.b) ? '' : rs + ' = ' + yh), x2 + ' + ' + y2 + ' = ' + xy, 'выделяем полный квадрат: ' + eq, nm]).concat(z0 ? [hint('умножать на r можно: точка r = 0 есть на кривой при φ = ' + z0)] : []) }; }
        if (v.length === 1 && v[0].t === 'pow' && isVal(S(v[0].e), -1)) { const Q = lin(v[0].b); if (Q) { const cv = C, den = sum([[Q.c, ''], [Q.a, 'cos ' + FI], [Q.b, 'sin ' + FI]]);
          if (isZ(Q.c)) { const eqs = isZ(Q.a) ? yh + ' = ' + R(nice(MUL([cv, POW(Q.b, MONE)]))) : isZ(Q.b) ? xh + ' = ' + R(nice(MUL([cv, POW(Q.a, MONE)]))) : sum([[Q.a, xh], [Q.b, yh]]) + ' = ' + R(cv); return { kind: 'line', name: 'прямая ' + eqs + part, short: 'прямая' + part, eq: eqs, rows: ['умножаем на знаменатель (он не 0):', sum([[Q.a, rc], [Q.b, rs]]) + ' = ' + R(cv), 'подставляем ' + (isZ(Q.a) ? '' : rc + ' = ' + xh) + (!isZ(Q.a) && !isZ(Q.b) ? ', ' : '') + (isZ(Q.b) ? '' : rs + ' = ' + yh), sum([[Q.a, xh], [Q.b, yh]]) + ' = ' + R(cv)].concat(eqs !== sum([[Q.a, xh], [Q.b, yh]]) + ' = ' + R(cv) ? [eqs] : [], ['это прямая']) }; }
          if (isZ(Q.a) !== isZ(Q.b)) { const inX = isZ(Q.b), a = inX ? Q.a : Q.b, u = inX ? xh : yh, w = inX ? yh : xh, d = Q.c, tr = inX ? rc : rs, E = nice(S(MUL([absC(a), POW(absC(d), MONE)]))), ev1 = nv(E), d2 = MUL([d, d]), a2 = MUL([a, a]), c2 = MUL([cv, cv]); const r0 = ['умножаем на знаменатель: ' + sum([[d, rh], [a, tr]]) + ' = ' + R(cv), 'подставляем ' + tr + ' = ' + u + ': ' + sum([[d, rh]]) + ' = ' + sum([[cv, ''], [MUL([MONE, a]), u]]), 'возводим в квадрат, ' + r2 + ' = ' + x2 + ' + ' + y2 + ':', (isVal(nice(S(d2)), 1) ? x2 + ' + ' + y2 : R(nice(S(d2))) + '(' + x2 + ' + ' + y2 + ')') + ' = (' + sum([[cv, ''], [MUL([MONE, a]), u]]) + ')<sup>2</sup>'], warn = hasNeg ? [skip ? 'при ' + rh + GE + '0 получается одна ветвь' : 'вторая ветвь получается при ' + rh + LT + '0'] : [];
            if (Math.abs(ev1 - 1) < 1e-12) { const eq = w + '<sup>2</sup> = ' + sum([[nice(S(MUL([c2, POW(d2, MONE)]))), ''], [nice(S(MUL([N(-2), a, cv, POW(d2, MONE)]))), u]]); return { kind: 'conic', name: 'парабола ' + eq + part, short: 'парабола' + part, eq, rows: r0.concat([u + '<sup>2</sup> сокращается ⇒ ' + eq, 'это парабола'], warn) }; }
            const dl = S(ADD([d2, MUL([MONE, a2])])), u0 = nice(S(MUL([MONE, a, cv, POW(dl, MONE)]))), A2 = nice(S(MUL([c2, d2, POW(dl, N(-2))]))), B2 = nice(S(MUL([c2, POW(absC(dl), MONE)]))), el = nv(dl) > 0, eq = frac(sq(u, u0), R(A2)) + (el ? ' + ' : ' − ') + frac(w + '<sup>2</sup>', R(B2)) + ' = 1', nm = (el ? 'эллипс' : 'гипербола'); return { kind: 'conic', name: nm + ' ' + eq + part, short: nm + part, eq, rows: r0.concat(['собираем и выделяем полный квадрат:', eq, 'это ' + nm], warn) }; } } }
        const o = one(f), oneF = v.length === 1 ? v[0] : null;
        if (oneF && oneF.t === 'pow' && isNum(S(oneF.e)) && nval(S(oneF.e)) === 0.5) { const q = one(oneF.b); if (q && isZ(q.A) && isZ(q.b) && isVal(S(q.m), 2)) { const k = nice(S(MUL([C, C, q.B]))), cs = q.fn === 'cos', eq = '(' + x2 + ' + ' + y2 + ')<sup>2</sup> = ' + (cs ? (isVal(k, 1) ? x2 + ' − ' + y2 : isVal(k, -1) ? y2 + ' − ' + x2 : R(k) + '(' + x2 + ' − ' + y2 + ')') : mu(MUL([N(2), k]), xh + yh)); return { kind: 'lem', name: 'лемниската Бернулли', eq, rows: [r2 + ' = ' + mu(k, q.fn + ' 2' + FI) + ' | · ' + r2, cs ? 'cos 2' + FI + ' = cos²' + FI + ' − sin²' + FI : 'sin 2' + FI + ' = 2 sin ' + FI + ' cos ' + FI, rh + '<sup>4</sup> = ' + (cs ? mu(k, (isVal(k, 1) ? '' : '(') + '(' + rc + ')² − (' + rs + ')²' + (isVal(k, 1) ? '' : ')')) : mu(MUL([N(2), k]), '·' + rc + ' · ' + rs).replace(/^·/, '')), eq] }; } }
        if (o && isZ(o.A)) { const mm = S(o.m), n = isInt(mm) ? Number(mm.p) : 0; if (n > 1) { const cN = n % 2 ? n : skip ? n : 2 * n, w = cN % 100 > 10 && cN % 100 < 20 ? 'лепестков' : cN % 10 === 1 ? 'лепесток' : cN % 10 > 1 && cN % 10 < 5 ? 'лепестка' : 'лепестков'; return { kind: 'rose', name: 'роза, ' + cN + ' ' + w + ' длины ' + R(nice(absC(o.B))) }; } return { kind: 'rose', name: '' }; }
        if (o && isVal(S(o.m), 1) && isZ(o.b)) { const a = nv(o.A), b = nv(o.B), A = nice(o.A), B = nice(o.B), cs = o.fn === 'cos'; const nm = Math.abs(Math.abs(a) - Math.abs(b)) < 1e-12 ? 'кардиоида' : Math.abs(a) < Math.abs(b) ? 'улитка Паскаля' + (skip ? '' : ' с петлёй') : 'улитка Паскаля', rt = '√(' + x2 + ' + ' + y2 + ')'; if (a > 0) return { kind: 'snail', name: nm, eq: x2 + ' + ' + y2 + ' = ' + sum([[A, rt], [B, cs ? xh : yh]]), rows: [rh + ' = ' + sum([[A, ''], [B, o.fn + ' ' + FI]]) + ' | · ' + rh, r2 + ' = ' + sum([[A, rh], [B, cs ? rc : rs]]), x2 + ' + ' + y2 + ' = ' + sum([[A, rt], [B, cs ? xh : yh]]), 'строить удобнее по точкам'].concat(Math.abs(a) < Math.abs(b) ? [hint('здесь r ≥ 0, петлю от r < 0 это уравнение не даёт')] : []) }; return { kind: 'snail', name: nm }; }
        const pc = polyCoeffs(f); if (pc && deg(pc) === 1) return { kind: 'sp', name: 'спираль Архимеда' }; if (v.length === 1 && v[0].t === 'pow' && v[0].b.t === 'var' && isVal(S(v[0].e), -1)) return { kind: 'sp', name: 'гиперболическая спираль' }; if (v.length === 1 && isExpF(v[0])) return { kind: 'sp', name: 'логарифмическая спираль' }; return { kind: '', name: '' };
      }
    }

    /* ---------- эскиз y = f(x): два простых графика → общий ---------- */
    function sketch(f0) {
      const f1 = S(f0); if (!hasX(f1)) throw new Error('Нужна функция от x'); let f = S(normRoots(f1));
      const xh = '<i>x</i>', yh = '<i>y</i>', y1 = '<b class="g1"><i>y</i><sub>1</sub></b>', y2 = '<b class="g2"><i>y</i><sub>2</sub></b>', uh = '<b class="g1"><i>u</i></b>', INF = { t: 'inf' };
      const z0 = v => Math.abs(v) < 1e-9, sg = v => z0(v) ? 0 : Math.sign(v), F = x => evalNode(f, x), Rf = n => { const q = S(n); try { const c = polyCoeffs(q); if (c) return R(polyNode(c)); } catch (e) {} return R(q); };
      let inv; try { inv = investigate(f0); } catch (e) { throw new Error('Эскиз построить не удалось'); } const D = inv.D && inv.D.P ? inv.D : domain(f);
      if (!D.segs.some(s => s.ok)) throw new Error('Функция нигде не определена');
      const isC = n => !hasX(S(n)), num = v => fmtN(v, 2), terms = g => { g = S(g); return g.t === 'add' ? g.a : [g]; };
      // ---- разбиение ----
      const splitA = g => { const ts = terms(g), c = ts.filter(isC), v = ts.filter(t => !isC(t)); return { C: nice(S(ADD(c.concat([ZERO])))), v }; };
      const splitM = g => { const fs = factorsOf(S(g)), c = fs.filter(isC), v = fs.filter(t => !isC(t)); return { A: nice(S(MUL(c.concat([ONE])))), v }; };
      const isExp = t => isExpF(t) || (t.t === 'pow' && isC(t.b) && hasX(t.e)), inner = t => t.t === 'fn' ? S(t.u) : t.t === 'pow' ? (isC(t.b) ? S(t.e) : S(t.b)) : null, wrap = (t, u) => t.t === 'fn' ? S(FN(t.f, u)) : isC(t.b) ? S(POW(t.b, u)) : S(POW(u, t.e));
      const gcdP = (a, b) => { while (!(b.length === 1 && isVal(b[0], 0))) { if (deg(b) === 0) return [ONE]; const r = polyDiv(a, b).r; a = b; b = r; } const l = a[a.length - 1]; return a.map(c => ndiv(c, l)); };
      const ratOf = g => { let t; try { t = together(g); } catch (e) { return null; } const n = polyCoeffs(S(MUL(t.nf.concat([ONE])))), d = polyCoeffs(S(MUL(t.df.concat([ONE])))); if (!n || !d || isVal(d[deg(d)], 0)) return null; let p = n, q = d; if (deg(d) > 0) { const c = gcdP(n, d); if (deg(c) > 0) { p = polyDiv(n, c).q; q = polyDiv(d, c).q; } } const l = q[deg(q)]; if (deg(q) === 0) { p = p.map(c => ndiv(c, l)); q = [ONE]; } return { n: p, d: q, n0: n, d0: d, cut: deg(d) > deg(q) && deg(d) > 0 && deg(n) > deg(p) }; };
      const W = [];                                          // выкладка разбиения
      const eqR = h => { if (h && W[W.length - 1] !== h) W.push(h); };
      function chain(A, core, k, b, C, name) {               // A·Φ(kx + b) + C
        const base = wrap(core, X), kx = S(MUL([k, X])), mid = wrap(core, S(ADD([kx, b]))), hasIn = !(isVal(S(k), 1) && isZ(b)), hasOut = !(isVal(S(A), 1) && isZ(C)); if (!hasIn && !hasOut) return { kind: 'base' };
        const mv = [], sh = nice(S(MUL([b, POW(k, MONE)]))); if (hasIn) { if (!isVal(S(k), 1)) mv.push(nv(k) < 0 ? (isVal(S(k), -1) ? 'отражаем относительно O' + yh : 'отражаем относительно O' + yh + ' и ' + (Math.abs(nv(k)) > 1 ? 'сжимаем к ней в ' + R(nice(absC(k))) + ' раза' : 'растягиваем от неё в ' + R(nice(S(POW(absC(k), MONE)))) + ' раза')) : nv(k) > 1 ? 'сжимаем к оси O' + yh + ' в ' + times(k) : 'растягиваем от оси O' + yh + ' в ' + times(S(POW(k, MONE)))); if (!isZ(b)) mv.push('сдвигаем ' + (nv(sh) > 0 ? 'влево' : 'вправо') + ' на ' + R(nice(absC(sh)))); }
        const out = [], a = absC(A); if (nv(A) < 0) out.push('отражаем относительно O' + xh); if (!isVal(S(a), 1)) out.push(nv(a) > 1 ? 'растягиваем вдоль O' + yh + ' в ' + times(a) : 'сжимаем вдоль O' + yh + ' в ' + times(S(POW(a, MONE)))); const upd = !isZ(C) ? 'сдвигаем ' + (nv(C) > 0 ? 'вверх' : 'вниз') + ' на ' + R(nice(absC(C))) : '';
        if (hasIn && hasOut) return { kind: 'chain', g: base, h: mid, m1: mv, m2: out.concat(upd ? [upd] : []) };
        if (hasIn) { if (mv.length === 2) { const g2 = wrap(core, kx); return { kind: 'chain', g: base, h: g2, m1: [mv[0]], m2: [mv[1]] }; } return { kind: 'chain', g: base, h: null, m1: [], m2: mv }; }
        if (out.length && upd) return { kind: 'chain', g: base, h: S(MUL([A, base])), m1: out, m2: [upd] }; return { kind: 'chain', g: base, h: null, m1: [], m2: out.concat(upd ? [upd] : []) };
      }
      function times(k) { const q = nice(S(k)); return isInt(q) ? R(q) + (q.p % 10n >= 2n && q.p % 10n <= 4n && !(q.p % 100n >= 12n && q.p % 100n <= 14n) ? ' раза' : ' раз') : R(q) + ' раза'; }
      function decomp(g) {
        const r = ratOf(g);
        if (r) {
          const { n, d } = r, gH = R(S(g)); if (r.cut) { const t = S(MUL([polyNode(n), POW(polyNode(d), MONE)])); W.push('сокращаем дробь: ' + yh + ' = ' + niceFrac(t).h); g = t; }
          if (deg(d) === 0) {                                  // многочлен
            if (deg(n) === 0) return { kind: 'line' }; if (deg(n) === 1) return { kind: 'line' };
            if (deg(n) === 2) { const a = n[2], m = ndiv(nneg(n[1]), nmul(N(2), a)), c = polyEval(n, m); if (!isZ(m)) { W.push('выделяем полный квадрат:', yh + ' = ' + R(S(ADD([MUL([a, POW(ADD([X, nneg(m)]), N(2))]), c])))); } return chain(a, S(POW(X, N(2))), ONE, nneg(m), c); }
            const nz1 = n.map((c, k) => [c, k]).filter(q => !isZ(q[0])); if (nz1.length === 1) return chain(n[deg(n)], S(POW(X, N(deg(n)))), ONE, ZERO, ZERO); if (nz1.length === 2 && nz1[0][1] === 0) return chain(n[deg(n)], S(POW(X, N(deg(n)))), ONE, ZERO, n[0]);
            const mf = splitM(g); if (g === f && mf.v.length > 1 && !r.cut) { const h = S(MUL(mf.v.slice(1))); return { kind: 'prod', g: S(MUL([mf.A, mf.v[0]])), h }; }
            const top = polyNode(n.map((c, k) => k === deg(n) ? c : ZERO)), rest = polyNode(n.slice(0, -1)); return { kind: 'sum', g: top, h: rest };
          }
          const dv = polyDiv(n, d), P = deg(n) >= deg(d) ? dv.q : [ZERO], rr = deg(n) >= deg(d) ? dv.r : n, dn = polyNode(d), rn = polyNode(rr), Pn = polyNode(P), hN = S(MUL([rn, POW(dn, MONE)]));
          if (deg(n) >= deg(d)) { const nd = polyNode(n); W.push('делим числитель на знаменатель:', Rf(nd) + ' = ' + (isVal(S(Pn), 1) ? '' : (S(Pn).t === 'add' ? par(R(Pn)) : R(Pn))) + (isVal(S(Pn), 1) ? R(dn) : (S(dn).t === 'add' ? par(R(dn)) : DOT + R(dn))) + (nv(rr[deg(rr)]) < 0 ? ' − ' : ' + ') + (deg(rr) > 0 ? par(R(polyNode(nv(rr[deg(rr)]) < 0 ? rr.map(nneg) : rr))) : R(absC(rr[0])))); W.push(yh + ' = ' + R(Pn) + plus(hN)); }
          if (key(S(ADD([Pn, hN]))) === key(S(g))) W.length = 0;
          if (deg(P) === 0 || deg(n) < deg(d)) {
            if (deg(rr) === 0) {
              if (deg(d) === 1) { const s = ndiv(d[0], d[1]), A = ndiv(rr[0], d[1]); if (!isVal(d[1], 1)) W.push(yh + ' = ' + (isZ(P[0]) ? '' : R(P[0]) + ' + ').replace(/ \+ $/, isZ(P[0]) ? '' : nv(A) < 0 ? ' − ' : ' + ') + (isZ(P[0]) ? R(S(MUL([A, POW(S(ADD([X, s])), MONE)]))) : R(S(MUL([absC(A), POW(S(ADD([X, s])), MONE)]))))); return chain(A, S(POW(X, MONE)), ONE, s, P[0]); }
              const pw = deg(d), pure = d.every((c, k) => k === pw || isZ(c)); if (pure) return chain(ndiv(rr[0], d[pw]), S(POW(X, N(-pw))), ONE, ZERO, P[0]);
              return { kind: 'comp', u: dn, A: rr[0], core: S(POW(X, MONE)), C: P[0] };
            }
            if (deg(n) < deg(d) && deg(d) === 2) { const rt = rationalRoots(d).filter((z, i, a) => a.findIndex(q => eqN(q, z)) === i); if (rt.length === 2) { const L = d[2], A = ndiv(polyEval(n, rt[0]), nmul(L, nadd(rt[0], nneg(rt[1])))), B = ndiv(polyEval(n, rt[1]), nmul(L, nadd(rt[1], nneg(rt[0])))); if ([A, B].every(z => isInt(z) && !isZ(z))) { const p = (c, a) => S(MUL([c, POW(S(ADD([X, nneg(a)])), MONE)])); W.push('раскладываем на простейшие дроби:', yh + ' = ' + R(p(A, rt[0])) + plus(p(B, rt[1]))); return { kind: 'sum', g: p(A, rt[0]), h: p(B, rt[1]) }; } } }
            return { kind: 'quot', g: polyNode(n), h: dn };
          }
          return { kind: 'sum', g: Pn, h: hN };
        }
        const a = splitA(g);
        if (a.v.length === 1) {
          const m = splitM(a.v[0]);
          if (m.v.length === 1) { const t = m.v[0]; if (t.t === 'var') return { kind: 'line' }; const u = inner(t); if (!u || (t.t === 'pow' && !isC(t.b) && hasX(t.e))) return { kind: 'none' }; const l = linear(S(expandAll(u))); if (l) return chain(m.A, t, l.a, l.b, a.C); return { kind: 'comp', u, A: m.A, core: wrap(t, X), C: a.C }; }
          if (!isZ(a.C)) return { kind: 'sum', g: S(ADD([a.v[0]])), h: a.C, cst: true };
          const den = m.v.filter(t => t.t === 'pow' && isNum(S(t.e)) && nval(S(t.e)) < 0), nm = m.v.filter(t => !den.includes(t)), osc = nm.find(t => t.t === 'fn' && ['sin', 'cos'].includes(t.f));
          if (osc) return { kind: 'prod', g: S(MUL([m.A].concat(m.v.filter(t => t !== osc)))), h: osc, osc: true };
          if (den.length && nm.length) return { kind: 'quot', g: S(MUL([m.A].concat(nm))), h: S(POW(MUL(den.concat([ONE])), MONE)) };
          const ex = m.v.find(isExp) || m.v.find(t => t.t === 'fn') || m.v[m.v.length - 1]; return { kind: 'prod', g: S(MUL([m.A].concat(m.v.filter(t => t !== ex)))), h: ex };
        }
        const pol = a.v.filter(t => polyCoeffs(t)), oth = a.v.filter(t => !pol.includes(t)); if (pol.length && oth.length) return { kind: 'sum', g: S(ADD(pol.concat([a.C]))), h: S(ADD(oth)) };
        if (oth.length === 2 && isZ(a.C)) return { kind: 'sum', g: oth[0], h: oth[1] }; return { kind: 'sum', g: S(oth[0]), h: S(ADD(oth.slice(1).concat([a.C]))) };
      }
      function plus(h) { const s = R(h); return /^−/.test(s) ? ' − ' + s.slice(1) : ' + ' + s; }
      const flat = []; let hol = [];
      const dc = decomp(f), K = dc.kind;
      // ---- кривые ----
      const mk = n => { const q = S(n); return { n: q, F: x => evalNode(q, x), D: domain(q), h: R(q) }; }; let G = null, Hh = null, PhF = null;
      if (['sum', 'prod', 'quot'].includes(K)) { G = mk(dc.g); Hh = mk(dc.h); } else if (K === 'chain') { G = mk(dc.g); Hh = dc.h ? mk(dc.h) : null; } else if (K === 'comp') { G = mk(dc.u); PhF = S(ADD([MUL([dc.A, dc.core]), dc.C])); Hh = mk(PhF); }
      // ---- период и колебания ----
      let T = 0; const trig = has(f, z => z.t === 'fn' && ['sin', 'cos', 'tan', 'cot'].includes(z.f) && hasX(z.u)); let kMax = 0; has(f, z => { if (z.t === 'fn' && ['sin', 'cos', 'tan', 'cot'].includes(z.f)) { const l = linear(S(expandAll(z.u))); if (l && !isZ(l.a)) kMax = Math.max(kMax, Math.abs(nv(l.a))); } return false; });
      const tst = [0.137, 0.71, 1.23, 1.97, 2.61, 3.37, 0.453, 4.4, 5.9]; if (trig && kMax) for (const m of [0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12]) { const t = 2 * Math.PI / kMax * m; let c = 0; if (tst.every(x => { const a = F(x), b = F(x + t); if (!isFinite(a) || !isFinite(b)) return isFinite(a) === isFinite(b); c++; return Math.abs(a - b) < 1e-8 * Math.max(1, Math.abs(a)); }) && c > 2) { T = t; break; } }
      const Tn = T ? recogT(T) : null, wide = T ? T * 1.12 : trig && kMax ? 2.3 * 2 * Math.PI / kMax : 0;
      // ---- окно ----
      const toL = v => !v ? null : v.k === 'num' ? { val: tn(v.c) } : v.k === 'inf' && v.s ? { inf: v.s } : v.k === 'dne' ? { dne: true } : null, tn = c => recogT(nv(c)) || nice(c);
      const LC = new Map(), limP = (n, p, s) => { const k = key(S(n)) + '|' + p.v + '|' + s; if (LC.has(k)) return LC.get(k); let l = null; const nd = p.node || recogT(p.v); if (nd) try { l = toL(val(S(subs(S(n), ADD([nd, MUL([N(s), POW(X, MONE)])]))), CN)); } catch (e) {} if (!l) try { l = sideLimit(S(n), p, s); } catch (e) {} if (l && l.dne) l = null; LC.set(k, l); return l; };
      const limI = (n, s) => { const k = key(S(n)) + '|i' + s; if (LC.has(k)) return LC.get(k); let l = null; try { l = toL(val(s > 0 ? S(n) : S(subs(S(n), MUL([MONE, X]))), CN)); } catch (e) {} if (!l) try { const a = atInf(S(n), s); l = a && a.lim; } catch (e) {} if (l && l.dne) l = null; LC.set(k, l); return l; };
      // асимптоты считаем сами: в «Исследовании» часть случаев приближённая
      const VAs = [], OBs = []; D.P.forEach((p, i) => { if (D.pin[i]) return; const q = p.node ? p : { node: recogT(p.v), v: p.v }, L = D.segs[i].ok ? limP(f, q, -1) : null, Rr = D.segs[i + 1].ok ? limP(f, q, 1) : null; if ((L && L.inf !== undefined) || (Rr && Rr.inf !== undefined)) VAs.push({ v: p.v, h: q.node && simpleNode(q.node) ? R(q.node) : num(p.v), l: L, r: Rr }); });
      [-1, 1].forEach(s => { const e = s < 0 ? D.segs[0] : D.segs[D.segs.length - 1]; if (!e.ok) return; const ln = v => v && v.val ? tn(v.val) : null; let k = ln(limI(S(MUL([f, POW(X, MONE)])), s)), b = null; if (k) b = ln(limI(S(ADD([f, MUL([MONE, k, X])])), s)); if (!k || !b) return; const kv = nv(k), bv = nv(b), t = [23.7, 61.3, 118.9].map(x => F(s * x) - (kv * s * x + bv)); if (t.every(v => Math.abs(v) < 1e-9 * 200)) if (t.every(v => Math.abs(v) < 1e-10) && [2.1, 3.7].every(x => { const v = F(s * (Math.abs(isFinite(e.a) ? e.a : 0) + Math.abs(isFinite(e.b) ? e.b : 0) + x)), w = s * (Math.abs(isFinite(e.a) ? e.a : 0) + Math.abs(isFinite(e.b) ? e.b : 0) + x); return Math.abs(v - kv * w - bv) < 1e-10; })) { flat.push(s); return; }
        const h = yh + ' = ' + (z0(kv) ? R(b) : (isVal(k, 1) ? '' : isVal(k, -1) ? '−' : R(k)) + xh + (z0(bv) ? '' : (bv < 0 ? ' − ' : ' + ') + R(nice(absC(b))))), o = OBs.find(q => q.h === h); if (o) o.sides.push(s); else OBs.push({ k: kv, b: bv, kn: k, bn: b, h, sides: [s] }); });
      const isJump = p => { const v = [1, -1].map(s => { const l = limP(f, p, s); return l && l.val ? evalNode(l.val, 0) : F(p.v + s * 1e-7 * Math.max(1, Math.abs(p.v))); }); return Math.abs(v[0] - v[1]) > 1e-5 * Math.max(1, Math.abs(v[0])); };
      hol = D.P.filter((p, i) => !D.pin[i] && D.segs[i].ok && D.segs[i + 1].ok && !VAs.some(a => z0(a.v - p.v)) && limP(f, p, 1) && limP(f, p, -1));
      const near = (l, n) => l.slice().sort((a, b) => Math.abs(a) - Math.abs(b)).slice(0, n); let win; const inW = x => x > win[0] - 1e-9 && x < win[1] + 1e-9;
      { const xs = [0].concat(near(inv.zeros.map(z => z.v), 6), near(VAs.map(a => a.v), 6), near(inv.ext.map(e => e.x), 5), near(D.P.map(p => p.v), 6)); if (wide) win = [-wide, wide]; else { let lo = Math.min(...xs), hi = Math.max(...xs); const s = Math.max(hi - lo, 2), pad = Math.max(1.6, s * 0.5); lo -= pad; hi += pad; if (!D.segs[0].ok) { const q = D.segs.find(z => z.ok); lo = Math.max(lo, Math.min(0, q.a) - s * 0.14); } const e = D.segs.slice().reverse().find(z => z.ok); if (isFinite(e.b) && !D.segs[D.segs.length - 1].ok) hi = Math.min(hi, Math.max(0, e.b) + s * 0.14); win = [lo, hi]; } }
      const zer = inv.zeros.filter(z => inW(z.v)), ext = inv.ext.filter(e => inW(e.x)), VA = VAs.filter(a => inW(a.v)), OBL = OBs;
      // ---- пределы кусков ----
      const lH = L => L && L.inf !== undefined ? (L.inf > 0 ? '+∞' : '−∞') : L && L.val ? R(tn(L.val)) : L && L.valN !== undefined ? '≈ ' + num(L.valN) : '';
      const atP = (g, p, s) => { const v = g.F(p.v); const l = limP(g.n, p, s); if (l && l.val && isZ(S(l.val))) { const e = g.F(p.v + s * 1e-5); return z0(e) ? '0' : e > 0 ? '+0' : '−0'; } if (l) return lH(l); return isFinite(v) ? num(v) : ''; };
      const oscN0 = 0, oscN = n => { const w = z => { z = S(z); if (z.t === 'fn' && ['sin', 'cos', 'tan', 'cot'].includes(z.f)) { const v = [1e3, 1e4, 1e5].map(t => evalNode(z.u, t)); return hasX(z.u) && Math.abs(v[2] - v[1]) > 1; } return !!((z.a && z.a.some(w)) || (z.b && (w(z.b) || w(z.e))) || (z.u && w(z.u))); }; return w(n); };
      const infL = (g, s) => { if (oscN(g.n || g)) { const n = g.n || g, v = [2e4, 2.1e4, 2.27e4, 2.41e4, 2.53e4].map(t => Math.abs(evalNode(n, s * t))); return v.every(q => q < 1e-2) ? { val: ZERO } : null; } return limI(g.n || g, s); };
      const infH = (g, s) => { const l = infL(g, s); if (l && l.val && isZ(S(l.val))) { if (oscN(g.n)) return '0'; const e = g.F(s * 1e3); return !e ? '0' : e > 0 ? '+0' : '−0'; } return l ? lH(l) : 'колеблется'; };
      const comb = K === 'sum' ? [y1, y2] : K === 'prod' || K === 'quot' ? [y1, y2] : null;
      // ---- описание простых графиков ----
      function about(g, nm) {
        const o = [], n = g.n, c = polyCoeffs(n), ph = p => p.node && simpleNode(p.node) ? R(p.node) : num(p.v);
        if (c && deg(c) === 0) return ['прямая, параллельная O' + xh]; if (c && deg(c) === 1) { const x0 = ndiv(nneg(c[0]), c[1]); return ['прямая, ' + (nv(c[1]) > 0 ? 'растёт' : 'убывает') + (isZ(c[0]) ? ', через (0; 0) и (1; ' + R(c[1]) + ')' : ', через (0; ' + R(c[0]) + ') и (' + R(x0) + '; 0)')]; }
        if (c && deg(c) === 2) { const m = ndiv(nneg(c[1]), nmul(N(2), c[2])), v = polyEval(c, m), zs = g.D && zerosOf(n).pts; return ['парабола, ветви ' + (nv(c[2]) > 0 ? 'вверх' : 'вниз') + ', вершина (' + R(m) + '; ' + R(v) + ')'].concat(!isZ(v) && zs && zs.length ? ['пересекает O' + xh + ' при ' + xh + ' = ' + zs.map(ph).join('; ')] : []); }
        const m = splitM(n), t = m.v.length === 1 ? m.v[0] : null, u = t ? inner(t) : null, l = u ? linear(S(expandAll(u))) : null, x0 = l ? nice(S(MUL([MONE, l.b, POW(l.a, MONE)]))) : null, A = nv(m.A);
        if (t && l) {
          if (t.t === 'pow' && isInt(S(t.e)) && !isC(t.b)) { const e = Number(S(t.e).p), k = nv(l.a); if (e < 0) { const odd = e % 2 !== 0; return [(e === -1 ? 'гипербола' : 'две ветви') + ', асимптоты ' + xh + ' = ' + R(x0) + ' и ' + yh + ' = 0', odd ? 'справа от ' + xh + ' = ' + R(x0) + (A * k > 0 ? ' выше O' + xh + ', слева ниже' : ' ниже O' + xh + ', слева выше') : 'обе ветви ' + (A > 0 ? 'выше' : 'ниже') + ' O' + xh]; } return [e % 2 ? 'как ' + yh + ' = ' + xh + '<sup>3</sup>: ' + (A * k > 0 ? 'растёт' : 'убывает') + ', ноль при ' + xh + ' = ' + R(x0) : 'похожа на параболу, ветви ' + (A > 0 ? 'вверх' : 'вниз') + ', касается O' + xh + ' при ' + xh + ' = ' + R(x0)]; }
          if (t.t === 'fn' && ['sin', 'cos'].includes(t.f)) { const p = nice(S(MUL([N(2), CPI, POW(absC(l.a), MONE)]))); return ['колеблется от ' + R(nice(S(MUL([MONE, absC(m.A)])))) + ' до ' + R(nice(absC(m.A))) + ', период ' + R(recogT(nv(p)) || p)]; }
          if (isExp(t)) { const up = (nv(l.a) * (t.t === 'pow' ? Math.log(nv(t.b)) : 1)) > 0; return ['показательная, ' + (up === A > 0 ? 'растёт' : 'убывает'), 'при ' + xh + ' → ' + (up ? '−∞' : '+∞') + ' прижимается к O' + xh + ' ' + (A > 0 ? 'сверху' : 'снизу')]; }
          if (t.t === 'fn' && t.f === 'ln') return ['логарифм, определён при ' + xh + (nv(l.a) > 0 ? GT : LT) + R(x0), xh + ' = ' + R(x0) + ' — вертикальная асимптота, ноль при ' + xh + ' = ' + R(nice(S(MUL([ADD([ONE, MUL([MONE, l.b])]), POW(l.a, MONE)]))))];
          if (t.t === 'fn' && t.f === 'abs') return ['уголок с вершиной (' + R(x0) + '; 0), ' + (A > 0 ? 'вверх' : 'вниз')];
          if (t.t === 'pow' && isNum(S(t.e)) && nval(S(t.e)) > 0 && S(t.e).q % 2n === 0n) return ['ветвь корня из точки (' + R(x0) + '; 0), ' + (nv(l.a) > 0 ? 'вправо' : 'влево') + ' и ' + (A > 0 ? 'вверх' : 'вниз')];
          if (t.t === 'fn' && ['arctan', 'arccot'].includes(t.f)) { const z = [-1, 1].map(s => infL(g, s)); return [((nv(l.a) * A > 0) === (t.f === 'arctan') ? 'растёт' : 'убывает') + ' при всех ' + xh + ', две горизонтальные асимптоты: ' + yh + ' = ' + lH(z[0]) + ' и ' + yh + ' = ' + lH(z[1])]; }
          if (t.t === 'fn' && ['tan', 'cot'].includes(t.f)) return ['повторяется с периодом ' + R(nice(S(MUL([CPI, POW(absC(l.a), MONE)])))) + ', вертикальные асимптоты там, где ' + (t.f === 'tan' ? 'cos' : 'sin') + ' = 0'];
        }
        let i = null; try { i = investigate(n); } catch (e) { return o; } const zz = i.zeros.filter(z => inW(z.v)).slice(0, 5), va = i.VA.filter(a => inW(a.v)).slice(0, 5); if (zz.length) o.push('нули: ' + xh + ' = ' + zz.map(z => z.h.replace(/^≈ /, '')).join('; ')); if (va.length || i.OBL.length) o.push('асимптоты: ' + va.map(a => xh + ' = ' + a.h).concat(i.OBL.map(q => q.h)).join(', ')); if (!oscN(n)) { const e = i.ext.filter(q => inW(q.x)).slice(0, 3); if (e.length) o.push(e.map(q => (q.isMax ? 'вершина сверху' : 'вершина снизу') + ' (' + num(q.x) + '; ' + num(q.y) + ')').join(', ')); } return o;
      }
      const elem = t => { const c = { sin: 'синусоида', cos: 'косинусоида', ln: 'логарифм', tan: 'тангенсоида', cot: 'котангенсоида', arctan: 'арктангенс', arcsin: 'арксинус', arccos: 'арккосинус', arccot: 'арккотангенс', abs: 'уголок', sinh: 'гиперболический синус', cosh: 'цепная линия', tanh: 'гиперболический тангенс' }; if (t.t === 'fn' && c[t.f]) return c[t.f]; if (isExp(t)) return 'показательная функция'; const c2 = polyCoeffs(t); if (c2) return deg(c2) === 1 ? 'прямая' : deg(c2) === 2 ? 'парабола' : 'степенная функция'; if (t.t === 'pow' && isVal(S(t.e), -1)) return 'гипербола'; return 'известный график'; };
      // ---- шаги ----
      const steps = [], how = { sum: 'при каждом ' + xh + ' складываем высоты двух графиков', prod: 'при каждом ' + xh + ' перемножаем высоты двух графиков', quot: 'при каждом ' + xh + ' делим первую высоту на вторую' }, op = { sum: ' + ', prod: ' · ', quot: ' : ' };
      const fH = R(f1); if (W.length === 2 && W[1] === yh + ' = ' + fH) W.length = 0; const s1 = [yh + ' = ' + fH].concat(W);
      if (comb) { s1.push(yh + ' = ' + y1 + op[K] + y2, y1 + ' = ' + G.h, y2 + ' = ' + Hh.h, how[K]); steps.push({ cap: 'Разбиваем на два графика', h: s1 }); }
      else if (K === 'comp') { s1.push(uh + ' = ' + G.h, yh + ' = ' + hU(PhF), 'сначала рисуем ' + uh + ', потом смотрим, что внешняя функция делает с его высотой'); steps.push({ cap: 'Разбиваем на два графика', h: s1 }); }
      else if (K === 'chain') { s1.push('получаем из графика ' + yh + ' = ' + G.h + ': ' + dc.m1.concat(dc.m2).join(', ')); steps.push({ cap: 'Из какого графика получается', h: s1 }); }
      else if (K === 'line') { s1.push(hol.length ? 'это прямая без ' + (hol.length > 1 ? 'точек' : 'точки') : 'это прямая, хватает двух точек'); steps.push({ cap: 'Что за график', h: s1 }); } else { s1.push(K === 'base' ? 'это основной график: ' + elem(f) : 'на два простых графика не делится, строим по свойствам'); steps.push({ cap: 'Что за график', h: s1 }); }
      function hU(n) { return R(n).replace(/<i>x<\/i>/g, '<b class="g1"><i>u</i></b>'); }
      if (comb) { steps.push({ cap: 'График 1', g: 1, h: ['%1%', y1 + ' = ' + G.h].concat(about(G)) }, { cap: 'График 2', g: 2, h: ['%2%', y2 + ' = ' + Hh.h].concat(about(Hh)) }); }
      else if (K === 'comp') { steps.push({ cap: 'График 1: внутренняя функция', g: 1, h: ['%1%', uh + ' = ' + G.h].concat(about(G)) }, { cap: 'График 2: внешняя функция', g: 2, h: ['%2%', '<b class="g2">' + yh + '</b> = ' + hU(PhF), 'по горизонтали здесь ' + uh].concat(outer()) }); }
      else if (K === 'chain') { steps.push({ cap: 'График 1: основной', g: 1, h: ['%1%', yh + ' = ' + G.h].concat(about(G)) }); if (Hh) steps.push({ cap: 'График 2: ' + dc.m1.map(z => z.replace(/<[^>]+>/g, '')).join(', '), g: 2, h: ['%2%', yh + ' = ' + Hh.h].concat(about(Hh)) }); }
      function outer() {
        const t = dc.core, A = nv(dc.A), C = nice(dc.C), up = A > 0, c0 = isZ(C) ? '0' : R(C), U = uh, o = []; const val1 = v => R(nice(S(subs(PhF, N(v))))), gr = (a, b) => U + ' → ' + a + ' ⇒ ' + yh + ' → ' + b, iu = up ? '+∞' : '−∞', id = up ? '−∞' : '+∞';
        if (t.t === 'pow' && isInt(S(t.e)) && S(t.e).p < 0n) { const e = S(t.e).p % 2n === 0n; o.push(U + ' = 0 ⇒ деление на 0: там вертикальная асимптота', gr('+0', iu) + (e ? '' : ', ' + gr('−0', id)), '|' + U + '| велико ⇒ ' + yh + ' → ' + c0); if (!e) o.push('где ' + U + ' растёт, ' + yh + (up ? ' убывает' : ' растёт') + ', и наоборот'); return o; }
        if (isExp(t)) { const g = t.t === 'pow' && nv(t.b) < 1; o.push(gr(g ? '−∞' : '+∞', iu), gr(g ? '+∞' : '−∞', c0), U + ' = 0 ⇒ ' + yh + ' = ' + val1(0n), 'где ' + U + ' растёт, ' + yh + (up !== g ? ' растёт' : ' убывает')); return o; }
        if (t.t === 'fn' && t.f === 'ln') return [U + LE + '0 ⇒ графика нет', gr('+0', id), U + ' = 1 ⇒ ' + yh + ' = ' + c0, gr('+∞', iu), 'где ' + U + ' растёт, ' + yh + (up ? ' растёт' : ' убывает')];
        if (t.t === 'fn' && t.f === 'abs') return ['где ' + U + GE + '0, график ' + U + ' не меняется', 'где ' + U + LT + '0, отражаем его относительно O' + xh].concat(isVal(S(dc.A), 1) && isZ(C) ? [] : ['потом множитель и сдвиг: ' + yh + ' = ' + hU(PhF)]);
        if (t.t === 'pow' && isNum(S(t.e)) && S(t.e).q % 2n === 0n) { const e = nval(S(t.e)); return e > 0 ? [U + LT + '0 ⇒ графика нет', U + ' = 0 ⇒ ' + yh + ' = ' + c0, U + ' = 1 ⇒ ' + yh + ' = ' + val1(1n), 'где ' + U + ' растёт, ' + yh + (up ? ' растёт' : ' убывает') + ', но медленнее'] : [U + LE + '0 ⇒ графика нет', gr('+0', iu), gr('+∞', c0)]; }
        if (t.t === 'pow' && isNum(S(t.e))) { const e = S(t.e); return e.p % 2n === 0n ? [yh + (up ? GE : LE) + c0 + ' всегда', U + ' = 0 ⇒ ' + yh + ' = ' + c0, 'где ' + U + LT + '0, ветвь отражается ' + (up ? 'вверх' : 'вниз')] : [U + ' = 0 ⇒ ' + yh + ' = ' + c0, 'где ' + U + ' растёт, ' + yh + (up ? ' растёт' : ' убывает')]; }
        if (t.t === 'fn' && ['sin', 'cos'].includes(t.f)) return [yh + ' всегда от ' + R(nice(S(ADD([C, MUL([MONE, absC(dc.A)])])))) + ' до ' + R(nice(S(ADD([C, absC(dc.A)])))), 'чем быстрее меняется ' + U + ', тем чаще волны'];
        if (t.t === 'fn' && t.f === 'arctan') return [gr('+∞', lH(infL(PhF, 1))), gr('−∞', lH(infL(PhF, -1))), U + ' = 0 ⇒ ' + yh + ' = ' + c0, 'где ' + U + ' растёт, ' + yh + (up ? ' растёт' : ' убывает')]; return about(Hh);
      }
      function pHn(p) { return p.node && simpleNode(p.node) ? R(p.node) : ptT(p.v); }
      function kS(q) { const c = recog(nv(q) / Math.PI); return c && isNum(c) ? (c.q === 1n ? (c.p === 1n ? '' : c.p) + 'π<i>k</i>' : frac((c.p === 1n ? '' : c.p) + 'π<i>k</i>', String(c.q))) : R(q) + '<i>k</i>'; }
      function series1(w) { w = w.slice().sort((a, b) => a - b); const st = w.length && recogT(T / w.length); return st && w.every((v, i) => Math.abs(v - w[0] - i * T / w.length) < 1e-7) ? (z0(w[0]) ? '' : ptT(w[0]) + ' + ') + kS(st) : ''; }
      function ptT(v) { const q = recogT(v); return q ? R(q) : num(v); }
      // ---- область определения ----
      const allR = D.segs.every(s => s.ok) && D.pin.every(Boolean); if (!allR) { const l = []; (D.lines || []).forEach(q => l.push(condH(q.c))); if (T && Tn && D.P.length > 3) { const w = D.P.filter(p => p.v > -1e-9 && p.v < T - 1e-9); const sr = series1(w.map(p => p.v)); l.push('⇒ ' + (D.pin.some(Boolean) || !D.segs.every(s => s.ok) ? 'дальше всё повторяется через ' + R(Tn) : sr ? xh + ' ≠ ' + sr : w.map(p => xh + ' ≠ ' + (z0(p.v) ? '' : ptT(p.v) + ' + ') + R(S(MUL([Tn, X]))).replace(/<i>x<\/i>/g, '<i>k</i>')).join(', '))); } else l.push('⇒ ' + xh + ' ∈ ' + inv.DH); const jmp = hol.filter(isJump), rem = hol.filter(p => !jmp.includes(p)); if (rem.length) l.push('в ' + rem.slice(0, 4).map(p => xh + ' = ' + pHn(p)).join(', ') + ' предел конечен: там не асимптота, а выколотая точка'); if (jmp.length) l.push('в ' + jmp.slice(0, 4).map(p => xh + ' = ' + pHn(p)).join(', ') + ' скачок: ' + yh + ' не уходит в бесконечность, поэтому асимптоты там нет, а выколотых точек две'); steps.push({ cap: 'Где функция определена', h: l.filter((h, i) => l.indexOf(h) === i) }); }
      // ---- асимптоты ----
      // неопределённость: чем раскрывается
      const ind = (a, b) => { if (!comb) return ''; const I1 = /∞/.test(a), I2 = /∞/.test(b), Z1 = /^[+−]?0$/.test(a), Z2 = /^[+−]?0$/.test(b), k = K === 'prod' && (I1 && Z2 || Z1 && I2) ? '0·∞' : K === 'quot' && I1 && I2 ? '∞/∞' : K === 'quot' && Z1 && Z2 ? '0/0' : K === 'sum' && I1 && I2 && a[0] !== b[0] ? '∞ − ∞' : ''; return k; };
      const whyI = (k, fin) => { const e = has(f, z => isExp(z) && hasX(z)), l = has(f, z => z.t === 'fn' && z.f === 'ln'), rt = ratOf(f); return hint('неопределённость ' + k + (rt && !fin ? ': сравниваем старшие степени числителя и знаменателя' : e && !fin ? ': показательная сильнее любой степени' + (l ? ' и логарифма' : '') : l ? ': степень сильнее логарифма' : ', предел считаем отдельно, раздел «Пределы»')); };
      const as = [], uv = { a: K === 'comp' ? uh : y1, b: y2 };
      const Dp = v => { const p = D.P.find(q => z0(q.v - v)); return p && p.node ? p : { node: recogT(v), v }; };
      (T ? VA.filter(a => a.v > -1e-9 && a.v < T - 1e-9) : VA).slice(0, 4).forEach(a => { const p = Dp(a.v), side = [[-1, a.l], [1, a.r]].filter(q => q[1]); side.forEach(([s, L]) => { let t = xh + ' → ' + pHn(p) + (s > 0 ? ' + 0' : ' − 0') + ': '; if (comb) { const g = atP(G, p, s), h = atP(Hh, p, s), k = g && h && ind(g, h); if (k) as.push(whyI(k, true)); if (g && h) t += y1 + ' → ' + g + ', ' + y2 + ' → ' + h + ' ⇒ '; } else if (K === 'comp') { const g = atP(G, p, s); if (g) t += uh + ' → ' + g + ' ⇒ '; } { const w = as.length && /неопределённость/.test(as[as.length - 1]) && comb ? as.pop() : ''; as.push(t + yh + ' → ' + lH(L)); if (w) as.push(w); } }); as.push('⇒ ' + xh + ' = ' + pHn(p) + ' — вертикальная асимптота'); });
      if (VA.length > 4 || (T && VA.length)) as.push(T ? 'дальше асимптоты повторяются через ' + (Tn ? R(Tn) : num(T)) : 'остальные вертикальные асимптоты такие же'); if (!VA.length) as.push('вертикальных асимптот нет: ' + yh + ' нигде не уходит в бесконечность при конечном ' + xh);
      const hz = []; [-1, 1].forEach(s => { const e = s < 0 ? D.segs[0] : D.segs[D.segs.length - 1]; if (e.ok) hz.push(s); });
      const sH = s => s > 0 ? '+∞' : '−∞', ind2 = s => { const k = comb ? ind(infH(G, s), infH(Hh, s)) : ''; if (k) as.push(whyI(k, false)); }, parts2 = s => comb ? y1 + ' → ' + infH(G, s) + ', ' + y2 + ' → ' + infH(Hh, s) + ' ⇒ ' : K === 'comp' ? uh + ' → ' + infH(G, s) + ' ⇒ ' : '';
      const obs = s => OBL.find(o => o.sides.includes(s)), above = (o, s) => { const m0 = Math.max(...win.map(Math.abs)), v = [1.7, 2.3, 3.1, 4.7, 6.3].map(t => { const x = s * t * m0, l = o.k * x + o.b, d = F(x) - l; return isFinite(d) ? Math.abs(d) <= 1e-13 * Math.abs(l) ? 0 : Math.sign(d) : 0; }); return v.every(q => q > 0) ? 'сверху' : v.every(q => q < 0) ? 'снизу' : ''; };
      const gLin = K === 'sum' && (() => { const c = polyCoeffs(G.n); return c; })(), far = [];
      if (T) as.push('функция повторяется, при ' + xh + ' → ±∞ предела нет ⇒ других асимптот нет');
      else { const seen = new Set(); hz.forEach(s => {
        if (flat.includes(s)) { as.push(xh + ' → ' + sH(s) + ': здесь график сам совпадает с прямой, отдельной асимптоты нет'); far.push({ s, inf: 1 }); return; }
        const o = obs(s), y0 = infL(f, s), osc = oscN(f) && !y0;
        if (o) { const w = above(o, s), h0 = K === 'sum' && gLin && deg(gLin) >= 1 && (l => l && l.val && isZ(S(l.val)))(infL(Hh, s)); if (h0) { as.push(xh + ' → ' + sH(s) + ': ' + y2 + ' → 0, остаётся ' + y1); if (!seen.has(o.h)) as.push('⇒ ' + o.h + ' — ' + (o.k ? 'наклонная' : 'горизонтальная') + ' асимптота'); } else if (z0(o.k)) { as.push(xh + ' → ' + sH(s) + ': ' + (K === 'chain' ? '' : parts2(s)) + yh + ' → ' + R(o.bn)); ind2(s); if (!seen.has(o.h)) as.push('⇒ ' + o.h + ' — горизонтальная асимптота'); } else { as.push(xh + ' → ' + sH(s) + ': ' + frac(yh, xh) + ' → ' + R(o.kn) + ', ' + yh + (o.k < 0 ? ' + ' : ' − ') + (z0(Math.abs(o.k) - 1) ? '' : R(nice(absC(o.kn)))) + xh + ' → ' + R(o.bn)); if (!seen.has(o.h)) as.push('⇒ ' + o.h + ' — наклонная асимптота'); } seen.add(o.h); if (w) as.push(K === 'sum' && h0 ? y2 + (w === 'сверху' ? GT : LT) + '0 ⇒ график ' + (w === 'сверху' ? 'выше' : 'ниже') + ' асимптоты' : 'подходит ' + w); far.push({ s, o, w }); }
        else if (osc) { as.push(xh + ' → ' + sH(s) + ': график колеблется, асимптоты нет'); far.push({ s, osc: true }); }
        else { const h0 = K === 'sum' && gLin && deg(gLin) > 1 && (l => l && l.val && isZ(S(l.val)))(infL(Hh, s)); if (h0) as.push(xh + ' → ' + sH(s) + ': ' + y2 + ' → 0 ⇒ график прижимается к кривой ' + yh + ' = ' + G.h); else as.push(xh + ' → ' + sH(s) + ': ' + (K === 'chain' ? '' : parts2(s)) + yh + ' → ' + lH(y0) + ', асимптоты нет'); if (!h0) ind2(s); far.push({ s, inf: y0 && y0.inf, h0 }); }
      }); }
      if (!T && K !== 'line') steps.push({ cap: 'Асимптоты: куда уходит график', h: as }); else if (K !== 'line') steps.push({ cap: 'Асимптоты', h: as });
      // ---- точки ----
      const pts = [], add = (v, node, t) => { if (!inW(v) || !inD(D, v)) return; const y = F(v); if (!isFinite(y)) return; const q = pts.find(p => Math.abs(p.x - v) < 1e-7); if (q) return; pts.push({ x: v, node, y, t }); };
      near(zer.map(z => z.v), T ? 5 : 5).forEach(v => add(v, recogT(v), 'zero')); if (inD(D, 0)) add(0, ZERO, 'y0'); D.P.forEach((p, i) => { if (D.pin[i]) add(p.v, p.node, 'end'); }); near(ext.map(e => e.x), 4).forEach(v => add(v, recogT(v), 'ext'));
      if (K === 'chain' || K === 'line' || K === 'base') { [1, -1, 2].forEach(v => { if (pts.length < 3) add(v, N(BigInt(v)), 'pt'); }); } else D.segs.forEach(s => { if (!s.ok || pts.some(p => p.x > s.a && p.x < s.b)) return; const c = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 0.5, -0.5].find(v => v > s.a + 1e-9 && v < s.b - 1e-9 && inW(v)); if (c !== undefined) add(c, recog(c), 'pt'); });
      if (pts.length < 3) [1, -1, 2, -2, 3, 4].forEach(v => { if (pts.length < 4) add(v, N(BigInt(v)), 'pt'); }); pts.sort((a, b) => a.x - b.x); if (pts.length > 9) { const kp = near(pts.map(p => p.x), 9); for (let i = pts.length - 1; i >= 0; i--) if (!kp.includes(pts[i].x)) pts.splice(i, 1); } pts.forEach((p, i) => { p.n = i + 1; });
      const cx = p => p.node && simpleNode(p.node) && R(p.node).replace(/<[^>]+>/g, '').length < 7 ? R(p.node) : '≈' + num(p.x), cv = v => !isFinite(v) ? '—' : z0(v) ? '0' : Math.abs(v) < 0.005 ? '≈0' : Math.abs(v) >= 100 && Math.abs(v) < 1e5 ? fmtN(v, 0) : Math.abs(v) >= 10 ? fmtN(v, 1) : num(v), cols = comb ? [[y1, G.F], [y2, Hh.F]] : K === 'comp' ? [[uh, G.F]] : [];
      const tabH = '<table class="ptab sk"><tr><th>№</th><th>' + xh + '</th>' + cols.map(c => '<th>' + c[0] + '</th>').join('') + '<th>' + yh + '</th></tr>' + pts.map(p => '<tr><td>' + p.n + '</td><td>' + cx(p) + '</td>' + cols.map(c => '<td>' + cv(c[1](p.x)) + '</td>').join('') + '<td>' + cv(p.y) + '</td></tr>').join('') + '</table>';
      const ptl = ['%T%']; { const zz = pts.filter(p => z0(p.y)); if (zz.length) ptl.push('нули: ' + (K === 'sum' && !dc.cst ? 'там ' + y1 + ' = −' + y2 : K === 'prod' ? 'там один из множителей равен 0' : K === 'quot' ? 'там ' + y1 + ' = 0' : 'точки на O' + xh) + ', № ' + zz.map(p => p.n).join(', ')); const ee = pts.filter(p => ext.some(e => Math.abs(e.x - p.x) < 1e-7) && p.t === 'ext'); if (ee.length) ptl.push('в точк' + (ee.length > 1 ? 'ах' : 'е') + ' № ' + ee.map(p => p.n).join(', ') + ' график поворачивает. Точное место даёт ' + yh + '′ = 0, раздел «Исследование функции»'); } steps.push({ cap: 'Точки', h: ptl });
      // ---- где растёт (свойство суммы и сложной функции) ----
      const mon = []; if (!trig && (K === 'sum' || K === 'comp')) { const dg = S(diff(G.n)), dh = S(diff(Hh.n)); const br = uniqPts(D.P.concat(zerosOf(dg).pts, K === 'sum' ? zerosOf(dh).pts : (dc.core.t === 'fn' && dc.core.f === 'abs') || (dc.core.t === 'pow' && isNum(S(dc.core.e)) && S(dc.core.e).p % 2n === 0n) ? zerosOf(G.n).pts : []).filter(p => isFinite(p.v))); if (br.length < 6) { const dir = (d, a, b) => { const l = isFinite(a) ? a : Math.min(b, 0) - 8, r = isFinite(b) ? b : Math.max(a, 0) + 8, v = [0.02, 0.05, 0.09, 0.13, 0.2, 0.31, 0.42, 0.5, 0.58, 0.69, 0.8, 0.87, 0.92, 0.96, 0.985].map(t => sg(evalNode(d, l + (r - l) * t))); return v.every(q => q > 0) ? 1 : v.every(q => q < 0) ? -1 : 0; }; for (let i = 0; i <= br.length; i++) { const a = i ? br[i - 1].v : -Infinity, b = i < br.length ? br[i].v : Infinity, m = !isFinite(a) && !isFinite(b) ? 0.5 : !isFinite(a) ? b - 1 : !isFinite(b) ? a + 1 : (a + b) / 2; if (!inD(D, m)) continue; const iv = '(' + (i ? pHn(br[i - 1]) : '−∞') + '; ' + (i < br.length ? pHn(br[i]) : '+∞') + '): ', d1 = dir(dg, a, b), ar = d => d > 0 ? ' ↑' : ' ↓'; if (K === 'sum') { const d2 = dir(dh, a, b); if (dc.cst) continue; if (d1 && d1 === d2) mon.push(iv + y1 + ar(d1) + ', ' + y2 + ar(d2) + ' ⇒ ' + yh + ar(d1)); else if (d1 && d2) { const e = inv.ext.filter(q => q.x > a && q.x < b); mon.push(iv + y1 + ar(d1) + ', ' + y2 + ar(d2) + (e.length ? ' ⇒ поворот около ' + xh + ' ≈ ' + e.slice(0, 2).map(q => num(q.x)).join('; ') : ', по точкам ' + yh + (F(m + 0.01) > F(m) ? ' ↑' : ' ↓'))); } } else { const d2 = dir(S(diff(f)), a, b); if (d1 && d2) mon.push(iv + uh + ar(d1) + ' ⇒ ' + yh + ar(d2)); } } } if (mon.length) { if (K === 'sum' && mon.some(h => /⇒/.test(h))) mon.unshift('сумма двух растущих функций растёт, двух убывающих убывает'); steps.push({ cap: 'Где растёт, где убывает', h: mon }); } }
      // ---- рассказ, как собрать ----
      const tell = ['%G%']; const vS = T && VA.length ? series1(VAs.filter(a => a.v > -1e-9 && a.v < T - 1e-9).map(a => a.v)) : ''; const lines = (vS ? [xh + ' = ' + vS] : VA.map(a => xh + ' = ' + a.h)).concat(T ? [] : OBL.map(o => o.h)).filter((h, i, l) => l.indexOf(h) === i); let kk = 1; const say = h => tell.push((kk++) + ') ' + h);
      if (K === 'chain') { if (Hh) { say('берём ' + yh + ' = ' + G.h); say(dc.m1.join(', ')); say(dc.m2.join(', ')); } else { say('берём ' + yh + ' = ' + G.h); say(dc.m2.join(', ')); } if (lines.length) say('асимптоты двигаются вместе с графиком: ' + lines.slice(0, 6).join(', ')); }
      else {
        if (lines.length) say('проводим асимптоты пунктиром: ' + lines.slice(0, 6).join(', ')); say('отмечаем точки ' + (pts.length > 1 ? '1–' + pts.length : '1'));
        if (T) { say('рисуем один период длиной ' + (Tn ? R(Tn) : '≈ ' + num(T)) + ' и повторяем его'); if (K === 'prod' || K === 'sum') say(how[K]); }
        else if (dc.osc && oscN(f)) { say('проводим ' + yh + ' = ' + G.h + ' и ' + yh + ' = ' + R(S(MUL([MONE, G.n]))) + ': так как |' + y2 + '|' + LE + '1, график зажат между ними'); say('где ' + y2 + ' = ±1, касаемся этих кривых, где ' + y2 + ' = 0, пересекаем O' + xh); }
        else D.segs.forEach((s, i) => { if (!s.ok || (isFinite(s.a) && s.a > win[1]) || (isFinite(s.b) && s.b < win[0])) return; const ps = pts.filter(p => p.x >= s.a - 1e-9 && p.x <= s.b + 1e-9), rng = !isFinite(s.a) && !isFinite(s.b) ? '' : !isFinite(s.a) ? xh + LT + pHn(D.P[i]) + ': ' : !isFinite(s.b) ? xh + GT + pHn(D.P[i - 1]) + ': ' : pHn(D.P[i - 1]) + LT + xh + LT + pHn(D.P[i]) + ': '; say(rng + go(s, i, -1) + (ps.length ? ', ' + (ps.length > 1 ? 'точки ' + (ps.length > 2 ? ps[0].n + '–' + ps[ps.length - 1].n : ps.map(p => p.n).join(', ')) : 'точка ' + ps[0].n) : '') + ', ' + go(s, i, 1)); });
      }
      function go(s, i, d) {                                   // откуда приходит (d = −1) и куда уходит (d = 1)
        const e = d < 0 ? s.a : s.b; if (!isFinite(e)) { const q = far.find(z => z.s === d) || {}; if (q.o) return (d < 0 ? 'слева идём вдоль ' : 'дальше вдоль ') + q.o.h + (q.w ? ' ' + (q.w === 'сверху' ? 'выше' : 'ниже') + ' неё' : ''); if (q.osc) return (d < 0 ? 'слева' : 'справа') + ' колеблется'; if (q.h0) return (d < 0 ? 'слева идём' : 'дальше идём') + ' вдоль ' + yh + ' = ' + G.h; const v = F(d * 60); if (Math.abs(F(d * 61) - v) + Math.abs(F(d * 75) - v) < 1e-9 * Math.max(1, Math.abs(v))) return (d < 0 ? 'слева идём' : 'дальше идём') + ' горизонтально: ' + yh + ' = ' + (recog(v) ? R(recog(v)) : num(v)); return (d < 0 ? 'слева приходим ' + (v > 0 ? 'сверху' : 'снизу') : 'справа уходим ' + (v > 0 ? 'вверх' : 'вниз')); }
        const j = d < 0 ? i - 1 : i, p = D.P[j], a = VAs.find(z => z0(z.v - p.v)), L = a && (d < 0 ? a.r : a.l); if (L && L.inf !== undefined) return (d < 0 ? 'спускаемся из +∞ у ' : 'уходим в ' + (L.inf > 0 ? '+∞' : '−∞') + ' у ').replace('спускаемся из +∞', L.inf > 0 ? 'спускаемся из +∞' : 'поднимаемся из −∞') + xh + ' = ' + pHn(p); const l = limP(f, p, -d); return (d < 0 ? 'начинаем' : 'заканчиваем') + (D.pin[j] ? ' в точке (' : ' у выколотой точки (') + pHn(p) + '; ' + (l ? lH(l).replace('≈ ', '') : num(F(p.v - d * 1e-7))) + ')';
      }
      if (inv.parity === 'even' && K !== 'chain' && K !== 'base') say('проверка: функция чётная, картинка симметрична относительно O' + yh); if (inv.parity === 'odd' && K !== 'chain' && K !== 'base' && K !== 'line') say('проверка: функция нечётная, картинка симметрична относительно (0; 0)'); steps.push({ cap: 'Собираем общий график', g: 3, h: tell });
      // ---- данные для рисунков ----
      const vaOf = g => g.D.P.filter((p, i) => !g.D.pin[i]).map(p => p.v), iG = g => { try { const i = investigate(g.n); return { VA: i.VA.map(a => a.v), OBL: i.OBL, sp: i.zeros.map(z => [z.v, 0]).concat(oscN(g.n) ? [] : i.ext.map(e => [e.x, e.y])) }; } catch (e) { return { VA: vaOf(g), OBL: [], sp: [] }; } };
      const uW = () => { const v = []; for (let k = 0; k <= 200; k++) { const y = G.F(win[0] + (win[1] - win[0]) * k / 200); if (isFinite(y)) v.push(y); } v.sort((a, b) => a - b); const lo = Math.max(v[Math.floor(v.length * 0.05)], -12), hi = Math.min(v[Math.floor(v.length * 0.95)], 12); return [Math.min(lo, -1.5), Math.max(hi, 1.5)]; };
      const obl = o => o.map(q => ({ k: q.k, b: q.b, sides: q.sides })), one = (g, w) => { const i = iG(g); return { F: g.F, win: w || win, VA: i.VA, brk: vaOf(g), OBL: obl(i.OBL), sp: i.sp }; }, fin = { F, win, VA: VAs.map(a => a.v), brk: vaOf({ D }), OBL: T ? [] : obl(OBL), pts, sp: pts.map(p => [p.x, p.y]).concat(ext.map(e => [e.x, e.y])), hol: D.P.flatMap((p, i) => !inW(p.v) || D.pin[i] ? [] : [[-1, D.segs[i].ok], [1, D.segs[i + 1].ok]].filter(q => q[1]).map(q => limP(f, p, q[0])).filter(l => l && l.val).map(l => [p.v, nv(l.val)])) };
      return { f, kind: K, g1: G ? one(G) : null, g2: Hh ? one(Hh, K === 'comp' ? uW() : null) : null, g: fin, env: !!dc.osc && !T, h1: G ? (K === 'comp' ? uh + ' = ' + G.h : comb ? y1 + ' = ' + G.h : yh + ' = ' + G.h) : '', h2: Hh ? (K === 'comp' ? yh + ' = ' + hU(PhF) : comb ? y2 + ' = ' + Hh.h : yh + ' = ' + Hh.h) : '', op: comb ? op[K] : '', tabH, steps, asym: lines, asSteps: [{ cap: 'Асимптоты', h: as }], T, comb: !!comb, win };
    }
    // точные пределы для «Исследования», когда ряд по степеням не берётся (arctg, 1/ln x, sin(1/x))
    const exL = v => !v ? null : v.k === 'num' ? { val: recogT(nv(v.c)) || nice(v.c) } : v.k === 'inf' && v.s ? { inf: v.s } : v.k === 'dne' ? { dne: true } : null;
    function exSide(f, p, s) { const nd = p.node || recogT(p.v); if (!nd) return null; try { return exL(val(S(subs(S(f), ADD([nd, MUL([N(s), POW(X, MONE)])]))), CN)); } catch (e) { return null; } }
    function exInf(f, s) {
      const at = n => { try { return exL(val(s > 0 ? S(n) : S(subs(S(n), MUL([MONE, X]))), CN)); } catch (e) { return null; } }, lim = at(f); if (!lim) return null; const k = at(S(MUL([f, POW(X, MONE)]))); let b = null; if (k && k.val) b = at(S(ADD([f, MUL([MONE, k.val, X])]))); return { lim, k, b };
    }
    return { side(f, a, d) { return valueInf(toInf(S(f), a, d)); }, any: limitAny, seqN, series, expand, polar, sketch, exSide, exInf, TH, agree(o, r) { if (!o || !r) return false; if (r.kind === 'num') { const v = o.ansNode ? nv(o.ansNode) : o.ans === '0' ? 0 : NaN; return Math.abs(v - nv(r.V.c)) < 1e-9 * Math.max(1, Math.abs(v)); } return r.kind === 'inf' && /∞/.test(o.ans) && (!r.V.s || (r.V.s > 0 ? '+∞' : '−∞') === o.ans); } };
  })();

  function expandO(f, x0, n) { return limit(f, { kind: 'num', node: x0 || ZERO, expand: n }); }
  /* =====================================================================
     v22: ДВИЖОК ИНТЕГРИРОВАНИЯ С ДЕРЕВОМ РЕШЕНИЯ
     Каждый метод даёт шаг: ∫f = Σ значения + Σ cᵢ∫gᵢ (возможно, в новой переменной t,
     тогда sub — выражение t через x). Каждый узел проверяется дифференцированием.
     ===================================================================== */
  function tidy(n) {                                 // лёгкая чистка без упрощения: ·1, ^1, числа вперёд
    if (n.t === 'add') return ADD(n.a.map(tidy).filter(q => !isVal(q, 0)));
    if (n.t === 'pow') { const b = tidy(n.b), e = tidy(n.e); return isVal(e, 1) ? b : isVal(e, 0) || isVal(b, 1) ? ONE : isNum(b) && isInt(e) ? S(POW(b, e)) : POW(b, e); }
    if (n.t === 'fn') return FN(n.f, tidy(n.u));
    if (n.t === 'mul') {
      let c = ONE; const o = []; (function go(a) { a.map(tidy).forEach(q => { if (isNum(q)) c = nmul(c, q); else if (q.t === 'mul' && !q.keep && n.flat) go(q.a); else o.push(q); }); })(n.a);
      const r = isVal(c, 1) ? o : [c].concat(o); return r.length === 0 ? ONE : r.length === 1 ? r[0] : MUL(r);
    }
    return n;
  }
  const RAWN = new Map();                            // для отладочной сверки промежуточных строк
  const rawT = n => { try { if (DBG.on) RAWN.set(R(tidy(n)).replace(/<i>x<\/i>/g, '<i>t</i>'), replaceKey(tidy(n), 'T', X)); return R(tidy(n)).replace(/<i>x<\/i>/g, '<i>t</i>'); } catch (e) { return null; } };
  const FLAT = a => Object.assign(MUL(a), { flat: true });
  const xpH = k => k === 0 ? I('x') + '<sup>0</sup>' : k === 1 ? I('x') : I('x') + '<sup>' + k + '</sup>';
  function sysLines(cols, letters, rhs) {            // Σ буква·многочлен = rhs → уравнения по степеням x
    const n = Math.max(rhs.length, ...cols.map(c => pTrim(c).length)), eqs = [];
    for (let i = n - 1; i >= 0; i--) {
      const l = cols.map((c, k) => ({ v: c[i] || ZERO, k })).filter(q => !isVal(q.v, 0));
      if (!l.length) continue;
      eqs.push(xpH(i) + ': ' + signed(l.map(q => { const ng = q.v.p < 0n, a = ng ? nneg(q.v) : q.v; return { neg: ng, h: (isVal(a, 1) ? '' : R(a)) + I(letters[q.k]) }; })) + ' = ' + R(rhs[i] || ZERO));
    }
    return '<br>' + eqs.join('<br>');
  }
  const It = (c, g, ex) => Object.assign({ c: S(c), g: S(g) }, ex || {});
  const Vl = v => ({ v: S(v) });
  let MEMO = new Map(), BUD = 0, DEAD = 0; const DBG = { first: false, on: false, dep: 2 };
  const DXP = [0.37, -0.71, 1.27, -2.2, 2.63, -1.43, 0.61, -3.3, 3.4, -0.29, 0.83, -5.2, 1.91, -1.17, 4.7, -0.45, 6.1, -0.97, 0.13, 0.05, 0.21, 0.29, 0.45, -0.13, 0.97, 1.13, 8.3, 0.53, 0.71, 1.57, 2.13];
  function evalErr(n, x) {                         // [значение, оценка погрешности округления]
    const E = 2.3e-16;
    switch (n.t) {
      case 'add': { let v = 0, e = 0; for (const t of n.a) { const q = evalErr(t, x); v += q[0]; e += q[1] + E * Math.abs(q[0]); } return [v, e + E * Math.abs(v)]; }
      case 'mul': { let v = 1, r = 0; for (const t of n.a) { const q = evalErr(t, x); if (q[0] === 0) return [0, q[1]]; v *= q[0]; r += q[1] / Math.abs(q[0]) + E; } return [v, Math.abs(v) * r]; }
      case 'pow': { const b = evalErr(n.b, x), e = evalErr(n.e, x), v = evalNode(POW({ t: 'var' }, n.e), b[0]), w = hasX(n.e) ? Math.pow(b[0], e[0]) : v; if (b[0] === 0) return [w, Math.pow(b[1], Math.min(1, Math.abs(e[0])))]; return [w, Math.abs(w) * (Math.abs(e[0]) * b[1] / Math.abs(b[0]) + Math.abs(Math.log(Math.abs(b[0]))) * e[1] + 2 * E)]; }
      case 'fn': { const u = evalErr(n.u, x), g = z => evalNode(FN(n.f, X), z), v = g(u[0]), h = u[1] + E * Math.abs(u[0]); const a = g(u[0] + h), b = g(u[0] - h); return [v, Math.max(isFinite(a) ? Math.abs(a - v) : Infinity, isFinite(b) ? Math.abs(b - v) : Infinity) + 2 * E * Math.abs(v)]; }
      default: { const v = evalNode(n, x); return [v, E * Math.abs(v)]; }
    }
  }
  const DXW = []; for (let k = 0; k < 90; k++) { const v = 0.0173 + k * 0.417 + (k * k % 7) * 0.031; DXW.push(v, -v); if (k < 30) DXW.push(5 + k * 0.53 + 0.007, -5 - k * 0.53 - 0.007); }
  function verify(f, F, dom) {
    let dF; try { dF = Dv(F); } catch (e) { return false; }
    let ok = 0, seen = 0, neg = 0, posn = 0, far = 0;
    for (const x of DXP.concat(DXW)) {
      if (++seen > DXP.length && ok >= 5 && neg >= 4 && posn >= 4 && far >= 4) break;
      if (dom && dom.some(L => !(evalNode(L, x) > 0))) continue;
      const a = evalNode(f, x); if (!isFinite(a) || Math.abs(a) > 1e7) continue;
      const b = evalNode(dF, x); if (!isFinite(b)) continue;
      if (Math.abs(a - b) > 1e-6 * Math.max(1, Math.abs(a))) { const eb = evalErr(dF, x)[1], ea = evalErr(f, x)[1]; if (!(Math.abs(a - b) > 20 * (ea + eb))) continue; return false; }
      ok++; if (x < 0) neg++; else posn++; if (Math.abs(x) > 9) far++;
    }
    return ok >= 3;
  }
  function recogQ(v, maxD) {                 // вещественное → дробь (цепные дроби)
    if (!isFinite(v)) return null;
    maxD = maxD || 2000;
    let h0 = 0, h1 = 1, k0 = 1, k1 = 0, x = v;
    for (let i = 0; i < 30; i++) {
      const a = Math.floor(x), h2 = a * h1 + h0, k2 = a * k1 + k0;
      if (k2 > maxD) break;
      h0 = h1; h1 = h2; k0 = k1; k1 = k2;
      if (Math.abs(v - h1 / k1) < 1e-9 * Math.max(1, Math.abs(v))) return N(h1, k1);
      const r = x - a; if (Math.abs(r) < 1e-12) break; x = 1 / r;
    }
    return Math.abs(v - h1 / k1) < 1e-9 * Math.max(1, Math.abs(v)) ? N(h1, k1) : null;
  }
  const VARS = ['x', 't', 'z', 'w', 's', 'r', 'q'];
  const isUfn = g => (g.t === 'fn' && PARTS_U.has(g.f)) || (g.t === 'pow' && g.b.t === 'fn' && PARTS_U.has(g.b.f) && isInt(g.e) && g.e.p > 1n);

  // приёмы не из 1 курса: включаются, только если обычными способами не вышло
  const ADV = new Set(['mLiouville', 'mLiouFirst', 'mXexp', 'mCyclo', 'mBaseRoot', 'mBinomScale', 'mBiquadSurd', 'mSurdQuad', 'mCancelZero']);
  let ADVON = false;
  function solve(f, dep) {
    f = S(f); const k = key(f);
    if (MEMO.has(k)) return MEMO.get(k);
    if (dep > 10 || --BUD < 0 || Date.now() > DEAD) return null;
    MEMO.set(k, null);
    let res = null;
    outer: for (const M of CPF && f.t === 'add' ? [mTable, mCancelParts].concat(METHODS) : METHODS) {
      if (!ADVON && ADV.has(M.name)) continue;
      let cs; try { cs = M(f, dep); } catch (e) { cs = null; }
      if (!cs) continue;
      try {
        for (const st of cs) {
          if (!st) continue;
          let r = null; try { r = realize(f, st, dep); } catch (e) { r = null; if (DBG.on) console.log('  !err', M.name, e.message); }
          if (DBG.on && dep <= DBG.dep) console.log(' '.repeat(dep * 2) + (r ? '✓ ' : '✗ ') + M.name + ' ' + R(f).replace(/<[^>]+>/g, '') + (st.form ? ' → ' + st.form.map(q => q.g ? R(q.g).replace(/<[^>]+>/g, '') : '[v]').join(' ; ') : ''));
          if (r) { r.M = M.name; res = r; break outer; }
          if (Date.now() > DEAD) break outer;
        }
      } catch (e) { if (DBG.on) console.log('  !gen', M.name, e && e.message); }
    }
    if (res && dep <= OPT) { try { res = shorter(f, res, dep); } catch (e) {} }
    MEMO.set(k, res);
    return res;
  }
  // «цена» решения — сколько придётся переписывать (строки + длина записи) и насколько приём ожидаем на 1 курсе
  const PEN = { mDistribute: 14, mLiouville: 16, mLiouFirst: 16, mXexp: 8, mBiquad: 10, mBiquadSurd: 6, mSurdQuad: 4, mEuler: 6, mBaseRoot: 4, mCyclo: 4, mBinomScale: 3, mConj3: 3, mWeier: 3, mLnSub: 5, mPartsAny: 9, mCancelParts: 4, mTanSub: 1, mTrigOddR: 1, mHyp: 2, mShiftTrig: 2 };
  const NOALT = new Set(['mCancelParts', 'mDistribute', 'mLiouville', 'mLiouFirst', 'mXexp']);     // не показывают ход мысли — только если иначе никак
  let OPT = -1; const COST = new WeakMap();
  function jumps(f, F) {                             // разрыв первообразной там, где сама функция непрерывна
    let p = NaN, pf = NaN; const h = 0.0437;
    for (let x = -4.011; x < 4.1; x += h) {
      const v = evalNode(F, x), g = evalNode(f, x);
      if (isFinite(v) && isFinite(p) && isFinite(g) && isFinite(pf) && Math.abs(v - p - h * (g + pf) / 2) > .12 + 2 * h * Math.abs(g - pf)) {
        let ok = true; for (let k = 1; k < 8; k++) { const y = evalNode(f, x - h * k / 8); if (!isFinite(y) || Math.abs(y) > 6 * (Math.abs(g) + Math.abs(pf) + .1)) { ok = false; break; } }
        if (ok) return true;
      }
      p = v; pf = g;
    }
    return false;
  }
  function expLn(n) { if (n.t === 'fn' && n.f === 'exp') { let q = false; (function w(z) { if (z.t === 'fn' && z.f === 'ln') q = true; if (z.a) z.a.forEach(w); if (z.b) { w(z.b); w(z.e); } })(n.u); if (q) return true; } return n.a ? n.a.some(expLn) : n.b ? expLn(n.b) || expLn(n.e) : n.u ? expLn(n.u) : false; }
  function costOf(r) {
    if (COST.has(r)) return COST.get(r);
    const rc = renderChain(r, 0); let n = 0, ch = 0, pen = 0;
    (function w(l) { l.forEach(q => { if (q.k === 'aux') return w(q.lines); const len = q.h.replace(/<[^>]+>/g, '').length; if (q.k === 'eq') { n += 1; ch += len; } else { n += .7; ch += len * .6; } }); })(rc.out);
    (function w(q, d, ns) { pen += PEN[q.M] || 0; const sb = q.st.m === 'sub' && !q.st.lin; if (sb && ns) pen += 6; if (d < 12) (q.st.form || []).forEach(z => z.node && w(z.node, d + 1, ns || sb)); if (q.st.vNode) w(q.st.vNode, d + 1, false); })(r, 0, false);
    if (expLn(rc.sum)) pen += 6; if (jumps(r.f, r.F)) pen += 40;
    const c = n + ch / 40 + pen + (rc.dom.length ? 1e4 : 0); COST.set(r, c); return c;
  }
  const stepKey = st => st.m + '|' + (st.pre0 || st.pre || []).join('').length + (st.rawH || '').length + '|' + (st.form || []).map(q => q.v !== undefined ? 'v' : key(q.g)).join('|');
  function shorter(f, res, dep) {                  // перебираем остальные приёмы и берём самое короткое решение
    let best = res, bc = costOf(res); if (bc < 6 || res.st.m === 'table') return res;
    const seen = new Set([stepKey(res.st)]);
    for (const M of METHODS) {
      if (Date.now() > DEAD || BUD < 0) break; if (NOALT.has(M.name) || (!ADVON && ADV.has(M.name))) continue;
      let k = 0;
      try { for (const st of M(f, dep)) {
        if (Date.now() > DEAD || ++k > 4) break; if (!st) continue;
        const sk = stepKey(st); if (seen.has(sk)) continue; seen.add(sk);
        let r = null; try { r = realize(f, st, dep); } catch (e) { r = null; } if (!r) continue;
        r.M = M.name; const c = costOf(r); if (c < bc * 0.9 - .3) { best = r; bc = c; }
      } } catch (e) {}
    }
    return best;
  }
  function realize(f, st, dep) {
    const parts = [], form = [];
    for (const it0 of st.form) {
      const it = Object.assign({}, it0);
      if (it.v !== undefined) { parts.push(it.v); form.push(it); continue; }
      if (!hasX(it.g)) { const Fc = S(MUL([it.g, X])); it.c = S(MUL([it.c, it.g])); it.g = ONE; it.node = { f: ONE, st: { m: 'table', form: [Vl(X)] }, F: X }; form.push(it); parts.push(MUL([it.c, X])); void Fc; continue; }
      const r = solve(it.g, dep + 1); if (!r) return null;
      it.node = r; form.push(it);
      parts.push(MUL([it.c, r.F]));
    }
    if (DBG.on && (st.rawH || st.mid)) {
      const rn = st.rawH ? RAWN.get(st.rawH) : null, chk = (a, b, w) => { let ok = 0, bad = 0; for (const x of [0.37, 0.61, 0.83, 1.27, 1.91, 2.63, 4.7, 0.13].concat(st.rawH && st.dom === undefined ? [] : [-0.6, -1.4, -3.1])) { const p = evalNode(a, x), q = evalNode(b, x); if (isFinite(p) && isFinite(q)) { ok++; if (Math.abs(p - q) > 1e-6 * (1 + Math.abs(q))) bad++; } } DBG.n = (DBG.n || 0) + 1; if (bad || !ok) console.log('RAWBAD', w, R(f).replace(/<[^>]+>/g, ''), ok, bad); };
      if (rn) chk(rn, MUL([st.form[0].c, st.form[0].g]), 'raw'); else if (st.rawH) console.log('RAWNONE', R(f).replace(/<[^>]+>/g, ''));
      if (st.mid) chk(st.mid, f, 'mid');
    }
    let F = S(ADD(parts.length ? parts : [ZERO]));
    if (st.subFn) F = S(st.subFn(F)); else if (st.sub) F = S(subs(F, st.sub));
    let dom = st.dom;
    if (!st.trust) {
      if (dom && verify(f, F, null)) dom = null;
      else if (!verify(f, F, dom)) return null;
    }
    const res = { f, st: Object.assign({}, st, { form, dom }), F };
    try { return merge2(res) || res; } catch (e) { return res; }
  }
  // t = g(x), затем z = h(t) → сразу t = h(g(x))
  function merge2(r) {
    const plain = q => q.m === 'sub' && !q.nodu && !q.pre0 && !q.pre && !q.lin && !q.subFn && !q.mid && !q.rawH && !q.keepT && q.form.length === 1 && q.form[0].node;
    if (!plain(r.st)) return null;
    let c = r.st.form[0].c || ONE, k = r.st.form[0].node, g = 0; while (k && k.st.m === 'const' && g++ < 3) { c = MUL([c, k.st.form[0].c]); k = k.st.form[0].node; }
    if (!k || !plain(k.st)) return null;
    const u = S(subs(k.st.u, r.st.u)); if (size(u) > 14 || key(u) === 'x') return null;
    const du = S(Dv(u)), in1 = k.st.form[0], cc = S(MUL([c, in1.c || ONE])); if (hasX(cc)) return null;
    for (const x of [0.37, 0.83, 1.27, 2.2]) { const a = evalNode(r.f, x), b = evalNode(MUL([cc, subs(in1.node.f, u), du]), x); if (isFinite(a) && isFinite(b) && Math.abs(a - b) > 1e-7 * (1 + Math.abs(a))) return null; }
    return { f: r.f, st: Object.assign({}, r.st, { u, sub: u, du, form: [Object.assign({}, in1, { c: cc })] }), F: r.F };
  }
  // ---------- базовые методы ----------
  function* mTable(f) {
    if (!hasX(f)) { yield { m: 'table', trust: true, form: [Vl(MUL([f, X]))] }; return; }
    if (f.t === 'pow' && isVal(f.e, 2) && f.b.t === 'fn' && (f.b.f === 'tan' || f.b.f === 'cot')) return;     // tg² = 1/cos² − 1
    if (isUfn(f)) return;                                             // ln, arctg… — показываем по частям
    let r = null; try { r = tryTable(f); } catch (e) { r = null; }
    if (r) { yield { m: 'table', trust: true, form: [Vl(r)] }; return; }
    if (f.t === 'pow' && isVal(f.e, -1) && f.b.t === 'fn' && (f.b.f === 'sin' || f.b.f === 'cos')) {   // 1/sin, 1/cos
      const l = linear(f.b.u);
      if (l) {
        const a = f.b.f === 'sin' ? MUL([HALF, f.b.u]) : ADD([MUL([HALF, f.b.u]), MUL([N(1, 4), CPI])]);
        yield { m: 'table', form: [Vl(MUL([POW(l.a, MONE), LNA(FN('tan', a))]))] }; return;
      }
    }
    const pc = polyCoeffs(f);
    if (pc && deg(pc) >= 1 && f.t !== 'add' && f.t !== 'var' && !(f.t === 'pow' && f.b.t === 'var') && !(f.t === 'mul' && f.a.length === 2 && isNum(f.a[0]) && monoX(f.a[1]))) return;   // скобки — см. mPolyProd
    if (pc && deg(pc) >= 1) yield { m: 'table', trust: true, poly: f.t !== 'add' && f.t !== 'var' && !(f.t === 'pow' && f.b.t === 'var'), form: [Vl(S(ADD(pc.map((c, k) => MUL([ndiv(c, N(k + 1)), POW(X, N(k + 1))])))))] };
  }
  function* mLinear(f) {
    if (f.t === 'add') { yield { m: 'sum', trust: true, form: f.a.map(t => It(ONE, t)) }; return; }
    if (f.t === 'mul') { const cs = f.a.filter(g => !hasX(g)); if (cs.length) yield { m: 'const', trust: true, form: [It(mk(cs), mk(f.a.filter(hasX)))] }; }
  }
  // (px+q)/Q, (px+q)/√Q, 1/Q, 1/√Q — Q квадратный
  function quadParts(f) {
    const fs = f.t === 'mul' ? f.a : [f]; let Q = null, e = null; const rest = [];
    for (const g of fs) {
      if (!Q && g.t === 'pow' && isNum(g.e) && (isVal(g.e, -1) || (g.e.p === -1n && g.e.q === 2n))) { const c = polyCoeffs(g.b); if (c && deg(c) === 2) { Q = c; e = g.e; continue; } }
      rest.push(g);
    }
    if (!Q) return null;
    const L = polyCoeffs(mk(rest)); if (!L || deg(L) > 1) return null;
    return { Q, e, L, sq: !isVal(e, -1) };
  }
  function sqDisplay(Q) {                    // αx² + βx + γ = α((x + h)² + κ)
    const al = Q[2], be = Q[1], ga = Q[0], h = ndiv(be, nmul(N(2), al)), ka = nsub(ndiv(ga, al), nmul(h, h));
    const u = S(ADD([X, h])), u2 = isVal(h, 0) ? R(POW(X, N(2))) : par(R(u)) + '<sup>2</sup>';
    let inner;
    if (isVal(ka, 0)) inner = u2;
    else if (al.p < 0n) inner = null;
    else inner = u2 + OP(ka.p < 0n ? '−' : '+') + R(ka.p < 0n ? nneg(ka) : ka);
    let h2;
    if (al.p > 0n) h2 = isVal(al, 1) ? inner : R(al) + par(inner);
    else {                                        // α < 0: −|α|((x+h)² + κ) = |α|(−κ − (x+h)²)
      const m = nneg(ka), aa = nneg(al);
      const in2 = (isVal(m, 0) ? '' : R(m)) + OP('−') + u2;
      h2 = isVal(aa, 1) ? in2 : R(aa) + par(in2);
    }
    return { h, ka, u, h2, al };
  }
  function* mQuad(f) {
    const q = quadParts(f); if (!q) return;
    const { Q, e, L, sq } = q, Qn = polyNode(Q), al = Q[2], be = Q[1];
    const p = L[1] || ZERO, c = L[0];
    if (!isVal(p, 0)) {
      const k = ndiv(p, nmul(N(2), al)), r = nsub(c, nmul(k, be)), dQ = polyNode([be, nmul(N(2), al)]);
      if (isVal(r, 0) && !sq) return;                               // чистое Q′/Q — занесением под d
      const form = [It(k, MUL([dQ, POW(Qn, e)]))];
      if (!isVal(r, 0)) form.push(It(r, POW(Qn, e)));
      const cf = v => isVal(v, 1) ? '' : isVal(v, -1) ? '−' : R(v) + DOT;
      yield { m: 'quadsplit', trust: true, form,
        pre: [NL(HW('выделяем в числителе производную ' + (sq ? 'подкоренного выражения' : 'знаменателя')) + '(' + R(Qn) + ')′ = ' + R(dQ) + ', ' + R(polyNode(L)) + ' = ' + cf(k) + par(R(dQ)) + (isVal(r, 0) ? '' : OP(r.p < 0n ? '−' : '+') + R(r.p < 0n ? nneg(r) : r)))] };
      return;
    }
    let F = null; try { F = tryQuadRoot(POW(Qn, e)); } catch (er) { F = null; }
    if (!F) return;
    const D = sqDisplay(Q), u = R(D.u), U = I('u');
    let tab;
    const ka = D.ka, al2 = D.al;
    if (!sq) {
      if (isVal(ka, 0)) tab = '∫' + frac('d' + U, U + '<sup>2</sup>') + ' = −' + frac('1', U);
      else if (ka.p > 0n) tab = '∫' + frac('d' + U, U + '<sup>2</sup> + ' + I('a') + '<sup>2</sup>') + ' = ' + frac('1', I('a')) + 'arctg ' + frac(U, I('a'));
      else tab = '∫' + frac('d' + U, U + '<sup>2</sup> − ' + I('a') + '<sup>2</sup>') + ' = ' + frac('1', '2' + I('a')) + 'ln' + '|' + frac(U + ' − ' + I('a'), U + ' + ' + I('a')) + '|';
    } else if (al2.p > 0n) tab = '∫' + frac('d' + U, '√(' + U + '<sup>2</sup> ± ' + I('a') + '<sup>2</sup>)') + ' = ln|' + U + ' + √(' + U + '<sup>2</sup> ± ' + I('a') + '<sup>2</sup>)|';
    else tab = '∫' + frac('d' + U, '√(' + I('a') + '<sup>2</sup> − ' + U + '<sup>2</sup>)') + ' = arcsin ' + frac(U, I('a'));
    const pre = [];
    if (!isVal(D.h, 0) || (!isVal(al2, 1) && !(sq && al2.p < 0n && isVal(al2, -1)))) pre.push(NL(HW('выделяем полный квадрат') + R(Qn) + ' = ' + D.h2));
    const aV = isVal(ka, 0) ? null : sqrtN(ka.p < 0n ? nneg(ka) : ka);
    pre.push(NL(HW('табличный интеграл') + tab + (isVal(D.h, 0) ? '' : ', ' + U + ' = ' + u) + (aV ? ', ' + I('a') + ' = ' + R(aV) : '')));
    if (!isVal(D.h, 0) || !isVal(al2, 1) || (aV && !isVal(aV, 1))) {
      const k = sq ? S(POW(al2.p < 0n ? nneg(al2) : al2, N(-1, 2))) : ndiv(ONE, al2), kH = isVal(k, 1) ? '' : isVal(k, -1) ? '−' : R(k) + DOT;
      const uP = isVal(D.h, 0) ? u : par(u), aH = aV ? R(aV) : '', big = (x, y) => frac(x, y);
      let h;
      if (!sq) h = !aV ? '−' + frac('1', u) : ka.p > 0n ? (isVal(aV, 1) ? '' : big('1', aH) + DOT) + 'arctg ' + (isVal(aV, 1) ? uP : big(u, aH)) : big('1', isVal(aV, 1) ? '2' : '2' + DOT + aH) + DOT + 'ln|' + big(uP + ' − ' + aH, uP + ' + ' + aH) + '|';
      else if (al2.p > 0n) h = 'ln|' + u + ' + √(' + (isVal(D.h, 0) ? u + '<sup>2</sup>' : uP + '<sup>2</sup>') + (isVal(ka, 0) ? '' : OP(ka.p < 0n ? '−' : '+') + R(ka.p < 0n ? nneg(ka) : ka)) + ')|';
      else h = 'arcsin ' + (isVal(aV, 1) ? uP : big(u, aH));
      const kk = isVal(al2, 1) || (sq && isVal(al2, -1)) ? '' : ' (множитель ' + R(sq ? (al2.p < 0n ? nneg(al2) : al2) : al2) + ' вынесли из-под ' + (sq ? 'корня' : 'дроби') + ')';
      pre.push(NL('подставляем: ' + kH + h + kk));
    }
    yield { m: 'quad', pre, form: [Vl(MUL([c, F]))] };
  }
  // занесение под знак дифференциала / замена t = u(x)
  function subCands(f) {
    const out = [];
    for (const u of candidates(f)) {
      const du = Dv(u); if (isVal(du, 0)) continue;
      let q; try { q = S(MUL([replaceKey(f, key(u), T_), POW(du, MONE)])); } catch (e) { continue; }
      if (hasX(q) && u.t === 'fn' && u.f === 'exp' && linear(u.u) && isVal(linear(u.u).b, 0)) {   // e^(mx) = tᵐ
        const g0 = linear(u.u).a;
        const mp = n => { if (n.t === 'fn' && n.f === 'exp') { const l = linear(n.u); if (l && isVal(l.b, 0)) return POW(T_, ndiv(l.a, g0)); } if (n.t === 'add') return ADD(n.a.map(mp)); if (n.t === 'mul') return MUL(n.a.map(mp)); if (n.t === 'pow') return POW(mp(n.b), mp(n.e)); if (n.t === 'fn') return FN(n.f, mp(n.u)); return n; };
        try { q = S(mp(q)); } catch (e) {}
      }
      if (hasX(q)) continue;
      const qx = S(tToX(q)); if (key(qx) === key(f)) continue;
      out.push({ u, du, qx });
    }
    for (let k = 2; k <= 8; k++) {                     // t = xᵏ
      let q = S(MUL([f, POW(MUL([N(k), POW(X, N(k - 1))]), MONE)]));
      if (f.t === 'mul') {
        const pf = f.a.filter(g => g.t === 'add' && polyCoeffs(g)), of = f.a.filter(g => !pf.includes(g));
        const Pc = pf.length && polyCoeffs(mk(pf));
        if (Pc && deg(Pc) >= k - 1 && Pc.slice(0, k - 1).every(v => isVal(v, 0))) q = S(MUL([N(1, k), polyNode(Pc.slice(k - 1))].concat(of)));
      }
      let ok = true, any = false;
      const w = n => {
        if (!hasX(n)) return n;
        if (n.t === 'var') { ok = false; return n; }
        if (n.t === 'pow' && n.b.t === 'var') { const e = ndiv(n.e, N(k)); if (!isInt(e)) { ok = false; return n; } any = true; return POW(T_, e); }
        if (n.t === 'pow') return POW(w(n.b), w(n.e));
        if (n.t === 'fn') return FN(n.f, w(n.u));
        if (n.t === 'add') return ADD(n.a.map(w));
        if (n.t === 'mul') return MUL(n.a.map(w));
        ok = false; return n;
      };
      const qt = w(q); if (!ok || !any) continue;
      const qx = S(tToX(qt)); if (key(qx) === key(f) || out.some(o => key(o.qx) === key(qx))) continue;
      out.push({ u: POW(X, N(k)), du: MUL([N(k), POW(X, N(k - 1))]), qx });
    }
    return out;
  }
  const subStep = (u, du, qx, ex) => Object.assign({ m: 'sub', sub: S(u), u: S(u), du: S(du), form: [It(ONE, qx)] }, ex || {});
  function isTableInt(g) {
    g = S(g); if (!hasX(g)) return true;
    if (g.t === 'mul') { const xs = g.a.filter(hasX); if (xs.length < g.a.length) return isTableInt(mk(xs)); }
    if (g.t === 'add') return g.a.every(isTableInt);
    if (isUfn(g)) return false;
    let r = null; try { r = tryTable(g); } catch (e) { r = null; }
    if (r) return true;
    const pc = polyCoeffs(g); if (pc) return true;
    if (g.t === 'pow' && isVal(g.e, -1) && g.b.t === 'fn' && (g.b.f === 'sin' || g.b.f === 'cos') && linear(g.b.u)) return true;
    try { const q = quadParts(g); if (q && deg(q.L) === 0 && tryQuadRoot(POW(polyNode(q.Q), q.e))) return true; } catch (e) {}
    return false;
  }
  function* mDSubTable(f, dep) {
    if (dep > 8) return;
    for (const c of subCands(f)) if (isTableInt(c.qx)) yield subStep(c.u, c.du, c.qx);
  }
  function* mDSub(f, dep) {
    if (dep > 7) return;
    for (const c of subCands(f)) if (!isTableInt(c.qx)) yield subStep(c.u, c.du, c.qx);
  }
  // по частям
  const easyDV = g => (g.t === 'fn' && PARTS_DV.has(g.f) && linear(g.u)) || (g.t === 'pow' && !hasX(g.b) && linear(g.e))
    || (g.t === 'pow' && g.b.t === 'fn' && (g.b.f === 'sin' || g.b.f === 'cos') && linear(g.b.u) && isInt(g.e) && (g.e.p === -2n || (g.e.p > 1n && g.e.p < 5n)))
    || (g.t === 'mul' && g.a.length === 2 && g.a.some(q => q.t === 'fn' && q.f === 'exp' && linear(q.u)) && g.a.some(q => q.t === 'fn' && (q.f === 'sin' || q.f === 'cos') && linear(q.u)));
  function partsStep(u, dv, V, vNode) {
    V = S(V); const du = S(Dv(u)), rest2 = S(MUL([V, du]));
    return { m: 'parts', u, dv, V, du, vNode,
      pre: [NL(HW('интегрирование по частям') + '∫' + I('u') + ' d' + I('v') + ' = ' + I('uv') + ' − ∫' + I('v') + ' d' + I('u')),
        NL('берём ' + I('u') + ' = ' + R(u) + ', d' + I('v') + ' = ' + (isVal(dv, 1) ? '' : wm(dv) + ' ') + 'd' + I('x')),
        NL('d' + I('u') + ' = ' + I('u') + '′d' + I('x') + ' = ' + (isVal(du, 1) ? '' : wm(du) + ' ') + 'd' + I('x') + ', ' + I('v') + ' = ∫' + (isVal(dv, 1) ? '' : wm(dv) + ' ') + 'd' + I('x') + ' = ' + R(V)),
        NL('подставляем в формулу: ' + I('uv') + ' − ∫' + I('v') + ' d' + I('u') + ' = ' + wm(u) + DOT + wv(V) + ' − ∫' + (isVal(du, 1) ? wv(V) : wv(V) + DOT + wv(du)) + ' d' + I('x'))],
      form: [Vl(MUL([u, V])), It(MONE, rest2)] };
  }
  function* mParts(f, dep) {
    if (dep > 7) return;
    const fs = f.t === 'mul' ? f.a : [f];
    // u — ln, arctg, arcsin … (возможно в степени), dv — остальное
    for (let i = 0; i < fs.length; i++) {
      const g = fs[i]; if (!isUfn(g)) continue;
      const rest = mk(fs.filter((_, j) => j !== i));
      if (fs.some((h, j) => j !== i && (isUfn(h) || (h.t === 'fn' && ['exp', 'sin', 'cos'].includes(h.f))))) continue;
      let V, vn = null;
      if (!hasX(rest)) V = S(MUL([rest, X]));
      else { const r = solve(rest, dep + 1); if (!r) continue; V = r.F; vn = r; }
      yield partsStep(g, rest, V, vn);
    }
    // u — многочлен, dv — легко интегрируемая часть
    const P = fs.filter(g => hasX(g) && polyCoeffs(g)), G = fs.filter(g => !P.includes(g));
    if (P.length && G.length) {
      const Pn = mk(P), Gn = mk(G.filter(hasX)), cst = G.filter(g => !hasX(g));
      if (easyDV(Gn)) {
        const r = solve(Gn, dep + 1);
        if (r) yield partsStep(S(MUL(cst.concat([Pn]))), Gn, r.F, r);
      }
    }
  }
  // e^(ax)·sin(bx), e^(ax)·cos(bx): дважды по частям, уравнение на J
  function* mPartsTwice(f) {
    if (f.t !== 'mul' || f.a.length !== 2) return;
    const e = f.a.find(g => g.t === 'fn' && g.f === 'exp' && linear(g.u)), t = f.a.find(g => g.t === 'fn' && (g.f === 'sin' || g.f === 'cos') && linear(g.u));
    if (!e || !t) return;
    const a = linear(e.u).a, b = linear(t.u).a, den = nadd(nmul(a, a), nmul(b, b));
    const sn = FN('sin', t.u), cs = FN('cos', t.u), isS = t.f === 'sin';
    const body = isS ? ADD([MUL([a, sn]), MUL([nneg(b), cs])]) : ADD([MUL([a, cs]), MUL([b, sn])]);
    const F = S(MUL([POW(den, MONE), e, body]));
    const J = I('J'), other = isS ? cs : sn;
    const v1 = S(isS ? MUL([N(-1), POW(b, MONE), cs]) : MUL([POW(b, MONE), sn]));
    const v2 = S(isS ? MUL([POW(b, MONE), sn]) : MUL([N(-1), POW(b, MONE), cs]));
    const k1 = S(MUL([isS ? ONE : MONE, a, POW(b, MONE)]));            // J = e·v1 + k1∫e·other
    const k2 = S(MUL([isS ? MONE : ONE, a, POW(b, MONE)]));            // ∫e·other = e·v2 + k2·J
    const ee = R(e), eo = R(S(MUL([e, other])));
    const pre = [
      NL(HW('дважды по частям') + J + ' = ∫' + R(f) + 'd' + I('x') + '; ' + I('u') + ' = ' + ee + ', d' + I('v') + ' = ' + R(t) + 'd' + I('x') + ', ' + I('v') + ' = ' + R(v1)),
      NL('по формуле ' + I('uv') + ' − ∫' + I('v') + ' d' + I('u') + ': ' + J + ' = ' + R(S(MUL([e, v1]))) + OP(splitSign(k1).neg ? '−' : '+') + (isVal(splitSign(k1).body, 1) ? '' : wm(splitSign(k1).body) + DOT) + '∫' + eo + 'd' + I('x')),
      NL('ещё раз: ' + I('u') + ' = ' + ee + ', d' + I('v') + ' = ' + R(other) + 'd' + I('x') + ', ' + I('v') + ' = ' + R(v2) + ' ⇒ ∫' + eo + 'd' + I('x') + ' = ' + R(S(MUL([e, v2]))) + OP(splitSign(k2).neg ? '−' : '+') + (isVal(splitSign(k2).body, 1) ? '' : wm(splitSign(k2).body) + DOT) + J + ' — справа снова исходный интеграл'),
      NL('подставляем: ' + J + ' = ' + R(S(MUL([e, ADD([v1, MUL([k1, v2])])]))) + OP('−') + (isVal(nmul(ndiv(a, b), ndiv(a, b)), 1) ? '' : R(nmul(ndiv(a, b), ndiv(a, b))) + DOT) + J),
      NL('переносим ' + J + ' влево: ' + R(nadd(ONE, nmul(ndiv(a, b), ndiv(a, b)))) + DOT + J + ' = ' + R(S(MUL([e, ADD([v1, MUL([k1, v2])])]))) + ', делим на ' + R(nadd(ONE, nmul(ndiv(a, b), ndiv(a, b)))))];
    yield { m: 'parts2', pre, form: [Vl(F)] };
  }
  function* mPolyExp(f) {
    const h0 = HOW; HOW = null; let F = null, h = null;
    try { F = tryPolyExp(f, 0); h = HOW; } catch (e) { F = null; }
    HOW = h0; if (!F || !h) return;
    yield { m: 'polyexp', pre: h.steps, form: [Vl(F)] };
  }
  // ---------- рациональные дроби: разложение знаменателя и простейшие дроби ----------
  function cRoots(cf) {                            // корни многочлена (числа), Дюран — Кернер
    const n = cf.length - 1; if (n < 1) return [];
    const a = cf.map(v => v / cf[n]);
    let z = Array.from({ length: n }, (_, k) => [Math.cos(2 * Math.PI * k / n + 0.4) * 1.1, Math.sin(2 * Math.PI * k / n + 0.4) * 1.1]);
    const mul = (p, q) => [p[0] * q[0] - p[1] * q[1], p[0] * q[1] + p[1] * q[0]];
    const div = (p, q) => { const d = q[0] * q[0] + q[1] * q[1]; return [(p[0] * q[0] + p[1] * q[1]) / d, (p[1] * q[0] - p[0] * q[1]) / d]; };
    const ev = w => { let s = [1, 0]; for (let i = n - 1; i >= 0; i--) { s = mul(s, w); s[0] += a[i]; } return s; };
    for (let it = 0; it < 800; it++) {
      let mx = 0;
      z = z.map((w, i) => {
        let den = [1, 0]; z.forEach((v, j) => { if (j !== i) den = mul(den, [w[0] - v[0], w[1] - v[1]]); });
        const d = div(ev(w), den); mx = Math.max(mx, Math.abs(d[0]) + Math.abs(d[1]));
        return [w[0] - d[0], w[1] - d[1]];
      });
      if (mx < 1e-14) break;
    }
    return z;
  }
  function primPoly(c) {                          // целые взаимно простые коэффициенты, старший > 0
    let L = 1n; c.forEach(v => { L = blcm(L, v.q); }); let g = 0n; c.forEach(v => { g = gcd(g, v.p * (L / v.q)); });
    let k = N(L, g || 1n); if (c[deg(c)].p < 0n) k = nneg(k);
    return pScale(c, k);
  }
  function factorQ(B) {                          // B → [{p (примитивный), m, kind}] над Q, или null
    B = pTrim(B); if (deg(B) < 1) return [];
    const mon = pScale(B, ndiv(ONE, B[deg(B)]));
    let sq = pDivmod(mon, pGcd(mon, polyDer(mon))).q; sq = pScale(sq, ndiv(ONE, sq[deg(sq)]));
    const facs = [];
    for (const r of rationalRoots(sq)) { facs.push(primPoly([nneg(r), ONE])); sq = pDivmod(sq, [nneg(r), ONE]).q; }
    let guard = 0;
    while (deg(sq) > 2 && guard++ < 6) {
      const zs = cRoots(sq.map(nval)); let found = null;
      for (let i = 0; i < zs.length && !found; i++) for (let j = i + 1; j < zs.length && !found; j++) {
        const s = zs[i][0] + zs[j][0], si = zs[i][1] + zs[j][1];
        const p = zs[i][0] * zs[j][0] - zs[i][1] * zs[j][1], pi = zs[i][0] * zs[j][1] + zs[i][1] * zs[j][0];
        if (Math.abs(si) > 1e-7 || Math.abs(pi) > 1e-7) continue;
        const b = recogQ(-s), c = recogQ(p); if (!b || !c) continue;
        const q = [c, b, ONE], dv = pDivmod(sq, q);
        if (pZero(dv.r)) found = { q, rest: dv.q };
      }
      if (!found) break;
      facs.push(primPoly(found.q)); sq = found.rest;
    }
    if (deg(sq) >= 1) {
      if (deg(sq) <= 2) facs.push(primPoly(sq));
      else if (deg(sq) === 4 && isVal(sq[1], 0) && isVal(sq[3], 0)) facs.push(primPoly(sq));
      else return null;
    }
    return facs.map(p => { let m = 0, c = B; while (deg(c) >= deg(p)) { const d = pDivmod(c, p); if (!pZero(d.r)) break; c = d.q; m++; } return { p, m, kind: deg(p) === 1 ? 'lin' : deg(p) === 2 ? 'quad' : 'bq' }; });
  }
  function pfDecomp(A, B) {                      // A/B (правильная) → [{p, j, num}]
    const facs = factorQ(B); if (!facs) return null;
    const basis = [], meta = [];
    facs.forEach(F => { for (let j = 1; j <= F.m; j++) for (let i = deg(F.p) - 1; i >= 0; i--) { const b = pDivmod(B, pPow(F.p, j)).q; basis.push(pMul(b, Array.from({ length: i + 1 }, (_, k) => k === i ? ONE : ZERO))); meta.push({ F, j, i }); } });
    const n = deg(B); if (basis.length !== n) return null;
    const M = []; for (let r = 0; r < n; r++) M.push(basis.map(p => p[r] || ZERO));
    const sol = gauss(M, Array.from({ length: n }, (_, r) => A[r] || ZERO)); if (!sol) return null;
    const out = [];
    facs.forEach(F => { for (let j = 1; j <= F.m; j++) { const num = []; meta.forEach((mt, k) => { if (mt.F === F && mt.j === j) num[mt.i] = sol[k]; }); out.push({ p: F.p, kind: F.kind, j, num: pTrim(num.map(v => v || ZERO)) }); } });
    return { facs, pieces: out, sol, meta, M, A };
  }
  const LET = 'ABDEFGHKLMNPQRS'.split('');
  function* mRational(f) {
    const r = rat(f); if (!r || deg(r[1]) < 1) return;
    let [A, B] = r;
    const fH = R(f);
    if (B.slice(0, -1).every(v => isVal(v, 0))) {           // знаменатель c·xᵏ — раскрываем скобки и делим почленно
      const k = deg(B), cB = B[deg(B)], pre = [];
      const numN = f.t === 'mul' ? mk(f.a.filter(g => !(g.t === 'pow' && isNum(g.e) && g.e.p < 0n))) : f;
      const An = polyNode(pScale(A, ONE));
      if (numN && key(S(numN)) !== key(S(An)) && numN.t !== 'var') {
        const pn = polyCoeffs(numN), sameN = pn && pZero(pAdd(pn, pScale(An === ZERO ? [ZERO] : A, MONE)));
        pre.push(NL(sameN ? HW('раскрываем скобки в числителе') + R(numN) + ' = ' + R(An) : HW('сокращаем дробь') + fH + ' = ' + frac(R(An), R(polyNode(B)))));
      }
      const terms = []; A.forEach((c0, i) => { if (!isVal(c0, 0)) terms.push(S(MUL([ndiv(c0, cB), POW(X, N(i - k))]))); });
      const e = terms.length > 1 ? ADD(terms) : terms[0];
      const dispH = terms.length > 1 ? par(signed(terms.slice().reverse().map(t => { const sp = splitSign(t); return { neg: sp.neg, h: R(sp.body) }; }))) : null;
      pre.push(NL(HW('делим почленно') + 'каждое слагаемое числителя делим на ' + R(S(MUL([cB, POW(X, N(k))]))) + ': ' + I('x') + '<sup><i>m</i></sup>/' + I('x') + '<sup><i>k</i></sup> = ' + I('x') + '<sup><i>m</i>−<i>k</i></sup>'));
      yield { m: 'ratdiv', trust: true, form: [It(ONE, e, { dispH })], pre };
      return;
    }
    if (deg(A) >= deg(B)) {                                    // целая часть
      const dv = pDivmod(A, B), Q = polyNode(dv.q);
      const form = [It(ONE, Q)]; if (!pZero(dv.r)) form.push(It(ONE, ratNode(dv.r, B)));
      const fsD = (f.t === 'mul' ? f.a : [f]).filter(g => g.t === 'pow' && isInt(g.e) && g.e.p < 0n), dP = fsD.length ? polyCoeffs(S(MUL(fsD.map(g => POW(g.b, nneg(g.e)))))) : null;
      const same = dP && deg(dP) === deg(B), kB = ndiv(same ? dP[deg(dP)] : primPoly(B)[deg(B)], B[deg(B)]);
      const An = polyNode(pScale(A, kB)), Bn = polyNode(pScale(B, kB)), rem = polyNode(pScale(dv.r, kB)), rs = splitSign(rem), pre = [];
      if (dP && !same) pre.push(NL(HW('сокращаем дробь') + fH + ' = ' + frac(R(An), R(Bn))));
      const qH = isVal(Q, 1) ? '' : isVal(Q, -1) ? '−' : wm(Q) + DOT, rst = pZero(dv.r) ? '' : rem.t === 'add' ? OP('+') + par(R(rem)) : OP(rs.neg ? '−' : '+') + R(rs.body);
      pre.push(NL(HW('дробь неправильная') + 'степень числителя не меньше степени знаменателя — делим столбиком: ' + R(An) + ' = ' + qH + par(R(Bn)) + rst));
      const sp0 = splitSign(S(ratNode(pZero(dv.r) ? [ONE] : dv.r, B)));
      pre.push(NL('делим это равенство на ' + R(Bn) + ': дробь равна ' + R(Q) + (pZero(dv.r) ? '' : OP(sp0.neg ? '−' : '+') + R(sp0.body))));
      yield { m: 'ratdiv', trust: true, form, pre };
      return;
    }
    if (B.slice(0, -1).every(v => isVal(v, 0))) {           // знаменатель xᵏ — почленно
      const e = S(expandAll(MUL([polyNode(A), POW(X, N(-deg(B))), POW(B[deg(B)], MONE)])));
      yield { m: 'ratdiv', trust: true, form: [It(ONE, e)], pre: [NL('делим почленно на ' + R(POW(X, N(deg(B)))))] };
      return;
    }
    { const fc = factorQ(B); if (!fc) return; let P0 = [ONE]; fc.forEach(F => { P0 = pMul(P0, pPow(F.p, F.m)); }); const k = ndiv(P0[deg(P0)], B[deg(B)]); A = pScale(A, k); B = P0; }
    const D = pfDecomp(A, B); if (!D) return;
    if (D.pieces.length === 1 && D.pieces[0].j === 1 && D.pieces[0].kind !== 'lin') return;   // одна дробь — другие методы
    const form = [], pre = [], letters = D.meta.map((_, k) => LET[k % LET.length]);
    D.pieces.forEach(pc => { if (!pZero(pc.num)) { const pn = primPoly(pc.num), k0 = ndiv(pc.num[deg(pc.num)], pn[deg(pn)]); form.push(It(k0, MUL([polyNode(pn), POW(polyNode(pc.p), N(-pc.j))]))); } });
    const pwH = (p, m) => { const b = R(polyNode(p)), bare = p.length === 2 && isVal(p[0], 0) && isVal(p[1], 1); return (bare ? b : par(b)) + (m > 1 ? '<sup>' + m + '</sup>' : ''); };
    const facH = D.facs.map(F => pwH(F.p, F.m)).join('');
    const denDeg = []; (f.t === 'mul' ? f.a : [f]).forEach(g => { if (g.t === 'pow' && isInt(g.e) && g.e.p < 0n) { const c = polyCoeffs(g.b); if (c) denDeg.push(c); } });
    if (denDeg.some(c => { const q = factorQ(c); return q && (q.length > 1 || q.some(F => F.m > 1)) && deg(c) === deg(B); }) && !(f.t === 'mul' ? f.a : [f]).some(g => g.t === 'pow' && g.b.t === 'mul')) pre.push(NL(HW('раскладываем знаменатель на множители') + R(polyNode(B)) + ' = ' + facH));
    const numOf = (ls) => signed(ls.map(o => ({ neg: false, h: I(o.L) + (o.i === 0 ? '' : o.i === 1 ? I('x') : I('x') + '<sup>' + o.i + '</sup>') })));
    const lettersOf = pc => D.meta.map((mt, k) => ({ i: mt.i, L: letters[k], ok: mt.F.p === pc.p && mt.j === pc.j })).filter(o => o.ok).sort((a, b) => b.i - a.i);
    const AH = R(polyNode(A));
    { const qs = []; D.pieces.forEach(pc => { if (deg(pc.p) === 2) { const dd = nsub(nmul(pc.p[1] || ZERO, pc.p[1] || ZERO), nmul(N(4), nmul(pc.p[2], pc.p[0]))), h = 'дискриминант ' + R(polyNode(pc.p)) + ': ' + I('D') + ' = ' + R(dd) + ' &lt; 0'; if (dd.p < 0n && !qs.includes(h)) qs.push(h); } }); if (qs.length) pre.push(NL(qs.join(', ') + ' ⇒ дальше на множители не раскладывается')); }
    pre.push(NL(HW('раскладываем на простейшие дроби') + frac(AH, facH) + ' = ' + D.pieces.map(pc => { const b = R(polyNode(pc.p)); return frac(numOf(lettersOf(pc)), pc.j > 1 ? pwH(pc.p, pc.j) : b); }).join(OP('+'))));
    const cof = pc => D.facs.map(F => { const m = F.m - (F.p === pc.p ? pc.j : 0); return m > 0 ? pwH(F.p, m) : ''; }).join('');
    pre.push(NL('умножаем обе части на знаменатель ' + facH + ': ' + AH + ' = ' + D.pieces.map(pc => { const ls = lettersOf(pc), c = cof(pc); return ls.length > 1 && c ? par(numOf(ls)) + c : numOf(ls) + c; }).join(OP('+'))));
    const got = new Set();
    D.pieces.forEach(pc => {
      if (pc.kind !== 'lin' || D.facs.find(F => F.p === pc.p).m !== pc.j) return;
      const r = ndiv(nneg(pc.p[0]), pc.p[1]), cv = polyEval(pDivmod(B, pPow(pc.p, pc.j)).q, r), L = lettersOf(pc)[0].L; got.add(L);
      pre.push(NL('при ' + I('x') + ' = ' + R(r) + ' остаётся одно слагаемое: ' + R(polyEval(A, r)) + ' = ' + (isVal(cv, 1) ? '' : isVal(cv, -1) ? '−' : R(cv) + DOT) + I(L) + ' ⇒ ' + I(L) + ' = ' + R(pc.num[0] || ZERO)));
    });
    if (got.size < letters.length) {
      const cols = letters.map((_, k) => D.M.map(row => row[k]));
      pre.push(NL((got.size ? 'остальные коэффициенты: ' : '') + 'раскрываем скобки и приравниваем коэффициенты при одинаковых степенях ' + I('x') + ':' + sysLines(cols, letters, A)));
      pre.push(NL((got.size ? 'подставляем найденные и решаем: ' : 'решаем систему: ') + letters.map((L, k) => got.has(L) ? null : I(L) + ' = ' + R(D.sol[k])).filter(Boolean).join(', ')));
    }
    yield { m: 'pf', trust: true, pre, form };
  }
  function* mRatNorm(f) {                         // рациональная функция в неканоническом виде → P/Q
    if (f.t !== 'mul' && f.t !== 'pow' && f.t !== 'add') return;
    const r = rat(f); if (!r || deg(r[1]) < 1) return;
    const g = S(ratNode(r[0], r[1]));
    if (key(g) === key(f)) return;
    if (f.t === 'add' && deg(r[0]) < deg(r[1]) && false) return;
    yield { m: 'rw', trust: true, form: [It(ONE, g)], pre: [NL('приводим к общему знаменателю: ' + R(f) + ' = ' + R(g))] };
  }
  // (Mx + N)/Qʲ, j ≥ 2
  function* mQuadPow(f) {
    const fs = f.t === 'mul' ? f.a : [f]; let Q = null, j = 0; const rest = [];
    for (const g of fs) { if (!Q && g.t === 'pow' && isInt(g.e) && g.e.p < -1n) { const c = polyCoeffs(g.b); if (c && deg(c) === 2) { Q = c; j = Number(-g.e.p); continue; } } rest.push(g); }
    if (!Q) return;
    const L = polyCoeffs(mk(rest)); if (!L || deg(L) > 2) return;
    const al = Q[2], be = Q[1], ga = Q[0], Qn = polyNode(Q);
    if (deg(L) === 2) {                                  // x²/(x² + κ)ʲ — по частям
      if (!(isVal(be, 0) && isVal(al, 1) && isVal(L[1] || ZERO, 0) && isVal(L[0], 0))) return;
      const c2 = L[2], V = S(MUL([N(-1, 2 * (j - 1)), POW(Qn, N(1 - j))]));
      const vf = S(MUL([X, POW(Qn, N(-j))])), st = partsStep(X, vf, V, solve(vf, 5));
      st.form = [Vl(MUL([c2, X, V])), It(nmul(c2, N(1, 2 * (j - 1))), POW(Qn, N(1 - j)))];
      yield st; return;
    }
    const p = L[1] || ZERO, c = L[0];
    if (!isVal(p, 0)) {
      const k = ndiv(p, nmul(N(2), al)), r = nsub(c, nmul(k, be)), dQ = polyNode([be, nmul(N(2), al)]);
      const form = [It(k, MUL([dQ, POW(Qn, N(-j))]))]; if (!isVal(r, 0)) form.push(It(r, POW(Qn, N(-j))));
      const cf = v => isVal(v, 1) ? '' : isVal(v, -1) ? '−' : R(v) + DOT;
      yield { m: 'quadsplit', trust: true, form, pre: [NL(HW('выделяем в числителе производную ' + R(Qn)) + '(' + R(Qn) + ')′ = ' + R(dQ) + ', ' + R(polyNode(L)) + ' = ' + cf(k) + par(R(dQ)) + (isVal(r, 0) ? '' : OP(r.p < 0n ? '−' : '+') + R(r.p < 0n ? nneg(r) : r)))] };
      return;
    }
    const h = ndiv(be, nmul(N(2), al)), ka = nsub(ndiv(ga, al), nmul(h, h));
    if (ka.p === 0n || (ka.p < 0n && rationalRoots(Q).length)) return;
    if (!isVal(h, 0) || !isVal(al, 1)) {                 // α((x+h)² + κ): замена t = x + h
      const u = S(ADD([X, h])), g = S(MUL([c, POW(al, N(-j)), POW(ADD([POW(X, N(2)), ka]), N(-j))]));
      yield { m: 'sub', sub: u, u, du: ONE, lin: true, form: [It(ONE, g)], pre: [NL(HW('выделяем полный квадрат') + R(Qn) + ' = ' + sqDisplay(Q).h2)] };
      return;
    }
    // 1/(x² + κ)ʲ = (1/κ)·((x² + κ) − x²)/(x² + κ)ʲ
    const kinv = ndiv(c, ka);
    yield { m: 'reduce', trust: true, form: [It(kinv, POW(Qn, N(1 - j))), It(nneg(kinv), MUL([POW(X, N(2)), POW(Qn, N(-j))]))],
      pre: [NL(HW('понижаем степень') + frac('1', par(R(Qn)) + '<sup>' + j + '</sup>') + ' = ' + (isVal(ka, 1) ? '' : frac('1', R(ka)) + DOT) + frac(par(R(Qn)) + ' − ' + I('x') + '<sup>2</sup>', par(R(Qn)) + '<sup>' + j + '</sup>'))] };
  }
  // (βx² + δ)/(x⁴ + px² + a²) — делим на x², d(x ∓ a/x)
  function* mBiquad(f) {
    const r = rat(f); if (!r) return;
    let [A, B] = r; if (deg(B) !== 4 || !isVal(B[1], 0) || !isVal(B[3], 0) || deg(A) > 3) return;
    const lc = B[4]; A = pScale(A, ndiv(ONE, lc)); B = pScale(B, ndiv(ONE, lc));
    const odd = [ZERO, A[1] || ZERO, ZERO, A[3] || ZERO], even = [A[0] || ZERO, ZERO, A[2] || ZERO];
    const hasO = !pZero(odd), hasE = !pZero(even);
    if (hasO && hasE) {
      yield { m: 'split', trust: true, form: [It(ONE, ratNode(pTrim(odd), B)), It(ONE, ratNode(pTrim(even), B))], pre: [NL('разбиваем числитель на нечётную и чётную части')] };
      return;
    }
    if (!hasE) return;                                   // нечётная — заменой t = x²
    const q = B[0], pp = B[2], a = recogQ(Math.sqrt(nval(q)));
    if (!a || q.p <= 0n || !isVal(nsub(nmul(a, a), q), 0)) return;
    const be = A[2] || ZERO, de = A[0] || ZERO;
    const k1 = ndiv(nadd(be, ndiv(de, a)), N(2)), k2 = ndiv(nsub(be, ndiv(de, a)), N(2));
    const x2 = POW(X, N(2)), parts = [], pre = [];
    const ah = R(a), xa = frac(ah, I('x'));
    pre.push(NL(HW('делим числитель и знаменатель на ' + I('x') + '<sup>2</sup>') + R(polyNode(B)) + ' = ' + I('x') + '<sup>2</sup>(' + I('x') + '<sup>2</sup> + ' + frac(R(nmul(a, a)), I('x') + '<sup>2</sup>') + (isVal(pp, 0) ? '' : OP(pp.p < 0n ? '−' : '+') + R(pp.p < 0n ? nneg(pp) : pp)) + ')'));
    const piece = (k, sg) => {                            // sg = −1: x² + a (u = x − a/x), sg = +1: x² − a (u = x + a/x)
      if (isVal(k, 0)) return;
      const s = sg < 0 ? nadd(pp, nmul(N(2), a)) : nsub(pp, nmul(N(2), a));
      const U = sg < 0 ? 'x − ' + ah + '/x' : 'x + ' + ah + '/x';
      const top = S(ADD([x2, MUL([N(sg < 0 ? -1 : 1), a])]));        // u·x = x² ∓ a
      const uH = '(' + I('x') + (sg < 0 ? ' − ' : ' + ') + xa + ')';
      pre.push(NL(R(S(ADD([x2, MUL([N(sg < 0 ? 1 : -1), a])])) ) + ': ' + I('x') + '<sup>2</sup> + ' + frac(R(nmul(a, a)), I('x') + '<sup>2</sup>') + ' = ' + uH + '<sup>2</sup> ' + (sg < 0 ? '+ ' : '− ') + R(nmul(N(2), a)) + ', d' + uH + ' = (1 ' + (sg < 0 ? '+ ' : '− ') + frac(ah, I('x') + '<sup>2</sup>') + ')d' + I('x') + ' ⇒ ∫' + frac('d' + I('u'), I('u') + '<sup>2</sup>' + (isVal(s, 0) ? '' : OP(s.p < 0n ? '−' : '+') + R(s.p < 0n ? nneg(s) : s))) + ', ' + I('u') + ' = ' + uH));
      let G;
      if (isVal(s, 0)) G = MUL([MONE, X, POW(top, MONE)]);
      else if (s.p > 0n) { const rs = sqrtN(s); G = MUL([POW(rs, MONE), FN('arctan', MUL([top, POW(MUL([rs, X]), MONE)]))]); }
      else { const rs = sqrtN(nneg(s)); G = MUL([POW(MUL([N(2), rs]), MONE), LNA(MUL([ADD([top, MUL([MONE, rs, X])]), POW(ADD([top, MUL([rs, X])]), MONE)]))]); }
      pre.push(NL('этот интеграл равен ' + R(S(G))));
      parts.push(MUL([k, G]));
    };
    if (!isVal(k1, 0) || !isVal(k2, 0)) pre.splice(1, 0, NL(R(polyNode(pTrim(even))) + ' = ' + (isVal(k1, 0) ? '' : R(k1) + DOT + par(R(S(ADD([x2, a]))))) + (isVal(k2, 0) ? '' : OP(k2.p < 0n ? '−' : '+') + R(k2.p < 0n ? nneg(k2) : k2) + DOT + par(R(S(ADD([x2, MUL([MONE, a])])))))));
    piece(k1, -1); piece(k2, 1);
    yield { m: 'biquad', pre, form: [Vl(ADD(parts))] };
  }
  // R(x)·T(x), R — неправильная дробь: выделяем целую часть
  function* mRatSplit(f) {
    if (f.t !== 'mul') return;
    const ratF = [], oth = [];
    f.a.forEach(g => { if (rat(g)) ratF.push(g); else oth.push(g); });
    if (!ratF.length || !oth.some(hasX)) return;
    const r = rat(mk(ratF)); if (!r || deg(r[1]) < 1) return;
    const T = mk(oth);
    const dv = deg(r[0]) >= deg(r[1]) ? pDivmod(r[0], r[1]) : null;
    if (dv && !pZero(dv.q)) {
      const form = [It(ONE, MUL([polyNode(dv.q), T]))]; if (!pZero(dv.r)) form.push(It(ONE, MUL([ratNode(dv.r, r[1]), T])));
      yield { m: 'ratsplit', trust: true, form, pre: [NL(HW('выделяем целую часть') + R(mk(ratF)) + ' = ' + R(polyNode(dv.q)) + (pZero(dv.r) ? '' : OP('+') + R(ratNode(dv.r, r[1]))))] };
    }
  }
  // ---------- тригонометрия ----------
  function trigMono(f) {                           // sinᵃ·cosᵇ (tg, ctg) с одним линейным аргументом → {a, b, L}
    const fs = []; (function fl(g) { if (g.t === 'mul') g.a.forEach(fl); else if (g.t === 'pow' && isNum(g.e) && !isInt(g.e) && g.b.t === 'mul') g.b.a.forEach(h => fl(h.t === 'pow' && isNum(h.e) ? POW(h.b, nmul(h.e, g.e)) : POW(h, g.e))); else fs.push(g); })(f); let L = null, a = ZERO, b = ZERO, c = ONE;
    for (const g of fs) {
      if (!hasX(g)) { if (!isNum(g)) return null; c = nmul(c, g); continue; }
      let base = g, e = ONE;
      if (g.t === 'pow' && isNum(g.e)) { base = g.b; e = g.e; }
      if (base.t !== 'fn' || !['sin', 'cos', 'tan', 'cot'].includes(base.f)) return null;
      if (L && key(L) !== key(base.u)) return null; L = base.u;
      if (base.f === 'sin') a = nadd(a, e); else if (base.f === 'cos') b = nadd(b, e);
      else if (base.f === 'tan') { a = nadd(a, e); b = nsub(b, e); } else { a = nsub(a, e); b = nadd(b, e); }
    }
    if (!L || !linear(L)) return null;
    return { a, b, L, c, lin: linear(L) };
  }
  const xlH = L => L.t === 'var' ? I('x') : par(R(L));
  function* mTrigOdd(f) {
    const m = trigMono(f); if (!m) return;
    if ((f.t === 'mul' ? f.a : [f]).some(g => { const q = g.t === 'pow' ? g.b : g; return q.t === 'fn' && (q.f === 'tan' || q.f === 'cot'); })) return;
    const { a, b, L, c, lin } = m, inv = S(MUL([c, POW(lin.a, MONE)])), U2 = ADD([ONE, MUL([MONE, POW(X, N(2))])]), xl = xlH(L);
    const odd = v => isInt(v) && (v.p % 2n !== 0n);
    const oddStep = (isCos) => {                    // isCos: нечётна степень cos ⇒ t = sin
      const e = isCos ? b : a, other = isCos ? a : b, k = ndiv(nsub(e, ONE), N(2));
      const F1 = isCos ? 'cos' : 'sin', F2 = isCos ? 'sin' : 'cos';
      const g = S(MUL([isCos ? ONE : MONE, inv, POW(X, other), POW(U2, k)]));
      const f1 = FN(F1, L), f2 = FN(F2, L);
      const mid = S(MUL([c, POW(f2, other), POW(ADD([ONE, MUL([MONE, POW(f2, N(2))])]), k), f1]));
      const pre0 = [];
      const pw = v => isVal(v, 1) ? '' : '<sup>' + R(v) + '</sup>';
      pre0.push(NL(HW('степень ' + (isCos ? 'косинуса' : 'синуса') + ' нечётная') + 'отделяем один множитель ' + F1 + ' ' + xl + (isVal(e, 1) ? '' : ' и выражаем остальное через ' + F2 + ':')));
      if (e.p < 0n) {
        const m1 = nneg(e), m2 = nadd(m1, ONE), kk = nneg(k);
        pre0.length = 0; pre0.push(NL(HW('степень ' + (isCos ? 'косинуса' : 'синуса') + ' нечётная') + 'умножаем числитель и знаменатель на ' + F1 + ' ' + xl + ':'));
        pre0.push(NL(frac('1', F1 + pw(m1) + xl) + ' = ' + frac(F1 + ' ' + xl, F1 + pw(m2) + xl) + ' = ' + frac(F1 + ' ' + xl, '(1 − ' + F2 + '<sup>2</sup>' + xl + ')' + pw(kk)) + ', так как ' + F1 + '<sup>2</sup>' + xl + ' = 1 − ' + F2 + '<sup>2</sup>' + xl));
      } else if (!isVal(e, 1)) pre0.push(NL(F1 + pw(e) + xl + ' = ' + F1 + pw(nsub(e, ONE)) + xl + DOT + F1 + ' ' + xl + (isVal(k, 1) ? '' : ' = (' + F1 + '<sup>2</sup>' + xl + ')' + pw(k) + DOT + F1 + ' ' + xl) + ' = (1 − ' + F2 + '<sup>2</sup>' + xl + ')' + pw(k) + DOT + F1 + ' ' + xl + ', так как ' + F1 + '<sup>2</sup>' + xl + ' = 1 − ' + F2 + '<sup>2</sup>' + xl));
      pre0.push(NL(F1 + ' ' + xl + ' d' + I('x') + ' = ' + (isCos ? '' : '−') + (isVal(lin.a, 1) ? '' : frac('1', R(lin.a))) + 'd(' + F2 + ' ' + xl + '), так как (' + F2 + ' ' + xl + ')′ = ' + (isCos ? '' : '−') + (isVal(lin.a, 1) ? '' : R(lin.a)) + F1 + ' ' + xl));
      return subStep(f2, MUL([isCos ? lin.a : nneg(lin.a), f1]), g, { pre0, mid: isVal(e, 1) ? null : mid, form: [It(ONE, g)] });
    };
    { const od = []; if (odd(b)) od.push([true, nval(b)]); if (odd(a)) od.push([false, nval(a)]); od.sort((p, q) => (q[1] > 0) - (p[1] > 0) || Math.abs(p[1]) - Math.abs(q[1])); for (const o of od) yield oddStep(o[0]); }
    if (isInt(a) && isInt(b) && a.p >= 0n && b.p >= 0n && a.p + b.p > 0n && a.p % 2n === 0n && b.p % 2n === 0n) {
      const c2 = FN('cos', MUL([N(2), L]));
      const r = MUL([c, POW(MUL([HALF, ADD([ONE, MUL([MONE, c2])])]), N(Number(a.p) / 2)), POW(MUL([HALF, ADD([ONE, c2])]), N(Number(b.p) / 2))]);
      const e = S(expandAll(r)), fm = [], L2n = S(MUL([N(2), L])), L2 = L.t === 'var' ? '2' + I('x') : par(R(L2n));
      if (a.p) fm.push('sin<sup>2</sup>' + xl + ' = ' + frac('1 − cos ' + L2, '2'));
      if (b.p) fm.push('cos<sup>2</sup>' + xl + ' = ' + frac('1 + cos ' + L2, '2'));
      const c2s = FN('cos', L2n), hf = z => MUL([ADD([ONE, z]), POW(N(2), MONE)]);
      const fA = a.p ? POW(hf(MUL([MONE, c2s])), N(Number(a.p) / 2)) : null, fB = b.p ? POW(hf(c2s), N(Number(b.p) / 2)) : null;
      const mids = Number(a.p + b.p) > 2 ? [R(tidy(MUL([c].concat([fA, fB].filter(Boolean)))))] : [];
      yield { m: 'trig', trust: true, form: [It(ONE, e)], mids, pre: [NL(HW('понижение степени') + fm.join(', '))], post: mids.length ? [NL('раскрываем скобки')] : null };
    }
  }
  function* mTanPow(f) {                            // g·tgⁿ, n ≥ 2: tg² = 1/cos² − 1
    const fs = f.t === 'mul' ? f.a : [f];
    const i = fs.findIndex(g => g.t === 'pow' && g.b.t === 'fn' && (g.b.f === 'tan' || g.b.f === 'cot') && isInt(g.e) && g.e.p >= 2n && linear(g.b.u));
    if (i < 0) return;
    const g = fs[i], rest = fs.filter((_, j) => j !== i), n = Number(g.e.p), isT = g.b.f === 'tan', L = g.b.u;
    const low = n === 2 ? ONE : POW(g.b, N(n - 2)), sc = POW(FN(isT ? 'cos' : 'sin', L), N(-2));
    const xl = xlH(L);
    const midN = tidy(MUL(rest.concat([low, ADD([sc, MONE])]))), midT = midN.t === 'add' ? par(R(midN)) : R(midN);
    yield { m: 'tanpow', trust: true, mids: [midT], post: [NL('раскрываем скобки')], form: [It(ONE, MUL(rest.concat([low, sc]))), It(MONE, MUL(rest.concat([low])))],
      pre: [NL(HW('выражаем через ' + (isT ? 'cos' : 'sin')) + (isT ? 'tg' : 'ctg') + '<sup>2</sup>' + xl + ' = ' + frac('1', (isT ? 'cos' : 'sin') + '<sup>2</sup>' + xl) + ' − 1')] };
  }
  function* mTrigProd(f) {                          // произведение sin/cos разных аргументов → сумма
    if (f.t !== 'mul') return;
    const tr = f.a.filter(g => g.t === 'fn' && (g.f === 'sin' || g.f === 'cos') && linear(g.u));
    if (tr.length < 2) return;
    const oth = f.a.filter(g => !tr.includes(g));
    if (oth.some(hasX)) return;
    let [p, q] = tr; if (p.f === 'cos' && q.f === 'sin') [p, q] = [q, p];
    if (key(p.u) === key(q.u) && tr.length === 2) return;
    const A = p.u, B = q.u, s = S(ADD([A, B])), m = S(ADD([A, MUL([MONE, B])]));
    let r;
    if (p.f === 'sin' && q.f === 'cos') r = MUL([HALF, ADD([FN('sin', s), FN('sin', m)])]);
    else if (p.f === 'sin') r = MUL([HALF, ADD([FN('cos', m), MUL([MONE, FN('cos', s)])])]);
    else r = MUL([HALF, ADD([FN('cos', m), FN('cos', s)])]);
    const rest = tr.filter(g => g !== p && g !== q);
    const e = S(expandAll(MUL(oth.concat(rest, [r]))));
    const al = I('α'), bt = I('β');
    const fm = p.f === 'sin' && q.f === 'cos' ? 'sin ' + al + ' cos ' + bt + ' = ' + frac('1', '2') + '(sin(' + al + ' + ' + bt + ') + sin(' + al + ' − ' + bt + '))'
      : p.f === 'sin' ? 'sin ' + al + ' sin ' + bt + ' = ' + frac('1', '2') + '(cos(' + al + ' − ' + bt + ') − cos(' + al + ' + ' + bt + '))'
      : 'cos ' + al + ' cos ' + bt + ' = ' + frac('1', '2') + '(cos(' + al + ' − ' + bt + ') + cos(' + al + ' + ' + bt + '))';
    yield { m: 'trig', trust: true, form: [It(ONE, e)], pre: [NL(HW('произведение в сумму') + fm), NL('здесь ' + al + ' = ' + R(A) + ', ' + bt + ' = ' + R(B) + ': ' + al + ' + ' + bt + ' = ' + R(s) + ', ' + al + ' − ' + bt + ' = ' + R(m))] };
  }
  function trigArgs(f, out) {
    if (f.t === 'fn' && ['sin', 'cos', 'tan', 'cot'].includes(f.f)) { out.push(f.u); trigArgs(f.u, out); return out; }
    if (f.a) f.a.forEach(c => trigArgs(c, out)); if (f.b) { trigArgs(f.b, out); trigArgs(f.e, out); } if (f.u) trigArgs(f.u, out);
    return out;
  }
  function* mTrigNorm(f) {                          // кратные углы → один аргумент
    const args = trigArgs(f, []); if (args.length < 2) return;
    const ls = args.map(linear); if (ls.some(l => !l || !isVal(l.b, 0))) return;
    if (new Set(ls.map(l => key(l.a))).size < 2) return;
    let gp = 0n, gq = 1n; ls.forEach(l => { gp = gcd(gp, l.a.p); gq = blcm(gq, l.a.q); });
    const g = N(gp, gq), U = S(MUL([g, X])), used = new Set();
    const sn = FN('sin', U), cs = FN('cos', U);
    const sinK = k => k === 1 ? sn : k === 2 ? MUL([N(2), sn, cs]) : k === 3 ? ADD([MUL([N(3), sn]), MUL([N(-4), POW(sn, N(3))])]) : k === 4 ? MUL([N(4), sn, cs, ADD([POW(cs, N(2)), MUL([MONE, POW(sn, N(2))])])]) : null;
    const cosK = k => k === 1 ? cs : k === 2 ? ADD([POW(cs, N(2)), MUL([MONE, POW(sn, N(2))])]) : k === 3 ? ADD([MUL([N(4), POW(cs, N(3))]), MUL([N(-3), cs])]) : k === 4 ? ADD([MUL([N(8), POW(cs, N(4))]), MUL([N(-8), POW(cs, N(2))]), ONE]) : null;
    let bad = false;
    const w = n => {
      if (!hasX(n)) return n;
      if (n.t === 'fn' && ['sin', 'cos', 'tan', 'cot'].includes(n.f)) {
        const k0 = ndiv(linear(n.u).a, g); if (!isInt(k0)) { bad = true; return n; }
        const k = Number(k0.p); if (k < 1 || k > 4) { bad = true; return n; }
        if (k > 1) used.add(n.f + k);
        const s = sinK(k), c = cosK(k);
        return n.f === 'sin' ? s : n.f === 'cos' ? c : n.f === 'tan' ? MUL([s, POW(c, MONE)]) : MUL([c, POW(s, MONE)]);
      }
      if (n.t === 'add') return ADD(n.a.map(w)); if (n.t === 'mul') return MUL(n.a.map(w));
      if (n.t === 'pow') return POW(w(n.b), w(n.e)); if (n.t === 'fn') return FN(n.f, w(n.u));
      return n;
    };
    const r = S(w(f)); if (bad || !used.size) return;
    const uh = U.t === 'var' ? I('x') : par(R(U));
    const FM = { sin2: 'sin 2α = 2 sin α cos α', cos2: 'cos 2α = cos²α − sin²α', sin3: 'sin 3α = 3 sin α − 4 sin³α', cos3: 'cos 3α = 4cos³α − 3cos α', sin4: 'sin 4α = 2 sin 2α cos 2α', cos4: 'cos 4α = 8cos⁴α − 8cos²α + 1', tan2: 'tg 2α = 2 sin α cos α/(cos²α − sin²α)', cot2: 'ctg 2α = (cos²α − sin²α)/(2 sin α cos α)' };
    yield { m: 'trig', trust: true, form: [It(ONE, r)], pre: [NL(HW('приводим к одному аргументу') + [...used].map(k => FM[k] || k).join(', ') + ' (α = ' + uh + ')')] };
  }
  function* mTrigLin(f) {                           // многочлен/экспонента × степени sin, cos → линеаризуем
    if (f.t !== 'mul') return;
    const tr = f.a.filter(g => (g.t === 'fn' && (g.f === 'sin' || g.f === 'cos') && linear(g.u)) || (g.t === 'pow' && g.b.t === 'fn' && (g.b.f === 'sin' || g.b.f === 'cos') && linear(g.b.u) && isInt(g.e) && g.e.p > 1n && g.e.p < 7n));
    const oth = f.a.filter(g => !tr.includes(g));
    if (!tr.length) return;
    if (!oth.some(hasX) && new Set(tr.map(g => key(g.t === 'pow' ? g.b.u : g.u))).size < 2) return;
    if (tr.length === 1 && tr[0].t === 'fn') return;
    // степени → понижение, произведения → суммы
    let e = ONE;
    for (const g of tr) {
      let piece;
      if (g.t === 'fn') piece = g;
      else {
        const c2 = FN('cos', MUL([N(2), g.b.u])), n = Number(g.e.p), half = MUL([HALF, ADD([ONE, MUL([g.b.f === 'sin' ? MONE : ONE, c2])])]);
        piece = n % 2 === 0 ? POW(half, N(n / 2)) : MUL([g.b, POW(half, N((n - 1) / 2))]);
      }
      e = S(expandAll(MUL([e, piece])));
    }
    // произведения sin·cos в каждом слагаемом → суммы (до 3 раз)
    for (let it = 0; it < 4; it++) {
      const ts = e.t === 'add' ? e.a : [e]; let changed = false;
      const out = ts.map(t => {
        const fs = t.t === 'mul' ? t.a : [t];
        const tri = fs.filter(q => q.t === 'fn' && (q.f === 'sin' || q.f === 'cos'));
        const pw = fs.find(q => q.t === 'pow' && q.b.t === 'fn' && (q.b.f === 'sin' || q.b.f === 'cos') && isInt(q.e) && q.e.p > 1n);
        if (pw) { changed = true; const c2 = FN('cos', MUL([N(2), pw.b.u])); const n = Number(pw.e.p); const half = MUL([HALF, ADD([ONE, MUL([pw.b.f === 'sin' ? MONE : ONE, c2])])]); return expandAll(MUL(fs.filter(q => q !== pw).concat([n % 2 === 0 ? POW(half, N(n / 2)) : MUL([pw.b, POW(half, N((n - 1) / 2))])]))); }
        if (tri.length < 2) return t;
        changed = true;
        let [p, q] = tri; if (p.f === 'cos' && q.f === 'sin') [p, q] = [q, p];
        const s = S(ADD([p.u, q.u])), m = S(ADD([p.u, MUL([MONE, q.u])]));
        const r = p.f === 'sin' && q.f === 'cos' ? MUL([HALF, ADD([FN('sin', s), FN('sin', m)])]) : p.f === 'sin' ? MUL([HALF, ADD([FN('cos', m), MUL([MONE, FN('cos', s)])])]) : MUL([HALF, ADD([FN('cos', m), FN('cos', s)])]);
        return expandAll(MUL(fs.filter(z => z !== p && z !== q).concat([r])));
      });
      e = S(ADD(out)); if (!changed) break;
    }
    e = S(expandAll(MUL(oth.concat([e]))));
    if (key(e) === key(f)) return;
    yield { m: 'trig', trust: true, form: [It(ONE, e)], pre: [NL(HW('понижаем степени и переводим произведения в суммы') + 'sin<sup>2</sup>α = ' + frac('1 − cos 2α', '2') + ', cos<sup>2</sup>α = ' + frac('1 + cos 2α', '2'))] };
  }
  function* mTanSub(f) {                            // R(−sin, −cos) = R(sin, cos) ⇒ t = tg x
    const used = new Set(); let trig = false;
    // w → {n, d}: выражение через t и степень c = cos x (sin = t·c, cos = c, c² = 1/(1 + t²))
    const opc = ADD([ONE, POW(X, N(2))]);
    function w(n) {
      switch (n.t) {
        case 'var': throw 0;
        case 'num': case 'const': return { n, d: 0 };
        case 'fn':
          if (n.u.t !== 'var') throw 0; trig = true; used.add(n.f);
          if (n.f === 'sin') return { n: X, d: 1 }; if (n.f === 'cos') return { n: ONE, d: 1 };
          if (n.f === 'tan') return { n: X, d: 0 }; if (n.f === 'cot') return { n: POW(X, MONE), d: 0 };
          throw 0;
        case 'mul': { const ps = n.a.map(w); return { n: MUL(ps.map(p => p.n)), d: ps.reduce((a, p) => a + p.d, 0) }; }
        case 'pow': { if (hasX(n.e) || !isInt(n.e)) throw 0; const p = w(n.b), k = Number(n.e.p); return { n: POW(p.n, n.e), d: p.d * k }; }
        case 'add': {
          const ps = n.a.map(w), D = Math.max(...ps.map(p => p.d));
          if (ps.some(p => (D - p.d) % 2 !== 0)) throw 0;
          return { n: ADD(ps.map(p => p.d === D ? p.n : MUL([p.n, POW(opc, N((D - p.d) / 2))]))), d: D };
        }
        default: throw 0;
      }
    }
    let r0; try { r0 = w(f); } catch (e) { return; }
    if (!trig || (used.size === 1 && used.has('tan')) || r0.d % 2 !== 0) return;
    for (const x of [0.3, 0.7, 1.1, 2.3]) { const a = evalNode(f, x), b = evalNode(f, x + Math.PI); if (!isFinite(a) || !isFinite(b) || Math.abs(a - b) > 1e-9 * (1 + Math.abs(a))) return; }
    const g = S(MUL([r0.n, POW(opc, N(-r0.d / 2 - 1))]));
    const r = rat(g); if (!r) return;
    const kid = deg(r[1]) >= 1 ? S(ratNode(r[0], r[1])) : polyNode(r[0]);
    const tt = I('t'), t2 = tt + '<sup>2</sup>', fm = [];
    if (used.has('sin')) fm.push('sin<sup>2</sup>' + I('x') + ' = ' + frac(t2, '1 + ' + t2));
    if (used.has('cos') || used.has('sin')) fm.push('cos<sup>2</sup>' + I('x') + ' = ' + frac('1', '1 + ' + t2));
    fm.push('d' + I('x') + ' = ' + frac('d' + tt, '1 + ' + t2));
    let rawH = null;
    try {
      const wr = n => {
        if (!hasX(n)) return n;
        if (n.t === 'pow' && n.b.t === 'fn' && isInt(n.e) && n.e.p % 2n === 0n && (n.b.f === 'sin' || n.b.f === 'cos')) return POW(MUL([n.b.f === 'sin' ? POW(X, N(2)) : ONE, POW(opc, MONE)]), N(n.e.p / 2n));
        if (n.t === 'fn' && n.f === 'tan') return X; if (n.t === 'fn' && n.f === 'cot') return POW(X, MONE);
        if (n.t === 'add') return ADD(n.a.map(wr)); if (n.t === 'mul') return MUL(n.a.map(wr)); if (n.t === 'pow') return POW(wr(n.b), n.e);
        throw 0;
      };
      rawH = rawT(MUL([wr(f), POW(opc, MONE)]));
    } catch (e) { rawH = null; fm.unshift('sin ' + I('x') + ' = tg ' + I('x') + '·cos ' + I('x') + ' = ' + tt + '·cos ' + I('x')); }
    yield subStep(FN('tan', X), POW(FN('cos', X), N(-2)), kid, { rawH, rawNote: 'упрощаем: умножаем числитель и знаменатель на степень (1 + ' + tt + '<sup>2</sup>) и сокращаем', pre0: [NL(HW('замена ' + tt + ' = tg ' + I('x')) + 'функция не меняется при sin ' + I('x') + ' → −sin ' + I('x') + ', cos ' + I('x') + ' → −cos ' + I('x')), NL(fm.join(', '))], nodu: true });
  }
  function* mWeier(f) {
    let trig = false; const uses = new Set();
    function w(n) {
      switch (n.t) {
        case 'var': throw 0;
        case 'add': return ADD(n.a.map(w)); case 'mul': return MUL(n.a.map(w));
        case 'pow': if (hasX(n.e)) throw 0; return POW(w(n.b), n.e);
        case 'fn': {
          if (n.u.t !== 'var') throw 0; trig = true; uses.add(n.f);
          const t2 = POW(X, N(2)), den = POW(ADD([ONE, t2]), MONE), om = ADD([ONE, MUL([MONE, t2])]);
          if (n.f === 'sin') return MUL([N(2), X, den]); if (n.f === 'cos') return MUL([om, den]);
          if (n.f === 'tan') return MUL([N(2), X, POW(om, MONE)]); if (n.f === 'cot') return MUL([om, POW(MUL([N(2), X]), MONE)]);
          throw 0;
        }
        default: return n;
      }
    }
    let g; try { g = w(f); } catch (e) { return; }
    if (!trig) return;
    const rawH = rawT(MUL([g, frac0(N(2), ADD([ONE, POW(X, N(2))]))]));
    g = MUL([g, N(2), POW(ADD([ONE, POW(X, N(2))]), MONE)]);
    const r = rat(g); if (!r) return;
    const kid = deg(r[1]) >= 1 ? S(ratNode(r[0], r[1])) : polyNode(r[0]);
    const tt = I('t'), t2 = tt + '<sup>2</sup>', fm = [];
    if (uses.has('sin')) fm.push('sin ' + I('x') + ' = ' + frac('2' + tt, '1 + ' + t2));
    if (uses.has('cos')) fm.push('cos ' + I('x') + ' = ' + frac('1 − ' + t2, '1 + ' + t2));
    if (uses.has('tan')) fm.push('tg ' + I('x') + ' = ' + frac('2' + tt, '1 − ' + t2));
    if (uses.has('cot')) fm.push('ctg ' + I('x') + ' = ' + frac('1 − ' + t2, '2' + tt));
    fm.push('d' + I('x') + ' = ' + frac('2d' + tt, '1 + ' + t2));
    let rawEx = null;
    try {
      const fs = f.t === 'mul' ? f.a : [f], Dn = fs.find(q => q.t === 'pow' && isVal(q.e, -1) && q.b.t === 'add');
      if (Dn && fs.length <= 2) {
        const opc = ADD([ONE, POW(X, N(2))]), rr = rat(MUL([opc, w(Dn.b)]));
        if (rr && deg(rr[1]) === 0) { const Pn = polyNode(pScale(rr[0], ndiv(ONE, rr[1][0]))), numC = fs.length === 2 ? fs.find(q => q !== Dn) : ONE;
          rawEx = [NL('умножаем числитель и знаменатель на (1 + ' + I('t') + '<sup>2</sup>): (1 + ' + I('t') + '<sup>2</sup>)·(' + R(replaceKey(w(Dn.b), 'x', T_)) + ') = ' + tH(Pn)),
            NL('получаем ' + frac(rawT(MUL([N(2), w(numC)])), tH(Pn)) + (!hasX(numC) && frac(rawT(MUL([N(2), w(numC)])), tH(Pn)) === tH(kid) ? '' : (hasX(numC) ? ', умножаем числитель и знаменатель на (1 + ' + I('t') + '<sup>2</sup>): ' : ' = ') + tH(kid)))]; }
      }
    } catch (e) { rawEx = null; }
    yield subStep(FN('tan', MUL([HALF, X])), ONE, kid, { rawH, rawEx, pre0: [NL(HW('универсальная тригонометрическая подстановка') + tt + ' = tg ' + frac(I('x'), '2')), NL(fm.join(', '))], nodu: true });
  }
  const frac0 = (a, b) => MUL([a, POW(b, MONE)]);
  function* mTanRewrite(f) {                        // tg → sin/cos, ctg → cos/sin
    let any = false;
    const w = n => { if (n.t === 'fn' && (n.f === 'tan' || n.f === 'cot')) { any = true; const s = FN('sin', n.u), c = FN('cos', n.u); return n.f === 'tan' ? MUL([s, POW(c, MONE)]) : MUL([c, POW(s, MONE)]); }
      if (n.t === 'add') return ADD(n.a.map(w)); if (n.t === 'mul') return MUL(n.a.map(w)); if (n.t === 'pow') return POW(w(n.b), w(n.e)); if (n.t === 'fn') return FN(n.f, w(n.u)); return n; };
    const r = S(w(f)); if (!any || key(r) === key(f)) return;
    yield { m: 'rw', trust: true, form: [It(ONE, r)], pre: [NL('tg α = ' + frac('sin α', 'cos α') + ', ctg α = ' + frac('cos α', 'sin α'))] };
  }
  // ---------- гиперболические, показательные, логарифм ----------
  function* mHyp(f) {
    let any = false, used = new Set();
    const w = n => {
      if (n.t === 'fn' && ['sinh', 'cosh', 'tanh'].includes(n.f)) {
        any = true; used.add(n.f); const ep = FN('exp', n.u), em = FN('exp', MUL([MONE, n.u]));
        if (n.f === 'sinh') return MUL([HALF, ADD([ep, MUL([MONE, em])])]);
        if (n.f === 'cosh') return MUL([HALF, ADD([ep, em])]);
        return MUL([ADD([ep, MUL([MONE, em])]), POW(ADD([ep, em]), MONE)]);
      }
      if (n.t === 'add') return ADD(n.a.map(w)); if (n.t === 'mul') return MUL(n.a.map(w)); if (n.t === 'pow') return POW(w(n.b), w(n.e)); if (n.t === 'fn') return FN(n.f, w(n.u)); return n;
    };
    const r = S(w(f)); if (!any) return;
    let e = r; try { const ee = S(expandAll(r)); if (size(ee) < size(r) * 3) e = ee; } catch (er) {}
    const fm = []; if (used.has('sinh')) fm.push('sh α = ' + frac('e<sup>α</sup> − e<sup>−α</sup>', '2')); if (used.has('cosh')) fm.push('ch α = ' + frac('e<sup>α</sup> + e<sup>−α</sup>', '2')); if (used.has('tanh')) fm.push('th α = ' + frac('sh α', 'ch α'));
    yield { m: 'rw', trust: true, form: [It(ONE, e)], pre: [NL(HW('по определению') + fm.join(', '))] };
  }
  function* mExpProd(f) {                           // Π aᵢ^(kᵢx + bᵢ): ∫ = f/(Σ kᵢ ln aᵢ)
    const fs = f.t === 'mul' ? f.a : [f]; let L = [], cst = [];
    for (const g of fs) {
      if (!hasX(g)) { cst.push(g); continue; }
      if (g.t === 'fn' && g.f === 'exp') { const l = linear(g.u); if (!l) return; L.push(l.a); continue; }
      if (g.t === 'pow' && !hasX(g.b)) { const l = linear(g.e); if (!l) return; L.push(MUL([l.a, FN('ln', g.b)])); continue; }
      if (g.t === 'pow' && g.b.t === 'pow' && !hasX(g.b.b) && isNum(g.e)) { const l = linear(g.b.e); if (!l) return; L.push(MUL([g.e, l.a, FN('ln', g.b.b)])); continue; }
      if (g.t === 'pow' && g.b.t === 'fn' && g.b.f === 'exp' && isNum(g.e)) { const l = linear(g.b.u); if (!l) return; L.push(MUL([g.e, l.a])); continue; }
      return;
    }
    if (L.length < 2 && !(L.length === 1 && fs.some(g => g.t === 'pow' && hasX(g) && (g.b.t === 'pow' || g.b.t === 'fn')))) return;
    const Ln = S(ADD(L)); if (isVal(Ln, 0)) return;
    yield { m: 'expprod', pre: [NL(HW('степени с одинаковым показателем') + I('a') + '<sup>' + I('x') + '</sup>' + I('b') + '<sup>' + I('x') + '</sup> = (' + I('ab') + ')<sup>' + I('x') + '</sup>, ∫' + I('c') + '<sup>' + I('x') + '</sup>d' + I('x') + ' = ' + frac(I('c') + '<sup>' + I('x') + '</sup>', 'ln ' + I('c')))], form: [Vl(MUL([f, POW(Ln, MONE)]))] };
  }
  function* mExpSub(f) {                            // R(e^(cx)) (и корни из таких выражений): t = e^(gx)
    const cs = [];
    try {
      (function sc(n) {
        if (!hasX(n)) return;
        if (n.t === 'fn' && n.f === 'exp') { const l = linear(n.u); if (!l || !isVal(l.b || ZERO, 0)) throw 0; cs.push(l.a); return; }
        if (n.t === 'pow') { if (!isNum(n.e)) throw 0; sc(n.b); return; }
        if (n.t === 'add' || n.t === 'mul') { n.a.forEach(sc); return; }
        throw 0;
      })(f);
    } catch (e) { return; }
    if (!cs.length) return;
    let gp = 0n, gq = 1n; cs.forEach(c => { gp = gcd(gp, c.p); gq = blcm(gq, c.q); });
    const gN = N(gp, gq);
    const w = n => !hasX(n) ? n : n.t === 'fn' ? POW(X, ndiv(linear(n.u).a, gN)) : n.t === 'pow' ? POW(w(n.b), n.e) : n.t === 'add' ? ADD(n.a.map(w)) : MUL(n.a.map(w));
    const rawH = rawT(MUL([w(f), POW(tidy(MUL([gN, X])), MONE)]));
    let g = S(MUL([w(f), POW(MUL([gN, X]), MONE)]));
    if (key(g) === key(f)) return;
    { const rg = rat(g); if (rg) g = deg(rg[1]) >= 1 ? S(ratNode(rg[0], rg[1])) : polyNode(rg[0]); }
    const back = FN('exp', S(MUL([gN, X]))), tt = I('t');
    yield subStep(back, MUL([gN, back]), g, { pre0: [NL(HW('замена') + tt + ' = ' + R(back) + ', ' + I('x') + ' = ' + (isVal(gN, 1) ? '' : frac('1', R(gN))) + 'ln ' + tt + ', d' + I('x') + ' = ' + frac('d' + tt, (isVal(gN, 1) ? '' : R(gN)) + tt))], rawH, rawNote: 'упрощаем', nodu: true });
  }
  function* mLnSub(f) {                             // t = ln x: x = eᵗ
    const lnx = FN('ln', X); let has = false;
    (function sc(n) { if (n.t === 'fn' && n.f === 'ln' && n.u.t === 'var') has = true; if (n.a) n.a.forEach(sc); if (n.b) { sc(n.b); sc(n.e); } if (n.u) sc(n.u); })(f);
    if (!has) return;
    let q = replaceKey(f, key(lnx), T_);
    q = replaceKey(q, 'x', FN('exp', T_));
    q = S(MUL([q, FN('exp', T_)]));
    if (hasX(q)) return;
    const g = S(tToX(q)); if (key(g) === key(f)) return;
    yield subStep(lnx, POW(X, MONE), g, { pre0: [NL(HW('замена') + I('t') + ' = ln ' + I('x') + ', ' + I('x') + ' = e<sup>' + I('t') + '</sup>, d' + I('x') + ' = e<sup>' + I('t') + '</sup>d' + I('t'))], nodu: true, dom: [X] });
  }
  // ---------- иррациональности ----------
  function* mRootSub(f) {                           // R(x, x^(1/q)…): x = t^N
    let L = 1n, fr = false;
    try {
      (function sc(n) {
        if (!hasX(n) || n.t === 'var') return;
        if (n.t === 'pow' && n.b.t === 'var' && isNum(n.e)) { if (n.e.q !== 1n) { fr = true; L = blcm(L, n.e.q); } return; }
        if (n.t === 'pow') { if (!isNum(n.e)) throw 0; sc(n.b); return; }
        if (n.t === 'add' || n.t === 'mul') { n.a.forEach(sc); return; }
        if (n.t === 'fn' && n.f !== 'abs') { sc(n.u); return; }
        throw 0;
      })(f);
    } catch (e) { return; }
    if (!fr || L > 24n) return;
    const NN = N(L);
    const w = n => !hasX(n) ? n : n.t === 'var' ? POW(X, NN) : n.t === 'pow' && n.b.t === 'var' ? POW(X, nmul(n.e, NN)) : n.t === 'pow' ? POW(w(n.b), n.e) : n.t === 'fn' ? FN(n.f, w(n.u)) : n.t === 'add' ? ADD(n.a.map(w)) : MUL(n.a.map(w));
    const g = S(MUL([w(f), NN, POW(X, N(L - 1n))]));
    const tt = I('t'), back = POW(X, N(1n, L));
    yield subStep(back, ONE, g, { pre0: [NL(HW('избавляемся от корней') + I('x') + ' = ' + tt + '<sup>' + L + '</sup>, d' + I('x') + ' = ' + L + tt + (L - 1n === 1n ? '' : '<sup>' + (L - 1n) + '</sup>') + 'd' + tt + ', ' + tt + ' = ' + R(back))], rawH: rawT(MUL([NN, POW(X, N(L - 1n)), w(f)])), rawNote: 'упрощаем', nodu: true, dom: [X] });
  }
  function* mFracRoot(f) {                          // R(x, ((αx+β)/(γx+δ))^(k/s)): t = (…)^(1/s)
    const pows = []; let bad = false;
    (function sc(n) {
      if (bad || !hasX(n) || n.t === 'var') return;
      if (n.t === 'pow' && isNum(n.e) && n.e.q > 1n) { pows.push(n); return; }
      if (n.t === 'pow') { if (!isInt(n.e)) { bad = true; return; } sc(n.b); return; }
      if (n.t === 'add' || n.t === 'mul') { n.a.forEach(sc); return; }
      if (n.t === 'fn' && n.f !== 'abs') { sc(n.u); return; }
      bad = true;
    })(f);
    if (bad || !pows.length) return;
    const B = pows[0].b, r = rat(B); if (!r || deg(r[0]) > 1 || deg(r[1]) > 1) return;
    if (pows.some(p => { const q = rat(p.b); return !q || !(pZero(pAdd(pMul(q[0], r[1]), pScale(pMul(r[0], q[1]), MONE)))); })) return;
    const linCase = deg(r[1]) === 0;
    if (linCase && deg(r[0]) !== 1) return;
    if (linCase && B.t === 'var') return;                      // x^(1/q) — mRootSub
    let al, be, de, xt;
    let s = 1n; pows.forEach(p => { s = blcm(s, p.e.q); });
    if (s > 12n) return;
    const sN = N(s), TS = POW(X, sN);
    if (linCase) { const c = r[0], q0 = r[1][0]; al = ndiv(c[1], q0); be = ndiv(c[0], q0); xt = S(MUL([POW(al, MONE), ADD([TS, nneg(be)])])); }
    else { al = r[0][1] || ZERO; be = r[0][0]; de = r[1][0]; if (isVal(nsub(nmul(al, de), be), 0)) return; xt = S(MUL([ADD([be, MUL([nneg(de), TS])]), POW(ADD([TS, nneg(al)]), MONE)])); }
    const toT = n => {                                         // корень из B → t^(k)
      const kk = pows.find(p => key(p) === key(n)); return kk ? POW(T_, nmul(kk.e, sN)) : null;
    };
    let q = f; pows.forEach(p => { q = replaceKey(q, key(p), POW(T_, nmul(p.e, sN))); });
    q = replaceKey(q, 'x', replaceKey(xt, 'x', T_));
    const g = S(MUL([tToX(q), Dv(xt)]));
    if (hasX(S(q)) && false) return;
    const rg = rat(g); const kid = rg && deg(rg[1]) >= 1 ? S(ratNode(rg[0], rg[1])) : rg ? polyNode(rg[0]) : g;
    const back = POW(B, N(1n, s)), tt = I('t'), rx = rat(xt), rdx = rat(Dv(xt));
    yield subStep(back, ONE, kid, { pre0: [NL(HW('замена') + tt + ' = ' + R(back)), NL('выражаем ' + I('x') + ': ' + tt + '<sup>' + s + '</sup> = ' + R(B) + (linCase ? '' : ' ⇒ ' + tt + '<sup>' + s + '</sup>' + par(R(polyNode(r[1]))) + ' = ' + R(polyNode(r[0])) + ' ⇒ ' + I('x') + '·' + par(tH(S(ADD([TS, nneg(al)])))) + ' = ' + tH(S(ADD([be, MUL([nneg(de), TS])])))) + ' ⇒ ' + I('x') + ' = ' + tH(ratNode(rx[0], rx[1]))),
      NL('d' + I('x') + ' = ' + par(tH(ratNode(rx[0], rx[1]))) + '′d' + tt + ' = ' + tH(ratNode(rdx[0], rdx[1])) + 'd' + tt)],
      rawH: (() => { let z = f; pows.forEach(p => { z = replaceKey(z, key(p), POW(T_, nmul(p.e, sN))); }); z = replaceKey(z, 'x', replaceKey(ratNode(rx[0], rx[1]), 'x', T_)); return rawT(MUL([z, replaceKey(ratNode(rdx[0], rdx[1]), 'x', T_)])); })(), rawNote: 'упрощаем', nodu: true, keepT: !linCase });
  }
  function* mCheb(f) {
    const h0 = HOW; HOW = null; let st = null;
    // повторяем разбор из tryCheb, но без интегрирования
    const fs = f.t === 'mul' ? f.a : [f]; let c = ONE, m = ZERO, bin = null;
    for (const g of fs) {
      if (!hasX(g)) { if (!isNum(g)) { HOW = h0; return; } c = nmul(c, g); continue; }
      const mo = monoX(g); if (mo) { c = nmul(c, mo.c); m = nadd(m, mo.e); continue; }
      if (!bin && g.t === 'pow' && isNum(g.e) && g.b.t === 'add' && g.b.a.length === 2) {
        const cn = g.b.a.find(z => !hasX(z)), mt = g.b.a.find(hasX), m2 = mt && monoX(mt);
        if (cn && isNum(cn) && m2 && !isVal(m2.e, 0)) { bin = { a: cn, b: m2.c, n: m2.e, p: g.e }; continue; }
      }
      HOW = h0; return;
    }
    HOW = h0;
    if (!bin) return;
    const { a, b, n, p } = bin;
    if (isInt(p) && isInt(m) && isInt(n)) return;
    const k = ndiv(nadd(m, ONE), n), tt = I('t');
    let g, back, cas, more = [];
    if (isInt(p)) {
      const L = blcm(m.q, n.q), NN = N(L);
      g = MUL([c, POW(X, nmul(m, NN)), POW(ADD([a, MUL([b, POW(X, nmul(n, NN))])]), p), NN, POW(X, N(L - 1n))]);
      back = POW(X, N(1n, L));
      cas = NL(I('p') + ' = ' + R(p) + ' ∈ ℤ ⇒ ' + I('x') + ' = ' + tt + '<sup>' + L + '</sup> (' + tt + ' = ' + R(back) + ')');
    } else {
      let mm = m, nn = n, aa = a, bb = b, ok = isInt(k), j = null;
      if (!ok) { j = nadd(k, p); if (!isInt(j)) return; mm = nadd(m, nmul(n, p)); nn = nneg(n); aa = b; bb = a; }
      const kk = ndiv(nadd(mm, ONE), nn), s = p.q, sN = N(s);
      if (!isInt(kk)) return;
      const u = MUL([POW(bb, MONE), ADD([POW(X, sN), nneg(aa)])]);
      g = MUL([c, POW(nn, MONE), POW(S(u), nadd(kk, MONE)), POW(X, nadd(nmul(p, sN), N(s - 1n))), sN, POW(bb, MONE)]);
      back = POW(ADD([aa, MUL([bb, POW(X, nn)])]), N(1n, s));
      cas = NL((ok ? frac(I('m') + ' + 1', I('n')) + ' = ' + R(k) : frac(I('m') + ' + 1', I('n')) + ' + ' + I('p') + ' = ' + R(j)) + ' ∈ ℤ ⇒ ' + tt + ' = ' + R(back));
      const xn = R(POW(X, nn)), uH = tH(S(u));
      if (!ok) more.push(NL('выносим ' + R(POW(X, n)) + ' из скобки: получаем ' + R(S(POW(X, mm))) + '(' + R(S(ADD([aa, MUL([bb, POW(X, nn)])]))) + ')<sup>' + R(p) + '</sup>'));
      more.push(NL('тогда ' + xn + ' = ' + uH + ', дифференцируем: ' + R(S(MUL([nn, POW(X, nsub(nn, ONE))]))) + 'd' + I('x') + ' = ' + tH(S(Dv(S(u)))) + 'd' + tt));
      { const pw = e => isVal(e, 0) ? '' : R(S(POW(X, e))) + ' ', q = nsub(nn, ONE), kq = nsub(kk, ONE), dd = MUL([sN, POW(nn, MONE), POW(bb, MONE), POW(X, N(s - 1n))]);
        const dh = splitSign(S(dd)).neg ? par(tH(S(dd))) : tH(S(dd)), up = isVal(kq, 1) ? xn : par(xn) + '<sup>' + R(kq) + '</sup>', uq = isVal(kq, 1) ? par(uH) : par(uH) + '<sup>' + R(kq) + '</sup>';
        more.push(NL((isVal(kq, 0) ? pw(q) + 'd' + I('x') : pw(mm) + 'd' + I('x') + ' = ' + up + DOT + pw(q) + 'd' + I('x') + ' = ' + uq + DOT + dh + ' d' + tt) + (isVal(kq, 0) ? ' = ' + tH(S(dd)) + ' d' + tt : '') + ', ' + R(POW(ADD([aa, MUL([bb, POW(X, nn)])]), p)) + ' = ' + tH(POW(X, nmul(p, sN))))); }
    }
    const gRaw = g; g = S(g); const rg = rat(g); if (!rg) return;
    const kid = deg(rg[1]) >= 1 ? S(ratNode(rg[0], rg[1])) : polyNode(rg[0]);
    yield subStep(back, ONE, kid, { pre0: [NL(HW('дифференциальный бином (подстановки Чебышёва)') + I('x') + '<sup><i>m</i></sup>(' + I('a') + ' + ' + I('b') + I('x') + '<sup><i>n</i></sup>)<sup><i>p</i></sup>: ' + I('m') + ' = ' + R(m) + ', ' + I('n') + ' = ' + R(n) + ', ' + I('p') + ' = ' + R(p)), cas].concat(more), rawH: rawT(gRaw), rawNote: 'упрощаем', nodu: true, dom: [X] });
  }
  function sqrtOf(f) {                              // единственный корень вида Q^(k/2), Q — квадратный (или линейный)
    let Q = null, bad = false;
    (function sc(n) {
      if (bad || !hasX(n) || n.t === 'var') return;
      if (n.t === 'pow' && isNum(n.e) && n.e.q === 2n) { const c = polyCoeffs(n.b); if (!c || deg(c) < 1 || deg(c) > 2) { bad = true; return; } if (Q && key(polyNode(Q)) !== key(polyNode(c))) { bad = true; return; } Q = c; return; }
      if (n.t === 'pow') { if (!isInt(n.e)) { bad = true; return; } sc(n.b); return; }
      if (n.t === 'add' || n.t === 'mul') { n.a.forEach(sc); return; }
      bad = true;
    })(f);
    return bad ? null : Q;
  }
  function ostroNeg(P, Q, m) {                     // ∫P/Q^(m+1/2) = V/Q^(m−1/2) + λ∫dx/√Q
    const Dv = Math.max(deg(P) - 1, 2 * m - 1), dQ = polyDer(Q), cols = [];
    const mon = i => Array.from({ length: i + 1 }, (_, k) => k === i ? ONE : ZERO);
    for (let j = 0; j <= Dv; j++) { const dv = j ? pScale(mon(j - 1), N(j)) : [ZERO]; cols.push(pAdd(pMul(dv, Q), pScale(pMul(mon(j), dQ), N(-(2 * m - 1), 2)))); }
    cols.push(pPow(Q, m));
    const n = Dv + 2, M = []; for (let i = 0; i < n; i++) M.push(cols.map(c => c[i] || ZERO));
    const sol = gauss(M, Array.from({ length: n }, (_, i) => P[i] || ZERO)); if (!sol) return null;
    // проверка: всё ли уравнения (старшие степени) выполнены
    const V = pTrim(sol.slice(0, Dv + 1)), lam = sol[Dv + 1];
    const lhs = pAdd(pAdd(pMul(polyDer(V), Q), pScale(pMul(V, dQ), N(-(2 * m - 1), 2))), pScale(pPow(Q, m), lam));
    if (!pZero(pAdd(lhs, pScale(P, MONE)))) return null;
    return { V, lam };
  }
  function* mAlgebraic(f) {                         // P/√Q, P·√Q — метод неопределённых коэффициентов
    const fs = f.t === 'mul' ? f.a : [f]; let half = null; const polys = [];
    for (const g of fs) {
      if (!hasX(g)) { polys.push(g); continue; }
      if (!half && g.t === 'pow' && isNum(g.e) && g.e.q === 2n) { const c = polyCoeffs(g.b); if (c && deg(c) === 2) { half = { c, e: g.e }; continue; } }
      if (polyCoeffs(g)) polys.push(g); else return;
    }
    if (!half) return;
    let P = polyCoeffs(mk(polys)); if (!P) return;
    const Q = half.c;
    if (half.e.p < -1n) {
      const m = Number((-half.e.p - 1n) / 2n), o = ostroNeg(P, Q, m); if (!o) return;
      const Qn = polyNode(Q), pw = N(2 * m - 1, 2);
      const form = [Vl(MUL([polyNode(o.V), POW(Qn, nneg(pw))]))]; if (!isVal(o.lam, 0)) form.push(It(o.lam, POW(Qn, N(-1, 2))));
      const Qh = '(' + R(Qn) + ')';
      yield { m: 'ostro', form, pre: [NL(HW('метод неопределённых коэффициентов') + '∫' + frac(I('P') + '(' + I('x') + ')', Qh + '<sup>' + R(half.e.p < 0n ? N(-half.e.p, 2) : half.e) + '</sup>') + 'd' + I('x') + ' = ' + frac(I('V') + '(' + I('x') + ')', Qh + '<sup>' + R(pw) + '</sup>') + ' + λ∫' + frac('d' + I('x'), '√' + Qh)),
        ...(() => {
          const n = Math.max(deg(P) - 1, 2 * m - 1), dQ = polyDer(Q), al = 'abcdfghkmp'.split('').slice(0, n + 1), cols = [];
          for (let k = n; k >= 0; k--) { const xk = Array.from({ length: k + 1 }, (_, i) => i === k ? ONE : ZERO), dk = k ? pScale(xk.slice(1), N(k)) : [ZERO]; cols.push(pAdd(pMul(dk, Q), pScale(pMul(xk, dQ), N(-(2 * m - 1), 2)))); }
          cols.push(pPow(Q, m));
          return [NL('ищем ' + I('V') + ' = ' + signed(al.map((L, i) => ({ neg: false, h: I(L) + (n - i === 0 ? '' : xpH(n - i)) }))) + ', ' + I('Q') + ' = ' + R(Qn)),
            NL('дифференцируем и умножаем на ' + I('Q') + '<sup>' + R(N(-half.e.p, 2)) + '</sup>: ' + I('P') + ' = ' + I('V') + '′' + I('Q') + ' − ' + (m === 1 ? frac('1', '2') : R(pw)) + I('VQ') + '′ + λ' + I('Q') + (m > 1 ? '<sup>' + m + '</sup>' : '')),
            NL('приравниваем коэффициенты: ' + sysLines(cols, al.concat(['λ']), P)),
            NL('отсюда ' + al.map((L, i) => I(L) + ' = ' + R(o.V[n - i] || ZERO)).join(', ') + ', λ = ' + R(o.lam))];
        })()] };
      return;
    }
    if (half.e.p > 0n) P = pMul(P, pPow(Q, Number((half.e.p + 1n) / 2n)));
    if (deg(P) < 1 || (deg(P) === 1 && half.e.p === -1n)) return;
    const o = ostro(P, Q, 0); if (!o) return;
    const sq = POW(polyNode(Q), HALF);
    const pre = [];
    if (half.e.p === 1n) pre.push(NL(R(f) + ' = ' + frac(R(S(MUL([mk(polys), polyNode(Q)]))), R(sq))));
    pre.push(NL(HW('метод неопределённых коэффициентов') + '∫' + frac(I('P') + '<sub><i>n</i></sub>(' + I('x') + ')', '√' + I('Q')) + 'd' + I('x') + ' = ' + I('U') + '<sub><i>n</i>−1</sub>(' + I('x') + ')√' + I('Q') + ' + λ∫' + frac('d' + I('x'), '√' + I('Q'))));
    {
      const n = deg(P), dQ = polyDer(Q), al = 'abcdfghkmp'.split('').slice(0, n), cols = [];
      for (let k = n - 1; k >= 0; k--) { const xk = Array.from({ length: k + 1 }, (_, i) => i === k ? ONE : ZERO), dk = k ? pScale(xk.slice(1), N(k)) : [ZERO]; cols.push(pAdd(pMul(dk, Q), pScale(pMul(xk, dQ), HALF))); }
      cols.push([ONE]);
      const UH = signed(al.map((L, i) => ({ neg: false, h: I(L) + (n - 1 - i === 0 ? '' : xpH(n - 1 - i)) })));
      pre.push(NL('у нас ' + I('Q') + ' = ' + R(polyNode(Q)) + ', ' + I('P') + ' = ' + R(polyNode(P)) + ' степени ' + n + ' ⇒ ' + I('U') + ' = ' + UH));
      pre.push(NL('дифференцируем обе части: ' + frac(I('P'), '√' + I('Q')) + ' = ' + I('U') + '′√' + I('Q') + ' + ' + I('U') + DOT + frac(I('Q') + '′', '2√' + I('Q')) + ' + ' + frac('λ', '√' + I('Q')) + ', умножаем на √' + I('Q') + ': ' + I('P') + ' = ' + I('U') + '′' + I('Q') + ' + ' + frac('1', '2') + I('UQ') + '′ + λ'));
      pre.push(NL('приравниваем коэффициенты при степенях ' + I('x') + ': ' + sysLines(cols, al.concat(['λ']), P)));
      pre.push(NL('отсюда ' + al.map((L, i) => I(L) + ' = ' + R(o.U[n - 1 - i] || ZERO)).join(', ') + ', λ = ' + R(o.lam)));
    }
    const form = [Vl(MUL([polyNode(o.U), sq]))]; if (!isVal(o.lam, 0)) form.push(It(o.lam, POW(polyNode(Q), N(-1, 2))));
    yield { m: 'ostro', pre, form };
  }
  function* mRatSqrt(f) {                           // R(x)/√Q, R(x)·√Q: раскладываем R на простейшие
    const fs = f.t === 'mul' ? f.a : [f]; let half = null; const rs = [];
    for (const g of fs) { if (!half && g.t === 'pow' && isNum(g.e) && g.e.q === 2n && (g.e.p === 1n || g.e.p === -1n)) { const c = polyCoeffs(g.b); if (c && deg(c) === 2) { half = { c, e: g.e }; continue; } } rs.push(g); }
    if (!half) return;
    let r = rat(mk(rs)); if (!r || deg(r[1]) < 1) return;
    let [A, B] = r; if (half.e.p === 1n) A = pMul(A, half.c);
    const isq = POW(polyNode(half.c), N(-1, 2)), form = [];
    let poly = [ZERO];
    if (deg(A) >= deg(B)) { const dv = pDivmod(A, B); poly = dv.q; A = dv.r; }
    if (!pZero(poly)) form.push(It(ONE, MUL([polyNode(poly), isq])));
    if (!pZero(A)) {
      const D = pfDecomp(A, B); if (!D) return;
      if (D.pieces.some(p => p.kind !== 'lin')) return;
      D.pieces.forEach(pc => { if (!pZero(pc.num)) form.push(It(pc.num[0], MUL([POW(polyNode(pc.p), N(-pc.j)), isq]))); });
    }
    if (form.length < 2 && !(form.length === 1 && half.e.p === 1n)) return;
    yield { m: 'ratsqrt', trust: true, form, pre: [NL(HW('раскладываем рациональную часть на простейшие дроби') + R(f) + ' = ' + signed(form.map(it => { const q = splitSign(S(MUL([it.c, it.g]))); return { neg: q.neg, h: R(q.body) }; })))] };
  }
  function* mInvSub(f) {                            // (x − a)^(−k)·Q^(−1/2): x − a = 1/t
    const fs = f.t === 'mul' ? f.a : [f]; let lin = null, k = 0, half = null, he = N(-1, 2); const cst = [];
    for (const g of fs) {
      if (!hasX(g)) { cst.push(g); continue; }
      if (!lin && g.t === 'pow' && isInt(g.e) && g.e.p < 0n) { const c = polyCoeffs(g.b); if (c && deg(c) === 1) { lin = c; k = Number(-g.e.p); continue; } }
      if (!lin && g.t !== 'pow') { const c = polyCoeffs(g); if (c && deg(c) === 1) { /* (x−a) в числителе — не наш случай */ return; } }
      if (!half && g.t === 'pow' && isNum(g.e) && g.e.p < 0n && g.e.q === 2n) { const c = polyCoeffs(g.b); if (c && deg(c) === 2) { half = c; he = g.e; continue; } }
      return;
    }
    if (!lin || !half || k > 4) return;
    const a = ndiv(nneg(lin[0]), lin[1]), cl = lin[1];
    // Q(a + 1/t)·t² = Q(a)t² + Q′(a)t + α
    const Qa = polyEval(half, a), Qd = polyEval(polyDer(half), a), al = half[2];
    const Qs = pTrim([al, Qd, Qa]);
    if (deg(Qs) < 1) return;
    const pos = [0.01, 0.1, 0.3, 0.7, 1.5, 4, 20, 200].some(z => evalNode(polyNode(half), nval(a) + z) > 0), sgn = pos ? ONE : MONE;   // знак t
    // dx = −dt/t², (x − a)^(−k) = t^k·cl^(−k), √Q = √Q*(t)/t  (t > 0)
    const g = S(MUL(cst.concat([MONE, sgn, POW(cl, N(-k)), POW(X, nsub(N(k - 2), nmul(N(2), he))), POW(polyNode(Qs), he)])));
    const back = POW(ADD([X, nneg(a)]), MONE), tt = I('t');
    const QsT = key(S(replaceKey(polyNode(Qs), 'x', T_))), sqx = POW(polyNode(half), HALF), il = POW(ADD([X, nneg(a)]), MONE);
    const subFn = F => {
      let q = replaceKey(F, 'x', T_);
      const mp = n => {
        if (n.t === 'pow' && isNum(n.e) && n.e.q === 2n) {
          if (key(S(n.b)) === QsT) return POW(MUL([sgn, sqx, il]), N(n.e.p));
          const pc = polyCoeffs(replaceKey(n.b, 'T', X));
          if (pc && deg(pc) === deg(Qs)) { const lam = ndiv(pc[deg(pc)], Qs[deg(Qs)]); if (pZero(pAdd(pc, pScale(Qs, nneg(lam))))) return POW(MUL([sgn, sqrtN(lam), sqx, il]), N(n.e.p)); }
        }
        if (n.t === 'add') return ADD(n.a.map(mp)); if (n.t === 'mul') return MUL(n.a.map(mp));
        if (n.t === 'pow') return POW(mp(n.b), mp(n.e)); if (n.t === 'fn') return FN(n.f, mp(n.u));
        return n;
      };
      return replaceKey(mp(S(q)), 'T', il);
    };
    const xa = R(S(ADD([X, nneg(a)]))), aP = isVal(a, 0) ? '' : R(a) + ' + ';
    const e2 = nmul(N(-2), he);
    yield subStep(back, ONE, g, { subFn, sgn: true, pre0: [NL(HW('замена') + (aP ? xa + ' = ' + frac('1', tt) + ', то есть ' : '') + I('x') + ' = ' + aP + frac('1', tt) + ', d' + I('x') + ' = −' + frac('d' + tt, tt + '<sup>2</sup>')),
      NL('под корнем: ' + R(polyNode(half)) + ' = ' + frac(tH(polyNode(Qs)), tt + '<sup>2</sup>') + ' ⇒ √(' + R(polyNode(half)) + ') = ' + (pos ? '' : '−') + frac('√(' + tH(polyNode(Qs)) + ')', tt) + (pos ? ' (считаем ' + tt + ' &gt; 0)' : ' (здесь ' + tt + ' &lt; 0)'))],
      rawH: rawT(FLAT([MONE, sgn].concat(cst, [POW(cl, N(-k)), POW(X, N(k)), POW(X, e2), POW(polyNode(Qs), he), POW(X, N(-2))]))), rawNote: 'сокращаем степени ' + tt, nodu: true, dom: [S(ADD(pos ? [X, nneg(a)] : [a, MUL([MONE, X])]))] });
  }
  function* mEuler(f) {                             // R(x, √(ax² + bx + c)) — подстановки Эйлера
    const Q = sqrtOf(f); if (!Q || deg(Q) !== 2) return;
    const a = Q[2], b = Q[1], c = Q[0], Qn = polyNode(Q), sa = a.p > 0n ? recogQ(Math.sqrt(nval(a))) : null, sc = c.p > 0n ? recogQ(Math.sqrt(nval(c))) : null;
    const roots = rationalRoots(Q).sort((p, q) => nval(p) - nval(q));
    const variants = [];
    if (sa && isVal(nsub(nmul(sa, sa), a), 0)) {         // √Q = t − √a·x
      const T = X, xt = S(MUL([ADD([POW(T, N(2)), nneg(c)]), POW(ADD([b, MUL([N(2), sa, T])]), MONE)]));
      variants.push({ xt, psi: S(ADD([T, MUL([nneg(sa), xt])])), back: S(ADD([POW(Qn, HALF), MUL([sa, X])])), h: '√(' + R(Qn) + ') = ' + I('t') + ' − ' + (isVal(sa, 1) ? '' : R(sa)) + I('x') });
    }
    if (sc && isVal(nsub(nmul(sc, sc), c), 0)) {         // √Q = xt + √c
      const xt = S(MUL([ADD([MUL([N(2), sc, X]), nneg(b)]), POW(ADD([a, MUL([MONE, POW(X, N(2))])]), MONE)]));
      variants.push({ xt, psi: S(ADD([MUL([xt, X]), sc])), back: S(MUL([ADD([POW(Qn, HALF), nneg(sc)]), POW(X, MONE)])), h: '√(' + R(Qn) + ') = ' + I('x') + I('t') + ' + ' + R(sc) });
    }
    if (roots.length === 2) {                         // √(a(x − x₁)(x − x₂)) = t(x − x₁)
      const x1 = roots[0], x2 = roots[1];
      const xt = S(MUL([ADD([MUL([a, x2]), MUL([MONE, x1, POW(X, N(2))])]), POW(ADD([a, MUL([MONE, POW(X, N(2))])]), MONE)]));
      variants.push({ xt, psi: S(MUL([X, ADD([xt, nneg(x1)])])), back: S(MUL([POW(Qn, HALF), POW(ADD([X, nneg(x1)]), MONE)])), h: '√(' + R(Qn) + ') = ' + I('t') + '(' + R(S(ADD([X, nneg(x1)]))) + ')', dom: [S(ADD([X, nneg(x1)]))] });
    }
    for (const v of variants) {
      let q = f, bad = false;
      const w = n => {
        if (!hasX(n)) return n;
        if (n.t === 'pow' && isNum(n.e) && n.e.q === 2n && key(S(n.b)) === key(Qn)) return POW(replaceKey(v.psi, 'x', T_), N(n.e.p));
        if (n.t === 'var') return replaceKey(v.xt, 'x', T_);
        if (n.t === 'pow') return POW(w(n.b), n.e); if (n.t === 'add') return ADD(n.a.map(w)); if (n.t === 'mul') return MUL(n.a.map(w));
        bad = true; return n;
      };
      q = w(f); if (bad) continue;
      const g = S(MUL([tToX(q), Dv(v.xt)])); const rg = rat(g); if (!rg) continue;
      const kid = deg(rg[1]) >= 1 ? S(ratNode(rg[0], rg[1])) : polyNode(rg[0]);
      const rx = rat(v.xt), rdx = rat(Dv(v.xt));
      const rp = rat(v.psi), xN = replaceKey(ratNode(rx[0], rx[1]), 'x', T_), pN = replaceKey(rp && deg(rp[1]) >= 1 ? ratNode(rp[0], rp[1]) : v.psi, 'x', T_);
      const w2 = n => { if (!hasX(n)) return n; if (n.t === 'pow' && isNum(n.e) && n.e.q === 2n) return POW(pN, N(n.e.p)); if (n.t === 'var') return xN; if (n.t === 'pow') return POW(w2(n.b), n.e); if (n.t === 'add') return ADD(n.a.map(w2)); return MUL(n.a.map(w2)); };
      yield subStep(v.back, ONE, kid, { rawH: rawT(MUL([w2(f), replaceKey(ratNode(rdx[0], rdx[1]), 'x', T_)])), rawNote: 'упрощаем', pre0: [NL(HW('подстановка Эйлера') + v.h), NL('возводим в квадрат, квадраты сокращаются, выражаем ' + I('x') + ' = ' + tH(ratNode(rx[0], rx[1]))), NL('d' + I('x') + ' = ' + tH(ratNode(rdx[0], rdx[1])) + 'd' + I('t') + ', √(' + R(Qn) + ') = ' + rawT(pN))], nodu: true, dom: v.dom });
    }
  }
  function* mConj(f) {                              // 1/(√A ± √B) — домножаем на сопряжённое
    const fs = f.t === 'mul' ? f.a : [f];
    const i = fs.findIndex(g => g.t === 'pow' && isVal(g.e, -1) && g.b.t === 'add' && g.b.a.length === 2 && g.b.a.some(z => z.t === 'pow' && isNum(z.e) && z.e.q === 2n));
    if (i < 0) return;
    const D = fs[i].b, [p, q] = D.a; let conj = S(ADD([p, MUL([MONE, q])]));
    let den = S(expandAll(ADD([MUL([p, p]), MUL([MONE, q, q])])));
    { const pc = polyCoeffs(den); if (pc && pc[deg(pc)].p < 0n) { den = S(expandAll(MUL([MONE, den]))); conj = S(ADD([q, MUL([MONE, p])])); } }
    if (den.t === 'add' && den.a.some(z => z.t === 'pow' && isNum(z.e) && z.e.q === 2n)) return;
    const g = S(expandAll(MUL(fs.filter((_, j) => j !== i).concat([conj, POW(den, MONE)]))));
    yield { m: 'rw', trust: true, form: [It(ONE, g)], pre: [NL(HW('домножаем на сопряжённое') + R(conj) + ': в знаменателе разность квадратов ' + par(R(D)) + DOT + par(R(conj)) + ' = ' + R(den))] };
  }
  function* mDistribute(f) {                      // e^x·(a + b) → e^x·a + e^x·b (S выносит общую экспоненту обратно)
    if (f.t !== 'mul') return;
    const i = f.a.findIndex(g => g.t === 'add'); if (i < 0) return;
    const oth = f.a.filter((_, j) => j !== i);
    let A = f.a[i]; try { A = expandAll(A); } catch (e) {}
    const ts = A.t === 'add' ? A.a : [A]; if (ts.length < 2) return;
    yield { m: 'sum', trust: true, form: ts.map(t => It(ONE, MUL(oth.concat([t])))) };
  }
  function* mSqrtPull(f) {                        // √(s²·r) = s·√r
    let tgt = null;
    (function sc(n) { if (tgt) return; if (n.t === 'pow' && isNum(n.e) && n.e.q === 2n && hasX(n.b)) { const P = polyCoeffs(n.b); if (P && deg(P) >= 2) { let s0 = pGcd(P, polyDer(P)); let z = 0; while (z < deg(P) && isVal(P[z], 0)) z++; if (z >= 2) s0 = [ZERO, ONE]; if (deg(s0) >= 1) { const d2 = pDivmod(P, pMul(s0, s0)); if (pZero(d2.r)) { tgt = { n, s: s0, r: d2.q }; return; } } } } if (n.a) n.a.forEach(sc); if (n.b) { sc(n.b); sc(n.e); } if (n.u) sc(n.u); })(f);
    if (!tgt) return;
    const sN = polyNode(tgt.s), rN = polyNode(tgt.r), k = tgt.n.e.p;
    const rep = MUL([POW(sN, N(k)), POW(rN, N(k, 2))]);
    const g = S(replaceKey(f, key(tgt.n), rep));
    yield { m: 'rw', form: [It(ONE, g)], dom: deg(tgt.s) === 1 ? [tgt.s[1].p > 0n ? sN : S(MUL([MONE, sN]))] : null,
      pre: [NL(HW('выносим множитель из-под корня') + '√(' + R(polyNode(polyCoeffs(tgt.n.b))) + ') = ' + wm(sN) + (isVal(rN, 1) ? '' : DOT + R(S(POW(rN, HALF)))) + ' (при ' + R(sN) + ' > 0)')] };
  }
  function* mExpand(f) {
    if (f.t !== 'mul' && f.t !== 'pow') return;
    let e; try { e = S(expandAll(f)); } catch (er) { return; }
    if (key(e) === key(f)) return;
    yield { m: 'rw', trust: true, form: [It(ONE, e)], pre: [NL('раскрываем скобки')] };
  }
  // ===== v24 =====
  function* mBiquadSurd(f) {                       // (βx² + δ)/(x⁴ + px² + q) при иррациональном √q
    const r = rat(f); if (!r) return; let [A, B] = r;
    if (deg(B) !== 4 || !isVal(B[1], 0) || !isVal(B[3], 0) || deg(A) > 2 || !isVal(A[1] || ZERO, 0)) return;
    const p = B[2], q = B[0], be = A[2] || ZERO, de = A[0] || ZERO; if (isVal(q, 0)) return;
    const D = nsub(nmul(p, p), nmul(N(4), q)), x2 = POW(X, N(2));
    if (D.p > 0n) {                                  // x⁴ + px² + q = (x² + m)(x² + n)
      const sD = sqrtN(D), mm = S(expandAll(MUL([HALF, ADD([p, MUL([MONE, sD])])]))), nn = S(expandAll(MUL([HALF, ADD([p, sD])])));
      const c1 = S(expandAll(MUL([ADD([de, MUL([nneg(be), mm])]), POW(sD, MONE)]))), c2 = S(ADD([be, MUL([MONE, c1])]));
      const d1 = POW(S(ADD([x2, mm])), MONE), d2 = POW(S(ADD([x2, nn])), MONE);
      const form = []; if (!isVal(c1, 0)) form.push(It(c1, d1)); if (!isVal(c2, 0)) form.push(It(c2, d2));
      yield { m: 'pf', form, pre: [
        NL(HW('раскладываем знаменатель') + 'это квадратный трёхчлен относительно ' + I('x') + '<sup>2</sup>: ' + I('D') + ' = ' + R(D) + ', ' + I('x') + '<sup>2</sup> = ' + R(S(MUL([MONE, mm]))) + ' или ' + I('x') + '<sup>2</sup> = ' + R(S(MUL([MONE, nn])))),
        NL(R(polyNode(B)) + ' = ' + par(R(S(ADD([x2, mm])))) + par(R(S(ADD([x2, nn]))))),
        NL(HW('простейшие дроби') + frac(R(polyNode(A)), R(polyNode(B))) + ' = ' + frac(I('A'), R(S(ADD([x2, mm])))) + ' + ' + frac(I('B'), R(S(ADD([x2, nn]))))),
        NL('приравниваем коэффициенты: ' + I('A') + ' + ' + I('B') + ' = ' + R(be) + ', ' + I('A') + DOT + par(R(nn)) + ' + ' + I('B') + DOT + par(R(mm)) + ' = ' + R(de)),
        NL(I('A') + ' = ' + R(c1) + ', ' + I('B') + ' = ' + R(c2))] };
      return;
    }
    if (D.p === 0n || q.p <= 0n) return;
    const a = sqrtN(q), ai = POW(a, MONE), k1 = S(expandAll(MUL([HALF, ADD([be, MUL([de, ai])])]))), k2 = S(expandAll(MUL([HALF, ADD([be, MUL([MONE, de, ai])])])));
    const s1 = S(ADD([p, MUL([N(2), a])])), s2 = S(ADD([MUL([N(2), a]), MUL([MONE, p])])), r1 = S(POW(s1, HALF)), r2 = S(POW(s2, HALF));
    const t1 = S(ADD([x2, MUL([MONE, a])])), t2 = S(ADD([x2, a])), form = [], ah = R(a), xa = frac(ah, I('x'));
    const u1 = '(' + I('x') + ' − ' + xa + ')', u2 = '(' + I('x') + ' + ' + xa + ')', q2 = frac(R(q), I('x') + '<sup>2</sup>');
    const pre = [NL(HW('приём') + 'обозначим ' + I('a') + ' = ' + ah + ' (тогда ' + I('a') + '<sup>2</sup> = ' + R(q) + ') и разобьём числитель: ' + R(polyNode(A)) + ' = ' + wm(k1) + DOT + par(R(t2)) + ' + ' + wv(k2) + DOT + par(R(t1))),
      NL('делим числители и знаменатель на ' + I('x') + '<sup>2</sup>: ' + frac(R(polyNode(B)), I('x') + '<sup>2</sup>') + ' = ' + I('x') + '<sup>2</sup> + ' + q2 + (isVal(p, 0) ? '' : OP(p.p < 0n ? '−' : '+') + R(p.p < 0n ? nneg(p) : p)))];
    if (!isVal(k1, 0)) { const G = MUL([POW(r1, MONE), FN('arctan', MUL([t1, POW(MUL([r1, X]), MONE)]))]);
      pre.push(NL('первая часть: (1 + ' + frac(ah, I('x') + '<sup>2</sup>') + ')d' + I('x') + ' = d' + u1 + ', знаменатель ' + u1 + '<sup>2</sup> + ' + par(R(s1)) + ', поэтому интеграл равен ' + R(S(G)))); form.push(Vl(MUL([k1, G]))); }
    if (!isVal(k2, 0)) { const G = MUL([POW(MUL([N(2), r2]), MONE), LNA(MUL([ADD([t2, MUL([MONE, r2, X])]), POW(ADD([t2, MUL([r2, X])]), MONE)]))]);
      pre.push(NL('вторая часть: (1 − ' + frac(ah, I('x') + '<sup>2</sup>') + ')d' + I('x') + ' = d' + u2 + ', знаменатель ' + u2 + '<sup>2</sup> − ' + par(R(s2)) + ', поэтому интеграл равен ' + R(S(G)))); form.push(Vl(MUL([k2, G]))); }
    yield { m: 'biquad', pre, form };
  }
  function* mSurdQuad(f) {                         // 1/(x² + m), m — число с корнями
    if (f.t !== 'pow' || !isVal(f.e, -1) || f.b.t !== 'add') return;
    const m = S(ADD([f.b, MUL([MONE, POW(X, N(2))])])); if (hasX(m) || isNum(m)) return;
    const v = evalNode(m, 0), a = S(POW(v > 0 ? m : S(expandAll(MUL([MONE, m]))), HALF)), U = I('u');
    const F = v > 0 ? MUL([POW(a, MONE), FN('arctan', MUL([X, POW(a, MONE)]))]) : MUL([POW(MUL([N(2), a]), MONE), LNA(MUL([ADD([X, MUL([MONE, a])]), POW(ADD([X, a]), MONE)]))]);
    yield { m: 'quad', form: [Vl(F)], pre: [NL(HW('табличный интеграл') + (v > 0 ? '∫' + frac('d' + U, U + '<sup>2</sup> + ' + I('a') + '<sup>2</sup>') + ' = ' + frac('1', I('a')) + 'arctg ' + frac(U, I('a')) : '∫' + frac('d' + U, U + '<sup>2</sup> − ' + I('a') + '<sup>2</sup>') + ' = ' + frac('1', '2' + I('a')) + 'ln|' + frac(U + ' − ' + I('a'), U + ' + ' + I('a')) + '|') + ', ' + I('a') + ' = ' + R(a))] };
  }
  function* mBinomScale(f) {                       // xᵏ/(xⁿ + a), a — не точная степень: x = c·t, cⁿ = |a|
    const r = rat(f); if (!r) return; const [A, B] = r, n = deg(B);
    if (n < 3 || n > 6 || n === 4 || B.slice(1, -1).some(v => !isVal(v, 0)) || isVal(B[0], 0) || deg(A) >= n) return;
    if (factorQ(B)) return;
    const a = B[0], ab = a.p < 0n ? nneg(a) : a, c = S(POW(ab, N(1, n))); if (isNum(c)) return;
    if (A.filter(v => !isVal(v, 0)).length > 1) { yield { m: 'split', trust: true, form: A.map((v, i) => isVal(v, 0) ? null : It(v, S(MUL([POW(X, N(i)), POW(polyNode(B), MONE)])))).filter(Boolean), pre: [NL('делим почленно на знаменатель')] }; return; }
    const k = deg(A), g = MUL([A[k], POW(c, N(k + 1)), POW(ab, MONE), POW(X, N(k)), POW(ADD([POW(X, N(n)), a.p < 0n ? MONE : ONE]), MONE)]), tt = I('t');
    yield subStep(S(MUL([X, POW(c, MONE)])), POW(c, MONE), g, { nodu: true, pre0: [NL(HW('замена') + I('x') + ' = ' + R(c) + DOT + tt + ', d' + I('x') + ' = ' + R(c) + DOT + 'd' + tt + ' — чтобы вынести ' + R(ab) + ' из знаменателя'), NL(R(polyNode(B)) + ' = ' + (isVal(ab, 1) ? '' : R(ab)) + '(' + tt + '<sup>' + n + '</sup> ' + (a.p < 0n ? '− 1' : '+ 1') + ')')] });
  }
  function* mArcSub(f) {                           // t = arcsin x, arccos x, arctg x (когда внутри другой функции)
    let g = null; (function sc(n) { if (n.t === 'fn' && ['arcsin', 'arccos', 'arctan'].includes(n.f) && n.u.t === 'var') g = g && g !== n.f ? 'no' : n.f; if (n.a) n.a.forEach(sc); if (n.b) { sc(n.b); sc(n.e); } if (n.u) sc(n.u); })(f);
    if (!g || g === 'no') return;
    const sn = FN('sin', X), cs = FN('cos', X), rad = S(ADD([ONE, MUL([MONE, POW(X, N(2))])])), one2 = S(ADD([ONE, POW(X, N(2))]));
    const xt = g === 'arcsin' ? sn : g === 'arccos' ? cs : FN('tan', X), dx = g === 'arcsin' ? cs : g === 'arccos' ? MUL([MONE, sn]) : POW(cs, N(-2));
    const w = n => {
      if (!hasX(n)) return n; if (n.t === 'fn' && n.f === g && n.u.t === 'var') return X; if (n.t === 'var') return xt;
      if (n.t === 'pow' && isNum(n.e) && g !== 'arctan' && key(S(n.b)) === key(rad)) return POW(g === 'arcsin' ? cs : sn, nmul(n.e, N(2)));
      if (n.t === 'pow' && isNum(n.e) && g === 'arctan' && key(S(n.b)) === key(one2)) return POW(cs, nmul(n.e, N(-2)));
      if (n.t === 'pow') return POW(w(n.b), w(n.e)); if (n.t === 'fn') return FN(n.f, w(n.u)); if (n.t === 'add') return ADD(n.a.map(w)); return MUL(n.a.map(w));
    };
    const back = FN(g, X), nm = NAMES[g], tt = I('t'), q = POW(rad, HALF), subFn = F => {     // sin(arcsin x) = x и т. д.
      const mp = n => {
        if (n.t === 'fn' && n.u.t === 'var') { const s0 = g === 'arcsin' ? X : g === 'arccos' ? q : MUL([X, POW(one2, N(-1, 2))]), c0 = g === 'arcsin' ? q : g === 'arccos' ? X : POW(one2, N(-1, 2)); if (n.f === 'sin') return s0; if (n.f === 'cos') return c0; if (n.f === 'tan') return MUL([s0, POW(c0, MONE)]); if (n.f === 'cot') return MUL([c0, POW(s0, MONE)]); }
        if (n.t === 'var') return back; if (n.t === 'add') return ADD(n.a.map(mp)); if (n.t === 'mul') return MUL(n.a.map(mp)); if (n.t === 'pow') return POW(mp(n.b), mp(n.e)); if (n.t === 'fn') { const l = linear(n.u); if ((n.f === 'sin' || n.f === 'cos') && l && isVal(l.a, 2) && isVal(l.b, 0)) return mp(n.f === 'sin' ? MUL([N(2), sn, cs]) : ADD([POW(cs, N(2)), MUL([MONE, POW(sn, N(2))])])); return FN(n.f, mp(n.u)); } return n;
      }; return mp(S(F)); };
    yield subStep(back, ONE, S(MUL([w(f), dx])), { subFn, nodu: true, pre0: [NL(HW('замена') + tt + ' = ' + nm + ' ' + I('x') + ', то есть ' + I('x') + ' = ' + tH(xt) + ', d' + I('x') + ' = ' + tH(S(dx)) + ' d' + tt + (g === 'arcsin' ? ', √(1 − ' + I('x') + '<sup>2</sup>) = cos ' + tt : g === 'arccos' ? ', √(1 − ' + I('x') + '<sup>2</sup>) = sin ' + tt : ', 1 + ' + I('x') + '<sup>2</sup> = ' + frac('1', 'cos<sup>2</sup>' + tt)))] });
  }
  // R(x)·e^Q: ищем первообразную вида y·e^Q (теорема Лиувилля). null — не тот вид; {ok:false} — доказано, что не берётся
  function expForm(f) {
    const fs = f.t === 'mul' ? f.a : [f]; let Q = null, tr = null; const rs = [];
    for (const g of fs) {
      if (g.t === 'fn' && ['exp', 'sin', 'cos'].includes(g.f) && hasX(g)) { if (Q) return null; Q = polyCoeffs(g.u); tr = g.f; if (!Q || deg(Q) < 1) return null; } else rs.push(g);
    }
    if (!Q) return null; const r = rat(mk(rs)); if (!r) return null;
    const [A, B] = r, dQ = polyDer(Q), D = deg(B) >= 1 ? pGcd(B, polyDer(B)) : [ONE], E = pDivmod(B, D).q;
    // y = U/D: (U′ − U·D′/D + σ·Q′·W)/D·… ; умножаем на B = D·E: E·U′ − U·(E·D′/D) ± E·Q′·W = A
    const h = pDivmod(pMul(E, polyDer(D).length ? polyDer(D) : [ZERO]), D); if (!pZero(h.r)) return null;
    const n = Math.max(deg(A) - deg(E) - deg(dQ), 0) + deg(D) + 1, mon = i => Array.from({ length: i + 1 }, (_, k) => k === i ? ONE : ZERO), L = i => pAdd(pMul(E, i ? pScale(mon(i - 1), N(i)) : [ZERO]), pScale(pMul(mon(i), h.q), MONE)), K = i => pMul(pMul(E, dQ), mon(i));
    const solveLS = (cols, rhs) => {               // прямоугольная система, свободные неизвестные = 0
      const m = Math.max(rhs.length, ...cols.map(c => c.length)), M = Array.from({ length: m }, (_, i) => cols.map(c => c[i] || ZERO).concat([rhs[i] || ZERO])); let row = 0; const pv = [];
      for (let c = 0; c < cols.length && row < m; c++) { let q = row; while (q < m && isVal(M[q][c], 0)) q++; if (q === m) continue; [M[row], M[q]] = [M[q], M[row]]; const iv = ndiv(ONE, M[row][c]); M[row] = M[row].map(v => nmul(v, iv)); for (let i = 0; i < m; i++) if (i !== row && !isVal(M[i][c], 0)) { const z = M[i][c]; M[i] = M[i].map((v, j) => nsub(v, nmul(z, M[row][j]))); } pv.push(c); row++; }
      for (let i = row; i < m; i++) if (!isVal(M[i][cols.length], 0)) return null;
      const x = cols.map(() => ZERO); pv.forEach((c, i) => { x[c] = M[i][cols.length]; }); return x;
    };
    const idx = Array.from({ length: n + 1 }, (_, i) => i);
    if (tr === 'exp') { const x = solveLS(idx.map(i => pAdd(L(i), K(i))), A); return { ok: !!x, tr, Q, U: x && pTrim(x), D }; }
    const m = Math.max(A.length, ...idx.map(i => K(i).length), ...idx.map(i => L(i).length)) + 1, padd = (a, b) => Array.from({ length: 2 * m }, (_, i) => (i < m ? a[i] : b[i - m]) || ZERO), Z = [ZERO];
    // y = U·sin Q + V·cos Q: sin: L(U) − K(V); cos: L(V) + K(U)
    const cols = idx.map(i => padd(L(i), K(i))).concat(idx.map(i => padd(pScale(K(i), MONE), L(i))));
    const x = solveLS(cols, tr === 'sin' ? padd(A, Z) : padd(Z, A)); return { ok: !!x, tr, Q, U: x && pTrim(x.slice(0, n + 1)), V: x && pTrim(x.slice(n + 1)), D };
  }
  function* mLiouville(f) {
    const e = expForm(f); if (!e || !e.ok) return;
    const u = polyNode(e.Q), q = P => ratNode(P, e.D), E = FN(e.tr, u);
    const Yh = e.tr === 'exp' ? S(q(e.U)) : null;
    const F = e.tr === 'exp' ? MUL([q(e.U), E]) : ADD([pZero(e.U) ? ZERO : MUL([q(e.U), FN('sin', u)]), pZero(e.V) ? ZERO : MUL([q(e.V), FN('cos', u)])]);
    const Fs = S(F), rs = S(MUL((f.t === 'mul' ? f.a : [f]).filter(g => !(g.t === 'fn' && g.f === e.tr && hasX(g)))));
    const pre = e.tr === 'exp' ? [NL(HW('ищем первообразную в виде') + I('y') + '(' + I('x') + ')' + R(E) + ': (' + I('y') + R(E) + ')′ = (' + I('y') + '′ + ' + par(R(S(Dv(u)))) + I('y') + ')' + R(E)), NL('нужно ' + I('y') + '′ + ' + par(R(S(Dv(u)))) + I('y') + ' = ' + R(rs)), NL('подходит ' + I('y') + ' = ' + R(Yh) + ': ' + I('y') + '′ = ' + R(S(Dv(Yh))) + ', подставляем — равенство верно')]
      : [NL(HW('ищем первообразную в виде') + I('y') + ' sin(' + R(u) + ') + ' + I('h') + ' cos(' + R(u) + ')'), NL('дифференцируем и приравниваем множители при синусе и косинусе: ' + I('y') + ' = ' + (pZero(e.U) ? '0' : R(S(q(e.U)))) + ', ' + I('h') + ' = ' + (pZero(e.V) ? '0' : R(S(q(e.V)))))];
    yield { m: 'liou', pre, form: [Vl(Fs)] };
  }
  // почему интеграл не берётся: возвращает текст доказанной причины или null
  function whyNot(f) {
    f = S(f); if (f.t === 'mul') f = mk(f.a.filter(hasX));
    if (f.t === 'add') { const hard = f.a.filter(t => !solveTop(t)); if (hard.length !== 1) return null; return whyNot(hard[0]); }
    const T1 = 'первообразная существует, но не выражается через элементарные функции';
    try { const e = expForm(f); if (e && !e.ok) return T1; } catch (er) {}
    const fs = f.t === 'mul' ? f.a : [f];
    const binom = (m, n, p) => !isInt(p) && !isInt(ndiv(nadd(m, ONE), n)) && !isInt(nadd(ndiv(nadd(m, ONE), n), p));
    { let m = ZERO, b = null, ok = true;                    // xᵐ(a + bxⁿ)ᵖ
      for (const g of fs) { const mo = monoX(g); if (mo) { m = nadd(m, mo.e); continue; } if (!b && g.t === 'pow' && isNum(g.e) && g.b.t === 'add' && g.b.a.length === 2) { const c = g.b.a.find(z => !hasX(z)), z = g.b.a.find(hasX), q = z && monoX(z); if (c && q) { b = { n: q.e, p: g.e }; continue; } } ok = false; }
      if (ok && b && binom(m, b.n, b.p)) return T1 + ' (по теореме Чебышёва: ни p, ни (m+1)/n, ни (m+1)/n + p не целые)'; }
    { const q = trigMono(f); if (q && (!isInt(q.a) || !isInt(q.b))) { const m = ndiv(nsub(q.a, ONE), N(2)), p = ndiv(nsub(q.b, ONE), N(2)); if (binom(m, ONE, p)) return T1 + ' (заменой t = sin²x сводится к биному, который не берётся по теореме Чебышёва)'; } }
    if (fs.some(g => g.t === 'fn' && g.f === 'ln' && g.u.t === 'var') || fs.some(g => g.t === 'pow' && g.b.t === 'fn' && g.b.f === 'ln' && g.b.u.t === 'var')) {
      let q = replaceKey(f, key(FN('ln', X)), T_); q = S(MUL([replaceKey(q, 'x', FN('exp', T_)), FN('exp', T_)])); try { const e = expForm(S(tToX(q))); if (e && !e.ok) return T1 + ' (заменой t = ln x сводится к интегралу от e<sup><i>t</i></sup>/<i>t</i>)'; } catch (er) {} }
    { const lg = fs.find(g => g.t === 'fn' && g.f === 'ln' && g.u.t === 'var'); if (lg) { const e = expForm(mk(fs.filter(g => g !== lg))); if (e && e.ok && e.tr === 'exp' && deg(e.Q) === 1 && deg(e.D) === 0 && !isVal(e.U[0] || ZERO, 0)) return T1 + ' (по частям сводится к интегралу от e<sup><i>x</i></sup>/<i>x</i>)'; } }
    if (fs.length === 2) {
      const lg = fs.find(g => g.t === 'fn' && g.f === 'ln' && g.u.t === 'var'), dn = fs.find(g => g !== lg && g.t === 'pow' && isVal(g.e, -1) && linear(g.b));
      if (lg && dn && !isVal(linear(dn.b).b, 0)) return T1 + ' (это «интегральный дилогарифм»)';
      const xp = fs.find(g => monoX(g) && isInt(monoX(g).e) && monoX(g).e.p > 0n), tg = fs.find(g => g !== xp && ((g.t === 'fn' && (g.f === 'tan' || g.f === 'cot') && linear(g.u)) || (g.t === 'pow' && isVal(g.e, -1) && g.b.t === 'fn' && ['sin', 'cos'].includes(g.b.f) && linear(g.b.u))));
      if (xp && tg) return T1;
    }
    return null;
  }
  function* mLiouFirst(f) { const e = expForm(f); if (e && e.ok && (deg(e.Q) > 1 ? !(f.t === 'mul' && f.a.some(g => hasX(g) && polyCoeffs(g) && deg(polyCoeffs(g)) === deg(e.Q) - 1) && f.a.filter(hasX).length === 2) : deg(e.D) > 0)) yield* mLiouville(f); }
  function* mBaseRoot(f) {                         // t = B^(1/q): все степени B выражаются через t
    const bs = new Map(); (function sc(n) { if (n.t === 'pow' && isNum(n.e) && !isInt(n.e) && hasX(n.b) && n.b.t !== 'var' && !linear(n.b)) { const k = key(n.b), o = bs.get(k) || { b: n.b, q: 1n }; o.q = blcm(o.q, n.e.q); bs.set(k, o); } if (n.a) n.a.forEach(sc); if (n.b) { sc(n.b); sc(n.e); } if (n.u) sc(n.u); })(f);
    for (const { b, q } of bs.values()) { const kb = key(b), dB = S(Dv(b)); const mp = n => { if (key(n) === kb) return POW(T_, N(q)); if (n.t === 'pow' && isNum(n.e) && key(n.b) === kb) return POW(T_, nmul(n.e, N(q))); if (n.t === 'add') return ADD(n.a.map(mp)); if (n.t === 'mul') return MUL(n.a.map(mp)); if (n.t === 'pow') return POW(mp(n.b), n.e); if (n.t === 'fn') return FN(n.f, mp(n.u)); return n; };
      const g = S(MUL([mp(f), N(q), POW(T_, N(q - 1n)), POW(mp(dB), MONE)])), g2 = hasX(g) ? S(MUL([mp(S(MUL([f, POW(dB, MONE)]))), N(q), POW(T_, N(q - 1n))])) : g; if (hasX(g2)) continue; const gx = S(tToX(g2)); if (key(gx) === key(f)) continue; const u = POW(b, N(1n, q)), tt = I('t');
      yield subStep(u, ONE, gx, { nodu: true, pre0: [NL(HW('замена') + tt + ' = ' + R(u) + ', ' + tt + '<sup>' + q + '</sup> = ' + R(b)), NL('дифференцируем: ' + q + tt + (q === 2n ? '' : '<sup>' + (q - 1n) + '</sup>') + 'd' + tt + ' = ' + wm(dB) + ' d' + I('x'))] }); }
  }
  function* mCancelZero(f, dep) { if (f.t !== 'add' || dep > 3 || f.a.every(isTableInt) || f.a.length > 6 || polyCoeffs(f)) return; for (const st of mCancelParts0(f, dep)) if (st.form.length === 1) { yield st; return; } }
  function* mCancelParts(f0, dep) { const all = []; for (const st of mCancelParts0(f0, dep)) { if (st.form.length === 1) { yield st; return; } all.push(st); } yield* all.slice(0, 4); }
  function* mCancelParts0(f, dep) {                 // ∫(a + b): a — по частям, оставшийся интеграл сокращается с b
    if (dep > 4) return;
    if (f.t === 'mul') { const ad = f.a.find(g => g.t === 'add'); if (!ad || !f.a.some(g => g.t === 'fn' && g.f === 'exp')) return; let A = ad; try { A = expandAll(MUL(f.a.filter(g => !(g.t === 'fn' && g.f === 'exp')))); } catch (e) {} if (A.t !== 'add') return; const ex = f.a.filter(g => g.t === 'fn' && g.f === 'exp'); f = ADD(A.a.map(t => S(MUL(ex.concat([t]))))); }
    if (f.t !== 'add') return;
    const seen = new Set(), base = Math.min(size(f), size(S(f)));
    for (const t of f.a) {
      const fs = t.t === 'mul' ? t.a.filter(hasX) : [t], cs = t.t === 'mul' ? t.a.filter(g => !hasX(g)) : [], opts = [];
      if (fs.length < 2) { if (fs.length === 1) opts.push([]); }
      const add = a => { if (a.length && a.length < fs.length) opts.push(a); };
      fs.forEach(g => add([g]));
      fs.forEach((g, i) => fs.forEach((h, j) => { if (j > i) add([g, h]); }));
      const ra = fs.filter(g => rat(g)); if (ra.length > 2) add(ra);
      fs.forEach(h => {                             // P = B′·q при B⁻ᵏ: dv = B′B⁻ᵏdx
        if (h.t !== 'pow' || !isNum(h.e) || isVal(h.e, -1)) return; const B = polyCoeffs(h.b); if (!B || deg(B) < 2) return;
        const ps = fs.filter(g => g !== h && polyCoeffs(g)), P = polyCoeffs(mk(ps)), dB = polyDer(B); if (!P || deg(P) <= deg(dB)) return;
        const q = pDivmod(P, dB); if (!pZero(q.r)) return;
        opts.push({ dv: S(MUL([polyNode(dB), h])), u: S(MUL(cs.concat([polyNode(q.q)], fs.filter(g => g !== h && !ps.includes(g))))) });
      });
      for (const dvF of opts) {
        const dv = dvF.dv || (dvF.length ? S(mk(dvF)) : ONE), u = dvF.u || S(MUL(cs.concat(fs.filter(g => !dvF.includes(g)))));
        const k = key(dv) + '|' + key(u); if (seen.has(k) || !hasX(u)) continue; seen.add(k);
        let V = null;
        if (!hasX(dv)) V = X; else { const r = quickInt(dv); V = r; }
        if (!V) continue;
        const du = S(Dv(u)), W = S(MUL([u, V])), others = f.a.filter(q => q !== t);
        let g = S(ADD(others.concat([MUL([MONE, V, du])])));
        try { const e = S(expandAll(g)); if (size(e) < size(g)) g = e; } catch (e) {}
        if (zeroNum(g)) g = ZERO;
        if (!isVal(g, 0) && size(g) >= base) continue;
        const pre = [NL(HW('берём слагаемые вместе') + 'интегрируем по частям ' + R(t) + ':'),
          NL(I('u') + ' = ' + R(u) + ', d' + I('v') + ' = ' + (isVal(dv, 1) ? '' : wm(dv) + ' ') + 'd' + I('x')),
          NL('d' + I('u') + ' = ' + (isVal(du, 1) ? '' : wm(du) + ' ') + 'd' + I('x') + ', ' + I('v') + ' = ' + R(V)),
          NL('∫' + wm(t) + ' d' + I('x') + ' = ' + R(W) + ' − ∫' + wv(V) + (isVal(du, 1) ? '' : DOT + wv(du)) + ' d' + I('x')),
          NL(isVal(g, 0) ? 'оставшийся интеграл полностью сокращается с остальными слагаемыми' : 'складываем оставшийся интеграл с остальными слагаемыми, подобные сокращаются')];
        yield { m: 'cparts', pre, form: isVal(g, 0) ? [Vl(W)] : [Vl(W), It(ONE, g)] };
      }
    }
  }
  function zeroNum(g) { let ok = 0; for (const x of DXP) { const v = evalNode(g, x); if (!isFinite(v)) continue; if (Math.abs(v) > 1e-7) return false; ok++; } return ok >= 3; }
  function quickInt(g) {
    { const q = quickInt0(g); if (q) return q; }
    if (size(g) <= 14) { const r = solve(g, 7); if (r) return r.F; }
    return null;
  }
  function quickInt0(g) {                            // простая первообразная множителя
    if (isTableInt(g)) { const r = solve(g, 9); if (r) return r.F; }
    const fs = g.t === 'mul' ? g.a : [g];            // B′·Bᵏ
    for (const h of fs) if (h.t === 'pow' && isNum(h.e) && !isVal(h.e, -1)) {
      const q = S(MUL(fs.filter(z => z !== h).concat([POW(Dv(h.b), MONE)]))); if (isNum(q)) { const e1 = nadd(h.e, ONE); return S(MUL([q, POW(e1, MONE), POW(h.b, e1)])); }
      const pc = polyCoeffs(mk(fs.filter(z => z !== h))), db = polyCoeffs(Dv(h.b)); if (pc && db && deg(pc) === deg(db)) { const k = ndiv(pc[deg(pc)], db[deg(db)]); if (pZero(pAdd(pc, pScale(db, nneg(k))))) { const e1 = nadd(h.e, ONE); return S(MUL([k, POW(e1, MONE), POW(h.b, e1)])); } }
    }
    if (fs.length === 2) for (const [a, b] of [[fs[0], fs[1]], [fs[1], fs[0]]]) {      // f(u)·u′
      const c = [a.t === 'fn' ? a.u : null, a.t === 'pow' ? a.b : null].filter(z => z && hasX(z) && z.t !== 'var');
      for (const u of c) { const q = S(MUL([b, POW(Dv(u), MONE)])); if (isNum(q)) { const h = S(replaceKey(a, key(u), T_)); if (!hasX(h)) { const hx = S(tToX(h)); if (isTableInt(hx)) { const r = solve(hx, 9); if (r) return S(MUL([q, subs(r.F, u)])); } } } }
    }
    return null;
  }
  function* mPartsAny(f, dep) {                    // P(x)·G: dv = G dx, если G интегрируется; u — ln, arctg… с любым dv
    if (dep > 5 || f.t !== 'mul') return;
    const P = f.a.filter(g => hasX(g) && polyCoeffs(g)), cs = f.a.filter(g => !hasX(g)), G = f.a.filter(g => hasX(g) && !P.includes(g));
    if (P.length && G.length && deg(polyCoeffs(mk(P))) <= 3) { const Gn = S(mk(G)); if (!rat(Gn)) { const r = solve(Gn, dep + 1); if (r && r.F) yield partsStep(S(MUL(cs.concat(P))), Gn, r.F, r); } }
    for (const g of f.a) if (isUfn(g)) { const rest = S(mk(f.a.filter(q => q !== g))); if (!hasX(rest)) continue; const r = solve(rest, dep + 1); if (r) yield partsStep(g, rest, r.F, r); }
  }
  function* mPyth(f) {                             // sin²x/(1 + cos x) = 1 − cos x: заменяем sin² = 1 − cos² и сокращаем
    const fs = f.t === 'mul' ? f.a : [f];
    for (const c of ['cos', 'sin']) {
      const s1 = c === 'cos' ? 'sin' : 'cos', g = fs.find(q => q.t === 'pow' && q.b.t === 'fn' && q.b.f === s1 && isInt(q.e) && q.e.p >= 2n && q.e.p % 2n === 0n); if (!g) continue;
      const u = g.b.u, ku = key(u), rest = fs.filter(q => q !== g); if (!rest.some(hasX)) continue;
      const w = n => { if (!hasX(n)) return n; if (n.t === 'fn') { if (n.f === c && key(n.u) === ku) return X; throw 0; } if (n.t === 'var') throw 0; if (n.t === 'pow') { if (!isInt(n.e)) throw 0; return POW(w(n.b), n.e); } return n.t === 'add' ? ADD(n.a.map(w)) : MUL(n.a.map(w)); };
      let G; try { G = rat(S(MUL(rest.map(w)))); } catch (e) { continue; } if (!G || deg(G[1]) < 1) continue;
      const om = ADD([ONE, MUL([MONE, POW(X, N(2))])]);
      for (const kk of g.e.p > 2n ? [1n, g.e.p / 2n] : [1n]) {
      const P = rat(S(MUL([ratNode(G[0], G[1]), POW(om, N(kk))]))); if (!P || deg(P[1]) >= deg(G[1])) continue;
      const left = g.e.p - 2n * kk, res = S(MUL([left ? POW(g.b, N(left)) : ONE, subs(deg(P[1]) >= 1 ? S(ratNode(P[0], P[1])) : polyNode(P[0]), FN(c, u))])), uh = R(u), A = uh.length > 9 ? par(uh) : ' ' + uh, sq = f1 => f1 + '<sup>2</sup>' + A;
      yield { m: 'rw', trust: true, form: [It(ONE, res)], pre: [NL(HW('основное тождество') + sq(s1) + ' = 1 − ' + sq(c) + ' = (1 − ' + c + A + ')(1 + ' + c + A + ')' + ', сокращаем дробь')] }; }
    }
  }
  const scaled = M => { const G = function* (f, dep) {
    let hit = false; for (const st of M(f, dep)) { hit = true; yield st; } if (hit) return;
    let u = null, bad = false; (function sc(n) { if (bad || !hasX(n)) return; if (n.t === 'var') { bad = true; return; } if (n.t === 'fn') { if (!['sin', 'cos', 'tan', 'cot'].includes(n.f)) { bad = true; return; } if (!u) u = n.u; else if (key(u) !== key(n.u)) bad = true; return; } if (n.a) n.a.forEach(sc); if (n.b) { sc(n.b); sc(n.e); } })(f);
    if (bad || !u || u.t === 'var') return; const l = linear(u); if (!l || !isVal(l.b, 0) || !isNum(l.a)) return;
    const k1 = POW(l.a, MONE), uh = R(u), ux = R(S(MUL([HALF, u])));
    const PX = '\u0005', tx = h => h.split('d<i>x</i>').join('\u0006').split('tg ' + frac('<i>x</i>', '2')).join(ux === '<i>x</i>' ? 'tg \u0004' : 'tg(\u0003)').replace(/<i>x<\/i>/g, PX).replace(/ \u0005/g, PX).replace(/\u0005/g, par(uh)).replace(/\u0006/g, 'd' + par(uh)).replace(/\u0004/g, '<i>x</i>').replace(/\u0003/g, ux);
    for (const st of M(S(replaceKey(f, key(u), X)), dep)) { if (st.m !== 'sub' || st.subFn || st.dom || st.form.length !== 1 || !st.nodu) return;
      const ks = R(S(k1)); const pre0 = (st.pre0 || []).map(tx);
      yield Object.assign({}, st, { u: S(subs(st.u, u)), sub: S(subs(st.sub, u)), du: S(MUL([l.a, subs(st.du, u)])), form: [It(ONE, MUL([k1, st.form[0].g]))], rawH: st.rawH && ks + DOT + st.rawH, pre0: pre0.concat([NL('d' + par(uh) + ' = ' + R(l.a) + 'd' + I('x') + ' ⇒ d' + I('x') + ' = ' + ks + DOT + 'd' + par(uh))]) }); }
  }; Object.defineProperty(G, 'name', { value: M.name }); return G; };
  function* mExpRoot(f) {                          // R(eˣ, √(a·eˣ + b)): сразу t = корень
    let rt = null, bad = false, k = null; const isE = n => n.t === 'fn' && n.f === 'exp' && linear(n.u) && isVal(linear(n.u).b, 0);
    (function sc(n) { if (bad || !hasX(n)) return; if (isE(n)) { const a = linear(n.u).a; if (!isNum(a)) { bad = true; return; } if (!k || Math.abs(nval(a)) < Math.abs(nval(k))) k = a.p < 0n ? nneg(a) : a; return; } if (n.t === 'pow' && isNum(n.e) && n.e.q > 1n) { if (rt && (key(rt.b) !== key(n.b) || rt.q !== n.e.q)) { bad = true; return; } rt = { b: n.b, q: n.e.q }; sc(n.b); return; } if (n.t === 'var' || n.t === 'fn') { bad = true; return; } if (n.a) n.a.forEach(sc); if (n.b) { if (hasX(n.e)) { bad = true; return; } sc(n.b); } })(f);
    if (bad || !rt || !k || rt.b.t !== 'add' || rt.b.a.length !== 2) return;
    const c0 = rt.b.a.find(q => !hasX(q)), et = rt.b.a.find(hasX); if (!c0 || !et || !isNum(c0)) return; const a = S(MUL([et, FN('exp', MUL([nneg(k), X]))])); if (hasX(a) || !isNum(a)) return;
    const q = N(rt.q), T = POW(X, q), E = S(MUL([POW(a, MONE), ADD([T, nneg(c0)])]));      // eᵏˣ = (t^q − b)/a
    const w = n => { if (!hasX(n)) return n; if (isE(n)) { const m = ndiv(linear(n.u).a, k); if (!isInt(m)) throw 0; return POW(E, m); } if (n.t === 'pow') { if (isNum(n.e) && n.e.q > 1n) return POW(X, N(n.e.p)); return POW(w(n.b), n.e); } if (n.t === 'add') return ADD(n.a.map(w)); if (n.t === 'mul') return MUL(n.a.map(w)); throw 0; };
    let g; try { g = w(f); } catch (e) { return; } const dx = S(MUL([POW(k, MONE), q, POW(X, N(rt.q - 1n)), POW(ADD([T, nneg(c0)]), MONE)])), r = rat(S(MUL([g, dx]))); if (!r) return;
    const kid = deg(r[1]) >= 1 ? S(ratNode(r[0], r[1])) : polyNode(r[0]), back = POW(rt.b, N(1n, rt.q)), tt = I('t'), ek = R(FN('exp', MUL([k, X])));
    yield subStep(back, ONE, kid, { nodu: true, rawH: rawT(MUL([g, dx])), rawNote: 'упрощаем', pre0: [NL(HW('замена') + tt + ' = ' + R(back) + ' ⇒ ' + ek + ' = ' + tH(E)), NL('дифференцируем: ' + (isVal(k, 1) ? '' : R(k)) + ek + 'd' + I('x') + ' = ' + tH(S(Dv(E))) + 'd' + tt + ' ⇒ d' + I('x') + ' = ' + tH(dx) + ' d' + tt)] });
  }
  function* mRootInner(f) {                        // F(g, √(a·g + b))·g′ → сразу t = √(a·g + b)
    let k = 0; for (const c of subCands(f)) { if (++k > 6) break; if (c.u.t === 'var' || linear(c.u)) continue;
      let rt = null, bad = false; (function sc(n) { if (bad || !hasX(n)) return; if (n.t === 'pow' && isNum(n.e) && n.e.q > 1n) { if (!linear(n.b) || (rt && (key(rt.b) !== key(n.b) || rt.q !== n.e.q))) { bad = true; return; } rt = { b: n.b, q: n.e.q }; return; } if (n.t === 'fn') { bad = true; return; } if (n.a) n.a.forEach(sc); if (n.b) { if (hasX(n.e)) { bad = true; return; } sc(n.b); } })(c.qx);
      if (bad || !rt || rt.b.t === 'var') continue; const l = linear(rt.b); if (!l || !isNum(l.a) || !isNum(l.b) || isVal(l.b, 0)) continue;
      const E = S(MUL([POW(l.a, MONE), ADD([POW(X, N(rt.q)), nneg(l.b)])])), dE = S(Dv(E));
      const w = n => !hasX(n) ? n : n.t === 'pow' && isNum(n.e) && n.e.q > 1n ? POW(X, N(n.e.p)) : n.t === 'var' ? E : n.t === 'pow' ? POW(w(n.b), n.e) : n.t === 'add' ? ADD(n.a.map(w)) : MUL(n.a.map(w));
      const raw = MUL([w(c.qx), dE]), r = rat(S(raw)); if (!r) continue; const kid = deg(r[1]) >= 1 ? S(ratNode(r[0], r[1])) : polyNode(r[0]);
      const back = S(subs(POW(rt.b, N(1n, rt.q)), c.u)), tt = I('t'), gh = R(c.u);
      yield subStep(back, ONE, kid, { nodu: true, rawH: rawT(raw), rawNote: 'упрощаем', pre0: [NL(HW('замена') + tt + ' = ' + R(back) + ' ⇒ ' + gh + ' = ' + tH(E)), NL('дифференцируем: ' + wm(S(c.du)) + ' d' + I('x') + ' = ' + tH(dE) + ' d' + tt)] });
    }
  }
  function* mPartsDen(f) {                         // P(x)·eᵃˣ/(x + b)ⁿ: u = P·eᵃˣ, dv = dx/(x + b)ⁿ — множитель x + b сокращается
    if (f.t !== 'mul') return; const d = f.a.find(q => q.t === 'pow' && isInt(q.e) && q.e.p <= -2n && linear(q.b)); if (!d) return;
    const rest = f.a.filter(q => q !== d), u = mk(rest.filter(hasX)); if (!rest.some(q => q.t === 'fn' && q.f === 'exp')) return;
    const cs = rest.filter(q => !hasX(q)), l = linear(d.b), n1 = nadd(d.e, ONE), V = S(MUL([POW(l.a, MONE), POW(n1, MONE), POW(d.b, n1)]));
    if (cs.length) return; yield partsStep(u, d, V);
  }
  function* mScale(f) {                           // все sin, cos… от одного kx → t = kx
    let u = null, bad = false; (function sc(n) { if (bad || !hasX(n)) return; if (n.t === 'var') { bad = true; return; } if (n.t === 'fn' && ['sin', 'cos', 'tan', 'cot'].includes(n.f)) { if (!u) u = n.u; else if (key(u) !== key(n.u)) bad = true; return; } if (n.a) n.a.forEach(sc); if (n.b) { sc(n.b); sc(n.e); } if (n.u) sc(n.u); })(f);
    if (bad || !u || u.t === 'var') return; const l = linear(u); if (!l || isVal(l.a, 0)) return;
    yield subStep(u, l.a, S(MUL([POW(l.a, MONE), replaceKey(f, key(u), X)])));
  }
  function* mSinCosSum(f) {                       // (a·sin x + b·cos x)·R(sin 2x): u = sin x ∓ cos x
    const s2 = S(FN('sin', MUL([N(2), X]))), ks = key(s2), sc = FN('sin', X), cc = FN('cos', X);
    const fs = f.t === 'mul' ? f.a : [f], has = n => n.t === 'fn' ? key(n) === ks : n.a ? n.a.some(has) : n.b ? has(n.b) : false;
    const H = fs.filter(has), L = fs.filter(q => !has(q) && hasX(q)), K = fs.filter(q => !hasX(q)); if (!H.length || L.length !== 1) return;
    const co = z => { let a = ZERO, b = ZERO; for (const t of z.t === 'add' ? z.a : [z]) { const c = t.t === 'mul' ? t.a.filter(q => !hasX(q)) : [], x = t.t === 'mul' ? mk(t.a.filter(hasX)) : t, k = c.length ? S(mk(c)) : ONE; if (!isNum(k)) return null; if (key(x) === key(sc)) a = nadd(a, k); else if (key(x) === key(cc)) b = nadd(b, k); else return null; } return [a, b]; };
    const ab = co(L[0]); if (!ab) return; const [a, b] = ab, h = mk(H), T2 = POW(X, N(2));
    const inner = w => S(MUL(K.concat([subsKey(h, ks, w)])));
    if (key(a) === key(b)) { yield subStep(ADD([sc, MUL([MONE, cc])]), ADD([sc, cc]), S(MUL([a, inner(ADD([ONE, MUL([MONE, T2])]))])), { nodu: true, pre0: [NL(HW('замена') + I('t') + ' = sin ' + I('x') + ' − cos ' + I('x') + ', d' + I('t') + ' = (cos ' + I('x') + ' + sin ' + I('x') + ')d' + I('x')), NL(I('t') + '<sup>2</sup> = 1 − sin 2' + I('x') + ' ⇒ sin 2' + I('x') + ' = 1 − ' + I('t') + '<sup>2</sup>')] }); return; }
    if (key(a) === key(nneg(b))) { yield subStep(ADD([sc, cc]), ADD([cc, MUL([MONE, sc])]), S(MUL([b, inner(ADD([T2, MONE]))])), { nodu: true, pre0: [NL(HW('замена') + I('t') + ' = sin ' + I('x') + ' + cos ' + I('x') + ', d' + I('t') + ' = (cos ' + I('x') + ' − sin ' + I('x') + ')d' + I('x')), NL(I('t') + '<sup>2</sup> = 1 + sin 2' + I('x') + ' ⇒ sin 2' + I('x') + ' = ' + I('t') + '<sup>2</sup> − 1')] }); return; }
    const p = ndiv(nadd(a, b), N(2)), q = ndiv(nsub(b, a), N(2)), sp = ADD([sc, cc]), sm = ADD([cc, MUL([MONE, sc])]);
    yield { m: 'rw', trust: true, form: [It(p, MUL(K.concat([sp, h]))), It(q, MUL(K.concat([sm, h])))], pre: [NL(HW('готовим дифференциалы') + R(L[0]) + ' = ' + (isVal(p, 1) ? '' : R(p) + '·') + '(sin ' + I('x') + ' + cos ' + I('x') + ')' + (q.p < 0n ? ' − ' : ' + ') + (isVal(q, 1) || isVal(q, -1) ? '' : R(q.p < 0n ? nneg(q) : q) + '·') + '(cos ' + I('x') + ' − sin ' + I('x') + ')')] };
  }
  function subsKey(n, k, by) { return replaceKey(n, k, by); }
  function* mTrigOddR(f) {
    let r; const seen = new Set(); const w = (n, c) => { if (!hasX(n)) return n; if (n.t === 'var') throw 0; if (n.t === 'fn') { if (n.u.t !== 'var' || !['sin', 'cos', 'tan', 'cot'].includes(n.f)) throw 0; seen.add(n.f); const S1 = c === 'cos' ? { t: 'const', name: 'T' } : X, C1 = c === 'cos' ? X : { t: 'const', name: 'T' }; return n.f === 'sin' ? S1 : n.f === 'cos' ? C1 : n.f === 'tan' ? MUL([S1, POW(C1, MONE)]) : MUL([C1, POW(S1, MONE)]); } if (n.t === 'pow') { if (!isInt(n.e)) throw 0; return POW(w(n.b, c), n.e); } return n.t === 'add' ? ADD(n.a.map(z => w(z, c))) : MUL(n.a.map(z => w(z, c))); };
    { const pf = q => (q.t === 'fn' && (q.f === 'sin' || q.f === 'cos')) || (q.t === 'pow' && isInt(q.e) && pf(q.b)); if ((f.t === 'mul' ? f.a : [f]).every(q => !hasX(q) || pf(q))) return; }
    const om = ADD([ONE, MUL([MONE, POW(X, N(2))])]), tt = I('t');
    for (const c of ['cos', 'sin']) {               // t = c, s — второй; R(−s) = −R(s)
      const sfn = c === 'cos' ? 'sin' : 'cos', ref = c === 'cos' ? x => -x : x => Math.PI - x;
      let ok = 0; for (const x of [0.3, 0.8, 1.2, 2.1, 2.7]) { const a = evalNode(f, x), b = evalNode(f, ref(x)); if (!isFinite(a) || !isFinite(b)) continue; if (Math.abs(a + b) > 1e-9 * (1 + Math.abs(a))) { ok = -99; break; } ok++; } if (ok < 3) continue;
      try { r = w(f, c); } catch (e) { return; }
      // R/s — функция от s²: собираем P(t) + s·Q(t), s² = 1 − t²
      const mulP = (a, b) => [ADD([MUL([a[0], b[0]]), MUL([om, a[1], b[1]])]), ADD([MUL([a[0], b[1]]), MUL([a[1], b[0]])])], nrm = q => { const z = rat(S(q)); if (!z) throw 0; return deg(z[1]) >= 1 ? S(ratNode(z[0], z[1])) : polyNode(z[0]); };
      const inv = a => { const d = nrm(ADD([MUL([a[0], a[0]]), MUL([MONE, om, a[1], a[1]])])); return [nrm(MUL([a[0], POW(d, MONE)])), nrm(MUL([MONE, a[1], POW(d, MONE)]))]; };
      const ev = n => { if (n.t === 'const' && n.name === 'T') return [ZERO, ONE]; if (n.t === 'num' || n.t === 'const' || n.t === 'var') return [n, ZERO]; if (n.t === 'add') { const q = n.a.map(ev); return [nrm(ADD(q.map(z => z[0]))), nrm(ADD(q.map(z => z[1])))]; } if (n.t === 'mul') return n.a.map(ev).reduce((a, b) => mulP(a, b).map(nrm)); if (n.t === 'pow') { let k = Number(n.e.p), b = ev(n.b); if (k < 0) { b = inv(b); k = -k; } if (k > 12) throw 0; let o = [ONE, ZERO]; for (let i = 0; i < k; i++) o = mulP(o, b).map(nrm); return o; } throw 0; };
      let q; try { q = ev(r); if (!isVal(q[0], 0)) continue; q = nrm(MUL([c === 'cos' ? MONE : ONE, q[1]])); } catch (e) { continue; }
      const sg = c === 'cos' ? MONE : ONE;
      let more = [], rawH; try {
        let g0 = S(MUL([f, POW(FN(sfn, X), MONE)]));
        const z = n => { if (!hasX(n)) return n; if (n.t === 'fn') { if (n.f === c) return X; throw 0; } if (n.t === 'pow') { if (n.b.t === 'fn' && n.b.f === sfn) { if (n.e.p % 2n !== 0n) throw 0; return isVal(n.e, 2) ? om : POW(om, N(n.e.p / 2n)); } return POW(z(n.b), n.e); } return n.t === 'add' ? ADD(n.a.map(z)) : MUL(n.a.map(z)); };
        let g1; try { g1 = z(g0); } catch (e) { const fa = f.t === 'mul' ? f.a : [f]; let hit = null;      // делим на s сумму почленно
          for (let i = 0; i < fa.length && !hit; i++) if (fa[i].t === 'add') { const h = S(MUL(fa.map((q, j) => j === i ? ADD(q.a.map(t => S(MUL([t, POW(FN(sfn, X), MONE)])))) : q))); try { g1 = z(h); hit = h; } catch (e2) {} }
          if (!hit) throw 0; g0 = hit; }
        const rr = rawT(MUL([sg, g1])); const br = g0.t === 'add' ? par(R(g0)) : R(g0);
        if (rr && size(g0) <= size(f) + 6) { rawH = rr; more = [NL(R(f) + ' d' + I('x') + ' = ' + br + DOT + sfn + ' ' + I('x') + ' d' + I('x') + ', где ' + sfn + ' ' + I('x') + ' d' + I('x') + ' = ' + (c === 'cos' ? '−' : '') + 'd' + tt)]; }
      } catch (e) { more = []; rawH = undefined; }
      yield subStep(FN(c, X), MUL([sg, FN(sfn, X)]), q, { nodu: true, rawH, rawNote: 'упрощаем', pre0: [NL(HW('функция нечётна относительно ' + sfn + ' ' + I('x')) + 'при замене ' + sfn + ' ' + I('x') + ' → −' + sfn + ' ' + I('x') + ' она меняет знак ⇒ ' + tt + ' = ' + c + ' ' + I('x')), NL('d' + tt + ' = ' + (c === 'cos' ? '−' : '') + sfn + ' ' + I('x') + ' d' + I('x') + ', ' + sfn + '<sup>2</sup>' + I('x') + ' = 1 − ' + tt + '<sup>2</sup>: отделяем один множитель ' + sfn + ' ' + I('x') + ' для d' + tt)].concat(more) });
    }
  }
  function* mTrigGen(f) {                          // sin x·R(cos x), cos x·R(sin x), в том числе под корнями
    let any = false, root = false; const chk = n => { if (n.t === 'fn') { if (!['sin', 'cos'].includes(n.f)) throw 0; const l = linear(n.u); if (!l || !isVal(l.b, 0) || !(isVal(l.a, 1) || isVal(l.a, 2))) throw 0; any = true; return; } if (n.t === 'var') throw 0; if (n.a) n.a.forEach(chk); if (n.b) { if (!isNum(n.e)) throw 0; if (!isInt(n.e)) root = true; chk(n.b); } };
    try { chk(f); } catch (e) { return; } if (!any || !root) return;
    const T2 = POW(X, N(2)), om = ADD([ONE, MUL([MONE, T2])]), tt = I('t');
    for (const c of ['cos', 'sin']) {              // t = c; второй — s, dt = ∓s dx
      const s = c === 'cos' ? 'sin' : 'cos';
      // n → {n, k}: k — степень s
      const w = n => { if (!hasX(n)) return { n, k: ZERO };
        if (n.t === 'fn') { const dbl = isVal(linear(n.u).a, 2); if (dbl) return n.f === 'cos' ? { n: c === 'cos' ? ADD([MUL([N(2), T2]), MONE]) : ADD([ONE, MUL([N(-2), T2])]), k: ZERO } : { n: MUL([N(2), X]), k: ONE }; return n.f === c ? { n: X, k: ZERO } : { n: ONE, k: ONE }; }
        if (n.t === 'mul') { const q = n.a.map(w); return { n: MUL(q.map(z => z.n)), k: q.reduce((a, z) => nadd(a, z.k), ZERO) }; }
        if (n.t === 'pow') { const q = w(n.b); return { n: POW(q.n, n.e), k: nmul(q.k, n.e) }; }
        const q = n.a.map(w); if (q.some(z => !isInt(z.k) || z.k.p % 2n !== q[0].k.p % 2n)) throw 0; const m = q.reduce((a, z) => z.k.p < a ? z.k.p : a, q[0].k.p);
        return { n: ADD(q.map(z => MUL([z.n, POW(om, N((z.k.p - m) / 2n))]))), k: N(m) }; };
      let r; try { r = w(f); } catch (e) { continue; }
      const k = nsub(r.k, ONE), h = ndiv(k, N(2)); if (!isInt(k)) continue;       // f dx = n·sᵏ·(s dx)
      const sg = c === 'cos' ? MONE : ONE, dom = isInt(h) ? undefined : [FN(s, X)];
      yield subStep(FN(c, X), MUL([sg, FN(s, X)]), S(MUL([sg, r.n].concat(isInt(h) ? [POW(om, h)] : [POW(ADD([ONE, X]), h), POW(ADD([ONE, MUL([MONE, X])]), h)]))), { nodu: true, dom, pre0: [NL(HW('замена') + tt + ' = ' + c + ' ' + I('x') + ', d' + tt + ' = ' + (c === 'cos' ? '−' : '') + s + ' ' + I('x') + ' d' + I('x') + ', ' + s + '<sup>2</sup>' + I('x') + ' = 1 − ' + tt + '<sup>2</sup>' + (dom ? ' (считаем ' + s + ' ' + I('x') + ' &gt; 0, тогда ' + s + ' ' + I('x') + ' = √(1 − ' + tt + '<sup>2</sup>))' : ''))] });
    }
  }
  function* mTanFrac(f) {                          // sinᵃx·cosᵇx, a + b — чётное целое: t = tg x
    const q = trigMono(f); if (!q || (isInt(q.a) && isInt(q.b)) || !isInt(nadd(q.a, q.b)) || nadd(q.a, q.b).p % 2n !== 0n) return;
    const s = nadd(q.a, q.b), T2 = POW(X, N(2)), op = ADD([ONE, T2]), tt = I('t'), xl = xlH(q.L), dg = q.a.q;
    yield subStep(FN('tan', q.L), ONE, S(MUL([q.c, POW(q.lin.a, MONE), POW(X, q.a), POW(op, nsub(ndiv(nneg(s), N(2)), ONE))])), { nodu: true, dom: [FN('tan', q.L), FN('cos', q.L)], pre0: [NL(HW('сумма показателей чётная') + R(q.a) + ' + ' + par(R(q.b)) + ' = ' + R(s) + ' ⇒ выражаем через тангенс'), NL('sin<sup>' + R(q.a) + '</sup>' + xl + DOT + 'cos<sup>' + R(q.b) + '</sup>' + xl + ' = tg<sup>' + R(q.a) + '</sup>' + xl + (isVal(s, 0) ? '' : DOT + 'cos<sup>' + R(s) + '</sup>' + xl)), NL(tt + ' = tg ' + xl + ', cos<sup>2</sup>' + xl + ' = ' + frac('1', '1 + ' + tt + '<sup>2</sup>') + ', d' + I('x') + ' = ' + (isVal(q.lin.a, 1) ? '' : frac('1', R(q.lin.a))) + frac('d' + tt, '1 + ' + tt + '<sup>2</sup>'))] });
  }
  function* mLinPair(f) {                          // (l₁)ᵃ(l₂)ᵇ, a + b ∈ ℤ: → (l₁/l₂)ᵃ·l₂ᵃ⁺ᵇ
    const fs = [], flat = g => { if (g.t === 'mul') g.a.forEach(flat); else if (g.t === 'pow' && isNum(g.e) && !isInt(g.e) && g.b.t === 'mul') g.b.a.forEach(h => flat(h.t === 'pow' && isNum(h.e) ? POW(h.b, nmul(h.e, g.e)) : POW(h, g.e))); else fs.push(g); }; flat(f);
    const fr = fs.filter(g => g.t === 'pow' && isNum(g.e) && !isInt(g.e) && hasX(g)); if (fr.length !== 2 || fr.some(g => !linear(g.b)) || !isInt(nadd(fr[0].e, fr[1].e))) return;
    const [p, q] = fr, oth = fs.filter(g => !fr.includes(g)); if (!oth.every(g => rat(g))) return;
    const g = S(MUL(oth.concat([POW(q.b, nadd(p.e, q.e)), POW(MUL([p.b, POW(q.b, MONE)]), p.e)]))); if (key(g) === key(f)) return;
    yield { m: 'rw', form: [It(ONE, g)], dom: [p.b, q.b], pre: [NL(HW('сумма показателей целая') + R(p.e) + ' + ' + par(R(q.e)) + ' = ' + R(nadd(p.e, q.e)) + ' ⇒ собираем дробь под корнем: ' + R(p) + DOT + R(q) + ' = ' + R(S(POW(MUL([p.b, POW(q.b, MONE)]), p.e))) + (isVal(nadd(p.e, q.e), 0) ? '' : DOT + R(S(POW(q.b, nadd(p.e, q.e)))))) ] };
  }
  function* mPullX(f) {                            // (xᵏ·Q)ᵉ → x^(ke)·Qᵉ при x > 0
    let t = null; (function sc(n) { if (t) return; if (n.t === 'pow' && isNum(n.e) && !isInt(n.e) && n.b.t === 'add') { const P = polyCoeffs(n.b); if (P) { let z = 0; while (z < deg(P) && isVal(P[z], 0)) z++; if (z && z < deg(P)) { t = { n, z, Q: P.slice(z) }; return; } } } if (n.a) n.a.forEach(sc); if (n.b) { sc(n.b); sc(n.e); } if (n.u) sc(n.u); })(f); if (!t) return;
    const rep = MUL([POW(X, nmul(N(t.z), t.n.e)), POW(polyNode(t.Q), t.n.e)]), g = S(replaceKey(f, key(t.n), rep)); if (key(g) === key(f)) return;
    yield { m: 'rw', form: [It(ONE, g)], dom: [X], pre: [NL(HW('выносим ' + I('x') + ' из-под корня') + R(t.n) + ' = ' + R(rep) + ' (при ' + I('x') + ' &gt; 0)')] };
  }
  function* mConj3(f) {                            // 1/(a + √b + √c)
    const fs = f.t === 'mul' ? f.a : [f], i = fs.findIndex(g => g.t === 'pow' && isVal(g.e, -1) && g.b.t === 'add' && g.b.a.length === 3); if (i < 0) return;
    const D = fs[i].b, isR = z => z.t === 'pow' && isNum(z.e) && z.e.q === 2n; if (D.a.filter(isR).length < 2) return;
    for (const z of D.a.filter(isR)) { const conj = S(ADD(D.a.filter(q => q !== z).concat([MUL([MONE, z])]))), den = S(expandAll(ADD([POW(ADD(D.a.filter(q => q !== z)), N(2)), MUL([MONE, z, z])]))); if (den.t === 'add') continue;
      const g = S(expandAll(MUL(fs.filter((_, j) => j !== i).concat([conj, POW(den, MONE)])))); yield { m: 'rw', trust: true, form: [It(ONE, g)], pre: [NL(HW('домножаем на сопряжённое') + R(conj) + ': в знаменателе ' + par(R(D)) + DOT + par(R(conj)) + ' = ' + R(den))] }; }
  }
  function* mCyclo(f) {                            // xᵐ/(xⁿ ± 1): корни из ∓1
    const r = rat(f); if (!r) return; const [A, B] = r, n = deg(B); if (n < 5 || n > 12 || factorQ(B) || B.slice(1, -1).some(v => !isVal(v, 0)) || !(isVal(B[0], 1) || isVal(B[0], -1)) || deg(A) >= n) return;
    const nzA = A.map((v, i) => [v, i]).filter(q => !isVal(q[0], 0)); if (nzA.length > 1) { yield { m: 'split', trust: true, form: nzA.map(([v, i]) => It(v, S(MUL([POW(X, N(i)), POW(polyNode(B), MONE)])))), pre: [NL('делим почленно на знаменатель')] }; return; }
    const m = nzA[0][1], plus = isVal(B[0], 1), sg = plus ? -1 : 1, parts = [], facs = [], cs = k => FN('cos', MUL([k, CPI])), sn = k => FN('sin', MUL([k, CPI]));
    for (let k = 0; k <= n; k++) { const th = plus ? N(2 * k + 1, n) : N(2 * k, n), v = nval(th); if (v > 1 + 1e-9) break; const M = N(sg, n);
      if (v < 1e-9) { parts.push(MUL([M, LNA(ADD([X, MONE]))])); facs.push('(' + I('x') + ' − 1)'); }
      else if (Math.abs(v - 1) < 1e-9) { parts.push(MUL([M, N((m + 1) % 2 ? -1 : 1), LNA(ADD([X, ONE]))])); facs.push('(' + I('x') + ' + 1)'); }
      else { const T1 = nmul(th, N(m + 1)), q = S(ADD([POW(X, N(2)), MUL([N(-2), cs(th), X]), ONE])); facs.push(par(R(q)));
        parts.push(MUL([M, cs(T1), FN('ln', q)]), MUL([M, N(-2), sn(T1), FN('arctan', MUL([ADD([X, MUL([MONE, cs(th)])]), POW(sn(th), MONE)]))])); } }
    const al = I('α');
    yield { m: 'cyclo', form: [Vl(MUL([nzA[0][0], ADD(parts)]))], pre: [NL(HW('раскладываем знаменатель') + 'корни уравнения ' + I('x') + '<sup>' + n + '</sup> = ' + (plus ? '−1' : '1') + ' лежат на единичной окружности под углами ' + al + ' = ' + frac((plus ? '(2' + I('k') + ' + 1)π' : '2' + I('k') + 'π'), String(n)) + '; сопряжённые пары дают множители ' + I('x') + '<sup>2</sup> − 2' + I('x') + ' cos ' + al + ' + 1'), NL(R(polyNode(B)) + ' = ' + facs.join('')),
      NL(HW('простейшая дробь для каждой пары') + frac(sg < 0 ? '−2' : '2', String(n)) + DOT + frac(I('x') + ' cos ' + (m + 1 === 1 ? '' : m + 1) + al + ' − ' + (m === 0 ? '1' : 'cos ' + (m === 1 ? '' : m) + al), I('x') + '<sup>2</sup> − 2' + I('x') + ' cos ' + al + ' + 1')), NL('её интеграл: ' + frac(sg < 0 ? '−1' : '1', String(n)) + '(cos ' + (m === 0 ? '' : m + 1) + al + DOT + 'ln(' + I('x') + '<sup>2</sup> − 2' + I('x') + ' cos ' + al + ' + 1) − 2 sin ' + (m === 0 ? '' : m + 1) + al + DOT + 'arctg ' + frac(I('x') + ' − cos ' + al, 'sin ' + al) + ')')] };
  }
  function* mShiftTrig(f) {                        // 1/(sin A·sin B), tg A·tg B, A − B = const
    const fs = f.t === 'mul' ? f.a : [f]; if (fs.length !== 2) return; const inv = fs.every(g => g.t === 'pow' && isVal(g.e, -1) && g.b.t === 'fn' && ['sin', 'cos'].includes(g.b.f)), tg = fs.every(g => g.t === 'fn' && g.f === 'tan'); if (!inv && !tg) return;
    const [p, q] = fs.map(g => inv ? g.b : g), l1 = linear(p.u), l2 = linear(q.u); if (!l1 || !l2 || key(l1.a) !== key(l2.a)) return; const d = S(ADD([q.u, MUL([MONE, p.u])])); if (hasX(d) || isVal(d, 0)) return;
    const al = R(p.u), be = R(q.u), dh = R(d);
    if (tg) { yield { m: 'rw', trust: true, form: [It(FN('cos', d), MUL([POW(FN('cos', p.u), MONE), POW(FN('cos', q.u), MONE)])), It(MONE, ONE)], pre: [NL('cos(α − β) = cos α cos β + sin α sin β, делим на cos α cos β: tg α tg β = ' + frac('cos(α − β)', 'cos α cos β') + ' − 1; здесь α = ' + be + ', β = ' + al + ', α − β = ' + dh)] }; return; }
    const same = p.f === q.f, D = FN(same ? 'sin' : 'cos', d), k = POW(D, MONE);
    const form = same ? (p.f === 'sin' ? [It(k, FN('cot', p.u)), It(MUL([MONE, k]), FN('cot', q.u))] : [It(k, FN('tan', q.u)), It(MUL([MONE, k]), FN('tan', p.u))]) : p.f === 'sin' ? [It(k, FN('cot', p.u)), It(k, FN('tan', q.u))] : [It(k, FN('cot', q.u)), It(k, FN('tan', p.u))];
    yield { m: 'rw', form, pre: [NL(HW('приём') + 'домножаем и делим на ' + (same ? 'sin' : 'cos') + ' разности аргументов ' + par(be) + ' − ' + par(al) + ' = ' + dh + ', она постоянна: ' + R(D)), NL('раскрываем ' + (same ? 'sin' : 'cos') + ' разности в числителе и делим почленно')] };
  }
  const primeExp = v => { const o = {}; let [a, b] = [v.p, v.q]; for (const [x, s] of [[a, 1], [b, -1]]) { let y = x; for (let p = 2n; p * p <= y; p++) while (y % p === 0n) { o[p] = (o[p] || 0) + s; y /= p; } if (y > 1n) o[y] = (o[y] || 0) + s; } return o; };
  function* mPowSub(f) {                           // R(aˣ, bˣ…): t = aˣ или t = (a/b)ˣ
    const ps = new Set(); let bad = false, cnt = 0; (function sc(n) { if (bad || !hasX(n)) return; if (n.t === 'var') { bad = true; return; } if (n.t === 'pow' && isNum(n.b) && n.b.p > 0n) { const l = linear(n.e); if (!l || !isNum(l.b)) { bad = true; return; } cnt++; Object.keys(primeExp(n.b)).forEach(p => ps.add(p)); return; } if (n.t === 'pow') { if (!isNum(n.e)) { bad = true; return; } sc(n.b); return; } if (n.t === 'add' || n.t === 'mul') { n.a.forEach(sc); return; } bad = true; })(f);
    if (bad || !cnt || ps.size > 2) return; const [p, q] = [...ps].map(Number).sort((a, b) => b - a), Y = 1.37;
    const w = (n, y) => { if (!hasX(n)) return n; if (n.t === 'pow' && isNum(n.b) && hasX(n.e)) { const l = linear(n.e), e = primeExp(n.b); const c = POW(n.b, l.b); const ep = e[p] || 0, eq = q ? e[q] || 0 : 0; const tot = nmul(l.a, N(ep + eq)); return MUL([c, POW(X, nmul(l.a, N(ep)))].concat(q && y !== null ? [POW(y, tot)] : [])); } if (n.t === 'pow') return POW(w(n.b, y), n.e); return n.t === 'add' ? ADD(n.a.map(z => w(z, y))) : MUL(n.a.map(z => w(z, y))); };
    if (q) { const g1 = w(f, N(1)), g2 = w(f, N(137, 100)); for (const x of [0.4, 1.7, 2.9]) if (Math.abs(evalNode(g1, x) - evalNode(g2, x)) > 1e-9 * (1 + Math.abs(evalNode(g1, x)))) return; }
    const base = q ? N(p, q) : N(p), lnb = FN('ln', base), g = S(MUL([w(f, null), POW(MUL([lnb, X]), MONE)])), tt = I('t'), back = POW(base, X);
    yield subStep(back, MUL([back, lnb]), g, { nodu: true, rawH: null, pre0: [NL(q ? HW('делим числитель и знаменатель') + 'на одинаковую степень ' + q + '<sup>' + I('x') + '</sup>, остаются только степени ' + R(back) : 'все степени выражаем через ' + R(back)), NL(HW('замена') + tt + ' = ' + R(back) + ', d' + tt + ' = ' + R(back) + DOT + 'ln ' + par(R(base)) + ' d' + I('x') + ' ⇒ d' + I('x') + ' = ' + frac('d' + tt, tt + DOT + 'ln ' + par(R(base))))] });
  }
  function* mThSub(f) {                            // R(th x): t = th x
    const th = FN('tanh', X), q = replaceKey(f, key(th), T_); if (hasX(q) || key(q) === key(f)) return; const tt = I('t');
    yield subStep(th, ONE, S(MUL([tToX(q), POW(ADD([ONE, MUL([MONE, POW(X, N(2))])]), MONE)])), { nodu: true, pre0: [NL(HW('замена') + tt + ' = th ' + I('x') + ', d' + tt + ' = ' + frac('d' + I('x'), 'ch<sup>2</sup>' + I('x')) + ' = (1 − ' + tt + '<sup>2</sup>)d' + I('x') + ' ⇒ d' + I('x') + ' = ' + frac('d' + tt, '1 − ' + tt + '<sup>2</sup>'))] });
  }
  function* mXexp(f) {                             // t = x·eˣ
    const ex = FN('exp', X); if (!JSON.stringify(key(f)).includes(key(ex))) return; const q0 = S(MUL([f, POW(MUL([ADD([X, ONE]), ex]), MONE)])), mpE = n => n.t === 'fn' && n.f === 'exp' && linear(n.u) && isVal(linear(n.u).b, 0) ? POW(MUL([T_, POW(X, MONE)]), linear(n.u).a) : n.t === 'add' ? ADD(n.a.map(mpE)) : n.t === 'mul' ? MUL(n.a.map(mpE)) : n.t === 'pow' ? POW(mpE(n.b), n.e) : n, q = S(mpE(q0)), tt = I('t');
    const at = (n, x, t) => evalNode(replaceKey(replaceKey(n, 'x', N(BigInt(Math.round(x * 100)), 100n)), 'T', X), t); let ok = true; for (const t of [0.3, 1.9]) if (!(Math.abs(at(q, 0.7, t) - at(q, 2.3, t)) < 1e-9)) ok = false; if (!ok) return;
    const g = S(tToX(S(replaceKey(q, 'x', ONE)))); const u = S(MUL([X, ex]));
    yield subStep(u, S(Dv(u)), g, { nodu: true, pre0: [NL(HW('замена') + tt + ' = ' + R(u) + ', d' + tt + ' = ' + par('1 + ' + I('x')) + R(ex) + ' d' + I('x')), NL('домножаем числитель и знаменатель на ' + R(ex))] });
  }
  function* mPolyProd(f) {                         // многочлен со скобками
    if (f.t !== 'mul' && f.t !== 'pow') return; const pc = polyCoeffs(f); if (!pc) return;
    const fs = f.t === 'mul' ? f.a : [f], big = fs.find(g => g.t === 'pow' && isInt(g.e) && g.e.p >= 4n && g.b.t !== 'var' && linear(g.b));
    if (big) { const l = linear(big.b), xt = S(MUL([POW(l.a, MONE), ADD([X, MUL([MONE, l.b])])])), rest = fs.filter(g => g !== big), tt = I('t'); const pr = S(expandAll(MUL(rest.map(g => subs(g, xt)).concat([POW(l.a, MONE)])))), g = S(expandAll(MUL([pr, POW(X, big.e)])));
      yield subStep(big.b, l.a, g, { nodu: true, rawH: rawT(MUL([pr, POW(X, big.e)])), rawNote: 'раскрываем скобки', pre0: [NL(HW('замена') + 'чтобы не раскрывать большую степень: ' + tt + ' = ' + R(big.b) + ', ' + I('x') + ' = ' + tH(xt) + ', d' + I('x') + ' = ' + (isVal(l.a, 1) ? '' : isVal(l.a, -1) ? '−' : R(S(POW(l.a, MONE))) + DOT) + 'd' + tt)] }); return; }
    const e = polyNode(pc); if (key(e) === key(f)) return; yield { m: 'rw', trust: true, form: [It(ONE, e)], pre: [NL(HW('раскрываем скобки') + R(f) + ' = ' + R(e))] };
  }
  const METHODS = [mTable, mPolyExp, mPolyProd, mCancelZero, mLinear, mLiouFirst, mCancelParts, mQuad, mTrigOdd, mDSubTable, mTanPow, mCyclo, mQuadPow, mRational, mRatNorm, mBiquad, mTrigProd, mSinCosSum, mPyth, scaled(mTrigOddR), scaled(mTanSub),
    mAlgebraic, mRatSqrt, mFracRoot, mCheb, mRootSub, mInvSub, mExpProd, mExpRoot, mRootInner, mExpSub, mParts, mPartsDen, mPartsTwice, mDSub, mLnSub,
    mHyp, mTrigNorm, mTrigLin, mTanFrac, mTanRewrite, mRatSplit, mConj, mSqrtPull, mBiquadSurd, mSurdQuad, mBinomScale, mArcSub, mLiouville, mPullX, mLinPair, mConj3, mShiftTrig, mPowSub, mThSub, mXexp, mBaseRoot, mTrigGen, mScale, scaled(mWeier), mPartsAny, mEuler, mDistribute, mExpand];
  // ---------- вывод решения по дереву ----------
  const varNode = L => L === 0 ? X : { t: 'const', name: '$' + VARS[L] };
  const RV = (n, L) => L === 0 ? R(n) : R(n).replace(/<i>x<\/i>/g, '<i>' + VARS[L] + '</i>');
  const dH = L => '<span class="dx"> d<i>' + VARS[L] + '</i></span>';
  function remap(h, L) {
    if (!L) return h;
    return h.replace(/<i>t<\/i>/g, '\u0007').replace(/<i>x<\/i>/g, '<i>' + VARS[L] + '</i>').replace(/\u0007/g, '<i>' + VARS[L + 1] + '</i>');
  }
  function tableLike(nd) {
    if (!nd) return true;
    const m = nd.st.m;
    if (m === 'table') return true;
    if (m === 'const' || m === 'sum') return nd.st.form.every(it => it.v !== undefined || tableLike(it.node));
    return false;
  }
  function itemH(it, L) {
    if (it.v !== undefined) { const sp = splitSign(it.v); return { neg: sp.neg, h: wv0(sp.body, L) }; }
    const sp = splitSign(it.c), cc = sp.body;
    let g;
    if (it.back) {
      const kf = it.node.f, bh = RV(it.back, L);
      if (isVal(kf, 1)) g = '∫d(' + bh + ')';
      else if (kf.t === 'pow' && kf.b.t === 'var' && isInt(kf.e) && kf.e.p < 0n) g = '∫' + frac('d(' + bh + ')', (kf.e.p === -1n ? par(bh) : par(bh) + '<sup>' + (-kf.e.p) + '</sup>'));
      else if (kf.t === 'pow' && kf.b.t === 'var' && isNum(kf.e) && kf.e.p < 0n) g = '∫' + frac('d(' + bh + ')', R(S(POW({ t: 'const', name: '$H', h: par(bh) }, nneg(kf.e)))));
      else { const nn = S(replaceKey(kf, 'x', { t: 'const', name: '$H', h: par(bh) })); g = '∫' + (nn.t === 'add' ? par(R(nn)) : R(nn)) + '<span class="dx"> d(' + bh + ')</span>'; }
    }
    else if (isVal(it.node.f, 1)) g = '∫' + dH(L).replace(/<span class="dx"> /, '<span class="dx">');
    else g = '∫' + (it.dispH ? remap(it.dispH, L) : (it.node.f.t === 'add' ? par(RV(it.node.f, L)) : RV(it.node.f, L))) + dH(L);
    return { neg: sp.neg, h: (isVal(cc, 1) ? '' : wv0(cc, L) + DOT) + g };
  }
  function wv0(n, L) { const h = RV(n, L); return n.t === 'add' ? par(h) : h; }
  const lineOf = (items, L) => signed([].concat(...items.map(it => it.v !== undefined && it.v.t === 'add' ? it.v.a.map(t => itemH({ v: t }, L)) : [itemH(it, L)])));
  function unwrapC(c, nn) { while (nn && nn.st.m === 'const') { c = S(MUL([c, nn.st.form[0].c])); nn = nn.st.form[0].node; } return { c, nn }; }
  function niceSum(n) {                              // рациональные слагаемые → одна дробь, если короче
    try {
      const ts = n.t === 'add' ? n.a : [n];
      const t2 = ts.map(t => { const r = rat(t); if (!r || deg(r[1]) < 1) return t; const g = S(ratNode(r[0], r[1])); return size(g) <= size(t) + 2 ? g : t; });
      const n2 = S(ADD(t2)), g = S(combineRat(n2));
      return size(g) <= size(n2) ? g : n2;
    } catch (e) { return n; }
  }
  const varX = L => varNode(L) === X ? X : X;
  function tableName(g, set, v) {
    const V = I(v), l = n => { const q = linear(n); return q && !isVal(q.a, 1); };
    if (isVal(g, 1)) set.add('∫d' + V + ' = ' + V);
    else if (g.t === 'var' || (g.t === 'pow' && g.b.t === 'var' && !isVal(g.e, -1))) set.add('∫' + V + '<sup><i>n</i></sup>d' + V + ' = ' + frac(V + '<sup><i>n</i>+1</sup>', I('n') + ' + 1'));
    else if (g.t === 'pow' && g.b.t === 'var') set.add('∫' + frac('d' + V, V) + ' = ln|' + V + '|');
    else if (g.t === 'pow' && linear(g.b) && isNum(g.e)) { set.add(isVal(g.e, -1) ? '∫' + frac('d' + V, V) + ' = ln|' + V + '|' : '∫' + V + '<sup><i>n</i></sup>d' + V + ' = ' + frac(V + '<sup><i>n</i>+1</sup>', I('n') + ' + 1')); set.add('∫' + I('f') + '(' + I('k') + V + ' + ' + I('b') + ')d' + V + ' = ' + frac('1', I('k')) + I('F') + '(' + I('k') + V + ' + ' + I('b') + ')'); }
    else if (g.t === 'fn') {
      const F = { exp: '∫e<sup>' + V + '</sup>d' + V + ' = e<sup>' + V + '</sup>', sin: '∫sin ' + V + ' d' + V + ' = −cos ' + V, cos: '∫cos ' + V + ' d' + V + ' = sin ' + V, sinh: '∫sh ' + V + ' d' + V + ' = ch ' + V, cosh: '∫ch ' + V + ' d' + V + ' = sh ' + V, tan: '∫tg ' + V + ' d' + V + ' = −ln|cos ' + V + '|', cot: '∫ctg ' + V + ' d' + V + ' = ln|sin ' + V + '|' }[g.f];
      if (F) set.add(F); if (l(g.u)) set.add('∫' + I('f') + '(' + I('k') + V + ' + ' + I('b') + ')d' + V + ' = ' + frac('1', I('k')) + I('F') + '(' + I('k') + V + ' + ' + I('b') + ')');
    }
    else if (g.t === 'pow' && g.b.t === 'fn' && isVal(g.e, -2)) set.add(g.b.f === 'cos' ? '∫' + frac('d' + V, 'cos<sup>2</sup>' + V) + ' = tg ' + V : '∫' + frac('d' + V, 'sin<sup>2</sup>' + V) + ' = −ctg ' + V);
    else if (g.t === 'pow' && g.b.t === 'fn' && isVal(g.e, -1)) set.add(g.b.f === 'sin' ? '∫' + frac('d' + V, 'sin ' + V) + ' = ln|tg ' + frac(V, '2') + '|' : '∫' + frac('d' + V, 'cos ' + V) + ' = ln|tg(' + frac(V, '2') + ' + ' + frac('π', '4') + ')|');
    else if (g.t === 'pow' && !hasX(g.b)) set.add('∫' + I('a') + '<sup>' + V + '</sup>d' + V + ' = ' + frac(I('a') + '<sup>' + V + '</sup>', 'ln ' + I('a')));
  }
  function rawHTML(it, L) {                         // неупрощённая запись табличной первообразной
    const g = it.node.f, vh = it.back ? par(RV(it.back, L)) : I(VARS[L]);
    if (isVal(g, 1)) return { raw: false, h: it.back ? RV(it.back, L) : vh };
    const vp = k => (isVal(k, 1) ? vh : vh + '<sup>' + R(k) + '</sup>');
    if (g.t === 'var') return { raw: true, h: frac(vp(N(2)), '2') };
    if (g.t === 'pow' && g.b.t === 'var' && isNum(g.e)) {
      if (isVal(g.e, -1)) return { raw: false, h: 'ln|' + (it.back ? RV(it.back, L) : vh) + '|' };
      const e1 = nadd(g.e, ONE); return { raw: true, h: frac(vp(e1), R(e1)) };
    }
    const F = it.back ? subs(it.node.F, it.back) : it.node.F;
    const Fs = S(F), ng = splitSign(Fs).neg, one = isVal(splitSign(it.c).body, 1);
    return { raw: !one || ng, h: Fs.t === 'add' || ng ? par(RV(Fs, L)) : RV(Fs, L) };
  }
  function atg(n) {                                 // arctg(tg u) → u (отличается на постоянную на каждом промежутке)
    if (n.t === 'fn') return n.f === 'arctan' && n.u.t === 'fn' && n.u.f === 'tan' ? n.u.u : FN(n.f, atg(n.u));
    if (n.t === 'add') return ADD(n.a.map(atg)); if (n.t === 'mul') return MUL(n.a.map(atg)); if (n.t === 'pow') return POW(atg(n.b), atg(n.e)); return n;
  }
  function renderChain(root, L0, aux) {
    const out = [], eq = h => out.push({ k: 'eq', h }), ex = h => out.push({ k: 'ex', h: h.charAt(0) === '\u0001' ? h.slice(1) : h });
    let L = L0, items = [{ c: ONE, node: root }];
    const backs = [], dom = [];
    eq('∫' + (root.f.t === 'add' ? par(RV(root.f, L)) : RV(root.f, L)) + dH(L));
    let any = false;
    for (let guard = 0; guard < 80; guard++) {
      const i = items.findIndex(it => it.node && !tableLike(it.node));
      if (i < 0) break;
      const it = items[i], nd = it.node, st = nd.st, c = it.c;
      if (L === 0 && st.dom) dom.push(...st.dom);
      const scale = list => list.map(q => {
        if (q.v !== undefined) return { v: S(MUL([c, q.v])) };
        let cc = S(MUL([c, q.c])), nn = q.node;
        while (nn && nn.st.m === 'const') { cc = S(MUL([cc, nn.st.form[0].c])); nn = nn.st.form[0].node; }
        return { c: cc, node: nn, back: q.back, dispH: nn === q.node ? q.dispH : null };
      });
      if (st.m === 'const') { items.splice(i, 1, ...scale(st.form)); continue; }
      if (st.m === 'sum') { items.splice(i, 1, ...scale(st.form)); eq(lineOf(items, L)); any = true; continue; }
      if (st.m === 'sub') {
        const kid = st.form[0];
        const showMid = () => { if (st.mid) { (st.pre0 || []).forEach(h => ex(remap(h, L))); items.splice(i, 1, { c, node: { f: st.mid, st: { m: 'x' } } }); eq(lineOf(items, L)); items.splice(i, 1, it); return true; } return false; };
        if (!st.nodu && !st.lin && kid.node && tableLike(kid.node) && !(it.back)) {
          if (!showMid()) (st.pre0 || []).forEach(h => ex(remap(h, L)));
          { const kp = S(MUL([unwrapC(kid.c, kid.node).c])), uH = RV(st.u, L), dx = 'd' + I(VARS[L]), duH = (isVal(st.du, 1) ? '' : wv0(st.du, L) + ' ') + dx;
            if (!st.pre0) ex(HW('заносим под знак дифференциала') + 'd(' + uH + ') = (' + uH + ')′' + dx + ' = ' + duH + (isNum(kp) && !isVal(kp, 1) ? ' ⇒ ' + (isVal(S(MUL([kp, st.du])), 1) ? '' : wv0(S(MUL([kp, st.du])), L) + ' ') + dx + ' = ' + (isVal(kp, -1) ? '−' : R(kp) + DOT) + 'd(' + uH + ')' : ''));
            else ex(HW('заносим под знак дифференциала') + 'd(' + uH + ') = ' + duH); }
          { const w = unwrapC(S(MUL([c, kid.c])), kid.node); items.splice(i, 1, { c: w.c, node: w.nn, back: st.u }); }
          eq(lineOf(items, L)); any = true; continue;
        }
        if (items.length === 1) {
          if (st.pre0 && !(st.mid && showMid())) st.pre0.forEach(h => ex(remap(h, L)));
          if (!st.nodu && st.pre0 && !st.lin) ex(HW('замена') + I(VARS[L + 1]) + ' = ' + RV(st.u, L) + ', d' + I(VARS[L + 1]) + ' = ' + (isVal(st.du, 1) ? '' : wv0(st.du, L)) + 'd' + I(VARS[L]));
          else if (st.pre0) {}
          else if (st.lin) { (st.pre || []).forEach(h => ex(remap(h, L))); ex(HW('замена') + I(VARS[L + 1]) + ' = ' + RV(st.u, L) + ', d' + I(VARS[L + 1]) + ' = d' + I(VARS[L])); }
          else { const kp = unwrapC(kid.c || ONE, kid.node).c, T1 = I(VARS[L + 1]), dx = 'd' + I(VARS[L]);
            ex(HW('замена') + T1 + ' = ' + RV(st.u, L) + ', d' + T1 + ' = ' + (isVal(st.du, 1) ? '' : wv0(st.du, L) + ' ') + dx + (isNum(kp) && !isVal(kp, 1) ? ' ⇒ ' + (isVal(S(MUL([kp, st.du])), 1) ? '' : wv0(S(MUL([kp, st.du])), L) + ' ') + dx + ' = ' + (isVal(kp, -1) ? '−' : R(kp) + DOT) + 'd' + T1 : '')); }
          backs.push({ sub: st.u, keepT: st.keepT, L, subFn: st.subFn, sgn: st.sgn, f: nd.f });
          { const w = unwrapC(S(MUL([c, kid.c])), kid.node), after = lineOf([{ c: w.c, node: w.nn }], L + 1), rh = st.rawH && (isVal(c, 1) ? '' : wv0(c, L) + DOT) + '∫' + remap(st.rawH, L) + dH(L + 1);
            if (rh && rh !== after) { eq(rh); if (st.rawEx) st.rawEx.forEach(h => ex(remap(h, L))); else ex(remap(st.rawNote || 'упрощаем: приводим к общему знаменателю и сокращаем на (1 + ' + I('t') + '<sup>2</sup>)', L)); } }
          L++;
          items = kid.v !== undefined ? [{ v: S(MUL([c, kid.v])) }] : (() => { const w = unwrapC(S(MUL([c, kid.c])), kid.node); return [{ c: w.c, node: w.nn }]; })();
          eq(lineOf(items, L)); any = true; continue;
        }
        const sub = renderChain(nd, L, true);
        out.push({ k: 'aux', lines: sub.out });
        items.splice(i, 1, { v: S(MUL([c, sub.sum])) });
        eq(lineOf(items, L)); any = true; continue;
      }
      (st.pre || []).forEach((h, k) => {
        ex(remap(h, L));
        if (k === 1 && st.vNode && !tableLike(st.vNode)) { out.pop(); ex('берём ' + remap(I('u') + ' = ' + R(st.u) + ', d' + I('v') + ' = ' + wm(st.dv) + ' d' + I('x') + '; находим ' + I('v') + ':', L)); out.push({ k: 'aux', lines: renderChain(st.vNode, L, true).out }); }
      });
      (st.mids || []).forEach(h => { items.splice(i, 1, { c, node: { f: X, st: { m: 'x' } }, dispH: h }); eq(lineOf(items, L)); });
      (st.post || []).forEach(h => ex(remap(h, L)));
      items.splice(i, 1, ...scale(st.form));
      eq(lineOf(items, L)); any = true;
    }
    // табличные интегралы: линейность → формулы → значения
    { let split = false;
      const nx = [];
      for (const it of items) {
        if (it.v !== undefined || !it.node) { nx.push(it); continue; }
        const g = it.node.f, ts = g.t === 'add' ? g.a : [g], parts = [];
        let ok = true;
        for (const t of ts) {
          const cs = t.t === 'mul' ? t.a.filter(q => !hasX(q)) : [], xs = t.t === 'mul' ? mk(t.a.filter(hasX)) : t;
          if (!hasX(t)) { parts.push({ c: S(MUL([it.c, t])), node: { f: ONE, st: { m: 'table', form: [] }, F: X }, back: it.back }); continue; }
          let F0 = null; try { for (const st0 of mTable(S(xs))) { F0 = st0.form[0].v; break; } } catch (e) { F0 = null; }
          if (!F0) { ok = false; break; }
          parts.push({ c: S(MUL([it.c].concat(cs))), node: { f: S(xs), st: { m: 'table', form: [] }, F: F0 }, back: it.back });
        }
        const pw = p => { if (!p.node) return -99; const m = monoX(p.node.f); return m ? nval(m.e) : -50; };
        if (ok && parts.every(p => p.cst || monoX(p.node.f))) parts.sort((a, b) => pw(b) - pw(a));
        if (!ok || (parts.length === 1 && isVal(S(ADD([parts[0].c || ZERO, MUL([MONE, it.c])])), 0))) { nx.push(it); continue; }
        if (parts.length > 1 || !isVal(parts[0].c || ONE, 1) || ts.length > 1) split = true;
        nx.push(...parts.map(p => p.cst ? { v: p.v, rawC: true } : p));
      }
      if (split) { ex(HW('линейность интеграла') + 'интеграл суммы равен сумме интегралов, постоянные множители выносим за знак интеграла'); items = nx; eq(lineOf(items, L)); }
      // формулы
      const names = new Set(); items.forEach(it => { if (it.node && it.node.st.m === 'table') tableName(it.node.f, names, it.back ? 'u' : VARS[L]); });
      if (names.size) ex(HW(names.size > 1 ? 'табличные интегралы' : 'табличный интеграл') + (names.size > 1 ? '<br>' : '') + [...names].join('<br>') + (items.some(it => it.back) ? '<br>здесь ' + I('u') + ' — выражение под знаком d' : ''));
      const raws = items.map(it => it.v !== undefined ? null : rawHTML(it, L));
      if (items.some(it => it.node) && raws.some(r => r && r.raw)) {
        eq(signed([].concat(...items.map((it, k) => {
          if (it.v !== undefined) return (it.v.t === 'add' ? it.v.a : [it.v]).map(t => { const sp = splitSign(t); return { neg: sp.neg, h: wv0(sp.body, L) }; });
          const sp = splitSign(it.c), cc = sp.body;
          return [{ neg: sp.neg, h: (isVal(cc, 1) ? '' : wv0(cc, L) + DOT) + raws[k].h }];
        }))));
      }
    }
    const hadInt = items.some(it => it.node);
    const vals = items.map(it => it.v !== undefined ? it.v : S(MUL([it.c, it.back ? subs(it.node.F, it.back) : it.node.F])));
    if (hadInt && items.length > 1) eq(signed([].concat(...vals.map(v => (v.t === 'add' ? v.a : [v]).map(t => { const sp = splitSign(t); return { neg: sp.neg, h: wv0(sp.body, L) }; })))));
    let sum = niceSum(S(ADD(vals)));
    const C = aux ? '' : '<wbr>' + OP('+') + '<i>C</i>';
    { const flat = [].concat(...vals.map(v => { const q = S(v); return q.t === 'add' ? q.a : [q]; }));
      const sameTerms = (() => { const a = flat.map(t => key(S(t))).sort(), b = (sum.t === 'add' ? sum.a : [sum]).map(t => key(S(t))).sort(); return a.length === b.length && a.every((k, i) => k === b[i]); })();
      var termList = sameTerms ? flat.map(t => S(t)) : (sum.t === 'add' ? sum.a.slice() : [sum]);
      const hh = sameTerms ? signed(flat.map(t => { const sp = splitSign(S(t)); return { neg: sp.neg, h: wv0(sp.body, L) }; })) : RV(sum, L);
      const last = out[out.length - 1];
      if (last && last.k === 'eq' && (last.h === hh || last.h === RV(sum, L))) last.h = hh + C; else eq(hh + C); }
    while (backs.length) {
      const b = backs.pop();
      if (b.keepT && b.L === 0 && !backs.length) { out[out.length - 1].h += ', где <span style="white-space:nowrap">' + I(VARS[1]) + ' = ' + RV(b.sub, 0) + '</span>'; sum = S(b.subFn ? b.subFn(sum) : subs(sum, b.sub)); L = 0; break; }
      ex('возвращаемся к ' + I(VARS[b.L]) + ': ' + I(VARS[b.L + 1]) + ' = ' + RV(b.sub, b.L));
      const fullOk = b.sgn && b.f && verify(b.f, S(b.subFn(sum)), null);
      const s2 = niceSum(S(atg(b.subFn ? b.subFn(sum) : subs(sum, b.sub))));
      const tl2 = termList.map(t => S(atg(b.subFn ? b.subFn(t) : subs(t, b.sub))));
      L = b.L;
      if (fullOk) ex('при ' + I(VARS[L + 1]) + ' другого знака ответ тот же — проверено дифференцированием');
      if (size(s2) < size(S(ADD(tl2))) - 2) { sum = s2; termList = sum.t === 'add' ? sum.a.slice() : [sum]; eq(RV(sum, L) + C); }
      else { sum = S(ADD(tl2)); termList = tl2; eq(signed(tl2.map(t => { const sp = splitSign(t); return { neg: sp.neg, h: wv0(sp.body, L) }; })) + C); }
    }
    return { out, sum, dom };
  }
  function fmtLines(out) {                           // → строки с маркерами для app.js
    const res = [];
    out.forEach((o, i) => {
      if (o.k === 'eq') res.push(o.h);
      else if (o.k === 'ex') res.push('\u0001' + o.h);
      else if (o.k === 'aux') (function au(lines, d) {
        let first = true;
        lines.forEach(q => {
          if (q.k === 'eq') { res.push((first ? '\u0002' : '\u0003') + d + q.h); first = false; }
          else if (q.k === 'ex') res.push('\u0005' + d + q.h);
          else if (q.k === 'aux') au(q.lines, d + 1);
        });
      })(o.lines, 1);
    });
    return res.filter((h, i) => i === 0 || h !== res[i - 1]);
  }
  let CPF = false;
  function solveTop(f) {
    let r = null; f = S(f);
    adv: for (const av of [false, true]) {
      ADVON = av;
      for (const first of [false, true]) {           // второй заход: сначала ищем сокращающиеся слагаемые
        if (first && f.t !== 'add') { let e = null; try { e = S(expandAll(f)); } catch (er) {} if (!e || e.t !== 'add') break; }
        CPF = first; MEMO = new Map(); BUD = DBG.bu || 6000; DEAD = Date.now() + (DBG.dead || 2500);
        try { r = solve(f, 0); } catch (e) { r = null; }
        if (r) break adv;
      }
    }
    CPF = false;
    if (r && !DBG.first && costOf(r) >= 8) {          // решение есть — ищем самый короткий путь, пока хватает времени
      const bc = costOf(r), t0 = Date.now(); let q = null;
      for (const lv of DBG.lv || [0, 1, 2]) {
        const left = t0 + (DBG.ms === undefined ? 1200 : DBG.ms) - Date.now(); if (left < 50) break;
        OPT = lv; MEMO = new Map(); BUD = DBG.bud || 20000; DEAD = Date.now() + left;
        try { q = solve(f, 0); } catch (e) { q = null; }
        OPT = -1; if (q && costOf(q) < costOf(r) * 0.92) r = q;
      }
      void bc;
    }
    return r;
  }
  function needMod(f) {                             // путь через |…| нужен, только если обычный не работает или требует оговорок
    let ab = false, sq = false; (function sc(n) { if (n.t === 'fn' && n.f === 'abs') ab = true; if (n.t === 'pow' && isNum(n.e) && n.e.q === 2n && hasX(n.b)) { let z = null; try { z = sqOf(n.b); } catch (e) { z = null; } if (z && !z.m && (!z.why || polyCoeffs(n.b) || (n.b.t === 'add' && n.b.a.length === 3))) sq = true; } if (n.a) n.a.forEach(sc); if (n.b) { sc(n.b); sc(n.e); } if (n.u) sc(n.u); })(f);
    if (ab || sq) return true;
    const m0 = DBG.ms; DBG.ms = 0; let r = null; try { r = solveTop(f); if (r && renderChain(r, 0).dom.length) r = null; } catch (e) { r = null; } finally { DBG.ms = m0; }
    return !r || (function has(q) { return ADV.has(q.M) || (q.st.form || []).some(z => z.node && has(z.node)); })(r);
  }
  function integChain(f) {
    f = S(f);
    { let a = null; HOW = null; DOMAIN = null; try { a = absChain(f); } catch (e) { a = null; } if (!a && !DBG.fast && needMod(f)) { try { a = modChain(f); } catch (e) { if (DBG.on) console.log('modChain', e.stack); a = null; } } if (a) return a; }
    const root = solveTop(f);
    if (!root) return integChainOld(f);
    let rc0; try { rc0 = renderChain(root, 0); } catch (e) { return integChainOld(f); }
    let F = root.F;
    const domL = rc0.dom.length ? rc0.dom : null;
    if (verify(f, rc0.sum, domL)) F = rc0.sum;
    let note = null;
    if (domL) {
      let lo = -Infinity, hi = Infinity, okL = true;
      domL.forEach(Lx => { const c = polyCoeffs(Lx); if (!c || deg(c) !== 1) { okL = false; return; } const a = nval(c[1]), r = -nval(c[0]) / a; if (a > 0) lo = Math.max(lo, r); else hi = Math.min(hi, r); });
      const f2 = v => String(+v.toFixed(4)).replace('-', '−').replace('.', ',');
      if (!okL) { const nl = domL.filter(L => !(polyCoeffs(L) && deg(polyCoeffs(L)) === 1)); note = 'при ' + [...new Set(domL.map(L => R(L) + ' &gt; 0'))].join(', '); void nl; }
      else note = 'при ' + (isFinite(lo) && isFinite(hi) ? f2(lo) + ' < <i>x</i> < ' + f2(hi) : isFinite(lo) ? '<i>x</i> > ' + f2(lo) : '<i>x</i> < ' + f2(hi));
    }
    const adv = (function has(q) { return ADV.has(q.M) || (q.st.form || []).some(z => z.node && has(z.node)) || (q.st.vNode ? has(q.st.vNode) : false); })(root);
    const lines = fmtLines(rc0.out); if (adv && !SQDEP) lines.splice(1, 0, NL(HW('внимание') + 'этот приём не из программы 1 курса; обычными способами решение не нашлось'));
    if (!SQDEP) { const ps = []; (function sc(n) { if (n.t === 'fn' && n.f === 'ln' && n.u.t === 'fn' && n.u.f === 'abs' && alwaysPos(n.u.u)) { const h = R(n.u.u); if (!ps.includes(h)) ps.push(h); } if (n.a) n.a.forEach(sc); if (n.b) { sc(n.b); sc(n.e); } if (n.u) sc(n.u); })(rc0.sum || F);
      if (ps.length && lines.length > 2) lines.splice(lines.length - 1, 0, NL('модуль под ln не нужен: ' + ps.map(h => h + ' &gt; 0').join(', ') + ' при всех ' + I('x'))); }
    return { F, note, lines };
  }
  root.CAS = {
    nonElem, whyNot, solveTop, DBG,
    expandO, parse, simplify: S, diff, derive, evalNode, toHTML: R, hasX, size, explain, chain, integrate, integChain, taylor, subs, fact, expandAll, limit, logDiff, implicit, param, paramStudy, LIM, tangentExplicit, hasY, approx, investigate,
    nth(src, order) { return derive(parse(src), order); }
  };
  if (typeof module !== 'undefined') module.exports = root.CAS;
})(typeof window !== 'undefined' ? window : globalThis);
