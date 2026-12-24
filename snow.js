/* 全屏飘雪 + 紫色主题启动标记
 * 1) 早于引擎加载，先把「紫晶星夜」的 class 打上，避免刷新时先绿后紫
 * 2) 一层 2D canvas 画飘雪，插在 #scene 之后（在场景之上、界面之下）
 *    手机上自动减量；页面隐藏时停帧；系统开启「减少动态效果」时不动
 */
(function () {
  "use strict";

  var VIOLET = "sg-violet";
  try {
    if (localStorage.getItem("sg-pick-theme") === "violet") {
      document.documentElement.classList.add(VIOLET);
    }
  } catch (e) {}
  window.__sgSetViolet = function (on) {
    document.documentElement.classList.toggle(VIOLET, !!on);
  };

  var reduce = false;
  try {
    reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) {}

  var canvas = null;
  var ctx = null;
  var W = 0;
  var H = 0;
  var flakes = [];
  var sprite = null;
  var raf = 0;
  var last = 0;
  var enabled = true;

  function makeSprite() {
    var s = document.createElement("canvas");
    s.width = 32;
    s.height = 32;
    var c = s.getContext("2d");
    var g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.42, "rgba(255,255,255,.72)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.beginPath();
    c.arc(16, 16, 16, 0, Math.PI * 2);
    c.fill();
    return s;
  }

  function seed() {
    var n = Math.round(Math.min(170, Math.max(30, (W * H) / 9000)));
    flakes = [];
    for (var i = 0; i < n; i++) {
      var depth = Math.pow(Math.random(), 0.85);
      flakes.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: 1 + depth * 3.2,
        vy: 14 + depth * 40 + Math.random() * 10,
        vx: -7 + Math.random() * 14,
        sw: 6 + Math.random() * 18,
        ph: Math.random() * Math.PI * 2,
        a: 0.34 + depth * 0.5
      });
    }
  }

  function resize() {
    if (!canvas) { return; }
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
  }

  function draw(t) {
    var dt = last ? Math.min(60, t - last) / 1000 : 0.016;
    last = t;
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.y += f.vy * dt;
      f.x += (f.vx + Math.sin(t / 1400 + f.ph) * f.sw) * dt;
      if (f.y - f.r > H) { f.y = -f.r * 2; f.x = Math.random() * W; }
      if (f.x < -f.r * 2) { f.x = W + f.r; }
      if (f.x > W + f.r * 2) { f.x = -f.r; }
      ctx.globalAlpha = f.a;
      var d = f.r * 2;
      ctx.drawImage(sprite, f.x - f.r, f.y - f.r, d, d);
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(draw);
  }

  function start() {
    if (raf || !canvas) { return; }
    last = 0;
    raf = requestAnimationFrame(draw);
  }

  function stop() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  function build() {
    if (canvas) { return; }
    canvas = document.createElement("canvas");
    canvas.id = "sg-snow";
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText =
      "position:fixed;inset:0;pointer-events:none;z-index:auto;will-change:transform";
    var scene = document.getElementById("scene");
    if (scene && scene.parentNode) { scene.parentNode.insertBefore(canvas, scene.nextSibling); }
    else { document.body.appendChild(canvas); }
    ctx = canvas.getContext("2d");
    sprite = makeSprite();
    resize();
    window.addEventListener("resize", function () {
      clearTimeout(build._t);
      build._t = setTimeout(resize, 180);
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) { stop(); } else if (enabled) { start(); }
    });
    if (reduce) {
      /* 减少动态效果：只画一帧静态雪，不动 */
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        ctx.globalAlpha = f.a * 0.75;
        ctx.drawImage(sprite, f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
      }
      ctx.globalAlpha = 1;
      return;
    }
    start();
  }

  window.__sgSnow = function (on) {
    enabled = !!on;
    if (!canvas) { return; }
    if (enabled) { start(); } else { stop(); ctx.clearRect(0, 0, W, H); }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(build, 60); });
  } else {
    setTimeout(build, 60);
  }
})();