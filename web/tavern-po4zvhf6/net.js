// Партия с человеком в таверне: стол по ссылке (коду) и зал, где видно, кто сейчас онлайн.
// Правила считает сервер, сюда приходят только позиции и чужие ходы.
const $ = id => document.getElementById(id);
const n = x => Number(x || 0).toLocaleString("ru-RU");
const TITLES = {chess: "Шахматы", checkers: "Шашки", durak: "Дурак", poker: "Покер", domino: "Домино"};
const tg = window.Telegram && window.Telegram.WebApp;

let INIT = "";
try { INIT = (tg && tg.initData) || ""; } catch (e) {}
let GUEST = "";                                  // тот же гостевой ключ, что у Турнира Короны
try {
  GUEST = localStorage.getItem("cc_guest") || "";
  if (!GUEST) { GUEST = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem("cc_guest", GUEST); }
} catch (e) { GUEST = Math.random().toString(36).slice(2) + Date.now().toString(36); }

// своя аватарка (выбирается в зале) — сервер показывает её соперникам
const avatar = () => { try { return localStorage.getItem("cc_avatar") || ""; } catch (e) { return ""; } };
async function api(path, body, quiet) {
  try {
    const r = await fetch("/api/tavern/" + path, {
      method: body ? "POST" : "GET",
      headers: {"Content-Type": "application/json", "X-Tg-Init": INIT, "X-Guest": GUEST, "X-Avatar": avatar()},
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await r.json();
    if (j.error && !quiet) toast(j.error);
    return j;
  } catch (e) { if (!quiet) toast("Нет связи с сервером"); return null; }
}

let game = "chess";                              // игра, выбранная в панели
let inHall = false, beating = false, beatTimer = 0;
let room = null, seenRev = 0, pollTimer = 0, fails = 0;
let players = [], invites = [], waitCode = "", toastTimer = 0, stake = 1, myGold = -1;   // stake: ставка Голд с человеком (0 — без ставки), для покера — малый блайнд
const on = {};                                   // стол и зал подключаются из index.js

function toast(text) {
  const t = $("toast");
  t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.hidden = true, 4500);
}
// счёт Голд с сервера; на первом входе сервер дарит 100 — поздравляем
function setGold(g) {
  myGold = g.g;
  $("goldBadge").textContent = n(myGold) + " Голд"; $("goldBadge").hidden = false;
  $("goldHave").textContent = n(myGold);
  if (g.first) $("gift").hidden = false;
}
// значок держателя NFT-карт колоды Hydra Deck (09.12): 👑/⚔️ — легендарные лидеры 1/1, иначе 🃏 и сколько карт
function nftMark(b) {
  if (!b || !b.n) return null;
  const m = document.createElement("b"); m.className = "nftmark" + (b.lg ? " lg" : "");
  m.textContent = b.lg === "king" ? "👑 Король" : b.lg === "surmag" ? "⚔️ Сурмаг" : "🃏" + (b.n > 1 ? "×" + b.n : "");
  m.title = "Держатель NFT-карт Crown Cards: " + b.n;
  return m;
}
export const nftText = b => !b || !b.n ? "" : b.lg === "king" ? " 👑" : b.lg === "surmag" ? " ⚔️" : " 🃏" + (b.n > 1 ? "×" + b.n : "");
const stakeText = s => s > 0 ? " · ставка " + s + " Голд" : " · без ставки";
// что происходит со ставкой в Голд за столом: ждём партию, играем или итог уже известен
function stakeLine(v) {
  if (!v.over) return " · ставка " + v.stake + " Голд";
  if (v.over.winner === "draw") return " · ничья, ставка остаётся у каждого";
  return v.over.winner === v.seat ? " · ты выиграл " + v.paid + " Голд" : " · соперник выиграл " + v.paid + " Голд";
}
function ask(text, yes) {
  $("askText").textContent = text; $("ask").hidden = false;
  $("askYes").onclick = () => { $("ask").hidden = true; yes(); };
  $("askNo").onclick = () => { $("ask").hidden = true; };
}
function panel(open) {
  if ($("pvp").hidden === !open) return;
  $("pvp").hidden = !open;
  if (open) { render(); beat(); }
}
function button(label, fn, cls) {
  const b = document.createElement("button");
  b.textContent = label; if (cls) b.className = cls; b.onclick = fn;
  return b;
}

function render() {
  document.querySelectorAll("#pvp .games button").forEach(b => b.classList.toggle("on", b.dataset.g === game));
  $("noStake").hidden = game === "poker";
  $("stakes").hidden = game === "domino";                                  // домино на людях — без ставки                                  // в покере блайнды обязательны
  $("stakeUnit").textContent = window.__money === "crown" ? "CROWN" : game === "poker" ? "Голд · малый блайнд" : "Голд";
  const note = document.querySelector("#pvp > .note");
  if (window.__money === "crown" && note && !$("crownNote")) {      // своя подпись для стола на CROWN (подпись про Голд прячем, не трогая её)
    const c = document.createElement("p"); c.className = "note"; c.id = "crownNote";
    c.textContent = "Стол на настоящие CROWN, только 18+. За стол берётся от 10 до 100 больших блайндов твоих выводимых CROWN (подарочные не считаются). Комиссия 5% с выигрыша. Встал — остаток сразу вернётся на баланс.";
    note.after(c); note.hidden = true;
  }
  document.querySelectorAll("#stakes button[data-s]").forEach(b => b.classList.toggle("on", +b.dataset.s === stake));
  $("goldHave").textContent = myGold < 0 ? "…" : n(myGold);
  const waiting = Boolean(waitCode);
  $("waitBox").hidden = !waiting;
  $("waitBtn").hidden = $("linkBtn").hidden = waiting;
  $("waitCode").textContent = waitCode;
  const list = $("hallList");
  list.replaceChildren();
  for (const inv of invites) {
    const d = document.createElement("div"); d.className = "who";
    const s = document.createElement("span"); s.textContent = inv.name; d.append(s);
    const i = document.createElement("i"); i.textContent = "зовёт вас · " + TITLES[inv.game] + stakeText(inv.stake); d.append(i);
    d.append(button("Принять", () => answer(inv.id, true), "primary"), button("Нет", () => answer(inv.id, false)));
    list.append(d);
  }
  for (const p of players) {
    const d = document.createElement("div"); d.className = "who";
    const s = document.createElement("span"); s.textContent = p.name; d.append(s);
    const nm = nftMark(p.nft); if (nm) { s.append(" ", nm); d.classList.add("nft"); }
    const i = document.createElement("i");
    i.textContent = p.waiting ? (p.waiting === "link" ? "ждёт соперника по ссылке"
      : p.waiting === "poker" ? "ждёт за покерным столом" + (p.money === "gold" ? " · блайнды " + p.stake + "/" + p.stake * 2 + " Голд" : "")
      : "ждёт соперника · " + TITLES[p.waiting] + stakeText(p.stake))
      : p.playing ? "играет · " + TITLES[p.playing] : "в зале";
    d.append(i);
    if (p.waiting && p.code) d.append(button("Сесть", () => join(p.code), "primary"));
    else if (!p.waiting && !p.playing) d.append(button("Позвать", () => challenge(p.sid)));
    list.append(d);
  }
  if (!list.children.length) {
    const p = document.createElement("p"); p.className = "empty";
    p.textContent = "Пока никого. Отправьте другу ссылку на стол — он сядет по ней.";
    list.append(p);
  }
}

// ── зал: отмечаемся, что мы здесь, и смотрим, кто рядом ──────────────────────
function hall(on) {
  inHall = Boolean(on) && !room;
  clearInterval(beatTimer);
  beatTimer = 0;
  if (inHall) { beat(); beatTimer = setInterval(beat, 4000); }
}
async function beat() {
  if (!inHall || beating) return;
  beating = true;
  const j = await api("online", null, true);
  beating = false;
  if (!j || j.error || !inHall) return;
  players = j.players || []; invites = j.invites || [];
  if (j.gold) setGold(j.gold);
  const r = j.room;
  if (r && r.ready && r.code !== room?.code) return join(r.code);       // соперник пришёл или стол ждал после перезагрузки
  waitCode = r ? r.code : "";
  if (invites.length) panel(true);                                      // зовут за стол — показываем сразу
  render();
}

// ── действия в зале ─────────────────────────────────────────────────────────
async function create(open) {
  const crownT = window.__money === "crown" && game === "poker";
  if (crownT && !localStorage.getItem("cc_crown18")) {
    const q = "Стол на CROWN: играешь на свои настоящие монеты, их можно проиграть. Только 18+. Комиссия 5% с выигрыша. Сесть за стол?";
    if (!confirm(q)) return;
    localStorage.setItem("cc_crown18", "1");
  }
  const j = await api("create", crownT ? {game, open, stake, sb: stake, money: "crown"} : {game, open, stake, sb: stake});        // покеру ставка уходит как малый блайнд
  if (j && j.gold) setGold(j.gold);
  if (!j || !j.code) return;
  if (game === "poker" || game === "domino") return join(j.code);       // домино: стол на четверых открывается сразу, там видно, кто сел                               // покерный стол открывается сразу: там видно, кто сел
  waitCode = j.code; render(); beat();
}
// покер с ботами: сервер сразу создаёт стол на шестерых и сдаёт; sb — блайнды бесплатных фишек
async function bots(count, sb) {
  const j = await api("create", {game: "poker", open: false, bots: count, ...(sb ? {sb} : {})}, true);
  if (!j || !j.code) {
    // уже сидит за покерным столом (закрыл игру посреди раздачи) — возвращаем за тот же стол, а не выкидываем в зал
    const o = await api("online", null, true);
    if (o && o.room && o.room.code) return join(o.room.code);
    if (j && j.error) toast(j.error);
    return false;
  }
  return join(j.code);
}
async function cancel() {
  const code = waitCode;
  waitCode = ""; render();
  if (code) await api("room/" + code + "/leave", {}, true);
  beat();
}
async function challenge(to) {
  const j = await api("challenge", {game, to, stake});
  if (j && j.ok) toast("Позвали. Ждём ответа…");
}
async function answer(id, ok) {
  const j = await api("answer", {id, ok});
  if (j && j.ok && j.code) return join(j.code);
  invites = []; render(); beat();
}
function share() {
  const code = waitCode || (room && room.code) || "";
  const link = "https://t.me/CrownCards_game?startapp=tv" + code;
  const text = "Сыграй со мной в «" + TITLES[game === "poker" || (room && room.game === "poker") ? "poker" : game] + "» в Таверне";
  if (tg && tg.openTelegramLink) {
    tg.openTelegramLink("https://t.me/share/url?url=" + encodeURIComponent(link) + "&text=" + encodeURIComponent(text));
    return;
  }
  const web = location.origin + "/play/tavern-po4zvhf6/?room=" + code;   // без Телеграма — ссылкой на страницу
  if (navigator.clipboard) navigator.clipboard.writeText(web).then(() => toast("Ссылка скопирована"), () => toast(web));
  else toast(web);
}

// ── стол ────────────────────────────────────────────────────────────────────
async function join(code) {
  const v = await api("join", {code: String(code || "").trim().toUpperCase()});
  if (v && !v.error && v.code) {
    try { history.replaceState(null, "", location.pathname); } catch (e) {}
    enter(v);
    return true;
  }
  waitCode = ""; hall(true);                                             // не пустили — остаёмся в зале
}
function enter(v) {
  room = v; seenRev = v.rev; fails = 0; waitCode = ""; invites = [];
  panel(false); hall(false); bar(v);
  if (on.enter) on.enter(v);
  schedule(2000);
}
function schedule(ms) { clearTimeout(pollTimer); pollTimer = setTimeout(poll, ms); }
async function poll() {
  if (!room) return;
  const v = await api("room/" + room.code, null, true);
  if (!room) return;                                                     // успели выйти
  if (!v || v.error) {
    if (v) { toast(v.error); return leave(); }                            // стол закрылся
    if (++fails === 4) toast("Нет связи с сервером, пробую ещё");
    return schedule(3000);
  }
  fails = 0;
  apply(v);
  schedule(room.hand && room.hand.runout ? 400 : room.game === "poker" || room.game === "domino" ? 1000 : room.over ? 5000 : 2000);      // за покерным столом боты ходят часто
}
function apply(v) {
  if (v.code !== room.code) return;
  if (v.rev <= seenRev && v.n === room.n) return bar(v);                 // ничего не изменилось, только следим, на месте ли соперник
  const again = v.n !== room.n;                                          // новая партия за тем же столом
  const ended = Boolean(v.over) && !room.over && !again;                 // партия только что кончилась
  seenRev = v.rev;
  bar(v);
  if (ended && v.stake > 0) toast(stakeLine(v).slice(3));                // итог ставки в Голд
  if (again) return on.enter && on.enter(v);
  const g = on.table && on.table(v.game);
  if (g) g.pvp.view(v);
}
function bar(v) {
  room = v;
  if (v.gold) setGold(v.gold);
  const tail = v.stake > 0 ? stakeLine(v) : "";
  if (v.game === "domino") { $("rival").textContent = "Стол " + v.code + (v.started ? "" : " · ждём игроков"); if (on.bar) on.bar(v); return; }
  $("rival").textContent = v.foe ? "Соперник: " + v.foe.name + nftText(v.foe.nft) + (v.over || !v.foe.away ? "" : " (отошёл)") + tail
    : "Ждём соперника…" + (v.stake > 0 ? " · ставка " + v.stake + " Голд" : "");
  if (on.bar) on.bar(v);
}
async function leave() {
  const code = room ? room.code : "";
  const was = Boolean(room);
  room = null; clearTimeout(pollTimer);
  if (code) await api("room/" + code + "/leave", {}, true);
  if (was && on.leave) on.leave(); else hall(true);
}
async function rematch() {
  if (!room) return;
  const v = await api("room/" + room.code + "/rematch", {});
  if (v && !v.error) apply(v);
}
// то, что столы получают вместо сети: отправить ход, попросить ещё партию
const link = {
  color: "w", away: false, want: false,
  rematch,
  async send(move) {
    if (!room) return;
    const v = await api("room/" + room.code + "/move", move);
    if (!v) return;
    if (v.error) { toast(v.error); return poll(); }                      // рассинхрон: берём позицию с сервера
    apply(v);
  },
  async post(path, body) {                                               // начать раздачи, добавить бота
    if (!room) return;
    const v = await api("room/" + room.code + "/" + path, body);
    if (v && v.code && !v.error) apply(v);
  },
  share,
};
// вернуться в зал, даже если за столом не сидели
function home() { if (on.leave) on.leave(); else hall(true); }

function start() {
  $("online").onclick = () => panel(true);
  $("pvpClose").onclick = () => panel(false);
  $("giftOk").onclick = () => $("gift").hidden = true;
  document.querySelectorAll("#pvp .games button").forEach(b => b.onclick = () => { game = b.dataset.g; if (game === "poker" && !stake) stake = 1; render(); });
  document.querySelectorAll("#stakes button[data-s]").forEach(b => b.onclick = () => { stake = +b.dataset.s; render(); });
  $("waitBtn").onclick = () => create(true);
  $("linkBtn").onclick = () => create(false);
  $("shareBtn").onclick = share;
  $("cancelBtn").onclick = cancel;
  $("codeGo").onclick = () => { if ($("codeIn").value.trim()) join($("codeIn").value); $("codeIn").value = ""; };
  $("codeIn").onkeydown = e => { if (e.key === "Enter") $("codeGo").onclick(); };
  const code = new URLSearchParams(location.search).get("room") || "";    // пришли по ссылке на стол
  if (/^[A-Z0-9]{5}$/i.test(code.trim())) join(code); else hall(true);
}

export const net = {start, hall, leave, rematch, ask, link, on, bots, home,
  debug: {api, join, create, challenge, answer, room: () => room, players: () => players, code: () => waitCode, stake: () => stake, gold: () => myGold}};
