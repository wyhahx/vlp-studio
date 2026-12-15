/* comet.js — комета, которая пролетает по hero и «зажигает» буквы LUVA.
   Canvas лежит в .hero__pin (z-index:2, под буквами). Полёт ~2.4 c:
   комета летит слева-сверху вниз-вправо, у каждой буквы вспышка и буква
   появляется; хвост и искры догорают, после чего rAF останавливается. */
(function (global) {
  'use strict';

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function init(opts) {
    opts = opts || {};
    var cv = document.getElementById('heroComet');
    var pin = document.querySelector('.hero__pin');
    var wrap = document.getElementById('heroLetters');
    if (!cv || !pin || !wrap || !cv.getContext) return false;
    var ctx = cv.getContext('2d');
    if (!ctx) return false;

    var letters = [].slice.call(wrap.querySelectorAll('i'));
    if (!letters.length) return false;

    var S = {
      opts: opts,
      dpr: Math.min(global.devicePixelRatio || 1, 1.5),
      w: 0, h: 0,
      raf: 0,
      start: 0,
      delay: 280,
      travel: 2400,
      path: null,
      items: [],
      trail: [],
      sparks: [],
      rings: [],
      lastTrigger: 0,
      doneCalled: false,
      running: false
    };

    function colorOf(el) {
      var c = el.getAttribute('data-c');
      if (c === 'l') return [255, 190, 80];
      if (c === 'a1') return [90, 235, 215];
      if (c === 'v') return [120, 160, 255];
      return [255, 115, 200];
    }

    /* положение буквы в координатах pin без учёта transform/анимаций */
    function boxOf(el) {
      var x = 0, y = 0, o = el;
      while (o && o !== pin) {
        x += o.offsetLeft;
        y += o.offsetTop;
        o = o.offsetParent;
      }
      return { x: x, y: y, w: el.offsetWidth, h: el.offsetHeight };
    }

    function measure() {
      S.w = pin.clientWidth || global.innerWidth;
      S.h = pin.clientHeight || global.innerHeight;
      cv.width = Math.max(1, Math.round(S.w * S.dpr));
      cv.height = Math.max(1, Math.round(S.h * S.dpr));
      ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);

      var wb = boxOf(wrap);
      var cx = wb.x + wb.w / 2;
      var cy = wb.y + wb.h / 2;
      var ang = 26 * Math.PI / 180;
      var dx = Math.cos(ang), dy = Math.sin(ang);
      var half = Math.max(S.w * 0.6, 460);
      var sx = cx - dx * half, sy = cy - dy * half;
      var ex = cx + dx * half, ey = cy + dy * half;
      var vx = ex - sx, vy = ey - sy;
      var len2 = vx * vx + vy * vy;

      S.path = { sx: sx, sy: sy, ex: ex, ey: ey, vx: vx, vy: vy, len2: len2, cx: cx, cy: cy, ang: ang };

      S.items = letters.map(function (el) {
        var b = boxOf(el);
        var x = b.x + b.w / 2;
        var y = b.y + b.h / 2;
        var p = ((x - sx) * vx + (y - sy) * vy) / len2;
        return {
          el: el, x: x, y: y, w: b.w, h: b.h,
          p: clamp(p, 0.06, 0.94),
          color: colorOf(el),
          on: el.classList.contains('on')
        };
      });
    }

    function emitSpark(x, y, vx, vy, life, size, rgb, alpha) {
      S.sparks.push({ x: x, y: y, vx: vx, vy: vy, life: life, age: 0, size: size, c: rgb, a: alpha || 1 });
    }

    function burst(item) {
      var rgb = item.color;
      var i, a, sp, white;
      for (i = 0; i < 22; i++) {
        a = Math.random() * Math.PI * 2;
        sp = 70 + Math.random() * 280;
        white = Math.random() < 0.35;
        emitSpark(
          item.x + Math.cos(a) * item.w * 0.24,
          item.y + Math.sin(a) * item.h * 0.24,
          Math.cos(a) * sp,
          Math.sin(a) * sp - 20,
          0.55 + Math.random() * 0.7,
          1.1 + Math.random() * 2.4,
          white ? [255, 250, 235] : rgb,
          1
        );
      }
      var base = Math.min(item.w, item.h);
      S.rings.push({ x: item.x, y: item.y, r: base * 0.32, vr: 310, life: 0.6, age: 0, c: rgb });
      S.rings.push({ x: item.x, y: item.y, r: base * 0.18, vr: 190, life: 0.78, age: 0, c: [255, 255, 255] });
    }

    function draw(now) {
      if (!S.running) return;
      S.raf = requestAnimationFrame(draw);
      if (document.hidden) return;
      if (!S.start) S.start = now;
      if (pin.clientWidth && (pin.clientWidth !== S.w || pin.clientHeight !== S.h)) measure();
      var t = (now - S.start) / 1000;
      var dt = 1 / 60;

      ctx.globalCompositeOperation = 'lighter';
      ctx.clearRect(0, 0, S.w, S.h);

      var flight = (now - S.start - S.delay) / S.travel;
      var p = clamp(flight, 0, 1);
      var ep = Math.pow(p, 1.28);
      var P = S.path;
      var hx = P.sx + P.vx * ep;
      var hy = P.sy + P.vy * ep;
      var flying = flight >= 0 && flight <= 1;
      var k, i, a, b, age;

      /* --- хвост и пыль от головы --- */
      if (flying) {
        S.trail.push({ x: hx, y: hy, t: t });
        for (var e = 0; e < 2; e++) {
          var back = P.ang + Math.PI + (Math.random() - 0.5) * 1.3;
          var sp = 30 + Math.random() * 110;
          emitSpark(
            hx + (Math.random() - 0.5) * 10,
            hy + (Math.random() - 0.5) * 10,
            Math.cos(back) * sp,
            Math.sin(back) * sp + 12,
            0.45 + Math.random() * 0.55,
            0.8 + Math.random() * 1.5,
            Math.random() < 0.4 ? [255, 236, 198] : [160, 208, 255],
            0.9
          );
        }
      }
      while (S.trail.length && (t - S.trail[0].t) > 0.42) S.trail.shift();

      if (S.trail.length > 1) {
        ctx.lineCap = 'round';
        for (i = 1; i < S.trail.length; i++) {
          a = S.trail[i - 1];
          b = S.trail[i];
          age = t - b.t;
          k = clamp(1 - age / 0.42, 0, 1);
          ctx.strokeStyle = 'rgba(140,200,255,' + (k * k * 0.5).toFixed(3) + ')';
          ctx.lineWidth = 1 + k * 17;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,250,238,' + (k * k * 0.85).toFixed(3) + ')';
          ctx.lineWidth = 0.6 + k * 4.6;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }

      /* --- голова --- */
      if (flight >= -0.02 && flight <= 1.14) {
        var fade = flying ? 1 : clamp(1 - (flight - 1) / 0.14, 0, 1);
        var g1 = ctx.createRadialGradient(hx, hy, 0, hx, hy, 74);
        g1.addColorStop(0, 'rgba(255,255,255,' + (0.96 * fade).toFixed(3) + ')');
        g1.addColorStop(0.14, 'rgba(255,246,222,' + (0.86 * fade).toFixed(3) + ')');
        g1.addColorStop(0.36, 'rgba(150,205,255,' + (0.4 * fade).toFixed(3) + ')');
        g1.addColorStop(0.68, 'rgba(90,130,255,' + (0.14 * fade).toFixed(3) + ')');
        g1.addColorStop(1, 'rgba(70,100,255,0)');
        ctx.fillStyle = g1;
        ctx.fillRect(hx - 76, hy - 76, 152, 152);
        ctx.fillStyle = 'rgba(255,255,255,' + (0.98 * fade).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(hx, hy, 3 + fade * 2.2, 0, Math.PI * 2); ctx.fill();
      }

      /* --- попадание в буквы --- */
      for (i = 0; i < S.items.length; i++) {
        var it = S.items[i];
        if (!it.on && flight >= 0 && ep >= it.p) {
          var live = boxOf(it.el);
          it.x = live.x + live.w / 2;
          it.y = live.y + live.h / 2;
          it.w = live.w;
          it.h = live.h;
          it.on = true;
          it.el.classList.add('on');
          burst(it);
          S.lastTrigger = t;
        }
      }

      /* --- искры --- */
      for (i = S.sparks.length - 1; i >= 0; i--) {
        var sp2 = S.sparks[i];
        sp2.age += dt;
        if (sp2.age >= sp2.life) { S.sparks.splice(i, 1); continue; }
        sp2.vy += 55 * dt;
        sp2.vx *= 0.985;
        sp2.x += sp2.vx * dt;
        sp2.y += sp2.vy * dt;
        var lf = 1 - sp2.age / sp2.life;
        ctx.fillStyle = 'rgba(' + sp2.c[0] + ',' + sp2.c[1] + ',' + sp2.c[2] + ',' + (lf * lf * sp2.a).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(sp2.x, sp2.y, sp2.size * (0.4 + lf * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }

      /* --- кольца --- */
      for (i = S.rings.length - 1; i >= 0; i--) {
        var rg = S.rings[i];
        rg.age += dt;
        if (rg.age >= rg.life) { S.rings.splice(i, 1); continue; }
        var rf = 1 - rg.age / rg.life;
        rg.r += rg.vr * dt;
        ctx.strokeStyle = 'rgba(' + rg.c[0] + ',' + rg.c[1] + ',' + rg.c[2] + ',' + (rf * rf * 0.5).toFixed(3) + ')';
        ctx.lineWidth = 1 + rf * 2.6;
        ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2); ctx.stroke();
      }

      /* --- когда все буквы зажглись — сообщаем наружу --- */
      var allOn = true;
      for (i = 0; i < S.items.length; i++) if (!S.items[i].on) allOn = false;
      if (allOn && !S.doneCalled && S.lastTrigger > 0 && (t - S.lastTrigger) > 0.55) {
        S.doneCalled = true;
        if (typeof S.opts.onDone === 'function') S.opts.onDone();
      }

      /* --- стоп, когда всё догорело --- */
      if (flight > 1.4 && S.trail.length === 0 && S.sparks.length === 0 && S.rings.length === 0) {
        S.running = false;
        cancelAnimationFrame(S.raf);
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, S.w, S.h);
        cv.style.display = 'none';
      }
    }

    function start() {
      cv.style.display = 'block';
      measure();
      S.trail.length = 0;
      S.sparks.length = 0;
      S.rings.length = 0;
      S.lastTrigger = 0;
      S.doneCalled = false;
      S.start = 0;
      S.running = true;
      S.raf = requestAnimationFrame(draw);
    }

    function replay() {
      letters.forEach(function (el) { el.classList.remove('on'); });
      if (S.running) cancelAnimationFrame(S.raf);
      start();
    }

    global.addEventListener('resize', function () {
      if (!S.running) return;
      measure();
    }, { passive: true });

    var hiddenAt = 0;
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        hiddenAt = performance.now();
      } else if (hiddenAt) {
        if (S.start) S.start += performance.now() - hiddenAt;
        hiddenAt = 0;
      }
    });

    /* стартуем после загрузки шрифтов и вёрстки, иначе комета летит
       по старым координатам и «съезжает» относительно букв */
    var booted = false;
    function boot() {
      if (booted) {
        if (S.running && !S.doneCalled) measure();
        return;
      }
      booted = true;
      measure();
      start();
    }

    var bootTimer = setTimeout(boot, 1500);
    if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
      document.fonts.ready.then(function () {
        clearTimeout(bootTimer);
        boot();
      });
    } else {
      clearTimeout(bootTimer);
      setTimeout(boot, 80);
    }
    global.addEventListener('load', function () {
      if (!booted) {
        clearTimeout(bootTimer);
        boot();
      } else if (S.running && !S.doneCalled) {
        measure();
      }
    });

    global.HeroComet = { replay: replay, state: S };
    return true;
  }

  global.HeroComet = { init: init };
})(window);
