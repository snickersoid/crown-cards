// Домино «Козёл» на четверых: ты (снизу) и напарник (сверху) против двух соперников (слева и справа).
// Стол — тот же деревянный под фонарём; ряд костей лежит в перспективе, как карты в покере.
// Кость из руки: тап — положить (если подходит к обоим концам — тапнуть нужный конец) или зажать и перетащить к концу ряда.
import {newMatch, nextRound, legal, play, pass, botMove, ends, TARGET} from "./domino-rules.js";
import {buzz} from "./fx.js";

const $ = id => document.getElementById(id);
let FW = 1000, FH = 620; const U = 48, L = 96;   // кости крупные — видно точки с телефона
let NAMES = ["Ты", "Соперник", "Напарник", "Соперник"];
let net = null, room = null;                      // стол с людьми: {send, post, share, rematch} и вид стола от сервера
let s = null, level = 2, timer = 0, open = false, pending = null, flash = null, banner = null;

// ── кость в руке: SVG ──────────────────────────────────────────────────────
const SPOTS = {0: [], 1: [[.5,.5]], 2: [[.25,.25],[.75,.75]], 3: [[.25,.25],[.5,.5],[.75,.75]], 4: [[.25,.25],[.75,.25],[.25,.75],[.75,.75]],
  5: [[.25,.25],[.75,.25],[.5,.5],[.25,.75],[.75,.75]], 6: [[.25,.22],[.75,.22],[.25,.5],[.75,.5],[.25,.78],[.75,.78]]};
function tileSvg(a, b){
  const dots = (v, oy) => SPOTS[v].map(([x,y]) => `<circle cx="${6+x*48}" cy="${oy+6+y*48}" r="5.4" fill="url(#dp)"/>`).join("");
  return `<svg viewBox="0 0 60 120" xmlns="http://www.w3.org/2000/svg"><defs>
    <linearGradient id="dg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbf3df"/><stop offset=".6" stop-color="#eadcbc"/><stop offset="1" stop-color="#cdbb95"/></linearGradient>
    <radialGradient id="dp" cx=".35" cy=".35"><stop offset="0" stop-color="#5a4a3a"/><stop offset="1" stop-color="#14100c"/></radialGradient></defs>
    <rect x="1.5" y="1.5" width="57" height="117" rx="9" fill="url(#dg)" stroke="#5b452a" stroke-width="2"/>
    <line x1="8" y1="60" x2="52" y2="60" stroke="#6b5434" stroke-width="2.4"/><circle cx="30" cy="60" r="3.2" fill="#b8913f"/>
    ${dots(a, 0)}${dots(b, 60)}</svg>`;
}

// ── ряд костей на столе: раскладка «змейкой» в плоских координатах ─────────
function layout(chain, center){
  const out = [], marks = {L: null, R: null};
  if (!chain.length) { marks.R = {x: FW/2, y: FH/2}; return {out, marks}; }
  const c = chain[center], cd = c[0] === c[1];
  out[center] = cd ? {x: FW/2-U/2, y: FH/2-L/2, w: U, h: L, a: c[0], b: c[1]} : {x: FW/2-L/2, y: FH/2-U/2, w: L, h: U, a: c[0], b: c[1]};
  const arm = (dir, vy, list, place, side) => {
    let x = dir > 0 ? out[center].x + out[center].w : out[center].x, y = FH/2, d = dir;
    for (const {t, k} of list) {
      const n = side === "R" ? t[0] : t[1], f = side === "R" ? t[1] : t[0], dbl = n === f;
      const w = dbl ? U : L;
      if ((d > 0 && x + w > FW - 10 - U) || (d < 0 && x - w < 10 + U)) {     // край стола — поворот
        const x0 = d > 0 ? x : x - U, y0 = vy > 0 ? y - U/2 : y + U/2 - L;
        place(k, {x: x0, y: y0, w: U, h: L, a: vy > 0 ? n : f, b: vy > 0 ? f : n});
        y += vy*L; x = d > 0 ? x0 + U : x0; d = -d;
        continue;
      }
      if (dbl) place(k, {x: d > 0 ? x : x - U, y: y - L/2, w: U, h: L, a: n, b: f});
      else place(k, {x: d > 0 ? x : x - L, y: y - U/2, w: L, h: U, a: d > 0 ? n : f, b: d > 0 ? f : n});
      x += d*w;
    }
    const turn = (d > 0 && x + L > FW - 10 - U) || (d < 0 && x - L < 10 + U);
    marks[side] = turn ? {x: x + d*U/2, y: y + vy*U} : {x: x + d*L/2, y};
  };
  const put = (k, r) => { out[k] = r; };
  arm(+1, +1, chain.slice(center+1).map((t, i) => ({t, k: center+1+i})), put, "R");
  arm(-1, -1, chain.slice(0, center).reverse().map((t, i) => ({t, k: center-1-i})), put, "L");
  return {out, marks};
}

function drawTile(ctx, r, glow){
  const {x, y, w, h} = r, vert = h > w;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
  const g = ctx.createLinearGradient(x, y, x+w, y+h); g.addColorStop(0, "#fbf3df"); g.addColorStop(.6, "#e8d9b8"); g.addColorStop(1, "#c9b68e");
  ctx.beginPath(); ctx.roundRect(x+1, y+1, w-2, h-2, 6); ctx.fillStyle = g; ctx.fill();
  ctx.restore();
  ctx.lineWidth = 1.6; ctx.strokeStyle = glow ? "#ffd25a" : "#5b452a"; ctx.beginPath(); ctx.roundRect(x+1, y+1, w-2, h-2, 6); ctx.stroke();
  if (glow) { ctx.save(); ctx.shadowColor = "rgba(255,200,60,.9)"; ctx.shadowBlur = 16; ctx.stroke(); ctx.restore(); }
  ctx.strokeStyle = "#6b5434"; ctx.lineWidth = 1.6; ctx.beginPath();
  if (vert) { ctx.moveTo(x+5, y+h/2); ctx.lineTo(x+w-5, y+h/2); } else { ctx.moveTo(x+w/2, y+5); ctx.lineTo(x+w/2, y+h-5); }
  ctx.stroke();
  const half = (v, hx, hy) => SPOTS[v].forEach(([px, py]) => {
    const cx = hx + 6 + px*(U-12), cy = hy + 6 + py*(U-12), pg = ctx.createRadialGradient(cx-1, cy-1, .5, cx, cy, 4.8);
    pg.addColorStop(0, "#5a4a3a"); pg.addColorStop(1, "#14100c"); ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(cx, cy, 4.6, 0, 7); ctx.fill();
  });
  if (vert) { half(r.a, x, y); half(r.b, x, y+U); } else { half(r.a, x, y); half(r.b, x+U, y); }
}

// ── отрисовка ─────────────────────────────────────────────────────────────
let lay = {out: [], marks: {}};
function fit(){
  const f = $("dField"), m = $("domino").getBoundingClientRect(), bar = $("bar").getBoundingClientRect();
  const tall = m.height > m.width;
  // телефон вертикально: поле узкое и высокое — змейка поворачивает чаще, кости остаются крупными
  const [fw, fh] = tall ? [520, 780] : [1000, 620];
  if (fw !== FW) { FW = fw; FH = fh; const cv = $("dCanvas"); cv.width = FW*2; cv.height = FH*2; for (const e of [f, cv]) { e.style.width = FW + "px"; e.style.height = FH + "px"; } }
  const top = Math.max(0, bar.bottom - m.top) + (tall ? 84 : 40), bottom = $("dHand").getBoundingClientRect().height + (tall ? 64 : 24);
  const aw = tall ? m.width*.98 : m.width - 230, ah = m.height - top - bottom;   // лёжа по бокам сидят соперники — ряд их не закрывает
  const k = Math.min(aw/FW, ah/(FH*.86));
  f.style.setProperty("--k", k.toFixed(3));
  f.style.top = (top + ah/2) + "px";
}
function draw(){
  if (!open || !s) return;
  fit();
  const cv = $("dCanvas"), ctx = cv.getContext("2d");
  ctx.setTransform(2, 0, 0, 2, 0, 0); ctx.clearRect(0, 0, FW, FH);
  lay = layout(s.chain, s.center);
  lay.out.forEach((r, k) => r && drawTile(ctx, r, flash !== null && k === flash));
  // концы ряда, куда можно положить
  const mine = myTurn() ? legal(s, 0) : [], sides = new Set((pending !== null ? mine.filter(m => m.i === pending) : drag ? mine.filter(m => m.i === drag.i) : []).map(m => m.side));
  for (const side of ["L", "R"]) {
    const b = $("dEnd" + side), p = lay.marks[side];
    b.hidden = !p || !sides.has(side);
    if (p) { b.style.left = p.x + "px"; b.style.top = p.y + "px"; }
  }
  // соседи
  waitBox();
  [1, 2, 3].forEach(p => {
    const el = $("dSeat" + p), n = s.hands[p].length;
    el.querySelector(".nm").textContent = NAMES[p] + (s.turn === p && !s.roundEnd ? " · ходит" : "");
    el.querySelector(".tiles").replaceChildren(...Array.from({length: n}, () => { const i = document.createElement("i"); return i; }));
    el.classList.toggle("turn", s.turn === p && !s.roundEnd);
    el.classList.toggle("passed", Boolean(s.last && s.last.pass && s.last.p === p && !s.roundEnd));
  });
  // моя рука
  const can = new Set(mine.map(m => m.i));
  $("dHand").classList.toggle("wait", !myTurn());
  $("dHand").replaceChildren(...s.hands[0].map((t, i) => {
    const b = document.createElement("button");
    b.className = "dt" + (can.has(i) ? " can" : "") + (pending === i ? " sel" : "") + (drag && drag.i === i ? " ghosted" : "");
    b.dataset.i = i; b.innerHTML = tileSvg(t[0], t[1]);
    return b;
  }));
  $("status").textContent = statusText();
  $("dScore").innerHTML = `<b>Мы ${s.scores[0]}</b> : <b>${s.scores[1]} Они</b> <small>до ${TARGET}</small>`;
  const bn = $("dBanner");
  bn.hidden = !banner;
  if (banner) bn.querySelector("p").innerHTML = banner.text, bn.querySelector("button").textContent = banner.btn;
}
const myTurn = () => s && !s.roundEnd && s.result === null && s.turn === 0;
function statusText(){
  if (net && room && !room.started) return "Ждём игроков…";
  if (s.roundEnd) return "Партия окончена";
  if (s.turn < 0) return "…";
  if (s.turn !== 0) return NAMES[s.turn] + " ходит…";
  if (!legal(s, 0).length) return "Нечем ходить — пропуск";
  if (s.must) return "У тебя 1:1 — начинай с неё";
  if (pending !== null) return "Куда положить? Нажми на светящийся конец";
  return "Твой ход";
}

// ── ходы ──────────────────────────────────────────────────────────────────
function apply(next){
  const before = s; s = next; pending = null;
  if (s.last && !s.last.pass) { flash = s.last.side === "L" ? 0 : s.chain.length - 1; setTimeout(() => { flash = null; draw(); }, 900); buzz(s.last.p === 0 ? "medium" : "light"); }
  if (s.roundEnd && !before.roundEnd) roundOver();
  draw(); loop();
}
function roundOver(){
  const r = s.roundEnd, we = r.win === 0;
  let t = r.why === "fish" ? "🐟 Рыба! " : "";
  if (r.win === null) t += "Поровну — очков никому";
  else t += (r.why === "out" ? (r.by === 0 ? "Ты вышел! " : (net ? NAMES[r.by].replace(" · напарник", "") : r.by === 2 ? "Напарник" : "Соперник") + (r.by % 2 ? " вышел. " : " вышел! ")) : "") + (we ? `Нам +${r.points}` : `Им +${r.points}`);
  if (s.result !== null) { t += `<br><big>${s.result === 0 ? "Победа!" : "Проигрыш"} ${s.scores[0]} : ${s.scores[1]}</big>`; buzz(s.result === 0 ? "win" : "lose"); }
  banner = {text: t, btn: s.result !== null ? "Ещё партию" : "Дальше"};
}
function myPlay(m){
  if (!myTurn()) return;
  if (net) {                                       // ход считает сервер; кость сразу уходит из руки
    const t = s.hands[0][m.i]; pending = null;
    s = {...s, turn: -1, hands: [s.hands[0].filter((_, k) => k !== m.i), ...s.hands.slice(1)]}; draw();
    return net.send({tile: t, side: m.side});
  }
  apply(play(s, m));
}
function loop(){
  clearTimeout(timer);
  if (net || !open || !s || s.roundEnd || s.result !== null) return;   // за столом людей ходы ботов и пропуски делает сервер
  if (s.turn === 0) { if (!legal(s, 0).length) timer = setTimeout(() => apply(pass(s)), 1300); return; }
  timer = setTimeout(() => { const m = botMove(s, level); apply(m ? play(s, m) : pass(s)); }, s.last && s.last.pass ? 1000 : 750);
}
function bannerGo(){
  if (net) { if (s.result !== null) { net.rematch(); banner = {text: "Ждём остальных…", btn: "Ок"}; } else banner = null; return draw(); }
  banner = null;
  s = s.result !== null ? newMatch() : nextRound(s);
  draw(); loop();
}

// ── стол с людьми ─────────────────────────────────────────────────────────
const esc = t => String(t).replace(/[<>&"]/g, c => ({"<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;"})[c]);
function take(v){
  room = v;
  NAMES = ["Ты", ...[1, 2, 3].map(k => { const x = v.seats[k]; return x ? x.name + (k === 2 ? " · напарник" : "") + (x.nft ? " 👑" : "") + (x.away ? " (отошёл)" : "") : "свободно"; })];
  const st = v.state;
  if (!st) { s = {hands: [[], [], [], []], chain: [], center: 0, turn: -1, must: null, passes: 0, scores: [0, 0], last: null, roundEnd: null, result: null}; return draw(); }
  const next = {hands: [st.hand, ...[1, 2, 3].map(k => Array(st.counts[k]).fill(null))], chain: st.chain, center: st.center, turn: st.turn,
    must: st.must, passes: st.passes, scores: st.scores, last: st.last, roundEnd: st.roundEnd, result: st.result};
  const before = s, grew = !before || next.chain.length !== before.chain.length;
  s = next;
  if (grew && s.last && !s.last.pass && s.chain.length) { flash = s.last.side === "L" ? 0 : s.chain.length - 1; setTimeout(() => { flash = null; draw(); }, 900); buzz(s.last.p === 0 ? "medium" : "light"); }
  if (s.roundEnd && (!before || !before.roundEnd)) roundOver();
  if (!s.roundEnd && banner && s.result === null) banner = null;                   // сервер раздал заново — итог убираем
  if (s.roundEnd && s.result === null && banner) banner.btn = "Ок";
  draw();
}
// пока партия не началась: код стола, кто сел, позвать друга, начать с ботами
function waitBox(){
  let w = $("dWait");
  const show = Boolean(net && room && !room.started);
  if (!w) {
    if (!show) return;
    w = document.createElement("div"); w.id = "dWait"; $("domino").appendChild(w);
  }
  w.hidden = !show;
  if (!show) return;
  const key = room.code + JSON.stringify(room.seats) + room.host;
  if (w.dataset.key === key) return;              // не перерисовывать кнопки под пальцем без нужды
  w.dataset.key = key;
  const seat = k => { const x = room.seats[k]; return `<li>${k === 0 ? "Ты" : k === 2 ? "Напарник" : "Соперник"}: <b>${x ? esc(x.name) : "свободно"}</b></li>`; };
  w.innerHTML = `<p>Стол <b>${esc(room.code)}</b> · домино на четверых</p><ul>${[0, 2, 1, 3].map(seat).join("")}</ul>`
    + `<p class="note">Позови друзей по ссылке. Кто пришёл вторым — твой напарник. Свободные места займут боты.</p>`;
  const row = document.createElement("div"); row.className = "row";
  const share = document.createElement("button"); share.textContent = "Позвать друга"; share.onclick = () => net.share();
  row.appendChild(share);
  if (room.host) { const go = document.createElement("button"); go.className = "primary"; go.textContent = "Начать"; go.onclick = () => net.post("start", {}); row.appendChild(go); }
  w.appendChild(row);
  if (!room.host) { const p = document.createElement("p"); p.className = "note"; p.textContent = "Ждём, когда хозяин стола начнёт"; w.appendChild(p); }
}

// ── рука: тап и перетаскивание ────────────────────────────────────────────
let drag = null;
function pick(i){
  const opts = legal(s, 0).filter(m => m.i === i);
  if (!opts.length) return;
  if (opts.length === 1) return myPlay(opts[0]);
  pending = pending === i ? null : i; draw();
}
function endAt(x, y, i){
  const opts = legal(s, 0).filter(m => m.i === i);
  if (opts.length === 1) return opts[0];
  let best = null, bd = 1e9;
  for (const m of opts) { const r = $("dEnd" + m.side).getBoundingClientRect(), d = Math.hypot(r.left + r.width/2 - x, r.top + r.height/2 - y); if (d < bd) { bd = d; best = m; } }
  return best;
}
function bindHand(){
  const hand = $("dHand");
  hand.addEventListener("pointerdown", e => {
    const b = e.target.closest(".dt"); if (!b || !myTurn()) return;
    const i = +b.dataset.i;
    if (!legal(s, 0).some(m => m.i === i)) return;
    drag = {i, x0: e.clientX, y0: e.clientY, id: e.pointerId, on: false, g: null, b};
  });
  addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.on) {
      if (Math.hypot(dx, dy) < 10) return;
      drag.on = true;
      const r = drag.b.getBoundingClientRect(), g = drag.b.cloneNode(true);
      g.classList.add("dghost"); g.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
      document.body.appendChild(g); drag.g = g; drag.r = r; pending = null; draw();
      buzz("light");
    }
    drag.g.style.transform = `translate(${dx}px,${dy}px) scale(1.08)`;
    e.preventDefault();
  }, {passive: false});
  const end = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (!d.on) { pick(d.i); return; }
    d.g.remove();
    const f = $("dField").getBoundingClientRect(), over = e.type === "pointerup" && e.clientY < $("dHand").getBoundingClientRect().top - 4 && e.clientY > f.top - 40;
    const m = over ? endAt(e.clientX, e.clientY, d.i) : null;
    if (m) myPlay(m); else draw();
  };
  addEventListener("pointerup", end); addEventListener("pointercancel", end);
  ["L", "R"].forEach(side => $("dEnd" + side).addEventListener("click", () => {
    if (pending === null) return;
    const m = legal(s, 0).find(x => x.i === pending && x.side === side);
    if (m) myPlay(m);
  }));
  $("dBanner").querySelector("button").onclick = bannerGo;
  addEventListener("resize", () => open && draw());
}
let bound = false;

export const domino = {
  title: "domino",
  root: "domino",
  noUndo: true,
  async open(){ if (!bound) { bindHand(); bound = true; } open = true; if (!s) s = newMatch(); banner = null; draw(); loop(); },
  close(){ open = false; clearTimeout(timer); if (net) { net = null; room = null; s = null; NAMES = ["Ты", "Соперник", "Напарник", "Соперник"]; waitBox(); } },
  draw,
  restart(){ clearTimeout(timer); s = newMatch(); banner = null; pending = null; draw(); loop(); },
  level(){ level = level === 2 ? 3 : level === 3 ? 1 : 2; return this.levelName(); },
  levelName: () => ["","слабый","обычный","сильный"][level],
  // стол с людьми: сервер присылает вид (только своя рука), ходы уходят туда же
  pvp: {
    async open(v, link){ if (!bound) { bindHand(); bound = true; } net = link; open = true; banner = null; pending = null; s = null; take(v); },
    view(v){ take(v); },
  },
  debug: {state: () => s, room: () => room, legal: () => legal(s, 0), ends: () => s && ends(s), lay: () => lay}
};
