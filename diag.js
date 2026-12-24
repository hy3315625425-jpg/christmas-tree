/* 手势排障面板：地址后面加 ?diag=1 才会出现
 * 显示：安全上下文、摄像头调用结果、Worker 通信次数、报错
 * 仅用于排查，正常使用不受影响
 */
(function () {
  "use strict";
  if (!/[?&]diag(=|&|$)/.test(location.search)) { return; }

  var lines = [];
  var box = null;

  function render() {
    if (!box) {
      box = document.createElement("pre");
      box.id = "sg-diag";
      box.style.cssText = [
        "position:fixed;left:6px;right:6px;bottom:6px;max-height:46vh;overflow:auto;z-index:99999",
        "margin:0;padding:8px 10px;border-radius:10px;background:rgba(0,0,0,.86);color:#8ef0b6",
        "font:10px/1.5 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;word-break:break-all",
        "border:1px solid rgba(120,255,180,.25);-webkit-user-select:text;user-select:text"
      ].join(";");
      (document.body || document.documentElement).appendChild(box);
    }
    box.textContent = lines.join("\n");
  }

  function log(s) {
    var t = new Date();
    var hh = ("0" + t.getMinutes()).slice(-2) + ":" + ("0" + t.getSeconds()).slice(-2);
    lines.push(hh + " " + s);
    if (lines.length > 60) { lines.shift(); }
    render();
  }

  function brief(v) {
    if (v == null) { return String(v); }
    if (Array.isArray(v)) { return "array[" + v.length + "]"; }
    if (typeof v === "object") {
      var keys = Object.keys(v).slice(0, 5).join(",");
      var extra = "";
      if (Array.isArray(v.landmarks)) { extra = " landmarks=" + v.landmarks.length; }
      if (v.type) { extra += " type=" + v.type; }
      if (v.hands) { extra += " hands=" + (v.hands.length || 0); }
      return "{" + keys + "}" + extra;
    }
    return String(v).slice(0, 40);
  }

  /* 环境 */
  log("secure=" + window.isSecureContext + " mediaDevices=" + !!(navigator.mediaDevices) +
      " touch=" + (navigator.maxTouchPoints || 0));
  log("ua=" + navigator.userAgent.slice(0, 80));
  log("cap: rVFC=" + ("requestVideoFrameCallback" in HTMLVideoElement.prototype) +
      " OC=" + (typeof OffscreenCanvas) + " CIB=" + (typeof createImageBitmap) +
      " WASM=" + (typeof WebAssembly) + " SAB=" + (typeof SharedArrayBuffer) +
      " worker=" + (typeof Worker));

  /* 摄像头 */
  var md = navigator.mediaDevices;
  if (md && typeof md.getUserMedia === "function") {
    var og = md.getUserMedia.bind(md);
    md.getUserMedia = function (c) {
      log("gUM → " + brief(c) + (c && c.video ? " " + JSON.stringify(c.video).slice(0, 90) : ""));
      var p = og(c);
      p.then(function (st) {
        var t = st.getVideoTracks()[0];
        var s = t && t.getSettings ? t.getSettings() : {};
        log("gUM ✓ " + (t ? t.label.slice(0, 26) : "no track") + " " +
            (s.width || "?") + "x" + (s.height || "?") + " " + (s.facingMode || ""));
      }).catch(function (e) {
        log("gUM ✗ " + (e && e.name) + ": " + (e && e.message ? e.message.slice(0, 60) : ""));
      });
      return p;
    };
  } else {
    log("gUM 不可用（非安全上下文或浏览器不支持）");
  }

  /* Worker 通信 */
  var OW = window.Worker;
  if (OW) {
    var to = 0, from = 0;
    window.Worker = function (u, o) {
      log("worker ← " + String(u).split("/").pop().slice(0, 40));
      var w = new OW(u, o);
      var op = w.postMessage.bind(w);
      w.postMessage = function (m, t) { to++; return op(m, t); };
      w.addEventListener("message", function (e) {
        from++;
        if (from <= 3 || from % 90 === 0) { log("←#" + from + " " + brief(e.data)); }
        if (from <= 2) {
          try {
            var r = e.data && e.data.result;
            if (r) {
              var extra = {};
              Object.keys(r).forEach(function (k) {
                if (k !== "landmarks") { extra[k] = r[k]; }
              });
              log("keys " + Object.keys(r).join(","));
              log("hd " + JSON.stringify(r.handedness));
              var L = (r.landmarks || [])[0];
              if (L) {
                var D = function (a, b) {
                  var dx = a.x - b.x, dy = a.y - b.y, dz = (a.z || 0) - (b.z || 0);
                  return Math.sqrt(dx * dx + dy * dy + dz * dz);
                };
                var palm = D(L[0], L[9]) || 1e-6;
                log("ratio " + (D(L[4], L[8]) / palm).toFixed(3) + " hands " + (r.landmarks || []).length);
              }
            }
          } catch (err) {}
        }
      });
      w.addEventListener("error", function (e) {
        log("worker ✗ " + (e.message || "error") + " " + ((e.filename || "").split("/").pop() || ""));
      });
      setInterval(function () { log("帧 主→工 " + to + " / 工→主 " + from); }, 4000);
      setInterval(function () {
        if (window.__sgCIB) { log("createImageBitmap 兜底次数 " + window.__sgCIB); }
        if (window.__sgLuma) { log("画面亮度 " + window.__sgLuma + (window.__sgLuma < 82 ? "（已提亮）" : "")); }
      }, 4000);
      return w;
    };
  }

  /* 报错 */
  window.addEventListener("error", function (e) {
    log("err " + String(e.message).slice(0, 90));
  });
  window.addEventListener("unhandledrejection", function (e) {
    var r = e.reason;
    log("rej " + ((r && (r.name + " " + r.message)) || r));
  });

  /* 视频与相机小窗 */
  setTimeout(function () {
    var v = document.querySelector("video");
    if (v) {
      log("video " + v.videoWidth + "x" + v.videoHeight + " paused=" + v.paused +
          " inline=" + v.hasAttribute("playsinline") + " stream=" + !!v.srcObject);
    } else {
      log("video 元素还没出现");
    }
  }, 4000);

  render();
})();