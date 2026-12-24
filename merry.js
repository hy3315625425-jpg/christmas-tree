/* 圣诞祝福 · 形态级 3D 粒子文字（第 5 个形态）
   与另外四个形态同一套观感与操作：
   · 界面常驻不消失（顶栏、形态栏、配色、手势、分享都还在）
   · 可拖动旋转、滚轮缩放，缓慢自转
   · 配色跟随当前主题（经典松绿 / 冰雪星蓝 / 樱花粉金 / 鎏金星夜 / 紫晶星夜）
   · 粒子聚成 Merry / Christmas 两行立体文字，立体挂球、铃铛、糖杖、蝴蝶结、雪花、星星绕轨
   入口：底部形态栏「圣诞祝福」（blessing-btn.js 调 window.__sgBlessing(true)）；
   手势画圈保留短暂版（hand-fix.js 调 window.__sgMerry(true)）。 */
(function () {
  "use strict";

  if (window.__sgMerry3DBound) { return; }
  window.__sgMerry3DBound = true;

  var THREE_URL = "/vendor/three/build/three.module.js";

  /* 五套配色：a=主色（偏亮的字面），b=副色（暖/冷过渡），w=高光 */
  var PALETTES = {
    classic:   { a: 0xe4f5cf, b: 0xd9b26a, w: 0xfffaea },
    ice:       { a: 0xeaf8ff, b: 0x8fc3ea, w: 0xffffff },
    rose:      { a: 0xffe9f1, b: 0xf3c9a6, w: 0xfffafd },
    champagne: { a: 0xfff6d6, b: 0xf2b64f, w: 0xffffff },
    violet:    { a: 0xeddcff, b: 0xb18cf0, w: 0xfff8ff }
  };

  var CSS = [
    "#sg-merry-canvas{position:fixed;left:0;top:0;z-index:3;pointer-events:none;opacity:0;transition:opacity .5s ease}",
    "#sg-merry-canvas.sg-on{opacity:1}",
    "html.sg-merry-scene #scene canvas{opacity:0!important;pointer-events:none!important;transition:opacity .45s ease}",
    "html.sg-merry-scene #photo-dialog{z-index:2147483000}",
    "#sg-merry-hint{position:fixed;left:50%;bottom:96px;transform:translateX(-50%);z-index:8;pointer-events:none;",
    "font-size:11.5px;letter-spacing:.14em;color:#e9d9b2;opacity:0;transition:opacity .45s ease;",
    "text-shadow:0 2px 10px rgba(0,0,0,.6)}",
    "#sg-merry-hint.sg-on{opacity:.85}",
    /* 第 8 张以后的照片引擎不认，用自绘金边让弹窗观感和金框版接近 */
    "html.sg-plain-photo #photo-dialog .photo-frame{box-shadow:0 0 0 1px rgba(205,170,112,.9),0 0 0 6px rgba(11,20,16,.96),0 0 0 8px rgba(205,170,112,.5),0 24px 60px rgba(0,0,0,.55)}",
    "html.sg-plain-photo #christmas-frame-canvas{display:none}"
  ].join("");

  var styleEl = document.createElement("style");
  styleEl.id = "sg-merry-style";
  styleEl.textContent = CSS;
  document.head.appendChild(styleEl);

  var THREE = null;
  var loading = false;
  var ready = false;
  var want = false;
  var active = false;
  var pinned = false;

  var canvas = null;
  var renderer = null;
  var scene = null;
  var camera = null;
  var group = null;
  var pmat = null;
  var pgeo = null;
  var hmat = null;
  var haloGeo = null;

  var N = 0;
  var cur = null;
  var tgt = null;
  var begin = null;
  var delay = null;
  var colAttr = null;
  var ornItems = [];

  var raf = 0;
  var last = 0;
  var startedAt = 0;
  var fadeStart = -1;
  var hideTimer = 0;

  var W = 0;
  var H = 0;
  var TEXT_W = 13.56;
  var TEXT_H = 3.9;

  var zoom = 1;
  var dragY = 0;
  var dragX = 0;
  var dragging = false;
  var dragPx = 0;
  var dragPy = 0;
  var downX = 0;
  var downY = 0;
  var downAt = 0;
  var moved = 0;
  var raycaster = null;
  var ndc = null;
  var themeKey = "";
  var settled = false;
  var lastWob = 0;
  /* 装饰绕行轨道（4 次超椭圆），半径随窄屏收缩，保证贴着文字外侧、不压字 */
  var orbitRX = 7.3;
  var orbitRY = 4.3;
  /* 照片球单独走外圈，和挂饰分两层，18 张也不挤 */
  var photoRX = 8.8;
  var photoRY = 5.1;
  var isNarrow = false;
  var baseVW = 0, baseVH = 0;

  function rnd(a, b) { return a + Math.random() * (b - a); }

  var cursorOn = false;
  function setCursor(on) {
    if (on === cursorOn) { return; }
    cursorOn = on;
    try { document.documentElement.style.cursor = on ? "pointer" : ""; } catch (e) {}
  }

  function currentTheme() {
    var k = "";
    try { k = localStorage.getItem("sg-pick-theme") || ""; } catch (e) {}
    if (!PALETTES[k]) {
      k = document.documentElement.classList.contains("sg-violet") ? "violet" : "classic";
    }
    return k;
  }

  function ensureDom() {
    if (canvas) { return; }
    canvas = document.createElement("canvas");
    canvas.id = "sg-merry-canvas";
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    bindInput();
  }

  /* ---------- 拖动旋转 / 滚轮缩放 ---------- */
  function onUi(t) {
    if (!t || !t.closest) { return true; }
    return !!t.closest("button,a,select,input,textarea,summary,#sg-theme-panel,#sg-side,.shape-dock,#camera-inset,#photo-dialog,#sg-share-btn");
  }

  function bindInput() {
    document.addEventListener("pointerdown", function (e) {
      if (!active || onUi(e.target)) { return; }
      dragging = true;
      dragPx = e.clientX;
      dragPy = e.clientY;
      downX = e.clientX;
      downY = e.clientY;
      downAt = performance.now();
      moved = 0;
    }, true);
    document.addEventListener("pointermove", function (e) {
      if (!dragging) { return; }
      dragY += (e.clientX - dragPx) * 0.007;
      dragX += (e.clientY - dragPy) * 0.004;
      dragX = Math.max(-0.55, Math.min(0.55, dragX));
      dragPx = e.clientX;
      dragPy = e.clientY;
      moved = Math.max(moved, Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY));
    }, true);
    function endDrag(e) {
      if (!dragging) { return; }
      dragging = false;
      /* 轻点（没有明显拖动）→ 判断有没有点到照片球 */
      if (active && e && e.type === "pointerup" && moved < 9 && (performance.now() - downAt) < 700) {
        pickPhotoBall(e.clientX, e.clientY);
      }
    }
    document.addEventListener("pointerup", endDrag, true);
    document.addEventListener("pointercancel", endDrag, true);
    /* 悬停到照片球上换成手型，提示可点 */
    var hoverAt = 0;
    document.addEventListener("pointermove", function (e) {
      if (!active || dragging) { return; }
      var nw = performance.now();
      if (nw - hoverAt < 140) { return; }
      hoverAt = nw;
      if (onUi(e.target)) { setCursor(false); return; }
      setCursor(!!hitPhotoBall(e.clientX, e.clientY));
    }, { passive: true });
    window.addEventListener("wheel", function (e) {
      if (!active || onUi(e.target)) { return; }
      if (e.ctrlKey || e.metaKey) { return; }   /* Ctrl/⌘ + 滚轮留给浏览器整页缩放 */
      e.preventDefault();
      zoom = Math.max(0.83, Math.min(1.35, zoom * (e.deltaY > 0 ? 1.06 : 1 / 1.06)));
      resize();
    }, { passive: false });

    /* 手机双指捏合缩放（祝福场景内放大/缩小画面） */
    var pinchD = 0;
    function twoFingerDist(t) {
      if (!t || t.length < 2) { return 0; }
      var dx = t[0].clientX - t[1].clientX;
      var dy = t[0].clientY - t[1].clientY;
      return Math.sqrt(dx * dx + dy * dy) || 0;
    }
    document.addEventListener("touchstart", function (e) {
      if (!active) { return; }
      if (e.touches && e.touches.length === 2) { pinchD = twoFingerDist(e.touches); }
    }, { passive: true });
    document.addEventListener("touchmove", function (e) {
      if (!active || !e.touches || e.touches.length !== 2) { return; }
      var d = twoFingerDist(e.touches);
      if (!d) { return; }
      if (e.cancelable) { e.preventDefault(); }   /* 拦掉浏览器整页缩放，改缩放场景 */
      if (pinchD) {
        zoom = Math.max(0.83, Math.min(1.35, zoom * (pinchD / d)));
        resize();
      }
      pinchD = d;
    }, { passive: false });
    document.addEventListener("touchend", function (e) {
      if (!e.touches || e.touches.length < 2) { pinchD = 0; }
    }, { passive: true });
  }

  /* ---------- 贴图 ---------- */
  function dotTexture() {
    var c = document.createElement("canvas");
    c.width = c.height = 64;
    var g = c.getContext("2d");
    var grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, "rgba(255,255,255,1)");
    grd.addColorStop(0.22, "rgba(255,255,255,.95)");
    grd.addColorStop(0.40, "rgba(255,255,255,.42)");
    grd.addColorStop(0.66, "rgba(255,255,255,.08)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function starTexture() {
    var c = document.createElement("canvas");
    c.width = c.height = 128;
    var g = c.getContext("2d");
    g.translate(64, 64);
    var grd = g.createRadialGradient(0, 0, 0, 0, 0, 60);
    grd.addColorStop(0, "rgba(255,255,255,.95)");
    grd.addColorStop(0.3, "rgba(255,240,200,.5)");
    grd.addColorStop(1, "rgba(255,220,150,0)");
    g.fillStyle = grd;
    g.beginPath();
    for (var i = 0; i < 10; i++) {
      var ang = -Math.PI / 2 + i * Math.PI / 5;
      var r = (i % 2 === 0) ? 58 : 23;
      var px = Math.cos(ang) * r;
      var py = Math.sin(ang) * r;
      if (i === 0) { g.moveTo(px, py); } else { g.lineTo(px, py); }
    }
    g.closePath();
    g.fill();
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function flakeTexture() {
    var c = document.createElement("canvas");
    c.width = c.height = 128;
    var g = c.getContext("2d");
    g.translate(64, 64);
    g.strokeStyle = "rgba(226,240,255,.95)";
    g.lineCap = "round";
    for (var k = 0; k < 6; k++) {
      g.save();
      g.rotate(k * Math.PI / 3);
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -56);
      g.stroke();
      g.lineWidth = 3.4;
      [22, 36].forEach(function (yy) {
        g.beginPath();
        g.moveTo(0, -yy);
        g.lineTo(-14, -yy - 14);
        g.moveTo(0, -yy);
        g.lineTo(14, -yy - 14);
        g.stroke();
      });
      g.restore();
    }
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /* ---------- 取字 ---------- */
  function sampleText() {
    var c = document.createElement("canvas");
    c.width = 1600;
    c.height = 430;
    var g = c.getContext("2d");
    g.fillStyle = "#000";
    g.fillRect(0, 0, 1600, 430);
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = '700 148px "Cinzel", Georgia, "Times New Roman", serif';
    if (g.measureText("Christmas").width < 600) {
      g.font = '700 156px Georgia, "Times New Roman", serif';
    }
    g.fillText("Merry", 800, 118);
    g.font = '700 158px Georgia, "Times New Roman", serif';
    g.fillText("Christmas", 800, 302);
    var d = g.getImageData(0, 0, 1600, 430).data;
    var pts = [];
    for (var y = 0; y < 430; y += 2) {
      for (var x = 0; x < 1600; x += 2) {
        var i = (y * 1600 + x) * 4;
        if (d[i] > 120 && d[i + 3] > 120) {
          pts.push([(x - 800) / 118, (215 - y) / 118, rnd(-0.16, 0.16)]);
        }
      }
    }
    /* 打乱，让聚拢时没有明显顺序 */
    for (var k = pts.length - 1; k > 0; k--) {
      var j = (Math.random() * (k + 1)) | 0;
      var t = pts[k]; pts[k] = pts[j]; pts[j] = t;
    }
    return pts;
  }

  /* ---------- 立体装饰 ---------- */
  function makeOrnaments() {
    var mats = {
      gold: new THREE.MeshPhongMaterial({ color: 0xf6d789, specular: 0xffffff, shininess: 190, emissive: 0x1d1204 }),
      silver: new THREE.MeshPhongMaterial({ color: 0xdfe8f2, specular: 0xffffff, shininess: 200, emissive: 0x0b1016 }),
      red: new THREE.MeshPhongMaterial({ color: 0xd33a3a, specular: 0xffb0b0, shininess: 90, emissive: 0x300a0a }),
      cream: new THREE.MeshPhongMaterial({ color: 0xf7f1e4, shininess: 70 }),
      caneRed: new THREE.MeshPhongMaterial({ color: 0xd92b3a, shininess: 60 })
    };
    var list = [];

    function ball(mat) {
      return new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 16), mat);
    }
    function cane() {
      var g = new THREE.Group();
      var hook = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.062, 10, 20, Math.PI), mats.cream);
      hook.position.set(0, 0.2, 0);
      g.add(hook);
      var stick = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.62, 10), mats.cream);
      stick.position.set(0, -0.11, 0);
      g.add(stick);
      for (var i = 0; i < 3; i++) {
        var band = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.024, 8, 16), mats.caneRed);
        band.rotation.x = Math.PI / 2;
        band.position.y = 0.05 - i * 0.2;
        g.add(band);
      }
      return g;
    }
    function bell() {
      var g = new THREE.Group();
      var dome = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), mats.gold);
      g.add(dome);
      var skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.24, 0.09, 16, 1, true), mats.gold);
      skirt.position.y = -0.05;
      g.add(skirt);
      var clap = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), mats.gold);
      clap.position.y = -0.11;
      g.add(clap);
      return g;
    }
    function bow() {
      var g = new THREE.Group();
      var mat = new THREE.MeshPhongMaterial({ color: 0x9d1c31, shininess: 30, emissive: 0x1c0508 });
      [-1, 1].forEach(function (sgn) {
        var wing = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.44, 12), mat);
        wing.rotation.z = sgn * Math.PI / 2;
        wing.position.set(sgn * 0.2, 0, 0);
        g.add(wing);
      });
      var knot = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), mat);
      g.add(knot);
      return g;
    }
    function sprite(tex, size, color) {
      var sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: tex, color: color || 0xffffff, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.95
      }));
      sp.scale.set(size, size, 1);
      return sp;
    }

    var starTex = starTexture();
    var flakeTex = flakeTexture();

    list.push({ obj: ball(mats.gold), s: 1.25 });
    list.push({ obj: ball(mats.gold), s: 1.05 });
    list.push({ obj: ball(mats.silver), s: 1.2 });
    list.push({ obj: ball(mats.silver), s: 0.95 });
    list.push({ obj: ball(mats.red), s: 1.15 });
    list.push({ obj: ball(mats.red), s: 0.9 });
    list.push({ obj: cane(), s: 1.15 });
    list.push({ obj: cane(), s: 0.95 });
    list.push({ obj: bell(), s: 1.2 });
    list.push({ obj: bell(), s: 0.9 });
    list.push({ obj: bow(), s: 1.15 });
    list.push({ obj: bow(), s: 0.85 });
    list.push({ obj: sprite(starTex, 0.8, 0xffe3a8), s: 1.1 });
    list.push({ obj: sprite(starTex, 0.62, 0xfff2cf), s: 1.0 });
    list.push({ obj: sprite(flakeTex, 1.05, 0xdcefff), s: 1.0 });
    list.push({ obj: sprite(flakeTex, 0.9, 0xeaf6ff), s: 0.95 });
    list.push({ obj: sprite(flakeTex, 0.72, 0xffffff), s: 0.85 });

    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      it.ph = (i / list.length) * Math.PI * 2 + rnd(-0.12, 0.12);
      it.rad = rnd(5.6, 7.4);
      it.yAmp = rnd(2.2, 3.8);
      it.spin = rnd(0.7, 1.25) * (Math.random() < 0.5 ? -1 : 1);
      it.zoff = rnd(-0.5, 0.5);
      it.base = it.s * 1.32;
      it.from = { x: Math.cos(it.ph) * 26, y: rnd(-8, 8), z: Math.sin(it.ph) * 26 };
      it.obj.position.set(it.from.x, it.from.y, it.from.z);
      it.obj.scale.set(0, 0, 0);
      group.add(it.obj);
      ornItems.push(it);
    }
  }

  /* ---------- 照片球：跟随装饰一起绕字 ---------- */
  var photoSig = "";
  var photoObjs = [];

  function collectPhotos() {
    var list = [], seen = {};
    function push(s) {
      if (typeof s === "string" && s.indexOf("data:image") === 0 && !seen[s]) { seen[s] = 1; list.push(s); }
    }
    /* 1) 分享版：直接用分享数据里的全部照片（引擎只显示 7 张，这里要全） */
    try {
      var sd = window.__SG_SHARE_DATA__;
      if (sd && sd.photos) { for (var i0 = 0; i0 < sd.photos.length; i0++) { push(sd.photos[i0]); } }
    } catch (e) {}
    /* 2) 本机：photo-plus.js 的照片库（最多 18 张） */
    if (!list.length) {
      try {
        var own = window.__sgPhotos;
        if (own) { for (var i1 = 0; i1 < own.length; i1++) { push(own[i1]); } }
      } catch (e2) {}
    }
    /* 3) 兜底：页面里的缩略图（示例卡片 / 引擎认的那 7 张） */
    if (!list.length) {
      var imgs = document.querySelectorAll("#photo-shortcuts img");
      for (var i = 0; i < imgs.length; i++) {
        push(imgs[i].currentSrc || imgs[i].src || "");
      }
      if (!list.length) {
        var nodes = document.querySelectorAll("#photo-shortcuts *");
        for (var j = 0; j < nodes.length; j++) {
          var bg = "";
          try { bg = getComputedStyle(nodes[j]).backgroundImage || ""; } catch (e) {}
          var m = /url\(["']?(.*?)["']?\)/.exec(bg);
          if (m) { push(m[1]); }
        }
      }
    }
    return list.slice(0, 18);
  }

  function ringTexture() {
    var c = document.createElement("canvas");
    c.width = c.height = 256;
    var g = c.getContext("2d");
    g.translate(128, 128);
    g.strokeStyle = "rgba(255,220,160,.95)";
    g.lineWidth = 5;
    g.beginPath();
    g.arc(0, 0, 106, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = "rgba(255,236,196,.35)";
    g.lineWidth = 14;
    g.beginPath();
    g.arc(0, 0, 106, 0, Math.PI * 2);
    g.stroke();
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  function makePhotoOrb(src, idx) {
    var g = new THREE.Group();
    var mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true });
    var sph = new THREE.Mesh(new THREE.SphereGeometry(0.55, 26, 20), mat);
    sph.userData.sgPhoto = { src: src, idx: idx };
    g.add(sph);
    var ring = new THREE.Sprite(new THREE.SpriteMaterial({
      map: ringTexture(), color: 0xffffff, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    ring.scale.set(1.52, 1.52, 1);
    g.add(ring);
    var glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: dotTexture(), color: 0xfff2d6, transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    glow.scale.set(2.3, 2.3, 1);
    g.add(glow);
    new THREE.TextureLoader().load(src, function (t) {
      t.colorSpace = THREE.SRGBColorSpace;
      mat.map = t;
      mat.needsUpdate = true;
    });
    return g;
  }

  /* 点照片球 → 直接触发页面自带的缩略图按钮，弹窗（金框、标题、上一张/下一张）完全走引擎逻辑 */
  function openPhotoBall(info) {
    if (!info) { return; }
    var btns = document.querySelectorAll("#photo-shortcuts button");
    var btn = btns[info.idx] || null;
    if (btn) {
      try {
        btn.click();
        var d0 = document.getElementById("photo-dialog");
        if (d0 && d0.open) { d0.setAttribute("data-sg-merry-opened", "1"); return; }
      } catch (e) {}
    }
    fallbackOpen(info);
  }

  /* 万一引擎按钮不在（分享版结构变动），退回手工填弹窗 */
  function fallbackOpen(info) {
    if (!info || !info.src) { return; }
    var dlg = document.getElementById("photo-dialog");
    var img = document.getElementById("large-photo");
    if (!dlg || !img) { return; }
    try { img.src = info.src; } catch (e) { return; }
    var t = document.getElementById("photo-title");
    if (t) { t.textContent = "圣诞回忆"; }
    var n = document.getElementById("photo-index");
    if (n && photoObjs.length) { n.textContent = (info.idx + 1) + " / " + photoObjs.length; }
    document.documentElement.classList.add("sg-plain-photo");
    if (!dlg.open) {
      try { dlg.showModal(); } catch (e) {}
    }
    dlg.setAttribute("data-sg-merry-opened", "1");
  }

  function closeOwnDialog() {
    var dlg = document.getElementById("photo-dialog");
    if (!dlg || !dlg.open) { return; }
    if (dlg.getAttribute("data-sg-merry-opened") !== "1") { return; }
    dlg.removeAttribute("data-sg-merry-opened");
    document.documentElement.classList.remove("sg-plain-photo");
    var btn = document.getElementById("close-photo");
    if (btn) {
      try { btn.click(); } catch (e) {}
      if (!dlg.open) { return; }
    }
    try { dlg.close(); } catch (e) {}
  }

  function hitPhotoBall(clientX, clientY) {
    if (!renderer || !camera || !photoObjs.length) { return null; }
    if (!raycaster) {
      raycaster = new THREE.Raycaster();
      ndc = new THREE.Vector2();
    }
    var rect = renderer.domElement.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    var spheres = [];
    for (var i = 0; i < photoObjs.length; i++) {
      for (var j = 0; j < photoObjs[i].children.length; j++) {
        var ch = photoObjs[i].children[j];
        if (ch.isMesh && ch.userData && ch.userData.sgPhoto) { spheres.push(ch); }
      }
    }
    if (!spheres.length) { return null; }
    var hits = raycaster.intersectObjects(spheres, false);
    return hits.length ? hits[0].object.userData.sgPhoto : null;
  }

  function pickPhotoBall(clientX, clientY) {
    var info = hitPhotoBall(clientX, clientY);
    if (info) { openPhotoBall(info); }
  }

  function ensurePhotoOrbs() {
    if (!group) { return; }
    var srcs = collectPhotos();
    var sigParts = [];
    for (var q = 0; q < srcs.length; q++) { sigParts.push(srcs[q].length + ":" + srcs[q].slice(-18)); }
    var sig = sigParts.join("|");
    if (sig === photoSig) { return; }
    photoSig = sig;

    for (var i = 0; i < photoObjs.length; i++) {
      group.remove(photoObjs[i]);
      photoObjs[i].traverse(function (o) {
        if (o.geometry) { o.geometry.dispose(); }
        if (o.material) {
          if (o.material.map) { o.material.map.dispose(); }
          o.material.dispose();
        }
      });
    }
    photoObjs.length = 0;
    ornItems = ornItems.filter(function (it) { return !it.isPhoto; });

    var twoRing = srcs.length > 12;
    var laneN0 = Math.ceil(srcs.length / 2);
    var laneN1 = Math.floor(srcs.length / 2);
    for (var k = 0; k < srcs.length; k++) {
      var obj = makePhotoOrb(srcs[k], k);
      var lane = twoRing ? (k % 2) : 0;
      var li = twoRing ? Math.floor(k / 2) : k;
      var laneN = lane === 0 ? laneN0 : laneN1;
      var it = {
        obj: obj,
        s: (srcs.length > 12 ? 0.74 : 0.92) + (k % 3) * (srcs.length > 12 ? 0.05 : 0.07),
        ph: twoRing
          ? (li / Math.max(1, laneN)) * Math.PI * 2 + (lane ? Math.PI / Math.max(1, laneN) : 0) + Math.PI / 7
          : (k / Math.max(1, srcs.length)) * Math.PI * 2 + Math.PI / 7,
        spin: rnd(0.5, 0.8) * (k % 2 ? -1 : 1),
        zoff: rnd(-0.6, 0.6),
        rOff: twoRing ? (lane === 0 ? 0.95 : -0.62) : 0,
        isPhoto: true
      };
      it.base = it.s * 1.02;
      it.from = { x: Math.cos(it.ph) * 26, y: rnd(-8, 8), z: Math.sin(it.ph) * 26 };
      obj.position.set(it.from.x, it.from.y, it.from.z);
      obj.scale.set(0, 0, 0);
      group.add(obj);
      photoObjs.push(obj);
      ornItems.push(it);
    }
    window.__sgOrbCount = photoObjs.length;
  }

  /* ---------- 构建 ---------- */
  function build() {
    ensureDom();
    renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setClearAlpha(0);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
    camera.position.set(0, 0, 16);

    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    var keyDir = new THREE.DirectionalLight(0xfff3d4, 2.4);
    keyDir.position.set(6, 9, 12);
    scene.add(keyDir);
    var rimDir = new THREE.DirectionalLight(0xffb066, 1.5);
    rimDir.position.set(-8, -4, 7);
    scene.add(rimDir);

    group = new THREE.Group();
    scene.add(group);

    /* 背景星点（原来由场景画布提供，这里自备一层） */
    var starN = 460;
    var sPos = new Float32Array(starN * 3);
    for (var s = 0; s < starN; s++) {
      var a2 = Math.random() * Math.PI * 2;
      var b2 = Math.acos(rnd(-1, 1));
      var r2 = rnd(26, 60);
      sPos[s * 3] = Math.sin(b2) * Math.cos(a2) * r2;
      sPos[s * 3 + 1] = Math.cos(b2) * r2 * 0.8;
      sPos[s * 3 + 2] = -Math.abs(Math.sin(b2) * Math.sin(a2) * r2) - 8;
    }
    var sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
    var sMat = new THREE.PointsMaterial({
      size: 0.16, map: dotTexture(), transparent: true, opacity: 0.72,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
    });
    scene.add(new THREE.Points(sGeo, sMat));

    /* 文字点云 */
    var pts = sampleText();
    var P = pts.length;
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (var b0 = 0; b0 < P; b0++) {
      if (pts[b0][0] < minX) { minX = pts[b0][0]; }
      if (pts[b0][0] > maxX) { maxX = pts[b0][0]; }
      if (pts[b0][1] < minY) { minY = pts[b0][1]; }
      if (pts[b0][1] > maxY) { maxY = pts[b0][1]; }
    }
    var rawW = Math.max(0.001, maxX - minX);
    var rawH = Math.max(0.001, maxY - minY);
    var cxT = (minX + maxX) / 2;
    var cyT = (minY + maxY) / 2;
    var k = TEXT_W / rawW;
    TEXT_H = rawH * k;

    var dustN = Math.min(820, Math.max(300, Math.round(P * 0.045)));
    N = P + dustN;

    tgt = new Float32Array(N * 3);
    cur = new Float32Array(N * 3);
    begin = new Float32Array(N * 3);
    delay = new Float32Array(N);
    colAttr = new Float32Array(N * 3);

    for (var i = 0; i < N; i++) {
      var x, y, z;
      if (i < P) {
        x = (pts[i][0] - cxT) * k;
        y = (pts[i][1] - cyT) * k;
        z = pts[i][2] * k;
      } else {
        var a3 = Math.random() * Math.PI * 2;
        var rr = rnd(0.97, 1.12);
        x = Math.cos(a3) * TEXT_W * 0.62 * rr;
        y = Math.sin(a3) * TEXT_H * 0.95 * rr;
        z = rnd(-0.7, 0.7);
      }
      tgt[i * 3] = x;
      tgt[i * 3 + 1] = y;
      tgt[i * 3 + 2] = z;
      delay[i] = i < P ? rnd(0, 0.55) : rnd(0.2, 0.9);
    }

    pgeo = new THREE.BufferGeometry();
    pgeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    pgeo.setAttribute("color", new THREE.BufferAttribute(colAttr, 3));

    pmat = new THREE.PointsMaterial({
      size: 0.072, map: dotTexture(), transparent: true, opacity: 0,
      vertexColors: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
    });
    group.add(new THREE.Points(pgeo, pmat));

    /* 柔光层：和文字共用同一份几何，只叠一层更大更淡的点做假 bloom（省一半顶点更新） */
    haloGeo = pgeo;
    hmat = new THREE.PointsMaterial({
      size: 0.152, map: dotTexture(), transparent: true, opacity: 0,
      color: 0xffffff, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
    });
    group.add(new THREE.Points(haloGeo, hmat));

    makeOrnaments();
    applyPalette();

    ready = true;
    if (want) { activate(); }
    window.addEventListener("resize", resize);
    resize();
  }

  /* 按当前主题给粒子上色 */
  function applyPalette() {
    themeKey = currentTheme();
    var pal = PALETTES[themeKey] || PALETTES.classic;
    var c1 = new THREE.Color(pal.a);
    var c2 = new THREE.Color(pal.b);
    var cw = new THREE.Color(pal.w);
    var tmp = new THREE.Color();
    var P = Math.max(1, Math.round(N * 0.9));
    for (var i = 0; i < N; i++) {
      if (i < P) {
        tmp.copy(c1).lerp(c2, Math.random() * 0.62).multiplyScalar(1.28);
        if (Math.random() < 0.14) { tmp.copy(cw).multiplyScalar(1.12); }
      } else {
        tmp.copy(c1).lerp(c2, Math.random() * 0.7).multiplyScalar(0.26);
      }
      colAttr[i * 3] = tmp.r;
      colAttr[i * 3 + 1] = tmp.g;
      colAttr[i * 3 + 2] = tmp.b;
    }
    if (pgeo) { pgeo.attributes.color.needsUpdate = true; }
    if (hmat) { hmat.color.copy(c2).lerp(cw, 0.35); }
  }

  function resize() {
    if (!renderer) { return; }
    W = window.innerWidth;
    H = window.innerHeight;
    var pr = Math.min(window.devicePixelRatio || 1, (W / H) < 0.8 ? 1.75 : 2);
    renderer.setPixelRatio(pr);
    renderer.setSize(W, H, false);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    camera.aspect = W / H;
    camera.position.z = 16 * zoom;
    camera.updateProjectionMatrix();
    fit();
  }

  function fit() {
    if (!camera) { return; }
    /* 用固定基准距离算排版，缩放交给相机 → 滚轮/双指是真正的整体放大缩小 */
    var dist = 16;
    var vh = 2 * dist * Math.tan((camera.fov * Math.PI / 180) / 2);
    var vw = vh * (W / H);
    var narrow = (W / H) < 0.8;
    var fill = narrow ? 0.68 : 0.56;
    var byW = (vw * fill) / TEXT_W;
    var byH = (vh * 0.44) / TEXT_H;
    var s = Math.min(byW, byH);
    group.scale.setScalar(s);
    group.position.y = vh * (narrow ? 0.005 : 0.02);
    /* 宽屏时文本靠右，给左侧标题/缩略图区让出空间（装饰绕到字外侧也不会压到文案）；窄屏居中 */
    group.position.x = narrow ? 0 : vw * 0.18;
    orbitRX = narrow ? 6.6 : 7.3;
    orbitRY = narrow ? 3.7 : 4.3;
    photoRX = narrow ? 7.9 : 8.8;
    photoRY = narrow ? 4.3 : 5.1;
    isNarrow = narrow;
    baseVW = vw; baseVH = vh;
    /* 粒子点径固定：跟随整体一起等比缩放，亮度不随放大/缩小变化 */
    /* 缩小时把点径同比例收一点，避免点糊成一片白块 */
    var zc = camera.position.z / 16;
    var kAt = zc < 1 ? Math.pow(zc, 0.8) : Math.pow(1 / zc, 0.6);
    if (pmat) { pmat.size = 0.072 * kAt; }
    if (hmat) { hmat.size = 0.152 * kAt; }
  }

  function scatter() {
    var arr = pgeo.attributes.position.array;
    for (var i = 0; i < N; i++) {
      var a = Math.random() * Math.PI * 2;
      var b = Math.acos(rnd(-1, 1));
      var r = rnd(18, 32);
      begin[i * 3] = Math.sin(b) * Math.cos(a) * r;
      begin[i * 3 + 1] = Math.cos(b) * r * 0.6;
      begin[i * 3 + 2] = Math.sin(b) * Math.sin(a) * r * 0.5 + 6;
      arr[i * 3] = begin[i * 3];
      arr[i * 3 + 1] = begin[i * 3 + 1];
      arr[i * 3 + 2] = begin[i * 3 + 2];
    }
    pgeo.attributes.position.needsUpdate = true;
    settled = false;
  }

  /* ---------- 动画 ---------- */
  function tick(now) {
    raf = requestAnimationFrame(tick);
    var dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    var t = (now - startedAt) / 1000;

    var fade = 1;
    if (fadeStart > 0) { fade = Math.max(0, 1 - (now - fadeStart) / 460); }
    /* 亮度锁定：文字与柔光都是固定值，缩放时整体等比变化，亮度不变 */
    pmat.opacity = fade;
    hmat.opacity = fade * 0.34;

    /* 放大时把文字轻微往画面中心收一点，避免右侧切边 */
    if (baseVW && group && !isNarrow) {
      var zf = 1 / zoom;
      var ax = 0.18 - Math.max(0, zf - 1) * 0.05;
      group.position.x = baseVW * ax;
    }

    var arr = pgeo.attributes.position.array;
    var fadeBack = 1 - Math.exp(-dt * 2.6);
    if (fadeStart > 0 || !settled) {
      var allDone = true;
      for (var i = 0; i < N; i++) {
        var d = delay[i];
        var k3 = i * 3;
        if (fadeStart > 0) {
          arr[k3] += (begin[k3] - arr[k3]) * fadeBack;
          arr[k3 + 1] += (begin[k3 + 1] - arr[k3 + 1]) * fadeBack;
          arr[k3 + 2] += (begin[k3 + 2] - arr[k3 + 2]) * fadeBack;
        } else {
          var e = 1 - Math.exp(-Math.max(0, t - d) * 3.2);
          if (e < 0.998) { allDone = false; }
          if (e > 0) {
            var wob = 0.012 * e;
            arr[k3] = begin[k3] + (tgt[k3] + Math.sin(t * 0.9 + i * 0.13) * wob - begin[k3]) * e;
            arr[k3 + 1] = begin[k3 + 1] + (tgt[k3 + 1] + Math.cos(t * 0.8 + i * 0.11) * wob - begin[k3 + 1]) * e;
            arr[k3 + 2] = begin[k3 + 2] + (tgt[k3 + 2] - begin[k3 + 2]) * e;
          }
        }
      }
      if (fadeStart <= 0 && allDone) { settled = true; }
      pgeo.attributes.position.needsUpdate = true;
    } else if (now - lastWob > 90) {
      /* 文字已聚齐：低频微动，省掉每帧全量顶点上传 */
      lastWob = now;
      for (var m = 0; m < N; m++) {
        var k4 = m * 3;
        arr[k4] = tgt[k4] + Math.sin(t * 0.9 + m * 0.13) * 0.018;
        arr[k4 + 1] = tgt[k4 + 1] + Math.cos(t * 0.8 + m * 0.11) * 0.018;
        arr[k4 + 2] = tgt[k4 + 2];
      }
      pgeo.attributes.position.needsUpdate = true;
    }

    /* 自转 + 手拖 */
    group.rotation.y = dragY + Math.sin(t * 0.16) * 0.1 + t * 0.05;
    group.rotation.x = dragX + Math.sin(t * 0.24 + 0.6) * 0.03;

    for (var o = 0; o < ornItems.length; o++) {
      var it = ornItems[o];
      var ob = it.obj;
      /* 沿文字外侧的超椭圆绕行：水平绕到两侧、垂直绕到上下，永不压在字上 */
      var ang = it.ph + t * 0.16 * it.spin;
      var ca = Math.cos(ang), sa = Math.sin(ang);
      var rx = it.isPhoto ? photoRX + (it.rOff || 0) * (isNarrow ? 0.55 : 1) : orbitRX;
      var ry = it.isPhoto ? photoRY + (it.rOff || 0) * 0.62 * (isNarrow ? 0.55 : 1) : orbitRY;
      var tx = (ca < 0 ? -1 : 1) * rx * Math.pow(Math.abs(ca), 0.5);
      var ty = (sa < 0 ? -1 : 1) * ry * Math.pow(Math.abs(sa), 0.5)
        + Math.sin(t * 0.62 + it.ph * 2.1) * 0.3;
      var tz = (it.isPhoto ? -1.5 : -0.9) - Math.abs(sa) * 1.0 + it.zoff;
      var e2 = 1 - Math.exp(-Math.max(0, t - 0.15) * 1.9);
      ob.position.x = it.from.x + (tx - it.from.x) * e2;
      ob.position.y = it.from.y + (ty - it.from.y) * e2;
      ob.position.z = it.from.z + (tz - it.from.z) * e2;
      ob.rotation.y += dt * it.spin * 0.85;
      ob.rotation.z = Math.sin(t * 0.7 + it.ph) * 0.16;
      var e3 = Math.max(0, Math.min(1, (t - 0.25) / 0.8));
      var sc = it.base * (0.3 + 0.7 * e3) * fade * (it.isPhoto && isNarrow ? 0.86 : 1);
      if (ob.isSprite) { ob.scale.set(sc * 1.2, sc * 1.2, 1); } else { ob.scale.setScalar(sc); }
    }

    /* 照片球：缓慢自转让照片面朝观众，金环呼吸提示可点 */
    for (var q = 0; q < photoObjs.length; q++) {
      var pg = photoObjs[q];
      var sph0 = pg.children[0];
      if (sph0 && sph0.isMesh) { sph0.rotation.y += dt * 0.32; }
      var rg = pg.children[1];
      if (rg && rg.material) { rg.material.opacity = 0.62 + 0.3 * Math.sin(t * 1.5 + q * 1.3); }
    }

    if (renderer) { renderer.render(scene, camera); }

    if (fadeStart > 0 && fade <= 0) { stop(); }
  }

  function activate() {
    ensureDom();
    if (!ready || active) { return; }
    active = true;
    try { activateBody(); } catch (e) { active = false; try { document.title = "ERRa " + (e && e.message); } catch (err) {} }
    if (active) { try { window.dispatchEvent(new Event("sg-merry-start")); } catch (e2) {} }
  }

  function activateBody() {
    startedAt = performance.now();
    last = 0;
    fadeStart = -1;
    dragY = 0; dragX = 0; zoom = 1;
    if (currentTheme() !== themeKey) { applyPalette(); }
    try { ensurePhotoOrbs(); } catch (e) {}
    camera.position.z = 16 * zoom;
    resize();
    pmat.opacity = 1;
    hmat.opacity = 0.34;
    canvas.classList.add("sg-on");
    document.documentElement.classList.add("sg-merry-scene");
    scatter();
    for (var i = 0; i < ornItems.length; i++) {
      var it = ornItems[i];
      it.scale = 0;
      it.from = { x: Math.cos(it.ph) * 26, y: rnd(-8, 8), z: Math.sin(it.ph) * 26 };
      it.obj.position.set(it.from.x, it.from.y, it.from.z);
      it.obj.scale.set(0, 0, 0);
    }
    if (!raf) { raf = requestAnimationFrame(tick); }
    clearTimeout(hideTimer);
    hideTimer = 0;
    if (!pinned) {
      hideTimer = setTimeout(function () { window.__sgMerry(false); }, 12000);
    }
  }

  function stop() {
    active = false;
    setCursor(false);
    settled = false;
    closeOwnDialog();
    document.documentElement.classList.remove("sg-plain-photo");
    try { window.dispatchEvent(new Event("sg-merry-stop")); } catch (e0) {}
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (canvas) { canvas.classList.remove("sg-on"); }
    document.documentElement.classList.remove("sg-merry-scene");
    if (pmat) { pmat.opacity = 0; }
    if (hmat) { hmat.opacity = 0; }
    clearTimeout(hideTimer);
    hideTimer = 0;
    fadeStart = -1;
    pinned = false;
    if (renderer && scene && camera) { renderer.render(scene, camera); }
  }

  function requestOn() {
    ensureDom();
    want = true;
    if (ready) { activate(); return; }
    if (loading) { return; }
    loading = true;
    import(THREE_URL).then(function (mod) {
      THREE = mod;
      try { build(); } catch (e) {
        loading = false; ready = false;
        try { document.title = "ERR " + (e && e.message); } catch (err) {}
      }
    }).catch(function () {
      loading = false; ready = false;
    });
  }

  function requestOff(force) {
    want = false;
    if (pinned && !force) { return; }
    if (!ready || !active) {
      document.documentElement.classList.remove("sg-merry-scene");
      if (canvas) { canvas.classList.remove("sg-on"); }
      return;
    }
    if (fadeStart > 0) { return; }
    fadeStart = performance.now();
    if (!raf) { raf = requestAnimationFrame(tick); }
    clearTimeout(hideTimer);
    hideTimer = 0;
  }

  window.__sgMerry = function (on) {
    if (on) { requestOn(); } else { requestOff(); }
  };

  /* 形态栏「圣诞祝福」：常驻展示，点其它形态 / 再点一次 / Esc 退出 */
  window.__sgPinned = false;
  window.__sgBlessing = function (on) {
    window.__sgPinned = !!on;
    if (on) {
      pinned = true;
      requestOn();
    } else {
      pinned = false;
      requestOff(true);
    }
  };

  window.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      var dlg0 = document.getElementById("photo-dialog");
      if (dlg0 && dlg0.open) { return; }   /* 先关照片，不退出祝福 */
    }
    if (e.key === "Escape" && active) {
      if (pinned) { window.__sgBlessing(false); } else { window.__sgMerry(false); }
    }
  });

  /* 调试：读粒子点径 / 缩放 / 相机距离 */
  window.__sgMerryDebug = function () {
    var d = {
      zoom: +zoom.toFixed(3),
      psize: pmat ? +pmat.size.toFixed(4) : null,
      camz: camera ? +camera.position.z.toFixed(2) : null,
      scale: group ? +group.scale.x.toFixed(4) : null,
      ratio: (group && camera) ? +(group.scale.x / camera.position.z).toFixed(5) : null,
      W: W, H: H
    };
    var el = document.getElementById("sg-dbg");
    if (!el) {
      el = document.createElement("div");
      el.id = "sg-dbg";
      el.style.cssText = "position:fixed;left:2px;top:2px;z-index:99;font:11px monospace;color:#0f0;background:#000a;padding:2px;pointer-events:none";
      document.body.appendChild(el);
    }
    el.textContent = JSON.stringify(d);
    return d;
  };
  if (/(?:\?|&)dbg=1/.test(location.search)) {
    setInterval(function () { try { window.__sgMerryDebug(); } catch (e4) {} }, 700);
  }

  /* 照片库变化（photo-plus.js 换了照片）时重建照片球 */
  window.addEventListener("sg-photos", function () {
    try { ensurePhotoOrbs(); } catch (e3) {}
  });

  /* 调试：?blessoff=秒数 → 到点自动退出祝福，验证退出后引擎画面恢复 */
  var offSec = /(?:\?|&)blessoff=([\d.]+)/.exec(location.search);
  if (offSec) {
    setTimeout(function () { window.__sgBlessing(false); }, (+offSec[1]) * 1000);
  }

  /* 调试：?sgpick=1 进场后自动点一次第一个照片球（用它的投影坐标） */
  if (/(?:\?|&)sgpick=/.test(location.search)) {
    var pickDone = false;
    var pickTimer = setInterval(function () {
      if (pickDone || !active || !photoObjs.length || !camera) { return; }
      pickDone = true;
      clearInterval(pickTimer);
      var v = new THREE.Vector3();
      photoObjs[0].getWorldPosition(v);
      v.project(camera);
      var rect = renderer.domElement.getBoundingClientRect();
      var sx = rect.left + (v.x * 0.5 + 0.5) * rect.width;
      var sy = rect.top + (-v.y * 0.5 + 0.5) * rect.height;
      pickPhotoBall(sx, sy);
    }, 900);
  }
})();











































