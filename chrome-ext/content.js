// dy-clean chrome content script v1.7.0
(function () {
  "use strict";
  if (window.__dyCleanTM) {
    console.log("[dy-clean] already loaded");
    return;
  }
  window.__dyCleanTM = true;
  console.log("[dy-clean] chrome-ext v1.8.7 loaded", location.href);

  function t(el) {
    return ((el && (el.innerText || el.textContent)) || "").replace(/\s+/g, " ").trim();
  }
  function vis(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    var s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility !== "hidden" && s.opacity !== "0";
  }
  function find(text, exact) {
    if (exact === undefined) exact = true;
    var ns = Array.from(document.querySelectorAll("button,div,span,a,li,[role=button],[role=tab]"));
    var ms = ns.filter(function (el) {
      var x = t(el);
      return (exact ? x === text : x.indexOf(text) >= 0) && vis(el);
    });
    ms.sort(function (a, b) {
      return (a.innerText || "").length - (b.innerText || "").length;
    });
    return ms[0] || null;
  }
  function findAll(text) {
    var ns = Array.from(document.querySelectorAll("button,div,span,a,li,[role=button],[role=tab]"));
    return ns.filter(function (el) {
      return t(el) === text && vis(el);
    });
  }
  function findTab(name) {
    var tabs = Array.from(document.querySelectorAll('[role="tab"], .semi-tabs-tab'));
    for (var i = 0; i < tabs.length; i++) {
      var el = tabs[i];
      var x = t(el);
      if (vis(el) && (x === name || x.indexOf(name) === 0)) return el;
    }
    var all = Array.from(document.querySelectorAll("div,span,a"));
    for (var j = 0; j < all.length; j++) {
      var e2 = all[j];
      var y = t(e2);
      if (vis(e2) && y && y.length <= name.length + 6 && y.indexOf(name) === 0) return e2;
    }
    return null;
  }
  function fireClick(el) {
    if (!el) return false;
    try {
      el.scrollIntoView({ block: "center", inline: "nearest" });
    } catch (e) {}
    var r = el.getBoundingClientRect();
    var x = r.left + r.width / 2;
    var y = r.top + r.height / 2;
    var opts = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, button: 0 };
    el.dispatchEvent(new PointerEvent("pointerdown", opts));
    el.dispatchEvent(new MouseEvent("mousedown", opts));
    el.dispatchEvent(new PointerEvent("pointerup", opts));
    el.dispatchEvent(new MouseEvent("mouseup", opts));
    el.dispatchEvent(new MouseEvent("click", opts));
    if (typeof el.click === "function") {
      try {
        el.click();
      } catch (e) {}
    }
    return true;
  }
  function sleep(ms) {
    return new Promise(function (r) {
      setTimeout(r, ms);
    });
  }
  async function waitFor(fn, timeoutMs, stepMs) {
    timeoutMs = timeoutMs || 8000;
    stepMs = stepMs || 200;
    var end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      try {
        var v = fn();
        if (v) return v;
      } catch (e) {}
      await sleep(stepMs);
    }
    return null;
  }

  function selCount() {
    var labs = Array.from(document.querySelectorAll("span,div"));
    for (var i = 0; i < labs.length; i++) {
      var el = labs[i];
      if (el.children.length !== 0) continue;
      var x = t(el);
      if (/已选\s*\d+/.test(x)) {
        var m = x.match(/(\d+)/);
        return m ? +m[1] : null;
      }
    }
    return null;
  }

  function listCardCount() {
    return Array.from(
      document.querySelectorAll('a[href*="/video/"], a[href*="/note/"], a[href*="/shipin/"]')
    ).filter(vis).length;
  }

  function hasDefiniteEmptyText() {
    var b = t(document.body);
    return /该账号还未发布过作品哦|暂无内容|暂无喜欢的视频|暂无收藏的视频|暂无收藏的音乐|登录后即可观看/.test(
      b
    );
  }

  function looksLoading() {
    if (find("加载中", false) || find("加载失败", false)) return true;
    if (document.querySelector('[class*="skeleton"],[class*="Skeleton"],[class*="loading"],[class*="Loading"]')) {
      return true;
    }
    return false;
  }

  function empty() {
    if (hasDefiniteEmptyText()) return true;
    return listCardCount() === 0 && hasDefiniteEmptyText();
  }

  async function waitForListReady(timeoutMs) {
    timeoutMs = timeoutMs || 15000;
    var end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      var cards = listCardCount();
      if (cards > 0) {
        await sleep(400);
        return { ready: true, empty: false, cards: listCardCount() };
      }
      if (hasDefiniteEmptyText()) {
        return { ready: true, empty: true, cards: 0 };
      }
      await sleep(300);
    }
    await sleep(500);
    if (listCardCount() > 0) return { ready: true, empty: false, cards: listCardCount() };
    if (hasDefiniteEmptyText()) return { ready: true, empty: true, cards: 0 };
    return { ready: false, empty: false, cards: listCardCount(), loading: looksLoading() };
  }

  function diagnose(label, sink) {
    var body = t(document.body);
    var batchHits = findAll("批量管理").length;
    var exitHits = findAll("退出管理").length;
    var saHits = findAll("全选").length + findAll("取消全选").length;
    var actions = ["取消喜欢", "取消收藏", "删除", "取消点赞", "批量删除"].filter(function (n) {
      return !!find(n);
    });
    var tabNames = Array.from(document.querySelectorAll('[role="tab"]'))
      .map(function (el) {
        return t(el);
      })
      .filter(Boolean)
      .slice(0, 14);
    var info = {
      label: label,
      url: location.href,
      cards: listCardCount(),
      batchHits: batchHits,
      exitHits: exitHits,
      selectAllHits: saHits,
      selected: selCount(),
      actions: actions,
      tabs: tabNames,
      emptyHint: /暂无|还未发布|登录后即可/.test(body),
    };
    console.log("[dy-clean] diag", label, info);
    if (typeof sink === "function") sink(JSON.stringify(info));
    return info;
  }

  function ensurePanel() {
    if (document.getElementById("__dyCleanTM")) return;
    if (!document.body) return;

    var host = document.createElement("div");
    host.id = "__dyCleanTM";
    host.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647";
    var sh = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;
    var MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,'Courier New',monospace";
    var SANS = "-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif";

    /* 右键菜单独立顶层容器：卡片有 backdrop-filter+overflow:hidden，
       放卡片内的 fixed 会被裁掉，所以挂到 body 上一个零尺寸宿主里 */
    var ctxHost = document.getElementById("__dyCleanCtx");
    if (!ctxHost) {
      ctxHost = document.createElement("div");
      ctxHost.id = "__dyCleanCtx";
      ctxHost.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none";
      document.body.appendChild(ctxHost);
    }
    var csh = ctxHost.shadowRoot || (ctxHost.attachShadow ? ctxHost.attachShadow({ mode: "open" }) : ctxHost);
    csh.innerHTML =
      "<style>" +
      ".ctx{position:absolute;z-index:9;min-width:168px;padding:5px;border-radius:9px;" +
      "border:1px solid rgba(34,211,238,.45);background:rgba(8,14,19,.985);pointer-events:auto;" +
      "box-shadow:0 10px 30px rgba(0,0,0,.6),0 0 20px rgba(34,211,238,.18);display:none;" +
      "font:12px/1.55 " + SANS + "}" +
      ".ctx.show{display:block;animation:ctxin .14s ease-out}" +
      "@keyframes ctxin{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}" +
      ".ctx button{display:block;width:100%;text-align:left;padding:7px 9px;border:0;border-radius:6px;" +
      "background:transparent;color:#c3d4de;font:11.5px " + SANS + ";cursor:pointer;letter-spacing:.3px}" +
      ".ctx button:hover{background:rgba(34,211,238,.12);color:#bff4ff}" +
      ".ctx button.dis{opacity:.55;cursor:default}" +
      ".ctx button.dis:hover{background:transparent;color:#c3d4de}" +
      "</style><div class='ctx' id='ctx'></div>";

    sh.innerHTML =
      "<style>" +
      ".card{position:relative;width:640px;overflow:hidden;border-radius:14px;" +
      "border:1px solid rgba(34,211,238,.26);" +
      "background:linear-gradient(160deg,rgba(10,16,22,.97),rgba(5,8,12,.99));color:#d7e3ea;" +
      "font:12px/1.55 " + SANS + ";" +
      "box-shadow:0 18px 50px rgba(0,0,0,.62),0 0 30px rgba(34,211,238,.10),inset 0 0 0 1px rgba(34,211,238,.05);" +
      "backdrop-filter:blur(14px);transition:box-shadow .35s ease}" +
      ".card:hover{box-shadow:0 18px 54px rgba(0,0,0,.7),0 0 46px rgba(34,211,238,.2),inset 0 0 0 1px rgba(34,211,238,.1)}" +
      ".card:after{content:'';position:absolute;inset:0;pointer-events:none;" +
      "background:radial-gradient(120% 70% at 0% 0%,rgba(34,211,238,.16),transparent 58%)}" +
      "header{position:relative;z-index:2;padding:12px 14px 10px;cursor:grab;user-select:none;" +
      "border-bottom:1px solid rgba(34,211,238,.1);transition:border-color .3s}" +
      "header:active{cursor:grabbing}" +
      ".card.dragging{box-shadow:0 22px 60px rgba(0,0,0,.72),0 0 54px rgba(34,211,238,.3),inset 0 0 0 1px rgba(34,211,238,.24)}" +
      ".grip{color:#22d3ee;opacity:.5;letter-spacing:-2px;font-size:11px;flex:0 0 auto}" +
      ".brand{display:flex;align-items:center;gap:7px}" +
      ".mark{color:#22d3ee;font:11px/1 " + MONO + ";opacity:.75;letter-spacing:-1px}" +
      ".title{font:700 13px/1 " + MONO + ";letter-spacing:2.2px;color:#dff8ff;" +
      "text-shadow:0 0 14px rgba(34,211,238,.6)}" +
      ".ver{font:10px/1 " + MONO + ";color:#04141a;background:#22d3ee;border-radius:4px;" +
      "padding:3px 5px;letter-spacing:.6px;box-shadow:0 0 12px rgba(34,211,238,.5)}" +
      ".sub{margin-top:8px;display:flex;align-items:center;gap:6px;font:10px/1 " + MONO + ";" +
      "letter-spacing:1.2px;color:#5b7c8c}" +
      ".dot{width:6px;height:6px;border-radius:50%;background:#22d3ee;box-shadow:0 0 9px #22d3ee;" +
      "animation:pulse 1.9s ease-in-out infinite}" +
      "@keyframes pulse{0%,100%{opacity:.4;transform:scale(.82)}50%{opacity:1;transform:scale(1.15)}}" +
      ".running .dot{background:#22e0a1;box-shadow:0 0 11px #22e0a1;animation-duration:.9s}" +
      ".hint{margin-left:auto;opacity:.5;letter-spacing:.4px}" +
      ".body{padding:0 14px 14px;position:relative;z-index:2;display:flex;gap:13px;align-items:stretch}" +
      ".main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column}" +
      ".view{display:flex;flex-direction:column;min-width:0}" +
      ".side{flex:0 0 246px;width:246px;display:flex;flex-direction:column;min-height:0}" +
      ".frow2{display:flex;gap:8px;margin-top:10px}" +
      ".frow2 .primary,.frow2 .ghost{margin-top:0;flex:1 1 0;width:auto;min-width:0}" +
      ".frow2 .ghost{font-size:11px;padding:11px 0;letter-spacing:.4px;white-space:nowrap;" +
      "overflow:hidden;text-overflow:ellipsis}" +
      "@media(max-width:668px){.card{width:calc(100vw - 20px)}" +
      ".body{flex-direction:column}.side{flex:none;width:auto}.log{height:130px;min-height:0;flex:none}}" +
      ".card.collapsed{width:56px;height:56px;border-radius:50%;padding:0;" +
      "background:linear-gradient(160deg,rgba(14,32,40,.98),rgba(6,12,16,.99));" +
      "box-shadow:0 10px 28px rgba(0,0,0,.6),0 0 22px rgba(34,211,238,.35)}" +
      ".card.collapsed .body,.card.collapsed .views{display:none}" +
      ".card.collapsed header{padding:0;border:0;width:56px;height:56px;display:flex;" +
      "align-items:center;justify-content:center}" +
      ".card.collapsed .brand,.card.collapsed .sub,.card.collapsed .ver," +
      ".card.collapsed .hint,.card.collapsed .grip{display:none!important}" +
      ".fab{display:none}" +
      ".card.collapsed .fab{display:flex;align-items:center;justify-content:center;width:100%;height:100%;" +
      "font:700 19px/1 " + MONO + ";color:#bff4ff;text-shadow:0 0 14px rgba(34,211,238,.85)}" +
      ".card.collapsed .fab::after{content:'';position:absolute;width:7px;height:7px;border-radius:50%;" +
      "background:#22d3ee;box-shadow:0 0 9px #22d3ee;right:12px;bottom:12px}" +
      ".card.collapsed.running .fab::after{background:#22e0a1;box-shadow:0 0 9px #22e0a1}" +
      ".views{display:flex;gap:6px;margin:12px 0 2px}" +
      ".vtab{flex:1;padding:8px 0;border-radius:8px;cursor:pointer;font:700 11px/1 " + MONO + ";" +
      "letter-spacing:1.5px;border:1px solid rgba(34,211,238,.16);background:rgba(34,211,238,.03);" +
      "color:#6f8b9a;transition:all .2s ease}" +
      ".vtab.active{color:#bff4ff;border-color:rgba(34,211,238,.55);background:rgba(34,211,238,.12);" +
      "box-shadow:0 0 16px rgba(34,211,238,.18),inset 0 0 10px rgba(34,211,238,.08)}" +
      ".vtab:hover{color:#cdeef8;border-color:rgba(34,211,238,.35)}" +
      ".label{display:flex;align-items:center;gap:8px;margin:13px 0 8px;" +
      "font:9.5px/1 " + MONO + ";letter-spacing:2px;color:#4f7080}" +
      ".rule{flex:1;height:1px;background:linear-gradient(90deg,rgba(34,211,238,.3),transparent)}" +
      ".count{font:9.5px/1 " + MONO + ";color:#22d3ee;opacity:.85}" +
      ".chips{display:flex;gap:6px}" +
      ".chip{flex:1;position:relative;display:block;cursor:pointer}" +
      ".chip input{position:absolute;opacity:0;width:0;height:0}" +
      ".chip span{display:block;text-align:center;padding:7px 0;border-radius:8px;font-size:12px;" +
      "border:1px solid rgba(34,211,238,.16);background:rgba(34,211,238,.04);color:#7f97a6;" +
      "letter-spacing:.5px;transition:all .2s ease}" +
      ".chip span:before{content:'○ ';opacity:.55}" +
      ".chip input:checked+span{color:#bff4ff;border-color:rgba(34,211,238,.55);" +
      "background:rgba(34,211,238,.12);box-shadow:0 0 16px rgba(34,211,238,.18),inset 0 0 10px rgba(34,211,238,.08)}" +
      ".chip input:checked+span:before{content:'● ';color:#22d3ee;opacity:1}" +
      ".chip:hover span{border-color:rgba(34,211,238,.35);color:#cdeef8}" +
      ".switch{display:flex;align-items:center;gap:9px;cursor:pointer;padding:2px 0}" +
      ".switch input{position:absolute;opacity:0;width:0;height:0}" +
      ".track{width:34px;height:18px;border-radius:9px;flex:0 0 auto;position:relative;" +
      "border:1px solid rgba(34,211,238,.2);background:rgba(255,255,255,.03);transition:all .25s ease}" +
      ".knob{position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;" +
      "background:#54697a;transition:all .25s ease}" +
      ".switch input:checked+.track{background:rgba(255,92,122,.14);border-color:rgba(255,92,122,.55);" +
      "box-shadow:0 0 14px rgba(255,92,122,.25)}" +
      ".switch input:checked+.track .knob{left:18px;background:#ff5c7a;box-shadow:0 0 10px #ff5c7a}" +
      ".sw-label{font:11px/1 " + MONO + ";letter-spacing:1px;color:#93a9b6;transition:color .25s}" +
      ".switch input:checked~.sw-label{color:#ff8fa3}" +
      ".note{margin-top:6px;font-size:10.5px;color:#4e6472;letter-spacing:.2px;line-height:1.6}" +
      ".note b{color:#7ef0ff;font-weight:600}" +
      ".primary{position:relative;display:block;width:100%;margin-top:12px;padding:11px;cursor:pointer;" +
      "overflow:hidden;border-radius:10px;border:1px solid rgba(34,211,238,.38);color:#7ef0ff;" +
      "background:linear-gradient(180deg,rgba(14,43,51,.95),rgba(8,24,30,.95));" +
      "font:700 12px/1 " + SANS + ";letter-spacing:1.5px;transition:all .22s ease}" +
      ".primary:hover{color:#d3fbff;border-color:rgba(34,211,238,.8);transform:translateY(-1px);" +
      "box-shadow:0 0 30px rgba(34,211,238,.28),inset 0 0 20px rgba(34,211,238,.14)}" +
      ".primary:active{transform:translateY(0)}" +
      ".sheen{position:absolute;top:0;left:-45%;width:45%;height:100%;transform:skewX(-18deg);" +
      "background:linear-gradient(90deg,transparent,rgba(126,240,255,.22),transparent);transition:left .55s ease}" +
      ".primary:hover .sheen{left:125%}" +
      ".ghost{display:block;width:100%;margin-top:7px;padding:9px;cursor:pointer;border-radius:9px;" +
      "font:12px/1 " + SANS + ";letter-spacing:1px;border:1px solid rgba(34,211,238,.14);" +
      "background:transparent;color:#7f97a6;transition:all .2s ease}" +
      ".ghost:hover{color:#bff4ff;border-color:rgba(34,211,238,.4);background:rgba(34,211,238,.06)}" +
      ".fstats{margin-top:9px;font:10.5px/1.7 " + MONO + ";color:#7f97a6;letter-spacing:.3px}" +
      ".fstats b{color:#7ef0ff;font-weight:700}" +
      ".fbar{display:flex;align-items:center;gap:8px;margin-top:9px}" +
      ".fall{display:flex;align-items:center;gap:5px;cursor:pointer;font-size:11px;color:#93a9b6;white-space:nowrap}" +
      ".fall input{accent-color:#22d3ee}" +
      ".fsearch{flex:1;min-width:0;padding:6px 8px;border-radius:7px;border:1px solid rgba(34,211,238,.18);" +
      "background:rgba(3,7,10,.7);color:#d7e3ea;font:11px " + SANS + ";outline:none;transition:all .2s}" +
      ".fsearch:focus{border-color:rgba(34,211,238,.5);box-shadow:0 0 12px rgba(34,211,238,.15)}" +
      ".flist{flex:1 1 auto;height:232px;overflow:auto;margin-top:8px;padding:4px 6px;border-radius:9px;" +
      "border:1px solid rgba(34,211,238,.13);background:rgba(3,7,10,.78);scrollbar-width:thin}" +
      ".flist::-webkit-scrollbar{width:5px}" +
      ".flist::-webkit-scrollbar-thumb{background:rgba(34,211,238,.22);border-radius:3px}" +
      ".flist::-webkit-scrollbar-track{background:transparent}" +
      ".frow{display:flex;align-items:center;gap:7px;padding:5px 6px;border-radius:6px;cursor:pointer;" +
      "transition:background .15s ease;animation:in .18s ease-out}" +
      ".frow:hover{background:rgba(34,211,238,.06)}" +
      ".frow input{accent-color:#22d3ee;flex:0 0 auto}" +
      ".fname{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" +
      "font-size:11.5px;color:#c3d4de}" +
      ".fmut{flex:0 0 auto;font:9px/1 " + MONO + ";color:#f5b455;border:1px solid rgba(245,180,85,.4);" +
      "background:rgba(245,180,85,.08);padding:3px 5px;border-radius:5px;letter-spacing:.3px}" +
      ".frow.locked{cursor:not-allowed;opacity:.72}" +
      ".frow.locked .fname{color:#8a9aa5}" +
      ".fempty{padding:24px 8px;text-align:center;font-size:11px;color:#4e6472}" +
      ".log{flex:1 1 auto;min-height:150px;overflow:auto;padding:8px 9px;border-radius:9px;" +
      "border:1px solid rgba(34,211,238,.13);background:rgba(3,7,10,.78);" +
      "font:10px/1.6 " + MONO + ";scrollbar-width:thin}" +
      ".log::-webkit-scrollbar{width:5px}" +
      ".log::-webkit-scrollbar-thumb{background:rgba(34,211,238,.22);border-radius:3px}" +
      ".log::-webkit-scrollbar-track{background:transparent}" +
      ".row{display:flex;gap:7px;padding:1.5px 0 1.5px 7px;border-left:2px solid transparent;" +
      "animation:in .2s ease-out}" +
      "@keyframes in{from{opacity:0;transform:translateX(-5px)}to{opacity:1;transform:none}}" +
      ".row .ts{color:#3f5a68;flex:0 0 auto}" +
      ".row .tag{flex:0 0 auto;font-weight:700;letter-spacing:.4px}" +
      ".row .msg{color:#a4b8c4;word-break:break-word}" +
      ".logempty{padding:16px 4px;text-align:center;font:10.5px/1.8 " + SANS + ";color:#3d5563;letter-spacing:.3px}" +
      ".row.info .tag{color:#22d3ee}" +
      ".row.ok .tag{color:#22e0a1}.row.ok{border-left-color:rgba(34,224,161,.45)}" +
      ".row.warn .tag{color:#f5b455}.row.warn{border-left-color:rgba(245,180,85,.45)}" +
      ".row.error .tag{color:#ff6b86}.row.error{border-left-color:rgba(255,107,134,.5)}" +
      ".confirm{display:none;position:absolute;inset:0;z-index:30;align-items:center;justify-content:center;" +
      "background:radial-gradient(120% 90% at 50% 40%,rgba(28,8,14,.86),rgba(4,7,10,.94));" +
      "backdrop-filter:blur(3px)}" +
      ".confirm.show{display:flex;animation:fade .18s ease-out}" +
      "@keyframes fade{from{opacity:0}to{opacity:1}}" +
      ".cf-box{width:318px;padding:16px 16px 14px;border-radius:13px;animation:pop .2s cubic-bezier(.2,1.2,.4,1);" +
      "border:1px solid rgba(255,107,134,.55);background:linear-gradient(168deg,rgba(34,14,20,.99),rgba(10,5,8,.99));" +
      "box-shadow:0 22px 60px rgba(0,0,0,.7),0 0 40px rgba(255,92,122,.22)}" +
      "@keyframes pop{from{transform:scale(.94);opacity:0}to{transform:none;opacity:1}}" +
      ".cf-title{font-size:13px;font-weight:700;color:#ffb3c1;letter-spacing:.5px}" +
      ".cf-text{margin-top:7px;font-size:11.5px;line-height:1.7;color:#d6aab6}" +
      ".cf-text b{color:#ffd7e0}" +
      ".cf-row{display:flex;gap:8px;margin-top:12px}" +
      ".cf-row button{flex:1;padding:9px 0;border-radius:8px;cursor:pointer;font-size:12px;" +
      "letter-spacing:.6px;transition:all .2s ease}" +
      ".danger{border:1px solid rgba(255,107,134,.7);background:rgba(255,92,122,.2);" +
      "color:#ffd7e0;font-weight:700}" +
      ".danger:hover{background:rgba(255,92,122,.34);box-shadow:0 0 18px rgba(255,92,122,.3)}" +
      ".cf-row .ghost{margin-top:0;padding:8px 0}" +
      ".fmut.lock{color:#7ef0ff;border-color:rgba(34,211,238,.4);background:rgba(34,211,238,.08)}" +
      ".prog{position:relative;height:15px;margin-top:10px;border-radius:8px;overflow:hidden;display:none;" +
      "border:1px solid rgba(34,211,238,.22);background:rgba(3,7,10,.78)}" +
      ".prog.show{display:block;animation:in .2s ease-out}" +
      ".prog-fill{position:absolute;left:0;top:0;bottom:0;width:0%;" +
      "background:linear-gradient(90deg,rgba(34,211,238,.55),rgba(125,249,255,.95));" +
      "box-shadow:0 0 14px rgba(34,211,238,.75);transition:width .25s ease}" +
      ".prog-fill.indet{width:35%!important;transition:none;animation:indet 1.2s ease-in-out infinite}" +
      "@keyframes indet{0%{left:-35%}100%{left:100%}}" +
      ".prog-txt{position:relative;z-index:2;display:block;text-align:center;" +
      "font:9px/15px " + MONO + ";color:#dff8ff;letter-spacing:.6px;text-shadow:0 0 6px rgba(0,0,0,.9)}" +
      "</style>" +
      "<div class='card' id='card'>" +
      "<header id='hdr' title='按住拖动 · 点击折叠'>" +
      "<div class='brand'><span class='mark'>//</span><span class='title'>DY·CLEAN</span>" +
      "<span class='ver'>v1.8.7</span></div>" +
      "<div class='sub'><span class='dot'></span><span id='status'>STANDBY</span>" +
      "<span class='hint'>douyin purge console</span><span class='grip'>⋮⋮</span></div>" +
      "<span class='fab' id='fab'>⌁</span>" +
      "</header>" +
      "<div class='body' id='body'>" +
      "<div class='main'>" +
      "<div class='views'>" +
      "<button class='vtab active' id='vClean'>⌁ 清理</button>" +
      "<button class='vtab' id='vFollow'>◉ 关注</button>" +
      "</div>" +
      "<div class='prog' id='prog'><div class='prog-fill' id='progFill'></div><span class='prog-txt' id='progTxt'></span></div>" +
      "<div class='view' id='viewClean'>" +
      "<div class='label'>TARGETS<span class='rule'></span></div>" +
      "<div class='chips'>" +
      "<label class='chip'><input type='checkbox' id='likes' checked><span>喜欢</span></label>" +
      "<label class='chip'><input type='checkbox' id='favs' checked><span>收藏</span></label>" +
      "<label class='chip'><input type='checkbox' id='works'><span>作品</span></label>" +
      "</div>" +
      "<div class='label'>MODE<span class='rule'></span></div>" +
      "<label class='switch'><input type='checkbox' id='live'>" +
      "<span class='track'><span class='knob'></span></span><span class='sw-label'>真删模式（会实际删除）</span></label>" +
      "<div class='note'>未开启时仅统计数量，不执行任何删除</div>" +
      "<button class='primary' id='go'><span class='sheen'></span>▶ 执行清理</button>" +
      "<button class='ghost' id='diag'>⌁ 诊断当前页面</button>" +
      "</div>" +
      "<div class='view' id='viewFollow' style='display:none'>" +
      "<div class='label'>关注管理<span class='rule'></span><span class='count' id='fcnt'>0</span></div>" +
      "<div class='note'><b>互关自动保护</b> · 想护住某人：<b>右键那一行</b> → 锁定</div>" +
      "<button class='primary' id='fscan'><span class='sheen'></span>⟳ 扫描关注列表</button>" +
      "<div class='fstats' id='fstats'>尚未扫描</div>" +
      "<div class='fbar'>" +
      "<label class='fall'><input type='checkbox' id='fall'><span>全选可取关</span></label>" +
      "<input class='fsearch' id='fsearch' placeholder='搜索名字…'>" +
      "</div>" +
      "<div class='flist' id='flist'><div class='fempty'>点上方「扫描关注列表」开始</div></div>" +
      "<div class='frow2'>" +
      "<button class='primary' id='fgo'><span class='sheen'></span>取关所选 (0)</button>" +
      "<button class='ghost' id='flogdir'>📁 日志目录</button>" +
      "</div>" +
      "</div>" +
      "</div>" +
      "<div class='side'>" +
      "<div class='label'>CONSOLE<span class='rule'></span><span class='count' id='cnt'>0</span></div>" +
      "<div class='log' id='log'><div class='logempty'>待命中 · 任务日志会显示在这里</div></div>" +
      "</div>" +
      "</div>" +
      "<div class='confirm' id='confirm'><div class='cf-box'>" +
      "<div class='cf-title'>⚠ 确认现在真的开始清理？</div>" +
      "<div class='cf-text' id='cfText'></div>" +
      "<div class='cf-row'>" +
      "<button class='ghost' id='cfNo'>先等等</button>" +
      "<button class='danger' id='cfYes'>确认，开始清理</button>" +
      "</div></div></div>" +
      "<div class='confirm' id='fconfirm'><div class='cf-box'>" +
      "<div class='cf-title'>⚠ 确认取关所选用户？</div>" +
      "<div class='cf-text' id='fcfText'></div>" +
      "<div class='cf-row'>" +
      "<button class='ghost' id='fcfNo'>先等等</button>" +
      "<button class='danger' id='fcfYes'>确认取关</button>" +
      "</div></div></div>" +
      "</div>";
    document.body.appendChild(host);
    /* 右键菜单宿主必须排在面板之后，否则同 z-index 会被面板盖住 */
    if (ctxHost && document.body.lastElementChild !== ctxHost) document.body.appendChild(ctxHost);

    var cardEl = sh.getElementById("card");
    var statusEl = sh.getElementById("status");
    var cntEl = sh.getElementById("cnt");
    var logCount = 0;

    /* ---------- 拖动面板：拖标题栏移动，位置存 localStorage；轻点仍是折叠 ---------- */
    var POS_KEY = "__dyCleanPos";
    var COLLAPSE_KEY = "__dyCleanCollapsed";
    var hdr = sh.getElementById("hdr");
    var dragState = null;
    var dragJustEnded = false;
    function setCollapsed(on) {
      cardEl.classList.toggle("collapsed", on);
      hdr.title = on ? "展开面板（按住可拖动）" : "按住拖动 · 点击收成圆球";
      try { localStorage.setItem(COLLAPSE_KEY, on ? "1" : "0"); } catch (e) {}
    }
    (function restoreCollapsed() {
      try {
        if (localStorage.getItem(COLLAPSE_KEY) === "1") {
          cardEl.classList.add("collapsed");
          hdr.title = "展开面板（按住可拖动）";
        }
      } catch (e) {}
    })();
    function clampPanelPos(x, y) {
      var w = host.offsetWidth || 352;
      var h = host.offsetHeight || 240;
      var maxX = Math.max(0, innerWidth - w);
      var maxY = Math.max(0, innerHeight - Math.min(h, 48));
      return { x: Math.min(Math.max(0, x), maxX), y: Math.min(Math.max(0, y), maxY) };
    }
    function applyPanelPos(x, y, save) {
      var p = clampPanelPos(x, y);
      host.style.left = p.x + "px";
      host.style.top = p.y + "px";
      host.style.right = "auto";
      host.style.bottom = "auto";
      if (save) { try { localStorage.setItem(POS_KEY, JSON.stringify(p)); } catch (e) {} }
    }
    (function restorePanelPos() {
      try {
        var raw = localStorage.getItem(POS_KEY);
        if (!raw) return;
        var o = JSON.parse(raw);
        if (o && isFinite(o.x) && isFinite(o.y)) applyPanelPos(+o.x, +o.y, false);
      } catch (e) {}
    })();
    function onDragMove(e) {
      if (!dragState) return;
      var dx = e.clientX - dragState.sx, dy = e.clientY - dragState.sy;
      if (!dragState.moved) {
        if (dx * dx + dy * dy < 16) return;
        dragState.moved = true;
        hdr.classList.add("dragging");
        cardEl.classList.add("dragging");
      }
      applyPanelPos(dragState.ox + dx, dragState.oy + dy, false);
    }
    function onDragEnd() {
      if (!dragState) return;
      window.removeEventListener("mousemove", onDragMove, true);
      window.removeEventListener("mouseup", onDragEnd, true);
      window.removeEventListener("blur", onDragEnd);
      hdr.classList.remove("dragging");
      cardEl.classList.remove("dragging");
      if (dragState.moved) {
        dragJustEnded = true;
        setTimeout(function () { dragJustEnded = false; }, 120);
        var r = host.getBoundingClientRect();
        applyPanelPos(r.left, r.top, true);
      }
      dragState = null;
    }
    hdr.addEventListener("mousedown", function (e) {
      if (e.button !== 0) return;
      var r = host.getBoundingClientRect();
      dragState = { sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top, moved: false };
      window.addEventListener("mousemove", onDragMove, true);
      window.addEventListener("mouseup", onDragEnd, true);
      window.addEventListener("blur", onDragEnd);
      e.preventDefault();
    });
    window.addEventListener("resize", function () {
      if (dragState || !host.style.left) return;
      applyPanelPos(parseFloat(host.style.left) || 0, parseFloat(host.style.top) || 0, true);
    });

    hdr.addEventListener("click", function () {
      if (dragJustEnded) return;
      setCollapsed(!cardEl.classList.contains("collapsed"));
    });

    function setStatus(txt, running) {
      if (statusEl) statusEl.textContent = txt;
      if (cardEl) cardEl.classList.toggle("running", !!running);
    }

    /* ---------- 进度条 ---------- */
    function progSet(frac, txt) {
      var p = sh.getElementById("prog");
      var f = sh.getElementById("progFill");
      var tx = sh.getElementById("progTxt");
      if (!p || !f) return;
      p.classList.add("show");
      f.classList.remove("indet");
      var w = Math.max(0, Math.min(1, frac || 0));
      f.style.width = (w * 100).toFixed(1) + "%";
      if (tx) tx.textContent = txt || Math.round(w * 100) + "%";
    }
    function progIndet(txt) {
      var p = sh.getElementById("prog");
      var f = sh.getElementById("progFill");
      var tx = sh.getElementById("progTxt");
      if (!p || !f) return;
      p.classList.add("show");
      f.classList.add("indet");
      if (tx) tx.textContent = txt || "处理中…";
    }
    function progHide(delay) {
      setTimeout(function () {
        var p = sh.getElementById("prog");
        if (p) p.classList.remove("show");
      }, delay || 0);
    }
    function tabNum(name) {
      var el = findTab(name);
      if (!el) return 0;
      var m = t(el).match(/\((\d+)\)/);
      return m ? +m[1] : 0;
    }

    var toastHost = null;
    var toastEl = null;
    var toastTimer = null;
    function toast(msg, type, ms) {
      if (!document.body) return;
      if (!toastHost) {
        toastHost = document.createElement("div");
        toastHost.id = "__dyCleanToast";
        toastHost.style.cssText =
          "position:fixed;top:22px;left:50%;transform:translateX(-50%);z-index:2147483647;pointer-events:none";
        var tsh = toastHost.attachShadow ? toastHost.attachShadow({ mode: "open" }) : toastHost;
        tsh.innerHTML =
          "<style>" +
          ".t{display:flex;align-items:center;gap:9px;padding:11px 20px;border-radius:999px;" +
          "font:13px/1.4 " + SANS + ";letter-spacing:.4px;color:#d9f7ff;" +
          "background:rgba(6,12,16,.94);border:1px solid rgba(34,211,238,.5);" +
          "box-shadow:0 0 28px rgba(34,211,238,.28),0 10px 30px rgba(0,0,0,.5);" +
          "opacity:0;transform:translateY(-16px) scale(.96);transition:opacity .25s ease,transform .25s ease}" +
          ".t.show{opacity:1;transform:none}" +
          ".t i{width:8px;height:8px;border-radius:50%;background:#22d3ee;box-shadow:0 0 10px #22d3ee;flex:0 0 auto}" +
          ".t.warn{border-color:rgba(245,180,85,.6);color:#ffe6bd;box-shadow:0 0 28px rgba(245,180,85,.25),0 10px 30px rgba(0,0,0,.5)}" +
          ".t.warn i{background:#f5b455;box-shadow:0 0 10px #f5b455}" +
          ".t.ok{border-color:rgba(34,224,161,.55);color:#c9ffe9}.t.ok i{background:#22e0a1;box-shadow:0 0 10px #22e0a1}" +
          ".t.err{border-color:rgba(255,107,134,.6);color:#ffd4dc}.t.err i{background:#ff6b86;box-shadow:0 0 10px #ff6b86}" +
          "</style><div class='t' id='t'><i></i><span id='m'></span></div>";
        document.body.appendChild(toastHost);
        toastEl = tsh.getElementById("t");
      }
      var m = toastHost.shadowRoot ? toastHost.shadowRoot.getElementById("m") : null;
      if (!toastEl || !m) return;
      m.textContent = msg;
      toastEl.className = "t" + (type && type !== "info" ? " " + type : "");
      toastEl.classList.add("show");
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        toastEl.classList.remove("show");
      }, ms || 3200);
    }

    function log(m, type) {
      console.log("[dy-clean]", m);
      var box = sh.getElementById("log");
      if (!box) return;
      if (logCount === 0) {
        var ph = box.querySelector(".logempty");
        if (ph) ph.remove();
      }
      var row = document.createElement("div");
      row.className = "row " + (type || "info");
      var ts = document.createElement("span");
      ts.className = "ts";
      ts.textContent = new Date().toLocaleTimeString("zh-CN", { hour12: false });
      var tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent =
        type === "ok" ? "OK" : type === "warn" ? "WARN" : type === "error" ? "ERR" : "INFO";
      var msg = document.createElement("span");
      msg.className = "msg";
      msg.textContent = m;
      row.appendChild(ts);
      row.appendChild(tag);
      row.appendChild(msg);
      box.appendChild(row);
      logCount += 1;
      if (cntEl) cntEl.textContent = String(logCount);
      box.scrollTop = box.scrollHeight;
    }

    /* ---------- 视图切换 ---------- */
    var viewClean = sh.getElementById("viewClean");
    var viewFollow = sh.getElementById("viewFollow");
    var vClean = sh.getElementById("vClean");
    var vFollow = sh.getElementById("vFollow");
    function showView(which) {
      var follow = which === "follow";
      viewClean.style.display = follow ? "none" : "";
      viewFollow.style.display = follow ? "" : "none";
      vClean.classList.toggle("active", !follow);
      vFollow.classList.toggle("active", follow);
      var p = sh.getElementById("prog");
      if (p) p.classList.remove("show");
    }
    vClean.addEventListener("click", function () { showView("clean"); });
    vFollow.addEventListener("click", function () { showView("follow"); });

    async function enterBatch() {
      if (find("退出管理")) {
        log("已在批量管理");
        return true;
      }
      if (hasDefiniteEmptyText() && listCardCount() === 0) {
        log("列表为空，无需批量管理");
        return "empty";
      }
      var btns = await waitFor(function () {
        return findAll("批量管理");
      }, 6000);
      if (!btns || !btns.length) {
        var loose = find("批量管理", false);
        if (loose) {
          log("用模糊匹配点「批量管理」");
          fireClick(loose);
          await sleep(800);
        } else {
          log("找不到「批量管理」", "error");
          diagnose("no-batch-btn", log);
          return false;
        }
      } else {
        var target = btns[btns.length - 1];
        for (var i = 0; i < btns.length; i++) {
          var c = (btns[i].className || "") + " " + (btns[i].getAttribute("role") || "");
          if (/btn|button|clickable/i.test(c)) {
            target = btns[i];
            break;
          }
        }
        log("点击批量管理 (" + btns.length + " 个匹配)");
        fireClick(target);
        await sleep(1000);
        if (!find("退出管理") && !find("全选") && !find("取消全选")) {
          log("再点一次批量管理");
          fireClick(target);
          await sleep(1000);
        }
      }
      var ok = await waitFor(function () {
        return find("退出管理") || find("全选") || find("取消全选") || find("已选");
      }, 5000);
      if (!ok) {
        log("进入批量管理失败", "error");
        diagnose("batch-fail", log);
        return false;
      }
      log("已进入批量管理", "ok");
      return true;
    }

    async function selectAll() {
      var lab = await waitFor(function () {
        return find("全选") || find("取消全选");
      }, 4000);
      if (!lab) {
        log("找不到全选控件", "warn");
        return selCount();
      }
      var wrap = lab.closest("span.semi-checkbox") || lab.closest("label") || lab.closest("span,div");
      var input = wrap && wrap.querySelector("input[type=checkbox]");
      var checked = input ? input.checked : /取消全选/.test(t(lab));
      if (!checked) {
        fireClick(wrap || lab);
        await sleep(600);
        if (input && !input.checked) {
          fireClick(input.closest("span.semi-checkbox") || wrap || lab);
          await sleep(400);
        }
      }
      return selCount();
    }

    function actionNames(kind) {
      if (kind === "likes") return ["取消喜欢", "取消点赞"];
      if (kind === "favs") return ["取消收藏"];
      return ["删除", "删除作品", "批量删除"];
    }

    async function act(kind) {
      var names = actionNames(kind);
      for (var i = 0; i < names.length; i++) {
        var b = await waitFor(
          (function (name) {
            return function () {
              return find(name);
            };
          })(names[i]),
          2500
        );
        if (b) {
          log("点击: " + names[i]);
          fireClick(b);
          await sleep(700);
          return true;
        }
      }
      log("未找到操作按钮", "error");
      diagnose("no-action-" + kind, log);
      return false;
    }

    var RISK_TEXT = /未成功(取消|删除|取消喜欢)|操作(过于)?频繁|请稍后再试|安全验证|存在风险/;

    function riskModal() {
      var hits = Array.from(document.querySelectorAll("div")).filter(function (el) {
        if (!vis(el)) return false;
        if (el.querySelectorAll("button,[role=button]").length < 2) return false;
        return RISK_TEXT.test(t(el));
      });
      hits.sort(function (a, b) {
        return t(a).length - t(b).length || a.children.length - b.children.length;
      });
      return hits[0] || null;
    }

    function buttonIn(root, names) {
      if (!root) return null;
      var all = Array.from(root.querySelectorAll("button,[role=button],div,span"));
      var leaf = all.filter(function (el) {
        return vis(el) && el.children.length === 0;
      });
      var n, i;
      for (n = 0; n < names.length; n++) {
        for (i = 0; i < leaf.length; i++) {
          if (t(leaf[i]) === names[n]) return leaf[i];
        }
      }
      for (n = 0; n < names.length; n++) {
        for (i = 0; i < all.length; i++) {
          if (vis(all[i]) && t(all[i]) === names[n]) return all[i];
        }
      }
      return null;
    }

    async function handleRisk(state) {
      var modal = riskModal();
      if (!modal) return "none";
      var brief = t(modal).slice(0, 40);
      var cont = buttonIn(modal, ["继续取消", "继续删除", "继续"]);
      var abort = buttonIn(modal, ["暂不取消", "暂不删除", "暂不", "取消", "关闭"]);
      state.riskSeen = (state.riskSeen || 0) + 1;
      if (cont && state.riskSeen <= state.maxContinue) {
        log("风控提示「" + brief + "」→ 继续（本批第 " + state.riskSeen + " 次）", "warn");
        fireClick(cont);
        await sleep(1200);
        return "continue";
      }
      if (abort) {
        log("风控仍拦截「" + brief + "」→ 暂不继续，放弃本批", "warn");
        toast("抖音限制了操作，等几秒自动再试", "warn", 3000);
        fireClick(abort);
        await sleep(800);
        return "abort";
      }
      log("风控弹窗无可用按钮，先不动它", "error");
      return "stuck";
    }

    async function dismissDialogs(state) {
      var result = "none";
      for (var k = 0; k < 8; k++) {
        if (riskModal()) {
          var r = await handleRisk(state);
          if (r === "abort" || r === "stuck") return "risk-" + r;
          result = "risk-" + r;
          continue;
        }
        var names = ["确认取消", "确认删除", "确认"];
        var hit = null;
        for (var i = 0; i < names.length && !hit; i++) {
          var cs = findAll(names[i]);
          cs.sort(function (a, b) {
            return (a.innerText || "").length - (b.innerText || "").length;
          });
          if (cs.length) hit = cs[0];
        }
        if (!hit) break;
        fireClick(hit);
        log("确认: " + t(hit));
        result = "confirmed";
        await sleep(450);
      }
      return result;
    }

    async function actAndConfirm(kind, state) {
      if (!(await act(kind))) return { ok: false };
      await sleep(500);
      var res = await dismissDialogs(state);
      if (res === "risk-abort" || res === "risk-stuck") return { ok: false, risk: true };
      for (var retry = 0; retry < 2; retry++) {
        await sleep(700);
        if (riskModal()) {
          res = await dismissDialogs(state);
          if (res === "risk-abort" || res === "risk-stuck") return { ok: false, risk: true };
          continue;
        }
        var actionLeft = actionNames(kind).some(function (n) {
          return !!find(n);
        });
        if (actionLeft && selCount() != null && selCount() > 0) {
          log("取消可能未生效，重试点击操作");
          if (await act(kind)) {
            await sleep(500);
            res = await dismissDialogs(state);
            if (res === "risk-abort" || res === "risk-stuck") return { ok: false, risk: true };
            continue;
          }
        }
        break;
      }
      return { ok: true };
    }

    async function exitBatch() {
      var b = find("退出管理");
      if (b) {
        fireClick(b);
        log("已退出批量管理，重置选择");
        await sleep(700);
      }
    }

    var SUB_IDS = {
      "视频": "semiTabvideo",
      "音乐": "semiTabmusic",
      "合集": "semiTabcompilation",
      "短剧": "semiTabplaylet",
      "收藏夹": "semiTabfavorite_folder"
    };
    function subTabEl(name) {
      return document.getElementById(SUB_IDS[name]);
    }
    function activeSubTab() {
      for (var name in SUB_IDS) {
        var el = subTabEl(name);
        if (!el) continue;
        var sel = el.getAttribute("aria-selected") === "true";
        if (!sel && /(active|selected)/i.test(el.className || "")) sel = true;
        if (sel) return name;
      }
      return null;
    }
    function menuItems() {
      var bar = subTabEl("音乐") || subTabEl("视频") || subTabEl("合集");
      var minY = bar ? bar.getBoundingClientRect().bottom : 0;
      var arr = Array.prototype.slice.call(document.querySelectorAll('li,[role="listitem"]'));
      var cand = arr.filter(function (el) {
        if (!vis(el)) return false;
        var r = el.getBoundingClientRect();
        if (r.height < 24 || r.top < minY - 4) return false;
        return /\d{1,2}:\d{2}/.test(t(el)) && !!el.querySelector("img,svg");
      });
      return cand.filter(function (el) {
        return !cand.some(function (o) {
          return o !== el && el.contains(o);
        });
      });
    }
    function moreTriggerIn(item) {
      var all = Array.prototype.slice.call(item.querySelectorAll('button,[role="button"],[aria-label],div,span,a'));
      var c = all.filter(function (el) {
        if (!vis(el)) return false;
        var tx = t(el);
        if (tx && !/^(\.{2,3}|…|···|更多)$/.test(tx)) return false;
        var r = el.getBoundingClientRect();
        if (r.width < 8 || r.height < 8 || r.width > 56 || r.height > 56) return false;
        return !!el.querySelector("svg,img") || /^(\.{2,3}|…|···)$/.test(tx);
      });
      if (!c.length) return null;
      c.sort(function (a, b) {
        var ra = a.getBoundingClientRect();
        var rb = b.getBoundingClientRect();
        if (Math.abs(rb.left - ra.left) > 6) return rb.left - ra.left;
        return ra.width * ra.height - rb.width * rb.height;
      });
      return c[0];
    }
    function hoverLike(el) {
      if (!el) return;
      try {
        el.scrollIntoView({ block: "center", inline: "nearest" });
      } catch (e) {}
      var r = el.getBoundingClientRect();
      var o = {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: r.left + r.width / 2,
        clientY: r.top + r.height / 2
      };
      el.dispatchEvent(new PointerEvent("pointerover", o));
      el.dispatchEvent(new PointerEvent("pointerenter", o));
      el.dispatchEvent(new MouseEvent("mouseover", o));
      el.dispatchEvent(new MouseEvent("mouseenter", o));
      el.dispatchEvent(new MouseEvent("mousemove", o));
    }
    async function menuCancelOne(kind, state, live) {
      var items = menuItems();
      if (!items.length) return { empty: true };
      if (!live) {
        log("[safe] 当前列表约 " + items.length + " 条，未取消（真删模式未开）", "warn");
        return { dryRun: true, selected: items.length };
      }
      var item = items[0];
      hoverLike(item);
      await sleep(250);
      var trig = moreTriggerIn(item);
      if (!trig) {
        log("这一行找不到「…」按钮（结构可能变了）", "warn");
        return { error: "no-more-btn" };
      }
      hoverLike(trig);
      await sleep(140);
      fireClick(trig);
      await sleep(650);
      var names = ["取消收藏", "取消喜欢", "删除"];
      var mi = null;
      for (var i = 0; i < names.length && !mi; i++) mi = find(names[i]);
      if (!mi) {
        log("「…」菜单里没找到「取消收藏」", "warn");
        try {
          document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        } catch (e) {}
        await sleep(400);
        return { error: "no-menu-item" };
      }
      var label = t(mi);
      fireClick(mi);
      log("逐条: 点击「" + label + "」");
      await sleep(900);
      await dismissDialogs(state);
      await sleep(700);
      return { ok: true, selected: 1, menu: true };
    }

    async function runKind(kind, live, state) {
      var tabName = kind === "likes" ? "喜欢" : kind === "favs" ? "收藏" : "作品";
      state = state || { riskSeen: 0, maxContinue: 1 };
      log("打开「" + tabName + "」");
      if (riskModal()) {
        log("上一轮残留风控弹窗，先关掉");
        await dismissDialogs(state);
      }
      if (location.pathname.indexOf("/user/self") < 0) {
        location.href = "https://www.douyin.com/user/self";
        await sleep(3500);
      }
      await waitFor(function () {
        return find("批量管理") || find("作品") || find("喜欢") || find("收藏");
      }, 8000);

      var tab = await waitFor(function () {
        return findTab(tabName);
      }, 5000);
      if (tab) {
        fireClick(tab);
        log("等待「" + tabName + "」列表加载…");
        await sleep(kind === "likes" ? 2500 : 1800);
      } else {
        log("未找到页签「" + tabName + "」", "warn");
      }

      if (kind === "favs") {
        var sub = activeSubTab();
        if (sub === "收藏夹" || sub === "合集" || sub === "短剧") {
          var vt = subTabEl("视频");
          if (vt && vis(vt)) {
            fireClick(vt);
            log("「" + sub + "」子页没有批量管理 → 切到「视频」子页");
            await sleep(1600);
            sub = activeSubTab();
          }
        }
        if (sub === "音乐") {
          var mi0 = menuItems();
          if (mi0.length > 0 && !find("批量管理")) {
            log("「音乐」子页没有批量管理 → 用「…」菜单逐条取消（剩 " + mi0.length + " 条）");
            return await menuCancelOne(kind, state, live);
          }
        }
      }

      var ready = await waitForListReady(kind === "likes" ? 20000 : 12000);
      log(
        "列表状态: " +
          JSON.stringify({ ready: ready.ready, empty: ready.empty, cards: ready.cards })
      );
      if (ready.ready && ready.empty) {
        log(kind + " 已空", "ok");
        return { empty: true, selected: 0 };
      }
      if (!ready.ready) {
        log("列表未就绪（可能加载慢），再等 3s 重试", "warn");
        await sleep(3000);
        ready = await waitForListReady(8000);
        if (ready.ready && ready.empty) {
          log(kind + " 已空", "ok");
          return { empty: true, selected: 0 };
        }
        if (!ready.ready && ready.cards === 0) {
          log(kind + " 仍无卡片且无空态，本条跳过本轮，下轮再试", "warn");
          return { error: "list-not-ready" };
        }
      }

      var entered = await enterBatch();
      if (entered === "empty") {
        log(kind + " 已空", "ok");
        return { empty: true, selected: 0 };
      }
      if (!entered) return { error: "no-batch-ui" };

      await sleep(400);
      var n = await selectAll();
      log(kind + " 已选: " + (n == null ? "?" : n));
      diagnose("after-select-" + kind, log);

      if (n === 0) {
        if (hasDefiniteEmptyText() || listCardCount() === 0) {
          log(kind + " 已空/未选中", "warn");
          return { empty: true, selected: 0 };
        }
        log(kind + " 未选中但列表仍在，重试全选", "warn");
        n = await selectAll();
        if (n === 0) return { error: "select-failed" };
      }
      if (!live) {
        log("[safe] 未删除，约 " + (n == null ? "?" : n) + " 条", "warn");
        return { dryRun: true, selected: n };
      }
      var ac = await actAndConfirm(kind, state);
      if (ac && ac.risk) return { risk: true, selected: n };
      if (!ac || !ac.ok) return { error: "no-action" };
      await sleep(1800);
      return { ok: true, selected: n };
    }

    async function runKindUntilDone(kind, live) {
      var processed = 0;
      var round = 0;
      var lastLeft = null;
      var noProgress = 0;
      var riskHits = 0;
      var state = { riskSeen: 0, maxContinue: 1 };
      for (;;) {
        round += 1;
        if (round > 80) {
          log(kind + " 超过 80 轮，停止", "warn");
          return { stopped: "max-rounds", processed: processed, rounds: round };
        }
        state.riskSeen = 0;
        log(kind + " 第 " + round + " 轮");
        if (lastLeft == null) progIndet("清理中 · 已处理 " + processed);
        else progSet(processed / Math.max(1, processed + lastLeft), "已处理 " + processed + " · 剩 " + lastLeft);
        var r = await runKind(kind, live, state);
        if (r && r.dryRun) return r;
        if (r && r.empty) {
          log(kind + " 已空", "ok");
          toast("「" + KIND_CN[kind] + "」已经清空", "ok", 3000);
          return { empty: true, processed: processed, rounds: round };
        }
        if (r && r.risk) {
          riskHits += 1;
          noProgress = 0;
          await exitBatch();
          var wait = Math.min(3000 * riskHits, 15000);
          log(
            kind + " 触发风控，冷却 " + Math.round(wait / 1000) + "s 后重试（第 " + riskHits + " 次）",
            "warn"
          );
          toast("抖音风控冷却 " + Math.round(wait / 1000) + " 秒后自动继续", "warn", 3000);
          progIndet("风控冷却 " + Math.round(wait / 1000) + "s · 已处理 " + processed);
          await sleep(wait);
          if (riskHits >= 4) {
            log(kind + " 风控持续未解除，停止本类，过一会再试", "error");
            toast("风控没解除，先暂停「" + KIND_CN[kind] + "」。建议 10 分钟后再试", "err", 6000);
            return { stopped: "risk", processed: processed, rounds: round };
          }
          continue;
        }
        if (r && r.error) {
          noProgress += 1;
          if (noProgress >= 5) {
            log(kind + " 连续失败，停止", "error");
            return { error: r.error, processed: processed, rounds: round };
          }
          await sleep(1000);
          continue;
        }
        if (r && r.ok) {
          processed += r.selected || 0;
          riskHits = 0;
          await sleep(800);
          if (r.menu) {
            var remain = menuItems().length;
            var subName = activeSubTab() || KIND_CN[kind];
            log("逐条取消成功，剩 " + remain + " 条");
            if (remain === 0) {
              log(subName + " 已清空，共约 " + processed + " 条", "ok");
              toast("「" + subName + "」清理完了，共约 " + processed + " 条", "ok", 3200);
              return { empty: true, processed: processed, rounds: round };
            }
            noProgress = 0;
            lastLeft = remain;
            progSet(processed / Math.max(1, processed + remain), "已处理 " + processed + " · 剩 " + remain);
            toast("「" + subName + "」逐条清理中，还剩 " + remain + " 条", "info", 1800);
            continue;
          }
          if (empty()) {
            log(kind + " 已清空，共约 " + processed + " 条", "ok");
            toast("「" + KIND_CN[kind] + "」清理完了，共约 " + processed + " 条", "ok", 3200);
            return { empty: true, processed: processed, rounds: round };
          }
          var now = selCount();
          var left = now == null ? listCardCount() : now;
          if (lastLeft != null && left >= lastLeft) {
            noProgress += 1;
            if (noProgress >= 5) {
              log(kind + " 连续多轮无进展，停止（可能有权限/风控限制）", "warn");
              toast("连续几次没进展，先停在这里了", "warn", 4500);
              return { stopped: "no-progress", processed: processed, rounds: round, selected: left };
            }
          } else {
            noProgress = 0;
          }
          lastLeft = left;
          progSet(processed / Math.max(1, processed + left), "已处理 " + processed + " · 剩 " + left);
          log(kind + " 仍有剩余（约 " + left + " 条），继续下一轮");
          toast("「" + KIND_CN[kind] + "」清理中，还剩约 " + left + " 条", "info", 2000);
          continue;
        }
        if (empty()) return { empty: true, processed: processed, rounds: round };
        noProgress += 1;
        if (noProgress >= 5) {
          log(kind + " 状态异常，停止", "warn");
          return { stopped: "unknown", processed: processed, rounds: round };
        }
      }
    }

    /* ================= 关注列表管理 ================= */
    var followData = { follows: [], fans: {}, scanned: false };
    var fselected = {};
    var fmutual = {};
    var fprotected = {};
    try { fprotected = JSON.parse(localStorage.getItem("__dyCleanProtected") || "{}") || {}; } catch (e) { fprotected = {}; }
    function saveProtected() {
      try { localStorage.setItem("__dyCleanProtected", JSON.stringify(fprotected)); } catch (e) {}
    }
    function isProtected(r) { return r.mutual || !!fprotected[r.uid]; }
    function selList() {
      return Object.keys(fselected).filter(function (u) { return !fmutual[u] && !fprotected[u]; });
    }

    function uidOf(href) {
      var m = (href || "").match(/\/user\/([A-Za-z0-9_\-]+)/);
      return m ? m[1] : null;
    }
    function findScrollFrom(el) {
      if (!el) return null;
      var p = el, cand = [];
      while (p && p !== document.body) {
        var s = getComputedStyle(p);
        if (p.scrollHeight > p.clientHeight + 40) {
          cand.push(p);
          if (/(auto|scroll)/.test(s.overflowY)) return p;
        }
        p = p.parentElement;
      }
      return cand[0] || null;
    }
    /** 个人主页头部「关注 N」入口（排除隐藏的重复节点） */
    function followEntryEl() {
      var leaves = Array.from(document.querySelectorAll("span,div,p,a")).filter(function (e) {
        return e.children.length === 0 && t(e) === "关注" && vis(e);
      });
      for (var i = 0; i < leaves.length; i++) {
        var p = leaves[i].parentElement;
        if (p && /^关注\s*\d+/.test(t(p)) && vis(p)) return p;
      }
      var all = Array.from(document.querySelectorAll("div,span,a,p")).filter(function (e) {
        return /^关注\s*\d+/.test(t(e)) && vis(e) && e.getBoundingClientRect().height < 90;
      });
      return all[all.length - 1] || null;
    }
    /** 解析当前可见的关注/粉丝行 */
    function parseFollowRows(scope) {
      var root = scope || document;
      var links = Array.from(root.querySelectorAll('a[href*="/user/"]'));
      var rows = [], seen = {};
      links.forEach(function (a) {
        var nm = t(a);
        if (!nm || /头像$/.test(nm) || !vis(a)) return;
        var uid = uidOf(a.getAttribute("href"));
        if (!uid || seen[uid]) return;
        var row = a;
        for (var k = 0; k < 7 && row; k++) {
          if (row.querySelector("button")) break;
          row = row.parentElement;
        }
        if (!row) return;
        var btns = Array.from(row.querySelectorAll("button")).filter(vis);
        var btn = null;
        for (var i = 0; i < btns.length; i++) {
          if (/^(已关注|关注|互相关注|相互关注|回关)$/.test(t(btns[i]))) { btn = btns[i]; break; }
        }
        if (!btn) return;
        seen[uid] = 1;
        rows.push({ uid: uid, name: nm, btn: t(btn), rowEl: row, btnEl: btn });
      });
      return rows;
    }
    function followScroll() {
      var rows = parseFollowRows();
      return rows.length ? findScrollFrom(rows[0].btnEl) : null;
    }
    async function openFollowModal() {
      if (parseFollowRows().length) return true;
      var entry = followEntryEl();
      if (!entry) { log("找不到「关注」入口（请在个人主页）", "error"); return false; }
      fireClick(entry);
      var ok = await waitFor(function () { return parseFollowRows().length > 0; }, 6000);
      if (!ok) {
        fireClick(entry);
        ok = await waitFor(function () { return parseFollowRows().length > 0; }, 5000);
      }
      return !!ok;
    }
    async function closeFollowModal() {
      try {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", keyCode: 27, bubbles: true }));
      } catch (e) {}
      await sleep(400);
      if (parseFollowRows().length) {
        var x = find("关闭") || find("×") || find("✕");
        if (x) fireClick(x);
        await sleep(300);
      }
    }
    async function collectFollow(expected, onProg) {
      var sc = followScroll();
      var scope = sc || document;
      var map = {};
      function grab() {
        parseFollowRows(scope).forEach(function (r) { if (!map[r.uid]) map[r.uid] = r; });
        if (onProg) onProg(Object.keys(map).length);
      }
      grab();
      if (sc) {
        var last = 0, stall = 0;
        for (var i = 0; i < 90; i++) {
          var before = sc.scrollTop;
          sc.scrollTop = sc.scrollHeight;
          if (sc.scrollTop === before) sc.dispatchEvent(new WheelEvent("wheel", { deltaY: 600, bubbles: true, cancelable: true }));
          await sleep(280);
          grab();
          var n = Object.keys(map).length;
          if (n === last) stall++; else stall = 0;
          last = n;
          if (stall >= 5) break;
        }
      }
      return Object.keys(map).map(function (k) { return map[k]; });
    }
    async function collectFanUids(expected, onProg) {
      var rows = parseFollowRows();
      var sc = rows.length ? findScrollFrom(rows[0].btnEl) : followScroll();
      var scope = sc || document;
      var set = {};
      function grab() {
        Array.from(scope.querySelectorAll('a[href*="/user/"]')).forEach(function (a) {
          var nm = t(a);
          if (!nm || /头像$/.test(nm) || !vis(a)) return;
          var uid = uidOf(a.getAttribute("href"));
          if (uid) set[uid] = 1;
        });
        if (onProg) onProg(Object.keys(set).length);
      }
      grab();
      if (sc) {
        var last = 0, stall = 0;
        for (var i = 0; i < 90; i++) {
          var before = sc.scrollTop;
          sc.scrollTop = sc.scrollHeight;
          if (sc.scrollTop === before) sc.dispatchEvent(new WheelEvent("wheel", { deltaY: 600, bubbles: true, cancelable: true }));
          await sleep(280);
          grab();
          var n = Object.keys(set).length;
          if (n === last) stall++; else stall = 0;
          last = n;
          if (stall >= 5) break;
        }
      }
      return set;
    }
    function renderFollowList() {
      var box = sh.getElementById("flist");
      if (!box) return;
      var q = (sh.getElementById("fsearch").value || "").trim().toLowerCase();
      box.innerHTML = "";
      if (!followData.scanned) {
        box.innerHTML = "<div class='fempty'>点上方「扫描关注列表」开始</div>";
        return;
      }
      var list = followData.follows.filter(function (r) {
        return !q || r.name.toLowerCase().indexOf(q) >= 0;
      });
      if (!list.length) {
        box.innerHTML = "<div class='fempty'>没有匹配的用户</div>";
        return;
      }
      list.forEach(function (r) {
        var prot = isProtected(r);
        var lab = document.createElement("label");
        lab.className = "frow" + (prot ? " locked" : "");
        lab.setAttribute("data-uid", r.uid);
        var ck = document.createElement("input");
        ck.type = "checkbox";
        ck.className = "fck";
        if (prot) {
          ck.disabled = true;
        } else {
          ck.checked = !!fselected[r.uid];
          ck.addEventListener("change", function () {
            if (ck.checked) fselected[r.uid] = 1; else delete fselected[r.uid];
            updateFollowStats();
          });
        }
        var nm = document.createElement("span");
        nm.className = "fname";
        nm.textContent = r.name;
        nm.title = r.name + "（右键可锁定保护）";
        lab.appendChild(ck);
        lab.appendChild(nm);
        if (r.mutual) {
          var b = document.createElement("span");
          b.className = "fmut";
          b.textContent = "🔒 互关";
          lab.appendChild(b);
        } else if (fprotected[r.uid]) {
          var b2 = document.createElement("span");
          b2.className = "fmut lock";
          b2.textContent = "🔒 保护";
          lab.appendChild(b2);
        }
        lab.addEventListener("contextmenu", function (e) {
          e.preventDefault();
          e.stopPropagation();
          openRowMenu(r, e.clientX, e.clientY);
        });
        box.appendChild(lab);
      });
    }
    /** 右键菜单：锁定 / 解除保护（互关为自动保护，不可解除） */
    function ctxRoot() {
      var h = document.getElementById("__dyCleanCtx");
      return h && h.shadowRoot ? h.shadowRoot : h;
    }
    function openRowMenu(r, x, y) {
      var root = ctxRoot();
      var ctx = root && root.getElementById ? root.getElementById("ctx") : null;
      if (!ctx) { toast("右键菜单没准备好，刷新一下页面", "warn"); return; }
      ctx.innerHTML = "";
      function item(txt, dis, fn) {
        var b = document.createElement("button");
        b.textContent = txt;
        if (dis) b.className = "dis";
        else b.addEventListener("click", function (ev) { ev.stopPropagation(); closeRowMenu(); fn(); });
        ctx.appendChild(b);
      }
      if (r.mutual) {
        item("🔒 互关自动保护（不可解除）", true, function () {});
      } else if (fprotected[r.uid]) {
        item("🔓 解除保护", false, function () {
          delete fprotected[r.uid];
          saveProtected();
          renderFollowList();
          updateFollowStats();
          log("已解除保护：" + r.name, "warn");
          toast("已解除保护：" + r.name, "info");
        });
      } else {
        item("🔒 锁定保护（记住）", false, function () {
          fprotected[r.uid] = 1;
          delete fselected[r.uid];
          saveProtected();
          renderFollowList();
          updateFollowStats();
          log("已锁定保护：" + r.name + "（下次扫描仍保护）", "ok");
          toast("已锁定保护：" + r.name, "ok");
        });
      }
      ctx.classList.add("show");
      var cw = 180, chh = ctx.children.length * 31 + 12;
      var px = Math.max(6, Math.min(x, innerWidth - cw - 8));
      var py = Math.max(6, Math.min(y, innerHeight - chh - 8));
      ctx.style.left = px + "px";
      ctx.style.top = py + "px";
    }
    function closeRowMenu() {
      var root = ctxRoot();
      var ctx = root && root.getElementById ? root.getElementById("ctx") : null;
      if (ctx) ctx.classList.remove("show");
    }
    document.addEventListener("click", function (e) {
      var path = e.composedPath ? e.composedPath() : [];
      var inside = path.some(function (n) { return n && n.id === "ctx" || (n && n.id === "__dyCleanCtx"); });
      if (inside) return;
      closeRowMenu();
    }, true);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeRowMenu(); }, true);
    sh.addEventListener("scroll", closeRowMenu, true);
    window.addEventListener("scroll", closeRowMenu, true);
    window.addEventListener("resize", closeRowMenu);
    function updateFollowStats() {
      var total = followData.follows.length;
      var mc = Object.keys(fmutual).length;
      var prot = followData.follows.filter(isProtected).length;
      var manual = prot - mc;
      var sel = selList().length;
      var st = sh.getElementById("fstats");
      if (st) {
        st.innerHTML = followData.scanned
          ? "总关注 <b>" + total + "</b> · 互关 <b>" + mc + "</b> · 手动保护 <b>" + manual + "</b> · 可取关 <b>" + (total - prot) + "</b> · 已选 <b>" + sel + "</b>"
          : "尚未扫描";
      }
      var go = sh.getElementById("fgo");
      if (go) go.innerHTML = "<span class='sheen'></span>取关所选 (" + sel + ")";
      var fc = sh.getElementById("fcnt");
      if (fc) fc.textContent = String(sel);
      var fall = sh.getElementById("fall");
      if (fall) {
        var selectable = followData.follows.filter(function (r) { return !isProtected(r); });
        fall.checked = selectable.length > 0 && selectable.every(function (r) { return fselected[r.uid]; });
      }
    }
    async function scanFollows() {
      setStatus("SCANNING", true);
      toast("正在扫描关注列表，请保持页面在前台", "info", 3000);
      log("开始扫描关注列表…");
      if (location.pathname.indexOf("/user/self") < 0) {
        location.href = "https://www.douyin.com/user/self";
        await sleep(3500);
      }
      if (!(await openFollowModal())) {
        setStatus("STANDBY", false);
        progHide();
        toast("没打开关注列表，请手动点一下主页的「关注」再扫描", "err", 4500);
        log("打开关注弹窗失败", "error");
        return;
      }
      await sleep(600);
      progSet(0, "扫描关注 0%");
      var follows = await collectFollow(0, function (n) {
        progSet(0.5 * Math.min(1, n / Math.max(1, tabNum("关注") || n)), "关注 " + n + (tabNum("关注") ? "/" + tabNum("关注") : ""));
      });
      log("关注列表收集到 " + follows.length + " 人");
      var fans = {};
      var ftab = findTab("粉丝指数") || findTab("粉丝");
      if (ftab) {
        fireClick(ftab);
        await sleep(1300);
        var fanTotal = tabNum("粉丝指数") || tabNum("粉丝");
        fans = await collectFanUids(0, function (n) {
          progSet(0.5 + 0.5 * Math.min(1, n / Math.max(1, fanTotal || n)), "粉丝 " + n + (fanTotal ? "/" + fanTotal : ""));
        });
        log("粉丝列表收集到 " + Object.keys(fans).length + " 人");
        var back = findTab("关注");
        if (back) fireClick(back);
        await sleep(600);
      } else {
        log("没找到粉丝页签，互关仅按按钮文案判定", "warn");
      }
      await closeFollowModal();
      fmutual = {};
      follows.forEach(function (r) {
        var isMut = /互相关注|相互关注/.test(r.btn) || !!fans[r.uid];
        r.mutual = isMut;
        if (isMut) fmutual[r.uid] = 1;
      });
      followData = { follows: follows, fans: fans, scanned: true };
      fselected = {};
      renderFollowList();
      updateFollowStats();
      var mc = Object.keys(fmutual).length;
      setStatus("STANDBY", false);
      progSet(1, "完成 " + follows.length + " 人");
      progHide(1200);
      log("扫描完成：关注 " + follows.length + " · 互关保护 " + mc + " · 可取关 " + (follows.length - mc), "ok");
      toast("扫描完成：" + follows.length + " 人关注，" + mc + " 个互关已锁定保护", "ok", 4200);
    }
    function findFollowRow(uid) {
      var rows = parseFollowRows();
      for (var i = 0; i < rows.length; i++) if (rows[i].uid === uid) return rows[i];
      return null;
    }
    /** 精确匹配「确认取消关注？」弹层（按标题文案，不依赖 class/z-index） */
    function followConfirmDialog() {
      var boxes = Array.from(document.querySelectorAll("div,[role=dialog]")).filter(function (el) {
        if (!vis(el)) return false;
        var x = t(el);
        return /确认取消关注|确认取消/.test(x) && x.length < 80 && el.querySelectorAll("button,[role=button]").length >= 2;
      });
      boxes.sort(function (a, b) { return t(a).length - t(b).length; });
      return boxes[0] || null;
    }
    /** 页面全屏模态遮罩（会盖住面板导致点不动） */
    function pageMasks() {
      return Array.from(document.querySelectorAll("div")).filter(function (el) {
        if (!vis(el)) return false;
        var s = getComputedStyle(el);
        if (s.position !== "fixed") return false;
        var r = el.getBoundingClientRect();
        return r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9 && /mask|wrap|modal|overlay/i.test(el.className || "");
      });
    }
    /** 有遮罩时：关掉遮罩的指针拦截 + 把面板/提示重挂 body 末尾，保证面板永远可点 */
    function keepPanelOnTop() {
      var masks = pageMasks();
      if (!masks.length) return;
      masks.forEach(function (m) {
        if (m.style.pointerEvents !== "none") m.style.pointerEvents = "none";
      });
      var h = document.getElementById("__dyCleanTM");
      if (h && document.body.lastElementChild !== h) document.body.appendChild(h);
      var th = document.getElementById("__dyCleanToast");
      if (th && document.body.lastElementChild !== th) document.body.appendChild(th);
      var cx = document.getElementById("__dyCleanCtx");
      if (cx && document.body.lastElementChild !== cx) document.body.appendChild(cx);
    }
    /** 取关确认弹层的肯定按钮（限定在浮层/对话框内，避免误点页面按钮） */
    function unfollowConfirmBtn() {
      var dlg = followConfirmDialog();
      if (dlg) {
        var b = buttonIn(dlg, ["确认", "确定", "取消关注", "继续取消"]);
        if (b) return b;
      }
      var names = ["取消关注", "不再关注", "确定", "确认", "继续取消"];
      var all = Array.from(document.querySelectorAll("button,[role=button],div,span")).filter(function (el) {
        if (!vis(el)) return false;
        if (names.indexOf(t(el)) < 0) return false;
        if (el.closest("[role=dialog],[class*=modal],[class*=Modal],[class*=popover],[class*=Popover],[class*=dialog],[class*=Dialog]")) return true;
        var p = el, z = 0;
        while (p && p !== document.body) {
          var ps = getComputedStyle(p);
          if (ps.position === "fixed" || ps.position === "absolute") z = Math.max(z, parseInt(ps.zIndex) || 0);
          p = p.parentElement;
        }
        return z >= 1000;
      });
      all.sort(function (a, b) { return (a.innerText || "").length - (b.innerText || "").length; });
      return all[0] || null;
    }
    async function unfollowOne(uid, state) {
      var row = findFollowRow(uid);
      if (!row) return { error: "row-not-visible" };
      if (row.mutual || fmutual[uid] || fprotected[uid]) return { error: "protected" };
      if (!/已关注|互相关注/.test(row.btn)) return { error: "not-following" };
      fireClick(row.btnEl);
      var cf = await waitFor(function () { return unfollowConfirmBtn(); }, 2500, 150);
      if (cf) { keepPanelOnTop(); fireClick(cf); await sleep(600); }
      if (riskModal()) {
        var rr = await handleRisk(state);
        if (rr === "abort" || rr === "stuck") return { risk: true };
        await sleep(600);
      }
      var r2 = await waitFor(function () {
        var rr = findFollowRow(uid);
        return (!rr || /^关注$/.test(rr.btn)) ? (rr || { gone: true }) : null;
      }, 3000, 200);
      if (r2) return { ok: true };
      var cf2 = unfollowConfirmBtn();
      if (cf2) {
        keepPanelOnTop();
        fireClick(cf2);
        var r3 = await waitFor(function () {
          var rr = findFollowRow(uid);
          return (!rr || /^关注$/.test(rr.btn)) ? (rr || { gone: true }) : null;
        }, 3000, 200);
        if (r3) return { ok: true };
      }
      if (riskModal()) {
        var rr2 = await handleRisk(state);
        if (rr2 === "abort" || rr2 === "stuck") return { risk: true };
      }
      return { error: "still-following" };
    }
    async function runUnfollow(uids) {
      var targets = uids.filter(function (u) { return !fmutual[u] && !fprotected[u]; });
      if (!targets.length) { log("没有可取关的对象（互关/锁定已保护）", "warn"); return; }
      var runLog = [];
      function rl(msg) { runLog.push(new Date().toLocaleString("zh-CN", { hour12: false }) + " " + msg); }
      rl("开始取关 " + targets.length + " 人");
      setStatus("RUNNING · LIVE", true);
      toast("开始取关 " + targets.length + " 人，互关用户已跳过", "info", 3200);
      log("RUN LIVE → 取关 " + targets.length + " 人");
      if (!(await openFollowModal())) {
        setStatus("STANDBY", false);
        progHide();
        toast("没打开关注列表，取关中止", "err");
        return;
      }
      var pending = {};
      targets.forEach(function (u) { pending[u] = 1; });
      var done = 0, riskHits = 0, noProg = 0;
      progSet(0, "取关 0/" + targets.length);
      var state = { riskSeen: 0, maxContinue: 1 };
      for (var round = 0; round < 500; round++) {
        if (!Object.keys(pending).length) break;
        state.riskSeen = 0;
        keepPanelOnTop();
        var linger = followConfirmDialog();
        if (linger) {
          var lb = buttonIn(linger, ["确认", "确定", "取消关注"]);
          if (lb) { fireClick(lb); await sleep(600); }
        }
        var rows = parseFollowRows();
        var target = null;
        for (var i = 0; i < rows.length; i++) {
          if (pending[rows[i].uid] && !rows[i].mutual && !fmutual[rows[i].uid] && !fprotected[rows[i].uid]) { target = rows[i]; break; }
        }
        if (!target) {
          var sc = followScroll();
          if (sc) {
            var b = sc.scrollTop;
            sc.scrollTop = sc.scrollTop + sc.clientHeight * 0.8;
            if (sc.scrollTop === b) sc.scrollTop = 0;
            await sleep(420);
          }
          noProg++;
          if (noProg >= 14) { log("找不到剩余选中用户，停止", "warn"); break; }
          continue;
        }
        noProg = 0;
        var r = await unfollowOne(target.uid, state);
        if (r.ok) {
          delete pending[target.uid];
          delete fselected[target.uid];
          done++;
          progSet(done / targets.length, "取关 " + done + "/" + targets.length);
          log("已取关 " + target.name + "（" + done + "/" + targets.length + "）", "ok");
          rl("OK 取关 " + target.name + " uid=" + target.uid);
          toast("取关中 " + done + "/" + targets.length, "info", 1100);
          updateFollowStats();
          await sleep(900);
        } else if (r.risk) {
          riskHits++;
          var wait = Math.min(3000 * riskHits, 15000);
          log("取关触发风控，冷却 " + Math.round(wait / 1000) + "s（第 " + riskHits + " 次）", "warn");
          rl("RISK 风控冷却第 " + riskHits + " 次");
          progIndet("风控冷却 " + Math.round(wait / 1000) + "s · " + done + "/" + targets.length);
          toast("风控冷却 " + Math.round(wait / 1000) + " 秒后自动继续", "warn", 3000);
          await sleep(wait);
          if (riskHits >= 4) {
            log("风控持续未解除，暂停取关", "error");
            toast("风控没解除，先暂停，建议 10 分钟后再试", "err", 6000);
            break;
          }
        } else {
          log("取关 " + target.name + " 失败：" + (r.error || ""), "warn");
          rl("FAIL " + target.name + " " + (r.error || ""));
          delete pending[target.uid];
          delete fselected[target.uid];
          await sleep(600);
        }
      }
      await closeFollowModal();
      setStatus("DONE", false);
      progSet(done / targets.length, "完成 " + done + "/" + targets.length);
      progHide(1600);
      toast("取关完成，成功 " + done + " 人", "ok", 4000);
      updateFollowStats();
      rl("结束 成功 " + done + " / " + targets.length);
      var wrote = await appendLogFile(runLog.join("\n") + "\n");
      if (wrote) log("取关日志已写入文档文件夹 dy-clean-unfollow.log", "ok");
      else if (logDirHandle) log("日志写入失败（可能权限过期，点📁重选文件夹）", "warn");
      else log("未设置日志文件夹，点📁可把取关日志保存到文档", "warn");
    }

    sh.getElementById("fscan").addEventListener("click", function () { scanFollows(); });
    sh.getElementById("fsearch").addEventListener("input", function () { renderFollowList(); });
    sh.getElementById("fall").addEventListener("change", function () {
      var on = sh.getElementById("fall").checked;
      followData.follows.forEach(function (r) {
        if (isProtected(r)) return;
        if (on) fselected[r.uid] = 1; else delete fselected[r.uid];
      });
      renderFollowList();
      updateFollowStats();
    });
    var fconfirmEl = sh.getElementById("fconfirm");
    var fcfTextEl = sh.getElementById("fcfText");
    sh.getElementById("fgo").addEventListener("click", function () {
      var sel = selList();
      if (!followData.scanned) { log("请先扫描关注列表", "warn"); toast("先点「扫描关注列表」", "warn"); return; }
      if (!sel.length) { log("还没有勾选要取关的人", "warn"); toast("先勾选要取关的人（互关/已锁定的除外）", "warn"); return; }
      var mc = Object.keys(fmutual).length;
      var manual = followData.follows.filter(function (r) { return !r.mutual && fprotected[r.uid]; }).length;
      fcfTextEl.innerHTML =
        "将取关你勾选的 <b>" + sel.length + "</b> 个用户。<br>" +
        "互关 <b>" + mc + "</b> 人 + 手动锁定 <b>" + manual + "</b> 人已保护，<b>不会</b>被取关。<br>" +
        "取关后对方不会收到通知，但你可以重新关注。";
      fconfirmEl.classList.add("show");
      setStatus("AWAITING CONFIRM", false);
      toast("请先看面板上的确认提示", "warn");
      log("等待确认：取关 " + sel.length + " 人");
    });
    sh.getElementById("fcfNo").addEventListener("click", function () {
      fconfirmEl.classList.remove("show");
      setStatus("STANDBY", false);
      log("已取消，没有取关任何人", "warn");
      toast("已取消，什么都没做", "info");
    });
    sh.getElementById("fcfYes").addEventListener("click", function () {
      var sel = selList();
      fconfirmEl.classList.remove("show");
      if (!sel.length) return;
      ensureLogPerm();
      runUnfollow(sel);
    });

    /* ---------- 取关日志落盘到「文档」文件夹 ---------- */
    var logDirHandle = null;
    function idbOpen() {
      return new Promise(function (res, rej) {
        var rq = indexedDB.open("__dyCleanLog", 1);
        rq.onupgradeneeded = function () { rq.result.createObjectStore("kv"); };
        rq.onsuccess = function () { res(rq.result); };
        rq.onerror = function () { rej(rq.error); };
      });
    }
    async function idbGet(k) {
      try {
        var db = await idbOpen();
        return await new Promise(function (res) {
          var rq = db.transaction("kv", "readonly").objectStore("kv").get(k);
          rq.onsuccess = function () { res(rq.result); };
          rq.onerror = function () { res(null); };
        });
      } catch (e) { return null; }
    }
    async function idbSet(k, v) {
      try {
        var db = await idbOpen();
        return await new Promise(function (res) {
          var tx = db.transaction("kv", "readwrite");
          tx.objectStore("kv").put(v, k);
          tx.oncomplete = function () { res(true); };
          tx.onerror = function () { res(false); };
        });
      } catch (e) { return false; }
    }
    function updateLogDirLabel() {
      var b = sh.getElementById("flogdir");
      if (b) {
        b.textContent = logDirHandle ? ("📁 " + logDirHandle.name) : "📁 选择日志目录";
        b.title = logDirHandle
          ? "取关日志将追加写入 " + logDirHandle.name + "\\dy-clean-unfollow.log（点击可换目录）"
          : "点一次授权「文档」目录，之后取关记录自动落盘";
      }
    }
    async function initLogDir() {
      logDirHandle = (await idbGet("dir")) || null;
      updateLogDirLabel();
    }
    async function pickLogDir() {
      if (!window.showDirectoryPicker) { toast("此浏览器不支持选择文件夹", "err"); return; }
      try {
        var h = await window.showDirectoryPicker({ id: "dy-clean-log", mode: "readwrite", startIn: "documents" });
        logDirHandle = h;
        await idbSet("dir", h);
        updateLogDirLabel();
        log("日志文件夹已设为：" + h.name, "ok");
        toast("取关日志将保存到：" + h.name, "ok", 4000);
      } catch (e) {
        toast("未选择文件夹", "warn");
      }
    }
    async function ensureLogPerm() {
      if (!logDirHandle) return false;
      try {
        if ((await logDirHandle.queryPermission({ mode: "readwrite" })) === "granted") return true;
        return (await logDirHandle.requestPermission({ mode: "readwrite" })) === "granted";
      } catch (e) { return false; }
    }
    async function appendLogFile(text) {
      if (!logDirHandle) return false;
      if (!(await ensureLogPerm())) return false;
      try {
        var fh = await logDirHandle.getFileHandle("dy-clean-unfollow.log", { create: true });
        var size = (await fh.getFile()).size;
        var w = await fh.createWritable({ keepExistingData: true });
        await w.seek(size);
        await w.write(text);
        await w.close();
        return true;
      } catch (e) { return false; }
    }
    sh.getElementById("flogdir").addEventListener("click", function () { pickLogDir(); });
    initLogDir();

    /* ================= 清理视图事件 ================= */
    sh.getElementById("diag").addEventListener("click", function () {
      diagnose("manual", log);
      log("诊断已写入上方", "ok");
    });

    var confirmEl = sh.getElementById("confirm");
    var cfTextEl = sh.getElementById("cfText");
    var KIND_CN = { likes: "喜欢", favs: "收藏", works: "作品" };

    function targetLabels(targets) {
      return targets.map(function (k) { return KIND_CN[k] || k; });
    }

    async function runAll(targets, live) {
      log("RUN " + (live ? "LIVE" : "SAFE") + " → " + targets.join(" · "));
      setStatus(live ? "RUNNING · LIVE" : "RUNNING · SAFE", true);
      if (live) {
        toast("开始清理：" + targetLabels(targets).join("、") + " · 请保持页面在前台", "info", 3200);
      } else {
        toast("试运行中：只统计数量，不会删除任何内容", "info", 3200);
      }
      diagnose("start", log);
      progIndet(live ? "清理启动…" : "试运行统计中…");
      for (var i = 0; i < targets.length; i++) {
        log("— " + targets[i] + " —");
        if (targets.length > 1) progIndet(KIND_CN[targets[i]] + " · 第 " + (i + 1) + "/" + targets.length + " 项");
        await runKindUntilDone(targets[i], live);
        await sleep(1000);
      }
      setStatus("DONE", false);
      progSet(1, "任务结束");
      progHide(1800);
      log("任务结束", "ok");
      toast(live ? "清理任务已结束，看下方日志确认结果" : "试运行结束，未删除任何内容", "ok", 4200);
    }

    sh.getElementById("go").addEventListener("click", async function () {
      var live = sh.getElementById("live").checked;
      var targets = [];
      if (sh.getElementById("likes").checked) targets.push("likes");
      if (sh.getElementById("favs").checked) targets.push("favs");
      if (sh.getElementById("works").checked) targets.push("works");
      if (!targets.length) {
        log("请至少勾选一项要清理的内容", "warn");
        toast("还没有勾选要清理的内容", "warn");
        return;
      }
      if (!live) {
        confirmEl.classList.remove("show");
        await runAll(targets, false);
        return;
      }
      var names = targetLabels(targets);
      var verb = targets.indexOf("works") >= 0 ? "删除" : "取消";
      cfTextEl.innerHTML =
        "将" + verb + "你勾选的 <b>" + names.join("、") + "</b> 里的全部内容。<br>" +
        "执行后 <b>无法恢复</b>，抖音没有回收站。";
      confirmEl.classList.add("show");
      setStatus("AWAITING CONFIRM", false);
      toast("请先看面板上的确认提示", "warn");
      log("等待确认：将" + verb + names.join("、"));
    });

    sh.getElementById("cfNo").addEventListener("click", function () {
      confirmEl.classList.remove("show");
      setStatus("STANDBY", false);
      log("已取消，没有执行任何操作", "warn");
      toast("已取消，什么都没删", "info");
    });

    sh.getElementById("cfYes").addEventListener("click", async function () {
      var targets = [];
      if (sh.getElementById("likes").checked) targets.push("likes");
      if (sh.getElementById("favs").checked) targets.push("favs");
      if (sh.getElementById("works").checked) targets.push("works");
      confirmEl.classList.remove("show");
      if (!targets.length) return;
      await runAll(targets, true);
    });

    log("控制台就绪 v1.8.7 · 扫描/清理进度条 + 右键锁定保护 + 取关日志落盘文档");
    setInterval(function () { keepPanelOnTop(); }, 500);
  }

  function whenReady() {
    if (document.body) ensurePanel();
    else document.addEventListener("DOMContentLoaded", ensurePanel, { once: true });
    setInterval(function () {
      if (document.body && !document.getElementById("__dyCleanTM")) ensurePanel();
    }, 2000);
  }
  whenReady();
})();