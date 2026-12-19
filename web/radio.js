// Музыка «Радиолы» CROWN Видика в зале со столами и за столами Таверны.
// Станции и песни — radio.json рядом с этим файлом (снимок эфира Видика), сами песни играют с Видика.
// Маленький переключатель в стиле Радиолы: ⏻ · ◀ · табло «FM 93.4 · МИКС» · ▶.
// Ничего не качается, пока игрок не коснулся экрана: игра открывается так же быстро, как без музыки.
// Вкл/выкл, станция, песня и место в ней запоминаются и продолжаются при переходе зал → стол → зал.
const KEY = "cc_radio2", POS = "cc_radio_pos", VOL = "cc_radio_vol";   // 11.12: ключ новый — музыка по умолчанию ВЫКЛЮЧЕНА у всех, включают сами
const NAMES = {mix: {ru: "Микс", en: "Mix"}, disco: {ru: "Диско", en: "Disco"}, synth: {ru: "Синти-поп", en: "Synth-pop"}, rock: {ru: "Рок", en: "Rock"},
  jazz: {ru: "Джаз", en: "Jazz"}, chill: {ru: "Чилл", en: "Chill"}, xm: {ru: "Рождество", en: "Christmas"}, calm: {ru: "111 Гц", en: "111 Hz"}};
const lang = (() => { try { const u = window.Telegram.WebApp.initDataUnsafe.user; return (u && u.language_code || navigator.language || "ru").slice(0, 2); } catch (e) { return (navigator.language || "ru").slice(0, 2); } })();
const ru = ["ru", "uk"].includes(lang);
const FREQ = [93.4, 95.1, 97.8, 99.6, 101.2, 103.7, 105.5, 107.9];

let on = false;
try { on = localStorage.getItem(KEY) === "1"; } catch (e) {}
const a = new Audio();
a.preload = "none"; a.volume = 0.3;
try { const v = parseFloat(localStorage.getItem(VOL)); if (v >= 0 && v <= 1) a.volume = v; } catch (e) {}
let stations = [], st = 0, i = 0, ready = null, startAt = 0, armed = false;
const views = new Set(), hooks = new Set();

function save() {
  try { const s = stations[st]; if (s && s.items[i]) localStorage.setItem(POS, JSON.stringify({s: s.id, id: s.items[i].id, t: Math.floor(a.currentTime || 0)})); } catch (e) {}
}
function setTrack(n, t = 0) {
  const list = stations[st].items;
  i = (n + list.length) % list.length; startAt = t;
  a.src = list[i].src;
}
a.addEventListener("loadedmetadata", () => { if (startAt) { try { a.currentTime = startAt; } catch (e) {} startAt = 0; } });
a.addEventListener("ended", () => { setTrack(i + 1); if (on) a.play().catch(() => {}); });
a.addEventListener("error", () => { if (stations[st] && stations[st].items.length > 1) { setTrack(i + 1); if (on) a.play().catch(() => {}); } });

// список станций грузим только после первого касания (12 КБ), песню — когда пора играть
function init() {
  if (!ready) ready = fetch(new URL("radio.json", import.meta.url)).then(r => r.json()).then(j => {
    stations = (j.stations || []).filter(s => s.items && s.items.length);
    if (!stations.length) return;
    let p = {};
    try { p = JSON.parse(localStorage.getItem(POS) || "{}"); } catch (e) {}
    st = Math.max(0, stations.findIndex(s => s.id === p.s));
    const k = stations[st].items.findIndex(x => x.id === p.id);
    setTrack(k >= 0 ? k : Math.floor(Math.random() * stations[st].items.length), k >= 0 ? (p.t || 0) : 0);
    paint();
  }).catch(() => {});
  return ready;
}
async function play() { armed = true; await init(); if (on && stations.length && a.paused) a.play().catch(() => {}); paint(); }

// браузер разрешает звук только после касания: первое касание запускает музыку, если она включена
addEventListener("pointerdown", () => { if (!armed) play(); }, true);
document.addEventListener("visibilitychange", () => { if (document.hidden) { save(); a.pause(); } else if (armed) play(); });
addEventListener("pagehide", save);
setInterval(() => { if (!a.paused) save(); }, 4000);

function stationName() {
  let s = stations[st];
  if (!s) { try { s = {id: JSON.parse(localStorage.getItem(POS) || "{}").s}; } catch (e) {} }   // до первого касания — станция, что играла
  if (!s || !NAMES[s.id] && !s.name) return ru ? "Радиола" : "Radiola";
  const n = NAMES[s.id]; return n ? (ru ? n.ru : n.en) : s.name;
}
function paint() {
  hooks.forEach(f => { try { f(); } catch (e) {} });
  const label = "FM " + FREQ[st % FREQ.length].toFixed(1) + " · " + stationName();
  views.forEach(v => {
    v.root.classList.toggle("off", !on);
    v.screen.textContent = on ? label : (ru ? "Радиола выкл" : "Radiola off");
    v.screen.title = on && stations[st] && stations[st].items[i] ? stations[st].items[i].title : "";
  });
}
function tune(d) {
  if (!stations.length) return;
  st = (st + d + stations.length) % stations.length;
  setTrack(Math.floor(Math.random() * stations[st].items.length));
  if (!on) { on = true; try { localStorage.setItem(KEY, "1"); } catch (e) {} }
  a.play().catch(() => {}); save(); paint();
}
function toggle() {
  on = !on;
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (e) {}
  if (on) play(); else a.pause();
  paint();
}
function buzz() { try { window.Telegram.WebApp.HapticFeedback.selectionChanged(); } catch (e) {} }

const CSS = `.radiola{display:inline-flex;align-items:center;height:30px;border-radius:15px;overflow:hidden;
  background:linear-gradient(#2b1e10,#170f07);border:1px solid rgba(233,196,106,.45);box-shadow:inset 0 1px 0 rgba(255,220,150,.12),0 2px 8px rgba(0,0,0,.45);
  font:600 12px system-ui,sans-serif;color:#f4e9ce;user-select:none;-webkit-user-select:none;pointer-events:auto}
.radiola button{height:100%;min-width:28px;padding:0 6px;border:0;background:none;color:#e9c46a;font:700 13px system-ui,sans-serif;cursor:pointer}
.radiola button:active{background:rgba(233,196,106,.15)}
.radiola .pw{border-right:1px solid rgba(233,196,106,.25);font-size:14px}
.radiola .scr{min-width:118px;max-width:38vw;height:22px;margin:0 2px;padding:0 9px;border-radius:5px;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(ellipse at 50% 40%,#5a3a0c,#2a1904);color:#ffc35a;text-shadow:0 0 6px rgba(255,170,50,.85);
  font:700 11px/1 "Courier New",ui-monospace,monospace;letter-spacing:.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-transform:uppercase}
.radiola.off .scr{color:#7a6240;text-shadow:none;background:#1d1308}
.radiola.off .pw{color:#7a6240}
.radiola .fold{border-left:1px solid rgba(233,196,106,.25);font-size:12px;min-width:24px}
.radiola.mini .pw,.radiola.mini .prev,.radiola.mini .next,.radiola.mini .scr{display:none}
.radiola.mini .fold{border-left:0;padding:0 10px}
.radiola.mini.off .fold{color:#7a6240}
@media (max-height:360px){.radiola .scr{min-width:96px}}`;

export const radio = {
  get on() { return on; },
  toggle,
  get volume() { return a.volume; },
  setVolume(v) { a.volume = Math.max(0, Math.min(1, v)); try { localStorage.setItem(VOL, String(a.volume)); } catch (e) {} },
  onchange(fn) { hooks.add(fn); },
  state: () => ({paused: a.paused, t: Math.round(a.currentTime || 0), src: a.src, err: a.error && a.error.code}),   // для проверки роботом
  // поставить переключатель в контейнер (зал или шапка стола)
  mount(host) {
    if (!document.getElementById("radiola-css")) { const s = document.createElement("style"); s.id = "radiola-css"; s.textContent = CSS; document.head.appendChild(s); }
    const root = document.createElement("div"); root.className = "radiola";
    const b = (cls, txt, fn) => { const x = document.createElement("button"); x.className = cls; x.textContent = txt; x.onclick = e => { e.stopPropagation(); armed = true; init().then(fn); buzz(); }; return x; };
    const screen = document.createElement("div"); screen.className = "scr";
    // свернуть в значок ♫ и развернуть обратно; выбор запоминается
    const fold = document.createElement("button"); fold.className = "fold";
    const setFold = f => { root.classList.toggle("mini", f); fold.textContent = f ? "♫ ›" : "‹"; fold.title = f ? (ru ? "Показать Радиолу" : "Show Radiola") : (ru ? "Свернуть" : "Hide"); };
    let mini = false; try { mini = localStorage.getItem(KEY + "_mini") === "1"; } catch (e) {}
    fold.onclick = e => { e.stopPropagation(); mini = !mini; try { localStorage.setItem(KEY + "_mini", mini ? "1" : "0"); } catch (x) {} setFold(mini); buzz(); };
    setFold(mini);
    root.append(b("pw", "⏻", toggle), b("prev", "◀", () => tune(-1)), screen, b("next", "▶", () => tune(1)), fold);
    host.appendChild(root);
    views.add({root, screen}); paint();
    return root;
  },
};
