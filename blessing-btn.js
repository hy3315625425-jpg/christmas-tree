/* 底部「形态」栏新增第 5 项：圣诞祝福
 * 点击后让粒子在三维空间聚成 Merry Christmas，四周立体装饰绕行；
 * 再点一次、点其它形态或按 Esc 即可回到圣诞树。 */
(function () {
  "use strict";
  if (window.__sgBlessingBtnBound) { return; }
  window.__sgBlessingBtnBound = true;

  var CSS = [
    ".shape-dock{width:auto!important;max-width:none!important;flex-wrap:nowrap!important;overflow:visible!important}",
    ".shape-dock button{flex:0 0 auto!important;min-width:86px!important;width:auto!important;white-space:nowrap}",
    ".shape-dock button span{font-size:20px;display:block;margin-bottom:5px}",
    "@media(max-width:900px){.shape-dock button{min-width:72px!important;font-size:11.5px;padding:9px 6px}}",
    "@media(min-width:761px){.shape-dock{left:54%!important}}",
    "@media(max-width:760px){.shape-dock button{min-width:0!important;white-space:normal;line-height:1.25}}"
  ].join("");

  var styleEl = document.createElement("style");
  styleEl.id = "sg-blessing-style";
  styleEl.textContent = CSS;
  document.head.appendChild(styleEl);

  var btn = null;
  var dock = null;

  function makeButton(template) {
    var b = template.cloneNode(false);
    b.setAttribute("data-sg-blessing", "1");
    b.removeAttribute("data-shape");
    b.removeAttribute("aria-pressed");
    b.setAttribute("type", "button");
    b.setAttribute("title", "圣诞祝福 · 粒子聚成 Merry Christmas");
    b.setAttribute("aria-label", "圣诞祝福");
    b.classList.remove("selected", "on");
    b.innerHTML = '<span aria-hidden="true">✶</span>圣诞祝福';
    return b;
  }

  var savedSel = null;

  /* 进入祝福时把引擎当前形态的选中态暂时收起来，避免"爱心 + 圣诞祝福"两个同时亮 */
  function muteOthers(remember) {
    if (!dock) { return; }
    var list = dock.querySelectorAll("button");
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (b === btn) { continue; }
      var lit = b.classList.contains("selected") || b.getAttribute("aria-pressed") === "true";
      if (!lit) { continue; }
      if (remember && !savedSel) { savedSel = b; }
      b.classList.remove("selected");
      b.setAttribute("aria-pressed", "false");
    }
  }

  /* 退出祝福时把刚才那个形态的高亮还回去 */
  function restoreOthers() {
    if (savedSel && savedSel.isConnected && !savedSel.classList.contains("selected")) {
      savedSel.classList.add("selected");
      savedSel.setAttribute("aria-pressed", "true");
    }
    savedSel = null;
  }

  function setActive(on) {
    if (!btn) { return; }
    btn.classList.toggle("selected", !!on);
    btn.classList.toggle("on", !!on);
    if (on) { muteOthers(true); } else { restoreOthers(); }
  }

  function enter() {
    if (!window.__sgBlessing) { return; }
    window.__sgBlessing(true);
    setActive(true);
  }

  function exit() {
    if (window.__sgBlessing) { window.__sgBlessing(false); }
    setActive(false);
  }

  function mount() {
    dock = document.querySelector(".shape-dock");
    if (!dock) { return false; }
    if (dock.querySelector("[data-sg-blessing]")) { return true; }

    var kids = dock.querySelectorAll("button");
    if (kids.length < 2) { return false; }
    var template = kids[kids.length - 1];

    btn = makeButton(template);
    dock.appendChild(btn);

    btn.addEventListener("click", function (e) {
      if (!e.isTrusted) { return; }   /* 只认真实点击，避免引擎内部合成 click 误触发 */
      e.preventDefault();
      e.stopPropagation();
      if (btn.classList.contains("selected")) { exit(); } else { enter(); }
    }, true);

    /* 点其它形态 → 退出祝福 */
    dock.addEventListener("click", function (e) {
      var t = e.target;
      if (!t || !t.closest) { return; }
      var other = t.closest("button");
      if (other && other !== btn) {
        savedSel = null;   /* 切到别的形态：让引擎自己高亮新形态，别再把我记录的那个加回去 */
        exit();
      }
    }, true);

    /* 手机端抽屉：点开后也能看到这一项，保持顺序在最后 */
    var mo = new MutationObserver(function () {
      if (btn && btn.parentNode !== dock) { dock.appendChild(btn); }
    });
    mo.observe(dock, { childList: true });

    /* 高亮跟着祝福场景的真实开关走（进入/退出、手势短暂版结束都同步） */
    window.addEventListener("sg-merry-start", function () { if (window.__sgPinned) { setActive(true); } });
    window.addEventListener("sg-merry-stop", function () { setActive(false); });
    var poll = setInterval(function () {
      var on = document.documentElement.classList.contains("sg-merry-scene") && window.__sgPinned === true;
      if (btn && btn.classList.contains("selected") !== on) { setActive(on); }
      if (on) { muteOthers(false); }   /* 引擎若自己又点亮了别的形态，继续压住 */
    }, 600);

    window.addEventListener("beforeunload", function () { clearInterval(poll); mo.disconnect(); });

    /* 调试用：?bless=1 直接进入圣诞祝福 */
    if (/(?:^|[?&])bless=1/.test(location.search)) {
      setTimeout(enter, 2200);
    }
    return true;
  }

  function boot() {
    var tries = 0;
    (function attempt() {
      if (mount()) { return; }
      tries += 1;
      if (tries < 60) { setTimeout(attempt, 200); }
    })();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(boot, 500); });
  } else {
    setTimeout(boot, 500);
  }
})();


