(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const device = $('device'), inputView = $('inputView'), resultView = $('resultView');
  const exprText = $('exprText'), display = $('display'), keypad = $('keypad');
  const list = $('list'), fx = $('fx');

  /* ---------- масштаб «часов» под экран ---------- */
  function fit() {
    const vw = innerWidth, vh = innerHeight;
    // часы и телефоны — на весь экран; корпус часов рисуется только на больших экранах
    const sw = Math.min(screen.width || vw, screen.height || vh);
    const watch = vw < 420 || sw < 420;
    document.body.classList.toggle('bare', watch);
    if (watch) { device.style.removeProperty('--s'); return; }
    const w = 184 + 24, h = 224 + 24;
    device.style.setProperty('--s', Math.min(vw / w, vh / h, 3.2).toFixed(3));
  }
  addEventListener('resize', fit); fit();

  /* ---------- «реакции»: вибро + анимации ---------- */
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

  /* ---------- клавиатура ---------- */
  const PAGES = {
    main: [
      ['(', ')', '^', '⌫'],
      ['7', '8', '9', '÷'],
      ['4', '5', '6', '×'],
      ['1', '2', '3', '−'],
      ['0', '.', 'x', '+'],
      ['ƒ', 'C', '=']
    ],
    fn: [
      ['sin', 'cos', 'tg', 'ctg'],
      ['ln', 'eˣ', '√', 'π'],
      ['arcsin', 'arccos', 'arctg', 'arcctg'],
      ['sh', 'ch', 'th', 'e'],
      ['x', '(', ')', '⌫'],
      ['123', 'C', '=']
    ]
  };
  const INSERT = { 'sin': 'sin(', 'cos': 'cos(', 'tg': 'tg(', 'ctg': 'ctg(', 'ln': 'ln(', 'eˣ': 'e{', '√': '√(',
    'arcsin': 'arcsin(', 'arccos': 'arccos(', 'arctg': 'arctg(', 'arcctg': 'arcctg(', 'sh': 'sh(', 'ch': 'ch(', 'th': 'th(' };
  let page = 'main', expr = '', powKey = null, powMode = false;
  const POW_LABEL = '<span class="pw-ico">□<sup>□</sup></span>';
  // внутреннее представление: «{» — начало показателя, «}» — конец
  const depth = s => { let d = 0; for (const c of s) { if (c === '{') d++; else if (c === '}') d--; } return d; };
  const inPow = () => depth(expr) > 0;
  const esc = c => c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : c;
  function renderExpr(s, caret) {
    let out = '', d = 0;
    for (const c of s) {
      if (c === '{') { out += '<sup>'; d++; }
      else if (c === '}') { out += '</sup>'; d--; }
      else if (c === 'x') out += '<i>x</i>';
      else out += esc(c);
    }
    if (caret) { if (s.endsWith('{')) out += '<span class="slot"></span>'; out += '<span class="caret"></span>'; }
    while (d-- > 0) out += '</sup>';
    return out;
  }
  const toParse = s => s.replace(/\{/g, '^(').replace(/\}/g, ')');
  function updatePowKey() {
    const on = inPow();
    if (on !== powMode) renderKeys();
    display.classList.toggle('pw', on);
  }

  function renderKeys() {
    keypad.innerHTML = '';
    let keys = PAGES[page].flat();
    powMode = inPow();
    if (powMode) keys = keys.flatMap(k => k === '=' ? ['→', '='] : [k]);   // выход из показателя
    keys.forEach(k => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'key'; b.dataset.k = k;
      if ('÷×−+^'.includes(k) && k.length === 1) b.classList.add('op');
      if (page === 'fn' && k.length > 1 && !['123'].includes(k) && k !== 'eˣ') b.classList.add('fn');
      if (k === 'eˣ' || k === '√') b.classList.add('fn');
      if (k.length >= 5) b.classList.add('sm');
      if (k === 'ƒ' || k === '123' || k === '⌫') b.classList.add('sys');
      if (k === 'C') b.classList.add('danger');
      if (k === '=') b.classList.add('eq');
      if (k === '=' && powMode) b.classList.add('half');
      if (k === '→') b.classList.add('exit');
      if (k === '^') { b.classList.add('pow'); powKey = b; }
      b.innerHTML = k === '→' ? '<span class="pw-ico">□<sup>□</sup></span>↘' : k === '^' ? POW_LABEL : k === 'x' ? '<i>x</i>' : k === 'eˣ' ? '<i>e</i><sup style="font-size:.6em;vertical-align:.5em"><i>x</i></sup>' : k === 'ƒ' ? '<i>ƒ</i>' : k;
      keypad.appendChild(b);
    });
  }
  function showExpr() {
    exprText.classList.toggle('ph', !expr);
    if (expr) exprText.innerHTML = renderExpr(expr, true); else exprText.textContent = 'f(x)';
    exprText.scrollLeft = exprText.scrollWidth;
    updatePowKey();
  }
  function press(k) {
    if (k === 'ƒ') { page = 'fn'; renderKeys(); return; }
    if (k === '123') { page = 'main'; renderKeys(); return; }
    if (k === 'C') { expr = ''; showExpr(); return; }
    if (k === '⌫') {
      if (expr.endsWith('}')) expr = expr.slice(0, -1);              // вернуться в показатель
      else expr = expr.replace(/(arcsin|arccos|arctg|arcctg|sin|cos|tg|ctg|ln|sh|ch|th|√)\($|.$/, '');
      showExpr(); return;
    }
    if (k === '=') { go(); return; }
    if (k === '→') {                                                    // выйти из показателя
      if (expr.endsWith('{')) expr = expr.slice(0, -1); else expr += '}';
      showExpr(); return;
    }
    if (k === '^') {
      if (!expr || /[+−×÷({]$/.test(expr)) { buzz([20, 30, 20]); return; }  // нет основания
      expr += '{'; showExpr(); return;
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
    if (inputView.hidden) { if (e.key === 'Escape' || e.key === 'Backspace') back(); return; }
    if (e.key === 'Enter') { e.preventDefault(); go(); }
    else if (e.key === 'Backspace') press('⌫');
    else if (e.key === 'Escape') press('C');
    else if (e.key === 'ArrowRight' && inPow()) press('→');
    else if (e.key === '^') { e.preventDefault(); press('^'); }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      const m = { '*': '×', '/': '÷', '-': '−' }; expr += m[e.key] || e.key; showExpr();
    }
  });

  /* ---------- результаты ---------- */
  const COLORS = ['#ff9f0a', '#30d158', '#0a84ff', '#bf5af2', '#ff375f', '#64d2ff', '#ffd60a'];
  const PRIMES = ['′', '″', '‴', '⁗'];
  let ast = null, cur = null, order = 0, failed = false, derivs = [], listScroll = 0;
  const stepView = $('stepView'), steps = $('steps'), stitle = $('stitle');
  const MAX = 12;

  function label(n) { if (n === 0) return '<i>f</i>(<i>x</i>)'; return n <= 4 ? '<i>f</i>' + PRIMES[n - 1] + '(<i>x</i>)' : '<i>f</i><sup>(' + n + ')</sup>(<i>x</i>)'; }

  function addCard(delay) {
    const card = document.createElement('div'); card.className = 'card';
    card.style.setProperty('--d', (delay || 0) + 's'); card.style.setProperty('--c', COLORS[(order) % COLORS.length]);
    order++;
    let html, err = false;
    try {
      cur = CAS.derive(cur, 1);
      derivs[order] = cur;
      html = CAS.toHTML(cur);
    } catch (e) { err = true; failed = true; html = e.message === 'Слишком громоздко' ? 'Слишком громоздко для часов' : 'Не удалось вычислить'; }
    card.classList.toggle('error', err);
    card.dataset.k = order;
    card.innerHTML = '<div class="lbl">' + label(order) + ' =' + (err ? '' : '<span class="go">решение ›</span>') + '</div><div class="val"></div>';
    const val = card.querySelector('.val'); val.innerHTML = html;
    list.insertBefore(card, list.querySelector('.more'));
    if (!err) { const len = val.textContent.length; if (len > 70) val.classList.add('huge'); else if (len > 32) val.classList.add('big'); }
    return card;
  }
  function moreBtn() {
    let b = list.querySelector('.more');
    if (!b) { b = document.createElement('button'); b.className = 'more'; b.type = 'button'; list.appendChild(b); }
    b.disabled = failed || order >= MAX;
    b.innerHTML = failed ? 'Дальше нельзя' : order >= MAX ? 'Хватит :)' : '+ ещё <i>f</i>' + (order + 1 <= 4 ? PRIMES[order] : '<sup>(' + (order + 1) + ')</sup>');
    list.appendChild(b);
  }
  list.addEventListener('click', e => {
    const card = e.target.closest('.card');
    if (card && !card.classList.contains('error')) { buzz(8); openSteps(+card.dataset.k); return; }
    if (!e.target.closest('.more') || e.target.closest('.more').disabled) return;
    buzz(10); const c = addCard(0); moreBtn(); c.scrollIntoView({ block: 'nearest' });
  });

  function go() {
    let parsed;
    try { parsed = CAS.parse(toParse(expr)); CAS.derive(parsed, 1); }
    catch (e) {
      buzz([30, 40, 30]); display.classList.remove('err'); void display.offsetWidth; display.classList.add('err');
      exprText.textContent = e.message; exprText.classList.add('ph'); setTimeout(showExpr, 1400); return;
    }
    ast = parsed; cur = CAS.simplify(ast); order = 0; failed = false; derivs = [cur];
    list.innerHTML = ''; list.scrollTop = 0;
    const shown = expr.replace(/\{\}/g, ''), miss = (shown.match(/\(/g) || []).length - (shown.match(/\)/g) || []).length;
    fx.innerHTML = '<i>f</i>(<i>x</i>) = ' + renderExpr(shown + ')'.repeat(Math.max(0, miss)), false);
    inputView.hidden = true; resultView.hidden = false; scrollTo(0, 0);
    buzz([12, 30, 12]);
    for (let i = 0; i < 4 && !failed; i++) addCard(i * 0.09);
    moreBtn();
  }
  /* ---------- решение выбранной производной ---------- */
  function openSteps(k) {
    const prev = derivs[k - 1], res = derivs[k];
    if (!prev || !res) return;
    listScroll = document.body.classList.contains('bare') ? scrollY : list.scrollTop;
    stitle.innerHTML = label(k) + ' — решение';
    stitle.style.color = COLORS[(k - 1) % COLORS.length];
    let html = '<div class="step given"><div class="cap">' + (k === 1 ? 'Функция' : 'Берём предыдущую производную') + '</div><div class="fx-line">' +
      label(k - 1) + ' = ' + CAS.toHTML(prev) + '</div></div>';
    html += '<div class="step given"><div class="cap">Ищем</div><div class="fx-line">' + label(k) + ' = ' +
      (k === 1 ? '(<i>f</i>(<i>x</i>))′' : '(' + label(k - 1) + ')′') + '</div></div>';
    let st;
    try { st = CAS.explain(prev); } catch (e) { st = []; }
    let finalCap = 'Ответ';
    const last = st[st.length - 1];
    if (last && !last.h && !last.raw) { finalCap = last.cap + ' → ответ'; st.pop(); }
    let box = '';
    const flush = () => { if (box) { html += '<div class="step">' + box + '</div>'; box = ''; } };
    st.forEach(s => {
      if (s.cap && !s.sub) { flush(); box += '<div class="cap">' + s.cap + '</div>'; }
      if (s.sub) box += '<div class="cap sub">' + s.cap + '</div>';
      if (s.h) box += '<div class="fx-line' + (s.rule ? ' rule' : '') + '">' + s.h + '</div>';
    });
    flush();
    html += '<div class="step final"><div class="cap">' + finalCap + '</div><div class="fx-line">' + label(k) + ' = ' + CAS.toHTML(res) + '</div></div>';
    steps.innerHTML = html;
    [...steps.children].forEach((el, i) => el.style.setProperty('--d', (i * 0.05) + 's'));
    resultView.hidden = true; stepView.hidden = false; scrollTo(0, 0); steps.scrollTop = 0;
  }
  function closeSteps() {
    stepView.hidden = true; resultView.hidden = false;
    if (document.body.classList.contains('bare')) scrollTo(0, listScroll); else list.scrollTop = listScroll;
  }
  $('sBack').addEventListener('click', () => { buzz(8); closeSteps(); });

  function back() { resultView.hidden = true; inputView.hidden = false; scrollTo(0, 0); showExpr(); }
  $('backBtn').addEventListener('click', () => { buzz(8); back(); });

  /* ---------- старт ---------- */
  renderKeys(); showExpr();
  const q = new URLSearchParams(location.search).get('f');
  if (q) {
    expr = q.replace(/\^\(([^()]*)\)/g, '{$1}').replace(/\^(-?[0-9.]+|x)/g, '{$1}')
            .replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−');
    showExpr(); go();
  }
})();
