// Домино «Козёл»: 28 костей 0–6, четверо, пары напротив (0 и 2 — мы, 1 и 3 — они), по 7 костей, базара нет.
// Ход по кругу 0 → 1 → 2 → 3. Нечем ходить — пропуск. Кто первым выложил все кости — его пара берёт очки:
// сумму точек на руках у соперников. Рыба (ходить не может никто) — выигрывает пара, у которой точек меньше,
// и берёт точки другой пары. Игра до 101. Первую партию начинает тот, у кого 1:1, — с неё же.
export const TARGET = 101;

export function shuffle(a, rnd = Math.random){ for (let i = a.length-1; i > 0; i--) { const j = Math.floor(rnd()*(i+1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const pips = t => t[0] + t[1];
export const handPips = h => h.reduce((s, t) => s + pips(t), 0);
export const team = p => p % 2;

export function deal(rnd = Math.random){
  const all = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) all.push([a, b]);
  shuffle(all, rnd);
  return [0,1,2,3].map(p => all.slice(p*7, p*7+7));
}

// новая партия (раздача). starter: кто ходит первым; null — у кого 1:1
export function newRound(scores = [0,0], starter = null, rnd = Math.random){
  const hands = deal(rnd);
  let first = starter, must = null;
  if (first === null) { first = hands.findIndex(h => h.some(t => t[0] === 1 && t[1] === 1)); must = [1,1]; }
  return {hands, chain: [], center: 0, turn: first, must, passes: 0, scores: scores.slice(), last: null, roundEnd: null, result: null};
}
export const newMatch = rnd => newRound([0,0], null, rnd);

export const ends = s => s.chain.length ? [s.chain[0][0], s.chain[s.chain.length-1][1]] : null;

// какие ходы есть у игрока: {i — номер кости в руке, side — 'L' | 'R'}
export function legal(s, p = s.turn){
  if (s.roundEnd || s.result !== null) return [];
  const h = s.hands[p], out = [];
  if (!s.chain.length) {
    h.forEach((t, i) => { if (!s.must || (t[0] === s.must[0] && t[1] === s.must[1])) out.push({i, side: "R"}); });
    return out;
  }
  const [l, r] = ends(s);
  h.forEach((t, i) => {
    if (t[0] === l || t[1] === l) out.push({i, side: "L"});
    if ((t[0] === r || t[1] === r) && !(l === r && (t[0] === l || t[1] === l))) out.push({i, side: "R"});   // концы одинаковые — один вариант
  });
  return out;
}

const clone = s => ({...s, hands: s.hands.map(h => h.slice()), chain: s.chain.slice(), scores: s.scores.slice()});

export function play(s0, move){
  const s = clone(s0), p = s.turn, t = s.hands[p][move.i];
  s.hands[p].splice(move.i, 1);
  if (!s.chain.length) s.chain.push([t[0], t[1]]), s.center = 0;
  else if (move.side === "L") { const e = s.chain[0][0]; s.chain.unshift(t[1] === e ? [t[0], t[1]] : [t[1], t[0]]); s.center++; }
  else { const e = s.chain[s.chain.length-1][1]; s.chain.push(t[0] === e ? [t[0], t[1]] : [t[1], t[0]]); }
  s.must = null; s.passes = 0; s.last = {p, tile: t, side: move.side};
  if (!s.hands[p].length) return finish(s, team(p), "out");
  s.turn = (p + 1) % 4;
  return s;
}

export function pass(s0){
  const s = clone(s0);
  s.last = {p: s.turn, pass: true}; s.passes++;
  if (s.passes >= 4) {                                   // рыба
    const a = handPips(s.hands[0]) + handPips(s.hands[2]), b = handPips(s.hands[1]) + handPips(s.hands[3]);
    return finish(s, a === b ? null : a < b ? 0 : 1, "fish");
  }
  s.turn = (s.turn + 1) % 4;
  return s;
}

function finish(s, win, why){
  const other = win === 0 ? handPips(s.hands[1]) + handPips(s.hands[3]) : win === 1 ? handPips(s.hands[0]) + handPips(s.hands[2]) : 0;
  if (win !== null) s.scores[win] += other;
  s.roundEnd = {win, why, points: other, by: s.last && s.last.p};
  if (s.scores[0] >= TARGET || s.scores[1] >= TARGET) s.result = s.scores[0] >= s.scores[1] ? 0 : 1;
  return s;
}

// следующая партия: начинает тот, кто вышел; после рыбы — тот, кто сделал последний ход
export function nextRound(s, rnd = Math.random){
  const st = s.roundEnd && s.roundEnd.by != null ? s.roundEnd.by : s.turn;
  return newRound(s.scores, st, rnd);
}

// бот: выгоднее сбросить тяжёлую кость и дубль, оставить концы, под которые у него ещё есть кости, не открыть дорогу соперникам
export function botMove(s, level = 2){
  const moves = legal(s);
  if (!moves.length) return null;
  if (level === 1 && Math.random() < .5) return moves[Math.floor(Math.random()*moves.length)];
  const p = s.turn, h = s.hands[p];
  let best = null, bestV = -1e9;
  for (const m of moves) {
    const n = play(s, m);
    if (n.roundEnd) return m;
    const t = h[m.i], [l, r] = ends(n), rest = n.hands[p];
    let v = pips(t)*2 + (t[0] === t[1] ? 9 : 0);
    v += rest.filter(x => x[0] === l || x[1] === l || x[0] === r || x[1] === r).length * 4;
    if (level >= 3) {                                    // сильный: считает, сколько костей с этими числами уже вышло
      const out = n.chain.flat();
      for (const e of [l, r]) v += out.filter(x => x === e).length * 2;
    }
    v += Math.random()*3;
    if (v > bestV) { bestV = v; best = m; }
  }
  return best;
}
