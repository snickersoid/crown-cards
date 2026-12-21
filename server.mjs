// Сервер стола: движок живёт здесь, клиент только рисует.
//
// Правила считаются исключительно на сервере: клиент не знает ни колоды, ни руки
// соперника, поэтому подсмотреть или подкрутить нечего.
//
// Партии двух видов: против бота (можно без Телеграма, для быстрой проверки) и
// PvP по очереди подбора (только из Телеграма, иначе игрока нечем опознать).

import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { newMatch, mulligan, move, view, DATA, deckError, deckFromNames, normalizeDeck } from './engine.mjs';
import { runBot } from './ai.mjs';
import * as store from './store.mjs';
import * as coll from './collection.mjs';
import * as pay from './pay.mjs';
import * as hydra from './hydra.mjs';
import * as cardnft from './cardnft.mjs';   // NFT-карты колоды Hydra Deck: значок за столом (09.12)
import * as notify from './notify.mjs';
import * as season from './season.mjs';
import * as progress from './progress.mjs';
import * as swap from './swap.mjs';
import * as crownpay from './crownpay.mjs';
import * as bets from './bets.mjs';
import * as withdraw from './withdraw.mjs';
import { isBlocked } from './blocked.mjs';   // LIDIYA 23.11.2026
import { tavernApi } from './tavern.mjs';
import * as sat from './saturday.mjs';
import * as tavernPoker from './tavern-poker.mjs';   // столы покерного турнира   // субботний турнир 08.12.2026 (saturday.mjs)

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3210);
const TOKEN = (() => {
  try {
    return (fs.readFileSync('/root/.secrets/crowncards-bot.env', 'utf8')
      .match(/CROWNCARDS_BOT_TOKEN\s*=\s*(\S+)/) || [])[1] || '';
  } catch (e) { return ''; }
})();

// Секрет моста лежит рядом с токеном бота, а не в переменных окружения: так же,
// как у остальных мостов проекта, и не теряется при перезапуске через pm2.
const BRIDGE_SECRET = (() => {
  try {
    return (fs.readFileSync('/root/.secrets/crowncards-bridge.env', 'utf8')
      .match(/CARDS_BRIDGE_SECRET\s*=\s*(\S+)/) || [])[1] || '';
  } catch (e) { return ''; }
})();

const app = express();
app.use(express.json({ limit: '64kb' }));
app.use('/play', express.static(path.join(HERE, 'web'), { maxAge: '5m' }));

app.get('/api/rt-open', (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!RT_KEY) return res.status(503).json({ ok: false });
  const now = Date.now();
  if (now - rtWinStart > 60000) { rtWinStart = now; rtWinCount = 0; }
  if (++rtWinCount > 120) return res.status(429).json({ ok: false });
  const got = Buffer.from(String(req.get('X-Rt-Key') || ''));
  const want = Buffer.from(RT_KEY);
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return res.status(401).json({ ok: false });
  const tg = String(req.query.tg || ''), since = String(req.query.since || '');
  if (!/^\d{3,20}$/.test(tg) || !/^\d{1,12}$/.test(since)) return res.status(400).json({ ok: false });
  const at = rtLast.get(tg);
  const opened = at !== undefined && at >= Number(since);
  res.json({ ok: true, opened, at: at === undefined ? null : at });
});

// ── RT-OPEN-1213: «открывал ли игрок мини-приложение после T» ────────────────
// Храним только tg-id и время последней успешной проверки подписи initData.
const RT_FILE = path.join(HERE, 'data', 'rt-seen.json');
const rtLast = new Map();
let rtSavedAt = 0, rtDirty = false;
try {
  const j = JSON.parse(fs.readFileSync(RT_FILE, 'utf8'));
  for (const [k, v] of Object.entries(j)) if (/^\d{1,20}$/.test(k) && Number.isFinite(v)) rtLast.set(k, v);
} catch (e) { /* файла ещё нет */ }
function rtSave() {
  if (!rtDirty) return;
  rtDirty = false; rtSavedAt = Date.now();
  try {
    const old = Date.now() / 1000 - 40 * 86400, o = {};
    for (const [k, v] of rtLast) { if (v < old) rtLast.delete(k); else o[k] = v; }
    const tmp = RT_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(o), { mode: 0o600 });
    fs.renameSync(tmp, RT_FILE);
  } catch (e) { rtDirty = true; }
}
setInterval(rtSave, 15000).unref();
function rtSeen(uid) {
  try {
    const now = Math.floor(Date.now() / 1000), k = String(uid);
    const prev = rtLast.get(k);
    if (prev && now - prev < 20) return;
    rtLast.set(k, now); rtDirty = true;
    if (Date.now() - rtSavedAt >= 15000) rtSave();
  } catch (e) { /* не мешаем игре */ }
}
const RT_KEY = (() => { try { return fs.readFileSync('/root/.secrets/rt-open.key', 'utf8').trim(); } catch (e) { return ''; } })();
let rtWinStart = 0, rtWinCount = 0;

// ── кто играет ───────────────────────────────────────────────────────────────
// Телеграм подписывает initData ключом бота. Проверяем подпись сами, чтобы
// нельзя было назваться чужим id и влезть в чужую партию.
function tgUser(initData) {
  if (!initData || !TOKEN) return null;
  try {
    const q = new URLSearchParams(initData);
    const hash = q.get('hash');
    if (!hash) return null;
    q.delete('hash');
    const check = [...q.entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1))
      .map(([k, v]) => k + '=' + v).join('\n');
    const secret = crypto.createHmac('sha256', 'WebAppData').update(TOKEN).digest();
    const sig = crypto.createHmac('sha256', secret).update(check).digest('hex');
    if (sig !== hash) return null;
    const authDate = Number(q.get('auth_date') || 0);
    if (Date.now() / 1000 - authDate > 86400) return null; // сутки, потом пусть перезайдёт
    const u = JSON.parse(q.get('user') || 'null');
    if (!u || !u.id) return null;
    rtSeen(u.id);
    return { id: String(u.id), name: u.first_name || u.username || 'Игрок', start: q.get('start_param') || '' };
  } catch (e) { return null; }
}

// Ключ моста бот → сервер (вход по «Старт»): производный от токена, наружу не уходит.
const INTERNAL = TOKEN ? crypto.createHmac('sha256', 'cc-internal').update(TOKEN).digest('hex') : '';
const refTried = new Set();

// Для стола против бота Телеграм не обязателен: тогда игрок опознаётся
// случайным ключом, который клиент хранит у себя.
function who(req) {
  const tg = tgUser(req.get('X-Tg-Init') || (req.body && req.body.initData));
  if (tg && isBlocked(tg.id)) return null;   // LIDIYA 23.11.2026: заблокированный id
  if (tg) {
    // Язык стола — чтобы бот писал этому игроку на нём же.
    notify.rememberLang(tg.id, req.get('X-Lang'));
    // Открыл игру по реф-ссылке (?startapp=r<id>): засчитываем на сервере с первого же запроса,
    // не полагаясь на отдельный вызов из клиента.
    if (/^r\d+$/i.test(tg.start) && !refTried.has(tg.id)) {
      refTried.add(tg.id);
      try { progress.attachRef(tg.id, tg.start, 'app', tg.name); } catch (e) { console.error('[реф]', e.message); }
    }
    return { ...tg, tg: true };
  }
  const guest = String(req.get('X-Guest') || (req.body && req.body.guest) || '').slice(0, 40);
  return guest ? { id: 'g:' + guest, name: 'Гость', tg: false } : null;
}

// ── защита от накрутки ───────────────────────────────────────────────────────
// Гостевой ключ выдаёт себе браузер, поэтому новых «игроков» можно наделать
// сколько угодно. Пока коллекция ни на что не влияла, это было безобидно, а
// теперь гость мог бы фармить паки и переливать карты обменом на основной
// аккаунт. Поэтому всё, что ДАЁТ ценность или выпускает её наружу, требует
// Телеграма. Играть гостю по-прежнему можно: стартовый набор у него есть.
function needTg(u, res) {
  if (u.tg) return true;
  res.status(403).json({ error: 'Для этого нужно зайти через Телеграм: гостевой вход годится только для пробной игры' });
  return false;
}

// Простое ограничение частоты: защищает от случайного цикла в клиенте и от
// грубого перебора. Считаем по игроку, а не по адресу: за одним адресом может
// сидеть целый дом.
const hits = new Map();
setInterval(() => hits.clear(), 60 * 1000).unref();
function tooFast(u, res, limit = 90) {
  const k = u ? u.id : 'anon';
  const n = (hits.get(k) || 0) + 1;
  hits.set(k, n);
  if (n > limit) {
    res.status(429).json({ error: 'Слишком часто. Подождите минуту.' });
    return true;
  }
  return false;
}

// ── хранилище партий ─────────────────────────────────────────────────────────
// Партии лежат в общем файле, а не только в памяти: перезапуск сервиса больше
// не убивает идущие матчи, и есть что показать при разборе спора.
const games = store.matches();
const TTL = 6 * 60 * 60 * 1000;
const TURN_MS = 90 * 1000;   // столько даётся на ход в PvP
const MISS_MAX = 3;          // три пропущенных хода подряд это техническое поражение

setInterval(() => {
  const now = Date.now();
  for (const [id, g] of Object.entries(games)) if (now - g.at > TTL) delete games[id];
  for (const [k, q] of queue) if (now - q.at > 3 * 60 * 1000) queue.delete(k);
}, 60 * 1000).unref();

const nid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const queue = new Map(); // id игрока → {side, at, league}

// Лига по наличию Гидр. Когда владельцев NFT станет много, лиги можно свести
// обратно, поэтому разделение живёт в одном месте.
function leagueOf(uid) { return store.nft(uid) > 0 ? 'nft' : 'open'; }
// Бонусы Гидр действуют только внутри своей лиги: в открытой они выключены,
// даже если NFT у игрока есть.
function nftFor(uid, league) { return league === 'nft' ? store.nft(uid) : 0; }
// Иммунитет к погоде объявляется заранее в профиле, а не перед каждой партией:
// лишний экран перед матчем никому не нужен.
function wxFor(uid, league) {
  return league === 'nft' ? (store.player(uid).wxImmune || '') : '';
}

// Если игрок собрал свою колоду, играем ею. Иначе колодой по умолчанию:
// новичок не должен сначала строить колоду, чтобы попробовать игру.
function deckFor(uid, side) {
  const saved = store.getDeck(uid, side);
  if (!saved) return null;
  const deck = normalizeDeck(saved);
  // Правила колоды и владение картами проверяем ЗАНОВО перед каждой партией:
  // карту могли сжечь или слить уже после сохранения колоды.
  if (deckError(side, deck)) return null;
  if (coll.ownsDeck(uid, deck)) return null;
  return deckFromNames(deck);
}

// Итог засчитывается один раз: reply вызывается на каждый запрос, включая опрос.
function settle(g) {
  if (!g.st.over || g.settled) return;
  g.settled = true;
  g.bet = null;
  bets.settle(g);
  // В историю пишем всё, включая партии с ботом: игроку полезно видеть свои
  // тренировки. А в счёт побед идут только партии с людьми.
  if (g.pvp) {
    for (const k of ['a', 'b']) {
      const uid = g.players[k];
      if (uid) store.recordResult(uid, g.st.winner === k);
    }
    // Очки сезона идут только за партии между участниками турнира.
    if (g.players.a && g.players.b) season.recordMatch(g.players.a, g.players.b, g.st.winner);
  }
  for (const k of ['a', 'b']) {
    const uid = g.players[k];
    if (!uid) continue;
    progress.bump(uid, 'play');
    if (g.pvp) progress.bump(uid, 'pvp');
    if (g.st.winner === k) progress.bump(uid, 'win');
  }
  for (const k of ['a', 'b']) {
    const uid = g.players[k];
    if (!uid) continue;
    const foe = k === 'a' ? 'b' : 'a';
    store.pushHistory(uid, {
      at: Date.now(), pvp: !!g.pvp, foe: g.names[foe] || 'Бот',
      side: g.st.p[k].side, won: g.st.winner === k, draw: !g.st.winner,
      rounds: g.st.wins[k] + ':' + g.st.wins[foe],
      score: g.st.score[k] + ':' + g.st.score[foe],
      league: g.league || 'open',
    });
  }
  store.save();
  for (const k of ['a', 'b']) {
    const uid = g.players[k];
    if (!uid) continue;
    const st = store.stats(uid);
    notify.matchOver(uid, g.st.winner === k, st.wins, st.losses).catch(() => {});
  }
}

function seatOf(g, uid) {
  if (g.players.a === uid) return 'a';
  if (g.players.b === uid) return 'b';
  return null;
}

// Часы идут только в PvP: бот не заставляет ждать, торопить игрока незачем.
function tick(g) {
  if (!g.pvp || g.st.over) return;
  if (g.bet) { bets.tickBreak(g, TURN_MS); return; }
  if (Date.now() < g.deadline) return;
  // Если кто-то не разобрался с муллиганом, партия иначе не начнётся вовсе.
  if (g.st.phase === 'mulligan') {
    for (const k of ['a', 'b']) if (!g.st.p[k].mulliganDone) mulligan(g.st, k, []);
    g.deadline = Date.now() + TURN_MS;
    return;
  }
  const k = g.st.turn;
  g.miss[k] = (g.miss[k] || 0) + 1;
  if (g.miss[k] >= MISS_MAX) {
    g.st.over = true;
    g.st.winner = k === 'a' ? 'b' : 'a';
    g.st.log.push({ t: 'timeoutLoss', k });
    return;
  }
  const before = g.st.round;
  try { move(g.st, k, { type: 'pass' }); g.st.log.push({ t: 'timeoutPass', k }); }
  catch (e) { /* уже спасовал или партия кончилась */ }
  g.deadline = Date.now() + TURN_MS;
  if (g.stake && !g.st.over && g.st.round !== before) bets.startBreak(g);
}

// Партии со ставками доигрываются по таймерам, даже если оба ушли: банк не должен зависнуть.
setInterval(() => {
  for (const g of Object.values(games)) {
    if (!g.pvp || !(g.stake || g.sat) || g.settled) continue;   // партии субботнего турнира тоже доигрываются по таймерам
    try { tick(g); settle(g); } catch (e) { console.error('[ставки] таймер:', e.message); }
  }
}, 5000).unref();

// Кого и когда звать: если человек только что был в игре, уведомление лишнее.
const SEEN_QUIET_MS = 45 * 1000;

function maybeCallTurn(g) {
  if (!g.pvp || g.st.over || g.st.phase !== 'play') return;
  const k = g.st.turn;
  const uid = g.players[k];
  if (!uid) return;
  if (g.called === k) return;                          // за этот ход уже звали
  const seen = (g.seen && g.seen[k]) || 0;
  if (Date.now() - seen < SEEN_QUIET_MS) return;       // он и так смотрит
  g.called = k;
  const foe = g.names[k === 'a' ? 'b' : 'a'] || 'Соперник';
  notify.yourTurn(uid, foe, (g.deadline - Date.now()) / 1000).catch(() => {});
}

function reply(res, id, g, seat) {
  g.at = Date.now();
  if (!g.seen) g.seen = {};
  g.seen[seat] = Date.now();
  // Партия изменилась, значит её надо записать на диск. Запись отложенная,
  // так что пометка на каждом запросе ничего не стоит.
  store.touch();
  settle(g);
  const v = view(g.st, seat);
  res.json({
    id, seat, pvp: !!g.pvp,
    foeName: g.pvp ? (g.names[seat === 'a' ? 'b' : 'a'] || 'Соперник') : 'Бот',
    secondsLeft: g.pvp && !g.st.over && !g.bet ? Math.max(0, Math.round((g.deadline - Date.now()) / 1000)) : null,
    ...v,
    stake: g.stake ? bets.view(g, seat) : null,
  });
}

function needGame(req, res) {
  const g = games[req.params.id];
  if (!g) { res.status(404).json({ error: 'партия не найдена' }); return null; }
  const u = who(req);
  if (!u) { res.status(401).json({ error: 'не удалось опознать игрока' }); return null; }
  // Опрос стола идёт раз в две секунды, поэтому потолок здесь выше.
  if (tooFast(u, res, 200)) return null;
  const seat = seatOf(g, u.id);
  if (!seat) { res.status(403).json({ error: 'это не ваша партия' }); return null; }
  const before = g.st.turn;
  tick(g);
  if (g.st.turn !== before) g.called = null;   // ход перешёл, звать можно снова
  return { g, seat };
}

// ── стол против бота ─────────────────────────────────────────────────────────
app.post('/api/new', (req, res) => {
  const u = who(req);
  if (!u) return res.status(401).json({ error: 'не удалось опознать игрока' });
  const side = req.body && req.body.side === 'walkers' ? 'walkers' : 'crown';
  const foeSide = side === 'crown' ? 'walkers' : 'crown';
  const league = leagueOf(u.id);
  const st = newMatch({ sideA: side, sideB: foeSide, deckA: deckFor(u.id, side),
    nftA: nftFor(u.id, league), wxA: wxFor(u.id, league) });
  const weak = [...st.p.b.hand].sort((x, y) => x.base - y.base).slice(0, 2).map((c) => c.uid);
  mulligan(st, 'b', weak);
  const id = nid();
  const g = { st, at: Date.now(), pvp: false, players: { a: u.id, b: null },
    names: { a: u.name, b: 'Бот' }, miss: {}, deadline: 0 };
  games[id] = g;
  store.touch();
  reply(res, id, g, 'a');
});

// ── подбор соперника ─────────────────────────────────────────────────────────
app.post('/api/queue', (req, res) => {
  const u = who(req);
  if (!u) return res.status(401).json({ error: 'не удалось опознать игрока' });
  // Гостей пускаем тоже: иначе партию двух человек не проверить из браузера,
  // а на тестовом столе ставок нет. Из Телеграма приходит настоящее имя.
  const side = req.body && req.body.side === 'walkers' ? 'walkers' : 'crown';
  // Стол по анте: 0 — без ставки. Ставка только у игроков из Телеграма и только при хватающем балансе.
  const stake = bets.ANTES.includes(Number(req.body && req.body.stake)) ? Number(req.body.stake) : 0;
  if (stake && !bets.canSit(u.id, stake)) return res.status(400).json({ error: 'Не хватает CROWN на балансе' });

  // Уже сидим в партии, которая идёт: возвращаем её, а не создаём вторую.
  for (const [id, g] of Object.entries(games)) {
    if (g.pvp && !g.st.over && seatOf(g, u.id)) return reply(res, id, g, seatOf(g, u.id));
  }

  const league = leagueOf(u.id);
  for (const [oid, q] of queue) {
    if (oid === u.id || q.league !== league || (q.stake || 0) !== stake) continue;
    if (stake && (bets.sameOwner(oid, u.id) || !bets.canSit(oid, stake))) continue;
    queue.delete(oid);
    const st = newMatch({ sideA: q.side, sideB: side,
      deckA: deckFor(oid, q.side), deckB: deckFor(u.id, side),
      nftA: nftFor(oid, league), nftB: nftFor(u.id, league),
      wxA: wxFor(oid, league), wxB: wxFor(u.id, league) });
    const id = nid();
    const g = { st, at: Date.now(), pvp: true, players: { a: oid, b: u.id }, league,
      names: { a: q.name, b: u.name }, miss: {}, deadline: Date.now() + TURN_MS };
    if (stake && !bets.open(g, stake)) continue;        // кому-то не хватило — ищем дальше, никто не заплатил
    games[id] = g;
  store.touch();
    notify.matchFound(oid, u.name).catch(() => {});
    notify.matchFound(u.id, q.name).catch(() => {});
    return reply(res, id, g, 'b');
  }
  queue.set(u.id, { side, at: Date.now(), name: u.name, league, stake });
  const mine = [...queue.values()].filter((q) => q.league === league && (q.stake || 0) === stake).length;
  res.json({ status: 'waiting', inQueue: mine, league, stake });
});

// ── игра с конкретным человеком по коду ──────────────────────────────────────
// Случайный подбор бесполезен, пока играющих двое: они просто не встретятся.
// Поэтому есть комната с коротким кодом, который можно переслать.
const rooms = new Map();
const CODE_TTL = 30 * 60 * 1000;

function makeCode() {
  const abc = 'ACDEFGHJKLMNPQRTUVWXY3479'; // без похожих друг на друга знаков
  let c;
  do { c = Array.from({ length: 4 }, () => abc[Math.floor(Math.random() * abc.length)]).join(''); }
  while (rooms.has(c));
  return c;
}

app.post('/api/room/create', (req, res) => {
  const u = who(req);
  if (!u) return res.status(401).json({ error: 'не удалось опознать игрока' });
  const now = Date.now();
  for (const [c, r] of rooms) if (now - r.at > CODE_TTL || r.host === u.id) rooms.delete(c);
  const side = req.body && req.body.side === 'walkers' ? 'walkers' : 'crown';
  const code = makeCode();
  rooms.set(code, { host: u.id, name: u.name, side, at: now });
  res.json({ status: 'room', code });
});

app.post('/api/room/join', (req, res) => {
  const u = who(req);
  if (!u) return res.status(401).json({ error: 'не удалось опознать игрока' });
  const code = String((req.body && req.body.code) || '').trim().toUpperCase();
  const r = rooms.get(code);
  if (!r) return res.status(404).json({ error: 'Такой комнаты нет или код уже устарел' });
  if (r.host === u.id) return res.status(400).json({ error: 'Это ваш собственный код' });
  rooms.delete(code);
  const side = req.body && req.body.side === 'walkers' ? 'walkers' : 'crown';
  const both = leagueOf(r.host) === 'nft' && leagueOf(u.id) === 'nft' ? 'nft' : 'open';
  const st = newMatch({ sideA: r.side, sideB: side,
    deckA: deckFor(r.host, r.side), deckB: deckFor(u.id, side),
    nftA: nftFor(r.host, both), nftB: nftFor(u.id, both),
    wxA: wxFor(r.host, both), wxB: wxFor(u.id, both) });
  const id = nid();
  const g = { st, at: Date.now(), pvp: true, players: { a: r.host, b: u.id }, league: both,
    names: { a: r.name, b: u.name }, miss: {}, deadline: Date.now() + TURN_MS };
  games[id] = g;
  store.touch();
  notify.matchFound(r.host, u.name).catch(() => {});
  reply(res, id, g, 'b');
});

app.post('/api/queue/leave', (req, res) => {
  const u = who(req);
  if (u) queue.delete(u.id);
  res.json({ status: 'left' });
});

// Ждущий в очереди спрашивает, не нашёлся ли соперник.
app.get('/api/queue/check', (req, res) => {
  const u = who(req);
  if (!u) return res.status(401).json({ error: 'не удалось опознать игрока' });
  for (const [id, g] of Object.entries(games)) {
    const seat = seatOf(g, u.id);
    if (g.pvp && !g.st.over && seat) { tick(g); return reply(res, id, g, seat); }
  }
  const lg = leagueOf(u.id);
  const st0 = (queue.get(u.id) || {}).stake || 0;
  const mine = [...queue.values()].filter((q) => q.league === lg && (q.stake || 0) === st0).length;
  res.json({ status: queue.has(u.id) ? 'waiting' : 'idle', inQueue: mine, league: lg, stake: st0 });
});

// ── справочные ручки ────────────────────────────────────────────────────────
// Стоят ВЫШЕ /api/:id намеренно: иначе «me» и «top» уедут в него как номер партии.
app.get('/api/me', (req, res) => {
  const u = who(req);
  if (!u) return res.status(401).json({ error: 'не удалось опознать игрока' });
  const p = store.player(u.id, u.tg ? u.name : undefined);
  res.json({ name: p.name, tg: u.tg, stats: p.stats, decks: p.decks || {},
    wxImmune: p.wxImmune || '',
    nft: store.nft(u.id), cards: cardnft.badge(u.id), league: leagueOf(u.id), wallet: p.wallet || '', crown: crownpay.balance(u.id), withdrawable: store.withdrawable(p),
    payReady: pay.ready() });
});

app.post('/api/deck', (req, res) => {
  const u = who(req);
  if (!u) return res.status(401).json({ error: 'не удалось опознать игрока' });
  const side = req.body && req.body.side === 'walkers' ? 'walkers' : 'crown';
  const deck = normalizeDeck((req.body && req.body.cards) || []);
  const err = deckError(side, deck);
  if (err) return res.status(400).json({ error: err });
  store.player(u.id, u.tg ? u.name : undefined);
  const lack = coll.ownsDeck(u.id, deck);
  if (lack) return res.status(400).json({ error: lack });
  store.setDeck(u.id, side, deck);
  store.save();
  res.json({ ok: true, size: deck.length });
});

app.get('/api/top', (_req, res) => res.json({ top: store.top(10) }));

// ── приглашения, задания, обмен ─────────────────────────────────────────────
app.get('/api/refs', (req, res) => {
  const u = meOr401(req, res);
  if (u) res.json(progress.refInfo(u.id));
});

app.post('/api/refs/attach', (req, res) => {
  const u = meOr401(req, res);
  if (!u) return;
  const by = progress.attachRef(u.id, (req.body && req.body.code) || '');
  res.json({ ok: Boolean(by), invitedBy: by });
});

// Мост для бота: только с этой машины и только с ключом. Бот сообщает о входе по «Старт».
function internalOk(req, res) {
  const ok = INTERNAL && req.get('X-Internal') === INTERNAL;
  if (!ok) res.status(403).json({ error: 'нет доступа' });
  return ok;
}
app.post('/api/internal/start', (req, res) => {
  if (!internalOk(req, res)) return;
  const b = req.body || {};
  const uid = String(b.uid || '');
  if (!/^\d+$/.test(uid)) return res.status(400).json({ error: 'нет uid' });
  if (isBlocked(uid)) return res.status(403).json({ error: 'blocked' });   // LIDIYA 23.11.2026
  const p = store.player(uid, b.name || undefined);    // вход в бота = регистрация
  if (!p.botAt) { p.botAt = Date.now(); store.touch(); }
  if (b.lang) notify.rememberLang(uid, b.lang);
  const by = /^r\d+$/i.test(String(b.code || '')) ? progress.attachRef(uid, b.code, 'bot', b.name) : null;
  store.save();
  const inv = p.ref ? store.player(p.ref) : null;
  res.json({ attached: Boolean(by), invitedBy: p.ref || null, inviterName: inv ? inv.name : '' });
});
// /testtour в боте (09.12): пересоздать тестовый покерный турнир, только Алексей (<ADMIN_TG_ID>)
app.post('/api/internal/testtour', (req, res) => {
  if (!internalOk(req, res)) return;
  const uid = String((req.body && req.body.uid) || '');
  if (!['<ADMIN_TG_ID>','<ADMIN_TG_ID>','446223925'].includes(uid)) return res.status(403).json({ error: 'нет доступа' });
  const mtt = Boolean(req.body && req.body.mtt);   // /testtour mtt: MTT с 20 ботами (09.12)
  const j = sat.testReset(uid, { mtt });
  if (mtt && j.ok) { const k = sat.testSit(uid, (req.body && req.body.name) || ''); if (k && k.error) return res.status(400).json(k); }
  res.status(j.error ? 400 : 200).json(j);
});
app.get('/api/internal/refs/:uid', (req, res) => {
  if (!internalOk(req, res)) return;
  res.json(progress.refInfo(String(req.params.uid)));
});

app.get('/api/tasks', (req, res) => {
  const u = meOr401(req, res);
  if (u) res.json({ tasks: progress.tasks(u.id) });
});

app.post('/api/tasks/claim', (req, res) => {
  const u = meOr401(req, res);
  if (!u || !needTg(u, res)) return;
  const r = progress.claim(u.id, (req.body && req.body.id) || '');
  if (r.error) return res.status(400).json(r);
  res.json(r);
});

app.get('/api/swap', (req, res) => {
  const u = meOr401(req, res);
  if (u) res.json({ offers: swap.list(u.id) });
});

app.post('/api/swap/create', (req, res) => {
  const u = meOr401(req, res);
  if (!u || !needTg(u, res)) return;
  const b = req.body || {};
  const r = swap.create(u.id, b.give || [], b.wantName || '', b.wantTier);
  if (r.error) return res.status(400).json(r);
  res.json(r);
});

app.post('/api/swap/accept', (req, res) => {
  const u = meOr401(req, res);
  if (!u || !needTg(u, res)) return;
  const b = req.body || {};
  const r = swap.accept(u.id, b.id || '', b.pay || []);
  if (r.error) return res.status(400).json(r);
  res.json(r);
});

app.post('/api/swap/cancel', (req, res) => {
  const u = meOr401(req, res);
  if (!u) return;
  const r = swap.cancel(u.id, (req.body && req.body.id) || '');
  if (r.error) return res.status(400).json(r);
  res.json(r);
});

app.get('/api/history', (req, res) => {
  const u = who(req);
  if (!u) return res.status(401).json({ error: 'не удалось опознать игрока' });
  res.json({ history: store.history(u.id) });
});

// ── коллекция ───────────────────────────────────────────────────────────────
// Коллекция пока живёт отдельно от партий: пойдёт ли сила уровней в рейтинг,
// владелец решает отдельно, поэтому колода по-прежнему играет базовыми силами.
function meOr401(req, res) {
  const u = who(req);
  if (!u) { res.status(401).json({ error: 'не удалось опознать игрока' }); return null; }
  if (tooFast(u, res)) return null;
  return u;
}

app.get('/api/collection', (req, res) => {
  const u = meOr401(req, res);
  if (u) res.json(coll.collection(u.id, u.tg ? u.name : undefined));
});

// Бесплатный пак кладётся в сундук, а не вскрывается сразу.
app.post('/api/pack/free', (req, res) => {
  const u = meOr401(req, res);
  if (!u || !needTg(u, res)) return;
  const r = coll.claimFree(u.id);
  if (r.error) return res.status(400).json(r);
  res.json(r);
});

app.post('/api/pack/open', (req, res) => {
  const u = meOr401(req, res);
  if (!u) return;
  const r = coll.openFromChest(u.id, (req.body && req.body.itemId) || 0);
  if (r.error) return res.status(400).json(r);
  progress.bump(u.id, 'open');
  res.json(r);
});

// Покупка пака: сервер выставляет счёт, товар выдаётся только после того,
// как деньги видны в цепочке. Кнопка «купил» ничего не выдаёт.
app.post('/api/pack/buy', (req, res) => {
  const u = meOr401(req, res);
  if (!u || !needTg(u, res)) return;
  const r = pay.createInvoice(u.id, 'pack', (req.body && req.body.name) || '');
  if (r.error) return res.status(400).json(r);
  res.json(r);
});

// ── турнир ──────────────────────────────────────────────────────────────────
app.get('/api/season', (req, res) => {
  const u = who(req);
  res.json(season.view(u ? u.id : ''));
});

app.post('/api/season/join', (req, res) => {
  const u = meOr401(req, res);
  if (!u || !needTg(u, res)) return;
  if (season.joined(u.id)) return res.status(400).json({ error: 'Вы уже в турнире' });
  const r = pay.createInvoice(u.id, 'entry', 'season');
  if (r.error) return res.status(400).json(r);
  res.json(r);
});

// ── баланс CROWN: пополнение через CrownPay (CROWN или GRAM), покупка паков с баланса ──
app.get('/api/crownpay/info', async (req, res) => {
  const u = meOr401(req, res);
  if (!u) return;
  res.json({ ready: crownpay.ready() && u.tg, rate: await crownpay.getRate(), balance: crownpay.balance(u.id),
    min: crownpay.MIN_CROWN, max: crownpay.MAX_CROWN });
});
app.post('/api/crownpay/quote', async (req, res) => {
  const u = meOr401(req, res);
  if (!u) return;
  const b = req.body || {};
  const r = await crownpay.quote(u.id, b.crown, b.pay, b.wallet, b.purpose);
  if (r.error) return res.status(400).json(r);
  res.json(r);
});
app.get('/api/crownpay/status/:qid', (req, res) => {
  const u = who(req);
  if (!u) return res.status(401).json({ error: 'не удалось опознать игрока' });
  const r = crownpay.status(u.id, String(req.params.qid || ''));
  if (r.error) return res.status(404).json(r);
  res.json(r);
});
// Подтверждение оплаты от хаба Crown Miner — по ключу CrownPay, без Телеграма.
app.post('/api/crownpay/fulfil', (req, res) => {
  const r = crownpay.fulfil(req.headers, req.body);
  res.status(r.status).json(r.body);
});
// ── вывод CROWN на привязанный кошелёк через хаб CrownPay (правила и стоп-кран — в withdraw.mjs) ──
const wdHits = new Map();
setInterval(() => wdHits.clear(), 60 * 1000).unref();
app.get('/api/withdraw/info', (req, res) => {
  const u = meOr401(req, res);
  if (!u) return;
  if (!u.tg) return res.json({ ready: false, enabled: false });
  res.json(withdraw.info(u.id));
});
app.post('/api/withdraw/request', (req, res) => {
  const u = meOr401(req, res);
  if (!u || !needTg(u, res)) return;
  const n = (wdHits.get(u.id) || 0) + 1;
  wdHits.set(u.id, n);
  if (n > 5) return res.status(429).json({ error: 'Слишком много попыток вывода, подождите минуту' });
  const r = withdraw.request(u.id, req.body && req.body.amount);
  if (r.error) return res.status(400).json(r);
  res.json(r);
});
app.post('/api/withdraw/cancel', (req, res) => {
  const u = meOr401(req, res);
  if (!u || !needTg(u, res)) return;
  const r = withdraw.cancel(u.id, req.body && req.body.id);
  if (r.error) return res.status(400).json(r);
  res.json(r);
});
// Админ: список заявок и решения (кнопки в боте, CLI wd-admin.mjs). Только с ключом моста.
app.get('/api/internal/wd/list', (req, res) => {
  if (!internalOk(req, res)) return;
  res.json(withdraw.adminList(req.query.all === '1'));
});
app.post('/api/internal/wd/act', (req, res) => {
  if (!internalOk(req, res)) return;
  const b = req.body || {};
  const r = withdraw.act(b.id, String(b.act || ''), b.by);
  if (r.error) return res.status(400).json(r);
  res.json(r);
});

app.post('/api/pack/buycrown', async (req, res) => {
  const u = meOr401(req, res);
  if (!u) return;
  const pack = coll.packByName((req.body && req.body.name) || '');
  if (!pack || !pack.priceGram) return res.status(400).json({ error: 'Такого пака нет' });
  const price = await crownpay.crownPrice(pack.priceGram);
  if (!price) return res.status(503).json({ error: 'Курс CROWN недоступен, попробуйте позже' });
  if (!crownpay.spend(u.id, price)) return res.status(400).json({ error: 'Не хватает CROWN на балансе' });
  coll.grantPack(u.id, pack.name, 'paid');
  progress.refPaid(u.id, pack.priceGram);
  console.log('[crownpay] пак', pack.name, 'за', price, 'CROWN, игрок', u.id);
  res.json({ ok: true, price, balance: crownpay.balance(u.id) });
});

app.get('/api/pack/invoice/:inv', (req, res) => {
  const u = meOr401(req, res);
  if (!u) return;
  const r = pay.invoiceStatus(u.id, String(req.params.inv || '').toUpperCase());
  if (r.error) return res.status(404).json(r);
  res.json(r);
});

// Кошелёк и Гидры: проверка идёт тем же путём, что и в городе.
app.post('/api/wallet', async (req, res) => {
  const u = meOr401(req, res);
  if (!u) return;
  const r = await hydra.bind(u.id, (req.body && req.body.address) || '');
  if (r.error) return res.status(400).json(r);
  const c = await cardnft.sync(u.id, r.wallet);           // карты колоды — тем же правилом «один NFT = один аккаунт»
  res.json({ ...r, cards: c.cards, cardsTaken: c.taken });
});

// Выбор погоды-иммунитета: только для владельцев двух Гидр и только вне партии.
app.post('/api/wallet/weather', (req, res) => {
  const u = meOr401(req, res);
  if (!u) return;
  const line = String((req.body && req.body.line) || '');
  const ok = ['ближний', 'дальний', 'осадная', ''].includes(line);
  if (!ok) return res.status(400).json({ error: 'Такой линии нет' });
  if (store.nft(u.id) < 2) return res.status(403).json({ error: 'Нужны две Гидры' });
  store.player(u.id).wxImmune = line;
  store.touch(); store.save();
  res.json({ ok: true, line });
});

app.post('/api/wallet/refresh', async (req, res) => {
  const u = meOr401(req, res);
  if (!u) return;
  const r = await hydra.refresh(u.id);
  if (r.error) return res.status(400).json(r);
  const c = await cardnft.sync(u.id, r.wallet);
  res.json({ ...r, cards: c.cards, cardsTaken: c.taken });
});

app.post('/api/collection/burn', (req, res) => {
  const u = meOr401(req, res);
  if (!u) return;
  const r = coll.burn(u.id, (req.body && req.body.ids) || []);
  if (r.error) return res.status(400).json(r);
  res.json(r);
});

app.post('/api/collection/merge', (req, res) => {
  const u = meOr401(req, res);
  if (!u) return;
  const r = coll.merge(u.id, (req.body && req.body.ids) || []);
  if (r.error) return res.status(400).json(r);
  res.json(r);
});

app.post('/api/collection/buy', (req, res) => {
  const u = meOr401(req, res);
  if (!u) return;
  const r = coll.buy(u.id, (req.body && req.body.name) || '', (req.body && req.body.tier) || 0);
  if (r.error) return res.status(400).json(r);
  res.json(r);
});

// Мост к Crownville ещё не подключён, но ручка готова: когда появится
// проверка Гидр, счёт будет проставляться сюда, а не переписыванием файла.
app.post('/api/internal/nft', (req, res) => {
  const want = BRIDGE_SECRET;
  if (!want || String(req.get('X-Sync-Key') || '') !== want) {
    return res.status(403).json({ error: 'forbidden' });
  }
  const uid = String((req.body && req.body.uid) || '');
  const n = Math.max(0, Math.min(3, Number((req.body && req.body.nft) || 0)));
  if (!uid) return res.status(400).json({ error: 'нет игрока' });
  store.setNft(uid, n);
  store.save();
  res.json({ ok: true, uid, nft: n, league: leagueOf(uid) });
});

app.get('/api/meta/cards', (_req, res) => res.json(DATA));

// ── таверна: шахматы, шашки и дурак между людьми (по ссылке или с тем, кто в зале) ──
// Выше /api/:id: иначе «online» уедет туда как номер партии.
// субботний покерный турнир: столы — в tavern-poker.mjs, запись, деньги и призы — в saturday.mjs
sat.init({ poker: tavernPoker });
app.use('/api/sat', sat.api({ who }));
app.use('/api/tavern', tavernApi({ who }));

// ── ходы ─────────────────────────────────────────────────────────────────────
app.get('/api/:id', (req, res) => {
  const x = needGame(req, res);
  if (x) reply(res, req.params.id, x.g, x.seat);
});

app.post('/api/:id/mulligan', (req, res) => {
  const x = needGame(req, res);
  if (!x) return;
  const uids = Array.isArray(req.body && req.body.uids) ? req.body.uids.slice(0, 2) : [];
  try {
    mulligan(x.g.st, x.seat, uids);
    if (!x.g.pvp && x.g.st.turn === 'b') runBot(x.g.st, 'b');
    if (x.g.pvp) x.g.deadline = Date.now() + TURN_MS;
    reply(res, req.params.id, x.g, x.seat);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post('/api/:id/move', (req, res) => {
  const x = needGame(req, res);
  if (!x) return;
  const { g, seat } = x;
  if (g.bet) return res.status(400).json({ error: 'Идут ставки между раундами' });
  const roundBefore = g.st.round;
  try {
    move(g.st, seat, req.body || {});
    if (g.stake && !g.st.over && g.st.round !== roundBefore) bets.startBreak(g);
    g.miss[seat] = 0;
    g.called = null;
    if (g.pvp) {
      g.deadline = Date.now() + TURN_MS;
    } else {
      // Бот доигрывает свою часть сразу, чтобы клиент получил готовую позицию.
      let guard = 0;
      while (!g.st.over && g.st.turn === 'b' && g.st.phase === 'play' && guard++ < 40) {
        const before = g.st.round;
        runBot(g.st, 'b');
        if (g.st.round !== before) break;
        if (g.st.p.b.passed && !g.st.p.a.passed) break;
      }
    }
    maybeCallTurn(g);
    reply(res, req.params.id, g, seat);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// Торги между раундами: продолжить / ответить / поднять / сбросить.
app.post('/api/:id/bet', (req, res) => {
  const x = needGame(req, res);
  if (!x) return;
  const err = bets.act(x.g, x.seat, req.body || {}, TURN_MS);
  if (err) return res.status(400).json({ error: err });
  store.touch(); store.save();
  reply(res, req.params.id, x.g, x.seat);
});

// Сдаться: в PvP это единственный честный способ уйти, не подвесив соперника.
app.post('/api/:id/resign', (req, res) => {
  const x = needGame(req, res);
  if (!x) return;
  x.g.st.over = true;
  x.g.st.winner = x.seat === 'a' ? 'b' : 'a';
  x.g.st.log.push({ t: 'resign', k: x.seat });
  reply(res, req.params.id, x.g, x.seat);
});

app.get('/healthz', (_req, res) => res.json({ ok: true, games: Object.keys(games).length, queue: queue.size }));

app.listen(PORT, '127.0.0.1', () => console.log('стол поднят на :' + PORT));
