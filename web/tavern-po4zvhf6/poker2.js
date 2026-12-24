// Покер, новый интерфейс стола (v11, 09.12.2026). Только для админов (index.js). Две темы: «Стандарт» и «Crown».
// ПРАВИЛО ВЛАДЕЛЬЦА: панель действий не меняет раскладку; кнопки неподвижны (мисклик = потеря денег).
// Зритель всегда внизу по центру, остальные по кругу по часовой стрелке в порядке мест (до 8). Правила и чужие карты — на сервере.
import {net, nftText} from "./net.js?v=c6";
import {buzz as buzz0} from "./fx.js";
import {forName, src as avatarSrc, AVATARS} from "../avatar.js";
import {evaluate} from "./poker-rules.js";
import {radio} from "../radio.js?v=r2";   // плеер Олега (Радиола): одна копия на страницу, общая с залом

const $ = id => document.getElementById(id);
const n = x => Number(x || 0).toLocaleString("ru-RU");
const el = (tag, cls, text) => { const d = document.createElement(tag); if (cls) d.className = cls; if (text != null) d.textContent = text; return d; };

// ── настройки (localStorage + Telegram CloudStorage) ───────────────────────
const SKEY = "cc_p2_set";
const DEF = {theme: "crown", design: "", panel: "", deck: "", felt: "green", back: "", four: false, big: false, bb: false, anim: "normal", hint: true, snd: true, vol: .6, vibro: true, avatars: true, autoShow: false};
const S = Object.assign({}, DEF);
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
(function load() {
  try { Object.assign(S, JSON.parse(lsGet(SKEY) || "{}")); } catch (e) {}
  if (lsGet(SKEY) === null) {                                   // перенос старых ключей
    if (lsGet("cc_p2_bb") === "1") S.bb = true; if (lsGet("cc_p2_four") === "1") S.four = true; if (lsGet("cc_p2_hint") === "0") S.hint = false;
  }
})();
const saveS = () => {
  const j = JSON.stringify(S); lsSet(SKEY, j);
  try { const t = window.Telegram.WebApp; if (t.CloudStorage && t.isVersionAtLeast("6.9")) t.CloudStorage.setItem(SKEY, j, () => {}); } catch (e) {}
};
const loadCloud = cb => {
  try { const t = window.Telegram.WebApp; if (lsGet(SKEY) === null && t.CloudStorage && t.isVersionAtLeast("6.9")) t.CloudStorage.getItem(SKEY, (e, v) => { try { if (v) { Object.assign(S, JSON.parse(v)); cb(); } } catch (x) {} }); } catch (e) {}
};
const FELTS = {green: null, blue: ["#2a62a0", "#133a68"], red: ["#8f2b36", "#531219"], dark: ["#323a42", "#14181c"]};
// ── оформление, колода, рубашка и панель: выбор игрока + настройки админа (сервис p2cfg, 11.12) ──
const CFG0 = {design: "std", panel: "pro", deck: "auto", back: "auto", allow: {design: true, panel: true, deck: true, back: true}, designs: ["std", "skin"], decks: ["auto", "classic", "four", "tavern"], backs: ["auto", "blue", "red", "crown"]};
let CFG = {v: 1, cash: Object.assign({}, CFG0), tour: Object.assign({}, CFG0)};
const cfgC = () => CFG[live && live.tour ? "tour" : "cash"] || CFG0;
const initTg = () => { try { return window.Telegram.WebApp.initData || ""; } catch (e) { return ""; } };
const tgIdNow = () => { try { return String(window.Telegram.WebApp.initDataUnsafe.user.id || ""); } catch (e) { return ""; } };
const P2ADM = ["<ADMIN_TG_ID>", "<ADMIN_TG_ID>", "446223925"];
function eff(k) {                          // что реально включено: выбор игрока, если админ разрешил и вариант включён; иначе умолчание админа
  const C = cfgC(), u = S[k], list = C[k + "s"];
  if (!u || !C.allow[k] || (list && !list.includes(u))) return C[k];
  return u;
}
const mixC = (a, b) => Object.assign({}, CFG0, b || {}, {allow: Object.assign({}, CFG0.allow, (b || {}).allow)});
async function cfgLoad() {
  try {
    const r = await fetch("/api/tavern/p2cfg", {headers: {"X-Tg-Init": initTg()}, cache: "no-store"}), j = await r.json();
    if (j && j.v === 1 && j.cash && j.tour) { CFG = {v: 1, cash: mixC(0, j.cash), tour: mixC(0, j.tour)}; if (!(cur && cur.mode === "mine")) applyS(); }
  } catch (e) {}
}
async function cfgSave(c) {
  try { const r = await fetch("/api/tavern/p2cfg", {method: "POST", headers: {"Content-Type": "application/json", "X-Tg-Init": initTg()}, body: JSON.stringify(c)}); const j = await r.json(); if (r.ok && j.v === 1) { CFG = {v: 1, cash: mixC(0, j.cash), tour: mixC(0, j.tour)}; return true; } } catch (e) {}
  return false;
}
function applyS() {
  const r = $("p2"); if (!r) return;
  const design = eff("design"), th = design === "skin" ? "crown" : S.theme;      // «Скин» = оформление Олега (Таверна) поверх темы crown
  r.dataset.theme = th; r.dataset.design = design; if (design === "skin") r.dataset.skin = "tav"; else delete r.dataset.skin;
  if (!r.dataset.panel || !(cur && cur.mode === "mine")) r.dataset.panel = eff("panel");   // панель меняется только между ходами
  let dk = eff("deck"); if (dk === "auto") dk = th === "crown" ? "tavern" : S.four ? "four" : "classic";
  r.dataset.deck = dk; const bk = eff("back"); r.dataset.back = bk === "auto" ? "" : bk;
  const f = FELTS[S.felt];
  if (f) { r.style.setProperty("--felt1", f[0]); r.style.setProperty("--felt2", f[1]); } else { r.style.removeProperty("--felt1"); r.style.removeProperty("--felt2"); }
  r.style.setProperty("--ad", S.anim === "fast" ? .5 : S.anim === "off" ? 0 : 1);
  document.body.classList.toggle("p2four", dk === "four"); document.body.classList.toggle("p2bigidx", S.big); document.body.classList.toggle("p2noanim", S.anim === "off");
}
const buzz = k => { if (S.vibro) buzz0(k); };
const stackTxt = (v, x) => S.bb ? (x / ((v.tour ? v.tour.bb : v.bb) || 1)).toFixed(1).replace(/\.0$/, "") + " BB" : n(x);

// ── значки (SVG, общие для обеих тем: цвет берут у текста) ──────────────────
const IC = {
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5z"/></svg>',
  log: '<svg viewBox="0 0 24 24"><path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z"/><path d="M9 8h7M9 12h7M9 16h5"/></svg>',
  snd: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
  mute: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>',
  full: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>',
  fold: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  allin: '<svg viewBox="0 0 24 24"><path d="M13 2L5 14h6l-1 8 8-12h-6z"/></svg>',
  zz: '<svg viewBox="0 0 24 24"><path d="M5 6h6l-6 6h6M13 12h6l-6 6h6"/></svg>',
};
const svg = (k, cls) => { const s = el("span", cls || ""); s.innerHTML = IC[k]; s.style.display = "inline-flex"; return s; };

// ── карты ───────────────────────────────────────────────────────────────────
const RANKS = {J: "J", Q: "Q", K: "K", A: "A"};
const SUITS = {s: "♠", h: "♥", d: "♦", c: "♣"};
const RK = {J: 11, Q: 12, K: 13, A: 14};
const parse = id => { const [r, s] = String(id).split("_"); return {id, rank: RK[r] || +r, suit: s}; };
const seen = new Set();
function card(id, o = {}) {
  const d = el("div", "pc");
  if (id === "back" || !id) { d.classList.add("back"); d.append(el("i", "", "♛")); return d; }
  const [r, s] = id.split("_");
  d.classList.add("s-" + s); d.dataset.id = id;
  d.style.setProperty("--img", `url(img/cards/${id}.webp)`);
  d.append(el("b", "r", RANKS[r] || r), el("b", "s", SUITS[s]), el("b", "big", SUITS[s]));
  if (o.deal && !seen.has(o.deal + id)) { d.classList.add("deal"); }
  if (o.deal) seen.add(o.deal + id);
  return d;
}

// ── названия комбинаций ────────────────────────────────────────────────────
const NAME1 = {2: "двойка", 3: "тройка", 4: "четвёрка", 5: "пятёрка", 6: "шестёрка", 7: "семёрка", 8: "восьмёрка", 9: "девятка", 10: "десятка", 11: "валет", 12: "дама", 13: "король", 14: "туз"};
const GEN = {2: "двоек", 3: "троек", 4: "четвёрок", 5: "пятёрок", 6: "шестёрок", 7: "семёрок", 8: "восьмёрок", 9: "девяток", 10: "десяток", 11: "валетов", 12: "дам", 13: "королей", 14: "тузов"};
const HIGH = {2: "двойки", 3: "тройки", 4: "четвёрки", 5: "пятёрки", 6: "шестёрки", 7: "семёрки", 8: "восьмёрки", 9: "девятки", 10: "десятки", 11: "валета", 12: "дамы", 13: "короля", 14: "туза"};
const cap = s => s[0].toUpperCase() + s.slice(1);
function describe(ev) {
  const cnt = {}; ev.hand.forEach(c => cnt[c.rank] = (cnt[c.rank] || 0) + 1);
  const by = k => Object.keys(cnt).map(Number).filter(r => cnt[r] === k).sort((a, b) => b - a);
  const top = Math.max(...ev.hand.map(c => c.rank));
  switch (ev.cat) {
    case 0: return "Старшая карта: " + NAME1[top];
    case 1: return "Пара " + GEN[by(2)[0]];
    case 2: return "Две пары: " + GEN[by(2)[0]] + " и " + GEN[by(2)[1]];
    case 3: return "Тройка " + GEN[by(3)[0]];
    case 4: { const ranks = ev.hand.map(c => c.rank), hi = ranks.includes(14) && ranks.includes(2) ? 5 : top; return "Стрит до " + HIGH[hi]; }
    case 5: return "Флеш до " + HIGH[top];
    case 6: return "Фулл-хаус: " + GEN[by(3)[0]] + " и " + GEN[by(2)[0]];
    case 7: return "Каре " + GEN[by(4)[0]];
    default: return top === 14 && ev.hand.every(c => c.rank >= 10) ? "Роял-флеш" : "Стрит-флеш до " + HIGH[top];
  }
}
function preflopName(a, b) {
  if (a.rank === b.rank) return "Пара " + GEN[a.rank];
  const hi = Math.max(a.rank, b.rank), lo = Math.min(a.rank, b.rank);
  return cap(NAME1[hi]) + "–" + NAME1[lo] + (a.suit === b.suit ? ", одной масти" : "");
}
const RS = {11: "J", 12: "Q", 13: "K", 14: "A"}, rl = r => RS[r] || r;
// короткая подпись как в PokerNow: «ДВЕ ПАРЫ (K,Q)»
function shortName(ev) {
  const cnt = {}; ev.hand.forEach(c => cnt[c.rank] = (cnt[c.rank] || 0) + 1);
  const by = k => Object.keys(cnt).map(Number).filter(r => cnt[r] === k).sort((x, y) => y - x);
  const top = Math.max(...ev.hand.map(c => c.rank));
  const N = ["СТАРШАЯ КАРТА", "ПАРА", "ДВЕ ПАРЫ", "ТРОЙКА", "СТРИТ", "ФЛЕШ", "ФУЛЛ-ХАУС", "КАРЕ", "СТРИТ-ФЛЕШ"][ev.cat];
  if (ev.cat === 0) return N + " (" + rl(top) + ")";
  if (ev.cat === 1) return N + " (" + rl(by(2)[0]) + ")";
  if (ev.cat === 2) return N + " (" + rl(by(2)[0]) + "," + rl(by(2)[1]) + ")";
  if (ev.cat === 3) return N + " (" + rl(by(3)[0]) + ")";
  if (ev.cat === 6) return N + " (" + rl(by(3)[0]) + "," + rl(by(2)[0]) + ")";
  if (ev.cat === 7) return N + " (" + rl(by(4)[0]) + ")";
  if (ev.cat === 8 && top === 14 && ev.hand.every(c => c.rank >= 10)) return "РОЯЛ-ФЛЕШ";
  return N + " (" + rl(ev.cat === 4 && ev.hand.some(c => c.rank === 14) && ev.hand.some(c => c.rank === 2) ? 5 : top) + ")";
}

// ── состояние ──────────────────────────────────────────────────────────────
let live = null, link = null, on = false, bound = false;
let holdUntil = 0, pending = null, holdTimer = 0;
let left = 0, leftAt = 0, turnKey = "", turnTotal = 1;
let acts = {x: 0}, pre = null, preSent = "", handKey = "", autoShown = "";
let logLines = [], logOpen = false, setOpen = false, lvNext = 0, lvAt = 0;
let best = null;                         // подсветка вскрытия: {ids:Set, who:seat}

const isWide = () => innerWidth > innerHeight;
const posIdeal = (v, W, H) => {          // идеальные места на овале: зритель внизу по центру
  const sat = v.seats.map((s, i) => s ? i : -1).filter(i => i >= 0), N = sat.length, at = sat.indexOf(v.seat);
  const wide = isWide(), rx = wide ? .42 : .405, ry = wide ? .3 : .37, cy = wide ? .45 : .47;
  const out = {};
  sat.forEach((si, k) => {
    const j = at < 0 ? k : (k - at + N) % N, th = (90 + j * 360 / N) * Math.PI / 180;
    out[si] = [W * (.5 + rx * Math.cos(th)), H * (cy + ry * Math.sin(th)), j === 0 && at >= 0];
  });
  return {out, sat, N};
};

// ── плашки игроков ─────────────────────────────────────────────────────────
function badges(v, h) {
  const out = {};
  if (!h) return out;
  v.seats.forEach((s, i) => { if (s && s.pos) out[i] = s.pos; });
  if (!Object.keys(out).length && h.button != null && h.button >= 0) out[h.button] = "BTN";
  return out;
}
const faces = {};
function faceFor(v, i, used) {
  const s = v.seats[i];
  if (s.av && AVATARS.includes(s.av)) return s.av;
  if (faces[s.name]) return faces[s.name];
  let a = forName(s.name), k = AVATARS.indexOf(a);
  while (used.has(a) && used.size < AVATARS.length) a = AVATARS[++k % AVATARS.length];
  used.add(a); return faces[s.name] = a;
}
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
// раскладка без наездов: плашки не касаются борда/банка, героя и друг друга, не вылезают за стол
function relax(items, fixed, W, H) {
  const pad = 5;
  for (let it = 0; it < 60; it++) {
    let moved = false;
    items.forEach(a => { a.x = Math.max(2, Math.min(W - a.w - 2, a.x)); a.y = Math.max(2, Math.min(H - a.h - 2, a.y)); });
    const push = (a, f, share) => {
      const A = {x: a.x - pad, y: a.y - pad, w: a.w + 2 * pad, h: a.h + 2 * pad};
      if (!overlap(A, f)) return;
      const l = f.x - (A.x + A.w), r = f.x + f.w - A.x, u = f.y - (A.y + A.h), d = f.y + f.h - A.y;
      const cands = [[l, 0], [r, 0], [0, u], [0, d]].filter(c => a.x + c[0] >= 2 && a.x + a.w + c[0] <= W - 2 && a.y + c[1] >= 2 && a.y + a.h + c[1] <= H - 2);
      const pool = cands.length ? cands : [[l, 0], [r, 0], [0, u], [0, d]];
      pool.sort((p, q) => Math.abs(p[0] + p[1]) - Math.abs(q[0] + q[1]));
      a.x += pool[0][0] * share; a.y += pool[0][1] * share; moved = true;
    };
    items.forEach(a => fixed.forEach(f => push(a, f, 1)));
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      const A = {x: a.x - pad / 2, y: a.y - pad / 2, w: a.w + pad, h: a.h + pad};
      if (!overlap(A, b)) continue;
      const dx = Math.min(A.x + A.w - b.x, b.x + b.w - A.x), dy = Math.min(A.y + A.h - b.y, b.y + b.h - A.y);
      if (dx < dy) { const s = (a.x + a.w / 2 < b.x + b.w / 2 ? -1 : 1) * dx / 2; a.x += s; b.x -= s; } else { const s = (a.y + a.h / 2 < b.y + b.h / 2 ? -1 : 1) * dy / 2; a.y += s; b.y -= s; }
      moved = true;
    }
    if (!moved) break;
  }
  // остаток: сколько всё ещё налезает
  let bad = 0;
  items.forEach(a => { fixed.forEach(f => { if (overlap(a, f)) bad++; }); });
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (overlap(items[i], items[j])) bad++;
  return bad;
}

// ставки (11.12): ищем ближайшее к «правильному» месту, где фишка не наезжает ни на плашки и карты, ни на борд, ни на другие ставки
function placeBets(bi, obst, W, H) {
  const placed = [];
  bi.forEach(q => {
    const px = q.x + q.w / 2, py = q.y + q.h / 2, step = q.h * .5;
    const tries = [[0, 0]];
    for (let r = 1; r <= 16; r++) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; tries.push([Math.cos(a) * r * step, Math.sin(a) * r * step]); }
    let best = null;
    for (const [dx, dy] of tries) {
      const x = px + dx - q.w / 2, y = py + dy - q.h / 2;
      if (x < 2 || y < 2 || x + q.w > W - 2 || y + q.h > H - 2) continue;
      const R = {x: x - 2, y: y - 2, w: q.w + 4, h: q.h + 4};
      let ov = 0;
      obst.concat(placed).forEach(o => { const ox = Math.min(R.x + R.w, o.x + o.w) - Math.max(R.x, o.x), oy = Math.min(R.y + R.h, o.y + o.h) - Math.max(R.y, o.y); if (ox > 0 && oy > 0) ov += ox * oy; });
      const sc = ov * 20 + Math.hypot(dx, dy);
      if (!best || sc < best.sc) best = {sc, x, y};
      if (!ov) break;
    }
    if (best) { q.x = best.x; q.y = best.y; }
    placed.push({x: q.x, y: q.y, w: q.w, h: q.h});
  });
}

function drawSeats(v, h, k) {
  const box = $("p2seats"); box.replaceChildren();
  const tab = $("p2tab"), W = tab.clientWidth, H = tab.clientHeight;
  const P = posIdeal(v, W, H);
  const bg = badges(v, h), res = h && h.result, won = new Map(res ? res.winners.map(w => [w.seat, w.amt]) : []);
  const used = new Set(), items = [], bets = [];
  let hero = null;
  P.sat.forEach(i => {
    const s = v.seats[i], [x, y, isMe] = P.out[i];
    const sd = res && res.shown.find(z => z.seat === i);
    const d = el("div", "pl" + (isMe ? " me" : "") + (h && h.toAct === i && !res ? " turn" : "") + (won.has(i) ? " won" : "") + (s.folded ? " folded" : "")
      + (s.skip || s.away || s.sit ? " out" : "") + (s.nft ? " nft" : ""));
    d.dataset.seat = i; d.style.left = "0px"; d.style.top = "0px";
    const showCards = s.cards && s.cards.length;
    const mucked = Boolean(isMe && s.folded);                    // свои сброшенные: видны только себе, приглушённо
    const full = showCards && s.cards.every(Boolean);
    const cs = el("div", "pcs" + (showCards && !isMe ? " open" : "") + (mucked ? " mucked" : ""));
    if (showCards) s.cards.forEach(id => { const c = id ? card(id, {deal: (h ? h.id : "") + "s" + i}) : card("back"); if (best && res && !mucked) c.classList.add(best.ids.has(id) ? "hit" : "dim"); cs.append(c); });
    else if (h && !s.skip && !s.folded && !isMe) cs.append(card("back"), card("back"));
    // подпись комбинации — ПОД картами: на вскрытии красная, у героя до вскрытия — подсказка
    let cb = null;
    const rb = (h && h.rabbit) || [], runBoard = h ? h.board.concat(rb) : [];   // доска вместе с «не сыгранными» картами
    if (sd && full && !rb.length) { const ev = evaluate(s.cards.concat(h.board).map(parse)); cb = el("div", "cb sd", shortName(ev)); }
    else if (full && h && !s.skip && (h.runout || res || mucked) && (!mucked || S.hint || res)) {
      const cards = s.cards.concat(runBoard).map(parse);
      const ev = cards.length >= 5 ? evaluate(cards) : null;
      const label = ev ? shortName(ev) : preflopName(cards[0], cards[1]).toUpperCase();
      cb = el("div", "cb" + (mucked || s.folded || rb.length ? " mut" : ""), (rb.length ? "БЫЛО БЫ: " : mucked || s.folded ? "СБРОС: " : "") + label);
      const ids = new Set(ev ? ev.hand.map(c => c.id) : cards[0].rank === cards[1].rank ? s.cards : []);
      ids.forEach(id => cs.querySelectorAll(`.pc[data-id="${id}"]`).forEach(c => c.classList.add("hit")));
      // сбросил: отмечаем и карты стола из своей несостоявшейся комбинации (после итога — только вместе с «не сыгранными», чтобы не путать с комбинацией победителя)
      if (mucked && S.hint && (!res || rb.length)) ids.forEach(id => $("p2board").querySelectorAll(`.pc[data-id="${id}"]`).forEach(c => c.classList.add("mine")));
    }
    else if (isMe && !res && S.hint && !s.folded) { const t = myCombo(v, h); if (t) cb = el("div", "cb", t.name.toUpperCase()); if (t && t.ids) t.ids.forEach(id => cs.querySelectorAll(`.pc[data-id="${id}"]`).forEach(c => c.classList.add("hit"))); }
    if (showCards || (!isMe && h && !s.skip && !s.folded)) d.append(cs);
    if (cb) d.append(cb);
    const plate = el("div", "plate");
    if (S.avatars) { const im = el("img", "av"); im.alt = ""; im.src = avatarSrc(faceFor(v, i, used)); plate.append(im); }
    const tx = el("div", "tx");
    const st = el("span", "st", v.waiting ? (s.bot ? "бот" : "за столом") : stackTxt(v, s.stack));
    st.onclick = () => { S.bb = !S.bb; saveS(); draw(); };
    tx.append(el("b", "nm", s.name + nftText(s.nft)), st); plate.append(tx);
    const note = won.has(i) ? "" : s.folded ? "ФОЛД" : s.allin ? "ВА-БАНК" : s.sit ? "ОТСИЖИВАЕТСЯ" : s.away ? "ОТОШЁЛ" : s.skip && h ? "ЖДЁТ" : "";
    if (note) { const nt = el("i", "nt" + (s.allin ? " allin" : s.folded ? " fold" : "")); nt.append(svg(s.folded ? "fold" : s.allin ? "allin" : "zz")); nt.append(note); plate.append(nt); }
    if (won.has(i)) plate.append(el("i", "plus", "+" + n(won.get(i))));
    if (h && h.toAct === i && !res) { const t = el("u", "tm"); t.append(el("s")); plate.append(t); }
    if (bg[i]) {
      const bd = el("em", "bd" + (x < W / 2 - 4 && !isMe ? " r" : ""));
      String(bg[i]).split("/").forEach(tk => { if (tk === "BTN") bd.append(el("b", "d", "D")); else if (tk === "SB" || tk === "BB") bd.append(el("b", tk.toLowerCase(), tk)); });
      plate.append(bd);
    }
    d.append(plate); box.append(d);
    const it = {seat: i, el: d, x: 0, y: 0, w: d.offsetWidth, h: d.offsetHeight, cx: x, cy: y, me: isMe, bet: s.bet};
    if (isMe) hero = it; else { it.x = x - it.w / 2; it.y = y - it.h / 2; items.push(it); }
  });
  // стол: центр (борд + банк)
  const md = $("p2mid"), mw = md.offsetWidth, mh = md.offsetHeight, mcy = H * (isWide() ? .44 : .45);
  const mr = {left: W / 2 - mw / 2, top: mcy - mh / 2, width: mw, height: mh}, tr = {left: 0, top: 0};
  const fixed = [{x: mr.left - 6, y: mr.top - 6, w: mr.width + 12, h: mr.height + 12}];
  if (hero) { hero.x = (W - hero.w) / 2; hero.y = H - hero.h; hero.el.style.left = (hero.x + hero.w / 2) + "px"; hero.el.style.top = (hero.y + hero.h / 2) + "px"; fixed.push({x: hero.x - 4, y: hero.y - 4, w: hero.w + 8, h: hero.h + 8}); }
  const heroBad = hero && overlap({x: hero.x, y: hero.y, w: hero.w, h: hero.h}, fixed[0]) ? 1 : 0;
  if (isWide()) fixed.push({x: 0, y: -40, w: W, h: 40 + 22});
  { const ie = $("p2info"); if (ie && ie.offsetWidth && ie.offsetParent === tab) fixed.push({x: ie.offsetLeft - 3, y: ie.offsetTop - 3, w: ie.offsetWidth + 6, h: ie.offsetHeight + 6}); }   // подпись уровня/«Осталось N» — тоже занято
  const bad = relax(items, fixed, W, H); window.__dbg = JSON.stringify({fixed, W, H, items: items.map(i => [i.seat, i.x, i.y, i.w, i.h])});
  items.forEach(it => { it.el.style.left = (it.x + it.w / 2) + "px"; it.el.style.top = (it.y + it.h / 2) + "px"; });
  // ставки: от плашки к центру стола, потом разводим, чтобы не лежали на плашках и друг на друге
  const cx = W / 2, cy = mr.top + mr.height / 2, bi = [];
  const tr2 = tab.getBoundingClientRect();
  [hero, ...items].filter(it => it && it.bet).forEach(it => {
    const b = el("div", "bet"); b.append(el("span", "ch"), el("b", "", n(it.bet))); b.style.cssText = "left:0;top:0;visibility:hidden"; box.append(b);
    const w = b.offsetWidth, hh = b.offsetHeight;
    let bx, by;
    if (it.me) { bx = W / 2; by = it.y - 14; } else { const px = it.x + it.w / 2, py = it.y + it.h / 2; bx = px + (cx - px) * .36; by = py + (cy - py) * .36; }
    bi.push({el: b, x: bx - w / 2, y: by - hh / 2, w, h: hh});
  });
  // занятое место каждой плашки: карты + плашка + подпись + значки SB/BB/D. Считаем по вёрстке (offset*), а не по getBoundingClientRect:
  // иначе в момент раздачи карты ещё летят (transform) и ставки встают на их конечное место
  const lr = (pl, e) => { let x = e.offsetLeft, y = e.offsetTop, p = e.offsetParent; while (p && p !== pl) { x += p.offsetLeft; y += p.offsetTop; p = p.offsetParent; } return {x: parseFloat(pl.style.left) - pl.offsetWidth / 2 + x, y: parseFloat(pl.style.top) - pl.offsetHeight / 2 + y, w: e.offsetWidth, h: e.offsetHeight}; };
  const vis = [hero, ...items].filter(Boolean).map(it => {
    const rs = [...it.el.querySelectorAll(".pcs,.plate,.cb")].map(e => lr(it.el, e)).filter(r => r.w > 0);
    const pt = it.el.querySelector(".plate"), bd = it.el.querySelector(".bd");
    if (pt && bd) { const p = lr(it.el, pt), bw = bd.offsetWidth + 4; rs.push({x: bd.classList.contains("r") ? p.x + p.w : p.x - bw, y: p.y, w: bw, h: p.h}); }
    const x = Math.min(...rs.map(r => r.x)), y = Math.min(...rs.map(r => r.y));
    return {x: x - 2, y: y - 2, w: Math.max(...rs.map(r => r.x + r.w)) - x + 4, h: Math.max(...rs.map(r => r.y + r.h)) - y + 4};
  });
  placeBets(bi, vis.concat(fixed.slice(0, 1)), W, H);
  bi.forEach(q => { q.el.style.left = (q.x + q.w / 2) + "px"; q.el.style.top = (q.y + q.h / 2) + "px"; q.el.style.visibility = ""; });
  return bad + heroBad;
}

// ── лог: сервер присылает последние 4 строки, копим сами ───────────────────
function feedLog(h) {
  if (!h) return;
  const w = h.log || [];
  if (!w.length) return;
  let k = Math.min(w.length, logLines.length);
  while (k > 0 && logLines.slice(-k).join("\n") !== w.slice(0, k).join("\n")) k--;
  logLines = logLines.concat(w.slice(k)).slice(-300);
}
function myCombo(v, h) {
  const m = v.seats[v.seat];
  if (!m || !m.cards || m.folded || !m.cards.length) return null;
  const board = h ? h.board : [], cs = m.cards.concat(board).map(parse);
  if (cs.length < 5) return {name: preflopName(cs[0], cs[1]), ids: cs[0].rank === cs[1].rank ? new Set(m.cards) : null};
  const ev = evaluate(cs);
  const ids = new Set((h && h.best && h.best.cards && h.best.cards.length ? h.best.cards : ev.hand.map(c => c.id)));
  return {name: shortName(ev), ids, cat: ev.cat};
}

// вскрытие: берём из result.shown (best — пять карт, win — победитель); сервер уже посчитал
function showdownBest(v, h) {
  best = null;
  const r = h && h.result;
  if (!r || !r.shown || !r.shown.length) return;
  const w = r.shown.find(z => z.win) || r.shown[0];
  let ids = w.best && w.best.length ? w.best : null;
  if (!ids) { const ev = evaluate(w.cards.concat(h.board).map(parse)); ids = ev.hand.map(c => c.id); }
  best = {ids: new Set(ids), seat: w.seat};
}

// ── центр стола ────────────────────────────────────────────────────────────
function drawBoard(v, h) {
  const bd = $("p2board"); bd.replaceChildren();
  const rb = (h && h.rabbit) || [];
  for (let i = 0; i < 5; i++) {
    const id = h && h.board[i], ghost = h && !id ? rb[i - h.board.length] : null;
    if (id) { const c = card(id, {deal: h.id + "b"}); if (best) c.classList.add(best.ids.has(id) ? "hit" : "dim"); bd.append(c); }
    else if (ghost) { const c = card(ghost, {deal: h.id + "r"}); c.classList.add("ghost"); bd.append(c); }
    else bd.append(el("div", "pc slot"));
  }
  if (rb.length) bd.append(el("span", "ns", "не сыграно · " + rb.length + (rb.length === 1 ? " карта" : rb.length < 5 ? " карты" : " карт")));
  const pot = h ? (h.pot || (h.result ? h.result.winners.reduce((a, w) => a + w.amt, 0) : 0)) : 0;
  const bx = $("p2pot"); bx.replaceChildren();
  if (h && pot) {
    const p = el("div", "potmain"); p.append(el("span", "ch pot"), el("b", "", "Банк " + n(pot)));
    bx.append(p);
    if (!h.result && h.pots && h.pots.length > 1) {
      const sp = el("div", "sidepots");
      h.pots.forEach((q, k) => sp.append(el("span", "", (q.name || (k ? "Сайд-пот " + k : "Основной")) + " " + n(q.amt))));
      bx.append(sp);
    }
  }
}

// 12.12: из-за турнирного стола — в лобби (ребай при стеке не больше стартового, аддон, столы, призы). Кнопка создаётся один раз и не прыгает.
function lobbyBtn(t) {
  let b = document.getElementById("p2lob");
  if (!b) {
    b = el("button", "ib", "Лобби"); b.id = "p2lob";
    b.style.cssText = "position:absolute;left:6px;top:4px;z-index:9;width:auto;min-width:64px;height:36px;padding:0 10px;font:700 12px system-ui,sans-serif";
    b.onclick = () => { const tid = live && live.tour && live.tour.fee ? live.tour.fee : "test"; location.href = location.pathname.replace(/[^/]*$/, "") + "mtt.html?tid=" + tid + location.hash; };
    const st = $("p2stage"); st.style.position = "relative"; st.append(b);
  }
  b.hidden = !(t && t.mtt);
  $("p2").toggleAttribute("data-tour", Boolean(t && t.mtt));
}
function drawTop(v) {
  const t = v.tour, info = $("p2info"); info.replaceChildren();
  const sb = t ? t.sb : v.sb, bb = t ? t.bb : v.bb, ante = (t && t.ante) || v.ante || 0;
  info.append(el("div", "i1", "NLH ~ " + n(sb) + "/" + n(bb) + " (A:" + n(ante) + ")"));
  if (t) {
    lvNext = t.next; lvAt = Date.now();
    const nx = el("div", "i2"); nx.id = "p2next"; nx.dataset.nb = t.nextBb ? n(t.nextSb) + "/" + n(t.nextBb) + " (A:" + n(t.nextAnte || 0) + ") " : ""; info.append(nx);
    info.append(el("div", "i3", "Осталось " + t.left + " из " + t.total));
  }
  if (t && t.mtt && t.mtt.break > 0) { const s = Math.ceil(t.mtt.break / 1000); info.append(el("div", "i2", "ПЕРЕРЫВ " + String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"))); }
  lobbyBtn(t);
  const sit = $("p2away"); sit.hidden = false; sit.innerHTML = IC.moon; sit.title = v.sit ? "Я вернулся" : "Away"; sit.classList.toggle("away", Boolean(v.sit));
  if (v.sit) sit.insertAdjacentHTML("beforeend", "<i>вернуться</i>");
  $("p2opt").innerHTML = IC.gear; $("p2log0").innerHTML = IC.log;
}
let lastTick = -1;
function tick() {
  if (!on || !live) return;
  const nx = $("p2next");
  if (nx && live.tour) {
    if (live.tour.next > 0) { const s = Math.max(0, Math.ceil((lvNext - (Date.now() - lvAt)) / 1000)); nx.textContent = "СЛЕД. БЛАЙНД " + (nx.dataset.nb || "") + "через " + String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); }
    else nx.textContent = "ПОСЛЕДНИЙ УРОВЕНЬ";
  }
  const bar = document.querySelector("#p2seats .pl.turn .tm s");
  if (bar) { const rest = Math.max(0, left - (Date.now() - leftAt)), f = Math.min(1, rest / turnTotal); bar.style.width = (f * 100) + "%"; bar.parentNode.classList.toggle("low", rest < 5000); }
  const myt = $("p2clock"), h = live.hand;
  if (myt) {
    if (h && h.toAct === live.seat && !h.result && cur.mode === "mine") {
      const s = Math.max(0, Math.ceil((left - (Date.now() - leftAt)) / 1000));
      myt.textContent = s + " с" + (h.usingBank ? " · банк" : ""); myt.classList.toggle("low", s <= 5);
      if (s <= 5 && s > 0 && s !== lastTick) play("tick");
      lastTick = s;
    } else { myt.textContent = ""; lastTick = -1; }
  }
}
setInterval(tick, 200);

function drawLog() {
  const box = $("p2log"); box.hidden = !logOpen;
  if (!logOpen) return;
  box.replaceChildren();
  const hd = el("div", "lh"); hd.append(el("b", "", "Журнал раздачи"), (() => { const x = el("button", "tb", "✕"); x.onclick = () => { logOpen = false; drawLog(); }; return x; })());
  const body = el("div", "lb");
  const rp = el("button", "tb", "Последняя раздача"); rp.onclick = replay; hd.insertBefore(rp, hd.lastChild);
  const lines = live && live.hand && live.hand.history && live.hand.history.length ? live.hand.history : logLines;
  lines.slice(-120).forEach(l => body.append(el("p", /^Раздача/.test(l) || /^Вскрытие/.test(l) ? "hd" : "", l)));
  box.append(hd, body); body.scrollTop = body.scrollHeight;
}

// ── звуки: настоящие CC0 (Kenney Casino Audio, docs/sounds-license.md); первый звук только после касания ──
const SND = ["deal", "flop", "board", "check", "call", "bet", "raise", "allin", "fold", "win", "turn", "click", "tick", "show"];
const EVS = {deal: "deal", blind: "call", check: "check", call: "call", bet: "bet", raise: "raise", allin: "allin", fold: "fold", flop: "flop", turn: "board", river: "board", win: "win", show: "show"};
let actx = null, gainN = null, bufs = {}, lastEv = -1, wasMy = false;
function unlockAudio() {
  if (actx) { if (actx.state === "suspended") actx.resume(); return; }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)(); gainN = actx.createGain(); gainN.connect(actx.destination);
    if (actx.state === "suspended") actx.resume();
    SND.forEach(k => fetch(new URL("p2/snd/" + k + ".mp3", import.meta.url)).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => actx.decodeAudioData(b, ok, no))).then(buf => { bufs[k] = buf; }).catch(() => {}));
  } catch (e) { actx = null; }
}
["pointerdown", "touchend", "keydown", "click"].forEach(ev => addEventListener(ev, unlockAudio, {capture: true, passive: true}));
function play(k, delay = 0) {
  if (!S.snd || !actx || !bufs[k] || document.hidden) return;
  try { gainN.gain.value = Math.max(0, Math.min(1, S.vol)); const src = actx.createBufferSource(); src.buffer = bufs[k]; src.connect(gainN); src.start(actx.currentTime + delay); } catch (e) {}
}
function sounds(v, h) {
  if (!h) return;
  const ev = h.events || [], mx = ev.reduce((a, e) => Math.max(a, e.id), -1);
  if (lastEv < 0) lastEv = mx; else { ev.filter(e => e.id > lastEv).slice(0, 5).forEach((e, i) => EVS[e.t] && play(EVS[e.t], i * .14)); lastEv = Math.max(lastEv, mx); }
  const my = Boolean(h.myTurn); if (my && !wasMy) play("turn", .3); wasMy = my;
}

// ── панель действий: раскладка НЕПОДВИЖНА (docs/poker-research.md R14–R31, API: docs/poker-api.md) ──
// Все элементы создаются один раз в index.html. Меняются только подписи, disabled и состояние — размеры и места никогда.
const LAB = {"1/3": "⅓", "1/2": "½", "2/3": "⅔", "3/4": "¾", pot: "Банк"};
let lock = 0, cur = {mode: "none", key: ""}, sentUntil = 0, amtReset = false;
// Упрощённая панель (Олег): Фолд / Колл(Чек) / Рейз и три ставки на тех же местах: ×2, ×3, Ва-банк. Ползунка и пред-действий нет.
function simplePz(v, h, M) {
  const m = v.seats[v.seat], bb = v.tour ? v.tour.bb : v.bb, unit = (m.bet + M.toCall) > 0 ? m.bet + M.toCall : bb, out = new Array(6).fill(null), used = new Set();
  const cl = x => Math.max(M.minTo, Math.min(M.maxTo, Math.round(x)));
  [[0, "×2", 2 * unit], [1, "×3", 3 * unit]].forEach(([i, lab, t]) => { t = cl(t); if (t < M.maxTo && !used.has(t)) { used.add(t); out[i] = [lab, t]; } });
  out[2] = ["Ва-банк", M.maxTo, "all"];
  return out;
}
function presets6(v, h, M) {                    // ровно 6 мест: Мин, 4 средних, Ва-банк; пустое место остаётся неактивной кнопкой
  const m = v.seats[v.seat], bb = v.tour ? v.tour.bb : v.bb, out = new Array(6).fill(null);
  const cl = x => Math.max(M.minTo, Math.min(M.maxTo, Math.round(x)));
  const used = new Set();
  const put = (i, lab, to) => { to = cl(to); if (used.has(to)) return; used.add(to); out[i] = [lab, to]; };
  put(0, "Мин", M.minTo);
  if (h.street === "preflop" || !h.board.length) {
    const lvl = m.bet + M.toCall;
    [[1, 2.5, "2,5 BB"], [2, 3, "3 BB"], [3, 4, "4 BB"]].forEach(([i, k, lab]) => put(i, lab, k * bb));
    if (M.toCall > 0 && lvl > bb) put(4, "3× рейз", 3 * lvl);
  } else {
    const by = {}; (h.presets || []).forEach(q => by[q.key] = q.to);
    [[1, "1/3"], [2, "1/2"], [3, "2/3"], [4, "pot"]].forEach(([i, k]) => by[k] != null && put(i, LAB[k], by[k]));
  }
  out[5] = ["Ва-банк", M.maxTo, "all"];
  return out;
}
const IDLE_PZ = ["Мин", "⅓", "½", "⅔", "Банк", "Ва-банк"], PRE_PZ = ["Мин", "2,5 BB", "3 BB", "4 BB", "3× рейз", "Ва-банк"];
function model(v, h) {
  const m = v.seats[v.seat];
  if (v.sit && !(h && h.result)) return {mode: "out", msg: "Ты отсиживаешься · нажми «Я вернулся»"};
  if (!h) return {mode: "none", msg: "Ждём следующую раздачу"};
  if (h.runout && !h.result) return {mode: "none", msg: v.seats.some(s => s && s.allin) ? "Ва-банк · открываем карты" : "Вскрытие карт"};
  if (h.result) {
    const r = h.result, nm = k => (v.seats[k] || {}).name || "игрок";
    const parts = r.winners.slice().sort((a, b) => (b.seat === v.seat) - (a.seat === v.seat)).map(x => {
      const sh = r.shown.find(z => z.seat === x.seat);
      const lab = sh && sh.cards && sh.cards.every(Boolean) ? shortName(evaluate(sh.cards.concat(h.board).map(parse))) : sh ? sh.name : "";
      return (x.seat === v.seat ? "Ты забираешь " : nm(x.seat) + " забирает ") + n(x.amt) + (lab ? " · " + lab : "");
    });
    return {mode: "result", canShow: Boolean(h.canShow), canRabbit: Boolean(h.canRabbit), msg: parts.join("  |  "), sub: r.uncalled && r.uncalled.amt ? "вернулось " + n(r.uncalled.amt) : "", mine: r.winners.some(w => w.seat === v.seat)};
  }
  if (!m || m.folded || m.allin || m.skip) return {mode: "out", msg: m && m.folded ? "Сброс · ждём конец раздачи" : m && m.allin ? "Ва-банк · ждём вскрытие" : "Сядешь со следующей раздачи"};
  const toCall = h.toCall != null ? h.toCall : h.need, canCheck = h.canCheck != null ? h.canCheck : toCall <= 0;
  let minTo = h.minTo != null ? h.minTo : m.bet + toCall + h.min; minTo = Math.max(minTo, m.bet + toCall + 1);
  const maxTo = Math.max(minTo, h.maxTo != null ? h.maxTo : m.bet + toCall + h.max);
  const canRaise = (h.canRaise != null ? h.canRaise : h.max > 0) && maxTo > m.bet;
  const allCall = !canCheck && toCall >= m.stack;
  const M = {mode: h.toAct === v.seat ? "mine" : "idle", toCall, canCheck, minTo, maxTo, canRaise: canRaise && !allCall, allCall, m, h, street: h.street, why: allCall ? undefined : h.why};
  // ставка по умолчанию: никто ещё не ставил — один большой блайнд; ставка есть — минимальный разрешённый рейз
  M.def = h.bet > 0 ? minTo : Math.max(minTo, Math.min(maxTo, (v.tour ? v.tour.bb : v.bb)));
  if (M.mode === "mine" && Date.now() < sentUntil) return {mode: "sent", msg: "Ход отправлен…"};
  M.pz = presets6(v, h, M);
  return M;
}
const setB = (b, t, dis) => { if (b.textContent !== t) b.textContent = t; if (b.disabled !== dis) b.disabled = dis; };
// 23.12: строка под столом помещается целиком — главное (кто, сколько, комбинация) в первой строке, «вернулось» мелко второй; не влезает — мельчаем
let msgKey = "";
function putMsg(box, main, sub) {
  const key = main + "|" + sub + "|" + box.clientWidth;
  if (key === msgKey) return;
  msgKey = key;
  const a = el("span", "m1", main), b = el("span", "m2", sub);
  b.hidden = !sub; box.style.removeProperty("--ms"); box.classList.remove("cut"); box.replaceChildren(a, b); box.title = sub ? main + " · " + sub : main;
  if (!box.clientHeight) { msgKey = ""; return; }
  const over = () => box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1;
  for (let s = 13; over() && s > 10; ) { s -= .5; box.style.setProperty("--ms", s + "px"); }
  if (over() && sub) { b.hidden = true; }
  if (over()) box.classList.add("cut"); else box.classList.remove("cut");
}
function renderPanel(v, h) {
  const M = model(v, h), bf = $("p2bf"), bc = $("p2bc"), br = $("p2br"), rg = $("p2rg"), amt = $("p2amt"), mn = $("p2mn"), pl = $("p2pl"), strip = $("p2strip"), msg = $("p2msg");
  const live2 = M.mode === "mine" || M.mode === "idle";
  const simple = $("p2").dataset.panel === "simple";
  if (simple && M.pz) M.pz = simplePz(live, h, M);
  const key = M.mode + "|" + (live2 ? [M.street, M.toCall, M.minTo, M.maxTo, M.canRaise, M.canCheck, h.toAct].join("|") : M.mode === "result" ? [M.canShow, M.canRabbit].join("|") : "");
  // на каждый новый ход и каждую улицу сумма сбрасывается на значение по умолчанию, прежняя не «прилипает»
  const turnId = h ? h.id + ":" + h.turnNo + ":" + h.street : "";
  const fresh = M.mode !== "mine" || acts.turn !== turnId;
  if (fresh) {
    if (document.activeElement === amt) { amtReset = true; amt.blur(); amtReset = false; }   // снятие фокуса шлёт change с набранной суммой — не принимаем её
    acts.x = 0; acts.turn = M.mode === "mine" ? turnId : "";
    document.querySelectorAll("#p2 .dlg").forEach(d => d.remove());   // ход кончился или сменился — старое подтверждение не должно сработать на следующем
  }
  if (key !== cur.key) { if (simple) acts.x = 0; lock = Date.now() + 350; [bf, bc, br].forEach(b => b.classList.add("lk")); setTimeout(() => [bf, bc, br].forEach(b => b.classList.remove("lk")), 350); }   // R30: защита от мисклика
  M.key = key; cur = M;
  afterBtns(M);
  // пред-действия: всегда 3 места
  if (M.mode === "idle" && pre && pre.id === "call" && pre.n !== M.toCall) pre = null;   // R19
  if (!live2) pre = M.mode === "out" || M.mode === "sent" ? pre : null;
  const pb = [...strip.querySelectorAll(".pre")];
  const allow = M.mode === "idle" || M.mode === "mine";
  const pcall = live2 && M.toCall > 0 && !M.allCall;
  const lab = ["Чек/фолд", pcall ? "Колл " + n(M.toCall) : "Колл", innerWidth <= 400 ? "Любой" : "Любой колл"];
  pb.forEach((b, i) => { const id = ["cf", "call", "any"][i]; if (b.textContent !== lab[i]) b.textContent = lab[i];
    b.disabled = M.mode !== "idle" || (id === "call" && !pcall) || (id === "any" && M.allCall); b.classList.toggle("on", Boolean(pre && pre.id === id) && allow); });
  const showMsg = !live2;
  strip.classList.toggle("msg", showMsg); msg.classList.toggle("win", M.mode === "result" && M.mine);
  putMsg(msg, showMsg ? M.msg || "" : "", showMsg ? M.sub || "" : "");
  // кнопки и ползунок
  br.removeAttribute("data-why");
  if (M.mode === "result") {                                    // кнопки хода стоят на месте и выключены; «Показать карты» — выше, в зоне ставок
    setB(bf, "Фолд", true); setB(bc, "Чек", true); setB(br, "Рейз", true); br.classList.remove("allin");
  } else if (live2) {
    const mine = M.mode === "mine";
    setB(bf, "Фолд", !mine);
    setB(bc, M.canCheck ? "Чек" : M.allCall ? "Ва-банк " + n(M.m.stack) : "Колл " + n(M.toCall), !mine);
    if (M.canRaise) {
      if (!acts.x || acts.x < M.minTo || acts.x > M.maxTo) acts.x = M.def;
      const all = acts.x >= M.maxTo;
      setB(br, all ? "Ва-банк " + n(M.maxTo) : (M.canCheck ? "Бет " : "Рейз до ") + n(acts.x), !mine);
      br.classList.toggle("allin", all);
    } else {
      setB(br, M.why ? "Рейз закрыт" : "Рейз", true); br.classList.remove("allin");
      if (M.why) br.dataset.why = M.why === "short" ? "неполный олл-ин" : "отвечать некому";
    }
  } else {
    setB(bf, "Фолд", true); setB(bc, "Чек", true); setB(br, "Рейз", true); br.classList.remove("allin");
  }
  const sl = M.mode === "mine" && M.canRaise;
  const pzs = [...$("p2presets").children];
  pzs.forEach((b, i) => { const q = M.pz && M.pz[i]; const pf = M.street === "preflop" || (M.h && !M.h.board.length); const t = q ? q[0] : simple ? ["×2", "×3", "Ва-банк", "", "", ""][i] : (pf && live2 ? PRE_PZ[i] : IDLE_PZ[i]); if (b.textContent !== t) b.textContent = t; b.disabled = !sl || !q; b.classList.toggle("all", simple ? i === 2 : i === 5); b.classList.toggle("sel", simple && Boolean(q) && q[1] === acts.x); });
  if (sl) {
    if (rg.min != M.minTo) rg.min = M.minTo; if (rg.max != M.maxTo) rg.max = M.maxTo;
    if (+rg.value !== acts.x) rg.value = acts.x;
    if (fresh || document.activeElement !== amt) amt.value = acts.x;
  } else { if (rg.max != 100) { rg.min = 0; rg.max = 100; } rg.value = 0; amt.value = ""; }
  [rg, amt, mn, pl].forEach(e => { if (e.disabled === sl) e.disabled = !sl; });
  // пред-действие сработало: ход мой
  if (M.mode === "mine" && pre && preSent !== key) {
    const a = pre.id === "cf" ? (M.canCheck ? "check" : "fold") : pre.id === "call" ? (pre.n === M.toCall ? (M.canCheck ? "check" : "call") : "") : (M.canCheck ? "check" : M.allCall ? "" : "call");
    pre = null;
    if (a) { preSent = key; msg.replaceChildren(el("span", "", "Автоход: " + ({fold: "фолд", check: "чек", call: "колл"})[a])); strip.classList.add("msg"); sentUntil = Date.now() + 1500; setTimeout(() => link && link.send({act: a}), 150); setTimeout(draw, 1600); }
  }
  // автопоказ при победе без вскрытия
  if (M.mode === "result" && M.canShow && S.autoShow) { const k = JSON.stringify(h.result.winners) + h.board.join(); if (autoShown !== k) { autoShown = k; link && link.post("show", {cards: "all"}); } }
}
// после раздачи: «Показать карты» и «Что было бы дальше» — в зоне ставок (она в этот момент выключена), НЕ на месте Фолд / Колл / Рейз
let afterLock = 0;
function afterBtns(M) {
  const box = $("p2after"); if (!box) return;
  const on2 = M.mode === "result" && (M.canShow || M.canRabbit);
  if (on2 && box.hidden) { afterLock = Date.now() + 400; }
  box.hidden = !on2;
  $("p2sizer").classList.toggle("after", on2);
  if (!on2) return;
  box.querySelectorAll("[data-show]").forEach(b => b.disabled = !M.canShow);
  $("p2rab").disabled = !M.canRabbit;
}
function buildAfter() {
  const box = el("div"); box.id = "p2after"; box.hidden = true;
  const row = el("div", "ar");
  [["0", "1-ю", "Показать только первую карту"], ["all", "Показать карты", ""], ["1", "2-ю", "Показать только вторую карту"]].forEach(([k, t, tip]) => {
    const b = el("button", "af", t); b.dataset.show = k; if (tip) b.title = tip;
    b.onclick = () => { if (Date.now() < afterLock || cur.mode !== "result") return; b.disabled = true; link && link.post("show", {cards: k === "all" ? "all" : [+k]}); buzz("light"); };
    row.append(b);
  });
  const rb = el("button", "af", "Что было бы дальше"); rb.id = "p2rab";
  rb.onclick = () => { if (Date.now() < afterLock || cur.mode !== "result") return; rb.disabled = true; link && link.post("rabbit", {}); buzz("light"); };
  box.append(row, rb); $("p2sizer").append(box);
}
// банк уезжает к победителю
function flyPot(v) {
  if (S.anim === "off") return;
  const tab = $("p2tab"), pot = document.querySelector("#p2pot .potmain");
  if (!tab || !pot || !v.hand || !v.hand.result) return;
  const t = tab.getBoundingClientRect(), a = pot.getBoundingClientRect();
  v.hand.result.winners.forEach(w => {
    const pl = document.querySelector('#p2seats .pl[data-seat="' + w.seat + '"] .plate'); if (!pl) return;
    const b = pl.getBoundingClientRect();
    for (let k = 0; k < 5; k++) {
      const c = el("span", "ch pot fly"); c.style.left = (a.left - t.left + 4) + "px"; c.style.top = (a.top - t.top) + "px";
      tab.append(c);
      setTimeout(() => { c.style.transform = "translate(" + (b.left + b.width / 2 - a.left - 4) + "px," + (b.top - a.top) + "px)"; c.style.opacity = ".2"; }, 60 + k * 90);
      setTimeout(() => c.remove(), 1100 + k * 90);
    }
  });
}

// «Фишки закончились»: окно поверх стола (панель действий не двигается, кнопки окна заблокированы первые 0,8 с — защита от мисклика).
// Кэш-стол: докупить (сумма и баланс) / встать, без ответа 25 с сервер сам поднимает из-за стола. MTT-ребай: условия ребая / встать.
let brokeKey = "", brokeTimer = 0, addonSkip = false;
function brokeBox(v) {
  const old = document.getElementById("p2broke");
  let o = null;
  const t = v.tour && v.tour.mtt && v.tour.mtt.rebuy;
  const ad = v.tour && v.tour.mtt && v.tour.mtt.addon;
  if (!ad || !ad.open) addonSkip = false;
  if (v.broke) o = {key: "c" + v.code, left: v.broke.left, total: v.broke.total,
    sub: v.broke.src === "gold" ? "Докупить " + n(v.broke.amt) + " из баланса Голд" + (v.broke.gift ? " (на счёте мало — начислим бесплатно " + n(v.broke.gift) + ")" : " (на счёте " + n(v.broke.bal) + ")") : "Докупить " + n(v.broke.amt) + " фишек (бесплатные фишки стола)",
    ok: "Докупить " + n(v.broke.amt), yes: () => link && link.post("rebuy", {}), no: () => net.leave()};
  else if (t && t.offer && t.open) { const cnt = [1, 2].filter(c => c <= (t.maxCount || 1)); o = {key: "m" + v.code, left: t.offer.left, total: Math.max(t.offer.left, 20000),
    noText: "Отказаться", sub: "Ребай: " + n(t.cost) + (v.tour.mtt && t.cost ? " за " + n(t.chips) + " фишек" : "") + " · использовано " + t.used + (t.limit >= 999 ? "" : " из " + t.limit),
    ok: "Ребай · " + n(t.cost), cd: l => "Без ответа через " + l + " с — вылетишь из турнира", yes: () => doMtt("rebuy", {count: 1}), no: () => doMtt("decline", {}), two: cnt.includes(2) ? () => doMtt("rebuy", {count: 2}) : null}; }
  else if (ad && ad.open && !addonSkip) o = {key: "a" + v.code, left: ad.left, total: Math.max(ad.left, 20000), title: "Перерыв: аддон",
    sub: "+" + n(ad.chips) + " фишек за " + n(ad.cost) + " CROWN, один раз за турнир", ok: "Аддон · " + n(ad.cost), noText: "Не сейчас", cd: l => "Перерыв закончится через " + l + " с",
    yes: () => { addonSkip = true; doMtt("addon", {}); }, no: () => { addonSkip = true; }};
  if (!o) { if (old) old.remove(); brokeKey = ""; clearInterval(brokeTimer); return; }
  const until = Date.now() + o.left;
  if (old && brokeKey === o.key) { old.dataset.until = until; return; }
  if (old) old.remove();
  brokeKey = o.key;
  const w = el("div", "dlg"), box = el("div", "dbox"), r = el("div", "drow"), cd = el("span", "bcd");
  w.id = "p2broke"; w.dataset.until = until;
  const b1 = el("button", "b main", o.ok), b2 = el("button", "b ghost", o.noText || "Встать из-за стола");
  const lock = Date.now() + 800; [b1, b2].forEach(b => b.disabled = true); setTimeout(() => [b1, b2].forEach(b => b.disabled = false), 800);
  const done = f => () => { w.remove(); brokeKey = ""; clearInterval(brokeTimer); f(); };
  b1.onclick = done(o.yes); b2.onclick = done(o.no);
  r.append(b2, b1); box.append(el("b", "", o.title || "Фишки закончились"), el("span", "", o.sub), cd);
  if (o.two) { const b3 = el("button", "b main", "Двойной ребай ×2"); b3.disabled = true; setTimeout(() => b3.disabled = false, 800); b3.onclick = done(o.two); box.append(b3); }
  box.append(r); w.append(box); $("p2").append(w); buzz("warning");
  const tick = () => { const l = Math.max(0, Math.ceil((Number(w.dataset.until) - Date.now()) / 1000)); cd.textContent = o.cd ? o.cd(l) : "Без ответа через " + l + " с — встанешь из-за стола"; };
  tick(); clearInterval(brokeTimer); brokeTimer = setInterval(() => { if (!document.body.contains(w)) return clearInterval(brokeTimer); tick(); }, 500);
}
async function doMtt(path, body) {
  const t = live && live.tour; const tid = t && t.fee ? t.fee : "test";
  const tg = window.Telegram && window.Telegram.WebApp;
  let j = null;
  try {
    const r = await fetch("/api/sat/mtt/" + path, {method: "POST", headers: {"Content-Type": "application/json", "X-Tg-Init": (tg && tg.initData) || "", "X-Guest": localStorage.getItem("cc_guest") || ""}, body: JSON.stringify({...body, tid})});
    j = await r.json();
  } catch (e) { j = {error: "net"}; }
  if (j && j.error) {
    const ERR = {no_money: "Не хватает CROWN на балансе", rebuy_closed: "Период ребаев закончился", rebuy_stack: "Ребай — только если стек не больше стартового", addon_closed: "Аддон только в перерыве", addon_taken: "Аддон уже взят", net: "Нет связи с сервером"};
    const box = $("toast"); if (box) { box.textContent = ERR[j.error] || "Не получилось: " + j.error; box.hidden = false; setTimeout(() => { box.hidden = true; }, 4500); }
  }
}
function dialog(text, sub, ok, okCls, no, onOk, onNo) {
  const w = el("div", "dlg"), box = el("div", "dbox");
  box.append(el("b", "", text), el("span", "", sub));
  const r = el("div", "drow"), b1 = el("button", "b " + okCls, ok), b2 = el("button", "b ghost", no);
  b1.onclick = () => { w.remove(); onOk(); }; b2.onclick = () => { w.remove(); onNo && onNo(); };
  r.append(b2, b1); box.append(r); w.append(box); $("p2").append(w);
  buzz("warning");
}
const dlgOpen = () => Boolean(document.querySelector("#p2 .dlg"));
function send(a) { if (dlgOpen()) return; sentUntil = Date.now() + 1500; setTimeout(draw, 1600); link && link.send(a); renderPanel(live, live.hand); }
function press(w) {
  if (Date.now() < lock || dlgOpen()) return;
  const M = cur;
  if (M.mode !== "mine") return;
  if (w === "f") M.canCheck ? dialog("Можно бесплатно сделать чек", "Сбросить карты всё равно?", "Чек", "main", "Сбросить", () => send({act: "check"}), () => send({act: "fold", force: true})) : send({act: "fold"});
  else if (w === "c") { const go = () => send({act: M.canCheck ? "check" : "call"}); M.allCall ? dialog("Ва-банк " + n(M.m.stack) + " фишек?", "Это весь твой стол", "Да, ва-банк", "danger", "Отмена", go) : go(); }
  else if (M.canRaise) {
    const go = () => send(acts.x >= M.maxTo ? {act: "allin"} : {act: M.canCheck ? "bet" : "raise", to: acts.x});
    acts.x >= M.maxTo ? dialog("Ва-банк " + n(M.maxTo) + " фишек?", "Это весь твой стек", "Да, ва-банк", "danger", "Отмена", go) : go();
  }
}
function setX(x) {
  const M = cur; if (M.mode !== "mine" || !M.canRaise) return;
  const c0 = Math.round(x) || M.minTo; acts.x = Math.max(M.minTo, Math.min(M.maxTo, c0)); renderPanel(live, live.hand);
}
addEventListener("keydown", e => {
  const tg0 = e.target || {};
  if (!on || !live || dlgOpen() || tg0.tagName === "TEXTAREA" || (tg0.tagName === "INPUT" && tg0.type !== "range")) return;
  const k = e.key.toLowerCase();
  if (cur.mode === "mine") {
    if (k === "f") press("f"); else if (k === "c") press("c"); else if (k === "r" || k === "enter") press("r");
    else if (/^[1-5]$/.test(k)) { const b = document.querySelectorAll("#p2presets .pz")[+k - 1]; b && !b.disabled && b.click(); }
  }
});
// ── ожидание (стол человека до старта) ─────────────────────────────────────
function waiting(v) {
  const gold = v.money === "gold" || v.money === "crown";
  $("p2wInfo").textContent = "Блайнды " + v.sb + "/" + v.bb + (gold ? (v.money === "crown" ? " CROWN" : " Голд") : " · у каждого " + n(v.buyin) + " фишек");
  const list = $("p2wSeats"); list.replaceChildren();
  v.seats.forEach(s => list.append(el("span", s ? "taken" : "", s ? s.name + nftText(s.nft) + (s.bot ? " · бот" : "") : "свободно")));
  const sat = v.seats.filter(Boolean).length;
  $("p2wCode").textContent = "Код стола: " + v.code + " · за столом " + sat + " из 6";
  for (const id of ["p2wStart", "p2wBots", "p2wAdd"]) $(id).hidden = !v.host;
  $("p2wStart").disabled = sat < 2; $("p2wAdd").disabled = sat >= 6;
  $("p2wLock").hidden = !v.host || v.solo;
  $("p2wLock").textContent = v.open ? "Стол открыт — закрыть" : "Стол закрыт — открыть";
  $("p2wHint").textContent = v.host ? (sat < 2 ? "Ждите, пока кто-нибудь сядет по ссылке, или начните с ботами (бесплатно, на фишках)." : "Все собрались? Начинайте.") : "Игру начнёт хозяин стола.";
}

// ── опции ──────────────────────────────────────────────────────────────────
function drawSet() {
  const box = $("p2set"); box.hidden = !setOpen;
  if (!setOpen) return;
  const keep = box.querySelector(".sb2"), top = keep ? keep.scrollTop : 0;
  box.replaceChildren();
  const hd = el("div", "sh"); hd.append(el("span", "", "Опции"), (() => { const x = el("button", "tb", "Готово"); x.onclick = () => { setOpen = false; drawSet(); }; return x; })());
  const body = el("div", "sb2");
  const upd = () => { saveS(); applyS(); draw(); };
  const seg = (key, opts) => { const g = el("div", "seg"); opts.forEach(([val, lab]) => { const b = el("button", S[key] === val ? "on" : "", lab); b.onclick = () => { S[key] = val; upd(); }; g.append(b); }); return g; };
  const tg = key => { const b = el("button", "tg" + (S[key] ? " on" : ""), S[key] ? "вкл" : "выкл"); b.onclick = () => { S[key] = !S[key]; upd(); if (key === "snd" && S.snd) { unlockAudio(); play("check"); } }; return b; };
  const row = (lab, ctl) => { const r = el("div", "row"); r.append(el("span", "", lab), ctl); body.append(r); };
  const h4 = t => body.append(el("h4", "", t));
  h4("Внешний вид");
  const C = cfgC(), mineNow = Boolean(cur && cur.mode === "mine");
  const segC = (key, opts, lock) => { const g = el("div", "seg"), v0 = eff(key), can = C.allow[key] && !lock, list = C[key + "s"];
    opts.filter(o => !list || list.includes(o[0])).forEach(([val, lab]) => { const b = el("button", v0 === val ? "on" : "", lab); b.disabled = !can; b.onclick = () => { S[key] = val; upd(); }; g.append(b); }); return g; };
  row("Оформление", segC("design", [["std", "Стандартный"], ["skin", "Скин"]]));
  if (eff("design") !== "skin") row("Стиль", seg("theme", [["std", "Стандарт"], ["crown", "Crown"]]));
  const sw = el("div", "seg"); [["green", "#1f7a4d"], ["blue", "#2a62a0"], ["red", "#8f2b36"], ["dark", "#323a42"]].forEach(([k, c]) => { const b = el("button", "sw" + (S.felt === k ? " on" : "")); b.style.background = c; b.title = k; b.onclick = () => { S.felt = k; upd(); }; sw.append(b); });
  row("Цвет сукна", sw);
  row("Рубашка", segC("back", [["auto", "Как в оформлении"], ["blue", "Синяя"], ["red", "Красная"], ["crown", "Корона"]]));
  row("Колода", segC("deck", [["auto", "Как в оформлении"], ["classic", "2 цвета"], ["four", "4 цвета"], ["tavern", "Таверна"]]));
  h4("Панель ходов");
  row("Панель", segC("panel", [["pro", "Профессиональная"], ["simple", "Упрощённая"]], mineNow));
  if (mineNow) body.append(el("p", "hint", "Панель меняется между ходами, не во время твоего хода"));
  if (!C.allow.design || !C.allow.panel || !C.allow.deck || !C.allow.back) body.append(el("p", "hint", "Часть настроек задана администратором"));
  if (P2ADM.includes(tgIdNow())) {
    h4("Админка: для всех игроков");
    const ab = el("div"); body.append(ab);
    import("./p2admin.js?v=1").then(m => m.mount(ab, {cfg: CFG, save: cfgSave})).catch(() => ab.append(el("p", "hint", "Не загрузилась админка")));
  }
  row("Крупные индексы карт", tg("big"));
  row("Аватары игроков", tg("avatars"));
  h4("Игра");
  row("Стеки", seg("bb", [[false, "фишки"], [true, "в BB"]]));
  row("Скорость анимаций", seg("anim", [["normal", "обычная"], ["fast", "быстрая"], ["off", "выкл"]]));
  row("Подсказка комбинации", tg("hint"));
  row("Автопоказ карт при победе", tg("autoShow"));
  h4("Звук и отклик");
  row("Звук", tg("snd"));
  const vol = el("input"); vol.type = "range"; vol.min = 0; vol.max = 100; vol.value = Math.round(S.vol * 100);
  vol.oninput = () => { S.vol = vol.value / 100; saveS(); }; vol.onchange = () => { unlockAudio(); play("call"); };
  row("Громкость", vol);
  row("Вибрация", tg("vibro"));
  if (document.getElementById("ccFsBtn")) { const f = el("button", "act", "На весь экран / свернуть"); f.onclick = () => { setOpen = false; drawSet(); document.getElementById("ccFsBtn").click(); }; row("Окно", f); }
  box.append(hd, body); body.scrollTop = top;
}

// ── итог раздачи / ожидание ────────────────────────────────────────────────
function draw() {
  const v = live; if (!v || !on) return;
  $("p2").hidden = false; applyS(); reactIn(v);
  $("p2").classList.toggle("wide", isWide());
  $("p2wait").hidden = !v.waiting; $("p2stage").hidden = v.waiting;
  if (v.waiting) { waiting(v); return; }
  const h = v.hand;
  $("p2").dataset.n = Math.min(8, Math.max(2, v.seats.filter(Boolean).length));
  if (h) {
    const k = h.toAct + "|" + h.street + "|" + (h.toCall != null ? h.toCall : h.need);
    left = h.left; leftAt = Date.now();
    if (k !== turnKey) { turnKey = k; turnTotal = Math.max(1000, h.left); }
    if (h.turnTotal) turnTotal = h.turnTotal;
    feedLog(h);
  }
  showdownBest(v, h); sounds(v, h);
  drawTop(v);
  const tab = $("p2tab");
  const fit = () => { for (const k of [1, .93, .86, .8, .74, .68, .62]) { tab.style.setProperty("--k", k); drawBoard(v, h); const bd0 = drawSeats(v, h); window.__fit = [k, bd0]; if (!bd0) break; } };
  fit();
  renderPanel(v, h);
  drawLog(); drawSet(); brokeBox(v);
  const st = $("status"); if (st) st.textContent = "";
}
addEventListener("resize", () => draw());
addEventListener("orientationchange", () => setTimeout(draw, 200));
try { const w = window.Telegram.WebApp; w.onEvent("viewportChanged", () => draw()); } catch (e) {}

export const poker2 = {
  title: "poker",
  root: "p2",
  noUndo: true, noLevel: true,
  async open() { on = true; draw(); if (!await net.bots(8)) { on = false; net.home(); } },
  close() { try { window.Telegram.WebApp.disableClosingConfirmation(); } catch (e) {} on = false; live = null; link = null; acts = {x: 0, turn: ""}; pre = null; logLines = []; seen.clear(); $("restart").hidden = false; },
  draw,
  restart() { net.rematch(); },
  pvp: {
    open(v, send) { try { window.Telegram.WebApp.enableClosingConfirmation(); } catch (e) {} link = send; live = v; rxLast = -1; on = true; acts = {x: 0}; logLines = []; seen.clear(); bind(); draw(); },
    view(v) {
      const now = Date.now(), had = live && live.hand && live.hand.result, has = v.hand && v.hand.result;
      if (had && !has && now < holdUntil) { pending = v; clearTimeout(holdTimer); holdTimer = setTimeout(() => { if (pending) { live = pending; pending = null; draw(); } }, holdUntil - now); return; }
      if (has && !had) { holdUntil = now + (v.tour ? 2500 : 5000); buzz(v.hand.result.winners.some(w => w.seat === v.seat) ? "win" : "soft"); }
      if (!has && had) { pre = null; preSent = ""; }
      pending = null; live = v; draw();
      if (has && !had) flyPot(v);
    },
  },
  debug: {view: () => live, act: a => link && link.send(a), settings: S},
};


// ── плеер Олега (Радиола, общая с залом) и реакции (11.12.2026) ──────────────
// Музыка по умолчанию выключена; кнопка 🔊 в верхней панели: Радиола (вкл/выкл, станция), громкость музыки, звуки игры и их громкость.
// Реакции: кнопка 😊 в верхней панели, не в панели действий; эмодзи всплывает у аватара на ~2,6 с, видна всем (поле reacts в виде стола).
const EMO = ["\u{1F602}", "\u{1F44D}", "\u{1F62E}", "\u{1F621}", "\u{1F525}", "\u{1F44F}", "\u{1F91D}", "GG", "\u{1F60E}", "\u{1F62D}", "\u{1F914}", "\u{1F4AA}"];
let rxLast = -1, rxCool = 0;
function sndIcon() { const b = $("p2snd"); if (!b) return; b.innerHTML = radio.on || S.snd ? IC.snd : IC.mute; b.classList.toggle("on", radio.on); }
function closePops(except) { ["p2sndp", "p2rxp"].forEach(id => { const p = $(id); if (p && id !== except) p.hidden = true; }); }
function showReact(seat, e) {
  const pl = document.querySelector('#p2seats .pl[data-seat="' + seat + '"] .plate'), tab = $("p2tab"), layer = $("p2rxl");
  if (!pl || !tab || !layer) return;
  const a = pl.getBoundingClientRect(), t = tab.getBoundingClientRect();
  const d = el("div", "rx" + (e === "GG" ? " gg" : ""), e);
  d.style.left = (a.left - t.left + a.width / 2) + "px"; d.style.top = (a.top - t.top + 2) + "px";
  layer.append(d); setTimeout(() => d.remove(), 2800);
}
function reactIn(v) {
  const L = v.reacts || [], mx = L.reduce((m, q) => Math.max(m, q.id), 0);
  if (rxLast < 0) { rxLast = mx; return; }
  if (L.length && mx < rxLast) rxLast = 0;
  L.filter(q => q.id > rxLast).forEach(q => { if (q.seat !== v.seat) showReact(q.seat, q.e); });
  rxLast = Math.max(rxLast, mx);
}
function sendReact(e) {
  const now = Date.now(); if (now < rxCool || !live) return;
  rxCool = now + 2500; showReact(live.seat, e); buzz("light");
  link && link.post("react", {e});
  const rb = $("p2rx"); rb.classList.add("cd"); setTimeout(() => rb.classList.remove("cd"), 2500);
}
function setupExtras() {
  const top = $("p2top"), root = $("p2"); if (!top || $("p2snd")) return;
  const sb = el("button", "ib"); sb.id = "p2snd"; sb.title = "Звук и музыка";
  const rb = el("button", "ib rxb"); rb.id = "p2rx"; rb.title = "Реакции"; rb.textContent = "\u{1F60A}";
  top.prepend(rb); top.prepend(sb);
  // панель звука: плеер Олега целиком (⏻ ◀ станция ▶), громкость музыки, звуки игры
  const sp = el("div", "pop"); sp.id = "p2sndp"; sp.hidden = true;
  const host = el("div", "prow"); sp.append(el("h4", "", "Музыка (Радиола)"), host);
  radio.mount(host);
  const vr = el("input"); vr.type = "range"; vr.min = 0; vr.max = 100; vr.value = Math.round(radio.volume * 100);
  vr.oninput = () => radio.setVolume(vr.value / 100);
  const r1 = el("div", "prow"); r1.append(el("span", "", "Громкость музыки"), vr);
  const gt = el("button", "tg"), gv = el("input"); gv.type = "range"; gv.min = 0; gv.max = 100;
  const paintG = () => { gt.textContent = S.snd ? "вкл" : "выкл"; gt.classList.toggle("on", S.snd); gv.value = Math.round(S.vol * 100); };
  gt.onclick = () => { S.snd = !S.snd; saveS(); paintG(); sndIcon(); if (S.snd) { unlockAudio(); play("check"); } };
  gv.oninput = () => { S.vol = gv.value / 100; saveS(); }; gv.onchange = () => { unlockAudio(); play("call"); };
  const r2 = el("div", "prow"); r2.append(el("span", "", "Звуки игры"), gt);
  const r3 = el("div", "prow"); r3.append(el("span", "", "Громкость звуков"), gv);
  sp.append(r1, el("h4", "", "Звуки игры"), r2, r3, el("p", "pnote", "Музыка по умолчанию выключена. Выбор запоминается."));
  sp.addEventListener("click", ev => ev.stopPropagation());
  root.append(sp);
  radio.onchange(() => { sndIcon(); vr.value = Math.round(radio.volume * 100); });
  sb.onclick = ev => { ev.stopPropagation(); const open = sp.hidden; closePops("p2sndp"); sp.hidden = !open; if (open) { paintG(); vr.value = Math.round(radio.volume * 100); } };
  // панель реакций
  const rp = el("div", "pop"); rp.id = "p2rxp"; rp.hidden = true;
  EMO.forEach(e => { const b = el("button", "emo", e); b.onclick = ev => { ev.stopPropagation(); rp.hidden = true; sendReact(e); }; rp.append(b); });
  rp.addEventListener("click", ev => ev.stopPropagation());
  root.append(rp);
  rb.onclick = ev => { ev.stopPropagation(); const open = rp.hidden; closePops("p2rxp"); rp.hidden = !(open && Date.now() >= rxCool); };
  root.addEventListener("click", () => closePops(), true);
  const tab = $("p2tab"); if (tab && !$("p2rxl")) { const l = el("div", ""); l.id = "p2rxl"; tab.append(l); }
  sndIcon(); sb.classList.toggle("on", radio.on);
}

function bind() {
  if (bound) return; bound = true;
  applyS(); loadCloud(() => { applyS(); draw(); }); cfgLoad(); setupExtras(); buildAfter();
  const root = $("p2");
  root.addEventListener("click", e => { const b = e.target.closest && e.target.closest("button"); if (b && !b.disabled && !b.closest("#p2btns")) play("click"); }, true);
  $("p2opt").onclick = () => { setOpen = !setOpen; if (setOpen) logOpen = false; drawLog(); drawSet(); };
  $("p2log0").onclick = () => { logOpen = !logOpen; if (logOpen) setOpen = false; drawSet(); drawLog(); };
  $("p2bf").onclick = () => press("f"); $("p2bc").onclick = () => press("c"); $("p2br").onclick = () => press("r");
  document.querySelectorAll("#p2strip .pre").forEach(b => b.onclick = () => {
    const M = cur; if (M.mode !== "idle") return; const id = b.dataset.pre;
    pre = pre && pre.id === id ? null : {id, n: M.toCall}; renderPanel(live, live.hand); buzz("light");
  });
  const pr = $("p2presets"); pr.replaceChildren();
  for (let i = 0; i < 6; i++) { const b = el("button", "pz"); b.onclick = () => { const q = cur.pz && cur.pz[i]; if (q && cur.mode === "mine") { setX(q[1]); buzz("light"); } }; pr.append(b); }
  const st = () => Math.max(1, live && live.tour ? live.tour.bb : (live ? live.bb : 1));
  $("p2rg").oninput = () => setX(+$("p2rg").value);
  $("p2amt").onchange = () => amtReset || setX(+String($("p2amt").value).replace(/\D/g, ""));
  $("p2mn").onclick = () => setX(acts.x - st()); $("p2pl").onclick = () => setX(acts.x + st());
  $("p2wStart").onclick = () => link && link.post("start", {fill: false});
  $("p2wBots").onclick = () => link && link.post("start", {fill: true});
  $("p2wAdd").onclick = () => link && link.post("bot", {});
  $("p2wShare").onclick = () => link && link.share();
  $("p2away").onclick = () => link && link.post(live && live.sit ? "sitin" : "sitout", {});
  $("p2wLock").onclick = () => link && live && link.post("lock", {open: !live.open});
}
async function replay() {
  const j = await net.debug.api("room/" + live.code + "/lasthand", null, true), L = j && j.lasthand, box = $("p2log");
  const body = box.querySelector(".lb"); if (!body) return;
  body.replaceChildren();
  if (!L) { body.append(el("p", "", "Прошлой раздачи ещё нет")); return; }
  body.append(el("p", "hd", "Раздача " + L.n + " · блайнды " + L.sb + "/" + L.bb));
  const bd = el("div", "rpb"); (L.board || []).forEach(id => { const c = card(id); c.style.setProperty("--cw", "34px"); bd.append(c); }); body.append(bd);
  (L.players || []).forEach(pl => { const cs = (L.cards || {})[pl.seat], row = el("div", "rpr"); row.append(el("span", "", pl.name + " · " + n(pl.start) + (pl.folded ? " · фолд" : "")));
    (cs || []).forEach(id => { const c = card(id || "back"); c.style.setProperty("--cw", "26px"); row.append(c); }); body.append(row); });
  (L.history || []).forEach(l => body.append(el("p", /^Раздача|^Вскрытие/.test(l) ? "hd" : "", l)));
}
