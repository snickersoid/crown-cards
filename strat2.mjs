// Сравнение манер игры в зеркале: обе стороны одинаковые, поэтому разницу даёт
// только манера, а не колода. Первый замер этого не учитывал, и перевес стороны
// подмешивался в результат.
import { newMatch, mulligan, move, total, legalMoves } from './engine.mjs';
import { botMove } from './ai.mjs';

const other = (k) => (k === 'a' ? 'b' : 'a');

function greedy(st, k) {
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
  if (st.round === 1 && 10 - st.p[k].hand.length >= 2) return { type: 'pass' };
  return botMove(st, k);
}

const POLICY = { greedy, thrifty, balanced: botMove };

// Каждую пару играем в обе стороны и на одинаковых сидах: место за столом
// перестаёт влиять на вывод.
function duel(n, A, B, side) {
  let win = 0, tot = 0;
  for (const swap of [false, true]) {
    for (let i = 0; i < n; i++) {
      const st = newMatch({ seed: i * 7919 + 13, sideA: side, sideB: side });
      for (const k of ['a', 'b']) {
        const weak = [...st.p[k].hand].sort((x, y) => x.base - y.base).slice(0, 2).map((c) => c.uid);
        mulligan(st, k, weak);
      }
      const pol = { a: swap ? POLICY[B] : POLICY[A], b: swap ? POLICY[A] : POLICY[B] };
      let g = 0;
      while (!st.over && g++ < 400) {
        const k = st.turn;
        const m = pol[k](st, k);
        if (!m) break;
        try { move(st, k, m); } catch (e) { break; }
      }
      if (!st.winner) continue;
      tot++;
      const aIsA = !swap;
      if ((st.winner === 'a') === aIsA) win++;
    }
  }
  console.log(A.padEnd(9), 'против', B.padEnd(9), 'за', side.padEnd(8), '→',
    (100 * win / tot).toFixed(1) + '% побед у ' + A);
}

const N = Number(process.argv[2] || 400);
for (const side of ['crown', 'walkers']) {
  duel(N, 'balanced', 'greedy', side);
  duel(N, 'thrifty', 'greedy', side);
  duel(N, 'thrifty', 'balanced', side);
}
