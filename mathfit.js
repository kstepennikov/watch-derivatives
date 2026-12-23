/* Вёрстка формул под узкий экран часов.
   1) неделимые куски (∫…dx, дробь, корень, функция) не рвутся между строками;
   2) корень и высокие скобки рисуются линиями по высоте содержимого;
   3) что не влезает — чуть уменьшается, и только потом переносится по знакам + −. */
window.MathFit = (function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  function svg(cls, d) {
    const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('class', cls); s.setAttribute('viewBox', '0 0 10 20'); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', d); p.setAttribute('vector-effect', 'non-scaling-stroke'); s.appendChild(p); return s;
  }
  const span = (cls, kids) => { const s = document.createElement('span'); s.className = cls; (kids || []).forEach(k => s.appendChild(k)); return s; };
  const isEl = (n, c) => n.nodeType === 1 && n.classList.contains(c);
  const tall = n => n.nodeType === 1 && (n.classList.contains('frac') || !!n.querySelector('.frac'));

  /* ---- корни ---- */
  function roots(root) {
    root.querySelectorAll('.rad > .rs').forEach(rs => {
      if (rs.querySelector('svg')) return;
      const t = rs.textContent, ix = t === '√' ? '' : t === '∛' ? '3' : t === '∜' ? '4' : t.replace('√', '');
      rs.textContent = ''; rs.parentNode.classList.add('rv');
      if (ix) { const i = span('rx'); i.textContent = ix; rs.appendChild(i); rs.parentNode.classList.add(ix.length > 1 ? 'ix2' : 'ix1'); }
      rs.appendChild(svg('rsv', 'M0 12.2 L2.4 10.8 L5.6 19.4 L10 0'));
    });
  }

  /* ---- высокие скобки и модули ---- */
  function brackets(box) {
    [...box.children].forEach(c => { if (!isEl(c, 'pg') && c.namespaceURI !== NS) brackets(c); });
    // пары <span class="pr">( … )
    for (let guard = 0; guard < 40; guard++) {
      const k = [...box.childNodes]; let open = -1, done = false;
      for (let i = 0; i < k.length; i++) {
        if (!isEl(k[i], 'pr')) continue;
        if (k[i].textContent === '(') open = i;
        else if (open >= 0) {
          const mid = k.slice(open + 1, i);
          if (mid.some(tall)) wrap(box, k[open], k[i], mid, 'pg'); else { k[open].classList.add('ok'); k[i].classList.add('ok'); k[open].classList.remove('pr'); k[i].classList.remove('pr'); k[open].classList.add('prr'); k[i].classList.add('prr'); }
          done = true; break;
        }
      }
      if (!done) break;
    }
    // модуль: «|» текстом в начале и в конце
    const k = [...box.childNodes], a = k.findIndex(n => n.nodeType === 3 && n.data.endsWith('|')), b = k.findIndex((n, i) => i > a && n.nodeType === 3 && n.data.startsWith('|'));
    if (a >= 0 && b > a && k.slice(a + 1, b).some(tall)) {
      const g = span('pg ab', k.slice(a + 1, b)); k[a].data = k[a].data.slice(0, -1); k[b].data = k[b].data.slice(1); box.insertBefore(g, k[b]); after(g);
    }
  }
  function wrap(box, o, c, mid, cls) {
    const g = span(cls); box.insertBefore(g, o); mid.forEach(m => g.appendChild(m)); o.remove(); c.remove();
    g.appendChild(svg('pl', 'M9 0 C1 6 1 14 9 20')); g.appendChild(svg('pp', 'M1 0 C9 6 9 14 1 20')); after(g);
  }
  function after(g) { const n = g.nextSibling; if (n && n.nodeType === 1 && n.tagName === 'SUP') n.classList.add('hi'); }

  /* ---- знак интеграла по росту дроби ---- */
  function integrals(root) {
    const w = document.createTreeWalker(root, 4), ts = []; while (w.nextNode()) if (/∫$/.test(w.currentNode.data)) ts.push(w.currentNode);
    ts.forEach(t => {
      let n = t.nextSibling, hi = false; for (let k = 0; n && k < 8; k++, n = n.nextSibling) { if (isEl(n, 'dx')) break; if (tall(n)) { hi = true; break; } if (isEl(n, 'op')) break; }
      if (!hi) return;
      const s = span('intg'); s.textContent = '∫'; t.data = t.data.slice(0, -1); t.parentNode.insertBefore(s, t.nextSibling);
    });
  }

  /* ---- разбиение строки на неделимые куски ---- */
  const CYR = /[а-яё]/i;
  function flat(line) {                                // плоский список: слова, пробелы, элементы, места переноса
    const out = [];
    (function go(node, deep) {
      [...node.childNodes].forEach(n => {
        if (n.nodeType === 3) {
          n.data.split(/(\s+)/).forEach(w => { if (!w) return; out.push(/^\s+$/.test(w) ? { sp: true } : { w, n: document.createTextNode(w) }); });
        } else if (n.nodeType !== 1) return;
        else if (n.tagName === 'BR') out.push({ br: true, n });
        else if (n.tagName === 'WBR') out.push({ wbr: true });
        else if (isEl(n, 'how') || isEl(n, 'hint') || isEl(n, 'auxk') || isEl(n, 'eqs') || isEl(n, 'cases')) out.push({ own: true, n });
        else if (isEl(n, 'dx')) { n.firstChild.data = n.firstChild.data.replace(/^\s/, ''); out.push({ sp: true, dx: true }, { n, dx: true, w: '' }); }
        else if (isEl(n, 't') && n.firstElementChild && isEl(n.firstElementChild, 'op') && n.firstChild === n.firstElementChild) {
          const op = n.firstElementChild; op.remove(); out.push({ op: true, n: op, w: op.textContent }, { n, w: '' });
        } else if (isEl(n, 'op')) out.push({ op: true, n, w: n.textContent });
        else out.push({ n, w: '', pr: isEl(n, 'pr') ? n.textContent : '' });
      });
    })(line);
    return out;
  }
  const REL = /^(=|⇒|≈|∈|→|≠|⟹|∪)$/;
  const Z = '\u200b';
  /* Уровни: группа (между словами и запятыми) → часть (по «=») → слагаемое (по + −).
     Пока уровень помещается в строку, внутри него переносов нет. */
  function build(line, toks) {
    line.textContent = '';
    let grp = null, rel = null, term = null, prev = null, space = false, integ = 0, par = 0, relN = 0, lhs = 0;
    const groups = [];
    const newTerm = () => { term = span('nb'); rel.appendChild(term); };
    const newRel = () => { rel = span('nb'); grp.appendChild(rel); newTerm(); };
    const newGrp = () => { grp = span('nb'); line.appendChild(grp); groups.push(grp); relN = 0; lhs = 0; integ = 0; par = 0; newRel(); };
    toks.forEach(t => {
      if (t.sp) { space = true; return; }
      if (t.wbr) return;
      if (t.br) { line.appendChild(t.n); grp = null; prev = null; space = false; return; }
      if (t.own) {
        if (space && prev) line.appendChild(document.createTextNode(' '));
        if (isEl(t.n, 'eqs')) { newGrp(); term.appendChild(t.n); term.appendChild(document.createTextNode('\u00a0')); relN = 1; prev = t; space = false; return; }
        line.appendChild(t.n); grp = null; prev = t; space = isEl(t.n, 'how') || isEl(t.n, 'auxk'); return;
      }
      const w = t.w || '', word = CYR.test(w);
      const hard = !grp || (space && prev && !isEl(prev.n || line, 'eqs') && (word || CYR.test(prev.w || '') || /[,:;]$/.test(prev.w || '')) && !(par > 0 && /;$/.test(prev.w || '')));
      if (hard) { if (line.lastChild && (grp || space)) line.appendChild(document.createTextNode(space ? ' ' : Z)); newGrp(); }
      else if (prev && isEl(prev.n, 'eqs')) { /* сразу после «=» в начале строки */ }
      else if (space && par > 0 && prev && /;$/.test(prev.w || '')) { rel.appendChild(document.createTextNode(' ')); newTerm(); }
      else if (!integ && par <= 0 && REL.test(w) && (relN > 0 || lhs > 6 || rel.children.length > 1)) { grp.appendChild(document.createTextNode(space ? ' ' : Z)); newRel(); }
      else if (!integ && par <= 0 && (t.op || space && prev && /^[−+±]$/.test(w))) { rel.appendChild(document.createTextNode(space ? ' ' : Z)); newTerm(); }
      else if (space) term.appendChild(document.createTextNode('\u00a0'));
      if (REL.test(w)) relN++;
      if (!relN) lhs += t.n.querySelector && t.n.nodeType === 1 && t.n.querySelector('.frac') || t.n.nodeType === 1 && isEl(t.n, 'frac') ? 7 : (t.n.textContent || '').length;
      term.appendChild(t.n);
      if (w.includes('∫')) integ++;
      if (t.dx && t.n) integ = Math.max(0, integ - 1);
      if (integ && /d$/.test(w)) t.d = true;
      if (integ && prev && prev.d && t.n.tagName === 'I') integ--;      // «d» и буква отдельно (в таблице формул)
      if (integ && isEl(t.n, 'frac') && /^d/.test(t.n.textContent)) integ--;   // ∫ du/(…)
      par += (w.match(/\(/g) || []).length - (w.match(/\)/g) || []).length + (t.pr === '(' ? 1 : t.pr === ')' ? -1 : 0);
      if (par < 0) par = 0;
      prev = t; space = false;
    });
    return groups;
  }

  /* ---- подгонка ширины ---- */
  function pieces(box) {                             // всё, что между местами переноса, — неделимо
    [...box.children].forEach(c => { if (isEl(c, 't') && c.querySelector(':scope wbr.lw')) { c.style.whiteSpace = 'normal'; pieces(c); } });
    if (![...box.childNodes].some(n => isEl(n, 'lw'))) return;
    let g = null;
    [...box.childNodes].forEach(n => {
      if (isEl(n, 'lw')) { g = null; return; }
      if (isEl(n, 't') && n.querySelector('wbr.lw')) { g = null; return; }
      if (!g) { g = span('nb'); box.insertBefore(g, n); }
      g.appendChild(n);
    });
  }
  const lw = () => { const w = document.createElement('wbr'); w.className = 'lw'; return w; };
  function loosen(ch, dots) {                               // разрешаем перенос по + − внутри слишком длинного куска
    let hit = false;
    (function go(box) {
      [...box.childNodes].forEach(n => {
        if ((isEl(n, 'op') || dots && isEl(n, 'dot')) && n.previousSibling) { box.insertBefore(lw(), n); hit = true; }
        else if (isEl(n, 't') && n.firstChild && !isEl(n.firstChild, 'op')) go(n);
        else if (isEl(n, 'pg')) { const p = n.parentNode, o = span('prr'), c = span('prr'); o.textContent = '('; c.textContent = ')'; if (isEl(n, 'ab')) { o.textContent = c.textContent = '|'; }
          p.insertBefore(o, n); [...n.childNodes].forEach(q => { if (q.namespaceURI === NS) return; p.insertBefore(q, n); if (isEl(q, 'op') && q.previousSibling !== o) { p.insertBefore(lw(), q); hit = true; } }); p.insertBefore(c, n); n.remove(); }
      });
    })(ch);
    if (hit) { pieces(ch); ch.classList.add('loose'); }
    return hit;
  }
  function width(line) { const s = getComputedStyle(line); return line.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); }
  function line(el) {
    if (el.dataset.mf || el.classList.contains('rule') && !el.querySelector('.frac,.rad')) return;
    if (!el.clientWidth) return;
    el.dataset.mf = '1';
    if (el.querySelector('svg.gr,.sl,table')) return;
    roots(el);
    const chunks = build(el, flat(el));
    brackets(el);
    integrals(el);
    const W = width(el); if (!(W > 20)) return;
    const TH = Math.min(.85, Math.max(.64, 8.2 / (parseFloat(getComputedStyle(el).fontSize) || 15)));   // мельче ~8 px не сжимаем — переносим
    const k = scaleOf(el), wd = n => n.getBoundingClientRect().width / k;
    const fitIn = (n, lvl) => {
      const w = wd(n); if (w <= W + .5) return;
      const subs = lvl < 2 ? [...n.children].filter(c => isEl(c, 'nb')) : [];
      if (subs.length > 1) { if (W / w >= .9) { n.style.fontSize = Math.floor(W / w * 98) / 100 + 'em'; return; } n.style.whiteSpace = 'normal'; if (n.previousSibling) n.style.display = 'inline-block'; subs.forEach(c => fitIn(c, lvl + 1));
        const fs = subs.map(c => parseFloat((c.children.length === 1 && isEl(c.firstChild, 'nb') ? c.firstChild : c).style.fontSize) || 1), mn = Math.min(...fs);
        if (mn < 1 && mn >= .75) subs.forEach((c, i) => { if (fs[i] === 1 && !c.querySelector('[style*="font-size"]')) c.style.fontSize = mn + 'em'; });
        return; }
      if (subs.length === 1) { fitIn(subs[0], lvl + 1); return; }
      const r = W / w;
      if (r >= TH) { n.style.fontSize = Math.floor(r * 98) / 100 + 'em'; return; }
      const parts = () => { const l = [...n.querySelectorAll('.nb')].filter(q => !q.querySelector('.nb') && !q.closest('.frac .nb')); return l.length ? l : [n]; };
      loosen(n); if (parts().some(q => W / wd(q) < .5)) parts().forEach(q => { if (W / wd(q) < .5) loosen(q, true); });
      parts().forEach(q => {
        if (W / wd(q) >= TH) return;
        const fr = [...q.querySelectorAll('.frac')].filter(z => !z.parentNode.closest('.frac') && wd(z) > W * .8);
        fr.forEach(z => { let h = false; [...z.children].forEach(c => { if (wd(c) > W * .8 && loosen(c, wd(c) > W * 1.7)) h = true; }); if (h) { z.classList.add('wrapf'); z.style.maxWidth = Math.floor(W * .92) + 'px'; } });
      });
      const m = Math.max(0, ...parts().map(wd));
      if (m > W) n.style.fontSize = Math.max(.5, Math.floor(W / m * 98) / 100) + 'em'; else if (r > .5) n.style.fontSize = '.88em';
      const wf = [...n.querySelectorAll('.wrapf')];
      for (let g = 0; wf.length && g < 3; g++) {       // широкая дробь: числитель в несколько строк, затем шрифт
        const inn = Math.max(...wf.map(z => Math.max(...[...z.querySelectorAll(':scope > .fn .nb, :scope > .fd .nb, :scope > .fd')].map(wd)))), lim = W * .88, cur = parseFloat(n.style.fontSize) || 1;
        const out = Math.max(...parts().map(wd)), q = Math.min(lim / inn, W / out);
        if (q >= 1 || cur <= .5) break;
        n.style.fontSize = Math.max(.5, Math.floor(cur * q * 97) / 100) + 'em';
      }
    };
    chunks.forEach(c => fitIn(c, 0));
  }
  // корпус часов на компьютере нарисован с transform: scale — возвращаемся к своим пикселям
  function scaleOf(el) { const w = el.offsetWidth; return w ? el.getBoundingClientRect().width / w || 1 : 1; }
  function run(root) { root.querySelectorAll('.fx-line, .card .val').forEach(e => { try { line(e); } catch (x) { if (window.console) console.error(x); } }); }
  return { run };
})();
