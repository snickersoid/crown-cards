// Лобби мультистолового турнира (09.12.2026): столы / игроки / призы / блайнды, наблюдение за столом, ребай, аддон, поздний вход.
// Только показывает то, что считает сервер (saturday.mjs + mtt.mjs). Параметры: ?tid=test (тестовый турнир) или ?tid=10|50|200.
(() => {
"use strict";
const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search), TID = q.get("tid") || "test";
const tg = window.Telegram && window.Telegram.WebApp;
let INIT = ""; try { if (tg) { tg.ready(); tg.expand(); INIT = tg.initData || ""; } } catch (e) {}
let GUEST = ""; try { GUEST = localStorage.getItem("cc_guest") || ""; } catch (e) {}
const n = (x) => Number(x || 0).toLocaleString("ru-RU");
const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); };
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const TAVERN = location.pathname.replace(/[^/]*$/, "");
const goTable = (code) => { location.href = TAVERN + "?online=poker&join=" + encodeURIComponent(code) + location.hash; };
const ERR = { closed: "Сейчас недоступно", late_closed: "Поздняя регистрация закрыта", already: "Вы уже в турнире", no_money: "Не хватает CROWN", need18: "Нужно подтвердить 18+",
  rebuy_closed: "Период ребаев закончился", rebuy_limit: "Лимит ребаев исчерпан", rebuy_stack: "Ребай — только если стек не больше стартового", rebuy_single: "Двойной ребай сейчас недоступен", addon_closed: "Аддон доступен только в перерыве",
  addon_taken: "Аддон уже взят", not_in: "Вы не за столом", no_mtt: "Это не мультистоловой турнир" };

let V = null, tab = "tables", skew = 0, lastMoved = -1, first = true, watchNo = 0, wTimer = 0, busy = false;
const ago = () => Date.now() - (V ? V._at : Date.now());
// живые таймеры: значения приходят с сервера в мс «осталось», на экране тикают по часам клиента
const TM = { level: () => V.level && V.level.next, late: () => V.late.left, brk: () => V.break.left, offer: () => V.rebuy && V.rebuy.offer && V.rebuy.offer.left };
const tm = (k, pre) => { const e = el("span", "tm"); e.dataset.tm = k; if (pre) e.dataset.pre = pre; e.textContent = (pre || "") + (TM[k]() != null ? mmss(TM[k]() - ago()) : "—"); return e; };
function tick() { document.querySelectorAll("[data-tm]").forEach((e) => { const v = V && TM[e.dataset.tm](); if (v != null) e.textContent = (e.dataset.pre || "") + mmss(v - ago()); }); }

async function api(path, body) {
  try {
    const r = await fetch("/api/sat/" + path, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", "X-Tg-Init": INIT, "X-Guest": GUEST }, body: body ? JSON.stringify(Object.assign({ tid: TID }, body)) : undefined });
    const j = await r.json(); if (j && j.now) skew = j.now - Date.now(); return j;
  } catch (e) { return { error: "net" }; }
}
function toast(s, ms) { const t = $("mtToast"); t.textContent = s; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), ms || 3000); }
const errText = (j) => ERR[j.error] || (j.error === "net" ? "Нет связи с сервером" : j.error);

async function refresh() {
  const j = await api("mtt?tid=" + encodeURIComponent(TID));
  if (!j || j.error) { $("mtSub").textContent = errText(j || { error: "net" }); return; }
  if (!j.mtt) { $("mtSub").textContent = "Турнир ещё не начался или уже закончился"; V = null; draw(); return; }
  V = j.mtt; V._at = Date.now(); draw();
  // «вас пересадили за стол N»: автопереход
  const mv = V.moved;
  if (mv) {
    if (lastMoved < 0) lastMoved = first ? mv.id : -1;
    if (mv.id > lastMoved) { lastMoved = mv.id; if (!first && !watchNo) { toast("Вас пересадили за стол " + mv.no + ". Переходим…", 1800); setTimeout(() => goTable(mv.code), 1500); } }
  } else if (lastMoved < 0) lastMoved = 0;
  first = false;
}
async function act(path, body, okMsg) {
  if (busy) return; busy = true;
  const j = await api("mtt/" + path, body); busy = false;
  if (j.error) toast(errText(j)); else { if (okMsg) toast(okMsg(j)); if (j.mtt) { V = j.mtt; V._at = Date.now(); draw(); } }
}

function draw() {
  const name = $("mtName"), sub = $("mtSub");
  if (!V) { $("mtStats").textContent = ""; $("mtActs").textContent = ""; $("mtBody").textContent = ""; $("mtBanner").hidden = true; return; }
  name.textContent = TID === "test" ? "🧪 MTT — тестовый турнир" : TID === "rt" ? "🧪 Закрытый тест · 50 CROWN (вернём)" : "Турнир " + TID + " CROWN";
  const lv = V.level;
  const st = V.status === "done" ? "Завершён" : V.break.active ? "Перерыв" : V.late.open ? "Идёт · поздняя регистрация" : V.h4h ? "Идёт · hand-for-hand" : V.final ? "Финальный стол" : "Идёт";
  sub.textContent = st + (V.free ? " · бесплатно, фонд условный" : "");
  // баннер: ребай-предложение, перерыв, поздняя регистрация, пересадка, место
  const b = $("mtBanner"); b.className = "mtBanner"; b.textContent = ""; b.hidden = false;
  const rb = V.rebuy;
  if (V.status === "done") { b.classList.add("good"); b.append(el("b", null, "Турнир завершён")); const w = V.out.find((o) => o.place === 1) || V.prizes.find((p) => p.place === 1); if (w) b.append(el("span", "grow", "Победитель: " + (w.name || ""))); }
  else if (rb && rb.offer) { b.classList.add("warn"); const g = el("div", "grow"); const d1 = el("div", null, "Осталось "); d1.append(tm("offer"), " · цена " + (V.free ? "условно " : "") + n(rb.cost)); g.append(el("b", null, "Вы вылетели — ребай?"), d1); b.append(g); rebuyButtons(b, rb); }
  else if (V.break.active) { b.classList.add("gold"); const g = el("div", "grow"); const b1 = el("b", null, "Перерыв: "); b1.append(tm("brk")); g.append(b1, el("div", null, V.addon && V.addon.taken ? "Аддон взят" : "Можно докупить аддон: +" + n(V.cfg.addon.chips) + " фишек")); b.append(g); }
  else if (V.myPlace) { b.classList.add("info"); b.append(el("b", null, "Вы выбыли: " + V.myPlace + " место")); }
  else if (V.late.open) { b.classList.add("info"); const g = el("div", "grow"); const b2 = el("b", null, "Поздняя регистрация: ещё "); b2.append(tm("late")); g.append(b2, el("div", null, "до конца " + V.late.endLevel + "-го уровня, потом вход закрыт")); b.append(g); }
  else b.hidden = true;
  // цифры
  const s = $("mtStats"); s.textContent = "";
  const stat = (v, l, hot) => { const d = el("div", "mtStat" + (hot ? " hot" : "")), b = el("b"); if (v && v.nodeType) b.append(v); else b.textContent = v; d.append(b, el("span", null, l)); s.append(d); };
  stat(lv ? lv.sb + "/" + lv.bb : "—", "блайнды, ур. " + (lv ? lv.n : "—"), true); stat(V.break.active ? "пауза" : lv && lv.next ? tm("level") : "—", "до следующего уровня"); stat(V.tables.length, "столов");
  stat(V.left + " / " + V.entries, "осталось / участников"); stat(n(V.avg), "средний стек"); stat(n(V.pool.fund) + (V.free ? " усл." : ""), "призовой фонд");
  // кнопки
  const a = $("mtActs"); a.textContent = "";
  if (V.myTable && V.status !== "done") { const x = el("button", "mtBtn pri", "▶ Играть — стол " + V.myTable.no); x.onclick = () => goTable(V.myTable.code); a.append(x); }
  if (V.canLate && V.status !== "done") { const x = el("button", "mtBtn pri", "Поздний вход" + (V.free ? "" : " · " + n(V.cfg.fee))); x.onclick = () => { if (!V.free && !confirm("Мне есть 18 лет. Взнос " + n(V.cfg.fee) + " CROWN можно проиграть. Войти в турнир?")) return; act("late", { adult: true }, () => "Вы в турнире, стол откроется ниже"); }; a.append(x); }
  if (!V.myTable && V.myPlace == null && !V.canLate && V.status !== "done" && !(rb && rb.offer)) a.append(el("span", "mtNote", V.late.open ? "" : "Регистрация закрыта"));
  if (rb && !rb.offer && V.status !== "done") rebuyButtons(a, rb);
  if (V.addon && V.addon.open) { const x = el("button", "mtBtn ok", "Аддон +" + n(V.addon.chips) + " · " + n(V.addon.cost)); x.onclick = () => act("addon", {}, () => "Аддон оформлен, фишки добавятся между раздачами"); a.append(x); }
  else if (V.addon && V.addon.queued) a.append(el("span", "mtNote", "Аддон оформлен — фишки добавятся между раздачами"));
  if (rb && rb.queued) a.append(el("span", "mtNote", "Ребай оформлен — фишки добавятся между раздачами"));
  drawTab();
}
function rebuyButtons(parent, rb) {
  if (!rb.open) { if (rb.limit && rb.left === 0 && rb.used) parent.append(el("span", "mtNote", "Ребаи: использовано " + rb.used + (rb.limit >= 999 ? "" : " из " + rb.limit))); return; }
  const mk = (cnt) => { const x = el("button", "mtBtn ok", (cnt === 2 ? "Двойной ребай ×2 · " : "Ребай · ") + n(rb.cost * cnt) + " (" + n(rb.chips * cnt) + " фишек)"); x.onclick = () => act("rebuy", { count: cnt }, (j) => (j.queued ? "Ребай оформлен — фишки добавятся между раздачами" : "Ребай: вы за столом")); parent.append(x); };
  mk(1); if (rb.maxCount >= 2) mk(2);
  parent.append(el("span", "mtNote", "ребаев " + rb.used + (rb.limit >= 999 ? "" : "/" + rb.limit)));
}

function drawTab() {
  const body = $("mtBody"); body.textContent = "";
  document.querySelectorAll("#mtTabs button").forEach((b) => b.classList.toggle("on", b.dataset.t === tab));
  if (tab === "tables") {
    if (!V.tables.length) body.append(el("p", "mtNote", V.status === "done" ? "Турнир завершён." : "Столов пока нет."));
    V.tables.forEach((t) => {
      const c = el("div", "mtTbl" + (t.mine ? " mine" : "")), h = el("div", "mtTblHead");
      h.append(el("b", null, "Стол " + t.no), el("span", "tag", t.count + " игр."), el("span", "tag", "ср. " + n(t.avg)), el("span", "tag" + (t.inHand ? " live" : ""), t.inHand ? "идёт раздача №" + t.hand : "раздача №" + t.hand), el("span", "sp"));
      const w = el("button", "mtBtn", "👁 Смотреть"); w.onclick = () => openWatch(t.no); h.append(w); c.append(h);
      const g = el("div", "mtSeats");
      t.players.slice().sort((x, y) => y.stack - x.stack).forEach((p) => { const r = el("div", "mtSeat" + (p.me ? " me" : "") + (p.stack <= 0 ? " zero" : "")); const l = el("span", null, p.name); if (p.rebuys) l.append(el("i", null, "ребаи " + p.rebuys)); if (p.offer) l.append(el("i", null, "решает ребай")); r.append(l, el("em", null, n(p.stack))); g.append(r); });
      c.append(g); body.append(c);
    });
  } else if (tab === "players") {
    const sec = el("div", "mtSec"); sec.append(el("h3", null, "В игре (" + V.players.filter((p) => p.stack > 0).length + ")"));
    V.players.forEach((p, i) => { const r = el("div", "mtRow" + (p.me ? " me" : "")); r.append(el("span", "l", (i + 1) + ". " + p.name), el("span", "r", "стол " + p.table + " · ")); r.lastChild.append(el("b", null, n(p.stack))); sec.append(r); });
    body.append(sec);
    if (V.out.length) { const o = el("div", "mtSec"); o.append(el("h3", null, "Выбыли (" + V.out.length + ")")); V.out.forEach((p) => { const r = el("div", "mtRow" + (p.me ? " me" : "")); r.append(el("span", "l", p.place + ". " + p.name), el("span", "r", p.rebuys ? "ребаев " + p.rebuys : "")); o.append(r); }); body.append(o); }
  } else if (tab === "prizes") {
    const sec = el("div", "mtSec"); sec.append(el("h3", null, "Призовой фонд: " + n(V.pool.fund) + (V.free ? " (условно)" : " CROWN")));
    sec.append(el("div", "mtNote", "Взносы " + V.pool.entries + " + ребаи " + V.pool.rebuys + " + аддоны " + V.pool.addons + (V.pool.rake ? " − комиссия " + n(V.pool.rake) : "") + (V.pool.gtd ? ". Гарантия " + n(V.pool.gtd) + (V.pool.overlay > 0 ? ": не хватает " + n(V.pool.overlay) + " — добавляет организатор" : ": сбор больше гарантии, весь сбор идёт в призы") : "") + ". Оплачивается " + V.paidPlaces + " мест."));
    V.prizes.forEach((p) => { const r = el("div", "mtRow" + (p.me ? " me" : "")); r.append(el("span", "l", (["🥇", "🥈", "🥉"][p.place - 1] || p.place + ".") + " " + (p.name || (p.place + " место"))), el("span", "r", p.pct != null ? p.pct + "% · " : "")); r.lastChild.append(el("b", null, n(p.amt))); sec.append(r); });
    body.append(sec);
    const c = V.cfg; const ru = el("div", "mtSec"); ru.append(el("h3", null, "Правила"));
    [ "Стартовый стек " + n(c.start) + ", за столом до " + c.seats + " игроков, столы балансируются после раздачи.",
      "Поздняя регистрация: " + (c.lateMs ? mmss(c.lateMs) + " от старта" : "до конца " + V.late.endLevel + "-го уровня") + ".",
      c.rebuy.enabled ? "Ребай (" + (c.rebuy.mode === "double" ? "одиночный и двойной" : "одиночный") + "): пока идёт поздняя регистрация, если стек не больше стартового или вы вылетели" + (c.rebuy.mode === 'double' ? "; двойной — только вместо вылета" : "") + ". Лимит: " + (c.rebuy.limit >= 999 ? "без ограничения" : c.rebuy.limit) + "." : "Ребаев нет.",
      c.addon.enabled ? "Аддон один раз в перерыве после закрытия регистрации: +" + n(c.addon.chips) + " фишек." : "Аддона нет.",
      "На пузыре столы играют по очереди раздач (hand-for-hand). Одновременно вылетевшие: выше место у того, кто начал раздачу с большим стеком." ].forEach((t) => ru.append(el("div", "mtNote", "• " + t)));
    body.append(ru);
  } else {
    const sec = el("div", "mtSec"); sec.append(el("h3", null, "Структура блайндов (уровень " + (V.cfg.levelSec >= 60 ? Math.round(V.cfg.levelSec / 60) + " мин" : V.cfg.levelSec + " с") + ")"));
    V.levels.forEach((l) => { const cur = V.level && V.level.n === l.n, late = l.n <= V.late.endLevel; const r = el("div", "mtRow mtLv" + (cur ? " cur" : "") + (late ? " late" : "")); r.append(el("span", "l", "Ур. " + l.n + (cur ? " ◀ сейчас" : "")), el("span", "r", l.sb + " / " + l.bb + (late ? " · поздний вход" : ""))); sec.append(r); });
    body.append(sec);
  }
}

// ── наблюдатель: стол без чужих закрытых карт ──
const SUIT = { h: "♥", d: "♦", s: "♠", c: "♣" };
function card(id, sm) { if (!id) return el("div", "mtCard back" + (sm ? " sm" : ""), "·"); const [r, s] = String(id).split("_"); const d = el("div", "mtCard" + (s === "h" || s === "d" ? " r" : "") + (sm ? " sm" : "")); d.append(el("span", null, r), el("span", null, SUIT[s] || "")); return d; }
async function openWatch(no) { watchNo = no; $("mtWatch").hidden = false; await pollWatch(); clearInterval(wTimer); wTimer = setInterval(pollWatch, 1500); }
function closeWatch() { watchNo = 0; clearInterval(wTimer); $("mtWatch").hidden = true; }
async function pollWatch() {
  if (!watchNo) return;
  const j = await api("mtt/watch?tid=" + encodeURIComponent(TID) + "&no=" + watchNo);
  if (!watchNo) return;
  if (!j || j.error) { $("mtWInfo").textContent = j && j.error === "no_table" ? "Этот стол сломан — игроки пересажены" : errText(j || { error: "net" }); return; }
  const t = j.table; $("mtWName").textContent = "Стол " + t.no; $("mtWInfo").textContent = "блайнды " + t.sb + "/" + t.bb + " · раздача №" + t.hand + (t.street ? " · " + t.street : "");
  const f = $("mtFelt"); f.textContent = "";
  const mid = el("div", "mtMid"), bd = el("div", "mtBoard"); t.board.forEach((c) => bd.append(card(c))); mid.append(bd); if (t.pot) mid.append(el("div", "mtPot", "банк " + n(t.pot))); f.append(mid);
  const N = t.seats.length;
  t.seats.forEach((p, i) => {
    if (!p) return; const ang = Math.PI / 2 + (2 * Math.PI * i) / N, x = 50 + 44 * Math.cos(ang), y = 50 + 40 * Math.sin(ang);
    const d = el("div", "mtP" + (p.folded ? " fold" : "") + (t.toAct === i ? " act" : "")); d.style.left = x + "%"; d.style.top = y + "%";
    const nm = el("b", null, p.name); if (p.dealer) nm.append(el("span", "btn", "D")); d.append(nm, el("em", null, n(p.stack)));
    if (p.bet) d.append(el("div", "bet", "ставка " + n(p.bet))); if (p.allin) d.append(el("div", "bet", "all-in"));
    if (p.inHand || p.cards) { const cs = el("div", "cards"); if (p.cards) p.cards.forEach((c) => cs.append(card(c, true))); else { cs.append(card(null, true)); cs.append(card(null, true)); } d.append(cs); }
    f.append(d);
  });
  const lg = $("mtWLog"); lg.textContent = (t.result && t.result.winners && t.result.winners.length ? "Выиграл: " + t.result.winners.map((w) => (t.seats[w.seat] ? t.seats[w.seat].name : "?") + " " + n(w.amt)).join(", ") + ". " : "") + (t.log || []).join(" · ");
}

$("mtWClose").onclick = closeWatch;
$("mtBack").onclick = () => { if (watchNo) closeWatch(); else if (history.length > 1) history.back(); else location.href = TAVERN; };
document.querySelectorAll("#mtTabs button").forEach((b) => (b.onclick = () => { tab = b.dataset.t; drawTab(); }));


setInterval(tick, 500);
refresh(); setInterval(refresh, 2500);
})();
