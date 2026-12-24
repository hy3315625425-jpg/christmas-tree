/* 手机端摄像头兼容补丁
 * 1) 强制 video 元素带 muted + playsinline，避免 iOS 播放时全屏劫持
 * 2) 未指定摄像头朝向时优先前置（自拍镜头），失败退回任意可用摄像头
 * 只在窄屏或触屏设备上生效，桌面不受影响
 */
(function () {
  "use strict";

  var narrow =
    (window.matchMedia && window.matchMedia("(max-width: 900px)").matches) ||
    (navigator.maxTouchPoints || 0) > 0;
  var devForce = /[?&]fakecam=/.test(location.search);
  var mobileLike = narrow || devForce;
  if (!mobileLike) { return; }

  /* ---- 1. video 元素兜底 ---- */
  function harden(v) {
    if (!v || !v.tagName || v.tagName.toUpperCase() !== "VIDEO") { return v; }
    try {
      v.muted = true;
      v.setAttribute("muted", "");
      v.setAttribute("playsinline", "");
      v.setAttribute("webkit-playsinline", "");
      v.setAttribute("autoplay", "");
      v.autoplay = true;
      v.playsInline = true;
      v.setAttribute("disablepictureinpicture", "");
      v.setAttribute("controlslist", "nodownload nofullscreen");
    } catch (e) {}
    return v;
  }
  var createEl = document.createElement.bind(document);
  document.createElement = function (tag, opts) {
    var el = createEl(tag, opts);
    if (String(tag).toLowerCase() === "video") { harden(el); }
    return el;
  };
  document.addEventListener("DOMContentLoaded", function () {
    var vs = document.querySelectorAll("video");
    for (var i = 0; i < vs.length; i++) { harden(vs[i]); }
  });

  /* ---- 2. 前置摄像头优先 ---- */
  var md = navigator.mediaDevices;
  if (!md || typeof md.getUserMedia !== "function") { return; }

  function preferFront(c) {
    if (!c || !c.video) { return c; }
    if (c.video === true) {
      c.video = { facingMode: { ideal: "user" } };
    } else if (typeof c.video === "object") {
      if (!c.video.facingMode && !c.video.deviceId) { c.video.facingMode = { ideal: "user" }; }
      /* 手机端不必吃 1280×720：降到 640×480 让识别跑得更快更稳 */
      var big = function (v) { return v === undefined || (v && (v.ideal || v.max) > 720); };
      if (big(c.video.width)) { c.video.width = { ideal: 640 }; }
      if (big(c.video.height)) { c.video.height = { ideal: 480 }; }
      if (!c.video.frameRate) { c.video.frameRate = { ideal: 30 }; }
    }
    return c;
  }

  var orig = md.getUserMedia.bind(md);
  md.getUserMedia = function (constraints) {
    var c;
    try { c = preferFront(constraints); } catch (e) { c = constraints; }
    return orig(c).catch(function (err) {
      var name = err && err.name;
      if (name === "OverconstrainedError" || name === "NotFoundError" || name === "TypeError") {
        return orig({ video: true, audio: false });
      }
      throw err;
    });
  };

  /* ---- 3. 手机上 #status 是隐藏的，失败原因改用浮层提示 ---- */
  var toastEl = null;
  var toastTimer = 0;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.id = "sg-toast";
      toastEl.style.cssText = [
        "position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translateX(-50%)",
        "max-width:80vw;z-index:9998;padding:10px 14px;border-radius:12px;text-align:center",
        "background:rgba(10,20,16,.94);border:1px solid rgba(214,178,122,.3);color:#f0e5cd",
        "font-size:12px;line-height:1.6;box-shadow:0 10px 28px rgba(0,0,0,.45)",
        "opacity:0;transition:opacity .22s ease;pointer-events:none"
      ].join(";");
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    requestAnimationFrame(function () { toastEl.style.opacity = "1"; });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.style.opacity = "0"; }, 6000);
  }

  var FAIL_RE = /没有找到|失败|拒绝|权限|https|不支持|未授权|未连接|error/i;
  function watchStatus() {
    var st = document.getElementById("status");
    if (!st) { setTimeout(watchStatus, 600); return; }
    var last = (st.textContent || "").trim();
    var push = function () {
      var t = (st.textContent || "").trim();
      if (t && t !== last) {
        last = t;
        if (FAIL_RE.test(t)) { toast(t); }
      }
    };
    try {
      new MutationObserver(push).observe(st, { childList: true, characterData: true, subtree: true });
    } catch (e) {}
    push();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(watchStatus, 800); });
  } else {
    setTimeout(watchStatus, 800);
  }

  /* ---- 4. 送进识别的帧：统一走 canvas，顺手做暗光提亮（Safari 也不支持 video 直传） ---- */
  var frameCanvas = document.createElement("canvas");
  var frameCtx = frameCanvas.getContext("2d");
  var probeCanvas = document.createElement("canvas");
  probeCanvas.width = 64; probeCanvas.height = 36;
  var probeCtx = probeCanvas.getContext("2d");
  var dimScene = false;
  var lumaTick = 0;

  /* 只在 canvas 兜底路径里顺带量亮度，别在主线程上频繁读像素（会拖慢整条管线） */
  function measureLuma(src) {
    try {
      probeCtx.drawImage(src, 0, 0, 64, 36);
      var d = probeCtx.getImageData(0, 0, 64, 36).data;
      var sum = 0;
      for (var i = 0; i < d.length; i += 4) {
        sum += d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      }
      var luma = sum / (64 * 36);
      window.__sgLuma = Math.round(luma);
      dimScene = luma < 82;
    } catch (e) {}
  }

  (function () {
    if (typeof window.createImageBitmap !== "function") { return; }
    var native = window.createImageBitmap;

    function frameFrom(v, opts) {
      return new Promise(function (resolve, reject) {
        var w = v.videoWidth || v.width, h = v.videoHeight || v.height;
        if (!w || !h) { reject(new Error("video not ready")); return; }
        if (frameCanvas.width !== w || frameCanvas.height !== h) {
          frameCanvas.width = w; frameCanvas.height = h;
        }
        lumaTick += 1;
        if (lumaTick % 30 === 1) { measureLuma(v); }
        try {
          if (dimScene && "filter" in frameCtx) { frameCtx.filter = "brightness(1.22) contrast(1.1)"; }
          frameCtx.drawImage(v, 0, 0, w, h);
          if (frameCtx.filter && frameCtx.filter !== "none") { frameCtx.filter = "none"; }
        } catch (e) { reject(e); return; }
        var p;
        try { p = opts ? native.call(window, frameCanvas, opts) : native.call(window, frameCanvas); }
        catch (e) { reject(e); return; }
        p.then(resolve, function () {
          try { native.call(window, frameCanvas).then(resolve, reject); } catch (e) { reject(e); }
        });
      });
    }
    window.__sgCibFromVideo = frameFrom;

    window.createImageBitmap = function (src, opts) {
      var isVideo = src && src.tagName && String(src.tagName).toUpperCase() === "VIDEO";
      if (!isVideo) {
        try {
          return arguments.length > 1 ? native.call(window, src, opts) : native.call(window, src);
        } catch (e) { return Promise.reject(e); }
      }
      /* 优先走浏览器原生快路径；只有失败（Safari 不支持 video 源）才落到 canvas */
      var p;
      try {
        p = arguments.length > 1 ? native.call(window, src, opts) : native.call(window, src);
      } catch (e) {
        window.__sgCIB = (window.__sgCIB || 0) + 1;
        return frameFrom(src, opts);
      }
      if (!p || typeof p.catch !== "function") { return p; }
      return p.catch(function () {
        window.__sgCIB = (window.__sgCIB || 0) + 1;
        return frameFrom(src, opts);
      });
    };
  })();

  /* ---- 5. 手势灵敏度：默认 0.28 太"犹豫"，手机端放宽到 0.32（更容易触发捏合） ---- */
  function tunePinch() {
    var th = document.getElementById("threshold");
    if (!th) { setTimeout(tunePinch, 800); return; }
    if (String(th.value) === "0.28") {
      th.value = "0.32";
      try {
        th.dispatchEvent(new Event("input", { bubbles: true }));
        th.dispatchEvent(new Event("change", { bubbles: true }));
      } catch (e) {}
    }
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(tunePinch, 1500); });
  } else {
    setTimeout(tunePinch, 1500);
  }

  /* ---- 4. 排障开关：?fakecam=图片路径 用一张静态图假冒摄像头 ---- */
  var fm = /[?&]fakecam=([^&]+)/.exec(location.search);
  if (fm && md && md.getUserMedia) {
    var src = decodeURIComponent(fm[1]);
    var img = new Image();
    var cv2 = document.createElement("canvas");
    cv2.width = 640; cv2.height = 480;
    var ctx2 = cv2.getContext("2d");
    var list = src.split("|");
    var idx = 0;
    var imgs = list.map(function (u) {
      var im = new Image();
      im.src = u;
      return im;
    });
    img = imgs[0];
    if (imgs.length > 1) {
      setInterval(function () {
        idx = (idx + 1) % imgs.length;
        img = imgs[idx];
      }, 1500);
    }
    var paint = function () {
      ctx2.fillStyle = "#eceff1";
      ctx2.fillRect(0, 0, 640, 480);
      var w = img.naturalWidth || 1, h = img.naturalHeight || 1;
      var s = Math.min(480 / h, 640 / w);
      ctx2.drawImage(img, (640 - w * s) / 2, (480 - h * s) / 2, w * s, h * s);
      requestAnimationFrame(paint);
    };
    img.onload = paint;
    img.src = list[0];
    var fakeStream = cv2.captureStream(30);
    md.getUserMedia = function () { return Promise.resolve(fakeStream); };
  }
})();