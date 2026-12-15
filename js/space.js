/* space.js — «путешествие по галактике» на весь сайт.
   Планеты строятся попиксельно через сферическую проекцию шума: рельеф,
   слоистая атмосфера, свет по модели Ламберта и «терминатор» с тенью.
   Фон: туманность (предрендер), Млечный путь, мерцающие звёзды и кометы
   с затухающими хвостами. Всё тяжёлое считается один раз при сборке. */
(function (global) {
  'use strict';

  var S = {
    cv: null, ctx: null,
    w: 0, h: 0, dpr: 1,
    stars: [], planets: [], nebulae: [], comets: [],
    stops: [], psize: 0,
    y: 0, t: 0,
    mx: 0.5, my: 0.5, tm: 0.5, tmy: 0.5,
    raf: 0, on: true, ready: false
  };

  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(t) { return t * t * (3 - 2 * t); }

  /* ---------- ШУМ ----------
     Дешёвый детерминированный value-noise с интерполяцией и октавами.
     Нужен для материков, полос и трещин на поверхности планеты. */
  function hash2(x, y) {
    var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }
  function noise2(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y);
    var xf = x - xi, yf = y - yi;
    var u = smooth(xf), v = smooth(yf);
    var a = hash2(xi, yi), b = hash2(xi + 1, yi);
    var c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }
  function fbm(x, y, oct) {
    var v = 0, amp = 0.5, f = 1;
    for (var i = 0; i < (oct || 4); i++) {
      v += noise2(x * f, y * f) * amp;
      f *= 2.03; amp *= 0.5;
    }
    return v;
  }

  /* ---------- КЭШ ПЛАНЕТ ----------
     Попиксельный расчёт сферы стоит 90 тыс итераций с шумом на каждую планету.
     Считаем один раз и держим PNG в localStorage: повторный заход - сразу с диска. */
  var _memCache = {};

  function planetKey(size, idx) {
    return 'vlp_planet_' + size + '_' + idx;
  }

  function makePlanetCached(size, o, idx) {
    var key = planetKey(size, idx);

    /* 1. память текущей сессии */
    if (_memCache[key]) return _memCache[key];

    /* 2. localStorage прошлых заходов */
    try {
      var data = global.localStorage.getItem(key);
      if (data) {
        var im = new Image();
        im.src = data;
        _memCache[key] = im;
        return im;
      }
    } catch (e) {}

    /* 3. считаем и кладём в оба кэша */
    var cv = makePlanet(size, o);
    _memCache[key] = cv;

    try {
      global.localStorage.setItem(key, cv.toDataURL('image/png'));
    } catch (e) {
      /* квота кончилась - не страшно, обойдёмся памятью */
    }

    return cv;
  }
  /* ---------- ПЛАНЕТА: попиксельная сфера ---------- */
  function makePlanet(size, o) {
    var c = document.createElement('canvas');
    c.width = size; c.height = size;
    var g = c.getContext('2d');
    var cx = size / 2, cy = size / 2;

    /* радиус тела и место под кольца */
    var R = size * (o.rings ? 0.235 : 0.255);

    var img = g.createImageData(size, size);
    var px = img.data;

    /* направление света: слева-сверху-спереди */
    var LX = -0.62, LY = -0.60, LZ = 0.50;
    var llen = Math.sqrt(LX * LX + LY * LY + LZ * LZ);
    LX /= llen; LY /= llen; LZ /= llen;

    var base = o.color;
    var kind = o.kind;

    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var dx = (x - cx) / R;
        var dy = (y - cy) / R;
        var d2 = dx * dx + dy * dy;

        /* за пределами диска планеты — пропускаем (останется прозрачным) */
        if (d2 > 1.10) continue;

        /* точка на сфере: z — наружу к зрителю */
        var dz = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy));

        var lon = Math.atan2(dx, dz);          /* долгота */
        var lat = Math.asin(clamp(dy, -1, 1)); /* широта */

        /* текстура в координатах сферы */
        var tx, ty, detail;

        if (kind === 'gas') {
          /* полосы вдоль параллелей + турбулентность */
          var band = Math.sin(lat * 15.0 + fbm(lon * 1.4, lat * 3.2, 3) * 2.6);
          tx = band * 0.5 + 0.5;
          detail = fbm(lon * 3.4, lat * 9.0, 4);
          tx = tx * 0.72 + detail * 0.28;
          /* большое пятно-вихрь */
          var sx = lon - 0.85, sy = lat - (-0.32);
          var spot = Math.exp(-((sx * sx) / 0.16 + (sy * sy) / 0.055));
          tx = tx * (1 - spot * 0.55) + spot * 0.08;
        } else if (kind === 'ice') {
          /* ледяные разломы сетью */
          var n1 = fbm(lon * 3.0, lat * 3.0, 5);
          var ridge = Math.abs(n1 - 0.5) * 2;
          tx = 0.52 + ridge * 0.42;
          detail = fbm(lon * 14, lat * 14, 3);
          tx = tx * 0.82 + detail * 0.18;
        } else if (kind === 'rock') {
          /* континенты и кратеры */
          var land = fbm(lon * 2.2, lat * 2.2, 5);
          var crater = fbm(lon * 11, lat * 11, 3);
          tx = land * 0.78 + crater * 0.22;
        } else {
          /* океан: вода и острова */
          var cont = fbm(lon * 2.0 + 5.5, lat * 2.0 + 3.1, 5);
          tx = cont < 0.46 ? 0.18 + cont * 0.22 : 0.62 + (cont - 0.46) * 0.7;
        }

        tx = clamp(tx, 0, 1);

        /* ламебертова освещённость + затухание к краю сферы */
        var NdotL = dx * LX + dy * LY + dz * LZ;
        var lit = clamp(NdotL, 0, 1);

        /* мягкий терминатор */
        var soft = smooth(clamp((NdotL + 0.22) / 0.5, 0, 1));
        var lambert = lit * 0.82 + soft * 0.18;

        /* подсветка от атмосферы у края */
        var rim = Math.pow(1 - dz, 3.2);

        var r, gg, b;

        if (o.tint) {
          /* смешиваем базовый цвет с цветом от текстуры */
          r = base[0] + (tx - 0.5) * o.tint[0];
          gg = base[1] + (tx - 0.5) * o.tint[1];
          b = base[2] + (tx - 0.5) * o.tint[2];
        } else {
          r = base[0] * tx * 1.25;
          gg = base[1] * tx * 1.25;
          b = base[2] * tx * 1.25;
        }

        /* замешиваем освещение */
        var shade = 0.16 + lambert * 1.24;
        r *= shade; gg *= shade; b *= shade;

        /* который широтный градиент (полюса светлее на ледяных) */
        if (kind === 'ice') {
          var pole = Math.pow(Math.abs(dy), 2.2) * 0.30;
          r += pole * 190; gg += pole * 205; b += pole * 225;
        }

        /* атмосферный ободок */
        var atmo = o.atmo || [140, 180, 255];
        r += atmo[0] * rim * 1.25;
        gg += atmo[1] * rim * 1.25;
        b += atmo[2] * rim * 1.35;

        /* блик */
        var spec = Math.pow(clamp(NdotL, 0, 1), 42) * 0.55;
        r += spec * 255; gg += spec * 250; b += spec * 240;

        var idx = (y * size + x) * 4;
        px[idx] = r > 255 ? 255 : r;
        px[idx + 1] = gg > 255 ? 255 : gg;
        px[idx + 2] = b > 255 ? 255 : b;
        px[idx + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);

    /* свечение вокруг сферы (рисуем поверх, через 'lighter') */
    g.save();
    g.globalCompositeOperation = 'lighter';
    var halo = g.createRadialGradient(cx, cy, R * 0.90, cx, cy, R * 1.42);
    halo.addColorStop(0, 'rgba(' + (o.atmo || [140, 180, 255]).join(',') + ',0.30)');
    halo.addColorStop(0.45, 'rgba(' + (o.atmo || [140, 180, 255]).join(',') + ',0.10)');
    halo.addColorStop(1, 'rgba(' + (o.atmo || [140, 180, 255]).join(',') + ',0)');
    g.fillStyle = halo;
    g.beginPath();
    g.arc(cx, cy, R * 1.42, 0, Math.PI * 2);
    g.fill();
    g.restore();

    /* ---------- КОЛЬЦА С ПЕРСПЕКТИВОЙ ----------
   Диск наклонён: задняя половина рисуется ДО сферы и уходит под неё,
   передняя — ПОСЛЕ, поэтому перекрывает планету и выглядит объёмно. */
    if (o.rings) {
      var ringOuter = R * 1.95;
      var ringInner = R * 1.24;
      var squash = 0.26;
      var tilt = -0.40;

      var bands = [];
      for (var k = 0; k < 7; k++) {
        bands.push({
          r: ringInner + (ringOuter - ringInner) * (k / 7),
          w: R * rand(0.045, 0.085),
          a: rand(0.10, 0.34)
        });
      }

      function ringHalf(back) {
        g.save();
        g.translate(cx, cy);
        g.rotate(tilt);
        for (var b = 0; b < bands.length; b++) {
          var bd = bands[b];
          g.strokeStyle = 'rgba(238,222,190,' + bd.a.toFixed(3) + ')';
          g.lineWidth = bd.w;
          g.beginPath();
          g.ellipse(0, 0, bd.r, bd.r * squash, 0,
            back ? Math.PI : 0,
            back ? Math.PI * 2 : Math.PI);
          g.stroke();
        }
        g.restore();
      }

      /* задняя половина — под планетой */
      ringHalf(true);

      /* передняя половина накладывается поверх сферы, с лёгкой тенью */
      ringHalf(false);
    }

    return c;
  }

  /* ---------- КОЛЬЦА ПОВЕРХ ПЛАНЕТЫ (рисуются на месте, с маской) ----------
     Так передняя часть колец перекрывает сферу, а задняя уходит за неё. */
  function drawRings(ctx, cx, cy, R, tilt, squash, front) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    for (var i = 0; i < 8; i++) {
      var rr = R * (1.30 + i * 0.095);
      var a = (0.20 - i * 0.018);
      if (a <= 0) continue;
      ctx.strokeStyle = 'rgba(240,224,192,' + a.toFixed(3) + ')';
      ctx.lineWidth = R * (0.055 - i * 0.004);
      ctx.beginPath();
      if (front) ctx.ellipse(0, 0, rr, rr * squash, 0, 0, Math.PI);
      else ctx.ellipse(0, 0, rr, rr * squash, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  var PLANETS = [
    { id: 'top', kind: 'gas', color: [214, 176, 78], tint: [120, 92, 30],
      atmo: [255, 214, 130], side: -1, dist: 0.30 },
    { id: 'manifest', kind: 'ice', color: [150, 180, 205], tint: [90, 110, 135],
      atmo: [170, 215, 255], side: 1, dist: 0.34 },
    { id: 'services', kind: 'rock', color: [150, 105, 80], tint: [110, 70, 50],
      atmo: [230, 170, 130], side: -1, dist: 0.36 },
    { id: 'works', kind: 'ocean', color: [72, 128, 170], tint: [80, 130, 170],
      atmo: [130, 195, 240], side: 1, dist: 0.32 },
    { id: 'movement', kind: 'gas', color: [200, 120, 88], tint: [130, 70, 45],
      atmo: [255, 160, 110], side: -1, dist: 0.33 },
    { id: 'figures', kind: 'rock', color: [140, 140, 158], tint: [100, 100, 120],
      atmo: [190, 190, 230], side: 1, dist: 0.38 },
    { id: 'principles', kind: 'ice', color: [168, 152, 200], tint: [110, 95, 145],
      atmo: [205, 185, 255], side: -1, dist: 0.35 },
    { id: 'contact', kind: 'gas', color: [245, 205, 120], tint: [150, 112, 45],
      atmo: [255, 225, 150], side: 1, dist: 0.30, rings: true }
  ];

  /* ---------- ТУМАННОСТЬ: предрендер пятен ---------- */
function makeNebula(size, hue, hue2, style) {
    var c = document.createElement('canvas');
    c.width = size; c.height = size;
    var g = c.getContext('2d');
    var cx = size / 2, cy = size / 2;

    /* style: 'cloud' — мягкие клубы, 'filament' — вытянутые волокна, 'ring' — оболочка */
    var count = style === 'filament' ? 16 : 26;

    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var dist = Math.pow(Math.random(), 0.6) * size * 0.34;
      var x = cx + Math.cos(ang) * dist;
      var y = cy + Math.sin(ang) * dist * 0.7;
      var rad = rand(size * 0.06, size * 0.26);
      var col = (hue2 && Math.random() < 0.42) ? hue2 : hue;

      g.save();
      if (style === 'filament') {
        /* вытянутые волокна вдоль случайного угла */
        g.translate(x, y);
        g.rotate(rand(0, Math.PI));
        g.scale(1, rand(0.18, 0.42));
        g.translate(-x, -y);
      }
      if (style === 'ring') {
        /* оболочка по дуге — светящаяся граница */
        var rr = size * rand(0.22, 0.36);
        x = cx + Math.cos(ang) * rr;
        y = cy + Math.sin(ang) * rr * 0.8;
      }

      var grd = g.createRadialGradient(x, y, 0, x, y, rad);
      grd.addColorStop(0, 'rgba(' + col + ',' + rand(0.05, 0.17).toFixed(3) + ')');
      grd.addColorStop(0.55, 'rgba(' + col + ',' + rand(0.015, 0.05).toFixed(3) + ')');
      grd.addColorStop(1, 'rgba(' + col + ',0)');
      g.fillStyle = grd;
      g.beginPath();
      g.arc(x, y, rad, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    /* яркое ядро у облачных туманностей */
    if (style === 'cloud') {
      var core = g.createRadialGradient(cx, cy, 0, cx, cy, size * 0.11);
      core.addColorStop(0, 'rgba(255,250,240,0.16)');
      core.addColorStop(0.5, 'rgba(' + hue + ',0.07)');
      core.addColorStop(1, 'rgba(' + hue + ',0)');
      g.fillStyle = core;
      g.beginPath();
      g.arc(cx, cy, size * 0.11, 0, Math.PI * 2);
      g.fill();
    }

    /* растушёвка края — чтобы не было прямоугольника */
    g.globalCompositeOperation = 'destination-in';
    var fade = g.createRadialGradient(cx, cy, size * 0.16, cx, cy, size * 0.5);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(0.55, 'rgba(0,0,0,0.85)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, size, size);
    g.globalCompositeOperation = 'source-over';

    return c;
  }

  /* ---------- МЛЕЧНЫЙ ПУТЬ (предрендер полосы) ---------- */
  function makeMilkyWay(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var g = c.getContext('2d');
    var tilt = -0.42;

    g.save();
    g.translate(w / 2, h / 2);
    g.rotate(tilt);

    /* облако звёздной пыли по диагонали */
    for (var i = 0; i < 3200; i++) {
      var x = rand(-w * 0.72, w * 0.72);
      var y = rand(-1, 1);
      /* распределение плотнее к оси */
      var yy = Math.sign(y) * Math.pow(Math.abs(y), 2.1) * h * 0.16;

      var a = rand(0.02, 0.13) * (1 - Math.abs(yy) / (h * 0.17));
      g.fillStyle = 'rgba(' + (Math.random() < 0.35 ? '255,236,208' : '205,218,255') + ',' + Math.max(0, a).toFixed(3) + ')';
      g.beginPath();
      g.arc(x, yy, rand(0.4, 1.5), 0, Math.PI * 2);
      g.fill();
    }

    /* мягкое свечение ядра */
    var core = g.createRadialGradient(0, 0, 0, 0, 0, w * 0.42);
    core.addColorStop(0, 'rgba(180,175,235,0.10)');
    core.addColorStop(0.4, 'rgba(120,120,190,0.05)');
    core.addColorStop(1, 'rgba(80,80,150,0)');
    g.fillStyle = core;
    g.beginPath();
    g.ellipse(0, 0, w * 0.42, h * 0.10, 0, 0, Math.PI * 2);
    g.fill();

    g.restore();
    return c;
  }

  /* спрайт мягкого свечения — рисуется один раз */
  function makeSpark(size, rgb) {
    var c = document.createElement('canvas');
    c.width = size; c.height = size;
    var g = c.getContext('2d');
    var r = size / 2;
    var gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, 'rgba(' + rgb + ',1)');
    gr.addColorStop(0.25, 'rgba(' + rgb + ',0.42)');
    gr.addColorStop(0.60, 'rgba(' + rgb + ',0.10)');
    gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(r, r, r, 0, Math.PI * 2);
    g.fill();
    return c;
  }

  /* ---------- ЗВЁЗДЫ ---------- */
function buildStars() {
    var n = Math.min(S.w < 620 ? 110 : 300, Math.round((S.w * S.h) / (S.w < 620 ? 9000 : 5400)));
    S.stars = [];

    /* спектральные классы: цвет и относительный размер */
    var CLASSES = [
      { c: '255,214,190', w: 0.10, sz: 1.15 },  /* M — красные карлики */
      { c: '255,238,210', w: 0.30, sz: 1.00 },  /* G — жёлтые, как Солнце */
      { c: '240,246,255', w: 0.34, sz: 1.05 },  /* F/A — белые */
      { c: '186,212,255', w: 0.20, sz: 1.25 },  /* B — голубые, горячие */
      { c: '255,178,150', w: 0.06, sz: 1.70 }   /* K — красные гиганты */
    ];

    function pickClass() {
      var r = Math.random(), acc = 0;
      for (var k = 0; k < CLASSES.length; k++) {
        acc += CLASSES[k].w;
        if (r <= acc) return CLASSES[k];
      }
      return CLASSES[1];
    }

    for (var i = 0; i < n; i++) {
      var layer = i % 4;
      var depth = [0.18, 0.4, 0.68, 1.05][layer];
      var cls = pickClass();

      S.stars.push({
        x: Math.random(),
        y: Math.random(),
        r: (layer === 3 ? rand(1.1, 2.3) : rand(0.35, 1.05)) * cls.sz,
        depth: depth,
        tw: rand(0.4, 2.2),
        ph: Math.random() * Math.PI * 2,
        col: cls.c,
        big: layer === 3 && Math.random() < 0.38,
        /* у части звёзд — слабый ореол, как у настоящих */
        halo: Math.random() < 0.22
      });
    }

    /* звёздная пыль: мельчайшие точки, почти неподвижные */
    S.dust = [];
    var dn = S.w < 620 ? 130 : Math.min(420, Math.round((S.w * S.h) / 3400));
    for (var d = 0; d < dn; d++) {
      S.dust.push({
        x: Math.random(),
        y: Math.random(),
        r: rand(0.25, 0.7),
        a: rand(0.06, 0.26)
      });
    }
  }

function buildComets() {
    S.comets = [];
    var count = S.w < 620 ? 2 : 4;
    for (var i = 0; i < count; i++) S.comets.push(spawnComet(true, i));
  }

  function spawnComet(initial, kindHint) {
    var fromLeft = Math.random() < 0.5;

    /* три вида: яркая комета, тусклый метеор, далёкий болид */
    var kind = kindHint === undefined ? Math.floor(rand(0, 3)) : kindHint % 3;
    var speed, width, bright, maxLife, trailLen, head, tailCol;

    if (kind === 0) {
      /* яркая комета с длинным газовым хвостом */
      speed = rand(0.75, 1.15);
      width = rand(1.6, 2.8);
      bright = rand(0.8, 1);
      maxLife = rand(11, 17) * 60;
      trailLen = 34;
      head = 26;
      tailCol = '200,222,255';
    } else if (kind === 1) {
      /* быстрый метеор — короткая искра */
      speed = rand(1.6, 2.5);
      width = rand(0.7, 1.3);
      bright = rand(0.4, 0.7);
      maxLife = rand(4, 7) * 60;
      trailLen = 14;
      head = 12;
      tailCol = '255,240,220';
    } else {
      /* далёкий медленный болид, тёплый */
      speed = rand(0.35, 0.6);
      width = rand(2.0, 3.2);
      bright = rand(0.3, 0.55);
      maxLife = rand(14, 20) * 60;
      trailLen = 42;
      head = 34;
      tailCol = '255,210,180';
    }

    return {
      x: initial ? rand(-0.2, 1.2) : (fromLeft ? -0.15 : 1.15),
      y: initial ? rand(-0.1, 0.6) : rand(-0.15, 0.35),
      vx: (fromLeft ? 1 : -1) * speed * rand(0.010, 0.019),
      vy: speed * rand(0.006, 0.013),
      kind: kind,
      head: head,
      tailCol: tailCol,
      trailLen: trailLen,
      life: 0,
      maxLife: maxLife,
      width: width,
      bright: bright,
      trail: []
    };
  }

  function buildStops() {
    S.stops = [];
    PLANETS.forEach(function (p, i) {
      var el = document.getElementById(p.id);
      if (!el) return;
      var rect = el.getBoundingClientRect();
      S.stops.push({ index: i, top: rect.top + global.scrollY, height: rect.height, planet: p });
    });
    S.stops.sort(function (a, b) { return a.top - b.top; });
  }

  /* Быстрый каркас: размеры, звёзды, туманности, Млечный путь.
     Планеты НЕ строятся — они грузятся по одной в следующих кадрах. */
  function resizeLite() {
    if (!S.cv) return;

    S.w = S.cv.clientWidth || global.innerWidth;
    S.h = S.cv.clientHeight || global.innerHeight;
    S.dpr = Math.min(global.devicePixelRatio || 1, S.w < 620 ? 1 : 1.5);
    S.cv.width = Math.floor(S.w * S.dpr);
    S.cv.height = Math.floor(S.h * S.dpr);
    S.ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);

    try { buildStars(); } catch (e) { console.error('stars', e); }
    try { buildComets(); } catch (e) { console.error('comets', e); }

    try {
      S.nebulae = [
        { cv: makeNebula(S.w < 620 ? 380 : 620, '120,90,220', '190,140,255', 'cloud'),    x: 0.16, y: 0.20, a: 0.62, drift: 0.012, rot: 0.004 },
        { cv: makeNebula(S.w < 620 ? 420 : 720, '210,140,90', '255,110,120', 'filament'), x: 0.80, y: 0.66, a: 0.46, drift: -0.018, rot: -0.003 },
        { cv: makeNebula(S.w < 620 ? 320 : 520, '90,150,210', '120,255,220', 'cloud'),    x: 0.54, y: 0.90, a: 0.40, drift: 0.010, rot: 0.005 }
      ];
    } catch (e) { console.error('nebulae', e); S.nebulae = []; }

    try { S.milky = makeMilkyWay(Math.round(S.w * 1.7), Math.round(S.h * 1.7)); }
    catch (e) { console.error('milky', e); }

    try { S.sparkBig = makeSpark(24, '255,255,255'); } catch (e) {}
    try { S.sparkMed = makeSpark(14, '214,226,255'); } catch (e) {}

    S.psize = S.w < 620
      ? Math.max(220, Math.round(Math.min(S.w, S.h) * 0.62))
      : Math.max(380, Math.min(860, Math.round(Math.max(S.w, S.h) * 0.80)));

    S.planets = [];
    S.ready = false;

    try { buildStops(); } catch (e) { console.error('stops', e); }
  }

  /* Планеты по одной за кадр: браузер успевает отдать кадр между расчётами. */
  function buildPlanetsProgressive() {
    var i = 0;

    function step() {
      if (i >= PLANETS.length) {
        S.ready = true;
        return;
      }
      try {
        S.planets[i] = makePlanetCached(S.psize, PLANETS[i], i);
      } catch (e) {
        console.error('planet ' + i, e);
      }
      i++;
      requestAnimationFrame(step);
    }

    /* rAF не работает в скрытой вкладке, поэтому шагаем таймером:
       0 мс внутри кадра, но гарантированно продвигается даже в фоне */
    setTimeout(step, 0);
  }
  function resize() {
    if (!S.cv) return;

    S.w = S.cv.clientWidth || global.innerWidth;
    S.h = S.cv.clientHeight || global.innerHeight;
    S.dpr = Math.min(global.devicePixelRatio || 1, S.w < 620 ? 1 : 1.5);
    S.cv.width = Math.floor(S.w * S.dpr);
    S.cv.height = Math.floor(S.h * S.dpr);
    S.ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);

    try { buildStars(); } catch (e) { console.error('buildStars', e); }
    try { buildComets(); } catch (e) { console.error('buildComets', e); }

    S.nebulae = [];
    try {
      S.nebulae = [
        { cv: makeNebula(620, '120,90,220', '190,140,255', 'cloud'),    x: 0.16, y: 0.20, a: 0.62, drift: 0.012, rot: 0.004 },
        { cv: makeNebula(720, '210,140,90', '255,110,120', 'filament'), x: 0.80, y: 0.66, a: 0.46, drift: -0.018, rot: -0.003 },
        { cv: makeNebula(520, '90,150,210', '120,255,220', 'cloud'),    x: 0.54, y: 0.90, a: 0.40, drift: 0.010, rot: 0.005 },
        { cv: makeNebula(640, '255,150,200', '150,120,255', 'ring'),    x: 0.62, y: 0.30, a: 0.30, drift: -0.014, rot: -0.004 },
        { cv: makeNebula(430, '255,200,120', '255,255,255', 'filament'),x: 0.32, y: 0.62, a: 0.26, drift: 0.016, rot: 0.006 }
      ];
    } catch (e) { console.error('nebulae', e); }

    try { S.milky = makeMilkyWay(Math.round(S.w * 1.7), Math.round(S.h * 1.7)); }
    catch (e) { console.error('milky', e); }

    var narrow = S.w < 620;
    var psize = narrow
      ? Math.max(220, Math.round(Math.min(S.w, S.h) * 0.62))
      : Math.max(380, Math.min(860, Math.round(Math.max(S.w, S.h) * 0.80)));
    S.psize = psize;

    S.planets = [];
    try {
      S.planets = PLANETS.map(function (p, i) { return makePlanetCached(psize, p, i); });
    } catch (e) { console.error('planets', e); }

    try { S.sparkBig = makeSpark(24, '255,255,255'); } catch (e) {}
    try { S.sparkMed = makeSpark(14, '214,226,255'); } catch (e) {}

    S.ready = true;
    try { buildStops(); } catch (e) { console.error('stops', e); }
  }
  function travel(y) {
    var center = y + S.h * 0.5;
    var idx = 0;
    for (var i = 0; i < S.stops.length; i++) {
      if (center >= S.stops[i].top) idx = i;
    }
    var cur = S.stops[idx];
    var next = S.stops[idx + 1] || null;
    if (cur && next) {
      var span = next.top - cur.top;
      var into = (center - cur.top) / (span || 1);
      var k = clamp((into - 0.55) / 0.45, 0, 1);
      return { from: idx, to: idx + 1, k: smooth(k) };
    }
    return { from: idx, to: idx, k: 0 };
  }

  /* ---------- КОМЕТЫ ---------- */
function stepComets(ctx, w, h, dt) {
    for (var i = 0; i < S.comets.length; i++) {
      var c = S.comets[i];
      c.life += dt;

      c.x += c.vx;
      c.y += c.vy;

      c.trail.push({ x: c.x * w, y: c.y * h, w: c.width });
      if (c.trail.length > c.trailLen) c.trail.shift();

      var cx = c.x * w;
      var cy = c.y * h;

      if (cx < -300 || cx > w + 300 || cy > h + 300 || c.life > c.maxLife) {
        S.comets[i] = spawnComet(false);
        continue;
      }

      /* хвост: два слоя — широкий туманный и тонкий яркий */
      if (c.trail.length > 2) {
        for (var k = 1; k < c.trail.length; k++) {
          var p0 = c.trail[k - 1];
          var p1 = c.trail[k];
          var f = k / c.trail.length;

          /* внешний газовый след */
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = 'rgba(' + c.tailCol + ',' + (f * f * 0.20 * c.bright).toFixed(3) + ')';
          ctx.lineWidth = c.width * f * 3.4;
          ctx.lineCap = 'round';
          ctx.stroke();

          /* внутреннее яркое ядро хвоста */
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = 'rgba(255,255,255,' + (f * f * f * 0.55 * c.bright).toFixed(3) + ')';
          ctx.lineWidth = Math.max(0.4, c.width * f * 0.9);
          ctx.stroke();
        }
      }

      /* голова — свечение по размеру типа */
      var hr = c.head;
      var gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, hr);
      gr.addColorStop(0, 'rgba(255,255,255,' + (0.98 * c.bright).toFixed(2) + ')');
      gr.addColorStop(0.18, 'rgba(' + c.tailCol + ',' + (0.62 * c.bright).toFixed(2) + ')');
      gr.addColorStop(0.55, 'rgba(' + c.tailCol + ',' + (0.16 * c.bright).toFixed(2) + ')');
      gr.addColorStop(1, 'rgba(' + c.tailCol + ',0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(cx, cy, hr, 0, Math.PI * 2);
      ctx.fill();

      /* крестик-блик у ярких комет */
      if (c.kind === 0) {
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.30 * c.bright).toFixed(2) + ')';
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(cx - hr * 0.8, cy); ctx.lineTo(cx + hr * 0.8, cy);
        ctx.moveTo(cx, cy - hr * 0.8); ctx.lineTo(cx, cy + hr * 0.8);
        ctx.stroke();
      }
    }
  }


  var lastDrawAt = 0;
  function draw(ts) {
    S.raf = requestAnimationFrame(draw);
    if (!S.on || !S.ready) return;

    var narrow = S.w < 620;
    if (narrow) {
      if (!ts) ts = (global.performance && performance.now) ? performance.now() : Date.now();
      if (ts - lastDrawAt < 31) return;
      lastDrawAt = ts;
    }
    S.t += narrow ? 0.032 : 0.016;
    S.mx += (S.tm - S.mx) * 0.04;
    S.my += (S.tmy - S.my) * 0.04;

    var ctx = S.ctx;
    var w = S.w, h = S.h, t = S.t, y = S.y;

    ctx.clearRect(0, 0, w, h);

    /* === МЛЕЧНЫЙ ПУТЬ === */
    var psx = (S.mx - 0.5) * 24;
    var psy = (S.my - 0.5) * 16 - y * 0.02;
    ctx.globalAlpha = 0.85;
    ctx.drawImage(S.milky, -S.milky.width * 0.5 + w / 2 + psx, -S.milky.height * 0.5 + h / 2 + psy);
    ctx.globalAlpha = 1;

/* === ТУМАННОСТИ: дышат, вращаются и плывут === */
    for (var n = 0; n < S.nebulae.length; n++) {
      var nb = S.nebulae[n];
      var breath = 0.84 + 0.16 * Math.sin(t * 0.19 + n * 1.9);
      var nbx = nb.x * w + (S.mx - 0.5) * (34 + n * 4) - y * nb.drift;
      var nby = nb.y * h + (S.my - 0.5) * (22 + n * 3) - y * nb.drift * 2.1 +
                Math.sin(t * 0.15 + n) * 14;

      ctx.save();
      ctx.globalAlpha = nb.a * breath;
      ctx.translate(nbx, nby);
      ctx.rotate(t * nb.rot + n * 0.7);
      ctx.drawImage(nb.cv, -nb.cv.width / 2, -nb.cv.height / 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

/* === ЗВЁЗДНАЯ ПЫЛЬ (дальний слой) === */
    if (S.dust) {
      for (var d = 0; d < S.dust.length; d++) {
        var du = S.dust[d];
        var duy = du.y * h - (y * 0.03) % h;
        duy = ((duy % h) + h) % h;
        ctx.beginPath();
        ctx.arc(du.x * w, duy, du.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(214,224,255,' + du.a.toFixed(3) + ')';
        ctx.fill();
      }
    }

    /* === ЗВЁЗДЫ === */
    var flow = y * 0.14;
    for (var i = 0; i < S.stars.length; i++) {
      var s = S.stars[i];
      var py = s.y * h - (flow * s.depth) % h;
      py = ((py % h) + h) % h;
      var spx = s.x * w + (S.mx - 0.5) * 34 * s.depth;

      var tw = 0.45 + 0.55 * Math.sin(t * s.tw + s.ph);
      var a = (0.20 + s.depth * 0.62) * tw;
      var col = s.col;

      /* ореол у части звёзд */
      if (s.halo) {
        ctx.globalAlpha = a * 0.34;
        ctx.drawImage(S.sparkMed, spx - s.r * 5, py - s.r * 5, s.r * 10, s.r * 10);
        ctx.globalAlpha = 1;
      }

      if (s.big) {
        /* крупные звёзды: свечение спрайтом + лучи */
        ctx.globalAlpha = a;
        ctx.drawImage(S.sparkBig, spx - 12, py - 12, 24, 24);
        ctx.globalAlpha = 1;

        /* четыре луча — основные и диагональные покороче */
        ctx.strokeStyle = 'rgba(' + col + ',' + (a * 0.45).toFixed(3) + ')';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(spx - 11, py); ctx.lineTo(spx + 11, py);
        ctx.moveTo(spx, py - 11); ctx.lineTo(spx, py + 11);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(' + col + ',' + (a * 0.20).toFixed(3) + ')';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(spx - 6, py - 6); ctx.lineTo(spx + 6, py + 6);
        ctx.moveTo(spx + 6, py - 6); ctx.lineTo(spx - 6, py + 6);
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(spx, py, s.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(' + col + ',' + a.toFixed(3) + ')';
      ctx.fill();
    }


    /* === КОМЕТЫ === */
    stepComets(ctx, w, h, 1);

    /* === ПЛАНЕТЫ === */
    var tr = travel(y);
    var gs = S.psize;

    function drawOne(i, prog, dir) {
      var st = S.stops[i];
      if (!st) return;
      var meta = st.planet;
      var canvas = S.planets[i];
      if (!canvas) return;

      /* на узком экране уводим планету выше и в сторону, чтобы не закрывала текст */
      var narrow = w < 620;
      var baseX = meta.side < 0 ? w * (narrow ? 0.06 : 0.14) : w * (narrow ? 0.94 : 0.86);
      var baseY = h * 0.52;

      var offX = -dir * meta.side * gs * 0.85 * prog;
      var offY = -prog * h * 0.9;
      var scale = 1 - prog * 0.35;
      var alpha = clamp(1 - prog * 1.15, 0, 1) * (narrow ? 0.55 : 1);

      var curX = baseX + offX + (S.mx - 0.5) * (narrow ? 12 : 40) * meta.dist;
      var curY = baseY + offY + (S.my - 0.5) * (narrow ? 8 : 26) * meta.dist;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(curX, curY);
      ctx.scale(scale, scale);

      /* вращение планеты вокруг оси — очень медленное, только масштабный сдвиг */
      ctx.drawImage(canvas, -gs / 2, -gs / 2, gs, gs);

      ctx.restore();
    }

    if (tr.k > 0) {
      drawOne(tr.from, tr.k, 1);
      drawOne(tr.to, tr.k - 1, -1);
    } else {
      drawOne(tr.from, 0, 1);
    }

    /* вуаль для читаемости текста */
    /* вуаль для читаемости — готовый спрайт, кэшируется по размеру */
    if (!S.veil || S.veilW !== w || S.veilH !== h) {
      var vc = document.createElement('canvas');
      vc.width = w; vc.height = h;
      var vg = vc.getContext('2d');
      var vrad = vg.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
      vrad.addColorStop(0, 'rgba(8,8,10,0.16)');
      vrad.addColorStop(1, 'rgba(8,8,10,0.62)');
      vg.fillStyle = vrad;
      vg.fillRect(0, 0, w, h);
      S.veil = vc;
      S.veilW = w;
      S.veilH = h;
    }
    ctx.drawImage(S.veil, 0, 0);
  }

  function init() {
    S.cv = document.getElementById('spaceBg');
    if (!S.cv) return;
    S.ctx = S.cv.getContext('2d');
    if (!S.ctx) { S.cv.style.display = 'none'; return; }

    global.addEventListener('mousemove', function (e) {
      S.tm = e.clientX / global.innerWidth;
      S.tmy = e.clientY / global.innerHeight;
    }, { passive: true });

    var rt = null;
    global.addEventListener('resize', function () {
      /* на телефоне адресная строка меняет только высоту — сцену не пересобираем */
      if (S.w && S.w < 620) {
        var nw = S.cv.clientWidth || global.innerWidth;
        if (Math.abs(nw - S.w) < 8) return;
      }
      clearTimeout(rt);
      rt = setTimeout(resize, 220);
    }, { passive: true });

    document.addEventListener('visibilitychange', function () { S.on = !document.hidden; });

    /* Сборка планет тяжёлая, поэтому разбита по кадрам:
       сначала каркас фона и звёзды, затем по одной планете за кадр.
       Так телефон не зависает на 2-3 секунды белым экраном. */
    function boot() {
      try {
        resizeLite();
        draw();
        buildPlanetsProgressive();
      } catch (e) {
        console.error('Space boot failed:', e);
      }
    }

    /* на файле и в фоне rAF может не сработать — страхуемся таймером */
    var booted = false;
    function bootOnce() {
      if (booted) return;
      booted = true;
      boot();
    }
    requestAnimationFrame(bootOnce);
    setTimeout(bootOnce, 120);
  }

  global.Space = {
    init: init,
    setScroll: function (y) { S.y = y; },
    refresh: buildStops,
    resize: resize,
    boot: function () { resizeLite(); draw(); buildPlanetsProgressive(); },
    debug: function () { return { w: S.w, h: S.h, ready: S.ready, canvasW: S.cv ? S.cv.width : 0, planets: S.planets.length }; }
  };
})(window);
