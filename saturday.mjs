// Субботний ПОКЕРНЫЙ турнир Crown Cards (Олег 08.12.2026: турнир — покер, а не дуэль).
// 11.12.2026 (слово владельца): ОДИН турнир, вход один — 50 CROWN; ребаи (обычный и двойной) в первый час, аддон на перерыве,
// гарантированный фонд GTD 10 000 CROWN (оверлей за счёт организатора), призы по стандартной таблице (≈13% поля, минимум 3 места),
// комиссии нет. Всегда мультистоловой (mtt.mjs). Закрытый тест с реальными CROWN и возвратом — S().rt (tid 'rt').
// Каждую субботу 19:00 МСК (до 11.12 были три турнира 10 / 50 / 200 — отменено).
// Взнос — только выводимые CROWN, уходит с баланса в эскроу (как покер на CROWN, crownpoker.mjs).
// Подтверждение «Я здесь» 18:30–18:55; не подтвердил — взнос назад, выбыл.
// Меньше 8 подтвердивших в турнире — отмена, всем взнос назад целиком.
// Игра: техасский холдем, у всех по 1500 турнирных фишек, столы по 6, блайнды растут каждые 10 минут,
// выбывших убираем, столы сливаются до финального. Места — по порядку вылета.
// Фонд = взносы − 5% (в crownpay.feeTotal / satFees), призы 50/30/20 сразу после турнира.
// CROWN за столом не ходят: деньги — только взносы и призы. Фишки после перезапуска берём из снимка
// на начало последней раздачи каждого стола (раздача, шедшая в момент падения, не засчитывается).
// Состояние и эскроу — в players.json (store.crownpay().sat). Журнал — logs/saturday.jsonl.
// Деньги считаем в копейках (целые), чтобы сумма до и после сходилась точно.
import fs from 'fs';
import express from 'express';
import * as store from './store.mjs';
import * as notify from './notify.mjs';
import * as mtt from './mtt.mjs';   // мультистоловые турниры (09.12): балансировка, поздняя регистрация, ребаи, аддон

export const FEES = [200];   // 20.12.2026 слово владельца: вход 200 CROWN (50 CROWN ≈ 5 центов); ребай = бай-ин, аддон = бай-ин
export const RAKE_PCT = 0;   // комиссии нет: весь сбор идёт в призовой фонд
export const GTD = 10000;
export const SPLIT = [50, 30, 20];   // устарело: призы считает mtt.splitFund по таблице
export const MIN_PLAYERS = 3;
export const START_CHIPS = 10000;
const MIN = 60 * 1000;
export const LEVEL_MS = 12 * MIN;
// малый блайнд по уровням (большой = ×2, анте нет); старт 10 000 фишек = 100 больших блайндов; 12 минут на уровень, 5 уровней = час ребаев
export const LEVELS = [50, 75, 100, 150, 200, 300, 400, 500, 600, 800, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 8000, 10000, 12500, 15000, 20000, 25000, 30000, 40000, 50000];
// настройки реального турнира
export const REAL_CFG = { fee: 200, rakePct: 0, gtd: GTD, startChips: START_CHIPS, levelMs: LEVEL_MS, levels: LEVELS, seats: 8, lateMs: 60 * MIN,
  rebuy: { enabled: true, mode: 'double', limit: 999, costMult: 1, offerMs: 30 * 1000 }, addon: { enabled: true, chipsMult: 1.5, costMult: 1, breakMs: 5 * MIN } };
// закрытый тест с реальными CROWN (возврат после теста): те же правила, время сжато, гарантия условная
export const RT_CFG = { fee: 50, rakePct: 0, gtd: 500, startChips: START_CHIPS, levelMs: 5 * MIN, levels: LEVELS, seats: 8, lateMs: 20 * MIN,
  rebuy: { enabled: true, mode: 'double', limit: 999, costMult: 1, offerMs: 20 * 1000 }, addon: { enabled: true, chipsMult: 1.5, costMult: 1, breakMs: 3 * MIN } };
const SEATS = 6;
const MSK = 3 * 60 * MIN;
const ADMINS = ['<ADMIN_TG_ID>', '<ADMIN_TG_ID>', '446223925'];   // Олег, Алексей, Дрон — режим test
const PLAY = 'https://cards.46-224-71-29.sslip.io/play/?menu=sat';
const LOG = new URL('./logs/saturday.jsonl', import.meta.url);
const MODE_FILE = new URL('./saturday.mode', import.meta.url);   // off | test | on
const RT_JOURNAL = new URL('./logs/saturday-rt-journal.jsonl', import.meta.url);   // журнал взносов закрытого теста: кто, сколько, когда
const RT_CODE = 'rt7k3q9xm2';   // постоянный код закрытой ссылки теста (ссылка известна заранее)
const RT_TOKEN = new URL('./saturday.rt.token', import.meta.url);   // токен для скрипта возврата (rt-refund.mjs)
const HALL = 'https://cards.crownville.online/play/hall-k7r2xq9m/';

let H = { poker: null, now: () => Date.now(), send: null, sim: false };
const now = () => H.now();
const cents = (x) => Math.round(x * 100);
const r2 = (x) => Math.round(x * 100) / 100;
function log(rec) {
  if (H.logFile === false) return;
  try { fs.mkdirSync(new URL('./logs/', import.meta.url), { recursive: true }); fs.appendFileSync(H.logFile || LOG, JSON.stringify({ at: new Date(now()).toISOString(), ...rec }) + '\n'); } catch (e) {}
}
function S() { const cp = store.crownpay(); return (cp.sat = cp.sat || { cur: null, past: [], sent: {} }); }
function mode() {
  if (H.mode) return H.mode;
  try { const m = fs.readFileSync(MODE_FILE, 'utf8').trim(); return ['off', 'test', 'on'].includes(m) ? m : 'off'; } catch (e) { return 'off'; }
}
const tgId = (uid) => /^\d{5,}$/.test(String(uid));
const allowed = (uid) => { const m = mode(); return m === 'on' ? true : m === 'test' ? (ADMINS.includes(String(uid)) || H.sim) : false; };
const save = () => { store.touch(); store.save(); };

// настройки без перезапуска: гарантия, минимум игроков, авторассылка анонсов. Нет файла — значения по умолчанию.
// announce по умолчанию false: анонсы игрокам уходят только по слову владельца (12.12).
const CFG_FILE = new URL('./saturday.cfg.json', import.meta.url);
export function cfg() {
  let c = {};
  try { c = JSON.parse(fs.readFileSync(H.cfgFile || CFG_FILE, 'utf8')); } catch (e) {}
  return { gtd: Number.isFinite(c.gtd) && c.gtd >= 0 ? c.gtd : GTD,
    minPlayers: Number.isInteger(c.minPlayers) && c.minPlayers >= 2 ? c.minPlayers : MIN_PLAYERS,
    announce: c.announce === true, cancel: c.cancel === true, remind60: c.remind60 === true, checkinNotice: c.checkinNotice !== false };
}

// ── время по Москве ─────────────────────────────────────────────────────────
// разовые переносы (слово владельца 12.12): воскресенье 13.12 19:00 МСК вместо несостоявшейся субботы 12.12
export const ONEOFF = [Date.parse('2026-12-23T20:00:00+03:00')];   // 20.12.2026 слово владельца: среда 23.12 20:00 МСК; еженедельной субботы больше нет, новые даты — только по слову владельца
const NONE = Date.parse('2099-01-01T00:00:00+03:00');   // «события нет»: запись закрыта
export const scheduled = (ev) => ONEOFF.includes(ev.start);
export function nextStart(t) {
  const one = ONEOFF.find((x) => x > t);
  return one || NONE;
}
const evId = (start) => new Date(start + MSK).toISOString().slice(0, 10);
export const times = (s) => ({ start: s, checkFrom: s - 30 * MIN, checkTo: s - 5 * MIN, r60: s - 60 * MIN,
  annSat: s - 9 * 60 * MIN, annFri: s - 33 * 60 * MIN });   // анонсы: сб 10:00 и пт 10:00 МСК

function newEvent(t) {
  const s = nextStart(t);
  const ev = { id: evId(s), start: s, phase: 'reg', tiers: {} };
  for (const f of FEES) ev.tiers[f] = { fee: f, status: 'reg', players: {}, order: [], alive: {}, out: [], prizes: [] };
  return ev;
}
function cur() {
  const st = S();
  if (st.cur && st.cur.phase === "reg" && !FEES.every((f) => st.cur.tiers[f]) && !Object.values(st.cur.tiers).some((tr) => Object.values(tr.players || {}).some((p) => p.paid))) {   // сменился взнос (20.12: 50 -> 200): предзаписи (без списаний) переносим в новый уровень
    const old = Object.values(st.cur.tiers).flatMap((tr) => Object.entries(tr.players || {})), ne = newEvent(now()), nt = ne.tiers[FEES[0]];
    for (const [k, pl] of old) { nt.players[k] = pl; nt.order.push(k); }
    st.cur = ne; st.sent = {}; store.touch();
  }
  // дата сменилась (перенос), а записавшихся нет — пересоздаём событие; с записавшимися не трогаем
  if (st.cur && st.cur.phase === 'reg' && st.cur.start !== nextStart(now()) && !FEES.some((f) => Object.keys(st.cur.tiers[f].players).length)) { st.cur = null; st.sent = {}; }
  if (!st.cur) { st.cur = newEvent(now()); store.touch(); }
  for (const f of FEES) { const tr = st.cur.tiers[f]; tr.alive = tr.alive || {}; tr.out = tr.out || []; tr.prizes = tr.prizes || []; }   // запись от версии на дуэлях (08.12)
  return st.cur;
}
const tid = (ev, f) => ev.id + ':' + f;
const tidOf = (ev, tr) => tr.tid || tid(ev, tr.fee);   // у тестового турнира свой id 'test'
function tierByTid(t) { if (t === 'test') return S().test || null; if (t === 'rt') return S().rt || null; const ev = S().cur; if (!ev) return null; const f = Number(String(t).split(':')[1]); return tid(ev, f) === t ? ev.tiers[f] : null; }

// ── запись / выход / «Я здесь» ──────────────────────────────────────────────
export function free(uid) { return tgId(uid) ? Math.floor(store.withdrawable(store.player(String(uid)))) : 0; }
function tierOf(ev, uid) { for (const f of FEES) if (ev.tiers[f].players[uid]) return ev.tiers[f]; return null; }
function phaseNow(ev) {
  const t = now(), T = times(ev.start);
  if (ev.phase === 'run' || ev.phase === 'done') return ev.phase;
  if (t < T.checkFrom) return 'reg';
  if (t < T.checkTo) return 'checkin';
  return 'locked';
}

export function join(uid, name, fee, adult, pay) {
  uid = String(uid);
  if (!tgId(uid)) return { error: 'need_tg' };
  if (!allowed(uid)) return { error: 'closed' };
  if (!adult) return { error: 'need18' };
  fee = Number(fee);
  if (!FEES.includes(fee)) return { error: 'bad_fee' };
  const ev = cur(), ph = phaseNow(ev);
  if ((ph !== 'reg' && ph !== 'checkin') || cfg().cancel || !scheduled(ev)) return { error: 'closed' };
  const ex = tierOf(ev, uid);
  if (ex) {   // 20.12 (срочная правка): уже записанный бесплатно может оплатить взнос сразу, не дожидаясь «Я здесь»
    const q = ex.players[uid];
    if (pay === true && q && q.pre && !q.paid && ex.fee === fee) {
      if (free(uid) < fee) return { error: 'no_money', need: fee, have: free(uid) };
      const p0 = store.player(uid); p0.crown = r2((p0.crown || 0) - fee);
      q.paid = fee; q.pre = undefined; q.here = true;
      save();
      log({ op: 'charge-join', ev: ev.id, fee, uid, note: 'Предзаписанный игрок оплатил взнос ' + fee + ' CROWN сразу: взнос ушёл с баланса в эскроу турнира, участие подтверждено' });
      return { ok: true };
    }
    return { error: 'already' };
  }
  // 20.12: запись с оплатой (pay) списывает взнос сразу и подтверждает участие; без оплаты — предзапись, взнос спишется при «Я здесь» (с start-30 мин до start-5 мин)
  const pre = ph === 'reg' && pay !== true;
  if (!pre && free(uid) < fee) return { error: 'no_money', need: fee, have: free(uid) };
  const tr = ev.tiers[fee], p = store.player(uid);
  const w = p.wallet;
  if (w && Object.keys(tr.players).some((k) => store.player(k).wallet === w)) return { error: 'same_wallet' };
  if (!pre) p.crown = r2((p.crown || 0) - fee);
  p.sat18 = p.sat18 || new Date(now()).toISOString();
  tr.players[uid] = { name: String(name || p.name || 'Игрок').slice(0, 32), paid: pre ? 0 : fee, pre: pre || undefined, at: now(), here: !pre };
  tr.order.push(uid);
  save();
  log({ op: 'join', ev: ev.id, fee, uid, here: !pre, pre, note: pre ? 'Бесплатная предзапись: ничего не списано, взнос ' + fee + ' CROWN спишется при «Я здесь» с 19:30' : 'Запись с оплатой: взнос ' + fee + ' CROWN списан с баланса в эскроу турнира, участие подтверждено' });
  if (pre) msg(uid, 'pre_ok', { fee }, true);
  return { ok: true };
}

function refund(ev, tr, uid, why) {
  const pl = tr.players[uid];
  if (!pl || !pl.paid) return 0;
  const p = store.player(uid), amt = pl.paid;
  p.crown = r2((p.crown || 0) + amt);
  pl.paid = 0; pl.refunded = amt; pl.out = why;
  log({ op: 'refund', ev: ev.id, fee: tr.fee, uid, amt, why, note: 'Возврат взноса ' + amt + ' CROWN из эскроу турнира на баланс игрока (' + ({ leave: 'игрок отменил запись', few: 'турнир отменён: мало участников', noconfirm: 'не подтвердил участие', 'cancel-org': 'турнир отменён организатором' }[why] || why) + ')' });
  return amt;
}

export function leave(uid) {
  uid = String(uid);
  const ev = cur(), ph = phaseNow(ev), tr = tierOf(ev, uid);
  if (!tr || !(tr.players[uid].paid || tr.players[uid].pre)) return { error: 'not_in' };
  if (ph !== 'reg' && ph !== 'checkin' && !(ph === 'locked' && ev.phase !== 'run' && ev.phase !== 'done' && now() < ev.start)) return { error: 'closed' };   // отменить запись можно до самого старта
  refund(ev, tr, uid, 'leave');
  delete tr.players[uid];
  tr.order = tr.order.filter((k) => k !== uid);
  save();
  return { ok: true };
}

export function here(uid) {
  uid = String(uid);
  const ev = cur(), ph = phaseNow(ev), tr = tierOf(ev, uid);
  if (!tr || !(tr.players[uid].paid || tr.players[uid].pre)) return { error: 'not_in' };
  if (ph !== 'checkin') return { error: ph === 'reg' ? 'too_early' : 'closed' };
  const pl = tr.players[uid];
  if (!pl.paid) {   // предзапись: взнос списываем при подтверждении
    const fee = tr.fee;
    if (free(uid) < fee) return { error: 'no_money', need: fee, have: free(uid) };
    const p = store.player(uid); p.crown = r2((p.crown || 0) - fee);
    pl.paid = fee; pl.pre = undefined;
    log({ op: 'charge-here', ev: ev.id, fee, uid });
  }
  tr.players[uid].here = true;
  save();
  log({ op: 'here', ev: ev.id, fee: tr.fee, uid });
  return { ok: true };
}

// ── покерные столы ──────────────────────────────────────────────────────────
const cnt = (r) => r.seats.filter(Boolean).length;
// тестовый турнир (09.12): свои быстрые уровни и таймеры, только у tid 'test'; у обычных турниров ничего не меняется
export const TEST_LEVELS = [10, 15, 25, 50, 75, 100, 150, 200, 300, 500, 800, 1500, 3000];
export const FAST = { turnMs: 10000, botMs: [500, 1200], showMs: 2500 };
const levelsOf = (tr) => (tr.mtt ? tr.mtt.cfg.levels : tr.tid === 'test' ? TEST_LEVELS : LEVELS);
const levelOf = (tr) => (tr.mtt ? mtt.levelIdx(tr) : Math.min(levelsOf(tr).length - 1, Math.max(0, Math.floor((now() - tr.startedAt) / (tr.levelMs || LEVEL_MS)))));
const elapsedOf = (tr) => (tr.mtt ? mtt.elapsed(tr) : now() - tr.startedAt);
const mttReal = () => true;   // с 11.12 субботний турнир всегда мультистоловой
// рассадить живых игроков по столам поровну (старт и восстановление после перезапуска)
function seatAll(ev, tr) {
  const ids = Object.keys(tr.alive);
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  const n = Math.ceil(ids.length / SEATS), sb = levelsOf(tr)[levelOf(tr)];
  for (let t = 0; t < n; t++) {
    const part = ids.filter((_, k) => k % n === t).map((id) => ({ id, name: tr.players[id].name, stack: tr.alive[id], at: tr.tid === 'test' && !isBot(id) ? now() : 0 }));
    H.poker.tourOpen({ tid: tidOf(ev, tr), no: t + 1, fast: tr.tid === 'test' ? FAST : undefined }, part, sb);
  }
}
function moveTo(dest, p) { H.poker.tourSeat(dest, { id: p.id, name: p.name, stack: p.stack, at: p.at }); }

// перед каждой раздачей стола турнира: блайнды, выбывшие, пересадка, снимок фишек. false — не раздавать.
function beforeHand(r) {
  const tr = tierByTid(r.tour.tid), ev = S().cur;
  if (tr && tr.mtt) return mtt.beforeHand(r);
  if (!tr || tr.status !== 'poker') { H.poker.tourClose(r); return false; }
  const lvl = levelOf(tr);
  r.sb = levelsOf(tr)[lvl]; r.bb = r.sb * 2;
  // вылетели в прошлой раздаче: меньше фишек на её начало — место ниже
  const h = r.hand, bust = [];
  r.seats.forEach((p, i) => { if (p && p.stack <= 0) bust.push({ i, uid: p.id, start: h && h.s[i] ? h.s[i].total : 0 }); });
  if (bust.length) {
    bust.sort((a, b) => a.start - b.start);
    let left = Object.keys(tr.alive).length;
    for (const b of bust) {
      tr.out.push({ uid: b.uid, place: left, at: now() });
      log({ op: 'bust', ev: ev.id, fee: tr.fee, uid: b.uid, place: left });
      msg(b.uid, 'out', { place: left });
      delete tr.alive[b.uid]; r.seats[b.i] = null; left--;
    }
    r.rev++;
  }
  for (const p of r.seats) if (p) tr.alive[p.id] = p.stack;
  const alive = Object.keys(tr.alive);
  if (tr.tid === 'test' && alive.length > 1 && !alive.some((k) => !isBot(k))) {   // тест: людей не осталось — остальных ставим по фишкам и заканчиваем
    let left = alive.length;
    for (const k of alive.sort((a, b) => tr.alive[a] - tr.alive[b]).slice(0, -1)) { tr.out.push({ uid: k, place: left--, at: now() }); delete tr.alive[k]; }
    finish(ev, tr); return false;
  }
  if (alive.length <= 1) { finish(ev, tr); return false; }
  // столы сливаются: лишний стол (самый маленький) раздаёт игроков остальным
  const rooms = H.poker.tourRooms(r.tour.tid), need = Math.ceil(alive.length / SEATS), others = rooms.filter((x) => x !== r);
  const smallest = rooms.slice().sort((a, b) => cnt(a) - cnt(b) || (a.code < b.code ? -1 : 1))[0];
  if ((rooms.length > need && smallest === r) || (cnt(r) < 2 && others.length)) {
    for (const p of r.seats.filter(Boolean)) {
      const dest = others.filter((x) => cnt(x) < SEATS).sort((a, b) => cnt(a) - cnt(b))[0];
      if (!dest) break;
      moveTo(dest, p); r.seats[r.seats.indexOf(p)] = null;
      log({ op: 'move', ev: ev.id, fee: tr.fee, uid: p.id, to: dest.tour.no });
    }
    if (!cnt(r)) { H.poker.tourClose(r); save(); return false; }
  } else if (others.length) {
    // перекос: у этого стола на 2 игрока больше, чем у самого маленького — одного пересаживаем
    const dest = others.slice().sort((a, b) => cnt(a) - cnt(b))[0];
    if (cnt(r) >= cnt(dest) + 2) {
      const i = r.seats.findIndex((p, k) => p && k !== r.dealer);
      const p = r.seats[i]; moveTo(dest, p); r.seats[i] = null;
      log({ op: 'move', ev: ev.id, fee: tr.fee, uid: p.id, to: dest.tour.no });
    }
  }
  store.touch();
  return cnt(r) >= 2;
}

function finish(ev, tr) {
  const win = Object.keys(tr.alive)[0];
  if (win) tr.out.push({ uid: win, place: 1, at: now() });
  for (const r of H.poker.tourRooms(tidOf(ev, tr))) H.poker.tourClose(r);
  if (tr.mtt) return payoutMtt(ev, tr);
  const by = (pl) => (tr.out.find((o) => o.place === pl) || {}).uid;
  payout(ev, tr, [by(1), by(2), by(3)]);
}

// ── тестовый турнир (Олег 08.12): режим test, только Олег/Алексей/Дрон, бесплатно, старт по кнопке ──
const emptyTest = (wantMtt) => ({ wantMtt: Boolean(wantMtt) || undefined, fee: 0, tid: 'test', status: 'reg', players: {}, order: [], alive: {}, out: [], prizes: [], levelMs: 45 * 1000, fast: true });
const isBot = (id) => String(id).startsWith('bot:');
const BOTS = ['Кузнец', 'Трактирщик', 'Стражник'];
const MTT_BOTS = ['Кузнец', 'Трактирщик', 'Стражник', 'Мельник', 'Гончар', 'Писарь'];
// сценарий «MTT: 20 ботов» (/testtour mtt): 16 ботов и игрок садятся за 3 стола, ещё 4 бота приходят по поздней регистрации,
// ребай (одиночный и двойной), перерыв с аддоном, балансировка, ломка столов, финальный стол. Бесплатно, фонд условный.
export const MTT_TEST = { free: true, fee: 100, startChips: START_CHIPS, levelMs: 30 * 1000, levels: [25, 50, 100, 150, 250, 400, 600, 1000, 1500, 2500, 4000, 6000],
  lateLevels: 3, rebuy: { enabled: true, mode: 'double', limit: 3, costMult: 1, offerMs: 20 * 1000 }, addon: { enabled: true, chipsMult: 1.5, costMult: 1, breakMs: 40 * 1000 },
  fast: FAST, botNames: MTT_BOTS.map((x) => '🤖 ' + x), botRebuyP: 0.7, botAddonP: 0.8,
  script: [{ at: 10000, op: 'lateBots', n: 1 }, { at: 30000, op: 'lateBots', n: 1 }, { at: 50000, op: 'lateBots', n: 1 }, { at: 70000, op: 'lateBots', n: 1 }] };
const isAdmin = (uid) => mode() === 'test' && (ADMINS.includes(String(uid)) || H.sim);
export function testSit(uid, name, o = {}) {
  uid = String(uid);
  if (!isAdmin(uid)) return { error: 'closed' };
  const st = S();
  if (!st.test || st.test.status === 'done' || st.test.status === 'cancel') st.test = emptyTest();
  const t = st.test;
  if (t.status !== 'reg') return { error: 'closed' };
  if (!t.players[uid]) { t.players[uid] = { name: String(name || store.player(uid).name || 'Игрок').slice(0, 32), paid: 0, here: true, at: now() }; t.order.push(uid); }
  save();
  return testStart(uid, t.wantMtt || o.mtt ? { mtt: true, bots: 16 } : { bots: 3 });   // 09.12: сел — сразу старт, за столом три бота; MTT: 16 ботов + 4 придут по поздней регистрации
}
// пересоздать тест одной кнопкой: столы теста закрываем, турнир заново пустой (только админы)
export function testReset(uid, o = {}) {
  uid = String(uid);
  if (!isAdmin(uid)) return { error: 'closed' };
  for (const r of H.poker.tourRooms('test')) H.poker.tourClose(r);
  S().test = emptyTest(o.mtt);
  save();
  log({ op: 'test-reset', uid, mtt: Boolean(o.mtt) });
  return { ok: true };
}
export function testLeave(uid) {
  uid = String(uid);
  const t = S().test;
  if (!t || t.status !== 'reg' || !t.players[uid]) return { error: 'not_in' };
  delete t.players[uid]; t.order = t.order.filter((k) => k !== uid);
  save();
  return { ok: true };
}
export function testStart(uid, o = {}) {
  uid = String(uid);
  const t = S().test;
  if (!isAdmin(uid) || !t || t.status !== 'reg') return { error: 'closed' };
  for (let i = 0; i < (o.bots || 0); i++) {   // боты не люди: свой id 'bot:t…', денег и профилей у них нет
    const id = 'bot:t' + (i + 1);
    if (!t.players[id]) { t.players[id] = { name: '🤖 ' + (o.mtt ? MTT_BOTS[i % MTT_BOTS.length] + ' ' + (i + 1) : BOTS[i % BOTS.length]), paid: 0, here: true, at: now(), bot: true }; t.order.push(id); }
  }
  const ids = Object.keys(t.players);
  if (ids.length < 2) return { error: 'few' };
  t.tid = 'test'; t.levelMs = 45 * 1000; t.fast = true;
  t.status = 'poker'; t.startedAt = now(); t.total = ids.length;
  for (const k of ids) t.alive[k] = START_CHIPS;
  if (o.mtt) { t.mtt = mtt.create(MTT_TEST); t.levelMs = MTT_TEST.levelMs; mtt.open(t, ids); } else seatAll(cur(), t);
  log({ op: 'test-start', n: ids.length });
  save();
  return { ok: true };
}

// ── деньги: отмена и призы ──────────────────────────────────────────────────
function cancelTier(ev, tr, why) {
  for (const k of Object.keys(tr.players)) if (tr.players[k].paid) { const fee = tr.players[k].paid; refund(ev, tr, k, why); msg(k, 'cancel', { fee, min: cfg().minPlayers }); }
  tr.status = 'cancel';
  log({ op: 'cancel', ev: ev.id, fee: tr.fee, why, n: Object.keys(tr.players).length });
}

function payout(ev, tr, top3) {
  const ids = Object.keys(tr.players).filter((k) => tr.players[k].paid);
  const pot = ids.reduce((a, k) => a + cents(tr.players[k].paid), 0);
  const rake = Math.floor(pot * RAKE_PCT / 100), fund = pot - rake;
  const parts = [Math.floor(fund * SPLIT[0] / 100), Math.floor(fund * SPLIT[1] / 100)];
  parts.push(fund - parts[0] - parts[1]);
  for (const k of ids) tr.players[k].paid = 0;           // эскроу закрыт: всё ниже распределено
  tr.prizes = top3.map((uid, i) => ({ place: i + 1, uid, amt: parts[i] / 100 })).filter((p) => p.uid);   // в тесте на двоих 3-го места нет (денег там 0)
  for (const pz of tr.prizes) {
    if (!(pz.amt > 0) || tr.tid === 'test' || isBot(pz.uid)) continue;                         // тест без денег: балансы не трогаем
    const p = store.player(pz.uid);
    p.crown = r2((p.crown || 0) + pz.amt);
    msg(pz.uid, 'prize', { place: pz.place, amt: pz.amt });
  }
  if (tr.tid !== 'test') {                               // тест в учёт комиссий не попадает
    const cp = store.crownpay();
    cp.feeTotal = r2((cp.feeTotal || 0) + rake / 100);
    (cp.satFees = cp.satFees || []).push({ at: now(), ev: ev.id, fee: tr.fee, pot: pot / 100, rake: rake / 100 });
  }
  tr.pot = pot / 100; tr.rake = rake / 100; tr.fund = fund / 100;
  tr.status = 'done';
  save();
  log({ op: 'payout', ev: ev.id, fee: tr.fee, pot: pot / 100, rake: rake / 100, prizes: tr.prizes });
}

// призы MTT: структура и фонд считает mtt.mjs (взносы + ребаи + аддоны − комиссия); в тесте фонд условный, балансы не трогаем
function payoutMtt(ev, tr) {
  const plan = mtt.prizePlan(tr), po = mtt.pool(tr), M = tr.mtt;
  const by = (pl) => (tr.out.find((o) => o.place === pl) || {}).uid;
  tr.prizes = plan.map((p) => ({ place: p.place, uid: by(p.place), amt: p.amt, pct: p.pct })).filter((p) => p.uid);
  const isRt = tr.tid === 'rt';   // закрытый тест: призы только условные, все взносы вернёт rt-refund (деньги лежат в tr.held)
  if (!isRt) for (const k of Object.keys(tr.players)) tr.players[k].paid = 0;
  if (!M.cfg.free && tr.tid !== 'test' && !isRt) {
    for (const pz of tr.prizes) {
      if (!(pz.amt > 0) || isBot(pz.uid)) continue;
      const p = store.player(pz.uid); p.crown = r2((p.crown || 0) + pz.amt); msg(pz.uid, 'prize', { place: pz.place, amt: pz.amt });
    }
    const cp = store.crownpay();
    cp.feeTotal = r2((cp.feeTotal || 0) + po.rake);
    if (po.overlay > 0) {   // гарантия: фонд больше сбора — разницу добавляет организатор (CROWN не из эскроу; учёт для отчёта)
      cp.satOverlay = r2((cp.satOverlay || 0) + po.overlay);
      (cp.satOverlays = cp.satOverlays || []).push({ at: now(), ev: ev.id, gtd: po.gtd, gross: po.gross, overlay: po.overlay });
    }
    (cp.satFees = cp.satFees || []).push({ at: now(), ev: ev.id, fee: tr.fee, pot: po.gross, rake: po.rake, overlay: po.overlay, mtt: true });
  }
  tr.pot = po.gross; tr.rake = po.rake; tr.fund = po.fund; tr.overlay = po.overlay; tr.status = 'done';
  save();
  log({ op: 'payout', mtt: true, rt: isRt || undefined, ev: ev.id, fee: tr.fee, pot: po.gross, rake: po.rake, gtd: po.gtd, overlay: po.overlay, fund: po.fund, entries: M.cnt.entries, rebuys: M.cnt.rebuys, addons: M.cnt.addons, prizes: tr.prizes });
}

// ── закрытый тест с реальными CROWN (11.12): по ссылке с кодом, взносы реальные, ВСЕ вернуть после теста ───────────────
// Те же правила, что у субботнего турнира (50 CROWN, ребаи, аддон, GTD условный 500), но время сжато: ребаи 20 мин, уровни 5 мин.
// Призы условные: игрокам не выплачиваются. Всё списанное лежит в tr.held (копейки по игрокам) и в журнале logs/saturday-rt-journal.jsonl
// (+ tr.ledger в players.json); возврат — rtRefund() (скрипт rt-refund.mjs): сначала --limit=1, потом все.
const rtAllowed = (uid) => { const rt = S().rt; return Boolean(rt) && (ADMINS.includes(String(uid)) || rt.allow.includes(String(uid))); };
function rtJournal(rec) {
  if (H.logFile === false) return;
  try { fs.mkdirSync(new URL('./logs/', import.meta.url), { recursive: true }); fs.appendFileSync(H.rtJournal || RT_JOURNAL, JSON.stringify({ at: new Date(now()).toISOString(), ...rec }) + '\n'); } catch (e) {}
}
function rtHold(tr, uid, kind, amt) {   // записать списание: кто, что, сколько
  tr.held = tr.held || {}; tr.ledger = tr.ledger || [];
  tr.held[uid] = (tr.held[uid] || 0) + cents(amt);
  const rec = { at: now(), uid, name: (tr.players[uid] || {}).name || '', kind, amt };
  tr.ledger.push(rec);
  rtJournal({ op: 'charge', uid, name: rec.name, kind, amt });
  store.touch();
}
const rtNew = (o = {}) => ({ tid: 'rt', fee: 50, status: 'reg', players: {}, order: [], alive: {}, out: [], prizes: [], held: {}, ledger: [], refunded: {}, allow: [], code: o.code || RT_CODE,
  startAt: o.startAt || 0, bots: o.bots || 0, levelMs: RT_CFG.levelMs, created: now() });
export function rtLink(rt) { return HALL + '?sat=1&rt=' + rt.code; }
export function rtCreate({ startAt = 0, bots = 0 } = {}) {
  const st = S();
  if (st.rt && (st.rt.status === 'poker' || Object.values(st.rt.held || {}).some((v) => v > 0))) return { error: 'busy_or_unrefunded' };
  st.rt = rtNew({ startAt: Number(startAt) || 0, bots });
  save(); rtJournal({ op: 'create', code: st.rt.code, startAt: st.rt.startAt });
  return { ok: true, link: rtLink(st.rt), code: st.rt.code };
}
export function rtAllow(uids) {
  const rt = S().rt; if (!rt) return { error: 'no_rt' };
  for (const u of [].concat(uids || [])) if (tgId(u) && !rt.allow.includes(String(u))) rt.allow.push(String(u));
  save(); return { ok: true, allow: rt.allow };
}
export function rtEnter(uid, code) {   // открыть тест по ссылке с кодом
  uid = String(uid); const rt = S().rt;
  if (!rt || !tgId(uid)) return { error: 'closed' };
  if (!rtAllowed(uid)) { if (!code || code !== rt.code) return { error: 'closed' }; rt.allow.push(uid); save(); rtJournal({ op: 'enter', uid }); }
  return { ok: true };
}
export function rtJoin(uid, name, adult) {
  uid = String(uid); const rt = S().rt;
  if (!rt || !rtAllowed(uid)) return { error: 'closed' };
  if (!adult) return { error: 'need18' };
  if (rt.status !== 'reg') return { error: 'closed' };
  if (rt.players[uid]) return { error: 'already' };
  if (free(uid) < RT_CFG.fee) return { error: 'no_money', need: RT_CFG.fee, have: free(uid) };
  const p = store.player(uid);
  p.crown = r2((p.crown || 0) - RT_CFG.fee);
  rt.players[uid] = { name: String(name || p.name || 'Игрок').slice(0, 32), paid: RT_CFG.fee, here: true, at: now() };
  rt.order.push(uid);
  rtHold(rt, uid, 'entry', RT_CFG.fee);
  save(); return { ok: true };
}
export function rtLeave(uid) {   // до старта: взнос сразу назад
  uid = String(uid); const rt = S().rt;
  if (!rt || rt.status !== 'reg' || !rt.players[uid]) return { error: 'not_in' };
  const amt = (rt.held[uid] || 0) / 100;
  if (amt > 0) { const p = store.player(uid); p.crown = r2((p.crown || 0) + amt); rt.held[uid] = 0; rt.refunded[uid] = r2((rt.refunded[uid] || 0) + amt); rtJournal({ op: 'refund', uid, amt, why: 'leave' }); }
  delete rt.players[uid]; rt.order = rt.order.filter((k) => k !== uid);
  save(); return { ok: true };
}
export function rtStart(o = {}) {
  const rt = S().rt;
  if (!rt || rt.status !== 'reg') return { error: 'closed' };
  const ids = Object.keys(rt.players);
  const nb = o.bots != null ? o.bots : rt.bots || 0;
  for (let i = 0; i < nb; i++) { const id = 'bot:r' + (i + 1); rt.players[id] = { name: '🤖 ' + MTT_BOTS[i % MTT_BOTS.length] + ' ' + (i + 1), paid: 0, here: true, at: now(), bot: true }; rt.order.push(id); ids.push(id); }
  if (ids.length < 2) return { error: 'few' };
  rt.status = 'poker'; rt.startedAt = now(); rt.total = ids.length;
  for (const k of ids) rt.alive[k] = RT_CFG.startChips;
  rt.mtt = mtt.create({ ...RT_CFG, botRebuyP: 0.5, botAddonP: 0.5 });
  mtt.open(rt, ids);
  for (const k of ids) if (!isBot(k)) msg(k, 'game', { fee: 'тест' }, true);
  rtJournal({ op: 'start', n: ids.length }); log({ op: 'rt-start', n: ids.length });
  save(); return { ok: true, n: ids.length };
}
export function rtAbort() {   // остановить тест (деньги остаются в held до возврата)
  const rt = S().rt; if (!rt) return { error: 'no_rt' };
  for (const r of H.poker.tourRooms('rt')) H.poker.tourClose(r);
  if (rt.status === 'poker' || rt.status === 'reg') rt.status = 'cancel';
  rtJournal({ op: 'abort' }); save(); return { ok: true };
}
function rtStep() {
  if (S().rt === undefined) { S().rt = rtNew(); save(); rtJournal({ op: 'auto-create' }); }   // закрытый тест существует всегда (ссылка с кодом), старт — по кнопке админа или rt-create --start
  const rt = S().rt; if (!rt) return;
  if (rt.status === 'reg' && rt.startAt && now() >= rt.startAt && Object.keys(rt.players).length >= 2) rtStart();
  if (rt.status === 'poker') {
    if (!H.poker.tourRooms('rt').length) { if (Object.keys(rt.alive).length <= 1) finish({ id: 'rt' }, rt); else if (rt.mtt) mtt.restore(rt); }
    if (rt.mtt && rt.status === 'poker') mtt.tick(rt);
  }
}
// сводка «кто сколько внёс» (из журнала в состоянии) и возврат
export function rtStatus() {
  const rt = S().rt; if (!rt) return { error: 'no_rt' };
  const by = {};
  for (const l of rt.ledger || []) { const b = (by[l.uid] = by[l.uid] || { uid: l.uid, name: l.name, entry: 0, rebuy: 0, addon: 0, total: 0 }); b[l.kind] = r2((b[l.kind] || 0) + l.amt); b.total = r2(b.total + l.amt); }
  const rows = Object.values(by).map((b) => ({ ...b, refunded: r2(rt.refunded[b.uid] || 0), held: (rt.held[b.uid] || 0) / 100 }));
  const sum = (k) => r2(rows.reduce((a, b) => a + b[k], 0));
  return { status: rt.status, code: rt.code, link: rtLink(rt), players: rows, totals: { charged: sum('total'), refunded: sum('refunded'), held: sum('held') } };
}
export function rtRefund({ limit = 0, dry = false, uid = null } = {}) {
  const rt = S().rt; if (!rt) return { error: 'no_rt' };
  if (rt.status === 'poker') return { error: 'running' };
  const ids = Object.keys(rt.held || {}).filter((k) => rt.held[k] > 0 && (!uid || k === String(uid)));
  const todo = limit > 0 ? ids.slice(0, limit) : ids, done = [];
  for (const k of todo) {
    const amt = rt.held[k] / 100;
    if (!dry) {
      const p = store.player(k); p.crown = r2((p.crown || 0) + amt);
      rt.held[k] = 0; rt.refunded[k] = r2((rt.refunded[k] || 0) + amt);
      rtJournal({ op: 'refund', uid: k, amt });
      msg(k, 'rt_refund', { amt });
    }
    done.push({ uid: k, name: (rt.players[k] || {}).name || '', amt });
  }
  if (!dry) save();
  return { ok: true, dry, refunded: done, left: ids.length - todo.length };
}
const rtView = (uid) => {
  const rt = S().rt;
  if (!rt || !rtAllowed(uid)) return null;
  const tv = tierView({ id: 'rt' }, rt, uid);
  return { ...tv, code: ADMINS.includes(uid) ? rt.code : undefined, link: ADMINS.includes(uid) ? rtLink(rt) : undefined, startAt: rt.startAt, admin: ADMINS.includes(uid), held: (rt.held[uid] || 0) / 100, cfg: { fee: RT_CFG.fee, gtd: RT_CFG.gtd, lateMin: RT_CFG.lateMs / MIN, levelMin: RT_CFG.levelMs / MIN, free: free(uid), refunded: r2(rt.refunded[uid] || 0) }, tg: tgId(uid) };
};

// ── главный цикл (каждые 5 с) ───────────────────────────────────────────────
export function step() {
  try { rtStep(); } catch (e) { console.error('[rt]', e.message); }
  if (mode() === 'off') return;
  const st = S(), ev = cur(), t = now(), T = times(ev.start);
  const t0 = st.test;   // тестовый турнир после перезапуска: рассаживаем заново из снимка
  if (t0 && t0.status === 'poker' && !H.poker.tourRooms('test').length) {
    if (Object.keys(t0.alive).length <= 1) finish(ev, t0); else if (t0.mtt) mtt.restore(t0); else seatAll(ev, t0);
  }
  if (t0 && t0.status === 'poker' && t0.mtt) mtt.tick(t0);
  if (cfg().cancel && ev.phase !== 'run' && ev.phase !== 'done') {   // отмена до старта: взносы назад сразу
    for (const f of FEES) {
      const tr = ev.tiers[f];
      for (const k of Object.keys(tr.players)) { if (tr.players[k].paid) { const fee = tr.players[k].paid; refund(ev, tr, k, 'cancel-org'); msg(k, 'cancel_org', { fee }); } else msg(k, 'cancel_pre', {}); delete tr.players[k]; }
      if (tr.order.length) { tr.order = []; save(); }
    }
    return;
  }
  remind(ev, t, T);
  if (ev.phase === 'reg' && t >= T.checkTo) {
    // 18:55 — кто не нажал «Я здесь», выбывает с возвратом
    for (const f of FEES) {
      const tr = ev.tiers[f];
      for (const k of Object.keys(tr.players)) {
        if (tr.players[k].paid && !tr.players[k].here) { refund(ev, tr, k, 'noconfirm'); msg(k, 'drop', { fee: f }); }
        else if (!tr.players[k].paid) { msg(k, 'drop_pre', {}); delete tr.players[k]; tr.order = tr.order.filter((x) => x !== k); }   // предзапись без подтверждения: ничего не списывалось
      }
    }
    ev.phase = 'locked';
    save();
  }
  if (ev.phase === 'locked' && t >= T.start) {
    for (const f of FEES) {
      const tr = ev.tiers[f];
      const ids = Object.keys(tr.players).filter((k) => tr.players[k].paid);
      if (!ids.length) { tr.status = 'empty'; continue; }
      if (ids.length < cfg().minPlayers) { cancelTier(ev, tr, 'few'); continue; }
      tr.status = 'poker'; tr.startedAt = t; tr.total = ids.length;
      for (const k of ids) tr.alive[k] = START_CHIPS;
      if (mttReal()) { tr.mtt = mtt.create({ ...REAL_CFG, fee: f, gtd: cfg().gtd }); mtt.open(tr, ids); } else seatAll(ev, tr);
      for (const k of ids) msg(k, 'game', { fee: f }, true);
      log({ op: 'start', ev: ev.id, fee: f, n: ids.length });
    }
    ev.phase = 'run';
    save();
  }
  if (ev.phase === 'run') {
    for (const f of FEES) {
      const tr = ev.tiers[f];
      // после перезапуска столов нет — рассаживаем живых заново с фишками из снимка
      if (tr.status === 'poker' && !H.poker.tourRooms(tid(ev, f)).length) {
        if (Object.keys(tr.alive).length <= 1) finish(ev, tr);
        else { if (tr.mtt) mtt.restore(tr); else seatAll(ev, tr); log({ op: 'reseat', ev: ev.id, fee: f, n: Object.keys(tr.alive).length }); }
      }
    }
    for (const f of FEES) if (ev.tiers[f].status === 'poker' && ev.tiers[f].mtt) mtt.tick(ev.tiers[f]);
    if (FEES.every((f) => ev.tiers[f].status !== 'poker')) {
      ev.phase = 'done';
      st.past.unshift(summary(ev)); st.past.length = Math.min(st.past.length, 12);
      st.last = ev;                       // последний турнир целиком — для экрана итогов
      st.cur = newEvent(t + 60 * MIN);
      st.sent = {};
      save();
      log({ op: 'done', ev: ev.id });
    }
  }
}
function summary(ev) {
  return { id: ev.id, tiers: FEES.map((f) => { const tr = ev.tiers[f]; return { fee: f, status: tr.status, n: Object.keys(tr.players).length, pot: tr.pot || 0, prizes: tr.prizes }; }) };
}

// ── бот: анонсы и напоминания ───────────────────────────────────────────────
const TX = {
  ru: { ann1: '🏆 Завтра в {st} МСК — покерный турнир Crown Cards. Вход один — 200 CROWN. Первый час можно докупать ребаи (обычный и двойной), на перерыве после него — аддон. Гарантированный призовой фонд {gtd} CROWN: если взносов соберётся меньше, остальное добавит организатор. Призы получает примерно каждый восьмой игрок (не меньше трёх мест), размеры — по стандартной покерной таблице. Запись в зале, на покерном столе. 18+.',
    ann2: '🏆 Сегодня в {st} МСК — покерный турнир Crown Cards. Вход один — 200 CROWN, ребаи в первый час, аддон на перерыве. Гарантированный призовой фонд {gtd} CROWN, призы по стандартной покерной таблице (не меньше трёх мест). Запись до {c2}, на покерном столе. 18+.',
    cancel_org: 'Турнир отменён организатором. Взнос {fee} CROWN вернулся на баланс.',
    r60: 'Через час покерный турнир ({fee} CROWN). С {c1} до {c2} МСК нажми «Я здесь», иначе выбываешь, взнос вернётся.',
    r30: 'Подтверждение открыто: нажми «Я здесь» до {c2} МСК. Старт в {st}.',
    game: 'Покерный турнир ({fee} CROWN) начался! Заходи за свой стол. Если тебя нет, карты сбрасываются сами.',
    out: 'Ты выбыл из турнира: {place} место. Спасибо за игру!',
    cancel: 'Турнир {fee} CROWN отменён: подтвердили меньше {min} игроков. Взнос {fee} CROWN вернулся на баланс.',
    drop: 'Ты не подтвердил участие до {c2} — взнос {fee} CROWN вернулся на баланс.',
    prize: '🏆 {place} место в покерном турнире! На баланс зачислено {amt} CROWN.', btn: 'Открыть турнир',
    rt_refund: 'Тестовый турнир закончен: возвращено {amt} CROWN, всё списанное в тесте. Спасибо!',
    mtt_moved: 'Вас пересадили за стол {no}.', mtt_offer: 'Вы вылетели, но можно сделать ребай: {s} с на решение. Откройте лобби турнира.', mtt_break: 'Перерыв ({m} мин): можно докупить аддон. Откройте лобби турнира.', mtt_rebuy_no: 'Ребай не применён: стек уже больше стартового или период закончился. Деньги не списаны.' },
  en: { ann1: '🏆 Tomorrow at 19:00 Moscow time — the Crown Cards Poker Tournament. One entry: 200 CROWN. Rebuys (single and double) during the first hour, an add-on at the break after it. Guaranteed prize pool: {gtd} CROWN — if entries come in lower, the organiser tops it up. Roughly one in eight players is paid (at least three places), prizes follow a standard poker payout table. Sign up in the hall at the poker table. 18+.',
    ann2: '🏆 Today at 19:00 Moscow time — the Crown Cards Poker Tournament. One entry: 200 CROWN, rebuys in the first hour, add-on at the break. Guaranteed prize pool {gtd} CROWN, standard poker payout table (at least three places). Sign up by {c2} at the poker table. 18+.',
    cancel_org: 'The tournament was cancelled by the organiser. Your {fee} CROWN entry is back on your balance.',
    r60: 'The poker tournament ({fee} CROWN) starts in an hour. Tap “I\'m here” between {c1} and {c2} Moscow time, or you drop out and get your entry back.',
    r30: 'Check-in is open: tap “I\'m here” by {c2} Moscow time. Start at 19:00.',
    game: 'The poker tournament ({fee} CROWN) has started! Take your seat. If you\'re away, your cards are folded automatically.',
    out: 'You\'re out of the tournament: place {place}. Thanks for playing!',
    cancel: 'The {fee} CROWN tournament is cancelled: fewer than {min} players checked in. Your {fee} CROWN entry is back on your balance.',
    drop: 'You didn\'t check in by {c2} — your {fee} CROWN entry is back on your balance.',
    prize: '🏆 Place {place} in the Poker Tournament! {amt} CROWN added to your balance.', btn: 'Open tournament',
    rt_refund: 'The test tournament is over: {amt} CROWN refunded, everything you spent in the test. Thank you!',
    mtt_moved: 'You were moved to table {no}.', mtt_offer: 'You busted, but a rebuy is available: {s} s to decide. Open the tournament lobby.', mtt_break: 'Break ({m} min): add-on is available. Open the tournament lobby.', mtt_rebuy_no: 'Rebuy not applied: your stack is above the starting stack or the period ended. Nothing was charged.' },
};
TX.uk = { ...TX.ru, ann1: '🏆 Завтра о {st} за Москвою — покерний турнір Crown Cards. Вхід один — 200 CROWN. Першу годину можна докуповувати ребаї (звичайний і подвійний), на перерві після неї — аддон. Гарантований призовий фонд {gtd} CROWN: якщо внесків буде менше, решту додасть організатор. Призи отримує приблизно кожен восьмий гравець (не менше трьох місць), розміри — за стандартною покерною таблицею. Запис у залі, на покерному столі. 18+.',
  ann2: '🏆 Сьогодні о {st} за Москвою — покерний турнір Crown Cards. Вхід один — 200 CROWN, ребаї в першу годину, аддон на перерві. Гарантований призовий фонд {gtd} CROWN, призи за стандартною покерною таблицею. Запис до {c2}. 18+.',
  r60: 'За годину покерний турнір ({fee} CROWN). З {c1} до {c2} натисни «Я тут», інакше вибуваєш, внесок повернеться.',
  r30: 'Підтвердження відкрите: натисни «Я тут» до {c2}. Старт о {st}.',
  game: 'Покерний турнір ({fee} CROWN) почався! Сідай за свій стіл. Якщо тебе немає, карти скидаються самі.',
  out: 'Ти вибув з турніру: {place} місце. Дякуємо за гру!',
  cancel: 'Турнір {fee} CROWN скасовано: підтвердили менше {min} гравців. Внесок {fee} CROWN повернувся на баланс.',
  drop: 'Ти не підтвердив участь до {c2} — внесок {fee} CROWN повернувся на баланс.',
  prize: '🏆 {place} місце в покерному турнірі! На баланс зараховано {amt} CROWN.', btn: 'Відкрити турнір' };

const LINK = 'https://t.me/CrownCards_game?startapp=sat';
TX.ru.pre_ok = '✅ Вы записаны на покерный турнир Crown Cards: среда 23.12, 20:00 МСК. Это предрегистрация: пока ничего не списано. Взнос {fee} CROWN спишется, когда вы нажмёте «Я здесь» с {c1} до {c2} МСК. Не нажмёте — ничего не спишется. Нужны CROWN? Их можно купить прямо в турнире за GRAM.';
TX.ru.drop_pre = 'Вы не подтвердили участие в турнире до {c2} МСК, поэтому не участвуете. Ничего не списывалось.';
TX.ru.cancel_pre = 'Турнир отменён организатором. Ничего списано не было.';
TX.ru.r30 = 'Подтверждение открыто: нажмите «Я здесь» до {c2} МСК. Взнос 200 CROWN спишется при подтверждении. Старт в {st}.';
TX.en.pre_ok = '✅ You are pre-registered for the Crown Cards Poker Tournament: Wednesday, Dec 23, 20:00 Moscow time. Nothing has been charged yet. The {fee} CROWN entry is taken only when you tap “I\'m here” between {c1} and {c2} Moscow time. If you don\'t, nothing is charged. Need CROWN? You can buy it right inside the tournament with GRAM.';
TX.en.drop_pre = 'You did not check in by {c2} Moscow time, so you are not in the tournament. Nothing was charged.';
TX.en.cancel_pre = 'The tournament was cancelled by the organiser. Nothing was charged.';
TX.en.r30 = 'Check-in is open: tap “I\'m here” by {c2} Moscow time. The 200 CROWN entry is taken at check-in. Start at {st}.';
TX.uk.pre_ok = '✅ Ви записані на покерний турнір Crown Cards: середа 23.12, 20:00 за Москвою. Це попередній запис: нічого не списано. Внесок {fee} CROWN спишеться, коли ви натиснете «Я тут» з {c1} до {c2} за Москвою. Не натиснете — нічого не спишеться. Потрібні CROWN? Їх можна купити просто в турнірі за GRAM.';
TX.uk.drop_pre = 'Ви не підтвердили участь до {c2} за Москвою, тому не берете участі. Нічого не списувалось.';
TX.uk.cancel_pre = 'Турнір скасовано організатором. Нічого не списувалось.';
TX.uk.r30 = 'Підтвердження відкрите: натисніть «Я тут» до {c2} за Москвою. Внесок 200 CROWN спишеться при підтвердженні. Старт о {st}.';
// анонс (20.12.2026): текст один на все места; {tbl} — таблица призов из реальной функции расчёта (mtt.splitFund) на момент отправки
TX.ru.ann_pre = '🏆 Покерный турнир Crown Cards\nСреда, 23 декабря, 20:00 по Москве\n\nПредрегистрация открыта, взнос при старте. Записаться можно уже сейчас и бесплатно: 200 CROWN спишутся только тогда, когда вы нажмёте «Я здесь» с 19:30 до 19:55 МСК. Не подтвердили — ничего не списывается.\n\nКак играем\n— Вход один: 200 CROWN. Стартовый стек: 10 000 фишек.\n— Техасский холдем, столы до 8 игроков, уровни по 12 минут.\n— Первый час (5 уровней): поздняя регистрация и ребаи без ограничения. Ребай 200 CROWN даёт +10 000 фишек, двойной ребай 400 CROWN — +20 000 (только вместо вылета).\n— Потом перерыв 5 минут и аддон один раз: 200 CROWN = +15 000 фишек.\n— Игра идёт примерно 3–4 часа.\n\nПризы\n— Гарантия: 10 000 CROWN. Если взносов и докупок соберётся меньше, остальное добавит организатор. Комиссии нет.\n— Призы получает около 13% участников, но не меньше трёх мест. Размеры — по стандартной покерной лестнице, зачисляются сразу на баланс.\nПримеры при призовом фонде 10 000 CROWN:\n{tbl}\n\nКак записаться\nОткройте игру и нажмите «Записаться»: ' + LINK + '\nНет CROWN? Купите прямо в турнире за GRAM.\n\nCROWN — игровая монета Crown Cards. Турнир состоится, если подтвердят участие не меньше 3 человек, иначе всё вернётся. 18+.';
TX.en.ann_pre = '🏆 Crown Cards Poker Tournament\nWednesday, December 23, 20:00 Moscow time\n\nPre-registration is open, the entry is taken at the start. You can sign up right now for free: the 200 CROWN is charged only when you tap “I\'m here” between 19:30 and 19:55 Moscow time. If you don\'t confirm, nothing is charged.\n\nHow it works\n— One entry: 200 CROWN. Starting stack: 10,000 chips.\n— Texas Hold\'em, tables of up to 8, 12-minute levels.\n— First hour (5 levels): late registration and unlimited rebuys. A 200 CROWN rebuy gives +10,000 chips, a double rebuy of 400 CROWN gives +20,000 (only instead of busting).\n— Then a 5-minute break and a one-time add-on: 200 CROWN = +15,000 chips.\n— About 3–4 hours of play.\n\nPrizes\n— Guaranteed prize pool: 10,000 CROWN. If entries and rebuys come to less, the organiser adds the rest. No rake.\n— About 13% of players are paid, at least three places, by a standard poker payout ladder, straight to your balance.\nExamples with a 10,000 CROWN pool:\n{tbl}\n\nHow to sign up\nOpen the game and tap “Sign up”: ' + LINK + '\nNo CROWN? Buy it right inside the tournament with GRAM.\n\nCROWN is the in-game coin of Crown Cards. The tournament runs if at least 3 players confirm, otherwise everything is refunded. 18+.';
TX.uk.ann_pre = '🏆 Покерний турнір Crown Cards\nСереда, 23 грудня, 20:00 за Москвою\n\nПопередній запис відкрито, внесок при старті. Записатися можна вже зараз і безкоштовно: 200 CROWN спишуться лише тоді, коли ви натиснете «Я тут» з 19:30 до 19:55 за Москвою. Не підтвердили — нічого не списується.\n\nЯк граємо\n— Вхід один: 200 CROWN. Стартовий стек: 10 000 фішок.\n— Техаський холдем, столи до 8 гравців, рівні по 12 хвилин.\n— Перша година (5 рівнів): пізня реєстрація та ребаї без обмежень. Ребай 200 CROWN дає +10 000 фішок, подвійний 400 CROWN — +20 000 (лише замість вильоту).\n— Потім перерва 5 хвилин і аддон один раз: 200 CROWN = +15 000 фішок.\n— Гра триває приблизно 3–4 години.\n\nПризи\n— Гарантія: 10 000 CROWN. Якщо внесків і докупок буде менше, решту додасть організатор. Комісії немає.\n— Призи отримує близько 13% учасників, але не менше трьох місць, за стандартною покерною драбиною, одразу на баланс.\nПриклади при призовому фонді 10 000 CROWN:\n{tbl}\n\nЯк записатися\nВідкрийте гру й натисніть «Записатися»: ' + LINK + '\nНемає CROWN? Купіть прямо в турнірі за GRAM.\n\nCROWN — ігрова монета Crown Cards. Турнір відбудеться, якщо підтвердять участь не менше 3 людей, інакше все повернеться. 18+.';
// утреннее напоминание в день турнира: НЕ планируется, шлётся только по команде владельца (op broadcast, key morning)
TX.ru.morning = '🏆 Сегодня в 20:00 по Москве — покерный турнир Crown Cards! Гарантия 10 000 CROWN, вход 200 CROWN. Если вы записаны, не забудьте нажать «Я здесь» с 19:30 до 19:55 МСК: тогда спишется взнос. Ещё не записаны? Успеете: ' + LINK + '\nНет CROWN? Купите прямо в турнире за GRAM. 18+.';
TX.en.morning = '🏆 Today at 20:00 Moscow time — the Crown Cards Poker Tournament! 10,000 CROWN guaranteed, entry 200 CROWN. If you are signed up, remember to tap “I\'m here” between 19:30 and 19:55 Moscow time: that is when the entry is taken. Not signed up yet? There is still time: ' + LINK + '\nNo CROWN? Buy it right inside the tournament with GRAM. 18+.';
TX.uk.morning = '🏆 Сьогодні о 20:00 за Москвою — покерний турнір Crown Cards! Гарантія 10 000 CROWN, вхід 200 CROWN. Якщо ви записані, не забудьте натиснути «Я тут» з 19:30 до 19:55 за Москвою: тоді спишеться внесок. Ще не записані? Встигнете: ' + LINK + '\nНемає CROWN? Купіть прямо в турнірі за GRAM. 18+.';

const hmMsk = (ms) => new Date(ms + MSK).toISOString().slice(11, 16);
function tfill(s, v) {
  const e = S().cur, T = e ? times(e.start) : null;
  const all = { ...(T ? { c1: hmMsk(T.checkFrom), c2: hmMsk(T.checkTo), st: hmMsk(T.start) } : {}), ...(v || {}) };
  return s.replace(/\{(\w+)\}/g, (m, k) => (all[k] != null ? all[k] : m));
}
function msg(uid, key, v, button) {
  const lang = (notify.langOf && notify.langOf(uid)) || 'ru';
  const d = TX[lang] || TX.en;
  let s = d[key] || TX.ru[key];
  v = v || {};
  s = tfill(s, v);
  const markup = { inline_keyboard: [[{ text: d.btn, web_app: { url: PLAY } }]] };
  if (H.send) return H.send(uid, key, s);
  if (!tgId(uid)) return;                                           // боты теста и гости — без сообщений
  if (mode() === 'test' && !ADMINS.includes(String(uid)) && !(S().rt && S().rt.allow.includes(String(uid)))) return;    // в тесте пишем только своим
  notify.send(uid, s, false, markup).catch(() => {});
}

function audience(ev) {
  // анонс: игравшие за 30 дней, у кого хватает CROWN на взнос, и записавшиеся
  const set = new Set(), t = now();
  for (const f of FEES) for (const k of Object.keys(ev.tiers[f].players)) set.add(k);
  for (const uid of store.allIds()) {
    if (!tgId(uid)) continue;
    const h = store.history(uid)[0];
    if ((h && t - h.at < 30 * 24 * 60 * MIN) || free(uid) >= FEES[0]) set.add(uid);
  }
  return [...set];
}
let annBusy = false;
async function broadcast(key) {
  if (annBusy) return; annBusy = true;
  try {
    const list = mode() === 'test' ? ADMINS : audience(cur());
    log({ op: 'announce', key, n: list.length });
    const v = { gtd: cfg().gtd.toLocaleString('ru-RU') };
    for (const uid of list) { msg(uid, key, v); await new Promise((r) => setTimeout(r, 80)); }
  } finally { annBusy = false; }
}
// ── ручная рассылка (20.12.2026): только по команде, не по расписанию ─────────────────────────────────────────
// op broadcast {key, dry, limit, only}: ~22 сообщения/с, ответ 429 пережидаем, журнал logs/saturday-broadcast.jsonl (кому и чем кончилось),
// одному человеку один и тот же key повторно не уходит. Ключи: ann_pre (анонс), morning (утро в день турнира).
const BC_LOG = new URL('./logs/saturday-broadcast.jsonl', import.meta.url);
const BOT_TOKEN = (() => { try { return (fs.readFileSync('/root/.secrets/crowncards-bot.env', 'utf8').match(/CROWNCARDS_BOT_TOKEN\s*=\s*(\S+)/) || [])[1] || ''; } catch (e) { return ''; } })();
export const bcState = { running: false };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const thou = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
export function prizeTable(lang) {
  const ru = lang === 'ru' || lang === 'uk';
  return [10, 20, 40].map((n) => {
    const pl = mtt.splitFund(cents(Math.max(cfg().gtd, 0)), n);
    const places = ru ? (pl.length === 1 ? 'место' : pl.length < 5 ? 'места' : 'мест') : (pl.length === 1 ? 'place' : 'places');
    return '— ' + n + (ru ? ' участников, ' : ' players, ') + pl.length + ' ' + places + ': ' + pl.map((p) => p.place + ') ' + thou(p.amt)).join(', ');
  }).join('\n');
}
function bcDone(key) { const set = new Set(); try { for (const l of fs.readFileSync(BC_LOG, 'utf8').split('\n')) { if (!l) continue; const r = JSON.parse(l); if (r.key === key && r.ok) set.add(r.uid); } } catch (e) {} return set; }
const bcLog = (rec) => { try { fs.appendFileSync(BC_LOG, JSON.stringify({ at: new Date(now()).toISOString(), ...rec }) + '\n'); } catch (e) {} };
async function tgSend(uid, text, markup) {
  for (let a = 0; a < 4; a++) {
    try {
      const r = await fetch('https://api.telegram.org/bot' + BOT_TOKEN + '/sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: String(uid), text, disable_web_page_preview: true, reply_markup: markup }), signal: AbortSignal.timeout(15000) });
      const j = await r.json();
      if (j.ok) return { ok: true };
      if (j.error_code === 429) { await sleep((((j.parameters || {}).retry_after) || 5) * 1000 + 500); continue; }
      return { ok: false, code: j.error_code, err: String(j.description || '').slice(0, 80) };
    } catch (e) { await sleep(1000); }
  }
  return { ok: false, err: 'retry-exhausted' };
}
export function annText(key, lang) { const d = TX[lang] || TX.en; return tfill((d[key] || TX.ru[key]).replace("{tbl}", prizeTable(TX[lang] ? lang : "en")), {}); }
export function broadcastStart({ key, dry = false, limit = 0, only = null } = {}) {
  if (!['ann_pre', 'morning'].includes(key)) return { error: 'bad_key' };
  if (bcState.running) return { error: 'busy', state: bcState };
  if (!BOT_TOKEN) return { error: 'no_token' };
  const done = bcDone(key);
  let list = only ? only.map(String) : store.allIds().filter(tgId);
  list = [...new Set(list)].filter((u) => !done.has(u));
  const total = list.length;
  if (limit > 0) list = list.slice(0, limit);
  Object.assign(bcState, { running: !dry, key, dry, total, planned: list.length, sent: 0, failed: 0, blocked: 0, skippedDup: done.size, startedAt: Date.now(), finishedAt: 0 });
  if (dry) return { ok: true, dry: true, ...bcState };
  (async () => {
    for (const uid of list) {
      const lang = (notify.langOf && notify.langOf(uid)) || 'ru', d = TX[lang] || TX.en;
      const text = tfill((d[key] || TX.ru[key]).replace('{tbl}', prizeTable(TX[lang] ? lang : 'en')), {});
      const r = await tgSend(uid, text, { inline_keyboard: [[{ text: d.btn, web_app: { url: PLAY } }]] });
      if (r.ok) bcState.sent++; else if (r.code === 403 || r.code === 400) bcState.blocked++; else bcState.failed++;
      bcLog({ key, uid, ok: r.ok, code: r.code, err: r.err });
      await sleep(45);
    }
    bcState.running = false; bcState.finishedAt = Date.now();
    log({ op: 'broadcast', key, sent: bcState.sent, blocked: bcState.blocked, failed: bcState.failed, planned: bcState.planned });
  })().catch((e) => { bcState.running = false; console.error('[broadcast]', e.message); });
  return { ok: true, ...bcState };
}
function remind(ev, t, T) {
  const st = S(), once = (k) => (st.sent[k] ? false : (st.sent[k] = true, store.touch(), true));
  const regd = () => FEES.flatMap((f) => Object.keys(ev.tiers[f].players).filter((k) => ev.tiers[f].players[k].paid || ev.tiers[f].players[k].pre).map((k) => [k, f]));
  const win = (at) => t >= at && t < at + 120 * MIN;       // после перезапуска старые напоминания не догоняем
  if (cfg().announce && win(T.annFri) && once(ev.id + ':annFri')) broadcast('ann1');
  if (cfg().announce && win(T.annSat) && once(ev.id + ':annSat')) broadcast('ann2');
  if (cfg().remind60 && scheduled(ev) && t >= T.r60 && t < T.checkFrom && once(ev.id + ':r60')) for (const [k, f] of regd()) msg(k, 'r60', { fee: f }, true);
  if (cfg().checkinNotice && scheduled(ev) && t >= T.checkFrom && t < T.checkTo && once(ev.id + ':r30')) for (const [k] of regd()) if (!ev.tiers[FEES.find((f) => ev.tiers[f].players[k])].players[k].here) msg(k, 'r30', null, true);
}

// ── экран турнира ───────────────────────────────────────────────────────────
function tierView(ev, tr, uid) {
  const ids = Object.keys(tr.players);
  const gtd = tr.mtt ? tr.mtt.cfg.gtd : tr.tid === 'rt' ? RT_CFG.gtd : cfg().gtd;
  const cfgM = tr.tid === 'rt' ? RT_CFG : REAL_CFG;
  const nPaid = tr.mtt ? tr.mtt.cnt.entries : ids.filter((k) => tr.players[k].paid).length;
  const pot = tr.status === 'done' ? tr.pot : tr.mtt ? mtt.pool(tr).gross : ids.reduce((a, k) => a + (tr.players[k].paid || 0), 0);
  const fund = tr.status === 'done' ? tr.fund : tr.mtt ? mtt.pool(tr).fund : Math.max(r2(pot), gtd);
  const nPlan = tr.status === 'reg' && !tr.mtt ? ids.length : nPaid;
  const plan = tr.status === 'done' && tr.prizes && tr.prizes.length ? null : mtt.splitFund(cents(fund), Math.max(nPlan, 3)).map((p) => ({ place: p.place, pct: p.pct, amt: p.amt }));
  const name = (k) => (tr.players[k] ? tr.players[k].name : '');
  let level = null, myTable = null;
  if (tr.status === 'poker') {
    const l = levelOf(tr);
    const LV = levelsOf(tr);
    level = { n: l + 1, sb: LV[l], bb: LV[l] * 2, next: l < LV.length - 1 ? Math.max(0, (l + 1) * (tr.mtt ? tr.mtt.cfg.levelMs : tr.levelMs || LEVEL_MS) - elapsedOf(tr)) : 0 };
    for (const r of H.poker ? H.poker.tourRooms(tidOf(ev, tr)) : []) if (r.seats.some((p) => p && p.id === uid)) myTable = { code: r.code, no: r.tour.no };
  }
  const myOut = tr.out.find((o) => o.uid === uid);
  return { fee: tr.fee, status: tr.status, n: ids.length, nPaid: ids.filter((k) => tr.players[k].paid).length, here: ids.filter((k) => tr.players[k].here).length,
    pot: r2(pot), fund, gtd, overlay: r2(Math.max(0, fund - pot)), plan: plan ? plan.slice(0, 12) : undefined, paid: mtt.paidPlaces(Math.max(nPlan, 3)), split: SPLIT, start: cfgM.startChips,
    cfg: { fee: cfgM.fee, levelMin: cfgM.levelMs / MIN, lateMin: cfgM.lateMs / MIN, addonChips: Math.round(cfgM.startChips * cfgM.addon.chipsMult), addonCost: cfgM.fee * cfgM.addon.costMult, rebuyCost: cfgM.fee * cfgM.rebuy.costMult, breakMin: cfgM.addon.breakMs / MIN,
      levels: cfgM.levels.slice(0, 14).map((sb, k) => ({ n: k + 1, sb, bb: sb * 2 })), table: [10, 20, 30, 50, 75, 100, 150, 200].map((n) => ({ n, paid: mtt.paidPlaces(n), pct: mtt.prizeSplit(n).slice(0, 5) })) }, levelMin: cfgM.levelMs / MIN, levelSec: Math.round((tr.levelMs || cfgM.levelMs) / 1000), total: tr.total || 0, left: tr.mtt ? tr.mtt.left : Object.keys(tr.alive || {}).length,
    level, myTable, myPlace: myOut ? myOut.place : null, mtt: tr.mtt ? { on: true, tables: H.poker ? H.poker.tourRooms(tidOf(ev, tr)).length : 0, late: mtt.lateLeft(tr), brk: tr.mtt.breakUntil ? Math.max(0, tr.mtt.breakUntil - now()) : 0 } : undefined,
    players: tr.order.map((k) => ({ name: name(k), here: Boolean(tr.players[k] && tr.players[k].here), me: k === uid })).filter((x) => x.name),
    chips: Object.entries(tr.alive || {}).sort((a, b) => b[1] - a[1]).map(([k, c]) => ({ name: name(k), chips: c, me: k === uid })),
    out: tr.out.slice().sort((a, b) => a.place - b.place).map((o) => ({ place: o.place, name: name(o.uid), me: o.uid === uid })),
    prizes: (tr.prizes || []).map((p) => ({ place: p.place, name: name(p.uid), amt: p.amt, me: p.uid === uid })) };
}
export function view(uid) {
  uid = String(uid || '');
  const m = mode(), ev = cur(), T = times(ev.start), mine = tierOf(ev, uid);
  const last = S().last && FEES.every((f) => S().last.tiers[f]) ? S().last : null;   // 23.12: итоги висят до окончания следующего турнира
  return { mode: m, open: allowed(uid), now: now(), ev: { id: ev.id, phase: phaseNow(ev), none: !scheduled(ev), ...T },
    min: cfg().minPlayers, fees: FEES, rake: RAKE_PCT, gtd: cfg().gtd, split: SPLIT, free: free(uid), tg: tgId(uid), rt: rtView(uid),
    me: mine ? { fee: mine.fee, here: mine.players[uid].here, paid: mine.players[uid].paid, pre: Boolean(mine.players[uid].pre), out: mine.players[uid].out || null } : null,
    tiers: FEES.map((f) => tierView(ev, ev.tiers[f], uid)),
    test: isAdmin(uid) ? tierView(ev, S().test || emptyTest(), uid) : null,
    last: last ? { id: last.id, tiers: FEES.map((f) => tierView(last, last.tiers[f], uid)) } : null };
}
// события турнира для экрана поздравлений (tour-fx.js), docs/tour-events.md. Это состояние, а не разовые сообщения: повторяется в каждом ответе.
export function tourEvents(tr, uid, key) {
  uid = String(uid || '');
  const M = tr.mtt, done = tr.status === 'done';
  const entries = M ? M.cnt.entries : Object.keys(tr.players).length;
  const left = done ? 1 : M ? M.left : Object.keys(tr.alive || {}).length;
  const late = done || !M || M.lateClosed;                          // пока открыта поздняя регистрация, поле и число призов ещё растут
  const paid = mtt.paidPlaces(entries);
  const tables = !done && H.poker ? H.poker.tourRooms(key).length : 0;
  const final = done || Boolean(M && M.lateClosed && tables === 1 && left <= M.cfg.seats);
  const itm = done || (late && left <= paid);
  let place = null, provisional;
  const out = tr.out.find((o) => o.uid === uid);
  if (out) { place = out.place; if (!late) provisional = true; }
  else if (M && M.pend.some((b) => b.uid === uid)) {                 // hand-for-hand: вылетел, место окончательно после остальных столов
    place = M.left - M.pend.slice().sort((a, b) => a.start - b.start || a.r - b.r).findIndex((b) => b.uid === uid); provisional = true;
  }
  let plan = [];
  try { plan = done ? (tr.prizes || []) : M ? mtt.prizePlan(tr) : []; } catch (e) {}
  const prize = place == null ? null : (((done ? plan.find((p) => p.uid === uid) : plan.find((p) => p.place === place)) || {}).amt || 0);
  const w = done ? (tr.prizes || []).find((p) => p.place === 1) : null;
  const winner = w ? { name: (tr.players[w.uid] || {}).name || '', prize: w.amt, me: w.uid === uid } : null;
  return { key, status: done ? 'done' : 'run', final, itm, paid, left, entries, place, prize, provisional, winner };
}
// стол уже расформирован или игрок выбыл: итог по турниру этого стола (в том числе уже завершённого)
function tourAfter(uid, meta) {
  const key = meta && meta.tid; if (!key) return null;
  let tr = tierByTid(key);
  if (!tr) { const last = S().last; if (last) for (const f of FEES) if (tid(last, f) === key) tr = last.tiers[f]; }
  return tr ? { no: meta.no, ...tourEvents(tr, uid, key) } : null;
}
// за покерным столом турнира: уровень, блайнды, сколько осталось
function tableView(r, uid) {
  const tr = tierByTid(r.tour.tid);
  if (!tr) return null;
  const l = levelOf(tr);
  const LV = levelsOf(tr);
  const last = l >= LV.length - 1;
  if (tr.mtt) { const li = mtt.levelInfo(tr); return { fee: tr.tid === 'rt' ? 'rt' : tr.fee, no: r.tour.no, level: li.n, sb: li.sb, bb: li.bb, ante: 0, next: li.next, nextSb: li.nextSb, nextBb: li.nextBb, nextAnte: li.nextAnte, total: tr.total, tables: H.poker.tourRooms(r.tour.tid).length, mtt: mtt.tableInfo(tr, r, String(uid || '')), ...tourEvents(tr, uid, r.tour.tid) }; }
  return { fee: tr.fee, no: r.tour.no, level: l + 1, sb: LV[l], bb: LV[l] * 2, ante: 0,
    next: !last ? Math.max(0, tr.startedAt + (l + 1) * (tr.levelMs || LEVEL_MS) - now()) : 0,
    nextSb: !last ? LV[l + 1] : undefined, nextBb: !last ? LV[l + 1] * 2 : undefined, nextAnte: !last ? 0 : undefined,   // следующий уровень (анте в структуре нет — 0)
    left: Object.keys(tr.alive).length, total: tr.total, tables: H.poker.tourRooms(r.tour.tid).length };
}
function bustMsg(uid) {
  const ev = S().cur; if (!ev) return '';
  for (const f of FEES) { const o = ev.tiers[f].out.find((x) => x.uid === uid); if (o) return 'Ты выбыл из турнира: ' + o.place + ' место'; }
  return '';
}

// ── подключение к server.mjs ────────────────────────────────────────────────
// poker — модуль tavern-poker.mjs (tourOpen, tourRooms, tourSeat, tourClose, tourHooks)
export function init(h) {
  H = { ...H, ...h };
  const trs = () => { const a = []; const st = S(); if (st.test && st.test.mtt) a.push(st.test); if (st.rt && st.rt.mtt) a.push(st.rt); if (st.cur) for (const f of FEES) if (st.cur.tiers[f].mtt) a.push(st.cur.tiers[f]); return a; };
  mtt.init({ poker: H.poker, now, tierOf: tierByTid, tidOf: (tr) => tidOf(S().cur || { id: '' }, tr), isBot, rand: H.rand || Math.random, touch: () => store.touch(), log,
    canPay: (tr, uid, amt) => tr.tid === 'test' || tr.mtt.cfg.free || isBot(uid) || free(uid) >= amt,
    charge: (tr, uid, amt, kind) => { if (tr.tid === 'test' || tr.mtt.cfg.free || isBot(uid)) return true; if (free(uid) < amt) return false; const p = store.player(uid); p.crown = r2((p.crown || 0) - amt); log({ op: 'mtt-charge', kind, uid, amt }); if (tr.tid === 'rt') rtHold(tr, uid, kind, amt); return true; },
    notify: (uid, key, v) => { if (!isBot(uid)) msg(uid, key, v, true); }, out: (uid, place) => { if (!isBot(uid)) msg(uid, 'out', { place }); }, finish: (tr) => finish(S().cur || { id: '' }, tr) });
  // «вас пересадили»: где игрок сидит сейчас (для автоперехода клиента после ответа 403 «не ваш стол»)
  const movedNow = (uid) => { for (const tr of trs()) { if (!(uid in tr.alive)) continue; for (const r of H.poker.tourRooms(tidOf(S().cur || { id: '' }, tr))) if (r.seats.some((p) => p && p.id === uid)) return { code: r.code, no: r.tour.no }; } return null; };
  H.poker.tourHooks({ beforeHand, view: tableView, bustMsg, moved: movedNow, after: tourAfter, awayMs: H.awayMs });
  if (!H.manual) setInterval(() => { try { step(); } catch (e) { console.error('[суббота]', e.message); } }, 5000).unref();
}
export function api({ who }) {
  const r = express.Router();
  const seenIds = new Set();
  const me = (req, res) => { const u = who(req); if (!u) { res.status(401).json({ error: 'no_user' }); return null; } return u; };
  r.get('/', (req, res) => {
    const u = who(req);
    const k = u ? u.id : 'anon:' + (req.get('X-Tg-Init') ? 'badsig' : 'noinit');
    if (!seenIds.has(k) && seenIds.size < 2000) { seenIds.add(k); log({ op: 'view', who: k, tg: Boolean(u && u.tg) }); }   // кто смотрит экран турнира (отладка доступа)
    res.json(view(u ? u.id : ''));
  });
  r.post('/join', (req, res) => { const u = me(req, res); if (!u) return; const j = join(u.id, u.name, req.body && req.body.fee, req.body && req.body.adult === true, req.body && req.body.pay === true); res.status(j.error ? 400 : 200).json(j.error ? j : view(u.id)); });
  r.post('/leave', (req, res) => { const u = me(req, res); if (!u) return; const j = leave(u.id); res.status(j.error ? 400 : 200).json(j.error ? j : view(u.id)); });
  for (const [p, fn] of [['/test/sit', (u, b) => testSit(u.id, u.name, b)], ['/test/leave', (u) => testLeave(u.id)], ['/test/start', (u) => testStart(u.id)], ['/test/reset', (u) => testReset(u.id)]]) {
    r.post(p, (req, res) => { const u = me(req, res); if (!u) return; const j = fn(u, req.body || {}); res.status(j.error ? 400 : 200).json(j.error ? j : view(u.id)); });
  }
  // закрытый тест с реальными CROWN (11.12): вход по коду из ссылки, запись, старт (админы)
  for (const [p, fn] of [['/rt/enter', (u, b) => rtEnter(u.id, b.code)], ['/rt/join', (u, b) => rtJoin(u.id, u.name, b.adult === true)], ['/rt/leave', (u) => rtLeave(u.id)],
    ['/rt/start', (u) => (ADMINS.includes(u.id) ? rtStart() : { error: 'closed' })], ['/rt/abort', (u) => (ADMINS.includes(u.id) ? rtAbort() : { error: 'closed' })]]) {
    r.post(p, (req, res) => { const u = me(req, res); if (!u) return; const j = fn(u, req.body || {}); res.status(j.error ? 400 : 200).json(j.error ? j : view(u.id)); });
  }
  // служебный вход для скрипта rt-refund.mjs / создания теста: только с токеном из файла saturday.rt.token
  r.post('/admin', (req, res) => {
    let tok = ''; try { tok = fs.readFileSync(RT_TOKEN, 'utf8').trim(); } catch (e) {}
    if (!tok || req.get('X-Rt-Token') !== tok) return res.status(403).json({ error: 'forbidden' });
    const b = req.body || {};
    const f = { 'rt-create': () => rtCreate(b), 'rt-allow': () => rtAllow(b.uids), 'rt-start': () => rtStart(b), 'rt-abort': () => rtAbort(), 'rt-status': () => rtStatus(), 'broadcast': () => broadcastStart({ key: b.key, dry: b.dry === true, limit: Number(b.limit) || 0, only: Array.isArray(b.only) ? b.only : null }), 'bc-status': () => ({ ...bcState }), 'text': () => ({ ru: annText(b.key, 'ru'), en: annText(b.key, 'en'), uk: annText(b.key, 'uk') }), 'rt-refund': () => rtRefund({ limit: Number(b.limit) || 0, dry: b.dry === true, uid: b.uid || null }) }[b.op];
    if (!f) return res.status(400).json({ error: 'bad_op' });
    res.json(f());
  });
  // MTT: лобби турнира (tid = 'test', 'rt' или 50)
  const trOf = (req, u) => { const tid = String((req.body && req.body.tid) || req.query.tid || ''); if (tid === 'test') return isAdmin(u.id) ? S().test : null; if (tid === 'rt') return rtAllowed(u.id) ? S().rt : null; const ev = S().cur, f = Number(tid); return ev && FEES.includes(f) && allowed(u.id) ? ev.tiers[f] : null; };
  const mttOut = (res, tr, u, j) => { if (j && j.error) return res.status(400).json(j); res.json({ ok: true, now: now(), ...(j || {}), mtt: mtt.view(tr, u.id) }); };
  r.get('/mtt', (req, res) => { const u = me(req, res); if (!u) return; const tr = trOf(req, u); if (!tr || !tr.mtt) return res.json({ now: now(), mtt: null }); mttOut(res, tr, u); });
  r.get('/mtt/watch', (req, res) => { const u = me(req, res); if (!u) return; const tr = trOf(req, u); if (!tr || !tr.mtt) return res.status(404).json({ error: 'no_mtt' }); const w = mtt.watch(tr, req.query.no); if (!w) return res.status(404).json({ error: 'no_table' }); res.json({ now: now(), table: w }); });
  r.post('/mtt/rebuy', (req, res) => { const u = me(req, res); if (!u) return; const tr = trOf(req, u); if (!tr || !tr.mtt) return res.status(400).json({ error: 'closed' }); mttOut(res, tr, u, mtt.rebuy(tr, u.id, req.body && req.body.count)); });
  r.post('/mtt/decline', (req, res) => { const u = me(req, res); if (!u) return; const tr = trOf(req, u); if (!tr || !tr.mtt) return res.status(400).json({ error: 'closed' }); mttOut(res, tr, u, mtt.decline(tr, u.id)); });
  r.post('/mtt/addon', (req, res) => { const u = me(req, res); if (!u) return; const tr = trOf(req, u); if (!tr || !tr.mtt) return res.status(400).json({ error: 'closed' }); mttOut(res, tr, u, mtt.addon(tr, u.id)); });
  r.post('/mtt/late', (req, res) => { const u = me(req, res); if (!u) return; const tr = trOf(req, u); if (!tr || !tr.mtt) return res.status(400).json({ error: 'closed' }); if (tr.tid !== 'test' && !(req.body && req.body.adult === true)) return res.status(400).json({ error: 'need18' }); mttOut(res, tr, u, mtt.lateJoin(tr, u.id, u.name)); });
  r.post('/here', (req, res) => { const u = me(req, res); if (!u) return; const j = here(u.id); res.status(j.error ? 400 : 200).json(j.error ? j : view(u.id)); });
  return r;
}
// для сверки денег: сколько CROWN сейчас лежит во взносах
export function escrowTotal() {
  const ev = S().cur; let s = 0;
  if (ev) for (const f of FEES) for (const p of Object.values(ev.tiers[f].players)) s += cents(p.paid || 0);
  const rt = S().rt; if (rt) for (const v of Object.values(rt.held || {})) s += v;   // закрытый тест: CROWN ждут возврата
  return s / 100;
}
