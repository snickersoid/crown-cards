// Мультистоловые покерные турниры (MTT) Crown Cards. Отдельный модуль (Алексей 09.12.2026).
// Правила взяты из Poker TDA, Robert's Rules и практики PokerStars / Poker Mavens (docs/mtt-research.md):
//  - за столом до 8 игроков, у каждого стола свой экземпляр движка (tavern-poker.mjs, комната r.tour);
//  - столы балансируются ПОСЛЕ окончания раздачи: пересаживают того, кто следующим будет большим блайндом, на худшую позицию (TDA 11A);
//  - когда игроков помещается на один стол меньше, самый маленький стол ломается, игроки садятся на свободные места (TDA 10);
//  - поздняя регистрация: место за самым маленьким столом, полный стартовый стек;
//  - ребай (одиночный / двойной) в период ребаев: вместо вылета предлагается ребай; стек докладывается только между раздачами;
//  - после закрытия поздней регистрации перерыв, в нём аддон (один раз);
//  - при одновременном вылете выше место у того, кто начал раздачу с большим стеком;
//  - на пузыре hand-for-hand: столы играют раздачи одновременно (следующая раздача — когда закончили все).
// Все деньги ходят только через saturday.mjs: сюда они приходят функциями X.charge / X.canPay. Новых денег модуль не вводит.
// Состояние турнира лежит в tr.mtt (JSON), столы — в движке; после перезапуска restore(tr) рассаживает живых заново.

export const DEFAULT_CFG = {
  seats: 8,                       // максимум за столом
  startChips: 1500,
  levelMs: 10 * 60e3,
  levels: [10, 15, 25, 50, 75, 100, 150, 200, 300, 400, 600, 800, 1000, 1500, 2000, 3000, 5000],   // малый блайнд по уровням
  fee: 0,                         // бай-ин (подставляет saturday.mjs из тира; в тесте условные 100)
  rakePct: 5,
  gtd: 0,                         // гарантированный фонд (CROWN): если сбор меньше — разницу добавляет организатор
  free: false,                    // тест: деньги не трогаем, фонд условный
  // ── ждёт владельца ──
  lateLevels: 4,                  // поздняя регистрация до конца N-го уровня (можно lateMs — по времени)
  lateMs: 0,
  rebuy: { enabled: true, mode: 'single', limit: 2, costMult: 1, offerMs: 60e3, untilLate: true },   // limit >= 999 — без ограничения; double — двойной ребай только вместо вылета   // mode: 'single' | 'double' (двойной: можно взять два стека за раз за двойную цену)
  addon: { enabled: true, chipsMult: 1.5, costMult: 1, breakMs: 5 * 60e3 },
  payout: { alpha: 1.1, share: 0.15 },     // кривая призов при большом поле: ~15% оплачиваемых мест
  botRebuyP: 0.6, botAddonP: 0.7,
  script: [],                     // демо-сценарий: [{at: мс от старта, op: 'lateBots', n}]
};

let X = {
  poker: null, now: () => Date.now(), rand: Math.random,
  tierOf: () => null, tidOf: (tr) => tr.tid, isBot: (id) => String(id).startsWith('bot:'),
  charge: () => true, canPay: () => true, notify: () => {}, out: () => {}, touch: () => {}, log: () => {}, finish: () => {},
};
export function init(o) { X = { ...X, ...o }; }

const merge = (a, b) => { const o = { ...a }; for (const k of Object.keys(b || {})) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' ? merge(a[k], b[k]) : b[k]; return o; };
const cents = (x) => Math.round(x * 100);
const cnt = (r) => r.seats.filter(Boolean).length;
const liveIdx = (r) => r.seats.reduce((a, p, i) => (p && p.stack > 0 ? a.concat(i) : a), []);
const liveCount = (r) => liveIdx(r).length;
const ready = (r) => !r.hand || (r.hand.result && X.now() >= r.hand.endAt);
const rnd = (n) => Math.floor(X.rand() * n);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function create(o = {}) {
  const cfg = merge(DEFAULT_CFG, o);
  return { v: 1, cfg, left: 0, cnt: { entries: 0, rebuys: 0, addons: 0 }, chips: 0, pend: [], offers: {}, q: {}, hc: {}, nextNo: 1, moved: {}, seq: 0, ev: [],
    paused: 0, breakStart: 0, breakUntil: 0, breakDone: false, lateClosed: false, h4h: false, sd: {}, botAddon: {}, maxDiff: 0 };
}

// ── время, уровни, периоды ──────────────────────────────────────────────────
export function elapsed(tr) {
  const M = tr.mtt, t = X.now();
  const brk = M.breakUntil ? Math.min(t, M.breakUntil) - M.breakStart : 0;
  return Math.max(0, t - tr.startedAt - M.paused - brk);
}
export const levelIdx = (tr) => Math.min(tr.mtt.cfg.levels.length - 1, Math.floor(elapsed(tr) / tr.mtt.cfg.levelMs));
export function levelInfo(tr) {
  const M = tr.mtt, c = M.cfg, l = levelIdx(tr), last = l >= c.levels.length - 1;
  return { n: l + 1, sb: c.levels[l], bb: c.levels[l] * 2, next: last ? 0 : Math.max(0, (l + 1) * c.levelMs - elapsed(tr)), nextSb: last ? undefined : c.levels[l + 1], nextBb: last ? undefined : c.levels[l + 1] * 2, nextAnte: last ? undefined : 0 };
}
const lateEnd = (M) => (M.cfg.lateMs > 0 ? M.cfg.lateMs : M.cfg.lateLevels * M.cfg.levelMs);
export const lateOpen = (tr) => Boolean(tr.mtt) && tr.status === 'poker' && !tr.mtt.lateClosed && elapsed(tr) < lateEnd(tr.mtt);
export const lateLeft = (tr) => (lateOpen(tr) ? Math.max(0, lateEnd(tr.mtt) - elapsed(tr)) : 0);
export const rebuyOpen = (tr) => Boolean(tr.mtt) && tr.mtt.cfg.rebuy.enabled && lateOpen(tr);
export const addonOpen = (tr) => Boolean(tr.mtt) && tr.mtt.cfg.addon.enabled && Boolean(tr.mtt.breakUntil) && X.now() < tr.mtt.breakUntil;
const costs = (M) => ({ entry: M.cfg.fee, rebuy: M.cfg.fee * M.cfg.rebuy.costMult, addon: M.cfg.fee * M.cfg.addon.costMult });
const rooms = (tr) => X.poker.tourRooms(X.tidOf(tr));
const ev = (M, text) => { M.ev.push({ at: X.now(), text }); if (M.ev.length > 40) M.ev.shift(); };

// ── призы ───────────────────────────────────────────────────────────────────
// Оплачиваемые места — как в больших румах (PokerStars/WSOP/GG): около 13% поля (в диапазоне 10–15%), но не меньше 3 мест.
// n — число участников (входов); ребаи и аддоны число мест не меняют.
export function paidPlaces(n) { n = Math.floor(n); return n <= 1 ? 1 : n === 2 ? 2 : Math.min(n, Math.max(3, Math.round(n * 0.13))); }
// Лестница процентов по числу оплачиваемых мест: 3–9 — фиксированные строки (сумма 100), с 10 — формула k^-0.8 (плавная, победитель 22–28%).
const LADDER = {
  1: [100], 2: [65, 35], 3: [50, 30, 20], 4: [42, 27, 18, 13], 5: [38, 24, 17, 12, 9], 6: [35, 22, 15, 11, 9, 8],
  7: [33, 20, 14, 10, 8.5, 7.5, 7], 8: [31, 19, 13.5, 10, 8, 7, 6.5, 5], 9: [29.5, 18.5, 13, 9.5, 7.5, 6.5, 6, 5.5, 4],
};
export function ladder(p) {
  if (LADDER[p]) return LADDER[p].slice();
  const w = Array.from({ length: p }, (_, k) => Math.pow(k + 1, -0.8)), s = w.reduce((a, b) => a + b, 0);
  const pct = w.map((x) => Math.floor((x / s) * 10000) / 100);
  pct[0] = Math.round((100 - pct.slice(1).reduce((a, b) => a + b, 0)) * 100) / 100;
  return pct;
}
export function prizeSplit(n) { return ladder(paidPlaces(n)); }
// Раздача фонда (в копейках) по лестнице, целыми CROWN: остаток от округления — первому месту; сумма призов = фонду.
export function splitFund(fundCents, n) {
  const pct = prizeSplit(n), unit = 100;
  const amts = pct.map((p) => Math.floor(fundCents * p / 100 / unit) * unit);
  amts[0] += fundCents - amts.reduce((a, b) => a + b, 0);
  return pct.map((p, i) => ({ place: i + 1, pct: p, amt: amts[i] / 100 }));
}
// Фонд и гарантия: фонд = max(сбор − комиссия, GTD); разницу (оверлей) добавляет организатор.
export function poolOf(cfg, cnt) {
  const c = { entry: cfg.fee, rebuy: cfg.fee * cfg.rebuy.costMult, addon: cfg.fee * cfg.addon.costMult };
  const gross = cents(c.entry) * cnt.entries + cents(c.rebuy) * cnt.rebuys + cents(c.addon) * cnt.addons;
  const rake = cfg.free ? 0 : Math.floor(gross * cfg.rakePct / 100), net = gross - rake, g = cents(cfg.gtd || 0);
  const fund = Math.max(net, g);
  return { gross: gross / 100, rake: rake / 100, gtd: (cfg.gtd || 0), net: net / 100, fund: fund / 100, overlay: (fund - net) / 100, cents: fund, grossCents: gross, rakeCents: rake };
}
export function pool(tr) { return poolOf(tr.mtt.cfg, tr.mtt.cnt); }
export function prizePlan(tr) { return splitFund(pool(tr).cents, tr.mtt.cnt.entries); }

// ── места за столом: кто следующий блайнд, худшая позиция ────────────────────
// как в движке: кнопка — следующий живой по кругу после r.dealer, малый и большой блайнд — два следующих (хедз-ап: кнопка = малый)
function roles(live, dealer, N) {
  const order = [];
  for (let k = 1; k <= N; k++) { const i = (dealer + k + N) % N; if (live.includes(i)) order.push(i); }
  if (order.length < 2) return null;
  const two = order.length === 2;
  return { btn: order[0], sb: two ? order[0] : order[1], bb: two ? order[1] : order[2] };
}
export function waitBB(live, dealer, N, e) {   // через сколько раздач место e станет большим блайндом
  let d = dealer;
  for (let t = 0; t <= N; t++) { const ro = roles(live, d, N); if (!ro) return 0; if (ro.bb === e) return t; d = ro.btn; }
  return N;
}
export function nextBB(r) {                    // кто будет большим блайндом в ближайшей раздаче стола
  const live = liveIdx(r), ro = roles(live, r.dealer, r.seats.length);
  return ro ? ro.bb : (live.length ? live[0] : -1);
}
// место для нового игрока: 'worst' (балансировка: дольше всех до большого блайнда) или 'random' (поздняя регистрация, ломка стола).
// Место, где игрок сразу получил бы кнопку (бесплатная позиция), исключаем (TDA: не между малым блайндом и кнопкой).
export function chooseSeat(r, mode) {
  const N = r.seats.length, live = liveIdx(r), empties = r.seats.reduce((a, p, i) => (p ? a : a.concat(i)), []);
  if (!empties.length) return -1;
  if (live.length < 2) return empties[rnd(empties.length)];
  const info = empties.map((e) => { const l2 = live.concat(e).sort((a, b) => a - b), ro = roles(l2, r.dealer, N); return { e, btn: ro && ro.btn === e, w: waitBB(l2, r.dealer, N, e) }; });
  let c = info.filter((x) => !x.btn); if (!c.length) c = info;
  if (mode === 'worst') { const mx = Math.max(...c.map((x) => x.w)); c = c.filter((x) => x.w === mx); }
  return c[rnd(c.length)].e;
}
function movePlayer(tr, src, i, dst, mode, why) {
  const M = tr.mtt, p = src.seats[i], e = chooseSeat(dst, mode);
  if (!p || e < 0) return false;
  src.seats[i] = null; dst.seats[e] = p; src.rev++; dst.rev++;
  M.moved[p.id] = { id: ++M.seq, no: dst.tour.no, code: dst.code, from: src.tour.no, at: X.now(), why };
  if (M.offers[p.id]) M.offers[p.id].no = dst.tour.no;
  ev(M, (tr.players[p.id] ? tr.players[p.id].name : p.id) + ': стол ' + src.tour.no + ' → ' + dst.tour.no + (why === 'break' ? ' (ломка стола)' : ''));
  X.log({ op: 'mtt-move', uid: p.id, from: src.tour.no, to: dst.tour.no, why });
  X.notify(p.id, 'mtt_moved', { no: dst.tour.no });
  return true;
}
export const movedOf = (tr, uid) => { const m = tr && tr.mtt && tr.mtt.moved[uid]; return m ? { no: m.no, code: m.code, id: m.id } : null; };

// ── старт, рассадка ─────────────────────────────────────────────────────────
function newTable(tr, players) {
  const M = tr.mtt, no = M.nextNo++;
  const r = X.poker.tourOpen({ tid: X.tidOf(tr), no, seats: M.cfg.seats, fast: M.cfg.fast }, players, levelInfo(tr).sb);
  M.hc[no] = Math.max(0, ...Object.values(M.hc));
  return r;
}
const pl = (tr, id, stack) => ({ id, name: tr.players[id].name, stack, at: X.isBot(id) ? 0 : X.now() });
// ids — игроки (tr.alive хранит стеки). Стол: ceil(n/seats), случайная рассадка, разница ≤ 1
export function open(tr, ids) {
  const M = tr.mtt; M.left = ids.length; M.cnt.entries = ids.length; M.chips = ids.length * M.cfg.startChips;
  seat(tr, shuffle(ids.slice()), true);
  M.hc = {}; for (const r of rooms(tr)) M.hc[r.tour.no] = 0;
  ev(M, 'Старт: ' + ids.length + ' игроков, столов ' + rooms(tr).length);
}
function seat(tr, ids, init) {
  const M = tr.mtt, n = Math.max(1, Math.ceil(ids.length / M.cfg.seats));
  if (init) M.nextNo = 1;
  for (let t = 0; t < n; t++) {
    const part = ids.filter((_, k) => k % n === t).map((id) => pl(tr, id, tr.alive[id]));
    newTable(tr, part);
  }
}
// после перезапуска сервера: столов нет, живые игроки — из снимка tr.alive
export function restore(tr) {
  const M = tr.mtt;
  M.offers = {}; M.q = {};
  const ids = Object.keys(tr.alive);
  for (const id of ids) if (!(tr.alive[id] > 0)) { tr.alive[id] = 0; }
  M.left = ids.length + M.pend.length;
  seat(tr, shuffle(ids), true);
  M.hc = {}; for (const r of rooms(tr)) M.hc[r.tour.no] = 0;
  ev(M, 'Столы восстановлены после перезапуска');
}

// ── поздняя регистрация ─────────────────────────────────────────────────────
export function lateJoin(tr, uid, name, opt = {}) {
  const M = tr.mtt;
  if (!M || tr.status !== 'poker') return { error: 'closed' };
  if (!lateOpen(tr)) return { error: 'late_closed' };
  if (tr.players[uid]) return { error: 'already' };
  const c = costs(M);
  if (!opt.bot && !M.cfg.free && !X.canPay(tr, uid, c.entry)) return { error: 'no_money', need: c.entry };
  if (!opt.bot && !X.charge(tr, uid, c.entry, 'entry')) return { error: 'no_money', need: c.entry };
  tr.players[uid] = { name: String(name || 'Игрок').slice(0, 32), paid: opt.bot || M.cfg.free ? 0 : c.entry, here: true, at: X.now(), bot: Boolean(opt.bot), late: true, rebuys: 0 };
  tr.order.push(uid);
  tr.alive[uid] = M.cfg.startChips; tr.total = (tr.total || 0) + 1;
  M.left++; M.cnt.entries++; M.chips += M.cfg.startChips;
  const all = rooms(tr), free = all.filter((r) => cnt(r) < M.cfg.seats).sort((a, b) => cnt(a) - cnt(b) || a.tour.no - b.tour.no);
  let r = free[0];
  const p = pl(tr, uid, M.cfg.startChips);
  if (r) {
    const e = chooseSeat(r, 'random');
    X.poker.tourSeat(r, p);                                   // движок кладёт на первое свободное; переставляем на выбранное место
    const k = r.seats.findIndex((s) => s && s.id === uid);
    if (k !== e && e >= 0) { r.seats[e] = r.seats[k]; r.seats[k] = null; }
  } else r = newTable(tr, [p]);
  M.moved[uid] = { id: ++M.seq, no: r.tour.no, code: r.code, from: 0, at: X.now(), why: 'late' };
  ev(M, p.name + ' — поздняя регистрация, стол ' + r.tour.no);
  X.log({ op: 'mtt-late', uid, table: r.tour.no });
  X.touch();
  return { ok: true, table: r.tour.no };
}

// ── ребай и аддон ───────────────────────────────────────────────────────────
const seatOf = (tr, uid) => { for (const r of rooms(tr)) { const i = r.seats.findIndex((p) => p && p.id === uid); if (i >= 0) return { r, i, p: r.seats[i] }; } return null; };
export function rebuyInfo(tr, uid) {
  const M = tr.mtt, rb = M.cfg.rebuy, pp = tr.players[uid], s = seatOf(tr, uid), off = M.offers[uid];
  const used = (pp && pp.rebuys) || 0, left = Math.max(0, rb.limit - used);
  const stack = s ? s.p.stack : null;
  const open = (rebuyOpen(tr) || Boolean(off)) && left > 0 && stack != null && (stack <= M.cfg.startChips || Boolean(off));
  return { open, used, limit: rb.limit, left, mode: rb.mode, cost: costs(M).rebuy, chips: M.cfg.startChips, maxCount: rb.mode === 'double' && (off || stack === 0) ? Math.min(2, left) : Math.min(1, left),
    unlimited: rb.limit >= 999,
    offer: off ? { until: off.until, left: Math.max(0, off.until - X.now()) } : null, queued: Boolean(M.q[uid] && M.q[uid].kind === 'rebuy'), stack };
}
export function addonInfo(tr, uid) {
  const M = tr.mtt, a = M.cfg.addon, pp = tr.players[uid], s = seatOf(tr, uid);
  return { enabled: a.enabled, open: addonOpen(tr) && Boolean(s) && !(pp && pp.addon) && !(M.q[uid] && M.q[uid].kind === 'addon'), taken: Boolean(pp && pp.addon), queued: Boolean(M.q[uid] && M.q[uid].kind === 'addon'),
    chips: Math.round(M.cfg.startChips * a.chipsMult), cost: costs(M).addon, left: addonOpen(tr) ? Math.max(0, M.breakUntil - X.now()) : 0 };
}
function grant(tr, r, i, count, kind) {      // докладываем фишки в место (между раздачами или игроку не в раздаче)
  const M = tr.mtt, p = r.seats[i], uid = p.id, c = costs(M), pp = tr.players[uid];
  const chips = kind === 'addon' ? Math.round(M.cfg.startChips * M.cfg.addon.chipsMult) : M.cfg.startChips * count;
  const price = kind === 'addon' ? c.addon : c.rebuy * count;
  if (!X.isBot(uid) && !X.charge(tr, uid, price, kind)) return false;
  if (!X.isBot(uid) && !M.cfg.free && pp) pp.paid = Math.round(((pp.paid || 0) + price) * 100) / 100;
  p.stack += chips; tr.alive[uid] = p.stack; M.chips += chips; r.rev++;
  if (kind === 'addon') { pp.addon = true; M.cnt.addons++; } else { pp.rebuys = (pp.rebuys || 0) + count; M.cnt.rebuys += count; }
  delete M.offers[uid]; delete M.q[uid];
  ev(M, (pp ? pp.name : uid) + ': ' + (kind === 'addon' ? 'аддон +' + chips : 'ребай ×' + count));
  X.log({ op: 'mtt-' + kind, uid, count, chips });
  X.touch();
  return true;
}
export function decline(tr, uid) {       // игрок отказался от ребая: предложение истекает, вылет на ближайшем расчёте
  const M = tr.mtt, off = M && M.offers[uid]; if (!off) return { error: 'no_offer' };
  off.until = 0; return { ok: true };
}
export function rebuy(tr, uid, count = 1) {
  const M = tr.mtt; if (!M || tr.status !== 'poker') return { error: 'closed' };
  const s = seatOf(tr, uid); if (!s) return { error: 'not_in' };
  const inf = rebuyInfo(tr, uid);
  if (!inf.open) return { error: M.cfg.rebuy.enabled && !rebuyOpen(tr) && !inf.offer ? 'rebuy_closed' : inf.left <= 0 ? 'rebuy_limit' : 'rebuy_stack' };
  count = Math.floor(Number(count)) === 2 ? 2 : 1;
  if (count > inf.maxCount) return { error: inf.left <= 0 ? 'rebuy_limit' : 'rebuy_single' };
  if (!M.cfg.free && !X.canPay(tr, uid, costs(M).rebuy * count)) return { error: 'no_money', need: costs(M).rebuy * count };
  if (M.offers[uid]) { if (!grant(tr, s.r, s.i, count, 'rebuy')) return { error: 'no_money' }; return { ok: true, now: true }; }
  M.q[uid] = { kind: 'rebuy', count, at: X.now() };      // фишки добавим между раздачами
  return { ok: true, queued: true };
}
export function addon(tr, uid) {
  const M = tr.mtt; if (!M || tr.status !== 'poker') return { error: 'closed' };
  const s = seatOf(tr, uid); if (!s) return { error: 'not_in' };
  if (!M.cfg.addon.enabled || !addonOpen(tr)) return { error: 'addon_closed' };
  if (tr.players[uid].addon || (M.q[uid] && M.q[uid].kind === 'addon')) return { error: 'addon_taken' };
  if (!M.cfg.free && !X.canPay(tr, uid, costs(M).addon)) return { error: 'no_money', need: costs(M).addon };
  M.q[uid] = { kind: 'addon', at: X.now() };
  return { ok: true, queued: true };
}
function applyQueues(tr, r) {
  const M = tr.mtt;
  r.seats.forEach((p, i) => {
    const q = p && M.q[p.id]; if (!q) return;
    if (q.kind === 'rebuy') {
      const inf = rebuyInfo(tr, p.id);
      if (inf.left >= q.count && p.stack <= M.cfg.startChips && (rebuyOpen(tr) || M.offers[p.id])) grant(tr, r, i, q.count, 'rebuy'); else { delete M.q[p.id]; X.notify(p.id, 'mtt_rebuy_no', {}); }
    } else if (q.kind === 'addon') {
      if (!tr.players[p.id].addon) grant(tr, r, i, 1, 'addon'); else delete M.q[p.id];
    }
  });
}

// ── вылеты и места ──────────────────────────────────────────────────────────
function eliminate(tr, r, i, start) {
  const M = tr.mtt, p = r.seats[i];
  M.pend.push({ uid: p.id, start: start || 0, at: X.now(), r: X.rand() });
  delete tr.alive[p.id]; delete M.q[p.id]; delete M.offers[p.id];
  r.seats[i] = null; r.rev++;
}
function finalize(tr) {
  const M = tr.mtt; if (!M.pend.length) return;
  // одновременный вылет: меньший стек на начало раздачи — худшее место; равные — случайно
  M.pend.sort((a, b) => a.start - b.start || a.r - b.r);
  for (const b of M.pend) {
    const place = M.left--;
    tr.out.push({ uid: b.uid, place, at: b.at, start: b.start });
    X.log({ op: 'bust', uid: b.uid, place });
    X.out(b.uid, place);
    ev(M, (tr.players[b.uid] ? tr.players[b.uid].name : b.uid) + ' выбыл: ' + place + ' место');
  }
  M.pend = [];
}
// поздняя регистрация увеличивает поле уже после первых вылетов: итоговые места = число участников − порядок вылета (худший вылетел первым)
export function normalizePlaces(tr) {
  const n = tr.mtt.cnt.entries;
  tr.out.forEach((o, k) => { o.place = n - k; });
}
function busted(tr, r, i) {
  const M = tr.mtt, p = r.seats[i], uid = p.id, t = X.now(), off = M.offers[uid], h = r.hand;
  if (off) { if (t < off.until) return; ev(M, 'ребай не взят: ' + (tr.players[uid] || {}).name); eliminate(tr, r, i, off.start); return; }
  const start = h && h.start0 && h.start0[i] != null ? h.start0[i] : 0;
  tr.alive[uid] = 0;
  const inf = rebuyInfo(tr, uid);
  if ((rebuyOpen(tr)) && inf.left > 0) {
    if (X.isBot(uid)) {
      if (X.rand() < M.cfg.botRebuyP) { const cnt2 = M.cfg.rebuy.mode === 'double' && inf.left >= 2 && X.rand() < 0.4 ? 2 : 1; if (grant(tr, r, i, cnt2, 'rebuy')) return; }
    } else if (M.cfg.free || X.canPay(tr, uid, costs(M).rebuy)) {
      M.offers[uid] = { until: t + M.cfg.rebuy.offerMs, no: r.tour.no, start };
      X.notify(uid, 'mtt_offer', { s: Math.round(M.cfg.rebuy.offerMs / 1000) });
      ev(M, (tr.players[uid] || {}).name + ' вылетел — предложен ребай');
      return;
    }
  }
  eliminate(tr, r, i, start);
}
function settleAll(tr, rs) {
  const M = tr.mtt;
  for (const r of rs) {
    if (!ready(r)) continue;
    r.seats.forEach((p, i) => { if (!p) return; if (p.stack > 0) { tr.alive[p.id] = p.stack; return; } busted(tr, r, i); });
    applyQueues(tr, r);
  }
  const barrier = rs.every((x) => ready(x) || liveCount(x) < 2);
  if (!M.h4h || barrier) finalize(tr);
}

// ── состояние: поздняя регистрация, перерыв, hand-for-hand, демо-скрипт ─────
export function tick(tr) {
  const M = tr.mtt; if (!M || tr.status !== 'poker') return;
  const t = X.now(), c = M.cfg;
  if (!M.lateClosed && elapsed(tr) >= lateEnd(M)) { M.lateClosed = true; ev(M, 'Поздняя регистрация закрыта'); X.log({ op: 'mtt-late-closed' }); }
  if (M.lateClosed && c.addon.enabled && !M.breakDone && !M.breakUntil) {
    M.breakStart = t; M.breakUntil = t + c.addon.breakMs; ev(M, 'Перерыв: аддон');
    for (const id of Object.keys(tr.alive)) if (X.isBot(id) && X.rand() < c.botAddonP) M.q[id] = { kind: 'addon', at: t };
    for (const id of Object.keys(tr.alive)) X.notify(id, 'mtt_break', { m: Math.round(c.addon.breakMs / 60000 * 10) / 10 });
  }
  if (M.breakUntil && t >= M.breakUntil) { M.paused += M.breakUntil - M.breakStart; M.breakUntil = 0; M.breakStart = 0; M.breakDone = true; ev(M, 'Перерыв закончился'); }
  const n = rooms(tr).length;
  const h = M.lateClosed && n > 1 && M.left > paidPlaces(M.cnt.entries) && M.left - paidPlaces(M.cnt.entries) <= n;
  if (h !== M.h4h) { M.h4h = h; ev(M, h ? 'Пузырь: hand-for-hand' : 'Hand-for-hand закончен'); }
  c.script.forEach((s, k) => {
    if (M.sd[k] || elapsed(tr) < s.at) return;
    M.sd[k] = true;
    if (s.op === 'lateBots') for (let j = 0; j < s.n; j++) { const id = 'bot:m' + (Object.keys(tr.players).length + 1); lateJoin(tr, id, (c.botNames || ['Бот'])[(Object.keys(tr.players).length) % (c.botNames || ['Бот']).length] + ' ' + (Object.keys(tr.players).length + 1), { bot: true }); }
  });
}

// ── главный вход: перед каждой раздачей любого стола ────────────────────────
export function beforeHand(r) {
  const tr = X.tierOf(r.tour.tid);
  if (!tr || !tr.mtt || tr.status !== 'poker') { X.poker.tourClose(r); return false; }
  const M = tr.mtt, N = M.cfg.seats, t = X.now();
  tick(tr);
  const li = levelInfo(tr); r.sb = li.sb; r.bb = li.bb;
  let rs = rooms(tr);
  settleAll(tr, rs);
  if (M.left <= 1) { normalizePlaces(tr); X.finish(tr); return false; }
  for (const x of rs) if (ready(x) && cnt(x) === 0 && x !== r) { X.poker.tourClose(x); delete M.hc[x.tour.no]; }
  rs = rooms(tr);
  if (!rs.includes(r)) return false;
  // ломка стола: игроков помещается на меньшее число столов — ломаем самый маленький (при равенстве — с большим номером)
  const total = rs.reduce((a, x) => a + cnt(x), 0), need = Math.ceil(total / N);
  if (rs.length > need) {
    const tgt = rs.slice().sort((a, b) => cnt(a) - cnt(b) || b.tour.no - a.tour.no)[0];
    if (tgt === r) {
      for (const i of shuffle(r.seats.reduce((a, p, k) => (p ? a.concat(k) : a), []))) {
        const dst = rs.filter((x) => x !== r && cnt(x) < N).sort((a, b) => cnt(a) - cnt(b) || a.tour.no - b.tour.no)[0];
        if (dst) movePlayer(tr, r, i, dst, 'random', 'break');
      }
      ev(M, 'Стол ' + r.tour.no + ' сломан' + (rs.length - 1 === 1 ? ' — финальный стол' : ''));
      X.log({ op: 'mtt-break', no: r.tour.no, tables: rs.length - 1 });
      X.poker.tourClose(r); delete M.hc[r.tour.no];
      X.touch();
      return false;
    }
  } else {
    // балансировка (после раздачи этого стола, заодно выравниваем и другие готовые столы): лишнего отдаёт самому маленькому столу тот,
    // кто будет следующим большим блайндом (на худшую позицию). Столы, где идёт раздача, не трогаем.
    for (let g = 0; g < 40; g++) {
      const big = rs.filter((x) => ready(x)).sort((a, b) => cnt(b) - cnt(a) || a.tour.no - b.tour.no)[0];
      const dst = rs.filter((x) => x !== big && cnt(x) < N).sort((a, b) => cnt(a) - cnt(b) || a.tour.no - b.tour.no)[0];
      if (!big || !dst || cnt(big) - cnt(dst) < 2) break;
      const i = nextBB(big); if (i < 0 || !movePlayer(tr, big, i, dst, 'worst', 'balance')) break;
    }
  }
  const cs = rs.map(cnt); M.maxDiff = Math.max(M.maxDiff || 0, Math.max(...cs) - Math.min(...cs));
  if (M.breakUntil && t < M.breakUntil) return false;                        // перерыв: новых раздач нет (столы при этом балансируются и ломаются)
  if (liveCount(r) < 2) return false;
  if (M.h4h) {                                                               // hand-for-hand: следующая раздача, когда закончили все столы
    const c = M.hc[r.tour.no] || 0;
    for (const x of rs) { if (x === r || liveCount(x) < 2) continue; const cx = M.hc[x.tour.no] || 0; if (cx < c || (cx === c && !ready(x))) return false; }
  }
  M.hc[r.tour.no] = (M.hc[r.tour.no] || 0) + 1;
  X.touch();
  return true;
}

// ── экран ───────────────────────────────────────────────────────────────────
const nm = (tr, id) => (tr.players[id] ? tr.players[id].name : '');
export function tableInfo(tr, r, uid) {         // коротко — в состояние стола (tour.mtt)
  const M = tr.mtt; if (!M) return undefined;
  const rs = rooms(tr), seated = rs.reduce((a, x) => a + liveCount(x), 0), chips = rs.reduce((a, x) => a + x.seats.reduce((s, p) => s + (p ? p.stack : 0), 0), 0);
  return { tables: rs.length, left: M.left, avg: seated ? Math.round(chips / seated) : 0, h4h: M.h4h, break: M.breakUntil ? Math.max(0, M.breakUntil - X.now()) : 0, late: lateLeft(tr),
    final: rs.length === 1 && M.left <= M.cfg.seats && M.lateClosed, moved: movedOf(tr, uid), rebuy: rebuyInfo(tr, uid), addon: addonInfo(tr, uid) };
}
export function view(tr, uid) {
  const M = tr.mtt; if (!M) return null;
  const run = tr.status === 'poker', rs = run ? rooms(tr).sort((a, b) => a.tour.no - b.tour.no) : [];
  const tables = rs.map((x) => {
    const pls = x.seats.map((p, i) => (p ? { seat: i, name: p.name, stack: p.stack, me: p.id === uid, bot: Boolean(p.bot) || undefined, away: p.away || undefined, rebuys: (tr.players[p.id] || {}).rebuys || 0, offer: M.offers[p.id] ? true : undefined,
      btn: x.hand && x.hand.dealer === i || undefined } : null)).filter(Boolean);
    const sum = pls.reduce((a, p) => a + p.stack, 0), act = pls.filter((p) => p.stack > 0).length;
    return { no: x.tour.no, code: x.code, count: pls.length, avg: act ? Math.round(sum / act) : 0, hand: x.n, blinds: x.sb + '/' + x.bb, inHand: Boolean(x.hand && !x.hand.result), players: pls, mine: pls.some((p) => p.me) };
  });
  const all = tables.flatMap((x) => x.players.map((p) => ({ name: p.name, stack: p.stack, table: x.no, me: p.me, rebuys: p.rebuys, offer: p.offer })));
  all.sort((a, b) => b.stack - a.stack);
  const seated = all.filter((p) => p.stack > 0), chips = all.reduce((a, p) => a + p.stack, 0);
  const myT = tables.find((x) => x.mine), pp = tr.players[uid];
  const out = tr.out.slice().sort((a, b) => a.place - b.place).map((o) => ({ place: o.place, name: nm(tr, o.uid), me: o.uid === uid, rebuys: (tr.players[o.uid] || {}).rebuys || 0 }));
  const po = pool(tr), plan = prizePlan(tr), paid = plan.length;
  const myOut = tr.out.find((o) => o.uid === uid);
  const prizes = tr.status === 'done' && tr.prizes && tr.prizes.length ? tr.prizes.map((p) => ({ place: p.place, name: nm(tr, p.uid) || p.name || '', amt: p.amt, me: p.uid === uid })) : plan.map((p) => ({ place: p.place, pct: p.pct, amt: p.amt }));
  return { on: true, status: tr.status, free: M.cfg.free, cfg: { seats: M.cfg.seats, start: M.cfg.startChips, levelSec: Math.round(M.cfg.levelMs / 1000), fee: M.cfg.fee, lateLevels: M.cfg.lateLevels, lateMs: M.cfg.lateMs, rebuy: M.cfg.rebuy, addon: { ...M.cfg.addon, chips: Math.round(M.cfg.startChips * M.cfg.addon.chipsMult) } },
    level: run ? levelInfo(tr) : null, levels: M.cfg.levels.map((sb, k) => ({ n: k + 1, sb, bb: sb * 2, ante: 0 })),
    late: { open: lateOpen(tr), left: lateLeft(tr), levels: M.cfg.lateLevels, ms: M.cfg.lateMs, endLevel: M.cfg.lateMs > 0 ? Math.ceil(M.cfg.lateMs / M.cfg.levelMs) : M.cfg.lateLevels },
    break: { active: Boolean(M.breakUntil), left: M.breakUntil ? Math.max(0, M.breakUntil - X.now()) : 0, done: M.breakDone },
    h4h: M.h4h, final: run && rs.length === 1 && M.left <= M.cfg.seats && M.lateClosed, left: M.left, entries: M.cnt.entries, rebuysTotal: M.cnt.rebuys, addonsTotal: M.cnt.addons,
    avg: seated.length ? Math.round(chips / seated.length) : 0, chipsTotal: M.chips, paidPlaces: paid,
    pool: { gross: po.gross, rake: po.rake, fund: po.fund, gtd: po.gtd, overlay: po.overlay, entries: M.cnt.entries, rebuys: M.cnt.rebuys, addons: M.cnt.addons }, prizes,
    tables, players: all, out, myTable: myT ? { no: myT.no, code: myT.code } : null, myPlace: myOut ? myOut.place : null, moved: movedOf(tr, uid),
    rebuy: pp ? rebuyInfo(tr, uid) : null, addon: pp ? addonInfo(tr, uid) : null, canLate: lateOpen(tr) && !pp, events: M.ev.slice(-12).map((e) => ({ at: e.at, text: e.text })) };
}
// наблюдатель: стол без чужих закрытых карт (только вскрытые)
export function watch(tr, no) {
  const r = rooms(tr).find((x) => x.tour.no === Number(no)); if (!r) return null;
  const h = r.hand, shown = (h && h.result && h.result.shown) || [];
  return { no: r.tour.no, code: r.code, sb: r.sb, bb: r.bb, hand: r.n, level: levelInfo(tr),
    seats: r.seats.map((p, i) => { if (!p) return null; const s = h && h.s[i], sh = shown.find((x) => x.seat === i);
      return { name: p.name, stack: p.stack, bot: p.bot || undefined, bet: s ? s.bet : 0, folded: s && s.folded || undefined, allin: s && s.allIn || undefined, dealer: h && h.dealer === i || undefined,
        inHand: Boolean(s && !s.folded) || undefined, cards: sh ? sh.cards : (h && h.runout && s && !s.folded && h.open && h.open.includes(i) ? s.cards.map((c) => c.id) : undefined), offer: M_offer(tr, p.id) }; }),
    board: h ? h.board.map((c) => c.id) : [], pot: h ? h.pot : 0, street: h ? h.street : null, toAct: h ? h.toAct : -1,
    result: h && h.result ? { winners: h.result.winners, shown: shown.map((x) => ({ seat: x.seat, cards: x.cards, name: x.name })), uncontested: h.result.uncontested || undefined } : null, log: h ? h.log.slice(-6) : [] };
}
const M_offer = (tr, id) => (tr.mtt.offers[id] ? true : undefined);
