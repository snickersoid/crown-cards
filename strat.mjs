// Проверка главного утверждения концепта: пас это не сдача, а экономия.
//
// Если жадная стратегия «выигрывать каждый раунд любой ценой» бьёт расчётливую,
// то игра сводится к «у кого карты сильнее», и всё описание на странице неправда.
// Сталкиваем три манеры игры лоб в лоб.
import { newMatch, mulligan, move, total, legalMoves } from './engine.mjs';
import { botMove } from './ai.mjs';

const other = (k) => (k === 'a' ? 'b' : 'a');

function greedy(st, k) {
  // Никогда не пасует по своей воле: только если нечем ходить или уже впереди
  // и соперник остановился.
  const moves = legalMoves(st, k).filter((m) => m.type !== 'pass');
  if (st.p[other(k)].passed && total(st, k) > total(st, other(k))) return { type: 'pass' };
  if (!moves.length) return { type: 'pass' };
  let best = null, bv = -1e9;
  for (const m of moves) {
    const rnd = st._rnd; st._rnd = null;
    const c = JSON.parse(JSON.stringify(st)); st._rnd = rnd; c._rnd = rnd;
    try { move(c, k, m); } catch (e) { continue; }
    const v = total(c, k) - total(c, other(k));
    if (v > bv) { bv = v; best = m; }
  }
  return best || { type: 'pass' };
}

function thrifty(st, k) {
  // Сознательно отдаёт первый раунд, потратив не больше двух карт.
  if (st.round === 1) {
    const spent = 10 - st.p[k].hand.length;
    if (spent >= 2) return { type: 'pass' };
  }
  return botMove(st, k);
}

const POLICY = { greedy, thrifty, balanced: botMove };

function duel(n, nameA, nameB) {
  let a = 0, b = 0, d = 0;
  for (let i = 0; i < n; i++) {
    const st = newMatch({ seed: i * 7919 + 13 });
    for (const k of ['a', 'b']) {
      const weak = [...st.p[k].hand].sort((x, y) => x.base - y.base).slice(0, 2).map((c) => c.uid);
      mulligan(st, k, weak);
    }
    let g = 0;
    while (!st.over && g++ < 400) {
      const k = st.turn;
      const m = (k === 'a' ? POLICY[nameA] : POLICY[nameB])(st, k);
      if (!m) break;
      try { move(st, k, m); } catch (e) { break; }
    }
    if (st.winner === 'a') a++; else if (st.winner === 'b') b++; else d++;
  }
  const p = (x) => (100 * x / n).toFixed(1) + '%';
  console.log(nameA.padEnd(9), 'против', nameB.padEnd(9), '→', p(a), 'на', p(b), '(ничьи', d + ')');
}

const N = Number(process.argv[2] || 600);
duel(N, 'balanced', 'greedy');
duel(N, 'greedy', 'balanced');
duel(N, 'thrifty', 'greedy');
duel(N, 'balanced', 'thrifty');
duel(N, 'greedy', 'greedy');
