// Прогон партий бот против бота: проверяем и что движок не падает, и что
// заявленный на странице баланс сторон держится на живых партиях.
import { newMatch, mulligan, move, total } from './engine.mjs';
import { botMove } from './ai.mjs';

const N = Number(process.argv[2] || 500);
let win = { a: 0, b: 0, draw: 0 }, rounds = 0, err = 0, scores = [], firstRoundLoserWon = 0, firstRoundDecided = 0;

for (let i = 0; i < N; i++) {
  try {
    const st = newMatch({ seed: i * 7919 + 13 });
    // Муллиган: обе стороны меняют две самые слабые карты.
    for (const k of ['a', 'b']) {
      const weak = [...st.p[k].hand].sort((x, y) => x.base - y.base).slice(0, 2).map((c) => c.uid);
      mulligan(st, k, weak);
    }
    let guard = 0;
    let r1winner = null;
    while (!st.over && guard++ < 400) {
      const k = st.turn;
      const m = botMove(st, k);
      if (!m) break;
      const before = st.round;
      move(st, k, m);
      if (st.round !== before && r1winner === null) {
        r1winner = st.wins.a ? 'a' : st.wins.b ? 'b' : null;
      }
    }
    rounds += st.round;
    scores.push(total(st, 'a') + total(st, 'b'));
    if (st.winner) {
      win[st.winner]++;
      if (r1winner && r1winner !== st.winner) firstRoundLoserWon++;
      if (r1winner) firstRoundDecided++;
    } else win.draw++;
  } catch (e) {
    err++;
    if (err < 4) console.log('ошибка:', e.message);
  }
}
const pct = (x) => (100 * x / N).toFixed(1) + '%';
console.log('партий', N, 'ошибок', err);
console.log('Crownville', win.a, pct(win.a), '| Орда Сурмага', win.b, pct(win.b), '| ничьи', win.draw);
console.log('раундов в среднем', (rounds / N).toFixed(2));
console.log('отдавший первый раунд выиграл матч:',
  firstRoundDecided ? (100 * firstRoundLoserWon / firstRoundDecided).toFixed(1) + '%' : 'нет данных');
