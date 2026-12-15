/* movement.js — секция #movement: пиннинг + смена шести цитат.
   Каждая цитата выныривает «из воды»: буквы идут волной снизу,
   с рассинхроном и лёгким наклоном, как будто поднимаются из глубины. */
(function (global) {
  'use strict';

  var reduce = false;
  var narrow = global.innerWidth <= 820;

  var state = {
    section: null,
    quotes: [],
    num: null,
    bars: [],
    lastIdx: -1,
    total: 0,
    top: 0,
    vh: 0,
    height: 0,
    splitDone: false
  };

  /* ---------- РАЗБИВКА ЦИТАТ НА БУКВЫ ---------- */
  function splitQuote(q) {
    if (q.dataset.splitDone === '1') return;
    var original = q.textContent.replace(/\s+/g, ' ').trim();
    if (!original) return;

    q.setAttribute('aria-label', original);
    q.dataset.splitDone = '1';
    q.textContent = '';

    var words = original.split(' ');
    var index = 0;

    words.forEach(function (word, wi) {
      var wordEl = document.createElement('span');
      wordEl.className = 'mq-word';
      wordEl.setAttribute('aria-hidden', 'true');

      for (var i = 0; i < word.length; i++) {
        var ch = document.createElement('span');
        ch.className = 'mq-ch';
        ch.textContent = word[i];
        ch.style.setProperty('--i', index++);
        wordEl.appendChild(ch);
      }

      q.appendChild(wordEl);
      if (wi < words.length - 1) q.appendChild(document.createTextNode(' '));
    });
  }

  function splitAll() {
    if (state.splitDone) return;
    state.quotes.forEach(splitQuote);
    state.splitDone = true;
  }

  function init() {
    var s = document.getElementById('movement');
    if (!s) return;

    state.section = s;
    state.quotes = Array.prototype.slice.call(s.querySelectorAll('.mq'));

    splitAll();
    cache();
    global.addEventListener('resize', cache, { passive: true });

    if (reduce) {
      state.quotes.forEach(function (q, i) { q.style.opacity = i === 0 ? '1' : '0'; });
    }
  }

  function cache() {
    if (!state.section) return;
    narrow = global.innerWidth <= 820;
    state.vh = global.innerHeight;
    state.top = state.section.offsetTop;
    state.height = state.section.offsetHeight;
    state.total = state.height - state.vh;
  }

  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function step(scrollY) {
    var s = state.section;
    if (!s || state.total <= 0) return;

    /* не трогаем DOM, пока секция вне экрана */
    if (scrollY + state.vh < state.top - 240) return;
    if (scrollY > state.top + (state.height || s.offsetHeight) + 240) return;

    var p = clamp((scrollY - state.top) / state.total, 0, 1);
    var count = state.quotes.length;
    if (!count) return;

    var seg = p * count;
    var idx = Math.min(count - 1, Math.max(0, Math.floor(seg)));
    var local = Math.max(0, Math.min(1, seg - idx));

    if (idx !== state.lastIdx) {
      state.lastIdx = idx;
  

    }

    if (reduce) {
      state.quotes.forEach(function (q, i) {
        q.style.opacity = i === idx ? '1' : '0';
      });
      return;
    }

    /* вход: буквы поднимаются из «воды»; уход: уходят вниз, тонут */
    var enter = clamp((local - 0.10) / 0.34, 0, 1);
    var leave = clamp((local - 0.86) / 0.14, 0, 1);
    var e = easeOutCubic(enter);
    var lv = easeOutCubic(leave);

    state.quotes.forEach(function (q, i) {
      if (i !== idx) {
        q.style.opacity = '0';
        q.style.visibility = 'hidden';
        return;
      }

      q.style.visibility = 'visible';
      q.style.opacity = String(clamp(e * 1.15, 0, 1) * (1 - lv));

      var chars = q.querySelectorAll('.mq-ch');
      var total = chars.length || 1;

      for (var k = 0; k < chars.length; k++) {
        var ch = chars[k];
        /* волна: каждая буква со своим отставанием */
        var delay = (k / total) * 0.55;
        var localEnter = clamp((enter - delay) / (1 - delay * 0.9), 0, 1);
        var localLeave = clamp((leave - (1 - k / total) * 0.4) / 0.6, 0, 1);

        var ce = easeOutCubic(localEnter);
        var cl = easeOutCubic(localLeave);

        var y = (1 - ce) * 105 - cl * 105;
        var rot = (1 - ce) * 12 - cl * 12;
        var blur = (1 - ce) * 8 + cl * 8;

        ch.style.transform = 'translateY(' + y.toFixed(2) + '%) rotate(' + rot.toFixed(2) + 'deg)';
        if (!narrow) ch.style.filter = blur > 0.4 ? 'blur(' + blur.toFixed(1) + 'px)' : 'none';
      }
    });
  }

  global.Movement = {
    init: init,
    step: step,
    cache: cache,
    splitAll: splitAll
  };
})(window);
