/* Plano de lançamento · motion sem bibliotecas.
   Um único laço de rAF: lê o scroll, aproxima os valores e dorme quando tudo convergiu.
   As posições são medidas só no carregamento e no resize. O scroll é sempre o nativo. */
(function () {
  'use strict';

  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var root = document.documentElement;
  var motion = root.classList.contains('mo');
  var MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  /* Datas do plano. Dia 0 = 20 de dezembro de 2026; LAST = previsão do app na loja. */
  var LAST = 23;
  var dateOf = function (n) { return new Date(2026, 11, 20 + n); };

  /* ---------- 14 dias de teste ---------- */
  var days = $('#days');
  for (var i = 1; i <= 14; i++) {
    var dt = dateOf(i), li = document.createElement('li');
    li.style.setProperty('--i', i - 1);
    li.innerHTML = '<b>' + dt.getDate() + '</b>' + MONTHS[dt.getMonth()];
    days.appendChild(li);
  }

  /* ---------- Shader da marca ---------- */
  if (window.VSGradient) {
    var band = $('canvas[data-g="faixa"]');
    window.VSGradient.create(band, 'cortina', { scale: .5, duration: 16, params: {
      angle: 180, density: 26, trail: 1.6, elong: 4, jag: .9, darkLines: .5, noiseAmt: .5, vigAmt: 0, depthAmt: 0,
      blobCount: 0, horizOn: false, gradAmt: .8, gradPos: 0, gradWidth: 8,
      stops: [[0, '#8f1a1e'], [.3, '#aa1f23'], [.62, '#e42226'], [1, '#ee2324']]
    } });
    var curtain = $('canvas[data-g="cortina"]');
    var cg = window.VSGradient.create(curtain, 'cortina', { scale: .45, duration: 18 });
    if (cg && cg.ok) {
      var fit = function () {
        var r = curtain.getBoundingClientRect(); if (!r.height) return;
        var h = -(r.height / 2 - Math.min(260, r.height * .3, r.width * .6)) / Math.min(r.width, r.height);
        cg.set({ horizPos: h, gradPos: h - .12 });
      };
      fit(); window.addEventListener('resize', fit);
    }
  }

  /* ---------- Copiar link ---------- */
  var toast = $('#toast'), toastT;
  $('#copy').addEventListener('click', function () {
    var say = function (m) { toast.textContent = m; toast.classList.add('is-on'); clearTimeout(toastT); toastT = setTimeout(function () { toast.classList.remove('is-on'); }, 2400); };
    var url = location.href.split('#')[0];
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject())
      .then(function () { say('Link copiado'); }, function () { say('Copie o endereço na barra do navegador'); });
  });

  /* ---------- iPhone: só a loja x com a web ---------- */
  var ipV = $('#ipV'), ipSw = $('#ipSw'), ipT;
  var setVia = function (v) { ipV.dataset.via = v; $$('button', ipSw).forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === v)); }); };
  ipSw.hidden = false;
  ipSw.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { clearTimeout(ipT); ipT = -1; setVia(b.dataset.v); } });

  /* ---------- Mapa das duas frentes ---------- */
  var map = $('#frMap'), mapFill, mapHead, marks = [], mapX;
  var MARKS = [
    { d: 10, k: 'a', t: '30 dez' },
    { d: 15, k: 'b', t: '4 jan' }, { d: LAST, k: 'j', t: 'previsão' }
  ];
  function buildMap() {
    var W = map.clientWidth, H = map.clientHeight, small = W < 700;
    var usable = W - (small ? 46 : 100);
    mapX = function (d) { return d / LAST * usable; };
    var mid = H / 2, ya = H * .24, yb = H * .76;
    var s0 = 0, s1 = mapX(small ? 2 : 1.8), e0 = mapX(LAST - (small ? 2.6 : 2.2)), e1 = mapX(LAST);
    var line = function (y) {
      var m1 = (s0 + s1) / 2, m2 = (e0 + e1) / 2;
      return 'M' + s0 + ' ' + mid + 'C' + m1 + ' ' + mid + ' ' + m1 + ' ' + y + ' ' + s1 + ' ' + y + 'H' + e0 + 'C' + m2 + ' ' + y + ' ' + m2 + ' ' + mid + ' ' + e1 + ' ' + mid + 'H' + W;
    };
    var paths = '<path class="pb" d="' + line(yb) + '"/><path class="pa" d="' + line(ya) + '"/>';
    var html = '<svg class="base" aria-hidden="true">' + paths + '</svg><svg class="fill" aria-hidden="true">' + paths + '</svg>';
    MARKS.forEach(function (m) {
      var y = m.k === 'a' ? ya : m.k === 'b' ? yb : mid, x = mapX(m.d);
      var ly = m.k === 'b' ? y + (small ? 17 : 24) : y - (small ? 29 : 37);
      html += '<i class="dot ' + m.k + '" style="left:' + x + 'px;top:' + y + 'px"></i>';
      html += '<span class="lb ' + m.k + '" style="left:' + x + 'px;top:' + (m.k === 'j' ? y - (small ? 31 : 40) : ly) + 'px">' + m.t + '</span>';
    });
    map.innerHTML = html + '<i class="head"></i>';
    // a camada de base não usa as cores de cada frente
    $$('.base path', map).forEach(function (p) { p.removeAttribute('class'); });
    mapFill = $('.fill', map); mapHead = $('.head', map);
    marks = $$('.dot', map).map(function (el, n) { return { d: MARKS[n].d, el: el, lb: el.nextElementSibling }; });
  }

  if (!motion) { // versão estática: mapa completo, sem cabeça de leitura
    var still = function () { buildMap(); mapHead.remove(); marks.forEach(function (m) { m.el.classList.add('hit'); m.lb.classList.add('hit'); }); };
    still(); window.addEventListener('resize', still);
    return;
  }

  /* ---------- Títulos por palavra ---------- */
  $$('.t').forEach(function (h) {
    var n = 0, label = h.textContent.replace(/\s+/g, ' ').trim();
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (c) {
        if (c.nodeType === 1) return walk(c);
        var f = document.createDocumentFragment();
        c.textContent.split(/(\s+)/).forEach(function (p) {
          if (!p) return;
          if (/^\s+$/.test(p)) return f.appendChild(document.createTextNode(' '));
          var w = document.createElement('span'), s = document.createElement('span');
          w.className = 'w'; w.setAttribute('aria-hidden', 'true'); s.textContent = p; s.style.setProperty('--i', n++);
          w.appendChild(s); f.appendChild(w);
        });
        node.replaceChild(f, c);
      });
    })(h);
    h.setAttribute('aria-label', label);
  });
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -14% 0px' });
  $$('.t, .rv, #days').forEach(function (el) { io.observe(el); });

  // mostra primeiro o limite da loja e, em seguida, o acesso pela web (uma vez)
  setVia('loja');
  new IntersectionObserver(function (es, ob) {
    if (!es[0].isIntersecting) return;
    ob.disconnect(); if (!ipT) ipT = setTimeout(function () { setVia('web'); }, 1700);
  }, { threshold: .55 }).observe(ipV);

  /* ---------- Letras da abertura ---------- */
  var hero = $('#heroT'), chars = [];
  hero.setAttribute('aria-label', hero.textContent.replace(/\s+/g, ' ').trim());
  $$('.ln', hero).forEach(function (ln) {
    ln.setAttribute('aria-hidden', 'true');
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (c) {
        if (c.nodeType === 1) return walk(c);
        var f = document.createDocumentFragment();
        c.textContent.split('').forEach(function (g) {
          var s = document.createElement('span'); s.className = 'ch'; s.textContent = g; f.appendChild(s);
          chars.push({ el: s, w: 160, out: 0, x: 0, y: 0 });
        });
        node.replaceChild(f, c);
      });
    })(ln);
  });

  /* ---------- Medidas ---------- */
  var fr = $('#frentes'), same = $('#guia'), dev = $('#dev'), steps = $('#steps'), tk = $('#tk');
  var stepEls = $$('li', steps), tkEls = $$('li', tk), lanes = $$('.lane', fr).map(function (l) {
    return $$('li', l).map(function (el) { return { d: +el.dataset.d, el: el }; });
  });
  steps.classList.add('live');
  var vh = 0, docH = 1, frTop = 0, frLen = 1, saTop = 0, saLen = 1, stepY = [], parts = [], stops = [], on = false;
  var topOf = function (el) { return el.getBoundingClientRect().top + scrollY; };

  function measure() {
    vh = innerHeight;
    // telas muito baixas (celular deitado) recebem as cenas em versão estática
    on = vh >= (innerWidth <= 860 ? 620 : 600);
    fr.classList.toggle('on', on); same.classList.toggle('on', on);
    buildMap();
    if (!on) { mapHead.style.display = 'none'; marks.forEach(function (m) { m.el.classList.add('hit'); m.lb.classList.add('hit'); }); dev.style.cssText = ''; }
    frTop = topOf(fr); frLen = Math.max(1, fr.offsetHeight - vh);
    saTop = topOf(same); saLen = Math.max(1, same.offsetHeight - vh);
    stepY = stepEls.map(function (el) { return topOf(el) + el.offsetHeight * .35; });
    docH = Math.max(1, root.scrollHeight - vh);
    var list = $$('[data-part]');
    parts = list.map(topOf);
    chars.forEach(function (c) { var r = c.el.getBoundingClientRect(); c.x = r.left + r.width / 2; c.y = r.top + r.height / 2 + scrollY; });
    // paradas para apresentar com as setas
    stops = [];
    list.forEach(function (el, n) {
      var y = parts[n];
      if (el === fr && on) [0, 10.5, 15.4, LAST].forEach(function (d) { stops.push(frTop + (.03 + d / LAST * .9) * frLen); });
      else if (el === same && on) stops.push(saTop + .06 * saLen, saTop + .95 * saLen);
      else {
        stops.push(n ? y - (el.classList.contains('end') ? 0 : 40) : 0);
        if (el.id === 'venda') stepY.forEach(function (sy) { stops.push(sy - vh * .55); });
        // trecho mais alto que a tela: uma parada extra mostra o fim dele
        else if (n && el.offsetHeight > vh * 1.06) stops.push(y + el.offsetHeight - vh);
      }
    });
    stops = stops.map(function (y) { return Math.round(clamp(y, 0, docH)); })
      .sort(function (a, b) { return a - b; }).filter(function (y, n, a) { return !n || y - a[n - 1] > 24; });
    wake();
  }

  /* ---------- Laço único ---------- */
  var raf = 0, last = 0, dayNow = 0, mNow = 0, sNow = 0, frState = -1, first = true;
  var mouse = { x: 0, y: 0, on: 0, t: 0 }, t0 = performance.now();
  var read = $('#read'), head = $('#top'), elD = $('#frD'), elM = $('#frM'), deckN = $('#deckN');
  var prev = $('#prev'), next = $('#next'), links = $$('.links a'), curPart = -1, curStop = -1;

  function frame(now) {
    var dtm = Math.min(50, now - last || 16); last = now;
    var y = scrollY, busy = false, k = 1 - Math.pow(.001, dtm / 620);
    var ease = function (a, b, eps) { var v = first ? b : a + (b - a) * k; if (Math.abs(b - v) < eps) return b; busy = true; return v; };

    read.style.transform = 'scaleX(' + clamp(y / docH, 0, 1).toFixed(4) + ')';
    head.classList.toggle('is-on', y > 8);

    var pi = 0; parts.forEach(function (p, n) { if (y + vh * .45 >= p) pi = n; });
    if (pi !== curPart) {
      curPart = pi; deckN.textContent = (pi + 1) + ' / ' + parts.length;
      var id = $$('[data-part]')[pi].id;
      links.forEach(function (a) { a.getAttribute('href') === '#' + id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); });
    }
    if (target == null) { var si = stopAt(y); if (si !== curStop) { curStop = si; ends(); } }

    // duas frentes
    if (on && y > frTop - vh && y < frTop + frLen + vh) {
      dayNow = ease(dayNow, clamp(((y - frTop) / frLen - .03) / .9, 0, 1) * LAST, .02);
      var x = mapX(dayNow) + (dayNow >= LAST - .1 ? map.clientWidth : 0);
      mapFill.style.clipPath = 'inset(-20px calc(100% - ' + x.toFixed(1) + 'px) -20px 0)';
      mapHead.style.transform = 'translateX(' + mapX(dayNow).toFixed(1) + 'px)';
      marks.forEach(function (m) { var h = dayNow >= m.d - .05; m.el.classList.toggle('hit', h); m.lb.classList.toggle('hit', h); });
      var d = Math.round(dayNow);
      if (d !== frState) { frState = d; var dd = dateOf(d); elD.textContent = d >= LAST ? 'jan' : dd.getDate(); elM.textContent = d >= LAST ? 'previsão' : MONTHS[dd.getMonth()]; }
      lanes.forEach(function (ls) {
        var a = 0; ls.forEach(function (it, n) { if (dayNow >= it.d - .05) a = n; });
        ls.forEach(function (it, n) { it.el.classList.toggle('now', n === a); it.el.classList.toggle('was', n < a); });
      });
    }

    // navegador vira app
    if (on && y > saTop - vh && y < saTop + saLen + vh) {
      var p = clamp((y - saTop) / saLen, 0, 1);
      mNow = ease(mNow, clamp((p - .42) / .34, 0, 1), .002);
      sNow = ease(sNow, p, .002);
      dev.style.setProperty('--m', mNow.toFixed(3)); dev.style.setProperty('--s', sNow.toFixed(3));
      same.style.setProperty('--p1', clamp(sNow / .42, 0, 1).toFixed(3));
      same.style.setProperty('--p2', mNow.toFixed(3));
    }

    // cinco passos e a ficha do anunciante
    var done = 0; stepY.forEach(function (sy, n) { var h = y + vh * .62 >= sy; stepEls[n].classList.toggle('hit', h); tkEls[n].classList.toggle('hit', h); if (h) done++; });
    tk.classList.toggle('full', done === stepEls.length);

    // peso das letras: onda na entrada, depois afina perto do cursor
    if (y < vh) {
      mouse.on = ease(mouse.on, mouse.t, .01);
      chars.forEach(function (c, n) {
        var goal = now - t0 < 220 + n * 34 ? 160 : 860;
        if (goal === 160) busy = true;
        if (mouse.on) { var q = clamp(1 - Math.hypot(c.x - mouse.x, c.y - mouse.y) / 230, 0, 1); goal -= 640 * q * q * mouse.on; }
        c.w += (goal - c.w) * (1 - Math.pow(.001, dtm / 560));
        if (Math.abs(goal - c.w) < 4) c.w = goal; else busy = true;
        var r = Math.round(c.w / 10) * 10;
        if (r !== c.out) { c.out = r; c.el.style.setProperty('--w', r); }
      });
    }

    first = false;
    raf = busy && !document.hidden ? requestAnimationFrame(frame) : 0;
  }
  function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  /* ---------- Setas e botões ---------- */
  var target = null, settle;
  var stopAt = function (y) { var n = 0; stops.forEach(function (s, i) { if (y >= s - 12) n = i; }); return n; };
  var ends = function () { prev.disabled = curStop <= 0; next.disabled = curStop >= stops.length - 1; };
  function go(dir) {
    var from = target == null ? stopAt(scrollY) : target;
    // voltando do meio de um trecho, primeiro retorna ao início dele
    var n = dir < 0 && target == null && scrollY - stops[from] > 40 ? from : clamp(from + dir, 0, stops.length - 1);
    target = curStop = n; ends();
    scrollTo({ top: stops[n], behavior: 'smooth' });
    arm();
  }
  function arm() { clearTimeout(settle); settle = setTimeout(function () { target = null; wake(); }, 160); }
  $('#deck').hidden = false;
  prev.addEventListener('click', function () { go(-1); });
  next.addEventListener('click', function () { go(1); });
  addEventListener('keydown', function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
  });

  addEventListener('scroll', function () { if (target != null) arm(); wake(); }, { passive: true });
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    var sec = $('#inicio');
    sec.addEventListener('pointermove', function (e) { mouse.x = e.clientX; mouse.y = e.clientY + scrollY; mouse.t = 1; wake(); });
    sec.addEventListener('pointerleave', function () { mouse.t = 0; wake(); });
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) wake(); });

  // no celular, a barra do navegador muda só a altura: não remede por isso
  var lw = innerWidth, lh = innerHeight, rt;
  addEventListener('resize', function () {
    if (innerWidth === lw && Math.abs(innerHeight - lh) < 130 && matchMedia('(pointer: coarse)').matches) return;
    lw = innerWidth; lh = innerHeight; clearTimeout(rt); rt = setTimeout(measure, 120);
  });
  measure();
  if (document.fonts) document.fonts.ready.then(measure);
  addEventListener('load', function () {
    measure();
    if (location.hash.length > 1) { var h = document.getElementById(location.hash.slice(1)); if (h) h.scrollIntoView(); }
  });
})();
