/* 拾光圣诞 · 配色面板
 * 点击色板 → POST /api/theme → 无闪屏过渡后重建场景
 * 说明：该引擎的配色在场景构建时烘焙进粒子，切换需重建 WebGL 场景，
 * 因此用过渡遮罩掩盖重建间隙，避免黑屏/白闪。
 */
(function () {
  "use strict";

  var THEMES = [
    { key: "classic",   name: "经典松绿", accent: "#3f7a55", grad: "radial-gradient(circle at 30% 26%, rgba(255,255,255,.42), rgba(255,255,255,0) 44%), radial-gradient(circle at 74% 78%, rgba(217,178,106,.92), rgba(217,178,106,0) 58%), linear-gradient(145deg,#2f5d43,#17301f)" },
    { key: "ice",       name: "冰雪星蓝", accent: "#8fc3ea", grad: "radial-gradient(circle at 30% 26%, rgba(255,255,255,.75), rgba(255,255,255,0) 46%), radial-gradient(circle at 74% 78%, rgba(186,222,252,.9), rgba(186,222,252,0) 60%), linear-gradient(145deg,#e8f4ff,#7fb6e6)" },
    { key: "rose",      name: "樱花粉金", accent: "#eea2b8", grad: "radial-gradient(circle at 30% 26%, rgba(255,255,255,.62), rgba(255,255,255,0) 46%), radial-gradient(circle at 74% 78%, rgba(247,216,168,.88), rgba(247,216,168,0) 60%), linear-gradient(145deg,#ffe4ec,#e896b0)" },
    { key: "champagne", name: "鎏金星夜", accent: "#d2ab68", grad: "radial-gradient(circle at 30% 26%, rgba(255,255,255,.55), rgba(255,255,255,0) 46%), radial-gradient(circle at 74% 78%, rgba(255,242,206,.9), rgba(255,242,206,0) 60%), linear-gradient(145deg,#f7e6b8,#b98f45)" },
    { key: "violet",    name: "紫晶星夜", accent: "#b18cf0", grad: "radial-gradient(circle at 30% 26%, rgba(255,255,255,.6), rgba(255,255,255,0) 46%), radial-gradient(circle at 74% 78%, rgba(214,178,255,.92), rgba(214,178,255,0) 60%), linear-gradient(145deg,#cbb4f7,#5b3a9e)" }
  ];

  var SWITCH_KEY = "sg-theme-switch";

  var STYLE = [
    "#sg-theme-panel{position:fixed;left:20px;bottom:56px;z-index:40;",
    "background:linear-gradient(180deg,rgba(13,24,19,.92),rgba(8,16,13,.86));border:1px solid rgba(214,178,122,.2);border-radius:14px;",
    "padding:12px 14px 13px;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);",
    "box-shadow:0 12px 28px rgba(0,0,0,.42),inset 0 1px 0 rgba(255,255,255,.04);",
    "color:#e9e3d4;font-family:inherit;user-select:none;-webkit-user-select:none;transition:opacity .2s ease}",
    "#sg-theme-panel.sg-collapsed{padding-bottom:12px}",
    "#sg-theme-head{display:flex;align-items:center;gap:9px;cursor:pointer}",
    "#sg-theme-head .sg-cap{font-size:10.5px;letter-spacing:.18em;color:#8d9a8b}",
    "#sg-theme-head .sg-sep{width:1px;height:10px;background:linear-gradient(180deg,rgba(214,178,122,0),rgba(214,178,122,.5),rgba(214,178,122,0))}",
    "#sg-theme-head .sg-name{font-size:13.5px;letter-spacing:.1em;color:#f3e9d3}",
    "#sg-theme-head .sg-chev{margin-left:auto;width:20px;height:20px;border-radius:50%;border:1px solid rgba(214,178,122,.2);",
    "background:rgba(255,255,255,.02);color:#c9b48a;font-size:10px;line-height:1;display:flex;align-items:center;",
    "justify-content:center;cursor:pointer;padding:0;transition:transform .22s ease,background .2s ease,border-color .2s ease}",
    "#sg-theme-head .sg-chev:hover{background:rgba(214,178,122,.12);border-color:rgba(214,178,122,.42)}",
    "#sg-theme-panel.sg-collapsed .sg-chev{transform:rotate(-90deg)}",
    "#sg-theme-grid{display:flex;gap:12px;margin-top:11px;padding-top:11px;border-top:1px solid rgba(214,178,122,.1);",
    "overflow:hidden;max-height:80px;transition:max-height .24s ease,opacity .2s ease,margin .24s ease,padding .24s ease;opacity:1}",
    "#sg-theme-panel.sg-collapsed #sg-theme-grid{max-height:0;margin-top:0;padding-top:0;border-top-color:transparent;opacity:0}",
    "#sg-theme-grid button{width:30px;height:30px;border-radius:50%;border:none;padding:0;cursor:pointer;position:relative;",
    "background:transparent;box-shadow:none;display:flex;align-items:center;justify-content:center;isolation:isolate}",
    "#sg-theme-grid button::before{content:'';display:block;width:24px;height:24px;border-radius:50%;",
    "background:var(--sg-grad);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18),0 1px 3px rgba(0,0,0,.42);",
    "transition:transform .18s ease}",
    "#sg-theme-grid button:hover::before{transform:scale(1.08)}",
    "#sg-theme-grid button.sg-active{z-index:2}",
    "#sg-theme-grid button.sg-active::after{content:'';position:absolute;inset:0;border-radius:50%;",
    "border:1px solid rgba(240,226,196,.85);pointer-events:none}",
    "#sg-theme-grid button.sg-loading{z-index:3}",
    "#sg-theme-grid button.sg-loading::after{content:'';position:absolute;inset:0;border-radius:50%;",
    "border:2px solid rgba(255,255,255,.18);border-top-color:#fff;animation:sg-spin .7s linear infinite}",
    "@keyframes sg-spin{to{transform:rotate(360deg)}}",
    "#sg-theme-tip{font-size:10.5px;color:#8a9689;margin-top:8px;letter-spacing:.06em;height:0;overflow:hidden;transition:height .2s ease}",
    "#sg-theme-tip.sg-show{height:13px}",
    "#sg-switch{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;",
    "background:radial-gradient(circle at 50% 42%, rgba(217,178,106,.12), rgba(217,178,106,0) 58%), #050c09;",
    "opacity:0;transition:opacity .18s ease;pointer-events:none;font-family:inherit}",
    "#sg-switch.sg-on{opacity:1;pointer-events:auto}",
    "html.sg-switching #loading{visibility:hidden !important}",
    "#sg-switch .sg-box{display:flex;flex-direction:column;align-items:center;gap:16px;transform:translateY(-3vh)}",
    "#sg-switch .sg-ring{width:46px;height:46px;border-radius:50%;border:2px solid rgba(255,255,255,.12);",
    "border-top-color:var(--sg-accent,#d9b26a);animation:sg-spin .8s linear infinite}",
    "#sg-switch .sg-txt{font-size:15px;letter-spacing:.1em;color:#efe6d2}",
    "#sg-switch .sg-sub{font-size:11px;letter-spacing:.14em;color:#78857a;text-transform:none}",
    "html:fullscreen #sg-theme-panel{display:none}",
    /* 紫晶星夜：引擎没有第五套烘焙配色，这里对场景 canvas 做一次紫调映射，界面与雪花不受影响 */
    "html.sg-violet #scene canvas{filter:sepia(.55) hue-rotate(212deg) saturate(2.18) brightness(1.06)}",
    "html.sg-violet{background:#0a0614}",
    "@media(max-width:760px){#sg-theme-panel{left:12px;bottom:calc(134px + env(safe-area-inset-bottom,0px));transform:none;padding:9px 11px}",
    "#sg-theme-grid{gap:7px}#sg-theme-grid button{width:27px;height:27px}}"
  ].join("");

  function themeByKey(key) {
    return THEMES.filter(function (t) { return t.key === key; })[0] || null;
  }

  function injectStyle() {
    var style = document.createElement("style");
    style.textContent = STYLE;
    document.head.appendChild(style);
  }

  function showOverlay(name, accent) {
    var el = document.getElementById("sg-switch");
    if (!el) {
      el = document.createElement("div");
      el.id = "sg-switch";
      el.innerHTML = '<div class="sg-box"><div class="sg-ring"></div>' +
        '<div class="sg-txt"></div><div class="sg-sub">正在重新点亮圣诞树</div></div>';
      document.body.appendChild(el);
    }
    el.style.setProperty("--sg-accent", accent || "#d9b26a");
    el.querySelector(".sg-txt").textContent = "正在换成「" + (name || "新配色") + "」";
    document.documentElement.classList.add("sg-switching");
    requestAnimationFrame(function () { el.classList.add("sg-on"); });
    return el;
  }

  function hideOverlay(el) {
    if (!el) { return; }
    el.classList.remove("sg-on");
    setTimeout(function () {
      el.remove();
      document.documentElement.classList.remove("sg-switching");
    }, 240);
  }

  /* 首帧渲染完成后收起遮罩：等 #loading 隐藏，最多等 6 秒 */
  function whenSceneReady(cb) {
    var loading = document.getElementById("loading");
    var done = false;
    var finish = function () {
      if (done) { return; }
      done = true;
      cb();
    };
    var isHidden = function () {
      if (!loading) { return true; }
      return loading.hidden || getComputedStyle(loading).display === "none" || loading.classList.contains("hidden");
    };
    if (isHidden()) { setTimeout(finish, 260); return; }
    var mo = new MutationObserver(function () { if (isHidden()) { mo.disconnect(); setTimeout(finish, 260); } });
    mo.observe(loading, { attributes: true, attributeFilter: ["hidden", "style", "class"] });
    setTimeout(function () { mo.disconnect(); finish(); }, 6000);
  }

  function applyTheme(key, name, accent) {
    var grid = document.getElementById("sg-theme-grid");
    if (grid) {
      Array.prototype.forEach.call(grid.children, function (b) {
        b.classList.toggle("sg-loading", b.dataset.theme === key);
      });
    }
    var tip = document.getElementById("sg-theme-tip");
    if (tip) { tip.textContent = "正在切换…"; tip.classList.add("sg-show"); }

    showOverlay(name, accent);
    if (window.__sgSetViolet) { window.__sgSetViolet(key === "violet"); }
    try { localStorage.setItem("sg-pick-theme", key); } catch (e) {}
    try { sessionStorage.setItem(SWITCH_KEY, JSON.stringify({ name: name, accent: accent })); } catch (e) {}

    /* 分享版没有服务端，主题存在本机，刷新后由 share-lock.js 覆盖配置返回 */
    if (window.__SG_SHARE__) {
      try { localStorage.setItem("sg-share-theme", key); } catch (e) {}
      setTimeout(function () { location.reload(); }, 80);
      return;
    }

    /* 紫晶星夜是图层调色，引擎本身没有这套配色：服务端只落一个基础配色，紫色由本机记录 */
    var apiTheme = key === "violet" ? "classic" : key;
    fetch("/api/theme", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: apiTheme })
    })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res && res.ok) {
          setTimeout(function () { location.reload(); }, 80);
        } else {
          throw new Error("bad response");
        }
      })
      .catch(function () {
        try { sessionStorage.removeItem(SWITCH_KEY); } catch (e) {}
        hideOverlay(document.getElementById("sg-switch"));
        if (grid) {
          Array.prototype.forEach.call(grid.children, function (b) { b.classList.remove("sg-loading"); });
        }
        if (tip) { tip.textContent = "切换失败，请重试"; }
      });
  }

  function restoreOverlayIfNeeded() {
    var raw = null;
    try { raw = sessionStorage.getItem(SWITCH_KEY); } catch (e) {}
    if (!raw) { return; }
    try { sessionStorage.removeItem(SWITCH_KEY); } catch (e) {}
    var data = {};
    try { data = JSON.parse(raw) || {}; } catch (e) {}
    var el = showOverlay(data.name, data.accent);
    whenSceneReady(function () {
      hideOverlay(el);
    });
  }

  function build() {
    if (document.getElementById("sg-theme-panel")) { return; }
    injectStyle();

    var panel = document.createElement("div");
    panel.id = "sg-theme-panel";
    panel.setAttribute("role", "group");
    panel.setAttribute("aria-label", "配色主题");

    var head = document.createElement("div");
    head.id = "sg-theme-head";

    var cap = document.createElement("span");
    cap.className = "sg-cap";
    cap.textContent = "配色";

    var sep = document.createElement("span");
    sep.className = "sg-sep";

    var name = document.createElement("span");
    name.className = "sg-name";
    name.textContent = "···";

    var chev = document.createElement("button");
    chev.className = "sg-chev";
    chev.type = "button";
    chev.setAttribute("aria-label", "收起或展开配色面板");
    chev.textContent = "⌄";

    head.appendChild(cap);
    head.appendChild(sep);
    head.appendChild(name);
    head.appendChild(chev);

    var grid = document.createElement("div");
    grid.id = "sg-theme-grid";

    THEMES.forEach(function (t) {
      var b = document.createElement("button");
      b.type = "button";
      b.title = t.name;
      b.setAttribute("aria-label", t.name);
      b.dataset.theme = t.key;
      b.style.setProperty("--sg-grad", t.grad);
      b.addEventListener("click", function () {
        if (b.classList.contains("sg-active") || b.classList.contains("sg-loading")) { return; }
        applyTheme(t.key, t.name, t.accent);
      });
      grid.appendChild(b);
    });

    var tip = document.createElement("div");
    tip.id = "sg-theme-tip";

    panel.appendChild(head);
    panel.appendChild(grid);
    panel.appendChild(tip);

    var mark = document.getElementById("sg-theme-panel-anchor");
    if (mark && mark.parentNode) { mark.parentNode.insertBefore(panel, mark.nextSibling); }
    else { document.body.appendChild(panel); }

    head.addEventListener("click", function (e) {
      if (e.target === chev) { return; }
      panel.classList.toggle("sg-collapsed");
    });
    chev.addEventListener("click", function (e) {
      e.stopPropagation();
      panel.classList.toggle("sg-collapsed");
    });

    fetch("/custom-config.json?ts=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.json(); })
      .then(function (c) {
        var cfgKey = c && c.theme ? String(c.theme) : "classic";
        var picked = null;
        try { picked = localStorage.getItem("sg-pick-theme"); } catch (e) {}
        var key = picked || cfgKey;
        if (window.__sgSetViolet) { window.__sgSetViolet(key === "violet"); }
        var hit = themeByKey(key);
        name.textContent = hit ? hit.name : key;
        Array.prototype.forEach.call(grid.children, function (b) {
          b.classList.toggle("sg-active", b.dataset.theme === key);
        });
      })
      .catch(function () { name.textContent = "未知"; });
  }

  /* 尽早挂遮罩，避免重建期间白闪 */
  restoreOverlayIfNeeded();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", build);
  } else {
    build();
  }
})();


