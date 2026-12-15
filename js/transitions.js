/* transitions.js — mask wipe, kinetic headings, stack, horizontal shift,
   intersection wipe, anchor overlay. */
(function (global) {
  'use strict';

  var reduce = false;
  var mobile = global.matchMedia('(max-width: 820px)').matches;
  var narrow = global.innerWidth <= 820;
  var observed = false;

  /* ---------- KINETIC HEADINGS ---------- */
  function initKinetic() {
    if (!global.SplitText) return;
    document.querySelectorAll('[data-split]').forEach(function (el) {
      var already = el.dataset.splitDone === '1';
      if (!already) SplitText.split(el, { mode: el.getAttribute('data-split') || 'chars' });
    });

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target;
        var pieces = el.querySelectorAll('.split-piece');
        if (reduce) {
          pieces.forEach(function (p) { p.style.transform = 'none'; p.style.opacity = '1'; });
        } else {
          pieces.forEach(function (p, i) {
            var delay = i * 26;
            p.style.transitionDelay = delay + 'ms';
            p.classList.add('piece-in');
          });
        }
        io.unobserve(el);
      });
    }, { threshold: 0.25 });

    document.querySelectorAll('[data-split]').forEach(function (el) { io.observe(el); });

    /* появление заголовков-блоков абзацев «из воды» по строкам */
    initRise();
  }

  /* ---------- ПОЯВЛЕНИЕ АБЗАЦЕВ И КАРТОЧЕК ИЗ «ВОДЫ» ---------- */
  function initRise() {
    var nodes = document.querySelectorAll('.svc h3, .svc p, .case h3, .case p, .pr h3, .pr p, .fig__val, .fig__label, .works__count');
    if (!nodes.length) return;

    nodes.forEach(function (el, i) {
      el.classList.add('rise');
      el.style.setProperty('--rise-delay', ((i % 5) * 60) + 'ms');
    });

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('rise-in');
        io.unobserve(e.target);
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });

    nodes.forEach(function (el) { io.observe(el); });
  }

  /* ---------- MASK WIPE НА СЕКЦИЯХ ---------- */
  function initWipe() {
    if (reduce) {
      document.querySelectorAll('[data-wipe]').forEach(function (el) { el.classList.add('wipe-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('wipe-in');
        io.unobserve(e.target);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });

    document.querySelectorAll('[data-wipe]').forEach(function (el, i) {
      el.style.setProperty('--wipe-delay', (i % 3) * 40 + 'ms');
      io.observe(el);
    });
  }

  /* ---------- HORIZONTAL SHIFT ---------- */
  function initShift() {
    if (reduce || mobile) {
      document.querySelectorAll('[data-shift]').forEach(function (el) { el.classList.add('shift-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('shift-in');
        io.unobserve(e.target);
      });
    }, { threshold: 0.18 });

    document.querySelectorAll('[data-shift]').forEach(function (el, i) {
      el.style.setProperty('--shift-delay', (i % 4) * 70 + 'ms');
      io.observe(el);
    });
  }

  /* ---------- STACK: services уезжает под works ---------- */
  var stackCfg = { start: 0, end: 0, section: null, target: null };

  function initStack() {
    if (reduce || mobile) return;
    var services = document.getElementById('services');
    var works = document.getElementById('works');
    if (!services || !works) return;
    services.classList.add('is-stacked');
    works.classList.add('is-stacking');
    stackCfg.section = works;
    stackCfg.target = services;
  }

  function updateStack(scrollY, vh) {
    if (!stackCfg.section || !stackCfg.target) return;
    var works = stackCfg.section;
    var services = stackCfg.target;

    var worksTop = works.offsetTop;
    var start = worksTop - vh;
    var end = worksTop;
    var p = Math.min(1, Math.max(0, (scrollY - start) / (end - start)));

    if (p <= 0) {
      services.style.transform = 'translate3d(0,0,0) scale(1)';
      services.style.filter = 'none';
      services.style.opacity = '1';
      works.style.transform = 'translate3d(0,0,0)';
      return;
    }

    var scale = 1 - p * 0.06;
    var blur = p * 6;
    var bright = 1 - p * 0.3;

    services.style.transform = 'translate3d(0,0,0) scale(' + scale.toFixed(4) + ')';
    services.style.filter = 'blur(' + blur.toFixed(2) + 'px) brightness(' + bright.toFixed(3) + ')';
    services.style.opacity = String(1 - p * 0.35);
    works.style.transform = 'translate3d(0,' + ((1 - p) * 24).toFixed(2) + 'px,0)';
  }

  /* ---------- INTERSECTION WIPE (линия на стыке) ---------- */
  function initIntersectionLines() {
    document.querySelectorAll('.section-boundary').forEach(function (line) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          line.classList.add('run');
          io.unobserve(line);
        });
      }, { threshold: 0.2 });
      io.observe(line);
    });
  }

  /* ---------- ANCHOR OVERLAY ---------- */
  function initAnchors() {
    var overlay = document.getElementById('anchorOverlay');
    if (!overlay) return;

    document.querySelectorAll('a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var id = a.getAttribute('href');
        var target = id && id.length > 1 ? document.querySelector(id) : null;
        if (!target) return;
        e.preventDefault();

        var go = function () {
          if (global.lenisInstance) {
            global.lenisInstance.scrollTo(target, { offset: -10, duration: reduce ? 0.3 : 1.05 });
          } else {
            target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
          }
        };

        if (reduce) { go(); return; }

        overlay.classList.add('on');
        setTimeout(function () {
          go();
          setTimeout(function () { overlay.classList.remove('on'); }, 240);
        }, 240);
      });
    });
  }

  /* ---------- МАНИФЕСТ (усиленный) ---------- */
  var manCfg = { section: null, words: [], ghosts: [], bars: [], num: null, lastIdx: -1 };

  function initManifest() {
    var m = document.getElementById('manifest');
    if (!m) return;
    manCfg.section = m;
    manCfg.words = [document.getElementById('mw0'), document.getElementById('mw1'), document.getElementById('mw2')].filter(Boolean);
    manCfg.ghosts = [document.getElementById('mg0'), document.getElementById('mg1'), document.getElementById('mg2')].filter(Boolean);
  }

  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  function updateManifest(scrollY, vh) {
    var m = manCfg.section;
    if (!m) return;
    var total = m.offsetHeight - vh;
    if (total <= 0) return;
    var top = m.offsetTop;

    /* вне экрана не трогаем DOM каждый кадр */
    if (scrollY + vh < top - 120 || scrollY > top + m.offsetHeight + 120) return;

    var p = Math.min(1, Math.max(0, (scrollY - top) / total));

    if (reduce) {
      manCfg.words.forEach(function (w, i) { w.style.opacity = i === 0 ? '1' : '0'; });
      return;
    }

    var seg = p * 3;
    var idx = Math.min(2, Math.floor(seg));
    var local = seg - idx;
    var dir = local > 0.5 ? 1 : -1;

    manCfg.words.forEach(function (w, i) {
      var ghost = manCfg.ghosts[i];
      if (i < idx) {
        w.style.transform = 'translateY(-50%) translateY(-48vh) scale(.96) skewX(-2deg)';
        w.style.opacity = '0';
        if (!narrow) w.style.filter = 'blur(10px)';
        if (ghost) { ghost.style.transform = 'translateY(-50%) translateY(-40vh)'; ghost.style.opacity = '0'; }
      } else if (i === idx) {
        var enter = i === 0 ? Math.min(1, local * 3 + 0.6) : Math.min(1, local * 2.4);
        var leave = Math.max(0, (local - 0.78) / 0.22);
        var e = easeOutCubic(enter);
        var y = (1 - e) * 46 - leave * 46;
        var scale = 0.94 + e * 0.06 + leave * 0.04;
        var skew = (1 - e) * 2 * dir - leave * 2 * dir;
        w.style.transform = 'translateY(-50%) translateY(' + y.toFixed(2) + 'vh) scale(' + scale.toFixed(3) + ') skewX(' + skew.toFixed(2) + 'deg)';
        w.style.opacity = String(e * (1 - leave));
        if (!narrow) w.style.filter = 'blur(' + ((1 - enter) * 10 + leave * 10).toFixed(2) + 'px)';
        if (ghost) {
          ghost.style.transform = 'translateY(-50%) translateY(' + (y * -0.6).toFixed(2) + 'vh) scale(' + (scale * 1.02).toFixed(3) + ')';
          ghost.style.opacity = String(0.5 * e * (1 - leave));
        }
      } else {
        w.style.transform = 'translateY(-50%) translateY(46vh) scale(.94) skewX(2deg)';
        w.style.opacity = '0';
        if (!narrow) w.style.filter = 'blur(10px)';
        if (ghost) { ghost.style.transform = 'translateY(-50%) translateY(40vh)'; ghost.style.opacity = '0'; }
      }
    });

    if (idx !== manCfg.lastIdx) {
      manCfg.lastIdx = idx;
      var g = manCfg.ghosts[idx];
      if (g && !reduce) {
        g.classList.remove('flash');
        void g.offsetWidth;
        g.classList.add('flash');
      }
    }
  }

  /* ---------- STACK: обновление ---------- */
  function step(scrollY, vh) {
    updateStack(scrollY, vh);
    updateManifest(scrollY, vh);
  }

  global.Transitions = {
    init: function () {
      if (observed) return;
      observed = true;
      global.addEventListener('resize', function () { narrow = global.innerWidth <= 820; }, { passive: true });
      initKinetic();
      initWipe();
      initShift();
      initStack();
      initIntersectionLines();
      initAnchors();
      initManifest();
    },
    step: step,
    updateManifest: updateManifest
  };
})(window);
