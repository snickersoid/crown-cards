// Домино «Козёл» между людьми: стол на четверых, пары напротив (места 0 и 2 — одна пара, 1 и 3 — другая).
// Хозяин открывает стол, друзья садятся по коду или ссылке; «Начать» — пустые места занимают боты.
// Правила считает сервер (общий файл с клиентом), каждому уходит только его рука.
// Вышел посреди партии — за него доигрывает бот. Без ставки: партии бесплатные.
// 09.12 (Олег).
import express from 'express';
import { avatarOf } from './avatars.mjs';
import { badge as cardBadge } from './cardnft.mjs';
import { newMatch, nextRound, legal, play, pass, botMove } from './web/tavern-po4zvhf6/domino-rules.js';

const ABC = 'ACDEFGHJKLMNPQRTUVWXY3479';
const BOT_NAMES = ['Кузнец', 'Трактирщик', 'Стражник', 'Мельник', 'Гончар', 'Писарь'];
const WAIT_TTL = 30 * 60e3;      // стол без партии ждёт полчаса
const IDLE_TTL = 15 * 60e3;      // все люди пропали — стол закрывается
const AWAY_MS = 20e3;            // не отмечался 20 с — «отошёл»
const TURN_MS = 40e3;            // на ход человеку; дальше ходит бот за него
const ROUND_MS = 6000;           // столько показываем итог партии, потом раздаём снова
const BOT_MS = [700, 1500];
const SEAT_ORDER = [2, 1, 3];    // кто пришёл вторым — напарник хозяина, дальше соперники

const rooms = new Map();
const clean = s => String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24) || 'Игрок';
const codeOf = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
const humans = r => r.seats.filter(s => s && !s.bot);
const seatIdx = (r, uid) => r.seats.findIndex(s => s && !s.bot && s.id === uid);

function makeCode(taken){
  let c;
  do { c = Array.from({ length: 5 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join(''); } while (rooms.has(c) || taken(c));
  return c;
}
function newRoom(u, open, taken){
  const r = { code: makeCode(taken), game: 'domino', open: open !== false, rev: 1, n: 1, host: u.id,
    seats: [{ id: u.id, name: clean(u.name), at: Date.now() }, null, null, null],
    started: false, state: null, over: null, rematch: {}, botAt: 0, turnAt: 0, roundAt: 0, created: Date.now() };
  rooms.set(r.code, r);
  return r;
}
function fillBots(r){
  const used = new Set(r.seats.filter(Boolean).map(s => s.name));
  r.seats = r.seats.map(s => s || { bot: true, name: BOT_NAMES.find(n => !used.has(n) && used.add(n)) || 'Бот' });
}
function begin(r){
  fillBots(r);
  r.started = true; r.state = newMatch(); r.over = null; r.rematch = {};
  r.turnAt = Date.now(); r.rev++;
}
function after(r){                               // после каждого хода: итог партии, конец игры
  const s = r.state;
  r.turnAt = Date.now(); r.rev++;
  if (s.roundEnd) { r.roundAt = Date.now(); if (s.result !== null) r.over = { team: s.result }; }
}
function doMove(r, m){ r.state = m ? play(r.state, m) : pass(r.state); after(r); }

// бот, пропуск без ходов, долгий ход человека, следующая раздача
function step(r){
  if (!r.started || r.over && !r.state.roundEnd) return;
  const s = r.state, now = Date.now();
  if (s.roundEnd) {
    if (s.result === null && now - r.roundAt > ROUND_MS) { r.state = nextRound(s); r.turnAt = now; r.rev++; }
    return;
  }
  const seat = r.seats[s.turn], moves = legal(s);
  if (seat.bot) {
    if (!r.botAt) r.botAt = now + BOT_MS[0] + Math.random() * (BOT_MS[1] - BOT_MS[0]);
    if (now >= r.botAt) { r.botAt = 0; doMove(r, botMove(s, 2)); }
    return;
  }
  if (!moves.length && now - r.turnAt > 1200) return doMove(r, null);           // нечем ходить — пропуск
  const away = now - seat.at > AWAY_MS;
  if (now - r.turnAt > (away ? 3000 : TURN_MS)) doMove(r, botMove(s, 1));      // не ходит — ход за него
}
setInterval(() => {
  const now = Date.now();
  for (const [c, r] of rooms) {
    step(r);
    const h = humans(r);
    const last = Math.max(0, ...h.map(x => x.at));
    if (!h.length || (!r.started && now - last > WAIT_TTL) || (r.started && now - last > IDLE_TTL)) rooms.delete(c);
  }
}, 300).unref();

// вид стола для игрока: он всегда «снизу» (место 0), остальные по кругу; пара — «мы» (0 и 2)
function view(r, u){
  const me = seatIdx(r, u.id), rot = i => (i - me + 4) % 4, back = k => (k + me) % 4;
  const s = r.state, mine = me % 2;
  const seats = [0, 1, 2, 3].map(k => {
    const x = r.seats[back(k)];
    if (!x) return null;
    return { name: x.name, bot: Boolean(x.bot), av: x.bot ? undefined : avatarOf(x.id), nft: x.bot ? undefined : (cardBadge(x.id) || undefined),
      away: !x.bot && Date.now() - x.at > AWAY_MS, host: !x.bot && x.id === r.host };
  });
  const v = { code: r.code, game: 'domino', rev: r.rev, n: r.n, seat: 'p' + me, host: r.host === u.id, open: r.open,
    started: r.started, seats, over: r.over ? { win: r.over.team === mine } : null, rematch: Object.keys(r.rematch).length,
    foe: null, stake: 0 };
  if (s) v.state = {
    hand: s.hands[me], counts: [0, 1, 2, 3].map(k => s.hands[back(k)].length),
    chain: s.chain, center: s.center, turn: rot(s.turn), must: s.must, passes: s.passes,
    scores: mine ? [s.scores[1], s.scores[0]] : s.scores,
    last: s.last ? { ...s.last, p: rot(s.last.p), tile: s.last.tile } : null,
    roundEnd: s.roundEnd ? { ...s.roundEnd, win: s.roundEnd.win === null ? null : s.roundEnd.win === mine ? 0 : 1, by: s.roundEnd.by == null ? null : rot(s.roundEnd.by) } : null,
    result: s.result === null ? null : s.result === mine ? 0 : 1,
    turnLeft: Math.max(0, TURN_MS - (Date.now() - r.turnAt)),
  };
  return v;
}

export function live(uid){ for (const r of rooms.values()) if (seatIdx(r, uid) >= 0) return r; return null; }
export function statusOf(uid){
  const r = live(uid); if (!r) return null;
  if (!r.started) return r.open ? { waiting: 'domino', code: r.code, seats: humans(r).length } : { waiting: 'link' };
  return { playing: 'domino' };
}
export function summary(uid){ const r = live(uid); return r ? { code: r.code, game: 'domino', open: r.open, ready: true } : null; }
// приглашение из зала принято: оба за один стол, позвавший — хозяин, принявший — напарник
export function accept(host, guest, taken){
  const r = newRoom(host, false, taken);
  r.seats[2] = { id: guest.id, name: clean(guest.name), at: Date.now() }; r.rev++;
  return r.code;
}

export function dominoApi({ who, taken, touch }){
  const R = express.Router();
  const me = (req, res) => {
    const u = who(req);
    if (!u) { res.status(401).json({ error: 'не удалось опознать игрока' }); return null; }
    u.name = clean(u.name); if (touch) touch(u);
    return u;
  };
  const mine = (req, res, next) => {             // стол домино, где сидит игрок; не домино — дальше
    const r = rooms.get(codeOf(req.params.code));
    if (!r) return next();
    const u = me(req, res); if (!u) return;
    const i = seatIdx(r, u.id);
    if (i < 0) { res.status(403).json({ error: 'Это не ваш стол' }); return; }
    r.seats[i].at = Date.now();
    return { r, u, i };
  };

  R.post('/create', (req, res, next) => {
    if ((req.body || {}).game !== 'domino') return next();
    const u = me(req, res); if (!u) return;
    if (live(u.id)) return res.json({ code: live(u.id).code, game: 'domino' });   // уже за столом домино — туда же
    const r = newRoom(u, (req.body || {}).open, taken);
    res.json({ code: r.code, game: 'domino', open: r.open });
  });

  R.post('/join', (req, res, next) => {
    const r = rooms.get(codeOf((req.body || {}).code));
    if (!r) return next();
    const u = me(req, res); if (!u) return;
    let i = seatIdx(r, u.id);
    if (i < 0) {
      const other = live(u.id);
      if (other && other !== r) return res.status(400).json({ error: 'Вы уже за другим столом домино' });
      const free = r.started ? [0, 1, 2, 3].filter(k => r.seats[k] && r.seats[k].bot) : SEAT_ORDER.filter(k => !r.seats[k]);
      if (!free.length) return res.status(400).json({ error: 'За этим столом все места заняты' });
      i = free[0];
      r.seats[i] = { id: u.id, name: clean(u.name), at: Date.now() };     // уже играют — садится вместо бота
      r.rev++;
      if (!r.started && r.seats.every(Boolean)) begin(r);                  // собрались вчетвером — сразу играем
    }
    res.json(view(r, u));
  });

  R.get('/room/:code', (req, res, next) => { const x = mine(req, res, next); if (x) res.json(view(x.r, x.u)); });

  R.post('/room/:code/start', (req, res, next) => {
    const x = mine(req, res, next); if (!x) return;
    if (x.r.host !== x.u.id) return res.status(400).json({ error: 'Начинает тот, кто открыл стол' });
    if (!x.r.started) begin(x.r);
    res.json(view(x.r, x.u));
  });

  R.post('/room/:code/move', (req, res, next) => {
    const x = mine(req, res, next); if (!x) return;
    const { r, i } = x, s = r.state;
    if (!r.started || !s || s.roundEnd || r.over) return res.status(400).json({ error: 'Сейчас ходить нельзя' });
    if (s.turn !== i) return res.status(400).json({ error: 'Сейчас не ваш ход' });
    const b = req.body || {}, t = Array.isArray(b.tile) ? b.tile.map(Number) : [];
    const k = s.hands[i].findIndex(h => (h[0] === t[0] && h[1] === t[1]) || (h[0] === t[1] && h[1] === t[0]));
    const m = legal(s).find(z => z.i === k && z.side === b.side);
    if (!m) return res.status(400).json({ error: 'Так нельзя' });
    doMove(r, m);
    res.json(view(r, x.u));
  });

  R.post('/room/:code/rematch', (req, res, next) => {
    const x = mine(req, res, next); if (!x) return;
    const { r, u } = x;
    if (!r.over) return res.status(400).json({ error: 'Игра ещё идёт' });
    r.rematch[u.id] = true; r.rev++;
    if (humans(r).every(h => r.rematch[h.id])) { r.n++; begin(r); }
    res.json(view(r, u));
  });

  R.post('/room/:code/leave', (req, res, next) => {
    const x = mine(req, res, next); if (!x) return;
    const { r, i } = x;
    if (r.started) r.seats[i] = { bot: true, name: BOT_NAMES[i] };         // за ушедшего доигрывает бот
    else r.seats[i] = null;
    if (r.host === x.u.id) { const h = humans(r)[0]; r.host = h ? h.id : null; }
    r.rev++;
    if (!humans(r).length) rooms.delete(r.code);
    res.json({ ok: true });
  });

  return R;
}
export const _t = { rooms, view, step, newRoom, begin };
