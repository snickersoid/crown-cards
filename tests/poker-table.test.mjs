// Правки стола 23.12: неполный олл-ин (TDA 2026 №49, Robert's Rules NL №3), вскрытие по шагам, утечки карт, «что было бы дальше», расформированный стол.
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
process.env.TAVERN_GOLD_FILE = process.env.TAVERN_GOLD_FILE || '/tmp/tp-gold-table-test.json';
const tp = await import('../tavern-poker.mjs');
const T = tp._t;
let clock = 1_000_000;
tp.setClock(() => clock);
let movedTo = null;
tp.tourHooks({ beforeHand: () => true, view: () => ({}), bustMsg: () => '', awayMs: 0, moved: () => movedTo, after: (uid, meta) => ({ key: meta.tid, place: 3, prize: 100 }) });

const RK = { T: 10, J: 11, Q: 12, K: 13, A: 14 };
const C = s => { const r = RK[s[0]] || Number(s[0]), suit = s[1]; return { id: (({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' })[r] || r) + '_' + suit, rank: r, suit }; };
const id = s => C(s).id;
const ALL = []; for (const r of '23456789TJQKA') for (const s of 'hdsc') ALL.push(r + s);
function mk(stacks, o = {}) {
  const seats = Array(8).fill(null);
  for (const [i, st] of Object.entries(stacks)) seats[i] = { id: 'p' + i, name: 'P' + i, bot: false, stack: st, at: clock, away: false };
  return { code: o.code || 'T' + Math.random(), open: false, gold: false, crown: false, tour: { tid: 'x', no: 1 }, sb: o.sb || 10, bb: o.bb || 20, ante: 0, buyin: 0, cap: 0, minBuy: 0, fill: false, solo: false,
    seats, host: -1, dealer: o.dealer == null ? -1 : o.dealer, rev: 1, n: 0, hand: null, started: true };
}
// holes: {место: ['As','Ad']}, board 'Kc Qd 3s 8h Tc'
function deal(r, holes = {}, board = 'Kc Qd 3s 8h Tc') {
  const live = r.seats.map((p, i) => (p && p.stack > 0 ? i : -1)).filter(i => i >= 0), order = [];
  for (let k = 1; k <= r.seats.length; k++) { const i = (r.dealer + k + r.seats.length) % r.seats.length; if (live.includes(i)) order.push(i); }
  const b = board.split(' '), used = new Set([...Object.values(holes).flat(), ...b]), spare = ALL.filter(x => !used.has(x));
  const h = {}; for (const i of order) h[i] = holes[i] || [spare.shift(), spare.shift()];
  const seq = []; for (let k = 0; k < 2; k++) for (const i of order) seq.push(h[i][k]);
  seq.push(spare.pop(), b[0], b[1], b[2], spare.pop(), b[3], spare.pop(), b[4]);
  tp.setDeck(() => seq.map(C).reverse());
  T.startHand(r);
  tp.setDeck(null);
  r.holes = h;
  return r.hand;
}
const A = (r, i, a) => T.act(r, i, typeof a === 'string' ? { act: a } : a);
const ok = (r, i, a) => assert.equal(A(r, i, a), '', 'ход ' + JSON.stringify(a) + ' игроком ' + i);
const no = (r, i, a) => assert.notEqual(A(r, i, a), '', 'должен быть отклонён: ' + JSON.stringify(a) + ' игроком ' + i);
const V = (r, i) => T.view(r, { id: 'p' + i, name: 'P' + i });
const cannot = (r, i, why) => {
  const v = V(r, i).hand;
  assert.equal(r.hand.toAct, i, 'ход должен быть у ' + i); assert.equal(v.canRaise, false); assert.equal(v.why, why); assert.equal(v.max, 0); assert.equal(v.minTo, undefined); assert.equal(v.presets, undefined);
  no(r, i, { act: 'raise', to: r.hand.need * 3 }); no(r, i, 'allin');
};
const can = (r, i, minTo) => { const v = V(r, i).hand; assert.equal(r.hand.toAct, i); assert.equal(v.canRaise, true); assert.equal(v.why, undefined); if (minTo != null) assert.equal(v.minTo, minTo); };
// стол на флопе: все уравняли большой блайнд. Порядок на флопе при dealer=N: 1, 2, 3, 0
function flop(stacks, o = {}) {
  const r = mk(stacks, { dealer: Math.max(...Object.keys(stacks).map(Number)), sb: 10, bb: 20, ...o });
  deal(r);
  while (r.hand.street === 'preflop') { const i = r.hand.toAct; ok(r, i, r.hand.need > r.hand.s[i].bet ? 'call' : 'check'); }
  return r;
}

tp.setPace(0); tp.setHandLog(null);
test('49-1: игрок поставил, соперник — неполный олл-ин: только колл или фолд (случай владельца)', () => {
  const r = flop({ 0: 1000, 1: 1000, 2: 150 });          // p1 первым, затем p2 (после блайнда 130)
  ok(r, 1, { act: 'bet', to: 100 }); ok(r, 2, 'allin');  // олл-ин 130: +30 при полном 100
  assert.equal(r.hand.need, 130); assert.equal(r.hand.minRaise, 100);
  ok(r, 0, 'fold');
  cannot(r, 1, 'short');
  ok(r, 1, 'call');
});
test('49-2: уже уравнявший тоже не может повысить после неполного олл-ина', () => {
  const r = flop({ 0: 1000, 1: 1000, 2: 1000, 3: 180 });  // порядок: 1,2,3,0; у p3 160
  ok(r, 1, { act: 'bet', to: 100 }); ok(r, 2, 'call'); ok(r, 3, 'allin'); ok(r, 0, 'fold');
  cannot(r, 1, 'short'); ok(r, 1, 'call');
  cannot(r, 2, 'short'); ok(r, 2, 'call');
});
test('49-3: ещё не ходивший после неполного олл-ина может повысить; минимум = ставка + последняя полная', () => {
  const r = flop({ 0: 1000, 1: 1000, 2: 150 });
  ok(r, 1, { act: 'bet', to: 100 }); ok(r, 2, 'allin');
  can(r, 0, 230); no(r, 0, { act: 'raise', to: 229 }); ok(r, 0, { act: 'raise', to: 230 });
});
test('49-4: полный рейз после неполного открывает торговлю первому снова', () => {
  const r = flop({ 0: 1000, 1: 1000, 2: 150 });
  ok(r, 1, { act: 'bet', to: 100 }); ok(r, 2, 'allin'); ok(r, 0, { act: 'raise', to: 300 });   // +170 ≥ 100
  assert.equal(r.hand.minRaise, 170);
  can(r, 1, 470); ok(r, 1, { act: 'raise', to: 470 });
});
test('49-5: два коротких олл-ина в сумме = полный рейз: поставившему открыто, минимум — последняя полная ставка', () => {
  const r = flop({ 0: 1000, 1: 1000, 2: 180, 3: 230 });   // p2: 160, p3: 210; порядок 1,2,3,0
  ok(r, 1, { act: 'bet', to: 100 }); ok(r, 2, 'allin'); ok(r, 3, 'allin'); ok(r, 0, 'fold');
  assert.equal(r.hand.need, 210); assert.equal(r.hand.minRaise, 100);
  // соперники в ва-банке — отвечать некому, но торговля по правилу 49 открыта
  cannot(r, 1, 'nobody');
  const s = flop({ 0: 1000, 1: 1000, 2: 180, 3: 230 });
  ok(s, 1, { act: 'bet', to: 100 }); ok(s, 2, 'allin'); ok(s, 3, 'allin'); ok(s, 0, 'call');   // p0 ещё с фишками
  can(s, 1, 310); no(s, 1, { act: 'raise', to: 309 }); ok(s, 1, { act: 'raise', to: 310 });
});
test('49-6: кумулятивно — по каждому игроку: уравнявший первый короткий олл-ин видит меньше полного и закрыт', () => {
  const r = flop({ 0: 230, 1: 1000, 2: 1000, 3: 180, 4: 1000 }, { dealer: 4 });   // порядок 1,2,3,4,0; у p3 160, у p0 210
  assert.equal(r.hand.toAct, 1);
  ok(r, 1, { act: 'bet', to: 100 }); ok(r, 2, 'call'); ok(r, 3, 'allin');         // 160: +60
  ok(r, 4, 'call');                                                               // уравнял 160
  ok(r, 0, 'allin');                                                              // 210: ещё +50, вместе +110 ≥ 100
  can(r, 1, 310); ok(r, 1, 'call');                                               // перед ним +110
  can(r, 2, 310); ok(r, 2, 'call');                                               // +110
  cannot(r, 4, 'short'); ok(r, 4, 'call');                                        // +50 < 100
});
test('49-7: два коротких олл-ина вместе меньше полного — закрыто', () => {
  const r = flop({ 0: 1000, 1: 1000, 2: 150, 3: 190 });   // 130 и 170
  ok(r, 1, { act: 'bet', to: 100 }); ok(r, 2, 'allin'); ok(r, 3, 'allin'); ok(r, 0, 'call');
  cannot(r, 1, 'short');
});
test('49-8: чекнувший и получивший олл-ин меньше минимальной ставки — только колл или фолд', () => {
  const r = flop({ 0: 1000, 1: 1000, 2: 32 });            // у p2 на флопе 12 фишек, минимальная ставка 20
  ok(r, 1, 'check'); ok(r, 2, 'allin');
  assert.equal(r.hand.need, 12);
  can(r, 0, 32);                                           // ещё не ходил: может повысить минимум на большой блайнд
  ok(r, 0, 'call');
  cannot(r, 1, 'short'); ok(r, 1, 'call');
});
test('49-9: префлоп — большой блайнд ещё не ходил и может повысить, лимпер не может', () => {
  const r = mk({ 0: 1000, 1: 1000, 2: 1000, 3: 30 }, { dealer: 3 });   // кнопка 0, SB 1, BB 2, UTG 3 (30)
  deal(r);
  assert.equal(r.hand.toAct, 3); ok(r, 3, 'call');                     // 20
  const r2 = mk({ 0: 1000, 1: 1000, 2: 1000, 3: 1000, 4: 30 }, { dealer: 4 });   // кнопка 0, SB 1, BB 2, UTG 3, p4 = 30
  deal(r2);
  ok(r2, 3, 'call'); ok(r2, 4, 'allin'); ok(r2, 0, 'fold'); ok(r2, 1, 'fold');
  can(r2, 2, 50);                                                       // BB: 30 + 20
  ok(r2, 2, 'call');
  cannot(r2, 3, 'short'); ok(r2, 3, 'call');
  assert.equal(r2.hand.street, 'flop');
});
test('49-10: хедз-ап — кнопка ставит малый блайнд и ходит первой до флопа, последней после', () => {
  const r = mk({ 0: 1000, 1: 1000 }, { dealer: 1 });
  const h = deal(r);
  assert.equal(h.dealer, 0); assert.equal(h.sb, 0); assert.equal(h.bb, 1); assert.equal(h.toAct, 0);
  assert.equal(V(r, 0).hand.minTo, 40);                  // минимальный рейз префлоп
  ok(r, 0, 'call'); assert.equal(h.toAct, 1); ok(r, 1, 'check');
  assert.equal(h.street, 'flop'); assert.equal(h.toAct, 1);
  assert.equal(V(r, 1).hand.minTo, 20);                  // ставок нет — минимум один большой блайнд
});
test('49-11: хедз-ап — неполный олл-ин поверх рейза: только колл или фолд', () => {
  const r = mk({ 0: 1000, 1: 90 }, { dealer: 1 });
  deal(r);
  ok(r, 0, { act: 'raise', to: 60 }); ok(r, 1, 'allin');  // 90: +30 при полном 40
  cannot(r, 0, 'short'); ok(r, 0, 'call');
});
test('49-12: соперник в олл-ине полным рейзом и больше отвечать некому — рейза нет; есть третий с фишками — есть', () => {
  const r = flop({ 0: 1000, 1: 1000, 2: 520 });
  ok(r, 1, { act: 'bet', to: 100 }); ok(r, 2, 'allin'); ok(r, 0, 'fold');
  cannot(r, 1, 'nobody'); ok(r, 1, 'call');
  const s = flop({ 0: 1000, 1: 1000, 2: 520 });
  ok(s, 1, { act: 'bet', to: 100 }); ok(s, 2, 'allin'); ok(s, 0, 'call');
  can(s, 1, 900);
});
test('49-13: соперник с фишками меньше текущей ставки не считается тем, кто ответит', () => {
  const r = flop({ 0: 60, 1: 1000, 2: 520 });             // у p0 на флопе 40
  ok(r, 1, { act: 'bet', to: 100 }); ok(r, 2, 'allin');
  assert.equal(r.hand.toAct, 0); ok(r, 0, 'fold');
  cannot(r, 1, 'nobody');
});
test('49-14: на новой улице запрет снимается', () => {
  const r = flop({ 0: 1000, 1: 1000, 2: 150 });
  ok(r, 1, { act: 'bet', to: 100 }); ok(r, 2, 'allin'); ok(r, 0, 'call'); cannot(r, 1, 'short'); ok(r, 1, 'call');
  assert.equal(r.hand.street, 'turn'); can(r, 1, 20); assert.ok(r.hand.s.every(p => !p || !p.noRaise));
});
test('49-15: минимальный рейз после полного повышения считается от последнего полного', () => {
  const r = flop({ 0: 1000, 1: 1000, 2: 1000 });
  ok(r, 1, { act: 'bet', to: 50 }); ok(r, 2, { act: 'raise', to: 200 });
  assert.equal(V(r, 0).hand.minTo, 350); no(r, 0, { act: 'raise', to: 349 }); ok(r, 0, { act: 'raise', to: 350 });
});

// ── вскрытие по шагам ──
const step = (r, ms) => { clock += ms; T.tick(); };
function live(r) { T.rooms.set(r.code, r); }
const drop = r => T.rooms.delete(r.code);
test('олл-ин: карты → флоп → тёрн → ривер → победитель, паузы считает сервер, раздача не начинается раньше', () => {
  tp.setPace();
  const r = mk({ 0: 1000, 1: 1000 }, { dealer: 1 });
  const h = deal(r, { 0: ['As', 'Ad'], 1: ['2h', '7d'] }); live(r);
  const n = h.n;
  ok(r, 0, 'allin'); ok(r, 1, 'call');
  assert.equal(h.runout, true); assert.deepEqual(h.board, []); assert.equal(h.result, null); assert.equal(h.toAct, -1);
  let v = V(r, 0).hand; assert.equal(v.runout, true);
  assert.deepEqual(V(r, 0).seats[1].cards, [id('2h'), id('7d')], 'карты соперника открыты в олл-ине');
  assert.equal(r.seats[0].stack + r.seats[1].stack, 0, 'до победителя банк не раздан');
  step(r, 1700); assert.equal(h.board.length, 0, 'раньше паузы флопа нет');
  step(r, 200); assert.equal(h.board.length, 3); assert.equal(h.result, null);
  step(r, 1200); assert.equal(h.board.length, 3); step(r, 150); assert.equal(h.board.length, 4);
  step(r, 1800); assert.equal(h.board.length, 4, 'перед ривером пауза длиннее'); step(r, 150); assert.equal(h.board.length, 5); assert.equal(h.result, null);
  step(r, 1300); assert.equal(h.result, null); step(r, 150);
  assert.ok(h.result); assert.equal(h.runout, false); assert.equal(r.seats[0].stack, 2000);
  step(r, 7900); assert.equal(r.hand.n, n, 'следующая раздача не раньше, чем прочитали итог');
  drop(r);
});
test('обычное вскрытие тоже с паузой; мак-карты не открываются ни в паузе, ни после', () => {
  tp.setPace();
  const r = flop({ 0: 1000, 1: 1000, 2: 1000 }, { sb: 10 });
  r.hand.s[1].cards = [C('Kh'), C('Kd')]; r.hand.s[2].cards = [C('2h'), C('7d')]; r.hand.s[0].cards = [C('4h'), C('5d')];
  while (!r.hand.runout) { const i = r.hand.toAct; ok(r, i, 'check'); }
  const h = r.hand; live(r);
  assert.equal(h.result, null); assert.deepEqual(h.open, [1], 'первым показывает сильнейший, слабые могут не показывать');
  assert.equal(V(r, 0).seats[2].cards, undefined);
  assert.deepEqual(V(r, 0).seats[1].cards.length, 2);
  step(r, 1900); assert.ok(h.result); assert.equal(V(r, 0).seats[2].cards, undefined);
  drop(r);
});
test('выход из-за стола во время вскрытия не сжигает банк: сначала доигрываем', () => {
  tp.setPace();
  const r = mk({ 0: 1000, 1: 1000, 2: 1000 }, { dealer: 2 });
  r.tour = null; r.host = 0;
  deal(r, { 0: ['As', 'Ad'], 1: ['2h', '7d'], 2: ['3h', '8d'] });
  ok(r, r.hand.toAct, 'allin'); ok(r, r.hand.toAct, 'call'); ok(r, r.hand.toAct, 'fold');
  assert.equal(r.hand.runout, true);
  T.leave(r, 0);
  assert.ok(r.hand.result); assert.ok(r.hand.log.some(l => l.includes('P0 забирает 2020')), 'победитель получил банк до выхода');
});

// ── утечки: настоящие HTTP-ответы ──
test('журнал раздач: строка только после конца раздачи, стеки и карты на месте; ошибка записи игру не ломает', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path'), { pathToFileURL } = await import('node:url');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hl-')) + '/';
  const fold = () => { const r = { code: 'LOG' + Math.random(), sb: 25, bb: 50, seats: [0, 1].map(i => ({ id: 'p' + i, name: 'P' + i, bot: false, stack: 1000, at: clock, away: false })).concat(Array(6).fill(null)), dealer: -1, rev: 1, n: 0, hand: null, started: true, solo: false };
    T.newRoomRaw(r); T.startHand(r); return r; };
  tp.setHandLog(pathToFileURL(d));
  let r = fold();
  await tp.handLogDone(); assert.deepEqual(fs.readdirSync(d), []);                 // раздача идёт — ничего не пишется
  ok(r, r.hand.toAct, 'fold'); await tp.handLogDone();
  const rec = JSON.parse(fs.readFileSync(d + fs.readdirSync(d)[0], 'utf8').trim());
  assert.equal(rec.hand, 1); assert.equal(rec.seats.length, 2); assert.equal(rec.seats[0].cards.length, 2);
  assert.equal(rec.seats.reduce((a, x) => a + x.before, 0), 2000); assert.equal(rec.seats.reduce((a, x) => a + x.after, 0), 2000);
  assert.deepEqual(rec.actions.map(a => a.act), ['sb', 'bb', 'fold']); assert.ok(rec.winners.length);
  T.rooms.delete(r.code);
  fs.writeFileSync(d + 'file', ''); tp.setHandLog(pathToFileURL(d + 'file/x/'));    // писать некуда
  r = fold(); ok(r, r.hand.toAct, 'fold'); await tp.handLogDone(); assert.ok(r.hand.result);
  T.rooms.delete(r.code); tp.setHandLog(null); fs.rmSync(d, { recursive: true, force: true });
});

const app = express(); app.use(express.json());
app.use('/api/tavern', tp.pokerApi({ who: req => ({ id: String(req.get('X-U')), name: String(req.get('X-U')), tg: true }), taken: () => false }));
const srv = app.listen(0); const base = 'http://127.0.0.1:' + srv.address().port + '/api/tavern/';
test.after(() => srv.close());
const call = async (u, path, body) => { const res = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-U': u }, body: body ? JSON.stringify(body) : undefined }); const text = await res.text(); return { status: res.status, text, j: JSON.parse(text) }; };
const has = (text, card) => text.includes('"' + id(card) + '"') || text.includes(({ h: '♥', d: '♦', s: '♠', c: '♣' })[card[1]] && (card[0] === 'T' ? '10' : card[0]) + ({ h: '♥', d: '♦', s: '♠', c: '♣' })[card[1]]);
const HOLES = { 0: ['As', 'Ad'], 1: ['2h', '7d'], 2: ['9c', '4c'] }, BOARD = 'Kc Qd 3s 8h Tc';
const bd = BOARD.split(' ');
async function all(code, i) { const a = await call('p' + i, 'room/' + code), b = await call('p' + i, 'room/' + code + '/lasthand'); return a.text + b.text; }

test('утечки: в раздаче и после фолда чужие карты и недоставленный борд не уходят; свои после фолда видны только себе', async () => {
  tp.setPace(); clock = 2_000_000;
  const r = mk({ 0: 1000, 1: 1000, 2: 1000 }, { dealer: 2, code: 'LEAK1' }); deal(r, HOLES, BOARD); live(r);
  for (let i = 0; i < 3; i++) { const t = await all('LEAK1', i); for (const [k, cs] of Object.entries(HOLES)) assert.equal(cs.some(c => has(t, c)), Number(k) === i, 'игрок ' + i + ' / карты ' + k); for (const c of bd) assert.equal(has(t, c), false, 'борд ' + c); assert.equal(t.includes('"deck"'), false); }
  assert.equal((await call('p0', 'room/LEAK1/rabbit', {})).status, 400, 'до конца раздачи «что дальше» закрыто');
  assert.equal(r.hand.toAct, 0); ok(r, 0, 'fold');
  let t = await all('LEAK1', 0); assert.ok(HOLES[0].every(c => has(t, c)), 'свои сброшенные видны себе');
  t = await all('LEAK1', 1); assert.equal(HOLES[0].some(c => has(t, c)), false, 'чужие сброшенные не уходят');
  assert.equal((await call('p0', 'room/LEAK1/rabbit', {})).status, 400);
  assert.equal((await call('zz', 'room/LEAK1')).status, 403);
  drop(r);
});
test('утечки: при олл-ине борд уходит по одной улице, карты сбросившего скрыты', async () => {
  tp.setPace(); clock = 3_000_000;
  const r = mk({ 0: 1000, 1: 1000, 2: 1000 }, { dealer: 2, code: 'LEAK2' }); deal(r, HOLES, BOARD); live(r);
  ok(r, 0, 'allin'); ok(r, 1, 'call'); ok(r, 2, 'fold');
  for (const [wait, open] of [[0, 0], [1900, 3], [1400, 4], [2000, 5]]) {
    if (wait) step(r, wait);
    for (const u of [0, 1, 2]) { const t = await all('LEAK2', u); bd.forEach((c, k) => assert.equal(has(t, c), k < open, 'улица ' + open + ': ' + c)); assert.equal(HOLES[2].some(c => has(t, c)), u === 2); assert.ok(HOLES[0].every(c => has(t, c)) && HOLES[1].every(c => has(t, c))); assert.equal((await call('p' + u, 'room/LEAK2')).j.hand.result, null); }
    assert.equal((await call('p2', 'room/LEAK2/rabbit', {})).status, 400);
  }
  drop(r);
});
test('«что было бы дальше» и «показать карты» — только после раздачи; та же колода, деньги не меняются', async () => {
  tp.setPace(); clock = 4_000_000;
  const r = mk({ 0: 1000, 1: 1000, 2: 1000 }, { dealer: 2, code: 'RAB01' }); deal(r, HOLES, BOARD); live(r);
  const n = r.hand.n;
  ok(r, 0, 'fold'); ok(r, 1, 'fold');                              // p2 (BB) забирает без вскрытия
  const before = r.seats.map(s => s && s.stack), end0 = r.hand.endAt;
  for (const u of [0, 1, 2]) { const t = await all('RAB01', u); for (const c of bd) assert.equal(has(t, c), false, 'до запроса борда нет'); }
  let t = await all('RAB01', 0); assert.equal(HOLES[2].some(c => has(t, c)), false, 'победитель без вскрытия не обязан показывать');
  const sh = await call('p0', 'room/RAB01/show', { cards: 'all' }); assert.equal(sh.status, 200); assert.equal(sh.j.seats[0].shows, true);
  t = await all('RAB01', 1); assert.ok(HOLES[0].every(c => has(t, c)), 'показанные сброшенные видят все'); assert.equal(HOLES[2].some(c => has(t, c)), false);
  const a = await call('p0', 'room/RAB01/rabbit', {}); assert.equal(a.status, 200); assert.deepEqual(a.j.hand.rabbit, bd.map(id)); assert.deepEqual(a.j.hand.board, []);
  assert.deepEqual(r.seats.map(s => s && s.stack), before);
  assert.ok(r.hand.endAt >= end0 && r.hand.endAt <= r.hand.resAt + 14000);
  assert.deepEqual((await call('p1', 'room/RAB01')).j.hand.rabbit, bd.map(id));
  step(r, 20000); assert.equal(r.hand.n, n + 1); assert.equal((await call('p1', 'room/RAB01')).j.hand.rabbit, undefined);
  drop(r);
});
test('что было бы дальше после флопа — тёрн и ривер из той же колоды', () => {
  tp.setPace(0);
  const r = flop({ 0: 1000, 1: 1000 });
  ok(r, 1, { act: 'bet', to: 20 }); ok(r, 0, 'fold');
  assert.deepEqual(T.restOfBoard(r.hand), [id('8h'), id('Tc')]); assert.equal(r.hand.board.length, 3);
});
test('расформированный стол: moved (403) вместо «стол закрылся», без moved — 404 с итогом турнира', async () => {
  clock = 5_000_000;
  const r = mk({ 0: 1000, 1: 1000 }, { code: 'GONE1' }); live(r); tp.tourClose(r);
  movedTo = { code: 'NEW22', no: 2 };
  for (const [path, body] of [['room/GONE1'], ['room/GONE1/move', { act: 'fold' }], ['join', { code: 'GONE1' }]]) {
    const a = await call('p0', path, body); assert.equal(a.status, 403, path); assert.deepEqual(a.j.moved, movedTo);
  }
  movedTo = null;
  const b = await call('p0', 'room/GONE1'); assert.equal(b.status, 404); assert.equal(b.j.moved, undefined); assert.equal(b.j.tour.place, 3);
  assert.equal((await fetch(base + 'room/NOPE1', { headers: { 'X-U': 'p0' } })).status, 404);
});
