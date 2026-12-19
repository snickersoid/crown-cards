/* Crown Cards: полный экран Telegram Mini App — ТОЛЬКО по кнопке игрока (слово владельца 09.12.2026).
   По умолчанию окно обычное (expanded): шапка Telegram и кнопки чата доступны.
   Выбор хранится в localStorage + Telegram CloudStorage (ключ cc_fs = "1" | "0"). */
(function () {
  var tg = window.Telegram && window.Telegram.WebApp;
  if (!tg || window.__ccFs) return;
  window.__ccFs = true;
  var KEY = "cc_fs";
  var LOW = !!(document.currentScript && document.currentScript.getAttribute("data-pos") === "low");   // зал: сверху меню и радиола — кнопка ниже них
  var BL = !!(document.currentScript && document.currentScript.getAttribute("data-pos") === "bl");   // стол таверны: сверху шапка стола, кнопку ставим слева внизу
  function atLeast(v) { try { return !!(tg.isVersionAtLeast && tg.isVersionAtLeast(v)); } catch (e) { return false; } }
  var can = typeof tg.requestFullscreen === "function" && atLeast("8.0");
  if (!can) return;                       // старый клиент / десктоп без поддержки — кнопка не нужна
  var lang = ((tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.language_code) || navigator.language || "ru").slice(0, 2);
  var ru = ["ru", "uk", "be", "kk"].indexOf(lang) >= 0;
  var TXT = ru ? { on: "На весь экран", off: "Свернуть", fail: "Не удалось открыть на весь экран" }
              : { on: "Fullscreen", off: "Exit fullscreen", fail: "Fullscreen is unavailable" };
  function getPref() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function setPref(v) {
    try { localStorage.setItem(KEY, v); } catch (e) {}
    try { if (atLeast("6.9") && tg.CloudStorage) tg.CloudStorage.setItem(KEY, v, function () {}); } catch (e) {}
  }
  function enter() { try { if (!tg.isFullscreen) tg.requestFullscreen(); } catch (e) {} }
  function leave() { try { if (tg.isFullscreen && typeof tg.exitFullscreen === "function") tg.exitFullscreen(); } catch (e) {} }

  // кнопка
  var css = document.createElement("style");
  css.textContent =
    "#ccFsBtn{position:fixed;z-index:2147483000;right:calc(8px + env(safe-area-inset-right,0px));" +
    "top:6px;display:flex;align-items:center;gap:6px;height:30px;padding:0 10px 0 8px;" +
    "border:1px solid rgba(255,215,140,.45);border-radius:15px;background:rgba(20,12,6,.72);color:#f4e2b8;" +
    "font:600 12px/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;cursor:pointer;opacity:.82;" +
    "-webkit-tap-highlight-color:transparent;touch-action:manipulation}" +
    "#ccFsBtn:active{opacity:1}#ccFsBtn svg{width:14px;height:14px}" +
    "@media (max-height:430px){#ccFsBtn span{display:none}#ccFsBtn{width:30px;padding:0;justify-content:center}}" +
    "#ccFsToast{position:fixed;z-index:2147483001;left:50%;transform:translateX(-50%);top:56px;" +
    "background:rgba(20,12,6,.9);color:#f4e2b8;font:600 12px system-ui,sans-serif;padding:8px 12px;border-radius:10px}";
  var btn = document.createElement("button");
  btn.id = "ccFsBtn"; btn.type = "button";
  var ICON_ON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"/></svg>';
  var ICON_OFF = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 2v4H2M14 6h-4V2M10 14v-4h4M2 10h4v4"/></svg>';
  function render() {
    var fsNow = !!tg.isFullscreen;
    btn.innerHTML = (fsNow ? ICON_OFF : ICON_ON) + "<span>" + (fsNow ? TXT.off : TXT.on) + "</span>";
    btn.setAttribute("aria-label", fsNow ? TXT.off : TXT.on);
    btn.setAttribute("data-fs", fsNow ? "1" : "0");
    // в полном экране сверху кнопки Telegram («Закрыть», ⌄ ⋮) — ставим свою кнопку ниже них
    var a = tg.safeAreaInset || {}, c = tg.contentSafeAreaInset || {}, t = (a.top || 0) + (c.top || 0);
    if (fsNow && t < 44) t = 56;
    if (BL) { btn.style.top = "auto"; btn.style.right = "auto"; btn.style.left = "calc(6px + env(safe-area-inset-left,0px))"; btn.style.bottom = "calc(6px + env(safe-area-inset-bottom,0px))"; btn.style.opacity = ".6"; }
    else btn.style.top = ((fsNow ? t : 0) + (LOW ? 54 : 6)) + "px";
  }
  function toast(t) {
    var d = document.createElement("div"); d.id = "ccFsToast"; d.textContent = t; document.body.appendChild(d);
    setTimeout(function () { try { d.remove(); } catch (e) {} }, 2500);
  }
  btn.addEventListener("click", function () {
    if (tg.isFullscreen) { setPref("0"); leave(); } else { setPref("1"); enter(); }
    try { if (tg.HapticFeedback && atLeast("6.1")) tg.HapticFeedback.selectionChanged(); } catch (e) {}
  });
  function mount() {
    if (!document.body) return document.addEventListener("DOMContentLoaded", mount, { once: true });
    document.head.appendChild(css); document.body.appendChild(btn); render();
  }
  try { tg.onEvent("fullscreenChanged", function () { render(); try { window.dispatchEvent(new Event("resize")); } catch (e) {} }); } catch (e) {}
  ["safeAreaChanged", "contentSafeAreaChanged"].forEach(function (e) { try { tg.onEvent(e, render); } catch (x) {} });
  try { tg.onEvent("fullscreenFailed", function () { setPref("0"); render(); toast(TXT.fail); }); } catch (e) {}
  mount();

  // применение сохранённого выбора: по умолчанию (нет выбора) — обычный режим
  function apply(pref) {
    if (pref === "1") enter();
    else if (tg.isFullscreen) leave();     // открыто в полном экране настройкой бота, игрок его не выбирал — сворачиваем
    render();
  }
  var pref = getPref();
  if (pref === null && atLeast("6.9") && tg.CloudStorage) {
    try { tg.CloudStorage.getItem(KEY, function (err, v) { var p = (!err && (v === "1" || v === "0")) ? v : "0"; try { localStorage.setItem(KEY, p); } catch (e) {} apply(p); }); }
    catch (e) { apply("0"); }
  } else apply(pref === "1" ? "1" : "0");
})();
