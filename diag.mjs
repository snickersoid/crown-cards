// Диагностика перекоса: зеркальные матчи проверяют бота, кросс-матчи колоды,
// а разбор по раундам показывает, где именно Орда Сурмага проседает.
import { newMatch, mulligan, move, total, DATA } from './engine.mjs';
import { botMove } from './ai.mjs';

function play(seed, sideA, sideB, stat) {
  const st = newMatch({ seed, sideA, sideB });
  for (const k of ['a', 'b']) {
    const weak = [...st.p[k].hand].sort((x, y) => x.base - y.base).slice(0, 2).map((c) => c.uid);
    mulligan(st, k, weak);
  }
  let guard = 0, prevRound = 1;
  while (!st.over && guard++ < 400) {
    const k = st.turn;
    const m = botMove(st, k);
    if (!m) break;
    if (stat && st.round !== prevRound) prevRound = st.round;
    move(st, k, m);
  }
  return st;
}

function run(n, sideA, sideB) {
  let a = 0, b = 0, d = 0, sa = 0, sb = 0;
  for (let i = 0; i < n; i++) {
    const st = play(i * 7919 + 13 + Number(process.env.OFF||0), sideA, sideB);
    if (st.winner === 'a') a++; else if (st.winner === 'b') b++; else d++;
  }
  return { a, b, d };
}

const N = Number(process.argv[2] || 300);
const p = (x) => (100 * x / N).toFixed(1) + '%';
for (const [x, y] of [['crown', 'crown'], ['walkers', 'walkers'], ['crown', 'walkers'], ['walkers', 'crown']]) {
  const r = run(N, x, y);
  console.log(x.padEnd(8), 'против', y.padEnd(8), '→', p(r.a), 'на', p(r.b), '(ничьи', r.d + ')');
}

// Сколько силы сторона реально выкладывает за раунд, и что мешает.
let stats = { crown: [0, 0], walkers: [0, 0] };
for (let i = 0; i < N; i++) {
  const st = play(i * 104729 + 7, 'crown', 'walkers');
  stats.crown[0] += st.wins.a; stats.walkers[0] += st.wins.b;
}
console.log('раундов выиграно за', N, 'матчей: Crownville', stats.crown[0], 'Орда Сурмага', stats.walkers[0]);

const sum = (s) => DATA.cards.filter((c) => c.side === s && c.kind !== 'special')
  .reduce((a, c) => a + c.power * (c.kind === 'general' ? 1 : c.copies), 0);
const cnt = (s) => DATA.cards.filter((c) => c.side === s && c.kind !== 'special')
  .reduce((a, c) => a + (c.kind === 'general' ? 1 : c.copies), 0);
for (const s of ['crown', 'walkers']) {
  console.log(s, 'карт на столе', cnt(s), 'суммарной базовой силы', sum(s),
    'на карту', (sum(s) / cnt(s)).toFixed(2));
}
