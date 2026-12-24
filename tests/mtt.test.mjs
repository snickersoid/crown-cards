// Тесты MTT (mtt.mjs): балансировка, ломка столов, поздняя регистрация, ребаи, аддон, фонд, места, hand-for-hand,
// и симуляции ботами на 9, 17, 50 и 200 игроков до конца. Запуск: node --test --test-force-exit tests/
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.TAVERN_GOLD_FILE = process.env.TAVERN_GOLD_FILE || '/tmp/tp-gold-test-mtt.json';
const tp = await import('../tavern-poker.mjs');
const mtt = await import('../mtt.mjs');
const T = tp._t;

// ── стенд: часы, генератор случайных, «турнир» без денег ──
let clock = 1e9;
tp.setClock(() => clock);
tp.setHandLog(null);   // тесты не пишут в боевой журнал раздач
let seed = 12345;
const rand = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const trs = {}, paid = [];
let stat = null;      // сбор статистики разницы столов
const finishFn = (tr) => {
  const win = Object.keys(tr.alive)[0];
  if (win) tr.out.push({ uid: win, place: 1, at: clock });
  tr.finalStacks = {}; for (const r of tp.tourRooms(tr.tid)) for (const p of r.seats) if (p) tr.finalStacks[p.id] = p.stack;
  for (const r of tp.tourRooms(tr.tid)) tp.tourClose(r);
  tr.status = 'done';
};
const wallet = { money: 1e9 };
mtt.init({ poker: tp, now: () => clock, rand, tierOf: (tid) => trs[tid], tidOf: (tr) => tr.tid, finish: finishFn,
  canPay: (tr, uid, amt) => wallet.money >= amt, charge: (tr, uid, amt, kind) => { if (wallet.money < amt) return false; wallet.money -= amt; paid.push({ uid, amt, kind }); return true; } });
tp.tourHooks({ beforeHand: (r) => {
  const res = mtt.beforeHand(r);
  if (stat) { const tr = trs[r.tour.tid]; const rs = tp.tourRooms(r.tour.tid); if (tr && tr.status === 'poker' && rs.length > 1) {
      const cs = rs.map((x) => x.seats.filter(Boolean).length), total = cs.reduce((a, b) => a + b, 0), need = Math.ceil(total / tr.mtt.cfg.seats);
      const mn = Math.min(...cs), fixable = rs.some((x, k) => cs[k] - mn >= 2 && !(!x.hand || (x.hand.result && clock >= x.hand.endAt)));   // стол больше на 2+, но ещё в раздаче — до его конца пересадить нельзя
      stat.calls++; const d = Math.max(...cs) - Math.min(...cs);
      if (rs.length === need && !fixable) { stat.checked++; stat.hist[d] = (stat.hist[d] || 0) + 1; if (d > 1) stat.bad.push({ d, cs }); }
      if (rs.length === need) { stat.hist2[d] = (stat.hist2[d] || 0) + 1; }
    } }
  return res;
}, view: () => ({}), bustMsg: () => '', moved: () => null, awayMs: 0 });

let tidN = 0;
function newTour(n, o = {}) {
  const tid = 'mt' + (++tidN);
  const tr = { tid, fee: 0, status: 'poker', players: {}, order: [], alive: {}, out: [], prizes: [], startedAt: clock, total: n };
  const cfg = { free: o.free !== false, fee: o.fee == null ? 100 : o.fee, startChips: 1500, levelMs: 20000, levels: [10, 15, 25, 50, 75, 100, 150, 200, 300, 500, 800, 1200, 2000, 3500, 6000, 10000, 20000, 40000, 80000, 150000],
    lateLevels: 2, rebuy: { enabled: true, mode: 'double', limit: 2, offerMs: 4000 }, addon: { enabled: true, chipsMult: 1.5, breakMs: 6000 }, fast: { turnMs: 10000, botMs: [20, 60], showMs: 150 }, ...(o.cfg || {}) };
  tr.mtt = mtt.create(cfg);
  const ids = [];
  for (let i = 0; i < n; i++) { const id = (o.human ? 'u' : 'bot:') + (i + 1); tr.players[id] = { name: 'И' + (i + 1), paid: 0, here: true, bot: !o.human }; tr.order.push(id); tr.alive[id] = cfg.startChips; ids.push(id); }
  trs[tid] = tr; mtt.open(tr, ids);
  return tr;
}
const rooms = (tr) => tp.tourRooms(tr.tid).sort((a, b) => a.tour.no - b.tour.no);
const cnt = (r) => r.seats.filter(Boolean).length;
const counts = (tr) => rooms(tr).map(cnt);
const chipsIn = (tr) => rooms(tr).reduce((a, r) => a + r.seats.reduce((s, p) => s + (p ? p.stack : 0), 0) + (r.hand && !r.hand.result ? r.hand.pot : 0), 0);
const drop = (tr) => { for (const r of tp.tourRooms(tr.tid)) tp.tourClose(r); };
const fill = (r, ids, stack = 1500) => { r.seats.fill(null); ids.forEach((id, i) => { r.seats[i] = { id, name: id, bot: id.startsWith('bot:'), stack, at: 0, away: false }; }); };
// стол из заданных мест: seats[i] = id | null
const put = (r, map, stack = 1500) => { r.seats.fill(null); for (const [i, id] of Object.entries(map)) r.seats[i] = { id, name: id, bot: true, stack, at: 0, away: false }; };

// ── 1. рассадка ──
test('старт: 17 игроков — 3 стола, разница ≤ 1, максимум 8', () => {
  const tr = newTour(17); const cs = counts(tr);
  assert.equal(cs.length, 3); assert.ok(Math.max(...cs) <= 8); assert.ok(Math.max(...cs) - Math.min(...cs) <= 1); assert.equal(cs.reduce((a, b) => a + b, 0), 17);
  assert.equal(rooms(tr)[0].seats.length, 8); drop(tr);
});
test('старт: 8 игроков — один стол, 9 — два', () => {
  let tr = newTour(8); assert.equal(counts(tr).length, 1); drop(tr);
  tr = newTour(9); assert.deepEqual(counts(tr).sort(), [4, 5]); drop(tr);
});

// ── 2. блайнды и место ──
test('nextBB / waitBB: следующий большой блайнд и худшая позиция', () => {
  const tr = newTour(16); const [a, b] = rooms(tr);
  put(a, { 0: 'a0', 1: 'a1', 2: 'a2', 3: 'a3', 4: 'a4', 5: 'a5', 6: 'a6', 7: 'a7' }); a.dealer = 0;
  assert.equal(mtt.nextBB(a), 3, 'кнопка 1, малый 2, большой 3');
  put(b, { 0: 'b0', 1: 'b1', 2: 'b2', 3: 'b3', 4: 'b4' }); b.dealer = 2;   // кнопка следующей раздачи — место 3, малый 4, большой 0
  const live = [0, 1, 2, 3, 4];
  const w = (e) => mtt.waitBB(live.concat(e).sort((x, y) => x - y), 2, 8, e);
  for (let k = 0; k < 40; k++) {
    const e = mtt.chooseSeat(b, 'worst'), cand = [5, 6, 7];
    const ws = cand.map(w), mx = Math.max(...ws);
    assert.ok(cand.includes(e)); assert.equal(w(e), mx, 'выбрано место с максимальным ожиданием большого блайнда');
  }
  drop(tr);
});
test('свободную кнопку (место, где игрок сразу получил бы баттон) не выдаём', () => {
  const tr = newTour(16); const [a] = rooms(tr);
  put(a, { 0: 'a0', 1: 'a1', 3: 'a3', 5: 'a5' }); a.dealer = 3;   // следующий баттон — место 5; место 4 лежит между 3 и 5: кнопка у него
  for (let k = 0; k < 60; k++) assert.notEqual(mtt.chooseSeat(a, 'random'), 4);
  drop(tr);
});

// ── 3. балансировка ──
test('балансировка после раздачи: большой стол отдаёт игрока, который будет большим блайндом, на худшую позицию', () => {
  const tr = newTour(16); const [a, b] = rooms(tr);
  put(a, { 0: 'a0', 1: 'a1', 2: 'a2', 3: 'a3', 4: 'a4', 5: 'a5', 6: 'a6', 7: 'a7' }); a.dealer = 0;
  put(b, { 0: 'b0', 1: 'b1', 2: 'b2', 3: 'b3', 4: 'b4' }); b.dealer = 2;
  const wait = mtt.waitBB; a.hand = null; b.hand = null;
  assert.equal(mtt.beforeHand(a), true);
  assert.equal(cnt(a), 7); assert.equal(cnt(b), 6);
  assert.ok(!a.seats.some((p) => p && p.id === 'a3'), 'ушёл тот, кто был бы большим блайндом (a3)');
  const e = b.seats.findIndex((p) => p && p.id === 'a3');
  assert.ok(e >= 5, 'сел на свободное место стола 2'); void wait;
  assert.equal(tr.mtt.moved.a3.no, b.tour.no);
  assert.equal(mtt.movedOf(tr, 'a3').code, b.code);
  drop(tr);
});
test('балансировка: разница 1 — никого не двигаем', () => {
  const tr = newTour(16); const [a, b] = rooms(tr);
  put(a, { 0: 'a0', 1: 'a1', 2: 'a2', 3: 'a3', 4: 'a4', 5: 'a5', 6: 'a6' }); put(b, { 0: 'b0', 1: 'b1', 2: 'b2', 3: 'b3', 4: 'b4', 5: 'b5' }); a.dealer = b.dealer = 0;
  mtt.beforeHand(a); assert.deepEqual([cnt(a), cnt(b)], [7, 6]); drop(tr);
});
test('балансировка: стол с нехваткой сам забирает у большого готового стола', () => {
  const tr = newTour(16); const [a, b] = rooms(tr);
  put(a, { 0: 'a0', 1: 'a1', 2: 'a2', 3: 'a3', 4: 'a4', 5: 'a5', 6: 'a6', 7: 'a7' }); put(b, { 0: 'b0', 1: 'b1', 2: 'b2', 3: 'b3', 4: 'b4' }); a.dealer = b.dealer = 0;
  mtt.beforeHand(b); assert.deepEqual([cnt(a), cnt(b)], [7, 6]); drop(tr);
});
test('балансировка не трогает стол, где идёт раздача', () => {
  const tr = newTour(16); const [a, b] = rooms(tr);
  put(a, { 0: 'a0', 1: 'a1', 2: 'a2', 3: 'a3', 4: 'a4', 5: 'a5', 6: 'a6', 7: 'a7' }); put(b, { 0: 'b0', 1: 'b1', 2: 'b2', 3: 'b3', 4: 'b4' });
  a.hand = { toAct: 2, s: [], pot: 0, result: null }; b.hand = null;
  mtt.beforeHand(b); assert.deepEqual([cnt(a), cnt(b)], [8, 5], 'у «a» идёт раздача — забирать нельзя'); drop(tr); a.hand = null;
});

// ── 4. ломка стола ──
test('ломка: 8 игроков на двух столах — ломается меньший, финальный стол на 8', () => {
  const tr = newTour(16); const [a, b] = rooms(tr);
  put(a, { 0: 'a0', 1: 'a1', 2: 'a2', 3: 'a3', 4: 'a4' }); put(b, { 0: 'b0', 1: 'b1', 2: 'b2' }); a.dealer = b.dealer = 0; tr.mtt.left = 8;
  assert.equal(mtt.beforeHand(a), true, 'большой стол продолжает играть');
  assert.equal(rooms(tr).length, 2, 'ломается только меньший, на своей очереди');
  assert.equal(mtt.beforeHand(b), false);
  assert.equal(rooms(tr).length, 1); assert.equal(cnt(rooms(tr)[0]), 8);
  for (const id of ['b0', 'b1', 'b2']) assert.ok(mtt.movedOf(tr, id), 'событие пересадки для ' + id);
  drop(tr);
});
test('ломка: 3 стола → 2, игроки сломанного стола идут на самые маленькие столы', () => {
  const tr = newTour(24); const [a, b, c] = rooms(tr);
  put(a, { 0: 'a0', 1: 'a1', 2: 'a2', 3: 'a3', 4: 'a4', 5: 'a5', 6: 'a6' }); put(b, { 0: 'b0', 1: 'b1', 2: 'b2', 3: 'b3', 4: 'b4', 5: 'b5' }); put(c, { 0: 'c0', 1: 'c1', 2: 'c2' }); tr.mtt.left = 16;
  a.dealer = b.dealer = c.dealer = 0;
  mtt.beforeHand(c); assert.equal(rooms(tr).length, 2); assert.deepEqual(counts(tr).sort(), [8, 8]); drop(tr);
});
test('ломка: при равенстве ломаем стол с большим номером', () => {
  const tr = newTour(24); const [a, b, c] = rooms(tr);
  put(a, { 0: 'a0', 1: 'a1', 2: 'a2', 3: 'a3', 4: 'a4' }); put(b, { 0: 'b0', 1: 'b1', 2: 'b2', 3: 'b3', 4: 'b4' }); put(c, { 0: 'c0', 1: 'c1', 2: 'c2', 3: 'c3', 4: 'c4' }); tr.mtt.left = 15;
  mtt.beforeHand(a); assert.equal(rooms(tr).length, 3, 'сломать должен только назначенный стол (c)'); mtt.beforeHand(c); assert.equal(rooms(tr).length, 2, '15 игроков помещаются в 2 стола: ломаем стол 3'); assert.ok(!rooms(tr).some((x) => x.tour.no === 3)); drop(tr);
});

// ── 5. поздняя регистрация ──
test('поздняя регистрация: до границы (по уровням) пускаем на самый маленький стол со стартовым стеком, после — закрыто', () => {
  clock = 2e9; const tr = newTour(16, { cfg: { levelMs: 1000, lateLevels: 2 } }); const [a, b] = rooms(tr);
  put(a, { 0: 'a0', 1: 'a1', 2: 'a2', 3: 'a3', 4: 'a4', 5: 'a5', 6: 'a6' }); put(b, { 0: 'b0', 1: 'b1', 2: 'b2', 3: 'b3' }); tr.mtt.left = 11;
  tr.players.late1 = undefined; delete tr.players.late1;
  clock += 1999; assert.equal(mtt.lateOpen(tr), true);
  const j = mtt.lateJoin(tr, 'bot:late1', 'Поздний', { bot: true });
  assert.equal(j.ok, true); assert.equal(j.table, b.tour.no, 'сел за самый маленький стол');
  assert.equal(b.seats.find((p) => p && p.id === 'bot:late1').stack, 1500);
  assert.equal(tr.mtt.cnt.entries, 17);
  clock += 1; assert.equal(mtt.lateOpen(tr), false, 'ровно на границе — закрыто');
  assert.deepEqual(mtt.lateJoin(tr, 'bot:late2', 'Опоздал', { bot: true }), { error: 'late_closed' });
  drop(tr);
});
test('поздняя регистрация по времени (lateMs) и повторный вход запрещён', () => {
  clock = 3e9; const tr = newTour(10, { cfg: { levelMs: 10000, lateMs: 5000, lateLevels: 0 } });
  clock += 4999; assert.equal(mtt.lateJoin(tr, 'bot:x1', 'X', { bot: true }).ok, true);
  assert.deepEqual(mtt.lateJoin(tr, 'bot:x1', 'X', { bot: true }), { error: 'already' });
  clock += 2; assert.equal(mtt.lateOpen(tr), false); drop(tr);
});
test('поздняя регистрация: все столы полные — открывается новый стол', () => {
  clock = 4e9; const tr = newTour(16, { cfg: { levelMs: 100000 } });
  assert.deepEqual(counts(tr), [8, 8]);
  const j = mtt.lateJoin(tr, 'bot:n1', 'Новый', { bot: true }); assert.equal(j.ok, true);
  assert.equal(rooms(tr).length, 3); assert.equal(cnt(rooms(tr)[2]), 1); drop(tr);
});
test('поздняя регистрация за деньги: платим по логике saturday (charge), нет денег — отказ', () => {
  clock = 5e9; const tr = newTour(10, { free: false, fee: 10, cfg: { levelMs: 100000 } });
  paid.length = 0; wallet.money = 5;
  assert.equal(mtt.lateJoin(tr, 'u900', 'Люди').error, 'no_money');
  wallet.money = 100; assert.equal(mtt.lateJoin(tr, 'u900', 'Люди').ok, true);
  assert.deepEqual(paid.pop(), { uid: 'u900', amt: 10, kind: 'entry' }); assert.equal(tr.players.u900.paid, 10); wallet.money = 1e9; drop(tr);
});

// ── 6. ребаи ──
function setStack(tr, id, stack) { for (const r of rooms(tr)) for (const p of r.seats) if (p && p.id === id) p.stack = stack; }
const stackOf = (tr, id) => { for (const r of rooms(tr)) for (const p of r.seats) if (p && p.id === id) return p.stack; return null; };
test('ребай: стек больше стартового — нельзя; ≤ стартового — можно, фишки добавляются в beforeHand', () => {
  clock = 6e9; const tr = newTour(10, { human: true, cfg: { levelMs: 100000, lateLevels: 5, rebuy: { mode: 'single', limit: 2 } } });
  setStack(tr, 'u1', 2000); assert.equal(mtt.rebuy(tr, 'u1', 1).error, 'rebuy_stack');
  setStack(tr, 'u1', 900);
  assert.deepEqual(mtt.rebuy(tr, 'u1', 1), { ok: true, queued: true });
  assert.equal(stackOf(tr, 'u1'), 900, 'в раздаче/до beforeHand ничего не добавлено');
  const r = rooms(tr).find((x) => x.seats.some((p) => p && p.id === 'u1')); r.hand = null; mtt.beforeHand(r);
  assert.equal(stackOf(tr, 'u1'), 2400); assert.equal(tr.players.u1.rebuys, 1); assert.equal(tr.mtt.cnt.rebuys, 1); drop(tr);
});
test('двойной ребай: два стека за раз, лимит на игрока', () => {
  clock = 7e9; const tr = newTour(10, { human: true, cfg: { levelMs: 100000, lateLevels: 5, rebuy: { mode: 'double', limit: 3 } } });
  setStack(tr, 'u2', 0);
  assert.equal(mtt.rebuy(tr, 'u2', 2).ok, true);
  const r = rooms(tr).find((x) => x.seats.some((p) => p && p.id === 'u2')); r.hand = null; mtt.beforeHand(r);
  assert.equal(stackOf(tr, 'u2'), 3000); assert.equal(tr.players.u2.rebuys, 2);
  setStack(tr, 'u2', 50);
  assert.equal(mtt.rebuy(tr, 'u2', 2).error, 'rebuy_single', 'осталось 1 из 3 — двойной уже нельзя');
  assert.equal(mtt.rebuy(tr, 'u2', 1).ok, true); mtt.beforeHand(r);
  assert.equal(tr.players.u2.rebuys, 3);
  setStack(tr, 'u2', 10); assert.equal(mtt.rebuy(tr, 'u2', 1).error, 'rebuy_limit'); drop(tr);
});
test('одиночный режим: двойной ребай запрещён', () => {
  clock = 8e9; const tr = newTour(10, { human: true, cfg: { levelMs: 100000, lateLevels: 5, rebuy: { mode: 'single', limit: 3 } } });
  setStack(tr, 'u3', 10); assert.equal(mtt.rebuy(tr, 'u3', 2).error, 'rebuy_single'); drop(tr);
});
test('вылет в период ребаев: предлагаем ребай вместо выбывания; взял — сидит со стартовым стеком', () => {
  clock = 9e9; const tr = newTour(10, { human: true, cfg: { levelMs: 100000, lateLevels: 5, rebuy: { mode: 'single', limit: 2, offerMs: 5000 } } });
  const r = rooms(tr).find((x) => x.seats.some((p) => p && p.id === 'u4')); setStack(tr, 'u4', 0); r.hand = null;
  mtt.beforeHand(r);
  assert.ok(tr.mtt.offers.u4, 'предложение ребая'); assert.equal(tr.out.length, 0, 'не выбыл');
  assert.equal(mtt.rebuyInfo(tr, 'u4').offer.left, 5000);
  assert.equal(mtt.rebuy(tr, 'u4', 1).now, true); assert.equal(stackOf(tr, 'u4'), 1500); assert.equal(tr.mtt.offers.u4, undefined); drop(tr);
});
test('вылет в период ребаев: не взял за время — выбывает с местом', () => {
  clock = 10e9; const tr = newTour(10, { human: true, cfg: { levelMs: 100000, lateLevels: 5, rebuy: { mode: 'single', limit: 2, offerMs: 5000 } } });
  const r = rooms(tr).find((x) => x.seats.some((p) => p && p.id === 'u5')); setStack(tr, 'u5', 0); r.hand = null;
  mtt.beforeHand(r); clock += 5001; mtt.beforeHand(r);
  assert.equal(tr.out.length, 1); assert.equal(tr.out[0].uid, 'u5'); assert.equal(tr.out[0].place, 10); assert.equal(stackOf(tr, 'u5'), null); drop(tr);
});
test('после окончания периода ребаев вылет — сразу выбывание', () => {
  clock = 11e9; const tr = newTour(10, { human: true, cfg: { levelMs: 1000, lateLevels: 1, addon: { enabled: false } } });
  clock += 1500; mtt.tick(tr); assert.equal(mtt.rebuyOpen(tr), false);
  const r = rooms(tr).find((x) => x.seats.some((p) => p && p.id === 'u6')); setStack(tr, 'u6', 0); r.hand = null; mtt.beforeHand(r);
  assert.equal(tr.out.length, 1); assert.equal(tr.mtt.offers.u6, undefined); assert.equal(mtt.rebuy(tr, 'u7', 1).error, 'rebuy_closed'); drop(tr);
});
test('ребай за деньги: списывается через charge, нет денег — ошибка и ничего не добавлено', () => {
  clock = 12e9; const tr = newTour(10, { human: true, free: false, fee: 20, cfg: { levelMs: 100000, lateLevels: 5, rebuy: { mode: 'single', limit: 2 } } });
  for (const id of Object.keys(tr.players)) tr.players[id].paid = 20;
  setStack(tr, 'u8', 100); wallet.money = 10; paid.length = 0;
  assert.equal(mtt.rebuy(tr, 'u8', 1).error, 'no_money'); assert.equal(stackOf(tr, 'u8'), 100);
  wallet.money = 1000; assert.equal(mtt.rebuy(tr, 'u8', 1).ok, true);
  const r = rooms(tr).find((x) => x.seats.some((p) => p && p.id === 'u8')); r.hand = null; mtt.beforeHand(r);
  assert.deepEqual(paid.pop(), { uid: 'u8', amt: 20, kind: 'rebuy' }); assert.equal(tr.players.u8.paid, 40); wallet.money = 1e9; drop(tr);
});

// ── 7. перерыв и аддон ──
test('перерыв после закрытия регистрации: раздач нет, аддон один раз, фишки между раздачами, часы блайндов стоят', () => {
  clock = 13e9; const tr = newTour(10, { human: true, cfg: { levelMs: 1000, lateLevels: 2, addon: { enabled: true, chipsMult: 2, breakMs: 3000 } } });
  assert.equal(mtt.addon(tr, 'u1').error, 'addon_closed', 'до перерыва аддон недоступен');
  clock += 2001; mtt.tick(tr);
  assert.equal(tr.mtt.lateClosed, true); assert.ok(tr.mtt.breakUntil, 'перерыв начался'); assert.equal(mtt.addonOpen(tr), true);
  const lv = mtt.levelInfo(tr).n, el = mtt.elapsed(tr);
  const r = rooms(tr).find((x) => x.seats.some((p) => p && p.id === 'u1'));
  assert.deepEqual(mtt.addon(tr, 'u1'), { ok: true, queued: true });
  assert.equal(mtt.addon(tr, 'u1').error, 'addon_taken');
  r.hand = null; assert.equal(mtt.beforeHand(r), false, 'во время перерыва раздач нет');
  assert.equal(stackOf(tr, 'u1'), 1500 + 3000, 'аддон 2 стартовых стека добавлен');
  clock += 1500; assert.equal(mtt.levelInfo(tr).n, lv); assert.equal(mtt.elapsed(tr), el, 'часы блайндов на перерыве стоят');
  clock += 1600; mtt.tick(tr); assert.equal(tr.mtt.breakUntil, 0);
  assert.equal(mtt.addon(tr, 'u1').error, 'addon_closed', 'после перерыва поздно');
  assert.equal(mtt.elapsed(tr), el + 100, 'после перерыва часы продолжают с того же места (+100 мс после его конца)');
  assert.equal(tr.mtt.cnt.addons, 1); assert.equal(tr.players.u1.addon, true); drop(tr);
});

// ── 8. фонд ──
test('призовой фонд: взносы + ребаи + аддоны − комиссия; места 1..N, сумма призов = фонду', () => {
  clock = 14e9; const tr = newTour(20, { free: false, fee: 10, cfg: { rakePct: 5 } });
  tr.mtt.cnt.rebuys = 4; tr.mtt.cnt.addons = 6;
  const p = mtt.pool(tr); assert.equal(p.gross, 20 * 10 + 4 * 10 + 6 * 10); assert.equal(p.rake, 15); assert.equal(p.fund, 285);
  const plan = mtt.prizePlan(tr); assert.equal(plan.length, mtt.paidPlaces(20)); assert.equal(Math.round(plan.reduce((a, x) => a + x.amt, 0) * 100) / 100, 285);
  assert.ok(plan.every((x, i) => i === 0 || plan[i - 1].amt >= x.amt), 'призы убывают');
  drop(tr);
});
test('структура призов: 9 игроков — три приза 50/30/20; 200 — 26 мест, победитель 15–30%', () => {
  assert.deepEqual(mtt.prizeSplit(9), [50, 30, 20]); assert.equal(mtt.paidPlaces(200), 26);
  const s = mtt.prizeSplit(200); assert.equal(s.length, 26); assert.ok(Math.abs(s.reduce((a, b) => a + b, 0) - 100) < 0.01); assert.ok(s[0] >= 15 && s[0] <= 30, 'первое место ' + s[0]);
  assert.equal(mtt.paidPlaces(50), 7); assert.equal(mtt.paidPlaces(17), 3);
});

// ── 9. места и hand-for-hand ──
test('одновременный вылет за столом: больше стек на начало раздачи — выше место', () => {
  clock = 15e9; const tr = newTour(10, { human: true, cfg: { levelMs: 1000, lateLevels: 1, addon: { enabled: false } } }); clock += 1500; mtt.tick(tr);
  const r = rooms(tr)[0]; const ids = r.seats.filter(Boolean).map((p) => p.id);
  const [x, y, z] = ids; const idx = (id) => r.seats.findIndex((p) => p && p.id === id);
  const start0 = Array(8).fill(null); start0[idx(x)] = 300; start0[idx(y)] = 900; start0[idx(z)] = 600;
  r.hand = { start0, result: { winners: [] }, endAt: 0, s: [] }; for (const id of [x, y, z]) r.seats[idx(id)].stack = 0;
  const left0 = tr.mtt.left; mtt.beforeHand(r);
  const place = (id) => tr.out.find((o) => o.uid === id).place;
  assert.equal(place(y), left0 - 2); assert.equal(place(z), left0 - 1); assert.equal(place(x), left0, 'самый маленький стек на начало раздачи — худшее место'); drop(tr);
});
test('hand-for-hand: стол, закончивший раздачу, ждёт остальные', () => {
  clock = 16e9; const tr = newTour(16, { cfg: { levelMs: 1000, lateLevels: 1, addon: { enabled: false } } }); clock += 1500;
  const [a, b] = rooms(tr); tr.mtt.left = 16; tr.mtt.cnt.entries = 115;   // оплачивается 15 мест, осталось 16 → пузырь идёт
  mtt.tick(tr); assert.equal(tr.mtt.h4h, true);
  a.hand = null; b.hand = null; tr.mtt.hc = { [a.tour.no]: 3, [b.tour.no]: 3 };
  assert.equal(mtt.beforeHand(a), true, 'первый стол начал 4-ю раздачу');
  assert.equal(tr.mtt.hc[a.tour.no], 4);
  a.hand = { toAct: 1, s: [], pot: 0, result: null };      // раздача идёт
  assert.equal(mtt.beforeHand(b), true, 'второй стол тоже начинает 4-ю');
  b.hand = { toAct: 1, s: [], pot: 0, result: null };
  a.hand = { result: {}, endAt: 0, s: [], start0: [] };      // у «a» раздача кончилась, у «b» ещё идёт
  assert.equal(mtt.beforeHand(a), false, 'ждёт, пока доиграет второй стол'); drop(tr);
});
test('hand-for-hand: места при вылетах в одном круге считаются вместе по стекам на начало раздачи', () => {
  clock = 17e9; const tr = newTour(16, { cfg: { levelMs: 1000, lateLevels: 1, addon: { enabled: false } } }); clock += 1500;
  const [a, b] = rooms(tr); tr.mtt.left = 16; tr.mtt.cnt.entries = 115; mtt.tick(tr); assert.equal(tr.mtt.h4h, true);
  const ia = a.seats.findIndex(Boolean), ib = b.seats.findIndex(Boolean), ua = a.seats[ia].id, ub = b.seats[ib].id;
  const sa = Array(8).fill(null), sb = Array(8).fill(null); sa[ia] = 200; sb[ib] = 800;
  a.seats[ia].stack = 0; b.seats[ib].stack = 0;
  a.hand = { start0: sa, result: {}, endAt: 0, s: [] }; b.hand = { toAct: 0, s: [], pot: 0, result: null };   // у «b» раздача ещё идёт
  mtt.beforeHand(a); assert.equal(tr.out.length, 0, 'пока не закончили все столы, места не выдаём');
  b.hand = { start0: sb, result: {}, endAt: 0, s: [] }; mtt.beforeHand(b);
  assert.equal(tr.out.find((o) => o.uid === ua).place, 16); assert.equal(tr.out.find((o) => o.uid === ub).place, 15); drop(tr);
});

// ── 10. наблюдатель и экран ──
test('экран и наблюдатель: чужих карт нет', () => {
  clock = 18e9; const tr = newTour(17, { human: true }); const r = rooms(tr)[0];
  T.startHand(r); assert.ok(r.hand);
  const v = mtt.view(tr, 'u1'); assert.equal(v.tables.length, 3); assert.equal(v.players.length, 17); assert.ok(v.myTable || v.players.some((p) => p.me)); assert.equal(v.entries, 17);
  const w = mtt.watch(tr, r.tour.no); assert.ok(w.seats.some(Boolean));
  assert.ok(!JSON.stringify(w).includes('"cards":['), 'до вскрытия карт в состоянии наблюдателя нет');
  drop(tr);
});

// ── 11. симуляции ботами ──
function sim(n, o = {}) {
  clock += 1e6; seed = o.seed || 777;
  const tr = newTour(n, { cfg: { script: o.script || [], botNames: ['Бот'], botRebuyP: 0.5, botAddonP: 0.7, ...(o.cfg || {}) } });
  stat = { calls: 0, checked: 0, hist: {}, hist2: {}, bad: [] };
  const M = tr.mtt; let ticks = 0, maxTables = rooms(tr).length, finalSeen = false, breakSeen = false, h4hSeen = false, bad = null, handsMin = Infinity;
  const t0 = clock;
  while (tr.status === 'poker' && ticks < 200000) {
    clock += 50; ticks++; T.tick();
    if (ticks % 40 === 0 && tr.status === 'poker') {
      const rs = rooms(tr); maxTables = Math.max(maxTables, rs.length);
      if (rs.length === 1 && M.left <= M.cfg.seats && M.left >= 2) finalSeen = true;
      if (M.breakUntil) breakSeen = true; if (M.h4h) h4hSeen = true;
      const cin = chipsIn(tr); if (cin !== M.chips && !bad) bad = { ticks, cin, issued: M.chips };
    }
  }
  const st = stat; stat = null;
  return { n, ticks, virtualSec: Math.round((clock - t0) / 1000), tables0: maxTables, finalSeen, breakSeen, h4hSeen, bad, hist: st.hist, hist2: st.hist2, badDiff: st.bad, checked: st.checked, tr };
}
function checkSim(res) {
  const tr = res.tr, M = tr.mtt;
  assert.equal(tr.status, 'done', 'турнир дошёл до конца за ' + res.ticks + ' тиков');
  assert.equal(res.bad, null, 'фишки сохраняются: ' + JSON.stringify(res.bad));
  const entries = M.cnt.entries, places = tr.out.map((o) => o.place).sort((a, b) => a - b);
  assert.equal(places.length, entries, 'место у каждого участника'); assert.deepEqual(places, Array.from({ length: entries }, (_, i) => i + 1), 'места 1..N без дыр и повторов');
  const win = tr.out.find((o) => o.place === 1);
  assert.equal(tr.finalStacks[win.uid], M.chips, 'у победителя все фишки: ' + tr.finalStacks[win.uid] + ' из ' + M.chips);
  assert.equal(new Set(tr.out.map((o) => o.uid)).size, entries, 'никто не выбыл дважды');
  return true;
}
const SIMS = [[9, 1], [17, 2], [50, 3], [200, 4]];
for (const [n, sd] of SIMS) {
  test('симуляция ' + n + ' ботов до конца: фишки сохраняются, разница столов ≤ 1, финальный стол, места верные', { timeout: 280000 }, () => {
    const script = n >= 17 ? [{ at: 8000, op: 'lateBots', n: 1 }, { at: 20000, op: 'lateBots', n: 2 }] : [];
    const res = sim(n, { seed: sd * 1000 + 7, script });
    checkSim(res);
    const s = res.hist;
    console.log('  [sim ' + n + '] ' + 'вирт.' + res.virtualSec + 'с, тиков ' + res.ticks + ', столов макс ' + res.tables0 + ', финальный стол ' + res.finalSeen + ', перерыв ' + res.breakSeen + ', hand-for-hand ' + res.h4hSeen + ', участников ' + res.tr.mtt.cnt.entries + ' (ребаев ' + res.tr.mtt.cnt.rebuys + ', аддонов ' + res.tr.mtt.cnt.addons + '), maxDiff ' + res.tr.mtt.maxDiff + ', проверок баланса ' + res.checked + ', разница после раздачи: ' + JSON.stringify(s) + ', все моменты: ' + JSON.stringify(res.hist2));
    if (n >= 9) assert.equal(res.finalSeen, true, 'финальный стол собрался');
    if (n >= 17) assert.ok(res.tables0 >= Math.ceil(n / 8), 'столов не меньше ceil(n/8)');
    assert.equal(res.breakSeen, true, 'перерыв с аддоном был');
    assert.equal(res.badDiff.length, 0, 'после каждой раздачи разница по столам ≤ 1: ' + JSON.stringify(res.badDiff.slice(0, 5)));
  });
}
