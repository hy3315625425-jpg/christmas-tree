/* 手机端手势状态小提示
 * 引擎把「未检测到手 / 已检测到手」写在设置面板里的 #gesture，
 * 手机上设置面板是收起的，用户看不到任何反馈 —— 这里把它镜像到左下角小胶囊。
 * 只在手机（<=760px）且摄像头真的出画面后显示。
 */
(function () {
  "use strict";

  var chip = null;
  var hideTimer = 0;

  function ensureChip() {
    if (chip) { return chip; }
    chip = document.createElement("div");
    chip.id = "sg-gesture-hud";
    chip.style.cssText = [
      "position:fixed;left:12px;bottom:calc(96px + env(safe-area-inset-bottom,0px));z-index:44",
      "padding:5px 10px;border-radius:999px;font-size:11px;letter-spacing:.06em",
      "background:rgba(9,17,13,.72);border:1px solid rgba(214,178,122,.22);color:#d8c8a4",
      "backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);opacity:0;",
      "transition:opacity .25s ease;pointer-events:none;white-space:nowrap"
    ].join(";");
    document.body.appendChild(chip);
    return chip;
  }

  function show(text) {
    if (!window.matchMedia("(max-width: 760px)").matches) { return; }
    var el = ensureChip();
    if (el.textContent !== text) { el.textContent = text; }
    el.style.opacity = "1";
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () { el.style.opacity = "0"; }, 8000);
  }

  function hide() {
    if (chip) { chip.style.opacity = "0"; }
  }

  function cameraLive() {
    var v = document.querySelector("video");
    if (!v || !v.srcObject) { return false; }
    return v.videoWidth > 0 && v.videoHeight > 0;
  }

  function boot() {
    var g = document.getElementById("gesture");
    if (!g) { setTimeout(boot, 600); return; }

    var fpsEl = document.getElementById("fps");

    var compose = function () {
      var t = (g.textContent || "").trim();
      /* 本版是右手单手操作，引擎文案里的「左手」只是内部角色名，显示时统一成右手 */
      if (t) { t = t.replace(/左手/g, "右手"); }
      var f = fpsEl ? (fpsEl.textContent || "").trim() : "";
      if (!t) { return ""; }
      /* fps 里有「—」说明还没跑起来 */
      return f && !/^—/.test(f) ? t + " · " + f.replace(/\s+/g, "") : t;
    };

    var last = "";
    var push = function () {
      var t = compose();
      if (!t || t === last) { return; }
      last = t;
      if (cameraLive()) { show(t); }
    };
    try {
      new MutationObserver(push).observe(g, { childList: true, characterData: true, subtree: true });
      if (fpsEl) { new MutationObserver(push).observe(fpsEl, { childList: true, characterData: true, subtree: true }); }
    } catch (e) {}

    /* 摄像头关掉后把提示收起 */
    setInterval(function () {
      if (!cameraLive()) { hide(); }
    }, 1500);

    /* 一直识别不到手时给一次提示，避免"以为坏了" */
    var noHandSince = 0;
    var tipped = false;
    var tipEl = null;
    function tip(msg) {
      if (tipEl) { tipEl.remove(); }
      tipEl = document.createElement("div");
      tipEl.style.cssText = [
        "position:fixed;left:50%;bottom:calc(140px + env(safe-area-inset-bottom,0px));transform:translateX(-50%)",
        "max-width:82vw;z-index:9997;padding:10px 14px;border-radius:12px;text-align:center",
        "background:rgba(10,20,16,.94);border:1px solid rgba(214,178,122,.28);color:#f0e5cd",
        "font-size:12px;line-height:1.6;box-shadow:0 10px 28px rgba(0,0,0,.45)"
      ].join(";");
      tipEl.textContent = msg;
      document.body.appendChild(tipEl);
      setTimeout(function () { if (tipEl) { tipEl.style.opacity = "0"; } }, 7000);
      setTimeout(function () { if (tipEl) { tipEl.remove(); tipEl = null; } }, 7400);
    }

    setInterval(function () {
      if (!cameraLive()) { noHandSince = 0; tipped = false; return; }
      var txt = (g.textContent || "").trim();
      var noHand = /未检测|等待/.test(txt);
      if (!noHand) { noHandSince = 0; tipped = false; return; }
      if (!noHandSince) { noHandSince = Date.now(); return; }
      if (!tipped && Date.now() - noHandSince > 9000) {
        tipped = true;
        tip("没识别到手：把手掌正对镜头、离 40–80cm，光别在背后。");
      }
    }, 2000);

    /* 用着别让手机自动锁屏 */
    if (navigator.wakeLock) {
      var relock = function () {
        if (document.visibilityState === "visible") {
          navigator.wakeLock.request("screen").catch(function () {});
        }
      };
      relock();
      document.addEventListener("visibilitychange", relock);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(boot, 1200); });
  } else {
    setTimeout(boot, 1200);
  }
})();