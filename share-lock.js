/* 拾光圣诞 · 分享版锁定脚本
 * 只在分享包里出现，作用：
 * 1) 锁定"上传照片"与"设置"面板，只保留配色 / 手势 / 形态切换 / 全屏 / 画质
 * 2) 把主人打包时的照片作为固定内容注入（模拟一次本地上传）
 * 3) 主题切换改为存在本机 localStorage，刷新后由本脚本覆盖 custom-config.json 返回
 * 依赖：window.__SG_SHARE_DATA__（由 share-data.js 提供）
 */
(function () {
  "use strict";

  var DATA = window.__SG_SHARE_DATA__ || {};
  var THEME_KEY = "sg-share-theme";
  window.__SG_SHARE__ = true;

  /* ---------- 0. 先把主人调好的光效写进本机存储，再让引擎启动 ---------- */
  try {
    if (DATA.lighting) {
      localStorage.setItem("christmas-lighting-v1", DATA.lighting);
      var ver = (DATA.config && DATA.config.configVersion) || "";
      if (ver) { localStorage.setItem("christmas-lighting-config-version", ver); }
    }
  } catch (e) {}

  /* ---------- 1. 拦截配置读取，注入本地选择的主题 ---------- */
  var nativeFetch = window.fetch ? window.fetch.bind(window) : null;
  if (nativeFetch) {
    window.fetch = function (input, init) {
      var url = "";
      try {
        url = typeof input === "string" ? input : (input && input.url) || "";
      } catch (e) { url = ""; }
      if (url.indexOf("custom-config.json") >= 0) {
        var cfg = {};
        var base = DATA.config || {};
        for (var k in base) { if (Object.prototype.hasOwnProperty.call(base, k)) { cfg[k] = base[k]; } }
        try {
          var picked = localStorage.getItem(THEME_KEY);
          if (picked) { cfg.theme = picked; }
        } catch (e) {}
        return Promise.resolve(new Response(JSON.stringify(cfg), {
          status: 200,
          headers: { "Content-Type": "application/json; charset=utf-8" }
        }));
      }
      return nativeFetch(input, init);
    };
  }

  /* ---------- 2. 锁定样式 ---------- */
  var LOCK_CSS = [
    "label.upload-button,#photos{display:none !important}",
    "#settings-toggle,#settings-drawer{display:none !important}",
    "#photo-order-settings{display:none !important}",
    "#photo-shortcuts,#photo-status{display:none !important}",
    "#sg-photo-toggle{display:none !important}",
    "body.sg-share .intro p{margin-bottom:0}"
  ].join("\n");

  function injectCSS() {
    if (document.getElementById("sg-share-lock")) { return; }
    var style = document.createElement("style");
    style.id = "sg-share-lock";
    style.textContent = LOCK_CSS;
    (document.head || document.documentElement).appendChild(style);
    document.body.classList.add("sg-share");
  }

  /* ---------- 3. 阻止拖拽 / 粘贴塞图 ---------- */
  function blockDrop() {
    ["dragover", "drop"].forEach(function (type) {
      document.addEventListener(type, function (e) { e.preventDefault(); }, true);
    });
    document.addEventListener("paste", function (e) { e.preventDefault(); }, true);
  }

  /* ---------- 4. 把照片当作一次本地上传注入 ---------- */
  function dataURLtoFile(dataUrl, name) {
    var comma = dataUrl.indexOf(",");
    var head = dataUrl.slice(0, comma);
    var body = dataUrl.slice(comma + 1);
    var mime = (head.match(/:(.*?);/) || [])[1] || "image/jpeg";
    var bin = atob(body);
    var len = bin.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) { bytes[i] = bin.charCodeAt(i); }
    return new File([bytes], name, { type: mime });
  }

  function photoCount() {
    var box = document.getElementById("photo-shortcuts");
    return box ? box.querySelectorAll("button").length : 0;
  }

  function tryInject() {
    var list = (DATA.photos || []).filter(function (p) { return typeof p === "string" && p.indexOf("data:image") === 0; });
    if (!list.length) { return true; }
    var input = document.getElementById("photos");
    if (!input) { return false; }
    if (input.dataset.sgSeeded === "1") { return true; }
    var dt = null;
    try { dt = new DataTransfer(); } catch (e) { return true; }
    for (var i = 0; i < list.length; i++) {
      try { dt.items.add(dataURLtoFile(list[i], "memory-" + (i + 1) + ".jpg")); } catch (e) {}
    }
    if (!dt.files || !dt.files.length) { return true; }
    try {
      input.files = dt.files;
    } catch (e) { return true; }
    input.dataset.sgSeeded = "1";
    try {
      input.dispatchEvent(new Event("change", { bubbles: true }));
    } catch (e) {}
    return false;
  }

  function seedPhotos() {
    var attempts = 0;
    var done = false;
    var tick = function () {
      if (done) { return; }
      attempts += 1;
      var finished = tryInject();
      if (finished && photoCount() > 0) { done = true; return; }
      if (attempts > 18) { done = true; return; }
      setTimeout(tick, 600);
    };
    setTimeout(tick, 900);
  }

  /* ---------- 5. 文案微调 ---------- */
  function tweakText() {
    var privacy = document.querySelector(".privacy");
    if (privacy && DATA.greeting) { privacy.textContent = DATA.greeting; }
    var status = document.getElementById("photo-status");
    if (status) { watchStatus(status); }
    if (DATA.title) { document.title = DATA.title; }
  }

  /* 导入照片时引擎会写"已导入 N 张照片…刷新后需重新选择"，分享版改成固定提示 */
  function watchStatus(node) {
    var want = "点开树上的照片球，看看这些回忆";
    if (node.textContent !== want) { node.textContent = want; }
    if (node.dataset.sgWatch === "1") { return; }
    node.dataset.sgWatch = "1";
    var mo = new MutationObserver(function () {
      if (node.textContent !== want) { node.textContent = want; }
    });
    mo.observe(node, { childList: true, characterData: true, subtree: true });
    setTimeout(function () {
      mo.disconnect();
      node.textContent = want;
    }, 15000);
  }

  function boot() {
    injectCSS();
    blockDrop();
    tweakText();
    seedPhotos();
    window.addEventListener("load", function () {
      injectCSS();
      tweakText();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();