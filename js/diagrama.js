(function () {
  "use strict";
  var hv = document.querySelector(".hero-visual");
  if (!hv) return;
  var NS = "http://www.w3.org/2000/svg";
  var doc = document.body;
  doc.classList.add("has-diagram");
  var rm = window.matchMedia("(prefers-reduced-motion: reduce)");
  var svg = null, paths = [], syms = [], Ys = 0, Yt = 0, running = false, built = false;

  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function el(n, a, p) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; }
  function clamp(x, a, b) { return Math.min(b, Math.max(a, x)); }

  // Símbolos de plano eléctrico (centrados en 0,0, línea horizontal; se rotan si el tramo es vertical)
  var SYM = {
    sw:  function (g) { el("circle", { r: 4.5 }, g); el("path", { d: "M3 -3 L11 -11" }, g); },
    tom: function (g) { el("circle", { r: 6.5 }, g); el("path", { d: "M-6.5 0H6.5" }, g); },
    lum: function (g) { el("circle", { r: 7.5 }, g); el("path", { d: "M-5.3 -5.3L5.3 5.3M5.3 -5.3L-5.3 5.3" }, g); },
    brk: function (g) { el("rect", { x: -9, y: -5, width: 18, height: 10 }, g); el("path", { d: "M-4 6.5L4 -6.5" }, g); },
    fus: function (g) { el("rect", { x: -10, y: -3.5, width: 20, height: 7 }, g); el("path", { d: "M-10 0H10" }, g); },
    trf: function (g) { el("circle", { cx: -5.5, r: 7 }, g); el("circle", { cx: 5.5, r: 7 }, g); },
    mot: function (g) { el("circle", { r: 9 }, g); },
    gen: function (g) { el("circle", { r: 9 }, g); },
    med: function (g) { el("circle", { r: 9 }, g); },
    ups: function (g) { el("rect", { x: -15, y: -8, width: 30, height: 16 }, g); },
    res: function (g) { g.setAttribute("style", "fill:none"); el("path", { d: "M-13 0L-10 -5L-4 5L2 -5L8 5L11 0H13" }, g); },
    cap: function (g) { el("path", { d: "M-2.5 -8V8M2.5 -8V8" }, g); },
    pnl: function (g) { el("rect", { x: -16, y: -11, width: 32, height: 22 }, g); el("path", { d: "M-8 -11V11M0 -11V11M8 -11V11" }, g); },
    gnd: function (g) { g.setAttribute("style", "fill:none"); el("path", { d: "M0 -10V0M-9 0H9M-6 4H6M-3 8H3" }, g); }
  };
  var LABEL = { mot: "M", gen: "G", med: "Wh", ups: "UPS" };
  var TAGS = ["Q1", "Q2", "Q3", "Q4", "TP-1", "TP-2", "C1", "C2", "C3", "C4", "C5", "T1"];

  // ---- Zonas ocupadas (texto, botones, imágenes): el diagrama nunca pasa por detrás de ellas ----
  var RB = [], BK = 160;
  function collect() {
    RB = []; var top = window.pageYOffset, left = window.pageXOffset;
    function push(r, pad) {
      if (r.width < 1 || r.height < 1) return;
      var o = { x1: r.left + left - pad, x2: r.right + left + pad, y1: r.top + top - pad * .7, y2: r.bottom + top + pad * .7 };
      RB.push(o);
    }
    var skip = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1 };
    var tw = document.createTreeWalker(doc, NodeFilter.SHOW_TEXT, { acceptNode: function (n) {
      if (!n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      var p = n.parentElement; if (!p || skip[p.tagName] || p.closest("#dg, .wa-float, .site-header, .topbar, .site-footer")) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT; } });
    var rg = document.createRange(), n;
    while ((n = tw.nextNode())) { rg.selectNodeContents(n); var rs = rg.getClientRects(); for (var i = 0; i < rs.length; i++) push(rs[i], 8); }
    [].forEach.call(doc.querySelectorAll("main img, main .btn, main button, main input, main select, main textarea, main .chip, main .hero-visual, .hero-visual, main a, main li, main .signal, main summary"), function (e) { push(e.getBoundingClientRect(), 6); });
    RB.forEach(function (r) { r.b0 = Math.floor(r.y1 / BK); r.b1 = Math.floor(r.y2 / BK); });
    bucket = {};
    RB.forEach(function (r) { for (var k = r.b0; k <= r.b1; k++) (bucket[k] = bucket[k] || []).push(r); });
  }
  var bucket = {};
  function hit(x, y, pad) {
    var L = bucket[Math.floor(y / BK)]; if (!L) return false;
    for (var i = 0; i < L.length; i++) { var r = L[i]; if (x >= r.x1 - pad && x <= r.x2 + pad && y >= r.y1 - pad && y <= r.y2 + pad) return true; }
    return false;
  }
  // longitud libre desde (x,y) en dirección (dx,dy) hasta max
  function freeLen(x, y, dx, dy, max, pad) {
    var d = 0; pad = pad || 0;
    while (d < max) { if (hit(x + dx * d, y + dy * d, pad)) break; d += 4; }
    return Math.max(0, d - 8);
  }
  function freeBox(x, y, h, pad) { return !(hit(x - h, y - h, pad) || hit(x + h, y - h, pad) || hit(x - h, y + h, pad) || hit(x + h, y + h, pad) || hit(x, y, pad)); }

  function build() {
    if (svg) svg.remove();
    paths = []; syms = [];
    collect();
    var W = doc.offsetWidth, H = doc.offsetHeight;
    svg = el("svg", { id: "dg", "aria-hidden": "true", focusable: "false", viewBox: "0 0 " + W + " " + H, preserveAspectRatio: "none" });
    doc.insertBefore(svg, doc.firstChild);
    var grp = el("g", { "class": "grp" }, svg);
    var R = rng(11), rr = function (a, b) { return a + (b - a) * R(); };
    var hr = hv.getBoundingClientRect(), top = window.pageYOffset;
    var mobile = W < 700;
    var sx = hr.left + hr.width * (mobile ? 0.5 : 0.72), sy = hr.bottom + top - 1;
    var m = mobile ? 10 : (W > 1300 ? 30 : 20);
    var xL = m, xR = W - m;
    var heroEl = document.getElementById("hero");
    var heroBottom = heroEl ? heroEl.getBoundingClientRect().bottom + top : sy + 80;
    // barra horizontal: primera altura libre bajo la imagen, hacia ambos lados
    var busY = sy + 30;
    for (var yy = sy + 14; yy < heroBottom - 6; yy += 4) {
      if (freeLen(sx, yy, 1, 0, xR - sx, 2) >= xR - sx - 10) { busY = yy; break; }
    }
    var foot = document.querySelector(".site-footer");
    var yEnd = (foot ? foot.getBoundingClientRect().top + top : H) - 70;
    var tagN = 0;

    function addPath(pts, y0, k) {
      var d = "M" + pts.map(function (p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join("L");
      var p = el("path", { d: d, "class": "ln" }, grp);
      var len = 0, cum = [0];
      for (var i = 1; i < pts.length; i++) { len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); cum.push(len); }
      p.style.strokeDasharray = len; p.style.strokeDashoffset = len;
      var o = { el: p, len: len, y0: y0, k: k, pts: pts, cum: cum, drawn: -1 };
      paths.push(o); return o;
    }
    function at(o, dist) {
      for (var i = 1; i < o.pts.length; i++) if (o.cum[i] >= dist) {
        var a = o.pts[i - 1], b = o.pts[i], t = (dist - o.cum[i - 1]) / ((o.cum[i] - o.cum[i - 1]) || 1);
        return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, ang: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI };
      }
      var e = o.pts[o.pts.length - 1]; return { x: e[0], y: e[1], ang: 0 };
    }
    function addSym(o, dist, type, opts) {
      opts = opts || {};
      var pt = at(o, dist);
      var hw = (type === "ups" || type === "pnl") ? 18 : 12;
      if (!freeBox(pt.x, pt.y, hw, 2)) return false;
      var g = el("g", { "class": "sym" }, grp);
      var ang = opts.ang != null ? opts.ang : (Math.abs(pt.ang) === 90 ? 90 : (Math.abs(pt.ang) === 180 ? 0 : pt.ang));
      if (type === "gnd") ang = 0;
      g.setAttribute("transform", "translate(" + pt.x.toFixed(1) + " " + pt.y.toFixed(1) + ") rotate(" + ang + ")");
      SYM[type](g);
      if (LABEL[type]) { var t = el("text", { x: 0, y: 3.5, "text-anchor": "middle", transform: "rotate(" + (-ang) + ")" }, g); t.textContent = LABEL[type]; t.style.fontSize = type === "ups" ? "9px" : "10px"; }
      if (opts.tag) {
        var tx = opts.tx != null ? opts.tx : 0, ty = opts.ty != null ? opts.ty : -14;
        var gx = pt.x + (ang === 90 ? -ty : tx), gy = pt.y + (ang === 90 ? tx : ty);
        if (freeBox(gx, gy, 8, 0)) { var tg = el("text", { x: tx, y: ty, "text-anchor": "middle", transform: "rotate(" + (-ang) + ")" }, g); tg.textContent = TAGS[tagN++ % TAGS.length]; }
      }
      syms.push({ g: g, path: o, dist: dist, on: false });
      return true;
    }
    function dot(o, dist) {
      var pt = at(o, dist);
      var c = el("circle", { cx: pt.x, cy: pt.y, r: 3, "class": "dot sym" }, grp);
      syms.push({ g: c, path: o, dist: dist, on: false });
    }
    var endSet = ["lum", "tom", "mot", "ups", "med", "gen", "res", "trf"];
    function pick(a) { return a[Math.floor(R() * a.length)]; }

    // Origen: sale de la imagen del tablero y se divide en dos barras
    var stub = addPath([[sx, sy], [sx, busY]], sy - 140, Math.max(10, busY - sy) / 160);
    var busR = addPath([[sx, busY], [xR, busY]], sy - 120, Math.abs(xR - sx) / 380);
    dot(stub, Math.max(4, busY - sy));
    [[xR, -1, busR]].forEach(function (cfg, side) {
      var xT = cfg[0], dir = cfg[1];
      var tEnd = busY + freeLen(xT, busY, 0, 1, yEnd - busY, 3) ;
      if (tEnd < yEnd - 40) tEnd = yEnd; // el tronco va por el margen: se admite
      var trunk = addPath([[xT, busY], [xT, yEnd]], busY - 40, 1);
      addSym(trunk, yEnd - busY, "gnd", { ang: 0 });
      addSym(cfg[2], Math.abs(xT - sx) * 0.55, side ? "brk" : "fus", { tag: true });
      var y = busY + rr(220, 360) + side * 140;
      while (y < yEnd - 200) {
        // buscar una altura libre cercana para el ramal
        var yy2 = null, lenFree = 0;
        for (var off = 0; off <= 150; off += 6) {
          var cand = [y + off, y - off];
          for (var ci = 0; ci < 2; ci++) {
            var yc = cand[ci]; if (yc < busY + 80 || yc > yEnd - 120) continue;
            var f = freeLen(xT, yc, dir, 0, W * (mobile ? .4 : .26), 2);
            if (f >= (mobile ? 36 : 70)) { yy2 = yc; lenFree = f; break; }
          }
          if (yy2 != null) break;
        }
        if (yy2 == null) { y += 170; continue; }
        var yb = yy2;
        var l1 = Math.min(lenFree, W * (mobile ? rr(.2, .4) : rr(.1, .22)));
        var x1 = xT + dir * l1, pts = [[xT, yb], [x1, yb]];
        var endX = x1, endY = yb;
        if (!mobile && R() < .6 && lenFree >= l1) {
          var sgn = R() < .5 ? -1 : 1, vf = freeLen(x1, yb, 0, sgn, 110, 2);
          if (vf < 40) { sgn = -sgn; vf = freeLen(x1, yb, 0, sgn, 110, 2); }
          if (vf >= 40) {
            var vy = sgn * Math.min(vf, rr(46, 110)), hy = yb + vy;
            var hf = freeLen(x1, hy, dir, 0, W * .16, 2);
            if (hf >= 40) { endX = x1 + dir * Math.min(hf, W * rr(.06, .16)); endY = hy; pts.push([x1, hy], [endX, hy]); }
          }
        }
        var br = addPath(pts, yb - 60, Math.abs(l1) / 260 + 0.3);
        dot(trunk, yb - busY);
        addSym(br, l1 * 0.5, pick(["brk", "fus", "sw", "cap", "res"]), { tag: R() < .7 });
        addSym(br, br.len, pick(endSet), { tag: R() < .5, ty: -17 });
        if (R() < .6) {
          var tx0 = xT + dir * l1 * rr(.55, .9), sg = R() < .5 ? -1 : 1, vf2 = freeLen(tx0, yb, 0, sg, 110, 4);
          if (vf2 < 40) { sg = -sg; vf2 = freeLen(tx0, yb, 0, sg, 110, 4); }
          if (vf2 >= 40) {
            var sub = addPath([[tx0, yb], [tx0, yb + sg * Math.min(vf2, rr(50, 110))]], yb + 30, 0.4);
            dot(br, Math.abs(tx0 - xT));
            addSym(sub, sub.len, pick(["lum", "tom", "sw", "lum"]), {});
          }
        }
        y = yb + rr(330, 520);
        var ym = y - 170;
        if (ym < yEnd - 150) addSym(trunk, ym - busY, pick(["brk", "fus", "med", "cap"]), { tag: !mobile && R() < .6, tx: dir > 0 ? 24 : -24, ty: 4 });
      }
    });
    built = true;
    update(true);
  }

  function update(force) {
    var Y = Ys + window.innerHeight * 0.86;
    var full = rm.matches;
    paths.forEach(function (o) {
      var d = full ? o.len : clamp((Y - o.y0) * o.k, 0, o.len);
      if (!force && Math.abs(d - o.drawn) < 0.5) return;
      o.drawn = d; o.el.style.strokeDashoffset = (o.len - d).toFixed(1);
    });
    syms.forEach(function (s) {
      var on = s.path.drawn >= s.dist - 1;
      if (on !== s.on) { s.on = on; s.g.classList.toggle("on", on); }
    });
  }

  function loop() {
    var target = window.pageYOffset;
    Ys += (target - Ys) * 0.16;
    if (Math.abs(target - Ys) < 0.5) Ys = target;
    update(false);
    if (Ys !== target) requestAnimationFrame(loop); else running = false;
  }
  function onScroll() { if (rm.matches) return; if (!running) { running = true; requestAnimationFrame(loop); } }

  function init() { Ys = window.pageYOffset; build(); }
  window.addEventListener("scroll", onScroll, { passive: true });
  var rt; window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { Ys = window.pageYOffset; build(); }, 200); });
  window.addEventListener("load", function () { setTimeout(init, 50); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (built) { Ys = window.pageYOffset; build(); } });
  if (document.readyState === "complete") init();
  // Reconstruir si la altura de la página cambia (imágenes, acordeones)
  if ("ResizeObserver" in window) { var lastH = 0, ro = new ResizeObserver(function () { var h = doc.offsetHeight; if (built && Math.abs(h - lastH) > 40) { lastH = h; clearTimeout(rt); rt = setTimeout(function () { Ys = window.pageYOffset; build(); }, 250); } }); ro.observe(doc); }
})();
