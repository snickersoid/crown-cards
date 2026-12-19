// Таверна: шахматы, шашки, дурак и покер между людьми — по ссылке (код стола) или с тем, кто сейчас в зале.
//
// Правила считает сервер, клиент только рисует: в дураке руку соперника и порядок колоды
// не видит никто. Столы живут в памяти: партии бесплатные, после перезапуска сервиса
// неоконченные столы просто закрываются.
//
// Партия с человеком идёт на Голд — бесплатную валюту таверны (tavern-gold.mjs): ставка
// на выбор, проигравший отдаёт её победителю, при ничьей остаётся у каждого.

import express from 'express';
import * as gold from './tavern-gold.mjs';
import { noteAvatar, avatarOf } from './avatars.mjs';   // аватарки игроков (07.12)
import { badge as cardBadge } from './cardnft.mjs';     // значок держателя NFT-карт колоды (09.12)
import { Chess } from './web/tavern-po4zvhf6/chess-rules.js';
import { startState, legalMoves, applyMove, result } from './web/tavern-po4zvhf6/checkers-rules.js';
import { newGame, apply, legalActions, toMove, catchCheat, cheatOnTable } from './web/tavern-po4zvhf6/durak-rules.js';
import { dominoApi, statusOf as dominoStatus, live as dominoLive, summary as dominoSummary, accept as dominoAccept } from './tavern-domino.mjs';   // домино на четверых (09.12)
import { pokerApi, statusOf as pokerStatus, live as pokerLive, summary as pokerSummary, accept as pokerAccept } from './tavern-poker.mjs';

const GAMES = ['chess', 'checkers', 'durak', 'poker', 'domino'];   // покер живёт в tavern-poker.mjs
const STAKES = [0, 1, 5, 10];   // ставка Голд в партии с человеком: 0 — без ставки
const stakeOf = v => (STAKES.includes(Number(v)) ? Number(v) : 1);
const ABC ='ACDEFGHJKLMNPQRTUVWXY3479';    // без похожих знаков: код набирают руками
const WAIT_TTL = 30 * 60e3;    // пустой стол ждёт соперника, пока хозяин не пропал на полчаса
const AWAY_MS = 5 * 60e3;      // столько можно отлучиться от начатой партии
const END_TTL = 15 * 60e3;     // законченный стол ещё показывают 15 минут
const HALL_TTL = 20e3;         // «в зале» — кто отмечался меньше 20 секунд назад
const INVITE_TTL = 60e3;       // столько ждёт ответа приглашение

const other = s => (s === 'host' ? 'guest' : 'host');
const clean = s => String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24) || 'Игрок';
const codeOf = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);

// ── правила ───────────────────────────────────────────────────────────────────
// Место 0 — тот, кто ходит первым (в шахматах и шашках это белые, Корона).
// Правила шашек и дурака общие с клиентом: те же файлы, что страница отдаёт в браузер.
const RULES = {
  chess: {
    fresh: () => new Chess(),
    turn: g => (g.turn() === 'w' ? 0 : 1),
    view: (g, r) => ({ fen: g.fen(), last: r.last }),
    move(g, m, r) {
      if (!/^[a-h][1-8]$/.test(m.from) || !/^[a-h][1-8]$/.test(m.to)) return 'Так нельзя';
      let d = null;
      try { d = g.move({ from: m.from, to: m.to, promotion: 'qrbn'.includes(m.promotion) ? m.promotion : 'q' }); } catch (e) { /* невозможный ход: библиотека бросает ошибку, а не возвращает пусто */ }
      if (!d) return 'Так нельзя';
      r.last = { from: d.from, to: d.to, promotion: d.promotion || undefined };
      if (g.isCheckmate()) r.over = { winner: r.mover, reason: 'mate' };
      else if (g.isDraw()) r.over = { winner: 'draw', reason: 'draw' };
      return '';
    },
  },
  checkers: {
    fresh: startState,
    turn: s => (s.turn === 'w' ? 0 : 1),
    view: (s, r) => ({
      board: s.board.map(p => (p ? (p.side === 'w' ? (p.king ? 'W' : 'w') : (p.king ? 'B' : 'b')) : '.')).join(''),
      turn: s.turn, quiet: s.quiet, last: r.last,
    }),
    move(s, m, r) {
      const mv = legalMoves(s).find(x => x.from === m.from && JSON.stringify(x.path) === JSON.stringify(m.path || []));
      if (!mv) return 'Так нельзя';
      r.state = applyMove(s, mv);
      r.last = { from: mv.from, path: mv.path, taken: mv.taken, king: mv.king };
      const res = result(r.state);
      if (res) r.over = { winner: res === 'draw' ? 'draw' : seatOfIdx(r, res === 'w' ? 0 : 1), reason: 'noMoves' };
      return '';
    },
  },
  durak: {
    fresh: () => newGame(),
    turn: toMove,
    // каждому — только его рука; чужая рука и колода уходят числом
    view: (s, r, vi) => ({
      hand: s.hands[vi], foeCount: s.hands[1 - vi].length, deckCount: s.deck.length,
      trump: s.trump, trumpCard: s.trumpCard, limit: s.limit,
      table: s.table.map(p => ({ attack: p.attack, defend: p.defend, cheat: p.cheat })),
      attacker: s.attacker === vi ? 0 : 1, taking: s.taking,
      result: s.result === null ? null : s.result === 'draw' ? 'draw' : s.result === vi ? 0 : 1,
      last: r.last ? { type: r.last.type, by: r.last.by === vi ? 0 : 1 } : null,
    }),
    move(s, m, r) {
      if (m.type === 'call') {                         // шуллер: защищающийся ловит подкид «не в масть» вне своей очереди
        const by = 1 - s.attacker;
        if (r.mover !== by) return 'Шуллера ловит защищающийся';
        if (!cheatOnTable(s)) return 'Нечего ловить';
        r.state = catchCheat(s);
        r.last = { type: 'call', by };
        if (r.state.result !== null) r.over = { winner: r.state.result === 'draw' ? 'draw' : seatOfIdx(r, r.state.result), reason: 'outOfCards' };
        return '';
      }
      const type = ['attack', 'defend', 'take', 'done'].includes(m.type) ? m.type : '';
      const card = typeof m.card === 'string' ? m.card.slice(0, 8) : '';
      const a = legalActions(s).find(x => x.type === type && (x.card ? x.card.id === card : !card));
      if (!a) return 'Так нельзя';
      const by = toMove(s);
      r.state = apply(s, a);
      r.last = { type: a.type, by };
      if (r.state.result !== null) r.over = { winner: r.state.result === 'draw' ? 'draw' : seatOfIdx(r, r.state.result), reason: 'outOfCards' };
      return '';
    },
  },
};

// ── столы ────────────────────────────────────────────────────────────────────
const rooms = new Map();     // код → стол
const seen = new Map();      // кто сейчас в таверне: id → {sid, name, at}
const invites = new Map();   // приглашение из зала: id → {from, name, to, game, at}

const hostIdx = r => (r.n - 1) % 2;                 // каждая следующая партия за столом меняет места
const idxOf = (r, seat) => (seat === 'host' ? hostIdx(r) : 1 - hostIdx(r));
const seatOfIdx = (r, i) => (i === hostIdx(r) ? 'host' : 'guest');

function seatOf(r, uid) {
  if (r.host.id === uid) return 'host';
  if (r.guest && r.guest.id === uid) return 'guest';
  return null;
}
// стол, где игрок сидит сейчас (ждёт соперника или играет)
function liveRoom(uid) {
  for (const r of rooms.values()) {
    const s = seatOf(r, uid);
    if (s && !r.over && !(r.gone && r.gone.has(s))) return r;
  }
  return pokerLive(uid) || dominoLive(uid);                       // за покерным столом или за домино
}
function roomOf(uid) {
  for (const r of rooms.values()) {
    const s = seatOf(r, uid);
    if (s && !(r.gone && r.gone.has(s))) return r;
  }
  return null;
}
function finish(r, over) {
  r.over = over;
  r.rev++;
  r.endAt = Date.now();
  settle(r);
}
// кто победил: «host», «guest» или «draw» (шахматный движок пишет номер места)
const winnerOf = r => (typeof r.over.winner === 'number' ? seatOfIdx(r, r.over.winner) : r.over.winner);
// партия сыграна на Голд: ставка проигравшего уходит победителю, при ничьей остаётся у каждого
function settle(r) {
  if (r.settled || !r.stake || !r.over || !r.guest || winnerOf(r) === 'draw') return;
  r.settled = true;
  const won = winnerOf(r), loser = r[other(won)];
  r.paid = Math.min(r.stake, gold.balance(loser.id));
  gold.add(loser.id, -r.paid);
  gold.add(r[won].id, r.paid);
}
// хватает ли Голд на ставку: если нет, начисляем бесплатно
const afford = (u, stake) => gold.ensure(u.id, stake) >= stake;
function makeCode() {
  let c;
  do { c = Array.from({ length: 5 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join(''); } while (rooms.has(c));
  return c;
}
function newRoom(game, u, open, stake) {
  return { code: makeCode(), game, open, stake, n: 1, rev: 1, settled: false, paid: 0,
    host: { id: u.id, name: clean(u.name), at: Date.now() }, guest: null,
    state: RULES[game].fresh(), last: null, mover: 0, over: null, rematch: { host: false, guest: false },
    gone: new Set(), endAt: 0 };
}
function touch(u) {
  const h = seen.get(u.id);
  if (h) h.at = Date.now();
  else seen.set(u.id, { sid: Math.random().toString(36).slice(2, 10), name: clean(u.name), at: Date.now() });
}
// чем занят человек: ждёт за столом, играет или просто в зале
function statusOf(uid) {
  for (const r of rooms.values()) {
    const s = seatOf(r, uid);
    if (!s || (r.gone && r.gone.has(s))) continue;
    if (!r.guest) return r.open ? { waiting: r.game, code: r.code, stake: r.stake } : { waiting: 'link' };
    return r.over ? { done: r.game } : { playing: r.game };
  }
  return pokerStatus(uid) || dominoStatus(uid) || { hall: true };
}
function view(r, u) {
  const seat = seatOf(r, u.id), vi = idxOf(r, seat), foe = r[other(seat)];
  return {
    code: r.code, game: r.game, n: r.n, rev: r.rev, seat,
    color: vi === 0 ? 'w' : 'b',
    foe: foe ? { name: foe.name, av: avatarOf(foe.id), nft: cardBadge(foe.id) || undefined, away: Date.now() - foe.at > 15000, gone: r.gone.has(other(seat)) } : null,
    state: r.guest ? RULES[r.game].view(r.state, r, vi) : null,
    over: r.over ? { winner: winnerOf(r), reason: r.over.reason } : null, rematch: r.rematch,
    stake: r.stake, paid: r.settled ? r.paid : 0,            // на Голд: ставка стола и сколько ушло победителю
    gold: { g: gold.balance(u.id), first: Boolean(u.first) },
  };
}
// отсутствующего больше пяти минут ждать нечего: партия за тем, кто остался
function sweepRoom(r) {
  if (r.guest && !r.over) {
    const now = Date.now();
    for (const s of ['host', 'guest']) if (now - r[s].at > AWAY_MS) finish(r, { winner: other(s), reason: 'away' });
  }
}
setInterval(() => {
  const now = Date.now();
  for (const [c, r] of rooms) {
    if (!r.guest) { if (now - r.host.at > WAIT_TTL) rooms.delete(c); continue; }
    sweepRoom(r);
    if (r.over && now - r.endAt > END_TTL) rooms.delete(c);
  }
  for (const [uid, h] of seen) if (now - h.at > 10 * 60e3) seen.delete(uid);
  for (const [id, inv] of invites) if (now - inv.at > INVITE_TTL) invites.delete(id);
}, 5000).unref();

// простой счётчик запросов в минуту по игроку
function limiter() {
  const m = new Map();
  return (key, max) => {
    const min = Math.floor(Date.now() / 60000), b = m.get(key);
    if (m.size > 5000) m.clear();
    if (!b || b.m !== min) { m.set(key, { m: min, n: 1 }); return true; }
    return ++b.n <= max;
  };
}

export function tavernApi({ who }) {
  const R = express.Router();
  const hit = limiter();
  const me = (req, res) => {
    const u = who(req);
    if (!u) { res.status(401).json({ error: 'не удалось опознать игрока' }); return null; }
    u.name = clean(u.name);
    u.first = gold.entry(u.id).first;     // первый вход в таверну — подарок 100 Голд
    noteAvatar(req, u.id);
    touch(u);
    return u;
  };
  const tooFast = res => res.status(429).json({ error: 'Слишком часто. Подождите минуту.' });
  // стол, за которым игрок имеет право сидеть
  const table = (req, res, u) => {
    const r = rooms.get(codeOf(req.params.code));
    if (!r) { res.status(404).json({ error: 'Стол закрылся' }); return null; }
    const seat = seatOf(r, u.id);
    if (!seat) { res.status(403).json({ error: 'Это не ваш стол' }); return null; }
    if (r.gone.has(seat)) { res.status(410).json({ error: 'Вы вышли из-за этого стола' }); return null; }
    sweepRoom(r);
    return { r, seat };
  };

  // ── зал: кто сейчас в таверне, кто ждёт, кого зовут ──────────────────────
  R.get('/online', (req, res) => {
    const u = me(req, res); if (!u) return;
    if (!hit('beat' + u.id, 90)) return tooFast(res);
    const mine = roomOf(u.id);
    if (mine && !mine.guest) mine.host.at = Date.now();       // жду соперника, не ушёл
    const now = Date.now(), players = [];
    for (const [uid, h] of seen) {
      if (uid === u.id || now - h.at > HALL_TTL) continue;
      const st = statusOf(uid);
      if (st.done) continue;                                   // досиживает оконченную партию
      players.push({ sid: h.sid, name: h.name, av: avatarOf(uid), nft: cardBadge(uid) || undefined, ...st });
    }
    players.sort((a, b) => (b.waiting ? 1 : 0) - (a.waiting ? 1 : 0) || (a.playing ? 1 : 0) - (b.playing ? 1 : 0));
    res.json({
      sid: (seen.get(u.id) || {}).sid,
      gold: { g: gold.balance(u.id), first: Boolean(u.first) },
      players: players.slice(0, 30),
      invites: [...invites.values()].filter(i => i.to === u.id).map(i => ({ id: i.id, name: i.name, game: i.game, stake: i.stake })),
      pending: [...invites.values()].some(i => i.from === u.id),
      room: pokerSummary(u.id) || dominoSummary(u.id) || (mine ? { code: mine.code, game: mine.game, open: mine.open, ready: Boolean(mine.guest) } : null),
    });
  });

  // ── позвать игрока из зала ────────────────────────────────────────────────
  R.post('/challenge', (req, res) => {
    const u = me(req, res); if (!u) return;
    if (!hit('act' + u.id, 20)) return tooFast(res);
    const b = req.body || {}, game = GAMES.includes(b.game) ? b.game : 'chess', stake = stakeOf(b.stake);
    const found = [...seen.entries()].find(([, h]) => h.sid === String(b.to || '') && Date.now() - h.at < HALL_TTL);
    if (!found || found[0] === u.id) return res.status(404).json({ error: 'Этот игрок уже ушёл из таверны' });
    const tid = found[0];
    if (liveRoom(u.id) || liveRoom(tid)) return res.status(400).json({ error: 'Вы или соперник уже за столом' });
    if (stake && !afford(u, stake)) return res.status(400).json({ error: 'Не хватает Голд на ставку' });
    for (const [id, inv] of invites) if (inv.from === u.id || inv.to === tid) invites.delete(id);   // по одному приглашению
    const id = Math.random().toString(36).slice(2, 10);
    invites.set(id, { id, from: u.id, name: u.name, to: tid, game, stake, at: Date.now() });
    res.json({ ok: true, id });
  });

  R.post('/answer', (req, res) => {
    const u = me(req, res); if (!u) return;
    const inv = invites.get(String((req.body || {}).id || ''));
    if (!inv || inv.to !== u.id) return res.status(404).json({ error: 'Приглашение устарело' });
    invites.delete(inv.id);
    if (!(req.body || {}).ok) return res.json({ ok: false });
    if (liveRoom(u.id) || liveRoom(inv.from)) return res.status(400).json({ error: 'Кто-то из вас уже за столом' });
    const stake = stakeOf(inv.stake);
    if (stake && !afford(u, stake)) return res.status(400).json({ error: 'Не хватает Голд на ставку ' + stake });
    if (inv.game === 'domino') return res.json({ ok: true, code: dominoAccept({ id: inv.from, name: inv.name }, u, c => rooms.has(c)) });   // домино: оба за один стол, остальные места — боты
    if (inv.game === 'poker') return res.json({ ok: true, code: pokerAccept({ id: inv.from, name: inv.name }, u, stake) });   // обоих — за покерный стол, ставка — малый блайнд
    const r = newRoom(inv.game, { id: inv.from, name: inv.name }, false, stake);
    r.guest = { id: u.id, name: u.name, at: Date.now() };
    r.rev++;
    rooms.set(r.code, r);
    res.json({ ok: true, code: r.code });
  });

  // покер: свои столы на 6 мест; не покерный код пропускается дальше, к шахматам, шашкам и дураку
  R.use(dominoApi({ who, taken: c => rooms.has(c), touch }));   // домино: свои столы на четверых
  R.use(pokerApi({ who, taken: c => rooms.has(c), touch }));

  // ── стол по ссылке или коду ───────────────────────────────────────────────
  R.post('/create', (req, res) => {
    const u = me(req, res); if (!u) return;
    if (!hit('act' + u.id, 20)) return tooFast(res);
    if (liveRoom(u.id)) return res.status(400).json({ error: 'Вы уже за столом' });
    const b = req.body || {}, game = GAMES.includes(b.game) ? b.game : 'chess', stake = stakeOf(b.stake);
    if (stake && !afford(u, stake)) return res.status(400).json({ error: 'Не хватает Голд на ставку' });
    const r = newRoom(game, u, b.open !== false, stake);
    rooms.set(r.code, r);
    res.json({ code: r.code, game, open: r.open, stake, gold: { g: gold.balance(u.id), first: Boolean(u.first) } });
  });

  R.post('/join', (req, res) => {
    const u = me(req, res); if (!u) return;
    if (!hit('act' + u.id, 20)) return tooFast(res);
    const r = rooms.get(codeOf((req.body || {}).code));
    if (!r) return res.status(404).json({ error: 'Такого стола нет или он уже закрылся' });
    const seat = seatOf(r, u.id);
    if (!seat && (r.guest || r.over)) return res.status(400).json({ error: 'За этим столом уже играют' });
    if (seat && r.gone.has(seat)) return res.status(400).json({ error: 'Вы вышли из-за этого стола, партия окончена' });
    if (!seat) {
      if (r.stake && !afford(u, r.stake)) return res.status(400).json({ error: 'Не хватает Голд на ставку ' + r.stake });
      r.guest = { id: u.id, name: u.name, at: Date.now() }; r.rev++;
    }
    res.json(view(r, u));
  });

  R.get('/room/:code', (req, res) => {
    const u = me(req, res); if (!u) return;
    if (!hit('poll' + u.id, 400)) return tooFast(res);
    const x = table(req, res, u); if (!x) return;
    x.r[x.seat].at = Date.now();
    res.json(view(x.r, u));
  });

  R.post('/room/:code/move', (req, res) => {
    const u = me(req, res); if (!u) return;
    if (!hit('move' + u.id, 150)) return tooFast(res);
    const x = table(req, res, u); if (!x) return;
    const { r, seat } = x;
    if (!r.guest || r.over) return res.status(400).json({ error: 'Партия окончена' });
    const isCall = r.game === 'durak' && (req.body || {}).type === 'call';   // в дураке шуллера ловят и не в свой ход
    if (!isCall && RULES[r.game].turn(r.state) !== idxOf(r, seat)) return res.status(400).json({ error: 'Сейчас не ваш ход' });
    r.mover = idxOf(r, seat);
    const err = RULES[r.game].move(r.state, req.body || {}, r);
    if (err) return res.status(400).json({ error: err });
    if (r.over) { r.endAt = Date.now(); settle(r); }             // партия кончилась на доске: стол с итогом показываем ещё 15 минут, ставка уходит победителю
    r.rev++;
    r[seat].at = Date.now();
    res.json(view(r, u));
  });

  // каждая следующая партия за столом — со сменой мест; начинают оба, когда попросят
  R.post('/room/:code/rematch', (req, res) => {
    const u = me(req, res); if (!u) return;
    if (!hit('move' + u.id, 150)) return tooFast(res);
    const x = table(req, res, u); if (!x) return;
    const { r, seat } = x;
    if (!r.guest || !r.over) return res.status(400).json({ error: 'Партия ещё идёт' });
    r[seat].at = Date.now();
    if (!r.rematch[seat]) { r.rematch[seat] = true; r.rev++; }
    if (r.rematch.host && r.rematch.guest && !r.gone.size) {
      if (r.stake) for (const s of ['host', 'guest']) gold.ensure(r[s].id, r.stake);   // у проигравшего ставку забрали — добавим бесплатно
      r.n++; r.rev++;
      r.state = RULES[r.game].fresh(); r.last = null; r.over = null; r.endAt = 0;
      r.settled = false; r.paid = 0;
      r.rematch = { host: false, guest: false };
    }
    res.json(view(r, u));
  });

  // выйти: из ожидания — стол закрывается, из партии — поражение тому, кто вышел
  R.post('/room/:code/leave', (req, res) => {
    const u = me(req, res); if (!u) return;
    const r = rooms.get(codeOf(req.params.code));
    const seat = r ? seatOf(r, u.id) : null;
    if (r && seat) {
      if (!r.guest) rooms.delete(r.code);
      else {
        if (!r.over) finish(r, { winner: other(seat), reason: 'left' });
        r.gone.add(seat);
        r.rev++;
        if (r.gone.size >= 2) rooms.delete(r.code);
      }
    }
    res.json({ ok: true });
  });

  return R;
}
