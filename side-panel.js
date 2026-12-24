/* 手机端：把「配色面板 + 形态按钮」收进右侧抽屉
 * - 只在窄屏（<=760px）生效，桌面仍是原来的底部布局
 * - 右侧细把手「配色」，点开滑出，点空白/把手收起
 * - 静置 6 秒把手自动变淡，避免压住圣诞树
 */
(function () {
  "use strict";

  var CSS = [
    "#sg-side{display:contents}",
    "#sg-side-toggle{display:none}",
    "@media(max-width:760px){",
    /* 透明细条：不挡画面，只用一层极淡的暗色托底保证文字可读 */
    "#sg-side{display:flex;flex-direction:column;gap:10px;position:fixed;right:0;top:50%;",
    "transform:translate(110%,-50%);z-index:46;width:106px;max-height:82vh;overflow-y:auto;overflow-x:hidden;",
    "padding:14px 8px 14px 10px;scrollbar-width:none;",
    "background:linear-gradient(90deg,rgba(4,10,7,0),rgba(4,10,7,.42));",
    "border:none;border-radius:0;box-shadow:none;",
    "text-shadow:0 1px 4px rgba(0,0,0,.85),0 0 12px rgba(0,0,0,.55);",
    "transition:transform .28s ease}",
    "#sg-side::-webkit-scrollbar{display:none}",
    "html.sg-side-open #sg-side{transform:translate(0,-50%)}",
    "#sg-side #sg-theme-panel{position:static !important;left:auto !important;right:auto !important;bottom:auto !important;",
    "transform:none !important;width:auto !important;margin:0 !important;padding:0 !important;",
    "background:none !important;border:none !important;box-shadow:none !important;",
    "backdrop-filter:none !important;-webkit-backdrop-filter:none !important}",
    /* 标题竖排成一小条 */
    "#sg-side #sg-theme-head{flex-direction:column;gap:3px;cursor:pointer}",
    "#sg-side #sg-theme-head .sg-cap{font-size:9.5px;letter-spacing:.24em}",
    "#sg-side #sg-theme-head .sg-sep{display:none}",
    "#sg-side #sg-theme-head .sg-name{font-size:12px;letter-spacing:.04em;text-align:center;line-height:1.3}",
    "#sg-side #sg-theme-head .sg-chev{display:none}",
    /* 色板竖排一列 */
    "#sg-side #sg-theme-grid{flex-direction:column;align-items:center;gap:9px;margin-top:9px;",
    "padding-top:10px;max-height:none;border-top:1px solid rgba(214,178,122,.22);overflow:visible}",
    "#sg-side #sg-theme-grid button{width:30px;height:30px}",
    "#sg-side #sg-theme-grid button::before{width:26px;height:26px}",
    /* 形态按钮竖排一列 */
    "#sg-side .shape-dock{position:static !important;left:auto !important;right:auto !important;bottom:auto !important;",
    "transform:none !important;width:auto !important;display:grid !important;grid-template-columns:1fr;gap:6px;",
    "padding:10px 0 0;margin:0;background:none;border:none;box-shadow:none;border-top:1px solid rgba(214,178,122,.22)}",
    "#sg-side .shape-dock button{padding:8px 2px;font-size:11px;min-height:0;min-width:0;border-radius:9px;",
    "background:rgba(6,13,10,.26);border:1px solid rgba(214,178,122,.14);color:#dfd3b6;line-height:1.25}",
    "#sg-side .shape-dock button span{font-size:17px;margin-bottom:3px}",
    "#sg-side .shape-dock button.selected{background:rgba(188,161,100,.26);border-color:rgba(190,170,99,.55);color:#ffe6b4}",
    "#sg-side-toggle{display:flex;align-items:center;justify-content:center;position:fixed;right:0;left:auto;top:46%;",
    "transform:translateY(-50%);width:19px;height:44px;border-radius:8px 0 0 8px;",
    "border:1px solid rgba(214,178,122,.13);border-right:none;background:rgba(9,17,14,.34);",
    "color:rgba(220,199,156,.66);font-size:10px;line-height:1;z-index:45;cursor:pointer;padding:0;",
    "backdrop-filter:blur(3px);transition:right .28s ease,border-radius .28s ease,opacity .45s ease,background .25s ease}",
    "#sg-side-toggle.sg-dim{opacity:.22}",
    "html.sg-side-open #sg-side-toggle{right:106px;opacity:1;border-left:1px solid rgba(214,178,122,.26);",
    "border-right:none;border-radius:8px 0 0 8px;background:rgba(11,21,17,.72)}",
    "#sg-share-btn{bottom:calc(58px + env(safe-area-inset-bottom,0px)) !important}",
    "}"
  ].join("");

  var dimTimer = 0;
  var btn = null;

  function isOpen() { return document.documentElement.classList.contains("sg-side-open"); }
  function isNarrow() { return window.matchMedia("(max-width: 760px)").matches; }

  function sync() {
    if (!btn) { return; }
    btn.innerHTML = isOpen()
      ? '<span aria-hidden="true" style="font-size:13px;line-height:1">✕</span>'
      : '<span aria-hidden="true" style="writing-mode:vertical-rl;letter-spacing:2px;font-size:11px">配色</span>';
    btn.setAttribute("aria-label", isOpen() ? "收起配色与形态" : "打开配色与形态");
  }

  function wake() {
    if (btn) { btn.classList.remove("sg-dim"); }
    clearTimeout(dimTimer);
    dimTimer = setTimeout(function () {
      if (btn && !isOpen() && document.visibilityState === "visible") { btn.classList.add("sg-dim"); }
    }, 6000);
  }

  function open() {
    document.documentElement.classList.add("sg-side-open");
    document.documentElement.classList.remove("sg-drawer-open");
    sync(); wake();
  }

  function close() {
    document.documentElement.classList.remove("sg-side-open");
    sync(); wake();
  }

  function mount() {
    var panel = document.getElementById("sg-theme-panel");
    var dock = document.querySelector(".shape-dock");
    if (!panel || !dock) { return false; }

    var style = document.createElement("style");
    style.id = "sg-side-style";
    style.textContent = CSS;
    document.body.appendChild(style);

    var wrap = document.createElement("div");
    wrap.id = "sg-side";
    document.body.appendChild(wrap);
    wrap.appendChild(panel);
    wrap.appendChild(dock);

    btn = document.createElement("button");
    btn.id = "sg-side-toggle";
    btn.type = "button";
    btn.setAttribute("title", "配色与形态");
    document.body.appendChild(btn);
    sync();

    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      if (isOpen()) { close(); } else { open(); }
    });

    document.addEventListener("click", function (e) {
      if (!isOpen()) { return; }
      if (wrap.contains(e.target) || btn.contains(e.target)) { return; }
      close();
    }, true);

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { close(); }
    });

    /* 打开抽屉时顺手收起左侧照片抽屉，避免两个同时弹开 */
    document.addEventListener("click", function (e) {
      var t = e.target;
      if (t && t.closest && t.closest("#sg-photo-toggle")) {
        document.documentElement.classList.remove("sg-side-open");
        sync();
      }
    }, true);

    document.addEventListener("pointerdown", wake, true);
    document.addEventListener("touchstart", wake, { capture: true, passive: true });

    wake();
    return true;
  }

  function boot() {
    var tries = 0;
    (function attempt() {
      if (mount()) { return; }
      tries += 1;
      if (tries < 40) { setTimeout(attempt, 150); }
    })();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(boot, 400); });
  } else {
    setTimeout(boot, 400);
  }
})();