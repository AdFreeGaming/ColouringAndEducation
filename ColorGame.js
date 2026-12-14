/* Shared colour-by-number engine. Each picture page calls ColorGame.start({...}). */
(function () {
  'use strict';

  function ell(cx, cy, rx, ry, rot) {
    return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '"' + (rot ? ' transform="rotate(' + rot + ' ' + cx + ' ' + cy + ')"' : '') + '/>';
  }
  function path(d) { return '<path d="' + d + '"/>'; }
  function rect(x, y, w, h) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"/>'; }
  function circleD(cx, cy, r) { return 'M' + (cx - r) + ',' + cy + ' a' + r + ',' + r + ' 0 1,0 ' + (2 * r) + ',0 a' + r + ',' + r + ' 0 1,0 ' + (-2 * r) + ',0 Z'; }
  // A sun: a circle with n separate rays, as one shape
  function sun(cx, cy, r, r1, r2, n, w) {
    var d = circleD(cx, cy, r);
    for (var i = 0; i < n; i++) {
      var a = i * 2 * Math.PI / n + 0.3, c = Math.cos(a), s = Math.sin(a), px = -s * w / 2, py = c * w / 2;
      var p = [[cx + c * r1 + px, cy + s * r1 + py], [cx + c * r2 + px, cy + s * r2 + py], [cx + c * r2 - px, cy + s * r2 - py], [cx + c * r1 - px, cy + s * r1 - py]];
      d += ' M' + p.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' L') + ' Z';
    }
    return path(d);
  }

  var BODY = "\n\n<header>\n  <a class=\"round\" href=\"index.html\" title=\"Back to all games\" aria-label=\"Back to all games\">🏠</a>\n  <h1>🎨 __TITLE__</h1>\n  <button class=\"round\" id=\"soundBtn\" title=\"Sound on / off\" aria-label=\"Sound on or off\">🔊</button>\n</header>\n\n<div class=\"app\">\n  <div class=\"panel palette\" id=\"palette\" aria-label=\"Colours\"></div>\n\n  <div class=\"panel stage\">\n    <svg id=\"art\" viewBox=\"0 0 1520 1320\" preserveAspectRatio=\"xMidYMid meet\" role=\"img\" aria-label=\"Colouring picture\"></svg>\n    <div class=\"tip\" id=\"tip\">Pick a colour, then tap a shape with the same number</div>\n    <div class=\"zoom\">\n      <button class=\"round\" id=\"zin\" aria-label=\"Zoom in\">＋</button>\n      <button class=\"round\" id=\"zout\" aria-label=\"Zoom out\">－</button>\n      <button class=\"round\" id=\"zfit\" aria-label=\"Show whole picture\">⤢</button>\n    </div>\n  </div>\n\n  <div class=\"panel side\">\n    <h2>Copy this picture</h2>\n    <div class=\"refBox\" id=\"refBox\">\n      <svg id=\"ref\" viewBox=\"0 0 1520 1320\" aria-label=\"Finished picture to copy\"></svg>\n      <div class=\"photo\" id=\"photo\"></div>\n    </div>\n    <div class=\"grow\">\n      <button class=\"small\" id=\"photoBtn\">📷 See the real painting</button>\n      <div id=\"count\">0 / 0</div>\n      <div class=\"bar\"><i id=\"barFill\"></i></div>\n      <button class=\"small\" id=\"resetBtn\">🧽 Start again</button>\n    </div>\n  </div>\n</div>\n\n<div id=\"party\">\n  <div class=\"banner\">\n    <span class=\"dino\">__EMOJI__</span>\n    <h2>🎉 Party time! 🎉</h2>\n    <p>__PARTY__</p>\n    <button class=\"big alt\" id=\"partyLook\">👀 See my picture</button>\n    <button class=\"big\" id=\"partyAgain\">🔁 Colour again</button>\n  </div>\n</div>\n\n";

  function start(CFG) {
    var W = CFG.w, H = CFG.h, COLORS = [null].concat(CFG.colors), REGIONS = CFG.regions, DECO = CFG.deco || '';
    var STORE_KEY = CFG.key + '.fills';
    document.title = CFG.title;
    document.body.innerHTML = BODY.replace('🎨 __TITLE__', CFG.emoji + ' ' + CFG.title).replace('__EMOJI__', CFG.emoji).replace('__PARTY__', CFG.party);

    function setup() {
      art.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      ref.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      $('refBox').style.aspectRatio = W + ' / ' + H;
      // show only the cropped part [x0, y0, x1, y1] (fractions) of the photo
      var c = CFG.crop || [0, 0, 1, 1], fw = c[2] - c[0], fh = c[3] - c[1], ph = $('photo');
      ph.style.backgroundSize = (100 / fw) + '% ' + (100 / fh) + '%';
      ph.style.backgroundPosition = (fw < 1 ? 100 * c[0] / (1 - fw) : 0) + '% ' + (fh < 1 ? 100 * c[1] / (1 - fh) : 0) + '%';
    }

  function $(id) { return document.getElementById(id); }
  var art = $('art'), ref = $('ref');
  setup();

  /* ---------- build picture ---------- */
  var html = '', labels = '', refHtml = '';
  REGIONS.forEach(function (r, i) {
    html += '<g class="r" data-i="' + i + '" fill="#ffffff">' + r.s + '</g>';
    refHtml += '<g class="r" fill="' + COLORS[r.n].c + '">' + r.s + '</g>';
    r.l.forEach(function (p) {
      labels += '<text class="lab" data-i="' + i + '" data-n="' + r.n + '" x="' + p[0] + '" y="' + p[1] + '" font-size="' + p[2] + '">' + r.n + '</text>';
    });
  });
  art.innerHTML = html + DECO + labels;
  ref.innerHTML = refHtml + DECO;
  var regionEls = art.querySelectorAll('.r'), labelEls = art.querySelectorAll('.lab');

  /* ---------- state ---------- */
  var fills, current = 1, soundOn = true, partied = false;
  try { fills = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) {}
  if (!Array.isArray(fills) || fills.length !== REGIONS.length) fills = REGIONS.map(function () { return 0; });
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(fills)); } catch (e) {} }

  /* ---------- sound ---------- */
  var ctx = null;
  function tone(freq, t, dur, type, vol) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  function sfx(notes, gap, type, vol) {
    if (!soundOn) return;
    try {
      if (!ctx) { var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ctx = new AC(); }
      if (ctx.state === 'suspended') ctx.resume();
      var t = ctx.currentTime + 0.01;
      notes.forEach(function (n, i) { tone(440 * Math.pow(2, (n - 69) / 12), t + i * gap, 0.28, type || 'sine', vol || 0.25); });
    } catch (e) {}
  }
  var sound = {
    pick:  function () { sfx([67], 0, 'sine', 0.18); },
    plop:  function () { sfx([55, 50], 0.06, 'sine', 0.22); },
    right: function () { sfx([76, 84], 0.08, 'triangle', 0.28); },
    party: function () { sfx([72, 72, 76, 79, 76, 79, 84, 88, 84, 88, 91], 0.13, 'triangle', 0.32); }
  };
  $('soundBtn').addEventListener('click', function () { soundOn = !soundOn; this.textContent = soundOn ? '🔊' : '🔇'; sound.pick(); });

  /* ---------- palette ---------- */
  var pal = $('palette');
  pal.innerHTML = '<h2>Colours</h2>';
  var swatches = [];
  function addSwatch(n) {
    var b = document.createElement('button');
    b.className = 'sw' + (n > 9 ? ' two' : '');
    if (n) { b.textContent = n; b.style.background = COLORS[n].c; b.style.color = COLORS[n].t; b.setAttribute('aria-label', 'Colour ' + n + ', ' + COLORS[n].name); }
    else { b.textContent = '🧽'; b.style.background = '#fff'; b.setAttribute('aria-label', 'Eraser'); }
    b.addEventListener('click', function () { select(n); sound.pick(); });
    pal.appendChild(b); swatches[n] = b;
  }
  for (var n = 1; n < COLORS.length; n++) addSwatch(n);
  addSwatch(0);
  var nowEl = document.createElement('div'); nowEl.className = 'now'; pal.appendChild(nowEl);

  function select(n) {
    current = n;
    swatches.forEach(function (b, i) { b.classList.toggle('sel', i === n); });
    nowEl.textContent = n ? n + ' = ' + COLORS[n].name : 'Eraser';
    for (var i = 0; i < labelEls.length; i++) labelEls[i].classList.toggle('hot', n > 0 && +labelEls[i].dataset.n === n);
  }

  /* ---------- painting ---------- */
  function paintAll() {
    var right = 0, left = [];
    REGIONS.forEach(function (r, i) {
      regionEls[i].setAttribute('fill', fills[i] ? COLORS[fills[i]].c : '#ffffff');
      if (fills[i] === r.n) right++; else left[r.n] = true;
    });
    for (var k = 0; k < labelEls.length; k++) {
      var i = +labelEls[k].dataset.i;
      labelEls[k].classList.toggle('ok', fills[i] === REGIONS[i].n);
    }
    for (var n = 1; n < COLORS.length; n++) swatches[n].classList.toggle('done', !left[n]);
    $('count').textContent = right + ' / ' + REGIONS.length + ' right';
    $('barFill').style.width = (100 * right / REGIONS.length) + '%';
    return right === REGIONS.length;
  }
  function fillRegion(i) {
    if (fills[i] === current) return;
    fills[i] = current; save();
    var all = paintAll();
    $('tip').style.display = 'none';
    if (current && current === REGIONS[i].n) sound.right(); else sound.plop();
    if (all && !partied) party();
    if (!all) partied = false;
  }

  /* ---------- zoom and pan (changes the SVG viewBox) ---------- */
  var vb = { x: 0, y: 0, w: W, h: H }, MAXZ = 8;
  function applyVB() {
    vb.w = Math.min(W, Math.max(W / MAXZ, vb.w)); vb.h = vb.w * H / W;
    vb.x = Math.min(W - vb.w, Math.max(0, vb.x)); vb.y = Math.min(H - vb.h, Math.max(0, vb.y));
    art.setAttribute('viewBox', vb.x + ' ' + vb.y + ' ' + vb.w + ' ' + vb.h);
  }
  function toSvg(cx, cy) {
    var m = art.getScreenCTM();
    return { x: (cx - m.e) / m.a, y: (cy - m.f) / m.d, scale: m.a };
  }
  function zoomAt(cx, cy, factor) {
    var p = toSvg(cx, cy), nw = Math.min(W, Math.max(W / MAXZ, vb.w / factor)), k = nw / vb.w;
    vb.x = p.x - (p.x - vb.x) * k; vb.y = p.y - (p.y - vb.y) * k; vb.w = nw;
    applyVB();
  }
  function zoomCentre(f) { var r = art.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, f); }
  $('zin').addEventListener('click', function () { zoomCentre(1.5); });
  $('zout').addEventListener('click', function () { zoomCentre(1 / 1.5); });
  $('zfit').addEventListener('click', function () { vb = { x: 0, y: 0, w: W, h: H }; applyVB(); });
  art.addEventListener('wheel', function (e) { e.preventDefault(); zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.2 : 1 / 1.2); }, { passive: false });

  var pts = {}, moved = false, downTarget = null, pinch = null;
  function ptList() { return Object.keys(pts).map(function (k) { return pts[k]; }); }
  function pinchInfo() {
    var a = ptList();
    return { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), cx: (a[0].x + a[1].x) / 2, cy: (a[0].y + a[1].y) / 2 };
  }
  art.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pts[e.pointerId] = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY };
    var count = ptList().length;
    if (count === 1) { moved = false; downTarget = e.target; }
    else { moved = true; pinch = count === 2 ? pinchInfo() : null; }
    try { art.setPointerCapture(e.pointerId); } catch (err) {}
  });
  art.addEventListener('pointermove', function (e) {
    var p = pts[e.pointerId]; if (!p) return;
    var count = ptList().length;
    if (count === 1) {
      if (!moved && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 10) moved = true;
      if (moved) {
        var s = art.getScreenCTM().a;
        vb.x -= (e.clientX - p.x) / s; vb.y -= (e.clientY - p.y) / s; applyVB();
      }
      p.x = e.clientX; p.y = e.clientY;
    } else if (count === 2 && pinch) {
      p.x = e.clientX; p.y = e.clientY;
      var now = pinchInfo(), s2 = art.getScreenCTM().a;
      vb.x -= (now.cx - pinch.cx) / s2; vb.y -= (now.cy - pinch.cy) / s2;
      if (pinch.d > 0) zoomAt(now.cx, now.cy, now.d / pinch.d); else applyVB();
      pinch = now;
    }
  });
  function pointerEnd(e) {
    if (!pts[e.pointerId]) return;
    var count = ptList().length;
    delete pts[e.pointerId];
    if (e.type === 'pointerup' && count === 1 && !moved && downTarget) {
      var g = downTarget.closest ? downTarget.closest('.r') : null;
      if (g && art.contains(g)) fillRegion(+g.dataset.i);
    }
    pinch = null;
    if (ptList().length === 0) downTarget = null;
  }
  art.addEventListener('pointerup', pointerEnd);
  art.addEventListener('pointercancel', pointerEnd);
  // stop Safari's own page pinch-zoom so only the picture zooms
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (t) { document.addEventListener(t, function (e) { e.preventDefault(); }); });

  /* ---------- side panel ---------- */
  $('photoBtn').addEventListener('click', function () {
    var box = $('refBox'), on = !box.classList.contains('showPhoto');
    if (on) $('photo').style.backgroundImage = 'url("' + CFG.photo + '")';
    box.classList.toggle('showPhoto', on);
    this.textContent = on ? '🎨 See the colour guide' : '📷 See the real painting';
    sound.pick();
  });
  function reset() {
    fills = REGIONS.map(function () { return 0; }); save(); partied = false;
    vb = { x: 0, y: 0, w: W, h: H }; applyVB(); paintAll(); endParty();
  }
  var resetArmed = 0;
  $('resetBtn').addEventListener('click', function () {
    var btn = this;
    if (Date.now() - resetArmed < 3000) { resetArmed = 0; btn.textContent = '🧽 Start again'; reset(); sound.plop(); return; }
    resetArmed = Date.now(); btn.textContent = 'Tap again to clear!';
    setTimeout(function () { if (resetArmed && Date.now() - resetArmed >= 2900) { resetArmed = 0; btn.textContent = '🧽 Start again'; } }, 3000);
  });

  /* ---------- party ---------- */
  var partyEl = $('party');
  function party() {
    partied = true;
    vb = { x: 0, y: 0, w: W, h: H }; applyVB();
    var bits = ['#e63946', '#f3722c', '#f2c230', '#52c41a', '#2f9bd8', '#5e60ce', '#d6409f'];
    var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!calm) {
      for (var i = 0; i < 90; i++) {
        var c = document.createElement('i'); c.className = 'conf';
        c.style.left = (Math.random() * 100) + 'vw'; c.style.background = bits[i % bits.length];
        c.style.setProperty('--x', (Math.random() * 200 - 100) + 'px');
        c.style.setProperty('--t', (2 + Math.random() * 2.5) + 's');
        c.style.setProperty('--d', (-Math.random() * 4) + 's');
        partyEl.appendChild(c);
      }
      ['🎈', '🎈', '🎉', '🎈', '⭐', '🎈', '🎂', '🎈'].forEach(function (b, k) {
        var s = document.createElement('span'); s.className = 'balloon'; s.textContent = b;
        s.style.left = (5 + k * 12) + 'vw';
        s.style.setProperty('--x', (Math.random() * 80 - 40) + 'px');
        s.style.setProperty('--t', (4 + Math.random() * 3) + 's');
        s.style.setProperty('--d', (Math.random() * 2.5) + 's');
        partyEl.appendChild(s);
      });
    }
    art.classList.add('dance');
    partyEl.classList.add('on');
    sound.party();
    setTimeout(function () { if (partyEl.classList.contains('on')) sound.party(); }, 1900);
  }
  function endParty() {
    partyEl.classList.remove('on'); art.classList.remove('dance');
    Array.prototype.slice.call(partyEl.querySelectorAll('.conf, .balloon')).forEach(function (x) { x.remove(); });
  }
  $('partyLook').addEventListener('click', endParty);
  $('partyAgain').addEventListener('click', reset);

  select(1);
  if (paintAll()) partied = true; // already finished on an earlier visit: no surprise party on load
  }

  window.ColorGame = { ell: ell, path: path, rect: rect, circleD: circleD, sun: sun, start: start };
})();
