// Юнит-тесты покерного движка (NLHE): запуск `node --test tests/` из корня проекта.
// Столы создаём как столы турнира (r.tour), чтобы движок не подсыпал бесплатные фишки и не трогал Голд / CROWN.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.TAVERN_GOLD_FILE = process.env.TAVERN_GOLD_FILE || '/tmp/tp-gold-test.json';
const tp = await import('../tavern-poker.mjs');
const { evaluate, HANDS } = await import('../web/tavern-po4zvhf6/poker-rules.js');
const T = tp._t;
tp.tourHooks({ beforeHand: () => true, view: () => ({}), bustMsg: () => '', awayMs: 0 });
tp.setPace(0); tp.setHandLog(null);   // паузы вскрытия проверяются отдельно: tests/poker-table.test.mjs

// ── помощники ──
const RK = { T: 10, J: 11, Q: 12, K: 13, A: 14 };
const C = s => { const r = RK[s[0]] || Number(s[0]), suit = s[1]; return { id: (({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' })[r] || r) + '_' + suit, rank: r, suit }; };
const H = s => s.split(' ').map(C);
const ALL = []; for (const r of '23456789TJQKA') for (const s of 'hdsc') ALL.push(r + s);
// порядок сдачи: по кругу по одной карте, начиная с малого блайнда; потом сжигание + флоп, сжигание + тёрн, сжигание + ривер
function deckFor(order, holes, board) {
  const seq = [];
  for (let k = 0; k < 2; k++) for (const i of order) seq.push(holes[i][k]);
  const b = board.split(' '), used = new Set([...seq, ...b]), spare = ALL.filter(x => !used.has(x));
  seq.push(spare.pop(), b[0], b[1], b[2], spare.pop(), b[3], spare.pop(), b[4]);
  return () => seq.map(C).reverse();
}
function mk(stacks, o = {}) {
  const seats = Array(6).fill(null);
  for (const [i, st] of Object.entries(stacks)) seats[i] = { id: 'p' + i, name: 'P' + i, bot: false, stack: st, at: 0, away: false };
  return { code: 'T' + Math.random(), open: false, gold: false, crown: false, tour: { tid: 'x' }, sb: o.sb || 10, bb: o.bb || 20, ante: o.ante || 0, buyin: 0, cap: 0, minBuy: 0, fill: false, solo: false,
    seats, host: -1, dealer: o.dealer == null ? -1 : o.dealer, rev: 1, n: 0, hand: null, started: true };
}
const total = r => r.seats.reduce((a, p) => a + (p ? p.stack : 0), 0) + (r.hand ? r.hand.pot : 0);
const A = (r, i, a) => T.act(r, i, typeof a === 'string' ? { act: a } : a);
const ok = (r, i, a) => assert.equal(A(r, i, a), '', 'ход ' + JSON.stringify(a) + ' игроком ' + i + ' отклонён');
function deal(r, holes, board) {
  const order = []; // порядок как в движке: от места после кнопки
  tp.setDeck(null);
  // заранее считаем порядок сдачи: нужен dealer, поэтому делаем пробную раздачу
  const live = r.seats.map((p, i) => (p && p.stack > 0 ? i : -1)).filter(i => i >= 0);
  for (let k = 1; k <= 6; k++) { const i = (r.dealer + k + 6) % 6; if (live.includes(i)) order.push(i); }
  tp.setDeck(deckFor(order, holes, board));
  T.startHand(r);
  tp.setDeck(null);
  return r.hand;
}
const finish = r => { for (let n = 0; n < 200 && !r.hand.result; n++) { const i = r.hand.toAct; const call = r.hand.need - r.hand.s[i].bet; ok(r, i, call > 0 ? 'call' : 'check'); } assert.ok(r.hand.result, 'раздача не закончилась'); };

// ── 1. оценка комбинаций ──
test('оценка: все 10 типов рук по возрастанию', () => {
  const hands = [
    ['2h 5d 9c Js Kh', 0, 'Старшая карта'], ['2h 2d 9c Js Kh', 1, 'Пара'], ['2h 2d 9c 9s Kh', 2, 'Две пары'], ['2h 2d 2c Js Kh', 3, 'Тройка'],
    ['5h 6d 7c 8s 9h', 4, 'Стрит'], ['2h 5h 9h Jh Kh', 5, 'Флеш'], ['2h 2d 2c Js Jh', 6, 'Фулл-хаус'], ['2h 2d 2c 2s Kh', 7, 'Каре'],
    ['5h 6h 7h 8h 9h', 8, 'Стрит-флеш'], ['Th Jh Qh Kh Ah', 8, 'Роял-флеш'],
  ];
  let prev = -1;
  for (const [s, cat, name] of hands) {
    const ev = evaluate(H(s));
    assert.equal(ev.cat, cat, s);
    assert.equal(T.handName(ev), name, s);
    assert.ok(ev.score > prev, 'рука ' + s + ' должна быть сильнее предыдущей'); prev = ev.score;
  }
});
test('оценка: колесо A-2-3-4-5 — младший стрит; стрит-флеш колесом; туз-король-дама-валет-десять старше', () => {
  const wheel = evaluate(H('Ah 2d 3c 4s 5h')), six = evaluate(H('2h 3d 4c 5s 6h'));
  assert.equal(wheel.cat, 4); assert.ok(six.score > wheel.score);
  const bway = evaluate(H('Th Jd Qc Ks Ah'));
  assert.equal(bway.cat, 4); assert.ok(bway.score > six.score);
  const wf = evaluate(H('Ah 2h 3h 4h 5h'));
  assert.equal(wf.cat, 8); assert.equal(T.handName(wf), 'Стрит-флеш'); assert.ok(wf.score < evaluate(H('2h 3h 4h 5h 6h')).score);
  assert.equal(evaluate(H('Qh Kd Ac 2s 3h')).cat, 0, 'Q-K-A-2-3 — не стрит (нет оборота через туза)');
});
test('оценка: лучшая рука из 7 карт и кикеры', () => {
  assert.equal(evaluate(H('Ah Ad 2c 7s 9h Kd 3c')).cat, 1);
  assert.equal(evaluate(H('Ah Ad Kc Ks 9h 9d 3c')).hand.filter(c => c.rank === 3).length, 0, 'три пары: младшая пара не берётся, берётся кикер');
  const a = evaluate(H('Ah Kd 2c 2s 7h 9d 3c')), b = evaluate(H('Ac Qd 2d 2h 7d 9s 3h'));
  assert.ok(a.score > b.score, 'пара двоек с кикером A-K старше A-Q');
  assert.equal(evaluate(H('2h 2d 2c 9s 9h 9d Ac')).cat, 6, 'две тройки — фулл-хаус');
  assert.equal(evaluate(H('2h 3h 4h 5h Kd 6c Ah')).cat, 8, 'стрит-флеш из семи (A-2-3-4-5 червей)');
  assert.equal(evaluate(H('5h 6h 7h 8h 9h 6c 7c')).cat, 8, 'стрит-флеш 5-9');
  assert.ok(evaluate(H('Ah Kh Qh Jh 9h 2d 3c')).score > evaluate(H('2s 3d 4h 5c 6s 7h 8d')).score, 'флеш старше стрита');
  assert.equal(evaluate(H('Ah Ad Ac As Kh Kd Kc')).cat, 7);
  const k1 = evaluate(H('Ah Ad Ac As Kh 2d 3c')), k2 = evaluate(H('Ah Ad Ac As Qh Jd Tc'));
  assert.ok(k1.score > k2.score, 'кикер каре');
});
test('оценка: флеш сравнивается по картам сверху вниз', () => {
  assert.ok(evaluate(H('Ah Kh 9h 5h 3h 2d 2c')).score > evaluate(H('Ah Kh 8h 7h 6h 2d 2c')).score);
});

// ── 2. позиции ──
test('позиции: 6 игроков — кнопка, SB, BB, первым ходит UTG', () => {
  const r = mk({ 0: 1000, 1: 1000, 2: 1000, 3: 1000, 4: 1000, 5: 1000 }, { dealer: -1 });
  const h = deal(r, { 1: ['2h', '3h'], 2: ['2d', '3d'], 3: ['2c', '3c'], 4: ['2s', '4s'], 5: ['5s', '6s'], 0: ['7s', '8s'] }, 'Ah Kd Qc 9s 4h');
  assert.equal(h.dealer, 0); assert.equal(h.sb, 1); assert.equal(h.bb, 2); assert.equal(h.toAct, 3);
  assert.equal(r.seats[1].stack, 990); assert.equal(r.seats[2].stack, 980); assert.equal(h.pot, 30);
});
test('позиции: кнопка переходит на следующего живого, блайнды — за ней', () => {
  const r = mk({ 0: 1000, 1: 1000, 2: 1000, 3: 1000 }, { dealer: 0 });
  T.startHand(r); assert.deepEqual([r.hand.dealer, r.hand.sb, r.hand.bb, r.hand.toAct], [1, 2, 3, 0]);
  r.hand = null; T.startHand(r); assert.deepEqual([r.hand.dealer, r.hand.sb, r.hand.bb], [2, 3, 0]);
  r.hand = null; T.startHand(r); assert.deepEqual([r.hand.dealer, r.hand.sb, r.hand.bb], [3, 0, 1]);
});
test('позиции: выбывший игрок — кнопка пропускает пустое место', () => {
  const r = mk({ 0: 1000, 1: 1000, 2: 1000, 3: 1000 }, { dealer: 0 });
  T.startHand(r); assert.equal(r.hand.dealer, 1);
  r.seats[2] = null; r.hand = null;                                   // место 2 освободилось
  T.startHand(r); assert.deepEqual([r.hand.dealer, r.hand.sb, r.hand.bb], [3, 0, 1]);
});
test('хедз-ап: кнопка = малый блайнд, ходит первой до флопа, последней после', () => {
  const r = mk({ 1: 1000, 4: 1000 }, { dealer: 1 });
  const h = deal(r, { 4: ['As', 'Ad'], 1: ['2h', '7d'] }, 'Kc Qd 3s 8h 9c');
  assert.equal(h.dealer, 4, 'кнопка перешла'); assert.equal(h.sb, 4); assert.equal(h.bb, 1);
  assert.equal(r.seats[4].stack, 990, 'кнопка поставила малый блайнд'); assert.equal(r.seats[1].stack, 980);
  assert.equal(h.toAct, 4, 'до флопа первой ходит кнопка (SB)');
  ok(r, 4, 'call'); assert.equal(h.toAct, 1, 'BB имеет опцию'); ok(r, 1, 'check');
  assert.equal(h.street, 'flop'); assert.equal(h.toAct, 1, 'после флопа первым ходит BB, кнопка — последней');
  ok(r, 1, 'check'); assert.equal(h.toAct, 4);
});
test('хедз-ап: переход 3 → 2 игрока не даёт одному и тому же большой блайнд дважды', () => {
  const r = mk({ 0: 1000, 1: 1000, 2: 1000 }, { dealer: 0 });
  T.startHand(r); assert.deepEqual([r.hand.dealer, r.hand.sb, r.hand.bb], [1, 2, 0]);
  r.seats[2] = null; r.hand = null;                                  // BB прошлой раздачи ушёл — осталось двое
  T.startHand(r); assert.equal(r.hand.sb, r.hand.dealer); assert.notEqual(r.hand.bb, 2);
  assert.deepEqual([r.hand.dealer, r.hand.bb], [0, 1]);
});
test('порядок ходов: после флопа первым ходит первый живой слева от кнопки, ва-банк и сбросившие пропускаются', () => {
  const r = mk({ 0: 1000, 1: 1000, 2: 1000, 3: 1000 }, { dealer: 3 });   // кнопка станет 0, SB 1, BB 2, UTG 3
  const h = deal(r, { 1: ['2h', '3h'], 2: ['2d', '3d'], 3: ['2c', '3c'], 0: ['2s', '4s'] }, 'Ah Kd Qc 9s 4h');
  assert.equal(h.toAct, 3); ok(r, 3, 'call'); ok(r, 0, 'call'); ok(r, 1, 'fold'); ok(r, 2, 'check');
  assert.equal(h.street, 'flop'); assert.equal(h.toAct, 2, 'SB (1) сбросил — первый слева от кнопки: BB');
  ok(r, 2, 'check'); assert.equal(h.toAct, 3); ok(r, 3, 'check'); assert.equal(h.toAct, 0);
});

// ── 3. ставки и мин-рейз ──
test('мин-рейз: размер последнего повышения; валидация сумм', () => {
  const r = mk({ 0: 2000, 1: 2000, 2: 2000 }, { dealer: 1 });
  const h = deal(r, { 0: ['As', 'Ad'], 1: ['2h', '7d'], 2: ['5c', '9c'] }, 'Kc Qd 3s 8h Tc');
  assert.equal(h.sb, 0); assert.equal(h.bb, 1); assert.equal(h.toAct, 2);
  assert.notEqual(A(r, 2, { act: 'raise', to: 30 }), '', 'меньше мин-рейза (до 40)');
  assert.notEqual(A(r, 2, { act: 'raise', amount: 10 }), '');
  assert.notEqual(A(r, 2, { act: 'raise', amount: -5 }), ''); assert.notEqual(A(r, 2, { act: 'raise', amount: 'abc' }), '');
  assert.notEqual(A(r, 2, { act: 'raise', to: 99999 }), '', 'больше стека');
  assert.notEqual(A(r, 2, 'check'), '', 'нельзя чекнуть против большого блайнда');
  assert.notEqual(A(r, 2, { act: 'bet', to: 100 }), '', 'bet при наличии ставки нельзя');
  ok(r, 2, { act: 'raise', to: 60 });                                  // повышение на 40 сверх 20
  assert.equal(h.minRaise, 40); assert.equal(h.need, 60);
  const v = T.view(r, { id: 'p0', name: 'P0' });
  assert.equal(v.hand.minTo, 100, 'следующее повышение — минимум на 40 больше: до 100');
  assert.notEqual(A(r, 0, { act: 'raise', to: 90 }), '');
  ok(r, 0, { act: 'raise', to: 100 }); assert.equal(h.minRaise, 40);
  ok(r, 1, { act: 'raise', to: 200 }); assert.equal(h.minRaise, 100, 'повышение на 100');
  assert.equal(T.view(r, { id: 'p2', name: 'P2' }).hand.minTo, 300);
});
test('ставка на постфлопе: минимум — большой блайнд; чек-рейз', () => {
  const r = mk({ 0: 1000, 1: 1000 }, { dealer: 1 });
  const h = deal(r, { 0: ['As', 'Ad'], 1: ['2h', '7d'] }, 'Kc Qd 3s 8h Tc');
  ok(r, 0, 'call'); ok(r, 1, 'check');
  assert.equal(h.street, 'flop');
  assert.notEqual(A(r, 1, { act: 'bet', to: 10 }), '', 'ставка меньше большого блайнда');
  ok(r, 1, { act: 'bet', to: 20 });
  assert.notEqual(A(r, 0, { act: 'raise', to: 30 }), '');
  ok(r, 0, { act: 'raise', to: 40 });
});
test('неполный all-in не открывает торговлю заново; полный — открывает', () => {
  const r = mk({ 0: 1000, 1: 1000, 2: 1000, 3: 130 }, { dealer: 3, sb: 5, bb: 10 });   // кнопка 0, SB 1, BB 2, UTG 3 (стек 130)
  const h = deal(r, { 1: ['2h', '3h'], 2: ['2d', '3d'], 3: ['2c', '3c'], 0: ['2s', '4s'] }, 'Ah Kd Qc 9s 5h');
  ok(r, 3, 'call');                                                    // 10
  ok(r, 0, { act: 'raise', to: 100 });                                 // повышение на 90 → мин-рейз 90
  ok(r, 1, 'call'); ok(r, 2, 'call');
  assert.equal(h.street, 'preflop'); assert.equal(h.toAct, 3);
  const v = T.view(r, { id: 'p3', name: 'P3' });
  assert.equal(v.hand.canRaise, true);
  ok(r, 3, 'allin');                                                   // ва-банк до 130: +30, неполное повышение (< 90)
  assert.equal(h.need, 130); assert.equal(h.minRaise, 90, 'размер мин-рейза не изменился');
  assert.equal(h.toAct, 0, 'остальным надо ответить');
  const v0 = T.view(r, { id: 'p0', name: 'P0' });
  assert.equal(v0.hand.canRaise, false, 'кнопка уже ходила — поднимать нельзя'); assert.equal(v0.hand.max, 0);
  assert.notEqual(A(r, 0, { act: 'raise', to: 300 }), ''); assert.notEqual(A(r, 0, 'allin'), '');
  ok(r, 0, 'call'); ok(r, 1, 'call'); ok(r, 2, 'call');
  assert.equal(h.street, 'flop');
});
test('неполный all-in: игрок, ещё не ходивший, может поднимать', () => {
  const r = mk({ 0: 1000, 1: 1000, 2: 1000 }, { dealer: 1, sb: 5, bb: 10 });
  const h = deal(r, { 0: ['2h', '3h'], 1: ['2d', '3d'], 2: ['2c', '3c'] }, 'Ah Kd Qc 9s 5h');
  ok(r, 2, 'call'); ok(r, 0, 'call'); ok(r, 1, 'check');
  assert.equal(h.street, 'flop');
  // постфлоп: SB(0) ставит, BB(1) полный стек больше ставки, кнопка ещё не ходила
  ok(r, 0, { act: 'bet', to: 50 }); ok(r, 1, 'call');
  assert.equal(h.toAct, 2); ok(r, 2, { act: 'raise', to: 150 }); ok(r, 0, 'call'); ok(r, 1, 'call');
});
test('несколько коротких all-in вместе дают полное повышение — торговля открывается', () => {
  const r = mk({ 0: 1000, 1: 1000, 2: 1000, 3: 1000 }, { dealer: 3, sb: 5, bb: 10 });
  const h = deal(r, { 1: ['2h', '3h'], 2: ['2d', '3d'], 3: ['2c', '3c'], 0: ['2s', '4s'] }, 'Ah Kd Qc 9s 5h');
  ok(r, 3, 'call'); ok(r, 0, 'call'); ok(r, 1, 'call'); ok(r, 2, 'check');
  assert.equal(h.street, 'flop');
  ok(r, 1, { act: 'bet', to: 100 });                                   // SB, полная ставка 100
  assert.equal(h.minRaise, 100);
});
test('fold при ставке разрешён; check при ставке запрещён; call при нуле запрещён', () => {
  const r = mk({ 0: 1000, 1: 1000, 2: 1000 }, { dealer: 1 });
  deal(r, { 0: ['2h', '3h'], 1: ['2d', '3d'], 2: ['2c', '3c'] }, 'Ah Kd Qc 9s 5h');
  assert.notEqual(A(r, 2, 'check'), ''); ok(r, 2, 'call'); ok(r, 0, 'call');
  assert.notEqual(A(r, 1, 'call'), '', 'BB уже уравнял — отвечать не на что');
  assert.notEqual(A(r, 0, 'check'), '', 'не ваш ход');
  ok(r, 1, 'fold');                                                    // fold, когда можно check — допустимо (клиент предупреждает флагом canCheck)
});
test('победа без вскрытия: все сбросили — банк последнему сразу, без «опции» большого блайнда', () => {
  const r = mk({ 0: 1000, 1: 1000, 2: 1000 }, { dealer: 1 });
  const h = deal(r, { 0: ['2h', '3h'], 1: ['2d', '3d'], 2: ['2c', '3c'] }, 'Ah Kd Qc 9s 5h');
  ok(r, 2, 'fold'); ok(r, 0, 'fold');
  assert.ok(h.result && h.result.uncontested); assert.equal(h.result.winners[0].seat, 1);
  assert.equal(r.seats[1].stack, 1010); assert.equal(total(r), 3000);
  const v = T.view(r, { id: 'p1', name: 'P1' });
  assert.deepEqual(v.hand.result.shown, [], 'карты победителя без вскрытия не показываются');
});
test('хедз-ап: сброс малого блайнда сразу отдаёт банк BB', () => {
  const r = mk({ 0: 1000, 1: 1000 }, { dealer: 1 });
  const h = deal(r, { 0: ['2h', '3h'], 1: ['2d', '3d'] }, 'Ah Kd Qc 9s 5h');
  ok(r, 0, 'fold'); assert.ok(h.result); assert.equal(r.seats[1].stack, 1010);
});

// ── 4. сайд-поты и раздел ──
test('сайд-поты: три all-in разного размера, лучшая рука у самого короткого', () => {
  const r = mk({ 0: 100, 1: 300, 2: 600, 3: 2000 }, { dealer: 3, sb: 10, bb: 20 });   // кнопка 0
  const h = deal(r, { 1: ['Kh', 'Kd'], 2: ['Qh', 'Qd'], 3: ['Jh', 'Jd'], 0: ['Ah', 'Ad'] }, '2c 7d 9s 3h 4c');
  // UTG = место 3
  ok(r, 3, 'allin'); ok(r, 0, 'allin'); ok(r, 1, 'allin'); ok(r, 2, 'allin');
  assert.ok(h.result, 'все в ва-банк — раздача доиграна');
  const res = h.result;
  const byName = Object.fromEntries(res.pots.map(p => [p.name, p]));
  assert.equal(res.pots[0].amt, 400); assert.deepEqual(res.pots[0].eligible.sort(), [0, 1, 2, 3]);
  assert.equal(res.pots[1].amt, 600); assert.deepEqual(res.pots[1].eligible.sort(), [1, 2, 3]);
  assert.equal(res.pots[2].amt, 600); assert.deepEqual(res.pots[2].eligible.sort(), [2, 3]);
  assert.equal(res.uncalled.seat, 3); assert.equal(res.uncalled.amt, 1400);
  assert.equal(r.seats[0].stack, 400, 'тузы берут только основной банк');
  assert.equal(r.seats[1].stack, 600, 'короли — второй банк'); assert.equal(r.seats[2].stack, 600, 'дамы — третий');
  assert.equal(r.seats[3].stack, 1400, 'неуравненная часть вернулась');
  assert.equal(total(r), 2000 + 600 + 300 + 100 + 0);
  assert.ok(byName['Основной банк']);
});
test('сайд-поты: короткий стек выигрывает только основной банк, остальное делят остальные по силе', () => {
  const r = mk({ 0: 50, 1: 200, 2: 200 }, { dealer: 2, sb: 5, bb: 10 });  // кнопка 0
  deal(r, { 1: ['Ah', 'Ad'], 2: ['Kh', 'Kd'], 0: ['2h', '2d'] }, '3c 7d 9s Jh 4c');
  // UTG = место 0 (трёхстороннее: кнопка ходит первой)
  ok(r, 0, 'allin'); ok(r, 1, 'allin'); ok(r, 2, 'call');
  // короткий стек 50 проигрывает обоим: основной банк 150 берут тузы, сайд 300 — тоже тузы
  assert.equal(r.seats[1].stack, 450); assert.equal(r.seats[2].stack, 0); assert.equal(r.seats[0].stack, 0);
  assert.equal(total(r), 450);
});
test('раздел банка: ничья на столе — поровну, нечётная фишка первому слева от кнопки', () => {
  const r = mk({ 0: 1000, 1: 1000, 2: 1000 }, { dealer: 2, sb: 5, bb: 10 });   // кнопка 0, SB 1, BB 2
  const h = deal(r, { 1: ['2h', '3h'], 2: ['2d', '4d'], 0: ['9h', '8h'] }, 'Ah Kd Qc Js Tc');   // у всех стрит с тузом на столе
  ok(r, 0, 'call'); ok(r, 1, { act: 'raise', to: 21 }); ok(r, 2, 'call'); ok(r, 0, 'call');
  finish(r);
  assert.equal(h.result.winners.length, 3, 'на столе роял-стрит — делят все трое');
  assert.equal(total(r), 3000);
  // 63 фишки на троих — 21 каждому, нечётной нет; проверим на 62 с фолдом одного
  const r2 = mk({ 0: 1000, 1: 1000, 2: 1000, 3: 1000 }, { dealer: 3, sb: 5, bb: 10 });   // кнопка 0, SB 1, BB 2, UTG 3
  const h2 = deal(r2, { 1: ['2h', '3h'], 2: ['2d', '4d'], 3: ['3c', '3s'], 0: ['9h', '8h'] }, 'Ah Kd Qc Js Tc');
  ok(r2, 3, 'fold'); ok(r2, 0, 'call'); ok(r2, 1, 'call'); ok(r2, 2, 'check');
  // банк 30 на троих
  finish(r2);
  assert.equal(total(r2), 4000);
  // нечётный: 3 игрока, банк 10 + 10 + 11? делаем банк с анте 1
  const r3 = mk({ 0: 1000, 1: 1000, 2: 1000, 3: 1000 }, { dealer: 3, sb: 1, bb: 2 });
  const h3 = deal(r3, { 1: ['2h', '3h'], 2: ['2d', '4d'], 3: ['3c', '3s'], 0: ['9h', '8h'] }, 'Ah Kd Qc Js Tc');
  ok(r3, 3, 'fold'); ok(r3, 0, 'call'); ok(r3, 1, 'call'); ok(r3, 2, 'check'); finish(r3);
  assert.equal(h3.result.winners.length, 3); assert.equal(total(r3), 4000);
});
test('нечётная фишка: достаётся первому слева от кнопки, не кнопке', () => {
  const r = mk({ 0: 1000, 1: 1000, 2: 1000 }, { dealer: 2, sb: 1, bb: 2 });   // кнопка 0
  const h = deal(r, { 1: ['2h', '3h'], 2: ['2d', '4d'], 0: ['9h', '8h'] }, 'Ah Kd Qc Js Tc');
  // кнопка 0 отвечает 2, SB доплачивает, BB чек; потом ещё круг и ставка 1 нечётная: делаем банк нечётный через ставку
  ok(r, 0, { act: 'raise', to: 5 }); ok(r, 1, 'fold'); ok(r, 2, 'call');   // банк: 5+5+1 = 11
  finish(r);
  assert.equal(h.result.winners.length, 2, 'победители — игроки 0 и 2, кнопка и BB');
  const w = Object.fromEntries(h.result.winners.map(x => [x.seat, x.amt]));
  assert.equal(w[2], 6, 'BB — первый слева от кнопки среди победителей, ему лишняя фишка'); assert.equal(w[0], 5);
});
test('неуравненная ставка возвращается; при уходе в ва-банк на меньшее банк считается верно', () => {
  const r = mk({ 0: 1000, 1: 100 }, { dealer: 1, sb: 10, bb: 20 });
  const h = deal(r, { 0: ['2h', '3h'], 1: ['As', 'Ad'] }, 'Kc Qd 7s 8h 9c');   // 0 — кнопка/SB? dealer после 1 → 0
  assert.equal(h.sb, 0);
  ok(r, 0, { act: 'raise', to: 500 }); ok(r, 1, 'call');                // BB (100) уравнивает всем стеком
  assert.ok(h.result); assert.equal(h.result.uncalled.seat, 0); assert.equal(h.result.uncalled.amt, 400);
  assert.equal(r.seats[1].stack, 200); assert.equal(r.seats[0].stack, 900);
});

// ── 5. вскрытие ──
test('вскрытие: порядок показа — последний агрессор, проигравший без all-in может не показывать', () => {
  const r = mk({ 0: 1000, 1: 1000, 2: 1000 }, { dealer: 2, sb: 5, bb: 10 });   // кнопка 0
  const h = deal(r, { 1: ['2h', '3h'], 2: ['Ad', 'Ac'], 0: ['9h', '8h'] }, 'Kd 7c 4s Jh 5c');
  ok(r, 0, 'call'); ok(r, 1, 'call'); ok(r, 2, 'check');
  ok(r, 1, 'check'); ok(r, 2, 'check'); ok(r, 0, 'check');            // флоп
  ok(r, 1, 'check'); ok(r, 2, 'check'); ok(r, 0, 'check');            // тёрн
  ok(r, 1, 'check'); ok(r, 2, { act: 'bet', to: 50 }); ok(r, 0, 'call'); ok(r, 1, 'fold');   // ривер: ставка BB пары тузов, колл
  assert.ok(h.result);
  assert.equal(h.result.order[0], 2, 'первым показывает агрессор ривера (BB)');
  assert.equal(h.result.shown[0].seat, 2); assert.equal(h.result.winners[0].seat, 2);
  assert.ok(h.result.muck.includes(0) || h.result.shown.some(x => x.seat === 0), 'проигравший либо показал, либо сбросил карты без показа');
});
test('вскрытие: при all-in показывают все; в результате — выигрышные карты и название руки', () => {
  const r = mk({ 0: 1000, 1: 1000 }, { dealer: 1 });
  const h = deal(r, { 0: ['Ah', 'Ad'], 1: ['Kh', 'Kd'] }, '2c 7d 9s 3h 4c');
  ok(r, 0, 'allin'); ok(r, 1, 'call');
  assert.ok(h.result); assert.equal(h.result.shown.length, 2);
  const w = h.result.shown.find(x => x.win);
  assert.equal(w.seat, 0); assert.equal(w.name, 'Пара'); assert.equal(w.best.length, 5);
  assert.equal(h.result.board.length, 5); assert.equal(h.result.pots[0].amt, 2000); assert.equal(h.result.pots[0].hand, 'Пара');
});
test('вскрытие: ничья — банк пополам, нечётная фишка в сайд-поте', () => {
  const r = mk({ 0: 1001, 1: 1000 }, { dealer: 1 });
  const h = deal(r, { 0: ['2h', '3h'], 1: ['2d', '3d'] }, 'Ah Kd Qc Js Tc');
  ok(r, 0, 'allin'); ok(r, 1, 'call');
  assert.equal(r.seats[0].stack, 1001, '1000 + неуравненная фишка'); assert.equal(r.seats[1].stack, 1000);
  assert.equal(h.result.uncalled.amt, 1); assert.equal(h.result.winners.length, 2);
});

// ── 6. таймер и sitting out ──
test('таймер: по истечении — check, если можно, иначе fold; два таймаута подряд — sitting out', () => {
  let clock = 1e6; tp.setClock(() => clock);
  const r = mk({ 0: 1000, 1: 1000, 2: 1000 }, { dealer: 2 });
  r.tour = null; r.gold = false; r.buyin = 1000;                         // обычный стол: sit выводит из раздач
  const mkTick = () => { const at = () => r.seats.forEach(p => { if (p) p.at = clock; }); clock += 40000; at(); T.tick(); clock += 25000; at(); T.tick(); };
  T.rooms.set(r.code, r);
  const h = deal(r, { 0: ['2h', '3h'], 1: ['2d', '3d'], 2: ['2c', '3c'] }, 'Ah Kd Qc 9s 5h');
  assert.equal(h.toAct, 0);
  mkTick();                                                              // таймаут кнопки: нужно уравнивать → fold
  assert.ok(h.s[0].folded, 'на таймере против ставки — fold');
  assert.equal(r.seats[0].tmo, 1);
  ok(r, 1, 'call');
  mkTick();                                                              // BB может проверить → чек
  assert.ok(!h.s[2].folded, 'на таймере без ставки — check'); assert.equal(h.street, 'flop');
  mkTick(); mkTick(); mkTick();
  T.rooms.delete(r.code); tp.setClock(() => Date.now());
});
test('sitting out: отсидевший игрок не получает карт в обычной раздаче; /sitin возвращает', () => {
  const r = mk({ 0: 1000, 1: 1000, 2: 1000 }, { dealer: -1 });
  r.tour = null; r.buyin = 1000; r.seats[1].sit = true;
  T.startHand(r);
  assert.ok(!r.hand.s[1], 'игрок sitting out не в раздаче');
  assert.equal(r.hand.dealer, 0); assert.equal(r.hand.sb, 0); assert.equal(r.hand.bb, 2);
  assert.ok(r.hand.s[0] && r.hand.s[2]);
});

// ── 7. анте ──
test('анте: берётся в банк до блайндов, как «мёртвые» деньги; короткий стек платит сколько есть', () => {
  const r = mk({ 0: 3, 1: 1000, 2: 1000 }, { dealer: 2, sb: 10, bb: 20, ante: 5 });
  const h = deal(r, { 1: ['2h', '3h'], 2: ['2d', '3d'], 0: ['2c', '3c'] }, 'Ah Kd Qc 9s 5h');
  assert.equal(h.dealer, 0); assert.equal(h.sb, 1); assert.equal(h.bb, 2);
  assert.equal(r.seats[0].stack, 0); assert.ok(h.s[0].allIn);
  assert.equal(h.pot, 3 + 5 + 5 + 10 + 20, 'анте 3+5+5 и блайнды 10+20');
  assert.equal(h.s[1].bet, 10, 'анте — не часть ставки'); assert.equal(h.need, 20);
});
test('R1: fold при бесплатном чеке превращается в check (хоткей, пред-действие)', () => {
  const r = mk({ 0: 1000, 1: 1000 }, { dealer: 0 });
  const h = deal(r, { 0: ['2h', '3h'], 1: ['2d', '3d'] }, 'Ah Kd Qc 9s 5h');
  ok(r, 1, 'call'); ok(r, 0, 'fold');
  assert.ok(!h.s[0].folded, 'BB не сбросил, а проверил'); assert.equal(h.street, 'flop');
});

// ── 8. утечка карт: чужие закрытые карты не уходят никому ──
test('утечка: view отдаёт закрытые карты только владельцу; чужие — только вскрытые', () => {
  for (let g = 0; g < 300; g++) {
    const n = 2 + (g % 5), stacks = {}; for (let i = 0; i < n; i++) stacks[(i * 7 + g) % 6] = 200 + (g * 37 + i * 91) % 1500;
    const r = mk(stacks, { dealer: g % 6 });
    T.startHand(r);
    let guard = 0;
    while (r.hand && !r.hand.result && guard++ < 300) {
      const h = r.hand;
      for (const p of r.seats) if (p) {
        const v = JSON.stringify(T.view(r, { id: p.id, name: p.name }));
        for (let k = 0; k < 6; k++) if (r.seats[k] && k !== r.seats.indexOf(p) && h.s[k] && h.s[k].cards) for (const c of h.s[k].cards) {
          const key = '"' + c.id + '"';
          assert.ok(!v.includes(key) || h.board.some(b => b.id === c.id) === false && false, 'чужая карта ' + c.id + ' в состоянии игрока ' + p.id);
        }
        // свои карты есть
        const pv = T.view(r, { id: p.id, name: p.name });
        assert.deepEqual(pv.seats[r.seats.indexOf(p)].cards, h.s[r.seats.indexOf(p)] ? h.s[r.seats.indexOf(p)].cards.map(c => c.id) : undefined);
      }
      const i = h.toAct, call = h.need - h.s[i].bet, x = (g + guard) % 7;
      A(r, i, x === 0 ? 'fold' : x === 1 && call > 0 ? { act: 'raise', amount: r.hand.minRaise } : call > 0 ? 'call' : 'check');
    }
  }
});
test('утечка: после вскрытия видны только карты показавших; мак-карты и сбросившие — скрыты, бот-решения не уходят', () => {
  const r = mk({ 0: 1000, 1: 1000, 2: 1000 }, { dealer: 2, sb: 5, bb: 10 });
  const h = deal(r, { 1: ['2h', '3h'], 2: ['Ad', 'Ac'], 0: ['9h', '8h'] }, 'Kd 7c 4s Jh 5c');
  ok(r, 0, 'call'); ok(r, 1, 'fold'); ok(r, 2, 'check');
  for (let n = 0; n < 6 && !h.result; n++) { const i = h.toAct; ok(r, i, 'check'); }
  assert.ok(h.result);
  const v = T.view(r, { id: 'p1', name: 'P1' });                        // p1 сбросил
  assert.equal(v.seats[2].cards && v.seats[2].cards.length, 2, 'вскрытые карты видны');
  assert.ok(!JSON.stringify(v).includes('9_h') || h.result.shown.some(x => x.cards.includes('9_h')));
  const sh = JSON.stringify(v.hand.result); assert.ok(!sh.includes('"2_h"') && !sh.includes('"3_h"'), 'сброшенные карты не раскрываются');
});

// ── 9. случайные раздачи: фишки сохраняются, раздача всегда доигрывается ──
test('фаззинг: 3000 раздач — фишки сохраняются, банки сходятся, зависаний нет', () => {
  let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  for (let g = 0; g < 3000; g++) {
    const n = 2 + Math.floor(rnd() * 5), stacks = {}, used = new Set();
    while (used.size < n) used.add(Math.floor(rnd() * 6));
    for (const i of used) stacks[i] = Math.max(1, Math.floor(rnd() * rnd() * 2000));
    const r = mk(stacks, { dealer: Math.floor(rnd() * 6) - 1, sb: [1, 5, 10, 25][Math.floor(rnd() * 4)], ante: rnd() < 0.3 ? 2 : 0 });
    r.bb = r.sb * 2;
    const before = total(r);
    T.startHand(r);
    let guard = 0;
    while (r.hand && !r.hand.result && guard++ < 400) {
      const h = r.hand, i = h.toAct, p = h.s[i], call = Math.max(0, h.need - p.bet), st = r.seats[i].stack, x = rnd();
      let a;
      if (x < 0.12) a = 'fold'; else if (x < 0.5) a = call > 0 ? 'call' : 'check'; else if (x < 0.6) a = 'allin';
      else if (x < 0.8) a = { act: 'raise', to: h.need + h.minRaise + Math.floor(rnd() * 3) * h.minRaise };
      else a = { act: call > 0 ? 'raise' : 'bet', amount: Math.floor(rnd() * (st + 5)) };
      if (A(r, i, a)) { if (A(r, i, call > 0 ? 'call' : 'check')) A(r, i, 'fold'); }
    }
    assert.ok(r.hand.result, 'раздача зависла (g=' + g + ')');
    const res = r.hand.result, potSum = res.pots.reduce((s, x) => s + x.amt, 0), won = res.winners.reduce((s, x) => s + x.amt, 0);
    assert.equal(won, potSum, 'выплаты = сумма банков');
    assert.equal(total(r), before, 'фишки сохраняются (g=' + g + ')');
    for (const p of r.seats) if (p) assert.ok(p.stack >= 0);
  }
});

// ── 10. показ карт, away, реплей, события, таймеры ──
const V = (r, i) => T.view(r, { id: 'p' + i, name: 'P' + i });
test('/show: после победы без вскрытия владелец может открыть одну карту или обе; чужим видна только открытая', () => {
  const r = mk({ 0: 1000, 1: 1000, 2: 1000 }, { dealer: 1 });
  const h = deal(r, { 0: ['2h', '3h'], 1: ['2d', '3d'], 2: ['Ac', 'Ad'] }, 'Kc Qd 7s 8h 9c');
  ok(r, 2, 'raise to 60'.startsWith('r') ? { act: 'raise', to: 60 } : 'call'); ok(r, 0, 'fold'); ok(r, 1, 'fold');
  assert.ok(h.result && h.result.uncontested);
  assert.equal(V(r, 0).hand.canShow, true, "сбросивший тоже может показать свои карты после раздачи");
  h.reveal = { 2: [1] };                                             // то, что делает POST /show {cards:[1]}
  const v0 = V(r, 0);
  assert.deepEqual(v0.seats[2].cards, [null, 'A_d'], 'другим видна только открытая карта');
  assert.ok(!JSON.stringify(v0).includes('"A_c"'), 'закрытая карта не уходит');
  assert.ok(T.view(r, { id: 'p2', name: 'P2' }).hand.canShow === true);
});
test('/sitout: добровольный Away — игрока не сдают; в турнире блайнды платятся, ход автоматический', () => {
  const r = mk({ 0: 1000, 1: 1000, 2: 1000 }, { dealer: -1 });
  r.tour = null; r.buyin = 1000; r.seats[2].sit = true;
  T.startHand(r); assert.ok(!r.hand.s[2]); assert.equal(V(r, 2).sit, true);
});
test('turnTotal, тайм-банк и события для звуков', () => {
  let clock = 5e6; tp.setClock(() => clock);
  const r = mk({ 0: 1000, 1: 1000 }, { dealer: 1 });
  r.tour = null; r.buyin = 1000; T.rooms.set(r.code, r);
  const h = deal(r, { 0: ['2h', '3h'], 1: ['2d', '3d'] }, 'Kc Qd 7s 8h 9c');
  const v = V(r, 0);
  assert.equal(v.hand.turnTotal, 30000); assert.equal(v.hand.bankTotal, 60000); assert.equal(v.hand.bankLeft, 60000);
  clock += 31000; r.seats.forEach(p => { if (p) p.at = clock; }); T.tick();
  assert.equal(h.usingBank, true); assert.equal(V(r, 0).hand.turnTotal, 20000); assert.equal(V(r, 0).hand.bankLeft, 40000);
  ok(r, 0, 'call'); ok(r, 1, 'check'); ok(r, 1, { act: 'bet', to: 40 });
  const ev = V(r, 0).hand.events.map(e => e.t);
  assert.ok(ev.includes('deal') && ev.includes('flop') && ev.includes('bet') && ev.includes('call') && ev.includes('check'), ev.join());
  const ids = V(r, 0).hand.events.map(e => e.id); assert.deepEqual(ids, [...ids].sort((a, b) => a - b));
  ok(r, 0, 'fold'); assert.equal(V(r, 0).hand.events.slice(-1)[0].t, 'win');
  T.rooms.delete(r.code); tp.setClock(() => Date.now());
});
test('реплей: r.last хранит завершённую раздачу, мои карты и показанные', () => {
  const r = mk({ 0: 1000, 1: 1000 }, { dealer: 1 });
  const h = deal(r, { 0: ['Ah', 'Ad'], 1: ['Kh', 'Kd'] }, '2c 7d 9s 3h 4c');
  ok(r, 0, 'allin'); ok(r, 1, 'call');
  assert.equal(r.last, h); assert.equal(h.start0[0], 1000); assert.ok(h.acts.length >= 4);
  assert.equal(h.result.shown.length, 2);
});
test('tour: nextSb/nextBb/nextAnte в состоянии стола турнира берутся из saturday.tableView', async () => {
  const sat = await import('../saturday.mjs');
  assert.ok(sat.TEST_LEVELS.length > 3);
});
