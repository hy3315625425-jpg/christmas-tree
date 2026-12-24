/* 单手（右手）操控补丁
 * 引擎原设计：左手捏合看照片、右手伸指选形态 / 张掌移星云 / 握拳恢复。
 * 手机前置摄像头会把左右手判反，导致用户只能用左手做一半动作。
 * 这里在 Worker 消息进入页面前把「单手」场景的左右手标签重写：
 *   - 捏合（拇指与食指靠近）→ 标签交给「照片」那一侧
 *   - 其余手势              → 标签交给「形态/星云」那一侧
 * 因此画面里只伸一只手（右手）即可完成全部动作；双手入画时保持引擎原始判断。
 */
(function () {
  "use strict";
  if (typeof window === "undefined" || !window.Worker) return;

  var PINCH_ON = 0.36; // 进入捏合
  var PINCH_OFF = 0.46; // 退出捏合（回滞，避免抖动）
  var pinching = false;

  var qs = new URLSearchParams(location.search);
  var force = (qs.get("hd") || "").toLowerCase(); // 调试：right / left

  // 哪一侧标签用于「捏合看照片」（引擎内为左手角色），哪一侧用于「形态 / 星云」（右手角色）
  // 引擎默认把摄像头画面当成镜像处理，模型给的 Right 会被当作用户的「左手」
  var PHOTO_LABEL = "Right";
  var SHAPE_LABEL = "Left";

  function swapOn() {
    var cb = document.getElementById("swap-hands");
    return !!(cb && cb.checked);
  }

  function d3(a, b) {
    var dx = a.x - b.x,
      dy = a.y - b.y,
      dz = (a.z || 0) - (b.z || 0);
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  function pinchRatio(L) {
    if (!L || L.length < 21) return 9;
    var palm = d3(L[0], L[9]);
    if (!palm) return 9;
    return d3(L[4], L[8]) / palm;
  }

  /* ---- 单手食指画圈：竖起食指在空中画一个圈 → 圣诞祝福 ---- */
  var CIRCLE_MS = 2600;        // 轨迹取样窗口（毫秒）
  var CIRCLE_MIN_MS = 700;     // 至少画多久才算一圈（太快多半是抖动）
  var CIRCLE_MIN_ANGLE = 4.6;  // 累计转角（弧度）≈ 264°
  var CIRCLE_MIN_PTS = 9;
  var circlePts = [];          // {x,y,t}
  var circleCool = 0;          // 触发后的冷却时间点
  var noExt = 0;               // 连续几帧没伸食指（短暂误判不算断）

  function nowMs() {
    return (window.performance && performance.now) ? performance.now() : Date.now();
  }

  function camAspect() {
    var v = document.querySelector("video");
    if (v && v.videoWidth && v.videoHeight) { return v.videoWidth / v.videoHeight; }
    return 4 / 3;
  }

  /* 食指是否伸直：用关节夹角判断，和手在画面里的位置无关 */
  function indexExtended(L) {
    var a = { x: L[6].x - L[5].x, y: L[6].y - L[5].y };
    var b = { x: L[8].x - L[6].x, y: L[8].y - L[6].y };
    var la = Math.sqrt(a.x * a.x + a.y * a.y) || 1e-6;
    var lb = Math.sqrt(b.x * b.x + b.y * b.y) || 1e-6;
    var cos = (a.x * b.x + a.y * b.y) / (la * lb);
    return cos > 0.62;
  }

  function clearCircle() {
    circlePts = [];
    noExt = 0;
  }

  /* 指尖是否正在明显移动（画圈中）。静态伸指不会命中，不影响「伸指选形态」 */
  function circleMoving() {
    var n = circlePts.length;
    if (n < 4) { return false; }
    var span = circlePts[n - 1].t - circlePts[0].t;
    if (span < 300) { return false; }
    var s = 0, i, dx, dy;
    for (i = 1; i < n; i++) {
      dx = circlePts[i].x - circlePts[i - 1].x;
      dy = circlePts[i].y - circlePts[i - 1].y;
      s += Math.sqrt(dx * dx + dy * dy);
    }
    return s > 0.12;
  }

  /* 用指尖轨迹算「转角 / 半径 / 圆度」，够一圈就触发 */
  function circleScore(palm) {
    var n = circlePts.length;
    if (n < CIRCLE_MIN_PTS) { return null; }
    var span = circlePts[n - 1].t - circlePts[0].t;
    if (span < CIRCLE_MIN_MS) { return null; }

    var cx = 0, cy = 0, i;
    for (i = 0; i < n; i++) { cx += circlePts[i].x; cy += circlePts[i].y; }
    cx /= n; cy /= n;

    var acc = 0, prev = null, rSum = 0, rSq = 0;
    for (i = 0; i < n; i++) {
      var dx = circlePts[i].x - cx;
      var dy = circlePts[i].y - cy;
      var r = Math.sqrt(dx * dx + dy * dy);
      rSum += r; rSq += r * r;
      var a = Math.atan2(dy, dx);
      if (prev !== null) {
        var d = a - prev;
        while (d > Math.PI) { d -= Math.PI * 2; }
        while (d < -Math.PI) { d += Math.PI * 2; }
        acc += d;
      }
      prev = a;
    }
    var meanR = rSum / n;
    var sd = Math.sqrt(Math.max(0, rSq / n - meanR * meanR));
    /* 首尾要基本接上，才算是「画了一圈」而不是乱划 */
    var cdx = circlePts[0].x - circlePts[n - 1].x;
    var cdy = circlePts[0].y - circlePts[n - 1].y;
    return {
      angle: Math.abs(acc),
      meanR: meanR,
      cv: meanR > 1e-6 ? sd / meanR : 9,
      close: meanR > 1e-6 ? Math.sqrt(cdx * cdx + cdy * cdy) / meanR : 9,
      span: span,
      palm: palm
    };
  }

  function trackCircle(L) {
    if (!L || L.length < 21) { clearCircle(); return; }
    if (!indexExtended(L)) {
      noExt += 1;
      if (noExt > 3) { clearCircle(); }
      return;
    }
    noExt = 0;

    var t = nowMs();
    if (t < circleCool) { return; }

    var palm = d3(L[0], L[9]) || 0.15;
    var ar = camAspect();
    circlePts.push({ x: L[8].x * ar, y: L[8].y, t: t });

    /* 只留窗口内的样本 */
    while (circlePts.length && t - circlePts[0].t > CIRCLE_MS) { circlePts.shift(); }

    var m = circleScore(palm);
    if (!m) {
      dbgCircle(m);
      return;
    }
    dbgCircle(m);

    if (m.angle >= CIRCLE_MIN_ANGLE && m.meanR >= Math.max(0.045, palm * 0.32) && m.cv <= 0.62 && m.close <= 1.3) {
      clearCircle();
      circleCool = t + 2400;      // 触发后冷却，避免连触发
      if (window.__sgMerry) { window.__sgMerry(true); }
    }
  }

  /* 调试：把判定值写到 body 属性上，便于用 ?hdbg=1 观察（平时不写） */
  var HDBG = /(?:^|[?&])hdbg=1/.test(location.search);
  var dbgN = 0;
  function dbgCircle(m) {
    if (!HDBG) { return; }
    dbgN += 1;
    if (dbgN % 6) { return; }
    try {
      document.body.setAttribute(
        "data-sg-circle",
        m ? (m.angle.toFixed(2) + "|" + (m.meanR / m.palm).toFixed(2) + "|" + m.cv.toFixed(2) + "|" + m.close.toFixed(2) + "|" + Math.round(m.span)) : "null"
      );
    } catch (e) {}
  }

  function applyLabel(slot, name) {
    if (!slot) return;
    if (Array.isArray(slot)) {
      for (var i = 0; i < slot.length; i++) {
        if (slot[i] && typeof slot[i] === "object") {
          slot[i].categoryName = name;
          slot[i].displayName = name;
          if (typeof slot[i].score !== "number" || slot[i].score < 0.9) slot[i].score = 0.99;
        } else if (typeof slot[i] === "string") {
          slot[i] = name;
        }
      }
      if (!slot.length) slot.push(name);
    } else if (typeof slot === "string") {
      slot = name; // 原始类型无法回写，交给外层重建
    }
  }

  function fix(ev) {
    var d = ev && ev.data;
    if (!d || !d.result) return;
    var res = d.result;
    var lm = res.landmarks;
    if (!lm || lm.length !== 1) { clearCircle(); return; } // 画圈只在单手入画时判定
    var hd = res.handedness;
    if (!hd || !hd.length) return;

    trackCircle(lm[0]);

    var want;
    if (force === "left" || force === "right") {
      want = force === "left" ? "Left" : "Right";
    } else {
      var r = pinchRatio(lm[0]);
      if (pinching) {
        if (r > PINCH_OFF) pinching = false;
      } else if (r < PINCH_ON) {
        pinching = true;
      }
      want = pinching ? PHOTO_LABEL : SHAPE_LABEL;
      /* 正在画圈（指尖有较大位移）时也别让引擎把「伸食指」当成选形态，避免画圈顺手切了形态 */
      if (!pinching && circleMoving()) { want = PHOTO_LABEL; }
      if (swapOn()) {
        want = want === "Left" ? "Right" : "Left";
      }
    }

    if (typeof hd[0] === "string") {
      hd[0] = want;
    } else {
      applyLabel(hd[0], want);
    }
  }

  function wrapHandler(fn) {
    if (typeof fn !== "function") return fn;
    if (fn.__sgHandFix) return fn;
    var w = function (ev) {
      try {
        fix(ev);
      } catch (e) {}
      return fn.call(this, ev);
    };
    w.__sgHandFix = true;
    return w;
  }

  var NativeWorker = window.Worker;

  function patch(worker) {
    try {
      var realAdd = worker.addEventListener.bind(worker);
      worker.addEventListener = function (type, fn, opt) {
        if (type === "message") fn = wrapHandler(fn);
        return realAdd(type, fn, opt);
      };
      var proto = Object.getPrototypeOf(worker);
      var desc = Object.getOwnPropertyDescriptor(proto, "onmessage");
      if (desc && desc.set) {
        Object.defineProperty(worker, "onmessage", {
          configurable: true,
          get: function () {
            return desc.get.call(worker);
          },
          set: function (fn) {
            desc.set.call(worker, wrapHandler(fn));
          },
        });
      } else {
        var cur = worker.onmessage;
        var setter = function (fn) {
          cur = wrapHandler(fn);
          worker.__sgSet && worker.__sgSet(cur);
        };
        worker.__sgSet = function (v) {
          try {
            Object.getPrototypeOf(worker).__lookupSetter__ &&
              Object.getPrototypeOf(worker).__lookupSetter__("onmessage");
          } catch (e) {}
        };
        void setter;
        void cur;
      }
    } catch (e) {}
    return worker;
  }

  window.Worker = new Proxy(NativeWorker, {
    construct: function (target, args) {
      var w = new target(args[0], args[1]);
      return patch(w);
    },
  });

  window.__sgHandFix = function (photo, shape) {
    if (photo) PHOTO_LABEL = photo;
    if (shape) SHAPE_LABEL = shape;
  };

  /* 手势指南文案：引擎原文写的是「左手捏住」，本版改成单手 */
  function tweakGuide() {
    var g = document.getElementById("gesture-guide");
    if (!g || g.__sgFixed) return;
    g.__sgFixed = true;
    var dts = g.querySelectorAll("dt");
    for (var i = 0; i < dts.length; i++) {
      var t = dts[i];
      if (t.textContent.indexOf("左手捏住") >= 0) {
        t.textContent = t.textContent.replace("左手捏住", "捏住手指");
      }
    }
    var note = document.createElement("p");
    note.className = "sg-onehand-note";
    note.textContent =
      "本版已改为单手（右手）操作：一只手捏住看照片、伸指选形态、张掌移星云、握拳回圣诞树。" +
      "竖起一根食指，在空中慢慢画一个圈，画面会变成 MERRY CHRISTMAS。";
    note.style.cssText =
      "margin:0 0 14px;padding:10px 12px;border-radius:8px;font-size:12.5px;line-height:1.65;" +
      "color:#e8fff4;background:rgba(126,231,183,.08);border-left:3px solid rgba(126,231,183,.75);";
    g.insertBefore(note, g.firstChild);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", tweakGuide);
  } else {
    tweakGuide();
  }
})();
