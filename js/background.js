/* background.js — пять независимых параллакс-слоёв.
   Формула каждого слоя: translate3d(scroll×speed + sin(t×freq+phase)×amp, ...)
   Плюс интерполяция --bg-accent по активной секции. */
(function (global) {
  'use strict';

  var reduce = false;
  var mobile = global.matchMedia('(max-width: 820px)').matches;

  /* ---------- конфиг слоёв (крутить здесь) ---------- */
  var LAYERS = {
    A: { speed: 0.02, freq: 0.31, amp: 12,  phase: 0.0 },  // WebGL-мембрана
    B: { speed: 0.06, freq: 0.22, amp: 26,  phase: 1.7 },  // блобы
    C: { speed: 0.12, freq: 0.41, amp: 10,  phase: 3.1 },  // сетка
    D: { speed: 0.18, freq: 0.55, amp: 6,   phase: 4.4 },  // частицы
    E: { speed: 0.04, freq: 0.17, amp: 34,  phase: 2.2 }   // стрейки
  };

  /* Оттенок фона по секциям: 0 — песок, 1 — янтарь, 2 — песок,
     3 — графит, 4 — тьма. Интерполируется в RAF. */
  var TINTS = [
    { t: 0, a: 0.055, r: 201, g: 162, b: 39 },  // hero — холодный песок
    { t: 1, a: 0.15,  r: 214, g: 168, b: 52 },  // services — янтарь
    { t: 2, a: 0.10,  r: 201, g: 162, b: 39 },  // works — песок
    { t: 3, a: 0.05,  r: 150, g: 148, b: 143 }, // principles — графит
    { t: 4, a: 0.035, r: 201, g: 162, b: 39 }   // finale — почти чёрный
  ];

  var nodes = {};
  var sections = [];
  var scrollY = 0;
  var vh = 0, docH = 0;
  var mx = 0.5, my = 0.5;
  var tintNow = { r: 201, g: 162, b: 39, a: 0.055 };
  var tintTarget = tintNow;
  var currentTint = -1;

  function cache() {
    vh = global.innerHeight;
    docH = document.documentElement.scrollHeight;
    sections = [];
    ['top', 'services', 'works', 'principles', 'contact'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) sections.push({ el: el, id: id });
    });
  }

  function init() {
    nodes.A = document.getElementById('webgl');
    nodes.B = document.querySelectorAll('.bg-blob');
    nodes.C = document.querySelector('.bg-grid');
    nodes.D = document.getElementById('particles');
    nodes.E = document.querySelectorAll('.bg-streak');
    nodes.tint = document.documentElement;

    global.addEventListener('mousemove', function (e) {
      mx = e.clientX / global.innerWidth;
      my = 1 - e.clientY / global.innerHeight;
    }, { passive: true });

    cache();
    global.addEventListener('resize', cache, { passive: true });
  }

  function updateTint() {
    if (!sections.length) return;
    var mid = scrollY + vh * 0.5;
    var idx = 0;
    for (var i = 0; i < sections.length; i++) {
      var s = sections[i];
      var top = s.el.offsetTop;
      if (mid >= top) idx = i;
    }
    if (idx !== currentTint) {
      currentTint = idx;
      var c = TINTS[idx] || TINTS[0];
      tintTarget = { r: c.r, g: c.g, b: c.b, a: c.a };
    }
  }

  function step(now) {
    var t = now / 1000;
    scrollY = global.scrollY;

    // A — WebGL: только translate, своя синусоида + курсор
    if (nodes.A && LAYERS.A) {
      var a = LAYERS.A;
      var ay = scrollY * a.speed + (reduce ? 0 : Math.sin(t * a.freq + a.phase) * a.amp);
      var ax = reduce ? 0 : (mx - 0.5) * 10;
      nodes.A.style.transform = 'translate3d(' + ax.toFixed(2) + 'px,' + ay.toFixed(2) + 'px,0)';
    }

    // B — блобы: у каждого свой сдвиг
    if (nodes.B && nodes.B.length) {
      var b = LAYERS.B;
      for (var i = 0; i < nodes.B.length; i++) {
        var el = nodes.B[i];
        var ph = b.phase + i * 1.4;
        var by = scrollY * (b.speed + i * 0.012) + (reduce ? 0 : Math.sin(t * (b.freq + i * 0.05) + ph) * (b.amp + i * 9));
        var bx = reduce ? 0 : Math.cos(t * 0.2 + ph) * (b.amp + i * 12);
        el.style.transform = 'translate3d(' + bx.toFixed(2) + 'px,' + by.toFixed(2) + 'px,0)';
      }
    }

    // C — сетка: скролл + лёгкий skewX от мыши
    if (nodes.C && LAYERS.C) {
      var c = LAYERS.C;
      var cy = scrollY * c.speed + (reduce ? 0 : Math.sin(t * c.freq + c.phase) * c.amp);
      var skew = reduce ? 0 : (mx - 0.5) * 1.6;
      nodes.C.style.transform = 'translate3d(0,' + cy.toFixed(2) + 'px,0) skewX(' + skew.toFixed(2) + 'deg)';
    }

    // D — частицы: сдвиг канваса
    if (nodes.D && LAYERS.D) {
      var d = LAYERS.D;
      var dy = scrollY * d.speed * -1;
      nodes.D.style.transform = 'translate3d(0,' + dy.toFixed(2) + 'px,0)';
    }

    // E — стрейки
    if (nodes.E && nodes.E.length) {
      var e = LAYERS.E;
      for (var j = 0; j < nodes.E.length; j++) {
        var s = nodes.E[j];
        var ey = scrollY * (e.speed + j * 0.015) + (reduce ? 0 : Math.sin(t * (e.freq + j * 0.04) + e.phase) * (e.amp + j * 14));
        s.style.transform = 'translate3d(0,' + ey.toFixed(2) + 'px,0)';
      }
    }

    // Интерполяция оттенка
    updateTint();
    var k = 0.045;
    tintNow.r += (tintTarget.r - tintNow.r) * k;
    tintNow.g += (tintTarget.g - tintNow.g) * k;
    tintNow.b += (tintTarget.b - tintNow.b) * k;
    tintNow.a += (tintTarget.a - tintNow.a) * k;
    if (nodes.tint) {
      nodes.tint.style.setProperty('--bg-accent',
        'rgba(' + Math.round(tintNow.r) + ',' + Math.round(tintNow.g) + ',' + Math.round(tintNow.b) + ',' + tintNow.a.toFixed(4) + ')');
    }
  }

  global.Background = {
    init: init,
    step: step,
    layers: LAYERS,
    isMobile: mobile,
    isReduced: reduce
  };
})(window);
