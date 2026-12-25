(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const device = $('device'), menuView = $('menuView'), inputView = $('inputView'), resultView = $('resultView');
  const exprText = $('exprText'), display = $('display'), keypad = $('keypad'), chips = $('chips');
  const list = $('list'), fx = $('fx');
  const stepView = $('stepView'), steps = $('steps'), stitle = $('stitle');
  const VIEWS = [menuView, inputView, resultView, stepView];
  function show(v) { VIEWS.forEach(x => { x.hidden = x !== v; }); scrollTo(0, 0); if (v === inputView) setTimeout(fitKeys, 0); if (v === resultView) MathFit.run(list); }

  /* ---------- масштаб «часов» под экран ---------- */
  function fit() {
    const vw = innerWidth, vh = innerHeight;
    // часы и телефоны — на весь экран; корпус часов рисуется только на больших экранах
    const sw = Math.min(screen.width || vw, screen.height || vh);
    const watch = vw < 420 || sw < 420;
    document.body.classList.toggle('bare', watch);
    document.documentElement.classList.toggle('bare', watch);   // прокрутка колёсиком — у самого документа
    if (watch) { device.style.removeProperty('--s'); return; }
    const w = 184 + 24, h = 224 + 24;
    device.style.setProperty('--s', Math.min(vw / w, vh / h, 3.2).toFixed(3));
  }
  addEventListener('resize', fit); fit();

  /* ---------- «реакции»: вибро + анимации ---------- */
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
  function shake(msg) {
    buzz([30, 40, 30]); display.classList.remove('err'); void display.offsetWidth; display.classList.add('err');
    exprText.textContent = msg; exprText.classList.add('ph'); setTimeout(showExpr, 1500);
  }

  /* ---------- режимы и поля ввода ---------- */
  const MODES = {
    der: { badge: '<i>f</i>′', name: 'Производные' },
    int: { badge: '∫', name: 'Интегралы' },
    tay: { badge: '<i>T</i><sub>n</sub>', name: 'Тейлор' },
    lim: { badge: 'lim', name: 'Пределы' },
    imp: { badge: '<i>F</i>(<i>x</i>,<i>y</i>)', name: 'Неявная' },
    par: { badge: '<i>x</i>(<i>t</i>)', name: 'Параметр.' },
    apx: { badge: '≈', name: 'Приближённо' },
    inv: { badge: '<i>y</i>(<i>x</i>)', name: 'Исследование' },
    ser: { badge: '<i>o</i>(<i>x</i><sup>n</sup>)', name: 'o-малое' },
    seq: { badge: '<i>N</i>(ε)', name: 'N(ε)' },
    ryd: { badge: '∑', name: 'Ряды' },
    pol: { badge: '<i>r</i>(<i>φ</i>)', name: 'Полярные' },
    esk: { badge: 'эскиз', name: 'Эскизы' },
    teo: { badge: '§', name: 'Теоремы' }
  };
  const FIELDS = { der: ['f', 'p'], tay: ['f', 'x0', 'n', 'x'], lim: ['f', 'd', 'a'], imp: ['f', 'g', 'px', 'py'], par: ['f', 'g', 'pt'], apx: ['f', 'dl'], ser: ['f', 'n', 'x0'], seq: ['f', 'e'], ryd: ['f', 's', 'tl'], pol: ['f', 'pa', 'pb'], esk: ['f'] };
  const CHIPM = {
    der: { f: '<i>f</i>', p: '<i>x</i><sub>0</sub>' },
    imp: { f: 'левая', g: '=', px: '<i>x</i><sub>0</sub>', py: '<i>y</i><sub>0</sub>' },
    par: { f: '<i>x</i>(<i>t</i>)', g: '<i>y</i>(<i>t</i>)', pt: '<i>t</i><sub>0</sub>' },
    apx: { f: 'число', dl: 'Δ' },
    ser: { f: '<i>f</i>', n: 'до <i>x</i><sup>n</sup>, n', x0: '<i>x</i><sub>0</sub>' },
    seq: { f: '<i>a<sub>n</sub></i>', e: 'ε' },
    ryd: { f: '<i>a<sub>n</sub></i>', s: 'с <i>n</i>', tl: '±' },
    pol: { f: '<i>r</i>', pa: '<i>φ</i> от ', pb: 'до ' }
  };
  const PHM = {
    der: { p: 'x₀ — для касательной' },
    imp: { f: 'левая часть (x, y)', g: 'правая часть (x, y)', px: 'x₀ — для касательной', py: 'y₀ — для касательной' },
    par: { f: 'x(t)', g: 'y(t)', pt: 't₀ — для касательной' },
    apx: { f: 'число: ⁴√1.24, sin(0.3)…', dl: 'Δ, например 0.001' },
    seq: { f: 'aₙ, например n÷(n+1)', e: 'ε — по желанию' },
    ryd: { f: 'aₙ, например 1÷n!', s: 'начало: 1', tl: 'точность: 0.01' },
    pol: { f: 'r(φ): 1+cos(φ)', pa: 'φ от', pb: 'φ до' }
  };
  let mode = 'der', active = 'f';
  const fields = { f: '', x0: '0', n: '3', x: '', a: '0', d: '', g: '', p: '', px: '', py: '', pt: '', dl: '0.001', e: '', s: '1', tl: '0.01', pa: '', pb: '' };
  const PH = { f: 'f(x)', x0: 'x₀', n: 'n', x: 'x — по желанию', a: 'a: 0, 0+, ∞, −∞, π', d: 'знаменатель' };
  const CHIP = { f: '<i>f</i>', x0: '<i>x</i><sub>0</sub>', n: '<i>n</i>', x: '<i>x</i>', a: '<i>x</i>→', d: '÷' };
  function setField(k) { fields[active] = expr; active = k; expr = fields[k]; if (mode === 'ryd') renderKeys(); showExpr(); }
  function renderChips() {
    chips.hidden = !FIELDS[mode];
    if (chips.hidden) return;
    chips.innerHTML = FIELDS[mode].map(k => {
      const v = k === active ? expr : fields[k];
      const lbl = (CHIPM[mode] && CHIPM[mode][k]) || CHIP[k];
      let val;
      if (k === 'f' && mode !== 'par') val = (mode === 'lim' || mode === 'imp' || mode === 'apx') && !v ? '…' : '';
      else val = (['a', 'd', 'pa', 'pb'].includes(k) || (mode === 'imp' && k === 'g') ? '' : '=') + (v ? renderExpr(v, false) : (k === 'd' ? '' : '…'));
      return '<button type="button" class="chip' + (k === active ? ' on' : '') + '" data-f="' + k + '">' + lbl + val + '</button>';
    }).join('');
  }
  chips.addEventListener('click', e => { const c = e.target.closest('.chip'); if (c) { buzz(6); setField(c.dataset.f); } });
  function openMode(m) {
    if (m === 'teo') return goTeo();
    mode = m; fields[active] = expr; active = 'f'; expr = fields.f; histPos = -1;
    $('modeBtn').innerHTML = '‹ ' + MODES[m].badge;
    page = 'main'; renderKeys();
    show(inputView); showExpr();
  }
  menuView.addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) { buzz(10); openMode(b.dataset.mode); } });
  $('modeBtn').addEventListener('click', e => { e.stopPropagation(); buzz(8); fields[active] = expr; show(menuView); });

  /* ---------- клавиатура ---------- */
  const PAGES = {
    main: [
      ['7', '8', '9', '(', ')'],
      ['4', '5', '6', '÷', '⌫'],
      ['1', '2', '3', '×', '^'],
      ['0', '.', 'x', '−', '+'],
      ['ƒ', 'C', '=']
    ],
    fn: [
      ['sin', 'cos', 'tg', 'ctg', 'ln'],
      ['arcsin', 'arccos', 'arctg', 'arcctg', 'eˣ'],
      ['√', '∛', '∜', '⁵√', 'π'],
      ['sh', 'ch', 'th', 'e', '∞'],
      ['|x|', '(', ')', '−', '⌫'],
      ['123', 'C', '=']
    ]
  };
  const INSERT = { '|x|': 'abs(', 'sin': 'sin(', 'cos': 'cos(', 'tg': 'tg(', 'ctg': 'ctg(', 'ln': 'ln(', 'eˣ': 'e{', '√': '√(', '∛': '∛(', '∜': '∜(', '⁵√': '⁵√(',
    'arcsin': 'arcsin(', 'arccos': 'arccos(', 'arctg': 'arctg(', 'arcctg': 'arcctg(', 'sh': 'sh(', 'ch': 'ch(', 'th': 'th(' };
  let page = 'main', expr = '', powKey = null, keyMode = '';
  const POW_LABEL = '<span class="pw-ico">□<sup>□</sup></span>';
  // внутреннее представление: «{…}» — показатель степени, «…¦…» — дробь
  function stack(s) {
    const st = [];
    for (const c of s) {
      if (c === '{' || c === '«') st.push(c);
      else if (c === '¦') st[st.length - 1] = '¦';
      else if (c === '}' || c === '»') st.pop();
    }
    return st;
  }
  const top = () => { const st = stack(expr); return st.length ? st[st.length - 1] : ''; };
  const inPow = () => top() !== '';
  const esc = c => c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : c;
  const SLOT = '<span class="slot"></span>';
  function renderExpr(s, caret) {
    let out = ''; const vl = VAR_L[mode], vs = vl ? letterAt(s, vl) : null;
    for (let i = 0; i < s.length; i++) {
      const c = s[i], nx = s[i + 1];
      if (c === '{') out += '<sup>';
      else if (c === '}') out += '</sup>';
      else if (c === '«') out += '<span class="ifrac"><span class="inum">' + (nx === '¦' ? SLOT : '');
      else if (c === '¦') out += '</span><span class="iden">' + (nx === '»' ? SLOT : '');
      else if (c === '»') out += '</span></span>';
      else if (c === 'x' || c === 'y') out += '<i>' + c + '</i>';
      else if (vs && vs.has(i)) out += '<i>' + c + '</i>';
      else out += esc(c);
    }
    if (caret) { if (/[{«¦]$/.test(s)) out += SLOT; out += '<span class="caret"></span>'; }
    else if (/[{«¦]$/.test(s)) out += SLOT;
    stack(s).reverse().forEach(t => {
      out += t === '{' ? '</sup>' : t === '«' ? '</span><span class="iden">' + SLOT + '</span></span>' : '</span></span>';
    });
    return out;
  }
  function closeAll(s) {                                  // незакрытые показатели, дроби и скобки закрываем сами
    const st = stack(s);
    for (let i = st.length - 1; i >= 0; i--) s += st[i] === '{' ? '}' : st[i] === '¦' ? '»' : '¦1»';
    let d = 0; for (const c of s) { if (c === '(') d++; else if (c === ')') d--; }
    while (d-- > 0) s += ')';
    return s;
  }
  // буква-переменная (t или n) среди имён функций: «nsin(n)» → n·sin(n)
  const NAME_RE = /arcsin|arccos|arctan|arccot|arcctg|arctg|sinh|cosh|tanh|sqrt|cbrt|rtfour|rtfive|abs|exp|sin|cos|tan|cot|ctg|tg|ln|log|sh|ch|th|pi|φ|[a-z]/g;
  const VAR_L = { par: 't', seq: 'n', ryd: 'n', pol: 'φ' };
  const letterAt = (s, ch) => { const o = new Set(); let m; NAME_RE.lastIndex = 0; while ((m = NAME_RE.exec(s))) if (m[0] === ch) o.add(m.index); return o; };
  const toParse = s0 => closeAll(s0).replace(/\{/g, '^(').replace(/\}/g, ')').replace(/«/g, '((').replace(/¦/g, ')/(').replace(/»/g, '))');
  function updatePowKey() {
    const t = top();
    if (t !== keyMode) renderKeys();
    display.classList.toggle('pw', t !== '');
  }
  // начало последнего слагаемого (оно уходит в числитель)
  function termStart(s) {
    let d = 0;
    for (let i = s.length - 1; i >= 0; i--) {
      const c = s[i];
      if (')}»'.includes(c)) d++;
      else if ('({«'.includes(c)) { if (d === 0) return i + 1; d--; }
      else if (c === '¦') { if (d === 0) return i + 1; }
      else if ((c === '+' || c === '−') && d === 0) return i + 1;
    }
    return 0;
  }
  function matchOpen(s, end) {    // индекс «« » для дроби, у которой «¦» стоит в позиции end
    let d = 0;
    for (let i = end - 1; i >= 0; i--) {
      const c = s[i];
      if (')}»'.includes(c)) d++;
      else if ('({'.includes(c)) d--;
      else if (c === '«') { if (d === 0) return i; d--; }
    }
    return -1;
  }

  // если клавиатура не влезает в экран (маленькие часы, строка адреса сверху) — уменьшаем высоту кнопок
  function fitKeys() {
    if (!document.body.classList.contains('bare') || inputView.hidden) return;
    keypad.style.gridAutoRows = '';
    const rows = Math.ceil(keypad.children.length / 5), H = innerHeight;
    if (!rows || !(H > 120 && H < 400)) return;
    if (keypad.getBoundingClientRect().bottom <= H - 2) return;      // и так влезает — ничего не меняем
    const top = keypad.getBoundingClientRect().top + scrollY, gap = 4, pad = 16;
    const rh = Math.floor((H - top - pad - gap * (rows - 1)) / rows);
    if (rh < 28) { const h = Math.max(18, rh); keypad.style.gridAutoRows = h + 'px'; keypad.querySelectorAll('.key').forEach(k => { k.style.lineHeight = h + 'px'; }); }
  }
  addEventListener('resize', () => setTimeout(fitKeys, 50));
  function renderKeys() {
    keypad.innerHTML = '';
    let keys = PAGES[page].flat();
    if (mode === 'imp') keys = keys.map(k => k === '.' ? 'y' : k);
    if (mode === 'par') keys = keys.map(k => k === 'x' ? 't' : k);
    if (mode === 'pol') keys = keys.map(k => k === 'x' ? 'φ' : k);
    if (mode === 'seq' || mode === 'ryd') keys = keys.map(k => k === 'x' ? 'n' : mode === 'ryd' && active === 'f' ? (k === '.' ? '!' : k === '∞' ? 'x' : k) : k);
    keyMode = top();
    if (keyMode) keys = keys.flatMap(k => k === '=' ? ['→', '='] : [k]);   // выход из показателя / дроби
    keys.forEach(k => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'key'; b.dataset.k = k;
      if ('÷×−+^'.includes(k) && k.length === 1) b.classList.add('op');
      if (page === 'fn' && k.length > 1 && !['123'].includes(k) && k !== 'eˣ') b.classList.add('fn');
      if (k === 'eˣ' || k === '√' || k === '∛' || k === '∜' || k === '⁵√') b.classList.add('fn');
      if (k.length >= 5) b.classList.add('sm');
      if (k === 'ƒ' || k === '123' || k === '⌫') b.classList.add('sys');
      if (k === 'C') b.classList.add('danger');
      if (k === '=') b.classList.add('eq');
      if (k === '=' && keyMode) b.classList.add('half');
      if (k === '→') b.classList.add('exit');
      if (k === '^') { b.classList.add('pow'); powKey = b; }
      if (k === 'y' || k === 't' || k === 'n' || k === 'φ') b.classList.add('var');
      b.innerHTML = (k === 'y' || k === 't' || k === 'n' || k === 'φ') ? '<i>' + k + '</i>' : k === '→' ? (keyMode === '«' ? '<span class="fr-ico"><b>□</b><b>▫</b></span>↓' : keyMode === '¦' ? '<span class="fr-ico"><b>▫</b><b>□</b></span>→' : '<span class="pw-ico">□<sup>□</sup></span>↘') : k === '^' ? POW_LABEL : k === 'x' ? '<i>x</i>' : k === 'eˣ' ? '<i>e</i><sup style="font-size:.6em;vertical-align:.5em"><i>x</i></sup>' : k === 'ƒ' ? '<i>ƒ</i>' : k;
      keypad.appendChild(b);
    });
    fitKeys();
  }
  function showExpr() {
    exprText.classList.toggle('ph', !expr);
    if (expr) exprText.innerHTML = renderExpr(expr, true); else exprText.textContent = (PHM[mode] && PHM[mode][active]) || PH[active] || 'f(x)';
    display.classList.toggle('integral', mode === 'int' && active === 'f');
    exprText.scrollLeft = exprText.scrollWidth;
    updatePowKey(); renderChips();
  }
  function press(k) {
    if (k === 'ƒ') { page = 'fn'; renderKeys(); return; }
    if (k === '123') { page = 'main'; renderKeys(); return; }
    if (k === 'C') { expr = ''; showExpr(); return; }
    if (k === '⌫') {
      if (expr.endsWith('}') || expr.endsWith('»')) expr = expr.slice(0, -1);   // вернуться внутрь
      else if (expr.endsWith('¦')) {                                   // убрать дробь, числитель остаётся
        const o = matchOpen(expr, expr.length - 1);
        expr = o < 0 ? expr.slice(0, -1) : expr.slice(0, o) + expr.slice(o + 1, -1);
      }
      else expr = expr.replace(/(arcsin|arccos|arctg|arcctg|abs|sin|cos|tg|ctg|ln|sh|ch|th|⁵√|∛|∜|√)\($|.$/u, '');
      showExpr(); return;
    }
    if (k === '=') { go(); return; }
    if (k === '→') {
      const t = top();
      if (t === '{') { if (expr.endsWith('{')) expr = expr.slice(0, -1); else expr += '}'; }
      else if (t === '«') expr += '¦';                                  // из числителя в знаменатель
      else if (t === '¦') { if (expr.endsWith('¦')) { buzz([20, 30, 20]); return; } expr += '»'; }
      showExpr(); return;
    }
    if (k === '^') {
      if (!expr || /[+−×÷({«¦]$/.test(expr)) { buzz([20, 30, 20]); return; }  // нет основания
      expr += '{'; showExpr(); return;
    }
    if (k === '÷') {                                                    // дробь: слагаемое → числитель
      if (!expr || /[+−×({«¦]$/.test(expr)) expr += '«';
      else { const st = termStart(expr); expr = expr.slice(0, st) + '«' + expr.slice(st) + '¦'; }
      showExpr(); return;
    }
    expr += INSERT[k] || k;
    if (page === 'fn' && INSERT[k]) { page = 'main'; renderKeys(); }   // после функции — обратно к цифрам
    showExpr();
  }
  keypad.addEventListener('click', e => {
    const b = e.target.closest('.key'); if (!b) return;
    buzz(8); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 90);
    press(b.dataset.k);
  });
  addEventListener('keydown', e => {
    if (!stepView.hidden) { if (e.key === 'Escape' || e.key === 'Backspace') closeSteps(); return; }
    if (!resultView.hidden) { if (e.key === 'Escape' || e.key === 'Backspace') back(); return; }
    if (!menuView.hidden) { const m = { '1': 'der', '2': 'int', '3': 'tay', '4': 'lim', '5': 'imp', '6': 'par', '7': 'apx', '8': 'inv', '9': 'ser', '0': 'seq', '-': 'ryd', '=': 'pol', 'e': 'esk', 't': 'teo' }[e.key]; if (m) openMode(m); return; }
    if (e.key === 'Enter') { e.preventDefault(); go(); }
    else if (e.key === 'Backspace') press('⌫');
    else if (e.key === 'Escape') press('C');
    else if (e.key === 'ArrowRight' && inPow()) press('→');
    else if (e.key === 'Tab' && FIELDS[mode]) { e.preventDefault(); const o = FIELDS[mode]; setField(o[(o.indexOf(active) + 1) % o.length]); }
    else if (e.key === '^') { e.preventDefault(); press('^'); }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      if (e.key === '/') { press('÷'); return; }
      const m = { '*': '×', '-': '−' }; if (mode === 'pol' && /^[xt]$/.test(e.key) && !/[a-z]$/.test(expr)) m[e.key] = 'φ'; expr += m[e.key] || e.key; showExpr();
    }
  });

  /* ---------- история ввода (по режимам) ---------- */
  let histPos = -1;
  function loadHist() { try { return JSON.parse(localStorage.getItem('hist_' + mode) || '[]'); } catch (e) { return []; } }
  function saveHist() {
    fields[active] = expr;
    const rec = {}; (FIELDS[mode] || ['f']).forEach(k => { rec[k] = fields[k]; });
    let h = loadHist().filter(x => JSON.stringify(x) !== JSON.stringify(rec));
    h.unshift(rec); h = h.slice(0, 12); histPos = -1;
    try { localStorage.setItem('hist_' + mode, JSON.stringify(h)); } catch (e) {}
  }
  $('histBtn').addEventListener('click', e => {
    e.stopPropagation(); const h = loadHist();
    if (!h.length) { buzz([20, 30, 20]); return; }
    buzz(8); histPos = (histPos + 1) % h.length;
    Object.assign(fields, h[histPos]); active = 'f'; expr = fields.f; showExpr();
  });

  /* ---------- общее для результатов ---------- */
  const COLORS = ['#ff9f0a', '#30d158', '#0a84ff', '#bf5af2', '#ff375f', '#64d2ff', '#ffd60a'];
  const PRIMES = ['′', '″', '‴', '⁗'];
  const MAX = 12;
  let ast = null, cur = null, order = 0, failed = false, derivs = [], listScroll = 0;
  let intRes = null, tayRes = null;
  const bare = () => document.body.classList.contains('bare');
  function label(n, arg) {
    arg = arg || '<i>x</i>';
    if (n === 0) return '<i>f</i>(' + arg + ')';
    return n <= 4 ? '<i>f</i>' + PRIMES[n - 1] + '(' + arg + ')' : '<i>f</i><sup>(' + n + ')</sup>(' + arg + ')';
  }
  const toParseM = s => { const p = toParse(s), v = VAR_L[mode]; if (!v) return p; const at = letterAt(p, v), ax = mode === 'ryd' && at.size ? letterAt(p, 'x') : new Set(); return [...p].map((c, i) => at.has(i) ? 'x' : ax.has(i) ? 'y' : c).join(''); };   // в рядах x рядом с n — степенной ряд
  function parseField(s, allowX) {
    const node = CAS.parse(toParseM(s));
    if (!allowX && CAS.hasX(node)) throw new Error('Здесь не должно быть ' + (VAR_L[mode] || 'x'));
    if (mode !== 'imp' && !(mode === 'ryd' && allowX) && CAS.hasY(node)) throw new Error('y — в режиме «Неявная»');
    if (!allowX && CAS.hasY(node)) throw new Error('Здесь не должно быть y');
    return node;
  }
  function shownExpr(s) {
    const t = s.replace(/\{\}/g, ''), miss = (t.match(/\(/g) || []).length - (t.match(/\)/g) || []).length;
    return renderExpr(t + ')'.repeat(Math.max(0, miss)), false);
  }
  function card(lbl, html, opts) {
    opts = opts || {};
    const c = document.createElement('div'); c.className = 'card' + (opts.cls ? ' ' + opts.cls : '');
    c.style.setProperty('--d', (opts.delay || 0) + 's'); c.style.setProperty('--c', opts.color || COLORS[0]);
    if (opts.k !== undefined) c.dataset.k = opts.k;
    c.innerHTML = '<div class="lbl">' + lbl + (opts.tap ? '<span class="go">решение ›</span>' : '') + '</div><div class="val"></div>';
    const v = c.querySelector('.val'); v.innerHTML = html;
    const len = v.textContent.length; if (len > 70) v.classList.add('huge'); else if (len > 32) v.classList.add('big');
    if (!opts.tap) c.classList.add('static');
    list.appendChild(c); if (!resultView.hidden) MathFit.run(list);
    return c;
  }
  function fmt(v) {
    if (!isFinite(v)) return '—';
    if (v === 0) return '0';
    const a = Math.abs(v);
    if (a < 1e-4 || a >= 1e7) {
      const e = Math.floor(Math.log10(a)), m = v / Math.pow(10, e);
      return (+m.toFixed(3)).toString().replace('-', '−').replace('.', ',') + '·10<sup>' + String(e).replace('-', '−') + '</sup>';
    }
    return (+v.toPrecision(7)).toString().replace('-', '−').replace('.', ',');
  }

  /* ---------- производные ---------- */
  function addCard(delay) {
    order++;
    let html, err = false;
    try { cur = CAS.derive(cur, 1); derivs[order] = cur; html = CAS.toHTML(cur); }
    catch (e) { err = true; failed = true; html = e.message === 'Слишком громоздко' ? 'Слишком громоздко для часов' : 'Не удалось вычислить'; }
    const c = card(label(order) + ' =', html, { delay, color: COLORS[(order - 1) % COLORS.length], k: order, tap: !err, cls: err ? 'error' : '' });
    list.insertBefore(c, list.querySelector('.more'));
    return c;
  }
  function moreBtn() {
    let b = list.querySelector('.more');
    if (!b) { b = document.createElement('button'); b.className = 'more'; b.type = 'button'; }
    b.disabled = failed || order >= MAX;
    b.innerHTML = failed ? 'Дальше нельзя' : order >= MAX ? 'Хватит :)' : '+ ещё <i>f</i>' + (order + 1 <= 4 ? PRIMES[order] : '<sup>(' + (order + 1) + ')</sup>');
    list.appendChild(b);
  }
  list.addEventListener('click', e => {
    const tb = e.target.closest('.thb'); if (tb) { buzz(8); thBack = []; openSteps(tb.dataset.k); return; }
    const nb = e.target.closest('.nctl button'); if (nb) { if (nb.dataset.sk !== undefined) { polSkip = nb.dataset.sk === '1'; buzz(8); go(); } else rydStart(+nb.dataset.n); return; }
    const c = e.target.closest('.card');
    if (c && !c.classList.contains('error') && !c.classList.contains('static')) { buzz(8); if (c.dataset.k === 'ry+') rydMore(); else openSteps(c.dataset.k); return; }
    const m = e.target.closest('.more');
    if (!m || m.disabled) return;
    buzz(10); const nc = addCard(0); moreBtn(); nc.scrollIntoView({ block: 'nearest' });
  });

  function go() {
    fields[active] = expr;
    if (!fields.f) { if (active !== 'f') setField('f'); shake('Введите f(x)'); return; }
    let f;
    try { f = parseField(fields.f, true); CAS.simplify(f); }
    catch (e) { if (active !== 'f') setField('f'); shake(e.message); return; }
    list.innerHTML = ''; list.scrollTop = 0;
    if (mode !== 'lim') saveHist();
    if (mode === 'der') return goDer(f);
    if (mode === 'int') return goInt(f);
    if (mode === 'lim') return goLim(f);
    if (mode === 'imp') return goImp(f);
    if (mode === 'par') return goPar(f);
    if (mode === 'apx') return goApx(f);
    if (mode === 'inv') return goInv(f);
    if (mode === 'ser') return goSer(f);
    if (mode === 'seq') return goSeq(f);
    if (mode === 'ryd') return goRyd(f);
    if (mode === 'pol') return goPol(f);
    if (mode === 'esk') return goSk(f);
    return goTay(f);
  }
  function goDer(f) {
    try { CAS.derive(f, 1); } catch (e) { shake(e.message); return; }
    ast = f; cur = CAS.simplify(ast); order = 0; failed = false; derivs = [cur];
    fx.innerHTML = '<i>f</i>(<i>x</i>) = ' + shownExpr(fields.f);
    show(resultView); buzz([12, 30, 12]);
    for (let i = 0; i < 4 && !failed; i++) addCard(i * 0.09);
    moreBtn();
    tanRes = null;
    if (fields.p) {
      try {
        const x0 = parseField(fields.p); tanRes = CAS.tangentExplicit(f, x0);
        const tc = card('касательная в <i>x</i><sub>0</sub> = ' + CAS.toHTML(CAS.simplify(x0)), tanLine(tanRes.steps, 'Касательная'), { k: 'tan', tap: true, color: COLORS[1], delay: 0.1 });
        list.insertBefore(tc, list.firstChild.nextSibling);
      } catch (e) { const ec = card('касательная', e.message, { cls: 'error' }); list.insertBefore(ec, list.firstChild.nextSibling); }
    }
  }
  let tanRes = null, impRes = null, parRes = null, pgRes = null;
  function tanLine(st, cap) { const s0 = st.find(s => s.cap.startsWith(cap)); if (!s0) return '—'; const h = Array.isArray(s0.h) ? s0.h[s0.h.length - 1] : s0.h; return h; }
  /* ---------- неявная функция ---------- */
  function goImp(L) {
    let G, x0 = null, y0 = null;
    try { G = fields.g ? parseField(fields.g, true) : CAS.parse('0'); } catch (e) { setField('g'); shake(e.message); return; }
    if (fields.px || fields.py) {
      try { x0 = parseField(fields.px || ''); } catch (e) { setField('px'); shake('Введите x₀'); return; }
      try { y0 = parseField(fields.py || ''); } catch (e) { setField('py'); shake('Введите y₀'); return; }
    }
    let r; try { r = CAS.implicit(L, G, x0, y0); } catch (e) { shake(e.message.length > 40 ? 'Не удалось' : e.message); return; }
    impRes = r;
    fx.innerHTML = shownExpr(fields.f) + ' = ' + (fields.g ? shownExpr(fields.g) : '0');
    show(resultView); buzz([12, 30, 12]);
    card('<i>y</i>′ =', CAS.toHTML(r.yp), { k: 'imp', tap: true, color: COLORS[0] });
    if (x0) {
      card('<i>y</i>′ в точке', r.k === null ? '∞ (касательная вертикальна)' : CAS.toHTML(r.k), { delay: 0.08, color: COLORS[2], cls: 'check' });
      card('касательная', tanLine(r.steps, 'Касательная'), { delay: 0.12, color: COLORS[1], k: 'imp', tap: true });
      card('нормаль', tanLine(r.steps, 'Нормаль'), { delay: 0.16, color: '#8e8e93', cls: 'check' });
    }
  }
  /* ---------- приближённое значение ---------- */
  let apxRes = null;
  function goApx(E) {
    if (CAS.hasX(E)) { shake('Нужно число, без x'); return; }
    let D; try { D = parseField(fields.dl || ''); } catch (e) { setField('dl'); shake('Введите Δ'); return; }
    let r; try { r = CAS.approx(E, D); } catch (e) { shake(e.message.length > 44 ? 'Не удалось' : e.message); return; }
    apxRes = r;
    fx.innerHTML = shownExpr(fields.f) + ', Δ = ' + shownExpr(fields.dl);
    show(resultView); buzz([12, 30, 12]);
    const f = v => (+v.toFixed(r.digits + 1)).toString().replace('.', ',');
    card('≈', f(r.value), { k: 'apx', tap: true, color: COLORS[0] });
    card('сколько членов', '<i>n</i> = ' + r.n + ' (многочлен ' + r.n + '-й степени)', { delay: 0.08, color: COLORS[2], cls: 'check' });
    card('проверка', 'точно: ' + (+r.truth.toFixed(r.digits + 3)).toString().replace('.', ',') + ', ошибка ' + Math.abs(r.truth - r.value).toExponential(1).replace('.', ',') + ' &lt; Δ', { delay: 0.12, color: '#8e8e93', cls: 'check' });
  }
  /* ---------- разложение с o-малым ---------- */
  let serRes = null;
  function goSer(f) {
    let x0; try { x0 = parseField(fields.x0 || '0'); } catch (e) { setField('x0'); shake(e.message); return; }
    const n = Number((fields.n || '').replace('−', '-'));
    if (!Number.isInteger(n) || n < 1 || n > 8) { setField('n'); shake('n — целое от 1 до 8'); return; }
    let r; try { r = CAS.expandO(f, x0, n); } catch (e) { shake(e.message.length > 44 ? 'Не удалось' : e.message); return; }
    serRes = r;
    const x0H = CAS.toHTML(CAS.simplify(x0)), zero = x0H === '0';
    const tx = zero ? '' : '(<i>x</i> − ' + x0H + ')';
    const out = zero ? r.series : r.series.replace(/<i>t<\/i>/g, tx);
    fx.innerHTML = shownExpr(fields.f) + (zero ? '' : ', <i>x</i><sub>0</sub>=' + x0H) + ', до ' + (zero ? '<i>x</i>' : tx) + '<sup>' + n + '</sup>';
    show(resultView); buzz([12, 30, 12]);
    card('<i>f</i>(<i>x</i>) =', out, { k: 'ser', tap: true, color: COLORS[2] });
    if (!zero) card('замена', '<i>t</i> = <i>x</i> − ' + x0H + ', <i>t</i> → 0', { delay: 0.08, color: '#8e8e93', cls: 'check' });
    card('как получено', 'по готовым формулам Маклорена: общий вид → подстановка → упрощение', { k: 'ser', tap: true, color: '#8e8e93', delay: 0.1, cls: 'check' });
  }
  /* ---------- исследование функции ---------- */
  let invRes = null;
  function goInv(f) {
    let r; try { r = CAS.investigate(f); } catch (e) { shake(e.message.length > 44 ? 'Не удалось' : e.message); return; }
    invRes = r;
    fx.innerHTML = '<i>y</i> = ' + shownExpr(fields.f);
    show(resultView); buzz([12, 30, 12]);
    const g = card('график', graphSVG(r), { k: 'inv', tap: true, color: COLORS[0] });
    g.querySelector('.val').classList.remove('big', 'huge'); g.classList.add('graph');
    const y = '<i>y</i>', x = '<i>x</i>', m = r.more || {};
    card('<i>D</i>(<i>y</i>)', r.DH + (r.parity !== 'none' ? '<div class="note">' + (r.parity === 'even' ? 'чётная' : 'нечётная') + '</div>' : ''), { k: 'inv', tap: true, color: COLORS[2], delay: 0.06, cls: 'pts' });
    if (r.zeros.length) card('нули', r.zeros.map(z => x + ' = ' + z.h.replace(/^≈ /, '≈')).join(', ') + (m.z ? ', …' : ''), { k: 'inv', tap: true, color: '#8e8e93', delay: 0.08 });
    const as = r.VA.map(a => x + ' = ' + a.h).concat(r.OBL.map(o => o.h + (o.sides.length === 2 ? '' : ' <span class="note">(' + x + '→' + (o.sides[0] > 0 ? '+∞' : '−∞') + ')</span>')));
    card('асимптоты', as.length ? as.join('<br>') + (m.a ? '<br>…' : '') : 'нет', { k: 'inv', tap: true, color: COLORS[3], cls: 'pts', delay: 0.1 });
    card('экстремумы', r.ext.length ? r.ext.map(e => (e.isMax ? 'max ' : 'min ') + e.h).join('<br>') + (m.e ? '<br>…' : '') : 'нет', { k: 'inv', tap: true, color: COLORS[4], cls: 'pts', delay: 0.12 });
    card('перегибы', r.infl.length ? r.infl.map(e => e.h).join('<br>') + (m.i ? '<br>…' : '') : 'нет', { k: 'inv', tap: true, color: COLORS[5], cls: 'pts', delay: 0.14 });
    card(y + '′ и ' + y + '″', y + '′ = ' + r.d1H + '<br>' + y + '″ = ' + r.d2H, { k: 'inv', tap: true, color: COLORS[1], delay: 0.16 });
  }
  function graphSVG(r) {
    const W = 168, H = 124, F = v => CAS.evalNode(r.f, v);
    const xs = r.special.map(p => p.x).concat(r.VA.map(a => a.v), [0]);
    let lo = Math.min(...xs), hi = Math.max(...xs);
    const span = Math.max(hi - lo, 2), pad = Math.max(1.5, span * 0.45);
    lo -= pad; hi += pad;
    const segs = r.D.segs, okL = segs[0].ok, okR = segs[segs.length - 1].ok;
    if (!okL) { const s = segs.find(q => q.ok); if (s) lo = Math.max(lo, s.a - span * 0.08); }
    if (!okR) { const s = segs.slice().reverse().find(q => q.ok); if (s) hi = Math.min(hi, s.b + span * 0.08); }
    const N = 360, pts = [];
    for (let i = 0; i <= N; i++) { const xv = lo + (hi - lo) * i / N; pts.push([xv, F(xv)]); }
    const fin = pts.map(p => p[1]).filter(isFinite).sort((a, b) => a - b);
    const q = k => fin.length ? fin[Math.min(fin.length - 1, Math.max(0, Math.round(k * (fin.length - 1))))] : 0;
    let ylo = q(0.06), yhi = q(0.94);
    r.special.forEach(p => { if (isFinite(p.y)) { ylo = Math.min(ylo, p.y); yhi = Math.max(yhi, p.y); } });
    if (ylo > 0) ylo = Math.min(0, ylo); if (yhi < 0) yhi = Math.max(0, yhi);
    let ys = Math.max(yhi - ylo, 1); ylo -= ys * 0.18; yhi += ys * 0.18; ys = yhi - ylo;
    const X = v => ((v - lo) / (hi - lo) * W).toFixed(1), Y = v => ((yhi - v) / ys * H).toFixed(1);
    let h = '<svg class="gr" viewBox="0 0 ' + W + ' ' + H + '" width="100%">';
    if (lo < 0 && hi > 0) h += '<line x1="' + X(0) + '" y1="0" x2="' + X(0) + '" y2="' + H + '" class="ax"/>';
    if (ylo < 0 && yhi > 0) h += '<line x1="0" y1="' + Y(0) + '" x2="' + W + '" y2="' + Y(0) + '" class="ax"/>';
    r.VA.forEach(a => { h += '<line x1="' + X(a.v) + '" y1="0" x2="' + X(a.v) + '" y2="' + H + '" class="as"/>'; });
    r.OBL.forEach(o => {
      const both = o.sides.length === 2, mid = (lo + hi) / 2;
      const a = both || o.sides[0] < 0 ? lo : mid, b = both || o.sides[0] > 0 ? hi : mid;
      h += '<line x1="' + X(a) + '" y1="' + Y(o.k * a + o.b) + '" x2="' + X(b) + '" y2="' + Y(o.k * b + o.b) + '" class="as"/>';
    });
    // кривая, с разрывами у асимптот
    const lim = v => Math.max(ylo - ys, Math.min(yhi + ys, v));
    let d = '', pen = false;
    for (let i = 0; i < pts.length; i++) {
      const [xv, yv] = pts[i];
      const cross = i > 0 && r.VA.some(a => (pts[i - 1][0] - a.v) * (xv - a.v) <= 0);
      if (!isFinite(yv) || cross) { pen = false; if (!isFinite(yv)) continue; }
      d += (pen ? 'L' : 'M') + X(xv) + ' ' + Y(lim(yv)) + ' '; pen = true;
    }
    h += '<path d="' + d + '" class="cv"/>';
    r.special.forEach(p => {
      if (!isFinite(p.y) || p.x < lo || p.x > hi) return;
      const c = p.t === 'max' || p.t === 'min' ? 'pe' : p.t === 'infl' ? 'pi' : 'pz';
      h += '<circle cx="' + X(p.x) + '" cy="' + Y(p.y) + '" r="' + (c === 'pz' ? 2 : 2.6) + '" class="' + c + '"/>';
    });
    return h + '</svg>';
  }
  /* ---------- график параметрической кривой ---------- */
  function paramSVG(r) {
    const W = 168, segs = [];
    // точки кривой: на бесконечных промежутках t растягиваем, чтобы дойти до края рисунка
    r.rows.forEach(q => {
      const N = r.polar ? Math.max(90, Math.min(900, Math.round(26 * (q.b - q.a)))) : Math.max(60, Math.min(260, Math.round(1100 / r.rows.length))), fa = isFinite(q.a), fb = isFinite(q.b), p = [];
      for (let i = 0; i <= N; i++) {
        const u = i / N; let t;
        if (r.polar && !r.unbounded) t = q.a + (q.b - q.a) * (q.b - q.a > 6.4 ? u : (1 - Math.cos(Math.PI * u)) / 2); else if (fa && fb) { const s = (1 - Math.cos(Math.PI * u)) / 2, w = r.unbounded ? s * s * (3 - 2 * s) : s; t = q.a + (q.b - q.a) * w; }
        else if (fa) t = q.a + 3 * u * u / Math.max(1e-9, (1 - u) * (1 - u));
        else if (fb) t = q.b - 3 * (1 - u) * (1 - u) / Math.max(1e-9, u * u);
        else t = Math.tan((u - 0.5) * Math.PI * 0.9999);
        const x = r.X(t), y = r.Y(t);
        if (isFinite(x) && isFinite(y)) p.push([x, y]);
      }
      if (q.za) p.unshift([0, 0]); if (q.zb) p.push([0, 0]);
      segs.push({ p, q });
    });
    // рамка
    let bx = [], by = [];
    const put = (x, y) => r.maps.forEach(m => { bx.push(m.sx * x); by.push(m.sy * y); });
    r.pts.concat(r.open).forEach(p => put(p.x, p.y)); if (r.t0) { bx.push(r.t0.x); by.push(r.t0.y); }
    if (r.polar) { bx.push(0); by.push(0); } if (r.polar && r.unbounded) segs.forEach(s => s.p.forEach(p => { if (Math.hypot(p[0], p[1]) < r.base * 1.35) put(p[0], p[1]); }));
    if (!r.unbounded) segs.forEach(s => s.p.forEach(p => put(p[0], p[1])));
    else { bx.push(0); by.push(0); r.AS.forEach(a => { if (a.x !== undefined) bx.push(a.x); else if (a.k === 0) by.push(a.b); }); }
    let xa = Math.min(...bx), xb = Math.max(...bx), ya = Math.min(...by), yb = Math.max(...by);
    if (!r.unbounded) { if (xa > 0 && xa < (xb - xa)) xa = 0; if (xb < 0 && -xb < (xb - xa)) xb = 0; if (ya > 0 && ya < (yb - ya)) ya = 0; if (yb < 0 && -yb < (yb - ya)) yb = 0; }
    const big = Math.max(xb - xa, yb - ya, 1e-6);
    const grow = (a, b, f) => { const d = Math.max(b - a, big * 0.25); const c = (a + b) / 2, h = Math.max(b - a, d) / 2 + d * f; return [c - h, c + h]; };
    [xa, xb] = grow(xa, xb, r.unbounded ? 0.3 : 0.13); [ya, yb] = grow(ya, yb, r.unbounded ? 0.3 : 0.16);
    let sx = W / (xb - xa), sy = 132 / (yb - ya), H = 132; const eq = r.polar || Math.max(sx, sy) / Math.min(sx, sy) < (r.unbounded ? 2 : 3);
    if (eq) {
      const s = Math.min(W / (xb - xa), 150 / (yb - ya)); sx = sy = s;
      H = Math.max(76, Math.min(150, (yb - ya) * s));
      const cx = (xa + xb) / 2, cy = (ya + yb) / 2; xa = cx - W / s / 2; xb = cx + W / s / 2; ya = cy - H / s / 2; yb = cy + H / s / 2;
    }
    const PX = x => (x - xa) * sx, PY = y => (yb - y) * sy, f1 = v => v.toFixed(1);
    let h = '<svg class="gr pg" viewBox="0 0 ' + W + ' ' + Math.round(H) + '" width="100%">';
    // оси с делениями
    const step = s => { const d = 26 / s, p = Math.pow(10, Math.floor(Math.log10(d))); return [1, 2, 5, 10].map(k => k * p).find(v => v >= d); };
    const lab = v => String(+v.toPrecision(6)).replace('.', ',').replace('-', '−');
    const dots = r.pts.map(p => ({ X: PX(p.x), Y: PY(p.y), n: p.n })), free = (X, Y) => dots.every(z => Math.abs(z.X - X) > 9 || Math.abs(z.Y - Y) > 9);
    const tick = (X, Y, a, v) => free(X + (a === 'end' ? -5 : a === 'start' ? 5 : 0), Y - 2.5) ? '<text x="' + f1(X) + '" y="' + f1(Y) + '" class="tk" text-anchor="' + a + '">' + lab(v) + '</text>' : '';
    const ox = PX(0), oy = PY(0), inX = ox > 0 && ox < W, inY = oy > 0 && oy < H;
    if (inY) { h += '<line x1="0" y1="' + f1(oy) + '" x2="' + W + '" y2="' + f1(oy) + '" class="ax"/>'; const s = step(sx); for (let k = Math.ceil(xa / s); k * s <= xb; k++) if (k) { const X = PX(k * s); if (X < 8 || X > W - 8) continue; h += '<line x1="' + f1(X) + '" y1="' + f1(oy - 2) + '" x2="' + f1(X) + '" y2="' + f1(oy + 2) + '" class="ax"/>' + tick(X, oy > H - 11 ? oy - 4 : oy + 9, 'middle', k * s); } }
    if (inX) { h += '<line x1="' + f1(ox) + '" y1="0" x2="' + f1(ox) + '" y2="' + H + '" class="ax"/>'; const s = step(sy); for (let k = Math.ceil(ya / s); k * s <= yb; k++) if (k) { const Y = PY(k * s); if (Y < 7 || Y > H - 5) continue; h += '<line x1="' + f1(ox - 2) + '" y1="' + f1(Y) + '" x2="' + f1(ox + 2) + '" y2="' + f1(Y) + '" class="ax"/>' + tick(ox < 16 ? ox + 4 : ox - 4, Y + 2.6, ox < 16 ? 'start' : 'end', k * s); } }
    r.AS.forEach(a => {
      if (a.x !== undefined) h += '<line x1="' + f1(PX(a.x)) + '" y1="0" x2="' + f1(PX(a.x)) + '" y2="' + H + '" class="as"/>';
      else h += '<line x1="0" y1="' + f1(PY(a.k * xa + a.b)) + '" x2="' + W + '" y2="' + f1(PY(a.k * xb + a.b)) + '" class="as"/>';
    });
    (r.rays || []).forEach(a => { const l = 400; h += '<line x1="' + f1(ox) + '" y1="' + f1(oy) + '" x2="' + f1(ox + l * Math.cos(a)) + '" y2="' + f1(oy - l * Math.sin(a)) + '" class="ry"/>'; });
    // кривая
    const path = (p, m) => {
      let d = '', pen = false, last = null; const cl = v => Math.max(-300, Math.min(500, v));
      p.forEach(([x, y]) => {
        const X = PX(m.sx * x), Y = PY(m.sy * y), out = X < -60 || X > W + 60 || Y < -60 || Y > H + 60;
        if (out && (!last || last.out)) { last = { X, Y, out }; pen = false; return; }
        if (!pen && last) d += 'M' + f1(cl(last.X)) + ' ' + f1(cl(last.Y)) + ' L'; else d += pen ? 'L' : 'M';
        d += f1(cl(X)) + ' ' + f1(cl(Y)) + ' '; pen = !out; last = { X, Y, out };
      });
      return d;
    };
    r.maps.slice(1).forEach(m => segs.forEach(s => { h += '<path d="' + path(s.p, m) + '" class="cv dim"/>'; }));
    segs.forEach(s => { h += '<path d="' + path(s.p, r.maps[0]) + '" class="cv' + (s.q.neg ? ' dim' : '') + '"/>'; });
    // стрелки: направление роста t
    const all = []; r.maps.forEach(m => segs.forEach(s => s.p.forEach(p => { const X = PX(m.sx * p[0]), Y = PY(m.sy * p[1]); if (X > -5 && X < W + 5 && Y > -5 && Y < H + 5) all.push([X, Y]); })));
    const taken = [];
    if (segs.length < 13) segs.forEach(s => {
      const v = s.p.map(p => [PX(p[0]), PY(p[1])]).filter(p => p[0] > 3 && p[0] < W - 3 && p[1] > 3 && p[1] < H - 3); if (v.length < 4) return;
      let L = 0; const ac = [0]; for (let i = 1; i < v.length; i++) { L += Math.hypot(v[i][0] - v[i - 1][0], v[i][1] - v[i - 1][1]); ac.push(L); } if (L < 14) return;
      let best = null;
      for (const q of [0.5, 0.4, 0.6, 0.3, 0.7]) { const i = Math.max(1, ac.findIndex(a => a >= L * q)), d = Math.min(...dots.map(z => Math.hypot(z.X - v[i][0], z.Y - v[i][1])), 99); if (!best || d > best.d + 3) best = { i, d }; if (d > 9) break; }
      const i = best.i, [X, Y] = v[i], an = Math.atan2(v[Math.min(i + 1, v.length - 1)][1] - v[i - 1][1], v[Math.min(i + 1, v.length - 1)][0] - v[i - 1][0]) * 180 / Math.PI;
      taken.push([X, Y]); h += '<path d="M-3.6 -3.6 L4.2 0 L-3.6 3.6 Z" transform="translate(' + f1(X) + ' ' + f1(Y) + ') rotate(' + an.toFixed(0) + ')" class="ar"/>';
    });
    if (r.t0 && isFinite(r.t0.x) && isFinite(r.t0.y)) {
      const X = PX(r.t0.x), Y = PY(r.t0.y), a = r.t0.k === null ? [0, 1] : [sx, -r.t0.k * sy], l = Math.hypot(a[0], a[1]), z = 34 / l;
      h += '<line x1="' + f1(X - a[0] * z) + '" y1="' + f1(Y - a[1] * z) + '" x2="' + f1(X + a[0] * z) + '" y2="' + f1(Y + a[1] * z) + '" class="tn"/><circle cx="' + f1(X) + '" cy="' + f1(Y) + '" r="3" class="pe"/>';
    }
    r.open.forEach(p => { h += '<circle cx="' + f1(PX(p.x)) + '" cy="' + f1(PY(p.y)) + '" r="2.4" class="op"/>'; });
    // точки с номерами: номер ставим туда, где свободнее
    dots.forEach(p => {
      if (p.X < 0 || p.X > W || p.Y < 0 || p.Y > H) return;
      h += '<circle cx="' + f1(p.X) + '" cy="' + f1(p.Y) + '" r="2.3" class="pz"/>';
      let b = null;
      for (let k = 0; k < 12; k++) {
        const X = p.X + 9 * Math.cos(k * Math.PI / 6), Y = p.Y + 9 * Math.sin(k * Math.PI / 6); if (X < 5 || X > W - 5 || Y < 6 || Y > H - 6) continue;
        let d = 14; all.forEach(q => { d = Math.min(d, Math.hypot(q[0] - X, q[1] - Y)); }); taken.concat(dots.map(z => [z.X, z.Y])).forEach(q => { d = Math.min(d, Math.hypot(q[0] - X, q[1] - Y) - 2); });
        if (inY) d = Math.min(d, Math.abs(Y - oy) + 1.5); if (inX) d = Math.min(d, Math.abs(X - ox) + 1.5);
        if (!b || d > b.d + 0.2) b = { X, Y, d };
      }
      if (b && b.d > 1.5) { taken.push([b.X, b.Y]); h += '<text x="' + f1(b.X) + '" y="' + f1(b.Y + 3.2) + '" class="nm" text-anchor="middle">' + p.n + '</text>'; }
    });
    return h + '</svg>' + (eq ? '' : '<div class="note hint">масштаб по осям разный</div>');
  }
  /* ---------- эскиз: два простых графика и общий ---------- */
  function plotSVG(o) {
    const W = 168, [xa, xb] = o.win, N = 520, f1 = v => v.toFixed(1), xs = []; for (let i = 0; i <= N; i++) xs.push(xa + (xb - xa) * i / N);
    (o.brk || []).concat(o.VA || []).forEach(v => { if (v > xa && v < xb) { const d = (xb - xa) / N; [1e-3, 0.02, 0.1, 0.3].forEach(q => xs.push(v - q * d, v + q * d)); } }); xs.sort((a, b) => a - b);
    const curve = (F, brk) => { const c = [[]]; let last = null; xs.forEach(x => { const y = F(x); if (!isFinite(y) || (last !== null && brk.some(v => (last - v) * (x - v) <= 0))) c.push([]); if (isFinite(y)) c[c.length - 1].push([x, y]); last = x; }); return c.filter(q => q.length > 1); };
    const main = curve(o.F, (o.brk || []).concat(o.VA || [])), ys = main.flatMap(c => c.map(p => p[1])).sort((a, b) => a - b), q = k => ys.length ? ys[Math.round(k * (ys.length - 1))] : 0, unb = (o.VA || []).some(v => v > xa - 1e-9 && v < xb + 1e-9);
    const sp = (o.sp || []).filter(p => p[0] >= xa && p[0] <= xb && isFinite(p[1])).map(p => p[1]), top = Math.max(...sp.map(Math.abs), 0.5);
    let lo = unb ? q(0.07) : q(0.02), hi = unb ? q(0.93) : q(0.98); if (!unb && hi - lo < 7 * Math.max(1, top)) { lo = q(0); hi = q(1); } sp.concat([0]).forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v); }); if (hi - lo > 14 * Math.max(1, top)) { const m = 7 * Math.max(1, top); lo = Math.max(lo, -m); hi = Math.min(hi, m); }
    (o.OBL || []).forEach(a => { if (!a.k) { lo = Math.min(lo, a.b); hi = Math.max(hi, a.b); } }); if (hi - lo < 1e-6) { hi += 1; lo -= 1; } const d0 = hi - lo; hi += d0 * 0.14; lo -= d0 * (lo < 0 ? 0.14 : 0.18);
    let H = o.H || 104; const sx = W / (xb - xa); let sy = H / (hi - lo); if (sy / sx < 1.9 && sx / sy < 1.9) { const H1 = sx * (hi - lo); if (H1 > 70 && H1 < 150) { H = Math.round(H1); sy = sx; } else { const c = (hi + lo) / 2; if (sy > sx) { lo = c - H / sx / 2; hi = c + H / sx / 2; sy = sx; } } }
    const X = x => (x - xa) * sx, Y = y => (hi - y) * sy; let h = '<svg class="gr pg" viewBox="0 0 ' + W + ' ' + H + '" width="100%">';
    const step = (s, m) => { const d = m / s, p = Math.pow(10, Math.floor(Math.log10(d))); return [1, 2, 5, 10].map(k => k * p).find(v => v >= d); }, lab = v => String(+v.toPrecision(6)).replace('.', ',').replace('-', '−');
    const dots = (o.pts || []).filter(p => p.x >= xa && p.x <= xb && p.y >= lo && p.y <= hi).map(p => ({ X: X(p.x), Y: Y(p.y), n: p.n })), free = (A, B) => dots.every(z => Math.abs(z.X - A) > 8 || Math.abs(z.Y - B) > 8), ox = X(0), oy = Y(0), inX = ox > 0 && ox < W, inY = oy > 0 && oy < H;
    if (inY) { h += '<line x1="0" y1="' + f1(oy) + '" x2="' + W + '" y2="' + f1(oy) + '" class="ax"/>'; const s = step(sx, 24); for (let k = Math.ceil(xa / s); k * s <= xb; k++) if (k) { const x = X(k * s), y = oy > H - 11 ? oy - 4 : oy + 9; if (x < 8 || x > W - 12) continue; h += '<line x1="' + f1(x) + '" y1="' + f1(oy - 2) + '" x2="' + f1(x) + '" y2="' + f1(oy + 2) + '" class="ax"/>' + (free(x, y - 2.5) ? '<text x="' + f1(x) + '" y="' + f1(y) + '" class="tk" text-anchor="middle">' + lab(k * s) + '</text>' : ''); } }
    if (inX) { h += '<line x1="' + f1(ox) + '" y1="0" x2="' + f1(ox) + '" y2="' + H + '" class="ax"/>'; const s = step(sy, 22); for (let k = Math.ceil(lo / s); k * s <= hi; k++) if (k) { const y = Y(k * s); if (y < 12 || y > H - 5) continue; h += '<line x1="' + f1(ox - 2) + '" y1="' + f1(y) + '" x2="' + f1(ox + 2) + '" y2="' + f1(y) + '" class="ax"/>' + (free(ox + (ox < 18 ? 8 : -8), y) ? '<text x="' + f1(ox < 18 ? ox + 4 : ox - 4) + '" y="' + f1(y + 2.6) + '" class="tk" text-anchor="' + (ox < 18 ? 'start' : 'end') + '">' + lab(k * s) + '</text>' : ''); } }
    (o.VA || []).forEach(v => { if (v >= xa && v <= xb) h += '<line x1="' + f1(X(v)) + '" y1="0" x2="' + f1(X(v)) + '" y2="' + H + '" class="as"/>'; });
    (o.OBL || []).forEach(a => { const m = Math.max(xa, Math.min(xb, 0)), l = !a.sides || a.sides.includes(-1) ? xa : m, r = !a.sides || a.sides.includes(1) ? xb : m; h += '<line x1="' + f1(X(l)) + '" y1="' + f1(Y(a.k * l + a.b)) + '" x2="' + f1(X(r)) + '" y2="' + f1(Y(a.k * r + a.b)) + '" class="as"/>'; });
    const cl = v => Math.max(-90, Math.min(H + 90, v)), path = cs => cs.map(c => { let d = '', pen = false, pr = null; c.forEach(([x, y]) => { const px = X(x), py = Y(y), out = py < -40 || py > H + 40; if (out && (!pr || pr[2])) { pr = [px, py, true]; pen = false; return; } if (!pen && pr) d += 'M' + f1(pr[0]) + ' ' + f1(cl(pr[1])) + ' L'; else d += pen ? 'L' : 'M'; d += f1(px) + ' ' + f1(cl(py)) + ' '; pen = !out; pr = [px, py, out]; }); return d; }).join('');
    (o.under || []).forEach(u => { h += '<path d="' + path(curve(u.F, u.brk || [])) + '" class="cv ' + u.cls + ' un"/>'; });
    h += '<path d="' + path(main) + '" class="cv ' + (o.cls || '') + '"/>'; (o.hol || []).forEach(p => { h += '<circle cx="' + f1(X(p[0])) + '" cy="' + f1(Y(p[1])) + '" r="2.6" class="op"/>'; });
    const all = main.flatMap(c => c.map(p => [X(p[0]), Y(p[1])])).filter(p => p[1] > -5 && p[1] < H + 5), taken = [];
    dots.forEach(p => { h += '<circle cx="' + f1(p.X) + '" cy="' + f1(p.Y) + '" r="2.2" class="pz"/>'; let b = null; for (let k = 0; k < 12; k++) { const x = p.X + 9 * Math.cos(k * Math.PI / 6), y = p.Y + 9 * Math.sin(k * Math.PI / 6); if (x < 5 || x > W - 5 || y < 6 || y > H - 6) continue; let d = 14; all.forEach(q => { d = Math.min(d, Math.hypot(q[0] - x, q[1] - y)); }); taken.concat(dots.map(z => [z.X, z.Y])).forEach(q => { d = Math.min(d, Math.hypot(q[0] - x, q[1] - y) - 2); }); if (inY) d = Math.min(d, Math.abs(y - oy) + 1.5); if (inX) d = Math.min(d, Math.abs(x - ox) + 1.5); if (!b || d > b.d + 0.2) b = { x, y, d }; } if (b && b.d > 1.5) { taken.push([b.x, b.y]); h += '<text x="' + f1(b.x) + '" y="' + f1(b.y + 3.2) + '" class="nm" text-anchor="middle">' + p.n + '</text>'; } });
    return h + '<text x="' + (W - 3) + '" y="' + f1(Math.max(8, Math.min(H - 3, oy - 4))) + '" class="tk" text-anchor="end">' + (o.ax || 'x') + '</text>' + (o.ay ? '<text x="' + f1(ox + 4) + '" y="8" class="tk">' + o.ay + '</text>' : '') + '</svg>';
  }
  let skRes = null;
  function goSk(f) {
    let r; try { r = CAS.LIM.sketch(f); } catch (e) { if (DBGQ) console.log(e); shake(e.message.length > 52 || !/[а-я]/i.test(e.message) ? 'Не удалось' : e.message); return; }
    skRes = r; const ch = r.kind === 'chain', cp = r.kind === 'comp';
    if (r.g1) r.s1 = plotSVG(Object.assign({ cls: 'c1', ay: cp ? 'u' : 'y' }, r.g1)); if (r.g2) r.s2 = plotSVG(Object.assign({ cls: 'c2', ax: cp ? 'u' : 'x', ay: 'y' }, r.g2));
    const un = []; if (r.env && r.g1) un.push({ F: r.g1.F, cls: 'c1', brk: r.g1.brk }, { F: x => -r.g1.F(x), cls: 'c1', brk: r.g1.brk }); else if (r.g1 && !(r.kind === 'quot')) { un.push({ F: r.g1.F, cls: 'c1', brk: r.g1.brk }); if (r.g2 && !cp) un.push({ F: r.g2.F, cls: 'c2', brk: r.g2.brk }); }
    r.s3 = plotSVG(Object.assign({ under: un, H: 124, ay: 'y' }, r.g)); fx.innerHTML = '<i>y</i> = ' + shownExpr(fields.f); show(resultView); buzz([12, 30, 12]);
    const gc = (lbl, svg, c, dl) => { const g = card(lbl, svg, { k: 'sk:steps', tap: true, color: c, delay: dl }); g.querySelector('.val').classList.remove('big', 'huge'); g.classList.add('graph', 'gl'); };
    if (r.s1) gc('1) ' + r.h1, r.s1, '#409cff', 0); if (r.s2) gc('2) ' + r.h2, r.s2, '#30d158', 0.05); gc(r.s1 ? 'общий график' : 'график', r.s3, COLORS[4], 0.1);
    card('асимптоты', r.asym.length ? r.asym.slice(0, 6).join('<br>') : 'нет', { k: 'sk:asSteps', tap: true, color: COLORS[3], cls: 'pts', delay: 0.15 });
  }

  /* ---------- полярные координаты ---------- */
  function polarSVG(r) {
    const v = r.tab.map(q => Math.abs(q.r)).filter(z => z > 1e-9).sort((a, b) => a - b), base = v.length ? Math.min(v[v.length - 1], 12 * v[v.length >> 1]) : 1;
    return paramSVG({ polar: true, base, rows: r.segs, X: t => r.F(t) * Math.cos(t), Y: t => r.F(t) * Math.sin(t), pts: r.pts.filter(p => !r.unbounded || Math.hypot(p.x, p.y) < base * 1.4), open: [], maps: [{ sx: 1, sy: 1 }], AS: r.AS, unbounded: r.unbounded, t0: null, rays: r.rays });
  }
  function rphiSVG(r) {                       // r как обычная функция от φ
    const W = 168, H = 96, m0 = Math.min(r.lo, ...r.tab.map(q => q.v)), sh = r.per && m0 < r.lo ? m0 - r.lo : 0, a = r.lo + sh, b = r.hi + sh, N = 420, p = [];
    const vs = r.tab.map(q => Math.abs(q.r)).filter(z => z > 1e-9).sort((x, y) => x - y), base = vs.length ? Math.min(vs[vs.length - 1], 12 * vs[vs.length >> 1]) : 1;
    let lo = 0, hi = 0; for (let i = 0; i <= N; i++) { const t = a + (b - a) * i / N, y = r.F(t); p.push([t, y]); if (isFinite(y) && (!r.unbounded || Math.abs(y) < base * 1.35)) { lo = Math.min(lo, y); hi = Math.max(hi, y); } }
    if (hi - lo < 1e-9) hi = 1; const d = hi - lo; hi += d * 0.16; lo -= lo < 0 ? d * 0.16 : d * 0.2;
    const X = t => 10 + (t - a) / (b - a) * (W - 16), Y = y => (hi - y) / (hi - lo) * H, f1 = z => z.toFixed(1), cl = z => Math.max(-60, Math.min(H + 60, z)); let h = '<svg class="gr pg" viewBox="0 0 ' + W + ' ' + H + '" width="100%">';
    r.rays.forEach(t => { if (t >= a - 1e-9 && t <= b + 1e-9) h += '<line x1="' + f1(X(t)) + '" y1="0" x2="' + f1(X(t)) + '" y2="' + H + '" class="ry"/>'; });
    const ox = X(Math.max(a, Math.min(b, 0))); h += '<line x1="0" y1="' + f1(Y(0)) + '" x2="' + W + '" y2="' + f1(Y(0)) + '" class="ax"/><line x1="' + f1(ox) + '" y1="0" x2="' + f1(ox) + '" y2="' + H + '" class="ax"/>';
    const st = [1, 2, 4, 8, 16, 32].find(k => (b - a) / (k * Math.PI / 2) <= 6.5) || 64, nm = k => { const n = k * st; if (n % 2 === 0) { const q = n / 2; return (q === 1 ? '' : q === -1 ? '−' : String(q).replace('-', '−')) + 'π'; } return (n === 1 ? '' : n === -1 ? '−' : String(n).replace('-', '−')) + 'π/2'; };
    for (let k = Math.ceil(a / (st * Math.PI / 2) - 1e-9); k * st * Math.PI / 2 <= b + 1e-9; k++) if (k) { const x = X(k * st * Math.PI / 2); h += '<line x1="' + f1(x) + '" y1="' + f1(Y(0) - 2) + '" x2="' + f1(x) + '" y2="' + f1(Y(0) + 2) + '" class="ax"/><text x="' + f1(Math.max(8, Math.min(W - 9, x))) + '" y="' + f1(Math.min(H - 2, Y(0) + 9)) + '" class="tk" text-anchor="middle">' + nm(k) + '</text>'; }
    let dd = '', pen = false; p.forEach(([t, y], i) => { if (!isFinite(y) || (i && isFinite(p[i - 1][1]) && Math.abs(Y(y) - Y(p[i - 1][1])) > 3 * H)) { pen = false; if (!isFinite(y)) return; } dd += (pen ? 'L' : 'M') + f1(X(t)) + ' ' + f1(cl(Y(y))) + ' '; pen = true; });
    h += '<path d="' + dd + '" class="cv"/>'; r.tab.forEach(q => { if (q.v >= a - 1e-9 && q.v <= b + 1e-9 && Math.abs(q.r) <= hi * 1.01 + 1e-9 && q.r >= lo) h += '<circle cx="' + f1(X(q.v)) + '" cy="' + f1(Y(q.r)) + '" r="2" class="pz"/>'; });
    return h + '<text x="' + f1(ox + 4) + '" y="8" class="tk">r</text><text x="' + (W - 3) + '" y="' + f1(Y(0) - 8) + '" class="tk" text-anchor="end">φ</text></svg>';
  }
  let polRes = null, polSkip = false;
  function goPol(f) {
    const lim = {}; for (const k of ['pa', 'pb']) if (fields[k]) { try { lim[k] = parseField(fields[k]); if (!isFinite(CAS.evalNode(lim[k], 0))) throw new Error('Нужно число, например 2π'); } catch (e) { setField(k); shake(e.message); return; } }
    let r; try { r = CAS.LIM.polar(f, { a: lim.pa || null, b: lim.pb || null, skip: polSkip }); } catch (e) { if (DBGQ) console.log(e); if (polSkip && /нигде/.test(e.message)) { polSkip = false; return goPol(f); } shake(e.message.length > 52 || !/[а-я]/i.test(e.message) ? 'Не удалось' : e.message); return; }
    polRes = r; r.g1 = polarSVG(r); r.g2 = rphiSVG(r);
    fx.innerHTML = '<i>r</i> = ' + shownExpr(fields.f); show(resultView); buzz([12, 30, 12]);
    const g = card('график', r.g1, { k: 'po:steps', tap: true, color: COLORS[4] }); g.querySelector('.val').classList.remove('big', 'huge'); g.classList.add('graph');
    if (r.choice) { const c = document.createElement('div'); c.className = 'nctl seg'; c.innerHTML = '<span>где <i>r</i> &lt; 0</span><button type="button" data-sk="0" class="' + (r.skip ? '' : 'on') + '">|<i>r</i>| напротив</button><button type="button" data-sk="1" class="' + (r.skip ? 'on' : '') + '">не берём</button>'; list.appendChild(c); }
    if (r.name || r.eq) card(r.name || 'в координатах <i>x</i> и <i>y</i>', r.eq || '<span class="pn1">строим по точкам</span>', { k: 'po:dec', tap: !!r.dec, color: COLORS[1], delay: 0.05 });
    card('где <i>r</i> ≥ 0', (/∈|\[|\(/.test(r.sect) ? '<i>φ</i> ∈ ' : '') + r.sect, { k: 'po:where', tap: true, color: COLORS[2], delay: 0.1 });
    if (r.easy) card('по точкам', 'таблица и график <i>r</i>(<i>φ</i>)', { k: 'po:byPts', tap: true, color: COLORS[3], delay: 0.15, cls: 'rmore pts' });
  }

  /* ---------- параметрическая функция ---------- */
  // как на семинаре: сначала x(t) и y(t), потом по ним кривая
  function xyGraphs(r, T) {
    const e = r.rows.flatMap(q => [q.a, q.b]).filter(v => v !== null && isFinite(v)), inL = r.rows.some(q => q.a === null || !isFinite(q.a)), inR = r.rows.some(q => q.b === null || !isFinite(q.b)), sym = r.maps.length > 1; let a = Math.min(...e, 0), b = Math.max(...e, 0); const w = Math.max(2, (b - a) * 0.8); if (inL) a -= w; if (inR) b += w; if (sym && (inR || inL)) { b = Math.max(b, -a); a = -b; } if (b - a < 1e-6) { a -= 2; b += 2; }
    const per = [1, 2, 4].map(k => k * Math.PI).find(p => [0.3, 0.9, 1.7, 2.6, 4.1].every(t => [r.X, r.Y].every(F => { const u = F(t), v = F(t + p); return isFinite(u) && Math.abs(u - v) < 1e-9 * Math.max(1, Math.abs(u)); }))); if (per && !inL && !inR) { a = 0; b = per; }
    const one = (F, cls, nm) => { const va = [...new Set(e)].flatMap(v => [v, -v]).filter((v, i, l) => l.indexOf(v) === i && v >= a && v <= b && [1, -1].some(s => { const p = Math.abs(F(v + s * 1e-3)), q = Math.abs(F(v + s * 1e-7)); return q > 1e3 && q > 5 * p; })); return plotSVG({ F, win: [a, b], VA: va, brk: va, OBL: [], sp: e.filter(v => isFinite(F(v)) && !va.includes(v)).map(v => [v, F(v)]), cls, ax: 't', ay: nm, H: 92 }); };
    const st = { cap: 'Два промежуточных графика', h: ['<b class="g1"><i>x</i>(<i>t</i>)</b> = ' + T(CAS.toHTML(CAS.simplify(r.xt))), one(r.X, 'c1', 'x'), '<b class="g2"><i>y</i>(<i>t</i>)</b> = ' + T(CAS.toHTML(CAS.simplify(r.yt))), one(r.Y, 'c2', 'y'), 'берём <i>t</i> = <i>t</i><sub>0</sub>: первый график даёт <i>x</i><sub>0</sub>, второй <i>y</i><sub>0</sub>', 'ставим точку (<i>x</i><sub>0</sub>; <i>y</i><sub>0</sub>) на общем графике'] };
    const i = r.steps.findIndex(s => /^1\./.test(s.cap)); r.steps = r.steps.slice(0, i + 1).concat([st], r.steps.slice(i + 1));
  }
  function goPar(xt) {
    let yt, t0 = null;
    if (!fields.g) { setField('g'); shake('Введите y(t)'); return; }
    try { yt = parseField(fields.g, true); } catch (e) { setField('g'); shake(e.message); return; }
    if (fields.pt) { try { t0 = parseField(fields.pt); } catch (e) { setField('pt'); shake(e.message); return; } }
    let r; try { r = CAS.param(xt, yt, t0); } catch (e) { shake(e.message.length > 40 ? 'Не удалось' : e.message); return; }
    parRes = r;
    const T = h => h.replace(/<i>x<\/i>/g, '<i>t</i>');
    fx.innerHTML = '<i>x</i> = ' + T(shownExpr(fields.f)) + ', <i>y</i> = ' + T(shownExpr(fields.g));
    show(resultView); buzz([12, 30, 12]);
    pgRes = null;
    try {
      pgRes = CAS.paramStudy(xt, yt);
      if (t0) { const v = CAS.evalNode(t0, 0); pgRes.t0 = { x: pgRes.X(v), y: pgRes.Y(v), k: r.k ? CAS.evalNode(r.k, 0) : null }; }
      pgRes.svg = paramSVG(pgRes); xyGraphs(pgRes, T);
    } catch (e) { pgRes = null; }
    if (pgRes) { const g = card('график', pgRes.svg, { k: 'pg', tap: true, color: COLORS[4] }); g.querySelector('.val').classList.remove('big', 'huge'); g.classList.add('graph'); }
    card('<i>y</i>′<sub><i>x</i></sub> =', T(CAS.toHTML(r.yp)), { k: 'par', tap: true, color: COLORS[0] });
    card('<i>y</i>″<sub><i>xx</i></sub> =', T(CAS.toHTML(r.ypp)), { k: 'par', tap: true, color: COLORS[1], delay: 0.08 });
    if (t0) {
      card('касательная', tanLine(r.steps, 'Касательная'), { delay: 0.12, color: COLORS[2], k: 'par', tap: true });
      card('нормаль', tanLine(r.steps, 'Нормаль'), { delay: 0.16, color: '#8e8e93', cls: 'check' });
    }
  }

  /* ---------- интегралы ---------- */
  function goInt(f) {
    fx.innerHTML = '∫ ' + shownExpr(fields.f) + ' <i>dx</i>';
    show(resultView);
    stopSearch(); CAS.DBG.ms = 0;                     // сразу — первое найденное решение, короткое ищем в фоне
    let r = null; try { r = CAS.integChain(f); } catch (e) { r = null; }
    CAS.DBG.ms = 1200;
    showInt(f, r);
    if (r && r.lines.length > 5) startSearch(f, r);
  }
  /* ---- поиск самого короткого пути ---- */
  let wk = null, wkId = 0, wkT = 0, pending = false, waiting = false;
  function stopSearch() { pending = waiting = false; clearTimeout(wkT); if (wk) { try { wk.terminate(); } catch (e) {} wk = null; } }
  function searchDone(f, r0, r) {
    const wait = waiting; stopSearch();
    if (r && r.lines && r.lines.join() !== r0.lines.join()) {
      const vis = stepView.hidden || wait;
      if (vis) { list.innerHTML = ''; showInt(f, r, true); if (!resultView.hidden) MathFit.run(list); }
    }
    if (wait) openSteps('int');
  }
  function slow(f, r0) { let r = null; CAS.DBG.ms = 1500; try { r = CAS.integChain(f); } catch (e) { r = null; } searchDone(f, r0, r); }
  function startSearch(f, r0) {
    const id = ++wkId; pending = true;
    try {
      wk = new Worker('worker.js?v=43');
      wk.onmessage = e => { if (e.data.id === id && pending) searchDone(f, r0, e.data.r); };
      wk.onerror = () => { if (!pending || id !== wkId) return; wk = null; if (waiting) slow(f, r0); };
      wk.postMessage({ id, f, ms: 5000 });
      wkT = setTimeout(() => { if (pending && id === wkId) searchDone(f, r0, null); }, 9000);
    } catch (e) { wk = null; }
    openWait = () => { waiting = true; if (!wk) setTimeout(() => slow(f, r0), 60); };
  }
  let openWait = () => {};
  function showInt(f, r, quiet) {
    intRes = r;
    if (r) {
      if (!quiet) buzz([12, 30, 12]);
      card('∫ <i>f</i>(<i>x</i>) <i>dx</i> =' + (r.note ? ' <span class="note-in">(' + r.note + ')</span>' : ''), r.lines[r.lines.length - 1], { k: 'int', tap: r.lines.length > 1, color: COLORS[1] });
      card('проверка', r.checkH || '(' + CAS.toHTML(r.F) + ')′ = <i>f</i>(<i>x</i>) ✓', { color: '#8e8e93', delay: 0.1, cls: 'check' });
    } else {
      buzz([30, 40, 30]);
      let why = null; try { why = CAS.whyNot(f); } catch (e) { why = null; }
      card('∫ <i>f</i>(<i>x</i>) <i>dx</i>', why ? '«Неберущийся» интеграл: ' + why : 'Не смог найти первообразную. Это не доказывает, что она не берётся — калькулятор просто не знает подходящего приёма', { cls: 'error' });
    }
  }

  /* ---------- Тейлор ---------- */
  function goTay(f) {
    let x0, n, xv = null, xNode = null;
    try { x0 = parseField(fields.x0 || '0'); } catch (e) { setField('x0'); shake(e.message); return; }
    n = Number((fields.n || '').replace('−', '-'));
    if (!Number.isInteger(n) || n < 0 || n > 10) { setField('n'); shake('n — целое от 0 до 10'); return; }
    if (fields.x) {
      try { xNode = parseField(fields.x); xv = CAS.evalNode(xNode, 0); if (!isFinite(xv)) throw new Error('Неверное x'); }
      catch (e) { setField('x'); shake(e.message); return; }
    }
    let T;
    try { T = CAS.taylor(f, x0, n); } catch (e) { setField('f'); shake(e.message); return; }
    const x0v = CAS.evalNode(x0, 0), x0H = CAS.toHTML(CAS.simplify(x0));
    tayRes = { T, n, x0H, f };
    fx.innerHTML = shownExpr(fields.f) + ', <i>x</i><sub>0</sub>=' + x0H + ', <i>n</i>=' + n;
    show(resultView); buzz([12, 30, 12]);
    const Tn = '<i>T</i><sub>' + n + '</sub>(<i>x</i>)';
    card(Tn + ' =', T.poly, { k: 'tay', tap: true, color: COLORS[0] });
    card('остаток (Лагранж), ξ между <i>x</i><sub>0</sub> и <i>x</i>', '<i>R</i><sub>' + n + '</sub>(<i>x</i>) = ' + T.remH, { delay: 0.08, color: COLORS[3] });
    card('остаток (Пеано)', '<i>R</i><sub>' + n + '</sub>(<i>x</i>) = <i>o</i>(' + T.baseH + (n ? '<sup>' + n + '</sup>' : '') + ')', { delay: 0.14, color: COLORS[2] });
    if (xv !== null) {
      const tv = T.terms.reduce((s, t) => s + CAS.evalNode(t, xv), 0), fv = CAS.evalNode(T.ders[0], xv);
      let M = 0; const N = 400;
      for (let i = 0; i <= N; i++) { const t = x0v + (xv - x0v) * i / N, v = Math.abs(CAS.evalNode(T.ders[n + 1], t)); if (isFinite(v)) M = Math.max(M, v); }
      const bound = M * Math.pow(Math.abs(xv - x0v), n + 1) / Number(CAS.fact(n + 1));
      const xs = CAS.toHTML(CAS.simplify(xNode));
      card('при <i>x</i> = ' + xs, '<i>f</i>(' + xs + ') ≈ ' + '<i>T</i><sub>' + n + '</sub>(' + xs + ') = ' + fmt(tv), { delay: 0.2, color: COLORS[1] });
      card('точное значение', '<i>f</i>(' + xs + ') = ' + fmt(fv), { delay: 0.26, color: '#8e8e93' });
      card('погрешность', '|<i>f</i> − <i>T</i><sub>' + n + '</sub>| = ' + fmt(Math.abs(fv - tv)), { delay: 0.32, color: COLORS[4] });
      card('оценка остатка', '|<i>R</i><sub>' + n + '</sub>| ≤ ' + frac('<i>M</i>', (n + 1) + '!') + '|<i>x</i> − <i>x</i><sub>0</sub>|<sup>' + (n + 1) + '</sup> = ' + fmt(bound) +
        '<div class="note"><i>M</i> = max|<i>f</i><sup>(' + (n + 1) + ')</sup>| = ' + fmt(M) + '</div>', { delay: 0.38, color: COLORS[4] });
    }
  }
  const frac = (a, b) => '<span class="frac"><span class="fn">' + a + '</span><span class="fd">' + b + '</span></span>';

  /* ---------- пределы (Тейлор, замена t = 1/x) ---------- */
  let limRes = null, limOld = null;
  function goLim(f) {
    const raw = (fields.a || '0').replace(/\s/g, '');
    let A, aH, dir = 0;
    if (/^\+?∞$/.test(raw)) { A = { kind: 'inf', sign: 1 }; aH = '+∞'; }
    else if (/^[−-]∞$/.test(raw)) { A = { kind: 'inf', sign: -1 }; aH = '−∞'; }
    else {
      const sd = raw.match(/^(.+)([+−-])0?$/), pr = sd ? sd[1] : raw; if (sd) dir = sd[2] === '+' ? 1 : -1;      // 0+ и 2− — с одной стороны
      let node; try { node = parseField(pr); if (!isFinite(CAS.evalNode(node, 0))) throw new Error('Неверная точка'); }
      catch (e) { setField('a'); shake(e.message); return; }
      A = { kind: 'num', node }; aH = CAS.toHTML(CAS.simplify(node));
    }
    let den = null;
    if (fields.d) {
      try { den = parseField(fields.d, true); f = CAS.parse('(' + toParse(fields.f) + ')/(' + toParse(fields.d) + ')'); }
      catch (e) { setField('d'); shake(e.message); return; }
    }
    saveHist();
    let r = null, old = null;
    try { r = CAS.LIM.any(f, A, dir); } catch (e) { setField('f'); shake(e.message.length > 40 ? 'Не удалось' : e.message); return; }
    if (!dir) { try { old = CAS.limit(f, A); if (!CAS.LIM.agree(old, r)) old = null; } catch (e) { old = null; } }
    limRes = r; limOld = old && old.steps.length > 1 && old.leadH !== '—' ? old : null;
    const one = dir || r.oneSide, sub = one ? (aH === '0' ? '' : aH) + (one > 0 ? '+0' : '−0') : aH;
    fx.innerHTML = 'lim<sub><i>x</i>→' + sub + '</sub> ' + (den ? frac(shownExpr(fields.f), shownExpr(fields.d)) : shownExpr(fields.f));
    show(resultView); buzz([12, 30, 12]);
    card('lim =', r.ans, { k: 'lim', tap: true, color: COLORS[3] });
    if (r.side) card('односторонние', r.side, { delay: 0.06, color: COLORS[4] });
    if (r.tags.length) card('как решаем', r.tags.map((t, i) => (r.tags.length > 1 ? (i + 1) + ') ' : '') + t).join('<br>'), { k: 'lim', tap: true, delay: 0.1, color: COLORS[0], cls: 'pts' });
    if (r.approx) card('примерно', '≈ ' + r.approx, { delay: 0.14, color: '#8e8e93', cls: 'check' });
    if (limOld) card('другой способ', 'через <i>o</i>-малое', { k: 'limo', tap: true, delay: 0.18, color: '#8e8e93', cls: 'check' });
  }
  /* ---------- последовательность: N(ε) ---------- */
  let seqRes = null, rydRes = null;
  function goSeq(f) {
    let e = null; if (fields.e) { try { e = CAS.evalNode(parseField(fields.e), 0); if (!(e > 0) || !isFinite(e)) throw new Error('ε должно быть больше 0'); } catch (x) { setField('e'); shake(x.message); return; } }
    let r; try { r = CAS.LIM.seqN(f, e || undefined); } catch (x) { shake(x.message.length > 44 ? 'Не удалось' : x.message); return; }
    seqRes = r; fx.innerHTML = '<i>a<sub>n</sub></i> = ' + shownExpr(fields.f); show(resultView); buzz([12, 30, 12]);
    if (r.none) { card('lim <i>a<sub>n</sub></i>', 'предела нет', { k: 'sq', tap: true, color: COLORS[4] }); return; }
    const L = r.isM ? 'M' : 'ε'; card('<i>N</i>(' + L + ') =', r.ans, { k: 'sq', tap: true, color: COLORS[3] });
    card('предел', r.isM ? 'бесконечен, поэтому <i>a<sub>n</sub></i> сравниваем с большим <i>M</i>' : '<i>a</i> = ' + r.a, { k: 'sq', tap: true, color: COLORS[0], delay: 0.06, cls: r.isM ? 'check' : '' });
    r.svg = ''; try { r.svg = seqSVG(r, e); } catch (x) { r.svg = ''; }
    if (r.svg) { const g = card('рисунок', r.svg, { k: 'sq', tap: true, color: COLORS[1], delay: 0.1 }); g.querySelector('.val').classList.remove('big', 'huge'); g.classList.add('graph'); }
    if (r.nums.length) card('на числах', r.nums.map(z => L + ' = ' + String(z.z).replace('.', ',') + ': с <i>n</i> = ' + z.n).join('<br>'), { k: 'sq', tap: true, color: '#8e8e93', cls: 'pts', delay: 0.14 });
    if (r.proved === false) card('важно', 'оценка взята с запасом и проверена на числах, строгого вывода нет', { cls: 'check', color: COLORS[4], delay: 0.18 });
  }
  function seqSVG(r, e0) {                    // точки (n; aₙ), полоса a ± ε, граница N
    const W = 168, H = 112, F = n => CAS.evalNode(r.f, n), good = e => { const n = Math.floor(r.Nf(e)) + 1; return n >= 3 && n <= 16; };
    let e = e0; if (!e) { const L = r.isM ? [1e4, 1e3, 500, 200, 100, 50, 20, 10, 5, 3, 2] : [1, 0.5, 0.3, 0.2, 0.1, 0.05, 0.02, 0.01, 0.005, 0.001]; e = L.filter(good).pop() || (r.isM ? 10 : 0.1); }
    const N = Math.max(0, r.Nf(e)); if (N > 400) return ''; const K = Math.max(8, Math.ceil(N * 1.7) + 3), P = [];
    for (let n = 1; n <= K; n++) { const y = F(n); if (isFinite(y)) P.push([n, y]); } if (P.length < 3) return '';
    const a = r.isM ? 0 : r.av, up = r.isM && P[P.length - 1][1] < 0 ? -1 : 1; let lo, hi;
    if (r.isM) { lo = Math.min(0, up * e * 1.8); hi = Math.max(0, up * e * 1.8); }
    else { const q = P.slice(P.length > 6 ? 1 : 0).map(p => Math.abs(p[1] - a)).sort((x, y) => x - y), z = Math.max(e * 1.7, Math.min(q[q.length - 1], e * 6)); lo = a - (P.some(p => p[1] < a - 1e-9) ? z : e * 1.6); hi = a + (P.some(p => p[1] > a + 1e-9) ? z : e * 1.6); }
    const pd = (hi - lo) * 0.06; lo -= pd; hi += pd; const X = n => 8 + (n - 0.5) / K * (W - 12), Y = y => (hi - y) / (hi - lo) * (H - 14) + 2, f1 = v => v.toFixed(1), yN = H - 3;
    let h = '<svg class="gr sq" viewBox="0 0 ' + W + ' ' + H + '" width="100%">';
    if (r.isM) h += '<line x1="0" y1="' + f1(Y(up * e)) + '" x2="' + W + '" y2="' + f1(Y(up * e)) + '" class="as"/><text x="3" y="' + f1(Y(up * e) - 3) + '" class="tk">' + (up < 0 ? '−' : '') + 'M = ' + fmt(up * e * up) + '</text>';
    else h += '<rect x="0" y="' + f1(Y(a + e)) + '" width="' + W + '" height="' + f1(Y(a - e) - Y(a + e)) + '" class="bd"/><line x1="0" y1="' + f1(Y(a)) + '" x2="' + W + '" y2="' + f1(Y(a)) + '" class="as"/><text x="' + (W - 3) + '" y="' + f1(Y(a + e) - 2) + '" class="tk" text-anchor="end">a + ε</text><text x="' + (W - 3) + '" y="' + f1(Y(a - e) + 7) + '" class="tk" text-anchor="end">a − ε</text>';
    const xN = 8 + N / K * (W - 12); h += '<line x1="' + f1(xN) + '" y1="0" x2="' + f1(xN) + '" y2="' + (H - 11) + '" class="tn"/><text x="' + f1(Math.min(W - 14, Math.max(8, xN))) + '" y="' + yN + '" class="nm" text-anchor="middle">N</text>';
    const st = Math.max(1, Math.ceil(P.length / 60)); P.forEach((p, i) => { if (i % st) return; const y = Y(p[1]); if (y < -2 || y > H - 10) { h += '<path d="M' + f1(X(p[0]) - 2) + ' ' + (y < 0 ? 5 : H - 14) + ' h4 l-2 ' + (y < 0 ? -4 : 4) + ' z" class="of"/>'; return; } h += '<circle cx="' + f1(X(p[0])) + '" cy="' + f1(y) + '" r="' + (K > 30 ? 1.7 : 2.3) + '" class="' + (p[0] > N ? 'pe' : 'pn') + '"/>'; });
    return h + '</svg><div class="note hint">' + (r.isM ? 'M' : 'ε') + ' = ' + String(e).replace('.', ',') + ': зелёные точки (<i>n</i> &gt; <i>N</i>) ' + (r.isM ? 'все за линией <i>M</i>' : 'все в полосе') + '</div>';
  }
  /* ---------- ряды ---------- */
  function goRyd(f) {
    const hasN = letterAt(fields.f, 'n').size > 0, onlyX = !hasN && letterAt(fields.f, 'x').size > 0;
    let s = 1; if (fields.s && !onlyX) { try { s = CAS.evalNode(parseField(fields.s), 0); if (!Number.isInteger(s) || s < 0 || s > 1000) throw new Error('Начало — целое от 0 до 1000'); } catch (x) { setField('s'); shake(x.message); return; } }
    let d = 0.01; if (fields.tl) { try { d = CAS.evalNode(parseField(fields.tl), 0); if (!(d > 0 && d < 1)) throw new Error('Точность — число от 0 до 1'); } catch (x) { setField('tl'); shake(x.message); return; } }
    let r; try { r = onlyX ? CAS.LIM.expand(f) : CAS.LIM.series(f, s, d); } catch (x) { if (DBGQ) console.log(x); shake(x.message.length > 52 || !/[а-я]/i.test(x.message) ? 'Не удалось' : x.message); return; }
    rydRes = r;
    fx.innerHTML = r.exp ? '<i>f</i>(<i>x</i>) = ' + shownExpr(fields.f) : '∑<sub><i>n</i>=' + r.n0 + '</sub><sup>∞</sup> ' + shownExpr(fields.f); show(resultView); buzz([12, 30, 12]);
    if (!r.exp) { const c = document.createElement('div'); c.className = 'nctl'; c.innerHTML = '<span>начать с <i>n</i> =</span><button type="button" data-n="-1" aria-label="меньше">−</button><b>' + r.n0 + '</b><button type="button" data-n="1" aria-label="больше">+</button>'; list.appendChild(c); if (r.n0 !== s) { const w = document.createElement('div'); w.className = 'pick'; w.innerHTML = 'при меньших <i>n</i> общий член не определён'; list.appendChild(w); } }
    const pick = document.createElement('div'); pick.className = 'pick'; pick.textContent = 'Что показать с решением?'; list.appendChild(pick);
    r.items.filter(i => i.group === 'what').forEach((i, n) => rydCard(i, n * 0.04));
    if (r.tests && !r.power && r.type !== 'osc' && CAS.hasX(CAS.simplify(f))) card('по выбранному признаку', 'Даламбер, Коши, сравнение…', { k: 'ry+', tap: true, delay: 0.24, color: COLORS[3], cls: 'rmore pts' }).querySelector('.go').textContent = 'открыть ›';
  }
  function rydStart(d) {                      // − и + у начального номера
    const v = (rydRes ? rydRes.n0 : 1) + d; if (v < 0 || v > 1000) { buzz([20, 30, 20]); return; }
    fields.s = String(v); if (active === 's') expr = fields.s; go();
  }
  const DBGQ = /[?&]dbg/.test(location.search), KCOL = { yes: '#30d158', no: '#ff453a', cond: '#ffd60a', val: '#0a84ff', na: '#8e8e93' };
  function rydCard(i, dl) { return card(i.name, i.short, { k: 'ry:' + i.id, tap: true, delay: dl, color: KCOL[i.kind], cls: 'rc ' + i.kind }); }
  function rydMore() {                        // признаки считаем только по нажатию
    const b = list.querySelector('[data-k="ry+"]'); if (!b) return; b.querySelector('.go').textContent = '…';
    setTimeout(() => { const t = rydRes.tests(); b.remove(); const pick = document.createElement('div'); pick.className = 'pick'; pick.textContent = 'Каким признаком решать?'; list.appendChild(pick); t.forEach((i, n) => rydCard(i, n * 0.04)); if (!t.length) pick.textContent = 'Другие признаки здесь не подходят'; }, 30);
  }
  function stepBoxes(list, raw) {
    return list.map(s => '<div class="step' + (s.ans ? ' final' : '') + '"><div class="cap">' + s.cap + '</div>' +
      (Array.isArray(s.h) ? s.h : [s.h]).filter((h, i, a) => raw || i === 0 || h.replace(/^.*? = /, '') !== a[i - 1].replace(/^.*? = /, '') || h !== a[i - 1]).filter((h, i, a) => raw || i === 0 || h.replace(/^(=|.*? =) /, '') !== a[i - 1].replace(/^.*? = /, '')).map(h => /^<span class="th">/.test(h) ? '<div class="thm">' + h + '</div>' : '<div class="fx-line">' + h + '</div>').join('') +
      (s.note ? '<div class="cap note2">' + s.note + '</div>' : '') + '</div>').join('');
  }

  /* ---------- теоремы: список, формулировка, доказательство ---------- */
  let thBack = [], thNow = '';                 // по ссылке внутри доказательства — к другой теореме и обратно
  function goTeo() {
    fields[active] = expr; mode = 'teo'; thBack = []; list.scrollTop = 0; fx.innerHTML = 'Теоремы';
    list.innerHTML = TEOR.list.map(q => '<button type="button" class="mbtn thb" data-k="th:' + q.id + '" style="--c:#ffd60a"><span class="mi lim">' + q.m + '</span><span class="mt">' + q.name + '</span></button>').join('');
    show(resultView);
  }
  steps.addEventListener('click', e => { const a = e.target.closest('.tl'); if (!a) return; buzz(8); thBack.push([thNow, bare() ? scrollY : steps.scrollTop]); openSteps('th:' + a.dataset.th); });

  /* ---------- экран решения ---------- */
  const briefBtn = $('briefBtn'); let brief = false;
  try { brief = localStorage.getItem('brief') === '1'; } catch (e) {}
  briefBtn.addEventListener('click', () => { brief = !brief; buzz(8); try { localStorage.setItem('brief', brief ? '1' : '0'); } catch (e) {} openSteps('int'); });
  // что остаётся в режиме «кратко»: замены, u и dv, разложение на дроби
  const KEEP = /^(замена|[а-я ]*подстановк|дифференциальный бином|функция нечётна|берём|d[a-z] =|возвращаемся|раскладываем на простейшие|заносим|избавляемся|выражаем|подставляем найденные|при . =|тогда|J|дважды|ещё раз|u =|полный квадрат|раскрываем модул|при .{1,14}: ∫|постоянн|под корнем полный|готовим|первый случай|второй случай|основное тождество)/i;
  const expl = (h, cls) => '<div class="fx-line expl' + cls + (KEEP.test(h.replace(/<[^>]+>/g, '').trim()) ? ' keep' : '') + '">' + h + '</div>';
  function openSteps(k) {
    let title, html;
    if (String(k).startsWith('th:')) {
      const q = TEOR.list.find(z => z.id === k.slice(3)); if (!q) return; thNow = q.id;
      title = '<span class="rt">' + q.t + '</span>'; stitle.style.color = '#ffd60a';
      html = '<div class="invs lims teo">' + stepBoxes(q.main, true) + (q.proof.length > 1 ? '<div class="pick">Доказательство</div>' : '') + stepBoxes(q.proof, true) + stepBoxes(q.notes, true) + '</div>';
    } else if (k === 'pg') {
      if (!pgRes) return;
      title = 'Как строим'; stitle.style.color = COLORS[4];
      html = given(fx.innerHTML) + '<div class="invs">' + stepBoxes(pgRes.steps.map(s => Object.assign({}, s, { h: s.h.map(q => q === '%G%' ? pgRes.svg : q) })), true) + '</div>';
    } else if (k === 'imp' || k === 'par' || k === 'tan' || k === 'apx' || k === 'inv' || k === 'ser') {
      const r = k === 'imp' ? impRes : k === 'par' ? parRes : k === 'apx' ? apxRes : k === 'inv' ? invRes : k === 'ser' ? serRes : tanRes;
      if (!r) return;
      title = ({ imp: 'Неявная', par: 'Параметрическая', apx: 'Приближённо', tan: 'Касательная', inv: 'Исследование', ser: 'o-малое' })[k] + ' — решение'; stitle.style.color = COLORS[0];
      html = given(fx.innerHTML) + (k === 'inv' ? '<div class="invs">' + stepBoxes(r.steps, true) + '</div>' : stepBoxes(r.steps));
    } else if (k === 'lim') {
      if (!limRes) return;
      title = 'Предел — решение'; stitle.style.color = COLORS[3];
      html = given(fx.innerHTML) + '<div class="invs lims">' + stepBoxes(limRes.steps, true) + '</div>';
    } else if (String(k).startsWith('ry:')) {
      const i = rydRes && rydRes.items.find(z => z.id === k.slice(3)); if (!i) return;
      title = '<span class="rt">' + i.name + '</span>'; stitle.style.color = KCOL[i.kind];
      html = given(fx.innerHTML) + '<div class="invs lims">' + stepBoxes(i.steps, true) + '</div>';
    } else if (String(k).startsWith('po:')) {
      const id = k.slice(3), l = polRes && polRes[id]; if (!l) return;
      title = '<span class="rt">' + ({ steps: 'Как строим', dec: 'В координатах <i>x</i> и <i>y</i>', where: 'Где <i>r</i> ≥ 0', byPts: 'По точкам' })[id] + '</span>'; stitle.style.color = COLORS[({ steps: 4, dec: 1, where: 2, byPts: 3 })[id]];
      html = given(fx.innerHTML) + '<div class="invs lims">' + stepBoxes(l.map(s => Object.assign({}, s, { h: s.h.map(q => q === '%G%' ? polRes.g1 : q === '%R%' ? polRes.g2 : q === '%T%' ? polRes.tabH : q) })), true) + '</div>';
    } else if (String(k).startsWith('sk:')) {
      const l = skRes && skRes[k.slice(3)]; if (!l) return; title = '<span class="rt">' + (k === 'sk:steps' ? 'Как строим' : 'Асимптоты') + '</span>'; stitle.style.color = COLORS[k === 'sk:steps' ? 4 : 3];
      html = given(fx.innerHTML) + '<div class="invs lims">' + stepBoxes(l.map(s => Object.assign({}, s, { h: s.h.map(q => q === '%1%' ? skRes.s1 : q === '%2%' ? skRes.s2 : q === '%G%' ? skRes.s3 : q === '%T%' ? skRes.tabH : q) })), true) + '</div>';
    } else if (k === 'sq') {
      const r = seqRes; if (!r) return;
      title = '<i>N</i>(' + (r.isM ? 'M' : 'ε') + ') — решение'; stitle.style.color = COLORS[3];
      html = given(fx.innerHTML) + '<div class="invs lims">' + stepBoxes(r.steps.concat(r.svg ? [{ cap: 'Рисунок', h: [r.svg] }] : []), true) + '</div>';
    } else if (k === 'limo') {
      if (!limOld) return;
      title = 'Через <i>o</i>-малое'; stitle.style.color = COLORS[3];
      html = given(fx.innerHTML) + stepBoxes(limOld.steps);
    } else if (mode === 'der' || !isNaN(+k)) {
      k = +k; const prev = derivs[k - 1], res = derivs[k];
      if (!prev || !res) return;
      title = label(k) + ' — решение'; stitle.style.color = COLORS[(k - 1) % COLORS.length];
      let lines, ld = null;
      try { ld = CAS.logDiff(prev); } catch (e) { ld = null; }
      try { lines = CAS.chain(prev); } catch (e) { lines = ['(' + CAS.toHTML(prev) + ')′', CAS.toHTML(res)]; }
      html = given(label(k - 1) + ' = ' + CAS.toHTML(prev)) + (ld ? stepBoxes(ld) : chainBox(lines, label(k) + ' = '));
    } else if (k === 'int') {
      if (!intRes) return;
      stitle.style.color = COLORS[1]; title = '∫';
      if (pending) { title = '∫ — решение'; html = '<div class="step"><div class="cap">Ищу самое короткое решение…</div><div class="wait"></div></div>'; openWait(); }
      else html = '<div class="' + (brief ? 'brief' : '') + '">' + chainBox(intRes.lines, '') + '</div>';
    } else if (k === 'tay') {
      if (!tayRes) return;
      const { T, n, x0H } = tayRes;
      title = 'Тейлор — решение'; stitle.style.color = COLORS[0];
      const rows = [];
      for (let i = 0; i <= n; i++) rows.push(label(i, x0H) + ' = ' + CAS.toHTML(T.vals[i]));
      html = '<div class="step chain">' + rows.map(r => '<div class="fx-line">' + r + '</div>').join('') + '</div>';
      const gen = '<i>T</i><sub>' + n + '</sub>(<i>x</i>) = ' + frac('<i>f</i>(<i>x</i><sub>0</sub>)', '0!') + ' + ' + frac('<i>f</i>′(<i>x</i><sub>0</sub>)', '1!') + T.baseH + ' + … + ' +
        frac('<i>f</i><sup>(' + n + ')</sup>(<i>x</i><sub>0</sub>)', n + '!') + T.baseH + '<sup>' + n + '</sup>';
      html += chainBox([gen.replace(/^.*? = /, ''), T.poly], '<i>T</i><sub>' + n + '</sub>(<i>x</i>) = ');
    } else return;
    if (stepView.hidden) listScroll = bare() ? scrollY : list.scrollTop;
    briefBtn.hidden = k !== 'int' || pending; briefBtn.textContent = brief ? 'подробно' : 'кратко';
    stitle.innerHTML = title; steps.innerHTML = html;
    [...steps.children].forEach((el, i) => el.style.setProperty('--d', (i * 0.05) + 's'));
    show(stepView); steps.scrollTop = 0; MathFit.run(steps);
  }
  const given = h => '<div class="step given"><div class="fx-line">' + h + '</div></div>';
  function chainBox(lines, lhs) {
    return '<div class="step chain">' + lines.map((h, i) =>
      h.charAt(0) === '\u0001' ? expl(h.slice(1), '') :
      h.charAt(0) === '\u0002' ? '<div class="fx-line aux first l' + h.charAt(1) + '"><span class="auxk">вспомогательный:</span> ' + h.slice(2) + '</div>' :
      h.charAt(0) === '\u0003' ? '<div class="fx-line aux l' + h.charAt(1) + '"><span class="eqs">=</span> ' + h.slice(2) + '</div>' :
      h.charAt(0) === '\u0005' ? expl(h.slice(2), ' aux l' + h.charAt(1)) :
      '<div class="fx-line' + (i === lines.length - 1 ? ' ans' : '') + '">' + (i === 0 ? lhs : '<span class="eqs">=</span> ') + h + '</div>').join('') + '</div>';
  }
  function closeSteps() {
    waiting = false;
    if (mode === 'teo' && thBack.length) { const p = thBack.pop(); openSteps('th:' + p[0]); if (bare()) scrollTo(0, p[1]); else steps.scrollTop = p[1]; return; }
    show(resultView);
    if (bare()) scrollTo(0, listScroll); else list.scrollTop = listScroll;
  }
  $('sBack').addEventListener('click', () => { buzz(8); closeSteps(); });

  function back() { if (mode === 'teo') { show(menuView); return; } show(inputView); showExpr(); }
  $('backBtn').addEventListener('click', () => { buzz(8); back(); });

  /* ---------- старт ---------- */
  renderKeys();
  const P = new URLSearchParams(location.search), q = P.get('f');
  const conv = s => s.replace(/phi/g, 'φ').replace(/\^\(([^()]*)\)/g, '{$1}').replace(/\^(-?[0-9.]+|[xnφ](?![a-z]))/g, '{$1}').replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−').replace(/pi/g, 'π');
  const pm = { i: 'int', int: 'int', t: 'tay', tay: 'tay', d: 'der', der: 'der', l: 'lim', lim: 'lim', imp: 'imp', par: 'par', a: 'apx', apx: 'apx', inv: 'inv', s: 'inv', o: 'ser', ser: 'ser', seq: 'seq', ryd: 'ryd', pol: 'pol', esk: 'esk', e: 'esk' }[P.get('m')];
  if (P.get('m') === 'teo') { goTeo(); if (q && TEOR.list.some(z => z.id === q)) openSteps('th:' + q); }
  else if (q) {
    fields.f = conv(q);
    ['x0', 'n', 'x', 'a', 'd', 'g', 'p', 'px', 'py', 'pt', 'dl', 'e', 's', 'tl', 'pa', 'pb'].forEach(k => { if (P.get(k) !== null) fields[k] = conv(P.get(k)).replace(/^inf$/, '∞').replace(/^−inf$/, '−∞'); });
    expr = fields.f; openMode(pm || 'der'); go();
  } else if (pm) { expr = fields.f; openMode(pm); }
  else { show(menuView); showExpr(); }
  try { if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js'); } catch (e) {}
})();
