// Покер: стол на 6 мест (ты снизу, остальные по кругу), карты, банк и кнопки хода.
// Правила и чужие карты знает сервер — здесь только рисунок и отправка решений.
import {net, nftText} from "./net.js?v=c5";
import {toss, settle, buzz} from "./fx.js?v=2";
import {forName, mine as myAvatar, src as avatarSrc, AVATARS} from "../avatar.js";   // аватарки на плашках
import {evaluate, HANDS} from "./poker-rules.js";   // своя комбинация: подсветка карт (Дрон 08.12)
import {psnd} from "./psnd.js?v=1";   // звуки как у нового стола (Олег 09.12)

const $ = id => document.getElementById(id);
const src = id => `img/cards/${id}.webp`;
// места остальных в процентах экрана: по кругу от тебя, начиная слева; для каждого числа игроков
// места по краю сукна (стол с превью, вид сверху): слева, сверху по дуге, справа
const SPOTS = {2: [[50, 24]], 3: [[27, 30], [73, 30]], 4: [[10, 51], [50, 24], [90, 51]],
  5: [[10, 51], [28, 30], [72, 30], [90, 51]], 6: [[9, 51], [24, 31], [50, 24], [76, 31], [91, 51]]};
// телефон вертикально: места по краям высокого стола, середина свободна под общие карты (Дрон 08.12)
const SPOTS_TALL = {2: [[50, 22]], 3: [[18, 34], [82, 34]], 4: [[14, 34], [50, 22], [86, 34]],
  5: [[14, 60], [14, 34], [86, 34], [86, 60]], 6: [[14, 60], [14, 34], [50, 22], [86, 34], [86, 60]]};
const tall = () => innerHeight > innerWidth;
const n = x => Number(x || 0).toLocaleString("ru-RU");

let holdUntil = 0, pending = null, holdTimer = 0;
let live = null, link = null, on = false, seen = new Set(), pick = 0, actKey = "", left = 0, leftAt = 0;

const el = (tag, cls, text) => { const d = document.createElement(tag); if (cls) d.className = cls; if (text != null) d.textContent = text; return d; };
// карта: анимация только когда появилась впервые
function card(id, cls) {
  const i = document.createElement("img"); i.src = src(id); i.alt = id; i.className = cls || "";
  const k = id + cls;
  if (seen.has(k)) settle(i, k);
  else if (cls === "mini") i.style.animation = "deal .22s ease both";
  else toss(i, k, "deck", {level: true});
  seen.add(k);
  return i;
}

function status() {
  const v = live, h = v && v.hand, me = v ? v.seat : -1, mine = me >= 0 && v.seats[me];
  let t = "";
  if (v && v.waiting) t = "Ждём игроков · за столом " + v.seats.filter(Boolean).length + " из 6";
  else if (h && h.result) {
    const w = h.result.winners, shown = h.result.shown;
    const nm = k => (v.seats[k] || {}).name || "игрок";
    t = w.map(x => nm(x.seat) + " забирает " + n(x.amt)).join(", ") + (shown.length ? " · " + shown.map(x => nm(x.seat) + ": " + x.name).join(", ") : "");
  } else if (mine && mine.folded) t = "Ты сбросил · игру доигрывают остальные";
  else if (mine && mine.skip) t = "Сядешь за стол со следующей раздачи";
  else if (h && h.toAct === me) t = "Твой ход" + timer();
  else if (h && h.toAct >= 0 && v.seats[h.toAct]) t = "Ходит " + v.seats[h.toAct].name + timer();
  else if (v) t = "Раздаём карты…";
  $("status").textContent = t;
  const pt = $("pturn"); if (pt) pt.textContent = t;   // на сукне над твоими картами
}
function timer() {
  const s = Math.max(0, Math.ceil((left - (Date.now() - leftAt)) / 1000));
  return s ? " · " + s + " с" : "";
}

// лучшая комбинация из твоих карт и общих: {name, ids} — какие карты её составляют; от пары и выше
const RK = {J: 11, Q: 12, K: 13, A: 14};
const parse = id => { const [r, s] = id.split("_"); return {id, rank: RK[r] || +r, suit: s}; };
function combo(v, h) {
  const mine = v.seats[v.seat];
  if (!mine || !mine.cards || mine.folded) return null;
  const cs = mine.cards.concat(h ? h.board : []).map(parse);
  if (cs.length < 5) return cs.length === 2 && cs[0].rank === cs[1].rank ? {name: HANDS[1], ids: new Set(mine.cards)} : null;
  const ev = evaluate(cs);
  if (ev.cat < 1) return null;
  let part = ev.hand;
  if ([1, 2, 3, 7].includes(ev.cat)) { const k = {}; part.forEach(c => k[c.rank] = (k[c.rank] || 0) + 1); part = part.filter(c => k[c.rank] > 1); }
  return {name: HANDS[ev.cat], ids: new Set(part.map(c => c.id))};
}

function seats(v, h, cb) {
  const box = $("pseats"); box.replaceChildren();
  const at = v.seat, sat = v.seats.map((s, i) => s ? i : -1).filter(i => i >= 0);
  const ai = sat.indexOf(at), order = sat.slice(ai + 1).concat(sat.slice(0, ai));          // остальные по кругу, начиная с соседа
  const S = tall() ? SPOTS_TALL : SPOTS, spots = S[sat.length] || S[6];
  const won = new Set(h && h.result ? h.result.winners.map(w => w.seat) : []);
  // за одним столом лица не повторяются: если аватарка по имени занята — берём следующую свободную
  const used = new Set([myAvatar()]), faces = {};
  // живые игроки — со своей выбранной аватаркой (присылает сервер), ботам подбираем свободную
  order.forEach(i => { const a = v.seats[i].av; if (a && AVATARS.includes(a)) { faces[i] = a; used.add(a); } });
  order.forEach(i => { if (faces[i]) return; let a = forName(v.seats[i].name), k = AVATARS.indexOf(a); while (used.has(a) && used.size < AVATARS.length) a = AVATARS[++k % AVATARS.length]; used.add(a); faces[i] = a; });
  order.forEach((i, k) => {
    const s = v.seats[i], [x, y0] = spots[k] || spots[spots.length - 1];
    const y = y0;            // на низком экране боковые места выше, чтобы не мешать кнопкам
    const side = x < 20 ? " sl" : x > 80 ? " sr" : "";
    const d = el("div", "seat" + side + (h && h.toAct === i ? " turn" : "") + (won.has(i) ? " won" : "") + (s.folded ? " folded" : "") + (s.cards ? " shown" : "")
      + (s.nft ? " nft" + (s.nft.lg ? " lg" : "") : ""));   // держатель NFT-карт колоды — золотая рамка (09.12)
    const av = el("img", "pav"); av.src = avatarSrc(faces[i]); av.alt = ""; d.append(av);
    d.style.left = x + "%"; d.style.top = y + "%"; d.dataset.seat = i;
    const c = el("div", "pcards");
    if (s.cards) s.cards.forEach(id => c.append(card(id, "mini")));
    else if (h && !s.skip && !s.folded) c.append(card("back", "mini"), card("back", "mini"));
    d.append(c);
    const t = el("div", "ptxt"); t.append(el("b", "", s.name + nftText(s.nft)), el("span", "", v.waiting ? (s.bot ? "бот" : "сел за стол") : n(s.stack)));
    const shown = h && h.result && h.result.shown.find(z => z.seat === i);
    const note = shown ? shown.name : s.folded ? "сбросил" : s.allin ? "ва-банк" : s.away ? "отошёл" : s.skip ? "ждёт раздачи" : "";
    if (note) t.append(el("i", "", note));
    d.append(t);
    if (s.dealer) d.append(el("em", "chip d", "D"));
    if (s.bet) d.append(el("u", "chip bet", n(s.bet)));
    box.append(d);
  });
  const mine = v.seats[at];
  const me = $("pme"); me.replaceChildren();
  me.classList.toggle("nft", Boolean(mine && mine.nft)); me.classList.toggle("lg", Boolean(mine && mine.nft && mine.nft.lg));
  if (mine) {
    // аватарка и кружок «D» в одной обёртке: кружок всегда точно на аватарке, даже когда плашка в две строки
    const w = el("span", "pavw"), av = el("img", "pav"); av.src = avatarSrc(myAvatar()); av.alt = ""; w.append(av); me.append(w);
    if (mine.dealer) w.append(el("em", "chip d", "D"));
    me.append(el("b", "", v.waiting ? "Ты за столом" : n(mine.stack)));   // только число: и так понятно, что это твои фишки
    if (mine.folded) me.append(el("i", "", "сбросил"));
    else if (mine.allin) me.append(el("i", "", "ва-банк"));
    if (cb) me.append(el("i", "combo", cb.name));
    if (mine.bet) me.append(el("u", "chip bet", n(mine.bet)));
  }
}

// кнопки хода (12.12): всегда четыре на одних местах — «Сброс» | «Чек/Ответить» | «×2» | «Ва-банк»; не твой ход — гаснут, не исчезают
function actions(v, h) {
  const acts = $("pacts"), mine = v.seats[v.seat];
  if (!mine) { actKey = ""; pick = 0; acts.replaceChildren(); return; }
  const myTurn = Boolean(h) && !h.result && h.toAct === v.seat && !mine.folded && !mine.allin && !mine.skip;
  const need = myTurn ? h.need : 0, min = myTurn ? h.min : 0, max = myTurn ? h.max : 0;
  const key = myTurn ? [h.street, need, min, max].join("|") : "off";
  if (key === actKey && acts.children.length === 4) return;
  actKey = key; acts.replaceChildren();
  const two = Math.min(max, Math.max(min, need || min));          // доплата сверх ответа: итог вдвое больше
  const send = a => { pick = 0; acts.querySelectorAll("button").forEach(b => b.disabled = true); link.send(a); };
  const add = (label, on, fn, cls) => { const b = el("button", cls, label); b.disabled = true; if (on) { b.onclick = fn; setTimeout(() => b.disabled = false, 350); } acts.append(b); };   // 350 мс защиты от мисклика
  add("Сброс", myTurn && need > 0, () => send({act: "fold"}), "fold");
  add(!myTurn ? "Чек" : need > 0 ? (need >= mine.stack ? "Ва-банк " + n(need) : "Ответить " + n(need)) : "Чек", myTurn, () => send({act: need > 0 ? "call" : "check"}));
  add(myTurn && max > 0 ? "×2 · " + n(need + two) : "×2", myTurn && max > 0, () => send({act: "raise", amount: two}), "raise dbl");
  add("Ва-банк", myTurn && max > 0, () => send({act: "raise", amount: max}), "allin");
}

function waiting(v) {
  const gold = v.money === "gold" || v.money === "crown", unit = v.money === "crown" ? " CROWN" : " Голд";                    // стол людей играет на Голд, стол с ботами — на бесплатные фишки
  $("pwInfo").textContent = "Блайнды " + v.sb + "/" + v.bb + (gold ? " Голд · за стол берут не больше " + n(v.cap) + " Голд · у тебя " + n(v.gold && v.gold.g) + " Голд" : " · у каждого " + n(v.buyin) + " фишек");
  if (v.money === "crown") $("pwInfo").textContent = "Блайнды " + v.sb + "/" + v.bb + " CROWN · за стол от " + n(v.minBuy) + " до " + n(v.cap) + " CROWN · у тебя свободно " + n(v.crown) + " CROWN";
  const list = $("pwSeats"); list.replaceChildren();
  v.seats.forEach(s => list.append(el("span", s ? "taken" : "", s ? s.name + nftText(s.nft) + (s.bot ? " · бот" : "") : "свободно")));
  const sat = v.seats.filter(Boolean).length;
  $("pwCode").textContent = "Код стола: " + v.code + " · за столом " + sat + " из 6";
  $("pwStart").hidden = $("pwBots").hidden = $("pwAddBot").hidden = !v.host;
  $("pwStart").disabled = sat < 2;
  // замок (Дрон 08.12): хозяин закрывает стол — в зале его не видно, друзья садятся по ссылке; с ботами стол и так только твой
  $("pwLock").hidden = !v.host || v.solo;
  $("pwLock").textContent = v.open ? "🔓 Стол открыт — закрыть" : "🔒 Стол закрыт — открыть";
  $("pwLock").classList.toggle("primary", !v.open);
  $("pwLockNote").textContent = !v.host || v.solo ? "" : v.open ? "Стол виден всем в зале, сесть может любой." : "Стол виден только тебе. Друзья сядут по ссылке, или начни с ботами.";
  $("pwAddBot").disabled = sat >= 6;
  $("pwHint").textContent = v.host ? (sat < 2 ? "Ждите, пока кто-нибудь сядет по ссылке или из зала, или начните с ботами — тогда игра бесплатная, на фишках." : "Все собрались? Начинайте.") : "Игра начнёт хозяин стола, когда все сядут.";
  $("pwNote").textContent = gold ? "Игра идёт на Голд — бесплатную валюту: купить или вывести её нельзя. Если добавить ботов, стол станет бесплатным, на фишках."
    : "Фишки бесплатные: купить или вывести их нельзя. Проиграл — получишь новый стек.";
  if (v.money === "crown") $("pwNote").textContent = "Игра на CROWN — настоящие монеты, только 18+. Комиссия 5% с выигрыша. Встал из-за стола — твой остаток сразу вернётся на баланс. Ботов за этим столом нет.";
}

function draw() {
  const v = live; if (!v || !on) return;
  // Дрон 08.12: отдельного окна нет — сразу за столом, кнопки ожидания лежат на сукне
  $("ptable").hidden = false; $("pwait").hidden = !v.waiting;
  if (v.waiting) {
    for (const id of ["ppot", "pboard", "phand", "pacts", "pturn", "pblindText"]) $(id).replaceChildren();
    if ($("pwin")) $("pwin").hidden = true;
    $("pblindPick").hidden = true; $("ptable").classList.remove("res"); actKey = "";
    $("restart").hidden = true; seats(v, null, null); waiting(v); return status();
  }
  const h = v.hand;
  if (h) { left = h.left; leftAt = Date.now(); }
  { const me = v.seats[v.seat]; psnd.hand(h, Boolean(h) && !h.result && h.toAct === v.seat && me && !me.folded && !me.allin && !me.skip); }
  $("ppot").textContent = h && h.pot ? "Банк " + n(h.pot) : "";
  const board = $("pboard"); board.replaceChildren();
  const cb = combo(v, h), lit = i => { if (cb && cb.ids.has(i.alt)) i.classList.add("combo"); return i; };
  if (h) h.board.forEach(id => board.append(lit(card(id))));
  $("plog").textContent = h && h.log.length ? h.log[h.log.length - 1] : "";
  // итог раздачи — крупно на сукне: кто забрал банк и с какой комбинацией
  let win = $("pwin");
  if (!win) { win = el("div", ""); win.id = "pwin"; $("ptable").append(win); }
  if (h && h.result) {
    const nm = k => (v.seats[k] || {}).name || "игрок";
    win.replaceChildren(...h.result.winners.map(w => {
      const comb = (h.result.shown.find(x => x.seat === w.seat) || {}).name;
      return el("div", w.seat === v.seat ? "me" : "", (w.seat === v.seat ? "🏆 Ты забираешь " : "🏆 " + nm(w.seat) + " забирает ") + n(w.amt) + (comb ? " · " + comb : ""));
    }));
    win.hidden = false;
  } else win.hidden = true;
  $("ptable").classList.toggle("res", Boolean(h && h.result));   // на вскрытии — только крупная плашка, без мелких строк
  // блайнды; за столом с ботами их можно сменить — «Новый стол» пересдаёт с другими
  $("pblindText").textContent = "Блайнды " + (v.solo ? "" : v.sb + "/" + v.bb + (v.money === "gold" ? " Голд" : v.money === "crown" ? " CROWN" : ""));
  $("pblindPick").hidden = !v.solo;
  document.querySelectorAll("#pblindPick button").forEach(b => b.classList.toggle("on", +b.dataset.sb === v.sb));
  seats(v, h, cb);
  const hand = $("phand"); hand.replaceChildren();
  const mine = v.seats[v.seat];
  if (mine && mine.cards) mine.cards.forEach(id => hand.append(lit(card(id, "mine"))));
  hand.hidden = !(mine && mine.cards);
  hand.classList.toggle("folded", Boolean(mine && mine.folded));
  actions(v, h);
  $("restart").hidden = !v.solo;
  $("restart").textContent = "Новый стол";
  status();
}

setInterval(() => { if (on) status(); }, 300);          // секунды на ход тикают и между запросами

export const poker = {
  title: "poker",
  root: "poker",
  noUndo: true,                                       // в картах ход назад не берут
  noLevel: true,                                      // ботов здесь не выбирают
  async open() { on = true; draw(); if (!await net.bots(5)) { on = false; net.home(); } },   // стол с ботами
  close() { on = false; live = null; psnd.reset(); link = null; seen = new Set(); pick = 0; actKey = ""; $("restart").hidden = false; },
  draw,
  restart() { net.rematch(); },
  // стол человека: сервер присылает стол и чужие решения, свои отправляем туда же
  pvp: {
    open(v, send) { psnd.reset(); link = send; live = v; on = true; seen = new Set(); pick = 0; actKey = ""; bind(); draw(); },
    // вскрытие держим на столе 5 с: следующую раздачу показываем после паузы, чтобы было видно, кто выиграл
    view(v) {
      const now = Date.now(), had = live && live.hand && live.hand.result, has = v.hand && v.hand.result;
      if (had && !has && now < holdUntil) { pending = v; clearTimeout(holdTimer); holdTimer = setTimeout(() => { if (pending) { live = pending; pending = null; draw(); } }, holdUntil - now); return; }
      if (has && !had) { holdUntil = now + 5000; const me = v.hand.result.winners.some(w => w.seat === v.seat); buzz(me ? "win" : "soft"); }
      pending = null; live = v; draw();
    },
  },
  debug: {view: () => live, act: a => link && link.send(a), start: fill => link && link.post("start", {fill})},
};

let bound = false;
function bind() {
  if (bound) return;
  bound = true;
  $("pwStart").onclick = () => link && link.post("start", {fill: false});
  $("pwBots").onclick = () => link && link.post("start", {fill: true});
  $("pwAddBot").onclick = () => link && link.post("bot", {});
  $("pwShare").onclick = () => link && link.share();
  $("pwLock").onclick = () => link && live && link.post("lock", {open: !live.open});
  document.querySelectorAll("#pblindPick button").forEach(b => b.onclick = () => link && link.post("rematch", {sb: +b.dataset.sb}));
}
