/* 照片扩展：最多 18 张，一张照片一颗球
 * 引擎（app.bundle.js）的照片位数量由配置 photoCount 决定（custom-config.json → 浏览器缓存 christmas-lighting-v1），
 * 所以这里做三件事：
 *   · 用户一次最多选 18 张，全部压缩后存进 localStorage（sg-photos-v1），刷新不丢
 *   · 把引擎照片位数量同步成"实际张数"（几张照片就几个位），再全部喂给引擎 → 树上一张一颗球
 *   · 「圣诞祝福」场景读 window.__sgPhotos，同样一张一颗球
 */
(function () {
  "use strict";

  if (window.__sgPhotoPlusBound) { return; }
  window.__sgPhotoPlusBound = true;

  var MAX = 18;
  var KEY = "sg-photos-v1";
  var ENGINE_MAX = 18;
  var list = [];
  var feeding = false;
  var busy = false;

  window.__sgPhotos = list;

  /* ---------------- 存储 ---------------- */
  function load() {
    var raw = "";
    try { raw = localStorage.getItem(KEY) || ""; } catch (e) { return; }
    if (!raw) { return; }
    try {
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) { return; }
      list.length = 0;
      for (var i = 0; i < arr.length && list.length < MAX; i++) {
        if (typeof arr[i] === "string" && arr[i].indexOf("data:image") === 0) { list.push(arr[i]); }
      }
    } catch (e) {}
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
      return true;
    } catch (e) {}
    /* 超出浏览器配额：先保住大部分，从最早的开始让位，本次仍全部显示 */
    var keep = list.slice();
    while (keep.length > 1) {
      keep.shift();
      try {
        localStorage.setItem(KEY, JSON.stringify(keep));
        toast("浏览器存储有限，已保存最近 " + keep.length + " 张（本次仍显示 " + list.length + " 张）");
        return false;
      } catch (e2) {}
    }
    try { localStorage.removeItem(KEY); } catch (e3) {}
    toast("照片太大，浏览器存不下，本次有效、刷新后需重新选择");
    return false;
  }

  /* ---------------- 引擎照片位数（photoCount） ---------------- */
  function slotsNow() {
    try {
      var o = JSON.parse(localStorage.getItem("christmas-lighting-v1") || "{}");
      var n = parseInt(o.photoCount, 10);
      return isNaN(n) || n < 1 ? 7 : n;
    } catch (e) { return 7; }
  }

  function setSlots(n) {
    try {
      var o = JSON.parse(localStorage.getItem("christmas-lighting-v1") || "{}");
      if (!o || typeof o !== "object") { o = {}; }
      o.photoCount = n;
      localStorage.setItem("christmas-lighting-v1", JSON.stringify(o));
      return true;
    } catch (e) { return false; }
  }

  /* ---------------- 压缩 ---------------- */
  function compress(file) {
    return new Promise(function (res) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var limit = list.length > 9 ? 900 : 1000;
        var w = img.naturalWidth || 800, h = img.naturalHeight || 800;
        var s = Math.min(1, limit / Math.max(w, h));
        var c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(w * s));
        c.height = Math.max(1, Math.round(h * s));
        var g = c.getContext("2d");
        g.fillStyle = "#0b1310";
        g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        var out = "";
        try { out = c.toDataURL("image/jpeg", 0.78); } catch (e) { out = ""; }
        URL.revokeObjectURL(url);
        res(out);
      };
      img.onerror = function () { URL.revokeObjectURL(url); res(""); };
      img.src = url;
    });
  }

  /* ---------------- 给引擎喂前 7 张 ---------------- */
  function dataUrlToFile(dataUrl, name) {
    var parts = String(dataUrl).split(",");
    var mime = /:(.*?);/.exec(parts[0]);
    var bin = atob(parts[1] || "");
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) { arr[i] = bin.charCodeAt(i); }
    return new File([arr], name, { type: (mime && mime[1]) || "image/jpeg" });
  }

  function engineHasOurs() {
    var labels = document.querySelectorAll("#photo-shortcuts button");
    for (var i = 0; i < labels.length; i++) {
      var t = labels[i].getAttribute("aria-label") || "";
      if (t.indexOf("我的照片") >= 0) { return true; }
    }
    return false;
  }

  function feedEngine(tries) {
    if (!list.length) { return; }
    if (engineHasOurs()) { return; }
    var input = document.getElementById("photos");
    if (!input || !window.DataTransfer) { return; }
    try {
      var dt = new DataTransfer();
      for (var i = 0; i < list.length && i < ENGINE_MAX; i++) {
        dt.items.add(dataUrlToFile(list[i], "我的照片" + (i + 1) + ".jpg"));
      }
      feeding = true;
      input.files = dt.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    } catch (e) {
      feeding = false;
      return;
    }
    setTimeout(function () { feeding = false; }, 1500);
    if ((tries || 0) < 3) {
      setTimeout(function () { if (!engineHasOurs()) { feedEngine((tries || 0) + 1); } }, 2600);
    }
  }

  /* ---------------- 小提示 ---------------- */
  var toastEl = null, toastTimer = 0;
  function toast(text) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.id = "sg-photo-toast";
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = text;
    toastEl.classList.add("sg-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("sg-on"); }, 4200);
  }

  var CSS = [
    "#sg-photo-toast{position:fixed;left:50%;bottom:150px;transform:translateX(-50%) translateY(8px);z-index:2147480000;",
    "padding:9px 16px;border-radius:999px;font-size:12.5px;letter-spacing:.02em;line-height:1.4;max-width:82vw;text-align:center;",
    "color:#f3e2bb;background:rgba(10,19,15,.92);border:1px solid rgba(214,178,122,.34);",
    "box-shadow:0 10px 30px rgba(0,0,0,.45);opacity:0;pointer-events:none;transition:opacity .3s ease,transform .3s ease}",
    "#sg-photo-toast.sg-on{opacity:1;transform:translateX(-50%) translateY(0)}"
  ].join("");
  var styleEl = document.createElement("style");
  styleEl.id = "sg-photo-plus-style";
  styleEl.textContent = CSS;
  document.head.appendChild(styleEl);

  /* ---------------- 接管上传 ---------------- */
  function handleChange(e) {
    if (feeding) { return; }
    var input = e.target;
    if (!input || input.id !== "photos") { return; }
    var files = Array.prototype.slice.call(input.files || []);
    if (!files.length) { return; }

    /* 引擎照片位数量固定为 photoCount，先按本次张数收敛，事件继续冒泡给引擎 */
    if (files.length > MAX) {
      try {
        var dt = new DataTransfer();
        for (var i = 0; i < MAX; i++) { dt.items.add(files[i]); }
        input.files = dt.files;
      } catch (err) {}
    }

    busy = true;
    Promise.all(files.slice(0, MAX).map(compress)).then(function (urls) {
      var clean = urls.filter(function (u) { return !!u; });
      list.length = 0;
      for (var k = 0; k < clean.length; k++) { list.push(clean[k]); }
      save();
      busy = false;
      var want = Math.max(1, Math.min(MAX, clean.length));
      if (clean.length && slotsNow() !== want && setSlots(want)) {
        /* 照片位数变了：刷新一次让引擎按新的张数重建照片球，刷新后自动回填 */
        try { window.dispatchEvent(new Event("sg-photos")); } catch (e3) {}
        toast("已放入 " + clean.length + " 张 · 正在排布 " + clean.length + " 颗照片球…");
        setTimeout(function () { location.reload(); }, 900);
        return;
      }
      try { window.dispatchEvent(new Event("sg-photos")); } catch (e2) {}
      if (clean.length) {
        toast("已放入 " + clean.length + " 张照片 · 树上与祝福场景各 " + clean.length + " 颗球");
        watchHint(30000);
      }
    });
  }

  document.addEventListener("change", handleChange, true);

  /* ---------------- 改写引擎自带的照片状态文案 ---------------- */
  /* 引擎会写「已导入 N 张照片…刷新后需重新选择照片。」——我们其实会自动恢复，把这句改写掉 */
  function fixHint() {
    var el = document.getElementById("photo-status");
    if (!el) { return; }
    var t = (el.textContent || "").trim();
    if (t.indexOf("已导入") !== 0 && t.indexOf("已放入") !== 0) { return; }
    var m = /(\d+)\s*张/.exec(t);
    var n = m ? m[1] : String(list.length);
    var want = "已放入 " + n + " 张照片 · 刷新后自动恢复";
    if (t !== want) { el.textContent = want; }
  }

  var hintTimer = 0;
  function watchHint(ms) {
    fixHint();
    if (hintTimer) { return; }
    var stop = Date.now() + (ms || 30000);
    hintTimer = setInterval(function () {
      fixHint();
      if (Date.now() > stop) { clearInterval(hintTimer); hintTimer = 0; }
    }, 900);
  }

  /* 对外：换照片（给别处调用） */
  window.__sgSetPhotos = function (arr) {
    list.length = 0;
    (arr || []).slice(0, MAX).forEach(function (s) { if (s) { list.push(s); } });
    save();
  };

  function boot() {
    load();
    if (!list.length) { return; }
    var want = Math.max(1, Math.min(MAX, list.length));
    if (slotsNow() !== want && setSlots(want)) {
      /* 照片张数和引擎照片位数不一致（例如上次没刷新完就关掉了），对齐一次 */
      location.reload();
      return;
    }
    try { window.dispatchEvent(new Event("sg-photos")); } catch (e) {}
    setTimeout(function () { feedEngine(0); watchHint(30000); }, 2400);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();


